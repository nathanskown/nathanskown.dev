/* Dingers: Career mode, stage one (the climb). College showcase, the draft, the minors, the call-up.
   Pure rules, no screens (career-ui.js draws them). Every at-bat you play goes through sim.js, the same rules as the
   rest of the game; this file only sets up the moment, nudges the swing by your ratings, and simulates the games and
   at-bats you don't play. Nothing here touches the daily challenge, its streaks or the leaderboards.

   Saved on this device under its own key ("dingers.career.v1"). A career is one object (see newCareer). */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const ST = root.DingersCareerStory || (typeof require !== "undefined" ? require("./career-story.js") : null);
  const FAR = 99; // a lead sim.js can never reach: an at-bat that can't end the game (see innings.js)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (seed) => S.rng("dingers-career|" + seed);
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  /* ---------- the ladder ---------- */
  // par: the rating a regular at that level has. velo: what the pitchers throw. feat: games you play in a full season there
  const LEVELS = [
    { id: "COL", name: "College", short: "College", par: 40, velo: [86, 90] },
    { id: "A", name: "Single-A", short: "Single-A", par: 44, velo: [88, 92] },
    { id: "A+", name: "High-A", short: "High-A", par: 48, velo: [90, 93] },
    { id: "AA", name: "Double-A", short: "Double-A", par: 52, velo: [91, 94] },
    { id: "AAA", name: "Triple-A", short: "Triple-A", par: 56, velo: [92, 95] },
    { id: "MLB", name: "Major Leagues", short: "Majors", par: 60, velo: [93, 97] },
  ];
  const LV = Object.fromEntries(LEVELS.map((l, i) => [l.id, Object.assign({ i }, l)]));
  const nextLevel = (id) => LEVELS[LV[id].i + 1].id;
  const SEASON_FEAT = 20, DEBUT_FEAT = 10, SHOWCASE = 3, PAS = 4; // featured games a season; at-bats in each

  /* ---------- the real minor league affiliates, by big league club (2026 season). Names only: no logos ---------- */
  // [Triple-A, Double-A, High-A, Single-A]: [city, nickname, short id]
  const AFF = {
    ARI: [["Reno", "Aces", "REN"], ["Amarillo", "Sod Poodles", "AMA"], ["Hillsboro", "Hops", "HIL"], ["Visalia", "Rawhide", "VIS"]],
    ATL: [["Gwinnett", "Stripers", "GWN"], ["Columbus", "Clingstones", "CLB"], ["Rome", "Emperors", "ROM"], ["Augusta", "GreenJackets", "AUG"]],
    BAL: [["Norfolk", "Tides", "NOR"], ["Chesapeake", "Baysox", "CHE"], ["Aberdeen", "IronBirds", "ABD"], ["Delmarva", "Shorebirds", "DEL"]],
    BOS: [["Worcester", "Red Sox", "WOR"], ["Portland", "Sea Dogs", "POR"], ["Greenville", "Drive", "GVL"], ["Salem", "RidgeYaks", "SAL"]],
    CHC: [["Iowa", "Cubs", "IOW"], ["Knoxville", "Smokies", "KNX"], ["South Bend", "Cubs", "SB"], ["Myrtle Beach", "Pelicans", "MB"]],
    CWS: [["Charlotte", "Knights", "CLT"], ["Birmingham", "Barons", "BIR"], ["Winston-Salem", "Dash", "WS"], ["Kannapolis", "Cannon Ballers", "KAN"]],
    CIN: [["Louisville", "Bats", "LOU"], ["Chattanooga", "Lookouts", "CHA"], ["Dayton", "Dragons", "DAY"], ["Daytona", "Tortugas", "DBT"]],
    CLE: [["Columbus", "Clippers", "CLP"], ["Akron", "RubberDucks", "AKR"], ["Lake County", "Captains", "LC"], ["Lynchburg", "Hillcats", "LYN"]],
    COL: [["Albuquerque", "Isotopes", "ABQ"], ["Hartford", "Yard Goats", "HFD"], ["Spokane", "Indians", "SPO"], ["Fresno", "Grizzlies", "FRE"]],
    DET: [["Toledo", "Mud Hens", "TOL"], ["Erie", "SeaWolves", "ERI"], ["West Michigan", "Whitecaps", "WM"], ["Lakeland", "Flying Tigers", "LAK"]],
    HOU: [["Sugar Land", "Space Cowboys", "SL"], ["Corpus Christi", "Hooks", "CC"], ["Asheville", "Tourists", "ASH"], ["Fayetteville", "Woodpeckers", "FAY"]],
    KC: [["Omaha", "Storm Chasers", "OMA"], ["Northwest Arkansas", "Naturals", "NWA"], ["Quad Cities", "River Bandits", "QC"], ["Columbia", "Fireflies", "CFF"]],
    LAA: [["Salt Lake", "Bees", "SLC"], ["Rocket City", "Trash Pandas", "RC"], ["Tri-City", "Dust Devils", "TRI"], ["Inland Empire", "66ers", "IE"]],
    LAD: [["Oklahoma City", "Comets", "OKC"], ["Tulsa", "Drillers", "TUL"], ["Great Lakes", "Loons", "GL"], ["Rancho Cucamonga", "Quakes", "RCQ"]],
    MIA: [["Jacksonville", "Jumbo Shrimp", "JAX"], ["Pensacola", "Blue Wahoos", "PNS"], ["Beloit", "Sky Carp", "BEL"], ["Jupiter", "Hammerheads", "JUP"]],
    MIL: [["Nashville", "Sounds", "NAS"], ["Biloxi", "Shuckers", "BLX"], ["Wisconsin", "Timber Rattlers", "WIS"], ["Carolina", "Mudcats", "CAR"]],
    MIN: [["St. Paul", "Saints", "STP"], ["Wichita", "Wind Surge", "WCH"], ["Cedar Rapids", "Kernels", "CR"], ["Fort Myers", "Mighty Mussels", "FTM"]],
    NYM: [["Syracuse", "Mets", "SYR"], ["Binghamton", "Rumble Ponies", "BNG"], ["Brooklyn", "Cyclones", "BKN"], ["St. Lucie", "Mets", "SLU"]],
    NYY: [["Scranton/Wilkes-Barre", "RailRiders", "SWB"], ["Somerset", "Patriots", "SOM"], ["Hudson Valley", "Renegades", "HV"], ["Tampa", "Tarpons", "TAM"]],
    ATH: [["Las Vegas", "Aviators", "LV"], ["Midland", "RockHounds", "MID"], ["Lansing", "Lugnuts", "LAN"], ["Stockton", "Ports", "STK"]],
    PHI: [["Lehigh Valley", "IronPigs", "LHV"], ["Reading", "Fightin Phils", "REA"], ["Jersey Shore", "BlueClaws", "JS"], ["Clearwater", "Threshers", "CLR"]],
    PIT: [["Indianapolis", "Indians", "IND"], ["Altoona", "Curve", "ALT"], ["Greensboro", "Grasshoppers", "GBO"], ["Bradenton", "Marauders", "BRA"]],
    SD: [["El Paso", "Chihuahuas", "ELP"], ["San Antonio", "Missions", "SA"], ["Fort Wayne", "TinCaps", "FW"], ["Lake Elsinore", "Storm", "LE"]],
    SF: [["Sacramento", "River Cats", "SAC"], ["Richmond", "Flying Squirrels", "RIC"], ["Eugene", "Emeralds", "EUG"], ["San Jose", "Giants", "SJ"]],
    SEA: [["Tacoma", "Rainiers", "TAC"], ["Arkansas", "Travelers", "ARK"], ["Everett", "AquaSox", "EVE"], ["Modesto", "Nuts", "MOD"]],
    STL: [["Memphis", "Redbirds", "MEM"], ["Springfield", "Cardinals", "SPR"], ["Peoria", "Chiefs", "PEO"], ["Palm Beach", "Cardinals", "PB"]],
    TB: [["Durham", "Bulls", "DUR"], ["Montgomery", "Biscuits", "MGM"], ["Bowling Green", "Hot Rods", "BG"], ["Charleston", "RiverDogs", "CHS"]],
    TEX: [["Round Rock", "Express", "RR"], ["Frisco", "RoughRiders", "FRI"], ["Hickory", "Crawdads", "HKY"], ["Down East", "Wood Ducks", "DE"]],
    TOR: [["Buffalo", "Bisons", "BUF"], ["New Hampshire", "Fisher Cats", "NH"], ["Vancouver", "Canadians", "VAN"], ["Dunedin", "Blue Jays", "DUN"]],
    WSH: [["Rochester", "Red Wings", "ROC"], ["Harrisburg", "Senators", "HBG"], ["Wilmington", "Blue Rocks", "WIL"], ["Fredericksburg", "Nationals", "FXB"]],
  };
  const CLUBS = Object.keys(AFF);
  const AFF_I = { AAA: 0, AA: 1, "A+": 2, A: 3 };
  function affiliate(club, level) { const a = AFF[club][AFF_I[level]]; return { club, level, city: a[0], name: a[1], id: a[2], full: `${a[0]} ${a[1]}` }; }

  /* ---------- made-up colleges ---------- */
  // prestige: 3 a powerhouse (more scouts, tougher arms), 1 a small school (you're the star, fewer eyes on you)
  const COLLEGES = [
    { id: "CPL", name: "Coastal Plains", nick: "Gulls", a: "#0f4c81", b: "#f2a900", prestige: 3 },
    { id: "RMS", name: "Red Mesa State", nick: "Roadrunners", a: "#9e1b32", b: "#e0b04b", prestige: 3 },
    { id: "LKS", name: "Lakeshore", nick: "Lancers", a: "#00563f", b: "#c4ced4", prestige: 2 },
    { id: "NPU", name: "Northern Pines", nick: "Timberwolves", a: "#1b3a2f", b: "#d4a017", prestige: 2 },
    { id: "GHU", name: "Gulf Harbor", nick: "Herons", a: "#00788c", b: "#f26b38", prestige: 2 },
    { id: "PRT", name: "Prairie Tech", nick: "Twisters", a: "#5b2c83", b: "#f2c14e", prestige: 1 },
    { id: "BRU", name: "Blue Ridge", nick: "Bobcats", a: "#1f3c88", b: "#8ab4e8", prestige: 1 },
    { id: "DVS", name: "Desert Valley State", nick: "Scorpions", a: "#c75b12", b: "#2b2b2b", prestige: 2 },
    { id: "IRC", name: "Iron Range", nick: "Miners", a: "#4a4a4a", b: "#e87722", prestige: 1 },
    { id: "BYS", name: "Bayou State", nick: "Egrets", a: "#2e6b30", b: "#f4e04d", prestige: 3 },
    { id: "CSC", name: "Cascade", nick: "Peaks", a: "#2a6f97", b: "#a3c4bc", prestige: 1 },
    { id: "GFS", name: "Granite Falls State", nick: "Rams", a: "#8b0000", b: "#bfc5cc", prestige: 2 },
  ];
  const COL = Object.fromEntries(COLLEGES.map((c) => [c.id, c]));
  const PRESTIGE = ["", "Small school: you start every game and you're the star, but fewer scouts make the trip", "Solid program: regular scouts and a good schedule", "Powerhouse: scouts at every game and the toughest arms in the country"];

  /* ---------- people ---------- */
  const FIRST = ["Jake", "Marcus", "Tyler", "Luis", "Cody", "Andre", "Ryan", "Diego", "Mason", "Caleb", "Trey", "Nolan", "Eli", "Jalen", "Brett", "Cole", "Rafael", "Owen", "Dante", "Hunter", "Wes", "Mateo", "Grant", "Isaiah", "Kyle", "Bo", "Reid", "Tomas", "Darius", "Gavin"];
  const LAST = ["Kowalski", "Brennan", "Okafor", "Delgado", "Whitfield", "Marsh", "Castellano", "Pruitt", "Lindqvist", "Hale", "Moreau", "Tanaka", "Booker", "Varga", "Ashby", "Quintero", "Fontaine", "Dugan", "Ritter", "Sandoval", "McAllister", "Stroud", "Peralta", "Vance", "Kimura", "Holloway", "Barrios", "Tillman", "Novak", "Crane"];
  const nameOf = (r) => `${pick(r, FIRST)} ${pick(r, LAST)}`;
  const nameAt = (n, seed) => `${FIRST[(n * 7 + seed) % FIRST.length]} ${LAST[(n * 11 + seed * 3) % LAST.length]}`; // a different name for each draft pick
  const clubAt = (pk) => CLUBS[(pk * 7 + 3) % CLUBS.length]; // which club makes each pick on draft night
  const POS = ["C", "1B", "2B", "SS", "3B", "LF", "CF", "RF"];
  const POS_WHO = { C: "catcher", "1B": "first baseman", "2B": "second baseman", SS: "shortstop", "3B": "third baseman", LF: "left fielder", CF: "center fielder", RF: "right fielder" };
  const POS_NAME = { C: "Catcher", "1B": "First base", "2B": "Second base", SS: "Shortstop", "3B": "Third base", LF: "Left field", CF: "Center field", RF: "Right field" };

  /* ---------- ratings: 20 to 80, the scouts' scale. 50 is a big league average ---------- */
  const RATINGS = [
    ["con", "Contact", "Widens your timing window a little"],
    ["pow", "Power", "Adds a little exit velocity on solid contact"],
    ["eye", "Eye", "Forgives a swing aimed a little to the side, and draws more walks"],
    ["spd", "Speed", "Infield hits, steals and extra bases"],
    ["fld", "Fielding", "Keeps you in the lineup"],
    ["clu", "Clutch", "Steadies your timing late in close games"],
    ["dur", "Durability", "Fewer and shorter injuries"],
  ];
  const STYLES = {
    power: { name: "Power", note: "Big swing, big misses", r: { con: 38, pow: 50, eye: 39, spd: 37, fld: 40, clu: 42, dur: 46 } },
    contact: { name: "Contact", note: "Puts the ball in play, gap to gap", r: { con: 50, pow: 35, eye: 46, spd: 42, fld: 43, clu: 42, dur: 44 } },
    speed: { name: "Speed", note: "Slap it and run", r: { con: 45, pow: 33, eye: 41, spd: 56, fld: 46, clu: 40, dur: 42 } },
    balanced: { name: "Balanced", note: "A little of everything", r: { con: 43, pow: 42, eye: 43, spd: 43, fld: 43, clu: 42, dur: 44 } },
  };
  const overall = (r) => Math.round((r.con * 1.3 + r.pow * 1.3 + r.eye * 1.1 + r.spd * 0.6 + r.fld * 0.5 + r.clu * 0.2) / 5);

  /* ---------- pitchers ---------- */
  const ARMS = [
    { kind: "Power arm", mix: { FF: 56, SL: 30, CH: 14 }, dv: 2 },
    { kind: "Sinkerballer", mix: { SI: 50, SL: 24, CH: 26 }, dv: 0 },
    { kind: "Crafty starter", mix: { FF: 34, CT: 22, CU: 24, CH: 20 }, dv: -3 },
    { kind: "Curveball specialist", mix: { FF: 46, CU: 38, CH: 16 }, dv: 0 },
    { kind: "Cutter-slider arm", mix: { CT: 38, FF: 26, SL: 36 }, dv: -1 },
    { kind: "Splitter closer", mix: { FF: 58, SP: 42 }, dv: 2 },
  ];
  function arm(r, level, late) {
    const L = LV[level], a = late ? pick(r, [ARMS[0], ARMS[4], ARMS[5]]) : pick(r, ARMS);
    const velo = clamp(Math.round(L.velo[0] + r() * (L.velo[1] - L.velo[0]) + a.dv + (late ? 1 : 0)), 82, 99);
    return { name: nameOf(r), kind: late ? a.kind.replace("starter", "reliever") : a.kind, mix: a.mix, velo, ph: r() < 0.7 ? "R" : "L" };
  }

  /* ---------- a new career ---------- */
  const YEAR0 = (d) => new Date(d || Date.now()).getFullYear() + 1;
  function newCareer(o, now) {
    const seed = o.seed || Math.floor((now || Date.now()) % 2147483647).toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const r = rnd(seed + "|new"), st = STYLES[o.style] || STYLES.balanced, rat = {}, cap = {};
    for (const [k] of RATINGS) { rat[k] = st.r[k] + Math.round(r() * 4 - 2); cap[k] = clamp(rat[k] + 22 + Math.floor(r() * 14), 50, 80); }
    const car = {
      v: 1, seed, created: now || Date.now(), year: YEAR0(now), age: 20, stage: "college", n: 0,
      p: { name: (o.name || "Rookie").slice(0, 16), num: o.num == null ? 27 : o.num, bats: o.bats || "R", throws: o.throws || "R", pos: o.pos || "SS", town: (o.town || "").slice(0, 24), style: o.style || "balanced",
        nick: (o.nick || "").slice(0, 18), height: clamp(o.height || 73, 66, 79), build: ST.BUILDS[o.build] ? o.build : "athletic", personality: ST.PERSONALITY[o.personality] ? o.personality : "grinder",
        song: ST.SONGS.includes(o.song) ? o.song : ST.SONGS[0], celebrate: ST.CELEBRATIONS.includes(o.celebrate) ? o.celebrate : ST.CELEBRATIONS[0],
        look: Object.assign({ skin: 0, hair: 0, whiskers: null, eyeBlack: true, bat: "ash", gloves: "team", cleats: "black", helmet: "gloss" }, o.look || {}) },
      r: rat, cap, form: 0, trust: 0, college: o.college, club: null, level: "COL", lvGames: 0, goal: null,
      season: null, seasons: [], career: blank(), news: [], pending: [], flags: {}, recent: [], scout: {}, injury: null, training: null,
      draft: null, rival: null, live: null, game: null, log: [],
      fans: 15, chem: 0, cash: 900, perks: {}, trophies: {}, awards: [], seen: {}, cool: {}, scenes: ["recruit"], crew: null, crewInfo: null, proGames: 0, streak: 0, rank: null, bestRank: null,
    };
    // personality and build: small starting nudges
    const pe = car.p.personality;
    if (pe === "showman") { car.fans += 10; rat.clu += 3; car.trust = -1; } else if (pe === "clown") car.chem = 1; else if (pe === "quiet") car.trust = 1;
    if (car.p.build === "lean") { rat.spd += 2; rat.pow -= 1; } else if (car.p.build === "stocky") { rat.pow += 2; rat.spd -= 2; }
    const rr = rnd(seed + "|rival");
    car.rival = { name: nameOf(rr), pos: pick(rr, POS.filter((p) => p !== car.p.pos)), q: 0.45 + rr() * 0.2, level: "COL", club: null, pick: null, stats: blank() };
    startSeason(car);
    if (car.p.nick) news(car, `They've been calling ${car.p.name} "${car.p.nick}" since Little League. It's stuck.`, "fun");
    news(car, `${car.p.name} arrives at ${COL[o.college].name} with a ${st.name.toLowerCase()} bat and a ${POS_WHO[car.p.pos]}'s glove.`, "story");
    if (car.p.town) news(car, `The ${car.p.town} paper will be following every game: "one of our own, chasing the big leagues."`, "home");
    news(car, `Watch out for ${car.rival.name}, a ${POS_WHO[car.rival.pos]} the scouts rank just ahead of you.`, "rival");
    return car;
  }
  function blank() { return { g: 0, pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0 }; }
  function add(a, b) { for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k]; return a; }
  const slash = (s) => { const avg = s.ab ? s.h / s.ab : 0, obp = s.pa ? (s.h + s.bb) / s.pa : 0, slg = s.ab ? (s.h + s.d + 2 * s.t + 3 * s.hr) / s.ab : 0; return { avg, obp, slg, ops: obp + slg }; };
  const f3 = (v) => (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, ""));

  function news(car, t, kind) { car.news.unshift({ t, kind: kind || "", y: car.year, n: car.n }); if (car.news.length > 60) car.news.length = 60; }

  /* ---------- seasons ---------- */
  function teamFor(car, level) {
    if (level === "COL") { const c = COL[car.college]; return { id: c.id, full: `${c.name} ${c.nick}`, city: c.name, name: c.nick }; }
    if (level === "MLB") { const T = root.DingersTeams && root.DingersTeams.byId[car.club]; return { id: car.club, full: T ? `${T.city} ${T.name}`.trim() : car.club, name: T ? T.name : car.club, club: car.club, mlb: true }; }
    return affiliate(car.club, level);
  }
  // the manager, your roommate and the town, at each new stop
  function setCrew(car) {
    const t = teamFor(car, car.level), key = `${car.level}|${t.id}`;
    if (car.crewKey === key) return;
    car.crewKey = key; car.crew = ST.crew(rnd(`${car.seed}|crew|${key}`));
    const T = car.level === "MLB" && root.DingersTeams ? root.DingersTeams.byId[car.club] : null;
    car.crewInfo = T ? { city: T.city || T.name, name: T.name } : { city: t.city, name: t.name };
    car.crewTeam = car.crewInfo.name;
  }
  function startSeason(car) {
    const col = car.level === "COL";
    const feat = col ? SHOWCASE : car.stage === "debut" ? DEBUT_FEAT : SEASON_FEAT;
    car.season = { year: car.year, level: car.level, team: teamFor(car, car.level).full, feat, played: 0, w: 0, l: 0, stats: blank(), byLevel: {}, games: [], showcase: col ? blank() : null, debut: car.stage === "debut" };
    if (car.stage === "debut") car.stage = "minors";
    setCrew(car);
    for (const k of Object.keys(car.perks || {})) if (car.perks[k] === "season") delete car.perks[k]; // season-long help runs out
  }
  // a game's schedule line: who, where, and the at-bats you'll play
  function makeGame(car) {
    const n = car.season.played, r = rnd(`${car.seed}|g|${car.year}|${car.level}|${n}|${car.n}`), lv = car.level;
    let opp;
    if (lv === "COL") { const pool = COLLEGES.filter((c) => c.id !== car.college); const c = pick(r, pool); opp = { id: c.id, full: `${c.name} ${c.nick}`, a: c.a, b: c.b, college: true }; }
    else if (lv === "MLB") { const c = pick(r, CLUBS.filter((c) => c !== car.club)), T = root.DingersTeams && root.DingersTeams.byId[c]; opp = { id: c, full: T ? `${T.city} ${T.name}`.trim() : c, club: c, mlb: true }; }
    else { const c = pick(r, CLUBS.filter((c) => c !== car.club)); opp = Object.assign(affiliate(c, lv), { parent: c }); }
    const home = r() < 0.5;
    // the line score without you: each half inning's runs for both sides
    const inning = () => { const x = r(); return x < 0.7 ? 0 : x < 0.85 ? 1 : x < 0.93 ? 2 : x < 0.97 ? 3 : 4; };
    const line = { us: Array.from({ length: 9 }, inning), them: Array.from({ length: 9 }, inning) };
    // your at-bats: early, middle, late, and one with the game on the line
    const inns = [1 + Math.floor(r() * 2), 3 + Math.floor(r() * 2), 5 + Math.floor(r() * 2), 7 + Math.floor(r() * 3)];
    const starter = arm(r, lv, false), pen = arm(r, lv, true);
    const town = !!car.p.town && !car.season.games.some((g) => g.town) && n === Math.floor(car.season.feat / 2) && lv !== "COL";
    return { n, opp, home, line, inns, arms: [starter, pen], pas: [], i: 0, mine: 0, town, key: `career-${car.seed}-${car.year}-${lv}-${n}-${car.n}` };
  }
  const runsThrough = (a, k) => a.slice(0, k).reduce((x, y) => x + y, 0);
  // the score when you come up in inning k (1 up). Away, you bat first in each inning; home, their half is done
  function scoreAt(g, k) {
    const us = runsThrough(g.line.us, k - 1) + g.pas.reduce((a, p) => a + p.runs, 0), them = runsThrough(g.line.them, g.home ? k : k - 1);
    return { us, them };
  }

  /* ---------- the at-bat you play ---------- */
  // the moment: inning, score, runners and outs, built from the game's line and what you've done so far
  function moment(car, g) {
    const i = g.i, r = rnd(`${g.key}|pa|${i}`);
    let k = g.inns[i], sc0 = scoreAt(g, k);
    if (g.home && k >= 9 && sc0.us > sc0.them) { k = g.inns[i] = 8; sc0 = scoreAt(g, k); } // ahead at home after their ninth: there's no bottom of the ninth
    const late = k >= 7;
    const outs = Math.floor(r() * 3), roll = r();
    let runners = roll < 0.42 ? [0, 0, 0] : roll < 0.62 ? [1, 0, 0] : roll < 0.76 ? [0, 1, 0] : roll < 0.84 ? [1, 1, 0] : roll < 0.9 ? [0, 0, 1] : roll < 0.95 ? [1, 0, 1] : roll < 0.98 ? [0, 1, 1] : [1, 1, 1];
    if (i === 3 && !runners.some(Boolean) && r() < 0.6) runners = [0, 1, 0]; // the big one usually has someone on
    const a = late ? g.arms[1] : g.arms[0], L = LV[car.level];
    const walkOff = g.home && k >= 9 && sc0.us <= sc0.them;
    const bh = car.p.bats === "S" ? (a.ph === "R" ? "L" : "R") : car.p.bats;
    // they've read your scouting report: more of the pitch that gets you out
    const weak = weakness(car), mix = Object.assign({}, a.mix);
    if (weak && mix[weak.t]) mix[weak.t] += 18;
    const diff = sc0.us - sc0.them, state = diff === 0 ? "tied" : diff > 0 ? `up ${diff}` : `down ${-diff}`;
    const on = runners.some(Boolean) ? ["first", "second", "third"].filter((_, j) => runners[j]).join(" and ") : "";
    const sit = `${k > 9 ? "Extra innings" : (g.home ? "Bottom " : "Top ") + ord(k)}, ${state}, ${outs} out${outs === 1 ? "" : "s"}${on ? `, runner${on.includes("and") ? "s" : ""} on ${on}` : ""}`;
    const goal = walkOff ? (diff === 0 ? "One run wins it" : `${-diff} to tie, ${1 - diff} to win`) : runners[2] && outs < 2 ? "Bring him home" : runners[1] || runners[2] ? "Drive in a run" : "Get on base";
    const clutch = late && Math.abs(diff) <= 1;
    const r8 = car.r, boost = { dt: 1 - (r8.con - 50) / 220 - (clutch ? (r8.clu - 50) / 300 : 0), side: 1 - (r8.eye - 50) / 200, ev: (r8.pow - 50) / 9 };
    const sc = {
      key: `${g.key}|${i}`, title: sit, short: `At-bat ${i + 1} of ${PAS}`, goal, inn: k, us: sc0.us, them: sc0.them, outs, runners, count: [0, 0],
      ph: a.ph, velo: a.velo, kind: a.kind, mix, lineup: [bh], startBehind: false, v: S.RULES, park: parkFor(car, g), home: g.home, walkOff, boost, career: true,
      tag: `At-bat ${i + 1} of ${PAS} · ${L.short}`, pitcher: a.name,
      big: clutch && i === 3,
      intro: `${i === 0 ? `Now batting${car.level === "COL" ? "" : ` for the ${teamFor(car, car.level).name || "home team"}`}, number ${car.p.num}, ${car.p.nick ? `${car.p.name.split(/\s+/)[0]} "${car.p.nick}" ${car.p.name.split(/\s+/).slice(1).join(" ")}` : car.p.name}. (Walk-up song: "${car.p.song}".) ` : ""}${clutch && i === 3 ? "BIG MOMENT. The crowd is on its feet. " : ""}${sit}. ${goal}. On the mound: ${a.name}, a ${a.ph === "R" ? "right" : "left"}-handed ${a.kind.toLowerCase()} throwing up to ${a.velo + 1} mph.${weak ? ` The scouting report is out: expect ${S.PITCHES[weak.t].short.toLowerCase()}s.` : ""}`,
    };
    return sc;
  }
  function parkFor(car, g) {
    const P = S.parks && S.parks.PARKS; if (!P) return null;
    const host = g.home ? car.club || car.college : g.opp.parent || g.opp.id; let h = 0; for (const ch of String(host) + car.level) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return P[h % P.length].id;
  }
  const ord = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

  // sim.js's own nextAB and play, with your ratings nudging the swing. The game's score lives in gs; sim.js sees a
  // lead it can never reach unless this at-bat can walk it off (as in Three Innings), so it never ends the game early
  const rules = {
    nextAB(sc, gs) {
      const them = sc.walkOff ? gs.them : FAR;
      const ab = S.nextAB(Object.assign({}, sc, { them }), Object.assign({}, gs, { them }));
      return Object.assign(ab, { them: gs.them, inning: (sc.home ? "B" : "T") + sc.inn, evAdd: sc.boost.ev });
    },
    play(sc, gs, ab, inp) {
      const them = sc.walkOff ? gs.them : FAR, i2 = Object.assign({}, inp);
      if (i2.action === "swing") { i2.dt = Math.round(i2.dt * clamp(sc.boost.dt, 0.8, 1.2)); if (i2.side != null) i2.side *= clamp(sc.boost.side, 0.8, 1.2); }
      const out = S.play(Object.assign({}, sc, { them }), Object.assign({}, gs, { them }), ab, i2);
      const ns = Object.assign({}, out.gs, { them: gs.them });
      ns.over = !!(out.res.paEnd || out.res.walkoff); ns.end = out.res.walkoff ? "win" : null;
      return { res: out.res, pts: out.pts, gs: ns };
    },
  };

  /* ---------- scouting report: what gets you out, from the at-bats you've played ---------- */
  function track(car, log) {
    for (const e of log) {
      const t = e.ab.pitch.t, s = car.scout[t] || (car.scout[t] = { seen: 0, sw: 0, miss: 0, chase: 0, ball: 0, hit: 0 });
      s.seen++; const swung = e.inp.action === "swing";
      if (swung) s.sw++;
      if (e.res.kind === "SW" || e.res.kind === "K") s.miss++;
      if (!S.isStrike(e.ab.pitch)) { s.ball++; if (swung) s.chase++; }
      if (e.res.hit) s.hit++;
    }
  }
  function weakness(car) {
    let best = null;
    for (const [t, s] of Object.entries(car.scout)) {
      if (s.seen < 10) continue;
      const bad = (s.miss + s.chase * 0.7) / s.seen - s.hit / s.seen;
      if (bad > 0.22 && (!best || bad > best.bad)) best = { t, bad, s };
    }
    return best;
  }

  /* ---------- after each at-bat you play ---------- */
  const STAT = { "1B": "h", "2B": "d", "3B": "t", HR: "hr" };
  function paLine(res) {
    const l = blank(); l.pa = 1;
    if (res.kind === "BB") l.bb = 1;
    else if (res.label === "Sacrifice fly") { /* not an at-bat */ }
    else { l.ab = 1; if (res.kind === "K" || res.kind === "KL") l.k = 1; if (res.hit) { l.h = 1; if (STAT[res.kind] !== "h") l[STAT[res.kind]] = 1; } }
    l.rbi = res.runs || 0; if (res.kind === "HR") l.r = 1;
    return l;
  }
  function recordPA(car, sc, gs, log) {
    const g = car.game, res = log[log.length - 1].res, line = paLine(res);
    g.pas.push({ kind: res.kind, label: res.label, banner: res.walkoff ? "Walk-off " + res.banner.toLowerCase() : res.banner, runs: res.runs || 0, dist: res.dist || null, ev: res.ev || null, walkoff: !!res.walkoff, line, inn: sc.inn });
    g.i++; g.mine += res.runs || 0;
    track(car, log);
    car.recent.push(res.hit ? 1 : res.kind === "BB" ? 0.5 : 0); if (car.recent.length > 20) car.recent.shift();
    car.form = clamp(car.form * 0.85 + (res.hit ? (res.kind === "HR" ? 0.35 : 0.22) : res.kind === "BB" ? 0.08 : -0.1), -1, 1);
    for (const k of ["con", "eye"]) grow(car, k, 0.05);
    car.live = null;
    if (res.walkoff) g.walkoff = true;
    if (res.kind === "HR") { const c = car.p.celebrate; g.cele = c; car.fans = clamp(car.fans + 1, 0, 100); }
    return g.pas[g.pas.length - 1];
  }
  // you didn't want to play this at-bat: the sim plays it from your ratings
  function simPA(car, g) {
    const r = rnd(`${g.key}|sim|${g.i}`), o = outcome(car, r), line = simLine(car, o, r), k = g.inns[g.i];
    const runs = line.rbi;
    const sc0 = scoreAt(g, k), walkoff = g.home && k >= 9 && sc0.us <= sc0.them && sc0.us + runs > sc0.them;
    g.pas.push({ kind: o, label: WORD[o], banner: walkoff ? "Walk-off " + WORD[o].toLowerCase() : WORD[o], runs, sim: true, line, inn: k, walkoff });
    g.i++; if (walkoff) g.walkoff = true;
    car.form = clamp(car.form * 0.9, -1, 1);
  }
  const WORD = { "1B": "Single", "2B": "Double", "3B": "Triple", HR: "Home run", BB: "Walk", K: "Strikeout", OUT: "Out" };

  /* ---------- the rest of the game, and the games you don't play ---------- */
  function rates(car, level) {
    const L = LV[level], g = (k) => (car.r[k] - L.par) / 10, f = car.form * 0.6, inj = car.injury && car.injury.through ? 0.85 : 1;
    const K = clamp(0.22 - 0.03 * g("con") - 0.015 * g("eye") - 0.02 * f, 0.08, 0.4);
    const BB = clamp(0.08 + 0.015 * g("eye"), 0.03, 0.18);
    const HR = clamp((0.028 + 0.011 * g("pow") + 0.004 * f) * inj, 0.003, 0.1);
    const T3 = clamp(0.004 + 0.003 * g("spd"), 0, 0.02);
    const D2 = clamp(0.045 + 0.006 * g("pow") + 0.004 * g("con"), 0.02, 0.09);
    const S1 = clamp(0.145 + 0.02 * g("con") + 0.006 * g("spd") + 0.01 * f, 0.08, 0.24);
    return { K, BB, HR, "3B": T3, "2B": D2, "1B": S1 };
  }
  function outcome(car, r, level) {
    const p = rates(car, level || car.level); let x = r();
    for (const k of ["HR", "3B", "2B", "1B", "BB", "K"]) { if (x < p[k]) return k; x -= p[k]; }
    return "OUT";
  }
  function simLine(car, o, r) {
    const l = blank(); l.pa = 1;
    if (o === "BB") l.bb = 1; else { l.ab = 1; if (o === "K") l.k = 1; if (o !== "OUT" && o !== "K") { l.h = 1; if (o !== "1B") l[STAT[o]] = 1; } }
    l.rbi = o === "HR" ? 1 + (r() < 0.4) + (r() < 0.15) : o === "2B" || o === "3B" ? +(r() < 0.45) + (r() < 0.1) : o === "1B" ? +(r() < 0.22) : o === "OUT" ? +(r() < 0.05) : +(r() < 0.03);
    const on = o === "1B" || o === "BB" || o === "2B" || o === "3B";
    if (o === "HR") l.r = 1; else if (on && r() < (o === "3B" ? 0.7 : o === "2B" ? 0.5 : 0.33)) l.r = 1;
    if ((o === "1B" || o === "BB") && car.r.spd > 50 && r() < (car.r.spd - 50) / 120) l.sb = 1;
    return l;
  }
  // simulate whole games you don't play (between featured games). Returns their line
  function simGames(car, n, tag) {
    const tot = blank(); let w = 0;
    for (let i = 0; i < n; i++) {
      const r = rnd(`${car.seed}|bg|${car.year}|${car.level}|${car.season.played}|${car.n}|${tag || ""}|${i}`);
      if (car.injury && car.injury.rest) { car.injury.games--; if (car.injury.games <= 0) healed(car); continue; }
      const g = blank(); g.g = 1;
      const pas = r() < 0.4 ? 5 : 4;
      for (let k = 0; k < pas; k++) add(g, simLine(car, outcome(car, r), r));
      add(tot, g);
      const won = r() < clamp(0.48 + 0.05 * (g.h - 1) + 0.08 * g.hr + 0.02 * car.trust, 0.2, 0.8);
      if (won) w++;
      injuryRoll(car, r);
      if (car.injury && car.injury.through) { car.injury.games--; if (car.injury.games <= 0) healed(car); }
    }
    return { line: tot, w, l: tot.g - w };
  }
  function injuryRoll(car, r) {
    if (car.injury || car.flags.injCD > 0) return;
    if (r() < (80 - car.r.dur) / 3500 * (car.perks && car.perks.nutri ? 0.5 : 1)) {
      const parts = ["wrist", "hamstring", "shoulder", "ankle", "oblique"], part = pick(r, parts), games = 6 + Math.floor(r() * 12);
      car.injury = { part, games, ask: true }; car.flags.injCD = 10;
      car.pending.push({ id: "injury", title: `Sore ${part}`, text: `The trainers say your ${part} needs about ${games} games of rest. You can play through it, but you won't have your full swing.`, choices: [["rest", "Rest it", "Miss the games, come back at full strength"], ["through", "Play through it", "Stay in the lineup, with less pop until it heals"]] });
    }
  }
  function healed(car) { news(car, `${car.p.name} is back to full strength after the ${car.injury.part} trouble.`, "story"); car.injury = null; }

  // the game you played (and the at-bats you let the sim play) are done: the final score, your line, the story
  function finishGame(car) {
    const g = car.game, line = blank(); line.g = 1;
    for (const p of g.pas) add(line, p.line);
    let us = runsThrough(g.line.us, 9) + g.mine + g.pas.filter((p) => p.sim).reduce((a, p) => a + p.runs, 0), them = runsThrough(g.line.them, 9);
    if (g.walkoff) them = Math.min(them, us - 1);
    let extra = 0;
    if (us === them) { const r = rnd(g.key + "|extra"); extra = 10 + Math.floor(r() * 3); if (r() < 0.5 + 0.03 * line.h) us++; else them++; }
    if (us > them && line.rbi > 0 && us - them <= line.rbi && !g.walkoff) g.gwrbi = true;
    const won = us > them;
    car.season.played++; car.season[won ? "w" : "l"]++; car.n++;
    addSeason(car, line, car.level);
    if (car.season.showcase) add(car.season.showcase, line);
    const recap = { opp: g.opp.full, home: g.home, us, them, won, extra, walkoff: !!g.walkoff, line, pas: g.pas, town: g.town, level: car.level, n: car.season.played };
    car.season.games.push({ won, us, them, opp: g.opp.id, h: line.h, ab: line.ab, hr: line.hr, rbi: line.rbi, town: g.town || undefined });
    if (car.injury && car.injury.through) { car.injury.games -= 1; if (car.injury.games <= 0) healed(car); }
    if (car.flags.injCD > 0) car.flags.injCD--;
    car.lvGames++;
    recap.scouts = scoutNote(car, line, recap);
    headline(car, recap);
    if (g.cele && line.hr && !(car.cool.cele > car.n)) { car.cool.cele = car.n + 7; news(car, celeLine(car, g), "fun"); }
    rivalTick(car);
    life(car, recap, line, g);
    story(car, recap);
    car.game = null;
    // between this game and the next: the games you don't play
    if (car.level !== "COL" && car.season.played < car.season.feat) {
      const bg = simGames(car, car.season.debut ? 4 : 6, "gap");
      addSeason(car, bg.line, car.level); car.season.w += bg.w; car.season.l += bg.l; recap.between = bg;
    }
    recap.promo = checkGoal(car);
    car.last = recap;
    return recap;
  }
  function celeLine(car, g) {
    const c = car.p.celebrate, nm = car.p.name;
    return c === "Bat flip" ? `${nm}'s bat flip after the homer traveled an estimated 31 feet. The pitcher watched it the whole way.` :
      c === "Slow trot" ? `${nm}'s home run trot took 28.4 seconds. The pitcher's team timed it. Everyone timed it.` :
      c === "Point to the sky" ? `${nm} pointed to the sky rounding third. ${car.p.town ? `Somewhere in ${car.p.town}, a whole family pointed back.` : "Nice touch."}` :
      c === "Helmet tap" ? `${nm} tapped the helmet crossing home: all business. Old-school scouts approve.` : `${nm} led a full dugout dance after the homer. The manager pretended not to see it.`;
  }
  // the rest of life: money, fans, streaks, trophies, awards, the prospect list, and a choice or a news item now and then
  const SALARY = { COL: 0, A: 26000, "A+": 28000, AA: 31000, AAA: 36000, MLB: 760000 };
  function life(car, g, line, game) {
    const r = rnd(`${car.seed}|life|${car.n}`), lv = car.level, pro = lv !== "COL";
    if (pro) { car.proGames++; car.cash += Math.round(SALARY[lv] / (car.season.debut ? DEBUT_FEAT * 2 : SEASON_FEAT)); }
    car.fans = clamp(car.fans + (line.hr ? 2 : 0) + (line.h >= 3 ? 2 : 0) + (g.walkoff ? 5 : 0) - (line.h === 0 && line.k >= 3 ? 1 : 0), 0, 100);
    car.streak = line.h ? car.streak + 1 : 0;
    if (car.streak === 10 || car.streak === 15 || car.streak === 20) news(car, `${car.p.name} has hit safely in ${car.streak} straight featured games.`, "big");
    // trophies
    const kinds = game.pas.map((p) => p.kind);
    if (pro && line.h) trophy(car, "firstHit"); if (pro && line.hr) trophy(car, "firstHR");
    if (line.h >= 3) trophy(car, "threeHit"); if (line.hr >= 2) trophy(car, "twoHR"); if (g.walkoff) trophy(car, "walkoff");
    if (game.pas.some((p) => p.kind === "HR" && p.runs >= 4)) trophy(car, "slam");
    if (["1B", "2B", "3B", "HR"].every((k) => kinds.includes(k))) { trophy(car, "cycle"); news(car, `THE CYCLE. ${car.p.name} hits for the cycle: single, double, triple and homer in one night.`, "big"); }
    // player of the week: a big stretch over the last three featured games
    const l3 = car.season.games.slice(-3), h3 = l3.reduce((a, x) => a + x.h, 0), hr3 = l3.reduce((a, x) => a + x.hr, 0);
    if (l3.length === 3 && (h3 >= 7 || hr3 >= 3) && !(car.cool.potw > car.n)) { car.cool.potw = car.n + 8; award(car, `${LV[lv].name} Player of the Week`, "potw"); }
    // the All-Star break, halfway through a minor league season
    if (pro && lv !== "MLB" && car.season.played === 10 && !car.season.debut) {
      const s = slash(car.season.byLevel[lv] || blank());
      if (s.ops >= 0.84 || (car.fans >= 70 && s.ops >= 0.76)) { award(car, `${LV[lv].name} All-Star`, "allstar"); car.scenes.push("allstar"); }
    }
    rankUpdate(car);
    ST.afterGame(car, Object.assign({}, line, { walkoff: g.walkoff }), r, helpers(car));
  }
  function trophy(car, id) { if (!car.trophies[id]) { car.trophies[id] = { y: car.year, age: car.age }; const t = ST.TROPHIES.find((x) => x[0] === id); if (t) news(car, `Trophy case: ${t[1]}.`, "trophy"); } }
  function award(car, name, id) { car.awards.push({ y: car.year, name }); if (id) trophy(car, id); news(car, `${car.p.name} is named ${name}.`, "big"); }
  // the prospect list: young, good, high up the ladder, and hitting
  function rankScore(car) { const s = slash(car.season.stats.pa >= 30 ? car.season.stats : car.career); return overall(car.r) + Math.max(0, 25 - car.age) * 1.3 + LV[car.level].i * 2.6 + clamp((s.ops - 0.72) * 30, -6, 8) + (car.draft && car.draft.pick <= 30 ? 2 : 0); }
  function rankUpdate(car) {
    if (car.level === "COL" || car.level === "MLB") return;
    const rk = clamp(Math.round(400 * Math.exp(-(rankScore(car) - 52) / 6)), 1, 999), was = car.rank;
    car.rank = rk; if (car.bestRank == null || rk < car.bestRank) car.bestRank = rk;
    for (const [n, txt] of [[100, "cracks the top 100 prospects"], [50, "is now a top-50 prospect"], [10, "is a top-10 prospect in all of baseball"]])
      if (rk <= n && (was == null || was > n)) news(car, `${car.p.name} ${txt} (No. ${rk}).`, "big");
    if (rk <= 10) trophy(car, "top10");
  }
  // what the story can touch, in small steps
  function helpers(car) {
    const t = car.crewInfo || {};
    return { nm: car.p.name, team: t.name || "club",
      news: (x, k) => news(car, x, k || "story"), fans: (d) => { car.fans = clamp(car.fans + d, 0, 100); }, chem: (d) => { car.chem = clamp(car.chem + d, -3, 3); },
      trust: (d) => { car.trust = clamp(car.trust + d, -3, 3); }, form: (d) => { car.form = clamp(car.form + d, -1, 1); }, bump: (k, d) => bump(car, k, d),
      cash: (d) => { car.cash = Math.max(0, car.cash + d); }, flag: (k) => { car.flags[k] = 1; }, trophy: (id) => trophy(car, id) };
  }
  // the shop
  function buy(car, id) {
    const it = ST.SHOP.find((x) => x.id === id); if (!it || car.cash < it.cost) return false;
    if (it.kind !== "repeat" && car.perks[id]) return false;
    car.cash -= it.cost; if (it.kind !== "repeat") car.perks[id] = it.kind;
    const H = helpers(car), nm = car.p.name;
    if (id === "app") H.bump("eye", 2); if (id === "weights") H.bump("pow", 1); if (id === "chute") H.bump("spd", 1); if (id === "curtains") H.bump("clu", 1);
    if (id === "spread") { H.chem(1); H.news(`${nm} bought the clubhouse a postgame spread. Somebody ate nine ribs. Nobody will say who.`, "fun"); }
    if (id === "truck") { H.fans(3); H.news(`${nm} bought a very shiny truck. Teammates have asked for rides to places that are very close by.`, "fun"); }
    if (id === "porch") { H.fans(6); H.bump("clu", 1); H.news(`${nm} bought the family a new porch${car.p.town ? ` back in ${car.p.town}` : ""}. The neighbors are already sitting on it.`, "home"); }
    if (id === "float") { trophy(car, "float"); H.news(`${nm} has purchased a pool float shaped like a baseball. ${nm} does not have a pool.`, "fun"); }
    if (id === "coach") H.news(`${nm} hired a private hitting coach, who has already filmed 400 swings and said "hmm" about all of them.`, "story");
    if (id === "nutri") H.news(`${nm} hired a nutritionist. The clubhouse cereal stash has been confiscated.`, "fun");
    return true;
  }
  function addSeason(car, line, level) {
    add(car.season.stats, line); add(car.career, line);
    add(car.season.byLevel[level] || (car.season.byLevel[level] = blank()), line);
  }
  function scoutNote(car, line, g) {
    const r = rnd(`${car.seed}|note|${car.n}`), big = line.hr || line.h >= 3 || g.walkoff;
    const who = car.level === "COL" ? pick(r, ["A cross-checker", "Three scouts behind the plate", "A scouting director", "An area scout"]) : pick(r, ["Your hitting coach", "The farm director", "Your manager", "A pro scout"]);
    if (g.walkoff) return `${who}: "That's the at-bat people remember. Ice in the veins."`;
    if (line.hr >= 2) return `${who}: "Two out of the park. The power is real."`;
    if (big) return `${who}: "Barrels all night. Looked like a player who belongs a level up."`;
    if (line.h >= 1 && line.rbi) return `${who}: "Productive night. Drove in runs when it counted."`;
    if (line.bb >= 2) return `${who}: "Good eye. Didn't chase."`;
    if (line.k >= 3) return `${who}: "Swing got long. Too many empty swings tonight."`;
    if (!line.h) return `${who}: "Quiet night. One game doesn't make a player."`;
    return `${who}: "Solid. Nothing flashy."`;
  }
  function headline(car, g) {
    const nm = car.p.name, team = teamFor(car, car.level), L = g.line;
    let t = null;
    if (g.walkoff) t = `WALK-OFF! ${nm} ends it for the ${team.name || team.full}.`;
    else if (L.hr >= 2) t = `${nm} goes deep twice as ${team.full} ${g.won ? "beat" : "fall to"} ${g.opp}.`;
    else if (L.h >= 3) t = `${nm} has ${L.h} hits ${g.won ? "in a win over" : "in a loss to"} ${g.opp}.`;
    else if (L.hr) t = `${nm} homers ${g.won ? "in a win over" : "but " + (team.name || "the club") + " fall to"} ${g.opp}.`;
    if (g.town && car.p.town) news(car, `Hometown night: a busload from ${car.p.town} came out to see ${nm}${L.h ? ` and saw ${L.h} hit${L.h > 1 ? "s" : ""}` : ""}.`, "home");
    if (t) news(car, t, g.walkoff || L.hr ? "big" : "");
  }

  /* ---------- the background story: it changes with what happens ---------- */
  function story(car, g) {
    const R = car.recent, last = car.season.games.slice(-3), r = rnd(`${car.seed}|story|${car.n}`);
    // a slump: no hits in the last ten at-bats you played
    if (R.length >= 10 && R.slice(-10).every((v) => v === 0) && !car.flags.slump) {
      car.flags.slump = 6;
      car.pending.push({ id: "slump", title: "In a slump", text: "Nothing's falling. Your hitting coach wants to shorten your swing. It would cost you some pop, but you'd make more contact.", choices: [["fix", "Rebuild the swing", "Contact up, power down a little"], ["trust", "Trust your swing", "Keep everything. It'll turn around"]] });
    } else if (car.flags.slump) car.flags.slump--;
    // a hot streak: three straight multi-hit games
    if (last.length === 3 && last.every((x) => x.h >= 2) && !car.flags.hotCD) {
      car.flags.hotCD = 5; car.trust = clamp(car.trust + 1, -3, 3);
      news(car, car.level === "COL" ? `${car.p.name} climbs national draft boards after a scorching week.` : `${car.p.name} jumps onto a top-100 prospect list.`, "big");
    } else if (car.flags.hotCD) car.flags.hotCD--;
    // a veteran offers extra work, once in a while
    if (car.level !== "COL" && !car.flags.vet && car.season.played === 6 && r() < 0.7) {
      car.flags.vet = 1;
      const v = nameOf(r);
      car.pending.push({ id: "vet", title: "A veteran's offer", text: `${v}, a 31-year-old who's been up and down a dozen times, offers to take extra early batting practice with you every day.`, choices: [["yes", "Take the extra work", "Your eye gets sharper, but you'll be tired: a little less speed for now"], ["no", "Keep your routine", "Stay fresh. The manager notices you passed"]] });
    }
    // the rival, now and then
    if (car.n % 4 === 2) rivalNews(car, r);
  }
  function resolve(car, id, k) {
    const ev = car.pending.find((e) => e.id === id); if (!ev) return;
    car.pending = car.pending.filter((e) => e !== ev);
    const nm = car.p.name;
    if (ev.story) return ST.resolve(car, ev, k, helpers(car));
    if (id === "slump") { if (k === "fix") { bump(car, "con", 3); bump(car, "pow", -2); car.form = 0; news(car, `${nm} reworks the swing with the hitting coach: shorter, quicker, more contact.`, "story"); } else { car.flags.trusted = 1; bump(car, "clu", 2); news(car, `${nm} on the slump: "I trust my swing. It'll come."`, "story"); } }
    if (id === "vet") { if (k === "yes") { bump(car, "eye", 3); bump(car, "spd", -1); car.trust = clamp(car.trust + 1, -3, 3); news(car, `${nm} has been in the cage at 1 p.m. every day with the club's oldest veteran.`, "story"); } else car.trust = clamp(car.trust - 1, -3, 3); }
    if (id === "injury") { const inj = car.injury; if (!inj) return; inj.ask = false; if (k === "rest") { inj.rest = true; news(car, `${nm} heads to the injured list with a sore ${inj.part}.`, "story"); simGames(car, inj.games + 1, "rest"); } else { inj.through = true; news(car, `${nm} is playing through a sore ${inj.part}.`, "story"); } }
    if (id === "school") { if (k === "stay") backToSchool(car); else declare(car); }
    if (id === "sign") sign(car, k);
  }
  const bump = (car, k, d) => { car.r[k] = clamp(Math.round((car.r[k] + d) * 10) / 10, 20, car.cap[k] + 3); };

  /* ---------- the rival ---------- */
  function rivalTick(car) {
    const v = car.rival, r = rnd(`${car.seed}|rv|${car.n}`);
    const sim = { r: { con: 40 + v.q * 30, pow: 40 + v.q * 30, eye: 40 + v.q * 25, spd: 45, fld: 45, clu: 45, dur: 50 }, form: 0, injury: null, level: v.level };
    for (let i = 0; i < (v.level === "COL" ? 1 : 6); i++) for (let k = 0; k < 4; k++) add(v.stats, simLine(sim, outcome(sim, r, v.level), r));
    v.stats.g += v.level === "COL" ? 1 : 6;
    if (v.level !== "COL" && v.level !== "MLB" && r() < 0.05 + v.q * 0.06) {
      const from = v.level; v.level = nextLevel(v.level); v.stats = blank();
      news(car, `${v.name} is promoted from ${LV[from].name} to ${LV[v.level].name}${LV[v.level].i > LV[car.level].i ? `, a level ahead of ${car.p.name}` : ""}.`, "rival");
      if (v.level === "MLB") news(car, `${v.name} gets the call to the big leagues. ${car.p.name} is still waiting for the call.`, "rival");
    }
    v.q = clamp(v.q + 0.004, 0, 1);
  }
  function rivalNews(car, r) {
    const v = car.rival, s = slash(v.stats);
    if (v.stats.ab < 12) return;
    news(car, `${v.name} is hitting ${f3(s.avg)} with ${v.stats.hr} homer${v.stats.hr === 1 ? "" : "s"}${v.club ? ` for the ${v.level === "MLB" ? teamFor({ club: v.club }, "MLB").full : affiliate(v.club, v.level).full}` : ""}. ${LV[v.level].i > LV[car.level].i ? "Ahead of you, for now." : LV[v.level].i < LV[car.level].i ? "You've passed him." : "Neck and neck."}`, "rival");
  }

  /* ---------- training, between games ---------- */
  const TRAIN = [["con", "Contact", "Cage work on timing"], ["pow", "Power", "Weight room and launch-angle work"], ["eye", "Eye", "Video and pitch recognition"], ["spd", "Speed", "Sprints and baserunning"], ["fld", "Fielding", "Ground balls and footwork"], ["rest", "Rest", "Recover: helps you heal and shake a cold streak"]];
  const ageF = (a) => (a <= 23 ? 1 : a <= 26 ? 0.75 : a <= 29 ? 0.4 : 0.15);
  function grow(car, k, base) {
    const room = clamp((car.cap[k] - car.r[k]) / 20, 0, 1), staff = 1 + (car.draft && car.draft.bonus ? Math.min(0.25, car.draft.bonus / 4e7) : 0);
    const d = base * ageF(car.age) * (0.35 + room) * staff * (car.p.personality === "grinder" ? 1.15 : 1) * (car.perks && car.perks.coach ? 1.25 : 1);
    car.r[k] = clamp(Math.round((car.r[k] + d) * 100) / 100, 20, car.cap[k]);
    return d;
  }
  function train(car, k) {
    car.training = k;
    if (k === "rest") { car.form = clamp(car.form + 0.15, -1, 1); if (car.injury) { car.injury.games -= 2; if (car.injury.games <= 0) healed(car); } return 0; }
    return grow(car, k, 1.1);
  }

  /* ---------- the end of a showcase: stay in school or turn pro ---------- */
  function draftScore(car) {
    const sc = car.season.showcase, s = slash(sc), col = COL[car.college];
    const perf = clamp((s.ops - 0.55) / 0.75, 0, 1), rat = clamp((overall(car.r) - 34) / 22, 0, 1);
    const ageCut = car.age >= 22 ? 0.06 : 0;
    return clamp(perf * 0.4 + rat * 0.52 + col.prestige * 0.025 + car.trust * 0.01 + (car.flags.met ? 0.01 : 0) + (car.awards.some((a) => a.y === car.year && /All-American/.test(a.name)) ? 0.03 : 0) - ageCut, 0, 1);
  }
  const pickOf = (score) => 1 + Math.floor(Math.pow(1 - score, 1.7) * 599);
  const roundOf = (pk) => Math.ceil(pk / 30);
  function projection(car) { const pk = pickOf(draftScore(car)); return { pick: pk, round: roundOf(pk), lo: Math.max(1, Math.round(pk * 0.75)), hi: Math.round(pk * 1.3) + 3 }; }
  function endShowcase(car) {
    const sc = slash(car.season.showcase);
    if (sc.ops >= 1 && !car.awards.some((a) => a.y === car.year && /All-American/.test(a.name))) award(car, "a college All-American", "aa");
    const pr = projection(car), canStay = car.age < 21;
    car.stage = "decide";
    car.pending.push({ id: "school", title: "Stay or go", text: `The scouts have seen your showcase. Projection: ${roundWord(pr.round)} (somewhere around pick ${pr.lo} to ${pr.hi}).${canStay ? " Go back for your senior year and showcase again with a year of growth, but seniors get smaller signing bonuses." : " This was your last college season: it's time to turn pro."}`, choices: canStay ? [["go", "Enter the draft", `Turn pro now, around round ${pr.round}`], ["stay", "Go back to school", "One more year, one more showcase"]] : [["go", "Enter the draft", `Turn pro now, around round ${pr.round}`]] });
    car.proj = pr;
  }
  const roundWord = (n) => (n === 1 ? "first round" : `round ${n}`);
  function backToSchool(car) {
    car.seasons.push(seasonRow(car));
    car.year++; car.age++; offseason(car);
    news(car, `${car.p.name} returns to ${COL[car.college].name} for a senior season. "Unfinished business."`, "story");
    car.stage = "college"; car.lvGames = 0; startSeason(car);
  }
  function declare(car) {
    const pk = pickOf(draftScore(car)), r = rnd(car.seed + "|draft|" + car.year);
    // the rival goes near you: just ahead if he's better, just behind if not
    const rp = clamp(pk + Math.round((0.55 - car.rival.q) * 80 + (r() - 0.5) * 20), 1, 600);
    car.rival.pick = rp === pk ? pk + 1 : rp; car.rival.club = clubAt(car.rival.pick);
    car.draft = { pick: pk, round: roundOf(pk), year: car.year, club: null, bonus: 0, senior: car.age >= 21 };
    car.stage = "draft";
  }
  // the bonus for a pick: about the slot value, smaller for a senior
  function slot(pk, senior) { const v = pk <= 315 ? Math.max(150000, 9.8e6 * Math.exp(-(pk - 1) / 26)) : 150000; return Math.round(v * (senior ? 0.55 : 1) / 5000) * 5000; }
  // you choose the club that takes you, at your pick
  function drafted(car, club) {
    const d = car.draft, r = rnd(car.seed + "|club|" + club);
    d.club = club; d.offer = slot(d.pick, d.senior);
    car.club = club;
    if (car.rival.club === club) car.rival.club = pick(r, CLUBS.filter((c) => c !== club)); // your rival never ends up your teammate
    car.stage = "sign"; car.scenes.push({ id: "draft" });
    car.pending.push({ id: "sign", title: "Contract talks", text: `The club offers a signing bonus of ${money(d.offer)}. A bigger bonus pays for better coaching. You can sign, or hold out for more and risk souring things.`, choices: [["sign", "Sign it", `Take ${money(d.offer)}`], ["hold", "Hold out", "Maybe 20% more. Maybe less, and a frosty start"]] });
  }
  function sign(car, k) {
    const d = car.draft, r = rnd(car.seed + "|hold");
    if (k === "hold") { if (r() < 0.55) { d.bonus = Math.round(d.offer * 1.2 / 5000) * 5000; news(car, `${car.p.name}'s hold-out pays off: ${money(d.bonus)} to sign.`, "story"); } else { d.bonus = Math.round(d.offer * 0.92 / 5000) * 5000; car.trust = clamp(car.trust - 1, -3, 3); news(car, `${car.p.name} signs for ${money(d.bonus)} after a tense standoff. The front office won't forget it.`, "story"); } }
    else { d.bonus = d.offer; car.trust = clamp(car.trust + 1, -3, 3); news(car, `${car.p.name} signs right away for ${money(d.bonus)}. "I just want to play."`, "story"); }
    // the money: the agent takes 5%, taxes take about a third
    const net = Math.round(d.bonus * 0.95 * 0.63 / 100) * 100; car.cash += net;
    news(car, `After the agent and the taxes, ${money(net)} lands in ${car.p.name}'s bank account. First purchase: ${net >= 1e6 ? "a car that beeps when it's happy" : net >= 3e5 ? "a nice mattress" : "a nicer pillow"}.`, "fun");
    if (d.round === 1) trophy(car, "first"); if (k === "hold" && d.bonus > d.offer) trophy(car, "holdout");
    // where you start: a top pick skips the low levels and gets a patient club
    const start = d.pick <= 5 && overall(car.r) >= 47 ? "AA" : d.pick <= 45 ? "A+" : "A";
    car.trust = clamp(car.trust + (d.pick <= 30 ? 1 : d.pick > 300 ? -1 : 0), -3, 3);
    car.seasons.push(seasonRow(car));
    car.level = start; car.lvGames = 0; car.stage = "debut"; car.rival.level = d.pick < car.rival.pick && start !== "A" ? "A" : start;
    car.goal = goalFor(car);
    startSeason(car); car.scenes.push({ id: "bus" });
    news(car, `${car.p.name} reports to the ${affiliate(car.club, start).full} (${LV[start].name}) to begin a pro career.`, "big");
  }
  const money = (v) => (v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, "")} million` : `$${Math.round(v / 1000)},000`);

  /* ---------- promotions ---------- */
  const TARGET = { A: 0.76, "A+": 0.77, AA: 0.785, AAA: 0.81 };
  function goalFor(car) {
    if (car.level === "MLB" || car.level === "COL") return null;
    const ops = Math.round((TARGET[car.level] - car.trust * 0.015) * 1000) / 1000, games = car.trust >= 2 ? 9 : car.trust <= -1 ? 14 : 12; // featured games at the level before the farm director decides
    return { ops, games, start: car.lvGames, base: Object.assign({}, car.season.byLevel[car.level] || blank()), gate: LV[nextLevel(car.level)].par - 8 };
  }
  // stats at this level since the goal was set
  function goalStats(car) { const now = car.season.byLevel[car.level] || blank(), b = car.goal.base, d = blank(); for (const k of Object.keys(d)) d[k] = (now[k] || 0) - (b[k] || 0); return d; }
  function checkGoal(car) {
    const G = car.goal; if (!G) return null;
    if (car.lvGames - G.start < G.games) return null;
    const s = slash(goalStats(car)), ok = s.ops >= G.ops && overall(car.r) >= G.gate;
    if (ok) {
      const from = car.level; car.level = nextLevel(from); car.lvGames = 0;
      car.season.level = car.level; car.season.team = teamFor(car, car.level).full;
      if (car.level === "MLB") { car.stage = "callup"; car.goal = null; trophy(car, "show"); news(car, `THE CALL. ${car.p.name} is headed to the big leagues.`, "big"); return { to: "MLB", from }; }
      car.goal = goalFor(car); setCrew(car); car.scenes.push({ id: "promo", from, to: car.level });
      news(car, `${car.p.name} is promoted to the ${affiliate(car.club, car.level).full} (${LV[car.level].name}).`, "big");
      return { to: car.level, from };
    }
    car.goal = goalFor(car);
    news(car, overall(car.r) < G.gate ? `The farm director: "The numbers are there. The tools need another step." ${car.p.name} stays put for now.` : `${car.p.name} falls short of the farm director's mark (${f3(s.ops)} OPS against ${f3(G.ops)}) and stays in ${LV[car.level].name}.`, "story");
    return { stay: true, ops: s.ops, need: G.ops };
  }

  /* ---------- the end of a minor league season ---------- */
  function seasonRow(car) { return { year: car.year, age: car.age, level: car.season.level, team: car.season.team, w: car.season.w, l: car.season.l, stats: car.season.stats, byLevel: car.season.byLevel }; }
  function offseason(car) {
    for (const [k] of RATINGS) if (k !== "dur") { const d = (1.2 + rnd(car.seed + "|off|" + car.year + k)() * 1.6) * ageF(car.age); car.r[k] = clamp(Math.round((car.r[k] + d * clamp((car.cap[k] - car.r[k]) / 10, 0, 1)) * 100) / 100, 20, car.cap[k]); }
    car.form = 0; car.flags = { injCD: 0, gerald: car.flags.gerald, met: car.flags.met }; car.injury = null; car.recent = [];
  }
  function endSeason(car) {
    // awards: the league's best, the best rookie, and the round numbers
    const lvs = Object.entries(car.season.byLevel).filter(([, x]) => x.pa >= 120).sort((a, b) => b[1].pa - a[1].pa);
    if (lvs.length) { const [lv, x] = lvs[0], o = slash(x);
      if (o.ops >= 0.95) award(car, `${LV[lv].name} MVP`, "mvp");
      else if (car.season.debut && o.ops >= 0.84) award(car, `${LV[lv].name} Rookie of the Year`, "roy"); }
    if (car.season.stats.hr >= 20) trophy(car, "hr20");
    if (car.season.stats.ab >= 300 && slash(car.season.stats).avg >= 0.3) trophy(car, "avg300");
    if (car.flags.gerald) news(car, "Gerald the infield gopher has been spotted wearing a tiny cap. He is wintering well.", "fun");
    car.seasons.push(seasonRow(car));
    const s = slash(car.season.stats);
    news(car, `Season over: ${car.p.name} hit ${f3(s.avg)} with ${car.season.stats.hr} homers and ${car.season.stats.rbi} RBI.`, "story");
    car.year++; car.age++; offseason(car);
    car.lvGames = Math.min(car.lvGames, 0); car.goal = goalFor(car);
    startSeason(car);
    news(car, `Spring training: ${car.p.name} opens the ${car.year} season with the ${car.season.team}.`, "story");
  }

  // what's next on the career's path: a featured game, a choice, the draft, the call-up
  function next(car) {
    if (car.scenes && car.scenes.length) return { k: "scene", sc: typeof car.scenes[0] === "string" ? { id: car.scenes[0] } : car.scenes[0] };
    if (car.pending.length) return { k: "choice", ev: car.pending[0] };
    if (car.stage === "draft") return { k: "draft" };
    if (car.stage === "callup") return { k: "callup" };
    if (car.stage === "done") return { k: "done" };
    if (car.game) return { k: "game" };
    if (car.season.played >= car.season.feat) return { k: car.level === "COL" ? "showcaseEnd" : "seasonEnd" };
    return { k: "schedule" };
  }
  function startGame(car) { if (!car.game) car.game = makeGame(car); return car.game; }
  // the call-up: one game, one at-bat. Stage one ends with it
  function startDebut(car) {
    car.stage = "debutAB"; car.level = "MLB"; car.season.level = "MLB"; car.season.team = car.club;
    setCrew(car);
    const g = makeGame(car); g.inns = [7, 7, 7, 7]; g.debut = true; g.i = 0; car.game = g; return g;
  }
  function finishDebut(car) { const g = car.game, p = g.pas[0]; add(car.career, p.line); add(car.season.stats, p.line); car.debut = { kind: p.kind, banner: p.banner, dist: p.dist, opp: g.opp.full, year: car.year }; car.game = null; car.stage = "done"; if (p.line.h) trophy(car, "debutHit"); car.fans = clamp(car.fans + 10, 0, 100); news(car, `${car.p.name}'s first big league at-bat: ${p.banner.toLowerCase()}${p.dist && p.kind === "HR" ? `, ${p.dist} feet` : ""}.`, "big"); }

  // a career saved before the story and extras: fill in what it's missing
  function migrate(car) {
    const d = { fans: 15, chem: 0, cash: 900, perks: {}, trophies: {}, awards: [], seen: {}, cool: {}, scenes: [], proGames: 0, streak: 0, rank: null, bestRank: null };
    for (const k of Object.keys(d)) if (car[k] == null) car[k] = d[k];
    car.p = Object.assign({ throws: "R", nick: "", height: 73, build: "athletic", personality: "grinder", song: ST.SONGS[0], celebrate: ST.CELEBRATIONS[0] }, car.p);
    car.p.look = Object.assign({ skin: 0, hair: 0, whiskers: null, eyeBlack: true, bat: "ash", gloves: "team", cleats: "black", helmet: "gloss" }, car.p.look || {});
    if (!car.crew && car.season) setCrew(car);
    return car;
  }
  /* ---------- backup code: the whole career, to move to another device ---------- */
  function exportCode(car) { const s = JSON.stringify(car); let b = ""; const u = new TextEncoder().encode(s); for (let i = 0; i < u.length; i++) b += String.fromCharCode(u[i]); return "DGC1." + btoa(b); }
  function importCode(code) {
    const m = /^DGC1\.([A-Za-z0-9+/=\s]+)$/.exec(String(code || "").trim()); if (!m) return null;
    try { const b = atob(m[1].replace(/\s+/g, "")), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const c = JSON.parse(new TextDecoder().decode(u)); return c && c.v === 1 && c.p && c.r ? c : null; } catch (e) { return null; }
  }

  const api = { LEVELS, LV, AFF, CLUBS, COLLEGES, COL, PRESTIGE, POS, POS_NAME, RATINGS, STYLES, TRAIN, SHOWCASE, PAS, SEASON_FEAT, newCareer, migrate, setCrew, buy, trophy, rankScore, SALARY, nameAt, clubAt, overall, slash, f3, blank, affiliate, teamFor, startGame, moment, rules, recordPA, simPA, finishGame, train, resolve, next, endShowcase, endSeason, drafted, projection, roundWord, money, weakness, goalStats, startDebut, finishDebut, exportCode, importCode, simGames, rates, scoreAt, ord };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersCareer = api;
})(typeof self !== "undefined" ? self : this);
