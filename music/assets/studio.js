// The two arcade cabinets share a layout. All controls and answers stay in the game scripts.
(()=>{
 const $=s=>document.querySelector(s),track=!!$('#playBtn');
 if(!document.documentElement.classList.contains('modern'))return;
 const mode=track?'track':'artist';
 const mx=$('.mx');mx.classList.add('studio',mode);
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 function illustration(id){
  const grad=(name,values)=>'<linearGradient id="'+id+name+'" x2="1" y2=".45">'+values.map((v,i)=>'<stop offset="'+i/(values.length-1)+'" stop-color="'+v+'"/>').join('')+'</linearGradient>';
  const fill=name=>'url(#'+id+name+')';
  const art=document.createElement('div');art.className='instrument';art.setAttribute('aria-hidden','true');
  art.innerHTML=`<svg viewBox="0 0 480 350" fill="none">
  <defs>${grad('steel',['#1c203a','#f7fcff','#8598b6','#fff','#667188','#292940'])}
  ${grad('black',['#101029','#373252','#101121','#262444','#0d0c1d'])}
  ${grad('foil',track?['#fff2ff','#bfadff','#a295fc','#fff3ff']:['#0c745f','#cafff0','#47eabd','#f1ffee','#20aa89'])}
  <pattern id="${id}holes" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="#081826"/></pattern>
  </defs>
  ${track?`
  <g transform="translate(211 175)">
    <circle cy="10" r="154" fill="#090617" opacity=".85"/>
    <circle r="155" stroke="${fill('steel')}" stroke-width="7" fill="#171524"/>
    <circle r="149" stroke="#d7cfff" stroke-width="3" stroke-dasharray="2 5"/>
    <circle r="144" fill="${fill('black')}"/>
    ${repeat(39,i=>'<circle r="'+(52+i*2.35)+'" stroke="#b6aae9" stroke-width=".8" opacity="'+(i%9===0?.48:.17)+'"/>')}
    <path d="M0 0L-125 -69A143 143 0 0 1 -71 -124Z M0 0L125 69A143 143 0 0 1 71 124Z" fill="#e7dfff" opacity=".11"/>
    <g class="disc"><circle r="51" fill="${fill('foil')}"/><circle r="45" stroke="#654eb2"/>
    <path d="M-37 -12Q0 -46 37 -12M-37 -18Q0 -52 37 -18M-37 -24Q0 -58 37 -24" stroke="#483484" stroke-width="2"/>
    <text x="0" y="30" text-anchor="middle" fill="#26164b" font-size="14" font-weight="900" letter-spacing="2">NSKN</text></g>
    <circle r="9" fill="#121221"/><circle r="5" fill="${fill('steel')}"/>
  </g>
  <g class="arm"><circle cx="400" cy="68" r="31" fill="#151125" stroke="${fill('steel')}" stroke-width="6"/>
  <path d="M408 40L369 208Q366 219 351 227L304 251" stroke="#080718" stroke-width="17" stroke-linecap="round"/>
  <path d="M408 40L369 208Q366 219 351 227L304 251" stroke="${fill('steel')}" stroke-width="11" stroke-linecap="round"/>
  <rect x="284" y="239" width="49" height="23" rx="4" transform="rotate(-28 308 250)" fill="#19172e" stroke="#ada1e3"/>
  <path d="M287 261l14 -7" stroke="#ff9568" stroke-width="9"/></g>`:`
  <g class="levels">${repeat(33,i=>{
    const height=22+Math.abs(Math.sin(i*.56)*93+Math.cos(i*.94)*49);
    return '<rect x="'+(10+i*14)+'" y="'+(175-height/2)+'" height="'+height+'" width="8" rx="3" fill="#79ffd6" opacity=".7" style="--delay:-'+(i*.38).toFixed(2)+'s"/>'
  })}</g>
  <g transform="rotate(13 240 169)">
  <path d="M240 255V370" stroke="#0c2630" stroke-width="28"/><path d="M240 255V370" stroke="${fill('steel')}" stroke-width="20"/>
  <path d="M151 154v39a89 84 0 0 0 178 0v-39" stroke="#071c25" stroke-width="23"/>
  <path d="M151 154v39a89 84 0 0 0 178 0v-39" stroke="${fill('foil')}" stroke-width="14"/>
  <rect x="169" y="26" width="142" height="216" rx="66" fill="#071c28" stroke="#0a212c" stroke-width="8"/>
  <rect x="169" y="26" width="142" height="216" rx="66" fill="${fill('foil')}"/>
  <rect x="178" y="36" width="124" height="196" rx="56" fill="url(#${id}holes)"/>
  ${repeat(8,i=>'<rect x="170" y="'+(76+i*17)+'" width="140" height="9" rx="4" fill="'+fill('foil')+'"/>')}
  <rect x="227" y="28" width="26" height="211" rx="12" fill="${fill('foil')}"/>
  <circle cx="240" cy="144" r="27" fill="#092637" stroke="${fill('steel')}" stroke-width="4"/>
  <path d="M228 145h4l4-9 6 17 4-9h6" stroke="#73ffcb" stroke-width="3"/>
  </g>`}
  </svg>`;
  return art
 }
 const hero=$('.mx-hero'),daily=$('.daily-card');
 const action=$('#dailyBtn').parentElement;
 const intro=hero.firstElementChild;
 intro.append(action,$('#dailyNote'));
 hero.append(illustration('cover'));
 const practice=document.createElement('a');
 practice.href='#practice';practice.textContent='Practice ↓';practice.className='practice';
 $('.custom-card').id='practice';action.append(practice);
 $('.mx-lede').textContent=track?'Five songs. Start with one second of each. Unlock longer clips for fewer points.':'Five artists. Start with three song titles each. The fewer clues you need, the more you score.';
 daily.querySelectorAll('.dc-top,.dc-title,.dc-desc').forEach(e=>e.hidden=true);
 const inst=illustration('round');
 if(track){
  const art=$('#art');art.before(inst);
  const meter=$('#meter');
  const wave=document.createElement('div');wave.className='wave-bars';wave.setAttribute('aria-hidden','true');
  wave.innerHTML=repeat(104,i=>'<i style="height:'+Math.round(12+Math.abs(Math.sin(i*.22)*45+Math.cos(i*1.8)*27+Math.sin(i*.78)*14))+'%"></i>');
  meter.append(wave);
  const sync=()=>{
   inst.classList.toggle('spinning',art.classList.contains('playing'));
   inst.hidden=!art.classList.contains('blur');
   const unlocked=parseFloat($('#unlock').style.width)||12.5, progress=parseFloat($('#head').style.width)||0;
   Array.from(wave.children).forEach((bar,i)=>{
    const v=100*i/wave.childElementCount;
    bar.style.background=v<progress?'#fff':v<unlocked?'var(--glow)':''
   })
  };
  const changes=new MutationObserver(sync);
  for(const e of [art,$('#head'),$('#unlock')])changes.observe(e,{attributes:true,attributeFilter:['class','style']});
  sync()
 }else{
  const board=document.createElement('div');board.className='clue-board';
  const clues=$('#clues');clues.before(board);board.append(inst,clues);
  new MutationObserver(()=>{
   const stage=Number($('#sClues').textContent.split('/')[0])||1;
   inst.style.setProperty('--power',Math.min(1,.4+stage*.12));
  }).observe($('#sClues'),{childList:true,subtree:true})
 }
 const summary=$('#summary');
 const cover=illustration('result');cover.classList.add('result-art');
 summary.prepend(cover);
 MX.studioCard=async(x,c)=>{
  const svg=cover.querySelector('svg').cloneNode(true);
  svg.setAttribute('width','480');svg.setAttribute('height','350');
  const img=new Image();
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode();
  const glow=track?'#c6afff':'#77f5c8',dark=track?'#18112f':'#082328';
  const bg=x.createRadialGradient(934,295,0,934,295,630);
  bg.addColorStop(0,track?'#774cc4':'#078975');bg.addColorStop(1,dark);
  x.fillStyle=bg;x.fillRect(0,0,1200,630);
  x.drawImage(img,638,91,544,397);
  const label=(text,size,color,left,top)=>{
   x.fillStyle=color;x.font='650 '+size+'px "DM Sans", sans-serif';x.textAlign='left';x.fillText(text,left,top)
  };
  label(c.when,29,glow,64,84);label(c.name,66,'white',60,175);
  label(c.score,171,'white',56,369);
  label(' / '+c.max,55,glow,62+x.measureText(String(c.score)).width,369);
  c.marks.forEach((m,i)=>{
   x.fillStyle=m?glow:'#ffffff20';x.beginPath();x.roundRect(64+i*87,429,71,71,13);x.fill();
   label(String(m||0),30,m?dark:'#fff',90+i*87,476)
  });
  label('NSKN   /   GAMES',22,glow,65,575);label('nathanskown.dev/music',24,glow,844,575)
 };
 const update=()=>{
  const active=!$('#game').classList.contains('hidden'),finished=!summary.classList.contains('hidden');
  mx.classList.toggle('round-live',active||finished);
  if(active||finished)window.scrollTo({top:0,behavior:'instant'})
 };
 const state=new MutationObserver(update);
 for(const e of [$('#game'),summary])state.observe(e,{attributes:true,attributeFilter:['class']});
 update()
})();
