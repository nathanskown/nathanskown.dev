/* Dingers: Career mode. College showcase, the draft, rookie ball to Triple-A, the call-up, big league seasons, the
   playoffs, contracts, trades, free agency, aging, retirement and the Hall of Fame.
   Pure rules, no screens (career-ui.js draws them). Every at-bat you play goes through sim.js, the same rules as the
   rest of the game; this file only sets up the moment, and simulates the games and at-bats you don't play. Nothing here touches the daily challenge, its streaks or
   the leaderboards, and the new development ratings (career-life.js) never reach the swing.

   Helpers in their own files: career-world.js (the league, standings, playoffs), career-life.js (people, the Dingers
   Network, the feed, daily goals, the shop, sponsors, contracts, the scrapbook, the Hall of Fame), career-story.js and
   career-events.js (story choices). Saved on this device under its own key ("dingers.career.v1"); the save itself
   carries a version (v), and migrate() brings older saves up to date. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js");
  const ST = need("DingersCareerStory", "./career-story.js");
  need("DingersCareerEvents", "./career-events.js");
  const W = need("DingersCareerWorld", "./career-world.js");
  const L = need("DingersCareerLife", "./career-life.js");
  const X = need("DingersCrossroads", "./career-crossroads.js"); // the big decisions (career-crossroads.js)
  const DEEP = need("DingersCareerDeep", "./career-deep.js"), FANS = need("DingersCareerFans", "./career-fans.js"), ARC = need("DingersCareerArcs", "./career-arcs.js"), TALE = need("DingersCareerTales", "./career-tales.js"), TIES = need("DingersCareerTies", "./career-ties.js"), DEAL = need("DingersCareerDeals", "./career-deals.js"); // stories, people, sponsors, milestones and goals
  const Y = need("DingersCareerPlays", "./career-plays.js"); // live plays on the bases and in the field, round numbers, the season film
  const J=need("DingersJourney","./career-journey.js"), PIT=need("DingersPitching","./pitching.js");
  const VERSION = 5, READS = Array.from({ length: VERSION }, (_, i) => i + 1); // every version ever saved can still be opened: never shorten this
  const FAR = 99; // a lead sim.js can never reach: an at-bat that can't end the game (see innings.js)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (seed) => S.rng("dingers-career|" + seed);
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const TMS = () => root.DingersTeams || null;

  /* ---------- the ladder ---------- */
  // par: the rating a regular at that level has. velo: what the pitchers throw
  const LEVELS = [
    { id: "COL", name: "College", short: "College", par: 40, velo: [86, 90] },
    { id: "R", name: "Rookie ball", short: "Rookie", par: 42, velo: [87, 91] },
    { id: "A", name: "Single-A", short: "Single-A", par: 44, velo: [88, 92] },
    { id: "A+", name: "High-A", short: "High-A", par: 48, velo: [90, 93] },
    { id: "AA", name: "Double-A", short: "Double-A", par: 52, velo: [91, 94] },
    { id: "AAA", name: "Triple-A", short: "Triple-A", par: 56, velo: [92, 95] },
    { id: "MLB", name: "Major Leagues", short: "Majors", par: 60, velo: [93, 97] },
  ];
  const LV = Object.fromEntries(LEVELS.map((l, i) => [l.id, Object.assign({ i }, l)]));
  const nextLevel = (id) => (LV[id].i + 1 < LEVELS.length ? LEVELS[LV[id].i + 1].id : id);
  const prevLevel = (id) => LEVELS[Math.max(1, LV[id].i - 1)].id;
  const SHOWCASE = 3, PAS = 4;
  const SEASON_FEAT = W.PLAN.A.feat, MLB_FEAT = W.PLAN.MLB.feat, DEBUT_FEAT = 10;

  /* ---------- the real minor league affiliates, by big league club (2026 season). Names only: no logos ---------- */
  // [Triple-A, Double-A, High-A, Single-A]: [city, nickname, short id]. Rookie ball is the club's complex league team
  // city, name, the key saves use (never change it), and what a scoreboard shows when a club has moved or been renamed since
  const AFF = {
    ARI: [["Reno", "Aces", "REN"], ["Amarillo", "Sod Poodles", "AMA"], ["Hillsboro", "Hops", "HIL"], ["Visalia", "Rawhide", "VIS"]],
    ATL: [["Gwinnett", "Stripers", "GWN"], ["Columbus", "Clingstones", "CLB"], ["Rome", "Emperors", "ROM"], ["Augusta", "GreenJackets", "AUG"]],
    BAL: [["Norfolk", "Tides", "NOR"], ["Chesapeake", "Baysox", "CHE"], ["Frederick", "Keys", "ABD", "FRK"], ["Delmarva", "Shorebirds", "DEL"]],
    BOS: [["Worcester", "Red Sox", "WOR"], ["Portland", "Sea Dogs", "POR"], ["Greenville", "Drive", "GVL"], ["Salem", "RidgeYaks", "SAL"]],
    CHC: [["Iowa", "Cubs", "IOW"], ["Knoxville", "Smokies", "KNX"], ["South Bend", "Cubs", "SB"], ["Myrtle Beach", "Pelicans", "MB"]],
    CWS: [["Charlotte", "Knights", "CLT"], ["Birmingham", "Barons", "BIR"], ["Winston-Salem", "Dash", "WS"], ["Kannapolis", "Cannon Ballers", "KAN"]],
    CIN: [["Louisville", "Bats", "LOU"], ["Chattanooga", "Lookouts", "CHA"], ["Dayton", "Dragons", "DAY"], ["Daytona", "Tortugas", "DBT"]],
    CLE: [["Columbus", "Clippers", "CLP"], ["Akron", "RubberDucks", "AKR"], ["Lake County", "Captains", "LC"], ["Lynchburg", "Hillcats", "LYN"]],
    COL: [["Albuquerque", "Isotopes", "ABQ"], ["Hartford", "Yard Goats", "HFD"], ["Spokane", "Indians", "SPO"], ["Fresno", "Grizzlies", "FRE"]],
    DET: [["Toledo", "Mud Hens", "TOL"], ["Erie", "SeaWolves", "ERI"], ["West Michigan", "Whitecaps", "WM"], ["Lakeland", "Flying Tigers", "LAK"]],
    HOU: [["Sugar Land", "Space Cowboys", "SL"], ["Corpus Christi", "Hooks", "CC"], ["Asheville", "Tourists", "ASH"], ["Fayetteville", "Woodpeckers", "FAY"]],
    KC: [["Omaha", "Storm Chasers", "OMA"], ["Northwest Arkansas", "Naturals", "NWA"], ["Quad Cities", "River Bandits", "QC"], ["Columbia", "Fireflies", "CFF"]],
    LAA: [["Salt Lake", "Bees", "SLC"], ["Rocket City", "Trash Pandas", "RC"], ["Tri-City", "Dust Devils", "TRI"], ["Rancho Cucamonga", "Quakes", "IE", "RCQ"]],
    LAD: [["Oklahoma City", "Comets", "OKC"], ["Tulsa", "Drillers", "TUL"], ["Great Lakes", "Loons", "GL"], ["Ontario", "Tower Buzzers", "RCQ", "ONT"]],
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
    SEA: [["Tacoma", "Rainiers", "TAC"], ["Arkansas", "Travelers", "ARK"], ["Everett", "AquaSox", "EVE"], ["Inland Empire", "66ers", "MOD", "IE"]],
    STL: [["Memphis", "Redbirds", "MEM"], ["Springfield", "Cardinals", "SPR"], ["Peoria", "Chiefs", "PEO"], ["Palm Beach", "Cardinals", "PB"]],
    TB: [["Durham", "Bulls", "DUR"], ["Montgomery", "Biscuits", "MGM"], ["Bowling Green", "Hot Rods", "BG"], ["Charleston", "RiverDogs", "CHS"]],
    TEX: [["Round Rock", "Express", "RR"], ["Frisco", "RoughRiders", "FRI"], ["Hub City", "Spartanburgers", "HKY", "HUB"], ["Hickory", "Crawdads", "DE", "HKY"]],
    TOR: [["Buffalo", "Bisons", "BUF"], ["New Hampshire", "Fisher Cats", "NH"], ["Vancouver", "Canadians", "VAN"], ["Dunedin", "Blue Jays", "DUN"]],
    WSH: [["Rochester", "Red Wings", "ROC"], ["Harrisburg", "Senators", "HBG"], ["Wilmington", "Blue Rocks", "WIL"], ["Fredericksburg", "Nationals", "FXB"]],
  };
  const CLUBS = Object.keys(AFF);
  const TAG = {}; for (const rows of Object.values(AFF)) for (const a of rows) if (a[3]) TAG[a[2]] = a[3];
  const tagOf = (id) => TAG[id] || id; // a saved team key, as a scoreboard shows it
  const AFF_I = { AAA: 0, AA: 1, "A+": 2, A: 3 };
  const clubName = (club) => { const T = TMS() && TMS().byId[club]; return T ? T.name : club; };
  function affiliate(club, level) {
    if (level === "R") { const cx = W.complexOf(club), nm = clubName(club); return { club, level, city: cx, name: nm, id: `${cx[0]}${club}`, tag: club, full: `${cx} ${nm}`, complex: true }; } // tag: what a scoreboard shows (STL, not FSTL); id stays the key in saves
    const a = AFF[club][AFF_I[level]]; return { club, level, city: a[0], name: a[1], id: a[2], tag: a[3], full: `${a[0]} ${a[1]}` };
  }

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
  const LAST = ["Kowalski", "Brennan", "Okafor", "Delgado", "Whitfield", "Marsh", "Castellano", "Pruitt", "Lindqvist", "Hale", "Moreau", "Tanaka", "Booker", "Varga", "Ashby", "Quintero", "Fontaine", "Dugan", "Ritter", "Sandoval", "McAllister", "Stroud", "Peralta", "Vance", "Kimura", "Holloway", "Barrios", "Tillman", "Novak", "Crane", "Ellsworth", "Delacroix", "Cuthbert", "Bramblett", "Abernathy", "Zielinski", "Yarbrough", "Wexler", "Vasquez", "Underhill", "Tolliver", "Redfield", "Quarles", "Pemberton", "Brightwater", "Coldiron", "Dabney", "Easterly", "Foxworth", "Arceneaux", "Bellweather", "Castaneda", "Dunleavy", "Etheridge", "Galbraith", "Hollister", "Iwasaki", "Jaramillo", "Kettering", "Lacombe", "Mansfield", "Nakamura", "Ostrowski", "Pacheco", "Rasmussen", "Sorensen", "Thackeray", "Urquhart", "Valentin", "Winslow", "Yablonski", "Abernethy", "Bancroft", "Coughlin", "Driscoll", "Esposito", "Fenwick", "Gallardo", "Hargrove", "Ibarra", "Jessup", "Kincaid", "Lockhart", "Medeiros", "Northcutt"];
  const nameOf = (r) => `${pick(r, FIRST)} ${pick(r, LAST)}`;
  const nameAt = (n, seed) => `${FIRST[(n * 7 + seed) % FIRST.length]} ${LAST[(n * 11 + seed * 3) % LAST.length]}`; // a different name for each draft pick
  const clubAt = (pk) => CLUBS[(pk * 7 + 3) % CLUBS.length]; // which club makes each pick on draft night
  const POS = ["C", "1B", "2B", "SS", "3B", "LF", "CF", "RF"];
  const POS_WHO = { C: "catcher", "1B": "first baseman", "2B": "second baseman", SS: "shortstop", "3B": "third baseman", LF: "left fielder", CF: "center fielder", RF: "right fielder" };
  const POS_NAME = { C: "Catcher", "1B": "First base", "2B": "Second base", SS: "Shortstop", "3B": "Third base", LF: "Left field", CF: "Center field", RF: "Right field" };

  /* ---------- tools: 20 to 80, the scouts' scale. 50 is a big league average ---------- */
  // Scouting tools affect progression and simulation only.
  const RATINGS = [
    ["con", "Contact", "More hits in simulated games"],
    ["pow", "Power", "More extra-base hits in simulated games"],
    ["eye", "Eye", "More walks in simulated games"],
    ["spd", "Speed", "Infield hits, steals and extra bases"],
    ["fld", "Fielding", "Defensive profile"],
    ["clu", "Clutch", "Counts toward your scouting grade"],
    ["dur", "Durability", "Fewer and shorter injuries"],
  ];
  const STYLES = {
    power: { name: "Power", note: "Big swing, big misses", r: { con: 38, pow: 50, eye: 39, spd: 37, fld: 40, clu: 42, dur: 46 } },
    contact: { name: "Contact", note: "Puts the ball in play, gap to gap", r: { con: 50, pow: 35, eye: 46, spd: 42, fld: 43, clu: 42, dur: 44 } },
    speed: { name: "Speed", note: "Slap it and run", r: { con: 45, pow: 33, eye: 41, spd: 56, fld: 46, clu: 40, dur: 42 } },
    balanced: { name: "Balanced", note: "A little of everything", r: { con: 43, pow: 42, eye: 43, spd: 43, fld: 43, clu: 42, dur: 44 } },
  };
  const overall = (r) => Math.round((r.con * 1.3 + r.pow * 1.3 + r.eye * 1.1 + r.spd * 0.6 + r.fld * 0.5 + r.clu * 0.2) / 5);
  const ovr = (car) => L.devOverall(car); // what the scouts, the farm director and the agents go by

  /* ---------- pitchers ---------- */
  const ARMS = [
    { kind: "Power arm", mix: { FF: 56, SL: 30, CH: 14 }, dv: 2 },
    { kind: "Sinkerballer", mix: { SI: 50, SL: 24, CH: 26 }, dv: 0 },
    { kind: "Crafty starter", mix: { FF: 34, CT: 22, CU: 24, CH: 20 }, dv: -3 },
    { kind: "Curveball specialist", mix: { FF: 46, CU: 38, CH: 16 }, dv: 0 },
    { kind: "Cutter-slider arm", mix: { CT: 38, FF: 26, SL: 36 }, dv: -1 },
    { kind: "Splitter closer", mix: { FF: 58, SP: 42 }, dv: 2 },
  ];
  // a surname nobody in this career already has (rivals, old colleagues, the manager): no three Laramies in one career
  const surname = (n) => String(n || "").split(" ").slice(-1)[0];
  function taken(car) { const t = new Set(); for (const f of (car.foes || []).concat(car.folk || [])) t.add(surname(f.name)); for (const v of Object.values(car.crew || {})) if (typeof v === "string") t.add(surname(v)); return t; }
  function arm(r, level, late, avoid, firsts) {
    const Lv = LV[level], a = late ? pick(r, [ARMS[0], ARMS[4], ARMS[5]]) : pick(r, ARMS.slice(0, 5)); // a closer never starts
    const velo = clamp(Math.round(Lv.velo[0] + r() * (Lv.velo[1] - Lv.velo[0]) + a.dv + (late ? 1 : 0)), 82, 99);
    let name = nameOf(r); const again = rnd(`${name}|${velo}|name`); // a new name comes from its own dice, so who you know never changes the pitching you see
    for (let t = 0; t < 8 && ((avoid && avoid.has(surname(name))) || (firsts && firsts.has(name.split(" ")[0]))); t++) name = nameOf(again); // no two recent opponents share a first name
    return { name, kind: late ? a.kind.replace("starter", "reliever") : a.kind, mix: a.mix, velo, ph: r() < 0.7 ? "R" : "L" };
  }
  // your rival pitcher, at your level: the same arm he's always had, a tick faster each step up
  function aceRoom(car, lv) {
    const gs = car.season.games, last = gs[gs.length - 1];
    if (last && last.ace) return false;
    return gs.filter((x) => x.ace && x.lv === lv && !x.post).length < (lv === "MLB" ? 2 : 3);
  }
  function aceArm(car) { const a = L.people(car).ace, Lv = LV[car.level]; return { name: a.name, kind: a.kind === "Splitter closer" ? "Splitter specialist" : a.kind, mix: L.ARM_MIX[a.kind] || ARMS[0].mix, velo: clamp(Math.max(a.velo, Lv.velo[0] + 1), 84, 99), ph: a.ph, ace: true }; }

  /* ---------- a new career ---------- */
  const YEAR0 = (d) => new Date(d || Date.now()).getFullYear() + 1;
  const PERSONA = { grinder: { cons: 46, lead: 40 }, quiet: { cons: 48, lead: 38 }, showman: { cons: 38, lead: 36 }, clown: { cons: 40, lead: 43 } };
  function newCareer(o, now) {
    const seed = o.seed || Math.floor((now || Date.now()) % 2147483647).toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    const r = rnd(seed + "|new"), st = STYLES[o.style] || STYLES.balanced, rat = {}, cap = {};
    for (const [k] of RATINGS) { rat[k] = st.r[k] + Math.round(r() * 4 - 2); cap[k] = clamp(rat[k] + 22 + Math.floor(r() * 14), 50, 80); }
    const pe = ST.PERSONALITY[o.personality] ? o.personality : "grinder";
    const car = Object.assign(fresh(), {
      v: VERSION, seed, created: now || Date.now(), year: YEAR0(now), age: 20, stage: "college", n: 0,
      p: { name: (o.name || "Rookie").slice(0, 16), num: o.num == null ? 27 : o.num, bats: o.bats || "R", throws: o.throws || "R", pos: o.throws === "L" && ["C", "2B", "SS", "3B"].includes(o.pos || "SS") ? ((o.pos || "SS") === "SS" || o.pos === "2B" ? "CF" : "1B") : o.pos || "SS", town: (o.town || "").slice(0, 24), style: o.style || "balanced",
        nick: (o.nick || "").slice(0, 18), height: clamp(o.height || 73, 66, 79), stance: ["low","tall"].includes(o.stance) ? o.stance : "classic", build: ST.BUILDS[o.build] ? o.build : "athletic", personality: pe,
        song: ST.SONGS.includes(o.song) ? o.song : ST.SONGS[0], celebrate: ST.CELEBRATIONS.includes(o.celebrate) ? o.celebrate : ST.CELEBRATIONS[0],
        look: Object.assign({ skin: 0, hair: 0, whiskers: null, eyeBlack: true, bat: "ash", gloves: "team", cleats: "black", helmet: "gloss" }, o.look || {}) },
      r: rat, cap, college: COL[o.college] ? o.college : "LKS", collegeName: (COL[o.college] || COL.LKS).name, level: "COL", scenes: ["recruit"],
    });
    car.dx = Object.assign({}, PERSONA[pe]);
    if (pe === "showman") { car.fans += 10; rat.clu += 3; car.trust = -1; } else if (pe === "clown") car.chem = 1; else if (pe === "quiet") car.trust = 1;
    if (car.p.build === "lean") { rat.spd += 2; rat.pow -= 1; } else if (car.p.build === "stocky") { rat.pow += 2; rat.spd -= 2; }
    const rr = rnd(seed + "|rival");
    car.rival = { name: nameOf(rr), pos: pick(rr, POS.filter((p) => p !== car.p.pos)), q: 0.45 + rr() * 0.2, level: "COL", club: null, pick: null, stats: blank(), rel: -10 };
    const P = L.people(car); P.ace.school = pick(rr, COLLEGES.filter((c) => c.id !== car.college)).id;
    startSeason(car);
    if (car.p.nick) news(car, `They've been calling ${car.p.name} "${car.p.nick}" since Little League. It's stuck.`, "fun");
    news(car, `${car.p.name} arrives at ${COL[car.college].name} with a ${st.name.toLowerCase()} bat and a ${POS_WHO[car.p.pos]}'s glove.`, "story");
    if (car.p.town) news(car, `The ${car.p.town} paper will be following every game: "one of our own, chasing the big leagues."`, "home");
    news(car, `Watch out for ${car.rival.name}, a ${POS_WHO[car.rival.pos]} the scouts rank just ahead of you.`, "rival");
    news(car, `And on the mound for ${COL[P.ace.school].name}: ${P.ace.name}, a ${P.ace.ph === "R" ? "right" : "left"}-handed ${P.ace.kind.toLowerCase()} the scouts can't stop talking about.`, "rival");
    L.post(car,{who:"@CampusBleachers",kind:"fan",t:`${COL[car.college].name} just picked up ${car.p.name}. Anybody know where I can get a number ${car.p.num} jersey?`,likes:18});
    L.post(car,{who:"@DraftDesk",kind:"analyst",t:`Three games to make a case. Watch ${car.p.name} in the showcase. I want to see how that bat handles ${P.ace.name}.`,likes:52});
    L.memory(car, "commit", { kind: "start", title: "College commitment", head: `${car.p.name} signs with ${COL[car.college].name}`, text: `A scholarship, a dorm room the size of a batting cage, and ${/^[AEIOU]/.test(COL[car.college].nick) ? "an" : "a"} ${COL[car.college].nick} cap that doesn't quite fit yet.` });
    return car;
  }
  // everything a career keeps, at its starting value (also what migrate() fills in for an older save)
  function fresh() {
    return { form: 0, trust: 0, club: null, lvGames: 0, goal: null, season: null, seasons: [], career: blank(), news: [], pending: [], flags: {}, once: {}, recent: [], scout: {}, injury: null, training: null,
      draft: null, rival: null, live: null, game: null, log: [],
      fans: 15, chem: 0, cash: 900, perks: {}, trophies: {}, awards: [], seen: {}, cool: {}, scenes: [], crew: null, crewInfo: null, proGames: 0, streak: 0, rank: null, bestRank: null,
      // v2
      dx: { cons: 44, lead: 40 }, rep: 12, people: null, league: null, post: null, svc: 0, mlb: blank(), postStats: blank(), titles: 0, pr: {}, splits: {}, book: [], feed: [], tx: [],
      inv: { own: {}, eq: {} }, spons: [], offers: null, contract: null, teams: [], daily: null, dailyDone: 0, hlSeen: [], ready: null, lvStats: blank(), lvLog: [], lvObj: [], history: [], retired: null, pl: [] };
  }
  function blank() { return { g: 0, pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0 }; }
  function add(a, b) { for (const k of Object.keys(b)) a[k] = (a[k] || 0) + b[k]; return a; }
  const slash = (s) => { const avg = s.ab ? s.h / s.ab : 0, obp = s.pa ? (s.h + s.bb) / s.pa : 0, slg = s.ab ? (s.h + s.d + 2 * s.t + 3 * s.hr) / s.ab : 0; return { avg, obp, slg, ops: obp + slg }; };
  const f3 = (v) => (v >= 1 ? v.toFixed(3) : v.toFixed(3).replace(/^0/, ""));

  // The last look at every sentence built around a number: "1 hits" becomes "1 hit", "a 8-3 win" becomes "an 8-3 win"
  const ONE = { hits: "hit", homers: "homer", runs: "run", walks: "walk", doubles: "double", triples: "triple", strikeouts: "strikeout", games: "game", seasons: "season", years: "year", days: "day", wins: "win", fans: "fan" };
  const tidy = (t) => (typeof t !== "string" ? t : t
    .replace(/(^|[^\d.,–\/-])1 (hits|homers|runs|walks|doubles|triples|strikeouts|games|seasons|years|days|wins|fans)\b/gi, (m, pre, w, at, all) => { if (/No\. $/.test(all.slice(0, at + pre.length))) return m; const one = ONE[w.toLowerCase()]; return `${pre}1 ${w[0] === w[0].toLowerCase() ? one : one[0].toUpperCase() + one.slice(1)}`; })
    .replace(/(^|[^\d.,$])(\d{4,}) (hits|homers|home runs|at-bats|games|RBI)\b/g, (m, pre, n, w) => `${pre}${Number(n).toLocaleString("en-US")} ${w}`)
    .replace(/\bCo\.\.(?!\.)/g, "Co.") // a sponsor's "Co." at the end of a sentence
    .replace(/\b([Aa]) (?=\$?(?:8\d{0,2}|11|18)(?!\d))/g, "$1n "));
  function news(car, t, kind, by) { t = tidy(t); const rival=kind==="rival" || [car.rival?.name,car.people?.ace?.name].some(n=>n&&t.includes(n));
    const team=[car.p.name,car.season?.team,car.club&&clubName(car.club)].some(n=>n&&t.includes(n));
    car.news.unshift({ rival, team, club:car.club, t, kind: kind || "", y: car.year, n: car.n, by: by || undefined }); if (car.news.length > 80) car.news.length = 80; }

  // the next line of a running story: each one once, and then the story has nothing more to say
  function telling(car, id, lines, kind) { const T = car.told || (car.told = {}), k = T[id] || 0; if (k >= lines.length) return false; T[id] = k + 1; news(car, lines[k], kind); return true; }

  /* ---------- seasons ---------- */
  function teamFor(car, level) {
    if (level === "COL") { const c = COL[car.college]; return { id: c.id, full: `${c.name} ${c.nick}`, city: c.name, name: c.nick }; }
    if (level === "MLB") { const T = TMS() && TMS().byId[car.club]; return { id: car.club, full: T ? `${T.city} ${T.name}`.trim() : car.club, name: T ? T.name : car.club, city: T ? T.city || T.name : car.club, club: car.club, mlb: true }; }
    return affiliate(car.club, level);
  }
  // the manager, the hitting coach, your roommate and the town, at each new stop
  // every surname in your story so far: the people, the rival, this level's staff
  function surnames(car) {
    const P = car.people || {}, out = new Set(), add = (n) => { if (n) out.add(String(n).split(" ").slice(-1)[0]); };
    for (const k of Object.keys(P)) if (P[k] && P[k].name) add(P[k].name);
    if (car.rival) add(car.rival.name);
    for (const n of car.castNames || []) add(n);
    return out;
  }
  function castName(car, name, again) {
    const used = surnames(car), sur = (n) => String(n).split(" ").slice(-1)[0], first = (n) => String(n).split(" ")[0];
    const firsts = new Set(Object.values(car.people || {}).concat(car.rival ? [car.rival] : []).map((x) => x && x.name && first(x.name)).concat(car.crewPicked || []).filter(Boolean)); // and no two of them share a first name either
    for (let i = 0; i < 12 && (used.has(sur(name)) || firsts.has(first(name))); i++) name = again();
    (car.castNames || (car.castNames = [])).push(name); if (car.castNames.length > 40) car.castNames.shift();
    return name;
  }
  function setCrew(car) {
    const t = teamFor(car, car.level), key = `${car.level}|${t.id}`;
    if (car.crewKey === key) return;
    if(car.crew?.mate && car.crewKey && !car.firstRoomie) car.firstRoomie=car.crew.mate;
    TIES.leave(car); // the people here are remembered before the new ones arrive
    car.crewKey = key; car.crew = ST.crew(rnd(`${car.seed}|crew|${key}`));
    // a cast you can tell apart: the new manager, roommate and coach don't share a surname with anyone you already know
    const rn = rnd(`${car.seed}|crewNames|${key}`);
    car.crewPicked = [];
    for (const k of ["mgr", "mate", "coach"]) { car.crew[k] = castName(car, car.crew[k], () => ST.person(rn)); car.crewPicked.push(String(car.crew[k]).split(" ")[0]); }
    delete car.crewPicked;
    const T = car.level === "MLB" && TMS() ? TMS().byId[car.club] : null;
    car.crewInfo = T ? { city: T.city || T.name, name: T.name } : { city: t.city, name: t.name };
    car.crewTeam = car.crewInfo.name;
    if (car.level === "MLB" && car.mgrs && car.mgrs[car.club]) car.crew.mgr = car.mgrs[car.club]; // the club changed managers since the first one
    const back = TIES.reunion(car); if (back) news(car, back.text, "story", "lou");
    L.meetPros(car);
  }
  const planOf = (lv) => W.PLAN[lv] || W.PLAN.A;
  function startSeason(car) {
    const col = car.level === "COL";
    const feat = col ? SHOWCASE : car.stage === "debut" && car.level !== "MLB" ? DEBUT_FEAT : planOf(car.level).feat;
    car.season = { year: car.year, level: car.level, team: teamFor(car, car.level).full, feat, played: 0, w: 0, l: 0, stats: blank(), byLevel: {}, games: [], showcase: col ? blank() : null, debut: car.stage === "debut", post: null };
    if (car.level === "MLB") car.season.longYear = true;
    if (car.stage === "debut") car.stage = "minors";
    setCrew(car);
    for (const k of Object.keys(car.perks || {})) if (car.perks[k] === "season") delete car.perks[k]; // season-long help runs out
    car.league = col ? null : newLeague(car, car.level, 0);
    if (!col) L.sponsorOffer(car, "season");
  }
  // the league your team plays in at this level, run forward to day d
  function newLeague(car, level, d) {
    const Lg = W.make({ seed: car.seed, year: car.year, level, club: car.club, names: (c, lv) => (lv === "MLB" ? { id: c, full: teamFor({ club: c }, "MLB").full, name: clubName(c) } : affiliate(c, lv)) });
    if (d > 0) W.catchUp(Lg, d);
    return Lg;
  }
  // the big league club's season while you're in its minors: the same league you'd join on a call-up, at the
  // matching point of the year. Kept out of the save (rebuilt from the seed), never touches the farm league
  const parentCache = new Map();
  function parentLeague(car) {
    if (!car.league || car.level === "MLB" || car.level === "COL" || !car.club) return null;
    if (car.season.bigLeague) return car.season.bigLeague;
    // each level's season sits at its own place on the big league calendar: complex ball starts in June, when the big club
    // is about 60 games in; the full-season farm clubs open a few days after the majors and finish a little before
    const win = { R: [0.38, 0.86], A: [0.04, 0.95], "A+": [0.04, 0.95], AA: [0.04, 0.95], AAA: [0, 1] }[car.level] || [0, 1];
    const d = Math.min(W.teamGames("MLB") - 1, Math.round((win[0] + (win[1] - win[0]) * car.league.day / Math.max(1, car.league.total)) * W.teamGames("MLB")));
    const key = `${car.seed}|${car.year}|${car.club}|${d}`;
    if (!parentCache.has(key)) { if (parentCache.size > 8) parentCache.clear(); parentCache.set(key, newLeague(car, "MLB", d)); }
    return parentCache.get(key);
  }
  // a game's schedule line: who, where, and the at-bats you'll play
  // A separate stream keeps roster presentation independent of pitches and opponents.
  function manager(car) {
    const r=rnd("manager|"+car.crew?.mgr);
    return pick(r,[
      {style:"Old school",line:"I want the first pair of cleats on the dirt.",value:"grinder"},
      {style:"By the numbers",line:"Bring the tape. I want to see the count before the swing.",value:"quiet"},
      {style:"Players’ manager",line:"Find the quietest locker and pull up a chair.",value:"clown"}
    ]);
  }
  function lineup(car) {
    const r = rnd([car.seed,car.club,car.level,"card"].join("|"));
    const traits = ["writes in the margins","first to the cage","collects ticket stubs","runs the music","keeps score in ink","saves every game ball","travels with a chess set","knows every bus driver"];
    const used = new Set([car.p.name,car.crew?.mate]);
    const rows = POS.concat("DH").filter(k=>k!==car.p.pos).map((pos,i)=>{
      let name = i===0 ? car.crew?.mate : null;
      if (!name) do { name=ST.person(r); } while (used.has(name));
      used.add(name);
      return {name,pos,trait:traits.splice(Math.floor(r()*traits.length),1)[0]};
    });
    // winter moves replace players at their positions (see clubWinter)
    const moved = car.roster && car.roster[car.club + "|" + car.level];
    if (moved) for (const row of rows) if (moved[row.pos] && !used.has(moved[row.pos])) { row.name = moved[row.pos]; if ((car.winterMoves?.arrived || []).includes(row.name)) row.trait = "new this year"; }
    rows.splice(({speed:0,contact:1,power:3,balanced:2})[car.p.style]??2,0,{pos:car.p.pos,name:car.p.name,trait:"You",you:true});
    return rows;
  }
  /* ---------- the club's winter: who leaves, who arrives, and where the front office thinks it's headed ----------
     Everyone named is made up. The moves change your big league lineup for next season. Once per club per winter */
  const POS_WORD = { C: "catcher", "1B": "first baseman", "2B": "second baseman", SS: "shortstop", "3B": "third baseman", LF: "left fielder", CF: "center fielder", RF: "right fielder", DH: "designated hitter" };
  function clubWinter(car) {
    const club = car.club, year = car.year;
    if (!club || car.level === "COL") return null;
    if (car.winterMoves && car.winterMoves.year === year && car.winterMoves.club === club) return car.winterMoves;
    const r = rnd(`${car.seed}|winter|${year}|${club}`), full = teamFor({ club }, "MLB").full;
    const other = () => teamFor({ club: pick(r, Object.keys(W.LG).filter((c) => c !== club)) }, "MLB").full;
    const ros = (car.roster ||= {})[club + "|MLB"] ||= {};
    const now = lineup(Object.assign({}, car, { level: "MLB" })), taken = new Set(now.map((m) => m.name)), last = (n) => n.split(/\s+/).pop();
    const surnames = new Set([...taken].map(last));
    const fresh = () => { let n, k = 0; do { n = ST.person(r); } while ((taken.has(n) || surnames.has(last(n))) && ++k < 40); taken.add(n); surnames.add(last(n)); return n; };
    // last winter's arrivals get at least a season before they can move again
    const newbies = new Set((car.winterMoves && car.winterMoves.club === club && car.winterMoves.arrived) || []);
    const pool = now.filter((m) => !m.you && m.name !== car.crew?.mate && !newbies.has(m.name));
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const moves = [], arrived = [];
    for (const m of pool.slice(0, 1 + Math.floor(r() * 3))) {
      const roll = r(), nn = fresh(), pos = POS_WORD[m.pos] || "regular", yrs = 1 + Math.floor(r() * 4), from = other();
      if (roll < 0.4) moves.push({ out: `${m.name}, the ${pos}, leaves in free agency for the ${other()}.`, in: `${nn} signs as a free agent from the ${from}: ${yrs} year${yrs === 1 ? "" : "s"}.` });
      else if (roll < 0.7) moves.push({ out: `${m.name}, the ${pos}, is traded to the ${from}.`, in: `${nn} comes back in the deal and takes over the job.` });
      else if (roll < 0.85) moves.push({ out: `${m.name}, the ${pos}, retires after ${8 + Math.floor(r() * 9)} big league seasons.`, in: `${nn}, the club's top prospect at the position, gets the call from Triple-A.` });
      else moves.push({ out: `${m.name}, the ${pos}, isn't offered a contract.`, in: `${nn} wins the job in a spring training competition.` });
      ros[m.pos] = nn; arrived.push(nn);
    }
    const arm = fresh(), arm2 = fresh(), py = 1 + Math.floor(r() * 4);
    const staff = [pick(r, [`Signs starting pitcher ${arm}, ${py} year${py === 1 ? "" : "s"}.`, `Trades two prospects for ${arm}, a starter from the ${other()}.`, `Re-signs ${arm}, the staff's top starter.`]),
      pick(r, [`Adds reliever ${arm2} on a one-year deal.`, `Claims reliever ${arm2} off waivers.`, `Names ${arm2} the new closer.`])];
    // next year's team, from the same league the season will use
    const next = W.make({ seed: car.seed, year: year + 1, level: "MLB", club, names: (c) => ({ id: c, full: c, name: c }) }).teams.find((t) => t.club === club);
    const base = car.league && car.league.level === "MLB" ? car.league : parentLeague(car), mine = base && base.teams.find((t) => t.club === club);
    const was = mine ? mine.str : null, d = next && was != null ? next.str - was : 0;
    const outlook = !next ? "" : d > 0.025 ? "The front office went for it. The projections like next year's team better." : d < -0.025 ? "The front office is retooling. The projections have next year's team a step back." : "Mostly a quiet winter. The projections see about the same team.";
    car.winterMoves = { year, club, full, moves, staff, outlook, arrived };
    news(car, `${full} winter: ${moves.length} lineup change${moves.length === 1 ? "" : "s"}. ${moves[0].out}`, "story", "priya");
    return car.winterMoves;
  }
  function spotlight(car,g) {
    if (!g) return "";
    if (g.debut) return "First big league plate appearance. Save the lineup card.";
    if (g.ace) return car.level==="COL" ? `First look at ${car.people.ace.name} in front of the scouts.` : `College rematch against ${car.people.ace.name}.`;
    if (g.post) return g.label;
    if (g.town) return "Hometown night. Look for the bus crew behind first base.";
    if (g.arms && TIES.active(car).some((f) => f.name === g.arms[0].name)) return TIES.say(car, g.arms[0], true);
    const old = TIES.across(car, g); if (old) return `${old.name}, your old ${TIES.ROLE[old.role]} from the ${old.team}, is in the other dugout tonight.`;
    if (car.level==="MLB") {
      if (car.teams.some(t=>t.club===g.opp.id && t.club!==car.club)) return `A reunion with your old club, ${g.opp.full}.`;
      for (const [stat,marks] of [["hr",[1,10,50,100,200,300,400,500,600,700]],["h",[1,100,500,1000,1500,2000,2500,3000,3500]]]) {
        const m = marks.find(n=>n===car.mlb[stat]+1);
        if (m && (m>1 || stat==="h")) return `One ${stat==="hr"?"homer":"hit"} from number ${m} in the majors.`;
      }
      if (car.league.day>=150 && Math.abs(W.race(car.league).wcGb)<=2) return "Two games or fewer from the wild card line.";
    }
    if (car.p.style==="contact" && car.season.games.slice(-4).filter(x=>x.h).length===4) return "Four featured games with a hit. Can you make it five?";
    if (car.p.style==="power" && car.season.games.at(-1)?.hr) return "Go deep in consecutive featured games.";
    if (car.p.style==="speed" && car.season.stats.sb%10===9) return "One steal from a new plateau. Reach base and give yourself a chance.";
    if (g.town) return `The bus from ${car.p.town} is here. Look down the line.`;
    if (!car.season.played) return "Opening day. A clean page in the scorebook.";
    return "";
  }
  function logBoxes(car,boxes) {
    const log = car.boxLog ||= [];
    const mates = lineup(car).filter(p=>!p.you);
    for (const b of boxes) {
      const team = car.league && W.byId(car.league,b.opp);
      const mate = mates[(car.n+(b.day||0))%mates.length];
      const voice = b.score ? "" : `${mate.name} · ${!b.line?"Saved you a seat on the bus.":b.line.hr?"Can I borrow that bat?":b.line.h?"Keep that swing.":b.won?"We picked each other up.":"Early cage tomorrow?"}`;
      const draw=rnd([car.seed,car.year,car.n,b.day,b.opp,"support"].join("|"));
      J.box(b,mates,draw);
      if(b.day&&!b.session)b.session=b.day%6===0?"Day game":"Night game";
      log.unshift({...b,voice,opp:team?.name || b.opp,level:car.level,year:car.year});
    }
    if (log.length>48) log.length=48;
  }
  function makeGame(car) {
    const n = car.season.played, r = rnd(`${car.seed}|g|${car.year}|${car.level}|${n}|${car.n}`), lv = car.level, Lg = car.league;
    let opp, ser = null;
    if (lv === "COL") { const pool = COLLEGES.filter((c) => c.id !== car.college); const c = pick(r, pool); opp = { id: c.id, full: `${c.name} ${c.nick}`, a: c.a, b: c.b, college: true }; }
    else if (car.stage === "post" && car.post) { ser = W.mine(car.post, car.club); const id = ser.a === car.club ? ser.b : ser.a; opp = { id, full: teamFor({ club: id }, "MLB").full, club: id, mlb: true }; }
    else if (lv === "MLB") { const me = Lg && W.byId(Lg, car.club), pool = Lg ? Lg.teams.filter((t) => t.club !== car.club && (r() < 0.75 ? t.lg === me.lg : true)) : []; const c = pool.length ? pick(r, pool).club : pick(r, CLUBS.filter((c) => c !== car.club)); opp = { id: c, full: teamFor({ club: c }, "MLB").full, club: c, mlb: true }; }
    else { const pool = Lg ? Lg.teams.filter((t) => t.club !== car.club) : null; const c = pool && pool.length ? pick(r, pool).club : pick(r, CLUBS.filter((c) => c !== car.club)); opp = Object.assign(affiliate(c, lv), { parent: c }); }
    let home = r() < 0.5;
    if (ser) home = W.hostsA(ser) === (ser.a === car.club);
    // the line score without you: each half inning's runs for both sides
    // the better club scores a little more often (strengths from the league table; college games are even)
    const strOf = (id) => { const T = Lg && Lg.teams.find((x) => x.club === id || x.id === id); return T ? T.str : 0.5; };
    const edge = lv === "COL" ? 0 : clamp(strOf(car.club) - strOf(opp.club || opp.parent || opp.id), -0.25, 0.25);
    // (a higher roll is more runs, so the edge is added; your own four at-bats come on top of the other eight
    // batters, so your side's teammates score about a sixth less)
    // in October the clubs' strength decides more, and one bat decides a little less
    const tilt = ser ? 0.7 : 0.3, keep = ser ? 0.74 : 0.84; // October: aces on the mound for both sides, so the lineup around you scores less
    const inning = (b, mine) => { const x = r() + b * tilt; let n = x < 0.7 ? 0 : x < 0.85 ? 1 : x < 0.93 ? 2 : x < 0.97 ? 3 : 4; if (mine) { let k = 0; for (let j = 0; j < n; j++) if (r() < keep) k++; n = k; } return n; };
    const line = { us: Array.from({ length: 9 }, () => inning(edge, true)), them: Array.from({ length: 9 }, () => inning(-edge, false)) };
    // your at-bats: early, middle, late, and one with the game on the line
    const inns = [1 + Math.floor(r() * 2), 3 + Math.floor(r() * 2), 5 + Math.floor(r() * 2), 7 + Math.floor(r() * 3)];
    const avoid = taken(car), firsts = new Set((car.armFirst || []).concat(car.crew ? [car.crew.mgr, car.crew.coach, car.crew.mate].filter(Boolean).map((n) => String(n).split(" ")[0]) : [])), starter = arm(r, lv, false, avoid, firsts), pen = arm(r, lv, true, avoid, firsts);
    const town = !!car.p.town && !car.flags.townLevels?.[lv] && !car.season.games.some(g => g.town && g.lv === lv) && n === Math.floor(car.season.feat / 2) && lv !== "COL" && !ser;
    // now and then, your rival pitcher starts against you (never for your own team)
    const A = L.people(car).ace, r2 = rnd(`${car.seed}|aceGame|${car.year}|${lv}|${n}|${car.n}`);
    let aceOn = false;
    if (A.level === lv && !ser) {
      if (lv === "COL") { const c = COL[A.school]; if (n === 1 && c) { aceOn = true; opp = { id: c.id, full: `${c.name} ${c.nick}`, a: c.a, b: c.b, college: true }; } } // he starts the second showcase game
      // a real rotation: at most 3 starts against you a minor league season, 2 in the majors, never two games running
      else if (A.club && A.club !== car.club && r2() < (car.flags.feud ? 0.3 : 0.2) && aceRoom(car, lv) && (lv !== "R" || W.complexOf(A.club) === W.complexOf(car.club))) { aceOn = true; opp = lv === "MLB" ? { id: A.club, full: teamFor({ club: A.club }, "MLB").full, club: A.club, mlb: true } : Object.assign(affiliate(A.club, lv), { parent: A.club }); }
    }
    const g = { n, opp, home, line, inns, arms: [aceOn ? aceArm(car) : starter, pen], pas: [], i: 0, mine: 0, town, key: `career-${car.seed}-${car.year}-${lv}-${n}-${car.n}`, ace: !!aceOn };
    TIES.nameArms(car, g); // whose arms these are. What they throw was decided above and doesn't change
    if(lv==="MLB"&&!ser) g.session=Lg.day===0?"Opening Day":(Lg.day+1)%6===0?"Day game":"Night game";
    g.crowd = crowdFor(car, g, ser);
    if (ser) { g.post = true; g.label = `${W.roundName(car.post, ser)} · Game ${ser.wa + ser.wb + 1}`; }
    return g;
  }
  // how many people are in the stands: small in rookie ball, packed in October; your fans fill a few more seats
  function crowdFor(car, g, ser) {
    const base = { COL: 1800, R: 110, A: 3800, "A+": 4600, AA: 6200, AAA: 8800, MLB: 31000 }[car.level], r = rnd(`${g.key}|crowd`);
    const capacity = S.parks?.byId[parkFor(car,g)]?.capacity || 41000;
    if (ser) return Math.round(capacity * (.98 + .02 * r()));
    return Math.min(Math.floor(capacity * .965), Math.round((base * (0.8 + r() * 0.35) * (1 + car.fans / 250) * (g.ace ? 1.08 : 1)) / 10) * 10);
  }
  // the crowd's size for the sound and the scoreboard (0.4 a rookie-ball crowd, 1 a big league one, 1.3 October)
  const atmos = (car, g) => ({ crowd: clamp(g.post ? 1.3 : Math.sqrt(g.crowd / 31000), 0.4, 1.15), big: !!g.post, label: g.label || null });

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
    // Featured appearances only. Half empty, 23% first only, 27% in scoring
    // position. The same distribution applies to the fourth appearance.
    const runners = roll < .50 ? [0,0,0] : roll < .73 ? [1,0,0] :
      roll < .83 ? [0,1,0] : roll < .875 ? [0,0,1] : roll < .94 ? [1,1,0] :
      roll < .97 ? [1,0,1] : roll < .985 ? [0,1,1] : [1,1,1];
    const a = late ? g.arms[1] : g.arms[0], Lv = LV[car.level];
    const walkOff = g.home && k >= 9 && sc0.us <= sc0.them;
    const bh = car.p.bats === "S" ? (a.ph === "R" ? "L" : "R") : car.p.bats;
    // they've read your scouting report: more of the pitch that gets you out
    const weak = weakness(car), mix = Object.assign({}, a.mix);
    if (weak && mix[weak.t]) mix[weak.t] += 18;
    const diff = sc0.us - sc0.them, state = diff === 0 ? "tied" : diff > 0 ? `up ${diff}` : `down ${-diff}`;
    const on = runners.some(Boolean) ? ["first", "second", "third"].filter((_, j) => runners[j]).join(" and ") : "";
    const sit = `${k > 9 ? "Extra innings" : (g.home ? "Bottom " : "Top ") + ord(k)}, ${state}, ${outs} out${outs === 1 ? "" : "s"}${on ? `, runner${on.includes("and") ? "s" : ""} on ${on}` : ""}`;
    const goal = walkOff ? (diff === 0 ? "One run wins it" : `${-diff} to tie, ${1 - diff} to win`) : runners[2] && outs < 2 ? "Bring the runner home" : runners[1] || runners[2] ? "Drive in a run" : "Get on base";
    const clutch = late && Math.abs(diff) <= 1;
    const A = a.ace ? L.people(car).ace : null;
    const sc = {
      key: `${g.key}|${i}`, title: sit, short: `At-bat ${i + 1} of ${PAS}`, goal, inn: k, us: sc0.us, them: sc0.them, outs, runners, count: [0, 0],
      ph: a.ph, velo: a.velo, kind: a.kind, mix, lineup: [bh], startBehind: false, v: S.RULES, park: parkFor(car, g), home: g.home, walkOff, career: true,
      tag: `At-bat ${i + 1} of ${PAS} · ${g.post ? "Postseason" : Lv.short}`, pitcher: a.name, ace: !!a.ace, atmos: atmos(car, g),
      // the showcase is on a college field, not a big league park
      parkName: car.level === "COL" ? `${(g.home ? COL[car.college] : COL[g.opp.id] || COL[car.college] || {}).name || "College"} Field` : FARM_PARK[car.level],
      big: (clutch && i === 3) || !!g.post,
      intro: `${i === 0 && car.level === "R" ? `${car.p.name}, number ${car.p.num}, digs in on a back field. No announcer, no music, just the radar guns behind the plate. ` : i === 0 ? `Now batting${car.level === "COL" ? "" : ` for the ${teamFor(car, car.level).name || "home team"}`}, number ${car.p.num}, ${car.p.nick ? `${car.p.name.split(/\s+/)[0]} "${car.p.nick}" ${car.p.name.split(/\s+/).slice(1).join(" ")}` : car.p.name}. (Walk-up song: "${car.p.song}".) ` : ""}${g.post && i === 0 ? `${g.label}. ` : ""}${clutch && i === 3 ? "BIG MOMENT. The crowd is on its feet. " : ""}${sit}. ${goal}. On the mound: ${a.name}, a ${a.ph === "R" ? "right" : "left"}-handed ${a.kind.toLowerCase()} throwing up to ${a.velo + 1} mph.${A ? (A.h2h.pa ? ` Your old rival. Career: ${A.h2h.h} for ${A.h2h.ab}.` : " The arm everyone's been talking about. First look.") : TIES.say(car, a)}${weak ? ` The scouting report is out: expect ${S.PITCHES[weak.t].short.toLowerCase()}s.` : ""}`,
    };
    return sc;
  }
  const FARM_PARK = {R:"Palmetto Complex", A:"Waterworks Field", "A+":"Kiln Park", AA:"Warehouse Row", AAA:"Skyline Terrace"};
  function parkFor(car, g, level = car.level) {
    const P = S.parks && S.parks.PARKS; if (!P) return null;
    const host = g.home ? car.club || car.college : g.opp.parent || g.opp.id; let h = 0; for (const ch of String(host) + level) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return P[h % P.length].id;
  }
  const ord = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

  // sim.js's own nextAB and play, with standard swing inputs. The game's score lives in gs; sim.js sees a
  // lead it can never reach unless this at-bat can walk it off (as in Three Innings), so it never ends the game early
  const rules = {
    nextAB(sc, gs) {
      if(sc.summer) return PIT.derby.nextAB(sc,gs);
      const them = sc.walkOff ? gs.them : FAR;
      const ab = S.nextAB(Object.assign({}, sc, { them }), Object.assign({}, gs, { them }));
      return Object.assign(ab, { them: gs.them, inning: (sc.home ? "B" : "T") + sc.inn });
    },
    play(sc, gs, ab, inp) {
      const them = sc.walkOff ? gs.them : FAR;
      if(sc.summer) return J.play(sc,gs,ab,inp);
      const out = S.play(Object.assign({}, sc, { them }), Object.assign({}, gs, { them }), ab, inp);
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
    l.rbi = res.kind === "DP" ? 0 : res.runs || 0; if (res.kind === "HR") l.r = 1; // a run that scores on a double play counts, but nobody gets an RBI
    return l;
  }
  // Pitchers can move clubs. Match the identity used by career-ties, plus handedness.
  const armKey = sc => sc.ace ? "ace" : [sc.pitcher,sc.ph].join("|");
  function recordPA(car, sc, gs, log) {
    const g = car.game, res = log[log.length - 1].res, line = paLine(res);
    basePath(car, g, sc, res.kind, line, res.walkoff);
    // Only played appearances. Keep a small, recent notebook across seasons.
    if (sc.pitcher) {
      const id = armKey(sc);
      const book = car.armNotes || [], prev = book.find(x=>x.id===id);
      const ab = log[log.length-1].ab, pitch = ab?.pitch;
      const finish = pitch && S.PITCHES[pitch.t] && [pitch.x,pitch.z,pitch.mph].every(Number.isFinite)
        ? {t:pitch.t,x:pitch.x,z:pitch.z,mph:pitch.mph,bh:ab.bh || sc.lineup[0]} : null;
      const entry = {finish, id, name:sc.pitcher, game:g.key, year:car.year, kind:res.kind,
        result:res.banner || res.label || res.kind, post:!!g.post,
        ab:(prev?.ab||0)+line.ab, h:(prev?.h||0)+line.h, pa:(prev?.pa||0)+1};
      car.armNotes = [entry,...book.filter(x=>x.id!==id)].slice(0,48);
      if (prev && prev.game!==g.key && (res.kind==="HR" || line.k))
        car.season.duelClip = {name:sc.pitcher, before:prev.result, after:entry.result, post:entry.post};
    }
    g.pas.push({ started:sc.runners.map(Boolean), kind: res.kind, label: res.label, banner: res.walkoff ? "Walk-off " + res.banner.toLowerCase() : res.banner, runs: res.runs || 0, dist: res.dist || null, ev: res.ev || null, walkoff: !!res.walkoff, line, inn: sc.inn, arm: sc.inn >= 7 ? 1 : 0, ace: !!sc.ace });
    g.i++; g.mine += res.runs || 0;
    J.record(car,res);
    track(car, log);
    car.recent.push(res.hit ? 1 : res.kind === "BB" ? 0.5 : 0); if (car.recent.length > 20) car.recent.shift();
    // the at-bats you play yourself: the games you don't play lean on these (so how you really hit shows in the box scores)
    const pk = ["1B", "2B", "3B", "HR", "BB"].includes(res.kind) ? res.kind : res.kind === "K" || res.kind === "KL" ? "K" : "OUT";
    (car.pl || (car.pl = [])).push(pk); if (car.pl.length > 80) car.pl.shift();
    car.simShare = (car.simShare || 0) * 0.97; // you swung: the sim's share of your at-bats shrinks
    if (car.level === "COL") { const cb = car.combine || (car.combine = { ev: [], sw: 0, miss: 0 }); for (const e of log) { if (e.inp.action === "swing") { cb.sw++; if (e.res.kind === "SW" || e.res.kind === "K") cb.miss++; } } if (res.ev) cb.ev.push(res.ev); }
    car.form = clamp(car.form * 0.85 + (res.hit ? (res.kind === "HR" ? 0.35 : 0.22) : res.kind === "BB" ? 0.08 : -0.1), -1, 1);
    for (const k of ["con", "eye"]) grow(car, k, car.level === "MLB" ? 0.02 : 0.05);
    car.live = null;
    if (res.walkoff) g.walkoff = true;
    if (res.kind === "HR") { const c = car.p.celebrate; g.cele = c; car.fans = clamp(car.fans + 1, 0, 100); }
    paExtras(car, g, sc, res, line);
    return g.pas[g.pas.length - 1];
  }
  // the bookkeeping every featured at-bat gets, played or simmed: splits, the rival, records, first-time moments
  function paExtras(car, g, sc, res, line) {
    DEEP.atBat(car, g, sc, res, line, true);
    const sp = car.splits || (car.splits = {}), lateClose = sc.inn >= 7 && Math.abs(sc.us - sc.them) <= 1;
    for (const key of [`vs${sc.ph || "R"}`, g.home ? "home" : "away", lateClose ? "late" : null, g.post ? "post" : null]) if (key) add(sp[key] || (sp[key] = blank()), line);
    if (sc.ace) L.aceAB(car, res, { dist: res.dist });
    if (res.kind === "HR" && res.dist && !g.post && (!car.season.long || res.dist > car.season.long.d)) car.season.long = { d: res.dist, by: sc.pitcher, opp: g.opp.full };
    if (res.kind === "HR" && res.dist && (!car.pr.longHR || res.dist > car.pr.longHR.d)) car.pr.longHR = { d: res.dist, y: car.year, lv: car.level };
    const pro = car.level !== "COL", big = car.level === "MLB", ctx = { team: teamFor(car, car.level).full, opp: g.opp.full, level: car.level };
    // Milestone cards precede the final box score. Count only appearances through this homer.
    if(pro && res.kind==="HR"){
      const totals={...(g.post?car.postStats:big?car.mlb:tally(car).line)};
      for(const pa of g.pas) add(totals,pa.line);
      const {h,ab,hr,rbi}=totals;
      ctx.throughAtBat={h,ab,hr,rbi,scope:g.post?"October":big?"MLB":"Pro"};
    }
    if (pro && res.hit && !car.book.some((m) => m.id === "proHit")) L.memory(car, "proHit", Object.assign({ kind: "first", title: "First professional hit", head: `${car.p.name} gets the first one`, text: `A ${(res.banner || "hit").toLowerCase()} off ${sc.pitcher}. ${res.kind === "HR" ? "A kid in the bleachers traded the ball for a bat" : "The ball went straight to the dugout with a piece of tape on it"}.` }, ctx));
    if (pro && res.kind === "HR" && !car.book.some((m) => m.id === "proHR")) { L.memory(car, "proHR", Object.assign({ kind: "first", title: "First professional home run", head: `${car.p.name}'s first pro homer${res.dist ? `: ${res.dist} feet` : ""}`, text: `Off ${sc.pitcher}, ${ord(sc.inn)} inning. Somebody in the bullpen caught it and handed it over.`, stats: res.dist ? `${res.dist} ft` : "", gold: true }, ctx)); car.scenes.push({ id: "firstProHR", dist: res.dist, pitcher: sc.pitcher, opp: g.opp.full }); }
    if (big && res.hit && !car.book.some((m) => m.id === "mlbHit")) { L.memory(car, "mlbHit", Object.assign({ kind: "first", title: "First big league hit", head: `${car.p.name} is on the board in the majors`, text: `A ${(res.banner || "hit").toLowerCase()} off ${sc.pitcher}. The first-base coach asked for the ball before you'd stopped running.`, gold: true }, ctx)); trophy(car, "mlbHit"); }
    if (big && res.kind === "HR" && !car.book.some((m) => m.id === "mlbHR")) { L.memory(car, "mlbHR", Object.assign({ kind: "first", title: "First big league home run", head: `${car.p.name} goes deep in the majors${res.dist ? `, ${res.dist} feet` : ""}`, text: `Off ${sc.pitcher}, ${ord(sc.inn)} inning, against the ${g.opp.full}. The dugout gave you the silent treatment. For about four seconds.`, stats: res.dist ? `${res.dist} ft` : "", gold: true }, ctx)); trophy(car, "mlbHR"); car.scenes.push({ id: "firstMLBHR", dist: res.dist, pitcher: sc.pitcher, opp: g.opp.full }); }
    if (res.walkoff && !car.book.some((m) => m.id === "walkoff")) L.memory(car, "walkoff", Object.assign({ kind: "first", title: "First walk-off", head: `${car.p.name} ends it`, text: `${res.banner}. ${res.kind === "HR" ? "The dugout emptied before the ball landed" : res.kind === "BB" ? "The dugout emptied before you reached first" : "The dugout emptied onto the infield"}.` }, ctx));
    if (big && res.walkoff) trophy(car, "mlbWalkoff");
    if (res.kind === "HR" && (res.runs || 0) >= 4) { if (!car.book.some((m) => m.id === "slam")) L.memory(car, "slam", Object.assign({ kind: "first", title: "First grand slam", head: "Bases loaded. Bases cleared.", text: `Off ${sc.pitcher}, ${ord(sc.inn)} inning.` }, ctx)); if (big) trophy(car, "mlbSlam"); }
    if (g.post && res.hit) { trophy(car, "postHit"); if (!car.book.some((m) => m.id === "postHit")) L.memory(car, "postHit", Object.assign({ kind: "first", title: "First postseason hit", head: `${car.p.name}, in October`, text: `${g.label}. A ${(res.banner || "hit").toLowerCase()} with ${(g.crowd || 45000).toLocaleString("en-US")} on their feet.`, gold: true }, ctx)); }
    if (g.post && res.kind === "HR") trophy(car, "postHR");
  }
  // you didn't want to play this at-bat: the sim plays it from your ratings
  function simPA(car, g, live) {
    const r = rnd(`${g.key}|sim|${g.i}`), sc = moment(car, g);
    let o = outcome(car, r, null, DEEP.late(car, sc), live);
    const line = simLine(car, o, r), k = g.inns[g.i];
    // Featured games have actual baserunners. Use those even when skipping a PA.
    const [first, second, third] = sc.runners;
    const count = first + second + third;
    let runs = 0;
    if (o === "HR") runs = 1 + count;
    if (o === "BB") runs = +(count === 3);
    if (o === "3B") runs = count;
    if (o === "2B") runs = third + second + +(first && r() < (sc.outs === 2 ? .75 : .42));
    if (o === "1B") runs = third + +(second && r() < (sc.outs === 2 ? .8 : .55));
    if (o === "OUT" && third && sc.outs < 2 && r() < .25) runs = 1;
    const walkoff = sc.walkOff && sc.us + runs > sc.them;
    if (walkoff && o !== "HR") {
      runs = sc.them + 1 - sc.us;
      // Credit only the bases the winning runner needed, as in the played game.
      if (o === "2B" || o === "3B") {
        const need = 3 - [2, 1, 0].filter(b => sc.runners[b])[runs - 1];
        if (need < Number(o[0])) {
          line[STAT[o]] = 0;
          o = need + "B";
          line[STAT[o]] = 1;
        }
      }
      line.r = line.sb = 0;
    }
    line.rbi = runs;
    basePath(car, g, sc, o, line, walkoff);
    // say what kind of out or hit it was (its own dice, so the game itself plays out the same)
    const w = simWord(o, runs, rnd(`${g.key}|simWord|${g.i}`));
    if (/^Sacrifice fly/.test(w)) line.ab = 0; // as in paLine: a sacrifice fly is not an at-bat
    const res = { kind: o, label: w, banner: walkoff ? "Walk-off " + w.toLowerCase() : w, runs, hit: ["1B", "2B", "3B", "HR"].includes(o), walkoff };
    g.pas.push({ started:sc.runners.map(Boolean), kind: o, label: w, banner: res.banner, runs, sim: true, line, inn: k, arm: k >= 7 ? 1 : 0, walkoff, ace: !!sc.ace });
    g.i++; if (walkoff) g.walkoff = true;
    car.simShare = (car.simShare || 0) * 0.97 + 0.03; // the sim played it: its share of your at-bats grows
    car.form = clamp(car.form * 0.9, -1, 1);
    paExtras(car, g, sc, res, line);
  }
  const WORD = { "1B": "Single", "2B": "Double", "3B": "Triple", HR: "Home run", BB: "Walk", K: "Strikeout", OUT: "Out" };
  const FIELD = ["left", "center", "right"], INF = ["short", "second", "third", "first"];
  function simWord(o, runs, r) {
    if (o === "OUT") return runs ? pick(r, [`Sacrifice fly to ${pick(r, FIELD)}`, `RBI groundout to ${pick(r, INF)}`]) : pick(r, [`Grounder to ${pick(r, INF)}`, `Fly out to ${pick(r, FIELD)}`, `Line out to ${pick(r, INF)}`, `Pop up to ${pick(r, INF)}`]);
    if (o === "K") return pick(r, ["Strikeout swinging", "Strikeout looking"]);
    if (o === "1B") return `Single to ${pick(r, FIELD)}`;
    if (o === "2B") return pick(r, [`Double to ${pick(r, FIELD)}`, `Double down the ${pick(r, ["left", "right"])} field line`, "Double into the gap"]);
    if (o === "3B") return `Triple to ${pick(r, ["the right-center gap", "the left-center gap", "deep right"])}`;
    return WORD[o];
  }

  /* ---------- the rest of the game, and the games you don't play ---------- */
  // the sim's odds come from your development ratings (so gear, coaching and age show up in the box scores); the swing
  // you take yourself never reads them
  function rates(car, level) {
    const Lv = LV[level], dv = { con: L.dev(car, "con"), pow: L.dev(car, "pow"), eye: L.dev(car, "dis") };
    const g = (k) => ((dv[k] != null ? dv[k] : car.r[k]) - Lv.par) / 10, f = DEEP.formOf(car) * (0.6 - (L.dev(car, "cons") - 45) / 200), inj = car.injury && car.injury.through ? 0.85 : 1;
    const K = clamp(0.22 - 0.03 * g("con") - 0.015 * g("eye") - 0.02 * f, 0.08, 0.4);
    const BB = clamp(0.08 + 0.015 * g("eye"), 0.03, 0.18);
    const HR = clamp((0.028 + 0.011 * g("pow") + 0.004 * f) * inj, 0.003, 0.1);
    const T3 = clamp(0.004 + 0.003 * (g("spd") + DEEP.adj(car, "spd") / 10), 0, 0.02);
    const D2 = clamp(0.045 + 0.006 * g("pow") + 0.004 * g("con"), 0.02, 0.09);
    const S1 = clamp(0.145 + 0.02 * g("con") + 0.006 * g("spd") + 0.01 * f, 0.08, 0.24);
    const pl = car.pl;
    let base = { K, BB, HR, "3B": T3, "2B": D2, "1B": S1 };
    if (pl && pl.length >= 12) {
      // blend in your own at-bats: up to 60% across the last 80 appearances (a hot or cold stretch shows, ratings
      // steady it). From 33 on the ratings, which age, count for more
      const w = Math.min(0.6, pl.length / 150) * clamp(1 - Math.max(0, car.age - 32) * 0.12, 0.25, 1), n = pl.length, out = {};
      for (const k of Object.keys(base)) out[k] = base[k] * (1 - w) + (pl.filter((x) => x === k).length / n) * w;
      base = out;
    }
    // the sim plays it safe: the more of your at-bats you hand it, the more it strikes out and the less it hits.
    // Letting the sim bat should never beat playing
    const s = clamp(car.simShare || 0, 0, 1);
    if (s > 0) { base.K = clamp(base.K + 0.075 * s, 0, 0.5); base.BB *= 1 - 0.15 * s; base["1B"] *= 1 - 0.25 * s; base["2B"] *= 1 - 0.35 * s; base["3B"] *= 1 - 0.35 * s; base.HR *= 1 - 0.4 * s; }
    return base;
  }
  function outcome(car, r, level, clutch, live) {
    const p = rates(car, level || car.level); let x = r();
    if (clutch) { p.K = Math.max(0.05, p.K - clutch); p["1B"] += clutch * 0.7; p.HR += clutch * 0.3; } // the clutch specialty, late in a close game
    // Only mid-appearance handoffs. Weight walks and strikeouts relative to
    // balls in play, preserving hit mix, the original draw and all fresh sims.
    if (live && (live.b || live.s)) {
      const walk = p.BB * [1, 1.6, 3, 8][live.b] * [1, .8, .55][live.s];
      const strikeout = p.K * [1, .9, .7, .4][live.b] * [1, 1.6, 3][live.s];
      x *= 1 + walk - p.BB + strikeout - p.K;
      p.BB = walk;
      p.K = strikeout;
    }
    for (const k of ["HR", "3B", "2B", "1B", "BB", "K"]) { if (x < p[k]) return k; x -= p[k]; }
    return "OUT";
  }
  function simLine(car, o, r) {
    const l = blank(); l.pa = 1;
    if (o === "BB") l.bb = 1; else { l.ab = 1; if (o === "K") l.k = 1; if (o !== "OUT" && o !== "K") { l.h = 1; if (o !== "1B") l[STAT[o]] = 1; } }
    l.rbi = o === "HR" ? 1 + (r() < 0.4) + (r() < 0.15) : o === "2B" || o === "3B" ? +(r() < 0.45) + (r() < 0.1) : o === "1B" ? +(r() < 0.22) : o === "OUT" ? +(r() < 0.05) : o === "BB" ? +(r() < 0.03) : 0;
    const on = o === "1B" || o === "BB" || o === "2B" || o === "3B";
    if (o === "HR") l.r = 1; else if (on && r() < (o === "3B" ? 0.7 : o === "2B" ? 0.5 : 0.33)) l.r = 1;
    const spd = car.r.spd + DEEP.adj(car, "spd");
    if ((o === "1B" || o === "BB") && spd > 50 && r() < (spd - 50) / 120) l.sb = 1;
    if (o !== "K" && o !== "BB" && l.rbi < 4) l.rbi += DEEP.extraRBI(car, r);
    return l;
  }
  // simulate whole games you don't play (between featured games). Returns their line and each game's result
  // games of the current simulated stretch not yet on the league calendar (they're dated after the stretch)
  let simUndated = 0;
  function simGames(car, n, tag) {
    const tot = blank(); let w = 0; const res = [], boxes = [];
    const outer = simUndated; simUndated += n;
    try {
    for (let i = 0; i < n; i++) {
      // Bring the next appearance forward. The schedule spreads deferred dates
      // over later gaps, except in the final series where no spare slot exists.
      if(tag==="gap"&&car.level==="MLB"&&car.season.longYear&&car.season.feat-car.season.played>1&&
        ([100,200,300,400,500,600,700].includes(car.mlb.hr+tot.hr+1)||
        [500,1000,1500,2000,2500,3000,3500].includes(car.mlb.h+tot.h+1)))break;
      const r = rnd(`${car.seed}|bg|${car.year}|${car.level}|${car.season.played}|${car.n}|${tag || ""}|${i}`);
      const str = car.league ? W.byId(car.league, car.league.us).str : 0.5;
      // called up after a full year on the farm: a day off near the end, so nobody plays a 163rd game
      const full = car.level === "MLB" && car.season.longYear && car.season.stats.g + tot.g + car.season.feat - car.season.played >= W.teamGames("MLB");
      const benched = full || tag === "gap" && car.level === "MLB" && car.season.bench && rnd(`${car.seed}|bench|${car.year}|${car.n}|${i}`)() < BENCH_SKIP;
      if (benched) { const won = r() < str; if (won) w++; res.push(won); boxes.push({won,line:null}); continue; }
      if (car.injury && car.injury.rest) { car.injury.games--; if (car.injury.games <= 0) healed(car); const won = r() < str; if (won) w++; res.push(won); boxes.push({won,line:null}); continue; }
      // a big league regular sits now and then (more often past 31), as every everyday player does
      if (tag === "gap" && car.level === "MLB" && rnd(`${car.seed}|rest|${car.year}|${car.n}|${i}`)() < 0.05 + Math.max(0, car.age - 31) * 0.012) { const won = r() < str; if (won) w++; res.push(won); boxes.push({won,line:null}); continue; }
      const g = blank(); g.g = 1;
      const pas = r() < 0.3 ? 5 : 4;
      for (let k = 0; k < pas; k++) add(g, simLine(car, outcome(car, r), r));
      // Keep the game and injury draws in their original order. A late scratch
      // removes this simulated batting line and the hitter's effect on the win.
      const result = r(), scratch = injuryRoll(car, r);
      if (!scratch) add(tot, g);
      const won = scratch ? result < str : result < clamp(str + 0.025 * (g.h - 1.1) + 0.035 * g.hr, 0.25, 0.75); // one bat in a lineup of nine
      if (won) w++; res.push(won); boxes.push({won,line:scratch ? null : g});
      if (car.injury && car.injury.through) { car.injury.games--; if (car.injury.games <= 0) healed(car); }
    }
    } finally { simUndated = outer; }
    return { line: tot, w, l: res.length - w, res, boxes };
  }
  // Two long series at the one-third marks fill out the 162-game schedule.
  // Store the format on the season so saves already in progress keep their pace.
  function betweenGames(car) {
    const s = car.season;
    if (s.longYear) return 2 + Number(!s.mlbFrom && [18,36].includes(s.played));
    return s.debut ? 4 : car.level === "MLB" ? 3 : planOf(car.level).gap;
  }
  function injuryRoll(car, r) {
    if (car.injury || car.flags.injCD > 0 || (car.season.injN || 0) >= 2) return; // at most two knocks a season, a month apart
    if (r() < (80 - car.r.dur) / 3500 * (1 + Math.max(0, car.age - 32) * 0.15) * (car.perks && car.perks.nutri ? 0.5 : 1) * (car.perks && car.perks["eq-guard"] ? 0.7 : 1) * DEEP.hurt(car)) {
      const parts = ["wrist", "hamstring", "shoulder", "ankle", "oblique"], part = pick(r, parts), games = 6 + Math.floor(r() * 12);
      car.flags.injCD = 30; car.season.injN = (car.season.injN || 0) + 1;
      const roll = rnd(car.seed + "|medical|" + car.year + "|" + car.n), severity = roll();
      if (severity < .28) {
        news(car, `${car.p.name} sits out one game with a bruised ${pick(roll, ["shin","thumb","heel"])}. Day to day, no further treatment needed.`, "story");
        return true;
      }
      const remaining = car.season.feat - car.season.played;
      const available = car.season.longYear
        ? Math.max(0,(car.season.bigLeague || car.league).total - car.league.day - simUndated - remaining - 3)
        : Math.max(0, (remaining - 1) * betweenGames(car) - (car.season.ilPlayed || 0));
      if (severity > .88 && available >= 15) {
        const days = Math.min(available, 15 + Math.floor(roll()*16));
        const rehab = ({MLB:"AAA",AAA:"AA",AA:"A+","A+":"A",A:"R",R:"R"})[car.level];
        car.injury = { part, games:days, ask:true, rehab };
        car.pending.push({id:"injury", title:`Injured list · ${days} games`, text:`Your ${part} needs time to heal. The final three games include a rehab assignment with ${affiliate(car.club,rehab).full}.`, choices:[["rest","Begin recovery","Simulate rest and three rehab games"]]});
        return;
      }
      if (available < games) return; // not enough schedule left to sit out
      car.injury = { part, games, ask: true };
      const how = pick(r, [`The trainers say your ${part} needs about ${games} games of rest.`, `You felt it on a swing in the cage: your ${part}. The team doctor's guess is ${games} games.`, `The MRI is clean, but your ${part} is angry. About ${games} games, says the trainer, if you rest it.`, `You tweaked your ${part} running out a grounder. The trainers want ${games} games off.`]);
      car.pending.push({ id: "injury", title: pick(roll, [`Sore ${part}`, `Trainer’s report · ${part}`, `A setback for your ${part}`, `Lineup decision · ${part}`]), text: `${how} Playing through affects simulated power only.`, choices: [["rest", "Rest it", "Miss the games, come back at full strength"], ["through", "Play through it", "Stay in the lineup, with less pop until it heals"]] });
    }
  }
  function healed(car) { news(car, `${car.p.name} is back to full strength after the ${car.injury.part} trouble.`, "story"); car.injury = null; }

  // the game you played (and the at-bats you let the sim play) are done: the final score, your line, the story
  // Teammate runs are already in the inning totals. Attribute a run to the
  // hitter only when enough teammates scored to bring them around in order.
  function basePath(car, g, sc, kind, line, walkoff) {
    if (!["1B","2B","3B","BB"].includes(kind)) return;
    line.r = line.sb = 0;
    if (walkoff) return;
    const ahead = Math.max(0, sc.runners.filter(Boolean).length - line.rbi);
    const single = kind === "1B" || kind === "BB";
    if (single && !ahead && rnd(g.key + "|steal|" + g.i)() < clamp((car.r.spd - 38) / 210, 0, .22)) line.sb = 1;
    const budget = g.home && sc.inn === 9 ? Math.min(g.line.us[8], sc.them + 1 - sc.us - line.rbi) : g.line.us[sc.inn - 1];
    if (budget > ahead) line.r = 1;
  }

  function finalScore(g, line) {
    let us = runsThrough(g.line.us, 9) + g.mine + g.pas.filter((p) => p.sim).reduce((a, p) => a + p.runs, 0), them = runsThrough(g.line.them, 9);
    // No bottom ninth with a lead, and no teammate runs after a walk-off.
    if (g.home) {
      const throughEight = runsThrough(g.line.us, 8) + g.pas.filter(p => p.inn < 9).reduce((n,p) => n + p.runs, 0);
      if (throughEight > them) us = throughEight;
      else if (g.walkoff) us = throughEight + g.pas.filter(p => p.inn === 9).reduce((n,p) => n + p.runs, 0);
      else us = Math.min(us, them + 1);
    }
    let extra = 0;
    if (us === them) { const r = rnd(g.key + "|extra"); const x = r(); extra = x < 0.6 ? 10 : x < 0.88 ? 11 : 12; /* with a runner starting on second, most extra-inning games end in the tenth */ if (r() < 0.5 + 0.03 * line.h) us++; else them++; }
    return { us, them, extra };
  }

  function finishGame(car) {
    const g = car.game, line = blank(); line.g = 1;
    car.armFirst = g.arms.map((a) => a.name.split(" ")[0]).concat(car.armFirst || []).slice(0, 6); // the next few opponents get other first names
    for (const p of g.pas) add(line, p.line);
    let { us, them, extra } = finalScore(g, line);
    if (extra) { // extra innings: your spot comes up once more, with the runner who starts the inning on second
      const r = rnd(`${g.key}|xpa`), o = outcome(car, r, null, 0), l = simLine(car, o, r), t = Math.min(us, them);
      const runs = o === "HR" ? 2 : o === "2B" || o === "3B" ? 1 : o === "1B" ? +(r() < 0.6) : 0;
      l.rbi = runs; l.r = o === "HR" ? 1 : 0;
      if (runs) { us = t + runs; them = t; }
      const walkoff = !!runs && g.home, inn = runs && g.home ? extra : 10, w = simWord(o, runs, r);
      if (walkoff) g.walkoff = true;
      g.pas.push({ kind: o, label: w, banner: walkoff ? "Walk-off " + w.toLowerCase() : w, runs, sim: true, line: l, inn, arm: 1, walkoff, extra: true });
      add(line, l);
    }
    // The deciding run is the go-ahead run after the final tie. The other
    // hitters in an inning score after the featured appearances (scoreAt).
    let ours=0, theirs=0, decisive=false;
    for (let inning=1; inning<=9; inning++) {
      if (g.home) theirs += g.line.them[inning-1] || 0;
      for (const pa of g.pas) if (pa.inn===inning) {
        if (ours<=theirs && ours+pa.runs>theirs) decisive = ours+pa.line.rbi>theirs;
        ours+=pa.runs;
      }
      if (ours<=theirs) decisive=false;
      ours+=g.line.us[inning-1] || 0;
      if (!g.home) theirs+=g.line.them[inning-1] || 0;
      if (ours<=theirs) decisive=false;
    }
    const gwrbi = us>them && !extra && !g.walkoff && decisive;
    const won = us > them;
    car.season.played++; car.n++;
    if (!g.post) { car.season[won ? "w" : "l"]++; addSeason(car, line, car.level); } else { add(car.postStats, line); add(car.season.postLine || (car.season.postLine = blank()), line); }
    if (car.season.showcase) add(car.season.showcase, line);
    const hr0 = g.pas.find((p) => p.kind === "HR" && p.dist);
    const aceH = g.pas.filter((p) => p.ace && ["1B", "2B", "3B", "HR"].includes(p.kind)).length;
    const recap = { opp: g.opp.full, oppId: g.opp.id, home: g.home, us, them, won, extra, walkoff: !!g.walkoff, gwrbi, line, pas: g.pas, town: g.town, level: car.level, n: car.season.played, crowd: g.crowd, hrDist: hr0 ? hr0.dist : null, ace: g.ace, aceH, post: !!g.post, label: g.label || null };
    if (g.ace) { const ap = g.pas.filter((p) => p.ace); recap.aceLine = ap.length ? ap.map((p) => p.banner.toLowerCase()).join(", ") : null; }
    car.season.games.push({ won, us, them, opp: g.opp.id, h: line.h, ab: line.ab, d: line.d, t: line.t, hr: line.hr, rbi: line.rbi, bb: line.bb, k: line.k, lv: car.level, post: g.post || undefined, town: g.town || undefined, ace: g.ace || undefined });
    if (car.season.games.length > 90) car.season.games.shift();
    if (car.injury && car.injury.through) { car.injury.games -= 1; if (car.injury.games <= 0) healed(car); }
    if (car.flags.injCD > 0) car.flags.injCD--;
    if (!g.post) car.lvGames++;
    if (!g.post && car.level === "MLB" && car.mlbRunway > 0) car.mlbRunway--;
    records(car, line, recap);
    if (!g.post) Y.mark(car, line, g.opp.full);
    recap.scouts = scoutNote(car, line, recap);
    const park = FARM_PARK[car.level] || (car.level==="COL" ? (g.home?car.collegeName:g.opp.full)+" Field" : S.parks?.byId[parkFor(car,g)]?.name);
    if (park) {
      const log = car.visits ||= {};
      const notes = {R:"Families bring their own chairs.",A:"The tank lights up beyond the grass.","A+":"Three stacks frame left field.",AA:"Fans keep score from the warehouse windows.",AAA:"Hotel guests can watch from the roof.",COL:"Look for the campus tower."};
      const entry = log[park+" · "+(g.home?teamFor(car,car.level).full:g.opp.full)] ||= {g:0,h:0,hr:0,w:0,note:notes[car.level] || S.parks?.byId[parkFor(car,g)]?.note || ""};
      entry.g++; entry.h+=line.h; entry.hr+=line.hr; entry.w+=Number(won);
    }
    if (!g.post) {
      const s = car.season, score = line.h + line.d + 2*line.t + 3*line.hr + line.rbi + line.bb;
      if (!s.best || score > s.best.score) s.best = {score,opp:g.opp.full,line,quote:recap.scouts};
      s.dry = line.h ? 0 : (s.dry || 0) + Number(line.ab>0);
      s.longestDry = Math.max(s.longestDry || 0,s.dry);
    }
    if (line.hr) {
      recap.celeIndex = car.celeCaption || 0;
      car.celeCaption = (recap.celeIndex + 1) % 5;
    }
    if (car.level !== "COL" && car.league && !g.post) W.day(car.league, { won, opp: g.opp.id });
    if (g.town) (car.flags.townLevels ||= {})[car.level] = true;
    if (g.town && car.p.town) news(car, `Hometown night, ${car.year}: ${["a busload", "two busloads", "a caravan", "half the street"][car.year % 4]} from ${car.p.town} came out to see ${car.p.name}${line.h ? ` and saw ${line.h} hit${line.h > 1 ? "s" : ""}` : ""}.`, "home");
    const cover=L.cover(car, recap);
    if(cover && car.news[0]?.t===cover){
      car.news[0].gameId=car.n;
      car.news[0].team=true;
      car.news[0].rival=!!g.ace || (car.level==="MLB" && g.opp.id===car.rival?.club && car.rival.level==="MLB");
    }
    if (g.cele && line.hr && !(car.cool.cele > car.n)) { car.cool.cele = car.n + 14; const cl = celeLine(car, g); if (cl) news(car, cl, "fun"); }
    rivalTick(car);
    challengeCheck(car, line);
    life(car, recap, line, g);
    story(car, recap);
    L.beats(car, recap);
    L.react(car, recap);
    // daily goals count only the at-bats you played yourself
    const mine = g.pas.filter((p) => !p.sim), mineLine = blank(); for (const p of mine) add(mineLine, p.line);
    L.daily(car); recap.daily = L.dailyTick(car, "game", { mine: mine.length ? { line: mineLine, won, aceH: mine.filter((p) => p.ace && ["1B", "2B", "3B", "HR"].includes(p.kind)).length } : null });
    DEEP.afterGame(car, g, recap, helpers(car));
    J.game(car,g,recap,mine);
    logBoxes(car,[{gameId:car.n,opp:g.opp.full,won,line,session:g.session,score:us+"–"+them,day:g.post?null:car.league?.day}]);
    car.game = null;
    if (g.post) { postGame(car, won, recap); DEEP.dayDone(car, g, recap, helpers(car)); car.last = recap; return recap; }
    // between this game and the next: the games you don't play
    // On a recall the farm schedule may leave fewer games than the MLB calendar.
    // Spread the outstanding team dates across the remaining featured games.
    const scheduled = betweenGames(car);
    const consumed = Math.min(scheduled, car.season.ilPlayed || 0);
    if (consumed) car.season.ilPlayed -= consumed;
    const left = car.season.feat - car.season.played;
    const gap = car.season.longYear && left > 0
      ? Math.max(0, Math.floor(((car.season.bigLeague || car.league).total - car.league.day - left) / left))
      : scheduled - consumed;
    if (gap && car.season.played < car.season.feat) {
      const bg = simGames(car, gap, "gap");
      addSeason(car, bg.line, car.level,true); car.season.w += bg.w; car.season.l += bg.l; recap.between = bg;
      const twin=car.level==="MLB"&&car.league.day<82&&car.league.day+bg.boxes.length>=55&&bg.boxes.length>=2&&!car.season.twin;
      if(twin) car.season.twin=car.league.day+1;
      if (car.league) for (const box of bg.boxes) {
        const i=bg.boxes.indexOf(box);
        if(twin&&i<2)box.session="Doubleheader · "+(i?"nightcap":"day game");
        box.opp = W.day(car.league,{won:box.won,opp:twin&&i===1?bg.boxes[0].opp:null});
        box.day = car.league.day;
      }
      logBoxes(car,bg.boxes);
    }
    // sent down for a while: the big league club keeps playing without you
    if (car.season.bigLeague && car.league) W.catchUp(car.season.bigLeague, Math.max(0, Math.min(car.league.day, car.season.bigLeague.total) - car.season.bigLeague.day));
    if (car.level === "MLB") { midseason(car); recap.deal = deadline(car); recap.option = optionDown(car); }
    recap.promo = progress(car);
    DEEP.dayDone(car, g, recap, helpers(car));
    car.last = recap;
    return recap;
  }
  // personal records, streak trophies, milestones
  function records(car, line, g) {
    const pr = car.pr;
    for (const [k, f] of [["hGame", "h"], ["hrGame", "hr"], ["rbiGame", "rbi"]]) if (line[f] > 0 && (!pr[k] || line[f] > pr[k].v)) pr[k] = { v: line[f], y: car.year, lv: car.level, opp: g.opp };
    // the milestone trophies count big league numbers only, like the record books do
    const pro = car.level === "MLB", tot = car.mlb || blank();
    if (pro) { if (tot.h >= 500) trophy(car, "hits500"); if (tot.h >= 1000) trophy(car, "hits1000"); if (tot.hr >= 100) trophy(car, "hr100"); if (tot.hr >= 200) trophy(car, "hr200"); }
    for (const [n, id, t] of [[500, "m500h", "500 big league hits"], [1000, "m1000h", "1,000 big league hits"]]) if (pro && tot.h >= n && !car.book.some((m) => m.id === id)) L.memory(car, id, { kind: "mile", title: t, head: `${car.p.name} reaches ${t}`, text: `Hit number ${n}, against the ${g.opp}. ${car.flags.ball === "hall" ? "The ball is headed to the Hall of Fame." : car.flags.ball === "family" ? "The ball is headed to Mom's shelf." : "The ball is in the locker."}`, stats: `${tot.h} H · ${tot.hr} HR`, gold: n >= 1000 });
    for (const [n, id, t] of [[100, "m100hr", "100 big league homers"], [200, "m200hr", "200 big league homers"]]) if (pro && tot.hr >= n && !car.book.some((m) => m.id === id)) L.memory(car, id, { kind: "mile", title: t, head: `${car.p.name} hits number ${n}`, text: `Against the ${g.opp}. The scoreboard said ${n}. The crowd said more.`, stats: `${tot.hr} HR`, gold: n >= 200 });
  }
  function celeLine(car, g) {
    const c = car.p.celebrate, nm = car.p.name, k = (car.celeN = (car.celeN || 0) + 1), v = k % 3;
    if (k > 3 && k % 25) return ""; // each joke once early on, then only now and then: a joke told every week stops being one
    if (c === "Bat flip") return [`${nm}'s bat flip after the homer traveled an estimated 31 feet. The pitcher watched it the whole way.`, `${nm} flipped the bat so high the first-base coach had to wait for it to come down.`, `Bat flip watch: ${nm}'s landed handle-first and stuck. The grounds crew is framing the divot.`][v];
    return c === "Bat flip" ? "" :
      c === "Slow trot" ? `${nm}'s home run trot took 28.4 seconds. The pitcher's team timed it. Everyone timed it.` :
      c === "Point to the sky" ? `${nm} pointed to the sky rounding third. ${car.p.town ? `Somewhere in ${car.p.town}, a whole family pointed back.` : "Nice touch."}` :
      c === "Helmet tap" ? `${nm} tapped the helmet crossing home: all business. Old-school scouts approve.` : `${nm} led a full dugout dance after the homer. The manager pretended not to see it.`;
  }
  // the rest of life: money, fans, streaks, trophies, awards, the prospect list, and a choice or a news item now and then
  const SALARY = { COL: 0, R: 19000, A: 26000, "A+": 28000, AA: 31000, AAA: 36000, MLB: 760000 };
  function salary(car) { return car.level === "MLB" && car.contract ? car.contract.salary : SALARY[car.level]; }
  function life(car, g, line, game) {
    const r = rnd(`${car.seed}|life|${car.n}`), lv = car.level, pro = lv !== "COL";
    if (pro && !g.post) {
      car.proGames++;
      const periods=car.season.longYear && car.level==="MLB" ? MLB_FEAT : car.season.debut ? DEBUT_FEAT*2 : car.season.feat;
      const annual=salary(car), pay=Math.round(annual*0.72/periods);
      car.salaryTotal=(car.salaryTotal||0)+pay;
      L.pay(car,pay,LV[car.level].name+" salary after taxes",Math.round(annual/periods));
    }
    const df = (line.hr ? 2 : 0) + (line.h >= 3 ? 2 : 0) + (g.walkoff ? 5 : 0) + (g.post && line.h ? 2 : 0) - (line.h === 0 && line.k >= 3 ? 1 : 0);
    car.fans = clamp(car.fans + L.fanMove(car, df), 0, 100);
    // between big nights, the buzz settles toward what's normal at this level; never downward on a night you won or got a hit
    const settle = (15 + 9 * LV[lv].i - car.fans) * 0.04;
    if (settle > 0 || !(g.won || line.h)) car.fans += settle;
    car.rep = clamp((car.rep || 0) + (line.hr || line.h >= 2 ? 1.4 : line.h ? 0.6 : line.k >= 2 ? -0.5 : 0) * (lv === "COL" ? 1.5 : 1), 0, 100);
    // as in the record book, a game of nothing but walks neither helps nor ends a hitting streak
    const walked = !line.h && line.pa > 0 && line.bb === line.pa;
    if (!walked) car.streak = line.h ? car.streak + 1 : 0;
    // the streak makes the news at 10 once a season, and from 15 on only when it's a new career best
    if (!walked && ((car.streak === 10 && !car.season.s10 && (car.s10n || 0) < 2 && (car.season.s10 = 1) && (car.s10n = (car.s10n || 0) + 1)) || (car.streak >= 15 && car.streak % 5 === 0 && car.streak > ((car.pr.streak && car.pr.streak.v) || 0)))) news(car, `${car.p.name} has hit safely in ${car.streak} straight featured games.`, "big", "priya");
    if (car.streak >= 20) trophy(car, "streak20");
    if (!car.pr.streak || car.streak > car.pr.streak.v) car.pr.streak = { v: car.streak, y: car.year, lv };
    // trophies
    const kinds = game.pas.map((p) => p.kind);
    if (pro && (line.h || car.season.stats.h)) trophy(car, "firstHit"); if (pro && (line.hr || car.season.stats.hr)) trophy(car, "firstHR"); // a hit or homer in a simulated game counts too: the stat line says so
    if (line.h >= 3) trophy(car, "threeHit"); if (line.hr >= 2) trophy(car, "twoHR"); if (g.walkoff) trophy(car, "walkoff");
    if (game.pas.some((p) => p.kind === "HR" && p.runs >= 4)) trophy(car, "slam");
    if (["1B", "2B", "3B", "HR"].every((k) => kinds.includes(k))) { trophy(car, "cycle"); news(car, `THE CYCLE. ${car.p.name} hits for the cycle: single, double, triple and homer in one night.`, "big", "sunny"); L.memory(car, `cycle${car.n}`, { kind: "mile", title: "The cycle", head: "Single, double, triple, homer", text: `Against the ${g.opp}. The official scorer double-checked. Then triple-checked.`, gold: true }); }
    // player of the week: a big stretch over the last three featured games
    const l3 = car.season.games.slice(-3), h3 = l3.reduce((a, x) => a + x.h, 0), hr3 = l3.reduce((a, x) => a + x.hr, 0);
    if (!g.post && l3.length === 3 && (h3 >= 7 || hr3 >= 3) && !(car.cool.potw > car.n) && !car.season.potw) { car.cool.potw = car.n + 16; car.season.potw = 1; award(car, `${lv === "MLB" ? W.LG[car.club] : LV[lv].name} Player of the Week`, "potw"); }
    // the All-Star break, halfway through a minor league season
    if (pro && lv !== "MLB" && car.season.played === 10 && !car.season.debut) {
      const s = slash(car.season.byLevel[lv] || blank());
      if (s.ops >= 0.84 || (car.fans >= 70 && s.ops >= 0.76)) { award(car, `${LV[lv].name} All-Star`, "allstar"); car.scenes.push("allstar"); if (!car.book.some((m) => m.id === "allstar")) L.memory(car, "allstar", { kind: "award", title: "First All-Star selection", head: `${car.p.name}, ${LV[lv].name} All-Star`, text: "Your dad wore a jersey with your name on it. Spelled wrong. Nobody cared.", stats: `${f3(s.avg)} AVG · ${f3(s.ops)} OPS` }); }
    }
    rankUpdate(car);
    if (!X.afterGame(car, g, helpers(car))) ST.afterGame(car, Object.assign({}, line, { walkoff: g.walkoff }), r, helpers(car));
  }
  function trophy(car, id) { if (!car.trophies[id]) { car.trophies[id] = { y: car.year, age: car.age }; const t = ST.TROPHIES.find((x) => x[0] === id); if (t) news(car, `Trophy case: ${t[1]}.`, "trophy"); } }
  function award(car, name, id) { car.awards.push({ y: car.year, name }); DEEP.tell(car, "AWARD_WON", `award-${car.year}-${name}`, { significance: name, intensity: /Most Valuable|World Series/.test(name) ? 3 : /Week/.test(name) ? 1 : 2, data: { y: car.year, name } }); if (id) trophy(car, id); news(car, `${car.p.name} is named ${name}.`, "big", "sunny"); }
  // the prospect list: young, good, high up the ladder, and hitting
  function rankScore(car) { const s = slash(car.season.stats.pa >= 30 ? car.season.stats : car.career); return ovr(car) + Math.max(0, 25 - car.age) * 1.3 + LV[car.level].i * 2.2 + clamp((s.ops - 0.72) * 30, -6, 8) + (car.draft && car.draft.pick <= 30 ? 2 : 0) + (car.rep || 0) / 25; }
  function rankUpdate(car) {
    if (car.level === "COL" || car.level === "MLB") return;
    const rk = clamp(Math.round(400 * Math.exp(-(rankScore(car) - 52) / 6)), 1, 999), was = car.rank;
    car.rank = rk; if (car.bestRank == null || rk < car.bestRank) car.bestRank = rk;
    for (const [n, txt] of [[100, "cracks the top 100 prospects"], [50, "is now a top-50 prospect"], [10, "is a top-10 prospect in all of baseball"]])
      if (rk <= n && (was == null || was > n)) {
        // the first time is the story; slipping out and climbing back is a smaller one, told once more and then left alone
        const on = car.rankTold || (car.rankTold = {}), k = on[n] = (on[n] || 0) + 1;
        if (k === 1) news(car, `${car.p.name} ${txt} (No. ${rk}).`, "big", "priya"); else if (k === 2) news(car, `Back on the list: ${car.p.name} returns to the top ${n} prospects, at No. ${rk}.`, "", "priya");
      }
    if (rk <= 10) trophy(car, "top10");
  }
  // what the story can touch, in small steps
  const DEVK = { con: "con", pow: "pow", eye: "dis", dis: "dis", clu: "clu", cons: "cons", lead: "lead" };
  function helpers(car) {
    const t = car.crewInfo || {};
    const H = { nm: car.p.name, team: t.name || "club",
      news: (x, k, by) => news(car, x, k || "story", by), fans: (d) => { car.fans = clamp(car.fans + L.fanMove(car, DEEP.gain(car, "fans", d)), 0, 100); }, chem: (d) => { car.chem = clamp(car.chem + DEEP.gain(car, "chem", d), -3, 3); },
      trust: (d) => { car.trust = clamp(car.trust + DEEP.gain(car, "trust", d), -3, 3); }, grow: (k, d) => L.grow(car, k, d), form: (d) => { car.form = clamp(car.form + d, -1, 1); },
      // the story's ratings changes go to the development ratings (never the swing); speed, fielding and durability are the sim's
      bump: (k, d) => (DEVK[k] ? L.grow(car, DEVK[k], d) : bump(car, k, d)),
      cash: (d, why) => L.pay(car, d, why || (d > 0 ? "Story" : "Story expense")), flag: (k) => { car.flags[k] = 1; }, trophy: (id) => trophy(car, id),
      rep: (d) => { car.rep = clamp((car.rep || 0) + d, 0, 100); }, lead: (d) => L.grow(car, "lead", d), rel: (id, d, note) => L.rel(car, id, d, note),
      memory: (id, o) => L.memory(car, id, o), post: (o) => L.post(car, o), pv: (m) => L.pv(car, m),
      mentor: (d) => L.mentorWork(car, d) };
    return H;
  }
  function buy(car, id) { return L.buy(car, id, helpers(car)); }
  function stint(car,line,level){
    if(level==="COL") return;
    const key=car.year+" · "+car.club+" · "+level;
    add((car.stints||={})[key]||=blank(),line);
  }
  // Classify whole games. A featured game can contain auto-played plate appearances.
  function trackSource(season,level,line,sim){
    const sources=season.bySource ||= {};
    const bucket=sources[level] ||= {featured:blank(),between:blank()};
    add(sim?bucket.between:bucket.featured,line);
  }
  function addSeason(car, line, level,sim=false) {
    trackSource(car.season,level,line,sim);
    stint(car,line,level);
    add(car.season.stats, line); add(car.career, line);
    add(car.season.byLevel[level] || (car.season.byLevel[level] = blank()), line);
    if (level === car.level) add(car.lvStats, line);
    if (level === "MLB"){add(car.mlb, line); J.marks(car,line,sim||!!car.game?.pas?.some(p=>p.sim));}
  }
  // Track the line, independent of its speaker and any numbers filled in today.
  function scoutNote(car, line, g) {
    const r = rnd(car.seed + "|note|" + car.n), pool = [];
    const coach = car.crew?.coach || "Your hitting coach", boss = car.crew?.mgr || "The manager";
    const mate = car.level === "MLB" ? "A veteran at the next locker" : car.crew?.mate || "A teammate";
    const scout = car.level === "COL" ? "An area scout" : car.level === "MLB" ? "The bench coach" : "The farm director";
    const add = (key, weight, speaker, ...lines) => lines.forEach((text,i)=>pool.push({id:key+i, weight, speaker, text}));
    const margin = Math.abs(g.us-g.them), gap = line.d+line.t, on = line.h+line.bb;
    const recent = car.season.games.slice(-5).filter(x=>x.lv===car.level && !!x.post===g.post);
    const prior = recent.slice(0,-1);
    if (g.walkoff) {
      add("walkoff",12,mate,"I lost a shoe getting over the rail. Anybody seen a left cleat?",
        "I had the water cooler ready. I forgot how heavy those things are.",
        "Somewhere under that pile I heard somebody ask if the run counted.");
      add("end",12,boss,"I had my pencil out for the next inning. Best thing I did all night was put it down.",
        "I watched the runner touch home. Then I let myself jump.");
    }
    if (g.post) add("oct",9,boss,"In October you remember every out. I’ll be awake awhile.",
      "I can still hear that crowd in here with the door shut.", "That’s a whole month of baseball packed into one game.");
    if (g.town) add("town",10,mate,"I met about twelve people who taught you to hit. Which one do I thank?",
      "Your section knew the walk-up song better than you did.", "I think the whole bus wanted a picture by the dugout.");
    if (g.aceH) add("ace",9,coach,"Remember when we used to pause the tape on that release point? You picked it up just fine today.",
      "Keep that clip. Next time we face that arm, that’s where we start.");
    if (line.hr>=2) add("pair",10,mate,"I barely sat down after the first one.", "How many baseballs do you think they brought?",
      "After the second one I started watching the outfielders. Best seats in the house.");
    if (g.hrDist) add("deep",7,mate, g.hrDist+" feet. I’m sending that clip to the group chat.",
      "I had the distance wrong by a mile. They put up "+g.hrDist+" and I owed the bullpen lunch.");
    if (line.hr) {
      add("power",6,coach,"Listen to the sound right there. That’s the sweet spot.", "Watch how quiet the head stays on that homer.",
        "That’s the swing I want on film for tomorrow.", "Remember how little effort that took. That’s your power swing.");
      add("homer",6,mate,"I called it. Ask anybody who wasn’t sitting next to me.", "I turned to grab my glove and missed the whole flight.",
        "The best part of that homer was the look on the pitcher’s face.", "The bullpen wants a heads-up next time.");
      if (!g.won) add("soloLoss",8,boss,"Hard to enjoy a homer in a loss. Give it a day. That swing’s worth keeping.");
    }
    if (line.t) add("three",8,mate,"When you rounded second, everybody on the bench started running in place.",
      "How long did it take you to get your breath back at third?");
    if (gap) add("gap",6,coach,"That’s why we run hard out of the box. Those extra bases add up.",
      "Replay that turn at first. That’s how you keep your speed.", "I like seeing dirt on the uniform before the throw gets back in.");
    if (line.h>=3) add("big",8,scout,"I ran out of room on the hit chart.", "That third hit sold me. Pitchers were running out of ideas.",
      "Every time I looked down to write something, there was another hit.");
    if (line.h>=2) add("multi",5,mate,"Save a couple for the rest of us.", "You spent more time on the bases than on this bench.",
      "I’m borrowing that bat tomorrow.", "Next time you get to first, ask if they charge rent.");
    if (g.gwrbi) add("edge",7,boss,"That put us ahead for good.", "That’s the bat I want up with runners on.",
      "That’s the swing that gave us the lead.");
    if (line.rbi) add("runs",5,coach,"Getting somebody home changes the whole dugout.", "There’s a happy baserunner who owes you dinner.",
      "Everyone sees the RBI. I want you to remember the approach.", "Good to put a run on the board with that chance.");
    if (line.bb) add("pass",5,coach,"I’ll take that walk every time.", "You made them come into the zone. Keep doing it.",
      "Sometimes the best swing is the one you put the brakes on.", "That walk goes on our tape for the young hitters.");
    if (line.bb>=2) add("eye",7,scout,"Two walks tell me plenty about the strike zone.", "That’s a tough out even with the bat on the shoulder.");
    if (line.k>=2) add("miss",5,coach,"Tomorrow we start every round with two strikes.", "Let’s look at the pitches just before those strikeouts.",
      "I want to see where your front foot lands with two strikes.", "We’ll slow the tape down. Let’s find where the timing went.");
    if (line.h && prior.length>=2 && prior.slice(-2).every(x=>!x.h)) add("break",9,mate,
      "There it is. You can stop rearranging the bats now.", "Been a couple games. Good to see you smile at first again.");
    if (recent.length===5 && recent.every(x=>x.h)) add("roll",7,scout,"Five featured games, a hit in each. That’s a pretty good sample.",
      "I pulled the last five games we featured. There’s a hit on every card.");
    if (!line.h) {
      add("dry",4,coach,"Leave the zero here. We’ve got a fresh bucket in the morning.", "Give me one pitch you’d like back. We’ll start there.",
        "Don’t rebuild a swing on the ride home.", "I’d rather watch the tape with you before we change anything.",
        "Start with the feet tomorrow. The hands can wait.", "Pick one spot to attack next time up.");
      add("cold",4,mate,"You can have my lucky socks. Fair warning, they’re undefeated in the laundry basket.",
        "I’ve had days like that. Breakfast still tastes good tomorrow.", "I’ll throw to you early if you want some extra swings.",
        "I’m bringing two coffees to the cage tomorrow.", "Keep the bat. Change the walk-up song if you have to.");
      if (!on && line.ab) add("zero",4,boss,"We’ve all worn that collar. Hang it up on the way out.",
        "A day without a hit feels longer than it is.", "Nobody here expects you to carry every inning.");
    } else {
      add("hit",4,coach,"Tell me what you saw on the hit while it’s still fresh.", "I’d like to freeze that swing right at contact.",
        "Let’s start tomorrow’s cage work with the swing that got you aboard.", "Keep the feel of that one in your hands.",
        "You found a way through. Now tell me which pitch you were looking for.");
      add("aboard",4,boss,"I like having you on base. Gives me a few more signs to use.", "A hit buys the next hitter a little breathing room.",
        "Getting on gives the other dugout something to think about.", "That hit got our bench up on the rail.");
    }
    if (!line.k && line.ab) add("contact",4,scout,"No strikeouts on my sheet. Made the defense work.", "I put a circle around the zero in the K column.",
      "Every at-bat ended with a ball in play or over the fence. I like that.");
    if (margin===1) add("close",4,boss,"One run. I can think of six places that game turned.",
      "I must’ve checked the scoreboard fifty times.", "That’s a game where one extra ninety feet matters.");
    if (g.extra) add("extra",6,mate,"I ate my emergency sandwich in the tenth.", "My legs were asking when the bus leaves.");
    if (g.won) add("win",3,boss,"The music’s a little louder in there tonight.", "Put a W in the book and hand me tomorrow’s lineup sheet.",
      "I’m giving the game ball to the whole room.", "I like a clubhouse where everybody wants to talk after the last out.",
      "Wins like that make the early alarm a little easier.", "We’ll take that one and let the other guys watch the replay.");
    else add("loss",3,boss,"I’ll wear that one. You get some sleep.", "I’ve got a couple decisions to go over myself.",
      "It’s quiet in there. Give everybody a minute.", "Nobody needs a speech after that one.",
      "We’ll go through the tough innings together.", "I hate signing the bottom of a card like that.");
    const stage = {
      COL:["Draft rooms want to know what happens after a tough pitch. I watched the next swing.", "My phone’s been buzzing since the first inning. Everybody wants the report.", "I came to see the tools. Stayed to watch the routine."],
      R:["You’re learning how to play every day. Start by getting some sleep.", "There are no secrets on a back field. I can hear you thinking."],
      A:["First full season’s a grind. Learn how to pack a good bus pillow.", "I want to see what travels when we leave this park."],
      "A+":["Double-A scouts ask about adjustments. What did you change today?", "The next level will test that plan with two strikes."],
      AA:["Up here they’ve got a book on you by the second series.", "Triple-A called for the video. I sent every at-bat."],
      AAA:["The big club gets this tape before we leave the park.", "When the phone rings, they’ll ask how you handle a short turnaround."],
      MLB:car.svc<2 ? ["You can stop checking the nameplate. That locker’s yours.", "Save the lineup card. You’ll want it someday.", "Everybody looks up at the third deck the first year."] :
        ["The young guys watch how you handle nights like this.", "A rookie asked for your cage time. Wants to see how you prepare.", "You’ve seen this league change. What are they trying against you now?"]
    };
    add(car.level+(car.svc<2?"early":"late"),3,scout,...stage[car.level]);
    const answers = {
      grinder:["I wrote down the pitch I wanted back. It’s on the first page for tomorrow.", "I’ve got time for one question. The cage is still open.", "I want to see the side angle before I tell you how it felt."],
      quiet:["I’ll call home first. They get the long version.", "I heard the bench. Everything else went quiet.", "I remember the seams better than the score."],
      clown:["I’d like to thank the person who finally fixed the coffee machine.", "I promised a short interview. How am I doing?", "My agent said to mention the team. Great team. Can I eat now?"],
      showman:["Did you get my good side? Trick question.", "That front row was giving me a hard time. I love that.", "You hear your name over those speakers and you stand a little taller."]
    };
    add("answer",4,"You",...(answers[car.p.personality] || answers.grinder));
    const history = car.quoteHistory ||= [];
    // Prefer fresh lines, then the least recently used options if a result repeats.
    const age = q => history.includes(q.id) ? history.length-history.lastIndexOf(q.id) : Infinity;
    const freshest = Math.max(...pool.map(age));
    const eligible = pool.filter(q=>age(q)>=Math.min(54,freshest));
    const best = Math.max(...eligible.map(q=>q.weight));
    const choices = eligible.filter(q=>q.weight>=best-(best>=7?0:2));
    const q = pick(r,choices);
    history.push(q.id);
    if (history.length>53) history.shift();
    return q.speaker+' · “'+q.text+'”';
  }

  /* ---------- the background story: it changes with what happens ---------- */
  function story(car, g) {
    const R = car.recent, last = car.season.games.slice(-3), r = rnd(`${car.seed}|story|${car.n}`);
    // a slump: no hits in the last ten at-bats you played
    if (R.length >= 10 && R.slice(-10).every((v) => v === 0) && !car.flags.slump && car.season.slumpN) {
      // the second slump of a season is a line in the paper, not another sit-down
      car.flags.slump = 6; car.season.slumpN++;
      news(car, `${car.p.name} is 0 for ${R.slice().reverse().findIndex((v) => v !== 0) < 0 ? R.length : R.slice().reverse().findIndex((v) => v !== 0)} and working through it.`, "story");
    } else if (R.length >= 10 && R.slice(-10).every((v) => v === 0) && !car.flags.slump) {
      car.flags.slump = 6; car.flags.slumpAt = car.level; car.season.slumpN = 1;
      if (!car.lvObj.some((o) => o.id === "bounce")) car.lvObj.push({ id: "bounce", t: "Bounce back from the slump: a multi-hit game", done: false });
      const talks = car.slumpTalks || 0;
      if (talks >= 4) news(car, `${car.p.name} is 0 for 10 and working through it. ${pick(r, ["Same routine, same cage time.", "No changes, just more swings.", "Seen this before. It passes."])}`, "story");
      else {
        // the hitting coach has a different idea each time
        const coach = car.crew?.coach ? `Hitting coach ${car.crew.coach}` : "Your hitting coach", idea = SLUMP[talks];
        car.slumpTalks = talks + 1; car.slumpIdea = talks; g.slumpTalk = true;
        car.pending.push({ id: "slump", idea: talks, title: talks === 0 && car.level !== "COL" ? "Your first pro slump" : "In a slump", text: `${pick(r, ["Nothing's falling.", "Ten at-bats, no hits. The bat feels heavy.", "Line drives right at people, then the strikeouts.", "The box score has a lot of zeros in it lately."])} ${coach} pulls you aside: “${idea[0]}”`, choices: [["fix", idea[1], idea[2]], ["trust", idea[3], idea[4]]] });
      }
    } else if (car.flags.slump) car.flags.slump--;
    // a hot streak: three straight multi-hit games
    if (last.length === 3 && last.every((x) => x.h >= 2) && !car.flags.hotCD) {
      car.flags.hotCD = 12; car.trust = clamp(car.trust + 1, -3, 3); const hv = (car.hotN = (car.hotN || 0) + 1) % 3;
      if (car.level !== "MLB" || hv !== 2) news(car, car.level === "COL" ? `${car.p.name} climbs national draft boards after a scorching week.` : car.level === "MLB" ? [`${car.p.name} is the hottest bat in the league this week.`, `Three straight multi-hit games for ${car.p.name}. Pitchers are running out of ideas.`, `${car.p.name} has two hits or more in three straight games.`, `Advance scouts are drawing new charts for ${car.p.name} after three straight multi-hit games.`, `"Throw it down the middle and pray," one opposing coach said of ${car.p.name} this week.`][car.hotN % 5] : car.rank && car.rank <= 100 ? `Three straight multi-hit games for ${car.p.name}, already the No. ${car.rank} prospect in baseball.` : `${car.p.name} is climbing prospect lists after three straight multi-hit games.`, "big", "sunny");
    } else if (car.flags.hotCD) car.flags.hotCD--;
    // a veteran offers extra work, once in a while
    if (car.level !== "COL" && car.level !== "MLB" && !car.flags.vet && car.season.played === 6 && r() < 0.7) {
      car.flags.vet = 1;
      const v = nameOf(r);
      car.pending.push({ id: "vet", title: "A veteran's offer", text: `${v}, a 31-year-old who's been up and down a dozen times, offers to take extra early batting practice with you every day.`, choices: [["yes", "Take the extra work", "Your eye gets sharper, but you'll be tired: a little less speed for now"], ["no", "Keep your routine", "Stay fresh. The manager notices you passed"]] });
    }
    const callback = (car.season.decisions || []).find(x=>!x.sent && x.due<=car.n);
    if (callback) {
      callback.sent = true;
      L.post(car,{who:"@HomePlateDispatch",kind:"fan",likes:car.fans+20,t:`Remember “${callback.title}”? ${car.p.nick || car.p.name} went with “${callback.choice}.” That’s still the debate back in ${car.p.town || car.collegeName}.`});
    }
  }
  // the manager's challenge from a story choice: judged on the next game
  function challengeCheck(car, line) {
    const ch = car.flags.challenge; if (!ch || ch.n >= car.n) return;
    car.flags.challenge = null;
    const ok = line.h + line.bb >= ch.need;
    if (ok) { car.trust = clamp(car.trust + 1, -3, 3); car.flags.chDone = car.level; news(car, `Challenge met: ${car.p.name} reached base ${line.h + line.bb} times. Manager ${car.crew.mgr}: "Noticed."`, "story"); }
    else { news(car, `${car.p.name} came up short on the manager's challenge. "Next time," he said. He means it.`, "story"); }
  }
  function resolve(car, id, k) {
    const ev = car.pending.find((e) => e.id === id); if (!ev) return;
    car.pending = car.pending.filter((e) => e !== ev);
    const nm = car.p.name;
    if (ev.cross) return X.resolve(car, ev, k, helpers(car));
    if (DEEP.resolve(car, ev, k, helpers(car))) return;
    if(J.resolve(car,ev,k)) return;
    if (ev.story) {
      L.dailyTick(car,"talk",1);
      const H = helpers(car), mgr=manager(car);
      ST.resolve(car,ev,k,H,rnd(`${car.seed}|ev|${id}|${car.n}`));
      if (k==="persona") H.trust(mgr.value===car.p.personality ? .15:.05);
      return;
    }
    if (id === "slump") { const idea = car.slumpIdea || 0; delete car.slumpIdea; if (k === "fix") {
        if (idea === 1) { bump(car, "eye", 3); bump(car, "con", -1); car.form = 0; news(car, `${nm} is taking more pitches. The coach wants deep counts, and walks count.`, "story"); }
        else if (idea === 2) { bump(car, "con", 2); bump(car, "pow", -1); car.form = 0; news(car, `${nm} spends a week hitting everything the other way in the cage.`, "story"); }
        else if (idea === 3) { car.form = Math.max(car.form, 0.05); news(car, `${nm} took a day away from the cage. The coach's orders.`, "story"); }
        else { bump(car, "con", 3); bump(car, "pow", -2); car.form = 0; news(car, `${nm} reworks the swing with the hitting coach: shorter, quicker, more contact.`, "story"); } } else { car.flags.trusted = 1; L.grow(car, "clu", 2); news(car, `${nm} on the slump: "I trust my swing. It'll come."`, "story"); } }
    if (id === "vet") { if (k === "yes") { L.grow(car, "dis", 3); bump(car, "spd", -1); car.trust = clamp(car.trust + 1, -3, 3); telling(car, "vetcage", FANS.VETCAGE.map((f) => f(nm)), "story"); } else car.trust = clamp(car.trust - 1, -3, 3); }
    if (id === "injury" && car.injury?.rehab) {
      const { rehab, games } = car.injury, team = affiliate(car.club,rehab).full;
      car.injury.rest = true;
      const bg = simGames(car, games, "il");
      car.season.ilPlayed = (car.season.ilPlayed || 0) + games;
      car.season.w += bg.w; car.season.l += bg.l;
      if (car.league) for (const box of bg.boxes) {
        box.opp=W.day(car.league,{won:box.won}); box.day=car.league.day;
      }
      logBoxes(car,bg.boxes);
      const r = rnd(car.seed + "|rehab|" + car.n), line = blank();
      line.g = 3;
      for (let i=0; i<12; i++) add(line, simLine(car, outcome(car,r,rehab), r));
      car.season.rehab = { team, line, games };
      news(car, `${nm} returns after ${games} games on the injured list, going ${line.h} for ${line.ab} over three rehab games with ${team}.`, "story");
      return;
    }
    if (id === "injury") { const inj = car.injury; if (!inj) return; inj.ask = false; if (k === "rest") { inj.rest = true; news(car, `${nm} heads to the injured list with a sore ${inj.part}.`, "story"); const missed = inj.games; const bg = simGames(car, missed, "rest"); car.season.ilPlayed = (car.season.ilPlayed || 0) + missed; car.season.w += bg.w; car.season.l += bg.res.length - bg.w; if (car.league) for (const box of bg.boxes) {
        box.opp = W.day(car.league,{won:box.won});
        box.day = car.league.day;
      }
      logBoxes(car,bg.boxes); } else { inj.through = true; news(car, `${nm} is playing through a sore ${inj.part}.`, "story"); } }
    if (id === "school") { if (k === "stay") backToSchool(car); else declare(car); }
    if (id === "sign") sign(car, k);
  }
  // the slump fix in the first version reshaped the tools themselves; it still does (it's the swing you chose)
  // the hitting coach's four ideas for a slump: [what they say, try it, what it does, say no, what that means]
  const SLUMP = [
    ["Shorten up. Quicker to the ball, fewer misses. You give back a little pop.", "Shorten the swing", "Contact up, power down a little", "Trust your swing", "Keep everything. It'll turn around"],
    ["You're swinging at their pitch. Take until you get yours. Walks count.", "Work deeper counts", "Eye up, contact down a little", "Stay aggressive", "Keep swinging at strikes"],
    ["Everything's going to the pull side and they've noticed. Go the other way.", "Use the whole field", "Contact up, power down a little", "Keep pulling it", "Your power side is your strength"],
    ["You're grinding yourself down. Take a day away from the cage and clear your head.", "Take the day off", "A fresh start, no swing changes", "Keep working", "Extra cage work instead"],
  ];
  const bump = (car, k, d) => { car.r[k] = clamp(Math.round((car.r[k] + d) * 10) / 10, 20, car.cap[k] + 3); };

  /* ---------- the rival from your draft class ---------- */
  function rivalTick(car) {
    const v = car.rival, r = rnd(`${car.seed}|rv|${car.n}`);
    const sim = { r: { con: 40 + v.q * 30, pow: 40 + v.q * 30, eye: 40 + v.q * 25, spd: 45, fld: 45, clu: 45, dur: 50 }, dx: {}, age: 22, form: 0, injury: null, level: v.level, perks: {} };
    for (let i = 0; i < (v.level === "COL" ? 1 : 6); i++) for (let k = 0; k < 4; k++) add(v.stats, simLine(sim, outcome(sim, r, v.level), r));
    v.stats.g += v.level === "COL" ? 1 : 6;
    if (v.level !== "COL" && v.level !== "MLB" && r() < 0.05 + v.q * 0.06) {
      const from = v.level; v.level = nextLevel(v.level); v.stats = blank();
      v.change = `${v.name} moves from ${LV[from].name} to ${LV[v.level].name}.`;
    }
    v.q = clamp(v.q + 0.004, 0, 1);
    // hit milestones: big league career hits at 100 and every 500; minor league hits this season every 100
    const big = v.level === "MLB", dh = v.stats.h >= (v.lastH || 0) ? v.stats.h - (v.lastH || 0) : v.stats.h, hits = big ? (v.mlbH = (v.mlbH || 0) + dh) : v.stats.h;
    v.lastH = v.stats.h;
    const mark = big ? (hits >= 500 ? 1 + Math.floor(hits / 500) : hits >= 100 ? 1 : 0) : Math.floor(hits / 100);
    const ahead = LV[v.level].i > LV[car.level].i;
    if (!ahead && v.change?.includes("edges ahead")) delete v.change;
    if (!v.change && ahead && v.ahead === false) v.change = `${v.name} edges ahead of ${car.p.name} on the farm ladder.`;
    if (!v.change && mark > (v.markOf === v.level ? v.mark || 0 : 0)) v.change = big ? `${v.name} reaches ${(mark === 1 ? 100 : (mark - 1) * 500).toLocaleString("en-US")} big league hits.` : `${v.name} has ${hits} hits this season in ${LV[v.level].name}.`;
    v.mark = mark; v.markOf = v.level; v.ahead = ahead;
    if (v.change && car.n >= (v.nextUpdate || 0)) {
      const desk = ["Draft watch","Across the league","Class notes","The other dugout"];
      news(car,desk[(v.updates || 0)%desk.length]+" · "+v.change,"rival","priya");
      v.updates = (v.updates || 0)+1;
      v.nextUpdate = car.n + 45;
      delete v.change;
    }
  }

  /* ---------- training, between games ---------- */
  const TRAIN = [["con", "Contact", "More simulated singles"], ["pow", "Power", "More simulated extra-base hits"], ["eye", "Eye", "More simulated walks"], ["spd", "Speed", "More triples and stolen bases"], ["lead", "Leadership", "Work toward captaincy"], ["rest", "Rest", "Recover: helps you heal and shake a cold streak"]];
  const ageF = (a) => (a <= 23 ? 1 : a <= 26 ? 0.75 : a <= 29 ? 0.4 : 0.15);
  function grow(car, k, base) {
    const room = clamp((car.cap[k] - car.r[k]) / 20, 0, 1), staff = 1 + (car.draft && car.draft.bonus ? Math.min(0.25, car.draft.bonus / 4e7) : 0);
    const d = base * ageF(car.age) * (0.35 + room) * staff * (car.p.personality === "grinder" ? 1.15 : 1) * (car.perks && car.perks.coach ? 1.25 : 1);
    car.r[k] = clamp(Math.round((car.r[k] + d) * 100) / 100, 20, car.cap[k]);
    return d;
  }
  // a rating at its ceiling (every player's is set at creation, never above 80): training it does nothing more
  const maxed = (car, k) => ["con", "pow", "eye", "spd"].includes(k) && car.r[k] >= car.cap[k] - 0.05;
  function train(car, k) {
    if (k === "lead" && car.level === "COL") k = "con"; // nobody names a college kid captain at a scouting event
    if (maxed(car, k)) return 0;
    car.training = k;
    const lvF = car.level === "MLB" ? 0.3 : car.level === "COL" ? 1.2 : 0.8; // most growing happens in the minors
    if (k === "rest") { car.form = clamp(car.form + 0.15, -1, 1); if (car.injury) { car.injury.games -= car.perks["tr-recovery"]?3:2; if (car.injury.games <= 0) healed(car); } return 0; }
    if (k === "lead") {
      const before = L.dev(car,"lead");
      L.grow(car,"lead",.8 * lvF);
      return L.dev(car,"lead") - before;
    }
    const d = grow(car, k, 1.1 * lvF);
    // a little development comes along with the work (backyard cage and cage membership add a bit more)
    const dk = { con: "con", pow: "pow", eye: "dis" }[k]; if (dk) L.grow(car, dk, 0.15 * lvF * (car.perks["ls-cage"] ? 1.6 : 1) * (car.perks["tr-cage"] ? 1.3 : 1));
    if (car.p.personality === "grinder") L.grow(car, "lead", 0.05);
    return d;
  }

  /* ---------- the end of a showcase: stay in school or turn pro ---------- */
  function draftScore(car) {
    const sc = car.season.showcase, s = slash(sc), col = COL[car.college];
    const perf = clamp((s.ops - 0.55) / 0.75, 0, 1), rat = clamp((ovr(car) - 34) / 22, 0, 1), cq = combineOf(car);
    const ageCut = car.age >= 22 ? 0.06 : 0;
    return clamp(perf * 0.25 + cq.grade * 0.4 + rat * 0.3 + col.prestige * 0.025 + car.trust * 0.01 + (car.rep || 0) / 1500 + (car.flags.met ? 0.01 : 0) + (car.awards.some((a) => a.y === car.year && /All-American/.test(a.name)) ? 0.03 : 0) - ageCut, 0, 1);
  }
  // the combine: what the scouts' radar guns and notebooks saw in the showcase. Hard contact and few swings and misses
  function combineOf(car) {
    const cb = car.combine || { ev: [], sw: 0, miss: 0 }, ev = cb.ev.slice().sort((a, b) => b - a), top = ev.slice(0, Math.max(1, Math.ceil(ev.length / 2)));
    const avgEv = ev.length ? top.reduce((a, b) => a + b, 0) / top.length : 0, whiff = cb.sw ? cb.miss / cb.sw : 0.4;
    const grade = clamp(((avgEv || 80) - 84) / 18 * 0.6 + (0.42 - whiff) / 0.32 * 0.4, 0, 1);
    return { ev: Math.round(avgEv), max: ev[0] || 0, whiff: Math.round(whiff * 100), swings: cb.sw, grade };
  }
  const pickOf = (score) => 1 + Math.floor(Math.pow(1 - score, 1.7) * 599);
  const roundOf = (pk) => Math.ceil(pk / 30);
  function projection(car) { const pk = pickOf(draftScore(car)); return { pick: pk, round: roundOf(pk), lo: Math.max(1, Math.round(pk * 0.75)), hi: Math.round(pk * 1.3) + 3 }; }
  function endShowcase(car) {
    const sc = slash(car.season.showcase);
    if (sc.ops >= 1 && !car.awards.some((a) => a.y === car.year && /All-American/.test(a.name))) award(car, "a college All-American", "aa");
    const pr = projection(car), canStay = car.age < 21;
    car.stage = "decide";
    car.pending.push({ id: "school", title: "Stay or go", text: `The scouts have seen your showcase. Projection: ${roundWord(pr.round)} (somewhere around pick ${pr.lo} to ${pr.hi}).${canStay ? " Go back for one more college season and showcase again with a year of growth, but older draftees get smaller signing bonuses." : " This was your last college season: it's time to turn pro."}`, choices: canStay ? [["go", "Enter the draft", `Turn pro now, around round ${pr.round}`], ["stay", "Go back to school", "One more year, one more showcase"]] : [["go", "Enter the draft", `Turn pro now, around round ${pr.round}`]] });
    car.proj = pr;
  }
  // the scouts' reports before the draft: what they see, from your showcase and your tools
  function scoutingReport(car) {
    const d = L.devAll(car), top = L.DEV.slice(0, 4).map(([k, n]) => [n, d[k]]).sort((a, b) => b[1] - a[1]), s = slash(car.season.showcase || blank());
    const grade = (v) => (v >= 60 ? "plus" : v >= 50 ? "average" : v >= 42 ? "fringe-average" : "below average");
    return { best: `${top[0][0]}: ${grade(top[0][1])} (${Math.round(top[0][1])})`, worst: `${top[3][0]}: ${grade(top[3][1])} (${Math.round(top[3][1])})`, showcase: `${s.ab ? f3(s.avg) : "–"} AVG, ${s.pa ? f3(s.ops) : "–"} OPS in the showcase`, ceiling: ovr(car) >= 50 ? "Everyday big leaguer" : ovr(car) >= 44 ? "Big league regular, if it clicks" : "Organizational depth with upside", proj: car.proj };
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
    // within about a round of you either way, so "ranked just ahead of you" stays true on draft night
    const rp = clamp(pk + clamp(Math.round((0.55 - car.rival.q) * 40 + (r() - 0.5) * 12), -18, 18), 1, 600);
    car.rival.pick = rp === pk ? pk + 1 : rp; car.rival.club = clubAt(car.rival.pick);
    car.draft = { pick: pk, round: roundOf(pk), year: car.year, club: null, bonus: 0, senior: car.age >= 21 };
    car.stage = "draft"; if (car.draft.year) TALE.beat(car, "draft");
  }
  // the bonus for a pick: about the slot value, smaller for a senior
  function slot(pk, senior) { const v = pk <= 315 ? Math.max(150000, 9.8e6 * Math.exp(-(pk - 1) / 26)) : 150000; return Math.round(v * (senior ? 0.55 : 1) / 5000) * 5000; }
  // the three clubs most interested at your pick (the same three every time you look)
  function draftClubs(car) {
    const r = rnd(car.seed + "|interest|" + car.year), pool = CLUBS.slice(), out = [];
    while (out.length < 3) { const c = pick(r, pool); if (!out.includes(c)) out.push(c); }
    return out;
  }
  // let the draft decide: one of the three takes you, mostly the most interested
  function draftReveal(car,choices) {
    if(car.stage!=="draft") return car.draft?.club;
    if(choices && (choices.length!==3 || new Set(choices).size!==3 || !choices.every(id=>CLUBS.includes(id)))) return null;
    const x=rnd(car.seed+"|reveal|"+car.year)();
    const club=choices ? choices[Math.floor(x*3)] : draftClubs(car)[x<.5?0:x<.8?1:2];
    drafted(car,club);
    car.draft.reveal=true;
    return club;
  }
  // you choose the club that takes you, at your pick
  function drafted(car, club) {
    const d = car.draft, r = rnd(car.seed + "|club|" + club);
    d.club = club; d.offer = slot(d.pick, d.senior);
    car.club = club; car.teams.push({ club, y: car.year, how: "draft" });
    if (car.rival.club === club) car.rival.club = pick(r, CLUBS.filter((c) => c !== club)); // your rival never ends up your teammate (until a trade)
    const P = L.people(car); P.colMate.club = r() < 0.7 ? pick(r, CLUBS.filter((c) => c !== club)) : null; if (P.colMate.club) P.colMate.level = "A";
    car.stage = "sign"; car.scenes.push({ id: "draft" });
    L.memory(car, "draft", { kind: "start", title: "Draft night", head: `Round ${d.round}, pick ${d.pick}: the ${teamFor({ club }, "MLB").full}`, text: d.round <= 3 ? `Twenty-three relatives, one TV, four kinds of dip. The dog knocked over the dip.` : d.round <= 10 ? `Day two of the draft is a voice reading names on a website. Your whole family refreshed it at once. The wifi gave out at pick ${d.pick - 1}.` : `The late rounds aren't on TV. Your agent called at 4:12 p.m. You were mowing the lawn. You finished the lawn.`, team: teamFor({ club }, "MLB").full, stats: `Pick ${d.pick}` });
    car.pending.push({ id: "sign", title: "Contract talks", text: `${P.agent.name}, your new agent, has the club's offer: a signing bonus of ${money(d.offer)}. "Sign it, or we hold out for more. Holding out could get us 20%. It could also get us a frosty start." A bigger bonus pays for better coaching.`, choices: [["sign", "Sign it", `Take ${money(d.offer)}`], ["hold", "Hold out", "Maybe 20% more. Maybe less, and a frosty start"]] });
  }
  function sign(car, k) {
    const d = car.draft, r = rnd(car.seed + "|hold");
    if (k === "hold") { if (r() < 0.55) { d.bonus = Math.round(d.offer * 1.2 / 5000) * 5000; news(car, `${car.p.name}'s hold-out pays off: ${money(d.bonus)} to sign.`, "story", "priya"); L.rel(car, "agent", 10, "Won the hold-out"); } else { d.bonus = Math.round(d.offer * 0.92 / 5000) * 5000; car.trust = clamp(car.trust - 1, -3, 3); news(car, `${car.p.name} signs for ${money(d.bonus)} after a tense standoff. The front office won't forget it.`, "story", "marv"); } }
    else { d.bonus = d.offer; car.trust = clamp(car.trust + 1, -3, 3); news(car, `${car.p.name} signs right away for ${money(d.bonus)}. "I just want to play."`, "story", "sunny"); }
    // the money: the agent takes 5%, taxes take about a third
    const net = Math.round(d.bonus * 0.95 * 0.63 / 100) * 100; L.pay(car, net, "Signing bonus (after the agent and taxes)");
    news(car, `After the agent and the taxes, ${money(net)} lands in ${car.p.name}'s bank account. First purchase: ${net >= 1e6 ? "a car that beeps when it's happy" : net >= 3e5 ? "a nice mattress" : "a nicer pillow"}.`, "fun");
    if (d.round === 1) trophy(car, "first"); if (k === "hold" && d.bonus > d.offer) trophy(car, "holdout");
    // where you start: a top pick skips rookie ball (or more)
    // college players skip the complex league: Single-A, or High-A for the best picks
    const start = (d.pick <= 10 && ovr(car) >= 47) || d.pick <= 30 ? "A+" : "A";
    car.trust = clamp(car.trust + (d.pick <= 30 ? 1 : d.pick > 300 ? -1 : 0), -3, 3);
    car.seasons.push(seasonRow(car));
    car.level = start; car.lvGames = 0; car.stage = "debut"; car.rival.level = d.pick < car.rival.pick && start !== "R" ? "A" : start;
    L.aceStep(car, "draft");
    arrive(car, start, true);
    startSeason(car); car.scenes.push({ id: "bus" }); TALE.beat(car, "signed");
    DEEP.tell(car, "CONTRACT_SIGNED", "draft", { significance: `Signs for ${money(d.bonus)}`, data: { kind: "draft", club: d.club, pick: d.pick, round: d.round, bonus: d.bonus } });
    L.post(car,{who:"@DraftDesk",kind:"analyst",t:`Pick ${car.draft.pick} • ${car.p.name} reports to ${teamFor(car,car.level).full}. First stop, ${FARM_PARK[car.level]}.`,likes:60+car.fans});
    news(car, `${car.p.name} reports to the ${affiliate(car.club, start).full} (${LV[start].name}) to begin a pro career.`, "big", "sunny");
  }
  const money = (v) => (v >= 999500 ? `$${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, "")} million` : v >= 1000 ? `$${Math.round(v / 1000)},000` : `$${Math.round(v)}`);

  /* ---------- promotion readiness ---------- */
  // each level: the fewest featured games before a promotion, about how many it usually takes, and the OPS the farm
  // director has in mind. Other ways there: a high on-base, a high average, or real power
  const READY = { R: { min: 3, max: 6, ops: 0.7 }, A: { min: 5, max: 9, ops: 0.72 }, "A+": { min: 5, max: 9, ops: 0.735 }, AA: { min: 8, max: 13, ops: 0.75 }, AAA: { min: 8, max: 13, ops: 0.77 } };
  const OBJ = {
    h4: { t: "Record 4 hits over 3 straight games", ok: (c) => win3(c, (x) => x.h) >= 4 },
    ob3: { t: "Reach base in 3 straight games", ok: (c) => streakOf(c, (x) => x.h + x.bb > 0) >= 3 },
    xbh2: { t: "Hit 2 extra-base hits here", ok: (c) => sum(c, (x) => x.d + x.t + x.hr) >= 2 },
    hr2: { t: "Hit 2 home runs here", ok: (c) => sum(c, (x) => x.hr) >= 2 },
    rbi5: { t: "Drive in 5 runs here", ok: (c) => sum(c, (x) => x.rbi) >= 5 },
    bb3: { t: "Draw 3 walks here", ok: (c) => sum(c, (x) => x.bb) >= 3 },
    chem: { t: "Win over the clubhouse (chemistry: liked)", ok: (c) => c.chem >= 1 },
    mgr: { t: "Complete a manager's challenge", ok: (c) => c.flags.chDone === c.level },
    bounce: { t: "Bounce back from the slump: a multi-hit game", ok: (c) => c.flags.slumpAt === c.level && c.lvLog.slice(-6).some((x) => x.h >= 2) },
  };
  const win3 = (c, f) => { let best = 0; for (let i = 0; i + 3 <= c.lvLog.length; i++) best = Math.max(best, c.lvLog.slice(i, i + 3).reduce((a, x) => a + f(x), 0)); return best; };
  const streakOf = (c, f) => { let s = 0, best = 0; for (const x of c.lvLog) { s = f(x) ? s + 1 : 0; best = Math.max(best, s); } return best; };
  const sum = (c, f) => c.lvLog.reduce((a, x) => a + f(x), 0);
  // you've arrived at a level: new objectives, a clean slate for the farm director, a trophy and a scrapbook card
  function arrive(car, lv, first) {
    car.lvStats = blank(); car.lvLog = []; car.lvGames = 0; car.flags.tip = 0;
    const r = rnd(`${car.seed}|obj|${lv}|${car.year}|${car.n}`);
    car.lvObj = [pick(r, ["h4", "ob3"]), pick(r, ["xbh2", "hr2", "rbi5", "bb3"]), pick(r, ["chem", "mgr"])].map((id) => ({ id, t: OBJ[id].t, done: false }));
    const tid = { A: "lvA", "A+": "lvAp", AA: "lvAA", AAA: "lvAAA" }[lv]; if (tid) trophy(car, tid);
    if (lv !== "MLB" && !first) L.memory(car, `lv${lv}`, { kind: "level", title: `${LV[lv].name}`, head: `${car.p.name} reaches ${LV[lv].name}`, text: `The ${affiliate(car.club, lv).full}. New town, new clubhouse, harder pitching.`, team: affiliate(car.club, lv).full, level: lv });
    if (lv !== "MLB" && first) L.memory(car, `lv${lv}`, { kind: "level", title: "First pro team", head: `${car.p.name} reports to the ${affiliate(car.club, lv).full}`, text: "A 5:40 a.m. bus. The seat next to the bathroom. Welcome to pro ball.", team: affiliate(car.club, lv).full, level: lv });
    car.rep = Math.round((car.rep || 0) * 0.85); // the scouts at the new level want to see it again
  }
  // What really happened at one level, over every season spent there. (car.lvStats is a scouting number: last year
  // counts for less in it, so it must never be read out as a total.)
  function levelTotal(car, lv) {
    const t = blank();
    for (const s of car.seasons.concat(car.season || [])) { const x = s.byLevel ? s.byLevel[lv] : s.level === lv ? s.stats : null; if (x) add(t, x); }
    return t;
  }
  // where you stand with the farm director, 0 to 150%
  function readiness(car, commit) {
    const lv = car.level, R = READY[lv]; if (!R) return null;
    const s = slash(car.lvStats), games = car.lvGames, T = R.ops;
    const paths = [["OPS", s.ops / T, f3(T)], ["on-base", s.obp / (T * 0.44), f3(T * 0.44)], ["average", s.avg / (T * 0.375), f3(T * 0.375)], ["power", s.slg / (T * 0.56), f3(T * 0.56)]];
    const best = car.lvStats.pa >= 6 ? paths.slice().sort((a, b) => b[1] - a[1])[0] : ["OPS", 0.75, f3(T)];
    const objs = car.lvObj.map((o) => Object.assign({}, o, { done: o.done || !!(OBJ[o.id] && OBJ[o.id].ok(car)) }));
    if (commit) for (const o of car.lvObj) if (!o.done && OBJ[o.id] && OBJ[o.id].ok(car)) { o.done = true; news(car, `Objective done in ${LV[car.level].name}, ${car.year}. ${o.t}.`, "trophy"); }
    const pa = car.lvStats.pa, ratio = (best[1] * pa + 0.85 * 16) / (pa + 16); // a hot first week counts, but not like a month
    const perf = clamp((ratio - 0.75) / 0.3, 0, 1.25) * 60, trust = ((car.trust + 3) / 6) * 15, rep = ((car.rep || 0) / 100) * 15, obj = objs.filter((o) => o.done).length * 5 + (car.flags.tip ? 5 : 0);
    const comeback = car.flags.bounce && games >= R.min ? 25 : 0;
    // time served helps a player who is close, but it can't carry a weak bat: the lighter the numbers, the less it counts
    const served = Math.max(0, games - R.min) * 5 + Math.max(0, games - R.max) * 12, most = perf >= 36 ? Infinity : Math.round(10 + perf * 0.6);
    const patience = comeback + Math.min(served, most), stalled = served > most;
    const pct = Math.round(clamp(perf + trust + rep + obj + patience, 0, 150));
    const why = [];
    if (perf < 45) why.push(`Your numbers: ${f3(s.ops)} OPS here. The farm director wants about ${f3(T)} (or a ${f3(T * 0.44)} on-base, a ${f3(T * 0.375)} average, or a ${f3(T * 0.56)} slugging)`);
    if (trust < 9) why.push("The manager isn't sold yet: own your mistakes, take the extra work");
    if (rep < 6) why.push("The scouts need to see more big games");
    if (stalled) why.push("Time here only counts for so much. The next step has to come from your bat");
    const left = objs.filter((o) => !o.done); if (left.length) why.push(`${left.length} objective${left.length > 1 ? "s" : ""} to go`);
    if (games < R.min) why.push(`At least ${R.min - games} more game${R.min - games > 1 ? "s" : ""} here before any move`);
    const hist = car.ready && car.ready.level === lv ? car.ready.hist : [];
    const pace = hist.length >= 2 ? (pct - hist[Math.max(0, hist.length - 3)]) / Math.min(2, hist.length - 1) : 8;
    // While the review is on hold there is no date to promise. What there is: the number that starts it moving again
    let goal = null;
    if (stalled && pct < 100) {
      const x = car.lvStats, tgt = Math.ceil(T * 0.375 * (0.93 + 1.28 / Math.max(20, x.pa)) * 1000) / 1000, ab = 40, h = Math.max(1, Math.ceil(tgt * (x.ab + ab) - x.h));
      goal = { avg: s.avg, target: tgt, ab, hits: h <= 18 ? h : null };
    }
    const eta = pct >= 100 ? Math.max(0, R.min - games) : stalled ? null : pace > 0 ? Math.max(R.min - games, Math.ceil((100 - pct) / Math.max(pace, 4))) : null;
    return { level: lv, next: nextLevel(lv), pct, games, min: R.min, max: R.max, objs, stalled, parts: { perf: Math.round(perf), trust: Math.round(trust), rep: Math.round(rep), obj, patience }, path: best[0], target:best[2], why, eta, goal, hist };
  }
  // after each featured game in the minors: promotion, a skip, a demotion, or keep going
  function progress(car) {
    const lv = car.level;
    if (lv === "COL" || lv === "MLB") return null;
    const was = car.season.games.slice(-1)[0]; if (was) { car.lvLog.push({ h: was.h, d: was.d, t: was.t, hr: was.hr, rbi: was.rbi, bb: was.bb, k: was.k }); if (car.lvLog.length > 40) car.lvLog.shift(); }
    const R = readiness(car, true); if (!R) return null;
    R.hist = (R.hist || []).concat(R.pct).slice(-12); car.ready = R;
    // demotion: rare, only in Double-A or Triple-A, one setback on the initial climb. MLB options are separate
    if ((lv === "AA" || lv === "AAA") && !car.flags.bounce && R.games >= 6 && R.pct < 32 && R.parts.perf < 12 && !car.debut && !Object.keys(car.flags.demoted || {}).length) {
      const to = prevLevel(lv); (car.flags.demoted || (car.flags.demoted = {}))[lv] = car.year; car.flags.bounce = lv;
      move(car, to); arrive(car, to); car.lvObj.push({ id: "bounce", t: "Bounce back: a multi-hit game", done: false }); car.flags.slumpAt = to; car.trust = clamp(car.trust + 1, -3, 3);
      news(car, `${car.p.name} is sent down to the ${affiliate(car.club, to).full} to get right. Manager: "It's a reset, not a verdict. Hit and you're back."`, "story", "marv");
      car.scenes.push({ id: "demote", from: lv, to });
      DEEP.tell(car, "DEMOTION", `down-${car.year}-${car.n}`, { significance: `${LV[lv].name} to ${LV[to].name}`, data: { from: lv, to } }); L.voice(car, "demote", { what: LV[to].name });
      return { down: to, from: lv };
    }
    if (R.games >= R.min && R.pct >= 100) {
      let to = nextLevel(lv), skip = false;
      if (["R", "A", "A+"].includes(lv) && R.pct >= 115 && R.parts.perf >= 70 && R.games <= R.min + 1) { to = nextLevel(to); skip = true; }
      if (to === "MLB") return car.debut ? recall(car, lv) : callUp(car, lv);
      const from = lv, mentor = car.crew.mgr, hits = levelTotal(car, lv).h; move(car, to); arrive(car, to);
      if (skip) { trophy(car, "skip"); news(car, `${car.p.name} skips ${LV[nextLevel(from)].name} entirely: straight from ${LV[from].name} to ${LV[to].name}.`, "big", "sunny"); }
      if (car.flags.bounce && LV[to].i >= LV[car.flags.bounce].i) { trophy(car, "bounce"); car.flags.bounce = null; }
      car.scenes.push({ id: "promo", from, to, skip, mentor, hits });
      DEEP.mile(car, "promo", { t: `Promoted to ${LV[to].name}`, stats: { hits }, from }); DEEP.tell(car, "PROMOTION", `up-${car.year}-${car.n}`, { significance: `${LV[from].name} to ${LV[to].name}`, data: { from, to, skip } }); L.voice(car, "promo", { what: LV[to].name });
      L.post(car,{who:"@FarmReport",kind:"analyst",t:`${car.p.name} is headed to ${affiliate(car.club,to).full} after ${hits} ${hits===1?"hit":"hits"} in ${LV[from].name}. ${skip?"Skipped a level!":"Next stop, "+FARM_PARK[to]+"."}`,likes:90+car.fans});
      if (!car.book.some((m) => m.id === "promo1")) L.memory(car, "promo1", { kind: "level", title: "First promotion", head: `${LV[from].name} to ${LV[to].name}`, text: `"Close the door." Your stomach dropped. Then he grinned.` });
      news(car, `${car.p.name} is promoted to the ${affiliate(car.club, to).full} (${LV[to].name}).`, "big", "sunny");
      L.aceStep(car, "promo"); rosterMoves(car);
      L.sponsorOffer(car, "promo");
      return { to, from, skip };
    }
    return { stay: true, pct: R.pct };
  }
  // change level mid-season: the season's team, the crew and the league change with you
  function move(car, to) {
    const day = car.league ? car.league.day : 0;
    car.level = to; car.season.level = to; car.season.team = teamFor(car, to).full;
    // a story card left over from the old level (a bus breakdown, a mascot wedding) stays there
    car.pending = car.pending.filter((p) => { if (!p.story) return true; const e = ST.EVENTS.find((x) => x.id === p.id); try { return !e || !!e.when(car, {}); } catch (err) { return false; } });
    setCrew(car);
    const se = car.season;
    if (to === "AAA" && car.league?.level === "MLB") se.bigLeague = car.league;
    if (to === "MLB" && se.bigLeague) {
      car.league = se.bigLeague;
      delete se.bigLeague;
      W.catchUp(car.league, Math.max(0, day - car.league.day));
    } else {
      car.league = newLeague(car, to, se.longYear ? day : Math.min(day, W.teamGames(to) - 1));
      if (se.longYear && to !== "MLB") car.league.total = W.teamGames("MLB"); // sent down: the farm club keeps the big league calendar
    }

    if (to === "MLB" && !car.season.longYear && car.season.feat === 24) car.league.total = 93;
  }
  // The new-player protection keeps the roster spot, not the everyday job: after one full big league season,
  // a protected hitter under a .580 OPS sits a lot of the games until the bat comes back (.600 once the protection is spent)
  const BENCH_SKIP = 0.5;
  function benchCheck(car, me, s) {
    const se = car.season;
    // this season once there's a sample, else how last season ended in the big leagues
    const prev = (car.seasons[car.seasons.length - 1] || {}).byLevel?.MLB;
    const ops = me.pa >= 100 ? s.ops : prev && prev.pa >= 150 ? slash(prev).ops : null;
    if (ops == null) return;
    const before = (car.mlb.pa || 0) - me.pa;
    if (!se.bench && before >= 250 && ops < (car.mlbRunway > 0 ? 0.6 : 0.64) - (car.trust >= 1 ? 0.02 : car.trust <= -1 ? -0.01 : 0)) { // trust buys time, or costs it
      se.bench = 1;
      if (!se.benchNews) { se.benchNews = 1; news(car, `${car.p.name} loses the everyday job. Manager ${car.crew.mgr}: "${car.mlbRunway > 0 ? "The locker stays yours. " : ""}The lineup card has to be earned." Starts come every other day until the bat wakes up.`, "story", "marv"); }
    } else if (se.bench && me.pa >= 100 && s.ops >= 0.66) {
      se.bench = 0; news(car, `${car.p.name} is back in the lineup every day. ${["The bench has its seat back.", "The manager wrote it in pen this time.", "Nobody made a speech about it.", "The first one to notice was the bat rack."][(car.year + car.n) % 4]}`, "story", "marv");
    }
  }
  // a big leaguer who can't buy a hit gets sent to Triple-A to find it (once a season, never in October)
  function optionDown(car) {
    const se = car.season, me = se.byLevel.MLB || blank(), s = slash(me), recentG = se.games.filter((x) => x.lv === "MLB").slice(-8);
    const cold = recentG.length >= 8 && recentG.reduce((a, x) => a + x.h, 0) / Math.max(1, recentG.reduce((a, x) => a + x.ab, 0)) < 0.17;
    benchCheck(car, me, s);
    if (car.mlbRunway > 0 || se.optioned || car.lvGames < 10 || me.pa < 70 || !(s.ops < 0.58 || (cold && s.ops < 0.62)) || se.played >= se.feat - 2) return null;
    if (car.options == null) car.options = 3;
    // five full seasons in the majors: a player can turn down a trip to the minors, and does
    if ((car.svc || 0) >= 5) { if (!se.onNotice) { se.onNotice = 1; news(car, `The club asked ${car.p.name} to work it out in Triple-A. With five years in the majors, ${car.p.name} can say no, and did. Now the bat has to answer.`, "story", "marv"); } return null; }
    if (car.options <= 0) { if (!se.onNotice) { se.onNotice = 1; news(car, `${car.p.name} is out of minor league options. The club can't send ${car.p.name} down anymore: hit, or face the winter.`, "story", "marv"); } return null; }
    se.optioned = 1; car.options--; car.stage = "minors"; move(car, "AAA"); arrive(car, "AAA"); car.flags.bounce = "MLB";
    DEEP.tell(car, "DEMOTION", `down-${car.year}-${car.n}`, { significance: "Optioned to Triple-A", data: { from: "MLB", to: "AAA" } }); L.voice(car, "demote", { what: "Triple-A" });
    news(car, `${car.p.name} is optioned to the ${affiliate(car.club, "AAA").full}. Manager: "Go get your swing back. The locker stays yours." Options left: ${car.options}.`, "story", "marv");
    car.scenes.push({ id: "demote", from: "MLB", to: "AAA" });
    return { down: "AAA", from: "MLB" };
  }
  // in the majors on a minor league deal: the club replaces it with a big league contract, never below the minimum
  function majorDeal(car) {
    if (car.level !== "MLB" || !car.contract || car.contract.kind !== "minors") return;
    car.contract = L.contract({ club: car.club, years: 1, salary: L.MIN, kind: "min" });
  }
  // released once, and back in the majors: told once, whether the call comes in summer or out of spring training
  function comeback(car) {
    majorDeal(car);
    if (car.mlDeal) { car.mlDeal = 0; trophy(car, "comeback"); news(car, `COMEBACK: released, signed to a minor league deal, and now back in the big leagues. ${car.p.name} made it all the way back.`, "big", "sunny"); L.memory(car, `comeback${car.year}`, { kind: "big", title: "The comeback", head: `${car.p.name} is back in the majors`, text: "Released, a minor league deal, a long spring in Triple-A. And then the call, again. The second one meant more.", gold: true }); }
  }
  // back up after a trip to Triple-A
  function recall(car, from) {
    move(car, "MLB");
    const s = car.season;
    if (!s.longYear && s.feat !== 24) {
      s.longYear = true;
      s.feat = s.played + Math.ceil((car.league.total - car.league.day) / 3);
      s.ilPlayed = 0;
      s.allStar = car.league.day >= 81;
      s.dealt = car.league.day >= 108;
    }
    if (car.league.day >= 108) s.dealt = s.dealt || 1; // back after the trade deadline: it has passed
    J.mail(car,"Back from "+LV[from].name+" with "+car.mlb.h+" big league hits. Still have room on that luggage tag?");
    car.stage = "mlb"; car.lvGames = 0; car.ready = null;
    if (car.flags.bounce) { trophy(car, "bounce"); car.flags.bounce = null; }
    comeback(car);
    DEEP.tell(car, "PROMOTION", `up-${car.year}-${car.n}`, { significance: "Recalled to the majors", data: { from, to: "MLB", recall: true } });
    news(car, `${car.p.name} is recalled from ${LV[from].name}. Back in the big leagues.`, "big", "sunny");
    car.scenes.push({ id: "promo", from, to: "MLB" });
    return { to: "MLB", from, recall: true };
  }
  function callUp(car, from) {
    L.post(car,{who:"@RosterWire",kind:"analyst",t:`Confirmed. ${teamFor(car,"MLB").full} are calling up ${car.p.name} from ${LV[from].name}. Save that ticket stub.`,likes:1400+car.fans*12});
    DEEP.tell(car, "MLB_CALL_UP", "callup", { significance: "The call to the majors", data: { from, to: "MLB" } });
    car.stage = "callup"; trophy(car, "show"); news(car, `THE CALL. ${car.p.name} is headed to the big leagues.`, "big", "sunny");
    L.memory(car, "callup", { kind: "big", title: "The call-up", head: "Pack a bag", text: "11:48 p.m., a hotel room on the road. The manager never calls this late.", team: teamFor(car, "MLB").full, gold: true });
    return { to: "MLB", from };
  }
  // the other prospects move too: your old roommate, the draft-class rival, your college teammate
  function rosterMoves(car) {
    const P = L.people(car), r = rnd(`${car.seed}|roster|${car.n}`);
    if (P.roomie && !P.roomie.outcome && P.roomie.club === car.club && LV[P.roomie.level] && LV[P.roomie.level].i < LV[car.level].i && r() < 0.5) P.roomie.level = car.level;
  }

  /* ---------- the big leagues ---------- */
  // the call-up: one at-bat in your debut game, then the rest of the season in the majors
  function startDebut(car) {
    const played = car.season.played, feat = car.season.feat;
    const rem = clamp(Math.round((1 - played / feat) * MLB_FEAT), 10, MLB_FEAT - 1);
    car.season.longYear = true;
    car.season.ilPlayed = 0;
    // Give a new call-up the remainder of this season and three full campaigns
    // to establish a career before performance-based options and releases.
    car.mlbRunway = rem + 3 * MLB_FEAT;
    car.stage = "debutAB"; move(car, "MLB"); car.season.team = teamFor(car, "MLB").full;
    car.league = newLeague(car, "MLB", Math.max(0, W.teamGames("MLB") - (rem + (rem - 1) * W.PLAN.MLB.gap) - 1));
    car.season.allStar = car.league.day >= 81;
    car.season.dealt = car.league.day >= 108;
    car.season.feat = played + 1 + rem; car.season.mlbFrom = played + 1;
    car.contract = L.contract({ club: car.club, years: 1, salary: L.MIN, kind: "min" });
    const g = makeGame(car); g.inns = [7, 7, 7, 7]; g.debut = true; g.i = 0; car.game = g; return g;
  }
  function finishDebut(car) {
    const g = car.game;
    if (!g?.debut || !g.pas.length) return;
    const p = g.pas[0];
    p.line.g = 1;
    const { us, them, extra } = finalScore(g, p.line);
    trackSource(car.season,"MLB",p.line,false);
    stint(car,p.line,"MLB");
    add(car.career, p.line); add(car.season.stats, p.line); add(car.mlb, p.line); add(car.season.byLevel.MLB || (car.season.byLevel.MLB = blank()), p.line);
    L.post(car,{who:"@FirstPitch",kind:"fan",t:`${car.p.name} just stepped in against ${g.opp.full}. First big league result • ${p.banner}. Somewhere in the stands a family is still filming.`,likes:920+car.fans*11});
    car.debut = { kind: p.kind, banner: p.banner, dist: p.dist, opp: g.opp.full, year: car.year, age: car.age };
    const won = us > them;
    logBoxes(car,[{opp:g.opp.full,won,line:p.line,score:us+"–"+them,day:car.league.day+1}]);
    Object.assign(car.debut, { us, them, won, extra });
    L.daily(car);
    L.dailyTick(car, "game", { mine: p.sim ? null : { line:p.line, won, aceH:0 } });
    car.season.played++; car.season[won ? "w" : "l"]++; car.n++; W.day(car.league, { won, opp: g.opp.id });
    car.season.games.push({ won, us, them, extra, opp: g.opp.id, h: p.line.h, ab: p.line.ab, d: p.line.d, t: p.line.t, hr: p.line.hr, rbi: p.line.rbi, bb: p.line.bb, k: p.line.k, lv: "MLB", debut: true });
    car.game = null; car.stage = "mlb"; car.lvGames = 1; car.ready = null; car.goal = null;
    if (p.line.h) trophy(car, "debutHit"); car.fans = clamp(car.fans + 10, 0, 100);
    news(car, `${car.p.name}'s first big league at-bat: ${p.banner.toLowerCase()}${p.dist && p.kind === "HR" ? `, ${p.dist} feet` : ""}.`, "big", "sunny");
    DEEP.mile(car, "debut", { opp: g.opp.full, by: g.arms[1].name, park: parkFor(car, g), what: p.banner, dist: p.dist || undefined, stats: { h: p.line.h, ab: p.line.ab }, score: us + "–" + them, big: 1 });
    DEEP.tell(car, "MLB_DEBUT", "debut", { opponent: g.opp.full, stadium: parkFor(car, g), significance: `Big league debut: ${p.banner.toLowerCase()}`, data: car.debut }); L.voice(car, "debut");
    const P = L.people(car);
    L.memory(car, "debut", { kind: "big", title: "Big league debut", head: `${car.p.name}, number ${car.p.num}, makes a major league debut`, text: `First at-bat: ${p.banner.toLowerCase()}, against the ${g.opp.full}. In the stands: the family, a sign with glitter${P.coach ? `, and ${P.coach.name}, the hitting coach from rookie ball` : ""}${P.kid ? `, and ${P.kid.name} in a homemade jersey` : ""}.`, team: teamFor(car, "MLB").full, opp: g.opp.full, level: "MLB", stats: p.banner + " · " + (won ? "W " : "L ") + us + "–" + them, gold: true });
    if (p.line.h && !car.book.some((m) => m.id === "mlbHit")) { L.memory(car, "mlbHit", { kind: "first", title: "First big league hit", head: "In the very first at-bat", text: `A ${p.banner.toLowerCase()} off ${g.arms[1].name}. The ball's in a case already.`, team: teamFor(car, "MLB").full, gold: true }); trophy(car, "mlbHit"); }
    if (p.kind === "HR" && !car.book.some((m) => m.id === "mlbHR")) { L.memory(car, "mlbHR", { kind: "first", title: "First big league home run", head: "Your very first at-bat in the majors? Gone.", text: "In your debut. Your mom has not sat down since.", team: teamFor(car, "MLB").full, gold: true }); trophy(car, "mlbHR"); car.scenes.push({ id: "firstMLBHR", dist: p.dist, opp: g.opp.full }); }
    car.teams.push({ club: car.club, y: car.year, how: "debut" });
  }
  // the All-Star break and the award race in the big leagues
  function leadersFor(car) {
    if (!car.league || car.level !== "MLB") return null;
    const me = car.season.byLevel.MLB || blank(), s = slash(me);
    const Lb = W.leaders(car.seed, car.league, W.LG[car.club], { name: car.p.name, g: me.g, pa: me.pa, ab: me.ab, h: me.h, hr: me.hr, rbi: me.rbi, avg: s.avg, obp: s.obp, slg: s.slg, ops: s.ops });
    const rk = (a) => { const i = a.findIndex((x) => x.me); return i >= 0 ? i + 1 : null; };
    car.season.lead = { avgRank: rk(Lb.avg), hrRank: rk(Lb.hr), rbiRank: rk(Lb.rbi), opsRank: rk(Lb.ops), min: Lb.min };
    return Lb;
  }
  function midseason(car) {
    const Lb = leadersFor(car), se = car.season;
    if ((se.longYear ? car.league.day >= 81 && car.league.day < 90 : se.played === 12) && !se.allStar) {
      se.allStar = 1; const s = slash(se.byLevel.MLB || blank()), lg = W.LG[car.club];
      const ld = se.lead || {}, top = (k, n) => ld[k] && ld[k] <= n;
      // picked on the whole first half (every game, not just the featured ones): a top bat in the league, or the fans' pick
      if (((top("opsRank", 5) || top("hrRank", 3) || top("avgRank", 3)) || (car.fans >= 92 && s.ops >= 0.86)) && (se.byLevel.MLB || blank()).pa >= 100) {
        award(car, `${lg} All-Star`, "allstarMLB"); car.scenes.push({ id: "allstar", mlb: true });
        if (!car.book.some((m) => m.id === "allstarMLB")) L.memory(car, "allstarMLB", { kind: "award", title: "Big league All-Star", head: `${car.p.name}, ${lg} All-Star`, text: "A locker between two players you had posters of. You tried to play it cool. You did not play it cool.", stats: `${f3(s.avg)} AVG · ${(se.byLevel.MLB || blank()).hr} HR`, gold: true });
      }
      // eight hitters get the call: the league's top home run hitters at the break (15 or more), or an All-Star with 18
      const dHR = se.byLevel.MLB?.hr || 0, dStar = car.awards.some(a=>a.y===car.year&&/^(AL|NL) All-Star/.test(a.name));
      if((top("hrRank", 8) && dHR >= 15) || (dStar && dHR >= 18))
        car.pending.push({id:"summer",title:"Summer Derby invitation",text:((n)=>n===1?"Your first invitation. ":n===2?"Back again. ":`Invitation number ${n}. `)(car.derbyInv=(car.derbyInv||0)+1)+"Eight hitters. Three rounds. Five pitches per round, then equal extra chances. Your season stats stay separate.",choices:[["sim","Simulate tournament","Follow the bracket"],["play","Play Derby","Step in for each pitch"],["pass","Decline","Take the break"]]});
    }
    return Lb;
  }
  // the trade deadline: two-thirds of the way through a big league season
  function deadline(car) {
    const se = car.season; if ((se.longYear ? car.league.day < 108 : se.played !== 16) || se.dealt) return null; se.dealt = 1;
    const ask = car.flags.deadline, r = rnd(`${car.seed}|deadline|${car.year}`);
    const chance = ask === "request" ? 0.8 : ask === "explore" ? 0.3 : ask === "commit" ? 0 : 0.04;
    car.flags.deadline = null;
    if (car.contract && car.contract.ntc && ask !== "request") return null; // a no-trade clause means it
    if (r() >= chance) return null;
    const me = W.byId(car.league, car.club), pool = car.league.teams.filter((t) => t.club !== car.club).sort((a, b) => W.pct(b) - W.pct(a)).slice(0, 8);
    const rv = car.rival.level === "MLB" && car.rival.club && car.rival.club !== car.club && pool.some((t) => t.club === car.rival.club) && r() < 0.35 ? car.rival.club : null;
    const to = rv || pick(r, pool).club;
    tradeTo(car, to, "deadline");
    return { to, from: me.club };
  }
  // a trade (or a free agent move): new club, new colours, new clubhouse. Your contract comes with you
  function tradeTo(car, club, why) {
    const from = car.club; if (club === from) return;
    (car.former||={})[from]=car.crew?.mate||"An old teammate";
    car.chem*=.5; car.trust*=.5;
    car.club = club; car.teams.push({ club, y: car.year, how: why });
    if (car.contract) car.contract.club = club;
    if (car.level === "MLB" && car.league) { car.league.us = club; } else if (car.league) car.league = newLeague(car, car.level, car.league.day);
    car.season.team = teamFor(car, car.level).full; car.crewKey = null; setCrew(car);
    const T = teamFor(car, car.level).full, F = teamFor({ club: from }, "MLB").full;
    if (why !== "fa") { trophy(car, "traded"); news(car, `TRADED: ${car.p.name} goes from the ${F} to the ${T}.`, "big", "priya"); car.scenes.push({ id: "trade", from, to: club }); L.memory(car, `trade${car.year}${club}`, { kind: "move", title: "Traded", head: `${car.p.name} joins the ${T}`, text: `Your agent called at 6:10 a.m. By noon your locker in ${F.split(" ").slice(0, -1).join(" ") || "the old clubhouse"} was empty.`, team: T }); }
    else { car.scenes.push({ id: "fa", from, to: club }); L.memory(car, `fa${car.year}${club}`, { kind: "move", title: "Free agent signing", head: `${car.p.name} signs with the ${T}`, text: "A press conference, a new jersey held up for the cameras, a new city to learn.", team: T, gold: true }); }
    L.voice(car, "traded", { club: clubName(club) });
    if (car.rival.club === club) { news(car, `Plot twist: ${car.rival.name}, the draft-class rival, is now ${car.p.name}'s teammate. Their lockers are next to each other. Somebody did that on purpose.`, "rival", "lou"); L.rel(car, "rival", 20, "Became teammates"); }
  }
  // the regular season is over: awards, and the postseason or the winter
  function endRegular(car) {
    const se = car.season, lg = W.LG[car.club], s = slash(se.byLevel.MLB || blank()), me = se.byLevel.MLB || blank();
    // Old saves can already be at the end of a shortened return season.
    W.catchUp(car.league, Math.max(0, car.league.total - car.league.day));
    const Lb = leadersFor(car), ld = se.lead || {};
    Y.gloveAward(car);
    if (me.pa >= 60) {
      if (ld.avgRank === 1) award(car, `${lg} batting champion`, "batTitle");
      if (ld.hrRank === 1 && me.hr > 0) award(car, `${lg} home run leader`, "hrTitle");
      if (ld.rbiRank === 1 && me.rbi > 0) award(car, `${lg} RBI leader`, "rbiTitle");
      const race = W.race(car.league);
      // the best bat in the league, on a full season, and the voters like a contender (or a monster year)
      const top = (k, n) => !!ld[k] && ld[k] <= n, title = ld.hrRank === 1 || ld.avgRank === 1; // a batting or home run title on a contender with a top-two bat gets the votes, like a real MVP race
      if (me.pa >= ld.min && ((ld.opsRank === 1 && (race.in || (top("hrRank", 3) && top("avgRank", 3)))) || (top("opsRank", 2) && title && (race.in || (top("hrRank", 3) && top("avgRank", 3)))))) { award(car, `${lg} Most Valuable Player`, "mvpMLB"); L.memory(car, `mvp${car.year}`, { kind: "award", title: "Most Valuable Player", head: `${car.p.name}, ${car.year} ${lg} MVP`, text: "The phone call came during dinner. You let it ring twice, just to be sure.", stats: `${f3(s.avg)} / ${me.hr} HR / ${me.rbi} RBI`, gold: true }); }
      if (car.mlb.ab-me.ab<=130 && !car.awards.some((a) => /Rookie of the Year/.test(a.name) && /^(AL|NL)/.test(a.name)) && me.pa >= 120 && s.ops >= 0.78) { award(car, `${lg} Rookie of the Year`, "royMLB"); L.memory(car, `roy${car.year}`, { kind: "award", title: "Rookie of the Year", head: `${car.p.name}, ${lg} Rookie of the Year`, text: "The best first year in the league. The veterans made you carry the trophy onto the bus.", stats: `${f3(s.avg)} / ${me.hr} HR`, gold: true }); }
    }
    if (me.hr >= 15 && (!car.pr.hrSeason || me.hr > car.pr.hrSeason)) car.pr.hrSeason = me.hr;
    if (me.hr >= 20) trophy(car, "hr20");
    if (me.ab >= 300 && slash(me).avg >= 0.3) trophy(car, "avg300");
    L.incentivesPaid(car);
    const sd = W.seeds(car.league, lg);
    if (sd.includes(car.club)) {
      car.post = W.bracket(car.league); car.stage = "post"; se.post = { seed: sd.indexOf(car.club) + 1 };
      trophy(car, "october"); news(car, `OCTOBER: the ${teamFor(car, "MLB").full} are in, as the No. ${sd.indexOf(car.club) + 1} seed.`, "big", "sunny");
      // the top two seeds wait out the wild card round
      if (sd.indexOf(car.club) <= 1) { W.simRound(car.post, car.league); W.advance(car.post, car.league); }
      matchups(car); L.voice(car, "october"); TALE.beat(car, "october");
      return "post";
    }
    news(car, `The ${teamFor(car, "MLB").full} miss the postseason. ${car.p.name} finishes at ${f3(s.avg)} with ${me.hr} homers and ${me.rbi} RBI.`, "story", "marv");
    return winterStart(car);
  }
  // a postseason game is over: the series, the round, maybe a parade
  function postGame(car, won, recap) {
    const P = car.post, s = W.record(P, car.club, won); if (!s) return;
    if (s.round === 3) add(car.season.seriesLine ||= blank(), recap.line);
    const w = W.winner(s);
    recap.series = { name: W.roundName(P, s), wa: s.a === car.club ? s.wa : s.wb, wb: s.a === car.club ? s.wb : s.wa, best: s.best, over: !!w, won: w === car.club };
    J.october(car,recap,s.round);
    if (!w) return;
    if (w === car.club) {
      news(car, `${teamFor(car, "MLB").full} win the ${W.roundName(P, s)}, ${recap.series.wa}-${recap.series.wb}.`, "big", "sunny");
      if (s.round === 3) return champion(car);
      W.simRound(P, car.league); W.advance(P, car.league); matchups(car);
    } else {
      P.out = s.round; news(car, `The season ends in the ${W.roundName(P, s)}. ${teamFor(car, "MLB").full} fall ${recap.series.wa}-${recap.series.wb}.`, "story", "marv");
      while (!P.done) { W.simRound(P, car.league); if (!W.advance(P, car.league)) break; }
      if (P.champ) news(car, `The ${teamFor({ club: P.champ }, "MLB").full} win the World Series.`, "story", "priya");
    }
  }
  // a new series: is anyone you know in the other dugout?
  function matchups(car) {
    const s = W.mine(car.post, car.club); if (!s) return;
    const opp = s.a === car.club ? s.b : s.a, P = L.people(car), on = (x) => x && x.club === opp && x.level === "MLB";
    if (on(P.roomie)) news(car, `Former Roommates Set to Meet on Baseball's Biggest Stage: ${car.p.name} and ${P.roomie.name}, ${W.roundName(car.post, s)}.`, "big", "lou");
    else if (on(P.colMate)) news(car, `From the ${car.collegeName} Dorms to the ${W.roundName(car.post, s)}: ${car.p.name} vs. old college teammate ${P.colMate.name}.`, "big", "sunny");
    else if (car.rival.club === opp && car.rival.level === "MLB") news(car, `The draft-class rivalry goes to October: ${car.p.name} vs. ${car.rival.name}.`, "big", "marv");
  }
  function champion(car) {
    const P = car.post; P.champ = car.club; P.done = true; car.titles = (car.titles || 0) + 1; car.ringOf = car.club;
    trophy(car, "champ"); car.fans = clamp(car.fans + 15, 0, 100);
    const pl = car.season.postLine || blank(), finals = car.season.seriesLine || blank(), mvp = finals.pa >= 8 && (slash(finals).ops >= 0.95 || finals.hr >= 3);
    if (mvp) award(car, "World Series MVP", "psMVP");
    news(car, `WORLD CHAMPIONS. The ${teamFor(car, "MLB").full} win the World Series. ${car.p.name}: ${pl.h} for ${pl.ab}${pl.hr ? `, ${pl.hr} HR` : ""} in October.`, "big", "sunny");
    L.memory(car, `champ${car.year}`, { kind: "champ", title: "World Series champions", head: `${car.year} World Champions: the ${teamFor(car, "MLB").full}`, text: `Confetti in your hair for a week. ${mvp ? "And the World Series MVP trophy on the passenger seat. " : ""}A parade where you could hear ${car.p.town ? car.p.town : "your hometown"} cheering from three states away.`, stats: `${pl.h}-for-${pl.ab}, ${pl.hr} HR in October`, gold: true });
    DEEP.mile(car, "champ", { t: `${car.year} World Series champions`, stats: { h: pl.h, ab: pl.ab, hr: pl.hr }, big: 1 }); DEEP.tell(car, "CHAMPIONSHIP", `champ-${car.year}`, { significance: "World Series champions", data: { y: car.year, mvp, line: pl } }); L.voice(car, "champ");
    car.scenes.push({ id: "champ", mvp });
  }
  const strIn = (car) => (club) => { const t = car.league && W.byId(car.league, club); return t ? t.str : 0.5; };
  // the season's over (no October, or October's done): contracts, sponsors, then a new year
  function winterStart(car) {
    car.stage = "winter";
    { const H = helpers(car); DEEP.seasonEnd(car, H); DEEP.winter(car, H, car.league && car.league.level === "MLB" ? car.league : null, car.post); }
    clubWinter(car);
    if (review(car)) news(car,review(car),"story","priya");
    const relWhy = releaseCheck(car);
    car.seasons.push(seasonRow(car));
    // a season counts toward service time only if most of it was in the majors (about 150 plate appearances)
    const mlbPA = (car.season.byLevel.MLB || blank()).pa;
    if (car.level === "MLB" && mlbPA >= 150) car.svc = (car.svc || 0) + 1;
    else if (mlbPA > 0) news(car, car.level === "MLB" && !(car.season.byLevel.AAA || blank()).g ? `${car.p.name} didn't get enough trips to the plate for ${car.year} to count as a full big league season.` : `${car.p.name} spent most of ${car.year} in the minors: it doesn't count as a full big league season.`, "story", "priya");
    if (car.contract) car.contract.left = Math.max(0, car.contract.left - 1);
    if ((car.svc || 0) >= 10) trophy(car, "decade");
    if (car.seasons.filter((s) => s.level !== "COL").length >= 10) trophy(car, "decade");
    const strOf = strIn(car);
    mentorWinter(car);
    if (relWhy) { release(car, relWhy); return "winter"; }
    L.winter(car, strOf);
    if (!car.offers) L.sponsorOffer(car, "winter");
    if (!mustRetire(car)) TALE.beat(car, "winterBig");
    return "winter";
  }
  // a new year in the big leagues
  function newYear(car) {
    if (car.stage !== "winter" || car.offers) return false;
    if (car.contract && car.contract.left <= 0 && car.level === "MLB") car.contract = L.contract({ club: car.club, years: 1, salary: Math.max(L.MIN, Math.round(L.worth(car) * 0.8 / 50000) * 50000), kind: "min" });
    car.year++; car.age++; offseason(car); car.post = null;
    L.sponsorSeason(car, helpers(car));
    const inMinors = car.level !== "MLB";
    car.stage = inMinors ? "minors" : "mlb"; car.lvGames = 0; startSeason(car);
    if (inMinors) arrive(car, car.level); else comeback(car);
    captainCheck(car);
    if (!inMinors && car.ringOf === car.club) car.scenes.push({ id: "rings", y: car.year - 1 }); // opening day, with the club you won it with
    delete car.ringOf;
    const mt = L.mentorCheck(car);
    if (mt) {
      news(car, `The ${teamFor(car, "MLB").full} have asked ${car.p.name} to mentor ${mt.name}, a ${mt.age}-year-old ${{ C: "catcher", SS: "shortstop", CF: "center fielder", RF: "outfielder" }[mt.pos] || "infielder"} in ${LV[mt.level].name}. "You've been where he is," says the farm director.`, "big", "sunny");
      L.rel(car, "mentee", 0, "Paired up in spring training");
    }
    if (car.age >= 32 && (car.age === 32 || car.age % 3 === 0 || car.age >= 39)) { const late = [`still the first one in the cage`, `still taking ground balls before anyone else is dressed`, `still stretching for forty minutes and calling it "a few"`, `still the one the rookies ask about the pitcher`];
      news(car, car.age === 32 ? `${car.p.name} turns 32. ${L.pv(car, { grinder: "Still first in the cage.", quiet: "Still says nothing. Still hits.", showman: "Still has the bat flip. Slightly lower trajectory.", clown: "Still pranks the rookies. Slower getaway now." })}` : `${car.p.name} turns ${car.age}, ${late[(car.age - 33) % late.length]}.`, "story"); } // a birthday line now and then, not the same one every spring
    spring(car);
    { const H = helpers(car); DEEP.newManager(car, H); DEEP.spring(car, H); DEAL.signature(car); }
    return true;
  }
  /* ---------- released: a club lets you go. You choose a minor league deal somewhere else, or retirement ---------- */
  function releaseCheck(car) {
    if (!car.debut || car.mlbRunway > 0) return null;
    const se = car.season, ml = se.byLevel.MLB || blank(), aaa = se.byLevel.AAA || blank(), mo = ml.pa >= 60 ? slash(ml).ops : null, ao = aaa.pa >= 60 ? slash(aaa).ops : null;
    const opts = car.options == null ? 3 : car.options;
    // a club carries a light bat for a while, not for ten years: one bad season is enough once the new-player protection is
    // spent, and so are two weak ones in a row
    const last = (car.seasons.slice(-1)[0] || {}).byLevel?.MLB, lo = last && last.pa >= 60 ? slash(last).ops : null;
    if (mo != null && mo < 0.59 && car.age >= 24) return "mlb";
    if (mo != null && mo < 0.64 && (opts <= 0 || (lo != null && lo < 0.64)) && car.age >= 26) return "mlb";
    if (ml.pa < 60 && ao != null && ao < 0.66 && car.age >= 26) return "aaa";
    if (car.age >= 37 && mo != null && mo < 0.66) return "mlb";
    return null;
  }
  // the clubs that call: fewer as you age, none at all past a point
  function release(car, why) {
    const r = rnd(`${car.seed}|release|${car.year}|${car.relCount || 0}`), lv = car.debut ? "AAA" : car.level;
    const old = car.debut ? car.age >= 36 : car.age >= 28;
    const n = old || (car.relCount || 0) >= 2 ? 0 : car.age >= 32 || (car.relCount || 0) >= 1 ? 1 : 2, pool = CLUBS.filter((c) => c !== car.club);
    const clubs = []; while (clubs.length < n) { const c = pick(r, pool); if (!clubs.includes(c)) clubs.push(c); }
    car.relCount = (car.relCount || 0) + 1; car.contract = null;
    news(car, `RELEASED: the ${teamFor(car, "MLB").full} release ${car.p.name}. ${clubs.length ? `${L.people(car).agent.name} has ${clubs.length === 1 ? "one club" : "two clubs"} on the phone with minor league deals.` : "The phone isn't ringing."}`, "big", "marv");
    car.offers = [{ kind: "rel", why, level: lv, clubs: clubs.map((c) => ({ club: c, team: affiliate(c, lv).full, full: teamFor({ club: c }, "MLB").full })) }];
  }
  function relAnswer(car, k) {
    const o = car.offers && car.offers[0]; if (!o || o.kind !== "rel") return null;
    car.offers = null;
    const c = o.clubs[Number(k)];
    if (k === "retire" || !c) { car.flags.relRetire = 1; if (car.stage !== "winter") car.stage = "winter"; return retire(car); }
    const from = car.club; car.club = c.club; car.teams.push({ club: c.club, y: car.year, how: "minor league deal" });
    car.level = o.level; car.mlDeal = car.debut ? 1 : 0; car.contract = car.debut ? L.contract({ club: c.club, years: 1, salary: 150000, kind: "minors" }) : null;
    car.crewKey = null;
    news(car, `${car.p.name} signs a minor league deal with the ${c.full} and reports to the ${c.team}. ${car.debut ? "One more shot at the big leagues." : "A fresh start in a new organization."}`, "story", "priya");
    if (car.stage !== "winter") { // released in the minors: the new club's season starts now
      car.season.team = affiliate(car.club, car.level).full; setCrew(car); car.league = newLeague(car, car.level, 0); arrive(car, car.level);
    }
    return { club: c.club, from };
  }
  // the prospect you mentor: each winter he may move up; reaching the majors is the payoff
  function mentorWinter(car) {
    const w = L.mentorWinter(car); if (!w) return;
    const m = w.m, nm = car.p.name;
    if (m.done) {
      trophy(car, "mentor"); L.rel(car, "mentee", 15, "Made the majors");
      news(car, `${m.name} makes the big leagues. The first call after he got the news went to his mentor, ${nm}. ${w.worked >= 20 ? `"Everything I know about hitting a slider, I learned on ${nm}'s phone at midnight."` : `"Glad I could help a little," says ${nm}.`}`, "big", "sunny");
      L.memory(car, "mentor" + car.year, { kind: "award", title: "Mentor", head: `${m.name} reaches the majors`, text: `You met him in spring training ${m.since}, a kid in the minors with a long swing and a notebook. Now he has a locker of his own.`, stats: `${m.pos} · mentored since ${m.since}` });
    } else if (w.up) news(car, `${m.name}, the prospect ${nm} mentors, moves up to ${LV[m.level].name}. ${w.worked >= 20 ? "He credits the extra work." : "He did most of it on his own this year."}`, "story", "priya");
    else news(car, `${m.name}, the prospect ${nm} mentors, stays in ${LV[m.level].name} another year. ${w.worked >= 20 ? "He's close." : "He could use more of your time."}`, "story");
  }
  // the captain's C: years of being the one the clubhouse follows
  function captainCheck(car) {
    if (car.level !== "MLB" || (car.svc || 0) < 5 || car.chem < 1 || L.dev(car, "lead") < 52) return;
    // Returning captains keep their standing. New candidates need support across springs.
    if (!car.captain) {
      const ratings = L.standing(car);
      if (L.dev(car, "lead") < 72 || ratings.chem < 83 || ratings.trust < 67) return;
      if (car.voteYear === car.year) return;
      car.voteYear = car.year;
      car.votes = (car.votes || 0) + 1;
      if (car.votes < 3) {
        news(car, car.votes === 1
          ? `${car.crew.mgr} asks ${car.p.name} to speak for the hitters at the next team meeting. First vote toward the C.`
          : `Two votes for ${car.p.name} in two different springs. The next one earns the captain’s patch.`, "story", "sunny");
        return;
      }
    }
    const first = !car.captain; car.captain = (car.captain || 0) + 1; L.grow(car, "lead", 1.5);
    if(first) J.scene(car,"captainNight","Captain night",car.crew.mgr+" turns the jersey around.","A C above number "+car.p.num+". The room stands up.");
    if (first) { trophy(car, "captain"); news(car, `${car.p.name} is named captain of the ${teamFor(car, "MLB").full}. The C goes on the jersey on opening day.`, "big", "sunny"); L.memory(car, "captain", { kind: "award", title: "Team captain", head: `Captain ${car.p.name}`, text: "The manager handed you the jersey with the C already sewn on. Your hands were not steady.", gold: true }); }
  }
  // retirement: eligible after three big league seasons, or at 35
  const canRetire = (car) => car.stage === "winter" && !car.offers && ((car.svc || 0) >= 3 || car.age >= 35);
  // no more offers: 42, or 36 and up coming off a season that nobody wants to pay for
  const lastOps = (car) => { const s = car.seasons[car.seasons.length - 1]; const x = s && (s.byLevel && s.byLevel.MLB || s.stats); return x && x.pa >= 40 ? slash(x).ops : 1; };
  const mustRetire = (car) => !!car.flags.relRetire || car.stage === "winter" && !car.offers && (car.age >= 42 || (car.age >= 36 && (car.svc || 0) >= 3 && lastOps(car) < 0.62));
  const topLevel = (car) => { let t = car.level === "COL" ? "R" : car.level; for (const s of car.seasons) for (const k of Object.keys(s.byLevel || {})) if (LV[k] && s.byLevel[k].g && LV[k].i > LV[t].i) t = k; return t; };
  // One set of career totals for every goodbye: the retirement page, the film, the shared card. The majors if there
  // were any, otherwise the whole pro career and how high it climbed
  function tally(car) {
    const common = { top: topLevel(car), titles: car.titles || 0 };
    if (car.debut) return { ...common, big: true, line: car.mlb, seasons: car.svc || 0 };
    // College and the first pro season can share a year. Keep the all-level
    // career line intact for Stats, including older saves without byLevel.
    const line = { ...car.career }, years = new Set();
    for (const row of car.seasons) {
      const college = row.byLevel?.COL || (row.level === "COL" && row.stats);
      if (college) for (const k of Object.keys(line)) line[k] = Math.max(0, line[k] - (college[k] || 0));
      if (row.level !== "COL") years.add(row.year);
    }
    return { ...common, big: false, line, seasons: years.size };
  }
  // the last two cards of the career film. Nothing is listed that never happened
  function filmEnd(car) {
    const t = tally(car), n = (k, one, many) => `${k.toLocaleString("en-US")} ${k === 1 ? one : many || one + "s"}`, out = [];
    const rows = car.seasons.flatMap((s) => (t.big ? [["MLB", s.byLevel && s.byLevel.MLB]] : Object.entries(s.byLevel || {}).filter(([k]) => k !== "COL")).map(([lv, x]) => ({ y: s.year, lv, x }))).filter((r) => LV[r.lv] && r.x && r.x.pa);
    const best = rows.sort((a, b) => b.x.hr - a.x.hr || b.x.h - a.x.h)[0], bits = (x) => [x.h && n(x.h, "hit"), x.hr && n(x.hr, "home run"), x.rbi && `${x.rbi.toLocaleString("en-US")} RBI`].filter(Boolean);
    if (best && bits(best.x).length) out.push(["celebrate", t.big ? "Peak season" : `Best season · ${LV[best.lv].name}`, String(best.y), (t.big && best.x.hr ? [n(best.x.hr, "home run"), best.x.rbi && `${best.x.rbi} RBI`].filter(Boolean) : bits(best.x)).join(" · ")]);
    const last = bits(t.line).concat(t.titles ? n(t.titles, "title") : [], !t.big && car.awards.length ? n(car.awards.length, "award") : []);
    out.push(["locker", "Final credits", t.big ? n(t.seasons, "MLB season") : `Reached ${LV[t.top].name}`, (t.big ? last : [n(t.seasons, "professional season"), ...last]).join(" · ") || car.p.name]);
    return out;
  }
  function retire(car) {
    if (!canRetire(car) && !mustRetire(car)) return null;
    const h = L.ballot(car, L.hof(car));
    { const H = helpers(car), last = car.last; ARC.closeAll(car, H); if (last && last.line) DEEP.mile(car, "last", { opp: last.opp, stats: { h: last.line.h, ab: last.line.ab, hr: last.line.hr }, score: `${last.us}–${last.them}`, what: `${last.line.h} for ${last.line.ab}`, big: 1 }); }
    car.pending = []; car.ask = null; car.sgoal = null;
    car.stage = "retired"; car.retired = { year: car.year, age: car.age, hof: h, teams: Array.from(new Set(car.teams.map((t) => t.club))) };
    if (!car.flags.relRetire) trophy(car, "farewell"); // a farewell tour is for going out on your own terms, not after a release
    const top = topLevel(car); // not everybody gets there: a career that ended in the minors is told as one
    const summary = tally(car);
    news(car, car.debut ? `${car.p.name} retires after ${car.svc || 0} big league season${car.svc === 1 ? "" : "s"}: ${car.mlb.h} hits, ${car.mlb.hr} homers in the majors.` : `${car.p.name} retires after ${summary.seasons} professional season${summary.seasons === 1 ? "" : "s"}, as high as ${LV[top].name}: ${summary.line.h} hits, ${summary.line.hr} homers.`, "big", "sunny");
    L.memory(car, "retire", { kind: "end", title: "Retirement", head: `${car.p.name} says goodbye`, text: car.debut ? "One last walk to home plate. The whole park on its feet. You tipped your cap to every section." : "You turned in the uniform, kept the cap, and shook every hand on the way to the parking lot.", stats: car.debut ? `${car.mlb.h} H · ${car.mlb.hr} HR · ${f3(slash(car.mlb).avg)} in the majors` : `${car.career.h} H · ${car.career.hr} HR · reached ${LV[top].name}`, gold: true });
    if(car.projects?.some(job=>job.id==="academy")){
      const player=ST.person(S.rng(car.seed+"academy"));
      J.scene(car,"academyFarewell","One last lesson",player+" brings a battered glove to your last press conference.","“You told me my first hit would come. Now I get to tell the next class.”");
    }
    if(car.awayName) J.scene(car,"lastTrip","The last road trip","Your last featured road trip was against the "+car.awayName+".","Your final featured line · "+(car.last?.line?.h||0)+" hits. You pack your cleats for good.");
    const loyal=car.seasons.filter(x=>x.byLevel?.MLB?.g&&x.team===teamFor(car,"MLB").full).length;
    if(loyal>=8&&(h.inducted||car.titles>=2)){
      J.scene(car,"rafters","Number "+car.p.num+" goes up",loyal+" seasons with "+teamFor(car,"MLB").full+".","The last uniform is framed behind home plate.");
      L.memory(car,"rafters",{kind:"award",title:"Number retired",head:teamFor(car,"MLB").full,text:"Number "+car.p.num+" joins the rafters.",gold:true});
    }
    if(loyal>=10&&h.inducted)J.scene(car,"statue","Outside the gates","A bronze figure stands in your "+car.p.stance+" stance.","The inscription reads "+car.p.name+" · "+car.mlb.h.toLocaleString("en-US")+" hits.");
    car.scenes.push({ id: "retire" }); L.voice(car, "retire"); if (car.debut) TALE.beat(car, "after", { rookie: affiliate(car.club, "R").full });
    DEEP.tell(car, "RETIREMENT", "retire", { significance: car.debut ? `Retires after ${car.svc || 0} big league seasons` : `Retires having reached ${LV[top].name}`, stats: car.debut ? { h: car.mlb.h, hr: car.mlb.hr, rbi: car.mlb.rbi } : { h: car.career.h, hr: car.career.hr, rbi: car.career.rbi }, data: { svc: car.svc || 0, titles: car.titles || 0, score: h.score } });
    if (h.inducted) DEEP.tell(car, "HALL_OF_FAME", "hof", { significance: "Elected to the Hall of Fame", data: { score: h.score, first: h.first, ballot: h.ballot } });
    if (h.inducted) {
      const interview=car.seasons.flatMap(x=>x.decisions||[]).at(-1);
      if(interview) J.scene(car,"column","The last column","I was skeptical when you chose “"+interview.choice+".”","I kept that interview. Today I wrote your name on my ballot.");
      trophy(car, "hof"); car.retired.hofYear = car.year + 5;
      news(car, `${car.p.name} is elected to the Hall of Fame${h.first ? " on the first ballot" : `, in year ${h.ballot.length} on the ballot`} with ${h.ballot[h.ballot.length - 1].pct}% of the vote.`, "big", "sunny");
      car.retired.hofYear = car.year + 4 + h.ballot.length;
      L.memory(car, "hof", { kind: "end", title: "Hall of Fame", head: `${car.p.name}, Hall of Famer, class of ${car.retired.hofYear}`, text: "A bronze plaque, a speech you rewrote eleven times, and a front row full of people who got you here.", stats: `Hall of Fame score ${h.score}`, gold: true });
      car.scenes.push({ id: "hof" });
    } else if (h.eligible && h.ballot.length) news(car, `The Hall of Fame vote: ${h.ballot.map((b, i) => `year ${i + 1}, ${b.pct}%`).join("; ")}. ${h.ballot[h.ballot.length - 1].pct >= 5 ? "Ten years on the ballot ran out." : "Off the ballot."} 75% gets you in.`, "story", "priya");
    return car.retired;
  }

  /* ---------- the end of a minor league season (and the winter) ---------- */
  function review(car) {
    const s = car.season, b = s.best;
    if (!b) return "";
    return `Season in review · Best featured game against ${b.opp}, ${b.line.h} for ${b.line.ab}${b.line.rbi ? ` with ${b.line.rbi} RBI` : ""}. Longest hitless stretch in featured games was ${s.longestDry}. ${b.quote}`;
  }
  function spring(car) {
    const p = car.p, last = car.seasons.at(-1), s = last?.byLevel?.MLB || last?.stats;
    const lines = [`${car.crew.mgr} has the first meeting at sunrise. Number ${p.num} is already in the cage.`,
      `The first sound out of camp is “${p.song}” on a tinny clubhouse speaker.`,
      `${car.crew.coach} pins last year’s ${s?.hr || 0} homers to the cage. The next column is empty.`,
      `${p.town || car.collegeName} gets the first interview. “What changes at ${car.age}?”`,
      `${car.crew.mate} has a new rule. Whoever hits the first homer has to teach the ${p.celebrate.toLowerCase()}.`];
    news(car,`${car.season.team} · Spring ${car.year}. ${lines[car.year%lines.length]}`,"story","lou");
  }
  function seasonRow(car) {
    const s = car.season, line = s.byLevel.MLB || s.stats;
    const team = car.league && W.byId(car.league,car.league.us);
    if (line.pa && s.year===car.year) {
      const scope = s.byLevel.MLB ? "MLB" : s.level==="COL"?"College":"Minors";
      L.memory(car,"year-"+car.year+"-"+scope,{kind:"season",title:`${car.year} · ${scope} season`,head:s.team,
        text:review(car)||tidy(`${line.h} hits and ${line.hr} homers.`),
        card:{club:car.club,college:car.college,pos:car.p.pos,scope,h:line.h,ab:line.ab,hr:line.hr,rbi:line.rbi,lk:L.lookKey(car.p)}});
    }
    return { decisions:s.decisions, review:review(car), year: car.year, age: car.age, level: car.season.level, team: car.season.team, w: team?.w ?? s.w, l: team?.l ?? s.l, stats: car.season.stats, byLevel: car.season.byLevel, bySource: car.season.bySource, post: car.season.postLine || undefined, champ: car.post && car.post.champ === car.club || undefined }; }
  function offseason(car) {
    for (const [k] of RATINGS) if (k !== "dur") { const d = (1.2 + rnd(car.seed + "|off|" + car.year + k)() * 1.6) * ageF(car.age); car.r[k] = clamp(Math.round((car.r[k] + d * clamp((car.cap[k] - car.r[k]) / 10, 0, 1)) * 100) / 100, 20, car.cap[k]); }
    if (car.age >= 32) car.r.spd = clamp(car.r.spd - 1.5, 20, 80); // legs go first (the sim's speed only)
    // then the bat: from 33 on, Contact, Power and Eye slip a little more each winter (the scouts' tools and the
    // simulated at-bats; the swing you take yourself is always your own)
    if (car.age >= 32) for (const k of ["con", "pow", "eye"]) car.r[k] = clamp(Math.round((car.r[k] - (car.age - 31) * 0.9) * 100) / 100, 20, 80); // hitters decline in their thirties
    car.form = car.perks && car.perks["ls-vacation"] ? 0.2 : 0;
    car.flags = { townLevels: car.flags.townLevels, injCD: 0, gerald: car.flags.gerald, met: car.flags.met, hometown: car.flags.hometown, field: car.flags.field, scholar: car.flags.scholar, ball: car.flags.ball, farewell: car.flags.farewell, demoted: car.flags.demoted, bounce: car.flags.bounce, signature: car.flags.signature, feud: car.flags.feud };
    car.injury = null; car.recent = []; if (car.rival) car.rival.stats = blank();
    // the people you know move up too
    const P = L.people(car), r = rnd(`${car.seed}|winter|${car.year}`);
    for (const x of [P.colMate, P.roomie]) if (x && x.club && x.level !== "MLB" && r() < 0.5) x.level = nextLevel(x.level === "COL" ? "A" : x.level);
    L.aceStep(car, "winter");
  }
  function endSeason(car) {
    if (car.level === "MLB") return car.stage === "mlb" ? endRegular(car) : null;
    if (car.debut) { // a big leaguer who finished the year in Triple-A: the big league winter, and big league camp in the spring
      news(car, `The season ends with ${car.p.name} in Triple-A. Spring training is a fresh start.`, "story");
      J.mail(car,"The farm season is over. Which stop would you go back to after "+car.season.stats.g+" games?");
      move(car, "MLB"); W.catchUp(car.league, Math.max(0, car.league.total - car.league.day)); car.lvGames = 0;
      return winterStart(car);
    }
    { const H = helpers(car); DEEP.seasonEnd(car, H); DEEP.winter(car, H, null, null); }
    clubWinter(car); // the big league club's winter, shown on the season-end screen
    Y.gloveAward(car);
    // awards: the league's best, the best rookie, and the round numbers
    const lvs = Object.entries(car.season.byLevel).filter(([, x]) => x.pa >= 120).sort((a, b) => b[1].pa - a[1].pa);
    if (lvs.length) { const [lv, x] = lvs[0], o = slash(x);
      if (o.ops >= 0.95) award(car, `${LV[lv].name} MVP`, "mvp");
      else if (car.season.debut && o.ops >= 0.84) award(car, `${LV[lv].name} Rookie of the Year`, "roy"); }
    if (car.season.stats.hr >= 20) trophy(car, "hr20");
    if (car.season.stats.ab >= 300 && slash(car.season.stats).avg >= 0.3) trophy(car, "avg300");
    if (car.flags.gerald) telling(car, "gerald", FANS.GERALD, "fun");
    car.seasons.push(seasonRow(car));
    const s = slash(car.season.stats);
    news(car,review(car) || `${car.year} · ${car.season.team} closes the season.`, "story","priya");
    car.year++; car.age++; offseason(car);
    L.sponsorSeason(car, helpers(car));
    startSeason(car);
    // a new spring at the same level: last year still counts, but this year's bat counts for more
    if (car.lvStats && car.lvStats.pa) for (const k of Object.keys(car.lvStats)) if (typeof car.lvStats[k] === "number") car.lvStats[k] = Math.round(car.lvStats[k] * 0.4);
    spring(car);
    if (!car.scenes.length) TALE.beat(car, "winterFarm");
    // a prospect who stalls: the organization lets go
    const lvi = LV[car.level].i;
    if (car.age >= 31 || (car.age >= 26 && lvi <= LV.AA.i && s.ops < 0.62) || (car.age >= 28 && s.ops < 0.68)) release(car, "minors");
    return "minors";
  }

  // what's next on the career's path: a cutscene, a choice, an offer, the draft, the call-up, a game
  function next(car) {
    if (car.scenes && car.scenes.length) return { k: "scene", sc: typeof car.scenes[0] === "string" ? { id: car.scenes[0] } : car.scenes[0] };
    if (car.pending.length) return { k: "choice", ev: car.pending[0] };
    if (car.offers && car.offers.length) return { k: "offers", kind: car.offers[0].kind, list: car.offers };
    if (car.stage === "retired") return { k: "retired" };
    if (car.stage === "draft") return { k: "draft" };
    if (car.stage === "callup") return { k: "callup" };
    if (car.stage === "winter") return { k: "winter" };
    if (car.game) return { k: "game" };
    if (car.stage === "post") return car.post && !car.post.done && W.mine(car.post, car.club) ? { k: "schedule", post: true } : { k: "postEnd" };
    if (car.season.played >= car.season.feat) return { k: car.level === "COL" ? "showcaseEnd" : "seasonEnd" };
    return { k: "schedule" };
  }
  function startGame(car) { if (!car.game) car.game = makeGame(car); return car.game; }
  // a peek at the next game without starting it (same dice, so it's the game you'll get)
  function preview(car) { if (car.game) return car.game; if (car.stage === "post" && !(car.post && W.mine(car.post, car.club))) return null; return makeGame(car); }
  // October's over for you: on to the winter
  function postEnd(car) { if (car.stage !== "post") return null; return winterStart(car); }

  // a career saved by an older version: fill in what it's missing, keep everything it has
  // Only optional presentation records can be skipped. Leave game and choice
  // validation to the normal recovery path. Legacy scenes can be plain IDs.
  function cleanPresentation(car) {
    const valid = x => x && typeof x.id === "string" && x.id.trim();
    let repaired = false;
    for (const key of ["book", "scenes"]) {
      const rows = car[key];
      if (rows == null) { car[key] = []; continue; }
      if (!Array.isArray(rows)) throw new TypeError("Invalid career " + key);
      const keep = rows.filter(x => valid(x) || (key === "scenes" && typeof x === "string" && x.trim()));
      if (keep.length !== rows.length) { car[key] = keep; repaired = true; }
    }
    return repaired;
  }
  function migrate(car, report) {
    if (!car || typeof car !== "object" || !car.p || !car.r) return null;
    if (cleanPresentation(car) && typeof report === "function") report();
    if (car.armNotes != null) {
      const notes = Array.isArray(car.armNotes) ? car.armNotes : [];
      car.armNotes = notes.filter(x => x && typeof x.id === "string" && typeof x.name === "string" &&
        [x.h,x.ab,x.pa,x.year].every(Number.isSafeInteger) && typeof x.result === "string").slice(0,48);
      for (const x of car.armNotes) {
        const p = x.finish;
        if (p && (!Object.hasOwn(S.PITCHES,p.t) || ![p.x,p.z,p.mph].every(Number.isFinite))) x.finish = null;
      }
    }
    if(car.plan&&(!["con","eye","pow","spd"].includes(car.plan.k)||![1,2,3].includes(car.plan.left)))return null;
    if(car.summer?.active){
      const d=car.summer;
      if(![1,2,3].includes(d.round)||!Array.isArray(d.names)||d.names.length!==2**(4-d.round)||
        !Array.isArray(d.results)||!Number.isSafeInteger(d.pitches)||d.pitches<0||
        (d.live&&(!d.live.sc?.summer||!d.live.gs||!Array.isArray(d.live.log))))return null;
    }
    const d = fresh();
    if (car.season?.longYear && car.season.bigLeague && car.league && car.level !== "MLB") car.league.total = W.teamGames("MLB"); // sent down before the calendars matched
    if (!car.once) { car.once = {}; for (const [k, v] of Object.entries(car.flags || {})) if (v === true) car.once[k] = true; if (car.flags?.numberSwap && car.club) car.once["jersey" + car.club] = true; if (car.p?.nick) car.once.byline = true; }
    for (const f of car.feed || []) if (!Number.isInteger(f.likes)) f.likes = Math.max(0, Math.round(Number(f.likes) || 0));
    if (!car.marks || !Number.isFinite(car.marks.h) || !Number.isFinite(car.marks.hr)) car.marks = Y.seen(car.mlb); // numbers already passed aren't celebrated late
    if (car.plays && typeof car.plays !== "object") delete car.plays;
    if (car.game && car.game.play && !Y.PLAYS[car.game.play.k]) delete car.game.play;
    if (car.cross && (!car.cross.done || typeof car.cross.done !== "object" || !Array.isArray(car.cross.due))) delete car.cross; // a damaged crossroads record starts over
    // a minor league club that moved or was renamed since this season was saved: one name everywhere
    if (car.club && AFF_I[car.level] != null && car.league && Array.isArray(car.league.teams) && car.league.level === car.level) {
      for (const t of car.league.teams) if (t && AFF[t.club]) { const a = affiliate(t.club, car.level); if (t.id === a.id) { t.name = a.full; t.short = a.name; } }
      const a = affiliate(car.club, car.level); if (car.season?.team) car.season.team = a.full;
    }
    L.cleanFeed(car);
    if (car.p && car.p.throws === "L" && ["C", "2B", "SS", "3B"].includes(car.p.pos)) car.p.pos = car.p.pos === "SS" || car.p.pos === "2B" ? "CF" : "1B"; // an older save could pair a left arm with a right-handed-only spot
    for (const k of Object.keys(d)) if (car[k] == null) car[k] = d[k];
    for (const k of ["fans", "cash", "chem", "trust", "rep", "form"]) if (!Number.isFinite(car[k])) car[k] = d[k];
    car.cash = Math.max(0, car.cash); car.fans = clamp(car.fans, 0, 100);
    for (const game of car.season?.games || []) if (game.town) (car.flags.townLevels ||= {})[game.lv || car.level] = true;
    car.p = Object.assign({ throws: "R", nick: "", height: 73, build: "athletic", stance:"classic", personality: "grinder", song: ST.SONGS[0], celebrate: ST.CELEBRATIONS[0] }, car.p);
    car.p.look = Object.assign({ skin: 0, hair: 0, whiskers: null, eyeBlack: true, bat: "ash", gloves: "team", cleats: "black", helmet: "gloss" }, car.p.look || {});
    if (!car.collegeName && COL[car.college]) car.collegeName = COL[car.college].name;
    if (!car.dx || car.dx.cons == null) car.dx = Object.assign({}, PERSONA[car.p.personality] || PERSONA.grinder, car.dx || {});
    if (car.crew && !car.crew.coach) car.crew.coach = ST.person(rnd(`${car.seed}|coach|${car.crewKey}`));
    L.people(car); if (car.rival && car.rival.rel == null) car.rival.rel = -10;
    // playtest rounds 20-21: the renamed rival pitch, minor league options, and the old ace kind
    if (car.options == null) car.options = 3;
    if (car.people.ace && car.people.ace.kind === "Splitter closer") car.people.ace.kind = "Splitter specialist";
    if (car.people.ace && !car.people.ace.school) car.people.ace.school = COLLEGES.find((c) => c.id !== car.college).id;
    if (car.club && car.people.ace.level === "COL") L.aceStep(car, "draft");
    if (!car.crew && car.season) setCrew(car); else L.meetPros(car);
    DEEP.clean(car);
    if (car.club && !car.teams.length) car.teams.push({ club: car.club, y: car.draft ? car.draft.year : car.year, how: "draft" });
    if ((car.v || 1) < 2) {
      if (car.stage === "callup" && car.level === "MLB") { car.level = "AAA"; if (car.season) { car.season.level = "AAA"; car.season.team = teamFor(car, "AAA").full; } } // v1 set the level at the call; v2 sets it at the debut
      // the first version's farm director goal becomes promotion readiness
      if (car.level !== "COL" && car.level !== "MLB" && !car.lvObj.length) { const keep = car.lvGames; arrive(car, car.level, false); car.lvGames = keep; car.lvStats = Object.assign(blank(), car.season && car.season.byLevel[car.level] || {}); }
      if (car.season && car.level !== "COL" && !car.league) car.league = newLeague(car, car.level, Math.min(car.season.played * (1 + planOf(car.level).gap), W.teamGames(car.level) - 1));
      // the first version ended at the debut: carry on into the big leagues
      if (car.stage === "done") {
        car.stage = "mlb"; car.level = "MLB"; car.contract = L.contract({ club: car.club, years: 1, salary: L.MIN, kind: "min" });
        if (car.debut && !car.book.some((m) => m.id === "debut")) L.memory(car, "debut", { kind: "big", title: "Big league debut", head: `${car.p.name} makes a major league debut`, text: `First at-bat: ${String(car.debut.banner || "").toLowerCase()}, against the ${car.debut.opp}.`, gold: true });
        car.seasons.push(seasonRow(car)); car.year++; car.age++; offseason(car); car.lvGames = 0; startSeason(car);
        news(car, `The story continues: ${car.p.name}'s first full big league season starts now.`, "big", "sunny");
      }
      car.goal = null;
    }
    if (car.v < 3 && car.level === "MLB" && car.stage === "mlb" && !car.season.longYear && car.season.feat === 20 && car.league?.total === 162) {
      car.season.longYear = true;
      car.season.feat = car.season.played + Math.ceil((162-car.league.day)/3);
    }
    // back in the majors but still on a minor league deal: the contract is put right, and the comeback trophy handed over quietly
    if (car.level === "MLB" && car.stage !== "retired") { majorDeal(car); if (car.mlDeal) { car.mlDeal = 0; trophy(car, "comeback"); } }
    car.v = VERSION;
    return car;
  }
  /* ---------- backup code: the whole career, to move to another device ---------- */
  function exportCode(car) { const s = JSON.stringify(car); let b = ""; const u = new TextEncoder().encode(s); for (let i = 0; i < u.length; i++) b += String.fromCharCode(u[i]); return "DGC1." + btoa(b); }
  function importCode(code) {
    const m = /^DGC1\.([A-Za-z0-9+/=\s]+)$/.exec(String(code || "").trim()); if (!m) return null;
    try { const b = atob(m[1].replace(/\s+/g, "")), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const c = JSON.parse(new TextDecoder().decode(u)); return c && READS.includes(c.v) && c.p && c.r && c.season ? c : null; } catch (e) { return null; }
  }
  // the short version of a finished career, kept after it's gone (the Hall of careers on this device)
  function summary(car) {
    const m = slash(car.mlb || blank()), c = slash(car.career);
    return { id: car.seed, name: car.p.name, num: car.p.num, pos: car.p.pos, nick: car.p.nick, years: `${(car.draft && car.draft.year) || car.year}-${car.year}`, teams: Array.from(new Set((car.teams || []).map((t) => t.club))), svc: car.svc || 0,
      pro: { h: car.career.h, hr: car.career.hr, avg: f3(c.avg) }, mlb: { h: (car.mlb || blank()).h, hr: (car.mlb || blank()).hr, avg: f3(m.avg), ops: f3(m.ops) }, awards: car.awards.length, titles: car.titles || 0,
      hof: car.retired && car.retired.hof ? { score: car.retired.hof.score, in: car.retired.hof.inducted } : null, retired: !!car.retired, saved: Date.now(), stage: car.stage, level: car.level };
  }

  /* ---------- autopilot: play a career forward with the sim (tests and the development-only jump tool) ---------- */
  // pick: (kind, options) => choice. Uses only the career's own rules; never the daily challenge
  function autopilot(car, until, o) {
    o = o || {}; let steps = 0;
    while (steps++ < (o.max || 6000)) {
      if (until && until(car)) return true;
      const nx = next(car);
      if (nx.k === "scene") { car.scenes.shift(); continue; }
      if (nx.k === "choice") { const ch = nx.ev.choices; if (o.choose) { resolve(car, nx.ev.id, o.choose(nx.ev, car)); continue; } resolve(car, nx.ev.id, nx.ev.id === "school" ? ch[ch.length - 1][0] : ch[0][0]); continue; }
      if (nx.k === "offers") { if (o.offer) { answerOffer(car, o.offer(nx, car)); continue; } answerOffer(car, nx.kind === "fa" || nx.kind === "rel" ? 0 : nx.kind === "spons" ? "yes" : nx.kind === "ext" ? "yes" : "take"); continue; }
      if (nx.k === "draft") { drafted(car, o.club || "SEA"); continue; }
      if (nx.k === "showcaseEnd") { endShowcase(car); continue; }
      if (nx.k === "seasonEnd") { endSeason(car); continue; }
      if (nx.k === "postEnd") { postEnd(car); continue; }
      if (nx.k === "winter") { if (o.retireAt != null && car.age >= o.retireAt && canRetire(car)) { retire(car); continue; } if (mustRetire(car)) { retire(car); continue; } newYear(car); continue; }
      if (nx.k === "retired") return !until;
      if (nx.k === "callup") { const g = startDebut(car); simPA(car, g); finishDebut(car); continue; }
      const g = startGame(car); while (g.i < PAS) (o.play ? o.play(car, g) : simPA(car, g)); finishGame(car); train(car, ["con", "pow", "eye"][car.n % 3]);
    }
    return false;
  }
  // an answer to the offer on the table: sponsors (yes/haggle/no), arbitration (take/hearing), extension (yes/haggle/no), free agency (index)
  function answerOffer(car, k) {
    const o = car.offers && car.offers[0]; if (!o) return null; const H = helpers(car);
    if (o.kind === "spons") return L.sponsorAnswer(car, k, H);
    if (o.kind === "arb") return L.arbAnswer(car, k, H);
    if (o.kind === "ext") return L.extAnswer(car, k, H);
    if (o.kind === "fa") return L.faAnswer(car, Number(k) || 0, H, tradeTo);
    if (o.kind === "rel") return relAnswer(car, k);
    return null;
  }

  const api = { tidy, review, strIn, DEEP, ARC, TALE, TIES, DEAL, J, X, Y, VERSION, READS, LEVELS, LV, AFF, CLUBS, COLLEGES, COL, PRESTIGE, POS, POS_NAME, POS_WHO, RATINGS, STYLES, TRAIN, SHOWCASE, PAS, SEASON_FEAT, MLB_FEAT, READY, OBJ, SALARY,
    newCareer, migrate, tagOf, setCrew, buy, trophy, award, rankScore, nameAt, clubAt, overall, ovr, slash, f3, blank, add, affiliate, teamFor, startGame, preview, spotlight, lineup, manager, FARM_PARK, parkFor, moment, rules, armKey, recordPA, simPA, finishGame,
    train, resolve, next, endShowcase, endSeason, endRegular, postEnd, newYear, winterStart, canRetire, mustRetire, topLevel, tally, filmEnd, levelTotal, retire, drafted, projection, scoutingReport, roundWord, money, weakness,
    startDebut, finishDebut, combineOf, relAnswer, release, draftClubs, draftReveal, exportCode, importCode, summary, simGames, parentLeague, maxed, clubWinter, rates, scoreAt, ord, news, nextLevel, readiness, leadersFor, tradeTo, answerOffer, autopilot, atmos, helpers, salary, clubName };
  DEEP.bind(api, L, W); L.bind(api); J.bind(api,L,S,ST,PIT); Y.bind({ rnd, helpers, award, slash, blank, f3, LV, POS_NAME, PAS });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersCareer = api;
})(typeof self !== "undefined" ? self : this);
