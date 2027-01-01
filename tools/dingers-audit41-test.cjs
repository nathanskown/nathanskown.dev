// The fixes from the Dec 31, 2026 audit, each held in place. Run: node tools/dingers-audit41-test.cjs
const fs=require("fs"),path=require("path"),assert=require("assert/strict");
const J=path.join(__dirname,"../wip/dingers/js/"),C=require(J+"career.js"),L=require(J+"career-life.js"),W=require(J+"career-world.js"),A=require(J+"career-arcs.js"),T=require(J+"career-tales.js"),B=require(J+"booth.js"),E=require(J+"career-story.js");
const src=f=>fs.readFileSync(J+f,"utf8"); let n=0; const ok=(what,fn)=>{fn();n++;console.log("ok  "+what)};
const mk=(seed,until,o)=>{const c=C.newCareer({name:"Casey Rivers",seed,pos:"CF",town:"Dover"},1.79e12);if(until)C.autopilot(c,until,Object.assign({max:20000},o));return c};

ok("every shop item has its own id, and the private coach can be bought",()=>{
  const ids=L.SHOP.map(x=>x.id);assert.equal(new Set(ids).size,ids.length);
  const c=mk("coach",x=>x.level==="AA");c.level="MLB";c.cash=100000;assert.ok(C.buy(c,"tr-coach"));assert.equal(c.cash,35000);assert.ok(c.perks["tr-coach"]);
  assert.match(src("career-journey.js"),/c\.perks\["tr-coach"\]/);
});
ok("the friend's $600 comes back, and sending it back costs nothing",()=>{
  const p=A.ARCS.find(a=>a.id==="couch").nodes.c.picks.map(x=>A.costOf(x[3])*-1+Number((x[3].match(/cash\+(\d+)/)||[0,0])[1]));assert.deepEqual(p,[600,600,0]);
});
ok("every story choice that takes money says how much",()=>{
  let seen=0;const c=mk("price");c.cash=1e9;
  const lists=[...A.ARCS.flatMap(a=>Object.values(a.nodes).map(x=>x.picks)),...T.TALES.map(x=>x.picks),...Object.values(T.BEATS).flat().map(x=>x.picks),...T.CHAPTERS.map(x=>x.picks)];
  for(const p of lists.flat()) if(A.costOf(p[3])){seen++;assert.match(p[1]+" "+A.note(c,p,{}),/\$\d/,p[1]);}
  assert.ok(seen>=27,"found "+seen);
  c.cash=5;assert.match(A.note(c,["x","Buy it","Nice","cash-900"],{}),/\$900, and you don't have that much\. Nice/);
});
ok("home field: best of three all at the better seed, 2-2-1, 2-3-2, and the better record in the last two rounds",()=>{
  const at=(best)=>Array.from({length:best},(_,i)=>+W.hostsA({best,wa:i,wb:0}));
  assert.deepEqual(at(3),[1,1,1]);assert.deepEqual(at(5),[1,1,0,0,1]);assert.deepEqual(at(7),[1,1,0,0,0,1,1]);
  let ws=0;
  for(let i=0;i<150;i++){const M=W.make({seed:"hf"+i,year:2027,level:"MLB",club:"SEA",names:c=>({id:c,full:c,name:c})});W.catchUp(M,162);const P=W.bracket(M);
    while(!P.done){W.simRound(P,M);if(!W.advance(P,M))break;
      for(const s of P.series){const a=W.byId(M,s.a),b=W.byId(M,s.b);if(s.round===2)assert.ok(P.seeds[s.lg].indexOf(s.a)<P.seeds[s.lg].indexOf(s.b));if(s.round===3){ws++;assert.ok(W.pct(a)>=W.pct(b));}}}}
  assert.ok(ws>=150);
});
ok("the practice ladder names nobody real",()=>{
  const s=src("app.js"),b=s.slice(s.indexOf("const PRO = ["),s.indexOf("const PRO_WHY"));assert.equal((b.match(/\[\d+, "/g)||[]).length,50);
  assert.ok(!/Ohtani|Judge|Soto"|Trout|Betts|Harper|Arraez|Altuve/.test(b));assert.ok(!/MLB comparison|50 big-leaguers/.test(s+fs.readFileSync(J+"../index.html","utf8")));
});
ok("a simulated sacrifice fly is not an at-bat, like a played one",()=>{
  let flies=0;for(let i=0;i<5;i++){let last=null;mk("sf"+i,x=>{if(x.last!==last){last=x.last;for(const p of(last&&last.pas)||[])if(p.sim&&/^Sacrifice fly/.test(p.label)){flies++;assert.equal(p.line.ab,0);assert.equal(p.line.pa,1);}}return false},{retireAt:30});}
  assert.ok(flies>0);
});
ok("a big number gets one scene and one scrapbook page",()=>{
  let any=0;for(let i=0;i<5;i++){const ids=new Set(),c=mk("ms"+i,x=>{for(const s of x.scenes||[])ids.add(s.key||s.id);return false},{retireAt:38});
    assert.ok(![...ids].some(k=>/^salute/.test(k)));const t=c.book.map(m=>m.id);for(const [a,b] of [["m500h","h500radio"],["m1000h","h1000radio"],["m100hr","hr100radio"],["m200hr","hr200radio"]]){if(t.includes(a))any++;assert.ok(!(t.includes(a)&&t.includes(b)));}}
  assert.ok(any>0);
});
ok("the booth knows a called third strike from a swing",()=>{
  const said=(kind,mine)=>new Set(Array.from({length:60},(_,i)=>B.call({runners:[0,0,0],inning:"T1",bi:i,pa:i},{kind},{mine,who:"Al Vale",arm:"Bo Ash",us:"A",them:"B",before:[0,0],after:[0,0],key:"k"+i},[])));
  for(const m of [true,false]) for(const t of said("KL",m)) assert.ok(!/swinging|chases/.test(t),t);
  assert.ok([...said("K",true)].some(t=>/swinging/.test(t)));
});
ok("one farewell announcement, and the rocking chair can follow it",()=>{
  const ev=id=>E.EVENTS.find(e=>e.id===id),c=mk("bye",x=>x.level==="MLB");c.age=38;c.flags.farewell=0;
  for(const id of ["knees","vetFarewell","lastYear"])assert.ok(ev(id).when(c,{}),id);c.flags.farewell=c.year;
  for(const id of ["knees","vetFarewell","lastYear"])assert.ok(!ev(id).when(c,{}),id);assert.ok(ev("gift").when(c,{}));
  assert.ok(!/rocking chair/.test(ev("vetFarewell").make(c).text));assert.ok(!ev("derby").when(c,{}));
});
ok("minor league clubs carry today's names on the keys saves already use",()=>{
  const q=(c,l)=>C.affiliate(c,l);
  for(const [c,l,name,id,tag] of [["BAL","A+","Frederick Keys","ABD","FRK"],["LAD","A","Ontario Tower Buzzers","RCQ","ONT"],["LAA","A","Rancho Cucamonga Quakes","IE","RCQ"],["SEA","A","Inland Empire 66ers","MOD","IE"],["TEX","A+","Hub City Spartanburgers","HKY","HUB"],["TEX","A","Hickory Crawdads","DE","HKY"]]){const a=q(c,l);assert.equal(a.full,name);assert.equal(a.id,id);assert.equal(a.tag,tag);assert.equal(C.tagOf(id),tag);}
  for(const l of ["AAA","AA","A+","A"]){const all=C.CLUBS.map(c=>q(c,l)),tags=all.map(a=>a.tag||a.id);assert.equal(new Set(tags).size,30,l+" tags");}
});
ok("a save from before the renames opens with one name for each club",()=>{
  const c=C.newCareer({name:"Casey Rivers",seed:"ren",pos:"CF",town:"Dover"},1.79e12);C.autopilot(c,x=>x.level==="A"&&x.league&&x.season.played>2,{max:20000});
  const old=JSON.parse(JSON.stringify(c)),t=old.league.teams[1];const now=t.name;t.name="Old Name";const m=C.migrate(old);assert.equal(m.league.teams[1].name,now);assert.equal(m.season.played,c.season.played);assert.deepEqual(m.career,c.career);
});
ok("three winters of arbitration, then free agency after six seasons",()=>{
  const kind=svc=>{const c=mk("fa",x=>x.level==="MLB"&&x.seasons.length>2);c.svc=svc;c.contract=null;c.offers=null;c.extOffered=1;return L.winter(c,()=>.5)||"min"};
  assert.deepEqual([1,2,3,4,5,6,7].map(kind),["min","min","arb","arb","arb","fa","fa"]);
});
ok("wording: ages, commas, and nothing about betting",()=>{
  assert.equal(C.tidy("1324 hits and 212 homers"),"1,324 hits and 212 homers");assert.equal(C.tidy("In 2031 the club won"),"In 2031 the club won");
  assert.ok(!/took the over/.test(src("career-fans.js")));assert.ok(!/, 33, is taking/.test(src("career-events.js")));assert.equal((src("career-life.js")+src("career-voices.js")).match(/"Marv /g).length,2);
});
ok("the player is never called sir or señor",()=>{
  const a=src("career-aims.js")+src("career-tales.js")+src("career-story.js");assert.ok(!/call(ed)? you (sir|" \+ say\("sir"\))|Señor \$\{/.test(a));
});
{ // the real loader, in a pretend page where every download fails once
  const asked=[];let down=true;const el=()=>({addEventListener(){},querySelector:()=>({textContent:""}),setAttribute(){},removeAttribute(){},dataset:{screen:"play"}}),els={};
  const box={location:{hash:"",search:"",pathname:"/"},localStorage:{getItem:()=>null},addEventListener(){},setTimeout,MutationObserver:class{observe(){}disconnect(){}},
    document:{currentScript:{src:"x/career-load.js?v=abc"},readyState:"complete",getElementById:(i)=>els[i]||=el(),createElement:(k)=>({k,remove(){}}),head:{appendChild(n){if(n.k!=="script")return;asked.push(n.src);setImmediate(()=>down?n.onerror():n.onload());}}}};
  box.self=box;require("vm").runInNewContext(src("career-load.js"),box);
  (async()=>{await assert.rejects(box.DingersCareerLoad());down=false;await box.DingersCareerLoad();
    assert.ok(asked[0].endsWith("?v=abc"));assert.notEqual(asked[1],asked[0]);assert.ok(asked[1].startsWith(asked[0]));assert.equal(asked.length,26);console.log("the second try really asked again");
  })().catch(e=>{console.error(e);process.exit(1);});
}
console.log(n+" checks passed");
