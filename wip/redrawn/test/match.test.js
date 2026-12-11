// Redrawn matcher check, runnable without a browser:  node wip/redrawn/test/match.test.js
// Exits 1 if any listed guess stops matching the album it should (or starts using a look when it shouldn't).
'use strict';
const path = require('path');
const fs = require('fs');
const M = require('../js/match.js');
const read = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8'));
const albums = read('catalog.json').albums;
const puzzles = read('puzzles.json').puzzles;
// The readable schedule is private (git-ignored; the repo holds only a locked copy). Check it when it's on this computer.
let schedule = { days: {} };
try { schedule = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'worker', 'redrawn-schedule.private.json'), 'utf8')); }
catch (e) { console.log('(no private schedule here: schedule checks skipped)'); }
const I = M.build(albums);
let fails = 0, n = 0;
const ok = (name, pass) => { n++; if (!pass) { fails++; console.log('FAIL ' + name); } };
const is = (q, kind, id) => { const r = M.resolve(I, q); ok(JSON.stringify(q) + ' -> ' + kind + (id ? ' ' + id : ''), r.kind === kind && (!id || (r.album && r.album.id === id))); };

// Titles, nicknames, punctuation and typos that must keep working
[['DARK SIDE OF THE MOON', 'dark-side-of-the-moon'], ['dsotm', 'dark-side-of-the-moon'], ['zoso', 'led-zeppelin-iv'],
 ['the blue album', 'weezer-blue'], ['thriler', 'thriller'], ['Abbey Road!!', 'abbey-road'], ['abbey rd', 'abbey-road'],
 ['Abbey Road.', 'abbey-road'], ['abbey-road', 'abbey-road'], ['the dark side of the moon', 'dark-side-of-the-moon'],
 ['rumors', 'rumours'], ['tpab', 'to-pimp-a-butterfly'], ['wywh', 'wish-you-were-here'], ['Wish You Were Here', 'wish-you-were-here'],
 ['1989', '1989'], ['kida', 'kid-a'], ['ram', 'random-access-memories'], ['physical graffitti', 'physical-graffiti'],
 ['appetite', 'appetite-for-destruction'], ['afterhours', 'after-hours'], ['sgt peppers', 'sgt-pepper'], ['banana album', 'velvet-underground-nico'],
].forEach(([q, id]) => is(q, 'album', id));

// Part of a title, in whole words or with the spaces off (playtest, Dec 1)
[['crimson king', 'crimson-king'], ['in the court', 'crimson-king'], ['college drop out', 'the-college-dropout-kanye-west'],
 ['morning glory', 'whats-the-story-morning-glory-oasis'], ['good kid', 'good-kid-maad-city-kendrick-lamar'], ['21', '21-adele'],
 ['yeezus', 'yeezus-kanye-west'],
].forEach(([q, id]) => is(q, 'album', id));
is('let it', 'pick');

// Guess-list names that must not take over a puzzle's nickname (Dec 4: famous albums added to the guess list)
is('iv', 'album', 'led-zeppelin-iv');
is('dangerous', 'album', 'dangerous-the-double-album-morgan-wallen');
[['red', 'Red'], ['achtung baby', 'Achtung Baby'], ['nfr', 'Norman Fucking Rockwell!']].forEach(([q, t]) => { const r = M.resolve(I, q); ok(JSON.stringify(q) + ' -> ' + t, r.kind === 'album' && r.album.album === t); });

// Guess-list gaps found in the Dec 6 playtest
[['brat', 'brat-charli-xcx'], ['jesus is king', 'jesus-is-king-kanye-west'], ['donuts', 'donuts-j-dilla'], ['camp', 'camp-childish-gambino'],
 ['freudian', 'freudian-daniel-caesar'], ['saturation', 'saturation-brockhampton'], ['emotion', 'emotion-carly-rae-jepsen'],
 ['hit me hard and soft', 'hit-me-hard-and-soft-billie-eilish'],
].forEach(([q, id]) => is(q, 'album', id));
ok('Bonnie Tyler puzzle is rated hard', (puzzles.find((p) => p.id === 'faster-than-the-speed-of-night-bonnie-tyler') || {}).difficulty === 'hard');

// Guesses that must NOT use a look
is('Michael Jackson', 'artist');
is('Radiohead', 'artist');
is('zzzz not an album', 'none');

// Every puzzle's own title (with its artist) resolves to itself, and every alias does too
puzzles.forEach((p) => {
  ok('puzzle ' + p.id + ' answer resolves', (M.resolve(I, p.album + ' by ' + p.artist).album || {}).id === p.id);
  (p.aliases || []).forEach((a) => { const r = M.resolve(I, a + ' by ' + p.artist); ok('alias "' + a + '" -> ' + p.id, r.kind === 'album' && r.album.id === p.id); });
  ok('puzzle ' + p.id + ' has 6 styles with versioned images', p.styles.length === 6 && p.styles.every((s) => /\?v=[0-9a-f]{8}$/.test(s.src)));
  ok('puzzle ' + p.id + ' alt text differs per style', new Set(p.styles.map((s) => s.alt)).size === 6);
});

// Schedule: every day points at a real puzzle. A day may be an id string or { id, theme }.
Object.entries(schedule.days).forEach(([d, entry]) => {
  const id = typeof entry === 'string' ? entry : entry && entry.id;
  ok('schedule ' + d + ' -> ' + id, puzzles.some((p) => p.id === id));
  if (entry && typeof entry === 'object' && entry.theme != null) ok('schedule ' + d + ' theme', typeof entry.theme === 'string' && entry.theme.length > 0);
});
ok('Houses of the Holy is a puzzle', puzzles.some((p) => p.id === 'houses-of-the-holy'));
ok('Doggystyle is not a puzzle', !puzzles.some((p) => p.id === 'doggystyle-snoop-dogg'));
const practiceOnly = puzzles.filter((p) => p.practiceOnly).map((p) => p.id);
ok('eight albums are practice-only', practiceOnly.length === 8);
ok('no practice-only album is a scheduled daily', Object.values(schedule.days).every((e) => !practiceOnly.includes(typeof e === 'string' ? e : e.id)));

const retag = {
  'dookie-green-day': 'punk', 'blink-182-blink-182': 'punk', 'enema-of-the-state-blink-182': 'punk',
  'weezer-blue': 'alternative', 'currents-tame-impala': 'alternative', 'am-arctic-monkeys': 'alternative',
  'sublime-sublime': 'alternative', 'unknown-pleasures': 'alternative', 'blood-sugar-sex-magik-red-hot-chili-peppers': 'alternative'
};
puzzles.forEach((p) => {
  ok('difficulty ' + p.id, p.difficulty === 'easy' || p.difficulty === 'medium' || p.difficulty === 'hard');
  if (retag[p.id]) ok('retag ' + p.id, p.genre === retag[p.id]);
});
ok('practice excludes three albums', puzzles.filter((p) => p.practiceExclude).map((p) => p.id).sort().join() === 'echoes-silence-patience-grace,my-beautiful-dark-twisted-fantasy-kanye-west,nevermind-nirvana');

console.log(n - fails + '/' + n + ' passed');
process.exit(fails ? 1 : 0);
