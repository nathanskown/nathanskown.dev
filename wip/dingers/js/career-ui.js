/* Dingers: Career mode screens. The rules are in career.js; each at-bat you play runs on the normal at-bat screen
   (app.js's DingersApp.careerAB), and comes back here when it's over. Saved on this device only, under its own key. */
(function () {
  "use strict";
  const C = self.DingersCareer, A = self.DingersApp, S = self.DingersSim, TM = A.teams, ST = self.DingersCareerStory;
  const LS = "dingers.career.v1";
  const $ = (id) => document.getElementById(id), esc = A.esc;
  let car = null;
  try { car = JSON.parse(localStorage.getItem(LS)) || null; } catch (e) { car = null; }
  if (car && car.v !== 1) car = null;
  if (car) C.migrate(car);
  function save() { try { localStorage.setItem(LS, JSON.stringify(car)); $("crSaveWarn").hidden = true; } catch (e) { $("crSaveWarn").hidden = false; } }
  let view = null, tab = "news", form = null, offers = null, draftStep = 0, scene = null, dressedFor = "";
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

  // the 3D player behind the clubhouse: your uniform and your look
  const SKIN_HEX = ["#c79a7c", "#a87a5b", "#7f5638", "#573a25", "#dcb293", "#b88a6a"], HAIR_HEX = ["#3a2a1e", "#1a1512", "#7a4a26", "#4e3220", "#a8916e", "#5a3a22"];
  function lookP(p) { const l = p.look; return { face: { skin: l.skin, hair: l.hair, whiskers: l.whiskers, eyeBlack: l.eyeBlack }, gear: { bat: l.bat, gloves: l.gloves, cleats: l.cleats, helmet: l.helmet } }; }
  function dress() {
    if (!A.dress) return;
    const p = car ? car.p : form && form.look ? { look: form.look } : null; if (!p) return A.dress(null);
    const t = car ? lookOf(myTeamObj()) : TM.byId.DGR, L = lookP(p);
    A.dress({ team: t, opp: TM.byId.DGR, name: car ? lastName(car.p.name) : lastName(form.name || ""), num: car ? car.p.num : form.num || 27, face: L.face, gear: L.gear });
  }
  /* ---------- entry ---------- */
  function open() { view = null; A.setNo("Career"); A.show("career"); dress(); render(); }
  function render() {
    const b = body(); b.scrollTop = 0; $("career").classList.remove("is-look");
    if (scene) return renderScene();
    if (!car) return view === "create" ? renderCreate() : view === "look" ? renderLook() : view === "college" ? renderCollege() : renderIntro();
    const nx = C.next(car);
    if (view === "look") return renderLook();
    if (view === "recap" && car.last) return renderRecap();
    if (nx.k === "scene") { car.scenes.shift(); save(); return playScene(nx.sc); }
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
      <p class="cr-note">Along the way: bus breakdowns, host families, a radio guy who can't say your name, a rival who texts too much, a shop for your signing bonus, awards, a trophy case and a few cutscenes.</p>
      <p class="cr-note">You only play the at-bats that matter. Your skill decides most of it; your ratings nudge things a little. Saved on this device only (you can make a backup code).</p>
      <button type="button" class="dg-cta" data-a="create">Create your player</button>`;
  }
  function renderCreate() {
    const f = form || (form = newForm());
    const seg = (k, opts) => `<div class="dg-seg" role="group">${opts.map(([v, l]) => `<button type="button" data-f="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${l}</button>`).join("")}</div>`;
    body().innerHTML = `${head("Create your player", "Career")}
      <div class="cr-form">
        <div class="cr-row2"><label>Name <input id="crName" maxlength="16" autocomplete="off" spellcheck="false" value="${esc(f.name)}" placeholder="First Last"></label>
        <label>Number <input id="crNum" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${esc(f.num)}" placeholder="27"></label></div>
        <label>Hometown <input id="crTown" maxlength="24" autocomplete="off" value="${esc(f.town)}" placeholder="Your town"></label>
        <p class="cr-lbl">Bats</p>${seg("bats", [["R", "Right"], ["L", "Left"], ["S", "Switch"]])}
        <p class="cr-lbl">Throws</p>${seg("throws", [["R", "Right"], ["L", "Left"]])}
        <p class="cr-lbl">Position</p><div class="cr-grid4" role="group">${C.POS.map((p) => `<button type="button" class="dg-btn" data-f="pos" data-v="${p}" aria-pressed="${f.pos === p}" aria-label="${C.POS_NAME[p]}">${p}</button>`).join("")}</div>
        <p class="cr-lbl">Style</p><div class="cr-grid2" role="group">${Object.entries(C.STYLES).map(([k, s]) => `<button type="button" class="cr-opt" data-f="style" data-v="${k}" aria-pressed="${f.style === k}"><b>${s.name}</b><small>${s.note}</small></button>`).join("")}</div>
      </div>
      <p class="cr-err" id="crErr" role="alert"></p>
      <button type="button" class="dg-cta" data-a="toLook">Next: look and personality</button>
      <button type="button" class="dg-btn" data-a="intro">Back</button>`;
  }
  function newForm() { return { name: "", num: "", bats: "R", throws: "R", pos: "SS", town: "", style: "balanced", nick: "", height: 73, build: "athletic", personality: "grinder", song: ST.SONGS[0], celebrate: ST.CELEBRATIONS[0], look: { skin: 0, hair: 0, whiskers: null, eyeBlack: true, bat: "ash", gloves: "team", cleats: "black", helmet: "gloss" } }; }
  const feet = (h) => `${Math.floor(h / 12)}'${h % 12}"`;
  // look and personality: for a new player (form) or your player (from More)
  function renderLook() {
    const f = car ? car.p : form, L = f.look, edit = !!car;
    const seg = (k, opts, o) => `<div class="dg-seg" role="group"${o && o.lbl ? ` aria-label="${o.lbl}"` : ""}>${opts.map(([v, l]) => `<button type="button" data-lk="${k}" data-v="${v}" aria-pressed="${String((k.startsWith("look.") ? L[k.slice(5)] : f[k])) === String(v)}">${l}</button>`).join("")}</div>`;
    const sw = (k, hex, names) => `<div class="cr-sws" role="group">${hex.map((c, i) => `<button type="button" class="cr-swb" data-lk="look.${k}" data-v="${i}" aria-pressed="${L[k] === i}" aria-label="${names ? names[i] : `Tone ${i + 1}`}" style="--c:${c}"></button>`).join("")}</div>`;
    const G = ST.GEAR; $("career").classList.add("is-look");
    body().innerHTML = `${head("Look and personality", edit ? "Your player" : "Career")}
      <div class="cr-form">
        <p class="cr-lbl">Personality</p><div class="cr-grid2" role="group">${Object.entries(ST.PERSONALITY).map(([k, x]) => `<button type="button" class="cr-opt" data-lk="personality" data-v="${k}" aria-pressed="${f.personality === k}"${edit ? " disabled" : ""}><b>${x.name}</b><small>${x.note}</small></button>`).join("")}</div>
        ${edit ? `<p class="cr-note">Personality is set for the career.</p>` : ""}
        <label>Nickname (optional) <input id="crNick" maxlength="18" autocomplete="off" spellcheck="false" value="${esc(f.nick || "")}" placeholder="Leave blank to earn one"></label>
        <p class="cr-lbl cr-inl">Height: <b id="crHt">${feet(f.height)}</b></p>
        <div class="cr-row2 cr-ht"><button type="button" class="dg-btn" data-lk="height" data-v="-1" aria-label="Shorter">−</button><button type="button" class="dg-btn" data-lk="height" data-v="1" aria-label="Taller">+</button></div>
        <p class="cr-lbl">Build</p>${seg("build", Object.entries(ST.BUILDS))}
        ${edit ? "" : `<p class="cr-note">Lean: a step quicker. Stocky: a bit more pop, a step slower.</p>`}
        <p class="cr-lbl">Skin tone</p>${sw("skin", SKIN_HEX)}
        <p class="cr-lbl">Hair</p>${sw("hair", HAIR_HEX, ST.HAIR_NAMES)}
        <p class="cr-lbl">Face</p>${seg("look.whiskers", ST.WHISKERS.map(([v, n]) => [v || "", n]))}
        ${seg("look.eyeBlack", [["true", "Eye black"], ["false", "No eye black"]])}
        <p class="cr-lbl">Bat</p>${seg("look.bat", G.bat)}
        <p class="cr-lbl">Batting gloves</p>${seg("look.gloves", G.gloves)}
        <p class="cr-lbl">Cleats</p>${seg("look.cleats", G.cleats)}
        <p class="cr-lbl">Helmet</p>${seg("look.helmet", G.helmet)}
        <label class="cr-lbl" for="crSong">Walk-up song</label><select id="crSong" class="cr-sel">${ST.SONGS.map((x) => `<option${f.song === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>
        <label class="cr-lbl" for="crCele">Home run celebration</label><select id="crCele" class="cr-sel">${ST.CELEBRATIONS.map((x) => `<option${f.celebrate === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>
      </div>
      <p class="cr-note">Looks are just for looks: only personality and build touch your ratings, and only a little.</p>
      ${edit ? `<button type="button" class="dg-cta" data-a="lookDone">Done</button>` : `<button type="button" class="dg-cta" data-a="toCollege">Next: pick a college</button><button type="button" class="dg-btn" data-a="create">Back</button>`}`;
  }
  function readLook() {
    const f = car ? car.p : form; if (!$("crNick")) return;
    f.nick = $("crNick").value.replace(/[<>"]/g, "").trim().slice(0, 18); f.song = $("crSong").value; f.celebrate = $("crCele").value;
  }
  function readForm() { if (!$("crName")) return; form.name = $("crName").value.replace(/[^\p{L}\p{M}' .-]/gu, "").trim(); form.num = $("crNum").value.replace(/\D/g, "").slice(0, 2); form.town = $("crTown").value.replace(/[<>]/g, "").trim(); }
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
    if (dressedFor !== car.level + car.club) { dressedFor = car.level + car.club; dress(); }
    const t = myTeamObj(), lv = C.LV[car.level], se = car.season, col = car.level === "COL";
    const nextG = se.played + 1, label = col ? `Showcase game ${nextG} of ${se.feat}` : `Featured game ${nextG} of ${se.feat}`;
    body().innerHTML = `${head(teamName(t), `${car.year} · ${lv.name}${col ? "" : ` · ${se.w}-${se.l}`}`)}
      <div class="cr-me"><span class="cr-num">#${esc(car.p.num)}</span><span><b>${esc(car.p.name)}</b><small>${car.p.nick ? `"${esc(car.p.nick)}" · ` : ""}${C.POS_NAME[car.p.pos]} · Bats ${car.p.bats === "S" ? "both" : car.p.bats === "L" ? "left" : "right"} · Age ${car.age} · ${C.overall(car.r)} overall</small></span></div>
      <p class="cr-season">${esc(seasonLine())}</p>
      ${chips()}
      ${car.crew ? `<p class="cr-crew">${col ? "Coach" : "Manager"} <b>${esc(car.crew.mgr)}</b> · Roommate <b>${esc(car.crew.mate)}</b></p>` : ""}
      ${car.injury ? `<p class="cr-warn">Playing through a sore ${esc(car.injury.part)}: less pop for about ${car.injury.games} more games.</p>` : ""}
      ${goalLine()}
      <section class="cr-next" aria-labelledby="crNextH"><h3 id="crNextH">${esc(label)}</h3>
        <p class="cr-sub">${col ? "Scouts in the stands. Four at-bats." : "Four at-bats. The games in between are simulated."}</p>
        <button type="button" class="dg-cta" data-a="play">Play the game</button>
        <button type="button" class="dg-btn" data-a="simGame">Sim this game</button></section>
      <div class="dg-tabs cr-tabs" role="tablist" aria-label="Career">${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}"${tab === k ? "" : ' tabindex="-1"'}>${l}</button>`).join("")}</div>
      <div class="cr-pane" role="tabpanel">${pane()}</div>`;
  }
  const TABS = [["news", "News"], ["stats", "Stats"], ["player", "Player"], ["scout", "Scout"], ["shop", "Shop"], ["more", "More"]];
  const chemWord = (c) => (c >= 2 ? "loved" : c >= 1 ? "liked" : c <= -2 ? "on thin ice" : c <= -1 ? "so-so" : "fine");
  const trustWord = (t) => (t >= 2 ? "big fan" : t >= 1 ? "likes you" : t <= -2 ? "frustrated" : t <= -1 ? "unsure" : "neutral");
  function chips() {
    const c = [`<li><small>Fans</small><b>${Math.round(car.fans)}</b></li>`, `<li><small>Clubhouse</small><b>${chemWord(car.chem)}</b></li>`, `<li><small>${car.level === "COL" ? "Coach" : "Front office"}</small><b>${trustWord(car.trust)}</b></li>`, `<li><small>Bank</small><b>${cash(car.cash)}</b></li>`];
    if (car.rank) c.push(`<li><small>Prospect</small><b>${car.rank <= 100 ? `No. ${car.rank}` : "unranked"}</b></li>`);
    return `<ul class="cr-chips">${c.join("")}</ul>`;
  }
  const cash = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `$${Math.round(v / 1000)}K` : `$${Math.round(v).toLocaleString("en-US")}`);
  function pane() {
    if (tab === "shop") return shopPane();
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
  function card() {
    const t = lookOf(myTeamObj()), p = car.p, col = A.fillOf(t.a), cs = C.slash(car.career);
    const flip = car.career.pa ? `${pct(cs.avg)} AVG · ${car.career.hr} HR · ${car.career.rbi} RBI` : "Rookie card";
    return `<figure class="cr-bcard" style="--a:${col};--b:${t.b}"><div class="cr-bc-top"><span class="cr-bc-pos">${p.pos}</span><span class="cr-bc-team">${esc(t.name || "")}</span></div>
      <div class="cr-bc-mid"><span class="cr-bc-num">${esc(p.num)}</span></div>
      <figcaption><b>${esc(p.name)}</b>${p.nick ? `<i>"${esc(p.nick)}"</i>` : ""}<small>${flip}</small></figcaption></figure>
      <dl class="cr-bio"><div><dt>Bats / Throws</dt><dd>${p.bats === "S" ? "Switch" : p.bats} / ${p.throws}</dd></div><div><dt>Height</dt><dd>${feet(p.height)}, ${ST.BUILDS[p.build].toLowerCase()}</dd></div>
      <div><dt>Hometown</dt><dd>${esc(p.town || "Somewhere")}</dd></div><div><dt>College</dt><dd>${esc(C.COL[car.college].name)}</dd></div>
      <div><dt>Personality</dt><dd>${ST.PERSONALITY[p.personality].name}</dd></div><div><dt>Walk-up</dt><dd>"${esc(p.song)}"</dd></div>
      <div><dt>Celebration</dt><dd>${esc(p.celebrate)}</dd></div>${car.draft && car.draft.club ? `<div><dt>Drafted</dt><dd>${car.draft.year}, pick ${car.draft.pick}</dd></div>` : ""}</dl>`;
  }
  function trophies() {
    const got = ST.TROPHIES.filter(([k]) => car.trophies[k]).length;
    return `<h3 class="cr-h3">Trophy case <small>${got} of ${ST.TROPHIES.length}</small></h3>
      <ul class="cr-trophies">${ST.TROPHIES.map(([k, n, how]) => { const t = car.trophies[k]; return `<li class="${t ? "is-got" : ""}"><b>${esc(n)}</b><small>${t ? `${t.y}, age ${t.age}` : esc(how)}</small></li>`; }).join("")}</ul>
      ${car.awards.length ? `<h3 class="cr-h3">Awards</h3><ul class="cr-news">${car.awards.slice().reverse().map((a) => `<li class="is-big"><small>${a.y}</small> ${esc(a.name.replace(/^a /, ""))}</li>`).join("")}</ul>` : ""}`;
  }
  function shopPane() {
    const sea = (it) => it.kind === "season" ? " · this season" : it.kind === "repeat" ? " · any time" : "";
    return `<p class="cr-note">Bank: <b>${cash(car.cash)}</b>. ${car.level === "COL" ? "College players can't be paid, so the big stuff waits until you sign. Summer-job money buys the small stuff." : "Your bonus and minor league pay go here. Spend it on getting better, or on a truck."}</p>
      <ul class="cr-shop">${ST.SHOP.map((it) => { const own = it.kind !== "repeat" && car.perks[it.id], can = !own && car.cash >= it.cost && (car.level !== "COL" || it.cost <= 900); return `<li><span><b>${esc(it.name)}</b><small>${esc(it.note)}${sea(it)}</small></span><button type="button" class="dg-btn" data-a="buy" data-v="${it.id}"${can ? "" : " disabled"}>${own ? "Owned" : cash(it.cost)}</button></li>`; }).join("")}</ul>
      <p class="cr-note" id="crShopMsg" role="status"></p>`;
  }
  function playerPane() {
    return `${card()}<ul class="cr-rates">${C.RATINGS.map(([k, n, note]) => { const v = Math.round(car.r[k]); return `<li><span><b>${n}</b><small>${note}</small></span><span class="cr-bar" aria-hidden="true"><i style="width:${((v - 20) / 60) * 100}%"></i></span><b class="cr-val">${v}</b></li>`; }).join("")}</ul>
      <p class="cr-note">20 to 80, the scouts' scale: 50 is a big league regular. You grow with training and at-bats, fastest while you're young.${car.draft ? ` Signed for ${C.money(car.draft.bonus)} (pick ${car.draft.pick}), which pays for better coaching.` : ""}</p>${trophies()}`;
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
    return `<h3 class="cr-h3">Your look</h3><p class="cr-note">Change your gear, face, walk-up song and celebration any time.</p><button type="button" class="dg-btn" data-a="look">Change your look</button>
      <h3 class="cr-h3">Backup code</h3><p class="cr-note">Your career lives on this device. Copy this code somewhere safe to move it to another device or bring it back.</p>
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
    A.careerAB({ sc: live.sc, gs: live.gs, log: live.log, label: g.debut ? "Big league debut" : car.level === "COL" ? "Showcase" : C.LV[car.level].name, team: lookOf(Object.assign({}, t, t.college ? {} : {})), opp: lookOf(g.opp), name: lastName(car.p.name), num: car.p.num, face: lookP(car.p).face, gear: lookP(car.p).gear });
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
    save(); A.leave(); dressedFor = ""; open();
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
      ${L.hr ? `<p class="cr-note">${esc(celeWord(car.p.celebrate))}</p>` : ""}
      ${bl ? `<p class="cr-note">Over the next ${bl.g} games (simulated): ${esc(lineWord(bl))}. The team went ${bt.w}-${bt.l}.</p>` : ""}
      ${g.promo && g.promo.to ? `<p class="cr-promo">${g.promo.to === "MLB" ? "You're going to the big leagues." : `Promoted to ${C.LV[g.promo.to].name}: the ${esc(C.affiliate(car.club, g.promo.to).full)}.`}</p>` : g.promo && g.promo.stay ? `<p class="cr-warn">Missed the farm director's mark (${pct(g.promo.ops)} OPS against ${pct(g.promo.need)}). New mark set.</p>` : ""}
      <h3 class="cr-h3">Before the next game: pick a focus</h3>
      <div class="cr-grid2" role="group">${C.TRAIN.map(([k, n, note]) => `<button type="button" class="cr-opt" data-a="train" data-v="${k}"><b>${n}</b><small>${note}</small></button>`).join("")}</div>`;
  }

  const celeWord = (c) => ({ "Bat flip": "Bat flip: launched. The pitcher is still watching it.", "Slow trot": "The slow trot. You may have stopped to look at the scoreboard.", "Point to the sky": "A point to the sky rounding third.", "Helmet tap": "A helmet tap at the plate: all business.", "Dugout dance": "The dugout dance. Even the bat boy joined in." })[c] || "";
  /* ---------- the story's choices ---------- */
  function renderChoice(ev) {
    body().innerHTML = `${head(ev.title, "Decision")}
      <p class="cr-lead">${esc(ev.text)}</p>
      ${ev.story ? chips() : ""}
      <div class="cr-list">${ev.choices.map(([k, l, note]) => `<button type="button" class="cr-opt" data-a="choose" data-id="${ev.id}" data-v="${k}"><b>${esc(l)}</b><small>${esc(note)}</small></button>`).join("")}</div>`;
  }

  /* ---------- cutscenes: letterboxed cards over the ballpark, tap to go on ---------- */
  // each card: [camera shot, small heading, big line, the words]
  function scenesFor(sc) {
    const p = car.p, nm = p.name, first = nm.split(/\s+/)[0], town = p.town || "your hometown", col = C.COL[car.college], cr = car.crew || {};
    const club = car.club ? TM.byId[car.club] : null, clubFull = club ? `${club.city} ${club.name}`.trim() : "";
    const t = C.teamFor(car, car.level), say = (x) => `\u201c${x}\u201d`;
    if (sc.id === "recruit") return [
      ["home", "Last spring", `${town}, 6:12 a.m.`, `Your phone buzzes on the nightstand. Unknown number. You almost don't answer.`],
      ["locker", "The call", `${col.name} ${col.nick}`, `${say(`This is Coach ${cr.mgr || "Hollis"}. We've watched you since you were fifteen. We've got a scholarship with your name on it.`)} Your mom is already crying in the kitchen.`],
      ["locker", "Fall", "Freshman year", `A dorm room the size of a batting cage. A roommate, ${cr.mate || "a kid from two states over"}, who ${cr.quirk || "snores"}. A locker with your name spelled right. Mostly.`],
      ["celebrate", "This spring", "The showcase", `Three games. Every big league club will have a scout behind home plate with a radar gun and a notebook. No pressure.`]];
    if (sc.id === "draft") { const d = car.draft; return [
      ["home", `${d.year} draft`, "Draft night", `${p.town ? `A living room in ${p.town}` : "Your folks' living room"}. Twenty-three relatives. One TV. Four kinds of dip. Your uncle has been refreshing his phone for three hours.`],
      ["celebrate", `Round ${d.round}, pick ${d.pick}`, "The commissioner steps up", `${say(`With the ${A.ordinal(d.pick)} pick in the ${d.year} draft, the ${clubFull} select...`)}`],
      ["celebrate", "", nm.toUpperCase(), `${C.POS_NAME[p.pos]}, ${col.name}. The room explodes. The dog knocks over the dip. Your phone gets 212 texts in four minutes.`],
      ["locker", "Later that night", "A text", `${car.rival.pick && car.rival.pick < d.pick ? `${car.rival.name} went ${d.pick - car.rival.pick} pick${d.pick - car.rival.pick === 1 ? "" : "s"} earlier. The text just says: ${say("see you up there. I'll save you a seat.")}` : `${car.rival.name} is still waiting to hear a name called. You decide not to text. You decide to text. You type ${say("good luck")} and delete it four times.`}`]]; }
    if (sc.id === "bus") return [
      ["home", "Your first pro assignment", `${t.full}`, `A bus leaves the team hotel at 5:40 a.m. You're the last one on. The only open seat is next to the bathroom.`],
      ["locker", "Hour three", "Meet the roommate", `${cr.mate} introduces himself, then explains that he ${cr.quirk}. You nod like this is normal. It is, it turns out.`],
      ["locker", "The clubhouse", `Manager ${cr.mgr}`, `He looks at you for a long time. Then: ${say(cr.line)} That's the whole meeting.`],
      ["celebrate", `${t.city}`, "Welcome to the minors", `Dollar hot dogs. A mascot nobody can identify. A crowd of 4,000 that knows every player's name. Yours is on the scoreboard, spelled right this time.`]];
    if (sc.id === "promo") { const lv = C.LV[sc.to]; return [
      ["locker", "After the game", "The manager's office", `${say("Close the door.")} Your stomach drops. Then he grins. ${say(`You're going to ${lv.name}. Bus leaves at six. Don't miss it.`)}`],
      ["home", lv.name, `${t.full}`, `New town, new clubhouse, harder pitching. Your new roommate is ${cr.mate}, who ${cr.quirk}. Manager ${cr.mgr}'s first words to you: ${say(cr.line)}`]]; }
    if (sc.id === "allstar") return [
      ["celebrate", `${car.year} All-Star Game`, "You're an All-Star", `Your folks drive nine hours to watch one inning. Your dad wears a jersey with your name on it that he had made at the mall. It's spelled wrong. He doesn't care. Neither do you.`]];
    if (sc.id === "call") return [
      ["locker", "11:48 p.m.", "The phone rings", `A hotel room on the road. You're half asleep. It's the manager, and he never calls this late.`],
      ["locker", `Manager ${cr.mgr}`, "Pack a bag", `${say(`Kid. You're going up. The ${club.name} want you in the lineup tomorrow. Don't let me down... actually, you can't let me down anymore. Go.`)}`],
      ["home", "Midnight", "Calling home", `You call ${p.town ? `home to ${p.town}` : "home"}. Nobody says actual words for about a minute. Then your mom starts booking flights for eleven people.`],
      ["celebrate", club.city || club.name, "The big leagues", `A locker with ${nm.toUpperCase()} ${p.num} already over it. A clubhouse that smells like new leather. Somebody hands you a bat with your name burned into it.`]];
    if (sc.id === "debut") return [
      ["celebrate", "Tonight's lineup", "Your big league debut", `Your family is in section 112. They have a sign. The sign has glitter on it. You can see it from the dugout.`],
      ["home", "The PA announcer", `${say(`Now batting... making a major league debut... number ${p.num}...`)}`, `${p.nick ? `${say(`${first} \u2018${p.nick}\u2019 ${nm.split(/\s+/).slice(1).join(" ")}!`)}` : say(`${nm}!`)} The walk-up song, \u201c${p.song}\u201d, starts. Forty thousand people hear it for the first time. You hear your heartbeat.`]];
    return [];
  }
  function playScene(sc) { const cards = scenesFor(sc); if (!cards.length) return render(); scene = { cards, i: 0, after: sc.after }; renderScene(); }
  function renderScene() {
    const c = scene.cards[scene.i], last = scene.i === scene.cards.length - 1;
    A.shot(c[0]); $("career").classList.add("is-scene");
    body().innerHTML = `<div class="cr-scene" role="group" aria-roledescription="cutscene" aria-label="${esc(c[2])}">
      <p class="cr-scene-kick">${esc(c[1])}</p><h2 class="cr-scene-big" id="crH">${esc(c[2])}</h2><p class="cr-scene-txt">${esc(c[3])}</p>
      <p class="cr-scene-dots" aria-hidden="true">${scene.cards.map((x, i) => `<i class="${i === scene.i ? "is-on" : ""}"></i>`).join("")}</p>
      <div class="cr-scene-btns"><button type="button" class="dg-cta" data-a="sceneNext">${last ? "Continue" : "Next"}</button>${last ? "" : `<button type="button" class="dg-btn" data-a="sceneSkip">Skip</button>`}</div></div>`;
    const b = body().querySelector(".cr-scene .dg-cta"); if (b) b.focus({ preventScroll: true });
  }
  function sceneEnd() { const after = scene && scene.after; scene = null; $("career").classList.remove("is-scene"); A.shot("locker"); if (after) return after(); render(); }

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
    if (!car.seen.callScene) { car.seen.callScene = 1; save(); return playScene({ id: "call" }); }
    const t = TM.byId[car.club];
    body().innerHTML = `${head("The call", `${C.LV.AAA.name} · ${esc(C.affiliate(car.club, "AAA").full)}`)}
      <p class="cr-lead">One flight, one sleepless night, and a locker with your name over it. Tonight the ${esc(t.name)} have you in the lineup${car.fans >= 60 ? ", and the clubhouse attendant says your jersey is already selling in the team store" : ""}.</p>
      ${car.p.town ? `<p class="cr-note">Your phone is already buzzing: half of ${esc(car.p.town)} is booking flights.</p>` : ""}
      <button type="button" class="dg-cta" data-a="debut">Step in for your first big league at-bat</button>`;
  }
  function renderDone() {
    const d = car.debut || {}, path = car.seasons.concat(car.season.stats.pa ? [Object.assign({}, car.season, { level: Object.keys(car.season.byLevel).pop() || car.season.level })] : []).map((s) => `<li><b>${s.year}</b> ${esc(s.level === "COL" ? s.team : Object.keys(s.byLevel || {}).filter((k) => s.byLevel[k].pa).map((k) => C.LV[k].name).join(", ") || C.LV[s.level].name)} <small>${esc(lineWord(s.stats))}</small></li>`).join("");
    const cs = C.slash(car.career);
    body().innerHTML = `${head("You made it", "The big leagues")}
      <p class="cr-lead">First big league at-bat: <b>${esc(d.banner || "")}</b>${d.dist && d.kind === "HR" ? `, ${d.dist} feet` : ""} against ${esc(d.opp || "")}. Drafted at pick ${car.draft.pick} by the ${esc(teamName({ mlb: true, club: car.club }))}, debut at age ${car.age}.</p>
      <p class="cr-season">Career on the way up: ${pct(cs.avg)} / ${pct(cs.obp)} / ${pct(cs.slg)}, ${car.career.hr} HR, ${car.career.rbi} RBI</p>
      <p class="cr-note">${ST.TROPHIES.filter(([k]) => car.trophies[k]).length} of ${ST.TROPHIES.length} trophies${car.awards.length ? `, ${car.awards.length} award${car.awards.length > 1 ? "s" : ""}` : ""}, ${Math.round(car.fans)} fans${car.bestRank && car.bestRank <= 100 ? `, best prospect ranking No. ${car.bestRank}` : ""}${car.p.nick ? `, and a nickname: \u201c${esc(car.p.nick)}\u201d` : ""}.</p>
      <ol class="cr-path">${path}</ol>
      <p class="cr-note">Full big league seasons, the playoffs and the World Series come in the next part of Career mode. Your player is saved and will carry over.</p>
      <div class="dg-tabs cr-tabs" role="tablist" aria-label="Career">${[["news", "News"], ["stats", "Stats"], ["player", "Player"], ["shop", "Shop"], ["more", "More"]].map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}"${tab === k ? "" : ' tabindex="-1"'}>${l}</button>`).join("")}</div>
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
    if (b.dataset.lk) {
      readLook(); const f = car ? car.p : form, k = b.dataset.lk, y = body().scrollTop;
      if (k === "height") f.height = Math.max(66, Math.min(79, f.height + Number(v)));
      else if (k.startsWith("look.")) { const kk = k.slice(5); f.look[kk] = kk === "skin" || kk === "hair" ? Number(v) : kk === "eyeBlack" ? v === "true" : kk === "whiskers" ? v || null : v; }
      else f[k] = v;
      renderLook(); body().scrollTop = y; dress(); if (car) save();
      const again = body().querySelector(`[data-lk="${k}"][data-v="${CSS.escape(v)}"]`); if (again) again.focus({ preventScroll: true });
      return;
    }
    if (a === "create") { readLook(); view = "create"; return render(); }
    if (a === "intro") { view = null; form = null; return render(); }
    if (a === "toLook") { readForm(); if (form.name.length < 2) { $("crErr").textContent = "Give your player a name."; $("crName").focus(); return; } view = "look"; render(); dress(); return; }
    if (a === "toCollege") { readLook(); view = "college"; return render(); }
    if (a === "college") {
      car = C.newCareer(Object.assign({}, form, { num: form.num === "" ? 27 : Number(form.num), college: v }));
      save(); view = null; tab = "news"; offers = null; dress(); return render();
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
    if (a === "debut") return playScene({ id: "debut", after: () => { C.startDebut(car); const g = car.game, sc = C.moment(car, g); car.live = { sc, gs: S.newState(sc), log: [] }; save(); play(car.live); } });
    if (a === "sceneNext") { if (scene.i < scene.cards.length - 1) { scene.i++; return renderScene(); } return sceneEnd(); }
    if (a === "sceneSkip") return sceneEnd();
    if (a === "buy") { const ok = C.buy(car, v); save(); render(); const m = $("crShopMsg"); if (m) m.textContent = ok ? "Bought. It's in the news." : "Not enough in the bank."; return; }
    if (a === "look") { view = "look"; return render(); }
    if (a === "lookDone") { readLook(); save(); view = null; dress(); return render(); }
    if (a === "nextSeason") { C.endSeason(car); save(); return render(); }
    if (a === "copyCode") { const code = C.exportCode(car); (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => { $("crCodeMsg").textContent = "Copied. Keep it somewhere safe."; }, () => { $("crCodeMsg").textContent = code; }); return; }
    if (a === "restore") { const c = C.importCode($("crCodeIn").value); if (!c) { $("crCodeMsg").textContent = "That code didn't work. Check it was copied whole."; return; } if (!confirm("Replace the career on this device with the one in this code?")) return; car = C.migrate(c); save(); tab = "news"; dress(); return render(); }
    if (a === "wipe") { if (!confirm(`Delete ${car.p.name}'s career from this device? This can't be undone.`)) return; car = null; form = null; localStorage.removeItem(LS); view = null; dress(); return render(); }
  });
  $("careerBtn").addEventListener("click", open);
  self.DingersCareerUI = { open, paDone, left, pitched, get car() { return car; } };
})();
