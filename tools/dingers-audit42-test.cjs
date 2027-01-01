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
const ui=fs.readFileSync(D+"js/career-ui.js","utf8");
await ok("starting over offers the kept career on the start page",()=>{
  assert.match(ui.slice(ui.indexOf("function renderIntro()"),ui.indexOf("const RH_ONLY")),/\$\{loadNote \? "" : lastCareer\(\)\}/);
  const at=ui.indexOf("function lastCareer()"),fn=ui.slice(at,ui.indexOf("\n  }",at)+4);
  const make=list=>vm.runInNewContext(`const LSB="bak",esc=x=>String(x),recoveries=()=>list;${fn};lastCareer()`,{list});
  assert.equal(make([]),"");assert.equal(make([{key:"v1.checkpoint0",c:{p:{name:"A"}}}]),"");
  const h=make([{key:"bak",c:{p:{name:"Ann One"},n:1,year:2031,seed:"s",created:1,savedAt:2}}]);
  assert.match(h,/data-a="recover" data-v="bak"/);assert.match(h,/Ann One \(2031, 1 featured game\)/);
});
await ok("a kept career comes back into an emptied slot, and a save in the way is still set aside first",()=>{
  const at=ui.indexOf('if (a === "recover") {'),body=ui.slice(at,ui.indexOf('if (a === "guide")',at));
  const run=(mem,full)=>{const c={mem,full,opened:0,c0:{seed:"s",created:1,savedAt:2,n:3}};vm.runInNewContext(`
    const LS="v1",get=k=>k in mem?mem[k]:null,put=(k,v)=>{if(full)return false;mem[k]=String(v);return get(k)===v},observed=get(LS),recoveries=()=>[{key:"bak",c:c0}],careerId=()=>"id",rememberPlayer=()=>{},Sync={drop(){}},confirm=()=>true,location={reload(){throw Error("reload")}},render=()=>{},open=()=>{opened++};
    let car,loadNote="";const b={dataset:{version:JSON.stringify(["s",1,2,3])}},v="bak";((a)=>{${body}})("recover");`,c);return c};
  let c=run({});assert.equal(c.opened,1);assert.equal(JSON.parse(c.mem.v1).n,3);assert.ok(!("v1.unreadable" in c.mem));
  c=run({v1:"broken"});assert.equal(c.opened,1);assert.equal(c.mem["v1.unreadable"],"broken");
  c=run({v1:"broken"},true);assert.equal(c.opened,0);assert.equal(c.mem.v1,"broken");
});
await ok("sideways on a phone, four pitch names have the room three do",()=>{
  const at=css.indexOf("/* Keep all three guesses above"),block=css.slice(at,css.indexOf("\n}",at));
  assert.match(block,/li:first-child:nth-last-child\(n\+4\) ~ li \.tr \{ display:none; \}/);
});
console.log(n+" checks passed");
})().catch(e=>{console.error(e);process.exit(1)});
