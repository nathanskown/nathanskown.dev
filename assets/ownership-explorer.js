// Ownership explorer (IR view): a time machine over the quarters on file, the holders as a constellation, and where the shares moved.
// Everything comes from the same 13F file as the rest of the page.
window.pageExtra = c => {
  try { ownershipMap(c); } catch (error) { console.error(error); }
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
      window.ownershipQuarter?.(T[at].p);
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
    nodes.forEach((g, i) => { g.onclick = () => { pick(i); window.ownershipPick?.(top[i].n); }; g.onkeydown = e => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (s) { e.preventDefault(); pick((i + s + top.length) % top.length, true); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(i); } }; });
    $('#hold').onchange = e => { pick(+e.target.value); window.ownershipPick?.(top[+e.target.value].n); }; pick(0);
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

// The map of the company: every block is a holder or a group, sized by its share of the company.
// The latest quarter names the 25 largest holders. The quarter before is worked back from each one's reported change.
// Earlier quarters have totals on file, so they show groups only.
function ownershipMap(c) {
  const O = c.state.O, host = document.querySelector('[data-extra=map]'), E = Extra.esc;
  const ok = (v, hi = 100) => typeof v === 'number' && isFinite(v) && v > 0 && v <= hi;
  const all = (O?.top25 || []).filter(h => ok(h.pct));
  if (!host || all.length < 3 || !window.tileBoxes) return Extra.clear(host);
  const T = (O.trend || []).filter(t => ok(t.inst, 120)), L = T.length - 1, last = T[L], prior = T[L - 1];
  if (!last) return Extra.clear(host);
  const q = p => 'Q' + Math.ceil(+p.slice(5, 7) / 3) + ' ' + p.slice(0, 4), big = v => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(v);
  const pc = v => v.toFixed(v < 10 ? 2 : 1) + '%', firm = n => window.F?.firm ? F.firm(n) : n, count = v => v.toLocaleString('en-US');
  const kind = s => s === 'Index' ? 'index' : s === 'Active manager' || s === 'Hedge fund / quant' ? 'active' : 'other';
  const named = all.map(h => {
    const was = typeof h.dsh === 'number' ? Math.max(0, h.sh - h.dsh) : null;
    return { key: h.n, n: firm(h.n), style: h.style, kind: kind(h.style), pct: h.pct, sh: h.sh, dsh: h.dsh, isNew: h.chg === 'New', was: was === null || !prior?.so ? null : 100 * was / prior.so };
  });
  const sum = (l, k) => l.reduce((s, h) => s + (h[k] || 0), 0);
  // A split or a restated share count breaks the step back; then the earlier quarter is not offered.
  const back = prior?.so > 0 && last.so > 0 && prior.so / last.so < 1.5 && last.so / prior.so < 1.5 && sum(named, 'was') <= prior.inst + .3;
  const index = Object.fromEntries((O.passive?.trend || []).map(t => [t.p, t.pct]));
  const rest = t => t.inst < 99.95 ? [{ key: 'rest', n: 'Not in 13F filings', pct: 100 - t.inst, kind: 'rest' }] : [];
  const others = (t, held, count) => t.inst > held + .05 ? [{ key: 'more', n: count > 0 ? count.toLocaleString('en-US') + ' other filers' : 'Other filers', pct: t.inst - held, kind: 'more' }] : [];
  const mix = (O.styleMix || []).map(m => { const mine = named.filter(h => h.style === m.style); return { key: 'type ' + m.style, n: ({ Index: 'Index funds', 'Active manager': 'Active managers', 'Bank / broker': 'Banks and brokers', 'Wealth / advisor': 'Wealth advisors', 'Pension / sovereign': 'Pensions and sovereign funds', 'Hedge fund / quant': 'Hedge funds and quants', Insurer: 'Insurers', 'Trading desk': 'Trading desks' })[m.style] || m.style, pct: m.pct - sum(mine, 'pct'), kind: kind(m.style), firms: m.n - mine.length, group: true }; }).filter(m => m.pct > .02 && m.firms > 0);

  const root = Extra.root(host, O.sym + O.period + O.updated, `<style>
  .row{margin-bottom:10px}.wall{position:relative;height:320px}
  .b{--bg:var(--soft);--fg:var(--ink);position:absolute;border:0;border-radius:4px;min-height:0;text-align:left;font-weight:400;line-height:1.25;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-start;transition:left .42s ease,top .42s ease,width .42s ease,height .42s ease,opacity .25s}
  .b,.b:hover:enabled,.b[aria-pressed=true]{background:var(--bg);color:var(--fg)}.still .b{transition:none}.b.out{opacity:0}.wall .b:hover{filter:brightness(.95)}
  .b b,.b span{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.b span{font-size:13px}.b.tiny b{font-size:12px}
  .b.index{--bg:var(--accent);--fg:var(--paper)}.b.other{--bg:color-mix(in srgb,var(--ink) 22%,var(--paper))}
  .b.more{--bg:repeating-linear-gradient(135deg,color-mix(in srgb,var(--accent) 24%,var(--paper)) 0 1px,var(--paper) 1px 9px);box-shadow:inset 0 0 0 1px var(--accent)}
  .b.rest{--bg:radial-gradient(circle,color-mix(in srgb,var(--sub) 45%,var(--paper)) 1px,transparent 1.4px) 0 0/11px 11px,var(--paper);box-shadow:inset 0 0 0 1px var(--edge)}
  .b:is(.more,.rest) :is(b,span){width:fit-content;max-width:100%;background:var(--paper);padding:1px 4px;margin-left:-4px;border-radius:4px}
  .b[aria-pressed=true]{outline:3px solid var(--ink);outline-offset:1px;z-index:2}.b:focus-visible{outline:3px solid var(--accent);outline-offset:2px;z-index:3}
  #say{min-height:70px;margin-top:12px;display:flex;gap:4px 16px;align-items:center;justify-content:space-between;flex-wrap:wrap}#say div{flex:1 1 300px}#say strong{font-size:var(--fs-lg,17px)}
  .key{display:flex;flex-wrap:wrap;gap:4px 18px}.key span{display:inline-flex;gap:7px;align-items:center}.key i{width:13px;height:13px;border-radius:3px;position:static}
  @media(max-width:760px){.wall{height:380px}#say{min-height:112px}.row h2{flex-basis:100%}}</style>
  <div class="row"><h2></h2><div class="set"><button id="zoom"></button>${back ? `<div class="set" role="group" aria-label="Quarter"><button data-p="${E(prior.p)}">${q(prior.p)}</button><button data-p="${E(last.p)}">${q(last.p)}</button></div>` : ''}</div></div>
  <div class="wall" role="group" aria-label="Ownership map"></div><div id="say" aria-live="polite"></div>
  <p class="key sub"><span><i class="b index"></i>Index fund</span><span><i class="b active"></i>Active or hedge fund</span><span><i class="b other"></i>Bank, advisor or other</span><span id="src"></span></p>`);
  if (!root) return;
  const $ = s => root.querySelector(s), wall = $('.wall'), blocks = new Map();
  let at = last.p, view = 'all', sel = null, order = [];
  const quarter = () => T.find(t => t.p === at);
  function items() {
    const t = quarter();
    if (at === last.p) {
      if (view === 'more') return mix;
      return view === 'top' ? named : [...named, ...others(t, sum(named, 'pct'), t.holders - named.length), ...rest(t)];
    }
    if (back && at === prior.p) {
      const held = named.filter(h => h.was > 0).map(h => ({ ...h, pct: h.was }));
      return view === 'top' ? held : [...held, ...others(t, sum(held, 'pct'), t.holders - held.length), ...rest(t)];
    }
    const i = index[at];
    return i > 0 && i <= t.inst ? [{ key: 'index', n: 'Index funds', pct: i, kind: 'index', total: true }, { key: 'more', n: 'Other 13F filers', pct: t.inst - i, kind: 'more', total: true }, ...rest(t)] : [{ key: 'more', n: 'All 13F filers', pct: t.inst, kind: 'more', total: true }, ...rest(t)];
  }
  function tell() {
    const o = order.find(b => b.key === sel), h = named.find(n => n.key === sel), t = quarter();
    let text = '', act = '';
    if (h && at !== last.p && !(back && at === prior.p)) text = `<strong>${E(h.n)}</strong><br>Only totals are on file for ${q(at)}, so single holders are not shown.`;
    else if (h) text = `<strong>${E(h.n)}</strong> · ${E(h.style)}<br>` + (!o ? `No position on file for ${q(at)}` : !h.isNew && back && h.was !== null ? `${pc(h.was)} of shares in ${q(prior.p)} → ${pc(h.pct)} in ${q(last.p)}` : `${pc(o.pct)} of shares in ${q(at)}`) + (at === last.p ? ` · ${big(h.sh)} shares` : '') +
      (h.isNew ? (at === last.p ? ' · New position in the filings' : '. It first appears the next quarter; an earlier stake may have gone unreported.') : back && h.was !== null ? '' : ' · No comparable filing the quarter before');
    else if (o?.kind === 'rest') text = `<strong>${pc(o.pct)} is not in 13F filings</strong><br>Company insiders, managers too small to file, some holders abroad and individuals can all be in here. The filings do not say how it splits.`;
    else if (o?.key === 'more') { text = `<strong>${E(o.n)} hold ${pc(o.pct)}</strong><br>` + (o.total ? 'Totals only: the site keeps named holders for the latest filings.' : `Each holds no more than ${pc(named.at(-1).pct)}.`); if (at === last.p && mix.length > 1) act = '<button id="in">See them by type</button>'; }
    else if (o) text = `<strong>${E(o.n)} hold ${pc(o.pct)}</strong><br>${o.firms ? count(o.firms) + ' filers, not counting the ' + named.length + ' largest holders' : 'Total for ' + q(at)}.`;
    else text = `<span class="sub">${view === 'more' ? `The filers outside the ${named.length} largest, grouped by type.` : at === last.p || back && at === prior.p ? 'Choose a block for details. Arrow keys work too.' : 'Only totals are on file for ' + q(at) + '.'}</span>`;
    $('#say').innerHTML = '<div>' + text + '</div>' + act;
    if (act) $('#in').onclick = () => { view = 'more'; sel = null; draw(); $('#zoom').focus({ preventScroll: true }); };
  }
  function draw(move = true) {
    const W = wall.clientWidth, H = wall.clientHeight; if (!W) return;
    if (at !== last.p && (view === 'more' || !back || at !== prior.p)) view = 'all';
    wall.classList.toggle('still', !move || Extra.calm());
    order = tileBoxes(items(), W, H);
    const keep = new Set(order.map(o => o.key));
    for (const [k, b] of blocks) if (!keep.has(k)) { blocks.delete(k); b.classList.add('out'); b.disabled = true; setTimeout(() => b.remove(), Extra.calm() ? 0 : 260); }
    if (!order.some(o => o.key === sel) && !named.some(h => h.key === sel)) sel = null;
    const stop = order.some(o => o.key === sel) ? sel : order[0]?.key;
    order.forEach((o, i) => {
      let b = blocks.get(o.key);
      if (!b) { b = document.createElement('button'); blocks.set(o.key, b); b.onclick = e => { sel = e.detail && sel === o.key ? null : o.key; draw(false); b.focus({preventScroll:true}); }; if (move) { b.style.opacity = 0; requestAnimationFrame(() => b.style.opacity = ''); } }
      wall.append(b);
      const w = Math.max(2, o.w - 3), h = Math.max(2, o.h - 3), name = w > 54 && h > 26;
      b.className = 'b ' + o.kind + (w < 92 || h < 40 ? ' tiny' : '');
      b.style.cssText += `;left:${o.x}px;top:${o.y}px;width:${w}px;height:${h}px;padding:${name ? (h < 36 ? '4px 6px' : '7px 9px') : 0}`;
      b.innerHTML = name ? `<b>${E(o.n)}</b>${h > 44 ? ` <span class="num">${pc(o.pct)}</span>` : ''}` : '';
      b.title = o.n + ': ' + pc(o.pct); b.setAttribute('aria-label', o.n + ' ' + pc(o.pct) + ' of shares');
      b.setAttribute('aria-pressed', o.key === sel); b.tabIndex = o.key === stop ? 0 : -1;
      b.onkeydown = e => { const s = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (s) { e.preventDefault(); const n = order[(i + s + order.length) % order.length]; sel = n.key; draw(false); blocks.get(n.key).focus({ preventScroll: true }); } else if (e.key === 'Escape' && (sel || view !== 'all')) { e.preventDefault(); if (sel) sel = null; else view = 'all'; draw(); (blocks.get(order[0].key)).focus({ preventScroll: true }); } };
    });
    const single = at === last.p || back && at === prior.p;
    $('h2').textContent = view === 'more' ? 'The other filers by type, ' + q(at) : view === 'top' ? 'The ' + order.length + ' largest holders, ' + q(at) : 'Who owns ' + O.sym + ', ' + q(at);
    $('#zoom').textContent = view === 'all' ? 'Largest ' + named.length : '← Full map'; $('#zoom').hidden = !single; $('#zoom').title = view === 'all' ? 'Zoom in on the ' + named.length + ' largest holders' : '';
    root.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === at));
    $('#src').textContent = (view === 'all' ? 'Blocks are shares of the company' : 'Blocks compare only the filers shown') + ' on ' + new Date(at + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) + '. SEC Form 13F.';
    tell();
  }
  $('#zoom').onclick = () => { view = view === 'all' ? 'top' : 'all'; if (view === 'top' && !named.some(h => h.key === sel)) sel = null; draw(); };
  root.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { at = b.dataset.p; draw(); });
  window.ownershipQuarter = p => { if (p !== at && T.some(t => t.p === p)) { at = p; draw(); } };
  window.ownershipPick = n => { sel = n; draw(false); };
  let seen = 0;
  new ResizeObserver(() => { if (wall.clientWidth !== seen) { seen = wall.clientWidth; draw(false); } }).observe(wall);
  draw(false);
}
