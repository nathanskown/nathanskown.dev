/* Dingers: the rest of the major leagues, the same people from one year to the next. Each league has 17 hitters worth
   knowing. They come up, get good, change clubs, get old and retire, and somebody new takes the locker. All of it is worked
   out from the career's seed, so nothing is stored, an old save gets the same league, and last year's numbers never change.
   career-world.js still decides how good a league's best seasons are; this file decides whose they were.
   Everyone here is made up. */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const rng = (k) => S.rng(k), pick = (r, a) => a[Math.floor(r() * a.length)];
  const FN = ["Augie", "Brock", "Cruz", "Deshawn", "Emilio", "Finn", "Gage", "Hector", "Ike", "Jonah", "Kenji", "Lane", "Milo", "Nash", "Orlando", "Pierce", "Quinn", "Roman", "Sly", "Tate", "Ulises", "Vic", "Wade", "Xavier", "Yuri", "Zeke", "Anton", "Boone", "Cyrus", "Dario", "Ellis", "Felix", "Gordo", "Hollis", "Idris", "Jairo"];
  const LN = ["Abernathy", "Bustamante", "Cobb-Ellis", "Dunleavy", "Etxeberria", "Fairweather", "Galloway", "Huxley", "Iwamoto", "Jessup", "Kozlowski", "Ledbetter", "Mabry", "Nakashima", "Ostrander", "Pemberton", "Quaid", "Rourke", "Sauceda", "Thornbury", "Underhill", "Valdivia", "Whitlock", "Yarbrough", "Zamora", "Ashgrove", "Bellamy-Cruz", "Castellaw", "Drummond", "Espinal", "Falkner", "Gutshall", "Holloman", "Ingersoll", "Jacinto", "Kilbride", "Lavender", "Montrose", "Nwosu", "Oakes"];
  const POS = ["C", "1B", "2B", "SS", "3B", "LF", "CF", "RF", "DH"], EPOCH = 1996;
  const CLUBS = { AL: ["BAL", "BOS", "NYY", "TB", "TOR", "CWS", "CLE", "DET", "KC", "MIN", "HOU", "LAA", "ATH", "SEA", "TEX"], NL: ["ATL", "MIA", "NYM", "PHI", "WSH", "CHC", "CIN", "MIL", "PIT", "STL", "ARI", "COL", "LAD", "SD", "SF"] };
  let shape = null, clubs = CLUBS; const memo = new Map();
  const keep = (k, f) => { if (!memo.has(k)) { if (memo.size > 500) memo.clear(); memo.set(k, f()); } return memo.get(k); };
  // world.js hands over how it shapes a league's seasons, and which clubs are in which league
  function bind(others, LG) { shape = others; if (LG) { const by = { AL: [], NL: [] }; for (const [c, l] of Object.entries(LG)) if (by[l]) by[l].push(c); if (by.AL.length && by.NL.length) clubs = by; } }

  // one locker's history: who has had it, from when to when
  function locker(seed, lg, i) {
    return keep(`${seed}|${lg}|${i}`, () => {
      const out = [], r = rng(`${seed}|league|${lg}|${i}`); let y = EPOCH - Math.floor(r() * 10);
      for (let g = 0; y < EPOCH + 90; g++) {
        const talent = r(), age = 20 + Math.floor(r() * 5), years = 5 + Math.floor(r() * 5 + talent * 5), id = `${lg}${i}-${g}`; // the better they are, the longer they last
        out.push({ id, lg, name: `${pick(r, FN)} ${pick(r, LN)}`, pos: pick(r, POS), from: y, to: y + years - 1, born: y - age, talent, home: Math.floor(r() * 15) }); y += years;
      }
      return out;
    });
  }
  const at = (seed, lg, i, y) => locker(seed, lg, i).find((p) => y >= p.from && y <= p.to);
  // where they play: most stay put, some move once or twice
  function clubOf(seed, p, y) { let c = p.home; const L = clubs[p.lg]; for (let k = p.from + 3; k <= y; k++) { const r = rng(`${seed}|moves|${p.id}|${k}`); if (r() < 0.13) c = (c + 1 + Math.floor(r() * (L.length - 1))) % L.length; } return L[c % L.length]; }
  const curve = (age) => (age <= 27 ? -0.3 + (age - 20) * 0.045 : age <= 31 ? 0.02 : -(age - 31) * 0.055);
  // a league's 17, best first: cast[0] has the year that wins batting titles
  function cast(seed, year, lg) {
    return keep(`${seed}|cast|${lg}|${year}`, () => {
      const names = new Set(), out = [];
      for (let i = 0; i < 17; i++) { const p = at(seed, lg, i, year); let name = p.name; if (names.has(name)) name = name.replace(" ", " J. "); names.add(name); const age = year - p.born, v = p.talent + curve(age) + rng(`${seed}|form|${p.id}|${year}`)() * 0.28; out.push({ id: p.id, name, pos: p.pos, age, club: clubOf(seed, p, year), from: p.from, to: p.to, rookie: year === p.from, last: year === p.to, v }); }
      return out.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
    });
  }
  // one player's season: the shape world.js gives the place they finished in
  function seasonOf(seed, lg, id, y) { const c = cast(seed, y, lg), i = c.findIndex((x) => x.id === id); if (i < 0) return null; const x = shape(seed, y, "MLB", lg)[i], g = 138 + Math.floor(rng(`${seed}|games|${id}|${y}`)() * 20), pa = Math.round(g * 4.2), ab = Math.round(pa * 0.89); return { y, g, pa, ab, h: Math.round(ab * x.avg), hr: Math.round(pa * x.hrp), rbi: Math.round(pa * x.rbi), rank: i + 1, club: c[i].club }; }
  function career(seed, lg, id, upto) { return keep(`${seed}|career|${id}|${upto}`, () => { const p = locker(seed, lg, Number(id.slice(2).split("-")[0])).find((x) => x.id === id), t = { g: 0, ab: 0, h: 0, hr: 0, rbi: 0, seasons: 0, mvps: 0 }; for (let y = p.from; y <= Math.min(p.to, upto); y++) { const s = seasonOf(seed, lg, id, y); if (!s) continue; for (const k of ["g", "ab", "h", "hr", "rbi"]) t[k] += s[k]; t.seasons++; if (s.rank === 1) t.mvps++; } return t; }); }

  /* ---------- the record book: marks set before your time, by people who are made up too ---------- */
  function records(seed) {
    return keep(`${seed}|records`, () => {
      const r = rng(`${seed}|records`), who = () => `${pick(r, FN)} ${pick(r, LN)}`, yr = (a, b) => a + Math.floor(r() * (b - a));
      const R = { season: { hr: { v: 62 + Math.floor(r() * 8) }, h: { v: 238 + Math.floor(r() * 14) }, rbi: { v: 168 + Math.floor(r() * 16) }, sb: { v: 104 + Math.floor(r() * 20) } }, career: { hr: { v: 742 + Math.floor(r() * 40) }, h: { v: 3720 + Math.floor(r() * 300) }, rbi: { v: 2230 + Math.floor(r() * 100) }, sb: { v: 940 + Math.floor(r() * 200) } } };
      for (const k of Object.keys(R.season)) Object.assign(R.season[k], { name: who(), y: yr(1931, 1995) }); for (const k of Object.keys(R.career)) Object.assign(R.career[k], { name: who(), y: yr(1950, 1995) }); return R;
    });
  }
  function clubRecords(seed, club) { return keep(`${seed}|club|${club}`, () => { const r = rng(`${seed}|clubRecords|${club}`), one = (v) => ({ v, name: `${pick(r, FN)} ${pick(r, LN)}`, y: 1940 + Math.floor(r() * 80) }); return { season: { hr: one(44 + Math.floor(r() * 13)), h: one(208 + Math.floor(r() * 22)), rbi: one(134 + Math.floor(r() * 24)), sb: one(52 + Math.floor(r() * 36)) }, career: { hr: one(310 + Math.floor(r() * 190)), h: one(2150 + Math.floor(r() * 900)), rbi: one(1250 + Math.floor(r() * 500)), sb: one(260 + Math.floor(r() * 260)) } }; }); }
  // ten retired greats to be measured against
  function legends(seed) {
    return keep(`${seed}|legends`, () => { const r = rng(`${seed}|legends`), out = []; for (let i = 0; i < 10; i++) { const yrs = 13 + Math.floor(r() * 9), from = 1935 + Math.floor(r() * 50), ab = yrs * (470 + Math.floor(r() * 80)), pow = r(), avg = 0.268 + r() * 0.055 - pow * 0.012, h = Math.round(ab * avg), hr = Math.round(ab * (0.012 + pow * 0.052)); out.push({ name: `${pick(r, FN)} ${pick(r, LN)}`, pos: pick(r, POS), club: pick(r, clubs[r() < 0.5 ? "AL" : "NL"]), from, to: from + yrs - 1, seasons: yrs, ab, h, hr, rbi: Math.round(hr * 1.9 + h * 0.3), avg, titles: Math.floor(r() * 4), note: pick(r, ["never wore batting gloves", "answered every letter by hand", "hit left-handed and did everything else right-handed", "retired in the middle of a doubleheader", "never struck out twice in the same inning, and would tell you so", "played eleven years with the same glove", "ran a bakery in the winter", "was thrown out of a game he wasn't playing in", "never once looked at a home run", "taught half the league to bunt and never did it himself"]) }); } return out; });
  }
  // who your numbers most look like
  function mostLike(seed, m) { if (!m || m.ab < 1500) return null; const avg = m.h / m.ab, hrr = m.hr / m.ab; return legends(seed).map((x) => ({ x, d: Math.abs(x.avg - avg) * 28 + Math.abs(x.hr / x.ab - hrr) * 34 + Math.abs(x.h - m.h) / 1700 })).sort((a, b) => a.d - b.d)[0].x; }

  /* ---------- the news of a year ---------- */
  function comings(seed, year) { const inn = [], out = [], moved = []; for (const lg of ["AL", "NL"]) { for (const p of cast(seed, year, lg)) { if (p.last) out.push(Object.assign({ lg, tot: career(seed, lg, p.id, year) }, p)); } for (const p of cast(seed, year + 1, lg)) { if (p.rookie) inn.push(Object.assign({ lg }, p)); else { const was = cast(seed, year, lg).find((x) => x.id === p.id); if (was && was.club !== p.club) moved.push(Object.assign({ lg, was: was.club }, p)); } } } return { inn, out: out.sort((a, b) => b.tot.h - a.tot.h), moved }; }

  const api = { bind, cast, seasonOf, career, records, clubRecords, legends, mostLike, comings, locker };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersCareerLeague = api;
})(typeof self !== "undefined" ? self : globalThis);
