// node tools/dingers-test.cjs
const assert = require("node:assert/strict");
const S = require("../wip/dingers/js/sim.js");
const I = require("../wip/dingers/js/innings.js");
const Q = require("../wip/dingers/js/pitching.js");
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
        // You pitch the top half, one pitch at a time.
        while(gs.half==="theirs") {
          assert(++n < 500,day);
          const ab=Q.nextAB(sc,gs), was=gs, ts=sc.arm.pitches;
          ab.pitch=Q.release(sc,gs,ab,{t:ts[Math.floor(rng()*ts.length)],x:(rng()-.5)*1.8,z:rng()},Math.round((rng()-.5)*300)).pitch;
          const o=I.pitched(sc,gs,ab,Q.bat(sc,gs,ab));
          gs=o.gs;
          pitches++;
          assert.equal(gs.them-was.them,o.res.runs);
          assert.equal(gs.line.them.reduce(add,0),gs.them);
          if(o.res.paEnd && gs.outs<3)
            assert.equal(was.runners.reduce(add,0)+1,gs.runners.reduce(add,0)+o.res.runs+gs.outs-was.outs);
        }
        const clinched=gs.inn>=I.INNINGS && gs.us>gs.them;
        assert.equal(!!gs.skippedBottom,clinched);
        assert.equal(gs.over,clinched);
        if(clinched) {
          assert.equal(gs.end,"win");
          assert.equal(gs.line.us.length,gs.inn-1);
          skipped++;
          break;
        }
        assert.equal(gs.half,"mid");
        gs=I.startOurs(gs);
        if(gs.inn>I.INNINGS) { extras++; assert.deepEqual(gs.runners,[0,1,0]); }
      }
      const ab=rules.nextAB(sc,gs);
      const take=mode==="take" || (mode==="zone" && !S.isStrike(ab.pitch));
      const input=take?{action:"take"}:{action:"swing",dt:Math.round((rng()-.5)*180),side:0,under:0,power:false,touch:false};
      const out=rules.play(sc,gs,ab,input);
      assert.equal(out.gs.us-gs.us,out.res.runs);
      if(out.gs.outs===3) assert.equal(out.res.runs,0);
      if(out.res.paEnd && !out.res.walkoff && out.gs.outs<3) {
        // Every existing runner plus the hitter must be safe, scored or retired.
        assert.equal(gs.runners.reduce(add,0)+1,
          out.gs.runners.reduce(add,0)+out.res.runs+out.gs.outs-gs.outs);
      }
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

// Gold balls come every fifth swing: letting pitches go by never brings one closer, and never loses one.
{ const g=Q.derby.setup("gold"), take={action:"take"}; let gs=Q.derby.newState();
  for(let sw=0;sw<9;sw++){ const gold=Q.derby.nextAB(g,gs).gold;
    if(!!gold!==(sw%5===4)) throw Error("gold ball on the wrong swing "+sw);
    for(let i=0;i<7;i++){ gs=Q.derby.play(g,gs,Q.derby.nextAB(g,gs),take).gs; if(!!Q.derby.nextAB(g,gs).gold!==!!gold) throw Error("a take changed the gold ball"); }
    gs=Q.derby.play(g,gs,Q.derby.nextAB(g,gs),{action:"swing",dt:0,under:null,side:0,power:true,lift:true,sit:null,touch:false}).gs; } }
// Home Run Derby: every round ends, and the best drive is never shorter than the last.
for(let d=0; d<60; d++) {
  const g=Q.derby.setup("test-"+d), rng=S.rng("derby"+d);
  let gs=Q.derby.newState(), n=0;
  while(!gs.over) {
    assert(++n < 400);
    const was=gs;
    gs=Q.derby.play(g,gs,Q.derby.nextAB(g,gs),{action:"swing",dt:Math.round((rng()-.5)*200),under:null,side:0,power:true,lift:true,sit:null,touch:false}).gs;
    assert(gs.score>=was.score && gs.far>=was.far);
  }
}

// The daily derby replayed from its swings (what the leaderboard does) always gives the same round.
for(let d=0; d<60; d++) {
  const key=Q.derby.daily(new Date(Date.UTC(2026,11,17+d)).toISOString().slice(0,10)), g=Q.derby.setup(key), rng=S.rng("tape"+d), inps=[];
  assert(S.parks.byId[key.split("@")[1]]);
  let gs=Q.derby.newState();
  while(!gs.over) {
    const inp=rng()<.3?{action:"take"}:{action:"swing",dt:Math.round((rng()-.5)*200),under:rng()<.5?null:rng()-.3,side:rng()<.5?null:rng()-.5};
    inps.push(inp); gs=Q.derby.play(g,gs,Q.derby.nextAB(g,gs),inp).gs;
  }
  const half=inps.length>>1, tape=JSON.parse(JSON.stringify(Q.derby.tape(inps.slice(0,half)).concat(Q.derby.tape(inps.slice(half)))));
  const r=Q.derby.replay(key,tape);
  for(const k of ["score","hr","far","outs","n","over"]) assert.equal(r[k],gs[k],k);
  assert.equal(Q.derby.replay(key,tape.concat([[0,0,0]])),null);
}

// "Bat only": the other team's half always ends, with the runs on the line score.
for(let d=0; d<200; d++) {
  const g=I.setup("bat"+d), gs=I.autoHalf(g,I.newState(g));
  assert(gs.half!=="theirs" && gs.them===gs.line.them[0] && gs.tn>=3);
}

// A tired arm loses speed, and no more than 4 mph.
assert.equal(Q.lostMph({tn:30}),0); assert.equal(Q.lostMph({tn:200}),4);

// Evened-out days: none before the rule began, and each one lands between a quarter and three quarters.
for(const k in S.EVEN) assert(k>=S.EVEN_FROM);
for(const k of Object.keys(S.EVEN).slice(0,60)) { const p=S.dayOdds(k).p; assert(p>=.25 && p<=.75,k+" "+p); }

// Exercise runner placement and the final slide without a GPU.
global.location = {search:"?debug"};
global.self = { DingersSim:S };
require("../wip/dingers/js/engine.js");
require("../wip/dingers/js/teams.js");
require("../wip/dingers/js/animation.js");
require("../wip/dingers/js/baserunning.js");
const broadcast=require("../wip/dingers/js/broadcast.js");
require("../wip/dingers/js/fielding.js");
require("../wip/dingers/js/camera.js");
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

// The animation must retire the forced runner, not a runner ahead of him.
const stage=Object.create(self.DingersStage.Stage.prototype);
const ground={ground:true,out:true,rb:[1,1,1],ra:[0,0,1],runs:1,dur:1250};
assert.deepEqual(stage.planRuns({...ground,dp:true}).plan,{
  1:{to:2,out:true},2:{to:3,out:false},3:{to:4,out:false}
});
assert.equal(stage.planRuns({...ground,ra:[1,1,1],runs:0}).plan[3].out,true);
const sac=stage.planRuns({...ground,ground:false,ra:[1,1,0]});
assert.equal(sac.wait,1.25);
assert.equal(sac.plan[3].to,4);
const walk=stage.planRuns({walk:true,rb:[0,1,1],ra:[1,1,1],reach:true,runs:0});
assert.equal(walk.plan[3].to,3);
assert.equal(walk.plan[2].to,2);
const win=stage.planRuns({...ground,out:false,reach:true,walkoff:true,bk:"1B",ra:[1,1,0]});
assert.deepEqual(win.plan,{1:{to:2,out:false},2:{to:3,out:false},3:{to:4,out:false}});
for (const fps of [24,60,120]) {
  const hitter={look:{},place(){},pose(q){this.q=q;}};
  const scorer={hide(v){this.hidden=v;},place(){},pose(){}};
  Object.assign(stage,{time:0,batter:hitter,ab:{bh:"L"},runners:[{}, {}, scorer].map(p=>({hide(){},...p})),dust(){},surface(){return "grass";}});
  for(const base of [1,2,3]){
    stage.bRun={age:1,d:12,ph:0,vk:1,yaw:null,dropped:true};
    for(let i=0;i<fps*2;i++){
      const bb={bk:base+"B",reach:true,dur:1000};
      const timeline=broadcast.plan(bb,{end:2,throws:[]},false);
      bb.playTime=broadcast.frame(timeline,1+i/fps).time;
      stage.batterRun(bb,1/fps);
      assert(Object.values(hitter.q).flat().every(Number.isFinite));
    }
    assert.equal(stage.bRun.d,90*base);
    assert.deepEqual(stage.bRun.at,[[63.6,63.6],[0,127.3],[-63.6,63.6]][base-1]);
  }
  stage.placeRunners([0,0,1]);
  const bb={rb:[0,0,1],ra:[1,0,0],runs:1,reach:true,bk:"1B",dur:1000,to:{x:0,y:100}};
  for(let i=0;i<=fps*5;i++){
    stage.time=bb.u=i/fps;
    stage.runPlay({bb},1/fps);
  }
  const r=stage.runners[2].rs;
  assert(r.exit>10 && r.at[0]>10);
  for(let i=0;i<fps*6;i++) stage.runPlay({},1/fps);
  assert(r.gone);

  stage.fieldHome=[[60,88],[30,126],[-30,126],[-60,88],[-165,255],[0,305],[165,255]];
  const fly={out:true,ground:false,runs:1,dur:1654,bk:"OUT",rb:[0,1,1],ra:[0,0,1],to:{x:15,y:316}};
  stage.runners[1]={place(){},pose(){},hide(){}};
  stage.placeRunners(fly.rb);
  stage.play=stage.planPlay(fly);
  const clock=broadcast.plan(fly,stage.play,false);
  for(let i=0;i<=fps*clock.duration/1000;i++){
    stage.time=i/fps;
    stage.runPlay({bb:{...fly,u:stage.time/clock.land,playTime:broadcast.frame(clock,stage.time).time}},1/fps);
  }
  assert(stage.runners[2].rs.exit>0,"tag-up must score before result");
  const double={...fly,out:false,reach:true,runs:0,sad:true,bk:"2B",rb:[0,0,0],ra:[0,1,0],returnBall:true};
  const relay=broadcast.plan(double,stage.planPlay(double),false);
  assert(relay.relay.rel>=relay.arrival);
  assert.equal(broadcast.frame(relay,relay.relay.rel-relay.cut).shot.name,"relay");
}

// Sample the actual skeleton against an elliptical torso at multiple heights.
const {Person,runPose,batterPose,pitcherPose,batDir}=self.__poses;
const {V}=self.DGL;
const actor=Object.assign(Object.create(Person.prototype),{look:{},bat:{}});
for(const mirror of [false,true]) {
  actor.place([0,0,0],.4,mirror);
  for(const mode of ["run","pitch",1.1,2.5,4.2]) {
    actor.role=mode==="pitch"?"pitcher":"batter";
    for(let i=0;i<=200;i++){
      const t=i/200;
      const q=mode==="run"?runPose(t*Math.PI*2,.9):mode==="pitch"?
        pitcherPose(Math.min(1,t*1.5),Math.max(0,t*3-2)):batterPose(1,t,mode);
      actor.pose(q,q.hand?{grip:q.hand,dir:batDir(q.az,q.el)}:null);
      const {spine,u,l,f,arms}=actor.joints;
      if(q.hand){
        const [knob,end]=actor.batEnds;
        const axis=V.norm(V.sub(end,knob));
        for(const hand of Object.values(actor.handsW))
          assert(V.len(V.cross(V.sub(hand,knob),axis))<1e-6);
      }
      for(const [shoulder,elbow,hand] of arms) for(let j=3;j<=20;j++){
        const p=V.sub(j<10?V.lerp(shoulder,elbow,j/10):V.lerp(elbow,hand,(j-10)/10),spine);
        assert(p.every(Number.isFinite));
        const y=V.dot(u,p);
        if(y>=0 && y<=1.75) assert(Math.hypot(V.dot(l,p)/.7,V.dot(f,p)/.47)>=1,
          'arm inside torso at '+mode+' frame '+i);
      }
    }
  }
}

// A ball caught deep scores the runner from third, however high or low it was hit (rules v8), and moves one up from second.
{ let n=0, high=0, liner=0, moved=0;
  for(const park of ["ivy","mill","harbor","canyon"]) for(const runners of [[0,0,1],[0,1,1],[1,1,1]]) {
    const sc=S.challenge("deep@"+park), base=S.newState(sc);
    for(let i=0;i<2500;i++) {
      const gs=Object.assign({},base,{runners,outs:i%2,us:0,them:0}); const g=Object.assign({},sc,{them:5,us:0}); gs.them=5;
      const ab=S.nextAB(g,gs); ab.pitch={t:"FF",mph:94,x:0,z:.5};
      const o=S.play(g,gs,ab,{action:"swing",dt:(i%41)-20,under:((i*7)%90)/100,side:0,power:true,lift:i%3===0,sit:null,touch:false}), r=o.res;
      if(r.kind!=="OUT" || r.la<10 || !(r.dist>=250)) continue;
      n++; if(r.la>45) high++; if(r.la<24) liner++;
      assert.equal(r.label,"Sacrifice fly",r.dist+" ft "+r.la); assert.equal(r.runs,1); assert.equal(o.gs.runners[0],runners[0]);
      if(runners[1]) { assert.equal(o.gs.runners[2],r.dist>=300?1:0); moved+=o.gs.runners[2]; }
    } }
  console.log({deepFlies:n,high,liner,moved}); assert(n>100 && high>10 && moved>10); }

// Both teams use the same broadcast clock. An out must finish before its card.
{
  const tag=broadcast.plan({out:true,ground:false,runs:1,dur:1654,bk:"OUT"},{end:5.265,throws:[]},false);
  assert(tag.duration>5265);
  assert.equal(broadcast.frame(tag,2).shot.name,"tag");
  for(const quick of [true,false]) for(const [bk,base] of [["1B",1],["2B",2],["3B",3],["HR",4]]){
    const bb={bk,dur:1600,hr:base===4,reach:true};
    const plan=broadcast.plan(bb,{end:2,throws:[]},quick);
    const frame=broadcast.frame(plan,1.61);
    assert.equal(frame.shot.name,"follow");
    assert(frame.time<plan.arrival);
    assert(broadcast.frame(plan,plan.duration/1000).time>plan.arrival);
    assert.equal(broadcast.frame(plan,1.59).shot,null);
  }
}

// Cross-field replay cuts must not rewind the ball or change contact time.
for (const duration of [900,1700,2600]) {
  assert.equal(D.replayClock(1150,duration).past,0);
  let previous=-Infinity, cuts=0, cut=false;
  for(let ms=0;ms<5000;ms+=17) {
    const frame=D.replayClock(ms,duration);
    assert(frame.past>=previous);
    if(frame.cut!==cut) cuts++;
    previous=frame.past; cut=frame.cut;
  }
  assert.equal(cuts,1);
}
assert.equal(D.flightFeet([30,14,-40],400,.2),50);
assert.equal(D.flightFeet([0,12,-395],400,1),400);
assert.equal(D.flightFeet([0,12,-395],400,1.5),null);
const {deliver}=self.DingersMotion;
for(const ph of ["L","R"]) {
  const ab={ph,runners:[1,0,0],park:"ivy"};
  const wind=mph=>deliver(.48,0,{...ab,pitch:{mph}},0,false);
  assert.deepEqual(wind(72),wind(99));
  assert.deepEqual(deliver(1,0,ab,0,false),pitcherPose(1,0));
}
for (let slot=0;slot<9;slot++)
  assert.deepEqual(batterPose(1,.5,2.5,slot),batterPose(1,.5,2.5));
const winner={bk:"1B",reach:true,walkoff:true,rb:[0,1,0],ra:[1,0,0],runs:1,dur:1250};
for(const short of [false,true]){
  const clock=broadcast.plan(winner,{end:2,throws:[]},short);
  assert(clock.score>clock.arrival);
  assert.deepEqual(broadcast.frame(clock,clock.score-clock.cut-.2).shot,{name:"tag",base:2});
  assert(broadcast.frame(clock,clock.duration/1000).time>clock.score);
}
assert.equal(self.DingersRunning.lastRun({...ground,over:true,dp:true,runs:0}),null);
assert.equal(self.DingersRunning.lastRun({...winner,rb:[1,1,1],runs:2}).base,2);

// Intersect the ball path with the same one-degree fence panels used by the park mesh.
for(const park of S.parks.PARKS) {
  const point=a=>{
    const t=a*Math.PI/180, d=S.parks.simWall(park.id,a);
    return [d*Math.sin(t),d*Math.cos(t),S.parks.height(park.id,a)];
  };
  for(let degree=-45;degree<45;degree++) {
    const [x,y,h]=point(degree),[X,Y,H]=point(degree+1);
    for(const fraction of [.1,.5,.9]) for(const extra of [.1,20,90]) {
      const a=degree+fraction, theta=a*Math.PI/180;
      const dist=S.parks.clearDist(park.id,a,28)+extra;
      const dx=dist*Math.sin(theta),dy=dist*Math.cos(theta)-1.2;
      const t=(dx*(y-1.2)-dy*x)/((X-x)*dy-(Y-y)*dx);
      const u=(y-1.2+t*(Y-y))/dy;
      const bb={from:{z:3},to:{z:Math.max(22,S.parks.height(park.id,a)+9)},h:60,uW:S.parks.simWall(park.id,a)/dist};
      assert(broadcast.homerHeight(bb,u)>h+t*(H-h),park.id+" at "+a);
    }
  }
}
{
  const sc=S.challenge("deep@mill"), gs={...S.newState(sc),runners:[0,0,1],outs:0,us:1,them:1};
  const ab=S.nextAB(sc,gs); ab.pitch={t:"FF",mph:94,x:0,z:.5};
  const win=S.play(sc,gs,ab,{action:"swing",dt:-64,under:.22,side:0,power:true,lift:false,sit:null,touch:false});
  assert.equal(win.res.kind,"1B"); assert(win.res.walkoff);
  assert.deepEqual(win.gs.runners,[1,0,0]);
  const log=[{ab:{bi:0,inning:"B9"},res:{paEnd:true,hit:true,runs:1}}];
  assert.match(D.batterLine(log,{bi:6,bh:"R"},6),/1 hit in 1 PA/);
  assert.match(D.batterLine(log,{bi:6,bh:"R"},9),/First appearance/);
}
