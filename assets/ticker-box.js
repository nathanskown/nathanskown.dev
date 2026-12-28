// The ticker box on Markets pages: type a ticker or a company, pick a match or press Enter.
// The form is in the page already and works on its own (it opens the quote page); this adds the matches.
(() => {
  if (!document.documentElement.classList.contains('modern')) return;
  // Not in the SEC company list, but people look them up by name.
  const INDEXES = [['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq Composite'], ['^DJI', 'Dow Jones Industrial Average'], ['^RUT', 'Russell 2000'], ['^VIX', 'VIX volatility index'], ['^TNX', '10-year Treasury yield'], ['GC=F', 'Gold futures'], ['CL=F', 'Crude oil futures'], ['BTC-USD', 'Bitcoin']];
  const tidy = name => name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s&/.(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : name;
  const plain = sym => sym.replace(/^\^/, '');
  // 0 exact, 1 starts with it, 2 a later word starts with it, 9 no match
  const fit = (names, q) => Math.min(...names.map(n => {
    const v = n.toLowerCase(), at = v.indexOf(q);
    return v === q ? 0 : at === 0 ? 1 : at > 0 && /[\s&-]/.test(v[at - 1]) ? 2 : 9;
  }));
  const asked = new Map();
  const companies = q => {
    if (!asked.has(q)) asked.set(q, fetch('/api/ticker?q=' + encodeURIComponent(q), {cache:'no-cache'}).then(r => {if (!r.ok) throw 0; return r.json();}).then(j => j.matches || []).catch(() => {asked.delete(q); return null;}));
    return asked.get(q);
  };
  document.querySelectorAll('form.tkbox').forEach((form, k) => {
    const input = form.querySelector('input'), funds = form.hasAttribute('data-companies');
    const list = document.createElement('div'), say = document.createElement('p');
    list.id = 'tk-list-' + k; list.className = 'tk-list'; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Matching companies'); list.hidden = true;
    say.className = 'tk-say'; say.setAttribute('role', 'status');
    form.append(list, say);
    for (const [a, v] of [['role', 'combobox'], ['aria-expanded', 'false'], ['aria-controls', list.id], ['aria-autocomplete', 'list']]) input.setAttribute(a, v);
    let rows = [], pick = 0, seq = 0, wait, shown = null;
    const text = () => input.value.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 40);
    const go = sym => {location.href = form.getAttribute('action') + '?sym=' + encodeURIComponent(sym);};
    const close = () => {list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant');};
    const choose = n => {
      pick = (n + rows.length) % rows.length;
      [...list.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === pick)));
      list.children[pick].scrollIntoView({block: 'nearest'});
      input.setAttribute('aria-activedescendant', list.children[pick].id);
    };
    async function find() {
      const mine = ++seq, q = text();
      if (!q) {rows = []; shown = ''; say.textContent = ''; close(); return;}
      const known = funds ? [] : INDEXES.map(([sym, name]) => ({sym, name, note: 'Index or asset', score: fit([name, name.replace('&', ' and '), plain(sym)], q)})).filter(r => r.score < 9);
      const found = await companies(q);
      if (mine !== seq) return;
      rows = known.concat((found || []).map(m => ({sym: m.sym, name: tidy(m.name), note: m.exch || '', score: fit([m.sym, m.name], q)}))).sort((a, b) => a.score - b.score).slice(0, 6);
      shown = q;
      list.replaceChildren(...rows.map((r, i) => {
        const el = document.createElement('a'), sym = document.createElement('b'), name = document.createElement('span'), note = document.createElement('small');
        el.id = list.id + '-' + i; el.setAttribute('role', 'option'); el.tabIndex = -1;
        el.href = form.getAttribute('action') + '?sym=' + encodeURIComponent(r.sym);
        sym.textContent = plain(r.sym); name.textContent = r.name; note.textContent = r.note;
        el.append(sym, name, note);
        return el;
      }));
      say.textContent = rows.length ? '' : found ? 'No company matches “' + input.value.trim() + '”.' + (/^[a-z0-9.^=-]{1,12}$/.test(q) ? ' Press Enter to try it as a ticker.' : '') : 'Company lookup isn’t answering. Press Enter to open a ticker.';
      if (rows.length) {list.hidden = false; input.setAttribute('aria-expanded', 'true'); choose(0);} else close();
    }
    input.addEventListener('input', () => {clearTimeout(wait); seq++; wait = setTimeout(find, 120);});
    input.addEventListener('focus', () => {if (rows.length && shown === text()) {list.hidden = false; input.setAttribute('aria-expanded', 'true'); choose(pick);}});
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !list.hidden) {e.preventDefault(); close();}
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !list.hidden) {e.preventDefault(); choose(pick + (e.key === 'ArrowDown' ? 1 : -1));}
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      clearTimeout(wait);
      const q = text();
      if (!q) {input.focus(); return;}
      if (shown !== q) await find();
      if (rows.length) go(rows[pick].sym);
      else if (/^[a-z0-9.^=-]{1,12}$/.test(q)) go(q.toUpperCase().replace(/\./g, '-'));
    });
    list.addEventListener('pointermove', e => {const el = e.target.closest('a'); if (el && el.getAttribute('aria-selected') !== 'true') choose([...list.children].indexOf(el));});
    form.addEventListener('focusout', e => {if (!form.contains(e.relatedTarget)) setTimeout(() => {if (!form.contains(document.activeElement)) close();}, 120);});
    // Coming back with the Back button starts clean.
    addEventListener('pageshow', e => {if (e.persisted) {input.value = ''; rows = []; shown = ''; say.textContent = ''; close();}});
  });
})();
