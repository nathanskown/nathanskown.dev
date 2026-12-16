// node tools/dingers-test.cjs
const assert = require("node:assert/strict");
const S = require("../wip/dingers/js/sim.js");
const I = require("../wip/dingers/js/innings.js");
const D = require("../wip/dingers/js/presentation.js");
for (const mode of ["daily","innings","practice","tutorial"]) {
  const learn = ["practice","tutorial"].includes(mode);
  assert.equal(D.warning(mode,false,.6,false,false),learn);
  assert.equal(D.warning(mode,true,.55,false,false),true);
  assert.equal(D.warning(mode,true,.54,false,false),false);
  assert.equal(D.warning(mode,true,.83,true,false),false);
  assert.equal(D.warning(mode,true,.8,false,true),false);
}
const adapt = D.pacing();
let q = 1;
for(let i=0; i<3; i++) q=adapt(Array(100).fill(16.67),q,2);
assert(q > 1);
assert(adapt(Array(100).fill(33),q,2) < q);
const add = (a,b) => a+b;
let games=0, pitches=0, skipped=0, extras=0;
for (let d=0; d<365; d++) {
  const day = new Date(Date.UTC(2027,0,d+1)).toISOString().slice(0,10);
  for (const inn of [true,false]) for (const mode of ["all","take","zone"]) {
    const rules=inn?I:S, sc=inn?I.setup(day):S.challenge(day), rng=S.rng(day+"audit");
    let gs=rules.newState(sc), n=0;
    while(!gs.over) {
      assert(++n < 500,day);
      if(inn && gs.half==="done") gs=I.nextInning(gs);
      if(inn && gs.half==="theirs") {
        const top=I.theirHalf(sc,gs);
        const clinched=gs.inn>=I.INNINGS && gs.us>gs.them+top.runs;
        gs=I.startOurs(gs,top);
        assert.equal(!!gs.skippedBottom,clinched);
        assert.equal(gs.over,clinched);
        assert.equal(gs.line.them.reduce(add,0),gs.them);
        if(clinched) {
          assert.equal(gs.end,"win");
          assert.equal(gs.line.us.length,gs.inn-1);
          skipped++;
          break;
        }
        if(gs.inn>I.INNINGS) { extras++; assert.deepEqual(gs.runners,[0,1,0]); }
      }
      const ab=rules.nextAB(sc,gs);
      const take=mode==="take" || (mode==="zone" && !S.isStrike(ab.pitch));
      const input=take?{action:"take"}:{action:"swing",dt:Math.round((rng()-.5)*180),side:0,under:0,power:false,touch:false};
      const out=rules.play(sc,gs,ab,input);
      gs=out.gs;
      pitches++;
      if(inn) assert.equal(gs.line.us.reduce(add,0),gs.us);
      if(!inn) assert.equal(Object.values(S.ptsParts(out.res,out.pts)).reduce(add,0),out.pts);
    }
    games++;
  }
}
assert(skipped && extras);
console.log({games,pitches,skipped,extras});

// Exercise runner placement and the final slide without a GPU.
global.location = {search:""};
global.self = { DingersSim:S };
require("../wip/dingers/js/engine.js");
require("../wip/dingers/js/teams.js");
require("../wip/dingers/js/world.js");
for(const reducedMotion of [true,false]) {
  const stage=Object.create(self.DingersStage.Stage.prototype);
  const runner={hide(){},place(){},pose(q){this.q=q;}};
  Object.assign(stage,{time:0,runners:[runner],dust(){},surface(){return "dirt";}});
  stage.placeRunners([1,0,0]);
  const bb={ground:true,out:true,dp:true,over:true,rb:[1,0,0],ra:[0,0,0],runs:0,dur:1500,to:{x:10,y:60}};
  for(let i=0;i<=240 && runner.rs.d<90;i++) {
    stage.time=i/60;
    bb.u=stage.time/1.5;
    stage.runPlay({bb,reducedMotion},1/60);
    assert(Object.values(runner.q).flat().every(Number.isFinite));
  }
  assert.equal(runner.rs.d,90);
  assert.equal(!!runner.rs.skid,!reducedMotion);
}
