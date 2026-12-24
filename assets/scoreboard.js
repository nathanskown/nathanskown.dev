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
  .edge{display:flex;justify-content:space-between;font-size:13px;font-weight:650;gap:8px}
  svg{display:block;width:100%;height:110px;margin:5px 0}
  .plot{margin-top:10px}small{color:var(--sub)}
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
  d.ontoggle=async()=>{
   if(!d.open||loaded)return;
   loaded=true;
   box.innerHTML=lines(teams)+'<small>Loading game flow…</small>';
   try{
    const [g,log]=await Promise.all([SD.summary(lg,id),SD.data('track/pregame_'+lg+'.json').catch(()=>null)]);
    const model=state.models?.[lg],f=log?.games?.[id];
    const pair=[g.away,g.home];
    box.innerHTML=lines(pair)||lines(teams);
    if(!box.innerHTML)box.textContent='Period scores unavailable.';
    if(!f||String(f[0])!==String(g.home.id)||String(f[1])!==String(g.away.id)||!model?.teams||!g.scoring?.length)return;
    const data=SD.wpSeries(model,lg,g,{pHome:f[2],margin:f[3]});
    if(!data||data.pts.length<3)return;
    if(!data.marks.length)return;
    const path=data.pts.map(({f,p},i)=>(i?'L':'M')+(f*600).toFixed(1)+' '+((1-p)*108+1).toFixed(1)).join(' ');
    const a=Extra.paint(g.away.color),h=Extra.paint(g.home.color);
    const unit=lg==='mlb'?'run':lg==='nhl'?'goal':'point';
    const periods=data.periods;
    const labels=Array.from({length:periods},(_,j)=>(periods===4?'Q':periods===2?'H':periods===3?'P':'')+(j+1));
    const guides=labels.map((_,i)=>'<path d="M'+(600*i/periods)+' 0v110" stroke="currentColor" opacity=".12"/>').join('');
    const lead=pair[0].winner?-1:1;
    const peak=Math.max(...data.pts.map(v=>v.lead*lead));
    const deficit=-Math.min(...data.pts.map(v=>v.lead*lead));
    const winner=esc(pair[lead===1?1:0].abbr);
    const story=g.done&&gap?(deficit>gap?winner+' erased a '+deficit+'-'+unit+' deficit.':peak>gap?winner+' led by as many as '+peak+' and won by '+gap+'.':''):'';
    const favorite=f[2]>.5?1:0,upset=e.done&&pair[1-favorite].winner&&Math.abs(f[2]-.5)>=.15;
    if(upset)root.querySelector('summary').insertAdjacentHTML('beforeend','<span>Upset</span>');
    box.insertAdjacentHTML('beforeend',`<div class="plot"><div class="edge"><span>↑ ${esc(g.home.abbr)}</span>House win probability<span>${esc(g.away.abbr)} ↓</span></div>
    <svg viewBox="0 0 600 110" preserveAspectRatio="none" role="img" aria-label="Estimated home win probability from ${Math.round(f[2]*100)}% to ${Math.round(data.pts.at(-1).p*100)}%">
    <defs><linearGradient id="split" x2="0" y2="110" gradientUnits="userSpaceOnUse"><stop offset="50%" stop-color="${h}"/><stop offset="50%" stop-color="${a}"/></linearGradient></defs>
    ${guides}<path d="${path} L${data.pts.at(-1).f*600} 55H0Z" fill="url(#split)" opacity=".14"/>
    <path d="M0 55H600" stroke="currentColor" opacity=".35" stroke-dasharray="4 5"/>
    <path d="${path}" stroke="url(#split)" stroke-width="2.5" vector-effect="non-scaling-stroke" fill="none"/></svg>
    <div style="display:flex;text-align:center;font-size:12px;margin:5px 0 10px">${labels.map(l=>'<span style="flex:1">'+l+'</span>').join('')}</div>
    ${story?'<b>'+story+'</b><br>':''}
    <small>${esc(pair[favorite].abbr)} started at ${Math.round(100*Math.max(f[2],1-f[2]))}% · Estimated from scoring plays</small></div>`)
   }catch{box.innerHTML=lines(teams)||'Game flow unavailable.';loaded=false}
  };
  if(same&&was)d.open=true
 }
}
