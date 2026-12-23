/* Study tool (/study/). Cards and the calendar come from /study/data/. Review timing is ts-fsrs (assets/vendor, MIT).
   Progress stays in this browser (localStorage) and can be saved to and restored from a file. */
(() => {
  const KEY = 'nskn.study', DAY = 864e5, F = window.FSRS;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const local = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const dayStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
  const dayEnd = t => { const d = new Date(t); d.setHours(24, 0, 0, 0); return +d; };
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  const shortDate = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  /* ---------- progress ---------- */
  const blank = () => ({ v: 1, cards: {}, log: [], extra: null, saved: null });
  const valid = s => !!s && s.v === 1 && !!s.cards && typeof s.cards === 'object' && !Array.isArray(s.cards) && Array.isArray(s.log)
    && Object.values(s.cards).every(c => c && Number.isFinite(c.stability) && Number.isFinite(c.difficulty) && Number.isFinite(c.state) && !isNaN(new Date(c.due)))
    && s.log.every(r => Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(r[1]) && r[2] >= 1 && r[2] <= 4);
  let state = blank(), broken = false;
  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) { state = blank(); return; }
      const s = JSON.parse(raw);
      if (valid(s)) state = s; else broken = true;
    } catch { broken = true; }
  }
  function write() {
    if (broken) return false;
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
  }

  // Practice sets and mocks keep their own record (assets/study-sets.js). The backup file carries both.
  const SETS = 'nskn.sets';
  function practice() { try { const s = JSON.parse(localStorage.getItem(SETS)); return s && s.v === 1 && Array.isArray(s.tries) ? s : null; } catch { return null; } }

  /* ---------- schedule ---------- */
  let plan, cards = [];
  const byId = new Map();
  /* The next date for each grade. A review that would land after the last study day is pulled back into the final stretch
     (plan.finalDays), on a day picked from the card's id so they spread out evenly instead of piling up at the end. A card
     that is already in the final stretch and known well enough to last is finished: its date stays past the last day. */
  const lastEnd = () => dayEnd(+local(plan.lastDay));
  function options(card, now) {
    const first = new Date(local(plan.lastDay));
    first.setDate(first.getDate() - plan.finalDays + 1);
    const result = F.fsrs(F.generatorParameters({ request_retention: .9, enable_fuzz: true }))
      .repeat(state.cards[card.id] || F.createEmptyCard(new Date(now)), new Date(now));
    let spot = 7;
    for (const ch of card.id) spot = (spot * 31 + ch.charCodeAt(0)) % 100003;
    return [1, 2, 3, 4].map(g => {
      const next = JSON.parse(JSON.stringify(result[g].card));
      if (+new Date(next.due) >= lastEnd() && now < +first) {
        const day = new Date(first);
        day.setDate(day.getDate() + spot % plan.finalDays);
        day.setHours(new Date(now).getHours());
        next.due = day.toISOString();
        next.scheduled_days = Math.max(1, Math.round((day - now) / DAY));
      }
      return next;
    });
  }
  function queue(now) {
    const end = dayEnd(now), today = dayStart(now), first = new Map();
    for (const [id, t] of state.log) if (!first.has(id)) first.set(id, t);
    let started = 0;
    for (const t of first.values()) if (t >= today && t < end) started++;
    const more = !!state.extra && state.extra.day === today, extra = more ? state.extra.n : 0;
    const seen = cards.filter(c => state.cards[c.id]).map(c => ({ c, due: +new Date(state.cards[c.id].due), short: !state.cards[c.id].scheduled_days }));
    const due = seen.filter(x => x.due < end).sort((a, b) => a.due - b.due);
    const unseen = cards.filter(c => !state.cards[c.id]);
    // a topic's new cards wait for its week, unless "Learn more new cards" was pressed today
    const open = more ? unseen : unseen.filter(c => c.topic === plan.topics[0].id || +local(c.week) <= today);
    const fresh = open.slice(0, Math.max(0, plan.newPerDay + extra - started));
    const ready = due.filter(x => !x.short || x.due <= now), waiting = due.filter(x => x.short && x.due > now);
    const next = ready.find(x => x.short) || ready[0];
    return { left: due.length + fresh.length, due: due.length, fresh: fresh.length, unseen: unseen.length, started,
      next: next ? next.c : fresh[0] || (waiting[0] && waiting[0].c) || null,
      upcoming: seen.filter(x => x.due >= end).sort((a, b) => a.due - b.due)[0] };
  }
  const wait = ms => {
    const m = Math.round(ms / 6e4);
    if (m < 60) return Math.max(1, m) + ' min';
    if (m < 1440) return plural(Math.round(m / 60), 'hour');
    return plural(Math.round(m / 1440), 'day');
  };

  /* ---------- review page ---------- */
  let current = null, before = null, shown = false;
  function lines(box, list) {
    for (const t of list) box.append(t.startsWith('= ') ? el('p', 'formula', t) : el('p', 'answer', t));
  }
  function render(focus) {
    const now = Date.now(), q = queue(now), box = $('card');
    box.replaceChildren();
    $('undo').hidden = !before;
    $('left').textContent = q.left ? q.left + ' left today' : 'Done for today';
    current = q.next; shown = false;
    if (!current) {
      box.append(el('p', 'q', "That's everything for today."));
      box.append(el('p', 'why', q.upcoming && (q.upcoming.due < lastEnd() || now >= lastEnd()) ? 'Next review: ' + new Date(q.upcoming.due).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + '.' : 'No reviews are waiting.'));
      if (q.unseen) {
        const more = el('button', 'st-btn', 'Learn more new cards');
        more.type = 'button';
        more.onclick = () => {
          const day = dayStart(Date.now());
          state.extra = { day, n: queue(Date.now()).started };
          save(); render(true);
        };
        box.append(more);
      }
      return;
    }
    box.append(el('p', 'where', current.topicName + ' · ' + current.module + (state.cards[current.id] ? '' : ' · New')));
    const question = el('p', 'q', current.q);
    question.tabIndex = -1;
    const show = el('button', 'st-btn main', 'Show answer');
    show.type = 'button';
    show.onclick = reveal;
    box.append(question, show);
    if (focus) question.focus({ preventScroll: true });
  }
  function reveal() {
    if (!current || shown) return;
    shown = true;
    const box = $('card'), now = Date.now();
    box.querySelector('button').remove();
    const back = el('div', 'back');
    back.tabIndex = -1;
    lines(back, current.a);
    back.append(el('p', 'why', current.why));
    if (current.trap) { const t = el('p', 'why'); t.append(el('strong', '', 'Watch out: '), current.trap); back.append(t); }
    const choices = options(current, now);
    const row = el('div', 'grades');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'How well did you know it?');
    ['Again', 'Hard', 'Good', 'Easy'].forEach((name, i) => {
      const b = el('button', 'st-btn');
      b.type = 'button';
      b.append(el('span', '', name), el('small', '', +new Date(choices[i].due) >= lastEnd() && now < lastEnd() ? 'finished' : wait(+new Date(choices[i].due) - now)));
      b.onclick = () => grade(i + 1, choices[i], now);
      row.append(b);
    });
    box.append(back, row);
    back.focus({ preventScroll: true });
  }
  function save() { $('problem').hidden = write(); }
  function grade(g, card, now) {
    before = { id: current.id, card: state.cards[current.id] || null };
    state.cards[current.id] = card;
    state.log.push([current.id, now, g]);
    save();
    if (state.log.length === 1 && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    render(true);
    scrollTo({ top: 0 });
  }
  function undo() {
    if (!before) return;
    if (before.card) state.cards[before.id] = before.card; else delete state.cards[before.id];
    state.log.pop();
    before = null;
    save();
    render(true);
  }
  function keys(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(e.target.tagName)) return;
    if ((e.key === ' ' || e.key === 'Enter') && current && !shown) { e.preventDefault(); reveal(); }
    else if (shown && /^[1-4]$/.test(e.key)) document.querySelectorAll('.grades button')[e.key - 1].click();
  }

  /* ---------- home page ---------- */
  function home() {
    const now = Date.now(), q = queue(now), today = dayStart(now);
    $('due').textContent = q.left;
    $('due-note').textContent = q.left ? plural(q.due, 'review') + ' and ' + plural(q.fresh, 'new card') : q.unseen || q.upcoming ? 'Done for today.' : '';
    $('go').textContent = state.log.length ? 'Continue review' : 'Start review';
    const started = plan.topics.filter(t => +local(t.week) <= today), nowTopic = started[started.length - 1];
    const lastWeek = +local(plan.topics[plan.topics.length - 1].week) + 7 * DAY;
    $('week').textContent = !nowTopic ? plan.topics[0].name + ' starts ' + shortDate(local(plan.topics[0].week)) + '.'
      : today >= +local(plan.review) ? 'Review weeks: go back to your weakest topics.'
      : today >= lastWeek ? 'Second pass through the biggest topics.'
      : 'This week: ' + nowTopic.name + '.';
    $('topics').replaceChildren(...plan.topics.map(t => {
      const tr = el('tr'), deck = cards.filter(c => c.topic === t.id), seen = deck.filter(c => state.cards[c.id]);
      const th = el('th', '', t.name);
      th.scope = 'row';
      const due = seen.filter(c => +new Date(state.cards[c.id].due) < dayEnd(now)).length;
      tr.append(th, el('td', '', shortDate(local(t.week))), el('td', 'num', deck.length ? seen.length + ' of ' + deck.length : '—'), el('td', 'num', deck.length ? due : '—'));
      return tr;
    }));
    const old = !state.saved || now - state.saved > 7 * DAY;
    const any = state.log.length || practice();
    $('backup-note').textContent = !any ? 'Nothing to back up yet.'
      : state.saved ? 'Last backup: ' + shortDate(new Date(state.saved)) + '.' + (old ? ' Time for a new one.' : '') : 'No backup yet.';
    $('save').disabled = !any;
  }
  function exportFile() {
    const now = Date.now();
    state.saved = now;
    write();
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...state, sets: practice() })], { type: 'application/json' }));
    a.download = 'study-progress-' + new Date(now).toLocaleDateString('en-CA') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
    home();
  }
  // Restoring merges: every review is kept once, and each card keeps whichever copy was reviewed last.
  async function importFile(e) {
    const file = e.target.files[0], note = $('restore-note');
    e.target.value = '';
    if (!file) return;
    let s;
    try { s = JSON.parse(await file.text()); } catch { /* handled below */ }
    if (!valid(s)) { note.textContent = "That file isn't a study backup. Nothing was changed."; return; }
    const at = c => c && c.last_review ? +new Date(c.last_review) : 0;
    for (const [id, c] of Object.entries(s.cards)) if (at(c) > at(state.cards[id])) state.cards[id] = c;
    const seen = new Set(state.log.map(r => r[0] + r[1])), added = s.log.filter(r => !seen.has(r[0] + r[1]));
    state.log = state.log.concat(added).sort((a, b) => a[1] - b[1]);
    broken = false;
    let tries = 0, kept = true;
    if (s.sets && s.sets.v === 1 && Array.isArray(s.sets.tries)) {
      const mine = practice() || { v: 1, tries: [], runs: {} }, have = new Set(mine.tries.map(t => t.set + t.at));
      const more = s.sets.tries.filter(t => t && typeof t.set === 'string' && Number.isFinite(t.at) && Array.isArray(t.picks) && !have.has(t.set + t.at));
      tries = more.length;
      mine.tries = mine.tries.concat(more).sort((a, b) => a.at - b.at);
      mine.runs = { ...(s.sets.runs || {}), ...mine.runs };
      try { localStorage.setItem(SETS, JSON.stringify(mine)); } catch { kept = false; }
    }
    note.textContent = write() && kept ? 'Restored. ' + plural(added.length, 'review') + ' and ' + plural(tries, 'practice set') + ' added.' : "This browser wouldn't save the restored progress.";
    $('problem').hidden = true;
    home();
  }

  /* ---------- start ---------- */
  async function start() {
    const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
    plan = await get('/study/data/plan.json');
    for (const t of plan.topics.filter(t => t.cards)) {
      const deck = await get('/study/data/' + t.cards);
      for (const c of deck.cards) { const full = { ...c, topic: t.id, topicName: t.name, week: t.week }; cards.push(full); byId.set(c.id, full); }
    }
    read();
    if (broken) {
      $('problem').textContent = "Saved progress in this browser couldn't be read. It hasn't been changed. Restore a backup from the study page to carry on.";
      $('problem').hidden = false;
      if ($('card')) { $('card').replaceChildren(); return; }
    }
    if ($('card')) {
      $('undo').onclick = undo;
      document.addEventListener('keydown', keys);
      render();
    } else {
      $('save').onclick = exportFile;
      $('restore').onchange = importFile;
      home();
    }
    // another tab changed the progress, or the page was left open overnight
    const refresh = () => { read(); if ($('card')) { if (!shown) render(); } else home(); };
    addEventListener('storage', e => { if (e.key === KEY) { shown = false; before = null; refresh(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  }
  document.addEventListener('DOMContentLoaded', () => start().catch(() => {
    $('problem').textContent = "The cards didn't load. Check your connection and reload the page.";
    $('problem').hidden = false;
  }));
})();
