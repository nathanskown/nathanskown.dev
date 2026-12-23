// Head-to-head reveal (Matchup simulator): the two teams meet, then the projection lands.
window.pageExtra = c => {
  const d = c.duel, host = document.querySelector('[data-extra=sim]');
  if (!host || !d) return;
  if (!d.ok) return Extra.clear(host);
  const E = Extra.esc, A = d.idx[d.a] || {}, H = d.idx[d.h] || {}, run = !!d.run, p = d.p;
  let ca = Extra.paint(A.color), ch = Extra.paint(H.color);
  if (Extra.apart(ca, ch) < 160) { ca = '#126878'; ch = '#913c21'; }
  const badge = (t, k) => `<div class="club" id="${k}"><svg viewBox="0 0 160 150" aria-hidden="true"><path d="M10 22L80 5 150 22V74Q148 115 80 144Q12 115 10 74Z" stroke="#fff" stroke-width="5" fill="${k === 'l' ? ca : ch}"/><path d="M20 30L80 16 140 30V74Q138 108 80 133Q22 108 20 74Z" stroke="#fff" stroke-width="2" fill="#0003"/><path d="M43 40H117M50 102H110" stroke="#fff" stroke-width="4"/><text x="80" y="88" text-anchor="middle" fill="#fff" font-size="${(t.abbr || '').length > 3 ? 36 : 48}" font-weight="900" letter-spacing="-2">${E(t.abbr)}</text></svg><b>${E(t.nick || t.short)}</b></div>`;
  const pa = (100 * p.pAway).toFixed(1), fav = p.margin >= 0 ? H : A, venue = d.neutral ? 'Neutral site' : (H.abbr || '') + ' at home';
  const lines = /^n(fl|caaf)$/.test(d.lg) ? 'repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),#ffffff26 calc(10% - 1px) 10%),' : '';
  const root = Extra.root(host, [d.lg, d.a, d.h, d.neutral, run, pa].join(), `<style>
  :host{margin-top:16px}.card{border-radius:16px;overflow:hidden;border:1px solid var(--edge)}
  .arena{height:240px;display:flex;align-items:center;justify-content:space-around;position:relative;color:#fff;background:${lines}linear-gradient(105deg,${ca} 49.7%,#fff 49.8% 50.2%,${ch} 50.3%)}
  .club{width:40%;text-align:center}.club svg{width:140px;max-width:100%;filter:drop-shadow(0 6px 5px #0003)}.club b{display:block;font-size:20px;letter-spacing:-.03em}
  .vs{position:absolute;background:var(--paper);color:var(--ink);border-radius:50%;width:46px;height:46px;display:grid;place-items:center;font-weight:800}
  .meter{height:14px;background:${ch}}.meter i{display:block;height:100%;background:${ca};border-right:3px solid var(--paper);width:${run ? pa : 50}%}
  .sum{min-height:100px;padding:12px 5%;display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:center}.sum strong{font-size:clamp(26px,4vw,46px);letter-spacing:-.05em}.sum b{font-size:18px;display:block}.sum.wait{justify-content:center}
  .row{margin-top:12px}@media(max-width:760px){.arena{height:188px}.club svg{width:104px}.club b{font-size:16px}.go{width:100%}}</style>
  <div class="card"><div class="arena">${badge(A, 'l')}<span class="vs" aria-hidden="true">VS</span>${badge(H, 'r')}</div><div class="meter" aria-hidden="true"><i></i></div>
  <div class="sum num${run ? '' : ' wait'}" role="status">${run ? `<strong>${pa}%</strong><div><b>${Math.abs(p.margin) < .05 ? 'Even matchup' : E(fav.abbr) + ' by ' + Math.abs(p.margin).toFixed(1)}</b><span class="sub">Win chance · ${E(venue)}</span></div><strong>${(100 - pa).toFixed(1)}%</strong>` : `<div><b>${E(A.short)} at ${E(H.short)}</b><span class="sub">${E(venue)} · ready to project</span></div>`}</div></div>
  <div class="row"><span class="sub">House model. A what-if, so no lineup or rest adjustments.</span><button class="go">${run ? 'Replay the matchup' : 'Run the matchup'}</button></div>`);
  if (!root) return;
  const $ = s => root.querySelector(s);
  function play() {
    if (Extra.calm()) return;
    for (const [s, dir] of [['#l', -1], ['#r', 1]]) $(s).animate([{ transform: `translateX(${dir * 45}%) scale(.7)`, opacity: .3 }, { transform: `translateX(${-dir * 18}%) scale(1.08)`, offset: .59 }, { transform: 'none', opacity: 1 }], { duration: 920, easing: 'ease-in-out' });
    $('.vs').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { delay: 380, duration: 400 });
    $('.meter i').animate([{ width: '50%' }, { width: pa + '%' }], { delay: 530, duration: 650, fill: 'backwards', easing: 'ease-out' });
    $('.sum').animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { delay: 720, duration: 420, fill: 'backwards' });
  }
  $('.go').onclick = () => { if (run) return play(); c.duelPlay = true; c.setState({ simRun: d.a + '|' + d.h }); };
  if (run && c.duelPlay) { c.duelPlay = false; play(); $('.go').focus({ preventScroll: true }); }
};
