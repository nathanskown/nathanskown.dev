/* Dingers: Career mode screens. The rules are in career.js; each at-bat you play runs on the normal at-bat screen
   (app.js's DingersApp.careerAB), and comes back here when it's over. Saved on this device only, under its own key. */
(function () {
  "use strict";
  const C = self.DingersCareer, A = self.DingersApp, S = self.DingersSim, TM = A.teams;
  const LS = "dingers.career.v1";
  const $ = (id) => document.getElementById(id), esc = A.esc;
  let car = null;
  try { car = JSON.parse(localStorage.getItem(LS)) || null; } catch (e) { car = null; }
  if (car && car.v !== 1) car = null;
  function save() { try { localStorage.setItem(LS, JSON.stringify(car)); $("crSaveWarn").hidden = true; } catch (e) { $("crSaveWarn").hidden = false; } }
  let view = null, tab = "news", form = null, offers = null, draftStep = 0;
  const body = () => $("crBody");

  /* ---------- looks: the uniform for each team ---------- */
  function lookOf(t) {
    if (!t) return TM.byId.DGR;
    if (t.college) { const c = C.COL[t.id]; return { id: c.id, city: "", name: c.nick, a: c.a, b: c.b, pin: false, home: "#f4f2ec", hw: c.nick, rw: c.name, st: "b", cap: c.id[0], wall: "#163a28", hr: "" }; }
    if (t.mlb) return TM.byId[t.club];
    const p = TM.byId[t.club || t.parent]; // a minor league club in its big league club's colours, its own name on the chest
    return Object.assign({}, p, { id: t.id, city: t.city, name: t.name, hw: t.name, rw: t.city, cap: t.city[0], house: false });
  }
  const myTeamObj = () => (car.level === "COL" ? Object.assign({ college: true }, C.teamFor(car, "COL")) : car.level === "MLB" ? { mlb: true, club: car.club } : C.affiliate(car.club, car.level));
  const teamName = (t) => (t.mlb ? `${TM.byId[t.club].city} ${TM.byId[t.club].name}`.trim() : t.full);
  const oppName = (o) => (o.mlb ? teamName(o) : o.full);
  const lastName = (n) => String(n).trim().split(/\s+/).pop().slice(0, 12);
  const pct = (v) => C.f3(v);
  const lineWord = (l) => { const bits = [`${l.h} for ${l.ab}`]; if (l.hr) bits.push(l.hr > 1 ? `${l.hr} HR` : "HR"); if (l.d) bits.push(l.d > 1 ? `${l.d} doubles` : "double"); if (l.t) bits.push("triple"); if (l.rbi) bits.push(`${l.rbi} RBI`); if (l.bb) bits.push(l.bb > 1 ? `${l.bb} walks` : "walk"); if (l.sb) bits.push(`${l.sb} SB`); return bits.join(", "); };

  /* ---------- entry ---------- */
  function open() { view = null; A.setNo("Career"); A.show("career"); render(); }
  function render() {
    const b = body(); b.scrollTop = 0;
    if (!car) return view === "create" ? renderCreate() : view === "college" ? renderCollege() : renderIntro();
    const nx = C.next(car);
    if (view === "recap" && car.last) return renderRecap();
    if (nx.k === "choice") return renderChoice(nx.ev);
    if (nx.k === "showcaseEnd") { C.endShowcase(car); save(); return render(); }
    if (nx.k === "draft") return renderDraft();
    if (nx.k === "callup") return renderCallup();
    if (nx.k === "done") return renderDone();
    if (nx.k === "seasonEnd") return renderSeasonEnd();
    if (nx.k === "game") return renderGame();
    return renderHub();
  }
  function head(title, kicker) { return `<header class="cr-head"><p class="cr-kick">${esc(kicker || "Career")}</p><h2 id="crH">${esc(title)}</h2></header>`; }

  /* ---------- a new career ---------- */
  function renderIntro() {
    body().innerHTML = `${head("Career", "New")}
      <p class="cr-lead">Start in college, show the scouts what you've got in a three-game showcase, get drafted, and climb your club's real minor league ladder to the big leagues.</p>
      <ol class="cr-steps"><li><b>Showcase</b> Three games decide your draft spot. Go back to school if you don't like it.</li><li><b>Draft night</b> You pick the club that takes you.</li><li><b>The minors</b> Single-A, High-A, Double-A, Triple-A. Hit the farm director's mark to move up.</li><li><b>The call</b> Your first big league at-bat.</li></ol>
      <p class="cr-note">You only play the at-bats that matter. Your skill decides most of it; your ratings nudge things a little. Saved on this device only (you can make a backup code).</p>
      <button type="button" class="dg-cta" data-a="create">Create your player</button>`;
  }
  function renderCreate() {
    const f = form || (form = { name: "", num: "", bats: "R", pos: "SS", town: "", style: "balanced" });
    const seg = (k, opts) => `<div class="dg-seg" role="group">${opts.map(([v, l]) => `<button type="button" data-f="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${l}</button>`).join("")}</div>`;
    body().innerHTML = `${head("Create your player", "Career")}
      <div class="cr-form">
        <div class="cr-row2"><label>Name <input id="crName" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(f.name)}" placeholder="First Last"></label>
        <label>Number <input id="crNum" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${esc(f.num)}" placeholder="27"></label></div>
        <label>Hometown <input id="crTown" maxlength="24" autocomplete="off" value="${esc(f.town)}" placeholder="Your town"></label>
        <p class="cr-lbl">Bats</p>${seg("bats", [["R", "Right"], ["L", "Left"], ["S", "Switch"]])}
        <p class="cr-lbl">Position</p><div class="cr-grid4" role="group">${C.POS.map((p) => `<button type="button" class="dg-btn" data-f="pos" data-v="${p}" aria-pressed="${f.pos === p}" aria-label="${C.POS_NAME[p]}">${p}</button>`).join("")}</div>
        <p class="cr-lbl">Style</p><div class="cr-grid2" role="group">${Object.entries(C.STYLES).map(([k, s]) => `<button type="button" class="cr-opt" data-f="style" data-v="${k}" aria-pressed="${f.style === k}"><b>${s.name}</b><small>${s.note}</small></button>`).join("")}</div>
      </div>
      <p class="cr-err" id="crErr" role="alert"></p>
      <button type="button" class="dg-cta" data-a="toCollege">Next: pick a college</button>
      <button type="button" class="dg-btn" data-a="intro">Back</button>`;
  }
  function readForm() { form.name = $("crName").value.replace(/[^\p{L}\p{M}' .-]/gu, "").trim(); form.num = $("crNum").value.replace(/\D/g, "").slice(0, 2); form.town = $("crTown").value.replace(/[<>]/g, "").trim(); }
  function renderCollege() {
    if (!offers) { const r = S.rng("dingers-career-offers|" + Date.now()), by = (p) => C.COLLEGES.filter((c) => c.prestige === p).sort(() => r() - 0.5); offers = [by(3)[0], by(2)[0], by(2)[1], by(1)[0]]; }
    body().innerHTML = `${head("Pick a college", "Scholarship offers")}
      <p class="cr-lead">Four programs want you. Bigger programs mean more scouts, and tougher pitching.</p>
      <div class="cr-list">${offers.map((c) => `<button type="button" class="cr-offer" data-a="college" data-v="${c.id}" style="--a:${A.fillOf(c.a)};--b:${c.b}"><span class="cr-sw" aria-hidden="true"></span><span><b>${esc(c.name)} ${esc(c.nick)}</b><small>${"★".repeat(c.prestige)}<span class="dg-sr">${c.prestige} star${c.prestige > 1 ? "s" : ""}</span> · ${esc(C.PRESTIGE[c.prestige])}</small></span></button>`).join("")}</div>
      <button type="button" class="dg-btn" data-a="create">Back</button>`;
  }

  /* ---------- the hub: your season ---------- */
  function goalLine() {
    const G = car.goal; if (!G) return "";
    const s = C.slash(C.goalStats(car)), left = Math.max(0, G.games - (car.lvGames - G.start));
    return `<p class="cr-goal"><b>Farm director's mark</b> ${pct(G.ops)} OPS over ${G.games} games here. You're at ${pct(s.ops)}, ${left} game${left === 1 ? "" : "s"} to go.${C.overall(car.r) < G.gate ? ` Your tools also need to reach ${G.gate} overall (now ${C.overall(car.r)}).` : ""}</p>`;
  }
  function seasonLine() { const st = car.season.stats, s = C.slash(st); return st.pa ? `${pct(s.avg)} / ${pct(s.obp)} / ${pct(s.slg)} · ${st.hr} HR · ${st.rbi} RBI` : "No at-bats yet"; }
  function renderHub() {
    const t = myTeamObj(), lv = C.LV[car.level], se = car.season, col = car.level === "COL";
    const nextG = se.played + 1, label = col ? `Showcase game ${nextG} of ${se.feat}` : `Featured game ${nextG} of ${se.feat}`;
    body().innerHTML = `${head(teamName(t), `${car.year} · ${lv.name}${col ? "" : ` · ${se.w}-${se.l}`}`)}
      <div class="cr-me"><span class="cr-num">#${esc(car.p.num)}</span><span><b>${esc(car.p.name)}</b><small>${C.POS_NAME[car.p.pos]} · Bats ${car.p.bats === "S" ? "both" : car.p.bats === "L" ? "left" : "right"} · Age ${car.age} · ${C.overall(car.r)} overall</small></span></div>
      <p class="cr-season">${esc(seasonLine())}</p>
      ${car.injury ? `<p class="cr-warn">Playing through a sore ${esc(car.injury.part)}: less pop for about ${car.injury.games} more games.</p>` : ""}
      ${goalLine()}
      <section class="cr-next" aria-labelledby="crNextH"><h3 id="crNextH">${esc(label)}</h3>
        <p class="cr-sub">${col ? "Scouts in the stands. Four at-bats." : "Four at-bats. The games in between are simulated."}</p>
        <button type="button" class="dg-cta" data-a="play">Play the game</button>
        <button type="button" class="dg-btn" data-a="simGame">Sim this game</button></section>
      <div class="dg-tabs cr-tabs" role="tablist" aria-label="Career">${[["news", "News"], ["stats", "Stats"], ["player", "Player"], ["scout", "Report"], ["more", "More"]].map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}"${tab === k ? "" : ' tabindex="-1"'}>${l}</button>`).join("")}</div>
      <div class="cr-pane" role="tabpanel">${pane()}</div>`;
  }
  function pane() {
    if (tab === "stats") return statsPane();
    if (tab === "player") return playerPane();
    if (tab === "scout") return scoutPane();
    if (tab === "more") return morePane();
    return `<ul class="cr-news">${car.news.slice(0, 25).map((n) => `<li class="is-${n.kind || "x"}"><small>${n.y}</small> ${esc(n.t)}</li>`).join("")}</ul>`;
  }
  function statsPane() {
    const row = (y, lv, s) => { const x = C.slash(s); return `<tr><th scope="row">${y}</th><td>${lv}</td><td>${s.g}</td><td>${pct(x.avg)}</td><td>${s.hr}</td><td>${s.rbi}</td><td>${pct(x.ops)}</td></tr>`; };
    const rows = [];
    for (const se of car.seasons) for (const [lv, s] of Object.entries(se.byLevel)) if (s.pa) rows.push(row(se.year, C.LV[lv].short, s));
    for (const [lv, s] of Object.entries(car.season.byLevel)) if (s.pa) rows.push(row(car.season.year, C.LV[lv].short, s));
    return `<table class="cr-table"><thead><tr><th scope="col">Year</th><th scope="col">Level</th><th scope="col">G</th><th scope="col">AVG</th><th scope="col">HR</th><th scope="col">RBI</th><th scope="col">OPS</th></tr></thead>
      <tbody>${rows.join("") || `<tr><td colspan="7">No games yet</td></tr>`}</tbody><tfoot>${row("Total", "", car.career)}</tfoot></table>
      <p class="cr-note">${car.career.bb} walks, ${car.career.k} strikeouts, ${car.career.sb} steals, ${car.career.d} doubles, ${car.career.t} triples.</p>`;
  }
  function playerPane() {
    return `<ul class="cr-rates">${C.RATINGS.map(([k, n, note]) => { const v = Math.round(car.r[k]); return `<li><span><b>${n}</b><small>${note}</small></span><span class="cr-bar" aria-hidden="true"><i style="width:${((v - 20) / 60) * 100}%"></i></span><b class="cr-val">${v}</b></li>`; }).join("")}</ul>
      <p class="cr-note">20 to 80, the scouts' scale: 50 is a big league regular. You grow with training and at-bats, fastest while you're young.${car.draft ? ` Signed for ${C.money(car.draft.bonus)} (pick ${car.draft.pick}), which pays for better coaching.` : ""}</p>`;
  }
  function scoutPane() {
    const rows = Object.entries(car.scout).filter(([, s]) => s.seen >= 3).sort((a, b) => b[1].seen - a[1].seen);
    const w = C.weakness(car);
    return `${w ? `<p class="cr-warn">Pitchers have noticed: you're struggling with ${S.PITCHES[w.t].name.toLowerCase()}s, so you'll see more of them until you adjust.</p>` : `<p class="cr-note">Pitchers study the at-bats you play. Chase or miss one pitch a lot and they'll feed you more of it.</p>`}
      <table class="cr-table"><thead><tr><th scope="col">Pitch</th><th scope="col">Seen</th><th scope="col">Missed</th><th scope="col">Chased</th><th scope="col">Hits</th></tr></thead>
      <tbody>${rows.map(([t, s]) => `<tr><th scope="row">${S.PITCHES[t].short}</th><td>${s.seen}</td><td>${s.sw ? Math.round((s.miss / s.sw) * 100) + "%" : "–"}</td><td>${s.ball ? Math.round((s.chase / s.ball) * 100) + "%" : "–"}</td><td>${s.hit}</td></tr>`).join("") || `<tr><td colspan="5">Play some at-bats first</td></tr>`}</tbody></table>
      <p class="cr-note">Missed: swings that missed. Chased: swings at pitches out of the zone.</p>`;
  }
  function morePane() {
    return `<h3 class="cr-h3">Backup code</h3><p class="cr-note">Your career lives on this device. Copy this code somewhere safe to move it to another device or bring it back.</p>
      <button type="button" class="dg-btn" data-a="copyCode">Copy backup code</button><p class="cr-note" id="crCodeMsg" role="status"></p>
      <h3 class="cr-h3">Restore</h3><label class="cr-lbl" for="crCodeIn">Paste a backup code</label><textarea id="crCodeIn" rows="2" spellcheck="false"></textarea>
      <button type="button" class="dg-btn" data-a="restore">Restore this career</button>
      <h3 class="cr-h3">Start over</h3><button type="button" class="dg-btn cr-danger" data-a="wipe">Delete this career</button>`;
  }

  /* ---------- game day ---------- */
  function renderGame() {
    const g = car.game, t = myTeamObj(), live = car.live;
    const k = g.i < C.PAS ? g.inns[g.i] : 9, sc = C.scoreAt(g, Math.min(9, k));
    const rows = g.inns.map((inn, i) => {
      const p = g.pas[i];
      if (p) return `<li class="is-done"><span class="cr-pa-n">${i + 1}</span><span><b class="${p.kind === "HR" || p.walkoff ? "is-big" : ["1B", "2B", "3B", "BB"].includes(p.kind) ? "is-good" : ""}">${esc(p.banner)}</b><small>${esc(C.ord(p.inn))} inning${p.runs ? ` · ${p.runs} RBI` : ""}${p.dist ? ` · ${p.dist} ft` : ""}${p.sim ? " · simmed" : ""}</small></span></li>`;
      if (i === g.i) return `<li class="is-now"><span class="cr-pa-n">${i + 1}</span><span><b>Up next</b><small>${esc(C.ord(inn))} inning</small></span></li>`;
      return `<li><span class="cr-pa-n">${i + 1}</span><span><b>Later</b><small>${esc(C.ord(inn))} inning</small></span></li>`;
    }).join("");
    const done = g.i >= C.PAS;
    const sc2 = done ? null : C.moment(car, g);
    body().innerHTML = `${head(`${g.home ? "vs" : "at"} ${oppName(g.opp)}`, `${car.level === "COL" ? `Showcase game ${car.season.played + 1} of ${car.season.feat}` : `${C.LV[car.level].name} · game ${car.season.played + 1} of ${car.season.feat}`}`)}
      <p class="cr-score"><span>${esc(t.id || "")}</span> <b>${sc.us}</b> <span class="cr-dash">–</span> <b>${sc.them}</b> <span>${esc(g.opp.id)}</span></p>
      <ol class="cr-pas">${rows}</ol>
      ${done ? `<button type="button" class="dg-cta" data-a="final">See the final</button>` : live ? `<p class="cr-sit">You left in the middle of this at-bat (count ${live.gs.b}-${live.gs.s}).</p><button type="button" class="dg-cta" data-a="resume">Finish the at-bat</button>` : `
        <p class="cr-sit"><b>${esc(sc2.title)}</b>${esc(sc2.goal)}. ${esc(sc2.pitcher)} on the mound, a ${sc2.ph === "R" ? "righty" : "lefty"} up to ${sc2.velo + 1} mph.</p>
        <button type="button" class="dg-cta" data-a="stepIn">Step in</button>
        <button type="button" class="dg-btn" data-a="simPA">Let the sim bat for you</button>`}
      <button type="button" class="dg-btn" data-a="hub">Back to the clubhouse</button>`;
  }
  function stepIn() {
    const g = car.game, sc = C.moment(car, g), t = myTeamObj();
    car.live = { sc, gs: S.newState(sc), log: [] }; save();
    play(car.live);
  }
  function play(live) {
    const g = car.game, t = myTeamObj();
    A.careerAB({ sc: live.sc, gs: live.gs, log: live.log, label: g.debut ? "Big league debut" : car.level === "COL" ? "Showcase" : C.LV[car.level].name, team: lookOf(Object.assign({}, t, t.college ? {} : {})), opp: lookOf(g.opp), name: lastName(car.p.name), num: car.p.num });
  }
  // the at-bat screen calls these
  function pitched(game) { if (!car || !car.live || car.live.sc.key !== game.sc.key) return; car.live.gs = game.gs; car.live.log = game.log; save(); }
  function left(game) {
    const r = game.log[game.log.length - 1].res, g = car.game;
    if (g && g.debut) return "Your first big league at-bat is in the books.";
    if (r.walkoff) return "You walked it off!";
    const sc = C.scoreAt(g, g.inns[g.i]), us = sc.us + (r.runs || 0);
    return `${g.i + 1 < C.PAS ? `Back to the dugout. ${C.PAS - g.i - 1} at-bat${C.PAS - g.i - 1 === 1 ? "" : "s"} left.` : "That's your last at-bat of the game."} Score: ${us}-${sc.them}.`;
  }
  function paDone(game) {
    if (!car || !car.game) return A.goHome();
    C.recordPA(car, game.sc, game.gs, game.log);
    if (car.game.debut) { C.finishDebut(car); save(); A.leave(); return open(); }
    save(); A.leave(); open();
  }

  /* ---------- after the game ---------- */
  function finish() { const rc = C.finishGame(car); save(); view = "recap"; render(); return rc; }
  function renderRecap() {
    const g = car.last, t = myTeamObj(), L = g.line, bt = g.between;
    const bl = bt && bt.line.g ? bt.line : null;
    body().innerHTML = `${head(g.won ? "Win" : "Loss", `Final${g.extra ? ` in ${g.extra}` : ""}${g.walkoff ? " · walk-off" : ""}`)}
      <p class="cr-score"><span>${g.home ? "vs" : "at"} ${esc(g.opp)}</span> <b>${g.us}</b><span class="cr-dash">–</span><b>${g.them}</b></p>
      <p class="cr-season"><b>You:</b> ${esc(lineWord(L))}</p>
      <p class="cr-quote">${esc(g.scouts)}</p>
      ${bl ? `<p class="cr-note">Over the next ${bl.g} games (simulated): ${esc(lineWord(bl))}. The team went ${bt.w}-${bt.l}.</p>` : ""}
      ${g.promo && g.promo.to ? `<p class="cr-promo">${g.promo.to === "MLB" ? "You're going to the big leagues." : `Promoted to ${C.LV[g.promo.to].name}: the ${esc(C.affiliate(car.club, g.promo.to).full)}.`}</p>` : g.promo && g.promo.stay ? `<p class="cr-warn">Missed the farm director's mark (${pct(g.promo.ops)} OPS against ${pct(g.promo.need)}). New mark set.</p>` : ""}
      <h3 class="cr-h3">Before the next game: pick a focus</h3>
      <div class="cr-grid2" role="group">${C.TRAIN.map(([k, n, note]) => `<button type="button" class="cr-opt" data-a="train" data-v="${k}"><b>${n}</b><small>${note}</small></button>`).join("")}</div>`;
  }

  /* ---------- the story's choices ---------- */
  function renderChoice(ev) {
    body().innerHTML = `${head(ev.title, "Decision")}
      <p class="cr-lead">${esc(ev.text)}</p>
      <div class="cr-list">${ev.choices.map(([k, l, note]) => `<button type="button" class="cr-opt" data-a="choose" data-id="${ev.id}" data-v="${k}"><b>${esc(l)}</b><small>${esc(note)}</small></button>`).join("")}</div>`;
  }

  /* ---------- draft night ---------- */
  function renderDraft() {
    const d = car.draft;
    if (!draftStep) {
      const seedN = parseInt(String(car.seed).slice(-3), 36) || 1, from = Math.max(1, d.pick - 7), rows = [];
      for (let p = from; p < d.pick; p++) {
        const rv = p === car.rival.pick, club = rv && car.rival.club ? car.rival.club : C.clubAt(p), nm = rv ? car.rival.name : C.nameAt(p, seedN);
        rows.push(`<li${rv ? ' class="is-rival"' : ""} style="animation-delay:${(p - from) * 0.35}s"><span>${p}</span><b>${esc(nm)}</b><small>${esc(TM.byId[club].name)}${rv ? " · your rival" : ""}</small></li>`);
      }
      body().innerHTML = `${head("Draft night", `${d.year} draft · ${C.roundWord(d.round)}`)}
        <p class="cr-lead">The commissioner steps to the podium. ${car.rival.pick < d.pick ? `${esc(car.rival.name)} is about to go off the board.` : "Your name could come any minute."}</p>
        <ol class="cr-draft">${rows.join("")}<li class="is-you" style="animation-delay:${(d.pick - from) * 0.35}s"><span>${d.pick}</span><b>${esc(car.p.name)}</b><small>On the clock</small></li></ol>
        <button type="button" class="dg-cta" data-a="draftPick">Who takes you?</button>`;
      return;
    }
    body().innerHTML = `${head("Pick your club", `Pick ${d.pick} · ${C.roundWord(d.round)}`)}
      <p class="cr-lead">Choose the club that drafts you. You'll climb its real minor league teams.</p>
      <div class="dg-teams cr-clubs" role="group" aria-label="Clubs">${C.CLUBS.map((id) => { const t = TM.byId[id]; return `<button type="button" class="dg-team" data-a="club" data-v="${id}" style="--a:${A.fillOf(t.a)};--b:${t.b}" aria-label="${esc(`${t.city} ${t.name}`.trim())}"><b>${id}</b><small>${esc(t.name)}</small></button>`; }).join("")}</div>`;
  }

  /* ---------- the call-up and the end of stage one ---------- */
  function renderCallup() {
    const t = TM.byId[car.club];
    body().innerHTML = `${head("The call", `${C.LV.AAA.name} · ${esc(C.affiliate(car.club, "AAA").full)}`)}
      <p class="cr-lead">The manager waves you into his office after the game. He's smiling. "Pack a bag. You're going to ${esc(t.city || "the big leagues")}. The ${esc(t.name)} want you in the lineup tomorrow."</p>
      ${car.p.town ? `<p class="cr-note">Your phone is already buzzing: half of ${esc(car.p.town)} is booking flights.</p>` : ""}
      <button type="button" class="dg-cta" data-a="debut">Step in for your first big league at-bat</button>`;
  }
  function renderDone() {
    const d = car.debut || {}, path = car.seasons.concat(car.season.stats.pa ? [Object.assign({}, car.season, { level: Object.keys(car.season.byLevel).pop() || car.season.level })] : []).map((s) => `<li><b>${s.year}</b> ${esc(s.level === "COL" ? s.team : Object.keys(s.byLevel || {}).filter((k) => s.byLevel[k].pa).map((k) => C.LV[k].name).join(", ") || C.LV[s.level].name)} <small>${esc(lineWord(s.stats))}</small></li>`).join("");
    const cs = C.slash(car.career);
    body().innerHTML = `${head("You made it", "The big leagues")}
      <p class="cr-lead">First big league at-bat: <b>${esc(d.banner || "")}</b>${d.dist && d.kind === "HR" ? `, ${d.dist} feet` : ""} against ${esc(d.opp || "")}. Drafted at pick ${car.draft.pick} by the ${esc(teamName({ mlb: true, club: car.club }))}, debut at age ${car.age}.</p>
      <p class="cr-season">Career on the way up: ${pct(cs.avg)} / ${pct(cs.obp)} / ${pct(cs.slg)}, ${car.career.hr} HR, ${car.career.rbi} RBI</p>
      <ol class="cr-path">${path}</ol>
      <p class="cr-note">Full big league seasons, the playoffs and the World Series come in the next part of Career mode. Your player is saved and will carry over.</p>
      <div class="dg-tabs cr-tabs" role="tablist" aria-label="Career">${[["news", "News"], ["stats", "Stats"], ["player", "Player"], ["more", "More"]].map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}"${tab === k ? "" : ' tabindex="-1"'}>${l}</button>`).join("")}</div>
      <div class="cr-pane" role="tabpanel">${pane()}</div>`;
  }
  function renderSeasonEnd() {
    const se = car.season, s = C.slash(se.stats);
    body().innerHTML = `${head("Season over", `${se.year} · ${esc(se.team)}`)}
      <p class="cr-season">${pct(s.avg)} / ${pct(s.obp)} / ${pct(s.slg)} · ${se.stats.hr} HR · ${se.stats.rbi} RBI · ${se.stats.g} games</p>
      <p class="cr-note">Team record: ${se.w}-${se.l}. Over the winter you'll grow a little, most of all while you're young.</p>
      <button type="button" class="dg-cta" data-a="nextSeason">On to ${se.year + 1}</button>`;
  }

  /* ---------- taps ---------- */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#career button"); if (!b) return;
    const a = b.dataset.a, v = b.dataset.v;
    if (b.dataset.tab) { tab = b.dataset.tab; return render(); }
    if (b.dataset.f) { if (form && $("crName")) readForm(); form[b.dataset.f] = v; return renderCreate(); }
    if (a === "create") { view = "create"; return render(); }
    if (a === "intro") { view = null; form = null; return render(); }
    if (a === "toCollege") { readForm(); if (form.name.length < 2) { $("crErr").textContent = "Give your player a name."; $("crName").focus(); return; } view = "college"; return render(); }
    if (a === "college") {
      car = C.newCareer({ name: form.name, num: form.num === "" ? 27 : Number(form.num), bats: form.bats, pos: form.pos, town: form.town, style: form.style, college: v });
      save(); view = null; tab = "news"; offers = null; return render();
    }
    if (!car) return;
    if (a === "play") { C.startGame(car); save(); return render(); }
    if (a === "simGame") { const g = C.startGame(car); while (g.i < C.PAS) C.simPA(car, g); return finish(); }
    if (a === "stepIn") return stepIn();
    if (a === "resume") return play(car.live);
    if (a === "simPA") { C.simPA(car, car.game); save(); return render(); }
    if (a === "final") return finish();
    if (a === "hub") { view = null; return render(); }
    if (a === "train") { C.train(car, v); view = null; save(); return render(); }
    if (a === "choose") { C.resolve(car, b.dataset.id, v); save(); view = null; return render(); }
    if (a === "draftPick") { draftStep = 1; return render(); }
    if (a === "club") { C.drafted(car, v); draftStep = 0; save(); return render(); }
    if (a === "debut") { C.startDebut(car); const g = car.game, sc = C.moment(car, g); car.live = { sc, gs: S.newState(sc), log: [] }; save(); return play(car.live); }
    if (a === "nextSeason") { C.endSeason(car); save(); return render(); }
    if (a === "copyCode") { const code = C.exportCode(car); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => { $("crCodeMsg").textContent = "Copied. Keep it somewhere safe."; }, () => { $("crCodeMsg").textContent = code; }); return; }
    if (a === "restore") { const c = C.importCode($("crCodeIn").value); if (!c) { $("crCodeMsg").textContent = "That code didn't work. Check it was copied whole."; return; } if (!confirm("Replace the career on this device with the one in this code?")) return; car = c; save(); tab = "news"; return render(); }
    if (a === "wipe") { if (!confirm(`Delete ${car.p.name}'s career from this device? This can't be undone.`)) return; car = null; form = null; localStorage.removeItem(LS); view = null; return render(); }
  });
  $("careerBtn").addEventListener("click", open);
  self.DingersCareerUI = { open, paDone, left, pitched, get car() { return car; } };
})();
