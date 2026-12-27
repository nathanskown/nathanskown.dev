/* Dingers: who you're playing in Three Innings. Every club has the same made-up roster every time you meet it: eighteen
   hitters (one for each spot and side of the plate), its starters and its closers. pitching.js and innings.js still decide
   the kind of hitter, the hand and the pitcher from the game's key, exactly as before; this file only gives them a name, a
   number and a habit, so the same matchup is just as hard as it was. The clubs are real, everyone on them is invented. */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const FN = ["Abel", "Bastian", "Cormac", "Dario", "Elio", "Fritz", "Gus", "Hollis", "Isidro", "Jory", "Kaz", "Leif", "Mercer", "Nico", "Otis", "Paxton", "Rafe", "Santos", "Thaddeus", "Uri", "Virgil", "Wendell", "Yosef", "Zane", "Anselm", "Beckett", "Ciro", "Dov", "Emmett", "Florian", "Ignacio", "Lazaro"];
  const LN = ["Achterberg", "Bellweather", "Calloway", "Delacruz", "Eastman", "Farrow", "Guidry", "Hightower", "Inzunza", "Jaramillo", "Kowalczyk", "Lindqvist", "Marchand", "Newcombe", "Okafor", "Pellegrino", "Quintero", "Rutledge", "Saldana", "Tillman", "Umana", "Vandermeer", "Winslow", "Ybarra", "Zeller", "Ashworth", "Boudreaux", "Castellan", "Driscoll", "Echeverria", "Fontaine", "Gallardo", "Hargrove", "Ikeda", "Kessinger", "Lombard", "Montrose", "Navarrete", "Oyelaran", "Prewitt", "Ravenel", "Sotelo", "Trask", "Vasquez-Lund", "Whitfield"];
  // the lineup is always these nine kinds of hitter in some order (ORDER in pitching.js)
  const KINDS = ["contact", "patient", "slugger", "low", "high", "free"];
  const POS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
  const HABIT = {
    slugger: ["leads the club in homers and in broken helmets", "swings like the ball owes money", "has hit the bus in the parking lot twice"],
    contact: ["hasn't struck out twice in a game since spring", "fouls off everything close", "sprays it to all three fields"],
    free: ["has never seen a pitch to let go", "swings first and asks later", "would swing at the rosin bag"],
    patient: ["will take a walk and thank you for it", "sees five pitches before breakfast", "knows the strike zone better than the umpire"],
    low: ["golfs anything at the knees", "digs low pitches out of the dirt", "eats sinkers"],
    high: ["loves the letters-high fastball", "hammers anything up", "waits for the one that stays up"],
  };
  // a club's style: which kind of hitter it's known for. Words for the pregame card, from the roster itself
  const STYLE = { slugger: "They live on the home run.", contact: "They put everything in play.", free: "They swing early and often.", patient: "They make you throw strikes.", low: "They punish anything down.", high: "They punish anything up." };
  const memo = {};
  const rng = (k) => S.rng("dingers-club|" + k), pick = (r, a) => a[Math.floor(r() * a.length)];

  function roster(club) {
    if (memo[club]) return memo[club];
    const r = rng(club), used = new Set(), nums = new Set();
    const who = () => { let n; do { n = `${pick(r, FN)} ${pick(r, LN)}`; } while (used.has(n.split(" ")[1])); used.add(n.split(" ")[1]); return n; };
    const num = () => { let n; do { n = 1 + Math.floor(r() * 59); } while (nums.has(n)); nums.add(n); return n; };
    const bats = {}, arms = {};
    let p = 0;
    for (const kind of KINDS) for (const hand of ["R", "L"]) bats[kind + hand] = Array.from({ length: ["contact", "slugger", "free"].includes(kind) ? 2 : 1 }, (_, i) => ({ id: `${club}-${kind}${hand}${i}`, name: who(), num: num(), kind, bats: hand, pos: POS[p++ % POS.length], habit: pick(r, HABIT[kind]) }));
    const star = pick(r, KINDS);
    const out = { club, bats, arms, star, style: STYLE[star] };
    // a pitcher is named the first time his kind and hand come up, from his own seed, so the order you meet them in doesn't matter
    out.arm = (kind, ph) => { const k = kind + ph; if (!arms[k]) { const q = rng(`${club}|${k}`); let n, i = 0; do { n = `${pick(q, FN)} ${pick(q, LN)}`; } while (used.has(n.split(" ")[1]) && i++ < 20); arms[k] = { id: `${club}-${k}`, name: n, num: 20 + Math.floor(q() * 50), kind, throws: ph }; } return arms[k]; };
    return (memo[club] = out);
  }
  // tonight's lineup: a name for each spot the rules filled. hitters: g.arm.hitters from pitching.js
  function lineup(club, hitters) {
    const R = roster(club), n = {};
    return hitters.map((h) => { const k = h.id + h.bh, list = R.bats[k] || R.bats["contactR"], i = n[h.id] = (n[h.id] == null ? -1 : n[h.id]) + 1; return list[i % list.length]; });
  }
  // your own nine, from the hands the rules dealt: the same faces each time for each spot
  function ours(club, hands) {
    const r = rng("ours|" + club), used = new Set(), all = {};
    for (let i = 0; i < 9; i++) for (const h of ["R", "L"]) { let n; do { n = `${pick(r, FN)} ${pick(r, LN)}`; } while (used.has(n.split(" ")[1])); used.add(n.split(" ")[1]); all[i + h] = { id: `${club}-us${i}${h}`, name: n, bats: h, pos: POS[(i * 4 + 2) % 9] }; }
    return hands.map((h, i) => all[i + h]);
  }
  // your own pitcher for the night
  const ourArm = (club, a) => roster("ours-" + club).arm(a.kind, a.ph);
  // everything the pregame card needs. past: this club's row from the scorebook (scorebook.js), if you've met
  function scout(club, sc, past) {
    const R = roster(club), nine = lineup(club, sc.arm.hitters), best = nine.find((h) => h.kind === R.star) || nine[0];
    return { club, style: R.style, watch: best, lineup: nine, starter: R.arm(sc.starter.kind, sc.starter.ph), closer: R.arm(sc.closer.kind, sc.closer.ph), met: past ? { w: past.w, l: past.l, form: (past.form || "").slice(-5), last: past.last || null } : null };
  }
  const api = { KINDS, STYLE, roster, lineup, ours, ourArm, scout };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersClubhouse = api;
})(typeof self !== "undefined" ? self : globalThis);
