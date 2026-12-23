// NFL division races: the four teams' real schedules plus this site's own win chances.
// Used by the playoff scenario lab, game importance and season rewind. Nothing here comes from a betting market.
window.NFLRace = (() => {
  const cache = {};
  function group(index, id) {
    const all = (index?.leagues || {}).nfl || [], me = all.find(t => t.id === String(id));
    return me?.group ? { name: me.group, teams: all.filter(t => t.group === me.group) } : null;
  }
  // every regular-season game of the four teams, once each
  function load(teams, season) {
    const key = season + ':' + teams.map(t => t.id).join();
    if (cache[key] && Date.now() - cache[key].at < 300000) return cache[key].p;
    const p = Promise.all(teams.map(t => SD.schedule('nfl', t.id, { seasontype: 2, season }))).then(list => {
      const games = {};
      for (const s of list) for (const g of s.games) {
        const h = g.home ? g.me : g.opp, a = g.home ? g.opp : g.me, sc = t => t.score === '' || t.score == null ? null : Number(t.score);
        games[g.id] = { id: g.id, start: g.start, tbd: g.tbd, week: Number(String(g.week).match(/\d+/)?.[0]) || null, state: g.state, done: g.done, neutral: g.neutral,
          h: String(h.id), a: String(a.id), hs: sc(h), as: sc(a), hAbbr: h.abbr, aAbbr: a.abbr };
      }
      return Object.values(games).sort((x, y) => x.start < y.start ? -1 : 1);
    });
    cache[key] = { at: Date.now(), p };
    p.catch(() => { delete cache[key]; });
    return p;
  }
  function build(teams, games, model) {
    const ids = teams.map(t => t.id), wins = Object.fromEntries(ids.map(id => [id, 0]));
    for (const g of games) if (g.done && g.hs != null && g.as != null) {
      if (g.h in wins) wins[g.h] += g.hs > g.as ? 1 : g.hs === g.as ? .5 : 0;
      if (g.a in wins) wins[g.a] += g.as > g.hs ? 1 : g.hs === g.as ? .5 : 0;
    }
    const left = games.filter(g => !g.done && g.state !== 'post').map(g => ({ ...g, p: SD.project(model, g.a, g.h, g.neutral, g.start)?.pHome }));
    return { ids, wins, left, ok: left.every(g => Number.isFinite(g.p)) };
  }
  // Exact first-place chances: every way the remaining games can fall, each weighted by its own chance.
  // `fixed` is the index of a game whose winner is decided; ties for first are shared equally.
  function chances(race, fixed = -1, homeWins = true) {
    const { ids, wins, left } = race, most = ids.map(id => left.filter(g => g.h === id || g.a === id).length);
    const step = []; let size = 1;
    most.forEach((n, i) => { step[i] = size; size *= n + 1; });
    const s = new Float64Array(size); s[0] = 1;
    left.forEach((g, j) => {
      const p = j === fixed ? Number(homeWins) : g.p, up = step[ids.indexOf(g.h)] || 0, down = step[ids.indexOf(g.a)] || 0;
      for (let k = size - 1; k >= 0; k--) {
        const x = s[k];
        if (!x) continue;
        s[k] = 0;
        if (p) s[k + up] += x * p;
        if (p < 1) s[k + down] += x * (1 - p);
      }
    });
    const out = Object.fromEntries(ids.map(id => [id, 0]));
    for (let k = 0; k < size; k++) if (s[k]) {
      const w = ids.map((id, i) => wins[id] + Math.floor(k / step[i]) % (most[i] + 1)), top = Math.max(...w), n = w.filter(v => v === top).length;
      w.forEach((v, i) => { if (v === top) out[ids[i]] += s[k] / n; });
    }
    return out;
  }
  const pct = x => x > 0 && x < .001 ? '<0.1%' : x < 1 && x > .999 ? '>99.9%' : (100 * x).toFixed(1) + '%';
  const when = g => g.tbd ? 'Week ' + g.week + ' · time TBD' : SD.gameDay(g.start) + ' · ' + SD.startTime(g.start, g.tbd);
  return { group, load, build, chances, pct, when };
})();
