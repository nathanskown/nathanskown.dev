/* Redrawn: turning a typed guess into a catalog album.
 * Mirrors the Music games' normalizing (music/assets/common.js MX.norm / MX.fuzzyEq) without depending on them.
 * Works in a browser (window.RedrawnMatch) and in Node (module.exports) for the tests.
 */
(function (root) {
  'use strict';

  var WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  var ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };

  // Lowercase, strip accents, drop (parentheticals), [brackets], " - Remastered" tails and feat. credits,
  // & -> and, punctuation out, one space between words.
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\(.*?\)|\[.*?\]/g, ' ')
      .replace(/\s[-–—]\s.*$/, ' ')
      .replace(/\b(feat|ft)\.?\s.*$/, ' ')
      .replace(/&/g, ' and ')
      .replace(/[.']/g, '')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  // Numbers meet in the middle (IV = 4 = four) and a leading "the" never matters.
  function key(s) {
    var words = norm(s).split(' ').filter(Boolean).map(function (w) {
      if (WORDS[w]) return String(WORDS[w]);
      if (ROMAN[w] && w !== 'i' && w !== 'x' && w !== 'v') return String(ROMAN[w]);
      return w;
    });
    if (words[0] === 'the' && words.length > 1) words.shift();
    return words.join(' ');
  }
  function lev(a, b) {
    var m = a.length, n = b.length, prev = [], cur, i, j;
    if (!m) return n;
    if (!n) return m;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  // About one typo per six characters of the target; short titles must be exact.
  function close(g, t) {
    if (!g || !t) return false;
    if (g === t) return true;
    return lev(g, t) <= Math.floor(t.length / 6);
  }

  function build(albums) {
    return albums.map(function (a) {
      var titles = [a.album].concat(a.aliases || []).map(key).filter(Boolean);
      var artists = [a.artist].concat(a.artistAliases || []).map(key).filter(Boolean);
      return { a: a, titles: uniq(titles), artists: uniq(artists) };
    });
  }
  function uniq(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }); }

  function titleHits(index, t) {
    if (!t) return [];
    var exact = index.filter(function (e) { return e.titles.indexOf(t) >= 0; });
    if (exact.length) return exact;
    return index.filter(function (e) { return e.titles.some(function (x) { return close(t, x); }); });
  }
  function artistOk(e, ar) { return e.artists.some(function (x) { return close(ar, x); }); }

  /* Read a guess. Returns one of:
   *   { kind: 'album', album }            a catalog album (the caller decides right or wrong)
   *   { kind: 'artist', artist, albums }  only an artist was typed; ask which album (no turn used)
   *   { kind: 'pick', albums }            the title fits more than one album; ask which (no turn used)
   *   { kind: 'none' }                    not in the album list (no turn used)
   */
  function resolve(index, raw) {
    var text = String(raw || '').trim();
    if (!key(text)) return { kind: 'none' };
    var tries = [];
    // "Album - Artist", "Album by Artist", "Artist: Album".
    // Try every separator, not just the first, so a title that contains "by" still matches.
    var sep = /\s+(?:[-–—]|by)\s+/ig, cut;
    while ((cut = sep.exec(text))) {
      var left = text.slice(0, cut.index), right = text.slice(cut.index + cut[0].length);
      if (left && right) tries.push([key(left), key(right)], [key(right), key(left)]);
    }
    var m = text.match(/^(.+?)\s*:\s*(.+)$/);
    if (m) tries.push([key(m[2]), key(m[1])]);
    var whole = key(text);
    // "Artist Album" or "Album Artist" with no separator
    index.forEach(function (e) {
      e.artists.forEach(function (ar) {
        if (whole.indexOf(ar + ' ') === 0) tries.push([whole.slice(ar.length + 1), ar]);
        if (whole.length > ar.length && whole.slice(-(ar.length + 1)) === ' ' + ar) tries.push([whole.slice(0, -(ar.length + 1)), ar]);
      });
    });
    for (var i = 0; i < tries.length; i++) {
      var hits = titleHits(index, tries[i][0]).filter(function (e) { return artistOk(e, tries[i][1]); });
      if (hits.length === 1) return { kind: 'album', album: hits[0].a };
    }
    // the whole thing as a title
    var t = titleHits(index, whole);
    if (t.length === 1) return { kind: 'album', album: t[0].a };
    if (t.length > 1) {
      // A title that is also an artist name (Weezer by Weezer) is fine when only one album has it as its real title.
      var real = t.filter(function (e) { return e.titles[0] === whole; });
      if (real.length === 1 && !index.some(function (e) { return e !== real[0] && artistOk(e, whole) && e.titles[0] !== whole; })) return { kind: 'album', album: real[0].a };
      if (real.length === 1) return { kind: 'album', album: real[0].a };
      return { kind: 'pick', albums: t.map(function (e) { return e.a; }) };
    }
    // only an artist
    var by = index.filter(function (e) { return artistOk(e, whole); });
    if (by.length) return { kind: 'artist', artist: by[0].a.artist, albums: by.map(function (e) { return e.a; }) };
    // part of a title, in whole words ("crimson king"), or with the spaces off ("college drop out")
    var bare = whole.replace(/ /g, '');
    if (bare.length >= 4) {
      var part = index.filter(function (e) {
        return e.titles.some(function (x) {
          return (' ' + x + ' ').indexOf(' ' + whole + ' ') >= 0 || (bare.length >= 6 && x.replace(/ /g, '').indexOf(bare) >= 0);
        });
      });
      if (part.length === 1) return { kind: 'album', album: part[0].a };
      if (part.length > 1) return { kind: 'pick', albums: part.map(function (e) { return e.a; }) };
    }
    return { kind: 'none' };
  }

  // Autocomplete: albums whose title, alias or artist contains what was typed (2+ characters), best first.
  function suggest(index, raw, limit) {
    var q = key(raw);
    if (q.length < 2) return [];
    var scored = [];
    index.forEach(function (e) {
      var best = 99;
      e.titles.forEach(function (t, i) {
        var at = t.indexOf(q);
        if (at === 0) best = Math.min(best, i ? 2 : 0);
        else if (at > 0 && t.charAt(at - 1) === ' ') best = Math.min(best, i ? 3 : 1);
        else if (at > 0) best = Math.min(best, 5);
      });
      e.artists.forEach(function (a) {
        var at = a.indexOf(q);
        if (at === 0 || (at > 0 && a.charAt(at - 1) === ' ')) best = Math.min(best, 4);
      });
      if (best < 99) scored.push([best, e.a]);
    });
    scored.sort(function (x, y) { return x[0] - y[0] || x[1].album.localeCompare(y[1].album); });
    return scored.slice(0, limit || 6).map(function (s) { return s[1]; });
  }

  var api = { norm: norm, key: key, lev: lev, close: close, build: build, resolve: resolve, suggest: suggest };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RedrawnMatch = api;
})(typeof window !== 'undefined' ? window : this);
