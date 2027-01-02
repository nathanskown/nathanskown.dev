/* Dingers Career: what you're playing for. Two things that make a long stay in the majors feel like one story:
   an aim you can pick once you've debuted (always optional, never a rating, and you may change your mind each season), and
   a short chapter when your career turns a corner, told through things that really happened to you. */
(function (root) {
  "use strict";
  const FANS = root.DingersCareerFans || (typeof require !== "undefined" ? require("./career-fans.js") : null);
  const big = (c) => c.seasons.filter((s) => s.byLevel && s.byLevel.MLB && s.byLevel.MLB.pa > 0);
  const last = (c) => c.p.name.trim().split(/\s+/).pop(), num = (n) => n.toLocaleString("en-US");
  // years in a row with the club you play for now, this one included
  function here(c, team) { let n = c.level === "MLB" ? 1 : 0; for (const s of big(c).slice().reverse()) { if (s.year === c.year) continue; if (s.team === team) n++; else break; } return n; }
  const AIMS = {
    jersey: { t: "One jersey", d: "Eight big league seasons in a row with one club", n: 8, v: (c, team) => here(c, team), unit: "seasons", yes: "They already know which number they aren’t giving to anybody else.", no: "It took more than one jersey. Every one of them is still in the closet." },
    ring: { t: "A ring", d: "Win a World Series", from: (c) => (c.titles || 0) + 1, v: (c) => c.titles || 0, unit: "titles", yes: "The box is smaller than you pictured. You check that it’s still there twice a night.", no: "The ring never came. The Octobers you did get, you can play back pitch by pitch." },
    hits: { t: "Two thousand hits", d: "Reach 2,000 big league hits", n: 2000, v: (c) => c.mlb.h, unit: "hits", yes: "Somebody counted the bloopers. There were a lot of bloopers. They all count.", no: "The number stopped short. The swing never did." },
    homers: { t: "Three hundred gone", d: "Hit 300 big league home runs", n: 300, v: (c) => c.mlb.hr, unit: "home runs", yes: "Three hundred strangers own a ball you hit. A few of them have written to you.", no: "Not three hundred. Ask any pitcher from those years if it felt like fewer." },
    best: { t: "The best there is", d: "Win a Most Valuable Player award", n: 1, v: (c) => c.awards.filter((a) => /^(AL|NL).*Most Valuable|^(AL|NL) MVP/.test(a.name)).length, unit: "awards", yes: "The trophy has your name spelled right. Your mom checked first.", no: "Nobody handed you that trophy. More than one winner said they’d voted for you." },
    captain: { t: "The C", d: "Be named captain of a big league club", n: 1, v: (c) => (c.captain ? 1 : 0), unit: "captaincy", yes: "It’s one letter. The equipment manager sewed it on by hand.", no: "They never sewed the letter on. The room looked at you anyway when it got quiet." },
    spark: { t: "Find a groove", d: "Collect 10 more MLB hits", span: 10, v: c => c.mlb.h, unit: "hits", yes: "Ten hits. Your hitting coach sticks ten strips of tape on the bat rack and draws a tiny blooper on the last one.", no: "You kept the tally on your wrist tape until the ink wore off." },
    seats: { t: "Souvenir season", d: "Hit 3 more MLB home runs", span: 3, v: c => c.mlb.hr, unit: "home runs", yes: "Three baseballs went home with fans. One comes back in the mail with a request for a signature.", no: "Somewhere out there a kid still has a glove raised." },
    iron: { t: "Always in the lineup", d: "Play 1,000 big league games", n: 1000, v: (c) => c.mlb.g, unit: "games", yes: "A thousand games. The trainer sent flowers, addressed to your knees.", no: "Not a thousand. But nobody who shared a dugout with you remembers you asking for a day off." },
  };
  const teamOf = (c, C) => C.teamFor(c, c.level).full;
  function progress(c, C) {
    const a = c.aim && AIMS[c.aim.k]; if (!a) return null;
    const v = Math.max(0, Math.floor(a.v(c, C ? teamOf(c, C) : (c.season || {}).team) || 0)), n = c.aim.n, start = a.span ? n - a.span : 0;
    return { k: c.aim.k, t: a.t, d: a.d, unit: a.unit, v: Math.max(0, Math.min(v, n) - start), n: n - start, done: !!c.aim.done || v >= n, since: c.aim.y };
  }
  // a goal you put down is remembered. A short one starts again from the count you'd reached, not from nothing
  const had = (c, a) => { const k = Object.keys(AIMS).find((x) => AIMS[x] === a); return a.span && c.aimWas && c.aimWas[k] > 0 ? Math.min(a.span - 1, Math.floor(c.aimWas[k])) : 0; };
  const target = (c, a) => a.span ? a.v(c) + a.span - had(c, a) : a.from ? a.from(c) : a.n;
  const open = (c, k) => { const a = AIMS[k], n = target(c, a); return a.v(c, (c.season || {}).team) < n && !(c.aimed || []).includes(k); }; // nothing you've already done
  const can = (c) => !!c.debut && c.stage !== "retired" && !(c.aim && !c.aim.done && c.aim.y === c.year);
  function choose(c, k, H) {
    if (!can(c) || !AIMS[k] || !open(c, k) || (c.aim && c.aim.k === k && !c.aim.done)) return false; const a = AIMS[k], old = c.aimWas && Object.hasOwn(c.aimWas, k), was = progress(c, null), next = { k, n: target(c, a), y: c.year };
    if (a.span && had(c, a) >= a.span / 2) next.half = 1; // the paper has already said so
    if (was && !was.done) (c.aimWas || (c.aimWas = {}))[was.k] = was.v;
    c.aim = next; if (H) H.news(old ? `${c.p.name} is back on an old goal: ${a.d.charAt(0).toLowerCase() + a.d.slice(1)}.` : `Asked what comes next, ${c.p.name} said it out loud for the first time: ${a.d.charAt(0).toLowerCase() + a.d.slice(1)}.`, "story"); return true;
  }
  const push = (c, C, key, title, a, b) => { const once = c.once || (c.once = {}); if (once[key]) return false; once[key] = true; (c.scenes || (c.scenes = [])).push({ id: "chapter", key, title, a: C.tidy(a), b: C.tidy(b) }); return true; };
  // something that happened to you, in a few words, from at least `gap` seasons ago
  function back(c, gap = 1) { const list = (c.book || []).filter((m) => m.y <= c.year - gap).map((m) => ({ y: m.y, id: m.id, w: FANS && FANS.phrase(m) })).filter((m) => m.w); return list; }
  function memory(c, ids) { const L = back(c, 1); for (const id of ids) { const m = L.find((x) => x.id === id); if (m) return m; } return L[0] || null; }
  // after every day of games: has it happened? Half way gets a word in the paper, the end gets its own night
  function after(c, H, C) {
    const p = progress(c, C); if (!p || c.aim.done) return null; const a = AIMS[p.k];
    if (p.v >= p.n) {
      c.aim.done = c.year; (c.aimed || (c.aimed = [])).push(p.k);
      if (!a.span) { H.fans(3); H.trust(0.4); H.rep(4); }
      const m = memory(c, ["debut", "draft", "commit"]), yrs = c.year - c.aim.y;
      H.memory(`aim-${p.k}`, { kind: "story", title: a.t, head: `${c.p.name} said it in ${c.aim.y}, and did it in ${c.year}.`, text: a.yes }); H.news(`${c.p.name} said it out loud in ${c.aim.y}. ${yrs ? `${yrs} season${yrs > 1 ? "s" : ""} later` : "The same season"}, it’s done: ${a.d.charAt(0).toLowerCase() + a.d.slice(1)}.`, "big");
      push(c, C, `aim-${p.k}`, a.t, `${a.yes}${m ? ` You think about ${m.w}, in ${m.y}.` : ""}`, `You wrote it down in ${c.aim.y} so you couldn’t pretend later that you hadn’t wanted it. You cross it out, slowly, so the ink takes.`); return "done";
    }
    if (p.n >= 6 && !c.aim.half && p.v >= p.n / 2 && p.v < p.n) { c.aim.half = 1; H.news(`Half way: ${last(c)} is at ${num(p.v)} of ${num(p.n)} ${p.unit}, and has stopped pretending not to count.`, "story"); }
    return null;
  }
  // the corners of a big league career: each told once, with your own past in it
  const TURNS = {
    regular: (c, m) => ["Your name on the door", `The locker has a brass plate now, not tape. The parking attendant waves you in without looking at the list.${m ? ` In ${m.y} it was ${m.w}, and you slept with your phone on your chest in case they called to take it back.` : ""}`, "You leave the old strip of tape on the inside of the door. Somebody will need to see it one day."],
    breakout: (c, m) => ["The year it clicked", `The pitches you used to chase go by for balls now. The clubhouse attendant puts your bats in the front of the rack without asking.${m ? ` ${m.y} and ${m.w} feel like a different person’s luggage.` : ""}`, "A kid by the rail is copying your stance. The hands are too low. You used to do that, too."],
    prime: (c, m) => ["The good years", `Nobody tells you which ones they are while you’re in them. You feel strong in August. The game looks slow.${m ? ` You kept a photo from ${m.w}, and you look about twelve in it.` : ""}`, "You ask the photographer for a copy of tonight’s. You’ve learned to ask."],
    star: (c, m) => ["Everybody knows the name", `The road crowds boo you by your first name, which is a kind of love.${m ? ` The highlight they run on the board every night starts with ${m.w}.` : ""}`, "In the tunnel, a security guard asks for an autograph for their daughter. Then admits there isn’t a daughter."],
    vet: (c, m) => ["The locker by the window", `The rookies call you “coach” until you make them stop. You know which showers run cold in eleven cities.${m ? ` One of them asks about ${m.w}. They were in grade school.` : ""}`, "You tell it a little better than it happened. You’ve earned that."],
    adapt: (c, m) => ["A different kind of good", `The fastball isn’t faster. You’re just later. So you guess smarter, and choke up, and win with the parts nobody films.${m ? ` The swing from ${m.w} is still in there. It takes longer to warm up.` : ""}`, "The bench coach hands you a coffee without asking how you take it."],
    last: (c, m) => ["The long light", `You notice things now: the smell of the grass at two in the afternoon, the way the seats fill from the bottom.${m ? ` You haven’t thought about ${m.w} in years, and today you think about it twice.` : ""}`, "You stay on the field until the grounds crew needs the hose. They leave you a dry spot."],
  };
  function turn(c, phase, C) {
    const f = TURNS[phase]; if (!f || c.level !== "MLB") return false;
    const used = (c.once || {}).turned || [], L = back(c, 2).filter((m) => !used.includes(m.id)), m = L.length ? L[(c.year * 7 + c.seasons.length) % L.length] : null, [t, a, b] = f(c, m);
    if (!push(c, C, "turn-" + phase, t, a, b)) return false; if (m) c.once.turned = used.concat(m.id).slice(-6); return true;
  }
  /* ---------- the long road: what's left, how you've been going, and the best you've done ----------
     Read from the save, nothing stored and nothing paid. It follows the goal you're already on (the pinned one, then your aim),
     or the next round number when you haven't picked one, so a rookie has something to look at too. */
  const ROUND = { h: [1, 10, 25, 50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 2500, 3000, 3500, 4000], hr: [1, 10, 25, 50, 100, 200, 300, 400, 500, 600, 700, 800] };
  const WORDS = { h: ["hit", "hits"], hr: ["homer", "homers"], rbi: ["RBI", "RBI"], sb: ["steal", "steals"] }, KEY = { hits: "h", homers: "hr", spark: "h", seats: "hr" };
  const said = (n, k) => `${num(n)} ${WORDS[k][n === 1 ? 0 : 1]}`;
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const count = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`, LEVEL = { COL: "in college", R: "in rookie ball", A: "in Single-A", "A+": "in High-A", AA: "in Double-A", AAA: "in Triple-A", MLB: "in the majors" };
  // The last five box scores at the level you're at now. They are featured games only, this season only, and October is asked
  // for by itself: the two are never in one number. A walk total is null when the save never kept it
  function form(c, post) {
    const g = ((c.season || {}).games || []).filter((x) => x && x.lv === c.level && !!x.post === !!post && Number.isFinite(x.ab) && Number.isFinite(x.h)).slice(-5); if (!g.length) return null;
    const sum = (k) => g.reduce((a, x) => a + (x[k] || 0), 0); return { g: g.length, h: sum("h"), ab: sum("ab"), hr: sum("hr"), rbi: sum("rbi"), bb: g.every((x) => Number.isFinite(x.bb)) ? sum("bb") : null, post: !!post, lv: c.level };
  }
  // the same thing in words: [what you did, where]. No at-bats is not 0 for 0
  function lately(f) {
    const did = [f.ab ? `${num(f.h)} for ${num(f.ab)}` : "No official at-bats"]; if (f.hr) did.push(count(f.hr, "homer")); if (f.rbi) did.push(`${num(f.rbi)} RBI`); if (f.bb && !f.h) did.push(count(f.bb, "walk"));
    return [did.join(", "), `in your last ${f.g === 1 ? (f.post ? "postseason game" : "featured game") : `${f.g} ${f.post ? "postseason" : "featured"} games`}${f.post ? " this October" : ` ${LEVEL[f.lv] || "here"}, regular season`}.`];
  }
  // the most of something in one finished season, every level added up, and this season's count beside it
  function bestYear(c, k) {
    let top = null; for (const s of c.seasons || []) { const v = Object.values((s && s.byLevel) || {}).reduce((a, x) => a + ((x && x[k]) || 0), 0); if (v && s.year !== c.year && (!top || v > top.v)) top = { v, y: s.year }; }
    return top && { ...top, now: ((c.season || {}).stats || {})[k] || 0 };
  }
  /* Awards, titles, the C and staying put aren't counted in hits. Each has its own next step, read from the same marks the
     game checks. They say what is looked at. They never say it will happen. */
  const DEED = { ring: 1, best: 1, captain: 1, jersey: 1 };
  function step(c, k, p) {
    if (c.level !== "MLB") return ["Get back to the majors", "Only big league seasons count toward this one."];
    if (k === "captain") {
      const L = need("DingersCareerLife", "./career-life.js"), st = L.standing(c), lead = Math.floor(L.dev(c, "lead")), marks = [["Leadership", lead, 72, ""], ["clubhouse chemistry", st.chem, 83, "%"], ["manager trust", st.trust, 67, "%"], ["full big league seasons", c.svc || 0, 5, ""]], low = marks.find((m) => m[1] < m[2]);
      return [low ? `${low[0][0].toUpperCase() + low[0].slice(1)} is at ${low[1]}${low[3]}. The clubhouse looks for ${low[2]}${low[3]}` : "Keep all four marks where they are until spring", `Spring votes so far: ${Math.min(3, c.votes || 0)} of 3. ${marks.map((m) => `${m[0][0].toUpperCase() + m[0].slice(1)} ${m[1]}${m[3]}, needs ${m[2]}${m[3]}`).join(" · ")}.`];
    }
    if (k === "best") { const o = c.season && c.season.lead && c.season.lead.opsRank; return [o ? `You’re No. ${o} in the league in OPS` : "Bat enough to be ranked in OPS", "Voters start with the top two in OPS, then look at winning, homers and average."]; }
    if (k === "ring") {
      const W = need("DingersCareerWorld", "./career-world.js"), so = `Titles so far: ${num(c.titles || 0)}.`, s = c.stage === "post" && c.post && W.mine(c.post, c.club);
      if (s) { const more = Math.ceil(s.best / 2) - (s.a === c.club ? s.wa : s.wb); return [`${count(more, "more win")} takes the ${W.roundName(c.post, s)}`.replace(/(\d+) more wins takes/, "$1 more wins take"), so]; }
      const r = c.stage === "mlb" && c.league ? W.race(c.league) : null; return [!r ? "Reach October with your club" : r.in ? `Your club holds the No. ${r.seed} playoff spot today` : r.wcGb > 0 ? `Your club is ${count(r.wcGb, "game")} out of the last playoff spot` : "Your club is level for the last playoff spot", `${so} Six clubs in each league reach October.`];
    }
    return [`This is season ${num(Math.min(p.n, p.v))} of ${num(p.n)} in a row with your club`, "Changing clubs starts the count again."];
  }
  const TRACK = { h: 25, hr: 10, rbi: 25, sb: 10 }; // the step of a pinned goal, for one saved before its starting point was
  function trail(c, C) {
    if (c.stage === "retired") return null;
    const pin = c.focusGoal, p = progress(c, C), mlb = c.level === "MLB", tot = (mlb ? c.mlb : c.career) || {}; let k = "h", t, left, v, n, unit, far = false, scope, deed = null, since = "";
    if (pin && WORDS[pin.k] && pin.n > 0 && ((c.career || {})[pin.k] || 0) < pin.n) {
      k = pin.k; n = pin.n; v = (c.career || {})[k] || 0; left = n - v; t = `${num(n)} career ${WORDS[k][1]}`; scope = "Lifetime, all levels, regular season";
      // the pinned card's own bar starts from the day you pinned it: say so, or the two bars look like a mistake
      const from = Number.isSafeInteger(pin.start) && pin.start >= 0 && pin.start < n ? pin.start : Math.max(0, n - TRACK[k]);
      since = `This bar is your lifetime total. The pinned card’s bar starts at ${num(from)}, so it reads ${num(Math.max(0, v - from))} of ${num(n - from)}.`;
    }
    else if (p && !p.done) {
      k = KEY[p.k] || null; n = p.n; v = p.v; left = n - v; unit = p.unit; t = p.t; far = !mlb; if (DEED[p.k]) deed = step(c, p.k, p);
      scope = AIMS[p.k].span ? "In the majors, regular season, since you took this on" : `Big league ${k ? WORDS[k][1] : p.unit}, regular season`;
    }
    else { n = ROUND.h.find((x) => x > (tot.h || 0)); if (!n) return null; v = tot.h || 0; left = n - v; t = n === 1 ? `Your first ${mlb ? "big league " : c.level === "COL" ? "" : "pro "}hit` : `${num(n)} ${mlb ? "big league" : "career"} hits`; scope = mlb ? "Lifetime, big leagues, regular season" : "Lifetime, all levels, regular season"; }
    const f = form(c), o = form(c, true), pr = c.pr || {}, best = [], lv = ((c.season || {}).byLevel || {})[c.level] || {}, lines = [];
    // this season's own line at this level. Nothing from another level or another year is in the rate
    if (k && !deed && lv[k] > 0 && lv.g >= 10 && left > 0 && !far) { const games = Math.ceil(left / (lv[k] / lv.g)); if (games <= 1500) lines.push(`That’s about ${count(games, "more game")} at this season’s rate ${LEVEL[c.level] || "here"}: ${said(lv[k], k)} in ${count(lv.g, "game")}.`); }
    if (far && !deed) lines.push("This one counts again when you’re back in the majors.");
    const y = k && bestYear(c, k); if (y) best.push(y.now > y.v ? `This season is your best yet, all levels: ${said(y.now, k)}. It was ${num(y.v)} in ${y.y}.` : y.now === y.v ? `${said(y.v, k)} this season, level with your best (${y.y}).` : `Best season, all levels: ${said(y.v, k)} in ${y.y}. You have ${num(y.now)} this year.`);
    if (k === "hr" && pr.longHR && pr.longHR.d) best.push(`Longest homer: ${pr.longHR.d} feet, in ${pr.longHR.y}.`);
    const rec = k && { h: pr.hGame, hr: pr.hrGame, rbi: pr.rbiGame }[k]; if (rec && rec.v) best.push(`Best featured game, any level: ${said(rec.v, k)}${rec.opp ? ` against the ${rec.opp.full || rec.opp}` : ""}, in ${rec.y}.`);
    const moved = !f && !o && c.stage !== "post" && Object.keys((c.season || {}).byLevel || {}).some((x) => x !== c.level);
    return { k, t, left, v, n, unit: k ? WORDS[k][left === 1 ? 0 : 1] : left === 1 ? String(unit).replace(/s$/, "") : unit, scope, since, step: deed, form: f, post: o, lines, best: best.slice(0, 2), moved: moved ? `No featured games ${LEVEL[c.level] || "here"} yet this season.` : "", fresh: !f && !o && !best.length && !moved };
  }
  // the last word on it, for the retirement
  function coda(c) { const a = c.aim && AIMS[c.aim.k]; return a ? { t: a.t, text: c.aim.done ? a.yes : a.no, done: !!c.aim.done } : null; }
  function clean(c) {
    if (c.aim && (typeof c.aim !== "object" || !Object.hasOwn(AIMS, c.aim.k) || !(c.aim.n > 0) || !Number.isFinite(c.aim.y))) delete c.aim;
    if (c.aimed != null) { if (!Array.isArray(c.aimed)) delete c.aimed; else c.aimed = c.aimed.filter((k) => Object.hasOwn(AIMS, k)).slice(-9); }
    if (c.aimWas != null) { if (typeof c.aimWas !== "object" || Array.isArray(c.aimWas)) delete c.aimWas; else for (const k of Object.keys(c.aimWas)) if (!Object.hasOwn(AIMS, k) || !Number.isFinite(c.aimWas[k]) || c.aimWas[k] < 0) delete c.aimWas[k]; }
    if (c.once && c.once.turned != null && !Array.isArray(c.once.turned)) delete c.once.turned;
  }
  const api = { AIMS, TURNS, progress, open, can, choose, after, turn, trail, form, lately, coda, clean };
  root.DingersCareerAims = api; if (typeof module !== "undefined") module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
