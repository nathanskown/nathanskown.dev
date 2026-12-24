(()=>{
 const scene=document.querySelector('.zt-scene');
 if(!scene||!document.documentElement.classList.contains('modern'))return;
 const $=s=>scene.querySelector(s),world=$('.zt-world'),canvas=$('canvas'),c=canvas.getContext('2d');
 if(!c)return;
 const glyphs={Z:[31,31,3,6,12,24,31],O:[14,27,27,27,27,27,14],M:[17,27,31,31,27,27,27],B:[30,27,27,30,27,27,30],I:[31,14,14,14,14,14,31],E:[31,24,24,30,24,24,31],T:[31,31,14,14,14,14,14],W:[27,27,27,31,31,27,17],R:[30,27,27,30,28,30,27]};
 const letters=(word,y,width,fill)=>{
  let path='';
  [...word].forEach((ch,i)=>glyphs[ch].forEach((bits,j)=>{
   for(let k=0;k<5;k++)if(bits&(16>>k))path+='M'+(6*i+k)+' '+j+'h1v1h-1Z';
  }));
  return '<path transform="translate(0 '+y+') scale('+35/width+' 1)" fill="'+fill+'" d="'+path+'"/>';
 };
 $('h1').setAttribute('aria-label','Zombie Tower');
 $('h1').innerHTML='<svg aria-hidden="true" viewBox="0 0 35 16" shape-rendering="crispEdges">'+letters('ZOMBIE',0,35,'#c4f678')+letters('TOWER',8.6,29,'#f1f3d6')+'</svg>';
 $('.nk-wip-lead').textContent='Fight through 50 floors of the biotech tower. Upgrade your weapons and armor between floors. Face a boss every ten.';
 const bosses=['The Doorman · Grand Atrium','The Manager · Corner Office','Specimen Zero · Containment Tank Alpha','The Warden · Warden’s Block','The Founder · Rooftop'];
 const readout=$('[role=status]'),pause=$('.zt-panel button'),best=$('.zt-best');
 let selected=0,record=0,phase=0,timer,visible=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const stops=bosses.map((name,i)=>{
   const b=document.createElement('button'),floor=10*(i+1);
   b.type='button';b.textContent='F'+floor;
   b.setAttribute('aria-label','Explore boss floor '+floor);
   b.style.top=(245-floor*4)/3+'%';
   b.setAttribute('aria-pressed','false');
   b.onclick=()=>{
     selected=selected===floor?0:floor;
     stops.forEach((el,j)=>el.setAttribute('aria-pressed',String(selected===10*(j+1))));
     readout.textContent=selected?'F'+floor+' / '+name:'Select a floor to reveal its boss.';
     draw();
   };
   $('.zt-stops').prepend(b);return b;
 });
 function loadRecord(){
  record=0;
  try{
   const m=JSON.parse(localStorage.getItem('zombieTower.meta.v1')||'{}');
   if(Number.isInteger(m.best)&&m.best>0&&m.best<=50)record=m.best;
   if(m.wins>0||localStorage.getItem('zombieTower.conquered'))record=50;
  }catch{}
  best.hidden=!record;
  best.style.top=(245-record*4)/3+'%';
  best.textContent='Best F'+record+' ▸';
 }
 function draw(){
  const W=canvas.width,x=Math.round(W*(innerWidth<=820?.5:.727)),moon=x-44;
  let seed=7589;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const rect=(a,b,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(a),Math.round(b),w,h)};
  const sky=c.createLinearGradient(0,0,0,260);
  ['#08151c','#142b3a','#246063','#66ae87','#122a32'].forEach((v,i)=>sky.addColorStop(i/4,v));
  rect(0,0,W,300,sky);
  for(let i=0;i<95;i++)rect(rand()*W,rand()*144,1,1,'#779696');
  for(let j=-40;j<=40;j++){
   const r=Math.round(Math.sqrt(1600-j*j));
   rect(moon-r,86+j,r*2,1,j>21?'#ff8560':j>6?'#ffad72':'#ffda94');
  }
  for(let i=0;i<26;i++){
   let u=rand()*W,y=70+rand()*98;
   for(let k=0;k<6;k++)rect(u+rand()*52,y+rand()*5,10+Math.floor(rand()*50),2,'#275453ab');
  }
  for(let layer=0;layer<3;layer++){
   for(let u=0;u<W;){
    const w=9+Math.floor(rand()*22),y=135+layer*32+Math.floor(rand()*61);
    const color=['#2f6667','#15444b','#0e2631'][layer];
    rect(u,y,w,280-y,color);rect(u+4,y-5,w-9,6,color);
    if(rand()<.3)rect(u+6,y-21,1,21,color);
    for(let j=y+3;j<250;j+=5)for(let k=u+2;k<u+w-2;k+=4)if(rand()<.19)rect(k,j,2,2,rand()<.1?'#ff9667':'#57968d');
    u+=w+1;
   }
  }
  // Stepped silhouette, one row per floor and a separate lift shaft.
  const shadow='#081924',steel='#34646a';
  rect(x-20,36,40,10,shadow);rect(x-14,30,20,8,shadow);
  for(const [dx,y] of [[-10,10],[13,21],[6,16]]){
   rect(x+dx,y,1,28,shadow);rect(x+dx-1,y,3,2,phase%24<14?'#ff644b':'#822c39');
  }
  for(let f=50;f>0;f--){
   const y=244-4*f,w=27+Math.floor((50-f)/10)*4,boss=f%10===0;
   rect(x-w,y,2*w,4,shadow);
   rect(x-w,y,2,4,steel);
   rect(x+w-5,y,3,4,'#1b353f');
   for(let u=-w+4;u<w-6;u+=4){
    const chance=rand();
    rect(x+u,y,2,2,boss?'#ff674e':chance<.08?'#ffc77c':chance<.34?'#68c2ae':'#244651');
   }
   if(boss){
    rect(x-w-3,y-2,w*2+6,2,steel);
    rect(x+w-1,y,3,2,'#ff7955');
   }
   rect(x-4,y,8,4,'#132532');
   if(f===record)rect(x-w-2,y,2*w+4,2,'#c4f678');
   if(f===selected){rect(x-w-3,y-1,w*2+6,4,'#ffbe76');rect(x+w,y,Math.max(1,W-x-w-24),1,'#ff907c')}
  }
  rect(x-2,selected?244-4*selected:239-Math.floor(phase/3)%196,4,5,'#fff4ce');
  rect(0,244,W,56,'#08151c');
  for(let j=0;j<130;j++)rect(rand()*W,244+rand()*18,2+Math.floor(rand()*20),1,'#1b383d');
  rect(x-8,233,16,11,'#03090d');rect(x-7,232,14,2,'#ff7755');
  // Silhouettes on the street, with pairs of glowing eyes.
  for(const [offset,level] of [[-63,0],[-52,4],[44,3],[59,1]]){
   const u=x+offset,v=229+level;
   rect(u,v,6,6,'#060f17');rect(u-1,v+6,8,7,'#060f17');
   rect(u-5,v+7,5,2,'#060f17');rect(u+6,v+5,4,2,'#060f17');
   rect(u,v+12,2,5,'#060f17');rect(u+5,v+12,2,5,'#060f17');
   rect(u+1,v+2,1,1,'#ceff83');rect(u+4,v+2,1,1,'#ceff83');
  }
  for(let k=0;k<62;k++){
   const u=(rand()*W+W-(phase*2)%W)%W,y=(rand()*300+phase*7)%300;
   rect(u,y,1,4,'#a2e1cf40');
  }
  if(innerWidth>820){
    const shade=c.createLinearGradient(0,0,W*.61,0);
    shade.addColorStop(0,'#061119');shade.addColorStop(.55,'#061119f0');shade.addColorStop(1,'#06111900');
    rect(0,0,W,300,shade);
  }
 }
 function update(){
  clearInterval(timer);
  const off=NSKN.motion.paused()||reduced.matches;
  pause.hidden=reduced.matches;pause.textContent=off?'▶︎':'Ⅱ';
  pause.setAttribute('aria-label',off?'Play motion':'Pause motion');
  if(!off&&visible&&!document.hidden)timer=setInterval(()=>{phase++;draw()},100);
 }
 pause.onclick=()=>NSKN.motion.set(!NSKN.motion.paused());
 NSKN.motion.on(update);reduced.addEventListener('change',update);
 document.addEventListener('visibilitychange',update);
 window.addEventListener('pageshow',()=>{loadRecord();draw()});
 scene.classList.add('ready');
 for(const el of [world,$('.zt-kicker'),$('.zt-panel')])el.hidden=false;
 readout.textContent='Select a floor to reveal its boss.';
 loadRecord();
 new ResizeObserver(()=>{canvas.width=Math.max(200,Math.round(world.clientWidth*300/world.clientHeight));canvas.height=300;draw()}).observe(world);
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;update()}).observe(scene);
 update();
})();
