/* Dingers: the people Career mode doesn't forget. Two kinds:
   - pitchers. A club's arms keep their names, change clubs, climb the ladder when you do, and retire. Every at-bat against
     one is remembered, and enough history between you becomes a rivalry. A rivalry changes what's said, written and
     shouted. It never changes a pitch: the game picks the arm first, and only then does this file say whose it is.
   - the people you worked with. Old managers, coaches and roommates turn up again at a new stop, or in the other dugout. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js"), ST = need("DingersCareerStory", "./career-story.js");
  const rng = (k) => S.rng(k), pick = (r, a) => a[Math.floor(r() * a.length)], cl = (v, a, b) => Math.max(a, Math.min(b, v));
  let K = null; const bind = (k) => { K = k; };
  const HIT = ["1B", "2B", "3B", "HR"], MAX = 36, STEP = { R: 0, A: 1, "A+": 2, AA: 3, AAA: 4, MLB: 5 };
  const base = (kind) => String(kind).replace("reliever", "starter"), sur = (n) => n.split(" ").slice(-1)[0], s = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const foes = (c) => c.foes || (c.foes = []);
  const line = (f) => `${f.h} for ${f.ab}${f.hr ? `, ${s(f.hr, "homer")}` : ""}${f.k >= 3 ? `, ${s(f.k, "strikeout")}` : ""}`;

  /* ---------- whose arm it is ---------- */
  // the same answer every time it's asked before the game starts (the preview and the game must agree), and no save is touched
  function whose(c, a, i, club, key) {
    if (a.ace || c.level === "COL") return null;
    const kind = base(a.kind), r = rng(`${c.seed}|whose|${key}|${i}`), lv = c.level;
    const known = foes(c).filter((f) => f.kind === kind && f.ph === a.ph && f.end >= c.year && f.st !== "gone" && !(f.lv === lv && f.club === club && f.away === c.year));
    const here = known.find((f) => f.lv === lv && f.club === club); if (here && here.y >= c.year - 1) return { name: here.name, id: here.id };
    // somebody you've met before has moved: up a level behind you, or to this club. Once a year each, likelier if there's history
    const moved = known.filter((f) => f.y < c.year || STEP[f.lv] < STEP[lv]).filter((f) => STEP[f.lv] <= STEP[lv] && c.year - f.y <= 4).sort((x, y) => (y.st === "on") - (x.st === "on") || y.heat - x.heat || y.pa - x.pa)[0];
    if (moved && r() < (moved.st === "on" ? 0.8 : 0.45)) return { name: moved.name, id: moved.id, from: moved.lv !== lv ? { lv: moved.lv } : { club: moved.club } };
    const era = Math.floor((c.year + (club.charCodeAt(0) + i) % 4) / (lv === "MLB" ? 4 : 2)), used = new Set(foes(c).map((f) => f.name)); if (c.rival) used.add(c.rival.name); if (c.people && c.people.ace) used.add(c.people.ace.name);
    const n = rng(`${c.seed}|arm|${club}|${lv}|${kind}|${a.ph}|${era}`); let name = ST.person(n); for (let k = 0; k < 8 && used.has(name); k++) name = ST.person(n);
    return { name, id: null };
  }
  function nameArms(c, g) { const club = g.opp.club || g.opp.parent; if (!club) return; g.arms.forEach((a, i) => { const w = whose(c, a, i, club, g.key); if (!w) return; a.name = w.name; if (w.id) a.foe = w.id; if (w.from) a.from = w.from; }); if (g.arms[0].name === g.arms[1].name) g.arms[1].name = ST.person(rng(`${c.seed}|arm2|${g.key}`)); }
  const find = (c, a) => foes(c).find((f) => (a.foe && f.id === a.foe) || f.name === a.name) || null;

  /* ---------- after a game: the history, and what it turns into ---------- */
  function meet(c, a, club) {
    let f = find(c, a);
    if (!f) {
      const L = foes(c); c.foeN = (c.foeN || 0) + 1; const r = rng(`${c.seed}|foe|${c.foeN}|${a.name}`);
      f = { id: "f" + c.foeN, name: a.name, kind: base(a.kind), ph: a.ph, club, lv: c.level, first: c.year, y: c.year, n: c.n, end: c.year + 3 + Math.floor(r() * 9), pa: 0, ab: 0, h: 0, hr: 0, k: 0, bb: 0, g: 0, heat: 0, st: "", log: [] }; L.push(f);
      if (L.length > MAX) { const old = L.filter((x) => x !== f && x.st !== "on").sort((x, y) => x.pa + x.heat * 5 + (x.y - c.year) * 3 + (x.st === "done" ? 12 : 0) - (y.pa + y.heat * 5 + (y.y - c.year) * 3 + (y.st === "done" ? 12 : 0)))[0]; L.splice(L.indexOf(old), 1); }
    }
    if (f.club !== club || f.lv !== c.level) { f.was = f.lv !== c.level ? f.lv : f.club; f.club = club; f.lv = c.level; }
    return f;
  }
  const note = (c, f, t) => { f.log.unshift([c.year, t]); if (f.log.length > 6) f.log.length = 6; };
  const active = (c) => foes(c).filter((f) => f.st === "on");
  // g: the finished game, rc: its recap. Returns what happened between you, for the paper and the announcements
  function afterGame(c, g, rc, H) {
    const club = g.opp.club || g.opp.parent, out = []; if (!club || c.level === "COL") return out;
    g.arms.forEach((a, i) => {
      if (a.ace) return; const pas = g.pas.filter((p, j) => (p.arm != null ? p.arm : g.inns[j] >= 7 ? 1 : 0) === i); if (!pas.length) return;
      const f = meet(c, a, club), k = pas.filter((p) => p.kind === "K" || p.kind === "KL").length, h = pas.filter((p) => HIT.includes(p.kind)).length, hr = pas.filter((p) => p.kind === "HR").length, bb = pas.filter((p) => p.kind === "BB").length, was = { hr: f.hr, k: f.k };
      f.pa += pas.length; f.ab += pas.reduce((n, p) => n + (p.line ? p.line.ab : +(p.kind !== "BB")), 0); f.h += h; f.hr += hr; f.k += k; f.bb += bb; f.g++; f.y = c.year; f.n = c.n;
      let why = "", d = 0; const add = (n, t) => { d += n; if (!why) why = t; };
      if (pas.some((p) => p.walkoff)) add(3, `You ended a game against him with one swing in ${c.year}.`);
      if (rc.post && !rc.won && rc.series && rc.series.over) add(4, `He was on the mound the night your ${c.year} season ended.`);
      if (rc.post && rc.won && rc.series && rc.series.over) add(3, `You were on the winning side of the ${c.year} series he lost.`);
      if (hr >= 2) add(3, "You took him deep twice in one night."); else if (hr && f.hr >= 3 && was.hr < 3) add(2, `You've hit ${f.hr} homers off him. He's counting too.`);
      if (k >= 3) add(3, `He struck you out ${k} times in one night.`); else if (k && f.k >= 6 && was.k < 6) add(2, `He's struck you out ${f.k} times.`);
      if (hr && ["Bat flip", "Slow trot", "Dugout dance"].includes(c.p.celebrate)) add(1, `He didn't care for the ${c.p.celebrate.toLowerCase()}.`);
      if (hr && f.was && STEP[f.was] != null) add(1, "You've been at this since the minors.");
      f.heat = cl(f.heat + d, 0, 12); if (d) { f.why = why; note(c, f, why); }
      if (f.st === "" && f.heat >= 4 && f.pa >= 4 && active(c).length < 2) { f.st = "on"; f.since = c.year; f.met = 0; out.push({ k: "start", f, why }); H.news(`${H.nm} and ${f.name} don't like each other, and it's official now. ${why}`, "rival", "lou"); }
      else if (f.st === "on") {
        f.met++; if (hr) { f.won = (f.won || 0) + 1; out.push({ k: "won", f }); H.news(`Round ${f.g} to ${H.nm}: a homer off ${f.name}. Lifetime: ${line(f)}.`, "rival", "lou"); }
        else if (k >= 2) { f.lost = (f.lost || 0) + 1; out.push({ k: "lost", f }); H.news(`${f.name} got ${H.nm} twice tonight and held on to the ball a second longer than he had to. Lifetime: ${line(f)}.`, "rival", "marv"); }
      }
    });
    const LF = need("DingersCareerLife", "./career-life.js"), hi = LF && greet(c, g, rc); if (hi) LF.post(c, Object.assign({ likes: Math.round(60 + c.fans * 6) }, hi));
    return out;
  }
  // a rivalry ends in one of three ways: you settle it with him, he retires, or it cools because you stopped meeting
  function settle(c, H) {
    if (c.pending.length || c.level === "COL") return false;
    const f = active(c).find((x) => x.met >= 4 && x.pa >= 12 && x.n === c.n); if (!f) return false;
    const up = f.h / Math.max(1, f.ab) >= 0.29 || f.hr >= 4;
    c.pending.push({ id: "settle", deep: "settle", foe: f.id, title: up ? `${f.name}, outside the clubhouse` : `A note from ${f.name}`,
      text: up ? `${f.name} is leaning on the wall by the bus. You're ${line(f)} against him. "I've thrown you everything I own," he says. "What are you sitting on?"` : `A clubhouse kid hands you a ball. On it, in ${f.name}'s handwriting: ${f.k ? s(f.k, "small K") : "a small zero"}, in rows, and a question mark.`,
      choices: up ? [["tell", "Tell him the truth", "He'll use it. So will you, on somebody else"], ["shake", "Shake his hand and tell him nothing", "End it like professionals"], ["more", "Tell him to keep throwing", "It isn't over. The crowd would hate it if it were"]] : [["sign", "Sign it and send it back", "A joke, in public"], ["film", "Put it on your locker and go watch film", "Let it bother you, usefully"], ["more", "Keep the ball", "It isn't over"]] });
    return true;
  }
  function resolve(c, ev, k, H) {
    const f = foes(c).find((x) => x.id === ev.foe); if (!f) return; const nm = f.name;
    if (k === "more") { f.met = 0; f.heat = cl(f.heat + 1, 0, 12); H.fans(3); note(c, f, "You both decided it wasn't over."); H.news(`${H.nm} and ${nm}, asked whether it's finished, said "No" at the same time.`, "rival", "lou"); return; }
    f.st = "done"; f.over = c.year; f.how = k;
    if (k === "tell") { H.grow("dis", 1); H.rep(2); note(c, f, "You told him what you were looking for. He told you why it worked."); H.news(`${H.nm} and ${nm} were seen talking for forty minutes by the buses, using a rolled-up program as a bat. Neither club will comment.`, "rival", "sunny"); }
    if (k === "shake") { H.trust(0.4); H.grow("cons", 0.8); note(c, f, "You shook hands and left it there."); H.news(`${H.nm} and ${nm} shook hands. That's the whole story, and people waited years for it.`, "rival", "sunny"); }
    if (k === "sign") { H.fans(4); H.chem(0.3); note(c, f, "You signed the strikeout ball and sent it back."); H.news(`${H.nm} signed ${nm}'s strikeout ball "Best wishes, see you in the seats" and sent it back. He's had it framed.`, "rival", "lou"); }
    if (k === "film") { H.grow("con", 1); H.form(-0.03); note(c, f, "The ball stayed on your locker until you'd learned the pitch."); H.news(`The ball from ${nm} sat on ${H.nm}'s locker for a month. One day it was gone, and so was the hole in the swing.`, "rival", "priya"); }
  }
  // each winter: arms retire, cold rivalries fade
  function winter(c, H) {
    for (const f of foes(c)) {
      if (f.st === "on" && f.end <= c.year) { f.st = "done"; f.over = c.year; f.how = "retired"; note(c, f, "He retired."); H.news(`${f.name} retires. Asked for the toughest out he faced, he gave ${H.nm}'s name before the question was finished. Lifetime between them: ${line(f)}.`, "rival", "sunny"); H.fans(1); }
      else if (f.st === "on" && c.year - f.y >= 2) { f.st = "done"; f.over = c.year; f.how = "faded"; note(c, f, "The schedule kept you apart, and it cooled."); H.news(`${H.nm} and ${f.name} haven't met in two seasons. "I kind of miss him," says ${H.nm}.`, "rival", "lou"); }
      else if (f.end < c.year && f.st !== "done") f.st = "gone"; else if (f.st === "") f.heat = Math.max(0, f.heat - 1);
    }
  }
  // the line for the front page and the introduction, when there's something to say about the arm on the mound
  function say(c, a, short) {
    if (!a || a.ace) return ""; const f = find(c, a);
    if (!f || f.pa < 3) return "";
    if (f.st === "on") return short ? `${f.name} again. You're ${line(f)}.` : ` The crowd knows this one. You and ${sur(f.name)}: ${line(f)}.`;
    if (f.st === "done" && f.how === "tell") return short ? "" : ` You and ${sur(f.name)} are square now. ${line(f)}, lifetime.`;
    if (a.from && a.from.lv) return ` You last saw him in ${K.LV[a.from.lv].name}: ${line(f)}.`;
    return ` You've seen him before: ${line(f)}.`;
  }
  const list = (c) => foes(c).filter((f) => f.pa >= 3 || f.st).sort((a, b) => (b.st === "on") - (a.st === "on") || (b.st === "done") - (a.st === "done") || b.pa - a.pa);

  /* ---------- the people you worked with ---------- */
  const ROLE = { mgr: "manager", coach: "hitting coach", mate: "roommate" };
  const atClub = (c, lv, id) => { const t = K && K.teamFor && STEP[lv] != null && K.teamFor(c, lv); return !!t && t.id === id; };
  // did you play for one club, at one level, this year?
  const oneStop = (c) => { const y = Object.keys(c.stints || {}).filter((k) => k.startsWith(`${c.year} · `)); return y.length ? y.length === 1 : Object.keys((c.season || {}).byLevel || {}).length <= 1; };
  /* Something the two of you were both there for: a page of your book from the year and the club you last shared. The book
     is the proof. No page, no story. */
  const BOOK = { proHit: 5, proHR: 7, promo1: 4, debut: 9, mlbHit: 6, mlbHR: 8, walkoff: 7, slam: 7, postHit: 8, allstarMLB: 6, m100hr: 7, m500h: 6, m1000h: 8 };
  function shared(c, f) {
    const FN = need("DingersCareerFans", "./career-fans.js"); if (!FN || !f || !f.team) return null;
    const both = (m) => m && m.y === f.y && m.level === f.lv && m.team && (m.team === f.team || m.team.endsWith(" " + f.team)) && (BOOK[m.id] || /^champ\d/.test(m.id));
    const m = (c.book || []).filter(both).sort((x, y) => (BOOK[y.id] || 10) - (BOOK[x.id] || 10))[0]; return m ? { id: m.id, y: m.y, w: FN.phrase(m) } : null;
  }
  // each job remembers it from where it stood
  const THERE = {
    mgr: (f, m, nm) => ` ${f.name} filled out the lineup card the day of ${m.w}, in ${m.y}, and kept the carbon. It’s on the office wall. ${nm} pretended not to see it.`,
    coach: (f, m, nm) => ` ${f.name} was on the top step for ${m.w}, in ${m.y}. Neither of them said so. ${nm} got a tap on the cap in the same spot as that day.`,
    mate: (f, m, nm) => ` The two of them were in the same clubhouse for ${m.w}, in ${m.y}. ${f.name} still does an impression of ${nm}’s face.`,
  };
  // leaving a stop: remember who was there, and how you parted
  function leave(c) {
    if (!c.crew || c.level === "COL" || !c.crewInfo) return;
    // by now you've already moved: the place they belong to is the one the old crew was hired for
    const [lv, id] = String(c.crewKey || "").split("|"), was = lv === "MLB" && id ? id : (c.teams || []).filter((t) => t.club !== c.club).length && !atClub(c, lv, id) ? c.teams.filter((t) => t.club !== c.club).slice(-1)[0].club : c.club, L = c.folk || (c.folk = []), last = (c.season && c.season.decisions || []).slice(-1)[0];
    for (const k of ["mgr", "coach", "mate"]) {
      const name = c.crew[k]; if (!name) continue; let f = L.find((x) => x.name === name);
      const bond = Math.round(cl(k === "mgr" ? c.trust : k === "mate" ? c.chem + 0.4 : (c.trust + c.chem) / 2 + 0.3, -3, 3) * 10) / 10;
      if (!f) { f = { name, role: k, y: c.year, lv: STEP[lv] != null || lv === "COL" ? lv : c.level, team: c.crewInfo.name, club: was, bond, met: 1 }; L.push(f); } else { f.bond = Math.round((f.bond + bond) * 5) / 10; f.role = k; f.y = c.year; if (STEP[lv] != null) f.lv = lv; f.team = c.crewInfo.name; f.club = was; }
      if (last && k === "mgr" && oneStop(c)) f.saw = [last.title, last.choice]; // a year split between two clubs can't say which manager it was
    }
    while (L.length > 18) { const i = L.findIndex((x) => x.met < 2 && Math.abs(x.bond) < 1.5); L.splice(Math.max(0, i), 1); }
  }
  // arriving somewhere: now and then, someone's already there. Call before the news of the move goes out. Returns the words for it.
  // Whoever it is has a reason to be: they never left this club, they came up through the same organization, or the two of you go back
  const working = (c) => (f) => !(c.crew && [c.crew.mgr, c.crew.coach, c.crew.mate].includes(f.name));
  function reunion(c) {
    if (c.level === "COL") return null; const team = (c.crewInfo || {}).name, still = (f) => f.team === team && c.year - f.y <= 2;
    const L = (c.folk || []).filter(working(c)).filter((f) => still(f) || (c.year > f.y && (f.club === c.club || f.met > 1 || Math.abs(f.bond) >= 1))); if (!L.length) return null;
    const r = rng(`${c.seed}|reunion|${c.crewKey}|${c.year}`), home = L.filter(still); if (r() > (home.length ? 0.9 : c.level === "MLB" ? 0.5 : 0.28)) return null;
    const tie = (f) => (f.club === c.club ? 2 : 0) + Math.abs(f.bond) + f.met, best = (home.length ? home : L).slice().sort((x, y) => tie(y) - tie(x)).slice(0, 3);
    const f = pick(r, best), gap = c.year - f.y, seat = f.role === "mate" ? (gap >= 6 ? "coach" : "mate") : f.role === "coach" && gap >= 4 && r() < 0.4 ? "mgr" : f.role, from = f.team, was = f.role, both = shared(c, f); c.crew[seat] = f.name; f.met++; f.role = seat; f.y = c.year;
    const warm = f.bond >= 0.5, cold = f.bond <= -0.8, d = !gap ? 0 : warm ? 0.4 : cold ? -0.4 : 0.1; if (seat === "mgr") c.trust = cl(c.trust + d, -3, 3); else c.chem = cl(c.chem + d, -3, 3);
    const nm = c.p.name.split(" ").slice(-1)[0], saw = both ? THERE[was](f, both, nm) : f.saw && was === "mgr" ? ` He still brings up “${f.saw[0]}”${f.saw[1] ? `, and that ${nm}’s answer was “${f.saw[1]}”` : ""}.` : "";
    if (from === team) return { f, seat, text: `${f.name} is still the ${ROLE[seat]} here. ${gap ? `${gap} year${gap === 1 ? "" : "s"} on, ` : ""}${warm ? `${c.p.name}'s old coffee mug was on the same hook.` : cold ? `The handshake with ${c.p.name} was short, and both of them meant it.` : `He nodded at ${c.p.name} and pointed at the same locker.`}${saw}` };
    return { f, seat, text: warm ? `A familiar face at the new stop: ${f.name}, ${gap} year${gap === 1 ? "" : "s"} after the ${from}, is the ${ROLE[seat]} here. He'd saved ${c.p.name.split(" ")[0]} a chair.${saw}` : cold ? `${f.name} is the ${ROLE[seat]} here. He and ${c.p.name} left things badly with the ${from}. Both of them say it's forgotten, in the voice people use for that.${saw}` : `${c.p.name}'s new ${ROLE[seat]} is an old one: ${f.name}, from the ${from}. "You got taller," he said. Nobody got taller.${saw}` };
  }
  // the other dugout: somebody you worked with is there only if it's the club you left them at, and not long ago
  function across(c, g) {
    const o = g && g.opp; if (!o || o.college || c.level === "COL") return null;
    const name = o.mlb ? K && K.teamFor ? K.teamFor({ club: o.club || o.id }, "MLB").name : null : o.name; if (!name || name === (c.crewInfo || {}).name) return null;
    const L = (c.folk || []).filter(working(c)).filter((f) => f.team === name && c.year - f.y <= 3); return L.sort((x, y) => Math.abs(y.bond) - Math.abs(x.bond) || y.y - x.y)[0] || null;
  }
  // before the game: who's over there, and what the two of you have in common, if the book has it
  function acrossLine(c, g) {
    const f = across(c, g); if (!f) return ""; const m = shared(c, f);
    return `${f.name}, your old ${ROLE[f.role]} from the ${f.team}, is in the other dugout tonight.${m ? ` ${{ mgr: "Filled out the card", coach: "Was on the top step", mate: "Was in the clubhouse" }[f.role]} for ${m.w}, in ${m.y}.` : ""}`;
  }
  // after the game, one old face has a word. Once a season each, and only with tonight's line or the two of you's real numbers
  const PAST = {
    warm: ["{line} against us tonight. I taught {last} that, and I’d like it back.", "Hugged {last} by the cage, then watched {line}. I’ve had easier friends.", "Kept an old {team} photo in my bag for this. {last} is in the back row, laughing. {line} tonight."],
    cold: ["{last} went {line}. We said hello. That’s the whole report.", "{line}. I’ve got nothing to add, and neither did {last}.", "Same stare as the {team} days. {line} tonight."],
    even: ["Strange, seeing {last} from this side. {line} tonight.", "I still know {last}’s coffee order. I don’t know how to get {last} out. {line}.", "{last} and I rode the same {team} bus. {line} tonight, and we both got on different ones."],
    october: ["Of all the Octobers, we get {last}. {line} tonight. See you at the handshake line.", "{last} and I used to talk about October on the {team} bus. Now it’s {line}, and we’re in different dugouts."],
    arm: ["{last} again. Last we did this it was {lv}. All told, {h2h}. I’ve been counting.", "New level, same batter’s box, same {last}. Lifetime off me: {h2h}.", "I left {lv} to get away from {last}. Since we met: {h2h}."],
    // the same page of your book, from the other dugout
    thenMgr: ["I wrote {last}’s name on the lineup card the day of {w}. Tonight I wrote it on the scouting report. {line}.", "Somebody asked if I had a plan for {last}. I was there for {w}, in {y}. I had a hope. {line}."],
    thenCoach: ["I still have the {y} notes from {w}. I checked them for a weakness tonight. I’d crossed them all out. {line}.", "{w}, {y}: I was on the top step. Tonight I was on the other top step. {line}."],
    thenMate: ["We split a pizza the night of {w}, in {y}. {last} went {line} against us and still owes me half.", "I was in the room for {w}. I know what that grin means. {line} tonight, and there was the grin."],
    club: ["Changed clubs, unpacked, looked up, and there’s {last}. Lifetime off me: {h2h}.", "New cap, old problem. {last} against me, lifetime: {h2h}."],
  };
  function greet(c, g, rc) {
    const R = c.recalls && typeof c.recalls === "object" ? c.recalls : (c.recalls = {}); if (c.n - (R.past ?? -99) < 5 && !rc.post) return null; // old faces are a treat, not a habit
    const last = c.p.name.split(" ").slice(-1)[0], r = rng(`${c.seed}|greet|${g.key}`), at = (n) => "@" + n.replace(/[^A-Za-z]/g, "");
    const fill = (k, d) => pick(r, PAST[k]).replace(/\{(\w+)\}/g, (m, x) => d[x]);
    const l = rc.line, line = `${l.h} for ${l.ab}${l.hr ? `, ${s(l.hr, "homer")}` : ""}`, f = l.ab && across(c, g), both = f && shared(c, f), THEN = { mgr: "thenMgr", coach: "thenCoach", mate: "thenMate" };
    if (f && f.hi !== c.year) { f.hi = c.year; R.past = c.n; return { who: at(f.name), kind: "mate", about: "past", t: fill(both ? THEN[f.role] : rc.post ? "october" : f.bond >= 0.5 ? "warm" : f.bond <= -0.8 ? "cold" : "even", { last, line, team: f.team, w: both ? both.w : "", y: both ? both.y : "" }).replace(/^./, (x) => x.toUpperCase()) }; }
    for (const a of g.arms) { const o = a.from && !a.ace && find(c, a), k = o && `${o.lv}|${o.club}`; if (o && o.pa >= 6 && o.hi !== k && o.y === c.year && o.n === c.n && (!a.from.lv || STEP[a.from.lv] != null)) { o.hi = k; R.past = c.n; return { who: at(o.name), kind: "rival", about: "past", t: fill(a.from.lv ? "arm" : "club", { last, h2h: line2(o), lv: a.from.lv ? K.LV[a.from.lv].name : "" }) }; } }
    return null;
  }
  const line2 = (f) => `${f.h} for ${f.ab}${f.hr ? `, ${s(f.hr, "homer")}` : ""}`;
  function clean(c) { if (c.foes && !Array.isArray(c.foes)) delete c.foes; if (c.folk && !Array.isArray(c.folk)) delete c.folk; if (c.foes) { c.foes = c.foes.filter((f) => f && f.name && f.id && Number.isFinite(f.pa)); for (const f of c.foes) { if (!Array.isArray(f.log)) f.log = []; for (const k of ["ab", "h", "hr", "k", "bb", "g", "heat"]) if (!Number.isFinite(f[k])) f[k] = 0; } } if (c.folk) c.folk = c.folk.filter((f) => f && f.name && ROLE[f.role] && Number.isFinite(f.bond)); }

  const api = { bind, nameArms, afterGame, settle, resolve, winter, say, list, active, line, leave, shared, reunion, across, acrossLine, greet, clean, ROLE, find };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersCareerTies = api;
})(typeof self !== "undefined" ? self : globalThis);
