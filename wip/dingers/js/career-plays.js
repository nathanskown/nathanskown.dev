// Career's live plays: a decision on the bases or in the field between two at-bats, played out in the real ballpark.
// Nothing here touches an at-bat, the score or who wins. Each one is a play where no run is riding on it, and the
// chance shown on the button is the chance used. Looks: career-live.js.
(function (root) {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let H = null; // career.js hands over its own dice, helpers and award
  function bind(api) { H = api; }
  const IF = ["1B", "2B", "SS", "3B"], OF = ["LF", "CF", "RF"];
  // side: bases or field. at: which positions see it. base: the chance for an average player. by: the rating that moves it
  const PLAYS = {
    steal2: { side: "run", base: .6, by: "spd", kick: "On first", title: "The bag is right there",
      text: (c, d) => `Nobody's on ahead of you. ${d.arm} has a slow leg kick and hasn't looked over once.`,
      go: ["Take off", "Steal second"], hold: ["Stay put", "Let the hitter hit"],
      won: ["Safe!", "You beat the throw by half a step. The shortstop slaps the tag down anyway."], lost: ["Out at second", "The tag beats your slide. You jog back and nobody says a word."], held: ["You stay close", "The hitter works the count. The inning ends with you still on first."] },
    third: { side: "run", base: .62, by: "spd", kick: "Rounding second", title: "The coach is waving his arms",
      text: () => `A teammate singles to right. You're almost at second, and the right fielder is still going after the ball.`,
      go: ["Go for third", "First to third on a single"], hold: ["Hold at second", "Take the sure base"],
      won: ["Safe at third", "You pop up off the slide with dirt to your elbows. The coach is slapping his knees."], lost: ["Out at third", "He threw a dart. You were out by the length of a shoe."], held: ["You pull up", "You stop on the bag at second. The inning ends there."] },
    dive: { side: "field", at: IF, base: .52, by: "fld", kick: "A shot to your side", title: "It's off the bat fast",
      text: () => `Two out, nobody on. A hard grounder is heading for the hole, a long step out of reach.`,
      go: ["Lay out for it", "Full stretch, then up and throw"], hold: ["Knock it down", "Keep it in the infield"],
      won: ["What a play", "Flat out, up, and a strike across the diamond. The pitcher waits to bump your glove."], lost: ["Just past you", "It ticks off the end of the glove and rolls into the outfield."], held: ["You smother it", "No throw. A single, and nothing more than that."] },
    dp: { side: "field", at: ["2B", "SS"], base: .6, by: "fld", kick: "Runner coming hard", title: "One away, or two?",
      text: () => `A grounder to the other side of the infield, and the feed is on its way to you at the bag. The runner from first is about to slide.`,
      go: ["Turn two", "Catch, step, throw over him"], hold: ["Take the one", "Touch the bag and hang on"],
      won: ["Double play", "Across the bag and over his shoulder. The dugout is up before the ball lands in the mitt."], lost: ["Only the one", "The slide gets your foot and the throw pulls the first baseman off the bag. One out, not two."], held: ["One is plenty", "You keep the ball. The next hitter pops up."] },
    scoop: { side: "field", at: ["1B"], base: .6, by: "fld", kick: "At first base", title: "The throw is short",
      text: () => `The shortstop has rushed it. The ball is going to land right at your feet, and the runner is three steps away.`,
      go: ["Stretch for the scoop", "Stay on the bag and pick it"], hold: ["Come off the bag", "Block it, no extra base"],
      won: ["Picked clean", "Out of the dirt, backhand, foot on the bag. The shortstop owes you dinner."], lost: ["Under the glove", "It skips past and rolls to the fence. He takes second."], held: ["You block it", "Off the chest. He's safe at first and stays there."] },
    layout: { side: "field", at: OF, base: .5, by: "fld", kick: "Sinking liner", title: "It's dying in front of you",
      text: () => `Nobody on. A liner is dropping into the grass, and you're running as fast as you can go.`,
      go: ["Dive", "Glove out, all the way down"], hold: ["Play the hop", "Keep it in front of you"],
      won: ["What a catch!", "You slide ten feet on your chest and hold the glove up so everyone can see it."], lost: ["It gets by", "An inch short. It rolls behind you and he's into second standing."], held: ["You take the hop", "A clean single. Nobody ran on you."] },
    wall: { side: "field", at: OF, base: .46, by: "fld", kick: "Back, back, back", title: "You can feel the warning track",
      text: () => `Nobody on. It's high off the top of the wall if you let it go. You have three steps left.`,
      go: ["Go up for it", "Full speed into the padding"], hold: ["Play the carom", "Turn and wait for the bounce"],
      won: ["Off the wall, into the glove", "You hang there for a second, then come down with it. The pitcher has both hands on his head."], lost: ["Off the padding", "You hit the wall a step early and the ball comes back over you. A double."], held: ["Off the wall to you", "You read the bounce and hold him to a single."] },
    gun: { side: "field", at: OF, base: .5, by: "fld", kick: "He's testing your arm", title: "The runner isn't stopping",
      text: () => `A single to you with a man on first, and he's gone right through second. Third is a long way from here.`,
      go: ["Throw to third", "All the way in the air"], hold: ["Hit the cutoff", "Keep the hitter on first"],
      won: ["Cut him down", "One hop, right on the bag. The third baseman never had to move his glove."], lost: ["Up the line", "Strong enough, but wide. He's in at third."], held: ["In to the cutoff", "The smart throw. The next hitter grounds out."] },
    cs: { side: "field", at: ["C"], base: .48, by: "fld", kick: "He's going", title: "The runner breaks",
      text: () => `You see him out of the corner of your mask. The pitch is on its way and he has a good jump.`,
      go: ["Come up throwing", "Down to second"], hold: ["Hold the ball", "No chance of throwing it away"],
      won: ["Got him", "From your glove to the bag in under two seconds. He's still lying there looking at the umpire."], lost: ["Safe", "The tag comes down a fraction late."], held: ["You hold it", "He takes second. The next hitter strikes out."] },
  };
  const rating = (car, by) => clamp(Number(car.r && car.r[by]) || 45, 20, 90);
  // the chance shown and used: about seven points either way for every ten of the rating
  function odds(car, k) { const p = PLAYS[k]; return clamp(p.base + (rating(car, p.by) - 50) * .007, .25, .9); }
  const book = (car) => { const b = car.plays || (car.plays = {}); for (const k of ["tries", "won", "held", "sb", "cs"]) if (!Number.isFinite(b[k])) b[k] = 0; return b; };
  // after an at-bat you played yourself: does something come up? Never in a debut, at most once a game
  function maybe(car, g, sc) {
    if (!g || g.debut || g.play || g.walkoff || !g.pas.length || !sc || sc.summer) return null;
    const r = H.rnd(`${g.key}|liveplay|${g.i}`), pa = g.pas[g.pas.length - 1], B = book(car), close = B.n != null && car.n - B.n < 2;
    if (r() > (close ? .3 : 1)) return null;
    let k = null;
    // on the bases: only when the box score already says you're left there, so a run is never added or taken away
    const on = pa.kind === "1B" || pa.kind === "BB";
    if (on && !pa.line.r && !pa.line.sb && !(sc.runners || []).some(Boolean) && r() < .7) k = r() < .62 ? "steal2" : "third";
    else if (!on && g.i < H.PAS && r() < .26) { const mine = Object.keys(PLAYS).filter((q) => PLAYS[q].at && PLAYS[q].at.includes(car.p.pos)); if (mine.length) k = mine[Math.floor(r() * mine.length)]; }
    if (!k) return null;
    const pl = g.play = { k, i: g.pas.length - 1, inn: pa.inn, arm: sc.pitcher || "The pitcher", p: Math.round(odds(car, k) * 100) };
    // Separate from the result roll. Save the scouting read with the play so reloads keep it.
    if (k === "steal2" || k === "cs") {
      const steal = k === "steal2", roll = H.rnd(g.key + "|read|" + g.i + "|" + k);
      const first = steal ? ["Quick slide step", "Short delivery", "Normal delivery", "Long delivery", "Slow leg kick"]
                          : ["Huge jump", "Good jump", "Average jump", "Late break", "Runner hesitates"];
      const second = steal ? ["strong arm", "average arm", "slow transfer"] : ["pitch in the dirt", "pitch on the corner", "chest-high pitch"];
      const last = B.lastRead?.[k];
      const reads = first.flatMap((a,i) => second.map((b,j) => ({
        read: a + ", " + b + ".", chance: clamp(pl.p + (i-2)*8 + (j-1)*5, 25, 90)
      }))).filter(x => last == null || Math.abs(x.chance-last) >= 5);
      const choice = reads[Math.floor(roll()*reads.length)];
      pl.read = choice.read; pl.p = choice.chance;
      (B.lastRead ||= {})[k] = pl.p;
    }
    return pl;
  }
  function view(car, pl) {
    const p = PLAYS[pl.k], skill = p.by === "spd" ? "Speed" : "Fielding";
    const text = pl.read ? (pl.k === "steal2" ? "On first. " : "Runner going. ") + pl.read : p.text(car, {arm:pl.arm});
    return { kick: p.kick, title: p.title, text, side: p.side,
      choices: [["go", p.go[0], p.go[1] + " · " + pl.p + "% success · " + skill + " " + Math.round(rating(car,p.by))], ["hold", p.hold[0], p.hold[1]]] };
  }
  function end(pl) { const p = PLAYS[pl.k], o = pl.pick === "hold" ? p.held : pl.won ? p.won : p.lost; return { big: o[0], text: o[1] }; }
  // the answer. Same dice every time, so leaving and coming back never gets a second try
  function decide(car, g, pick) {
    const pl = g && g.play; if (!pl || pl.pick || !PLAYS[pl.k] || !["go", "hold"].includes(pick)) return null;
    const p = PLAYS[pl.k], B = book(car), X = H.helpers(car); pl.pick = pick; B.n = car.n;
    if (pick === "hold") { B.held++; pl.won = false; X.trust(.05); return pl; }
    pl.won = H.rnd(`${g.key}|liveplay|${pl.i}|go`)() * 100 < pl.p; B.tries++;
    const se = car.season.live || (car.season.live = { tries: 0, won: 0, gems: 0, clips: [] });
    se.tries++;
    if (pl.won) {
      B.won++; se.won++; X.fans(p.side === "run" ? .6 : 1); X.trust(.2); X.form(.04);
      if (p.side === "field") { se.gems++; X.bump("fld", .15); } else X.bump("spd", .06);
      if (pl.k === "steal2") { B.sb++; const pa = g.pas[pl.i]; if (pa && pa.line) pa.line.sb = (pa.line.sb || 0) + 1; }
      if (se.gems === 3 && p.side === "field") X.news(`${car.p.name}'s glove is making the highlight shows: three big plays already this season.`, "story", "priya");
      if (pl.k === "wall") X.trophy("wallcatch"); if (B.sb === 10) X.trophy("wheels");
      if (!(car.book || []).some((m) => m.id === "gem") && p.side === "field") X.memory("gem", { kind: "first", title: "First highlight play", head: end(pl).big, text: end(pl).text });
    } else { X.trust(-.12); X.form(-.03); if (pl.k === "steal2") B.cs++; }
    se.clips.push({ k: pl.k, won: pl.won, opp: g.opp.full, inn: pl.inn }); if (se.clips.length > 6) se.clips.splice(se.clips.findIndex((c) => !c.won) < 0 ? 0 : se.clips.findIndex((c) => !c.won), 1);
    return pl;
  }
  // the best glove in the league: enough big plays made, and most of the tries
  function gloveAward(car) {
    const s = car.season && car.season.live; if (!s || s.gloved || s.gems < 5 || s.won / s.tries < .55 || car.level === "COL") return false;
    s.gloved = 1; H.award(car, `${H.LV[car.level].name} Glove of the Year at ${H.POS_NAME[car.p.pos].toLowerCase()}`, "glove"); return true;
  }

  /* ---------- round numbers: the countdown, and the night it happens ---------- */
  const MARKS = { h: [100, 250, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000], hr: [25, 50, 100, 200, 300, 400, 500, 600, 700, 800] };
  const WORD = { h: "hits", hr: "homers" }, comma = (n) => n.toLocaleString("en-US");
  const under = (v, l) => l.filter((n) => n <= v).pop() || 0;
  function chase(car) { // the nearest round number, when it is close enough to feel
    if (car.level !== "MLB" || !car.mlb) return null;
    return Object.keys(MARKS).map((k) => { const v = car.mlb[k] || 0, n = MARKS[k].find((x) => x > v), from = under(v, MARKS[k]); return n && { k, n, v, left: n - v, word: WORD[k], pct: Math.round((v - from) / (n - from) * 100) }; })
      .filter((x) => x && x.left <= (x.k === "h" ? 25 : 8)).sort((a, b) => a.left / (a.k === "h" ? 3 : 1) - b.left / (b.k === "h" ? 3 : 1))[0] || null;
  }
  function mark(car, line, opp) { // after a featured game. Numbers reached before this existed are never celebrated late
    if (car.level !== "MLB") return;
    const M = car.marks || (car.marks = { h: 0, hr: 0 });
    for (const k of ["h", "hr"]) { const n = under(car.mlb[k], MARKS[k]); if (n <= (M[k] || 0)) continue; M[k] = n;
      car.scenes.push({ id: "mile", n, stat: k, here: car.mlb[k] - line[k] < n, opp, tot: car.mlb[k] }); }
  }

  /* ---------- the rival, before you step in ---------- */
  function duel(car, sc, g) { // once a game, the first time you face the arm who's been there since college
    if (!sc || !sc.ace || !g || g.duel || g.debut) return null; g.duel = 1;
    const a = car.people.ace, h = a.h2h || {}, last = a.last, ab = h.ab || 0;
    const tale = !h.pa ? "The first time you two meet. It won't be the last." : `${h.h} for ${ab}${h.hr ? `, ${h.hr} homer${h.hr === 1 ? "" : "s"}` : ""}, ${h.k} strikeout${h.k === 1 ? "" : "s"}. ${h.h / Math.max(1, ab) >= .3 ? "You've had the better of it." : h.k >= Math.max(2, ab * .35) ? "The edge is still on the mound." : "Too close to call."}`;
    return { id: "duel", cards: [["Rival", a.name, `${a.kind}, up to ${a.velo + 1} mph. ${last ? `Last time: ${String(last.res).toLowerCase()}.` : "You know the name."}`, "arm"], ["Head to head", h.pa ? `${h.pa} time${h.pa === 1 ? "" : "s"} up` : "Round one", tale, "bat"]] };
  }

  /* ---------- the season, as a film ---------- */
  function film(car) {
    const s = car.season; if (!s || s.played < 5) return null;
    const line = car.level === "MLB" ? s.byLevel.MLB || H.blank() : s.stats, o = H.slash(line), out = [];
    out.push(["open", `${s.year}`, s.team, `${line.g} games. ${line.h} hits. One very long summer.`]);
    const duel=s.duelClip, letter=car.lockerLetter;
    if(duel) out.push(["open",duel.post?"October rematch":"The rematch",duel.name,
      "Last meeting: "+duel.before+". This time: "+duel.after+"."]);
    if(letter?.year===s.year) out.push(["locker","From the first clubhouse","Still in touch",letter.reply]);
    const milestone=car.book?.filter(m=>m.y===s.year && m.card && (m.gold || m.id.startsWith("aim-"))).pop();
    if(milestone) out.push(["celebrate","One for the scrapbook",milestone.title,milestone.head || milestone.text || s.team]);
    if (s.long) out.push(["long", "The longest one", `${s.long.d} feet`, `Off ${s.long.by}, against the ${s.long.opp}. They're still looking for the ball.`]);
    const c = (s.live && s.live.clips || []).filter((x) => x.won); for (const x of c.slice(-2)) out.push([`play:${x.k}`, `Against the ${x.opp}`, PLAYS[x.k].won[0], PLAYS[x.k].won[1]]);
    if (s.best) out.push(["best", "The best night", `${s.best.line.h} for ${s.best.line.ab}${s.best.line.hr ? `, ${s.best.line.hr} homer${s.best.line.hr === 1 ? "" : "s"}` : ""}`, `Against ${car.level === "COL" ? "" : "the "}${s.best.opp}${s.best.line.rbi ? `, with ${s.best.line.rbi} batted in` : ""}. ${s.best.quote || ""}`.trim()]);
    out.push(["end", "The last page", `${H.f3(o.avg)} · ${line.hr} HR · ${line.rbi} RBI`, o.ops >= .85 ? "A year people will bring up when they talk about you." : o.ops >= .7 ? "A solid year. You know exactly which at-bats you want back." : "Not the year you wanted. The cage opens in January."]);
    return out;
  }
  /* ---------- October, as a film: only what the save remembers ---------- */
  // say: { club: id => full name, round: series => its name }. Reads the career and changes nothing
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  function october(car, say) {
    const P = car.post, s = car.season; if (!P || !s || !Array.isArray(P.series) || P.year !== s.year) return null;
    const mine = P.series.filter((x) => x && (x.a === car.club || x.b === car.club) && x.wa + x.wb > 0).sort((a, b) => a.round - b.round); if (!mine.length) return null;
    const us = (x) => (x.a === car.club ? x.wa : x.wb), them = (x) => (x.a === car.club ? x.wb : x.wa), foe = (x) => (x.a === car.club ? x.b : x.a);
    const games = (x) => (s.games || []).filter((g) => g.post && g.opp === foe(x)), score = (g) => `${g.us}–${g.them}`, many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
    const line = (g) => [`${g.h} for ${g.ab}`, g.hr && many(g.hr, "homer"), g.rbi && `${g.rbi} RBI`].filter(Boolean).join(", ");
    const last = mine[mine.length - 1], champ = P.champ === car.club, total = mine.reduce((n, x) => n + x.wa + x.wb, 0), seed = s.post && s.post.seed, out = [];
    out.push(["open", "October " + P.year, say.club(car.club), `${seed ? `The No. ${seed} seed${mine[0].round ? ", with a bye in the first round" : ""}. ` : ""}${many(total, "game")} of October baseball.`]);
    mine.slice(0, -1).forEach((x, i) => { // the rounds you got through, each with your best game in it
      const best = games(x).filter((g) => g.hr || g.rbi || g.h > 1).sort((a, b) => b.hr - a.hr || b.rbi - a.rbi || b.h - a.h)[0];
      out.push([["rail", "walk", "long"][i % 3], say.round(x), `Won ${us(x)}–${them(x)}`, `Past the ${say.club(foe(x))}.${best ? ` Your best night: ${line(best)} in a${/^(8|1[18]\b)/.test(score(best)) ? "n" : ""} ${score(best)} ${best.won ? "win" : "loss"}.` : ""}`]);
    });
    const duel = s.duelClip; if (duel && duel.post) out.push(["best", "October rematch", duel.name, `Last meeting: ${duel.before}. This time: ${duel.after}.`]);
    const rv = car.rivalSeries && car.rivalSeries.octoberLast;
    if (rv && rv.year === P.year && car.rival && rv.club !== foe(last) && mine.some((x) => foe(x) === rv.club)) out.push(["rail", "The rivalry", `${car.rival.name}, again`, `Your last October meeting finished ${rv.score}.${rv.play ? ` ${rv.play}.` : ""}`]);
    // the last game: the score, your line, and the swing that mattered most, if there was one
    const end = games(last).pop(), R = car.last, same = end && R && R.post && R.oppId === end.opp && R.us === end.us && R.them === end.them;
    const big = same ? (R.pas || []).filter((p) => p.walkoff || p.runs || ["1B", "2B", "3B", "HR"].includes(p.kind)).sort((a, b) => !!b.walkoff - !!a.walkoff || b.runs - a.runs || (b.kind === "HR") - (a.kind === "HR"))[0] : null;
    out.push([champ ? "rush" : "alone", `${say.round(last)} · Game ${last.wa + last.wb}`, end ? score(end) : `${champ ? "Won" : "Lost"} ${us(last)}–${them(last)}`,
      `${end ? `The series ${champ ? "won" : "lost"}, ${us(last)}–${them(last)}, against the ${say.club(foe(last))}.` : `Against the ${say.club(foe(last))}.`}${end ? ` You went ${line(end)}.` : ""}${big ? ` ${nth(big.inn)} inning: ${big.banner || big.label}.` : ""}`]);
    const pl = s.postLine, mvp = (car.awards || []).some((a) => a.y === P.year && a.name === "World Series MVP");
    out.push([champ ? "party" : "sit", champ ? (mvp ? "World Series MVP" : "Champions") : "The season stops here", pl && pl.ab ? `${pl.h} for ${pl.ab}${pl.hr ? ` · ${pl.hr} HR` : ""}` : champ ? `${P.year} champions` : `${P.year}`,
      champ ? "Your whole October, on one line. Nobody in this room is going home early." : last.round === 3 ? `Your whole October, on one line. The ${say.club(foe(last))} take the title.` : "Your whole October, on one line. The lights go off one row at a time."]);
    return out;
  }
  const seen = (m) => ({ h: under((m && m.h) || 0, MARKS.h), hr: under((m && m.hr) || 0, MARKS.hr) });
  const api = { bind, seen, PLAYS, odds, maybe, view, end, decide, gloveAward, chase, mark, duel, film, october, MARKS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DingersCareerPlays = api;
})(typeof self !== "undefined" ? self : globalThis);
