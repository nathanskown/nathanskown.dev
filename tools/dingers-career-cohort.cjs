// Broader regression cohort. Unlike the six-story test, take default choices.
const C = require("../wip/dingers/js/career.js");
const assert = require("node:assert/strict");
const count = { seasons:0, games:0, posts:0, actions:0, maxGap:0 };
for (let i=0; i<12; i++) {
  const car=C.newCareer({
    seed:"auditdec"+i,
    style:["power","balanced","contact"][i%3],
    personality:["quiet","grinder","showman","clown"][i%4]
  }, Date.UTC(2026,11,17));
  let last=-1, action=null;
  C.autopilot(car,c=>{
    if (c.level !== "MLB") return false;
    if (C.next(c).k==="seasonEnd") {
      count.seasons++;
      assert.equal(c.league.day,162,c.seed+" "+c.year);
    }
    if (last===c.n) return false;
    const posts=c.feed.filter(p=>p.n===c.n);
    const actions=posts.filter(p=>p.act).length;
    if (action===null || actions) action=c.n;
    count.games++;
    count.posts+=posts.length;
    count.actions+=actions;
    count.maxGap=Math.max(count.maxGap,c.n-action);
    assert.equal(new Set(c.feed.map(p=>p.t)).size,c.feed.length);
    last=c.n;
    return false;
  },{retireAt:36,max:10000});
  assert.equal(car.stage,"retired");
}
console.log(count);
