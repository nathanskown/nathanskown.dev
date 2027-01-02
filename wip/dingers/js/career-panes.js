/* Dingers: Career mode, the hub's five tabs (Home, Player, Stats, Clubhouse, More) and the shareable cards.
   Read-only views of the career: career-ui.js owns the flow, the taps and the saving. Everything a screen shows comes
   from the career itself (career.js, career-life.js, career-world.js); nothing here changes a rating or a game. */
(function () {
  "use strict";
  const C = self.DingersCareer, L = self.DingersCareerLife, W = self.DingersCareerWorld, ST = self.DingersCareerStory, S = self.DingersSim, A = self.DingersApp;
  const TM = A.teams, esc = A.esc, R = self.DingersCareerRooms; // the front office's pages (career-rooms.js)
  const AI = self.DingersCareerAims;
  const pct = (v) => C.f3(v);
  const cash = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e8 ? 0 : 1)}M` : v >= 1e4 ? `$${Math.round(v / 1000)}K` : `$${Math.round(v).toLocaleString("en-US")}`);
  const lineWord = (l) => { const bits = [`${l.h} for ${l.ab}`]; if (l.hr) bits.push(l.hr > 1 ? `${l.hr} HR` : "HR"); if (l.d) bits.push(l.d > 1 ? `${l.d} doubles` : "double"); if (l.t) bits.push("triple"); if (l.rbi) bits.push(`${l.rbi} RBI`); if (l.bb) bits.push(l.bb > 1 ? `${l.bb} walks` : "walk"); if (l.sb) bits.push(`${l.sb} SB`); return bits.join(", "); };
  const feet = (h) => `${Math.floor(h / 12)}'${h % 12}"`;
  const clubFull = (id) => { const t = TM.byId[id]; return t ? `${t.city} ${t.name}`.trim() : id; };
  // a team's look: the big league club, a minor league club in its parent's colours, or a made-up college
  function lookOf(t) {
    if (!t) return TM.byId.DGR;
    if (t.college) { const c = C.COL[t.id]; return { id: c.id, city: "", name: c.nick, a: c.a, b: c.b, pin: false, home: "#f4f2ec", hw: c.nick, rw: c.name, st: "b", cap: c.id[0], wall: "#163a28", hr: "" }; }
    if (t.mlb) return TM.byId[t.club];
    const p = TM.byId[t.club || t.parent];
    return Object.assign({}, p, { id: t.id, tag: t.tag || (t.complex ? t.club : undefined), city: t.city, name: t.name, hw: t.name, rw: t.city, st: "affiliate", cap: t.city[0], house: false });
  }
  const myTeam = (car) => (car.level === "COL" ? Object.assign({ college: true }, C.teamFor(car, "COL")) : car.level === "MLB" ? { mlb: true, club: car.club } : C.affiliate(car.club, car.level));
  // the team a memory happened with, found by its name: the card keeps that club's colours after you move on
  function teamOf(car, m) {
    if (m.level === "COL") return Object.assign({ college: true }, C.teamFor(car, "COL"));
    for (const club of C.CLUBS) {
      if (clubFull(club) === m.team) return { mlb: true, club };
      for (const lv of ["AAA", "AA", "A+", "A"]) { const t = C.affiliate(club, lv); if (t.full === m.team) return t; }
    }
    return myTeam(car);
  }
  // a team's second colour for small words on its dark card: lightened until it can be read (4.5 to 1)
  function inkOn(c, bg) {
    const rgb = (h) => { const s = h.slice(1), f = s.length === 3 ? s.replace(/./g, "$&$&") : s; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
    const lum = (v) => v.map((x) => x / 255).reduce((n, x, i) => n + [0.2126, 0.7152, 0.0722][i] * (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), 0);
    const from = rgb(c), back = lum(rgb(bg).map((x) => x * 0.65)); let now = from;
    for (let k = 1; k <= 20 && (lum(now) + 0.05) / (back + 0.05) < 4.5; k++) now = from.map((x) => Math.round(x + (255 - x) * k / 20));
    return `rgb(${now.join(",")})`;
  }
  const teamName = (t) => (t.mlb ? clubFull(t.club) : t.full);
  const meter = (v, max, cls, label) => `<span class="cr-meter${cls ? " " + cls : ""}" role="img" aria-label="${esc(label || `${Math.round(v)} of ${max}`)}"><i style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></i></span>`;
  // a section that opens on a tap, and stays the way you left it when the page redraws. open: how it starts
  const folds = {};
  const fold = (key, title, note, inside, open) => `<details class="cr-more cr-fold" data-fold="${key}"${folds[key] ?? open ? " open" : ""}><summary>${title}${note ? `<small>${note}</small>` : ""}</summary><div class="cr-in">${inside}</div></details>`;
  if (typeof document !== "undefined") document.addEventListener("click", (e) => { const s = e.target.closest?.("[data-fold] > summary"); if (s) folds[s.parentNode.dataset.fold] = !s.parentNode.open; }, true);
  // long lists start short, with a button for the rest
  const cut = (list, ui, key, n) => list.slice(0, n + ((ui.sub["more-" + key] || 0) * n * 2));
  const rest = (list, ui, key, n, words) => { const left = list.length - cut(list, ui, key, n).length; return left > 0 ? `<button type="button" class="dg-btn" data-a="moreList" data-v="${key}">Show more ${words} (${left} left)</button>` : ""; };
  const sub = (name, items, cur) => `<div class="dg-seg cr-sub" role="group">${items.map(([k, l]) => `<button type="button" data-sub="${name}" data-v="${k}" aria-pressed="${cur === k}">${l}</button>`).join("")}</div>`;

  /* ---------- Home: what's next, where you stand, today's goals, the paper, the feed ---------- */
  function home(car, ui) {
    return `${car.level === "COL" ? showcase(car) : car.level === "MLB" ? race(car) + chase(car) : ready(car)}${division(car)}${paper(car, 1)}`;
  }
  // a round number close enough to feel
  function chase(car) {
    const x = C.Y.chase(car); if (!x) return ""; const N = x.n.toLocaleString("en-US");
    return `<section class="cr-box"><h3 class="cr-h3">${N} career ${x.word} <small>${x.left} to go</small></h3><div class="cr-ready">${meter(x.pct, 100, "", `${x.v} of ${x.n} career ${x.word}`)}<b>${x.v.toLocaleString("en-US")}</b></div><p class="cr-note">Regular-season big league ${x.word}. They'll stop the game when you get there.</p>${formLine(car)}</section>`;
  }
  // the last few featured games in one line, for the boxes about where you're headed. October gets a line of its own, and never a share of a season total
  function formLine(car) {
    if (!AI || car.stage === "retired") return ""; const row = (f, lead, tail) => { if (!f) return ""; const [did, where] = AI.lately(f); return `<p class="cr-note"><b>${lead}: ${esc(did)}</b> ${esc(where)}${tail}</p>`; };
    return row(AI.form(car), "Lately", "") + row(AI.form(car, true), "October", " These never count toward a regular-season total.");
  }
  // the long goal: what's left, how you've been going, your best. The goals themselves are picked just above this
  function road(car) {
    const x = AI && AI.trail(car, C); if (!x) return ""; const N = (n) => n.toLocaleString("en-US");
    const top = x.step ? `<p class="cr-lead"><b>${esc(x.step[0])}.</b></p><p class="cr-note">${esc(x.step[1])}</p>` : `<p class="cr-lead"><b>${N(x.left)} ${esc(x.unit)} to go.</b>${x.lines.length ? " " + esc(x.lines[0]) : ""}</p>
      ${x.n > 1 ? `<div class="cr-ready">${meter(x.v, x.n, "", `${x.scope}: ${N(x.v)} of ${N(x.n)}`)}<b>${N(x.v)}</b></div><p class="cr-note">${esc(x.scope)}: ${N(x.v)} of ${N(x.n)}.${x.since ? " " + esc(x.since) : ""}</p>` : ""}`;
    return `<section class="cr-box" aria-labelledby="crRoad"><h3 class="cr-h3" id="crRoad">The long road <small>${esc(x.t)}</small></h3>
      ${top}${formLine(car)}${x.moved ? `<p class="cr-note">${esc(x.moved)}</p>` : ""}${x.best.map((b) => `<p class="cr-note">${esc(b)}</p>`).join("")}
      ${x.fresh ? '<p class="cr-note">After your first featured game, your last five games and your personal bests show up here.</p>' : ""}</section>`;
  }
  // the standings table: your division in the majors; in the minors your league, then the big league club's division
  function divTable(d, me, cap) {
    let rows = d.rows;
    if (cap && rows.length > cap) { const i = rows.findIndex((x) => x.id === me); rows = i < cap ? rows.slice(0, cap) : rows.slice(0, cap - 1).concat(rows[i]); }
    return `<div class="cr-scroll"><table class="cr-table"><thead><tr><th scope="col">Team</th><th scope="col">W</th><th scope="col">L</th><th scope="col">GB</th></tr></thead>
      <tbody>${rows.map((x) => `<tr class="${x.id === me ? "is-me" : ""}"><th scope="row">${esc(x.short || x.name)}${x.id === me ? '<span class="dg-sr"> (your team)</span>' : ""}</th><td>${x.w}</td><td>${x.l}</td><td>${x.gb ? x.gb.toFixed(1) : "–"}</td></tr>`).join("")}</tbody></table></div>`;
  }
  const myDiv = (L) => W.standings(L).find((d) => d.rows.some((x) => x.id === L.us));
  function division(car) {
    if (!car.league || car.level === "COL") return "";
    if (car.level === "MLB") { const d = myDiv(car.league); return d ? `<section class="cr-box"><h3 class="cr-h3">${esc(d.name)} <small>${car.league.day >= car.league.total ? "Final" : `Day ${car.league.day} of ${car.league.total}`}</small></h3>${divTable(d, car.league.us)}</section>` : ""; }
    const farm = W.standings(car.league)[0], big = C.parentLeague(car), bd = big && myDiv(big);
    return `<section class="cr-box"><h3 class="cr-h3">${esc(C.LV[car.level].name)} standings <small>Day ${Math.min(car.league.day, car.league.total)} of ${car.league.total}</small></h3>${divTable(farm, car.league.us, 6)}
      ${bd ? `<h4 class="cr-h4">${esc(clubFull(car.club))} · ${esc(bd.name)}</h4>${divTable(bd, big.us)}<p class="cr-note">The big league club, about ${big.day} ${big.day === 1 ? "game" : "games"} into its season.</p>` : ""}</section>`;
  }
  function showcase(car) {
    const sc = car.season.showcase; if (!sc || !sc.pa) return `<section class="cr-box"><h3 class="cr-h3">The showcase</h3><p class="cr-note">Three games with every club's scouts behind home plate. Your draft spot comes from these games and your tools.</p></section>`;
    const p = C.projection(car);
    return `<section class="cr-box"><h3 class="cr-h3">Draft projection</h3><p class="cr-big">${esc(C.roundWord(p.round))}</p><p class="cr-note">Somewhere around picks ${p.lo} to ${p.hi}, after ${car.season.played} of ${car.season.feat} showcase games (${pct(C.slash(sc).ops)} OPS).</p></section>`;
  }
  function ready(car) {
    const R = C.readiness(car); if (!R) return "";
    const nxt = C.LV[R.next].name, P = R.parts, here = Math.max(R.games, car.season.games.filter((x) => x.lv === car.level && !x.post).length);
    const wait=Math.max(0,R.min-R.games), line=C.slash(car.lvStats);
    const review=wait?`First promotion check in ${wait} featured game${wait===1?"":"s"}.`:"Checked after each featured game.";
    const eta = R.pct >= 100 ? (R.games >= R.min ? "Ready. The call could come after any game." : `Ready, once you've played ${R.min} games here.`) : R.eta != null ? `About ${R.eta} more game${R.eta === 1 ? "" : "s"} at this pace.` : R.stalled ? "On hold. More games alone won't bring the call." : "Pick up the pace to get on the farm director's radar.";
    return `<section class="cr-box" aria-labelledby="crRdy"><h3 class="cr-h3" id="crRdy">Promotion readiness <small>${esc(nxt)}</small></h3>
      <div class="cr-ready">${meter(Math.min(R.pct, 100), 100, R.pct >= 100 ? "is-go" : "", `${Math.min(R.pct, 100)}% ready for ${nxt}`)}<b>${Math.min(R.pct, 100)}%</b></div>
      <p class="cr-note"><b>${review}</b> ${car.lvStats.pa<6?"Your strongest hitting category appears after six plate appearances.":"Strongest route · "+esc(R.path)+" "+pct(line[({OPS:"ops","on-base":"obp",average:"avg",power:"slg"})[R.path]])+" against a "+R.target+" target."} Simulated games affect your numbers. Only featured games advance the review count.</p>
      <p class="cr-note">${esc(eta)} ${here} featured game${here === 1 ? "" : "s"} here. Players who hit usually move up after ${R.min} to ${R.max}.</p>
      <ul class="cr-parts"><li><span>Performance ${R.games ? `<small>Best route · ${esc(R.path)}</small>` : "<small>after your first game here</small>"}</span><b>${P.perf}</b></li><li><span>Manager trust</span><b>${P.trust}</b></li><li><span>Scout reputation</span><b>${P.rep}</b></li><li><span>Objectives</span><b>${P.obj}</b></li>${P.patience ? `<li><span>Experience</span><b>${P.patience}</b></li>` : ""}</ul>
      <h4 class="cr-h4">Objectives</h4><ul class="cr-checks">${R.objs.map((o) => `<li class="${o.done ? "is-done" : ""}"><span aria-hidden="true">${o.done ? "✓" : "○"}</span>${esc(o.t)}<span class="dg-sr">${o.done ? " (done)" : " (to do)"}</span></li>`).join("")}</ul>
      ${R.goal ? `<div class="cr-target"><h4 class="cr-h4">What gets you moving again</h4><p class="cr-note"><b>Get your average here up to ${pct(R.goal.target)}.</b> It is ${pct(R.goal.avg)} now. ${R.goal.hits ? `${R.goal.hits} hits in your next ${R.goal.ab} at-bats would do it.` : "It won't come back in a week. Next spring this year's numbers count for less, so a hot start will move you quickly."} Extra-base hits and walks help too: the review uses whichever of your numbers is strongest.</p><p class="cr-note">Every objective below adds to your score, and training lifts how you hit in simulated games.</p></div>` : ""}
      ${R.why.length && R.pct < 100 ? `<h4 class="cr-h4">What's holding you back</h4><ul class="cr-why">${R.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</section>`;
  }
  function race(car) {
    if (!car.league || car.stage === "post") return car.post ? postBox(car) : "";
    const r = W.race(car.league), me = W.byId(car.league, car.club), ld = car.season.lead || {};
    const where = `${A.ordinal(r.divPlace)} in the ${esc(r.div)}${r.divGb ? `, ${r.divGb.toFixed(1)} back` : ""}`;
    const po = r.in ? `In the playoffs right now, as the No. ${r.seed} seed.` : `Out of a playoff spot, ${r.wcGb.toFixed(1)} games back of the last wild card.`;
    const left = car.league.total - car.league.day;
    return `<section class="cr-box"><h3 class="cr-h3">The race <small>${me.w}-${me.l}</small></h3><p class="cr-lead">${where}.</p><p class="cr-note">${po} ${left > 0 ? `${left} ${left === 1 ? "game" : "games"} left.` : "The regular season is over."}</p>
      ${ld.hrRank || ld.avgRank ? `<p class="cr-note">Award watch: No. ${ld.hrRank || "–"} in homers, ${ld.avgRank ? `No. ${ld.avgRank}` : "not yet qualified"} in average, No. ${ld.opsRank || "–"} in OPS.</p>` : ""}</section>`;
  }
  // October: the picture with the series in lights, then your road through the bracket
  const ROUND_SHORT = ["Wild Card Series", "Division Series", "League Championship Series", "World Series"];
  function octoberArt(car, s, o) {
    const ART = self.DingersCareerArt; if (!ART) return "";
    const t = lookOf(myTeam(car)) || {}, us = s ? s.a === car.club : true, opp = s ? (us ? s.b : s.a) : null, ot = opp ? TM.byId[opp] : null;
    return ART.october(Object.assign({ seed: car.seed + car.year, round: s ? s.round : 3, title: s ? (s.round === 3 ? "World Series" : ROUND_SHORT[s.round]) : "October",
      a: A.fillOf(t.a || "#1d3f8f"), b: t.b || "#e8b23a", oa: ot ? A.fillOf(ot.a) : null, wa: s ? (us ? s.wa : s.wb) : null, wb: s ? (us ? s.wb : s.wa) : null, best: s ? s.best : 7, usId: car.club, themId: opp }, o || {}));
  }
  // every round: a bye, a series won or lost, the one being played, or one not reached
  function postPath(car) {
    const P = car.post; if (!P) return "";
    const rows = [0, 1, 2, 3].map((rd) => {
      const s = P.series.find((x) => x.round === rd && (x.a === car.club || x.b === car.club));
      if (!s) return { rd, txt: rd === 0 && (P.seeds[W.LG[car.club]] || []).indexOf(car.club) <= 1 && P.round > 0 ? "Bye as a top-two seed" : P.out != null && rd > P.out ? "Not reached" : "To come", cls: "" };
      const us = s.a === car.club, w = us ? s.wa : s.wb, l = us ? s.wb : s.wa, opp = clubFull(us ? s.b : s.a), win = W.winner(s);
      return { rd, txt: win ? `${win === car.club ? "Won" : "Lost"} ${w}-${l} vs. ${opp}` : `${w === l ? "Tied" : w > l ? "Up" : "Down"} ${w}-${l} vs. ${opp}`, cls: win ? (win === car.club ? "is-won" : "is-lost") : "is-now" };
    });
    return `<ol class="cr-path">${rows.map((x) => `<li class="${x.cls}"><b>${ROUND_SHORT[x.rd]}</b><span>${esc(x.txt)}</span></li>`).join("")}</ol>`;
  }
  function postBox(car) {
    const s = W.mine(car.post, car.club); if (!s) return "";
    const us = s.a === car.club, w = us ? s.wa : s.wb, l = us ? s.wb : s.wa, opp = us ? s.b : s.a, need = Math.ceil(s.best / 2);
    const left = need - w, edge = left === 1 && need - l === 1 ? "One game for everything." : left === 1 ? "One win from taking the series." : need - l === 1 ? "One loss from the end of the season." : `First to ${need} wins.`;
    return `<section class="cr-box is-gold"><h3 class="cr-h3">${esc(W.roundName(car.post, s))}</h3><p class="cr-lead">${w === l ? `Tied ${w}-${l}` : w > l ? `Up ${w}-${l}` : `Down ${w}-${l}`} against the ${esc(clubFull(opp))}. Best of ${s.best}. ${edge}</p>
      <h4 class="cr-h4">Road to the title</h4>${postPath(car)}</section>`;
  }
  function goals(car) {
    const D = L.daily(car);
    return `${road(car)}${R.today(car)}<section class="cr-box" aria-labelledby="crDay"><h3 class="cr-h3" id="crDay">Today's Career goals <small>${D.list.filter((g) => g.done).length} of 3</small></h3>
      <ul class="cr-goals">${D.list.map((g, i) => `<li class="${g.done ? "is-done" : ""}"><span><b>${esc(g.t)}</b> <small>${g.done ? "Done" : `${g.p} of ${g.n}`} · ${esc(g.rw.t)}</small></span>${!g.done && !D.reroll ? `<button type="button" class="dg-btn" data-a="reroll" data-v="${i}" aria-label="Swap the goal: ${esc(g.t)}">Swap</button>` : ""}</li>`).join("")}</ul>
      <p class="cr-note">Three new goals each day. One swap a day. Miss a day and nothing's lost.</p></section>`;
  }
  // the Dingers Network: a newspaper front page from the last few games
  function paper(car, n) {
    const E = L.edition(car); if (!E.lead) return "";
    const by = (k) => (k && L.REPORTERS[k] ? `<small class="cr-by">${esc(L.REPORTERS[k].name)}, ${esc(L.REPORTERS[k].beat)}</small>` : "");
    return `<section class="cr-paper" aria-labelledby="crPaper"><p class="cr-paper-mast" id="crPaper">The Dingers Network <small>Edition ${E.no} · ${E.y}</small></p>
      <h3 class="cr-paper-lead">${esc(E.lead.t)}</h3>${by(E.lead.by)}
      <ul class="cr-paper-items">${E.items.slice(0, n).map((x) => `<li>${esc(x.t)}${by(x.by)}</li>`).join("")}</ul></section>`;
  }
  function feed(car, n) {
    const F = (car.feed || []).slice(0, n), active=car.feed?.find(x=>x.act&&!x.done); if(n>2&&active&&!F.includes(active)) F.unshift(active); if (!F.length) return "";
    return `<section class="cr-box" aria-labelledby="crFeed"><h3 class="cr-h3" id="crFeed">The feed</h3><ul class="cr-feed">${F.map((p) => `<li class="is-${esc(p.kind || "fan")}"><p><b>${esc(p.who)}</b> ${esc(p.t)}</p><small>${p.y} · ${(p.likes || 0).toLocaleString("en-US")} likes${p.done ? ` · you chose: ${esc((p.act.find((x) => x[0] === p.done) || [, p.done])[1])}` : ""}</small>
      ${p.answer?`<p>${esc(p.answer)}</p><p>${esc(p.follow)}</p>`:""}${p.act && !p.done ? `<div class="cr-acts">${p.act.map(([k, l, note]) => `<button type="button" class="dg-btn" data-a="feed" data-id="${esc(p.id)}" data-v="${k}" title="${esc(note)}">${esc(l)}</button>`).join("")}</div>` : ""}</li>`).join("")}</ul>${car.feed.length > n && n>2 ? '<button type="button" class="dg-btn" data-a="moreFeed">Show older posts</button>' : ""}</section>`;
  }

  /* ---------- Player: the card, the development ratings, where you stand, your contract ---------- */
  function skills(car) {
    const tree = L.skillTree(car), first = tree.points ? tree.branches.findIndex((b) => b.nodes.some((n) => n.available)) : -1;
    return `<section class="cr-tree" id="skillTree"><h3 class="cr-h3">Skill tree · ${tree.points} available</h3>
      <progress aria-label="Skill points earned" max="18" value="${tree.points+(car.skills||[]).length}"></progress>
      <p class="cr-note">${tree.next ? `Next point at ${tree.next} featured games. You’ve finished ${car.n}.` : "All 18 points earned."} Advanced paths open at 80 games. Spend up to 18 points across 30 skills. Ratings top out at 80 (Speed at your own ceiling), and a maxed skill can't take a point. Your live swing stays the same.</p>
      ${tree.branches.map((b,i)=>fold("skill"+i,b.title,b.nodes.filter(n=>n.done).length+" of "+b.nodes.length+" learned"+(tree.points&&b.nodes.some(n=>n.available)?" · ready":""),`<div class="cr-grid2">${b.nodes.map(n=>`<button class="cr-opt${n.locked && !n.done ? " is-locked" : ""}" data-a="learn" data-v="${n.id}" ${n.available ? "" : "disabled"}>
        <b>${n.name} · ${Math.round(n.value)}</b><small>${n.detail}</small>
        <strong>${n.done ? "✓ Learned" : n.maxed ? `Maxed at ${Math.round(n.cap)}` : n.locked ? "Requires "+n.requires : "+" + (+n.gain.toFixed(2)) + " " + n.name}</strong></button>`).join("")}</div>`,i===first)).join("")}</section>`;
  }
  function standFolds(car, D, Sd) {
    return `${fold("stand", "Where you stand", car.captain ? "Team captain" : "Manager, scouts, fans, clubhouse", `<div class="cr-box"><b>${car.captain ? "Team captain" : "Path to captaincy"}</b>
        <p class="cr-note">MLB service ${Math.min(5,car.svc || 0)}/5 · Leadership ${D.lead} (target 72) · ${car.captain ? "Captain" : (car.votes || 0) + "/3 spring votes"}</p>
        <small>${car.captain ? "You earned the C. Keep backing teammates." : "After five MLB seasons, earn a vote each spring with Leadership 72+, chemistry 83%+ and manager trust 67%+. Back teammates and train Leadership."}</small></div>${R.standing(car)}
      <ul class="cr-rates">${L.STAND.filter(([k]) => k !== "lead").map(([k, n]) => `<li><span><b>${n}</b> <small>${L.word(Sd[k])}</small></span>${meter(Sd[k], 100, "", `${n}: ${Sd[k]} of 100`)}<b class="cr-val">${Sd[k]}</b></li>`).join("")}</ul>`)}
      ${fold("deal", "Contract and Hall of Fame watch", car.contract ? `${C.money(car.contract.salary)} a year` : "", contract(car) + hallTrack(car) || `<p class="cr-note">Starts when you turn pro.</p>`)}`;
  }
  function player(car, ui) {
    const D = L.devAll(car), Sd = L.standing(car), v = ui?.sub?.player === "skills" ? "skills" : "profile";
    const bar = sub("player", [["profile", "Profile"], ["skills", "Skills and training"]], v);
    if (v === "profile") return `${bar}${card(car)}<button type="button" class="dg-btn" data-a="share" data-v="card">My cards · Preview &amp; share</button>
      ${identity(car)}
      ${standFolds(car, D, Sd)}
      <button type="button" class="dg-btn" data-a="look">Change your look and gear</button>`;
    return `${bar}${skills(car)}
      ${R.specialty(car)}
      ${fold("dev", "Development", `${L.devOverall(car)} overall`, `<ul class="cr-rates">${L.DEV.map(([k, n, note]) => { const v = Math.round(D[k]); return `<li><span><b>${n}</b> <small>${esc(note)}</small></span>${meter(v - 20, 60, "", `${n}: ${v}`)}<b class="cr-val">${v}</b></li>`; }).join("")}</ul>
      <p class="cr-note">20 to 80, the scouts' scale. These shape your career: scouting, promotions, contracts, the games you don't play and what the story offers you. They never change the swing you take yourself.</p>`)}
      <details class="cr-more"><summary>Your tools at the plate</summary><ul class="cr-rates">${C.RATINGS.map(([k, n, note]) => { const v = Math.round(car.r[k]), top = car.r[k] >= car.cap[k] - 0.05; return `<li><span><b>${n}</b> <small>${esc(note)}${top ? " · Maxed: this is your ceiling" : ` · Ceiling ${Math.round(car.cap[k])}`}</small></span>${meter(v - 20, 60, "", `${n}: ${v} of a ceiling of ${Math.round(car.cap[k])}`)}<b class="cr-val">${v}</b></li>`; }).join("")}</ul>
        <p class="cr-note">Training and experience shape your scouting report. Every swing you take uses standard Dingers timing and power.</p></details>
      ${scout(car)}`;
  }
  // the Hall of Fame tracker: the score so far, and what's left
  function hallTrack(car) {
    if (!car.svc && car.level !== "MLB") return "";
    const h = L.hofPath(car), s = Math.max(0, Math.round(h.score));
    return `<h3 class="cr-h3">Hall of Fame watch <small>${s} of ${h.need}</small></h3>${meter(Math.min(s, 100), 100, "", `Hall of Fame score: ${s} of ${h.need}`)}
      <p class="cr-note">${h.eligible ? (s >= 125 ? "On this pace, a first-ballot case. You need 75% of the vote." : s >= 100 ? "On this pace, a Hall of Famer, but probably not on the first ballot. You get up to ten winters on the ballot, and you need 75%." : s >= 80 ? "Borderline: the writers would make you wait, and you might run out of years." : "Eligible, but short. Voters want more.") : "The Hall needs 10 big league seasons first."}</p>
      ${h.tips.length ? `<ul class="cr-list-plain">${h.tips.map((x) => `<li>${esc(x[0].toUpperCase() + x.slice(1))}.</li>`).join("")}</ul>` : ""}`;
  }
  // the card's picture: a batter in the club's colours, drawn in plain shapes (no logos)
  // Same team-colored road jersey motif as the exported milestone cards.
  const jersey = (num,pos) => `<svg class="ds-jersey" viewBox="0 0 240 210" aria-hidden="true">
    <path d="M96 16Q120 35 144 16L185 29L228 85L196 109L178 91V193Q120 205 62 193V91L44 109L12 85L55 29Z" fill="var(--a)" stroke="#f4f3ed" stroke-width="3"/>
    <path d="M96 16Q120 52 144 16M18 76L50 100M222 76L190 100M63 181Q120 192 177 181" stroke="var(--b)" stroke-width="6" fill="none"/>
    <path d="M55 30Q76 72 62 91L63 189L80 178L76 92ZM185 30Q164 72 178 91L177 189L160 178L164 92Z" fill="#0003"/>
    <g text-anchor="middle" fill="white" stroke="#031123" stroke-width="3" paint-order="stroke" font-family="system-ui" font-weight="900">
      <text x="120" y="67" font-size="20">${esc(pos)}</text>
      <text x="120" y="149" font-size="73" letter-spacing="-3">${esc(num)}</text>
    </g></svg>`;
  function card(car) {
    const t = lookOf(myTeam(car)), p = car.p, col = A.fillOf(t.a), m = car.mlb && car.mlb.pa ? car.mlb : car.career, cs = C.slash(m);
    const flip = m.pa ? `Career${car.mlb && car.mlb.pa ? " in the majors" : ""}: ${pct(cs.avg)} AVG · ${m.hr} HR · ${m.rbi} RBI` : "Rookie card";
    return `<figure class="cr-bcard" style="--a:${col};--b:${t.b}"><div class="cr-bc-top"><span class="cr-bc-pos">${p.pos}</span><span class="cr-bc-team">${esc(t.name || "")}</span></div>
      <div class="cr-bc-mid">${car.stage==="retired"?jersey(p.num,p.pos):`<button type="button" class="cr-open-kit" data-a="look" aria-label="Preview uniform and gear">${jersey(p.num,p.pos)}</button>`}<span class="dg-sr">Number ${esc(p.num)}</span></div>
      <figcaption>${car.merch?`<small>Hometown edition · ${esc(car.merch.year)} · #${esc(car.merch.number)}</small>`:""}<b>${esc(p.name)}</b>${p.nick ? `<i>"${esc(p.nick)}"</i>` : ""}<small>${flip}</small></figcaption></figure>
      <dl class="cr-bio"><div><dt>Bats / Throws</dt><dd>${p.bats === "S" ? "Switch" : p.bats} / ${p.throws}</dd></div><div><dt>Height</dt><dd>${feet(p.height)}, ${ST.BUILDS[p.build].toLowerCase()}</dd></div>
      ${p.town ? `<div><dt>Hometown</dt><dd>${esc(p.town)}</dd></div>` : ""}<div><dt>College</dt><dd>${esc(C.COL[car.college].name)}</dd></div>
      <div><dt>Personality</dt><dd>${ST.PERSONALITY[p.personality].name}</dd></div><div><dt>Age</dt><dd>${car.age}</dd></div>
      <div><dt>Walk-up</dt><dd>"${esc(p.song)}"</dd></div><div><dt>Celebration</dt><dd>${esc(p.celebrate)}</dd></div>
      ${car.draft && car.draft.club ? `<div><dt>Drafted</dt><dd>${car.draft.year}, pick ${car.draft.pick}</dd></div>` : ""}${car.svc ? `<div><dt>Big league seasons</dt><dd>${car.svc}</dd></div>` : ""}</dl>`;
  }
  function contract(car) {
    const c = car.contract;
    const opt = car.svc < 5 && car.level !== "COL" ? ` Minor league options left: ${car.options == null ? 3 : car.options} (each one lets the club send you down without losing you).` : "";
    if (!c) return car.level === "COL" ? "" : `<h3 class="cr-h3">Pay</h3><p class="cr-note">${car.mlDeal ? "Minor league deal" : "Minor league salary"}: ${cash(C.SALARY[car.level])} a season.${car.draft && car.draft.bonus && !car.mlDeal ? ` Signing bonus: ${C.money(car.draft.bonus)}.` : ""}${opt}</p>`;
    return `<h3 class="cr-h3">Contract</h3><dl class="cr-bio ds-contract"><div><dt>Club</dt><dd>${esc(clubFull(c.club))}</dd></div><div><dt>Salary</dt><dd>${C.money(c.salary)} a year</dd></div>
      ${c.left>0 && c.salary>0?`<div><dt>Base pay · remaining seasons</dt><dd>${C.money(c.salary*c.left)} before tax, including this full season</dd></div>`:""}
      <div><dt>Years left</dt><dd>${c.left}${c.years > 1 ? ` of ${c.years}` : ""}</dd></div>${c.role ? `<div><dt>Role</dt><dd>${esc(c.role)}</dd></div>` : ""}
      ${(c.inc || []).length ? `<div><dt>Bonuses</dt><dd>${c.inc.map((x) => `${esc(x.t)}: ${C.money(x.pay)}`).join("; ")}</dd></div>` : ""}</dl>
      <p class="cr-note">${car.svc < 3 ? `Near the league minimum until arbitration, ${3 - car.svc} season${3 - car.svc === 1 ? "" : "s"} away.` : car.svc < 6 ? `Arbitration years. Free agency after ${6 - car.svc} more season${6 - car.svc === 1 ? "" : "s"}.` : "Free agency is open to you whenever a contract runs out."}${opt}</p>`;
  }
  function scout(car) {
    const rows = Object.entries(car.scout).filter(([, s]) => s.seen >= 3).sort((a, b) => b[1].seen - a[1].seen), w = C.weakness(car);
    return `<details class="cr-more"><summary>The scouting report on you</summary>${w ? `<p class="cr-warn">Pitchers have noticed: you're struggling with ${S.PITCHES[w.t].name.toLowerCase()}s, so you'll see more of them until you adjust.</p>` : `<p class="cr-note">Pitchers study the at-bats you play. Chase or miss one pitch a lot and they'll feed you more of it.</p>`}
      <table class="cr-table"><thead><tr><th scope="col">Pitch</th><th scope="col">Seen</th><th scope="col">Missed</th><th scope="col">Chased</th><th scope="col">Hits</th></tr></thead>
      <tbody>${rows.map(([t, s]) => `<tr><th scope="row">${S.PITCHES[t].short}</th><td>${s.seen}</td><td>${s.sw ? Math.round((s.miss / s.sw) * 100) + "%" : "–"}</td><td>${s.ball ? Math.round((s.chase / s.ball) * 100) + "%" : "–"}</td><td>${s.hit}</td></tr>`).join("") || `<tr><td colspan="5">Play some at-bats first</td></tr>`}</tbody></table></details>`;
  }

  /* ---------- Stats: seasons, splits, records, the game log, the league ---------- */
  function stats(car, ui) {
    const v = ui.sub.stats || "career";
    return `${sub("stats", [["career", "Career"], ["season", "Season"], ["league", "League"]], v)}${v === "season" ? seasonStats(car) : v === "league" ? league(car) : careerStats(car,ui)}`;
  }
  const tr = (y, lv, s) => { const x = C.slash(s); return `<tr><th scope="row">${y}</th><td>${lv}</td><td>${s.g}</td><td>${s.h}</td><td>${s.hr}</td><td>${s.rbi}</td><td>${s.ab?pct(x.avg):"—"}</td><td>${s.ab?pct(x.ops):"—"}</td></tr>`; };
  const thead = `<thead><tr><th scope="col">Year</th><th scope="col">Level</th><th scope="col">G</th><th scope="col">H</th><th scope="col">HR</th><th scope="col">RBI</th><th scope="col">AVG</th><th scope="col">OPS</th></tr></thead>`;
  function seasonHistory(car){
    const seasons=car.seasons.slice();
    if(car.season && !seasons.some(s=>s.year===car.season.year && s.level===car.season.level)) seasons.push(car.season);
    return seasons;
  }
  function route(car){
    const history=seasonHistory(car), current=C.LV[car.level].i;
    const played=k=>history.some(se=>se.byLevel?.[k]?.g);
    const highest=Math.max(current,...C.LEVELS.filter(l=>played(l.id)).map(l=>C.LV[l.id].i));
    const buttons=[], panels=[];
    for(const {id,name} of C.LEVELS){
      const here=id===car.level, seen=played(id), passed=C.LV[id].i<highest;
      const status=here?"Current level":seen?"Played":passed?"No games recorded":"Ahead";
      const key="crStop-"+id;
      buttons.push(`<li class="${here?"now":seen?"past":""}"><button type="button" data-a="stop" data-v="${id}" aria-controls="${key}" aria-expanded="false" aria-label="${name} · ${status}" ${here?'aria-current="step"':""}>${id}</button></li>`);
      const entries=[];
      if(id==="COL" && C.COL[car.college]) entries.push(esc(C.teamFor(car,id).full));
      for(const [key,line] of Object.entries(car.stints||{})){
        const [year,club,lv]=key.split(" · ");
        if(lv!==id || !line.g || !C.AFF[club]) continue;
        const team=C.teamFor({club},lv);
        entries.push(esc(year+" · "+team.full+" · "+line.g+" G"));
      }
      if(!seen && here && id!=="COL" && car.club) entries.push(esc(C.teamFor(car,id).full));
      for(const se of history){
        const l=se.byLevel?.[id];
        if(l?.g) entries.push(esc(se.year+" · "+l.h+" for "+l.ab+" · "+l.hr+" HR · "+l.rbi+" RBI"));
      }
      if(!seen && passed && !here) entries.push("You reached a higher level without a recorded game here. Draft placement and promotions can skip stops.");
      if(!seen && !passed && !here) entries.push("Your first game at this level will appear here.");
      panels.push(`<div class="cr-box" hidden id="${key}"><b>${name} · ${status}</b><p class="cr-note">${entries.join("<br>")}</p></div>`);
    }
    return `<ol class="cr-route" aria-label="Path to the majors">${buttons.join("")}</ol>${panels.join("")}`;
  }
  // every October on its own line. A year you were there and didn't bat has no line, so it isn't guessed at
  function octobers(car) {
    const now = car.season && car.season.postLine && !car.seasons.some((s) => s.year === car.season.year) ? [{ year: car.season.year, post: car.season.postLine, champ: car.post && car.post.champ === car.club }] : [];
    const L = car.seasons.concat(now).filter((s) => s.post && s.post.pa); if (!L.length) return "";
    const m = car.mlb || C.blank(), t = car.postStats, a = C.slash(m), b = C.slash(t || C.blank()), sum = t && t.pa && t.ab && m.ab ? `<p class="cr-note">Big league OPS: ${pct(a.ops)} in the regular season, ${pct(b.ops)} in October. ${t.pa < 60 ? `October is only ${t.pa} plate appearances, so it can swing a lot.` : ""}</p>` : "";
    return `<h3 class="cr-h3" id="crOct">October, year by year</h3><div class="cr-scroll" role="region" tabindex="0" aria-label="Postseason batting by year, scroll sideways for more columns"><table class="cr-table">${thead}<tbody>${L.map((s) => tr(s.year, s.champ ? "Title" : "Post", s.post)).join("")}</tbody>${t && t.pa && L.length > 1 ? `<tfoot>${tr("All", "Post", t)}</tfoot>` : ""}</table></div>${sum}`;
  }
  // round numbers: what's next and how far, then the ones already in the book with the year and the level
  function milestones(car) {
    const M = C.Y && C.Y.MARKS, m = car.mlb || C.blank(), N = (n) => n.toLocaleString("en-US"), W2 = { h: "hits", hr: "homers" };
    const next = M && m.pa && car.stage !== "retired" ? Object.keys(W2).map((k) => { const n = M[k].find((x) => x > (m[k] || 0)); return n ? `<p class="cr-note"><b>${N(n - (m[k] || 0))} to go</b> to ${N(n)} big league ${W2[k]}</p><div class="cr-ready">${meter(m[k] || 0, n, "", `Big league ${W2[k]}: ${N(m[k] || 0)} of ${N(n)}`)}<b>${N(m[k] || 0)}</b></div>` : ""; }).join("") : "";
    const done = (car.book || []).filter((b) => b && b.title && (b.kind === "mile" || b.kind === "first" && /^(proHit|proHR|walkoff|slam|mlbHit|mlbHR|postHit)$/.test(b.id) || b.id === "debut")).slice().sort((a, b) => b.y - a.y || (b.n || 0) - (a.n || 0));
    if (!next && !done.length) return "";
    return `<h3 class="cr-h3" id="crMiles">Milestones</h3>${next || (car.stage !== "retired" && !m.pa ? '<p class="cr-note">Round numbers count big league games only. They start with your debut.</p>' : "")}
      ${next ? '<p class="cr-note">Regular season, big leagues only.</p>' : ""}${done.length ? `<ul class="cr-list-plain">${done.map((b) => `<li><b>${esc(b.title)}</b> <small>${b.y}${C.LV[b.level] ? ` · ${esc(C.LV[b.level].name)}` : ""}</small></li>`).join("")}</ul>` : ""}`;
  }
  function careerStats(car,ui) {
    const seasons=seasonHistory(car);
    const lines=seasons.flatMap(se=>Object.entries(se.byLevel||{}).filter(([lv,s])=>C.LV[lv] && s.pa).map(([lv,s])=>({year:String(se.year),lv,s,source:se.bySource?.[lv]})));
    const years=[...new Set(lines.map(l=>l.year))].reverse(), levels=[...new Set(lines.map(l=>l.lv))];
    const year=years.includes(ui.statYear)?ui.statYear:"", level=levels.includes(ui.statLevel)?ui.statLevel:"";
    const pick=(id,label,options,value)=>`<select id="${id}" aria-label="${label}"><option value="">${label}</option>${options.map(k=>`<option value="${esc(k)}"${k===value?" selected":""}>${esc(id==="statLevel"?C.LV[k].name:k)}</option>`).join("")}</select>`;
    const source=["featured","between"].includes(ui.statSource)?ui.statSource:"";
    const sourcePicker=`<select id="statSource" aria-label="Game type"><option value="">All games</option>
      <option value="featured"${source==="featured"?" selected":""}>Featured games</option>
      <option value="between"${source==="between"?" selected":""}>Simulated between games</option></select>`;
    const shown=[year||"All years",level?C.LV[level].name:"All levels",source==="featured"?"Featured games":source==="between"?"Simulated games":"All games"].join(" · ");
    const filters=lines.length?`<details class="cr-filter"${year||level||source?" open":""}><summary>Filter: ${esc(shown)}</summary><div class="dg-filters">${pick("statYear","All years",years,year)}${pick("statLevel","All levels",levels,level)}${sourcePicker}</div></details>`:"";
    const filtered=year||level||source, total=C.blank(), rows=[];
    let missing=0;
    for(const l of lines){
      if((year && year!==l.year)||(level && level!==l.lv)) continue;
      const line=source?l.source?.[source]:l.s;
      if(source) missing+=Math.max(0,l.s.g-(l.source?.featured?.g||0)-(l.source?.between?.g||0));
      if(!line?.g && !line?.pa) continue;
      C.add(total,line);
      rows.push(tr(esc(l.year),C.LV[l.lv].short,line));
    }
    const m = car.mlb || C.blank(), ps = car.postStats || C.blank(), pr = car.pr || {};
    const rec = [pr.hGame && `Most hits in a game: ${pr.hGame.v} (${pr.hGame.y})`, pr.hrGame && `Most homers in a game: ${pr.hrGame.v} (${pr.hrGame.y})`, pr.rbiGame && `Most RBI in a game: ${pr.rbiGame.v} (${pr.rbiGame.y})`, pr.longHR && `Longest homer: ${pr.longHR.d} feet (${pr.longHR.y})`, pr.streak && pr.streak.v >= 3 && `Longest hitting streak: ${pr.streak.v} featured games`, pr.hrSeason && `Most homers in a big league season: ${pr.hrSeason}`].filter(Boolean);
    const totals=filtered ? (rows.length?tr("Selected",level?C.LV[level].short:"All",total):"") :
      tr("Total","All",car.career)+(m.pa?tr("Majors","MLB",m):"")+(ps.pa?tr("October","Post",ps):"");
    const line=filtered?total:car.career;
    const description=source==="featured"?"Featured games include any at-bats you skipped.":
      source==="between"?"Only games simulated between featured games.":"Featured and simulated games combined.";
    return `${missing?`<p class="cr-note">${missing} older ${missing===1?"game is":"games are"} available only under All games.</p>`:""}
      <div class="cr-scroll cr-lines" role="region" tabindex="0" aria-label="Batting stats, scroll sideways for more columns"><table class="cr-table">${thead}<tbody>${rows.join("") || `<tr><td colspan="8">${source?"No tracked games for these filters":filtered?"No games at this level that year":"No games yet"}</td></tr>`}</tbody>
      <tfoot>${totals}</tfoot></table></div>
      ${rows.length?`<p class="cr-note">${line.bb} BB · ${line.k} K · ${line.sb} SB · ${line.d} ${line.d === 1 ? "double" : "doubles"} · ${line.t} ${line.t === 1 ? "triple" : "triples"}</p>`:""}
      ${filters}<p class="cr-note">Regular season · ${description} October is separate.</p>
      <details><summary>Reading your stats</summary>
      <p class="cr-note">G games · PA plate appearances · H hits · HR home runs · RBI runs batted in · BB walks · K strikeouts · SB stolen bases</p>
      <p class="cr-note">AVG is hits per official at-bat. OPS adds on-base percentage and slugging percentage. A dash means no official at-bats yet.</p></details>
      ${filtered?"":octobers(car)+milestones(car)+splits(car)}${!filtered && rec.length ? `<h3 class="cr-h3">Personal records</h3><ul class="cr-list-plain">${rec.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>` : ""}`;
  }
  function splits(car) {
    const sp = car.splits || {}, rows = [["vsR", "Vs. righties"], ["vsL", "Vs. lefties"], ["home", "Home"], ["away", "Road"], ["late", "Late and close"], ["post", "Postseason"]].filter(([k]) => sp[k] && sp[k].pa);
    if (!rows.length) return "";
    return `<h3 class="cr-h3">Splits <small>featured at-bats</small></h3><div class="cr-scroll"><table class="cr-table"><thead><tr><th scope="col">Split</th><th scope="col">PA</th><th scope="col">H</th><th scope="col">HR</th><th scope="col">AVG</th><th scope="col">OPS</th></tr></thead>
      <tbody>${rows.map(([k, n]) => { const s = sp[k], x = C.slash(s); return `<tr><th scope="row">${n}</th><td>${s.pa}</td><td>${s.h}</td><td>${s.hr}</td><td>${s.ab?pct(x.avg):"—"}</td><td>${s.ab?pct(x.ops):"—"}</td></tr>`; }).join("")}</tbody></table></div>`;
  }
  // one season, one set of numbers: when it was split between levels, show each level and the total
  function lvRows(se) {
    const L2 = Object.entries(se.byLevel || {}).filter(([, s]) => s.pa);
    if (L2.length < 2) return "";
    return `<div class="cr-scroll"><table class="cr-table">${thead}<tbody>${L2.map(([lv, s]) => tr(se.year, C.LV[lv].short, s)).join("")}</tbody><tfoot>${tr("Total", "All", se.stats)}</tfoot></table></div><p class="cr-note">Each level is counted on its own. The total adds them together, so it can pass one league's 162 games.</p>`;
  }
  function featHR(se) { const G = se.games.filter((g) => !g.post), hr = G.reduce((a, g) => a + (g.hr || 0), 0); return G.length ? `: ${G.length} game${G.length === 1 ? "" : "s"}, ${hr} of your ${se.stats.hr} homer${se.stats.hr === 1 ? "" : "s"}` : ""; }
  function seasonStats(car) {
    const se = car.season, st = se.byLevel[car.level] || C.blank(), x = C.slash(st), G = se.games.slice(-12).reverse();
    const team = car.league ? W.byId(car.league,car.league.us) || se : se;
    return `<p class="cr-season">${st.pa ? `${st.ab?pct(x.avg):"—"} / ${pct(x.obp)} / ${st.ab?pct(x.slg):"—"} · ${st.hr} HR · ${st.rbi} RBI · ${st.g} G` : "No games yet this season"}</p>
      <p class="cr-note">${esc(se.team)}, ${se.year}. Team record ${team.w}–${team.l}. Your ${C.LV[car.level].short} stats include simulated games.</p>
      ${lvRows(se)}${se.postLine && se.postLine.pa ? `<h3 class="cr-h3">October ${se.year} <small>not in the totals above</small></h3><p class="cr-season">${se.postLine.ab ? pct(C.slash(se.postLine).avg) : "—"} / ${pct(C.slash(se.postLine).obp)} / ${se.postLine.ab ? pct(C.slash(se.postLine).slg) : "—"} · ${se.postLine.hr} HR · ${se.postLine.rbi} RBI · ${se.postLine.g} G</p>` : ""}
      <h3 class="cr-h3">Game log <small>featured games</small></h3>
      <p class="cr-note">Featured matchups${featHR(se)}. The rest of the season was simulated.</p>
      <div class="cr-scroll"><table class="cr-table"><thead><tr><th scope="col">Opp</th><th scope="col">Result</th><th scope="col">AB</th><th scope="col">H</th><th scope="col">HR</th><th scope="col">RBI</th><th scope="col">BB</th><th scope="col">K</th></tr></thead>
      <tbody>${G.map((g) => `<tr><th scope="row">${esc(C.tagOf(g.opp))}${g.post ? " (P)" : ""}</th><td>${g.won ? "W" : "L"}${g.us || g.them ? ` ${g.us}-${g.them}` : ""}</td><td>${g.ab || 0}</td><td>${g.h || 0}</td><td>${g.hr || 0}</td><td>${g.rbi || 0}</td><td>${g.bb || 0}</td><td>${g.k || 0}</td></tr>`).join("") || `<tr><td colspan="8">No games yet</td></tr>`}</tbody></table></div>`;
  }
  function league(car) {
    if (!car.league) return `<p class="cr-note">${car.level === "COL" ? "College ball: just the showcase. The standings start when you turn pro." : "No league table right now."}</p>`;
    const T = W.standings(car.league), me = car.league.us, lgOf = W.LG ? W.LG[car.club] : null;
    const show = car.level === "MLB" ? T.filter((d) => d.lg === lgOf) : T;
    const tbl = (d) => `<h3 class="cr-h3">${esc(d.name)}</h3><div class="cr-scroll"><table class="cr-table"><thead><tr><th scope="col">Team</th><th scope="col">W</th><th scope="col">L</th><th scope="col">GB</th></tr></thead>
      <tbody>${d.rows.map((x) => `<tr class="${x.id === me ? "is-me" : ""}"><th scope="row">${esc(x.short || x.name)}</th><td>${x.w}</td><td>${x.l}</td><td>${x.gb ? x.gb.toFixed(1) : "–"}</td></tr>`).join("")}</tbody></table></div>`;
    let lead = "";
    if (car.level === "MLB") { const Lb = C.leadersFor(car); if (Lb) lead = `<h3 class="cr-h3">${lgOf} leaders</h3><div class="cr-cols">${[["hr", "Home runs", (x) => x.hr], ["avg", "Average", (x) => pct(x.avg)], ["rbi", "RBI", (x) => x.rbi]].map(([k, n, f]) => `<div><h4 class="cr-h4">${n}</h4><ol class="cr-lead-list">${Lb[k].slice(0, 5).map((x) => `<li class="${x.me ? "is-me" : ""}"><span>${esc(x.name)}</span><b>${f(x)}</b></li>`).join("")}</ol></div>`).join("")}</div>${!Lb.avg.slice(0, 5).some((x) => x.me) ? `<p class="cr-note">Average needs ${Lb.min} plate appearances to qualify.</p>` : ""}`; }
    const big = C.parentLeague(car), bd = big && myDiv(big);
    const parent = bd ? `<h3 class="cr-h3">${esc(clubFull(car.club))} · ${esc(bd.name)} <small>big leagues</small></h3>${divTable(bd, big.us)}` : "";
    return `${show.map(tbl).join("")}${parent}${lead}${R.around(car)}<p class="cr-note">${car.level === "MLB" ? "Division winners and three wild cards a league make the playoffs." : `Day ${Math.min(car.league.day, car.league.total)} of ${car.league.total}.`}</p>`;
  }

  /* ---------- Clubhouse: the people, the shop, the bank, the sponsors ---------- */
  function club(car, ui) {
    const v = ui.sub.club || "people";
    const threads=cast(car).filter(({x})=>x.notes?.length);
    const unread=threads.reduce((n,{x})=>n+x.notes.filter(m=>m.unread).length,0);
    const label=unread?"Inbox ("+unread+")":"Inbox";
    return `${sub("club", [["people", "People"], ["inbox",label], ["shop", "Shop"], ["bank", "Bank"]], v)}${v === "shop" ? shop(car, ui) : v === "bank" ? bank(car, ui) : v === "inbox" ? inbox(car,ui,threads) : people(car, ui)}`;
  }
  function readNotes(car,key){
    const contact=cast(car).find(p=>p.k===key);
    let changed=false;
    for(const note of contact?.x.notes||[]) if(note.unread){note.unread=false;changed=true;}
    return changed;
  }
  function inbox(car,ui,threads) {
    const open=threads.find(t=>t.k===ui.person);
    if(open) return profile(car,open,true);
    threads.sort((a,b)=>b.x.notes[0].y-a.x.notes[0].y || (b.x.notes[0].seq||0)-(a.x.notes[0].seq||0));
    const pending=(car.feed||[]).find(p=>p.act?.length&&!p.done);
    const decision=pending?`<section class="cr-box"><h3 class="cr-h3">Waiting for a reply</h3>
      <p><b>${esc(pending.who)}</b> · ${esc(pending.t)}</p>
      <div class="cr-acts">${pending.act.map(([key,label,hint])=>`<button type="button" class="dg-btn" data-a="feed" data-id="${esc(pending.id)}" data-v="${esc(key)}">${esc(label)}${hint?" · "+esc(hint):""}</button>`).join("")}</div></section>`:"";
    const rows=threads.map(({k,x})=>{
      const latest=x.notes[0], count=x.notes.filter(m=>m.unread).length;
      return `<li><button class="cr-person" type="button" data-a="person" data-v="${k}">${faceFor(car,k,x.name)}
        <span><b>${esc(x.name)}</b> <small>${esc(x.role)} · ${esc(latest.y)}</small>
        <small class="cr-memo">${esc(latest.t)}</small></span>
        <span class="cr-rel ${count?"is-good":""}">${count?count+" new":"Read"}</span></button></li>`;
    });
    return decision+(rows.length?`<ul class="cr-people">${rows.join("")}</ul>`:'<p class="cr-note">Notes from your baseball circle will appear here as your career unfolds.</p>');
  }
  // faces (career-art.js): staff and teammates in your cap, the agent in a suit, the reporter with a press badge
  const DRESS = { agent: "suit", skeptic: "press", roomie: "cap", coach: "cap", colMate: "cap", mentee: "cap", mgr: "cap" };
  function faceFor(car, k, name) { const ART = self.DingersCareerArt; if (!ART) return ""; const t = lookOf(myTeam(car)) || {}; return ART.face(name, { dress: DRESS[k] || "plain", a: A.fillOf(t.a || "#1d3f8f"), b: t.b || "#e8b23a" }); }
  // everyone in your story, keyed, with the one line that says where they are now
  function cast(car) {
    const P = L.people(car), cr = car.crew || {}, out = [];
    if (cr.mgr) out.push({ k: "mgr", x: { name: cr.mgr, role: car.level === "COL" ? "Head coach" : "Manager", notes: [] }, extra: esc(car.crewTeam || ""), relT: car.trust >= 1 ? "Believes in you" : car.trust <= -1 ? "Unsure" : "Watching" });
    const a = P.ace, h = a.h2h;
    out.push({ k: "ace", x: a, extra: `${a.ph === "R" ? "right" : "left"}-handed ${a.kind.toLowerCase()}, ${C.LV[a.level].name} · ${h.pa ? `you're ${h.h} for ${h.ab}${h.hr ? `, ${h.hr} HR` : ""}${h.ab ? "" : `, ${h.pa} PA`}` : "you haven't faced him yet"}` });
    if (car.rival) out.push({ k: "rival", x: { name: car.rival.name, role: "Draft-class rival", rel: car.rival.rel, notes: car.rival.notes || [] }, extra: `${C.POS_NAME[car.rival.pos]} · ${C.LV[car.rival.level].name}${car.rival.club ? `, ${esc(TM.byId[car.rival.club] ? TM.byId[car.rival.club].name : "")}` : ""}` });
    if (P.mentee) { const m = P.mentee; out.push({ k: "mentee", x: m, extra: m.done ? `${m.pos} · made the majors in ${m.doneY}` : `${m.pos} · ${C.LV[m.level].name} · ${m.prog >= 30 ? "close to the next level" : m.prog >= 12 ? "making progress" : "early days"}` }); }
    (P.mentees || []).forEach((x, i) => out.push({ k: "mentees" + i, x: { name: x.name, role: "Mentored", rel: 60, notes: [] }, extra: `${x.pos} · made the majors in ${x.y}` }));
    for (const k of ["roomie", "coach", "colMate", "kid", "agent", "skeptic"]) if (P[k]) out.push({ k, x: P[k], extra: k === "roomie" && P[k].quirk ? `${P[k].quirk}` : k === "colMate" && P[k].club ? `now with the ${esc(TM.byId[P[k].club] ? TM.byId[P[k].club].name : "")}, ${C.LV[P[k].level] ? C.LV[P[k].level].name : ""}` : "" });
    return out;
  }
  function people(car, ui) {
    const all = cast(car), open = ui && ui.person && all.find((c) => c.k === ui.person);
    if (open) return profile(car, open);
    const row = ({ k, x, extra, relT }) => `<li><button type="button" class="cr-person" data-a="person" data-v="${k}" aria-label="${esc(x.name)}, ${esc(x.role)}: open profile">${faceFor(car, k, x.name)}<span><b>${esc(x.name)}</b> <small>${esc(x.role)}${extra ? ` · ${extra}` : ""}</small>${(x.notes || []).length ? `<small class="cr-memo">${esc(x.notes[0].t)} (${x.notes[0].y})</small>` : ""}</span><span class="cr-rel ${x.rel >= 25 ? "is-good" : x.rel <= -25 ? "is-bad" : ""}">${relT || L.relWord(x.rel || 0)}</span></button></li>`;
    return `<ul class="cr-people">${all.map(row).join("")}</ul><p class="cr-note">People remember. How you treat them changes what they say about you, and what happens next. Tap anyone to see everything between you.</p>${R.company(car)}`;
  }
  // one person: face, where they are now, and every note between you
  function profile(car, { k, x, extra, relT },fromInbox=false) {
    const notes = x.notes || [], h = k === "ace" && x.h2h;
    return `<section class="cr-box cr-profile"><div class="cr-prof-top">${faceFor(car, k, x.name)}<div><h3 class="cr-h3">${esc(x.name)}</h3><p class="cr-note">${esc(x.role)}${extra ? ` · ${extra}` : ""}</p><p class="cr-rel ${x.rel >= 25 ? "is-good" : x.rel <= -25 ? "is-bad" : ""}">${relT || L.relWord(x.rel || 0)}</p></div></div>
      ${h && h.pa ? `<p class="cr-lead">Head to head: ${h.h} for ${h.ab}${h.hr ? `, ${h.hr} homer${h.hr === 1 ? "" : "s"}` : ""}, ${h.pa} plate appearance${h.pa === 1 ? "" : "s"}${x.meet ? ` over ${x.meet} meeting${x.meet === 1 ? "" : "s"}` : ""}.</p>` : ""}
      <h4 class="cr-h4">Between you</h4>${notes.length ? `<ul class="cr-list-plain">${notes.map((n) => `<li>${esc(n.t)} <small>(${esc(n.y)}${n.change>0?" · Closer":n.change<0?" · More distant":""})</small></li>`).join("")}</ul>` : `<p class="cr-note">Nothing yet. Stories you share with ${esc(x.name.split(" ")[0])} show up here.</p>`}
      <button type="button" class="dg-btn" data-a="personBack">Back to ${fromInbox?"Inbox":"People"}</button></section>`;
  }
  function shop(car, ui) {
    const cat = ui.sub.shop || "equip", items = L.SHOP.filter((x) => x.cat === cat), ask = ui.buyAsk;
    const why = { owned: "Owned", later: "Later", cash: "Can't afford" };
    return `${sub("shop", L.CATS, cat)}<p class="cr-note">Bank: <b>${cash(car.cash)}</b>. ${car.level === "COL" ? "College money is small for now: a summer job and a local NIL deal or two buy the small stuff." : "Game money only, earned by playing. Nothing here costs real money."}</p>
      <ul class="cr-shop">${items.map((it) => { const st = L.canBuy(car, it), sure = ask === it.id;
        return `<li${sure ? ' class="is-ask"' : ""}><span><b>${esc(it.name)}</b> <small>${esc(it.note)}${it.kind === "season" ? " · this season" : it.kind === "repeat" ? " · any time" : ""}${st === "later" ? ` · unlocks at ${esc(C.LEVELS[it.lv].name)}` : ""}</small></span>
        ${sure ? `<span class="cr-ask"><button type="button" class="dg-btn is-go" data-a="buy" data-v="${it.id}">Buy for ${cash(it.cost)}</button><button type="button" class="dg-btn" data-a="buyNo">Cancel</button></span>` : `<button type="button" class="dg-btn" data-a="buyAsk" data-v="${it.id}"${st === "ok" ? "" : " disabled"}>${st === "ok" ? (it.cost ? cash(it.cost) : "Free") : `${why[st] || "–"}${it.cost && st !== "owned" ? ` · ${cash(it.cost)}` : ""}`}</button>`}</li>`; }).join("")}</ul>
      <p class="cr-note" id="crShopMsg" role="status">${esc(ui.shopMsg || "")}</p>`;
  }
  function bank(car, ui) {
    const T = car.tx || [];
    const statements=Array.isArray(car.statements)?car.statements:[];
    const lastPay = T.find(x => x.amt > 0 && typeof x.t === "string" && x.t.endsWith(" salary after taxes"));
    const dollars = n => "$" + Math.abs(n).toLocaleString("en-US");
    return `<p class="cr-big">${cash(car.cash)}</p><p class="cr-note">Game money · Current balance</p>
      ${lastPay ? `<p class="cr-note">Last paycheck · ${esc(lastPay.y)} · ${esc(lastPay.t)} <b>${dollars(lastPay.amt)}</b></p>` : ""}
      ${Number.isFinite(lastPay?.gross) ? `<p class="cr-note">Gross pay ${dollars(lastPay.gross)} · Tax withheld ${dollars(lastPay.gross-lastPay.amt)}</p>` : ""}
      ${statements.length ? '<h3 class="cr-h3">Statements</h3><p class="cr-note">Your balance at the end of each season, from the first tracked payment. Open a year for the details.</p>' : ""}
      ${statements.map(r=>{
        const rows=[["Opening balance",r.open],["Gross salary",r.gross],["Salary tax",-r.tax],["Other deposits",r.other],["Purchases",-r.shop],["Other spending",-r.fees],["Closing balance",r.close]];
        return `<details><summary>${esc(r.year)} · ${r.year===car.year?"Balance now":"Ended with"} ${dollars(r.close)}</summary><ul class="cr-tx">${rows.map(([name,value])=>`<li><span>${name}</span><b>${value<0?"−":""}${dollars(value)}</b></li>`).join("")}</ul></details>`;
      }).join("")}
      ${R.sponsors(car)}
      <h3 class="cr-h3">Recent</h3><ul class="cr-tx">${cut(T, ui, "tx", 8).map((x) => `<li><span>${esc(x.t)} <small>· ${esc(x.y)}</small></span> <b class="${x.amt < 0 ? "is-out" : "is-in"}">${x.amt < 0 ? "−" : "+"}${dollars(x.amt)}</b></li>`).join("") || "<li><span>Nothing yet</span></li>"}</ul>${rest(T, ui, "tx", 8, "receipts")}`;
  }

  /* ---------- More: trophies, the scrapbook, the paper's archive, the hall of careers, settings ---------- */
  function more(car, ui) {
    const v = ui.sub.more || "trophies";
    return `${sub("more", [["trophies", "Trophies"], ["museum", "History"], ["book", "Scrapbook"], ["news", "News"], ["hall", "Hall"], ["set", "Settings"]], v)}${v === "museum" ? R.museum(car) : v === "book" ? book(car, ui) : v === "news" ? archive(car, ui) : v === "hall" ? hall(car, ui) : v === "set" ? settings(car, ui) : trophies(car, ui)}`;
  }
  function trophies(car, ui) {
    const T = ST.TROPHIES, got = T.filter(([k]) => car.trophies[k]).length;
    const ART = self.DingersCareerArt, art = ART ? ART.shelf(T.map(([k]) => k), new Set(T.filter(([k]) => car.trophies[k]).map(([k]) => k))) : "";
    const caseT = T.filter(([id]) => ui.sub.case === "earned" ? car.trophies[id] : ui.sub.case === "locked" ? !car.trophies[id] : true);
    return `<h3 class="cr-h3">Trophy case <small>${got} of ${T.length}</small></h3>${art}${meter(got, T.length, "", `${got} of ${T.length} trophies`)}
      ${sub("case", [["all","All"],["earned","Earned"],["locked","To earn"]], ui.sub.case || "all")}
      <ul class="cr-trophies">${cut(caseT, ui, "case", 8).map(([k, n, how]) => { const t = car.trophies[k]; return `<li class="${t ? "is-got" : ""}">${t ? '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M9 6H3Q3 16 12 16M23 6H29Q29 16 20 16"/><path fill="currentColor" d="M7 3H25Q25 17 18 19V24L24 26V29H8V26L14 24V19Q7 17 7 3"/><path fill="#754714" d="M16 6L17 9L21 9L18 11L19 15L16 13L13 15L14 11L11 9L15 9Z"/></svg>' : ""}<b>${esc(n)}</b> <small>${t ? `${t.y}, age ${t.age}` : esc(how)}</small></li>`; }).join("")}</ul>${rest(caseT, ui, "case", 8, "trophies")}
      ${car.awards.length ? `<h3 class="cr-h3">Awards <small>${car.awards.length}</small></h3><ul class="cr-news">${car.awards.slice().reverse().map((a) => `<li class="is-big"><small>${a.y}</small> ${esc(a.name.replace(/^a /, ""))}</li>`).join("")}</ul>` : ""}`;
  }
  // the crossroads so far: what was asked, what you said, and how it turned out
  function roads(car) {
    const D = C.X.taken(car); if (!D.length) return "";
    return `<h3 class="cr-h3">Crossroads</h3><ul class="cr-roads">${D.slice().reverse().map((d) => `<li><small>${d.y}</small><b>${esc(d.t)}</b><span>You chose: ${esc(d.c)}</span><i>${d.end ? `How it turned out: ${esc(d.end)}` : "Still to come"}</i></li>`).join("")}</ul><h3 class="cr-h3">Memories</h3>`;
  }
  function identity(car){
    const r=car.rivalSeries, choices=car.legacyDesk||[];
    const leader=choices.filter(x=>["film","mentor","quiet"].includes(x.k)).length;
    const label=car.reputationLog?.october>=2?"October hero":car.reputationLog?.walkoffs>=3?"Walk-off specialist":car.captain?"Captain":car.titles?"Champion":leader>choices.length/2?"Clubhouse anchor":
      choices.length?"Media favorite":car.mlb?.hr>=100?"Power hitter":"Building a reputation";
    return `<section class="cr-box"><h3 class="cr-h3">Reputation <small>${label}</small></h3>
      ${choices.length?`<p>${esc(choices.at(-1).title)} · ${choices.at(-1).year}</p>`:""}
      ${car.reputationLog?.october?`<p>${car.reputationLog.october} featured postseason wins with the go-ahead RBI</p>`:""}
      ${r?`<p>Against ${esc(car.rival.name)} · ${r.w}–${r.l} in featured games · ${r.hr} HR${r.post ? ` · ${r.post} postseason meeting${r.post === 1 ? "" : "s"}` : ""}</p>`:""}
      </section>`;
  }
  function collection(car,B){
    const kits=new Set(), exhibits=[];
    for(const m of B){
      if(!m.card) continue;
      const id=[m.team,m.num,m.level].join("|");
      if(kits.has(id)) continue;
      kits.add(id);
      const t=m.level==="COL"?C.COL[m.card.college]:TM.byId[m.card.club];
      exhibits.push(`<button type="button" data-a="share" data-v="stage" data-id="${esc(m.id)}" style="--a:${esc(t?.a||"#284475")};--b:${esc(t?.b||"#ffca68")}">${jersey(m.num,m.card.pos)}<b>${esc(m.team)}</b><small>${esc(m.title)} · ${m.y}</small></button>`);
    }
    const awards=(car.awards||[]).slice().reverse();
    const photos=Array.isArray(car.photos)?car.photos.slice(0,3):[];
    return `<h3 class="cr-h3">Career museum</h3>
      ${car.sideHistory?.length?`<details class="cr-box"><summary>Away from the field</summary>${car.sideHistory.map(x=>`<p><b>${esc(x.year)} · ${esc(x.title)}</b><br>${esc(x.choice)}</p>`).join("")}</details>`:""}
      ${photos.length?`<details class="cr-box"><summary>Photo album · ${photos.length} of 3</summary>
        ${photos.map((p,i)=>typeof p?.src==="string"&&p.src.length<16500&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(p.src)?
          `<figure class="cr-still"><img src="${p.src}" alt="${esc(p.title)}"><figcaption>${esc(p.year)} · ${esc(p.title)}</figcaption>
          <a class="dg-btn" download="dingers-${i+1}.jpg" href="${p.src}">Download</a>
          <button class="dg-btn" type="button" data-a="removePhoto" data-v="${i}">Remove</button></figure>`:"").join("")}</details>`:""}
      ${exhibits.length?`<details class="cr-box"><summary>Jersey wall · ${kits.size}</summary><div class="cr-wall">${exhibits.join("")}</div></details>`:""}
      ${awards.length?`<details class="cr-box"><summary>Award case · ${awards.length}</summary>${awards.map(a=>`<p>${a.y} · ${esc(a.name)}</p>`).join("")}</details>`:""}`;
  }
  function book(car, ui) {
    const B = (car.book || []).slice().reverse();
    if (!B.length) return `<p class="cr-note">Your scrapbook fills up as you go: the draft, your first hit, every promotion, the call-up, the big nights.</p>`;
    const reels = [["draft","Draft night"],["retire","Farewell"],["hof","Induction"]].filter(([id]) => B.some(m => m.id === id) && (id !== "draft" || TM.byId[car.draft?.club]));
    return `${collection(car,B)}${reels.length ? `<h3 class="cr-h3">Watch again</h3><div class="cr-reels">${reels.map(([id,label]) => `<button class="dg-btn" type="button" data-a="relive" data-v="${id}">▶ ${label}</button>`).join("")}</div>` : ""}
      <p class="cr-note">${B.length} memories. Tap one to share it.</p>${roads(car)}<ul class="cr-book">${cut(B, ui, "book", 8).map((m) => `<li class="${m.gold ? "is-gold" : ""}"><button type="button" data-a="share" data-v="mem" data-id="${esc(m.id)}"><small>${m.y} · age ${m.age}${m.team ? ` · ${esc(m.team)}` : ""}</small><b>${esc(m.title)}</b><span>${esc(m.head)}</span><i>${esc(m.text || "")}</i>${m.stats ? `<em>${esc(m.stats)}</em>` : ""}</button></li>`).join("")}</ul>${rest(B, ui, "book", 8, "memories")}`;
  }
  function archive(car, ui) {
    const filter=ui.sub.newsFilter||"all", seen=new Set();
    const games=new Map((car.boxLog||[]).filter(g=>g.gameId&&g.score).map(g=>[g.gameId,g]));
    function related(n){
      const g=games.get(n.gameId);
      if(!g||g.year!==n.y||!g.line)return "";
      return `<details><summary>${g.won?"Win":"Loss"} · ${esc(g.score)} vs ${esc(g.opp)}</summary>
        <p>${esc(lineWord(g.line))} · ${esc(g.line.k)} K</p>
        ${g.support?.length?`<p>Teammates · simulated</p>${g.support.map(x=>`<p>${esc(x.name)} · ${esc(x.h)} for ${esc(x.ab)} · ${esc(x.r)} R</p>`).join("")}`:""}</details>`;
    }
    const stories=car.news.filter(n=>{

      if(filter==="all") return true;
      if(filter==="rival") return n.rival ?? [car.rival?.name,car.people?.ace?.name].some(name=>name&&n.t.includes(name));
      if(filter==="team") return n.team ?? [car.p.name,car.season?.team,car.club&&TM.byId[car.club]?.name].some(name=>name&&n.t.includes(name));
      return ["big","trophy"].includes(n.kind);
    }).filter(n=>{
      const key=n.t.toLowerCase().trim();
      if(seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return sub("newsFilter",[["all","All"],["team","You & team"],["rival","Rivals"],["big","Big news"]],filter)+
      (stories.length?`<ul class="cr-news">${cut(stories, ui, "news", 12).map((n) => `<li class="is-${esc(n.kind || "x")}"><small>${esc(n.y)}</small> ${esc(n.t)}${n.by && L.REPORTERS[n.by] ? ` <small class="cr-by">${esc(L.REPORTERS[n.by].name)}</small>` : ""}${related(n)}</li>`).join("")}</ul>${rest(stories, ui, "news", 12, "news")}`:'<p class="cr-note">No matching stories yet.</p>');
  }
  function hall(car, ui) {
    const H = ui.hall || [];
    return `<h3 class="cr-h3">Hall of careers <small>this device</small></h3>${H.length ? `<ul class="cr-people ds-hall">${H.slice().reverse().map((h) => `<li><span><b>${esc(h.name)}${h.nick ? ` "${esc(h.nick)}"` : ""}</b> <small>${esc(h.years)} · ${h.teams.map((t) => esc(t)).join(", ")} · ${h.svc} big league season${h.svc === 1 ? "" : "s"}</small> <small>Majors: ${h.mlb.h} H, ${h.mlb.hr} HR, ${esc(h.mlb.avg)} AVG · ${h.titles} title${h.titles === 1 ? "" : "s"}, ${h.awards} awards</small></span><span class="cr-rel ${h.hof && h.hof.in ? "is-good" : ""}">${h.hof && h.hof.in ? "Hall of Famer" : h.retired ? "Retired" : "Earlier save"}</span></li>`).join("")}</ul>` : `<p class="cr-note">Finished careers land here, so a new player never erases the old one's story.</p>`}`;
  }
  function settings(car, ui) {
    return `<h3 class="cr-h3">Cutscenes</h3><div class="dg-seg" role="group" aria-label="Cutscenes">${[["full", "Show them"], ["short", "Big moments only"]].map(([k, l]) => `<button type="button" data-a="pref" data-k="scenes" data-v="${k}" aria-pressed="${(ui.prefs.scenes || "full") === k}">${l}</button>`).join("")}</div>
      <p class="cr-note">Every cutscene can be skipped. Reduced motion (your device setting, or the game's own) keeps the camera still and turns off fireworks and confetti.</p>
      ${ui.online || ""}<h3 class="cr-h3">Backup file</h3><p class="cr-note">Before every big change (a restore, a new career, an upgrade) the old save is kept on this device. You can also keep a copy yourself.</p>
      <button type="button" class="dg-btn" data-a="copyCode">Copy backup code</button><button type="button" class="dg-btn" data-a="saveFile">Download backup file</button><p class="cr-note" id="crCodeMsg" role="status"></p>
      <label class="cr-lbl" for="crCodeIn">Restore from a code</label><textarea id="crCodeIn" rows="2" spellcheck="false"></textarea>
      <button type="button" class="dg-btn" data-a="restore">Restore this career</button>
      <label class="cr-lbl" for="crFileIn">Restore from a file</label><input id="crFileIn" class="cr-file" type="file" accept=".txt,text/plain">
      ${ui.hasBackup ? `<button type="button" class="dg-btn" data-a="undoBak">Bring back the previous save</button>` : ""}
      ${ui.sandbox ? "" : '<button type="button" class="dg-btn" data-a="slots" aria-haspopup="dialog">My careers · Switch or start another</button>'}
      <h3 class="cr-h3">Start over in this slot</h3><button type="button" class="dg-btn cr-danger" data-a="wipe">Retire this save and start a new career</button>
      ${ui.dev ? devTools(ui) : ""}`;
  }
  // development preview tools (only on a development copy, ?careerdev on this computer): never the real save
  function devTools(ui) {
    return `<section class="cr-box cr-dev"><h3 class="cr-h3">Preview tools <small>${ui.sandbox ? "sandbox" : "off"}</small></h3>
      <p class="cr-note">${ui.sandbox ? "You're in a sandbox copy. Nothing here touches your real career or any score." : "These run on a sandbox copy of your career. Your real save is kept apart."}</p>
      <div class="cr-grid2">${[["AA", "Jump to Double-A"], ["MLB", "Jump to the majors"], ["post", "Jump to October"], ["winter", "Jump to the winter"], ["retire", "Jump to retirement"], ["exit", "Leave the sandbox"]].map(([k, l]) => `<button type="button" class="dg-btn" data-a="dev" data-v="${k}">${l}</button>`).join("")}</div>
      <h4 class="cr-h3">Play a crossroads</h4><div class="cr-grid2">${C.X.ROADS.map((e) => e.id).map((k) => `<button type="button" class="dg-btn" data-a="dev" data-v="cross:${k}">${k}</button>`).join("")}</div>
      <h4 class="cr-h3">Play a scene</h4><div class="cr-grid2">${["recruit", "draft", "bus", "promo", "back", "demote", "sponsor", "trade", "fa", "allstar", "call", "debut", "firstProHR", "firstMLBHR", "champ", "retire", "hof", "chapter"].map((k) => `<button type="button" class="dg-btn" data-a="dev" data-v="scene:${k}">${k}</button>`).join("")}</div></section>`;
  }

  /* ---------- shareable cards: an image to download or share, and the same in plain words ---------- */
  // Use only the frozen numbers on each card. A later promotion must never
  // put the current batting line on an earlier stop.
  function timelineCanvas(name, entries) {
    const cv=document.createElement("canvas");
    cv.width=1080; cv.height=1350;
    const g=cv.getContext("2d"), gold="#ffd486", white="#f6f9ff";
    const sky=g.createLinearGradient(0,0,900,1350);
    sky.addColorStop(0,"#18385a"); sky.addColorStop(.54,"#0a1a32"); sky.addColorStop(1,"#061123");
    g.fillStyle=sky; g.fillRect(0,0,1080,1350);
    const label=(str,x,y,size,color,width)=>{
      g.fillStyle=color;g.font="800 "+size+"px Arial, sans-serif";
      g.fillText(str,x,y,width);
    };
    g.strokeStyle="#527495";g.lineWidth=3;g.strokeRect(30,30,1020,1290);
    g.save();g.translate(941,130);g.rotate(Math.PI/4);
    g.strokeStyle=gold;g.lineWidth=6;g.strokeRect(-47,-47,94,94);
    g.fillStyle=gold;for(const x of [-47,47])for(const y of [-47,47])g.fillRect(x-10,y-10,20,20);
    g.restore();
    label("D I N G E R S    /    CAREER",76,105,36,gold,760);
    label(name,73,211,84,white,920);
    const step=Math.min(232,916/entries.length);
    const start=278+(916-step*entries.length)/2;
    const rail=145;
    g.fillStyle="#5e809b";g.fillRect(rail-2,start+52,4,step*(entries.length-1));
    entries.forEach(({year,title,scope,h,hr,rbi},i)=>{
      const y=start+i*step;
      g.fillStyle="#102945";g.fillRect(239,y,763,step-16);
      g.fillStyle="#071b31";g.fillRect(58,y+27,169,64);
      label(year,87,y+75,48,gold,130);
      g.save();g.translate(rail,y+119);g.rotate(Math.PI/4);g.fillStyle=gold;g.fillRect(-12,-12,24,24);g.restore();
      label(title,268,y+61,46,white,700);
      label(scope.toUpperCase()+" TOTALS",268,y+103,28,"#97c5e7",700);
      label(h+" H     "+hr+" HR     "+rbi+" RBI",268,y+149,39,gold,700);
    });
    label("Start your career",76,1270,36,white,360);
    label("nathanskown.dev/wip/dingers/",481,1270,35,gold,520);
    return cv;
  }

  function shareText(car, kind, m) {
    if (kind === "stage") return `${m.name} · #${m.num} · ${m.title} · ${m.y} · ${m.team}`;

    if (kind === "card" && car.level === "COL") {
      const s=car.season.stats;
      return `${car.p.name} · #${car.p.num} · ${teamName(myTeam(car))}${s.ab ? " · "+pct(s.h/s.ab)+" AVG" : ""}`;
    }
    const nm = car.p.name, t = myTeam(car), src = kind === "retire" ? C.tally(car).line : car.mlb?.pa ? car.mlb : car.career, cs = C.slash(src);
    if (kind === "mem" && m) return `${m.title}: ${m.head.replace(/([.!?])$/, "")}${/[!?]$/.test(m.head) ? m.head.slice(-1) : "."} ${m.y}${m.team ? `, ${m.team}` : ""}. Dingers Career mode`;
    if (kind === "retire") return C.tidy(car.debut ? `${nm} retires: ${car.svc} big league season${car.svc === 1 ? "" : "s"}, ${car.mlb.h} hits, ${car.mlb.hr} homers` : `${nm} retires: reached ${C.LV[C.topLevel(car)].name}, ${src.h} hits, ${src.hr} homers`) + `${car.retired && car.retired.hof && car.retired.hof.inducted ? ", Hall of Famer" : ""}. Dingers Career mode`;
    return `${nm}, number ${car.p.num}, ${teamName(t)}: ${pct(cs.avg)} with ${C.tidy(`${src.hr} homers`)}${car.mlb && car.mlb.pa ? " in the majors" : ""}. Dingers Career mode`;
  }
  // draws the card (career-cards.js) or a story page at 1080 by 1350 in the team's colours. Returns a canvas
  function shareCanvas(car, kind, m, back=false, photo=null) {
    const W0 = 1080, H0 = 1350, cv = document.createElement("canvas"); cv.width = W0; cv.height = H0;
    const g = cv.getContext("2d"), t = lookOf(kind === "mem" && m ? teamOf(car, m) : myTeam(car)), a = A.fillOf(t.a) || "#112233", b = t.b || "#ffcc33", ink = inkOn(b, a);
    const font = (w, s) => `${w} ${s}px "Arial Narrow", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif`;
    if (kind === "stage" || kind === "card" || (kind === "retire" && self.DingersCareerCards)) {
      const CD = self.DingersCareerCards, s = m?.card, player = m || car.p, major = car.mlb?.pa > 0;
      const stats = s || (kind === "retire" ? C.tally(car).line : major ? car.mlb : car.level === "COL" ? car.season.stats : car.career);
      const club = s ? (m.level === "COL" ? C.COL[s.college] : TM.byId[s.club]) : t;
      const o = { design: CD.designOf(kind, m), photo, name: player.name, num: player.num, pos: s?.pos || car.p.pos, team: m?.team || teamName(myTeam(car)), year: m?.y || (kind === "retire" && car.retired?.year) || car.year, title: m?.title || (kind === "retire" ? (car.svc ? `${car.svc} big league season${car.svc === 1 ? "" : "s"}` : "A pro career") : C.LV[car.level].name),
        scope: s?.scope || (kind === "retire" ? (car.debut ? "MLB" : "Pro") : major ? "MLB" : car.level === "COL" ? "College" : "Career"), stats, avg: pct(stats.ab ? stats.h / stats.ab : 0), ink: club?.a || "#244778", trim: club?.b || "#ffd17a", serial: CD.serial(m, car), level: (C.LV[m?.level || car.level]?.name || "").toUpperCase(), hof: !!car.retired?.hof?.inducted,
        bats: car.p.bats, throws: car.p.throws, height: feet(car.p.height), town: car.p.town, story: m ? [m.head && m.head.replace(/([^.!?])$/, "$1."), m.text].filter(Boolean).join(" ") : car.p.nick ? `They call this one “${car.p.nick}.”` : "", edition: car.merch && kind === "card" ? `HOMETOWN EDITION ${car.merch.year}` : "" };
      return back ? CD.back(cv, o) : CD.front(cv, o);
    }
    g.fillStyle = "#0b0f1c"; g.fillRect(0, 0, W0, H0);
    g.fillStyle = a; g.fillRect(40, 40, W0 - 80, H0 - 80);
    g.fillStyle = b; g.fillRect(40, 40, W0 - 80, 18); g.fillRect(40, H0 - 58, W0 - 80, 18);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(80, 120, W0 - 160, H0 - 330);
    g.textAlign = "center"; g.fillStyle = "#fff";
    const wrap = (txt, x, y, max, lh, f) => { g.font = f; const words = String(txt).split(/\s+/); let line = "", yy = y; for (const w of words) { const test = line ? line + " " + w : w; if (g.measureText(test).width > max && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = test; } if (line) g.fillText(line, x, yy); return yy + lh; };
    if (kind === "mem" && m) {
      g.font = font(700, 40); g.fillStyle = ink; g.fillText(`${m.y}${m.team ? "  ·  " + m.team.toUpperCase() : ""}`, W0 / 2, 200);
      g.fillStyle = "#fff"; let y = wrap(m.title.toUpperCase(), W0 / 2, 320, 860, 96, `italic ${font(900, 92)}`);
      y = wrap(m.head, W0 / 2, y + 30, 860, 62, font(700, 52));
      g.fillStyle = "rgba(255,255,255,.85)"; y = wrap(m.text || "", W0 / 2, y + 30, 820, 50, font(400, 40));
      if (m.stats) { g.fillStyle = ink; g.font = font(800, 56); g.fillText(m.stats, W0 / 2, Math.min(y + 70, H0 - 300)); }
    } else {
      const src = kind === "retire" ? C.tally(car).line : car.mlb && car.mlb.pa ? car.mlb : car.career, cs = C.slash(src);
      g.font = font(900, 360); g.fillStyle = "rgba(255,255,255,.16)"; g.fillText(String(car.p.num), W0 / 2, 560);
      g.fillStyle = ink; g.font = font(800, 44); g.fillText(`${car.p.pos}  ·  ${String(teamName(myTeam(car))).toUpperCase()}`, W0 / 2, 200);
      g.fillStyle = "#fff"; let y = wrap(car.p.name.toUpperCase(), W0 / 2, 700, 900, 120, `italic ${font(900, 120)}`);
      if (car.p.nick) { g.font = `italic ${font(700, 52)}`; g.fillText(`"${car.p.nick}"`, W0 / 2, y); y += 70; }
      g.font = font(800, 64); g.fillText(`${pct(cs.avg)}  ·  ${src.hr} HR  ·  ${src.rbi} RBI`, W0 / 2, y + 40);
      g.font = font(500, 40); g.fillStyle = "rgba(255,255,255,.85)";
      g.fillText(kind === "retire" && !car.debut ? `Reached ${C.LV[C.topLevel(car)].name}` : kind === "retire" ? `${car.svc} big league season${car.svc === 1 ? "" : "s"}${car.retired && car.retired.hof && car.retired.hof.inducted ? "  ·  Hall of Famer" : ""}` : `${car.mlb && car.mlb.pa ? "In the majors" : "Pro career"}  ·  ${car.awards.length} awards  ·  ${car.titles || 0} titles`, W0 / 2, y + 110);
    }
    g.fillStyle = "#fff"; g.font = `italic ${font(900, 64)}`; g.fillText("DINGERS", W0 / 2, H0 - 140);
    g.font = font(700, 30); g.fillStyle = "rgba(255,255,255,.8)"; g.fillText("nathanskown.dev/wip/dingers/?career=1", W0 / 2, H0 - 96);
    return cv;
  }

  R.bind({ fold, meter });
  self.DingersCareerPanes = { readNotes, route, jersey, fold, home, goals, octoberArt, postPath, player, stats, club, more, card, paper, feed, ready, lookOf, myTeam, teamName, clubFull, cash, lineWord, feet, pct, meter, timelineCanvas, shareText, shareCanvas, teamOf, inkOn };
})();
