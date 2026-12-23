// Ownership explorer (IR view): a time machine over the quarters on file, the holders as a constellation, and where the shares moved.
// Everything comes from the same 13F file as the rest of the page.
window.pageExtra = c => {
  const O = c.state.O, host = document.querySelector('[data-extra=ir]');
  if (!host || !O?.trend?.length) return;
  const E = Extra.esc, ok = (v, hi = 120) => typeof v === 'number' && isFinite(v) && v >= 0 && v <= hi;
  const idx = Object.fromEntries((O.passive?.trend || []).map(t => [t.p, t.pct]));
  const T = O.trend.filter(t => ok(t.inst) && ok(t.holders, 1e6)), top = (O.top25 || []).filter(h => ok(h.pct, 100)), F2 = O.flows;
  const hasFlow = F2 && isFinite(F2.index) && isFinite(F2.active);
  if (T.length < 2) return Extra.clear(host);
  const q = p => 'Q' + Math.ceil(+p.slice(5, 7) / 3) + ' ' + p.slice(0, 4), sh = v => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(v);
  const sg = v => (v < 0 ? '−' : v > 0 ? '+' : '') + sh(Math.abs(v)), n = v => v.toLocaleString('en-US'), cls = v => v < 0 ? 'dn' : v > 0 ? 'up' : '';
  const styles = [...new Set(top.map(h => h.style || 'Other'))], tint = ['#1f9f8b', '#6d78e0', '#d17e36', '#c2559a', '#4a8fc4', '#8f7a48', '#b06a4b', '#66933c'];
  const dot = h => tint[styles.indexOf(h.style || 'Other') % tint.length];
  const root = Extra.root(host, O.sym + O.period + O.updated, `<style>
  :host{margin-bottom:24px}section{border-top:1px solid var(--edge);padding-top:16px}.head{margin-bottom:16px}
  .two{display:grid;grid-template-columns:1.8fr 1fr;gap:36px;align-items:center}.two>*{min-width:0}svg{display:block;width:100%;overflow:visible}svg text{fill:var(--ink);font-family:inherit}
  .big{font-size:clamp(38px,4.4vw,56px);line-height:1.1;letter-spacing:-.05em;font-weight:650}#line{height:190px;cursor:crosshair;touch-action:pan-y}
  input{width:100%;height:44px;margin:0;accent-color:var(--accent)}.squares{display:grid;grid-template-columns:repeat(20,1fr);gap:3px;margin:12px 0}.squares i{aspect-ratio:1;border-radius:2px}
  .key{display:grid;grid-template-columns:14px 1fr auto;gap:8px;align-items:center;padding:4px 0}.key i,.k i{width:12px;height:12px;border-radius:3px;background:var(--c);display:inline-block}
  .stars{max-height:420px}.stars g{cursor:pointer;outline:none}.stars .halo{fill:none;opacity:0;stroke-width:2}.stars g[aria-pressed=true] .halo,.stars g:hover .halo{opacity:1}.stars g:focus-visible .halo{opacity:1;stroke:var(--ink)}
  .k{display:flex;gap:4px 16px;flex-wrap:wrap;margin-top:12px}.k span{display:inline-flex;gap:6px;align-items:center}.kv{display:flex;justify-content:space-between;gap:12px;border-top:1px solid var(--hair);padding:8px 0}
  .firm{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:6px 0}.firm i{grid-column:1/-1;height:5px;border-radius:4px;background:currentColor}h3.s{font-size:var(--fs-md,15px);margin-top:12px}h3.s:first-of-type{margin-top:0}
  @media(max-width:760px){.two{grid-template-columns:1fr;gap:20px}#line{height:150px}.tabs{display:grid;grid-template-columns:repeat(3,1fr);width:100%;gap:6px}.tabs button{padding:4px 6px;font-size:13px;line-height:1.2}}</style>
  <section aria-label="Ownership explorer"><div class="row head"><h2>Explore the ownership</h2><div class="set tabs" role="group" aria-label="View"><button data-v="time">Time machine</button>${top.length > 4 ? '<button data-v="stars">Constellation</button>' : ''}${hasFlow ? '<button data-v="money">Follow the money</button>' : ''}</div></div><div id="view"></div></section>`);
  if (!root) return;
  const $ = s => root.querySelector(s), view = $('#view');
  let timer = null, watch = null, at = T.length - 1, metric = 'inst';
  const share=document.createElement('button');
  share.textContent='Share ownership trend';
  share.onclick=()=>{
   const values=T.slice(0,at+1);
   shareGraphic(share,{title:O.sym+' · '+(metric==='inst'?'Institutional ownership':'Reporting holders'),value:metric==='inst'?T[at].inst.toFixed(1)+'%':n(T[at].holders),caption:'Quarter ended '+T[at].p,source:'SEC Form 13F · NSKN',points:values.map(t=>t[metric]),labels:[q(values[0].p),q(T[at].p)]})
  };
  const stop = () => { clearInterval(timer); timer = null; const b = $('#play'); if (b) b.textContent = 'Play'; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  function time() {
    view.innerHTML = `<div class="row"><div class="set" role="group" aria-label="Measure"><button data-m="inst">Ownership</button><button data-m="holders">Holders</button></div><div class="set"><button id="prev" aria-label="Previous quarter">←</button><button id="next" aria-label="Next quarter">→</button><button id="play" class="go">Play</button></div></div>
    <div class="two" style="margin-top:12px"><div><div aria-live="polite"><div class="sub" id="lab"></div><div class="big num" id="tot"></div><b id="chg"></b></div><svg id="line" aria-hidden="true"></svg><input type="range" min="0" max="${T.length - 1}" aria-label="Quarter"></div>
    <div id="who"><h3 class="s">Who holds the shares?</h3><div class="squares" aria-hidden="true"></div><div id="keys"></div><p class="sub">Each square is 1% of shares outstanding. Shares outside 13F filings include individuals, insiders and small funds.</p></div></div>`;
    const svg = $('#line'), slide = $('input');
    const X = i => 44 + (svg.clientWidth - 56) * i / (T.length - 1);
    function graph() {
      const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
      const v = T.map(t => t[metric]), gap = Math.max(...v) - Math.min(...v) || 1, lo = Math.max(0, Math.min(...v) - gap * .2), hi = Math.max(...v) + gap * .2, Y = y => H - 8 - (H - 20) * (y - lo) / (hi - lo);
      const pts = v.map((y, i) => X(i) + ',' + Y(y));
      svg.innerHTML = [0, .5, 1].map(f => { const y = lo + f * (hi - lo); return `<path d="M44 ${Y(y)}H${W}" stroke="var(--hair)"/><text x="0" y="${Y(y) + 4}" font-size="12" style="fill:var(--sub)">${metric === 'inst' ? y.toFixed(1) + '%' : n(Math.round(y))}</text>`; }).join('') +
        `<polyline points="${pts.join(' ')}" fill="none" stroke="var(--edge)" stroke-width="2" stroke-dasharray="4 5"/><polyline points="${pts.slice(0, at + 1).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round"/>` +
        v.map((y, i) => `<circle cx="${X(i)}" cy="${Y(y)}" r="${i === at ? 8 : 4}" fill="${i <= at ? 'var(--accent)' : 'var(--edge)'}" stroke="var(--paper)" stroke-width="2"/>`).join('');
    }
    view.append(share);
    function draw() {
      const t = T[at], b = T[at - 1], d = b ? t[metric] - b[metric] : 0, pas = idx[t.p];
      root.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === metric));
      $('#prev').disabled = !at; $('#next').disabled = at === T.length - 1; slide.value = at; slide.setAttribute('aria-valuetext', q(t.p));
      $('#lab').textContent = q(t.p) + (metric === 'inst' ? ' · institutions’ share of the company' : ' · institutions reporting a position');
      $('#tot').textContent = metric === 'inst' ? t.inst.toFixed(1) + '%' : n(t.holders);
      $('#chg').textContent = !b ? 'First quarter on file' : (d < 0 ? '↓ ' : d > 0 ? '↑ ' : '') + (metric === 'inst' ? Math.abs(d).toFixed(1) + ' points' : n(Math.abs(d)) + ' holders') + ' vs. ' + q(b.p);
      $('#chg').className = cls(d);
      const split = ok(pas, 100) && pas <= t.inst && t.inst <= 100, parts = split ? [['Index funds', pas, 'var(--accent)'], ['Other institutions', t.inst - pas, 'var(--mid)'], ['Outside 13F filings', 100 - t.inst, 'var(--hair)']] : [];
      $('#who').hidden = !split;
      if (split) {
        const a = parts[0][1], e = t.inst;
        $('.squares').innerHTML = Array.from({ length: 100 }, (_, i) => `<i style="background:${i + .5 < a ? parts[0][2] : i + .5 < e ? parts[1][2] : parts[2][2]}"></i>`).join('');
        $('#keys').innerHTML = parts.map(([k, v, col]) => `<div class="key"><i style="--c:${col}"></i><span>${k}</span><b class="num">${v.toFixed(1)}%</b></div>`).join('');
      }
      graph();
    }
    const seek = i => { stop(); at = Math.max(0, Math.min(T.length - 1, i)); draw(); };
    root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { metric = b.dataset.m; draw(); });
    slide.oninput = () => seek(+slide.value); $('#prev').onclick = () => seek(at - 1); $('#next').onclick = () => seek(at + 1);
    $('#play').onclick = () => { if (timer) return stop(); if (at === T.length - 1) at = 0; draw(); $('#play').textContent = 'Pause'; timer = setInterval(() => { if (!host.isConnected || !$('#play')) return stop(); at++; draw(); if (at === T.length - 1) stop(); }, 1500); };
    const point = e => { const i = Math.round((e.clientX - svg.getBoundingClientRect().left - 44) * (T.length - 1) / (svg.clientWidth - 56)); if (i !== at) seek(i); };
    svg.onpointerdown = e => { svg.setPointerCapture(e.pointerId); point(e); }; svg.onpointermove = e => { if (svg.hasPointerCapture(e.pointerId)) point(e); };
    watch = new ResizeObserver(graph); watch.observe(svg); draw();
  }

  function stars() {
    const pos = top.map((h, i) => { const [s, k, r] = i < 4 ? [0, Math.min(4, top.length), 74] : i < 12 ? [4, Math.min(8, top.length - 4), 119] : [12, top.length - 12, 160], a = (i - s) * 2 * Math.PI / k + (s === 4 ? .38 : 0); return { x: 300 - 1.64 * r * Math.cos(a), y: 180 - r * Math.sin(a), r: 6 + 3 * Math.sqrt(h.pct) }; });
    view.innerHTML = `<div class="two"><div><svg class="stars" viewBox="0 0 600 372" role="group" aria-label="Largest holders, biggest stakes closest to the center">${[74, 119, 160].map(r => `<ellipse cx="300" cy="180" rx="${r * 1.64}" ry="${r}" fill="none" stroke="var(--edge)" opacity=".5" stroke-dasharray="3 5"/>`).join('')}
    <circle cx="300" cy="180" r="37" fill="var(--ink)"/><text x="300" y="186" text-anchor="middle" font-weight="700" font-size="17" style="fill:var(--paper)">${E(O.sym)}</text>
    ${pos.map((p, i) => `<g transform="translate(${p.x} ${p.y})" role="button" tabindex="${i ? -1 : 0}" aria-label="${E(top[i].n)}, ${top[i].pct.toFixed(2)}%"><circle r="22" fill="transparent"/><circle class="halo" r="${p.r + 5}" stroke="${dot(top[i])}"/><circle r="${p.r}" fill="${dot(top[i])}"/>${i < 4 ? `<text y="${i === 1 ? -p.r - 9 : p.r + 18}" text-anchor="middle" font-size="14" font-weight="600">${E(top[i].n.length > 18 ? top[i].n.slice(0, 17) + '…' : top[i].n)}</text>` : ''}</g>`).join('')}</svg>
    <div class="k sub">${styles.map((s, i) => `<span><i style="--c:${tint[i % tint.length]};border-radius:50%"></i>${E(s)}</span>`).join('')}</div></div>
    <div><label class="sub" for="hold">Holder</label><select id="hold" style="width:100%">${top.map((h, i) => `<option value="${i}">${i + 1}. ${E(h.n)}</option>`).join('')}</select><div id="card" aria-live="polite" style="margin-top:16px"></div><p class="sub" style="margin-top:8px">The ${top.length} largest holders in the ${q(O.period)} filings. Bigger dots and tighter orbits mean bigger stakes.</p></div></div>`;
    const nodes = [...root.querySelectorAll('.stars g')], pick = (i, focus) => {
      const h = top[i];
      $('#hold').value = i; nodes.forEach((g, k) => { g.setAttribute('aria-pressed', k === i); g.setAttribute('tabindex', k === i ? 0 : -1); }); if (focus) nodes[i].focus({ preventScroll: true });
      $('#card').innerHTML = `<div class="sub">${E(h.style || '')}</div><div class="big num">${h.pct.toFixed(2)}%</div><div style="margin-bottom:12px">of ${E(O.sym)} shares outstanding</div><div class="kv"><span>Shares held</span><b class="num">${sh(h.sh)}</b></div><div class="kv"><span>Change in the quarter</span><b class="num ${cls(h.dsh)}">${h.chg === 'New' ? 'New position' : h.dsh == null ? '—' : sg(h.dsh)}</b></div>`;
    };
    nodes.forEach((g, i) => { g.onclick = () => pick(i); g.onkeydown = e => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (s) { e.preventDefault(); pick((i + s + top.length) % top.length, true); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } }; });
    $('#hold').onchange = e => pick(+e.target.value); pick(0);
  }

  function money() {
    const a = F2.index, b = F2.active, net = a + b, hi = Math.max(0, a, net), lo = Math.min(0, a, net), Y = v => 186 - 140 * (v - lo) / (hi - lo || 1);
    const bars = [['Index funds', 0, a, a], ['Other managers', a, net, b], ['Net change', 0, net, net]], movers = [['Largest increases', O.buyers], ['Largest reductions', O.sellers]].map(([k, l]) => [k, (l || []).filter(x => isFinite(x.sh)).slice(0, 5)]), mx = Math.max(1, ...movers.flatMap(m => m[1]).map(x => Math.abs(x.sh)));
    view.innerHTML = `<div class="two"><div><svg viewBox="0 0 420 240" role="img" aria-label="Index funds ${sg(a)} shares, other managers ${sg(b)}, net ${sg(net)}"><path d="M0 ${Y(0)}H420" stroke="var(--edge)"/>${bars.map(([k, f, t, v], i) => { const x = 12 + i * 140, y = Math.min(Y(f), Y(t)), h = Math.max(2, Math.abs(Y(f) - Y(t))); return `<rect x="${x}" y="${y}" width="112" height="${h}" rx="5" fill="${i === 2 ? 'var(--ink)' : v < 0 ? 'var(--dn)' : 'var(--up)'}"/>${i < 2 ? `<path d="M${x + 112} ${Y(t)}h28" stroke="var(--sub)" stroke-dasharray="3 3"/>` : ''}<text x="${x + 56}" y="${v < 0 ? y + h + 18 : y - 8}" text-anchor="middle" font-weight="700" font-size="15">${sg(v)}</text><text x="${x + 56}" y="234" text-anchor="middle" font-size="13">${k}</text>`; }).join('')}</svg>
    <p class="sub" style="margin-top:12px">Net change in shares in ${q(O.period)}, among managers that filed both quarters. Each step adds one group to the running total.</p></div>
    <div>${movers.map(([k, l], i) => `<h3 class="s">${k}</h3>` + (l.map(x => `<div class="firm"><span>${E(x.n)}</span><b class="num ${i ? 'dn' : 'up'}">${sg(x.sh)}</b><i class="${i ? 'dn' : 'up'}" style="width:${100 * Math.abs(x.sh) / mx}%"></i></div>`).join('') || '<p class="sub">None reported.</p>')).join('')}<p class="sub" style="margin-top:8px">Separate changes in holdings, not trades matched to each other.</p></div></div>`;
  }
  const views = { time, stars, money };
  function open(v) { stop(); watch?.disconnect(); root.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); views[v](); }
  root.querySelectorAll('[data-v]').forEach(b => b.onclick = () => open(b.dataset.v));
  open('time');
};
