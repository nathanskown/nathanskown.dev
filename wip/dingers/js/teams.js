/* Dingers: the 30 clubs, for the uniform picker. Real club colours, jersey wordmarks and cap letters in generic lettering; no logo artwork is drawn.
   a = primary, b = secondary, pin = home pinstripes. "home" is the white or cream home jersey tint. */
(function (root) {
  "use strict";
  // home: the word across the home jersey (blank where the real one carries only a logo); road: across the road greys;
  // style: "s" a flowing script, "b" straight block capitals; cap: the cap's letters (blank where the cap carries a logo);
  // wall: the home park's outfield wall; ivy: Wrigley's vines; hr: how the park celebrates a home-team homer
  // (fireworks; Kauffman's fountains; a big apple rising in center at Citi Field; Wrigley sets off none). Lettering is generic type in the club's style, never logo art.
  const T = [
    ["ARI", "Arizona", "Diamondbacks", "#A71930", "#1C1C1C", { home: "#f3efe6", hw: "D-backs", rw: "Arizona", st: "b", cap: "A", wall: "#1d4a33" }],
    ["ATL", "Atlanta", "Braves", "#13274F", "#CE1141", { hw: "Braves", rw: "Atlanta", st: "s", cap: "A", wall: "#123020" }],
    ["BAL", "Baltimore", "Orioles", "#DF4601", "#1C1C1C", { hw: "Orioles", rw: "Baltimore", st: "s", cap: "", wall: "#123a25" }],
    ["BOS", "Boston", "Red Sox", "#BD3039", "#0C2340", { hw: "Red Sox", rw: "Boston", st: "b", cap: "B", wall: "#1f5434" }],
    ["CHC", "Chicago", "Cubs", "#0E3386", "#CC3433", { pin: true, hw: "", rw: "Chicago", st: "b", cap: "C", hr: "quiet", wall: "#2c5a1c", ivy: true }],
    ["CWS", "Chicago", "White Sox", "#27251F", "#C4CED4", { pin: true, hw: "Sox", rw: "Chicago", st: "b", cap: "Sox", wall: "#14301f" }],
    ["CIN", "Cincinnati", "Reds", "#C6011F", "#1C1C1C", { hw: "Reds", rw: "Cincinnati", st: "b", cap: "C", wall: "#163a26" }],
    ["CLE", "Cleveland", "Guardians", "#00385D", "#E50022", { hw: "Guardians", rw: "Cleveland", st: "s", cap: "C", wall: "#173a2a" }],
    ["COL", "Colorado", "Rockies", "#333366", "#C4CED4", { pin: true, hw: "Rockies", rw: "Colorado", st: "b", cap: "CR", wall: "#1a3d2a" }],
    ["DET", "Detroit", "Tigers", "#0C2340", "#FA4616", { hw: "D", rw: "Detroit", st: "o", cap: "D", wall: "#143826" }],
    ["HOU", "Houston", "Astros", "#002D62", "#EB6E1F", { hw: "Astros", rw: "Houston", st: "s", cap: "H", wall: "#163a28" }],
    ["KC", "Kansas City", "Royals", "#004687", "#BD9B60", { hw: "Royals", rw: "Kansas City", st: "s", cap: "KC", hr: "fountain", wall: "#183c2a" }],
    ["LAA", "Los Angeles", "Angels", "#BA0021", "#003263", { hw: "Angels", rw: "Angels", st: "b", cap: "A", wall: "#173a28" }],
    ["LAD", "Los Angeles", "Dodgers", "#005A9C", "#EF3E42", { hw: "Dodgers", rw: "Los Angeles", st: "s", cap: "LA", wall: "#1d4778" }],
    ["MIA", "Miami", "Marlins", "#00A3E0", "#EF3340", { hw: "Marlins", rw: "Miami", st: "b", cap: "M", wall: "#16324f" }],
    ["MIL", "Milwaukee", "Brewers", "#12284B", "#FFC52F", { hw: "Brewers", rw: "Milwaukee", st: "s", cap: "M", wall: "#173a28" }],
    ["MIN", "Minnesota", "Twins", "#002B5C", "#D31145", { pin: true, hw: "Twins", rw: "Minnesota", st: "s", cap: "TC", wall: "#163829" }],
    ["NYM", "New York", "Mets", "#002D72", "#FF5910", { pin: true, hw: "Mets", rw: "New York", st: "s", cap: "NY", hr: "apple", wall: "#1b2a40" }],
    ["NYY", "New York", "Yankees", "#0C2340", "#C4CED3", { pin: true, hw: "", rw: "New York", st: "b", cap: "NY", wall: "#16243a" }],
    ["ATH", "", "Athletics", "#003831", "#EFB21E", { home: "#f3ecd8", hw: "Athletics", rw: "Athletics", st: "s", cap: "A", wall: "#133a2a" }],
    ["PHI", "Philadelphia", "Phillies", "#E81828", "#002D72", { pin: true, hw: "Phillies", rw: "Phillies", st: "s", cap: "P", wall: "#173a28" }],
    ["PIT", "Pittsburgh", "Pirates", "#27251F", "#FDB827", { hw: "Pirates", rw: "Pittsburgh", st: "b", cap: "P", wall: "#1a2a1e" }],
    ["SD", "San Diego", "Padres", "#2F241D", "#FFC425", { pin: true, hw: "Padres", rw: "San Diego", st: "s", cap: "SD", wall: "#1a2b3a" }],
    ["SF", "San Francisco", "Giants", "#FD5A1E", "#27251F", { home: "#f3ecdc", hw: "Giants", rw: "San Francisco", st: "b", cap: "SF", wall: "#5a2f22" }],
    ["SEA", "Seattle", "Mariners", "#0C2C56", "#005C5C", { hw: "Mariners", rw: "Seattle", st: "b", cap: "S", wall: "#143a2c" }],
    ["STL", "St. Louis", "Cardinals", "#C41E3A", "#0C2340", { hw: "Cardinals", rw: "St. Louis", st: "s", cap: "STL", wall: "#173a28" }],
    ["TB", "Tampa Bay", "Rays", "#092C5C", "#8FBCE6", { hw: "Rays", rw: "Tampa Bay", st: "b", cap: "TB", wall: "#18324e" }],
    ["TEX", "Texas", "Rangers", "#003278", "#C0111F", { hw: "Rangers", rw: "Texas", st: "s", cap: "T", wall: "#173a28" }],
    ["TOR", "Toronto", "Blue Jays", "#134A8E", "#1D2D5C", { hw: "Blue Jays", rw: "Toronto", st: "s", cap: "", wall: "#173048" }],
    ["WSH", "Washington", "Nationals", "#AB0003", "#14225A", { hw: "Nationals", rw: "Washington", st: "s", cap: "W", wall: "#173a28" }],
  ];
  const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const TEAMS = T.map(([id, city, name, a, b, o]) => ({ id, city, name, a, b, pin: !!o.pin, home: o.home || "#f4f2ec", hw: o.hw, rw: o.rw, st: o.st, cap: o.cap, wall: o.wall, ivy: !!o.ivy, hr: o.hr || "fireworks" }));
  // the house club, for players who'd rather not pick
  TEAMS.unshift({ id: "DGR", city: "", name: "Dingers", a: "#1b2f6b", b: "#ffb000", pin: false, home: "#f4f2ec", hw: "Dingers", rw: "Dingers", st: "s", cap: "D", wall: "#0d3321", house: true });
  const byId = Object.fromEntries(TEAMS.map((t) => [t.id, t]));
  // a fixed opponent for each at-bat: same for everyone that day, never your own club
  function opponent(mine, seed) {
    const pool = TEAMS.filter((t) => !t.house && t.id !== mine);
    let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return pool[(h >>> 0) % pool.length];
  }
  root.DingersTeams = { TEAMS, byId, hex, opponent };
})(self);
