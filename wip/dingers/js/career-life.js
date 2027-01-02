/* Dingers: Career mode's life off the field. The people who remember you, the Dingers Network (a made-up sports
   network that writes about your career), the social feed, the daily Career goals, the shop and your stuff, sponsors,
   your agent and contracts, the scrapbook, the trophy room and the Hall of Fame.
   Pure data and rules, no screens. Everyone and every brand here is made up.
   Nothing in this file changes how an at-bat is played: the six development ratings it raises (Power, Contact,
   Discipline, Clutch, Consistency, Leadership) feed your scouting, promotions, contracts and story only.
   Its randomness is its own ("dingers-life|..."), apart from the daily challenge. */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const X = root.DingersCrossroads || (typeof require !== "undefined" ? require("./career-crossroads.js") : null);
  const ST = root.DingersCareerStory || (typeof require !== "undefined" ? require("./career-story.js") : null);
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const DEAL = need("DingersCareerDeals", "./career-deals.js"), DEEP = need("DingersCareerDeep", "./career-deep.js"), VO = need("DingersCareerVoices", "./career-voices.js"), FANS = need("DingersCareerFans", "./career-fans.js");
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rng = (k) => S.rng("dingers-life|" + k);
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  let K = null; // career.js's api, handed over by bind()
  function bind(api) { K = api; }

  /* ---------- the six development ratings (20 to 80). Your swing never reads these ---------- */
  const DEV = [
    ["pow", "Power", "How far the scouts think it carries"],
    ["con", "Contact", "Bat-to-ball: what the scouts see in batting practice"],
    ["dis", "Discipline", "Strike-zone judgment, in the scouts' eyes"],
    ["clu", "Clutch", "Your reputation when it matters"],
    ["cons", "Consistency", "Day in, day out: slumps hurt less, streaks last longer"],
    ["lead", "Leadership", "What the clubhouse thinks of you"],
  ];
  const BASE = { pow: "pow", con: "con", dis: "eye", clu: "clu" }; // the scouts' starting read comes from your tools
  // a rating: your tools plus everything training, coaching, gear and the story have added, minus age
  function dev(car, k) {
    const b = BASE[k] ? car.r[BASE[k]] : 0, x = (car.dx && car.dx[k]) || 0, age = Math.max(0, car.age - 31) * (k === "lead" ? 0 : k === "cons" ? 0.4 : 1.5);
    return clamp(Math.round((b + x - age + DEEP.adj(car, k)) * 10) / 10, 20, 80); // adj: the specialty you chose, and its cost
  }
  // Each branch requires its first skill before the second. Spending is optional.
  const SKILLS = [
    ["Bat control", ["touch","Contact","con","More singles and fewer strikeouts in simulations"], ["zone","Discipline","dis","More walks in simulations"]],
    ["Extra bases", ["drive","Power","pow","More simulated doubles and homers"], ["legs","Speed","spd","More chances for triples and steals"]],
    ["Clubhouse", ["voice","Leadership","lead","Work toward the captain’s role"], ["steady","Consistency","cons","Soften the effect of a slump in simulations"]]
  ];
  // Optional advanced paths open over the career. At most 18 of 30 skills.
  const paths = [
    ["Power","pow","Extra-base power in simulations",["Gap power","Barrel work","Pull-side lift","Power to all fields"]],
    ["Contact","con","More simulated hits",["Short path","Two strikes","Inside out","Bat control"]],
    ["Discipline","dis","More walks in simulations",["Patience","Pitch log","Deep counts","Zone study"]],
    ["Athleticism","spd","Triples and steals in simulations",["First step","Sharp turns","Quick reads","Acceleration"]],
    ["Leadership","lead","Captaincy and mentorship",["Rookie guide","Team meetings","Road captain","Club leader"]],
    ["Consistency","cons","Less variation from form in simulations",["Rest routine","Travel routine","Reset day","Veteran focus"]]
  ];
  const advanced = paths.map(([title,key,detail,names])=>[title,...names.map((name,i)=>[key+i,name,key,detail])]);
  function skillTree(car) {
    const earned = [3,8,16,30,50,80,105,130,155,180,210,240,275,310,350,395,445,500], owned = car.skills || [];
    const points = earned.filter(n => car.n >= n).length - owned.length;
    const branches = (car.n>=80 ? SKILLS.concat(advanced) : SKILLS).map(([title,...nodes]) => ({title, nodes:nodes.map(([id,name,key,detail],i) => {
      const raw = key === "spd", value = raw ? car.r.spd : dev(car,key);
      const cap = raw ? car.cap.spd : 80;
      const done = owned.includes(id);
      const previous = nodes[i-1];
      const locked = i > 0 && !owned.includes(previous[0]) && (previous[2]==="spd" ? car.r.spd<car.cap.spd : dev(car,previous[2])<80);
      // within half a point of the top, a skill point would buy almost nothing: call it maxed
      const gain = Math.max(0,Math.min(2,cap-value)), maxed = gain < 0.5;
      return {id,name,key,detail,value,done,locked,requires:previous?.[1], gain:maxed?0:gain, cap, maxed, available:!done && !locked && !maxed && points>0 && car.stage!=="retired"};
    })}));
    return {branches, points, next:earned.find(n=>n>car.n)};
  }
  function learn(car,id) {
    const node = skillTree(car).branches.flatMap(b=>b.nodes).find(n=>n.id===id);
    if (!node?.available) return false;
    if (node.key === "spd") car.r.spd += node.gain;
    else car.dx[node.key] = (car.dx[node.key] || 0) + node.gain;
    (car.skills ||= []).push(id);
    return true;
  }
  function devAll(car) { const o = {}; for (const [k] of DEV) o[k] = dev(car, k); return o; }
  // raise (or lower) a rating by d. Room to grow shrinks as you near 80
  function grow(car, k, d) {
    car.dx = car.dx || {}; const now = dev(car, k), room = d > 0 ? clamp((80 - now) / 30, 0.15, 1) : 1;
    car.dx[k] = Math.round(((car.dx[k] || 0) + d * room) * 100) / 100;
  }
  const devOverall = (car) => { const d = devAll(car); return Math.round((d.pow * 1.2 + d.con * 1.3 + d.dis * 1.1 + d.clu * 0.5 + d.cons * 0.6 + d.lead * 0.3) / 5); };

  /* ---------- the six standing ratings, shown 0 to 100 ---------- */
  const STAND = [["trust", "Manager trust"], ["rep", "Scout reputation"], ["chem", "Clubhouse chemistry"], ["fans", "Fan popularity"], ["mkt", "Marketability"], ["lead", "Leadership"]];
  function standing(car) {
    return { trust: Math.round(((car.trust + 3) / 6) * 100), rep: Math.round(car.rep || 0), chem: Math.round(((car.chem + 3) / 6) * 100), fans: Math.round(car.fans), mkt: market(car), lead: Math.round(((dev(car, "lead") - 20) / 60) * 100) };
  }
  const BIG = new Set(["NYY", "NYM", "LAD", "LAA", "CHC", "CWS", "BOS", "PHI", "SF", "TOR"]); // big markets: sponsors pay a little more attention
  function market(car) {
    const pe = { showman: 14, clown: 9, grinder: 3, quiet: 0 }[car.p.personality] || 0, lv = K ? K.LV[car.level].i : 0;
    // how you're hitting right now counts most: nobody puts a .190 hitter on a cereal box
    const se = car.season && car.season.stats, ops = se && se.pa >= 40 ? K.slash(se).ops : 0.7, perf = clamp((ops - 0.7) * 120, -25, 20);
    const recentAw = (car.awards || []).filter((a) => a.y >= car.year - 2).length;
    return clamp(Math.round(car.fans * 0.4 + perf + (car.level === "MLB" && BIG.has(car.club) ? 5 : 0) + (car.p.nick ? 5 : 0) + Math.min(24, recentAw * 3) + pe + lv * 3 + (car.perks && car.perks["tr-media"] ? 8 : 0) + (car.titles || 0) * 6), 0, 100);
  }
  const word = (v) => (v >= 80 ? "Elite" : v >= 65 ? "Strong" : v >= 50 ? "Solid" : v >= 35 ? "Shaky" : "Low");
  const relWord = (v) => (v >= 60 ? "Close" : v >= 25 ? "Friendly" : v > -25 ? "Neutral" : v > -60 ? "Tense" : "Bad blood");

  /* ---------- personality: the same moment, four ways ---------- */
  const pv = (car, m) => m[car.p.personality] || m.grinder || "";
  // fans move a bit differently by personality: a showman's swings are bigger, a quiet pro's fans don't leave
  function fanMove(car, d) { const pe = car.p.personality; return d > 0 ? d * (pe === "showman" ? 1.3 : pe === "clown" ? 1.1 : 1) : d * (pe === "quiet" ? 0.3 : pe === "showman" ? 1.3 : 1); }

  /* ---------- people who remember you ---------- */
  const PF = ["Rocco", "Tobias", "Jules", "Amos", "Desmond", "Fabian", "Gideon", "Harlan", "Ignatius", "Jasper", "Kofi", "Leon", "Marlon", "Niko", "Osvaldo", "Percy", "Reggie", "Silas", "Teddy", "Vaughn"];
  const PL = ["Abernethy", "Batista", "Cormier", "Dabrowski", "Escobedo", "Fairbanks", "Gutierrez", "Halvorsen", "Ibarra", "Jankowski", "Kincaid", "Lockhart", "Mendoza", "Nygaard", "Ortega", "Prescott", "Rasmussen", "Strickland", "Toussaint", "Villalobos", "Fitzwater", "Galloway", "Haverford", "Iwasaki", "Jessup", "Kirkland", "Laramie", "Mulcahy", "Nakashima", "Okonkwo", "Pemberton", "Quarles", "Redfield", "Sandoval", "Tolliver", "Underhill", "Vasquez", "Wexler", "Yarbrough", "Zielinski"];
  const person = (r) => `${pick(r, PF)} ${pick(r, PL)}`;
  const ARM_KINDS = ["Power arm", "Curveball specialist", "Cutter-slider arm", "Splitter specialist"];
  const ARM_MIX = { "Power arm": { FF: 56, SL: 30, CH: 14 }, "Curveball specialist": { FF: 46, CU: 38, CH: 16 }, "Cutter-slider arm": { CT: 38, FF: 26, SL: 36 }, "Splitter specialist": { FF: 58, SP: 42 }, "Splitter closer": { FF: 58, SP: 42 } };
  // everybody gets a stable id, so the story can remember them for the whole career
  function people(car) {
    const P = car.people || (car.people = {}), r = rng(`${car.seed}|people`);
    if (!P.ace) { const kind = pick(r, ARM_KINDS); P.ace = { id: "ace", role: "Rival pitcher", name: person(r), ph: r() < 0.6 ? "R" : "L", kind, velo: 90 + Math.floor(r() * 3), level: "COL", club: null, school: null, rel: -20, h2h: { pa: 0, ab: 0, h: 0, hr: 0, k: 0, bb: 0, rbi: 0 }, last: null, moments: [], notes: [] }; }
    if (!P.colMate) P.colMate = { id: "colMate", role: "College teammate", name: person(r), pos: pick(r, ["C", "2B", "CF", "3B"]), rel: 45, club: null, level: "COL", notes: [] };
    if (!P.skeptic) P.skeptic = { id: "skeptic", role: "Skeptical reporter", name: "Marv Kessler", rel: -15, notes: [] };
    if (!P.agent) P.agent = { id: "agent", role: "Your agent", name: "Sid Marchetti", rel: 20, notes: [] };
    // the rival from your draft class is car.rival (career.js); here it gets a relationship too
    if (car.rival && car.rival.rel == null) car.rival.rel = -10;
    return P;
  }
  // your first pro roommate and hitting coach stay with you for good
  function meetPros(car) {
    const P = people(car);
    if (!P.roomie && car.level !== "COL" && car.crew) P.roomie = { id: "roomie", role: "First roommate", name: car.crew.mate, quirk: car.crew.quirk, rel: 35, level: car.level, club: car.club, notes: [] };
    if (!P.coach && car.level !== "COL" && car.crew && car.crew.coach) P.coach = { id: "coach", role: "Hitting coach", name: car.crew.coach, rel: 30, notes: [] };
  }
  // you only write to somebody you no longer share a room with
  const apart = (car) => { const f = people(car).roomie; return !!f && !(car.crew && car.crew.mate === f.name); };
  function rel(car, id, d, note) {
    const P = people(car), x = id === "rival" ? car.rival : P[id]; if (!x) return;
    const before=x.rel || 0;
    x.rel = clamp(Math.round(before + d), -100, 100);
    if (note) { x.notes = x.notes || []; x.notes.unshift({ y: car.year, t: note, seq: car.noteSeq=(car.noteSeq||0)+1, unread:true, change:x.rel-before }); if (x.notes.length > 6) x.notes.length = 6; }
  }
  /* ---------- mentoring: late in a big league career the club pairs you with one of its prospects. Time you give him
     (story choices) moves him up the ladder; when he reaches the majors it counts toward Leadership and a trophy.
     Up to two in a career. It never touches the swing ---------- */
  const MENTOR_UP = ["A+", "AA", "AAA", "MLB"];
  function mentorCheck(car) {
    const P = people(car), m = P.mentee;
    if (car.level !== "MLB" || car.age < 30 || (car.svc || 0) < 4) return null;
    if (m && (!m.done || (car.mentored || 0) >= 2 || car.year - m.doneY < 2)) return null;
    if (m && m.done) { P.mentees = (P.mentees || []).concat([{ name: m.name, pos: m.pos, y: m.doneY }]); }
    const r = rng(`${car.seed}|mentee|${car.year}`), used = new Set([P.ace && P.ace.name, P.colMate && P.colMate.name, P.roomie && P.roomie.name]);
    let name = person(r); for (let i = 0; i < 6 && used.has(name); i++) name = person(r);
    P.mentee = { id: "mentee", role: "The prospect you mentor", name, pos: pick(r, ["SS", "CF", "2B", "3B", "C", "RF"]), age: 19 + Math.floor(r() * 3), level: r() < 0.5 ? "A+" : "AA", prog: 0, rel: 30, club: car.club, since: car.year, notes: [] };
    grow(car, "lead", 1);
    return P.mentee;
  }
  // time spent on him this season (0-100 a level). d is the size of the choice
  function mentorWork(car, d) { const m = people(car).mentee; if (!m || m.done) return; m.prog = clamp((m.prog || 0) + d, 0, 100); m.seasonWork = (m.seasonWork || 0) + d; }
  // the winter: he moves up a level if the season's work (plus his own) got him there. Returns what happened, for the news
  function mentorWinter(car) {
    const m = (car.people || {}).mentee; if (!m || m.done) return null;
    const r = rng(`${car.seed}|menteeW|${car.year}`), own = 14 + Math.floor(r() * 14); // he works too
    m.prog = (m.prog || 0) + own; m.age = (m.age || 20) + 1;
    const worked = m.seasonWork || 0; m.seasonWork = 0;
    if (m.prog < 45) return { m, up: false, worked };
    m.prog = Math.min(30, m.prog - 45);
    const i = MENTOR_UP.indexOf(m.level); m.level = MENTOR_UP[Math.min(MENTOR_UP.length - 1, i + 1)];
    if (m.level === "MLB") { m.done = true; m.doneY = car.year; car.mentored = (car.mentored || 0) + 1; grow(car, "lead", 3); }
    else grow(car, "lead", 0.5);
    return { m, up: true, worked };
  }

  // the rival pitcher moves up the ladder too, a little behind you or a little ahead
  function aceStep(car, why) {
    const a = people(car).ace, r = rng(`${car.seed}|aceStep|${car.n}|${why}`), order = ["COL", "R", "A", "A+", "AA", "AAA", "MLB"];
    const mine = order.indexOf(car.level), his = order.indexOf(a.level);
    if (why === "draft") { a.level = car.level === "R" ? "R" : "A"; a.club = pick(r, K.CLUBS.filter((c) => c !== car.club)); a.velo += 1; return; }
    if (his < mine && r() < 0.55) { a.level = order[his + 1]; a.velo = Math.min(99, a.velo + (r() < 0.5 ? 1 : 0)); if (a.level === car.level) K.news(car, `${a.name}, the ${a.ph === "R" ? "righty" : "lefty"} who's had your number since college, has been promoted to ${K.LV[a.level].name}. Same level as you. Again.`, "rival"); }
    else if (his >= mine && his < 6 && r() < 0.15) a.level = order[his + 1];
  }
  // a matchup with him: the at-bat you played or the sim played
  function aceAB(car, res, extra) {
    const a = people(car).ace, h = a.h2h; h.pa++;
    if (res.kind === "BB") h.bb++; else if (res.label !== "Sacrifice fly") { h.ab++; if (res.kind === "K" || res.kind === "KL") h.k++; if (res.hit) h.h++; if (res.kind === "HR") h.hr++; }
    h.rbi += res.kind === "DP" ? 0 : res.runs || 0;
    a.last = { y: car.year, level: car.level, res: res.banner || res.label || res.kind };
    if (res.kind === "HR") { a.moments.unshift({ y: car.year, t: `Homer off ${a.name}${extra && extra.dist ? `, ${extra.dist} feet` : ""} (${K.LV[car.level].name})` }); trophy(car, "rivalHR"); rel(car, "ace", -8, "You took him deep"); }
    else if (res.kind === "K" || res.kind === "KL") { if (h.k === 1) a.moments.unshift({ y: car.year, t: `First strikeout against ${a.name} (${K.LV[car.level].name})` }); rel(car, "ace", -2); }
    if (a.moments.length > 8) a.moments.length = 8;
    if (h.h >= 10) trophy(car, "rival10");
  }

  /* ---------- the Dingers Network: made-up reporters, each with a voice ---------- */
  const REPORTERS = {
    sunny: { name: "Dale Sunshine", beat: "The Bright Side", note: "Believes in everybody. Especially you." },
    marv: { name: "Marv Kessler", beat: "Hard Count", note: "Has never once been impressed." },
    priya: { name: "Priya Datta", beat: "By the Numbers", note: "Thinks in decimals." },
    lou: { name: "Lou “Scoops” Fennimore", beat: "Notes and Nonsense", note: "Covers the hot dog count with the same energy as the box score." },
  };
  // one game, one story. Every line is built from what actually happened
  const XBH = (L) => L.d + L.t + L.hr;
  const COVER = [
    { id: "wo", by: "sunny", kind: "big", when: (c, g) => g.walkoff, t: (c, g) => `WALK-OFF! ${nm(c)} Sends ${g.crowd ? `${g.crowd.toLocaleString("en-US")} Fans` : "Everyone"} Home Happy` },
    { id: "wo2", by: "lou", kind: "big", when: (c, g) => g.walkoff, t: (c, g) => `${nm(c)} Ends It. The Grounds Crew Had Somewhere To Be Anyway.` },
    { id: "hr2", by: "priya", kind: "big", when: (c, g) => g.line.hr >= 2, t: (c, g) => `Two Swings, Two Souvenirs: ${nm(c)} Goes Deep Twice ${g.won ? "in a Win Over" : "Despite a Loss to"} ${g.opp}` },
    { id: "hr3in2", by: "sunny", kind: "big", when: (c, g) => last2(c).hr >= 3 && c.level !== "MLB", t: (c) => `${num(last2(c).hr)} Homers in Two Games. How Much Longer Can ${K.LV[c.level].name} Hold This Bat?` },
    { id: "nosingles", by: "lou", kind: "fun", when: (c, g) => g.line.h >= 2 && g.line.h === XBH(g.line), t: (c, g) => `${c.level === "MLB" ? nm(c) : "Local Prospect"} Apparently Allergic to Singles: ${g.line.h} Hits, All for Extra Bases` },
    { id: "elec", by: "marv", kind: "", when: (c, g) => (g.line.hr || g.line.h >= 3) && (c.p.personality === "quiet" || c.p.personality === "clown") && c.level !== "MLB", t: (c) => `Scout Describes ${nm(c)}'s Bat as Electric, Interview Skills as ${c.p.personality === "quiet" ? "Concerning" : "Deeply Concerning"}` },
    { id: "hr", by: "sunny", kind: "big", when: (c, g) => g.line.hr === 1, t: (c, g) => `${nm(c)} Homers${g.hrDist ? ` (${g.hrDist} Feet)` : ""} as ${tn(c)} ${g.won ? "Top" : "Fall to"} ${g.opp}, ${Math.max(g.us, g.them)}-${Math.min(g.us, g.them)}` },
    { id: "h3", by: "priya", kind: "", when: (c, g) => g.line.h >= 3, t: (c, g) => `${nm(c)}: ${g.line.h} for ${g.line.ab}. Season Average Now ${K.f3(K.slash(c.season.stats).avg)}` },
    { id: "h3b", by: "sunny", kind: "", when: (c, g) => g.line.h >= 3, t: (c, g) => `${num(g.line.h)} Hits for ${nm(c)}, and ${tn(c)} ${g.won ? "Win" : "Still Fall"}, ${Math.max(g.us, g.them)}-${Math.min(g.us, g.them)}` },
    { id: "h3c", by: "lou", kind: "fun", when: (c, g) => g.line.h >= 3, t: (c, g) => `${nm(c)} Collects ${g.line.h} Hits; Opposing Pitchers Request a Meeting` },
    { id: "rbi", by: "sunny", kind: "", when: (c, g) => g.line.rbi >= 3, t: (c, g) => `${nm(c)} Drives In ${g.line.rbi} ${g.won ? "in a Win" : "in a Losing Effort"} Against ${g.opp}` },
    { id: "gw", by: "priya", kind: "", when: (c, g) => g.gwrbi && g.line.h > 0, t: (c, g) => `The Difference: ${nm(c)}'s Bat Decides a ${Math.max(g.us, g.them)}-${Math.min(g.us, g.them)} Game` },
    // the winning run without a hit: a walk with the bases loaded, a sac fly, a ground ball
    { id: "gwNoHit", by: "lou", kind: "fun", when: (c, g) => g.gwrbi && g.line.h === 0, t: (c, g) => `No Hits, Still the Hero: ${nm(c)} Drives In a Run Without a Hit` },
    { id: "ofer2", by: "lou", kind: "fun", when: (c, g) => g.line.h === 0 && g.line.k >= 2, t: (c, g) => `${nm(c)} Takes ${g.line.k} Trips Back to the Dugout; Bat Reportedly "Fine, Just Tired"` },
    { id: "ofer3", by: "sunny", kind: "", when: (c, g) => g.line.h === 0 && g.line.k >= 2, t: (c, g) => `Tomorrow's Another Game, Says ${nm(c)} After an 0-for-${g.line.ab} Night` },
    { id: "ofer", by: "marv", kind: "", when: (c, g) => g.line.h === 0 && g.line.k >= 2, t: (c, g) => `0-for-${g.line.ab}, ${g.line.k} Strikeouts. ${nm(c)}'s Swing Has Questions, and I Have More` },
    { id: "kfun", by: "lou", kind: "fun", when: (c, g) => g.line.hr >= 1 && c.season.games.length >= 2 && c.season.games.slice(-2)[0].k >= 3, t: () => `Three Strikeouts One Night, a Bomb the Next. Baseball Makes Absolutely No Sense.` },
    { id: "walks", by: "priya", kind: "", when: (c, g) => g.line.bb >= 2, t: (c, g) => `${nm(c)} Draws ${g.line.bb} Walks. Pitchers Are Starting to Notice.` },
    { id: "quiet2", by: "priya", kind: "", when: (c, g) => g.line.h === 0 && g.line.k < 2, t: (c, g) => `${tn(c).replace(/^the /, "The ")} ${g.won ? "Win" : "Lose"} ${Math.max(g.us, g.them)}-${Math.min(g.us, g.them)}; ${nm(c)} Held Hitless` },
    { id: "quiet", by: "marv", kind: "", when: (c, g) => g.line.h === 0 && g.line.k < 2, t: (c, g) => `Quiet Night for ${nm(c)} as ${tn(c)} ${g.won ? "Win Anyway" : "Drop One to " + g.opp}` },
    { id: "single", by: "sunny", kind: "", when: (c, g) => g.line.h >= 1, t: (c, g) => `${nm(c)} Chips In ${g.line.h === 1 ? "a Hit" : `${g.line.h} Hits`} as ${tn(c)} ${g.won ? "Beat" : "Fall to"} ${g.opp}` },
  ];
  const nm = (c) => c.p.name;
  const tn = (c) => { const t = c.crewInfo || {}; return `the ${t.name || "club"}`; };
  const num = (n) => ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"][n] || String(n);
  const last2 = (c) => { const g = c.season.games.slice(-2); return { hr: g.reduce((a, x) => a + x.hr, 0), h: g.reduce((a, x) => a + x.h, 0) }; };
  function cover(car, g) {
    const seen = car.hlSeen || (car.hlSeen = []);
    const history = car.coverHistory ||= {};
    const ok = COVER.filter(x => {
      const prev = history[x.id];
      return (!prev || ((prev.uses || 0) < 3 && car.n - prev.n >= 25 && (prev.year !== car.year || prev.count < 2))) && x.when(car,g);
    });
    // a fresh headline if there is one; otherwise the one used longest ago, never the same one twice running
    const c = ok.find((x) => !seen.includes(x.id)) || ok.slice().sort((a, b) => seen.indexOf(b.id) - seen.indexOf(a.id))[0];
    if (!c) {
      // nothing special to say: a plain notebook line still covers tonight, so the front page never leads with an older game
      const l = g.line, name = nm(car), won = g.won ? "Win" : "Loss";
      const plain = [`${g.opp} Notebook: ${name} Goes ${l.h} for ${l.ab} in a ${Math.max(g.us, g.them)}-${Math.min(g.us, g.them)} ${won}`,
        `${name} ${l.h ? `Collects ${l.h === 1 ? "a Hit" : l.h + " Hits"}` : `Held to ${l.h} for ${l.ab}`} as ${tn(car)} ${g.won ? "Beat" : "Fall to"} ${g.opp}`,
        `Box Score Notes: ${name}, ${l.h} for ${l.ab}${l.rbi ? `, ${l.rbi} RBI` : ""}${l.bb ? `, ${l.bb} BB` : ""} Against ${g.opp}`].map((t) => K.tidy(t));
      // kept for the front page only, not the news list, so a quiet game doesn't add another line to scroll past
      car.coverNote = { t: plain[car.n % plain.length], n: car.n, y: car.year, kind: "", by: "priya" }; return null;
    }
    seen.unshift(c.id); if (seen.length > 10) seen.length = 10;
    const prev = history[c.id], uses = (prev?.uses || 0) + 1;
    history[c.id] = { n: car.n, year: car.year, count: prev?.year === car.year ? prev.count + 1 : 1, uses };
    const variants = [c.t(car, g)];
    if (c.id === "gw") variants.push(`${nm(car)} Delivers a Key RBI Against ${g.opp}`, `${tn(car)} Lean on ${nm(car)} for a ${g.us}–${g.them} Win`.replace(/^the /,"The "));
    if (c.id === "h3") variants.push(`${g.line.h} Hits for ${nm(car)} Against ${g.opp}`, `${nm(car)} Finds the Gaps Again and Again in a ${g.line.h}-Hit Game`);
    const l = g.line, name = nm(car);
    const extras = {
      hr:[`${name} Clears the Fence Against ${g.opp}`,`One Swing, a Long Look Up for ${g.opp}`],
      hr2:[`${name} Launches ${l.hr} Homers`,`Bullpen Requests a Hard Hat After ${l.hr} Shots`],
      walks:[`No Chase Today. ${name} Takes ${l.bb} Free Passes`,`${g.opp} Walks ${name} ${l.bb} Times`],
      nosingles:[`Every Hit Goes for Extra Bases for ${name}`,`${name} Takes the Scenic Route Past First`],
      single:[`${name} Finds a Way Aboard Against ${g.opp}`,`In the Hit Column Again for ${name}`],
      rbi:[`${name} Brings Home ${l.rbi}`,`Busy Day at the Plate. ${l.rbi} RBI for ${name}`],
      quiet:[`${name} Held Hitless by ${g.opp}`,`A Blank in the Hits Column for ${name}`],
      ofer:[`Tough Matchup Leaves ${name} Searching`,`${g.opp} Fans ${name} ${l.k} Times`]
    };
    if (variants.length===1) variants.push(...(extras[c.id] || [
      `${g.opp} Notebook · ${name} Finishes ${l.h} for ${l.ab}`,
      `${g.won?"Victory":"Defeat"} for ${tn(car)} · ${name} ${l.rbi ? `Records ${l.rbi} RBI` : `Goes ${l.h} for ${l.ab}`}`]));
    for (let i = 0; i < variants.length; i++) variants[i] = K.tidy(variants[i]);
    const printed = car.coverPrints ||= {};
    const t = variants.slice(uses-1).concat(variants.slice(0,uses-1)).find(title=>(printed[title]||0)<3);
    if (!t) { if (prev) history[c.id]=prev; else delete history[c.id]; return null; }
    printed[t] = (printed[t]||0)+1;
    history[c.id].printed = t;
    K.news(car,t,c.kind,c.by);
    return t;
  }
  // the network's other beats: promotion talk, the prospect list, the award race, the rival
  function beats(car, g) {
    const r = rng(`${car.seed}|beat|${car.n}`), lv = car.level, pr = car.ready;
    if (pr && pr.pct >= 85 && pr.pct < 100 && !(car.cool.spec > car.n) && lv !== "MLB" && lv !== "COL") { car.cool.spec = car.n + 6; K.news(car, `${pick(r, ["Promotion Watch", "Bus Ticket Alert", "Pack Your Bags?"])}: ${nm(car)} is ${pr.pct}% of the way to ${K.LV[K.nextLevel(lv)].name}, by our math.`, "", "priya"); }
    if (g.ace && g.aceLine) { const a = people(car).ace, h = a.h2h; if (!a.meet && h.pa > (g.pas || []).filter((p) => p.ace).length) a.meet = 1; /* the college games count as meetings */ a.meet = (a.meet || 0) + 1; K.news(car, `${nm(car)} vs. ${a.name}, ${a.meet === 1 ? "the first meeting" : "round " + a.meet}: ${g.aceLine}. Career: ${h.h} for ${h.ab}${h.hr ? `, ${h.hr} HR` : ""}, ${h.k} K.`, "rival", h.h > h.k ? "sunny" : "marv"); }
    if (lv === "MLB" && (car.season.longYear ? car.league.day >= 78 && car.league.day <= 84 : car.season.played === 12) && !car.season.raceNews) { car.season.raceNews = 1; const L = car.season.lead; if (L) K.news(car, `Award Race, Halfway: ${nm(car)} is ${L.hrRank === 1 ? "leading" : `No. ${L.hrRank} in`} the league in homers and ${L.avgRank ? `No. ${L.avgRank}` : "not yet qualified"} in average.`, "", "priya"); }
  }
  // a newspaper-style edition: the last few games in one front page
  function edition(car) {
    const recent = car.news.filter((n) => n.n >= car.n - 3), fresh = recent.filter((n) => n.n >= car.n - 1), head = (n) => n.kind === "big" || (!!n.by && n.kind !== "story"), plain = (n) => n.kind !== "story", note = car.coverNote && car.coverNote.n >= car.n - 1 ? car.coverNote : null, lead = fresh.find((n) => n.kind === "big") || fresh.find(head) || note || recent.find((n) => n.kind === "big") || recent.find(head) || recent.find(plain) || car.news.find(plain) || recent[0] || car.news[0]; // a headline stands alone: big news or a reporter's story, never a story card's result line // last game's news leads; an older headline gives way
    return { no: car.n + 1, y: car.year, lead, items: recent.filter((n) => n !== lead).slice(0, 7), by: lead && lead.by ? REPORTERS[lead.by] : null };
  }

  /* ---------- the feed: made-up fans, teammates and rivals reacting to what you did ---------- */
  const HANDLES = { fan: ["@BleacherBev", "@SeatsInSection9", "@HotDogHal", "@Diamond_Dot", "@TheRealGrandpaJoe", "@foulpole_frank"], troll: ["@ActuallyItWasAStrike", "@BenchHimNow", "@ExpertLevelFan99"], biz: ["@TonyTwoSlice", "@DustyRaysMotors", "@FreshFairMarkets"], analyst: ["@SpinRateSusan", "@WarpTrackWill"] };
  // Match the writing even if the author, score, punctuation or likes change.
  function wording(t) {
    return t.toLowerCase().replace(/\d+/g,"#").replace(/[^\p{L}#]+/gu," ").trim();
  }
  function cleanFeed(car) {
    const seen = new Set();
    car.feed = (Array.isArray(car.feed) ? car.feed : []).filter(p=>{
      if (typeof p?.t !== "string") return false;
      // The previous feed appended a new score and opponent to the same report.
      const key = wording(p.t.split(" across the last ")[0].replace(/^[WL] .*? • (.*?)\. .+$/, "$1"));
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0,64);
  }
  // what a post is about, for the subjects people repeat. One night gets one post on each, from one account each
  const SUBJECT = [["homer",/\b(homers?|home run|fence|souvenir|heirloom|tape measure|went deep)\b|\d+[ -]f(t|oot|eet)\b|disappear/i],["hitless",/strikeouts?\b|hitless|no hits|blank hit/i],["box",/^(Scorebook|Final against)/]];
  const about = (p) => p.about || (SUBJECT.find(([,x])=>x.test(p.t)) || [])[0];
  function post(car, o, fallback=false) {
    const F = car.feed || (car.feed = []);
    if (K) o = Object.assign({}, o, { t: K.tidy(o.t) });
    if (!fallback && !o.act && o.kind !== "biz") {
      const tonight = F.slice(0,12).filter(p=>p.n===car.n && p.y===car.year), what = about(o);
      if (tonight.some(p=>p.who===o.who || (what && (o.about ? p.about : about(p))===what))) return false;
    }
    const key = wording(o.t);
    if (!key || F.some(p=>wording(p.t)===key || (o.template && o.template===p.template))) return false;
    // Keep a bounded history beyond the visible feed. Don't discard decisions.
    const history = Array.isArray(car.pressHistory) ? car.pressHistory : (car.pressHistory=[]);
    // (22 bits each, so remembering a whole career's worth takes no more room than the last 640 used to; older saves' longer ones still match)
    const roll = rng("copy|"+key)(), fingerprint = Math.floor(roll*4194304), old = Math.floor(roll*4294967296);
    if (!fallback && (history.includes(fingerprint) || history.includes(old))) return false;
    history.push(fingerprint);
    if(history.length>960) history.splice(0,history.length-960);
    const p = Object.assign({ id: "post-" +(car.postSerial = (car.postSerial || 0) + 1), n: car.n, y: car.year, likes: 0 }, o);
    p.likes = Math.max(0, Math.round(Number(p.likes) || 0));
    F.unshift(p);
    if (F.length > 64) F.length = 64;
    return true;
  }
  // Local voices follow the player. Rotate independently of gameplay and story rolls.
  const PRESS = {
    COL:["@CampusBleachers","Somebody brought a radar gun to the student section.","Counting clipboards behind home plate. We’re up to nine.","Our entire dorm is watching the draft board."],
    R:["@BackFieldDad","Paid zero for the seat. Brought the seat.","There’s a scout taking notes on a napkin under my umbrella.","You can hear the coach call out the count from the parking lot."],
    A:["@TankTownRadio","The water tower made the broadcast again.","A kid in row two has kept score in four different crayons.","The bat dog just got a louder hand than the mayor."],
    "A+":["@KilnCrew","Bus leaves in ten. Still signing ticket stubs.","Third scout this week asking about the swing.","Found a foul ball in my bike basket after the game."],
    AA:["@LoftSeats","We watched from the fire escape. Best seats in town.","Someone hung a bedsheet out the loft window that says SEND UP THE KID.","The scouts left early. The radar guns stayed."],
    AAA:["@LastStopRadio","An empty locker here means somebody got the call.","Front office on the phone again. Everybody’s pretending not to look.","The hotel roof has its own cheering section."],
  };
  const STANDS = [
    "The kid behind me is calling pitches with a half-eaten pretzel. Currently outguessing me.",
    "My dad still takes his glove off to clap. Then puts it right back on. We are behind the net.",
    "Overheard in the aisle. “You can have the aisle seat or you can have my fries.” A trade was made.",
    "Somebody just asked the ump for an autograph. I have so many questions.",
    "Found a scorecard from ten years ago in my glove. Same seat. Same mustard stain.",
    "The grounds crew put down a straighter line than I can draw with a ruler.",
    "Our entire row tilted left trying to keep a foul ball fair.",
    "The little league team in front of us has assigned everyone a walk-up song. Mine is a doorbell.",
    "Whoever brought the tiny broom to clean home plate from the stands, I appreciate the commitment.",
    "The moon lined up with the foul pole for about eight seconds. I got a picture of my thumb.",
    "There’s a whole family here in homemade jerseys. Even the baby has eye black.",
    "A foul ball landed in an empty seat and three people politely offered it to each other.",
    "My radio is a pitch behind. I keep getting a second chance to be wrong.",
    "The person next to me scored a dropped hot dog E-9. Harsh but fair.",
    "A kid traded a signed ticket for a bag of candy. Front office is reviewing the deal.",
    "Hat fell into the next row. Came back full of peanuts.",
    "My grandpa brings binoculars to read the catcher’s fingernails. Says it’s research.",
    "The loudest person in our section is on the phone explaining how quiet it is here.",
    "Saw a couple on their first date teaching each other how to keep score. Rooting for them.",
    "Two strangers just spent half an inning comparing the pockets on their gloves.",
    "Someone has been holding a homemade K backwards since warmups. Imaginary lefty on the mound.",
    "A moth made three laps around the lights and somehow got a standing ovation.",
    "The chalk on my kid’s shoes is apparently a souvenir now. Under strict orders to leave it alone.",
    "Brought a Sharpie for autographs. Lent it to a stranger. Have acquired a pencil.",
    "I heard a bat crack and instinctively caught my own sunglasses.",
    "The ball rolled under our row. Six people lifted their feet like a very small wave.",
    "The guy behind me knows the exact distance to every fence and has no idea where he parked.",
    "Just saw somebody catch a foul ball in a popcorn bucket. Zero kernels left.",
    "A toddler yelled PLAY BALL during a mound visit. Speed up the game, commissioner.",
    "Every time the catcher flips the mask up, my kid does the same thing with a sun hat.",
    "The crew raking the infield has better footwork than I did at my wedding.",
    "We’ve been debating hit or error since the third. The scorekeeper has stopped making eye contact.",
    "I’m here with the friend who taught me baseball. Still getting quizzed between pitches.",
    "There’s a glove balanced on a railing waiting for a foul ball. Owner is off buying dinner.",
    "Someone wrote a whole lineup on a paper napkin. That’s going in the scrapbook.",
    "I can tell who’s batting by the way the parents lean forward.",
    "A dog outside the fence is convinced every warmup throw is meant for it.",
    "That first pop of a fastball in the mitt is my favorite sound of summer.",
    "My sister can identify every pitch except the one I caught on video for her.",
    "Three generations in matching caps just hustled down the aisle for one loose baseball.",
    "My seat neighbor brought a different colored pen for every inning. I respect the preparation.",
    "Two kids are playing rock paper scissors for the right to carry the glove home.",
    "Handed my phone to a stranger for a picture. Got a surprisingly good scouting video instead.",
    "One of the coaches just caught a warmup toss without breaking a conversation. I’d be wearing it.",
    "The kid at the rail has been practicing a two-handed catch for an hour. Somebody toss one over.",
    "I told my family we’d leave after this inning. That was several innings ago.",
    "You can spot a former catcher anywhere. Knees bend every time a pitch hits the dirt.",
    "Started keeping score on the back of a receipt. Just ran out of receipt.",
    "A fan brought a tiny folding chair for a lucky stuffed bear. The bear has a better view than me.",
    "Somebody caught a ball and immediately called their mom. Correct order of operations.",
    "An entire row just offered a different opinion on the strike zone. Nobody asked.",
    "The first base coach has been tying the same shoelace all game. Starting to suspect a sign.",
    "Watched a dad teach a kid how to break in a mitt. Now I miss my first one.",
    "Bought a fresh baseball for signatures. My little brother signed it first.",
    "The on-deck circle is basically a free hitting lesson if you sit close enough.",
    "I’ve heard four different explanations of a balk today. Less certain than when I arrived.",
    "A groundskeeper handed a kid a little bag of infield dirt. Biggest smile in the park.",
    "Our row decided to count every warmup throw. We lost focus immediately.",
    "Spent the ride home trying to whistle like the fan by the dugout. Family has voted to ban it.",
    "A kid drew the entire diamond in a notebook and put a snack stand at second base.",
    "Best view today was watching the shortstop shade two steps over before every pitch.",
    "The last fans out are always the ones comparing scorebooks. We’re still here.",
    "My friend says the ball looks slower in person. We are signing up for a batting cage tomorrow.",
    "That pink strip of sky above the fence lasted exactly one pitching change.",
    "Three seats down, a kid is teaching a grandparent the new handshake. They’ve almost got it.",
    "Found an old ticket stub in my jacket. Guess I know what I wore to opening day."
  ];
  function pressBox(car,g) {
    const l = g.line, name = nm(car), local = PRESS[car.level];
    const r = rng(car.seed+"|stands|"+car.n);
    const used = new Set(car.feed.map(p=>wording(p.t)));
    function send(lines, who, kind="fan", likes=30+car.fans*3) {
      const fresh = lines.filter(t=>!used.has(wording(t)));
      if (!fresh.length) return false;
      const t = pick(r,fresh);
      used.add(wording(t));
      const template = kind==="analyst" && notes.indexOf(t)<2 ? "box"+notes.indexOf(t) : null;
      // posts don't all land the same: some take off, most don't (its own dice, so the post itself is unchanged)
      const lr = S.rng(`${car.seed}|likes|${car.n}|${wording(t)}`)(), spread = Math.round(likes * (0.35 + 1.6 * lr * lr));
      return post(car,{who,kind,t,likes:spread,template});
    }
    const fans = ["@RowThree","@BehindTheNet","@TwoOutRally","@FoulBallDept","@UpperDeckView","@ScorecardSam","@SectionSisters","@GloveKid","@LastSeatLarry"];
    const voices = [];
    if (g.walkoff) voices.push("My phone recorded the winning swing and then nine seconds of concrete.","Just hugged a stranger so hard I know the shape of their car keys.","Nobody wants to leave. They’ve played the ending twice already.");
    if (g.town) voices.push("The hometown bus has a hand-painted banner in every window.","That cheering section knows every verse of the school song.");
    if (g.extra) voices.push("I’ve run out of columns on the scorecard.","Free baseball cost me the last train home.");
    if (g.post) voices.push("October baseball should come with a heart monitor.","We’ve been standing so long I forgot what row we’re in.","Somebody bring my lucky hat back before the next playoff pitch.");
    if (l.hr) voices.push(name+" just turned a baseball into somebody’s family heirloom.","The outfielder turned around once. That was the whole pursuit.","I felt that homer through the radio.","My kid has already recreated that swing in the driveway.","I zoomed in on the swing. Should’ve zoomed out.","That ball cleared the fence before I finished yelling GO.","Lost the ball in the lights. Found it in the replay.");
    if (l.t) voices.push("The third base coach nearly took flight waving that runner around.","I’m out of breath from watching that triple.");
    if (l.d) voices.push("That turn around first deserves its own replay.","A double is basically a footrace with a relay throw. I love this sport.","I yelled TWO at the exact moment my dog started barking.");
    if (l.bb) voices.push("The loudest TAKE in our row came from a six-year-old.","I swung at ball four from my couch.","That walk looked a lot easier on the radio.");
    if (l.h>=2) voices.push("I’ve written "+name+" in my scorebook so often I’m switching to initials.","Every time I put the snacks down, another hit.","Someone tell the infield to try a different spot.");
    if (!l.h) voices.push("I’m still wearing the jersey tomorrow.","A blank hit column and a group chat full of volunteer hitting coaches.","Please stop sending slow-motion swings to the family chat.","You can have my lucky bat if you promise to give it back by Tuesday.");
    if (g.won) voices.push("The winning score is now my lock screen.","My neighbor knows we won. Our walls are thin.","We’re taking the long way home with the windows down.","A win and I found my keys under the seat. Great night.");
    else voices.push("Tough loss. See you at the next one.","I’m taking the scenic route home to avoid the call-in show.","Some days the best part of baseball is getting another game.","Turned the radio off. Turned it back on for the interviews.");
    if (Math.abs(g.us-g.them)===1) voices.push("One run between us. My fingernails are gone.","I’m going to replay every baserunning decision until breakfast.");


    const notes = [name+" went "+l.h+" for "+l.ab+" against "+g.opp+".",
      "Final against "+g.opp+" • "+g.us+"–"+g.them+". "+name+(l.rbi ? " finished with "+l.rbi+" RBI." : " went "+l.h+" for "+l.ab+"."),
      "Scorebook for "+name+" • "+l.h+" H, "+l.bb+" BB, "+l.k+" K."];
    if (l.hr && g.hrDist) notes.push("Tape measure check. "+g.hrDist+" feet for "+name+".");
    if (l.h && !l.k) notes.push("A hit on the board and zero strikeouts for "+name+".");
    if (l.rbi && g.gwrbi) notes.push("The margin was "+(g.us-g.them)+". "+name+" drove in "+l.rbi+".");
    if (l.bb>=2) notes.push("Patience paid off for "+name+". "+l.bb+" trips to first on balls alone.");
    if (l.h>=2) notes.push(name+" collected "+l.h+" hits. "+(l.d+l.t+l.hr||"None")+" went for extra bases.");
    if (g.aceH) notes.push(name+" got to the rival ace for "+g.aceH+" hits today.");
    if (g.post) notes.push(g.label+" • "+name+(l.h ? " finished with "+l.h+" hits in "+l.ab+" at-bats." : " went hitless in "+l.ab+" at-bats."));
    const recent = car.season.games.slice(-5).filter(x=>x.lv===car.level && !!x.post===g.post);
    if (recent.length===5) {
      const total = k=>recent.reduce((s,x)=>s+x[k],0);
      notes.push(name+" has "+total("h")+" hits in "+total("ab")+" at-bats over five featured games.",
        "Five featured games for "+name+" • "+total("bb")+" walks against "+total("k")+" strikeouts.",
        !(total("d")+total("t")+total("hr")) ? "No extra-base hits in the last five featured games for "+name+"." : "Extra bases in the last five featured games for "+name+" • "+[["d","doubles"],["t","triples"],["hr","homers"]].filter(([k])=>total(k)).map(([k,w])=>total(k)+" "+w).join(", ")+".");
    }
    // what happened comes first; then the long list from the stands, with a small scene mixed in every third game so the list lasts
    if (!send(voices,pick(r,fans)) && !(car.n % 3 !== 1 && send(STANDS.concat(FANS.STANDS),pick(r,fans)))) send(FANS.scenes(r,8),pick(r,fans));
    if (!local || !send(local.slice(1),local[0])) {
      const freshNotes = notes.filter((_,i)=>i>=2 || !car.feed.some(p=>p.template==="box"+i));
      send(freshNotes,g.post?"@OctoberDesk":pick(r,HANDLES.analyst),"analyst",125+car.fans*6);
    }
    car.campaigns = (car.campaigns || []).filter(c=>{
      if (!car.spons.some(s=>s.id===c.id)) return false;
      if(c.goal && car.career.h>=c.goal && car.n<=c.due){
        memory(car,"campaign"+c.id+c.due,{kind:"story",title:c.brand+" launch",head:"Campaign complete",text:"Reached "+c.goal+" career hits by featured game "+c.due+"."});
      } else if(c.due>car.n) return true;
      else if(c.goal){ K.news(car,c.brand+" campaign closed short of its target.","story");return false; }
      post(car,{who:"@"+c.brand.replace(/[^a-z0-9]/gi,""),kind:"biz",t:CAMPAIGNS[c.id][2],likes:100+car.fans*9});
      return false;
    });
  }
  function react(car, g) {
    const r = rng(`${car.seed}|feed|${car.n}`), L = g.line, P = people(car);
    const h = (k) => pick(r, HANDLES[k]);
    pressBox(car,g);
    if (!VO.recall(car,g,post)) FANS.regular(car,g,post); // a look back at the last few games, or the accounts that have been here the whole time, and what tonight reminds them of
    // Give interactive posts fresh alternatives without rerolling their rewards.
    function reaction(o, alternatives) {
      if (post(car,o)) return;
      for (const t of alternatives) if (post(car,{...o,t})) return;
      // everything has been said: tonight's own score is always new, so the chance to answer is never lost
      if (o.act) post(car,{...o,t:`${g.opp}, ${car.year}. ${g.us}–${g.them}, ${L.h} for ${L.ab}. ${L.h>1 ? "Filed under good nights." : "Next page, please."}`});
    }
    // start somewhere different in the list each night, so two careers don't read in the same order
    const fresh = (list) => { const k = Math.floor(rng(`${car.seed}|fresh|${car.n}`)() * list.length); return list.slice(k).concat(list.slice(0, k)); };
    if (g.walkoff) post(car, { who: h("fan"), kind: "fan", t: `I have lost my voice. I have lost my hat. I regret nothing. ${nm(car)}!!!`, likes: 400 + Math.floor(r() * 900) });
    else if (L.hr && g.hrDist >= 420) post(car, { who: h("fan"), kind: "fan", t: `Someone check the parking lot. That baseball had somewhere to be. (${g.hrDist} ft)`, likes: 200 + Math.floor(r() * 600) });
    else if (L.hr) post(car, { who: h("fan"), kind: "fan", t: pick(r, [`${nm(car)} just made a baseball disappear and I need to know where it went.`, `Put that one on a postcard. ${nm(car)} with the souvenir.`]), likes: 90 + Math.floor(r() * 300) });
    else if (L.h === 0 && L.k >= 2) reaction({ who: h("troll"), kind: "troll", t: pick(r, [`${L.k} strikeouts. My nephew makes more contact and he's six.`, `Send ${nm(car)} down. Send ${nm(car)} somewhere. Anywhere.`]), likes: 30 + Math.floor(r() * 80), act: [["ignore", "Ignore it", "Let it go"], ["reply", "Respond", "Say something back"], ["like", "Like it", "Self-aware king move"]] }, fresh(FANS.rough(car, g)));
    else if (L.h >= 2) reaction({ who: h("fan"), kind: "fan", t: pick(r, [`I saw ${nm(car)} play when tickets were $4. I'd like that noted.`, (car.season.stats.ab >= 40 && car.season.stats.h / car.season.stats.ab >= 0.28 ? `${nm(car)} hitting everything in sight. Remember when everyone said this pick was a reach?` : `Two hits tonight from ${nm(car)}. That's the swing I paid to see.`)]), likes: 60 + Math.floor(r() * 200), act: r() < 0.35 ? [["thank", "Thank the fans", "Post a thank-you"], ["like", "Like it", "Quick heart"]] : null }, fresh(FANS.good(car, g)));
    if (g.ace && L.hr) reaction({ who: `@${P.ace.name.replace(/\s+/g, "")}`, kind: "rival", t: "Wind was blowing out. Everybody saw it.", likes: 120, act: [["embrace", "Embrace the rivalry", "Fire back"], ["ignore", "Leave it", "Let the bat talk"]] }, ["Fine. I watched the replay. Once.", "Already circled our next matchup.", "I’m muting every single one of you until tomorrow."]);
    if (P.roomie && r() < 0.18 && car.level !== "COL") reaction({ who: `@${P.roomie.name.split(" ")[0]}TheRoomie`, kind: "mate", t: pick(r, [`My roommate ${nm(car)} just ate cereal out of a mixing bowl. Professional athlete.`, `${nm(car)} talks in their sleep. Last night it was about sliders.`]), likes: 40 + Math.floor(r() * 90) }, ["We found the missing batting glove. In the freezer. No further questions.", "Lost the remote. We’re watching film on a phone balanced on two cleats.", "The scouting report is color coded. The laundry is all pink.", "Our room has two beds and six bats. Guess who gets the floor.", ...FANS.roomie(car)]);
    if (r() < 0.08 && car.level !== "COL") post(car, { who: h("biz"), kind: "biz", t: `Anyone who hits a homer tonight eats free. ${nm(car)}, we're looking at you.`, likes: 25 });
    // A local scorekeeper writes from the actual box when the regular voices run dry, and now and then on an ordinary night.
    if (car.feed[0]?.n!==car.n || (car.feed[1]?.n!==car.n && car.n%3===0)) {
      const facts = [
        g.walkoff && "I was halfway down the aisle when the winning run crossed. I’m never leaving early again.",
        L.hr && g.hrDist && `My tape measure stops at 25 feet. I’m going to need help with that ${g.hrDist}-footer.`,
        L.hr && `I circled the homer in red. The rest of my scorebook is pencil.`,
        L.h>=2 && `I ran out of space for the hits next to ${nm(car)}. I’m writing in the margins now.`,
        L.h===0 && "No hits in that line. Still wore the jersey all the way home.",
        L.k>=2 && "I could hear the catcher’s mitt from the last row. Tough night to hit.",
        g.won ? "The whole train home knew the score before we got on." : "Stayed for the last out. That’s the deal.",
        g.home ? "The usher knows my order now." : "Watching on the road feed feels like sitting at the wrong family reunion."
      ].filter(Boolean);
      const data = [`${nm(car)} against ${g.opp} · ${L.h} H, ${L.hr} HR.`,
        `${g.us}–${g.them} against ${g.opp}. I kept the ticket.`,
        `Game ${g.n??car.n} in the book. ${nm(car)} went ${L.h} for ${L.ab}.`,
        `${g.opp} series, ${car.year}. I’ll remember that ${g.us}–${g.them} final.`];
      const start=Math.floor(rng(car.seed+"|ink|"+car.n)()*facts.length);
      for(let j=0;j<facts.length*data.length;j++){
        const t=facts[(start+j)%facts.length]+" "+data[(car.n+Math.floor(j/facts.length))%data.length];
        if(post(car,{who:"@PencilAndPaper",kind:"fan",t,likes:Math.round(12+car.fans)})) break;
      }
    }
    // Analyst notes use scoring context and the season line, never invented plays.
    if((car.feed[0]?.n!==car.n || (car.feed[1]?.n!==car.n && car.n%3===1)) && car.season?.stats){
      const stats=car.season.stats;
      const notes=[
        L.t && `A triple against ${g.opp}. That’s three bases on one swing.`,
        L.d && `${L.d} double${L.d===1?"":"s"} against ${g.opp}. Gap power travels.`,
        L.bb && `${nm(car)} took ${L.bb} walk${L.bb===1?"":"s"} against ${g.opp}. Keep an eye on the on-base column.`,
        L.rbi && g.us && `${nm(car)} drove in ${L.rbi} of the team’s ${g.us} against ${g.opp}.`,
        L.hr && stats.hr && `${stats.hr} homers this season for ${nm(car)} after today’s game against ${g.opp}.`,
        L.h>=2 && `${g.opp} allowed ${L.h} hits to ${nm(car)} alone.`,
        L.k===0 && L.pa>=3 && `${L.pa} plate appearances without a strikeout against ${g.opp}.`,
        Math.abs(g.us-g.them)===1 && `One run separated these teams. ${nm(car)} reached on ${L.h} hits and ${L.bb} walks against ${g.opp}.`,
        L.sb && `${nm(car)} stole ${L.sb} against ${g.opp}. The running game deserves a line too.`,
        L.h && stats.h && `After facing ${g.opp}, ${nm(car)} has ${stats.h} hits in ${stats.ab} at-bats this season.`
      ].filter(Boolean);
      for(const t of notes) if(post(car,{who:"@DiamondLedger",kind:"analyst",t,likes:Math.round(23+car.fans)}))break;
    }
    if(car.feed[0]?.n!==car.n){
      // Even a long run of identical box scores gets a reaction. Recycle only
      // when all new candidates failed, keeping the visible feed unique.
      for(let i=0;i<STANDS.length;i++){
        const t=STANDS[(car.n+i)%STANDS.length];
        if(post(car,{who:"@BackRow",kind:"fan",t,likes:18},true)) break;
      }
    }
    if (car.feed[0]?.n===car.n && !(car.feed.slice(0,12).some(x=>x.act && !x.done))) {
      const msg = car.feed.find(x=>x.n===car.n && x.kind==="fan" && !x.act);
      if (msg) msg.act = [["like","Like","Send a heart"],["thank","Say thanks","Acknowledge the fans"]];
    }
    if (g.slumpTalk) post(car, { who: h("troll"), kind: "troll", t: `${nm(car)} is 0 for the last 10. Somebody check if the bat has a hole in it.`, likes: 70, act: [["ignore", "Ignore criticism", "Head down, work"], ["defend", "Defend a teammate instead", "Change the subject: a teammate's been great"]] });
  }
  function feedAct(car, id, k, H) {
    const p = (car.feed || []).find((x) => x.id === id); if (!p || p.done || !p.act?.some(option=>option[0]===k)) return false;
    p.done = k; p.likes += k === "like" ? 1 : 0;
    if(p.thread){
      if(k==="save") memory(car,"mail"+id,{kind:"story",title:"From the stands",head:p.who,text:p.t});
      p.answer={thank:"Thank you for coming.",like:"Liked your letter.",save:"Saved in the scrapbook.",ignore:"No reply."}[k];
      p.follow=k==="ignore"?"The thread goes quiet.":"@PorchSeats · "+FANS.FOLLOW[(p.n||0)%FANS.FOLLOW.length];
    }
    if (k === "thank") { H.fans(3); H.rep(1); }
    else if (k === "reply") { H.fans(car.p.personality === "showman" ? 4 : -1); H.trust(-0.5); rel(car, "skeptic", -3); }
    else if (k === "like") { H.fans(2); H.chem(0.3); }
    else if (k === "ignore") { H.trust(0.5); }
    else if (k === "defend") { H.chem(1); H.lead(1); }
    else if (k === "embrace") { H.fans(4); rel(car, "ace", -6, "A public feud"); H.trust(-0.3); }
    dailyTick(car, "talk", 1);
    return true;
  }

  /* ---------- daily Career goals: three a day, one reroll, never a penalty for a missed day ---------- */
  // separate from the daily challenge in every way: its own key, its own randomness, its own day
  const GOALS = [
    { id: "hits", n: () => 3, t: (n) => `Record ${n} hits`, stat: (x) => x.line.h }, // four at-bats a game: three hits is a goal, four would be luck
    { id: "xbh", n: () => 1, t: () => "Hit an extra-base hit", stat: (x) => XBH(x.line) },
    { id: "ob", n: () => 3, t: (n) => `Reach base ${n} times`, stat: (x) => x.line.h + x.line.bb },
    { id: "rbi", n: () => 2, t: (n) => `Drive in ${n} runs`, stat: (x) => x.line.rbi },
    { id: "noK", n: () => 1, t: () => "Finish a game without striking out", stat: (x) => (x.line.k === 0 && x.line.ab >= 2 ? 1 : 0) },
    { id: "win", n: () => 2, t: (n) => `Win ${n} games`, stat: (x) => (x.won ? 1 : 0) },
    { id: "walk", n: () => 1, t: () => "Draw a walk", stat: (x) => x.line.bb },
    { id: "talk", n: () => 1, t: () => "Answer a clubhouse moment or a post in the feed", stat: () => 0 },
    { id: "ace", n: () => 1, t: (n, c) => `Get a hit off ${people(c).ace.name}`, stat: (x) => x.aceH || 0, only: (c) => people(c).ace.level === c.level && (!people(c).ace.club || people(c).ace.club !== c.club) },
  ];
  function dayKey(d) { const x = d || new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; }
  function daily(car, key) {
    key = key || dayKey();
    if (car.daily && car.daily.day === key) {
      // a goal you can't reach anymore (you moved up, and he didn't) is swapped for a fresh one
      const D = car.daily;
      D.list.forEach((x, i) => { const def = GOALS.find((q) => q.id === x.id); if (!x.done && def && def.only && !def.only(car)) { const r = rng(`${car.seed}|stale|${key}|${i}|${car.n}`), pool = GOALS.filter((g) => (!g.only || g.only(car)) && !D.list.some((y) => y.id === g.id)); if (pool.length) D.list[i] = goalOf(car, pick(r, pool), r); } });
      return D;
    }
    const r = rng(`${car.seed}|daily|${key}`), pool = GOALS.filter((g) => !g.only || g.only(car)), list = [];
    for(const id of [null,"win","talk"]) list.push(goalOf(car,id?pool.find(x=>x.id===id):pick(r,pool.filter(x=>!["talk","win"].includes(x.id))),r));
    car.daily = { day: key, list, reroll: false, swept: false };
    return car.daily;
  }
  function goalOf(car, g, r) {
    const lv = car.level, n = g.n(lv), kind = pick(r, ["cash", "fans", "dev", "cash"]);
    const cash = { COL: 50, R: 300, A: 400, "A+": 500, AA: 700, AAA: 900, MLB: 6000 }[lv] || 400;
    const rw = kind === "cash" ? { kind, v: cash, t: `${K.money(cash).replace(",000", "K").replace(" million", "M")}` } : kind === "fans" ? { kind, v: 3, t: "+3 fans" } : { kind, v: pick(r, ["pow", "con", "dis", "clu", "cons", "lead"]), t: "" };
    if (kind === "dev") rw.t = `+1 ${DEV.find((d) => d[0] === rw.v)[1]}`;
    return { id: g.id, t: g.t(n, car), n, p: 0, done: false, rw };
  }
  function reroll(car, i) {
    const D = daily(car); if (D.reroll || !D.list[i] || D.list[i].done) return false;
    const r = rng(`${car.seed}|reroll|${D.day}|${i}`), pool = GOALS.filter((g) => (!g.only || g.only(car)) && !D.list.some((x) => x.id === g.id));
    if (!pool.length) return false;
    D.list[i] = goalOf(car, pick(r, pool), r); D.reroll = true; return true;
  }
  // progress from a finished game (x: the recap) or from a clubhouse moment ("talk")
  function dailyTick(car, what, x) {
    const D = car.daily; if (!D || D.day !== dayKey()) return [];
    const done = [];
    for (const g of D.list) {
      if (g.done) continue;
      const def = GOALS.find((q) => q.id === g.id); if (!def) continue;
      // only what you did yourself counts: the at-bats you played (a game the sim batted through doesn't)
      const add = what === "game" ? (x.mine ? def.stat(x.mine) : 0) : what === "talk" && g.id === "talk" ? 1 : 0;
      if (!add) continue;
      g.p = Math.min(g.n, g.p + add);
      if (g.p >= g.n) { g.done = true; payGoal(car, g); done.push(g); }
    }
    if (done.length) { car.dailyDone = (car.dailyDone || 0) + done.length; if (car.dailyDone >= 10) trophy(car, "daily"); if (!D.swept && D.list.every((g) => g.done)) { D.swept = true; trophy(car, "sweep"); } }
    return done;
  }
  function payGoal(car, g) {
    const w = g.rw;
    if (w.kind === "cash") { car.cash += w.v; tx(car, `Daily goal: ${g.t}`, w.v); }
    else if (w.kind === "fans") car.fans = clamp(car.fans + w.v, 0, 100);
    else grow(car, w.v, 1);
    // goals live in their own strip on the Home tab, not in the newspaper
  }

  /* ---------- money: the bank, the shop, what you own ---------- */
  function tx(car,t,amt,gross) {
    const T=car.tx||(car.tx=[]), balance=car.cash;
    amt=Math.round(amt);
    // Keep small year totals independently of the rolling 40-entry receipt list.
    const years=car.statements||(car.statements=[]);
    let row=years[0];
    if(!row || row.year!==car.year || row.close!==balance-amt){
      row={year:car.year,open:balance-amt,gross:0,tax:0,other:0,shop:0,fees:0};
      years.unshift(row);
    }
    if(Number.isFinite(gross)){row.gross+=gross;row.tax+=gross-amt;}
    else if(amt>=0) row.other+=amt;
    else if(t.startsWith("Bought:")) row.shop-=amt;
    else row.fees-=amt;
    row.close=balance;
    T.unshift({y:car.year,n:car.n,t,amt,balance,gross});
    if(T.length>40) T.length=40;
  }
  function pay(car, amt, t, gross) { if (!amt) return; const before=car.cash; if (amt > 0) car.earned = (car.earned || 0) + Math.round(amt); car.cash = Math.max(0, Math.round(car.cash + amt)); if (t) tx(car, t, car.cash-before, gross);
    const cut = X ? X.share(car, amt, t) : 0; if (cut) { const debit=Math.min(car.cash,cut); car.cross.cut.paid += cut; car.cash = Math.max(0, car.cash - cut); tx(car, `Frontrow Futures, ${Math.round(car.cross.cut.pct * 100)}%`, -debit); } // the deal from career-crossroads.js
    if (car.cash >= 1e6) trophy(car, "million"); }
  // level: the lowest level it's for sale at (0 college ... 6 big leagues). slot+v: gear it lets you wear
  const SHOP = [
    // equipment
    { id:"eq-merch",cat:"equip",name:"Hometown jersey run",cost:18000,kind:"once",lv:4,note:"Print your name and number for local fans. Unlock a limited edition player card and gain fans." },
    { id:"eq-bus",cat:"equip",name:"Bring the whole clubhouse",cost:3200,kind:"season",lv:2,note:"Cover the team road dinner. Improve chemistry once this season." },
    { id: "eq-goldbat", cat: "equip", name: "Gold-leaf bat finish", cost: 25000, kind: "once", lv: 3, slot: "bat", v: "gold", note: "A bat that looks like a trophy. Wear it from your locker" },
    { id: "eq-chrome", cat: "equip", name: "Chrome helmet", cost: 8000, kind: "once", lv: 2, slot: "helmet", v: "chrome", note: "You can see your reflection. So can the pitcher" },
    { id: "eq-goldgl", cat: "equip", name: "Gold batting gloves", cost: 6000, kind: "once", lv: 2, slot: "gloves", v: "gold", note: "Bold. Very bold" },
    { id: "eq-volt", cat: "equip", name: "Volt cleats", cost: 4500, kind: "once", lv: 2, slot: "cleats", v: "volt", note: "Visible from the upper deck" },
    { id: "eq-sleeve", cat: "equip", name: "Compression arm sleeves", cost: 300, kind: "once", lv: 1, slot: "sleeve", v: "on", note: "In your club's second color. Looks fast. +1 Consistency", dev: { cons: 1 } },
    { id: "eq-guard", cat: "equip", name: "Elbow and shin guards", cost: 900, kind: "once", lv: 1, slot: "guard", v: "on", note: "Lean over the plate without fear. Fewer injuries", perk: true },
    { id: "eq-eyeblack", cat: "equip", name: "Eye black stickers with your number", cost: 60, kind: "once", lv: 0, slot: "stickers", v: "on", note: "Just for looks" },
    { id: "eq-retro", cat: "equip", name: "Retro set: high socks, cherry bat, matte helmet", cost: 2500, kind: "once", lv: 2, set: { bat: "cherry", helmet: "matte", socks: "high" }, note: "Old-school. Old scouts approve: +2 Scout reputation" },
    { id: "eq-signature", cat: "equip", name: "Signature equipment set", cost: 150000, kind: "once", lv: 6, slot: "signature", v: "on", note: "Your name and number on a whole rack at the sporting goods store. Marketability up" },
    // training (the first six were the original shop)
    { id: "coach", cat: "train", name: "Personal hitting coach", cost: 60000, kind: "season", lv: 1, note: "Training gains up 25% for the rest of the season" },
    { id: "nutri", cat: "train", name: "Nutritionist", cost: 25000, kind: "season", lv: 1, note: "Fewer injuries this season. Also, kale" },
    { id: "app", cat: "train", name: "Pitch-recognition app", cost: 4000, kind: "once", lv: 0, note: "+2 Discipline. Your phone now beeps at sliders", dev: { dis: 2 } },
    { id: "weights", cat: "train", name: "Weighted bat set", cost: 800, kind: "once", lv: 0, note: "+1 Power", dev: { pow: 1 } },
    { id: "chute", cat: "train", name: "Speed parachute", cost: 600, kind: "once", lv: 0, note: "+1 Speed. You look ridiculous" },
    { id: "curtains", cat: "train", name: "Blackout curtains and a sleep coach", cost: 3000, kind: "once", lv: 0, note: "+1 Clutch. Well rested", dev: { clu: 1 } },
    { id: "tr-private", cat: "train", name: "Private hitting session", cost: 400, kind: "repeat", lv: 1, note: "An hour with a pro. A little Contact", dev: { con: 0.4 } },
    { id: "tr-film", cat: "train", name: "Film study subscription", cost: 1200, kind: "season", lv: 1, note: "+1 Discipline. Forty hours of sliders, and a pause button", dev: { dis: 1 } },
    { id: "tr-cage", cat: "train", name: "Batting cage membership", cost: 2000, kind: "season", lv: 1, note: "+1 Contact, +1 Consistency", dev: { con: 1, cons: 1 } },
    { id:"tr-coach",cat:"train",name:"Private hitting coach",cost:65000,kind:"once",lv:5,note:"Every planned session adds 0.15 consistency, up to the cap" },
    { id:"ls-trip",cat:"life",name:"Team retreat",cost:24000,kind:"season",lv:4,note:"One conversation with your roommate and +0.2 chemistry" },
    { id:"tr-recovery",cat:"train",name:"Private rehab facility",cost:350000,kind:"once",lv:6,note:"An extra day of recovery each time you choose Rest training" },
    { id: "tr-lead", cat: "train", name: "Leadership coaching", cost: 15000, kind: "once", lv: 3, note: "+3 Leadership", dev: { lead: 3 } },
    { id: "tr-media", cat: "train", name: "Media training", cost: 6000, kind: "once", lv: 2, note: "Better interviews. Marketability up, the skeptics soften" },
    { id: "tr-mental", cat: "train", name: "Mental preparation coach", cost: 10000, kind: "once", lv: 3, note: "+2 Clutch, +2 Consistency", dev: { clu: 2, cons: 2 } },
    // lifestyle
    { id: "ls-mattress", cat: "life", name: "A real mattress", cost: 350, kind: "once", lv: 1, note: "Not a folded lawn chair. +1 Consistency", dev: { cons: 1 } },
    { id: "ls-apartment", cat: "life", name: "A better apartment", cost: 3000, kind: "season", lv: 1, note: "Hot water most days. +1 Consistency", dev: { cons: 1 } },
    { id: "ls-furniture", cat: "life", name: "Furniture that matches", cost: 1800, kind: "once", lv: 1, note: "Your mom will be so proud" },
    { id: "ls-pickup", cat: "life", name: "A used pickup truck", cost: 9500, kind: "once", lv: 1, note: "212,000 miles. Runs on hope" },
    { id: "truck", cat: "life", name: "A very shiny truck", cost: 48000, kind: "once", lv: 1, note: "No baseball effect. Huge morale effect" },
    { id: "ls-sports", cat: "life", name: "A sports car", cost: 180000, kind: "once", lv: 6, note: "Fans love it. The veterans have opinions" },
    { id: "ls-home", cat: "life", name: "A house", cost: 1200000, kind: "once", lv: 6, note: "Somewhere that's yours. +3 Consistency", dev: { cons: 3 } },
    { id: "ls-cage", cat: "life", name: "A batting cage in the backyard", cost: 90000, kind: "once", lv: 5, note: "Swing at midnight. Training gains up for good" },
    { id: "ls-vacation", cat: "life", name: "An offseason vacation", cost: 12000, kind: "season", lv: 2, note: "Recharge: a hot start next time out" },
    { id: "ls-memo", cat: "life", name: "A memorabilia collection", cost: 25000, kind: "once", lv: 4, note: "Old cards, old gloves, one very old hot dog (sealed)" },
    { id: "porch", cat: "life", name: "A new porch for your folks", cost: 30000, kind: "once", lv: 1, note: "A good kid. The hometown hears about it" },
    { id: "spread", cat: "life", name: "Buy the clubhouse a postgame spread", cost: 1500, kind: "season", lv: 1, note: "Teammates like you more" },
    { id: "float", cat: "life", name: "Pool float shaped like a baseball", cost: 40, kind: "once", lv: 0, note: "+0 everything. +100 vibes" },
    // community
    { id: "cm-donate", cat: "comm", name: "A donation to the children's hospital", cost: 2000, kind: "season", lv: 1, note: "Fans and the front office notice" },
    { id: "cm-youth", cat: "comm", name: "Youth baseball equipment drive", cost: 8000, kind: "season", lv: 2, note: "Bats and gloves for 200 kids" },
    { id: "cm-appear", cat: "comm", name: "A community appearance", cost: 0, kind: "season", lv: 1, note: "Free. Costs you a morning. Fans up" },
    { id: "cm-field", cat: "comm", name: "Renovate your college's field", cost: 250000, kind: "once", lv: 5, note: "New lights, new dugouts, your name on the gate" },
    { id: "academy", cat: "comm", name: "Open a free youth academy", cost: 1500000, kind: "once", lv: 6, note: "Free coaching every summer. Fans and reputation rise." },
    { id: "cm-scholar", cat: "comm", name: "A scholarship program", cost: 400000, kind: "once", lv: 6, note: "Ten scholarships a year, for good. The Hall of Fame voters notice" },
    // legacy: what a big league fortune is for. Each one counts toward Leadership and the Hall of Fame
    { id: "lg-travel", cat:"legacy", name:"Travel fund for minor league families",cost:1800000,kind:"once",lv:6,note:"Bring families to road games. +2 Leadership",dev:{lead:2}},
    { id: "lg-lights", cat:"legacy", name:"Night baseball across the county",cost:8500000,kind:"once",lv:6,note:"Light six community diamonds. +3 Leadership",dev:{lead:3}},
    { id: "lg-lab", cat:"legacy", name:"Regional sports medicine center",cost:18000000,kind:"once",lv:6,note:"Free rehab for injured prospects. +4 Leadership",dev:{lead:4}},
    { id: "lg-youth", cat: "legacy", name: "A youth field in your hometown", cost: 5000000, kind: "once", lv: 6, note: "Lights, a scoreboard, free leagues every summer. +3 Leadership", dev: { lead: 3 } },
    { id: "lg-college", cat: "legacy", name: "An endowed scholarship at your college", cost: 12000000, kind: "once", lv: 6, note: "Forty students a year, forever. +3 Leadership", dev: { lead: 3 } },
    { id: "lg-complex", cat: "legacy", name: "A training complex for your old club's prospects", cost: 25000000, kind: "once", lv: 6, note: "Cages, a weight room, a dorm with real mattresses. +4 Leadership", dev: { lead: 4 } },
    { id: "lg-found", cat: "legacy", name: "Your own foundation", cost: 50000000, kind: "once", lv: 6, note: "Hospitals, schools, ballfields. The work of a lifetime. +5 Leadership", dev: { lead: 5 } },
  ];
  const CATS = [["equip", "Equipment"], ["train", "Training"], ["life", "Lifestyle"], ["comm", "Community"], ["legacy", "Legacy"]];
  const lvIdx = (car) => ["COL", "R", "A", "A+", "AA", "AAA", "MLB"].indexOf(car.level);
  function canBuy(car, it) {
    if (!it) return "gone"; if (it.kind !== "repeat" && car.perks[it.id]) return "owned";
    if (lvIdx(car) < it.lv) return "later"; if (car.level === "COL" && it.cost > 900) return "later";
    if (car.cash < it.cost) return "cash"; return "ok";
  }
  function buy(car, id, H) {
    const it = SHOP.find((x) => x.id === id); if (canBuy(car, it) !== "ok") return false;
    pay(car, -it.cost, `Bought: ${it.name}`);
    if (it.kind !== "repeat") car.perks[id] = it.kind;
    const inv = car.inv || (car.inv = { own: {}, eq: {} });
    if (it.slot) { inv.own[`${it.slot}:${it.v}`] = 1; equip(car, it.slot, it.v); }
    if (it.set) { for (const [k, v] of Object.entries(it.set)) { inv.own[`${k}:${v}`] = 1; equip(car, k, v); } H.rep(2); }
    if (it.dev) for (const [k, v] of Object.entries(it.dev)) grow(car, k, v);
    const nm2 = nm(car);
    if(id==="ls-trip"){H.chem(.2);H.news(car.crew.mate+" on the retreat: “First morning all year without an alarm.”","story");}
    if(id==="academy"||id.startsWith("lg-")) (car.projects||=[]).push({id,title:it.name,year:car.year+2});
    if(it.set||it.slot) memory(car,"gear"+id,{kind:"life",title:it.name,head:"First worn in "+car.year,text:K.teamFor(car,car.level).full+" · "+K.money(it.cost)});
    if (id === "academy") {
      K.J.scene(car,"academyOpen","Opening day","You unlock the gate before sunrise. A line of kids already stretches around the block.","The first pitch clears the fence. You hand the next hitter a bat and go looking for the ball.");
      H.rep(3); H.fans(12); H.news(`${nm2} opened a free academy. First lesson today was how to hit a curve. Second was how to get a ball off the roof.`, "home"); }
    if (id === "chute") H.bump("spd", 1);
    if (id === "spread") { H.chem(1); H.news(`${nm2} bought the clubhouse a postgame spread. Somebody ate nine ribs. Nobody will say who.`, "fun"); }
    if (id === "truck") { H.fans(3); H.news(`${nm2} bought a very shiny truck. Teammates have asked for rides to places that are very close by.`, "fun"); }
    if (id === "porch") { H.fans(6); grow(car, "clu", 1); H.news(`${nm2} bought the family a new porch${car.p.town ? ` back in ${car.p.town}` : ""}. The neighbors are already sitting on it.`, "home"); }
    if (id === "float") { trophy(car, "float"); H.news(`${nm2} has purchased a pool float shaped like a baseball. ${nm2} does not have a pool.`, "fun"); }
    if (id === "coach") H.news(`${nm2} hired a private hitting coach, who has already filmed 400 swings and said "hmm" about all of them.`, "story");
    if (id === "nutri") H.news(`${nm2} hired a nutritionist. The clubhouse cereal stash has been confiscated.`, "fun");
    if (id === "ls-mattress") { trophy(car, "mattress"); H.news(`${nm2} finally bought a real mattress. First full night's sleep since the draft. Teammates report ${nm2} "looks taller."`, "fun"); }
    if (id === "ls-pickup") H.news(`${nm2} bought a used pickup with 212,000 miles on it. The passenger door opens from the outside only. ${nm2} calls it "character."`, "fun");
    if (id === "ls-sports") { H.fans(5); H.chem(-1); H.news(`${nm2} pulled into the players' lot in a brand-new sports car. A veteran parked a golf cart directly behind it. Message received.`, "fun"); }
    if (id === "ls-home") H.news(`${nm2} bought a house. First thing hung on the wall: the scorecard from ${pv(car, { showman: "the first homer", grinder: "the first pro game", clown: "a mascot race", quiet: "the first pro game" })}.`, "home");
    if (id === "ls-vacation") { H.form(0.25); H.chem(0.5); H.news(`${nm2} took a vacation and came back tan, rested and, according to the hitting coach, "dangerously relaxed."`, "fun"); }
    if (id === "ls-cage") H.news(`${nm2} built a batting cage in the backyard. The neighbors have asked about the 1 a.m. thwacks.`, "fun");
    if (id === "ls-memo") H.news(`${nm2} is now the proud owner of a 1950s ballpark hot dog, sealed in glass. "It's an investment."`, "fun");
    if (id === "ls-furniture") H.news(`${nm2}'s apartment now has furniture that matches. The roommate has been told not to sit on any of it.`, "fun");
    if (id === "tr-media") { rel(car, "skeptic", 15, "Media training paid off"); H.news(`${nm2} took media training and has learned to say "we just have to keep battling" in eleven different ways.`, "fun"); }
    if (id === "tr-lead") H.news(`${nm2} is taking leadership classes. First assignment: learn the name of every clubhouse attendant. Done in a day.`, "story");
    if (id === "cm-donate") { H.fans(2); H.trust(0.3); H.news(`${nm2} made a donation to the children's hospital and stayed two hours signing casts.`, "home"); }
    if (id === "cm-youth") { H.fans(4); rel(car, "kid", 10); H.news(`${nm2}'s equipment drive put bats and gloves in the hands of 200 kids in ${(car.crewInfo || {}).city || "town"}.`, "home"); }
    if (id === "cm-appear") { H.fans(3); H.form(-0.03); H.news(`${nm2} spent a morning at a school assembly, answered 41 questions, and was asked twice if they know the mascot personally.`, "home"); }
    if (id === "cm-field") { trophy(car, "donor"); H.fans(5); car.flags.field = 1; memory(car, "field", { kind: "life", title: "Your name on the gate", head: `${K.COL[car.college].name} unveils ${nm2} Field`, text: "New lights, new dugouts, and a plaque by the gate. The current team wore your old number in warm-ups.", gold: true }); H.news(`${K.COL[car.college].name} unveils its renovated ballpark. The sign over the gate has ${nm2}'s name on it.`, "big"); }
    if (id === "cm-scholar") { car.flags.scholar = 1; H.fans(5); H.news(`${nm2} has funded ten scholarships a year at ${K.COL[car.college].name}, for good. The first recipients are a catcher and a cellist.`, "big"); }
    if (id.startsWith("lg-")) { const it2 = SHOP.find((x) => x.id === id), L2 = car.legacy || (car.legacy = []); L2.push(id); H.fans(4); trophy(car, "legacy"); memory(car, id, { kind: "life", title: it2.name.replace(/^An? /, "").replace(/^./, (c) => c.toUpperCase()), head: { "lg-travel":"Seats behind the dugout","lg-lights":"Six first pitches","lg-lab":"Open to everyone", "lg-youth": `${nm2} Field opens${car.p.town ? ` in ${car.p.town}` : ""}`, "lg-college": `The ${nm2} Scholars at ${K.COL[car.college].name}`, "lg-complex": `The ${nm2} Training Complex`, "lg-found": `The ${nm2} Foundation` }[id], text: { "lg-travel":"The first flight lands in time for a debut.","lg-lights":"The timers click on at dusk. Nobody has to call the game for darkness.","lg-lab":"The first patient walks out carrying a throwing program and a bill for zero dollars.", "lg-youth": "Opening day: four hundred kids, one ceremonial first pitch, and a very proud mother in the front row.", "lg-college": "The first class wrote you letters. You kept every one.", "lg-complex": "A cage named after your first hitting coach. A weight room named after nobody, because the strength coach insisted.", "lg-found": "A board, a mission, and a promise that it outlasts the career by a long way." }[id], gold: true }); H.news(`${nm2} announces ${it2.name.toLowerCase().replace(/^an? /, "a ")}: ${K.money(it2.cost)}.`, "big", "sunny"); }
    if(id==="eq-merch"){
      H.fans(6);
      car.merch={year:car.year,number:car.p.num,club:car.club};
      post(car,{who:"@TheFirstRow",kind:"fan",t:"The line for "+nm2+" jerseys curled around the block twice. Finally got #"+car.p.num+" in my size.",likes:car.fans*3});
    }
    if(id==="eq-bus"){H.chem(.35);H.news(nm2+" picked up the dinner check. The bullpen ordered a second dessert.","story");}
    if (id === "eq-signature") { car.flags.signature = 1; H.news(`${nm2}'s signature equipment line drops tomorrow. The batting gloves come in "${K.teamFor(car, car.level).name || "team"} colors" and "extremely gold."`, "story"); }
    return true;
  }
  // gear you're wearing: the 3D player draws bat, gloves, cleats and helmet. Sleeve, guard, socks and stickers are
  // kept for the next builder to draw (see CAREER_HANDOFF.md)
  function equip(car, slot, v) { const inv = car.inv || (car.inv = { own: {}, eq: {} }); if (["bat", "gloves", "cleats", "helmet"].includes(slot)) car.p.look[slot] = v; else inv.eq[slot] = v; }
  function owned(car, slot) { const inv = car.inv || { own: {} }; return Object.keys(inv.own).filter((k) => k.startsWith(slot + ":")).map((k) => k.slice(slot.length + 1)); }

  /* ---------- sponsors ---------- */
  const BRANDS = [
    { id: "pizza", name: "Tony Two-Slice's Pizza", kind: "Local restaurant", mkt: 15, lv: 1, pay: 2500, local: true },
    { id: "seeds", name: "Gramps' Sunflower Seeds", kind: "Snack company", mkt: 25, lv: 2, pay: 6000 },
    { id: "motors", name: "Dusty Ray's Motors", kind: "Car dealership", mkt: 30, lv: 3, pay: 12000, local: true },
    { id: "grocer", name: "FreshFair Markets", kind: "Regional grocery stores", mkt: 40, lv: 4, pay: 30000 },
    { id: "sluggr", name: "Sluggr Bat Co.", kind: "Equipment maker", mkt: 45, lv: 4, pay: 50000, gear: true },
    { id: "hydro", name: "HydroBolt", kind: "Sports drink", mkt: 55, lv: 6, pay: 400000 },
    { id: "ironclad", name: "Ironclad Gloves", kind: "Equipment maker", mkt: 60, lv: 6, pay: 600000, gear: true },
    { id: "stride", name: "Stride Athletics", kind: "National athletic brand", mkt: 75, lv: 6, pay: 2500000 },
  ];
  // each sponsor's own first day on the job
  const CAMPAIGNS = {
    pizza:["Can you throw a pie like a slider?","The first pie sticks to the lens. The owner insists on using the take.","We auctioned off the sauce-stained camera for the local little league."],
    seeds:["We saved the front of the bag for you.","An artist sketches you in the dugout. You draw a mustache on the proof.","The mustache edition sold out before first pitch."],
    motors:["Pick a set of keys. We’ll bring a camera.","You open the trunk. The entire bullpen climbs out in uniform.","Yes, we really fit seven relievers in the ad. Please use seat belts."],
    grocer:["Will you bag groceries for a shift?","A kid asks you to autograph a melon. A line forms in produce.","We’re down to our last signed cantaloupe."],
    sluggr:["Come find your signature cut.","The bat maker hands you three blanks. You tap each on the floor and pick the one that rings.","The first signature bat is headed to the school that taught our newest partner to swing."],
    hydro:["One swing in a rainstorm. Sound good?","The sprinklers start early. You take a slow bow as the crew dives for cover.","The slow-motion bow made the final cut. The director is still drying out."],
    ironclad:["Help us fix the seam under the thumb.","You take a bucket of swings in a prototype. A stitcher moves the seam a quarter inch.","Our new thumb pattern came straight from the batting cage."],
    stride:["What would you put on a four-story billboard?","You hand over a photo of your first muddy cleats. The designer cancels the studio shoot.","Look up downtown. Those tiny cleats are forty feet tall tonight."]
  };
  // Fictional campaigns. Regional partners find the player before national deals.
  const partners = [
    ["waffle","Backstop Breakfast",1,"clown","Can you flip a waffle in a mitt?","A syrup bottle steals the close-up.","The catcher’s special comes with a stack of three."],
    ["press","Nine Pines Print",1,"quiet","Draw us your first diamond.","You mark the spot where the fence used to be.","Your childhood park is our new postcard."],
    ["fix","Dugout Bicycle Works",1,"speed","Race the delivery bike?","The mascot forgets to release the brake.","The bike lost. The youth club gets a fleet."],
    ["lumber","Long Porch Lumber",1,"power","Build a bench with us.","Every player signs the underside before installation.","Find our mystery signatures in the park."],
    ["stitch","Hemline Nine",1,"showman","Pick the color of our next jacket.","You line the sleeves with your number.","The first jacket is going to the loudest fan."],
    ["mug","First Light Roasters",1,"grinder","Show us the early shift.","You brew coffee for the grounds crew before dawn.","The grounds crew named the new blend."],
    ["glaze","Clay Corner Studio",1,"contact","Can you paint a strike zone on a cup?","You miss a corner. The artist calls it intentional.","Our mugs are officially hand called."],
    ["radio","Fencepost Radio",1,"balanced","Call a game on the radio.","Your play-by-play of lunch makes the producer cry laughing.","Catch our new lunch report at noon."],
    ["atlas","Pinstripe Atlas",6,"speed","Trace your road to the majors.","You draw the bus routes from memory.","The map folds into a pocket schedule."],
    ["beam","Moonbeam Audio",6,"showman","Build a walk-up mix.","Your old teammates handle percussion with buckets.","Our stadium mix features a very expensive bucket."],
    ["frame","Doubletake Optics",6,"contact","Show us where you pick up the seams.","A camera rides along the brim of your cap.","See the pitch from inside the box."],
    ["forge","Summit Arc Fitness",6,"power","Show us the last rep.","A rookie beats your plank record during filming.","The outtakes became the national campaign."],
    ["cereal","Rally Crunch Cereal",6,"clown","Can you hit a cereal box into the upper deck?","The box splits on contact. The crew vacuums for an hour.","Your face is on the box. The prize inside is a tiny bat."],
    ["tires","Longhaul Tire Co.",6,"grinder","Change a tire faster than the pit crew.","You lose to the pit crew by eleven seconds. They ask for autographs.","The ad ends with you still tightening the last bolt."],
    ["watch","Northline Watches",6,"quiet","Tell us what you think about in the on-deck circle.","You talk for ten minutes. The director keeps all of it.","The ad is silent except for a ticking watch and one sentence from you."],
    ["shades","Glarebreak Eyewear",6,"contact","Track a fly ball into the sun for us.","It takes nine tries. The tenth lands in the camera operator's lap.","The slow-motion catch now runs before every game on the network."],
    ["rides","Fastpass Rentals",6,"showman","Drive the team's mascot to the ballpark.","The mascot insists on the front seat and controls the radio.","Our road-trip ad has more views than the highlight it aired after."]
  ];
  for (const [id,name,lv,fit,...story] of partners) {
    BRANDS.push({id,name,fit,lv,local:lv===1,kind:lv===1?"Local partner":"National partner",mkt:lv===1?10:40,pay:lv===1?3500:350000});
    CAMPAIGNS[id]=story;
  }
  const SHOOT = { pizza: "The commercial involves a pizza being thrown like a fastball.", seeds: "The bag has a cartoon of you on it. The cartoon has better hair.",
    motors: "The commercial involves pointing at a sedan.", grocer: "Your face is now on the store's reusable bags. Your mom bought forty.",
    sluggr: "They measured your hands, your swing and, for some reason, your shoe size.", hydro: "The ad was shot in one take, in slow motion, in a fake rainstorm.",
    ironclad: "The glove fitting took longer than your first contract negotiation.", stride: "The billboard in Times Square is four stories tall. So is your nose." };
  const quote = (car, b, m) => { const pe = car.p.personality, mult = pe === "showman" ? 1.25 : pe === "quiet" ? 0.9 : 1; return Math.round((b.pay * mult * (0.8 + m / 250)) / 500) * 500; };
  // offers come at the start of a season and after a big moment
  DEAL.install(BRANDS, CAMPAIGNS); // what each company makes and expects (career-deals.js), and a dozen more of them
  // how a brand comes back: with more, if you kept your word
  function renewal(car) {
    const q = car.spRenew && car.spRenew.shift(); if (!q) return null; const b = BRANDS.find((x) => x.id === q.id); if (!b || DEAL.clash(car, b.id)) return renewal(car);
    const n = (car.spLoyal || {})[b.id] || 0, life = n >= 9 && car.age >= 33 && b.lv >= 6 && !(car.spons || []).some((s) => s.life), up = 1 + Math.min(0.4, n * 0.12), o = { id: b.id, kind: "spons", brand: b.name, what: b.kind, pay: Math.round(q.pay * up / 500) * 500, years: b.lv >= 6 ? 3 : 2, gear: !!b.gear, ask: "renew", renew: n, life: life || undefined };
    car.offers = [o]; return o;
  }
  function sponsorOffer(car, why) {
    if (car.offers && car.offers.length) return null;
    const again = renewal(car); if (again) return again;
    const m = market(car), lv = lvIdx(car), have = (car.spons || []).map((s) => s.id), r = rng(`${car.seed}|spons|${car.n}|${why}`);
    const ok = BRANDS.filter((b) => m >= b.mkt && lv >= b.lv && !have.includes(b.id) && (!DEAL.clash(car, b.id) || DEAL.clash(car, b.id).pay * 1.2 < quote(car, b, m)) && !(car.sponsorBlockedUntil?.[b.id] >= car.year) && !(car.cool["sp-" + b.id] > car.n));
    if (!ok.length || (car.offers && car.offers.length)) return null;
    // a brand that pitched you in the last three years waits its turn, so each year brings someone new
    const asked = car.spAsked || (car.spAsked = {}), recent = (b) => asked[b.id] != null && car.year - asked[b.id] < 3;
    const all = ok.filter(b=>lv===6 ? b.lv===6 : b.lv<6), fresh = all.filter((b) => !recent(b)), pool = fresh.length ? fresh : all;
    if (!pool.length) return null;
    const score = b => {
      const affinity = [car.p.personality,car.p.style].includes(b.fit);
      const local = rng([car.p.town || car.collegeName, b.id].join("|"))();
      return local + r()*1.6 + Number(affinity) + b.lv*.19 - (car.flags["campaign-"+b.id]?5:0) + (asked[b.id] == null ? 1.5 : 0) - (recent(b) ? 4 : 0);
    };
    const b = pool.map(b=>({b,n:score(b)})).sort((a,b)=>b.n-a.n)[0].b;
    const o = { id: b.id, kind: "spons", brand: b.name, what: b.kind, pay: quote(car, b, m), years: b.lv >= 6 ? 2 : 1, gear: !!b.gear, ask: why };
    car.cool["sp-" + b.id] = car.n + 25; asked[b.id] = car.year;
    car.offers = [o];
    return o;
  }
  function sponsorAnswer(car, k, H) {
    const o = car.offers && car.offers[0]; if (!o || o.kind !== "spons") return null;
    car.offers = null;
    if (k === "no") { H.news(`${nm(car)} turned down an endorsement from ${o.brand}. ${pv(car, { quiet: "No comment.", showman: "\"I'm holding out for my own cereal.\"", clown: "\"They wanted me to sing. I don't sing for less than a parade.\"", grinder: "\"I'd rather be in the cage.\"" })}`, "story"); return "no"; }
    let pay = o.pay;
    if (k === "haggle") { const r = rng(`${car.seed}|haggle|${car.n}|${o.id}`); if (r() < (car.p.personality === "showman" ? 0.6 : 0.5)) pay = Math.round((pay * 1.25) / 500) * 500; else { H.news(`${o.brand} walked away after ${nm(car)}'s agent asked for more. "We'll circle back," they said. They will not.`, "story"); return "walked"; } }
    const conflict = DEAL.clash(car, o.id); // one brand for each kind of product
    if (conflict) {
      // Include the rest of this year and four full seasons: a dropped brand doesn't forget quickly.
      (car.sponsorBlockedUntil ||= {})[conflict.id] = car.year + 4; if (car.sig && car.sig.id === conflict.id) { car.sig = null; H.news(`${conflict.brand} takes ${nm(car)}'s signature model off the shelves.`, "story"); }
      car.campaigns=car.campaigns?.filter(x=>x.id!==conflict.id); car.spons = car.spons.filter((s) => s !== conflict); H.news(`${o.brand} and ${conflict.brand} can't share a locker. ${nm(car)} drops ${conflict.brand.replace(/\.$/, "")}.`, "story"); }
    (car.spons || (car.spons = [])).push({ id: o.id, brand: o.brand, what: o.what, pay, left: o.years, gear: o.gear, since: car.year, at: car.year, early: car.stage !== "winter" && car.season && car.season.played <= 2 ? 1 : undefined, win: car.stage === "winter" ? 1 : undefined, duty: DEAL.duty(o.id, car), life: o.life });
    DEEP.tell(car, "SPONSOR_SIGNED", `spons-${o.id}-${car.year}`, { significance: `Signs with ${o.brand}`, data: Object.assign({ brand: o.brand, pay, years: o.life ? "life" : o.years, renewal: !!o.renew }, DEAL.meta(o.id)) }); voice(car, "sponsor", { brandTag: o.brand.replace(/[^A-Za-z0-9]/g, "") });
    pay2(car, pay, `Sponsor: ${o.brand}`);
    if (CAMPAIGNS[o.id] && !car.flags["campaign-"+o.id]) {
      car.flags["campaign-"+o.id] = true;
      car.scenes.push({id:"sponsor",brand:o.brand,key:o.id,pay,raised:pay>o.pay});
      (car.campaigns ||= []).push({id:o.id,brand:o.brand,due:car.n+5,goal:car.career.h+4});
    }
    H.fans(2); H.news(`${nm(car)} signs with ${o.brand} (${o.what.toLowerCase()}): ${K.money(pay)} a season${o.life ? " for life" : o.years > 1 ? ` for ${o.years} seasons` : ""}. ${o.renew ? "They came back with a raise." : SHOOT[o.id] || CAMPAIGNS[o.id]?.[1] || ""}`.trim(), "story");
    return "yes";
  }
  function pay2(car, v, t) { pay(car, v, t); }
  // a new season: sponsors pay again, or the deal ends
  function sponsorSeason(car, H) {
    const last = car.seasons[car.seasons.length - 1] || {}, line = (last.byLevel && last.byLevel.MLB && last.byLevel.MLB.pa >= 150 && last.byLevel.MLB) || last.stats || K.blank();
    car.spRenew = DEAL.season(car, line, H || K.helpers(car), pay, K.money, (id, y) => { (car.sponsorBlockedUntil ||= {})[id] = car.year + y; });
    car.campaigns=car.campaigns?.filter(x=>car.spons.some(y=>y.id===x.id));
  }

  /* ---------- your agent and your contracts ---------- */
  const MIN = 760000;
  const role = (car) => { const d = devOverall(car); return d >= 60 ? "Everyday starter, middle of the order" : d >= 52 ? "Everyday starter" : d >= 46 ? "Platoon starter" : "Bench bat"; };
  const compete = (str) => (str >= 0.54 ? "Contender" : str >= 0.48 ? "On the bubble" : "Rebuilding");
  // what you're worth this winter, from the last season and the scouts' ratings
  function worth(car) {
    const last = car.seasons.filter((s) => s.level === "MLB").slice(-2), st = last.reduce((a, s) => K.add(a, s.byLevel?.MLB || (s.byLevel ? K.blank() : s.stats)), K.blank()), o = K.slash(st).ops || 0.68;
    const base = clamp((o - 0.62) * 70e6 + (devOverall(car) - 45) * 0.9e6, 1.2e6, 38e6) * (car.age >= 34 ? 0.6 : car.age >= 31 ? 0.85 : 1);
    return Math.round(base / 50000) * 50000;
  }
  function incentives(car, sal) { return [{ k: "hr", n: 15, pay: Math.round(sal * 0.06 / 5000) * 5000, t: "15 homers" }, { k: "allstar", n: 1, pay: Math.round(sal * 0.05 / 5000) * 5000, t: "All-Star selection" }, { k: "mvp", n: 1, pay: Math.round(sal * 0.1 / 5000) * 5000, t: "MVP" }]; }
  function contract(o) { return { promise:["fa","ext"].includes(o.kind), club: o.club, years: o.years, left: o.years, salary: o.salary, bonus: o.bonus || 0, inc: o.inc || [], role: o.role || "", kind: o.kind, from: o.from, ntc: o.ntc || undefined, opt: o.opt || undefined }; }
  // the offseason: arbitration, an extension, or free agency
  function winter(car, strOf) {
    const c = car.contract, svc = car.svc || 0;
    if (c && c.left > 0) { // still under contract, unless there's a way out of it
      if (c.opt && c.years - c.left === c.opt && worth(car) > c.salary * 0.9 && car.age <= 37) { c.opt = 0; car.pending.push({ id: "optout", deep: "optout", title: "The way out", text: `Your contract lets you walk away this winter. There ${c.left === 1 ? "is one year" : `are ${c.left} years`} and ${K.money(c.salary * c.left)} left on it. ${(car.people && car.people.agent || {}).name || "Your agent"} thinks the market would say about ${K.money(worth(car))} a year.`, choices: [["stay", "Stay", "The money you know, the room you know"], ["go", "Opt out and test the market", "Maybe more, maybe somewhere else, maybe for fewer years"]] }); }
      return null;
    }
    // once, after your second through fifth seasons, the club tries to lock you up before free agency
    const lastMLB = car.seasons.filter((s) => s.level === "MLB" || (s.byLevel && s.byLevel.MLB)).slice(-1)[0], lastOps = lastMLB ? K.slash((lastMLB.byLevel && lastMLB.byLevel.MLB) || lastMLB.stats).ops : 0;
    if (svc >= 2 && svc < 6 && !car.extOffered && devOverall(car) >= 46 && lastOps >= 0.72) { car.extOffered = car.year; const w = worth(car), yrs = 4 + (car.age <= 26 ? 1 : 0); car.offers = [{ kind: "ext", club: car.club, years: yrs, salary: Math.round(w * 0.88 / 50000) * 50000, bonus: Math.round(w * 0.5 / 50000) * 50000, role: role(car), inc: incentives(car, w), comp: compete(strOf(car.club)), ntc: car.trust >= 1 ? 1 : 0, rec: yrs >= 5 || car.age >= 28 ? "Take it. Security and real money." : "Wait. You're worth more on the open market." }]; return "ext"; }
    return renew(car, strOf);
  }
  // no extension: the usual path. Near the minimum, then three winters of arbitration, then free agency after six seasons
  function renew(car, strOf) {
    const svc = car.svc || 0;
    if (svc < 3) { car.contract = contract({ club: car.club, years: 1, salary: MIN + svc * 40000, kind: "min" }); K.news(car, `${nm(car)} renews for ${K.money(car.contract.salary)}, near the league minimum. Arbitration is ${3 - svc} season${3 - svc === 1 ? "" : "s"} away.`, "story", "priya"); return null; }
    if (svc < 6) { const w = worth(car), club = Math.round(w * 0.78 / 50000) * 50000, ask = Math.round(w * 1.05 / 50000) * 50000; car.offers = [{ kind: "arb", club: car.club, years: 1, salary: club, ask, role: role(car), rec: ask - club > 1e6 ? "Go to a hearing. We have the numbers." : "Take the club's number. It's close enough." }]; return "arb"; }
    // free agency: three or four clubs, your old club among them
    const r = rng(`${car.seed}|fa|${car.year}`), w = worth(car), pool = K.CLUBS.filter((x) => x !== car.club);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const clubs = [car.club].concat(pool.slice(0, 2 + Math.floor(r() * 2)));
    const r2 = rng(`${car.seed}|clauses|${car.year}`);
    const offers = clubs.map((cl, i) => { const st = strOf(cl), yrs = clamp(Math.round((car.age <= 29 ? 5 : car.age <= 32 ? 3 : 1) + (r() - 0.5) * 2), 1, 7), sal = Math.round(w * (0.85 + r() * 0.35 + (i === 0 ? 0.03 : 0)) / 50000) * 50000; return { kind: "fa", club: cl, years: yrs, salary: sal, bonus: Math.round(sal * r() * 0.4 / 50000) * 50000, inc: incentives(car, sal), role: role(car), comp: compete(st), str: st, home: i === 0, big: BIG.has(cl), ntc: i === 0 ? (car.trust >= 1 || loyal(car) >= 6 ? 1 : 0) : r2() < (svc >= 8 ? 0.4 : 0.15) ? 1 : 0, opt: yrs >= 4 && r2() < 0.5 ? 2 + (yrs >= 6 ? 1 : 0) : 0 }; });
    if (loyal(car) >= 6) { offers[0].years = Math.min(7, offers[0].years + 1); offers[0].bonus += Math.round(offers[0].salary * 0.1 / 50000) * 50000; offers[0].opt = 0; } // years in one place are worth something to the people who watched them
    // each club sells something different: the strongest roster has less room, the weakest builds around you
    { const RL = ["Bench bat", "Platoon starter", "Everyday starter", "Everyday starter, middle of the order"], base = RL.indexOf(role(car));
      const byStr = offers.slice().sort((a, b) => b.str - a.str), byPay = offers.slice().sort((a, b) => b.salary * b.years + b.bonus - (a.salary * a.years + a.bonus));
      byStr[0].role = RL[Math.max(0, base - 1)]; byStr[byStr.length - 1].role = RL[Math.min(3, base + 1)];
      byPay[0].tag = "Most money"; if (!byStr[0].tag) byStr[0].tag = "Best chance to win"; const st = offers.filter((o) => !o.tag).sort((a, b) => RL.indexOf(b.role) - RL.indexOf(a.role))[0]; if (st) st.tag = "Biggest role"; }
    const score = (o) => o.salary * o.years + o.bonus + (o.str - 0.5) * 3e7 + (o.home ? 2e6 : 0);
    const best = offers.slice().sort((a, b) => score(b) - score(a))[0]; best.rec = "Sid's pick: the best mix of money, years and a chance to win.";
    car.offers = offers; return "fa";
  }
  const loyal = (car) => car.seasons.filter((s) => s.byLevel && s.byLevel.MLB && s.team === K.teamFor({ club: car.club }, "MLB").full).length;
  // an offer's fine print, in words
  const clauses = (o) => [o.ntc ? "No-trade clause: they can't move you unless you ask" : "", o.opt ? `You can opt out after ${o.opt} years` : "", o.kind === "fa" && o.big ? "Big market: sponsors pay more attention" : ""].filter(Boolean);
  function optAnswer(car, k, H) {
    if (k !== "go") { H.trust(0.4); H.news(`${nm(car)} stays put and passes on the opt-out. "I like my locker."`, "story", "sunny"); return; }
    H.trust(-0.3); H.news(`${nm(car)} opts out and tests the market.`, "big", "priya"); car.contract.left = 0; car.offers = null; renew(car, K.strIn(car));
  }
  const signed = (car) => { const c = car.contract; DEEP.tell(car, "CONTRACT_SIGNED", `deal-${car.year}-${c.kind}`, { significance: `${c.years} year${c.years === 1 ? "" : "s"}, ${K.money(c.salary * c.years + c.bonus)}`, data: Object.assign({}, c) }); if (c.kind !== "arb") voice(car, "deal", { what: `${c.years} year${c.years === 1 ? "" : "s"}, ${K.money(c.salary * c.years + c.bonus)}` }); };
  const voice = (car, topic, d) => VO.say(car, topic, d, post);
  function arbAnswer(car, k, H) {
    const o = car.offers[0]; car.offers = null;
    let sal = o.salary;
    if (k === "hearing") { const won = rng(`${car.seed}|arb|${car.year}`)() < 0.5 + (devOverall(car) - 50) / 100; sal = won ? o.ask : o.salary; H.trust(won ? -0.5 : -0.2); H.news(won ? `${nm(car)} wins in arbitration: ${K.money(sal)} for next season. The front office smiled for the cameras. Mostly.` : `The arbitrator sides with the club: ${nm(car)} gets ${K.money(sal)}. "No hard feelings," says everyone, with hard feelings.`, "story", "priya"); }
    else { H.trust(0.5); H.news(`${nm(car)} and the club agree on ${K.money(sal)}, no hearing needed.`, "story", "priya"); }
    car.contract = contract({ club: car.club, years: 1, salary: sal, kind: "arb", inc: incentives(car, sal) }); signed(car);
  }
  function extAnswer(car, k, H) {
    const o = car.offers[0]; car.offers = null;
    const strOf = K.strIn(car);
    if (k === "no") { H.trust(-0.5); H.news(`${nm(car)} turns down an extension: "Let's see what the market says." Bold.`, "story", "marv"); renew(car, strOf); return; }
    let sal = o.salary; if (k === "haggle") { const ok = rng(`${car.seed}|ext|${car.year}`)() < 0.5; if (!ok) { H.news(`Extension talks between ${nm(car)} and the club break down over the last few dollars.`, "story", "marv"); H.trust(-0.5); renew(car, strOf); return; } sal = Math.round(sal * 1.1 / 50000) * 50000; }
    car.contract = contract({ club: car.club, years: o.years, salary: sal, bonus: o.bonus, inc: o.inc, role: o.role, kind: "ext", ntc: o.ntc }); signed(car);
    pay(car, o.bonus * 0.6, "Extension signing bonus (after taxes)"); trophy(car, "paid"); H.trust(1);
    H.news(`EXTENSION: ${nm(car)} signs for ${o.years} years and ${K.money(sal * o.years + o.bonus)}. "This is home."`, "big", "sunny");
  }
  // pick a free agency offer (index), or stay put with a one-year deal if nothing's chosen
  function faAnswer(car, i, H, trade) {
    const o = car.offers[i]; car.offers = null; if (!o) return;
    car.contract = contract({ club: o.club, years: o.years, salary: o.salary, bonus: o.bonus, inc: o.inc, role: o.role, kind: "fa", ntc: o.ntc, opt: o.opt }); signed(car);
    pay(car, o.bonus * 0.6, "Free agent signing bonus (after taxes)"); trophy(car, "fa");
    const moved = o.club !== car.club;
    H.news(`FREE AGENCY: ${nm(car)} signs with the ${K.teamFor({ club: o.club }, "MLB").full}: ${o.years} year${o.years > 1 ? "s" : ""}, ${K.money(o.salary * o.years + o.bonus)}.`, "big", "priya");
    if (moved) trade(car, o.club, "fa");
  }
  // performance bonuses, paid at the end of the season
  function incentivesPaid(car) {
    const c = car.contract; if (!c || !c.inc) return;
    for (const x of c.inc) {
      const hit = x.k === "hr" ? (car.season.byLevel.MLB?.hr || 0) >= x.n : x.k === "allstar" ? car.awards.some((a) => a.y === car.year && /^(AL|NL) All-Star/.test(a.name)) : car.awards.some((a) => a.y === car.year && /^(AL|NL) Most Valuable/.test(a.name));
      if (hit) { pay(car, x.pay * 0.63, `Bonus: ${x.t} (after taxes)`); K.news(car, `${nm(car)} earns a ${K.money(x.pay)} bonus for ${x.t.toLowerCase()}.`, "story", "priya"); }
    }
  }

  /* ---------- the scrapbook: every big moment, as a card you keep ---------- */
  // how you looked that day, in one short string, so an old card keeps its old haircut
  const LOOK = ["skin", "hair", "whiskers", "eyeBlack", "bat", "gloves", "cleats", "helmet", "profile"];
  const lookKey = (p) => LOOK.map((k) => (p.look[k] == null ? "" : p.look[k] === true ? "1" : p.look[k] === false ? "0" : p.look[k])).join("|");
  function lookFrom(key, now) {
    const v = typeof key === "string" ? key.split("|") : []; if (v.length !== LOOK.length) return now;
    return Object.assign({}, now, Object.fromEntries(LOOK.map((k, i) => [k, k === "skin" || k === "hair" ? +v[i] || 0 : k === "eyeBlack" ? v[i] === "1" : v[i] || null])));
  }
  // the rest of that day's picture, just as short: what you wore (sleeves, guards, stickers, high socks), your build, and the
  // club's two colors. Kept beside the look, so cards from before this still read the way they always did
  const WORN = ["sleeve", "guard", "stickers", "socks"];
  function fitKey(car) {
    const e = (car.inv && car.inv.eq) || {}, p = car.p, t = car.level === "COL" ? K && K.COL && K.COL[car.college] : root.DingersTeams && root.DingersTeams.byId[car.club];
    return [WORN.map((k) => (k === "socks" ? e[k] === "high" : e[k]) ? "1" : "0").join(""), p.height, p.build, p.stance, p.bats, (t && t.a) || "", (t && t.b) || ""].join("|");
  }
  // null for a card that never had one, or a damaged one: nobody guesses what you wore
  function fitFrom(key) {
    const m = typeof key === "string" && /^([01]{4})\|(\d{2})\|([a-z]+)\|([a-z]+)\|([LRS])\|(#[0-9a-f]{6})?\|(#[0-9a-f]{6})?$/i.exec(key); if (!m) return null;
    const wear = {}; WORN.forEach((k, i) => { if (m[1][i] === "1") wear[k] = k === "socks" ? "high" : "on"; });
    return { wear, height: +m[2], build: m[3], stance: m[4], bats: m[5], a: m[6] || null, b: m[7] || null };
  }
  function memory(car, id, o) {
    const B = car.book || (car.book = []);
    if (B.some((x) => x.id === id)) return null;
    const t = K && car.level ? K.teamFor(car, car.level) : {};
    const m = Object.assign({ id, y: car.year, age: car.age, n: car.n, level: car.level, team: t.full || "", name: car.p.name, num: car.p.num }, o);
    // Preserve the line as it stood at the milestone. Older saves keep their original memory text.
    if (car.career && car.mlb && /^(aim-[a-z]+|mvp[0-9]+|summer[0-9]+|.+radio|proHR|mlbHR|rafters|both[0-9]+|week|commit|draft|lv.+|callup|debut|allstarMLB|captain|champ[0-9]+|retire|hof)$/.test(id)) {
      const major = car.level === "MLB" && car.mlb.pa > 0;
      const line = major ? car.mlb : car.level === "COL" ? car.season.stats : car.career;
      m.card = { club:car.club, college:car.college, pos:car.p.pos, scope:major ? "MLB" : car.level === "COL" ? "College" : "Career",
        h:line.h, ab:line.ab, hr:line.hr, rbi:line.rbi, lk:lookKey(car.p) };
    }
    if (m.card && !m.card.fit) m.card.fit = fitKey(car);
    if(m.card && o.throughAtBat) Object.assign(m.card,o.throughAtBat);
    delete m.throughAtBat;
    B.push(m);
    // a full book gives up its oldest ad shoots and radio clips first, then its oldest season pages: never the draft, the debut or a trophy
    while (B.length > 80) {
      let i = B.findIndex((x) => /^campaign|radio$/.test(x.id)); if (i < 0) i = B.findIndex((x) => x.kind === "season"); if (i < 0) i = B.findIndex((x) => !x.gold && !/^aim-/.test(x.id) && !/^(commit|draft|callup|debut|proHR|proHit|mlbHR)$/.test(x.id));
      if (i < 0) i = B.findIndex(x => !/^aim-/.test(x.id));
      B.splice(Math.max(0, i), 1);
    }
    return m;
  }

  /* ---------- trophies: the first 22 live in career-story.js; the rest are here ---------- */
  const MORE_TROPHIES = [
    ["lvA", "Single-A", "Reach Single-A"], ["lvAp", "High-A", "Reach High-A"], ["lvAA", "Double-A", "Reach Double-A"], ["lvAAA", "Triple-A", "Reach Triple-A"],
    ["skip", "Leapfrog", "Skip a level"], ["bounce", "Bounce back", "Win back a level after a demotion"], ["mlbHit", "First big league hit", "Get a hit in the majors"], ["mlbHR", "First big league homer", "Go deep in the majors"],
    ["mlbSlam", "Big league slam", "A grand slam in the majors"], ["mlbWalkoff", "Big league walk-off", "End a major league game"], ["allstarMLB", "Midsummer", "Make the big league All-Star team"],
    ["royMLB", "Big league Rookie of the Year", "Win it in the majors"], ["mvpMLB", "Most Valuable Player", "Win a big league MVP"], ["batTitle", "Batting champion", "Lead your league in average"],
    ["hrTitle", "Home run king", "Lead your league in homers"], ["rbiTitle", "RBI leader", "Lead your league in RBI"], ["october", "October", "Play in the postseason"], ["postHit", "October hit", "Get a postseason hit"],
    ["postHR", "October homer", "Homer in the postseason"], ["champ", "Champion", "Win the World Series"], ["psMVP", "Series MVP", "World Series MVP"], ["hits500", "500 hits", "500 big league hits"],
    ["hits1000", "1,000 hits", "1,000 big league hits"], ["hr100", "100 homers", "100 big league homers"], ["hr200", "200 homers", "200 big league homers"], ["decade", "Ten seasons", "Ten pro seasons"],
    ["traded", "Traded", "Change organizations in a trade"], ["fa", "Free agent", "Sign as a free agent"], ["paid", "Paid", "Sign a contract extension"],
    ["donor", "Hometown hero", "Renovate your college's field"], ["rivalHR", "Took him deep", "Homer off your rival pitcher"], ["rival10", "Owned the matchup", "Ten hits off your rival pitcher"],
    ["streak20", "Twenty straight", "Hit in 20 straight featured games"], ["daily", "Daily grind", "Complete 10 daily goals"], ["sweep", "Clean sweep", "All three daily goals in a day"],
    ["mattress", "Sleep is a skill", "Replace the minor league mattress"], ["kid", "Fan for life", "Make a young fan's day, twice"], ["million", "Millionaire", "Have $1 million in the bank"],
    ["farewell", "Farewell tour", "Retire"], ["hof", "Hall of Famer", "Get voted into the Hall of Fame"],
    ["comeback", "The comeback", "Back to the majors on a minor league deal"], ["captain", "Captain", "Wear the C for your club"], ["mentor", "Mentor", "A prospect you mentored reaches the majors"], ["wallcatch", "Over the wall and back", "Take extra bases away with a leap at the wall"], ["glove", "Glove of the Year", "Win it at your position"], ["wheels", "Wheels", "Steal ten bases on your own call"], ["mile", "Round number", "Reach a milestone in the majors"], ["legacy", "Legacy", "Build something that outlasts the career"],
  ];
  if (ST && !ST.TROPHIES.some((t) => t[0] === MORE_TROPHIES[0][0])) ST.TROPHIES.push(...MORE_TROPHIES);
  function trophy(car, id) { if (K) K.trophy(car, id); }

  /* ---------- the Hall of Fame: a transparent score ---------- */
  // Keep historical and current Hall ballots on the same scoring rules.
  function hof(car) {
    const m = car.mlb || K.blank(), o = K.slash(m), yrs = car.svc || 0, aw = car.awards || [];
    const cnt = (re) => aw.filter((a) => re.test(a.name)).length;
    const parts = [
      ["Longevity", Math.min(30, yrs * 2), `${yrs} big league season${yrs === 1 ? "" : "s"}`],
      // a long career at a so-so bat no longer walks in: below an .840 OPS, the rate costs points
      ["Production", Math.round(clamp(m.h / 75 + m.hr / 16 + (m.pa >= 1500 ? (o.ops - 0.84) * 130 : 0), 0, 50)), K.tidy(`${m.h.toLocaleString("en-US")} hits, ${m.hr} homers, ${K.f3(o.ops)} OPS in the majors`)],
      ["Awards", Math.min(45, cnt(/^(AL|NL) Most Valuable Player/) * 12 + cnt(/^(AL|NL) All-Star/) * 2 + cnt(/^(AL|NL) Rookie of the Year/) * 4 + cnt(/batting champion/i) * 5 + cnt(/home run leader/i) * 4 + cnt(/RBI leader/i) * 3 + cnt(/World Series MVP/) * 5), `${aw.filter((a) => /^(AL|NL) |World Series/.test(a.name)).length} big league awards`],
      ["Championships", Math.min(12, (car.titles || 0) * 3), `${car.titles || 0} title${car.titles === 1 ? "" : "s"}`],
      ["Milestones", (m.h >= 2000 ? 8 : m.h >= 1500 ? 4 : 0) + (m.hr >= 350 ? 8 : m.hr >= 250 ? 4 : 0), "2,000 hits and 350 homers count most"],
      ["Records", Math.min(8, ((car.pr && car.pr.hrSeason >= 35) ? 4 : 0) + (car.trophies.cycle ? 2 : 0) + (car.trophies.streak20 ? 2 : 0)), "Big seasons, the cycle, long streaks"],
      ["Leadership and reputation", Math.round(clamp((dev(car, "lead") - 50) / 3 + (car.captain || 0) * 0.8 + car.chem * 0.5 + (car.flags.scholar ? 2 : 0) + (car.flags.field ? 1 : 0) + (car.legacy || []).length, 0, 12)), "Captain years, the clubhouse, what you gave back"],
    ];
    const score = parts.reduce((a, p) => a + p[1], 0);
    return { score, parts, need: 100, eligible: yrs >= 10, inducted: yrs >= 10 && score >= 100, first: score >= 125 };
  }
  // the vote: 75% gets you in, up to ten winters on the ballot. Only an overwhelming case goes in on the first
  // ballot; a good one climbs for a few years; a borderline one may run out of time; under 5% drops off
  function ballot(car, h) {
    const b = Object.assign({}, h, { ballot: [] });
    if (!h.eligible) return Object.assign(b, { inducted: false, first: false });
    const r = rng(`${car.seed}|ballot`), s = h.score;
    let pct = s >= 125 ? 80 + Math.min(19, (s - 125) * 0.6) + r() * 2 : s >= 100 ? 48 + (s - 100) * 1.0 + r() * 6 : s >= 80 ? 20 + (s - 80) * 1.4 + r() * 5 : Math.max(1, s * 0.3 + r() * 3);
    const climb = s >= 100 ? 2 : s >= 80 ? 1 : 0.3;
    for (let y = 0; y < 10; y++) {
      pct = clamp(Math.round(pct * 10) / 10, 0, 99.6); b.ballot.push({ y: car.year + 5 + y, pct });
      if (pct >= 75 || pct < 5) break;
      pct += climb + r() * (climb * 2);
    }
    const last = b.ballot[b.ballot.length - 1].pct;
    b.inducted = last >= 75; b.first = b.inducted && b.ballot.length === 1;
    return b;
  }
  // the Hall of Fame tracker: your score if you retired today, and what would get you in
  function hofPath(car) {
    const h = hof(car), m = car.mlb || K.blank(), yrs = car.svc || 0, tips = [];
    if (yrs < 10) tips.push(`${10 - yrs} more big league season${10 - yrs === 1 ? "" : "s"} to be eligible`);
    const gap = 100 - h.score;
    if (gap > 0) {
      if (yrs < 15) tips.push(`each full season adds 2 for longevity (${Math.min(30, yrs * 2)} of 30 so far)`);
      if (m.h < 2000) tips.push(m.h < 1500 ? `${(1500 - m.h).toLocaleString("en-US")} more ${m.h === 1499 ? "hit reaches" : "hits reach"} 1,500 (+4)` : `${2000 - m.h} more ${m.h === 1999 ? "hit reaches" : "hits reach"} 2,000 (+4 more)`);
      if (m.hr < 350) tips.push(m.hr < 250 ? `${250 - m.hr} more homers reaches 250 (+4)` : `${350 - m.hr} more homers reaches 350 (+4 more)`);
      tips.push("an MVP is worth 12, an All-Star team 2, a title 3");
      if (!(car.pr && car.pr.hrSeason >= 35)) tips.push("a 35-homer season adds 4");
    }
    return { score: h.score, need: 100, parts: h.parts, eligible: h.eligible, tips: tips.slice(0, 4) };
  }

  const api = { apart, lookKey, lookFrom, fitKey, fitFrom, voice, clauses, optAnswer, loyal, renewal, BIG, bind, skillTree, learn, DEV, STAND, dev, devAll, grow, devOverall, standing, market, word, relWord, pv, fanMove, people, meetPros, rel, mentorCheck, mentorWork, mentorWinter, aceStep, aceAB, ARM_MIX, REPORTERS, cover, beats, edition, cleanFeed, post, react, feedAct, GOALS, dayKey, daily, reroll, dailyTick, tx, pay, SHOP, CATS, canBuy, buy, equip, owned, CAMPAIGNS, BRANDS, sponsorOffer, sponsorAnswer, sponsorSeason, MIN, role, compete, worth, winter, arbAnswer, extAnswer, faAnswer, incentivesPaid, contract, memory, MORE_TROPHIES, hof, ballot, hofPath, lvIdx };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersCareerLife = api;
})(typeof self !== "undefined" ? self : this);
