// Progress that survives between climbs: best floor, wins, personal bests, daily scores, and what that unlocks
// (starting kits, Night Shift). Unlocks change your options, never your raw stats.

import { WIN_KEY } from '../config.js';
import { MODS } from '../data/mods.js';
import { dayKey, dailyScore } from './run.js';

const KEY = 'zombieTower.meta.v1';

export function loadMeta() {
  let m = {};
  try { m = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* fresh */ }
  m = { best: 0, wins: 0, nightWins: 0, elevatorWins: 0, streak: 0, kills: 0, elevatorMs: 0, ...m };
  m.times ||= {}; // floor -> fastest clear in a climb, ms
  m.daily ||= {}; // date -> { score, stops, won } (that day's best try)
  try { if (localStorage.getItem(WIN_KEY)) m.wins = Math.max(m.wins, 1); } catch { /* ignore */ }
  return m;
}

function saveMeta(m) {
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* ignore */ }
}

export function recordFloor(run) {
  if (run.mode === 'elevator') return;
  const m = loadMeta();
  if (run.floor > m.best) { m.best = run.floor; saveMeta(m); }
}

export function recordWin(run) {
  const m = loadMeta();
  if (run.mode === 'elevator') {
    m.elevatorWins++;
    if (!run.daily && run.ms && (!m.elevatorMs || run.ms < m.elevatorMs)) m.elevatorMs = run.ms;
  }
  else { m.wins++; m.best = 50; if (run.nightShift) m.nightWins++; }
  saveMeta(m);
}

// ---- personal bests
// Longest streak (any mode) and most kills in one climb.
export function recordBests(run) {
  const m = loadMeta();
  const streak = run.topStreak || 0, kills = run.mode === 'elevator' ? 0 : run.kills;
  if (streak <= m.streak && kills <= m.kills) return;
  m.streak = Math.max(m.streak, streak);
  m.kills = Math.max(m.kills, kills);
  saveMeta(m);
}

// Fastest clear of a floor. Returns the time to beat from before this clear (0 = first clear).
export function recordFloorTime(floor, ms) {
  const m = loadMeta();
  const prev = m.times[floor] || 0;
  if (!prev || ms < prev) { m.times[floor] = Math.round(ms); saveMeta(m); }
  return prev;
}

const KEEP_DAYS = 60;
// Safe to call at every stop: only a better score for that date replaces what's saved.
export function recordDaily(run) {
  if (!run.daily) return;
  const m = loadMeta();
  const score = dailyScore(run);
  if (score <= (m.daily[run.daily]?.score || 0)) return;
  m.daily[run.daily] = { score, stops: run.stopsDone || 0, won: !!run.won };
  m.dailyBest = Math.max(m.dailyBest || 0, score);
  for (const d of Object.keys(m.daily).sort().slice(0, -KEEP_DAYS)) delete m.daily[d];
  saveMeta(m);
}

// The date n days before today, as a key.
export function daysAgo(n) {
  const d = new Date();
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, 12));
}

// Days in a row with a daily score, up to today (or yesterday, if today's isn't played yet).
export function dayStreak(m = loadMeta()) {
  let n = 0;
  for (let i = m.daily[daysAgo(0)] ? 0 : 1; m.daily[daysAgo(i)]; i++) n++;
  return n;
}

export const clock = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const nightShiftUnlocked = (m = loadMeta()) => m.wins > 0;

export const KITS = [
  { id: 'standard', name: 'STANDARD ISSUE', desc: 'Service pistol. Nothing else.', need: 0 },
  { id: 'scrapper', name: 'SCRAPPER', desc: 'Pump shotgun and pistol.', need: 11 },
  { id: 'tinkerer', name: 'TINKERER', desc: 'Pistol and a random weapon mod.', need: 21 },
  { id: 'armored', name: 'ARMORED', desc: 'Pistol, hard hat and security vest.', need: 31 },
  { id: 'specialist', name: 'SPECIALIST', desc: 'Burst carbine L2 and pistol.', need: 41 },
];

export const kitUnlocked = (kit, m = loadMeta()) => m.best >= kit.need;

export function applyKit(run, id) {
  run.kit = id;
  if (id === 'scrapper') { run.weapons = [{ id: 'shotgun', lvl: 1 }, { id: 'pistol', lvl: 1 }]; }
  else if (id === 'tinkerer') {
    const pool = MODS.filter((x) => x.minFloor <= 3);
    run.mods = [{ id: pool[Math.floor(Math.random() * pool.length)].id, lvl: 1 }];
  } else if (id === 'armored') { run.armor.head = { id: 'hardhat', lvl: 1 }; run.armor.body = { id: 'vest', lvl: 1 }; }
  else if (id === 'specialist') { run.weapons = [{ id: 'carbine', lvl: 2 }, { id: 'pistol', lvl: 1 }]; }
  return run;
}
