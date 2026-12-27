/* Dingers: the presentation event system. The rules decide what happened; this file says so, once, in one shape, for
   anything that wants to show it (cameras, graphics, sound, replays). It is one-way: nothing here is read by the rules,
   a listener that throws is ignored, and a game with no listeners plays exactly the same.

   An event: { id, type, mode, key, seq, player, team, opponent, stadium, situation, stats, significance, intensity,
               text, replay, data }
   The id is built from the game's own key and the pitch number, so the same pitch always makes the same id and a
   refresh, a resumed game or a second tab can't announce it twice. docs/DINGERS-CODEX-HANDOFF.md has the full contract. */
(function (root) {
  "use strict";
  const TYPES = ["GAME_START", "GAME_END", "BATTER_INTRO", "PITCHER_INTRO", "INNING_START", "INNING_END", "HIGH_LEVERAGE", "STRIKEOUT", "BASE_HIT", "DOUBLE", "TRIPLE", "HOME_RUN", "GRAND_SLAM",
    "RUN_SCORED", "LEAD_CHANGE", "WALK_OFF", "PERSONAL_RECORD", "CAREER_MILESTONE", "PROMOTION", "DEMOTION", "MLB_CALL_UP", "MLB_DEBUT", "AWARD_WON", "CONTRACT_SIGNED", "SPONSOR_SIGNED", "RIVALRY_EVENT",
    "CHAMPIONSHIP", "DERBY_STREAK", "DERBY_LONGEST", "DERBY_RECORD", "RETIREMENT", "HALL_OF_FAME"];
  // how big the moment is, 0 (a line of text) to 3 (stop everything), before the situation is taken into account
  const SIZE = { GAME_START: 1, GAME_END: 1, BATTER_INTRO: 0, PITCHER_INTRO: 0, INNING_START: 0, INNING_END: 0, HIGH_LEVERAGE: 1, STRIKEOUT: 0, BASE_HIT: 0, DOUBLE: 1, TRIPLE: 1, HOME_RUN: 2, GRAND_SLAM: 3,
    RUN_SCORED: 0, LEAD_CHANGE: 1, WALK_OFF: 3, PERSONAL_RECORD: 1, CAREER_MILESTONE: 2, PROMOTION: 2, DEMOTION: 1, MLB_CALL_UP: 3, MLB_DEBUT: 3, AWARD_WON: 2, CONTRACT_SIGNED: 1, SPONSOR_SIGNED: 1, RIVALRY_EVENT: 1,
    CHAMPIONSHIP: 3, DERBY_STREAK: 1, DERBY_LONGEST: 1, DERBY_RECORD: 2, RETIREMENT: 3, HALL_OF_FAME: 3 };
  const KEEP = 120, SEEN = 600;
  const subs = new Set(), log = [], seen = new Set();

  function make(type, o) {
    if (!TYPES.includes(type)) throw new Error("Unknown event type: " + type);
    o = o || {}; const size = o.intensity == null ? SIZE[type] : o.intensity;
    return { id: o.id || [o.mode || "game", o.key || "", o.seq == null ? "" : o.seq, type].join("|"), type, mode: o.mode || null, key: o.key || null, seq: o.seq == null ? null : o.seq,
      player: o.player || null, team: o.team || null, opponent: o.opponent || null, stadium: o.stadium || null, situation: o.situation || null, stats: o.stats || null,
      significance: o.significance || "", intensity: Math.max(0, Math.min(3, Math.round(size))), text: o.text || "", replay: o.replay || null, data: o.data || null };
  }
  // true the first time; false (and silent) for one that has already been announced
  function emit(e) {
    if (!e || !e.id || seen.has(e.id)) return false;
    seen.add(e.id); if (seen.size > SEEN) seen.delete(seen.values().next().value);
    log.push(e); if (log.length > KEEP) log.shift();
    for (const s of Array.from(subs)) if (!s.type || s.type === e.type || (Array.isArray(s.type) && s.type.includes(e.type))) { try { s.fn(e); } catch (err) { /* a broken listener never reaches the game */ } }
    return true;
  }
  const emitAll = (list) => (list || []).filter(emit);
  // on(fn) for everything, on("HOME_RUN", fn) or on(["HOME_RUN", "WALK_OFF"], fn) for some. Returns the way to stop listening
  function on(type, fn) { const s = typeof type === "function" ? { fn: type } : { type, fn }; subs.add(s); return () => subs.delete(s); }
  const recent = (q) => log.filter((e) => !q || ((!q.type || e.type === q.type) && (!q.mode || e.mode === q.mode) && (!q.key || e.key === q.key)));
  function reset() { log.length = 0; seen.clear(); }

  /* ---------- one pitch, as events ---------- */
  const HIT = { "1B": "BASE_HIT", "2B": "DOUBLE", "3B": "TRIPLE", HR: "HOME_RUN" };
  // how tense a spot is, 0 to 1, from the inning, the score, the bases and the outs
  function leverage(s) {
    const close = Math.max(0, 1 - Math.abs((s.us || 0) - (s.them || 0)) / 4), late = Math.min(1, (s.inn || 1) / (s.last || 9)), on = (s.runners || []).filter(Boolean).length / 3;
    return Math.round(Math.min(1, close * (0.25 + 0.5 * late * late) + on * 0.2 + (s.outs === 2 ? 0.1 : 0)) * 100) / 100;
  }
  /* base: { mode, key, seq, player, team, opponent, stadium }; ab: the at-bat before the pitch; res: the rules' answer;
     after: { us, them }; mine: true when the player's side is batting. Pure: the same pitch gives the same list. */
  function ofPitch(base, ab, res, after, mine) {
    const out = [], sit = { inning: ab.inning, us: ab.us, them: ab.them, outs: ab.outs, runners: (ab.runners || []).slice(), count: ab.count };
    const flight = res.dist ? { ev: res.ev, la: res.la, dist: res.dist, spray: res.spray } : null, add = (type, o) => out.push(make(type, Object.assign({ situation: sit }, base, { stats: flight, replay: base.replay || null }, o)));
    if (res.kind === "K" || res.kind === "KL") add("STRIKEOUT", { significance: mine ? "You strike out" : "You strike the batter out", intensity: mine ? 0 : ab.outs === 2 && (ab.runners || []).some(Boolean) ? 1 : 0 });
    if (HIT[res.kind]) add(HIT[res.kind], { significance: res.label || res.banner || "", intensity: res.kind === "HR" ? (mine ? 2 : 1) : undefined });
    if (res.kind === "HR" && res.runs >= 4) add("GRAND_SLAM", { significance: "Bases loaded home run" });
    if (res.runs) {
      const was = mine ? ab.us - ab.them : ab.them - ab.us, now = mine ? after.us - after.them : after.them - after.us;
      add("RUN_SCORED", { significance: `${res.runs} run${res.runs === 1 ? "" : "s"} in`, data: { runs: res.runs, us: after.us, them: after.them } });
      if (was <= 0 && now > 0) add("LEAD_CHANGE", { significance: was < 0 ? "From behind to in front" : "Breaks the tie", data: { us: after.us, them: after.them, ours: !!mine } });
    }
    if (res.walkoff) add("WALK_OFF", { significance: "The game is over", data: { us: after.us, them: after.them } });
    return out;
  }

  const api = { TYPES, SIZE, KEEP, make, emit, emitAll, on, recent, reset, leverage, ofPitch };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DingersMoments = api;
})(typeof self !== "undefined" ? self : globalThis);
