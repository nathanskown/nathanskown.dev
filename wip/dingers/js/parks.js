/* Dingers: the ballparks. Made-up parks (names, skylines and signs are invented), each built on a shape real parks
   use: a short porch, a tall wall in left, a deep alley, thin mountain air. One park a day, the same for everyone,
   picked from the day alone (rules v4, from SURPRISE_FROM), so the park changes the game, not just the paint.

   Distances are feet from home plate along the foul lines and alleys; heights are feet of wall. Angles are field
   angles: -45 the left-field line, 0 dead center, +45 the right-field line. A left-handed batter's pull side is right
   field, so the sim turns its spray (negative = pull) into a field angle before it asks for the wall.

   Each park: id, name, city line, dims [LF, LCF, CF, RCF, RF] at [-45, -22.5, 0, 22.5, 45], wall heights at the
   same angles, carry (1.00 at sea level; thin air carries farther), a one-line note the home screen can show,
   and the scenery world.js can build beyond the wall (kinds it can draw from boxes, cylinders and its skyline code). */
(function (root) {
  "use strict";
  const ANG = [-45, -22.5, 0, 22.5, 45];
  const PARKS = [
    { id: "prairie", capacity: 38700, name: "Prairie Field", city: "Middle of the map", dims: [330, 375, 400, 375, 330], hgt: [10, 10, 10, 10, 10], carry: 1,
      note: "A neutral park, no tricks: 330 feet down the lines, 400 to center.", wall: "#173a26",
      scenery: [{ kind: "skyline", towers: 14, height: [60, 160] }, { kind: "grainElevator", at: 30, dist: 620 }] },
    { id: "harbor", capacity: 41600, name: "Harborview Park", city: "On the water", dims: [331, 374, 404, 382, 314], hgt: [8, 8, 8, 8, 8], carry: 1,
      note: "Short porch in right, 314 feet. Lefties, pull it.", wall: "#12324a",
      scenery: [{ kind: "cranes", count: 3, from: 15, to: 45, dist: 700 }, { kind: "lighthouse", at: 40, dist: 900 }, { kind: "water", from: 5, to: 50 }] },
    { id: "mill", capacity: 35250, name: "Old Mill Field", city: "Brick and smokestacks", dims: [310, 379, 390, 380, 302], hgt: [37, 37, 17, 5, 3], carry: 1,
      note: "A 37-foot wall in left: liners that leave other parks bang off it for doubles.", wall: "#1f5434",
      scenery: [{ kind: "smokestacks", count: 2, at: -15, dist: 650 }, { kind: "railBridge", from: -40, to: -5, dist: 560 }, { kind: "brickRow", from: 10, to: 45, dist: 520 }] },
    { id: "canyon", capacity: 49800, name: "Canyon Ballpark", city: "A mile up", dims: [347, 390, 415, 375, 350], hgt: [8, 8, 8, 14, 14], carry: 1.05,
      note: "A mile up: the ball carries 5% farther, but the fences are deep.", wall: "#2b3a2a",
      scenery: [{ kind: "mountains", from: -60, to: 60, dist: 4000 }, { kind: "pines", from: -10, to: 10, dist: 440 }] },
    { id: "ivy", capacity: 40750, name: "Ivy Corner Park", city: "A neighborhood park", dims: [355, 368, 400, 368, 353], hgt: [11.5, 11.5, 11.5, 11.5, 11.5], carry: 1,
      note: "Ivy on brick, 11 and a half feet all the way around.", wall: "#2c5a1c", ivy: true,
      scenery: [{ kind: "rooftopStands", from: -45, to: -15, dist: 480 }, { kind: "rooftopStands", from: 15, to: 45, dist: 480 }, { kind: "scoreboardManual", at: 0 }] },
    { id: "bay", capacity: 42500, name: "Bayfront Yard", city: "Wind off the bay", dims: [339, 364, 399, 421, 309], hgt: [8, 8, 8, 8, 25], carry: 0.98,
      note: "Triples alley in right-center, 421 feet, and a 25-foot wall at 309 in right.", wall: "#16302a",
      scenery: [{ kind: "water", from: 20, to: 60 }, { kind: "boats", count: 6, from: 25, to: 55 }, { kind: "bridge", from: -30, to: 10, dist: 2500 }] },
    { id: "railyard", capacity: 37100, name: "Railyard Stadium", city: "Downtown", dims: [315, 362, 409, 373, 326], hgt: [19, 19, 10, 7, 7], carry: 1,
      note: "315 to left with a 19-foot wall and a train running along the top.", wall: "#1e2f3d",
      scenery: [{ kind: "train", from: -45, to: -10, onWall: true }, { kind: "skyline", towers: 22, height: [120, 420] }, { kind: "warehouse", from: -45, to: -20, dist: 420 }] },
    { id: "lakeside", capacity: 45900, name: "Lakeside Grounds", city: "Lake breeze", dims: [335, 375, 405, 375, 325], hgt: [8, 8, 8, 8, 8], carry: 0.99,
      note: "A breeze off the lake knocks fly balls down a little.", wall: "#14301f",
      scenery: [{ kind: "water", from: -60, to: 60, dist: 900 }, { kind: "boats", count: 4, from: -30, to: 30 }, { kind: "pier", at: -25, dist: 760 }] },
  ];
  const byId = Object.fromEntries(PARKS.map((p) => [p.id, p]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // smooth between the five points (cosine ease, so the wall has no corners where it doesn't want them)
  function interp(arr, a) {
    a = clamp(a, -45, 45);
    let i = 0; while (i < ANG.length - 2 && a > ANG[i + 1]) i++;
    const t = (a - ANG[i]) / (ANG[i + 1] - ANG[i]), e = (1 - Math.cos(Math.PI * t)) / 2;
    return arr[i] + (arr[i + 1] - arr[i]) * e;
  }
  const wall = (park, a) => interp((byId[park] || PARKS[0]).dims, a);
  const height = (park, a) => interp((byId[park] || PARKS[0]).hgt, a);
  // the distance a ball must carry to clear the wall at this angle: a taller wall needs more. A line drive (low launch)
  // is still climbing or flat at the wall, so the wall's height costs it more than a high fly coming down steeply.
  // The game's carry was tuned on a plain 330-365-400 wall, a little shorter than a real park's alleys, so the rules
  // read each park at SIM_SCALE of its real size. The screen and the distance markers show the real feet.
  const SIM_SCALE = 0.99;
  const simWall = (park, a) => wall(park, a) * SIM_SCALE;
  function clearDist(park, a, la) {
    const h = height(park, a), extra = Math.max(0, h - 8);
    return simWall(park, a) + extra * (la < 24 ? 1.2 : la < 32 ? 0.7 : 0.4);
  }
  // distance markers for world.js: the foul lines, the alleys and center
  function markers(park) { return ANG.map((a) => [a, Math.round(wall(park, a))]); }
  // the day's park, from the day alone: every park once in each run of eight days, shuffled, never the same park two
  // days running (its own random stream, so nothing else about the day changes)
  const START = Date.UTC(2026, 11, 17); // SURPRISE_FROM in sim.js
  function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function cycle(c) {
    const r = mulberry(0x9e3779b9 ^ Math.imul(c + 1, 2654435761)), d = PARKS.map((p, i) => i);
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }
  function forDay(key) {
    const [y, m, dd] = key.split("-").map(Number), n = Math.max(0, Math.round((Date.UTC(y, m - 1, dd) - START) / 864e5));
    const N = PARKS.length, c = Math.floor(n / N), d = cycle(c);
    if (c > 0 && d[0] === cycle(c - 1)[N - 1]) [d[0], d[1]] = [d[1], d[0]]; // no repeat across the seam
    return PARKS[d[n - c * N]].id;
  }
  const api = { PARKS, byId, wall, simWall, height, clearDist, markers, forDay, SIM_SCALE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersParks = api;
})(typeof self !== "undefined" ? self : this);
