/* Dingers: Career mode, the front office's pages: what to do next, what you're working on, rivalries, old friends, your
   specialty, sponsors and what you owe them, the league and its record book, and the museum of your own career.
   Plain, readable lists built only from career-deep.js's data (hq, objectives, museum). Whoever redesigns these can throw
   this file away and keep the data. Nothing here changes a career: career-ui.js handles the taps. */
(function () {
  "use strict";
  const C = self.DingersCareer, L = self.DingersCareerLife, D = C.DEEP, TI = C.TIES, DE = C.DEAL, LG = self.DingersCareerLeague, A = self.DingersApp, TM = A.teams, esc = A.esc;
  const num = (n) => Number(n || 0).toLocaleString("en-US"), club = (id) => (TM.byId[id] ? TM.byId[id].name : id), full = (id) => { const t = TM.byId[id]; return t ? `${t.city} ${t.name}`.trim() : id; }, s = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;
  let fold = null, meter = null; const bind = (o) => { fold = o.fold; meter = o.meter; };
  const li = (a, b, r) => `<li><span><b>${a}</b> <small>${b}</small></span>${r == null ? "" : `<b class="cr-val">${r}</b>`}</li>`;
  const note = (t) => `<p class="cr-note">${esc(t)}</p>`, list = (rows) => `<ul class="cr-parts">${rows.join("")}</ul>`;

  // Home: one suggestion, then everything you could be working on
  function today(car) {
    if (car.stage === "retired") return "";
    const n = D.next(car), O = D.objectives(car), st = C.ARC.open(car).filter((x) => x.last), go = n.act !== "play";
    return `<section class="cr-box" aria-labelledby="crTodo"><h3 class="cr-h3" id="crTodo">What to do next</h3><p class="cr-next-tip"><b>${esc(n.t)}.</b> <small>${esc(n.why || "")}</small></p>${go ? `<button type="button" class="dg-btn" data-a="goto" data-v="${esc(n.act)}">Go there</button>` : ""}</section>
      ${O.length ? fold("goals", "What you're working on", `${s(O.length, "goal")}`, list(O.map((o) => li(`${esc(o.kind)}: ${esc(o.t)}`, `${o.left ? esc(o.left) + " · " : ""}Worth: ${esc(o.pay.toLowerCase())}`, `${o.k === "ops" || (o.n < 2 && o.n > 0 && o.v % 1) ? C.f3(o.v) : num(o.v)}<small>&nbsp;of&nbsp;${o.n < 2 && o.n % 1 ? C.f3(o.n) : num(o.n)}</small>`))) + note("All optional. There's no clock but the season."), true) : ""}
      ${st.length ? fold("stories", "Stories still open", s(st.length, "story").replace("storys", "stories"), list(st.map((x) => li(esc(x.name), `Since ${x.since}. You said: ${esc(x.last.toLowerCase())}`)))) : ""}`;
  }
  // Clubhouse, People: rivals and the people you've left behind
  function company(car) {
    const F = TI.list(car), on = F.filter((f) => f.st === "on"), past = F.filter((f) => f.st === "done"), seen = F.filter((f) => !f.st || f.st === "gone").slice(0, 6), folk = (car.folk || []).slice().sort((a, b) => b.y - a.y);
    const how = { tell: "You talked it out", shake: "You shook hands", sign: "You signed the ball", film: "You learned the pitch", retired: "He retired", faded: "It cooled off" };
    const row = (f) => li(esc(f.name), `${esc(f.st === "on" ? f.why || "" : f.st === "done" ? `${f.since || f.first} to ${f.over}. ${how[f.how] || ""}` : `${esc(C.LV[f.lv].name)}, ${f.y}`)}`, esc(TI.line(f)));
    return `${on.length ? `<h3 class="cr-h3">Rivals</h3>${list(on.map(row))}` : ""}${on.length ? note("A rivalry changes what's said and written about a game. His pitches are the same as anybody's.") : ""}
      ${F.length || folk.length ? fold("ties", "People from along the way", `${s(F.length, "pitcher")}, ${s(folk.length, "old friend")}`, `${past.length ? `<h4 class="cr-h4">Rivalries, finished</h4>${list(past.map(row))}` : ""}${seen.length ? `<h4 class="cr-h4">Pitchers who know you</h4>${list(seen.map(row))}` : ""}${folk.length ? `<h4 class="cr-h4">Old staff and roommates</h4>${list(folk.map((f) => li(esc(f.name), `${esc(TI.ROLE[f.role])}, ${esc(f.team)}, ${f.y}`, f.bond >= 0.5 ? "Good terms" : f.bond <= -0.8 ? "Bad terms" : "Even")))}${note("Any of them can turn up again at your next stop, and they remember how you left it.")}` : ""}`) : ""}`;
  }
  // Player: the specialty
  function specialty(car) {
    if (car.level === "COL" || car.stage === "retired") return ""; const cur = car.spec, ok = D.canSpec(car);
    return fold("spec", "Specialty", cur ? `${D.SPECS[cur.k].name}, level ${cur.lv} of 3` : "Choose one", `${note("One thing to be known for. It helps in one place and costs you in another. Keep it a full season and it grows, up to level 3: the good side gets half as much stronger each time, the cost stays put. You can change it once a year, and a new one starts at level 1. Your own swing never changes.")}
      ${ok || !cur ? "" : note(`Set for ${car.year}. You can change it next season.`)}<div class="cr-list">${Object.entries(D.SPECS).map(([k, x]) => `<button type="button" class="cr-opt" data-a="spec" data-v="${k}" ${cur && cur.k === k ? 'aria-pressed="true" disabled' : ok ? "" : "disabled"}><b>${esc(x.name)}${cur && cur.k === k ? " ✓" : ""}</b><small>${esc(x.up)}. Costs: ${esc(x.cost.charAt(0).toLowerCase() + x.cost.slice(1))}. Suits: ${esc(x.who.charAt(0).toLowerCase() + x.who.slice(1))}.</small></button>`).join("")}</div>`, !cur && car.proGames >= 5);
  }
  // Player, where you stand: what trust and the room are doing for you
  function standing(car) { if (car.level === "COL" || car.stage === "retired") return ""; const x = D.standing(car); return `<div class="cr-box"><b>What they're worth today</b>${list([li("Manager trust", esc(x.trust.does.filter(Boolean).join(". ")), esc(x.trust.word)), li("Clubhouse", esc(x.chem.does.filter(Boolean).join(". ")), esc(x.chem.word))])}<small>${esc(x.note)}</small></div>`; }
  // Bank: sponsors and what you owe them
  function sponsors(car) {
    const X = DE.look(car), old = Object.entries(car.sponsorBlockedUntil || {}).filter(([, y]) => y >= car.year); if (!X.length && !old.length && !car.sig) return "";
    return `<h3 class="cr-h3">Sponsors</h3>${X.length ? `<ul class="cr-parts ds-partners">${X.map((x) => li(`${esc(x.brand)}`, `${esc(x.category)} · ${C.money(x.pay)} a season · ${x.left === "life" ? "for life" : `${s(x.left, "season")} left`}${x.kept ? ` · ${s(x.kept, "promise")} kept` : ""}${x.duty ? `<br>You promised: ${esc(x.duty.t.charAt(0).toLowerCase() + x.duty.t.slice(1))} · ${x.duty.ok ? "on track" : `${num(x.duty.v)} of ${num(x.duty.n)}`}` : ""}`, null)).join("")}</ul>` : ""}
      ${car.sig ? note(`Your own model: the ${car.sig.name}, since ${car.sig.y}.${car.sig.pay ? " Royalties arrive each spring." : " Sold at cost to kids."}`) : ""}${old.length ? note(`Not calling for a while: ${old.map(([id, y]) => `${(L.BRANDS.find((b) => b.id === id) || { name: id }).name} (until ${y + 1})`).join(", ")}.`) : ""}${note("One brand for each kind of product. Keep a season's promise for a 10% bonus and a better renewal. Miss two in a row and the deal ends.")}`;
  }
  // Stats, league: the stars, who won what, and the record book
  function around(car) {
    const y = car.year, H = (car.hist || []).slice().reverse(), R = LG.records(car.seed), cr = car.club && car.level !== "COL" ? LG.clubRecords(car.seed, car.club) : null, W0 = { hr: "Home runs", h: "Hits", rbi: "RBI", sb: "Steals" };
    const mine = car.recs || {}, rec = (scope, span, k, o) => { const m = Object.entries(mine).filter(([x]) => x.startsWith(`${scope}|${span}|${k}`)).map(([, x]) => x).sort((a, b) => b.v - a.v)[0]; return li(`${span === "season" ? "Season" : "Career"} ${W0[k].toLowerCase()}`, m ? `${esc(car.p.name)}, ${m.y}` : `${esc(o[span][k].name)}, ${o[span][k].y}`, num(m ? m.v : o[span][k].v)); };
    const book = (scope, o) => list(["season", "career"].flatMap((sp) => ["hr", "h", "rbi", "sb"].map((k) => rec(scope, sp, k, o))));
    const stars = ["AL", "NL"].map((lg) => `<h4 class="cr-h4">${lg}</h4>${list(LG.cast(car.seed, y, lg).slice(0, 5).map((x) => { const t = LG.career(car.seed, lg, x.id, y - 1); return li(esc(x.name), `${esc(x.pos)}, ${esc(club(x.club))}, age ${x.age}${x.rookie ? " · rookie" : ""}`, x.rookie || !t.seasons ? "" : `${num(t.h)} H, ${num(t.hr)} HR`); }))}`).join("");
    return fold("stars", "The best in the majors", `${y}, career totals before this season`, stars) + (H.length ? fold("champs", "Champions and MVPs", s(H.length, "season"), list(H.map((h) => li(`${h.y}: ${h.champ ? esc(club(h.champ)) : "No champion recorded"}`, `MVPs: ${esc(h.AL.name)} (AL), ${esc(h.NL.name)} (NL)`)))) : "") + (cr ? fold("clubrec", `${esc(club(car.club))} record book`, "", book(car.club, cr)) : "") + fold("mlbrec", "Big league record book", "Every name here is made up", book("MLB", R));
  }
  // More, History: the museum
  function museum(car) {
    const M = D.museum(car), when = (m) => [m.opp ? `vs. ${esc(m.opp)}` : "", m.by ? `off ${esc(m.by)}` : "", m.inn ? `${esc(C.ord(m.inn))} inning` : "", m.dist ? `${m.dist} ft` : "", m.score ? esc(m.score) : "", m.unplayed ? "reached in a simulated game" : ""].filter(Boolean).join(", ");
    const rec = Object.values(car.recs || {}).length; const ms = M.milestones.slice().reverse();
    return `${car.retired && car.retired.after ? `<section class="cr-box"><h3 class="cr-h3">Afterward</h3><p class="cr-note">${esc(car.retired.after)}</p></section>` : ""}
      ${M.clubs.length ? `<h3 class="cr-h3">Club by club <small>big leagues</small></h3>${list(M.clubs.map((x) => li(esc(x.name), `${s(x.seasons, "season")}${x.retired ? " · number retired" : ""}${x.statue ? " · statue outside" : ""}`, `${num(x.h)} H, ${num(x.hr)} HR`)))}` : ""}
      ${M.legend ? `<section class="cr-box"><h3 class="cr-h3">Next to the greats</h3><p class="cr-note">Your numbers look most like ${esc(M.legend.like.name)} (${esc(M.legend.like.pos)}, ${esc(club(M.legend.like.club))}, ${M.legend.like.from} to ${M.legend.like.to}): ${num(M.legend.like.h)} hits, ${num(M.legend.like.hr)} homers, ${C.f3(M.legend.like.avg)}. ${esc(M.legend.like.name.split(" ")[0])} ${esc(M.legend.like.note)}.</p><p class="cr-note">Put on a list with this league's ten made-up legends, you're No. ${M.legend.hitsRank} of 11 in hits and No. ${M.legend.hrRank} of 11 in homers.</p></section>` : ""}
      <h3 class="cr-h3">Milestones <small>${ms.length}</small></h3>${ms.length ? `<ul class="cr-news">${ms.slice(0, 14).map((m) => `<li class="${m.big ? "is-big" : ""}"><small>${m.y}, age ${m.age}</small> ${esc(m.t)}${when(m) ? ` <small>${when(m)}</small>` : ""}</li>`).join("")}</ul>${ms.length > 14 ? fold("miles", "Earlier milestones", String(ms.length - 14), `<ul class="cr-news">${ms.slice(14).map((m) => `<li><small>${m.y}, age ${m.age}</small> ${esc(m.t)}${when(m) ? ` <small>${when(m)}</small>` : ""}</li>`).join("")}</ul>`) : ""}` : note("Your first hit, your first homer, the round numbers. They're written down here as they happen.")}
      ${M.seasons.length ? fold("yby", "Year by year", s(M.seasons.length, "season"), `<div class="cr-scroll"><table class="cr-table"><thead><tr><th scope="col">Year</th><th scope="col">Age</th><th scope="col">Team</th><th scope="col">AVG</th><th scope="col">HR</th><th scope="col">RBI</th></tr></thead><tbody>${M.seasons.map((x) => `<tr><th scope="row">${x.y}</th><td>${x.age}</td><td>${esc(x.team)}${x.champ ? " ★" : ""}</td><td>${C.f3(C.slash(x.line).avg)}</td><td>${x.line.hr}</td><td>${x.line.rbi}</td></tr>`).join("")}</tbody></table></div>${note("★ World Series champions")}`) : ""}
      ${rec ? fold("myrec", "Records you hold or held", String(rec), list(M.records.map((r) => li(`${r.scope === "MLB" ? "Big league" : esc(club(r.scope))} ${esc(r.span)} ${esc({ hr: "homers", h: "hits", rbi: "RBI", sb: "steals" }[r.stat])}`, `${r.y}, passing ${esc(r.who)}'s ${num(r.was)}`, num(r.v))))) : ""}
      ${M.stories.length ? fold("told", "Stories, finished", String(M.stories.length), list(M.stories.slice().reverse().map((x) => li(esc(x.name), `${x.y}. ${esc(x.end)}`)))) : ""}
      ${M.goals.length ? fold("kept", "What you said each spring", `${M.goals.filter((g) => g.ok).length} of ${M.goals.length} done`, list(M.goals.slice().reverse().map((g) => li(`${g.y}: ${esc(g.t)}`, "", g.ok ? "Done" : "Missed")))) : ""}
      ${M.sponsors.length ? fold("loyal", "Sponsors, and promises kept", "", list(M.sponsors.sort((a, b) => b.seasons - a.seasons).map((x) => li(esc(x.name), "", s(x.seasons, "season"))))) : ""}`;
  }
  // an offer from a sponsor: what they are and what they'd expect
  function pitch(car, o) {
    const m = DE.meta(o.id); if (!m) return ""; const d = DE.duty(o.id, car), c = DE.clash(car, o.id);
    return `${L.CAMPAIGNS[o.id] ? "" : `<p class="cr-quote">${esc(m.copy)}</p>`}${list([li("What they make", esc(m.category)), li("What they're like", `${esc(m.character.charAt(0).toUpperCase() + m.character.slice(1))}. They care about ${esc(m.stands)}`), li("What you'd promise", `${esc(d.t)}. Keep it for a 10% bonus and a better renewal. Miss two years in a row and it ends`)])}${o.renew ? note(`They've been with you before, and you kept your word ${o.renew === 1 ? "once" : `${o.renew} times`}. ${o.life ? "This one is for life: no more renewals, and no more talk of ending it." : "This is a raise."}`) : ""}${c ? `<p class="cr-warn">You already have a ${esc(m.category.toLowerCase())} deal with ${esc(c.brand)} (${C.money(c.pay)} a season). Signing here ends it, and they won't call again until ${car.year + 5}.</p>` : ""}`;
  }
  const kick = (ev) => ({ press: "Postgame", chapter: `Spring training · ${"the season ahead"}`, settle: "A rivalry", sponsor: "Sponsors", optout: "Contract", beat: { draft: "Before the draft", signed: "Newly signed", winterFarm: "The offseason", winterBig: "The offseason", october: "October", after: "After baseball" }[ev.kind] }[ev.deep] || (ev.arc ? C.ARC.ARCS.find((a) => a.id === ev.arc)?.name : null) || "Decision");
  self.DingersCareerRooms = { bind, today, company, specialty, standing, sponsors, around, museum, pitch, kick };
})();
