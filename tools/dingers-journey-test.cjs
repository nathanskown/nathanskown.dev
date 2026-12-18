// Focused Career-only replay and accounting checks.
const assert=require("node:assert/strict");
const C=require("../wip/dingers/js/career.js");
const L=require("../wip/dingers/js/career-life.js");
const S=require("../wip/dingers/js/sim.js");
const c=C.newCareer({seed:"auditdec0",style:"power",personality:"quiet"},Date.UTC(2026,11,17));
assert(C.autopilot(c,x=>x.level==="MLB"&&C.next(x).k==="schedule"&&x.season.played>=24));
const old=structuredClone(c);
old.v=3;
const restored=C.migrate(C.importCode(C.exportCode(old)));
assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify({options:3,...c})));
assert.deepEqual(C.migrate(structuredClone(restored)),restored);
for(const b of c.boxLog){
  const [us,them]=b.score.split("–").map(Number);
  assert.equal(b.won,us>them);
  assert.equal(b.support.length,8);
  for(const m of b.support){assert(m.h<=m.ab);assert(m.r<=m.h+m.bb);}
  if(b.simulated)for(const stat of ["r","rbi"])
    assert.equal(b.support.reduce((a,m)=>a+m[stat],b.line?.[stat]||0),us);
}
for(const id of ["win","talk"]) assert(L.daily(c).list.some(x=>x.id===id));
const daily=S.challenge("2026-12-17");
const stats=structuredClone(c.mlb);
delete c.summer;
C.J.start(c);
assert.equal(new Set(c.summer.names).size,8);
let played=0;
while(c.summer.active){
  const live=C.J.pitch(c);
  const {sc,gs}=live;
  const ab=C.rules.nextAB(sc,gs),inp={action:"swing",dt:0,under:.2};
  const out=C.rules.play(sc,gs,ab,inp);
  assert.deepEqual(out,C.rules.play(sc,gs,ab,inp));
  live.gs=out.gs;live.log.push({ab,inp,res:out.res});
  const loaded=C.migrate(C.importCode(C.exportCode(c)));
  C.J.settle(loaded);
  const after=structuredClone(loaded.summer);
  C.J.settle(loaded);
  assert.deepEqual(loaded.summer,after);
  C.J.settle(c);assert.deepEqual(c.summer,after);
  assert(++played<100);
}
assert.equal(c.summer.results.length,7);
assert.deepEqual(c.mlb,stats);
assert.deepEqual(S.challenge("2026-12-17"),daily);
const d=structuredClone(c);
d.year++;C.J.start(d);
const again=structuredClone(d);
C.J.settle(d,true);C.J.settle(again,true);
assert.deepEqual(d.summer,again.summer);
assert.equal(d.summer.results.length,7);
console.log("Passed Career Derby, reload, migration, simulated boxes and Daily isolation",played);
