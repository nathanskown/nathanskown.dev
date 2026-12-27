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
