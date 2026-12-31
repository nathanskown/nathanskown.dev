/* Dingers: what kind of evening it is. Seven looks for the sky and the light, picked from the game itself so a reload or a
   replay shows the same one. Paint only: nothing here is read by the rules, and the dark batter's eye, the ball, its trail
   and the zone keep their own colours, so a pitch is as easy to see on any of them.

   gold  the sun is still up and low (fades as the innings pass)    blue  the deep blue just after it sets
   stars how many show                                              cloud less or more of it
   key, fill, sky, gnd  multiply the park's own lights              fog, thick  tint and weight of the air
   hz  the glow behind the stands, and how much of it takes over      haze  the passing clouds: how much, and never less than
   land  how bright the ground beyond the park is                   dir  where the main light falls from */
(function (root) {
  "use strict";
  const LOOKS = {
    night:  { t: "Night game", gold: 0, blue: 0, stars: 1, cloud: 0, key: [1, 1, 1], fill: [1, 1, 1], sky: [1, 1, 1], gnd: [1, 1, 1], fog: [0, 0, 0], thick: 1, land: 1, hz: null, haze: null },
    clear:  { t: "Clear night", gold: 0, blue: .35, stars: 2.2, cloud: -.34, key: [1.02, 1.02, 1.03], fill: [.95, 1.02, 1.1], sky: [.94, 1, 1.12], gnd: [1, 1, 1], fog: [-.004, -.002, .004], thick: .72, land: 1, hz: [.012, .03, .075, .92], haze: [.15, 0] },
    golden: { t: "Golden hour", gold: 1, blue: 0, stars: 0, cloud: -.05, key: [1.17, 1.01, .80], fill: [1.08, .92, .84], sky: [1.95, 1.45, 1.12], gnd: [1.35, 1.15, .95], fog: [.10, .05, .015], thick: .72, land: 5, hz: [.50, .27, .12, .75], haze: [.5, 0], dir: [.66, -.62, -.24] },
    blue:   { t: "Blue hour", gold: 0, blue: 1, stars: .55, cloud: -.1, key: [.99, 1, 1.04], fill: [.86, 1.05, 1.3], sky: [.95, 1.3, 1.6], gnd: [.95, 1, 1.12], fog: [.002, .018, .045], thick: .9, land: 2.3, hz: [.06, .15, .27, .9], haze: [.35, 0] },
    cloudy: { t: "Cloudy evening", gold: 0, blue: 0, stars: 0, cloud: .62, key: [.95, .97, 1], fill: [1.06, 1.06, 1.04], sky: [1.35, 1.3, 1.18], gnd: [1.05, 1.05, 1.05], fog: [.012, .012, .012], thick: 1, land: 1.7, hz: [.105, .11, .118, .9], haze: [.3, .7] },
    humid:  { t: "Humid summer night", gold: .3, blue: 0, stars: .3, cloud: .12, key: [1.05, 1, .9], fill: [1.02, 1, .95], sky: [1.3, 1.13, .98], gnd: [1.12, 1.05, .95], fog: [.012, .004, -.012], thick: 1.12, land: 2, hz: [.27, .165, .085, .8], haze: [.6, .3] },
    crisp:  { t: "Crisp October night", gold: 0, blue: .55, stars: 1.9, cloud: -.2, key: [1.04, 1, .96], fill: [.92, 1.02, 1.18], sky: [.95, 1.02, 1.2], gnd: [1.06, .98, .9], fog: [.012, .006, .012], thick: .62, land: 1.4, hz: [.13, .035, .05, .75], haze: [.12, 0] },
  };
  // which looks suit a park; the rest of the draw is open to all
  const HOME = { prairie: "golden", harbor: "blue", mill: "cloudy", canyon: "clear", ivy: "golden", bay: "blue", railyard: "humid", lakeside: "clear" };
  const DECK = ["golden", "golden", "blue", "blue", "clear", "cloudy", "humid", "night"];
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return (h ^ (h >>> 13)) >>> 0; };
  function pick(key, park, o) {
    const h = hash(key), n = h % 100;
    if (o && o.october) return n < 62 ? "crisp" : n < 80 ? "clear" : n < 92 ? "blue" : "cloudy";
    const own = HOME[park];
    if (own && n < 22) return own;
    const look = DECK[(h >>> 8) % DECK.length];
    return look === "humid" && o && o.month && (o.month < 6 || o.month > 8) ? "clear" : look; // muggy nights come in summer
  }
  const api = { LOOKS, pick };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DingersEvening = api;
})(typeof self !== "undefined" ? self : this);
