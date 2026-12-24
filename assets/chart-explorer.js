// A separate plot surface keeps the original price series, range handlers and filing links intact.
window.quoteExplorer=(host,q,range,svg)=>{
 const ch=q?.charts?.[range],card=host.parentElement;
 const legacy=[...card.children].slice(0,2);
 const ready=svg&&ch?.c?.length>1&&ch.t.length===ch.c.length&&ch.c.every(Number.isFinite)&&ch.t.every(Number.isFinite);
 if(!ready){
  if(host.shadowRoot){host.shadowRoot.querySelector('dialog')?.close();Extra.clear(host)}
  host.renderQuote=null;
  legacy.forEach(el=>el.style.removeProperty('display'));return
 }
 legacy.forEach(el=>el.style.setProperty('display','none','important'));
 if(host.renderQuote&&host.symbol===q.sym){host.renderQuote(q,range,svg);return}
 host.symbol=q.sym;
 const root=Extra.root(host,'plot'+q.sym,`
 <style>
 :host{display:block;order:0;min-width:0}
 dialog{background:var(--paper);color:var(--ink);width:100vw;height:100dvh;max-width:none;max-height:none;border:none;padding:clamp(14px,4vw,60px);margin:0}
 dialog::backdrop{background:#12151d80}
 dialog[open]{display:flex;flex-direction:column}dialog #panel{flex:1;display:flex;flex-direction:column;min-height:0}dialog #box{flex:1;min-height:170px}
 .head,.foot,.keys,.tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 .head,.foot{justify-content:space-between}
 .head{margin:4px 0 14px}.tools{gap:5px}
 .keys{font-size:15px;font-weight:650;gap:16px}
 .keys span{white-space:nowrap}.keys span:before{content:'';display:inline-block;border-top:3px var(--dash,solid) var(--line);width:20px;margin-right:7px;vertical-align:4px}
 #box{position:relative;isolation:isolate}
 #plot{height:clamp(260px,25vw,380px);cursor:crosshair;touch-action:pan-y;user-select:none;position:relative;outline-offset:4px}
 dialog #plot{height:100%}
 svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
 text{font:12px var(--sans);fill:var(--sub);font-variant-numeric:tabular-nums}.tag{fill:var(--paper);font-weight:650}
 .tip{position:absolute;top:0;pointer-events:none;z-index:3;background:var(--ink);color:var(--paper);padding:3px 9px;border-radius:7px;font:500 13px/1.4 var(--sans);white-space:pre;font-variant-numeric:tabular-nums}
 .foot{border-top:1px solid var(--hair);padding:10px 0}
 #ranges{display:flex;gap:2px;flex:1;justify-content:flex-end;position:relative}
 #thumb{position:absolute;inset:0 auto 0 0;border-radius:8px;background:var(--ink);transition:transform .22s ease,width .22s ease}
 #ranges button{border:none;background:none;padding:0;min-width:0;flex:1;max-width:52px;border-radius:8px;color:var(--sub)}
 #ranges button{position:relative}#ranges button[aria-pressed=true]{background:none;color:var(--paper)}
 button,select{min-height:38px;font-size:14px;padding:0 12px}
 .flags button{position:absolute;transform:translateX(-50%);padding:0;font-size:12px;font-weight:700;min-height:24px;width:24px;bottom:26px;color:var(--accent);background:var(--paper);border-color:var(--mid)}
 .flags button:after{content:'';position:absolute;inset:-8px -3px}
 #read{font-size:14px;min-height:26px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-variant-numeric:tabular-nums}
 #read button{font-size:13px;min-height:30px}
 .hint{font-size:13px;color:var(--sub);margin:6px 0 8px}
 #expand{font-size:18px;width:40px;padding:0}
 @media(max-width:700px){#ranges{flex-basis:100%;justify-content:space-between}#ranges button{min-height:44px}.head{margin-bottom:6px}.keys{gap:10px}.tools{margin-left:auto}.tools select,#expand{min-height:44px}.tools select{font-size:16px}#expand{width:44px}#plot{height:264px}}
 @media(max-height:480px){dialog{padding:10px 16px}dialog .head{margin:0 0 4px}dialog #read{min-height:0;margin:2px 0}dialog .foot{padding:4px 0}}
 </style>
 <div id="inline"></div><dialog aria-label="Expanded price chart"></dialog>
 <div id="panel"><div class="head"><div class="keys"></div><div class="tools"><select aria-label="Compare price performance"></select><button id="expand" aria-label="Expand chart" title="Expand chart">⛶</button></div></div>
 <div id="box"><div id="plot" tabindex="0" role="slider" aria-label="Inspect prices. Hold Shift and use arrow keys to measure a return."><svg aria-hidden="true"></svg><div class="tip" hidden></div></div><div class="flags"></div></div>
 <div id="read" aria-live="polite"></div><div class="foot"><b id="change"></b><div id="ranges"><i id="thumb"></i></div></div></div>`);
 if(!root)return;
 const $=s=>root.querySelector(s),plot=$('#plot'),tip=$('.tip'),compare=$('select'),modal=$('dialog'),panel=$('#panel');
 const esc=Extra.esc,et='America/New_York',day=new Intl.DateTimeFormat('en-CA',{timeZone:et});
 const stamp=t=>day.format(t*1000);
 const money=v=>v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const pct=v=>(v>0?'+':'')+v.toFixed(2)+'%';
 const green='var(--accent)',purple='var(--peer)';
 panel.style.setProperty('--peer',document.documentElement.dataset.home==='dark'?'#c5adff':'#7451c4');
 let stock,period,source,peer,points=[],start=null,end=null,held=false,lastKey,coords,idx,shown=false,press,down;
 const date=(t,short=false)=>new Date(t*1000).toLocaleString('en-US',{timeZone:et,month:'short',day:'numeric',...(['1D','5D'].includes(period)?{hour:'numeric',minute:'2-digit'}:short?{}:{year:'numeric'})});
 const intraday=()=>['1D','5D'].includes(period);
 const calm=()=>NSKN.motion.paused()||matchMedia('(prefers-reduced-motion: reduce)').matches;
 const price=v=>(stock.quote?.currency==='USD'||!stock.quote?.currency?'$':stock.quote.currency+' ')+money(v);
 const delta=(a,b)=>100*(b/a-1);
 const buttons=()=>[...card.querySelectorAll('[aria-label="Chart range"] button')];
 $('#inline').append(panel);
 compare.add(new Option('Compare',''));
 for(const sym of q.peers||[])if(typeof sym==='string'&&/^[A-Z0-9.-]+$/.test(sym)&&sym!==q.sym)compare.add(new Option(sym,sym));
 compare.hidden=compare.length<2;
 compare.onchange=async()=>{
  const symbol=compare.value;peer=null;reset();
  if(!symbol)return;
  $('#read').textContent='Loading '+symbol+'…';
  try{
   const res=await fetch('/data/finance/quotes/'+encodeURIComponent(symbol)+'.json');
   if(!res.ok)throw Error();
   const snapshot=await res.json();if(symbol!==compare.value)return;
   const other=await DC.overlayLive(snapshot);if(symbol!==compare.value)return;
   if(other.sym!==symbol||!other.charts)throw Error();
   peer=other;reset()
  }catch{if(compare.value===symbol){compare.value='';$('#read').textContent='No price history available for '+symbol+'.'}}
 };
 function expand(open){
  if(open){modal.append(panel);modal.showModal()}
  else{modal.close();$('#inline').append(panel)}
  $('#expand').textContent=open?'×':'⛶';
  $('#expand').title=open?'Close expanded chart':'Expand chart';
  $('#expand').setAttribute('aria-label',$('#expand').title);
  $('#expand').focus({preventScroll:true});paint()
 }
 $('#expand').onclick=()=>expand(!modal.open);
 modal.oncancel=e=>{e.preventDefault();expand(false)};
 host.renderQuote=(v,r,s)=>{
  source=s;stock=v;period=r;
  const k=r+JSON.stringify([v.charts[r],v.stats?.dividends,v.eightK]);
  if(lastKey===k)return;
  lastKey=k;
  if(!$('#ranges button'))buttons().forEach((original,i)=>{
   const b=document.createElement('button');b.textContent=original.textContent;b.onclick=()=>buttons()[i].click();$('#ranges').append(b)
  });
  for(const b of root.querySelectorAll('#ranges button'))b.setAttribute('aria-pressed',b.textContent.trim()===r);
  reset()
 };
 function reset(){
  start=end=null;held=shown=false;tip.hidden=true;
  const series=stock.charts[period],other=peer?.charts?.[period];
  const match=t=>intraday()?t:stamp(t);
  const map=new Map(other?.t.map((t,i)=>[match(t),other.c[i]]));
  points=series.t.map((t,i)=>({t,i,a:series.c[i],b:map.get(match(t))}));
  if(peer){
   const shared=points.filter(p=>p.a>0&&Number.isFinite(p.b)&&p.b>0);
   if(shared.length<2){peer=null;compare.value='';reset();$('#read').textContent='No matching timestamps for this range.';return}
   points=shared
  }
  idx=points.length-1;
  plot.setAttribute('aria-valuemin',0);plot.setAttribute('aria-valuemax',idx);
  $('.keys').innerHTML=[stock,peer].filter(Boolean).map((v,i)=>`<span style="--line:${i?purple:green}${i?';--dash:dashed':''}">${esc(v.sym)}</span>`).join('');
  const a=points[0],b=points.at(-1),base=!peer&&period==='1D'&&stock.quote.prev||a.a;
  $('#change').textContent=(peer?stock.sym+' ':'')+pct(delta(base,b.a))+(peer?'   ·   '+peer.sym+' '+pct(delta(a.b,b.b)):period==='1D'?' vs prior close':' over '+period);
  paint(true);read();inspect(idx,false)
 }
 function read(){
  const box=$('#read');box.replaceChildren();
  if(start===null||start===end){
   box.className='hint';box.textContent=(matchMedia('(pointer:coarse)').matches?'Slide to read prices, hold then slide to measure':'Drag to measure')+(peer?' · Price return from first shared date':'')+($('.flags').childElementCount?' · '+[...new Set([...$('.flags').children].flatMap(b=>b.dataset.label.split('|')))].sort().join(' · '):'')+(intraday()?' · ET':'');return
  }
  const a=points[Math.min(start,end)],b=points[Math.max(start,end)];
  box.className='';
  box.textContent=date(a.t)+' → '+date(b.t)+'   ·   '+stock.sym+' '+pct(delta(a.a,b.a))+(peer?'   ·   '+peer.sym+' '+pct(delta(a.b,b.b)):'   ·   '+price(a.a)+' → '+price(b.a));
  const clear=document.createElement('button');clear.textContent='Clear';clear.onclick=()=>{start=end=null;read();inspect(idx,false)};box.append(clear)
 }
// round axis values: 1, 2, 2.5 or 5 times a power of ten
 function ticks(lo,hi,want){
  const raw=(hi-lo)/want,mag=10**Math.floor(Math.log10(raw)),step=mag*[1,2,2.5,5,10].find(k=>k*mag>=raw),out=[];
  for(let v=Math.ceil(lo/step-1e-9)*step;v<=hi+step*1e-6;v+=step)out.push(Math.abs(v)<step*1e-6?0:v);
  return {out,dp:step>=1&&step%1===0?0:step*10%1<1e-6?1:2}
 }
 // date labels sit where a new hour, session, week, month, quarter or year begins on the series itself
 function calendar(room){
  const part=(p,o)=>new Date(p.t*1000).toLocaleString('en-US',{timeZone:et,...o});
  const day=p=>stamp(p.t),mon=p=>day(p).slice(0,7),yr=p=>day(p).slice(0,4),qtr=p=>yr(p)+Math.floor((+day(p).slice(5,7)-1)/3);
  const md=p=>part(p,{month:'short',day:'numeric'}),my=p=>part(p,{month:'short'})+' ’'+yr(p).slice(2);
  const [group,label]=period==='1D'?[p=>part(p,{hour:'numeric'}),p=>part(p,{hour:'numeric'})]:period==='5D'?[day,p=>part(p,{weekday:'short',day:'numeric'})]:period==='1M'?[p=>Math.floor((Date.parse(day(p))/864e5+3)/7),md]:period==='5Y'?[yr,yr]:period==='1Y'?[mon,my]:[mon,my];
  let at=[];points.forEach((p,i)=>{if(i?group(p)!==group(points[i-1]):period==='5D')at.push(i)});
  // a first, partial hour or month is not a boundary, so it gets no label; thin evenly until labels cannot touch
  const every=Math.max(1,Math.ceil(at.length/Math.max(2,Math.floor(room/68))));
  return at.filter((_,i)=>i%every===0).map(i=>[i,label(points[i])])
 }
 function paint(animate=false){
  if(!points.length||!plot.clientWidth)return;
  const w=plot.clientWidth,h=plot.clientHeight,W=w-(peer?70:62),H=h-60,n=points.length,top=peer?70:36;
  const a=points.map(p=>peer?delta(points[0].a,p.a):p.a),b=peer?points.map(p=>delta(points[0].b,p.b)):[];
  const prior=!peer&&period==='1D'&&stock.quote.prev>0?stock.quote.prev:null;
  const lo=Math.min(...a,...b,prior??Infinity,peer?0:Infinity),hi=Math.max(...a,...b,prior??-Infinity,peer?0:-Infinity),span=hi-lo||Math.abs(hi)*.01||1;
  const x=i=>8+(W-8)*i/(n-1),y=v=>top+(hi-v)/span*(H-top-8);
  coords={W,H,x,y,a,b};
  // labels on the right edge: latest values, moved apart if they would touch
  const edge=[[a,green],...(b.length?[[b,purple]]:[])].map(([v,color])=>({y:y(v.at(-1)),color,text:peer?pct(v.at(-1)).replace(/\.(\d)\d%/,'.$1%'):money(v.at(-1))}));
  if(edge[1]&&Math.abs(edge[0].y-edge[1].y)<20){const m=(edge[0].y+edge[1].y)/2,s=edge[0].y<=edge[1].y?-10:10;edge[0].y=m+s;edge[1].y=m-s}
  let html='<defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".18"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>';
  const {out,dp}=ticks(lo,hi,h>420?7:4);
  for(const v of out){
   const Y=y(v),clear=!edge.some(e=>Math.abs(e.y-Y)<16);
   html+=`<path d="M8 ${Y}H${W}" stroke="var(--hair)"${peer&&!v?' stroke="var(--sub)"':''}/>`+(clear?`<text data-y="${Y}" x="${w-2}" y="${Y+4}" text-anchor="end">${v.toLocaleString('en-US',{minimumFractionDigits:dp,maximumFractionDigits:dp})}${peer?'%':''}</text>`:'')
  }
  for(const [j,label] of calendar(W-8)){
   const X=x(j),half=label.length*3.4,at=Math.max(half,Math.min(w-half,X));
   html+=`<path d="M${X} ${top}V${H+4}" stroke="var(--hair)"/><text x="${at}" y="${h-7}" text-anchor="middle">${esc(label)}</text>`
  }
  if(peer)html+=`<path d="M8 ${y(0)}H${W}" stroke="var(--sub)" opacity=".7"/>`;
  if(prior!==null)html+=`<path d="M8 ${y(prior)}H${W}" stroke="var(--sub)" opacity=".7" stroke-dasharray="2 4"/>`;
  for(const [values,color,dash] of [[b,purple,'7 4'],[a,green,'']])if(values.length){
   const d=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join('');
   if(!peer)html+=`<path fill="url(#wash)" d="${d}L${W} ${H}H8Z"/>`;
   html+=`<path d="${d}" stroke="${color}" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-dasharray="${dash}"/>`
  }
  if(prior!==null){
   // name the prior close on whichever side the price stays farther from it
   const far=v=>Math.min(...v.map(p=>Math.abs(y(p)-y(prior)))),k=Math.ceil(n*.35),right=far(a.slice(-k))>far(a.slice(0,k)),Y=y(prior)+(y(prior)>H-18?-6:14);
   html+=`<text x="${right?W-6:12}" y="${Y}" text-anchor="${right?'end':'start'}" stroke="var(--paper)" stroke-width="4" paint-order="stroke">Prior close ${money(prior)}</text>`
  }
  html+='<g id="edge">'+edge.map(e=>`<g data-y="${e.y}"><rect x="${W+3}" y="${e.y-10}" width="${w-W-3}" height="20" rx="5" fill="${e.color}"/><text class="tag" x="${(W+3+w)/2}" y="${e.y+4}" text-anchor="middle">${e.text}</text></g>`).join('')+'</g>';
  $('svg').innerHTML=html+'<g id="brush"></g><g id="cursor"></g>';
  // a plain fade: the line never bends between two ranges
  if(animate&&!calm())$('svg').animate([{opacity:.15},{opacity:1}],{duration:200,easing:'ease-out'});
  const on=$('#ranges button[aria-pressed=true]');
  if(on){$('#thumb').style.transition=animate&&!calm()?'':'none';$('#thumb').style.width=on.offsetWidth+'px';$('#thumb').style.transform=`translateX(${on.offsetLeft}px)`}
  $('.flags').replaceChildren();
  const markers=[...(stock.eightK||[]).filter(e=>/\b2\.02\b/.test(e.items)).map(e=>[e.date,'E','E · Results filing']),...Object.entries(stock.stats?.dividends||{}).map(([t,v])=>[stamp(+t),'D','D · Ex-dividend',v])];
  // events too close to stand apart share one marker, so none is left out
  const placed=[],stamps=points.map(p=>stamp(p.t));
  if(!intraday())for(const [day,kind,label,amount] of markers){
   let j=stamps.indexOf(day);
   if(j<0&&period==='5Y'){j=stamps.findLastIndex(s=>s<day);if(j<0||Date.parse(day)-Date.parse(stamps[j])>6048e5)continue}
   if(j<0)continue;
   placed.push({j,X:x(j),day,kind,label,text:label+' · '+date(Date.parse(day+'T17:00:00Z')/1000)+(amount?' · '+price(+amount):'')})
  }
  const groups=placed.sort((p,q)=>p.X-q.X).map(m=>[m]),mid=g=>g.reduce((s,m)=>s+m.X,0)/g.length;
  for(let i=1;i<groups.length;)if(mid(groups[i])-mid(groups[i-1])<30){groups[i-1].push(...groups.splice(i,1)[0]);i=Math.max(1,i-1)}else i++;
  for(const g of groups){
   const flag=document.createElement('button'),kinds=[...new Set(g.map(m=>m.kind))],j=g.at(-1).j;
   flag.textContent=g.length>1?g.length:g[0].kind;flag.dataset.label=[...new Set(g.map(m=>m.label))].join('|');
   flag.style.left=Math.max(12,mid(g))+'px';
   flag.title=g.map(m=>m.text).join('\n');flag.setAttribute('aria-label',flag.textContent+(g.length>1?' events: ':': ')+g.map(m=>m.text).join('; '));
   flag.onclick=()=>{inspect(j);$('#read').className='';$('#read').textContent=g.map(m=>m.text).join('   ·   ');const note=card.querySelector('[data-extra=events]')?.shadowRoot?.querySelector('details');if(kinds.includes('E')&&note)note.open=true};
   $('.flags').append(flag)
  }
  inspect(idx,shown)
 }
 function inspect(j,show=true){
  if(!coords)return;
  idx=j;shown=show;
  const {W,H,x,y,a,b}=coords,p=points[j],X=x(j),Y=y(a[j]);
  const text=date(p.t)+(intraday()?' ET':'')+(peer?'\n'+stock.sym+' '+pct(a[j])+' · '+price(p.a)+'\n'+peer.sym+' '+pct(b[j])+' · '+price(p.b):'  ·  '+price(p.a));
  plot.setAttribute('aria-valuenow',j);plot.setAttribute('aria-valuetext',text);
  source.setAttribute('aria-valuenow',p.i);
  const brush=$('#brush');
  brush.innerHTML=start!==null&&start!==end?`<rect x="${x(Math.min(start,end))}" width="${Math.abs(x(start)-x(end))}" height="${H}" fill="var(--accent)" opacity=".12"/>`+[start,end].map(i=>`<path d="M${x(i)} 0V${H}" stroke="var(--accent)"/>`).join(''):'';
  tip.hidden=!show;$('#cursor').innerHTML='';
  for(const el of root.querySelectorAll('svg [data-y]'))el.style.opacity=show&&!peer&&Math.abs(el.dataset.y-Y)<18?0:1;
  if(!show)return;
  const w=plot.clientWidth;
  $('#cursor').innerHTML=`<path d="M${X} 0V${H}" stroke="var(--ink)" opacity=".55"/>`+(peer?'':`<path d="M8 ${Y}H${W}" stroke="var(--ink)" opacity=".35" stroke-dasharray="3 4"/><rect x="${W+3}" y="${Y-10}" width="${w-W-3}" height="20" rx="5" fill="var(--ink)"/><text class="tag" x="${(W+3+w)/2}" y="${Y+4}" text-anchor="middle">${money(p.a)}</text>`)+`<circle cx="${X}" cy="${Y}" r="5" fill="${green}" stroke="var(--paper)" stroke-width="2"/>`+(b.length?`<rect x="${X-5}" y="${y(b[j])-5}" width="10" height="10" fill="${purple}" stroke="var(--paper)" stroke-width="2"/>`:'');
  // the label rides in the empty band above the line, so it never covers a price
  tip.textContent=text;
  tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,X-tip.offsetWidth/2))+'px'
 }
 const index=e=>Math.max(0,Math.min(points.length-1,Math.round((e.clientX-plot.getBoundingClientRect().left-8)/(coords.W-8)*(points.length-1))));
 // Mouse: move to read, drag to measure. Touch: slide to read, hold then slide to measure; an up or down swipe still scrolls the page.
 plot.onpointerdown=e=>{
  if(e.button!==0)return;
  plot.setPointerCapture(e.pointerId);const j=index(e);
  if(e.pointerType==='touch'){
   held='read';down=e.clientX;
   press=setTimeout(()=>{held='measure';start=end=idx;navigator.vibrate?.(8);read();inspect(idx)},380);
   return inspect(j)
  }
  held='measure';start=end=j;inspect(j);read()
 };
 plot.onpointermove=e=>{
  if(e.pointerType==='touch'&&!held)return;
  const j=index(e);
  if(held==='read'&&Math.abs(e.clientX-down)>8)clearTimeout(press);
  if(held==='measure'&&end!==j){end=j;read()}
  if(j!==idx||!shown||held==='measure')inspect(j)
 };
 plot.onpointerup=e=>{clearTimeout(press);if(held==='measure'){end=index(e);inspect(end);read()}held=false};
 plot.onpointercancel=()=>{clearTimeout(press);if(held==='measure')start=end=null;held=false;inspect(idx,false);read()};
 plot.onpointerleave=e=>{if(!held&&e.pointerType!=='touch')inspect(idx,false)};
 plot.onblur=()=>inspect(idx,false);
 plot.onfocus=()=>{if(plot.matches(':focus-visible'))inspect(idx)};
 plot.onkeydown=e=>{
  if(e.key==='Escape'&&start!==null){e.preventDefault();start=end=null;inspect(idx);read();return}
  const leap=Math.max(2,Math.round(points.length/10)),next={Home:0,End:points.length-1,ArrowLeft:idx-1,ArrowRight:idx+1,PageDown:idx-leap,PageUp:idx+leap}[e.key];
  if(next===undefined)return;e.preventDefault();
  const j=Math.min(points.length-1,Math.max(0,next));
  if(e.shiftKey){start??=idx;end=j}else start=end=null;
  inspect(j);read()
 };
 new ResizeObserver(()=>paint()).observe(plot);
 host.renderQuote(q,range,svg)
};
