// Game importance (Scores): for each NFL team the visitor follows, mark the game on screen that moves its division chances most.
window.pageExtra = c => {
  const S = c.state, hosts = [...document.querySelectorAll('[data-extra=stakes]')];
  for (const h of hosts) if (!h.quiet) { h.quiet = true; h.addEventListener('click', e => e.stopPropagation()); }
  const clubs = (S.follows || []).filter(f => f.lg === 'nfl').map(f => String(f.id)), model = S.models?.nfl;
  const cards = {};
  for (const h of hosts) { const id = h.closest('[data-game]')?.dataset.game; if (id) cards[id] = h; }
  const wanted = {};
  const races = c.races ||= {};
  if (model?.teams && !model.err && S.index) for (const id of clubs) {
    const g = NFLRace.group(S.index, id);
    if (!g) continue;
    const r = races[g.name];
    if (!r) {
      races[g.name] = { wait: true };
      NFLRace.load(g.teams, model.season).then(games => { races[g.name] = { ...NFLRace.build(g.teams, games, model), swing: {} }; window.pageExtra(c); }, () => { delete races[g.name]; });
      continue;
    }
    if (r.wait || !r.ok) continue;
    r.base ||= NFLRace.chances(r);
    let best = null;
    r.left.forEach((x, i) => {
      if (!cards[x.id]) return;
      const s = r.swing[i] ||= { x, h: NFLRace.chances(r, i, true), a: NFLRace.chances(r, i, false) };
      const gap = Math.abs(s.h[id] - s.a[id]);
      if (gap >= .005 && (!best || gap > best.gap)) best = { ...s, gap, id, team: g.teams.find(t => t.id === id), base: r.base[id] };
    });
    if (best) (wanted[best.x.id] ||= []).push(best);
  }
  for (const h of hosts) {
    const id = h.closest('[data-game]')?.dataset.game, list = wanted[id];
    if (!list) { Extra.clear(h); continue; }
    const bar = (abbr, v, base) => `<div class="o"><b>${Extra.esc(abbr)} win</b><div class="track" style="--base:${100 * base}%"><i style="width:${100 * v}%"></i></div><span class="num">${NFLRace.pct(v)}</span></div>`;
    Extra.root(h, id + list.map(b => b.id + b.gap.toFixed(4)).join(), `<style>
    :host{margin-top:4px}summary{font-size:var(--fs-sm,13px);color:var(--accent)}.o{display:grid;grid-template-columns:62px 1fr 48px;gap:8px;align-items:center;margin:8px 0;font-size:var(--fs-sm,13px)}
    .o>:last-child{text-align:right;font-weight:650}.track{height:10px;border-radius:6px;background:var(--hair);position:relative}.track i{display:block;height:100%;border-radius:6px;background:var(--accent)}
    .track:after{content:'' / '';position:absolute;left:var(--base);top:-3px;width:2px;height:16px;background:var(--ink)}</style>` + list.map(b => `<details><summary>Biggest game for the ${Extra.esc(b.team.short)}</summary>
    <p><b>${(100 * b.gap).toFixed(1)} points</b> of ${Extra.esc(b.team.abbr)}’s division chances ride on it.</p>${bar(b.x.aAbbr, b.a[b.id], b.base)}${bar(b.x.hAbbr, b.h[b.id], b.base)}
    <p class="sub">│ today, ${NFLRace.pct(b.base)}. House win chances, compared across the games shown. <a href="/sports/odds/">Try your own result</a></p></details>`).join(''));
  }
};
