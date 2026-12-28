/* Dingers: what a sponsor is. career-life.js decides who calls and what they pay; this file says what each company makes,
   what it expects of you, and what happens when you keep your word or don't. Colors, copy and gear names are here for
   whoever draws the ads. Every company is made up. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js");
  const CATS = { bat: "Bats", gloves: "Batting gloves", cleats: "Cleats", apparel: "Apparel", drink: "Drinks", snack: "Snacks", training: "Training equipment", food: "Local restaurants", auto: "Cars", tech: "Technology", home: "Around the house", media: "Media" };
  // [category, main color, second color, what they're like, what they stand for, the line on the poster, what you owe them]
  const M = {
    pizza: ["food", "#b3261e", "#ffe2a8", "loud and generous", "feeding everybody", "Two slices is a serving. Three is a friend.", "hits"], seeds: ["snack", "#6b4a1f", "#f2c14e", "folksy", "patience", "Spit responsibly.", "games"], motors: ["auto", "#1f4e8c", "#f4f4f4", "a handshake business", "showing up", "Dusty Ray is in the lot right now.", "games"],
    grocer: ["home", "#2e7d32", "#fff3d6", "neighborly", "being around", "Fresh is a verb here.", "fans"], sluggr: ["bat", "#7a3e12", "#f7e3c0", "exacting craftspeople", "good wood", "You'll know when it rings.", "hr"], hydro: ["drink", "#0077b6", "#caffbf", "relentless", "the ninth inning", "Thunder in. Thunder out.", "games"],
    ironclad: ["gloves", "#30343b", "#d9a441", "blunt", "grip", "Hold on.", "hits"], stride: ["cleats", "#111111", "#e4ff1a", "global and impatient", "being first", "Go before you're ready.", "fans"],
    waffle: ["food", "#c77d1e", "#fff1cf", "cheerful", "breakfast at any hour", "Flip it like you mean it.", "chem"], press: ["home", "#24523b", "#f4ecd8", "quiet", "getting it right", "Ink dries. Memories don't.", "trust"], fix: ["home", "#d1495b", "#f0f0f0", "scrappy", "getting there", "Two wheels, no excuses.", "sb"], lumber: ["home", "#8a5a33", "#ffe8c7", "plainspoken", "things that last", "Measure twice. Swing once.", "hr"],
    stitch: ["apparel", "#5b2a86", "#ffd9ec", "flashy", "being seen", "Wear it like you won.", "fans"], mug: ["drink", "#4a2c1a", "#f6d9b0", "early risers", "the first one in", "Up before the grounds crew.", "games"], glaze: ["home", "#a8573a", "#f3e6d8", "gentle", "small imperfections", "Hand called.", "bb"], radio: ["media", "#264653", "#e9c46a", "chatty", "local voices", "Lean on the fence.", "chem"],
    atlas: ["apparel", "#22355b", "#e8e2d0", "curious", "the long way round", "Every road has a third-base side.", "sb"], beam: ["tech", "#3a2fb0", "#b7f0ff", "obsessive", "volume", "Turn the park up.", "fans"], frame: ["tech", "#0f5c63", "#e6fffb", "precise", "seeing it early", "See the seams.", "bb"], forge: ["training", "#8c1c13", "#f1f1f1", "intense", "one more", "The last rep is the first one.", "hits"],
    cereal: ["snack", "#e07a1f", "#2b3a67", "silly", "mornings", "Part of a complete inning.", "fans"], tires: ["auto", "#2f2f2f", "#f2b705", "dependable", "miles", "We'll get you to the next series.", "games"], watch: ["apparel", "#1b2a41", "#c9b27c", "reserved", "doing it on time", "It's later than they think.", "trust"], shades: ["apparel", "#c94f0a", "#14213d", "sunny", "looking up", "Lose nothing in the sun.", "hits"], rides: ["auto", "#00695c", "#ffecb3", "playful", "the road trip", "Keys are in it.", "chem"],
  };
  // twelve more, to fill the shelves the first twenty-five left bare: [id, name, kind, marketability, level, pay, who they like, ...M]
  const NEW = [
    ["ashco", "Pine Tar Alley", "Local bat shop", 12, 1, 3000, "contact", ["bat", "#5a3a22", "#ffe0b0", "two brothers and a lathe", "doing it by hand", "Made this morning.", "hits"], ["Come pick a billet.", "You turn one on the lathe yourself. It looks like a chair leg. They hang it in the window.", "The chair-leg bat is not for sale. Please stop asking."]],
    ["palmer", "Second Skin Batting Gloves", "Local glove maker", 14, 2, 5000, "grinder", ["gloves", "#6d4c41", "#d7f9ff", "careful", "blisters, or not having them", "Your hands will write to thank you.", "games"], ["Bring us your oldest pair.", "They cut your old gloves open on a table and go quiet, like doctors.", "We learned more from one ruined glove than from a year of testing."]],
    ["mudder", "Mudder Cleat Works", "Regional cleat maker", 28, 3, 9000, "speed", ["cleats", "#4e342e", "#aed581", "stubborn", "rain delays", "Bring the weather.", "sb"], ["Steal a base in a swamp?", "They flood the infield. You lose a shoe at second and keep going.", "The shoe is still out there. We consider it a landmark."]],
    ["overalls", "Barnstorm Denim", "Regional clothing maker", 30, 3, 10000, "clown", ["apparel", "#274c77", "#f7d9a3", "unhurried", "pockets", "Nine pockets. One for each inning.", "chem"], ["What would you keep in nine pockets?", "Seeds, a ball, a sandwich, a smaller sandwich. The photographer runs out of film.", "Pocket nine is officially the sandwich pocket."]],
    ["benchmark", "Benchmark Barbell", "Regional gym chain", 34, 4, 26000, "power", ["training", "#263238", "#ff8a65", "encouraging", "coming back tomorrow", "See you at five.", "hr"], ["Teach a beginners' class.", "Your class is nine retirees. Doris, 74, out-planks you.", "Doris has her own poster now. Yours is behind the towels."]],
    ["fork", "Fork & Foul Pole", "Local restaurant group", 32, 4, 24000, "balanced", ["food", "#7b1e3a", "#fbe9d0", "proud", "Sunday dinner", "Stay for the extra innings.", "fans"], ["Cook one thing. Anything.", "You make your mother's recipe from memory and get one ingredient very wrong.", "It's on the menu, wrong ingredient and all. It's our best seller."]],
    ["pixel", "Tallyhand", "Scorekeeping app", 38, 4, 32000, "quiet", ["tech", "#1565c0", "#fffde7", "polite nerds", "writing it down", "Everything counts.", "bb"], ["Score a game with us.", "You score your own strikeout. Backwards K. You get applause from eleven engineers.", "The backwards K is now our loading screen."]],
    ["cobalt", "Cobalt & Sons", "National bat maker", 62, 6, 700000, "power", ["bat", "#0d3b8e", "#f5e6c8", "old money", "tradition", "Since before the fence.", "hr"], ["The vault has bats from 1911. Want to hold one?", "White gloves, a velvet table, a bat older than the league. You ask to swing it. Nobody breathes.", "For the record, it still has some hits in it."]],
    ["nimbus", "Nimbus Mobile", "National phone company", 64, 6, 900000, "showman", ["tech", "#6a1b9a", "#e1f5fe", "everywhere", "staying in touch", "Five bars, even in the bullpen.", "fans"], ["Take a call during batting practice?", "It's your grandmother. She doesn't know it's an ad. They keep every word.", "Your grandmother has asked about royalties. She has a point."]],
    ["voltway", "Voltway Motors", "National carmaker", 68, 6, 1400000, "balanced", ["auto", "#004d40", "#eeff41", "confident", "what's next", "Quiet. Then gone.", "hits"], ["Race one of ours from home to first.", "You win by a step. The car asks, in a calm voice, for another try.", "We've updated the car. It would like another try."]],
    ["tundra", "Tundra Springs", "National water brand", 50, 6, 380000, "quiet", ["drink", "#0288d1", "#ffffff", "calm", "less", "Water. That's it.", "trust"], ["Say nothing for thirty seconds.", "You say nothing beautifully. A bird lands on the bat. The director whispers a word you can't print.", "The bird was real. Everyone always asks about the bird."]],
    ["homestead", "Homestead Hardware", "National hardware stores", 52, 6, 420000, "grinder", ["home", "#bf360c", "#fff8e1", "helpful", "fixing it yourself", "You've got this. Aisle nine.", "games"], ["Fix something on camera.", "You fix the camera.", "The camera has never worked better."]],
  ];
  // a promise sized to the player: about three quarters of what you did in your last full season, never less than the floor. A 170-hit star
  // isn't asked for 95
  const up = (c, k, floor, share, step) => { const l = c.last; return l && l.pa >= 400 ? Math.max(floor, Math.round((l[k] || 0) * share / step) * step) : floor; };
  const DUTY = {
    hits: { t: (n) => `Get ${n} hits in a season`, n: (c) => Math.min(175, up(c, "h", c.lvl ? 95 : 85, 0.8, 5)), v: (s) => s.h }, hr: { t: (n) => `Hit ${n} homers in a season`, n: (c) => Math.min(35, up(c, "hr", 10, 0.75, 1)), v: (s) => s.hr }, bb: { t: (n) => `Draw ${n} walks in a season`, n: (c) => Math.min(80, up(c, "bb", 38, 0.75, 1)), v: (s) => s.bb }, sb: { t: (n) => `Steal ${n} bases in a season`, n: (c) => Math.min(25, up(c, "sb", 5, 0.7, 1)), v: (s) => s.sb },
    games: { t: (n) => `Play ${n} games in a season`, n: (c) => (c.lvl ? 125 : 85), v: (s) => s.g }, fans: { t: (n) => `Keep your fan rating at ${n} or better`, n: (c) => Math.max(20, Math.min(70, Math.round(c.fans - 12))), v: (s, c) => c.fans }, chem: { t: () => "Stay on good terms with the clubhouse", n: (c) => (c.lvl ? 1 : 0), v: (s, c) => c.chem }, trust: { t: () => "Stay on good terms with your manager", n: (c) => (c.lvl ? 1 : 0), v: (s, c) => c.trust },
  };
  function meta(id) { const m = M[id]; return m ? { id, cat: m[0], category: CATS[m[0]], main: m[1], trim: m[2], character: m[3], stands: m[4], copy: m[5], duty: m[6], gear: ["bat", "gloves", "cleats"].includes(m[0]) ? `${id}-${m[0]}` : null } : null; }
  function install(BRANDS, CAMPAIGNS) { for (const [id, name, kind, mkt, lv, pay, fit, m, story] of NEW) { M[id] = m; if (!BRANDS.some((b) => b.id === id)) { BRANDS.push({ id, name, kind, mkt, lv, pay, fit, local: lv < 6, tier: lv < 3 ? "local" : "regional" }); CAMPAIGNS[id] = story; } } for (const b of BRANDS) { const x = meta(b.id); b.cat = x.cat; b.gear = !!x.gear; b.tier = b.lv >= 6 ? "national" : b.tier || (b.lv <= 2 ? "local" : "regional"); } }
  // what you owe for this deal, fixed on the day you sign
  const duty = (id, car) => { const d = DUTY[M[id][6]], ls = (car.seasons || []).slice(-1)[0], n = d.n({ lvl: car.level === "MLB", fans: car.fans, last: ls ? (ls.byLevel && ls.byLevel.MLB) || ls.stats : null }); return { k: M[id][6], n, t: d.t(n) }; };
  const holds = (s, car, line) => { const D = s.duty && DUTY[s.duty.k]; return !D || D.v(line, car) >= s.duty.n; };
  const progress = (s, car) => { const D = s.duty && DUTY[s.duty.k]; if (!D) return null; const v = D.v(car.season.stats, car); return { t: s.duty.t, v: Math.round(v * 10) / 10, n: s.duty.n, ok: v >= s.duty.n }; };
  const clash = (car, id) => (car.spons || []).find((s) => s.id !== id && M[s.id] && M[id] && M[s.id][0] === M[id][0]) || null;

  // the season is over: did each partner get what they paid for? Returns the ones who want you back
  function season(car, line, H, pay, money, blocked) {
    const back = []; car.spLoyal ||= {};
    for (const s of (car.spons || []).slice()) {
      if (s.win) { delete s.win; continue; } // signed over the winter: already paid, and this is the season it's for
      const full = s.at == null || s.at !== car.year - 1 || s.early; // a deal signed partway through a season is judged on the next one
      if (full && s.duty) {
        if (holds(s, car, line)) { s.kept = (s.kept || 0) + 1; s.miss = 0; car.spLoyal[s.id] = (car.spLoyal[s.id] || 0) + 1; const b = Math.round(s.pay * 0.1 / 100) * 100; if (b) pay(car, b, `${s.brand}: bonus for keeping your end`); }
        else { s.miss = (s.miss || 0) + 1; if (s.miss >= 2 && !s.life) { car.spons = car.spons.filter((x) => x !== s); blocked(s.id, 4); H.rep(-2); H.news(`${s.brand} ends its deal with ${H.nm}, two seasons after the last promise kept ("${s.duty.t.toLowerCase()}"). "We wish them well," says the company, which is what companies say.`, "story", "marv"); continue; } if (!car.pending.some((p) => p.deep === "sponsor") && car.stage !== "retired") ask(car, s, money); }
      }
      if (s.life) { pay(car, s.pay, `Sponsor: ${s.brand}`); continue; }
      s.left--; if (s.left > 0) pay(car, s.pay, `Sponsor: ${s.brand}`); else { if (s.kept) back.push({ id: s.id, pay: s.pay }); car.spons = car.spons.filter((x) => x !== s); }
    }
    if (car.sig) { const v = Math.round(car.sig.pay * (0.6 + car.fans / 125) / 100) * 100; pay(car, v, `Royalties: the ${car.sig.name}`); }
    return back;
  }
  function ask(car, s, money) { car.pending.push({ id: "sponsor-" + s.id, deep: "sponsor", sp: s.id, title: `${s.brand} would like a word`, text: `The deal said "${s.duty.t.toLowerCase()}." It didn't happen. They aren't angry. They have a folder. Miss again next season and the deal is over.`, choices: [["visit", "Spend two days at their stores", "It clears the slate. You'll be tired in April"], ["refund", "Give back a quarter of the money", `${money(Math.round(s.pay * 0.25))}, and it clears the slate`], ["ride", "Tell them to watch next season", "Costs nothing now. One more miss ends it"]].filter((x) => x[0] !== "refund" || car.cash >= s.pay * 0.25) }); }
  function resolve(car, ev, k, H, pay) {
    const s = (car.spons || []).find((x) => x.id === ev.sp);
    if (ev.id === "signature") { if (k === "no") { H.trust(0.3); H.news(`${H.nm} turned down a signature line: "I'd only end up wearing it."`, "story"); return; } if (!s) return; const kind = M[s.id][0], nm = H.nm.split(" ").slice(-1)[0], name = k === "plain" ? `${nm} One` : k === "loud" ? `${nm} Loudmouth` : `${nm} Backyard`; car.sig = { id: s.id, name, kind, style: k, y: car.year, pay: k === "kids" ? 0 : Math.round(s.pay * (k === "loud" ? 0.3 : 0.2) / 100) * 100, main: M[s.id][1], trim: M[s.id][2] }; if (k === "plain") H.grow("cons", 0.6); if (k === "loud") { H.fans(4); H.trust(-0.2); } if (k === "kids") { H.fans(6); H.lead(0.5); } H.news(`${s.brand} unveils the ${name}: ${k === "plain" ? "no stripes, no slogans, sold out by lunch" : k === "loud" ? "visible from the upper deck, and possibly from the next county" : "kids' sizes only, at cost, because that was the deal"}.`, "big", "sunny"); return; }
    if (!s) return;
    if (k === "visit") { s.miss = 0; H.form(-0.08); H.fans(2); H.news(`${H.nm} spent two days behind the counter for ${s.brand}. ${M[s.id][5]}`, "story"); }
    else if (k === "refund") { s.miss = 0; pay(car, -Math.round(s.pay * 0.25), `Returned to ${s.brand}`); H.rep(3); H.news(`${H.nm} gave part of the money back to ${s.brand}. Nobody at the company had a form for that.`, "story", "priya"); }
    else H.news(`${H.nm} to ${s.brand}: "Watch next season." They've circled the date.`, "story", "marv");
  }
  // your own model: offered once, by an equipment partner you've kept faith with
  function signature(car) { if (car.sig || car.sigAsked || car.fans < 55 || car.level !== "MLB") return false; const s = (car.spons || []).find((x) => M[x.id] && ["bat", "gloves", "cleats"].includes(M[x.id][0]) && (x.kept || 0) >= 1); if (!s) return false; car.sigAsked = car.year; const w = { bat: "bat", gloves: "batting glove", cleats: "cleat" }[M[s.id][0]]; car.pending.push({ id: "signature", deep: "sponsor", sp: s.id, title: "Your name on it", text: `${s.brand} wants to make a ${w} with your name on it. There are three drawings on the table and a pen.`, choices: [["plain", "The plain one", "Modest royalties. It looks like work"], ["loud", "The loud one", "Bigger royalties, more fans. Your manager will sigh"], ["kids", "Kids' sizes only, at cost", "No money in it at all. A lot of kids"], ["no", "No thanks", "Just the regular one"]] }); return true; }
  function clean(car) { for (const s of car.spons || []) { if (!M[s.id]) continue; if (!s.duty && s.at == null) { s.duty = duty(s.id, car); s.at = car.year; } } if (car.sig && (!car.sig.name || !Number.isFinite(car.sig.pay))) delete car.sig; }
  // everything an artist needs to draw a deal
  const look = (car) => (car.spons || []).map((s) => Object.assign({}, meta(s.id), { brand: s.brand, pay: s.pay, left: s.life ? "life" : s.left, since: s.since, duty: progress(s, car), kept: s.kept || 0, signature: car.sig && car.sig.id === s.id ? car.sig : null }));

  const api = { CATS, M, NEW, DUTY, meta, install, duty, progress, clash, season, resolve, signature, clean, look };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersCareerDeals = api;
})(typeof self !== "undefined" ? self : globalThis);
