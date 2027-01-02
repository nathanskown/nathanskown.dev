/* Dingers: fetches Career mode only when it's wanted. Career is nearly half the game's code, so a daily player never
   waits for it. It loads when someone reaches for the Career card (hover, touch or keyboard), and quietly, a moment
   after the home screen is up, for anyone with a saved career, so their card shows the right name and season. */
(function () {
  "use strict";
  const FILES = ["fans", "story", "events", "crossroads", "arcs", "tales", "league", "ties", "deals", "voices", "aims", "deep", "world", "life", "journey", "plays", "", "art", "cards", "sets", "live", "rooms", "panes", "sync", "ui"].map((n) => `js/career${n && "-" + n}.js`);
  const $ = (id) => document.getElementById(id), app = $("app"), btn = $("careerBtn");
  const v = (document.currentScript.src.match(/\?.*$/) || [""])[0]; // the same version stamp as every other file
  let job = null, at = 0, tries = 0; // at: how many files have run
  // a browser remembers a download that failed on this page and never asks for that address again, so each retry asks under a new one
  const again = () => (tries ? `${v ? v + "&" : "?"}try=${tries}` : v);
  const add = (src) => new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = src + again(); s.onload = ok;
    s.onerror = () => { s.remove(); bad(new Error(src)); };
    document.head.appendChild(s);
  });
  // downloaded together, run one after the other. If the connection drops, the next try carries on from the file that failed
  function load() {
    if (self.DingersCareerUI) return Promise.resolve();
    if (!job) job = (async () => {
      for (const src of FILES.slice(at)) { const l = document.createElement("link"); l.rel = "preload"; l.as = "script"; l.href = src + again(); document.head.appendChild(l); }
      while (at < FILES.length) { await add(FILES[at]); at++; }
    })().catch((e) => { job = null; tries++; throw e; });
    return job;
  }
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const saved = () => ["", ".2", ".3"].some((s) => get("dingers.career.v1" + s));
  const warm = () => { load().catch(() => {}); };
  const card = btn.closest?.(".dg-feature"); if (card) card.classList.add(saved() ? "named" : "ready"); // nothing saved: nothing to wait for. Otherwise the button has its words while the rest of the card is read
  if (saved()) btn.querySelector("span").textContent = "Open career"; // never "Start a career" at someone who has one, even for the second it takes to read it

  let pending = null;
  // the card's three buttons: while files arrive, keep only the last destination
  for (const id of ["careerBtn", "careerSlotsBtn", "careerGuideBtn"]) {
    const b = $(id);
    for (const ev of ["pointerenter", "pointerdown", "focus"]) b.addEventListener(ev, warm, { once: true, passive: true });
    b.addEventListener("click", (e) => {
      if (self.DingersCareerUI) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (pending) {
        pending.removeAttribute("aria-busy");
        pending = b;
        b.setAttribute("aria-busy", "true");
        return;
      }
      pending = b;
      const span = btn.querySelector("span"), was = span.textContent;
      b.setAttribute("aria-busy", "true"); span.textContent = "Loading…";
      load().then(() => {
        const target = pending; pending = null;
        target.removeAttribute("aria-busy");
        if (span.textContent === "Loading…") span.textContent = was;
        if (app.dataset.screen === "home" && !document.querySelector("dialog[open]")) target.click(); // still here? open it
      }, () => {
        pending.removeAttribute("aria-busy"); pending = null; span.textContent = was;
        $("careerPitch").textContent = "Career couldn't load. Check your connection and tap again.";
      });
    }, true);
  }
  // a private backup link (#c=…): take the code out of the address straight away, then open Career with it
  function invited() {
    const m = /^#c=([0-9A-Za-z-]{20,60})$/.exec(location.hash); if (!m) return false;
    history.replaceState(null, "", location.pathname + location.search);
    const go = () => load().then(() => self.DingersCareerUI.invited(m[1]), () => { $("careerPitch").textContent = "Your career link couldn't open. Check your connection, then open the link again."; });
    if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
    return true;
  }
  addEventListener("hashchange", invited);
  if (invited()) { /* on its way */ }
  else if (/[?&]career=1\b/.test(location.search)) warm();
  else if (saved()) {
    // never in the middle of an at-bat: only while the home screen is up
    const soon = self.requestIdleCallback || ((f) => setTimeout(f, 300));
    const go = () => { if (app.dataset.screen === "home") { eye.disconnect(); soon(warm, { timeout: 1500 }); } };
    const eye = new MutationObserver(go);
    eye.observe(app, { attributes: true, attributeFilter: ["data-screen"] });
    if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
  }
  self.DingersCareerLoad = load;
})();
