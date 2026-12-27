/* The module checklist (/study/checklist/) and results (/study/results/). Modules and their key points come from
   /study/data/modules.json, made from the notes. Checkmarks are saved with the flashcards (state.marks, study-sync.js);
   results are worked out from the saved card reviews and practice answers, and nothing extra is stored. */
(() => {
  const S = window.StudySync, DAY = 864e5, app = document.getElementById('app'), problem = document.getElementById('problem');
  const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids.filter(k => k != null)); return n; };
  const link = (href, text, cls) => { const a = el('a', cls || '', text); a.href = href; return a; };
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  // The site owner's rule of thumb for when to check a module off. Not a predicted exam score.
  const READY = [null, { n: 12, share: .7 }, { n: 20, share: .85 }], WORDS = ['', 'proficient', 'mastered'];
  const page = document.querySelector('main').dataset.page;

  let state = { cards: S.blankCards(), sets: S.blankSets() }, topics = [], tally = null, cards = [], drawn = false;
  const byNote = new Map(), byCard = new Map(), bySet = new Map();
  const load = (k, valid, blank) => { const raw = localStorage.getItem(k); if (!raw) return blank(); const s = JSON.parse(raw); if (!valid(s)) throw new Error('local'); return s; };
  function read() { state = { cards: load(S.CARDS, S.validCards, S.blankCards), sets: load(S.SETS, S.validSets, S.blankSets) }; }
  const mark = k => { const m = state.cards.marks && state.cards.marks[k]; return m ? m[0] : 0; };
  function setMark(k, v) {
    let ok = true;
    // another tab may have saved a review since this page read the progress, so read it again first
    try { state.cards = load(S.CARDS, S.validCards, S.blankCards); (state.cards.marks = state.cards.marks || {})[k] = [v, Date.now()]; localStorage.setItem(S.CARDS, JSON.stringify(state.cards)); } catch { ok = false; }
    problem.textContent = "This browser wouldn't save that. Check that storage isn't full or blocked.";
    problem.hidden = ok;
    if (ok) S.changed();
  }

  /* ---------- counting ---------- */
  // right/asked: every answer ever given. now/tried: the latest try at each question. bank: questions on offer.
  const blank = () => ({ right: 0, asked: 0, now: 0, tried: 0, bank: 0, deck: 0, started: 0, kept: 0, reviews: 0 });
  function count() {
    const notes = new Map(), days = [], at = n => { if (!notes.has(n)) notes.set(n, blank()); return notes.get(n); }, latest = new Map();
    for (const s of bySet.values()) if (!s.mock || state.sets.tries.some(t => t.set === s.id)) s.questions.forEach(q => at(q.note).bank++);
    for (const t of state.sets.tries) {
      const s = bySet.get(t.set);
      if (!s) continue;
      s.questions.forEach((q, i) => { const c = at(q.note), ok = t.picks[i] === q.answer; c.asked++; if (ok) c.right++; days.push([t.at, ok]); });
      if (!latest.has(t.set) || t.at >= latest.get(t.set).at) latest.set(t.set, t);
    }
    for (const [id, t] of latest) bySet.get(id).questions.forEach((q, i) => { const c = at(q.note); c.tried++; if (t.picks[i] === q.answer) c.now++; });
    for (const c of cards) { const n = at(c.note); n.deck++; if (state.cards.cards[c.id]) n.started++; }
    const seen = new Set();
    for (const [id, , g] of state.cards.log) { // the first look at a card is learning, not remembering
      const c = byCard.get(id);
      if (!c) continue;
      if (seen.has(id)) { const n = at(c.note); n.reviews++; if (g > 1) n.kept++; }
      seen.add(id);
    }
    const sum = list => list.reduce((a, b) => { for (const k in a) a[k] += b[k]; return a; }, blank());
    const mods = new Map(), tops = new Map();
    for (const t of topics) { for (const m of t.modules) mods.set(m.id, sum(m.notes.map(n => at(n[0])))); tops.set(t.id, sum(t.modules.map(m => mods.get(m.id)))); }
    return { notes: at, mods, tops, all: sum([...tops.values()]), days };
  }
  const ready = c => [2, 1].find(n => c.tried >= READY[n].n && c.now / c.tried >= READY[n].share) || 0;
  const results = c => c.tried ? c.now + ' of ' + c.tried + ' practice questions right' : 'No practice yet';

  /* ---------- checklist ---------- */
  function bar(done, all, text) {
    const p = el('progress', '');
    p.max = all; p.value = done; p.setAttribute('aria-label', text);
    return p;
  }
  function checklist() {
    const open = new Set([...app.querySelectorAll('details[open]')].map(d => d.dataset.id));
    const every = topics.flatMap(t => t.modules), points = every.flatMap(m => m.notes);
    const total = el('section', '', el('h2', '', 'Overall')), sums = el('div', '');
    total.append(sums);
    const drawTotal = () => {
      const ok = every.filter(m => mark(m.id)).length, top = every.filter(m => mark(m.id) === 2).length, pts = points.filter(n => mark(n[0])).length;
      sums.replaceChildren(el('p', '', ok + ' of ' + every.length + ' modules proficient or better, ' + top + ' mastered.'), bar(ok, every.length, 'Modules proficient or better'),
        el('p', '', pts + ' of ' + points.length + ' key points checked.'), bar(pts, points.length, 'Key points checked'));
    };
    drawTotal();
    const box = topics.map(t => {
      const head = el('span', 'dim', ''), drawHead = () => { head.textContent = t.modules.filter(m => mark(m.id)).length + ' of ' + t.modules.length + ' modules'; };
      drawHead();
      const d = el('details', 'book', el('summary', '', el('h2', '', t.name), head));
      d.dataset.id = t.id; d.open = open.size ? open.has(t.id) : t === topics[0];
      for (const m of t.modules) {
        const c = tally.mods.get(m.id), hint = el('p', 'dim', ''), marks = el('div', 'marks'), heard = el('span', '', '');
        const drawHint = () => { const r = ready(c), now = mark(m.id); hint.textContent = results(c) + (c.deck ? ', ' + c.started + ' of ' + c.deck + ' cards started' : '') + '.' + (r > now ? ' Your results fit ' + WORDS[r] + '.' : ''); };
        const buttons = [1, 2].map(level => {
          const b = el('button', 'st-btn', level === 1 ? 'Proficient' : 'Mastered');
          b.type = 'button'; b.setAttribute('aria-label', (level === 1 ? 'Proficient: ' : 'Mastered: ') + m.name);
          b.onclick = () => { setMark(m.id, mark(m.id) === level ? 0 : level); drawMarks(); drawHint(); drawHead(); drawTotal(); };
          return b;
        });
        const drawMarks = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', mark(m.id) === i + 1));
        marks.append(...buttons);
        const list = el('details', 'points', el('summary', '', heard)), drawCount = () => { heard.textContent = 'Key points: ' + m.notes.filter(n => mark(n[0])).length + ' of ' + m.notes.length + ' checked'; };
        list.dataset.id = m.id; list.open = open.has(m.id);
        const ul = el('ul', '');
        for (const [id, name] of m.notes) {
          const c = el('input', '');
          c.type = 'checkbox'; c.checked = !!mark(id);
          c.onchange = () => { setMark(id, c.checked ? 1 : 0); drawCount(); drawTotal(); };
          const read = link('/study/notes/' + t.id + '/#' + id.toLowerCase(), 'Note');
          read.setAttribute('aria-label', 'Note: ' + name);
          ul.append(el('li', '', el('label', '', c, name), read));
        }
        list.append(ul);
        drawMarks(); drawHint(); drawCount();
        d.append(el('div', 'module', el('div', 'row', el('h3', '', m.name), marks), hint, list, link('/study/sets/?module=' + m.id, 'Practice this module', 'go')));
      }
      return d;
    });
    app.replaceChildren(total, el('section', 'books', ...box),
      el('p', 'dim', 'You decide when to check a module off. As a guide, a module fits proficient at 70% right on at least 12 questions, and mastered at 85% right on at least 20, counting your latest try at each. These are my own rules of thumb, not a predicted exam score.'));
  }

  /* ---------- results ---------- */
  function table(caption, first, rows) {
    const head = el('tr', '', ...[first, 'Practice right', 'Questions tried', 'Cards remembered', 'Cards started'].map((h, i) => { const c = el('th', i ? 'num' : '', h); c.scope = 'col'; return c; }));
    const body = el('tbody', '');
    for (const [name, c] of rows) {
      const th = el('th', '', name);
      th.scope = 'row';
      body.append(el('tr', '', th, ...[['Practice right', pct(c.now, c.tried)], ['Questions tried', c.tried + ' of ' + c.bank], ['Cards remembered', pct(c.kept, c.reviews)], ['Cards started', c.deck ? c.started + ' of ' + c.deck : '—']]
        .map(([label, v]) => { const td = el('td', 'num', v); td.dataset.label = label; return td; })));
    }
    return el('table', 'wide', el('caption', 'sr', caption), el('thead', '', head), body);
  }
  function weeks() {
    const monday = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return +d; };
    const by = new Map();
    for (const [t, ok] of tally.days) { const k = monday(t), w = by.get(k) || [0, 0]; w[0] += ok; w[1]++; by.set(k, w); }
    const last = [...by].sort((a, b) => b[0] - a[0]).slice(0, 8);
    if (last.length < 2) return null;
    const rows = el('tbody', '', ...last.map(([k, [ok, n]]) => {
      const th = el('th', '', new Date(k).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })), track = el('span', 'track', el('span', ''));
      th.scope = 'row'; track.firstChild.style.width = ok / n * 100 + '%'; track.setAttribute('aria-hidden', 'true');
      return el('tr', '', th, el('td', 'grow', track), el('td', 'num', pct(ok, n)), el('td', 'num', plural(n, 'answer')));
    }));
    return el('section', '', el('h2', '', 'Week by week'), el('p', 'dim', 'Share right of all practice and mock answers given that week, newest first.'), el('table', '', el('caption', 'sr', 'Share right by week'), rows));
  }
  let view = 'all';
  function resultsPage() {
    const a = tally.all, every = topics.flatMap(t => t.modules.map(m => ({ t, m, c: tally.mods.get(m.id) })));
    if (!a.asked && !state.cards.log.length) {
      app.replaceChildren(el('section', '', el('p', '', 'Nothing to show yet. Your results appear here once you review a card or finish a practice set.'),
        el('div', 'backup', link('/study/sets/', 'Go to practice', 'st-btn main'), link('/study/cards/', 'Review cards', 'st-btn'))));
      return;
    }
    const fact = (big, text) => el('div', '', el('b', '', big), el('span', 'dim', text));
    const box = [el('section', '', el('h2', '', 'Overall'), el('div', 'facts',
      fact(pct(a.now, a.tried), a.tried ? 'right on your latest try at ' + plural(a.tried, 'question') : 'No practice yet'),
      fact(pct(a.right, a.asked), a.asked ? 'right across all ' + plural(a.asked, 'answer') : 'No answers yet'),
      fact(pct(a.kept, a.reviews), a.reviews ? 'of ' + plural(a.reviews, 'repeat card review') + ' remembered' : 'No repeat card reviews yet'),
      fact(a.started + '', 'of ' + a.deck + ' cards started')))];
    const weak = every.filter(x => x.c.tried >= 4 && x.c.now < x.c.tried).sort((x, y) => x.c.now / x.c.tried - y.c.now / y.c.tried || y.c.tried - x.c.tried).slice(0, 5);
    if (weak.length) box.push(el('section', '', el('h2', '', 'Work on these first'), el('p', 'dim', 'Your lowest modules with at least 4 questions tried.'),
      el('div', 'links weak', ...weak.map(({ t, m, c }) => link('/study/sets/?module=' + m.id, el('b', '', m.name))).map((x, i) => { x.append(el('span', '', topics.length ? weak[i].t.name + ': ' + weak[i].c.now + ' of ' + weak[i].c.tried + ' right' : '')); return x; }))));
    const w = weeks();
    if (w) box.push(w);
    box.push(el('section', '', el('h2', '', 'By book'), el('p', 'dim', 'Each book is one exam topic.'), table('Results by book', 'Book', topics.map(t => [t.name, tally.tops.get(t.id)]))));
    const pick = el('select', ''), slot = el('div', '');
    topics.forEach(t => pick.append(new Option(t.name, t.id)));
    pick.value = topics.some(t => t.id === view) ? view : (weak[0] ? weak[0].t.id : topics[0].id);
    const draw = () => {
      const t = topics.find(t => t.id === pick.value);
      view = t.id;
      slot.replaceChildren(table('Results by module', 'Module', t.modules.map(m => [m.name, tally.mods.get(m.id)])), el('h3', '', 'Key points'),
        ...t.modules.map(m => { const d = el('details', 'points', el('summary', '', m.name)); d.ontoggle = () => { if (d.open && d.children.length < 2) d.append(table('Key points in ' + m.name, 'Key point', m.notes.map(([id, name]) => [link('/study/notes/' + t.id + '/#' + id.toLowerCase(), name), tally.notes(id)]))); }; return d; }));
    };
    pick.onchange = draw; draw();
    box.push(el('section', '', el('h2', '', 'By module and key point'), el('label', 'field', 'Book', pick), slot));
    box.push(el('p', 'dim', '"Practice right" counts your latest try at each question, mocks included. "Cards remembered" leaves out the first time you see a card, and counts any grade but Again. A share from only a few answers can swing a lot. None of this is a predicted exam score.'));
    app.replaceChildren(...box);
  }

  /* ---------- start ---------- */
  const draw = () => { tally = count(); ({ checklist, results: resultsPage })[page](); };
  function again() {
    if (!drawn) return;
    try { read(); } catch { return; }
    const y = scrollY; draw(); scrollTo({ top: y, behavior: 'instant' });
  }
  async function start() {
    const get = async f => { const r = await fetch('/study/data/' + f); if (!r.ok) throw new Error(f); return r.json(); };
    try { read(); } catch { problem.textContent = "Saved progress in this browser couldn't be read. It hasn't been changed."; problem.hidden = false; app.replaceChildren(); return; }
    const synced = S.link() ? S.ready() : null, [plan, map] = await Promise.all([get('plan.json'), get('modules.json')]);
    const mods = new Map(map.topics.map(t => [t.id, t.modules]));
    topics = plan.topics.map(t => ({ ...t, modules: mods.get(t.id) }));
    const [decks, sets] = await Promise.all([Promise.all(plan.topics.map(t => get(t.cards))), Promise.all(plan.topics.map(t => get(t.sets)))]);
    cards = decks.flatMap(d => d.cards);
    cards.forEach(c => byCard.set(c.id, c));
    sets.forEach(d => d.sets.forEach(s => bySet.set(s.id, s)));
    await synced;
    read();
    // mock questions stay unloaded until that mock has been taken
    for (const d of await Promise.all(plan.mocks.filter(m => state.sets.tries.some(t => t.mode === m.id)).map(m => get(m.file)))) d.sets.forEach(s => { s.mock = true; bySet.set(s.id, s); });
    drawn = true;
    draw();
    S.watch(s => { if (s === 'ok') again(); });
    addEventListener('storage', e => { if (e.key === S.CARDS || e.key === S.SETS) again(); });
    addEventListener('pageshow', e => { if (e.persisted) again(); });
  }
  document.addEventListener('DOMContentLoaded', () => start().catch(() => { app.replaceChildren(el('p', '', "This page didn't load. Check your connection and reload.")); }));
})();
