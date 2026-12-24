(()=>{
 const root=document.querySelector('#collection');
 if(!root||!document.documentElement.classList.contains('modern'))return;
 const $=s=>root.querySelector(s),clips=window.NSKNClips;
 const games=['Guess the Track','Guess the Artist','Dingers','Zombie Tower'];
 const read=k=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}};
 const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const date=k=>new Date(k+'T12:00:00');
 const full=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
 let selected=key(new Date()),month=date(selected),records,active=0;
 month.setDate(1);
 root.innerHTML=`
 <section><div class="between"><h2>Trophy cabinet</h2><span id="total"></span></div><div id="badges"></div><p id="rule" aria-live="polite"></p></section>
 <section><h2>Challenge calendar</h2><div class="calendar"><div>
 <div class="between"><button id="prevMonth" aria-label="Previous month">←</button><strong id="month"></strong><button id="nextMonth" aria-label="Next month">→</button></div>
 <div id="grid"></div></div>
 <div id="daily"><small id="streak"></small><h3 id="day"></h3><div id="results"></div></div></div>
 <p>Dots mark completed daily challenges saved in this browser. Music uses Chicago dates. Dingers and Zombie Tower use local dates. Older rounds may be missing.</p></section>
 <section><div class="between"><h2>Personal highlights</h2><label><input type="checkbox" id="capture"> Save game clips</label></div>
 <p id="explain">Keep the latest home run or walk-off and the latest boss defeat. Only silent game footage is saved on this device. Turning this off stops new recordings.</p>
 <div id="reels"></div></section>`;
 const panels=[document.querySelector('.gc'),...root.children];
 const profile=document.createElement('details');
 profile.className='player';
 profile.innerHTML=`<summary>
 <svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true" shape-rendering="crispEdges"><path fill="#fa9a32" d="M5 2h14v2h4v6h-2v2h-4v2h-3v4h4v4H6v-4h4v-4H7v-2H3v-2H1V4h4zm0 4H3v4h3zm14 0-1 4h3V6z" fill-rule="evenodd"/><path fill="#ffdc65" d="M5 2h12v8h-2v2H8v-2H5zM6 18h10v2H6z"/><path fill="#fff4bf" d="M6 3h9v1H8v4H6z"/></svg>
 <span><strong>My arcade</strong><small id="recap"></small></span>
 <span id="week"></span><span class="toggleProfile"></span></summary>
 <div class="switcher"></div><div class="panels"></div></details>`;
 root.replaceChildren(profile);
 const switches=panels.map((panel,i)=>{
   $('.panels').append(panel);
   const b=document.createElement('button');
   b.textContent=['Scores','Trophies','Calendar','Clips'][i];
   b.onclick=()=>show(i);
   $('.switcher').append(b);return b
 });
 function show(i){
   panels.forEach((panel,j)=>{
    panel.hidden=i!==j;switches[j].setAttribute('aria-pressed',i===j);
   });
   if(i!==3)pauseClips()
 }
 function pauseClips(){root.querySelectorAll('video').forEach(v=>v.pause())}
 profile.ontoggle=()=>{if(!profile.open)pauseClips()};
 show(0);
 const symbols=[
 '<path d="M10 29V13l18-4v16M10 15l18-4"/><ellipse cx="6" cy="29" rx="4" ry="3"/><ellipse cx="24" cy="25" rx="4" ry="3"/>',
 '<rect x="13" y="4" width="10" height="19" rx="5"/><path d="M8 16a10 10 0 0 0 20 0M18 26v6m-6 0h12M13 11h5m-5 5h5"/>',
 '<circle cx="18" cy="18" r="14"/><path d="M9 8q12 10 0 20M27 8q-12 10 0 20M10 14l5-2m-5 9 5 2m6-11 5 2m-5 9 5-2"/>',
 '<path d="M6 31h24M9 31V9h18v22M13 9V4h10v5M14 14h2m5 0h2m-9 5h2m5 0h2m-8 12v-6h6v6"/>',
 '<path d="M18 2l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2Z"/>',
 '<path d="M7 5h22v8a11 11 0 0 1-22 0ZM7 9H2q0 10 7 10m20-10h5q0 10-7 10M18 24v7m-8 1h16"/>'
 ];
 function streak(day){
  let n=0,d=date(day);
  while(records[key(d)]&&n<4000){n++;d.setDate(d.getDate()-1)}
  return n
 }
 function refresh(){
  records=Object.create(null);
  function add(k,i,v){if(/^\d{4}-\d\d-\d\d$/.test(k)&&Number.isFinite(v[0]))(records[k]??=[])[i]=v}
  const music=read('nskn.music.v1'),baseball=read('dingers.v2'),tower=read('zombieTower.meta.v1');
  ['track','artist'].forEach((g,i)=>{
   const m=music[g]||{};
   for(const [k,v] of Object.entries(m.history||{}))if(Array.isArray(v))add(k,i,v);
   add(m.dailyKey,i,[m.dailyScore,m.dailyMax])
  });
  let won=false;
  for(const [k,v] of Object.entries(baseball.days||{}))if(v?.done){won||=v.end==='win';if(v.live!==false)add(k,2,[v.pts])}
  for(const [k,v] of Object.entries(tower.daily||{}))if(v)add(k,3,[v.score]);
  const days=Object.keys(records);
  const awards=[
   ['First spin','Finish a round of Guess the Track.',music.track?.plays>0],
   ['On the mic','Finish a round of Guess the Artist.',music.artist?.plays>0],
   ['Walk-off','Win a daily jam in Dingers.',won],
   ['Rooftop','Reach the roof in Zombie Tower.',tower.wins>0||(()=>{try{return !!localStorage.getItem('zombieTower.conquered')}catch{return false}})()],
   ['Full house','Finish all four daily challenges on one date.',days.some(k=>records[k].filter(Boolean).length===4)],
   ['Hat trick','Finish a daily challenge three days in a row.',days.some(k=>streak(k)>=3)]
  ];
  $('#total').textContent=awards.filter(a=>a[2]).length+' of '+awards.length+' earned';
  const today=new Date(),last=key(today);
  const run=streak(last)||streak(key(new Date(today.getFullYear(),today.getMonth(),today.getDate()-1)));
  const count=awards.filter(a=>a[2]).length;
  $('#recap').textContent=days.length||count?(run?run+'-day streak  ·  ':'')+count+' of 6 trophies':'Play a game to start your collection.';
  $('#week').replaceChildren();
  if(days.length)for(let i=6;i>=0;i--){
   const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()-i),el=document.createElement('span');
   el.textContent=d.toLocaleDateString('en-US',{weekday:'narrow'});
   el.classList.toggle('lit',!!records[key(d)]);el.title=full(d)+(el.classList.contains('lit')?' · Played':' · No daily');
   $('#week').append(el)
  }
  $('#badges').replaceChildren();
  function select(i){
   active=i;
   [...$('#badges').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
   $('#rule').textContent=awards[i][0]+' · '+awards[i][1]
  }
  awards.forEach(([name,rule,earned],i)=>{
   const b=document.createElement('button');b.className=earned?'won':'';
   b.innerHTML=`<svg viewBox="0 0 80 88" aria-hidden="true"><path d="M18 48h44l6 37-28-12-28 12Z" fill="currentColor" opacity=".35"/><path d="M40 2l32 17v37L40 73 8 56V19Z" fill="currentColor"/><circle cx="40" cy="37" r="26" stroke="var(--paper)" fill="none"/><g transform="translate(22 19)" stroke="var(--paper)" stroke-width="2.5" fill="none" stroke-linejoin="round" stroke-linecap="round">${symbols[i]}</g></svg><b>${name}</b><small>${earned?'Earned':'Locked'}</small>`;
   b.onclick=()=>select(i);$('#badges').append(b)
  });
  select(active);calendar()
 }
 function dayDetails(){
  $('#day').textContent=full(date(selected));
  const n=streak(selected);
  $('#streak').textContent=n?n+' day'+(n===1?'':'s')+' in a row':'No daily saved';
  $('#results').replaceChildren();
  if(!n){
   const today=key(new Date());
   $('#streak').textContent=selected>today?'Upcoming':selected===today?'Today':'History';
   const text=document.createElement('p');
   text.textContent=selected>today?'Check back on this date for a new challenge.':selected===today?'Play a daily challenge to start a streak.':'No results saved on this device for this date.';
   $('#results').append(text);
   if(selected===today){
    const play=document.createElement('button');play.textContent='Choose a game ↑';
    play.onclick=()=>{const game=document.querySelector('.arcade .tile');game?.focus();game?.scrollIntoView({block:'center'})};$('#results').append(play)
   }
  }else games.forEach((g,i)=>{
   const row=document.createElement('div'),v=records[selected]?.[i],s=document.createElement('span');
   row.className='between';s.textContent=g;row.append(s);
   if(v){
    const score=v[1]?v[0]+' / '+v[1]:v[0].toLocaleString()+' pts';
    const b=document.createElement('button');b.textContent=score+' ↗';b.setAttribute('aria-label','Share '+g+' result, '+score);
    b.onclick=()=>shareGraphic(b,{title:g,value:score,caption:'Daily challenge · '+full(date(selected)),source:'Personal result · NSKN Games',game:true});
    row.append(b)
   }else row.append('—');
   $('#results').append(row)
  });
  if(n)$('#results').insertAdjacentHTML('beforeend','<small>Choose a score to share a PNG.</small>');
  for(const b of $('#grid').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.day===selected)
 }
 function calendar(){
  const y=month.getFullYear(),m=month.getMonth(),grid=$('#grid');
  $('#month').textContent=month.toLocaleDateString('en-US',{month:'long',year:'numeric'});
  $('#nextMonth').disabled=key(month).slice(0,7)>=[key(new Date()),MX.todayKey()].sort().at(-1).slice(0,7);
  grid.innerHTML=['Su','Mo','Tu','We','Th','Fr','Sa'].map(x=>'<small>'+x+'</small>').join('');
  for(let i=1;i<=new Date(y,m+1,0).getDate();i++){
   const d=new Date(y,m,i),k=key(d),b=document.createElement('button');b.dataset.day=k;
   if(i===1)b.style.gridColumnStart=d.getDay()+1;
   if(k===key(new Date()))b.setAttribute('aria-current','date');
   const count=records[k]?.filter(Boolean).length||0;
   b.setAttribute('aria-label',full(d)+', '+count+' completed');
   b.innerHTML=i+'<span>'+games.map((_,j)=>records[k]?.[j]?'<i></i>':'').join('')+'</span>';
   b.onclick=()=>{selected=k;dayDetails()};grid.append(b)
  }
  dayDetails()
 }
 for(const [id,delta] of [['prevMonth',-1],['nextMonth',1]])$('#'+id).onclick=()=>{
  month.setMonth(month.getMonth()+delta);
  const dates=Object.keys(records).filter(k=>k.startsWith(key(month).slice(0,7))).sort();
  selected=dates.at(-1)||key(month);calendar()
 };
 const check=$('#capture');
 check.onchange=()=>{try{clips.set(check.checked)}catch{check.checked=false;$('#explain').textContent='Browser storage is unavailable.'}};
 const urls=[];
 function release(){while(urls.length)URL.revokeObjectURL(urls.pop())}
 async function reel(){
  release();const box=$('#reels');box.replaceChildren();check.checked=clips.enabled();check.disabled=!clips.supported;
  if(!clips.supported)$('#explain').textContent='This browser cannot record game clips.';
  try{
   for(const k of ['dingers','tower']){
    const clip=await clips.read(k);if(!clip)continue;
    const item=document.createElement('div'),url=URL.createObjectURL(clip.blob);urls.push(url);
    item.innerHTML='<h3></h3><video controls playsinline preload="metadata"></video><div class="between"><a>Download clip</a><button>Delete</button></div>';
    item.querySelector('h3').textContent=clip.title+' · '+full(new Date(clip.at));item.querySelector('video').src=url;
    const a=item.querySelector('a');a.href=url;a.download=k+(clip.blob.type.includes('mp4')?'.mp4':'.webm');
    item.querySelector('button').onclick=async()=>{if(confirm('Delete this saved highlight?')){await clips.remove(k);reel()}};
    box.append(item)
   }
   switches[3].textContent=box.children.length?'Highlights ('+box.children.length+')':'Clips';
  }catch{box.textContent='Saved clips are unavailable in this browser.';check.disabled=true}
 }
 refresh();if(!Object.keys(records).length&&!read("nskn.music.v1").track?.plays&&!read("nskn.music.v1").artist?.plays)show(1);reel();addEventListener('pagehide',release);
 addEventListener('pageshow',e=>{if(e.persisted){refresh();reel()}});
 addEventListener('storage',()=>{refresh();check.checked=clips.enabled()})
})();
