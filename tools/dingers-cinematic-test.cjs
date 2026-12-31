// Exercise the live camera code without a graphics driver.
const assert = require("node:assert/strict");
global.location = {search:"?debug"};
global.self = { DingersSim: require("../wip/dingers/js/sim.js") };
for (const file of ["engine","heads","teams","animation","baserunning","broadcast","fielding","camera","world"]) require("../wip/dingers/js/"+file+".js");
for (const act of ["reset","checkRunner"]) for(let i=0;i<=132;i++) {
  const q = self.DingersMotion.actPose("arm",act,i/60);
  assert(Object.values(q).flat().every(Number.isFinite),act);
  assert.equal(q.footL[1],0);
  assert.equal(q.footR[1],0);
}
const beats = [{cam:"chalk",d:1.4},{cam:"arm",act:"reset",d:2.2}];
for (const [clientWidth,clientHeight] of [[320,568],[390,844],[740,360],[1366,768]]) {
  for(const shot of [{name:"opener",beats},{name:"bag",base:1},{name:"bag",base:3},{name:"relay"}]) {
    for (const reducedMotion of [true,false]) {
      const s = Object.assign(Object.create(self.DingersStage.Stage.prototype),{
        shotState:{...shot,t0:0},cv:{clientWidth,clientHeight},r:{post:{}},cam:{},pitcher:{pos:[0,1,-60.5]}
      });
      let first;
      for(const t of [0,.4,1.1,1.5,2.1]) {
        s.time=t;
        s.direct(.016,{reducedMotion});
        const {eye,at,fov} = s.cam;
        assert([...eye,...at,fov].every(Number.isFinite));
        first ||= eye;
        if(t===1.1) assert.equal(eye.every((x,i)=>x===first[i]),reducedMotion);
      }
    }
  }
}
console.log("Cinematic poses and cameras passed");

const studio = require("../wip/dingers/js/presentation.js");
const derby = studio.roundMetrics([{feet:390,hr:true},{feet:430,hr:true,gold:true},{feet:333,hr:false}]);
assert.deepEqual(derby,{total:820,average:410,gold:1});
assert.equal(studio.roundMetrics([]).average,0);
const sample=[100,120,140,0].map((pts,i)=>({pts,inp:{},ab:{pitch:{}},res:{paEnd:true,walkoff:i===3}}));
assert.deepEqual(studio.highlights(sample),sample.slice(1));
assert.equal(sample[0].pts,100);
for(let i=0;i<=126;i++){
  const pose=self.DingersMotion.actPose("bat","setGrip",i/60);
  assert(Object.values(pose).flat().every(Number.isFinite));
}
console.log("Broadcast recap and grip tests passed");

// Nine distinct starting positions must converge before contact.
const motion = self.DingersMotion;
const setups = new Set();
for (let slot=0;slot<9;slot++) {
  setups.add(motion.batterPose(0,null,2.5,slot).az);
  assert.deepEqual(motion.batterPose(1,.42,2.5,slot),motion.batterPose(1,.42,2.5,0));
}
assert.equal(setups.size,9);
for (const ph of ["L","R"]) for (const runners of [[],[1]]) {
  const ab={ph,runners};
  for(let i=0;i<=60;i++) {
    const q=motion.deliver(i/60,0,ab,1,false);
    assert([...q.tHand,...q.gHand,...q.footL].every(Number.isFinite));
  }
  assert.deepEqual(motion.deliver(1,0,ab,1,false),motion.pitcherPose(1,0));
}
for(const reducedMotion of [false,true]) for(const base of [0,1,2,3]) {
  const s=Object.assign(Object.create(self.DingersStage.Stage.prototype),{
    shotState:{name:"follow",base,decisive:true,t0:0},cv:{clientWidth:390,clientHeight:844},
    r:{post:{}},cam:{},batter:{pos:[62,0,-63],yaw:.4},bRun:{d:90*base}
  });
  let start;
  for(const time of [0,.5,1.2,2.5]) {
    s.time=time;
    s.direct(.016,{mode:"result",reducedMotion});
    const view=[...s.cam.eye,...s.cam.at,s.cam.fov];
    assert(view.every(Number.isFinite));
    start ||= view;
    if(time===2.5) assert.equal(start.every((x,i)=>x===view[i]),reducedMotion);
  }
}
console.log("Nine batting stances, pitch releases and decisive play cameras passed");

// Feedback reads completed plays only. Gold and distance records outrank streaks.
{
  const report = require("../wip/dingers/js/presentation.js");
  const check = require("node:assert/strict");
  check.equal(report.roundCall(480,true,4,420),"Gold! +2");
  check.equal(report.roundCall(480,false,4,420),"New best!");
  check.equal(report.roundCall(475,false,0,0),"Into orbit!");
  check.equal(report.pitchingNotes([]),"");
  const missed={ab:{top:true,b:0,s:0,pitch:{t:"FF"}},inp:{action:"swing"},res:{kind:"SW"}};
  check.match(report.pitchingNotes([missed]),/1\/1 first-pitch strikes/);
  check.equal(report.pitchingNotes([{...missed,ab:{...missed.ab,top:false}}]),"");
}

// Calls and targets must clear before the glove takes over.
{
  const pose=(time,extra={},base=0)=>{
    const q={nod:0,tHand:[-1,3,0],gHand:[1,3,0]};
    self.DingersMotion.fieldAction(q,{air:true,out:true,who:5,grab:3,throws:[],...extra},5,time,base,{});
    return q;
  };
  assert(pose(.95).tHand[1]>5);
  assert.equal(pose(.95,{how:"dive"}).tHand[1],3);
  assert.equal(pose(2.95).tHand[1],3);
  assert(pose(2,{hr:true}).nod<0);
  const relay={who:6,throws:[{from:6,to:2,rel:3.7,arr:4.3}]};
  assert(pose(3.4,relay,2).tHand[1]>5);
  assert.equal(pose(3.7,relay,2).tHand[1],3);
}
{
  const journey=require("../wip/dingers/js/career-journey.js");
  journey.bind({tidy:x=>x},null,null,null,{});
  const keys=(wa,wb,won,round=2)=>{
    const c={scenes:[]}, rc={won,walkoff:won,series:{name:"Series",wa,wb,best:7,over:Math.max(wa,wb)===4,won}};
    for(let i=0;i<2;i++) journey.october(c,rc,round);
    return c.scenes.map(s=>s.key);
  };
  assert.deepEqual(keys(3,3,true),["octDecider"]);
  assert.deepEqual(keys(2,3,true),["octAlive"]);
  assert.deepEqual(keys(4,2,true),["octAdvance"]);
  assert.deepEqual(keys(4,3,true,3),[]);
  assert.deepEqual(keys(3,4,false),["octExit"]);
  assert.deepEqual(keys(1,0,true),["octWalk"]);
}
console.log("Fielding signals and postseason scenes passed");

// A real catcher skeleton, with stand-ins for everyone else in the steal scene.
{
  const proto=self.DingersStage.Stage.prototype;
  const original=proto.playSet;
  proto.playSet=()=>false;
  require("../wip/dingers/js/career-live.js");
  const live=proto.playSet;
  proto.playSet=original;
  for(const [fps,pick] of [[30,"hold"],[60,"won"],[120,"lost"]]){
    const extra=()=>({hide(){},place(){},pose(){},bat:{},handsW:{L:[0,3,0],R:[0,3,0]}});
    const st={mode:"club"}, stage=Object.assign(Object.create(proto),{
      time:0,ab:{ph:"R",runners:[0,0,0]},shotState:{name:"live",play:"cs",side:"field",pos:"C"},
      batter:extra(),pitcher:extra(),fielders:[extra(),extra()],ump:extra(),runners:[extra(),extra(),extra()],tracer:[]
    });
    const c=stage.catcher=Object.assign(Object.create(self.__poses.Person.prototype),{
      role:"catcher",look:{},st:stage,hide(){}
    });
    c.place([0,0,2.6],Math.PI,false);
    stage.receivePitch({mode:"play"},stage.ab);
    assert(c.held.q.kneel);
    let planted;
    for(let i=1;i<=fps*4;i++){
      stage.time=i/fps;
      if(i===fps*3)stage.shotState.pick=pick;
      stage.receivePitch(st,stage.ab);
      live.call(stage,st);
      const legs=c.joints.legs.flat(2);
      assert(legs.every(Number.isFinite));
      if(i>=fps*2 && i<=fps*3){
        planted ||= legs;
        assert.deepEqual(legs,planted,"catcher moved during the choice");
      }
    }
    assert.notDeepEqual(c.joints.legs.flat(2),planted);
  }
  console.log("Catcher holds the decision crouch at 30, 60 and 120 fps");
}

// Replaying from either rail must never put the camera underground or on the ball.
for(const bh of ["L","R"]) for(const [clientWidth,clientHeight] of [[320,568],[740,360]]) {
  const openings=new Set();
  for(const replayView of ["side","reverse","high","first","third","dugout"]){
    const stage=Object.assign(Object.create(self.DingersStage.Stage.prototype),{
      shotState:{name:"replay",t0:0},cv:{clientWidth,clientHeight},r:{post:{}},cam:{},ab:{bh}
    });
    for(const since of [0,160,450,840,1230]){
      stage.time=since/1000;
      stage.direct(.016,{replayView,since,bb:{to:{x:70,y:390}},ballW:[since*.03,4+since*.05,-since*.2]});
      const {eye,at,fov}=stage.cam;
      assert([...eye,...at,fov].every(Number.isFinite));
      assert(eye[1]>0 && fov>0 && Math.hypot(...eye.map((x,i)=>x-at[i]))>.1);
      if(!since)openings.add(eye.join());
    }
  }
  assert.equal(openings.size,6);
}
console.log("Six replay angles on both sides of the plate passed");
// Match each greeting to the runner's location across display refresh rates.
for(const fps of [30,60,120]){
  const model=()=>({
    pos:[0,0,0],look:{},hide(){},
    place(p,yaw){this.pos=p;this.yaw=yaw;},
    pose(q){this.q=q;},
    hand(key){
      const [x,y,z]=this.q[key],c=Math.cos(this.yaw),s=Math.sin(this.yaw);
      return [this.pos[0]+x*c+z*s,y+this.pos[1],this.pos[2]+z*c-x*s];
    }
  });
  const b=model(), mate=model(), s=Object.assign(Object.create(self.DingersStage.Stage.prototype),{
    ab:{bi:1},batter:b,runners:[mate,model(),model()],time:0,
    bRun:{leg:3,d:318,at:[-30,30],vk:.6,ph:0,yaw:null,dropped:true}
  });
  let gap=Infinity;
  for(let frame=0;frame<fps*2 && s.bRun.d<360;frame++){
    s.time+=1/fps;
    s.batterRun({bk:"HR",reach:true},1/fps);
    s.welcome(true);
    const hand=mate.hand("gHand");
    gap=Math.min(gap,Math.hypot(...b.hand("tHand").map((x,i)=>x-hand[i])));
  }
  assert(gap<.22,"high five missed at "+fps+" fps");
}
for(const ph of ["L","R"]){
  const arm={ph,pitcher:"Riley Reed",runners:[]};
  assert.deepEqual(motion.deliver(.43,0,arm,1,true),motion.deliver(.43,0,{...arm,kind:"CH",velo:81},1,true));
  assert.deepEqual(motion.deliver(1,0,arm,1,true),motion.pitcherPose(1,0));
}

// The sideline lens should dip only for a real slide, then recover.
for(const [width,height] of [[320,568],[740,360],[1280,720]]) {
  function target(recover,quick=false,reducedMotion=false) {
    const stage=Object.assign(Object.create(self.DingersStage.Stage.prototype),{
      time:1,shotState:{name:"follow",base:2,t0:0,cut:true},cv:{clientWidth:width,clientHeight:height},
      r:{post:{}},cam:{},batter:{pos:[0,0,-127.28],yaw:0},bRun:{d:180,recover}
    });
    stage.direct(.016,{mode:"play",reducedMotion,bb:{playTime:5,quick}});
    return stage.cam.at[1];
  }
  assert(target(0)<target(.25) && target(.25)<target(.6));
  assert.equal(target(0,true),target(.6));
  assert.equal(target(0,false,true),target(.6,false,true));
}
console.log("Slide cameras recover at second and respect reduced motion");
{
  // The Derby scoreboard says the one thing that matters before each swing.
  const { derbyBoard: DB } = require("../wip/dingers/js/presentation.js"), at = (o) => DB(Object.assign({ left: 6, score: 4, run: 0, gold: false, need: null }, o));
  assert.equal(at({}).big, "4 POINTS"); assert.equal(at({ score: 1 }).big, "1 POINT"); assert.equal(at({ run: 4 }).big, "4 STRAIGHT"); assert.equal(at({ gold: true, run: 4 }).big, "GOLD BALL");
  assert.equal(at({ need: 1 }).big, "FOR THE RECORD"); assert.equal(at({ need: 2 }).big, "4 POINTS"); assert.equal(at({ need: 2, gold: true }).big, "FOR THE RECORD"); assert.equal(at({ need: 0 }).big, "4 POINTS");
  assert.equal(at({ left: 1, need: 1 }).sub, "ONE SWING FROM A RECORD"); assert.equal(at({ left: 1 }).sub, "4 PTS · 1 OUT LEFT");
  const { derbyChase } = require("../wip/dingers/js/presentation.js");
  assert.equal(derbyChase(0,null,0),"");
  assert.equal(derbyChase(3,null,4),"2 pts to beat park best");
  assert.equal(derbyChase(4,null,4),"Tied · 1 pt to beat park best");
  assert.equal(derbyChase(5,null,4),"New park best");
  assert.equal(derbyChase(3,3,8),"Tied · 1 pt to beat friend");
  assert.equal(derbyChase(2,0,8),"Friend beaten by 2");
}
