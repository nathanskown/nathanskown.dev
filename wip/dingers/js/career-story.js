/* Dingers: Career mode's story. The people around you, the choices that come up between games, the odd little news
   items of minor league life, nicknames, trophies and awards. Pure data and rules, no screens; career.js calls in.
   Everyone and everything here is made up. Nothing in it changes how an at-bat is played, only your ratings, form,
   fans, clubhouse standing and money, by small amounts. */
(function (root) {
  "use strict";
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const FANS = root.DingersCareerFans || (typeof require !== "undefined" ? require("./career-fans.js") : null);
  // a card you have seen before is told another way the second time; only its words change
  const tell = (car, id, n, m) => { const x = FANS ? FANS.again(car, id, n, m) : m; return { title: x.title, text: x.text, choices: m.choices, data: m.data }; };

  /* ---------- people ---------- */
  const QUIRKS = [
    "brings a rice cooker on every road trip and will not explain why",
    "talks to his bat before every at-bat, and apologizes to it after strikeouts",
    "is convinced the hotel ice machine is haunted",
    "eats exactly eleven sunflower seeds per inning, counted out loud",
    "has watched every episode of a baking show twice and judges the clubhouse spread accordingly",
    "keeps a pet turtle named Vice President in the bathtub",
    "irons his socks",
    "is learning the accordion, mostly at night",
    "owns forty-one identical gray hoodies",
    "texts in all caps and only in all caps",
    "says he can predict rain with his left knee (he is right about a third of the time)",
    "has named every bat he's ever broken and keeps a little memorial shelf",
  ];
  const MANAGERS = [
    "Hit the ball, catch the ball, get on the bus.",
    "We don't panic until August. It's June.",
    "Baseball's a simple game, kid. Stop making it hard.",
    "I've been doing this thirty years and I've never seen that. Do it again.",
    "Win the inning. Then win the next one. Then get some sleep.",
    "If you're not early, you're late. If you're on time, you're also late.",
    "The ball doesn't know how much you make.",
    "Swing at strikes. That's the whole speech.",
  ];
  const FIRST = ["Hank", "Rico", "Dewey", "Manny", "Gus", "Theo", "Ozzie", "Lonnie", "Rusty", "Benny", "Skip", "Cal", "Ignacio", "Walt", "Fitz", "Junior", "Abe", "Benji", "Clyde", "Darnell", "Emilio", "Floyd", "Gil", "Hector", "Isaac", "Jerome", "Kenji", "Lamar", "Milo", "Nate", "Oscar", "Pablo", "Quincy", "Roman", "Sammy", "Tobin"];
  const LAST = ["Pickering", "Alvarado", "Thibodeaux", "McCready", "Szabo", "Oyelaran", "Brannigan", "Featherstone", "Lindell", "Pacheco", "Kirkpatrick", "Mulvaney", "Esposito", "Haddix", "Quarles", "Dombrowski", "Achterberg", "Bellweather", "Castellanos", "Dunleavy", "Eckhart", "Fitzwater", "Galloway", "Haverford", "Iwasaki", "Jessup", "Kirkland", "Laramie", "Mulcahy", "Nakashima", "Okonkwo", "Pemberton", "Redfield", "Sandoval", "Tolliver", "Underhill", "Vasquez", "Wexler", "Yarbrough", "Zielinski", "Abernathy", "Bramblett", "Cuthbert", "Delacroix", "Ellsworth"];
  const person = (r) => `${pick(r, FIRST)} ${pick(r, LAST)}`;
  // the manager and your roommate at each stop
  function crew(r) {
    const mgr = person(r), line = pick(r, MANAGERS); let mate = person(r);
    for (let i = 0; i < 6 && mate.split(" ")[1] === mgr.split(" ")[1]; i++) mate = person(r);
    const quirk = pick(r, QUIRKS); let coach = person(r);
    const sur = (n) => n.split(" ")[1]; // nobody on one staff shares a surname with the manager or your roommate
    for (let i = 0; i < 12 && (sur(coach) === sur(mgr) || sur(coach) === sur(mate)); i++) coach = person(r);
    return { mgr, line, mate, quirk, coach };
  }

  /* ---------- the little things: customization ---------- */
  const PERSONALITY = {
    showman: { name: "Showman", note: "Lives for the big moment. Fans love you; managers roll their eyes" },
    grinder: { name: "Grinder", note: "First in, last out. Training pays off a little more" },
    clown: { name: "Clubhouse clown", note: "Keeps the room loose. Teammates love you; coaches, mostly" },
    quiet: { name: "Quiet pro", note: "Says nothing, hits everything. Managers trust you" },
  };
  const SONGS = ["Thunder in the Cornfield", "Big League Dreamin'", "Sauce Boss", "Hold My Bat", "Night Game Lights", "Grandma's Polka (Club Remix)", "Walk-Off Waltz", "Dollar Dog Night", "Sunflower Seed Shuffle", "Rain Delay Blues"];
  const CELEBRATIONS = ["Bat flip", "Slow trot", "Point to the sky", "Helmet tap", "Dugout dance"];
  const BUILDS = { lean: "Lean", athletic: "Athletic", stocky: "Stocky" };
  const SKIN_N = 6, HAIR_N = 6;
  const HAIR_NAMES = ["Dark brown", "Black", "Auburn", "Brown", "Sandy", "Chestnut"];
  const WHISKERS = [[null, "Clean-shaven"], ["stubble", "Stubble"], ["horseshoe", "Mustache"]];
  const GEAR = { bat: [["ash", "Ash"], ["maple", "Black maple"], ["cherry", "Cherry"]], gloves: [["team", "Team"], ["black", "Black"], ["white", "White"], ["red", "Red"]], cleats: [["black", "Black"], ["white", "White"]], helmet: [["gloss", "Gloss"], ["matte", "Matte"]] };

  /* ---------- nicknames ---------- */
  function nicknames(car, r) {
    const [first, ...rest] = car.p.name.split(/\s+/), last = rest.length ? rest[rest.length - 1] : first;
    const pool = [`The ${pick(r, ["Hammer", "Mayor", "Professor", "Ghost", "Tractor", "Lighthouse", "Freight Train", "Accountant"])}`, `${first}zilla`, `Big ${pick(r, ["Ketchup", "Spoon", "Biscuit", "Country", "Toast", "Tuna"])}`, `Sunday ${last}`, `${last.slice(0, 4)}-Dog`, `Doctor ${last}`, `${pick(r, ["Cool", "Steady", "Rocket", "Sneaky", "Midnight"])} ${first}`, `The ${car.p.town ? car.p.town.split(/[ ,]/)[0] : "Hometown"} Kid`];
    const out = []; while (out.length < 3) { const n = pick(r, pool); if (!out.includes(n)) out.push(n); }
    return out;
  }
  // how the radio guy says your name, wrong
  function mangle(name, r) {
    const last = name.split(/\s+/).pop(); const v = "aeiou";
    let s = last.split(""), i = s.findIndex((c, j) => j > 0 && v.includes(c.toLowerCase()));
    if (i > 0) s[i] = pick(r, v.split("").filter((c) => c !== s[i].toLowerCase()));
    const m = s.join("");
    return m === last ? last + "o" : m;
  }

  /* ---------- the shop: where the bonus goes ---------- */
  // once: bought once for good. season: lasts the rest of the season
  const SHOP = [
    { id: "coach", name: "Personal hitting coach", cost: 60000, kind: "season", note: "Training gains up 25% for the rest of the season" },
    { id: "nutri", name: "Nutritionist", cost: 25000, kind: "season", note: "Fewer injuries this season. Also, kale" },
    { id: "app", name: "Pitch-recognition app", cost: 4000, kind: "once", note: "+2 Eye. Your phone now beeps at sliders" },
    { id: "weights", name: "Weighted bat set", cost: 800, kind: "once", note: "+1 Power" },
    { id: "chute", name: "Speed parachute", cost: 600, kind: "once", note: "+1 Speed. You look ridiculous" },
    { id: "curtains", name: "Blackout curtains and a sleep coach", cost: 3000, kind: "once", note: "+1 Clutch. Well rested" },
    { id: "spread", name: "Buy the clubhouse a postgame spread", cost: 1500, kind: "repeat", note: "Teammates like you more" },
    { id: "truck", name: "A very shiny truck", cost: 48000, kind: "once", note: "No baseball effect. Huge morale effect" },
    { id: "porch", name: "A new porch for your folks", cost: 30000, kind: "once", note: "A good kid. The hometown hears about it" },
    { id: "float", name: "Pool float shaped like a baseball", cost: 40, kind: "once", note: "+0 everything. +100 vibes" },
  ];

  /* ---------- trophies ---------- */
  const TROPHIES = [
    ["firstHit", "First pro hit", "Get a hit in pro ball"], ["firstHR", "First pro homer", "Hit one out in pro ball"],
    ["threeHit", "Three-hit night", "Three hits in one game"], ["twoHR", "Two-homer night", "Two homers in one game"],
    ["walkoff", "Walk-off", "End a game with your bat"], ["slam", "Grand slam", "Clear the bases"],
    ["cycle", "The cycle", "Single, double, triple and homer in one game"], ["potw", "Player of the Week", "Earn a weekly award"],
    ["allstar", "All-Star", "Make a minor league All-Star team"], ["mvp", "League MVP", "Win a league's MVP"],
    ["roy", "Minor league Rookie of the Year", "Win it in your first pro season"], ["aa", "All-American", "Dominate the college showcase"],
    ["first", "First-rounder", "Get drafted in the first round"], ["holdout", "Hold-out artist", "Win a contract standoff"],
    ["hr20", "Twenty", "20 homers in a season"], ["avg300", "Three hundred", "Hit .300 over a full season"],
    ["top10", "Top-10 prospect", "Crack the top 10"], ["show", "The Show", "Reach the big leagues"],
    ["debutHit", "Welcome to the bigs", "Hit safely in your first big league at-bat"], ["gopher", "Gopher guardian", "Adopt the infield gopher"],
    ["float", "Priorities", "Buy the baseball pool float"], ["nick", "Known as", "Earn a nickname"],
  ];

  /* ---------- the odd little news items of minor league life ---------- */
  const FLAVOR = [
    (c, t) => `Dollar Dog Night in ${t.city}: a crowd of 6,212 ate 14,900 hot dogs. Nobody is sure how.`,
    (c, t) => `Tonight's game was delayed 22 minutes by a swarm of moths. The ${t.name} still don't want to talk about it.`,
    (c, t) => `The ${t.name} mascot's head fell off during the seventh-inning stretch. The kids are fine. Mostly.`,
    (c, t) => `Bark in the Park: 340 dogs, one escaped onto the field, the dog was ruled safe at second.`,
    (c, t) => `The ${t.name} bus driver has now missed the same exit three road trips in a row. It's become a tradition.`,
    (c, t, s) => `Clubhouse report: ${s.mate} ${s.quirk}. ${c.p.name} has stopped asking questions.`,
    (c, t, s) => `Manager ${s.mgr}, asked about the losing streak: "${s.line}"`,
    (c, t) => `Bobblehead Night in ${t.city}. The ${c.p.name} bobblehead's nose is "under review."`,
    (c, t) => `A fan in ${t.city} caught a foul ball in a nacho tray. Zero chips lost. Standing ovation.`,
    (c, t) => `The ${t.name} played a home game in 41-degree weather. The coffee ran out in the third inning.`,
    (c, t) => `Fireworks Night went off early: during the national anthem. Very patriotic. Very loud.`,
    (c, t) => `The hotel on the road trip had a pool shaped like a guitar. ${c.p.name} reports it was "fine."`,
    (c, t) => `Thirsty Thursday in ${t.city}. The grounds crew danced on the dugout roof. It went viral in three counties.`,
    (c) => `${c.p.name}'s walk-up song, "${c.p.song}", is now the most requested song at the ballpark's karaoke night.`,
  ];
  // stories that are one joke told one way: once a career is enough
  const GAG = new Set(["tacos", "socks", "mascot", "luggage", "podcast", "ump", "rain", "rainout", "viral", "autograph", "walkup", "bunt", "hotel", "snow", "legkick", "charity", "rumor", "batflip"]);
  // the FLAVOR lines that need a ballpark crowd or a promotions department
  const GATE = new Set([0, 2, 3, 7, 8, 10, 12, 13]);
  // towns where it's never near freezing in April (and the big league parks with a roof)
  const WARM = new Set(["Arizona", "Atlanta", "Houston", "Los Angeles", "Miami", "Milwaukee", "San Diego", "San Francisco", "Seattle", "Tampa Bay", "Texas", "Toronto", "Athletics", "Sacramento",
    "Gwinnett", "Jacksonville", "Sugar Land", "Las Vegas", "El Paso", "Round Rock", "Corpus Christi", "Midland", "San Antonio", "Frisco", "Pensacola", "Biloxi", "Montgomery", "Birmingham", "Rome", "Augusta",
    "Visalia", "Fresno", "Modesto", "San Jose", "Stockton", "Inland Empire", "Rancho Cucamonga", "Lake Elsinore", "Myrtle Beach", "Daytona", "Lakeland", "Jupiter", "Fort Myers", "St. Lucie", "Tampa",
    "Clearwater", "Bradenton", "Palm Beach", "Dunedin", "Charleston", "Columbia"]);
  const cold = (c) => c.level !== "COL" && c.level !== "R" && c.season.played <= 4 && !!c.crewInfo && !WARM.has(c.crewInfo.city);
  const skid = (c) => { const g = c.season.games.slice(-2); return g.length === 2 && g.every((x) => !x.won); };
  const COLLEGE_FLAVOR = [
    (c, t) => `The ${t.name} pep band played "${c.p.song}" four times in one inning. A tuba was involved.`,
    (c) => `${c.p.name} turned in a history paper titled "The Infield Fly Rule as a Social Contract." It got a B.`,
    (c, t) => `The ${t.name} dugout has been decorated by the dorm floor. There's a lot of glitter.`,
  ];

  /* ---------- choices between games ---------- */
  // when(car, ctx): can it happen now. make: the words. pick(choice): what it does (through H, see career.js)
  const pro = (c) => c.level !== "COL", col = (c) => c.level === "COL";
  const EVENTS = [
    { id: "dressup", once: true, when: (c) => pro(c) && c.proGames >= 2,
      make: () => ({ title: "Rookie dress-up day", text: "It's a road trip tradition: the rookies wear costumes on the bus and through the airport. The veterans have left three choices in your locker.", choices: [["hotdog", "The giant hot dog", "A classic. Mustard included"], ["sumo", "The inflatable sumo suit", "Will not fit through the bus door"], ["refuse", "Politely refuse", "Bold move, rookie"]] }),
      pick: (k, H) => { if (k === "refuse") { H.chem(-1); H.news(`${H.nm} refused to dress up for rookie day. The veterans have hidden every one of ${H.nm}'s left shoes.`); } else { H.chem(1); H.fans(3); H.news(k === "hotdog" ? `${H.nm} walked through the airport dressed as a giant hot dog. A child asked for an autograph "from the hot dog."` : `${H.nm} got stuck in the bus door in an inflatable sumo suit for eleven minutes. Teammates rate the day "perfect."`); } } },
    { id: "bus", cd: 12, when: (c) => pro(c) && c.level !== "MLB", // big league clubs fly
      make: (c) => ({ title: "Bus trouble", text: `It's 2:40 a.m. on the highway and the bus just made a noise like a dying trombone. You're stuck for at least three hours. ${c.crew.mate} is already asleep on the floor.`, choices: [["sing", "Lead a sing-along", `Opening number: "${c.p.song}"`], ["sleep", "Sleep in the luggage rack", "Surprisingly comfortable"], ["waffle", "Walk to the waffle place", "It's a mile. It's open all night"]] }),
      pick: (k, H) => { if (k === "sing") { H.chem(1); H.news(`The ${H.team} bus broke down at 2:40 a.m. and ${H.nm} led a 90-minute sing-along. Reviews are mixed.`); } else if (k === "sleep") { H.form(0.1); H.news(`${H.nm} slept through a three-hour bus breakdown in the luggage rack and woke up "never better."`); } else { H.fans(4); H.form(-0.05); H.news(`${H.nm} walked a mile to an all-night waffle place during a bus breakdown and came back with 40 waffles. Legend.`); } } },
    { id: "bobble", once: true, when: (c) => pro(c) && c.level !== "R" && c.fans >= 35,
      make: () => ({ title: "Bobblehead night", text: "The club is giving away your bobblehead on Saturday. You've seen the prototype. It looks like a potato wearing your jersey.", choices: [["sign", "Sign 300 of them before the game", "The fans will love it. Your hand won't"], ["fix", "Ask, gently, about the nose", "It's a big nose"], ["love", "Say you love it", "It's growing on you. Like a potato"]] }),
      pick: (k, H) => { if (k === "sign") { H.fans(8); H.form(-0.1); H.news(`${H.nm} signed 300 bobbleheads before the game, then went to the plate with a cramp in the signing hand.`); } else if (k === "fix") { H.news(`The ${H.nm} bobblehead's nose has been "adjusted." It now looks like a different potato.`); H.fans(2); } else { H.chem(1); H.fans(4); H.news(`${H.nm} on the potato bobblehead: "Honestly? Best likeness I've ever had." The clubhouse has adopted it as a mascot.`); } } },
    { id: "host", once: true, when: (c) => c.level === "A",
      make: () => ({ title: "Your host family", text: "In Single-A you live with a host family. They're lovely. Their grandmother makes a casserole every night and watches you eat it.", choices: [["eat", "Clean the plate. Every night", "Respect"], ["cook", "Offer to cook one night", "You can make exactly one dish"], ["dog", "Slip some to the dog", "The dog is on your side"]] }),
      pick: (k, H) => { if (k === "eat") { H.bump("dur", 1); H.news(`${H.nm}'s host grandmother reports ${H.nm} "eats like a real ballplayer." Tuna casserole count: 31.`); } else if (k === "cook") { H.chem(1); H.news(`${H.nm} made spaghetti for the host family. Grandma asked for the recipe "for the dog."`); } else { H.news(`The host family's dog has gained four pounds since ${H.nm} moved in. Nobody can figure it out.`); H.fans(1); } } },
    { id: "socks", cd: 20, when: (c) => c.streak >= 5,
      make: (c) => ({ title: "Superstition", text: `You've hit safely in ${c.streak} straight games, and you haven't washed your socks in ${c.streak} straight games. ${c.crew.mate} has asked to switch roommates.`, choices: [["keep", "Keep the socks", "You don't mess with a streak"], ["wash", "Wash them", "Hygiene wins"]] }),
      pick: (k, H) => { if (k === "keep") { H.form(0.12); H.chem(-1); H.news(`${H.nm}'s socks have been banned from the team bus. The streak lives.`); } else { H.chem(1); H.news(`${H.nm} washed the lucky socks. The clubhouse attendant cried a little, from relief.`); } } },
    { id: "ad", once: true, when: (c) => pro(c) && c.fans >= 25,
      make: (c) => ({ title: "A local commercial", text: `A car dealer in ${(c.crewInfo && c.crewInfo.city) || "town"} wants you in a TV ad. You'd have to point at a sedan and say "Deals so good, they're outta here!"`, choices: [["do", "Do the commercial", "$5,000, and you'll never live it down"], ["no", "Pass", "Focus on baseball"]] }),
      pick: (k, H) => { if (k === "do") { H.cash(5000); H.fans(6); H.chem(-1); H.news(`${H.nm}'s car commercial is airing during every local newscast. Teammates now say "outta here" after every pitch.`); } else H.trust(1); } },
    { id: "viral", cd: 30, when: (c, x) => pro(c) && x.hr,
      make: (c) => ({ title: "It's everywhere", text: `A video of your ${c.p.celebrate.toLowerCase()} after that homer has two million views. The pitcher's team is not amused.`, choices: [["lean", "Lean into it", "Post it again. With music"], ["sorry", "Say something classy", "Tip your cap to the pitcher"]] }),
      pick: (k, H) => { if (k === "lean") { H.fans(10); H.trust(-1); H.news(`${H.nm} reposted the homer video with a soundtrack. The pitcher has requested a rematch "in writing."`); } else { H.trust(1); H.fans(3); H.news(`${H.nm} on the viral homer: "Good pitch. I just got there first." Classy.`); } } },
    { id: "mascot", cd: 25, when: (c) => pro(c) && c.level !== "R",
      make: (c) => ({ title: "The mascot race", text: `Between innings the ${c.crewTeam} mascot, a large foam ${["corn dog", "catfish", "biscuit", "taco", "squirrel"][c.n % 5]}, races a fan around the bases. Tonight the fan got sick. They're asking you.`, choices: [["race", "Race the mascot", "It has very short legs"], ["no", "Stay in the dugout", "Dignity"]] }),
      pick: (k, H, c) => { if (k === "race") { const won = c.r.spd >= 45; H.fans(won ? 6 : 8); H.news(won ? `${H.nm} beat the mascot around the bases by a full stride. The mascot has demanded a rematch.` : `${H.nm} lost a footrace to the team mascot. In front of 5,000 people. The video is everywhere.`); } else H.news(`${H.nm} declined to race the mascot. The mascot raced itself, and lost.`); } },
    { id: "kid", cd: 25, when: () => true,
      make: () => ({ title: "A sign in the stands", text: "A kid behind the dugout is holding a sign: \"MY FIRST GAME. CAN I HAVE YOUR BAT?\" It's a good bat.", choices: [["bat", "Give them the bat", "Get another from the bat bag"], ["ball", "Sign a ball and wave", "Still a great day"]] }),
      pick: (k, H) => { if (k === "bat") { H.fans(7); H.news(`${H.nm} handed a bat to a kid at their first game. The kid, asked about it, said "this is the best day of my life and also I'm hungry."`); } else { H.fans(3); } } },
    { id: "rain", cd: 15, when: () => true,
      make: () => ({ title: "Rain delay", text: "It's pouring. The tarp is on. The grounds crew says at least two hours. The clubhouse has a card table, the cage is open, and the tarp is very, very slippery.", choices: [["slide", "Tarp slide", "The crowd is chanting your name"], ["cards", "Cards with the veterans", "$120 to sit down. They cheat"], ["cage", "Cage work", "Boring. Useful"]] }),
      pick: (k, H) => { if (k === "slide") { H.fans(8); H.trust(-1); H.news(`${H.nm} did a headfirst tarp slide during a rain delay. The manager was not consulted. The crowd went home happy.`); } else if (k === "cards") { H.chem(1); H.cash(-120); H.news(`${H.nm} lost $120 at cards during a rain delay. The veterans call it "tuition."`); } else { H.bump("con", 1); } } },
    { id: "bunt", cd: 30, when: (c, x) => pro(c) && c.proGames >= 4 && x.ab - x.h - x.k >= 1, // you flied out
      make: (c) => ({ title: "The missed sign", text: `You swung away on a bunt sign. You also flied out. Manager ${c.crew.mgr} has called you into the office and is very calm, which is worse.`, choices: [["sorry", "Own it", "\"My fault. Won't happen again.\""], ["argue", "Make your case", "\"The pitch was right there, skip\""]] }),
      pick: (k, H, c) => { if (k === "sorry") { H.trust(1); H.news(`Manager ${c.crew.mgr} on ${H.nm}: "Owned it. That's what I want." Then he made the whole team run poles anyway.`); } else { H.trust(-1); if (c.p.personality === "showman") H.fans(3); H.news(`${H.nm} argued a missed bunt sign with the manager. The argument is reported to have included a diagram.`); } } },
    { id: "gopher", once: true, when: (c) => c.level === "A" || c.level === "A+",
      make: (c) => ({ title: "The gopher", text: `There is a gopher living under the ${c.crewTeam} infield. It has caused three bad hops this week. The grounds crew has a plan. You have a different plan.`, choices: [["adopt", "Adopt the gopher", "Name him Gerald. Feed him seeds"], ["crew", "Let the grounds crew handle it", "Humanely, they promise"]] }),
      pick: (k, H) => { if (k === "adopt") { H.flag("gerald"); H.trophy("gopher"); H.chem(1); H.fans(5); H.news(`${H.nm} has adopted the infield gopher and named him Gerald. Gerald now has his own entrance song.`); } else H.news("The infield gopher has been relocated to a nice farm. A real one. Probably."); } },
    { id: "radio", once: true, when: (c) => pro(c) && c.level !== "R" && !c.p.nick,
      make: (c, r) => { const m = mangle(c.p.name, r); return { data: m, title: "The radio guy", text: `The team's radio announcer has been calling you "${c.p.name.split(/\s+/)[0]} ${m}" for two weeks. It's caught on. Kids in the stands are chanting it.`, choices: [["fix", "Politely correct him", "It's your name"], ["keep", "Lean into it", `You're "${m}" now`]] }; },
      pick: (k, H, c, ev) => { if (k === "fix") H.news(`The radio voice of the ${H.team} has apologized on air for mispronouncing ${H.nm}'s name and then mispronounced it again.`); else { c.p.nick = ev.data; H.trophy("nick"); H.fans(5); H.news(`${H.nm} has officially accepted the nickname "${ev.data}." The radio guy is thrilled.`); } } },
    { id: "nickname", once: true, when: (c, x) => !c.p.nick && (x.hr >= 2 || x.walkoff || x.h >= 4),
      make: (c, r) => { const ns = nicknames(c, r); return { data: ns, title: "They're calling you something", text: "After a night like that, the clubhouse has opinions about what you should be called. There's a vote on the whiteboard.", choices: ns.map((n) => [n, `"${n}"`, "Circle it"]).concat([["none", "No nicknames", "Just your name, thanks"]]) }; },
      pick: (k, H, c) => { if (k === "none") return H.news(`${H.nm} declined a nickname. The clubhouse has decided to call ${H.nm} "No Nicknames."`); c.p.nick = k; H.trophy("nick"); H.chem(1); H.news(`It's official: ${c.p.name} is "${k}." It's on the whiteboard. In permanent marker.`); } },
    { id: "family", cd: 20, when: (c, x) => x.h === 0 && x.k >= 2,
      make: () => ({ title: "The group chat", text: "Your family group chat has 46 new messages. Your aunt has posted a clip of your strikeout with the caption \"we still love you!!\" and nine crying emojis.", choices: [["call", "Call home", "Twenty minutes. Feel better"], ["mute", "Mute the chat", "For one night"]] }),
      pick: (k, H) => { if (k === "call") { H.form(0.12); H.news(`${H.nm} on the call home after a rough night: "My grandma gave me hitting tips. Some of them were good."`); } else H.form(0.04); } },
    { id: "tacos", cd: 14, when: pro,
      make: () => ({ title: "Late-night tacos", text: "It's 11:30 p.m. Day game tomorrow at 12:05. The veterans are going to the taco truck and they've asked you to come.", choices: [["go", "Go to the truck", "The al pastor is famous"], ["bed", "Go to bed", "Day game"]] }),
      pick: (k, H) => { if (k === "go") { H.chem(1); H.form(-0.08); H.news(`${H.nm} was spotted at a taco truck at midnight with half the roster. The day game started 12 hours later. Unclear if related.`); } else H.form(0.06); } },
    { id: "trash", cd: 18, when: (c, x) => x.h === 0 && c.rival && c.rival.club,
      make: (c) => ({ title: `A text from ${c.rival.name}`, text: `Your rival saw your box score. The text just says: "rough night lol." Then a second text: a picture of a trophy.`, choices: [["fire", "Fire back", "You have thoughts"], ["read", "Leave it on read", "Silence is louder"]] }),
      pick: (k, H, c) => { if (k === "fire") { H.bump("clu", 1); H.news(`${c.rival.name} and ${H.nm} are feuding by text again. Sources describe the messages as "mostly emojis."`); } else H.trust(1); } },
    { id: "library", once: true, when: pro,
      make: (c) => ({ title: "Reading day", text: `The ${c.crewTeam} community night is at the public library. You're scheduled to read to thirty first-graders. The book is about a dinosaur who plays shortstop.`, choices: [["voices", "Do the voices", "All of them"], ["read", "Just read it", "Clearly. With feeling"]] }),
      pick: (k, H) => { H.fans(k === "voices" ? 7 : 4); H.news(k === "voices" ? `${H.nm} read "Shortstop-osaurus" to thirty first-graders and did every voice. The T. rex voice has been requested at the ballpark.` : `${H.nm} read to first-graders at the library. One asked if ${H.nm} knew any real dinosaurs.`); } },
    { id: "bp", once: true, when: (c) => pro(c) && c.proGames >= 6,
      make: () => ({ title: "Emergency batting practice pitcher", text: "The batting practice pitcher has the flu. The hitting coach looks around the cage and points at you.", choices: [["throw", "Grab the bucket", "How hard can it be"], ["no", "\"I'm a hitter, coach\"", "True"]] }),
      pick: (k, H) => { if (k === "throw") { H.chem(1); H.news(`${H.nm} threw batting practice and hit two teammates with the same pitch. Rated "a fun afternoon" by everyone but them.`); } else H.news(`${H.nm} declined to throw batting practice. The hitting coach threw it instead. The hitting coach is 61.`); } },
    { id: "bat", cd: 40, when: (c) => c.n >= 4,
      make: (c) => ({ title: "Your gamer cracked", text: `Your favorite bat, the one with the ${c.p.look.bat === "maple" ? "black maple finish" : c.p.look.bat === "cherry" ? "cherry finish" : "ash grain you love"}, has a crack in the handle. The bat rep is in town with samples.`, choices: [["ash", "Ash", "Classic, a little forgiving"], ["maple", "Black maple", "Hard and loud"], ["cherry", "Cherry", "Looks great on TV"], ["tape", "Tape it up", "You and that bat have history"]] }),
      pick: (k, H, c) => { if (k === "tape") { H.form(0.05); H.news(`${H.nm} is still using a cracked bat held together with athletic tape. The equipment manager has stopped making eye contact.`); } else { c.p.look.bat = k; H.news(`${H.nm} has a new ${k === "maple" ? "black maple" : k} bat. It has been given a name. The name is private.`); } } },
    { id: "class", cd: 99, when: col,
      make: () => ({ title: "Midterms", text: "Your statistics midterm is the same afternoon as optional extra hitting. Coach says it's \"your call.\" Coach is smiling in a way that suggests it is not your call.", choices: [["study", "Go to the exam", "You're a student-athlete"], ["cage", "Go to the cage", "You'll study on the bus"]] }),
      pick: (k, H) => { if (k === "study") { H.trust(1); H.news(`${H.nm} aced a statistics midterm, mostly by calculating batting averages in the margins.`); } else { H.bump("con", 1); H.news(`${H.nm}'s professor has emailed the baseball office. The subject line is just "?"`); } } },
    { id: "breakfast", once: true, when: col,
      make: () => ({ title: "The hotel breakfast", text: "At the team hotel's free breakfast, there's a man in a polo shirt with a radar gun on the table next to his waffle. He's a scout. He's looking at you.", choices: [["hello", "Introduce yourself", "Firm handshake. Eye contact"], ["waffle", "Make your own waffle", "Play it cool"]] }),
      pick: (k, H) => { if (k === "hello") { H.flag("met"); H.news(`${H.nm} introduced themselves to a big league scout at a hotel waffle station. The scout wrote something down. Hopefully about baseball.`); } else H.news(`${H.nm} made a perfect waffle while a big league scout watched. "Good hands," the scout wrote.`); } },
  ];

  // A position changes the work between games. Never modify the live swing.
  const drills = {
    C:[
      ["The crossed signal","A rookie waves off every sign. Only later do you notice the wrist card is upside down.","Rehearse signs together","Print a new card"],
      ["Bullpen confessions","The closer admits the curve is easier to block than to catch.","Catch a side session","Study the release"],
      ["Borrowed mask","A backup needs your spare mask for the early game.","Fit it together","Ask the trainer to check it"],
      ["One knee","The staff wants to try a new setup with runners on.","Try it in the bullpen","Compare throw times"],
      ["Pitchers’ dinner","Three starters show up carrying three different scouting reports.","Host a roundtable","Build one shared sheet"]],
    MI:[
      ["Second base ballet","You and your double-play partner both arrive with the same foot on the bag.","Walk through it together","Mark the footwork in chalk"],
      ["The short hop","The new grass kicks every practice roller sideways.","Invite the rookies","Chart the bad bounces"],
      ["Secret handshake","Your partner wants a new sign for who covers the bag.","Design it together","Write out the assignments"],
      ["Relay station","A throw from center sails past two cutoff targets during warmups.","Run the relay again","Set a deeper target"],
      ["Sand in the spikes","The grounds crew asks where to water before the crowd arrives.","Ask the other infielders","Test the slide path"]],
    CF:[
      ["Two voices","Both corners call for the same fly in practice.","Agree on a call","Set a priority chart"],
      ["Under the lights","A rookie loses a warmup fly in the lights.","Take turns tracking it","Map the blind spots"],
      ["Fence lesson","The warning track changes width near the scoreboard.","Walk it with the corners","Count strides to the wall"],
      ["Wind check","The flags point opposite ways during batting practice.","Start a dugout wind watch","Test the carry in both gaps"],
      ["No crowd noise","A teammate wants to practice silent fly-ball signals.","Invent a wave","Run a silent drill"]],
    COR:[
      ["Foul territory","The ball rolls under the padding by the line during practice.","Show the bench","Flag it for the crew"],
      ["Spin class","A slicing liner in warmups nearly takes a cap off.","Trade reads with a rookie","Ask for another dozen"],
      ["At the rail","A fan asks where to stand for a foul ball.","Draw a map together","Show the safest spot"],
      ["The long throw","Two coaches disagree on the right relay target.","Ask the cutoff crew","Compare stopwatch times"],
      ["Sun stripe","There’s one bright strip of sun along the line in warmups.","Lend a spare visor","Mark the trouble spot"]],
    "1B":[
      ["Dirt collection","A rookie keeps bouncing throws a foot short of first.","Run a scoop drill together","Set a chest-high target"],
      ["Holding close","The pitcher wants help spotting a runner’s first move.","Share a signal","Study the leadoff tape"],
      ["The stretch","The trainer spots your heel drifting off the bag in practice.","Pair up for footwork","Film a slow rep"],
      ["First base radio","Every runner wants a chat. A teammate asks how to stay focused.","Swap stories","Teach a reset routine"],
      ["Lefty mitt","A kid asks how to break in a huge first-base glove.","Play catch","Demonstrate the pocket"]]
  };
  const positionGroup = p => ["SS","2B"].includes(p) ? "MI" : ["3B","LF","RF"].includes(p) ? "COR" : p;
  for (const [group,pack] of Object.entries(drills)) pack.forEach(([title,text,a,b],i)=>{
    EVENTS.push({id:"field"+group+i,once:true,when:c=>positionGroup(c.p.pos)===group && c.n >= [2,12,32,65,110][i],
      make:()=>({title,text,choices:[["club",a,"Build chemistry"],["work",b,"Build manager trust"]]}),
      pick:(k,H,c)=>{
        if(k==="club") H.chem(.4); else H.trust(.4);
        H.news(`From the practice field: ${H.nm} worked on "${title.toLowerCase()}" with the coaches. ${H.nm.split(" ")[0]}'s answer: ${(k==="club"?a:b).charAt(0).toLowerCase()+(k==="club"?a:b).slice(1)}.`,"story","priya");
      }});
  });
  const replies = {
    grinder:["Put in extra work","Earn trust, lose a little rest","stayed after closing time. The last person out left the lights on."],
    quiet:["Talk privately","Build trust away from the cameras","waited until the microphones left. The manager pulled up a chair."],
    clown:["Break the tension","Help the room, risk a stern look","got a laugh out of the whole bench. The manager was still trying not to smile."],
    showman:["Take the microphone","Win fans, risk some trust","took the microphone. The clip reached the team bus before the player did."]
  };
  // where each personality's own answer makes sense, by story title
  const FITS = {
    clown: /disagreement|challenge|missed sign|trade|0 for|equipment|luggage|bus trouble|rain|group chat|team dinner|called third|Starlite|mattress|dress-up|gopher|superstition|bullpen cart|hotel breakfast|April baseball|cracked/i,
    showman: /commercial|podcast|interview|mic'd|big screen|radio|bobblehead|mascot|card show|hometown hero|column|bat flip|walk-up|on the record|everywhere|calling you|sign in the stands|charity|Derby/i,
    quiet: /disagreement|challenge|missed sign|trade|contract year|called third|group chat|0 for|almost call-up|next job|last one|when you're done|roommate|old teammate|thank-you|the ball\b|milestone|full circle|family|grandma/i,
    grinder: /0 for|film night|off day|day off|first base|almost call-up|contract year|rookie at your locker|mystery scout|disagreement|challenge|another shot|emergency batting|knees|reading day|midterms|has a plan/i
  };
  const personaFits = (p, title) => (FITS[p] || FITS.grinder).test(title || "");
  // Keep career-specific arcs and draw a stable subset of standalone stories.
  // Two linked decisions per route. A later season remembers the first answer.
  const returns = {
    film:["A VHS labeled 0 for 19","The local library wants to screen your worst college slump for a clinic.",
      "Show every swing","Invite only the coaches","A second screening",
      "A kid who watched all nineteen outs sends a first college hit on video.",
      "A coach wants to publish the private notes from that screening.",
      "Host a live breakdown","Give the tape to the team"],
    mentor:["Late bus","Your young teammate missed the last shuttle after staying to hit.",
      "Drive back for the rookie","Get the whole bus to turn around","Keys to the bus",
      "That rookie kept the parking receipt. It is framed next to a first big league bat.",
      "The bus driver retires today. The rookie has collected a signature from every passenger.",
      "Tell the story on air","Keep the reunion private"],
    spotlight:["Open microphone","Your old roommate catches a broadcaster rehearsing a spectacularly bad impression of your stance.",
      "Join the impression","Teach the real stance","The blooper reel",
      "The impression went viral. A charity game wants you both as captains.",
      "The broadcaster has a new segment explaining how hitters get set.",
      "Bring the cameras inside","Give the crew a day off"],
    press:["The empty seat","The beat reporter who covered your first spring is retiring.",
      "Read the first column aloud","Pass a signed scorebook around","Press box reunion",
      "That column is hanging at your old college. A student wants the untold version.",
      "The reporter sent the scorebook back. The last page is blank.",
      "Write a guest column","Ask your bench to finish it"],
    quiet:["Breakfast at six","A diner owner keeps the doors locked until your team has eaten in peace.",
      "Leave a signed menu","Wash the last shift of dishes","The last short stack",
      "The diner is closing. Your signed menu is up for auction.",
      "The diner is closing. The dishwasher still has your apron.",
      "Start a neighborhood benefit","Organize a team sendoff"],
    tour:["A suitcase full of dirt","The grounds crew has saved a pinch of infield from every stop on your farewell tour.",
      "Donate the collection","Carry it on the last trip","One last patch",
      "A youth field is mixing your collection into the batter’s box.",
      "You find the last envelope in your spring bag. The label says HOME.",
      "Throw out the first pitch","Invite the grounds crew"]
  };
  for(const [route,lines] of Object.entries(returns)){
    for(const part of [0,1]){
      const id="return-"+route+part;
      EVENTS.push({id,once:true,
        when:c=>c.level==="MLB" && (part ? c.year>c.returnStories?.[route]?.year :
          c.legacyDesk?.some(d=>d.k===route)),
        make:c=>({title:lines[part?4:0],
          text:part?lines[c.returnStories[route].first?5:6]:lines[1],
          choices:[["public",lines[part?7:2],"Fans"],["team",lines[part?8:3],"Clubhouse chemistry"]]}),
        pick:(k,H,c)=>{
          if(!part)(c.returnStories||={})[route]={year:c.year,first:k==="public"};
          if(k==="public")H.fans(1);else H.chem(.25);
          H.news(H.nm+" · "+lines[part?4:0]+" · "+lines[(part?7:2)+(k==="team"?1:0)]+".","story");
        }
      });
    }
  }
  // The same calendar slot can lead to a different off-field life. Keep baseball
  // decisions (injury, contract, roster, playing time) out of these story pools.
  const sideStories={
    grinder:[
      ["The last bucket","The batting cage motor quits with six teammates in line.","Hand toss until everyone hits","Organize an outdoor clinic"],
      ["The blue pencil","The scorer penciled in a hit. You saw the shortstop block a bad hop.","Save the film for the shortstop","Explain the hop on the radio"],
      ["Dawn patrol","A rookie keeps beating you to the field by exactly one minute.","Leave breakfast at the locker","Start an open sunrise workout"],
      ["Two inches of tape","Your equipment manager has a blister from wrapping everyone’s handles.","Teach the room to tape a bat","Film a grip tutorial"],
      ["The borrowed stopwatch","A coach finds your college stopwatch. The lap memory still works.","Run the old drill with the rookies","Post your slowest lap"],
      ["No power in the video room","The visiting clubhouse has a whiteboard and one marker.","Sketch the scouting report","Teach pitch shapes at the gate"]
    ],
    clown:[
      ["The backup mascot","The mascot loses a shoe in the warning track mud. A replacement is needed.","Send a cleat down the dugout rail","Finish the race in socks"],
      ["Weather delay","The tarp crew is playing invisible baseball. You’re up.","Recruit a bullpen umpire","Take an invisible curtain call"],
      ["The cheese incident","Someone is aging a wheel of cheddar in the bat fridge.","Host a clubhouse tasting","Name it after your longest slump"],
      ["Traveling trophy","The team prank award is a bowling ball. Nobody wants to check it.","Carry it onto the bus","Hold a trophy parade at baggage claim"],
      ["Bad autograph day","A child wants an autograph from the dugout water cooler.","Get the cooler its own locker","Stamp the lid with a giant X"],
      ["The wrong bobblehead","Your giveaway has the manager’s face and your stance.","Swap heads with the manager","Trade one to a fan for a hot dog"]
    ],
    quiet:[
      ["Lights in the library","The road hotel has a lending shelf full of old scorebooks.","Read one with your catcher","Leave a signed scorebook"],
      ["The last ferry","The deck is empty except for a teammate on a difficult call.","Wait nearby with coffee","Join the fans downstairs"],
      ["A better seat","The interpreter has been watching warmups from a stairwell.","Make room on the bench","Invite the interpreter to the broadcast"],
      ["The blank postcard","Someone slipped an old stadium postcard into your glove.","Write to your first coach","Mail a thank-you to the bleachers"],
      ["A Sunday off","A teammate needs someone to cover an afternoon appearance.","Take the whole shift","Lead a quiet hour at the ballpark"],
      ["One folding chair","A groundskeeper watches every sunset from the same spot.","Bring a second chair","Frame the view for the concourse"]
    ],
    showman:[
      ["Curtain call rehearsal","The youngest player practices tipping a cap in the elevator mirror.","Practice the timing together","Give the rookie the spotlight"],
      ["One take","The club wants a single continuous walk through the entire stadium.","Put the staff in every shot","Let a fan direct"],
      ["The wrong spotlight","The pregame spotlight lands on the bullpen cart instead of you.","Make the driver the star","Ride it to introductions"],
      ["Newspaper shoes","A designer prints old headlines on your cleats. One says STRUCK OUT FOUR TIMES.","Let the pitchers sign it","Wear the bad headline proudly"],
      ["Front row choreography","The front row copies every stretch you make.","Bring the bench into the routine","Conduct the whole section"],
      ["The golden microphone","The announcer hands you the microphone for the lineup.","Introduce the training staff","Let the kids call the batting order"]
    ]
  };
  for(const [style,events] of Object.entries(sideStories)){
    events.forEach(([title,text,club,publicity],i)=>{
      const id="persona-"+style+"-"+i;
      EVENTS.push({id,once:true,when:c=>c.level==="MLB" && c.p.personality===style && (c.svc||0)>=i*2,
        make:()=>({title,text,choices:[["club",club,"Clubhouse chemistry"],["public",publicity,"Fans"]]}),
        pick:(k,H,c)=>{
          if(k==="club")H.chem(.25);else H.fans(1);
          H.news(H.nm+" · "+title+" · "+(k==="club"?club:publicity)+".","story");
          (c.sideHistory||=[]).push({year:c.year,title,choice:k==="club"?club:publicity});
        }});
    });
  }
  const personalEvent=e=>e.id.startsWith("return-")||e.id.startsWith("persona-");
  function fits(c,e) {
    if(personalEvent(e)) return true;
    if (/^(field|mentee|vet|lastYear|contractYear|coachOffer|deadline|rookie)/.test(e.id)) return true;
    let h=17;
    for (const ch of [e.id,c.p.pos,c.p.style,c.p.personality,c.seed].join("|")) h=Math.imul(h^ch.charCodeAt(0),16777619);
    return (h>>>0)%100 < 45;
  }
  // an event whose condition can't be checked (a missing person, an old save) just doesn't happen
  function safe(e, car, x) { try { return !!e.when(car, x); } catch (err) { return false; } }
  // after a game: maybe one choice, maybe a news item. x: the game's line, plus extras
  function afterGame(car, x, r, H) {
    const t = car.crewInfo, s = car.crew;
    // the odd little news item: minor league life (and college), not the big leagues. Each one at most twice a career
    if (r() < 0.18 && car.level !== "MLB") {
      const col = car.level === "COL", pool = col ? COLLEGE_FLAVOR : FLAVOR, seen = car.flavor || (car.flavor = []), used = car.flavorN || (car.flavorN = {});
      // the complex league (rookie ball) plays at the club's own complex: no gate, no promo nights, no mascot, hardly a crowd
      const ok = pool.map((f, i) => i).filter((i) => !seen.includes((col ? "c" : "p") + i) && (used[(col ? "c" : "p") + i] || 0) < 2 && !(car.level === "R" && !col && GATE.has(i)) && (col || ((i !== 9 || cold(car)) && (i !== 6 || skid(car)))));
      if (ok.length) { const i = pick(r, ok), id = (col ? "c" : "p") + i; seen.push(id); used[id] = (used[id] || 0) + 1; if (seen.length > (col ? 2 : 9)) seen.shift(); H.news(pool[i](car, t, s), "fun"); }
    }
    if (car.pending.length || car.offers || r() > 0.38 || car.cool.anyEvent > car.n) return;
    // a joke lands once: gags with one punchline happen once a career, other stories at most twice (more only if
    // the story says so), some only once per level
    const times = car.evN || (car.evN = {}), atLv = car.evLv || (car.evLv = {});
    const ok = EVENTS.filter((e) => (e.once ? !car.seen[e.id] : !(car.cool[e.id] > car.n)) && (times[e.id] || 0) < (e.max || (GAG.has(e.id) ? 1 : 2)) && !(e.perLevel && atLv[e.id] === car.level) && fits(car,e) && safe(e, car, x));
    if (!ok.length) return;
    const special = ok.filter(e=>e.id.startsWith("field")||personalEvent(e));
    const fresh = ok.filter((e) => !car.seen[e.id]), e = pick(r, special.length ? special : fresh.length && r() < 0.7 ? fresh : ok), m = e.make(car, r);
    car.cool.anyEvent = car.n + 1; // never two games in a row
    car.seen[e.id] = 1; car.cool[e.id] = car.n + (e.cd || 999); times[e.id] = (times[e.id] || 0) + 1; atLv[e.id] = car.level;
    const [label,detail] = replies[car.p.personality] || replies.grinder;
    // the personality answer shows only where it fits the moment (never at practice-field drills)
    if (!e.id.startsWith("field") && !personalEvent(e) && personaFits(car.p.personality, m.title)) m.choices = [...m.choices,["persona",(PERSONALITY[car.p.personality] || PERSONALITY.grinder).name+" · "+label,detail]];
    car.pending.push({ id: e.id, story: true, ...tell(car, e.id, times[e.id] - 1, m) });
  }
  function resolve(car, ev, k, H, r) {
    const pick = ev.choices.find(a=>a[0]===k);
    if (!pick) return;
    const log = car.season.decisions ||= [];
    if (log.length < 3) log.push({title:ev.title,choice:pick[1],due:car.n+8+log.length*4});
    if (k==="persona") {
      const p = car.p.personality;
      if (p==="grinder") { H.trust(.5); H.form(-.02); }
      if (p==="quiet") H.trust(.3);
      if (p==="showman") { H.fans(3); H.trust(-.2); }
      if (p==="clown") { H.chem(.5); H.trust(-.1); }
      H.news(`${ev.title} · ${H.nm} ${replies[p][2]}`,"story","lou");
      return;
    }
    const e = EVENTS.find((x) => x.id === ev.id); if (e) e.pick(k, H, car, ev, r); }

  root.DingersCareerStory = { cold, crew, person, PERSONALITY, SONGS, CELEBRATIONS, BUILDS, SKIN_N, HAIR_N, HAIR_NAMES, WHISKERS, GEAR, SHOP, TROPHIES, EVENTS, nicknames, mangle, afterGame, resolve };
  if (typeof module !== "undefined" && module.exports) module.exports = root.DingersCareerStory;
})(typeof self !== "undefined" ? self : this);
