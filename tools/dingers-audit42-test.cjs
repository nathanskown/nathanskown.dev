// The fixes from the Jan 1, 2027 audit, each held in place. Run: node tools/dingers-audit42-test.cjs
const fs=require("fs"),path=require("path"),vm=require("vm"),assert=require("assert/strict");
const D=path.join(__dirname,"../wip/dingers/"),app=fs.readFileSync(D+"js/app.js","utf8"),html=fs.readFileSync(D+"index.html","utf8"),css=fs.readFileSync(D+"css/dingers.css","utf8");
let n=0;const ok=async(what,fn)=>{await fn();n++;console.log("ok  "+what)};
const line=(start)=>{const l=app.split("\n").find(x=>x.trim().startsWith(start));assert.ok(l,"missing: "+start);return l};

(async()=>{
await ok("the Derby window left open past midnight moves to the new day, and only then",()=>{
  const c=vm.createContext({day:"2026-12-31",open:true,opened:0});
  vm.runInContext(`const today=()=>day,$=()=>({open});let derbyShown="2026-12-31";const openDerby=()=>{derbyShown=today();opened++};${line("function newDay()")}`,c);
  const run=()=>{vm.runInContext("newDay()",c);return c.opened};
  assert.equal(run(),0);c.day="2027-01-01";assert.equal(run(),1);assert.equal(run(),1);
  c.open=false;c.day="2027-01-02";assert.equal(run(),1);
});
await ok("Play never starts a park the window didn't name",()=>{
  const c=vm.createContext({day:"2026-12-31",started:0,opened:0});
  vm.runInContext(`const today=()=>day;let derbyShown="2026-12-31",tap;const openDerby=()=>{derbyShown=today();opened++},startDerby=()=>{started++},$=()=>({addEventListener:(_,f)=>{tap=f},close(){}});${line('$("dkPlay").addEventListener')}`,c);
  vm.runInContext("tap()",c);assert.deepEqual([c.started,c.opened],[1,0]);
  c.day="2027-01-01";vm.runInContext("tap()",c);assert.deepEqual([c.started,c.opened],[1,1]);
  vm.runInContext("tap()",c);assert.deepEqual([c.started,c.opened],[2,1]);
});
await ok("a leaderboard asked for before midnight isn't shown as the new day's",async()=>{
  const at=app.indexOf("async function loadBoard()"),fn=app.slice(at,app.indexOf("\n  }",at)+4);
  const asked=[],c=vm.createContext({day:"2026-12-31",asked});
  vm.runInContext(`var boardData;const today=()=>day,renderBoard=()=>{},$=()=>({}),api=async p=>{asked.push(p);day="2027-01-01";return {ok:true,day:p,today:[],week:[],month:[],all:[]}};${fn}`,c);
  await vm.runInContext("loadBoard()",c);
  assert.deepEqual(asked,["board?day=2026-12-31","board?day=2027-01-01"]);
});
await ok("a slow connection sees a loading line, and the trouble message waits for 16 seconds",()=>{
  assert.match(html,/<p class="dg-boot dg-boot-load">Loading the ballpark…<\/p>/);
  const delay=s=>{const r=css.split("\n").find(x=>x.startsWith(s));assert.ok(r,s);return r};
  assert.match(delay('[data-screen="boot"] .dg-boot {'),/dg-late 0s 16s forwards/);
  assert.match(delay('[data-screen="boot"] .dg-boot-load {'),/animation-delay: \.7s/);
  assert.match(css,/^\.dg-boot \{ display: none; \}/m);
});
console.log(n+" checks passed");
})().catch(e=>{console.error(e);process.exit(1)});
