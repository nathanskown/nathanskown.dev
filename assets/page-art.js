// One signature drawing per page (Light and Dark only). <page-art kind="…" data-v="JSON">.
// Every figure that stands for data is drawn from the numbers the page already loaded; nothing here is made up.
if (document.documentElement.classList.contains('modern') && !customElements.get('page-art')) {
  const {sin,cos,PI,abs,max,min,round,sqrt,floor,exp} = Math;
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => calm.matches || root.classList.contains('motion-off');
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const each = (n, f) => Array.from({length: n}, (_, i) => f(i)).join('');
  const line = (points, extra = '') => `<path d="M${points.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}" ${extra}/>`;
  const svg = (w, h, body, extra = '') => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none" stroke="currentColor" aria-hidden="true" ${extra}>${body}</svg>`;
  const seeded = text => {let s = 7; for (const c of text) s = (s * 31 + c.charCodeAt(0)) % 100003; return k => {const x = sin((s + k * 97) * 12.9898) * 43758.5453; return x - floor(x);};};

  // ---- Sports: the floor of the league on show, edge to edge behind the heading
  const floors = {
    football: () => each(25, i => `<path d="M${i*60} 0V420" stroke-width="${i%2?1:2}"/>`) + each(121, i => `<path d="M${i*12} 132v10M${i*12} 278v10"/>`) +
      [10,20,30,40,50,40,30,20,10].map((n, i) => `<text x="${240+i*120}" y="392" text-anchor="middle">${n}</text>`).join(''),
    diamond: () => '<path d="M720 400 300-20M720 400 1140-20M720 400 552 232 720 64 888 232Z"/><circle cx="720" cy="232" r="22"/><path d="M430 110Q720-190 1010 110M470 150Q720-90 970 150"/><path d="M700 400h40M708 232h24" stroke-width="4"/><circle cx="720" cy="400" r="44"/>',
    rink: () => '<rect x="60" y="14" width="1320" height="392" rx="130"/><path d="M720 14v392" stroke-width="5"/><path d="M520 14v392M920 14v392" stroke-width="3"/><circle cx="720" cy="210" r="70"/><circle cx="720" cy="210" r="5" fill="currentColor"/>' +
      [[290,110],[290,310],[1150,110],[1150,310]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="62"/><circle cx="${x}" cy="${y}" r="5" fill="currentColor"/>`).join('') + '<path d="M150 40v340M1290 40v340M150 180a30 30 0 0 1 0 60M1290 180a30 30 0 0 0 0 60"/>',
    court: () => '<rect x="60" y="14" width="1320" height="392"/><path d="M720 14v392M60 140h260v140H60M1380 140h-260v140h260"/><circle cx="720" cy="210" r="72"/><circle cx="320" cy="210" r="70"/><circle cx="1120" cy="210" r="70"/><path d="M60 44h140a190 190 0 0 1 0 332H60M1380 44h-140a190 190 0 0 0 0 332h140"/><circle cx="124" cy="210" r="11"/><circle cx="1316" cy="210" r="11"/>',
    pitch: () => '<rect x="60" y="14" width="1320" height="392"/><path d="M720 14v392M60 90h190v240H60M1380 90h-190v240h190M60 150h70v120H60M1380 150h-70v120h70M250 160a62 62 0 0 1 0 100M1190 160a62 62 0 0 0 0 100"/><circle cx="720" cy="210" r="76"/><circle cx="720" cy="210" r="5" fill="currentColor"/>',
    tennis: () => '<rect x="160" y="30" width="1120" height="360"/><path d="M160 78h1120M160 342h1120M430 78v264M1010 78v264M430 210h580"/><path d="M720 10v400" stroke-width="4" stroke-dasharray="3 5"/>',
    green: () => each(11, i => `<path d="M${200-i*6} ${430}C${260+i*22} ${120+i*22} ${560+i*26} ${20+i*26} ${860+i*8} ${90+i*20}S${1280-i*14} ${260+i*8} ${1330-i*20} 430"/>`) + '<path d="M960 250V96l78 26-78 26" stroke-width="3"/><ellipse cx="960" cy="252" rx="20" ry="6"/>'
  };
  const surface = {nfl:'football',ncaaf:'football',mlb:'diamond',nhl:'rink',ncaah:'rink',nba:'court',ncaab:'court',epl:'pitch',ucl:'pitch',mls:'pitch',atp:'tennis',wta:'tennis',pga:'green'};

  // squarified treemap: fill the short side with rows whose blocks stay as close to square as they can
  const tileBoxes = window.tileBoxes = (items, w, H) => {
      const total = items.reduce((s, o) => s + o.pct, 0), boxes = [];
      let box = {x: 0, y: 0, w, h: H}, left = items.map(o => ({...o, a: o.pct/total*w*H})).sort((a, b) => b.a - a.a);
      const worst = (row, side) => {const s = row.reduce((t, o) => t + o.a, 0); return max(...row.map(o => max(side*side*o.a/(s*s), s*s/(side*side*o.a))));};
      while (left.length) {
        const side = min(box.w, box.h), row = [left[0]];
        let n = 1;
        while (n < left.length && worst([...row, left[n]], side) <= worst(row, side)) row.push(left[n++]);
        const area = row.reduce((t, o) => t + o.a, 0), deep = area/side;
        let at = 0;
        for (const o of row) {const run = o.a/deep; boxes.push(box.w >= box.h ? {...o, x: box.x, y: box.y+at, w: deep, h: run} : {...o, x: box.x+at, y: box.y, w: run, h: deep}); at += run;}
        box = box.w >= box.h ? {x: box.x+deep, y: box.y, w: box.w-deep, h: box.h} : {x: box.x, y: box.y+deep, w: box.w, h: box.h-deep};
        left = left.slice(n);
      }
      return boxes;
  };

  let big = 0;   // data-size: the height of a landing-page drawing on a wide screen
  const kinds = {
    floor(lg) {
      return floors[surface[lg]] ? `<svg class="fill" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${floors[surface[lg]]()}</svg>` : '';
    },

    // ---- Company: engraved border and rosette. The ticker's letters set the pattern, so each company has its own.
    certificate(sym, w, h) {
      const r = seeded(sym), out = [];
      const waves = 2 + floor(r(1)*3), len = 13 + r(2)*11, amp = 4.2;
      const strip = (a, b, at, flip) => {
        for (let j = 0; j < waves + 2; j++) {
          const pts = [];
          for (let s = a; s <= b; s += 2) {const v = at + amp*sin((s-a)/len*2*PI/2 + j*2*PI/(waves+2))*(.62+.38*cos((s-a)/len/(2+waves)*PI)); pts.push(flip ? [v, s] : [s, v]);}
          out.push(line(pts));
        }
      };
      strip(9, w-9, 9); strip(9, w-9, h-9); strip(9, h-9, 9, true); strip(9, h-9, w-9, true);
      const R = min(h*.36, w < 620 ? 36 : 84), cx = w - R - (w < 620 ? 24 : 48), cy = h/2;
      const petals = 5 + floor(r(3)*9), inner = .32 + r(4)*.3, turns = 26 + floor(r(5)*20);
      for (let i = 0; i < turns; i++) {
        const pts = [];
        for (let k = 0; k <= 72; k++) {const t = k/72*2*PI, q = R*(inner + (1-inner)*(.5+.5*sin(petals*t + i/turns*2*PI))*(.72+.28*sin(i/turns*2*PI*(1+waves)))); pts.push([cx+q*cos(t), cy+q*sin(t)]);}
        out.push(line(pts));
      }
      return svg(w, h, `<g stroke-width=".7" opacity=".75">${out.join('')}</g><rect x="1" y="1" width="${w-2}" height="${h-2}" rx="7"/><rect x="17" y="17" width="${w-34}" height="${h-34}" rx="3"/>`);
    },

    // ---- IR view: every block is one owner, sized by its share of the company
    register(v, w) {
      const H = w < 620 ? 330 : big || 300, gap = 3;
      const items = v.owners.map(o => ({...o}));
      const named = items.reduce((s, o) => s + o.pct, 0);
      if (v.inst > named + .05) items.push({n: v.more ? v.more + ' other 13F filers' : 'Other 13F filers', pct: v.inst - named, kind: 'more'});
      if (v.inst < 99.95) items.push({n: 'Not in 13F filings', pct: 100 - v.inst, kind: 'rest'});
      const boxes = tileBoxes(items, w, H);
      return `<div class="wall" style="height:${H}px">${boxes.map(b => {
        const show = b.w > 92 && b.h > 40, tip = `${b.n}: ${b.pct.toFixed(b.pct < 10 ? 2 : 1)}% of shares${b.chg ? ', ' + b.chg + ' in the quarter' : ''}`;
        return `<div class="b ${b.kind}" title="${esc(tip)}" style="left:${b.x.toFixed(1)}px;top:${b.y.toFixed(1)}px;width:${max(1,b.w-gap).toFixed(1)}px;height:${max(1,b.h-gap).toFixed(1)}px">${show ? `<b>${esc(b.n)}</b><span>${b.pct.toFixed(b.pct < 10 ? 2 : 1)}%${b.chg && b.h > 62 && b.w > 96 ? ' · ' + esc(b.chg) : ''}</span>` : ''}</div>`;
      }).join('')}</div>`;
    },

    // ---- Macro: each recession signal is a pressure cell. Calm signals are highs, warnings are tight lows.
    weather(v, w) {
      const small = w < 620, H = small ? 460 : big || 340, n = v.length;
      const spots = small ? [[.26,.14],[.74,.32],[.26,.5],[.74,.68],[.26,.86]] : [[.12,.36],[.31,.68],[.5,.3],[.69,.7],[.88,.36]];
      const cells = v.map((s, i) => ({...s, x: spots[i%5][0]*w, y: spots[i%5][1]*H, low: s.kind !== 'ok'}));
      const wide = small ? 74 : w/13, tight = small ? 44 : w/21;
      const f = (x, y) => cells.reduce((t, c) => {const s = c.low ? tight : wide, d = ((x-c.x)**2 + ((y-c.y)*1.35)**2)/(2*s*s); return t + (c.low ? -1.25 : 1)*exp(-d);}, 0) + .1*sin(x/w*7+y/H*3);
      const step = small ? 7 : 8, cols = floor(w/step)+1, rows = floor(H/step)+1, grid = [];
      for (let j = 0; j <= rows; j++) {grid.push([]); for (let i = 0; i <= cols; i++) grid[j].push(f(i*step, j*step));}
      const contour = level => {
        let d = '';
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const a = grid[j][i]-level, b = grid[j][i+1]-level, c = grid[j+1][i+1]-level, e = grid[j+1][i]-level, p = [];
          if (a*b < 0) p.push([i+a/(a-b), j]); if (b*c < 0) p.push([i+1, j+b/(b-c)]);
          if (c*e < 0) p.push([i+e/(e-c), j+1]); if (e*a < 0) p.push([i, j+a/(a-e)]);
          for (let k = 0; k+1 < p.length; k += 2) d += `M${(p[k][0]*step).toFixed(1)} ${(p[k][1]*step).toFixed(1)}L${(p[k+1][0]*step).toFixed(1)} ${(p[k+1][1]*step).toFixed(1)}`;
        }
        return d;
      };
      const highs = [.12,.24,.36,.48,.6,.72,.84,.96], lows = [-.1,-.22,-.34,-.46,-.58,-.7,-.82,-.94,-1.06];
      let fronts = '';
      cells.filter(c => c.low).forEach(c => {
        const x = c.x - tight*1.9*(c.x > w*.5 ? 1 : -1), pts = each(1, () => '') || [];
        const curve = Array.from({length: 25}, (_, i) => {const t = i/24; return [x + sin(t*PI)*tight*.55*(c.x > w*.5 ? -1 : 1), c.y - tight*1.5 + t*tight*3];});
        fronts += line(curve, 'class="front"') + [4,10,16,22].map(i => `<circle cx="${curve[i][0].toFixed(1)}" cy="${curve[i][1].toFixed(1)}" r="5" class="bead"/>`).join('');
      });
      return `<div style="height:${H}px">` + svg(w, H, `<g class="hi">${highs.map(l => `<path d="${contour(l)}"/>`).join('')}</g><g class="lo">${lows.map(l => `<path d="${contour(l)}"/>`).join('')}</g>${fronts}`) +
        cells.map(c => `<p class="cell ${c.low ? 'lo' : 'hi'}" style="left:${c.x.toFixed(0)}px;top:${c.y.toFixed(0)}px;width:${small ? 160 : floor(w/5.4)}px"><b>${esc(c.n)}</b><span>${esc(c.status)}</span></p>`).join('') + '</div>';
    },

    // ---- Playoff odds: teams still in the hunt stand on a slope as high as their chance
    climb(v, w) {
      const small = w < 620, H = small ? 310 : big || 300, top = small ? 96 : 34, base = H-30, mid = v.teams.filter(t => t.p >= .01 && t.p < .99).sort((a, b) => a.p - b.p);
      const padL = small ? 46 : 100, padR = small ? 46 : 110, X = i => padL + (mid.length < 2 ? .5 : i/(mid.length-1))*(w-padL-padR), Y = p => base - p*(base-top);
      const pts = mid.map((t, i) => [X(i), Y(t.p)]);
      const ground = [[0, base-4], ...pts, [w, top-6]];
      const size = small ? 24 : big ? 48 : 30, inN = v.teams.filter(t => t.p >= .99).length, outN = v.teams.filter(t => t.p < .01).length;
      const half = Y(.5);
      const ridges = each(9, k => line(ground.map(([x, y]) => [x, y + (k+1)*(H-y)/10.5]), 'opacity=".32"'));
      const placed = [];   // on a phone, a logo that would touch the last one moves up
      const faces = mid.map((t, i) => {let lift = 0; const y = pts[i][1]-size/2-3; while (small && placed.some(([px, py]) => abs(px-pts[i][0]) < 25 && abs(py-(y-lift)) < 25)) lift += 5; placed.push([pts[i][0], y-lift]); return `<a href="${esc(t.href)}" title="${esc(t.n)}: ${round(t.p*100)}% to make the playoffs" aria-label="${esc(t.n)}, ${round(t.p*100)}% to make the playoffs" style="left:${pts[i][0].toFixed(1)}px;top:${(pts[i][1]-size/2-3-lift).toFixed(1)}px;--s:${size}px">${t.logo ? `<img src="${esc(NSKN.logo(t.logo,64))}" alt="" width="${size}" height="${size}">` : esc(t.a)}${small ? '' : `<span>${round(t.p*100)}%</span>`}</a>`;}).join('');
      return `<div style="height:${H}px">` + svg(w, H, `<path d="M${ground.map(p => p.map(q => q.toFixed(1)).join(' ')).join('L')}L${w} ${H}H0Z" class="hill" stroke="none"/>${line(ground, 'stroke-width="2"')}${ridges}<path d="M0 ${half}H${w}" stroke-dasharray="5 5" class="mark"/>`) +
        `<span class="tag" style="left:0;top:${(half-24).toFixed(0)}px">50% chance</span>${outN ? `<span class="tag" style="left:0;bottom:4px">${outN} under 1%</span>` : ''}${inN ? `<span class="tag" style="right:0;bottom:4px;padding-left:6px">${inN} at 99% or better</span>` : ''}${faces}</div>`;
    },

    // ---- Career: each background is a line, and all of them run into the current job
    transit(v, w) {
      const tall = w < 760, n = v.length, hub = v.findIndex(s => s.line === 'br'), out = [];
      const gap = tall ? 66 : w/n, lane = tall ? {co: 14, br: 34, iv: 54} : {co: 46, br: 104, iv: 162};
      const at = (i, l) => tall ? [lane[l], 24+i*gap] : [gap*(i+.5), lane[l]];
      const draw = (l, from, to, bend) => {
        const a = at(from, l), z = at(to, bend ? 'br' : l), d = abs(lane.br - lane[l]);
        const mid = bend ? (tall ? [a[0], z[1]-d-8] : [z[0]-d-10, a[1]]) : null, on = bend ? (tall ? [z[0], z[1]-8] : [z[0]-10, z[1]]) : null;
        out.push(line(bend ? [a, mid, on, z] : [a, z], `class="${l}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`));
      };
      ['co', 'iv'].forEach(l => {const first = v.findIndex(s => s.line === l); if (first >= 0) draw(l, first, hub, true);});
      draw('br', hub, n-1);
      const H = tall ? 24+n*gap-20 : 250;
      const dots = v.map((s, i) => {const [x, y] = at(i, s.line), big = i === hub || i === n-1; return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${big ? 10 : 7}" class="stop ${s.line}${i === n-1 ? ' now' : ''}"/>`;}).join('');
      const names = v.map((s, i) => {const [x, y] = at(i, s.line); return `<a href="${esc(s.href)}" class="${i === hub && !tall ? 'hub' : ''}" style="${tall ? `left:80px;top:${y-22}px;width:${w-80}px` : `left:${(i === hub ? x-10 : x-gap/2+4).toFixed(0)}px;top:${y+18}px;width:${(i === hub ? gap*.6 : gap-8).toFixed(0)}px`}"><b>${esc(s.name)}</b><span>${esc(s.when)}</span>${i === n-1 ? '<em>You are here</em>' : ''}</a>`;}).join('');
      return `<div class="map${tall ? ' tall' : ''}" style="height:${H}px">${svg(w, H, out.join('') + dots)}${names}</div>`;
    },

    // ---- Status: one line per scheduled job. Healthy jobs beat, late or failing ones go flat.
    pulse(v, w) {
      const name = w < 620 ? 128 : 220, run = w - name - 26, H = 38;
      return `<ul>${v.map((j, i) => {
        const ok = j.kind !== 'bad', beat = 118, d = ['M' + -beat + ' 19'];
        if (ok) for (let x = -beat; x < run + beat; x += beat) d.push(`h52l6-5 6 5h7l5 4 6-19 7 25 5-10h9l5-5 5 5h${beat-113}`);
        else d.push(`H${run}`);
        return `<li class="${j.kind === 'part' ? 'ok part' : ok ? 'ok' : 'off'}"><span>${esc(j.n)}</span><i>${svg(run, H, `<path d="${d.join('')}" stroke-width="1.7" style="--d:${-i*.37}s"/>`)}</i><b aria-hidden="true"></b><em>${esc(j.s)}</em></li>`;
      }).join('')}</ul>`;
    }
  };

  // ---- Drawings with too many marks for SVG use a canvas
  const paints = {
    // Earnings: one bar per company, in the order they reported. Up beat the estimate, down missed it.
    barcode(c, w, v, css, hover) {
      const rows = max(1, Math.ceil(v.length*3/w)), per = Math.ceil(v.length/rows), rh = w < 620 ? 84 : (big || 190*rows)/rows, step = w/per, H = rows*rh;
      const reach = s => min(1, sqrt(abs(s))/sqrt(60));
      return {H, draw() {
        for (let k = 0; k < rows; k++) {c.fillStyle = css('--edge'); c.fillRect(0, k*rh + rh*.68, w, 1);}
        v.forEach(([sym, s, res], i) => {
          const y = floor(i/per)*rh + rh*.68, x = i%per*step, up = res !== 'miss', len = res === 'inline' ? 3 : max(4, reach(s)*(up ? rh*.62 : rh*.28));
          c.fillStyle = css(res === 'inline' ? '--sub' : up ? '--positive' : '--negative');
          c.globalAlpha = hover >= 0 && hover !== i ? .35 : 1;
          c.fillRect(x, up ? y-len : y, max(1, step*.62), len);
        });
        c.globalAlpha = 1;
      }, at: (x, y) => {const i = floor(y/rh)*per + floor(x/step); return i < v.length ? i : -1;},
      say: i => {const [sym, s, res, day] = v[i]; return `${sym} · ${res === 'beat' ? 'beat' : res === 'miss' ? 'missed' : 'matched'} the estimate${s ? ' by ' + abs(s).toFixed(abs(s) < 10 ? 1 : 0) + '%' : ''} · ${new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'})}`;}};
    },

    // Track record: one square per graded pick, oldest first. Filled is right, hollow is wrong.
    quilt(c, w, v, css) {
      const small = w < 620, total = v.reduce((s, l) => s + l.g.length, 0), label = v.length > 1 ? (small ? 62 : 128) : 0, room = w - label;
      const cell = max(small ? 4 : 6, min(small ? 14 : big ? 30 : 18, floor(sqrt(room*(big && !small ? big*.86 : 250)/total)))), per = floor(room/cell);
      let y = 0;
      const bands = v.map(l => {const rows = Math.ceil(l.g.length/per), at = y; y += max(rows*cell, label ? 22 : 0) + (label ? 10 : 0); return {...l, at};});
      return {H: max(40, y), draw() {
        const ink = css('--accent'), dim = css('--sub'), s = cell - (cell < 6 ? 1 : 2);
        for (const b of bands) {
          if (label) {c.fillStyle = css('--ink'); c.font = '600 13px "DM Sans",sans-serif'; c.textBaseline = 'top'; c.fillText(b.n, 0, b.at);}
          [...b.g].forEach((g, i) => {
            const x = label + i%per*cell, yy = b.at + floor(i/per)*cell;
            if (g === '1') {c.fillStyle = ink; c.fillRect(x, yy, s, s);}
            else if (g === '0') {c.strokeStyle = ink; c.lineWidth = cell < 6 ? .6 : 1; c.globalAlpha = .55; c.strokeRect(x+.5, yy+.5, s-1, s-1); c.globalAlpha = 1;}
            else {c.fillStyle = dim; c.fillRect(x+s/2-1, yy+s/2-1, 2, 2);}
          });
        }
      }};
    },

    // Screener: every stock is a dot. Each filter is a mesh, and only the matches fall through.
    sieve(c, w, v, css, hover, t) {
      const small = w < 620, n = v.length, H = n < 2 ? (small ? 130 : 150) : (small ? 74 : big ? (big-14)/n : 72)*n + 14, band = (H-14)/n;
      const r = small ? 1.1 : 1.5;
      return {H, moving: n > 1, draw() {
        v.forEach(([label, count], k) => {
          const y0 = k*band + (k ? 26 : 4), h = band - (k ? 34 : 14), last = k === n-1 && n > 1, size = last ? min(5, max(r, sqrt(w*h/max(1, count)/9))) : r;
          const rnd = i => {const x = sin((i+1)*127.1 + k*311.7)*43758.5453; return x - floor(x);};
          const fall = k ? min(1, max(0, t*2.2 - (k-1)*.5)) : 1, ease = 1-(1-fall)**3;
          c.fillStyle = css(last ? '--accent' : '--sub'); c.globalAlpha = last ? 1 : .62;
          for (let i = 0; i < count; i++) {
            const x = size + rnd(i)*(w-2*size), y = y0 + size + rnd(i+9000)*(h-2*size);
            c.beginPath(); c.arc(x, k ? y0 - band*.6 + (y-y0+band*.6)*ease : y, size, 0, 2*PI); if (!k || fall > 0) c.fill();
          }
          c.globalAlpha = 1;
          if (k) {
            c.strokeStyle = css('--accent'); c.lineWidth = 2; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(0, k*band+2); c.lineTo(w, k*band+2); c.stroke(); c.setLineDash([]);
            c.font = '600 13px "DM Sans",sans-serif'; c.textBaseline = 'top';
            const text = `${label} · ${count.toLocaleString('en-US')} left`, tw = c.measureText(text).width;
            c.fillStyle = css('--paper'); c.fillRect(0, k*band+6, tw+10, 18); c.fillStyle = css('--ink'); c.fillText(text, 0, k*band+8);
          }
        });
      }};
    }
  };

  const css = `
    :host{display:block;position:relative;min-width:0;font:400 14px/1.4 'DM Sans',sans-serif;color:var(--accent)}
    :host([hidden]){display:none} svg,canvas{display:block} .fill{position:absolute;inset:0;width:100%;height:100%}
    .fill text{font:700 54px 'DM Sans',sans-serif;fill:currentColor;stroke:none}
    p,ul{margin:0;padding:0;list-style:none} div{position:relative}
    .b{position:absolute;box-sizing:border-box;border-radius:3px;overflow:hidden;padding:8px 10px;background:var(--soft);color:var(--ink);line-height:1.25}
    .b b{display:block;font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis} .b span{font-size:13px}
    .b.index{background:var(--accent);color:var(--paper)} .b.more{background:var(--paper);box-shadow:inset 0 0 0 1px var(--accent)}
    .b.rest{background:var(--paper);border:1px dashed var(--sub)}
    .hi{color:var(--accent)} .lo{color:var(--spt)} g.hi,g.lo{stroke:currentColor;stroke-width:1.1} .front{stroke:var(--spt);stroke-width:2.4} .bead{fill:var(--spt);stroke:none}
    .cell{position:absolute;transform:translate(-50%,-50%);text-align:center;font-size:14px;color:var(--ink)}
    .cell b,.cell span{display:table;margin:0 auto;padding:0 7px;background:var(--paper);border-radius:4px;font-weight:600} .cell span{font-weight:400;font-size:13px;color:inherit}
    .cell.lo span{color:var(--spt);font-weight:600}
    :host([data-size]) .tag{padding:1px 16px!important}
    .hill{fill:var(--soft);opacity:.55} .mark{stroke:var(--sub)} .tag{position:absolute;font-size:13px;color:var(--ink);background:var(--paper);padding:1px 6px 1px 0;border-radius:4px}
    a{position:absolute;transform:translate(-50%,-50%);color:var(--ink);text-decoration:none;font-size:12px;text-align:center;min-width:24px;min-height:24px} a img{display:block;margin:auto;object-fit:contain;box-sizing:border-box;padding:3px;border-radius:50%;background:#fffefa}
    a span{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);font-size:12px} a:hover,a:focus-visible{z-index:2} a:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}
    li{display:grid;grid-template-columns:var(--name,220px) minmax(0,1fr) 10px;align-items:center;gap:0 8px;border-top:1px solid var(--hair);color:var(--positive)}
    li span{color:var(--ink);font-size:var(--fs-sm);line-height:var(--lh-snug);overflow-wrap:anywhere;padding-block:var(--space-2)} li i{overflow:hidden;display:block} li b{width:8px;height:8px;border-radius:50%;background:currentColor}
    li.off{color:var(--negative)} li em{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
    li.part{color:var(--spt)} li.part path{stroke-dasharray:7 5} .go li.ok path{animation:beat 2.6s linear var(--d) infinite} @keyframes beat{to{transform:translateX(118px)}}
    path.co,circle.co{stroke:var(--co)} path.iv,circle.iv{stroke:var(--iv)} path.br,circle.br{stroke:var(--br)} .stop{fill:var(--paper);stroke-width:3.5} .stop.now{fill:var(--br)}
    .map a{transform:none;text-align:center;line-height:1.3;font-size:14px;min-height:44px} .map a b{display:block;font-weight:600} .map a span{position:static;transform:none;font-size:13px;color:var(--sub)} .map a:hover b{color:var(--accent)}
    .map a em{display:table;margin:4px auto 0;padding:2px 10px;border-radius:99px;background:var(--br);color:var(--paper);font-style:normal;font-size:13px;font-weight:600} .tall a,.map .hub{text-align:left} .tall a em{position:absolute;right:0;top:4px;margin:0}
    output{display:block;min-height:20px;margin-top:8px;color:var(--sub);font-size:14px}
    canvas:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
    @media(max-width:619px){:host{--name:128px}.fill text{display:none}}`;

  customElements.define('page-art', class extends HTMLElement {
    static observedAttributes = ['data-v', 'kind'];
    constructor() {
      super();
      this.attachShadow({mode: 'open'}).innerHTML = `<style>${css}</style><section></section>`;
      this.stage = this.shadowRoot.querySelector('section');
      this.seen = '';
      this.hover = -1;
    }
    connectedCallback() {
      this.watch = new ResizeObserver(() => this.render());
      this.watch.observe(this);
      this.motion = new MutationObserver(() => this.stage.classList.toggle('go', !still()));
      this.motion.observe(root, {attributes: true, attributeFilter: ['class']});
      this.theme = () => {this.seen = ''; this.render();};
      addEventListener('nskn-theme', this.theme);
      this.stage.classList.toggle('go', !still());
    }
    disconnectedCallback() {this.watch.disconnect(); this.motion.disconnect(); removeEventListener('nskn-theme', this.theme); cancelAnimationFrame(this.frame);}
    attributeChangedCallback() {if (this.isConnected) this.render();}
    render() {
      const kind = this.getAttribute('kind'), raw = this.getAttribute('data-v'), w = this.clientWidth, h = this.clientHeight;
      const fresh = raw !== this.raw;
      // A plain re-render of the page sends the same data again: keep the drawing.
      const key = [kind, raw, w, kind === 'certificate' ? h : ''].join('|');
      if (key === this.seen || !w) return;
      this.seen = key; this.raw = raw;
      let v = null;
      try {v = JSON.parse(raw);} catch {}
      if (v === null || v === undefined || (Array.isArray(v) && !v.length)) {this.stage.textContent = ''; return;}
      big = +this.getAttribute('data-size') || 0;
      if (kinds[kind]) {this.stage.innerHTML = kinds[kind](v, w, h); return;}
      if (paints[kind]) this.paint(paints[kind], v, w, fresh);
    }
    paint(make, v, w, fresh) {
      let canvas = this.stage.querySelector('canvas');
      if (!canvas) {this.stage.innerHTML = '<canvas aria-hidden="true"></canvas>'; canvas = this.stage.firstChild;}
      const style = getComputedStyle(this), color = {}, read = k => color[k] ||= style.getPropertyValue(k).trim();
      const c = canvas.getContext('2d'), ratio = min(devicePixelRatio || 1, 2);
      const size = big;
      const show = t => {
        big = size;
        const plan = make(c, w, v, read, this.hover, t);
        if (canvas.width !== round(w*ratio) || canvas.height !== round(plan.H*ratio)) {canvas.width = round(w*ratio); canvas.height = round(plan.H*ratio); canvas.style.cssText = `width:${w}px;height:${plan.H}px`;}
        c.setTransform(ratio, 0, 0, ratio, 0, 0);
        c.clearRect(0, 0, w, plan.H);
        plan.draw();
        return plan;
      };
      cancelAnimationFrame(this.frame);
      const plan = show(1);
      if (plan.moving && fresh && !still()) {
        const start = performance.now(), run = 700 + v.length*160;
        const tick = now => {const t = min(1, (now-start)/run); show(t*(v.length*.5+.5)/1 + (t === 1 ? 9 : 0)); if (t < 1) this.frame = requestAnimationFrame(tick);};
        this.frame = requestAnimationFrame(tick);
      }
      if (!plan.at) return;
      let out = this.stage.querySelector('output');
      if (!out) {out = document.createElement('output'); out.setAttribute('aria-live', 'off'); this.stage.append(out);}
      const hint = this.getAttribute('data-hint') || '';
      const pick = i => {if (i === this.hover) return; this.hover = i; show(1); out.textContent = i < 0 ? hint : plan.say(i);};
      out.textContent = hint;
      canvas.removeAttribute('aria-hidden'); canvas.tabIndex = 0; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', this.getAttribute('data-label') || '');
      canvas.onpointermove = canvas.onpointerdown = e => {const b = canvas.getBoundingClientRect(); pick(plan.at(e.clientX-b.left, e.clientY-b.top));};
      canvas.onpointerleave = e => {if (e.pointerType === 'mouse') pick(-1);};
      canvas.onblur = () => pick(-1);
      canvas.onkeydown = e => {
        const go = {ArrowRight: 1, ArrowLeft: -1}[e.key];
        if (!go) return;
        e.preventDefault(); out.setAttribute('aria-live', 'polite');
        pick(max(0, min(v.length-1, this.hover+go)));
      };
    }
  });

  // ---- Markets: the sky behind the skyline follows the New York trading day, never prices.
  if (/^\/finance\/(overview\/)?(index\.html)?$/.test(location.pathname)) {
    const light = () => {
      const F = window.F; if (!F || !F.nyParts) return;
      const now = F.nyParts(), open = 570, close = F.closeMins(now.iso), day = F.tradingDay(now.iso), m = now.mins;
      const sky = !day || m < 240 || m >= 1200 ? 'night' : m < open ? 'dawn' : m < close ? 'day' : 'dusk';
      // The sun crosses from the open to the close; the moon does the rest of the clock.
      const part = sky === 'day' ? (m-open)/(close-open) : sky === 'dawn' ? .06 : sky === 'dusk' ? .94 : ((m-1200+1440)%1440)/480;
      root.style.setProperty('--sun-x', (8 + 84*min(1, part)).toFixed(1) + '%');
      root.style.setProperty('--sun-y', (74 - 56*sin(PI*min(1, part))).toFixed(1) + '%');
      if (root.dataset.sky !== sky) {root.dataset.sky = sky; dispatchEvent(new Event('nskn-theme'));}
    };
    document.addEventListener('DOMContentLoaded', light); light();
    setInterval(light, 60000);
  }
}
