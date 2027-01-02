/* Dingers: the scorebook. What a finished Three Innings game or Derby round adds up to: the box score, the Player of the
   Game, the story of it, the best plays, your running records and the feats you've done. Everything is worked out from what
   the rules already recorded (the pitch log and the final state) after the game is over, so nothing here can change a result.

   Two books live in the save: store.book (Three Innings) and store.dbook (the Derby). Each remembers the keys of the last
   games it counted, so a game picked up again, a refresh on the final card or a second tab can't be counted twice. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js"), PK = need("DingersParks", "./parks.js"), CH = need("DingersClubhouse", "./clubhouse.js"), PIT = need("DingersPitching", "./pitching.js");
  const HITS = ["1B", "2B", "3B", "HR"], BASES = { "1B": 1, "2B": 2, "3B": 3, HR: 4 }, KEYS = 60;
  const num = (v) => (Number.isFinite(v) && v >= 0 ? v : 0), obj = (v) => v && typeof v === "object" && !Array.isArray(v);
  const s = (n, w, many) => `${n} ${n === 1 ? w : many || w + "s"}`, ord = (n) => ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"][n] || `${n}th`;
  const f3 = (v) => (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, ""));

  /* ================= THREE INNINGS ================= */
  const batLine = () => ({ pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, bb: 0, k: 0 });
  function count(b, res) {
    b.pa++; if (res.kind !== "BB" && res.label !== "Sacrifice fly") b.ab++;
    if (HITS.includes(res.kind)) { b.h++; if (res.kind === "2B") b.d++; if (res.kind === "3B") b.t++; if (res.kind === "HR") b.hr++; }
    if (res.kind === "BB") b.bb++; if (res.kind === "K" || res.kind === "KL") b.k++;
    if (res.kind !== "DP") b.rbi += res.runs || 0; // a run on a double play counts, but nobody drives it in
    return b;
  }
  const add = (a, b) => { for (const k of Object.keys(b)) a[k] = num(a[k]) + num(b[k]); return a; };

  /* g: { key, sc, gs, log, bat } as the app holds it; me, opp: { id, city, name }. The whole report on one finished game */
  function report(g, me, opp) {
    const gs = g.gs, log = (g.log || []).filter((e) => e && e.ab && e.res), top = log.filter((e) => e.ab.top), ours = log.filter((e) => !e.ab.top), won = gs.end === "win";
    const them9 = CH.lineup(opp.id, g.sc.arm.hitters), us9 = CH.ours(me.id, g.sc.lineup), myArm = CH.ourArm(me.id, g.sc.arm);
    const T = CH.scout(opp.id, g.sc), innOf = (e) => Number(String(e.ab.inning).slice(1)) || 1;
    // the batting lines, yours and (when you pitched) theirs
    const bats = us9.map((p, i) => ({ side: "us", spot: i + 1, who: p, line: batLine() })), foes = them9.map((p, i) => ({ side: "them", spot: i + 1, who: p, line: batLine() }));
    for (const e of ours) if (e.res.paEnd) count(bats[e.ab.bi % 9].line, e.res);
    for (const e of top) if (e.res.paEnd) count(foes[e.ab.bi % 9].line, e.res);
    const batting = bats.reduce((a, b) => add(a, b.line), batLine()), Y = gs.tally, // Seven runs can end a half with fewer than three outs.
      outsGot = g.bat ? null : top.reduce((n,{res:r}) =>
        n + (!r.paEnd || r.hit || r.kind === "BB" ? 0 : r.kind === "DP" ? 2 : 1), 0);
    const pitching = { bf: null, outs: outsGot, h: Y.h, r: gs.them, bb: Y.bb, k: Y.k, pitches: gs.tn, played: !g.bat };
    // the score after each half inning: how far behind you were, and who led when
    const steps = [], n = gs.line.them.length; let u = 0, t = 0;
    for (let i = 0; i < n; i++) { t += num(gs.line.them[i]); steps.push([u, t]); if (gs.line.us[i] != null) { u += num(gs.line.us[i]); steps.push([u, t]); } }
    const down = Math.max(0, ...steps.map(([a, b]) => b - a)), led = Math.max(0, ...steps.map(([a, b]) => a - b));
    const walkoff = won && ours.length > 0 && !!ours[ours.length - 1].res.walkoff, margin = Math.abs(gs.us - gs.them);
    const facts = { won, us: gs.us, them: gs.them, margin, innings: n, extra: n > 3, walkoff, comeback: won ? down : 0, blown: won ? 0 : led, shutout: won && gs.them === 0, blanked: !won && gs.us === 0, park: g.sc.park, opp: opp.id, mode: g.bat ? "bat" : "full" };
    const plays = highlights(g, { log, top, ours, us9, them9, me, opp, innOf, T, myArm });
    // The opponent changes arms before the third. Attribute each pitch to its actual role.
    const staff=["starter","closer"].map(role=>({role,name:T[role].name,pitches:0,r:0,...batLine()}));
    const scoring=[];
    for(const e of log){
      const inn=innOf(e), r=e.res;
      if(!e.ab.top){
        const arm=staff[inn>=3?1:0];
        arm.pitches++;
        if(r.paEnd) count(arm,r);
        arm.r+=r.runs||0;
      }
      if(r.runs){
        const who=(e.ab.top?them9:us9)[e.ab.bi%9];
        scoring.push({inn,top:!!e.ab.top,runs:r.runs,text:who.name+" · "+(r.label||r.kind)});
      }
    }
    if(g.bat) gs.line.them.forEach((runs,i)=>{
      if(runs) scoring.push({inn:i+1,top:true,runs,text:"Simulated half"});
    });
    scoring.sort((a,b)=>a.inn-b.inn || Number(b.top)-Number(a.top));
    // Simulated halves are appended separately. Rebuild the running score only
    // after sorting, without changing any entry in the saved pitch log.
    let home = 0, away = 0;
    scoring.forEach((play,i) => {
      const behind = play.top ? away <= home : home <= away;
      if (play.top) away += play.runs; else home += play.runs;
      play.home = home;
      play.away = away;
      play.turn = walkoff && i === scoring.length-1 ? "Walk-off" :
        home === away ? "Tie game" : behind ? (i ? "Takes lead" : "First run") : "";
    });
    const arms=staff.filter(a=>a.pitches);
    const potg = star({ arms, bats, foes, pitching, facts, plays, myArm, me, opp, T, ours, gs });
    return { v: 1, key: g.key, facts, batting, pitching, arms, scoring, bats: bats.filter((b) => b.line.pa), foes: foes.filter((b) => b.line.pa), plays, potg, recap: recap({ facts, plays, potg, me, opp, steps, batting, pitching, bats, T }), longest: ours.reduce((m, e) => (e.res.kind === "HR" ? Math.max(m, num(e.res.dist)) : m), 0) };
  }

  /* ---------- the best plays ----------
     Each finished at-bat gets a weight from what it did to the game: runs, a tie broken, a lead taken, the last swing,
     how late it was. log: the entry's place in the pitch log, so the replay can be built from it later */
  function highlights(g, c) {
    const out = [];
    let us = 0, them = 0;
    c.log.forEach((e, i) => {
      const r = e.res, top = !!e.ab.top, inn = c.innOf(e), late = Math.min(1, inn / 3), was = e.ab.us - e.ab.them;
      us = e.ab.us + (top ? 0 : r.runs || 0); them = e.ab.them + (top ? r.runs || 0 : 0);
      if (!r.paEnd) return;
      const on = (e.ab.runners || []).filter(Boolean).length, now = us - them, hr = r.kind === "HR", k = r.kind === "K" || r.kind === "KL";
      const who = top ? c.them9[e.ab.bi % 9] : c.us9[e.ab.bi % 9]; let w = 0, why = "";
      const swing = (top ? was >= 0 && now < 0 : was <= 0 && now > 0), tie = was !== 0 && now === 0;
      w += (r.runs || 0) * (1.5 + late) + (hr ? 2 : BASES[r.kind] ? BASES[r.kind] * 0.4 : 0) + (swing ? 3 * late + 1 : 0) + (tie ? 2 * late + 0.5 : 0) + (r.walkoff ? 6 : 0) + (hr && r.dist >= 440 ? 1 : 0);
      if (top && !HITS.includes(r.kind) && r.kind !== "BB") { w += on * 0.5 + (k ? 0.6 : 0) + (e.ab.outs === 2 && on ? 1.2 * late + 0.4 : 0) + (r.kind === "DP" ? 1.6 : 0); if (Math.abs(was) > 3) w *= 0.4; }
      if (!top && !HITS.includes(r.kind) && !r.runs) w *= 0.2;
      if (w < 1) return;
      const last = who.name.split(" ").slice(1).join(" "), num0 = r.dist ? `${r.dist} feet` : "";
      if (r.walkoff) why = "Won the game"; else if (swing) why = top ? `Put ${c.opp.name} ahead` : "Put you ahead"; else if (tie) why = "Tied the game"; else if (hr && r.runs >= 4) why = "Cleared the bases"; else if (r.runs) why = `${s(r.runs, "run")} in`; else if (r.kind === "DP") why = "Two outs on one ball"; else if (k && on) why = `Left ${on} on base`; else why = top ? "Kept them off the board" : "Got it started";
      const what = hr ? `${last} homers${num0 ? `, ${num0}` : ""}` : k ? `${top ? c.myArm.name.split(" ").slice(1).join(" ") : (inn>=3?c.T.closer:c.T.starter).name.split(" ").slice(1).join(" ")} strikes out ${last}` : r.kind === "DP" ? `Double play on ${last}` : HITS.includes(r.kind) ? `${last} ${r.kind === "1B" ? "singles" : r.kind === "2B" ? "doubles" : "triples"}` : r.kind === "BB" ? `${last} walks` : r.runs ? `${last} brings a run in` : `${last} is retired`;
      out.push({ log: i, weight: Math.round(w * 100) / 100, kind: r.kind, side: top ? "them" : "us", good: top ? !r.runs && !HITS.includes(r.kind) : true, inning: inn, half: top ? "top" : "bottom", text: what, why, who: who.name, score: [us, them], runs: r.runs || 0, dist: r.dist || null, walkoff: !!r.walkoff });
    });
    // the best five, shown in the order they happened
    return out.sort((a, b) => b.weight - a.weight || a.log - b.log).slice(0, 5).sort((a, b) => a.log - b.log);
  }

  /* ---------- the Player of the Game: the biggest hand in the result, from either dugout ---------- */
  function star(c) {
    const F = c.facts, all = [], outs = c.pitching.outs, decide = c.plays.filter((p) => p.why === "Won the game" || p.why === "Put you ahead" || p.why.startsWith("Put ")).slice(-1)[0];
    for (const b of c.bats.concat(c.foes)) {
      if (!b.line.pa) continue; const L = b.line, tb = L.h + L.d + 2 * L.t + 3 * L.hr, mine = b.side === "us";
      let v = tb * 0.9 + L.rbi * 1.5 + L.bb * 0.5 - L.k * 0.2 + (F.won === mine ? 1.5 : 0);
      const big = decide && decide.who === b.who.name; if (big) v += decide.walkoff ? 3 : 1.5;
      all.push({ v, side: b.side, role: "bat", name: b.who.name, team: mine ? c.me.id : c.opp.id, line: L, big });
    }
    const p = c.pitching, ip = `${Math.floor(outs / 3)}${outs%3 ? "."+outs%3 : ""}`;
    if (p.played) all.push({ v: p.k * 0.8 + outs * 0.45 - p.r * 1.9 - p.h * 0.35 - p.bb * 0.35 + (F.won ? 1.5 : 0), side: "us", role: "arm", name: c.myArm.name, team: c.me.id, line: p });
    if(!F.won && F.us<=1) for(const L of c.arms){
      all.push({v:3.4*Math.min(1,L.pa/6)+L.k*.5-L.r*1.5-L.h*.3,side:"them",role:"arm",name:L.name,team:c.opp.id,line:L});
    }
    all.sort((a, b) => b.v - a.v); const w = all[0]; if (!w) return null;
    const L = w.line, bits = [];
    if (w.role === "bat") {
      bits.push(`${L.h} for ${L.ab}`); if (L.hr) bits.push(L.hr > 1 ? `${L.hr} homers` : "a homer"); if (L.d + L.t) bits.push(s(L.d + L.t, `${L.hr ? "other " : ""}extra-base hit`)); if (L.rbi) bits.push(`${L.rbi} RBI`); if (L.bb) bits.push(s(L.bb, "walk"));
    } else bits.push(w.side === "us" ? `${ip} ${ip === "1" ? "inning" : "innings"}` : L.role==="closer"?"in relief":"the start", s(L.r, "run"), s(L.h, "hit"), s(L.k, "strikeout"));
    const why = w.role === "bat" ? (w.big ? (decide.walkoff ? "Ended it with the last swing." : "Had the hit that decided it.") : L.rbi >= 2 ? (F.won === (w.side === "us") ? "Powered the winning lineup." : "A bright spot in the loss.") : L.h >= 2 ? "On base all night." : "The best at-bat of a quiet game.") : w.side === "us" ? (L.r === 0 ? "They never scored." : L.k >= 5 ? "Kept missing bats." : "Gave the lineup time to work.") : "Your bats never got going.";
    return { name: w.name, team: w.team, side: w.side, role: w.role, line: bits.join(", "), why, score: Math.round(w.v * 10) / 10 };
  }

  /* ---------- the recap: a line, and the whole story ---------- */
  function recap(c) {
    const F = c.facts, m = c.me.name, o = c.opp.name, sc = `${Math.max(F.us, F.them)}-${Math.min(F.us, F.them)}`, ex = F.extra ? ` in ${F.innings} innings` : "", P = PK.byId[F.park], at = P ? ` at ${P.name}` : "", last = c.plays.find((p) => p.walkoff);
    const short = F.won ? (F.walkoff ? `${last ? last.who.split(" ").slice(1).join(" ") : m} ends it. ${m} walk off, ${sc}${ex}.` : F.shutout ? `${m} blank ${o}, ${sc}${ex}.` : F.comeback >= 2 ? `Down ${F.comeback}, ${m} come back to win ${sc}${ex}.` : F.margin >= 5 ? `${m} run away with it, ${sc}${ex}.` : F.margin === 1 ? `${m} hold on, ${sc}${ex}.` : `${m} beat ${o}, ${sc}${ex}.`)
      : F.blanked ? `${o} shut out ${m}, ${sc}${ex}.` : F.blown >= 2 ? `${m} let a${[8, 11, 18].includes(F.blown) ? "n" : ""} ${F.blown}-run lead get away. ${o} win ${sc}${ex}.` : F.margin === 1 ? `One run short. ${o} win ${sc}${ex}.` : `${o} beat ${m}, ${sc}${ex}.`;
    const out = [`${short.slice(0, -1)}${at}.`];
    // each inning that mattered, once
    const seen = new Set();
    for (const p of c.plays) { const id = p.inning + p.half; if (seen.has(id) || !(p.runs || p.kind === "DP" || p.why.startsWith("Left"))) continue; seen.add(id); out.push(`${p.half === "top" ? "Top" : "Bottom"} of the ${ord(p.inning)}: ${p.text[0].toUpperCase() + p.text.slice(1)}${p.why ? ` (${p.why[0].toLowerCase() + p.why.slice(1)})` : ""}, and it's ${p.score[0]}-${p.score[1]}.`); }
    if (c.pitching.played) out.push(`${c.pitching.k >= 4 ? "Your staff missed bats" : c.pitching.r === 0 ? "Your staff never blinked" : "On the mound"}: ${s(c.pitching.k, "strikeout")}, ${s(c.pitching.h, "hit")}, ${s(c.pitching.bb, "walk")}, ${s(c.pitching.pitches, "pitch", "pitches")}.`);
    if (c.batting.pa) out.push(`At the plate: ${c.batting.h} for ${c.batting.ab}${c.batting.hr ? `, ${s(c.batting.hr, "homer")}` : ""}${c.batting.bb ? `, ${s(c.batting.bb, "walk")}` : ""}.`);
    if (c.potg) out.push(`Player of the Game: ${c.potg.name} (${c.potg.line}). ${c.potg.why}`);
    return { short, full: out };
  }

  /* ---------- your running records ---------- */
  const rowOf = () => ({ g: 0, w: 0, l: 0, rf: 0, ra: 0, h: 0, hr: 0, k: 0, bb: 0, pk: 0, ph: 0, pbb: 0, outs: 0, so: 0, cb: 0, wo: 0, xi: 0, xiw: 0 });
  // full: you pitched and batted. bat: their half was played for you, so there's no pitching line of yours to keep
  function newBook() { return { v: 1, full: rowOf(), bat: rowOf(), bats: batLine(), opp: {}, park: {}, streak: 0, best: { win: 0, streak: 0, comeback: 0, runs: 0, far: 0, k: 0 }, done: {}, chal: {}, trips: [], keys: [], last: null }; }
  // a saved book, made safe to use whatever is in it. Counts that can't be read become 0; nothing else is thrown away
  function openBook(b) {
    const d = newBook(); if (!obj(b)) return d;
    const row = (x, like) => { const o = Object.assign({}, like); if (obj(x)) for (const k of Object.keys(like)) o[k] = num(x[k]); return o; };
    const out = Object.assign({}, d, b, { v: 1, full: row(b.full, rowOf()), bat: row(b.bat, rowOf()), bats: row(b.bats, batLine()), best: row(b.best, d.best), streak: num(b.streak) });
    for (const k of ["opp", "park", "done", "chal"]) if (!obj(out[k])) out[k] = {};
    for (const k of ["trips", "keys"]) if (!Array.isArray(out[k])) out[k] = [];
    out.keys = out.keys.filter((x) => typeof x === "string").slice(-KEYS);
    return out;
  }
  const games = (b) => b.full.g + b.bat.g;
  /* add a report. Returns { book, news, fresh }: news is what this game did for the first time or better than ever, and fresh
     is false (and nothing changes) for a game already in the book */
  function enter(book, R, date) {
    const b = openBook(JSON.parse(JSON.stringify(book || null))); if (b.keys.includes(R.key)) return { book: b, news: [], fresh: false };
    const F = R.facts, news = [], y = date || new Date().toISOString().slice(0, 10);
    b.keys.push(R.key); if (b.keys.length > KEYS) b.keys.shift();
    const row = b[F.mode]; row.g++; row[F.won ? "w" : "l"]++; row.rf += F.us; row.ra += F.them; row.h += R.batting.h; row.hr += R.batting.hr; row.k += R.batting.k; row.bb += R.batting.bb;
    if (F.mode === "full") { row.pk += R.pitching.k; row.ph += R.pitching.h; row.pbb += R.pitching.bb; row.outs += R.pitching.outs; if (F.shutout) row.so++; }
    if (F.won && F.comeback) row.cb++; if (F.walkoff) row.wo++; if (F.extra) { row.xi++; if (F.won) row.xiw++; }
    add(b.bats, R.batting);
    const o = b.opp[F.opp] = Object.assign({ w: 0, l: 0, form: "", last: null }, obj(b.opp[F.opp]) ? b.opp[F.opp] : {}); o[F.won ? "w" : "l"]++; o.form = (o.form + (F.won ? "W" : "L")).slice(-10); o.last = { us: F.us, them: F.them, won: F.won, d: y, park: F.park, star: R.potg && R.potg.name };
    const p = b.park[F.park] = Object.assign({ w: 0, l: 0, runs: 0, far: 0, k: 0, first: null, hist: null }, obj(b.park[F.park]) ? b.park[F.park] : {}); const met = p.w + p.l;
    p[F.won ? "w" : "l"]++;
    if (F.won && !p.first) { p.first = y; news.push({ k: "park", t: `First win at ${PK.byId[F.park].name}` }); }
    const beat = (o2, k, v, t) => { if (v > num(o2[k])) { const had = num(o2[k]); o2[k] = v; if (t && had) news.push({ k: "best", id: k, t: t(v) }); } };
    beat(p, "runs", F.us, met ? (v) => `Your most runs at ${PK.byId[F.park].name}: ${v}` : null); beat(p, "far", R.longest, met ? (v) => `Your longest homer at ${PK.byId[F.park].name}: ${v} ft` : null);
    if (F.mode === "full") beat(p, "k", R.pitching.k);
    b.streak = F.won ? b.streak + 1 : 0;
    beat(b.best, "streak", b.streak, (v) => `${v} straight wins, your longest run`); if (F.won) { beat(b.best, "win", F.margin, (v) => `Biggest win yet: by ${v}`); beat(b.best, "comeback", F.comeback, (v) => `Biggest comeback yet: from ${v} down`); }
    beat(b.best, "runs", F.us, (v) => `${v} runs, your most in a game`); beat(b.best, "far", R.longest, (v) => `${v} ft, your longest in Three Innings`); if (F.mode === "full") beat(b.best, "k", R.pitching.k, (v) => `${v} strikeouts on the mound, your most`);
    // the game worth remembering at each park: the one with the most in it
    const size = (F.walkoff ? 4 : 0) + F.comeback * 1.5 + (F.shutout ? 2 : 0) + (F.extra ? 2 : 0) + R.batting.hr + (F.won ? 1 : 0);
    if (!p.hist || size > num(p.hist.size)) p.hist = { size: Math.round(size * 10) / 10, d: y, t: R.recap.short };
    for (const c of CHALLENGES) if (!b.chal[c.id] && c.park === F.park && c.ok(R)) { b.chal[c.id] = y; news.push({ k: "challenge", id: c.id, t: `Ballpark challenge: ${c.t}` }); }
    b.last = { key: R.key, d: y, t: R.recap.short };
    for (const f of FEATS) if (!b.done[f.id] && f.ok(R, b)) { b.done[f.id] = y; news.push({ k: "feat", id: f.id, t: `${f.t}: ${f.how}` }); }
    return { book: b, news, fresh: true };
  }
  // the numbers worth showing, from the counts
  function rates(b) {
    b = openBook(b); const T = add(add(rowOf(), b.full), b.bat), B = b.bats, tb = B.h + B.d + 2 * B.t + 3 * B.hr;
    return { g: T.g, w: T.w, l: T.l, pct: T.g ? T.w / T.g : 0, rf: T.rf, ra: T.ra, diff: T.rf - T.ra, hr: T.hr, cb: T.cb, wo: T.wo, xi: T.xi, xiw: T.xiw, avg: B.ab ? B.h / B.ab : 0, obp: B.pa ? (B.h + B.bb) / B.pa : 0, slg: B.ab ? tb / B.ab : 0, k: B.k, bb: B.bb, h: B.h,
      era: b.full.outs ? (b.full.ra * 27) / b.full.outs : null, so: b.full.so, pk: b.full.pk, pbb: b.full.pbb, ph: b.full.ph, ip: b.full.outs / 3, streak: b.streak, best: b.best };
  }
  // three optional tests at each park, picked to suit it. Nothing is locked behind them: they earn a mark on the park's card and some gear for looks
  const CHALLENGES = [];
  { const kinds = {
      hr2: ["Hit two homers in a game", (R) => R.batting.hr >= 2], shut: ["Win a shutout", (R) => R.facts.shutout], back: ["Win from two runs down", (R) => R.facts.won && R.facts.comeback >= 2],
      walk: ["Win it on the last swing", (R) => R.facts.walkoff], far: ["Hit one 420 feet", (R) => R.longest >= 420], k4: ["Strike out four and win", (R) => R.facts.won && R.pitching.played && R.pitching.k >= 4],
      five: ["Win by five", (R) => R.facts.won && R.facts.margin >= 5], one: ["Win by exactly one", (R) => R.facts.won && R.facts.margin === 1], nowalk: ["Win without walking anyone", (R) => R.facts.won && R.pitching.played && R.pitching.bb === 0],
      xb3: ["Three extra-base hits in a game", (R) => R.batting.d + R.batting.t + R.batting.hr >= 3], six: ["Six hits in a game", (R) => R.batting.h >= 6], extra: ["Win in extra innings", (R) => R.facts.won && R.facts.extra] };
    const plan = { prairie: ["xb3", "one", "k4"], harbor: ["five", "shut", "hr2"], mill: ["hr2", "back", "nowalk"], canyon: ["far", "five", "six"], ivy: ["walk", "one", "xb3"], bay: ["shut", "k4", "six"], railyard: ["hr2", "walk", "back"], lakeside: ["nowalk", "extra", "far"] };
    for (const p of PK.PARKS) for (const k of plan[p.id] || ["hr2", "walk", "shut"]) CHALLENGES.push({ id: `${p.id}-${k}`, park: p.id, t: kinds[k][0], ok: kinds[k][1] }); }
  const total = (b, k) => b.full[k] + b.bat[k];
  const FEATS = [
    { id: "first", t: "On the board", how: "win a game", ok: (R) => R.facts.won }, { id: "walkoff", t: "Last word", how: "win on the final swing", ok: (R) => R.facts.walkoff }, { id: "shutout", t: "Nothing across", how: "win a shutout you pitched yourself", ok: (R) => R.facts.shutout && R.pitching.played },
    { id: "comeback3", t: "Never in doubt", how: "come back from three down", ok: (R) => R.facts.won && R.facts.comeback >= 3 }, { id: "extra", t: "Free baseball", how: "win in extra innings", ok: (R) => R.facts.won && R.facts.extra }, { id: "k6", t: "Untouchable", how: "strike out six in a game", ok: (R) => R.pitching.played && R.pitching.k >= 6 },
    { id: "hr3", t: "Three over the wall", how: "hit three homers in a game", ok: (R) => R.batting.hr >= 3 }, { id: "slam", t: "Everybody home", how: "hit a grand slam", ok: (R) => R.plays.some((p) => p.side === "us" && p.kind === "HR" && p.runs >= 4) }, { id: "streak5", t: "Five in a row", how: "win five straight", ok: (R, b) => b.streak >= 5 },
    { id: "clubs10", t: "Well travelled", how: "beat ten different clubs", ok: (R, b) => Object.values(b.opp).filter((o) => o.w).length >= 10 }, { id: "parks8", t: "Every gate", how: "win in all eight parks", ok: (R, b) => Object.values(b.park).filter((p) => p.w).length >= PK.PARKS.length },
    { id: "chal8", t: "House rules", how: "finish eight ballpark challenges", ok: (R, b) => Object.keys(b.chal).length >= 8 }, { id: "win50", t: "Regular", how: "win fifty games", ok: (R, b) => total(b, "w") >= 50 },
  ];
  // two copies of the book from two tabs: the one with more games is the later one; firsts and bests are kept from both
  function mergeBook(a, b) {
    if (!obj(a)) return obj(b) ? openBook(b) : undefined; if (!obj(b)) return openBook(a);
    a = openBook(a); b = openBook(b); const [late, old] = games(b) > games(a) ? [b, a] : [a, b], out = JSON.parse(JSON.stringify(late));
    for (const k of Object.keys(old.best)) out.best[k] = Math.max(num(out.best[k]), num(old.best[k]));
    for (const k of ["done", "chal"]) for (const [id, d] of Object.entries(old[k])) if (!out[k][id] || d < out[k][id]) out[k][id] = d;
    return out;
  }

  /* ================= THE DERBY ================= */
  // what the rules know about a batted ball, and what follows from it. peak and hang are worked out from the distance and the
  // launch angle alone (a plain arc with no air), so they're marked as estimates; speed off the bat, angle and distance are the rules' own
  function flight(g, e, i) {
    const r = e.res, ab = e.ab; if (!r || r.ev == null || r.dist == null) return null;
    const spray = ab.bh === "L" ? -r.spray : r.spray, park = g.sc.park, wall = Math.round(PK.wall(park, spray)), fence = Math.round(PK.clearDist(park, spray, r.la)), tan = Math.tan((Math.max(1, Math.min(72, r.la)) * Math.PI) / 180);
    return { n: i + 1, ev: r.ev, la: r.la, dist: r.dist, spray: Math.round(spray), field: r.spray < -15 ? "pull" : r.spray > 15 ? "oppo" : "center", hr: r.kind === "HR", gold: !!ab.gold, wall, clear: r.dist - fence, peak: Math.round((r.dist * tan) / 4), hang: Math.round(Math.sqrt((2 * r.dist * tan) / 32.17) * 10) / 10, est: ["peak", "hang"], mph: ab.pitch.mph, dt: e.inp.dt, under: e.inp.under == null ? null : e.inp.under };
  }
  const MODES = ["casual", "daily", "career"];
  const FIELD = { pull: "to the pull side", center: "to center", oppo: "the other way" };
  // a finished round, from the pitch log and the final state. mode: casual, daily or career
  function roundReport(g, mode) {
    const gs = g.gs, log = (g.log || []).filter((e) => e && e.res && e.inp && e.inp.action === "swing"), balls = [], runs = []; let run = 0, golds = 0, goldSeen = 0, lastOut = 0, outs = 0;
    log.forEach((e, i) => { const f = flight(g, e, i), hr = e.res.kind === "HR"; if (f) balls.push(f); if (e.ab.gold) { goldSeen++; if (hr) golds++; } if (hr) { run++; if (outs === PIT.derby.OUTS - 1) lastOut++; } else { outs++; if (run) runs.push(run); run = 0; } }); if (run) runs.push(run);
    const hrs = balls.filter((b) => b.hr), hard = balls.reduce((m, b) => Math.max(m, b.ev), 0), n = gs.hr, best = hrs.slice().sort((a, b) => b.dist - a.dist)[0] || null, full = log.length >= gs.hr + gs.outs;
    const fields = { pull: hrs.filter((b) => b.field === "pull").length, center: hrs.filter((b) => b.field === "center").length, oppo: hrs.filter((b) => b.field === "oppo").length };
    const R = { v: 1, key: g.key, mode, park: g.sc.park, score: gs.score, hr: n, outs: gs.outs, swings: gs.hr + gs.outs, takes: gs.n - gs.hr - gs.outs, far: gs.far, avg: n ? Math.round(gs.feet / n) : 0, feet: gs.feet, run: gs.bestRun, golds, goldSeen, lastOut, hard, fields, best, balls, full, first: !!(log[0] && log[0].res.kind === "HR") };
    R.recap = roundRecap(R); return R;
  }
  // a round's swings again from its tape (the same one the leaderboard replays), for a round that was put down and picked up
  function derbyLog(key, tape) {
    const g = PIT.derby.setup(key), log = []; let gs = PIT.derby.newState();
    for (const e of tape || []) { if (gs.over) break; if (typeof e === "number") { gs = Object.assign({}, gs, { n: gs.n + e, pa: gs.pa + e }); continue; } const ab = PIT.derby.nextAB(g, gs), inp = { action: "swing", dt: e[0], under: e[1], side: e[2] }, o = PIT.derby.play(g, gs, ab, inp); log.push({ ab, inp, res: o.res }); gs = o.gs; }
    return { log, gs };
  }
  function roundRecap(R) {
    const P = PK.byId[R.park], out = [], main = Object.entries(R.fields).sort((a, b) => b[1] - a[1])[0];
    const short = !R.hr ? `No homers this time at ${P.name}.` : `${s(R.score, "point")} at ${P.name}: ${s(R.hr, "homer")}, the longest ${R.far} ft.`;
    out.push(short);
    if (R.run >= 3) out.push(`Your best stretch was ${R.run} in a row.`);
    if (R.golds) out.push(`${R.golds} of ${s(R.goldSeen, "gold ball")} left the park, worth ${s(R.golds, "extra point")}.`); else if (R.goldSeen) out.push(`None of the ${s(R.goldSeen, "gold ball")} left the park.`);
    if (R.hr >= 4 && main[1] / R.hr >= 0.6) out.push(`${main[1]} of the ${R.hr} went ${FIELD[main[0]]}.`); else if (R.hr >= 4 && Object.values(R.fields).every(Boolean)) out.push("You used all three fields.");
    if (R.best) { const b = R.best; out.push(`The longest came off the bat at ${Math.round(b.ev)} mph and ${b.la}°${b.clear >= 0 ? `, with ${b.clear} feet to spare` : ""}.`); }
    if (R.lastOut) out.push(`Down to your final out, you hit ${R.lastOut} more.`);
    // the most useful thing to try next, from this round's misses
    const miss = R.balls.filter((b) => !b.hr), flat = miss.filter((b) => b.la < 20).length, high = miss.filter((b) => b.la > 42).length;
    const tip = miss.length >= 3 ? (flat / miss.length >= 0.5 ? "Most of your outs were hit too low. Tap a little further under the ball." : high / miss.length >= 0.5 ? "Most of your outs went straight up. Tap a little closer to the middle of the ball." : miss.filter((b) => b.clear > -25).length >= 2 ? "Two or more died just short. Timing closer to the plate adds the last few feet." : null) : null;
    return { short, full: out, tip };
  }
  const drow = () => ({ rounds: 0, best: 0, far: 0, run: 0, hr: 0, feet: 0, golds: 0, swings: 0, hrBest: 0 });
  function newDerby() { return { v: 1, casual: drow(), daily: drow(), career: drow(), park: {}, done: {}, prs: [], hist: [], keys: [] }; }
  function openDerby(b) {
    const d = newDerby(); if (!obj(b)) return d; const out = Object.assign({}, d, b, { v: 1 });
    for (const m of MODES) { const o = drow(); if (obj(b[m])) for (const k of Object.keys(o)) o[k] = num(b[m][k]); out[m] = o; }
    for (const k of ["park", "done"]) if (!obj(out[k])) out[k] = {}; for (const k of ["prs", "hist", "keys"]) if (!Array.isArray(out[k])) out[k] = [];
    return out;
  }
  const rounds = (b) => MODES.reduce((a, m) => a + b[m].rounds, 0);
  /* was: the records kept before this book existed ({ best, far } from store.derby), so an old best is never announced as beaten by less */
  function enterRound(book, R, date, was) {
    const b = openDerby(JSON.parse(JSON.stringify(book || null))); if (b.keys.includes(R.key + "|" + R.score + "|" + R.feet)) return { book: b, news: [], fresh: false };
    const row = b[R.mode], y = date || new Date().toISOString().slice(0, 10), news = [], first = !rounds(b) && !(was && was.best);
    const top = (k) => Math.max(...MODES.map((m) => b[m][k]), was && num(was[k])), tops = { best: top("best"), far: top("far"), run: top("run") };
    b.keys.push(R.key + "|" + R.score + "|" + R.feet); if (b.keys.length > KEYS) b.keys.shift();
    row.rounds++; row.hr += R.hr; row.feet += R.feet; row.golds += R.golds; row.swings += R.swings;
    row.best = Math.max(row.best, R.score); row.far = Math.max(row.far, R.far); row.run = Math.max(row.run, R.run); row.hrBest = Math.max(row.hrBest, R.hr);
    for (const [k, v, t] of [["best", R.score, `${s(R.score, "point")}, your best round`], ["far", R.far, `${R.far} ft, your longest ever`], ["run", R.run, `${R.run} in a row, your longest streak`]]) if (v > tops[k] && v > 0) { b.prs.push({ k, v, d: y, park: R.park, mode: R.mode }); if (!first) news.push({ k: "record", id: k, v, t }); }
    if (b.prs.length > 40) b.prs.splice(0, b.prs.length - 40);
    const p = b.park[R.park] = Object.assign({ rounds: 0, best: 0, far: 0, hr: 0 }, obj(b.park[R.park]) ? b.park[R.park] : {}); p.rounds++; p.hr += R.hr; p.best = Math.max(p.best, R.score); p.far = Math.max(p.far, R.far);
    b.hist.push({ d: y, m: R.mode[0], p: R.park, s: R.score, h: R.hr, f: R.far, a: R.avg, r: R.run }); if (b.hist.length > 60) b.hist.shift();
    for (const f of DERBY_FEATS) if (!b.done[f.id] && f.ok(R, b)) { b.done[f.id] = y; news.push({ k: "feat", id: f.id, t: `${f.t}: ${f.how}` }); }
    return { book: b, news, fresh: true };
  }
  /* every one of these has been reached by the test swings in tools/dingers-depth-test.cjs, which plays rounds through the real
     rules. The longest ball the rules allow is 497 feet at sea level and 521 at the Canyon, so 500 is only asked for there */
  const DERBY_FEATS = [
    { id: "first", t: "Touch 'em all", how: "hit a Derby homer", ok: (R) => R.hr >= 1 }, { id: "opener", t: "First pitch", how: "homer on the first swing of a round", ok: (R) => R.first }, { id: "s10", t: "Double figures", how: "score 10", ok: (R) => R.score >= 10 }, { id: "s20", t: "Trophy round", how: "score 20", ok: (R) => R.score >= 20 }, { id: "s30", t: "Lights out", how: "score 30", ok: (R) => R.score >= 30 },
    { id: "run5", t: "Locked in", how: "hit 5 in a row", ok: (R) => R.run >= 5 }, { id: "run8", t: "Can't miss", how: "hit 8 in a row", ok: (R) => R.run >= 8 }, { id: "gold3", t: "Gold rush", how: "homer off 3 gold balls in a round", ok: (R) => R.golds >= 3 }, { id: "far450", t: "Moonshot", how: "hit one 450 feet", ok: (R) => R.far >= 450 }, { id: "far480", t: "Orbit", how: "hit one 480 feet", ok: (R) => R.far >= 480 },
    { id: "far500", t: "Thin air", how: "hit one 500 feet (only the Canyon is high enough)", ok: (R) => R.far >= 500 }, { id: "spray", t: "All fields", how: "homer to left, center and right in one round", ok: (R) => Object.values(R.fields).every(Boolean) }, { id: "rally", t: "Last out standing", how: "hit 3 with one out left", ok: (R) => R.lastOut >= 3 }, { id: "avg430", t: "No cheap ones", how: "average 440 feet on 8 or more homers", ok: (R) => R.hr >= 8 && R.avg >= 440 },
    { id: "parks8", t: "Grand tour", how: "homer in all eight parks", ok: (R, b) => Object.values(b.park).filter((p) => p.hr).length >= PK.PARKS.length }, { id: "hr250", t: "Souvenir shop", how: "hit 250 Derby homers", ok: (R, b) => MODES.reduce((a, m) => a + b[m].hr, 0) >= 250 },
  ];
  function mergeDerby(a, b) {
    if (!obj(a)) return obj(b) ? openDerby(b) : undefined; if (!obj(b)) return openDerby(a);
    a = openDerby(a); b = openDerby(b); const [late, old] = rounds(b) > rounds(a) ? [b, a] : [a, b], out = JSON.parse(JSON.stringify(late));
    for (const m of MODES) for (const k of ["best", "far", "run", "hrBest"]) out[m][k] = Math.max(out[m][k], old[m][k]);
    for (const [id, d] of Object.entries(old.done)) if (!out.done[id] || d < out.done[id]) out.done[id] = d;
    return out;
  }

  const api = { report, openBook, newBook, enter, rates, games, mergeBook, CHALLENGES, FEATS, flight, roundReport, derbyLog, openDerby, newDerby, enterRound, DERBY_FEATS, mergeDerby, MODES, f3 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersScorebook = api;
})(typeof self !== "undefined" ? self : globalThis);
