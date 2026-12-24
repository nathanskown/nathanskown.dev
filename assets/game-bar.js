// One small bar above each arcade game's own artwork: back to Games, how to play, records.
// Read only. It shows what a game already saves in this browser, each game on its own, and never writes to a save.
(() => {
  const main = document.querySelector('main'), hero = document.querySelector('.mx-hero,.zt-scene');
  if (!main || !hero || !document.documentElement.classList.contains('modern')) return;
  const tower = hero.classList.contains('zt-scene'), game = tower ? 'tower' : document.querySelector('#playBtn') ? 'track' : 'artist';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const obj = v => v && typeof v === 'object' ? v : {}, num = v => typeof v === 'number' && isFinite(v) && v > 0 ? v : 0, say = v => Math.round(v).toLocaleString('en-US');
  const read = k => { try { return obj(JSON.parse(localStorage.getItem(k))); } catch { return {}; } };
  const day = k => { const d = new Date(k + 'T12:00:00'); return isNaN(d) ? k : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
  const recent = (days, show) => Object.keys(days).filter(k => /^\d{4}-\d\d-\d\d$/.test(k)).sort().reverse().slice(0, 7).map(k => [day(k), show(days[k])]).filter(r => r[1]);

  function records() {
    if (tower) {
      const m = read('zombieTower.meta.v1'), won = num(m.wins);
      return { facts: [['Highest floor', num(m.best) && 'Floor ' + say(m.best)], ['Tower cleared', won && say(won) + (won === 1 ? ' time' : ' times')], ['Longest streak', num(m.streak) && say(m.streak)], ['Most zombies in a climb', num(m.kills) && say(m.kills)], ['Best daily', num(m.dailyBest) && say(m.dailyBest)]],
        past: recent(obj(m.daily), v => num(obj(v).score) && say(v.score)), title: 'Latest daily climbs', more: 'Boss times are under Records on the title screen.' };
    }
    const g = obj(read('nskn.music.v1')[game]), days = { ...obj(g.history) };
    if (g.dailyKey) days[g.dailyKey] = [g.dailyScore, g.dailyMax];
    return { facts: [['Best round', num(g.bestMax) && g.best + ' / ' + g.bestMax], ['Rounds played', num(g.plays) && say(g.plays)]], past: recent(days, v => Array.isArray(v) && num(v[1]) && v[0] + ' / ' + v[1]), title: 'Latest daily results', more: '' };
  }

  const bar = el('div', 'game-bar'), back = el('a', 'gb-back'), panel = el('div', 'gb-panel');
  back.href = '/music/'; panel.id = 'gbPanel'; panel.hidden = true; panel.setAttribute('role', 'region');
  back.setAttribute('aria-label', 'Back to Games');
  back.append(el('span', '', '←'), el('span', 'gb-long', 'Back to Games'), el('span', 'gb-short', 'Games'));
  const make = {
    'How to play'() {
      const list = el('ul');
      const from = tower ? [...document.querySelectorAll('.zt-list li')].slice(0, 3) : [...document.querySelectorAll('.rules .hint')];
      for (const f of from) { const li = el('li'); li.append(...[...f.childNodes].map(n => n.cloneNode(true))); list.append(li); }
      panel.append(list);
    },
    Records() {
      const r = records(), facts = r.facts.filter(f => f[1]);
      if (!facts.length && !r.past.length) return panel.append(el('p', '', 'Nothing saved yet. Your records will show here after you play, and stay in this browser.'));
      const dl = el('dl');
      for (const [k, v] of facts) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', String(v))); dl.append(d); }
      panel.append(dl);
      if (r.past.length) {
        const ol = el('ol');
        for (const [k, v] of r.past) { const li = el('li'); li.append(el('span', '', k), el('b', '', v)); ol.append(li); }
        panel.append(el('h2', '', r.title), ol);
      }
      panel.append(el('p', '', ('Saved in this browser only. ' + r.more).trim()));
    }
  };
  const buttons = Object.keys(make).map(name => {
    const b = el('button', '', name);
    b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'gbPanel');
    b.onclick = () => open(b.getAttribute('aria-expanded') === 'true' ? null : b);
    return b;
  });
  function open(b) {
    for (const x of buttons) x.setAttribute('aria-expanded', String(x === b));
    panel.replaceChildren(); panel.hidden = !b;
    if (b) { panel.setAttribute('aria-label', b.textContent); make[b.textContent](); }
  }
  bar.append(back, ...buttons);
  hero.before(bar, panel);
  addEventListener('keydown', e => { const on = buttons.find(b => b.getAttribute('aria-expanded') === 'true'); if (e.key === 'Escape' && on) { open(null); on.focus(); } });

  // Zombie Tower: say when a climb is saved. The game's own title screen is where it continues.
  if (tower) {
    const saved = () => {
      const floor = [read('zombieTower.resume.v1'), read('zombieTower.checkpoint.v1')].map(r => num(r.floor)).find(f => f > 1 && f <= 50);
      note.hidden = !floor; note.textContent = floor ? 'Climb saved at floor ' + floor + '. Pick Continue on the title screen.' : '';
    };
    const note = el('p', 'gb-saved'); document.querySelector('.zt-play').closest('p').after(note);
    addEventListener('pageshow', saved); saved();
  }
})();
