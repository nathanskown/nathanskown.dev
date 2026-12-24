// Compare season accuracy across leagues, then inspect overlapping windows within a league.
window.pageExtra=c=>{
 const data=c.accuracy,host=document.querySelector('[data-extra=accuracy]');
 if(!host)return;
 if(!data?.stats?.decided){Extra.clear(host);return}
 const {lg,stats,leagues}=data,all=lg==='all',esc=Extra.esc;
 const rows=leagues.filter(l=>l.stats?.decided);
 const pct=(hits,n)=>(100*hits/n).toFixed(1)+'%';
 const num=n=>n.toLocaleString('en-US');
 const excluded=stats.n-stats.decided;
 const root=Extra.root(host,lg+data.updated+stats.n,`
 <style>
 :host{--fire:var(--accent);--soft:color-mix(in srgb,var(--fire) 7%,var(--paper));font-variant-numeric:tabular-nums;margin:0 0 24px}
 .top,.line,.options{display:flex;align-items:center;justify-content:space-between;gap:12px}
 .top{padding:10px 0 20px;flex-wrap:wrap}
 .figure{display:flex;align-items:center;gap:18px}
 .figure strong{font:650 clamp(42px,5.6vw,78px)/1 var(--sans);letter-spacing:-.065em;color:var(--ink)}
 .figure b{font-size:17px}
 small,.hint{display:block;font-size:14px;color:var(--sub)}
 .options{gap:3px;border:1px solid var(--edge);border-radius:30px;padding:3px}
 .options button{font-size:14px;min-height:36px;border:none;background:transparent;padding:0 14px}
 .options button[aria-pressed=true]{background:var(--ink);color:var(--paper)}
 .board{border-top:1px solid var(--edge)}
 .league,.titles{display:grid;grid-template-columns:14% 14% 15% 1fr 14% 24px;align-items:center;gap:10px;width:100%;text-align:left}
 .titles{font-size:13px;color:var(--sub);padding:10px 12px}
 button.league{border:0;border-bottom:1px solid var(--hair);border-radius:0;min-height:64px;background:none;padding:5px 12px;font-size:17px}
 button.league:hover,button.league:focus-visible{background:var(--soft)}
 .league strong{font-size:21px;letter-spacing:-.03em}
 .league span,.titles span{text-align:right}
 .league em{font:500 15px var(--sans);color:var(--sub)}
 .league svg{height:48px;width:100%;display:block;overflow:visible}
 .line{flex-wrap:wrap;margin-bottom:12px}.line b{color:var(--fire)}
 .plot{height:230px;position:relative;touch-action:pan-y;cursor:crosshair}
 .plot svg{display:block;width:100%;height:100%;overflow:visible}
 .plot text{fill:var(--sub);font:12px var(--sans)}
 .hint{margin:14px 0 20px}
 .history{display:flex;gap:4px;overflow:auto;padding:4px 0 8px}
 .history button{flex:1;min-width:26px;border-radius:7px;padding:0;font-size:14px}
 .history .right{background:var(--soft);color:var(--fire);border:1px solid var(--mid)}
 .history button[aria-pressed=true]{background:var(--ink);color:var(--paper);border-color:var(--ink)}
 .result{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;padding:12px 0}
 .result a{margin-left:auto}
 @media(max-width:650px){
 .figure{gap:12px}.figure b{font-size:15px}small,.hint{font-size:13px}
 .league,.titles{grid-template-columns:56px 55px 1fr 52px 12px;gap:5px}
 .league em,.titles em{display:none}
 .titles,button.league{padding-left:0;padding-right:0}
 .titles{font-size:12px}button.league,.league strong{font-size:14px}
 .options{margin-left:auto}.history{gap:2px}.options button{padding:0 10px}
 .plot{height:185px}.result a{margin-left:0}
 }
 </style>
 <div class="top"><div class="figure"><strong>${pct(stats.hits,stats.decided)}</strong><div><b>Season accuracy</b><small>${num(stats.hits)} of ${num(stats.decided)} picks correct</small></div></div>
 <div><small>Rolling window</small><div class="options" role="group" aria-label="Rolling window"></div></div></div>
 <div class="board"></div>
 <p class="hint"></p><div class="recent"></div>`);
 if(!root)return;
 const $=s=>root.querySelector(s);
 const board=$('.board');
 const choices=[10,25,50,100].filter(w=>rows.some(l=>l.stats.decided>=w));
 let size=choices.includes(c.accuracySize)?c.accuracySize:choices.includes(50)?50:choices.at(-1);
 if(!size) $('.options').parentElement.hidden=true;
 for(const w of choices){
  const b=document.createElement('button');b.textContent=w;b.setAttribute('aria-label',w+' picks');
  b.onclick=()=>{size=c.accuracySize=w;render()};$('.options').append(b)
 }
 function rolling(l){
  const bits=l.grid.replace(/[^01]/g,'');
  if(!size||bits.length!==l.stats.decided||bits.length<size)return [];
  const points=[];let h=0;
  for(let i=0;i<bits.length;i++){
   h+=Number(bits[i]);if(i>=size)h-=Number(bits[i-size]);
   if(i>=size-1)points.push({i:i+1,h,p:h/size})
  }
  return points
 }
 function draw(pts,W,H,mini=false){
  const pad=mini?2:8,x=i=>pad+(W-pad*2)*(pts.length===1?1:i/(pts.length-1));
  const lower=mini?0:Math.min(.4,Math.floor(Math.min(...pts.map(t=>t.p))*10)/10);
  const y=p=>pad+(1-p)/(1-lower)*(H-pad*2);
  const d=pts.map((t,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(t.p).toFixed(1)).join('');
  const line=`<path d="M0 ${y(.5)}H${W}" stroke="var(--sub)" opacity=".4" stroke-dasharray="3 4"/>
  <path d="${d}L${x(pts.length-1)} ${H}H${pad}Z" fill="var(--fire)" opacity=".08"/>
  <path d="${d}" fill="none" stroke="var(--fire)" stroke-width="${mini?1.6:2.2}" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
  <circle cx="${x(pts.length-1)}" cy="${y(pts.at(-1).p)}" r="${mini?3:4}" fill="var(--fire)"/>`;
  return {line,x,y,lower}
 }
 let redraw;
 host.resize?.disconnect();
 host.resize=new ResizeObserver(()=>redraw?.());
 host.resize.observe(board);
 function render(){
  redraw=null;
  for(const b of $('.options').children)b.setAttribute('aria-pressed',Number(b.textContent)===size);
  const note=excluded?' Excludes '+num(excluded)+' ties or toss-ups.':'';
  if(all){
   board.innerHTML='<div class="titles"><div>League</div><div>Season</div><em>Picks</em><div>Trend</div><span>Last '+(size||'—')+'</span></div>';
   for(const l of rows){
    const pts=rolling(l).slice(-90),s=l.stats,b=document.createElement('button');
    b.className='league';
    b.innerHTML=`<b>${esc(l.label)}</b><strong>${pct(s.hits,s.decided)}</strong><em>${num(s.decided)}</em><svg aria-hidden="true" viewBox="0 0 360 48" preserveAspectRatio="none">${pts.length?draw(pts,360,48,true).line:''}</svg><span>${pts.length?pct(pts.at(-1).h,size):'—'}</span><span aria-hidden="true">›</span>`;
    b.onclick=()=>{
     const tab=data.choose.find(t=>t.label===l.label);
     tab?.pick();
     requestAnimationFrame(()=>host.shadowRoot?.querySelector('.plot')?.focus({preventScroll:true}))
    };board.append(b)
   }
   $('.hint').textContent=(size?'Trends show up to 90 recent windows of '+size+' picks. The dashed line marks 50%. Select a league for the full season.':'Select a league for results.')+note;
   return
  }
  const l=rows[0],pts=rolling(l);
  if(!pts.length){board.textContent='More graded picks are needed for this window.';return}
  let index=pts.length-1;
  board.innerHTML='<div class="line" style="margin-top:16px"><h3>Rolling accuracy</h3><b></b></div><div class="plot" tabindex="0" role="slider" aria-label="Explore rolling accuracy" aria-valuemin="0" aria-valuemax="'+index+'"><svg aria-hidden="true"></svg></div>';
  const plot=$('.plot'),svg=$('.plot svg');
  let width;
  function select(i){
   index=Math.min(pts.length-1,Math.max(0,i));redraw()
  }
  redraw=()=>{
   width=plot.clientWidth-42;
   if(width<20)return;
   const height=plot.clientHeight-26,{line,x,y,lower}=draw(pts,width,height);
   const t=pts[index],label='Picks '+(t.i-size+1)+'–'+t.i+' · '+t.h+'/'+size+' correct · '+pct(t.h,size);
   $('.line b').textContent=label;
   plot.setAttribute('aria-valuenow',index);plot.setAttribute('aria-valuetext',label);
   svg.innerHTML=[1,.75,.5,.25,0].filter(v=>v>=lower).map(v=>`<text x="${width+6}" y="${y(v)+4}">${v*100}%</text><path d="M0 ${y(v)}H${width}" stroke="var(--hair)"/>`).join('')+line+
    `<path d="M${x(index)} 0V${height}" stroke="var(--ink)" opacity=".5"/><circle cx="${x(index)}" cy="${y(t.p)}" r="5" fill="var(--ink)" stroke="var(--paper)" stroke-width="2"/><text x="0" y="${height+18}">Pick ${size}</text><text text-anchor="end" x="${width}" y="${height+18}">Pick ${pts.at(-1).i}</text>`
  };
  plot.onpointerdown=plot.onpointermove=e=>select(Math.round((e.clientX-plot.getBoundingClientRect().left-8)/(width-16)*(pts.length-1)));
  plot.onkeydown=e=>{const i={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:pts.length-1}[e.key];if(i!==undefined){e.preventDefault();select(i)}};
  $('.hint').textContent='Each point shows the last '+size+' decided picks in game order.'+note;
  redraw()
 }
 render();
 if(!all&&rows[0]?.recent.length){
  const recent=rows[0].recent.slice(0,10).reverse(),area=$('.recent');
  area.innerHTML='<div class="line"><h3>Recent picks</h3><small>Newest on the right</small></div><div class="history"></div><div class="result" aria-live="polite"></div>';
  recent.forEach((r,i)=>{
   const b=document.createElement('button');b.textContent=r.res==='Right'?'✓':r.res==='Wrong'?'×':'–';
   b.className=r.res==='Right'?'right':'';
   b.setAttribute('aria-label',r.game+', '+r.res);
   b.onclick=()=>{
    for(const other of $('.history').children)other.setAttribute('aria-pressed',other===b);
    $('.result').innerHTML='<b>'+esc(r.final)+'</b><span>'+esc(r.date)+' · '+esc(r.pick)+' ('+esc(r.prob)+') · '+esc(r.res)+'</span><a>Game details ↗</a>';
    $('.result a').href=r.href.replace('Game.dc.html?', '/sports/game/?')
   };
   $('.history').append(b)
  });
  $('.history').lastChild.click()
 }
};
