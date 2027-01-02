// Round 51: Back closes a window over the menu, a scoreless Derby link has nothing to beat, Opening Day looks back.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "../wip/dingers", f), "utf8"), app = read("js/app.js");

/* 1. run the real Back code against a stand-in browser history */
const from = app.lastIndexOf("\n", app.indexOf("let stepping")), to = app.indexOf("\n  function show(screen)");
assert.ok(from > 0 && to > from, "the Back code sits in front of show()");
function phone() {
  const entries = [{ state: null }]; let at = 0, pop, watch, open = null; const jobs = [];
  const history = { get state() { return entries[at].state; }, pushState(s) { entries.length = at + 1; entries.push({ state: s }); at++; }, replaceState(s) { entries[at].state = s; }, back() { jobs.push(() => { if (at === 0) { out.left = true; return; } at--; pop({ state: entries[at].state }); }); } };
  const el = { dataset: { screen: "home" } }, win = { close() { open = null; jobs.push(() => watch()); } };
  const document = { querySelector: (q) => q === "dialog[open]" ? open : null, querySelectorAll: () => open ? [open] : [], documentElement: {} };
  const location = { hash: "", pathname: "/", search: "" }, hear = (t, f) => { if (t === "popstate") pop = f; };
  class MutationObserver { constructor(f) { watch = f; } observe() {} }
  const goHome = () => { el.dataset.screen = "home"; };
  new Function("app", "document", "history", "location", "addEventListener", "window", "self", "MutationObserver", "goHome", app.slice(from, to))(el, document, history, location, hear, { addEventListener: hear }, { addEventListener: hear }, MutationObserver, goHome);
  const run = () => { while (jobs.length) jobs.shift()(); };
  const out = { left: false, open() { open = win; watch(); run(); }, close() { win.close(); run(); }, back() { history.back(); run(); }, isOpen: () => !!open, depth: () => at };
  return out;
}
{ const p = phone(); p.open(); p.back(); assert.equal(p.isOpen(), false, "Back closes the window"); assert.equal(p.left, false, "and stays in the game"); p.back(); assert.equal(p.left, true, "the next Back leaves as before"); }
{ const p = phone(); p.open(); p.close(); assert.equal(p.depth(), 0, "closing it by hand leaves no spare step behind"); p.back(); assert.equal(p.left, true); }
{ const p = phone(); for (let i = 0; i < 5; i++) { p.open(); p.close(); } assert.equal(p.depth(), 0, "opening and closing five times adds nothing"); }

/* 2. a round with no score sends a plain link, not "a friend scored 0" */
const line = app.match(/const derbyUrl = (.+?;) \/\//)[1].replace(/;$/, ""), url = new Function("game", "return " + line)({ key: "derby-a@mill" });
assert.equal(url(0), "https://nathanskown.dev/wip/dingers/?derby=0");
assert.equal(url(7), "https://nathanskown.dev/wip/dingers/?derby=7&round=derby-a%40mill&dv=1");

/* 3. the Opening Day scene plays after that game, so it is told as a look back */
assert.match(read("js/career-journey.js"), /"Opening Day","Before the first pitch, the tunnel went quiet\."/);
console.log("Round 51 passed");
