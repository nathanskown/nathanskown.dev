const assert = require("node:assert/strict");
global.self = global;
require("../wip/dingers/js/teams.js");
const C = require("../wip/dingers/js/career.js");
let car=C.newCareer({seed:"auditdec0",style:"power",personality:"quiet"},Date.UTC(2026,11,17));
C.autopilot(car,x=>x.level==="MLB" && x.season.played>=5 && C.next(x).k==="schedule",{max:14000});
assert(car.season.played>=5,car.stage);
function face(kind) {
  const sc=C.moment(car,C.startGame(car));
  const hit=kind==="HR";
  C.recordPA(car,sc,null,[{ab:{pitch:{t:"FF",mph:95,x:-.6,z:.8}},inp:{action:"swing"},res:{kind,hit,runs:+hit,label:kind,banner:kind}}]);
}
face("K");
car=JSON.parse(JSON.stringify(car));
assert.equal(car.armNotes[0].pa,1);
assert.equal(car.armNotes[0].finish.mph,95);
car.game.key+="rematch";
car.game.post=true;
face("HR");
assert.equal(car.armNotes[0].h,1);
assert.equal(car.armNotes[0].ab,2);
assert.equal(car.season.duelClip.before,"K");
car.lockerLetter={year:car.season.year,reply:"Saved a seat"};
const film=C.Y.film(car);
assert(film.some(x=>x[1]==="October rematch" && x[3].includes("HR")));
assert(film.some(x=>x[3]==="Saved a seat"));
console.log("Pitcher history and season film passed");
