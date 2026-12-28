import test from "node:test";
import assert from "node:assert/strict";
import {addSnapshot} from "../snapshot.js";

test("page-specific snapshots escape source text and use the right data", async t => {
  let handler;
  const original = globalThis.HTMLRewriter;
  t.after(() => { globalThis.HTMLRewriter = original; });
  globalThis.HTMLRewriter = class {
    on(selector, cb) { if (selector === ".dc-snap") handler = cb; return this; }
    transform(resp) { return resp; }
  };
  const files = {
    "/data/finance/notes/2026-10.json": {month:"2026-10",sections:[{h:"Q2",items:["<draft>"]}]},
    "/data/finance/macro.json": {tiles:[{label:"CPI",value:"3%",period:"October"}]},
    "/data/sports/teams.json": {leagues:{nfl:[{id:"1",name:"Test Club"}]}},
    "/data/sports/model/nfl.json": {teams:{"1":{rating:3}},odds:{"1":{playoff:0.717}}},
  };
  const env = {ASSETS:{fetch:async req => Response.json(files[new URL(req.url).pathname])}};
  async function snap(path) {
    handler = null;
    const url = new URL(path,"https://nathanskown.dev");
    addSnapshot(new Response("",{headers:{"content-type":"text/html"}}),url,env,{});
    let html = "";
    await handler.element({getAttribute:()=>path.split("/")[1], setInnerContent:value=>{html=value;}});
    return html;
  }
  assert.match(await snap("/finance/notes/?m=2026-10"), /November estimated.*&lt;draft&gt;/);
  assert.match(await snap("/finance/macro/"), /<table>.*CPI.*3%/);
  assert.match(await snap("/sports/odds/"), /Test Club.*71.7%/);
  assert.match(await snap("/sports/teams/"), /Test Club.*3/);
});
