/* Dingers: the 30 clubs, for the uniform picker. Colours approximate each club's palette; no logos are used.
   a = primary, b = secondary, pin = home pinstripes. "home" is the white or cream home jersey tint. */
(function (root) {
  "use strict";
  const T = [
    ["ARI", "Arizona", "Diamondbacks", "#A71930", "#1C1C1C", { home: "#f3efe6" }],
    ["ATL", "Atlanta", "Braves", "#13274F", "#CE1141"],
    ["BAL", "Baltimore", "Orioles", "#DF4601", "#1C1C1C"],
    ["BOS", "Boston", "Red Sox", "#BD3039", "#0C2340"],
    ["CHC", "Chicago", "Cubs", "#0E3386", "#CC3433", { pin: true }],
    ["CWS", "Chicago", "White Sox", "#27251F", "#C4CED4", { pin: true }],
    ["CIN", "Cincinnati", "Reds", "#C6011F", "#1C1C1C"],
    ["CLE", "Cleveland", "Guardians", "#00385D", "#E50022"],
    ["COL", "Colorado", "Rockies", "#333366", "#C4CED4", { pin: true }],
    ["DET", "Detroit", "Tigers", "#0C2340", "#FA4616"],
    ["HOU", "Houston", "Astros", "#002D62", "#EB6E1F"],
    ["KC", "Kansas City", "Royals", "#004687", "#BD9B60"],
    ["LAA", "Los Angeles", "Angels", "#BA0021", "#003263"],
    ["LAD", "Los Angeles", "Dodgers", "#005A9C", "#EF3E42"],
    ["MIA", "Miami", "Marlins", "#00A3E0", "#EF3340"],
    ["MIL", "Milwaukee", "Brewers", "#12284B", "#FFC52F"],
    ["MIN", "Minnesota", "Twins", "#002B5C", "#D31145", { pin: true }],
    ["NYM", "New York", "Mets", "#002D72", "#FF5910", { pin: true }],
    ["NYY", "New York", "Yankees", "#0C2340", "#C4CED3", { pin: true }],
    ["ATH", "", "Athletics", "#003831", "#EFB21E", { home: "#f3ecd8" }],
    ["PHI", "Philadelphia", "Phillies", "#E81828", "#002D72", { pin: true }],
    ["PIT", "Pittsburgh", "Pirates", "#27251F", "#FDB827"],
    ["SD", "San Diego", "Padres", "#2F241D", "#FFC425"],
    ["SF", "San Francisco", "Giants", "#FD5A1E", "#27251F", { home: "#f3ecdc" }],
    ["SEA", "Seattle", "Mariners", "#0C2C56", "#005C5C"],
    ["STL", "St. Louis", "Cardinals", "#C41E3A", "#0C2340"],
    ["TB", "Tampa Bay", "Rays", "#092C5C", "#8FBCE6"],
    ["TEX", "Texas", "Rangers", "#003278", "#C0111F"],
    ["TOR", "Toronto", "Blue Jays", "#134A8E", "#1D2D5C"],
    ["WSH", "Washington", "Nationals", "#AB0003", "#14225A"],
  ];
  const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const TEAMS = T.map(([id, city, name, a, b, o]) => ({ id, city, name, a, b, pin: !!(o && o.pin), home: (o && o.home) || "#f4f2ec" }));
  // the house club, for players who'd rather not pick
  TEAMS.unshift({ id: "DGR", city: "", name: "Dingers", a: "#1b2f6b", b: "#ffb000", pin: false, home: "#f4f2ec", house: true });
  const byId = Object.fromEntries(TEAMS.map((t) => [t.id, t]));
  // a fixed opponent for each at-bat: same for everyone that day, never your own club
  function opponent(mine, seed) {
    const pool = TEAMS.filter((t) => !t.house && t.id !== mine);
    let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return pool[(h >>> 0) % pool.length];
  }
  root.DingersTeams = { TEAMS, byId, hex, opponent };
})(self);
