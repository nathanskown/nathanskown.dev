/* Dingers: Career mode's baseball world. The league your team plays in (standings, the schedule's results, the
   playoff bracket) and the made-up hitters you're measured against for the batting titles and the awards.
   Pure rules, no screens. Cheap on purpose: other games are decided by a coin weighted by each team's strength,
   never pitch by pitch. Your own team's results come from the games you actually play (and the ones the sim plays
   for you). Everyone here is made up except the clubs and their real affiliates' names. Nothing here touches the
   daily challenge: its randomness comes from its own seeds ("dingers-world|..."). */
(function (root) {
  "use strict";
  const LGE = root.DingersCareerLeague || (typeof require !== "undefined" ? require("./career-league.js") : null);
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rng = (k) => S.rng("dingers-world|" + k);

  /* ---------- the big leagues: two leagues, three divisions each (2026 alignment) ---------- */
  const DIVS = {
    AL: { East: ["BAL", "BOS", "NYY", "TB", "TOR"], Central: ["CWS", "CLE", "DET", "KC", "MIN"], West: ["ATH", "HOU", "LAA", "SEA", "TEX"] },
    NL: { East: ["ATL", "MIA", "NYM", "PHI", "WSH"], Central: ["CHC", "CIN", "MIL", "PIT", "STL"], West: ["ARI", "COL", "LAD", "SD", "SF"] },
  };
  const LG = {}, DIV = {};
  for (const [lg, ds] of Object.entries(DIVS)) for (const [d, ids] of Object.entries(ds)) for (const id of ids) { LG[id] = lg; DIV[id] = d; }
  // the complex leagues (rookie ball): which one each club's rookie team plays in
  const ACL = ["ARI", "ATH", "CHC", "CWS", "CIN", "CLE", "COL", "KC", "LAA", "LAD", "MIL", "SD", "SF", "SEA", "TEX"];
  const complexOf = (club) => (ACL.includes(club) ? "ACL" : "FCL");

  /* ---------- season length: featured games you play, and the games simulated between them ---------- */
  const PLAN = { COL: { feat: 3, gap: 0 }, R: { feat: 20, gap: 2 }, A: { feat: 20, gap: 6 }, "A+": { feat: 20, gap: 6 }, AA: { feat: 20, gap: 6 }, AAA: { feat: 20, gap: 6 }, MLB: { feat: 54, gap: 2, total: 162 } };
  const teamGames = (lv) => PLAN[lv].total || PLAN[lv].feat + (PLAN[lv].feat - 1) * PLAN[lv].gap;

  /* ---------- a league for one season at one level ---------- */
  // teams: [{ id, club, name, str }] where str is the chance of beating an average team. names(club) gives a team's name
  function make(o) {
    const r = rng(`${o.seed}|lg|${o.year}|${o.level}|${o.club}`);
    let clubs;
    if (o.level === "MLB") clubs = Object.keys(LG);
    else { const rest = Object.keys(LG).filter((c) => c !== o.club && (o.level !== "R" || complexOf(c) === complexOf(o.club))); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; } clubs = [o.club].concat(rest.slice(0, 7)); }
    const teams = clubs.map((c) => { const n = o.names(c, o.level); const x = (r() + r() + r() - 1.5) * 0.09; return { id: n.id, club: c, name: n.full, short: n.name, str: Math.round(clamp(0.5 + x, 0.38, 0.62) * 1000) / 1000, w: 0, l: 0, lg: LG[c], div: DIV[c] }; });
    const us = teams.find((t) => t.club === o.club);
    if (o.usStr != null) us.str = o.usStr;
    return { level: o.level, year: o.year, seed: o.seed, teams, us: us.id, day: 0, total: teamGames(o.level), log: [] };
  }
  const byId = (L, id) => L.teams.find((t) => t.id === id);
  const p5 = (a, b) => (a * (1 - b)) / (a * (1 - b) + b * (1 - a)); // log5: how often a beats b

  // play one day: everybody plays once. ours: { won, opp } for your team's game (opp optional). Returns your opponent
  function day(L, ours) {
    const r = rng(`${L.seed}|day|${L.year}|${L.level}|${L.day}`), T = L.teams.slice();
    for (let i = T.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [T[i], T[j]] = [T[j], T[i]]; }
    const me = byId(L, L.us);
    let opp = ours && ours.opp ? byId(L, ours.opp) : null;
    if (!opp || opp === me) opp = T.find((t) => t !== me && (L.level !== "MLB" || t.lg === me.lg)) || T.find((t) => t !== me);
    const rest = T.filter((t) => t !== me && t !== opp);
    const games = [[me, opp]];
    for (let i = 0; i + 1 < rest.length; i += 2) games.push([rest[i], rest[i + 1]]);
    for (const [a, b] of games) {
      const aw = a === me && ours ? !!ours.won : r() < p5(a.str, b.str);
      (aw ? a : b).w++; (aw ? b : a).l++;
    }
    // an odd team out (an odd-sized league) gets a game against the field
    if (rest.length % 2) { const t = rest[rest.length - 1]; if (r() < t.str) t.w++; else t.l++; }
    L.day++;
    return opp.id;
  }
  // run the league forward n days without you (before a call-up, or after you've been traded away)
  function catchUp(L, n) { for (let i = 0; i < n; i++) { const me = byId(L, L.us); day(L, { won: rng(`${L.seed}|cu|${L.level}|${L.day}`)() < me.str }); } }

  const pct = (t) => (t.w + t.l ? t.w / (t.w + t.l) : 0.5);
  const gb = (lead, t) => ((lead.w - t.w) + (t.l - lead.l)) / 2;
  // standings: big leagues by division, the minors as one table
  function standings(L) {
    const sort = (a) => a.slice().sort((x, y) => pct(y) - pct(x) || y.w - x.w || x.id.localeCompare(y.id));
    if (L.level !== "MLB") { const t = sort(L.teams); return [{ name: "League", rows: t.map((x) => Object.assign({ gb: gb(t[0], x) }, x)) }]; }
    const out = [];
    for (const lg of ["AL", "NL"]) for (const d of ["East", "Central", "West"]) { const t = sort(L.teams.filter((x) => x.lg === lg && x.div === d)); out.push({ name: `${lg} ${d}`, lg, rows: t.map((x) => Object.assign({ gb: gb(t[0], x) }, x)) }); }
    return out;
  }
  // the six playoff teams in a league: three division winners (seeded by record), then three wild cards
  function seeds(L, lg) {
    const sort = (a) => a.slice().sort((x, y) => pct(y) - pct(x) || y.w - x.w || x.id.localeCompare(y.id));
    const winners = sort(["East", "Central", "West"].map((d) => sort(L.teams.filter((x) => x.lg === lg && x.div === d))[0]));
    const wild = sort(L.teams.filter((x) => x.lg === lg && !winners.includes(x))).slice(0, 3);
    return winners.concat(wild).map((t) => t.id);
  }
  // where your team stands right now in the playoff race (big leagues)
  function race(L) {
    const me = byId(L, L.us); if (L.level !== "MLB") { const t = standings(L)[0].rows, i = t.findIndex((x) => x.id === me.id); return { place: i + 1, of: t.length, gb: t[i].gb }; }
    const sd = seeds(L, me.lg), i = sd.indexOf(me.id), div = standings(L).find((d) => d.lg === me.lg && d.rows.some((x) => x.id === me.id));
    const sixth = byId(L, sd[5]);
    return { seed: i >= 0 ? i + 1 : null, in: i >= 0, divPlace: div.rows.findIndex((x) => x.id === me.id) + 1, divGb: div.rows.find((x) => x.id === me.id).gb, wcGb: i >= 0 ? 0 : gb(sixth, me), div: div.name };
  }

  /* ---------- the postseason: wild card (best of 3), division series (5), league series (7), World Series (7) ---------- */
  const ROUNDS = [{ id: "wc", name: "Wild Card Series", best: 3 }, { id: "ds", name: "Division Series", best: 5 }, { id: "cs", name: "League Championship Series", best: 7 }, { id: "ws", name: "World Series", best: 7 }];
  function bracket(L) {
    const P = { year: L.year, round: 0, series: [], seeds: { AL: seeds(L, "AL"), NL: seeds(L, "NL") }, champ: null, done: false, out: null };
    for (const lg of ["AL", "NL"]) { const s = P.seeds[lg]; P.series.push(ser(0, lg, s[2], s[5]), ser(0, lg, s[3], s[4])); }
    return P;
  }
  function ser(round, lg, a, b) { return { round, lg, a, b, wa: 0, wb: 0, best: ROUNDS[round].best, games: [] }; }
  const need = (s) => Math.ceil(s.best / 2);
  const winner = (s) => (s.wa >= need(s) ? s.a : s.wb >= need(s) ? s.b : null);
  // who's at home for the next game: a is always the club with home field. Best of three is all in one park, then 2-2-1 and 2-3-2
  const hostsA = (s) => s.best === 3 || (s.best === 5 ? [0, 1, 4] : [0, 1, 5, 6]).includes(s.wa + s.wb);
  // your team's series this round, if it's still alive
  const mine = (P, us) => P.series.find((s) => s.round === P.round && (s.a === us || s.b === us) && !winner(s)) || null;
  const alive = (P, us) => P.series.some((s) => s.round === P.round && (s.a === us || s.b === us) && (!winner(s) || winner(s) === us));
  // play every other series this round to the end
  function simRound(P, L) {
    const r = rng(`${L.seed}|po|${P.year}|${P.round}`);
    for (const s of P.series.filter((x) => x.round === P.round)) while (!winner(s)) { const A = byId(L, s.a), B = byId(L, s.b); const aw = r() < p5(A.str, B.str) + 0.02; aw ? s.wa++ : s.wb++; s.games.push(aw ? s.a : s.b); }
  }
  // one game of your series: you won or lost it
  function record(P, us, won) { const s = mine(P, us); if (!s) return null; const usA = s.a === us; (won === usA ? (s.wa++, s.games.push(s.a)) : (s.wb++, s.games.push(s.b))); return s; }
  // the round's over: set up the next one (the top two seeds were waiting in the division series)
  function advance(P, L) {
    const R = P.round, done = P.series.filter((s) => s.round === R);
    if (done.some((s) => !winner(s))) return false;
    if (R === 3) { P.champ = winner(done[0]); P.done = true; return true; }
    P.round++;
    if (R === 0) for (const lg of ["AL", "NL"]) { const s = P.seeds[lg], w = (x, y) => winner(done.find((q) => q.lg === lg && (q.a === x || q.b === x || q.a === y || q.b === y))); P.series.push(ser(1, lg, s[0], w(s[3], s[4])), ser(1, lg, s[1], w(s[2], s[5]))); }
    if (R === 1) for (const lg of ["AL", "NL"]) { const sd = P.seeds[lg], ws = done.filter((q) => q.lg === lg).map(winner).sort((x, y) => sd.indexOf(x) - sd.indexOf(y)); P.series.push(ser(2, lg, ws[0], ws[1])); }
    if (R === 2) { const al = winner(done.find((q) => q.lg === "AL")), nl = winner(done.find((q) => q.lg === "NL")); const A = byId(L, al), N = byId(L, nl); P.series.push(pct(N) > pct(A) ? ser(3, "WS", nl, al) : ser(3, "WS", al, nl)); }
    return true;
  }
  const roundName = (P, s) => (s.round === 3 ? "World Series" : `${s.lg} ${s.round === 2 ? "Championship Series" : ROUNDS[s.round].name}`);

  /* ---------- the made-up hitters you're measured against ---------- */
  const FN = ["Augie", "Brock", "Cruz", "Deshawn", "Emilio", "Finn", "Gage", "Hector", "Ike", "Jonah", "Kenji", "Lane", "Milo", "Nash", "Orlando", "Pierce", "Quinn", "Roman", "Sly", "Tate", "Ulises", "Vic", "Wade", "Xavier", "Yuri", "Zeke"];
  const LN = ["Abernathy", "Bustamante", "Cobb-Ellis", "Dunleavy", "Etxeberria", "Fairweather", "Galloway", "Huxley", "Iwamoto", "Jessup", "Kozlowski", "Ledbetter", "Mabry", "Nakashima", "Ostrander", "Pemberton", "Quaid", "Rourke", "Sauceda", "Thornbury", "Underhill", "Valdivia", "Whitlock", "Yarbrough", "Zamora"];
  // a league's other good hitters, each with a season's shape fixed for the year, scaled to games played. Like a
  // real league's top ten: three stars (a batting title takes about .320 to .350, a home run title 40-plus a full season, and the best OPS is about 1.000 to 1.080)
  // and fourteen very good regulars
  function others(seed, year, level, lg) {
    const r = rng(`${seed}|bats|${year}|${level}|${lg}`), out = [];
    for (let i = 0; i < 17; i++) {
      const star = i < 3;
      const avg = i === 0 ? 0.318 + r() * 0.03 : star ? 0.295 + r() * 0.035 : 0.25 + r() * 0.055, hrp = star ? 0.042 + r() * 0.03 : 0.018 + r() * 0.034, iso = 0.10 + hrp * 3.0 + r() * 0.04, obp = avg + 0.055 + r() * (star ? 0.05 : 0.04), rbi = 0.07 + hrp * 1.6 + r() * 0.03; // a full season: about 80 for a regular, 125 to 155 for the league leader
      out.push({ id: `${lg}${i}`, name: `${FN[(i * 5 + year) % FN.length]} ${LN[(i * 7 + year * 3 + lg.length) % LN.length]}`, avg, hrp, slg: avg + iso, obp, rbi, team: null });
    }
    // the majors' hitters are the same people from year to year (career-league.js). The seasons above are as they always were
    if (level === "MLB" && LGE && (lg === "AL" || lg === "NL")) { const who = LGE.cast(seed, year, lg); out.forEach((x, i) => { const p = who[i]; Object.assign(x, { name: p.name, pid: p.id, club: p.club, pos: p.pos, age: p.age }); }); }
    return out;
  }
  if (LGE) LGE.bind(others, LG);
  // totals after g games (4.2 plate appearances a game)
  function line(x, g) { const pa = Math.round(g * 4.2), ab = Math.round(pa * 0.89); return { name: x.name, id: x.id, pid: x.pid, club: x.club, g, pa, ab, h: Math.round(ab * x.avg), hr: Math.round(pa * x.hrp), rbi: Math.round(pa * x.rbi), avg: x.avg, ops: x.obp + x.slg, obp: x.obp, slg: x.slg }; }
  // league leaders, with you in the mix. me: { name, g, pa, ab, h, hr, rbi, obp, slg }
  function leaders(seed, L, lg, me) {
    const g = Math.max(1, L.day), rows = others(seed, L.year, L.level, lg || "X").map((x) => line(x, g));
    if (me) rows.push(Object.assign({ id: "me", me: true }, me));
    const min = Math.round(g * 3.1); // enough at-bats to qualify for the batting title
    const by = (k, q) => rows.filter((x) => !q || x.pa >= min).slice().sort((a, b) => b[k] - a[k] || (a.me ? -1 : 1));
    return { avg: by("avg", true), hr: by("hr"), rbi: by("rbi"), ops: by("ops", true), min };
  }

  const api = { others, DIVS, LG, DIV, PLAN, ROUNDS, teamGames, complexOf, make, day, catchUp, byId, standings, seeds, race, bracket, hostsA, mine, alive, simRound, record, advance, winner, roundName, leaders, pct };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersCareerWorld = api;
})(typeof self !== "undefined" ? self : this);
