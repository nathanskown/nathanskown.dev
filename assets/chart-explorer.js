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
 .head,.foot,.keys,.tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 .head,.foot{justify-content:space-between}
 .head{margin:4px 0 14px}.tools{gap:5px}
 .keys{font-size:15px;font-weight:650;gap:16px}
 .keys span:before{content:'';display:inline-block;background:var(--line);width:10px;height:10px;border-radius:50%;margin-right:6px}
 #box{position:relative;isolation:isolate}
 #plot{height:clamp(260px,25vw,380px);cursor:crosshair;touch-action:pan-y;user-select:none;position:relative;outline-offset:4px}
 dialog #plot{height:clamp(260px,68dvh,950px)}
 svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
 text{font:12px var(--sans);fill:var(--sub);font-variant-numeric:tabular-nums}
 .tip{position:absolute;pointer-events:none;z-index:3;background:var(--ink);color:var(--paper);padding:9px 12px;border-radius:10px;font:500 13px/1.55 var(--sans);box-shadow:0 4px 20px #0002;white-space:pre-line;font-variant-numeric:tabular-nums}
 .foot{border-top:1px solid var(--hair);padding:10px 0}
 #ranges{display:flex;gap:2px;flex:1;justify-content:flex-end}
 #ranges button{border:none;background:none;padding:0;min-width:0;flex:1;max-width:52px;border-radius:8px;color:var(--sub)}
 #ranges button[aria-pressed=true]{background:var(--ink);color:var(--paper)}
 button,select{min-height:38px;font-size:14px;padding:0 12px}
 .flags button{position:absolute;transform:translateX(-50%);padding:0;font-size:11px;font-weight:700;min-height:22px;width:22px;bottom:26px;color:var(--accent);background:var(--paper);border-color:var(--mid)}
 #read{font-size:14px;min-height:26px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-variant-numeric:tabular-nums}
 #read button{font-size:13px;min-height:30px}
 .hint{font-size:13px;color:var(--sub);margin:6px 0 8px}
 #expand{font-size:18px;width:40px;padding:0}
 @media(max-width:700px){#ranges{flex-basis:100%;justify-content:space-between}#ranges button{min-height:44px}.head{margin-bottom:6px}.keys{gap:10px}.tools{margin-left:auto}#plot{height:250px}text{font-size:11px}}
 </style>
 <div id="inline"></div><dialog aria-label="Expanded price chart"></dialog>
 <div id="panel"><div class="head"><div class="keys"></div><div class="tools"><select aria-label="Compare price performance"></select><button id="expand" aria-label="Expand chart" title="Expand chart">⛶</button></div></div>
 <div id="box"><div id="plot" tabindex="0" role="slider" aria-label="Inspect prices. Hold Shift and use arrow keys to measure a return."><svg aria-hidden="true"></svg><div class="tip" hidden></div></div><div class="flags"></div></div>
 <div id="read" aria-live="polite"></div><div class="foot"><b id="change"></b><div id="ranges"></div></div></div>`);
 if(!root)return;
 const $=s=>root.querySelector(s),plot=$('#plot'),tip=$('.tip'),compare=$('select'),modal=$('dialog'),panel=$('#panel');
 const esc=Extra.esc,et='America/New_York',day=new Intl.DateTimeFormat('en-CA',{timeZone:et});
 const stamp=t=>day.format(t*1000);
 const money=v=>v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 const pct=v=>(v>0?'+':'')+v.toFixed(2)+'%';
 const green='var(--accent)',purple='var(--peer)';
 panel.style.setProperty('--peer',document.documentElement.dataset.home==='dark'?'#c5adff':'#7451c4');
 let stock,period,source,peer,points=[],start=null,end=null,held=false,lastKey,coords,idx;
 const date=(t,short=false)=>new Date(t*1000).toLocaleString('en-US',{timeZone:et,month:'short',day:'numeric',...(['1D','5D'].includes(period)?{hour:'numeric',minute:'2-digit'}:short?{}:{year:'numeric'})});
 const intraday=()=>['1D','5D'].includes(period);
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
  if(!$('#ranges').children.length)buttons().forEach((original,i)=>{
   const b=document.createElement('button');b.textContent=original.textContent;b.onclick=()=>buttons()[i].click();$('#ranges').append(b)
  });
  for(const b of $('#ranges').children)b.setAttribute('aria-pressed',b.textContent.trim()===r);
  reset()
 };
 function reset(){
  start=end=null;held=false;tip.hidden=true;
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
  $('.keys').innerHTML=[stock,peer].filter(Boolean).map((v,i)=>`<span style="--line:${i?purple:green}">${esc(v.sym)}</span>`).join('');
  const a=points[0],b=points.at(-1),base=!peer&&period==='1D'&&stock.quote.prev||a.a;
  $('#change').textContent=(peer?stock.sym+' ':'')+pct(delta(base,b.a))+(peer?'   ·   '+peer.sym+' '+pct(delta(a.b,b.b)):period==='1D'?' vs prior close':' over '+period);
  paint(true);read();inspect(idx,false)
 }
 function read(){
  const box=$('#read');box.replaceChildren();
  if(start===null||start===end){
   box.className='hint';box.textContent='Drag to measure'+(peer?' · Price return from first shared date':'')+($('.flags').childElementCount?' · '+[...new Set([...$('.flags').children].map(b=>b.dataset.label))].join(' · '):'')+(intraday()?' · ET':'');return
  }
  const a=points[Math.min(start,end)],b=points[Math.max(start,end)];
  box.className='';
  box.textContent=date(a.t)+' → '+date(b.t)+'   ·   '+stock.sym+' '+pct(delta(a.a,b.a))+(peer?'   ·   '+peer.sym+' '+pct(delta(a.b,b.b)):'   ·   '+price(a.a)+' → '+price(b.a));
  const clear=document.createElement('button');clear.textContent='Clear';clear.onclick=()=>{start=end=null;read();inspect(idx,false)};box.append(clear)
 }
 function paint(animate=false){
  if(!points.length||!plot.clientWidth)return;
  const w=plot.clientWidth,h=plot.clientHeight,W=w-62,H=h-60,n=points.length;
  const a=points.map(p=>peer?delta(points[0].a,p.a):p.a),b=peer?points.map(p=>delta(points[0].b,p.b)):[];
  const lo=Math.min(...a,...b),hi=Math.max(...a,...b),span=hi-lo||1;
  const x=i=>8+(W-8)*i/(n-1),y=v=>14+(hi-v)/span*(H-20);
  coords={W,H,x,y,a,b};
  let html='<defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".18"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>';
  for(let i=0;i<=4;i++){
   const v=hi-span*i/4,Y=y(v);
   html+=`<path d="M8 ${Y}H${W}" stroke="var(--hair)" stroke-dasharray="3 4"/><text x="${w-1}" y="${Y+4}" text-anchor="end">${peer?v.toFixed(1)+'%':v.toFixed(hi>1000?0:2)}</text>`
  }
  const steps=w<450?2:4;
  for(let i=0;i<=steps;i++){
   const j=Math.round(i*(n-1)/steps);
   const label=new Date(points[j].t*1000).toLocaleString('en-US',{timeZone:et,...(period==='1D'?{hour:'numeric',minute:'2-digit'}:['1Y','5Y','YTD'].includes(period)?{month:'short',year:'2-digit'}:{month:'short',day:'numeric'})});
   html+=`<text x="${x(j)}" y="${h-7}" text-anchor="${i===0?'start':i===steps?'end':'middle'}">${esc(label)}</text>`
  }
  if(peer&&lo<=0&&hi>=0)html+=`<path d="M8 ${y(0)}H${W}" stroke="var(--sub)" opacity=".55" stroke-dasharray="5 4"/>`;
  for(const [values,color] of [[a,green],[b,purple]])if(values.length){
   const d=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join('');
   if(!peer)html+=`<path fill="url(#wash)" d="${d}L${W} ${H}H8Z"/>`;
   html+=`<path d="${d}" stroke="${color}" fill="none" stroke-width="2.2" stroke-linejoin="round"/><circle cx="${W}" cy="${y(values.at(-1))}" r="4" fill="${color}"/>`
  }
  $('svg').innerHTML=html+'<g id="brush"></g><g id="cursor"></g>';
  if(animate&&!NSKN.motion.paused()&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('svg').animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:280});
  $('.flags').replaceChildren();
  const markers=[...(stock.eightK||[]).filter(e=>/\b2\.02\b/.test(e.items)).map(e=>[e.date,'E','E · Results filing']),...Object.entries(stock.stats?.dividends||{}).map(([t,v])=>[stamp(+t),'D','D · Ex-dividend',v])];
  const used=[];
  if(!intraday())for(const [day,kind,label,amount] of markers){
   const j=points.findIndex(p=>stamp(p.t)===day);
   if(j<0||used.some(t=>Math.abs(t-x(j))<24))continue;
   used.push(x(j));const flag=document.createElement('button');
   flag.textContent=kind;flag.dataset.label=label;flag.style.left=Math.max(12,x(j))+'px';
   flag.title=label+' · '+day+(amount?' · '+price(+amount):'');flag.setAttribute('aria-label',flag.title);
   flag.onclick=()=>{inspect(j);tip.textContent+='\n'+flag.title;const note=card.querySelector('[data-extra=events]')?.shadowRoot?.querySelector('details');if(kind==='E'&&note)note.open=true};
   $('.flags').append(flag)
  }
  inspect(idx,false)
 }
 function inspect(j,show=true){
  if(!coords)return;
  idx=j;
  const {W,H,x,y,a,b}=coords,p=points[j],X=x(j),Y=y(a[j]);
  const text=date(p.t)+(intraday()?' ET':'')+'\n'+stock.sym+'  '+price(p.a)+(peer?'  '+pct(a[j])+'\n'+peer.sym+'  '+price(p.b)+'  '+pct(b[j]):'');
  plot.setAttribute('aria-valuenow',j);plot.setAttribute('aria-valuetext',text);
  source.setAttribute('aria-valuenow',p.i);
  const brush=$('#brush');
  brush.innerHTML=start!==null&&start!==end?`<rect x="${x(Math.min(start,end))}" width="${Math.abs(x(start)-x(end))}" height="${H}" fill="var(--accent)" opacity=".12"/>`+[start,end].map(i=>`<path d="M${x(i)} 0V${H}" stroke="var(--accent)"/>`).join(''):'';
  tip.hidden=!show;$('#cursor').innerHTML='';
  if(!show)return;
  $('#cursor').innerHTML=`<path d="M${X} 0V${H}M8 ${Y}H${W}" stroke="var(--sub)" stroke-dasharray="4 4"/>`+[a,b].filter(line=>line.length).map((line,i)=>`<circle cx="${X}" cy="${y(line[j])}" r="5" fill="${i?purple:green}" stroke="var(--paper)" stroke-width="2"/>`).join('');
  tip.textContent=text;
  tip.style.left=Math.max(0,Math.min(plot.clientWidth-tip.offsetWidth,X>W/2?X-tip.offsetWidth-12:X+12))+'px';
  tip.style.top=Math.max(0,Math.min(H-tip.offsetHeight,Y-tip.offsetHeight/2))+'px'
 }
 const index=e=>Math.max(0,Math.min(points.length-1,Math.round((e.clientX-plot.getBoundingClientRect().left-8)/(coords.W-8)*(points.length-1))));
 plot.onpointerdown=e=>{if(e.button!==0)return;plot.setPointerCapture(e.pointerId);held=true;start=end=index(e);inspect(start);read()};
 plot.onpointermove=e=>{if(held){end=index(e);read()}inspect(index(e))};
 plot.onpointerup=e=>{if(held){held=false;end=index(e);inspect(end);read()}};
 plot.onpointercancel=()=>{held=false;start=end=null;inspect(idx,false);read()};
 plot.onpointerleave=()=>{if(!held)inspect(idx,false)};
 plot.onblur=()=>inspect(idx,false);
 plot.onfocus=()=>inspect(idx);
 plot.onkeydown=e=>{
  if(e.key==='Escape'&&start!==null){e.preventDefault();plot.onpointercancel();return}
  const next={Home:0,End:points.length-1,ArrowLeft:idx-1,ArrowRight:idx+1}[e.key];
  if(next===undefined)return;e.preventDefault();
  const j=Math.min(points.length-1,Math.max(0,next));
  if(e.shiftKey){start??=idx;end=j}else start=end=null;
  inspect(j);read()
 };
 new ResizeObserver(()=>paint()).observe(plot);
 host.renderQuote(q,range,svg)
};
