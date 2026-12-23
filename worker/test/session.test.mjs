// The price, its change and its chart must describe one trading session (Dec 22, 2026: they did not).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { prevClose, settle } from "../session.js";

const at = (s) => Date.parse(s + "-05:00") / 1000;
const bars = [["2026-12-17T09:30", 7196.6], ["2026-12-18T09:30", 7301.33], ["2026-12-21T09:30", 7349.16], ["2026-12-22T09:30", null]].map(([t, c]) => [at(t), c]);
const chart = { t: [at("2026-12-22T09:30"), at("2026-12-22T15:55")], c: [7320, 7315.88] };
const meta = (price, time, prev) => ({ regularMarketPrice: price, regularMarketTime: at(time), chartPreviousClose: prev });

test("a previous close two sessions old is replaced by the prior day's bar", () => {
  const q = settle({ ...chart, meta: meta(7318.07, "2026-12-22T16:36", 7301.33) }, bars, 6);
  assert.deepEqual([q.price, q.prev], [7318.07, 7349.16]);
  assert.ok(q.price < q.prev, "a fall is not shown as a rise");
});
test("a price rolled back behind its own chart gives way to the last bar", () => {
  const q = settle({ ...chart, meta: meta(7349.16, "2026-12-21T16:00", 7301.33) }, bars, 6);
  assert.deepEqual([q.price, q.time, q.prev], [7315.88, at("2026-12-22T15:55"), 7349.16]);
});
test("before the open the prior session keeps its own comparison", () => {
  const q = settle({ t: [at("2026-12-21T15:55")], c: [7348.5], meta: meta(7349.16, "2026-12-21T16:00", 7301.33) }, bars, 6);
  assert.deepEqual([q.price, q.prev], [7349.16, 7301.33]);
});
test("an empty prior bar uses the quoted close only when it is not an older one", () => {
  const b = [[at("2026-12-20T19:00"), 44984.32], [at("2026-12-21T19:00"), null], [at("2026-12-22T19:00"), 47018]];
  assert.equal(prevClose(b, at("2026-12-22T23:20"), 47973.51), 47973.51);
  assert.equal(prevClose([[1, 40000], ...b], at("2026-12-22T23:20"), 44984.32), null);
});
test("over a weekend or holiday Friday's move stays Friday's; a missing session or no bars gives no change", () => {
  assert.equal(prevClose(bars, at("2026-12-18T16:00"), 1), 7196.6);
  assert.equal(prevClose([bars[0], [at("2026-12-29T09:30"), 1]], at("2026-12-29T10:00"), 7000, 6), null);
  assert.equal(prevClose([], at("2026-12-22T16:00"), 7301.33), null);
});
test("a day missing from the daily bars is not skipped over", () => {
  // Dec 23, 2026: no Dec 22 bar for any stock, and CDNS +0.3% was shown as -13.6%
  const b = [[at("2026-12-18T09:30"), 324.33], [at("2026-12-21T09:30"), 322.41], [at("2026-12-23T09:30"), 278.68]];
  assert.equal(prevClose(b, at("2026-12-23T16:00"), 277.71, 6), 277.71);
  assert.equal(prevClose(b, at("2026-12-23T16:00"), 322.41, 6), null, "Monday's close is not Tuesday's");
  assert.equal(prevClose(b, at("2026-12-23T16:00"), null, 6), null);
  const h = [[at("2026-12-24T09:30"), 10], [at("2026-12-28T09:30"), 11]];
  assert.equal(prevClose(h, at("2026-12-28T16:00"), null, 6), 10, "over Christmas and a weekend the prior session is Thursday");
});
test("futures: today's live bar is not its own comparison", () => {
  const b = [[at("2026-12-21T00:00"), 3635.9], [at("2026-12-22T00:00"), 3607.3], [at("2026-12-22T23:13"), 3608.8]];
  assert.equal(prevClose(b, at("2026-12-22T23:13"), 3607.3), 3607.3);
});

const window = {};
vm.runInNewContext(readFileSync(new URL("../../assets/dc-runtime.js", import.meta.url), "utf8"),
  { window, location: { pathname: "/finance/" }, fetch() {}, document: { documentElement: { dataset: {} }, addEventListener() {} } });
test("an older live quote never replaces a newer saved one", () => {
  const saved = [{ id: "spx", price: 7318.07, prev: 7349.16, pct: -0.42, time: at("2026-12-22T16:36") }];
  const same = (live) => JSON.parse(JSON.stringify(window.F.newerTiles(saved, live)))[0];
  assert.equal(same([{ id: "spx", price: 7349.16, prev: 7301.33, time: at("2026-12-21T16:00") }]).price, 7318.07);
  assert.equal(same([{ id: "spx", price: 7320, prev: null, pct: null, time: at("2026-12-22T16:50") }]).prev, 7349.16);
  assert.equal(same([{ id: "spx", price: 7400, prev: null, pct: null, time: at("2026-12-23T10:00") }]).pct, null);
  // a saved file still carrying the wrong comparison close is put right by the live check
  const wrong = [{ ...saved[0], prev: 7301.33, pct: 0.229 }];
  const fixed = window.F.newerTiles(wrong, [{ id: "spx", price: 7315.88, prev: 7349.16, time: at("2026-12-22T15:55") }])[0];
  assert.equal(fixed.price, 7318.07);
  assert.equal(fixed.pct.toFixed(2), "-0.42");
  assert.equal(window.F.newerTiles([], saved).length, 1);
});
