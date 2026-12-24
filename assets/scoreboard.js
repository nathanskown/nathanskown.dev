// Game importance (Scores): for each NFL team the visitor follows, mark the game on screen that moves its division chances most.
window.pageExtra = c => {
  if(document.documentElement.classList.contains("modern")) scoreFlows(c);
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

// Keep summaries on demand. Each row uses only the board until opened.
function scoreFlows(c){
 const state=c.state, events=new Map();
 for(const [key,b] of Object.entries(state.boards||{})){
  for(const e of b?.events||[])events.set(key.split(':')[0]+':'+e.id,e)
 }
 for(const host of document.querySelectorAll('[data-extra=flow]')){
  const card=host.closest('[data-game]'),lg=host.dataset.lg,id=card?.dataset.game;
  if(!id){Extra.clear(host);continue}
  const e=events.get(lg+':'+id);
  if(!e?.home||!e.away||e.off||!['post','in'].includes(e.state)){Extra.clear(host);continue}
  const teams=[e.away,e.home], scores=teams.map(t=>t.score);
  const running=e.state==='in', was=host.shadowRoot?.querySelector('details')?.open;
  const gap=Math.abs(+scores[0]- +scores[1]),close=gap<=({nba:5,ncaab:5,nfl:8,ncaaf:8,mlb:1,nhl:1}[lg]??0);
  const prev=host.last;
  // The highest score seen for each side: a correction, or the same points restored after one, passes quietly.
  const top=scores.map((s,i)=>Math.max(+s||0,prev?.id===id?prev.top[i]:0));
  host.last={id,scores,top};
  if(prev?.id===id&&!NSKN.motion.paused()&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   card.querySelectorAll('.s-line').forEach((row,i)=>{
    if(!(top[i]>prev.top[i]))return;
    row.querySelector('.s-sc')?.animate([{color:'var(--accent)',transform:'translateY(40%)',opacity:.2},{color:'var(--accent)',transform:'none',opacity:1,offset:.25},{color:'var(--accent)',offset:.7},{}],{duration:1400,easing:'ease-out'});
    row.querySelector('.s-tc')?.animate([{transform:'none'},{transform:'scaleX(2.6)',offset:.25},{transform:'scaleX(2.6)',offset:.7},{transform:'none'}],{duration:1400,easing:'ease-out'});
   });
  const same=prev?.id===id;
  const key=JSON.stringify([id,scores,e.detail,teams.map(t=>t.lines),!!state.models?.[lg]?.teams]);
  if(!host.bound){host.addEventListener('click',ev=>ev.stopPropagation());host.bound=true}
  const root=Extra.root(host,key,`<style>
  :host{cursor:auto}summary{display:flex;align-items:center;gap:10px;list-style:none;cursor:pointer;min-height:44px;font-size:14px;font-weight:600;color:var(--accent)}
  summary::-webkit-details-marker{display:none}summary:after{content:'+';font-size:20px;margin-left:auto}details[open] summary:after{content:'−'}
  summary{position:absolute;right:0;top:52px;width:112px;gap:6px;white-space:nowrap;font-size:var(--fs-sm,13px)}
  summary span{display:none}
  article{padding:12px 16px 16px;background:color-mix(in srgb,var(--ink) 4%,var(--paper));border-radius:12px;margin:2px 0 12px}
  table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums;text-align:right}th:first-child{text-align:left}td,th{padding:3px 5px}thead{color:var(--sub)}.scroll{overflow:auto}
  small{color:var(--sub);display:block;font-size:13px}#flow{margin-top:12px}
  .facts{display:flex;flex-wrap:wrap;gap:4px 22px;font-size:14px}.facts b{font-variant-numeric:tabular-nums}
  #plot{position:relative;height:190px;margin:10px 0 0;cursor:crosshair;touch-action:pan-y;user-select:none}#plot:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
  #plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}#plot text{font:12px var(--sans);fill:var(--sub);font-variant-numeric:tabular-nums}#plot .who{font-weight:700;stroke:color-mix(in srgb,var(--ink) 4%,var(--paper));stroke-width:4px;paint-order:stroke}
  #now{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:8px;margin-top:8px;min-height:64px}#now button{padding:0;width:44px}
  #now b{display:block;font-size:15px;font-variant-numeric:tabular-nums}#now span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;line-height:1.35;color:var(--sub);min-height:36px}
  .set{margin:10px 0 2px}.set button{min-height:44px;padding:0 14px;font-size:14px}.end{margin-top:6px;flex-wrap:nowrap}.end small{flex:1}.end button{font-size:14px}
  </style><details><summary>Game flow ${close?'<span>'+(gap?(running?'Within ':'Decided by ')+gap+(['mlb','nhl'].includes(lg)?(lg==='mlb'?' run':' goal'):' point')+(gap===1?'':'s'):'Tied')+'</span>':''}</summary><article></article></details>`);
  if(!root)continue;
  const d=root.querySelector('details'), box=root.querySelector('article');
  const esc=Extra.esc;
  function lines(pair){
   const n=Math.max(...pair.map(t=>t.lines?.length||0));
   if(!n)return '';
   return '<div class="scroll"><table aria-label="Scoring by period"><thead><tr><th>Team</th>'+Array.from({length:n},(_,i)=>'<th>'+(i+1)+'</th>').join('')+'<th>Total</th></tr></thead><tbody>'+pair.map((t,i)=>'<tr><th>'+esc(t.abbr)+'</th>'+Array.from({length:n},(_,j)=>'<td>'+esc(t.lines[j]||'–')+'</td>').join('')+'<th>'+esc(scores[i])+'</th></tr>').join('')+'</tbody></table></div>'
  }
  let loaded=false;
  // While a live game refreshes, the last drawing stays up until the new one is ready.
  if(host.flow?.id!==id)host.flow={id,html:'',view:'lead',pick:null};
  d.ontoggle=async()=>{
   if(!d.open||loaded)return;
   loaded=true;
   box.innerHTML=lines(teams)+(host.flow.html||'<small>Loading game flow…</small>');
   try{
    const [g,log]=await Promise.all([SD.summary(lg,id),SD.data('track/pregame_'+lg+'.json').catch(()=>null)]);
    const pair=[g.away,g.home],f=log?.games?.[id],model=state.models?.[lg];
    const flow=gameFlow(lg,g);
    box.innerHTML=(lines(pair)||lines(teams))+'<div id="flow"></div><div class="row end"><small id="note"></small><button id="shut">Close</button></div>';
    root.querySelector('#shut').onclick=()=>{d.open=false;root.querySelector('summary').focus({preventScroll:true})};
    const stage=root.querySelector('#flow');
    if(!flow){stage.innerHTML='<small>'+(box.querySelector('table')?'Only period scores are on file for this game.':'No scoring detail is on file for this game.')+'</small>';host.flow.html='';return}
    const fits=f&&String(f[0])===String(g.home.id)&&String(f[1])===String(g.away.id)&&model?.teams&&g.scoring?.length;
    const odds=fits?SD.wpSeries(model,lg,g,{pHome:f[2],margin:f[3]}):null;
    drawFlow(stage,flow,pair,g,odds?.pts.length>2&&odds.marks.length?{...odds,start:f[2]}:null,host.flow,esc);
    host.flow.html='<div id="flow">'+stage.innerHTML+'</div><div class="row end"><small>'+esc(root.querySelector('#note').textContent)+'</small><button disabled>Close</button></div>'
   }catch(error){console.error(error);box.innerHTML=(lines(teams)||'')+'<small>Game flow unavailable.</small>';loaded=false}
  };
  if(same&&was)d.open=true
 }
}

// ---- Game flow: the score as it was after every recorded score, and nothing in between.
// Where the feed has no scoring plays, the lead after each period; without either, nothing is drawn.
function gameFlow(lg,g){
 const sport={nfl:'football',ncaaf:'football',nba:'basketball',ncaab:'basketball',mlb:'baseball',nhl:'hockey',ncaah:'hockey',epl:'soccer',ucl:'soccer',mls:'soccer'}[lg];
 const rule={nfl:[4,900,600],ncaaf:[4,900,300],nba:[4,720,300],ncaab:[2,1200,300],nhl:[3,1200,300],ncaah:[3,1200,300]}[lg]||(sport==='soccer'?[2,2700,900]:sport==='baseball'?[9,1,1]:null);
 if(!rule||!g.home||!g.away)return null;
 const [reg,len,extra]=rule,width=p=>p>reg?extra:len,start=p=>{let s=0;for(let i=1;i<p;i++)s+=width(i);return s};
 const secs=c=>{const m=/^(\d+):(\d+)/.exec(c);return m?+m[1]*60+ +m[2]:/^\d+(\.\d+)?$/.test(c)?+c:null};
 const name=p=>p<=reg?(sport==='baseball'?p:sport==='soccer'?(p===1?'1st half':'2nd half'):sport==='hockey'?['1st','2nd','3rd'][p-1]:reg===2?(p===1?'1st half':'2nd half'):'Q'+p):sport==='baseball'?p:sport==='soccer'?'Extra time':'OT'+(p-reg>1?p-reg:'');
 const final=[+g.away.score||0,+g.home.score||0],pts=[{t:0,a:0,h:0,per:1,start:true}];
 let last=[0,0];
 for(const [i,p] of (g.goals||g.scoring||[]).entries()){
  const a=+p.away,h=+p.home,per=p.per||parseInt(p.period,10)||1;
  if(!Number.isFinite(a)||!Number.isFinite(h)||a<last[0]||h<last[1]||a+h===last[0]+last[1])continue;
  const side=a-last[0]>h-last[1]?0:1;
  let into;
  if(sport==='baseball')into=side?.75:.25;
  else if(sport==='soccer')into=Math.max(0,p.secs-start(per))/width(per);
  else{const c=secs(p.clock);into=c===null?.5:p.up?c/width(per):1-c/width(per)}
  const t=Math.max(pts.at(-1).t,start(per)+Math.min(1,Math.max(0,into))*width(per));
  pts.push({t,a,h,per,side,by:side?h-last[1]:a-last[0],clock:p.clock,text:p.text});last=[a,h]
 }
 const periods=Math.max(reg,...pts.map(p=>p.per),g.done?0:g.period||0,...[g.away,g.home].map(t=>t.lines?.length||0));
 let kind='plays',done=g.done;
 if(last[0]!==final[0]||last[1]!==final[1]){
  const shoot=done&&sport==='hockey'&&Math.abs(final[0]+final[1]-last[0]-last[1])===1&&pts.length>1;
  if(shoot)pts.push({t:start(periods+1),a:final[0],h:final[1],per:periods,side:final[0]>last[0]?0:1,by:1,clock:'',text:'Won in a shootout',so:true});
  else if(done||pts.length<2){
   // the plays do not add up to the score: use the period totals if those do
   const L=[g.away.lines,g.home.lines].map(l=>(l||[]).map(v=>parseInt(v,10)||0)),n=Math.max(L[0].length,L[1].length),add=k=>L[k].reduce((s,v)=>s+v,0);
   if(!n||add(0)!==final[0]||add(1)!==final[1])return null;
   kind='periods';pts.length=1;let a=0,h=0;
   for(let i=0;i<n;i++){a+=L[0][i]||0;h+=L[1][i]||0;pts.push({t:start(i+2),a,h,per:i+1,text:'Score after '+(typeof name(i+1)==='number'?'inning '+name(i+1):name(i+1))})}
  }
 }
 if(pts.length<2&&(final[0]||final[1]))return null;
 const shootout=pts.at(-1).so,label=shootout&&periods>4?p=>p===periods?'SO':name(p):name;
 const total=start(periods+1);
 let end=total;
 if(!done){const c=secs(g.clock);end=Math.max(pts.at(-1).t,sport==='baseball'||sport==='soccer'||c===null?pts.at(-1).t:start(g.period||1)+(1-Math.min(1,c/width(g.period||1)))*width(g.period||1))}
 // what the scores say about the game
 let changes=0,lead=0,most=[0,0],run={n:0},streak={n:0,side:-1};
 for(const p of pts){
  const m=p.h-p.a,s=Math.sign(m);if(s&&lead&&s!==lead){changes++;p.flip=true}if(s)lead=s;
  if(m>most[1])most[1]=m;if(-m>most[0])most[0]=-m;
  if(p.start||kind!=='plays')continue;
  streak=streak.side===p.side?{...streak,n:streak.n+p.by,to:p}:{side:p.side,n:p.by,from:p,to:p};
  if(streak.n>run.n)run=streak
 }
 return {sport,pts,kind,periods,total,end,name:label,start,width,changes,most,run:run.n>=({basketball:7,football:14,hockey:3,baseball:4,soccer:3})[sport]?run:null,final,done}
}
function drawFlow(stage,f,pair,g,odds,memo,esc){
 const dark=document.documentElement.dataset.home==='dark',color=pair.map(t=>Extra.paint(t.color));
 if(Extra.apart(...color)<150)color[0]='#6b6f76';
 const ink=color.map(c=>dark?`color-mix(in srgb,${c} 45%,#fff)`:c),ab=pair.map(t=>esc(t.abbr));
 const unit={football:'point',basketball:'point',baseball:'run',hockey:'goal',soccer:'goal'}[f.sport],many=n=>n+' '+unit+(n===1?'':'s');
 const top=f.most[1]>=f.most[0]?1:0,win=f.final[1]>f.final[0]?1:f.final[1]<f.final[0]?0:-1,facts=[];
 if(f.kind==='plays')facts.push('<span>Lead changes <b>'+f.changes+'</b></span>');
 if(f.most[top])facts.push('<span>Biggest lead <b>'+ab[top]+' by '+f.most[top]+'</b></span>');
 if(f.run)facts.push('<span>Longest run <b>'+ab[f.run.side]+' '+f.run.n+'–0</b></span>');
 if(f.done&&win>=0&&f.most[1-win]>=({basketball:10,football:10}[f.sport]||2))facts.push('<span>Comeback <b>'+ab[win]+' from '+f.most[1-win]+' down</b></span>');
 stage.innerHTML=`<div class="facts">${facts.join('')}</div>${odds?'<div class="set" role="group" aria-label="Chart"><button data-view="lead">Score</button><button data-view="odds">Win chance</button></div>':''}
 <div id="plot" tabindex="0" role="slider" aria-label="Game timeline" aria-valuemin="0" aria-valuemax="${f.pts.length-1}"><svg aria-hidden="true"></svg></div>
 <div id="now"><button data-go="-1" aria-label="Previous score">←</button><div aria-live="polite"><b></b><span></span></div><button data-go="1" aria-label="Next score">→</button></div>`;
 const $=s=>stage.querySelector(s),plot=$('#plot'),svg=$('svg'),n=f.pts.length;
 let at=memo.pick===null||memo.pick>=n?n-1:memo.pick,view=odds?memo.view:'lead',W=0,H=0;
 const x=t=>34+(W-42)*t/f.total;
 function base(){
  W=plot.clientWidth;H=plot.clientHeight;if(!W)return;
  const body=H-22,tick=(p,i)=>`<path d="M${x(f.start(i+1))} 0V${body}" stroke="var(--edge)" opacity=".7"/>`;
  const every=Math.ceil(f.periods*(f.sport==='soccer'||f.periods===2?64:28)/(W-42));
  let out=Array.from({length:f.periods},tick).join('')+Array.from({length:f.periods},(_,i)=>i%every?'':`<text x="${(x(f.start(i+1))+x(f.start(i+2)))/2}" y="${H-5}" text-anchor="middle">${f.name(i+1)}</text>`).join('');
  if(view==='odds'){
   const y=p=>6+(1-p)*(body-12),px=v=>34+(W-42)*v,d=odds.pts.map((q,i)=>(i?'L':'M')+px(q.f).toFixed(1)+' '+y(q.p).toFixed(1)).join('');
   out=Array.from({length:odds.periods},(_,i)=>`<path d="M${px(i/odds.periods)} 0V${body}" stroke="var(--edge)" opacity=".7"/>`+(f.sport==='baseball'&&W<420&&i%2?'':`<text x="${px((i+.5)/odds.periods)}" y="${H-5}" text-anchor="middle">${f.name(i+1)}</text>`)).join('')+
    `<path d="${d}L${px(odds.pts.at(-1).f)} ${y(.5)}H34Z" fill="url(#two)" opacity=".2"/><path d="M34 ${y(.5)}H${W-8}" stroke="var(--sub)"/><path d="${d}" fill="none" stroke="url(#two)" stroke-width="2.4" stroke-linejoin="round"/>
    <text x="30" y="${y(.5)+4}" text-anchor="end">50%</text><defs><linearGradient id="two" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="${body}"><stop offset="50%" stop-color="${ink[1]}"/><stop offset="50%" stop-color="${ink[0]}"/></linearGradient></defs>`;
   svg.innerHTML=out+edge(body);return
  }
  const reach=Math.max(...f.most,f.sport==='basketball'?8:f.sport==='football'?7:2),y=m=>body/2-m/reach*(body/2-14);
  plot.y=y;
  if(f.kind==='periods'){
   out+=f.pts.slice(1).map(p=>{const m=p.h-p.a,X=x(f.start(p.per)),w=x(f.start(p.per+1))-X;return `<rect x="${X+w*.18}" width="${w*.64}" y="${Math.min(y(0),y(m))}" height="${Math.max(2,Math.abs(y(m)-y(0)))}" rx="2" fill="${m<0?ink[0]:m?ink[1]:'var(--sub)'}"/>`}).join('')
  }else{
   // flat until the next recorded score, then straight to it
   const step=f.pts.map((p,i)=>(i?`H${x(p.t).toFixed(1)}V`:`M${x(0)} `)+y(p.h-p.a).toFixed(1)).join('')+`H${x(f.end).toFixed(1)}`;
   if(f.run)out+=`<rect x="${x(f.run.from.t)}" width="${Math.max(3,x(f.run.to.t)-x(f.run.from.t))}" y="0" height="${body}" fill="${ink[f.run.side]}" opacity=".13"/>`;
   out+=`<clipPath id="hi"><rect width="${W}" height="${y(0)}"/></clipPath><clipPath id="lo"><rect y="${y(0)}" width="${W}" height="${body}"/></clipPath>`+
    [[ 'hi',1],['lo',0]].map(([c,k])=>`<g clip-path="url(#${c})"><path d="${step}V${y(0)}H${x(0)}Z" fill="${ink[k]}" opacity=".26"/><path d="${step}" fill="none" stroke="${ink[k]}" stroke-width="2.4" stroke-linejoin="round"/></g>`).join('')
  }
  out+=`<path d="M34 ${y(0)}H${W-8}" stroke="var(--ink)" opacity=".6"/><text x="30" y="${y(0)+4}" text-anchor="end">Tied</text>`+[0,1].map(k=>f.most[k]&&f.most[k]/reach*(body/2-14)>13?`<text x="30" y="${y(k?f.most[1]:-f.most[0])+4}" text-anchor="end">+${f.most[k]}</text>`:'').join('');
  svg.innerHTML=out+edge(body)+'<g id="cur"></g>'
 }
 const edge=body=>`<text x="${W-10}" y="11" text-anchor="end" class="who" style="fill:${ink[1]}">${ab[1]} ahead</text><text x="${W-10}" y="${body-3}" text-anchor="end" class="who" style="fill:${ink[0]}">${ab[0]} ahead</text>`;
 function show(){
  const p=f.pts[at],m=p.h-p.a,lead=view==='lead';
  const live=!f.done&&at===n-1,when=p.start?'Start':p.so?'Shootout':f.kind==='periods'?'':f.sport==='baseball'?(p.side?'Bottom ':'Top ')+p.per:f.sport==='soccer'?p.clock:f.name(p.per)+(p.clock?' '+p.clock:'');
  $('#now b').textContent=(when?when+' · ':'')+pair[0].abbr+' '+p.a+', '+pair[1].abbr+' '+p.h;
  $('#now span').textContent=p.start?'Nothing scored yet.':(f.kind==='plays'&&!p.so?pair[p.side].abbr+' +'+p.by+(p.flip?', takes the lead':'')+'. ':'')+(p.text||'');
  for(const b of stage.querySelectorAll('[data-go]')){b.disabled=+b.dataset.go<0?!at:at===n-1;b.style.visibility=lead?'':'hidden'}
  $('#now').style.display=lead?'':'none';
  for(const b of stage.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view);
  const note=stage.getRootNode().querySelector('#note');note.textContent=lead?(f.kind==='periods'?'Play-by-play is not on file, so this shows the lead after each period.':live?'Up to the latest score on file.':'Move along the chart to step through every score.'):'House model. '+pair[odds.start>=.5?1:0].abbr+' started at '+Math.round(100*Math.max(odds.start,1-odds.start))+'%. Estimated from the scoring plays.';
  plot.setAttribute('aria-valuenow',at);plot.setAttribute('aria-valuetext',lead?$('#now b').textContent+'. '+$('#now span').textContent:note.textContent);
  const cur=$('#cur');if(!cur||!W)return;
  const X=f.kind==='periods'?(x(f.start(p.per))+x(f.start(p.per+1)))/2:x(p.t);
  cur.innerHTML=p.start?'':`<path d="M${X} 0V${H-22}" stroke="var(--ink)" opacity=".5"/><circle cx="${X}" cy="${plot.y(m)}" r="5.5" fill="${m<0?ink[0]:m?ink[1]:'var(--sub)'}" stroke="var(--paper)" stroke-width="2"/>`
 }
 const go=i=>{at=Math.max(0,Math.min(n-1,i));memo.pick=at===n-1?null:at;show()};
 let down=false;
 // the situation at that moment is the last score at or before it
 const seek=e=>{const t=(e.clientX-plot.getBoundingClientRect().left-34)/(W-42)*f.total;let i=0;if(f.kind==='periods')i=1+Math.floor(t/f.total*f.periods);else while(i+1<n&&f.pts[i+1].t<=t+f.total*.004)i++;if(i!==at)go(i)};
 plot.onpointerdown=e=>{down=true;plot.setPointerCapture(e.pointerId);if(view==='lead')seek(e)};
 plot.onpointermove=e=>{if(view==='lead'&&(down||e.pointerType==='mouse'))seek(e)};
 plot.onpointerup=plot.onpointercancel=()=>{down=false};
 plot.onkeydown=e=>{const k={ArrowLeft:at-1,ArrowRight:at+1,Home:0,End:n-1,PageUp:at+10,PageDown:at-10}[e.key];if(k===undefined||view!=='lead')return;e.preventDefault();go(k)};
 for(const b of stage.querySelectorAll('[data-go]'))b.onclick=()=>go(at+ +b.dataset.go);
 for(const b of stage.querySelectorAll('[data-view]'))b.onclick=()=>{view=memo.view=b.dataset.view;base();show()};
 new ResizeObserver(()=>{if(plot.clientWidth!==W){base();show()}}).observe(plot);
 base();show()
}
