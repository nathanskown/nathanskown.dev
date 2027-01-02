// Regression cases for Career handoffs, official scoring and older saves.
const assert = require("node:assert/strict");
const C = require("../wip/dingers/js/career.js");
const L = require("../wip/dingers/js/career-life.js");
const c = C.newCareer({ seed:"plays-C", name:"River Vale", pos:"C", style:"balanced", personality:"quiet", town:"Birch" }, Date.UTC(2026,5,1));
C.autopilot(c, x => x.level === "MLB" && x.season.played >= 5 && C.next(x).k === "schedule", {max:9000});
assert.equal(c.level,"MLB");
c.book = [];
L.memory(c,"aim-groove",{});
for (let i=0;i<100;i++) L.memory(c,"story"+i,{});
assert.equal(c.book.length,80);
assert(c.book.some(x=>x.id==="aim-groove"));
const note = {id:"ace",name:"Vale",result:"Single",year:c.year,h:1,ab:1,pa:1,finish:{t:"bad"}};
c.armNotes = [null,note];
assert.deepEqual(C.migrate(c).armNotes,[{...note,finish:null}]);
const g = C.startGame(c);
g.home = true;
g.i = 3;
g.inns[3] = 9;
g.line.us.fill(0);
g.line.them.fill(0);
g.line.us[0]=1;
g.line.us[7]=2;
g.line.them[8]=1;
const sc = C.moment(c,g);
assert.deepEqual([sc.inn,sc.us,sc.them],[8,1,0]);
g.line.us.fill(0);
g.line.them.fill(0);
g.inns[3]=9;
let wins=0;
function sample(b,s) {
  const totals = {K:0,BB:0};
  for(let i=0;i<1500;i++){
    Object.assign(g,{key:"scan"+i,i:3,pas:[],walkoff:false});
    c.simShare=0;
    c.form=0;
    C.simPA(c,g,{b,s});
    const p=g.pas[0];
    if (p.kind==="K" || p.kind==="BB") totals[p.kind]++;
    if (!p.walkoff || p.kind==="HR") continue;
    wins++;
    assert.equal(p.runs,1);
    if (p.started[2]) assert(!["2B","3B"].includes(p.kind));
    if (p.started[1]) assert.notEqual(p.kind,"3B");
    assert.equal(p.line.d,+(p.kind==="2B"));
    assert.equal(p.line.t,+(p.kind==="3B"));
  }
  return totals;
}
const behind=sample(0,2), ahead=sample(3,0);
assert(wins>0 && behind.K>ahead.K && ahead.BB>behind.BB);
console.log({wins,behind,ahead});
