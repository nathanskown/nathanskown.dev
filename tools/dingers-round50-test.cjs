// Round 50: the phone's Back goes home before it leaves, and a very short sideways screen shows what you have to pick.
const assert = require("node:assert/strict"), fs = require("node:fs");
globalThis.MutationObserver ??= class { observe() {} }; // the page watches its windows (Round 51 tests that part)
const read = (f) => fs.readFileSync(require.resolve("../wip/dingers/" + f), "utf8");

/* 1. Back, run against a small stand-in for the browser's history */
{
  const src = read("js/app.js"), from = src.indexOf("let stepping = false"), to = src.indexOf("app.dataset.screen = screen;", from);
  assert(from > 0 && to > from);
  const game = () => {
    const w = { stack: [null], at: 0, fire: null, dialog: null, stay: false, left: false };
    const history = { get state() { return w.stack[w.at]; }, pushState(s) { w.stack.length = w.at + 1; w.stack.push(s); w.at++; }, back() { w.queue = true; } };
    w.back = () => { if (w.at === 0) { w.left = true; return; } w.at--; w.fire(); w.settle(); };
    w.settle = () => { while (w.queue) { w.queue = false; w.at--; w.fire(); } };
    const app = { dataset: { screen: "home" } }, location = { hash: "" }; w.app = app; w.location = location;
    const document = { querySelector: () => w.dialog, querySelectorAll: () => (w.dialog ? [w.dialog] : []) };
    const make = new Function("history", "app", "location", "document", "$", "addEventListener", "goHome", src.slice(from, to) + "app.dataset.screen = screen; } return show;");
    w.show = (s) => { w.raw(s); w.settle(); };
    w.raw = make(history, app, location, document, () => ({}), (_, f) => { w.fire = f; }, () => { if (!w.stay) w.raw("home"); });
    return w;
  };
  let w = game(); w.show("career"); w.back(); assert.equal(w.app.dataset.screen, "home"); assert(!w.left); w.back(); assert(w.left, "from home, Back leaves as it always did");
  w = game(); w.show("play"); w.show("day"); w.show("home"); assert.equal(w.at, 0, "home by the logo leaves no dead step behind"); w.back(); assert(w.left);
  w = game(); w.show("play"); w.stay = true; w.back(); assert.equal(w.app.dataset.screen, "play"); assert(!w.left); w.stay = false; w.back(); assert.equal(w.app.dataset.screen, "home", "a pitch to finish, then home");
  w = game(); w.show("career"); w.dialog = { close() { w.dialog = null; } }; w.back(); assert.equal(w.app.dataset.screen, "career"); assert.equal(w.dialog, null, "a window closes first"); w.back(); assert.equal(w.app.dataset.screen, "home");
  w = game(); w.show("play"); w.location.hash = "#main"; w.stack.push(null); w.at++; w.fire(); assert.equal(w.app.dataset.screen, "play", "Skip to content is not Back");
}
assert.match(read("js/app.js"), /arrow\.addEventListener\("click", \(e\) => \{ if \(app\.dataset\.screen === "home"/, "the arrow inside Career goes to the game's own menu");
/* 2. sideways in Safari: no tip or picture ahead of the choice; buttons stay thumb-sized; the notch margin counts */
{
  const css = read("css/dingers.css"), i = css.indexOf("(max-height:320px) and (min-width:560px)"); assert(i > 0);
  const rule = css.slice(i, css.indexOf("\n}", i));
  assert.match(rule, /#sitQ \{display:none\}/); assert.match(rule, /\.cr-art \{display:none\}/);
  for (const m of rule.matchAll(/min-height:(\d+)px/g)) assert(+m[1] >= 44);
  for (const m of css.matchAll(/^.*\.dg-abtag \{ right: calc\((?:312|352)px.*$/gm)) assert.match(m[0], /safe-area-inset-right/);
  assert.equal([...css.matchAll(/\.dg-abtag \{ right: calc\((?:312|352)px/g)].length, 2);
}
console.log("Round 50 passed");
