// Two long pages made easier to scan (Light and Dark): Headlines, and the index adds and drops log.
// Same items, same order. Rows are grouped by day, the newest show first, and the rest open in place.
window.pageExtra = c => { if (c.feed) feedList(c.feed); if (c.moves) moveList(c.moves); };
(() => {
  const E = Extra.esc, spot = Extra.spot, n = v => v.toLocaleString('en-US'), many = (v, w) => n(v) + ' ' + w + (v === 1 ? '' : 's');
  const byDay = rows => { const m = new Map(); for (const r of rows) m.has(r.day) ? m.get(r.day).push(r) : m.set(r.day, [r]); return [...m]; };
  const css = `:host{margin:0}details.day{border-top:1px solid var(--edge)}details.day>summary{padding:8px 0;font-size:17px}details.day>summary>span:first-child{white-space:nowrap}details.day>summary .sub{font-weight:450}
  ol{list-style:none;margin:0;padding:0}li{border-top:1px solid var(--hair)}.more{width:100%;margin:12px 0}.none{padding:28px 0;color:var(--sub)}
  a.r{color:inherit;text-decoration:none;font-variant-numeric:tabular-nums}a.r:hover{background:var(--wash)}a.r:hover b{color:var(--accent)}`;
  // Draw again without moving what the reader is looking at (Headlines checks for new items every minute).
  function steady(host, draw) {
    const root = host.shadowRoot, at = [...root.querySelectorAll('[data-id]')].find(e => e.closest('details:not([open])') ? 0 : e.getBoundingClientRect().bottom > 60), top = at?.getBoundingClientRect().top, hold = top < innerHeight && scrollY > 0;
    const had = root.activeElement, id = had?.dataset?.id || had?.id;
    draw();
    const find = k => [...root.querySelectorAll('[data-id]')].find(e => e.dataset.id === k) || (k && root.getElementById(k));
    if (id) find(id)?.focus({ preventScroll: true });
    if (hold) { const now = find(at.dataset.id); if (now) scrollBy({ top: now.getBoundingClientRect().top - top, behavior: 'instant' }); }
  }
  const held = {};
  const settle = name => { if (!held[name]) { held[name] = true; spot.hold(name); spot.back(name); } };

  // ---- Headlines
  const FIRST = 25, RUN = 4;
  window.feedList = f => {
    const host = document.querySelector('[data-extra=feed]');
    if (!host) return;
    if (!host.shadowRoot || !host.extraKey) Extra.root(host, 'feed', `<style>${css}
      .r{display:grid;grid-template-columns:78px minmax(0,1fr);gap:0 14px;padding:12px 0}.r time{color:var(--sub);font-size:14px;padding-top:3px}
      .r b{display:block;font-size:18px;font-weight:600;line-height:1.35;letter-spacing:-.012em;overflow-wrap:anywhere}.meta{display:flex;flex-wrap:wrap;gap:2px 10px;margin-top:3px;color:var(--sub);font-size:14px}
      .meta em{font-style:normal;font-weight:650;color:var(--ink)}.meta .new{color:var(--up)}.meta .mine{color:var(--accent)}
      .run{border-top:1px solid var(--hair);padding:12px 0 4px}.run .rh{font-size:15px;letter-spacing:0;font-weight:600;padding-left:92px}.run .rh .sub{font-weight:450}
      .s{display:grid;grid-template-columns:78px 74px minmax(0,1fr) auto;gap:0 14px;align-items:baseline;min-height:44px;padding:10px 0;box-sizing:border-box}.s time{color:var(--sub);font-size:14px;padding:0}.s i{font-style:normal;font-weight:650;font-size:14px}.s b{font-size:16px;font-weight:500;letter-spacing:0;overflow-wrap:anywhere}.s b small{font-size:14px;color:var(--sub);font-weight:450}.s .meta{margin:0;justify-content:flex-end}
      .run li:first-child{border:0}.run summary{font-size:14px;font-weight:600;border-top:1px solid var(--hair);padding-left:92px}
      @media(max-width:700px){.kinds{display:none}.r{grid-template-columns:62px minmax(0,1fr);gap:0 10px}.r b{font-size:17px}.r time,.s time{font-size:13px}.run .rh,.run summary{padding-left:0}.s{grid-template-columns:62px minmax(0,1fr) auto;gap:0 10px}.s i{grid-column:2;grid-row:1}.s b{grid-column:2/-1;grid-row:2}.s .meta{grid-column:3;grid-row:1}}
      </style><div id="list"></div>`);
    const S = host.list ||= { open: [], full: [], shut: [], ...spot.get('feed') };
    const key = JSON.stringify([f.wait, f.tab, S, f.items.map(i => [i.link, i.notable, i.fresh, i.mine]), new Date().toDateString()]);
    if (host.drawn === key) return;
    host.drawn = key;
    const filing = i => i.type === 'SEC filing';
    const tags = i => (i.tickers.length ? `<em>${E(i.tickers.map(t => t.t).join(' '))}</em>` : '') + (i.mine ? '<span class="mine">Watchlist</span>' : '') + (i.notable ? '<em>Notable</em>' : '') + (i.fresh ? '<em class="new">New</em>' : '');
    const story = i => `<li><a class="r" data-id="${E(i.link)}" href="${E(i.link)}" target="_blank" rel="noopener"><time datetime="${E(i.at)}">${E(i.clock)}</time><span><b>${E(i.h)}</b><span class="meta"><span>${E(i.source)}${i.type === 'Press release' ? ' · Press release' : ''}</span>${tags(i)}</span></span></a></li>`;
    const doc = i => {   // "SCHEDULE 13D/A - EGAN KEVIN (0002111375) (Filed by)" reads as form, name, role
      const m = i.h.match(/^(?:SCHEDULE\s+)?(\S+)\s+-\s+(.*?)((?:\s*\([^()]*\))*)$/i);
      if (!m) return story(i);
      const more = m[3].replace(/[()]+/g, ' ').trim().replace(/^(\d{6,})\s+(\D.*)$/, '$2 · CIK $1').replace(/^(\d{6,})$/, 'CIK $1');
      return `<li><a class="r s" data-id="${E(i.link)}" href="${E(i.link)}" target="_blank" rel="noopener"><time datetime="${E(i.at)}">${E(i.clock)}</time><i>${E(m[1])}</i><b>${E(m[2])}${more ? ` <small>${E(more)}</small>` : ''}</b><span class="meta">${tags(i)}</span></a></li>`;
    };
    const row = i => filing(i) ? doc(i) : story(i);
    // Four or more SEC filings in a row become one block, in place: three lines, then the rest.
    const blocks = rows => {
      if (f.tab === 'sec') return rows.map(i => ({ n: 1, html: row(i) }));
      const out = [];
      for (let i = 0; i < rows.length;) {
        let j = i; while (j < rows.length && filing(rows[j])) j++;
        if (j - i >= RUN) {
          const run = rows.slice(i, j), id = 'run' + run.at(-1).link, open = S.open.includes(id);
          const head = run.length > RUN ? run.slice(0, 3) : run, rest = run.slice(head.length);
          out.push({ n: 3, html: `</ol><div class="run"><p class="rh">${run.length} SEC filings in a row <span class="sub">${E(run.at(-1).clock)} to ${E(run[0].clock)}</span></p><ol>${head.map(doc).join('')}</ol>${rest.length ? `<details data-key="${E(id)}" ${open ? 'open' : ''}><summary>${rest.length} more filings</summary><ol>${rest.map(doc).join('')}</ol></details>` : ''}</div><ol>`, size: run.length });
          i = j;
        } else { out.push({ n: 1, html: row(rows[i]), size: 1 }); i++; }
      }
      return out;
    };
    const draw = () => {
      const box = host.shadowRoot.getElementById('list');
      if (!f.items.length) { box.innerHTML = `<div class="none" role="status">${E(f.wait || 'No headlines match these filters yet.')}</div>`; return; }
      // items that arrived since the page opened add to the first screenful, so nothing on show drops off the end
      if (host.tab !== f.tab) { host.tab = f.tab; host.top = f.items[0].link; }
      let left = FIRST + Math.max(0, f.items.findIndex(i => i.link === host.top));
      box.innerHTML = byDay(f.items).map(([day, rows]) => {
        const all = blocks(rows), full = S.full.includes(day);
        let shown = all;
        if (!full) { shown = []; for (const b of all) { if (left <= 0) break; shown.push(b); left -= b.n; } }
        const auto = shown.length > 0, open = S.shut.includes(day) ? false : auto, body = shown.length ? shown : all, hid = all.slice(body.length).reduce((s, b) => s + (b.size || 1), 0);
        const count = t => rows.filter(i => i.type === t).length, bits = [[count('Publication'), 'news'], [count('Press release'), 'press releases'], [count('SEC filing'), 'SEC filings']].filter(b => b[0]);
        return `<details class="day" data-day="${E(day)}" ${open ? 'open' : ''}><summary><span>${E(rows[0].label)}</span><span class="sub">${many(rows.length, 'item')}${bits.length > 1 ? '<span class="kinds"> · ' + bits.map(b => b[0] + ' ' + b[1]).join(', ') + '</span>' : ''}</span></summary><ol>${body.map(b => b.html).join('')}</ol>${hid ? `<button class="more" id="more-${E(day)}" data-more="${E(day)}">Show ${n(hid)} more from ${E(rows[0].label)}</button>` : ''}</details>`;
      }).join('').replaceAll('<ol></ol>', '');
      const keep = () => { spot.set('feed', { open: S.open, full: S.full, shut: S.shut }); };
      box.querySelectorAll('details.day').forEach(d => d.addEventListener('toggle', () => {
        const day = d.dataset.day; S.shut = S.shut.filter(x => x !== day);
        if (!d.open) S.shut.push(day); else if (!d.querySelector('[data-more]') && !S.full.includes(day)) S.full.push(day);
        keep();
      }));
      box.querySelectorAll('[data-key]').forEach(d => d.addEventListener('toggle', () => { S.open = S.open.filter(x => x !== d.dataset.key); if (d.open) S.open.push(d.dataset.key); keep(); }));
      box.querySelectorAll('[data-more]').forEach(b => b.onclick = () => {
        const at = b.closest('details').querySelectorAll('a.r').length; S.full.push(b.dataset.more); keep(); host.drawn = ''; draw();
        [...box.querySelectorAll('details.day')].find(d => d.dataset.day === b.dataset.more)?.querySelectorAll('a.r')[at]?.focus({ preventScroll: true });
      });
    };
    steady(host, draw);
    // Back: return to the same headline, wherever newer ones have pushed it.
    if (f.items.length && !held.feed) {
      held.feed = true;
      const seen = () => [...host.shadowRoot.querySelectorAll('[data-id]')], was = spot.get('feedAt');
      addEventListener('pagehide', () => { const e = scrollY > 0 && seen().find(x => !x.closest('details:not([open])') && x.getBoundingClientRect().bottom > 60); spot.set('feedAt', e ? [e.dataset.id, Math.round(e.getBoundingClientRect().top)] : null); });
      if (was && performance.getEntriesByType('navigation')[0]?.type !== 'navigate') requestAnimationFrame(() => requestAnimationFrame(() => { const e = seen().find(x => x.dataset.id === was[0]); if (e) scrollBy({ top: e.getBoundingClientRect().top - was[1], behavior: 'instant' }); }));
    }
  };

  // ---- Index adds and drops: every logged change, by date
  window.moveList = m => {
    const host = document.querySelector('[data-extra=moves]');
    if (!host) return;
    if (!m.rows.length) return Extra.clear(host);
    const root = Extra.root(host, 'moves' + m.key, `<style>${css}
      .tools{display:flex;gap:8px 12px;align-items:center;flex-wrap:wrap;margin:0 0 10px}.tools label{display:flex;align-items:center;gap:8px}.tools #date{margin-left:auto}
      .r{display:grid;grid-template-columns:104px minmax(0,1.6fr) minmax(0,1fr) 72px;gap:0 16px;align-items:center;min-height:48px;padding:6px 0;box-sizing:border-box}
      .r b{font-weight:600}.r b small{color:var(--sub);font-size:14px;font-weight:500}.r i{font-style:normal;font-weight:650;font-size:15px}.add i{color:var(--up)}.rem i{color:var(--dn)}.r>em{font-style:normal;color:var(--accent);text-align:right;font-size:14px;font-weight:600}.r>span{color:var(--sub);font-size:15px}
      @media(max-width:700px){.tools label{width:100%}.tools select{flex:1}.tools #date{margin-left:0}.r{grid-template-columns:94px minmax(0,1fr) auto;gap:0 10px;padding:9px 0}.r i{grid-row:1}.r b{grid-column:2;grid-row:1}.r>span{grid-column:2;grid-row:2;font-size:14px}.r>em{grid-column:3;grid-row:1/3}}
      </style><div class="tools"><label><span class="sub">Index</span><select id="index"></select></label><label id="date"><span class="sub">Go to date</span><select id="day"></select></label></div><div id="list"></div>`);
    if (!root) return;
    const S = host.list ||= { all: false, index: '', open: null, ...spot.get('moves') };
    const keep = () => spot.set('moves', S), box = root.getElementById('list'), index = root.getElementById('index'), day = root.getElementById('day');
    const names = [...new Set(m.rows.flatMap(r => r.index.split(' to ')))].sort();
    if (!names.includes(S.index)) S.index = '';
    const inIndex = (r, x) => !x || r.index.split(' to ').includes(x);
    index.innerHTML = `<option value="">All (${n(m.rows.length)})</option>` + names.map(x => `<option ${S.index === x ? 'selected' : ''} value="${E(x)}">${E(x)} (${n(m.rows.filter(r => inIndex(r, x)).length)})</option>`).join('');
    const word = { added: '▲ Added', removed: '▼ Removed', moved: '⇄ Moved' };
    const line = r => `<li><a class="r ${r.change === 'added' ? 'add' : r.change === 'removed' ? 'rem' : ''}" href="/finance/ir/?sym=${encodeURIComponent(r.sym)}"><i>${word[r.change] || E(r.change)}</i><b>${E(r.name)} <small>${E(r.sym)}</small></b><span>${E(r.index)}</span><em>IR view ›</em></a></li>`;
    const draw = () => {
      const rows = m.rows.filter(r => inIndex(r, S.index)), days = byDay(rows), shown = S.all ? rows : rows.slice(0, 10);
      day.innerHTML = '<option value="">Latest</option>' + days.map(([d, l]) => `<option value="${E(d)}">${E(l[0].label)} (${l.length})</option>`).join('');
      box.innerHTML = byDay(shown).map(([d, l], i) => {
        const have = days.find(x => x[0] === d)[1], count = k => have.filter(r => r.change === k).length;
        const open = !S.all || (S.open ? S.open.includes(d) : i < 2);
        return `<details class="day" data-day="${E(d)}" ${open ? 'open' : ''}><summary><span>${E(l[0].label)}</span><span class="sub">${['added', 'removed', 'moved'].filter(count).map(k => n(count(k)) + ' ' + k).join(', ')}${l.length < have.length ? ' · ' + l.length + ' shown' : ''}</span></summary><ol>${l.map(line).join('')}</ol></details>`;
      }).join('') + (rows.length > 10 ? `<button class="more" id="all" aria-expanded="${S.all}">${S.all ? 'Show the latest 10 only' : `Show all ${n(rows.length)} changes by date`}</button>` : '') + (m.logged > m.rows.length ? `<p class="sub">${n(m.logged)} changes logged. A stock that moves between two indexes of one family is one row, so ${n(m.rows.length)} rows.</p>` : '');
      box.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { if (S.all) { S.open = [...box.querySelectorAll('details[open]')].map(x => x.dataset.day); keep(); } }));
      const b = root.getElementById('all');
      if (b) b.onclick = () => { S.all = !S.all; S.open = null; keep(); draw(); if (S.all) box.querySelectorAll('summary')[1]?.focus({ preventScroll: true }); else { root.getElementById('all').focus({ preventScroll: true }); host.scrollIntoView({ block: 'start' }); } };
    };
    index.onchange = () => { S.index = index.value; S.open = null; keep(); draw(); };
    day.onchange = () => {
      const want = day.value; if (!want) return;
      S.open = [...new Set([...(S.open || [...box.querySelectorAll('details')].slice(0, 2).map(x => x.dataset.day)), want])]; S.all = true; keep(); draw(); day.value = want;
      const at = [...box.querySelectorAll('details')].find(x => x.dataset.day === want); at.querySelector('summary').focus({ preventScroll: true }); at.scrollIntoView({ block: 'start', behavior: Extra.calm() ? 'auto' : 'smooth' });
    };
    draw(); settle('moves');
  };
})();
