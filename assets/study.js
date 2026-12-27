/* Study tool (/study/). Cards and the calendar come from /study/data/. Review timing is ts-fsrs (assets/vendor, MIT).
   Progress stays in this browser (localStorage) and can be saved to and restored from a file. Merging and the optional
   private sync between devices are in study-sync.js. */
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
  const S = window.StudySync, blank = S.blankCards, valid = S.validCards;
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
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && valid(s) && s.marks) S.mergeCards(state, { ...blank(), marks: s.marks });
    } catch { /* nothing newer to keep */ }
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
  }

  // Practice sets and mocks keep their own record (assets/study-sets.js). The backup file carries both.
  const SETS = S.SETS;
  function practice() { try { const s = JSON.parse(localStorage.getItem(SETS)); return S.validSets(s) ? s : null; } catch { return null; } }

  /* ---------- schedule ---------- */
  let plan, cards = [], drawn = false;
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
    back.append(S.noteLink(current.note));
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
  function save() { $('problem').hidden = write(); S.changed(); }
  function grade(g, card, now) {
    before = { id: current.id, card: state.cards[current.id] || null, at: now };
    state.cards[current.id] = card;
    state.log.push([current.id, now, g]);
    save();
    if (state.log.length === 1 && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    render(true);
    scrollTo({ top: 0 });
  }
  function undo() {
    if (!before) return;
    const { id, card, at } = before, now = state.cards[id];
    // a later review of the same card on another device stands
    if (now && +new Date(now.last_review) === at) { if (card) state.cards[id] = card; else delete state.cards[id]; }
    state.log = state.log.filter(r => r[0] !== id || r[1] !== at);
    if (S.link()) (state.undone = state.undone || []).push(id + '|' + at); // so sync doesn't bring it back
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
    const any = state.log.length || practice() || state.marks;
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
    const had = new Set(state.log.map(r => r[0] + '|' + r[1]));
    S.mergeCards(state, { ...S.blankCards(), ...s });
    const added = state.log.filter(r => !had.has(r[0] + '|' + r[1]));
    broken = false;
    let tries = 0, kept = true;
    if (S.validSets(s.sets)) {
      const mine = practice() || S.blankSets(), n = mine.tries.length;
      S.mergeSets(mine, s.sets);
      tries = mine.tries.length - n;
      try { localStorage.setItem(SETS, JSON.stringify(mine)); } catch { kept = false; }
    }
    S.changed();
    note.textContent = write() && kept ? 'Restored. ' + plural(added.length, 'review') + ' and ' + plural(tries, 'practice set') + ' added.' : "This browser wouldn't save the restored progress.";
    $('problem').hidden = true;
    home();
  }

  /* ---------- private sync ---------- */
  let codeShown = false, pending = null, note = '';
  const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? plural(m, 'minute') + ' ago' : m < 1440 ? plural(Math.round(m / 60), 'hour') + ' ago' : plural(Math.round(m / 1440), 'day') + ' ago'; };
  const PROBLEMS = {
    offline: "Couldn't reach the synced copy. Your progress is safe here and will sync later.",
    deleted: 'The synced copy was deleted. Your progress is still in this browser.',
    many: 'Too many new sync codes from this connection today. Try again tomorrow.',
    full: 'Sync has no room for new codes right now. Your progress is still in this browser.',
    big: 'Your progress is too large to sync. Save a backup file instead.',
    unreadable: "The synced copy couldn't be read. Nothing was changed here.",
    local: "Saved progress in this browser couldn't be read, so sync is on hold.",
  };
  function drawSync(status) {
    const box = $('sync'), l = S.link(), row = el('div', 'backup');
    if (!box) return;
    const button = (text, fn, main) => { const b = el('button', 'st-btn' + (main ? ' main' : ''), text); b.type = 'button'; b.onclick = () => fn(b); row.append(b); return b; };
    // one press at a time; the box is drawn again when the work is done
    const work = fn => async b => { b.disabled = true; try { await fn(b); } catch { note = PROBLEMS.offline; } drawSync(S.status()); $('sync-note').focus({ preventScroll: true }); home(); };
    const say = el('p', 'dim', note);
    say.id = 'sync-note'; say.tabIndex = -1;
    say.setAttribute('role', 'status');
    $('kept').textContent = l && status !== 'deleted' ? 'Progress is saved in this browser and in your private synced copy.' : 'Progress is saved only in this browser. Save a backup file each week, because some browsers clear saved data after a week without a visit.';
    if (pending) {
      const code = pending, other = l && l.code !== code;
      box.replaceChildren(el('p', '', other ? 'This browser already syncs with a different code. Connect it to the new one instead? Progress from here will be added to that copy.' : 'Connect this browser to your synced progress? Progress already here is kept and combined.'), row, say);
      button('Connect', work(async () => {
        const why = await S.join(code);
        pending = null;
        note = !why ? 'Connected. Your progress is up to date.' : why === 'deleted' ? 'No synced copy uses that code. Check the code and try again.' : PROBLEMS[why] || PROBLEMS.offline;
      }), true);
      button('Cancel', () => { pending = null; note = ''; drawSync(); });
      return;
    }
    if (!l) {
      const form = el('form', 'field'), input = el('input');
      input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'characters'); input.id = 'sync-code';
      const label = el('label', '', 'Sync code from another device'), go = el('button', 'st-btn', 'Use this code');
      label.htmlFor = 'sync-code';
      go.type = 'submit';
      form.append(label, input, go);
      form.onsubmit = e => {
        e.preventDefault();
        const code = S.readCode(input.value);
        if (code) { pending = code; note = ''; drawSync(); box.querySelector('button').focus(); } else { say.textContent = 'A sync code has 28 letters and numbers. Check it and try again.'; input.focus(); }
      };
      box.replaceChildren(el('p', '', 'Keep your phone and computer in step. Your progress is locked in this browser before it is sent, so the server only holds text it cannot read. There is no account.'), row, form, say);
      button('Turn on sync', work(async () => { const why = await S.turnOn(); codeShown = !why; note = why ? PROBLEMS[why] || PROBLEMS.offline : 'Sync is on. Open the link on your other device.'; }), true);
      return;
    }
    const bad = PROBLEMS[status];
    box.replaceChildren(el('p', '', bad || (status === 'working' ? 'Syncing…' : l.at ? 'Sync is on. Last synced ' + ago(l.at) + '.' : 'Sync is on.')));
    if (status === 'deleted') {
      box.append(row, say);
      button('Turn off here', work(async () => { await S.turnOff(); note = ''; }));
      return;
    }
    if (codeShown) {
      const url = location.origin + '/study/#sync=' + l.code;
      box.append(el('p', 'code', S.showCode(l.code)), el('p', 'dim', 'Anyone with this code can see and change your progress, so keep it private. Save it somewhere safe: it cannot be recovered.'));
      button('Copy link', async b => { try { await navigator.clipboard.writeText(url); note = 'Link copied. Open it on your other device.'; } catch { note = 'Copying was blocked. Type the code on your other device instead.'; } say.textContent = note; }, true);
    }
    button(codeShown ? 'Hide code' : 'Add a device', () => { codeShown = !codeShown; note = ''; drawSync(status); });
    button('Sync now', work(async () => { const ok = await S.sync(); note = ok ? 'Up to date.' : ''; }));
    button('Turn off here', work(async () => { await S.turnOff(); codeShown = false; note = 'Sync is off in this browser. Your progress is still here.'; }));
    button('Delete synced copy', b => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete it for every device?'; return; }
      return work(async () => { await S.remove(); codeShown = false; note = 'The synced copy is deleted. Your progress is still in this browser.'; })(b);
    });
    box.append(row, say);
  }
  // A link from another device carries the code after the #, which browsers never send to a server. Take it out of the address at once.
  function fromLink() {
    const m = /^#sync=(.+)$/.exec(location.hash);
    if (!m || !$('sync')) return false;
    history.replaceState(null, '', location.pathname);
    pending = S.readCode(m[1]);
    note = pending ? '' : "That sync link isn't complete. Copy it again from your other device.";
    if (pending && S.link() && S.link().code === pending) { pending = null; note = 'This browser is already connected.'; }
    return true;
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
    S.register('cards', { state: () => { if (broken) throw new Error('local'); return state; }, changed: () => { if (!drawn) return; if (!$('card')) home(); else if (!shown) render(); } });
    if (S.link() && !broken) await S.ready();
    drawn = true;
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
      S.watch(s => { if (!pending && !$('sync').contains(document.activeElement)) drawSync(s); });
      drawSync(S.status());
      if (linked) $('h-sync').scrollIntoView();
      addEventListener('hashchange', () => { if (fromLink()) { drawSync(S.status()); $('h-sync').scrollIntoView(); } });
    }
    // another tab changed the progress, or the page was left open overnight
    const refresh = () => { read(); if ($('card')) { if (!shown) render(); } else home(); };
    addEventListener('storage', e => { if (e.key === KEY) { shown = false; before = null; refresh(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  }
  let linked = false;
  document.addEventListener('DOMContentLoaded', () => { linked = fromLink(); start().catch(() => {
    $('problem').textContent = "The cards didn't load. Check your connection and reload the page.";
    $('problem').hidden = false;
  }); });
})();
