/* Dingers: the booth. Every short line a broadcaster, a scoreboard or a share card might say, for all three modes, chosen
   from what actually happened. Lines are original and one breath long, because they have to fit a phone. The words are
   picked from their own seed, so they never touch the game's dice, and a line isn't used again until the others have had a
   turn (pass the same `used` list each time; it stays short).

   Also here: what goes on a shareable card (words and numbers only, no drawing), and the short, optional explanations. */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const sur = (n) => String(n || "").split(" ").slice(1).join(" ") || String(n || "");
  const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  /* {who} the player, {arm} the pitcher, {us}/{them} club names, {score} yours first, {dist} feet, {n} a count, {inn} the inning in words */
  const LINES = {
    open: ["Three innings, no time to settle in. {them} are in town.", "{them} are here, and {watch} is the one to be careful with.", "First pitch is close. {style}", "Nine outs each way. {us} against {them}.", "Get comfortable, but not too comfortable. This one goes three."],
    openMet: ["{us} and {them} again. You're {met} against this club.", "They remember you. The series stands at {met}.", "Another meeting with {them}. So far: {met}."],
    openLost: ["{them} took the last one, {last}. They came back for more.", "Last time these two met it ended {last}, and not your way."],
    openWon: ["You beat this club {last} last time. They've had time to think about it.", "{last}, your way, in the last meeting. {them} want it back."],
    startArm: ["{arm} gets the start.", "{arm} has the ball for {them}.", "It's {arm} on the hill to begin."],
    closer: ["The bullpen door swings open. {arm} is coming in.", "{arm} for the third. This is the one they trust.", "Fresh arm: {arm}."],
    midTied: ["All even after {inn}.", "Nothing between them through {inn}.", "Tied. Somebody has to blink."],
    midUp: ["{score} after {inn}, and it's yours to protect.", "You lead {score}. Keep the line moving.", "Up {score}. The bullpen is stretching."],
    midDown: ["{score} after {inn}. Plenty of night left.", "Down {score}. One good inning fixes that.", "They have the lead, {score}. You have the bats."],
    lastDown1: ["Last chance, down one.", "One run ties it. Two ends it."], lastDown: ["Last three outs, and {n} to make up.", "You need {n} to tie. Start with one."], lastTied: ["Tied in the last. Any run wins it.", "One swing from going home."],
    extra: ["Extra innings. There's already a runner on second.", "Three wasn't enough. We keep going."],
    hr: ["{who} got all of it. {dist} feet.", "That's gone. {who}, {dist} feet.", "{who} doesn't need to run. {dist} feet.", "Tell it goodbye. {dist} feet off the bat of {who}.", "{who} leaves the yard, {dist} feet from home."],
    hrFar: ["{dist} feet. They'll need a bigger park.", "Nobody ran after that one. {who}, {dist} feet.", "{who} just hit it {dist} feet. The outfielders turned to watch."],
    hrThem: ["{who} goes deep for {them}. {dist} feet.", "That one hurts. {who}, {dist} feet.", "{who} didn't miss it."],
    slam: ["Four on one swing. {who} clears them all.", "Bases loaded, and now they're empty. Grand slam, {who}."],
    xbh: ["{who} finds the gap.", "Extra bases for {who}.", "{who} drives it and keeps running."],
    rbi: ["{who} brings {n} in.", "{who} cashes it in.", "That'll score {n}."],
    lead: ["And {us} go in front, {score}.", "There's the lead. {score}.", "{us} take over, {score}."], leadThem: ["{them} go ahead, {score}.", "That flips it. {score}, {them}."], tie: ["Tied up, {score}.", "All square again, {score}."],
    k: ["{arm} sits {who} down.", "{who} chases, and that's strike three.", "Strikeout. {arm} liked that one."], kLook: ["{arm} freezes {who}.", "{who} watches strike three go by.", "Caught looking. {arm} painted that one."], kBig: ["Runners on, and {arm} gets the strikeout.", "{arm} needed that one, and got it."],
    kUs: ["{arm} wins that one.", "Strike three. Shake it off.", "{who} goes down swinging hard."], kUsLook: ["{arm} wins that one.", "Strike three, called. Shake it off.", "{who} thought it was outside. It wasn't."], dp: ["Two for the price of one.", "Double play. The inning looks different now."], dpUs: ["Double play. That stings.", "Rally on hold: they turn two."],
    walkoff: ["{who} ends it! {us} win, {score}.", "Ballgame. {who} sends everybody home happy.", "That's a walk-off. {who} won't get out of that dogpile soon."],
    win: ["{us} win it, {score}.", "Final: {score}. That goes in the win column.", "{us} take this one, {score}."], loss: ["{them} get this one, {score}.", "Final: {score}. {them} go home happy.", "Not tonight. {score}."],
    d3: ["Three straight.", "Three in a row, and the crowd is leaning in."], d5: ["Five straight. This is getting silly.", "That's five in a row."], d8: ["{n} straight. Nobody is getting hot dogs.", "{n} in a row. Somebody check that bat."],
    dGold: ["Gold ball, gone. That's two.", "Two points for the gold one."], dLast: ["One out left. Make it loud.", "Down to the last out."], dFar: ["{dist} feet. Longest of the round.", "New longest tonight: {dist} feet."], dPr: ["{dist} feet. You've never hit one farther.", "Farthest ball you've ever hit: {dist}."],
    dBest: ["New best: {n}.", "That's a personal best, {n}."],
    cHr: ["{who} turns on it. {dist} feet.", "{who} knew it off the bat. {dist} feet.", "Number {n} on the year for {who}."], cFirst: ["Save that ball. {what} for {who}.", "{who} will remember this one: {what}."], cBig: ["{what} for {who}. The whole park stood up.", "They're holding up signs: {what}."],
    cRival: ["{who} and {arm}, one more time.", "These two know each other well by now.", "{arm} against {who}. {h2h}."], cClutch: ["Late, close, and it's {who}.", "The game found {who}."],
    cUp: ["{who} is going to {what}.", "Pack the bags: {who} moves up to {what}."], cAward: ["{who}: {what}.", "It's official. {who} is {what}."], cEnd: ["One more wave from {who}.", "That's a career. {who}, everybody."],
  };
  // club names read "the Mariners" in a sentence, and "The Mariners" at the front of one. A college keeps its bare name
  const the = (n) => (/^the /i.test(n) || !/(s|x|Surge|Crunch|Isotopes)$/.test(n) ? n : `the ${n}`);
  const fill = (t, d) => t.replace(/\{(\w+)\}/g, (m, k) => (d[k] == null || d[k] === "" ? m : k === "us" || k === "them" ? the(String(d[k])) : d[k])).replace(/(^|[.!?] )the /g, "$1The ");
  // a line that has everything it needs and hasn't been said lately. used: an array the caller keeps
  function line(topic, d, seed, used) {
    const all = (LINES[topic] || []).map((t, i) => [`${topic}${i}`, fill(t, d || {})]).filter(([, t]) => !/\{\w+\}/.test(t)); if (!all.length) return "";
    used = used || []; const fresh = all.filter(([id]) => !used.includes(id)), from = fresh.length ? fresh : all.filter(([id]) => id !== used[used.length - 1]).concat(all.length === 1 ? all : []);
    const [id, t] = from[Math.floor(S.rng(`dingers-booth|${topic}|${seed}`)() * from.length)]; used.push(id); if (used.length > 40) used.shift(); return t;
  }

  /* ---------- Three Innings ---------- */
  const INN = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  const sc = (a, b) => `${a}-${b}`;
  function pregame(T, me, opp, key, used) {
    const d = { us: me.name, them: opp.name, watch: T.watch.name, style: T.style };
    if (T.met && T.met.w + T.met.l) { d.met = sc(T.met.w, T.met.l); if (T.met.last) d.last = T.met.last.won ? sc(T.met.last.us, T.met.last.them) : sc(T.met.last.them, T.met.last.us); return line(T.met.last ? (T.met.last.won ? "openWon" : "openLost") : "openMet", d, key, used); }
    return line("open", d, key, used);
  }
  function between(gs, last, me, opp, used, key) {
    const d = { us: me.name, them: opp.name, score: sc(gs.us, gs.them), inn: INN[gs.inn] || "that", n: gs.them - gs.us }, seed = `${key}|${gs.inn}|${gs.us}${gs.them}`;
    if (gs.inn > last) return line("extra", d, seed, used);
    if (gs.inn === last) return gs.them - gs.us > 1 ? line("lastDown", d, seed, used) : gs.them > gs.us ? line("lastDown1", d, seed, used) : gs.us === gs.them ? line("lastTied", d, seed, used) : "";
    return line(gs.us === gs.them ? "midTied" : gs.us > gs.them ? "midUp" : "midDown", d, seed, used);
  }
  // one pitch: a line only when it's worth one. ctx: { mine, who, arm, us, them, before: [us, them], after: [us, them], key }
  function call(ab, res, c, used) {
    const d = { who: sur(c.who), arm: sur(c.arm), us: c.us, them: c.them, dist: res.dist, score: sc(c.after[0], c.after[1]), n: res.runs }, seed = `${c.key}|${ab.inning}|${ab.bi}|${ab.pa}`;
    const was = c.before[0] - c.before[1], now = c.after[0] - c.after[1], hit = ["1B", "2B", "3B", "HR"].includes(res.kind);
    if (res.walkoff) return line("walkoff", d, seed, used);
    if (res.kind === "HR" && res.runs >= 4) return line("slam", d, seed, used);
    if (c.mine && was <= 0 && now > 0) return line("lead", d, seed, used); if (!c.mine && was >= 0 && now < 0) return line("leadThem", d, seed, used); if (was && !now) return line("tie", d, seed, used);
    if (res.kind === "HR") return line(!c.mine ? "hrThem" : res.dist >= 440 ? "hrFar" : "hr", d, seed, used);
    if (hit && res.runs) return line("rbi", d, seed, used);
    if (res.kind === "2B" || res.kind === "3B") return line("xbh", d, seed, used);
    if (res.kind === "DP") return line(c.mine ? "dpUs" : "dp", d, seed, used);
    if (res.kind === "K" || res.kind === "KL") { const look = res.kind === "KL"; return line(c.mine ? (look ? "kUsLook" : "kUs") : (ab.runners || []).some(Boolean) ? "kBig" : look ? "kLook" : "k", d, seed, used); }
    return "";
  }
  /* ---------- the Derby ---------- */
  function derby(ab, res, before, gs, ever, key, used) {
    const d = { dist: res.dist, n: gs.run }, seed = `${key}|${gs.n}`;
    if (res.kind !== "HR") return gs.outs === 9 && before.outs === 8 ? line("dLast", d, seed, used) : "";
    if (ever && res.dist > ever) return line("dPr", d, seed, used);
    if (gs.run >= 8) return line("d8", d, seed, used); if (gs.run === 5) return line("d5", d, seed, used);
    if (ab.gold) return line("dGold", d, seed, used); if (gs.run === 3) return line("d3", d, seed, used);
    return gs.hr >= 4 && res.dist > before.far ? line("dFar", d, seed, used) : "";
  }

  /* ---------- share cards: the words and numbers, for whoever draws them ----------
     { kind, title, name, club, date, big, lines: [], stats: [[label, value]], caption } */
  const LINK = "nathanskown.dev/wip/dingers/";
  const KINDS = ["player", "season", "draft", "promotion", "debut", "milestone", "award", "championship", "retirement", "hof", "innings", "derby"];
  function card(kind, d) {
    if (!KINDS.includes(kind)) throw new Error("Unknown card: " + kind);
    const c = { v: 1, kind, title: d.title || "", name: d.name || "", club: d.club || null, date: d.date || "", big: d.big || "", lines: (d.lines || []).filter(Boolean).slice(0, 4), stats: (d.stats || []).filter((x) => x && x[1] != null && x[1] !== "").slice(0, 6), link: LINK };
    c.caption = d.caption || [c.title && c.name ? `${c.name}: ${c.title}.` : c.title || c.name, c.lines[0], `Dingers, ${LINK}`].filter(Boolean).join(" ");
    return c;
  }
  function inningsCard(R, me, opp) {
    const F = R.facts;
    return card("innings", { title: F.walkoff ? "Walk-off win" : F.shutout ? "Shutout" : F.won ? "Win" : "Final", name: me.name, club: me.id, big: `${F.us}-${F.them}`, lines: [R.recap.short, R.potg && `Player of the Game: ${R.potg.name}, ${R.potg.line}`],
      stats: [["Hits", R.batting.h], ["Homers", R.batting.hr], R.pitching.played ? ["Strikeouts", R.pitching.k] : null, ["Longest", R.longest ? `${R.longest} ft` : null]], caption: `${R.recap.short} ${R.potg && R.potg.side === "us" ? `${R.potg.name}: ${R.potg.line}. ` : ""}Dingers Three Innings, ${LINK}` });
  }
  function derbyCard(R, park) {
    return card("derby", { title: R.mode === "daily" ? "Daily Derby" : "Home Run Derby", name: park, big: String(R.score), lines: [R.recap.short].concat(R.recap.full.slice(1, 3)), stats: [["Homers", R.hr], ["Longest", R.far ? `${R.far} ft` : null], ["Average", R.avg ? `${R.avg} ft` : null], ["In a row", R.run], ["Gold balls", R.golds]] });
  }

  /* ---------- short explanations: shown once where they help, always there to look up ---------- */
  const TIPS = {
    timing: ["Timing", "The ring lights up as the ball reaches the plate. Early swings pull it, late swings push it the other way."],
    reading: ["Reading pitches", "The trail's color is the pitch: white is a fastball, red a slider, blue a changeup. If the edge of the zone glows, let it go."],
    selection: ["Choosing a swing", "Tap a little under the ball to lift it, on it for a line drive. With a runner on third, the ground ball is enough."],
    pitching: ["Pitching", "Pick a pitch and a spot, then tap as he lets go. Repeating the same pitch in the same place gets it hit."],
    derby: ["Derby scoring", "Ten outs. Every homer is a point and a gold ball is two. Any other swing is an out; letting one go is free."],
    progress: ["Moving up", "Promotion looks at how you're hitting, your manager's trust, your scouting reputation and your objectives. The bar on Home shows all four."],
    trust: ["Manager trust", "Earned by hitting, effort and keeping your word. High trust means a longer leash in a slump and a faster call-up. It drifts back to even, so one bad choice never sticks."],
    chemistry: ["Clubhouse chemistry", "How the room feels about you. It opens captaincy, softens slumps in simulated games, and changes who speaks up for you."],
    skills: ["Skill points", "You earn one every so often just by playing. They change simulated games and how the baseball world sees you, never your own swing."],
    specialty: ["Specialties", "Pick one thing to be known for. It helps in one place and costs you in another, and you can change it each winter."],
    contracts: ["Contracts", "Three years near the minimum, three of arbitration, then free agency. A longer deal is safer. A shorter one lets you try again sooner."],
    agency: ["Free agency", "The most money, the best team and the biggest role are rarely the same offer. Your agent has a favorite. You don't have to agree."],
    sponsors: ["Sponsors", "One brand per kind of product. Each deal has something you owe it. Keep your word and they come back with more; drop one and it won't call for years."],
    objectives: ["Objectives", "Optional. Finishing one pays off in trust, fans or cash. Missing one costs little or nothing, and there's no clock but the season."],
    awards: ["Awards", "Decided on the whole season against the league's regulars. Being on a winning team helps for MVP."],
    rivalry: ["Rivalries", "Built from what happens between you. They change the noise around a game, never how hard the pitches are."],
    clubs: ["Who you're facing", "Every club keeps the same roster, so the hitter who hurt you last time will be back."],
    challenges: ["Ballpark challenges", "Three optional tests in each park. They're for the mark on the map and a bit of gear, nothing else."],
  };
  /* show(id, seen, played): the tip if this player should see it now, else null. seen: the ids already shown. played: how many
     games they've finished in that mode; anyone past the first few is never interrupted */
  const NEW_AFTER = 4;
  const show = (id, seen, played) => (TIPS[id] && !(seen || []).includes(id) && (played || 0) < NEW_AFTER ? { id, title: TIPS[id][0], text: TIPS[id][1] } : null);

  const api = { LINES, line, pregame, between, call, derby, card, inningsCard, derbyCard, KINDS, TIPS, show, NEW_AFTER, pl };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersBooth = api;
})(typeof self !== "undefined" ? self : globalThis);
