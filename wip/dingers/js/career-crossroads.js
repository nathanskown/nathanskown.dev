/* Dingers: Career mode's crossroads. Eight decisions real players face, each with something to lose either way. One plays at most
   once a season: a short scene, the question asked over it, another short scene for what you chose, and then, weeks or
   years later, a third for how it turned out. People, places and companies are made up. Pictures live in sets.js.
   Nothing here touches an at-bat: choices move trust, the clubhouse, fans, money, confidence and the people around you.
   Saved in car.cross: { done: { id: { k, y } }, due: [{ id, k, n, y, d }], y, n, cut }. A save from before this has none of it. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js"), ST = need("DingersCareerStory", "./career-story.js");
  const minors = (c) => ["A", "A+", "AA", "AAA"].includes(c.level), big = (c) => c.level === "MLB", upper = (c) => ["AA", "AAA", "MLB"].includes(c.level);
  const say = (x) => `“${x}”`, KIDS = ["Mateo", "Ava", "Jonah", "Priya", "Eli", "Rosie", "Theo", "Maya"];
  const plain = { wear: "plain" }, BACK = Math.PI;
  const box = (c) => c.cross || (c.cross = { done: {}, due: [] });

  // art: the drawing used where there's no 3D. open: the scenes before the question. ask: where the question is asked.
  // then[k]: the scene for each answer. later[k]: when it comes back, and what happens. A card is [heading, big line, words]
  const ROADS = [
    { id: "table", art: "trainer", when: (c) => minors(c) && !c.injury && c.proGames >= 8,
      open: [["trainer", "wide", "table"]], ask: ["trainer", "face", "sore"],
      make: (c, r) => ({ d: { who: ST.person(r) }, title: "Anything I should know?" }),
      cards: (c, d) => [["The trainer's room", "Nine days", `Your wrist has been sore since the last road trip. You've been taping it yourself, in the bathroom, with the door locked.`]],
      text: (c, d) => `${d.who}, the trainer, presses one thumb into your wrist and watches your face. ${say("Anything I should know?")} A scout from the big club flies in tomorrow.`,
      choices: () => [["tell", "Tell the truth", "Treatment starts tonight. The manager hears about it before the scout does"], ["hide", "“Never better”", "The scout sees you tomorrow. The wrist might heal by itself, or it might not"], ["wait", "“Ask me on Friday”", "Play for the scout, then come clean. The trainer won't love it"]],
      then: { tell: [["trainer", "wide", "sore"], ["Ice, then tape", "The truth", "Twenty minutes in the ice bucket. It hurts more than the wrist does."]],
        hide: [["tunnel", "wide", "walk"], ["The next night", "Never better", "You flex your fingers the whole way up the tunnel. Nobody's looking. You check again anyway."]],
        wait: [["trainer", "face", "table"], ["Until Friday", "A deal", "The trainer writes one word on a strip of tape and sticks it to your locker. FRIDAY."]] },
      pick: (k, H, c, d) => {
        if (k === "tell") { H.bump("dur", 1); H.trust(-0.4); H.news(`${H.nm} is getting treatment on a sore wrist. The scout from the big club watched two innings and left early.`); }
        else if (k === "hide") { H.rep(3); H.trust(0.4); H.news(`${H.nm} took a full round of batting practice in front of a scout. ${say("Looks healthy to me,")} the scout wrote.`); }
        else { H.rep(1.5); H.news(`${H.nm} played for the scout, then walked straight to the trainer's room on Friday.`); } },
      later: { tell: { in: 7, run: (c, H, d) => { H.trust(0.8); H.bump("cons", 1); return [["trainer", "wide", "look"], ["Seven games later", "Good as new", `${d.who} squeezes the wrist again. Nothing. ${say("You know how many players tell me the truth? I can count them on this hand.")} The manager heard that, too.`]]; } },
        hide: { in: 7, run: (c, H, d, r) => { if (r() < 0.5) { H.form(0.08); H.lead(0.5); return [["clubhouse", "face", "look", { stand: 1 }], ["Seven games later", "It went away", "You wake up and it doesn't hurt. You got away with it. You promise yourself you'd never do that again, and you nearly mean it."]]; }
          H.bump("dur", -2); H.trust(-0.9); H.form(-0.12); H.news(`The trainer found out about ${H.nm}'s wrist. So did the manager.`); return [["trainer", "face", "sore"], ["Seven games later", "It didn't go away", `You drop a coffee cup in front of the whole room. ${d.who} looks at the cup, then at you. ${say("How long?")} You tell the truth this time. It costs more now.`]]; } },
        wait: { in: 7, run: (c, H, d) => { H.trust(0.3); return [["trainer", "wide", "table"], ["Seven games later", "Friday came", `${d.who} kept the strip of tape. It's stuck to the cabinet now, next to the good scissors. ${say("You showed up. That's the part I remember.")}`]]; } } } },

    { id: "futures", art: "diner", when: (c) => minors(c) && c.proGames >= 14 && c.cash < 400000,
      open: [["diner", "booth", "talkTable", plain]], ask: ["diner", "face", "read2", plain],
      make: (c, r) => ({ d: { who: ST.person(r) }, title: "Ten percent of forever" }),
      cards: (c, d) => [["An all-night diner", "A napkin and a number", `${d.who} works for Frontrow Futures. ${say("We don't lend. We invest. You get money today. We get a small piece of every big league paycheck you ever cash.")}`]],
      text: () => `The contract is four pages long. If you never make the majors, you never owe a cent. If you do, they're with you for your whole career.`,
      choices: () => [["ten", "Sign for $150,000", "They keep 10% of every big league paycheck and bonus, for good"], ["five", "Sign for $60,000", "They keep 5%, for good"], ["no", "Slide it back", "No money tonight. Everything you earn later is yours"]],
      then: { ten: [["diner", "face", "write", plain], ["Page four", "Your name", "The pen is from a bank that isn't yours. The coffee's gone cold. You're richer than you've ever been."]],
        five: [["diner", "booth", "write", plain], ["Page four", "Half of a piece", `You cross out the ten and write a five. ${say("Smart,")} says the suit, in the voice of someone who still wins.`]],
        no: [["diner", "booth", "talkTable", { wear: "plain", extra: "none" }], ["The check comes", "You pay for your own pie", "$6.40. You leave ten. The contract stays on the table."]] },
      pick: (k, H, c) => {
        if (k === "no") { H.lead(1); H.trust(0.2); H.rel("agent", 8, "Turned down the futures deal"); H.news(`${H.nm} passed on a futures deal. ${say("Best meeting I was never in,")} said agent ${c.people.agent.name}.`); }
        else { const pct = k === "ten" ? 0.1 : 0.05; box(c).cut = { pct, paid: 0 }; H.cash(k === "ten" ? 150000 : 60000, "Frontrow Futures advance"); H.rel("agent", -6, "Signed a futures deal without asking"); H.news(`${H.nm} signed with Frontrow Futures: money now, ${pct * 100}% of every big league check later.`); } },
      later: { ten: { when: (c) => big(c) && box(c).cut?.paid > 0, run: (c, H) => cutScene(c, H) }, five: { when: (c) => big(c) && box(c).cut?.paid > 0, run: (c, H) => cutScene(c, H) },
        no: { when: (c) => big(c) && c.season.played >= 1, run: (c, H) => { H.form(0.06); H.rel("agent", 6); return [["clubhouse", "face", "read", { mlb: 1 }], ["Your first big league check", "All of it", "You read the number twice. Somewhere there's a contract with an empty line at the bottom. You think about that pie."]]; } } } },

    { id: "tell", art: "studio", when: (c) => upper(c) && c.proGames >= 20,
      open: [["video", "back", "watch", { yaw: BACK, wear: "plain" }]], ask: ["video", "face", "watch", { yaw: BACK, wear: "plain" }],
      make: (c, r) => ({ d: { who: ST.person(r) }, title: "The glove opens" }),
      cards: (c, d) => [["The video room, 1:15 a.m.", "Play it again", `${d.who} beat your club twice this month. You've watched the same six seconds forty times.`]],
      text: (c, d) => `There. Before the breaking ball, his glove opens a finger wider. Every time. It's fair game: you only used your eyes. And you're the only one who knows.`,
      choices: () => [["room", "Tell the whole room", "Everybody hits better. The more people know, the sooner he finds out"], ["coach", "Tell the hitting coach, quietly", "The staff decides who hears it. It'll last longer"], ["self", "Keep it to yourself", "An edge that's all yours, until somebody asks"]],
      then: { room: [["video", "back", "point", { yaw: BACK, extra: "film" }], ["The next afternoon", "Watch the glove", "You run it once and nobody sees it. You run it again and the whole room groans at the same time."]],
        coach: [["office", "wide", "listen"], ["Door closed", "Who else knows?", say("Just you.") + " The coach takes the clip, thanks you, and writes nothing down."],],
        self: [["video", "face", "smirk", { yaw: BACK, wear: "plain" }], ["1:40 a.m.", "Clear history", "You close the file and turn off the screen. The room goes black. You're smiling, and there's nobody to see it."]] },
      pick: (k, H) => {
        if (k === "room") { H.chem(0.8); H.lead(1); H.news(`The video room was standing room only this afternoon. ${H.nm} was running the remote.`); }
        else if (k === "coach") { H.trust(0.8); H.news(`${H.nm} had a closed-door meeting with the hitting coach. Both of them came out looking pleased.`); }
        else { H.form(0.1); H.news(`${H.nm} says there's no secret to seeing the ball well lately. Then smiles for slightly too long.`); } },
      later: { room: { in: 9, run: (c, H, d) => { H.fans(4); H.chem(0.3); H.news(`${d.who} has changed gloves. He won't say why.`); return [["dugout", "wide", "rail", { yaw: BACK }], ["Nine games later", "He knows", `Seven runs in two innings, the first time through. The next time, ${d.who} walks out with a brand-new glove and stares into your dugout. It was fun while it lasted.`]]; } },
        coach: { in: 9, run: (c, H) => { H.trust(0.5); H.rep(2); return [["dugout", "face", "railSmile", { yaw: BACK }], ["Nine games later", "Still works", "Three hitters know. All three have a double off him. The coach leans on the rail next to you and doesn't say a word."]]; } },
        self: { in: 9, run: (c, H, d, r) => { if (r() < 0.4) { H.form(0.06); return [["dugout", "face", "railSmile", { yaw: BACK, extra: "none" }], ["Nine games later", "Your secret", "Nobody ever asked. It's a strange kind of win. You'd like to tell someone."]]; }
          H.chem(-1); H.lead(-1); H.news(`A teammate found ${H.nm}'s notes on ${d.who}. The clubhouse had questions.`); return [["clubhouse", "wide", "sit"], ["Nine games later", "Your notebook", `It was open on the bench. GLOVE OPENS = CURVE, underlined twice, dated two weeks ago. ${say("You knew?")} says a teammate who struck out three times that night.`]]; } } } },

    { id: "seat", art: "bus", when: (c) => minors(c) && c.proGames >= 10,
      open: [["office", "wide", "listen", { wear: "" }]], ask: ["bus", "aisle", "listen", plain],
      make: (c, r) => ({ d: { who: ST.person(r) }, title: "The seat across the aisle" }),
      cards: (c, d) => [["After the game", "Close the door", `Manager ${c.crew.mgr} looks tired. ${say(`We're releasing ${d.who} in the morning. You two are close. I need you to keep it to yourself tonight.`)}`]],
      text: (c, d) => `Four hours of highway. ${d.who} is asleep across the aisle, with a phone in his hand and a photo of a rented house on it. He signs the lease tomorrow.`,
      choices: (c, d) => [["wake", "Wake him up", "He gets to hear it from a friend. You break a promise to the manager"], ["keep", "Keep your word", "The manager can trust you. Your friend finds out at 8 a.m."], ["ask", "Call the manager", "Ask for one more week. It may cost you, and it may not work"]],
      then: { wake: [["bus", "aisle", "talk", { wear: "plain", extra: "busUp" }], ["Mile 211", "Don't sign the lease", "He's quiet for a long time. Then he laughs, a little, and thanks you. You both watch the road until it gets light."]],
        keep: [["bus", "face", "window", plain], ["Mile 211", "You don't sleep", "You look at the window. The window looks back. At every exit you nearly say it."]],
        ask: [["bus", "wide", "phone", plain], ["Mile 211", "One more week", say("It's two in the morning,") + " says the manager. You know. You say it anyway."]] },
      pick: (k, H, c, d) => {
        d.ok = c.trust >= 0.3;
        if (k === "wake") { H.chem(0.9); H.trust(-1); H.news(`${d.who} was released this morning. He shook every hand in the clubhouse, and hugged ${H.nm} twice.`); }
        else if (k === "keep") { H.trust(0.8); H.chem(-0.7); H.news(`${d.who} was released this morning. He asked ${H.nm} one question on the way out: "Did you know?"`); }
        else if (d.ok) { H.trust(-0.3); H.chem(0.6); H.lead(1.5); H.news(`${d.who} was going to be released today. He wasn't. Nobody will say why.`); }
        else { H.trust(-0.7); H.chem(0.4); H.news(`${d.who} was released this morning. ${H.nm} went to bat for him and lost.`); } },
      later: { wake: { in: 16, run: (c, H, d) => { H.chem(0.3); H.form(0.05); return [["bedroom", "wide", "read", { clock: "10:12", wear: "plain" }], ["A letter", d.who, `He's coaching high school ball now, twenty minutes from home. ${say("You told me the truth when it cost you something. I tell my kids about that bus.")}`]]; } },
        keep: { in: 16, run: (c, H, d) => { H.lead(1); return [["bedroom", "face", "text", { clock: "10:12", wear: "plain", up: 1 }], ["A text", d.who, `${say("I was mad for a month. Then I got a team of my own and had to keep a secret like that. I get it now.")} You read it standing up.`]]; } },
        ask: { in: 8, run: (c, H, d) => { if (d.ok) { H.chem(0.8); H.trust(0.6); H.news(`${d.who}, nearly released last week, hit two homers last night.`); return [["clubhouse", "wide", "party", { up: 1, extra: "party" }], ["One week later", "Two homers", `${d.who} hits two out on the last night of his extra week. He keeps his job. He never finds out how close it was. You and the manager never mention it.`]]; }
          H.trust(0.4); return [["office", "face", "listen"], ["One week later", "The manager remembers", say("You were wrong to call me at two in the morning. You weren't wrong to call.")]]; } } } },

    { id: "bench", art: "ballpark", when: (c) => c.level !== "COL" && c.level !== "R" && c.proGames >= 12,
      open: [["dugout", "wide", "rail", { yaw: BACK }]], ask: ["dugout", "face", "rail", { yaw: BACK }],
      make: (c, r) => ({ d: { who: ST.person(r) }, title: "The benches clear" }),
      cards: (c, d) => [["Sixth inning", "Right between the numbers", `Your rookie homered last time up. This time ${d.who} puts a fastball in the middle of his back. The rookie takes one step toward the mound.`]],
      text: () => `Both dugouts are moving. You have one second to decide what kind of teammate you are.`,
      choices: () => [["first", "First one over the rail", "The room will never forget it. The league office will send a bill"], ["hold", "Get between them", "Stop it before it starts. You may catch an elbow"], ["stay", "Hold the rail", "You can't help from a suspension list. Somebody will notice you didn't move"]],
      then: { first: [["dugout", "leap", "charge", { yaw: BACK, extra: "rush" }], ["Sixth inning", "Over the rail", "Your cap comes off somewhere near the third-base line. Mostly it's shoving. Mostly."]],
        hold: [["dugout", "scrum", "hold", { yaw: BACK, over: 1, extra: "scrum" }], ["Sixth inning", "Everybody breathe", "One hand on your rookie, one hand on theirs. You say the same four words over and over: he's not worth it."]],
        stay: [["dugout", "face", "rail", { yaw: BACK, extra: "alone" }], ["Sixth inning", "Two at the rail", "It's you and the bullpen catcher, who has a bad hip. The whole park is on its feet. You don't let go of the rail."]] },
      pick: (k, H, c) => {
        if (k === "first") { H.chem(1); H.fans(5); H.trust(-0.4); H.cash(-Math.min(c.cash, big(c) ? 5000 : 150), "League fine"); H.news(`${H.nm} was first over the rail when the benches cleared. The league has mailed an invoice.`, "big"); }
        else if (k === "hold") { H.lead(2); H.trust(0.4); H.form(-0.03); H.news(`${H.nm} stood in the middle of a benches-clearing argument with both arms out, and nobody threw a punch.`, "big"); }
        else { H.trust(0.6); H.chem(-0.8); H.news(`The benches cleared last night. ${H.nm} stayed at the rail. People noticed.`); } },
      later: { first: { in: 10, run: (c, H, d) => { H.chem(0.4); return [["clubhouse", "wide", "sit", { mlb: 0 }], ["Ten games later", "The rookie pays", `The rookie has framed your fine and hung it over your locker. He tried to pay it. You wouldn't let him.`]]; } },
        hold: { in: 10, run: (c, H, d) => { H.lead(1); H.rep(2); H.fans(3); return [["tunnel", "face", "ring", { yaw: BACK }], ["Ten games later", d.who, `${say("I lost my grip, and I was too proud to say so. Tell the kid I'm sorry. And thanks for getting there first.")} You pass it on.`]]; } },
        stay: { in: 10, run: (c, H) => { H.chem(0.5); H.lead(0.5); return [["clubhouse", "face", "talk"], ["Ten games later", "You bring it up first", `You tell the room why you stayed. Half of them nod. The rookie says ${say("I'd rather have you in the lineup.")} It isn't forgiveness, but it's close.`]]; } } } },

    { id: "promise", art: "family", when: (c) => (c.level === "AAA" || big(c)) && c.age >= 23,
      open: [["tunnel", "face", "ring", { yaw: BACK }]], ask: ["tunnel", "wide", "ring", { yaw: 0.35 }],
      make: (c, r) => ({ d: { kid: KIDS[Math.floor(r() * KIDS.length)] }, title: "You promised" }),
      cards: () => [["Forty minutes to first pitch", "Three weeks early", `It's your brother-in-law, out of breath. Your sister's having the baby tonight. Not next month. Tonight.`]],
      text: () => `Last winter you promised her you'd be there. There's one flight. It leaves in an hour, and it's the biggest crowd of the season.`,
      choices: () => [["go", "Get on the plane", "Miss tonight's game. Keep the promise"], ["late", "Play, then take the red-eye", "You'll be there by breakfast, on no sleep"], ["call", "Stay, and call after the game", "The club needs you tonight. She'll say it's fine"]],
      then: { go: [["hospital", "wide", "cradle", plain], ["11:52 p.m.", "Six pounds, two ounces", "You ran the last three blocks. Your sister is laughing at you. Then she hands you the baby and you forget how to talk."]],
        late: [["hospital", "window", "glass", { wear: "plain", yaw: BACK, dawn: 1 }], ["6:20 a.m.", "Second row, on the left", "You've been awake for 25 hours. You put one hand on the glass. A very small hand moves. It's probably a coincidence."]],
        call: [["bedroom", "wide", "text", { clock: "11:48", wear: "plain", up: 1 }], ["11:48 p.m.", "A picture", `She sends eleven photos and one line: ${say("It's fine! Really. We saw you on TV.")} You look at the second sentence for a while.`]] },
      pick: (k, H, c, d) => {
        if (k === "go") { H.trust(-0.4); H.fans(4); H.form(0.1); H.news(`${H.nm} left the club last night for the birth of a sister's baby, ${d.kid}. Everyone's healthy. The manager: "Good."`); }
        else if (k === "late") { H.trust(0.4); H.form(-0.06); H.fans(2); H.news(`${H.nm} played nine innings, took the red-eye home, and met ${d.kid} at sunrise.`); }
        else { H.trust(0.8); H.form(-0.03); H.news(`${H.nm} stayed for the big game. A new family member, ${d.kid}, slept through it.`); } },
      later: { go: { years: 5, run: (c, H, d, r, y) => kidScene(c, H, d, y, "You were the first one to hold me.", 0.12) }, late: { years: 5, run: (c, H, d, r, y) => kidScene(c, H, d, y, "Mom says you smelled like an airplane.", 0.1) },
        call: { years: 5, run: (c, H, d, r, y) => { H.form(0.06); H.lead(0.5); return [["dugout", "kid", "meet", { yaw: BACK - 0.55, over: 1, extra: "kid" }], [`${y} years later`, d.kid, `Your sister is in the front row. ${d.kid} hides behind her, then doesn't. ${say("Are you the one from TV?")} You say yes. You take the week off this winter, and you go.`]]; } } } },

    { id: "flag", art: "press", when: (c) => big(c) && c.svc >= 1 && c.fans >= 35 && c.age <= 36,
      open: [["fitting", "back", "look", { yaw: BACK }]], ask: ["fitting", "face", "look", { yaw: BACK }],
      make: () => ({ d: {}, title: "Two jerseys" }),
      cards: () => [["A hotel ballroom", "They made it in your size", `The national team has a spot for you next March. Three weeks, a full house every night, and an anthem you'll be standing on the line for.`]],
      text: (c) => `It's also three weeks of spring training. Your club can't stop you. Manager ${c.crew.mgr} has only said ${say("It's your call,")} twice, and slower the second time.`,
      choices: () => [["go", "Play for the country", "The biggest crowds of your life. You miss most of camp"], ["camp", "Stay in camp", "Start the season ready. Watch the tournament on TV"], ["late", "Join if they reach the final rounds", "Camp first. You might never get the call"]],
      then: { go: [["fitting", "worn", "cap", { wear: "nation" }], ["One size, no alterations", "It fits", "The tailor steps back. Nobody in the room says anything for a second. Your mom is going to need a bigger picture frame."]],
        camp: [["office", "wide", "listen"], ["Back at the park", "I'll be in camp", `The manager nods and slides the spring schedule across the desk. Your name is already on it. It was there last week.`]],
        late: [["fitting", "face", "look", { yaw: BACK }], ["A handshake", "Keep it pressed", "They zip the jersey into a bag and write your name on it in pencil."]] },
      pick: (k, H) => {
        if (k === "go") { H.fans(5); H.trust(-0.4); H.news(`${H.nm} will play for the national team next March.`, "big"); }
        else if (k === "camp") { H.trust(0.8); H.fans(-2); H.news(`${H.nm} will skip the national team to stay in camp.`); }
        else { H.trust(0.2); H.news(`${H.nm} will start next spring in camp, with the phone switched on.`); } },
      later: { go: { years: 1, run: (c, H, d, r) => { const gold = r() < 0.4; H.fans(gold ? 10 : 5); H.rep(5); H.form(gold ? 0.1 : -0.05); H.memory("x-flag", { kind: "first", title: gold ? "Champions, for the country" : "Three weeks in March", head: gold ? "A medal and an anthem" : "Out in the semifinal, by one run", text: "Your club locker has two jerseys in it now." }); H.news(gold ? `${H.nm} came home from the tournament with a gold medal.` : `${H.nm}'s national team lost its semifinal by a run.`, "big");
          return [["fitting", "worn", gold ? "wave" : "cap", { wear: "nation", extra: "none", medal: gold ? 1 : 0 }], ["Last March", gold ? "Gold" : "One run short", gold ? "You know every word of the anthem. You can't get through any of them. The medal is heavier than you expected." : "Out in the semifinal, by a run. The whole team stands on the line until the lights go off. You'd do it again tomorrow."]]; } },
        camp: { years: 1, run: (c, H) => { H.bump("cons", 2); H.form(0.08); return [["bedroom", "wide", "watch", { wear: "plain", clock: "9:05" }], ["Last March", "On TV", "You watched every inning from a hotel bed in spring training, sitting on the edge of it. Then you came out swinging in April. Both of those things are true."]]; } },
        late: { years: 1, run: (c, H, d, r) => { if (r() < 0.45) { H.fans(8); H.form(0.08); H.news(`${H.nm} flew in for the final and was in the lineup that night.`, "big"); return [["fitting", "worn", "cap", { wear: "nation", extra: "none" }], ["Last March", "The phone rang", "Two days' notice. You got there with one bag and your own bat. You played the last two games, and you'll talk about them for forty years."]]; }
          H.trust(0.3); return [["clubhouse", "face", "text", { stand: 1, mlb: 1 }], ["Last March", "They lost early", `Out in the second round. The message says ${say("Next time.")} The jersey is still in the bag.`]]; } } } },

    { id: "cork", art: "clubhouse", when: (c) => (c.level === "AAA" || big(c)) && c.proGames >= 40,
      open: [["batroom", "wide", "bench"]], ask: ["batroom", "face", "bench"],
      make: (c, r) => ({ d: { who: ST.person(r) }, title: "It's not all wood" }),
      cards: (c, d) => [["The bat room", "It split in the cage", `You borrowed ${d.who}'s bat for one round of batting practice. It broke on the fourth swing. The middle isn't wood. It's cork.`]],
      text: (c, d) => `${d.who} is the best hitter on the club, and everybody's friend. He's also the one who drove you to the hospital when your dad was sick.`,
      choices: () => [["face", "Show him the pieces", "Give him one chance to stop, and to say so himself"], ["report", "Take it to the manager", "It's the rule. The club could lose its best hitter"], ["bury", "Put it in the dumpster", "Nobody ever has to know. Except you"]],
      then: { face: [["batroom", "two", "talkUp", { extra: "star" }], ["Five minutes later", "He sits down", `You put both halves on the bench and wait. ${say("How long have you known?")} About five minutes. ${say("What are you going to do?")} That's up to him.`]],
        report: [["office", "wide", "listen"], ["The manager's desk", "Two pieces", "The manager turns the bat over once and closes the blinds. " + say("You did right. It isn't going to feel like it.")]],
        bury: [["tunnel", "wide", "walk"], ["After midnight", "The long way out", "It makes a hollow sound going in. Of course it does."]] },
      pick: (k, H, c, d) => {
        if (k === "face") { H.lead(2); H.trust(-0.2); H.news(`${d.who} asked to use a new set of bats this week. He didn't say why. ${H.nm} didn't either.`); }
        else if (k === "report") { H.trust(1); H.chem(-1); H.news(`${d.who} has been suspended for an illegal bat. The club says it found the bat itself.`, "big"); }
        else { H.chem(0.4); H.form(-0.08); H.news(`${H.nm} was the last one out of the park last night. Security says the light in the bat room was on.`); } },
      later: { face: { in: 12, run: (c, H, d, r) => { if (r() < 0.65) { H.lead(1.5); H.chem(0.8); H.fans(3); H.news(`${d.who} admitted to using an illegal bat, and served his suspension. "A teammate gave me the chance to say it first."`, "big"); return [["video", "back", "watch", { yaw: BACK, tv: 1 }], ["Twelve games later", "He says it first", `You watch it by yourself, in the video room. ${d.who} tells the cameras everything, and doesn't say your name. Then he looks right into the lens and says thank you.`]]; }
          H.chem(-0.5); H.trust(-0.5); H.news(`${d.who} was caught with an illegal bat during a game. The league is asking who knew.`, "big"); return [["office", "face", "listen"], ["Twelve games later", "He didn't stop", `The next one split at home plate, on national TV. The manager has one question for you, and you already know what it is.`]]; } },
        report: { in: 12, run: (c, H, d) => { H.chem(0.7); H.lead(1); return [["clubhouse", "wide", "sit"], ["Twelve games later", "He's back", `${d.who} walks in, crosses the whole room, and sits down next to you. ${say("I'd have gone on doing it.")} It takes the room another week. It took him one day.`]]; } },
        bury: { in: 12, run: (c, H, d, r) => { if (r() < 0.5) { H.form(0.04); return [["batroom", "wide", "bench"], ["Twelve games later", "Nobody asked", `${d.who} keeps hitting. Every time the ball jumps off his bat, you listen to the sound it makes.`]]; }
          H.trust(-1); H.fans(-5); H.news(`${d.who}'s broken bat turned up. So did a photo of who threw it away.`, "big"); return [["press", "face", "talk"], ["Twelve games later", "Somebody kept the pieces", `A night janitor, a phone camera, a dumpster. The first question isn't about ${d.who}. It's about you.`]]; } } } },
  ];
  function cutScene(c, H) { const cut = box(c).cut; H.lead(0.5); return [["clubhouse", "face", "read", { mlb: 1 }], ["Your first big league check", `Minus ${Math.round(cut.pct * 100)}%`, `There's a second line on the stub now: Frontrow Futures. It'll be there on the next one, and the one after that. You remember what the first money felt like, too.`]]; }
  function kidScene(c, H, d, y, line, form) { H.form(form); H.fans(4); H.lead(1); H.memory("x-promise", { kind: "first", title: `${d.kid} comes to the game`, head: `${y} years after the phone call`, text: `A front-row seat, a jersey down to the knees, and one line: "${line}"` });
    return [["dugout", "kid", "meet", { yaw: BACK - 0.55, over: 1, extra: "kid" }], [`${y} years later`, d.kid, `There's a kid at the rail in your jersey. It comes down past the knees. ${say(line)} You carry ${d.kid} around the bases after the game, twice.`]]; }

  const road = (id) => ROADS.find((x) => x.id === id);
  const roll = (c, id) => S.rng(`${c.seed}|cross|${id}|${c.n}`);
  // after a game: something from before comes back, or a new crossroads opens. Never both, never over something else
  function afterGame(c, g, H) {
    if (c.level === "COL" || (g && g.post) || (c.scenes && c.scenes.length) || c.pending.length || (c.offers && c.offers.length)) return false;
    const X = box(c), i = X.due.findIndex((q) => { const e = road(q.id), l = e && e.later[q.k]; if (!l) return true; return l.when ? l.when(c) : l.years ? c.year >= q.y + l.years && c.season.played >= 2 : c.n >= q.n + l.in; });
    if (i >= 0) {
      const q = X.due.splice(i, 1)[0], e = road(q.id), l = e && e.later[q.k]; if (!l) return false;
      const [at, card] = l.run(c, H, q.d || {}, roll(c, q.id + "later"), c.year - q.y);
      (c.scenes || (c.scenes = [])).push({ id: "cross", art: e.art, at: [at], cards: [["set", ...card]] });
      return true;
    }
    if (X.y === c.year || c.season.played < 3 || (X.n != null && c.n - X.n < 8) || (c.season.debut && !big(c))) return false;
    const r = roll(c, "open"); if (r() > 0.22) return false;
    const ok = ROADS.filter((e) => { try { return !X.done[e.id] && e.when(c); } catch (err) { return false; } }); if (!ok.length) return false;
    open(c, ok[Math.floor(r() * ok.length)].id); return true;
  }
  function open(c, id) {
    const e = road(id), X = box(c), m = e.make(c, roll(c, id)); X.y = c.year; X.n = c.n;
    c.pending.push({ id: "x-" + id, cross: id, title: m.title, text: e.text(c, m.d), choices: e.choices(c, m.d), d: m.d });
  }
  function resolve(c, ev, k, H) {
    const e = road(ev.cross); if (!e || !e.then[k]) return; const X = box(c), d = ev.d || {};
    X.done[e.id] = { k, y: c.year }; e.pick(k, H, c, d, roll(c, e.id + "pick"));
    if (e.later[k]) X.due.push({ id: e.id, k, n: c.n, y: c.year, d });
  }
  // the futures company's share comes out of big league pay the moment it lands: how much, or 0
  function share(c, amt, t) { const cut = c.cross && c.cross.cut; return cut && amt > 0 && c.level === "MLB" && /salary|bonus/i.test(t || "") ? Math.round(amt * cut.pct) : 0; }
  // for the screen: the scene before the question, and the one after an answer
  const intro = (c, ev) => { const e = road(ev.cross); return { id: "cross", art: e.art, at: e.open, cards: e.cards(c, ev.d || {}).map((x) => ["set", ...x]) }; };
  const after = (ev, k) => { const e = road(ev.cross), [at, card] = e.then[k]; return { id: "cross", art: e.art, at: [at], cards: [["set", ...card]] }; };
  const ask = (ev) => road(ev.cross).ask;

  const api = { ROADS, afterGame, open, resolve, share, intro, after, ask };
  root.DingersCrossroads = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
