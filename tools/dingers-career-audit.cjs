// Deterministic careers with shuffled story decisions. No network or clock.
const assert = require("node:assert/strict");
const base = "../wip/dingers/js/";
const C = require(base+"career.js"), S = require(base+"sim.js"), L = require(base+"career-life.js");
const runs=[], starts=new Set();
let years=0,recalls=0,max=0,personaN=0,storyN=0;
for(const [i,pos] of ["C","2B","LF","CF","1B","SS"].entries()){
  const seed="story-check-"+i, roll=S.rng(seed);
  const c=C.newCareer({seed,name:"River Vale",pos,style:["contact","balanced","power","speed"][i%4],
    personality:["quiet","clown","grinder","showman"][i%4],town:["Birch","Lake","Creek","Mesa","Grove","Ridge"][i]},Date.UTC(2026,11,17));
  const events=new Set(), sponsors=[], headlines=new Map(), printed=new Map();
  let last=-1;
  C.autopilot(c,car=>{
    const nx=C.next(car);
    if(nx.k==="choice" && nx.ev.story){
      events.add(nx.ev.id);
      // the personality answer shows only where it fits, never at practice-field drills
      if(/^field/.test(nx.ev.id)) assert(!nx.ev.choices.some(x=>x[0]==="persona"),nx.ev.id);
      if(nx.ev.choices.some(x=>x[0]==="persona")) personaN++; storyN++;
      const j=Math.floor(roll()*nx.ev.choices.length);
      // Autopilot resolves the first story choice.
      nx.ev.choices.unshift(...nx.ev.choices.splice(j,1));
    }
    if(nx.k==="offers" && nx.kind==="spons" && !nx.list[0].renew) sponsors.push(nx.list[0].id);
    if(nx.k==="seasonEnd" && car.level==="MLB"){
      years++;
      assert.equal(car.league.day,162,seed+" "+car.year);
    }
    if(last!==car.n){
      last=car.n;
      if(car.last?.promo?.recall) recalls++;
      for(const [key,item] of Object.entries(car.coverHistory||{})){
        if(item.n!==last) continue;
        assert(last-(headlines.get(key)??-25)>=25);
        headlines.set(key,last);
        max=Math.max(max,item.uses);
        assert(item.uses<=3);
        if(item.printed){
          printed.set(item.printed,1+(printed.get(item.printed)||0));
          assert(printed.get(item.printed)<=3);
        }
      }
    }
    return false;
  },{retireAt:36,max:12000});
  assert.equal(c.stage,"retired");
  assert(sponsors.length>=3);
  starts.add(sponsors.slice(0,3).join("/"));
  runs.push(events);
  console.log(seed,pos,c.p.style,c.p.personality,events.size,sponsors.slice(0,3));
}
const common=[...runs[0]].filter(id=>runs.every(s=>s.has(id))).length;
const observed=new Set(runs.flatMap(s=>[...s])).size;
console.log({common,observed,overlap:common/observed,years,recalls,max,starts:starts.size,persona:personaN+"/"+storyN});
// a personality answer on some stories, not on every one
assert(personaN>0 && personaN<storyN*0.6);
assert(common/observed<.4 && starts.size===6);
assert.equal(L.BRANDS.length,37); // 25, and the dozen in career-deals.js
