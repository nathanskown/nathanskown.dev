/* Study tool: the shape of saved progress, how two copies are merged, and private sync between devices (/api/study).
   Loaded before study.js and study-sets.js. Sync is off until someone turns it on. It has no accounts: one long random code
   gives the address of the synced copy and the key that locks it. The code and the key never leave the browser, so the
   server only holds text it can't read (worker/study.js).
   Merging is the same in any order and safe to repeat: nothing is lost when two devices were both used offline. */
(() => {
  const CARDS = 'nskn.study', SETS = 'nskn.sets', LINK = 'nskn.study.sync';

  /* ---------- the shape of saved progress ---------- */
  const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const validCards = s => object(s) && s.v === 1 && object(s.cards) && Array.isArray(s.log)
    && Object.values(s.cards).every(c => c && Number.isFinite(c.stability) && Number.isFinite(c.difficulty) && Number.isFinite(c.state) && !isNaN(new Date(c.due)))
    && s.log.every(r => Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(r[1]) && r[2] >= 1 && r[2] <= 4)
    && (s.undone === undefined || Array.isArray(s.undone))
    && (s.marks === undefined || object(s.marks) && Object.values(s.marks).every(m => Array.isArray(m) && Number.isFinite(m[0]) && Number.isFinite(m[1])));
  const validSets = s => object(s) && s.v === 1 && Array.isArray(s.tries) && object(s.runs)
    && s.tries.every(t => t && typeof t.set === 'string' && Number.isFinite(t.at) && Array.isArray(t.picks))
    && Object.values(s.runs).every(r => object(r) && Number.isFinite(r.at) && Array.isArray(r.ids) && object(r.picks))
    && (s.ended === undefined || object(s.ended));
  const blankCards = () => ({ v: 1, cards: {}, log: [], extra: null, saved: null });
  const blankSets = () => ({ v: 1, tries: [], runs: {} });

  /* ---------- merging (both change `mine` in place) ---------- */
  // the same text for the same content, whatever order it was saved in
  const same = x => JSON.stringify(x, (k, v) => object(v) ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v);
  const later = (a, b, at) => at(a) !== at(b) ? (at(a) > at(b) ? a : b) : same(a) >= same(b) ? a : b;

  // Every review is kept once. Each card keeps the copy reviewed last, unless that review was undone on either device.
  function mergeCards(mine, theirs) {
    const gone = new Set([...(mine.undone || []), ...(theirs.undone || [])]), key = r => r[0] + '|' + r[1];
    const at = c => c.last_review ? +new Date(c.last_review) : 0;
    for (const id of new Set([...Object.keys(mine.cards), ...Object.keys(theirs.cards)])) {
      const left = [mine.cards[id], theirs.cards[id]].filter(c => c && !gone.has(id + '|' + at(c)));
      if (left.length) mine.cards[id] = left.length > 1 ? later(left[0], left[1], at) : left[0]; else delete mine.cards[id];
    }
    const log = new Map();
    for (const r of [...mine.log, ...theirs.log]) log.set(key(r), log.has(key(r)) ? later(log.get(key(r)), r, () => 0) : r);
    mine.log = [...log.values()].filter(r => !gone.has(key(r))).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    if (gone.size) mine.undone = [...gone].sort();
    const a = mine.extra, b = theirs.extra;
    mine.extra = a && b ? a.day === b.day ? { day: a.day, n: Math.max(a.n, b.n) } : a.day > b.day ? a : b : a || b || null;
    mine.saved = Math.max(mine.saved || 0, theirs.saved || 0) || null;
    // the checklist: each mark is [value, when], and the one changed last stands, unchecking included
    if (mine.marks || theirs.marks) {
      const marks = { ...(mine.marks || {}) };
      for (const [k, m] of Object.entries(theirs.marks || {})) marks[k] = marks[k] ? later(marks[k], m, x => x[1]) : m;
      mine.marks = marks;
    }
    return mine;
  }

  const picked = r => Object.values(r.picks).reduce((n, p) => n + (Array.isArray(p) ? p.filter(x => x != null).length : 0), 0);
  // Every finished set is kept once. For a set or mock under way, the same run keeps the copy answered last. Two different
  // runs of one mock keep the one with more answers, so opening a mock by accident can't wipe out a real one.
  function mergeSets(mine, theirs) {
    const id = t => t.set + '|' + t.at, have = new Map(mine.tries.map(t => [id(t), t]));
    for (const t of theirs.tries) {
      const m = have.get(id(t));
      if (!m) { mine.tries.push(t); have.set(id(t), t); } else if (m !== t) {
        const w = later(m, t, x => x.edited || 0);
        if (w !== m) Object.assign(m, { why: w.why, edited: w.edited }); // the page may be showing m, so keep the object
        if (m.edited === undefined) delete m.edited;
      }
    }
    mine.tries.sort((a, b) => a.at - b.at || (a.set < b.set ? -1 : 1));
    const ended = { ...(theirs.ended || {}), ...(mine.ended || {}) };
    for (const k of new Set([...Object.keys(mine.runs), ...Object.keys(theirs.runs)])) {
      const a = mine.runs[k], b = theirs.runs[k], left = [a, b].filter(r => r && !ended[r.at]);
      let w = left[0];
      if (left.length > 1) {
        if (a.at !== b.at) w = picked(a) !== picked(b) ? (picked(a) > picked(b) ? a : b) : later(a, b, r => r.t || r.at);
        else w = (a.t || 0) !== (b.t || 0) ? later(a, b, r => r.t || 0) : later(a, b, r => -(r.left ?? 0));
      }
      if (!w) delete mine.runs[k];
      else if (w !== a) {
        if (a && a.at === w.at) { for (const f of Object.keys(a)) delete a[f]; Object.assign(a, w); } // same run: keep the object the page holds
        else mine.runs[k] = w;
      }
    }
    if (Object.keys(ended).length) mine.ended = ended;
    return mine;
  }

  /* ---------- the code, and locking and unlocking ---------- */
  const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U, which are easy to misread
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(28))].map(b => LETTERS[b % 32]).join('');
  const readCode = s => {
    const c = String(s).toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
    return c.length === 28 && [...c].every(x => LETTERS.includes(x)) ? c : null;
  };
  const showCode = c => c.match(/.{4}/g).join('-');
  const bytes = s => new TextEncoder().encode(s);
  async function open(code) {
    const root = await crypto.subtle.importKey('raw', bytes(code), 'HKDF', false, ['deriveBits', 'deriveKey']);
    const how = info => ({ name: 'HKDF', hash: 'SHA-256', salt: bytes('nskn-study'), info: bytes(info) });
    const id = new Uint8Array(await crypto.subtle.deriveBits(how('address'), root, 128));
    return { id: [...id].map(b => b.toString(16).padStart(2, '0')).join(''), key: await crypto.subtle.deriveKey(how('key'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
  }
  const pipe = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
  async function lock(key, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await pipe(bytes(text), new CompressionStream('gzip'))));
    let s = '';
    for (const part of [iv, body]) for (let i = 0; i < part.length; i += 8192) s += String.fromCharCode(...part.subarray(i, i + 8192));
    return btoa(s);
  }
  async function unlock(key, text) {
    const all = Uint8Array.from(atob(text), c => c.charCodeAt(0));
    const body = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, key, all.subarray(12)));
    return new TextDecoder().decode(await pipe(body, new DecompressionStream('gzip')));
  }

  /* ---------- syncing ---------- */
  const load = (k, valid, blank) => { const raw = localStorage.getItem(k); if (!raw) return blank(); const s = JSON.parse(raw); if (!valid(s)) throw new Error('local'); return s; };
  const PARTS = { cards: [CARDS, validCards, blankCards, mergeCards], sets: [SETS, validSets, blankSets, mergeSets] };
  const link = () => { try { const l = JSON.parse(localStorage.getItem(LINK)); return l && readCode(l.code) ? l : null; } catch { return null; } };
  const setLink = l => { if (l) localStorage.setItem(LINK, JSON.stringify(l)); else localStorage.removeItem(LINK); };
  const pages = {}; // a page that holds progress in memory: { cards|sets: { state(), changed() } }
  let busy = null, timer = null, last = 0, keys = null, status = '', watchers = [];
  const tell = s => { status = s; watchers.forEach(f => f(s)); };

  async function ask(body) {
    const stopAt = new AbortController(), t = setTimeout(() => stopAt.abort(), 15000);
    try {
      const r = await fetch('/api/study', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: stopAt.signal });
      const b = await r.json().catch(() => ({}));
      if (r.ok) return b;
      throw Object.assign(new Error(b.error || 'server'), { code: r.status });
    } finally { clearTimeout(t); }
  }
  const secrets = async code => keys && keys.code === code ? keys : (keys = { code, ...await open(code) });
  const mine = () => { const out = { v: 1 }; for (const p in PARTS) out[p] = pages[p] ? pages[p].state() : load(...PARTS[p]); return out; };
  // Puts the synced copy into this browser's progress. Runs without a pause, so nothing can be answered halfway through.
  function take(theirs) {
    for (const p in PARTS) if (!PARTS[p][1](theirs[p])) throw new Error('unreadable');
    const all = mine(), touched = [];
    for (const p in PARTS) {
      const was = same(all[p]);
      PARTS[p][3](all[p], theirs[p]);
      if (same(all[p]) === was) continue;
      localStorage.setItem(PARTS[p][0], JSON.stringify(all[p]));
      touched.push(p);
    }
    touched.forEach(p => pages[p] && pages[p].changed());
  }
  async function once(create) {
    const l = link();
    if (!l) return;
    const k = await secrets(l.code);
    for (let i = 0; i < 5; i++) {
      let base = 0, theirs = null;
      if (!create) {
        const got = await ask({ a: 'get', id: k.id });
        base = got.v;
        let text;
        try { text = await unlock(k.key, got.data); theirs = JSON.parse(text); } catch { throw new Error('unreadable'); }
        take(theirs);
      }
      const now = same(mine());
      if (!theirs || now !== same(theirs)) {
        try { await ask({ a: 'put', id: k.id, base, data: await lock(k.key, now) }); } catch (e) { if (e.code === 409 && !create) continue; throw e; } // another device saved first
      }
      const still = link();
      if (still && still.code === l.code) setLink({ code: l.code, at: Date.now() }); // it may have been turned off meanwhile
      last = Date.now();
      if (same(mine()) !== now) changed();
      return;
    }
    throw new Error('busy');
  }
  // -> true when this browser and the synced copy match
  function sync(create) {
    if (!link()) return Promise.resolve(false);
    if (busy) return busy;
    clearTimeout(timer); timer = null;
    tell('working');
    busy = once(create).then(() => { tell('ok'); return true; }, e => {
      last = Date.now();
      tell(e.code === 404 ? 'deleted' : e.code === 429 ? 'many' : e.code === 507 ? 'full' : e.code === 413 ? 'big' : e.message === 'unreadable' || e.message === 'local' ? e.message : 'offline');
      return false;
    }).finally(() => { busy = null; });
    return busy;
  }
  // Progress was saved here: send it soon, at most every 20 seconds.
  function changed() {
    if (!link() || timer || status === 'deleted') return;
    timer = setTimeout(() => { timer = null; sync(); }, Math.max(3000, last + 20000 - Date.now()));
  }
  // Leaving the page or switching apps: send what's waiting now.
  function flush() { if (timer) sync(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else sync(); });
  addEventListener('pagehide', flush);
  addEventListener('online', () => sync());
  addEventListener('pageshow', e => { if (e.persisted) sync(); });

  // -> '' when it worked, otherwise what went wrong, with the browser put back the way it was
  const settle = (ok, old) => { if (ok) return ''; const why = status; status = ''; setLink(old); return why; };

  // The note a card or question rests on, in a new tab so a review under way isn't lost.
  const TOPIC = { FSA: 'fsa', CORP: 'corp', EQ: 'equity', QM: 'quant', FI: 'fixed', DV: 'deriv', EC: 'econ', PC: 'port', AI: 'alts', ET: 'ethics' };
  function noteLink(note) {
    const a = document.createElement('a');
    a.className = 'notelink'; a.target = '_blank'; a.rel = 'noopener';
    a.href = '/study/notes/' + TOPIC[note.split('-')[0]] + '/#' + note.toLowerCase();
    a.textContent = 'Read the note (new tab)';
    return a;
  }

  window.StudySync = {
    noteLink,
    CARDS, SETS, LINK, validCards, validSets, blankCards, blankSets, mergeCards, mergeSets, same, newCode, readCode, showCode,
    link, sync, changed, status: () => status, register: (part, page) => { pages[part] = page; },
    watch: f => { watchers.push(f); },
    // the first sync of a visit, but never hold the page up for long
    ready: () => Promise.race([sync(), new Promise(r => setTimeout(r, 1500))]),
    async turnOn() { setLink({ code: newCode(), at: 0 }); return settle(await sync(true), null); },
    async join(code) { const old = link(); if (busy) await busy; setLink({ code, at: 0 }); return settle(await sync(), old); },
    async turnOff() { if (busy) await busy; clearTimeout(timer); timer = null; setLink(null); status = ''; },
    async remove() { const l = link(); if (busy) await busy; clearTimeout(timer); timer = null; await ask({ a: 'delete', id: (await secrets(l.code)).id }); setLink(null); status = ''; },
  };
})();
