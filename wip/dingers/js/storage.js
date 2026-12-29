// Single owner for on-device saves and bounded history.
(function(root){
  "use strict";
  const LS = "dingers.v2";
  let store, last = null; // last: the save exactly as this tab last read or wrote it
  try { last = localStorage.getItem(LS); store = JSON.parse(last) || null; } catch (e) { store = null; }
  // a save that can't be read is put aside, not lost: the next save would write over it
  if (last && (!store || typeof store !== "object" || Array.isArray(store))) { store = null; try { localStorage.setItem(LS + ".unread", last); } catch (e) { /* no room */ } }
  if (!store) { let old = {}; try { old = JSON.parse(localStorage.getItem("dingers.v1")) || {}; } catch (e) { /* none */ }
    store = { team: old.team || null, jname: old.jname || "", jnum: old.jnum == null ? 27 : old.jnum, sound: old.sound !== false, gear: old.gear || {}, bestStreak: 0, tutorialDone: !!old.tutorialDone }; }
  store = Object.assign({ v: 2, days: {}, gear: {}, bestStreak: 0, team: null, jname: "", jnum: 27, sound: true, power: true, sit: "", lag: 0 }, store);
  // Preserve earlier day records. Ignore malformed optional history or
  // interrupted rounds rather than preventing startup for the whole profile.
  const object=v=>v && typeof v==="object" && !Array.isArray(v);
  for(const key of ["days","gear","held","heldGone","derbyParks"]) if(!object(store[key]))store[key]={};
  for(const key of ["rounds","ranks"])store[key]=Array.isArray(store[key])?store[key].filter(object):[];
  for(const key of ["derby","derbyDay"]) if(store[key]!=null && !object(store[key]))delete store[key];
  // the scorebook's two books (scorebook.js): made safe to read, never thrown away for one bad field
  const BOOK = root.DingersScorebook;
  if(BOOK){ if(store.book!=null)store.book=BOOK.openBook(store.book); if(store.dbook!=null)store.dbook=BOOK.openDerby(store.dbook); }
  store.tips=Array.isArray(store.tips) ? store.tips.filter(x=>typeof x==="string").slice(0,40) : [];
  // one damaged setting must not stop the game from opening
  if(store.team!=null && typeof store.team!=="string")store.team=null;
  if(typeof store.jname!=="string")store.jname="";
  if(store.jnum!=="" && !(Number(store.jnum)>=0 && Number(store.jnum)<=99 && typeof store.jnum!=="object"))store.jnum=27;
  if(!(Number.isFinite(store.bestStreak) && store.bestStreak>=0))store.bestStreak=0;
  if(!Number.isFinite(store.lag))store.lag=0;
  for(const [key,day] of Object.entries(store.days)){
    if(!object(day) || !Array.isArray(day.log) || !day.log.every(e=>e?.ab && e.res && e.inp))delete store.days[key];
  }
  for(const [key,h] of Object.entries(store.held)){
    if(!object(h?.gs) || typeof h.key!=="string" || !Array.isArray(h.gs.runners))delete store.held[key];
    else if(!Array.isArray(h.drives))h.drives=[];
  }
  // Two tabs open at once: before writing, take in anything another tab has saved since, so neither one's games are lost.
  // Finished days, records and streaks are kept from both; settings are whichever was changed last.
  const better=(a,b,k)=>!object(a) ? b : !object(b) || (a[k]||0)>=(b[k]||0) ? a : b;
  // A high score and the longest ball can belong to different rounds.
  function combineRecords(a,b) {
    const points=better(a,b,"best"), distance=better(a,b,"far");
    if(!object(points)||!object(distance)||points===distance) return points;
    return {...points,far:distance.far,...(distance.marker||points.marker ? {marker:distance.marker} : {})};
  }
  function absorb(other) {
    if(!object(other))return;
    if(object(other.days)) for(const [key,day] of Object.entries(other.days)){
      if(!object(day) || !Array.isArray(day.log) || !day.log.every(e=>e?.ab && e.res && e.inp))continue;
      if(!store.days[key] || (day.done && !store.days[key].done))store.days[key]=day;
    }
    if(Number.isFinite(other.bestStreak))store.bestStreak=Math.max(store.bestStreak||0,other.bestStreak);
    if(object(other.derbyParks)) for(const [id,b] of Object.entries(other.derbyParks))store.derbyParks[id]=combineRecords(store.derbyParks[id],b);
    if(object(other.derby))store.derby=combineRecords(store.derby,other.derby);
    if(object(other.derbyDay) && (!store.derbyDay || other.derbyDay.key>=store.derbyDay.key))
      store.derbyDay=store.derbyDay && store.derbyDay.key===other.derbyDay.key ? better(store.derbyDay,other.derbyDay,"best") : other.derbyDay;
    // each finished game adds one to the record, so the copy with more games is the later one
    if(object(other.inn)){
      const mine=object(store.inn) ? store.inn : {}, n=r=>(r.w||0)+(r.l||0), late=n(other.inn)>n(mine) ? other.inn : mine;
      const highs=Object.assign({},mine.highs);
      for(const [id,v] of Object.entries(other.inn.highs||{}))highs[id]=Math.max(highs[id]||0,v);
      store.inn=Object.assign({},late,{highs});
    }
    if(BOOK){
      if(object(other.book))store.book=BOOK.mergeBook(store.book,other.book);
      if(object(other.dbook))store.dbook=BOOK.mergeDerby(store.dbook,other.dbook);
    }
    if(Array.isArray(other.tips))store.tips=[...new Set([...(store.tips||[]),...other.tips.filter(x=>typeof x==="string")])].slice(0,40);
    // A half-finished game: the later copy wins. A finished or replaced one leaves a note of when it ended, so an older copy in
    // another tab can't bring it back (and count it twice).
    if(object(other.heldGone)) for(const [m,g] of Object.entries(other.heldGone))
      if(object(g) && (g.at||0)>(store.heldGone[m]?.at||0))store.heldGone[m]=g;
    if(object(other.held)) for(const [m,h] of Object.entries(other.held)){
      if(!object(h?.gs) || typeof h.key!=="string" || !Array.isArray(h.gs.runners))continue;
      if(!store.held[m] || (h.at||0)>(store.held[m].at||0))store.held[m]=h;
    }
    for(const [m,g] of Object.entries(store.heldGone))
      if(store.held[m] && store.held[m].key===g?.key && (store.held[m].at||0)<=(g.at||0))delete store.held[m];
    if(Array.isArray(other.ranks)){
      const byDate={};
      for(const e of [...other.ranks,...store.ranks])if(object(e))byDate[e.date]=better(e,byDate[e.date],"best");
      store.ranks=Object.values(byDate).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,30);
    }
    if(Array.isArray(other.rounds)){
      const seen=new Set(store.rounds.map(e=>JSON.stringify(e)));
      store.rounds=[...store.rounds,...other.rounds.filter(e=>object(e) && !seen.has(JSON.stringify(e)))]
        .sort((a,b)=>(b.played||0)-(a.played||0)||String(b.date).localeCompare(String(a.date))).slice(0,50);
    }
  }
  function sync() { // true if another tab had saved something
    let now=null; try { now=localStorage.getItem(LS); } catch(e) { return false; }
    if(!now || now===last)return false;
    last=now;
    try { absorb(JSON.parse(now)); } catch(e) { return false; }
    return true;
  }
  function save() {
    sync();
    try { const text=JSON.stringify(store); localStorage.setItem(LS, text); last=text; document.getElementById("saveWarning").hidden = true; }
    catch (e) { document.getElementById("saveWarning").hidden = false; }
  }
  function recordRound(date,park,gs,mode) {
    const entry={date,park,score:gs.score,hr:gs.hr,far:gs.far,mode,swings:gs.hr+gs.outs,streak:gs.bestRun,played:Date.now()};
    store.rounds=[entry,...(store.rounds||[])].slice(0,50);
  }
  function recordRank(date,record){
    if(!record.rank)return;
    store.ranks=[{date,rank:record.rank,best:record.best},...(store.ranks||[]).filter(x=>x.date!==date)].slice(0,30);
    save();
  }
  root.DingersStorage={store,save,sync,recordRound,recordRank};
})(self);
