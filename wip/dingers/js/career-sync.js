/* Dingers Career: the optional online backup.
   One tap makes a long random code. The browser turns it into an address and a key; only the address and the locked career
   are ever sent (POST /api/dingers/career, worker/dingers-career.js). The code itself lives in this browser and in the
   player's private link, after the #, which browsers don't send to a server.
   Two copies are never merged and never silently replaced: if this device and the online copy have both moved on since they
   last matched, the player picks one. No screens in here: career-ui.js draws them. Tests: worker/test/dingers-career.test.mjs */
(function (root) {
  "use strict";
  const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O or U, which are easy to misread
  const SOON = 1200, EVERY = 30000;
  const bytes = (s) => new TextEncoder().encode(s), hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
  const able = () => !!(root.crypto && root.crypto.subtle && root.CompressionStream && root.DecompressionStream);
  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(28)), (b) => LETTERS[b % 32]).join("");
  // a code, or a whole link with the code after "#c="
  function readCode(s) {
    const t = String(s || ""), at = t.indexOf("#c="), c = (at < 0 ? t : t.slice(at + 3)).toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
    return c.length === 28 && [...c].every((x) => LETTERS.includes(x)) ? c : null;
  }
  async function secrets(code) {
    const base = await crypto.subtle.importKey("raw", bytes(code), "HKDF", false, ["deriveBits", "deriveKey"]);
    const how = (info) => ({ name: "HKDF", hash: "SHA-256", salt: bytes("nskn-dingers-career"), info: bytes(info) });
    return { id: hex(await crypto.subtle.deriveBits(how("address"), base, 128)), key: await crypto.subtle.deriveKey(how("key"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]) };
  }
  const print = async (s) => hex(await crypto.subtle.digest("SHA-256", bytes(s))).slice(0, 20);
  const pipe = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
  async function lock(key, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await pipe(bytes(text), new CompressionStream("gzip"))));
    let s = "";
    for (const part of [iv, body]) for (let i = 0; i < part.length; i += 8192) s += String.fromCharCode(...part.subarray(i, i + 8192));
    return btoa(s);
  }
  async function unlock(key, text) {
    const all = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const body = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12) }, key, all.subarray(12)));
    return new TextDecoder().decode(await pipe(body, new DecompressionStream("gzip")));
  }
  async function send(body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000), text = JSON.stringify(body);
    try {
      // keepalive lets a save finish after the page is closed; browsers allow it only for small ones
      const r = await fetch("/api/dingers/career", { method: "POST", headers: { "content-type": "application/json" }, body: text, signal: stop.signal, keepalive: text.length < 60000 });
      const b = await r.json().catch(() => ({}));
      if (r.ok) return b;
      throw Object.assign(new Error(b.error || "server"), { code: r.status });
    } finally { clearTimeout(t); }
  }

  /* host: what the game hands over.
       key()        where the open career is saved (null in a sandbox)
       get(k) put(k, v) del(k)   browser storage; put says whether it worked
       ok(raw)      true when this version of the game can open that save
       took()       the save under key() was replaced: open it
       busy()       true in the middle of an at-bat, when nothing may be replaced
       paint()      the status changed
     A link, kept per save: { code, v: the online version last matched, h: print of the save then, tries: prints sent since
     whose answer hasn't come back, seed: which career it belongs to, at: when it last matched } */
  function make(host) {
    const at = (k) => k.replace("career.v1", "career.link");
    const link = (k = host.key()) => { if (!k) return null; try { const l = JSON.parse(host.get(at(k))); return l && readCode(l.code) ? l : null; } catch (e) { return null; } };
    const setLink = (k, l) => (l ? host.put(at(k), JSON.stringify(l)) : (host.del(at(k)), true));
    const seedOf = (raw) => { try { return JSON.parse(raw).seed; } catch (e) { return undefined; } };
    let status = "", clash = null, job = null, again = false, timer = null, last = 0, kept = null;
    const tell = (s) => { status = s; host.paint(); };
    const keysFor = async (code) => (kept && kept.code === code ? kept : (kept = { code, ...await secrets(code) }));

    async function fetchCopy(code, have) {
      const k = await keysFor(code), got = await send({ a: "get", id: k.id, ...(have ? { have } : {}) });
      if (got.data === undefined) return { v: got.v };
      let c;
      try { c = JSON.parse(await unlock(k.key, got.data)); } catch (e) { throw new Error("unreadable"); }
      if (!c || typeof c.raw !== "string") throw new Error("unreadable");
      return { v: got.v, at: c.at, raw: c.raw };
    }
    // -> the status to show. Everything is read again after each wait: the player keeps playing meanwhile.
    async function once(k) {
      let pull = false;
      for (let i = 0; i < 6; i++) {
        const l = link(k), raw = host.get(k);
        if (!l) return "";
        const mine = () => { const x = link(k); return x && x.code === l.code; };
        if (raw && l.seed && seedOf(raw) !== l.seed) { setLink(k, null); return ""; } // another career is in this slot now
        const h = raw ? await print(raw) : null, dirty = !!raw && h !== l.h;
        if (dirty && l.v && !pull) {
          const { id, key } = await keysFor(l.code), at = Date.now(), data = await lock(key, JSON.stringify({ at, raw }));
          if (!mine()) return "";
          setLink(k, { ...link(k), tries: [...(l.tries || []), h].slice(-12) });
          let v;
          try { v = (await send({ a: "put", id, base: l.v, data })).v; } catch (e) { if (e.code !== 409) throw e; pull = true; continue; }
          if (!mine()) return "";
          setLink(k, { code: l.code, v, h, seed: seedOf(raw), at });
          if (host.get(k) !== raw) again = true;
          return "ok";
        }
        const c = await fetchCopy(l.code, raw ? l.v : 0); // no save here (cleared): ask for the whole copy
        if (!mine()) return "";
        if (host.get(k) !== raw) continue; // played on while we waited: look again
        pull = false;
        if (c.raw === undefined) { if (dirty) continue; setLink(k, { ...link(k), at: Date.now() }); return "ok"; }
        const theirs = await print(c.raw);
        if (!mine()) return "";
        // the online copy is this save, or one we sent whose answer never arrived
        if (theirs === h || (dirty && (l.tries || []).includes(theirs))) { setLink(k, { code: l.code, v: c.v, h: theirs, seed: seedOf(c.raw), at: Date.now() }); if (theirs === h) return "ok"; continue; }
        if (!host.ok(c.raw)) return "newer";
        if (dirty) { clash = { k, v: c.v, h: theirs, at: c.at, raw: c.raw }; return "clash"; }
        if (k !== host.key()) return "";
        if (host.busy()) return "waiting";
        if (host.get(k) !== raw) continue;
        if (!host.put(k, c.raw)) return "nospace";
        setLink(k, { code: l.code, v: c.v, h: theirs, seed: seedOf(c.raw), at: Date.now() });
        host.took();
        return "ok";
      }
      again = true;
      return "ok";
    }
    const why = (e) => (e.code === 404 ? "deleted" : e.code === 429 ? "many" : e.code === 507 ? "full" : e.code === 413 ? "big" : e.message === "unreadable" ? "unreadable" : "offline");
    // -> the status once this browser and the online copy have been compared
    function sync() {
      const k = host.key();
      if (!k || !link(k) || !able()) return Promise.resolve("");
      if (job) { again = true; return job; }
      if (clash && clash.k === k) return Promise.resolve("clash"); // waiting for the player to pick
      clearTimeout(timer); timer = null; again = false; clash = null;
      tell("working");
      job = once(k).catch((e) => { const s = why(e); if (s === "deleted") setLink(k, null); return s; }).then((s) => {
        job = null; last = Date.now();
        if (host.key() !== k) { clash = null; sync(); return s; } // switched careers meanwhile
        tell(s);
        if (again && s === "ok") changed();
        return s;
      });
      return job;
    }
    // the career was saved here: send it soon, at most every half minute (at once after a game)
    function changed(now) {
      if (!link() || status === "clash" || status === "newer") return;
      if (job) { again = true; return; }
      if (timer && !now) return;
      clearTimeout(timer);
      timer = setTimeout(sync, now ? SOON : Math.max(4000, last + EVERY - Date.now()));
    }
    const settle = async () => { while (job) await job; clearTimeout(timer); timer = null; };
    async function turnOn() {
      const k = host.key(), raw = host.get(k), code = newCode();
      if (!able()) return "old";
      try {
        const { id, key } = await keysFor(code), now = Date.now(), h = await print(raw);
        const { v } = await send({ a: "put", id, base: 0, data: await lock(key, JSON.stringify({ at: now, raw })) });
        if (!setLink(k, { code, v, h, seed: seedOf(raw), at: now })) return "nospace";
        status = "ok"; last = Date.now();
        if (host.get(k) !== raw) changed();
        return "ok";
      } catch (e) { return why(e); }
    }
    // the player chose: "here" keeps this device's career, "online" the other one. The one not chosen is handed to spare() first.
    async function choose(which, spare) {
      const c = clash, l = c && link(c.k), raw = c && host.get(c.k);
      if (!c || !l || c.k !== host.key()) return sync();
      if (!spare(which === "here" ? c.raw : raw)) return "nospace";
      if (which === "online") {
        if (!host.put(c.k, c.raw)) return "nospace";
        setLink(c.k, { code: l.code, v: c.v, h: c.h, seed: seedOf(c.raw), at: Date.now() });
        clash = null; tell("ok"); host.took();
        return "ok";
      }
      setLink(c.k, { code: l.code, v: c.v, h: "", seed: seedOf(raw), at: l.at });
      clash = null; status = "";
      return sync();
    }
    // a private link was opened: connect it to the save under k. raw: the copy just fetched, when the slot is empty
    function join(k, code, copy) {
      if (copy) return print(copy.raw).then((h) => host.put(k, copy.raw) && setLink(k, { code, v: copy.v, h, seed: seedOf(copy.raw), at: Date.now() }));
      return Promise.resolve(setLink(k, { code, v: 0, h: "", seed: seedOf(host.get(k)), at: 0 }));
    }
    return {
      able, link, sync, changed, turnOn, choose, join, fetchCopy, why,
      status: () => status, clash: () => (clash && clash.k === host.key() ? clash : null),
      flush: () => { if (timer) sync(); },
      reset: () => { status = ""; clash = null; clearTimeout(timer); timer = null; },
      drop: (k = host.key()) => { if (k) setLink(k, null); clash = null; status = ""; clearTimeout(timer); timer = null; },
      async turnOff() { await settle(); setLink(host.key(), null); clash = null; status = ""; },
      async remove() { const l = link(); await settle(); try { await send({ a: "delete", id: (await keysFor(l.code)).id }); } catch (e) { return why(e); } setLink(host.key(), null); clash = null; status = ""; return "ok"; },
    };
  }
  const api = { make, readCode, newCode, able, secrets, lock, unlock };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersCareerSync = api;
})(globalThis);
