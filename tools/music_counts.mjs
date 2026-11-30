// Counts what the music games can really play, using the pages' own code so the numbers can't drift:
//   songs   = the Guess the Track free-play pool (curated list + generated list, duplicates removed, as sources.js does)
//   artists = artists playable in Guess the Artist (at least 3 lesser-known tracks that don't give the name away)
// Prints {"songs": n, "artists": n}. Used by tools/site_stats.py.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const quiet = { getItem() { return null; }, setItem() {} };
const ctx = { console, localStorage: quiet, navigator: {}, setTimeout, clearTimeout,
  document: { querySelector() { return null; }, getElementById() { return null; }, addEventListener() {}, createElement() { return { style: {}, setAttribute() {}, appendChild() {} }; } } };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ["music/assets/config.js", "music/assets/common.js", "music/data/tracks.js", "music/data/tracks-generated.js", "music/data/artists.js"]) {
  vm.runInContext(readFileSync(join(ROOT, f), "utf8"), ctx, { filename: f });
}
const out = vm.runInContext(`(function () {
  const MX = window.MX, key = s => MX.norm(s.title) + "|" + MX.normArtist(s.artist);
  const asObj = s => Array.isArray(s) ? { title: s[0], artist: s[1] } : s;
  const curated = (window.TRACK_SEEDS || []).map(asObj), gen = (window.TRACK_SEEDS_GENERATED || []).map(asObj);
  const seen = new Set(curated.map(key));
  const songs = curated.length + gen.filter(s => !seen.has(key(s))).length;
  const D = window.ARTIST_DATA || { meta: {}, artists: [] }, from = D.meta.lesserFrom || 3;
  const leaks = (t, a) => MX.norm(t).includes(MX.normArtist(a.name));
  const artists = D.artists.filter(a => (a.tracks || []).filter((t, i) => i >= from && !leaks(t.name, a)).length >= 3).length;
  return { songs, artists };
})()`, ctx);
console.log(JSON.stringify(out));
