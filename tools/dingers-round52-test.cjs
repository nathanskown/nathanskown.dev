// Round 52: "an 8-3 win" in the October film and the recap, Settings choices uncut on phones, no focus box through titles.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "../wip/dingers", f), "utf8");

const film = read("js/career-plays.js").match(/\$\{line\(best\)\} (in a\$\{.+?\} \$\{score\(best\)\})/); assert.ok(film, "the October film's best night");
const say = (sc) => new Function("best", "score", "return `" + film[1] + "`")({}, () => sc);
for (const [sc, want] of [["8–3", "in an 8–3"], ["11–2", "in an 11–2"], ["18–4", "in an 18–4"], ["5–3", "in a 5–3"], ["1–0", "in a 1–0"], ["10–8", "in a 10–8"], ["12–1", "in a 12–1"]]) assert.equal(say(sc), want);

const lead = read("js/scorebook.js").match(/let (a\$\{.+?\} \$\{F\.blown\}-run lead)/); assert.ok(lead, "the recap's blown lead");
const blew = (n) => new Function("F", "return `" + lead[1] + "`")({ blown: n });
assert.equal(blew(8), "an 8-run lead"); assert.equal(blew(3), "a 3-run lead"); assert.equal(blew(11), "an 11-run lead");

const css = read("css/dingers.css");
assert.match(css, /@media \(max-width:520px\) \{\s*#settingsDlg label:has\(select\) \{display:grid/);
assert.match(css, /:is\(h1,h2,h3\)\[tabindex="-1"\]:focus-visible \{outline:none\}/);
console.log("Round 52 passed");
