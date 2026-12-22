import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../../assets/dc-runtime.js", import.meta.url), "utf8");
const epoch = stamp => Date.parse("2026-12-" + stamp + "-05:00");
function runtime(now) {
  const window = {};
  class Clock extends Date {
    static now() { return epoch(now); }
    constructor(...args) { super(...(args.length ? args : [Clock.now()])); }
  }
  vm.runInNewContext(code, {window, location:{pathname:"/finance/"}, Date: Clock, document: {documentElement: {dataset:{}}, addEventListener() {}}});
  return window.F;
}
test("NYSE session labels use the trade time and exchange calendar", () => {
  for (const [now, trade, label] of [
    ["22T08:00", "22T07:45", "AS OF TUE 7:45 AM"],
    ["22T15:40", "22T15:30", ""],
    ["22T16:10", "22T15:30", "AS OF TUE 3:30 PM"],
    ["23T08:00", "22T15:30", "AS OF TUE 3:30 PM"],
    ["23T08:00", "22T15:59:56", "TUE CLOSE"],
    ["23T11:00", "22T16:00", "TUE CLOSE"],
    ["24T13:20", "24T12:30", "AS OF THU 12:30 PM"],
    ["24T13:20", "24T12:59:59", "THU CLOSE"],
    ["25T11:00", "24T13:00", "THU CLOSE"],
    ["26T11:00", "24T12:30", "AS OF THU 12:30 PM"],
  ]) assert.equal(runtime(now).sess(epoch(trade)/1000), label, now + " " + trade);
});
test("unavailable screener preserves filed ownership", () => {
  const own = {so: 100, tiles: {inst: 86.4}};
  assert.equal(runtime("23T08:00").ownership(own, {kind:"unknown",shares:null}).tiles.inst, 86.4);
});
