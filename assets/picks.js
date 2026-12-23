// Beat the model (Game page): pick a winner before the start; after the final, you and the house model are graded on the same games.
// Picks stay in this browser.
window.pageExtra = c => {
  const d = c.pickData, host = document.querySelector('[data-extra=pick]');
  if (!host || !d) return;
  const KEY = 'nskn.picks.v1', id = d.lg + ':' + d.id, g = d.g;
  let picks = {};
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && typeof v === 'object' && !Array.isArray(v)) picks = v; } catch {}
  const save = () => { try { const k = Object.keys(picks).sort((a, b) => picks[a].start < picks[b].start ? 1 : -1).slice(300); k.forEach(x => delete picks[x]); localStorage.setItem(KEY, JSON.stringify(picks)); return true; } catch { return false; } };
  const mine = picks[id], pre = g.state === 'pre' && (g.tbd || !(Date.parse(g.start) <= Date.now())), hs = Number(d.H.score), as = Number(d.A.score);
  if (mine && d.frozen && d.p) mine.p = d.p.pHome;
  if (mine && g.done && Number.isFinite(hs) && Number.isFinite(as) && !mine.won) { mine.won = hs > as ? 'h' : as > hs ? 'a' : 't'; save(); }
  // a pick nobody made cannot be graded, and a game the model does not rate has nothing to beat
  if (!d.A.id || !d.H.id || (!mine && (!pre || !d.ok || !d.p))) return Extra.clear(host);
  // grade earlier picks from the public track record
  if (!c.pickCheck && Object.values(picks).some(x => !x.won && x.id !== d.id)) {
    c.pickCheck = true;
    SD.data('track/summary.json').then(s => {
      let n = 0;
      for (const x of Object.values(picks)) if (!x.won) {
        const r = (s.leagues[x.lg]?.recent || []).find(r => String(r.id) === x.id);
        if (r && Number.isFinite(r.hs) && Number.isFinite(r.as)) { x.won = r.hs > r.as ? 'h' : r.as > r.hs ? 'a' : 't'; x.p = r.p; n++; }
      }
      if (n && save()) { host.extraKey = ''; window.pageExtra(c); }
    }, () => {});
  }
  const side = x => x.p >= .5 ? 'h' : 'a', graded = Object.values(picks).filter(x => x.won && x.won !== 't');
  const you = graded.filter(x => x.pick === x.won).length, house = graded.filter(x => side(x) === x.won).length;
  const record = graded.length ? `You ${you}–${graded.length - you} · House model ${house}–${graded.length - house}` : 'Your record starts with this one';
  const state = mine ? (mine.won ? 'done' : pre ? 'set' : 'live') : 'open', T = { a: d.A, h: d.H }, E = Extra.esc;
  const nick = k => T[k].short || T[k].abbr || T[k].name;
  const root = Extra.root(host, [id, state, mine?.pick, mine?.p, graded.length, hs, as].join(), `<style>
  section{border-top:1px solid var(--edge);padding:16px 0 20px}.field{display:grid;grid-template-columns:1fr 1fr;border-radius:16px;overflow:hidden;position:relative;margin-top:12px}
  .field button{border:0;border-radius:0;min-height:168px;padding:20px 12px;color:#fff;background:linear-gradient(125deg,#0000,#0004),var(--team);display:grid;justify-items:center;align-content:center;gap:4px;position:relative;overflow:hidden;isolation:isolate;opacity:1}
  .field button:hover:enabled{color:#fff;background:linear-gradient(125deg,#0002,#0005),var(--team)}.field button:focus-visible{outline:3px solid #fff;outline-offset:-7px}
  .field button:before{content:attr(data-code) / '';position:absolute;font-size:clamp(96px,15vw,190px);line-height:1;font-weight:900;letter-spacing:-.08em;transform:skew(-10deg);color:transparent;-webkit-text-stroke:1.5px #ffffff2e;z-index:-1;transition:transform .35s}
  .field button:hover:enabled:before{transform:skew(-10deg) scale(1.1)}.field strong{font-size:clamp(22px,3.4vw,38px);line-height:1.1;letter-spacing:-.04em}
  .field em{font-style:normal;border:1px solid #fff;border-radius:999px;padding:4px 12px;margin-top:8px;font-size:14px;white-space:nowrap}.field .mine em{background:#fff;color:var(--team)}
  .vs{position:absolute;left:50%;top:36%;transform:translate(-50%,-50%);background:var(--paper);color:var(--ink);border-radius:50%;width:36px;height:36px;display:grid;place-items:center;font-weight:800;font-size:13px;pointer-events:none}
  .say{margin-top:12px}.meter{display:flex;height:12px;border-radius:8px;overflow:hidden;margin:8px 0;animation:in .55s ease-out}.meter i{box-shadow:inset 0 0 0 1px var(--edge)}.meter i+i{border-left:3px solid var(--paper)}
  @keyframes in{from{clip-path:inset(0 50%)}to{clip-path:inset(0)}}@media(prefers-reduced-motion:reduce){.meter{animation:none}.field button:before{transition:none}}
  @media(max-width:760px){.field button{min-height:132px;padding:14px 8px}}</style>
  <section aria-label="Beat the model"><div class="row"><h2>Beat the model</h2><b class="num sub">${record}</b></div>
  <div class="field">${['a', 'h'].map(k => `<button data-k="${k}" data-code="${E(T[k].abbr)}" class="${mine?.pick === k ? 'mine' : ''}" style="--team:${d.paint[k]}" ${state === 'open' ? '' : 'disabled'}><strong>${E(nick(k))}</strong><em>${state === 'open' ? 'Pick ' + E(T[k].abbr) : mine.pick === k ? (side(mine) === k ? 'You + the model' : 'Your pick') : side(mine) === k ? 'Model’s pick' : k === 'a' ? 'Away' : 'Home'}</em></button>`).join('')}<span class="vs" aria-hidden="true">VS</span></div>
  <div class="say" role="status"></div></section>`);
  if (!root) return;
  const say = root.querySelector('.say');
  if (state === 'open') say.innerHTML = '<p>Who wins? Pick before the start and see whether the house model agrees.</p>';
  else {
    const m = side(mine), pc = Math.round(100 * (m === 'h' ? mine.p : 1 - mine.p)), hp = 100 * mine.p;
    const line = state === 'done' ? (mine.won === 't' ? 'It ended in a tie, so nobody scores.' : mine.pick === m ? (m === mine.won ? 'You both got it right.' : 'You both missed this one.') : mine.pick === mine.won ? 'You beat the model.' : 'The model won this one.') : mine.pick === m ? 'You and the model agree.' : 'You’re going against the model.';
    say.innerHTML = `<div class="row"><p><b>${line}</b> The house model ${state === 'done' ? 'had' : 'has'} ${E(nick(m))} at ${pc}%.</p>${state === 'set' ? '<button id="undo">Change pick</button>' : ''}</div><div class="meter" aria-hidden="true"><i style="width:${100 - hp}%;background:${d.paint.a}"></i><i style="width:${hp}%;background:${d.paint.h}"></i></div><p class="sub">${state === 'done' ? 'Final. ' : state === 'live' ? 'Locked. Come back after the final. ' : 'Come back after the final to see who was right. '}Picks stay in this browser.</p>`;
  }
  const redraw = k => { window.pageExtra(c); host.shadowRoot.querySelector(k)?.focus({ preventScroll: true }); };
  root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
    if (!g.tbd && Date.parse(g.start) <= Date.now()) return c.load();
    picks[id] = { lg: d.lg, id: d.id, pick: b.dataset.k, p: d.p.pHome, start: g.start };
    if (save()) redraw('#undo'); else say.textContent = 'This browser is not letting the site save picks.';
  });
  const undo = root.querySelector('#undo');
  if (undo) undo.onclick = () => { delete picks[id]; save(); redraw('[data-k]'); };
};
