// Season rewind (NFL team page): replay the division race week by week from the four teams' real results.
window.pageExtra = c => {
  teamSeason(c.rewind);
  const r = c.rewind, host = document.querySelector('[data-extra=rewind]');
  if (!host || !r || r.lg !== 'nfl' || !r.index || !r.season || host.asked === r.id) return;
  const g = NFLRace.group(r.index, r.id);
  if (!g) return;
  host.asked = r.id;
  const go = () => NFLRace.load(g.teams, r.season).then(games => show(games), () => { host.asked = ''; });
  new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); go(); } }, { rootMargin: '400px' }).observe(host.parentElement);
  function show(games) {
    const done = games.filter(x => x.done && x.week && x.hs != null && x.as != null), last = Math.max(0, ...done.map(x => x.week)), E = Extra.esc;
    if (last < 2) return;
    // for the newest week the order is the official one, tiebreakers included
    const official = r.order || [];
    const weeks = Array.from({ length: last }, (_, i) => {
      const t = Object.fromEntries(g.teams.map(x => [x.id, { id: x.id, abbr: x.abbr, name: x.name, w: 0, l: 0, t: 0, diff: 0, res: 'Bye', opp: '' }]));
      for (const x of done) if (x.week <= i + 1) for (const [id, a, b, opp] of [[x.h, x.hs, x.as, 'vs. ' + x.aAbbr], [x.a, x.as, x.hs, 'at ' + x.hAbbr]]) {
        const m = t[id]; if (!m) continue;
        m[a > b ? 'w' : a < b ? 'l' : 't']++; m.diff += a - b;
        if (x.week === i + 1) { m.res = (a > b ? 'W ' : a < b ? 'L ' : 'T ') + a + '–' + b; m.opp = opp; }
      }
      if (i + 1 === last) for (const x of games) if (!x.done && x.week === last) for (const id of [x.h, x.a]) if (t[id]?.res === 'Bye') t[id].res = 'To play';
      const list = Object.values(t), rate = m => (m.w + m.t / 2) / ((m.w + m.l + m.t) || 1);
      const same = i + 1 === last && official.length === list.length;
      list.sort((a, b) => same ? official.indexOf(a.id) - official.indexOf(b.id) : rate(b) - rate(a) || b.diff - a.diff || a.abbr.localeCompare(b.abbr));
      list.forEach((m, k) => { m.rank = k + 1; m.pct = rate(m); });
      return t;
    });
    const me = r.id, ord = ['', '1st', '2nd', '3rd', '4th'];
    const root = Extra.root(host, 'rw' + me + last, `<style>
    :host{margin-bottom:20px}.top{display:grid;grid-template-columns:auto 1fr;gap:28px;align-items:center;margin-top:12px}.big{font-size:52px;line-height:1.1;letter-spacing:-.05em;font-weight:650}
    svg{display:block;width:100%;height:132px;overflow:visible;cursor:crosshair;touch-action:pan-y}text{fill:var(--sub);font-size:12px}
    input{width:100%;margin:0;height:44px;accent-color:var(--accent);cursor:ew-resize}.plot{min-width:0;padding-left:30px}
    .line{display:grid;grid-template-columns:28px minmax(0,1fr) 56px 48px 72px;gap:8px;align-items:center;min-height:40px;border-top:1px solid var(--hair);text-align:right}.line>:first-child,.full,.abbr{text-align:left}.abbr{display:none}.line>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.line.me{color:var(--accent);font-weight:650}
    .set button{padding:0 14px}#wk{min-width:74px;text-align:center;align-self:center}@media(max-width:760px){.top{grid-template-columns:1fr;gap:8px}.big{font-size:40px}.now{display:flex;gap:12px;align-items:baseline;flex-wrap:wrap}.head{gap:8px}.set{width:100%;justify-content:space-between}.full{display:none}.abbr{display:block}}</style>
    <div class="row head"><h3>Season rewind</h3><div class="set"><button id="prev" aria-label="Previous week">←</button><b id="wk"></b><button id="next" aria-label="Next week">→</button><button id="play" class="go">Play</button></div></div>
    <div class="top"><div class="now" aria-live="polite"><div class="big" id="rank"></div><div class="sub" id="move"></div><b id="res"></b></div>
    <div class="plot"><svg aria-hidden="true"></svg><input type="range" min="1" max="${last}" aria-label="Week"></div></div><div id="rows"></div>
    <p class="sub" style="margin-top:8px">${E(g.name)} by win percentage, then point difference. The league’s own tiebreakers can differ until the newest week, which uses the official order.</p>`);
    if (!root) return;
    const $ = s => root.querySelector(s), svg = $('svg'), slide = $('input');
    let week = last, timer = null;
    function graph() {
      const W = svg.clientWidth, X = i => 6 + (W - 12) * i / (last - 1), Y = k => 12 + 108 * (k - 1) / (g.teams.length - 1);
      if (!W) return;
      const at = weeks.map((t, i) => [X(i), Y(t[me].rank)]), path = l => l.map((p, i) => (i ? 'L' : 'M') + p).join('');
      svg.innerHTML = g.teams.map((_, k) => `<text x="-30" y="${Y(k + 1) + 4}">${ord[k + 1]}</text><path d="M0 ${Y(k + 1)}H${W}" stroke="var(--hair)"/>`).join('') +
        `<path d="${path(at)}" fill="none" stroke="var(--edge)" stroke-width="2" opacity=".6"/><path d="${path(at.slice(0, week))}" fill="none" stroke="var(--accent)" stroke-width="3.5" stroke-linejoin="round"/>` +
        at.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === week - 1 ? 7 : 3}" fill="${i === week - 1 ? 'var(--paper)' : i < week ? 'var(--accent)' : 'var(--edge)'}" stroke="var(--accent)" stroke-width="${i === week - 1 ? 3 : 0}"/>`).join('');
    }
    function draw() {
      const t = weeks[week - 1][me], up = week > 1 ? weeks[week - 2][me].rank - t.rank : 0, rows = $('#rows'), old = {};
      $('#wk').textContent = 'Week ' + week; slide.value = week; slide.setAttribute('aria-valuetext', 'Week ' + week + ', ' + ord[t.rank]);
      $('#prev').disabled = week === 1; $('#next').disabled = week === last;
      $('#rank').textContent = ord[t.rank]; $('#move').textContent = week === 1 ? 'Opening week' : up ? (up > 0 ? '↑ Up ' : '↓ Down ') + Math.abs(up) + (Math.abs(up) > 1 ? ' places' : ' place') : 'No change';
      $('#res').textContent = t.res + (t.opp ? ' ' + t.opp : '');
      for (const b of rows.children) old[b.dataset.id] = b.offsetTop;
      rows.hidden = week === last;   // the official table just below already shows this week
      for (const m of Object.values(weeks[week - 1]).sort((a, b) => a.rank - b.rank)) {
        const b = rows.querySelector(`[data-id="${m.id}"]`) || document.createElement('div');
        b.dataset.id = m.id; b.className = 'line num' + (m.id === me ? ' me' : '');
        b.innerHTML = `<span>${m.rank}</span><span class="full">${E(m.name)}</span><span class="abbr">${E(m.abbr)}</span><span>${m.w}–${m.l}${m.t ? '–' + m.t : ''}</span><span>${m.diff > 0 ? '+' : m.diff < 0 ? '−' : ''}${Math.abs(m.diff)}</span><span>${m.res}</span>`;
        rows.append(b);
      }
      if (!Extra.calm()) for (const b of rows.children) if (old[b.dataset.id] != null && old[b.dataset.id] !== b.offsetTop) b.animate([{ transform: `translateY(${old[b.dataset.id] - b.offsetTop}px)` }, { transform: 'none' }], { duration: 330, easing: 'ease-out' });
      graph();
    }
    const stop = () => { clearInterval(timer); timer = null; $('#play').textContent = 'Play'; };
    const seek = n => { stop(); week = Math.max(1, Math.min(last, n)); draw(); };
    slide.oninput = () => seek(+slide.value); $('#prev').onclick = () => seek(week - 1); $('#next').onclick = () => seek(week + 1);
    $('#play').onclick = () => { if (timer) return stop(); if (week === last) week = 1; draw(); $('#play').textContent = 'Pause'; timer = setInterval(() => { if (!host.isConnected) return stop(); week++; draw(); if (week === last) stop(); }, 1100); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
    const point = e => seek(1 + Math.round((e.clientX - svg.getBoundingClientRect().left - 6) * (last - 1) / (svg.clientWidth - 12)));
    svg.onpointerdown = e => { svg.setPointerCapture(e.pointerId); point(e); }; svg.onpointermove = e => { if (svg.hasPointerCapture(e.pointerId)) point(e); };
    new ResizeObserver(graph).observe(svg); draw();
  }
};

function teamSeason(r){
 const host=document.querySelector('[data-extra=season]');
 if(!host||!r)return;
 if(!r.games?.length){Extra.clear(host);return}
 const games=r.games, n=games.length;
 const margins=games.map(g=>Number(g.me.score)-Number(g.opp.score));
 const peak=Math.max(1,...margins.map(Math.abs));
 const tone=document.documentElement.dataset.home==='dark'?'color-mix(in srgb,'+Extra.paint(r.color)+' 54%,white)':Extra.paint(r.color);
 const root=Extra.root(host,JSON.stringify([r.id,r.color,margins,games.at(-1).start]),`<style>
 :host{--team:${tone};--win:color-mix(in srgb,var(--team) 85%,var(--ink))}
 .row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
 .caption{font-size:14px;color:var(--sub)}
 .strip{position:relative;display:flex;align-items:center;height:108px;margin:10px 0;background:linear-gradient(transparent calc(50% - .5px),var(--edge) 50%,transparent calc(50% + .5px))}
 .slot{position:relative;height:100%;flex:1;min-width:0}
 i{position:absolute;left:12%;width:76%;background:var(--win);bottom:50%;border-radius:3px 3px 0 0}
 .loss{top:50%;bottom:auto;background:repeating-linear-gradient(135deg,var(--sub) 0 2px,transparent 2px 4px);border-radius:0 0 3px 3px}
 .active{background:color-mix(in srgb,var(--ink) 10%,transparent);outline:1px solid var(--edge);border-radius:4px}
 input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;cursor:ew-resize}
 .strip:focus-within{outline:2px solid var(--accent);outline-offset:4px}
 a{font-weight:650;text-decoration:none;color:var(--ink)}
 @media(prefers-reduced-motion:no-preference){.animate i{animation:grow .44s ease-out both;transform-origin:bottom}.animate .loss{transform-origin:top}@keyframes grow{from{transform:scaleY(0)}}}
 @media(max-width:640px){h2{font-size:18px}.row{font-size:14px}}
 </style><div class="row"><h2>Season margins</h2><a></a></div>
 <div class="strip ${NSKN.motion.paused()?'':'animate'}">${margins.map(v=>`<div class="slot"><i class="${v<0?'loss':''}" style="height:${Math.max(2,Math.abs(v)/peak*46)}%"></i></div>`).join('')}<input type="range" min="0" max="${n-1}" value="${n-1}" aria-label="Explore completed games"></div>
 <div class="row caption"><span></span><span>Wins above · Losses below</span></div>`);
 if(!root)return;
 const slider=root.querySelector('input'), slots=root.querySelectorAll('.slot'), link=root.querySelector('a');
 let last;
 function select(i){
  if(last===i)return;
  slots[last]?.classList.remove('active');slots[i].classList.add('active');last=i;
  const g=games[i],v=margins[i];
  link.textContent=SD.gameDay(g.start)+' · '+(g.neutral?'vs ':g.home?'vs ':'at ')+(g.opp.abbr||g.opp.name)+' · '+(v>0?'W ':v<0?'L ':'T ')+g.me.score+'–'+g.opp.score+(g.href?' ↗':'');
  if(g.href)link.href=g.href.replace('Game.dc.html?', '/sports/game/?');else link.removeAttribute('href');
  root.querySelector('.caption span').textContent='Game '+(i+1)+' of '+n+' · '+(v===0?'Even':(v>0?'+':'−')+Math.abs(v));
  slider.value=i;slider.setAttribute('aria-valuetext',link.textContent)
 }
 slider.oninput=()=>select(+slider.value);
 slider.onpointermove=e=>{if(e.pointerType==='mouse'&&!e.buttons)select(Math.min(n-1,Math.max(0,Math.floor(e.offsetX*n/slider.clientWidth))))};
 select(n-1)
}
