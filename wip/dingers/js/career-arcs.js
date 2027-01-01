/* Dingers: Career mode's long stories. Eighteen of them, each a handful of scenes that come back weeks or seasons later and
   remember what you chose. A story waits for a moment that fits (the right level, the right time of year, nothing else on
   the table), at most two run at once, and one that can no longer happen is closed with a line in the paper instead of
   being forgotten. Everyone here is made up. Nothing here changes how an at-bat is played.

   A story: { id, name, when(c), start, nodes: { key: { wait: [games] or { y: seasons }, when?, title, text, picks } }, fade }
   A pick:  [key, label, note, effects, what happens, next node or null for the end]
   Effects are words like "trust+0.5 cash-2000 rel:roomie+10 flag:x": run() below reads them. */
(function (root) {
  "use strict";
  const need = (n, f) => root[n] || (typeof require !== "undefined" ? require(f) : null);
  const S = need("DingersSim", "./sim.js"), ST = need("DingersCareerStory", "./career-story.js");
  const pro = (c) => c.level !== "COL", big = (c) => c.level === "MLB", farm = (c) => pro(c) && !big(c), at = (c, ...l) => l.includes(c.level);
  const rng = (c, k) => S.rng(`${c.seed}|arc|${k}`), say = (t) => `“${t}”`;

  /* ---------- effects ---------- */
  const DEVS = { con: 1, pow: 1, dis: 1, clu: 1, cons: 1, lead: 1 };
  function run(eff, H) {
    for (const w of String(eff || "").split(/\s+/)) {
      if (!w) continue; let m;
      if ((m = /^flag:(\w+)$/.exec(w))) { H.flag(m[1]); continue; }
      if ((m = /^rel:(\w+)([+-]\d+)$/.exec(w))) { H.rel(m[1], Number(m[2])); continue; }
      m = /^([a-z]+)([+-][\d.]+)$/.exec(w); if (!m) throw new Error("Unknown effect: " + w);
      const k = m[1], v = Number(m[2]);
      if (k === "cash") H.cash(v); else if (DEVS[k]) H.grow(k, v); else if (["trust", "chem", "fans", "rep", "form"].includes(k)) H[k](v); else throw new Error("Unknown effect: " + w);
    }
  }
  // the names a line can use
  const words = (c, d) => Object.assign({ name: c.p.name, nick: c.p.nick || c.p.name.split(" ")[0], town: c.p.town || c.collegeName, college: c.collegeName, team: (c.crewInfo || {}).name || "club", city: (c.crewInfo || {}).city || "town", mgr: c.crew ? c.crew.mgr : "the manager", coach: c.crew ? c.crew.coach : "the coach", mate: c.crew ? c.crew.mate : "a teammate", num: c.p.num, age: c.age, pos: c.p.pos }, d || {});
  const fill = (t, w) => t.replace(/\{(\w+)\}/g, (m, k) => (w[k] == null ? m : w[k]));

  const ARCS = [
    { id: "couch", name: "The couch", when: (c) => farm(c) && c.proGames >= 6, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "{who} found an apartment two towns over and left the spare key in your cleats.",
      nodes: {
        a: { title: "Released", text: "{who} hit next to you all spring. This morning his locker is empty. He's in the parking lot with two duffel bags and nowhere to drive them.", picks: [
          ["couch", "Give him your couch", "It's one couch and your sleep", "chem+0.6 form-0.05 lead+0.6", "{who} is on your couch. He folds the blanket every morning like it's a hotel.", "b"],
          ["cash", "Lend him two weeks of rent", "Money you don't really have", "cash-600 lead+0.4", "{who} took the money and wrote the amount on his hand so he'd remember it.", "c"],
          ["luck", "Wish him luck and go stretch", "There's a game tonight", "trust+0.3 chem-0.3", "You got your work in. The lot was empty by noon.", "d"]] },
        b: { wait: [9], title: "The couch, week three", text: "{who} has a tryout across the state tomorrow at eight. You have an early lift with {coach}. His car won't start.", picks: [
          ["drive", "Drive him there", "Miss the lift. {mgr} will notice", "trust-0.6 chem+0.4 lead+0.6", "You drove through the night. {who} went 3 for 4 in borrowed cleats.", "e"],
          ["keys", "Hand him your keys", "And walk to the lift", "trust+0.2 lead+0.3", "{who} brought the car back with a full tank and a contract.", "e"],
          ["bus", "Look up the bus times", "He's a grown man", "trust+0.3 chem-0.2", "The bus was late. He got two swings. He came back for his bags and shook your hand.", "d"]] },
        c: { wait: [14], title: "An envelope", text: "Your mail has an envelope from {who} with $600 in twenties and a photo of him behind a feed store counter. The note says he's done with baseball. He sounds fine.", picks: [
          ["call", "Call him", "He might not be fine. You keep the $600", "cash+600 lead+0.5 form-0.03", "You talked for two hours, mostly about hitting. He's coaching the store's softball team by the weekend.", "e"],
          ["keep", "Pin the photo in your locker", "Let him be done. The $600 goes in the bank", "cash+600 cons+0.8", "The photo is the first thing you see every day. It works.", null],
          ["send", "Send the money back", "He needs it more", "lead+0.4 chem+0.2", "He sent it back again. This went on for four rounds.", "e"]] },
        d: { wait: { y: 1 }, title: "The other dugout", text: "{who} is a coach now, for the club across the field. During batting practice he walks over. He remembers exactly what you did that morning.", picks: [
          ["own", "Tell him you should have done more", "It's true", "lead+0.6 form+0.05", say("I had a good year out of being mad at you,") + " says {who}. Then he told you what he sees in your swing.", null],
          ["nod", "Ask how he's been", "Leave the rest alone", "cons+0.5", "He's been good. You both let it be good.", null]] },
        e: { wait: { y: 2 }, title: "A phone call from {who}", text: "{who} runs a hitting program now. Forty kids, one tunnel. He wants your name on the sign. He also wants to tell the couch story to a newspaper.", picks: [
          ["both", "Yes to both", "Your worst apartment, in print", "fans+4 cash-3000 lead+0.6", "The story ran on a Sunday. Somebody has offered to buy the couch.", null],
          ["name", "The sign, not the story", "Some things are just yours", "cash-3000 chem+0.4 cons+0.6", "The sign is up. He told the kids anyway. Kids can keep a secret for about an hour.", null],
          ["bat", "Send bats instead", "A crate of them, no name on it", "cash-1200 rep+2", "Forty kids have your model. None of them know why.", null]] } } },
    { id: "guru", name: "The swing doctor", when: (c) => pro(c) && c.proGames >= 20 && c.age <= 31, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "{who} closed the barn and moved the whiteboards to a new client.",
      nodes: {
        a: { title: "The barn", text: "{who} rebuilds swings in a barn an hour from {city}. Half the league swears by it. {coach} says the other half is still looking for its old swing.", picks: [
          ["go", "Go to the barn", "More power, maybe. {coach} won't like it", "pow+1.6 con-0.6 trust-0.6", "Three hundred swings in a barn. Your hands are lower. {coach} noticed from the parking lot.", "b"],
          ["both", "Bring {coach} along", "Awkward for everybody", "trust+0.3 con+0.5 pow+0.4", "They argued about hip turn for four hours and shook hands. You have half of two swings.", "c"],
          ["no", "Stay with what got you here", "Boring, and yours", "cons+1.2 trust+0.4", "You stayed. {coach} left a new pair of gloves on your chair and didn't mention it.", "d"]] },
        b: { wait: [16], title: "Two voices", text: "{who} texts before every game. {coach} talks after every one. They want opposite things from your front foot.", picks: [
          ["who", "Go all in with {who}", "Your coach becomes a spectator", "pow+1.4 dis-0.5 trust-0.7", "You're all in. {coach} throws batting practice and says nothing, very loudly.", "e"],
          ["coach", "Go back to {coach}", "Admit the barn was a detour", "con+1.2 pow-0.5 trust+0.9", say("Welcome back,") + " said {coach}. " + say("Now let's find your hands.") + "", "d"],
          ["self", "Mute them both", "Trust your own feel", "cons+1 form+0.06 trust-0.2", "You turned the phone off for a week. It was the best sleep of the season.", "d"]] },
        c: { wait: [18], title: "A joint paper", text: "{who} and {coach} have written something together about your swing. They'd like to present it at a coaching conference, with your video.", picks: [
          ["ok", "Let them show it", "Pitchers go to conferences too", "rep+5 fans+1 form-0.05", "Two hundred coaches gave your front hip a round of applause. So did three advance scouts.", null],
          ["hide", "Ask them to use somebody else", "Your swing is your business", "cons+0.8 trust-0.2", "They used a stick figure. It looks a lot like you.", null]] },
        d: { wait: { y: 1 }, title: "What the barn did to {mate}", text: "{mate} went to {who} this winter. He's hitting the ball farther than ever and he can't find the inside pitch. He asks whether he should go back or give it up.", picks: [
          ["film", "Watch film with him every night", "Your own work waits", "lead+1 chem+0.5 form-0.05", "You found it on the ninth night: his back elbow. He bought the pizza from then on.", null],
          ["stay", "Tell him to stick with it", "Big changes take time", "lead+0.4", "He stuck with it. By August he was hitting the inside pitch into parking lots.", null],
          ["quit", "Tell him to go home to his old swing", "He was good before", "lead+0.4 chem+0.2", "He went back. Fewer homers, more smiles.", null]] },
        e: { wait: [30], title: "The barn doors", text: "{who} has a new star client: a pitcher. He's been showing your swing to him, on a big screen, with arrows. He says it's just teaching.", picks: [
          ["fire", "Walk away, publicly", "He'll say things back", "fans+4 trust+0.6 pow-0.4", "You told a reporter exactly why. {coach} was waiting at the cage with two coffees.", null],
          ["change", "Quietly change one thing he showed", "Let the pitcher find out", "clu+1.2 dis+0.6", "The pitcher came in with the scouting report on last month's swing. It didn't help him.", null],
          ["join", "Ask to see the pitcher's video too", "Fair is fair", "dis+1.3 rep-2", "It's all in there: the grip, the tell, the bad habit. Everyone in that barn is a little bit guilty.", null]] } } },
    { id: "film", name: "The documentary", when: (c) => pro(c) && at(c, "AA", "AAA", "MLB") && c.fans >= 30, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "The film ran out of money in the edit. {who} sent you a hard drive and a thank-you card.",
      nodes: {
        a: { title: "A camera in the corner", text: "{who} makes small, serious films. She wants to follow the {team} for a season, with you in the middle of it. Everywhere. Including the bad days.", picks: [
          ["yes", "Let her in", "The clubhouse gets a vote and doesn't love it", "fans+4 chem-0.6", "There's a camera by the coffee now. {mate} has started wearing nicer shirts.", "b"],
          ["rules", "Yes, with rules", "No camera after losses", "fans+2 chem+0.2", "She agreed to the rules and wrote them on her hand. So far she's kept them.", "b"],
          ["no", "Not this year", "Ask again when it's over", "trust+0.4 cons+0.5", "She thanked you and filmed the bus driver instead. You've heard it's very good.", null]] },
        b: { wait: [14], title: "What the camera saw", text: "Two teammates went at it over a card game. {who} has all of it. She'll cut it if you ask. Without it, she says, the film is a commercial.", picks: [
          ["cut", "Ask her to cut it", "Protect the room", "chem+0.9 fans-1", "It's gone. The two of them bought her dinner, separately, and neither one mentioned it.", "c"],
          ["ask", "Make them decide", "It's their fight", "lead+0.9 chem+0.2", "They watched it together, sideways on a phone, and laughed until one of them had to sit down. It stays.", "c"],
          ["keep", "Leave it in", "It happened", "chem-0.8 fans+4 rep+1", "It stays in. The card game has moved to another room, and you haven't been told which.", "d"]] },
        c: { wait: { y: 1 }, title: "The premiere", text: "A small theater, a big screen. In the last scene you're alone in the cage at midnight and you have no memory of being filmed. {who} asks if you'll say a few words after.", picks: [
          ["speak", "Say something true", "Your voice may not cooperate", "fans+5 lead+0.6", "You talked about the bus driver. People cried. The bus driver cried.", null],
          ["seat", "Give the stage to the clubhouse", "They're in it too", "chem+0.9 fans+2", "Eleven ballplayers on a stage built for four. Somebody broke a microphone.", null]] },
        d: { wait: { y: 1 }, title: "The premiere, with an empty row", text: "The film is wonderful. A row of seats marked for your teammates is empty. {who} says you can still take the fight out before it goes wide.", picks: [
          ["out", "Take it out now", "The best scene goes with it", "chem+0.7 fans-2", "The wide release has a jump in the middle that no critic can explain. Two teammates sent flowers.", null],
          ["stand", "Leave it, and go talk to them", "Face to face, no camera", "lead+1.1 chem+0.2 form-0.04", "It took a week of lunches. They came to the second showing and sat in the front.", null]] } } },
    { id: "bedside", name: "The phone by the bed", when: (c) => pro(c) && c.n >= 25, start: "a",
      fade: "The doctors say the worst is past. The phone is back in the kitchen where it belongs.",
      nodes: {
        a: { title: "A call at 5 a.m.", text: "It's home. Your dad had a bad night and he's in the hospital in {town}. He's awake, he's annoyed, and he says you're not to miss a game for this.", picks: [
          ["go", "Get on a plane", "The club understands. The lineup doesn't wait", "form-0.12 trust-0.2 cons+1", "You sat by the bed and watched your own team on the little television. He criticized the bunt.", "b"],
          ["play", "Play tonight, fly tomorrow", "It's what he asked for", "form-0.05 clu+0.8", "You played. You don't remember much of it. The plane left at six.", "b"],
          ["call", "Call between innings", "Stay close from far away", "form-0.03 chem+0.4", "The clubhouse phone rang all night. {mate} answered twice and got a lecture about his footwork.", "c"]] },
        b: { wait: [12], title: "Home, for now", text: "He's home, thinner, and not supposed to drive. Your mom asks, carefully, whether you'd think about spending the winter in {town}.", picks: [
          ["home", "Spend the winter home", "No winter training program", "cons+1.4 pow-0.6 form+0.08", "You hit in the high school gym all winter. He sat in a folding chair and called pitches.", "d"],
          ["pay", "Pay for a nurse and train as planned", "Money for time", "cash-9000 pow+0.8", "The nurse is terrific. He's teaching her to keep score.", "d"],
          ["split", "Fly back every other week", "Tired everywhere", "cash-3500 cons+0.6 form-0.05", "Eleven round trips. The gate agent knows your batting average.", "d"]] },
        c: { wait: [10], title: "He wants a score sheet", text: "He's bored and home. He wants you to mail him the score sheet from every game, filled in by hand, the way he taught you.", picks: [
          ["do", "Do it, every game", "Twenty minutes a night, all season", "dis+1.2 form-0.03", "You started seeing games differently. You know what every pitcher threw on 2 and 1.", "d"],
          ["team", "Get the bench to help", "Everybody takes an inning", "chem+0.8", "The sheets arrive in nine handwritings. He has favorites.", "d"]] },
        d: { wait: { y: 1 }, title: "Opening day, section 14", text: "He's in the stands. He walked from the car himself. The club has offered to have him throw the first pitch. He says he's not a circus act, and then he asks how far it is.", picks: [
          ["throw", "Put the ball in his hand", "Sixty feet is a long way", "fans+5 form+0.1", "It bounced once. He says it was a changeup.", null],
          ["catch", "Skip the ceremony. Play catch before the gates open", "Just the two of you", "cons+1.2 form+0.08", "Ten minutes, an empty park. He says your arm looks tired.", null]] } } },
    { id: "penpal", name: "Letters from Wren", when: (c) => pro(c) && c.proGames >= 10 && c.age <= 29, start: "a",
      fade: "Wren's last letter had a college crest on it. No question this time, just thanks.",
      nodes: {
        a: { title: "Dear number {num}", text: "A letter in green crayon. Wren is nine and wants to know why you step out of the box when it's 2 and 2. Nobody has ever asked you that. You're not sure you knew you did.", picks: [
          ["write", "Write back the real answer", "You'll have to figure it out first", "dis+1 fans+1", "It took you two pages. You step out because you're guessing. You've stopped guessing.", "b"],
          ["bat", "Send a signed bat", "Faster, and heavier to mail", "fans+3 cash-120", "The bat arrived. So did a reply: " + say("Thank you. You didn't answer the question.") + "", "b"],
          ["pile", "It goes in the pile", "There are forty more", "form+0.02", "It went in the pile. You did stop stepping out on 2 and 2, though.", "c"]] },
        b: { wait: { y: 2 }, title: "Dear number {num}, again", text: "Wren is eleven, and now the pen is blue. The rec league cut the girls' team. She wants to know if she should quit or try out for the boys' team, and she wants you to be honest.", picks: [
          ["try", "Tell her to try out", "She might get cut", "fans+2 lead+0.6", "She got cut. She wrote to say she's trying again in the spring and she's working on 2 and 2.", "d"],
          ["fund", "Pay for the girls' team", "The whole team", "cash-7500 fans+3 chem+0.2", "Twelve uniforms, one coach, one borrowed field. They lost by nineteen. The photo is all teeth.", "d"],
          ["league", "Call the league yourself", "Use the name", "fans+4 rep-1 lead+0.4", "The league found the money about an hour after you called. Funny how that works.", "d"]] },
        c: { wait: { y: 2 }, title: "The pile", text: "Cleaning out a locker, you find a letter in green crayon you never answered. The return address is still there. The kid would be eleven.", picks: [
          ["late", "Answer it, two years late", "Say why", "lead+0.6 cons+0.5", "The reply took four days. " + say("I figured it out already. You were guessing.") + "", "d"],
          ["keep", "Keep it where you'll see it", "And answer the next one", "cons+0.8 fans+1", "You answer the mail on Sundays now. All of it.", null]] },
        d: { wait: { y: 4 }, title: "Wren, at the rail", text: "A tall teenager at the railing with a glove and a green pen. " + say("You still guess on 2 and 2,") + " she says. " + say("Just not as much.") + " She's trying out for college teams.", picks: [
          ["cage", "Take her to the cage", "Batting practice is in ten minutes", "lead+0.8 trust-0.3 fans+2", "She hit eleven line drives and told you your hands were drifting. They were.", null],
          ["letter", "Write her a letter for the coaches", "In pen", "rep+2 lead+0.6", "Two pages. The second one is about the 2 and 2 question. She got in.", null]] } } },
    { id: "diner", name: "Two Outs Diner", when: (c) => pro(c) && c.cash >= 15000 && at(c, "AA", "AAA", "MLB"), make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "Two Outs Diner changed hands quietly. The new owner kept the name and your booth.",
      nodes: {
        a: { title: "A diner, of all things", text: "{who}, who catches for you, found a closed diner by the ballpark. He needs a partner with $12,000 and a strong stomach. He has already named it Two Outs.", picks: [
          ["half", "Go halves", "$12,000. Restaurants fail", "cash-12000 chem+0.6", "You own half a diner. You've learned what a grease trap is.", "b"],
          ["small", "Put in a little", "$3,000 and a photo on the wall", "cash-3000 chem+0.3", "You own the booth by the window. The photo is from your rookie year. You've asked them to change it.", "c"],
          ["no", "Pass, and promise to eat there", "Friends and money", "chem-0.2 cons+0.4", "You eat there twice a week and pay full price. {who} says it's the most honest review he gets.", null]] },
        b: { wait: [18], title: "The books", text: "The diner is losing money in a way that's almost impressive. {who} wants to cut the staff. The staff is six people who all know your order.", picks: [
          ["cover", "Cover the losses for a while", "$8,000", "cash-8000 chem+0.5 fans+2", "Nobody was let go. The cook named a sandwich after your batting average and changes the price every week.", "d"],
          ["work", "Work the counter on off days", "You'll be tired. The line will be long", "fans+4 form-0.08", "The line went around the block. You're a terrible waiter and an excellent attraction.", "d"],
          ["sell", "Sell your half", "Get out with something", "cash+6000 chem-0.6", "You got half your money back. {who} said he understood. He's been catching a little quieter.", null]] },
        c: { wait: [18], title: "The photo comes down", text: "{who} is selling to a chain. The photo and the booth go in the dumpster on Monday unless somebody does something.", picks: [
          ["buy", "Buy him out", "$14,000 for a booth and a photo", "cash-14000 fans+3", "You own a diner now. All of it. The cook gave you an apron with your number on it.", "d"],
          ["take", "Take the photo and let it go", "It was a nice booth", "cons+0.5 cash+3500", "The photo is in your hallway. It's still a bad photo.", null],
          ["shift", "Get the regulars to buy it together", "Forty small owners. Many meetings", "fans+2 chem+0.3 lead+0.4", "Forty-one people own Two Outs now, counting the bus driver. The first meeting was about toast.", "d"]] },
        d: { wait: { y: 2 }, title: "Two Outs, three years on", text: "There's a line at breakfast. The chain wants to buy the name and open thirty of them. The cook, who has run the place all this time, has gone very quiet.", picks: [
          ["cook", "Give the cook a third of it", "And stay small", "chem+0.4 fans+3 cash+9000 lead+0.5", "The cook cried, then went back to the eggs, because the eggs were ready.", null],
          ["sell", "Take the chain's money", "It's a lot of money", "cash+60000 fans-3", "There's a Two Outs in the airport now. The hash browns are square.", null]] } } },
    { id: "newcomer", name: "One word a day", when: (c) => pro(c) && c.proGames >= 12, make: (r) => ({ who: ["Hiroto Amakawa", "Seung-ho Baek", "Yamil Arrieta", "Joaquin Peralta-Ruiz"][Math.floor(r() * 4)] }), start: "a",
      fade: "{who} was moved to another club before spring. He left a list of forty words taped inside your locker.",
      nodes: {
        a: { title: "The new locker", text: "{who} arrived last night with one bag. His interpreter got left behind on a visa problem. He's been pointing at things all day, politely.", picks: [
          ["learn", "Trade him a word a day", "You learn his, he learns yours", "chem+0.5 lead+0.8", "Day one: glove. Day two: tired. Day three was a word you can't use in front of the coaches.", "b"],
          ["app", "Set him up with a phone translator", "Quick, and mostly right", "chem+0.2 trust+0.2", "It told him to steal third with a soup. He got the idea.", "c"],
          ["club", "Tell the front office to fix it", "Loudly", "trust-0.4 lead+0.6 rep+1", "The interpreter landed on Thursday. The general manager now knows your voice.", "b"]] },
        b: { wait: [15], title: "What he said", text: "{who} is hitting .190 and the {team} want to send him down. He tells you, in the forty words you share, that his wrist has hurt for a month. He made you promise not to say.", picks: [
          ["tell", "Tell the trainer", "Break the promise", "trust+0.5 chem-0.4 lead+0.4", "It was a small fracture. He didn't speak to you for nine days, in either language. On the tenth he said thank you.", "d"],
          ["push", "Push him to say it himself", "Stand next to him while he does", "lead+1.1", "You stood there. He said it in English. It was the longest sentence anyone had heard from him.", "d"],
          ["keep", "Keep the promise", "He asked you", "chem+0.5 trust-0.4", "You kept it. He played six more games on it, and they found it anyway.", "d"]] },
        c: { wait: [15], title: "Lost in the outfield", text: "A fly ball dropped between {who} and {mate}. One of them called it in the wrong language. {mate} is telling reporters it was {who}'s fault.", picks: [
          ["back", "Tell the reporters it was the club's", "Nobody taught them a word for \"mine\"", "chem+0.4 trust-0.4 lead+0.6", "There's a list on the wall now: \"mine,\" in five languages.", "d"],
          ["mate", "Talk to {mate} first", "In private", "chem+0.6", "{mate} apologized with a very large sandwich. It translated fine.", "d"]] },
        d: { wait: { y: 2 }, title: "Forty words later", text: "{who} is the best hitter on the field tonight. He's been asked on live television who helped him most. He looks over at you and winks, which could mean anything.", picks: [
          ["duck", "Wave him off", "It's his night", "chem+0.6 cons+0.6", "He told them about the bus driver. Everybody on this team owes the bus driver.", null],
          ["say", "Yell the day-three word", "Only he'll know", "fans+3 chem+0.4 rep-1", "He laughed so hard they went to a commercial. Two million people have now looked it up.", null]] } } },
    { id: "oldpark", name: "The last season at the old place", when: (c) => farm(c) && at(c, "A", "A+", "AA") && c.proGames >= 15, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "The old ballpark came down in February. {who} mailed you a brick.",
      nodes: {
        a: { title: "The groundskeeper's keys", text: "{who} has kept this field for 31 years. The city wants a parking structure. He's asked a few players to come to a council meeting on your one night off.", picks: [
          ["go", "Go and speak", "Three minutes at a microphone", "fans+3 form-0.04 lead+0.5", "You talked about the hop at second base that isn't there because he rakes it out by hand. The council took notes.", "b"],
          ["sign", "Sign the petition and rest", "Your name helps", "fans+1 form+0.04", "Your name is the biggest on the page. {who} noticed you weren't in the room.", "b"],
          ["stay", "Stay out of city business", "The club owns the lease talks", "trust+0.5 fans-1", "The front office thanked you for your focus. {who} still raked your side of the infield first.", "c"]] },
        b: { wait: [12], title: "A vote, on a Tuesday", text: "It's four to four. The deciding vote is a dentist who doesn't like baseball. {who} thinks she might like it if somebody showed her what he does all day.", picks: [
          ["rake", "Bring her out to rake the infield", "With you, at 6 a.m.", "lead+0.6 fans+2 form-0.03", "She raked for two hours and asked about drainage. She voted yes.", "d"],
          ["night", "Get her a seat for a good game", "Then have a good game", "clu+0.8 fans+1", "You doubled off the old wall in the eighth. She asked what the wall was made of. She voted yes.", "d"],
          ["let", "Let the vote be the vote", "She's allowed to not like baseball", "cons+0.4", "She voted no. She was very nice about it.", "c"]] },
        c: { wait: [10], title: "The last out here", text: "The final game at the old place. {who} is handing out jars of infield dirt from a wheelbarrow. He has one with your number on it.", picks: [
          ["jar", "Take the jar", "And help with the wheelbarrow", "chem+0.4 fans+2 lead+0.3", "You handed out dirt until midnight. It's on your shelf. It leaks.", "e"],
          ["bases", "Ask him to run the bases with you", "He never has", "fans+3 form+0.05", "Thirty-one years, and he'd never stepped on the bag. He slid into home. The dirt was perfect.", "e"]] },
        d: { wait: { y: 2 }, title: "The place they kept", text: "The old ballpark has a new roof and the same infield. They want to name the press box, the field or the parking lot after somebody. They've asked you to pick what gets {who}'s name.", picks: [
          ["field", "The field", "Of course the field", "fans+4 lead+0.4", "{who} Field. He says the letters are crooked. He's been up there with a level.", null],
          ["tools", "The tool shed", "He'd like that better", "chem+0.5 fans+3", "He laughed for a full minute. Then he asked if it could have a window.", null]] },
        e: { wait: { y: 2 }, title: "Level three, space forty", text: "You're back in town, and you park where second base was. {who} works the booth. He's painted a small white square on the floor of space forty.", picks: [
          ["stand", "Stand on it for a minute", "Cars will wait", "cons+0.8", "Nobody honked. He waved everyone else around.", null],
          ["job", "Call your club's head groundskeeper", "They need somebody who knows dirt", "lead+0.7 rep+1", "{who} starts on Monday. The infield at your park has never been better.", null]] } } },
    { id: "union", name: "The player rep", when: (c) => big(c) && c.svc >= 2, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "The new agreement was signed at 4 a.m. without anybody noticing the difference except the people who'd fought for it.",
      nodes: {
        a: { title: "Somebody has to do it", text: "The room needs a player representative. It's meetings, mostly, and being the one the owners' lawyers remember. Everyone is looking at their shoes. Then at you.", picks: [
          ["yes", "Take the job", "The front office will know your name", "lead+1.4 trust-0.4 chem+0.6", "You're the rep. You've been handed a binder that weighs as much as a bat.", "b"],
          ["share", "Take it, with a veteran", "Split the meetings", "lead+0.8 chem+0.4", "{who} takes the meetings, you take the arguments. It works.", "b"],
          ["no", "Nominate {mate}", "You've got a swing to work on", "form+0.05 chem-0.3", "{mate} took it. He now calls you at dinner to ask what arbitration is.", null]] },
        b: { wait: [24], title: "Pay for the minors", text: "The owners offer a small raise for minor leaguers if the big leaguers give up a day off a month. You remember the mattress. Your clubhouse is split.", picks: [
          ["give", "Argue for giving up the day", "Your own teammates will be tired", "lead+1 chem-0.5 fans+3", "It passed by three votes. A kid in rookie ball bought a real bed.", "c"],
          ["hold", "Hold out for both", "It could all fall apart", "clu+0.8 chem+0.3", "Eleven more hours. You got half the raise and kept the day.", "c"],
          ["room", "Vote the way the room votes", "That's the job", "chem+0.7 fans-1", "The room kept its day off. You voted the way they asked. You thought about it on the drive home.", "d"]] },
        c: { wait: { y: 1 }, title: "A photograph of a table", text: "The new agreement hangs in a frame at the league office. In the photo, you're the only one at the table still in a team jacket. They want you on the national committee.", picks: [
          ["serve", "Serve another term", "Winters in conference rooms", "lead+1.2 cons-0.6 rep+3", "You know the names of every lawyer's children. They know your batting average against lefties.", null],
          ["hand", "Train the next rep", "Hand over the binder", "lead+0.6 chem+0.5", "You gave the binder to a second-year catcher and told him where the good coffee is.", null]] },
        d: { wait: { y: 1 }, title: "A bus, a flat tire", text: "A rehab game in the minors. The bus breaks down and somebody recognizes you. " + say("You're the one who voted on our raise.") + " He isn't angry. That's worse.", picks: [
          ["own", "Tell him how you voted, and why", "He may not like it", "lead+1", "He listened. He said he'd have voted the same way, probably. Then he helped with the tire.", null],
          ["spread", "Buy dinner for the bus", "And talk to the union again", "cash-1500 fans+2 lead+0.4", "Forty dinners. You brought the raise up again at the next meeting. This time it went through.", null]] } } },
    { id: "memoir", name: "The book", when: (c) => big(c) && c.svc >= 4 && c.fans >= 50, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "The publisher went under. {who} says it was the best thing you never published.",
      nodes: {
        a: { title: "Two hundred pages", text: "A publisher wants your story. {who} will do the typing. They'd like it before the season, while people still like you.", picks: [
          ["own", "Write it yourself", "Slow, and your mornings are gone", "cash+15000 dis+0.4 form-0.06", "Page one took eleven days. It's a good page.", "b"],
          ["ghost", "Talk, and let {who} write", "Easy money, somebody else's words", "cash+30000", "{who} is very good. You've started to sound like the book.", "b"],
          ["no", "It isn't finished yet", "Neither are you", "cons+0.8 trust+0.2", "You said to come back when there's an ending.", null]] },
        b: { wait: [20], title: "Chapter nine", text: "Chapter nine is the one everybody will read. It's about an old teammate, the bottle in his locker, and the night you drove him home. He's sober six years. He hasn't been asked.", picks: [
          ["ask", "Send him the chapter", "He may say no", "lead+0.8 chem+0.4", "He called at midnight. " + say("Leave it in. But you got the car wrong.") + "", "c"],
          ["cut", "Cut it", "It isn't yours to tell", "chem+0.7 cash-10000 cons+0.5", "The publisher took back some of the money. The book is quieter now. So are you.", "c"],
          ["name", "Change the name", "Everyone will guess", "cash+10000 fans+3 chem-0.8", "It took the internet nine minutes.", "d"]] },
        c: { wait: { y: 1 }, title: "Signing day", text: "A line out the door of a bookstore. Near the back is the man from chapter nine, holding a copy, waiting his turn like everyone else.", picks: [
          ["up", "Bring him up to the table", "Let him sign too", "fans+4 chem+0.6", "He signed under your name on every copy that day. Those ones are worth more.", null],
          ["wait", "Let him wait his turn", "He'd hate the fuss", "cons+0.8 lead+0.4", "He got to the front and said, " + say("Make it out to the guy with the wrong car.") + "", null]] },
        d: { wait: { y: 1 }, title: "He sent it back", text: "A copy of your book arrives in the mail with chapter nine cut out, neatly, with a razor. No note.", picks: [
          ["drive", "Drive to his house", "Six hours each way", "lead+1 form-0.05", "He let you stand on the porch for a while. Then he let you in. The next printing has no chapter nine.", null],
          ["public", "Apologize in public", "Where you did it", "fans-2 rep+2 lead+0.6", "You said his name once, with permission this time. He sent the razor.", null]] } } },
    { id: "wrist", name: "The second opinion", when: (c) => pro(c) && c.n >= 40 && !c.injury, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "The wrist clicks when it rains. Otherwise it's a wrist.",
      nodes: {
        a: { title: "A click", text: "Your left wrist clicks. The club's doctor says tape it. {who}, a specialist with no opinions about the standings, says there's something in there.", picks: [
          ["scan", "Get the scan", "They may shut you down", "trust-0.3 cons+0.8", "It's a small tear. It isn't an emergency. Yet.", "b"],
          ["tape", "Tape it", "It's only a click", "trust+0.5 pow-0.5", "It's taped. It clicks quieter.", "c"],
          ["coach", "Change your grip", "Take the load off it", "con+0.8 pow-0.8", "You choked up half an inch. {coach} says it's the best your hands have ever looked.", "c"]] },
        b: { wait: [12], title: "Now or November", text: "{who} can fix the tear now, with three quiet weeks of light work, or in November, if you can stand it that long.", picks: [
          ["now", "Now", "Your swing goes quiet for a while", "pow-0.8 form-0.15 cons+1.4", "It's fixed. You learned to brush your teeth with the other hand.", "d"],
          ["nov", "November", "Play through it", "clu+1 cons-0.6 pow-0.4", "You played. You learned which pitches hurt. It's most of the inside ones.", "d"]] },
        c: { wait: [20], title: "It isn't a click anymore", text: "It's a crunch. {mate} heard it from the next locker. You can tell {mgr}, or you can keep hitting with one and a half hands.", picks: [
          ["tell", "Tell {mgr}", "Sit a few days", "trust+0.4 form-0.1 cons+0.8", say("Why didn't you say so in June?") + " asked {mgr}. You didn't have a good answer.", "d"],
          ["hide", "Say you slept on it", "Nobody believes this", "clu+0.8 trust-0.5 pow-0.5", "{mgr} let it go. The trainer started leaving ice on your chair without being asked.", "d"]] },
        d: { wait: { y: 1 }, title: "A young player with a click", text: "A rookie in your clubhouse is taping his own wrist in the bathroom, with the door locked. You know the sound of that tape.", picks: [
          ["story", "Tell him the whole story", "Including the part where you were wrong", "lead+1.2 chem+0.4", "He got the scan. It was nothing. He bought you a roll of tape with a bow on it.", null],
          ["doc", "Walk him to the trainer", "Hold the door open", "trust+0.5 lead+0.5 chem-0.2", "He was mad at you until about Thursday. Then he hit two out.", null]] } } },
    { id: "blue", name: "The umpire", when: (c) => pro(c) && c.proGames >= 18, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "{who} moved to another umpiring crew. The low strike left with him.",
      nodes: {
        a: { title: "The low strike", text: "{who} rang you up on a pitch at your shoelaces, and then smiled. He has the plate again tomorrow.", picks: [
          ["argue", "Let him hear it", "Loudly. With gestures", "fans+3 trust-0.2 dis-0.4", "You drew a line in the dirt with your bat. He drew one on his lineup card. It had your name on it.", "b"],
          ["ask", "Ask him where he had it", "Before the game, hat off", "dis+0.9 rep+1", "He showed you exactly where. He's wrong, but he's consistently wrong. You can use that.", "c"],
          ["film", "Send the video to the league", "Quietly", "rep-1 dis+0.5", "The league wrote back with a form letter. He got a copy.", "b"]] },
        b: { wait: [14], title: "He's behind the plate again", text: "Three months later. {who} brushes off the plate for a long time. " + say("I read your letter,") + " he says. Or maybe " + say("I heard you.") + " Either way.", picks: [
          ["joke", "Hand him a pair of reading glasses", "He'll laugh or he won't", "fans+4 chem+0.4 rep-1", "He put them on. He wore them for an inning. The photo is everywhere.", "d"],
          ["quiet", "Say good evening and hit", "Start over", "dis+0.8 cons+0.5", "He called the low one a ball. Neither of you said a word about it.", "d"]] },
        c: { wait: [16], title: "A favor", text: "{who} umpires a charity game for kids each fall. He needs one player to be thrown out of it, dramatically, for the crowd.", picks: [
          ["yes", "Volunteer", "Kick a lot of dirt", "fans+4 chem+0.3", "You threw a base. He threw you out twice. The kids want it every year.", "d"],
          ["money", "Send a check instead", "You have a flight", "cash-2500 fans+1", "They bought new masks. He was thrown out by the kids.", "d"]] },
        d: { wait: { y: 3 }, title: "His last game", text: "{who} is retiring tonight, and he has the plate. In your first at-bat, a pitch comes in at the shoelaces. He looks at you.", picks: [
          ["swing", "Swing at it", "For old times", "fans+3 form+0.04", "You missed by a foot. He laughed so hard he had to take off the mask.", null],
          ["take", "Take it", "Make him call it", "dis+0.7 cons+0.6", "Ball one. " + say("I always knew it was low,") + " he said.", null]] } } },
    { id: "successor", name: "The kid at your position", when: (c) => big(c) && c.age >= 29 && c.svc >= 4, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "{who} was traded for pitching. He sent you his old glove. It's the same model as yours.",
      nodes: {
        a: { title: "Same position, ten years younger", text: "The {team} spent their first pick on {who}. He plays where you play. He has your poster, he says. It's folded in his bag.", picks: [
          ["teach", "Show him everything", "He's here for your job", "lead+1.4 chem+0.5", "You gave him the good spot on the infield, the one that sees the catcher's signs. He wrote it down.", "b"],
          ["fair", "Be polite and work harder", "Let him earn it", "pow+0.8 cons+0.8 chem-0.1", "You've been first in the building for a month. He's been second. It's getting early.", "b"],
          ["cold", "Give him nothing", "You had to learn it yourself", "clu+0.8 chem-0.7", "He asked where to stand. You pointed at the coach.", "c"]] },
        b: { wait: [26], title: "Two gloves, one spot", text: "{mgr} calls you both in. {who} is ready. One of you has to learn a new position, or split time. {mgr} is asking you first, out of respect.", picks: [
          ["move", "Offer to move", "New glove, new angles, new embarrassment", "trust+1 chem+0.6 cons-0.4", "You're taking grounders at a place you've never stood. {who} hits them to you after practice.", "d"],
          ["share", "Split the time", "Fresher legs, fewer nights", "trust+0.4 form+0.08", "Some nights you sit. You've learned the sunflower seed hierarchy.", "d"],
          ["fight", "Make them take it from you", "That's how it works", "clu+1.2 trust-0.5", "You hit three doubles that week. {mgr} said he'd ask again later.", "c"]] },
        c: { wait: [28], title: "What he told the reporter", text: "{who} was asked who he learned from. He named a coach in college. Then he said you were " + say("a professional.") + " It wasn't an insult. It landed like one.", picks: [
          ["lunch", "Take him to lunch", "Start late", "lead+1 chem+0.5", "You talked for three hours. You should have done it in the spring.", "d"],
          ["leave", "Let it stand", "You were a professional", "cons+0.8", "You went back to work. So did he.", "d"]] },
        d: { wait: { y: 2 }, title: "An All-Star's first call", text: "{who} makes his first All-Star team. His first call, before his parents, is to you. He wants to know what to wear.", picks: [
          ["suit", "Send him your old suit", "It's too big", "lead+0.6 fans+3", "He wore it. It was much too big. He looked terrific.", null],
          ["parents", "Tell him to hang up and call his mother", "Priorities", "lead+0.8 chem+0.4", "His mother called you an hour later. She'd like to know if you're eating.", null]] } } },
    { id: "flood", name: "The field back home", when: (c) => pro(c) && !!c.p.town && c.proGames >= 14, start: "a",
      fade: "{town} fixed its field the slow way, with a bake sale a month. They sent you a plate of something.",
      nodes: {
        a: { title: "The river came up", text: "A flood in {town}. The field where you learned to hit is under four feet of water. Your old coach sent a picture of the backstop with a canoe tied to it.", picks: [
          ["money", "Send what you can", "Whatever's in the account", "cash-4000 fans+2", "They bought pumps. The canoe has been returned.", "b"],
          ["shovel", "Go home on the off day and dig", "Your back will know", "form-0.07 fans+3 lead+0.6", "You shoveled mud next to your third-grade teacher. She's faster.", "b"],
          ["word", "Put the word out", "Ask everybody you know", "fans+3 rep+1", "The post went further than you did. Truckloads of dirt from three states.", "b"]] },
        b: { wait: [20], title: "What to build", text: "There's enough to rebuild, not enough for everything. The town is arguing: lights, so grown-ups can play at night, or a smooth, wheelchair-friendly infield for the kids who never could.", picks: [
          ["kids", "Back the new infield", "The night league will grumble", "fans+3 lead+0.6", "Opening day had a line of wheelchairs down the first-base side. The night league brought the hot dogs.", "c"],
          ["lights", "Back the lights", "More games, more people", "fans+2 chem+0.2", "You can see the field from the highway now. Somebody is always on it.", "c"],
          ["both", "Pay the difference yourself", "It's a big difference", "cash-25000 fans+5", "Both. You've agreed not to say what it cost. The hardware store has told everyone.", "c"]] },
        c: { wait: { y: 4 }, title: "Drafted, from {town}", text: "Round eleven, a shortstop from {town}. He learned to hit on the new field. A reporter wants the two of you in a photo at home plate.", picks: [
          ["him", "Let him stand on the plate", "You take the on-deck circle", "lead+0.8 fans+2", "It's his picture. You're out of focus. It's perfect.", null],
          ["coach", "Bring your old coach into it", "He'll pretend he doesn't want to", "chem+0.3 fans+3 cons+0.4", "He brought the canoe.", null]] } } },
    { id: "sandwich", name: "The sandwich", when: (c) => farm(c) && c.streak >= 5, make: (r) => ({ shop: ["Delmonte's", "The Pickle Barrel", "Aunt Fig's"][Math.floor(r() * 3)] }), start: "a",
      fade: "{shop} is a nail salon now. You still slow down when you walk by.",
      nodes: {
        a: { title: "A number four, no onions", text: "Five straight games with a hit, and before each one you had the number four from {shop}. {mate} pointed this out. You wish he hadn't.", picks: [
          ["ride", "Ride the sandwich", "Every day, no exceptions", "form+0.1 cons-0.5", "The owner has started making it when he sees you cross the street.", "b"],
          ["stop", "Break it on purpose", "You're a hitter, not a wizard", "cons+1.2 form-0.04", "You had soup. You got two hits. You didn't enjoy the soup.", null],
          ["team", "Order for the whole team", "Share the magic", "chem+0.8 cash-180", "Twenty-five number fours. The pitcher added onions. He gave up six runs.", "b"]] },
        b: { wait: [8], title: "Closed on Mondays", text: "It's Monday. {shop} is closed. The owner lives upstairs. {mate} is already looking for a pebble to throw at the window.", picks: [
          ["pebble", "Throw the pebble", "It's a very good sandwich", "fans+2 form+0.05 rep-1", "He made it in his pajamas and charged you double. Two hits.", "c"],
          ["make", "Make it yourself", "How hard can it be", "cons+0.8", "It was hard. It fell apart in the third inning. So did the streak. You felt lighter.", null],
          ["walk", "Walk away", "It ends today", "dis+0.7 form-0.03", "You walked. In the game, too. Twice.", "c"]] },
        c: { wait: { y: 1 }, title: "The number four, retired", text: "You've moved up, and a box arrives by overnight mail: a number four, no onions, somewhat traveled. {shop} is closing for good. This is the last one.", picks: [
          ["eat", "Eat it", "It's been in the mail for two days", "form+0.06 fans+1", "Best one yet. You were ill for an evening. Worth it.", null],
          ["frame", "Have it bronzed", "This is a real service people offer", "cash-900 fans+3 chem+0.3", "A bronze sandwich sits in your locker. Rookies touch it before games. You've never told them why.", null]] } } },
    { id: "handshake", name: "The handshake", when: (c) => big(c) && c.svc >= 3 && c.contract && c.contract.left >= 1, make: (r) => ({ who: ST.person(r), next: ST.person(r) }), start: "a",
      fade: "Nobody at the club remembers the handshake now except you and the coffee machine.",
      nodes: {
        a: { title: "Off the record", text: "{who}, the general manager, stops you by the coffee machine. " + say("As long as I'm here, you're not going anywhere.") + " He puts out his hand. There's no paper.", picks: [
          ["shake", "Shake it", "His word, and yours", "trust+0.7", "You shook. The coffee was terrible. It's a very specific memory.", "b"],
          ["paper", "Ask for it in writing", "He'll be a little hurt", "trust-0.3 cons+0.5", "He laughed, then he didn't. Your agent has a letter. It's one sentence long.", "c"],
          ["same", "Tell him you'll stay as long as he's winning", "Honest", "trust+0.2 clu+0.7", say("Fair,") + " said {who}. He walked off faster than he came.", "b"]] },
        b: { wait: [24], title: "{who} is out", text: "They let {who} go on a Tuesday. {next} has the office now, and a list. You hear your name is on it, in pencil.", picks: [
          ["meet", "Knock on {next}'s door", "Introduce yourself", "trust+0.5 lead+0.6", "She erased something while you were talking. It was a good sign or a crossword.", "d"],
          ["agent", "Let your agent handle it", "That's what he's for", "cons+0.4 trust-0.2", "Sid had lunch with her. He says she eats fast and answers slowly.", "d"],
          ["loud", "Tell the press about the handshake", "Make it hard to trade you", "fans+4 trust-0.8 chem+0.3", "\"A Handshake Is a Contract,\" said the headline. {next} read it out loud to her staff.", "d"]] },
        c: { wait: [24], title: "The letter", text: "{who} is gone. {next} finds your one-sentence letter in a file. " + say("This isn't enforceable,") + " she says, " + say("but it's very sweet.") + "", picks: [
          ["tear", "Tear it up in front of her", "Start clean", "trust+1 clu+0.5", say("I didn't expect that,") + " said {next}. She hasn't brought up a trade since.", null],
          ["hold", "Fold it back up", "It's still a sentence", "cons+0.8 trust-0.2", "She had it copied. The copy is on her wall.", "d"]] },
        d: { wait: { y: 1 }, title: "{who}, in another uniform", text: "{who} runs a different club now. He wants to know whether the handshake travels. He says it quietly, because it isn't allowed.", picks: [
          ["no", "Tell him it stayed by the coffee machine", "Loyalty to the room", "trust+0.6 chem+0.4", "He said he understood. He asked if the coffee ever got better.", null],
          ["maybe", "Tell him to call when it's legal", "Keep the door open", "rep+2 trust-0.3", "He sent a calendar with a date circled. There's a small drawing of a coffee cup on it.", null]] } } },
    { id: "letter", name: "A letter for Coach", when: (c) => pro(c) && c.n >= 18, make: (r) => ({ who: ST.person(r) }), start: "a",
      fade: "{who} retired from {college} on his own terms, at his own desk, with his own chair.",
      nodes: {
        a: { title: "{college} calls", text: "{who} recruited you out of high school when nobody else drove that far. The school is letting him go. He's old-fashioned, he's loud, and two players have complained. He wants a letter from you.", picks: [
          ["write", "Write the letter", "All of it, the good part", "lead+0.4 fans-1", "It was a good letter. You left out the shouting.", "b"],
          ["both", "Write what you saw, both sides", "He won't like it", "lead+1 cons+0.4", "You wrote that he drove nine hours to see you, and that he once threw a chair. The school called to say it was the only useful letter.", "b"],
          ["no", "Tell him you can't", "Call him, don't text", "cons+0.6 lead+0.3", "He was quiet for a long time. " + say("All right, kid,") + " he said.", "c"]] },
        b: { wait: [16], title: "One of the two", text: "One of the players who complained has written to you. She isn't angry. She'd just like you to know what it was like after you left.", picks: [
          ["read", "Read it, then call her", "Listen more than you talk", "lead+1.2 form-0.04", "An hour on the phone. You mostly said, " + say("I didn't know.") + " It was true.", "c"],
          ["him", "Send it to {who}", "With her permission", "lead+0.6 chem+0.2", "He read it four times. He wrote back to her by hand.", "c"]] },
        c: { wait: { y: 2 }, title: "Under-tens", text: "{who} coaches nine-year-olds now, for free, in a park. There's no shouting. You stop the car. He hands you a clipboard as if you'd never left.", picks: [
          ["stay", "Coach the whole afternoon", "You have a flight at six", "lead+0.8 form+0.05", "You missed the flight. Your team lost 14 to 11. Everyone got a popsicle.", null],
          ["talk", "Sit in the bleachers with him", "Say what you couldn't then", "cons+1", say("I was wrong about the chair,") + " he said. It took him two years to get to that sentence.", null]] } } },
    { id: "quiet", name: "Dr. Okonjo's office", when: (c) => pro(c) && c.n >= 30 && (c.form < -0.2 || c.season.dry >= 3), start: "a",
      fade: "You stopped needing the Thursday hour. You kept the chair by the window for a while anyway.",
      nodes: {
        a: { title: "The door at the end of the hall", text: "You've been waking up at 3 a.m. with your hands in a batting stance. The club has a psychologist, Dr. Okonjo, down the hall. The door has a window in it. People can see who goes in.", picks: [
          ["go", "Knock", "In daylight", "cons+1.6 chem-0.1", "You talked about sleep. Then you talked about everything else. You slept.", "b"],
          ["night", "Go after everyone's left", "She'll stay late", "cons+1.2 form-0.02", "She stays until eight on Thursdays. You found out you weren't the only one who knew that.", "b"],
          ["alone", "Hit through it", "It's a slump, not a secret", "pow+0.6 form-0.08", "Two hundred extra swings a day. Your hands got better. The nights didn't.", "c"]] },
        b: { wait: [14], title: "It got out", text: "Somebody told somebody. A radio host wonders on the air whether you're " + say("all there.") + " Your phone is full.", picks: [
          ["say", "Say it yourself", "\"Yes. Thursdays.\"", "fans+3 lead+1.2 rep-1", "Four words. By the weekend there was a line at her door, in daylight.", "d"],
          ["shut", "Say nothing", "It's nobody's business", "cons+0.8", "You didn't answer. The host found something else by Monday. They always do.", "d"],
          ["mate", "Let {mate} answer", "He's offered", "chem+0.8", say("I go too,") + " said {mate}, on the air. You hadn't known.", "d"]] },
        c: { wait: [12], title: "3 a.m. again", text: "Your hands are in a batting stance again. {mate} is awake across the room. " + say("There's a lady down the hall for that,") + " he says. " + say("She's good.") + "", picks: [
          ["go", "Go in the morning", "Finally", "cons+1.4 chem+0.3", "It took one hour to say it out loud and one more to laugh about it.", "d"],
          ["wait", "Tell him you're fine", "He's heard that before", "form-0.05 clu+0.5", "He said okay. He left her card on your shoe.", "d"]] },
        d: { wait: { y: 1 }, title: "A new window", text: "The club is redoing the hallway. They've asked the players whether Dr. Okonjo's door should have a window. She says it's up to you all.", picks: [
          ["glass", "Keep the glass", "Nothing to hide", "lead+0.8 fans+1", "The window stayed. Somebody taped up a sign: \"Open.\"", null],
          ["wood", "Make it wood", "Some people need the wood", "lead+0.6 chem+0.6", "It's a good solid door. More people knock on it now.", null]] } } },
  ];
  const byId = Object.fromEntries(ARCS.map((a) => [a.id, a]));

  /* ---------- running them ---------- */
  // car.arcs: { on: [{ id, at, n, y, d, said }], done: { id: { y, end } }, n: the game the last scene landed on }
  const box = (c) => c.arcs || (c.arcs = { on: [], done: {}, n: -99 });
  const busy = (c) => c.pending.length || (c.scenes && c.scenes.length) || (c.offers && c.offers.length);
  const due = (c, q) => { const w = byId[q.id].nodes[q.at].wait; return !w ? true : Array.isArray(w) ? c.n >= q.n + w[0] : c.year >= q.y + w.y && c.season.played >= 2; };
  const STALE = 3; // a scene that has waited this many seasons past its time closes the story
  // what a pick would take out of the bank, and the picks you could pay for (always at least two, or all of them)
  const costOf = (eff) => (String(eff || "").match(/cash-(\d+)/g) || []).reduce((a, x) => a + Number(x.slice(5)), 0);
  const afford = (c, picks) => { const ok = picks.filter((p) => costOf(p[3]) <= c.cash); return ok.length >= 2 ? ok : picks; };
  // the line under a pick, with its price in front if the words don't already say it
  const note = (c, p, w) => { const t = fill(p[2], w), v = costOf(p[3]); return !v || /\$\d/.test(p[1] + p[2]) ? t : `$${v.toLocaleString("en-US")}${v > c.cash ? ", and you don't have that much" : ""}. ${t}`; };
  function put(c, q) {
    const a = byId[q.id], nd = a.nodes[q.at], w = words(c, q.d), X = box(c); X.n = c.n;
    c.pending.push({ id: `arc-${a.id}-${q.at}`, arc: a.id, at: q.at, title: fill(nd.title, w), text: fill(nd.text, w), choices: afford(c, nd.picks).map((p) => [p[0], fill(p[1], w), note(c, p, w)]) });
  }
  // after a game: a story comes back, or a new one opens. True if something was put on the table
  function afterGame(c, g, H) {
    if (busy(c) || (g && g.post) || c.level === "COL") return false;
    const X = box(c);
    for (const q of X.on.slice()) { const w = byId[q.id] && byId[q.id].nodes[q.at] && byId[q.id].nodes[q.at].wait, y = w && !Array.isArray(w) ? w.y : 0; if (!w && q.at !== byId[q.id].start) continue; if (c.year > q.y + y + STALE) close(c, q, H); }
    if (c.n - X.n < 5) return false; // room for the rest of the game's life between scenes
    const q = X.on.find((x) => !x.up && due(c, x)); if (q) { q.up = 1; put(c, q); return true; }
    if (X.on.length >= 2 || c.n - X.n < 9) return false;
    const r = rng(c, "open" + c.n); if (r() > 0.2) return false;
    // each career gets its own dozen of the eighteen, so two careers don't tell all the same stories
    const ok = ARCS.filter((a) => !X.done[a.id] && !X.on.some((x) => x.id === a.id) && rng(c, "mine" + a.id)() < 0.68 && a.when(c)); if (!ok.length) return false;
    const a = ok[Math.floor(r() * ok.length)], s = { id: a.id, at: a.start, n: c.n, y: c.year, d: a.make ? a.make(rng(c, a.id)) : {}, up: 1 }; X.on.push(s); put(c, s); return true;
  }
  function resolve(c, ev, k, H) {
    const a = byId[ev.arc], X = box(c), q = X.on.find((x) => x.id === ev.arc); if (!a || !q || q.at !== ev.at) return;
    const p = a.nodes[q.at].picks.find((x) => x[0] === k); if (!p) return; const w = words(c, q.d), t = fill(p[4], w);
    run(p[3], H); H.news(t, "story"); (q.said || (q.said = [])).push([c.year, fill(p[1], w)]);
    if (p[5]) { q.at = p[5]; q.n = c.n; q.y = c.year; delete q.up; } else { X.on = X.on.filter((x) => x !== q); X.done[a.id] = { y: c.year, end: t, said: q.said }; H.memory("arc-" + a.id, { kind: "life", title: a.name, head: fill(a.nodes[ev.at].title, w), text: t }); }
  }
  // a story that can't come back is finished in a sentence, never just dropped
  function close(c, q, H) { const X = box(c), a = byId[q.id], t = fill(a ? a.fade : "", words(c, q.d)); X.on = X.on.filter((x) => x !== q); if (!a) return; X.done[q.id] = { y: c.year, end: t, said: q.said || [], faded: 1 }; if (t) H.news(t, "story"); }
  function closeAll(c, H) { for (const q of box(c).on.slice()) close(c, q, H); c.pending = c.pending.filter((e) => !e.arc); }
  // for the front page: what's running, in a line each
  const open = (c) => (c.arcs ? c.arcs.on.filter((q) => byId[q.id]).map((q) => ({ id: q.id, name: byId[q.id].name, since: q.y, last: q.said && q.said.length ? q.said[q.said.length - 1][1] : null })) : []);
  const told = (c) => (c.arcs ? Object.entries(c.arcs.done).filter(([id]) => byId[id]).map(([id, d]) => ({ id, name: byId[id].name, y: d.y, end: d.end, said: d.said || [] })).sort((a, b) => a.y - b.y) : []);
  function clean(c) { const X = c.arcs; if (!X) return; if (typeof X !== "object" || !Array.isArray(X.on) || !X.done || typeof X.done !== "object") { delete c.arcs; c.pending = c.pending.filter((e) => !e.arc); return; } X.on = X.on.filter((q) => q && byId[q.id] && byId[q.id].nodes[q.at]); if (!Number.isFinite(X.n)) X.n = -99; c.pending = c.pending.filter((e) => !e.arc || X.on.some((q) => q.id === e.arc && q.at === e.at)); for (const q of X.on) if (q.up && !c.pending.some((e) => e.arc === q.id)) delete q.up; }

  const api = { ARCS, afterGame, resolve, closeAll, open, told, clean, run, fill, words, afford, costOf, note };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersCareerArcs = api;
})(typeof self !== "undefined" ? self : globalThis);
