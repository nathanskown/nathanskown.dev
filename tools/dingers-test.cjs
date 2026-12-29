// node tools/dingers-test.cjs
const assert = require("node:assert/strict");
const S = require("../wip/dingers/js/sim.js");
const I = require("../wip/dingers/js/innings.js");
const Q = require("../wip/dingers/js/pitching.js");
const D = require("../wip/dingers/js/presentation.js");
// Archived rules are still used by old saves. These fixtures never touch browser storage.
function archivedGame(day) {
  const sc=S.challenge(day), pitches=[];
  let gs=S.newState(sc);
  while(!gs.over && pitches.length<100){
    const ab=S.nextAB(sc,gs), p=ab.pitch;
    const input=pitches.length%3===0?{action:"take"}:{action:"swing",dt:12,under:.2,side:0,power:true,sit:null,touch:false};
    const out=S.play(sc,gs,ab,input);
    pitches.push([p.t,+p.x.toFixed(4),+p.z.toFixed(4),out.res.kind,out.pts]);
    gs=out.gs;
  }
  return [sc.v,gs.us,gs.them,gs.end,pitches];
}
for(const [day,expected] of Object.entries(require("./dingers-archive.json")))
  assert.deepEqual(archivedGame(day),expected,day+" archived game changed");
for (const mode of ["daily","innings","practice","tutorial"]) {
  const learn = ["practice","tutorial"].includes(mode);
  assert.equal(D.warning(mode,false,.6,false,false),learn);
  assert.equal(D.warning(mode,true,.55,false,false),true);
  assert.equal(D.warning(mode,true,.54,false,false),false);
  assert.equal(D.warning(mode,true,.83,true,false),false);
  assert.equal(D.warning(mode,true,.8,false,true),false);
}
// Truer baseball (rules v9): from its first day on, and in every mode that isn't dated. Days before it play exactly as they did.
{ const before=new Date(Date.parse(S.LOGIC_FROM)-864e5).toISOString().slice(0,10); assert.equal(S.challenge(before).v,8); for(const k of [S.LOGIC_FROM,"practice-a"]) assert.equal(S.challenge(k).v,9);
  const seen={}, sc=S.challenge("practice-v9"), r=S.rng("v9"); let r13=0, singles=0, strikes=0, n30=0;
  for(let i=0;i<24000;i++) { const on=[[1,0,0],[1,1,0],[1,0,1],[1,1,1]][i%4], tied=i%8<4, gs=Object.assign(S.newState(sc),{us:tied?3:0,them:3,outs:i%3===2?1:0,runners:on,b:i%5?0:3,s:0,pa:i,h:"t"+i});
    const ab=S.nextAB(sc,gs); if(gs.b===3){n30++; strikes+=S.isStrike(ab.pitch);} const o=S.play(sc,gs,ab,{action:"swing",dt:(r()+r()+r()-1.5)*140,under:(r()-.5)*.9,side:0,power:r()<.6,sit:null,touch:false}), x=o.res;
    if(!x.paEnd || x.kind[0]==="K") continue; const outs=o.gs.outs-gs.outs, sum=(a)=>a.reduce((p,q)=>p+q,0);
    if(!x.walkoff && o.gs.outs<3) assert.equal(sum(on)+1,sum(o.gs.runners)+x.runs+outs,"a runner lost: "+x.label);
    if(tied && !gs.outs) assert(!(x.kind==="DP" && x.walkoff),"a double play let the winning run in");
    if(x.at) { seen[x.at.join()]=(seen[x.at.join()]||0)+1; assert.equal(x.at.length,outs); if(x.at[0]===4) assert.equal(x.runs,0); }
    if(x.kind==="1B" && !x.walkoff && !on[1]) { singles++; r13+=o.gs.runners[2]; } }
  assert.deepEqual(Object.keys(seen).sort(),["2","4","4,1"]); assert(r13/singles>.12 && r13/singles<.5,"first to third "+r13/singles); assert(Math.abs(strikes/n30-.78)<.03);
  const hit=(ph,bh)=>S.contact({pitch:{t:"FF",mph:95,x:0,z:.5},s:0,v:9,ph,bh},{dt:0,under:0,side:0,power:true}).ev; assert(hit("L","R")>hit("R","R") && hit("L","R")-hit("R","R")<2); }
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
require("../wip/dingers/js/heads.js");
require("../wip/dingers/js/teams.js");
require("../wip/dingers/js/animation.js");
require("../wip/dingers/js/baserunning.js");
const broadcast=require("../wip/dingers/js/broadcast.js");
require("../wip/dingers/js/fielding.js");
require("../wip/dingers/js/camera.js");
require("../wip/dingers/js/world.js");
// A stand-in player with no body to draw. It still remembers the last pose the way a real one does, so the blend from one move into the next runs too.
const standIn=(stage,extra)=>Object.assign(Object.create(self.__poses.Person.prototype),{st:stage,look:{},hide(){},
  pose(q){ this.q=q; this.held={q,hL:q.gHand,hR:q.tHand,pos:this.pos,yaw:this.yaw,mirror:this.mirror,t:stage.time}; }},extra);
for(const reducedMotion of [true,false]) {
  const stage=Object.create(self.DingersStage.Stage.prototype);
  const runner=standIn(stage);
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
// Rules v9: a force at second, a throw home and a home-to-first double play retire the right runner, and the batter is safe unless the out is at first.
{ const v9={...ground,at:[2],ra:[1,0,1],runs:1}, a=stage.planRuns(v9); assert.deepEqual(a.plan,{1:{to:2,out:true},2:{to:3,out:false},3:{to:4,out:false}}); assert.equal(a.force,true);
  const home=stage.planRuns({...ground,at:[4],rb:[1,0,1],ra:[1,1,0],runs:0}); assert.deepEqual(home.plan,{1:{to:2,out:false},3:{to:4,out:true}}); assert.equal(home.force,true);
  const two=stage.planRuns({...ground,dp:true,at:[4,1],ra:[0,1,1],runs:0}); assert.equal(two.plan[3].out,true); assert.equal(two.plan[1].out,false); assert.equal(two.force,false); }
const sac=stage.planRuns({...ground,ground:false,ra:[1,1,0]});
assert.equal(sac.wait,1.25);
assert.equal(sac.plan[3].to,4);
const walk=stage.planRuns({walk:true,rb:[0,1,1],ra:[1,1,1],reach:true,runs:0});
assert.equal(walk.plan[3].to,3);
assert.equal(walk.plan[2].to,2);
const win=stage.planRuns({...ground,out:false,reach:true,walkoff:true,bk:"1B",ra:[1,1,0]});
assert.deepEqual(win.plan,{1:{to:2,out:false},2:{to:3,out:false},3:{to:4,out:false}});
for (const fps of [24,60,120]) {
  const hitter=standIn(stage);
  const scorer=standIn(stage,{hide(v){this.hidden=v;}});
  Object.assign(stage,{time:0,batter:hitter,ab:{bh:"L"},runners:[standIn(stage),standIn(stage),scorer],dust(){},surface(){return "grass";}});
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
  stage.runners[1]=standIn(stage);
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
  // a homer is three pictures at most: up with the ball, where it lands (camera.js), then the trot. No tag or throw cuts in, even with men on
  for (const rb of [[0,0,0],[1,0,1],[1,1,1]]) {
    const hr=broadcast.plan({bk:"HR",hr:true,reach:true,dur:2300,rb,ra:[0,0,0],runs:1+rb.filter(Boolean).length,to:{x:0,y:420}},{end:0,throws:[]}), seen=[];
    for (let t=0;t<hr.duration/1000;t+=.02) { const n=broadcast.frame(hr,t).shot; if (n && n.name+n.base!==seen.at(-1)) seen.push(n.name+n.base); }
    assert.deepEqual(seen,["follow0"]);
  }
}

// Whoever goes after the ball is standing where it comes down when it does, on fast and slow phones, even when the broadcast cuts ahead.
for(const fps of [24,60]) for(const [bk,ground,ang,dist] of [["1B",false,0,220],["1B",false,8,248],["1B",false,-20,301],["2B",false,25,330],["OUT",false,5,202],["OUT",false,-30,300],["OUT",true,12,140],["1B",true,-6,150]]) {
  const t=ang*Math.PI/180, out=bk==="OUT", ab={bh:"R",ph:"R",runners:[0,0,0]};
  const bb={ground,out,reach:!out,hr:false,bk,runs:0,rb:[0,0,0],ra:out?[0,0,0]:[1,0,0],to:{x:dist*Math.sin(t),y:dist*Math.cos(t),z:0},dur:Math.max(900,Math.min(2600,dist*5.2))};
  const man=()=>standIn(stage,{drawables:[]});
  Object.assign(stage,{time:0,fielders:Array.from({length:7},man),pitcher:man(),catcher:man(),play:null,playKey:null,park:null,
    fieldHome:[[60,88],[30,126],[-30,126],[-60,88],[-165,255],[0,305],[165,255]]});
  stage.fielders.forEach((p,i)=>p.place([stage.fieldHome[i][0],0,-stage.fieldHome[i][1]],0,false)); stage.battery(ab);
  const clock=broadcast.plan(bb,stage.planPlay(bb),false); let caught=false;
  for(let e=0;!caught && e*1000<=clock.duration;e+=1/fps) {
    stage.time=e; bb.playTime=broadcast.frame(clock,e).time; bb.u=Math.min(1,e*1000/bb.dur);
    stage.fieldPlay({mode:"play",bb,ab},1/fps,0);
    const play=stage.play;
    if(play.T>=play.grab) { caught=true; const at=stage.actor(play.who).fs.at; assert(Math.hypot(at[0]-play.spot[0],at[1]-play.spot[1])<4,"late to a "+bk+" at "+dist+" ft, "+fps+" fps"); }
  }
  assert(caught);
}

// A force out is made with a foot on the bag: when the ball gets there, one of his cleats is on it. At first, second (a double play) and home,
// from every infielder, and when the first baseman takes it himself.
for(const [ang,dist,dp,rb,at,after] of [[-18,135],[18,135],[-38,100],[4,52],[38,95],[-14,130,1,[1,0,0]],[17,130,1,[1,0,0]],[-30,100,0,[1,1,1]],[-22,140,0,[1,0,0],[2],[1,0,0]],[21,130,0,[1,1,0],[2],[1,0,1]],[-12,120,0,[1,0,1],[4],[1,1,0]],[15,120,1,[1,1,1],[4,1],[0,1,1]]]) {
  const t=ang*Math.PI/180, on=rb||[0,0,0], ab={bh:"R",ph:"R",runners:on};
  const bb={ground:true,out:true,dp:!!dp,reach:false,hr:false,bk:dp?"DP":"OUT",runs:0,rb:on,at,ra:after||(dp?[0,0,0]:on),to:{x:dist*Math.sin(t),y:dist*Math.cos(t),z:0},h:0,dur:Math.max(900,dist*5.2)};
  const man=()=>{const m=standIn(stage,{drawables:[]}); m.pose=function(q){this.q=q;}; return m;};
  Object.assign(stage,{time:0,fielders:Array.from({length:7},man),pitcher:man(),catcher:man(),play:null,playKey:null,park:null,
    fieldHome:[[60,88],[30,126],[-30,126],[-60,88],[-165,255],[0,305],[165,255]]});
  stage.fielders.forEach((p,i)=>p.place([stage.fieldHome[i][0],0,-stage.fieldHome[i][1]],0,false)); stage.battery(ab);
  const seen=new Set(); let want=null;
  for(let e=0;e<6;e+=1/60) {
    stage.time=e; bb.playTime=e; bb.u=Math.min(1,e*1000/bb.dur); stage.fieldPlay({mode:"play",bb,ab},1/60,0);
    const pl=stage.play; want=want||(pl.carry?[{to:pl.carry,arr:pl.beat}]:pl.throws.map(q=>({to:q.to,arr:q.arr})));
    for(const w of want) if(e>=w.arr && !seen.has(w.to)) { seen.add(w.to);
      const p=stage.actor(pl.cover[w.to]), f=stage.forceSpot(w.to,pl.feed[w.to]).foot;
      const near=Math.min(...["footL","footR"].map(k=>{const q=p.q[k],s=Math.sin(p.yaw),c=Math.cos(p.yaw),x=p.mirror?-q[0]:q[0];return Math.hypot(p.pos[0]+x*c+q[2]*s-f[0],-(p.pos[2]-x*s+q[2]*c)-f[1]);}));
      assert(near<.45,"no foot on base "+w.to+" for a ball at "+ang+": "+near.toFixed(2)+" ft"); }
  }
  assert.equal(seen.size,want.length); if(at) assert.deepEqual([...seen],at);
}

// The ball off the bat: always moving on, always slowing down, never under the ground, each hop lower than the last, and never through the fence.
for(const ground of [true,false]) for(const dist of [60,120,210,330]) {
  const bb={ground,h:ground?0:40,from:{x:0,y:1,z:2.5},to:{x:dist*.3,y:dist*.95,z:0},dur:Math.max(900,Math.min(2600,dist*5.2))};
  let was=0,step=9; for(let u=.02;u<=1.0001;u+=.02) { const k=broadcast.partAt(bb,u); assert(k>was && k-was<=step+1e-9); assert(Math.abs(broadcast.timeAt(bb,k)-u)<1e-6); step=k-was; was=k; if(ground) assert(broadcast.groundZ(bb,k)>=.2-1e-9); }
  const run=broadcast.runOn(bb,345), tops=[]; for(let i=1;i<run.length-1;i++) { assert(run[i][1]>=.2-1e-9 && run[i][0]<=345); if(run[i][1]>run[i-1][1] && run[i][1]>run[i+1][1] && run[i][1]>.3) tops.push(run[i][1]); }
  tops.forEach((h,i)=>assert(!i || h<=tops[i-1]+.05));
  assert(run.length>20);
}

// a slow roller by the mound is the pitcher's, not a 50-foot dash for the third baseman; the 3D park and the flat one line up the same way
{
  const bb={ground:true,out:true,reach:false,hr:false,bk:"OUT",runs:0,rb:[0,0,0],ra:[0,0,0],to:{x:-6,y:89,z:0},dur:900};
  Object.assign(stage,{play:null,playKey:null,park:null,ab:{bh:"R",ph:"R",runners:[0,0,0]}});
  assert.equal(stage.planPlay(bb).who,7);
  const spots=f=>require("node:fs").readFileSync(require("node:path").join(__dirname,"../wip/dingers/js/"+f),"utf8").match(/\[\[(60|52|62), \d+\], .*?\]\]/g);
  assert.equal(spots("world.js").length,3); assert.deepEqual([...spots("field.js")].sort(),[...spots("world.js")].sort());
}

// Sample the actual skeleton against an elliptical torso at multiple heights.
const {Person,runPose,batterPose,pitcherPose,batDir}=self.__poses;
const {V}=self.DGL;
const actor=Object.assign(Object.create(Person.prototype),{look:{},bat:{},st:{time:0}});
// each pose on its own (a second apart), then in motion, where the elbows and knees swing round instead of flipping
for(const tick of [1,1/120]) for(const mirror of [false,true]) {
  actor.place([0,0,0],.4,mirror);
  for(const mode of ["run","pitch",1.1,2.5,4.2]) {
    actor.role=mode==="pitch"?"pitcher":"batter"; actor.bend=null;
    for(let i=0;i<=200;i++){
      const t=i/200; actor.st.time+=tick;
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
          'arm inside torso at '+mode+' frame '+i+' tick '+tick);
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
    const wait=plan.watch; assert.equal(wait>0,base===4); // a homer is watched into the seats before the cut to the trot
    if(wait) assert.equal(broadcast.frame(plan,1.61).shot,null);
    const frame=broadcast.frame(plan,1.61+wait);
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
// Career mode (career.js and its helpers): whole careers, college to retirement, for an excellent, an average and a
// struggling hitter. No player ratings can modify a swing.
{ const C = require("../wip/dingers/js/career.js"), CL = require("../wip/dingers/js/career-life.js");
  {
    const c=C.newCareer({name:"Pat River",seed:"audit2"},Date.UTC(2026,11,17));
    assert(C.autopilot(c,x=>x.stage==="draft"));
    const picks=["SEA","KC","ARI"], clone=JSON.parse(JSON.stringify(c));
    assert.equal(C.draftReveal(c,["SEA","SEA","KC"]),null);
    const result=C.draftReveal(c,picks);
    assert(picks.includes(result));
    assert.equal(C.draftReveal(clone,picks),result);
    assert.equal(C.draftReveal(c,picks),result);
    assert.equal(c.teams.length,1);
    assert(C.autopilot(c,x=>x.level==="MLB"));
    c.cash=4000000;
    assert(C.buy(c,"academy"));
    assert(!C.buy(c,"academy"));
    assert.equal(c.cash,2500000);
    assert.equal(c.scenes.filter(s=>s.key==="academyOpen").length,1);
  }
  {
    const c=C.newCareer({name:"Jo Stone",seed:"feed"});
    c.feed=[{id:"new",t:"That went 435 feet!",done:"like"},{id:"old",t:"THAT went 410 feet."}];
    C.migrate(c);
    assert.deepEqual(c.feed.map(p=>p.id),["new"]);
    assert.equal(c.feed[0].done,"like");
    assert(!CL.post(c,{who:"@Other",t:"That went 400 feet"}));
    c.level="MLB";
    const repeated={opp:"Visitors",us:0,them:1,won:false,line:{...C.blank(),ab:4,k:3}};
    for(let i=0;i<150;i++){
      const before=c.postSerial;
      c.n++;
      CL.react(c,repeated);
      assert(c.postSerial>before);
      assert.equal(new Set(c.feed.map(p=>p.t.toLowerCase().replace(/[^a-z]+/g," "))).size,c.feed.length);
    }
    assert.equal(c.feed.length,64);
  }
  {
    const c=C.newCareer({name:"Jo Stone",seed:"tree"},Date.UTC(2026,11,17));
    const initial=JSON.stringify(c.book[0].card);
    assert(!CL.learn(c,"touch"));
    c.n=3;
    assert(!CL.learn(c,"zone"));
    const before=CL.dev(c,"con");
    assert(CL.learn(c,"touch"));
    assert.equal(CL.dev(c,"con"),before+2);
    assert(!CL.learn(c,"drive"));
    c.n=8;
    assert(!CL.learn(c,"touch"));
    assert(CL.learn(c,"zone"));
    const saved=C.importCode(C.exportCode(c));
    assert.deepEqual(saved.skills,["touch","zone"]);
    assert.equal(CL.skillTree(saved).points,0);
    const lead=CL.dev(c,"lead");
    C.train(c,"lead"); assert(CL.dev(c,"lead")>lead);
    c.season.stats.hr=2;
    assert.equal(JSON.stringify(c.book[0].card),initial);
  }
  {
    const c=C.newCareer({name:"Save Test",seed:"older"});
    c.v=2; c.skills=["touch"]; c.n=100;
    const old=JSON.stringify(c);
    const upgraded=C.migrate(JSON.parse(old));
    assert.equal(upgraded.v,C.VERSION);
    assert.equal(CL.skillTree(upgraded).branches.flatMap(b=>b.nodes).length,30);
    assert.equal(CL.skillTree(upgraded).points,5);
    assert.deepEqual(C.migrate(JSON.parse(JSON.stringify(upgraded))),JSON.parse(JSON.stringify(upgraded)));
    assert.equal(C.lineup(c).length,9);
    assert.equal(C.lineup(c).filter(x=>x.you).length,1);
    assert.equal(JSON.stringify(c),old);
    const fresh=C.newCareer({name:"Season",seed:"first-162"});
    C.autopilot(fresh,x=>x.level==="MLB" && x.stage==="mlb" && x.season.played===0);
    assert.equal(fresh.season.feat,54);
    assert(fresh.boxLog.length<=48 && fresh.book.some(m=>m.id.startsWith("year-") && m.card));
    fresh.cash=200000;
    for(const id of ["spread","cm-donate"]) assert(C.buy(fresh,id) && !C.buy(fresh,id));
  }
  const run = (seed, skill, style, pers) => {
    const car = C.newCareer({ name: "Test Player", num: 7, bats: "S", pos: "SS", town: "Springfield", style, personality: pers, college: "LKS", seed }, Date.UTC(2026, 11, 17));
    const r = S.rng("career-test|" + seed); let steps = 0, pas = 0, feat = 0, toMLB = null, maxPct = 0;
    const playPA = (g) => { const sc = C.moment(car, g); let gs = S.newState(sc); const log = []; let k = 0;
      assert.equal(sc.boost, undefined);
      while (!gs.over && k++ < 40) { const ab = C.rules.nextAB(sc, gs); assert.equal(ab.evAdd, undefined);
        const inp = { action: r() < 0.25 && ab.s < 2 ? "take" : "swing", dt: Math.round((r() + r() + r() - 1.5) * skill), under: (r() - 0.45) * 0.6, side: (r() - 0.5) * 0.6, power: true, lift: false, sit: null, touch: true };
        const them = sc.walkOff ? gs.them : 99;
        const expected = S.play({...sc, them}, {...gs, them}, ab, inp);
        const o = C.rules.play(sc, gs, ab, inp);
        assert.deepEqual(o.res, expected.res);
        assert(o.gs.over === !!(o.res.paEnd || o.res.walkoff)); assert.equal(o.gs.them, sc.them); log.push({ ab, inp, res: o.res }); gs = o.gs; }
      assert(gs.over); pas++; C.recordPA(car, sc, gs, log); };
    let majors = 0, farm = 0;
    const quotes = new Map();
    const scenes = [], events = new Set(), kinds = new Set(), towns = new Set(), covers = new Map();
    while (steps++ < 9000) { const nx = C.next(car); kinds.add(nx.k);
      if (nx.k === "scene") { const s = car.scenes.shift(); scenes.push(typeof s === "string" ? s : s.id); continue; }
      if (nx.k === "choice") { if (nx.ev.story) { events.add(nx.ev.id); assert(nx.ev.choices.length >= 2 && nx.ev.title && nx.ev.text, nx.ev.id); } C.buy(car, "spread"); C.resolve(car, nx.ev.id, nx.ev.choices[steps % nx.ev.choices.length][0]); continue; }
      if (nx.k === "offers") { C.answerOffer(car, nx.kind === "fa" ? 0 : nx.kind === "arb" ? "take" : steps % 3 ? "yes" : "no"); continue; }
      if (nx.k === "draft") { C.drafted(car, "SEA"); continue; }
      if (nx.k === "showcaseEnd") { C.endShowcase(car); continue; }
      if (nx.k === "seasonEnd") {
        if (car.season.longYear && car.level === "MLB") {
          assert.equal(car.league.total,162);
          assert.equal(car.league.day,162,seed+" "+car.year+" schedule");
          if (!car.season.mlbFrom && !car.season.byLevel.AAA) assert.equal(car.season.feat,54);
        }
        C.endSeason(car); continue;
      }
      if (nx.k === "postEnd") { C.postEnd(car); continue; }
      if (nx.k === "winter") { if (car.age >= 36 && C.canRetire(car)) C.retire(car); else if (C.mustRetire(car)) C.retire(car); else assert(C.newYear(car)); continue; }
      if (nx.k === "retired") break;
      if (nx.k === "callup") { toMLB = feat; playPA(C.startDebut(car)); C.finishDebut(car); continue; }
      const g = C.startGame(car);
      if (car.level === "MLB") majors++; else if (car.level !== "COL") farm++;
      if (g.town) { assert(!towns.has(car.level)); towns.add(car.level); }
      const cap = S.parks.byId[C.moment(car,g).park].capacity;
      assert(g.crowd <= cap && (!g.post || g.crowd >= Math.round(.98*cap)));
      while (g.i < C.PAS) playPA(g);
      const recap = C.finishGame(car);
      assert.equal(new Set(car.feed.map(p=>p.t)).size,car.feed.length);
      assert(recap.scouts && !/undefined|NaN/.test(recap.scouts));
      const wording = recap.scouts.split(" · “").pop().replace(/\d+/g,"#");
      const lines = quotes.get(car.year) || [];
      assert(!lines.slice(-12).includes(wording),wording);
      lines.push(wording);
      quotes.set(car.year,lines);
      for (const [id,h] of Object.entries(car.coverHistory || {})) {
        if (h.n !== car.n) continue;
        assert(h.count <= 2 && h.n - (covers.get(id) ?? -25) >= 25);
        covers.set(id,h.n);
      }
      feat++; C.train(car, ["con", "pow", "eye"][feat % 3]);
      if (car.ready && car.level !== "MLB") { assert(car.ready.pct >= 0 && car.ready.pct <= 150); maxPct = Math.max(maxPct, car.ready.pct); }
      assert(car.fans >= 0 && car.fans <= 100 && car.cash >= 0 && Math.abs(car.chem) <= 3 && Math.abs(car.trust) <= 3, "standing out of range"); }
    const seasons = [...quotes.values()].filter(lines=>lines.length>=54);
    const distinct = seasons.map(lines=>new Set(lines.slice(0,54)).size);
    console.log(seed,{majors,farm,distinct});
    assert(distinct.every(n=>n>=48));
    assert(majors > farm);
    assert.equal(new Set(car.feed.map(p=>p.id)).size,car.feed.length);
    assert(car.feed.length===64 && car.feed.every(p=>!(/undefined|NaN/.test(p.t))));
    assert.equal(car.stage, "retired", seed + " never retired");
    assert(car.draft.pick >= 1 && car.draft.pick <= 600 && toMLB != null, seed + " never reached the majors");
    assert(car.svc >= 3 || car.relCount, seed + ": a short career should end in a release"); // released players can retire early
    for (const k of Object.keys(car.r)) assert(car.r[k] >= 20 && car.r[k] <= 83, k);
    for (const [k] of CL.DEV) { const v = CL.dev(car, k); assert(Number.isFinite(v) && v >= 15 && v <= 95, k + " " + v); }
    assert.deepEqual(scenes.slice(0, 3), ["recruit", "draft", "bus"]); assert(scenes.includes("retire") && events.size >= 12, "story too thin");
    for (const k of ["schedule", "offers", "winter"]) assert(kinds.has(k), k);
    for (const n of car.news) assert(!/undefined|NaN|\[object|null/.test(n.t), n.t);
    for (const m of car.book) assert(m.title && m.head && !/undefined|NaN/.test(m.head + m.text), m.id);
    assert(car.book.some((m) => m.id === "debut") && car.trophies.show && car.retired && car.retired.hof);
    return { car, toMLB, pas, events: events.size, maxPct };
  };
  const tiers = { great: run("t1", 30, "power", "showman"), avg: run("t2", 140, "balanced", "grinder"), poor: run("t3", 400, "contact", "quiet") };
  const ops = (k) => C.slash(tiers[k].car.mlb).ops;
  assert(ops("great") > ops("avg") && ops("avg") > ops("poor"), "skill should show in the stats");
  assert(tiers.great.toMLB >= 25 && tiers.great.toMLB <= 60, "great: games to the majors " + tiers.great.toMLB);
  assert(tiers.poor.toMLB > tiers.great.toMLB, "a struggling hitter should take longer");
  assert(tiers.great.car.retired.hof.inducted && !tiers.poor.car.retired.hof.inducted, "Great career should qualify and struggling career should miss");
  // a struggling hitter is released, and earns much less big league service time than a great one
  assert(tiers.poor.car.relCount >= 1, "a poor hitter should be released"); assert(tiers.poor.car.svc + 6 <= tiers.great.car.svc, "a poor hitter should earn less service time");
  // stories: every name is used once, no story more than four times a career, the bus stays out of the majors
  { const ST = require("../wip/dingers/js/career-story.js"); const ids = ST.EVENTS.map((e) => e.id); assert.strictEqual(new Set(ids).size, ids.length, "two stories share a name");
    for (const x of Object.values(tiers)) for (const [id, n] of Object.entries(x.car.evN || {})) { const e = ST.EVENTS.find((q) => q.id === id); assert(n <= ((e && e.max) || 4), id + " told " + n + " times"); }
    assert(!ST.EVENTS.find((e) => e.id === "bus").when({ level: "MLB" }, {}), "bus trouble in the majors"); }
  // mentoring: a long big league career gets a prospect to mentor, who moves up the ladder; a short one doesn't
  { const P = tiers.great.car.people || {}; assert(P.mentee && P.mentee.name && !/undefined/.test(P.mentee.name), "a veteran should get a prospect to mentor");
    assert(["A+", "AA", "AAA", "MLB"].includes(P.mentee.level) && (tiers.great.car.mentored || 0) <= 2);
    assert(!(tiers.poor.car.people || {}).mentee, "a short career shouldn't get a mentee");
    console.log({ mentee: P.mentee.level, mentored: tiers.great.car.mentored || 0, avgMentee: ((tiers.avg.car.people || {}).mentee || {}).level || "none" }); }
  // no hitting coach shares a surname with his manager or your roommate
  { const ST = require("../wip/dingers/js/career-story.js"), S2 = require("../wip/dingers/js/sim.js"); let clash = 0;
    for (let i = 0; i < 400; i++) { const c = ST.crew(S2.rng("crew" + i)), sur = (n) => n.split(" ")[1]; if (sur(c.coach) === sur(c.mgr) || sur(c.coach) === sur(c.mate)) clash++; }
    assert(clash <= 2, "coach surname clashes: " + clash); }
  // the Hall's ballot: up to ten winters, 75% to get in
  for (const x of Object.values(tiers)) { const h = x.car.retired.hof; assert(Array.isArray(h.ballot) && h.ballot.length <= 10); if (h.inducted) assert(h.ballot[h.ballot.length - 1].pct >= 75 && h.eligible); }
  // never swinging: the sim plays it safe, so a career it bats through hits poorly and stays out of the Hall
  { const sc = C.newCareer({ name: "Sim Only", num: 9, pos: "SS", style: "balanced", seed: "simonly" }, Date.UTC(2026, 11, 17)); C.autopilot(sc, null, { max: 12000 });
    const so = C.slash(sc.mlb.pa ? sc.mlb : sc.career).ops; assert(sc.stage === "retired" && so < ops("avg") && !sc.retired.hof.inducted, "sim-only career: " + so); assert(sc.simShare > 0.9); }
  for (const [k, x] of Object.entries(tiers)) console.log({ career: k, pick: x.car.draft.pick, toMLB: x.toMLB, svc: x.car.svc, mlb: `${C.f3(C.slash(x.car.mlb).avg)}/${C.f3(ops(k))}`, hr: x.car.mlb.hr, titles: x.car.titles, hof: x.car.retired.hof.score, events: x.events, book: x.car.book.length, trophies: Object.keys(x.car.trophies).length, played: x.pas });
  // the same seed and the same swings make the very same career (nothing reads the clock or Math.random mid-career)
  const again = run("t1", 30, "power", "showman").car, strip = (c) => JSON.stringify(Object.assign({}, c, { daily: null, dailyDone: 0, cash: 0, tx: [] }));
  assert.equal(strip(again), strip(tiers.great.car), "career not repeatable");
  {
    const car=C.newCareer({name:"River",seed:"density"}, Date.UTC(2026,11,17));
    const g=C.startGame(car);
    let aboard=0, risp=0;
    for (let i=0;i<20000;i++) {
      g.key="density-"+Math.floor(i/4);
      g.i=i%4;
      const [a,b,c]=C.moment(car,g).runners;
      aboard+=a+b+c;
      risp+=b||c;
    }
    console.log({runners:aboard/20000,risp:risp/20000});
    assert(Math.abs(aboard/20000-.64)<.02 && Math.abs(risp/20000-.27)<.02);
  }
  // The player sees the bases before choosing to simulate. Score those exact runners.
  for (let n=0; n<200; n++) {
    const car=C.newCareer({name:"Sam Lake", seed:"bases"+n}, Date.UTC(2026,11,17));
    const g=C.startGame(car);
    while (g.i<C.PAS) {
      const sc=C.moment(car,g), aboard=sc.runners.reduce((a,b)=>a+b,0);
      C.simPA(car,g);
      const pa=g.pas.at(-1);
      assert.equal(pa.runs,pa.line.rbi);
      if (pa.kind==="HR") assert.equal(pa.runs,1+aboard);
      else assert(pa.runs<=aboard);
      if (pa.kind==="K") assert.equal(pa.runs,0);
      if (pa.kind==="BB") assert.equal(pa.runs,+(aboard===3));
      if (pa.walkoff && pa.kind!=="HR") assert.equal(sc.us+pa.runs,sc.them+1);
    }
    const final=C.finishGame(car);
    if (g.walkoff) assert(final.won);
  }
  {
    const c=C.newCareer({name:"Test River",style:"balanced",seed:"audit2"},Date.UTC(2026,11,17));
    C.autopilot(c,x=>x.stage==="callup");
    assert(c.tx.some(x=>x.amt>0 && x.t.endsWith(" salary after taxes")), "missing salary transaction");
    const deposit=c.tx.find(x=>x.t.endsWith(" salary after taxes"));
    assert(Number.isInteger(deposit.balance) && deposit.gross>=deposit.amt);
    assert(Math.abs(deposit.gross*.72-deposit.amt)<1);
    assert.equal(c.tx[0].balance,c.cash);
    assert.equal(c.statements[0].close,c.cash);
    for(const r of c.statements) assert.equal(r.open+r.gross-r.tax+r.other-r.shop-r.fees,r.close);
    const g=C.startDebut(c);
    C.simPA(c,g);
    C.finishDebut(c);
    assert.equal(c.mlb.g,1);
    assert.equal(c.season.bySource.MLB.featured.g,1);
    const tracked=JSON.parse(JSON.stringify([...c.seasons,c.season]));
    assert(tracked.some(se=>Object.values(se.bySource||{}).some(x=>x.between.g>0)));
    for(const se of tracked) for(const [lv,line] of Object.entries(se.byLevel)){
      const parts=se.bySource[lv];
      for(const key of Object.keys(C.blank()))
        assert.equal(parts.featured[key]+parts.between[key],line[key],lv+" "+key);
    }
    const day=c.league.day, games=c.season.w+c.season.l, pa=c.mlb.pa;
    c.injury={ask:true,games:3,part:"wrist"};
    c.pending=[{id:"injury"}];
    C.resolve(c,"injury","rest");
    assert.equal(c.league.day,day+3);
    assert.equal(c.season.w+c.season.l,games+3);
    assert.equal(c.mlb.pa,pa);
    c.injury={ask:true,games:20,part:"ankle",rehab:"AAA"};
    c.pending=[{id:"injury"}];
    C.resolve(c,"injury","rest");
    assert.equal(c.season.rehab.line.g,3);
    assert.equal(c.season.rehab.line.pa,12);
    assert.equal(c.league.day,day+23);
    assert.equal(c.mlb.pa,pa);
    assert.equal(c.injury,null);
  }
  // the shop: no double purchases, no spending money you don't have
  const shop = C.newCareer({ name: "Shop Test", style: "contact", seed: "shop" }, Date.UTC(2026, 11, 17));
  assert(C.buy(shop, "float") && !C.buy(shop, "float") && shop.trophies.float); shop.cash = 0; assert(!C.buy(shop, "spread") && shop.cash === 0);
  // daily goals: three a day, one reroll, the same three for the same day
  const D = CL.daily(shop, "2027-04-01"); assert.equal(D.list.length, 3); assert.equal(new Set(D.list.map((x) => x.id)).size, 3);
  assert(CL.reroll(shop, 0) && !CL.reroll(shop, 1)); const D2 = CL.daily(C.newCareer({ name: "Shop Test", style: "contact", seed: "shop" }, Date.UTC(2026, 11, 17)), "2027-04-01"); assert.deepEqual(D2.list.slice(1).map((x) => x.id), D.list.slice(1).map((x) => x.id));
  // first version saves: a finished climb carries on into the big leagues; one mid-climb keeps its place; blanks fill in
  const v1 = JSON.parse(JSON.stringify(tiers.avg.car)); Object.assign(v1, { v: 1, stage: "done", level: "MLB", dx: undefined, people: undefined, book: undefined, inv: undefined, contract: null, league: null, post: null, svc: undefined, mlb: undefined, fans: undefined, retired: null, p: Object.assign({}, v1.p, { look: undefined }) });
  const up = C.migrate(v1); assert(up.v === C.VERSION && up.stage === "mlb" && up.level === "MLB" && up.contract && up.league && up.fans === 15 && up.p.look.bat === "ash" && up.book.some((m) => m.id === "debut"));
  assert(["schedule", "offers"].includes(C.next(up).k));
  const mid = C.newCareer({ name: "Mid Climb", style: "speed", seed: "mid" }, Date.UTC(2026, 11, 17)); C.autopilot(mid, (c) => c.level === "AA" && c.season.played >= 3);
  const mv1 = C.migrate(Object.assign(JSON.parse(JSON.stringify(mid)), { v: 1, lvObj: [], league: null })); assert(mv1.level === "AA" && mv1.lvObj.length === 3 && mv1.league && C.readiness(mv1).pct >= 0);
  assert.equal(C.migrate({ v: 1 }), null);
  // backup codes: older and newer saves read back; anything else is refused
  if (typeof btoa === "function") { const code = C.exportCode(up), back = C.importCode(code); assert(back && back.p.name === up.p.name && back.v === C.VERSION); assert.equal(C.importCode("DGC1.bm9wZQ=="), null); assert.equal(C.importCode("hello"), null); }
  // every big league club has its four real affiliates, and every short name is unique within a level
  for (const lv of ["A", "A+", "AA", "AAA"]) { const ids = C.CLUBS.map((c) => C.affiliate(c, lv).id); assert.equal(new Set(ids).size, 30, lv); }
}

// the save file: a damaged one opens anyway, and two tabs keep each other's games
{
  const vm=require("node:vm"), fs=require("node:fs"), path=require("node:path");
  const code=fs.readFileSync(path.join(__dirname,"../wip/dingers/js/storage.js"),"utf8");
  const disk={}, localStorage={getItem:k=>k in disk?disk[k]:null,setItem:(k,v)=>{disk[k]=String(v);}};
  const tab=()=>{ const self={}; vm.runInNewContext(code,{self,localStorage,document:{getElementById:()=>({})}}); return self.DingersStorage; };
  for(const bad of ["{","5","[]",'{"team":9,"jname":5,"jnum":{"a":1},"bestStreak":"x","lag":"q","derby":3,"days":[1],"held":{"derby":1}}']) {
    disk["dingers.v2"]=bad; delete disk["dingers.v2.unread"];
    const {store}=tab();
    assert.equal(store.team,null); assert.equal(store.jname,""); assert.equal(store.jnum,27); assert.equal(store.bestStreak,0); assert.equal(store.lag,0);
    if(!bad.startsWith('{"'))assert.equal(disk["dingers.v2.unread"],bad,"an unreadable save is put aside");
  }
  delete disk["dingers.v2"];
  const pitch={ab:{},res:{},inp:{}}, a=tab(), b=tab();
  a.store.days["2026-12-01"]={log:[pitch],done:true}; a.store.bestStreak=4; a.store.derbyParks.p1={best:9,far:400,pace:[1,2]}; a.recordRound("2026-12-01","p1",{score:9,hr:8,far:400}); a.save();
  b.store.days["2026-12-01"]={log:[pitch]}; b.store.days["2026-12-02"]={log:[pitch],done:true}; b.store.derbyParks.p1={best:5,far:460,marker:{feet:460}}; b.store.jname="NEW"; b.save();
  a.save();
  const end=JSON.parse(disk["dingers.v2"]);
  assert(end.days["2026-12-01"].done && end.days["2026-12-02"].done); assert.equal(end.bestStreak,4); assert.equal(end.derbyParks.p1.best,9); assert.equal(end.rounds.length,1);
  assert.equal(end.derbyParks.p1.marker.feet,460); assert.equal(end.derbyParks.p1.far,460); assert.deepEqual(end.derbyParks.p1.pace,[1,2]);
  assert.equal(a.sync(),false,"a tab's own save is not news to it");
  // the three innings record: the copy with more finished games wins; leaderboard ranks come from both
  a.store.inn={w:1,l:0,parks:{p1:[1,0]},trip:["p1"],trips:0,highs:{p1:4}}; a.save();
  b.store.jname="AGAIN"; b.store.ranks=[{date:"2026-12-02",rank:3,best:9}]; b.save(); a.save();
  const both=JSON.parse(disk["dingers.v2"]); assert.equal(both.inn.w,1); assert.equal(both.inn.highs.p1,4); assert.equal(both.ranks.length,1);
  // a half-finished game survives the other tab's save, its later copy wins, and a finished one never comes back
  const half=(key,at)=>({key,at,gs:{runners:[0,0,0]}});
  a.store.held.innings=half("k1",100); a.save(); b.save(); assert.equal(JSON.parse(disk["dingers.v2"]).held.innings.key,"k1");
  a.store.held.innings=half("k1",200); a.save(); b.save(); assert.equal(b.store.held.innings.at,200);
  b.store.held.derby=half("d1",150); b.save(); a.save(); assert.equal(a.store.held.derby.key,"d1");
  delete a.store.held.innings; a.store.heldGone.innings={key:"k1",at:300}; a.save(); assert.equal(a.store.held.innings,undefined);
  b.save(); assert.equal(b.store.held.innings,undefined,"a finished game came back from the other tab"); assert.equal(b.store.held.derby.key,"d1");
  b.store.held.innings=half("k2",250); b.save(); a.save(); assert.equal(a.store.held.innings.key,"k2","a different game was dropped");
  console.log("Saves: damaged files open, two tabs keep both sets of games and half-finished ones");
}

// A home run comes down on something, bounces with less in it each time, and ends at rest where anybody could find it.
{
  const deck=(a,b)=>{ // seats from 14 ft past a 375 ft wall, 13 ft up, climbing half a foot a foot; grass under everything
    const top=(p)=>{ const r=Math.hypot(p[0],p[2]); return r>389 ? 13+(r-389)*.54 : 0; };
    if(b[1]>top(b)) return null; const l=Math.hypot(.54,1), r=Math.hypot(b[0],b[2]);
    return {t:.5,n:top(b)?[-b[0]/r*.54/l,1/l,-b[2]/r*.54/l]:[0,1,0],kind:top(b)?"seats":"ground"}; };
  for(const over of [3,20,60]) for(const h of [40,80,118]) {
    const bb={from:{x:0,y:1,z:3},to:{x:0,y:375+over,z:22},h,uW:375/(375+over),dur:2000};
    const p=broadcast.homerPath(bb,deck);
    assert(p.hits.length>=1 && p.hits.length<=9,"it lands"); assert(p.end-p.t0<=5.1);
    assert(Math.abs(broadcast.homerAt(p,p.t0)[1]-broadcast.homerHeight(bb,bb.uW))<.01,"no jump at the fence");
    for(let i=1;i<p.pts.length;i++) assert(Math.hypot(...p.pts[i].map((x,k)=>x-p.pts[i-1][k]))<4,"no skipping");
    assert.deepEqual(broadcast.homerPath(bb,deck).rest,p.rest); // the same ball always lands the same way
  }
}

// Walk-up music: every song a player can pick is written, fills its bars exactly, and starts on the first beat.
{
  const M=require("../wip/dingers/js/music.js"), ST=require("../wip/dingers/js/career-story.js");
  for(const n of [...ST.SONGS,"Haul Away, Shortstop (Sea Shanty)"]) assert(M.SONGS[n],"no music for "+n);
  for(const n of M.NAMES) { const s=M.SONGS[n], total=s.bar*s.chords.length, sc=M.score(n);
    for(const [ins,,notes] of s.parts) assert.equal(notes.trim().split(/\s+/).reduce((a,w)=>a+ +(w.split(":")[1]||1),0),total,n+" "+ins);
    for(const k of ["kick","snare","clap","hat","stomp"]) if(s[k]) assert.equal(s[k].length,s.bar*4,n+" "+k);
    assert(sc.events.every(e=>e.t>=0 && e.t<sc.beats && (e.m===undefined || (e.m>20 && e.m<100))),n); assert(sc.events.some(e=>e.t===0)); }
}
