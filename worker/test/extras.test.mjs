// The NFL division math behind the scenario lab and game importance, checked against counting every outcome one by one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const window = {};
vm.runInNewContext(await readFile(new URL("../../assets/nfl-race.js", import.meta.url), "utf8"), { window, SD: { project: (m, a, h) => ({ pHome: m[h + a] }) } });
const { build, chances, pct } = window.NFLRace;

function brute({ ids, wins, left }, fixed, homeWins) {
  const out = Object.fromEntries(ids.map((id) => [id, 0]));
  for (let bits = 0; bits < 2 ** left.length; bits++) {
    let w = 1; const t = { ...wins };
    left.forEach((g, j) => { const home = !!(bits & (1 << j)), p = j === fixed ? Number(homeWins) : g.p; w *= home ? p : 1 - p; const k = home ? g.h : g.a; if (k in t) t[k]++; });
    const top = Math.max(...Object.values(t)), l = ids.filter((id) => t[id] === top);
    for (const id of l) out[id] += w / l.length;
  }
  return out;
}

const left = [["A", "B", .6], ["C", "D", .35], ["B", "X", .7], ["Y", "A", .45], ["D", "A", .2], ["C", "Z", .5], ["B", "C", .55]].map(([h, a, p]) => ({ h, a, p }));
const race = { ids: ["A", "B", "C", "D"], wins: { A: 9, B: 9.5, C: 8, D: 7 }, left };

test("division chances match counting every outcome, before and after a fixed result", () => {
  for (const [i, home] of [[-1, true], [0, true], [0, false], [3, true], [6, false]]) {
    const x = chances(race, i, home), y = brute(race, i, home);
    for (const id of race.ids) assert.ok(Math.abs(x[id] - y[id]) < 1e-12, `${id} ${x[id]} ${y[id]}`);
    assert.ok(Math.abs(Object.values(x).reduce((s, v) => s + v, 0) - 1) < 1e-12);
  }
});

test("a finished season gives the title to the leader and splits a tie", () => {
  assert.equal(chances({ ...race, left: [] }).B, 1);
  assert.equal(chances({ ...race, wins: { A: 9, B: 9, C: 1, D: 1 }, left: [] }).A, .5);
});

test("only finished games count as wins, ties count half, and called-off games are left out", () => {
  const g = (id, h, a, hs, as, state, done) => ({ id, h, a, hs, as, state, done });
  const r = build([{ id: "A" }, { id: "B" }], [g(1, "A", "X", 20, 10, "post", true), g(2, "A", "B", 7, 7, "post", true), g(3, "B", "A", 3, 0, "in", false), g(4, "B", "Y", null, null, "post", false)], { BA: .5 });
  assert.deepEqual({ ...r.wins }, { A: 1.5, B: .5 });
  assert.equal(r.left.length, 1);
  assert.ok(r.ok);
  assert.equal(pct(.0004), "<0.1%");
});
