(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var root = $('root');
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var DGST_URL = 'mailto:skownclaude@agentmail.to?subject=SUBSCRIBE&body=Sign%20me%20up%20for%20the%20Detroit%20%2B%20MSU%20Morning%20Digest.';
  var started = Date.now();

  var state = { active: 'overview', last: 'NONE', log: [], booting: false, bootOut: false };

  /* ---------- small helpers ---------- */
  function setBind(name, value) {
    var els = document.querySelectorAll('[data-bind="' + name + '"]');
    for (var i = 0; i < els.length; i++) els[i].textContent = value;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function p2(n) { return String(n).padStart(2, '0'); }

  /* ---------- clocks, uptime, session ---------- */
  /* The visitor's own zone first, then three market cities (a fourth stands in if the visitor is in one of them). */
  var LOCAL_TZ = 'UTC';
  try { LOCAL_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) {}
  var ZONE = (function () {
    try {
      var n = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date()).filter(function (p) { return p.type === 'timeZoneName'; })[0];
      return n ? n.value.replace(/^([ECMP])[SD]T$/, '$1T') : 'LOCAL';
    } catch (e) { return 'LOCAL'; }
  })();
  var CLOCKS = [['LOCAL', LOCAL_TZ]].concat([['NYC', 'America/New_York'], ['LDN', 'Europe/London'], ['TYO', 'Asia/Tokyo'], ['HKG', 'Asia/Hong_Kong']]
    .filter(function (c) { return c[1] !== LOCAL_TZ; }).slice(0, 3));
  var fmt = {};
  CLOCKS.forEach(function (c) {
    fmt[c[1]] = new Intl.DateTimeFormat('en-US', { timeZone: c[1], hourCycle: 'h23', weekday: 'short', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });
  var clockRows = CLOCKS.map(function (c) {
    var row = el('div', 'nk-clk');
    var city = el('span', 'nk-clk-c', c[0]);
    var t = el('span', 'nk-clk-t');
    var d = el('span', 'nk-clk-d');
    row.appendChild(city); row.appendChild(t); row.appendChild(d);
    $('clocks').appendChild(row);
    return { tz: c[1], t: t, d: d };
  });
  function parts(date, tz) {
    var o = {};
    fmt[tz].formatToParts(date).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  var chiNow = '--:--:--';
  function tick() {
    var now = new Date();
    clockRows.forEach(function (r, i) {
      var p = parts(now, r.tz);
      var time = p.hour + ':' + p.minute + ':' + p.second;
      r.t.textContent = time;
      r.d.textContent = (p.weekday + ' ' + p.month + ' ' + p.day).toUpperCase();
      if (i === 0) chiNow = time;
    });
    setBind('chiTime', chiNow);
    setBind('zoneLabel', ZONE);
    var up = Math.floor((Date.now() - started) / 1000);
    setBind('uptime', p2(Math.floor(up / 3600)) + ':' + p2(Math.floor(up / 60) % 60) + ':' + p2(up % 60));
    setBind('viewport', window.innerWidth + ' × ' + window.innerHeight);
    var chiTape = document.getElementById('tapeChi');
    if (chiTape) chiTape.textContent = ZONE + ' ' + chiNow;
    var chiTape2 = document.getElementById('tapeChi2');
    if (chiTape2) chiTape2.textContent = ZONE + ' ' + chiNow;
  }
  try { setBind('tz', Intl.DateTimeFormat().resolvedOptions().timeZone || '—'); } catch (e) { setBind('tz', '—'); }

  /* ---------- navigation + panels ---------- */
  var TITLES = { contact: 'CONTACT » NSKN', digest: 'DGST » DETROIT + MSU MORNING DIGEST' };
  function setLast(label) { state.last = label; setBind('last', label); }
  function setActive(k, label) {
    state.active = k;
    if (label) setLast(label);
    var navs = document.querySelectorAll('.nk-side [data-go]');
    for (var i = 0; i < navs.length; i++) {
      var on = navs[i].getAttribute('data-go') === k;
      navs[i].classList.toggle('is-on', on);
      if (on) navs[i].setAttribute('aria-current', 'page'); else navs[i].removeAttribute('aria-current');
    }
    var show = !!TITLES[k];
    $('panel').hidden = !show;
    $('panelTitle').textContent = TITLES[k] || '';
    var panels = document.querySelectorAll('[data-panel]');
    for (var j = 0; j < panels.length; j++) panels[j].hidden = panels[j].getAttribute('data-panel') !== k;
    $('secDgst').classList.toggle('is-hl', k === 'digest');
    if (show && label) {
      $('panel').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
      // move keyboard and screen-reader focus to the panel that just opened
      var pt = $('panelTitle'); pt.setAttribute('tabindex', '-1'); try { pt.focus({ preventScroll: true }); } catch (e) { pt.focus(); }
    }
    try { history.replaceState(null, '', show ? '#' + k : location.pathname); } catch (e) { /* ignore */ }
  }
  var LABEL = { overview: 'HOME', contact: 'CONTACT', digest: 'DGST' };
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-go]') : null;
    if (!t || !root.contains(t)) return;
    var k = t.getAttribute('data-go');
    if (t.tagName === 'A') e.preventDefault();   // a real #digest link for visitors without JavaScript; here the panel opens instead
    if (TITLES[k]) opener = t;
    setActive(k, LABEL[k]);
    if (!TITLES[k] && opener && t.closest('#panel')) { try { opener.focus(); } catch (x) {} opener = null; }
  });
  var opener = null;

  /* ---------- command line: a ticker, a team, a page or HELP ---------- */
  (function () {
    var form = $('homeCmd'), input = $('homeCmdIn'), say = $('homeCmdSay');
    if (!form || !window.NSKN) return;
    if (matchMedia('(max-width:760px)').matches) input.placeholder = 'TYPE HELP';   // the longer hint doesn't fit a phone
    var note = function (t) { input.value = ''; input.placeholder = t; say.textContent = t; };
    var json = function (u) { return fetch(u).then(function (r) { if (r.ok) return r.json(); if (r.status === 404 || r.status === 400) return null; throw new Error(r.status); }); };
    var go = function (h) { location.href = h; };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim().toUpperCase(), low = q.toLowerCase();
      if (!q) return;
      if (/^(HELP|COMMANDS|\?)$/.test(q)) { input.value = ''; NSKN.help(input); return; }
      if (q === 'CONTACT' || q === 'DIGEST') { input.value = ''; setActive(q === 'DIGEST' ? 'digest' : 'contact', q === 'DIGEST' ? 'DGST' : 'CONTACT'); return; }
      var page = NSKN.page(q), missing = '"' + q + '" NOT FOUND · TRY HELP';
      if (/^(GO|OPEN) |^\//.test(q)) { if (page) go(page); else note(missing); return; }
      say.textContent = 'Looking up ' + q;
      // an exact ticker first, then a page, then a team, then a company name
      json('/api/ticker?sym=' + encodeURIComponent(q)).then(function (t) {
        if (t && t.sym) return go('/finance/quote/?sym=' + encodeURIComponent(t.sym));
        if (page) return go(page);
        return json('/data/sports/teams.json').then(function (T) {
          var hit = null;
          Object.keys((T || {}).leagues || {}).some(function (lg) { return T.leagues[lg].some(function (x) { return [x.name, x.nick, x.loc].some(function (n) { return n && n.toLowerCase() === low; }) && (hit = '/sports/team/?lg=' + lg + '&id=' + encodeURIComponent(x.id)); }); });
          if (hit) return go(hit);
          return json('/api/ticker?q=' + encodeURIComponent(q)).then(function (r) { var m = ((r || {}).matches || [])[0]; if (m) go('/finance/quote/?sym=' + encodeURIComponent(m.sym)); else note(missing); });
        });
      }).catch(function () { if (page) go(page); else note('LOOKUP UNAVAILABLE · TRY AGAIN IN A MINUTE'); });
    });
    document.addEventListener('keydown', function (e) {
      if (document.documentElement.classList.contains('modern') || document.querySelector('dialog[open]')) return;
      var k = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k', tag = (e.target && e.target.tagName) || '';
      if (!k && (e.key !== '/' || /INPUT|TEXTAREA|SELECT/.test(tag))) return;
      e.preventDefault(); input.focus(); input.select();
    });
  })();
  // Escape closes an open panel and hands focus back to the control that opened it
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || $('panel').hidden) return;
    setActive('overview', 'HOME');
    if (opener) { try { opener.focus(); } catch (x) {} opener = null; }
  });

  /* ---------- hero: one big word that cycles MARKETS → SPORTS → GAMES ----------
     Each mode recolors the hero, morphs the wireframe into its own surface, and retypes the line under the
     headline with live numbers when they're in. Hovering a section card (or a mode tab) jumps to that mode. */
  var MODES = [
    { k: 'mkt', word: 'MARKETS', rgb: [255, 191, 58], card: 'secMkt', fig: 'FIG.1 · DECORATIVE SURFACE · MOVE TO TILT',
      line: function (L) { return L.spx ? 'S&P 500 ' + L.spx + '  ·  quotes, filings & 13F ownership for any US ticker' : 'quotes, filings & 13F ownership for any US ticker'; } },
    { k: 'sprt', word: 'SPORTS', rgb: [61, 242, 255], card: 'secSprt', fig: 'FIG.2 · DECORATIVE FIELD · MOVE TO TILT',
      line: function (L) { return (L.live ? L.live + ' games in progress  ·  ' : L.next ? 'next up: ' + L.next + '  ·  ' : '') + 'scores, odds & simulations, every league'; } },
    { k: 'mus', word: 'GAMES', rgb: [213, 139, 255], card: 'secGames', fig: 'FIG.3 · DECORATIVE RIPPLE · MOVE TO TILT',
      line: function () { return 'guess the song from a one-second clip  ·  new daily challenge every day'; } }
  ];
  var LIVE = window.NSKN_LIVE = window.NSKN_LIVE || {};
  var mode = 0, modeAt = 0, held = false, CYCLE = 6500;
  var scr = null, typ = null, typedOnce = false;
  var G = '#$%&*+=<>/?|0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  function type() {
    var T = MODES[mode].line(LIVE);
    var out = $('typed'), sr = $('typedSr');
    if (sr) sr.textContent = T;   // screen readers get the whole line at once, not letter by letter
    clearInterval(typ);
    if (reduced) { out.textContent = T; return; }
    var i = 0;
    typ = setInterval(function () { i++; out.textContent = T.slice(0, i); if (i >= T.length) clearInterval(typ); }, 18);
  }
  function scramble() {
    var A = MODES[mode].word, a = $('wordA');
    typedOnce = true;
    if (reduced) { a.textContent = A; type(); return; }
    var from = a.textContent || '', n = Math.max(from.length, A.length), dur = 700, start = performance.now();
    var locks = []; for (var q = 0; q < n; q++) locks.push(dur * (0.25 + 0.75 * q / n) * (0.7 + Math.random() * 0.3));
    clearInterval(scr);
    scr = setInterval(function () {
      var e = performance.now() - start, out = '';
      for (var i = 0; i < n; i++) out += e >= locks[i] ? (A[i] || '') : G[Math.floor(Math.random() * G.length)];
      a.textContent = out;
      if (e >= dur) { clearInterval(scr); scr = null; a.textContent = A; }
    }, 40);
    type();
  }
  function setMode(i, why) {
    i = (i + MODES.length) % MODES.length;
    var changed = i !== mode;
    mode = i; modeAt = performance.now();
    var m = MODES[i], hero = $('hero');
    hero.setAttribute('data-mode', m.k);
    hero.style.setProperty('--hg', 'rgb(' + m.rgb.join(',') + ')');
    if ($('modeIdx')) $('modeIdx').textContent = '0' + (i + 1);
    $('modeName').textContent = m.word;
    if ($('fig')) $('fig').textContent = m.fig;
    var tabs = document.querySelectorAll('.nk-mode');
    for (var t = 0; t < tabs.length; t++) { var on = +tabs[t].getAttribute('data-mode') === i; tabs[t].classList.toggle('is-on', on); tabs[t].setAttribute('aria-pressed', on); }
    MODES.forEach(function (x, k) { var c = $(x.card); if (c) c.classList.toggle('is-mode', k === i); });
    if (changed || why === 'start') scramble();
  }
  // a tab's progress bar shows time until the next mode; hovering anything in the hero holds the current one
  function cycleTick(now) {
    if (!state.booting && !held && !reduced && now - modeAt > CYCLE && !document.hidden) setMode(mode + 1);
    var bar = document.querySelector('.nk-mode.is-on .nk-mode-bar');
    var f = held || reduced ? 1 : Math.min(1, (now - modeAt) / CYCLE);
    if (bar) bar.style.transform = 'scaleX(' + f.toFixed(3) + ')';
  }
  MODES.forEach(function (m, i) {
    var c = $(m.card);
    if (!c) return;
    c.addEventListener('pointerenter', function () { held = true; setMode(i); });
    c.addEventListener('focus', function () { held = true; setMode(i); });
    c.addEventListener('pointerleave', function () { held = false; modeAt = performance.now(); });
    c.addEventListener('blur', function () { held = false; modeAt = performance.now(); });
  });
  document.querySelectorAll('.nk-mode').forEach(function (b) {
    b.addEventListener('click', function () { setMode(+b.getAttribute('data-mode')); });
  });
  $('word').addEventListener('pointerenter', function () { if (!state.booting && !scr) scramble(); });
  // cursor spotlight on the hero
  $('hero').addEventListener('pointermove', function (e) {
    var r = this.getBoundingClientRect();
    this.style.setProperty('--sx', (e.clientX - r.left) + 'px');
    this.style.setProperty('--sy', (e.clientY - r.top) + 'px');
  });
  // keys: 1-3 pick a mode; ← → step through modes
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT|A|BUTTON/.test(tag) && !/^(BODY|HTML)$/.test(tag) && !(e.target.closest && e.target.closest('#hero'))) return;
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.metaKey || e.ctrlKey || e.altKey || !$('panel').hidden) return;
    if (e.key >= '1' && e.key <= '3') setMode(+e.key - 1);
    else if (e.key === 'ArrowRight') setMode(mode + 1);
    else if (e.key === 'ArrowLeft') setMode(mode - 1);
  });
  // touch and keyboard users cannot hover: a tap on the hero stops the rotation, a tap on the ticker pauses it (tap again to resume)
  $('hero').addEventListener('touchstart', function () { held = true; }, { passive: true });
  var tk = document.querySelector('.nk-tick');
  if (tk) {
    var pauseControl = document.getElementById('classicMotion');
    function applyMotion(off) {
      var resume = reduced && !off;
      reduced = off;
      tk.classList.toggle('is-paused',off);
      document.documentElement.classList.toggle('terminal-paused',off);
      pauseControl.textContent = off ? 'Play motion' : 'Pause motion';
      if(resume && !looping && heroOn){looping=true;requestAnimationFrame(draw);}
    }
    NSKN.motion.on(applyMotion);
    applyMotion(NSKN.motion.paused());
    tk.addEventListener('click',function(){NSKN.motion.set(!reduced);});
  }
  // live numbers arrive later; retype the line if the current mode can use them
  LIVE.onUpdate = function () { if (!state.booting && typedOnce) type(); };

  /* ---------- boot sequence ---------- */
  // version string follows the calendar (YY.MM) so it never reads months out of date
  var NOW = new Date(), VER = String(NOW.getFullYear()).slice(2) + '.' + ('0' + (NOW.getMonth() + 1)).slice(-2);
  var BOOT = [
    ['NSKN TERMINAL v' + VER + ' · (C) ' + NOW.getFullYear() + ' NATHAN SKOWN', 'READY'],
    ['POST · MEMORY CHECK · PHOSPHOR P1', 'OK'],
    ['MOUNT  /website', 'OK'],
    ['MOUNT  /website/finance', 'OK'],
    ['MOUNT  /website/sports', 'OK'],
    ['MOUNT  /website/games', 'OK'],
    ['HANDSHAKE  nathanskown.dev:443', 'OK'],
    ['SYNC CLOCKS  ' + CLOCKS.map(function (c) { return c[0]; }).join(' · '), 'OK'],
    ['BUILD SURFACES  IV(K,T) · WP(M,T) · FFT(F,T) · 36x22 MESH', 'OK'],
    ['INDEX SECTIONS  MARKET ANALYSIS · SPORTS · GAMES', 'OK']
  ];
  var bootN = 0, bt = null;
  function bootLine(b) {
    var row = el('div', 'nk-bl');
    row.appendChild(el('span', '', b[0]));
    row.appendChild(el('span', 'nk-lead'));
    row.appendChild(el('span', 'nk-ok', b[1]));
    return row;
  }
  function runBoot() {
    var boot = $('boot');
    state.booting = true; state.bootOut = false; bootN = 0;
    $('bootLines').textContent = ''; $('bootReady').textContent = ''; $('bootBar').style.width = '0%';
    boot.classList.remove('is-out'); boot.hidden = false;
    var step = function () {
      if (!state.booting || state.bootOut) return;
      $('bootLines').appendChild(bootLine(BOOT[bootN]));
      bootN++;
      $('bootBar').style.width = Math.round(bootN / BOOT.length * 100) + '%';
      // about one second in all (owner's choice): ten lines at ~55 ms, a short READY hold, then the fade
      if (bootN < BOOT.length) bt = setTimeout(step, 45 + Math.random() * 20);
      else { $('bootReady').textContent = 'READY.'; bt = setTimeout(function () { endBoot(false); }, 180); }
    };
    setBehind(true);
    try { $('skipBoot').focus({ preventScroll: true }); } catch (e) { }
    clearTimeout(bt); bt = setTimeout(step, 60);
  }
  function endBoot(skip) {
    if (!state.booting || state.bootOut) return;
    clearTimeout(bt);
    state.bootOut = true;
    $('boot').classList.add('is-out');
    setBehind(false);
    bt = setTimeout(function () { $('boot').hidden = true; state.booting = false; modeAt = performance.now(); scramble(); }, 220);
  }
  // while the boot screen is up, the page behind it can't take focus or be read out
  function setBehind(on) {
    // every sibling of the boot screen and of each box it sits in, up to <body>
    for (var n = $('boot'); n && n !== document.body; n = n.parentNode) {
      Array.prototype.forEach.call(n.parentNode.children, function (c) {
        if (c === n || c.tagName === 'SCRIPT') return;
        if (on) c.setAttribute('inert', ''); else c.removeAttribute('inert');
      });
    }
  }
  $('skipBoot').addEventListener('click', function () { endBoot(true); });

  /* ---------- implied-vol surface ---------- */
  var canvas = $('surface'), hero = $('hero');
  var t0 = 0, mx = 0, my = 0, tmx = 0, tmy = 0;
  hero.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect();
    tmx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    tmy = ((e.clientY - r.top) / r.height - 0.5) * 2;
  });
  hero.addEventListener('pointerleave', function () { tmx = 0; tmy = 0; });
  var RGB = '255,191,58', CUR = [255, 191, 58], MW = [1, 0, 0];
  var TENORS = ['1M', '2M', '3M', '4M', '5M', '6M', '7M', '8M', '9M', '10M', '11M', '1Y', '13M', '14M', '15M', '16M', '18M', '19M', '20M', '21M', '22M', '2Y'];
  function draw(now) {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (w > 0 && h > 0) {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!t0) t0 = now;
      var t = reduced ? 3 : (now - t0) / 1000;
      mx += (tmx - mx) * 0.05; my += (tmy - my) * 0.05;
      cycleTick(now);
      // ease color and surface shape toward the current mode
      var tgt = MODES[mode].rgb, ease = reduced ? 1 : 0.06;
      for (var c3 = 0; c3 < 3; c3++) { CUR[c3] += (tgt[c3] - CUR[c3]) * ease; MW[c3] += ((c3 === mode ? 1 : 0) - MW[c3]) * ease; }
      RGB = CUR.map(Math.round).join(',');
      var dom = MW.indexOf(Math.max.apply(null, MW));
      var narrow = w < 700;
      var cx = narrow ? w * 0.5 : w * 0.8;
      var cy = narrow ? h - Math.min(170, h * 0.27) : h * 0.45;
      var S = narrow ? Math.min(w * 0.42, 172) : Math.min(w * 0.22, h * 0.4, 210);
      var yaw = -0.62 + Math.sin(t * 0.12) * 0.55 + mx * 0.7;
      var pitch = 0.5 + my * 0.28;
      var cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      var proj = function (u, v, z) {
        var X = u * cyw - v * syw, D = u * syw + v * cyw, zz = z * 0.85;
        var Y = zz * cp + D * sp, Dz = D * cp - zz * sp, k = 3.4 / (3.4 + Dz);
        return [cx + X * S * k, cy - Y * S * k, Dz];
      };
      var fMkt = function (u, v) {   // implied vol: smile across strikes, flattening with tenor
        var T = (v + 1) / 2;
        return 0.52 * u * u * (1.1 - 0.7 * T) - 0.17 * u * (1 - 0.55 * T) + 0.24 * Math.exp(-3.4 * T)
          + 0.05 * Math.sin(2.4 * u + 1.9 * v + t * 0.9) + 0.03 * Math.cos(3.3 * v - t * 0.6 + u * 1.3) - 0.12;
      };
      var fSprt = function (u, v) {  // win probability: a logistic cliff in score margin that sharpens as the clock runs out
        var T = (v + 1) / 2, k = 2.2 + 7 * T, m = u - 0.35 * Math.sin(t * 0.5 + T * 2.2);
        return 0.62 / (1 + Math.exp(-k * m)) - 0.3 + 0.025 * Math.sin(4 * u - t * 1.3 + v * 3);
      };
      var fMus = function (u, v) {   // spectrum ripple: rings spreading from a pulsing center
        var r = Math.sqrt(u * u + v * v), beat = 0.75 + 0.25 * Math.abs(Math.sin(t * 2.1));
        return 0.3 * beat * Math.cos(8 * r - t * 3.2) * Math.exp(-1.5 * r) + 0.05 * Math.sin(6 * u + t * 1.7) * Math.cos(5 * v - t) - 0.02;
      };
      var surf = function (u, v) {
        var z = 0;
        if (MW[0] > 0.002) z += MW[0] * fMkt(u, v);
        if (MW[1] > 0.002) z += MW[1] * fSprt(u, v);
        if (MW[2] > 0.002) z += MW[2] * fMus(u, v);
        return z;
      };
      var NU = 36, NV = 22, zF = -0.36, pts = [], best = null, i, j;
      for (j = 0; j < NV; j++) {
        var v = -1 + 2 * j / (NV - 1), row = [];
        for (i = 0; i < NU; i++) {
          var u = -1 + 2 * i / (NU - 1), z = surf(u, v), p = proj(u, v, z);
          p.push(z); row.push(p);
          if (!best || z > best[3]) best = p;
        }
        pts.push(row);
      }
      ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(' + RGB + ',0.18)';
      ctx.beginPath();
      for (var q = 0; q <= 4; q++) {
        var s = -1 + q * 0.5, a = proj(s, -1, zF), b = proj(s, 1, zF);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        a = proj(-1, s, zF); b = proj(1, s, zF);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      [[-1, -1, 0, 0], [1, -1, NU - 1, 0], [-1, 1, 0, NV - 1], [1, 1, NU - 1, NV - 1]].forEach(function (k) {
        var a2 = proj(k[0], k[1], zF), b2 = pts[k[3]][k[2]];
        ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]);
      });
      ctx.stroke(); ctx.setLineDash([]);
      var NB = 7, paths = [];
      for (var bb = 0; bb < NB; bb++) paths.push(new Path2D());
      var bucket = function (z1, z2, d) {
        var zn = ((z1 + z2) / 2 + 0.25) / 1.2, dn = Math.max(0, Math.min(1, (1.4 - d) / 2.8));
        return Math.floor(Math.max(0, Math.min(0.999, 0.62 * zn + 0.38 * dn)) * NB);
      };
      for (j = 0; j < NV; j++) for (i = 0; i < NU; i++) {
        var pp = pts[j][i], qq, bk;
        if (i < NU - 1) { qq = pts[j][i + 1]; bk = bucket(pp[3], qq[3], pp[2]); paths[bk].moveTo(pp[0], pp[1]); paths[bk].lineTo(qq[0], qq[1]); }
        if (j < NV - 1) { qq = pts[j + 1][i]; bk = bucket(pp[3], qq[3], pp[2]); paths[bk].moveTo(pp[0], pp[1]); paths[bk].lineTo(qq[0], qq[1]); }
      }
      for (bb = 0; bb < NB; bb++) {
        ctx.strokeStyle = 'rgba(' + RGB + ',' + (0.1 + 0.82 * Math.pow(bb / (NB - 1), 1.35)).toFixed(3) + ')';
        ctx.lineWidth = bb >= NB - 2 ? 1.3 : 1;
        if (bb === NB - 1) { ctx.shadowColor = 'rgba(' + RGB + ',0.8)'; ctx.shadowBlur = 6; }
        ctx.stroke(paths[bb]); ctx.shadowBlur = 0;
      }
      var js = Math.floor(((t * 0.09) % 1) * NV);
      ctx.strokeStyle = 'rgba(' + RGB + ',0.95)'; ctx.lineWidth = 1.8;
      ctx.shadowColor = 'rgba(' + RGB + ',0.9)'; ctx.shadowBlur = 10;
      ctx.beginPath();
      pts[js].forEach(function (p3, k) { if (k === 0) ctx.moveTo(p3[0], p3[1]); else ctx.lineTo(p3[0], p3[1]); });
      ctx.stroke(); ctx.shadowBlur = 0;
      // no numbers on the hero: it is decoration, and made-up figures (IV, win %) would read as data
    }
    if (!reduced) { if (heroOn) requestAnimationFrame(draw); else looping = false; }
  }
  // pause the hero animation while it is scrolled out of view (the browser already pauses hidden tabs)
  var heroOn = true, looping = true;
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {
    heroOn = es[es.length - 1].isIntersecting;
    if (heroOn && !looping && !reduced) { looping = true; requestAnimationFrame(draw); }
  }).observe(canvas);

  /* ---------- start ---------- */
  tick();
  setInterval(function () { tick(); }, 1000);
  requestAnimationFrame(draw);
  var seen = false;
  try { seen = sessionStorage.getItem('nskn-booted') === '1'; sessionStorage.setItem('nskn-booted', '1'); } catch (e) { seen = false; }
  setMode(0);
  if (!reduced && !seen) runBoot(); else scramble();
  function fromHash() { var k = location.hash.slice(1); if (TITLES[k]) setActive(k, LABEL[k]); }
  fromHash();
  window.addEventListener('hashchange', fromHash);

  /* ---------- Right Now: delayed markets + the next games ---------- */
  (function rightNow() {
    var box = document.getElementById('now');
    if (!box || !window.fetch) return;
    var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var j = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
    var TILES = [['spx', 'S&P 500', 2], ['ixic', 'NASDAQ', 2], ['tnx', 'US 10Y', 2], ['vix', 'VIX', 2]];
    // league-wide scoreboards (trimmed by the site's ESPN proxy); teams this visitor follows on the Sports page come first
    var LGS = [['NFL', 'football/nfl', 'nfl'], ['MLB', 'baseball/mlb', 'mlb'], ['NBA', 'basketball/nba', 'nba'], ['NHL', 'hockey/nhl', 'nhl'],
      ['CFB', 'football/college-football', 'ncaaf'], ['CBB', 'basketball/mens-college-basketball', 'ncaab']];
    var FOLLOWS = [];
    try { FOLLOWS = JSON.parse(localStorage.getItem('skown.sports.follows.v2')) || []; } catch (e) {}
    var followed = function (lg, id) { return FOLLOWS.some(function (f) { return f && f.lg === lg && String(f.id) === String(id); }); };
    var mk = '', games = '';
    function render() { box.innerHTML = mk + games; }
    // games are grouped by their US Eastern date, as ESPN and the Sports page do; clock times stay in the visitor's zone
    var etDay = function (ms) { return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); };
    var etHm = function (ms) { return new Date(ms).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); };
    function when(iso) {
      var d = new Date(iso);
      var same = etDay(d.getTime()) === etDay(Date.now());
      var day = same ? 'TODAY' : new Date(etDay(d.getTime()) + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short' }).toUpperCase();
      // ESPN files games without a set start time at midnight or 11:59 PM Eastern
      if (/^(00:00|24:00|23:59)$/.test(etHm(d.getTime()))) return day + ' TBD';
      var t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '');
      return day + ' ' + t + ' ' + ZONE;
    }
    // yields move in basis points, everything else in percent
    function chgTxt(t, up, sign) {
      if (t.id === 'tnx' && t.chg != null) {
        var bp = Math.abs(t.chg * 100);
        if (bp < 0.05) return 'unch';
        if (t.pct === null || t.pct === undefined) return '—';
      return (up ? '▲' : '▼') + (sign ? (up ? ' +' : ' −') : '') + bp.toFixed(bp < 1 ? 1 : 0) + ' bp';
      }
      if (t.pct === null || t.pct === undefined) return '—';
      return (up ? '▲' : '▼') + (sign ? (up ? ' +' : ' −') : '') + Math.abs(t.pct || 0).toFixed(2) + '%';
    }
    /* Which US stock session the index numbers are from, in New York time: the same rule as F.sess in dc-runtime.js.
       'TODAY' only while that session is open, 'TUE CLOSE' for a closing trade, else 'AS OF TUE 3:30 PM ET'. */
    var nyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
    function nyDay(ms) { return nyFmt.format(new Date(ms)); }
    function sessLabel(d) {
      var stock = (d.tiles || []).find(function (t) { return t.id === 'spx'; });
      var ms = (stock && stock.time || d.asOf) * 1000, s = d.session || {};
      if (!ms) return 'SNAPSHOT';
      var close = Date.parse(s.closeAt), now = Date.now(), day = nyDay(ms);
      var wd = new Date(ms).toLocaleDateString('en-US',{timeZone:'America/New_York',weekday:'short'}).toUpperCase();
      var hm = new Date(ms).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'}) + ' ET';
      var ny = new Date(new Date(ms).toLocaleString('en-US',{timeZone:'America/New_York'}));
      if (s.date === day && now >= close && ms >= close-60000 && ms < close+360000) return wd + ' CLOSE';
      if (day === s.date && day === nyDay(now) && ms <= now && now < close && ny.getHours()*60+ny.getMinutes() >= 570) return 'TODAY';
      return 'AS OF ' + wd + ' ' + hm;
    }
    function closePhrase(sl) {
      return sl && sl.slice(-5) === 'CLOSE' ? sl.charAt(0) + sl.slice(1, 3).toLowerCase() + ' close' : '';
    }
    function hm(ms) { return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ' ' + ZONE; }
    function stamp(ms) {
      return new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + hm(ms);
    }
    /* A section the last refresh could not update keeps its older numbers; the file says when (sectionAsOf).
       Returns that time in ms when it is more than 15 minutes older than the file itself, else 0. */
    function secOld(d, key) {
      var t = Date.parse(((d.sectionAsOf || {})[key]) || ''), u = Date.parse(d.updated || '');
      return !isNaN(t) && !isNaN(u) && u - t > 15 * 60000 ? t : 0;
    }
    var IDXIDS = { spx: 1, ixic: 1, dji: 1, rut: 1, vix: 1, tnx: 1 };
    /* VIX also trades overnight, so a US-session tile can hold a price from outside the 9:30-5:30 New York day.
       Such a price is not a close: it is listed with the round-the-clock prices and shows its own time. */
    var nyMin = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    function offHours(t) {
      if (!t || !t.time) return false;
      var p = nyMin.formatToParts(new Date(t.time * 1000)), h = 0, m = 0;
      p.forEach(function (x) { if (x.type === 'hour') h = +x.value; if (x.type === 'minute') m = +x.value; });
      return h * 60 + m < 570 || h * 60 + m > 1050;
    }
    function inSess(t) { return !!IDXIDS[t.id] && !offHours(t); }
    // paint the markets panel, hero line and ticker from a dashboard snapshot (the hourly file, then the live feed)
    function paint(d) {
      var by = {}; (d.tiles || []).forEach(function (t) { by[t.id] = t; });
      var sl = sessLabel(d), cw = closePhrase(sl), tOld = secOld(d, 'tiles');
      mk = '<dt class="nk-now-h">MARKETS' + (sl ? ' · ' + sl : '') + '</dt>' + TILES.map(function (x) {
        var t = by[x[0]]; if (!t || t.price == null) return '';
        var up = (t.pct || 0) >= 0;
        var px = x[0] === 'tnx' ? t.price.toFixed(2) + '%' : t.price.toLocaleString('en-US', { minimumFractionDigits: x[2], maximumFractionDigits: x[2] });
        return '<dt>' + esc(x[1]) + (offHours(t) ? ' <span class="nk-now-at">' + esc(new Date(t.time * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })) + '</span>' : '') + '</dt><dd>' + px + '</dd><dd class="nk-chg' + (up ? '' : ' nk-dn') + '">' + chgTxt(t, up, true) + '</dd>';
      }).join('') + '<dd class="nk-now-note">Yahoo Finance · delayed ~15 min</dd>';
      // hero line, MKT card and the scrolling ticker share these numbers
      var L = window.NSKN_LIVE || {}, spx = by.spx;
      if (spx && spx.price != null) {
        L.spx = spx.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + ((spx.pct || 0) >= 0 ? '▲' : '▼') + Math.abs(spx.pct || 0).toFixed(2) + '%';
        var cm = document.getElementById('cardMkt');
        if (cw) L.spx += ' (' + cw + ')';
        if (cm) cm.innerHTML = 'S&amp;P 500 <b>' + esc(L.spx.replace(/ \(.*\)$/, '')) + '</b> · ' + esc(sl || 'LIVE SESSION');
      }
      var NAMES = { spx: 'S&P 500', ixic: 'NASDAQ', dji: 'DOW', rut: 'RUSSELL', vix: 'VIX', tnx: 'US 10Y', dxy: 'DXY', wti: 'WTI', gold: 'GOLD', btc: 'BTC',
        ftse: 'FTSE', dax: 'DAX', sx5e: 'STOXX 50', n225: 'NIKKEI', hsi: 'HANG SENG', tsx: 'TSX', eurusd: 'EUR/USD', usdjpy: 'USD/JPY', gbpusd: 'GBP/USD' };
      var tk = document.getElementById('tickTrack');
      if (tk && d.tiles && d.tiles.length) {
        // US stock tiles first under the session label, then what trades around the clock under LATEST
        var tk2 = d.tiles.filter(function (t) { return t.price != null; });
        tk2 = sl ? tk2.filter(inSess).concat(tk2.filter(function (t) { return !inSess(t); })) : tk2;
        var firstOther = sl ? (tk2.filter(function (t) { return !inSess(t); })[0] || {}).id : null;
        // round-the-clock items whose last trade is more than 45 minutes old (an overseas close, a quiet FX hour) say when
        var tAt = function (t) {
          if (!t.time || inSess(t) || Date.now() - t.time * 1000 < 45 * 60000) return '';
          var d = new Date(t.time * 1000), today = d.toDateString() === new Date().toDateString();
          return ' <span>· ' + (today ? '' : d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase() + ' ') + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + '</span>';
        };
        var one = tk2.map(function (t) {
          var up = (t.pct || 0) >= 0, dp = t.price < 10 ? 4 : 2;
          return (t.id === firstOther ? '<span class="nk-tk"><b>LATEST ›</b></span>' : '') + '<a class="nk-tk' + (up ? '' : ' nk-dn') + '" href="/finance/overview/"><b>' + esc(NAMES[t.id] || t.name) + '</b> ' +
            (t.id === 'tnx' ? t.price.toFixed(2) + '%' : t.price.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })) +
            ' <span>' + chgTxt(t, up, false) + '</span>' + tAt(t) + '</a>';
        }).join('');
        // the second copy only exists to make the loop seamless: hide it from screen readers and the Tab key
        tk.innerHTML = '<div class="nk-tick-run">' + one + '</div><div class="nk-tick-run" aria-hidden="true">' + one.replace(/<a /g, '<a tabindex="-1" ') + '</div>';
        tk.closest('.nk-tick').classList.remove('nk-tick-wait');
        var tl = tk.closest('.nk-tick').querySelector('.nk-tick-l');
        if (tl) tl.textContent = 'MKTS · ' + (sl === 'TODAY' && d.asOf ? 'AS OF ' + hm(d.asOf * 1000).toUpperCase() : (sl || 'AS OF ' + hm((d.asOf || 0) * 1000).toUpperCase()));
      }
      if (L.onUpdate) L.onUpdate();
      var asof = document.getElementById('nowAsOf');
      if (asof && d.asOf) asof.textContent = (cw ? 'Stocks: ' + cw : (sl === 'TODAY' ? 'Stocks: today · as of ' + hm(d.asOf * 1000) : 'As of ' + stamp(d.asOf * 1000))) +
        (tOld ? ' · some numbers as of ' + stamp(tOld) : '');
      render();
    }
    // during the session the hourly file can be close to an hour old: swap in the shared live feed (the same one the
    // Markets dashboard reads, cached at the edge) right away and every 2 minutes while the tab is open
    function startLive(base) {
      if (sessLabel(base) !== 'TODAY') return;
      var pull = function () {
        if (document.hidden) return;
        j('/api/live?part=tiles').then(function (lv) {
          if (!lv || !lv.tiles || !lv.tiles.length) return;
          // the newer trade of each pair wins: the feed has rolled an index back a day after the close (same rule as F.newerTiles)
          var by = {}; lv.tiles.forEach(function (t) { by[t.id] = t; });
          var tiles = (base.tiles || []).map(function (s) { var l = by[s.id]; delete by[s.id]; return l && l.prev && (!s.time || l.time >= s.time) ? l : s; })
            .concat(lv.tiles.filter(function (t) { return by[t.id]; }));
          var d2 = Object.assign({}, base, { tiles: tiles, asOf: Math.max(lv.asOf || 0, base.asOf || 0), sectionAsOf: null });
          if (sessLabel(d2) !== 'TODAY') return;
          paint(d2);
        }, function () { /* keep the snapshot */ });
      };
      pull();
      setInterval(pull, 120000);
    }
    j('/data/finance/dashboard.json').then(function (d) { paint(d); startLive(d); }).catch(function () {
      // say so instead of leaving "Loading…" up (a snapshot the server already put in the card stays)
      mk = '<dt class="nk-now-h">MARKETS</dt><dd class="nk-now-note">Market data could not be loaded right now.</dd>';
      var cm = document.getElementById('cardMkt');
      if (cm && /^Loading/.test(cm.textContent)) cm.textContent = 'Market data unavailable right now';
      var tl = document.querySelector('.nk-tick-l');
      if (tl && document.querySelector('.nk-tick-wait')) tl.textContent = 'MKTS · DATA UNAVAILABLE';
      render();
    });
    // Ask for today's and tomorrow's games by date (New York game day). The undated scoreboard keeps showing
    // last night's finals until mid-morning, which made the panel say "no games" on days that have them.
    var ymd = function (ms) { return etDay(ms).replace(/-/g, ''); };
    var DAYS = [ymd(Date.now()), ymd(Date.now() + 86400000)];
    Promise.all([].concat.apply([], LGS.map(function (L) { return DAYS.map(function (dd) { return [L, dd]; }); })).map(function (LD) {
      var L = LD[0];
      return j('/api/espn/site/v2/sports/' + L[1] + '/scoreboard?dates=' + LD[1]).then(function (sb) {
        return (sb.events || []).map(function (e) {
          var c = (e.competitions || [])[0] || {}, st = ((c.status || {}).type || {});
          var cs = c.competitors || [];
          var home = cs.filter(function (x) { return x.homeAway === 'home'; })[0] || cs[1] || {}, away = cs.filter(function (x) { return x.homeAway === 'away'; })[0] || cs[0] || {};
          var ab = function (x) { return ((x.team || {}).abbreviation || (x.team || {}).shortDisplayName || '?'); };
          var sc = function (x) { return x.score && typeof x.score === 'object' ? x.score.displayValue : (x.score == null ? '' : x.score); };
          var mine = cs.some(function (x) { return followed(L[2], (x.team || {}).id); });
          return { L: L, id: e.id, at: Date.parse(e.date), state: st.state, done: !!st.completed, detail: st.shortDetail || '', away: ab(away), home: ab(home),
            as: sc(away), hs: sc(home), mine: mine };
        });
      }).catch(function () { return null; });
    })).then(function (lists) {
      var failed = lists.every(function (x) { return x === null; });
      var seen = {};
      var all = [].concat.apply([], lists.filter(Boolean)).filter(function (g) { var k = g.L[0] + g.id; if (seen[k]) return false; seen[k] = 1; return true; });
      var today = etDay(Date.now()), soon = Date.now() + 36 * 3600000;
      var live = all.filter(function (g) { return g.state === 'in'; });
      var next = all.filter(function (g) { return g.state === 'pre' && g.at < soon; }).sort(function (a, b) { return a.at - b.at; });
      var fin = all.filter(function (g) { return g.state === 'post' && etDay(g.at) === today; }).sort(function (a, b) { return b.at - a.at; });
      var pickMine = function (xs) { return xs.filter(function (g) { return g.mine; }).concat(xs.filter(function (g) { return !g.mine; })); };
      var rows = pickMine(live).concat(pickMine(next).slice(0, 4), fin).slice(0, 8);
      var L2 = window.NSKN_LIVE || {};
      L2.live = live.length;
      L2.next = next.length ? next[0].away + ' @ ' + next[0].home + ' ' + when(next[0].at) : '';
      var cs2 = document.getElementById('cardSprt');
      // a failed refresh keeps a snapshot the server already put in the card
      if (cs2 && failed && /^Loading/.test(cs2.textContent)) cs2.textContent = 'Scores unavailable right now';
      if (cs2 && !failed) cs2.innerHTML = live.length ? '<span class="nk-live-dot"></span><b>' + live.length + ' IN PROGRESS</b> · ' + esc(live[0].L[0] + ' ' + live[0].away + ' ' + live[0].as + '-' + live[0].hs + ' ' + live[0].home)
        : next.length ? 'NEXT · <b>' + esc(next[0].L[0] + ' ' + next[0].away + ' @ ' + next[0].home) + '</b> ' + esc(when(next[0].at)) : 'No games in the next day and a half';
      if (L2.onUpdate) L2.onUpdate();
      var head = '<dt class="nk-now-h">SPORTS · ' + (live.length ? live.length + ' IN PROGRESS' : 'NEXT 36 HRS') + '</dt>';
      games = head + (rows.length ? rows.map(function (g) {
        var left = '<b class="nk-lg">' + g.L[0] + '</b> ' + (g.state === 'pre' ? esc(g.away) + ' @ ' + esc(g.home) : esc(g.away) + ' ' + esc(g.as) + ' @ ' + esc(g.home) + ' ' + esc(g.hs));
        var right = g.state === 'in' ? '<span class="nk-live">' + esc(g.detail) + '</span>' : g.state === 'pre' ? esc(when(g.at)) : 'FINAL';
        return '<dd class="nk-ln"><a class="' + (g.mine ? 'nk-mine' : '') + '" href="/sports/game/?lg=' + g.L[2] + '&amp;id=' + encodeURIComponent(g.id) + '"><span>' + left + '</span><span>' + right + '</span></a></dd>';
      }).join('') : '<dd class="nk-now-note">' + (failed ? 'Scores are unavailable right now.' : 'No games in the next day and a half.') + '</dd>')
        + '<dd class="nk-ln"><a class="nk-now-more" href="/sports/scores/"><span>All scores &amp; schedules</span><span>›</span></a></dd>';
      render();
    });
  })();
})();

/* "Data last updated": the newest time a market or sports data job finished, read from the two status files the
   data bots write (a run that changes nothing is never published, so this is when the data last changed).
   Shows "—" until it loads; nothing is typed into the page. Date and time are in the visitor's own zone. */
(function () {
  var out = document.getElementById('lastUpd');
  if (!out || !window.fetch) return;
  var get = function (u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(function () { return null; }); };
  Promise.all([get('/data/finance/status.json'), get('/data/sports/status.json')]).then(function (rs) {
    var t = rs.map(function (s) { return s && Date.parse(s.updated); }).filter(function (x) { return x > 0; });
    if (!t.length) { out.textContent = 'UNAVAILABLE'; return; }
    var d = new Date(Math.max.apply(null, t));
    // same zone label as the title-bar clock (CT, ET...), never a CST/CT mix
    var z = '';
    try { z = (new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).filter(function (p) { return p.type === 'timeZoneName'; })[0] || {}).value || ''; } catch (e) {}
    z = z.replace(/^([ECMP])[SD]T$/, '$1T');
    var hm = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toUpperCase() + (z ? ' ' + z : '');
    out.textContent = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase() + ', ' + hm;
    out.title = d.toString();
    var top = document.getElementById('dataAt');
    if (top) { top.textContent = hm; top.title = d.toString(); }
  });
})();

(function () {
  var n = document.getElementById('navAbout'), t = document.getElementById('stripAbout');
  if (!n) return;
  var seen = false;
  try { seen = localStorage.getItem('nskn-about-seen') === '1'; } catch (e) {}
  if (!seen) n.classList.add('is-new');
  function mark() { try { localStorage.setItem('nskn-about-seen', '1'); } catch (e) {} }
  n.addEventListener('click', mark);
  if (t) t.addEventListener('click', mark);
})();

/* The Digest is sent at a fixed Central time; show it in the visitor's own zone like every other time on the page
   (audit S-M6). The HTML keeps "5:15 AM CT" for visitors without JavaScript. */
(function () {
  var els = document.querySelectorAll('[data-ct-time]');
  if (!els.length || !window.Intl) return;
  var chi = function (d) {   // hour and minute on the clock in Chicago for this instant
    var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p;
  };
  Array.prototype.forEach.call(els, function (el) {
    var hm = el.getAttribute('data-ct-time').split(':'), now = new Date(), c = chi(now);
    // that clock time today in Chicago: start from the UTC guess (CST is UTC-6) and correct by what Chicago reads
    var t = Date.UTC(+c.year, +c.month - 1, +c.day, +hm[0] + 6, +hm[1]);
    var got = chi(new Date(t)), off = (+got.hour * 60 + +got.minute) - (+hm[0] * 60 + +hm[1]);
    if (off > 720) off -= 1440; if (off < -720) off += 1440;
    var d = new Date(t - off * 60000), z = '';
    try { z = (new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).filter(function (p) { return p.type === 'timeZoneName'; })[0] || {}).value || ''; } catch (e) {}
    z = z.replace(/^([ECMP])[SD]T$/, '$1T');
    var txt = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + (z ? ' ' + z : '');
    el.textContent = el.getAttribute('data-upper') ? txt.toUpperCase() : txt;
  });
})();
