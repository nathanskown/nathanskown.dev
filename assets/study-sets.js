/* Item sets, mock exams and the mistake log (/study/sets/, /study/mocks/, /study/mistakes/). Questions come from /study/data/.
   Attempts stay in this browser under their own key; the backup on /study/ includes them, and so does private sync
   (study-sync.js). A set or mock under way can be picked up on another device. */
(() => {
  const S = window.StudySync, KEY = S.SETS, PER_SET = 12 * 60;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k != null)); return n; };
  const btn = (text, fn, main) => { const b = el('button', 'st-btn' + (main ? ' main' : ''), text); b.type = 'button'; b.onclick = fn; return b; };
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const day = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const clock = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  const REASONS = ["Didn't know it", 'Mixed up two ideas', 'Math slip', 'Misread the question', 'Guessed or ran out of time'];

  /* ---------- progress ---------- */
  let state = S.blankSets(), broken = false;
  const valid = S.validSets;
  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (valid(s)) state = s; else broken = true;
    } catch { broken = true; }
  }
  function save() {
    let ok = !broken;
    if (ok) try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { ok = false; }
    $('problem').hidden = ok;
    if (ok) S.changed();
    if (navigator.storage && navigator.storage.persist && state.tries.length === 1) navigator.storage.persist().catch(() => {});
  }

  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* the next answer reports it */ } }; // the clock alone isn't worth a sync
  // A run is stamped when something is answered or moved, not by the clock, so a tab left open never beats real answers.
  const touch = run => { run.t = Date.now(); if (here.run === run) here.t = run.t; save(); };
  const endRun = k => { const r = state.runs[k]; if (r) { (state.ended = state.ended || {})[r.at] = Date.now(); delete state.runs[k]; } };

  /* ---------- questions ---------- */
  let plan, sets = [];
  const byId = new Map(), names = {};
  const get = async f => { const r = await fetch('/study/data/' + f); if (!r.ok) throw new Error(f); return r.json(); };
  const add = list => list.forEach(s => { if (!byId.has(s.id)) { sets.push(s); byId.set(s.id, s); } });
  const right = (set, picks) => set.questions.filter((q, i) => picks[i] === q.answer).length;
  // The latest attempt at each set decides which of its questions still count as missed.
  function latest() {
    const m = new Map();
    for (const t of state.tries) if (byId.has(t.set) && (!m.has(t.set) || t.at >= m.get(t.set).at)) m.set(t.set, t);
    return m;
  }
  const missedIn = (set, t) => set.questions.map((q, i) => i).filter(i => t.picks[i] !== set.questions[i].answer);

  // *word* in a question is the exam's own emphasis: *closest*, *most likely*.
  const rich = text => text.split('*').map((t, i) => i % 2 ? el('em', '', t) : t);
  function exhibit(t, n) {
    const head = el('tr', ''), body = el('tbody', ''), title = 'Exhibit ' + n + ': ' + t.title;
    // figures line up on the right and stay on one line; longer wording wraps on the left
    const kind = t.head.map((h, i) => i && t.rows.every(r => r[i].length < 25) ? 'num' : 'words');
    t.head.forEach((h, i) => { const c = el('th', kind[i], h); c.scope = 'col'; head.append(c); });
    t.rows.forEach(r => { const tr = el('tr', ''); r.forEach((v, i) => { const c = el(i ? 'td' : 'th', kind[i], v); if (!i) c.scope = 'row'; tr.append(c); }); body.append(tr); });
    const scroll = el('div', 'scroll', el('table', '', el('caption', '', title), el('thead', '', head), body));
    scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', title);
    return scroll;
  }
  // A line of the story is a paragraph, "## a heading", "- a bullet" or "[1]", the place of exhibit 1.
  function story(set) {
    const box = el('div', 'story', el('h2', '', set.title)), tables = set.tables || [], put = new Set();
    let list = null;
    for (const p of set.text) {
      const n = /^\[(\d)\]$/.exec(p);
      if (p.startsWith('- ')) { if (!list) box.append(list = el('ul', '')); list.append(el('li', '', p.slice(2))); continue; }
      list = null;
      if (n) { put.add(+n[1]); box.append(exhibit(tables[n[1] - 1], n[1])); }
      else box.append(p.startsWith('## ') ? el('h3', '', p.slice(3)) : el('p', '', p));
    }
    tables.forEach((t, i) => { if (!put.has(i + 1)) box.append(exhibit(t, i + 1)); });
    return box;
  }
  function choices(set, qi, picks, change) {
    const q = set.questions[qi], f = el('fieldset', 'ask', el('legend', '', el('span', 'qn', 'Question ' + (qi + 1)), ...rich(q.q)));
    q.choices.forEach((c, i) => {
      const r = el('input', '');
      r.type = 'radio'; r.name = set.id + '-' + qi; r.checked = picks[qi] === i;
      r.onchange = () => change(qi, i);
      f.append(el('label', 'pick', r, el('b', '', 'ABC'[i]), el('span', '', c)));
    });
    return f;
  }
  function answers(set, t, qi) {
    const q = set.questions[qi], pick = t.picks[qi], ok = pick === q.answer;
    const box = el('div', 'ask done', el('h3', '', el('span', 'qn ' + (ok ? 'good' : 'bad'), 'Question ' + (qi + 1) + ': ' + (ok ? 'right' : pick == null ? 'not answered' : 'wrong')), ...rich(q.q)));
    q.choices.forEach((c, i) => {
      const tag = i === q.answer ? 'Right answer' : i === pick ? 'Your answer' : '';
      box.append(el('div', 'pick' + (i === q.answer ? ' yes' : i === pick ? ' no' : ''), el('b', '', 'ABC'[i]),
        el('span', '', el('span', 'c', c), tag ? el('span', 'tag', tag) : null, el('span', 'why', q.why[i]))));
    });
    box.append(S.noteLink(q.note));
    if (!ok) {
      const s = el('select', '');
      s.append(new Option('Choose a reason', ''));
      REASONS.forEach((r, i) => s.append(new Option(r, i)));
      s.value = t.why && t.why[qi] != null ? t.why[qi] : '';
      s.onchange = () => { t.why = t.why || {}; if (s.value === '') delete t.why[qi]; else t.why[qi] = +s.value; t.edited = Date.now(); save(); };
      box.append(el('label', 'reason', 'Why did you miss it?', s));
    }
    return box;
  }
  // Story beside the questions; on a phone, two tabs that each remember how far you had read.
  function split(left, rightSide, start) {
    const box = el('div', 'split', left, rightSide), tabs = el('div', 'tabs'), seen = [0, 0];
    left.tabIndex = 0; left.setAttribute('role', 'region'); left.setAttribute('aria-label', 'Story');
    const show = n => { box.dataset.show = n; [...tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', i === n)); };
    ['Story', 'Questions'].forEach((t, i) => tabs.append(btn(t, () => {
      const now = +box.dataset.show;
      if (now === i) { scrollTo({ top: 0 }); return; }
      seen[now] = scrollY; show(i); scrollTo({ top: seen[i], behavior: 'instant' });
    })));
    const onward = btn('Go to questions', () => tabs.lastChild.click(), true);
    onward.classList.add('onward');
    left.append(onward);
    show(start || 0);
    return [tabs, box];
  }
  const tally = (tabs, picks) => { tabs.lastChild.textContent = 'Questions (' + (picks || []).filter(x => x != null).length + ' of 4)'; };

  /* ---------- taking sets ---------- */
  const app = $('app');
  const focus = on => document.querySelector('main').classList.toggle('taking', on); // a set gets the whole page
  let tick = null, ends = null;
  function stop() { clearInterval(tick); tick = null; }
  function timer(run, out, done) {
    stop();
    let last = Date.now(), n = 0;
    const paint = () => { out.textContent = run.left == null ? '' : clock(run.left); out.classList.toggle('low', run.left != null && run.left < 120); };
    paint();
    tick = setInterval(() => {
      const now = Date.now(), gone = (now - last) / 1000;
      last = now;
      if (run.paused || gone > 90) return; // a sleeping computer doesn't use up the clock
      const id = run.ids[run.i];
      run.spent[id] = (run.spent[id] || 0) + gone;
      if (run.left != null) run.left -= gone;
      if (++n % 5 === 0) keep();
      paint();
      if (run.left != null && run.left <= 0) { stop(); expire(run, done); }
    }, 1000);
  }
  addEventListener('pagehide', () => { if (tick) keep(); });
  function record(run, id, mode) {
    const t = { set: id, at: Date.now(), run: run.at, mode, picks: [0, 1, 2, 3].map(i => (run.picks[id] || [])[i] ?? null), secs: Math.round(run.spent[id] || 0), why: {} };
    state.tries.push(t);
    return t;
  }
  /* ---------- progress arriving from another device ---------- */
  let here = {};
  const at = (key, run, draw) => { here = { key, run, draw, t: run && run.t }; used = false; };
  function arrived() {
    if (!drawn) return;
    const { key, run, draw, t } = here;
    if (run && state.runs[key] !== run) { // finished, discarded or replaced on the other device
      stop();
      ({ sets: setsHome, mocks: mocksHome })[document.querySelector('main').dataset.page]();
      app.prepend(el('p', 'dim', 'This was finished or changed on another device, so it was closed here.'));
    } else if (run && run.t !== t) { stop(); draw(); } // same run, answered further elsewhere
    else if (!run && draw && !used) { const y = scrollY; draw(); scrollTo({ top: y }); } // a list nobody has touched yet
  }
  let drawn = false, used = false;
  for (const e of ['pointerdown', 'keydown']) app.addEventListener(e, () => { used = true; });
  // Time ran out. If this is an old tab and the run went on elsewhere, take that copy instead of ending it.
  async function expire(run, done) {
    if (S.link()) { await S.ready(); if (here.run !== run || tick) return; }
    done();
  }
  const count = (run, ids) => ids.reduce((n, id) => n + 4 - (run.picks[id] || []).filter(x => x != null).length, 0);
  const top = (kids, tabs) => el('div', 'top', ...kids, tabs);
  const laid = ([tabs, box], kids) => [top(kids, tabs), box];

  function practice(run) {
    focus(true);
    at('practice', run, () => practice(run));
    const id = run.ids[run.i], set = byId.get(id), out = el('span', 'clock');
    out.setAttribute('role', 'timer');
    const note = el('p', 'dim', ''), qs = el('div', 'qs');
    note.setAttribute('role', 'status');
    let warned = false;
    const finish = () => {
      stop();
      const t = record(run, id, 'practice');
      run.i++; run.left = run.timed ? PER_SET : null;
      run.t = Date.now();
      if (run.i >= run.ids.length) endRun('practice');
      save();
      review(set, t, run);
    };
    set.questions.forEach((q, i) => qs.append(choices(set, i, run.picks[id] || [], (qi, c) => { (run.picks[id] = run.picks[id] || [])[qi] = c; warned = false; note.textContent = ''; tally(tabs, run.picks[id]); touch(run); })));
    qs.append(btn('Check answers', () => {
      const n = count(run, [id]);
      if (n && !warned) { warned = true; note.textContent = plural(n, 'question') + " not answered. Choose Check answers again if you're done."; return; }
      finish();
    }, true), note);
    const pause = btn('Pause', () => {
      run.paused = !run.paused;
      pause.textContent = run.paused ? 'Resume' : 'Pause';
      box.hidden = tabs.hidden = run.paused;
      touch(run);
    });
    const [tabs, box] = split(story(set), qs);
    tally(tabs, run.picks[id]);
    app.replaceChildren(top([el('span', '', (names[set.topic]) + ' · set ' + (run.i + 1) + ' of ' + run.ids.length), out, pause], tabs), box);
    if (run.paused) { pause.textContent = 'Resume'; box.hidden = tabs.hidden = true; }
    timer(run, out, finish);
    scrollTo({ top: 0 });
  }
  function review(set, t, run) {
    focus(true);
    at();
    const qs = el('div', 'qs', el('p', 'score', right(set, t.picks) + ' of 4 right in ' + clock(t.secs)));
    set.questions.forEach((q, i) => qs.append(answers(set, t, i)));
    qs.append(run && run.i < run.ids.length ? btn('Next set', () => practice(run), true) : btn('Done', run ? setsHome : ends, true));
    app.replaceChildren(...laid(split(story(set), qs, 1), [el('span', '', names[set.topic]), run ? null : btn('Back', ends)].filter(Boolean)));
    scrollTo({ top: 0 });
  }

  /* ---------- practice page ---------- */
  function setsHome() {
    focus(false);
    at(null, null, setsHome);
    stop();
    const box = [], done = latest(), run = state.runs.practice;
    if (run && run.ids.every(id => byId.has(id))) {
      box.push(el('section', 'going', el('h2', '', 'Practice in progress'), el('p', '', 'Set ' + (run.i + 1) + ' of ' + run.ids.length + '.'),
        el('div', 'backup', btn('Continue', () => practice(run), true), btn('Discard', () => { endRun('practice'); save(); setsHome(); }))));
    }
    const mod = module && el('p', 'one', el('b', '', 'Only ' + module.name + '. '), 'Sets with questions from this module. ', Object.assign(el('a', '', 'Show all sets'), { href: '/study/sets/' }));
    const form = el('form', 'build'), only = new URLSearchParams(location.search).get('topic'); // a notes page links here for its own topic
    const on = new Set(plan.topics.map(t => t.id).filter((id, i, all) => module ? id === module.topic : !all.includes(only) || id === only)), topics = el('fieldset', 'checks', el('legend', '', 'Topics'));
    for (const t of plan.topics) {
      const c = el('input', '');
      c.type = 'checkbox'; c.checked = on.has(t.id); c.value = t.id;
      c.onchange = () => { c.checked ? on.add(t.id) : on.delete(t.id); size(); };
      topics.append(el('label', '', c, t.name));
    }
    const all = btn('Clear all', () => { const v = on.size === 0; topics.querySelectorAll('input').forEach(c => { c.checked = v; v ? on.add(c.value) : on.delete(c.value); }); size(); });
    const pick = (label, opts) => { const s = el('select', ''); opts.forEach(([v, t]) => s.append(new Option(t, v))); s.onchange = size; form.append(el('label', 'field', label, s)); return s; };
    if (mod) form.append(mod); else form.append(topics, all);
    const which = pick('Which sets', [['new', "Sets I haven't done"], ['missed', 'Sets with questions I missed'], ['all', 'All sets']]);
    const many = pick('How many', [['1', '1 set'], ['2', '2 sets'], ['3', '3 sets'], ['5', '5 sets'], ['11', '11 sets, like half an exam']]);
    const time = pick('Timer', [['on', '12 minutes a set'], ['off', 'No timer']]);
    if (new URLSearchParams(location.search).has('missed')) which.value = 'missed';
    const go = el('button', 'st-btn main', 'Start practice'), found = el('p', 'dim', '');
    go.type = 'submit'; found.setAttribute('role', 'status');
    const pool = () => sets.filter(s => on.has(s.topic) && (!module || s.questions.some(q => module.notes.has(q.note))) && (which.value === 'all' ? !s.mock || done.has(s.id) : which.value === 'new' ? !s.mock && !done.has(s.id) : done.has(s.id) && missedIn(s, done.get(s.id)).length));
    function size() { const n = pool().length; all.textContent = on.size ? 'Clear all' : 'Choose all'; found.textContent = n ? plural(n, 'set') + ' to choose from.' : 'No sets match. Try other topics or another choice under Which sets.'; go.disabled = !n; }
    form.onsubmit = e => {
      e.preventDefault();
      const ids = pool().map(s => s.id);
      for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      state.runs.practice = { at: Date.now(), ids: ids.slice(0, +many.value), i: 0, picks: {}, spent: {}, timed: time.value === 'on', left: time.value === 'on' ? PER_SET : null, paused: false };
      save(); practice(state.runs.practice);
    };
    form.append(found, go); size();
    box.push(el('section', '', el('h2', '', 'Build a practice'), form));
    ends = setsHome;
    const rows = el('tbody', '');
    for (const t of plan.topics) {
      const list = sets.filter(s => s.topic === t.id && !s.mock), tried = list.filter(s => done.has(s.id)), ok = tried.reduce((n, s) => n + right(s, done.get(s.id).picks), 0), th = el('th', '', t.name);
      th.scope = 'row';
      rows.append(el('tr', '', th, el('td', 'num', tried.length + ' of ' + list.length), el('td', 'num', pct(ok, tried.length * 4))));
    }
    const head = el('tr', '', el('th', '', 'Topic'), el('th', 'num', 'Sets done'), el('th', 'num', 'Right'));
    [...head.children].forEach(h => { h.scope = 'col'; });
    box.push(el('section', '', el('h2', '', 'By topic'), el('table', '', el('thead', '', head), rows)));
    app.replaceChildren(...box);
    scrollTo({ top: 0 });
  }

  /* ---------- mock exams ---------- */
  const half = run => { const n = Math.ceil(run.ids.length / 2); return run.part ? [n, run.ids.length] : [0, n]; };
  function mock(m, run) {
    focus(true);
    at(m.id, run, () => mock(m, run));
    if (run.waiting) return between(m, run);
    const [from, to] = half(run), id = run.ids[run.i], set = byId.get(id), out = el('span', 'clock'), qs = el('div', 'qs'), note = el('p', 'dim', '');
    out.setAttribute('role', 'timer'); note.setAttribute('role', 'status');
    let warned = false;
    const jump = el('select', '');
    const label = i => 'Set ' + (i - from + 1) + (count(run, [run.ids[i]]) ? '' : ' (answered)') + (run.flags[run.ids[i]] ? ' (flagged)' : '');
    for (let i = from; i < to; i++) jump.append(new Option(label(i), i));
    jump.value = run.i; jump.setAttribute('aria-label', 'Go to set');
    const go = i => { run.i = i; touch(run); mock(m, run); };
    jump.onchange = () => go(+jump.value);
    const finish = () => {
      stop();
      if (!run.part) { run.part = 1; run.i = to; run.left = (run.ids.length - to) * PER_SET; run.waiting = true; touch(run); between(m, run); return; }
      for (const x of run.ids) record(run, x, m.id);
      endRun(m.id);
      save(); result(m, run.at);
    };
    set.questions.forEach((q, i) => qs.append(choices(set, i, run.picks[id] || [], (qi, c) => { (run.picks[id] = run.picks[id] || [])[qi] = c; jump.options[run.i - from].text = label(run.i); tally(tabs, run.picks[id]); touch(run); })));
    const flag = btn(run.flags[id] ? 'Remove flag' : 'Flag this set', () => { run.flags[id] = !run.flags[id]; flag.textContent = run.flags[id] ? 'Remove flag' : 'Flag this set'; jump.options[run.i - from].text = label(run.i); touch(run); });
    qs.append(el('div', 'backup', run.i > from ? btn('Previous set', () => go(run.i - 1)) : null, flag, run.i < to - 1 ? btn('Next set', () => go(run.i + 1), true) : null));
    const end = btn('End session ' + (run.part + 1), () => {
      const n = count(run, run.ids.slice(from, to));
      if (!warned) { warned = true; note.textContent = (n ? plural(n, 'question') + ' not answered. ' : '') + "You can't come back to this session. Choose End session again to finish it."; return; }
      finish();
    });
    qs.append(end, note);
    const [tabs, box] = split(story(set), qs);
    tally(tabs, run.picks[id]);
    app.replaceChildren(top([el('span', '', m.name + ' · session ' + (run.part + 1) + ' of 2'), out, jump], tabs), box);
    timer(run, out, finish);
    scrollTo({ top: 0 });
  }
  function between(m, run) {
    focus(false);
    app.replaceChildren(el('section', '', el('h2', '', 'Session 1 is finished'), el('p', '', 'Take a break. The clock for session 2 starts when you do.'), btn('Start session 2', () => { run.waiting = false; touch(run); mock(m, run); }, true)));
    scrollTo({ top: 0 });
  }
  function result(m, when) {
    focus(false);
    at();
    ends = () => result(m, when);
    const mine = state.tries.filter(t => t.mode === m.id && t.run === when && byId.has(t.set)), ok = mine.reduce((n, t) => n + right(byId.get(t.set), t.picks), 0);
    const by = {};
    for (const t of mine) { const s = byId.get(t.set), b = by[s.topic] = by[s.topic] || [0, 0]; b[0] += right(s, t.picks); b[1] += 4; }
    const rows = el('tbody', '');
    for (const t of plan.topics) if (by[t.id]) { const th = el('th', '', t.name); th.scope = 'row'; rows.append(el('tr', '', th, el('td', 'num', by[t.id][0] + ' of ' + by[t.id][1]), el('td', 'num', pct(...by[t.id])))); }
    const head = el('tr', '', el('th', '', 'Topic'), el('th', 'num', 'Right'), el('th', 'num', 'Share'));
    [...head.children].forEach(h => { h.scope = 'col'; });
    const list = el('div', 'list');
    mine.forEach((t, i) => { const s = byId.get(t.set); list.append(btn('Set ' + (i + 1) + ': ' + names[s.topic] + ', ' + right(s, t.picks) + ' of 4', () => review(s, t))); });
    app.replaceChildren(top([el('span', '', m.name + ' · ' + day(when)), btn('All mocks', mocksHome)]),
      el('section', '', el('p', 'big', pct(ok, mine.length * 4)), el('p', '', ok + ' of ' + mine.length * 4 + ' right.'), el('p', 'dim', "This isn't a predicted exam score. Nobody has tested how hard these questions are.")),
      el('section', '', el('h2', '', 'By topic'), el('table', '', el('thead', '', head), rows)),
      el('section', '', el('h2', '', 'Review each set'), list));
    scrollTo({ top: 0 });
  }
  function mocksHome() {
    focus(false);
    at(null, null, mocksHome);
    stop();
    app.replaceChildren(...mocks.map(m => {
      const run = state.runs[m.id], past = [...new Set(state.tries.filter(t => t.mode === m.id).map(t => t.run))].sort((a, b) => b - a);
      const n = m.sets.length, act = el('div', 'backup');
      if (run) act.append(btn('Continue', () => mock(m, run), true), btn('Discard', e => { if (e.target.dataset.sure) { endRun(m.id); save(); mocksHome(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Discard all answers?'; } }));
      else act.append(btn(past.length ? 'Take it again' : 'Start ' + m.name.toLowerCase(), () => {
        state.runs[m.id] = { at: Date.now(), ids: m.sets.map(s => s.id), part: 0, i: 0, picks: {}, spent: {}, flags: {}, left: Math.ceil(n / 2) * PER_SET };
        save(); mock(m, state.runs[m.id]);
      }, true));
      const list = el('div', 'list', ...past.map(at => {
        const mine = state.tries.filter(t => t.mode === m.id && t.run === at && byId.has(t.set));
        return btn(day(at) + ': ' + pct(mine.reduce((x, t) => x + right(byId.get(t.set), t.picks), 0), mine.length * 4) + ' right', () => result(m, at));
      }));
      return el('section', '', el('h2', '', m.name), el('p', '', n * 4 + ' questions in ' + n + ' sets. Two sessions of ' + Math.floor(n / 2 * 12 / 60) + ' hours ' + (n / 2 * 12) % 60 + ' minutes, like the exam.'), act, past.length ? el('p', 'dim', 'Past results') : null, list);
    }));
    scrollTo({ top: 0 });
  }

  /* ---------- mistake log ---------- */
  function mistakes() {
    focus(false);
    at(null, null, mistakes);
    ends = mistakes;
    const done = latest(), open = [], stat = {};
    for (const t of state.tries) if (byId.has(t.set)) { const s = byId.get(t.set), b = stat[s.topic] = stat[s.topic] || { ok: 0, all: 0, open: 0 }; b.ok += right(s, t.picks); b.all += 4; }
    for (const [id, t] of done) { const s = byId.get(id); for (const qi of missedIn(s, t)) { open.push({ s, t, qi }); stat[s.topic].open++; } }
    if (!state.tries.length) { app.replaceChildren(el('section', '', el('p', '', 'Nothing here yet. Questions you miss in practice or a mock exam show up here.'), link('/study/sets/', 'Go to practice'))); return; }
    open.sort((a, b) => b.t.at - a.t.at);
    const rows = el('tbody', ''), order = plan.topics.filter(t => stat[t.id]).sort((a, b) => stat[b.id].open - stat[a.id].open);
    for (const t of order) { const b = stat[t.id], th = el('th', '', t.name); th.scope = 'row'; rows.append(el('tr', '', th, el('td', 'num', String(b.open)), el('td', 'num', pct(b.ok, b.all)))); }
    const head = el('tr', '', el('th', '', 'Topic'), el('th', 'num', 'To fix'), el('th', 'num', 'Right overall'));
    [...head.children].forEach(h => { h.scope = 'col'; });
    const list = el('div', 'misses'), topic = el('select', ''), reason = el('select', ''), n = el('p', 'dim', '');
    n.setAttribute('role', 'status');
    topic.append(new Option('All topics', '')); order.forEach(t => topic.append(new Option(t.name, t.id)));
    reason.append(new Option('All reasons', '')); REASONS.forEach((r, i) => reason.append(new Option(r, i))); reason.append(new Option('No reason chosen', 'none'));
    const draw = () => {
      const some = open.filter(m => (!topic.value || m.s.topic === topic.value) && (reason.value === '' || (reason.value === 'none' ? !(m.t.why && m.t.why[m.qi] != null) : m.t.why && m.t.why[m.qi] === +reason.value)));
      n.textContent = plural(some.length, 'question') + ' to fix.';
      list.replaceChildren(...some.map(m => {
        const q = m.s.questions[m.qi], why = m.t.why && m.t.why[m.qi] != null ? REASONS[m.t.why[m.qi]] : null, d = el('details', '', el('summary', '', el('b', '', q.c), el('span', 'dim', names[m.s.topic] + ' · ' + day(m.t.at) + (why ? ' · ' + why : ''))));
        d.ontoggle = () => { if (d.open && d.children.length < 2) d.append(answers(m.s, m.t, m.qi), btn('See the whole set', () => review(m.s, m.t))); };
        return d;
      }));
    };
    topic.onchange = reason.onchange = draw; draw();
    app.replaceChildren(el('section', '', el('h2', '', 'By topic'), el('table', '', el('thead', '', head), rows)),
      el('section', '', el('h2', '', 'Questions to fix'), el('p', 'dim', 'A question leaves this list when you get it right on a later try.'), open.length ? link('/study/sets/?missed', 'Practice these') : null,
        el('div', 'filters', el('label', 'field', 'Topic', topic), el('label', 'field', 'Reason', reason)), n, list));
    scrollTo({ top: 0 });
  }
  const link = (href, text) => { const a = el('a', 'st-btn main', text); a.href = href; return a; };

  /* ---------- start ---------- */
  let mocks = [], module = null; // module: from the checklist's "Practice this module"
  async function start() {
    const page = document.querySelector('main').dataset.page;
    read();
    if (broken) { $('problem').textContent = "Saved practice in this browser couldn't be read. It hasn't been changed."; $('problem').hidden = false; app.replaceChildren(); return; }
    S.register('sets', { state: () => { if (broken) throw new Error('local'); return state; }, changed: arrived });
    const synced = S.link() ? S.ready() : null;
    plan = await get('plan.json');
    plan.topics.forEach(t => { names[t.id] = t.name; });
    const only = page === 'sets' && new URLSearchParams(location.search).get('module');
    if (only) for (const t of (await get('modules.json')).topics) for (const m of t.modules) if (m.id === only) module = { topic: t.id, name: m.name, notes: new Set(m.notes.map(n => n[0])) };
    if (page !== 'mocks') (await Promise.all(plan.topics.filter(t => t.sets).map(t => get(t.sets)))).forEach(d => add(d.sets));
    await synced;
    // mock questions stay unloaded on the other pages until that mock has been taken
    const want = plan.mocks.filter(m => page === 'mocks' || state.tries.some(t => t.mode === m.id));
    mocks = await Promise.all(want.map(m => get(m.file)));
    mocks.forEach(m => add(m.sets.map(s => { s.mock = m.id; return s; })));
    drawn = true;
    ({ sets: setsHome, mocks: mocksHome, mistakes })[page]();
    // another tab saved: combine, so neither tab's answers are lost
    addEventListener('storage', e => {
      if (e.key !== KEY || !e.newValue) return;
      try { const s = JSON.parse(e.newValue); if (valid(s)) { S.mergeSets(state, s); arrived(); } } catch { /* leave this tab as it is */ }
    });
  }
  document.addEventListener('DOMContentLoaded', () => start().catch(() => {
    app.replaceChildren(el('p', '', "The questions didn't load. Reload the page to try again."));
  }));
})();
