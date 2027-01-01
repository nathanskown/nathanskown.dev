/* Dingers: the people who keep watching. A handful of made-up accounts follow one player for a whole career, and they
   remember: a homer tonight brings up the first one, a title is still being argued about years later. Everything they say
   is read from the career (the scrapbook, the season line, tonight's box), so it is true, and nothing here changes a number.
   Also the longer lists other files draw from, so a line is not said twice, and second tellings of story cards that can
   come around again. */
(function (root) {
  "use strict";
  const S = root.DingersSim || (typeof require !== "undefined" ? require("./sim.js") : null);
  const pick = (r, a) => a[Math.floor(r() * a.length)], last = (c) => c.p.name.split(" ").slice(-1)[0], s = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  // the regulars. how: what each one cares about
  const WHO = { joe: ["@TheRealGrandpaJoe", "fan"], ruth: ["@RookieCardRuth", "fan"], nine: ["@SeatsInSection9", "fan"], sam: ["@ScorecardSam", "analyst"], bench: ["@BenchHimNow", "troll"] };

  /* ---------- posts under a bad night and a good one ---------- */
  function rough(c, g) {
    const n = last(c), L = g.line, o = g.opp;
    return ["Has anybody tried turning the bat off and back on?", "I’ve seen enough strikeouts to knit a sweater out of backwards Ks.", "The walk-up song is getting more airtime than the bat.", "I had “contact” on my bingo card. I have regrets.", "Requesting a wellness check on the sweet spot.", "Can we get the bat a better introduction to the ball?",
      "The breeze off those swings cooled my entire row.", "Good news for the bat. No scratches.", "I blinked and missed the at-bat. I’m told I missed nothing.", "My scorebook has started autofilling the K.", "Somebody check whether that bat came with instructions.", `${o} should send a thank-you card.`,
      "The catcher has never had such a restful evening.", "That slider has moved into the guest room.", "I could have struck out from here, and I’d have brought snacks.", "On the bright side, the helmet stayed on.", `Three hours of traffic for ${s(L.k, "strikeout")}. I’d do it again. I’d complain again.`, "The strike zone is the big rectangle. Happy to help.",
      `I’ve muted the word “${n}” until breakfast.`, "The on-deck circle got more action.", "Tonight’s swings were for exercise purposes only.", "I yelled “good eye” out of habit. It was not a good eye.", `If anyone finds ${n}’s timing, it was last seen on the road trip.`, "Every pitch looked like a fastball except the ones that weren’t.",
      "My dog chases fewer balls in the dirt.", "The hitting coach has aged two years since the first inning.", `Paging ${n}. Your swing is at lost and found.`, "This is why I record the game and watch the good ones.", "The batting gloves looked great, though.", "I have now seen that changeup in my sleep.",
      `Dear ${o} pitching staff, please pick on somebody else.`, "Not mad. Just posting.", "The bat rack called. It would like a word.", "Tough night to be the person holding the K cards. Ran out of tape.", "Tomorrow’s box score can’t come soon enough.", "I’m told baseball is a game of failure. Somebody is studying hard.",
      `${n} and the outside corner need couples counseling.`, "I left in the seventh and I’m still not home and I’m still annoyed.", "Whatever breakfast was, change it.", "If you need me I’ll be explaining the two-strike approach to my steering wheel."];
  }
  function good(c, g) {
    const n = last(c), L = g.line, o = g.opp;
    return [`My kid wrote ${c.p.name} on the back of a plain T-shirt after that second hit.`, "Every time I think I can sit through an at-bat, another base knock.", "I kept the ticket from that game. One day I want it signed.", "Those hits just settled a very long argument in our group chat.", "I owe somebody an apology about this swing.",
      `${L.h} hits and I was in line for a pretzel for one of them.`, `${o} tried the shift, the staredown and a mound visit. None of it worked.`, "That second one was a better swing than the first. I will not be taking questions.", "You know it’s a good night when the pen in my scorebook runs dry.", "The sound off that bat traveled up to row Z and sat down next to me.",
      "I told the whole section it was coming. I say that every time. This time counted.", `Somebody get ${n} a second helping of whatever that was.`, "Three rows of strangers high-fived me and I did nothing.", "The infielders have started guessing. It’s not going well.", "Swings like that are why I still have a landline to the ticket office.", `They’ll be drawing up a new plan for ${n} on the bus.`,
      "My nephew asked how to swing like that. I said start eleven years ago.", "Line drive, line drive, nap. A perfect evening.", "I’ve decided the lucky hat stays on all week.", "Nobody around me sat down between those hits.", `${n} is making this look like a chore somebody already finished.`, "That’s the version of this swing they put on the poster.",
      "The pitcher stared at the ball after the second one like it had told a secret.", "I clapped so hard my watch counted it as exercise."];
  }

  // the other bed in the room
  function roomie(c) {
    const n = last(c);
    return [`${n} set four alarms. I am awake for all four.`, `Asked ${n} for one sock. Was handed a single sock. No questions either way.`, `${n} practices the swing in the hallway mirror. The hallway has a dent now.`, "We split a pizza by batting average. I went to bed hungry.", `${n} left the porch light on for me. We don’t have a porch. It was the bathroom.`, "The hotel gave us one key. We’ve been a very close team lately.",
      "Found eye black on the pillowcase, the phone, and somehow the ceiling.", `${n} reads the pitching report out loud in a bedtime voice. It works.`, "Our thermostat has been traded to be named later.", "The bus seat between us is reserved for snacks. The snacks have better stats than me.", `Taught ${n} to iron. Learned that ${n} should not iron.`, "The front desk knows us as the two who asked for eleven towels.",
      "Quiet hours start at ten. The bat rack fell over at ten-oh-four.", `${n} wrote “see ball, hit ball” on the mirror. I shaved around it.`];
  }

  /* ---------- the regulars ---------- */
  // how a memory is put into a sentence. The scrapbook decides whether it happened
  const PAST = { proHit: "the first pro hit", proHR: "the first pro homer", promo1: "the first promotion", debut: "the big league debut", mlbHit: "the first big league hit", mlbHR: "the first big league homer", walkoff: "the first walk-off", slam: "the first grand slam", postHit: "the first October hit", allstarMLB: "the first All-Star nod", m100hr: "career homer 100", m500h: "hit number 500", m1000h: "hit number 1,000", draft: "draft night" };
  const phrase = (m) => (/^champ\d/.test(m.id) ? `the ${m.y} title` : PAST[m.id]);
  function remember(c, g, r) {
    const n = last(c), L = g.line, B = (c.book || []).filter((m) => m.y < c.year && phrase(m)); if (!B.length) return null;
    // tonight chooses the memory when it can: a homer brings up a homer
    const near = B.filter((m) => (L.hr && /HR$|hr$|^slam$/.test(m.id)) || (g.walkoff && m.id === "walkoff") || (g.post && (/^champ/.test(m.id) || m.id === "postHit"))), m = pick(r, near.length ? near : B), t = phrase(m), T = t[0].toUpperCase() + t.slice(1), yrs = c.year - m.y, ago = yrs === 1 ? "A year ago" : `${yrs} years ago`, club = m.team && m.team.length > 3 ? m.team : null;
    const out = [["joe", `${ago} I called my brother about ${t}. He still claims he saw it first.`], ["joe", `I’ve told my grandkids about ${t} so often that they correct me on the weather.`], ["ruth", `Somebody offered me three cards and a sandwich for my ${m.y} ${n}. I remember ${t}. No deal.`], ["ruth", `Reorganized the binder. The ${m.y} page falls open by itself. That’s ${t}.`],
      ["nine", `The people in front of me were in different seats for ${t}. That was ${m.y}. We compared ticket stubs until the fourth.`], ["nine", `New usher asked how long I’ve been coming. I said since before ${t}. He got me a cushion.`], ["sam", `Found my ${m.y} scorebook. ${T} is circled twice, and there’s mustard on it.`], ["sam", `${T} was ${s(yrs, "season")} ago. My handwriting has gotten worse. The swing hasn’t.`]];
    if (club) out.push(["ruth", `Wore the ${club} cap tonight, for ${t}. Two people knew why.`]);
    if (L.hr && c.career.hr > 1) out.push(["sam", `That makes ${c.career.hr} pro homers. I have every one in pencil, back to ${m.y}.`], ["joe", `They all look easy from the couch. ${T} didn’t. I was there.`]);
    if (L.k >= 2) out.push(["joe", `Rough one. There were rough ones before ${t}, too. I wrote those down as well.`]);
    return pick(r, out);
  }
  // the doubter, who keeps being wrong and keeps coming back. Once the season is long enough to argue about
  function doubt(c, r) {
    const n = last(c), x = c.season.stats, y = c.year, avg = x.ab ? (x.h / x.ab).toFixed(3).replace(/^0/, "") : "";
    if (x.ab < 90) return null;
    if (x.h / x.ab >= 0.285) return ["bench", pick(r, [`In April ${y} I said ${n} wouldn’t hit. ${avg}. I’d like to talk about April ${y}.`, `${avg}. I’ve changed my handle to @BenchHimLater. It won’t let me save it.`, `My ${y} prediction has been framed by my coworkers. It is not a compliment.`, `Fine. ${avg}. Somebody still had to ask the question.`, `I was early on this. In the wrong direction, but early.`, `I have drafted an apology to ${n}. It’s in a folder. The folder is locked.`])];
    if (x.h / x.ab < 0.225) return ["bench", pick(r, [`${avg} in ${y}. I don’t enjoy being right. I enjoy it a little.`, `I made a chart of ${n}’s ${y}. It’s a slide.`, `${avg}. This account writes itself.`, `I’d say I told you so, but I’ve said it every year and somebody would check.`, `Bench. Rest. Snack. Try again. That’s the whole plan and I give it away for free.`])];
    return null;
  }
  // at most one a game, and most games none. post returns false when it has been said before
  function regular(c, g, post) {
    if (c.level === "COL" || !c.season) return false;
    const r = S.rng(`${c.seed}|regular|${c.n}|${c.year}`), roll = r(); if (roll > 0.42) return false;
    const x = roll < 0.07 ? doubt(c, r) || remember(c, g, r) : remember(c, g, r); if (!x) return false;
    const w = WHO[x[0]]; return post(c, { who: w[0], kind: w[1], t: x[1], likes: Math.round((25 + c.fans * 4) * (0.6 + r())) });
  }

  /* ---------- more from the stands ---------- */
  const STANDS = ["The scoreboard operator waved at my kid. We are never leaving.", "Someone in our row is reading a mystery novel between pitches. She will not tell us who did it.", "The peanut vendor hit a guy nine rows up, left-handed, behind the back. Sign him.", "Our section has a retired umpire in it. He agrees with nobody.", "My scorecard says 6-4-3. My kid’s scorecard is a horse.",
    "Every foul ball that comes near us, the same man says “I had it.” He is holding two sodas.", "The tarp crew practiced today. In the sun. For fun, apparently.", "Lost a tooth, found a tooth, saw a triple play in warmups. Big day for my seven-year-old.", "The bullpen catcher has the best seat in the house and never once looks at the game.", "We brought a cake for the usher’s fiftieth year here. He asked us to keep the aisle clear.",
    "A pigeon has been standing on second base since the fifth. It has good leads.", "The organ player took a request from my grandmother. It was not a baseball song. Everybody knew the words.", "I can smell onions from four different directions. This is the good place.", "The person who yells “balk” has yelled “balk” at the anthem.", "There’s a kid here with a notebook full of pitchers’ first names and what they do with their left foot.",
    "My uncle keeps a stopwatch on the outfield grass. We don’t ask.", "They let the winners of the hat race do it again because it was close.", "The sunset is behind the left-field lights. The left fielder has my sympathy.", "Somebody’s phone went off during a full count and the entire section turned around like owls.", "First game for the couple next to us. They’ve asked where the goal is.",
    "The bat kid is faster than anybody in either lineup and I’ll hear no argument.", "I wore a jacket in July. I was right to.", "Whole row passed a twenty down to the hot dog guy and the change came back right. Faith restored.", "Two seats over is a guy who has been to every home opener since he was four. He’s ninety.", "The dugout phone rang and three people in the stands checked their pockets.",
    "The sprinkler came on early. The shortstop took it well.", "There is a very polite argument behind me about the infield fly rule. It’s in its second hour.", "The mascot is on its lunch break and just wants to sit. Let the mascot sit.", "Heard a kid explain a squeeze play to his mom using fries. Best breakdown I’ve heard all year.", "My seat is behind a pole. The pole and I have an understanding.",
    "They sell the good mustard on the third-base side only. I’ve said too much.", "The rain missed us by a parking lot.", "Somebody drew the starting pitcher’s windup in a flip book. All nine innings.", "Old couple in front of us keeps one scorecard and passes the pen. Forty years, they said.", "The new kid on the grounds crew just got a round of applause for a straight line.",
    "A paper airplane landed on the warning track and got the loudest cheer of the night.", "I came for the baseball and stayed because someone has my car blocked in.", "The guy selling programs knows every birthday in our row.", "My daughter wants to be the person who changes the numbers on the board. Honestly, same.", "Our seats squeak in a different key each. We’re working on a song."];

  // little scenes put together from a person and what they did: four hundred of them, so the stands never run dry
  const SEEN = ["My seat neighbor", "The kid in the rally cap", "An usher named Walt", "Somebody’s grandmother", "A dad with a baby on his chest", "The drummer in the bleachers", "The lemonade guy", "A guy in last decade’s jersey", "The scorekeeper two rows down", "A girl with a glove twice her size", "The man who always sits alone", "The bullpen cart driver", "A birthday kid in a paper crown", "The retired mail carrier in 14C", "A tourist with three cameras", "The lady with the radio", "A teenager in a mustard-stained jersey", "The night-shift nurse next to me", "A little league coach on a night off", "The loudest person in row nine"];
  const DID = ["just caught a foul ball in a hat and gave it to the smallest person around.", "has called the last four pitches out loud, and got three.", "stood up to leave, sat back down, and said “one more batter.”", "is teaching the whole row how to keep score.", "traded seats with a stranger so a family could sit together.", "started a wave. It lasted one section. It was a beautiful section.", "fell asleep in the fifth and woke up knowing the score.", "bought a round of peanuts for people nobody knows.", "reads the catcher’s signs better than the runner does.", "cheered so hard for a routine grounder that the whole row joined in.",
    "is keeping a tally of broken bats. We’re at two.", "wrote down the last out before it happened.", "waved at the center fielder for eight innings and finally got one back.", "knows the words to every jingle on the scoreboard.", "refuses to say the score out loud. House rules.", "is wearing two hats. One is for luck and one is for the weather.", "asked what a balk is, and now nobody around us is sure.", "held up a sign that just says “HI DAD.” The bullpen waved.", "dropped a hot dog, watched it land mustard side up, and took a bow.", "says this is the best game of the year. Said it last night, too."];
  const scenes = (r, n) => Array.from({ length: n }, () => `${pick(r, SEEN)} ${pick(r, DID)}`);

  /* ---------- letters: somebody saw tonight's game and wrote about it ---------- */
  // x: { opp, h, choice }: who you played, how many hits, and the last thing you decided that people heard about
  function letter(c, who, r, x) {
    const n = last(c), sig = `– ${who}`, town = c.p.town, hits = x.h ? s(x.h, "hit") : "no hits", past = (c.book || []).filter((m) => m.y < c.year && phrase(m)), m = past.length ? pick(r, past) : null;
    const L = [`My daughter kept score by herself for the first time tonight, against ${x.opp}. She gave you ${hits} and a smiley face. ${sig}`, `I drive a night route and you’re on the radio for most of it. ${x.opp} tonight, ${hits}. Good company either way. ${sig}`, `I’m nine. I saw you play ${x.opp}. How do you hold the bat so it doesn’t sting? ${sig}`, `We’ve had the same two seats since before the new scoreboard. ${x.opp} never gets easier. See you tomorrow. ${sig}`, `My hitting coach says to copy your feet, not your hands. I’m copying both. ${sig}`,
      `First game since my knee surgery. ${x.opp}, ${hits}, and I made it up every stair. ${sig}`, `Our whole class wrote to a player. I picked you because your number is ${c.p.num} and so is my locker. ${sig}`, `You tossed a ball to my brother before the ${x.opp} game. He sleeps with it. Send help. ${sig}`, `I run the scoreboard at the high school. We put your line up tonight: ${hits}. The janitor clapped. ${sig}`, `Went 0 for 3 today. Then I watched you play ${x.opp}. Going back out tomorrow. ${sig}`,
      `My grandfather can’t see the field anymore, so I tell him every pitch. He asks for your at-bats twice. ${sig}`, `Could you sign my scorebook? The ${x.opp} page. There’s jelly on it. That’s from before. ${sig}`];
    if (town) L.push(`Greetings from ${town}. The barber has your picture up. It’s your school picture. We’re sorry. ${sig}`, `The field in ${town} got new dirt. Somebody wrote your number in it before the first practice. ${sig}`);
    if (m) L.push(`I was there for ${phrase(m)}, in ${m.y}. I’ve been trying to write this letter ever since. ${sig}`, `My son was born the week of ${phrase(m)}. He’s ${s(c.year - m.y, "year")} old and he has opinions about your stance. ${sig}`);
    if (x.choice) L.push(`We talked about it at dinner, you know. “${x.choice}.” My mom would’ve done the same. My dad left the table. ${sig}`, `I read that you went with “${x.choice}.” I have a big choice coming up too. How did you know? ${sig}`);
    return L;
  }
  const FOLLOW = ["They read your answer out loud. Twice.", "The envelope is on the refrigerator now.", "They wrote back one word: “WOW.” The W’s are enormous.", "It’s in a frame, a little crooked.", "They took it to school. It came back laminated."];

  /* ---------- a story card that comes around again is told another way (its choices and what they do stay the same) ---------- */
  const AGAIN = {
    dinner: [["Team dinner, again", "Same crew, better restaurant. The pepper grinder has gotten bigger. The check is coming, and somehow it always lands near you."], ["The long table", "Nineteen of you, one table, and a waiter who has given up on names. The check arrives in a leather book. It goes around once and stops."]],
    menteeSlump: [["Another cold spell", (c) => `${c.people.mentee.name} has gone quiet again. You know what that means now. The box scores say two weeks without a hit he liked.`], ["He called this time", (c) => `Your phone rings at midnight. It's ${c.people.mentee.name}. He doesn't say what's wrong. He asks what you ate the night you broke out of yours.`]],
    menteeVisit: [["Three hours up the road", (c) => `The schedule gives you a day, and ${c.people.mentee.name} is starting tonight, three hours away. Last time, he pretended not to see you until the ninth.`], ["A seat behind the plate", (c) => `Another free day. ${c.people.mentee.name}'s mom has already texted you a section number.`]],
    rivalTalk: [[(c) => `${c.rival.name}, still talking`, (c) => `Somebody handed ${c.rival.name} a microphone again. Asked about you: "I don't think about it." Then four minutes about it.`]],
    trash: [[(c) => `${c.rival.name} saw the score`, () => `Your phone lights up in the clubhouse. It's a thumbs-up. Just a thumbs-up. After a night like that, it's worse than words.`]],
    kid: [["Another sign", "Same railing, different kid. This sign says \"I TRADED MY DESSERT FOR THIS SEAT.\" There's a drawing of your swing on it. The elbow is right."]],
    familyTown: [["Eleven of them, again", (c) => `They're back${c.p.town ? `, all the way from ${c.p.town}` : ""}. Same eleven, plus a baby in a tiny jersey. Your uncle has upgraded to two foam fingers.`]],
    rookieAsk: [["Another new face", "There's a new name on masking tape over the locker next to yours. He's reading the fire exit map so he has something to look at. You remember doing that."]],
    aceTalk: [[(c) => `${c.people.ace.name} remembers`, (c) => `${c.people.ace.name} told the pregame show he's been saving a pitch for you. You're ${c.people.ace.h2h.h} for ${c.people.ace.h2h.ab} in that matchup. He knows the number too.`]],
    reunion: [["Old stories, new town", (c) => `${c.people.colMate.name} is around for a couple of days. The stories from school get better every time. In this one, you both ran faster.`]],
    family: [["The group chat, part two", "62 new messages. Your cousin has made a sticker of your face from the strikeout. Your grandmother has used it eleven times."]],
    contractYear: [["Another last year", (c) => `The deal runs out this fall. You've done this before, and it still feels like playing with the clock showing. ${c.people.agent.name} has already changed ringtones.`]],
    bat: [["Another one gone", "The replacement for the replacement has a crack in it, right where your hands sit. You've stopped naming them."]],
    deadline: [["Deadline day", (c) => `It's that week again. ${c.people.agent.name} doesn't say hello. "Two calls this morning. Real ones. You've been through this. How loud do you want to be?"`]],
  };
  // n: how many times this card has already been told. m: the card as written
  function again(c, id, n, m) {
    const a = AGAIN[id]; if (!a || !n) return m; const x = a[Math.min(n, a.length) - 1];
    try { const f = (v) => (typeof v === "function" ? v(c) : v); return Object.assign({}, m, { title: f(x[0]), text: f(x[1]) }); } catch (e) { return m; }
  }
  const GERALD = ["Gerald the infield gopher has been spotted wearing a tiny cap. He is wintering well.", "Gerald the infield gopher has dug a second home behind the bullpen. It has a view.", "Gerald the infield gopher now has his own bobblehead. The head does not bobble. He was firm about that.", "Gerald the infield gopher did not see his shadow. Nobody asked him to look.", "A smaller gopher has been seen near second base. Gerald the infield gopher has declined to comment.", "The grounds crew left Gerald the infield gopher a holiday carrot. He left them a very neat pile of dirt."];
  const VETCAGE = [(n) => `${n} has been in the cage at 1 p.m. every day with the club's oldest veteran.`, (n) => `The lights in the cage come on at noon now. ${n} and the oldest bat on the club, same bucket of balls.`, (n) => `Overheard at the cage, from the club's oldest veteran to ${n}: "Again."`, (n) => `${n} is keeping a notebook of everything the old hands say. It's mostly about feet.`, (n) => `Two o'clock, an empty park, and ${n} taking pitches without swinging. The old-timer calls it homework.`, (n) => `The club's oldest veteran says ${n} asks better questions than the coaches do.`];

  const api = { phrase, rough, good, roomie, regular, remember, doubt, again, AGAIN, STANDS, scenes, letter, FOLLOW, GERALD, VETCAGE, WHO };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersCareerFans = api;
})(typeof self !== "undefined" ? self : globalThis);
