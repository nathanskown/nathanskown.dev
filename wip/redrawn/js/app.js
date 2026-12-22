/* Redrawn: a daily album-cover game. One cover a day (US Central date), six art styles, six guesses.
 * Files: data/puzzles.json (the drawings), data/catalog.json (every album a guess can name).
 * Today's daily is played against the site Worker (/api/redrawn/, worker/redrawn.js): it knows the schedule, checks
 * guesses, hands out today's pictures one look at a time and keeps the leaderboard. Practice and the archive run here.
 * Progress and personal stats live in this browser (localStorage "nskn.redrawn.v1").
 * Next redraw is saved as a play with no album. Once a game is over the frame shows the real cover (from Deezer).
 */
(function () {
  'use strict';
  var M = window.RedrawnMatch;
  var SKEY = 'nskn.redrawn.v1';
  var TURNS = 6;
  var FIRST_PRACTICE = 'rumours';
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    mode: $('mode'), frame: $('frame'), pic: $('pic'), cap: $('cap'), prev: $('prevPic'), next: $('nextPic'),
    msg: $('msg'), flip: $('flipHint'), history: $('history'), result: $('result'), resultHead: $('resultHead'), answer: $('answer'),
    credit: $('credit'), shareText: $('shareText'), shareBtn: $('shareBtn'), copied: $('copied'), nextDaily: $('nextDaily'),
    practiceBtn: $('practiceBtn'), practiceBtn2: $('practiceBtn2'), dailyBtn: $('dailyBtn'), archiveBtn: $('archiveBtn'),
    nextRedraw: $('nextRedraw'), skipPuzzle: $('skipPuzzle'), skipAsk: $('skipAsk'),
    bar: $('bar'), input: $('guess'), go: $('go'), listen: $('listen'), sugg: $('sugg'), left: $('left'), sr: $('sr'),
    help: $('help'), helpBtn: $('helpBtn'), helpClose: $('helpClose'), statsBtn: $('statsBtn'), stats: $('stats'),
    statsGrid: $('statsGrid'), dist: $('dist'), cal: $('cal'), theme: $('theme'), streak: $('streak'), shareImg: $('shareImg'),
    filters: $('filters'), fDecade: $('fDecade'), fGenre: $('fGenre'), fDifficulty: $('fDifficulty'),
    filterCount: $('filterCount'), filterEmpty: $('filterEmpty'), filterStart: $('filterStart'), diffTag: $('diffTag'),
    post: $('post'), postNote: $('postNote'), postForm: $('postForm'), postName: $('postName'), postMsg: $('postMsg'),
    board: $('board'), boardBtn: $('boardBtn'), boardBtn2: $('boardBtn2'), boardToday: $('boardToday'), boardStreak: $('boardStreak'),
    boardNote: $('boardNote')
  };
  var coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;

  var DATA = null;          // { puzzles: {id: puzzle}, order: [ids], albums: [...], index, schedule }
  var filterPanel = false; // stays open when a filter matches nothing, so it can be loosened
  var store = load();
  var game = null;          // the game on screen: { kind: 'daily'|'practice', date?, puzzle, guesses: [albumId], done, won, view }
  var sugg = [], active = -1, picked = null; // picked: the suggestion chosen, sent on GO/Enter
  var busy = false;         // a daily move is on its way to the server

  // Branch previews and local servers may pretend it's another day with ?day=YYYY-MM-DD (the live site ignores it).
  var TEST_DAY = (function () {
    var h = location.hostname, m = /[?&]day=(\d{4}-\d{2}-\d{2})/.exec(location.search);
    return m && (h === 'localhost' || h === '127.0.0.1' || h === '' || /\.localhost$/.test(h) || /\.workers\.dev$/.test(h)) ? m[1] : '';
  })();
  function api(path, body) {
    var url = '/api/redrawn/' + path + (TEST_DAY ? (path.indexOf('?') >= 0 ? '&' : '?') + 'day=' + TEST_DAY : '');
    var opts = body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(TEST_DAY ? Object.assign({ day: TEST_DAY }, body) : body) }
      : { cache: 'no-store' };
    return fetch(url, opts).then(function (r) {
      return r.json().catch(function () { return { error: 'bad_reply' }; }).then(function (j) { j._status = r.status; return j; });
    }, function () { return { error: 'offline' }; });
  }

  /* ---------- dates (US Central, like the Music dailies) ---------- */
  function centralToday() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }
  }
  // Testing only: ?day=YYYY-MM-DD pretends it is that date (see TEST_DAY). Ignored on the live site.
  function today() {
    if (DATA && DATA.daily && DATA.daily.date) return DATA.daily.date;
    return TEST_DAY || centralToday();
  }
  function dayNum(k) { var p = k.split('-'); return Math.round(Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5); }
  function keyOf(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function addDays(k, n) { return keyOf(dayNum(k) + n); }
  function niceDate(k) {
    var p = k.split('-');
    return new Date(Date.UTC(+p[0], p[1] - 1, +p[2])).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  }
  function resetText() {
    try {
      var now = new Date(), key = centralToday();
      for (var h = 1; h < 48; h++) {
        var t = new Date(Math.floor(now / 36e5) * 36e5 + h * 36e5);
        var k = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
        if (k !== key) return 'Next cover at ' + new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(t) + ' your time (midnight US Central).';
      }
    } catch (e) { /* fall through */ }
    return 'A new cover every day at midnight US Central.';
  }

  /* ---------- which puzzle belongs to a date ---------- */
  // The schedule lives on the server. The page only learns past days (for the archive) and today's theme.
  function themeOf(date) {
    if (DATA.daily && date === DATA.daily.date) return DATA.daily.theme || '';
    return (DATA.past[date] && DATA.past[date].theme) || '';
  }
  function puzzleIdFor(date) { return DATA.past[date] ? DATA.past[date].id : null; }

  /* ---------- saved progress ---------- */
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (s && s.v === 1) return migrate(s);
    } catch (e) { /* blocked or broken: start fresh */ }
    return migrate({ v: 1, days: {}, practice: null, stats: {} });
  }
  function finiteNum(x) { return typeof x === 'number' && isFinite(x) ? x : null; }
  function migrate(s) {
    var st = s.stats || {};
    if (!Array.isArray(st.dist)) st.dist = [];
    for (var i = 0; i < 6; i++) if (finiteNum(st.dist[i]) == null) st.dist[i] = 0;
    st.dist.length = 6;
    var missing = {};
    ['played', 'wins', 'streak', 'best', 'skipped', 'missed'].forEach(function (k) {
      var n = finiteNum(st[k]);
      if (n == null) { st[k] = 0; missing[k] = true; }
      else st[k] = n;
    });
    s.days = s.days || {};
    if (!st.lastPlay && st.lastWin) { st.lastPlay = st.lastWin; st.lastResult = 'win'; }
    backfillStats(st, s.days, missing);
    s.stats = st;
    migrateFilters(s);
    return s;
  }
  // Only fills a counter that was missing, and only from days that are finished.
  function backfillStats(st, days, missing) {
    var done = [];
    Object.keys(days).forEach(function (d) {
      var rec = days[d];
      if (!rec || rec.done !== true) return;
      var skipped = !!rec.skipped || (rec.plays || []).some(function (p) { return p.k === 'forfeit'; });
      done.push({ date: d, won: !!rec.won, skipped: !rec.won && skipped });
    });
    if (!done.length) return;
    done.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    if (missing.played) st.played = done.length;
    if (missing.wins) st.wins = done.filter(function (x) { return x.won; }).length;
    if (missing.skipped) st.skipped = done.filter(function (x) { return x.skipped; }).length;
    if (missing.missed) st.missed = done.filter(function (x) { return !x.won && !x.skipped; }).length;
    var best = 0, run = 0, prev = null;
    done.forEach(function (x) {
      run = x.won && prev && x.date === addDays(prev, 1) ? run + 1 : (x.won ? 1 : 0);
      if (run > best) best = run;
      prev = x.date;
    });
    var last = done[done.length - 1], cur = 0;
    if (last.won) {
      cur = 1;
      for (var i = done.length - 2; i >= 0; i--) {
        if (!done[i].won || done[i].date !== addDays(done[i + 1].date, -1)) break;
        cur++;
      }
      var t = today();
      if (last.date !== t && last.date !== addDays(t, -1)) cur = 0;
    }
    if (missing.best) st.best = best;
    if (missing.streak) st.streak = cur;
    if (!st.lastPlay) { st.lastPlay = last.date; st.lastResult = last.won ? 'win' : 'loss'; }
  }
  function keepChoice(value, allowed) { return allowed[value] ? value : 'any'; }
  function migrateFilters(s) {
    var f = s.filters && typeof s.filters === 'object' ? s.filters : {};
    s.filters = {
      decade: keepChoice(f.decade, { any: 1, '5060': 1, '70': 1, '80': 1, '90': 1, '00': 1, '10': 1, '20': 1 }),
      genre: keepChoice(f.genre, { any: 1, 'hip-hop': 1, rock: 1, pop: 1, rnb: 1, punk: 1, alternative: 1, country: 1, other: 1 }),
      difficulty: keepChoice(f.difficulty, { any: 1, easy: 1, medium: 1, hard: 1 })
    };
    if (!s.practiceBags || typeof s.practiceBags !== 'object' || Array.isArray(s.practiceBags)) s.practiceBags = {};
  }
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch (e) { /* storage blocked: progress lasts this visit only */ } }
  function liveStreak() {
    var st = store.stats, t = today();
    if (!st.lastPlay || st.lastResult !== 'win' || !st.streak) return 0;
    if (st.lastPlay === t || st.lastPlay === addDays(t, -1)) return st.streak;
    return 0;
  }
  function paintStreak() {
    var n = liveStreak();
    if (!el.streak) return;
    el.streak.textContent = '🔥 ' + n;
    el.streak.setAttribute('aria-label', 'Current streak ' + n + ' days');
  }
  function recordDaily(g) {
    var st = store.stats, prev = st.lastPlay, prevResult = st.lastResult;
    st.played = (st.played || 0) + 1;
    st.lastPlay = g.date;
    if (g.won) {
      st.wins = (st.wins || 0) + 1;
      var bucket = g.plays.length - 1;
      if (bucket >= 0 && bucket < 6) st.dist[bucket] = (st.dist[bucket] || 0) + 1;
      st.streak = (prevResult === 'win' && prev === addDays(g.date, -1)) ? (st.streak || 0) + 1 : 1;
      st.best = Math.max(st.best || 0, st.streak);
      st.lastWin = g.date;
      st.lastResult = 'win';
    } else {
      st.streak = 0;
      st.lastResult = 'loss';
      if (g.plays.some(function (p) { return p.k === 'forfeit'; })) st.skipped = (st.skipped || 0) + 1;
      else st.missed = (st.missed || 0) + 1;
    }
  }

  /* ---------- starting a game ---------- */
  function startArchive(date) {
    var id = puzzleIdFor(date);
    filterPanel = false;
    if (!id || !DATA.puzzles[id] || date >= today()) return false;
    var saved = store.days[date] || { id: id, guesses: [], done: false, won: false };
    game = { kind: 'archive', date: date, puzzle: DATA.puzzles[id], guesses: (saved.guesses || []).slice(), plays: playsFrom(saved), done: saved.done, won: saved.won, skipped: !!saved.skipped };
    game.view = game.done ? lastView() : Math.min(game.plays.length, TURNS - 1);
    render();
    return true;
  }
  // Today's daily, played on the server. A saved game id picks the game back up after a reload.
  function startDaily(date, quiet) {
    filterPanel = false;
    if (!DATA.daily || !DATA.daily.ready || date !== DATA.daily.date) return false;
    var saved = store.days[date];
    if (saved && saved.done && !saved.sid && DATA.puzzles[saved.id]) {  // finished before the leaderboard existed
      game = { kind: 'daily', date: date, puzzle: DATA.puzzles[saved.id], guesses: (saved.guesses || []).slice(), plays: playsFrom(saved),
        done: true, won: saved.won, skipped: !!saved.skipped, counted: false, legacy: true };
      game.view = lastView();
      render(quiet);
      return true;
    }
    busy = true;
    var first = saved && saved.sid ? api('play', { a: 'state', sid: saved.sid }) : api('play', { a: 'start' });
    first.then(function (r) {
      if (r.error === 'session_expired' && !(saved && saved.done)) return api('play', { a: 'start' });
      return r;
    }).then(function (r) {
      busy = false;
      if (!r.sid) { dailyFailed(r); return; }
      game = { kind: 'daily', date: date };
      fromServer(r);
      game.view = game.done ? lastView() : Math.min(game.plays.length, TURNS - 1);
      persist();
      render(quiet);
      if (game.done) afterDaily(false);
      else if (!coarse) el.input.focus({ preventScroll: true });
    });
    return true;
  }
  function dailyFailed(r) {
    DATA.daily = null;
    if (!game) startPractice(false);
    say(r && r.error === 'too_many' ? 'Too many games started from this connection today. Practice is open.'
      : 'Today’s daily couldn’t load. Practice is open while you wait; try reloading in a minute.', true);
  }
  // Copy the server's answer into the game on screen.
  function fromServer(r) {
    game.sid = r.sid;
    game.num = r.num;
    game.plays = r.plays.map(function (p) { return { k: p.k, id: p.id }; });
    game.guesses = game.plays.filter(function (p) { return p.id; }).map(function (p) { return p.id; });
    game.done = !!r.done; game.won = !!r.won; game.skipped = !!r.skipped;
    game.counted = r.counted; game.posted = !!r.posted; game.secs = r.secs;
    var base = r.answer && DATA.puzzles[r.answer.id] ? DATA.puzzles[r.answer.id] : {};
    game.puzzle = Object.assign({}, base, r.answer || { id: null, album: '', artist: '' }, { styles: r.styles });
  }
  function decadeKey(year) {
    if (year < 1970) return '5060';
    if (year < 1980) return '70';
    if (year < 1990) return '80';
    if (year < 2000) return '90';
    if (year < 2010) return '00';
    if (year < 2020) return '10';
    return '20';
  }
  function genreKey(g) {
    if (g === 'r&b' || g === 'soul') return 'rnb';
    if (g === 'punk' || g === 'metal') return 'punk';
    if (g === 'jazz' || g === 'folk' || g === 'electronic' || g === 'reggae') return 'other';
    return g;
  }
  // Practice holds back today's cover and the next two weeks' (the server says which, mixed in with each other).
  function practicePool() {
    var f = store.filters, hold = (DATA.daily && DATA.daily.hold) || [];
    return DATA.order.filter(function (id) {
      var p = DATA.puzzles[id];
      if (!p || p.practiceExclude || hold.indexOf(id) >= 0) return false;
      if (f.decade !== 'any' && decadeKey(p.year) !== f.decade) return false;
      if (f.genre !== 'any' && genreKey(p.genre) !== f.genre) return false;
      if (f.difficulty !== 'any' && p.difficulty !== f.difficulty) return false;
      return true;
    });
  }
  function shuffleIds(ids) {
    var a = ids.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function filterKey() { var f = store.filters; return f.decade + '|' + f.genre + '|' + f.difficulty; }
  // One shuffled pass through the current filter. When it runs out, the next pass starts over.
  function takePracticeId(pool) {
    var key = filterKey(), bag = store.practiceBags[key], allow = {};
    pool.forEach(function (id) { allow[id] = 1; });
    if (!bag || !Array.isArray(bag.left)) bag = store.practiceBags[key] = { left: [] };
    bag.left = bag.left.filter(function (id) { return allow[id]; });
    var last = store.practice && store.practice.id;
    if (!bag.left.length) {
      var fresh = shuffleIds(pool);
      if (fresh.length > 1 && fresh[0] === last) fresh.push(fresh.shift());
      bag.left = fresh;
    } else if (bag.left.length > 1 && bag.left[0] === last) bag.left.push(bag.left.shift());
    return bag.left.shift();
  }
  function startPractice(forceNew) {
    var p = store.practice;
    var blocked = !p || !DATA.puzzles[p.id] || DATA.puzzles[p.id].practiceExclude;
    if (forceNew || blocked || p.done) {
      var pool = practicePool();
      if (!pool.length) { filterPanel = true; paintFilters(); return false; }
      var first = !p && !Object.keys(store.days).length && pool.indexOf(FIRST_PRACTICE) >= 0;
      var id = first ? FIRST_PRACTICE : takePracticeId(pool);
      if (first) {
        var key = filterKey(), bag = store.practiceBags[key];
        var rest = pool.filter(function (x) { return x !== FIRST_PRACTICE; });
        if (!bag || !Array.isArray(bag.left)) store.practiceBags[key] = { left: shuffleIds(rest) };
        else bag.left = bag.left.filter(function (x) { return x !== FIRST_PRACTICE; });
      }
      p = store.practice = { id: id, guesses: [], plays: [], done: false, won: false };
      save();
    } else if (practicePool().indexOf(p.id) >= 0) {
      var seenKey = filterKey(), seen = store.practiceBags[seenKey];
      if (!seen || !Array.isArray(seen.left)) store.practiceBags[seenKey] = { left: shuffleIds(practicePool().filter(function (x) { return x !== p.id; })) };
      else seen.left = seen.left.filter(function (x) { return x !== p.id; });
      save();
    }
    game = { kind: 'practice', puzzle: DATA.puzzles[p.id], guesses: (p.guesses || []).slice(), plays: playsFrom(p), done: p.done, won: p.won };
    game.view = game.done ? lastView() : Math.min(game.plays.length, TURNS - 1);
    render();
    return true;
  }
  // Older saves only stored album guesses. A next-redraw is a look with no album, kept in order with the guesses.
  function playsFrom(saved) {
    if (saved.plays && saved.plays.length) return saved.plays.map(function (p) { return { k: p.k, id: p.id }; });
    return (saved.guesses || []).map(function (id, i) {
      return { k: saved.won && i === saved.guesses.length - 1 ? 'hit' : 'miss', id: id };
    });
  }
  function persist() {
    var rec = { id: game.puzzle.id, guesses: game.guesses.slice(), plays: game.plays.map(function (p) { return { k: p.k, id: p.id }; }), done: game.done, won: game.won, skipped: !!game.skipped };
    if (game.sid) rec.sid = game.sid;
    if (game.kind === 'daily' || game.kind === 'archive') store.days[game.date] = rec;
    else if (game.kind === 'practice') store.practice = rec;
    save();
  }

  /* ---------- drawing the screen ---------- */
  function albumById(id) {
    for (var i = 0; i < DATA.albums.length; i++) if (DATA.albums[i].id === id) return DATA.albums[i];
    return null;
  }
  // After a game: one extra view, the real cover, after the six drawings.
  function lastView() { return game.done && game.puzzle.cover && !game.noCover ? TURNS : TURNS - 1; }
  function showPic(n, animate) {
    var p = game.puzzle, real = n === TURNS;
    var st = real ? { src: p.cover, alt: 'The real cover of ' + p.album + ' by ' + p.artist + '.', label: 'The real cover' } : p.styles[n];
    var swap = function () {
      el.pic.src = st.src;
      el.pic.alt = st.alt;
      el.cap.textContent = real ? 'The real cover' : (n + 1) + ' of ' + TURNS + ' · ' + st.label;
      el.frame.classList.toggle('real', real);
    };
    if (animate && el.pic.getAttribute('src') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.frame.classList.add('swap');
      setTimeout(function () { swap(); el.pic.onload = function () { el.frame.classList.remove('swap'); }; setTimeout(function () { el.frame.classList.remove('swap'); }, 400); }, 160);
    } else swap();
    var flip = game.done;
    el.prev.hidden = el.next.hidden = el.flip.hidden = !flip;
    // Fetch the next picture early so it appears instantly.
    var ahead = game.done ? null : p.styles[n + 1];
    if (ahead) (new Image()).src = ahead.src;
    el.prev.disabled = n <= 0;
    el.next.disabled = n >= lastView();
  }
  // If the real cover can't load (offline, blocked), fall back to the last drawing and stop offering it.
  el.pic.addEventListener('error', function () {
    if (game && game.view === TURNS) { game.noCover = true; game.view = TURNS - 1; showPic(game.view); }
  });
  function render(quiet) {
    var g = game, t = today();
    if (g.kind === 'archive') {
      el.mode.textContent = 'Archive · ' + niceDate(g.date);
    } else if (g.kind === 'daily') {
      el.mode.textContent = (g.date === t ? 'Daily · ' : 'Archive · ') + niceDate(g.date);
    } else {
      el.mode.textContent = 'Practice · doesn’t count toward your stats';
    }
    el.dailyBtn.hidden = !(g.kind !== 'daily' || g.date !== t) || t < DATA.schedule.start || !(DATA.daily && DATA.daily.ready);
    var theme = g.kind === 'practice' || !g.date ? '' : themeOf(g.date);
    if (g.kind === 'daily' && g.date === t && theme) { el.theme.hidden = false; el.theme.textContent = "Today's theme: " + theme; }
    else { el.theme.hidden = true; el.theme.textContent = ''; }
    paintStreak();
    showPic(g.view, false);
    el.history.innerHTML = '';
    g.plays.forEach(function (p) {
      var li = document.createElement('li'), mark = document.createElement('span'), txt = document.createElement('span');
      if (p.k === 'skip') {
        mark.className = 'sk'; mark.textContent = '–'; mark.setAttribute('aria-label', 'skipped redraw');
        txt.textContent = 'Next redraw';
      } else if (p.k === 'forfeit') {
        mark.className = 'x'; mark.textContent = '✗'; mark.setAttribute('aria-label', 'skipped puzzle');
        txt.textContent = 'Skipped the puzzle'; txt.className = 'skipped';
      } else {
        var a = albumById(p.id), right = p.k === 'hit';
        mark.className = right ? 'ok' : 'x';
        mark.textContent = right ? '✓' : '✗';
        mark.setAttribute('aria-label', right ? 'right' : 'wrong');
        txt.textContent = a ? a.album + ' – ' + a.artist : p.id;
      }
      li.appendChild(mark); li.appendChild(txt);
      el.history.appendChild(li);
    });
    var used = g.plays.length;
    el.left.textContent = g.done ? '' : 'LOOKS ' + '●'.repeat(TURNS - used) + '○'.repeat(used) + '  ' + (TURNS - used) + ' left';
    el.bar.hidden = g.done;
    el.input.disabled = el.go.disabled = g.done;
    el.nextRedraw.disabled = g.done || g.view >= TURNS - 1;
    el.skipPuzzle.disabled = g.done;
    document.querySelector('.rd').style.setProperty('--bar-h', g.done ? '0px' : '');
    fitBarPad();
    closeSugg();
    if (g.done) showResult(); else { el.result.hidden = true; if (!quiet) el.msg.textContent = ''; }
    el.msg.className = 'rd-msg';
    paintFilters();
  }
  function paintFilters() {
    var n = DATA ? practicePool().length : 0;
    var on = filterPanel || !!(game && game.kind === 'practice');
    el.filters.hidden = !on;
    if (!on || !DATA) return;
    var f = store.filters;
    el.fDecade.value = f.decade;
    el.fGenre.value = f.genre;
    el.fDifficulty.value = f.difficulty;
    el.filterCount.textContent = n === 1 ? '1 album' : n + ' albums';
    el.filterEmpty.hidden = n !== 0;
    el.filterStart.disabled = n === 0;
  }
  function squareRow() {
    var sq = '';
    for (var i = 0; i < TURNS; i++) {
      var p = game.plays[i];
      if (!p) sq += '⬜';
      else if (p.k === 'hit') sq += '🟩';
      else if (p.k === 'skip') sq += '🟨';
      else if (p.k === 'forfeit') sq += '⬛';
      else sq += '🟥';
    }
    return sq;
  }
  function outcomeLine() {
    if (game.won) return 'Solved on look ' + game.plays.length + '/6';
    if (game.skipped || game.plays.some(function (p) { return p.k === 'forfeit'; })) return 'Skipped';
    return 'Missed';
  }
  function dayNumber() { return game.num || (dayNum(game.date) - dayNum(DATA.schedule.start) + 1); }
  function shareString() {
    var num = dayNumber();
    var theme = game.kind === 'practice' ? '' : themeOf(game.date);
    var lines = ['Redrawn #' + num + (theme ? ' · ' + theme : ''), squareRow(), outcomeLine()];
    if (game.kind === 'archive') lines.push('Archive');
    lines.push('nathanskown.dev/wip/redrawn/');
    return lines.join('\n');
  }
  function showResult() {
    var a = game.puzzle, n = game.plays.length, skipped = outcomeLine() === 'Skipped';
    el.result.hidden = false;
    el.resultHead.textContent = game.won ? 'Got it in ' + n + (n === 1 ? ' look!' : ' looks!') : skipped ? 'Skipped.' : 'Missed.';
    el.answer.textContent = a.album + ' – ' + a.artist + ' (' + a.year + ')';
    if (game.kind === 'practice' && a.difficulty) {
      var label = a.difficulty.charAt(0).toUpperCase() + a.difficulty.slice(1);
      el.diffTag.hidden = false;
      el.diffTag.textContent = label;
      el.diffTag.setAttribute('aria-label', 'Difficulty ' + label);
    } else {
      el.diffTag.hidden = true;
      el.diffTag.textContent = '';
      el.diffTag.removeAttribute('aria-label');
    }
    el.credit.href = a.creditUrl;
    el.credit.textContent = 'About this album on ' + (a.creditLabel || 'Wikipedia');
    el.listen.hidden = !a.coverLink;
    if (a.coverLink) el.listen.href = a.coverLink;
    var shareable = game.kind === 'daily' || game.kind === 'archive';
    el.shareText.hidden = el.shareBtn.hidden = el.shareImg.hidden = !shareable;
    el.shareText.textContent = shareable ? shareString() : '';
    el.copied.textContent = '';
    el.practiceBtn2.textContent = game.kind === 'practice' ? 'ANOTHER PRACTICE' : 'PLAY PRACTICE';
    el.nextDaily.textContent = game.kind === 'daily' && game.date === today() ? resetText() : '';
    if (!(game.kind === 'daily' && game.date === today())) el.post.hidden = true;
  }
  function say(text, bad) {
    el.msg.textContent = text;
    el.msg.className = 'rd-msg' + (bad ? ' bad' : '');
  }

  /* ---------- guessing ---------- */
  function submit(albumOverride) {
    if (!game || game.done) return;
    var raw = el.input.value;
    var r = albumOverride ? { kind: 'album', album: albumOverride } : M.resolve(DATA.index, raw);
    closeSugg();
    if (!raw.trim() && !albumOverride) { say('Type an album title first, or tap Next redraw to see the next style.', true); return; }
    if (r.kind === 'none') { say('“' + raw.trim() + '” isn’t in the album list. No look used. Pick from the suggestions.', true); return; }
    if (r.kind === 'artist') { say('Which album by ' + r.artist + '? Add the title. No look used.', true); return; }
    if (r.kind === 'pick') { say('More than one album fits. Add the artist (for example “Title by Artist”). No look used.', true); return; }
    var id = r.album.id;
    if (game.guesses.indexOf(id) >= 0) { say('You already tried ' + r.album.album + '. No look used.', true); return; }
    if (game.kind === 'daily') {
      el.input.value = '';
      if (coarse) el.input.blur();
      move({ a: 'guess', album: id }, function () { afterGuess(r.album); });
      return;
    }
    game.guesses.push(id);
    game.plays.push({ k: id === game.puzzle.id ? 'hit' : 'miss', id: id });
    el.input.value = '';
    if (coarse) el.input.blur();
    if (id === game.puzzle.id) {
      game.done = game.won = true;
      el.sr.textContent = 'Right! ' + game.puzzle.album + ' by ' + game.puzzle.artist + '.';
    } else if (game.plays.length >= TURNS) {
      game.done = true;
    }
    afterGuess(r.album);
  }
  // Send one daily move to the server, then draw what it says.
  function move(body, then) {
    if (busy) return;
    busy = true;
    el.go.disabled = el.nextRedraw.disabled = el.skipPuzzle.disabled = true;
    api('play', Object.assign({ sid: game.sid }, body)).then(function (r) {
      busy = false;
      if (!r.sid) {
        render(true);
        say(r.error === 'session_expired' ? 'That game expired. Reload to start today’s again.'
          : r.error === 'already_guessed' ? 'You already tried that album. No look used.'
          : 'Couldn’t reach the server, so no look was used. Try again.', true);
        return;
      }
      fromServer(r);
      then();
    });
  }
  function afterGuess(album) {
    if (game.done) el.sr.textContent = game.won ? 'Right! ' + game.puzzle.album + ' by ' + game.puzzle.artist + '.'
      : 'Out of looks. It was ' + game.puzzle.album + ' by ' + game.puzzle.artist + '.';
    // Only today's daily counts; archive days and practice never touch the stats.
    if (game.done && game.kind === 'daily' && game.date === today()) recordDaily(game);
    persist();
    if (game.done) {
      game.view = lastView();
      render();
      say(game.won ? 'Right! Here’s the real cover.' : 'Out of looks. Here’s the real cover.', !game.won);
      // Show the real cover first; the result box sits right under it.
      el.frame.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      afterDaily(true);
      return;
    }
    game.view = Math.min(game.plays.length, TURNS - 1);
    render(true);
    showPic(game.view, true);
    var st = game.puzzle.styles[game.view];
    say('Not ' + album.album + '. Here it is as: ' + st.label + '.', true);
    el.sr.textContent = 'Wrong. ' + (TURNS - game.plays.length) + ' looks left. New style: ' + st.label + '.';
  }
  function nextRedraw() {
    if (!game || game.done || game.view >= TURNS - 1) return;
    if (game.kind === 'daily') { move({ a: 'redraw' }, afterRedraw); return; }
    game.plays.push({ k: 'skip' });
    afterRedraw();
  }
  function afterRedraw() {
    game.view = Math.min(game.plays.length, TURNS - 1);
    persist();
    render(true);
    showPic(game.view, true);
    var st = game.puzzle.styles[game.view];
    say('Next redraw: ' + st.label + '.');
    el.sr.textContent = 'Next redraw. ' + (TURNS - game.plays.length) + ' looks left. New style: ' + st.label + '.';
  }
  function giveUp() {
    if (!game || game.done) return;
    if (game.kind === 'daily') { move({ a: 'skip' }, afterGiveUp); return; }
    game.plays.push({ k: 'forfeit' });
    game.done = true;
    game.won = false;
    game.skipped = true;
    afterGiveUp();
  }
  function afterGiveUp() {
    if (game.kind === 'daily' && game.date === today()) recordDaily(game);
    persist();
    game.view = lastView();
    render();
    say('Skipped. Here’s the answer, and the real cover.', true);
    el.sr.textContent = 'Skipped. It was ' + game.puzzle.album + ' by ' + game.puzzle.artist + '.';
    el.frame.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    afterDaily(true);
  }

  /* ---------- leaderboard ---------- */
  // A name is kept with a random secret made in this browser; the server lets only that browser post under it.
  function lbSecret() {
    if (!/^[0-9a-f]{32}$/.test(store.lbSecret || '')) {
      var a = new Uint8Array(16);
      (window.crypto || window.msCrypto).getRandomValues(a);
      store.lbSecret = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      save();
    }
    return store.lbSecret;
  }
  // After today's daily ends: post it (automatically once a name is saved, so streaks stay honest), or offer the form.
  function afterDaily(justFinished) {
    if (!game || game.kind !== 'daily' || !game.done || game.date !== today()) return;
    el.post.hidden = false;
    el.postMsg.textContent = '';
    el.postForm.hidden = true;
    if (game.legacy) { el.postNote.textContent = 'This game was played before the leaderboard started, so it isn’t on the board.'; return; }
    if (game.posted) { el.postNote.textContent = 'Your result is on today’s board.'; return; }
    if (game.counted === false) { el.postNote.textContent = 'Only the first game finished on this connection today can go on the board.'; return; }
    if (store.lbName && justFinished) { postResult(store.lbName); return; }
    el.postNote.textContent = game.won ? 'Put your time on today’s board and start a streak.' : 'Post it to keep your streak honest. A miss resets it.';
    el.postForm.hidden = false;
    el.postName.value = store.lbName || '';
  }
  var POST_ERRORS = {
    name_taken: 'Someone else already uses that name. Pick another.', name_not_allowed: 'Pick a different name.',
    bad_name: 'Use 2–16 letters, numbers, spaces, dots or dashes.', name_already_played: 'That name already has a result today.',
    practice_run: 'Only the first game finished on this connection today can go on the board.',
    already_posted: 'Already posted.', too_many: 'Too many posts from this connection today.'
  };
  function postResult(name) {
    el.postMsg.textContent = 'Posting…';
    api('score', { sid: game.sid, name: name, secret: lbSecret() }).then(function (r) {
      if (!r.ok) {
        el.postMsg.textContent = POST_ERRORS[r.error] || 'Couldn’t post right now. Try again in a minute.';
        el.postForm.hidden = !!(r.error === 'practice_run' || r.error === 'already_posted');
        if (!el.postForm.hidden) el.postName.value = name;
        if (r.error === 'already_posted') game.posted = true;
        return;
      }
      store.lbName = name;
      game.posted = true;
      save();
      el.postForm.hidden = true;
      el.postNote.textContent = '';
      el.postMsg.textContent = (r.rank ? 'Posted as ' + name + ': #' + r.rank + ' today. ' : 'Posted as ' + name + '. ') +
        (r.streak ? 'Streak ' + r.streak + ' 🔥' : 'Streak reset.');
    });
  }
  el.postForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = el.postName.value.trim();
    if (name.length < 2) { el.postMsg.textContent = POST_ERRORS.bad_name; return; }
    postResult(name);
  });
  function fmtSecs(n) { n = Math.max(0, n | 0); return Math.floor(n / 60) + ':' + ('0' + (n % 60)).slice(-2); }
  function row(list, cells, mine) {
    var li = document.createElement('li');
    cells.forEach(function (c, i) { var sp = document.createElement('span'); sp.textContent = c; if (i === 1) sp.className = 'nm'; li.appendChild(sp); });
    if (mine) li.className = 'me';
    list.appendChild(li);
  }
  function rowNote(list, text) { row(list, [text]); list.lastChild.className = 'none'; }
  function buildBoard() {
    el.boardToday.innerHTML = el.boardStreak.innerHTML = '';
    el.boardNote.textContent = 'Loading…';
    api('board').then(function (r) {
      if (!r.date) { el.boardNote.textContent = 'The leaderboard couldn’t load right now. Try again in a minute.'; return; }
      var me = (store.lbName || '').toLowerCase();
      (r.today || []).forEach(function (e, i) { row(el.boardToday, [String(i + 1), e.name, e.looks + (e.looks === 1 ? ' look' : ' looks'), fmtSecs(e.secs)], e.name.toLowerCase() === me); });
      (r.streaks || []).forEach(function (e, i) { row(el.boardStreak, [String(i + 1), e.name, '🔥 ' + e.n, 'best ' + e.best], e.name.toLowerCase() === me); });
      if (!el.boardToday.children.length) rowNote(el.boardToday, 'No one has posted a score today.');
      if (!el.boardStreak.children.length) rowNote(el.boardStreak, 'No streaks yet.');
      el.boardNote.textContent = niceDate(r.date) + ' · ' + r.solved + ' of ' + r.posted + ' posted players solved it. Ranked by fewest looks, then time. Streaks count days in a row solved and posted.';
    });
  }
  function openBoard(opener) { buildBoard(); openDialog(el.board, opener); }
  el.boardBtn.addEventListener('click', function () { openBoard(el.boardBtn); });
  el.boardBtn2.addEventListener('click', function () { openBoard(el.boardBtn2); });

  /* ---------- autocomplete (opens above the field so the keyboard never hides it) ---------- */
  function closeSugg() {
    sugg = []; active = -1;
    el.sugg.hidden = true; el.sugg.innerHTML = '';
    el.input.setAttribute('aria-expanded', 'false');
    el.input.removeAttribute('aria-activedescendant');
  }
  function openSugg() {
    sugg = M.suggest(DATA.index, el.input.value, 6);
    active = -1;
    el.sugg.innerHTML = '';
    if (!sugg.length) { closeSugg(); return; }
    sugg.forEach(function (a, i) {
      var li = document.createElement('li'), b = document.createElement('span'), s = document.createElement('small');
      li.id = 'sg' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
      b.textContent = a.album; s.textContent = a.artist + ' · ' + a.year;
      li.appendChild(b); li.appendChild(s);
      li.addEventListener('mousedown', function (e) { e.preventDefault(); });
      li.addEventListener('click', function () { choose(a); });
      el.sugg.appendChild(li);
    });
    el.sugg.hidden = false;
    el.input.setAttribute('aria-expanded', 'true');
  }
  function mark(i) {
    active = i;
    Array.prototype.forEach.call(el.sugg.children, function (li, j) { li.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
    if (i >= 0) { el.input.setAttribute('aria-activedescendant', 'sg' + i); el.sugg.children[i].scrollIntoView({ block: 'nearest' }); }
    else el.input.removeAttribute('aria-activedescendant');
  }
  // choosing a suggestion only fills the box; the guess goes in on GO or Enter (one mis-tap can't cost a look)
  function choose(a) { el.input.value = a.album; picked = a; closeSugg(); el.input.focus(); }
  el.input.addEventListener('input', function () { picked = null; openSugg(); });
  el.input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' && sugg.length) { e.preventDefault(); mark((active + 1) % sugg.length); }
    else if (e.key === 'ArrowUp' && sugg.length) { e.preventDefault(); mark(active <= 0 ? sugg.length - 1 : active - 1); }
    else if (e.key === 'Escape') { if (sugg.length) { e.preventDefault(); closeSugg(); } }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(sugg[active]); }
  });
  el.input.addEventListener('blur', function () { setTimeout(closeSugg, 150); });
  el.bar.addEventListener('submit', function (e) {
    e.preventDefault();
    var a = picked && el.input.value === picked.album ? picked : null;
    picked = null; submit(a);
  });

  /* the page ends with room for the whole guess bar, measured, so it never sits over the last buttons */
  function fitBarPad() { document.querySelector('.rd').style.setProperty('--bar-pad', (el.bar.hidden ? 0 : el.bar.offsetHeight) + 'px'); }
  if (window.ResizeObserver) new ResizeObserver(fitBarPad).observe(el.bar);
  window.addEventListener('resize', fitBarPad);

  /* keep the guess bar above the phone keyboard */
  if (window.visualViewport) {
    var vv = window.visualViewport, root = document.querySelector('.rd');
    var fit = function () { root.style.setProperty('--kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px'); };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  }

  /* ---------- buttons ---------- */
  el.prev.addEventListener('click', function () { if (game.view > 0) { game.view--; showPic(game.view); } });
  el.next.addEventListener('click', function () { if (game.view < lastView()) { game.view++; showPic(game.view); } });
  el.nextRedraw.addEventListener('click', nextRedraw);
  el.skipPuzzle.addEventListener('click', function () {
    if (!game || game.done) return;
    $('skipAskText').textContent = game.kind === 'daily' ? 'This ends the puzzle and counts as a loss.'
      : 'This ends the round. Practice and archive games don\u2019t count toward your stats.';
    openDialog(el.skipAsk, el.skipPuzzle);
  });
  el.skipAsk.addEventListener('close', function () { if (el.skipAsk.returnValue === 'yes') giveUp(); });
  el.practiceBtn.addEventListener('click', function () { if (startPractice(game && game.kind === 'practice')) focusTop(); });
  el.practiceBtn2.addEventListener('click', function () { if (startPractice(true)) focusTop(); });
  function onFilterChange() {
    store.filters.decade = el.fDecade.value;
    store.filters.genre = el.fGenre.value;
    store.filters.difficulty = el.fDifficulty.value;
    save();
    paintFilters();
  }
  el.fDecade.addEventListener('change', onFilterChange);
  el.fGenre.addEventListener('change', onFilterChange);
  el.fDifficulty.addEventListener('change', onFilterChange);
  el.filterStart.addEventListener('click', function () { if (!el.filterStart.disabled && startPractice(true)) focusTop(); });
  el.dailyBtn.addEventListener('click', function () { startDaily(today()); focusTop(); });
  function syncBar() { document.body.classList.toggle('panel-open', !!document.querySelector('dialog[open]')); }
  function openDialog(dlg, opener) {
    dlg._back = opener || document.activeElement;
    if (dlg.showModal && !dlg.open) dlg.showModal();
    dlg.scrollTop = 0; // focusing CLOSE scrolls a tall window down; start at its top
    syncBar();
    var title = dlg.querySelector('h2');
    if (title) el.sr.textContent = title.textContent;
  }
  document.querySelectorAll('dialog').forEach(function (dlg) {
    dlg.addEventListener('close', function () {
      if (dlg === el.help && !store.seenHelp) { store.seenHelp = true; save(); }
      syncBar();
      if (dlg._back && dlg._back.focus) dlg._back.focus();
    });
  });
  el.helpBtn.addEventListener('click', function () { openDialog(el.help, el.helpBtn); });
  el.helpClose.addEventListener('click', function () { el.help.close(); });
  // After a game, the arrow keys flip through the styles (unless you're typing).
  document.addEventListener('keydown', function (e) {
    if (!game || !game.done || e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
    if (e.key === 'ArrowLeft' && !el.prev.disabled) { e.preventDefault(); el.prev.click(); }
    else if (e.key === 'ArrowRight' && !el.next.disabled) { e.preventDefault(); el.next.click(); }
  });
  el.streak.addEventListener('click', function () { buildStats(); openDialog(el.stats, el.streak); });
  el.statsBtn.addEventListener('click', function () { buildStats(); openDialog(el.stats, el.statsBtn); });
  el.shareBtn.addEventListener('click', function () {
    var text = shareString(), done = function () { el.copied.textContent = 'Copied. Paste it anywhere.'; };
    var fallback = function () {
      var r = document.createRange(); r.selectNodeContents(el.shareText);
      var s = getSelection(); s.removeAllRanges(); s.addRange(r);
      try { if (document.execCommand('copy')) { done(); return; } } catch (e) { /* use the selection */ }
      el.copied.textContent = 'Selected. Copy it with your device’s copy command.';
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  });
  function copyShareText() {
    var text = shareString();
    var done = function () { el.copied.textContent = 'Copied. Paste it anywhere.'; el.sr.textContent = 'Result copied.'; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { el.copied.textContent = text; });
    else { el.copied.textContent = text; }
  }
  el.shareImg.addEventListener('click', function () {
    if (!game || game.kind === 'practice') return;
    drawShareCard(function (blob) {
      var file = new File([blob], 'redrawn.png', { type: 'image/png' });
      var payload = { files: [file], text: shareString() };
      if (navigator.canShare && navigator.canShare(payload)) {
        navigator.share(payload).catch(function () { copyShareText(); });
      } else copyShareText();
    });
  });
  function drawShareCard(done) {
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas');
      c.width = c.height = 1080;
      var x = c.getContext('2d');
      x.fillStyle = '#020402';
      x.fillRect(0, 0, 1080, 1080);
      x.save();
      x.filter = 'blur(28px)';
      var scale = Math.max(1080 / img.width, 1080 / img.height) * 1.2;
      var w = img.width * scale, h = img.height * scale;
      x.drawImage(img, (1080 - w) / 2, (1080 - h) / 2, w, h);
      x.restore();
      x.fillStyle = 'rgba(2,4,2,.62)';
      x.fillRect(0, 0, 1080, 1080);
      x.textAlign = 'center';
      x.fillStyle = '#8dff9c';
      x.font = '96px VT323, monospace';
      var num = dayNumber();
      x.fillText('REDRAWN #' + num, 540, 200);
      var theme = themeOf(game.date);
      x.fillStyle = '#d6ffdc';
      x.font = '36px "IBM Plex Mono", monospace';
      if (theme) x.fillText(theme, 540, 270);
      x.font = '54px "IBM Plex Mono", monospace';
      x.fillStyle = '#8dff9c';
      x.fillText(squareRow(), 540, 560);
      x.font = '40px "IBM Plex Mono", monospace';
      x.fillText(outcomeLine(), 540, 660);
      if (game.kind === 'archive') x.fillText('Archive', 540, 730);
      x.fillStyle = '#7fc78a';
      x.font = '32px "IBM Plex Mono", monospace';
      x.fillText('nathanskown.dev/wip/redrawn/', 540, 980);
      c.toBlob(function (blob) { done(blob); }, 'image/png');
    };
    img.src = game.puzzle.styles[0].src;
  }
  function focusTop() {
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (!coarse && !game.done) el.input.focus();
  }

  function buildStats() {
    var st = store.stats;
    var cells = [
      ['Played', st.played || 0],
      ['Win %', st.played ? Math.round(100 * st.wins / st.played) : 0],
      ['Streak', liveStreak()],
      ['Best', st.best || 0]
    ];
    el.statsGrid.innerHTML = '';
    cells.forEach(function (c) {
      var d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = c[0]; dd.textContent = c[1];
      d.appendChild(dt); d.appendChild(dd); el.statsGrid.appendChild(d);
    });
    var rows = st.dist.map(function (n, i) { return [String(i + 1), n]; }).concat([['Skip', st.skipped || 0], ['Miss', st.missed || 0]]);
    var max = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat([1]));
    el.dist.innerHTML = '';
    rows.forEach(function (r) {
      var li = document.createElement('li'), lab = document.createElement('span'), bar = document.createElement('b');
      lab.textContent = r[0];
      bar.textContent = String(r[1]);
      bar.style.width = 'calc(24px + ' + Math.round(70 * r[1] / max) + '%)';
      if (game && game.kind === 'daily' && game.won && game.date === today() && String(game.plays.length) === r[0]) bar.className = 'on';
      li.appendChild(lab); li.appendChild(bar);
      el.dist.appendChild(li);
    });
    paintMonth();
  }
  function paintMonth() {
    var t = today(), y = +t.slice(0, 4), m = +t.slice(5, 7);
    var first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    var dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    el.cal.innerHTML = '';
    el.cal.setAttribute('aria-label', 'Played days in ' + new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
    'SMTWTFS'.split('').forEach(function (ch) {
      var s = document.createElement('span'); s.textContent = ch; el.cal.appendChild(s);
    });
    for (var i = 0; i < first; i++) el.cal.appendChild(document.createElement('i'));
    for (var day = 1; day <= dim; day++) {
      var key = y + '-' + String(m).padStart(2, '0') + '-' + String(day).padStart(2, '0');
      var cell = document.createElement('i');
      cell.textContent = String(day);
      var rec = store.days[key];
      if (rec && (rec.done || (rec.plays && rec.plays.length) || (rec.guesses && rec.guesses.length))) cell.className = 'on';
      if (key === t) cell.className = (cell.className ? cell.className + ' ' : '') + 'today';
      el.cal.appendChild(cell);
    }
  }

  /* ---------- boot ---------- */
  function getJSON(path) { return fetch(path, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); }); }
  var arch = /[?&]archive=(\d{4}-\d{2}-\d{2})/.exec(location.search);
  Promise.all([getJSON('data/puzzles.json'), getJSON('data/catalog.json'), api('today'), arch ? api('archive') : null]).then(function (res) {
    var puzzles = {}, order = [], daily = res[2] && res[2].date ? res[2] : null, past = {};
    res[0].puzzles.forEach(function (p) { puzzles[p.id] = p; order.push(p.id); });
    ((res[3] && res[3].days) || []).forEach(function (d) { past[d.date] = d; });
    DATA = { puzzles: puzzles, order: order, albums: res[1].albums, index: M.build(res[1].albums), daily: daily, past: past,
      schedule: { start: (daily && daily.start) || (res[3] && res[3].start) || '9999-12-31' } };
    var t = today();
    if (arch && arch[1] < t && arch[1] >= DATA.schedule.start && startArchive(arch[1])) {
      say('Archive. This play doesn’t change your streak.');
    } else if (!daily) {
      dailyFailed(null);
    } else if (t < DATA.schedule.start) {
      startPractice(false);
    } else if (!startDaily(t)) {
      startPractice(false);
      say('No daily for today. Practice is open.');
    } else if (themeOf(t)) {
      el.sr.textContent = "Today's theme: " + themeOf(t);
    }
    paintStreak();
    if (!store.seenHelp) openDialog(el.help, el.helpBtn);
    else if (!coarse && game && !game.done) el.input.focus({ preventScroll: true });
  }).catch(function () {
    el.mode.textContent = 'Couldn’t load today’s cover. Check your connection and reload.';
    el.input.disabled = el.go.disabled = true;
  });
})();
