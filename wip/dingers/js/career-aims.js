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
  // the last word on it, for the retirement
  function coda(c) { const a = c.aim && AIMS[c.aim.k]; return a ? { t: a.t, text: c.aim.done ? a.yes : a.no, done: !!c.aim.done } : null; }
  function clean(c) {
    if (c.aim && (typeof c.aim !== "object" || !Object.hasOwn(AIMS, c.aim.k) || !(c.aim.n > 0) || !Number.isFinite(c.aim.y))) delete c.aim;
    if (c.aimed != null) { if (!Array.isArray(c.aimed)) delete c.aimed; else c.aimed = c.aimed.filter((k) => Object.hasOwn(AIMS, k)).slice(-9); }
    if (c.aimWas != null) { if (typeof c.aimWas !== "object" || Array.isArray(c.aimWas)) delete c.aimWas; else for (const k of Object.keys(c.aimWas)) if (!Object.hasOwn(AIMS, k) || !Number.isFinite(c.aimWas[k]) || c.aimWas[k] < 0) delete c.aimWas[k]; }
    if (c.once && c.once.turned != null && !Array.isArray(c.once.turned)) delete c.once.turned;
  }
  const api = { AIMS, TURNS, progress, open, can, choose, after, turn, coda, clean };
  root.DingersCareerAims = api; if (typeof module !== "undefined") module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
