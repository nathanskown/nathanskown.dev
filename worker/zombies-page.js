// The quest tracker's pages (worker/zombies.js checks the login before sending PAGE). The quest list is
// zombies-quests.json; the script saves progress in the visitor's browser. No backticks inside PAGE.

const HEAD = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
`;

const NAV = `<div class="site-nav"><a href="/">← nathanskown.dev</a><form method="post" action="/zombies/logout"><button type="submit">Log out</button></form></div>`;

export const PAGE = String.raw`<title>Zombies Main Quest Tracker</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
@font-face { font-family: "DM Sans"; src: url(/assets/fonts/dm-sans.woff2) format("woff2"); font-weight: 100 1000; font-display: swap; }
@font-face { font-family: "IBM Plex Mono"; src: url(/assets/fonts/ibm-plex-mono-latin-500-normal.woff2) format("woff2"); font-weight: 500; font-display: swap; }
/* Layout: one reading column. Summary (overall + per-game index) first, then game > map > quest rows. */
:root {
  --bg: #f3f3f6;
  --surface: #ffffff;
  --ink: #17161d;
  --muted: #5d5b6b;
  --line: #dcdae4;
  --track: #e4e2eb;
  --accent: #6a3fe0;        /* Aether violet */
  --accent-ink: #ffffff;
  --done: #1f7a5a;
  --done-soft: #e2f2ea;
  --warn-soft: #fff3d6;
  --warn-ink: #6b4a00;
  --focus: #6a3fe0;
  --font-display: "DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-body: "DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #111017; --surface: #1a1922; --ink: #ecebf2; --muted: #a09db0; --line: #2e2c3a; --track: #2a2836;
    --accent: #a083ff; --accent-ink: #120b26; --done: #4fc496; --done-soft: #16302a;
    --warn-soft: #3a2f14; --warn-ink: #f2d58c; --focus: #a083ff; color-scheme: dark;
  }
}
:root[data-theme="dark"] {
  --bg: #111017; --surface: #1a1922; --ink: #ecebf2; --muted: #a09db0; --line: #2e2c3a; --track: #2a2836;
  --accent: #a083ff; --accent-ink: #120b26; --done: #4fc496; --done-soft: #16302a;
  --warn-soft: #3a2f14; --warn-ink: #f2d58c; --focus: #a083ff; color-scheme: dark;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  background: var(--bg); color: var(--ink); font-family: var(--font-body); font-size: 15px; line-height: 1.5;
  padding-left: max(16px, env(safe-area-inset-left, 0px));
  padding-right: max(16px, env(safe-area-inset-right, 0px));
  padding-block: 28px 64px;
}
.wrap { max-width: 860px; margin: 0 auto; display: grid; gap: 28px; }
h1, h2, h3 { font-family: var(--font-display); text-wrap: balance; margin: 0; letter-spacing: -.01em; }
h1 { font-size: clamp(2rem, 6vw, 3rem); font-weight: 700; line-height: 1.1; }
h2 { font-size: 1.5rem; font-weight: 700; }
h3 { font-size: 1rem; font-weight: 600; letter-spacing: 0; color: var(--muted); }
a { color: var(--accent); }
.num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }

/* Header */
header { display: grid; gap: 14px; }
.lede { color: var(--muted); max-width: 62ch; margin: 0; }
.overall { display: grid; gap: 8px; }
.overall-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.overall-count { font-size: 1.6rem; }
.overall-count small { font-size: .95rem; color: var(--muted); }
.bar { height: 10px; background: var(--track); border-radius: 999px; overflow: hidden; }
.bar > span { display: block; height: 100%; width: 0; background: var(--accent); border-radius: inherit; transition: width .3s ease; }
.bar.thin { height: 5px; }
.bar.full > span { background: var(--done); }

/* Toolbar */
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.seg { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; background: var(--surface); }
.seg input { position: absolute; opacity: 0; pointer-events: none; }
.seg label { padding: 6px 12px; cursor: pointer; font-size: .9rem; color: var(--muted); }
.seg input:checked + label { background: var(--accent); color: var(--accent-ink); }
.seg input:focus-visible + label { outline: 2px solid var(--focus); outline-offset: -2px; }
.actions { display: flex; gap: 8px; flex-wrap: wrap; }
button, .btn {
  font: inherit; font-size: .9rem; font-weight: 500; padding: 6px 14px; border-radius: 8px; cursor: pointer;
  border: 1px solid var(--line); background: var(--surface); color: var(--ink);
}
button:hover, .btn:hover { border-color: var(--accent); }
button.primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }

/* Notices and backup panel */
.notice { background: var(--warn-soft); color: var(--warn-ink); border-radius: 8px; padding: 10px 14px; margin: 0; }
.panel { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 14px; display: grid; gap: 10px; }
.panel p { margin: 0; }
.panel textarea { width: 100%; min-height: 120px; font-family: var(--font-mono); font-size: .8rem; background: var(--bg); color: var(--ink); border: 1px solid var(--line); border-radius: 6px; padding: 8px; resize: vertical; }
.status { font-size: .9rem; color: var(--muted); min-height: 1.2em; margin: 0; }

/* Game index */
.index { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px; }
.index a { display: grid; gap: 6px; text-decoration: none; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; }
.index a:hover { border-color: var(--accent); }
.index .row { display: flex; justify-content: space-between; gap: 8px; font-size: .9rem; }
.index .row .num { color: var(--muted); }
.index a.complete .row .num { color: var(--done); }

/* Games */
.game { display: grid; gap: 14px; scroll-margin-top: 16px; }
.game-head { display: grid; gap: 8px; border-top: 2px solid var(--ink); padding-top: 12px; }
.game-head .overall-row .num { color: var(--muted); }
.map { display: grid; gap: 6px; }
.quests { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.quest { background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; display: grid; gap: 10px; }
.quest.done { border-color: color-mix(in srgb, var(--done) 45%, var(--line)); background: var(--done-soft); }
.quest-top { display: flex; align-items: flex-start; gap: 10px; }
.quest-top input[type=checkbox] { width: 20px; height: 20px; margin: 2px 0 0; accent-color: var(--done); flex: none; cursor: pointer; }
.quest-name { font-weight: 600; cursor: pointer; min-width: 0; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.tag { font-size: .75rem; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 1px 8px; }
.details { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: end; padding-left: 30px; }
.field { display: grid; gap: 3px; font-size: .8rem; color: var(--muted); }
.field input[type=date], .field input[type=text] {
  font: inherit; font-size: .9rem; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 6px; padding: 5px 8px;
}
.field input[type=text] { width: min(280px, 100%); }
.field.grow { flex: 1 1 200px; }
.field.grow input { width: 100%; }
.seg.small label { padding: 4px 10px; font-size: .85rem; }

footer { color: var(--muted); font-size: .85rem; border-top: 1px solid var(--line); padding-top: 14px; display: grid; gap: 6px; }
footer p { margin: 0; max-width: 70ch; }

@media (max-width: 520px) {
  .details { padding-left: 0; }
  .tags { margin-left: 30px; width: 100%; }
  .quest-top { flex-wrap: wrap; }
}
/* touch: 44px targets, and 16px fields so an iPhone does not zoom in */
@media (max-width: 760px), (pointer: coarse) {
  button, .seg label, .seg.small label { min-height: 44px; display: inline-flex; align-items: center; }
  .quest-top { min-height: 44px; align-items: center; }
  .quest-top input[type=checkbox] { width: 24px; height: 24px; margin: 0; }
  .quest-name { flex: 1 1 auto; padding: 10px 0; }
  .field input[type=date], .field input[type=text], .panel textarea { font-size: 16px; min-height: 44px; }
}
.site-nav { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.site-nav form { margin: 0; }
@media (prefers-reduced-motion: reduce) { .bar > span { transition: none; } }
</style>

<div class="wrap">
<!--SITE-NAV-->
  <header>
    <h1>Zombies Main Quest Tracker</h1>
    <p class="lede">Every main Easter egg from World at War to Black Ops 7. Tick one off when you finish it and note the date, solo or co-op, and who was in the lobby. Your progress stays in this browser.</p>
    <div class="overall" aria-live="polite">
      <div class="overall-row">
        <span class="overall-count num" id="overall-count">0 <small>/ 0 main quests</small></span>
        <span class="num" id="overall-pct" style="color:var(--muted)">0%</span>
      </div>
      <div class="bar" id="overall-bar"><span></span></div>
    </div>
  </header>

  <p class="notice" id="damaged-notice" hidden>The checklist saved in this browser was damaged and couldn't be read. If you have a backup, use Import to bring it back.</p>
  <p class="notice" id="storage-notice" hidden>This browser isn't letting the page save. Ticks will be lost when you close it, so use Export before you leave.</p>

  <div class="toolbar">
    <div class="seg" role="radiogroup" aria-label="Show">
      <input type="radio" name="filter" id="filter-all" value="all" checked><label for="filter-all">All</label>
      <input type="radio" name="filter" id="filter-left" value="left"><label for="filter-left">Remaining</label>
      <input type="radio" name="filter" id="filter-done" value="done"><label for="filter-done">Done</label>
    </div>
    <div class="actions">
      <button type="button" id="export-btn">Export</button>
      <button type="button" id="import-btn">Import</button>
      <input type="file" id="import-file" accept=".json,application/json" hidden>
    </div>
  </div>

  <div class="panel" id="export-panel" hidden>
    <p>Saving files isn't available here. Copy this text and keep it somewhere safe. Paste it into Import to restore.</p>
    <textarea id="export-text" readonly aria-label="Backup text"></textarea>
    <div class="actions"><button type="button" id="copy-btn">Copy</button><button type="button" id="export-close">Close</button></div>
  </div>

  <div class="panel" id="import-panel" hidden>
    <p>Choose a backup file, or paste backup text below.</p>
    <div class="actions"><button type="button" id="choose-file">Choose file</button></div>
    <textarea id="import-text" aria-label="Paste backup text" placeholder='{"app":"zombies-main-quest-tracker", ...}'></textarea>
    <div class="actions"><button type="button" id="import-check">Load pasted text</button><button type="button" id="import-close">Cancel</button></div>
    <div class="panel" id="import-confirm" hidden style="background:var(--bg)">
      <p id="import-summary"></p>
      <div class="actions"><button type="button" class="primary" id="import-apply">Replace my progress</button><button type="button" id="import-cancel">Keep current</button></div>
    </div>
  </div>
  <p class="status" id="status" role="status"></p>

  <nav class="index" id="index" aria-label="Games"></nav>
  <p class="lede" id="filter-empty" hidden></p>
  <main id="games" style="display:grid;gap:36px"><p id="loading" class="lede">Loading the quest list…</p></main>

  <footer>
    <p id="source-line">Quest list from the Call of Duty Wiki.</p>
    <p>Your checklist is saved in this browser on this device, so another phone, computer or browser starts its own. Clearing this site's data or using a private window erases it. Export makes a backup and Import moves it to another device.</p>
  </footer>
</div>

<script>
(function () {
  "use strict";
  var STORE_KEY = "codz-main-quests-v1";
  var APP_ID = "zombies-main-quest-tracker";
  var data = null;
  var questIndex = Object.create(null);   // id -> quest
  var progress = {};     // id -> {done, date, mode, with}
  var extras = {};       // saved entries for quests not on this list: kept, never shown
  var unsaved = {};
  var storageOk = true;
  var pendingImport = null;

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "class") n.className = attrs[k];
      else if (k in n && k !== "list") n[k] = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    if (text != null) n.textContent = text;
    return n;
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function setStatus(msg) { $("status").textContent = msg || ""; }

  // ---- storage ----
  // What is saved right now: {state: "ok" | "empty" | "damaged" | "blocked", progress, extras}
  function readSaved() {
    var raw;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { return { state: "blocked" }; }
    if (raw === null) return { state: "empty" };
    try {
      var p = JSON.parse(raw).progress;
      if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("shape");
      return { state: "ok", progress: clean(p).progress, extras: unknownIn(p) };
    } catch (e) { return { state: "damaged", raw: raw }; }
  }
  function unknownIn(p) {
    var out = {};
    for (var id in p) if (!questIndex[id]) out[id] = p[id];
    return out;
  }
  function write() {
    try {
      var all = {};
      for (var x in extras) all[x] = extras[x];
      for (var id in progress) all[id] = progress[id];
      var text = JSON.stringify({ version: 1, progress: all });
      localStorage.setItem(STORE_KEY, text);
      storageOk = localStorage.getItem(STORE_KEY) === text;
      if (storageOk) unsaved = {};
    } catch (e) { storageOk = false; }
    $("storage-notice").hidden = storageOk;
    copySoon();
  }
  // Saves one quest. Everything else is re-read first, so a second open tab never undoes what the other one saved.
  function save(id) {
    var now = readSaved(), mine = progress;
    unsaved[id] = true; // stays on this list until a save works, so a failed one is tried again with the next
    if (now.state === "ok") {
      progress = now.progress; extras = now.extras;
      for (var u in unsaved) if (mine[u]) progress[u] = mine[u];
    }
    write();
  }
  async function load() {
    var s = readSaved();
    if (s.state === "damaged") {
      try { localStorage.setItem(STORE_KEY + "-damaged", s.raw); } catch (e) { /* no room for it */ }
    }
    if (s.state === "ok") { progress = s.progress; extras = s.extras; }
    else {
      var copy = await readCopy();
      // starting fresh now could replace a good copy with an empty one, so ask for a reload instead
      if (COPY_URL && !copyReady) throw new Error("copy not checked");
      if (copy) { progress = clean(copy).progress; extras = unknownIn(copy); setStatus("Your saved checklist was restored."); }
      else if (s.state === "damaged") $("damaged-notice").hidden = false;
    }
    if (s.state === "ok" || copy) { copyReady = true; write(); return; }
    try { localStorage.setItem(STORE_KEY + "-test", "1"); localStorage.removeItem(STORE_KEY + "-test"); }
    catch (e) { storageOk = false; }
    $("storage-notice").hidden = storageOk;
  }
  // another tab saved something, or the browser brought this page back from its history: show what is saved now
  function refresh() {
    if (!data) return;
    var s = readSaved();
    if (s.state !== "ok" || !storageOk) return;
    progress = s.progress; extras = s.extras;
    var y = window.scrollY, focus = document.activeElement && document.activeElement.id;
    renderAll();
    window.scrollTo(0, y);
    if (focus && $(focus)) $(focus).focus({ preventScroll: true });
  }
  window.addEventListener("storage", function (ev) { if (ev.key === STORE_KEY) refresh(); });
  window.addEventListener("pageshow", function (ev) { if (ev.persisted) refresh(); });

  // ---- second copy, kept as a cookie by the site (worker/zombies.js): Safari may delete localStorage after a week away ----
  var COPY_URL = document.querySelector('meta[name="qt-copy"]');
  COPY_URL = COPY_URL && COPY_URL.content;
  var COPY_MAX = 6900;
  var copyReady = false;  // never replace the copy before it is known what it holds
  var copyTimer = null;
  function toB64(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function through(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  async function pack(p) {
    var bytes = new TextEncoder().encode(JSON.stringify(p));
    if (!window.CompressionStream) return "0." + toB64(bytes);
    return "1." + toB64(await through(bytes, new CompressionStream("deflate")));
  }
  async function unpack(v) {
    var s = atob(v.slice(2).replace(/-/g, "+").replace(/_/g, "/"));
    var bytes = Uint8Array.from(s, function (c) { return c.charCodeAt(0); });
    if (v[0] === "1") bytes = await through(bytes, new DecompressionStream("deflate"));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  async function readCopy() {
    if (!COPY_URL) return null;
    try {
      var r = await fetch(COPY_URL, { signal: AbortSignal.timeout(4000) });
      if (r.status !== 200 && r.status !== 204) return null;
      copyReady = true;
      return r.status === 200 ? await unpack(await r.text()) : null;
    } catch (e) { return null; }
  }
  function copySoon() {
    if (!COPY_URL || !copyReady) return;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(sendCopy, 600);
  }
  async function sendCopy() {
    try {
      var v = await pack(progress);
      if (v.length > COPY_MAX) { // very long name lists: keep the ticks, dates and solo/co-op
        var slim = {};
        for (var id in progress) { slim[id] = Object.assign({}, progress[id]); delete slim[id].with; }
        v = await pack(slim);
      }
      await fetch(COPY_URL, { method: "POST", body: v, keepalive: true });
    } catch (e) { /* the browser's own save is the main one; this is tried again on the next change or visit */ }
  }

  // Keep only known quest ids and well-formed fields.
  function clean(obj) {
    var out = {}, skipped = 0;
    if (!obj || typeof obj !== "object") return { progress: out, skipped: 0 };
    for (var id in obj) {
      var r = obj[id];
      if (!questIndex[id] || !r || typeof r !== "object") { skipped++; continue; }
      var e = { done: r.done === true };
      if (typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) e.date = r.date;
      if (r.mode === "solo" || r.mode === "coop") e.mode = r.mode;
      if (typeof r.with === "string") e.with = r.with.slice(0, 300);
      out[id] = e;
    }
    return { progress: out, skipped: skipped };
  }

  // ---- rendering ----
  function counts(game) {
    var total = 0, done = 0;
    game.maps.forEach(function (m) { m.quests.forEach(function (q) { total++; if (progress[q.id] && progress[q.id].done) done++; }); });
    return { total: total, done: done };
  }
  function setBar(bar, done, total) {
    var pct = total ? Math.round(done / total * 100) : 0;
    bar.firstElementChild.style.width = pct + "%";
    bar.classList.toggle("full", total > 0 && done === total);
    return pct;
  }

  function renderSummary() {
    var all = 0, allDone = 0;
    data.games.forEach(function (g) {
      var c = counts(g); all += c.total; allDone += c.done;
      var link = $("idx-" + g.id);
      link.querySelector(".num").textContent = c.done + " / " + c.total;
      link.classList.toggle("complete", c.done === c.total);
      setBar(link.querySelector(".bar"), c.done, c.total);
      var head = $("game-" + g.id);
      head.querySelector(".game-count").textContent = c.done + " / " + c.total;
      setBar(head.querySelector(".bar"), c.done, c.total);
    });
    $("overall-count").innerHTML = "";
    $("overall-count").append(String(allDone) + " ", el("small", null, "/ " + all + " main quests"));
    $("overall-pct").textContent = setBar($("overall-bar"), allDone, all) + "%";
    applyFilter();
  }

  function renderQuest(q) {
    var rec = progress[q.id] || {};
    var li = el("li", { class: "quest" + (rec.done ? " done" : ""), "data-id": q.id });
    var top = el("div", { class: "quest-top" });
    var cb = el("input", { type: "checkbox", id: "done-" + q.id });
    cb.checked = !!rec.done;
    var name = el("label", { class: "quest-name", htmlFor: "done-" + q.id }, q.name);
    top.append(cb, name);
    var tags = el("div", { class: "tags" });
    if (q.note) tags.append(el("span", { class: "tag" }, q.note));
    if (tags.childNodes.length) top.append(tags);
    li.append(top);

    var details = el("div", { class: "details" });
    details.hidden = !rec.done;
    var dateField = el("label", { class: "field" }, "Date");
    var dateIn = el("input", { type: "date", id: "date-" + q.id, value: rec.date || "" });
    dateField.append(dateIn);

    var modeWrap = el("div", { class: "field" }, "Lobby");
    var seg = el("div", { class: "seg small", role: "radiogroup", "aria-label": "Solo or co-op for " + q.name });
    var modes = q.mode ? [q.mode] : ["solo", "coop"];
    modes.forEach(function (m) {
      var rid = "mode-" + m + "-" + q.id;
      var r = el("input", { type: "radio", name: "mode-" + q.id, id: rid, value: m });
      r.checked = (rec.mode || (q.mode || "")) === m;
      seg.append(r, el("label", { htmlFor: rid }, m === "solo" ? "Solo" : "Co-op"));
    });
    modeWrap.append(seg);

    var withField = el("label", { class: "field grow" }, "Ran it with");
    var withIn = el("input", { type: "text", id: "with-" + q.id, value: rec.with || "", placeholder: "Names or gamertags", maxLength: 300 });
    withField.append(withIn);
    withField.hidden = (rec.mode || q.mode) !== "coop";
    details.append(dateField, modeWrap, withField);
    li.append(details);

    cb.addEventListener("change", function () {
      var r = progress[q.id] || (progress[q.id] = {});
      r.done = cb.checked;
      if (cb.checked) {
        r.date = today(); dateIn.value = r.date;
        if (q.mode && !r.mode) r.mode = q.mode;
      } else {
        delete r.date; dateIn.value = "";
      }
      li.classList.toggle("done", cb.checked);
      details.hidden = !cb.checked;
      save(q.id); renderSummary();
    });
    dateIn.addEventListener("change", function () { (progress[q.id] = progress[q.id] || {}).date = dateIn.value || undefined; save(q.id); });
    seg.addEventListener("change", function (ev) {
      var r = progress[q.id] = progress[q.id] || {};
      r.mode = ev.target.value;
      withField.hidden = r.mode !== "coop";
      save(q.id);
    });
    withIn.addEventListener("input", function () { (progress[q.id] = progress[q.id] || {}).with = withIn.value; save(q.id); });
    return li;
  }

  function renderAll() {
    var main = $("games"), nav = $("index");
    main.innerHTML = ""; nav.innerHTML = "";
    data.games.forEach(function (g) {
      var link = el("a", { href: "#" + g.id, id: "idx-" + g.id });
      var row = el("span", { class: "row" });
      row.append(el("span", null, g.name), el("span", { class: "num" }, ""));
      var bar = el("span", { class: "bar thin" }); bar.append(el("span"));
      link.append(row, bar);
      link.addEventListener("click", function (ev) { ev.preventDefault(); $(g.id).scrollIntoView({ behavior: "smooth", block: "start" }); });
      nav.append(link);

      var sec = el("section", { class: "game", id: g.id, "aria-labelledby": "h-" + g.id });
      var head = el("div", { class: "game-head", id: "game-" + g.id });
      var hr = el("div", { class: "overall-row" });
      hr.append(el("h2", { id: "h-" + g.id }, g.name), el("span", { class: "num game-count" }, ""));
      var gbar = el("div", { class: "bar thin" }); gbar.append(el("span"));
      head.append(hr, gbar);
      sec.append(head);
      g.maps.forEach(function (m) {
        var mapEl = el("div", { class: "map" });
        mapEl.append(el("h3", null, m.name));
        var ul = el("ul", { class: "quests" });
        m.quests.forEach(function (q) { ul.append(renderQuest(q)); });
        mapEl.append(ul);
        sec.append(mapEl);
      });
      main.append(sec);
    });
    renderSummary();
  }

  function applyFilter() {
    var f = document.querySelector('input[name="filter"]:checked').value;
    document.querySelectorAll(".quest").forEach(function (li) {
      var done = !!(progress[li.dataset.id] && progress[li.dataset.id].done);
      li.hidden = (f === "left" && done) || (f === "done" && !done);
    });
    document.querySelectorAll(".map").forEach(function (m) {
      m.hidden = !m.querySelector(".quest:not([hidden])");
    });
    var anyGame = false;
    document.querySelectorAll(".game").forEach(function (s) {
      s.hidden = !s.querySelector(".map:not([hidden])");
      if (!s.hidden) anyGame = true;
    });
    var empty = $("filter-empty");
    empty.hidden = anyGame;
    empty.textContent = f === "done" ? "No quests marked done yet. Tick one off to see it here." : "Every main quest is done.";
  }
  document.querySelectorAll('input[name="filter"]').forEach(function (r) { r.addEventListener("change", applyFilter); });

  // ---- export ----
  function backupText() {
    var out = {};
    for (var id in progress) if (questIndex[id]) out[id] = progress[id];
    return JSON.stringify({
      app: APP_ID, version: 1, exported: new Date().toISOString(),
      sourceRevision: data.source.revision, progress: out
    }, null, 2);
  }
  function showExportText(text) {
    $("export-text").value = text; $("export-panel").hidden = false; $("import-panel").hidden = true;
  }
  $("export-btn").addEventListener("click", async function () {
    if (!data) return;
    var text = backupText();
    var fname = "zombies-main-quests-" + today() + ".json";
    var dl = null;
    try {
      // Fall back to copyable text quickly when no viewer answers (e.g. the page opened outside claude.ai).
      dl = window.claude && window.claude.use
        ? await Promise.race([window.claude.use("downloads"), new Promise(function (r) { setTimeout(function () { r(null); }, 1500); })])
        : null;
    } catch (e) { dl = null; }
    if (!window.claude) { // on its own site the browser can save the file directly
      var a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: fname });
      document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      setStatus("Backup downloaded as " + fname + ".");
      return;
    }
    if (!dl) { showExportText(text); return; }
    try {
      await dl.save({ filename: fname, data: text });
      setStatus("Backup saved as " + fname + ".");
    } catch (e) {
      if (e && e.code === "declined") { setStatus("Export cancelled."); return; }
      if (e && e.code === "rate_limited") { setStatus("A save prompt is already open. Finish that one first."); return; }
      showExportText(text);
    }
  });
  $("copy-btn").addEventListener("click", function () {
    var ta = $("export-text");
    var fallback = function () { ta.focus(); ta.select(); setStatus("Text selected. Press Ctrl+C or Cmd+C to copy."); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(function () { setStatus("Backup copied."); }, fallback);
    } else fallback();
  });
  $("export-close").addEventListener("click", function () { $("export-panel").hidden = true; });

  // ---- import ----
  $("import-btn").addEventListener("click", function () {
    $("import-panel").hidden = false; $("export-panel").hidden = true; $("import-confirm").hidden = true; $("import-text").value = "";
    setStatus("");
  });
  $("import-close").addEventListener("click", function () { $("import-panel").hidden = true; pendingImport = null; });
  $("choose-file").addEventListener("click", function () { $("import-file").value = ""; $("import-file").click(); });
  $("import-file").addEventListener("change", function () {
    var f = $("import-file").files[0];
    if (!f) return;
    if (f.size > 2000000) { setStatus("That file is too large to be a backup from this page."); return; }
    var reader = new FileReader();
    reader.onload = function () { checkImport(String(reader.result)); };
    reader.onerror = function () { setStatus("Couldn't read that file. Try pasting its text instead."); };
    reader.readAsText(f);
  });
  $("import-check").addEventListener("click", function () { checkImport($("import-text").value); });

  function checkImport(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { setStatus("That isn't valid backup text. Paste the whole export, from the first { to the last }."); return; }
    if (!parsed || typeof parsed !== "object") { setStatus("That backup is empty."); return; }
    if (parsed.app && parsed.app !== APP_ID) { setStatus("That file is from a different app, so it wasn't loaded."); return; }
    var res = clean(parsed.progress || parsed);
    var n = 0, done = 0;
    for (var id in res.progress) { n++; if (res.progress[id].done) done++; }
    if (!n) { setStatus("No quests in that backup match this list, so nothing was loaded."); return; }
    pendingImport = res.progress;
    var cur = 0; for (var k in progress) if (progress[k].done) cur++;
    $("import-summary").textContent = "This backup has " + done + " quest" + (done === 1 ? "" : "s") + " marked done" +
      (res.skipped ? " (" + res.skipped + " unrecognised entr" + (res.skipped === 1 ? "y" : "ies") + " ignored)" : "") +
      ". You currently have " + cur + " done. Replace your progress with the backup?";
    $("import-confirm").hidden = false;
    setStatus("");
  }
  $("import-apply").addEventListener("click", function () {
    if (!pendingImport) return;
    progress = pendingImport; pendingImport = null;
    copyReady = true;
    write(); renderAll();
    $("damaged-notice").hidden = true;
    $("import-panel").hidden = true;
    setStatus("Backup loaded.");
  });
  $("import-cancel").addEventListener("click", function () { pendingImport = null; $("import-confirm").hidden = true; setStatus("Kept your current progress."); });

  // ---- boot ----
  fetch("quests.json", { cache: "no-cache" }).then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(async function (json) {
    data = json;
    data.games.forEach(function (g) { g.maps.forEach(function (m) { m.quests.forEach(function (q) { questIndex[q.id] = q; }); }); });
    await load();
    var s = data.source;
    var line = $("source-line"); line.textContent = "Quest list from the ";
    line.append(el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.site + " page “" + s.title + "”"),
      ", revision of " + s.revision + " (", el("a", { href: s.historyUrl, target: "_blank", rel: "noopener" }, "history"),
      "), " + s.license + ". Names are copied as that page writes them. Black Ops 6 and 7 quests without a name there are listed as “Main Quest”.");
    renderAll();
  }).catch(function () {
    $("games").innerHTML = "";
    $("games").append(el("p", { class: "notice" }, "The checklist didn't load. Check your connection, then reload the page."));
  });
})();
</script>`;

export function renderTracker() {
  return HEAD + `<meta name="qt-copy" content="/zombies/copy">\n` + PAGE.replace("</style>", "body { margin: 0; }\n</style>\n</head>\n<body>").replace("<!--SITE-NAV-->", NAV) + "\n</body>\n</html>";
}

// error is always one of the fixed sentences in worker/zombies.js
export function renderLogin({ ready = true, error = "" } = {}) {
  const css = /<style>[\s\S]*?<\/style>/.exec(PAGE)[0];
  const form = ready
    ? `<form method="post" action="/zombies/login" class="panel">
<label for="pw">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required autofocus${error ? ' aria-describedby="err"' : ""}>
${error ? `<p class="notice" id="err" role="alert">${error}</p>` : ""}
<button type="submit" class="primary">Continue</button>
<p class="lede">You'll stay signed in on this device for 90 days.</p>
</form>`
    : `<p class="lede">Not available yet.</p>`;
  return HEAD + `<title>Private</title>
${css}
<style>body{margin:0}main{max-width:380px;margin:12vh auto 0;display:grid;gap:18px}#pw{font:inherit;font-size:16px;min-height:44px;width:100%;padding:8px 10px;background:var(--bg);color:var(--ink);border:1px solid var(--muted);border-radius:8px}main button{min-height:44px}</style>
</head>
<body>
<main><a href="/">← nathanskown.dev</a><h1>Private</h1><p class="lede">Enter the password to continue.</p>${form}</main>
</body>
</html>`;
}
