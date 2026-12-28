import test from "node:test";
import assert from "node:assert/strict";
import {trimCaps, handleMarketCaps} from "../market-caps.js";

test("only complete, normalized Nasdaq references are relayed", () => {
  const rows = Array.from({length:3000}, (_,i) => ({symbol:["AAPL","MSFT","NVDA"][i] || "T"+i, marketCap:"$1,234", lastsale:"$10.50", name:"ignored"}));
  assert.deepEqual(trimCaps({data:{rows}}).data.rows[0], {symbol:"AAPL",marketCap:1234,lastsale:10.5});
  for (const lastsale of ["0","-1","NaN","Infinity","N/A"]) {
    rows[0].lastsale = lastsale;
    assert.equal(trimCaps({data:{rows}}), null);
  }
  assert.equal(trimCaps({data:{rows:Array(3000).fill(rows[1])}}), null);
  assert.equal(trimCaps({}), null);
});

test("relay rejects arbitrary parameters and writes", async () => {
  const url = "https://nathanskown.dev/api/market-caps";
  assert.equal((await handleMarketCaps(new Request(url+"?url=test"))).status,400);
  assert.equal((await handleMarketCaps(new Request(url,{method:"POST"}))).status,405);
});
