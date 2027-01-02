// The Markets and Sports landing pages: big versions of each page's own drawing, filled from the same published files.
(() => {
  if (!document.documentElement.classList.contains('modern')) return;
  const $ = id => document.getElementById(id), F = window.F, TZ = window.TZ || 'America/New_York', TZL = window.TZL || 'ET';
  const get = path => fetch('/data/' + path).then(r => {if (!r.ok) throw new Error(path); return r.json();});
  const when = (at, time = true) => new Date(at).toLocaleString('en-US', {timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', ...(time ? {hour: 'numeric', minute: '2-digit'} : {})}) + (time ? ' ' + TZL : '');
  const n = v => Number(v).toLocaleString('en-US');
  const paint = (show, v) => show.querySelector('page-art').setAttribute('data-v', JSON.stringify(v));
  const rgb = hex => 'rgb(' + [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' ') + ')';
  const light = hex => {const [r, g, b] = [0, 2, 4].map(i => {const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;}); return .2126 * r + .7152 * g + .0722 * b;};
  const letters = hex => 1.05 / (light(hex) + .05) >= 4.6 ? 'rgb(255 254 250)' : 'rgb(17 20 24)';
  const hue = t => /^[0-9a-f]{6}$/i.test(t?.color || '') ? t.color : '4a4f57';
  const once = {}, load = path => once[path] ||= get(path);

  // The certificate and the wall of owners are for the S&P 500 stock that moved most in the latest session.
  // The live list is used when it answers, because each move there is checked against the stock's own daily prices.
  const checked = () => once.movers ||= fetch('/api/live?part=movers', {cache:'no-cache'}).then(r => r.ok ? r.json() : null).catch(() => null);
  const mover = () => Promise.all([load('finance/dashboard.json'), checked()]).then(([d, L]) => {
    const live = L?.movers?.gainers?.length || L?.movers?.losers?.length, from = live ? L.movers : d.movers || {}, at = live ? L.updated : d.updated;
    const all = [...(from.gainers || []), ...(from.losers || [])].filter(m => m.sym && Number.isFinite(m.pct));
    all.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
    if (!all.length) throw new Error('no movers');
    return {...all[0], day: d.session?.date, open: Date.parse(d.session?.closeAt) > Date.parse(at) ? at : ''};
  });
  const league = async pick => {for (const lg of ['nfl', 'nhl', 'nba', 'mlb']) {const v = await pick(lg).catch(() => null); if (v) return v;} throw new Error('no league');};
  const LG = {nfl: 'NFL', nba: 'NBA', nhl: 'NHL', mlb: 'MLB', ncaaf: 'College football', ncaab: 'College basketball', ncaah: 'College hockey'};

  const shows = {
    async certificate(show) {
      const m = await mover();
      $('certName').textContent = F.cleanName(m.name || m.sym);
      $('certNote').textContent = `${m.sym} ${m.pct >= 0 ? '+' : '−'}${Math.abs(m.pct).toFixed(1)}% ${m.open ? `as of ${when(m.open)}. The S&P 500’s biggest move so far that day` : `on ${when(m.day + 'T12:00:00Z', false)}. The S&P 500’s biggest move that day`}. Source: Yahoo Finance.`;
      $('certLink').href = '/finance/quote/?sym=' + encodeURIComponent(m.sym);
      paint(show, m.sym);
    },
    async register(show) {
      const m = await mover(), O = await get(`finance/ownership/${encodeURIComponent(m.sym)}.json`), T = O.tiles || {};
      const own = (O.top25?.length ? O.top25 : O.top || []).filter(h => h.pct > 0), sum = own.reduce((t, h) => t + h.pct, 0);
      // Same rule as the IR page: no wall when the holdings and the share count disagree.
      if (own.length < 3 || !(T.inst > 0 && T.inst < 100) || sum > T.inst + .5) throw new Error('no wall');
      paint(show, {inst: T.inst, more: T.holders > own.length ? n(T.holders - own.length) : '', owners: own.map(h => ({n: F.firm(h.n), pct: h.pct, kind: h.style === 'Index' ? 'index' : 'active', chg: ''}))});
      $('wallNote').textContent = `${F.firm(O.name || m.sym)}, held on ${new Date(O.period + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'})}. Dark blocks are index funds. Source: 13F filings, SEC.`;
      $('wallLink').href = '/finance/ir/?sym=' + encodeURIComponent(m.sym);
    },
    async earnings(show) {
      const E = await load('finance/earnings.json'), S = E.score || {};
      if (!S.n) throw new Error('no reports');
      $('barsNum').innerHTML = '<b></b><span></span>';
      $('barsNum').firstChild.textContent = n(S.beats);
      $('barsNum').lastChild.textContent = ` of ${n(S.n)} S&P 500 reports beat the estimate in ${E.season.label}`;
      $('barsNote').textContent = (E.bars?.length ? 'One bar per report: up beat, down missed. ' : '') + (E.feed?.ok === false ? `Source: Nasdaq. Its feed isn’t answering, so results${E.feed.failedDates?.[0] ? ` from ${when(E.feed.failedDates[0] + 'T12:00:00Z', false)} on` : ''} may be missing.` : `Source: Nasdaq. Updated ${when(E.updated)}.`);
      if (E.bars?.length) paint(show, E.bars); else show.classList.add('no-art');
    },
    async macro(show) {
      const M = await load('finance/macro.json');
      if (!M.signals?.length) throw new Error('no signals');
      paint(show, M.signals.map(s => ({n: s.n, status: s.status, kind: s.kind})));
      $('mapNote').textContent = `The map shows each signal’s status, not a forecast. Source: FRED. Updated ${when(M.updated)}.`;
    },
    async screener(show) {
      const S = await get('finance/screener.json'), d = S.d;
      // the Screener's own Value preset, in order
      const steps = [['Market cap at least $2B', 'mcap', 2000, Infinity], ['P/E 5 to 15', 'pe', 5, 15], ['P/B at most 2', 'pb', -Infinity, 2], ['Free cash flow yield at least 4%', 'fcfY', 4, Infinity]];
      let alive = d.sym.map((_, i) => i);
      const layers = [['All stocks', alive.length]];
      for (const [label, id, lo, hi] of steps) {alive = alive.filter(i => d[id][i] != null && d[id][i] >= lo && d[id][i] <= hi); layers.push([label, alive.length]);}
      paint(show, layers);
      $('sieveNote').textContent = `${n(S.n)} stocks through the Value preset, prices from ${when(S.pxDate + 'T12:00:00Z', false)}. A filter, not a recommendation. Sources: SEC, Yahoo Finance.`;
    },

    async poster(show) {
      const [T, teams] = await Promise.all([load('sports/track/summary.json'), load('sports/teams.json')]);
      const soon = Object.entries(T.leagues).flatMap(([lg, e]) => (e.pending || []).map(g => ({...g, lg, at: Date.parse(g.d + 'Z')}))).filter(g => g.at > Date.now());
      const side = (g, id) => (teams.leagues[g.lg] || []).find(t => t.id === id);
      const pro = g => ['nfl', 'nba', 'nhl', 'mlb'].includes(g.lg) ? 0 : 1;
      const g = soon.filter(g => side(g, g.h) && side(g, g.a)).sort((a, b) => pro(a) - pro(b) || a.at - b.at)[0];
      if (!g) throw new Error('no game');
      const home = Math.round(g.p * 100), pair = [[side(g, g.a), 100 - home], [side(g, g.h), home]];
      let paints = pair.map(([t]) => hue(t));
      // Two teams can share a color: fall back to the pair the simulator uses.
      const gap = [0, 2, 4].reduce((t, i) => t + Math.abs(parseInt(paints[0].slice(i, i + 2), 16) - parseInt(paints[1].slice(i, i + 2), 16)), 0);
      if (gap < 180) paints = ['146b78', 'f1aa68'];
      const bill = $('bill');
      bill.replaceChildren(...pair.map(([t, p], i) => {
        const el = document.createElement('div');
        el.style.background = rgb(paints[i]); el.style.color = letters(paints[i]);
        const img = document.createElement('img'), name = document.createElement('b'), pct = document.createElement('strong');
        if(t.logo) img.src = NSKN.logo(t.logo,144); else img.hidden=true; img.alt = ''; img.width = img.height = 120; name.textContent = t.short || t.name; pct.textContent = p + '%';
        el.append(img, name, pct);
        return el;
      }));
      $('posterNote').textContent = `${LG[g.lg]}, ${when(g.at)}. House model win chance, not a tip. Updated ${when(T.updated)}.`;
    },
    async climb(show) {
      const teams = await load('sports/teams.json');
      await league(async lg => {
        const m = await get(`sports/model/${lg}.json`), idx = Object.fromEntries((teams.leagues[lg] || []).map(t => [t.id, t]));
        const list = Object.entries(m.odds || {}).filter(([, o]) => typeof o.playoff === 'number').map(([id, o]) => ({n: idx[id]?.name || id, a: idx[id]?.abbr || '', logo: idx[id]?.logo || '', p: o.playoff, href: '#'}));
        if (list.filter(t => t.p >= .01 && t.p < .99).length < 3) return null;
        paint(show, {teams: list});
        $('climbNote').textContent = `${LG[lg]} chances of making the playoffs, from 10,000 simulated seasons.${m.updated ? ` Updated ${when(m.updated)}.` : ''}`;
        return lg;
      });
    },
    async pennants() {
      const {leagues} = await load('sports/teams.json');
      const rows = [leagues.nfl, leagues.nba, leagues.mlb].filter(Boolean);
      $('flags').replaceChildren(...rows.map(list => {
        const row = document.createElement('div');
        const flags = list.map(t => {
          const el = document.createElement('span'), img = document.createElement('img'), hex = hue(t);
          el.style.setProperty('--felt', rgb(hex)); el.style.setProperty('--letter', letters(hex));
          if(t.logo) img.src = NSKN.logo(t.logo,144); else img.hidden=true; img.alt = ''; img.loading = 'lazy'; img.width = img.height = 52;
          el.append(img, t.short || t.name);
          return el;
        });
        row.append(...flags, ...flags.map(f => f.cloneNode(true)));
        return row;
      }));
    },
    async track(show) {
      const T = await load('sports/track/summary.json'), A = T.all || {};
      if (!A.decided) throw new Error('no picks');
      let full = true;
      const marks = Object.entries(T.leagues).map(([lg, e]) => {
        let g = e.grid;
        if (g === undefined) {if (e.recent?.length) full = false; g = (e.recent || []).slice().reverse().map(r => r.hs === r.as || Math.abs(r.p - .5) < .005 ? '-' : (r.p >= .5) === (r.hs > r.as) ? '1' : '0').join('');}
        return {n: lg.toUpperCase(), g};
      }).filter(x => x.g);
      paint(show, marks);
      $('trackNum').innerHTML = '<b></b><span></span>';
      $('trackNum').firstChild.textContent = Math.round(A.hits / A.decided * 100) + '%';
      $('trackNum').lastChild.textContent = ` of ${n(A.decided)} picks were right`;
      $('trackNote').textContent = `Filled is right, hollow is wrong. ${full ? 'Every graded pick' : 'The latest 40 picks in each league are drawn'}. Updated ${when(T.updated)}.`;
    }
  };

  // Index levels and games come from the strip at the bottom of the page: one feed, shown in both places.
  const el = (tag, cls, text) => {const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e;};
  const levels = d => {
    const rows = [['spx', 'S&P 500'], ['ixic', 'Nasdaq'], ['dji', 'Dow'], ['tnx', '10-year Treasury']].map(([id, name]) => [(d.tiles || []).find(t => t.id === id), name]).filter(([t]) => t && t.price != null);
    if (!rows.length) {$('levelsNote').textContent = 'Index levels aren’t available right now.'; return;}
    $('levels').replaceChildren(...rows.map(([t, name]) => {
      const a = el('a'), rate = t.unit === '%', v = rate ? (t.chg == null ? null : Math.round(t.chg * 100)) : t.pct == null ? null : +t.pct.toFixed(2);
      a.href = '/finance/overview/';
      const move = v == null ? '' : v === 0 ? 'Unchanged' : (v > 0 ? '▲ +' : '▼ −') + (rate ? Math.abs(v) + ' bp' : Math.abs(v).toFixed(2) + '%');
      a.append(el('span', '', name), el('b', '', t.price.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + (rate ? '%' : '')), el('i', rate || !v ? '' : v > 0 ? 'up' : 'down', move));
      return a;
    }));
    const at = rows[0][0].time;
    $('levelsNote').textContent = (at ? when(typeof at === 'number' && at < 1e12 ? at * 1000 : at) + ' · ' : '') + 'Delayed about 15 minutes · Yahoo Finance';
  };
  if ($('levels')) {document.addEventListener('nskn-market', e => levels(e.detail)); if (window.NSKN_MARKET) levels(window.NSKN_MARKET);}
  const games = list => {
    // Followed teams, then live, upcoming, finals. The big leagues lead the college boards.
    const state = {in: 0, pre: 1, post: 2}, big = e => /^(nfl|nba|mlb|nhl)$/.test(e.lg) ? 0 : 1;
    const six = list.slice().sort((a, b) => b.mine - a.mine || state[a.state] - state[b.state] || big(a) - big(b) || (a.start < b.start ? -1 : 1)).slice(0, 6);
    $('gm-h').textContent = six.length && six.every(e => e.state === 'in') ? 'Live now' : six.some(e => e.state === 'in') ? 'Live and next' : six.some(e => e.state === 'pre') ? 'Next up' : 'Latest scores';
    if (!six.length) {$('games').replaceChildren(el('p', '', 'No games in the next day and a half.')); return;}
    $('games').replaceChildren(...six.map(e => {
      const a = el('a'), pre = e.state === 'pre';
      a.href = e.url;
      const state = pre ? (e.tbd ? when(e.start, false) + ' · Time TBD' : when(e.start)) : e.detail || 'Final';
      a.append(el('small', e.state === 'in' ? 'live' : '', SD.LEAGUES[e.lg].short + ' · ' + state));
      for (const t of [e.away, e.home]) {const row = el('span', e.done && t.winner ? 'won' : ''); row.append(el('b', '', (t.rank ? t.rank + ' ' : '') + (t.short || t.name)), el('i', '', pre ? t.record || '' : t.score)); a.append(row);}
      return a;
    }));
  };
  if ($('games')) document.addEventListener('nskn-scores', e => games(e.detail));

  // Each drawing loads as it comes near the screen. One that has no data leaves its page's link and text in place.
  const near = new IntersectionObserver(list => list.forEach(e => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    const item=e.target;
    item.classList.add('preparing');
    shows[item.dataset.show](item).catch(()=>item.classList.add('no-art')).finally(()=>{
      item.classList.remove('preparing');
      item.classList.add('prepared');
    });
  }), {rootMargin: '500px 0px'});
  document.querySelectorAll('[data-show]').forEach(el => near.observe(el));

  const doors = document.querySelectorAll('.land-doors>a');
  const city = document.querySelector('market-skyline[wide]');
  if (city) doors.forEach(a => {
    const rise = () => {const b = a.getBoundingClientRect(); city.point((b.left + b.width / 2) / innerWidth);};
    a.onpointerenter = a.onfocus = rise;
    a.onpointerleave = a.onblur = () => city.point(null);
  });
  const more = document.querySelector('.land-doors>button'), rest = $('land-rest');
  if (more) {
    const open = v => {more.setAttribute('aria-expanded', String(v)); rest.hidden = !v; if (v) rest.scrollIntoView({block: 'nearest'});};
    more.onclick = () => open(rest.hidden);
    more.parentNode.addEventListener('keydown', e => {if (e.key === 'Escape' && !rest.hidden) {open(false); more.focus();}});
  }
  const now = $('skyNow');
  if (now) {
    const tell = () => {now.textContent = {night: 'Night over New York. The market is closed.', dawn: 'Morning in New York. The market opens at 9:30 AM ET.', day: 'New York is open for trading.', dusk: 'Evening in New York. The market has closed.'}[document.documentElement.dataset.sky] || '';};
    tell(); addEventListener('nskn-theme', tell);
  }
  const orbit = document.querySelector('.land-field sports-orbit'), field = document.querySelector('.land-field page-art');
  if (orbit) orbit.addEventListener('ball', e => {
    field.setAttribute('data-v', JSON.stringify(['mlb', 'nfl', 'nba'][e.detail]));
    if (!document.documentElement.classList.contains('motion-off') && !matchMedia('(prefers-reduced-motion: reduce)').matches) field.animate({opacity: [0, getComputedStyle(field).opacity]}, 600);
  });
})();
