/* Redrawn: a daily album-cover game. One cover a day (US Central date), six art styles, six guesses.
 * Files: data/puzzles.json (the drawings), data/catalog.json (every album a guess can name), data/schedule.json (date -> puzzle).
 * Progress and stats live in this browser only (localStorage "nskn.redrawn.v1").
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
    archive: $('archive'), archiveNote: $('archiveNote'), archiveList: $('archiveList'),
    bar: $('bar'), input: $('guess'), go: $('go'), listen: $('listen'), sugg: $('sugg'), left: $('left'), sr: $('sr'),
    help: $('help'), helpBtn: $('helpBtn'), helpClose: $('helpClose'), statsBtn: $('statsBtn'), stats: $('stats'),
    statsGrid: $('statsGrid'), dist: $('dist')
  };
  var coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;

  var DATA = null;          // { puzzles: {id: puzzle}, order: [ids], albums: [...], index, schedule }
  var store = load();
  var game = null;          // the game on screen: { kind: 'daily'|'practice', date?, puzzle, guesses: [albumId], done, won, view }
  var sugg = [], active = -1;

  /* ---------- dates (US Central, like the Music dailies) ---------- */
  function centralToday() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }
  }
  // Local testing only: ?day=YYYY-MM-DD pretends it is that date. Ignored on the live site.
  function today() {
    var h = location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || h === '' || /\.localhost$/.test(h)) {
      var m = /[?&]day=(\d{4}-\d{2}-\d{2})/.exec(location.search);
      if (m) return m[1];
    }
    return centralToday();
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
  // After the hand-made schedule runs out, every 30-day lap is a fixed shuffle of all puzzles (same for everyone).
  function rng(seed) { return function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }
  function puzzleIdFor(date) {
    var s = DATA.schedule, days = s.days;
    if (days[date]) return days[date];
    var keys = Object.keys(days).sort(), last = keys[keys.length - 1];
    if (date < s.start) return null;
    var n = DATA.order.length, past = dayNum(date) - dayNum(last) - 1, lap = Math.floor(past / n);
    var ids = DATA.order.slice(), r = rng(7919 + lap * 104729);
    for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    return ids[past % n];
  }

  /* ---------- saved progress ---------- */
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (s && s.v === 1) return s;
    } catch (e) { /* blocked or broken: start fresh */ }
    return { v: 1, days: {}, practice: null, stats: { played: 0, wins: 0, streak: 0, best: 0, lastWin: null, dist: [0, 0, 0, 0, 0, 0] } };
  }
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(store)); } catch (e) { /* storage blocked: progress lasts this visit only */ } }
  function liveStreak() {
    var st = store.stats, t = today();
    return st.lastWin && (st.lastWin === t || st.lastWin === addDays(t, -1)) ? st.streak : 0;
  }
  function recordDaily(g) {
    var st = store.stats;
    st.played++;
    if (g.won) {
      st.wins++;
      st.dist[g.plays.length - 1]++;
      st.streak = st.lastWin === addDays(g.date, -1) ? st.streak + 1 : 1;
      st.best = Math.max(st.best, st.streak);
      st.lastWin = g.date;
    } else {
      st.streak = 0;
    }
  }

  /* ---------- starting a game ---------- */
  function startDaily(date, quiet) {
    var id = puzzleIdFor(date);
    if (!id || !DATA.puzzles[id]) return false;
    var saved = store.days[date] || { id: id, guesses: [], done: false, won: false };
    game = { kind: 'daily', date: date, puzzle: DATA.puzzles[id], guesses: (saved.guesses || []).slice(), plays: playsFrom(saved), done: saved.done, won: saved.won };
    game.view = game.done ? lastView() : Math.min(game.plays.length, TURNS - 1);
    render(quiet);
    return true;
  }
  function practicePool() {
    var t = today(), played = [];
    Object.keys(DATA.schedule.days).forEach(function (d) { if (d < t) played.push(DATA.schedule.days[d]); });
    // Before the daily has run long enough, practice can use any cover except today's.
    var pool = played.length >= 5 ? played : DATA.order.slice();
    var todays = puzzleIdFor(t);
    return pool.filter(function (id, i) { return id !== todays && pool.indexOf(id) === i && DATA.puzzles[id]; });
  }
  function startPractice(forceNew) {
    var p = store.practice;
    if (forceNew || !p || !DATA.puzzles[p.id] || p.done) {
      var pool = practicePool(), last = p && p.id;
      var pick = pool.filter(function (id) { return id !== last; });
      if (!pick.length) pick = pool;
      // A brand-new player's first practice is a fair, middle-difficulty cover; after that it's random.
      var first = !p && !Object.keys(store.days).length && pick.indexOf(FIRST_PRACTICE) >= 0;
      p = store.practice = { id: first ? FIRST_PRACTICE : pick[Math.floor(Math.random() * pick.length)], guesses: [], plays: [], done: false, won: false };
      save();
    }
    game = { kind: 'practice', puzzle: DATA.puzzles[p.id], guesses: (p.guesses || []).slice(), plays: playsFrom(p), done: p.done, won: p.won };
    game.view = game.done ? lastView() : Math.min(game.plays.length, TURNS - 1);
    render();
  }
  // Older saves only stored album guesses. A next-redraw is a look with no album, kept in order with the guesses.
  function playsFrom(saved) {
    if (saved.plays && saved.plays.length) return saved.plays.map(function (p) { return { k: p.k, id: p.id }; });
    return (saved.guesses || []).map(function (id, i) {
      return { k: saved.won && i === saved.guesses.length - 1 ? 'hit' : 'miss', id: id };
    });
  }
  function persist() {
    var rec = { id: game.puzzle.id, guesses: game.guesses.slice(), plays: game.plays.map(function (p) { return { k: p.k, id: p.id }; }), done: game.done, won: game.won };
    if (game.kind === 'daily') store.days[game.date] = rec; else store.practice = rec;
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
    if (g.kind === 'daily') {
      el.mode.textContent = (g.date === t ? 'Daily · ' : 'Archive · ') + niceDate(g.date);
    } else {
      el.mode.textContent = 'Practice · doesn’t count toward your stats' + (t < DATA.schedule.start ? ' · daily starts ' + niceDate(DATA.schedule.start) : '');
    }
    el.dailyBtn.hidden = !(g.kind !== 'daily' || g.date !== t) || t < DATA.schedule.start;
    showPic(g.view, false);
    el.history.innerHTML = '';
    g.plays.forEach(function (p) {
      var li = document.createElement('li'), mark = document.createElement('span'), txt = document.createElement('span');
      if (p.k === 'skip') {
        mark.className = 'sk'; mark.textContent = '–'; mark.setAttribute('aria-label', 'skipped redraw');
        txt.textContent = 'Next redraw';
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
    el.nextRedraw.disabled = g.done || g.view >= g.puzzle.styles.length - 1;
    el.skipPuzzle.disabled = g.done;
    document.querySelector('.rd').style.setProperty('--bar-h', g.done ? '0px' : '');
    closeSugg();
    if (g.done) showResult(); else { el.result.hidden = true; if (!quiet) el.msg.textContent = ''; }
    el.msg.className = 'rd-msg';
  }
  function shareString() {
    var sq = '';
    for (var i = 0; i < TURNS; i++) {
      var p = game.plays[i];
      if (!p) sq += '⬜';
      else if (p.k === 'hit') sq += '🟩';
      else if (p.k === 'skip') sq += '🟨';
      else sq += '⬛';
    }
    var num = dayNum(game.date) - dayNum(DATA.schedule.start) + 1;  // same for everyone on that Central date
    return 'Redrawn #' + num + ' ' + game.date + '\n' + sq + '\nnathanskown.dev/wip/redrawn/';
  }
  function showResult() {
    var a = game.puzzle, n = game.plays.length;
    el.result.hidden = false;
    el.resultHead.textContent = game.won ? 'Got it in ' + n + (n === 1 ? ' look!' : ' looks!') : 'Not this time.';
    el.answer.textContent = a.album + ' – ' + a.artist + ' (' + a.year + ')';
    el.credit.href = a.creditUrl;
    el.credit.textContent = 'About this album on ' + (a.creditLabel || 'Wikipedia');
    el.listen.hidden = !a.coverLink;
    if (a.coverLink) el.listen.href = a.coverLink;
    var daily = game.kind === 'daily';
    el.shareText.hidden = el.shareBtn.hidden = !daily;
    el.shareText.textContent = daily ? shareString() : '';
    el.copied.textContent = '';
    el.practiceBtn2.textContent = game.kind === 'practice' ? 'ANOTHER PRACTICE' : 'PLAY PRACTICE';
    el.nextDaily.textContent = daily && game.date === today() ? resetText() : '';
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
    game.guesses.push(id);
    game.plays.push({ k: id === game.puzzle.id ? 'hit' : 'miss', id: id });
    el.input.value = '';
    if (coarse) el.input.blur();
    if (id === game.puzzle.id) {
      game.done = game.won = true;
      el.sr.textContent = 'Right! ' + game.puzzle.album + ' by ' + game.puzzle.artist + '.';
    } else if (game.plays.length >= TURNS) {
      game.done = true;
      el.sr.textContent = 'Out of looks. It was ' + game.puzzle.album + ' by ' + game.puzzle.artist + '.';
    }
    // Only today's daily counts; archive days and practice never touch the stats.
    if (game.done && game.kind === 'daily' && game.date === today()) recordDaily(game);
    persist();
    if (game.done) {
      game.view = lastView();
      render();
      say(game.won ? 'Right! Here’s the real cover.' : 'Out of looks. Here’s the real cover.', !game.won);
      // Show the real cover first; the result box sits right under it.
      el.frame.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    game.view = Math.min(game.plays.length, TURNS - 1);
    render(true);
    showPic(game.view, true);
    var st = game.puzzle.styles[game.view];
    say('Not ' + r.album.album + '. Here it is as: ' + st.label + '.', true);
    el.sr.textContent = 'Wrong. ' + (TURNS - game.plays.length) + ' looks left. New style: ' + st.label + '.';
  }
  function nextRedraw() {
    if (!game || game.done || game.view >= game.puzzle.styles.length - 1) return;
    game.plays.push({ k: 'skip' });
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
    game.done = true;
    game.won = false;
    if (game.kind === 'daily' && game.date === today()) recordDaily(game);
    persist();
    game.view = lastView();
    render();
    say('Skipped. Here’s the answer, and the real cover.', true);
    el.sr.textContent = 'Skipped. It was ' + game.puzzle.album + ' by ' + game.puzzle.artist + '.';
    el.frame.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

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
      li.addEventListener('click', function () { el.input.value = a.album; submit(a); });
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
  el.input.addEventListener('input', openSugg);
  el.input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' && sugg.length) { e.preventDefault(); mark((active + 1) % sugg.length); }
    else if (e.key === 'ArrowUp' && sugg.length) { e.preventDefault(); mark(active <= 0 ? sugg.length - 1 : active - 1); }
    else if (e.key === 'Escape') { if (sugg.length) { e.preventDefault(); closeSugg(); } }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); var a = sugg[active]; el.input.value = a.album; submit(a); }
  });
  el.input.addEventListener('blur', function () { setTimeout(closeSugg, 150); });
  el.bar.addEventListener('submit', function (e) { e.preventDefault(); submit(); });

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
    if (el.skipAsk.showModal) el.skipAsk.showModal();
  });
  el.skipAsk.addEventListener('close', function () { if (el.skipAsk.returnValue === 'yes') giveUp(); });
  el.practiceBtn.addEventListener('click', function () { startPractice(game && game.kind === 'practice'); focusTop(); });
  el.practiceBtn2.addEventListener('click', function () { startPractice(true); focusTop(); });
  el.dailyBtn.addEventListener('click', function () { startDaily(today()); focusTop(); });
  el.helpBtn.addEventListener('click', function () { toggleHelp(el.help.hidden); });
  el.helpClose.addEventListener('click', function () { toggleHelp(false); el.helpBtn.focus(); });
  function toggleHelp(open) {
    el.help.hidden = !open;
    el.helpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (!open && !store.seenHelp) { store.seenHelp = true; save(); }
  }
  // After a game, the arrow keys flip through the styles (unless you're typing).
  document.addEventListener('keydown', function (e) {
    if (!game || !game.done || e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) return;
    if (e.key === 'ArrowLeft' && !el.prev.disabled) { e.preventDefault(); el.prev.click(); }
    else if (e.key === 'ArrowRight' && !el.next.disabled) { e.preventDefault(); el.next.click(); }
  });
  el.archiveBtn.addEventListener('click', function () {
    var open = el.archive.hidden;
    el.archive.hidden = !open;
    el.archiveBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) buildArchive();
  });
  el.statsBtn.addEventListener('click', function () { buildStats(); if (el.stats.showModal) el.stats.showModal(); else el.stats.setAttribute('open', ''); });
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
  function focusTop() {
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (!coarse && !game.done) el.input.focus();
  }

  function buildArchive() {
    var t = today(), start = DATA.schedule.start;
    el.archiveList.innerHTML = '';
    if (t < start) { el.archiveNote.textContent = 'The daily starts on ' + niceDate(start) + '. Past days will show up here.'; return; }
    el.archiveNote.textContent = 'Past days. Playing one here doesn’t change your stats.';
    for (var d = t; d >= start; d = addDays(d, -1)) {
      var li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span');
      var rec = store.days[d];
      b.type = 'button';
      b.textContent = niceDate(d) + (d === t ? ' (today) ' : ' ');
      s.textContent = !rec || !rec.guesses.length ? 'not played' : !rec.done ? 'in progress' : rec.won ? 'won in ' + rec.guesses.length : 'missed';
      b.appendChild(s);
      b.addEventListener('click', (function (day) { return function () { startDaily(day); focusTop(); }; })(d));
      li.appendChild(b);
      el.archiveList.appendChild(li);
    }
  }
  function buildStats() {
    var st = store.stats;
    var cells = [['Played', st.played], ['Win %', st.played ? Math.round(100 * st.wins / st.played) : 0], ['Streak', liveStreak()], ['Best', st.best], ['Wins', st.wins]];
    el.statsGrid.innerHTML = '';
    cells.forEach(function (c) {
      var d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = c[0]; dd.textContent = c[1];
      d.appendChild(dt); d.appendChild(dd); el.statsGrid.appendChild(d);
    });
    var max = Math.max.apply(null, st.dist.concat([1]));
    el.dist.innerHTML = '';
    st.dist.forEach(function (n, i) {
      var li = document.createElement('li'), lab = document.createElement('span'), bar = document.createElement('b');
      lab.textContent = String(i + 1);
      bar.textContent = String(n);
      bar.style.width = 'calc(24px + ' + Math.round(70 * n / max) + '%)';
      if (game && game.kind === 'daily' && game.won && game.date === today() && game.plays.length === i + 1) bar.className = 'on';
      li.appendChild(lab); li.appendChild(bar);
      el.dist.appendChild(li);
    });
  }

  /* ---------- boot ---------- */
  function getJSON(path) { return fetch(path, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); }); }
  Promise.all([getJSON('data/puzzles.json'), getJSON('data/catalog.json'), getJSON('data/schedule.json')]).then(function (res) {
    var puzzles = {}, order = [];
    res[0].puzzles.forEach(function (p) { puzzles[p.id] = p; order.push(p.id); });
    DATA = { puzzles: puzzles, order: order, albums: res[1].albums, index: M.build(res[1].albums), schedule: res[2] };
    var t = today();
    if (t < DATA.schedule.start) {
      startPractice(false);
      say('The daily starts on ' + niceDate(DATA.schedule.start) + '. Warm up with practice until then.');
    } else {
      startDaily(t);
    }
    if (!store.seenHelp) toggleHelp(true);  // first visit: show how to play once
    else if (!coarse && !game.done) el.input.focus({ preventScroll: true });
  }).catch(function () {
    el.mode.textContent = 'Couldn’t load today’s cover. Check your connection and reload.';
    el.input.disabled = el.go.disabled = true;
  });
})();
