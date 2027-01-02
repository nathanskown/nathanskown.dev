/* Dingers: Career mode screens. The rules are in career.js (and its helpers); the hub's tabs are in career-panes.js.
   Each at-bat you play runs on the normal at-bat screen (app.js's DingersApp.careerAB) and comes back here when it's
   over. Saved on this device only, under Career's own keys, never the daily challenge's:
     dingers.career.v1    the career (the save carries its own version; older saves are upgraded, with a backup first)
     dingers.career.bak   the save as it was before the last big change (an upgrade, a restore, a new career)
     dingers.career.hall  short summaries of finished careers on this device
     dingers.career.prefs cutscene preference
     dingers.career.dev   the sandbox copy the preview tools use (?careerdev on this computer only) */
(function () {
  "use strict";
  const C = self.DingersCareer, L = self.DingersCareerLife, W = self.DingersCareerWorld, A = self.DingersApp, S = self.DingersSim, ST = self.DingersCareerStory, P = self.DingersCareerPanes;
  const TM = A.teams, esc = A.esc;
  const ACTIVE = "dingers.career.active", LSH = "dingers.career.hall", LSP = "dingers.career.prefs", LSD = "dingers.career.dev";
  const $ = (id) => document.getElementById(id);
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  // Slot one keeps the original storage keys. Only the Hall and preferences are shared.
  const slots = ["1","2","3"];
  const slotKey = (id, key="v1") => "dingers.career." + key + (id === "1" ? "" : "." + id);
  let active = get(ACTIVE);
  if (!slots.includes(active)) active = "1";
  let LS = slotKey(active), LSB = slotKey(active,"bak"), observed = get(LS);
  const put = (k, v) => { try { localStorage.setItem(k, v); if (get(k) !== v) return false; if (k === LS) observed = v; return true; } catch (e) { return false; } };
  const json = (k, d) => { try { return JSON.parse(get(k)) || d; } catch (e) { return d; } };
  const DEV = /[?&]careerdev\b/.test(location.search) && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  let KEY = LS, sandbox = false, loadNote = "";

  // load: an older save is backed up before it's upgraded; a save that can't be read is kept, never thrown away
  function decode(raw, report) {
    try {
      const c = JSON.parse(raw);
      if (!C.READS.includes(c.v) || !c.season?.stats || !Array.isArray(c.season.games) ||
          !C.LV[c.level] || typeof c.p?.name !== "string" || !c.r ||
          (c.game && (!Array.isArray(c.game.pas) || !c.game.arms?.length)) ||
          (c.live && (!c.game || !c.live.sc || !c.live.gs || !Array.isArray(c.live.log)))) return null;
      return C.migrate(c, report);
    } catch { return null; }
  }
  // The creation pair is stable across imports, promotions and name edits.
  const careerId = c => JSON.stringify([c.seed,c.created]);
  function rememberPlayer(c) {
    const id=careerId(c);
    if(get(LS+".player")!==id) put(LS+".player",id);
  }
  function load() {
    const raw = get(LS); observed = raw; loadNote = "";
    if (!raw) return null;
    let repaired = false;
    const up = decode(raw, () => { repaired = true; });
    if (!up) {
      // Never replace a good backup with an unreadable primary save.
      loadNote = "This career couldn't be opened. The original is still on this device.";
      return null;
    }
    if (repaired) {
      // A separate original per slot keeps restart backups and checkpoints intact.
      if (get(LS) !== raw || !put(LS+".beforeRepair", raw) || get(LS) !== raw || !put(LS, JSON.stringify(up))) {
        loadNote = "Couldn’t safely save the repaired career. Your original is unchanged. Free up space and reopen Career.";
        return null;
      }
    } else if (JSON.parse(raw).v < C.VERSION) {
      if (!put(LSB,raw)) {
        loadNote = "There isn’t enough space to back up this career. Your original save is unchanged.";
        return null;
      }
      put(LS,JSON.stringify(up));
    }
    rememberPlayer(up);
    return up;
  }
  let car = load();
  // A background tab must never save stale pitch state over a newer career.
  window.addEventListener("storage", e => {
    if (!sandbox && e.key === LS && e.newValue !== get(KEY)) return;
    if (!sandbox && e.key === LS && !unsaved) {
      car = load();
      if (!$("career").hidden || A.inCareerPlay) {
        location.reload();
      } else homeBtn();
    }
  });
  const prefs = json(LSP, { scenes: "full" });
  let unsaved = false, retryTimer;
  function warnSave(failed, retry = false) {
    unsaved = failed;
    $("crSaveWarn").hidden = !failed;
    clearTimeout(retryTimer);
    if (failed && retry) retryTimer = setTimeout(() => save(false), 4500);
    paintSaved();
  }
  window.addEventListener("beforeunload", e => {
    if (unsaved) { e.preventDefault(); e.returnValue = true; }
  });
  $("crRetry").onclick = () => save(false);
  $("crEmergency").onclick = () => downloadSave();
  function save(retry = true) {
    if (!car) return;
    const timestamp = Date.now();
    const previous = get(KEY);
    if (!sandbox && previous !== observed) { warnSave(true); return; }
    const checkpoint = !sandbox && previous && car.n && car.n % 5 === 0 && json(KEY, {})?.n !== car.n;
    const ok = put(KEY, JSON.stringify({...car, savedAt:timestamp}));
    if (ok) car.savedAt = timestamp;
    if (ok && checkpoint) {
      const slot = LS + ".checkpoint" + (Math.floor(car.n / 5) % 3);
      put(slot, previous);
    }
    warnSave(!ok, retry); homeBtn();
    if (ok && !sandbox) { rememberPlayer(car); Sync.changed(); }
    return ok;
  }
  // the optional online backup (career-sync.js); its screens are further down
  const Sync = self.DingersCareerSync.make({
    key: () => (sandbox ? null : LS), get, put,
    del: (k) => { try { localStorage.removeItem(k); } catch (e) { /* nothing to remove */ } },
    ok: (raw) => !!decode(raw), busy: () => unsaved || !!A.inCareerPlay,
    took: () => { car = load(); view = null; result = null; dressedFor = ""; homeBtn(); if (!$("career").hidden) { dress(); render(); } },
    paint: () => { paintSaved(); if (Sync.clash() && !clashLater && !$("career").hidden && !scene) render(); },
  });
  // the home screen's Career button: "Continue" with your name and level once a career exists
  function homeBtn() {
    if (!$("careerBtn")) return;
    const c = sandbox ? load() : car;
    $("careerBtn").querySelector("span").textContent = c ? c.stage === "retired" ? "View career" : c.game ? "Resume game" : "Continue career" : loadNote ? "Recover career" : "Start a career";
    $("careerHero").textContent = c ? c.p.name : "From campus to the majors.";
    $("careerPitch").textContent = c ? `${c.year} · ${C.LV[c.level].name} · ${P.teamName(P.myTeam(c))}` : "Build your hitter. Three games to impress the scouts.";
    $("careerSlotNo").textContent = "Slot " + active + " / 3";
    // the card shows your own player (club colors, number, position), not the stock picture of number 27
    const card = $("careerBtn").closest(".dg-feature");
    if (card) {
      card.classList.add("ready");
      card.classList.toggle("has-career", !!c); let j = card.querySelector(".dg-feature-jersey");
      if (c) { if (!j) { j = document.createElement("div"); j.className = "dg-feature-jersey"; j.setAttribute("aria-hidden", "true"); card.appendChild(j); } const t = P.lookOf(P.myTeam(c)); j.style.cssText = `--a:${A.fillOf(t.a)};--b:${t.b}`; j.innerHTML = P.jersey(c.p.num, c.p.pos); }
      else if (j) j.remove();
    }
    if (c && c.stage !== "retired") {
      const goal = c.daily?.day === L.dayKey() && c.daily.list.find(x=>!x.done);
      $("careerPitch").textContent += goal ? ` · Today: ${goal.t} (${goal.p}/${goal.n})` : c.ready && c.level !== "MLB" ? ` · ${c.ready.pct}% ready for promotion` : "";
    }
  }
  // keep a career's short story when it ends or is replaced
  function toHall(c) { if (!c || !c.p) return; const H = json(LSH, []), s = C.summary(c); const i = H.findIndex((x) => x.id === s.id); if (i >= 0) H[i] = s; else H.push(s); if (H.length > 30) H.shift(); return put(LSH, JSON.stringify(H)); }
  const backup = () => { if (sandbox) return true; const raw = get(LS); return !!raw && put(LSB, raw); };
  function archive() {
    if (sandbox || (backup() && toHall(car))) return true;
    alert("Could not save a backup. Export your career before starting over.");
    return false;
  }
  function recoveries() {
    const player=get(LS+".player");
    return [LSB,...[0,1,2].map(i=>LS+".checkpoint"+i)]
      .map(key=>({key,c:decode(get(key))})).filter(x=>x.c)
      .sort((a,b)=>Number(careerId(b.c)===player)-Number(careerId(a.c)===player)||(b.c.savedAt||0)-(a.c.savedAt||0)||b.c.n-a.c.n);
  }
  // started over by mistake: the career that was in this slot, offered on the start page
  function lastCareer() {
    const x = recoveries().find((r) => r.key === LSB); if (!x) return "";
    const c = x.c, n = c.n || 0;
    return `<section class="cr-box"><h3 class="cr-h3">Your last career</h3><p class="cr-note">Started over by mistake? ${esc(c.p.name)} (${esc(c.year)}, ${n} featured game${n === 1 ? "" : "s"}) is still kept on this device.</p><button type="button" class="dg-btn" data-a="recover" data-v="${esc(x.key)}" data-version="${esc(JSON.stringify([c.seed,c.created,c.savedAt,c.n]))}">Bring back ${esc(c.p.name)}</button></section>`;
  }
  function recoveryOptions() {
    const player=get(LS+".player");
    return recoveries().map(({key,c})=>`<button type="button" class="dg-btn" data-a="recover" data-v="${esc(key)}" data-version="${esc(JSON.stringify([c.seed,c.created,c.savedAt,c.n]))}">
      Restore ${esc(c.p.name)} · ${esc(c.level)} · ${esc(c.year)} · ${esc(c.n)} games
      ${c.savedAt ? " · "+esc(new Date(c.savedAt).toLocaleString()) : ""}
      ${key===LSB?" · Backup":" · Checkpoint"}${player && careerId(c)!==player?" · Different career":""}</button>`).join("");
  }
  function downloadSave() {
    if (!car) return;
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([C.exportCode(car)], {type:"text/plain"}));
    link.href = url; link.download = "dingers-career-" + lastName(car.p.name).toLowerCase() + ".txt";
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }

  let result = null; // the last decision's outcome card (renderResult)
  let view = null, tab = "home", form = null, offers = null, draftStep = 0, scene = null, dressedFor = "", shareView = null, note = "";
  const ui = { sub: {}, buyAsk: null, shopMsg: "", prefs, hall: [], dev: DEV, sandbox: false, hasBackup: false };
  const body = () => $("crBody");

  /* ---------- the 3D player behind the clubhouse: your uniform and your look ---------- */
  const SKIN_HEX = ["#c79a7c", "#a87a5b", "#7f5638", "#573a25", "#dcb293", "#b88a6a"], HAIR_HEX = ["#3a2a1e", "#1a1512", "#7a4a26", "#4e3220", "#a8916e", "#5a3a22"];
  const lastName = (n) => String(n).trim().split(/\s+/).pop().slice(0, 12);
  function lookP(p) { const l = p.look; return { face: { profile:l.profile||"classic", gray:car?.p===p?Math.min(5,Math.max(0,Math.floor((car.age-30)/2))):0, height:p.height, build:p.build, stance:p.stance, skin: l.skin, hair: l.hair, whiskers: l.whiskers, eyeBlack: l.eyeBlack }, gear: { bat: l.bat, gloves: l.gloves, cleats: l.cleats, helmet: l.helmet, wear: car && (car.p === p || car.p.look === l || car.p.num === p.num) ? car.inv?.eq : null, num: p.num } }; }
  let portrait = "full", previewLook=null, turnStart=null;
  const outfit=()=>car?(view==="look"&&previewLook?previewLook:car.p):form;
  const locker=$("career");
  locker.addEventListener("pointerdown",e=>{
    if(e.target!==locker||!A.hasStage||!e.isPrimary||e.button!==0)return;
    if(view==="look"){
      turnStart={id:e.pointerId,x:e.clientX,y:e.clientY};
      locker.setPointerCapture(e.pointerId);
    }
  });
  locker.addEventListener("pointercancel",()=>{turnStart=null;});
  locker.addEventListener("pointerup",e=>{
    if(!turnStart||e.pointerId!==turnStart.id)return;
    const dx=e.clientX-turnStart.x,dy=e.clientY-turnStart.y;
    turnStart=null;
    if(view!=="look"||Math.abs(dx)<32||Math.abs(dx)<Math.abs(dy)*1.3)return;
    const cycle=["full","side","back","other"];
    const next=cycle[(Math.max(0,cycle.indexOf(portrait))+(dx>0?1:3))%4];
    body().querySelector('[data-angle="'+next+'"]')?.click();
  });
  function portraitShot() { A.shot("locker", { portrait }); }
  function dress(team) {
    if (!A.dress) return;
    const p = car ? outfit() : form && form.look ? form : null; if (!p) return A.dress(null);
    const t = team || (car ? P.lookOf(P.myTeam(car)) : TM.byId.DGR), LK = lookP(p);
    A.dress({ team: t, opp: TM.byId.DGR, name: car ? lastName(car.p.name) : lastName(form.name || ""), num: car ? car.p.num : form.num || 27, face: LK.face, gear: LK.gear });
    if ($("career").classList.contains("is-look")) portraitShot();
  }

  /* ---------- entry ---------- */
  // the scoreboard over the park: your level and the year (the home screen puts its own back when you leave)
  let boardKey = "";
  function boardUp() { if (!A.board) return; boardKey = car ? car.level + car.stage + car.year : ""; A.board(car ? { msg: car.stage === "post" ? "OCTOBER" : C.LV[car.level].short.toUpperCase(), no: String(car.year) } : { msg: "CAREER", no: "NEW" }); }
  function showSlots() {
    if (sandbox) return;
    if (!$("crSaveWarn").hidden) return alert("Save failed. Export your player before switching careers.");
    $("careerSlotList").innerHTML = slots.map(id => {
      const raw = get(slotKey(id)), c = decode(raw);
      const title = c ? esc(c.p.name) : raw ? "Check saved career" : "Start a new career";
      const detail = c ? [c.year, c.stage === "retired" ? "Retired" : C.LV[c.level].name,
        c.game ? "Game in progress" : c.n + " featured games", Sync.link(slotKey(id)) && "Backed up online"].filter(Boolean).map(esc).join(" · ") : raw ? "Open recovery options" : "Empty slot";
      return `<button type="button" class="dg-btn" data-slot="${id}" aria-current="${id === active}">
        <small>Slot ${id}${id === active ? " · Selected" : ""}</small>
        <strong>${title}</strong><span>${detail}</span></button>`;
    }).join("");
    $("careerSlots").showModal();
  }
  $("careerSlotsBtn").onclick = showSlots;
  $("careerSlotList").onclick = e => {
    const id = e.target.closest("[data-slot]")?.dataset.slot;
    if (!slots.includes(id) || sandbox || !pickSlot(id)) return;
    $("careerSlots").close();
    open();
    Sync.sync();
  };
  function pickSlot(id) {
    if (unsaved) return false;
    if (!put(ACTIVE,id)) { alert("This browser could not save the selection. Your current career is still open."); return false; }
    active = id;
    KEY = LS = slotKey(id);
    LSB = slotKey(id,"bak");
    car = load(); scene = result = null; playing = false; // nothing half-watched follows you into another career
    ui.feedLimit = 6;
    ui.statYear=ui.statLevel=ui.statSource="";
    previewLook=turnStart=null;
    form = offers = scene = shareView = null;
    photoWas = { key: "" };
    tab = "home"; note = dressedFor = ""; portrait = "full"; draftStep = 0;
    Object.assign(ui, {sub:{}, buyAsk:null, shopMsg:"", retireAsk:false});
    $("career").classList.remove("is-scene");
    result = invite = null; clashLater = false; Sync.reset();
    homeBtn();
    return true;
  }
  const guide = [
    ["Your first three games","Pick a college and play three showcase games. Scouts weigh your results, quality of contact and tools when the draft comes around.","Play the featured at-bats. Your swing timing is always yours."],
    ["Build a hitter","Pick a training focus after games. Contact helps simulated singles, Power helps extra-base hits and Eye helps walks.","After three featured games, visit Player → Skill tree. Spend one point per skill or save it for later."],
    ["Earn the call","Check Home for your promotion report. Performance matters most. Manager trust and scout reputation each contribute up to 15 points.","Complete team objectives and take the manager’s challenges seriously. A hit isn’t the only way to get on base."],
    ["Back your teammates","Defend a teammate in the feed to raise chemistry and leadership. Being liked can complete a clubhouse objective worth five promotion points.","After five MLB seasons, collect three spring votes to become captain. Each vote takes 72 Leadership, 83% chemistry and 67% manager trust."],
    ["Keep the memories","Visit Player → My cards for your latest stats and milestone jerseys. Send a friend the card and a link to start their own career.","Careers save by themselves in this browser. Tap Back up online on Home to keep one safe and open it on another device."]
  ];
  let step = 0;
  function showGuide(i=0) {
    step=i;
    const [title,detail,tip]=guide[i];
    $("guideHeading").textContent=title; $("guideDetail").textContent=detail; $("guideTip").textContent=tip;
    $("guideStep").textContent=`Career guide · ${i+1} / ${guide.length}`;
    $("guideBack").disabled=!i; $("guideNext").textContent=i===guide.length-1 ? "Done" : "Next";
    if (!$("careerGuide").open) $("careerGuide").showModal();
    $("careerGuide").scrollTop=0;
  }
  $("guideBack").onclick=()=>showGuide(step-1);
  $("guideNext").onclick=()=>step===guide.length-1 ? $("careerGuide").close() : showGuide(step+1);
  $("careerGuideBtn").onclick=()=>showGuide();
  function open() { view = null; if (!car?.game?.play || car.game.play.done) wanted = ""; A.setNo("Career"); A.show("career"); dress(); boardUp(); render(); if (Sync.status() === "waiting") Sync.sync(); }
  function render() {
    const b = body(); b.scrollTop = 0; $("career").classList.remove("is-look");
    if (scene) return renderScene();
    if (shareView) return renderShare();
    if (invite) return renderInvite();
    if (!car) return view === "create" ? renderCreate() : view === "look" ? renderLook() : view === "college" ? renderCollege() : renderIntro();
    if (boardKey !== car.level + car.stage + car.year) boardUp();
    // A reload can occur after the final pitch but before Continue.
    // Consume that saved plate appearance once, before presenting any more actions.
    if (car.game && car.live?.gs?.over && car.live.log?.length) {
      const { sc, gs, log } = car.live;
      C.recordPA(car, sc, gs, log);
      if (car.game.debut) C.finishDebut(car); else C.Y.maybe(car, car.game, sc);
      save();
    }
    if (Sync.clash() && !clashLater) return renderClash();
    if(car.summer?.active){
      if(car.summer.live?.gs.over){C.J.settle(car);save();}
      if(car.summer.active) return summer();
    }
    const nx = C.next(car);
    if (view === "look") return renderLook();
    if (view === "recap" && car.last) return renderRecap();
    if (result) return renderResult();
    if (nx.k === "scene") { car.scenes.shift(); save(); return playScene(nx.sc); }
    if (nx.k === "choice") return renderChoice(nx.ev);
    if (nx.k === "offers") { renderOffers(nx); return paint(nx.kind, nx.kind); }
    if (nx.k === "showcaseEnd") { C.endShowcase(car); save(); return render(); }
    if (nx.k === "draft") return renderDraft();
    if (nx.k === "callup") return renderCallup();
    if (nx.k === "retired") return renderRetired();
    if (nx.k === "winter") return renderWinter();
    if (nx.k === "postEnd") return renderPostEnd();
    if (nx.k === "seasonEnd") return renderSeasonEnd();
    if (nx.k === "game" && car.game.play && !car.game.play.done) return renderPlay(car.game);
    if (nx.k === "game" && view !== "hub") return renderGame();
    return renderHub();
  }
  function head(title, kicker) { return `${sandbox ? `<p class="cr-sandbox">Sandbox copy: nothing here is saved to your real career</p>` : ""}<header class="cr-head"><p class="cr-kick">${esc(kicker || "Career")}</p><h2 id="crH" tabindex="-1">${esc(title)}</h2></header>`; }

  /* ---------- a new career ---------- */
  function renderIntro() {
    const H = json(LSH, []), d = draft();
    body().innerHTML = `${head("From campus to the majors", "Career mode")}
      ${loadNote ? `<p class="cr-warn">${esc(loadNote)}</p>` : ""}
      ${loadNote ? recoveryOptions() : ""}
      <p class="cr-lead">Three college games to impress the scouts. Then climb to the majors, one at-bat at a time.</p>
      ${appNote()}
      <button type="button" class="dg-cta" data-a="create">${d && d.name ? `Keep building ${esc(d.name)}` : d ? "Finish your player" : "Create your player"}</button>
      ${P.fold("how", "How it works", "", `<ol class="cr-steps"><li><b>Showcase</b> Three college games decide your draft spot.</li><li><b>The minors</b> Earn each promotion, from rookie ball to Triple-A.</li><li><b>The big leagues</b> Seasons, October, awards and contracts.</li><li><b>The long run</b> Aging, retirement and the Hall.</li></ol><button type="button" class="dg-btn" data-a="guide">Career guide · Five quick tips</button>`)}
      <p class="cr-note">Free. Your career saves by itself in this browser. A private window erases it when you close it.</p>
      ${loadNote ? "" : lastCareer()}
      ${P.fold("bring", "Bring back a career", "", `<label class="cr-lbl" for="crLinkIn">Private link from your other device</label><input id="crLinkIn" class="cr-link" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste it here"><button type="button" class="dg-btn" data-a="openLink">Open this career</button><p class="cr-note" id="crOnMsg" role="status"></p>`)}
      ${H.length ? `<p class="cr-note">${H.length} earlier career${H.length > 1 ? "s" : ""} on this device: you'll find ${H.length > 1 ? "them" : "it"} in More, Hall.</p>` : ""}`;
  }
  const RH_ONLY = ["C", "2B", "SS", "3B"];
  function renderCreate() {
    const f = form || (form = draft() || newForm());
    const seg = (k, opts) => `<div class="dg-seg" role="group">${opts.map(([v, l]) => `<button type="button" data-f="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${l}</button>`).join("")}</div>`;
    body().innerHTML = `${head("Create your player", "Career")}
      <div class="cr-form">
        <div class="cr-row2"><label>Name <input id="crName" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(f.name)}" placeholder="First Last"></label>
        <label>Number <input id="crNum" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${esc(f.num)}" placeholder="27"></label></div>
        <label>Hometown <input id="crTown" maxlength="24" autocomplete="off" value="${esc(f.town)}" placeholder="Your town"></label>
        <p class="cr-lbl">Bats</p>${seg("bats", [["R", "Right"], ["L", "Left"], ["S", "Switch"]])}
        <p class="cr-lbl">Throws</p>${seg("throws", [["R", "Right"], ["L", "Left"]])}
        <p class="cr-lbl">Position</p><div class="cr-grid4" role="group">${C.POS.map((p) => { const no = f.throws === "L" && RH_ONLY.includes(p); return `<button type="button" class="dg-btn" data-f="pos" data-v="${p}" aria-pressed="${f.pos === p}" aria-label="${C.POS_NAME[p]}${no ? " (right-handed throwers only)" : ""}"${no ? " disabled" : ""}>${p}</button>`; }).join("")}</div>
        ${f.throws === "L" ? `<p class="cr-note">Lefties don't play catcher, second, short or third: the throws all go the wrong way.</p>` : ""}
        <p class="cr-lbl">Style</p><div class="cr-grid2" role="group">${Object.entries(C.STYLES).map(([k, s]) => `<button type="button" class="cr-opt" data-f="style" data-v="${k}" aria-pressed="${f.style === k}"><b>${s.name}</b><small>${s.note}</small></button>`).join("")}</div>
      </div>
      <p class="cr-err" id="crErr" role="alert"></p>
      <button type="button" class="dg-cta" data-a="toCollegeNow">Next: pick a college</button>
      <button type="button" class="dg-btn" data-a="toLook">Choose your look first</button>
      <p class="cr-note">You can change your look any time. Personality is set for the career: skip it and you're a ${esc(ST.PERSONALITY[f.personality].name.toLowerCase())}.</p>
      <button type="button" class="dg-btn" data-a="intro">Back</button>`;
  }
  function newForm() { return { name: "", num: "", bats: "R", throws: "R", pos: "SS", town: "", style: "balanced", nick: "", height: 73, build: "athletic", stance:"classic", personality: "grinder", song: ST.SONGS[0], celebrate: ST.CELEBRATIONS[0], look: { skin: 0, hair: 0, whiskers: null, eyeBlack: true, bat: "ash", gloves: "team", cleats: "black", helmet: "gloss" } }; }
  // a half-made player is kept, so leaving before you pick a college loses nothing
  const draftKey = () => slotKey(active, "draft");
  function keepDraft() { if (form && !car && !sandbox) put(draftKey(), JSON.stringify(form)); }
  function draft() {
    const d = json(draftKey(), null), n = newForm(); if (!d || typeof d !== "object" || typeof d.name !== "string") return null;
    const f = Object.assign(n, d, { look: Object.assign(n.look, d.look) });
    return C.STYLES[f.style] && ST.PERSONALITY[f.personality] && C.POS.includes(f.pos) && Number.isFinite(f.height) ? f : null;
  }
  // gear you can wear: the basics, plus anything you've bought or a sponsor sent
  const GEAR_NAME = { gold: "Gold", chrome: "Chrome", volt: "Volt", maple: "Black maple", cherry: "Cherry" };
  function gearOpts(k) { const base = ST.GEAR[k].slice(), own = car ? L.owned(car, k) : []; for (const v of own) if (!base.some(([x]) => x === v)) base.push([v, GEAR_NAME[v] || v.charAt(0).toUpperCase() + v.slice(1)]); return base; }
  // look and personality: for a new player (form) or your player (from Player)
  function renderLook() {
    const f = outfit(), LK = f.look, edit = !!car;
    const seg = (k, opts, o) => `<div class="dg-seg" role="group"${o && o.lbl ? ` aria-label="${o.lbl}"` : ""}>${opts.map(([v, l]) => `<button type="button" data-lk="${k}" data-v="${v}" aria-pressed="${String((k.startsWith("look.") ? (LK[k.slice(5)] ?? (k==="look.profile"?"classic":"")) : f[k])) === String(v)}">${esc(l)}</button>`).join("")}</div>`;
    const sw = (k, hex, names) => `<div class="cr-sws" role="group">${hex.map((c, i) => `<button type="button" class="cr-swb" data-lk="look.${k}" data-v="${i}" aria-pressed="${LK[k] === i}" aria-label="${names ? names[i] : `Tone ${i + 1}`}" style="--c:${c}"></button>`).join("")}</div>`;
    $("career").classList.add("is-look");
    if (A.hasStage) portraitShot();
    body().innerHTML = `${head("Look and personality", edit ? "Your player" : "Career")}
      ${A.hasStage ? `<div class="dg-seg cr-angles" role="group" aria-label="Preview angle">${[["full","Front"],["side","Left"],["back","Back"],["other","Right"],["face","Face"]].map(([id,label]) => `<button type="button" data-angle="${id}" aria-pressed="${portrait === id}">${label}</button>`).join("")}</div>` : ""}
      <div class="cr-form">
        <p class="cr-lbl">Personality</p><div class="cr-grid2" role="group">${Object.entries(ST.PERSONALITY).map(([k, x]) => `<button type="button" class="cr-opt" data-lk="personality" data-v="${k}" aria-pressed="${f.personality === k}"${edit ? " disabled" : ""}><b>${x.name}</b><small>${x.note}</small></button>`).join("")}</div>
        ${edit ? `<p class="cr-note">Personality is set for the career.</p>` : ""}
        <label>Nickname (optional) <input id="crNick" maxlength="18" autocomplete="off" spellcheck="false" value="${esc(f.nick || "")}" placeholder="Leave blank to earn one"></label>
        <p class="cr-lbl cr-inl">Height: <b id="crHt">${P.feet(f.height)}</b></p>
        <div class="cr-row2 cr-ht"><button type="button" class="dg-btn" data-lk="height" data-v="-1" aria-label="Shorter">−</button><button type="button" class="dg-btn" data-lk="height" data-v="1" aria-label="Taller">+</button></div>
        <p class="cr-lbl">Build</p>${seg("build", Object.entries(ST.BUILDS))}
        <p class="cr-lbl">Batting stance</p>${seg("stance", [["classic","Classic"],["tall","Tall"],["low","Crouched"]], {lbl:"Batting stance"})}
        ${edit ? "" : `<p class="cr-note">Lean: a step quicker. Stocky: a bit more pop, a step slower.</p>`}
        <p class="cr-lbl">Skin tone</p>${sw("skin", SKIN_HEX)}
        <p class="cr-lbl">Hair</p>${sw("hair", HAIR_HEX, ST.HAIR_NAMES)}
        <p class="cr-lbl">Face shape</p>${seg("look.profile",[["classic","Oval"],["broad","Square"],["long","Long"],["high","High cheeks"]],{lbl:"Face shape"})}
        <p class="cr-lbl">Facial hair</p>${seg("look.whiskers", ST.WHISKERS.map(([v, n]) => [v || "", n]))}
        ${seg("look.eyeBlack", [["true", "Eye black"], ["false", "No eye black"]])}
        ${P.fold("gear", "Gear and music", "", `<p class="cr-lbl">Bat</p>${seg("look.bat", gearOpts("bat"))}
        <p class="cr-lbl">Batting gloves</p>${seg("look.gloves", gearOpts("gloves"))}
        <p class="cr-lbl">Cleats</p>${seg("look.cleats", gearOpts("cleats"))}
        <p class="cr-lbl">Helmet</p>${seg("look.helmet", gearOpts("helmet"))}
        <label class="cr-lbl" for="crSong">First song in the walk-up rotation</label><select id="crSong" class="cr-sel">${(f.song && !ST.SONGS.includes(f.song) ? [f.song, ...ST.SONGS] : ST.SONGS).map((x) => `<option${f.song === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>
        <button type="button" class="dg-btn" data-a="hearSong" id="crHear">Play this song</button>
        <label class="cr-lbl" for="crCele">Home run celebration</label><select id="crCele" class="cr-sel">${ST.CELEBRATIONS.map((x) => `<option${f.celebrate === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`)}
      </div>
      <p class="cr-note">${A.hasStage?"Swipe across your player to turn. ":""}Looks are just for looks: only personality and build touch your ratings, and only a little.${edit ? " Gear from the shop shows up here once it's yours." : ""}</p>
      ${edit ? `<button type="button" class="dg-cta" data-a="lookDone">Save look</button><button type="button" class="dg-btn" data-a="lookCancel">Cancel</button>` : `<button type="button" class="dg-cta" data-a="toCollege">Next: pick a college</button><button type="button" class="dg-btn" data-a="create">Back</button>`}`;
  }
  let hearT = 0;
  function readLook() { const f = outfit(); if (!$("crNick")) return; f.nick = $("crNick").value.replace(/[<>"]/g, "").trim().slice(0, 18); f.song = $("crSong").value; f.celebrate = $("crCele").value; }
  function readForm() { if (!$("crName")) return; form.name = $("crName").value.replace(/[^\p{L}\p{M}' .-]/gu, "").trim(); form.num = $("crNum").value.replace(/\D/g, "").slice(0, 2); form.town = $("crTown").value.replace(/[<>]/g, "").trim(); }
  function renderCollege() {
    if (!offers) { const r = S.rng("dingers-career-offers|" + Date.now()), by = (p) => { const a = C.COLLEGES.filter((c) => c.prestige === p); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, two = by(2); offers = [by(3)[0], two[0], two[1], by(1)[0]].filter((c, i, all) => c && all.indexOf(c) === i); } // shuffled once per tier, so no school is offered twice
    const lines = ART ? ART.campuses(offers) : [];
    body().innerHTML = `${head("Pick a college", "Scholarship offers")}
      <p class="cr-lead">Four programs want you. Bigger programs mean more scouts, and tougher pitching.</p>
      <div class="cr-list">${offers.map((c) => `<button type="button" class="cr-offer" data-a="college" data-v="${c.id}" style="--a:${A.fillOf(c.a)};--b:${c.b}">${ART ? ART.pennant(c) : `<span class="cr-sw" aria-hidden="true"></span>`}<span><b>${esc(c.name)} ${esc(c.nick)}</b><small>${"★".repeat(c.prestige)}<span class="dg-sr">${c.prestige} star${c.prestige > 1 ? "s" : ""}</span> · ${esc(C.PRESTIGE[c.prestige])}</small>${ART ? `<small class="cr-campus">${esc(lines[offers.indexOf(c)])}</small>` : ""}</span></button>`).join("")}</div>
      <button type="button" class="dg-btn" data-a="create">Back</button>`;
  }

  /* ---------- the hub: your season, five tabs ---------- */
  const TABS = [["home", "Home"], ["player", "Player"], ["stats", "Stats"], ["feed","Feed"], ["club", "Club"], ["more", "More"]];
  const chemWord = (c) => (c >= 2 ? "loved" : c >= 1 ? "liked" : c <= -2 ? "on thin ice" : c <= -1 ? "so-so" : "fine");
  const trustWord = (t) => (t >= 2 ? "big fan" : t >= 1 ? "likes you" : t <= -2 ? "frustrated" : t <= -1 ? "unsure" : "neutral");
  function chips() {
    const c = [`<li><small>Fans</small><b>${Math.round(car.fans)}</b></li>`, `<li><small>Clubhouse</small><b>${chemWord(car.chem)}</b></li>`, `<li><small>${car.level === "COL" ? "Coach" : "Manager"}</small><b>${trustWord(car.trust)}</b></li>`, `<li><small>Bank</small><b>${P.cash(car.cash)}</b></li>`];
    if (car.rank && car.level !== "MLB") c.push(`<li><small>Prospect</small><b>${car.rank <= 100 ? `No. ${car.rank}` : "unranked"}</b></li>`);
    return `<ul class="cr-chips">${c.join("")}</ul>`;
  }
  function clubhouseStrip() {
    const stats = car.season.byLevel[car.level] || C.blank();
    const line = C.slash(stats);
    const items = [["AVG",stats.ab ? P.pct(line.avg) : "—"],["OPS",stats.pa ? P.pct(line.ops) : "—"],
      ["HR",stats.hr],["RBI",stats.rbi]];
    return `<section class="ds-hq" aria-label="Player and current level statistics">
      <div class="ds-player"><span class="ds-number">#${esc(car.p.num)}</span>
      <div><strong>${esc(car.p.name)}</strong><small>${esc(car.p.pos)} · Age ${car.age} · ${L.devOverall(car)} OVR</small></div></div>
      <dl aria-label="${esc(C.LV[car.level].name)} this season">${items.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
    </section>`;
  }
  function careerBrief(){
    const status=L.standing(car), tree=L.skillTree(car);
    const phase=car.level!=="MLB"?C.LV[car.level].name:car.svc<1?"Rookie season":car.svc<3?"Finding your place":car.svc<6?"Established":car.svc<10?"Prime years":car.svc<14?"Veteran":"Legacy years";
    const bond=Object.entries(car.bonds||{}).filter(([,x])=>x?.points>0).sort((a,b)=>b[1].points-a[1].points)[0];
    const goal=tree.points>0?tree.points+" skill point"+(tree.points===1?"":"s")+" ready":tree.next?count(tree.next-car.n,"game")+" to next point":"Development";
    return `<section class="cr-brief"><h3 class="cr-h3">${esc(phase)}</h3>
      <button type="button" class="dg-btn" data-a="skills">${esc(goal)} →</button>
      <button type="button" class="dg-btn" data-a="guide">Career guide</button>
      <details><summary>Manager ${status.trust}% · Clubhouse ${status.chem}%</summary>
      <p>Trust helps your manager back you for a bigger role. Strong teammate relationships help when the clubhouse votes for captain.</p>
      ${bond?`<p>Closest bond · ${esc(bond[0])} · ${count(bond[1].points,"point")}</p>`:""}
      <button type="button" class="dg-btn" data-a="goto" data-v="tab:club">Meet the clubhouse</button></details></section>`;
  }
  function nextLabel() {
    const se = car.season, n = se.played + 1;
    if (car.stage === "post") {
      const s = W.mine(car.post, car.club);
      if (!s) return "October";
      const [us,them] = s.a===car.club ? [s.wa,s.wb] : [s.wb,s.wa];
      const edge=Math.floor(s.best/2);
      const stakes=them===edge ? (us===edge?"Winner takes all":"Win or go home") : us===edge?"Chance to clinch":"";
      return [W.roundName(car.post,s)+", game "+(us+them+1),us+"–"+them,stakes].filter(Boolean).join(" · ");
    }
    return car.level === "COL" ? `Showcase game ${n} of ${se.feat}` : `Featured game ${n} of ${se.feat}`;
  }
  function boxes(rows) {
    if (!rows?.length) return "";
    return `<details class="cr-box cr-journal"><summary>Game log · ${rows.length} game${rows.length === 1 ? "" : "s"}</summary>${rows.map(b=>{
      const l=b.line;
      const play = !l ? "Rest day" : l.hr ? `${l.hr} HR` : l.t ? "Triple" : l.d ? "Double" : l.rbi ? `${l.rbi} RBI` : l.h ? (l.h === 1 ? "1 hit" : `${l.h} hits`) : l.bb ? "Walked" : l.k ? `${l.k} K` : "Held hitless";
      return `<details><summary>${b.won?"W":"L"} ${esc(b.opp)} · ${play}</summary><p>${esc(b.year)} · ${esc(b.level)}${b.day?" · Game "+esc(b.day):""}${b.score?" · "+esc(b.score):""}${b.session?" · "+esc(b.session):""}${b.simulated?" · Simulated":""}</p>
      <p>${l ? esc(P.lineWord(l))+" · "+esc(l.k)+" K" : "Did not bat"}</p>${b.support?fold("Teammates · simulated",b.support.map(p=>para(p.name+" · "+p.h+"/"+p.ab+" · "+p.r+" R · "+p.rbi+" RBI · "+p.bb+" BB")).join("")):""}${b.voice?`<p class="cr-quote">${esc(b.voice)}</p>`:""}</details>`;
    }).join("")}</details>`;
  }
  function lineupCard() {
    const team=C.lineup(car), mgr=C.manager(car);
    return `<details class="cr-box cr-journal"><summary>Lineup · batting ${C.ord(team.findIndex(x=>x.you)+1)}</summary>
    <p>${esc(car.crew.mgr)} · ${mgr.style}</p><p class="cr-quote">“${mgr.line}”</p>
    <ol>${team.map(x=>`<li><b>${esc(x.name)} · ${esc(x.pos)}</b><br>${esc(x.trait)}</li>`).join("")}</ol></details>`;
  }
  function routeLog(){
    const r=car.route;
    if(!r)return "";
    const point=k=>{
      const [lat,lon]=C.J.cities[k];
      return [(lon+126)*5.2,(51-lat)*4.5];
    };
    let last=null,paths="",pins="";
    for(const x of r.list){
      const p=x.key&&Object.hasOwn(C.J.cities,x.key)?point(x.key):null;
      if(p&&last) paths+=`<path d="M${last}L${p}" stroke="#ffc778" stroke-width="1.5"/>`;
      if(p) pins+=`<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#81e3de"><title>${esc(x.name)}</title></circle>`;
      last=p;
    }
    return fold("Road book · "+r.miles.toLocaleString()+" mi",para("Approximate distance between consecutive recorded MLB cities. Last 16 stops below. Local treats and landmarks are fictional.")+
      (pins?`<svg viewBox="0 0 310 124" role="img" aria-label="Recent route, west to east" style="width:100%;background:#0a1931">${paths}${pins}</svg>`:"")+r.list.map(x=>para(x.name+" · "+x.stop)).join(""));
  }
  function parkBook() {
    const rows=Object.entries(car.visits || {}).sort((a,b)=>b[1].h-a[1].h || b[1].hr-a[1].hr);
    return rows.length ? `<details class="cr-box cr-journal"><summary>Park log · ${rows.length} venue${rows.length === 1 ? "" : "s"}</summary><p>Most featured hits · ${esc(rows[0][0])}</p>${rows.map(([name,b])=>`<p>${esc(name)} · ${esc(b.g)} G · ${esc(b.h)} H · ${esc(b.hr)} HR · ${esc(b.w)} W<br>${esc(b.note||"")}</p>${action("favorite",name,car.favorite===name?"★ Favorite":"Mark favorite")}`).join("")}</details>` : "";
  }
  const tracks={h:["hits",25],hr:["home runs",10],rbi:["RBI",25],sb:["steals",10]};
  function focusGoal(){
    const pin=car.focusGoal, stat=pin&&Object.hasOwn(tracks,pin.k)&&tracks[pin.k];
    if(!stat)return fold("Pin a career milestone",Object.entries(tracks).map(([k,[name,step]])=>
      `<button class="dg-btn" data-a="focusGoal" data-v="${k}">Aim for ${(car.career[k]||0)+step-(car.career[k]||0)%step} ${name}</button>`).join(""));
    const v=car.career[pin.k]||0, left=Math.max(0,pin.n-v);
    const start=Number.isSafeInteger(pin.start)&&pin.start>=0&&pin.start<pin.n ? pin.start : Math.max(0,pin.n-stat[1]);
    const span=pin.n-start, gained=Math.min(span,Math.max(0,v-start));
    const next=v+stat[1]-v%stat[1];
    return `<section class="cr-box cr-pinned"><h3 class="cr-h3">${pin.n} career ${stat[0]} · ${left?left+" to go":"Reached"}</h3>
      <progress aria-label="Career milestone" max="${span}" value="${gained}" aria-valuetext="${gained} of ${span} toward ${pin.n} ${stat[0]}"></progress>
      <p>${v} so far across all levels</p>
      ${left?"":`<button class="dg-btn" data-a="focusGoal" data-v="${pin.k}">Aim for ${next} ${stat[0]}</button>`}
      <button class="dg-btn" data-a="focusGoal">${left?"Unpin":"Choose another goal"}</button></section>`;
  }
  // what you're playing for: one long aim, picked if you want one, any time after your debut
  function aimBox(){
    const AI=self.DingersCareerAims; if(!AI||!car.debut)return "";
    const p=AI.progress(car,C), a=p&&AI.AIMS[p.k];
    const step=goalStep(p);
    const now=p?`<section class="cr-box cr-pinned cr-aimed"><h3 class="cr-h3">${esc(p.t)}${p.done?" · Done":""}</h3><p>${esc(p.done?a.yes:a.span?"MLB · Since you picked this goal":p.d+".")}</p>${step?`<div class="cr-step"><b>Next: ${esc(step[0])}</b><small>${esc(step[1])}</small></div>`:""}
      ${p.done||p.n<2?"":`<progress aria-label="${esc(p.t)}" max="${p.n}" value="${p.v}" aria-valuetext="${p.v} of ${p.n} ${esc(p.unit)}"></progress><p>${p.v.toLocaleString("en-US")} of ${p.n.toLocaleString("en-US")} ${esc(p.unit)}</p>`}</section>`:"";
    if(!AI.can(car))return now;
    const list=Object.keys(AI.AIMS).filter(k=>AI.open(car,k)&&!(p&&!p.done&&p.k===k));
    const options = short => list.filter(k=>!!AI.AIMS[k].span===short).map(k=>`<button type="button" class="dg-btn cr-aim" data-a="aim" data-v="${k}">${esc(AI.AIMS[k].t)}<small>${esc(AI.AIMS[k].d)}</small></button>`).join("");
    const group = (title,buttons) => buttons ? `<h3 class="cr-h3">${title}</h3>${buttons}` : "";
    const menu = '<p>Pick one goal. Finish it or wait until next season to switch. Your progress is kept either way.</p>'+group("Short goals",options(true))+group("Career milestones",options(false));
    return now+(list.length?P.fold("aim",p&&!p.done?"Play for something else":"What are you playing for?","Optional",menu):"");
  }
  function rematchNote(g){
    if(!g?.opp?.mlb || g.opp.id!==car.rival?.club)return "";
    const series=car.rivalSeries, last=series?.[g.post?"octoberLast":"regularLast"];
    if(!last || last.club!==g.opp.id)return "";
    const log=car.boxLog?.find(b=>b.gameId===last.id);
    return `<div class="cr-box"><b>${esc(car.rival.name)} · Last ${g.post?"postseason":"regular-season"} meeting</b>
      <p>${last.year} · ${esc(last.score)}${log && last.play?" · "+esc(last.play):""}</p>${log?boxes([log]):""}</div>`;
  }
  function leagueWatch(){
    const lg=self.DingersCareerLeague;
    if(!lg || car.level!=="MLB")return "";
    const moves=lg.comings(car.seed,car.year-1);
    const news=[...moves.out.slice(0,2).map(p=>p.name+" retired with "+p.tot.h.toLocaleString("en-US")+" hits"),
      ...moves.moved.slice(0,3).map(p=>p.name+" · "+P.clubFull(p.was)+" → "+P.clubFull(p.club)),
      ...moves.inn.slice(0,2).map(p=>p.name+" · Rookie at "+P.clubFull(p.club))];
    const here=C.DEEP.clubLine(car,car.club), marks=lg.clubRecords(car.seed,car.club).career;
    const chase=["h","hr","rbi"].map(k=>para(tracks[k][0]+" · "+here[k]+" for this club · "+marks[k].name+" set the benchmark at "+marks[k].v));
    return fold("Around the league · "+car.year,news.map(t=>para(t)).join("")+
      `<h3>Club records · ${esc(P.clubFull(car.club))}</h3>`+chase.join("")+
      (car.book.some(m=>m.id==="rafters")?para("#"+car.p.num+" · Retired in your honor"):""));
  }
  function careerFilm(){
    const cards=[["open","From the archive",car.p.name,"Number "+car.p.num+" · "+(car.p.town||"The journey begins")]];
    const seen=new Set();
    for(const m of car.book){
      if(!m.head||seen.has(m.level)&&!["rafters","mlbHR","debut"].includes(m.id)&&!/^champ\d/.test(m.id))continue;
      if(cards.length>=10)break;
      cards.push([m.kind==="champ"?"party":m.id==="debut"?"walk":m.id==="mlbHR"?"long":cards.length%2?"locker":"home",String(m.y||""),m.title,m.head,m.card?dayTeam(m):null]);
      seen.add(m.level);
    }
    return cards.concat(C.filmEnd(car));
  }
  // October again, from the saved bracket and box scores. Nothing here plays, pays or moves the calendar
  function octoberFilm(){
    return C.Y.october(car,{club:P.clubFull,round:s=>W.roundName(car.post,s)});
  }
  // a film you asked for: it plays whatever the cutscene setting says, then puts you back on the button you pressed
  function watch(cards,a){
    if(!cards?.length)return render();
    const y=body().scrollTop;
    return playScene({id:"film",cards,explicit:true,after:()=>{
      render(); body().scrollTop=y;
      const b=body().querySelector(`[data-a="${a}"]`); if(b){b.focus({preventScroll:true}); b.scrollIntoView({block:"nearest"});}
    }});
  }
  // the next thing in reach on the way to a long goal, and why it counts. Read from the save: no new target, nothing paid
  function goalStep(p){
    if(!p||p.done||self.DingersCareerAims.AIMS[p.k].span)return null;
    const n=x=>x.toLocaleString("en-US"), club=TM.byId[car.club]?.name||"club", up=(size,unit,why)=>{const to=Math.min(p.n,(Math.floor(p.v/size)+1)*size);return [`${n(to)} ${unit}, ${n(to-p.v)} to go`,why];};
    if(car.level!=="MLB")return ["Earn your way back to the majors","Only big league seasons count toward this goal."];
    if(p.k==="hits")return up(100,"hits","Hits build your Hall of Fame score, and 2,000 earns its biggest hitting bonus.");
    if(p.k==="homers")return up(25,"home runs","Homers build your Hall of Fame score, with a bonus at 250.");
    if(p.k==="iron")return up(50,"games","Staying in the lineup turns into full seasons. Ten of those put you on the Hall of Fame ballot.");
    if(p.k==="jersey")return [`Season ${p.v+1} in a row with the ${club}`,"Changing clubs starts the count again."];
    if(p.k==="ring"){
      const s=car.stage==="post"&&car.post&&W.mine(car.post,car.club);
      if(s){const need=Math.ceil(s.best/2)-(s.a===car.club?s.wa:s.wb);return [`${need} more ${need===1?"win":"wins"} in the ${W.roundName(car.post,s)}`,s.round===3?"Win this series and the ring is yours.":"Win this series and you play for the next round."];}
      if(car.stage!=="mlb"||!car.league)return null;
      const r=W.race(car.league);
      return [r.in?`Hold on to the No. ${r.seed} playoff spot`:r.wcGb>0?`Make up ${r.wcGb} ${r.wcGb===1?"game":"games"} for the last playoff spot`:"Break the tie for the last playoff spot","Six clubs in each league get to play for the title."];
    }
    if(p.k==="best"){
      const o=car.season.lead?.opsRank;
      return [!o?"Bat enough to be ranked in OPS":o>2?`Climb from No. ${o} to the top two in OPS`:o===2?"Take over first place in OPS":"Stay first in OPS","Voters start with the league's best OPS, then look at winning, homers and average."];
    }
    if(p.k==="captain"){
      const st=L.standing(car), lead=Math.floor(L.dev(car,"lead")), svc=car.svc||0;
      return [lead<72?`Raise Leadership from ${lead} to 72`:st.chem<83?`Raise clubhouse chemistry from ${st.chem}% to 83%`:st.trust<67?`Raise manager trust from ${st.trust}% to 67%`:svc<5?`Finish big league season ${svc+1} of 5`:`Earn spring vote ${Math.min(3,(car.votes||0)+1)} of 3`,"The clubhouse votes each spring, starting after five big league seasons. Three votes earn the C."];
    }
    return null;
  }
  function bigLeague() {
    const day=car.league.day, hits=car.mlb.h;
    const chapter=car.titles && hits>=1500?"Champion":car.svc>=10?"Veteran":car.captain?"Captain":car.awards.some(a=>a.id==="allstarMLB" || /^(AL|NL) All-Star/.test(a.name))?"All-Star":car.svc?"Established":"Rookie";
    const next=[10,50,100,250,500,1000,1500,2000,2500,3000].find(n=>n>hits);
    const period=car.stage==="post"?"October":["April · Opening month","May · Roles and rivals","June · All-Star voting","July · Trade watch","August · Summer stretch","September · Pennant race"][Math.min(5,Math.floor(day/27))];
    return `<p class="cr-season">${chapter} · ${period} · ${day}/${car.league.total} games${next?`<br>${next-hits} ${next-hits===1?"hit":"hits"} to ${next.toLocaleString("en-US")}`:""}</p>`;
  }
  function renderHub() {
    if (dressedFor !== car.level + car.club + car.stage) { dressedFor = car.level + car.club + car.stage; dress(); boardUp(); }
    const t = P.myTeam(car), lv = C.LV[car.level], se = car.season, col = car.level === "COL", post = car.stage === "post";
    const record = car.league ? W.byId(car.league,car.league.us) || se : se;
    const g = C.preview(car), opp = g ? `${g.home ? "vs." : "at"} ${g.opp.mlb ? P.clubFull(g.opp.club) : g.opp.full}` : "";
    const arm = g?.arms?.[g && g.inns[g.i] >= 7 ? 1 : 0];
    const recent = se.games.slice(-5).map(x => `<span class="${x.won ? "win" : ""}">${x.won ? "W" : "L"} ${x.us || x.them ? x.us+"–"+x.them : ""}</span>`).join("");
    const colors = P.lookOf(t);
    body().style.setProperty("--club-main", A.fillOf(colors.a));
    body().style.setProperty("--club-trim", colors.b);
    ui.hall = json(LSH, []); ui.hasBackup = !sandbox && !!get(LSB); ui.sandbox = sandbox; ui.online = onlineBox();
    body().innerHTML = `${head(P.teamName(t), `${car.year} · ${lv.name}${col ? "" : ` · ${record.w}-${record.l}`}`)}
      ${tab === "home" ? clubhouseStrip() : `<div class="cr-me"><span class="cr-num">#${esc(car.p.num)}</span><span><b>${esc(car.p.name)}</b><small>${tab === "player" && car.p.nick ? `"${esc(car.p.nick)}" · ` : ""}${esc(car.p.pos)} · Age ${car.age} · ${L.devOverall(car)} overall</small></span></div>`}
      ${note ? `<p class="cr-promo" role="status">${esc(note)}</p>` : ""}
      ${Sync.clash() ? `<section class="cr-box is-gold"><p class="cr-note">There are two versions of this career. Online backup is paused until you pick one.</p><button type="button" class="dg-btn" data-a="clashOpen">Compare them</button></section>` : ""}
      ${tab === "home" ? `
      <section class="cr-next${post ? " is-gold" : ""}" aria-labelledby="crNextH">${post ? P.octoberArt(car, C.W ? C.W.mine(car.post, car.club) : self.DingersCareerWorld.mine(car.post, car.club)) : ""}<h3 id="crNextH">${esc(nextLabel())}</h3>
        <p class="cr-sub">${esc(opp)}${g?.session?" · "+esc(g.session):""}${g ? ` · ${(g.crowd || 0).toLocaleString("en-US")} ${car.level === "R" ? "in the stands, mostly scouts and family" : "expected"}` : ""}</p>
        ${C.spotlight(car,g) && C.spotlight(car,g).replace(/\W+/g," ").toLowerCase() !== nextLabel().replace(/\W+/g," ").toLowerCase()?`<p class="cr-promo">${esc(C.spotlight(car,g))}</p>`:""}
        ${rematchNote(g)}
        ${arm ? (g.ace ? rivalCard(arm) : `<div class="cr-arm"><b>Starter · ${arm.ph}HP</b><strong>${esc(arm.name)}</strong><small>${esc(arm.kind)} · up to ${arm.velo + 1} mph</small></div>`) : ""}
        ${car.game ? `<button type="button" class="dg-cta" data-a="play">${car.game.i >= C.PAS ? "See the final" : "Resume game"}</button>` : `<p class="cr-sub">${col ? "Scouts in the stands. Four at-bats." : post ? "Every pitch matters now. Four at-bats." : "Four at-bats. The games in between are simulated from how you've been hitting."}</p>
        <button type="button" class="dg-cta" data-a="play">Play the game</button>
        <div class="cr-row2b"><button type="button" class="dg-btn" data-a="simGame">Sim this game</button>${col || post || !car.season.played || C.spotlight(car,g) ? "" : `<button type="button" class="dg-btn" data-a="simAhead">Sim to the next big moment</button>`}</div>
        <p class="cr-note">Simulating often lowers simulated results. Your own swings stay the same.</p>`}</section>
      ${tab==="home"?careerBrief():""}
      ${backupAsk()}${sandbox ? "" : `<div class="cr-saved" id="crSaved">${savedLine()}</div>`}
      ${car.level==="MLB"?bigLeague():P.route(car)}
      ${recent ? `<div class="cr-recent" aria-label="Recent games">${recent}</div>` : ""}
      ${aimBox()}${focusGoal()}${P.goals(car)}
      ${car.injury ? `<p class="cr-warn">${car.injury.rest ? `On the injured list (${esc(car.injury.part)}).` : `Playing through a sore ${esc(car.injury.part)}: reduced simulated power for about ${car.injury.games} more games.`}</p>` : ""}
` : ""}
      ${tabBar()}
      <div class="cr-pane" id="crPane" role="tabpanel" aria-labelledby="crTab-${tab}">${pane()}</div>`;
    const nav = body().querySelector(".cr-tabs");
    body().append(nav);
    portraitUp();
    note = "";
  }
  const action=(a,v,label)=>`<button type="button" class="dg-btn" data-a="${a}" data-v="${esc(v)}">${esc(label)}</button>`;
  const fold=(label,content)=>`<details class="cr-box cr-journal"><summary>${esc(label)}</summary>${content}</details>`;
  const para=x=>`<p class="cr-note">${esc(x)}</p>`;
  function summer(){
    const d=car.summer;
    const rd=["Quarterfinal","Semifinal","Final"][d.round-1]||"Round "+d.round, hr=d.hr+" homer"+(d.hr===1?"":"s");
    const where=d.tie!=null?`Tied at ${hr}. One more pitch each.`:d.pitches?`${hr} after ${d.pitches} of 5 pitches. A pitch you take still counts.`:"Five pitches. A pitch you take still counts.";
    body().innerHTML=head("Summer Derby",rd+" · round "+d.round+" of 3")+`<p class="cr-lead">You vs. ${esc(d.names[1])}</p>`+para(where)+
      `<button type="button" class="dg-cta" data-a="summerBat">${d.pitches||d.tie!=null?"Next pitch":"Step in"}</button>`+action("summerSim","","Simulate the rest")+
      (d.names.length>2?`<h3 class="cr-h3">The other matchups</h3>`+d.names.map((x,i)=>i%2||!i?"":para(x+" vs. "+d.names[i+1])).join(""):"")+
      (d.results.length?`<h3 class="cr-h3">Results</h3>`+d.results.map(para).join(""):"");
  }
  const trainName=k=>(C.TRAIN.find(x=>x[0]===k)||[k,k])[1], count=(n,w)=>n+" "+w+(n===1?"":"s");
  const identities=["Slugger","Technician","Complete hitter"], roles=["Showman","Mentor"];
  function journey(){
    const c=car,p=c.plan;
    if(tab==="player") return c.retired?"":fold(p?"Training · "+p.left+" left":"Three-game training plan",
      para("Replaces manual training for three featured games. Pauses during injury. Ratings affect simulations only.")+
      (p?para(trainName(p.k)+" started at "+p.before)+action("plan","","Cancel plan"):C.TRAIN.slice(0,4).map(([k,t])=>C.maxed(c,k)?`<button type="button" class="dg-btn" disabled aria-disabled="true">${esc(t)} · Maxed (${Math.round(c.cap[k])})</button>`:action("plan",k,t)).join("")))+
      (c.n<80?"":fold("Playing identity · "+(c.identity||"Choose"),para("Select a stat to follow and an optional clubhouse role.")+identities.concat(roles).map(x=>action("identity",x,x===c.identity||x===c.publicRole?x+" ✓":x)).join("")))+
      fold("Who gets the call?",["a friend","family","a mentor"].map(x=>action("support",x,c.support===x?x+" ✓":x)).join(""));
    if(tab==="club") return fold("Clubhouse bonds",para("Trust "+c.trust.toFixed(1)+" · Chemistry "+c.chem.toFixed(1)+" · −3 to +3, neutral at zero")+
      C.lineup(c).filter(m=>!m.you).map(m=>{const b=c.bonds?.[m.name];return para(m.name+" · "+(b?.points||0)+"/5 · "+(b?.note||m.trait));}).join("")+para(c.lastLetter||""));
    if(tab==="stats"){
      const z=c.zones;
      return routeLog()+(c.moves?.length?fold("Division trades",c.moves.slice().reverse().map(m=>para(m.year+" · "+m.player+" · "+m.from+" → "+m.to)).join("")):"")+(z?fold("Spray report · played at-bats",para("Approximate direction off the bat. Walks excluded.")+["pull","center","opposite","K","unknown"].map((k,i)=>[k,["Pulled","Up the middle","Opposite field","Strikeouts","Not tracked"][i]]).map(([k,w])=>para(w+" · "+z[k])+`<meter aria-label="${w}" value="${Number(z[k])}" max="${Math.max(1,...Object.values(z))}"></meter>`).join("")):"")+
        fold("Team splits",Object.entries(c.stints||{}).reverse().map(([k,l])=>para(k+" · "+l.h+"/"+l.ab+" · "+l.hr+" HR")).join("")||para("Starts with your first recorded pro game."))+
        (c.summer?.winner?fold("Summer Derby · "+c.summer.year,c.summer.results.map(para).join("")):"");
    }
    if(tab==="more") return "";
    if(tab!=="home") return "";
    const stat=c.identity==="Slugger"?"Longest measured homers · "+((c.longShots||[]).join(", ")||"—")+" ft":c.identity==="Technician"?"Best featured hit streak · "+(c.bestRun||0):c.identity?"Draw a walk and hit for extra bases in one game":"";
    const style=c.p.style==="speed"?"Steals · "+c.season.stats.sb+" of "+(5+5*Math.floor(c.season.stats.sb/5)):c.p.style==="contact"?"Hit streak · "+(c.hotRun||0)+" featured games":c.p.style==="power"?"Longest measured HR · "+(c.longShots?.[0]?c.longShots[0]+" ft":"—"):"Times on base · "+(c.season.stats.h+c.season.stats.bb);
    return para(style)+(p?para("Training · "+trainName(p.k)+" · "+p.left+" left"+(c.injury?" · paused":"")):"")+(stat&&stat!==style?para(stat):"")+
      (c.campaigns||[]).filter(x=>x.goal).map(x=>para(x.brand+" · "+count(Math.max(0,x.goal-c.career.h),"more hit")+" in "+count(x.due-c.n,"featured game"))).join("")+
      fold("Ticket collection · "+(c.attendanceDays?.length||0)+"/7",para("Play a featured at-bat on seven different days to save a clipping. Missed days never reset progress.")+para(c.lastLetter||""));
  }
  function lockerLetter(){
    const friend=L.people(car).roomie;
    if(!friend || car.stage==="retired" || !L.apart(car))return "";
    const sent=car.lockerLetter?.year===car.year;
    return fold("First roommate · "+esc(friend.name), sent ? para(car.lockerLetter.reply) :
      para("Keep in touch once a season. Pick something to send.")+
      '<div class="cr-pair">'+action("letter","photo","Send a team photo")+action("letter","ticket","Save a seat")+"</div>");
  }
  function souvenir(m) {
    const art=/HR$/.test(m.id) ?
      '<circle cx="24" cy="24" r="19" fill="#ffefd1"/><path d="M14 8Q29 24 14 40M34 8Q19 24 34 40" stroke="#b03229" stroke-dasharray="2 3" stroke-width="3" fill="none"/>' :
      m.id==="debut" ?
      `<path fill="#255483" d="M17 5Q24 15 31 5L45 13L40 23L35 20V43H13V20L8 23L3 13Z"/><text x="24" y="32" fill="white" stroke="none" font-size="16" text-anchor="middle">${esc(m.num)}</text>` :
      m.id==="draft" ?
      '<path fill="#fce8bb" d="M10 4H38V44H10Z"/><path stroke="#3d4252" d="M15 12H32M15 17H32M15 22H26M15 36Q21 23 22 33T32 30"/>' :
      m.id==="callup" ?
      '<path fill="#215a75" d="M6 26Q6 7 23 7T40 26Z"/><path fill="#efbb61" d="M6 26H40L46 34Q29 40 6 26Z"/><path d="M23 8Q15 14 16 26" fill="none"/>' :
      '<path fill="none" d="M12 10H4Q4 24 18 24M36 10H44Q44 24 30 24"/><path fill="#e2a246" d="M12 6H36Q35 24 26 28V36L34 40V43H14V40L22 36V28Q13 24 12 6Z"/>';
    return `<svg aria-hidden="true" width="44" height="44" viewBox="0 0 48 48" stroke="#ffda8d" stroke-width="2" stroke-linejoin="round">${art}</svg>`;
  }
  function legacy(){
    return fold("Compare careers · this device only",slots.map(i=>{
      const c=decode(get(slotKey(i))); if(!c)return para("Slot "+i+" · Empty");
      const m=C.tally(c).line,best=c.seasons.filter(x=>x.level!=="COL").map(x=>(c.debut?x.byLevel?.MLB:x.stats)?.hr||0);
      return para(i+" · "+c.p.name+" · "+(m.ab>=130?C.f3(C.slash(m).avg):"Under 130 AB")+" · "+m.hr+" HR · "+count(c.titles||0,"title")+" · "+C.money(c.salaryTotal||0)+" recorded salary · "+Math.max(0,...best)+" best season HR · "+((n)=>n==null?"No debut yet":count(n,"game")+" to debut")(c.book.find(x=>x.id==="debut")?.n)+" · Hall "+L.hof(c).score);
    }).join(""))+fold("Trophy room · "+ST.TROPHIES.filter(([id])=>car.trophies[id]).length+" / "+ST.TROPHIES.length,
        '<div class="cr-case">'+car.book.filter(m=>m.card && (m.gold || /^(draft|debut|aim-|champ|mlbHR|proHR)/.test(m.id))).slice().reverse().map(m=>
          `<button class="dg-btn" type="button" data-a="share" data-v="stage" data-id="${esc(m.id)}">${souvenir(m)}${esc(m.y+" · "+m.title)}</button>`).join("")+'</div>'+cAwards())+
      fold("Share up to five years",para("Pick up to five years. Choosing another card from the same year replaces your pick. You can hide your name before sharing.")+
      car.book.map((m,i)=>m.card?`<label style="display:flex;align-items:center;min-height:44px"><input type="checkbox" name="timeline" value="${i}"> ${esc(m.y+" · "+m.title)}</label>`:"").join("")+action("timeline","","Preview timeline")+`<p role="status" id="timeMsg">0 of 5 years selected</p>`);
  }
  function cAwards(){
    const awards=car.awards.concat(ST.TROPHIES.filter(([id])=>car.trophies[id]).map(([id,name])=>({y:car.trophies[id].y,name})));
    return Array.from(new Set(awards.map(x=>x.y))).sort().reverse().map(y=>fold(y+" · Trophy shelf",Array.from(new Set(awards.filter(x=>x.y===y).map(x=>x.name))).map(x=>para("★ "+x)).join(""))).join("")||para("Your first award will appear here.");
  }
  // the tab itself comes first; the extras sit underneath it, folded
  function pane() {
    if (tab === "home") return hint(TIPS_FOR())+mainPane()+fold("More about your season", journey()+leagueWatch()+lineupCard()+chips());
    if (tab === "stats") return hint(TIPS_FOR())+mainPane()+pitcherBook()+fold("Logs and splits", boxes(car.boxLog)+parkBook()+journey()+(car.level==="MLB"?`<h3 class="cr-h3">Path to the majors</h3>${P.route(car)}`:""));
    return hint(TIPS_FOR())+mainPane()+(tab === "player" && ui.sub.player !== "skills" ? "" : journey());
  }
  function mainPane(){return tab === "feed" ? P.feed(car,ui.feedLimit || 6)+P.paper(car,6) : tab === "player" ? P.player(car, ui) : tab === "stats" ? P.stats(car, ui) : tab === "club" ? lockerLetter()+P.club(car, ui) : tab === "more" ? P.more(car, ui)+legacy() : P.home(car, ui); }

  /* ---------- game day ---------- */
  function lastPitch(p){
    if(!p || !S.PITCHES[p.t] || ![p.x,p.z,p.mph].every(Number.isFinite))return "";
    const side=p.bh==="L"?-1:1, x=48+22*side*p.x, y=48+48*(.5-p.z);
    const place=[p.z>1?"above":p.z<0?"below":p.z>.66?"high":p.z<.33?"low":"middle",
      p.x < -1?"off the inside edge":p.x>1?"off the outside edge":p.x<-.33?"inside":p.x>.33?"away":""].filter(Boolean).join(" · ");
    const strike=S.isStrike(p);
    return `<div class="cr-lastpitch"><svg width="72" height="72" viewBox="0 0 96 96" aria-hidden="true">
      <rect x="26" y="24" width="44" height="48" fill="#ffffff0d" stroke="#b3cee5" stroke-width="2"/>
      <path d="M41 24V72M55 24V72M26 40H70M26 56H70" stroke="#ffffff47"/>
      <circle cx="${Math.max(6,Math.min(90,x))}" cy="${Math.max(6,Math.min(90,y))}" r="5" stroke="#fff" stroke-width="1.5" fill="${strike?"#00a98f":"#e88425"}"/>
      </svg><div>Last pitch · ${p.bh==="L"?"LHB":"RHB"}<br>${strike?"In zone":"Out of zone"}<br><b>${esc(S.PITCHES[p.t].short)} · ${p.mph} mph</b><br>${place}</div></div>`;
  }
  function pitcherBook(){
    const rows=(car.armNotes||[]).filter(x=>x.finish);
    if(!rows.length)return "";
    return fold("Pitcher notebook · "+rows.length,para("Latest matchups you played, from the catcher’s view.")+
      rows.map(x=>fold(esc(x.name)+" · "+x.h+" for "+x.ab,para(x.year+" · "+x.result)+lastPitch(x.finish))).join(""));
  }
  function broadcastNote(g,sc) {
    if(!sc)return "";
    const id=C.armKey(sc);
    const last=car.armNotes?.find(x=>x.id===id);
    const rival=g.opp.mlb && g.opp.id===car.rival?.club;
    const series=g.post && car.post && W.mine(car.post,car.club);
    let stakes="";
    if(series && !g.i){
      const [us,them]=series.a===car.club?[series.wa,series.wb]:[series.wb,series.wa];
      const brink=Math.floor(series.best/2);
      stakes=us===brink && them===brink ? "Winner takes the series." :
        them===brink ? "Win tonight or the season ends." :
        us===brink ? "One win from "+(series.round===3?"a championship.":"the next round.") :
        us===them ? "Series tied." : us>them ? "Protect the series lead." : "A chance to close the gap.";
      if(rival) stakes+=" "+car.rival.name+" is in the other dugout.";
    }
    const label=g.post ? (rival?"October rivalry":"Postseason") : last?"Head to head":"On the mound";
    const stat=last ? (last.ab ? last.h+" for "+last.ab : "No official AB")+" · "+last.pa+" played PA" : (sc.ph==="R"?"RHP":"LHP")+" · "+sc.velo+" mph";
    const line=last ? (last.game===g.key?"Earlier tonight":last.year+(last.post?" postseason":""))+" · "+last.result+
      (last.game!==g.key && g.post && !last.post ? " · Same matchup, bigger stage." : "") :
      "";
    return `<aside class="cr-air"><small>${esc(label)}</small><strong>${esc(sc.pitcher)}</strong>
      <span>${esc(stat)}</span>${line?para(line):""}${stakes?para(stakes):""}${lastPitch(last?.finish)}</aside>`;
  }
  const paRow = (p, i) => `<li class="is-done"><span class="cr-pa-n">${i + 1}</span><span><b class="${p.kind === "HR" || p.walkoff ? "is-big" : ["1B", "2B", "3B", "BB"].includes(p.kind) ? "is-good" : ""}">${esc(p.banner)}</b><small>${esc(C.ord(p.inn))} inning${p.runs ? (p.kind === "DP" ? " · a run scored" : ` · ${p.runs} RBI`) : ""}${p.dist ? ` · ${p.dist} ft` : ""}${p.sim ? " · simmed" : ""}</small></span></li>`;
  // for the card after an at-bat: the day so far, this at-bat included, and where its main button leads
  function today(game) {
    const g = car && car.game; if (!g) return null;
    const r = game.log[game.log.length - 1].res, inns = g.debut ? [7] : g.inns, more = !g.debut && g.i + 1 < C.PAS && !r.walkoff;
    const now = { kind: r.kind, banner: game.log.length === 1 ? "1 pitch" : game.log.length + " pitches", runs: r.runs || 0, dist: r.dist, walkoff: r.walkoff, inn: game.sc.inn };
    const rows = inns.map((inn, i) => i < g.i ? paRow(g.pas[i], i) : i === g.i ? paRow(now, i).replace("is-done", "is-done is-new")
      : more ? `<li><span class="cr-pa-n">${i + 1}</span><span><b>${i === g.i + 1 ? "Up next" : "Later"}</b><small>${inn === 9 && g.home ? "8th or 9th inning" : `${esc(C.ord(inn))} inning`}</small></span></li>` : "").join("");
    return { rows, next: more ? "Next at-bat" : g.debut ? "Continue" : "See the final", sim: more };
  }
  function renderGame() {
    const g = car.game, t = P.myTeam(car), live = car.live;
    // Resolve a skipped bottom ninth before building either the score or the inning list.
    const done = g.i >= C.PAS, sc2 = done ? null : C.moment(car, g);
    const sc = sc2 || C.scoreAt(g, 9);
    // a home side with the lead doesn't bat in the bottom of the 9th, so that at-bat may come in the 8th
    const innWord = (inn) => inn === 9 && g.home ? "8th or 9th inning" : `${esc(C.ord(inn))} inning`;
    const rows = (g.debut ? [7] : g.inns).map((inn, i) => {
      const p = g.pas[i];
      if (p) return paRow(p, i);
      if (i === g.i) { const a = i ? C.scoreAt(g, g.inns[i - 1]) : null, gap = a && (sc.us - a.us || sc.them - a.them) ? ` · since your last at-bat: ${sc.us - a.us ? `your side scored ${sc.us - a.us}` : "your side didn't score"}, ${sc.them - a.them ? `they scored ${sc.them - a.them}` : "they didn't score"}` : a ? " · no runs since your last at-bat" : "";
        return `<li class="is-now"><span class="cr-pa-n">${i + 1}</span><span><b>Up next</b><small>${innWord(inn)}${gap}</small></span></li>`; }
      return `<li><span class="cr-pa-n">${i + 1}</span><span><b>Later</b><small>${innWord(inn)}</small></span></li>`;
    }).join("");
    const kick = g.debut ? "Major league debut" : g.label || (car.level === "COL" ? `Showcase game ${car.season.played + 1} of ${car.season.feat}` : `${C.LV[car.level].name} · game ${car.season.played + 1} of ${car.season.feat}`);
    body().innerHTML = `${head(`${g.home ? "vs" : "at"} ${g.opp.mlb ? P.clubFull(g.opp.club) : g.opp.full}`, kick)}
      ${(() => { const us = [esc(t.tag || t.id || car.club || ""), sc.us], them = [esc(g.opp.tag || (g.opp.complex && g.opp.club) || g.opp.id), sc.them], [v, h] = g.home ? [them, us] : [us, them]; return `<p class="cr-score" aria-label="${v[0]} ${v[1]}, ${h[0]} ${h[1]}"><span>${v[0]}</span> <b>${v[1]}</b> <span class="cr-dash">–</span> <b>${h[1]}</b> <span>${h[0]}</span></p>`; })() /* the visitors first, the home team second, like the scoreboard */}
      <ol class="cr-pas">${rows}</ol>
      ${done ? `<button type="button" class="dg-cta" data-a="final">See the final</button>` : live ? `<p class="cr-sit">You left in the middle of this at-bat (count ${live.gs.b}-${live.gs.s}).</p><button type="button" class="dg-cta" data-a="resume">Finish the at-bat</button><button type="button" class="dg-btn" data-a="simLive">Let the sim take this one</button>` : `
        <button type="button" class="dg-cta" data-a="stepIn">${g.i ? "Next at-bat" : "Step in"}</button>
        <button type="button" class="dg-btn" data-a="simPA">Sim this at-bat</button>`}
      <button type="button" class="dg-btn" data-a="hub">Back to the clubhouse</button>
      ${done || live ? "" : `<p class="cr-sit"><b>${esc(sc2.title)}</b>${esc(sc2.goal)}. ${esc(sc2.pitcher)} on the mound, a ${sc2.ph === "R" ? "righty" : "lefty"} up to ${sc2.velo + 1} mph.${car.age >= 30 ? ` Your bat speed: ${batSpeed(car)} mph${car.age >= 33 ? ", a tick slower than your prime" : ""}.` : ""}</p>`}
      ${g.play && g.play.pick ? `<p class="cr-note"><b>${esc(C.ord(g.play.inn))} inning, ${C.Y.PLAYS[g.play.k].side === "run" ? "on the bases" : "in the field"}:</b> ${esc(C.Y.end(g.play).big)}</p>` : ""}
      <p class="cr-note cr-crowd">${(g.crowd || 0).toLocaleString("en-US")} in the stands${g.ace ? ` · ${esc(L.people(car).ace.name)} is pitching` : ""}</p>
      ${C.spotlight(car,g)?`<p class="cr-promo">${esc(C.spotlight(car,g))}</p>`:""}
      ${!live && sc2 && (!g.i || g.post || car.armNotes?.some(x=>x.id===C.armKey(sc2))) ? broadcastNote(g,sc2) : ""}`;
  }
  /* ---------- a play on the bases or in the field, between two at-bats (career-plays.js decides, career-live.js shows it) ---------- */
  let playing = false; // the clip is running
  function livePark(k, pos, pick, onEnd, still) {
    const LK = lookP(car.p), g = car.game;
    A.livePlay({ play: k, side: C.Y.PLAYS[k].side, pos, pick, onEnd, still, road: !!g && !g.home, team: P.lookOf(P.myTeam(car)), opp: P.lookOf(g ? g.opp : null), name: lastName(car.p.name), num: car.p.num, face: LK.face, lefty: car.p.throws === "L" });
  }
  const pickWord = (pl) => pl.pick === "hold" ? "hold" : pl.won ? "won" : "lost";
  function renderPlay(g) {
    const pl = g.play, q = C.Y.view(car, pl), pos = car.p.pos;
    if (pl.pick) { playing = false; return playEnd(g); }
    const opts = `<div class="cr-list">${q.choices.map(([k, l, nt]) => `<button type="button" class="cr-opt" data-a="playPick" data-v="${k}"><b>${esc(l)}</b><small>${esc(nt)}</small></button>`).join("")}</div>`, kick = `${C.ord(pl.inn)} inning · ${q.kick}`;
    if (A.hasStage) {
      livePark(pl.k, pos); $("career").classList.add("is-scene"); boardKey = "";
      body().innerHTML = `<div class="cr-scene is-ask" role="group" aria-labelledby="crH"><p class="cr-scene-kick">${esc(kick)}</p><h2 class="cr-scene-big" id="crH" tabindex="-1">${esc(q.title)}</h2><p class="cr-scene-txt">${esc(q.text)}</p>${opts}</div>`;
    } else { body().innerHTML = `${head(q.title, kick)}<p class="cr-lead">${esc(q.text)}</p>${opts}`; paint("play", q.title, "ballpark"); }
    $("crH").focus({ preventScroll: true });
  }
  function playPick(v) {
    const g = car.game, pl = g && g.play; if (!pl || pl.pick || !C.Y.decide(car, g, v)) return; save();
    if (!A.hasStage || A.calm || prefs.scenes === "short") return playEnd(g); // no moving picture wanted: straight to how it ended
    playing = true; $("career").classList.add("is-scene");
    body().innerHTML = `<div class="cr-play-skip"><button type="button" class="dg-btn" id="crPlaySkip" data-a="playSkip">Skip</button></div>`;
    // walked away in the middle: leave the home screen alone, the answer is waiting when they come back
    const done = () => { if (!playing || !car || !car.game || car.game.play !== pl) return; if ($("crPlaySkip")?.offsetParent) playEnd(car.game); else playing = false; };
    A.livePick(pickWord(pl), done); setTimeout(done, 16000); $("crPlaySkip").focus({ preventScroll: true });
  }
  function playEnd(g) {
    const pl = g && g.play; if (!pl) return render(); const e = C.Y.end(pl), ran = playing; playing = false;
    if (A.hasStage) { if (!ran || A.calm) livePark(pl.k, car.p.pos, pickWord(pl), null, true); $("career").classList.add("is-scene"); boardKey = ""; if (pl.won) A.board({ big: e.big.toUpperCase().replace(/[!.]/g, ""), sub: car.p.name.toUpperCase() }); }
    const sb = pl.k === "steal2" && pl.won ? " That's a stolen base in the box score." : "", go = `<div class="cr-scene-btns"><button type="button" class="dg-cta" data-a="playOk">Continue</button></div>`;
    body().innerHTML = A.hasStage ? `<div class="cr-scene" role="group" aria-labelledby="crH"><p class="cr-scene-kick">${esc(C.ord(pl.inn))} inning</p><h2 class="cr-scene-big" id="crH" tabindex="-1">${esc(e.big)}</h2><p class="cr-scene-txt" role="status">${esc(e.text + sb)}</p>${go}</div>`
      : `${head(e.big, `${C.ord(pl.inn)} inning`)}<p class="cr-lead" role="status">${esc(e.text + sb)}</p>${go}`;
    if (!A.hasStage) paint("play", e.big, "ballpark");
    body().querySelector(".dg-cta").focus({ preventScroll: true });
  }
  function playOk() { const g = car.game; if (g && g.play) g.play.done = 1; save(); parkBack(); const to = wanted, clear = onward(); wanted = ""; render(); if (to && clear) go(to); }
  function parkBack() { $("career").classList.remove("is-scene"); if (A.hasStage) { A.livePlay(null); A.shot("locker"); } dress(); boardUp(); }
  // a scouting number only: age shows here and in the simulated games, never in the swing you take
  const batSpeed = (c) => Math.round(66 + (c.r.pow - 20) / 60 * 10 + (c.r.con - 20) / 60 * 3);
  function stepIn() {
    const g = car.game, sc = C.moment(car, g), go = () => { car.live = { sc, gs: S.newState(sc), log: [] }; save(); play(car.live); };
    const d = C.Y.duel(car, sc, g); if (!d || prefs.scenes === "short") return go();
    const LK = lookP(car.p); A.dress({ road: !g.home, team: P.lookOf(P.myTeam(car)), opp: P.lookOf(g.opp), name: lastName(car.p.name), num: car.p.num, face: LK.face, gear: LK.gear }); // their colors on the mound
    save(); playScene({ ...d, after: go });
  }
  function play(live) {
    const g = live.sc.summer?{label:"Career Derby",opp:P.myTeam(car)}:car.game, t = P.myTeam(car), LK = lookP(car.p);
    const match = live.sc.summer ? car.summer : g;
    const entered = !!(match.entered || live.log?.length || (live.sc.summer ? match.pitches : g.pas?.length && g.pas.some(pa => pa && !pa.sim)));
    if (!match.entered) { match.entered = true; save(); }
    const previous = g.pas?.at(-1);
    const quick = !live.sc.summer && !live.sc.big && !g.post && previous && !previous.sim &&
      previous.arm === (live.sc.inn >= 7 ? 1 : 0);
    A.careerAB({ quick, entered, song: car.p.song, sc: live.sc, gs: live.gs, log: live.log, label: g.debut ? "Big league debut" : g.label || (car.level === "COL" ? "Showcase" : C.LV[car.level].name), team: P.lookOf(t), opp: P.lookOf(g.opp), name: lastName(car.p.name), num: car.p.num, face: LK.face, gear: LK.gear, mood: car.p.personality });
  }
  // the at-bat screen calls these
  function pitched(game) {
    if(game.sc.summer){
      const live=car?.summer?.live;
      if(live?.sc.key===game.sc.key){live.gs=game.gs;live.log=game.log;save();}
      return;
    } if (!car || !car.live || car.live.sc.key !== game.sc.key) return; car.live.gs = game.gs; car.live.log = game.log; save(); }
  function left(game) {
    if(game.sc.summer) return game.gs.hr?"One more homer!":"Pitch recorded.";
    const r = game.log[game.log.length - 1].res, g = car.game;
    if (g && g.debut) return "Your first big league at-bat is in the books.";
    if (r.walkoff) return g && g.post ? "You walked it off. In October." : "You walked it off!";
    const sc = C.scoreAt(g, g.inns[g.i]), us = sc.us + (r.runs || 0);
    const where = r.kind === "HR" ? "Around the bases." : r.kind === "BB" || r.kind === "HBP" || r.hit ? "You're on base." : "Back to the dugout.";
    return `${g.i + 1 < C.PAS ? `${where} ${C.PAS - g.i - 1} at-bat${C.PAS - g.i - 1 === 1 ? "" : "s"} left.` : "That's your last at-bat of the game."} Score: ${us}-${sc.them}.`;
  }
  // to: where the button you pressed leads (the next at-bat, the sim, the clubhouse). Anything waiting to be seen or decided comes first
  function paDone(game, to) {
    if(game.sc.summer){C.J.settle(car);save();A.leave();return open();}
    if (!car || !car.game) return A.goHome();
    C.recordPA(car, game.sc, game.gs, game.log);
    if (car.game.debut) { C.finishDebut(car); save(); A.leave(); return open(); }
    C.Y.maybe(car, car.game, game.sc);
    save(); A.leave(); dressedFor = "";
    const clear = onward();
    wanted = clear ? "" : to; // a play in the field comes first, then your button still does what it said
    open();
    if (clear && to) go(to);
  }
  let wanted = "";
  const onward = () => !!car.game && !Sync.clash() && !(car.game.play && !car.game.play.done) && C.next(car).k === "game";
  function go(to) {
    if (to === "hub") { view = "hub"; tab = "home"; return render(); }
    if (car.game.i >= C.PAS) return finish();
    if (to === "sim") { C.simPA(car, car.game); save(); return render(); }
    stepIn();
  }

  /* ---------- after the game ---------- */
  function finish() { const rc = C.finishGame(car); save(); Sync.changed(true); view = "recap"; render(); return rc; }
  const celeWord = (c,i=0) => ({
    "Bat flip":["The bat makes a full turn before it hits the dirt.", "A flick of the wrist and a long look toward the seats.", "The bat lands right on the chalk.", "The dugout gives the flip a nine.", "A kid in the front row copies the flip with a foam finger."],
    "Slow trot":["You take the scenic route around the bases.", "Plenty of time to read the scoreboard on the way home.", "The third base coach checks an imaginary watch.", "You let the noise catch up to you at second.", "The dugout starts timing your trot."],
    "Point to the sky":["One finger to the sky rounding third.", "You look up just before stepping on the plate.", "A fan points skyward with you.", "You hold that point a little longer today.", "A quiet second with your eyes on the sky."],
    "Helmet tap":["One tap on the helmet as you cross home.", "The on-deck hitter taps back.", "You tap the brim twice on the way in.", "The whole bench taps along.", "A small tap and a nod toward the stands."],
    "Dugout dance":["The dugout gets the footwork right for once.", "The bench makes room for the dance.", "The manager tries the first two steps.", "Somebody adds a spin to the routine.", "The back row is a beat behind you."]
  })[c]?.[i] || "";
  function focusDetail(k, note) {
    if (k === "rest") {
      const games = Math.min(car.injury?.games || 0, car.perks["tr-recovery"] ? 3 : 2);
      const gain = Math.round((Math.min(1,car.form+.15)-car.form)*100);
      return [games && ("Cut recovery by " + games + (games===1 ? " game" : " games")), gain && ("Form " + car.form.toFixed(2) + " → " + Math.min(1,car.form+.15).toFixed(2))].filter(Boolean).join(" · ") || "Full form. No recovery needed.";
    }
    // Use the same training math without touching the saved player.
    const preview = {...car, r:{...car.r}, dx:{...car.dx}};
    C.train(preview,k);
    const read = c => k === "lead" ? L.dev(c,k) : c.r[k];
    const reason = k === "spd" ? "Better steal odds and more triples" : note;
    return read(car).toFixed(2) + " → " + read(preview).toFixed(2) + " · " + reason;
  }
  function runLedger(g){
    const plays=(g.pas||[]).filter(p=>p.line);
    if(!plays.length)return "";
    const base={"1B":"First","2B":"Second","3B":"Third",BB:"First"};
    return `<details class="cr-box"><summary>How the runs scored · ${g.line.r} R · ${g.line.rbi} RBI</summary>
      ${plays.map(p=>{
        const start=p.started?.map((on,i)=>on?["first","second","third"][i]:"").filter(Boolean);
        const at=start?(start.length?"On "+start.join(" and "):"Bases empty"):p.extra?"Runner on second":"";
        const path=base[p.kind]?[base[p.kind],p.line.sb?"Stole second":"",p.walkoff?"Game ended":p.line.r?"Scored later":"Did not score"].filter(Boolean).join(" → "):p.kind==="HR"?"Scored on the homer":"";
        return `<p><b>Inning ${esc(p.inn)}${p.sim?" · Simulated":""}</b> · ${esc(at)}<br>
          ${esc(p.banner||p.label)} · ${esc(p.runs||0)} ${p.runs===1?"run":"runs"} · ${esc(p.line.rbi||0)} RBI
          ${path?`<br>${esc(path)}`:""}</p>`;
      }).join("")}
      <small>Later runs come from the same inning’s simulated team scoring. A run on a double play gives no RBI.</small></details>`;
  }
  function renderRecap() {
    const g = car.last, Ln = g.line, bt = g.between, bl = bt && bt.line.g ? bt.line : null, ser = g.series;
    const hl = car.news.find((n) => n.n === car.n && n.by), pr = g.promo;
    const promo = pr && pr.to ? (pr.to === "MLB" ? (pr.recall ? "Recalled: you're back in the big leagues." : "You're going to the big leagues.") : `${pr.skip ? "Skipping a level! " : ""}Promoted to ${C.LV[pr.to].name}: the ${C.affiliate(car.club, pr.to).full}.`) : null;
    const down = (pr && pr.down) || (g.option && g.option.down);
    body().innerHTML = `${head(g.won ? "Win" : "Loss", `${g.label ? g.label + " · " : ""}Final${g.extra ? ` in ${g.extra}` : ""}${g.walkoff ? " · walk-off" : ""}`)}
      <p class="cr-score"><span>${g.home ? "vs" : "at"} ${esc(g.opp)}</span> <b>${g.us}</b><span class="cr-dash">–</span><b>${g.them}</b></p>
      ${ser ? (() => { const s = car.post && car.post.series.slice().reverse().find((x) => x.a === car.club || x.b === car.club); return s ? P.octoberArt(car, s, { champ: ser.over && ser.won && s.round === 3, out: ser.over && !ser.won }) : ""; })() : ""}
      ${ser ? `<p class="cr-promo${ser.over && !ser.won ? " is-out" : ""}">${esc(ser.name)}: ${ser.over ? (ser.won ? `you win it, ${ser.wa}-${ser.wb}` : `eliminated, ${ser.wa}-${ser.wb}`) : ser.wa === ser.wb ? `tied ${ser.wa}-${ser.wb}` : ser.wa > ser.wb ? `you lead ${ser.wa}-${ser.wb}` : `you trail ${ser.wa}-${ser.wb}`}</p>` : ""}
      <p class="cr-season"><b>You:</b> ${esc(P.lineWord(Ln))}</p>
      ${hl ? `<p class="cr-headline">${esc(hl.t)}<small>${esc(L.REPORTERS[hl.by] ? L.REPORTERS[hl.by].name : "")}</small></p>` : ""}
      ${(g.miles || []).map((x) => `<p class="cr-promo">Milestone: ${esc(x)}</p>`).join("")}
      <p class="cr-quote">${esc(g.scouts)}</p>
      ${Ln.hr ? `<p class="cr-note">${esc(celeWord(car.p.celebrate,g.celeIndex))}</p>` : ""}
      ${(g.daily || []).map((d) => `<p class="cr-promo">Daily goal done: ${esc(d.t)} (${esc(d.rw.t)})</p>`).join("")}
      ${bl ? `<p class="cr-note">Over the next ${bl.g === 1 ? "game" : `${bl.g} games`} (simulated): ${esc(P.lineWord(bl))}. The team went ${bt.w}-${bt.l}.</p>` : ""}
      ${runLedger(g)}
      ${boxes(car.boxLog?.slice(0,1+(bt?.boxes?.length || 0)))}
      ${promo ? `<p class="cr-promo">${esc(promo)}</p>` : ""}
      ${down ? `<p class="cr-warn">Sent down to ${esc(C.LV[down].name)} to get right. Promotion readiness starts fresh there.</p>` : ""}
      ${g.deal ? `<p class="cr-warn">Traded to the ${esc(P.clubFull(g.deal.to))}.</p>` : ""}
      ${pr && pr.stay && car.ready ? `<p class="cr-note">Promotion readiness: ${car.ready.pct}%${car.ready.hist.length > 1 ? (car.ready.pct === car.ready.hist[car.ready.hist.length - 2] ? " (no change)" : ` (${car.ready.pct > car.ready.hist[car.ready.hist.length - 2] ? "up" : "down"} from ${car.ready.hist[car.ready.hist.length - 2]}%)`) : ""}.</p>` : ""}
      ${g.drill?para(g.drill):""}${g.drill || C.next(car).k !== "schedule" ? `<button type="button" class="dg-cta" data-a="go">Continue</button>` : `<h3 class="cr-h3">Choose one training session</h3><p class="cr-note">Apply the change now. Skill gains carry forward. Batting ratings affect simulated at-bats. You still control every swing you play.</p>
      <div class="cr-grid2" role="group">${C.TRAIN.filter(([k]) => !(k === "lead" && car.level === "COL")).map(([k, n, note]) => C.maxed(car, k) ? `<button type="button" class="cr-opt" disabled aria-disabled="true"><b>${n} · Maxed</b><small>At your ceiling of ${Math.round(car.cap[k])}. Training it adds nothing.</small></button>` : `<button type="button" class="cr-opt" data-a="train" data-v="${k}"><b>${n}</b><small>${esc(focusDetail(k,note))}</small></button>`).join("")}</div>`}`;
    const h = $("crH"); if (h) h.focus({ preventScroll: true });
  }
  // sim featured games until something worth stopping for: a choice, an offer, a move, the end of the season
  function simAhead() {
    let n = 0; const tot = C.blank(); let w = 0, why = "";
    while (n < 6) {
      const nx = C.next(car); if (nx.k !== "schedule" || car.stage === "post") break;
      const next = C.preview(car), reason=C.spotlight(car,next);
      if (reason) { why = reason; break; }
      const g = C.startGame(car); while (g.i < C.PAS) C.simPA(car, g);
      const rc = C.finishGame(car); n++; C.add(tot, rc.line); if (rc.won) w++;
      if(!car.last.drill) C.train(car, ["con", "pow", "eye"][car.n % 3]);
      if (rc.promo && (rc.promo.to || rc.promo.down)) { why = rc.promo.to ? `Promoted to ${C.LV[rc.promo.to].name}.` : `Sent down to ${C.LV[rc.promo.down].name}.`; break; }
      if (rc.deal) { why = `Traded to the ${P.clubFull(rc.deal.to)}.`; break; }
      if (rc.option) { why = "Sent down to Triple-A."; break; }
      if (rc.line.hr >= 2 || rc.walkoff) { why = rc.walkoff ? "A walk-off!" : "A two-homer game."; break; }
    }
    note = n ? `Simmed ${n} featured game${n > 1 ? "s" : ""} (${w}-${n - w}): ${P.lineWord(tot)}. ${why}` : "";
    save(); view = null; render();
  }

  /* ---------- the story's choices, and offers ---------- */
  /* ---------- pictures (career-art.js): a scene under the heading, and the people a story names ---------- */
  const ART = self.DingersCareerArt;
  function colors() { const t = P.lookOf(P.myTeam(car)) || {}; return { a: A.fillOf(t.a || "#1d3f8f"), b: t.b || "#e8b23a", short: (t.tag || t.id || "").slice(0, 4) }; }
  function paint(id, title, kind) {
    if (!ART) return; const hd = body().querySelector(".cr-head"); if (!hd || body().querySelector(".cr-art")) return;
    if (car.level === "R" && (kind || (ART.kindFor && ART.kindFor(id, title))) === "city") kind = "ballpark"; // a complex-league game is played on a back field, not downtown
    const c = colors(); hd.insertAdjacentHTML("afterend", ART.scene({ id, title, kind, a: c.a, b: c.b, short: c.short, seed: car.seed, size: parkSize(), light: car.level === "R" ? "day" : undefined }));
  }
  // how big the drawn ballpark is: the level you're at, plus a little more for each big league season
  function parkSize() { const base = { COL: 0.05, R: 0, A: 0.2, "A+": 0.3, AA: 0.45, AAA: 0.6, MLB: 0.8 }[car.level]; return Math.min(1, (base == null ? 0.8 : base) + (car.level === "MLB" ? Math.min(0.2, (car.svc || 0) * 0.025) : 0)); }
  // dress for a face: staff and teammates wear your cap, the agent a suit, the reporter a press badge
  const DRESS = { agent: "suit", skeptic: "press", roomie: "cap", coach: "cap", colMate: "cap", mentee: "cap" };
  function faceOf(k, x) { const c = colors(); return ART ? ART.face(x.name, { dress: DRESS[k] || "plain", a: c.a, b: c.b, gray: k === "me" && car.age >= 35 }) : ""; }
  function castIn(text) {
    const Pp = L.people(car), out = [];
    for (const k of Object.keys(Pp)) { const x = Pp[k]; if (x && x.name && text.includes(x.name)) out.push([k, x]); }
    if (car.rival && text.includes(car.rival.name)) out.push(["rival", { name: car.rival.name, role: "Draft-class rival", rel: car.rival.rel, notes: [] }]);
    if (!out.length) return "";
    return `<ul class="cr-cast" aria-label="Who's in this story">${out.map(([k, x]) => { const a = k === "ace" && x.h2h ? x.h2h : null, last = (x.notes || [])[0];
      return `<li>${faceOf(k, x)}<span><b>${esc(x.name)}</b><small>${esc(x.role)} · ${esc(L.relWord(x.rel || 0))}${a && a.ab ? ` · you're ${a.h} for ${a.ab} against him` : ""}${k === "roomie" && x.quirk ? ` · ${esc(x.quirk)}` : ""}</small>${last ? `<small class="cr-memo">${esc(last.t)} (${last.y})</small>` : ""}</span></li>`; }).join("")}</ul>`;
  }
  /* ---------- the rival ace's baseball card: shown before every game he starts ---------- */
  const PITCH = { FF: "Fastball", SI: "Sinker", CT: "Cutter", SL: "Slider", CU: "Curve", CH: "Changeup", SP: "Splitter" };
  function rivalCard(arm) {
    const a = L.people(car).ace, h = a.h2h || {}, mix = Object.entries(arm.mix || {}).sort((x, y) => y[1] - x[1]);
    const avg = h.ab ? (h.h / h.ab).toFixed(3).replace(/^0/, "") : "";
    const last = (a.notes || [])[0], cap = colors();
    const face = ART ? ART.face(a.name, { dress: "cap", a: A.fillOf("#3a3f4c"), b: "#c9ced8" }) : "";
    return `<article class="cr-rcard" aria-label="Rival card: ${esc(arm.name)}" style="--rc-a:${cap.a};--rc-b:${cap.b}">
      <header class="cr-rcard-top">${face}<div><p class="cr-rcard-kick">Rival · ${arm.ph}HP · ${esc(arm.kind)}</p><h4 class="cr-rcard-name">${esc(arm.name)}</h4><p class="cr-rcard-sub">Up to ${arm.velo + 1} mph${a.meet || h.pa ? ` · meeting ${(a.meet || 1) + 1}` : " · first meeting"}</p></div></header>
      <ul class="cr-rcard-mix" aria-label="Pitch mix">${mix.map(([k, v]) => `<li><span>${esc(PITCH[k] || k)}</span><b>${v}%</b><i aria-hidden="true" style="width:${v}%"></i></li>`).join("")}</ul>
      <dl class="cr-rcard-h2h"><div><dt>You vs him</dt><dd>${h.ab ? `${h.h} for ${h.ab}` : h.pa ? `${h.pa} PA, no at-bats` : "Never faced"}</dd></div>${avg ? `<div><dt>Avg</dt><dd>${avg}</dd></div>` : ""}<div><dt>HR</dt><dd>${h.hr || 0}</dd></div><div><dt>K</dt><dd>${h.k || 0}</dd></div><div><dt>BB</dt><dd>${h.bb || 0}</dd></div></dl>
      ${last ? `<p class="cr-rcard-note">${esc(last.t)} <small>(${last.y})</small></p>` : ""}
    </article>`;
  }
  /* ---------- what a decision did: one card, right after you choose ---------- */
  function snap(c) {
    const P2 = c.people || {}, rel = {};
    for (const k of Object.keys(P2)) if (P2[k] && P2[k].rel != null) rel[k] = { v: P2[k].rel, name: P2[k].name, role: P2[k].role };
    if (c.rival && c.rival.rel != null) rel.rival = { v: c.rival.rel, name: c.rival.name, role: "Draft-class rival" };
    return { tx0: (c.tx || [])[0] || null, fans: c.fans, cash: c.cash, chem: c.chem, trust: c.trust, form: c.form, rep: c.rep || 0, lead: L.dev(c, "lead"), rel, top: c.news[0] || null, mentee: P2.mentee ? P2.mentee.prog : null };
  }
  function outcome(was, title, pickT) {
    const now = snap(car), lines = [];
    for (const n of car.news) { if (n === was.top) break; lines.push(n.t); if (lines.length >= 3) break; }
    const moved = [], d = (a, b) => Math.round((a - b) * 10) / 10;
    const fans = d(now.fans, was.fans); if (Math.abs(fans) >= 1) moved.push([fans > 0, `Fans ${fans > 0 ? "+" : "−"}${Math.abs(Math.round(fans))}`]);
    // a daily goal this answer finished pays on its own line, so a cost never reads as a gain
    let goal = 0; for (const e of car.tx || []) { if (e === was.tx0) break; if (/^Daily goal: /.test(e.t)) goal += e.amt; }
    const cash = now.cash - was.cash - goal; if (cash) moved.push([cash > 0, `${cash > 0 ? "+" : "−"}${C.money(Math.abs(cash))}`]);
    if (goal) moved.push([true, `Daily goal done: +${C.money(goal)}`]);
    if (now.chem !== was.chem) moved.push([now.chem > was.chem, `Clubhouse ${now.chem > was.chem ? "warmer" : "cooler"}`]);
    if (now.trust !== was.trust) moved.push([now.trust > was.trust, `${car.level === "COL" ? "Coach" : "Manager"} trust ${now.trust > was.trust ? "up" : "down"}`]);
    if (Math.abs(now.form - was.form) >= 0.02) moved.push([now.form > was.form, `Confidence ${now.form > was.form ? "up" : "down"}`]);
    if (Math.abs(now.rep - was.rep) >= 1) moved.push([now.rep > was.rep, `Scout reputation ${now.rep > was.rep ? "up" : "down"}`]);
    if (now.lead - was.lead >= 0.5) moved.push([true, "Leadership up"]);
    for (const k of Object.keys(now.rel)) { const a = now.rel[k], b = was.rel[k]; const dv = a.v - (b ? b.v : 0); if (b && Math.abs(dv) >= 2) moved.push([dv > 0, `${a.name}: ${dv > 0 ? "closer" : "cooler"}`]); else if (!b) moved.push([true, `New: ${a.name}, ${a.role.toLowerCase()}`]); }
    if (now.mentee != null && was.mentee != null && now.mentee > was.mentee) moved.push([true, "Your prospect: progress"]);
    if (!lines.length && !moved.length) return null;
    return { title, pickT, lines, moved, id: was.id };
  }
  function renderResult() {
    const r = result;
    body().innerHTML = `${head(r.title, "What happened")}
      ${r.pickT ? `<p class="cr-note">You chose: <b>${esc(r.pickT)}</b></p>` : ""}
      ${r.lines.map((t, i) => `<p class="${i ? "cr-note" : "cr-lead"}">${esc(t)}</p>`).join("")}
      ${r.moved.length ? `<ul class="cr-moved" aria-label="What changed">${r.moved.map(([up, t]) => `<li class="${up ? "is-up" : "is-down"}"><span aria-hidden="true">${up ? "▲" : "▼"}</span> ${esc(t)}</li>`).join("")}</ul>` : ""}
      <button type="button" class="dg-cta" data-a="resultOk">Continue</button>`;
    paint(r.id || "result", r.title, r.art);
    const h = $("crH"); if (h) h.focus({ preventScroll: true });
  }
  // a line for the booth on an at-bat you played, and the spot it happened in (app.js asks for both; neither changes a pitch)
  const spot = (g) => ({ inning: g.sc.inn, us: g.sc.us, them: g.sc.them, outs: g.sc.outs, runners: g.sc.runners || [], bi: 0, pa: g.log.length });
  function booth(g, out, used) {
    const B = self.DingersBooth, sc = g.sc, r = out.res, who = lastName(car.p.name), f = C.TIES.find(car, { name: sc.pitcher }), seed = `${g.key}|${g.log.length}`, hit = ["1B", "2B", "3B", "HR"].includes(r.kind), big = car.level === "MLB";
    const first = car.level !== "COL" && r.kind === "HR" && !car.book.some((m) => m.id === "proHR") ? "First pro home run" : big && r.kind === "HR" && !car.book.some((m) => m.id === "mlbHR") ? "First big league home run" : big && hit && !car.book.some((m) => m.id === "mlbHit") ? "First big league hit" : "";
    if (first) return B.line("cFirst", { who, what: first }, seed, used); if (f && f.st === "on" && (r.kind === "HR" || r.kind === "K")) return B.line("cRival", { who, arm: lastName(sc.pitcher), h2h: `Before tonight: ${C.TIES.line(f)}` }, seed, used);
    if (r.kind === "HR" && !r.walkoff && (r.runs || 0) < 4 && car.season.stats.hr >= 4) { const now = car.game ? car.game.pas.filter((p) => p.kind === "HR").length : 0; return B.line("cHr", { who, dist: r.dist, n: car.season.stats.hr + now + 1 }, seed, used); }
    return B.call(spot(g), r, { mine: true, who: car.p.name, arm: sc.pitcher, us: (car.crewInfo || {}).name || "the club", them: car.game ? car.game.opp.mlb ? TM.byId[car.game.opp.club].name : car.game.opp.name || car.game.opp.full : "them", before: [sc.us, sc.them], after: [sc.us + (r.runs || 0), sc.them], key: g.key }, used);
  }
  // a short explanation, once, where it helps. Never for someone who's been at this for a while
  let tipNow = "";
  function hint(ids) {
    const B = self.DingersBooth, seen = Array.isArray(prefs.tips) ? prefs.tips : (prefs.tips = []); if (car.seasons.length > 6) return "";
    const id = ids.find((x) => x === tipNow) || ids.find((x) => !seen.includes(x)), T = id && B.TIPS[id]; if (!T) return "";
    if (!seen.includes(id)) { seen.push(id); put(LSP, JSON.stringify(prefs)); } tipNow = id; return `<p class="cr-note cr-hint"><b>${esc(T[0])}.</b> ${esc(T[1])}</p>`;
  }
  const TIPS_FOR = () => ({ home: car.level === "COL" ? [] : car.level === "MLB" ? ["objectives", "awards"] : ["progress", "objectives"], player: car.level === "COL" ? ["skills"] : ["skills", "specialty"], club: car.level === "COL" ? [] : C.TIES.active(car).length ? ["rivalry", "trust", "chemistry"] : ["trust", "chemistry"] })[tab] || [];
  function renderChoice(ev) {
    if (ev.cross) return renderCross(ev);
    body().innerHTML = `${head(ev.title, self.DingersCareerRooms.kick(ev))}
      <p class="cr-lead">${esc(ev.text)}</p>
      ${castIn(ev.text)}
      ${ev.story ? chips() : ""}
      <div class="cr-list">${ev.choices.map(([k, l, nt]) => `<button type="button" class="cr-opt" data-a="choose" data-id="${ev.id}" data-v="${k}"><b>${esc(l)}</b><small>${esc(nt)}</small></button>`).join("")}</div>`;
    paint(ev.id, ev.title);
  }
  // a crossroads (career-crossroads.js): a short scene, then the question asked over the place it happens
  function renderCross(ev) {
    if (!ev.seen) { ev.seen = 1; save(); if (prefs.scenes !== "short") return playScene(C.X.intro(car, ev)); }
    const words = prefs.scenes === "short" ? `${C.X.intro(car, ev).cards.map((c) => c[3]).join(" ")} ${ev.text}` : ev.text; // with cutscenes off, the setup is told instead of shown
    const opts = `<div class="cr-list">${ev.choices.map(([k, l, nt]) => `<button type="button" class="cr-opt" data-a="choose" data-id="${ev.id}" data-v="${k}"><b>${esc(l)}</b><small>${esc(nt)}</small></button>`).join("")}</div>`;
    if (A.hasStage) {
      A.shot("set", placeFor("cross", 0, C.X.ask(ev))); $("career").classList.add("is-scene"); boardKey = "";
      body().innerHTML = `<div class="cr-scene is-ask" role="group" aria-labelledby="crH"><p class="cr-scene-kick">Crossroads</p><h2 class="cr-scene-big" id="crH" tabindex="-1">${esc(ev.title)}</h2><p class="cr-scene-txt">${esc(words)}</p>${opts}</div>`;
    } else { body().innerHTML = `${head(ev.title, "Crossroads")}<p class="cr-lead">${esc(words)}</p>${opts}`; paint(ev.id, ev.title, C.X.intro(car, ev).art); }
    $("crH").focus({ preventScroll: true });
  }
  const yrs = (n) => `${n} year${n === 1 ? "" : "s"}`;
  function compareOffers(list){
    if(list.length<2) return "";
    const total=o=>o.salary*o.years+(o.bonus||0);
    const top=Math.max(...list.map(total)), annual=Math.max(...list.map(o=>o.salary));
    return `<section class="cr-compare"><h3 class="cr-h3">Compare offers</h3>
      <table><thead><tr><th>Club</th><th>Annual</th><th>Years</th><th>Total</th></tr></thead><tbody>
      ${list.map(o=>`<tr><th scope="row">${esc(o.club)}</th><td>${o.salary===annual?"★ ":""}${C.money(o.salary)}</td><td>${esc(o.years)}</td><td>${total(o)===top?"★ ":""}${C.money(total(o))}</td></tr>`).join("")}
      </tbody></table><small>★ Highest in this column. Totals include signing bonuses.</small></section>`;
  }
  function offerCard(o, i) {
    const tot = o.salary * o.years + (o.bonus || 0);
    return `<li class="cr-deal${o.rec ? " is-rec" : ""}"><p class="cr-deal-club">${esc(P.clubFull(o.club))}${o.home ? " <small>your club</small>" : ""}${o.tag ? ` <small class="cr-tag">${esc(o.tag)}</small>` : ""}</p>
      <p class="cr-deal-money">${C.money(o.salary)} a year · ${yrs(o.years)}</p>
      <ul class="cr-list-plain"><li>Guaranteed · ${C.money(tot)}${o.bonus ? `, including a signing bonus of ${C.money(o.bonus)}` : ""}</li>${i!=null?`<li>${o.big?"Large market · wider sponsor exposure":"Local market · community visibility"} · ${o.home?"Stay with your clubhouse":"New clubhouse"}</li>`:""}<li>Role review at your first featured MLB game under this deal</li>${o.role ? `<li>Role: ${esc(o.role)}</li>` : ""}${o.comp ? `<li>Chances to win: ${esc(o.comp)}</li>` : ""}${(o.inc || []).length ? `<li>Bonuses: ${o.inc.map((x) => `${esc(x.t)} ${C.money(x.pay)}`).join(", ")}</li>` : ""}</ul>
      ${L.clauses(o).length ? `<ul class="cr-list-plain">${L.clauses(o).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${o.rec ? `<p class="cr-quote">${esc(L.people(car).agent.name)}: "${esc(o.rec)}"</p>` : ""}
      ${o.counter?para("Revised offer · Signing bonus converted to salary"):i!=null&&o.kind==="fa"&&o.bonus>0&&!car.offers?.some(x=>x.counter)?`<button type="button" class="dg-btn" data-a="counterFA" data-v="${i}">Counter · ${C.money(Math.round(o.salary*1.05))}/year, no bonus</button>`:""}
      ${i != null ? `<button type="button" class="dg-cta" data-a="offer" data-v="${i}">Sign with the ${esc(TM.byId[o.club].name)}</button>` : ""}</li>`;
  }
  const WHY_OUT = { mlb: "The hits stopped coming, and the club needs the roster spot.", aaa: "A quiet year in Triple-A, and the club is moving on.", minors: "The climb has stalled, and the club wants to look at younger players." }; // career.js, releaseCheck
  function renderOffers(nx) {
    const o = nx.list[0], ag = L.people(car).agent.name;
    if (nx.kind === "spons") return void (body().innerHTML = `${head(o.brand, "Sponsorship offer")}
      <p class="cr-lead">${esc(o.brand)} (${esc(o.what.toLowerCase())}) wants you: ${C.money(o.pay)} a season ${o.life ? "for as long as you play" : `for ${yrs(o.years)}`}.</p>
      <p class="cr-quote">“${esc(L.CAMPAIGNS[o.id]?.[0] || "Let’s work together.")}”</p>
      ${L.CAMPAIGNS[o.id]&&!car.flags["campaign-"+o.id]?para("Launch challenge · Add four regular-season hits in five featured games before the deal ends. Simulated hits count. Earn a scrapbook feature. Your pay is guaranteed."):""}
      ${hint(["sponsors"])}${self.DingersCareerRooms.pitch(car, o)}
      ${o.gear ? `<p class="cr-note">Their gear comes with the deal: you'd wear it, in place of anything you bought that does the same job.</p>` : ""}
      <p class="cr-quote">${esc(ag)}: "${o.pay >= 100000 ? "This is real money. Take it." : "Small, but it's a start. Could push for a little more."}"</p>
      <div class="cr-list"><button type="button" class="cr-opt" data-a="offer" data-v="yes"><b>Sign it</b><small>${C.money(o.pay)} a season</small></button>
      <button type="button" class="cr-opt" data-a="offer" data-v="haggle"><b>Ask for more</b><small>Maybe 25% more. Maybe they walk</small></button>
      <button type="button" class="cr-opt" data-a="offer" data-v="no"><b>Turn it down</b><small>Keep your name off it</small></button></div>`);
    if (nx.kind === "arb") return void (body().innerHTML = `${head("Arbitration", `${car.year} winter · ${car.svc} big league seasons`)}
      <p class="cr-lead">The club offers ${C.money(o.salary)} for next season. You've asked for ${C.money(o.ask)}. Settle, or let an arbitrator pick one number or the other.</p>
      <p class="cr-quote">${esc(ag)}: "${esc(o.rec)}"</p>
      <div class="cr-list"><button type="button" class="cr-opt" data-a="offer" data-v="take"><b>Take the club's number</b><small>${C.money(o.salary)}, no hard feelings</small></button>
      <button type="button" class="cr-opt" data-a="offer" data-v="hearing"><b>Go to a hearing</b><small>${C.money(o.ask)} or ${C.money(o.salary)}. The front office will remember</small></button></div>`);
    if (nx.kind === "ext") return void (body().innerHTML = `${head("A contract extension", `${car.year} winter`)}
      <p class="cr-lead">The ${esc(TM.byId[o.club].name)} want to lock you up before free agency.</p><ul class="cr-deals">${offerCard(o)}</ul>
      <div class="cr-list"><button type="button" class="cr-opt" data-a="offer" data-v="yes"><b>Sign the extension</b><small>Security, and a bonus now</small></button>
      <button type="button" class="cr-opt" data-a="offer" data-v="haggle"><b>Push for 10% more</b><small>They might say yes. They might walk away</small></button>
      <button type="button" class="cr-opt" data-a="offer" data-v="no"><b>Bet on yourself</b><small>Play it out and see what the market says</small></button></div>`);
    if (nx.kind === "fa") return void (body().innerHTML = `${head("Free agency", `${car.year} winter · ${nx.list.length} offers`)}
      <p class="cr-lead">You're a free agent. ${esc(ag)} has the offers lined up. Money, years, your role and a chance to win: you choose.</p>
      ${compareOffers(nx.list)}
      <ul class="cr-deals">${nx.list.map((x, i) => offerCard(x, i)).join("")}</ul>`);
    if (nx.kind === "rel") return void (body().innerHTML = `${head("Released", `${car.year} · age ${car.age}`)}
      <p class="cr-lead">${WHY_OUT[o.why] || "The club needs the roster spot."} ${o.clubs.length ? `${esc(ag)} has found ${o.clubs.length === 1 ? "one club" : "two clubs"} willing to give you a minor league deal at ${esc(C.LV[o.level].name)}.` : "Nobody's calling."}</p>
      <div class="cr-list">${o.clubs.map((c, i) => `<button type="button" class="cr-opt" data-a="offer" data-v="${i}"><b>Sign with the ${esc(c.full)}</b><small>A minor league deal with the ${esc(c.team)}. Earn your way back</small></button>`).join("")}
      <button type="button" class="cr-opt" data-a="offer" data-v="retire"><b>Retire</b><small>Hang them up. Your career goes in the book</small></button></div>`);
    body().innerHTML = `${head("Offers", "Winter")}<button type="button" class="dg-cta" data-a="hub">Back</button>`;
  }

  /* ---------- the season's end, October, the winter, retirement ---------- */
  function renderSeasonEnd() {
    const se = car.season, mlb = car.level === "MLB", line = mlb ? se.byLevel.MLB || C.blank() : se.stats, s = C.slash(line);
    const record = car.league ? W.byId(car.league,car.league.us) || se : se;
    const r = mlb && car.league ? W.race(car.league) : null;
    body().innerHTML = `${head(mlb ? "The regular season is over" : "Season over", `${se.year} · ${esc(se.team)}`)}
      <p class="cr-season">${P.pct(s.avg)} AVG · ${P.pct(s.ops)} OPS · ${line.hr} HR · ${line.rbi} RBI · ${line.g} ${line.g === 1 ? "game" : "games"}</p>
      ${C.review(car)?`<article class="cr-paper-extra"><b>The Diamond Dispatch · ${esc(se.year)}</b><h3>${esc(car.p.name)} in review</h3><p>${esc(C.review(car))}</p></article>`:""}
      <p class="cr-note">Team record: ${record.w}-${record.l}.${r ? (r.in ? ` You're in: the No. ${r.seed} seed.` : " Not enough to make the playoffs.") : " Over the winter you'll grow a little, most of all while you're young."}</p>
      ${mlb ? "" : winterBox()}
      ${C.Y.film(car) ? `<button type="button" class="dg-btn" data-a="film">Watch your season</button>` : `<p class="cr-note cr-nofilm"><b>No season film this year.</b> It takes five featured games to cut one, and you played ${se.played}. Next season starts a new reel.</p>`}
      <button type="button" class="dg-cta" data-a="nextSeason">${mlb ? (r && r.in ? "On to October" : "On to the winter") : `On to ${se.year + 1}`}</button>`;
  }
  function renderPostEnd() {
    const P0 = car.post, won = P0 && P0.champ === car.club, pl = car.season.postLine || C.blank();
    const last = P0 && P0.series.slice().reverse().find((x) => x.a === car.club || x.b === car.club);
    body().innerHTML = `${head(won ? "World champions" : "October's over", `${car.year} postseason`)}
      ${P.octoberArt(car, last, { champ: won, out: !won, title: won ? `${car.year} champions` : `${car.year} postseason` })}
      <p class="cr-lead">${won ? `The ${esc(P.clubFull(car.club))} win the World Series.` : P0 && P0.champ ? `The ${esc(P.clubFull(P0.champ))} won it all this year.` : "The season's done."}</p>
      <p class="cr-season">You in October: ${esc(P.lineWord(pl))}</p>
      ${P.postPath(car)}
      ${octoberFilm() ? `<button type="button" class="dg-btn" data-a="october">Watch your October</button>` : `<p class="cr-note cr-nofilm">This save has no October games of yours to replay.</p>`}
      <button type="button" class="dg-cta" data-a="postEnd">On to the winter</button>`;
  }
  // the club's winter, as a box: lineup changes (out, then in), the pitching staff, and the outlook
  function winterBox() {
    const w = car.winterMoves; if (!w || w.year !== car.year) return "";
    const mine = w.club === car.club, minors = car.level !== "MLB";
    return `<section class="cr-box"><h3 class="cr-h3">${mine ? "" : "Your old club, "}the ${esc(w.full)} this winter</h3>
      ${minors ? `<p class="cr-note">The big league club you're working toward.</p>` : ""}
      <h4 class="cr-h4">The lineup</h4><ul class="cr-moves">${w.moves.map((m) => `<li><span class="is-out">Out</span>${esc(m.out)}</li><li><span class="is-in">In</span>${esc(m.in)}</li>`).join("")}</ul>
      <h4 class="cr-h4">The pitching staff</h4><ul class="cr-moves">${w.staff.map((x) => `<li><span class="is-in">Staff</span>${esc(x)}</li>`).join("")}</ul>
      ${w.outlook ? `<p class="cr-note">${esc(w.outlook)}</p>` : ""}</section>`;
  }
  function renderWinter() {
    const last = car.seasons[car.seasons.length - 1] || {}, m = last.byLevel && last.byLevel.MLB ? last.byLevel.MLB : last.stats || C.blank(), s = C.slash(m), c = car.contract;
    const can = C.canRetire(car), must = C.mustRetire(car);
    body().innerHTML = `${head("The winter", `${car.year} offseason · age ${car.age}`)}
      ${last.review ? `<p class="cr-quote">${esc(last.review)}</p>` : ""}
      <p class="cr-season">${car.year}: ${P.pct(s.avg)} AVG · ${P.pct(s.ops)} OPS · ${m.hr} HR · ${m.rbi} RBI</p>
      <p class="cr-note">${c ? `Under contract with the ${esc(P.clubFull(c.club))}: ${C.money(c.salary)} a year, ${c.left} year${c.left === 1 ? "" : "s"} left.` : ""} ${car.svc} big league season${car.svc === 1 ? "" : "s"} in the books.</p>
      ${winterBox()}
      ${car.age >= 32 ? `<p class="cr-note">${car.age >= 36 ? "The body takes longer to bounce back now. Every season could be the last." : "Your thirties: the legs go first, the eye stays sharp."}</p>` : ""}
      ${must ? `<p class="cr-warn">It's time. ${car.age >= 42 ? `No club will offer a contract at ${car.age}.` : `${esc(L.people(car).agent.name)} made the calls. Nobody's offering a contract this winter.`}</p>` : `<button type="button" class="dg-cta" data-a="newYear">Start the ${car.year + 1} season</button>`}
      ${can || must ? `<button type="button" class="dg-btn" data-a="retireAsk">Retire</button>` : `<p class="cr-note">You can retire after three big league seasons, or at 35.</p>`}
      ${ui.retireAsk ? `<div class="cr-box is-gold"><p class="cr-lead">Retire now? Your career ends here, and the Hall of Fame vote follows. This can't be undone (your backup keeps the save as it was).</p><button type="button" class="dg-cta" data-a="retire">Yes, retire</button><button type="button" class="dg-btn" data-a="retireNo">Not yet</button></div>` : ""}`;
  }
  const tabBar = () => `<div class="dg-tabs cr-tabs" role="tablist" aria-label="Career">${TABS.map(([k, l]) => `<button type="button" role="tab" id="crTab-${k}" aria-controls="crPane" data-tab="${k}" aria-selected="${tab === k}"${tab === k ? "" : ' tabindex="-1"'}>${l}</button>`).join("")}</div>`;
  function retrospective(){
    const memories=car.book||[], first=memories.find(m=>m.id==="mlbHit") || memories.find(m=>m.id==="proHit");
    const best=car.seasons.filter(se=>se.byLevel?.MLB?.g).sort((a,b)=>b.byLevel.MLB.hr-a.byLevel.MLB.hr)[0];
    const title=memories.find(m=>m.kind==="champ"), last=car.last;
    const rows=[first&&[first.title,first.head],best&&["Most MLB homers in a season",best.year+" · "+best.byLevel.MLB.hr+" HR · "+best.byLevel.MLB.rbi+" RBI"],
      title&&[title.title,title.head],last?.line&&["Last featured game",last.opp+" · "+last.line.h+" for "+last.line.ab+" · "+last.us+"–"+last.them]];
    return `<section class="cr-box is-gold"><h3 class="cr-h3">#${esc(car.p.num)} · ${esc(car.p.name)}</h3>
      ${rows.filter(Boolean).map(([title,text])=>`<p class="cr-note"><b>${esc(title)}</b><br>${esc(text)}</p>`).join("")}
      <button class="dg-btn" type="button" data-a="saveFile">Download this career</button></section>`;
  }
  function renderRetired() {
    const R = car.retired, h = R.hof, summary = C.tally(car), m = summary.line, s = C.slash(m), teams = R.teams.map((x) => P.clubFull(x));
    const listed = teams.length > 1 ? `${teams.slice(0, -1).join(", the ")} and the ${teams[teams.length - 1]}` : teams[0] || "";
    body().innerHTML = `${head(car.p.name, `Retired ${R.year} · age ${R.age}`)}
      ${tab === "home" ? `<p class="cr-lead">${car.debut ? `${car.svc} big league season${car.svc === 1 ? "" : "s"} with the ${esc(listed)}.` : `${summary.seasons} professional season${summary.seasons === 1 ? "" : "s"} in the ${esc(listed)} ${teams.length === 1 ? "system" : "systems"}. You climbed as high as ${esc(C.LV[C.topLevel(car)].name)}, further than nearly everyone who ever picked up a bat.`}</p>
      <p class="cr-season">${car.debut ? "Majors" : "Pro career"}: ${P.pct(s.avg)} AVG · ${P.pct(s.ops)} OPS · ${m.h} H · ${m.hr} HR · ${m.rbi} RBI</p>
      <p class="cr-note">${car.awards.length} award${car.awards.length === 1 ? "" : "s"}, ${car.titles || 0} title${car.titles === 1 ? "" : "s"}, ${ST.TROPHIES.filter(([k]) => car.trophies[k]).length} trophies, ${car.book.length} memories.</p>
      ${!car.debut ? "" : `<section class="cr-box${h.inducted ? " is-gold" : ""}"><h3 class="cr-h3">Hall of Fame <small>${h.score} of ${h.need} needed</small></h3>
        <p class="cr-big">${h.inducted ? (h.first ? "Elected on the first ballot" : "Elected") : h.eligible ? "Not elected" : "Not eligible (it takes 10 big league seasons)"}</p>
        ${(h.ballot || []).length ? `<ol class="cr-list-plain cr-ballot">${h.ballot.map((b, i) => `<li>Ballot ${i + 1}${b.y ? `, ${b.y}` : ""}: <b>${b.pct}%</b>${b.pct >= 75 ? " · elected" : i === h.ballot.length - 1 && b.pct < 5 ? " · off the ballot" : ""}</li>`).join("")}</ol><p class="cr-note">75% of the writers' vote gets you in. Under 5% and you drop off. Ten tries at most.</p>` : ""}
        <ul class="cr-parts">${h.parts.map(([n, v, why]) => `<li><span>${esc(n)}<small>${esc(why)}</small></span><b>${v}</b></li>`).join("")}</ul></section>`}
      <button type="button" class="dg-btn" data-a="share" data-v="retire">Share your career</button>
      ${para("Career odometer · "+car.n+" featured games · "+(car.route?.miles||0).toLocaleString()+" recorded miles · "+Object.keys(car.visits||{}).length+" parks · "+(car.dailyDone||0)+" daily goal"+(car.dailyDone===1?"":"s"))}
      <button class="dg-btn" type="button" data-a="documentary">Watch your career film</button>
      ${h.ballot?.length?'<button class="dg-btn" type="button" data-a="ballot">Replay Hall voting year by year</button>':""}
      ${retrospective()}${routeLog()}${legacy()}
      <div class="cr-pane" id="crPane" role="tabpanel" aria-labelledby="crTab-home">${P.stats(car, ui)}</div>
      <button type="button" class="dg-cta" data-a="newCareer">Start a new career</button>` : ""}
      ${tabBar()}
      ${tab === "home" ? "" : `<div class="cr-pane" id="crPane" role="tabpanel" aria-labelledby="crTab-${tab}">${pane()}</div>`}`;
    portraitUp();
    body().append(body().querySelector(".cr-tabs")); // the tabs sit at the bottom, the same as in a career still being played
  }

  /* ---------- cutscenes: letterboxed cards over the ballpark, tap to go on, always skippable ---------- */
  // each card: [camera shot, small heading, big line, the words]
  const BIG = ["recruit", "draft", "call", "debut", "firstMLBHR", "champ", "retire", "hof"];
  function scenesFor(sc) {
    if(sc.id==="chapter" && sc.key?.startsWith("oct")) {
      const exit=sc.key==="octExit", then={octExit:"The room empties",octAdvance:"One for the bag",octDecider:"Win or go home",octAlive:"The chant",octWalk:"Curtain call",octWin:"Hold on to the marker"}[sc.key]||sc.title;
      return [["locker","October",sc.title,sc.a],[exit?"locker":"celebrate",exit?"After the season":"After the game",then,sc.b]];
    }
    if(sc.id==="chapter" && sc.key?.startsWith("notebook")) {
      sc.at = [[ "clubhouse", "wide", "sit", {mlb:1}],["clubhouse","face","look",{mlb:1}]];
      return [["locker","Season journal",sc.title,sc.a],["locker","From the clubhouse",sc.title,sc.b]];
    }
    if(sc.id==="chapter" && /^(aim|turn)-/.test(sc.key||"")) return [[sc.key==="aim-ring"||sc.key.startsWith("aim")?"celebrate":"locker",sc.key.startsWith("aim")?"What you played for":`${car.year} · Age ${car.age}`,sc.title,sc.a],["locker","Later",sc.title,sc.b]];
    if(sc.id==="chapter") return [["locker","Career",sc.title,sc.a],["celebrate","Afterward",sc.title,sc.b]];
    if (sc.id === "cross") return sc.cards;
    if (sc.id === "film") return sc.cards;
    if (sc.id === "duel") return sc.cards.map((c) => [c[3] === "arm" ? "reaction" : "locker", c[0], c[1], c[2]]);
    const p = car.p, nm = p.name, first = nm.split(/\s+/)[0], town = p.town || "your hometown", col = C.COL[car.college], cr = car.crew || {};
    const club = TM.byId[sc.id === "draft" ? car.draft.club : car.club], clubF = club ? `${club.city} ${club.name}`.trim() : "";
    const t = C.teamFor(car, car.level), say = (x) => `“${x}”`, PP = L.people(car);
    if (sc.id === "mile") { const N = sc.n.toLocaleString("en-US"), one = sc.stat === "hr" ? "home run" : "hit", most = sc.n >= (sc.stat === "hr" ? 500 : 3000);
      return [
        ["celebrate", `Career ${one} number ${N}`, `${N}`, `${sc.here ? `It came tonight, against the ${sc.opp}. They stopped the game and threw the ball into your dugout.` : `It came on the road while the season rolled on. Tonight is the first time the home crowd gets to say something about it.`} ${most ? "Everybody in the park knows what that number means." : "The number stays on the board for a full minute."}`],
        ["locker", "They won't sit down", "The curtain call", `${L.pv(car, { showman: "You're up the steps before anyone has to push you.", quiet: "Someone has to push you up the steps.", grinder: "You'd rather bat. The bench coach points at the steps.", clown: "You check behind you, as if they mean somebody else." })} Cap off, one turn, and back down to a row of high fives.`]]; }
    if (sc.id === "rings") return [
      ["celebrate", `Opening Day, ${car.year}`, "The banner goes up", `${sc.y} is stitched across it in letters you can read from the bleachers. One at a time, they call your names.`],
      ["locker", "In a small wooden box", "Your ring", `Your name is on one side and ${sc.y} is on the other. ${cr.mate ? `${cr.mate} has already dropped theirs twice.` : "It's heavier than it looks."} Then somebody says there's a game to play.`]];
    if (sc.id === "recruit") return [
      ["home", "Last spring", `${town}, 6:12 a.m.`, `Your phone buzzes on the nightstand. Unknown number. You almost don't answer.`],
      ["locker", "The call", `${col.name} ${col.nick}`, `${say(`This is Coach ${cr.mgr || "Hollis"}. We've watched you since you were fifteen. We've got a scholarship with your name on it.`)} Your mom is already crying in the kitchen.`],
      ["locker", "Fall", "Freshman year", `A dorm room the size of a batting cage. A roommate, ${cr.mate || "a kid from two states over"}, who ${cr.quirk || "snores"}. Down the hall: ${PP.colMate.name}, who'll be your best friend by October.`],
      ["home", "The years in between", `${car.age - 18} years later`, `Two college seasons go by in a blur of bus rides, 7 a.m. lifts and a statistics class you passed on the second try. ${PP.colMate.name} is still down the hall. You've added ${Math.round(car.p.height % 3) + 8} pounds and a better two-strike approach. You're ${car.age} now, and it's draft-eligible year.`],
      ["celebrate", "This spring", "The showcase", `Three games. ${col.prestige >= 3 ? "Every big league club will have a scout behind home plate." : col.prestige === 2 ? "A dozen big league scouts will be in the stands." : "A few scouts will make the drive. Make them glad they did."} And ${C.COL[PP.ace.school] ? C.COL[PP.ace.school].name : "a rival school"} is starting ${PP.ace.name}, the arm everyone's talking about.`]];
    if (sc.id === "draft") { const d = car.draft; return [
      ["home", `${d.year} draft`, d.round <= 3 ? "Draft night" : "Day two", `${d.round > 10 ? `${p.town ? `Your folks' front yard in ${p.town}` : "Your folks' front yard"}, half mowed` : p.town ? `A living room in ${p.town}` : "Your folks' living room"}. ${d.round <= 3 ? "Twenty-three relatives. One TV. Four kinds of dip. Your uncle has been refreshing his phone for three hours." : d.round <= 10 ? "The later rounds aren't on TV, just a voice reading names on a website. Six relatives crowd around one laptop. Your uncle reads every name out loud." : "The late rounds. No TV, no party. You're mowing the lawn when your phone rings. It's your agent."}`],
      ["celebrate", `Round ${d.round}, pick ${d.pick}`, d.round <= 3 ? "The commissioner steps up" : d.round <= 10 ? "On the conference call" : "The draft tracker refreshes", d.round <= 3 ? `${say(`With the ${A.ordinal(d.pick)} pick in the ${d.year} draft, the ${clubF} select...`)}` : d.round <= 10 ? `A league official reads the names fast, one club after another. Then: ${say(`The ${clubF} select...`)}` : `No podium, no TV. A line of text on a phone: Round ${d.round}, pick ${d.pick}, the ${clubF}...`],
      ["celebrate", "", nm.toUpperCase(), `${C.POS_NAME[p.pos]}, ${col.name}. ${d.round <= 3 ? "The room explodes. The dog knocks over the dip. Your phone gets 212 texts in four minutes." : d.round <= 10 ? "The laptop crowd screams. Your phone gets 41 texts in four minutes." : "You finish the lawn first. Then you call your mom, who already knew."}`],
      ["locker", "Later that night", "A text", `${car.rival.pick && car.rival.pick < d.pick ? `${car.rival.name} went ${d.pick - car.rival.pick} pick${d.pick - car.rival.pick === 1 ? "" : "s"} earlier. The text just says: ${say("see you up there. I'll save you a seat.")}` : `${car.rival.name} is still waiting to hear a name called. You type ${say("good luck")} and delete it four times.`}`]]; }
    if (sc.id === "bus") return [
      ["home", "Your first pro assignment", `${t.full}`, car.level === "R" ? `The complex league plays at the club's spring training fields, in the morning heat. The van to the dorms leaves at 5:40 a.m. You're the last one on. The only open seat is the one with the broken belt.` : `A bus leaves the team hotel at 5:40 a.m. You're the last one on. The only open seat is next to the bathroom.`],
      ["locker", "Hour three", "Meet the roommate", `${cr.mate} introduces himself, then explains that he ${cr.quirk}. You nod like this is normal. It is, it turns out.`],
      ["locker", "The clubhouse", `Manager ${cr.mgr}`, `He looks at you for a long time. Then: ${say(cr.line)} That's the whole meeting. The hitting coach, ${cr.coach || "an old catcher"}, hands you a bucket of balls.`],
      ["celebrate", `${t.city}`, "Welcome to the minors", `${car.level === "R" ? "A back field at the complex, a few dozen folding chairs and a radar gun on every pitch." : "Dollar hot dogs. A mascot nobody can identify. A crowd that knows every player's name."} Yours is on the scoreboard, spelled right this time.`]];
    if (sc.id === "sponsor") return [
      ["locker", PP.agent.name, sc.raised ? "They met your price" : "Ink on the contract", `${sc.brand} just wired ${C.money(sc.pay)}. ${say(L.pv(car,{grinder:"Fit it in before batting practice.",quiet:"How many people are on this set?",showman:"Do I get my own trailer?",clown:"Tell them I do my own stunts."}))}`],
      ["celebrate",sc.brand,"Take one",L.CAMPAIGNS[sc.key][1]],
      ["locker",car.p.name,"Launch week",L.pv(car,{
        grinder:"Four hits in five featured games. I wrote it across the top of the cage schedule.",
        showman:"Four hits in five featured games? Tell them to leave the cameras here.",
        quiet:"I tuck the call sheet into my bag. Four hits in five featured games.",
        clown:"Four hits in five featured games. Does hitting the microphone count?"
      })]];
    if (sc.id === "promo") {
      if (sc.to === "MLB") return [
        ["locker","The return ticket","Back to the big leagues",`${say("You know the way this time.")} The travel secretary slides a boarding pass across the desk.`],
        ["home",clubF,"A familiar seat","The equipment crew saved your spot. Someone has taped a return address label to the stool."]];
      const lv = C.LV[sc.to], [gift,view,tip] = {
        A:["Your name is crossed off the laundry list. A bus ticket is taped over it.","Under the water tower, a kid holds out a program for your autograph.","They’ll test you inside. Give your hands room."],
        "A+":["The clubhouse attendant drops a new bag at your feet. Your old one split on the last road trip.","Three red stacks rise beyond left. The factory whistle goes off during warmups.","Listen for that whistle after a homer. Don’t go fishing for it."],
        AA:["The manager opens a scouting binder. Your picture is clipped to the dinner reservation for tonight’s flight.","Fans are leaning over the warehouse railings. Somebody up there already has your number on a jersey.","That breaking ball starts at your belt and ends in the dirt. Make them bring it up."],
        AAA:["Your roommate sets two alarms for the airport and leaves a coffee by your bag.","A second deck curls around home. You can see people watching batting practice from the hotel roof.","Keep a clean shirt in your locker. When the big club calls, there’s no time to go home."]
      }[sc.to];
      return [
        ["locker",sc.mentor || "The manager","Close the door",`${gift} ${say(`You’re going to ${lv.name}.`)} ${sc.skip?"You’re skipping a whole level.":""}`],
        ["locker",C.LV[sc.from].name,"One last look",`${sc.hits!=null?sc.hits+(sc.hits===1?" hit here. ":" hits here. "):""}The only thing left in your locker is a ball signed by everyone on the team. You tuck it in your glove.`],
        ["celebrate",C.FARM_PARK[sc.to],t.full,view],
        ["locker",`Hitting coach ${cr.coach}`,"First cage session",`${say(tip)} Your new roommate, ${cr.mate}, is already warming up.`]];
    }
    if (sc.id === "demote") return [["locker", "The manager's office", `Back to ${C.LV[sc.to].name}`, `${say("It's not a punishment. Go get your swing back and you'll be right back here.")} The bus ride is quiet. Your phone buzzes: your old hitting coach, ${PP.coach ? PP.coach.name : "from rookie ball"}. ${say("Call me when you land.")}`]];
    if (sc.id === "allstar") return [["celebrate", `${car.year} All-Star Game`, sc.mlb ? "A big league All-Star" : "You're an All-Star", sc.mlb ? `A clubhouse full of players you had on posters. Your locker is between two of them. Your folks are in the front row with a sign that says ${say(`${first.toUpperCase()}!!!`)}` : `Your folks drive nine hours to watch one inning. Your dad wears a jersey with your name on it, spelled wrong. He doesn't care. Neither do you.`]];
    if (sc.id === "firstProHR") return [["celebrate", "Your first pro homer", sc.dist ? `${sc.dist} feet` : "Gone", `Off ${sc.pitcher || "a pitcher you'll never forget"}. Somebody in the bullpen caught it and handed it over with a piece of tape on it: the date, the town, the distance.`]];
    if (sc.id === "firstMLBHR") return [["celebrate", "Your first big league homer", sc.dist ? `${sc.dist} feet` : "Gone", `Against the ${sc.opp}. The dugout gives you the silent treatment for four whole seconds. Then they mob you. The fan who caught it trades it back for a signed bat and a hug.`]];
    if (sc.id === "trade") return [["locker", "6:10 a.m.", "You've been traded", `${PP.agent.name} on the phone: ${say(`It's the ${P.clubFull(sc.to)}. Flight's at noon.`)} By lunch your old locker is empty and a new jersey is hanging in a new city.`]];
    if (sc.id === "fa") return [["celebrate", "Free agency", `Welcome to the ${TM.byId[sc.to] ? TM.byId[sc.to].name : ""}`, `A press conference, a jersey held up for the cameras, and a manager who says your name right the first time.`]];
    if (sc.id === "champ") return [
      ["celebrate", "The last out", "World champions", `The ball settles into a glove and the whole dugout comes over the rail at once. Somebody's crying. It might be you.`],
      ["celebrate", "An hour later", "The clubhouse", `Plastic over every locker. ${cr.mate ? "Everybody is soaked and nobody can hear a thing." : "Everybody is soaked."} The trophy goes around the room twice before it gets to you. It's heavier than it looks.`],
      ["celebrate", "The parade", sc.mvp ? "And the World Series MVP" : "A parade", `Confetti in your hair for a week. ${p.town ? `A banner over Main Street in ${p.town}.` : "A banner over Main Street back home."} ${PP.kid ? `${PP.kid.name} is on someone's shoulders, holding a sign with your number.` : ""}`]];
    if (sc.id === "retire") return [
      !car.debut ? ["locker", "The last clubhouse", "Turning in the uniform", `No press conference, no farewell tour. You leave your spikes for the youngest player in the room, keep the cap, and shake every hand on the way out. You played this game for a living.`] :
      ["home", "One last time", "The farewell", `One last walk to home plate. The whole park on its feet. You tip your cap to every section, the way they taught you in rookie ball.`],
      ["locker", car.debut ? "The press conference" : "The parking lot", say("Thank you."), `You thank ${PP.coach ? `${PP.coach.name}, who fixed your swing in a back-field cage, ` : ""}${PP.roomie ? `${PP.roomie.name}, your first roommate, ` : ""}your family, and ${PP.skeptic.name}, who never once believed. He's in the back row. He's clapping.`], ...(C.X.taken(car).length > 1 ? [["locker", "The last one out", "The roads you took", C.X.taken(car).slice(-3).map((d) => `${d.t}: ${/[?.!”]$/.test(d.c) ? d.c : d.c + "."}`).join(" ") + " You'd do most of it again."]] : []), ...((x) => x ? [["celebrate", "What you played for", x.t, x.text]] : [])(self.DingersCareerAims?.coda(car))];
    if (sc.id === "hof") return [["locker","Acceptance speech","The first thank-you",say(`I still remember ${car.book.find(m=>m.id==="debut")?.head || "that first trip to the plate"}. ${PP.roomie?.name || PP.colMate.name}, thanks for keeping me laughing. ${PP.coach?.name || cr.coach}, thanks for opening the cage early.`)],["celebrate", `Class of ${car.retired ? car.retired.hofYear : car.year + 5}`, "The Hall of Fame", `A bronze plaque with your face on it. A speech you rewrote eleven times. A front row full of the people who got you here.`]];
    if (sc.id === "call") return [
      ["locker", "11:48 p.m.", "The phone rings", `A hotel room on the road. You're half asleep. It's the manager, and he never calls this late.`],
      ["locker", `Manager ${cr.mgr}`, "Pack a bag", `${say(`You're going up. The ${club.name} want you in the lineup tomorrow. Go.`)}`],
      ["locker",cr.mate,"Both beds are empty",`You look up. ${cr.mate} is in the hallway banging on doors. ${say("Everybody up. We’ve got a big leaguer.")}`],
      ["home", "Midnight", "Calling home", `You call ${p.town ? `home to ${p.town}` : "home"}. Nobody says actual words for about a minute. Then your mom starts booking flights for eleven people.`],
      ["celebrate", "First look",clubF,`The tunnel opens. You trace the seats all the way up to the lights. Back at ${C.FARM_PARK[car.level] || "the old park"}, you could hear one voice from the back row. Here the upper deck has its own echo.`],
      ["celebrate", club.city || club.name, "The big leagues", `A locker with ${nm.toUpperCase()} ${p.num} already over it. A clubhouse that smells like new leather. Somebody hands you a bat with your name burned into it.`]];
    if (sc.id === "debut") return [
      ["locker",clubF,"The lineup card",`The bench coach circles number ${p.num}. ${say("Grab a helmet. You’re hitting in the seventh.")} For a second you forget which hook you put it on.`],
      ["celebrate", "Seventh inning", "Your big league debut", `Your family is in section 112. They have a sign. The sign has glitter on it. You can see it from the dugout.`],
      ["locker","On deck","One more breath",L.pv(car,{showman:"You point toward section 112. The glitter sign starts bouncing.",quiet:"You read the tiny print on the bat until the noise settles.",grinder:"One dry swing. Find the release point. Just like the back field.",clown:"You ask the bat for one favor. A teammate asks if it answered."})],
      ["home", "The PA announcer", `${say(`Now batting... making a major league debut... number ${p.num}...`)}`, `${p.nick ? `${say(`${first} ‘${p.nick}’ ${nm.split(/\s+/).slice(1).join(" ")}!`)}` : say(`${nm}!`)} The walk-up song, “${p.song}”, starts. It bounces off the upper deck. You hear your heartbeat.`]];
    return [];
  }
  function playScene(sc) {
    if (!sc.explicit && prefs.scenes === "short" && !BIG.includes(sc.id) && !(sc.id === "cross" && !sc.after)) return sc.after ? sc.after() : render();
    const cards = scenesFor(sc); if (!cards.length) return sc.after ? sc.after() : render();
    scene = { cards, i: 0, historic: sc.id==="mile" && sc.n >= (sc.stat==="hr"?500:3000), after: sc.after, id: sc.id, lead: LEAD[sc.key || sc.id], at: sc.at || (sc.id === "film" ? cards.map((c) => FILM_AT[c[0]] || null) : null) || (sc.id === "chapter" ? CHAPTER_AT[sc.key] : null), art: sc.art };
    if (sc.id === "mile") { A.board({ big: sc.n.toLocaleString("en-US"), sub: sc.stat === "hr" ? "CAREER HOME RUNS" : "CAREER HITS" }); A.celebrate(true); }
    if (sc.id === "rings") A.board({ big: `${sc.y} CHAMPIONS`, sub: "RING NIGHT" });
    if (sc.id === "duel") A.board({ big: L.people(car).ace.name.split(/\s+/).pop().toUpperCase(), sub: "NOW PITCHING" });
    if (["champ", "hof", "firstMLBHR"].includes(sc.id)) { A.board({ big: sc.id === "champ" ? "CHAMPIONS" : sc.id === "hof" ? "HALL OF FAME" : "FIRST HOMER", sub: car.p.name.toUpperCase() }); A.celebrate(sc.id !== "firstMLBHR"); }
    renderScene();
  }
  // the first look at a big moment: a couple of seconds on the place, then the camera goes to your player. The words and both
  // buttons are up the whole time, so it never makes you wait. Left out with reduced motion
  const LEAD = { call: ["bedroom", "window", "window", { clock: "11:48", wear: "plain" }], champ: "park", octExit: ["dugout", "wide", "rail", { yaw: Math.PI, extra: "alone", mlb: 1 }] };
  let leadT = 0;
  // where a film's own shots happen; the other shots (the park, your player, a play you made) stay at the ballpark
  const FILM_AT = {
    rail: ["dugout", "wide", "rail", { yaw: Math.PI, extra: "bench" }], alone: ["dugout", "face", "rail", { yaw: Math.PI, extra: "alone" }], rush: ["dugout", "leap", "charge", { yaw: Math.PI, extra: "rush" }],
    party: ["clubhouse", "wide", "party", { champ: 1, extra: "party", up: 1, mlb: 1 }], sit: ["clubhouse", "face", "sit"], end: ["clubhouse", "face", "sit"], walk: ["tunnel", "wide", "walk", { mlb: 1 }],
  };
  // where each card of a scene takes place: [set, view, what your player does, extras]. Anything not listed stays at the park
  const CHAPTER_AT = {
    octExit: [["clubhouse", "back", "look", { mlb: 1, yaw: Math.PI }], ["clubhouse", "face", "sit", { mlb: 1 }]],
    octAdvance: [["clubhouse","wide","party",{mlb:1,extra:"party",up:1}],["clubhouse","face","look",{mlb:1}]],
    octDecider: [["clubhouse","wide","sit",{mlb:1}],["press","face","talk"]],
    octAlive: [["clubhouse","wide","sit",{mlb:1}],["clubhouse","face","look",{mlb:1}]],
    captainNight: [["clubhouse","back","look",{yaw:Math.PI,mlb:1}],["press","photo","wave"]],
    rafters: [["numbers", "wide", "lookUp", { yaw: 2.75 }], ["numbers", "face", "cap"]],
    statue: [["statue", "wide", "lookUp", { yaw: 2.75 }], ["statue", "close", "look", { yaw: 0.35 }]],
  };
  const PLACE = {
    mile: [null, ["dugout", "face", "wave", { yaw: Math.PI }]], rings: [null, ["clubhouse", "face", "look", { mlb: 1 }]], duel: [null, ["dugout", "face", "look", { yaw: Math.PI }]],
    recruit: [["bedroom", "wide", "phone", { clock: "6:12", dawn: 1, wear: "plain" }], ["bedroom", "face", "phone", { clock: "6:12", dawn: 1, wear: "plain" }], ["bedroom", "wide", "look", { clock: "9:40", wear: "plain", up: 1, extra: "mate" }], ["bus", "wide", "window", { wear: "plain" }]],
    draft: [["living", "wide", "watch", { wear: "plain" }], ["draft", "wide", "stand", { hide: 1 }], ["draft", "face", "wave", { named: 1 }], ["bedroom", "wide", "read", { clock: "11:30", wear: "plain" }]],
    draft2: [["living", "wide", "watch", { wear: "plain" }], ["living", "face", "watch", { wear: "plain" }], ["living", "wide", "party", { wear: "plain", up: 1 }], ["bedroom", "wide", "read", { clock: "11:30", wear: "plain" }]], // rounds 3 to 10: a conference call, no stage
    draft3: [["yard", "wide", "ring", { wear: "plain" }], ["yard", "face", "text", { wear: "plain" }], null, ["bedroom", "wide", "read", { clock: "11:30", wear: "plain" }]],
    bus: [["bus", "wide", "window", { wear: "plain" }], ["bus", "face", "listen", { wear: "plain" }], ["office", "wide", "listen"]],
    promo: [["office", "wide", "listen"], ["clubhouse", "back", "look", { yaw: Math.PI, bare: 1 }], null, ["clubhouse", "wide", "look"]],
    back: [["office", "wide", "listen"], ["clubhouse", "wide", "look", { mlb: 1 }]],
    demote: [["office", "face", "listen"]], sponsor: [["office", "wide", "listen"], ["press", "photo", "wave"], ["clubhouse","face","sit"]], trade: [["clubhouse", "back", "look", { yaw: Math.PI }]],
    fa: [["press", "wide", "talk"]], allstar: [["clubhouse", "wide", "sit"]], champ: [["dugout", "leap", "charge", { yaw: Math.PI, extra: "rush", mlb: 1 }], ["clubhouse", "wide", "party", { champ: 1, extra: "party", up: 1 }], null],
    retire: [null, ["press", "wide", "talk"], ["clubhouse", "wide", "sit"]], hof: [["hall", "wide", "wave"], ["hall", "face", "cap"]], chapter: [["clubhouse", "face", "sit"]],
    call: [["bedroom", "wide", "phone", { clock: "11:48", wear: "plain" }], ["bedroom", "face", "phone", { clock: "11:49", wear: "plain" }], ["bedroom", "wide", "party", { clock: "11:51", wear: "plain", extra: "mate", up: 1 }], ["bedroom", "window", "window", { clock: "12:04", wear: "plain" }], ["tunnel", "wide", "walk"], ["clubhouse", "back", "look", { yaw: Math.PI, mlb: 1 }]],
    debut: [["clubhouse", "wide", "sit", { mlb: 1 }], null, ["clubhouse", "face", "look", { mlb: 1 }]],
  };
  function placeFor(id, i, at) {
    const p = at || (PLACE[id === "promo" && scene.cards.length === 2 ? "back" : id === "draft" && car.draft.round > 3 ? (car.draft.round > 10 ? "draft3" : "draft2") : id] || [])[i]; if (!p) return null;
    const x = Object.assign({}, p[3]), nm = car.p.name.split(/\s+/), club = TM.byId[id === "draft" ? car.draft.club : car.club], pro = car.level !== "COL";
    const m = car.mlb, lines = id === "hof" ? [`${car.svc} seasons in the majors`, `${m.h.toLocaleString("en-US")} hits · ${m.hr} home runs`, `${car.titles || 0} World Series title${car.titles === 1 ? "" : "s"}`] : null;
    if (!("mlb" in x)) x.mlb = car.level === "MLB" ? 1 : 0;
    return Object.assign(x, { set: p[0], cam: p[1], act: p[2], first: nm[0], name1: id === "draft" && !x.named && p[0] === "draft" ? "" : p[0] === "draft" || p[0] === "hall" ? car.p.name.toUpperCase() : nm[nm.length - 1].toUpperCase(), num: String(car.p.num),
      club: pro || id === "draft" ? (club ? (p[0] === "draft" ? P.clubFull(club.id) : x.mlb ? club.name : C.teamFor(car, car.level).full) : "") : C.COL[car.college].name, kick: id === "draft" ? `ROUND ${car.draft.round} · PICK ${car.draft.pick}` : "", lines });
  }
  function renderScene() {
    const c = scene.cards[scene.i], last = scene.i === scene.cards.length - 1, party = (scene.historic || ["champ", "hof"].includes(scene.id)) && !A.calm;
    body().scrollTop = 0;
    const reveal = scene.id === "draft" && scene.i === 2;
    const farewell = scene.id === "retire", hall = scene.id === "hof";
    const victory = scene.id === "champ" || scene.id === "firstMLBHR" || scene.id === "firstProHR";
    const ceremony = scene.id==="champ" && scene.i===(A.hasStage?2:0) ? "cup" : reveal ? "draft" : farewell || hall ? "salute" : victory ? "victory" : "";
    const team = reveal && TM.byId[car.draft.club];
    if (scene.id === "debut" || (scene.id === "call" && scene.i >= 4)) {
      dress(TM.byId[car.club]);
      A.board({ big:car.p.name.toUpperCase(), sub:scene.id === "call" ? "WELCOME TO THE SHOW" : "MLB DEBUT" });
    }
    if (reveal) {
      dress(team);
      A.board({ big: car.p.name.toUpperCase(), sub: "PICK " + car.draft.pick });
    }
    if (farewell) A.board({ big: "THANK YOU", sub: car.p.name.toUpperCase() });
    const place = A.hasStage ? placeFor(scene.id, scene.i, scene.at && scene.at[scene.i]) : null;
    if (scene.live) { scene.live = 0; A.livePlay(null); dress(); }
    clearTimeout(leadT);
    if (c[4] || scene.worn) { scene.worn = !!c[4]; dress(c[4] || undefined); } // an old page of the career film, in that year's uniform
    const shoot = () => { if (c[0].startsWith("play:")) { // the season film shows the real play again
      if (A.hasStage) { scene.live = 1; livePark(c[0].slice(5), car.p.pos, "won", null, A.calm); }
    } else if (scene.historic && !scene.i) {
      A.shot("celebrate", { venueReveal:true });
    } else if (place) A.shot("set", place);
    else if (ceremony) {
      A.shot("locker", { portrait: farewell && last ? "face" : "full", ceremony, personality: car.p.personality });
    } else if (c[0] === "locker") {
      A.shot("locker", { portrait: ["full", "face", "back"][scene.i % 3] });
    } else if (c[0] === "celebrate" && ["promo","bus","call"].includes(scene.id)) {
      A.shot("celebrate", { venueReveal:true });
    } else if (c[0] === "open") A.shot("home", { venueReveal: true });
    else if (c[0] === "best") A.shot("locker", { portrait: "face" });
    else A.shot(["long", "end"].includes(c[0]) ? "celebrate" : c[0]); };
    const lead = !scene.i && scene.lead && A.hasStage && !A.calm, here = scene;
    if (lead) {
      if (scene.lead === "park") A.shot("celebrate", { venueReveal: true }); else A.shot("set", placeFor(scene.id, 0, scene.lead));
      leadT = setTimeout(() => { if (scene === here && !scene.i && !$("career").hidden) shoot(); }, 2400);
    } else shoot();
    $("career").classList.add("is-scene");
    const ribbon = reveal ? `<div class="cr-selection" style="--ink-team:${A.fillOf(team.a)};--trim-team:${team.b}">
      <b>#${esc(car.p.num)}</b><span>Selected by<strong>${esc(P.clubFull(car.draft.club))}</strong></span></div>`
      : scene.id==="champ" || scene.id==="rings" ? `<div class="cr-banner"><b>${esc(P.clubFull(car.club))}</b><strong>${scene.id==="rings"?car.year-1:car.year} · Champions</strong><span>★ ${car.titles||1} career title${car.titles===1?"":"s"} ★</span></div>`
      : farewell || hall ? `<dl class="cr-legacy">${[["MLB seasons",car.svc],["Hits",car.mlb.h],["Homers",car.mlb.hr],["Titles",car.titles || 0]].map(([label,n]) => `<div><dt>${label}</dt><dd>${n}</dd></div>`).join("")}</dl>` : "";
    body().innerHTML = `<div class="cr-scene${party ? " is-party" : ""}" role="group" aria-roledescription="cutscene" aria-label="${esc(c[2])}">${party && scene.i === 0 ? `<div class="cr-confetti" aria-hidden="true">${"<i></i>".repeat(6)}</div>` : ""}
      <div class="cr-bug"><b>DN</b> ${scene.historic ? "Historic milestone" : scene.id === "draft" ? `${car.draft.year} draft · R${car.draft.round} · Pick ${car.draft.pick}` : `Dingers Network · ${car.year}`}<span>${scene.i+1} / ${scene.cards.length}</span></div>
      ${ceremony==="cup" && !A.hasStage ? `<svg viewBox="0 0 100 84" width="96" style="justify-self:center" role="img" aria-label="Championship trophy"><path fill="none" stroke="#ffd979" stroke-width="5" d="M30 14H10Q12 42 40 40M70 14H90Q88 42 60 40"/><path fill="#edb141" d="M22 6H78Q78 43 55 48V61L70 68H30L45 61V48Q22 43 22 6"/><path fill="#fff1ad" d="M30 10H39L44 41Q32 35 30 10M21 72H79V80H21"/></svg>` : ""}${ribbon}${c[1] ? `<p class="cr-scene-kick">${esc(c[1])}</p>` : ""}<h2 class="cr-scene-big" id="crH">${esc(c[2])}</h2><p class="cr-scene-txt">${esc(c[3])}</p>
      <p class="cr-scene-dots" aria-hidden="true">${scene.cards.map((x, i) => `<i class="${i === scene.i ? "is-on" : ""}"></i>`).join("")}</p>
      ${A.hasStage&&!sandbox&&["draft","promo","call","debut","champ","rings","firstMLBHR","hof","retire","mile"].includes(scene.id)?`<button type="button" class="dg-btn cr-photo" data-a="snapshot">${car.photos?.length>=3?"Review oldest photo":"Keep photo · "+(3-(car.photos?.length||0))+" slots left"}</button>`:""}
      <div class="cr-scene-btns"><button type="button" class="dg-cta" data-a="sceneNext">${last ? "Continue" : "Next"}</button>${last ? "" : `<button type="button" class="dg-btn" data-a="sceneSkip">Skip</button>`}</div></div>`;
    // no 3D ballpark behind the cutscene (flat mode, or no WebGL): a drawn scene fills the empty screen instead
    if (!A.hasStage && ART) { const big = body().querySelector(".cr-scene-big"), c2 = colors(), kind0 = scene.art || ART.FILM[c[0]] || SCENE_ART[scene.id] || ART.kindFor(scene.id, c[2]), kind = car.level === "R" && kind0 === "city" ? "ballpark" : kind0;
      if (big) big.insertAdjacentHTML("beforebegin", ART.scene({ kind, id: scene.id + "|" + scene.i, title: c[2], a: c2.a, b: c2.b, short: c2.short, seed: car.seed, size: parkSize(), light: ["retire", "hof"].includes(scene.id) ? "dusk" : car.level === "R" ? "day" : undefined }).replace('class="cr-art"', 'class="cr-art is-pan"').replace(/^/, '<div class="cr-pan">').replace(/$/, "</div>")); }
    const b = body().querySelector(".cr-scene .dg-cta"); if (b) b.focus({ preventScroll: true });
  }
  const SCENE_ART = { recruit: "college", draft: "draft", bus: "bus", promo: "ballpark", call: "phone", debut: "ballpark", firstProHR: "ballpark", firstMLBHR: "ballpark", champ: "fans", retire: "ballpark", hof: "press", chapter: "city" };
  function sceneEnd() { clearTimeout(leadT); const after = scene && scene.after; if (scene?.id === "draft") dress(); if (scene?.live || scene?.worn) { if (scene.live) A.livePlay(null); dress(); } scene = null; $("career").classList.remove("is-scene"); A.shot("locker"); boardUp(); if (after) return after(); render(); }

  /* ---------- draft night ---------- */
  function renderDraft() {
    const d = car.draft;
    if (!draftStep) {
      const seedN = parseInt(String(car.seed).slice(-3), 36) || 1, from = Math.max(1, d.pick - 7), rows = [], rep = C.scoutingReport(car);
      for (let p = from; p < d.pick; p++) {
        const rv = p === car.rival.pick, club = rv && car.rival.club ? car.rival.club : C.clubAt(p), nm = rv ? car.rival.name : C.nameAt(p, seedN);
        rows.push(`<li${rv ? ' class="is-rival"' : ""} style="animation-delay:${(p - from) * 0.35}s"><span>${p}</span><b>${esc(nm)}</b><small>${esc(TM.byId[club].name)}${rv ? " · your rival" : ""}</small></li>`);
      }
      body().innerHTML = `${head("Draft night", `${d.year} draft · ${C.roundWord(d.round)}`)}
        <details class="cr-more"><summary>The scouts' report on you</summary><ul class="cr-list-plain"><li>Best tool: ${esc(rep.best)}</li><li>Needs work: ${esc(rep.worst)}</li><li>${esc(rep.showcase)}</li><li>Ceiling: ${esc(rep.ceiling)}</li></ul></details>
        ${(() => { const cb = C.combineOf(car); return cb.swings ? `<p class="cr-note"><b>Combine numbers</b>, from your showcase swings: hardest hit ${cb.max} mph, top-half average ${cb.ev} mph, swing and miss ${cb.whiff}% of the time.</p>` : ""; })()}
        <p class="cr-lead">${d.round <= 3 ? "The commissioner steps to the podium." : d.round <= 10 ? "Day two: names read fast on a conference call." : "The late rounds: no TV, just a draft tracker on a phone."} ${car.rival.pick < d.pick ? `${esc(car.rival.name)} is about to go off the board.` : "Your name could come any minute."}</p>
        <ol class="cr-draft">${rows.join("")}<li class="is-you" style="animation-delay:${(d.pick - from) * 0.35}s"><span>${d.pick}</span><b>${esc(car.p.name)}</b><small>On the clock</small></li></ol>
        <button type="button" class="dg-cta" data-a="draftPick">Who takes you?</button>`;
      return;
    }
    body().innerHTML = `${head("Pick your club", `Pick ${d.pick} · ${C.roundWord(d.round)}`)}
      <p class="cr-lead">Pick a team below to guarantee your club, or leave the call to draft night.</p>
      <details class="cr-box"><summary>Choose three finalists</summary>
        <p class="cr-note">Each club has an equal chance. Your pick number and signing offer stay the same.</p>
        ${[1,2,3].map(i=>`<label>Club ${i}<select class="cr-sel" data-finalist><option value="">Select a club</option>${C.CLUBS.map(id=>`<option value="${id}">${esc(P.clubFull(id))}</option>`).join("")}</select></label>`).join("")}
        <button type="button" class="dg-btn" data-a="draftThree">Reveal my team</button><p id="draftError" role="status"></p>
      </details>
      <div class="cr-row"><button type="button" class="dg-cta" data-a="draftLuck">Let the draft decide</button><small class="cr-note">${esc(C.draftClubs(car).map((id) => TM.byId[id] ? TM.byId[id].name : id).join(", "))} have called the most. One of them takes you.</small></div>
      <div class="dg-teams cr-clubs" role="group" aria-label="Clubs">${C.CLUBS.map((id) => { const t = TM.byId[id]; return `<button type="button" class="dg-team" data-a="club" data-v="${id}" style="--a:${A.fillOf(t.a)};--b:${t.b}" aria-label="${esc(`${t.city} ${t.name}`.trim())}"><b>${id}</b><small>${esc(t.name === "Diamondbacks" ? "D-backs" : t.name)}</small></button>`; }).join("")}</div>`;
  }

  /* ---------- the call-up ---------- */
  function renderCallup() {
    if (!car.seen.callScene) { car.seen.callScene = 1; save(); return playScene({ id: "call" }); }
    const t = TM.byId[car.club];
    body().innerHTML = `${head("The call", `${C.LV[car.level].name} · ${C.affiliate(car.club, car.level).full}`)}
      <p class="cr-lead">One flight, one sleepless night, and a locker with your name over it. Tonight the ${esc(t.name)} have you in the lineup${car.fans >= 60 ? ", and your jersey is already selling in the team store" : ""}.</p>
      ${car.p.town ? `<p class="cr-note">Your phone is already buzzing: half of ${esc(car.p.town)} is booking flights.</p>` : ""}
      <button type="button" class="dg-cta" data-a="debut">Step in for your first big league at-bat</button>`;
  }

  /* ---------- sharing: an image card, with the plain words as a fallback ---------- */
  function renderShare() {
    const s = shareView;
    body().innerHTML = `${head("Share", s.kind==="timeline" ? "Career timeline" : s.kind === "mem" && s.m ? s.m.title : "Your card")}
      ${s.kind==="timeline" ? '<button type="button" class="dg-btn" data-a="editTimeline">Edit years</button>' : `<label for="crEdition" class="cr-lbl">Choose a card</label>
      <select class="cr-sel" id="crEdition"><option value="">Current player</option>${car.retired ? `<option value="retired" ${s.kind==="retire"?"selected":""}>Career summary</option>` : ""}
      ${car.book.slice().reverse().map(m=>`<option value="${esc(m.id)}" ${m.id===s.m?.id ? "selected":""}>${m.y} · ${esc(m.title.replace(`${m.y} · `, ""))}${m.card ? "" : " · Story"}</option>`).join("")}</select>`}
      <div class="cr-grid2"><button type="button" class="dg-btn" data-a="maskCard" aria-pressed="${!!s.mask}">${s.mask?"Show name":"Hide name & hometown"}</button>
      ${["stage","card"].includes(s.kind)?`<button type="button" class="dg-btn" data-a="flipCard">${s.back?"Show jersey":"Show stats"}</button>`:""}</div>
      ${s.url ? `<img class="cr-share-img" src="${s.url}" alt="${esc(s.text)}" width="540" height="675">` : ""}
      ${photoNote(s)}<p class="cr-note">${esc(s.text)}</p>
      ${navigator.share ? `<button type="button" class="dg-cta" data-a="shareGo">Share</button>` : ""}
      ${s.url ? `<a class="dg-btn cr-dl" href="${s.url}" download="${s.kind==="timeline"?"dingers-timeline":"dingers-career"}.png">Download the image</a>` : ""}
      <button type="button" class="dg-btn" data-a="shareCopy">Copy text &amp; game link</button><p class="cr-note" id="crShareMsg" role="status"></p>
      <button type="button" class="dg-btn" data-a="shareDone">Done</button>`;
  }
  function shareTimeline(){
    const {rows,mask}=shareView;
    const name=mask?"Dingers player":car.p.name;
    const entries=rows.map(m=>{
      const {scope="Career",h,hr,rbi}=m.card;
      return {year:m.y,title:mask?(C.LV[m.level]?.name || "Career snapshot"):m.title,scope,h,hr,rbi};
    });
    shareView.text=name+" · Dingers\n"+entries.map(e=>e.year+" · "+e.title+" · "+e.scope+" totals · "+e.h+" H · "+e.hr+" HR · "+e.rbi+" RBI").join("\n")+"\nhttps://nathanskown.dev/wip/dingers/?career=1";
    // Never retain the unmasked file if drawing a replacement fails.
    shareView.url=""; delete shareView.file;
    try { shareView.url=P.timelineCanvas(name,entries).toDataURL("image/png"); } catch {}
    attachCard(shareView,"dingers-timeline.png");
    render();
  }
  // the card's photograph: your player in the uniform of that day, posed for the kind of moment it was. One is kept, so
  // hiding your name or turning the card over doesn't mean another trip to the photographer
  let photoWas = { key: "" };
  // the uniform on a memory's card: that day's club or college, in the colors it was saved with
  function dayTeam(m) {
    const s = m && m.card, fit = L.fitFrom(s && s.fit), team = P.lookOf(s && m.level !== "COL" && s.club ? (m.level === "MLB" ? { mlb: true, club: s.club } : C.affiliate(s.club, m.level)) : s && s.college && m.level === "COL" ? { college: true, id: s.college } : P.myTeam(car));
    return fit && fit.a && fit.b && (team.a !== fit.a || team.b !== fit.b) ? { ...team, a: fit.a, b: fit.b } : team;
  }
  function cardPhoto(kind, m, mask) {
    const CD = self.DingersCareerCards; if (!A.cardPhoto || !CD || kind === "mem") return null;
    const s = m && m.card, now = car.p, p = { ...now, look: L.lookFrom(s && s.lk, now.look) }, LK = lookP(p), pose = CD.poseOf(kind, m), fit = L.fitFrom(s && s.fit);
    if (m && m.age) LK.face.gray = Math.min(5, Math.max(0, Math.floor((m.age - 30) / 2)));
    if (fit) { Object.assign(LK.face, { height: fit.height, build: fit.build, stance: fit.stance }); LK.gear.wear = fit.wear; }
    const team = dayTeam(m);
    const name = mask ? "" : lastName((m && m.name) || now.name), bats = fit ? fit.bats : now.bats;
    const key = JSON.stringify([car.seed,team.id,team.name,team.a,team.b,pose,LK,m ? m.num : now.num,name,bats,mask]);
    if (photoWas.key !== key) photoWas = { key, pic: A.cardPhoto({ team, name, num: m ? m.num : now.num, face: LK.face, gear: LK.gear, bats, pose }) };
    return photoWas.pic;
  }
  // an older card's photograph is honest about what it can't know
  function photoNote(s) {
    if (!A.hasStage || s.back || !s.m?.card || !["stage", "card"].includes(s.kind) || L.fitFrom(s.m.card.fit)) return "";
    return `<p class="cr-note">${s.m.card.lk ? "This card was made before outfits were saved. Build, sleeves and guards are shown as they are today." : "This card was made before looks were saved, so your player is shown as they look today."}</p>`;
  }
  // the card on the Player tab carries your photograph too. The page comes up first, with the drawn jersey, and the picture
  // replaces it a moment later; it's kept until you change your look, your number or your club
  let onCard = { key: "", url: "" };
  function portraitUp() {
    const mid = body().querySelector(".cr-bc-mid"); if (!mid || !A.cardPhoto || !A.hasStage) return;
    const key = JSON.stringify([car.seed, car.p.look, car.p.num, car.p.bats, car.p.build, car.p.height, car.p.stance, car.club, car.college, car.level, car.age]);
    const put = () => { const j = mid.querySelector(".ds-jersey"); if (!j || !onCard.url || !mid.isConnected) return; const i = new Image(); i.className = "cr-bc-photo"; i.alt = ""; i.src = onCard.url; j.replaceWith(i); };
    if (onCard.key === key) return put();
    setTimeout(() => {
      if (!mid.isConnected || !mid.offsetParent || view || scene) return;
      const LK = lookP(car.p), pic = A.cardPhoto({ team: P.lookOf(P.myTeam(car)), name: "", num: car.p.num, face: LK.face, gear: LK.gear, bats: car.p.bats, pose: "face" }); if (!pic) return;
      const c = document.createElement("canvas"), w = 420, h = 460, k = Math.max(w / pic.width, h / pic.height); c.width = w; c.height = h; c.getContext("2d").drawImage(pic, (w - pic.width * k) / 2, 0, pic.width * k, pic.height * k);
      onCard = { key, url: c.toDataURL("image/jpeg", 0.86) }; put();
    }, 260);
  }
  function share(kind, id) {
    const m = kind === "mem" || kind === "stage" ? car.book.find((x) => x.id === id) : null;
    const mask=!!shareView?.mask, back=!!shareView?.back && ["stage","card"].includes(kind);
    // Build the export from a copy. Story prose can mention family, nicknames or a hometown.
    const player=mask?{...car,p:{...car.p,name:"Dingers player",nick:"",town:""}}:car;
    const edition=mask && m ? {...m,name:"Dingers player",title:({draft:"Draft day",debut:"Big league debut",proHR:"First pro homer",mlbHR:"First MLB homer"})[m.id] || C.LV[m.level]?.name || "Career memory",
      head:"A moment from my baseball career",text:"",stats:""}:m;
    let url = ""; try { url = P.shareCanvas(player,kind,edition,back,back ? null : cardPhoto(kind,m,mask)).toDataURL("image/png"); } catch (e) { url = ""; }
    const line=edition?.card || (car.mlb?.pa?car.mlb:car.level==="COL"?car.season.stats:car.career);
    const summary=back?`
${line.h} for ${line.ab} · ${line.hr} HR · ${line.rbi} RBI`:"";
    const text=P.shareText(player,kind,edition)+summary+"\nStart your own career https://nathanskown.dev/wip/dingers/?career=1";
    const current = shareView = { kind, m, url, text, mask, back };
    attachCard(current,"dingers-career.png");
    render();
  }
  function attachCard(current,filename) {
    const {url}=current;
    if (url && navigator.share && navigator.canShare) {
      const bytes=Uint8Array.from(atob(url.split(",")[1]),ch=>ch.charCodeAt(0));
      current.file = new File([bytes],filename,{type:"image/png"});
    }
  }

  /* ---------- the preview tools' sandbox ---------- */
  function devJump(k) {
    if (!sandbox) { sandbox = true; KEY = LSD; car = car ? JSON.parse(JSON.stringify(car)) : null; }
    if (k === "exit") { sandbox = false; KEY = LS; car = load(); note = "Back to your real career."; return render(); }
    if (!car) return;
    if (k.startsWith("cross:")) { // one crossroads, from its first scene to the answer
      car = JSON.parse(JSON.stringify(car)); if (!car.club) car.club = "MIN"; car.level = ["flag", "promise", "cork", "sayso", "heir", "posts"].includes(k.slice(6)) ? "MLB" : "AA"; C.setCrew(car); car.pending = []; car.scenes = []; car.offers = []; result = scene = null; view = null; tab = "home";
      C.X.open(car, k.slice(6)); dress(); return render();
    }
    if (k.startsWith("scene:")) { // look at one cutscene, without playing up to it
      const id = k.slice(6); if (id === "draft" && !car.draft) return; const back = () => { car = load(); dress(); render(); };
      car = JSON.parse(JSON.stringify(car)); if (!car.club) car.club = "MIN"; if (["call", "debut", "champ", "hof", "retire", "fa", "trade", "firstMLBHR", "back"].includes(id)) car.level = "MLB"; else if (car.level === "COL" && !["recruit", "draft"].includes(id)) car.level = "AA";
      dress(); return playScene(Object.assign({ id: id === "back" ? "promo" : id, to: id === "back" ? "MLB" : id === "promo" ? "AA" : id === "trade" || id === "fa" ? "MIN" : "A", from: "A", dist: 431, opp: "Mariners", hits: 88, pay: 2e5, brand: "Lumen", key: Object.keys(L.CAMPAIGNS)[0], title: "A quiet morning", a: "The cage is empty at eight.", b: "It rarely stays that way.", mvp: true, mlb: true }, { after: back }));
    }
    const until = { AA: (c) => C.LV[c.level].i >= 4 && c.stage !== "draft", MLB: (c) => c.stage === "mlb", post: (c) => c.stage === "post", winter: (c) => c.stage === "winter", retire: (c) => c.stage === "retired" }[k];
    const ok = C.autopilot(car, until, { club: car.club || "SEA", retireAt: k === "retire" ? 0 : 99, max: 9000 });
    note = ok ? "Jumped ahead (sandbox)." : "Couldn't get there from here (sandbox).";
    save(); view = null; dressedFor = ""; dress(); render();
  }

  /* ---------- taps ---------- */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#career button"); if (!b) return;
    const a = b.dataset.a, v = b.dataset.v;
    if(a==="focusGoal"){
      const old=car.focusGoal;
      if(!v)delete car.focusGoal;
      else if(Object.hasOwn(tracks,v)){
        const step=tracks[v][1], n=car.career[v]||0;
        car.focusGoal={k:v,start:n,n:n+step-n%step};
      }
      if(!sandbox&&!save(false))car.focusGoal=old;
      const y=body().scrollTop;
      render();
      body().scrollTop=y;
      const target=body().querySelector(".cr-pinned button") || body().querySelector('[data-a="focusGoal"]')?.closest("details")?.querySelector("summary");
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:"nearest"});
      return;
    }
    if(a==="letter"){
      const friend=L.people(car).roomie;
      if(!friend || car.stage==="retired" || !L.apart(car) || car.lockerLetter?.year===car.year || !["photo","ticket"].includes(v))return;
      const photo=v==="photo", close=friend.rel>=50;
      const replies=photo ? [
        close?"Right next to the first one. We finally figured out where the camera is.":"Putting this on the fridge. You still tilt your cap the same way.",
        "The kid next door asked which one was you. I said the one who still owes me a phone charger.",
        "I found our old team picture. Same grin, much better grass.",
        "The frame cost more than our first road meal. Worth it.",
        "My dad wants a signed copy. He already has two."
      ] : [
        close?"I’ll bring the old glove. You know where to hit it.":"Save me the aisle. I’m getting up for every at-bat.",
        "If you hear someone calling for a bunt with the bases loaded, that’s me.",
        "I’m getting there early. I miss the sound of batting practice.",
        "I’ll be the one keeping score in pencil. Old habits.",
        "I found the cap from our first season. Let’s see if it still fits."
      ];
      const counts={...car.lockerLetter?.counts}, n=counts[v]||0;
      const reply=replies[n%replies.length];
      counts[v]=n+1;
      car.lockerLetter={year:car.year,counts,reply:friend.name+" · “"+reply+"”"};
      L.rel(car,"roomie",3,photo?"Sent a team photo":"Saved a seat at the park");
      save(); render();
      const box=body().querySelector(".cr-journal");
      if(box){box.open=true;box.querySelector("summary")?.focus();}
      return;
    }
    if(a==="aim"){
      const was=car.aim&&{...car.aim}; if(!self.DingersCareerAims.choose(car,v,C.helpers(car)))return;
      if(!sandbox&&!save(false)){ if(was)car.aim=was; else delete car.aim; }
      const y=body().scrollTop; render(); body().scrollTop=y; const box=body().querySelector(".cr-pinned"); if(box){ box.tabIndex=-1; box.focus({preventScroll:true}); box.scrollIntoView({block:"nearest"}); }
      return;
    }
    if(a==="documentary")return watch(careerFilm(),a);
    if(a==="ballot"){
      const results=car.retired.hof.ballot;
      return watch(results.map((x,i)=>[
        x.pct>=75?"celebrate":"locker","Ballot "+(i+1)+" · "+x.y,x.pct+"% of the vote",
        x.pct>=75?"The phone rings. Welcome to the Hall of Fame.":x.pct<5?"Under 5%. This is the last ballot.":i===results.length-1?"The final vote falls short.":(75-x.pct).toFixed(1)+" points short. Another vote next year."]),a);
    }
    if(a==="counterFA"){
      const o=car.offers?.[Number(v)];
      if(o?.kind!=="fa" || car.offers.some(x=>x.counter))return;
      const old=car.offers;
      const change=(Math.round(o.salary*1.05)-o.salary)*o.years-o.bonus;
      if(!confirm("One counter per winter. Exchange the signing bonus for 5% more salary? Total guarantee "+(change===0?"stays the same":(change>0?"increases by ":"drops by ")+C.money(Math.abs(change)))+"."))return;
      car.offers=old.map(item=>{
        const revised={...item};
        if(item===o)Object.assign(revised,{counter:true,salary:Math.round(o.salary*1.05),bonus:0});
        if(revised.tag==="Most money")delete revised.tag;
        delete revised.rec;
        return revised;
      });
      const total=item=>item.salary*item.years+(item.bonus||0);
      const best=car.offers.reduce((a,b)=>total(a)>=total(b)?a:b);
      best.tag="Most money";
      if(!sandbox&&!save(false))car.offers=old;
      return render();
    }
    if(a==="snapshot" && scene && car && !sandbox){
      if(car.photos?.length>=3 && !b.dataset.review){
        const photo=car.photos[0], img=document.createElement("img");
        if(!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(photo.src))return;
        img.src=photo.src;img.alt=photo.title;img.style.maxWidth="100%";
        b.before(img);b.dataset.review="1";b.textContent="Replace "+photo.title+" · "+photo.year;
        return;
      }
      const subject=car, card=scene.cards[scene.i];
      b.disabled=true;b.textContent="Capturing…";
      A.photo().then(src=>{
        if(!b.isConnected||car!==subject||scene?.cards[scene.i]!==card)return;
        const album=car.photos||=[];
        if(!src||!Array.isArray(album)){b.textContent="Photo unavailable";return;}
        car.photos=[...album.slice(-2),{src,year:car.year,title:card[2]}];
        if(save(false))b.textContent="Saved · "+car.photos.length+" of 3";
        else{car.photos=album;b.textContent="Not saved · Original album kept";}
      });
      return;
    }
    if(a==="removePhoto"&&Array.isArray(car.photos)&&car.photos[v]){
      if(confirm("Remove this photo from your career?")){
        const old=car.photos;
        car.photos=old.filter((_,i)=>i!==Number(v));
        if(!save(false))car.photos=old;
        render();
      }
      return;
    }
    if(a==="stop"){
      const opening=b.getAttribute("aria-expanded")!=="true";
      for(const button of b.closest(".cr-route").querySelectorAll("button")){
        const on=opening && button===b;
        button.setAttribute("aria-expanded",String(on));
        $(button.getAttribute("aria-controls")).hidden=!on;
      }
      return;
    }
    if (b.dataset.angle) {
      portrait = b.dataset.angle;
      for (const btn of b.parentElement.children) btn.setAttribute("aria-pressed", String(btn === b));
      portraitShot();
      return;
    }
    if (b.dataset.tab) { tab = b.dataset.tab; ui.buyAsk = null; ui.person = null; ui.shopMsg = ""; render(); body().scrollTop = 0; const t = $(`crTab-${tab}`); if (t) t.focus({ preventScroll: true }); return; }
    if (b.dataset.sub) { const y = body().scrollTop; ui.sub[b.dataset.sub] = v; ui.buyAsk = null; ui.person = null; render(); body().scrollTop = y; return; }
    if (b.dataset.f) { if (form && $("crName")) readForm(); form[b.dataset.f] = v; if (form.throws === "L" && RH_ONLY.includes(form.pos)) form.pos = form.pos === "SS" || form.pos === "2B" ? "CF" : "1B"; keepDraft(); return renderCreate(); }
    if (b.dataset.lk) {
      readLook(); const f = outfit(), k = b.dataset.lk, y = body().scrollTop;
      if (k === "height") f.height = Math.max(66, Math.min(79, f.height + Number(v)));
      else if (k.startsWith("look.")) { const kk = k.slice(5); f.look[kk] = kk === "skin" || kk === "hair" ? Number(v) : kk === "eyeBlack" ? v === "true" : kk === "whiskers" ? v || null : v; }
      else f[k] = v;
      renderLook(); body().scrollTop = y; dress(); if (!car) keepDraft();
      const again = body().querySelector(`[data-lk="${k}"][data-v="${CSS.escape(v)}"]`); if (again) again.focus({ preventScroll: true });
      return;
    }
    if (unsaved && ["wipe","newCareer","restore","swap","retire","import","backupOpen"].includes(a)) return alert("Download your progress and retry saving first.");
    if (a === "recover") {
      const recovered = recoveries().find(x=>x.key===v)?.c;
      if (!recovered || get(LS)!==observed || JSON.stringify([recovered.seed,recovered.created,recovered.savedAt,recovered.n])!==b.dataset.version) return location.reload();
      const different=get(LS+".player") && careerId(recovered)!==get(LS+".player");
      if(different && !confirm("Restore a different player in this slot? This will disconnect the current online backup.")) return;
      const bad = get(LS); // nothing to set aside when the slot is empty (started over)
      if ((bad && !put(LS + ".unreadable", bad)) || !put(LS, JSON.stringify(recovered))) {
        loadNote = "Could not restore the backup. Your original save is unchanged.";
        return render();
      }
      if(different) Sync.drop();
      car = recovered; rememberPlayer(car);
      loadNote = "";
      return open();
    }
    if (a === "guide") return showGuide();
    if (online(a, v, b)) return;
    if (a === "goto") { if (v === "skills") { tab = "player"; ui.sub.player = "skills"; render(); $("skillTree")?.scrollIntoView({ block: "center" }); return; } tab = v.split(":")[1]; if (tab === "more") ui.sub.more = "museum"; if (tab === "player") ui.sub.player = "skills"; render(); body().scrollTop = 0; $(`crTab-${tab}`)?.focus({ preventScroll: true }); return; }
    if (a === "spec") { if (!C.DEEP.canSpec(car)) return; if (car.spec && !confirm(`Change your specialty to ${C.DEEP.SPECS[v].name}? It starts at level 1, and you can't change again this year.`)) return; if (C.DEEP.choose(car, v, C.helpers(car))) { const y = body().scrollTop; save(); render(); body().scrollTop = y; } return; }
    if (a === "skills") { tab="player"; ui.sub.player="skills"; render(); $("skillTree")?.scrollIntoView({block:"center"}); return; }
    if (a === "learn") {
      const node=L.skillTree(car).branches.flatMap(b=>b.nodes).find(n=>n.id===v);
      if (!node?.available || !confirm(`Spend one point on ${node.name}? This choice is permanent.`)) return;
      if (L.learn(car,v)) {
        save(); render();
        $("skillTree")?.scrollIntoView({block:"center"});
      }
      return;
    }
    if (a === "slots") return showSlots();
    if (a === "create") {
      if (loadNote && !form && (!confirm("Start over? The unreadable save will be set aside on this device.") || !put(LS + ".unreadable", get(LS)))) return;
      readLook(); view = "create"; return render(); }
    if (a === "intro") { readForm(); keepDraft(); view = null; form = null; return render(); }
    if (a === "toLook" || a === "toCollegeNow") { readForm(); if (form.name.length < 2) { $("crErr").textContent = "Give your player a name."; $("crName").focus(); return; } keepDraft(); view = a === "toLook" ? "look" : "college"; render(); dress(); return; }
    if (a === "toCollege") { readLook(); keepDraft(); view = "college"; return render(); }
    if (a === "college") {
      car = C.newCareer(Object.assign({}, form, { num: form.num === "" ? 27 : Number(form.num), college: v }));
      Sync.drop(); save(); try { if(!unsaved) localStorage.removeItem(draftKey()); } catch (err) { /* keep going */ }
      protect(); view = null; tab = "home"; offers = null; loadNote = ""; note = ""; dress(); return render();
    }
    if (!car) return;
    if (a === "play") { view = null; C.startGame(car); save(); return render(); }
    if (a === "simGame") { const g = C.startGame(car); while (g.i < C.PAS) C.simPA(car, g); return finish(); }
    if (a === "simAhead") return simAhead();
    if (a === "playPick") return playPick(v);
    if (a === "playSkip") return playEnd(car.game);
    if (a === "playOk") return playOk();
    if (a === "film") return watch(C.Y.film(car), a);
    if (a === "october") return watch(octoberFilm(), a);
    if (a === "stepIn") return stepIn();
    if (a === "resume") return play(car.live);
    if (a === "simLive" || a === "simPA") {
      if (!car.game || car.game.i >= C.PAS) return;
      C.simPA(car, car.game, car.live?.gs);
      car.live = null;
      if (car.game.debut) C.finishDebut(car);
      save();
      return render();
    }
    if (a === "final") return finish();
    if (a === "hub") { view = car.game ? "hub" : null; tab = "home"; return render(); }
    if(a==="summerBat"){const live=C.J.pitch(car);save();return play(live);}
    if(a==="summerSim"){C.J.settle(car,true);save();return render();}
    if(a==="editTimeline"){
      const {rows,mask}=shareView;
      shareView=null;render();
      const preview=body().querySelector('[data-a="timeline"]');
      preview.dataset.mask=String(mask);
      preview.closest("details").open=true;
      for(const el of body().querySelectorAll('input[name="timeline"]')) el.checked=rows.includes(car.book[el.value]);
      $("timeMsg").textContent=rows.length+" of 5 years selected";
      preview.focus();
      return;
    }
    if(a==="timeline"){
      const rows=Array.from(body().querySelectorAll('input[name="timeline"]:checked'),el=>car.book[el.value]).sort((x,y)=>x.y-y.y);
      if(!rows.length||rows.length>5||new Set(rows.map(x=>x.y)).size!==rows.length){$("timeMsg").textContent="Pick one to five cards from different years.";return;}
      shareView={kind:"timeline",rows,mask:b.dataset.mask==="true"};
      return shareTimeline();

    }
    if(["plan","support","identity","favorite"].includes(a)){
      if(a==="plan") car.plan=v&&!C.maxed(car,v)?{k:v,left:3,before:car.r[v].toFixed(1)}:null;
      if(a==="support") car.support=v;
      if(a==="identity") car[roles.includes(v)?"publicRole":"identity"]=v;
      if(a==="favorite") car.favorite=v;
      const label=b.closest("details")?.querySelector("summary")?.textContent,top=body().scrollTop;
      save();render();
      for(const x of body().querySelectorAll("details")) if(x.querySelector("summary")?.textContent===label||x.querySelector('[data-a="'+a+'"]'))x.open=true;
      body().scrollTop=top;return;
    }
    if (a === "train") {
      if (C.maxed(car, v)) return render();
      const value = () => v==="lead" ? L.dev(car,v) : car.r[v];
      const before = value(), recovery = v==="rest" ? focusDetail(v) : "";
      C.train(car, v);
      const nm = C.TRAIN.find(x=>x[0]===v)?.[1];
      note = v==="rest" ? "Rest day · " + recovery : nm + " training · " + before.toFixed(2) + " → " + value().toFixed(2) + (C.maxed(car,v) ? " · ceiling reached" : "");
      view = null; save(); return render();
    }
    if (a === "go") { view = null; return render(); }
    if (a === "choose" && b.dataset.id==="summer"){C.resolve(car,"summer",v);save();view=null;return render();}
    if (a === "choose") { const ev = car.pending.find((e) => e.id === b.dataset.id), was = snap(car), pickT = (ev && (ev.choices.find((c) => c[0] === v) || [])[1]) || ""; C.resolve(car, b.dataset.id, v); was.id = ev ? ev.id : ""; result = outcome(was, ev ? ev.title : "Decision", pickT); save(); view = null;
      if (ev && ev.cross) { result.art = C.X.intro(car, ev).art; $("career").classList.remove("is-scene"); A.shot("locker"); return playScene({ ...C.X.after(ev, v, car), after: () => render() }); }
      return render(); }
    if (a === "offer") { const was = snap(car); was.id = (car.offers && car.offers[0] && car.offers[0].kind) || "office"; C.answerOffer(car, v); if (car.stage !== "retired") result = outcome(was, (($("crH") || {}).textContent || "Your decision").trim(), (b.querySelector("b") || {}).textContent || ""); save(); view = null; return render(); }
    if (a === "resultOk") { result = null; return render(); }
    if (a === "person") { ui.person = v; if(P.readNotes(car,v)) save(); render(); const t = body().querySelector(".cr-profile .cr-h3"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } return; }
    if (a === "personBack") { const was = ui.person; ui.person = null; render(); const t = body().querySelector(`[data-a="person"][data-v="${CSS.escape(was || "")}"]`); if (t) t.focus({ preventScroll: true }); return; }
    if (a === "draftPick") { draftStep = 1; return render(); }
    if (a === "club") { C.drafted(car, v); draftStep = 0; save(); return render(); }
    if(a==="draftThree"){
      const picks=Array.from(body().querySelectorAll("[data-finalist]"),el=>el.value);
      if(!C.draftReveal(car,picks)) return say("draftError","Select three different clubs.");
      draftStep=0; save(); return render();
    }
    if (a === "draftLuck") { C.draftReveal(car); draftStep = 0; save(); return render(); }
    if (a === "debut") return playScene({ id: "debut", after: () => { C.startDebut(car); const g = car.game, sc = C.moment(car, g); car.live = { sc, gs: S.newState(sc), log: [] }; save(); play(car.live); } });
    if (a === "relive" && ["draft","retire","hof"].includes(v) && car.book.some(m => m.id === v)) {
      return playScene({ id:v, after: () => render() });
    }
    if (a === "sceneNext") { if (scene.i < scene.cards.length - 1) { scene.i++; return renderScene(); } return sceneEnd(); }
    if (a === "sceneSkip") return sceneEnd();
    if (a === "buyAsk") { ui.buyAsk = v; ui.shopMsg = ""; const y = body().scrollTop; render(); body().scrollTop = y; return; }
    if (a === "buyNo") { ui.buyAsk = null; const y = body().scrollTop; render(); body().scrollTop = y; return; }
    if (a === "buy") { const it = L.SHOP.find((x) => x.id === v), ok = ui.buyAsk === v && C.buy(car, v); ui.buyAsk = null; ui.shopMsg = ok ? `Bought: ${it.name}.` : "That didn't go through."; save(); const y = body().scrollTop; render(); body().scrollTop = y; if (ok) dress(); return; }
    if (a === "reroll") { L.reroll(car, Number(v)); save(); const y = body().scrollTop; render(); body().scrollTop = y; return; }
    if (a === "moreList") { const y = body().scrollTop, k = "more-" + v; ui.sub[k] = (ui.sub[k] || 0) + 1; render(); body().scrollTop = y; return; }
    if (a === "moreFeed") { const y = body().scrollTop; ui.feedLimit = (ui.feedLimit || 6)+12; render(); body().scrollTop = y; return; }
    if (a === "feed") {
      if(!L.feedAct(car,b.dataset.id,v,C.helpers(car))) return;
      save();
      const y=body().scrollTop;
      render();
      body().scrollTop=y;
      if(tab==="club") body().querySelector('[data-sub="club"][data-v="inbox"]')?.focus({preventScroll:true});
      return;
    }
    if (a === "look") {
      previewLook={...car.p,look:{...car.p.look}};
      view="look"; portrait="full"; return render();
    }
    if(a==="lookCancel"){
      self.DingersSound?.hush(.4);previewLook=null;view=null;dress();A.shot("locker");return render();
    }
    if (a === "hearSong") { const SND = self.DingersSound, M = self.DingersMusic; if (!SND || !M) return;
      if (M.playing) { SND.hush(0.3); b.textContent = "Play this song"; return; }
      if (!SND.on) { b.textContent = "Sound is off. Turn it on to listen"; return; }
      b.textContent = "Stop"; SND.unlock(); SND.walkup($("crSong").value, { secs: 14 }); clearTimeout(hearT); hearT = setTimeout(() => { if ($("crHear")) $("crHear").textContent = "Play this song"; }, 14500); return; }
    if (["lookDone", "toCollege", "create"].includes(a)) self.DingersSound?.hush(0.4);
    if (a === "lookDone") {
      readLook();
      if(previewLook)car.p=previewLook;
      previewLook=null;save();view=null;dress();A.shot("locker");return render();
    }
    if (a === "nextSeason") { C.endSeason(car); save(); return render(); }
    if (a === "postEnd") { C.postEnd(car); save(); return render(); }
    if (a === "newYear") { ui.retireAsk = false; C.newYear(car); save(); dressedFor = ""; return render(); }
    if (a === "retireAsk") { ui.retireAsk = true; return render(); }
    if (a === "retireNo") { ui.retireAsk = false; return render(); }
    if (a === "retire") { ui.retireAsk = false; if (!backup()) return alert("Could not back up your career."); C.retire(car); tab = "home"; save(); if (!sandbox) toHall(car); return render(); }
    if (a === "newCareer") { if (!sandbox) { if (!archive()) return; Sync.drop(); } car = null; form = null; tab = "home"; view = null; if (!sandbox) { try { localStorage.removeItem(LS); observed = null; } catch (err) { /* keep going */ } } dress(); return render(); }
    if (a === "share") return share(v==="mem" && car.book.some(x=>x.id===b.dataset.id && x.card) ? "stage" : v, b.dataset.id);
    if(a==="flipCard" || a==="maskCard"){
      const s=shareView;
      if(a==="maskCard") s.mask=!s.mask;
      else s.back=!s.back;
      if(s.kind==="timeline") shareTimeline();
      else share(s.kind,s.m?.id);
      body().querySelector(`[data-a="${a}"]`)?.focus();
      return;
    }
    if (a === "shareDone") { shareView = null; return render(); }
    if (a === "shareCopy") { const t = shareView.text; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => say("crShareMsg", "Copied."), () => say("crShareMsg", t)); return; }
    if (a === "shareGo") {
      const s = shareView;
      const data = {text:s.text};
      if (s.file && navigator.canShare?.({files:[s.file]})) data.files=[s.file];
      navigator.share(data).catch(err => {
        const msg=$("crShareMsg");
        if (msg && err.name !== "AbortError") msg.textContent="Try downloading the image and copying the game link.";
      });
      return;
    }
    if (a === "pref") { prefs[b.dataset.k] = v; put(LSP, JSON.stringify(prefs)); const y = body().scrollTop; render(); body().scrollTop = y; return; }
    if (a === "copyCode") { const code = C.exportCode(car); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => say("crCodeMsg", "Copied. Keep it somewhere safe."), () => say("crCodeMsg", code)); return; }
    if (a === "saveFile") return downloadSave();
    if (a === "restore") return restore($("crCodeIn").value);
    if (a === "undoBak" && !sandbox) {
      const raw = get(LSB), c = decode(raw);
      if (!c) { $("crCodeMsg").textContent = "The backup couldn't be read."; return; }
      if (!confirm("Swap in the previous save? The current one becomes the backup." + (Sync.link() && careerId(car)!==careerId(c) ? " Your private backup link will be disconnected. Keep a copy of the link." : ""))) return;
      const cur = get(LS);
      if (!cur || !put(LSB, cur) || !put(LS, JSON.stringify(c))) {
        put(LSB, raw);
        $("crCodeMsg").textContent = "Swap failed. Your current career is unchanged.";
        return;
      }
      if(!sandbox && careerId(car)!==careerId(c)) Sync.drop();
      car = c; if(!sandbox) rememberPlayer(car); dressedFor = ""; dress(); Sync.changed(true); return render();
    }
    if (a === "wipe") { if (!confirm(`Retire ${car.p.name}'s save and start over? The career goes to the Hall on this device, and a backup is kept.${!sandbox && Sync.link() ? " Your private backup link will be disconnected. Keep a copy of the link." : ""}`)) return; if (!sandbox) { if (!archive()) return; Sync.drop(); try { localStorage.removeItem(LS); observed = null; } catch (err) { /* keep going */ } } car = null; form = null; view = null; dress(); return render(); }
    if (a === "dev" && DEV) return devJump(v);
  });
  function restore(code) {
    if (unsaved) return alert("Download your progress and retry saving first.");
    const imported = C.importCode(code), c = imported && decode(JSON.stringify(imported)); if (!c) { $("crCodeMsg").textContent = "That code didn't work. Check it was copied whole."; return; }
    if (car && !confirm("Replace the career in this slot? The current one is kept as a backup." + (Sync.link() && careerId(car)!==careerId(c) ? " Your private backup link will be disconnected. Keep a copy of the link." : ""))) return;
    if ((!sandbox && car && !put(LSB, get(LS))) || !put(KEY, JSON.stringify(c))) {
      $("crCodeMsg").textContent = "Could not save the import. Free up space and try again.";
      return;
    }
    if(!sandbox && car && careerId(car)!==careerId(c)) Sync.drop();
    car = c; if(!sandbox) rememberPlayer(car); tab = "home"; dressedFor = ""; dress(); Sync.changed(true); render();
  }

  /* ---------- saving: what's saved, the online backup, and a career opened from its private link ---------- */
  let clashLater = false, invite = null, onMsg = "";
  // ask the browser not to clear this site's saves when it runs low on space (it may say no)
  function protect() { try { navigator.storage?.persist?.().catch(() => {}); } catch (e) { /* not offered here */ } }
  // Links opened inside another app use that app's own browser, which keeps its saves to itself.
  const inApp = (() => {
    const u = navigator.userAgent, m = [["Instagram", /Instagram/], ["Facebook", /FBAN|FBAV|FB_IAB/], ["Snapchat", /Snapchat/], ["TikTok", /TikTok|musical_ly|Bytedance/i], ["X", /Twitter/], ["LinkedIn", /LinkedInApp/], ["Pinterest", /Pinterest\//], ["another app", /; wv\)/]].find(([, re]) => re.test(u));
    return m && m[0];
  })();
  const appNote = () => (inApp ? `<section class="cr-box is-gold"><p class="cr-note">You're using ${inApp === "another app" ? "another app's" : `${inApp}'s`} built-in browser. A career saved here won't be in Safari or Chrome. Open the game there first.</p><button type="button" class="dg-btn" data-a="copyGame">Copy the game's address</button><p class="cr-note" id="crAppMsg" role="status"></p></section>` : "");
  const when = (t) => { const d = new Date(t), time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`; };
  const linkOf = (code) => `${location.origin}${location.pathname}#c=${code}`;
  const TROUBLE = {
    offline: "Couldn't reach the online backup. Your career is saved here, and it'll try again by itself.",
    many: "Too many new backups from this connection today. Try again tomorrow.",
    full: "Online backup is full right now. Your career is still saved here.",
    big: "This career is too big for the online backup. Use a backup file instead.",
    unreadable: "The online copy couldn't be read. Your career here is unchanged.",
    newer: "The online copy is from a newer version of the game. Reload this page to open it.",
    deleted: "The online copy was deleted. Your career is still saved here.",
    nospace: "This browser is out of space, so nothing was changed.",
    old: "This browser is too old for the online backup. Use a backup file instead.",
    waiting: "A newer copy is online. It'll open when this at-bat is over.",
  };
  function savedLine() {
    if (unsaved) return `<span><b>Progress not saved</b><small>${car?.savedAt ? "Last saved " + when(car.savedAt) : "Download a copy before leaving"}</small></span>`;
    const l = Sync.link(), s = Sync.status(), t = car && car.savedAt;
    const online = !l ? (s === "deleted" ? "The online copy was deleted" : "Only in this browser") : s === "clash" ? "Online backup paused" : s === "working" ? "Backing up…" : s && s !== "ok" ? "Online backup waiting" : `Backed up online${l.at ? ` ${when(l.at)}` : ""}`;
    return `<span><b>${t ? `Saved ${when(t)}` : "Saved"}</b><small>${online}</small></span>${!l && backupAsk() ? "" : `<button type="button" class="dg-btn" data-a="backupOpen">${l ? "Backup" : "Back up online"}</button>`}`;
  }
  // refresh the small status texts in place: a backup finishing must never move the page or steal focus
  function paintSaved() {
    const span = $("crSaved")?.querySelector("span"); if (span && car) { const t = document.createElement("template"); t.innerHTML = savedLine(); span.replaceWith(t.content.firstChild); }
    const st = $("crOnState"); if (st) st.textContent = stateLine();
  }
  function stateLine() {
    const l = Sync.link(), s = Sync.status(); if (!l) return TROUBLE[s] || "";
    return s === "clash" ? "Paused: there are two versions of this career." : s === "working" ? "Backing up…" : TROUBLE[s] || `Backed up${l.at ? ` ${when(l.at)}` : ""}.`;
  }
  // offered after a few games, then once more much later
  function backupAsk() {
    if (sandbox || Sync.link() || car.stage === "retired" || car.n < 3) return "";
    const no = car.seen.backupNo; if (no && (no.times > 1 || car.n - no.n < 40)) return "";
    return `<section class="cr-box is-gold" aria-labelledby="crAskH"><h3 class="cr-h3" id="crAskH">Keep ${esc(car.p.name)} safe</h3><p class="cr-note">Right now this career is only in this browser. Back it up online to keep it if the browser clears, and to play on another device.</p><div class="cr-grid2"><button type="button" class="dg-btn" data-a="backupOpen">Back it up</button><button type="button" class="dg-btn" data-a="backupNo">Not now</button></div></section>`;
  }
  // the first part of More, Settings
  function onlineBox() {
    if (sandbox) return "";
    const l = Sync.link(), msg = `<p class="cr-note" id="crOnMsg" role="status">${esc(onMsg)}</p>`; onMsg = "";
    const top = `<h3 class="cr-h3" id="crOnH" tabindex="-1">Online backup</h3>`;
    if (!l) return `${top}<p class="cr-note">Free, with no account or password. You get a private link that opens this career on any device, and the game keeps the backup up to date as you play.</p>
      <button type="button" class="dg-cta" data-a="backupOn">Back up my career</button>${msg}
      <label class="cr-lbl" for="crLinkIn">Have a private link already?</label><input id="crLinkIn" class="cr-link" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste it here"><button type="button" class="dg-btn" data-a="openLink">Open that career</button>`;
    return `${top}<p class="cr-note" id="crOnState">${esc(stateLine())}</p>
      <label class="cr-lbl" for="crLinkOut">Your private link</label><input id="crLinkOut" class="cr-link" readonly value="${esc(linkOf(l.code))}">
      <div class="cr-grid2"><button type="button" class="dg-btn" data-a="linkCopy">Copy link</button>${navigator.share ? `<button type="button" class="dg-btn" data-a="linkSend">Send to myself</button>` : `<button type="button" class="dg-btn" data-a="backupNow">Back up now</button>`}</div>${msg}
      <p class="cr-note">Save this link somewhere safe, like your notes. It's the only way back if this browser is cleared, and we can't look it up for you. Anyone who has it can open and change this career.</p>
      <div class="cr-grid2"><button type="button" class="dg-btn" data-a="backupOff">Stop on this device</button><button type="button" class="dg-btn cr-danger" data-a="backupDel">Delete online copy</button></div>`;
  }
  const say = (id, t) => { const m = $(id); if (m) m.textContent = t; };
  const copy = (text, id, done, field) => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => say(id, done), () => { if (field) { field.focus(); field.select(); say(id, "Press and hold the link to copy it."); } else say(id, text); });
  function toOnline() { tab = "more"; ui.sub.more = "set"; view = "hub"; render(); const h = $("crOnH"); if (h) { h.scrollIntoView({ block: "start" }); h.focus({ preventScroll: true }); } }
  const storyOf = (raw, t) => {
    const c = decode(raw); if (!c) return `<p class="cr-note">Can't be read.</p>`;
    return `<b>${esc(c.p.name)}</b><small>${esc(c.year)} · ${c.stage === "retired" ? "Retired" : esc(C.LV[c.level].name)} · Age ${esc(c.age)}</small><small>${c.n} featured game${c.n === 1 ? "" : "s"} played${c.game ? ", one in progress" : ""}</small>${t ? `<small>Saved ${when(t)}</small>` : ""}`;
  };
  // both devices were played without seeing each other
  function renderClash() {
    const c = Sync.clash();
    body().innerHTML = `${head("Which one do you want to keep?", "Two versions of this career")}
      <p class="cr-lead">This career was played on two devices before they could match up. Pick the one to go on with.</p>
      <section class="cr-box cr-ver"><h3 class="cr-h3">On this device</h3>${storyOf(get(LS), car.savedAt)}<button type="button" class="dg-btn" data-a="clash" data-v="here">Keep this one</button></section>
      <section class="cr-box cr-ver"><h3 class="cr-h3">Online copy</h3>${storyOf(c.raw, c.at)}<button type="button" class="dg-btn" data-a="clash" data-v="online">Keep this one</button></section>
      <p class="cr-note">The other one is kept on this device as the previous save, in More, Settings.</p><p class="cr-note" id="crOnMsg" role="status"></p>
      <button type="button" class="dg-btn" data-a="clashLater">Decide later</button>`;
  }
  // a private link was opened or pasted
  async function openInvite(text) {
    const code = self.DingersCareerSync.readCode(text);
    if (!code) return "That link isn't complete. Copy the whole thing and try again.";
    if (!Sync.able()) return TROUBLE.old;
    if (sandbox) return "Leave the sandbox first.";
    const mine = slots.find((id) => Sync.link(slotKey(id))?.code === code);
    if (mine) { if (mine !== active && !pickSlot(mine)) return ""; invite = null; open(); Sync.sync(); return ""; }
    invite = { code }; scene = shareView = null; $("career").classList.remove("is-scene"); open();
    const now = invite;
    try { now.copy = await Sync.fetchCopy(code); if (!decode(now.copy.raw)) { now.copy = null; now.err = TROUBLE.newer; } }
    catch (e) { const s = Sync.why(e); now.err = s === "deleted" ? "There's no career at that link. It may have been deleted, or part of the link is missing." : s === "offline" ? "Couldn't reach the online backup. Check your connection and try again." : TROUBLE[s] || TROUBLE.offline; now.retry = s !== "deleted"; }
    if (invite === now) render();
    return "";
  }
  function renderInvite() {
    const v = invite, c = v.copy;
    if (!c) { body().innerHTML = `${head("Bring back a career", "Online backup")}<p class="cr-lead" role="status">${v.err ? esc(v.err) : "Finding your career…"}</p>${v.retry ? `<button type="button" class="dg-cta" data-a="inviteTry">Try again</button>` : ""}<button type="button" class="dg-btn" data-a="inviteNo">${v.err ? "Back" : "Cancel"}</button>`; return; }
    const seed = decode(c.raw).seed, same = slots.find((id) => decode(get(slotKey(id)))?.seed === seed), empty = slots.find((id) => !get(slotKey(id)));
    const pick = same || empty;
    body().innerHTML = `${head("Bring back a career", "Online backup")}
      ${appNote()}
      <section class="cr-box cr-ver"><h3 class="cr-h3">Online copy</h3>${storyOf(c.raw, c.at)}</section>
      ${pick ? `<button type="button" class="dg-cta" data-a="invitePut" data-v="${pick}">Open it on this device</button><p class="cr-note">${same ? `This career is already in slot ${pick}. If the two differ, you'll choose which to keep.` : `It goes in slot ${pick}. Your other careers aren't touched.`} It stays backed up online as you play.</p>`
      : `<p class="cr-lead">All three career slots are full. Pick one to replace. It'll be kept as that slot's previous save.</p>${slots.map((id) => { const x = decode(get(slotKey(id))); return `<button type="button" class="dg-btn" data-a="invitePut" data-v="${id}">Replace slot ${id}: ${esc(x ? x.p.name : "unreadable save")}</button>`; }).join("")}`}
      <p class="cr-note" id="crOnMsg" role="status"></p><button type="button" class="dg-btn" data-a="inviteNo">Not now</button>`;
  }
  async function putInvite(id, b) {
    if(unsaved) return alert("Download your progress and retry saving first.");
    const v = invite, c = v.copy, k = slotKey(id), old = get(k), was = old && decode(old), same = was && was.seed === decode(c.raw).seed;
    if (old && !same) {
      const l = Sync.link(k);
      if (!confirm(`Replace ${was ? was.p.name : "the save"} in slot ${id}?${l ? " Its online backup stays, but copy its private link first or you won't be able to open it again." : ""}`)) return;
      if (!put(slotKey(id, "bak"), old)) return say("crOnMsg", TROUBLE.nospace);
      if (was) toHall(was);
    }
    b.disabled = true;
    if (!(await Sync.join(k, v.code, same ? null : c)) || !pickSlot(id)) { b.disabled = false; return say("crOnMsg", TROUBLE.nospace); }
    protect(); open(); Sync.sync();
  }
  // -> true when the button was one of these
  function online(a, v, b) {
    if (a === "copyGame") { copy(location.origin + location.pathname, "crAppMsg", "Copied. Paste it into Safari or Chrome."); return true; }
    if (a === "openLink") { openInvite($("crLinkIn").value).then((m) => m && say("crOnMsg", m)); return true; }
    if (a === "inviteNo") { invite = null; render(); return true; }
    if (a === "inviteTry") { openInvite(invite.code); return true; }
    if (a === "invitePut") { putInvite(v, b); return true; }
    if (!car) return false;
    if (a === "backupOpen") { toOnline(); return true; }
    if (a === "backupNo") { const no = car.seen.backupNo; car.seen.backupNo = { n: car.n, times: (no ? no.times : 0) + 1 }; save(); const y = body().scrollTop; render(); body().scrollTop = y; return true; }
    if (a === "backupOn") {
      b.disabled = true; b.textContent = "Backing up…"; const k = LS;
      Sync.turnOn().then((s) => { if (s === "ok") protect(); if (LS !== k) return; onMsg = s === "ok" ? "Backed up. Now save your private link." : TROUBLE[s]; if (tab === "more" && !$("career").hidden) toOnline(); });
      return true;
    }
    if (a === "backupNow") { Sync.sync(); return true; }
    if (a === "linkCopy") { copy($("crLinkOut").value, "crOnMsg", "Copied. Save it somewhere safe.", $("crLinkOut")); return true; }
    if (a === "linkSend") { navigator.share({ title: "My Dingers career", url: $("crLinkOut").value }).catch((e) => { if (e.name !== "AbortError") say("crOnMsg", "Try copying the link instead."); }); return true; }
    if (a === "backupOff") { if (confirm("Stop backing up from this device? The online copy stays, but only your private link can open it. Copy the link first.")) Sync.turnOff().then(() => { onMsg = "Stopped. Your career is still saved in this browser."; toOnline(); }); return true; }
    if (a === "backupDel") { if (confirm("Delete the online copy? The private link will stop working everywhere. Your career stays on this device. This can't be undone.")) Sync.remove().then((s) => { onMsg = s === "ok" ? "Online copy deleted. Your career is still saved in this browser." : TROUBLE[s === "deleted" ? "deleted" : "offline"]; toOnline(); }); return true; }
    if (a === "clashOpen") { clashLater = false; render(); return true; }
    if (a === "clashLater") { clashLater = true; render(); return true; }
    if (a === "clash") {
      const pick = body().querySelectorAll('[data-a="clash"]'); pick.forEach((x) => { x.disabled = true; });
      Sync.choose(v, (raw) => put(LSB, raw)).then((s) => { if (s === "nospace") { say("crOnMsg", TROUBLE.nospace); pick.forEach((x) => { x.disabled = false; }); } else { note = s === "ok" ? "Got it. Both places match now." : TROUBLE[s] || ""; render(); } });
      return true;
    }
    return false;
  }
  document.addEventListener("change", (e) => { if (e.target.id === "crSong" && self.DingersMusic?.playing) { self.DingersSound.walkup(e.target.value, { secs: 14 }); } }); // swapping songs while one plays plays the new one
  document.addEventListener("input", (e) => { if (!car && form && e.target.closest?.("#career .cr-form")) { readForm(); readLook(); keepDraft(); } });
  // leaving or switching apps: send what's waiting. Coming back: see whether another device has played on
  document.addEventListener("visibilitychange", () => { if (document.hidden) Sync.flush(); else Sync.sync(); });
  addEventListener("pagehide", () => Sync.flush());
  addEventListener("online", () => Sync.sync());

  document.addEventListener("change", (e) => {
    if(e.target.matches('input[name="timeline"]') && body().contains(e.target)){
      const el=e.target, picks=Array.from(body().querySelectorAll('input[name="timeline"]:checked'));
      const other=picks.find(p=>p!==el && car.book[p.value].y===car.book[el.value].y);
      if(el.checked && other) other.checked=false;
      else if(picks.length>5){ el.checked=false; $("timeMsg").textContent="Five years selected. Uncheck a year to add another."; return; }
      $("timeMsg").textContent=picks.filter(p=>p.checked).length+" of 5 years selected";
      return;
    }
    if(e.target.id==="statYear" || e.target.id==="statLevel" || e.target.id==="statSource"){
      const id=e.target.id, y=body().scrollTop;
      ui[id]=e.target.value;
      render();
      body().scrollTop=y;
      $(id)?.focus({preventScroll:true});
      return;
    }
    if (e.target.id === "crEdition") {
      if (e.target.value==="retired") return share("retire");
      const m=car.book.find(x=>x.id===e.target.value);
      share(m ? m.card ? "stage" : "mem" : "card",m?.id);
      $("crEdition").focus();
      return;
    }
    if (e.target.id !== "crFileIn" || !e.target.files || !e.target.files[0]) return;
    const f = e.target.files[0]; if (f.size > 4e6) { $("crCodeMsg").textContent = "That file is too big to be a backup."; return; }
    const input = e.target, target = KEY;
    f.text().then(code => {
      if (input.isConnected && KEY === target) restore(code);
    }, () => { if (input.isConnected) $("crCodeMsg").textContent = "That file couldn't be read."; });
  });
  // arrow keys move between the hub's tabs
  document.addEventListener("keydown", (e) => {
    const t = e.target.closest && e.target.closest("#career [role=tab]"); if (!t || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const all = Array.from(t.parentNode.querySelectorAll("[role=tab]")), i = all.indexOf(t), n = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
    e.preventDefault(); n.click();
  });
  $("careerBtn").addEventListener("click", open); homeBtn();
  if (new URLSearchParams(location.search).get("career")==="1" && !document.querySelector("dialog[open]")) {
    if (car || loadNote) showSlots(); else open();
  }
  Sync.sync();
  self.DingersCareerUI = { open, today, invited: (code) => { if (!A.inCareerPlay) openInvite(code).then((m) => m && alert(m)); }, paDone, left, pitched, booth, spot, get car() { return car; },
    get venueStyle(){
      if(car?.stage==="post")return car.post?.round===3?"final":"october";
      if(car?.game?.session==="Day game"||car?.game?.session==="Opening Day")return "day";
      if(car?.level==="R"&&car?.stage!=="callup")return "day"; // complex ball is played in the late morning sun, not under lights
      return "";
    },
    get venueLevel() {
      return scene?.id === "debut" || (car?.stage === "callup" && car.seen.callScene && (scene?.id !== "call" || scene.i >= 4)) ? "MLB" : car?.level || "COL";
    },
    get venuePark() { return car && C.parkFor(car,{home:true},this.venueLevel); } };
})();
