/* Dingers: the game. Screens, the pitch clock, input, saving, stats, streaks, the clubhouse and sharing.
   Career, Three Innings, Home Run Derby and practice.
   The 3D ballpark (world.js) is driven from one frame loop; without WebGL2 the 2D field (field.js) stands in.
   Swing timing is judged from the input event's own timestamp (event.timeStamp), never from frame time.
   Every pitch is saved the moment it is thrown and again when it resolves, so a reload can't redo a pitch. */
(function () {
  "use strict";
  const S = self.DingersSim, F = self.DingersField, TM = self.DingersTeams, SND = self.DingersSound;
  const $ = (id) => document.getElementById(id);
  const app = $("app");
  const systemMotion = matchMedia("(prefers-reduced-motion: reduce)"), reduceMQ = { get matches() { return !!store.steady || systemMotion.matches; } };
  // laptops, and phones turned sideways: the controls sit in a column beside the field (matches the CSS)
  const wideMQ = matchMedia("(min-width: 900px) and (min-aspect-ratio: 1/1), (orientation: landscape) and (max-height: 520px) and (min-width: 560px)");
  const WINDUP = 1000; // ms from tapping Pitch to release
  const SWING_MS = 300, MEET = 0.42; // how far into the swing the bat meets the ball
  const swingPhase = (t) => Math.min(1, Math.max(0, t < cur.meetAt ? MEET * (1 - (cur.meetAt - t) / cur.lead) : MEET + (t - cur.meetAt) / SWING_MS));
  const EPOCH = "2026-12-12"; // Dingers No. 1

  /* ---------- storage (v2: practice; v1 kept only the uniform and gear) ---------- */
  const {store,save,sync,recordRound,recordRank}=self.DingersStorage;
  // Retired challenge links open the clubhouse without changing saved history.

  { const q = new URLSearchParams(location.search), v = q.get("vs");

    if (v) { q.delete("vs"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); } }

  // the founder's private link (?founder=<code>) opens every piece of gear on that device. Only a fingerprint of the
  // code lives here, never the code itself
  const FOUNDER = "e64933c0ade5c3d3a7f32d3492a8db881423e87427981b4827149c7d28d8e10c";
  (async () => {
    const q = new URLSearchParams(location.search), code = q.get("founder");
    if (!code) return;
    q.delete("founder"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
    try {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
      if ([...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("") !== FOUNDER) return;
      store.founder = true; save(); castKey = ""; if (app.dataset.screen === "home") renderHome();
    } catch (e) { /* no secure context: nothing to unlock */ }
  })();

  /* ---------- dates (the visitor's local day) ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const today = () => keyOf(new Date());
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  /* ---------- gear (cosmetic only) ---------- */
  const GEAR = {
    bat: [{ id: "ash", name: "Ash", color: "#d9b98a", rgb: [0.86, 0.7, 0.5], spec: 0.5, at: 0 }, { id: "maple", name: "Black maple", color: "#2b2623", rgb: [0.07, 0.065, 0.06], spec: 1.1, at: 7 },
      { id: "cherry", name: "Cherry", color: "#8b2f24", rgb: [0.42, 0.1, 0.07], spec: 0.9, at: 60 }, { id: "gold", name: "Gold bat", color: "#e8b730", rgb: [1, 0.72, 0.2], spec: 2.2, at: 365 }],
    helmet: [{ id: "gloss", name: "Gloss", color: "#4a6ed8", at: 0 }, { id: "matte", name: "Matte", color: "#2d3550", at: 3 }, { id: "chrome", name: "Chrome", color: "#c9d1dc", at: 30 }],
    gloves: [{ id: "team", name: "Team color", color: null, at: 0 }, { id: "black", name: "Black", color: "#1a1b20", rgb: [0.06, 0.06, 0.07], at: 5 },
      { id: "white", name: "White", color: "#eeece6", rgb: [0.9, 0.89, 0.86], at: 21 }, { id: "red", name: "Red", color: "#c22a2a", rgb: [0.62, 0.08, 0.08], at: 45 },
      { id: "gold", name: "Gold", color: "#e2b23a", rgb: [0.95, 0.68, 0.2], at: 200 }],
    cleats: [{ id: "black", name: "Black", color: "#15171c", rgb: [0.05, 0.05, 0.06], at: 0 }, { id: "white", name: "White", color: "#f1efe8", rgb: [0.92, 0.91, 0.88], at: 14 }, { id: "volt", name: "Volt", color: "#c8ff3d", rgb: [0.72, 1, 0.15], at: 100 }],
  };
  // gear earned by doing something, not by streak: "ach" names the feat (ACH below). Still only for looks
  GEAR.bat.splice(2, 0, { id: "birch", name: "Walk-off birch", color: "#ecd9a6", rgb: [0.93, 0.84, 0.62], spec: 0.7, ach: "walkoff" }, { id: "moon", name: "Moonshot", color: "#24345e", rgb: [0.1, 0.15, 0.32], spec: 1.4, ach: "moon" });
  GEAR.helmet.splice(2, 0, { id: "satin", name: "Satin", color: "#3c4a72", ach: "stamps3" });
  GEAR.gloves.splice(2, 0, { id: "navy", name: "Navy", color: "#1d2d5c", rgb: [0.1, 0.15, 0.32], ach: "hr10" });
  GEAR.cleats.splice(2, 0, { id: "gray", name: "Road gray", color: "#9a9ea6", rgb: [0.6, 0.61, 0.64], ach: "derby20" }, { id: "gold", name: "Gold", color: "#e2b23a", rgb: [0.95, 0.68, 0.2], ach: "parks8" });
  GEAR.bat.splice(4, 0, { id: "road", name: "Road trip maple", color: "#7a3b22", rgb: [0.42, 0.16, 0.08], spec: 1.2, ach: "chal8" });
  GEAR.gloves.splice(3, 0, { id: "clay", name: "Clay", color: "#a8502e", rgb: [0.56, 0.2, 0.1], ach: "feats8" });
  const ACH = {
    chal8: { what: "Finish 8 ballpark challenges", ok: () => Object.keys((store.book || {}).chal || {}).length >= 8 },
    feats8: { what: "Finish 8 Derby feats", ok: () => Object.keys((store.dbook || {}).done || {}).length >= 8 },
    walkoff: { what: "Win a Three Innings game", ok: s => s.wins >= 1 || innRec().w > 0 },
    moon: { what: "Hit one 450 feet", ok: () => ((store.derby || {}).far || 0) >= 450 || farDaily() >= 450 },
    stamps3: { what: "Stamp 3 parks", ok: () => Object.keys(stamps()).length >= 3 },
    hr10: { what: "Win 10 Three Innings games", ok: s => s.hr >= 10 || innRec().w >= 10 },
    derby20: { what: "Score 20 in a Derby", ok: () => ((store.derby || {}).best || 0) >= 20 },
    parks8: { what: "Stamp 8 parks", ok: () => Object.keys(stamps()).length >= 8 },
  };
  // your longest daily-game homer, from the saved pitch logs
  function farDaily() { let far = 0; for (const k of Object.keys(store.days)) for (const e of (store.days[k] && store.days[k].log) || []) if (e && e.res && e.res.kind === "HR" && e.res.dist > far) far = e.res.dist; return far; }
  let achMemo = null; // worked out once per Locker visit: the logs don't change while it's open
  function gearOpen(g) {
    if (store.founder) return true;
    if (g.ach) { if (!achMemo) { const s = stats(); achMemo = {}; for (const k of Object.keys(ACH)) achMemo[k] = !!ACH[k].ok(s); } return achMemo[g.ach]; }
    return g.at <= Math.max(store.bestStreak || 0, innRec().w);
  }
  const GEAR_NAME = { bat: "Bats", helmet: "Helmets", gloves: "Batting gloves", cleats: "Cleats" };
  function gearPick(k) { return GEAR[k].find((g) => g.id === store.gear[k] && gearOpen(g)) || GEAR[k][0]; }
  function gear3D() { const worn = look && look.gear && look.gear.wear, wear = worn ? { sleeve: !!worn.sleeve, guard: !!worn.guard, stickers: worn.stickers ? look.gear.num : null, socks: worn.socks === "high" } : null; if (look && look.gear) { const g = (k) => GEAR[k].find((x) => x.id === look.gear[k]) || GEAR[k][0], b = g("bat"); return { bat: b.rgb, batSpec: b.spec, helmet: g("helmet").id, gloves: g("gloves").rgb || null, cleats: g("cleats").rgb, wear }; } const b = gearPick("bat"); return { bat: b.rgb, batSpec: b.spec, helmet: gearPick("helmet").id, gloves: gearPick("gloves").rgb || null, cleats: gearPick("cleats").rgb }; }
  function gear2D() { return { bat: gearPick("bat").color, helmet: myTeam().a, cleats: gearPick("cleats").color, gloves: gearPick("gloves").color || myTeam().b }; }

  /* ---------- teams and colours ---------- */
  let look = null; // Career mode: the uniform, the name and number, and the other club for the at-bat being played (career-ui.js)
  const myTeam = () => (look ? look.team : TM.byId[store.team] || TM.byId.DGR);
  const lum = (h) => { const c = TM.hex(h).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const toHex = (c) => "#" + c.map((v) => pad(Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16))).join("");
  const mix = (h, to, k) => { const a = TM.hex(h), b = TM.hex(to); return toHex(a.map((v, i) => v + (b[i] - v) * k)); };
  // a fill white text can sit on (4.5:1), and an accent that reads on the dark glass
  function fillOf(h) { let c = h, k = 0; while (contrast(c, "#ffffff") < 4.6 && k < 20) c = mix(h, "#000000", (k += 1) * 0.05); return c; }
  function accentOf(t) {
    const base = lum(t.b) > lum(t.a) ? t.b : t.a; let c = base, k = 0;
    while (contrast(c, "#0b0f1c") < 6 && k < 20) c = mix(base, "#ffffff", (k += 1) * 0.06);
    return c;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const jerseyName = () => (look ? look.name : store.jname || "").toUpperCase();
  const jerseyNum = () => (look ? look.num : store.jnum == null || store.jnum === "" ? 27 : store.jnum);
  const teamName = (t) => `${t.city ? t.city + " " : ""}${t.name}`;
  function applyTeam() {
    const t = myTeam(), st = document.documentElement.style, fill = fillOf(t.a);
    st.setProperty("--ta", fill); st.setProperty("--ta-l", mix(fill, "#ffffff", 0.18)); st.setProperty("--tb", accentOf(t));
    document.querySelector('meta[name="theme-color"]').setAttribute("content", mix(fill, "#050813", 0.7));
    $("clubSw").style.background = `linear-gradient(135deg, ${t.a} 50%, ${t.b} 50%)`;
    $("clubTxt").innerHTML = store.team ? `<b>${esc(teamName(t))}</b> · ${esc(jerseyName() ? jerseyName() + " " : "")}#${jerseyNum()}` : "Pick your team";
  }

  /* ---------- the stage: 3D if the browser can, 2D otherwise ---------- */
  const presentation = self.DingersPresentation;
  const pace = presentation.pacing();
  let stage = null, field = null;
  function initPark() {
    if (stage || field) return;
    try { if (!/[?&]flat\b/.test(location.search)) stage = new self.DingersStage.Stage($("stage")); } catch (e) { if (location.search.includes("debug")) console.warn(e.stack); stage = null; } // ?flat: test the no-3D view
    if (!stage) { $("stage").hidden = true; $("cv").hidden = false; field = new F.Field($("cv")); }
    app.classList.toggle("no-3d", !stage); // the screens that sit beside the 3D park center themselves when there is none
  }
  if (/[?&]debug\b/.test(location.search) || /[?&]showcase=/.test(location.search)) self.__dg = { get stage() { return stage; }, get cur() { return cur; }, get game() { return game; }, frame: (t) => frame(t, true) };
  $("stage").addEventListener("webglcontextlost", (e) => { e.preventDefault(); goFlat(); });
  function goFlat() { // the 3D park is gone: carry on over the flat field
    if (!stage) return;
    pause("hidden");
    lostBoard = stage.boardB;
    stage = lastOut = null; displaySettings(); app.classList.add("no-3d");
    $("carryLive").hidden=true;
    $("stage").hidden = true;
    $("cv").hidden = false;
    field = new F.Field($("cv"));
    field.jersey = String(jerseyNum());
    field.setDay((game?.mode || "Clubhouse").toUpperCase());
    cast(cur?.ab, game?.key);
    ringAt({}, null);
    zoneAt({}, null);
    $("broadcast").hidden = true;
    if (cur?.rep) endReplay();
    say("Graphics interrupted. Switched to the 2D field.");
  }
  // phones take the graphics away from a page that sat in the background, then offer them back. Take them: rebuild the ballpark
  // where the game stands, instead of leaving the flat field up until the page is reloaded
  let lostBoard = null;
  $("stage").addEventListener("webglcontextrestored", () => {
    if (stage) return;
    try { stage = new self.DingersStage.Stage($("stage")); } catch { stage = null; return; }
    $("stage").hidden = false; $("cv").hidden = true; field = null; app.classList.remove("no-3d");
    castKey = ""; frame.started = false; frame.last = 0;
    cast(cur?.ab, game?.key);
    if (lostBoard) stage.board({ ...lostBoard, dinger: false });
    const scr = app.dataset.screen;
    stage.shot(scr === "home" ? "home" : scr === "club" || scr === "career" ? "locker" : scr === "day" ? "celebrate" : cur?.top ? "pitch" : "plate");
    displaySettings(); say("Graphics restored.");
  });
  // your nine in Three Innings each have a number of their own. Yours stays on the pitcher
  const batNum = (i) => { const n = [4, 12, 23, 35, 9, 44, 18, 7, 51][i]; return n === Number(jerseyNum()) ? 60 + i : n; };
  let oppTeam = null, castKey = "", liveWas = null;
  let homeField = null; // the flat home-screen park, made the first time it's needed
  function cast(ab, seed) {
    oppTeam = look ? look.opp : TM.opponent(myTeam().id, seed || today());
    document.documentElement.style.setProperty("--opp", fillOf(oppTeam.a));
    if (!stage) { if (field) { field.gear = gear2D(); field.team = myTeam(); field.opp = oppTeam; field.road = !!(look && look.road); field.homeAB = ab || field.homeAB; } return; }
    const preview = seed === "clubhouse", top = !!(ab && ab.top), hitter = !preview && !top && !look && ab && ab.bi != null && game && isInn() ? { name: namesOf(ab).who.split(" ").pop().toUpperCase(), number: batNum(ab.bi % 9) } : null, key = [hitter ? hitter.number : "", preview, myTeam().id, oppTeam.id, jerseyName(), jerseyNum(), JSON.stringify(gear3D()), look && look.face ? JSON.stringify(look.face) : "", top, !!(look && look.road)].join("|");
    if (key !== castKey) { castKey = key; stage.setCast({ preview, top, road: !!(look && look.road), team: myTeam(), opp: oppTeam, gear: gear3D(), face: look && look.face, name: jerseyName(), number: jerseyNum(), hitter }); if (stage.ab) stage.setAB(stage.ab); }
    if (ab) stage.setAB(ab);
    stage.ribbon(`${teamName(look && look.road ? oppTeam : myTeam()).toUpperCase()}   ·   DINGERS   ·   ${jerseyName() ? jerseyName() + " " : "NUMBER "}${jerseyNum()}   ·   READ IT. TIME IT. WALK IT OFF.`);
  }

  /* ---------- a day's record ---------- */
  // day: { log: [{ ab, inp, res, pts }], gs, pending, done, pts, end, rank, live }
  const paOf = (log) => { const pas = []; let curPA = []; for (const e of log) { curPA.push(e); if (e.res.paEnd) { pas.push(curPA); curPA = []; } } if (curPA.length) pas.push(curPA); return pas; };
  // a saved day's result, as it was played. Only a "tie" saved before the tie fix without the score actually level
  // (possible on launch night) counts as short; a real tie stays a tie, whatever rules version it was saved under
  const endOf = (d) => (d.end === "tie" && !d.rules && d.gs && d.gs.us < d.gs.them ? "lose" : d.end);
  function summary(log, end) {
    let pts = 0, hits = 0, hr = 0, runs = 0;
    for (const e of log) { pts += e.pts; if (e.res.hit) hits++; if (e.res.kind === "HR") hr++; runs += e.res.runs || 0; }
    const L = log.length ? log[log.length - 1] : null, last = L ? L.res.kind : null, two = !!(L && L.ab && L.ab.s === 2);
    return { pts, hits, hr, runs, pitches: log.length, end, rank: S.rank(pts, end, { hr, last, two, down2: !!(game && game.sc && game.sc.them - game.sc.us >= 2), key: game && game.key }), headline: S.HEADLINE[end] || "" };
  }
  function stats() {
    const done = Object.keys(store.days).filter((k) => store.days[k].done).sort();
    const onTime = new Set(done.filter((k) => store.days[k].live !== false)); // played on the day: the win streak counts only these
    const kept = new Set(done); // the play streak forgives a missed midnight: finishing yesterday's challenge late keeps it going
    let sum = 0, best = 0, wins = 0, ties = 0, hr = 0;
    for (const k of done) { const d = store.days[k]; sum += d.pts; best = Math.max(best, d.pts); if (d.end === "win") wins++; if (endOf(d) === "tie") ties++; hr += d.hr || 0; }
    let k = today(), streak = 0;
    if (!kept.has(k)) k = addDays(k, -1);
    while (kept.has(k)) { streak++; k = addDays(k, -1); }
    let run = 0, bestRun = 0, prev = null;
    for (const d of [...kept].sort()) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; bestRun = Math.max(bestRun, run); prev = d; }
    // win streak: walk-offs on the day, in a row. A loss, a tie or a missed day ends it; today still unplayed doesn't.
    const won = (d) => onTime.has(d) && store.days[d].end === "win";
    let wk = today(), winStreak = 0;
    if (!onTime.has(wk)) wk = addDays(wk, -1);
    while (won(wk)) { winStreak++; wk = addDays(wk, -1); }
    let wrun = 0, bestWin = 0, wprev = null;
    for (const d of [...onTime].sort()) { wrun = won(d) ? (wprev && addDays(wprev, 1) === d ? wrun + 1 : 1) : 0; bestWin = Math.max(bestWin, wrun); wprev = won(d) ? d : null; }
    bestRun = Math.max(bestRun, store.bestStreak || 0);
    if (bestRun !== store.bestStreak) { store.bestStreak = bestRun; save(); }
    return { played: done.length, avg: done.length ? Math.round(sum / done.length) : 0, best, wins, ties, hr, streak, bestStreak: bestRun, winStreak, bestWin, winPct: done.length ? Math.round(((wins + ties / 2) / done.length) * 100) : 0 }; // a tie is half a win
  }

  /* ---------- the tutorial: four scripted pitches ---------- */
  const TUT_SC = { key: "tutorial", title: "Tutorial", goal: "Learn the trail, the timing and the aim", inn: 9, us: 3, them: 4, outs: 1, runners: [0, 1, 0], count: [1, 1], ph: "R", velo: 95, kind: "Tutorial", mix: { FF: 60, SL: 25, CH: 15 }, lineup: ["R"], startBehind: true };
  const TUT = [
    { pitch: { t: "FF", mph: 94, x: 0.05, z: 0.5 }, ring: true, before: "Every pitch leaves a coloured trail for the first third of its flight. Tap Pitch, then watch the ball leave the pitcher's hand.",
      pause: "See the white streak? White means a four-seam fastball: straight and fast. When you continue, tap the ball as it reaches the plate, right when the orange ring lights up (or press Space).", after: { good: "That's it. Fastball read, swing on time.", bad: "Close. The ring shows the moment: swing right as it lights up." } },
    { pitch: { t: "SL", mph: 86, x: 0.3, z: -0.55 }, before: "Not every pitch is worth swinging at. Tap Pitch and watch the trail.",
      pause: "The red trail means slider. Watch for LOW and a glowing bottom edge as the pitch dives. Let it pass for a ball.", after: { good: "Good take. Laying off pitches like that gets you ahead in the count.", bad: "That slider ended up in the dirt. When LOW appears, let it go." } },
    { pitch: { t: "FF", mph: 95, x: -0.2, z: 0.82 }, ring: true, before: "Where you tap aims the swing. Right on the ball is a line drive. A little under it lifts it into the air; a little over it chops it on the ground.",
      pause: "White again, and this one's up in the zone. Tap about a fingertip under the ball as it crosses the plate to lift it. The box on the plate is the strike zone.", after: { good: "Lifted. Getting under a high fastball is how home runs happen.", bad: "Aim just under the ball to lift it. Space always swings through the middle of the zone." } },
    { pitch: { t: "CH", mph: 86, x: 0.15, z: 0.35 }, before: "Your turn, no help. Before the pitch you can guess: Sit fastball or Sit off-speed. Guess right and the timing window opens up. This pitcher loves the changeup (blue streak).", after: null },
  ];
  function tutAB(i) {
    const t = TUT[i];
    return { inning: "B9", us: 3, them: 4, outs: 1, runners: [0, 1, 0], count: "1-1", b: 1, s: 1, ph: "R", bh: "R", shift: "none", odds: { FF: 60, SL: 25, CH: 15 }, bi: 0, pa: i, pitch: Object.assign({}, t.pitch) };
  }

  /* ---------- game state ---------- */
  let game = null;
  let cur = null;    // the pitch being played
  let phase = "idle"; // idle | windup | flight | after | result
  let paused = null;  // { at, why: 'hidden'|'coach' }
  let filmT = null, autoT = null, lastOut = null, clock = 0;

  // what a finished game adds up to, the words for it, and the announcements other code can listen to. None of them can change a pitch
  const SB = self.DingersScorebook, BOOTH = self.DingersBooth, CLUBS = self.DingersClubhouse, MO = self.DingersMoments;
  const said = []; // the booth's last lines, so it doesn't repeat itself
  const I = self.DingersInnings; // Three Innings wraps the daily game's at-bat rules in a whole game (see innings.js)
  const PIT = self.DingersPitching; // the pitching half of Three Innings, and the Home Run Derby
  const isInn = () => !!game && game.mode === "innings";
  const isDerby = () => !!game && game.mode === "derby";
  // Career mode (career.js rules, career-ui.js screens) is fetched by career-load.js, so look it up when it is needed
  const isCareer = () => !!game && game.mode === "career";
  const rules = () => (isInn() ? I : isDerby() ? PIT.derby : isCareer() ? self.DingersCareer.rules : S);
  const modeName = () => (isCareer() ? game.label : { practice: "Practice", innings: "Three innings", derby: "Derby" }[game.mode] || "Dingers");

  // hold: between pitches of one at-bat the controls stay where they are
  function setPhase(p, hold) { phase = p; if (p === "windup" || p === "result") SND.hush(p === "windup" ? 1.1 : 0.5); // the music goes down as the pitcher starts
    if (leaving && !midPitch(p)) setTimeout(() => { if (leaving) goHome(); }, 0); // you asked to leave during the pitch
    if (p !== "after") app.dataset.watch = ""; app.dataset.phase = p; app.dataset.hold = hold ? "1" : ""; }
  function setNo(a, b) { $("dayNo").innerHTML = a + (b ? `<span class="dg-no-d"> · ${b}</span>` : ""); }
  // Career's Summer Derby: only homers count. Its game state carries a stand-in score (0-99) that must never be shown or said
  const inSummer = () => isCareer() && !!game.sc?.summer;
  // The host is a game fact, including when the 3D stage is unavailable.
  const roadAtBat = () => isCareer() && !inSummer() && game.sc?.home === false;
  const innLabel = (ab) => (ab.inning[0] === "T" ? "TOP " : "BOT ") + ab.inning.slice(1);
  // the score bug's inning: an arrow (up = top, down = bottom) and the number, said in words for screen readers
  const innBug = (ab) => { const top = ab.inning[0] === "T", n = ab.inning.slice(1);
    return `<svg class="dg-inn-arw" viewBox="0 0 10 8" aria-hidden="true"><path d="${top ? "M5 0 10 8H0z" : "M0 0h10L5 8z"}"/></svg><span aria-hidden="true">${n}</span><span class="dg-sr">${top ? "Top" : "Bottom"} of the ${n}${["th", "st", "nd", "rd"][(n % 100 >= 11 && n % 100 <= 13) || n % 10 > 3 ? 0 : n % 10]}</span>`; };
  const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

  // The phone's Back (a button, or a swipe from the edge) goes home first, the way the logo does, instead of off the site mid-game.
  // One step is added to the browser's history on the way in, and taken out again on the way home.
  let stepping = false, hashNow = location.hash;
  const guard = () => { try { if (!history.state?.dingers) history.pushState({ dingers: 1 }, ""); } catch (e) { /* a browser that won't: Back leaves, as it always did */ } };
  addEventListener("popstate", () => {
    if (stepping) { stepping = false; if (app.dataset.screen !== "home" || document.querySelector("dialog[open]")) guard(); return; }
    if (location.hash !== hashNow) { hashNow = location.hash; if (app.dataset.screen !== "home") guard(); return; } // "Skip to content", not Back
    const open = [...document.querySelectorAll("dialog[open]")].pop();
    if (open) { if (open.requestClose) open.requestClose(); else open.close(); } else if (app.dataset.screen !== "home") goHome();
    if (app.dataset.screen !== "home" || document.querySelector("dialog[open]")) guard(); // still here: a window closed, a pitch to finish, or the game is paused
  });
  // a window over the menu is a step too: Back closes it
  new MutationObserver(() => {
    if (app.dataset.screen !== "home") return;
    if (document.querySelector("dialog[open]")) guard(); else if (history.state?.dingers && !stepping) { stepping = true; history.back(); }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["open"] });
  function show(screen) {
    for (const id of ["home", "play", "day", "club", "career"]) $(id).hidden = id !== screen;
    const from = app.dataset.screen;
    if (screen !== "home") guard(); else if (from && from !== "home" && history.state?.dingers) { stepping = true; history.back(); }
    app.dataset.screen = screen; app.dataset.game = (screen === "play" || screen === "day") && game ? game.mode : "";
    if (screen !== "play") { app.dataset.side = ""; app.dataset.summer = ""; }
    // leaving the at-bat: drop the two-strike badge, so its text isn't left behind for screen readers
    if (screen !== "play") $("broadcast").hidden = true;
    if (screen !== "play") document.querySelectorAll(".dg-swb.is-nudge").forEach((b) => { b.classList.remove("is-nudge"); b.removeAttribute("aria-description"); });
    if (stage) {
      if (screen === "home") stage.shot("home");
      if (screen === "club" || screen === "career") stage.shot("locker");
      if (screen === "day") stage.shot("celebrate", { sad: game?.gs?.end === "lose" ? 1 : 0 });
    }
  }
  // a broadcast wipe; the callback runs while the screen is covered
  const featured = () => game && isInn();
  // Graphics live only for their shot. Input always cuts straight back to gameplay.
  function lowerThird(tag, title, stats, gold = false, tier = 0) {
    const box = $("broadcast");
    $("cutTag").textContent = tag;
    $("cutTitle").textContent = title;
    $("cutStats").textContent = stats;
    box.classList.toggle("gold",gold);
    box.dataset.tier = tier;
    box.hidden = false;
  }
  function moundShot() {
    if (store.pregame === "fast" || !featured() || reduceMQ.matches || !stage || phase !== "idle") return;
    const arm = isInn() ? I.armFor(game.sc,game.gs.inn) : game.sc;
    stage.shot("mound");
    lowerThird(isInn() ? "Bottom " + ordinal(game.gs.inn) : modeName(),
      arm.kind, [arm.ph + "HP", arm.velo + " MPH", ...Object.keys(arm.mix).filter(k => arm.mix[k] > 0)].join(" · "));
  }
  /* ---------- intros ----------
     A game opens on its park, its pitcher and its first batter; every new batter gets a short look of their own. They are
     pictures only: which one plays comes from the game's name and the batter's turn, never from the rules' own dice, and
     a tap, Space or the big button ends one at once. */
  const introSeed = (text) => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const opened = {}; // the full opening once per kind of game each visit; after that the short one
  const ACT_FOR = { showman: ["call", "sleeve", "helmet"], clown: ["helmet", "call", "sleeve"], quiet: ["breath", "barrel", "tap"], grinder: ["tap", "glare", "barrel"] };
  function actFor(ab) {
    const seed = introSeed(game.key || game.mode), turn = (game.log ? paOf(game.log).length : 0) + ab.bi;
    const last = (game.log || []).at(-1), late = parseInt(ab.inning.slice(1), 10) >= 8 && Math.abs(ab.us - ab.them) <= 2, on = (ab.runners || []).some(Boolean);
    if (last && last.res.kind === "HR") return ["call", "sleeve"][turn % 2]; // the bat before left the yard
    if (ab.outs === 2 && (on || late)) return ["breath", "glare"][turn % 2];
    if ((turn+seed)%5===3) return "setGrip";
    const set = ACT_FOR[look && look.mood] || ["tap", "helmet", "barrel", "sleeve", "glare", "breath"];
    return set[(seed + turn) % set.length];
  }
  // Consume the entrance even when muted. Career rebuilds game for every plate appearance.
  function walkupSong() {
    if (game.entered || game.day?.entered || game.log.some(row => row.ab && !row.ab.top)) return;
    game.entered = true;
    if (game.day) game.day.entered = true;
    const M = self.DingersMusic;
    if (M?.NAMES.length && SND.on) {
      const tracks = M.NAMES, last = tracks.indexOf(store.lastWalkup);
      const pick = tracks.indexOf(game.song);
      const start = pick >= 0 && game.song !== store.walkupChoice && pick !== last
        ? pick : last >= 0 ? (last + 1) % tracks.length : introSeed(game.key || game.mode) % tracks.length;
      if (game.song) store.walkupChoice = game.song;
      store.lastWalkup = tracks[start];
      SND.play("walkup", store.lastWalkup);
    }
    if (game.mode === "innings") hold();
    save();
  }
  function walkIn(ab) {
    const act = actFor(ab), face = act === "glare" || act === "breath" || act === "barrel" || act === "helmet" || (introSeed(game.key) + ab.bi) % 2 === 0;
    stage.shot("walkup", { v: face ? 2 : ab.bi % 2, hold: 2.1, act });
  }
  function opener(ab, next, derby) {
    const mode = game.mode, full = store.pregame === "broadcast" || !opened[mode], seed = introSeed(game.key || mode); opened[mode] = true;
    const arm = { cam: "arm", who: "arm", act: ["sign", "rub", "cap", ab.runners?.some(Boolean) ? "checkRunner" : "reset"][seed % 4], d: 2.2 }, bat = { cam: "bat", who: "bat", act: full ? "stroll" : actFor(ab), d: 2.1 };
    const bowl = !(stage.parkTier > 0); // small-town parks have no big bowl of seats to film from
    const PLACES = bowl ? [["aisle", 0], ["park", 0], ["crane", 0], ["park", 1], ["aisle", 1], ["dugout", 0], ["park", 2], ["crane", 1]] : [["park", 0], ["park", 2]], pick = PLACES[(seed >>> 5) % PLACES.length];
    const beats = full ? [bowl ? { cam: "aisle", v: seed >>> 3 & 1, d: 3.3 } : { cam: "park", v: (seed >>> 3) % 3, d: 2.9 }, derby ? bat : arm] : [{ cam: pick[0], v: pick[1], d: pick[0] === "aisle" ? 2.7 : 2.1 }, derby ? bat : seed & 16 ? arm : bat]; // the first game of a visit walks you in to your seat
    // Cut from the stands to the pitcher, then the hitter. Keep the original intro length.
    if (full && !derby && !reduceMQ.matches) {
      const establishing = beats[0];
      establishing.d -= 1.25;
      beats.push({ cam: "bat", who: "bat", act: "glare", d: 1.25 });
    } else if (!full && (seed & 2)) {
      beats[0] = { cam: "chalk", v: seed & 1, d: beats[0].d };
    }
    if (store.pregame === "broadcast") {
      const angles=derby?["diamond","lineRide","chalk"]:["hill","diamond","lineRide","chalk"];
      let cam=angles[(seed>>>7)%angles.length];
      if(cam===beats[0].cam)cam="lineRide";
      beats.unshift({cam,v:seed&1,d:1.65});
      if (!derby) beats[beats.length-1]={...bat,act:actFor(ab)};
    }
    stage.shot("opener", { beats });
    SND.play("transition");
    cur.intro = { ab, next, i: -1, until: performance.now() + beats.reduce((t, b) => t + b.d * 1000, 0) + 2500 };
  }
  function introCaption() {
    const s = stage.shotState, i = stage.beat().i, b = s.beats[i];
    if (!b || cur.intro.i === i) return;
    cur.intro.i = i; $("broadcast").hidden = true; void $("broadcast").offsetWidth; // each line slides in fresh
    const pk = S.parks.byId[stage.park || (game.sc && game.sc.park)] || {}, sc = game.sc, named = sc && sc.parkName;
    if (b.cam !== "arm" && b.cam !== "bat") lowerThird(modeName(), named || pk.name || "Dingers", named ? `${myTeam().id} vs ${oppTeam.id}` : pk.city || "");
    else if (b.cam === "arm") {
      const a = isInn() ? I.armFor(sc, game.gs.inn) : sc, mix = a && a.mix ? Object.keys(a.mix).filter((k) => a.mix[k] > 0).join(" · ") : "";
      lowerThird("On the mound", cur.derby ? "Batting practice arm" : (a && a.kind) || "Pitcher", cur.derby ? "Ten outs. Swing for the fence" : [`${cur.ab.ph}HP`, a && a.velo ? `Up to ${a.velo + 1} MPH` : "", mix].filter(Boolean).join(" · "));
    } else lowerThird("At the plate", jerseyName() || teamName(myTeam()), `#${jerseyNum()} · Bats ${cur.ab.bh === "L" ? "left" : "right"}`);
  }
  function endIntro() { // over, or skipped: straight to the plate, then whatever was waiting
    const s = cur && cur.intro; if (!s) return;
    cur.intro = null; $("broadcast").hidden = true; $("wipe").classList.remove("is-on");
    if (stage && stage.shotState && stage.shotState.name === "opener") stage.cutHome();
    renderControls();
    if (cur.ab === s.ab && phase === "idle" && app.dataset.screen === "play" && s.next) s.next();
  }
  function wipe(text, sub, mid) {
    if (reduceMQ.matches) { if (mid) mid(); return; }
    const w = $("wipe");
    w.classList.toggle("change-side",text.startsWith("Top ") || text.startsWith("Bottom "));
    const final = !!mid && featured();
    const won = final && game.gs.end === "win";
    const park = game?.sc?.park && S.parks.byId[game.sc.park]?.name;
    const tag = final ? modeName() : featured() ? park || "Dingers" : "";
    if (featured() && (final || w.classList.contains("change-side"))) SND.play("transition");
    w.classList.toggle("cinema", !!featured());
    w.classList.toggle("victory", !!won);
    if (final) {
      text = won ? (game.log.at(-1)?.res.walkoff ? "Walk-off win" : "Victory") : game.gs.end === "tie" ? "Tie game" : "Final";
      sub = myTeam().id + "  " + game.gs.us + "  –  " + game.gs.them + "  " + oppTeam.id;
    }
    $("wipeT").innerHTML = (tag ? `<b>${esc(tag)}</b>` : "") + esc(text) + (sub ? `<small>${esc(sub)}</small>` : "");
    w.classList.remove("is-on"); void w.offsetWidth; w.classList.add("is-on");
    SND.play("swish");
    if (mid) setTimeout(mid, 480);
    clearTimeout(wipe.timer);
    wipe.timer = setTimeout(() => w.classList.remove("is-on"), 1300);
  }

  /* ---------- home ---------- */
  function renderHome() {
    homePark = nextStop();
    renderHeld();
    setNo("");
    applyTeam();
    cast(S.nextAB(TUT_SC, S.newState(TUT_SC)), "clubhouse");
    if (stage) stage.board({ msg: "DINGERS", no: "CLUBHOUSE" });
    $("dots").innerHTML = "";
    $("ptsNum").textContent = "0";
    $("innBtn").querySelector("small").textContent = innRec().w + innRec().l ? innRec().w + (innRec().w === 1 ? " win · " : " wins · ") + innRec().l + (innRec().l === 1 ? " loss" : " losses") : "Pitch and hit";
    $("derbyBtn").querySelector("small").textContent = store.derby?.best ? "Best · " + store.derby.best + " pts" : "Ten outs to go deep";
  }
  const sumPts = (log) => log.reduce((a, e) => a + e.pts, 0);

  /* ---------- clubhouse: team, name, number, gear ---------- */
  let clubThen = null;
  function openClub(tab, then) {
    clubThen = then || null;
    renderClub(); selectTab(tab || "uni");
    $("clubDone").textContent = then ? "Play ball" : "Done";
    show("club"); cast(null, today());
    setNo("Clubhouse", "");
    const sel = $("teams").querySelector('[aria-checked="true"]');
    (tab === "gear" ? $("tabGear") : sel || $("jName")).focus({ preventScroll: true });
  }
  function teamLine(t) { return `Wearing: <b>${esc(teamName(t))}</b>${t.house ? " (house colors)" : ""}${t.pin ? ", home pinstripes" : ""}`; }
  function renderClub() {
    const mine = myTeam();
    $("teams").innerHTML = TM.TEAMS.map((t) => `<button type="button" class="dg-team" role="radio" data-id="${t.id}" aria-checked="${t.id === mine.id}" tabindex="${t.id === mine.id ? 0 : -1}" aria-label="${esc(teamName(t))}" title="${esc(teamName(t))}" style="--a:${t.a};--b:${t.b}"><b>${t.id}</b><small>${t.name === "Diamondbacks" ? "D-backs" : t.name}</small></button>`).join("");
    $("jName").value = store.jname || ""; $("jNum").value = String(jerseyNum());
    $("teamSel").innerHTML = teamLine(mine);
    stats(); achMemo = null; // stats() keeps the best streak current; the feats are checked fresh each visit
    $("lockerNote").textContent = "Gear is cosmetic. Win Three Innings games to unlock win rewards. Previous unlocks carry over. The rest open with Derby and ballpark milestones.";
    // without 3D the clubhouse view above is empty, so the gear gets a flat picture here instead
    $("lockerArt").hidden = !!stage; if (!stage) $("lockerArt").innerHTML = lockerArt();
    $("lockerList").innerHTML = Object.keys(GEAR).map((k) => `<div class="dg-lk"><h3>${GEAR_NAME[k]}</h3><div class="dg-lk-row">` +
      GEAR[k].map((g) => {
        const open = gearOpen(g), on = gearPick(k).id === g.id;
        return `<button type="button" data-k="${k}" data-id="${g.id}" aria-pressed="${on}" ${open ? "" : "disabled"}><i style="background:${g.color || myTeam().b}" aria-hidden="true"></i><span>${g.name}${open ? "" : `<small>${g.ach ? ACH[g.ach].what : g.at + (g.at === 1 ? " win" : " wins")}</small>`}</span></button>`;
      }).join("") + "</div></div>").join("");
  }
  function lockerArt() {
    const t = myTeam(), g = gear2D(), hel = gearPick("helmet").color;
    return `<svg viewBox="0 0 120 150" role="img" aria-label="Your gear: ${esc(gearPick("bat").name)} bat, ${esc(gearPick("helmet").name)} helmet, ${esc(gearPick("gloves").name)} gloves, ${esc(gearPick("cleats").name)} cleats">
      <rect x="78" y="8" width="7" height="72" rx="3.5" transform="rotate(28 81 80)" fill="${g.bat}" stroke="rgba(0,0,0,.5)"/>
      <circle cx="60" cy="44" r="11" fill="#c99a76"/>
      <path d="M46 44a14 13 0 0 1 28 0v2H46Z" fill="${t.a}" stroke="${hel}" stroke-width="2.5"/><rect x="70" y="42" width="13" height="4" rx="2" fill="${t.a}"/>
      <path d="M38 60q22-8 44 0l4 40H34Z" fill="#f4f1ea" stroke="${t.a}" stroke-width="3"/>
      <circle cx="78" cy="72" r="7" fill="${g.gloves}" stroke="rgba(0,0,0,.4)"/><circle cx="70" cy="76" r="7" fill="${g.gloves}" stroke="rgba(0,0,0,.4)"/>
      <path d="M38 100h18l-2 36H40ZM64 100h18l-2 36H66Z" fill="#d9d6cf"/>
      <rect x="34" y="134" width="24" height="9" rx="4" fill="${g.cleats}" stroke="rgba(255,255,255,.35)"/><rect x="62" y="134" width="24" height="9" rx="4" fill="${g.cleats}" stroke="rgba(255,255,255,.35)"/>
    </svg>`;
  }
  function selectTab(which) {
    const uni = which !== "gear";
    $("tabUni").setAttribute("aria-selected", String(uni)); $("tabGear").setAttribute("aria-selected", String(!uni));
    $("tabUni").tabIndex = uni ? 0 : -1; $("tabGear").tabIndex = uni ? -1 : 0;
    $("paneUni").hidden = !uni; $("paneGear").hidden = uni;
  }
  function pickTeam(id) {
    store.team = id; save(); applyTeam(); cast(null, game && game.key ? game.key : today());
    $("teams").querySelectorAll(".dg-team").forEach((b) => { const on = b.dataset.id === id; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    $("teamSel").innerHTML = teamLine(myTeam());
    SND.play("click");
    say(`${teamName(myTeam())} uniform`);
  }
  let jerseyT = null;
  function jerseyChanged(e) {
    const nm = $("jName").value.toUpperCase().replace(/[^A-Z0-9 .'\-]/g, "").slice(0, 12);
    const n = $("jNum").value.replace(/\D/g, "").slice(0, 2);
    if (e && e.target === $("jNum") && $("jNum").value !== n) $("jNum").value = n; // digits only, as you type
    store.jname = nm; store.jnum = n === "" ? 27 : Number(n);
    save(); applyTeam();
    clearTimeout(jerseyT); jerseyT = setTimeout(() => cast(null, today()), 250);
  }
  function clubDone() {
    if (!store.team) { store.team = myTeam().id; save(); }
    const then = clubThen; clubThen = null;
    if (then) return then();
    goHome();
  }

  /* ---------- practice ---------- */
  // practice: a random jam against a random closer, as many as you like. Nothing is saved and nothing counts toward
  // stats or streaks; the daily rules and scoring are otherwise the same
  const practiceRun = { played: 0, won: 0 }; // this visit's practice record: shown on the end card, never saved
  for (const [id,pitch] of Object.entries(S.PITCHES)) $("trainPitch").add(new Option(pitch.name,id));
  for (const park of S.parks.PARKS) $("trainPark").add(new Option(park.name,park.id));
  $("training").addEventListener("close", () => {
    if ($("training").returnValue === "start") startPractice();
  });
  function startPractice() {
    if (!store.team) return openClub("uni", () => startPractice());
    // practice plays in a ballpark too: a random one each game, or the one named by ?park= (for trying a park before its day)
    const P = S.parks.PARKS, pin = $("trainPark").value || new URLSearchParams(location.search).get("park"), pk = S.parks.byId[pin] ? pin : P[Math.floor(Math.random() * P.length)].id;
    const key = `practice-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}@${pk}`, sc = S.challenge(key);
    const pitch = $("trainPitch").value, hand = $("trainHand").value, sit = $("trainSit").value;
    if (pitch) sc.mix = { [pitch]: 100 };
    if (hand) sc.ph = hand;
    if (sit === "two") sc.count = [0,2];
    if (sit === "bases" || sit === "tie") {
      const loaded = sit === "bases";
      Object.assign(sc, { us: 0, them: loaded ? 3 : 0, runners: loaded ? [1,1,1] : [0,0,0], outs: loaded ? 0 : 2, count:[0,0] });
    }
    if (pitch || hand || sit) {
      // a pitch or arm drill keeps the jam's own title and goal; only the two set-up situations change the score
      if (sit) sc.title = $("trainSit").selectedOptions[0].text;
      if (sit === "bases" || sit === "tie") sc.goal = "Take the lead before the third out.";
      sc.kind = pitch ? S.PITCHES[pitch].short + " drill" : "practice pitcher";
      sc.startBehind = sc.them > sc.us;
    }
    if(sit==="zone") Object.assign(sc,{us:0,them:0,outs:0,runners:[0,0,0],count:[0,0],
      goal:"Swing at strikes. Let balls go by. Each pitch starts at 0–0. Only your decision counts."});
    game = { mode: "practice", zoneDrill:sit==="zone", key, sc, gs: S.newState(sc), log: [], day: null };
    setNo("Practice", S.parks.byId[pk].name);
    $("ptsNum").textContent = "0"; $("dots").innerHTML = ""; // don't flash the last game's points
    if (field) { field.setDay("PRACTICE"); field.jersey = String(jerseyNum()); }
    show("play"); setupPitch({ first: true });
  }
  /* ---------- a game you left ---------- */
  // Three innings and the derby are kept on this device until you finish them or start another, so a tap on the logo (or a
  // closed tab) doesn't throw one away. A pitch that was in the air is simply thrown again
  const heldOf = (mode) => { const h = store.held && store.held[mode]; return h && h.key && h.gs && !h.gs.over && whole(mode, h) ? h : null; };
  // a damaged one (no park, no inning, no score) is not offered, rather than stopping the game when it's tapped
  const whole = (mode, h) => !!S.parks.byId[String(h.key).split("@")[1]] && (mode === "derby" ? ["outs", "score", "n", "hr"] : ["inn", "us", "them", "outs", "tn", "tbi"]).every((k) => Number.isFinite(h.gs[k])) && (mode === "derby" || (["theirs", "mid", "ours", "done"].includes(h.gs.half) && Array.isArray(h.gs.line?.them) && Array.isArray(h.gs.line?.us)));
  function hold() {
    if (!isInn() && !isDerby()) return;
    const gs = game.gs, m = game.mode;
    if (gs.over) { if (!game.counted) m === "innings" ? countInnings(gs.end === "win") : countDerby(); return drop(m, game.key); } // it's over: count it even if you leave before the final card
    if (!(m === "innings" ? gs.tn : gs.n)) return; // nothing has happened yet
    store.held = Object.assign({}, store.held, { [m]: { rival: m === "derby" && matchKey === game.key ? beat : undefined, driveClip:m==="derby" && game.drives?.every(d=>!d.hr||d.n>=0) ? undefined : game.driveClip, key: game.key, entered: game.entered, gs, log: m === "innings" ? game.log : [], tape: m === "derby" ? tapeNow() : null, drives:m==="derby"?game.drives:undefined, pace:game.pace, bat: !!game.bat, rookie: usedRookie(), aim: game.aim, h0: game.h0, at: Date.now() } }); save();
  }
  // key: only that game (another tab may have left a different one here)
  function drop(m, key) {
    const h = store.held && store.held[m]; if (!h || (key && h.key !== key)) return;
    store.heldGone = Object.assign({}, store.heldGone, { [m]: { key: h.key, at: Date.now() } }); delete store.held[m]; save();
  }
  function heldLine(m) {
    const h = heldOf(m), gs = h && h.gs; if (!h) return "";
    if (m === "derby" ? !gs.outs && !gs.score : gs.inn === 1 && gs.half !== "done" && !gs.us && !gs.them && !(h.log || []).length) return ""; // nothing played yet: no row to resume
    if (m === "derby") { const left = PIT.derby.OUTS - gs.outs; return `${gs.score} point${gs.score === 1 ? "" : "s"}, ${left} out${left === 1 ? "" : "s"} left`; }
    const lead = gs.us - gs.them, up = gs.half === "theirs", inn = gs.half === "done" ? `Top ${ordinal(gs.inn + 1)}` : `${up ? "Top" : "Bottom"} ${ordinal(gs.inn)}`;
    return `${inn}, ${lead ? `${lead > 0 ? "up" : "down"} ${Math.max(gs.us, gs.them)}-${Math.min(gs.us, gs.them)}` : `tied ${gs.us}-${gs.them}`}`;
  }
  function renderHeld() {
    for (const [m, id, w] of [["innings", "heldInn", "Resume three innings"], ["derby", "heldDerby", "Resume derby"]]) {
      const t = heldLine(m); $(id).hidden = !t; $(id).innerHTML = t ? `<b>${w}</b><span>${esc(t)}</span>` : "";
    }
    $("held").hidden = $("heldInn").hidden && $("heldDerby").hidden;
  }
  function pickUp(m) {
    const h = heldOf(m); if (!h) return renderHome();
    const derby = m === "derby", sc = derby ? PIT.derby.setup(h.key) : I.setup(h.key);
    if (derby && Number.isInteger(h.rival) && h.rival > 0 && h.rival <= 999999) {
      matchKey = h.key;
      beat = h.rival;
    }
    game = { driveClip:h.driveClip, pace:Array.isArray(h.pace)?h.pace.slice(0,10):[], drives:h.drives||[], mode: m, key: h.key, entered: h.entered, sc, gs: h.gs, log: h.log || [], day: null, aim: h.aim, h0: h.h0, tape: h.tape || null, bat: !!h.bat, rookie: !!h.rookie, auto: false, idle: 0 };
    setNo(derby ? (matchKey === h.key ? "Friend challenge" : derbyDate(h.key) ? "Daily derby" : "Derby") : "Three innings", S.parks.byId[sc.park].name); $("dots").innerHTML = "";
    if (field) { field.setDay(derby ? "DERBY" : "3 INNINGS"); field.jersey = String(jerseyNum()); }
    cur = null; show("play");
    if (derby) return setupSwing();
    const gs = game.gs;
    if (gs.half === "mid") return ourTurn();
    if (gs.half === "done") { game.gs = I.nextInning(gs); return theirHalf({ half: true }); }
    if (gs.half === "theirs") return game.bat ? theirHalf() : setupThrow();
    setupPitch({ quiet: true });
  }
  /* ---------- three innings ---------- */
  // a short whole game: you pitch the top of each inning, then bat in the bottom, three times over (or only bat). Your record
  // is kept on this device, and so is the road trip: win in all eight parks, in any order
  const innRec = () => Object.assign({ w: 0, l: 0, parks: {}, trip: [], trips: 0 }, store.inn);
  // the evening this game is played on (evening.js): the same one every time the same game is opened
  function tonight(pk, venue) {
    const E = self.DingersEvening; if (!E) return "night";
    const car = venue?.car, key = car ? [car.seed, car.year, car.season?.played || 0, venue.venueStyle].join("|") : ["play", "day"].includes(app.dataset.screen) && game ? game.key + "|" + pk : "home|" + pk;
    if (tonight.key === key) return tonight.look;
    tonight.key = key;
    const span = car?.season?.feat || 0, far = span ? (car.season?.played || 0) / span : 0;
    return tonight.look = E.pick(key, pk, { october: /october|final/.test(venue?.venueStyle || ""), month: car && span ? 4 + Math.min(5, Math.floor(far * 6)) : 0 });
  }
  const nextStop = () => { const t = innRec().trip; return (S.parks.PARKS.find((p) => !t.includes(p.id)) || S.parks.PARKS[0]).id; };
  function countInnings(won) {
    sync(); // another tab may have finished a game since
    const r = innRec(), pk = game.sc.park, at = r.parks[pk] || [0, 0]; game.counted = true;
    r[won ? "w" : "l"]++; r.parks = Object.assign({}, r.parks, { [pk]: [at[0] + (won ? 1 : 0), at[1] + (won ? 0 : 1)] });
    if (won && !r.trip.includes(pk)) { r.trip = r.trip.concat(pk); game.stop = r.trip.length; if (r.trip.length >= S.parks.PARKS.length) { r.trip = []; r.trips++; } }
    r.highs={...r.highs,[pk]:Math.max(r.highs?.[pk]||0,game.gs.us)};
    store.inn = r;
    try { // the scorebook: its own records beside the win-loss one, counted at the same moment and only once
      const o = SB.enter(store.book, report(), today()); store.book = o.book; if (o.fresh && !store.book.since) store.book.since = today(); game.bookNews = o.news;
    } catch (e) { game.bookNews = []; }
    save();
    MO.emitAll([MO.make("GAME_END", Object.assign(moBase("end"), { significance: game.report?.recap.short || "", intensity: won ? 2 : 1, data: { won, us: game.gs.us, them: game.gs.them, potg: game.report?.potg || null, highlights: game.report?.plays || [] } })),
      ...(game.bookNews || []).filter((x) => x.k === "best").map((x) => MO.make("PERSONAL_RECORD", Object.assign(moBase("best-" + x.id), { significance: x.t })))]);
  }
  const oppNow = () => TM.opponent(myTeam().id, game.key);
  const report = () => (game.report && game.report.key === game.key ? game.report : (game.report = SB.report(game, myTeam(), oppNow())));
  const scouted = () => CLUBS.scout(oppNow().id, game.sc, store.book && store.book.opp && store.book.opp[oppNow().id]);
  // who, where and which game: the part every announcement shares
  const moBase = (seq) => ({ mode: isDerby() ? "derby" : isCareer() ? "career" : game.mode, key: game.key, seq, team: myTeam().id, opponent: isDerby() ? null : isInn() ? oppNow().id : oppTeam && oppTeam.id, stadium: game.sc.park || null, player: { name: jerseyName() || null, number: jerseyNum() }, replay: { key: game.key, log: game.log.length - 1 } });
  // the names on this pitch in Three Innings: your hitter and their arm, or their hitter and yours
  function namesOf(ab) {
    const me = myTeam(), opp = oppNow();
    if (ab.top) return { who: CLUBS.lineup(opp.id, game.sc.arm.hitters)[ab.bi % 9].name, arm: CLUBS.ourArm(me.id, game.sc.arm).name };
    const a = I.armFor(game.sc, game.gs.inn), n = CLUBS.ours(me.id, game.sc.lineup)[ab.bi % 9];
    return { who: n.name, arm: CLUBS.roster(opp.id).arm(a.kind, a.ph).name };
  }
  // after the rules have answered: tell whoever is listening, and find the booth something to say. before: the state before the pitch
  function announce(before) {
    if (isCareer() && !inSummer()) { cur.booth = ""; if (cur.out.res.paEnd) try { cur.booth = self.DingersCareerUI.booth(game, cur.out, said); MO.emitAll(MO.ofPitch(Object.assign(moBase("p" + game.log.length), { text: cur.booth }), self.DingersCareerUI.spot(game), cur.out.res, { us: game.sc.us + (cur.out.res.runs || 0), them: game.sc.them }, true)); } catch (e) { cur.booth = ""; } return; }
    if (!isInn() && !isDerby()) return;
    try {
      const { ab, out } = cur, gs = out.gs, n = isInn() ? namesOf(ab) : null, list = [];
      if (isInn()) {
        const text = BOOTH.call(ab, out.res, { mine: !ab.top, who: n.who, arm: n.arm, us: myTeam().name, them: oppNow().name, before: [ab.us, ab.them], after: [gs.us, gs.them], key: game.key }, said);
        cur.booth = text; const lev = MO.leverage({ us: ab.us, them: ab.them, inn: gs.inn, last: I.INNINGS, runners: ab.runners, outs: ab.outs });
        list.push(...MO.ofPitch(Object.assign(moBase((ab.top ? "t" : "b") + (ab.top ? before.tn : before.n)), { player: { name: n.who, against: n.arm, side: ab.top ? "them" : "us" } }), ab, out.res, gs, !ab.top).map((e) => Object.assign(e, { text })));
        if (lev >= 0.7 && ab.b + ab.s === 0) list.unshift(MO.make("HIGH_LEVERAGE", Object.assign(moBase("lev" + ab.inning + ab.bi + "-" + ab.pa), { data: { leverage: lev }, significance: "Late and close" })));
        if (gs.half === "mid" || gs.half === "done") list.push(MO.make("INNING_END", Object.assign(moBase("end" + ab.inning), { data: { inning: ab.inning, us: gs.us, them: gs.them } })));
      } else {
        const ever = Math.max(derbyBest().far, before.far); cur.booth = BOOTH.derby(ab, out.res, before, gs, ever, game.key, said);
        list.push(...MO.ofPitch(Object.assign(moBase("s" + before.n), { text: cur.booth }), ab, Object.assign({}, out.res, { runs: 0 }), gs, true));
        const mk = (type, x) => list.push(MO.make(type, Object.assign(moBase("s" + before.n), { text: cur.booth }, x)));
        if (out.res.hit) { if (gs.run >= 3) mk("DERBY_STREAK", { significance: `${gs.run} in a row`, intensity: gs.run >= 8 ? 3 : gs.run >= 5 ? 2 : 1, data: { run: gs.run } }); if (gs.far > before.far && gs.hr > 1) mk("DERBY_LONGEST", { significance: `${gs.far} ft`, data: { dist: gs.far, before: before.far } }); if (derbyBest().far && gs.far > derbyBest().far && before.far <= derbyBest().far) mk("DERBY_RECORD", { significance: `${gs.far} ft, your longest ever`, data: { what: "far", value: gs.far } }); }
        const f = SB.flight(game, game.log[game.log.length - 1], game.log.length - 1); if (f) for (const e of list) e.stats = f;
      }
      MO.emitAll(list);
    } catch (e) { cur.booth = ""; } // words and announcements can never hold up a game
  }
  // a short explanation, once, for someone new to this mode
  function tipOnce(id, played) { const t = BOOTH.show(id, store.tips, played); if (!t) return ""; store.tips = (store.tips || []).concat(id); save(); return ` ${t.text}`; }
  function renderInnDlg() {
    const r = innRec(), next = nextStop(), n = S.parks.PARKS.length;
    $("innRec").innerHTML = `${store.batOnly ? "Their half is played for you. You bat in the bottom of each inning." : "You pitch the top of each inning and bat in the bottom."}${r.w + r.l ? ` Your record: <b>${r.w}-${r.l}</b>.` : ""}`;
    $("innPlay").textContent = `Play at ${S.parks.byId[next].name}`; $("innPlay").dataset.park = next;
    $("tripMeter").max=n; $("tripMeter").value=r.trip.length;
    $("tripMedal").hidden=!r.trips;
    $("tripMedal").textContent="★  Eight-park champion  × "+r.trips;
    $("tripN").textContent = `${r.trip.length} of ${n}`;
    $("tripMsg").textContent = `Win a game in all eight ballparks, in any order.${r.trips ? ` Trips finished: ${r.trips}.` : ""}`;
    $("innParks").innerHTML = parkTiles((p) => { const c = r.parks[p.id], got = r.trip.includes(p.id); return { got, line: c ? `${c[0]}-${c[1]}`+(r.highs?.[p.id]!=null?" · Best "+r.highs[p.id]:"") : `${Math.round(S.parks.wall(p.id, 0))} ft to center`, sr: got ? "won on this trip" : "" }; });
    renderBook();
    for (const b of [$("batBoth"), $("batOnly")]) b.setAttribute("aria-pressed", String((b.id === "batOnly") === !!store.batOnly));
  }
  // the scorebook, in the Three Innings and Derby menus: plain tables and lists, closed until you open them
  const cells = (rows) => `<dl class="dg-nums">${rows.filter(Boolean).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const feats = (all, done) => `<ul class="dg-feats">${all.map((f) => `<li class="${done[f.id] ? "is-done" : ""}"><b>${esc(f.t)}</b> <span>${esc(f.how ? f.how[0].toUpperCase() + f.how.slice(1) : S.parks.byId[f.park].name)}${done[f.id] ? `<span class="dg-sr"> (done)</span>` : ""}</span></li>`).join("")}</ul>`;
  function renderBook() {
    const b = SB.openBook(store.book), r = SB.rates(b), el = $("innBook"), D = Object.keys(b.done).length, C = Object.keys(b.chal).length;
    const clubs = Object.entries(b.opp).sort((x, y) => y[1].w + y[1].l - x[1].w - x[1].l).slice(0, 8);
    el.innerHTML = `${r.g ? `<details><summary>Your numbers <small>${r.g} game${r.g === 1 ? "" : "s"}${b.since ? ` since ${esc(b.since)}` : ""}</small></summary>${cells([["Record", `${r.w}-${r.l}`], ["Win rate", SB.f3(r.pct)], ["Runs", `${r.rf} for, ${r.ra} against`], ["Average", SB.f3(r.avg)], ["On base", SB.f3(r.obp)], ["Slugging", SB.f3(r.slg)], ["Homers", r.hr], ["Walks", r.bb], ["Struck out", r.k], ["Walk-offs", r.wo], ["Comebacks", r.cb], ["Extra innings", `${r.xiw} of ${r.xi} won`], r.ip ? ["Your strikeouts", r.pk] : null, r.ip ? ["Runs per nine", r.era.toFixed(2)] : null, r.ip ? ["Shutouts", r.so] : null, ["Best win streak", r.best.streak], ["Biggest win", r.best.win], ["Biggest comeback", r.best.comeback], ["Longest homer", r.best.far ? `${r.best.far} ft` : "–"]])}<p class="dg-sub">Pitching numbers count only the games you pitched.</p></details>` : ""}
      ${clubs.length ? `<details><summary>Clubs you've met <small>${Object.keys(b.opp).length}</small></summary><ul class="dg-feats">${clubs.map(([id, o]) => `<li><b>${esc(teamName(TM.byId[id] || { name: id, city: "" }))}</b> <span>${o.w}-${o.l}${o.last ? `, last ${o.last.won ? "won" : "lost"} ${o.last.us}-${o.last.them}` : ""}</span></li>`).join("")}</ul></details>` : ""}
      <details><summary>Ballpark challenges <small>${C} of ${SB.CHALLENGES.length}</small></summary><p class="dg-sub">${esc(BOOTH.TIPS.challenges[1])}</p>${feats(SB.CHALLENGES.map((c) => ({ id: c.id, t: c.t, park: c.park })), b.chal)}</details>
      <details><summary>Feats <small>${D} of ${SB.FEATS.length}</small></summary>${feats(SB.FEATS, b.done)}</details>`;
  }
  function derbyTrends() {
    const history=store.rounds.filter(r=>[r.score,r.hr,r.far].every(n=>Number.isSafeInteger(n)&&n>=0));
    if(!history.length) return;
    const panel=document.createElement("details");
    panel.innerHTML=`<summary>Round trends <small>Last 10</small></summary>
      <div class="dg-filters"><select aria-label="Filter by park"><option value="">All parks</option>${S.parks.PARKS.filter(p=>history.some(r=>r.park===p.id)).map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select>
      <select aria-label="Round type"><option value="">All rounds</option><option>Daily</option><option>Custom</option></select></div>
      <div aria-live="polite"></div>`;
    const [park,mode]=panel.querySelectorAll("select"), out=panel.lastElementChild;
    function draw(){
      const rounds=history.filter(r=>(!park.value||r.park===park.value)&&(!mode.value||r.mode===mode.value)).slice(0,10).reverse();
      if(!rounds.length){out.textContent="No recorded rounds for this combination.";return;}
      const peak=Math.max(1,...rounds.map(r=>r.score));
      const total=k=>rounds.reduce((sum,r)=>sum+r[k],0);
      const swings=rounds.every(r=>Number.isSafeInteger(r.swings)&&r.swings>=r.hr)?total("swings"):0;
      const streak=rounds.every(r=>Number.isSafeInteger(r.streak))?Math.max(...rounds.map(r=>r.streak)):"—";
      out.innerHTML=`<h4>Points · oldest to newest</h4>
        <div class="dg-bars" aria-hidden="true">${rounds.map(r=>`<span style="height:${74*r.score/peak}%"><b>${r.score}</b></span>`).join("")}</div>
        ${cells([["Longest",rounds.some(r=>r.far)?Math.max(...rounds.map(r=>r.far))+" ft":"—"],["HR / swing",swings?Math.round(100*total("hr")/swings)+"%":"—"],["Best streak",streak]])}
        <p>Scores in order · ${rounds.map(r=>r.score).join(", ")}</p>
        ${!swings||streak==="—"?"<p>Some older rounds lack swing or streak data.</p>":""}
        <details><summary>Round details</summary>${rounds.map(r=>`<p>${esc(r.date)} · ${esc(S.parks.byId[r.park]?.name||"Derby")} · ${esc(r.mode||"Unclassified")}<br>${r.score} pts · ${r.hr} HR · ${r.far} ft</p>`).join("")}</details>`;
    }
    panel.addEventListener("change",draw);
    $("dkBook").prepend(panel);
    draw();
  }
  function renderDerbyBook() {
    const b = SB.openDerby(store.dbook), D = Object.keys(b.done).length, row = (m, t) => (b[m].rounds ? `<h4>${t}</h4>${cells([["Rounds", b[m].rounds], ["Best", b[m].best], ["Homers", b[m].hr], ["Longest", b[m].far ? `${b[m].far} ft` : "–"], ["Average", b[m].hr ? `${Math.round(b[m].feet / b[m].hr)} ft` : "–"], ["In a row", b[m].run], ["Gold balls", b[m].golds]])}` : "");
    $("dkBook").innerHTML = `${SB.MODES.some((m) => b[m].rounds) ? `<details><summary>Your Derby numbers</summary>${row("daily", "Daily derby")}${row("casual", "Rounds of your own")}${b.prs.length ? `<h4>Records as you set them</h4><ul class="dg-feats">${b.prs.slice(-8).reverse().map((p) => `<li><b>${p.k === "far" ? `${p.v} ft` : p.k === "run" ? `${p.v} in a row` : `${p.v} point${p.v === 1 ? "" : "s"}`}</b> <span>${esc(S.parks.byId[p.park]?.name || "")}, ${esc(p.d)}</span></li>`).join("")}</ul>` : ""}</details>` : ""}
      <details><summary>Feats <small>${D} of ${SB.DERBY_FEATS.length}</small></summary>${feats(SB.DERBY_FEATS, b.done)}</details>`;
    derbyTrends();
  }
  // the eight parks as buttons, each with its own outline
  const parkTiles = (f) => S.parks.PARKS.map((p) => { const o = f(p); return `<li><button type="button" data-park="${p.id}" class="${o.got ? "is-got" : ""}">${parkShape(p.id)}<b>${esc(p.name)}</b><span>${esc(o.line)}</span>${o.sr ? `<span class="dg-sr">, ${esc(o.sr)}</span>` : ""}</button></li>`; }).join("");
  // the top of an inning: you pitch it, or with "bat only" it's played for you and you come straight up
  function theirHalf(o) {
    if (!game.bat) return setupThrow(o);
    const gs = game.gs; game.h0 = gs.tally.h; game.gs = I.autoHalf(game.sc, gs);
    if (game.gs.over) { cur = null; return showDay(); }
    ourTurn();
  }
  function startInnings(park,rematch) {
    sync(); if (heldLine("innings") && !confirm("Replace your unfinished Three Innings game? Cancel to keep it.")) return;
    if (!store.team) return openClub("uni", () => startInnings(park, rematch));
    const pin = park || new URLSearchParams(location.search).get("park"), pk = S.parks.byId[pin] ? pin : nextStop();
    const seed = `innings-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    let key=seed+"@"+pk;
    if(rematch && rematch!==myTeam().id && TM.byId[rematch] && !TM.byId[rematch].house){
      for(let i=1;TM.opponent(myTeam().id,key).id!==rematch && i<2048;i++) key=seed+"-"+i.toString(36)+"@"+pk;
    }
    const sc=I.setup(key);
    game = { mode: "innings", key, sc, gs: I.newState(sc), log: [], day: null, bat: !!store.batOnly }; drop("innings");
    setNo("Three innings", S.parks.byId[pk].name);
    $("ptsNum").textContent = "0"; $("dots").innerHTML = "";
    if (field) { field.setDay("3 INNINGS"); field.jersey = String(jerseyNum()); }
    const S0 = scouted();
    MO.emitAll([MO.make("GAME_START", Object.assign(moBase("start"), { data: { scout: S0 } })), MO.make("PITCHER_INTRO", Object.assign(moBase("arm1"), { player: S0.starter, data: { arm: sc.starter } }))]);
    show("play"); theirHalf({ first: true });
  }
  // their half is over: you're up
  function ourTurn() {
    const gs = game.gs, half = { runs: gs.line.them[gs.inn - 1], hits: gs.tally.h - (game.h0 || 0), mercy: !!gs.mercy };
    game.gs = I.startOurs(gs);
    MO.emit(MO.make("INNING_START", Object.assign(moBase("startB" + gs.inn), { data: { inning: "B" + gs.inn, us: gs.us, them: gs.them } })));
    setupPitch({ first: gs.inn === 1, half });
  }
  function inningCard(top) {
    const gs = game.gs, a = I.armFor(game.sc, gs.inn), n = gs.inn, behind = gs.them - gs.us;
    const did = top.mercy ? `They score ${top.runs}. Their half ends once they reach seven or more.` : top.runs ? `They score ${top.runs} on ${top.hits} hit${top.hits === 1 ? "" : "s"}.` : top.hits ? `They get ${top.hits} hit${top.hits === 1 ? "" : "s"} but don't score.` : "No runs, no hits. Nice inning.";
    const T = scouted(), booth = n === 1 ? (game.bat ? BOOTH.pregame(T, myTeam(), oppNow(), game.key, said) : "") : BOOTH.between(gs, I.INNINGS, myTeam(), oppNow(), said, game.key);
    const arm = n === 1 || n === I.INNINGS ? ` ${n === 1 ? "On the mound" : T.starter.name+" exits. Their closer is in"}: ${(n === 1 ? T.starter : T.closer).name}, a ${a.ph === "R" ? "right" : "left"}-handed ${a.kind.toLowerCase()} throwing up to ${a.velo + 1} mph.` : "";
    const need = n < I.INNINGS ? (n === 1 ? " You bat until the third out." + tipOnce("clubs", innRec().w + innRec().l) : "") : behind > 0 ? ` You need ${behind} to tie and ${behind + 1} to win it.` : " Score one and it's over.";
    const outs=game.log.filter(e=>e.ab.top && e.ab.inning==="T"+n && e.res.paEnd && !e.res.hit && e.res.kind!=="BB");
    const gem=outs.find(e=>e.res.kind==="DP")||outs.at(-1);
    const defense=gem&&!top.mercy ? (gem.res.kind==="DP"?" Two for one on the infield.":gem.ab.runners?.some(Boolean)?" "+gem.res.label+" leaves "+gem.ab.runners.filter(Boolean).length+" stranded.":""):"";
    // a bat-only game opens on the matchup board, which already names their starter and shows no runs yet
    const opening = n === 1 && game.bat && self.DingersMatchday;
    coach(`Bottom ${ordinal(n)}`, opening ? did + need : (booth ? booth + " " : "") + did + defense + (n > I.INNINGS ? " You start with a runner on second." : "") + arm + need, moundShot, "Batter up");
    if (!opening || top.runs) lineScore($("coachLine"), gs);
    matchday(n === 1 && game.bat);
  }
  // the matchup board on a game's first card, and the next three hitters on every card after it
  function matchday(first) {
    const MD = self.DingersMatchday, el = $("matchday"); if (!MD || !isInn() || !cur) return;
    const me = myTeam(), opp = oppNow(), T = scouted(), nine = CLUBS.ours(me.id, game.sc.lineup), club = (t) => ({ id: t.id, name: t.name, color: t.a });
    el.innerHTML = first ? MD.versus({ me: club(me), opp: club(opp), scout: T, mine: nine, arm: CLUBS.ourArm(me.id, game.sc.arm), sc: game.sc, bat: game.bat }) : MD.dueUp(cur.ab.top ? T.lineup : nine, cur.ab.bi);
    el.hidden = !el.innerHTML;
  }
  function lineScore(el, gs) {
    const n = Math.max(I.INNINGS, gs.line.them.length), me = myTeam(), opp = oppTeam || TM.opponent(me.id, game.key), cols = Array.from({ length: n }, (_, i) => i);
    const up = gs.half === "theirs", now = (mine, i) => !gs.over && i === gs.inn - 1 && !!mine === !up; // the half being played
    const row = (id, runs, tot, mine) => `<tr><th scope="row">${id}</th>${cols.map((i) => `<td${now(mine, i) ? ' class="is-now"' : ""}>${mine && gs.skippedBottom && i === gs.inn - 1 ? "X" : runs[i] == null || (now(mine, i) && !runs[i]) ? "" : runs[i]}</td>`).join("")}<td class="is-r">${tot}</td></tr>`;
    el.innerHTML = `<caption class="dg-sr">Runs by inning</caption><thead><tr><td></td>${cols.map((i) => `<th scope="col">${i + 1}</th>`).join("")}<th scope="col">R</th></tr></thead><tbody>${row(opp.id, gs.line.them, gs.them)}${row(me.id, gs.line.us, gs.us, true)}</tbody>`;
    el.hidden = false;
  }
  const inningsLine = (gs) => { const ex = gs.inn > I.INNINGS ? ` in ${gs.inn}` : ""; return gs.end !== "win" ? `You lose${ex}` : gs.outs < 3 && !gs.skippedBottom ? `Walk-off win${ex}` : `You win${ex}`; };
  /* ---------- pitching ---------- */
  // one pitch from the mound: pick it, aim it, time the release. The batter's answer comes from pitching.js
  const LET_GO = 160; // the moment to let go, ms before the ball leaves his hand
  function setupThrow(o) {
    o = o || {}; clearTimeout(autoT);
    hold();
    const gs = game.gs, ab = PIT.nextAB(game.sc, gs), newBatter = !cur || !cur.top || cur.ab.bi !== ab.bi, half = o.first || o.half;
    if (half) game.h0 = gs.tally.h;
    if (!game.aim) game.aim = { t: game.sc.arm.pitches[0], x: 0, z: 0.5 };
    cur = { ab, top: true, sit: "", power: true, lift: false, input: null, out: null, sfx: {}, slow: 0.72 };
    app.dataset.side = "pitch"; setPhase("idle"); paused = null;
    $("result").hidden = true; $("pauseBox").hidden = true; clearCall(); $("coach").hidden = true;
    cast(ab, game.key); renderSit(ab); renderTypes(); renderControls(); renderDots();
    $("abTag").textContent = `${PIT.HITTERS[ab.who].name} up`;
    if (stage) {
      stage.shot("pitch");
      const me = myTeam(), opp = oppTeam, lp = gs.book[gs.book.length - 1];
      stage.board({ count: ab.count, runners: ab.runners, outs: ab.outs, inning: innLabel(ab), no: "THREE INNINGS", score: [ab.us, ab.them], teams: [[me.id, TM.hex(me.a)], [opp.id, TM.hex(opp.a)]], bat: 1, mph: lp ? `${lp.mph} MPH ${S.PITCHES[lp.t].short.toUpperCase()}` : null });
    }
    if (half) {
      wipe(`Top ${ordinal(gs.inn)}`, "You're pitching");
      const p = $("panel"); p.classList.remove("is-enter"); void p.offsetWidth; p.classList.add("is-enter");
      setTimeout(() => { if (cur && cur.ab === ab && phase === "idle") pitchCard(); }, reduceMQ.matches ? 0 : 900);
    }
    say(`You're pitching. ${newBatter ? `${PIT.HITTERS[ab.who].name}, bats ${ab.bh === "R" ? "right" : "left"}. ${PIT.HITTERS[ab.who].tip} ` : ""}${innLabel(ab)}, ${ab.outs} out, count ${ab.count}. Score ${ab.us} to ${ab.them}.`);
  }
  function pitchCard() {
    const gs = game.gs, n = gs.inn, lead = gs.us - gs.them;
    const how = "Pick a pitch and tap a spot, then tap Pitch. Tap again as the ring closes on your target (or press Space): early sails high, late drops low. Watch the note on each hitter.";
    const stake = n < I.INNINGS ? "Get three outs." : lead > 0 ? "Three outs with the lead and you win it." : lead === 0 ? "Hold them here and one run wins it." : `You trail by ${-lead}. Keep it close.`;
    coach(`Top ${ordinal(n)}`, n === 1 ? how : stake + (n > I.INNINGS ? " They start with a runner on second." : ""), () => {}, "Play ball");
    if (n > 1) lineScore($("coachLine"), gs);
    matchday(n === 1);
  }
  function renderTypes() {
    const a = game.aim;
    $("pTypes").innerHTML = game.sc.arm.pitches.map((t, i) => `<button type="button" class="dg-pt" data-t="${t}" aria-pressed="${t === a.t}" aria-keyshortcuts="${i + 1}" style="--pc:${S.PITCHES[t].trail}"><span class="tr" aria-hidden="true"></span><span class="nm">${S.PITCHES[t].short}</span><span class="v">${PIT.mphOf(game.sc.arm, t, game.gs)}</span></button>`).join("");
    renderPad();
  }
  // the pad is the strike zone as he sees it from the mound: first base on the left. Dots are this batter's pitches so far
  function renderPad() {
    const a = game.aim, ab = cur.ab, sd = ab.bh === "R" ? 1 : -1, px = (x) => -x * 83, py = (z) => -z * 180, f = (v) => v.toFixed(1);
    const seen = (game.gs.seen || []).map((q) => `<circle cx="${f(px(q.x * sd))}" cy="${f(py(q.z))}" r="13" fill="${S.PITCHES[q.t].trail}" fill-opacity=".75" stroke="#0b1020" stroke-width="4"/>`).join("");
    $("pad").innerHTML = `<rect x="-83" y="-180" width="166" height="180" class="z"/><path d="M-27.7-180V0M27.7-180V0M-83-120H83M-83-60H83" class="g"/><text class="b" text-anchor="middle" transform="translate(${sd * 141} -90) rotate(${sd * 90})">BATTER</text>${seen}
      <g transform="translate(${f(px(a.x))} ${f(py(a.z))})" style="--pc:${S.PITCHES[a.t].trail}"><circle r="27" class="a0"/><circle r="27" class="a"/><path d="M-40 0H-14M14 0H40M0-40V-14M0 14V40" class="a"/></g>`;
    const H = PIT.HITTERS[ab.who], seenIt = PIT.known(game.gs, a.t, a.x, a.z) >= 1.7, lost = PIT.lostMph(game.gs); // the same pitch to the same place, again
    $("sitQ").hidden = false; $("sitQ").innerHTML = seenIt ? `<b>They've seen that one.</b> Change the pitch or the spot.` : `<b>${H.name}.</b> ${H.tip}${lost ? ` <b>Tired arm:</b> ${lost} mph down.` : ""}`;
    const side = Math.abs(a.x) < 0.34 ? "middle" : (a.x * sd > 0 ? "away" : "inside"), hgt = a.z > 1 ? "above the zone" : a.z < 0 ? "below the zone" : a.z > 0.67 ? "high" : a.z < 0.34 ? "low" : "belt-high";
    $("armGauge").value=100-Math.round(100*PIT.tiredOf(game.gs));
    $("armLabel").textContent="Arm "+$("armGauge").value+"% · "+game.gs.tn+(game.gs.tn===1?" pitch":" pitches");
    $("pad").setAttribute("aria-label", `Aim: ${hgt}, ${side}${Math.abs(a.x) > 1 ? ", off the plate" : ""}. Tap a spot, or use the arrow keys`);
  }
  function pickType(t) { if (phase !== "idle" || !cur || !cur.top || !t) return; game.aim.t = t; renderTypes(); SND.play("click"); say(S.PITCHES[t].name); }
  function setAim(x, z) { if (phase !== "idle" || !cur || !cur.top) return; game.aim.x = Math.max(-1.6, Math.min(1.6, x)); game.aim.z = Math.max(-0.4, Math.min(1.4, z)); renderPad(); }
  function padAt(e) { const r = $("pad").getBoundingClientRect(), k = Math.max(316 / r.width, 344 / r.height), x = (e.clientX - r.left - r.width / 2) * k, y = -90 + (e.clientY - r.top - r.height / 2) * k; setAim(-x / 83, -y / 180); }
  // the second tap: how close it was to the ring closing decides how true the pitch is
  function letGo(ts) {
    if (phase !== "windup" || cur.rel || paused) return;
    const ideal = cur.releaseAt - LET_GO;
    if (ts != null && ts < ideal - 480) return; // the tap that started the windup, or one far too soon to mean it
    let dt = ts == null ? PIT.WILD_MS : ts - ideal - (store.lag || 0); if (store.rookie) dt *= ROOKIE;
    cur.rel = PIT.release(game.sc, game.gs, cur.ab, game.aim, Math.round(Math.max(-PIT.WILD_MS, Math.min(PIT.WILD_MS, dt))));
    cur.ab.pitch = cur.rel.pitch; cur.letAt = performance.now(); SND.play("click"); renderControls();
  }
  // out of his hand: the batter makes up his mind, and the rules make the call
  function thrown() {
    if (!cur.rel) letGo(null);
    cur.flight = S.flightTime(cur.ab.pitch) * 1000 * cur.slow; cur.idealAt = cur.releaseAt + cur.flight; cur.endAt = cur.releaseAt + cur.flight * 1.12;
    const inp = cur.input = PIT.bat(game.sc, game.gs, cur.ab);
    cur.out = I.pitched(game.sc, game.gs, cur.ab, inp); game.gs = cur.out.gs;
    if (inp.action === "swing") { // a miss shows how far off he was; contact always meets the ball
      cur.meetAt = hitBall() ? cur.idealAt : cur.idealAt + Math.max(-260, Math.min(160, inp.dt));
      cur.lead = SWING_MS * MEET; cur.swingAt = cur.meetAt - cur.lead; lineUpCrack();
    }
    setPhase("flight"); renderControls(); SND.play("release");
  }

  /* ---------- the Home Run Derby ---------- */
  const derbyBest = () => store.derby || { best: 0, far: 0 };
  // the same hours the leaderboard keeps (isOpen in worker/dingers.js)
  const derbyOpen = (d) => !!d && (d === today() || (d >= new Date(Date.now() - 13 * 36e5).toISOString().slice(0, 10) && d <= new Date(Date.now() + 14 * 36e5).toISOString().slice(0, 10)));
  const derbyDate = (key) => { const m = /^derby-(\d{4}-\d{2}-\d{2})@/.exec(key || ""); return m ? m[1] : null; }; // only the daily derby has a date in its key
  const parkOf = (key) => S.parks.byId[key.split("@")[1]];
  const usedRookie = () => !!game.rookie || game.log.some((e) => e.inp && e.inp.rookie);
  const tapeNow = () => (game.tape || []).concat(PIT.derby.tape(game.log.map((e) => e.inp)));
  const pts = (n) => `${n} point${n === 1 ? "" : "s"}`;
  // park: one of the eight, for a round of your own. Without it, today's derby: the same park and pitches for everyone
  function startDerby(park, challenge) {
    sync(); if (heldLine("derby") && !confirm("Replace your unfinished Derby round? Cancel to keep it.")) return;
    if (!store.team) return openClub("uni", () => startDerby(park, challenge));
    const key = challenge || (park ? `derby-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}@${park}` : PIT.derby.daily(today())), pk = parkOf(key).id;
    game = { mode: "derby", key, sc: PIT.derby.setup(key), gs: PIT.derby.newState(), log: [], day: null, auto: false, idle: 0 }; drop("derby");
    setNo(challenge ? "Friend challenge" : park ? "Derby" : "Daily derby", S.parks.byId[pk].name); $("ptsNum").textContent = "0"; $("dots").innerHTML = "";
    if (field) { field.setDay("DERBY"); field.jersey = String(jerseyNum()); }
    cur = null; show("play"); setupSwing({ first: true });
  }
  function setupSwing(o) {
    o = o || {}; clearTimeout(autoT);
    hold();
    const gs = game.gs, ab = PIT.derby.nextAB(game.sc, gs), b = derbyBest();
    cur = { ab, previousFar: gs.far, derby: true, sit: "", power: true, lift: true, input: null, out: null, sfx: {}, slow: 0.72 };
    app.dataset.side = "derby"; setPhase("idle", !o.first); paused = null;
    $("result").hidden = true; $("pauseBox").hidden = true; $("coach").hidden = true; if (o.first) clearCall();
    cast(ab, game.key); renderDerby(); renderControls();
    if (stage) { if (!o.first || store.pregame === "fast" || reduceMQ.matches) stage.shot("plate"); if (o.first) stage.board({ msg: "HOME RUN DERBY", no: "DERBY" });
      else stage.board(presentation.derbyBoard({ left: PIT.derby.OUTS - gs.outs, score: gs.score, run: gs.run, gold: !!ab.gold, need: parkMark() > 0 ? parkMark() + 1 - gs.score : null })); }
    if (o.first) {
      walkupSong();
      wipe(derbyDate(game.key) ? "Today's derby" : "Derby", S.parks.byId[game.sc.park].name);
      const p = $("panel"); p.classList.remove("is-enter"); void p.offsetWidth; p.classList.add("is-enter");
      const brief = () => { if (cur && cur.ab === ab && phase === "idle") coach("Home Run Derby", `Ten outs at ${S.parks.byId[game.sc.park].name}. Anything that isn't a home run is an out; letting one go by is free. Every fifth swing is at a gold ball, worth two points. Swing on time, a touch under the ball.${b.best ? ` Your best is ${b.best} point${b.best === 1 ? "" : "s"}.` : ""}`, () => {}, "Step in"); };
      if (stage && !reduceMQ.matches && store.pregame !== "fast") { opener(ab, brief, true); renderControls(); } else setTimeout(brief, reduceMQ.matches || store.pregame === "fast" ? 0 : 900);
    } else if (game.auto) autoT = setTimeout(() => { if (phase === "idle" && cur && cur.ab === ab && !document.hidden && !document.querySelector("dialog[open]")) throwPitch(); }, 450);
  }
  const parkMark = () => store.derbyParks?.[game.sc.park]?.best || 0; // the score to beat in this park (the book is only rewritten when the round ends)
  function renderDerby() {
    const gs = game.gs, left = PIT.derby.OUTS - gs.outs, ab = cur.ab;
    $("dbHr").textContent = gs.hr; $("dbPts").textContent = gs.score; $("dbFar").textContent = gs.far || "–"; $("ptsLbl").textContent = "PTS"; $("ptsNum").textContent = gs.score;
    $("dbOuts").innerHTML = Array.from({ length: PIT.derby.OUTS }, (_, i) => `<i class="${i < left ? "on" : ""}"></i>`).join("");
    $("dbOutsT").textContent = `${left} out${left === 1 ? "" : "s"} left`;
    const until=PIT.derby.GOLD-1-(gs.hr+gs.outs)%PIT.derby.GOLD;
    const ball=ab.gold ? "Gold ball · 2 pts for HR" : until===1 ? "Gold ball next" : "Gold on swing "+(gs.hr+gs.outs+until+1);
    const best=store.derbyParks?.[game.sc.park], ghost=best?.pace;
    const target=beat!=null&&(!matchKey||matchKey===game.key)?beat:null;
    const chase=presentation.derbyChase(gs.score,target,best?.best);
    const delta=gs.score-ghost?.[gs.outs-1];
    const paceText=gs.outs && Number.isFinite(delta) && gs.score<best?.best && target==null
      ? (delta===0?"On pace":(delta>0?"+":"")+delta+" vs pace") : "";
    $("dbNote").textContent=[left===1?"Final out":gs.run>=2?gs.run+" straight":"",ball,chase,paceText].filter(Boolean).join(" · ");
    $("dbNote").classList.toggle("is-gold", !!ab.gold);
  }
  function renderSpray(g){
    const chart=$("spray"), drives=Array.isArray(g.drives)?g.drives.filter(d=>Number.isFinite(d?.angle)&&Number.isFinite(d.feet)):[];
    chart.hidden=!drives.length;
    if(chart.hidden)return;
    const longest=drives.filter(d=>d.hr).sort((a,b)=>b.feet-a.feet).slice(0,3);
    const point=(angle,feet)=>{
      const a=angle*Math.PI/180, r=Math.min(500,feet)*.235;
      return [130+Math.sin(a)*r,126-Math.cos(a)*r];
    };
    const wall=Array.from({length:31},(_,i)=>point(i*3-45,S.parks.simWall(g.sc.park,i*3-45)).join(",")).join(" ");
    const svg=chart.querySelector("svg");
    svg.innerHTML='<polygon points="130,126 '+wall+'" fill="#173d39" stroke="#79af94"/><path d="M130 126l-15-15 15-15 15 15Z" fill="#b37a45"/>';
    const previous = g.priorMarker;
    if (previous) {
      const [x,y] = point(previous.angle,previous.feet);
      svg.innerHTML += `<circle cx="${x}" cy="${y}" r="6" stroke="white" stroke-dasharray="2 2" fill="none"/>`;
    }
    let paths="";
    for(const d of drives){
      const [x,y]=point(d.angle,d.feet);
      const color=d.hr?(d.gold?"#ffc445":"#6fffc9"):"#acb9d1";
      paths+='<path d="M130 126 L'+x+' '+y+'" stroke="'+color+'" opacity=".27"/><circle cx="'+x+'" cy="'+y+'" r="'+(d.hr?3.2:2)+'" fill="'+color+'"/>';
    }
    svg.innerHTML+=paths;
    chart.querySelector("figcaption").textContent=(longest.length?"Longest homers · "+longest.map(d=>d.feet+" ft").join(" / "):"No home runs this round")+
      (previous?" · Dashed ring = prior park best ("+previous.feet+" ft)":"");
    if(longest.length){
      const ring=document.createElementNS("http://www.w3.org/2000/svg","circle");
      ring.setAttribute("r","5.5"); ring.setAttribute("fill","none");
      ring.setAttribute("stroke","white"); ring.setAttribute("stroke-width","1.5");
      svg.append(ring);
      chart.querySelector("figcaption").textContent+=" · Solid ring = replay";
      return drive=>{
        const [x,y]=point(drive.angle,drive.feet);
        ring.setAttribute("cx",x); ring.setAttribute("cy",y);
      };
    }
  }
  // a finished derby goes into the records once, whether you reach the last card or leave just before it
  function countDerby() {
    const gs = game.gs, was = derbyBest(), pk = game.sc.park, date = derbyDate(game.key);
    game.counted = true; game.was = was; game.rec = gs.score > was.best; game.recFar = gs.far > was.far;
    recordRound(date || today(),pk,gs,date ? "Daily" : "Custom");
    const at = (store.derbyParks || {})[pk] || { best: 0, far: 0 }; game.recPark = gs.score > at.best;
    game.priorMarker = at.marker;
    // Points through each out in the best round at this park.
    const pace = Array.from(game.pace||[]);
    store.derbyParks = Object.assign({}, store.derbyParks, { [pk]: { best: Math.max(at.best, gs.score), pace: game.recPark ? (pace.length===PIT.derby.OUTS && pace.every(Number.isFinite) ? pace : null) : at.pace, far: Math.max(at.far, gs.far), marker: gs.far > at.far ? game.drives?.find(d => d.hr && d.feet === gs.far) : at.marker } });
    if (derbyOpen(date)) {
      const d = store.derbyDay && store.derbyDay.key === date ? store.derbyDay : { key: date, best: 0 }; game.recDay = gs.score > d.best; game.fullTape = tapeNow();
      if (date === today() || !store.derbyDay || store.derbyDay.key <= date) store.derbyDay = Object.assign({}, d, { best: Math.max(d.best, gs.score) }); // never over a newer day's
    }
    store.derby = { best: Math.max(was.best, gs.score), far: Math.max(was.far, gs.far) };
    try { // the Derby's own book. A round that was put down has its swings worked out again from its tape
      const whole = game.log.filter((e) => e.inp.action === "swing").length >= gs.hr + gs.outs ? game : Object.assign({}, game, { log: SB.derbyLog(game.key, tapeNow()).log });
      game.report = SB.roundReport(whole, date ? "daily" : "casual"); const o = SB.enterRound(store.dbook, game.report, date || today(), was); store.dbook = o.book; game.bookNews = o.news;
    } catch (e) { game.report = null; game.bookNews = []; }
    save();
    MO.emitAll([MO.make("GAME_END", Object.assign(moBase("end"), { significance: game.report?.recap.short || "", data: game.report ? Object.assign({}, game.report, { balls: game.report.balls.slice(0, 80) }) : null })), ...(game.rec && was.best ? [MO.make("DERBY_RECORD", Object.assign(moBase("best"), { significance: `${gs.score}, a new best round`, data: { what: "score", value: gs.score, was: was.best } }))] : [])]);
  }
  // the final card's extra lines: what this game did for the first time, and the story of it. Plain text in the card's own styles
  function boxDetails(r){
    const hitters=(title,players)=>players.length?`<h4>${esc(title)}</h4><ul class="dg-feats">${players.map(({who,line:l})=>
      `<li><b>${esc(who.name)}</b> <span>${l.h} for ${l.ab} · ${l.hr} HR · ${l.rbi} RBI · ${l.bb} BB · ${l.k} K</span></li>`).join("")}</ul>`:"";
    const trips=[];
    for(const {ab,res} of game.log){
      if(!ab.top || !ab.pitch) continue;
      if(!trips.length || trips.at(-1).done) trips.push({inn:ab.inning,seq:[]});
      const trip=trips.at(-1), p=ab.pitch, across=p.x*(ab.bh==="L"?-1:1); // pitch.x is measured from the batter: negative is inside
      trip.seq.push(p.t+" "+Math.round(p.mph)+" · "+(p.z>.67?"high":p.z<.33?"low":"middle")+" "+(across<-.35?"left":across>.35?"right":"center"));
      trip.done=res.paEnd; trip.label=res.label;
    }
    return `<details id="inningsBox"><summary>Full box score</summary>
      ${hitters("Your hitters",r.bats)}
      ${r.facts.mode==="bat"?"<p>Opponent batting was simulated. Only team totals are available.</p>":hitters("Opponent hitters",r.foes)}
      <h4>Opponent pitching</h4>${r.arms.map(a=>`<p><b>${esc(a.name)}</b> · ${a.role}<br>${a.pitches} ${a.pitches === 1 ? "pitch" : "pitches"} · ${a.h} H · ${a.r} R · ${a.bb} BB · ${a.k} K</p>`).join("")}
      ${trips.length?`<details><summary>Your pitch sequences</summary><small>Speed in mph · catcher’s view</small>${trips.map(t=>`<p><b>${esc(t.inn)} · ${esc(t.label)}</b><br>${esc(t.seq.join(" → "))}</p>`).join("")}</details>`:""}
      <h4>Scoring plays</h4>
      ${r.scoring.length ? `<ol class="dg-runlog">${r.scoring.map(p=>`<li>
        <div><small>${p.top?"Top":"Bottom"} ${p.inn} · ${p.runs} run${p.runs===1?"":"s"}${p.turn?" · "+esc(p.turn):""}</small>
          <span>${esc(p.text)}</span></div>
        ${p.home!=null ? `<strong aria-label="You ${p.home}, opponent ${p.away}">You ${p.home}–${p.away}</strong>` : ""}
      </li>`).join("")}</ol>` : "<p>No runs scored.</p>"}
    </details>`;
  }
  function recapMore(R, news) {
    const el = $("more"); el.hidden = !R; if (!R) return;
    const items = (news || []).filter((x) => x.k !== "record").slice(0, 5);
    el.innerHTML = `${isInn() && R.arms?boxDetails(R):""}${items.length ? `<ul class="dg-news">${items.map((x) => `<li>${esc(x.t)}</li>`).join("")}</ul>` : ""}<details><summary>${isDerby() ? "How the round went" : "The full story"}</summary>${R.recap.full.map((t) => `<p>${esc(t)}</p>`).join("")}${R.recap.tip ? `<p>${esc(R.recap.tip)}</p>` : ""}</details>`;
  }
  // Postgame playback has its own clock. No game methods, record writes or pitch events.
  let movie=null;
  const theater=$("dsTheater");
  function restartMovie(){
    if(!movie||!stage)return;
    movie.start=null; movie.done=false;
    stage.setAB(movie.clip.ab);
    stage.shot("replay");
    $("dsPause").textContent="Pause";
    movie.paused=false;
  }
  // Any homer of the round, not only the longest: the pitch is drawn again from the round's own key, and the flight from the
  // angle, carry and height already written down for the spray chart. Nothing extra is saved.
  function clipOf(h){
    const kept=game?.driveClip;
    if(kept && kept.dist===h?.feet && !(h.n>=0 && kept.ab?.pa!==h.n)) return kept;
    if(!isDerby() || !h?.hr || !(h.n>=0) || !(h.feet>0) || !Number.isFinite(h.angle)) return null;
    const ab=PIT.derby.nextAB(game.sc,{...PIT.derby.newState(),n:h.n}), pk=game.sc.park, a=h.angle*Math.PI/180;
    ab.gold=!!h.gold;
    return {dist:h.feet,ab,flight:S.flightTime(ab.pitch)*720,lead:SWING_MS*MEET,bb:{u:0,from:S.pitchPos(ab,1),
      to:{x:h.feet*Math.sin(a),y:h.feet*Math.cos(a),z:Math.max(22,S.parks.height(pk,h.angle)+9)},h:h.height??90,ground:false,hr:true,stay:true,bk:"HR",reach:true,
      rb:[0,0,0],ra:[0,0,0],runs:0,uW:Math.min(1,S.parks.simWall(pk,h.angle)/h.feet),dur:Math.max(900,Math.min(2600,h.feet*5.2))}};
  }
  function openMovie(h,reel){
    const clip=h ? clipOf(h) : game?.driveClip;
    if(!stage||!clip||app.dataset.screen!=="day")return;
    movie={clip,old:movie?.old||stage.ab,h,reel:reel||[]};
    $("dsNext").hidden=movie.reel.length<2;
    $("dsView").value=store.replayView||"side";
    if(!$("dsView").value)$("dsView").value="side";
    const at=movie.reel.indexOf(h);
    $("dsDistance").textContent=(at>=0&&movie.reel.length>1?"HR "+(at+1)+" of "+movie.reel.length+" · ":"")+movie.clip.dist+" FT"+(h?.gold?" · GOLD":"");
    cast(movie.clip.ab,game.key);
    if(!theater.open)theater.showModal();
    restartMovie();
  }
  function movieFrame(now){
    // Keep the frozen frame visible when rotating a phone without running the clock.
    if(movie.paused){
      if(movie.width===innerWidth && movie.height===innerHeight)return;
      now=movie.lastFrame;
    }
    movie.lastFrame=now;
    movie.width=innerWidth;
    movie.height=innerHeight;
    const {clip}=movie;
    movie.start??=now;
    const {air,past,land,speed}=presentation.replayClock(now-movie.start,clip.bb.dur);
    const st={mode:"play",replayView:$("dsView").value,wind:1,post:1,excite:1,
      hit:true,slow:speed,since:air,quality:store.graphics==="eco"?.85:1,
      swing:Math.max(0,Math.min(1,past<0?MEET*(1+past/clip.lead):MEET+past/SWING_MS))};
    if(past<0) st.s=Math.max(0,1+past/clip.flight);
    else st.bb={...clip.bb,u:Math.min(1,past/clip.bb.dur),foul:true,calm:true};
    stage.setView({x:0,y:0,w:innerWidth,h:innerHeight},true);
    stage.frame(now,st);
    if(air>=land){ movie.paused=true; movie.done=true; $("dsPause").textContent="Replay"; }
  }
  $("dsView").innerHTML=$("replayView").innerHTML;
  $("dsView").onchange=restartMovie;
  $("dsPause").onclick=()=>{
    if(!movie)return;
    if(movie.done||movie.start==null){movie.done=false;return restartMovie();}
    if(movie.paused)movie.start+=clock-movie.pauseAt;
    else movie.pauseAt=clock;
    movie.paused=!movie.paused;
    $("dsPause").textContent=movie.paused?"Resume":"Pause";
  };
  $("dsNext").onclick=()=>{ if(movie?.reel.length>1)openMovie(movie.reel[(movie.reel.indexOf(movie.h)+1)%movie.reel.length],movie.reel); };
  theater.onclose=()=>{
    const old=movie?.old;
    movie=null;
    if(stage&&app.dataset.screen==="day"){
      cast(old,game.key);
      stage.shot("celebrate",{sad:game.gs.end==="lose"?1:0});
    }
  };
  // Render the longest drive from its saved angle, carry and wall crossing.
  // This player owns no game state and never calls the pitch simulation.
  function driveReel(panel,drives,park,mark){
    const homers=(drives||[]).filter(x=>x?.hr&&Number.isFinite(x.angle)&&Number.isFinite(x.feet)&&x.feet>0);
    if(!homers.length)return;
    const longest=homers.reduce((a,b)=>b.feet>a.feet?b:a);
    let d, fence, ball;
    panel.hidden=false;
    panel.insertAdjacentHTML("beforeend",`<div class="dg-drive">
      ${homers.length>1?`<select aria-label="Choose a home run to replay">${homers.map((h,i)=>`<option value="${i}" ${h===longest?"selected":""}>HR ${i+1} · ${h.feet} ft${h.gold?" · Gold":""}${h===longest?" · Longest":""}</option>`).join("")}</select>`:""}
      <b aria-live="polite"></b>
      <canvas width="880" height="380" role="img"></canvas>
      <button type="button" class="dg-btn">Replay drive</button>
      <button type="button" class="dg-btn" aria-pressed="false">Overhead</button></div>`);
    const el=panel.lastElementChild, cv=el.querySelector("canvas"), ctx=cv.getContext("2d");
    const [play,angle]=el.querySelectorAll("button");
    let above=false, raf=0;
    function draw(u){
      const sky=ctx.createLinearGradient(0,0,0,380);
      sky.addColorStop(0,"#080f25"); sky.addColorStop(1,"#285070");
      ctx.fillStyle=sky; ctx.fillRect(0,0,880,380);
      const a=d.angle*Math.PI/180, scale=248/Math.max(445,d.feet), dx=760/d.feet;
      const point=t=>above?[440+Math.sin(a)*scale*d.feet*t,340-Math.cos(a)*scale*d.feet*t]:
        [50+t*760,303-1.8*self.DingersBroadcast.homerHeight(ball,t)];
      ctx.fillStyle="#124339"; ctx.strokeStyle="#ffd379"; ctx.lineWidth=4;
      if(above){
        ctx.beginPath();ctx.moveTo(440,340);
        for(let i=-45;i<=45;i++){
          const dist=S.parks.simWall(park,i)*scale;
          ctx.lineTo(440+dist*Math.sin(i*Math.PI/180),340-dist*Math.cos(i*Math.PI/180));
        }
        ctx.closePath();ctx.fill();ctx.stroke();
      }else{
        ctx.fillRect(0,304,880,76);
        const fx=50+fence*dx;
        ctx.fillStyle="#ffd379";ctx.fillRect(fx,303-S.parks.height(park,d.angle)*2,5,3+S.parks.height(park,d.angle)*2);
        ctx.font="bold 40px system-ui"; ctx.textAlign="center";
        for(let ft=100;ft<d.feet;ft+=100){
          ctx.fillRect(50+ft*dx,305,2,10);ctx.fillText(ft+"′",50+ft*dx,359);
        }
      }
      const tint=d.gold?"#ffd379":"#79e7cf";
      ctx.strokeStyle=tint;ctx.lineWidth=7;ctx.beginPath();
      for(let i=0;i<=100;i++)ctx.lineTo(...point(u*i/100));
      ctx.stroke();
      if(!above){
        const wash=ctx.createLinearGradient(0,88,0,304);
        wash.addColorStop(0,tint+"52"); wash.addColorStop(1,tint+"06");
        ctx.lineTo(point(u)[0],304);ctx.lineTo(50,304);ctx.closePath();
        ctx.fillStyle=wash;ctx.fill();
      }
      ctx.fillStyle=tint+"55";ctx.beginPath();ctx.arc(...point(u),23,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="white";ctx.beginPath();ctx.arc(...point(u),12,0,Math.PI*2);ctx.fill();
      ctx.font="bold 43px system-ui";ctx.textAlign="left";ctx.fillText(Math.round(d.feet*u)+" FT",22,52);
      ctx.textAlign="right";ctx.fillText("WALL "+Math.round(fence)+" FT",855,52);
    }
    function run(){
      cancelAnimationFrame(raf);
      if(reduceMQ.matches)return draw(1);
      const start=performance.now();
      const animate=now=>{
        if(!cv.isConnected||app.dataset.screen!=="day")return;
        const u=Math.max(0,Math.min(1,(now-start)/2700));
        draw(u);
        if(u<1)raf=requestAnimationFrame(animate);
      };
      raf=requestAnimationFrame(animate);
    }
    angle.onclick=()=>{above=!above;angle.setAttribute("aria-pressed",String(above));run();};
    play.hidden=reduceMQ.matches;play.onclick=run;
    const picker=el.querySelector("select"), reel=homers.filter(clipOf);
    const movieBtn=document.createElement("button");
    movieBtn.type="button"; movieBtn.className="dg-cta"; movieBtn.textContent="Watch in 3D";
    movieBtn.onclick=()=>openMovie(d,reel);
    el.append(movieBtn);
    function choose(h) {
      cancelAnimationFrame(raf);
      d=h;
      mark?.(d);
      fence=S.parks.simWall(park,d.angle);
      ball={from:{z:d.startZ??3},to:{x:0,y:d.feet,z:Math.max(22,S.parks.height(park,d.angle)+9)},uW:Math.min(1,fence/d.feet),h:d.height};
      const field=d.angle < -15 ? "Left field" : d.angle > 15 ? "Right field" : "Center field";
      const title=[d.feet+" ft",field,Number.isFinite(d.ev)?Math.round(d.ev)+" mph":"",Number.isFinite(d.la)?Math.round(d.la)+"°":""].filter(Boolean).join(" · ");
      el.querySelector("b").textContent=title;
      cv.setAttribute("aria-label",title+". Fence at "+Math.round(fence)+" feet.");
      // Rounds saved before each pitch was numbered can still show the longest one.
      movieBtn.hidden=!(stage && !reduceMQ.matches && reel.includes(h));
      draw(1);
    }
    if(picker) picker.onchange=()=>choose(homers[picker.selectedIndex]);
    choose(longest);
  }
  function derbyFinal() {
    const gs = game.gs, pk = game.sc.park, date = derbyDate(game.key);
    if (!game.counted) countDerby();
    const hid = (ids, v) => ids.forEach((id) => { $(id).hidden = v; });
    $("dTitle").textContent = date === today() ? "Today's Home Run Derby" : date ? "Derby · " + date : "Home Run Derby"; $("dAvg").textContent = `At ${S.parks.byId[game.sc.park].name}.`;
    const end = $("dEnding"); end.textContent = game.rec ? (game.was.best ? "New personal best" : "First score on the board") : game.recPark ? `Your best at ${S.parks.byId[pk].name}` : gs.score === game.was.best && gs.score ? "Matched your best" : game.was.best ? `Your best: ${pts(game.was.best)}` : "No homers this time"; end.className = game.rec ? "is-hr" : "";
    hid(["dRank", "dBox", "dEmoji", "dKey", "dStamp", "dRival", "dPro", "recapCoach", "breakdown", "dLadder", "dStatsBtn"], true);
    if (beat != null && (!matchKey || matchKey === game.key)) { $("dRival").hidden = false; $("dRival").textContent = gs.score > beat ? `You beat ${beat}. Send it back.` : gs.score === beat ? `Dead even at ${beat}.` : `${beat + 1 - gs.score} more to beat ${beat}.`; }
    renderPost();
    $("dLine").textContent = `${gs.hr} homer${gs.hr === 1 ? "" : "s"}${gs.hr ? ` · longest ${gs.far} ft · ${gs.bestRun} in a row` : ""}`;
    $("dLike").textContent = gs.score >= 20 ? "They're still finding baseballs in the parking lot." : gs.score >= 12 ? "That's a trophy round." : gs.score >= 6 ? "Good round. The gold balls are where it gets big." : "Warning track power tonight. Wait for the ball to reach the plate.";
    driveReel($("dsFeature"),game.drives,pk,renderSpray(game));
    recapMore(game.report, game.bookNews); resultCard(true);
    if (game.recFar && gs.far) $("dLike").textContent += ` ${gs.far} ft is your longest yet.`;
    $("shareBtn").textContent = "Play again"; $("shareBtn").dataset.text = ""; $("shareMsg").textContent = ""; $("copyBtn").hidden = false; $("copyBtn").textContent = "Share";
    document.querySelector(".dg-day-btns").classList.remove("has-copy", "is-tut", "is-two");
    show("day"); $("dots").innerHTML = "";
    $("dScore").textContent = "0"; countTo($("dScore"), gs.score, 1200); $("dScore").nextElementSibling.textContent = gs.score === 1 ? " point" : " points";
    if (stage) { stage.board({ big: String(gs.score), sub: game.rec ? "NEW BEST" : "HOME RUN DERBY" }); if (game.rec && !reduceMQ.matches) { stage.fireworks(); SND.play("boom"); } SND.play("roar", game.rec); }
    $("day").focus({ preventScroll: true }); say(`Home Run Derby over. Score ${gs.score}. ${end.textContent}.`);
  }
  /* ---------- the derby's menu, leaderboard and sharing ---------- */
  // a friend's link (?derby=<their score>) opens the menu with the score to beat. Saved with a matching unfinished round
  let derbyShown = "", matchKey = null, beat = null, boardTab = "today", boardData = null;
  const derbyUrl = (n) => `https://nathanskown.dev/wip/dingers/?derby=${n}${n ? `&round=${encodeURIComponent(game.key)}&dv=1` : ""}`; // nothing to beat: the link just opens the derby
  // A sender can be on the next calendar day. Retain the invitation while
  // keeping the round out of matchKey until local midnight.
  const inviteSlot = "dingers.pendingDerby";
  let pendingInvite = null;
  function dailyInvite(key, score) {
    const day = derbyDate(key);
    if (!day || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10) !== day ||
        day > addDays(today(), 2) || key !== PIT.derby.daily(day) ||
        !Number.isInteger(score) || score < 1 || score > 999999) return null;
    return { key, day, score };
  }
  // Keep an opened challenge across refreshes in this tab. A different tab
  // may have a different opponent. A played round still uses its held save.
  const activeInviteSlot = "dingers.activeDerby";
  function validRound(key) {
    return typeof key === "string" && /^derby-[a-z0-9-]{1,40}@[a-zA-Z0-9_-]+$/.test(key) &&
      Object.hasOwn(S.parks.byId, key.split("@")[1]);
  }
  function activateInvite(key, score) {
    matchKey = key;
    beat = score;
    try {
      if (key) sessionStorage.setItem(activeInviteSlot, JSON.stringify({key,score}));
      else sessionStorage.removeItem(activeInviteSlot);
    } catch { /* The challenge is still playable with storage disabled. */ }
  }
  function rememberInvite(invite) {
    pendingInvite = invite;
    try {
      if (invite) localStorage.setItem(inviteSlot, JSON.stringify(invite));
      else localStorage.removeItem(inviteSlot);
    } catch { /* In private mode the original link still works. */ }
  }
  function openDerby() {
    if (pendingInvite && pendingInvite.day <= today()) {
      activateInvite(pendingInvite.key, pendingInvite.score);
      rememberInvite(null);
    }
    $("dkEligibility").textContent = store.rookie ? "Assisted · Personal records only. Turn off Rookie timing in Settings to compete." : "Ranked · Post a positive score to compete today.";
    const date = derbyShown = today(), d = store.derbyDay && store.derbyDay.key === date ? store.derbyDay : null, pk = parkOf(PIT.derby.daily(date)), best = store.derbyParks || {};
    $("matchDerby").hidden = !matchKey;
    if (matchKey) $("matchDerby").textContent = "Play the same round · " + parkOf(matchKey).name;
    $("dkBeat").hidden = beat == null; if (beat != null) $("dkBeat").innerHTML = `A friend scored <b>${beat}</b>. Beat it.`;
    if (pendingInvite) {
      $("dkBeat").hidden = false;
      $("dkBeat").textContent = `Friend challenge · ${pendingInvite.score} point${pendingInvite.score === 1 ? "" : "s"}. Opens ${fromKey(pendingInvite.day).toLocaleDateString(undefined, {month:"short", day:"numeric"})} at midnight in your time zone. Come back to Derby then.`;
    }
    $("dkPark").textContent = pk.name; $("dkMine").textContent = d ? `Your best today: ${pts(d.best)}` : "You haven't played today's yet.";
    $("dkParks").innerHTML = parkTiles((p) => ({ got: !!best[p.id], line: best[p.id] ? `Played · Best ${best[p.id].best}` : `${Math.round(S.parks.wall(p.id, 0))} ft to center` }));
    renderDerbyBook();
    if (!$("derbyDlg").open) $("derbyDlg").showModal();
    $("derbyH").focus({ preventScroll: true }); $("derbyDlg").scrollTop = 0; loadBoard();
  }
  // left open past midnight, or opened again the next morning: show the new day's park and scores, not yesterday's
  function newDay() { if ($("derbyDlg").open && derbyShown !== today()) openDerby(); }
  setInterval(() => { if (!document.hidden) newDay(); }, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) newDay(); });
  async function api(path, body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
    try {
      const r = await fetch("/api/dingers/" + path, Object.assign({ signal: stop.signal, cache: "no-store" }, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}));
      return Object.assign(await r.json(), { ok: r.ok });
    } catch (e) { return { ok: false, error: "offline" }; } finally { clearTimeout(t); }
  }
  async function loadBoard() {
    boardData = null; renderBoard();
    const day = today(), r = await api("board?day=" + day);
    if (day !== today()) return loadBoard(); // the day changed while it was on its way
    boardData = r.ok && Array.isArray(r.today) ? r : { failed: true }; renderBoard();
  }
  const boardRows = (list, all) => list.map((e, i) => `<li class="${store.lbName && e.name.toLowerCase() === store.lbName.toLowerCase() ? "is-you" : ""}"><span class="n">${i + 1}</span><span class="w">${esc(e.name)}<small>${e.hr} homer${e.hr === 1 ? "" : "s"} · ${e.far} ft${all ? ` · ${esc((S.parks.byId[e.park] || {}).name || "")}` : ""}</small></span><b>${e.score}</b></li>`).join("");
  function renderBoard() {
    const all=boardTab!=="today", list=boardData?.[boardTab]||[];
    $("lbWeek").setAttribute("aria-pressed",String(boardTab==="week"));
    $("lbMonth").setAttribute("aria-pressed",String(boardTab==="month"));
    $("lbRetry").hidden=!boardData?.failed;
    $("lbToday").setAttribute("aria-pressed", String(!all)); $("lbAll").setAttribute("aria-pressed", String(boardTab==="all"));
    $("lbList").innerHTML = boardRows(list, all);
    $("lbMsg").textContent = !boardData ? "Loading the leaderboard…" : boardData.failed ? "Scores aren't loading right now. You can still play." : !list.length ? (all ? "No scores yet." : "No scores yet today. Yours could be the first.") : "";
    $("lbMsg").hidden = !$("lbMsg").textContent;
  }
  const POST_ERR = { bad_round:"The saved swings could not be verified. Play a fresh round.", board_unavailable:"Leaderboard offline. Your local record is saved.", too_big:"That round is too long to post.", bad_name: "Use 2 to 16 letters or numbers.", name_not_allowed: "Please pick another name.", name_taken: "Someone else has that name. Try another.", too_many: "That's a lot of posts for one day. Try again tomorrow.", day_over: "That derby has closed. Play today's to post." };
  // post a finished daily round. The leaderboard replays your swings and works the score out itself
  function renderPost(r) {
    const gs = game.gs, day = derbyDate(game.key), date = derbyOpen(day) ? day : null, rookie = usedRookie(), can = !!date && gs.score > 0 && !rookie && !game.posted;
    $("lbPost").hidden = !can; $("lbDone").hidden = !r && !(date && !game.posted && (rookie || !gs.score));
    if (can && !$("lbName").value) $("lbName").value = store.lbName || "";
    if (r) $("lbDone").innerHTML = `<p><b>${r.rank ? `You're ${ordinal(r.rank)} ${date === today() ? "today" : "for that day"}` : "Posted"}</b>${r.count ? ` of ${r.count}${r.rank && r.count>=10 ? " · Top "+Math.ceil(100*r.rank/r.count)+"%" : ""}` : ""}.${r.kept ? ` Your ${r.best} from earlier still stands.` : ""}</p><ol class="dg-lb">${boardRows(r.top || [])}</ol>`;
    else if (!$("lbDone").hidden) $("lbDone").innerHTML = rookie ? "<p>Rounds with Rookie timing on don't go on the leaderboard.</p>" : "<p>A round needs at least one point to go on the leaderboard.</p>";
  }
  async function postScore(e) {
    e.preventDefault();
    const name = $("lbName").value.trim(), g = game, b = $("lbGo");
    if (!/^[0-9a-f]{32}$/.test(store.lbKey || "")) store.lbKey = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    save(); // Persist the name key before a network interruption can lose it.
    b.disabled = true; $("shareMsg").textContent = "Posting…";
    const r = await api("score", { date: derbyDate(g.key), name, secret: store.lbKey, tape: g.fullTape });
    b.disabled = false; if (game !== g || app.dataset.screen !== "day") return;
    if (!r.ok) { $("shareMsg").textContent = POST_ERR[r.error] || "Couldn't post it. Check your connection and try again."; return; }
    store.lbName = r.name || name; recordRank(derbyDate(g.key),r); save(); g.posted = true; $("shareMsg").textContent = ""; renderPost(r); SND.play("click");
    say(r.rank ? `Posted. You're ${ordinal(r.rank)} ${derbyDate(g.key) === today() ? "today" : "for that day"}.` : "Posted.");
  }
  async function shareInnings() {
    const text = BOOTH.inningsCard(report(), myTeam(), oppNow()).caption;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    $("shareMsg").textContent = (await copy(text)) ? "Copied. Paste it anywhere." : text;
  }
  async function shareDerby() {
    const gs = game.gs, url = derbyUrl(gs.score), text = `${derbyDate(game.key) ? "Dingers Daily Derby" : "Dingers Home Run Derby"}: ${pts(gs.score)} at ${S.parks.byId[game.sc.park].name}\n${gs.hr ? `${gs.hr} homer${gs.hr === 1 ? "" : "s"}, longest ${gs.far} ft` : "No homers"}. ${gs.score ? "Beat it" : "Your turn"}:`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    $("shareMsg").textContent = (await copy(`${text} ${url}`)) ? "Copied with a link. Paste it anywhere." : `${text} ${url}`;
  }
  function showcaseAB() {
    return { inning: "B9", us: 3, them: 4, outs: 0, runners: [0, 1, 0], count: "1-0", b: 1, s: 0, ph: "R", bh: "R", shift: "none",
      odds: { FF: 100 }, bi: 0, pa: 0, v: 3, pitch: { t: "FF", mph: 95, x: 0.04, z: 0.62 } };
  }
  function startShowcase() {
    const sc = { key: "showcase", title: "Showcase", short: "Showcase homer", goal: "Watch one home run", inn: 9, us: 3, them: 4, outs: 0, runners: [0, 1, 0], count: [1, 0], ph: "R", velo: 95, kind: "Closer", mix: { FF: 100 }, lineup: ["R"], startBehind: true, v: 3, park: "prairie" };
    game = { mode: "showcase", key: "showcase", sc, gs: S.newState(sc), log: [] };
    setNo("Showcase", "Home run");
    $("ptsNum").textContent = "0"; $("dots").innerHTML = "";
    if (field) { field.setDay("SHOWCASE"); field.jersey = String(jerseyNum()); }
    show("play"); setupPitch({ first: true, quiet: true });
  }
  function startTutorial() {
    if (!store.team) return openClub("uni", () => startTutorial());
    game = { mode: "tutorial", key: null, sc: TUT_SC, gs: S.newState(TUT_SC), log: [], ti: 0 };
    setNo("Tutorial", "");
    if (field) { field.setDay("TUTORIAL"); field.jersey = String(jerseyNum()); }
    show("play"); setupPitch({ first: true });
  }

  /* ---------- one pitch ---------- */
  function setupPitch(o) {
    window.NSKNClips?.stop();
    o = o || {};
    clearTimeout(autoT); hold();
    const tut = game.mode === "tutorial", showc = game.mode === "showcase";
    const ab = tut ? tutAB(game.ti) : showc ? showcaseAB() : rules().nextAB(game.sc, game.gs);
    const newBatter = !cur || cur.top || cur.ab.bi !== ab.bi || o.first;
    const pk = game.picks || { ...store, sit: "" };
    cur = { ab, sit: tut || showc ? "" : pk.sit || "", power: tut || showc ? true : pk.power !== false, lift: showc || (!tut && pk.power !== false && !!pk.lift), input: null, out: null, sfx: {}, slow: tut && game.ti === 3 ? 1.25 : 1, showcase: showc };
    app.dataset.side = ""; $("ptsLbl").textContent = "PTS";
    // Career's Summer Derby: only homers count, so the game scoreboard, outs and points stay off screen
    app.dataset.summer = inSummer() ? "1" : "";
    setPhase("idle"); paused = null; $("broadcast").hidden = true;
    $("result").hidden = true; $("pauseBox").hidden = true; clearCall();
    cast(ab, game.key || "tutorial");
    renderSit(ab); renderControls(); renderDots();
    $("abTag").textContent = game.zoneDrill ? `Pitch ${game.log.length+1} of 10` : tut ? `Lesson ${game.ti + 1} of 4` : isCareer() ? game.sc.tag : `Batter ${ab.bi + 1}`;
    // a new game opens on its park, pitcher and first batter; each new batter after that gets a close look and a habit of their own
    const opens = store.pregame !== "fast" && !!stage && !!o.first && !o.quiet && !o.half && !showc && !tut && !cur.ab.top && !reduceMQ.matches;
    if (stage) {
      if (opens || store.pregame === "fast") stage.shot("plate");
      else if (showc || reduceMQ.matches || !newBatter) stage.shot("plate");
      else if (o.half && isInn() && game.gs.inn === I.INNINGS) {
        // Final regulation half. The inning card remains immediately dismissible.
        stage.shot("opener", { beats: [
          { cam: "chalk", v: ab.bh === "L" ? 1 : 0, d: 1.4 },
          { cam: "arm", who: "arm", act: "reset", d: 2.2 }
        ] });
      }
      else if (o.first) stage.shot("intro", { dur: 2.6 });
      else walkIn(ab);
      if (newBatter && !o.first && featured() && !reduceMQ.matches)
        lowerThird(innLabel(ab)+" · "+myTeam().id,"Batter "+(ab.bi+1),presentation.batterLine(game.log.slice(0,revealed()),ab,game.sc.lineup?.length));
      const me = myTeam(), opp = oppTeam || TM.opponent(me.id, game.key || "tutorial"), lp = (game.log || [])[revealed() - 1];
      if (inSummer()) stage.board({ msg: "SUMMER DERBY", no: game.sc.tag.split(" · ")[0].toUpperCase() });
      else stage.board({ count: ab.count, runners: ab.runners, outs: ab.outs, inning: innLabel(ab), no: showc ? "SHOWCASE" : tut ? "TUTORIAL" : modeName().toUpperCase().replace("NO.", "No."), score: [ab.us, ab.them],
        teams: [[me.id, TM.hex(me.a)], [opp.id, TM.hex(opp.a)]], mph: !tut && !showc && lp && lp.ab && lp.ab.pitch ? `${lp.ab.pitch.mph} MPH ${S.PITCHES[lp.ab.pitch.t].short.toUpperCase()}` : null });
    }
    if (newBatter && !o.quiet) {
      const sub = tut ? "Tutorial" : inSummer() ? game.sc.tag : `${innLabel(ab)} · ${ab.outs} out · ${S.SHIFTS[ab.shift]}`;
      wipe(tut ? `Lesson ${game.ti + 1}` : o.half ? `Bottom ${ordinal(game.gs.inn)}` : o.first ? modeName() : `Batter ${ab.bi + 1}`, o.first && (game.mode === "practice" || isCareer()) ? game.sc.title : sub);
      const p = $("panel"); p.classList.remove("is-enter"); void p.offsetWidth; p.classList.add("is-enter");
      const bug = $("sit"); bug.style.animation = "none"; void bug.offsetWidth; bug.style.animation = "";
    }
    if (newBatter && !tut && !showc && !cur.ab.top) walkupSong();
    const delay = reduceMQ.matches || o.quiet || store.pregame === "fast" ? 0 : 900;
    if (showc) $("coach").hidden = true;
    else if (o.half) setTimeout(() => { if (cur && cur.ab === ab && phase === "idle") inningCard(o.half); }, delay);
    else if (tut) setTimeout(() => { if (cur && cur.ab === ab && phase === "idle") coach(`Lesson ${game.ti + 1}`, TUT[game.ti].before, () => {}); }, delay);
    else if (o.first) { const brief = () => { if (cur && cur.ab === ab && phase === "idle") coach(isCareer() ? game.label : game.sc.title, isCareer() ? game.sc.intro : game.zoneDrill ? game.sc.goal : `${game.mode === "practice" && game.sc.park ? `At ${S.parks.byId[game.sc.park].name}. ` : ""}${game.sc.goal}. On the mound: a ${game.sc.ph === "R" ? "right" : "left"}-handed ${game.sc.kind.toLowerCase()} throwing up to ${game.sc.velo + 1} mph. You bat until you win it or make the third out.`, opens ? () => {} : moundShot, "Play ball"); }; if (opens) { $("coach").hidden = true; opener(ab, brief); renderControls(); } else setTimeout(brief, delay); }
    else if (o.note) coach("Heads up", o.note, () => {});
    else $("coach").hidden = true;
    if (inSummer()) say(`Summer Derby. ${game.sc.tag}.`);
    else say(`${tut ? "Lesson " + (game.ti + 1) : "Batter " + (ab.bi + 1)}. ${innLabel(ab)}, ${ab.outs} out, count ${ab.count}. Score ${ab.us} to ${ab.them}.`);
  }

  function renderSit(ab) {
    const me = myTeam(), opp = oppTeam || TM.opponent(me.id, game.key || "tutorial");
    $("sitInn").innerHTML = innBug(ab);
    $("sitUs").innerHTML = `${me.tag || me.id} <b>${ab.us}</b>`;
    $("sitThem").innerHTML = `${opp.tag || opp.id} <b>${ab.them}</b>`;
    $("sitUs").parentNode.classList.toggle("us-home", !!game && (game.mode === "career" ? !!(game.sc && game.sc.home) : game.mode === "innings")); // the away team is listed first, as on a broadcast
    const outs = Math.min(2, ab.outs);
    $("sitOuts").innerHTML = [0, 1].map((i) => `<i class="${i < outs ? "on" : ""}"></i>`).join("") + `<span class="dg-sr">${ab.outs} out${ab.outs === 1 ? "" : "s"}</span>`;
    const on = ["first", "second", "third"].filter((_, i) => ab.runners[i]);
    ["b1", "b2", "b3"].forEach((id, i) => $(id).classList.toggle("on", !!ab.runners[i]));
    const bt = on.length === 0 ? "Bases empty" : on.length === 3 ? "Bases loaded" : `Runner${on.length > 1 ? "s" : ""} on ${on.join(" and ")}`;
    $("basesTitle").textContent = bt; $("sitBases").setAttribute("aria-label", bt);
    if ($("sitCount").textContent !== ab.count && !reduceMQ.matches) {
      const node = $("sitCountWrap");
      node.classList.remove("dg-flip");
      requestAnimationFrame(() => node.classList.add("dg-flip"));
    }
    $("sitCount").textContent = ab.count; $("sitCount").setAttribute("aria-label", `Count ${ab.count}`);
    $("sitHands").textContent = `${ab.ph}HP · ${ab.bh}HB` +
      (ab.shift!=="none"?" · "+(ab.shift==="deep"?"No doubles":S.SHIFTS[ab.shift]):"");
    $("sitHands").setAttribute("aria-label", `${ab.ph === "R" ? "Right" : "Left"}-handed pitcher, ${ab.top ? "the batter hits" : "you bat"} ${ab.bh === "R" ? "right" : "left"}` + (ab.shift !== "none" ? `, ${S.SHIFTS[ab.shift]}` : ""));
    const odds = Object.entries(ab.odds).sort((a, b) => b[1] - a[1]);
    $("odds").innerHTML = odds.map(([t, v]) => `<li style="color:${S.PITCHES[t].trail}"><span class="row"><span class="tr" aria-hidden="true"></span><span class="nm">${S.PITCHES[t].short}</span></span><span class="row2"><span class="bar" aria-hidden="true"><i style="width:${v}%"></i></span><b>${v}%</b></span></li>`).join("");
  }
  function renderControls() {
    const live = phase === "idle", moving = phase === "windup" || phase === "flight";
    document.querySelectorAll(".dg-ap").forEach((b) => { b.setAttribute("aria-pressed", String((b.dataset.sit || "") === (cur.sit || ""))); b.disabled = !live; });
    // two strikes with Power picked: Contact is the better bet (it fouls off more of the tough ones), so it lights up
    // rules v3: the situation asks for one swing (Lift for a sac fly, Contact with two strikes) and pays a bonus for it
    const ap = game.mode !== "tutorial" && !cur.top && !cur.derby && cur.ab ? S.approach(cur.ab) : null;
    const want = ap ? ap.want : cur.ab && cur.ab.s === 2 && cur.power ? "contact" : null;
    const nudge = live && game.mode !== "tutorial" && !!want && swingName() !== want;
    if (cur.top) { $("pTypes").querySelectorAll("button").forEach((b) => { b.disabled = !live; }); $("pad").classList.toggle("is-off", !live); }
    else $("sitQ").hidden = !ap || !live; // the hint waits between pitches, never mid-pitch
    if (ap) $("sitQ").innerHTML = `${esc(ap.q)}${isInn() ? "" : " <b>Pick it: +15 bonus points if the swing gets the job done.</b>"}`;
    document.querySelectorAll(".dg-swb").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.swing === swingName())); b.disabled = !live;
      const n = nudge && b.dataset.swing === want; b.classList.toggle("is-nudge", n);
      if (n) { b.dataset.nudge = ap ? ap.tag : "2 strikes"; b.setAttribute("aria-description", ap ? ap.q : "Two strikes: Contact protects the plate"); } else b.removeAttribute("aria-description");
    });
    const pb = $("pitchBtn");
    const waiting = phase === "windup";
    pb.classList.toggle("is-take", phase === "flight");
    pb.disabled = !live && (!moving || !!cur.input || !!cur.rel);
    let label = "Pitch";
    if (cur.top && moving) label = cur.rel ? cur.rel.word : "Let it go";
    else if (waiting) label = "Get ready";
    else if (moving) label = "Swing";
    else if (phase === "after") label = cur.bb && !cur.bb.foul ? "In play" : cur.out.res.kind === "F" ? "Foul ball" : cur.out.res.banner || "Result";
    if (cur.intro) label = "Skip intro";
    $("pitchLbl").textContent = label;
    $("pitchKey").textContent = "Space";
    $("pitchKey").hidden = pb.disabled || (waiting && !cur.top);
  }
  // one dot per plate appearance: gold a home run, green a hit, blue a walk, grey an out
  // this batter's pitches so far, under the score bug: B a ball, S a strike, F a foul
  function renderStrip() {
    const el = $("pstrip"), log = game.mode === "tutorial" ? [] : game.log.slice(0, revealed()), pas = paOf(log), pa = pas[pas.length - 1];
    const now = pa && !pa[pa.length - 1].res.paEnd ? pa : [], show = now.slice(-6);
    el.hidden = !show.length; el.setAttribute("aria-label", `Pitches to this batter: ${now.map((e) => e.res.banner.toLowerCase()).join(", ")}`);
    el.innerHTML = show.map((e) => { const l = e.res.kind === "B" ? "B" : e.res.kind === "F" ? "F" : "S"; return `<li class="is-${l}" aria-hidden="true">${l}</li>`; }).join("");
  }
  function renderDots() {
    renderStrip();
    if(game.zoneDrill){
      $("dots").innerHTML="";
      $("ptsLbl").textContent="READS";
      $("ptsNum").textContent=game.log.slice(0,revealed()).filter(correctRead).length;
      return;
    }
    if (game.mode === "tutorial") { $("dots").innerHTML = TUT.map((_, i) => `<li class="${i < game.ti ? "is-done" : i === game.ti ? "is-cur" : ""}"><span class="dg-sr">Lesson ${i + 1}</span></li>`).join(""); $("ptsNum").textContent = "0"; return; }
    const shown = game.log.slice(0, revealed());
    const pas = paOf(isInn() ? shown.filter((e) => e.ab.inning === "B" + game.gs.inn) : shown), done = pas.filter((pa) => pa[pa.length - 1].res.paEnd); // a whole game has too many batters for one row
    const dots = done.map((pa, i) => { const r = pa[pa.length - 1].res; const cls = r.kind === "HR" ? "is-perfect" : r.hit ? "is-hit" : r.kind === "BB" ? "is-walk" : "is-done"; return `<li class="${cls}"><span class="dg-sr">Batter ${i + 1}: ${r.banner}</span></li>`; });
    if (!game.gs.over && app.dataset.screen === "play" && !(cur && cur.top)) dots.push(`<li class="is-cur"><span class="dg-sr">Batting now</span></li>`);
    $("dots").innerHTML = dots.join("");
    countTo($("ptsNum"), sumPts(shown));
  }
  // the log is saved the instant a pitch resolves, but the points only show once the ball has landed
  const revealed = () => (cur && !cur.top && cur.out && phase !== "result" && phase !== "idle" ? game.log.length - 1 : game.log.length);
  function countTo(el, to, ms) {
    const from = Number(el.textContent) || 0;
    if (from === to || reduceMQ.matches) { el.textContent = to; return; }
    const t0 = performance.now(), d = ms || 700;
    const step = () => { const k = Math.min(1, (performance.now() - t0) / d), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
    step();
  }

  function keepPicks() {
    const p = { sit: cur.sit, power: cur.power, lift: cur.lift };
    if (game.mode === "practice" || isInn() || isCareer()) game.picks = p;
  }
  function pickSit(s) { if (phase !== "idle") return; cur.sit = s || ""; keepPicks(); renderControls(); SND.play("click"); say(s === "fb" ? "Sitting fastball" : s === "os" ? "Sitting off-speed" : "No guess"); }
  // three swings: Power, Contact, and Lift (a Power swing with an uppercut, for getting the ball in the air)
  const swingName = () => (!cur.power ? "contact" : cur.lift ? "lift" : "power");
  function pickSwing(p) {
    if (phase !== "idle") return;
    cur.power = p !== "contact"; cur.lift = p === "lift";
    keepPicks();
    renderControls(); SND.play("click"); say(p === "lift" ? "Lift swing" : cur.power ? "Power swing" : "Contact swing");
  }

  /* ---------- the pitch ---------- */
  function throwPitch() {
    if (phase !== "idle" || paused || !$("coach").hidden) return;
    if (cur.intro) return endIntro();
    const now = game && game.mode === "showcase" && clock ? clock : performance.now();
    if (!cur.top && !cur.derby && !['showcase','tutorial'].includes(game.mode))
      window.NSKNClips?.start($(stage ? 'stage' : 'cv'), 'dingers');
    cur.t0 = now; cur.releaseAt = now + WINDUP;
    cur.flight = S.flightTime(cur.ab.pitch) * 1000 * cur.slow;
    cur.idealAt = cur.releaseAt + cur.flight;
    cur.endAt = cur.releaseAt + cur.flight * 1.12;
    cur.coachPaused = false; cur.sfx = {};
    $("broadcast").hidden = true;
    $("wipe").classList.remove("is-on");
    clearCall(); setPhase("windup");

    renderControls();
    if (stage) stage.shot(cur.top ? "pitch" : "plate");
    $("field").focus({ preventScroll: true });
    if (cur.derby) { game.auto = true; return; }
    say(cur.top ? "Windup. Press Space as the ring closes to let it go." : "Here's the pitch. Tap the ball or press Space to swing, or let it go.");
  }
  function stampOf(e) {
    const t = e && e.timeStamp, now = performance.now();
    return t > 0 && Math.abs(t - now) < 1000 ? t : now; // some old browsers give epoch time: fall back to now
  }
  function swing(ts, touch, aim) {
    if (cur && cur.top) return letGo(ts);
    // a tap during the windup used to vanish without a word, and the pitch then went down as "No swing"
    if (phase === "windup" && !cur.input && !paused) { $("pitchLbl").textContent = "Wait for it"; nudge(); say("Too soon: swing once the ball leaves the pitcher's hand"); return; }
    if (phase !== "flight" || cur.input || paused) return;
    if (ts < cur.releaseAt || ts > cur.endAt) return; // only while the ball is on its way
    // dt: how early (negative) or late the swing was, less this device's tap delay (Tap timing, in Stats)
    // Rookie timing (Stats): each swing counts a quarter closer to perfect, and the share card says so
    const raw = ts - cur.idealAt - (store.lag || 0);
    cur.input = { action: "swing", dt: Math.round(store.rookie ? raw * ROOKIE : raw), under: aim ? aim.under : null, side: aim ? aim.side : null, power: cur.power, sit: cur.sit || null, touch: !!touch };
    if (store.rookie) cur.input.rookie = true; // only written when on, so earlier saved days replay the same
    if (cur.lift && cur.power) cur.input.lift = true; // only written when on, so earlier saved days replay the same
    cur.swingAt = performance.now() - SWING_MS * MEET;
    SND.play("whoosh");
    resolve();
    // when he hits it, the bat gets to the plate with the ball, however early the tap was (a miss keeps the tap's own timing)
    cur.meetAt = hitBall() ? Math.max(cur.idealAt, performance.now()) : cur.swingAt + SWING_MS * MEET;
    cur.lead = Math.max(SWING_MS * MEET, cur.meetAt - performance.now()); cur.swingAt = cur.meetAt - cur.lead;
    if (game && game.mode === "showcase" && STEP && clock) { const shift = clock - performance.now(); cur.swingAt += shift; cur.meetAt += shift; }
    lineUpCrack();
  }
  /* the crack of the bat, set on the audio clock the moment you swing (the rules have already made the call), so it lands
     exactly when the ball reaches the plate instead of on whichever frame comes next. The tutorial can stop a pitch in
     mid-air and throw it again, so there the crack waits for the ball (see playState) */
  const hitBall = () => !!(cur && cur.out && cur.input && cur.input.action === "swing" && (cur.out.res.contact || cur.out.res.kind === "F"));
  const crackOf = (r) => ({ kind: r.kind === "F" ? (r.why === "tip" ? "tip" : "foul") : "play", ev: r.ev == null ? 70 + 25 * (r.q || 0.5) : r.ev, q: r.q, la: r.la, hr: r.kind === "HR" });
  function lineUpCrack() {
    if (!hitBall() || cur.crack || cur.sfx.contact || game.mode === "tutorial") return;
    cur.crack = SND.crackAt(crackOf(cur.out.res), cur.idealAt);
  }
  function dropCrack() { if (cur && cur.crack && !cur.crack.started()) { cur.crack.stop(); cur.crack = null; } }
  function take() {
    if (phase !== "flight" || cur.input || paused) return;
    cur.input = store.rookie ? { action: "take", rookie: true } : { action: "take" };
    resolve();
  }
  // a scripted home run for ?showcase=homer: the swing is real, the result is fixed so the owner can watch it without earning one
  function showcaseOut() {
    const gs = game.gs, runs = (gs.runners[0] ? 1 : 0) + (gs.runners[1] ? 1 : 0) + (gs.runners[2] ? 1 : 0) + 1;
    const us = gs.us + runs, walkoff = us > gs.them;
    const res = { kind: "HR", label: "Home run", banner: "Home run", hit: true, runs, ev: 106.4, la: 28, dist: 421, spray: -12,
      contact: { x: cur.ab.pitch.x, z: cur.ab.pitch.z }, paEnd: true, walkoff, emoji: "💥", pts: 0, q: 0.92, timingWord: "On time" };
    const ns = Object.assign({}, gs, { runners: [0, 0, 0], us, outs: gs.outs, over: walkoff, end: walkoff ? "win" : null, n: gs.n + 1 });
    return { res, pts: 160 + runs * 40 + (walkoff ? 250 : 0), gs: ns };
  }
  function resolve() {
    const before = game.gs, out = game.mode === "showcase" ? showcaseOut() : rules().play(game.sc, game.gs, cur.ab, cur.input);
    if(game.zoneDrill){
      out.res.walkoff=false;
      out.gs.over=false;
      out.gs.end=null;
    }
    cur.out = out;
    if (isDerby() && out.gs.outs>before.outs) (game.pace ||= [])[out.gs.outs-1]=out.gs.score;
    // the swing that passes your best here gets its own cheer, once a round, without stopping the next pitch
    cur.broke = isDerby() && parkMark() > 0 && before.score <= parkMark() && out.gs.score > parkMark();
    if (isDerby() && out.res.dist>0) {
      (game.drives ||= []).push({angle:out.res.spray*(cur.ab.bh==="L"?-1:1),feet:out.res.dist,ev:out.res.ev,la:out.res.la,hr:!!out.res.hit,gold:!!cur.ab.gold,n:before.n}); // n: which pitch of the round. The pitch comes back from the round's key and this number (clipOf)
    }
    if (game.mode === "practice" || game.mode === "innings" || game.mode === "derby" || game.mode === "showcase" || isCareer()) { game.log.push({ ab: cur.ab, inp: cur.input, res: out.res, pts: out.pts }); game.gs = out.gs; if (isCareer()) self.DingersCareerUI.pitched(game); }
    announce(before); renderControls();
  }
  // where on the strike zone a tap landed, relative to where the ball will cross the plate
  function aimOf(e) {
    if (!lastOut || !cur) return null;
    const ball = project(S.pitchPos(cur.ab, 1)), Z = S.ZONE;
    const t = S.worldTarget(cur.ab), top = project({ x: t.x, y: 1.2, z: Z.top }), bot = project({ x: t.x, y: 1.2, z: Z.bot }), side = project({ x: t.x + Z.hw, y: 1.2, z: t.z });
    if (!ball || !top || !bot || !side) return null;
    // measured against a finger-sized step, not just the zone: on a phone the zone is ~35 px tall and a fingertip ~40 px,
    // so "a little under" has to be a distance a thumb can actually hit
    const touch = e.pointerType === "touch" || e.pointerType === "pen";
    const zh = Math.max(touch ? 110 : 60, bot[1] - top[1]), zw = Math.max(touch ? 70 : 40, Math.abs(side[0] - ball[0]));
    const under = (e.clientY - ball[1]) / zh, dx = (e.clientX - ball[0]) / zw;
    if (Math.abs(under) > 1.8 || Math.abs(dx) > 2.4) return null; // nowhere near the ball: a level swing
    const sideSign = cur.ab.bh === "R" ? 1 : -1;
    return { under: Math.round(under * 100) / 100, side: Math.round(dx * sideSign * 100) / 100 };
  }
  function project(w) {
    const m = lastOut.vp, p = [w.x, w.z, -w.y];
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], q = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (q <= 0) return null;
    return [((x / q) * 0.5 + 0.5) * innerWidth, (1 - ((y / q) * 0.5 + 0.5)) * innerHeight];
  }

  // after the ball reaches the plate: launch the batted ball and make the call
  // the weakest balls in play off the hands break the bat. Looks only: the rules have already made the call
  const ROOKIE = 0.75; // Rookie timing: how much of a swing's timing error counts
  const brokeBat = (e) => !!(e && e.inp && e.inp.action === "swing" && e.res.ev != null && e.res.ev < 74 && e.inp.dt > 15 && e.ab.pitch.x < 0.34 && e.res.kind !== "HR");
  /* ---------- the replay: a homer or a walk-off hit once more, slowly, from beside the plate ---------- */
  const willReplay = () => !game?.zoneDrill && store.autoReplay !== false && !store.shortReplay && !!stage && !cur.top && !cur.derby && !!cur.bb?.dur && (cur.out.res.kind === "HR" || !!cur.out.res.walkoff) && game.mode !== "tutorial" && game.mode !== "showcase" && !reduceMQ.matches;
  function startReplay(now) {
    cur.canSkip=false;
    $("broadcast").hidden = true;
    cur.rep = { t0: now, uW: stage.play && stage.play.uW }; $("call").classList.remove("is-on"); $("replay").hidden = false;
    const ev=cur.out.res.ev;
    $("repAngle").textContent="Angle";
    $("replay").firstElementChild.textContent = Number.isFinite(ev) && innerWidth>=375 ? "Replay · "+Math.round(ev)+" mph" : "Replay";
    $("replay").animate?.([{opacity:0,filter:"brightness(3)"},{opacity:1,filter:"brightness(1)"}],{duration:320});
    stage.shot("replay"); say("Replay");
  }
  function endReplay() { if (!cur || !cur.rep || phase !== "after") return; $("replay").hidden = true; cur.rep = null; afterPitch(); }
  // slow motion through contact, then up and after the ball until it lands: one camera the whole way, no cuts
  function replayState(st, now) {
    const c=cur.afterAt, clock=presentation.replayClock(now-cur.rep.t0,cur.bb.dur);
    const {air,past,land}=clock;
    st.wind = 1; st.post = 1; st.excite = 1;
    if (air >= land) { endReplay(); return playState(now); }
    const v=c+past;
    st.slow=clock.speed; st.since=air;
    st.post = Math.min(1, (v - cur.releaseAt) / 600);
    if (cur.swingAt != null && v >= cur.swingAt) st.swing = swingPhase(v);
    if (v < c) st.s = Math.min(1, 1 - (c - v) / cur.flight);
    else st.bb = Object.assign({}, cur.bb, { u: Math.min(1, (v - c) / cur.bb.dur), foul: true, uW: cur.rep.uW }); // "foul": nobody runs or fields it twice
    return st;
  }
  function outcomeAnim(now) {
    const r = cur.out.res, ab = cur.ab;
    cur.afterAt = now; setPhase("after");
    let call, color, sub = ""; // color: the accent stripe on the call (the words are always white on dark)
    if (r.walkoff) { call = "Walk-off!"; color = "#ffb000"; }
    else if (S.HIT[r.kind]) { call = r.kind === "HR" && r.runs >= 4 ? "Grand slam" : S.HIT[r.kind]; color = r.kind === "HR" ? "#ffb000" : "#4ade80"; }
    else if (r.kind === "BB") { call = "Ball four"; color = "#4ade80"; }
    else if (r.kind === "B") { call = "Ball"; color = "#5cc8f0"; }
    else if (r.kind === "KL" || r.kind === "K") { call = "Strike three"; color = "#ff5f56"; }
    else if (r.kind === "CS" || r.kind === "SW") { call = r.kind === "SW" ? "Swing and miss" : "Strike"; color = "#ff5f56"; }
    else if (r.kind === "F") { call = "Foul ball"; color = "#ffb84d"; }
    else if (r.kind === "DP") { call = "Double play"; color = "#ff5f56"; }
    else { call = r.label === "Sacrifice fly" ? "Sac fly" : r.label === "RBI groundout" ? "RBI out" : r.at ? (r.at[0] === 4 ? "Out at home" : "Force out") : "Out"; color = "#9aa6c4"; }
    if (r.walkoff) sub = `${S.HIT[r.kind] || walkoffBy(r).replace(/^./, (c) => c.toUpperCase()).replace("Run, on a", "On a")}${r.dist && S.HIT[r.kind] ? ` · ${r.dist} ft` : ""} · ${cur.out.gs.us}-${cur.out.gs.them}`;
    else if (r.dist && r.kind !== "F") sub = `${r.dist} ft${r.ev ? ` · ${Math.round(r.ev)} mph` : ""}${r.la != null ? ` · ${Math.round(r.la)}°` : ""}`; // the launch angle shows what aiming under or over did
    else sub = `${ab.pitch.mph} mph ${S.PITCHES[ab.pitch.t].short}`;
    const top = !!cur.top, derby = !!cur.derby;
    if(top && r.dist && !r.runs) sub+=(r.ev<80?" · Soft contact":r.ev>=95?" · Hard hit":r.la<10?" · Ground ball":" · In the air");
    if (top && r.runs) sub = `${r.runs} run${r.runs > 1 ? "s" : ""} in · ` + sub;
    else if (r.runs && !derby && !inSummer()) {
      // A run on a double play counts, but the hitter gets no RBI.
      const credit = r.kind === "DP" ? "Run scores" : r.runs+" RBI";
      sub = credit+" · "+(r.walkoff ? sub : myTeam().id+" "+cur.out.gs.us+" – "+cur.out.gs.them+" "+oppTeam.id);
    }
    if (!top && !derby && !r.dist && game.mode !== "tutorial") sub += " · " + presentation.pitchRead(ab, cur.input);
    if (top) { // your pitch: what's good for the batter is bad for you
      color = S.HIT[r.kind] || r.kind === "BB" ? "#ff5f56" : r.kind === "B" ? "#9aa6c4" : r.kind === "F" ? "#ffb84d" : "#4ade80";
      if (!r.dist) {
        const dx=ab.pitch.x*(ab.bh==="R"?1:-1)-game.aim.x, dz=ab.pitch.z-game.aim.z;
        const miss=Math.max(Math.abs(dx),Math.abs(dz)*2);
        const where=miss<.22?"On target":Math.abs(dx)>Math.abs(dz)*2?(dx>0?"Missed left":"Missed right"):(dz>0?"Missed high":"Missed low");
        sub = ab.pitch.mph+" mph · "+cur.rel.word+" · "+where;
      }
    } else if (derby) {
      if (r.kind === "HR") { call = presentation.roundCall(r.dist,ab.gold,game.gs.run,Math.max(derbyBest().far||0,cur.previousFar||0)); game.idle = 0;
        if(r.dist>=450){if(ab.gold) call=(r.dist>=500?"500-foot club":"Upper deck")+" · +2";else if(r.dist>=500 && !/best|straight/.test(call)) call="500-foot club";sub=r.dist+" ft · "+r.ev+" mph";}
      }
      else if (r.kind === "B") { call = "Let it go"; sub = "No out"; if (++game.idle >= 3) { game.auto = false; game.idle = 0; } }
      else { game.idle = 0; color = "#9aa6c4"; if (r.kind === "OUT") call = r.label; if (!r.dist) sub = r.timingWord; }
    }
    if(game.zoneDrill){
      const entry=game.log.at(-1);
      call=zoneVerdict(entry);
      color=correctRead(entry)?"#46cdb1":"#ffb000";
      sub=S.isStrike(ab.pitch)?"In the zone":"Outside the zone";
    }
    // a homer of yours: what it meant (homer.js), for the call, the board, the lower third, the show and the cameras
    cur.homer = r.kind === "HR" && !top && !tutOrShow() ? self.DingersHomer.read({ mode: game.mode === "career" ? inSummer() ? "derby" : "career" : game.mode, res: r, ab, car: self.DingersCareerUI?.car, log: game.log, best: derby ? derbyBest().far || 0 : 0 }) : null;
    if (cur.homer) {
      cur.homer.v = self.DingersHomer.angle(r.dist + (ab.pitch.mph | 0));
      if (!derby && cur.homer.call && cur.homer.tier > 1) { call = cur.homer.call; color = "#ffd166"; }
    }
    cur.call = { text: call, color, sub };
    const from = S.pitchPos(ab, 1);
    if (r.dist != null || r.kind === "F") {
      const sideSign = ab.bh === "R" ? 1 : -1;
      let ang, dist, h, z = 0, ground = false;
      if (r.kind === "F") { const pull = cur.input.dt < 0; ang = r.spray != null ? r.spray * sideSign : (pull ? -1 : 1) * 62 * sideSign; if (Math.abs(ang) < 46) ang = (ang < 0 ? -1 : 1) * 58; dist = 160; h = 50; }
      else {
        ang = r.spray * sideSign; dist = r.dist;
        if (r.la < 10) { ground = true; dist = Math.min(dist, 150); h = 0; }
        else h = Math.min(140, (dist * Math.tan((Math.min(r.la, 60) * Math.PI) / 180)) / 3.2);
        if (r.kind === "HR") z = 22;
        const park = ab.park && S.parks;
        if (park) { // the day's park: homers clear its wall, everything else stays in front of it
          if (r.kind === "HR") z = Math.max(22, park.height(ab.park, ang) + 9);
          else dist = Math.min(dist, park.simWall(ab.park, ang) - 4);
        }
      }
      const t = (ang * Math.PI) / 180;
      cur.bb = { u: 0, walkoff: !!r.walkoff, from, to: { x: dist * Math.sin(t), y: dist * Math.cos(t), z }, h, ground, hr: r.kind === "HR", out: r.kind === "OUT" || r.kind === "DP", dp: r.kind === "DP", at: r.at || null, over: !derby && cur.out.gs.outs >= 3, stay: derby, sad: top, calm: top || roadAtBat() || (derby && !ab.gold), foul: r.kind === "F", rb: (ab.runners || [0, 0, 0]).slice(), ra: (cur.out.gs.runners || [0, 0, 0]).slice(), runs: r.runs || 0, reach: !!S.HIT[r.kind], bk: r.kind, dur: reduceMQ.matches ? 0 : Math.max(900, Math.min(2600, dist * 5.2)), trot: game.mode === "showcase" && r.kind === "HR" };
      if(cur.bb.hr) {
        const fence=ab.park && S.parks ? S.parks.simWall(ab.park,ang) : S.wall(ang);
        cur.bb.uW=Math.min(1,fence/Math.max(1,dist));
        if(!top && (isInn()||derby) && cur.bb.dur && r.dist>(game.driveClip?.dist||0)){
          game.driveClip={dist:r.dist,ab:{...ab},bb:{...cur.bb},flight:cur.flight||420,lead:cur.lead||135};
        }
        if(derby&&game.drives?.length)Object.assign(game.drives.at(-1),{startZ:from.z,height:h});
      }
      if (cur.bb.trot && !reduceMQ.matches) cur.bb.dur = 4800;
    } else cur.bb = null;
    // ball four: the batter takes his base and anyone forced moves up a base
    cur.walk = r.kind === "BB" && !reduceMQ.matches ? { key: `${game.key}|${cur.out.gs.n}`, rb: (ab.runners || [0, 0, 0]).slice(), ra: (cur.out.gs.runners || [0, 0, 0]).slice(), runs: r.runs || 0 } : null;
    const tut = game.mode === "tutorial";
    // the camera, the board and the crowd: the board waits for the ball to land
    if (stage) {
      if (cur.bb && cur.bb.dur && !cur.bb.foul && (top || cur.bb.reach || Math.hypot(cur.bb.to.x, cur.bb.to.y) > 60)) stage.shot("track", top ? { cut: true } : undefined); // follow it out to the fielders; a foul keeps the plate view, so the picture holds still between pitches
      else if (!top && !reduceMQ.matches && (r.kind === "KL" || r.kind === "K")) stage.shot("punch");
      const board = { big: call.toUpperCase(), sub: (r.kind === "HR" ? call + " · " + sub : sub).toUpperCase(), dinger: r.kind === "HR" && !top };
      if (cur.homer?.tier > 1 && !derby) board.sub = (cur.homer.title + " · " + r.dist + " ft").toUpperCase();
      if (cur.bb?.hr && cur.homer) cur.bb.v = cur.homer.v;
      // a ball, strike or foul: the overlay already says it, so the big screen doesn't say it a second time; the next pitch updates its count
      cur.boardPayload = r.paEnd || derby || top ? board : null;
    }
    // the batter tag shows the new out count as soon as the at-bat ends, not at the next pitch
    if (!game.zoneDrill && !top && !derby && !tut && !isCareer() && cur.out.res.paEnd && cur.out.gs.outs > (ab.outs || 0) && cur.out.gs.outs < 3) $("abTag").textContent = `Batter ${ab.bi + 1}`;
    cur.deep = !top && !derby && cur.bb?.dur && !cur.bb.ground && !cur.bb.foul && r.dist >= 235;
    if (cur.deep && !reduceMQ.matches) app.dataset.watch = "1"; // on a laptop the controls slide away so the whole screen follows the ball
    if (cur.bb?.dur && !cur.bb.ground && (r.ev || 0) >= 95) SND.play("echo", r.ev >= 103 ? 1.3 : 1);
    if (top) { // the home crowd is on your side
      if (r.hit || r.kind === "BB") SND.play("groan");
      else if (r.kind === "K" || r.kind === "KL" || r.kind === "DP" || (r.paEnd && cur.out.gs.half !== "theirs")) SND.play("roar", cur.out.gs.over ? true : "extra");
      else if (r.kind === "CS") SND.play("ump");
    }
    else if (derby && r.kind === "HR" && !ab.gold) SND.play("roar", "homer");
    else if (cur.deep) SND.play("suspense");
    else if (roadAtBat() && (r.hit || r.kind === "BB")) SND.play("groan");
    else if ((r.kind === "HR" || r.walkoff) && !cur.walk && !cur.bb?.dur) { SND.play("roar", r.walkoff ? true : "homer"); playLater("organ", 900); }
    else if (r.hit && !r.walkoff) SND.play("roar", ["2B", "3B"].includes(r.kind) ? "extra" : false);
    else if (roadAtBat() && ["K", "KL", "DP"].includes(r.kind)) {
      if (r.kind === "KL") SND.play("ump");
      SND.play("roar", r.kind === "DP" ? "extra" : false);
    }
    else if (r.kind === "KL" || r.kind === "CS") SND.play("ump");
    else if (r.kind === "K" || r.kind === "DP") SND.play("groan");
    cur.feature = !!(!top && !derby && (featured() || game.mode === "practice" || game.mode === "career") && stage && !reduceMQ.matches && !store.shortReplay && cur.bb?.dur &&
      !cur.bb.foul && r.hit);

    const endsPA = r.paEnd || cur.out.gs.over || tut;
    renderControls();
    const running = (cur.bb && !cur.bb.foul && cur.bb.rb && cur.bb.rb.some(Boolean) && !reduceMQ.matches) || !!cur.walk; // let the runners (and a walked batter) finish their trip
    cur.resultAt = now + (cur.bb ? cur.bb.dur : 0) + (reduceMQ.matches ? 500 : r.kind === "HR" || r.walkoff ? 1700 : endsPA ? 1000 : 1150) + (running ? 700 : 0);
    if (!reduceMQ.matches && game.mode === "showcase" && cur.bb && cur.bb.trot) cur.resultAt = now + cur.bb.dur + 14000; // hold on the trot so each base is touched before the card covers the field
    if (cur.feature) cur.resultAt = now + cur.bb.dur + (cur.bb.hr ? 2450 : 2120);
    // let an out be finished (the throw caught) before the card comes up
    if (derby) cur.resultAt = now + (r.kind === "HR" ? (cur.bb ? cur.bb.dur : 0) + (cur.bb?.dur ? 1000 : 500) : r.dist ? (cur.bb.ground ? Math.min(1300, cur.bb.dur) + 200 : cur.bb.dur + 350) : 750); // a fly is followed all the way into the glove
    else if (cur.bb?.dur && !cur.bb.trot && (cur.bb.out || cur.bb.reach)) {
      const bb=cur.bb;
      bb.quick=!!store.shortReplay;
      bb.returnBall=bb.reach && !bb.hr && !bb.walkoff && !store.shortReplay;
      const sp=self.DingersStage.Stage.prototype;
      const defense=stage || {fieldHome:field.homes(ab),park:ab.park,time:0,spotOf:sp.spotOf,planRuns:sp.planRuns};
      const play=sp.planPlay.call(defense,bb);
      cur.timeline=DingersBroadcast.plan(bb,play,store.shortReplay);
      cur.resolvedAt=Math.max(bb.dur,1000*(Math.max(cur.timeline.score,bb.out?play.end:0)-cur.timeline.cut));
      cur.resultAt=now+cur.timeline.duration;
      if(bb.walkoff && cur.feature) cur.resultAt+=1150;
      // a homer with its replay to come stays on the seats, then goes to the replay: hit, seats, replay is three angles
      if(bb.hr && willReplay()) { cur.timeline.score=0; cur.resolvedAt=bb.dur; cur.resultAt=Math.min(cur.resultAt,now+bb.dur+1000*cur.timeline.watch+900); }
    }
    if(cur.walk){
      cur.resultAt=now+4020;
      cur.resolvedAt=r.runs?2730:0;
      if(stage) stage.shot("follow",{base:1});
    }
    // One clock for the board, radio call and score overlay, even after a lost frame.
    cur.boardAt=now+(cur.resolvedAt ?? cur.bb?.dur ?? 0);
    cur.pendingCall=!cur.feature;
    cur.boardAt=Math.min(cur.boardAt,cur.resultAt-100);
    if(cur.boardAt<=now) publishResult(now);
  }
  const tutOrShow = () => game.mode === "tutorial" || game.mode === "showcase";
  function publishResult(now) {
    if(cur.boardAt==null || now<cur.boardAt) return;
    cur.boardAt=null;
    if (!cur.top && cur.out.res.walkoff) window.NSKNClips?.finish('Dingers · Walk-off');
    else if (!cur.top && cur.out.res.kind === 'HR') window.NSKNClips?.finish('Dingers · Home run');
    else window.NSKNClips?.stop();
    if(cur.out.res.walkoff && !cur.top && !cur.derby && (cur.walk || cur.bb?.dur)) {
      SND.play("roar",true);
      if(!reduceMQ.matches) stage?.fireworks(3);
    }
    if(cur.out.res.runs && !cur.derby && !inSummer() && game.mode!=="tutorial"){
      $("sitUs").querySelector("b").textContent=cur.out.gs.us;
      $("sitThem").querySelector("b").textContent=cur.out.gs.them;
    }
    if(cur.broke) {
      cur.boardPayload = null; stage?.board({ big: "NEW BEST", sub: `${cur.out.gs.score} PTS · THE MOST YOU'VE HIT HERE` });
      if(!reduceMQ.matches) stage?.fireworks(2);
      SND.play("roar",true); say("New park best.");
    }
    if(stage && cur.boardPayload) { stage.board(cur.boardPayload); cur.boardUp=cur.boardPayload.dinger; }
    if(cur.pendingCall) {
      cur.pendingCall=false;
      showCall(cur.call,0);
      say(cur.call.text+" "+cur.call.sub);
    }
  }
  function playLater(name, delay) {
    const pitch = cur;
    setTimeout(() => { if (cur === pitch && !document.hidden && !paused) SND.play(name); }, delay);
  }
  // the call fades out after 2 s; its words go too, so "Strike three" isn't left in the page for the next batter
  let callH = 0, boothW = 0; // measured once as the call goes up, never per frame
  function clearCall() { const el = $("call"); el.classList.remove("is-on"); $("callTxt").textContent = ""; $("callSub").textContent = ""; $("booth").classList.remove("is-on"); $("booth").textContent = ""; }
  $("call").addEventListener("animationend", (e) => { if (e.target === $("call")) clearCall(); });
  function showCall(c, delay) {
    const el = $("call"), pitch = cur;
    setTimeout(() => {
      if (cur !== pitch || app.dataset.screen !== "play" || phase === "windup") return; // never over the next pitch
      $("callTxt").textContent = c.text; $("callSub").textContent = c.sub || ""; $("booth").textContent = cur?.booth || ""; $("booth").classList.toggle("is-on", !!cur?.booth);
      el.style.setProperty("--cc", c.color);
      el.classList.remove("is-on"); void el.offsetWidth; el.classList.add("is-on"); callH = el.offsetHeight; boothW = $("booth").offsetWidth;
    }, delay || 0);
  }
  // the ball has landed: next pitch, the batter's card, or the lesson's feedback
  function skipCut(){
    if(cur?.rep) return endReplay();
    if(!cur?.canSkip || phase!=="after") return;
    cur.canSkip=false;
    if(cur.bb?.reach && stage) stage.bRun=null;
    publishResult(Infinity);
    if(cur.feature && !cur.sfx.follow) showCall(cur.call,0);
    afterPitch();
  }
  function afterPitch() {
    cur.canSkip=false; $("replay").hidden=true;
    $("broadcast").hidden = true;
    const r = cur.out.res;
    if (cur.derby) {
      setPhase("result", true); renderDerby();
      if (game.gs.over) return showDay();
      return setupSwing();
    }
    if (cur.top) {
      const gs = game.gs; renderSit(Object.assign({}, cur.ab, { us: gs.us, them: gs.them, outs: gs.outs, runners: gs.runners, count: S.countStr(gs) }));
      setPhase("result", true);
      autoT = setTimeout(() => { if (phase !== "result" || !cur || !cur.top) return; if (gs.over) showDay(); else if (gs.half === "theirs") setupThrow(); else ourTurn(); }, gs.over ? 900 : 150);
      return;
    }
    if (game.mode === "tutorial") {
      setPhase("result"); renderDots();
      // lesson 3 is about aiming under the ball: it passes only when the tap was under the ball and it went up in the air
      const lifted = cur.input && cur.input.action === "swing" && cur.input.under != null && cur.input.under > 0.05 && r.la != null && r.la >= 10 && r.la <= 30;
      const L = TUT[game.ti], good = game.ti === 1 ? !cur.input || cur.input.action === "take" : game.ti === 2 ? lifted : r.hit || (r.ev && r.ev >= 88) || r.kind === "OUT";
      const msg = L.after ? (good ? L.after.good : game.ti === 2 && r.hit ? "Nice hit. That one was level, though: tap just under the ball to lift it." : L.after.bad) : r.hit ? `${r.banner}! You read it, timed it and hit it. You're ready.` : `${r.banner}. Changeups take patience: the blue streak means wait a beat longer. You're ready for the real thing.`;
      const last = game.ti === TUT.length - 1;
      coach(r.banner, msg, () => { if (last) { store.tutorialDone = true; save(); showDay(); } else { game.ti++; setupPitch({ first: false }); } }, last ? "Finish" : "Next lesson");
      return;
    }
    renderSit(Object.assign({}, cur.ab, { us: cur.out.gs.us, them: cur.out.gs.them, outs: cur.out.gs.outs, runners: cur.out.gs.runners, count: S.countStr(cur.out.gs) }));
    if(game.zoneDrill) return zoneFeedback();
    if (r.paEnd || cur.out.gs.over) return showResult();
    setPhase("result", true); renderDots();
    autoT = setTimeout(() => { if (phase === "result" && $("result").hidden) setupPitch({ quiet: true }); }, reduceMQ.matches ? 300 : 250);
  }

  /* ---------- frame loop ---------- */
  let frameDts = [], quality = Math.min(2, devicePixelRatio || 1);
  // ?fps: a small readout of the frame rate (average, slowest 5% and the current sharpness)
  const fpsEl = /[?&]fps\b/.test(location.search) ? Object.assign(document.createElement("div"), { className: "dg-fps", role: "status" }) : null;
  let fpsLog = [], fpsAt = 0;
  if (fpsEl) document.body.append(fpsEl);
  function playState(now) {
    const st = { mode: "play", ab: cur.ab, wind: 0, post: 0, s: null, swing: null, bb: null, ring: null, hit: false };
    if (game.mode === "showcase" && !paused) {
      if (cur.autoAt == null) cur.autoAt = now + 700;
      if (phase === "idle" && now >= cur.autoAt && $("coach").hidden) throwPitch();
      if (phase === "flight" && !cur.input && cur.idealAt && now >= cur.idealAt - 16) swing(cur.idealAt, false, { under: 0.18, side: 0 });
    }
    if (cur.out) { const res = cur.out.res; st.hit = cur.input && cur.input.action === "swing" && !!(res.contact || res.kind === "F"); }
    if (paused) {
      const t = paused.at;
      if (phase === "windup") st.wind = Math.min(1, (t - cur.t0) / WINDUP);
      if (phase === "flight") { st.wind = 1; st.post = Math.min(1, (t - cur.releaseAt) / 600); st.s = (t - cur.releaseAt) / cur.flight; st.frozen = true; }
      if (cur.swingAt != null && (!cur.top || t >= cur.swingAt)) st.swing = swingPhase(t);
      return st;
    }
    if (phase === "idle") return st;
    if (cur.out && cur.input) st.broke = brokeBat({ ab: cur.ab, inp: cur.input, res: cur.out.res });
    if (phase === "after" && cur.rep) return replayState(st, now);
    if (cur.out && (phase === "after" || phase === "result")) st.call = cur.out.res.kind; // what the umpire has to signal: always the call already made
    if (phase === "result") {
      st.mode = "result"; st.outs = cur.out?.gs?.outs; st.wind = 1; st.post = 1;
      // A skipped walk-off replay can leave the hitter back in the box.
      if (cur.bb?.reach && !cur.bb.stay && !reduceMQ.matches) st.resultHit=cur.bb;
      st.retired = cur.out?.res.kind==="K" || cur.out?.res.kind==="KL";
      if (cur.swingAt != null) st.swing = 1;
      return st;
    }
    if (phase === "windup") {
      st.wind = Math.min(1, (now - cur.t0) / WINDUP);
      if (cur.top && now >= cur.releaseAt) thrown();
      else if (now >= cur.releaseAt) { setPhase("flight"); renderControls(); SND.play("release", cur.ab.pitch.mph); }
    }
    if (phase === "flight" || phase === "after") {
      st.wind = 1; st.post = Math.min(1, (now - cur.releaseAt) / 600);
      const s = (now - cur.releaseAt) / cur.flight;
      st.s = s;
      const L = game.mode === "tutorial" ? TUT[game.ti] : null;
      // tutorial: freeze once the whole trail has been drawn (it reaches full length at about a third of the flight
      // and starts pulling in just after), so the coach can point at it
      if (phase === "flight" && L && L.pause && !cur.coachPaused && s >= 0.36) {
        cur.coachPaused = true;
        pause("coach"); coach("Read the trail", L.pause, () => replay());
        return playState(now);
      }
      if (phase === "flight" && (L ? L.ring : store.rookie) && s > 0.45 && !cur.input) st.ring = Math.max(0, 1 - Math.abs(now - cur.idealAt) / 260);
      if (cur.swingAt != null && (!cur.top || now >= cur.swingAt)) st.swing = swingPhase(now);
      // sounds on contact or the catch
      if (cur.out && s >= 1 && !cur.sfx.contact) {
        cur.sfx.contact = true;
        if (st.hit && !cur.crack) SND.play("crack", crackOf(cur.out.res));
      }
      if (s >= 1.06 && !cur.sfx.pop && !st.hit) { cur.sfx.pop = true; SND.play("pop", cur.ab.pitch.mph); }
      if (phase === "flight" && !cur.input && now >= cur.endAt) take();
      if (phase === "flight" && cur.out && s >= (cur.input.action === "take" || cur.out.res.kind === "SW" || cur.out.res.kind === "K" ? 1.12 : 1)) outcomeAnim(now);
      if (phase === "after") {
        if (cur.bb) {
          const u = cur.bb.dur ? (now - cur.afterAt) / cur.bb.dur : 1;
          st.bb = Object.assign({}, cur.bb, { u }); st.s = null;
          if (cur.bb.dur && !cur.bb.foul) {
            const step = Math.floor((now - cur.afterAt - 320) / 275);
            if (step >= 0 && step < 5 && cur.sfx.step !== step && u < 1) {
              cur.sfx.step = step;
              SND.play("cleat");
              if (!step && !cur.derby) SND.play("dirt");
            }
            if (!cur.sfx.arrived && u >= 1) {
              cur.sfx.arrived = true;
              if (cur.bb.out) SND.play("catchBall");
              if (cur.bb.ground) SND.play("skid");
              if (cur.deep && !cur.out.res.walkoff) {
                const r = cur.out.res;
                if (roadAtBat()) {
                  if (r.hit) SND.play("groan");
                  else SND.play("roar", cur.bb.rob ? true : "extra");
                } else if (r.hit) SND.play("roar", cur.homer?.tier > 2 ? true : cur.bb.hr ? "homer" : r.kind === "1B" ? false : "extra");
                else SND.play("groan", cur.bb.rob || r.dist >= 340 ? 1 : 0);
                if (cur.bb.hr && !roadAtBat()) playLater("organ", 510);
              }
            }
          }
          { const fx = cur.bb.hr && stage && stage.homerFx; if (fx && fx.landed && !cur.sfx.landed) { cur.sfx.landed = true; SND.play(fx.sunk ? "splash" : "seats"); } }
          if (cur.timeline) {
            const plan=cur.timeline, elapsed=(now-cur.afterAt)/1000;
            const {time,shot}=DingersBroadcast.frame(plan,elapsed);
            st.bb.playTime=time;
            if (stage && shot && !(cur.bb.hr && willReplay()) && (stage.shotState.name!==shot.name || stage.shotState.base!==shot.base)) {
              stage.shot(shot.name,{...shot, decisive:!!cur.bb.walkoff || cur.out.res.runs>=2});
            }
            if (u>=1) {
              st.bb.arrival=elapsed-plan.land;
              if (!cur.canSkip && !store.shortReplay) {
                cur.canSkip=true;
                $("replay").firstElementChild.textContent=plan.tag?"Tag up":plan.base?(cur.bb.hr && willReplay()?"Gone":"On the bases"):"In play";
                $("replay").hidden=false;
              }
              if (shot?.name==="relay" && cur.canSkip) $("replay").firstElementChild.textContent="Back to the mound";
            }
            if (plan.tag && time>=plan.score && !cur.scored) {
              cur.scored=true; SND.play("skid");
            }
          }
          if (cur.feature && u >= 1 && now < cur.resultAt) {
            const r = cur.out.res;
            const waiting=cur.timeline?.score>st.bb.playTime;
            if(waiting && !cur.sfx.pendingRun){
              cur.sfx.pendingRun=true;
              showCall({...cur.call,text:r.banner,sub:"Runner heading home"},0);
            }
            if (!waiting && !cur.sfx.follow) {
              cur.sfx.follow = true;
              const gold = r.walkoff || cur.bb.hr;
              const base = cur.bb.hr ? 0 : Number(r.kind[0]);
              if (!cur.timeline && stage) stage.shot("follow", {gold,base});
              const count=!inSummer(), score=count ? myTeam().id+" "+cur.out.gs.us+" – "+cur.out.gs.them+" "+oppTeam.id : game.sc.tag.split(" · ").slice(0,2).join(" · ");
              const credit=(r.runs && count ? r.runs+" RBI · " : "")+score;
              showCall({...cur.call,text:r.walkoff ? cur.homer?.call || "Walk-off!" : cur.homer?.tier>1 && cur.homer.call || r.banner,sub:credit},0);
              const title = (r.runs && count ? r.runs+" RBI · " : "") + (S.HIT[r.kind] || cur.call.text);
              const stats = [r.dist && r.dist+" FT", r.ev && Math.round(r.ev)+" MPH", r.la != null && Math.round(r.la)+"°"].filter(Boolean);
              const H=cur.homer;
              if(H) lowerThird(H.tag, H.title, [stats.join(" · ")].concat(H.notes).join(" · "), gold, H.tier);
              else lowerThird(r.walkoff ? title : r.runs>=2 ? title : "Batted ball", r.kind==="HR" ? r.dist+" FT" : Math.round(r.ev)+" MPH",
                stats.filter(v=>!v.endsWith(r.kind==="HR"?"FT":"MPH")).join(" · "), gold);
              SND.play("swish");
              say((r.walkoff ? "Walk-off. " : "")+title+". "+score);
            }
            const elapsed=(now-cur.afterAt-cur.bb.dur)/1000;
            if (!cur.bb.hr) st.bb.arrival=elapsed;
            const atBag=cur.timeline ? st.bb.playTime-Math.max(cur.timeline.score,cur.timeline.arrival) : elapsed;
            if(atBag>=0 && (cur.bb.hr || r.runs || r.kind==="3B")) st.cheer=atBag;
            if(r.walkoff && atBag>=0) st.victory=true;
            st.bars = .38;
          }
          if ((cur.bb.hr || cur.out.res.walkoff) && !cur.bb.calm && (cur.boardAt==null || now>=cur.boardAt) && u >= 1 && !cur.sfx.boom) { cur.sfx.boom = true; SND.play("boom"); playLater("boom", 700); if (stage && !reduceMQ.matches && !cur.out.res.walkoff) stage.fireworks(cur.homer?.tier); }
          st.excite = cur.deep && u < .97 ? .18 + .46*u : cur.out.res.hit && !cur.top ? (cur.bb.hr || cur.out.res.walkoff ? 1 : 0.6) : 0;
          if (game.mode === "showcase" && cur.bb.hr && !reduceMQ.matches) {
            if (!cur.replay && !cur.replayDone && u >= 0.16) {
              cur.replay = { t0: now, dur: 1100, uHold: u };
              if (stage) stage.shot("replay");
              showCall({ text: "Replay", color: "#ffb000", sub: "the swing" }, 0);
            }
            if (cur.replay) {
              const p = (now - cur.replay.t0) / cur.replay.dur;
              if (p < 1) { st.bb = Object.assign({}, cur.bb, { u: cur.replay.uHold }); st.replay = p; st.swing = 0.3 + 0.34 * p; st.hit = true; st.bars = 0.42; st.s = 1; }
              else {
                cur.afterAt += cur.replay.dur; cur.resultAt += cur.replay.dur; cur.replay = null; cur.replayDone = true;
                if (stage) stage.shot("track");
                st.bb = Object.assign({}, cur.bb, { u: cur.bb.dur ? (now - cur.afterAt) / cur.bb.dur : 1 });
              }
            }
          }
        } else st.s = Math.min(s, 1.12);
        if(cur.walk){
          const elapsed=(now-cur.afterAt)/1000;
          // Cut from dropping the bat to the final strides down the line.
          st.walk={...cur.walk,playTime:elapsed+(elapsed>=.82?2.88:0)};
          if(cur.walk.runs && stage && elapsed>=1.52 && elapsed<3.08){
            if(stage.shotState.name!=="tag")stage.shot("tag",{base:3});
          } else if(stage && elapsed>=3.08 && stage.shotState.name==="tag")stage.shot("follow",{base:1});
          if(elapsed>=.82 && !cur.canSkip){
            cur.canSkip=true;
            $("replay").firstElementChild.textContent="Ball four";
            $("replay").hidden=false;
          }
        }
        if (cur.out.res.walkoff) st.excite = 1;
        publishResult(now);
        if (now >= cur.resultAt) {
          const r = cur.out.res;
          if (st.hit && willReplay()) { startReplay(now); return replayState(Object.assign(st, { bb: null, s: null, swing: null, shake: 0, walk: null }), now); }
          afterPitch();
        }
      }
    }
    return st;
  }
  function viewRect() { // the part of the screen the UI leaves open for the ballpark
    const W = innerWidth, H = innerHeight, scr = app.dataset.screen;
    let top = document.querySelector(".dg-top").getBoundingClientRect().bottom;
    // on a phone the score bug and the matchup tags sit over the top of the field: frame the mound below them
    if (scr === "play" && !wideMQ.matches) for (const id of ["sit", "sitHands", "abTag"]) { const e = $(id); if (e && !e.hidden && e.offsetParent) top = Math.max(top, e.getBoundingClientRect().bottom + 4); }
    let el = null;
    if (scr === "play") el = !$("result").hidden ? $("result") : $("panel");
    else if (scr === "career") el = document.querySelector(".cr-card");
    else if (scr === "club") el = document.querySelector(".dg-house-card");
    else if (scr === "day") el = document.querySelector(".dg-day-card");
    if (!el || el.hidden) return { x: 0, y: top, w: W, h: H - top };
    const r = el.getBoundingClientRect();
    if (wideMQ.matches) return { x: 0, y: top, w: Math.min(W, Math.max(200, r.left - 8)), h: H - top };
    return { x: 0, y: top, w: W, h: Math.max(160, Math.min(H, r.top) - top - 4) };
  }
  // The sound of the seats between pitches: the crowd clapping along when it matters, a vendor, a whistle. It stops as the pitcher goes into the windup
  const seats = { beat: 0, next: 0, ab: null };
  function atmosphere(now, scr) {
    if (scr !== "play" || phase !== "idle" || !cur || paused || game.mode === "tutorial" || !SND.on) { seats.next = Math.max(seats.next, now + 2500); return; }
    const ab = cur.ab, late = parseInt(ab.inning.slice(1), 10) >= 8 && Math.abs(ab.us - ab.them) <= 2, two = /-2$/.test(ab.count), men = (ab.runners || []).some(Boolean), last = cur.derby && (PIT.derby.OUTS - game.gs.outs === 1 || !!ab.gold);
    if (seats.ab !== ab) { if (!seats.ab || seats.ab.bi !== ab.bi) { if (!ab.top && !cur.derby) setTimeout(() => { if (cur?.ab === ab && phase === "idle") SND.play("announce", ab.bi); }, 350); } seats.ab = ab; seats.since = now; }
    const cadence={ivy:2.3,railyard:1.8,harbor:2.15,canyon:1.95,bay:2.2,mill:1.85,prairie:2.05,lakeside:1.9}[game.sc?.park]||2;
    const beat = Math.floor((stage && !reduceMQ.matches ? stage.time : now / 1000) * cadence), up = stage?.shotState?.beats?.[0]?.tense || (now - seats.since > 700 && now - seats.since < 14000 && (cur.derby ? last : ab.top ? two : late && (men || two))); // the clapping dies down if you wait
    if (beat !== seats.beat) { seats.beat = beat; if (up) SND.play("clap", late ? 1 : last ? .85 : .6); }
    if (now > seats.next) { const n = Math.random() * 12 | 0; seats.next = now + 9000 + Math.random() * 12000; if (!up) SND.play(n % 3 ? "vendor" : "whistle", n); }
  }
  const STEP = /[?&]step=1\b/.test(location.search); // render only when __dg.frame is called, so a screenshot pass can walk the clock

  // The home crowd follows your next Three Innings road trip stop.
  let homePark;
  let nextStill=null;
  function frame(now, manual) {
    if (!manual) {
      if (STEP) return;
      requestAnimationFrame(frame);
      if (document.hidden || $("pitchLab").open) {frame.last=0;return;}
    }
    clock = now;
    const scr = app.dataset.screen;
    if(movie && theater.open){
      if(!stage||scr!=="day")theater.close();
      else {
        try{movieFrame(now);}catch(e){console.error(e);theater.close();}
        return;
      }
    }
    if (!manual) atmosphere(now, scr);
    let st = { mode: scr === "day" ? "day" : scr === "club" ? "club" : "home" };
    if (scr === "play" && cur) {
      st = playState(now);
      // the off-zone flag gives the pitch away, so it's a learning aid: never in a real game unless Rookie timing is on
      st.outside = phase === "flight" && presentation.warning(game.mode, !!store.rookie, st.s, paused, S.isStrike(cur.ab.pitch));
    }
    {
      const venue = scr === "career" || (scr === "play" && isCareer()) ? self.DingersCareerUI : null;
      const pk = (scr === "play" || scr === "day") && game ? game.sc.park : venue?.venuePark || homePark;
      if (scr === "day" && game?.gs?.end === "win" && !reduceMQ.matches) st.excite = .75; // the crowd stays up after a win
      if (stage) stage.setPark(pk, venue?.venueLevel, venue?.venueStyle, tonight(pk, venue)); else if (field) { field.setPark(pk, venue?.venueLevel, venue?.venueStyle, scr === "play" && isCareer() ? game.sc.atmos?.crowd : null); if (homeField) homeField.setPark(homePark); }
    }
    const v = viewRect();
    const mainRect = scr==="play" ? $("main").getBoundingClientRect() : null;
    if (scr === "play") { // the tap target is exactly the open part of the field
      const m = mainRect, f = $("field").style;
      f.left = v.x - m.left + "px"; f.top = v.y - m.top + "px"; f.width = v.w + "px"; f.height = v.h + "px";
      if (["mound","opener"].includes(stage?.shotState?.name) && phase === "idle") st.bars = .32;
      if (cur?.intro) { if (stage?.shotState?.name === "opener" && (manual || performance.now() < cur.intro.until)) introCaption(); else endIntro(); }
      if (!$("broadcast").hidden && !["mound","follow","walkup","opener"].includes(stage?.shotState?.name)) $("broadcast").hidden = true;
      if (!$("broadcast").hidden) {
        const strip = $("broadcast").style;
        strip.left = (v.x - m.left) + "px"; strip.width = v.w + "px";
        strip.top = (v.y-m.top+v.h-12) + "px";
      }
      const call = $("call").style;
      const following=stage?.shotState?.name==="follow" || $("call").firstElementChild?.textContent==="Replay"; // small and up top, so the card never covers the batter
      $("call").classList.toggle("on-base",following);
      let room = v.h, card = $("result");
      const low = following && !cur?.rep && innerWidth > innerHeight && innerHeight <= 520 && $("broadcast").hidden; // a phone held sideways: the top of the picture is the score bar's, so the call goes near the foot of it
      if (low) room = v.h - 56; // above the skip button
      if (!card.hidden && $("call").classList.contains("is-on")) { // the result card has come up: the call moves above it, or bows out when a small phone has no room (the card says the same words)
        const c = card.getBoundingClientRect(); if (c.left < v.x + v.w && c.right > v.x && c.height) { room = Math.min(room, c.top - v.y); if (room < callH + 8) clearCall(); }
      }
      call.top = v.y - m.top + Math.max(4, Math.min(v.h * (low ? 1 : following ? .045 : cur?.boardUp ? .58 : .26), room - (callH || 90) - ($("booth").classList.contains("is-on") ? 48 : 8))) + "px"; call.left = v.x - m.left + "px"; call.right = "auto"; call.width = v.w + "px"; // while DINGER! is up on the big screen, the call sits below it
      if (callH && $("booth").classList.contains("is-on")) { // the booth's line sits right under the call, over the picture, wherever the call has gone
        const b = $("booth").style;
        b.top = Math.min(parseFloat(call.top) + callH + 8, v.y - m.top + v.h - 44) + "px"; b.left = v.x - m.left + 8 + "px"; b.right = "auto"; b.width = "fit-content"; b.maxWidth = Math.min(320, v.w - 16) + "px"; b.marginLeft = Math.max(0, (v.w - 16 - boothW) / 2) + "px";
      }
      if (cur && (cur.rep || cur.canSkip)) {
        const el=$("replay"), compact=!cur.rep;
        el.classList.toggle("is-live",compact);
        el.style.left=(v.x-m.left+(compact?v.w-44:v.w/2))+"px";
        el.style.top=(v.y-m.top+v.h-58)+"px";
      }
    }
    if (stage) {
      // on a phone the panel shrinks to one big Swing button while the pitch is on its way: keep the camera framed as it
      // was, so the picture doesn't slide and zoom under the windup (and back again after)
      let sv = v;
      if (scr === "play" && !wideMQ.matches) {
        const inMotion = phase === "windup" || phase === "flight" || phase === "after";
        if (!inMotion || frame.idleView?.w !== v.w || frame.idleHeight !== innerHeight) {
          frame.idleView = v;
          frame.idleHeight = innerHeight;
        }
        sv = frame.idleView;
      } else frame.idleView = null;
      stage.setView(sv, !frame.started); frame.started = true;
      // Career attendance belongs to this frame only. Other modes keep the original bowl.
      if (scr === "play" && isCareer()) st.attendance = game.sc.atmos?.crowd;
      st.cinema = (featured() || (scr === "play" && isCareer())) && !reduceMQ.matches;
      if(scr==="play" && game){
        if(isInn()||isCareer()) st.dusk=Math.max(0,1-((game.gs.inn||game.sc.inn||1)-1)/(isInn()?2:7));
        if(isDerby()) st.excite=Math.max(st.excite||0,Math.min(.82,(game.gs.run||0)*.155),phase==="idle"&&PIT.derby.OUTS-game.gs.outs===1?.62:0); // everybody up for the last out
      }
      st.camera = store.camera;
      st.replayView = cur?.rep?.angle||store.replayView;
      st.quality = store.graphics === "eco" ? .85 : store.graphics === "detail" ? 2 : quality;
      st.reducedMotion = reduceMQ.matches;
      let out;
      try { out = stage.frame(now, st); frame.bad = 0; }
      catch (e) { // one bad frame is skipped; if they keep coming, the flat field takes over so the game never freezes
        if (!frame.bad) console.error(e);
        frame.bad = (frame.bad || 0) + 1;
        if (frame.bad >= 20) { frame.bad = 0; goFlat(); }
        return;
      }
      // Read the canvas before WebGL discards this frame. No readback during gameplay.
      if(nextStill && scr==="career"){
        const take=nextStill; nextStill=null;
        take(stage.cv);
      }
      const feet=st.bb?.hr && !reduceMQ.matches ? presentation.flightFeet(st.ballW,cur?.out?.res?.dist,st.bb.u) : null;
      const badge=$("carryLive");
      badge.hidden=feet==null || scr!=="play" || stage.shotState?.name==="replay"; // no distance while the ball is still on the bat
      if (!badge.hidden) {
        const m=mainRect;
        if (badge.dataset.feet !== String(feet) || !cur.carryShown) {
          cur.carryShown=true;
          if (!cur.seatsHeard && st.bb.u>=.88) {
            cur.seatsHeard=true;
            SND.play("stands", (stage.parkTier ? .48 : 1) * (feet>=450 ? 1.25 : .85));
          }
          badge.dataset.feet=feet;
          badge.lastElementChild.textContent=feet;
          badge.firstElementChild.textContent=feet>=500?"500-foot club":feet>=450?"Deep drive":cur.ab.gold?"Gold ball":"Distance";
          badge.style.setProperty("--carry", Math.min(100,feet/5)+"%");
          badge.classList.toggle("ds-long",feet>=450);
        }
        badge.style.top=(v.y-m.top+v.h*.15)+"px";
        badge.style.right=(m.right-v.x-v.w+12)+"px";
      }
      lastOut = out;
      ringAt(st, out); zoneAt(st, out);
      // keep the frame rate up on slower phones
      // keep it smooth: render fewer pixels when frames run slow (down to 70% of the screen's own sharpness) and win them
      // back when there's room. Gaps from a hidden tab or a switched-away app don't count
      if (frame.last) {
        const gap = now - frame.last; if (gap < 250) { if (gap > 0) { frameDts.push(gap); if (frameDts.length > 120) frameDts.shift(); } if (fpsEl) fpsLog.push(gap); }
        if (fpsEl && now - fpsAt > 500 && fpsLog.length) { // ?fps: the frame rate on a real phone, no devtools needed
          const s = fpsLog.slice().sort((a, b) => a - b), avg = s.reduce((a, b) => a + b, 0) / s.length, p95 = s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
          fpsEl.textContent = `${Math.round(1000 / avg)} fps · avg ${avg.toFixed(1)} ms · p95 ${p95.toFixed(1)} ms · quality ${quality.toFixed(1)}x`;
          fpsAt = now; if (fpsLog.length > 240) fpsLog = fpsLog.slice(-240);
        }
        if (frameDts.length > 90 && (scr !== "play" || phase === "idle" || phase === "result")) {
          quality = pace(frameDts, quality, Math.min(2, devicePixelRatio || 1));
          frameDts = [];
        }
      }
      frame.last = now;
    } else if (field && scr === "home") {
      // no 3D: a flat park fills the home screen behind the menu. It doesn't move, so it's drawn only when the
      // size, the club or the jam changes
      if (!homeField) { const c = document.createElement("canvas"); c.className = "dg-homebg"; c.setAttribute("aria-hidden", "true"); $("main").prepend(c); homeField = new F.Field(c); }
      const sig = `${innerWidth}x${innerHeight}|${myTeam().id}|${field.homeAB ? field.homeAB.bh : ""}|${today()}`;
      if (homeField.sig !== sig) { Object.assign(homeField, { gear: field.gear, team: field.team, opp: field.opp, jersey: field.jersey, sig }); homeField.setDay("CLUBHOUSE"); homeField.draw({ mode: "play", ab: field.homeAB || null, wind: 0, post: 0, s: null, swing: null, bb: null }); }
    } else if (field && scr === "play" && cur) {
      st.phase = phase;
      st.call = phase === "after" && cur.call ? { text: cur.call.text.toUpperCase(), color: "#f6f1e4" } : null;
      field.draw(st);
      zoneAt(st, field);
    }
  }
  function ringAt(st, out) { // the tutorial timing ring sits where the ball will cross the plate
    const ring = $("ring");
    aimAt(out);
    if (cur && cur.top) return;
    ring.style.borderColor = "";
    if (!st.ring || !out || !cur) { ring.style.opacity = 0; return; }
    const p = project(S.pitchPos(cur.ab, 1)), mr = $("main").getBoundingClientRect();
    if (!p) { ring.style.opacity = 0; return; }
    ring.style.left = p[0] - mr.left + "px"; ring.style.top = p[1] - mr.top + "px";
    ring.style.opacity = st.ring; ring.style.transform = `scale(${1.6 - st.ring * 0.6})`;
  }
  // pitching: your target on the plate, and the ring closing on it. They meet at the moment to let go
  function aimAt(out) {
    const el = $("aim"), ring = $("ring"), on = out && cur && cur.top && app.dataset.screen === "play" && (phase === "idle" || phase === "windup" || (phase === "flight" && performance.now() - cur.letAt < 500));
    el.style.opacity = on ? 1 : 0; if (!cur || !cur.top) return;
    if (!on) { ring.style.opacity = 0; return; }
    const a = game.aim, w = { x: a.x * S.ZONE.hw, y: 1.2, z: S.ZONE.bot + a.z * (S.ZONE.top - S.ZONE.bot) }, mr = $("main").getBoundingClientRect(), cv = field && $("cv").getBoundingClientRect();
    const q = field ? field.P(w.x, w.y, w.z) : project(w); if (!q) { el.style.opacity = ring.style.opacity = 0; return; }
    const x = q[0] + (cv ? cv.left : 0) - mr.left + "px", y = q[1] + (cv ? cv.top : 0) - mr.top + "px";
    el.style.left = ring.style.left = x; el.style.top = ring.style.top = y; el.style.setProperty("--pc", S.PITCHES[a.t].trail);
    if (phase === "idle") { ring.style.opacity = 0; return; }
    const at = cur.rel ? cur.letAt : paused ? paused.at : performance.now(), left = cur.releaseAt - LET_GO - at; // ms to go; the ring holds where you let go
    ring.style.opacity = Math.min(1, (at - cur.t0) / 150); ring.style.transform = `scale(${Math.max(0.12, 0.28 + (left / (WINDUP - LET_GO)) * 1.5)})`;
    ring.style.borderColor = cur.rel && cur.rel.true ? "#4ade80" : "";
  }
  function zoneAt(st, out) { // a faint strike zone on the plate while you hit
    const z = $("zone");
    const on = out && cur && app.dataset.screen === "play" && (phase === "idle" || phase === "windup" || phase === "flight") && $("result").hidden
      && !(stage && stage.shotState && (stage.shotState.name === "walkup" || stage.shotState.name === "intro" || stage.shotState.name === "opener" || stage.shotState.name === "mound")); // not over the batter's back on the walk-up
    z.classList.toggle("is-on", !!on);
    z.classList.toggle("is-cut", !!(stage && stage.shotState) && !["plate", "pitch"].includes(stage.shotState.name)); // the picture has cut away: the box goes with it, no slow fade over the wrong view
    if (!on) return;
    const Z = S.ZONE, mr = $("main").getBoundingClientRect(), cv = field && $("cv").getBoundingClientRect();
    // Use the same crossing plane as worldTarget and touch aim.
    const pts = [[-Z.hw, Z.top], [Z.hw, Z.top], [Z.hw, Z.bot], [-Z.hw, Z.bot]].map(([x,h]) => {
      const p = field ? field.P(x, 1.2, h) : project({x, y: 1.2, z: h});
      return p && [p[0] + (cv?.left || 0) - mr.left, p[1] + (cv?.top || 0) - mr.top];
    });
    if (pts.some(p => !p)) return z.classList.remove("is-on");
    $("zoneP").setAttribute("points", pts.join(" "));
    if (store.guide === "grid") {
      const along = (i,j,t) => pts[i].map((v,k) => v + (pts[j][k] - v) * t);
      $("zoneGrid").setAttribute("d", [1/3, 2/3].map(t =>
        `M${along(0,1,t)}L${along(3,2,t)}M${along(0,3,t)}L${along(1,2,t)}`).join(""));
    }
    const corners = pts.map(([x,y],i) => {
      const tip = ([a,b]) => [x + (a-x)*0.18, y + (b-y)*0.18];
      return `M${tip(pts[(i+3)%4])}L${x},${y} ${tip(pts[(i+1)%4])}`;
    });
    $("zoneCorners").setAttribute("d", corners.join(""));
    z.classList.toggle("off-plate", !!st.outside);
    if (!st.outside) return;
    const { x, z: h } = cur.ab.pitch;
    const words = [], edges = [];
    const mark = (i, word) => {
      edges.push(`M${pts[i]}L${pts[(i+1)%4]}`);
      words.push(word);
    };
    if (h > 1) mark(0, "HIGH");
    if (h < 0) mark(2, "LOW");
    if (Math.abs(x) > 1) mark((x > 0) === (cur.ab.bh === "R") ? 1 : 3, x > 0 ? "OUTSIDE" : "INSIDE");
    $("zoneEdge").setAttribute("d", edges.join(""));
    $("zoneWord").textContent = words.join(" · ");
    // Park the label across from the miss, clear of the incoming ball.
    const right = (x > 0) === (cur.ab.bh === "R");
    const half = words.length === 2 ? 50 : 34;
    const rect = $("zoneFlag").querySelector("rect");
    rect.setAttribute("x", -half);
    rect.setAttribute("width", 2 * half);
    const cx = Math.max(half + 5, Math.min(mr.width - half - 5,
      right ? pts[0][0] - half - 9 : pts[1][0] + half + 9));
    const cy = pts[0][1] + 10;
    $("zoneFlag").setAttribute("transform", `translate(${cx} ${cy})`);
  }

  /* ---------- pause (tab hidden, or the tutorial coach) ---------- */
  function pause(why) {
    if (paused || (phase !== "windup" && phase !== "flight")) return;
    paused = { at: performance.now(), why };
    dropCrack();
    if (why === "hidden") $("pauseBox").hidden = false;
  }
  function resume() {
    if (!paused) return;
    const shift = performance.now() - paused.at;
    cur.t0 += shift; cur.releaseAt += shift; cur.idealAt += shift; cur.endAt += shift;
    if (cur.swingAt != null) { cur.swingAt += shift; cur.meetAt += shift; }
    paused = null; $("pauseBox").hidden = true; $("coach").hidden = true;
    lineUpCrack();
    $("field").focus({ preventScroll: true });
  }
  // the tutorial's mid-pitch lesson: after "Got it", the pitch is thrown again from his hand, so there's time to react
  function replay() {
    if (!paused) return;
    resume();
    const rel = performance.now() + 550; // the last part of the delivery, then the same pitch again
    cur.releaseAt = rel; cur.t0 = rel - WINDUP; cur.idealAt = rel + cur.flight; cur.endAt = rel + cur.flight * 1.12;
    clearCall(); setPhase("windup"); renderControls();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) { pause("hidden"); SND.pause(); } else SND.resume(); });

  const noKeys = matchMedia("(hover: none) and (pointer: coarse)"); // a phone or tablet: don't mention the Space bar
  const keyless = (t) => (noKeys.matches ? t.replace(/ \(or press Space\)/g, "").replace(/ or press Space/g, "").replace(/\bSpace always swings/g, "The Swing button always swings") : t);
  function coach(h, p, done, btn) {
    p = keyless(p);
    const nb = (t) => String(t).replace(/(\d)-(\d) (count)/gi, "$1\u2060-\u2060$2\u00a0$3"); // a count never splits across two lines
    $("sequence").hidden = $("coachLine").hidden = $("matchday").hidden = true;
    $("coachH").textContent = nb(h); $("coachP").textContent = nb(p); $("coach").hidden = false;
    $("coachGo").firstChild.textContent = (btn || "Got it") + " ";
    coach.done = done;
    $("coachBody").scrollTop = 0; coachMore(); requestAnimationFrame(coachMore);
    $("coachGo").focus({ preventScroll: true });
    say(`${h}. ${p}`);
  }
  // when a card is longer than a sideways phone is tall, its foot fades to say there is more to read
  function coachMore() { const b = $("coachBody"); $("coach").classList.toggle("more", b.scrollHeight - b.clientHeight - b.scrollTop > 4); }
  function coachGo() { $("coach").hidden = true; const d = coach.done; coach.done = null; if (d) d(); if (phase === "idle") $("field").blur(); }

  /* ---------- a batter's card ---------- */
  function where(p) {
    const h = p.x < -1 ? "inside, off the plate" : p.x > 1 ? "away, off the plate" : p.x < -0.34 ? "inside" : p.x > 0.34 ? "away" : "over the middle";
    const v = p.z < 0 ? (p.z < -0.45 ? "in the dirt" : "below the knees") : p.z > 1 ? "above the zone" : p.z < 0.34 ? "at the knees" : p.z > 0.67 ? "up" : "belt-high";
    return h === "over the middle" && (p.z < 0 || p.z > 1) ? v : `${v}, ${h}`;
  }
  // the bonus for tying it comes with the last out: show it as its own thing, so a strikeout doesn't look worth 100
  const tieOf = (pa) => pa.reduce((a, e) => a + (S.ptsParts(e.res, e.pts).tie || 0), 0);
  function pitchWord(e) {
    const P = S.PITCHES[e.ab.pitch.t], r = e.res, i = e.inp;
    const what = i.left ? "left mid-pitch: taken" : i.action === "take" ? (r.kind === "B" || r.kind === "BB" ? "taken for a ball" : "taken for a strike") : r.kind === "SW" || r.kind === "K" ? `swung through, ${r.timingWord.toLowerCase()}` : r.kind === "F" ? `fouled off, ${r.timingWord.toLowerCase()}` : `${r.timingWord.toLowerCase()}: ${r.label.toLowerCase()}`;
    const bonus = (r.read ? ` · read it +${r.read}` : "") + (r.smart ? ` · smart swing +${r.smart}` : "");
    const pts = e.pts - tieOf([e]), summer = app.dataset.summer === "1"; // Career's Summer Derby has no count and no points
    return `<li style="--pc:${P.trail}"><span class="pn">${e.ab.count && !summer ? `${e.ab.count} · ` : ""}${e.ab.pitch.mph} mph ${P.short}</span><span class="pw">${esc(what + bonus)}</span>${summer ? "" : `<b>${pts ? "+" + pts : "0"}</b>`}</li>`;
  }
  // one practical tip from the batter's last pitches
  function tipFor(pa) {
    const last = pa[pa.length - 1], P = S.PITCHES[last.ab.pitch.t], i = last.inp, r = last.res;
    const chased = pa.find((e) => e.inp.action === "swing" && !S.isStrike(e.ab.pitch));
    const looked = pa.find((e) => e.inp.action === "take" && S.isStrike(e.ab.pitch) && e.ab.s === 2);
    if (r.kind === "HR") return `<b>Crushed.</b> ${r.dist} ft at ${Math.round(r.ev)} mph off a ${P.name.toLowerCase()} ${where(last.ab.pitch)}.`;
    if (looked) return `<b>Tip:</b> with two strikes, protect the plate. That ${S.PITCHES[looked.ab.pitch.t].name.toLowerCase()} was ${where(looked.ab.pitch)}, a strike. A Contact swing fouls off more of those.`;
    if (chased) return `<b>Tip:</b> the ${S.PITCHES[chased.ab.pitch.t].name.toLowerCase()} you swung at was ${where(chased.ab.pitch)}: a ball if you let it go. Watch where the trail starts.`;
    if (i.action === "swing" && Math.abs(i.dt) > S.perfectWin(i.touch, S.winFactor(i, last.ab.pitch.t, last.ab))) return `<b>Tip:</b> you were ${Math.abs(i.dt)} ms ${i.dt < 0 ? "early" : "late"} on the ${P.name.toLowerCase()}. ${P.fam === "fb" ? (i.dt < 0 ? "You saw it well and started too soon: let it get a little deeper." : "Fastballs get on you fast: start the swing a touch sooner.") : (i.dt < 0 ? "Off-speed pitches arrive later than they look: wait on them." : "You waited on it, then a beat too long: once you read the spin, go.")}`;
    if (i.action === "swing" && r.la != null && r.la < 8) return `<b>Tip:</b> that was on the ground (${Math.round(r.la)}°). Tap about a fingertip under the ball to lift it.`;
    if (i.action === "swing" && r.la != null && r.la > 42) return `<b>Tip:</b> under it. Tap closer to the ball (or a touch above it) for a line drive.`;
    return `It was ${Math.floor(last.ab.pitch.mph / 10) === 8 ? "an" : "a"} <b>${last.ab.pitch.mph} mph ${P.name.toLowerCase()}</b>, ${where(last.ab.pitch)}.`;
  }
  // what won it, in words: a fly ball or a grounder can bring in the winning run too
  const walkoffBy = (r) => r.kind === "BB" ? "walk" : S.HIT[r.kind] ? S.HIT[r.kind].toLowerCase() : r.kind === "DP" ? "run, on a double play" : r.label === "Sacrifice fly" ? "sac fly" : "groundout";
  const correctRead=e=>S.isStrike(e.ab.pitch)===(e.inp.action==="swing");
  function zoneVerdict(entry){
    const good=correctRead(entry);
    return S.isStrike(entry.ab.pitch) ? (good?"Good swing decision":"Strike taken") : (good?"Good take":"Chased a ball");
  }
  // a Career game: the day's at-bats and the way on sit above the analysis. Everywhere else the button stays at the foot of the card
  function dayBlock() {
    const d = isCareer() && !inSummer() && game.log.length ? self.DingersCareerUI.today(game) : null;
    $("rDay").hidden = !d;
    (d ? $("rGo") : $("result")).append($("nextBtn"));
    if (d && cur?.booth) $("rNote").append(document.createElement("br"), cur.booth);
    if (d) { $("rAbs").innerHTML = d.rows; $("nextLbl").textContent = d.next; $("rSim").hidden = !d.sim; }
  }
  function zoneFeedback(){
    dayBlock();
    setPhase("result");
    const log=game.log, last=log.at(-1), pitch=last.ab.pitch;
    const strike=S.isStrike(pitch), correct=log.filter(correctRead).length;
    const balls=log.filter(e=>!S.isStrike(e.ab.pitch)), chases=balls.filter(e=>!correctRead(e)).length;
    const strikes=log.length-balls.length, missed=log.length-correct-chases;
    const verdict=zoneVerdict(last);
    const banner=$("rBanner"), done=log.length===10;
    banner.textContent=done ? `${correct}/10 correct reads` : verdict;
    banner.className="dg-r-banner"+(done||correctRead(last)?"":" is-bad");
    $("rPts").parentElement.hidden=true;
    $("rLine").textContent=`Pitch ${log.length}/10 · ${strike?"In the zone":"Outside the zone"} · ${where(pitch)}`;
    $("rPitches").innerHTML=`<li><span class="pn">${pitch.mph} mph · ${esc(S.PITCHES[pitch.t].name)}</span><span class="pw">${verdict}</span></li>`;
    $("filmCap").textContent=last.inp.action==="swing"?"Swing":"Take";
    const tip=chases>missed?"Watch the edges and let pitches outside go.":missed?"Be ready to swing at strikes.":"You read every pitch correctly.";
    $("rNote").textContent=[balls.length?`Chased ${chases} of ${balls.length} balls`:"No balls outside yet",
      strikes?`Swung at ${strikes-missed} of ${strikes} strikes`:"No strikes yet"].join(" · ")+(done?". "+tip:"");
    $("nextLbl").textContent=done?"Back to training":"Next pitch";
    $("labAtBat").hidden=true;
    $("result").hidden=false;
    renderDots();
    film();
    $("result").focus({preventScroll:true});
    say([$("rLine").textContent,verdict,correct+" correct",$("rNote").textContent].join(". "));
  }
  function showResult() {
    $("rPts").parentElement.hidden=false;
    setPhase("result");
    const pas = paOf(game.log), pa = pas[pas.length - 1], last = pa[pa.length - 1], r = last.res, gs = game.gs;
    const pts = pa.reduce((a, e) => a + e.pts, 0);
    const banner = $("rBanner");
    banner.textContent = r.walkoff ? `Walk-off ${walkoffBy(r)}!` : r.banner;
    banner.className = "dg-r-banner" + (r.walkoff || r.kind === "HR" ? " is-tank" : r.hit || r.kind === "BB" ? "" : " is-bad");
    $("rPts").textContent = "0";
    const bits = [r.label];
    if (r.dist) bits.push(`${r.dist} ft`);
    if (r.ev) bits.push(`${Math.round(r.ev)} mph off the bat`);
    if (brokeBat(last)) bits.push("broken bat");
    if (r.runs && !inSummer()) bits.push(`${r.runs} run${r.runs > 1 ? "s" : ""} score${r.runs > 1 ? "" : "s"}`);
    if (tieOf(pa)) bits.push(`+${tieOf(pa)} for tying it up`);
    $("rLine").textContent = bits.join(" · ");
    $("rPitches").innerHTML = pa.map(pitchWord).join("");
    const left = isCareer() ? self.DingersCareerUI.left(game) : isInn() && (gs.over || gs.half === "done") ? (gs.over ? `Final: ${gs.us}-${gs.them}. ${inningsLine(gs)}.` : `Three outs. ${gs.us === gs.them ? "Tied" : gs.us > gs.them ? "You lead" : "You trail"} ${Math.max(gs.us, gs.them)}-${Math.min(gs.us, gs.them)} after the ${ordinal(gs.inn)}.`)
      : gs.over ? (gs.end === "win" ? `Final: ${gs.us}-${gs.them}. You walked it off.` : gs.end === "tie" ? `Three outs, but you tied it ${gs.us}-${gs.them}. The bullpen takes it from here.` : gs.us === gs.them ? `Three outs, still tied ${gs.us}-${gs.them}. No walk-off today.` : `Three outs. Final: ${gs.them}-${gs.us}.`)
      : `Now: ${gs.outs} out${gs.outs === 1 ? "" : "s"}, ${gs.runners.some(Boolean) ? ["first", "second", "third"].filter((_, i) => gs.runners[i]).join(" and ").replace(/^/, "runner" + (gs.runners.filter(Boolean).length > 1 ? "s on " : " on ")) : "bases empty"}, ${gs.us === gs.them ? "tied" : gs.us > gs.them ? `up ${gs.us - gs.them}` : `down ${gs.them - gs.us}`}.`;
    $("rNote").innerHTML = `${tipFor(pa)}<br><span class="dg-r-now">${esc(left)}</span>`;
    const i = last.inp;
    $("filmCap").textContent = i.action === "swing" ? (Math.abs(i.dt) <= S.perfectWin(i.touch, S.winFactor(i, last.ab.pitch.t, last.ab)) ? `Swing on time (${i.dt > 0 ? "+" : ""}${i.dt} ms)` : `Swing ${Math.abs(i.dt)} ms ${i.dt < 0 ? "early" : "late"}`) + (r.contact ? " · contact point circled" : "") : "No swing";
    $("filmCap").textContent += " · " + where(last.ab.pitch) + (pa.length > 1 ? " · Numbers show earlier pitches" : "");
    $("nextLbl").textContent = game.mode === "showcase" ? "Home" : isCareer() ? "Continue" : gs.over ? "See the final" : gs.half === "done" ? `On to the ${ordinal(gs.inn + 1)}` : "Next batter";
    $("labAtBat").hidden=isDerby()||inSummer()||game.mode==="tutorial"||game.mode==="showcase"||last.ab.top===true;
    $("labAtBat").onclick=()=>pitchLab(pa);
    dayBlock();
    $("result").hidden = false;
    $("result").scrollTop = 0;
    renderDots();
    countTo($("rPts"), pts, 900);
    film();
    if (stage && !reduceMQ.matches) {
      if(cur.walk) stage.shot("follow",{base:1});
      else if(r.kind==="K" || r.kind==="KL") stage.shot("reaction", { act: ["pump", "sky", "pump"][pas.length % 3] });
      else if (cur.bb?.reach && !cur.bb.stay) {
        const base = cur.bb.hr ? 0 : Number(cur.bb.bk[0]);
        if (!["follow", "relay"].includes(stage.shotState?.name)) stage.shot("follow", {base});
      } else if (!cur.timeline?.tag) {
        const o={ a0: (pas.length * 1.7) % 6 }, s=stage.shotState;
        if (s?.name === "bag" && cur.bb?.out) s.then=o; else if (pas.length % 2 && !(stage.parkTier > 0)) stage.shot("fans", { v: pas.length, sad: cur.top ? 0 : 1 }); else stage.shot("orbit", o); // an out at a bag: hold on the umpire's call first
      }
    }
    $("result").focus({ preventScroll: true });
    say(`${banner.textContent}. ${isInn() || inSummer() ? "" : `${pts} point${pts === 1 ? "" : "s"}. `}${r.label}. ${left}`);
  }
  function film() {
    cancelAnimationFrame(filmT);
    if (!game || !game.log.length || $("result").hidden) return;
    const e = game.log[game.log.length - 1];
    const history = game.zoneDrill ? [] : paOf(game.log).at(-1).slice(0,-1).map(item => item.ab);
    $("film").setAttribute("aria-label", "Pitch location history. Last pitch " + presentation.pitchRead(e.ab,e.inp));
    const rec = { history, action: e.inp.action, dt: e.inp.dt, touch: e.inp.touch, res: e.res, sitF: e.inp.action === "swing" ? S.winFactor(e.inp, e.ab.pitch.t, e.ab) : 1 };
    const start = performance.now(), dur = reduceMQ.matches ? 0 : 1100;
    const step = () => {
      if ($("result").hidden) return;
      const p = dur ? Math.min(1, (performance.now() - start) / dur) : 1;
      F.drawFilm($("film"), e.ab, rec, p);
      if (p < 1) filmT = requestAnimationFrame(step);
    };
    step();
  }
  function next(to = "bat") {
    if (phase !== "result" || $("result").hidden) return;
    cancelAnimationFrame(filmT);
    if(game.zoneDrill){
      if(game.log.length>=10){
        goHome();
        $("freeBtn").click();
        return;
      }
      // Preserve the pitch sequence while clearing runners, score and count.
      game.gs={...S.newState(game.sc),h:"read-"+game.log.length};
      return setupPitch({quiet:true});
    }
    if (isCareer() && game.gs.over) return self.DingersCareerUI.paDone(game, to);
    if (game.gs.over) return game.mode === "showcase" ? goHome() : showDay();
    if (game.gs.half === "done") { game.gs = I.nextInning(game.gs); return theirHalf({ half: true }); }
    setupPitch();
  }

  /* ---------- the final ---------- */
  function like(sum) {
    const again = game.mode === "practice"; // practice always has another jam ready
    if (sum.end === "win" && sum.hr) return "You swung like a slugger who lives for the bottom of the ninth.";
    if (sum.end === "win" && sum.pitches <= 3) return "First-pitch ambush. The closer is still staring at the replay board.";
    if (sum.end === "win") return "You ground out a win the hard way. Managers love this kind of hitter.";
    if (sum.end === "tie") return "You tied it up and handed it to the bullpen. Clutch.";
    if (sum.hits) return "You got the rally going, but the closer slammed the door.";
    if (sum.pitches >= 12) return `You made the pitcher work. ${again ? "Next time" : "Tomorrow"} the pitches will fall your way.`;
    return `The closer won this one. Shake it off: there's a new jam ${again ? "whenever you want one" : "tomorrow"}.`;
  }
  // the result first, in one line anyone can compare, then the jam, the squares, and the extras
  function resultLine(sum) {
    const n = `${sum.pitches} pitch${sum.pitches === 1 ? "" : "es"}`;
    return sum.end === "win" ? `Walk-off in ${n}` : sum.end === "tie" ? `Tied it up in ${n}` : `Fell short in ${n}`;
  }
  // the jam a saved day was actually played on: the rules can change after a day is saved, so never redraw it
  function jamOf(day, sc) {
    if (day && day.title) return { title: day.title, short: day.short || day.title };
    // older saves didn't keep the jam's name, but each day's jam list is kept (see JAM_ERAS in sim.js), so redraw it
    return { title: sc.title, short: sc.short || sc.title };
  }
  // the ladder: 50 made-up hitters (nobody real) to compare the day's score with, just for fun. Each rung is about 2% of days for an
  // average player (simulated), so #1 is roughly a top-2% day and the bottom half is mostly nights the closer won
  const PRO = [
    [613, "Dutch Okonedo"], [569, "Lalo Brightwater"], [555, "Sonny Vandermolen"], [539, "Ignatius Poole"], [525, "Teo Marchetti-Banks"],
    [512, "Boone Castleberry"], [496, "Rafi Oyelaran"], [485, "Hollis Quackenbush"], [462, "Desmond Farthing"], [449, "Chuy Altamirano-Webb"],
    [442, "Wendell Stroud"], [427, "Kaz Fujimori-Hale"], [418, "Abel Trudgeon"], [413, "Cyrus Loveless"], [407, "Nico Pennywhistle"],
    [403, "Otis Barrowclough"], [384, "Ramiro Southgate"], [371, "Jubal Finch"], [341, "Emeka Lindstrom"], [299, "Tuck Abernethy-Cole"],
    [282, "Silas Merriweather"], [263, "Paco Winterbourne"], [251, "Lonnie Drinkwater"], [240, "Augustin Peltier"], [224, "Birch Halloway"],
    [198, "Denny Ostrowick"], [127, "Ezra Kilpatrick-Lowe"], [101, "Moe Tarkington"], [72, "Cal Sandoval-Reed"], [59, "Felix Umberland"],
    [48, "Hank Zielonka"], [42, "Ivo Cranmore"], [38, "Jarrett Delacroix-Nunn"], [35, "Kip Ravensworth"], [32, "Leroy Butterfield-Diaz"],
    [30, "Manny Thistlewood"], [27, "Ned Sakamoto-Price"], [25, "Orrin Gallowglass"], [23, "Pete Varnadoe-Ruiz"], [22, "Quincy Ashdown"],
    [21, "Rollie Espinoza-Kent"], [19, "Stu Hackenberry"], [18, "Tavo Lindenhurst"], [16, "Ulysses Brandt-Mora"], [14, "Vern Copperfield"],
    [12, "Wes Tillinghast"], [10, "Xavi Rutherglen"], [6, "Yancey Dowd"], [3, "Zeke Plunkett"], [0, "Gus Littlejohn-Bass"]];
  const PRO_WHY = (rank) => rank <= 5 ? "an MVP-type night" : rank <= 15 ? "an All-Star night" : rank <= 25 ? "a big night when it counted"
    : rank <= 35 ? "solid, grown-up at-bats" : rank <= 45 ? "you battled; it didn't fall your way" : "even the best have nights like this";
  const proRank = (pts) => PRO.findIndex(([min]) => pts >= min) + 1;
  function proLike(pts) { const k = proRank(pts); return `On the Dingers ladder: #${k} of ${PRO.length}, level with ${PRO[k - 1][1].replace(/\.$/, "")}. ${PRO_WHY(k)[0].toUpperCase() + PRO_WHY(k).slice(1)}.`; }
  // the whole ladder, your rung marked, with the score each one takes
  function proLadder(pts) {
    const k = proRank(pts);
    return PRO.map(([min, who], i) => `<li class="${i + 1 === k ? "is-you" : ""}"${i + 1 === k ? ' aria-current="true"' : ""}><span class="r">${i + 1}</span><span class="w">${esc(who)}${i + 1 === k ? " <em>· you</em>" : ""}</span><span class="p">${min ? min + "+" : "0+"}</span></li>`).join("");
  }

  // copy on any computer or phone: the modern way, or the old one where a browser lacks or refuses it
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* try the old way */ }
    const t = document.createElement("textarea"), back = document.activeElement;
    t.value = text; t.readOnly = true; t.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
    document.body.appendChild(t); t.focus({ preventScroll: true }); t.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { /* no luck */ }
    t.remove(); if (back) back.focus({ preventScroll: true });
    return ok;
  }
  function resultCard(derby, batting) {
    const gs=game.gs, park=S.parks.byId[game.sc.park].name;
    const title=derby ? "Home Run Derby" : "Three Innings";
    const score=derby ? gs.score+(gs.score===1?" PT":" PTS") : gs.us+" – "+gs.them;
    const hits=presentation.roundMetrics(game.drives || []);
    const metrics=derby ? [["Homers",gs.hr],["Longest",gs.hr?gs.far+" ft":"—"],["Average",gs.hr?hits.average+" ft":"—"],["Streak",gs.bestRun]]
      : game.bat ? [["Hits",batting.hits],["Homers",batting.hr],["Runs",gs.us],["Allowed",gs.them]] : [["Hits",gs.tally.h],["Walks",gs.tally.bb],["Strikeouts",gs.tally.k],["Pitches",gs.tn]];
    const drives=(game.drives||[]).filter(d=>Number.isFinite(d?.angle)&&Number.isFinite(d.feet));
    const caption=derby ? hits.total+" ft total · "+hits.gold+(hits.gold===1?" gold homer":" gold homers") : $("stars").dataset.caption||"";
    $("dsStats").innerHTML=metrics.map(([k,v])=>`<div><b>${esc(String(v))}</b><small>${k}</small></div>`).join("");
    $("dsRecap").hidden=false;
    $("dsDownload").onclick=()=>{
      const cv=document.createElement("canvas");cv.width=1080;cv.height=1350;
      const g=cv.getContext("2d"), gold="#ffd381", white="#f6f8ff";
      const bg=g.createLinearGradient(0,0,950,1350);
      bg.addColorStop(0,"#21486b");bg.addColorStop(.54,"#09172e");bg.addColorStop(1,"#0c111e");
      g.fillStyle=bg;g.fillRect(0,0,1080,1350);
      const text=(s,x,y,size,col=white,max=915)=>{
        g.fillStyle=col;g.font="bold "+size+"px system-ui";g.textAlign="center";g.fillText(String(s),x,y,max);
      };
      g.strokeStyle=gold;g.lineWidth=3;g.strokeRect(43,43,994,1264);
      text("D I N G E R S    /    "+title.toUpperCase(),540,145,41,gold);
      text(park,540,227,50);
      text(score,540,435,170);
      if(derby){
        const plot=(a,d)=>[540+Math.sin(a*Math.PI/180)*d*.78,888-Math.cos(a*Math.PI/180)*d*.78];
        g.beginPath();g.moveTo(540,888);
        for(let a=-45;a<=45;a+=2)g.lineTo(...plot(a,S.parks.simWall(game.sc.park,a)));
        g.closePath();g.fillStyle="#133e42";g.fill();g.strokeStyle="#89cdb8";g.stroke();
        for(const d of drives){
          const [x,y]=plot(d.angle,d.feet);
          g.strokeStyle="#ffffff33";g.beginPath();g.moveTo(540,888);g.lineTo(x,y);g.stroke();
          g.fillStyle=d.hr?(d.gold?gold:"#73efbe"):"#9baec6";g.beginPath();g.arc(x,y,d.hr?10:6,0,2*Math.PI);g.fill();
        }
      } else {
        text(gs.end==="win"?"VICTORY":"FINAL",540,596,88,gold);
        for(const [i,side] of ["them","us"].entries()){
          const row=gs.line[side];
          text((i?"HOME   ":"AWAY   ")+Array.from({length:gs.line.them.length},(_,j)=>row[j]??(i?"X":"–")).join("    "),540,720+100*i,54);
        }
      }
      text(caption,540,967,43,gold);
      metrics.forEach(([k,v],i)=>{text(v,195+230*i,1090,50,white,214);text(k,195+230*i,1142,31,"#b5d1ee",213);});
      text("nathanskown.dev/wip/dingers",540,1250,34);
      const link=document.createElement("a");
      link.download=derby?"dingers-derby.png":"dingers-final.png";link.href=cv.toDataURL("image/png");link.click();
    };
  }
  function highlightReel(log){
    const plays=presentation.highlights(log);
    const box=$("reel"), cv=$("reelFilm");
    box.hidden=!plays.length;
    if(!plays.length) return;
    const tabs=$("dsClips");
    tabs.replaceChildren();
    const slow=$("reelSlow");
    slow.hidden=reduceMQ.matches;
    slow.setAttribute("aria-pressed","false");
    let currentPlay=0;
    $("savePlay").onclick=()=>{
      // Render the complete selected play offscreen, independent of the replay clock.
      const {ab,inp,res}=plays[currentPlay];
      const card=document.createElement("canvas"), ctx=card.getContext("2d");
      card.width=1080;card.height=1080;
      ctx.fillStyle="#0a162c";ctx.fillRect(0,0,1080,1080);
      const line=(s,y,size,color="#fff")=>{
        ctx.textAlign="center";ctx.fillStyle=color;ctx.font="bold "+size+"px sans-serif";ctx.fillText(s,540,y,980);
      };
      line("DINGERS    /    "+ab.inning,100,44,"#ffce64");
      line(res.label,208,82);
      const frame=document.createElement("canvas");
      frame.width=960;frame.height=480;
      F.drawFilm(frame,ab,{history:[],action:inp.action,dt:inp.dt,touch:inp.touch,res,sitF:inp.action==="swing"?S.winFactor(inp,ab.pitch.t,ab):1},1);
      ctx.drawImage(frame,60,255,960,480);
      line([ab.pitch.mph+" mph "+S.PITCHES[ab.pitch.t].name,res.dist&&res.dist+" ft",res.runs&&res.runs+" scored"].filter(Boolean).join("  ·  "),840,48);
      line("nathanskown.dev/wip/dingers/",990,38,"#ffce64");
      const link=document.createElement("a");
      link.download="dingers-highlight.png";link.href=card.toDataURL("image/png");link.click();
    };
    let selected=null;
    const run=(pick=null)=>{
      selected=pick;
      const single=pick!==null;

      cancelAnimationFrame(filmT);
      const start=performance.now(), duration=1900;
      let last=-1;
      const draw=now=>{
        if(app.dataset.screen!=="day" || box.hidden)return;
        const time=Math.max(0,now-start)*(slow.getAttribute("aria-pressed")==="true"?.5:1);
        const index=single?pick:Math.min(plays.length-1,Math.floor(time/duration));
        const {ab,inp,res}=plays[index];
        if(index!==last){
          currentPlay=last=index;
          Array.from(tabs.children).forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
          $("reelLabel").textContent=[ab.inning,res.label,res.ev && Math.round(res.ev)+" MPH",res.dist && res.dist+" FT"].filter(Boolean).join(" · ");
        }
        const u=Math.min(1,(single?time:time-index*duration)/1150);
        F.drawFilm(cv,ab,{history:[],action:inp.action,dt:inp.dt,touch:inp.touch,res,sitF:inp.action==="swing"?S.winFactor(inp,ab.pitch.t,ab):1},u);
        if(!reduceMQ.matches && time<duration*(single?1:plays.length))filmT=requestAnimationFrame(draw);
      };
      if(reduceMQ.matches) draw(start+1150);
      else filmT=requestAnimationFrame(draw);
    };
    plays.forEach(({res},i)=>{
      const b=document.createElement("button");b.type="button";b.textContent=(i+1)+" · "+res.label;
      b.onclick=()=>run(i);tabs.append(b);
    });
    slow.onclick=()=>{
      slow.setAttribute("aria-pressed",String(slow.getAttribute("aria-pressed")!=="true"));
      run(selected);
    };
    $("reelAgain").onclick=()=>run();
    run();
  }
  // A read-only copy of a finished pitch. The drill never calls play or saves a result.
  function pitchLab(entries){
    const pitches=entries.filter(e=>e.ab?.pitch && !e.ab.top && S.PITCHES[e.ab.pitch.t]);
    if(!pitches.length)return;
    const dialog=$("pitchLab"), pick=$("labPick"), go=$("labGo"), note=$("labNote");
    let frame, release, tries, ab, flight, scores;
    const wait=()=>{if(frame!=null)cancelAnimationFrame(frame);release=null;};
    function plot(u){
      const dot=$("labBall");
      dot.style.display=u==null?"none":"";
      if(u==null)return;
      const p=S.pitchPos(ab,u), scale=1/(1+Math.max(0,p.y-1.2)*.09);
      const x=130+p.x*scale*43/S.ZONE.hw, y=153-(p.z-S.ZONE.bot)*scale*108/(S.ZONE.top-S.ZONE.bot);
      dot.setAttribute("cx",Math.max(9,Math.min(251,x)));
      dot.setAttribute("cy",Math.max(9,Math.min(194,y)));
      dot.setAttribute("r",3+5*scale);
    }
    function select(){
      wait(); tries=0; scores=[];
      ab=pitches[pick.selectedIndex].ab;
      flight=S.flightTime(ab.pitch)*1000;
      go.disabled=false; go.textContent="Start · 3 tries";
      note.textContent=where(ab.pitch)+" · "+(S.isStrike(ab.pitch)?"In the zone":"Outside")+" · "+(ab.bh==="L"?"Left-handed batter":"Right-handed batter");
      plot(1);
    }
    function finish(dt){
      wait(); plot(1); tries++;
      const input=pitches[pick.selectedIndex].inp;
      const adjusted=dt==null?null:Math.round((dt-(store.lag||0))*(store.rookie?ROOKIE:1));
      const timing=adjusted==null?"No swing":S.timingWord(adjusted,matchMedia("(pointer: coarse)").matches,S.winFactor(input,ab.pitch.t,ab));
      scores.push(timing==="On time");
      note.textContent=timing+(adjusted==null?"":" · "+Math.abs(adjusted)+" ms "+(adjusted<0?"early":adjusted>0?"late":""))+" · "+scores.filter(Boolean).length+" of "+tries+" on time";
      go.disabled=tries===3;
      go.textContent=tries===3?"Drill complete":"Start · "+(3-tries)+" left";
    }
    function tick(now){
      if(!dialog.open||release==null)return;
      const u=(now-release)/flight;
      if(now>release+flight+240)return finish(null);
      if(u>=0)plot(Math.min(1,u));
      frame=requestAnimationFrame(tick);
    }
    go.onclick=()=>{
      if(release!=null)return finish(performance.now()-release-flight);
      release=performance.now()+850;
      note.textContent="Get ready… Swing as the ball reaches the plate.";
      plot(null); go.textContent="Swing"; frame=requestAnimationFrame(tick);
    };
    pick.replaceChildren(...pitches.map(({ab,res},i)=>new Option((i+1)+" · "+S.PITCHES[ab.pitch.t].short+" "+ab.pitch.mph+" mph · "+res.label,i)));
    pick.selectedIndex=pitches.length-1;
    function suspend(){
      if(!document.hidden||release==null)return;
      wait();plot(1);go.textContent="Resume · "+(3-tries)+" left";
      note.textContent="Paused · This attempt did not count.";
    }
    document.addEventListener("visibilitychange",suspend);
    pick.onchange=select;
    dialog.onclose=()=>{wait();document.removeEventListener("visibilitychange",suspend);};
    select(); dialog.showModal();
  }
  function pitchReview(log) {
    const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
    const pitches = log.filter(e => e.ab?.pitch && !e.ab.top);
    $("pitchReview").hidden = !pitches.length;
    $("pitchReview").open = false;
    if (!pitches.length) return;
    const swings = pitches.filter(e => e.inp.action === "swing");
    const chases = swings.filter(e => !S.isStrike(e.ab.pitch)).length;
    const dots = pitches.map(({ab,inp,res},i) => {
      const x = clamp(105+ab.pitch.x*43*(ab.bh==="L"?-1:1),8,202), y = clamp(151-ab.pitch.z*108,8,186);
      const col = res.hit ? "#87f7b5" : inp.action === "take" ? "#accfff" : "#ffc763";
      return `<circle cx="${x}" cy="${y}" r="5" fill="${col}" stroke="#101827"><title>${i+1} · ${esc(S.PITCHES[ab.pitch.t]?.name || "Pitch")}</title></circle>`;
    }).join("");
    $("pitchMap").innerHTML = `<svg viewBox="0 0 210 194" width="210" role="img" aria-label="Pitch locations from the batter’s view"><rect x="62" y="43" width="86" height="108" fill="#ffffff0c" stroke="white"/><path d="M62 79h86M62 115h86M91 43v108M119 43v108" stroke="#ffffff3c"/>${dots}</svg><p>${pitches.length} ${pitches.length === 1 ? "pitch" : "pitches"} · ${swings.length} ${swings.length === 1 ? "swing" : "swings"} · ${chases} outside the zone</p><small>Green hits · Blue takes · Gold other swings</small>
      <p>${swings.length?Math.round(100*chases/swings.length)+"% of swings chased a ball":"No swings"} · ${pitches.filter(e=>e.inp.action==="take"&&S.isStrike(e.ab.pitch)).length} strikes taken</p>
      <button class="dg-btn" type="button">Practice a pitch</button>`;
    $("pitchMap").querySelector("button").onclick=()=>pitchLab(pitches);
  }
  function showDay() {
    const go = () => {
      $("lbPost").hidden = $("lbDone").hidden = true;
      setPhase("idle"); cur = null; clearTimeout(autoT); hold(); $("aim").style.opacity = $("ring").style.opacity = 0;
      $("dsRecap").hidden=true; $("dsDownload").onclick=null;
      $("dsFeature").hidden=true;
      $("dsFeature").replaceChildren();
      $("reel").hidden=$("teamPitching").hidden=$("stars").hidden=$("spray").hidden=true;
      pitchReview(isDerby() || game.mode === "tutorial" ? [] : game.log);
      if (isDerby()) return derbyFinal();
      const tut = game.mode === "tutorial";
      const log = tut ? [] : game.log, sum = tut ? null : summary(log, game.day && game.day.done ? endOf(game.day) : game.gs.end);
      const inns = isInn(), prac = inns || game.mode === "practice";
      if (tut) $("dTitle").textContent = "Tutorial complete";
      else if (inns) {
        if (!game.counted) countInnings(sum.end === "win");
        const r = innRec(); $("dTitle").textContent = `Three innings · your record ${r.w}-${r.l}`;
      }
      else if (prac) {
        if (!game.counted) { game.counted = true; practiceRun.played++; if (sum.end === "win") practiceRun.won++; }
        $("dTitle").textContent = `Practice · ${practiceRun.won} of ${practiceRun.played} jam${practiceRun.played === 1 ? "" : "s"} won this visit · not saved`;
      }

      $("dScore").textContent = "0";
      $("dAvg").textContent = tut ? "You're ready for practice." : inns ? (game.gs.skippedBottom ? "Ahead after the top half. No need to bat." : `At ${S.parks.byId[game.sc.park].name}.`) : `${jamOf(game.day, game.sc).title.replace(/(\d)-(\d)/g, "$1\u2060-\u2060$2")}.`;
      const end = $("dEnding"); end.textContent = tut ? "Graduated" : inns ? inningsLine(game.gs) : resultLine(sum); end.className = tut || sum.end === "win" ? "is-hr" : sum.end === "tie" ? "is-2b" : "";
      $("dRank").textContent = tut ? "Rookie" : sum.rank; $("dRank").hidden = inns;
      $("dBox").hidden = true; if (inns) lineScore($("dBox"), game.gs);
      const pas = paOf(log);
      $("dEmoji").innerHTML = pas.map((pa, i) => `<span style="animation-delay:${0.5 + i * 0.12}s">${pa.map((e) => S.emoji(e.res)).join("")}</span>`).join(" ");
      $("dEmoji").setAttribute("aria-label", pas.map((pa, i) => `Batter ${i + 1}: ${pa[pa.length - 1].res.banner}`).join(", "));
      $("breakdown").firstElementChild.textContent = inns ? "Your at-bats" : "At-bats & points";
      $("dEmoji").setAttribute("role", "img");
      $("dKey").hidden = $("dEmoji").hidden = tut || inns; // a whole game's squares fill the card: the line score says it better
      $("dKey").innerHTML = S.EMOJI_KEY.map(([e, w]) => `<span>${e} ${w}</span>`).join(" · "); // each square stays with its word

      const pk = inns && game.sc.park, stamp = pk && sum.end === "win" && innRec().parks[pk]?.[0] === 1 && stamps()[pk] === true;
      $("dStamp").hidden = !stamp; if (stamp) $("dStamp").innerHTML = `New passport stamp: <b>${esc(S.parks.byId[pk].name)}</b>`;
      if(inns){
        const gs=game.gs, G=report().potg;
        const o=oppNow(), series=store.book?.opp?.[o.id], panel=$("dsFeature");
        const moment=report().plays.reduce((best,p)=>!best||p.weight>best.weight?p:best,null);
        panel.hidden=false;
        panel.innerHTML=`<b>${esc(o.name)} · ${series?series.w+"–"+series.l+" all time":"Matchup"}</b>
          ${series?.form?.length>1?`<small>Recent results · ${esc(series.form.split("").join(" "))}</small>`:""}
          ${moment?`<p>${moment.half==="top"?"Top":"Bottom"} ${moment.inning} · ${esc(moment.text)} · ${esc(moment.why)}</p>`:""}
          <button type="button" class="dg-btn" id="runItBack">Rematch at ${esc(S.parks.byId[game.sc.park].name)}</button>`;
        driveReel(panel,game.log.filter(e=>!e.ab.top&&e.res.kind==="HR").map(({ab,res})=>({
          angle:res.spray*(ab.bh==="L"?-1:1),feet:res.dist,hr:true,ev:res.ev,la:res.la,height:res.dist*Math.tan(Math.min(60,res.la)*Math.PI/180)/3.2
        })),game.sc.park);
        $("runItBack").onclick=()=>startInnings(game.sc.park,o.id);
        const gc=G && (G.side==="us" ? myTeam() : o);
        $("stars").dataset.caption=G ? "Player of the Game · "+G.name+" ("+G.team+")" : ""; // for the picture you can save
        $("stars").innerHTML=G && self.DingersMatchday ? DingersMatchday.starCard(G,{id:gc.id,name:gc.name,color:gc.a,second:gc.b}) : "";
        $("teamPitching").textContent=(game.bat?"Simulated pitching":"Your pitching")+" · "+gs.tn+(gs.tn===1?" pitch":" pitches")+" · "+gs.tally.h+" H · "+gs.tally.bb+" BB · "+gs.tally.k+" K";
      }
      if(inns && !game.bat) {
        const outs=report().pitching.outs;
        $("teamPitching").textContent+=" · "+Math.floor(outs/3)+"."+outs%3+" IP";
        const notes=presentation.pitchingNotes(game.log);
        if(notes) $("teamPitching").textContent+=" · "+notes;
      }
      $("stars").hidden=!inns || !$("stars").textContent;
      $("teamPitching").hidden=!inns;
      if (inns && game.stop) { $("dStamp").hidden = false; $("dStamp").innerHTML = game.stop >= S.parks.PARKS.length ? "<b>Road trip complete.</b> You've won in all eight parks." : `Road trip: <b>${game.stop} of ${S.parks.PARKS.length}</b> parks won`; }
      const PART = [["hits", "Hits"], ["runs", "Runs"], ["hard", "Hard-hit"], ["walk", "Walks"], ["prod", "Productive outs"], ["foul", "Two-strike fouls"], ["read", "Read it"], ["smart", "Smart swings"], ["win", "Win"], ["tie", "Tie"], ["other", "Other"]];
      const parts = {}; for (const e of log) { const p = S.ptsParts(e.res, e.pts); for (const q in p) parts[q] = (parts[q] || 0) + p[q]; }
      $("dParts").hidden = tut || inns; $("dParts").innerHTML = tut ? "" : '<span class="dg-sr">Where your points came from: </span>' + (PART.filter(([q]) => parts[q]).map(([q, w]) => `<span><b>${parts[q]}</b> ${w}</span>`).join("") || "<span>No points this time</span>");
      $("dRival").hidden = true;

      $("dLine").textContent = tut ? "" : `${sum.hits} hit${sum.hits === 1 ? "" : "s"} · ${sum.hr} homer${sum.hr === 1 ? "" : "s"} · ${sum.runs} run${sum.runs === 1 ? "" : "s"} · ${sum.pitches} pitch${sum.pitches === 1 ? "" : "es"}`;
      if (inns) $("dLine").textContent = `At bat: ${sum.hits} hit${sum.hits === 1 ? "" : "s"}, ${sum.hr} homer${sum.hr === 1 ? "" : "s"}`;
      $("dLike").textContent = tut ? "Trail colors, timing and aim: that's the whole game. Try a practice at-bat." : inns ? report().recap.short : like(sum);
      $("more").hidden = true; if (inns) recapMore(report(), game.bookNews);
      $("dPro").textContent = tut ? "" : proLike(sum.pts); $("dPro").hidden = tut || inns;
      $("breakdown").open = false;
      $("recapCoach").hidden = $("breakdown").hidden = tut;
      if (!tut && pas.length) {
        const pair = log.filter(e => e.inp.action === "swing").slice(-2);
        const repeat = pair.length === 2 && pair.every(e => ["SW", "K"].includes(e.res.kind)
          && Math.abs(e.inp.dt) >= 75 && Math.sign(e.inp.dt) === Math.sign(pair[0].inp.dt));
        $("dTip").innerHTML = repeat
          ? `Your last two swings were ${pair[0].inp.dt < 0 ? "early" : "late"}. Try three taps on the line without changing your settings.`
          : game.gs && game.gs.skippedBottom ? "You got the last three outs <b>from the mound</b>." : tipFor(pas[pas.length - 1]);
        $("timingDrill").hidden = !repeat;
        $("practiceAgain").hidden = prac;
      }
      $("dLadder").hidden = tut || inns; if (!tut && !inns) { $("dLadderList").innerHTML = proLadder(sum.pts); $("dLadder").open = false; }
      $("dAbs").innerHTML = pas.map((pa, i) => { const r = pa[pa.length - 1].res, tie = tieOf(pa), p = pa.reduce((a, e) => a + e.pts, 0) - tie; return `<li style="animation-delay:${0.2 + i * 0.07}s"><span class="n">${i + 1}</span><span class="w"><span class="e" aria-hidden="true">${pa.map((e) => S.emoji(e.res)).join("")}</span>${esc(r.banner)}<small>${esc(r.label)}${r.dist ? `, ${r.dist} ft` : ""}</small></span><span class="p">${p}</span></li>${tie ? `<li class="is-tie" style="animation-delay:${0.27 + i * 0.07}s"><span class="n" aria-hidden="true">=</span><span class="w">Tied it up<small>Bonus for sending it to extra innings</small></span><span class="p">${tie}</span></li>` : ""}`; }).join("");

      $("shareBtn").textContent = tut ? "Start practice" : inns ? (sum.end === "win" ? `Next: ${S.parks.byId[nextStop()].name}` : "Play again") : "New practice game";
      $("shareBtn").dataset.text = "";
      $("shareMsg").textContent = "";
      $("dStatsBtn").hidden = tut || prac;
      $("copyBtn").hidden = tut || prac; $("copyBtn").dataset.text = $("shareBtn").dataset.text; $("copyBtn").textContent = "Copy";
      document.querySelector(".dg-day-btns").classList.toggle("has-copy", !(tut || prac));
      show("day"); $("dots").innerHTML = "";
      if(inns) { highlightReel(log); resultCard(false,sum); }
      if (inns) $("dScore").textContent = `${game.gs.us}-${game.gs.them}`; // a whole game is about the score, not the points
      else if (!tut) countTo($("dScore"), sum.pts, 1400); else $("dScore").textContent = "4/4";
      $("dScore").nextElementSibling.textContent = tut ? " lessons" : inns ? " final" : "pts";
      document.querySelector(".dg-day-btns").classList.toggle("is-tut", tut); document.querySelector(".dg-day-btns").classList.toggle("is-two", !tut && prac);
      $("ptsNum").textContent = tut ? 0 : sum.pts;
      if (stage) {
        stage.board({ big: tut ? "GRADUATED" : inns ? (report().facts.walkoff?"WALK-OFF":sum.end === "win" ? "YOU WIN" : "YOU LOSE") : sum.headline.toUpperCase(), sub: tut ? "TUTORIAL" : inns ? `FINAL ${game.gs.us}-${game.gs.them}` : `${sum.pts} PTS · ${sum.rank.toUpperCase()}` });
        if ((tut || sum.end === "win") && !reduceMQ.matches) { stage.fireworks(); SND.play("boom"); SND.play("roar", !tut); }
        else SND.play(sum && sum.end === "lose" ? "groan" : "roar", false);
      }
      $("day").focus({ preventScroll: true });
      say(`${$("dTitle").textContent}. ${tut ? "Tutorial complete." : inns ? `${inningsLine(game.gs)}, ${game.gs.us} to ${game.gs.them}.` : `${resultLine(sum)}. ${sum.pts} point${sum.pts === 1 ? "" : "s"}. ${sum.rank}.`}`);
    };
    if (app.dataset.screen === "play") wipe("Final", game.mode === "tutorial" ? "Tutorial" : modeName(), go);
    else go();
  }
  async function share() {
    if (game && game.mode === "tutorial") return startPractice();
    if (game && game.mode === "practice") return startPractice();
    if (isInn()) return startInnings(game.gs.end === "win" ? nextStop() : game.sc.park);
    if (isDerby() && matchKey === game.key) return startDerby(null, matchKey); // a friend's round: another go at the same one
    if (isDerby()) return startDerby(derbyDate(game.key) ? null : game.sc.park);
    const text = $("shareBtn").dataset.text, msg = $("shareMsg");
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    msg.textContent = (await copy(text)) ? "Copied to the clipboard. Paste it anywhere." : text; // can't copy here: show it instead
  }

  /* ---------- stats dialog ---------- */
  // the ballpark passport: a stamp for every park you've walked it off in, worked out from the saved days
  function stamps() {
    const got = {};
    for (const k of Object.keys(store.days).sort()) { const d = store.days[k]; if (d && d.done && endOf(d) === "win") { const p = S.challenge(k).park; if (p && !got[p]) got[p] = k; } }
    for (const [id, record] of Object.entries(innRec().parks)) if (record[0] && !got[id]) got[id] = true;
    return got;
  }
  // the park's own outline
  let parkN = 0;
  function parkShape(id) {
    let d = "M30 50"; for (let a = -45; a <= 45; a += 5) { const r = 10 + (S.parks.wall(id, a) - 300) * 0.24, t = (a * Math.PI) / 180; d += `L${(30 + Math.sin(t) * r).toFixed(1)} ${(50 - Math.cos(t) * r).toFixed(1)}`; }
    // seen from above: the grass in mown stripes, the warning track, the dirt infield, and the wall drawn as tall as it is
    const wall = []; for (let a = -45; a < 45; a += 5) { const at = (b) => { const r = 10 + (S.parks.wall(id, b) - 300) * 0.24, t = (b * Math.PI) / 180; return `${(30 + Math.sin(t) * r).toFixed(1)} ${(50 - Math.cos(t) * r).toFixed(1)}`; }; wall.push(`<path d="M${at(a)}L${at(a + 5)}" stroke-width="${(1.2 + S.parks.height(id, a + 2.5) * 0.09).toFixed(1)}"/>`); }
    const wet = (S.parks.byId[id].scenery.find((x) => x.kind === "water") || null), cid = `pk${++parkN}`, xy = (a, r) => { const t = (a * Math.PI) / 180; return `${(30 + Math.sin(t) * r).toFixed(1)} ${(50 - Math.cos(t) * r).toFixed(1)}`; };
    return `<svg viewBox="4 11 52 42" aria-hidden="true"><clipPath id="${cid}"><path d="${d}Z"/></clipPath>${wet ? `<path class="wet" d="M${xy(wet.from, 34)}L${xy(wet.from, 60)}L${xy((wet.from + wet.to) / 2, 74)}L${xy(wet.to, 60)}L${xy(wet.to, 34)}Z"/>` : ""}<path class="gr" d="${d}Z"/><g clip-path="url(#${cid})"><g class="mow">${[6, 18, 30, 42, 54].map((x) => `<path d="M${x} 0v56"/>`).join("")}</g><path class="trk" d="${d}Z"/><circle class="dirt" cx="30" cy="43" r="9.5"/><path class="inf" d="M30 49l5.6-5.6-5.6-5.6-5.6 5.6Z"/></g><g class="wl">${wall.join("")}</g></svg>`;
  }
  function renderPassport() {
    const PK = S.parks, got = stamps(), top = innRec().highs || {}, n = Object.keys(got).length;
    $("passN").textContent = `${n} of ${PK.PARKS.length}`;
    $("passport").innerHTML = PK.PARKS.map((p) => {
      const k = got[p.id], f = typeof k === "string" ? fromKey(k) : null;
      return `<li class="${k ? "is-got" : ""}">${parkShape(p.id)}<b>${esc(p.name)}</b><span>${f ? `${MON[f.getMonth()]} ${f.getDate()}` : k ? "Won" : "No win yet"}</span>${p.id in top ? `<span class="pts">Best ${top[p.id]} run${top[p.id] === 1 ? "" : "s"}</span>` : ""}</li>`;
    }).join("");
  }
  function openStats() {
    const r = innRec();
    const cells = [["Wins",r.w],["Losses",r.l],["Road trips",r.trips],["Derby best",store.derby?.best || 0],["Longest HR",store.derby?.far ? store.derby.far + " ft" : "—"],["Stamps",Object.keys(stamps()).length]];
    $("statsGrid").innerHTML = cells.map(([n,v]) => `<div><b>${v}</b><span>${n}</span></div>`).join("");
    renderPassport(); lagShow();
    const top=(store.rounds||[]).filter(r=>r.far).sort((a,b)=>b.far-a.far).slice(0,5);
    $("history").textContent=top.length?top.map(r=>r.date+" · "+(S.parks.byId[r.park]?.name||"Derby")+" · "+r.far+" ft").join("\n"):"Hit one out in a Derby and your longest homers land here.";
    $("ranks").textContent=(store.ranks||[]).slice(0,5).map(r=>r.date+" · #"+r.rank+" at posting · "+r.best+" pts").join("\n");
    // open at the top: showModal focuses the first live control, which is the Tap delay slider near the bottom
    $("statsDlg").showModal(); $("statsH").focus({ preventScroll: true }); $("statsDlg").scrollTop = 0;
  }
  // tap timing: a manual offset, or measured from 8 taps on a ball reaching a line
  function displaySettings() {
    for (const id of ["camera", "graphics", "guide", "replayView", "pregame"]) {
      const el = $(id);
      el.value = store[id] || el.options[0].value;
      el.disabled = !stage && id !== "guide";
    }
    $("steady").checked = !!store.steady;
    $("graphicsNote").textContent = stage ? "Graphics and camera settings are saved on this device." : "2D field active. Camera and graphics controls require WebGL.";
    document.documentElement.dataset.guide = $("guide").value;
    document.documentElement.classList.toggle("steady", !!store.steady);
  }
  for (const id of ["camera", "graphics", "guide", "replayView", "pregame", "steady"]) {
    $(id).onchange = e => {
      store[id] = id === "steady" ? e.target.checked : e.target.value;
      save(); displaySettings();
    };
  }
  displaySettings();
  $("rookieIn").addEventListener("change", (e) => { store.rookie = !!e.target.checked; save(); });
  function lagShow() { $("shortReplay").checked = !!store.shortReplay; $("autoReplay").disabled = !!store.shortReplay; $("autoReplay").checked = !store.shortReplay && store.autoReplay !== false; $("rookieIn").checked = !!store.rookie; $("lagIn").value = store.lag || 0; $("lagOut").textContent = `${store.lag > 0 ? "+" : ""}${store.lag || 0} ms`; }
  $("lagIn").addEventListener("input", (e) => { store.lag = Math.max(-100, Math.min(100, Math.round(+e.target.value / 5) * 5)); save(); lagShow(); });
  let lagRun = null;
  for (const button of [$("lagCal"), $("drillStart")]) button.addEventListener("click", () => {
    const drill = button.id === "drillStart";
    const box = $("lagTest"), dot = $("lagDot"), N = drill ? 3 : 8, GO = 900, GAP = 1300, t0 = performance.now() + 600, taps = [];
    box.hidden = false; $("drillStart").disabled = $("lagCal").disabled = true; box.scrollIntoView({ block: "nearest" }); $("lagMsg").textContent = "Tap anywhere in this box the moment the ball reaches the line.";
    const arrive = (i) => t0 + i * GAP + GO;
    const onTap = (e) => {
      e.preventDefault();
      const t = stampOf(e), index = Math.round((t - arrive(0)) / GAP);
      const best = t - arrive(index);
      if (index < 0 || index >= N || Math.abs(best) >= 350) return;
      if (drill) {
        if (taps[index] != null) return;
        taps[index] = best;
        $("lagMsg").textContent = `${index + 1}/3 · ${Math.abs(Math.round(best))} ms ${best < 0 ? "early" : "late"}`;
      } else taps.push(best);
    };
    box.addEventListener("pointerdown", onTap);
    const step = (now) => {
      const i = Math.floor((now - t0) / GAP), u = (now - t0 - i * GAP) / GO;
      dot.style.left = `${Math.max(0, Math.min(1.05, now < t0 ? 0 : u)) * 80}%`; dot.style.opacity = now < t0 || u > 1.15 ? 0 : 1;
      if (now < arrive(N - 1) + 500) { lagRun = requestAnimationFrame(step); return; }
      box.removeEventListener("pointerdown", onTap); $("drillStart").disabled = $("lagCal").disabled = false; lagRun = null;
      if (drill) {
        const hits = taps.filter(Number.isFinite);
        $("lagMsg").textContent = hits.length ? `${hits.length}/3 taps · Mean error ${Math.round(hits.reduce((n,t) => n + Math.abs(t), 0) / hits.length)} ms. Settings unchanged.` : "No taps recorded. Try again.";
        return;
      }
      if (taps.length < 5) { $("lagMsg").textContent = `Only ${taps.length} taps counted. Try again, tapping as the ball meets the line.`; return; }
      const m = taps.sort((a, b) => a - b)[taps.length >> 1];
      store.lag = Math.max(-100, Math.min(100, Math.round(m / 5) * 5)); save(); lagShow();
      $("lagMsg").textContent = `Your taps land ${Math.abs(Math.round(m))} ms ${m >= 0 ? "late" : "early"} on average. Set to ${store.lag > 0 ? "+" : ""}${store.lag} ms.`;
    };
    if (lagRun) cancelAnimationFrame(lagRun);
    lagRun = requestAnimationFrame(step);
  });

  /* ---------- live region ---------- */
  let sayT = 0; const sayQ = [];
  function say(t) { // messages that come together are read together, instead of the last one wiping out the others
    if (!t) return; if (!sayQ.includes(t)) sayQ.push(t); if (sayT) return;
    $("live").textContent = ""; sayT = setTimeout(() => { sayT = 0; $("live").textContent = sayQ.splice(0).join(" "); }, 60);
  }

  /* ---------- wiring ---------- */
  $("tutBtn").addEventListener("click", () => { $("howDlg").close(); startTutorial(); });
  $("practiceAgain").onclick = () => startPractice();
  $("timingDrill").onclick = () => { openSettings(); $("drillStart").focus(); };
  $("shortReplay").onchange = e => { store.shortReplay = e.target.checked; save(); lagShow(); };
  $("autoReplay").onchange = e => { store.autoReplay = e.target.checked; save(); };
  $("freeBtn").addEventListener("click", () => { $("training").returnValue = ""; $("training").showModal(); });
  $("innBtn").addEventListener("click", () => { renderInnDlg(); $("innDlg").showModal(); $("innH").focus({ preventScroll: true }); $("innDlg").scrollTop = 0; });
  $("innPlay").addEventListener("click", (e) => { $("innDlg").close(); startInnings(e.currentTarget.dataset.park); });
  $("innParks").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { $("innDlg").close(); startInnings(b.dataset.park); } });
  for (const b of [$("batBoth"), $("batOnly")]) b.addEventListener("click", () => { store.batOnly = b.id === "batOnly"; save(); renderInnDlg(); });
  $("derbyBtn").addEventListener("click", openDerby);
  $("matchDerby").onclick = () => { $("derbyDlg").close(); startDerby(null, matchKey); };
  $("dkPlay").addEventListener("click", () => { if (derbyShown !== today()) return openDerby(); $("derbyDlg").close(); startDerby(); }); // the day just changed: show its park before playing it
  $("dkParks").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { $("derbyDlg").close(); startDerby(b.dataset.park); } });
  $("lbRetry").addEventListener("click",loadBoard);
  $("lbWeek").onclick=()=>{boardTab="week";renderBoard();};
  $("lbMonth").onclick=()=>{boardTab="month";renderBoard();};
  $("lbToday").addEventListener("click", () => { boardTab = "today"; renderBoard(); });
  $("lbAll").addEventListener("click", () => { boardTab = "all"; renderBoard(); });
  $("lbPost").addEventListener("submit", postScore);
  $("heldInn").addEventListener("click", () => pickUp("innings"));
  $("heldDerby").addEventListener("click", () => pickUp("derby"));
  addEventListener("pagehide", () => { if (game && app.dataset.screen === "play") hold(); });
  $("pTypes").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pickType(b.dataset.t); });
  { let drag = false; const pad = $("pad");
    pad.addEventListener("pointerdown", (e) => { if (e.button > 0 || phase !== "idle") return; e.preventDefault(); drag = true; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } padAt(e); SND.play("click"); });
    pad.addEventListener("pointermove", (e) => { if (drag) padAt(e); });
    for (const n of ["pointerup", "pointercancel"]) pad.addEventListener(n, () => { drag = false; }); }
  $("howBtn").addEventListener("click", () => $("howDlg").showModal());
  function openSettings(){
    lagShow(); $("settingsDlg").showModal(); $("settingsH").focus(); $("settingsDlg").scrollTop=0;
  }
  $("settingsBtn").onclick=openSettings;
  $("statsBtn").addEventListener("click", openStats);
  $("dStatsBtn").addEventListener("click", openStats);
  $("lockerBtn").addEventListener("click", () => openClub("gear"));
  $("clubChip").addEventListener("click", () => openClub("uni"));
  $("clubDone").addEventListener("click", clubDone);
  $("tabUni").addEventListener("click", () => selectTab("uni"));
  $("tabGear").addEventListener("click", () => selectTab("gear"));
  $("tabUni").parentElement.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const g = $("tabUni").getAttribute("aria-selected") === "true"; selectTab(g ? "gear" : "uni"); (g ? $("tabGear") : $("tabUni")).focus();
  });
  $("teams").addEventListener("click", (e) => { const b = e.target.closest(".dg-team"); if (b) pickTeam(b.dataset.id); });
  $("teams").addEventListener("keydown", (e) => {
    const btns = [...$("teams").querySelectorAll(".dg-team")], i = btns.indexOf(document.activeElement); if (i < 0) return;
    const cols = Math.max(1, Math.round($("teams").clientWidth / btns[0].offsetWidth));
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (!d) return;
    e.preventDefault(); const j = Math.max(0, Math.min(btns.length - 1, i + d)); btns[j].focus(); pickTeam(btns[j].dataset.id);
  });
  $("jName").addEventListener("input", jerseyChanged);
  $("jNum").addEventListener("input", jerseyChanged);
  $("homeBtn").addEventListener("click", goHome);
  const arrow = document.querySelector(".dg-back"); // the arrow goes up one step: to this game's menu from inside it, and to Games only from the menu
  arrow.addEventListener("click", (e) => { if (app.dataset.screen === "home" || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); goHome(); });
  new MutationObserver(() => { const home = app.dataset.screen === "home"; arrow.setAttribute("aria-label", home ? "Back to Games on nathanskown.dev" : "Back to the Dingers menu"); arrow.title = home ? "Back to Games" : "Back to the menu"; }).observe(app, { attributes: true, attributeFilter: ["data-screen"] });
  $("dHomeBtn").addEventListener("click", goHome);
  $("shareBtn").addEventListener("click", share);
  $("dLadder").addEventListener("toggle", () => { // open on your rung
    const me = $("dLadderList").querySelector(".is-you"), ol = $("dLadderList");
    if ($("dLadder").open && me) ol.scrollTop = me.offsetTop - ol.offsetTop - ol.clientHeight / 2 + me.clientHeight / 2;
  });
  $("copyBtn").addEventListener("click", async () => {
    if (isDerby()) return shareDerby();
    if (isInn()) return shareInnings();
    const b = $("copyBtn"), text = b.dataset.text, msg = $("shareMsg");
    if (await copy(text)) { b.textContent = "Copied"; msg.textContent = "Streak and result copied. Paste it anywhere."; }
    else msg.textContent = text; // can't copy here: show it, so it can be copied by hand
    setTimeout(() => { b.textContent = "Copy"; }, 2000);
  });
  // Pitch with the briefing or a lesson card still up: that's a "got it" too, so put the card away and pitch
  $("pitchBtn").addEventListener("click", (e) => (phase === "idle" ? (!$("coach").hidden && coachGo(), throwPitch()) : swing(stampOf(e), true, null)));
  // on a phone the big Swing button swings the moment your finger lands, like a tap on the field
  $("pitchBtn").addEventListener("pointerdown", (e) => {
    if ((phase === "flight" || (phase === "windup" && cur && cur.top)) && (e.pointerType === "touch" || e.pointerType === "pen")) { e.preventDefault(); swing(stampOf(e), true, null); }
  });
  $("repAngle").onclick=()=>{
    if(!cur?.rep||!stage)return;
    const views=["side","first","third","dugout","high","reverse"];
    const rep=cur.rep;
    rep.angle=views[(views.indexOf(rep.angle||store.replayView||"side")+1)%views.length];
    rep.t0=clock;
    stage.shot("replay");
    $("replay").firstElementChild.textContent=rep.angle.toUpperCase();
  };
  $("repSkip").addEventListener("click", skipCut);
  $("nextBtn").addEventListener("click", () => next());
  $("rSim").addEventListener("click", () => next("sim"));
  $("rHub").addEventListener("click", () => next("hub"));
  $("filmBtn").addEventListener("click", film);
  $("resumeBtn").addEventListener("click", resume);
  $("coachGo").addEventListener("click", coachGo);
  $("coachBody").addEventListener("scroll", coachMore, { passive: true }); $("coachBody").addEventListener("toggle", coachMore, true); addEventListener("resize", coachMore);
  $("soundBtn").addEventListener("click", () => {
    store.sound = !SND.on; save(); SND.set(store.sound); if (store.sound) SND.unlock();
    $("soundBtn").setAttribute("aria-pressed", String(store.sound)); $("soundBtn").setAttribute("aria-label", store.sound ? "Sound on" : "Sound off");
  });
  document.querySelectorAll(".dg-ap").forEach((b) => b.addEventListener("click", () => pickSit(b.dataset.sit)));
  document.querySelectorAll(".dg-swb").forEach((b) => b.addEventListener("click", () => pickSwing(b.dataset.swing)));
  $("lockerList").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-k]"); if (!b || b.disabled) return;
    store.gear[b.dataset.k] = b.dataset.id; save();
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    SND.play("click"); cast(null, today());
    if (!stage) $("lockerArt").innerHTML = lockerArt();
  });
  // the field: one tap swings, aimed where you tap. pointerdown is the earliest, most honest moment
  $("field").addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    if (phase === "windup" && cur && cur.top) { e.preventDefault(); letGo(stampOf(e)); }
    else if (phase === "flight") { e.preventDefault(); swing(stampOf(e), e.pointerType === "touch" || e.pointerType === "pen", aimOf(e)); }
    else if (phase === "idle" && cur && cur.intro) { e.preventDefault(); endIntro(); }
    else if (phase === "idle" && $("coach").hidden && app.dataset.screen === "play") { if (stage && stage.shotState && ["walkup", "opener"].includes(stage.shotState.name)) { $("broadcast").hidden = true; stage.shot("plate"); } nudge(); }
  });
  $("field").addEventListener("click", (e) => e.preventDefault());
  // tapping the field before the pitch points you at the Pitch button
  function nudge() { const b = $("pitchBtn"); b.classList.remove("is-nudge"); void b.offsetWidth; b.classList.add("is-nudge"); }
  // the first tap or key starts the audio (browsers require a gesture)
  addEventListener("pointerdown", () => { if (store.sound) SND.unlock(); }, { capture: true });
  addEventListener("keydown", () => { if (store.sound) SND.unlock(); }, { capture: true });
  // mouse clicks shouldn't leave focus on a button (Space would press it again instead of pitching)
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("button"); if (b && e.detail > 0 && b.id !== "field" && !b.closest(".dg-house")) b.blur(); });

  let leaving = false, noteT = 0;
  const midPitch = (p) => p === "windup" || p === "flight" || p === "after";
  function goHome() {
    window.NSKNClips?.stop();
    const note = (t) => { $("homeNote").textContent = t; $("homeNote").hidden = false; say(t); };
    if (paused) { clearTimeout(noteT); noteT = setTimeout(() => { if (!leaving) $("homeNote").hidden = true; }, 3000); return note("Resume first, then tap Dingers to go home"); }
    if (!isDerby() && midPitch(phase)) { leaving = true; return note("Going home after this pitch"); } // finish the pitch first (the derby's pitches never stop coming)
    leaving = false; $("homeNote").hidden = true;
    cancelAnimationFrame(filmT); clearTimeout(autoT);
    if (app.dataset.screen !== "home") hold();
    look = null; castKey = "";
    dropCrack(); cur = null; setPhase("idle"); $("ptsLbl").textContent = "PTS"; $("aim").style.opacity = $("ring").style.opacity = 0; $("coach").hidden = true; $("result").hidden = true; $("broadcast").hidden = true;
    show("home"); renderHome();
    $("careerBtn").focus({ preventScroll: true });
  }

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const scr = app.dataset.screen;
    const onBtn = document.activeElement && document.activeElement.tagName === "BUTTON" && document.activeElement.id !== "field";
    const go = k === " " || k === "Enter";
    if (scr !== "play" || !cur) return;
    if (e.repeat) { if (go) e.preventDefault(); return; }
    if (!$("coach").hidden) { if (go && !onBtn) { e.preventDefault(); coachGo(); } return; }
    if (paused) { if (go) { e.preventDefault(); resume(); } return; }
    if (phase === "windup" || phase === "flight") { if (go) { e.preventDefault(); swing(stampOf(e), false, null); } return; }
    if (phase === "after" && (cur.rep || cur.canSkip)) { if (go) { e.preventDefault(); skipCut(); } return; }
    if (phase === "idle" && cur.top) {
      const a = game.aim, mv = { ArrowLeft: [0.2, 0], ArrowRight: [-0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
      if (mv) { e.preventDefault(); setAim(a.x + mv[0], a.z + mv[1]); }
      else if (/^[1-4]$/.test(k)) { e.preventDefault(); pickType(game.sc.arm.pitches[k - 1]); }
      else if (go && (!onBtn || document.activeElement === $("pitchBtn"))) { e.preventDefault(); throwPitch(); }
      return;
    }
    if (phase === "idle" && cur.derby) { if (go && (!onBtn || document.activeElement === $("pitchBtn"))) { e.preventDefault(); throwPitch(); } return; }
    if (phase === "idle") {
      const s = { 1: "", 2: "fb", 3: "os" }[k];
      if (s != null) { e.preventDefault(); pickSit(s); }
      else if (k === "p") pickSwing("power");
      else if (k === "c") pickSwing("contact");
      else if (k === "l") pickSwing("lift");
      else if (go && (!onBtn || document.activeElement === $("pitchBtn"))) { e.preventDefault(); throwPitch(); }
      return;
    }
    if (phase === "result" && !$("result").hidden) {
      if (k === "r") { e.preventDefault(); film(); }
      else if (go && (!onBtn || document.activeElement === $("nextBtn") || document.activeElement === $("result"))) { e.preventDefault(); next(); }
    }
  });

  // trail legend (desktop panel and How to play)
  function trailKey() {
    const rows = Object.entries(S.PITCHES);
    $("trailKey").innerHTML = rows.map(([code, p]) => `<span><i data-pitch="${code}" style="color:${p.trail}" aria-hidden="true"></i>${p.short}</span>`).join("");
    $("howTrails").innerHTML = rows.map(([code, p]) => `<li><i data-pitch="${code}" style="color:${p.trail}" aria-hidden="true"></i><b>${p.name}</b>: ${p.look}${p.fam === "fb" ? " (fastball family)" : " (off-speed)"}</li>`).join("");
  }

  addEventListener("resize", () => { if (phase === "result") film(); });

  /* ---------- when something goes wrong ---------- */
  // After an error, look again a few seconds later. If the pitch it hit never finished, offer a reload instead of a dead screen
  let watching = 0;
  function trouble() {
    if (watching) return;
    const was = cur, ph = phase;
    watching = setTimeout(() => {
      watching = 0;
      if (cur === was && phase === ph && !paused && !document.hidden && app.dataset.screen === "play" && ["windup", "flight", "after"].includes(ph)) $("crash").hidden = false;
    }, 9000);
  }
  addEventListener("error", (e) => { if (e.message) trouble(); });
  addEventListener("unhandledrejection", trouble);
  $("crashGo").onclick = () => location.reload();
  // another tab finished a game: show it here too
  addEventListener("storage", (e) => { if (e.key === "dingers.v2" && sync() && app.dataset.screen === "home") { stats(); renderHome(); } });

  /* ---------- boot ---------- */
  SND.set(store.sound);
  $("soundBtn").setAttribute("aria-pressed", String(!!store.sound)); $("soundBtn").setAttribute("aria-label", store.sound ? "Sound on" : "Sound off");
  applyTeam(); trailKey(); stats();
  show("home");
  // Paint the menu before allocating WebGL resources. Early input and deep links
  // must still have a renderer before any gameplay handler runs.
  function startPark() {
    if (stage || field) return;
    initPark(); displaySettings(); // the picture settings unlock once the 3D park is up
    if (app.dataset.screen === "home") {
      show("home");
      renderHome();
    }
    requestAnimationFrame(frame);
  }
  if (location.search) startPark();
  else {
    for (const type of ["pointerdown", "keydown", "click"]) {
      window.addEventListener(type, startPark, {capture:true, once:true});
    }
    requestAnimationFrame(() => setTimeout(startPark, 0));
  }
  { const q = new URLSearchParams(location.search), v = q.get("derby");
    try {
      const saved = JSON.parse(localStorage.getItem(inviteSlot));
      if (typeof saved?.key === "string") pendingInvite = dailyInvite(saved.key, saved.score);
    } catch { /* An unreadable invite must not prevent startup. */ }
    if (v == null && !pendingInvite) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(activeInviteSlot));
        if (validRound(saved?.key) && Number.isInteger(saved.score) && saved.score > 0 && saved.score <= 999999) {
          if (!derbyDate(saved.key)) activateInvite(saved.key, saved.score);
          else pendingInvite = dailyInvite(saved.key, saved.score);
        }
      } catch { /* A damaged optional target cannot block the menu. */ }
    }
    if (v != null) {
      const score = /^\d{1,6}$/.test(v) ? +v : 0;
      const key = q.get("round") || "";
      if (q.get("dv") === "1" && validRound(key)) {
        const day = derbyDate(key);
        const invite = dailyInvite(key, score);
        if (invite && day > today()) rememberInvite(invite);
        else if (invite || (!day && score)) matchKey = key;
      }
      q.delete("round"); q.delete("dv");
      if ((!key || matchKey) && score) { activateInvite(matchKey, score); rememberInvite(null); }
      q.delete("derby"); if (!pendingInvite) history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); openDerby();
    } }
  // Career mode (career-ui.js) plays its at-bats through the same screen as every other mode
  self.DingersApp = {
    careerAB(o) { // o: { sc, gs?, log?, label, team, opp, name, num }
      clearTimeout(autoT); cancelAnimationFrame(filmT);
      look = { team: o.team, opp: o.opp, road: !o.sc.home && !o.sc.summer, name: o.name, num: o.num, gear: o.gear, face: o.face, mood: o.mood }; castKey = "";
      game = { mode: "career", key: o.sc.key, sc: o.sc, gs: o.gs || S.newState(o.sc), log: o.log || [], day: null, label: o.label, song: o.song, entered: o.entered };
      setNo(o.label, o.sc.parkName || (o.sc.park && S.parks.byId[o.sc.park] ? S.parks.byId[o.sc.park].name : "")); // Career can name its own field (a college's park)
      $("ptsNum").textContent = "0"; $("dots").innerHTML = "";
      if (field) { field.setDay(o.label.toUpperCase()); field.jersey = String(o.num); }
      if (self.DingersSound && self.DingersSound.crowdSize) self.DingersSound.crowdSize(o.sc.atmos ? o.sc.atmos.crowd : 1);
      show("play"); setupPitch({ first: !o.quick && !o.log?.length, quiet: !!o.log?.length });
    },
    leave() { SND.hush(0.4); if (self.DingersSound && self.DingersSound.crowdSize) self.DingersSound.crowdSize(1); look = null; castKey = ""; clearTimeout(autoT); cancelAnimationFrame(filmT); cur = null; setPhase("idle"); $("coach").hidden = true; $("result").hidden = true; $("broadcast").hidden = true; },
    // the clubhouse: your player, in your uniform and your look, under the locker camera; and the cutscenes' camera
    dress(o) { look = o ? { team: o.team, opp: o.opp, road: !!o.road, name: o.name, num: o.num, gear: o.gear, face: o.face } : null; cast(null, today()); if (stage) stage.shot("locker"); },
    // a play in the field or on the bases (career-live.js): your club takes the field with you in your spot, or you're on base. null puts everyone back
    livePlay(o) {
      if (!stage) return;
      if (!o) { if (liveWas) { castKey = ""; const ab = liveWas; liveWas = null; cast(null, today()); stage.setAB(ab); } return; }
      if (!liveWas) liveWas = stage.ab;
      const field = o.side === "field", you = field ? { "1B": 0, "2B": 1, SS: 2, "3B": 3, LF: 4, CF: 5, RF: 6, C: 8 }[o.pos] : null, key = "live|" + JSON.stringify([o.team.id, o.opp.id, you, o.name, o.num, !!o.road]);
      if (castKey !== key) { stage.setCast({ top: field, you, road: !!o.road, team: o.team, opp: o.opp, gear: gear3D(), face: o.face, name: o.name, number: o.num }); castKey = key; stage.setAB({ ...liveWas, runners: [0, 0, 0], shift: "none", top: field, bh: "R", ph: "R" }); }
      stage.shot("live", { play: o.play, side: o.side, pos: o.pos, pick: o.pick || "", onEnd: o.onEnd, still: o.still, lefty: o.lefty });
    },
    livePick(pick, onEnd) { const s = stage?.shotState; if (s && s.name === "live") { s.pick = pick; s.onEnd = onEnd; } },
    get inCareerPlay() { return app.dataset.screen === "play" && isCareer(); },
    get hasStage() { return !!stage; },
    // One posed photograph for a player card, taken in the park between two frames. Nothing on screen changes: the player
    // is dressed for the card, photographed, and put back the way they were before the next frame is drawn.
    cardPhoto(o) {
      if (!stage || stage.shotState?.name === "live" || app.dataset.screen !== "career") return null;
      const cv = stage.cv, cw = cv.clientWidth, ch = cv.clientHeight; if (!cw || !ch) return null;
      const was = { look, castKey, last: stage.last, shot: stage.shotState, view: stage.view, goal: stage.viewGoal, time: stage.time, ab: stage.ab, dof: stage.r.post.dof, focus: stage.r.post.focus }, render = stage.r.render;
      let out = null;
      try {
        look = { team: o.team, opp: o.team, name: o.name, num: o.num, gear: o.gear, face: o.face };
        stage.setCast({ top: false, team: o.team, opp: o.team, gear: gear3D(), face: o.face, name: o.name, number: o.num });
        const ab = Object.assign({}, was.ab || S.nextAB(TUT_SC, S.newState(TUT_SC)), { bh: o.bats === "L" ? "L" : "R", ph: "R", runners: [0, 0, 0], shift: "none", top: false }); stage.setAB(ab);
        const side = ab.bh === "L" ? -1 : 1, ratio = 1.27, crop = Math.min(ch, cw * ratio), P = { // eye and target from the batter's feet, in feet, and the lens
          stance: [[7.6 * side, 3.4, -6.4], [0.1 * side, 3.05, 0], 41], hero: [[6.2 * side, 1.5, -7.6], [0.1 * side, 3.3, 0], 37], swing: [[4.2 * side, 3, -9.4], [0.7 * side, 3.25, -0.4], 36], face: [[3.3 * side, 5.2, -3.7], [0.1 * side, 4.55, 0], 37] }[o.pose] || null;
        if (!P) return null;
        const b = stage.batter.pos.slice(), aim = { eye: b.map((v, i) => v + P[0][i]), at: b.map((v, i) => v + P[1][i]), fov: (2 * Math.atan(Math.tan(P[2] * Math.PI / 360) * ch / crop) * 180) / Math.PI };
        stage.setView({ x: 0, y: 0, w: cw, h: ch }, true);
        stage.direct = function () { this.cam = { eye: aim.eye, at: aim.at, fov: aim.fov, shift: [0, 0] }; this.shotState = { name: "card", t0: 0 }; };
        stage.r.render = function (scene) { for (const p of stage.people) if (p !== stage.batter) { p.hide(true); p.culled = true; p.drawables.forEach((d) => (d.culled = true)); } return render.call(this, scene); };
        const st = { mode: "play", quality: 2, reducedMotion: false, post: 0, wind: o.pose === "swing" ? 1 : 0.35, s: o.pose === "swing" ? 0.7 : 0, swing: null }, t0 = frame.last || performance.now();
        const shoot = (n, more, ms = 16) => { for (let i = 0; i < n; i++) { stage.r.post.fade = stage.r.post.flash = 0; stage.r.post.dof = 0.62; stage.r.post.focus = Math.hypot(...aim.eye.map((v, k) => v - aim.at[k])) + 3; stage.frame(shoot.t = (shoot.t || t0) + ms, Object.assign({}, st, more)); } };
        shoot(20, null, 50); if (o.pose === "swing") shoot(8, { swing: 0.62 });
        const k = cv.width / cw, h = crop * k, w = h / ratio, keep = document.createElement("canvas"); keep.width = Math.round(w); keep.height = Math.round(h);
        keep.getContext("2d").drawImage(cv, (cv.width - w) / 2, (cv.height - h) / 2, w, h, 0, 0, keep.width, keep.height); out = keep;
      } catch (e) { console.error(e); out = null; }
      delete stage.direct; stage.r.render = render; look = was.look; castKey = "";
      stage.time = was.time; stage.last = was.last; stage.r.post.dof = was.dof; stage.r.post.focus = was.focus; stage.setView(was.view, true); stage.viewGoal = was.goal; stage.shotState = was.shot;
      cast(null, today()); if (was.ab) stage.setAB(was.ab);
      return out;
    },
    photo(){
      return new Promise(resolve=>{
        if(!stage||nextStill)return resolve(null);
        const capture=cv=>{
          try{
            const scale=Math.min(1,270/Math.max(cv.width,cv.height));
            const still=document.createElement("canvas");
            still.width=Math.round(cv.width*scale);still.height=Math.round(cv.height*scale);
            still.getContext("2d").drawImage(cv,0,0,still.width,still.height);
            const jpeg=still.toDataURL("image/jpeg",.66);
            resolve(jpeg.length<16500 && jpeg.startsWith("data:image/jpeg;base64,")?jpeg:null);
          }catch{resolve(null);}
        };
        nextStill=capture;
        setTimeout(()=>{if(nextStill===capture){nextStill=null;resolve(null);}},3500);
      });
    },
    shot(n, o) {
      if (!stage) return;
      if (reduceMQ.matches && n !== "locker" && n !== "set" && !o?.venueReveal) return;
      stage.shot(n, o);
    },
    // Career's big moments: a line on the scoreboard, and (motion allowed) fireworks with a roar
    board(o) { if (stage) stage.board(o); },
    celebrate(big) { if (!stage || reduceMQ.matches) return; stage.fireworks(); SND.play("boom"); SND.play("roar", !!big); },
    get calm() { return reduceMQ.matches; },
    show, goHome, esc, setNo, teams: TM, fillOf, accentOf, ordinal,
  };
  if (/[?&]showcase=homer\b/.test(location.search)) startShowcase();
  if (/[?&]check\b/.test(location.search)) selfCheck();

  // ?check: a year of challenges must build, end, and give every strike a swing that puts it in play
  function selfCheck() {
    const bad = []; let n = 0, pitches = 0;
    for (let d = 0; d < 366; d++) {
      const k = addDays(EPOCH, d), sc = S.challenge(k);
      for (const plan of ["take", "swing"]) {
        let gs = S.newState(sc), guard = 0;
        while (!gs.over && guard++ < 80) {
          const ab = S.nextAB(sc, gs); pitches++;
          if (S.isStrike(ab.pitch) && !S.bestSwing(ab)) bad.push(`${k}: no playable swing at ${ab.pitch.t} ${ab.pitch.x},${ab.pitch.z}`);
          const o = S.play(sc, gs, ab, plan === "take" ? { action: "take" } : { action: "swing", dt: 0, under: null, side: 0, power: true, sit: null, touch: false });
          const pp = S.ptsParts(o.res, o.pts); if (Object.values(pp).reduce((a, b) => a + b, 0) !== o.pts || pp.other) bad.push(`${k}: points breakdown doesn't add up (${o.pts})`);
          gs = o.gs;
        }
        if (!gs.over) bad.push(`${k} ${plan}: never ended`);
        n++;
      }
    }
    // every coming day gets a difficulty: none may be all but unwinnable (under 10%) or a sure thing (over 97%) for a good hitter
    const odds = []; for (let d = 0; d < 60; d++) { const k = addDays(today(), d), o = S.dayOdds(k, 200); odds.push(S.diffTag(o, k)); if (o.p < 0.1 || o.p > 0.97) bad.push(`${k}: a good hitter wins ${Math.round(o.p * 100)}%`); }
    console.log(`Next 60 days: good hitters win ${Math.round(Math.min(...odds.map(o => o.p)) * 100)}% to ${Math.round(Math.max(...odds.map(o => o.p)) * 100)}%, ${odds.filter((x) => x.word === "Tough").length} tough, ${odds.filter((x) => x.word === "Easy").length} easy.`);
    const out = `${n} games checked, ${pitches} pitches. ${bad.length ? bad.length + " problems:\n" + bad.slice(0, 20).join("\n") : "All fine."}`;
    console.log(out); window.__dingersCheck = { count: n, bad };
  }
})();
