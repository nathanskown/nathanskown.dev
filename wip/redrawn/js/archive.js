/* Past Redrawn dailies, newest first. Future days are never listed. The day changes at midnight US Central. */
(function () {
  'use strict';
  var SKEY = 'nskn.redrawn.v1';
  function centralToday() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    }
  }
  function dayNum(k) { var p = k.split('-'); return Math.round(Date.UTC(+p[0], p[1] - 1, +p[2]) / 864e5); }
  function keyOf(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  function addDays(k, n) { return keyOf(dayNum(k) + n); }
  function niceDate(k) {
    var p = k.split('-');
    return new Date(Date.UTC(+p[0], p[1] - 1, +p[2])).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  }
  function entry(e) { return !e ? null : (typeof e === 'string' ? { id: e, theme: '' } : { id: e.id, theme: e.theme || '' }); }
  function resultText(rec) {
    if (!rec || (!(rec.plays && rec.plays.length) && !(rec.guesses && rec.guesses.length) && !rec.done)) return 'not played';
    if (!rec.done) return 'in progress';
    if (rec.won) return 'won in ' + ((rec.plays && rec.plays.length) || rec.guesses.length);
    if (rec.skipped || (rec.plays && rec.plays.some(function (p) { return p.k === 'forfeit'; }))) return 'skipped';
    return 'missed';
  }
  // Past days come from the site Worker, which keeps the schedule (future days never leave it).
  fetch('/api/redrawn/archive', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (archive) {
    var schedule = { days: {} };
    archive.days.forEach(function (d) { schedule.days[d.date] = { id: d.id, theme: d.theme }; });
    var t = archive.today || centralToday(), start = archive.start, list = document.getElementById('list'), note = document.getElementById('note');
    var store = {};
    try { store = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) { store = {}; }
    var days = store.days || {};
    list.innerHTML = '';
    note.textContent = 'Past days, newest first. Playing one doesn’t change your streak.';
    for (var d = addDays(t, -1); d >= start; d = addDays(d, -1)) {
      if (!schedule.days[d]) continue;
      var info = entry(schedule.days[d]);
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '../?archive=' + d;
      var name = document.createElement('b');
      name.textContent = niceDate(d) + (info.theme ? ' · ' + info.theme : '');
      var res = document.createElement('span');
      res.textContent = resultText(days[d]);
      a.appendChild(name);
      a.appendChild(res);
      li.appendChild(a);
      list.appendChild(li);
    }
    if (!list.children.length) note.textContent = 'No past days yet.';
  }).catch(function () {
    document.getElementById('note').textContent = 'The archive could not be loaded.';
  });
})();
