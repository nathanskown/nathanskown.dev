// The browser reads the settled share count and never works one out: pipeline/share_units.py does that (tools/test_shares.py).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { form4Rows, splitList } from "../quote.js";

const code = readFileSync(new URL("../../assets/dc-runtime.js", import.meta.url), "utf8");
const page = (n) => readFileSync(new URL(`../../src/finance/${n}.dc.html`, import.meta.url), "utf8");
function runtime(fetch) {
  const window = {}, NOW = Date.parse("2026-12-22T17:00:00-05:00");
  class Clock extends Date {
    static now() { return NOW; }
    constructor(...a) { super(...(a.length ? a : [NOW])); }
  }
  vm.runInNewContext(code, { window, fetch, location: { pathname: "/finance/" }, Date: Clock, document: { documentElement: { dataset: {} }, addEventListener() {} } });
  return window;
}
const { F } = runtime();
const plain = (x) => JSON.parse(JSON.stringify(x));
// a year of daily closes: price(day) in today's units
const chart = (price) => { const t = [], c = []; for (let d = Date.parse("2025-12-22T21:00:00Z"); d <= Date.parse("2026-12-22T21:00:00Z"); d += 86400000) { t.push(d / 1000); c.push(price(new Date(d).toISOString().slice(0, 10))); } return { t, c }; };
const quote = (price, now) => ({ quote: { price: now }, charts: { "1Y": chart(price) } });

test("the stored count is used, with its age checked", () => {
  assert.equal(F.shareCount({ now: { shares: 100, date: "2026-10-28", ratio: 1 } }).shares, 100);
  assert.equal(F.shareCount({ now: { shares: 100, date: "2025-12-31", ratio: 5, annual: true } }).shares, 100);
  assert.equal(F.shareCount({ now: { shares: 100, date: "2025-12-31" } }).shares, null);
});
test("a ticker with no file uses its own recent SEC count, but not a yearly foreign filer's", () => {
  const fin = { shares: 50, sharesAsOf: "2026-10-28" };
  assert.equal(F.shareCount(null, fin).shares, 50);
  assert.equal(F.shareCount(null, { ...fin, annual: true }).shares, null);
  assert.equal(F.shareCount(null, { ...fin, sharesAsOf: "2026-03-01" }).shares, null);
  assert.equal(F.shareCount({ now: { why: "The receipt ratio could not be confirmed.", ratio: 1 } }, fin).shares, null);
});
test("a split newer than the count is applied once", () => {
  // 116.7M shares counted on Nov 3, then 1-for-10 on Dec 15: 11.67M
  const q = { splits: [["2026-12-15", 0.1]] }, fin = { shares: 116.7e6, sharesAsOf: "2026-11-03" };
  assert.equal(Math.round(F.shareCount(null, fin, q).shares), 11670000);
  assert.equal(F.shareCount(null, { ...fin, sharesAsOf: "2026-12-16" }, q).shares, 116.7e6);
  // the nightly build already applied it (dated a day apart): not twice
  assert.equal(F.shareCount({ now: { shares: 11.67e6, date: "2026-11-03", splits: [["2026-12-14", 0.1]] } }, fin, q).shares, 11.67e6);
  // the build ran before the split
  const b = F.shareCount({ now: { shares: 116.7e6, own: 116.7e6, date: "2026-11-03", unit: 1 } }, fin, q);
  assert.deepEqual([Math.round(b.shares), b.unit], [11670000, 0.1]);
  const at = Date.parse("2026-12-15T14:30:00Z") / 1000;
  assert.deepEqual(splitList({ a: { date: at, numerator: 1, denominator: 10 }, b: { date: at - 900 * 86400, numerator: 2, denominator: 1 } }, Date.parse("2026-12-22T22:00:00Z")), [["2026-12-15", 0.1]]);
});
test("ownership files load alone and unchanged: a missing or broken Screener file cannot affect them", async () => {
  const asked = [], file = { sym: "GLD", tiles: { inst: 38.9 }, so: 361800000, trend: [] };
  const w = runtime(async (u) => { asked.push(u); return { ok: true, json: async () => plain(file) }; });
  assert.deepEqual(plain(await w.DC.load("/data/finance/ownership/GLD.json")), file);
  assert.equal(asked.length, 1);
  for (const n of ["Main", "IR", "Ownership"]) assert.ok(!page(n).includes("screener.json"), n + " asks for the Screener file");
  assert.ok(!code.includes("screener.json"));
});
test("insider buys before a reverse split are kept in the total", () => {
  // 1-for-20 on Nov 17: $0.50 then is $10 in today's units. 400,000 shares at $0.50 = $200,000 bought
  const now = { ratio: 1, splits: [["2026-11-17", 0.05]] };
  const i = F.safeTrades({ rows: [{ code: "P", date: "2026-09-10", shares: 400000, price: 0.5 }], buyers: 1, trades: [["2026-09-10", "P", 400000, 0.5, 0]] }, quote(() => 10, 10), now);
  assert.equal(i.net, 200000);
  assert.equal(i.partial, false);
  assert.equal(i.rows[0].price, 0.5);
});
test("a price that is wrong for its day is left out and the total is called partial", () => {
  const i = F.safeTrades({ rows: [{ code: "P", date: "2026-09-10", shares: 100, price: 10 }], trades: [["2026-09-10", "P", 100, 10, 0], ["2026-09-11", "S", 1000, 950, 0]] }, quote(() => 10, 10), { ratio: 1 });
  assert.equal(i.net, 1000);
  assert.equal(i.skipped, 1);
  assert.equal(i.partial, true);
});
test("the total covers the whole year, not only the rows on the page", () => {
  const trades = Array.from({ length: 40 }, (_, k) => ["2026-10-01", "S", 100, 10, 0]);
  const i = F.safeTrades({ rows: trades.slice(0, 12).map(([date, c, shares, price]) => ({ code: c, date, shares, price })), sales: 40, trades }, quote(() => 10, 10), { ratio: 1 });
  assert.equal(i.net, -40000);
});
test("a share price that rose twelvefold does not hide trades made earlier in the year", () => {
  const i = F.safeTrades({ rows: [], trades: [["2026-01-05", "P", 10, 5, 0]] }, quote((d) => d < "2026-03-01" ? 5 : 60, 60), { ratio: 1 });
  assert.equal(i.net, 50);
});
test("home-market share trades behind a receipt are kept and labeled", () => {
  const i = F.safeTrades({ rows: [{ code: "S", date: "2026-10-01", shares: 1000, price: 70.14 }], trades: [["2026-10-01", "S", 1000, 70.14, 0]] }, quote(() => 350, 350), { ratio: 5 });
  assert.equal(i.rows[0].ordinary, true);
  assert.equal(Math.round(i.net), -70140);
  assert.equal(i.ordinary, true);
});
test("prices filed in another currency stay hidden", () => {
  const xml = '<x><rptOwnerName>DOE JANE</rptOwnerName><nonDerivativeTransaction><transactionCoding><transactionCode>P</transactionCode></transactionCoding><transactionDate><value>2026-10-01</value></transactionDate><transactionShares><value>10</value></transactionShares><transactionPricePerShare><value>3000</value><footnoteId id="F1"/></transactionPricePerShare></nonDerivativeTransaction><footnote id="F1">Price in Argentine pesos</footnote></x>';
  const rows = form4Rows(1, xml, "2026-10-02");
  if (rows.length) assert.equal(rows[0].price, null);
  const i = F.safeTrades({ rows: [{ code: "P", date: "2026-10-01", shares: 10, price: null, foreign: true }], trades: [["2026-10-01", "P", 10, null, 1]] }, quote(() => 10, 10), { ratio: 5 });
  assert.equal(i.net, null);
  assert.equal(i.rows[0].price, null);
  // even when the peso figure happens to look like a normal price
  const j = F.safeTrades({ rows: [{ code: "P", date: "2026-10-01", shares: 10, price: 10, value: 100, foreign: true }], trades: [["2026-10-01", "P", 10, 10, 1], ["2026-10-01", "P", 1, 10, 0]] }, quote(() => 10, 10), { ratio: 1 });
  assert.equal(j.net, 10);
  assert.equal(j.partial, true);
  assert.equal(j.rows[0].price, null);
});
