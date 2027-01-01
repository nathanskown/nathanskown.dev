/* Dingers: Career mode's crossroads. Fifteen decisions real players face, each with something to lose either way. One plays at most
   once a season: a short scene, the question asked over it, another short scene for what you chose, and then, weeks or
   years later, a third for how it turned out. People, places and companies are made up. Pictures live in sets.js.
   Nothing here touches an at-bat: choices move trust, the clubhouse, fans, money, confidence and the people around you.
   Saved in car.cross: { done: { id: { k, y, w, t, c, end } }, due: [{ id, k, n, y, w: the team you were on, d }], y, n, cut }. A save from before this has none of it. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js"), ST = need("DingersCareerStory", "./career-story.js");
  const minors = (c) => ["A", "A+", "AA", "AAA"].includes(c.level), big = (c) => c.level === "MLB", upper = (c) => ["AA", "AAA", "MLB"].includes(c.level);
  const say = (x) => `“${x}”`, KIDS = ["Mateo", "Ava", "Jonah", "Priya", "Eli", "Rosie", "Theo", "Maya"];
  const plain = { wear: "plain" }, BACK = Math.PI;
  // somebody new: never the name, or the surname, of anyone already in this career or in an earlier crossroads
  const sur = (n) => n.split(" ").pop();
  function fresh(c, r, also) {
    const known = [c.p.name, also, ...Object.values(c.crew || {}), ...Object.values(c.people || {}).map((p) => p && p.name), c.rival && c.rival.name, ...Object.values((c.cross && c.cross.done) || {}).map((d) => d.w)].filter((x) => typeof x === "string").map(sur);
    let n = ST.person(r); for (let i = 0; i < 24 && known.includes(sur(n)); i++) n = ST.person(r); return n;
  }
  const box = (c) => c.cross || (c.cross = { done: {}, due: [] });

  // art: the drawing used where there's no 3D. open: the scenes before the question. ask: where the question is asked.
  // then[k]: the scene for each answer. later[k]: when it comes back, and what happens. A card is [heading, big line, words]
  const ROADS = [
    { id: "table", art: "trainer", when: (c) => minors(c) && !c.injury && c.proGames >= 8,
      open: [["trainer", "wide", "table"]], ask: ["trainer", "face", "sore"],
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "Anything I should know?" }),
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
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "Ten percent of forever" }),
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
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "The glove opens" }),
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
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "The seat across the aisle" }),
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
        keep: { in: 16, run: (c, H, d) => { H.lead(1); return [["bedroom", "wide", "text", { clock: "10:12", wear: "plain", up: 1 }], ["A text", d.who, `${say("I was mad for a month. Then I got a team of my own and had to keep a secret like that. I get it now.")} You read it standing up.`]]; } },
        ask: { in: 8, run: (c, H, d) => { if (d.ok) { H.chem(0.8); H.trust(0.6); H.news(`${d.who}, nearly released last week, hit two homers last night.`); return [["clubhouse", "wide", "party", { up: 1, extra: "party" }], ["One week later", "Two homers", `${d.who} hits two out on the last night of his extra week. He keeps his job. He never finds out how close it was. You and the manager never mention it.`]]; }
          H.trust(0.4); return [["office", "face", "listen"], ["One week later", "The manager remembers", say("You were wrong to call me at two in the morning. You weren't wrong to call.")]]; } } } },

    { id: "bench", art: "ballpark", when: (c) => c.level !== "COL" && c.level !== "R" && c.proGames >= 12,
      open: [["dugout", "wide", "rail", { yaw: BACK }]], ask: ["dugout", "face", "rail", { yaw: BACK }],
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "The benches clear" }),
      cards: (c, d) => [["Sixth inning", "Right between the numbers", `Your rookie homered last time up. This time ${d.who} puts a fastball in the middle of his back. The rookie takes one step toward the mound.`]],
      text: () => `Both dugouts are moving. You have one second to decide what kind of teammate you are.`,
      choices: (c) => [["first", "First one over the rail", `The room will never forget it. The league will fine you $${big(c) ? "5,000" : "150"}`], ["hold", "Get between them", "Stop it before it starts. You may catch an elbow"], ["stay", "Hold the rail", "You can't help from a suspension list. Somebody will notice you didn't move"]],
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
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "It's not all wood" }),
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
    { id: "wall", art: "ballpark", when: (c) => c.level !== "COL" && c.level !== "R" && ["LF", "CF", "RF"].includes(c.p.pos) && c.proGames >= 15,
      open: [["track", "wide", "drift", { yaw: BACK }]], ask: ["track", "face", "drift", { yaw: BACK }],
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "Three steps from the wall" }),
      cards: (c, d) => [["Ninth inning, two outs", "Going back", `Rookie ${d.who} has thrown every pitch tonight. He's one out from the best night of his life, and this one is over your head.`]],
      text: () => `Dirt under your shoes. Then the wall. The padding is two inches thick, and what's behind it isn't padding.`,
      choices: () => [["crash", "Go through the wall", "You'll probably catch it. You'll feel it tomorrow, or longer"], ["brace", "One hand out, find the wall first", "Safer. The ball may not wait for you"], ["pull", "Pull up and play the bounce", "Your body is worth more than one out. He'll be watching"]],
      then: { crash: [["track", "wide", "crash", { yaw: BACK }], ["Ninth inning", "The whole wall shakes", "You don't remember the landing. You remember looking in your glove."]],
        brace: [["track", "side", "reach", { yaw: BACK }], ["Ninth inning", "One hand, one glove", "Your bare hand finds the pad. Your glove goes up without you looking. For half a second nobody in the park breathes."]],
        pull: [["track", "wide", "bounce", { yaw: BACK }], ["Ninth inning", "Off the top", "It hits the padding and drops at your feet. You throw it in. The rookie has both hands on his head."]] },
      pick: (k, H, c, d, r) => {
        d.ok = k === "crash" || (k === "brace" && r() < 0.55);
        if (k === "crash") { H.chem(0.8); H.fans(5); H.bump("dur", -2); H.form(-0.05); H.news(`${H.nm} ran straight into the outfield wall and came down with the ball. The wall has a dent.`, "big"); }
        else if (k === "brace") { H.lead(1); if (d.ok) { H.chem(0.5); H.fans(3); H.news(`${H.nm} found the wall with one hand and the last out with the other.`); } else { H.chem(0.1); H.news(`${H.nm} got a glove on it at the wall, and that was all. ${say("Nobody gets closer than that,")} said ${d.who}.`); } }
        else { H.trust(0.5); H.chem(-0.6); H.news(`A ball off the wall cost ${d.who} the last out last night. ${H.nm} played the bounce.`); } },
      later: { crash: { in: 7, run: (c, H, d, r) => { H.chem(0.3); if (r() < 0.6) { H.fans(3); return [["track", "wide", "look", { yaw: BACK }], ["Seven games later", "They left the dent", `The grounds crew was going to fix it. ${d.who} asked them not to. There's a strip of tape next to it now, with your number on it.`]]; }
          H.bump("dur", -1); return [["trainer", "face", "sore"], ["Seven games later", "Still sore", `You can't lift a coffee cup with your left hand. ${d.who} brings you one every morning, with a straw in it. ${say("Would you do it again?")} You both know.`]]; } },
        brace: { in: 7, run: (c, H, d) => { H.trust(0.5); return d.ok ? [["clubhouse", "face", "read"], ["Seven games later", "The ball", `${d.who} gives you the last-out ball. He's already written on it. ${say("One hand for the wall. One hand for me.")}`]] : [["clubhouse", "wide", "sit"], ["Seven games later", "He finishes one", `${d.who} gets his last out tonight, on a ground ball. He finds you first. ${say("Didn't need you to hit a wall this time.")}`]]; } },
        pull: { in: 7, run: (c, H, d) => { H.chem(0.5); return [["dugout", "face", "rail", { yaw: BACK }], ["Seven games later", "He asks", `${d.who} leans on the rail next to you. ${say("Could you have got there?")} Maybe. ${say("Okay,")} he says. ${say("Thanks for not lying.")}`]]; } } } },

    { id: "gate", art: "fans", when: (c) => c.level !== "COL" && c.level !== "R" && c.proGames >= 18,
      open: [["office", "wide", "listen"]], ask: ["gate", "wide", "look", { wear: "plain", extra: "family" }],
      make: (c, r) => ({ d: { kid: KIDS[Math.floor(r() * KIDS.length)], h: 6 + Math.floor(r() * 5) }, title: "They drove all night" }),
      cards: (c, d) => [["The night before", "You're off tomorrow", `Manager ${c.crew.mgr} slides the lineup card over. Your name isn't on it. ${say("Your legs are gone. Sit one. That's not a question.")}`]],
      text: (c, d) => `At the players' gate the next morning there's a dusty car and a hand-painted sign. It took them ${d.h} hours. ${d.kid} is seven and wearing your shirt. They have tickets for today only.`,
      choices: () => [["ask", "Ask to play", "Go back on what the manager told you, tired legs and all"], ["hour", "Give them your morning", "You won't play, but they'll never forget it. Not much rest"], ["door", "Wave, and go rest", "It's what the day is for. They came a long way"]],
      then: { ask: [["office", "face", "listen"], ["The manager's office", "One more time", `He looks at your legs. He looks out the window at the sign. He says a word you can't print.`]],
        hour: [["dugout", "kid", "meet", { yaw: BACK - 0.55, over: 1, extra: "kid" }], ["Before the gates open", "The whole tour", (c, d) => `${d.kid} sits in every seat in the dugout. All of them. Then runs the bases, touches home, and asks if that counts.`]],
        door: [["gate", "face", "wave", { wear: "plain", extra: "family" }], ["The players' gate", "A wave", "You sign the sign. You're inside in forty seconds. The door is heavier than usual."]] },
      pick: (k, H, c, d) => {
        d.ok = c.trust >= 0.2;
        if (k === "ask") { if (d.ok) { H.fans(5); H.form(-0.07); H.trust(-0.2); H.news(`${H.nm} was off, and then wasn't. The manager blamed ${say("a very small lawyer at the gate.")}`); } else { H.trust(-0.6); H.fans(2); H.news(`${H.nm} asked back into the lineup and was told no, twice.`); } }
        else if (k === "hour") { H.fans(4); H.lead(1); H.form(-0.02); H.news(`On a day off, ${H.nm} gave a full ballpark tour to one family from ${d.h} hours away.`); }
        else { H.form(0.1); H.bump("dur", 1); H.news(`${H.nm} got a full day off, feet up, phone off.`); } },
      later: { ask: { in: 11, run: (c, H, d) => { H.fans(3); return [["bedroom", "wide", "read", { clock: "9:20", wear: "plain" }], ["A letter, in crayon", d.kid, d.ok ? `It's a drawing of you, twice as tall as the ballpark. ${say("I saw you play. My dad slept the whole way home. Mom drove.")}` : `It's a drawing of you on the bench. You're waving. ${say("You asked. The man at the gate told us. That was nice.")}`]]; } },
        hour: { years: 2, run: (c, H, d, r, y) => { H.fans(5); H.form(0.08); H.memory("x-gate", { kind: "first", title: "The family at the gate", head: `${d.h} hours each way`, text: `${d.kid} came back ${y} years later, still in your shirt.` }); return [["gate", "wide", "wave", { wear: "plain", extra: "family" }], [`${y} years later`, "The same dusty car", `Same gate, same sign, one number painted over. ${say("We moved,")} says ${d.kid}. ${say("It's only two hours now. We're going to come a lot.")}`]]; } },
        door: { in: 11, run: (c, H, d, r) => { if (r() < 0.5) { H.form(0.05); return [["clubhouse", "face", "look", { stand: 1 }], ["Two weeks later", "Fresh legs", "You beat out a slow roller in the eighth. Your legs feel brand new. You think about the car for a second, and then you're on first."]]; }
          H.fans(-2); H.lead(0.5); return [["clubhouse", "face", "text", { stand: 1 }], ["Two weeks later", "A photo", `Somebody posted it: ${d.kid} asleep against the gate, holding a signed sign. Nobody's angry. That's the worst part. You mail a bat.`]]; } } } },

    { id: "winter", art: "airport", when: (c) => minors(c) && c.level !== "A" && c.proGames >= 25 && c.age <= 29,
      open: [["clubhouse", "wide", "sit"]], ask: ["clubhouse", "face", "sit"],
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "Summer, twice" }),
      cards: (c, d) => [["The end of a long road trip", "A postcard on your chair", `${d.who} played down there last winter. It's an island. The outfield fence is painted by hand, and behind it is the sea.`]],
      text: () => `They want you for the winter season: forty games, starting two weeks after yours ends. You haven't been home since spring. Your body has some thoughts about it too.`,
      choices: () => [["go", "Play all winter", "Loud crowds and forty more games. No rest at all"], ["rest", "Go home", "Sleep. Heal. Somebody else plays in the sun"], ["half", "Go for the first month", "Twenty games, then home for the holidays. The team may not like it"]],
      then: { go: [["winter", "wide", "look", { wear: "winter", extra: "island" }], ["You say yes", "A preview", "That night you look up the ballpark. Four thousand seats, a brass band, and a rooster that nobody seems to own."]],
        rest: [["yard", "wide", "look", plain], ["You say no", "Home, soon", "You picture it: your own bed, a lawn that needs cutting, and a phone that doesn't ring."]],
        half: [["clubhouse", "face", "text", { stand: 1 }], ["You say maybe", "Until the holidays", `The answer takes two days to come back. ${say("One month. Then we find somebody who stays.")}`]] },
      pick: (k, H) => {
        if (k === "go") { H.rep(3); H.trust(-0.2); H.news(`${H.nm} will play winter ball this year: forty games, one island, no snow.`); }
        else if (k === "rest") { H.trust(0.5); H.bump("dur", 1); H.news(`${H.nm} turned down winter ball. ${say("My plan is a couch,")} was the full statement.`); }
        else { H.rep(1); H.news(`${H.nm} will play the first month of winter ball, then go home.`); } },
      later: { go: { years: 1, run: (c, H, d, r) => { H.bump("cons", 2); H.fans(4); H.memory("x-winter", { kind: "first", title: "The winter on the island", head: "Forty games by the sea", text: "A brass band, a rooster, and a home run that landed in the water." });
          if (r() < 0.6) { H.form(0.08); H.rep(3); return [["winter", "wide", "party", { wear: "winter", extra: "islandUp" }], ["Last winter", "Champions of the island", "They carried you to the beach. You still have sand in one of your gloves. You've never been so tired, or so sure you can play."]]; }
          H.bump("dur", -2); H.form(-0.06); return [["winter", "face", "look", { wear: "winter", extra: "none" }], ["Last winter", "Game forty", "You loved every day of it. By the last week you were taping both knees. Spring came fast, and your legs noticed."]]; } },
        rest: { years: 1, run: (c, H) => { H.form(0.1); H.bump("dur", 1); return [["yard", "face", "look", plain], ["Last winter", "Four months at home", "You fixed the gate. You learned to cook one thing. You showed up in spring before anyone else, and nothing hurt."]]; } },
        half: { years: 1, run: (c, H, d, r) => { H.bump("cons", 1); H.form(0.05); return r() < 0.5 ? [["winter", "wide", "wave", { wear: "winter", extra: "island" }], ["Last winter", "Twenty games", "The band played you all the way to the taxi. You were home in time to carve the turkey. You carved it badly."]] : [["winter", "face", "look", { wear: "winter", extra: "none" }], ["Last winter", "They won it without you", `You watched the final on a phone, at your mom's table. ${d.who} sent a photo of the trophy with one empty chair next to it.`]]; } } } },

    { id: "counter", art: "diner", when: (c) => c.level !== "COL" && c.cash >= 90000 && c.proGames >= 30,
      open: [["diner", "booth", "talkTable", { wear: "plain", extra: "dot", day: 1 }]], ask: ["diner", "face", "read2", { wear: "plain", extra: "dot", day: 1 }],
      make: () => ({ d: {}, title: "The last pie" }),
      cards: (c) => [[c.p.town ? `An off day in ${c.p.town}` : "An off day at home", "Same booth", `Dot fed you after every game from age nine. She never once let your folks pay after a loss. She sits down across from you, and Dot never sits down.`]],
      text: () => `The diner closes at the end of the month. She's not asking for anything. She's very careful to say so. The numbers are on a sheet of paper, and they aren't good.`,
      choices: () => [["buy", "Buy half for $60,000", "You'd be partners. Most restaurants don't make it"], ["give", "Give her $15,000, no strings", "It might buy a year. You won't see it again"], ["listen", "Just listen", "It's not your job to save it. Order the pie"]],
      then: { buy: [["diner", "booth", "write", { wear: "plain", extra: "dot", day: 1 }], ["Back of a place mat", "Partners", `She writes the whole contract on a place mat. Rule one: you don't touch the grill. There isn't a rule two.`]],
        give: [["diner", "booth", "talkTable", { wear: "plain", extra: "dot", day: 1 }], ["Under the saucer", "Folded once", "She finds the check after you've stood up. She says your full name, all of it, the way your mother does."]],
        listen: [["diner", "face", "read2", { wear: "plain", extra: "dot", day: 1 }], ["One more slice", "Forty-one years", "She tells you about the first day. You've never heard it. You're there until they turn the chairs up."]] },
      pick: (k, H) => {
        if (k === "buy") { H.cash(-60000, "Half of Dot's diner"); H.fans(3); H.news(`${H.nm} is now half-owner of a diner. The other half, Dot, says ${H.nm} is ${say("not allowed behind the counter.")}`); }
        else if (k === "give") { H.cash(-15000, "Dot's diner"); H.form(0.04); H.news(`Dot's diner is staying open a while longer. Dot won't say how. ${H.nm} won't either.`); }
        else { H.form(0.02); H.news(`Dot's diner is closing after forty-one years. ${H.nm} was one of the last to leave.`); } },
      later: { buy: { years: 1, run: (c, H, d, r) => { if (r() < 0.55) { H.cash(95000, "Your half of Dot's diner"); H.fans(4); H.memory("x-diner", { kind: "first", title: "Half a diner", head: "The place mat contract", text: "It's framed by the register now. Rule one still stands." }); return [["diner", "booth", "talkTable", { wear: "plain", extra: "dot", day: 1 }], ["A year later", "A line out the door", `There's a sandwich named after you. It has too much on it. Dot slides over an envelope with your half: $95,000. ${say("Don't get used to it.")}`]]; }
          H.lead(1); H.fans(2); return [["diner", "wide2", "talkTable", { wear: "plain", extra: "none", closed: 1 }], ["A year later", "Chairs up", `It lasted eleven more months. Your money's gone. Dot saved you the booth: the actual booth. It's in a truck outside. ${say("Best year we ever had,")} she says.`]]; } },
        give: { years: 1, run: (c, H, d, r) => { H.fans(3); H.form(0.06); if (r() < 0.5) H.cash(15000, "From Dot"); else return [["bedroom", "wide", "read", { clock: "8:30", wear: "plain" }], ["A year later", "A photograph", `Dot's last day, the whole town on the sidewalk. On the back, in pencil: ${say("You gave us one more summer. Everybody knows. I told them.")}`]]; return [["diner", "booth", "talkTable", { wear: "plain", extra: "dot", day: 1 }], ["A year later", "Paid in full", `She counts out $15,000 in fives and tens. You tell her it was a gift. She tells you to hold out your hands.`]]; } },
        listen: { years: 1, run: (c, H) => { H.form(0.04); return [["diner", "wide2", "listen", { wear: "plain", extra: "none", closed: 1 }], ["A year later", "For lease", "The new people haven't moved in yet. Somebody lets you sit in the booth for a minute. It still smells like coffee."]]; } } } },

    { id: "posts", art: "phone", when: (c) => (c.level === "AAA" || big(c)) && c.fans >= 25 && c.age <= 31,
      open: [["bedroom", "wide", "read", { clock: "6:55", dawn: 1, wear: "plain" }]], ask: ["bedroom", "face", "read", { clock: "6:55", dawn: 1, wear: "plain" }],
      make: (c, r) => ({ d: { who: fresh(c, r) }, title: "You were seventeen" }),
      cards: () => [["6:55 a.m.", "214 messages", "You had a big night, so people got curious. Somebody scrolled all the way back. You'd forgotten the account existed."]],
      text: (c, d) => `The posts are yours. They're cruel, and they're about a classmate: ${d.who}. You thought you were being funny. Two million people have read them since midnight.`,
      choices: () => [["room", "Talk to the team first", "Stand up in the room before you face a camera. No script"], ["agent", "Let your agent write something", "Careful, quick and safe. It won't sound like you"], ["del", "Delete it all and say nothing", "It might blow over. Somebody already saved it"]],
      then: { room: [["clubhouse", "wide", "talkUp", { up: 1 }], ["Before batting practice", "No script", "You say what you wrote, out loud. You say it was yours. Nobody helps you, and you're glad they don't."]],
        agent: [["press", "face", "talk"], ["Noon", "A statement", `It has the word ${say("regret")} in it twice and the word ${say("sorry")} not at all. You read it off a card. You hear it as you read it.`]],
        del: [["bedroom", "face", "read", { clock: "7:10", dawn: 1, wear: "plain" }], ["7:10 a.m.", "Are you sure?", "The phone asks if you're sure. You press yes. It's gone from your phone. It isn't gone."]] },
      pick: (k, H, c, d) => {
        if (k === "room") { H.fans(-3); H.chem(0.5); H.lead(1.5); H.news(`${H.nm} apologized to the team, then to the cameras, for cruel posts written at seventeen. ${say("I wrote them. There's no other half to this sentence.")}`, "big"); }
        else if (k === "agent") { H.fans(-4); H.chem(-0.2); H.news(`${H.nm}'s agency released a statement about old posts. It was 90 words long.`); }
        else { H.fans(-6); H.chem(-0.5); H.news(`${H.nm} deleted an old account this morning and took no questions.`); } },
      later: { room: { in: 13, run: (c, H, d) => { H.fans(6); H.form(0.05); return [["tunnel", "face", "ring", { yaw: BACK }], ["Thirteen games later", d.who, `${d.who} teaches seventh grade now. You talk for an hour. ${say("I played your apology for my class. Then we talked about what you should've done at seventeen.")}`]]; } },
        agent: { in: 13, run: (c, H, d) => { H.lead(1); H.fans(2); return [["bedroom", "wide", "read", { clock: "10:40", wear: "plain" }], ["Thirteen games later", "One line", `${d.who} wrote back to the statement: ${say("Is there a version where you say it?")} You write one yourself. It takes four tries. It's three sentences long.`]]; } },
        del: { in: 13, run: (c, H, d, r) => { if (r() < 0.45) { H.form(-0.03); return [["clubhouse", "face", "look", { stand: 1 }], ["Thirteen games later", "It blew over", "Nobody asks anymore. You keep waiting for somebody to ask."]]; }
          H.fans(-4); H.trust(-0.4); return [["press", "face", "talk"], ["Thirteen games later", "They kept a copy", `The first question is about the posts. The second one is about why you deleted them. The second one is harder.`]]; } } } },

    { id: "sayso", art: "office", when: (c) => big(c) && c.svc >= 3 && c.season.played >= 8 && c.fans >= 30,
      open: [["suite", "wide", "look", { yaw: BACK, wear: "plain" }]], ask: ["suite", "face", "listenUp", { yaw: BACK, wear: "plain" }],
      make: (c, r) => { const who = fresh(c, r), next = fresh(c, r, who); return { d: { who, next, mgr: c.crew.mgr }, title: "The owner's question" }; },
      cards: (c, d) => [["The owner's suite, after the game", "Sit anywhere", `You've never been up here. The field looks like a toy. ${d.who}, who owns all of it, pours two glasses of water and doesn't drink either one.`]],
      text: (c, d) => `${say(`I'm thinking of letting ${d.mgr} go. The players talk to you. Is it him?`)} ${d.mgr} wrote your name in the lineup this morning. He doesn't know you're here.`,
      choices: (c, d) => [["back", "“He's the right manager”", "Put your name next to his. If it goes wrong, it's yours too"], ["go", "“It's time”", "It might help the club. It will get out who said it"], ["pass", "“That's your job, not mine”", "Stay out of it. Owners remember that as well"]],
      then: { back: [["suite", "wide", "talkUp", { yaw: BACK, wear: "plain" }], ["The owner's suite", "Say why", "So you say why. You talk for ten minutes. You didn't know you had ten minutes in you."]],
        go: [["suite", "face", "look", { yaw: BACK, wear: "plain", extra: "none" }], ["The owner's suite", "Two words", "The owner nods, as if you'd only confirmed the weather. Down on the field, one man is still picking up baseballs. You know who it is."]],
        pass: [["tunnel", "wide", "walk"], ["The long way down", "No answer", `${say("That's an answer,")} says the owner, as the elevator closes. You think about it for eleven floors.`]] },
      pick: (k, H, c, d) => {
        if (k === "back") { H.lead(1.5); H.trust(0.5); H.news(`${d.mgr} is staying, the club says. ${say("The room spoke up for him.")}`, "big"); }
        else if (k === "go") { H.chem(-0.6); H.lead(-0.5); H.news(`Reports: ownership is asking players about ${d.mgr}'s future.`, "big"); }
        else { H.lead(0.3); H.news(`${H.nm} was seen leaving the owner's level last night, and said the view was ${say("very high up.")}`); } },
      later: { back: { in: 10, run: (c, H, d, r) => { if (r() < 0.6) { H.chem(0.8); H.trust(0.8); return [["office", "wide", "listen"], ["Ten games later", "He heard", `${d.mgr} closes the door. ${say("I know what you said up there.")} He's quiet for a bit. ${say("You're still hitting where I tell you to hit.")}`]]; }
          H.rep(-3); H.trust(0.5); return [["suite", "wide", "listenUp", { yaw: BACK, wear: "plain" }], ["Ten games later", "The same chair", `It's been a rough two weeks. ${say("You told me he was the one,")} says the owner. You say it again. This time it takes a little longer to say.`]]; } },
        go: { in: 10, run: (c, H, d, r) => { const same = c.level === "MLB" && c.crew.mgr === d.mgr; if (same) c.crew.mgr = d.next; H.trust(same ? -0.5 : 0); H.chem(r() < 0.5 ? 0.6 : -0.3); H.news(same ? `${d.mgr} is out as manager. ${d.next} takes over tomorrow.` : `${d.mgr} is out as manager.`, "big"); return [["office", "wide", "listen", { extra: "none" }], ["Ten games later", "An empty desk", same ? `He's packed by noon. He shakes your hand last. ${say("No hard feelings,")} he says, and you can tell he knows. ${d.next} starts tomorrow, and doesn't owe you a thing.` : `You hear about it from a different clubhouse. You start a message to him. You don't know how to finish it.`]]; } },
        pass: { in: 10, run: (c, H, d) => { H.trust(0.4); H.rep(1); return [["dugout", "face", "rail", { yaw: BACK }], ["Ten games later", "Still here", `${d.mgr} leans on the rail. ${say("Heard you went upstairs and didn't say a word.")} He spits out a seed. ${say("I've had worse defenses.")}`]]; } } } },

    { id: "heir", art: "studio", when: (c) => big(c) && c.age >= 32 && c.svc >= 4,
      open: [["cage", "wide", "look", { extra: "heir" }]], ask: ["cage", "face", "look", { extra: "heir" }],
      make: (c, r) => ({ d: { who: fresh(c, r), age: 20 + Math.floor(r() * 3) }, title: "The one who's coming for your job" }),
      cards: (c, d) => [["The cage, 7:30 a.m.", `${d.who}, age ${d.age}`, `He plays your position. He's faster than you ever were. He's been in here since six, and he's getting beat inside on every pitch.`]],
      text: (c, d) => `${say("What am I doing wrong?")} You know exactly what. You had the same hole, and it took you two years to close it. He could have your answer by breakfast.`,
      choices: () => [["all", "Show him everything", "It's the right thing for the club. He might not need two years"], ["some", "Answer what he asks", "No more, no less. He has to know the right questions"], ["none", "“Ask the hitting coach”", "Nobody handed it to you. He'll remember that you said it"]],
      then: { all: [["cage", "two", "talkUp", { extra: "heir" }], ["8:45 a.m.", "Move your back foot", "Two inches. That's all it is. The next ball sounds different, and he turns around with his mouth open."]],
        some: [["cage", "wide", "look", { extra: "heir" }], ["8:05 a.m.", "Good question", "He asks about his hands. It isn't his hands. You tell him the truth about his hands."]],
        none: [["tunnel", "wide", "walk"], ["7:40 a.m.", "Down the hall", "You can hear him the whole way down the tunnel. Jammed. Jammed. Jammed."]] },
      pick: (k, H, c, d) => {
        if (k === "all") { H.lead(2.5); H.chem(0.6); H.trust(0.4); H.news(`${d.who} has stopped getting beat inside. He says he had ${say("a very expensive lesson, for free.")}`); }
        else if (k === "some") { H.lead(0.8); H.news(`${H.nm} and ${d.who} shared a cage this morning. Reports say there was conversation.`); }
        else { H.form(0.05); H.lead(-0.8); H.chem(-0.3); H.news(`${d.who} is working on something in the cage. By himself.`); } },
      later: { all: { in: 18, run: (c, H, d) => { H.fans(5); H.lead(1.5); H.memory("x-heir", { kind: "first", title: `What you gave ${d.who}`, head: "Two inches", text: "He tells everybody where he learned it." }); return [["dugout", "face", "railSmile", { yaw: BACK }], ["Eighteen games later", "He points at you", `${d.who} hits an inside fastball into the second deck. He rounds third and points at the dugout. Not at the bench. At you.`]]; } },
        some: { in: 18, run: (c, H, d) => { H.lead(0.7); H.trust(0.3); return [["cage", "wide", "look", { extra: "heir" }], ["Eighteen games later", "The right question", `7:30 again. He's got a notebook now. ${say("Okay. It isn't my hands. Is it my feet?")} You put your coffee down.`]]; } },
        none: { in: 18, run: (c, H, d, r) => { if (r() < 0.5) { H.lead(-0.5); return [["clubhouse", "wide", "sit"], ["Eighteen games later", "He figured it out", `Somebody else showed him. A pitcher, of all people. He nods at you in the hall now. It's a very polite nod.`]]; }
          H.lead(1); H.chem(0.3); return [["cage", "two", "talkUp", { extra: "heir" }], ["Eighteen games later", "You go back", `He's still in there. He's still getting jammed. You stand it for four pitches. ${say("Move your back foot,")} you say.`]]; } } } },
  ];
  function cutScene(c, H) { const cut = box(c).cut; H.lead(0.5); return [["clubhouse", "face", "read", { mlb: 1 }], ["Your first big league check", `Minus ${Math.round(cut.pct * 100)}%`, `There's a second line on the stub now: Frontrow Futures. It'll be there on the next one, and the one after that. You remember what the first money felt like, too.`]]; }
  function kidScene(c, H, d, y, line, form) { H.form(form); H.fans(4); H.lead(1); H.memory("x-promise", { kind: "first", title: `${d.kid} comes to the game`, head: `${y} years after the phone call`, text: `A front-row seat, a jersey down to the knees, and one line: "${line}"` });
    return [["dugout", "kid", "meet", { yaw: BACK - 0.55, over: 1, extra: "kid" }], [`${y} years later`, d.kid, `There's a kid at the rail in your jersey. It comes down past the knees. ${say(line)} You carry ${d.kid} around the bases after the game, twice.`]]; }

  // when you've been promoted, sent down or traded since, the people from back there call, text or write instead of walking in.
  // away[road][answer]: the same shape as later's run. An answer that isn't here reads true from anywhere
  const READ = ["bedroom", "wide", "read", { clock: "10:12", wear: "plain" }], TEXT = ["clubhouse", "face", "text", { stand: 1 }], CALL = ["tunnel", "face", "ring", { yaw: BACK }], TV = ["video", "back", "watch", { yaw: BACK, tv: 1 }], GAME = ["video", "back", "watch", { yaw: BACK, tv: 2 }], STAND = ["clubhouse", "face", "look", { stand: 1 }];
  const away = {
    table: {
      tell: (c, H, d) => { H.bump("cons", 1); H.form(0.04); return [TEXT, ["Seven games later", "A clean file", `The new trainer already has your chart. ${d.who} wrote one line at the bottom: ${say("Tells the truth. Believe this one.")}`]]; },
      hide: (c, H, d, r) => { if (r() < 0.5) { H.form(0.08); return [STAND, ["Seven games later", "It went away", "New room, new trainer, and a wrist that doesn't hurt. Nobody here will ever know. You promise yourself you'd never do that again."]]; } H.bump("dur", -2); H.trust(-0.5); H.form(-0.12); H.news(`${H.nm}'s new club has found an old wrist problem.`); return [["trainer", "face", "sore"], ["Seven games later", "It came with you", `A new trainer, the same thumb, the same spot. ${say("How long?")} You tell the truth this time. It costs more now.`]]; },
      wait: (c, H, d) => { H.form(0.04); return [TEXT, ["Seven games later", "Friday came", `A photo from ${d.who}: a strip of tape on a cabinet, next to the good scissors. ${say("You showed up. That's the part I remember.")}`]]; } },
    tell: {
      room: (c, H, d) => { H.fans(3); return [TEXT, ["Nine games later", "He knows", `Your old teammates send a video. ${d.who} walks out with a brand-new glove and stares into the dugout. ${say("Seven runs before he worked it out,")} says the message. ${say("Miss you.")}`]]; },
      coach: (c, H, d) => { H.rep(2); return [CALL, ["Nine games later", "Still works", `It's your old hitting coach. Three hitters know about ${d.who}'s glove. All three have a double off him. ${say("Got any more?")}`]]; },
      self: (c, H) => { H.form(0.03); return [STAND, ["Nine games later", "Your secret", "You wrote the whole thing down and brought it with you. Nobody here has to face him. It's a strange kind of win."]]; } },
    seat: { ask: (c, H, d) => { if (d.ok) { H.form(0.05); H.lead(0.5); return [TEXT, ["One week later", "Two homers", `${d.who} hits two out on the last night of his extra week. He keeps his job. He sends you the video. He never finds out how close it was.`]]; } H.lead(0.5); return [CALL, ["One week later", "The manager remembers", `Your old manager calls about something else. At the end he says, ${say("You were wrong to call me at two in the morning. You weren't wrong to call.")}`]]; } },
    bench: {
      first: (c, H) => { H.lead(0.5); return [READ, ["Ten games later", "The rookie pays", "A package catches up with you. It's your fine, in a frame. The rookie tried to pay it. You wouldn't let him, so he bought the frame."]]; },
      stay: (c, H) => { H.lead(0.5); return [CALL, ["Ten games later", "You bring it up first", `You call the rookie from your new park and tell him why you stayed. He's quiet. ${say("I'd rather have had you in the lineup.")} It isn't forgiveness, but it's close.`]]; } },
    cork: {
      face: (c, H, d, r) => { if (r() < 0.65) { H.lead(1.5); H.fans(3); H.news(`${d.who} admitted to using an illegal bat, and served his suspension. "A teammate gave me the chance to say it first."`, "big"); return [TV, ["Twelve games later", "He says it first", `You're on a different club now. You watch it by yourself, in the video room. ${d.who} tells the cameras everything, and doesn't say your name. Then he looks right into the lens and says thank you.`]]; } H.lead(-0.5); H.news(`${d.who} was caught with an illegal bat during a game. The league is asking who knew.`, "big"); return [GAME, ["Twelve games later", "He didn't stop", "The next one split at home plate, on national TV. You see it from another clubhouse. Your phone lights up, and you already know what they're going to ask."]]; },
      report: (c, H, d) => { H.lead(1); return [CALL, ["Twelve games later", "He calls", `${d.who} served his time. Then he looked up your number. ${say("I'd have gone on doing it.")} It's a short call. You're glad you picked up.`]]; },
      bury: (c, H, d, r) => { if (r() < 0.5) { H.form(0.04); return [GAME, ["Twelve games later", "Nobody asked", `${d.who} is still hitting. You turn the sound up whenever he's on, and listen for it.`]]; } H.fans(-5); H.news(`${d.who}'s broken bat turned up. So did a photo of who threw it away.`, "big"); return [["press", "face", "talk"], ["Twelve games later", "Somebody kept the pieces", `A night janitor, a phone camera, a dumpster at your old park. The first question isn't about ${d.who}. It's about you.`]]; } },
    wall: {
      crash: (c, H, d, r) => { if (r() < 0.6) { H.fans(3); return [TEXT, ["Seven games later", "They left the dent", `${d.who} sends a photo of your old wall. The grounds crew was going to fix it. He asked them not to. There's a strip of tape next to it, with your number on it.`]]; } H.bump("dur", -1); return [["trainer", "face", "sore"], ["Seven games later", "Still sore", `You still can't lift a coffee cup with your left hand. ${d.who} texts every morning: ${say("Would you do it again?")} You both know.`]]; },
      brace: (c, H, d) => { H.form(0.04); return d.ok ? [READ, ["Seven games later", "The ball", `A small box, from your old club. It's the last-out ball. ${d.who} has written on it. ${say("One hand for the wall. One hand for me.")}`]] : [TEXT, ["Seven games later", "He finishes one", `${d.who} got his last out tonight, on a ground ball. You hear from him before the papers do. ${say("Didn't need anybody to hit a wall this time.")}`]]; },
      pull: (c, H, d) => { H.lead(0.5); return [CALL, ["Seven games later", "He asks", `It's ${d.who}, from your old club. ${say("Could you have got there?")} Maybe. ${say("Okay,")} he says. ${say("Thanks for not lying.")}`]]; } },
    gate: { hour: (c, H, d, r, y) => { H.fans(5); H.form(0.08); H.memory("x-gate", { kind: "first", title: "The family at the gate", head: `${d.h} hours each way`, text: `${d.kid} came back ${y} years later, still in your shirt.` }); return [["gate", "wide", "wave", { wear: "plain", extra: "family" }], [`${y} years later`, "The same dusty car", `A new gate, in a new town, and the same old sign. ${say("We looked up where you went,")} says ${d.kid}. ${say("It's even farther. We came anyway.")}`]]; } },
    sayso: {
      back: (c, H, d) => { H.lead(1); H.form(0.04); return [CALL, ["Ten games later", "He heard", `It's ${d.mgr}. ${say("I know what you said up there.")} He's quiet for a bit. ${say("They sent you off anyway. I wanted you to know I argued.")}`]]; },
      pass: (c, H, d) => { H.rep(1); return [TEXT, ["Ten games later", "Still there", `A message from ${d.mgr}, at your old club. ${say("Heard you went upstairs that night and didn't say a word. I've had worse defenses.")}`]]; } },
    heir: {
      all: (c, H, d) => { H.fans(5); H.lead(1); H.memory("x-heir", { kind: "first", title: `What you gave ${d.who}`, head: "Two inches", text: "He tells everybody where he learned it." }); return [GAME, ["Eighteen games later", "He points at the camera", `${d.who} hits an inside fastball into the second deck. He rounds third and points straight into the lens. The announcers don't know who it's for. You do.`]]; },
      some: (c, H, d) => { H.lead(0.7); return [TEXT, ["Eighteen games later", "The right question", `It's ${d.who}, at 7:30 in the morning, from your old cage. ${say("Okay. It isn't my hands. Is it my feet?")} You put your coffee down and type for a while.`]]; },
      none: (c, H, d, r) => { if (r() < 0.5) { H.lead(-0.5); return [GAME, ["Eighteen games later", "He figured it out", `Somebody else showed him. A pitcher, of all people. ${d.who} says so on TV, and thanks everybody he can think of. It's a long list. You listen to all of it.`]]; } H.lead(1); return [CALL, ["Eighteen games later", "You call him", `${d.who} is still getting jammed. You've been watching from another club, and you can't stand it anymore. ${say("Move your back foot,")} you say.`]]; } },
  };
  const home = (c) => `${c.club}/${c.level}`;

  const road = (id) => ROADS.find((x) => x.id === id);
  const roll = (c, id) => S.rng(`${c.seed}|cross|${id}|${c.n}`);
  // after a game: something from before comes back, or a new crossroads opens. Never both, never over something else
  function afterGame(c, g, H) {
    if (c.level === "COL" || (g && g.post) || (c.scenes && c.scenes.length) || c.pending.length || (c.offers && c.offers.length)) return false;
    const X = box(c), i = X.due.findIndex((q) => { const e = road(q.id), l = e && e.later[q.k]; if (!l) return true; return l.when ? l.when(c) : l.years ? c.year >= q.y + l.years && c.season.played >= 2 : c.n >= q.n + l.in; });
    if (i >= 0) {
      const q = X.due.splice(i, 1)[0], e = road(q.id), l = e && e.later[q.k]; if (!l) return false;
      const did = X.done[q.id], far = q.w && q.w !== home(c) && away[q.id] && away[q.id][q.k], [at, card] = (far || l.run)(c, H, q.d || {}, roll(c, q.id + "later"), c.year - q.y);
      if (did) did.end = card[1]; // for the scrapbook
      (c.scenes || (c.scenes = [])).push({ id: "cross", art: e.art, at: [at], cards: [["set", ...card]] });
      return true;
    }
    if (X.y === c.year || c.season.played < 3 || (X.n != null && c.n - X.n < 8) || (c.season.debut && !big(c))) return false;
    // each career is dealt about nine of the fifteen, so the next one holds some this one didn't
    const r = roll(c, "open"); if (r() > 0.22) return false;
    const ok = ROADS.filter((e) => { try { return !X.done[e.id] && S.rng(`${c.seed}|dealt|${e.id}`)() < 0.62 && e.when(c); } catch (err) { return false; } }); if (!ok.length) return false;
    open(c, ok[Math.floor(r() * ok.length)].id); return true;
  }
  function open(c, id) {
    const e = road(id), X = box(c), m = e.make(c, roll(c, id)); X.y = c.year; X.n = c.n;
    c.pending.push({ id: "x-" + id, cross: id, title: m.title, text: e.text(c, m.d), choices: e.choices(c, m.d), d: m.d });
  }
  function resolve(c, ev, k, H) {
    const e = road(ev.cross); if (!e || !e.then[k]) return; const X = box(c), d = ev.d || {};
    X.done[e.id] = { k, y: c.year, w: d.who || "", t: ev.title, c: (ev.choices.find((x) => x[0] === k) || [])[1] || "" }; e.pick(k, H, c, d, roll(c, e.id + "pick"));
    if (e.later[k]) X.due.push({ id: e.id, k, n: c.n, y: c.year, w: home(c), d });
  }
  // the futures company's share comes out of big league pay the moment it lands: how much, or 0
  function share(c, amt, t) { const cut = c.cross && c.cross.cut; return cut && amt > 0 && c.level === "MLB" && /salary|bonus/i.test(t || "") ? Math.round(amt * cut.pct) : 0; }
  // for the screen: the scene before the question, and the one after an answer
  const intro = (c, ev) => { const e = road(ev.cross); return { id: "cross", art: e.art, at: e.open, cards: e.cards(c, ev.d || {}).map((x) => ["set", ...x]) }; };
  const after = (ev, k, c) => { const e = road(ev.cross), [at, card] = e.then[k]; return { id: "cross", art: e.art, at: [at], cards: [["set", ...card.map((x) => (typeof x === "function" ? x(c, ev.d || {}) : x))]] }; };
  const ask = (ev) => road(ev.cross).ask;

  // the roads taken so far, for the scrapbook and the last day: what was asked, what you said, how it ended ("" until it does)
  const taken = (c) => { const X = c.cross; return X ? Object.values(X.done).filter((d) => d.t).sort((a, b) => a.y - b.y) : []; };

  const api = { taken, away, ROADS, afterGame, open, resolve, share, intro, after, ask };
  root.DingersCrossroads = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : globalThis);
