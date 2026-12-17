// Single owner for on-device saves and bounded history.
(function(root){
  "use strict";
  const LS = "dingers.v2";
  let store;
  try { store = JSON.parse(localStorage.getItem(LS)) || null; } catch (e) { store = null; }
  if (!store) { let old = {}; try { old = JSON.parse(localStorage.getItem("dingers.v1")) || {}; } catch (e) { /* none */ }
    store = { team: old.team || null, jname: old.jname || "", jnum: old.jnum == null ? 27 : old.jnum, sound: old.sound !== false, gear: old.gear || {}, bestStreak: 0, tutorialDone: !!old.tutorialDone }; }
  store = Object.assign({ v: 2, days: {}, gear: {}, bestStreak: 0, team: null, jname: "", jnum: 27, sound: true, power: true, sit: "", lag: 0 }, store);
  // Preserve earlier day records. Ignore malformed optional history or
  // interrupted rounds rather than preventing startup for the whole profile.
  const object=v=>v && typeof v==="object" && !Array.isArray(v);
  for(const key of ["days","gear","held","derbyParks"]) if(!object(store[key]))store[key]={};
  for(const key of ["rounds","ranks"])store[key]=Array.isArray(store[key])?store[key].filter(object):[];
  for(const [key,day] of Object.entries(store.days)){
    if(!object(day) || !Array.isArray(day.log) || !day.log.every(e=>e?.ab && e.res && e.inp))delete store.days[key];
  }
  for(const [key,h] of Object.entries(store.held)){
    if(!object(h?.gs) || typeof h.key!=="string" || !Array.isArray(h.gs.runners))delete store.held[key];
    else if(!Array.isArray(h.drives))h.drives=[];
  }
  function save() {
    try { localStorage.setItem(LS, JSON.stringify(store)); document.getElementById("saveWarning").hidden = true; }
    catch (e) { document.getElementById("saveWarning").hidden = false; }
  }
  function recordRound(date,park,gs) {
    const entry={date,park,score:gs.score,hr:gs.hr,far:gs.far};
    store.rounds=[entry,...(store.rounds||[])].slice(0,50);
  }
  function recordRank(date,record){
    if(!record.rank)return;
    store.ranks=[{date,rank:record.rank,best:record.best},...(store.ranks||[]).filter(x=>x.date!==date)].slice(0,30);
    save();
  }
  root.DingersStorage={store,save,recordRound,recordRank};
})(self);
