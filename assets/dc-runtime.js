/* Tiny runtime for the NSKN page templates.
   A page ships its markup as a JSON tree (window.DC_TREE) plus a
   `class Component extends DCLogic` with renderVals(). The runtime fills
   {{holes}}, expands <sc-for>/<sc-if>, wires onX handlers, and patches the
   DOM in place on every setState so inputs keep focus. */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  /* page-wide values any template can use, e.g. {{todayLabel}} */
  var G = window.DC_G = window.DC_G || {};

  /* the visitor's own time zone: every time on the site is shown in it, with a short label (ET, CT, BST, GMT+9...) */
  var TZ = 'America/New_York';
  try { TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || TZ; } catch (e) {}
  function zoneLabel(tz) {
    try {
      var n = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(new Date())
        .filter(function (p) { return p.type === 'timeZoneName'; })[0].value;
      var us = n.match(/^(E|C|M|P|AK|H)[SD]T$/);
      return us ? us[1] + 'T' : n;
    } catch (e) { return 'local'; }
  }
  window.TZ = TZ;
  window.TZL = zoneLabel(TZ);
  G.modern = !!document.documentElement.classList?.contains('modern');
  G.classic = !G.modern;
  G.tzLabel = window.TZL;
  G.todayLabel = new Date().toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).replace(/,/g, '');

  /* visitor preferences, kept in this browser only (no accounts): sports follows, watchlist, panels, music mix... */
  window.PREFS = {
    get: function (k, d) { try { var v = window.localStorage.getItem('nskn.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { window.localStorage.setItem('nskn.' + k, JSON.stringify(v)); } catch (e) {} return v; }
  };

  /* formatting helpers shared by every page */
  var F = window.F = {
    n: function (v, d) { return v === null || v === undefined || isNaN(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); },
    // a change that rounds to zero gets no sign and no arrow (audit F-L: "▲ +0.00%" read as a gain)
    pct: function (v, d) { if (v === null || v === undefined || isNaN(v)) return '—'; var t = Math.abs(v).toFixed(d === undefined ? 2 : d); return (+t === 0 ? '' : v > 0 ? '+' : '−') + t + '%'; },
    usd: function (v, d) { return v === null || v === undefined || isNaN(v) ? '—' : (v < 0 ? '−$' : '$') + F.n(Math.abs(v), d === undefined ? 2 : d); },
    arrow: function (v) { return v === null || v === undefined || Math.abs(v) < 0.005 ? '' : (v > 0 ? '▲' : '▼'); },
    money: function (v, d) {
      if (v === null || v === undefined || isNaN(v)) return '—';
      var a = Math.abs(v), s = v < 0 ? '−$' : '$';
      if (a >= 1e12) return s + (a / 1e12).toFixed(d === undefined ? 2 : d) + 'T';
      if (a >= 1e9) return s + (a / 1e9).toFixed(d === undefined ? 1 : d) + 'B';
      if (a >= 1e6) return s + (a / 1e6).toFixed(d === undefined ? 1 : d) + 'M';
      if (a >= 1e3) return s + (a / 1e3).toFixed(0) + 'K';
      return s + a.toFixed(2);
    },
    big: function (v) { if (v === null || v === undefined) return '—'; var a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e9 ? s + (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? s + (a / 1e6).toFixed(2) + 'M' : a >= 1e3 ? s + (a / 1e3).toFixed(0) + 'K' : s + a.toFixed(0); },
    time: function (iso) { if (!iso) return ''; var d = typeof iso === 'number' ? new Date(iso * 1000) : new Date(iso); return F.keep(d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })); },
    /* a New York wall-clock time today (e.g. the 9:30 open) shown in the visitor's zone */
    nyTime: function (h, m) {
      var now = new Date(), p = {};
      (nyFormatter || (nyFormatter = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })))
        .formatToParts(now).forEach(function (x) { p[x.type] = x.value; });
      var nyAsUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute), off = nyAsUtc - Math.floor(now.getTime() / 60000) * 60000;
      return F.time(new Date(Date.UTC(+p.year, +p.month - 1, +p.day, h, m) - off).toISOString());
    },
    day: function (iso) { if (!iso) return ''; var dateOnly = typeof iso === 'string' && iso.length === 10, d = typeof iso === 'number' ? new Date(iso * 1000) : new Date(dateOnly ? iso + 'T12:00:00Z' : iso); return d.toLocaleDateString('en-US', { timeZone: dateOnly ? 'UTC' : TZ, month: 'short', day: 'numeric' }); },
    ago: function (iso) {
      if (!iso) return '';
      var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
      return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + ' d ago';
    },
    updated: function (iso) { if (iso && G.modern) return 'Updated ' + F.day(iso) + ', ' + F.time(iso) + ' ' + window.TZL; return iso ? 'UPDATED ' + F.day(iso).toUpperCase() + ' ' + F.time(iso) + ' ' + window.TZL : 'LOADING…'; }
  };

  /* ---- firm names: SEC data is ALL CAPS and a plain title-case pass gets "Llp", "Hrt" and "Of" wrong ---- */
  var FIRM_FIX = {
    llp: 'LLP', 'llp.': 'LLP', llc: 'LLC', 'llc.': 'LLC', 'l.l.c.': 'LLC', 'l.p.': 'LP', 'lp.': 'LP', lllp: 'LLLP', lp: 'LP', pllc: 'PLLC', plc: 'PLC', ltd: 'Ltd.', 'ltd.': 'Ltd.', inc: 'Inc.', 'inc.': 'Inc.', corp: 'Corp.', 'corp.': 'Corp.',
    co: 'Co.', 'co.': 'Co.', na: 'N.A.', 'n.a.': 'N.A.', ag: 'AG', gmbh: 'GmbH', sa: 'SA', nv: 'NV', ab: 'AB', asa: 'ASA', se: 'SE', sarl: 'SARL', bv: 'BV', spa: 'SpA', sas: 'SAS',
    gp: 'GP', ii: 'II', iii: 'III', iv: 'IV', usa: 'USA', us: 'US', uk: 'UK', etf: 'ETF', reit: 'REIT',
    blackrock: 'BlackRock', jpmorgan: 'JPMorgan', alliancebernstein: 'AllianceBernstein', 'j.p.': 'J.P.', 'd.e.': 'D.E.', cloudalpha: 'CloudAlpha',
    ubs: 'UBS', aqr: 'AQR', fmr: 'FMR', bny: 'BNY', kkr: 'KKR', tpg: 'TPG', tcw: 'TCW', mfs: 'MFS', sei: 'SEI', pnc: 'PNC', hsbc: 'HSBC', cibc: 'CIBC', rbc: 'RBC', bmo: 'BMO', td: 'TD',
    bnp: 'BNP', abn: 'ABN', amro: 'AMRO', dnb: 'DNB', ing: 'ING', axa: 'AXA', aig: 'AIG', cna: 'CNA', dws: 'DWS', pimco: 'PIMCO', ssga: 'SSGA', lpl: 'LPL', mml: 'MML', hrt: 'HRT',
    ark: 'ARK', ibm: 'IBM', amc: 'AMC', cvs: 'CVS', ai: 'AI', ev: 'EV', io: 'IO', it: 'IT', hr: 'HR', tv: 'TV', ip: 'IP', adr: 'ADR', ceo: 'CEO', nyse: 'NYSE', ssc: 'SSC', atm: 'ATM',
    nasdaq: 'Nasdaq', mgmt: 'Mgmt.', 'm&a': 'M&A', 'at&t': 'AT&T', 'at&amp;t': 'AT&T', 'r&d': 'R&D'
  };
  var FIRM_SMALL = { of: 1, and: 1, the: 1, for: 1, in: 1, de: 1, du: 1, la: 1, van: 1, von: 1, der: 1, den: 1, y: 1, e: 1, et: 1, el: 1, del: 1, da: 1, di: 1, 'à': 1 };
  /* short words that really are words, so they are not mistaken for an acronym when the source is ALL CAPS */
  var FIRM_WORD = ('all and the for out off not you ace age aim air arm art bar bat bay bed big bio box buy cap car cut day dot egg end eye far few fin fit fly fox fun gap gas gem get hat her his hit hot hub ice ink jet job key lab law lay let lit lot low man map max may med men met mix net new now nut oak odd oil old one our own pad pan par pat pay pen pet pie pin pod pop pot pro pub ram ran raw ray red rio run sad sat saw say sea see set sit six ski sky son sum sun tab tag tap tax tea ten tin tip top toy tri try two use van war way web wet who why win won yes yet zen zip ' +
    'ad at be by do go he if in is me my no of on or so to up we an as am bi ' +
    'bow cat dog cow bee fig jam mad mar nor pea pig rat rib rod rye sew sir tan tub vet wax wig zoo ben bud cab cub dam den dew dye ear elf elm era eve fan fat fee gum gun guy hay hen hip hop hug kit lid lip mat mop mud net nod oat orb pit rim rug sap sip sow spy sub tad tar toe tow urn vow wag war wax yak yam ant ash axe bag ban bay bog bun cab cop cry cup dig dim dip dry dub dud ebb elk fad fig fir fit fur gag gel gig gin gnu gut hem hid hog hut ivy jab jar jaw jay jog joy keg kid lab lap lax led lee leg lie log mob mod mow mug nap net nil nip nun oar oat ore owl pal paw pea pew pup rag rap rid rob rot rub rum sag sew shy sin sip sob sod sue tab tan ten tic tug van vat vow wad wan wed wit woe yap yew zag zap').split(' ').reduce(function (o, w) { o[w] = 1; return o; }, {});
  F.firm = function (name) {
    if (name === null || name === undefined) return name;
    var raw = F.cleanName(name).replace(/\s*\/[A-Za-z]{2,4}\/?\s*$/, '');   // SEC state suffix: "HEXCEL CORP /DE/"
    if (!/[A-Za-z]/.test(raw)) return raw;
    var allCaps = raw === raw.toUpperCase();
    var out = raw.split(/(\s+)/).map(function (tok, i, all) {
      if (!tok || /^\s+$/.test(tok)) return tok;
      var m = /^([^A-Za-z0-9&]*)([A-Za-z0-9&.'’\/-]+?)([^A-Za-z0-9&.]*)$/.exec(tok);
      if (!m) return tok;
      var lead = m[1], core = m[2], tail = m[3], low = core.toLowerCase(), first = !all.slice(0, i).some(function (t) { return /[A-Za-z]/.test(t); });
      // mixed case that someone already chose on purpose (JPMorgan, iShares, AllianceBernstein): leave it alone
      if (/[a-z]/.test(core) && /[A-Z]/.test(core.slice(1)) && !FIRM_FIX[low]) return tok;
      if (FIRM_FIX[low] !== undefined) return lead + FIRM_FIX[low] + tail;
      if (!first && FIRM_SMALL[low]) return lead + low + tail;
      if (/^(?:[a-z]\.){2,}$/i.test(core)) return lead + core.toUpperCase() + tail;           // L.L.C., D.E.
      if (/^[a-z]$/i.test(core) && /\.$/.test(tail)) return lead + core.toUpperCase() + tail;   // initials
      if (/^[a-z]{1,4}$/i.test(core) && !/[aeiouy]/i.test(core)) return lead + core.toUpperCase() + tail; // HRT, TCW, WT, XN, PTT
      if (allCaps && /^[a-z]{2,3}$/i.test(core) && !FIRM_WORD[low]) return lead + core.toUpperCase() + tail; // AMC, IBM, CVS, ADT
      if (/^[a-z]&[a-z]$/i.test(core)) return lead + core.toUpperCase() + tail; // S&P
      if (/-/.test(core)) return lead + core.split('-').map(function (w) { return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w; }).join('-') + tail;
      if (/^mc[a-z]{3,}/i.test(core)) return lead + 'Mc' + core.charAt(2).toUpperCase() + core.slice(3).toLowerCase() + tail;
      return lead + core.charAt(0).toUpperCase() + core.slice(1).toLowerCase() + tail;
    }).join('');
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('modern')) {
      out = out.replace(/\bh&h\b/gi, 'H&H').replace(/\bet al\b\.?/gi, 'et al.');
    }
    return out.replace(/\bInc\.\.?/g, 'Inc.').replace(/\bCorp\.\.?/g, 'Corp.').replace(/\bCo\.\.?/g, 'Co.').replace(/\bLtd\.\.?/g, 'Ltd.');
  };
  /* prediction-market odds that stopped updating say so, with the date they are from */
  F.oddsPaused = function (iso) { return iso && Date.now() - Date.parse(iso) > 26 * 3600000 ? 'Paused: Kalshi is not answering this site’s servers, so these are the last readings it gave. ' : ''; };
  /* an announced, unfinished merger found in the company's SEC filings (pendingDeal in worker/quote.js) */
  F.dealText = function (d, price) {
    if (!d || !d.date) return '';
    var cash = d.cash > 0 && price > 0 && d.cash / price < 3 && price / d.cash < 3 ? ' for ' + F.usd(d.cash, 2) + ' per share in cash' : '';
    return 'Pending merger: the company announced a merger agreement' + cash + ', filed with the SEC ' +
      new Date(d.date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) + '.';
  };
  /* price over the last four quarters' earnings from SEC filings, for tickers without a nightly file. SEC earnings per
     share are per home-market share, and in old units before a split: then whole-company totals are used */
  F.peTTM = function (Fn, B, price, mcap) {
    if (!Fn || !price) return null;
    var oldest = (Fn.fin || []).length ? Fn.fin.slice(-4)[0].end : null;
    var fits = B.ratio === 1 && !B.why && (!oldest || F.splitsSince(B, oldest) === 1);
    return Fn.epsTTM > 0 && fits ? price / Fn.epsTTM : Fn.niTTM > 0 && mcap ? mcap / Fn.niTTM : null;
  };
  /* a time, date or name that must stay on one line (Light and Dark) */
  F.keep = function (text) { return document.documentElement.classList.contains('modern') ? String(text).replace(/ /g, '\u00a0').replace(/-/g, '-\u2060') : text; };
  /* one company, without downloading the full ticker list; null when the list does not have it */
  F.lookup = function (sym) {
    if (sym.charAt(0) === '^') return Promise.resolve(null);   // indexes are never in the SEC company list
    return fetch('/api/ticker?sym=' + encodeURIComponent(sym), {cache:'no-cache'}).then(function (r) { return r.ok ? r.json() : r.status === 404 ? null : Promise.reject(new Error(r.status)); })
      .catch(function () { return tickers().then(function (T) { return T.bySym[sym] || null; }); });
  };
  /* the big index families: treated as passive when sorting buyers and sellers (13F filings do not label funds) */
  var PASSIVE_RX = /\b(vanguard|blackrock|state street|geode)\b/i;
  F.isPassive = function (name) { return PASSIVE_RX.test(String(name || '')); };
  /* top active buyers or sellers: the build's own active-only list when the data has it, otherwise the old list minus the index families */
  F.activeMovers = function (O, kind) {
    if (!O) return [];
    var key = kind + 'Active';
    if (Array.isArray(O[key])) return O[key];
    return (O[kind] || []).filter(function (x) { return !F.isPassive(x.n); });
  };

  /* ---- NYSE market clock, in New York time: "today" for stocks is the NYSE session ----
     Full-day holidays and 1 PM early closes: a copy of the list in pipeline/nyse.py (2026-2027).
     Extend both each December; tools/test_pipeline.py fails if the two differ. */
  F.NYSE = {
    holidays: ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
      '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
      '2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25'],
    early: ['2026-11-27', '2026-12-24', '2027-11-26', '2028-07-03', '2028-11-24']
  };
  var nyFormatter;
  F.nyParts = function (d) {
    var p = {};
    (nyFormatter || (nyFormatter = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })))
      .formatToParts(d || new Date()).forEach(function (x) { p[x.type] = x.value; });
    return { iso: p.year + '-' + p.month + '-' + p.day, mins: +p.hour * 60 + +p.minute };
  };
  F.nyDate = function (d) { return F.nyParts(d).iso; };
  var isoAdd = function (iso, k) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };
  F.tradingDay = function (iso) { var wd = new Date(iso + 'T12:00:00Z').getUTCDay(); return wd > 0 && wd < 6 && F.NYSE.holidays.indexOf(iso) < 0; };
  F.prevTradingDay = function (iso) { do { iso = isoAdd(iso, -1); } while (!F.tradingDay(iso)); return iso; };
  F.nextTradingDay = function (iso) { do { iso = isoAdd(iso, 1); } while (!F.tradingDay(iso)); return iso; };
  F.closeMins = function (iso) { return F.NYSE.early.indexOf(iso) >= 0 ? 13 * 60 : 16 * 60; };
  /* state: pre / open / post on a trading day, closed on weekends and holidays; session = the session whose moves are
     the latest (today's once it opens) */
  F.mkt = function (now) {
    var p = F.nyParts(now), td = F.tradingDay(p.iso), close = F.closeMins(p.iso);
    var state = !td ? 'closed' : p.mins < 570 ? 'pre' : p.mins < close ? 'open' : 'post';
    var wd = new Date(p.iso + 'T12:00:00Z').getUTCDay();
    return { today: p.iso, mins: p.mins, state: state, closeMins: close, early: close < 960, holiday: !td && wd > 0 && wd < 6,
      session: state === 'open' || state === 'post' ? p.iso : F.prevTradingDay(p.iso) };
  };
  /* a date-only ISO string as 'Fri Nov 27' (long: 'Friday, November 27') */
  F.wday = function (iso, long) { return iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' } : { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).replace(/,(?= [A-Z][a-z]{2} )/, '') : ''; };
  /* Which session a price is from, always in New York time and marked ET. '' only while that same day's session is
     open. 'TUE CLOSE' once the session has ended and the trade is a closing one: from one minute before the bell (a thinly
     traded stock's last trade can be 3:59:40 PM) to five minutes after (late closing prints). Anything earlier is a
     snapshot, 'AS OF TUE 3:30 PM ET', however long ago the bell rang. Early closes (1 PM) use their own bell. */
  F.sess = function (ts, lower) {
    if (!ts) return 'Snapshot';
    var d = new Date(ts * 1000), m = F.mkt(), p = F.nyParts(d), close = F.closeMins(p.iso);
    var day = F.wday(p.iso).split(" ")[0], trading = F.tradingDay(p.iso);
    if (trading && p.iso === m.today && m.state === 'open' && p.mins >= 570 && p.mins <= m.mins) return '';
    var final = trading && (p.iso < m.today || (p.iso === m.today && m.mins >= close)) &&
      p.mins >= close - 1 && p.mins <= close + 5;
    var label = final ? day + ' close' : 'As of ' + day + ' ' + d.toLocaleTimeString('en-US',
      {hour:'numeric',minute:'2-digit',timeZone:'America/New_York'}) + ' ET';
    return lower || G.modern ? label : label.toUpperCase();
  };
  /* Lay live tiles over saved ones. The newer trade wins (the feed has rolled an index back to the day before after the
     close), and a live price with no verified prior close borrows the saved one from the same session. */
  F.newerTiles = function (saved, live) {
    var by = {}, day = function (t) { return F.nyDate(new Date(t.time * 1000)); };
    (live || []).forEach(function (t) { by[t.id] = t; });
    return (saved || []).map(function (s) {
      var l = by[s.id]; delete by[s.id];
      if (!l) return s;
      var older = s.time && (!l.time || l.time < s.time), keep = older ? s : l, other = older ? l : s;
      // one session has one comparison close: the live check's, when it has one
      var prev = l.time && s.time && day(l) === day(s) ? l.prev || s.prev : keep.prev;
      return prev && prev !== keep.prev && keep.price !== null && other ? Object.assign({}, keep, { prev: prev, chg: keep.price - prev, pct: (keep.price / prev - 1) * 100 }) : keep;
    }).concat((live || []).filter(function (t) { return by[t.id]; }));
  };
  /* true when a price was set outside the 9:30 AM-5:30 PM New York day (VIX trades overnight): it is not a close */
  F.offHours = function (ts) { if (!ts) return false; var m = F.nyParts(new Date(ts * 1000)).mins; return m < 570 || m > 1050; };
  /* 'AS OF TUE 7:04 AM' in the visitor's zone, always (F.ageTag drops it while the trade is recent) */
  F.atTag = function (ts) {
    if (!ts) return '';
    return 'AS OF ' + new Date(ts * 1000).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' }).toUpperCase() + ' ' + F.time(ts);
  };
  /* round-the-clock prices (futures, crypto, FX): '' when the trade is recent, else 'AS OF FRI 4:59 PM' */
  F.ageTag = function (ts) {
    if (!ts) return '';
    if (Date.now() / 1000 - ts < 90 * 60) return '';
    var d = new Date(ts * 1000);
    return 'AS OF ' + d.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' }).toUpperCase() + ' ' + F.time(ts);
  };
  /* days from today (New York) to a date-only ISO string: 'today', 'tomorrow', 'in 9 days'; '' once it has passed */
  F.inDays = function (iso) {
    if (!iso) return '';
    var n = Math.round((new Date(iso + 'T12:00:00Z') - new Date(F.nyDate() + 'T12:00:00Z')) / 86400000);
    return n < 0 ? '' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days';
  };
  /* true once an earnings report's time has passed in New York: before-the-open at 9:30, after-the-close and
     reports with no time given by 5:30 PM. Such a company is "reported, results pending", never upcoming. */
  F.reportPassed = function (date, when) {
    var p = F.nyParts();
    if (date !== p.iso) return String(date) < p.iso;
    return p.mins >= (String(when || '').toUpperCase() === 'BMO' ? 570 : 1050);
  };

  var ROUTES = window.DC_ROUTES || {};
  function route(href) {
    var q = href.indexOf('?'), base = q < 0 ? href : href.slice(0, q);
    return ROUTES[base] ? ROUTES[base] + (q < 0 ? '' : href.slice(q)) : href;
  }
  var EVENT_MAP = { change: 'input', doubleclick: 'dblclick' };
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\{\{\s*([^}]+?)\s*\}\}$/;
  var SVG_ATTR = { viewbox: 'viewBox', preserveaspectratio: 'preserveAspectRatio' };

  function lookup(scope, path) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^'.*'$|^".*"$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.'), v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v === null || v === undefined) return undefined;
      v = v[parts[i]];
    }
    if (v === undefined && parts.length === 1 && G[path] !== undefined) return G[path];
    return v;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(scope, p);
      return v === undefined || v === null ? '' : String(v);
    });
  }
  function attrValue(raw, scope) {
    var m = WHOLE.exec(raw);
    return m ? lookup(scope, m[1]) : interp(raw, scope);
  }

  /* template tree -> virtual nodes */
  function build(node, scope, out, svg) {
    if (typeof node === 'string') { out.push(interp(node, scope)); return; }
    var tag = node.t;
    if (tag === 'sc-for') {
      var list = attrValue(node.a.list || '', scope) || [];
      var as = node.a.as || 'item';
      for (var i = 0; i < list.length; i++) {
        var child = Object.create(scope);
        child[as] = list[i]; child.$index = i;
        for (var k = 0; k < node.c.length; k++) build(node.c[k], child, out, svg);
      }
      return;
    }
    if (tag === 'sc-if') {
      if (attrValue(node.a.value || '', scope)) for (var j = 0; j < node.c.length; j++) build(node.c[j], scope, out, svg);
      return;
    }
    var isSvg = svg || tag === 'svg';
    var v = { tag: tag, svg: isSvg, attrs: {}, ev: {}, ref: null, kids: [] };
    for (var name in node.a) {
      if (name.indexOf('hint-') === 0) continue;
      var val = attrValue(node.a[name], scope);
      if (/^on[a-z]+$/i.test(name) && (typeof val === 'function' || WHOLE.test(node.a[name]))) {
        var type = name.slice(2).toLowerCase();
        if (typeof val === 'function') v.ev[EVENT_MAP[type] || type] = val;
        continue;
      }
      if (SVG_ATTR[name]) name = SVG_ATTR[name];
      if (name === 'ref') { if (typeof val === 'function') v.ref = val; continue; }
      if (name === 'classname') name = 'class';
      if (name === 'href' && typeof val === 'string') {
        val = route(val);
        // a link with nowhere to go renders as plain text (a <span>) instead of a dead link
        if (tag === 'a' && (val === '#' || val === '')) { v.dead = true; continue; }
        // links come from feeds and data files: only web, mail and on-site links, never javascript: or data:
        var bare = val.replace(/[\x00-\x20]+/g, '');
        if (/^[a-z][a-z0-9+.\-]*:/i.test(bare) && !/^(https?|mailto|tel):/i.test(bare)) continue;
      }
      if (val === undefined || val === null || val === false) continue;
      v.attrs[name] = val === true ? '' : String(val);
    }
    if (v.dead && !Object.keys(v.ev).length) v.tag = 'span';
    for (var c = 0; c < node.c.length; c++) build(node.c[c], scope, v.kids, isSvg);
    if (modern && (tag === 'h1' || /\bt-fkey\b/.test(v.attrs.class || ''))) {
      v.kids = v.kids.map(function (text) {
        if (typeof text !== 'string') return text;
        if (tag !== 'h1') return text.replace(/^\d+\)\s*/, '');
        return ({'MARKETS TODAY':'Markets today','MARKETS':'Markets','MARKET DATA UNAVAILABLE':'Market data unavailable'})[text] || text;
      });
    }
    out.push(v);
  }

  /* virtual nodes -> DOM, patched in place */
  function create(v) {
    if (typeof v === 'string') return document.createTextNode(v);
    var el = v.svg ? document.createElementNS(SVG_NS, v.tag) : document.createElement(v.tag);
    el._ev = {};
    update(el, null, v);
    v.kids.forEach(function (k) { el.appendChild(create(k)); });
    if (v.ref) v.ref(el);
    return el;
  }
  function handler(e) { var f = this._ev && this._ev[e.type]; if (f) f(e); }
  // Some data views supply their own inline colors (including SVG strokes).
  // Translate just the known terminal palette, preserving team and heatmap colors.
  const tones = {
    ink:'ffd89d ffe9c7 fff4e0 ffdca3 c8f7fc eafdff dcfcff fff ffffff',
    accent:'ffb84d ffd166 ff8f3d 66e6f2 3df2ff',
    sub:'6b4e22 c99442 a87933 8a6326 664a1f 4fb8c2 3c9aa3 7fb4bc 80d4de 7a8b90',
    edge:'2a1f0e 382811 3d2c13 241a0b 221909 12363b 18434c 3d2b12',
    paper:'2a1d08', quiet:'0d2616 2a0f0d 1a1309 261c0c 1c1408 0c2a2e',
    sheet:'000 000000 050403 0a0704 0e0a05 020607 050c11 03090a',
    positive:'4ade80 b8f5cc', negative:'ff5f56 ff6b62 ffc2bd'
  };
  const palette = new Map();
  for (const [tone, colors] of Object.entries(tones)) {
    for(const hex of colors.split(' ')) palette.set('#'+hex,'var(--'+tone+')');
  }
  function themedColor(hex) { return palette.get(hex.toLowerCase()) || hex; }
  const modern = ['light','dark'].includes(document.documentElement.dataset.home);
  function update(el, old, v) {
    var oa = old ? old.attrs : {}, name;
    for (name in oa) if (!(name in v.attrs)) el.removeAttribute(name);
    for (name in v.attrs) {
      var val = v.attrs[name];
      if (modern && typeof val === 'string' && (name === 'style' || name === 'fill' || name === 'stroke')) {
        val = val.replace(/#[a-f0-9]{3,8}\b/gi, themedColor);
      }
      if ((name === 'src' || name === 'data-badge') && el.tagName === 'IMG' && typeof val === 'string') {
        // ESPN logos are 500px files shown at icon size: ask its image server for a 96px copy and reserve the box
        var lm = /^https?:\/\/a\.espncdn\.com\/i\/teamlogos\/([^?]+?)\/500(?:-dark)?\/([^/?]+\.png)$/.exec(val);
        if (lm) val = NSKN.logo(val,el.classList.contains('s-hero-logo') ? 200 : 96);
        if (lm && /\bs-logo\b/.test(el.className) && !el.getAttribute('width')) { el.setAttribute('width', '22'); el.setAttribute('height', '22'); }
      }
      if (name === 'value' && 'value' in el && el.tagName !== 'BUTTON') { if (el.value !== val) el.value = val; continue; }
      if (name === 'aria-sort' && val === 'none') { el.removeAttribute(name); continue; }
      if (oa[name] !== val || el.getAttribute(name) !== val) el.setAttribute(name, val);
    }
    var oe = old ? old.ev : {};
    for (name in v.ev) if (!oe[name]) el.addEventListener(name, handler);
    el._ev = v.ev;
  }
  function patch(parent, olds, news) {
    var nodes = parent.childNodes, i;
    for (i = 0; i < news.length; i++) {
      var o = olds[i], n = news[i], dom = nodes[i];
      if (o === undefined || dom === undefined) { parent.appendChild(create(n)); continue; }
      var oText = typeof o === 'string', nText = typeof n === 'string';
      if (oText && nText) { if (o !== n) dom.nodeValue = n; continue; }
      if (oText || nText || o.tag !== n.tag) { parent.replaceChild(create(n), dom); continue; }
      update(dom, o, n);
      // data-dc-own: a third-party widget (the X timeline on /finance/wire/) owns this element's children; leave them alone
      if (!('data-dc-own' in n.attrs)) patch(dom, o.kids, n.kids);
    }
    while (parent.childNodes.length > news.length) parent.removeChild(parent.lastChild);
  }

  /* component base */
  function DCLogic(props) { this.props = props || {}; }
  DCLogic.prototype.setState = function (p) {
    var next = typeof p === 'function' ? p(this.state || {}, this.props) : p;
    this.state = Object.assign({}, this.state || {}, next || {});
    schedule(this);
  };
  DCLogic.prototype.forceUpdate = function () { schedule(this); };
  window.DCLogic = DCLogic;

  var queued = false;
  function schedule(c) {
    if (!c._mounted || queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; render(c); if (c.componentDidUpdate) c.componentDidUpdate(); });
  }
  function render(c) {
    var out = [];
    var vals = c.renderVals ? c.renderVals() || {} : {};
    DC_TREE.forEach(function (n) { build(n, vals, out, false); });
    patch(c._root, c._v || [], out);
    c._v = out;
    if (document.documentElement.classList.contains('modern')) {
      var plot = c._root.querySelector('svg[data-series]');
      if (plot && plot.dataset.series) plot.dispatchEvent(new Event('nskn-plot', {bubbles:true}));
    }
    armScrollers(c._root);
  }
  /* A wide table has to be reachable from the keyboard, not only by dragging. The first paint is often
     empty, so the check runs again after the rows arrive and whenever the window changes size. */
  var scrollArmed = false;
  function armScrollers(root) {
    focusScrollers(root);
    // rows of filters and tabs: fade an edge while more is hidden past it
    if (modern) root.querySelectorAll('.s-seg, .own-chips, nav[aria-label=Leagues]').forEach(NSKN.edges);
    if (scrollArmed) return;
    scrollArmed = true;
    [400, 1500].forEach(function (ms) { setTimeout(function () { focusScrollers(document); }, ms); });
    window.addEventListener('resize', function () { focusScrollers(document); });
  }
  function focusScrollers(root) {
    if (modern) NSKN.tables(root || document);
    var nodes = (root || document).querySelectorAll('.t-pb, .t-card, .s-scroll, [style*="overflow-x"], [style*="min-width"]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.scrollWidth <= el.clientWidth + 1) continue;
      var ox = window.getComputedStyle(el).overflowX;
      if (ox !== 'auto' && ox !== 'scroll' && (el.getAttribute('style') || '').indexOf('overflow-x') < 0) continue;
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
      if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) el.setAttribute('aria-label', 'Scrolls sideways');
    }
  }

  /* search bar on every inner page: type a ticker or company (Markets) or a team (Sports) and press Enter.
     Sports pages also keep a few league and tool shortcuts. */
  var CMDS = /^\/sports/.test(location.pathname) ? {
    HOME: '/', SPORTS: '/sports/', SCORES: '/sports/scores/', TEAMS: '/sports/teams/', GAME: '/sports/game/',
    NFL: '/sports/scores/?lg=nfl', MLB: '/sports/scores/?lg=mlb', NBA: '/sports/scores/?lg=nba', NHL: '/sports/scores/?lg=nhl',
    NCAAF: '/sports/scores/?lg=ncaaf', CFB: '/sports/scores/?lg=ncaaf', NCAAB: '/sports/scores/?lg=ncaab', CBB: '/sports/scores/?lg=ncaab', NCAAH: '/sports/scores/?lg=ncaah',
    SIM: '/sports/simulator/', ODDS: '/sports/odds/', INJ: '/sports/injuries/', LUCK: '/sports/luck-watch/',
    SOS: '/sports/schedule-strength/', METH: '/sports/methodology/', HIST: '/sports/model-history/'
  } : {};
  /* full US ticker list (SEC), loaded once on demand: { list: [[sym, name, cik, exch]], bySym: {SYM: {...}} } */
  var tickersP = null;
  function tickers() {
    if (!tickersP) tickersP = DC.load('/data/finance/tickers.json').then(function (j) {
      var by = {};
      j.t.forEach(function (x) { if (!by[x[0]]) by[x[0]] = { sym: x[0], name: x[1], cik: x[2], exch: x[3] }; });
      return { list: j.t, bySym: by };
    }, function () { tickersP = null; return { list: [], bySym: {} }; });
    return tickersP;
  }
  function matches(T, q, n) {
    q = q.trim().toUpperCase();
    if (!q) return [];
    var exact = [], pre = [], name = [];
    for (var i = 0; i < T.list.length && name.length < 200; i++) {
      var x = T.list[i];
      if (x[0] === q) exact.push(x);
      else if (x[0].indexOf(q) === 0) pre.push(x);
      else if (q.length > 2 && x[1].toUpperCase().indexOf(q) >= 0) name.push(x);
    }
    pre.sort(function (a, b) { return a[0].length - b[0].length; });
    return exact.concat(pre, name).slice(0, n || 12);
  }
  var QUOTE_URL = '/finance/quote/?sym=';
  function runCmd(input) {
    var q = input.value.trim().toUpperCase();
    if (!q) return;
    var compact = q.replace(/[\s-]+/g, '');
    if (/^(HELP|COMMANDS|\?)$/.test(q)) { input.value = ''; NSKN.help(input); return; }
    var word = NSKN.page(q);
    if (/^(GO|OPEN) |^\//.test(q)) { if (word) location.href = word; else notFound(); return; }   // "GO IR": a page, even if the word is also a ticker
    if (CMDS[compact]) { location.href = CMDS[compact]; return; }
    var go = function (sym) { location.href = (window.DC_DEFAULT_URL || QUOTE_URL) + encodeURIComponent(sym); };
    var symLike = /^[A-Z0-9^][A-Z0-9.\-=^]{0,11}$/.test(q), sym = q.replace(/\./g, '-');
    /* pages can register their own lookup (the Sports pages resolve team names first) */
    var page = window.DC_LOOKUP ? window.DC_LOOKUP(q) : Promise.resolve(null);
    page.then(function (href) {
      if (href) { location.href = href; return; }
      if (window.DC_SPORTS && word) { location.href = word; return; }
      if (window.DC_SPORTS && q.length > 5) { notFound(); return; }   // a long word on a sports page is not a ticker
      tickerLookup();
    }, tickerLookup);
    function notFound() { input.value = ''; input.placeholder = '"' + q + '" NOT FOUND · TRY A TEAM, PAGE OR HELP'; }
    function tickerLookup() { tickers().then(function (T) {
      if (T.bySym[sym]) { go(sym); return; }                 // exact US ticker
      if (word) { location.href = word; return; }            // a page name
      var m = q.length > 2 ? matches(T, q, 1)[0] : null;      // company name
      if (m && (m[0] === sym || m[1].toUpperCase().indexOf(q) >= 0)) { go(m[0]); return; }
      if (symLike) { go(sym); return; }                      // index, ETF or other symbol Yahoo may know
      input.value = '';
      input.placeholder = '"' + q + '" NOT FOUND · TRY A TICKER, COMPANY, PAGE OR HELP';
    }); }
  }
  /* type-ahead: suggestions from the SEC list in a native datalist */
  // "/" or Ctrl/Cmd+K jumps to the command line from anywhere on the page
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    var k = (e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K');
    if (!k && (e.key !== '/' || /INPUT|TEXTAREA|SELECT/.test(tag) || e.target.isContentEditable)) return;
    var inp = document.querySelector('input.t-input');
    if (!inp) return;
    e.preventDefault(); inp.focus(); inp.select();
  });
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || !el.classList || !el.classList.contains('t-input')) return;
    var v = el.value;
    if (!el.getAttribute('list')) {
      var dl = document.createElement('datalist');
      dl.id = 'dc-tickers-' + Math.random().toString(36).slice(2, 7);
      document.body.appendChild(dl);
      el.setAttribute('list', dl.id);
    }
    if (window.DC_SUGGEST) {
      window.DC_SUGGEST(v).then(function (opts) {
        if (el.value !== v) return;
        var dl = document.getElementById(el.getAttribute('list'));
        dl.innerHTML = '';
        opts.forEach(function (x) { var o = document.createElement('option'); o.value = x.value; o.label = x.label; dl.appendChild(o); });
      });
      return;
    }
    tickers().then(function (T) {
      if (el.value !== v) return;
      var dl = document.getElementById(el.getAttribute('list'));
      dl.innerHTML = '';
      matches(T, v, 12).forEach(function (x) {
        var o = document.createElement('option');
        o.value = x[0];
        o.label = F.firm(x[1]) + (x[3] ? ' · ' + x[3] : '');
        dl.appendChild(o);
      });
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('t-input')) { e.preventDefault(); runCmd(e.target); }
  });
  document.addEventListener('submit', function (e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-cmd')) {
      e.preventDefault();
      var i = e.target.querySelector('.t-input'); if (i) runCmd(i);
    }
  });

  /* Share counts are settled in the nightly data build (pipeline/share_units.py) and stored in each ownership and quote
     file as `now`: {shares, date, src, est, ratio, unit, splits, why}. The page only reads that record. A ticker with
     no file uses its latest SEC cover count, and only from a filer that reports every quarter: a yearly foreign filer's
     count may be home-market shares, which do not match the US price. `quote` carries Yahoo's split dates: a split
     newer than the count, which the nightly build has not seen, is applied here. */
  F.shareCount = function (file, fin, quote) {
    var late = function (x) {
      var seen = x.splits.map(function (s) { return s[0]; });
      var more = ((quote || {}).splits || []).filter(function (s) { return s[1] > 0 && s[0] > x.date && !seen.some(function (d) { return Math.abs(Date.parse(d) - Date.parse(s[0])) <= 5 * 86400000; }); });
      if (!more.length) return x;
      var k = more.reduce(function (a, s) { return a * s[1]; }, 1);
      return Object.assign({}, x, { shares: x.shares * k, own: x.own ? x.own * k : x.own, unit: (x.unit || 1) * k, splits: x.splits.concat(more) });
    };
    var b = file && (file.now || file.basis);
    var age = function (day) { return (Date.now() - Date.parse(day)) / 86400000; };
    if (b && b.shares > 0 && age(b.date) <= (b.annual ? 460 : 200)) return late(Object.assign({}, b, { splits: b.splits || [] }));
    if (b && b.why) return { shares: null, why: b.why, ratio: b.ratio || 1, splits: b.splits || [] };
    if (fin && fin.shares > 0 && !fin.annual && age(fin.sharesAsOf) >= 0 && age(fin.sharesAsOf) <= 185)
      return late({ shares: fin.shares, date: fin.sharesAsOf, src: 'SEC filing cover', ratio: 1, splits: [] });
    return { shares: null, ratio: 1, splits: [] };
  };
  /* where a share count comes from, in words */
  F.countNote = function (b) {
    if (!b || !b.shares) return b && b.why || 'share count unavailable';
    var bits = [(b.src === 'Nasdaq' ? 'share count estimated from Nasdaq\'s market cap' : b.src === 'SEC filing cover' ? 'shares from the latest SEC filing cover' : 'shares from the SEC ' + b.src) + ', ' + b.date];
    if (b.est && b.src !== 'Nasdaq') bits.push('estimate');
    if (b.ratio && b.ratio !== 1) bits.push('1 US receipt = ' + (b.ratio > 1 ? F.n(b.ratio, b.ratio % 1 ? 2 : 0) + ' home-market shares' : '1/' + F.n(1 / b.ratio, 0) + ' of a home-market share'));
    var k = F.splitsSince(b, b.date);
    if (k !== 1) bits.push('adjusted for a ' + (k > 1 ? F.n(k, k % 1 ? 1 : 0) + '-for-1' : '1-for-' + F.n(1 / k, 0)) + ' split since');
    return bits.join('; ');
  };
  /* new units per old unit for splits after a day */
  F.splitsSince = function (b, day) {
    return ((b && b.splits) || []).reduce(function (k, s) { return s[0] > day ? k * s[1] : k; }, 1);
  };
  F.cleanName = function (v) { return String(v || '').replace(/&amp;/gi,'&').replace(/\\+\s*$/,'').trim(); };
  /* Insider trades. A price is believed when it is within a third to three times that day's close, in the units the
     stock traded in that day (the chart is split-adjusted, so later splits are undone). A receipt's insiders often
     trade the home-market shares: those are kept and labeled. A row that fails is left out of the total, which is then
     called partial. `trades` is every open-market trade of the year; `rows` is the short list on the page. */
  F.safeTrades = function (i, quote, basis) {
    if (!i) return i;
    var ch = quote && quote.charts && quote.charts['1Y'], now = quote && quote.quote && quote.quote.price;
    var ratio = basis && basis.ratio || 1;
    var closeOn = function (day) {
      var at = Date.parse(day) / 1000 + 86400, best = null;
      if (ch && ch.t) for (var k = 0; k < ch.t.length && ch.t[k] < at; k++) if (ch.c[k]) best = ch.t[k] >= at - 8 * 86400 ? ch.c[k] : null;
      return best || now;
    };
    var near = function (a, b) { return a > 0 && b > 0 && a / b < 3 && b / a < 3; };
    var check = function (x) {
      if (x.foreign || !(x.price > 0)) return 'bad';
      var day = String(x.date || x.filed || '').slice(0, 10), c = day && closeOn(day);
      if (!c) return 'bad';
      var then = c * F.splitsSince(basis, day);
      if (ratio !== 1 && near(x.price * ratio, then) && Math.abs(Math.log(x.price * ratio / then)) < Math.abs(Math.log(x.price / then))) return 'ordinary';
      if (near(x.price, then)) return 'ok';
      // filed after a split that came within weeks of the trade: the form may already use the new units
      return near(x.price, c) && F.splitsSince(basis, day) !== 1 && F.splitsSince(basis, new Date(Date.parse(day) + 45 * 86400000).toISOString().slice(0, 10)) === 1 ? 'ok' : 'bad';
    };
    var out = Object.assign({}, i), open = function (x) { return x.code === 'P' || x.code === 'S'; };
    out.rows = (i.rows || []).map(function (x) {
      var z = Object.assign({}, x, { name: F.cleanName(x.name), role: F.cleanName(x.role) });
      if (x.foreign) { z.price = z.value = null; return z; }
      if (!open(x)) return z;
      var c = check(x);
      if (c === 'bad') { z.price = z.value = null; }
      if (c === 'ordinary') z.ordinary = true;
      return z;
    });
    // the year's total, from every trade and not only the rows shown
    var all = i.trades ? i.trades.map(function (t) { return { date: t[0], code: t[1], shares: t[2], price: t[3], foreign: t[4] === 1 }; }) : (i.rows || []).filter(open);
    var whole = i.trades || all.length === (i.sales || 0) + (i.buys || 0) || all.length < 12;
    var good = all.filter(function (x) { return check(x) !== 'bad'; });
    out.skipped = all.length - good.length;
    if (i.trades || out.skipped) out.net = good.length ? good.reduce(function (v, x) { return v + (x.code === 'P' ? 1 : -1) * (x.shares || 0) * x.price; }, 0) : all.length ? null : i.net;
    out.partial = out.skipped > 0 || !whole;
    out.ordinary = ratio !== 1 && all.some(function (x) { return check(x) === 'ordinary'; });
    return out;
  };

  /* Light and Dark: hold the page's panels back until its own data files have been read, then show them all at once.
     Calls to other services are not waited for, and nothing waits longer than 1.5 seconds. */
  function settle() {
    // a team's header and record come from the scores service, so its page waits for that too
    var own = /^\/sports\/team\//.test(location.pathname) ? /^\/(data|api\/espn)\// : /^\/data\//;
    var root = document.documentElement, busy = 1, plainFetch = window.fetch;
    root.classList.add('settling');
    var show = function () { root.classList.remove('settling'); if (window.fetch === track) window.fetch = plainFetch; };
    var done = function () { if (--busy === 0) setTimeout(function () { if (!busy) requestAnimationFrame(show); }, 40); };
    var hold = function (p) { busy++; p.then(done, done); return p; };
    var track = function (what) {
      var p = plainFetch.apply(window, arguments);
      if (!own.test(String(what && what.url || what))) return p;
      return hold(p.then(function (r) {
        var read = r.json.bind(r);
        r.json = function () { return hold(read()); };
        return r;
      }));
    };
    window.fetch = track;
    setTimeout(show, 1500);
    return done;   // call once the page itself has started
  }

  window.DC = {
    tickers: tickers,
    /* Revalidate stable data URLs with the server. */
    load: function (path) {
      return fetch(path, {cache:'no-cache'}).then(function (r) {
        if (!r.ok) throw new Error(r.status + ' ' + path);
        return r.json();
      });
    },
    /* Core-ticker quote files are built once a night, so on their own they show the previous close as if it were
       today's. overlayLive asks /api/quote for a fresh price and merges it over the file: price, change, charts and the
       numbers that depend on price move; everything else stays from the file. Resolves to the updated q, or to the
       same q object when the live call fails (callers compare with !== to know whether the overlay landed). */
    overlayLive: function (q) {
      if (!q || !q.sym) return Promise.resolve(q);
      return fetch('/api/quote?part=price&sym=' + encodeURIComponent(q.sym), {cache:'no-cache'}).then(function (r) { return r.ok ? r.json() : null; }).then(function (P) {
        if (!P || !P.quote || !(P.quote.price > 0)) return q;
        var old = q.quote && q.quote.price, out = Object.assign({}, q);
        out.quote = Object.assign({}, q.quote, P.quote);
        ['charts', 'ytd', 'y1', 'updated'].forEach(function (k) { if (P[k] != null) out[k] = P[k]; });
        if (q.stats && old > 0) {
          var k = P.quote.price / old;
          out.stats = Object.assign({}, q.stats);
          if (P.stats && P.stats.dividends) out.stats.dividends = P.stats.dividends;
          ['mcap', 'pe'].forEach(function (f) { if (out.stats[f] > 0) out.stats[f] = out.stats[f] * k; });
        }
        // the stock's own row in the peer table shows the same figures as its key stats (audit F-H4: Costco's market
        // cap read 472.52B in one and 479.1B in the other); the other peers stay at their nightly close
        if (q.peerRows) out.peerRows = q.peerRows.map(function (p) {
          return p.me ? Object.assign({}, p, { mcap: out.stats ? out.stats.mcap : p.mcap, pe: out.stats ? out.stats.pe : p.pe, ytd: out.ytd, y1: out.y1 }) : p;
        });
        out.liveOverlay = true;
        return out;
      }, function () { return q; });
    },
    mount: function (Component, defaults) {
      var props = {};
      for (var k in (defaults || {})) if (k.charAt(0) !== '$' && defaults[k] && 'default' in defaults[k]) props[k] = defaults[k]['default'];
      var c = new Component(props);
      // deep links: ?mode=1&sport=football or ?sym=AAPL preset the page's state
      var init = {};
      // page settings from the address (?sym=, ?lg=, ?tab=...): simple values only. A parameter may not replace loaded
      // data (an object or list in the page's state), an internal key, or carry a very long value (audit F-L)
      var base = c.state || {};
      new URLSearchParams(location.search).forEach(function (v, k) {
        if (!/^[A-Za-z][\w-]{0,31}$/.test(k) || v.length > 200 || k === 'constructor' || k === 'prototype') return;
        if (base[k] !== null && typeof base[k] === 'object') return;
        if (typeof base[k] === 'function') return;
        init[k] = /^-?\d{1,15}$/.test(v) ? Number(v) : v;
      });
      if (Object.keys(init).length) c.state = Object.assign({}, c.state || {}, init);
      c._root = document.getElementById('app');
      c._root.innerHTML = '';   // drop the text-only copy that crawlers read before scripts run
      c._mounted = true;
      var started = modern ? settle() : null;
      render(c);
      if (c.componentDidMount) c.componentDidMount();
      if (started) started();
      window.addEventListener('pagehide', function () { if (c.componentWillUnmount) c.componentWillUnmount(); });
      return c;
    }
  };
})();
