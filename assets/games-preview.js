(() => {
  if (!document.documentElement.classList.contains('modern')) return;
  // One screen per arcade machine; assets/interior.js builds the machines from the page's four links.
  const button=document.querySelector('.games-preview .motion');
  const tube={paper:'#120c24',track:['#c7bcff','#3a2f6b'],artist:['#89f6cd','#1c4a45'],dingers:['#ffb18b','#5a2f2a'],tower:['#cdf2a8','#33482f']};
  let screens=[], c;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const {PI,sin,cos}=Math, tau=2*PI;
  let phase=.6, tilt=0, last=0, frame, paused=reduced.matches;
  let paper, ink, label;
  paused ||= NSKN.motion.paused();

  function circle(r,fill){
    c.beginPath();
    c.arc(0,0,r,0,tau);
    if(fill){c.fillStyle=fill;c.fill()}
    else c.stroke();
  }

  function record(layer){
    const spin=phase*(layer===1?-1:1)+layer*2.1;
    const offset=layer*(74+10*sin(phase))+5*cos(phase+layer);
    c.save();
    c.translate(0,offset);
    c.scale(1,.46+.055*tilt+.025*cos(phase));
    // A narrow paper rim separates the three pressings as they drift.
    c.translate(0,10);
    circle(204,ink);
    c.translate(0,-10);
    circle(205,paper);
    circle(201,ink);
    c.strokeStyle=paper;
    c.lineWidth=1.7;
    for(let r=79;r<200;r+=7)circle(r);

    // Paired arcs catch the light as the viewing angle shifts.
    c.lineWidth=2.7;
    for(let i=0;i<2;i++){
      const a=i*PI-.8+tilt*.34+.19*sin(phase);
      for(let r=163;r<200;r+=7){
        c.beginPath();
        c.arc(0,0,r,a,a+.33);
        c.stroke();
      }
    }
    c.rotate(spin);
    c.lineWidth=3.3;
    c.beginPath();
    for(let j=0;j<120;j++){
      const a=tau*j/120;
      const peak=cos(3*a+layer)**8;
      const r=107+43*peak+18*sin(17*a+phase*2)**2+8*cos(37*a);
      c.moveTo(90*cos(a),90*sin(a));
      c.lineTo(r*cos(a),r*sin(a));
    }
    c.stroke();
    circle(69,paper);
    circle(61,label);
    c.strokeStyle=ink;
    c.lineWidth=2.6;
    circle(61);
    circle(10,ink);
    // Twin cue marks on the label make rotation visible even at small sizes.
    c.lineWidth=6;
    c.beginPath();
    c.arc(0,0,44,-.65,.65);
    c.stroke();
    c.translate(-40,0);
    circle(6,ink);
    c.restore();
  }

  function path(points,fill){
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    c.stroke();
  }
  function ellipse(x,y,w,h,color){
    c.beginPath();
    c.ellipse(x,y,w,h,0,0,tau);
    if(color){c.fillStyle=color;c.fill()}
    c.stroke();
  }
  function box(x,y,w,h,color){
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
    c.strokeRect(x,y,w,h);
  }
  function music(){
    c.rotate(-.32+.055*sin(phase)+tilt*.13);
    for(let layer=1;layer>=-1;layer--)record(layer);
  }
  function dingers(t){
    c.translate(0,40);
    c.transform(1,0,tilt*.06,1,0,0);
    // Twin floodlights, pennants and a three-tier grandstand.
    for(const side of [-1,1]){
      c.save();
      c.scale(side,1);
      for(let k=0;k<6;k++){
        const y=-166+k*19;
        path([[141,y],[159,y+19],[159,y],[141,y+19],[141,y]]);
      }
      box(111,-194,78,32,ink);
      c.fillStyle=paper;
      for(let i=0;i<14;i++)c.fillRect(116+i%7*10,-189+Math.floor(i/7)*12,7,9);
      path([[84,-85],[84,-167]]);
      path([[84,-167],[116,-156+4*sin(t*tau*3)],[84,-145]],ink);
      c.restore();
    }
    box(-58,-150,116,66,ink);
    c.fillStyle=paper;
    c.font='bold 24px monospace';
    c.textAlign='center';
    c.fillText('▼ 9TH',0,-120);
    for(let i=0;i<3;i++)c.fillRect(i*15-18,-110,7,7);
    for(let j=0;j<3;j++){
      const y=-25+j*25, r=212-j*11;
      ellipse(0,y+19,r,94,ink);
      ellipse(0,y,r,94,paper);
      for(let k=1;k<=4;k++)ellipse(0,y,r-k*5,94-k*3);
    }
    ellipse(0,28,174,79,label);
    c.save();
    c.clip();
    c.strokeStyle=paper;
    c.lineWidth=12;
    for(let x=-320;x<240;x+=38)path([[x,114],[x+180,-60]]);
    c.restore();
    path([[-131,0],[0,93],[131,0]]);
    path([[0,-14],[76,37],[0,93],[-76,37]],paper);
    path([[0,-1],[56,37],[0,80],[-56,37]],ink);
    ellipse(0,38,14,7,paper);
    for(const [x,y] of [[0,-12],[73,37],[0,91],[-73,37]])
      path([[x-9,y],[x,y-6],[x+9,y],[x,y+6]],paper);
    // A batted ball clears the upper deck and descends beyond right field.
    const flight=u=>[104*u+13*sin(u*PI),90-228*u-586*u*(1-u)];
    const u=Math.min(1,t*1.14);
    const trail=Array.from({length:61},(_,i)=>flight(u*i/60));
    c.strokeStyle=paper;c.lineWidth=10;path(trail);
    c.strokeStyle=ink;c.lineWidth=4;c.setLineDash([8,7]);path(trail);c.setLineDash([]);
    c.translate(...flight(u));
    c.rotate(10*t);
    ellipse(0,0,19,19,paper);
    for(const s of [-1,1]){
      c.beginPath();c.moveTo(12*s,-14);c.quadraticCurveTo(0,0,12*s,14);c.stroke();
    }
  }

  function tower(t){
    // Cutaway floors scroll down one storey as the player clears each wave.
    const room=2*t, step=Math.floor(room), progress=room-step;
    const lift=Math.max(0,(progress-.72)/.28);
    c.translate(tilt*12,0);
    c.beginPath();c.rect(-218,-190,436,380);c.clip();
    c.translate(0,116*lift*lift*(3-2*lift));
    const zombie=['011110','111111','101101','011110','001100','111111','001100'];
    const hero=['011110','111111','100001','011110','001100','111111','101101'];
    function sprite(x,y,enemy){
      c.save();c.translate(x,y);
      c.fillStyle=enemy?c.strokeStyle:paper;
      const pixels=enemy?zombie:hero;
      pixels.forEach((row,j)=>[...row].forEach((v,i)=>{
        if(v==='1')c.fillRect((i-3)*6,(j-7)*6,6,6);
      }));
      const stride=Math.floor(t*22)%2*5;
      c.fillRect(-12,-1,7,8+stride);c.fillRect(5,-1,7,13-stride);
      if(!enemy)c.fillRect(14,-15,31,7);
      c.restore();
    }
    for(let i=-2;i<=2;i++){
      c.save();c.translate(0,i*116);
      box(-192,-56,384,116,paper);
      box(-183,-49,366,96,i===0?ink:label);
      c.strokeStyle=i===0?paper:ink;
      c.fillStyle=c.strokeStyle;
      c.font='bold 20px monospace';c.fillText('F'+(48+step-i),-168,-23);
      for(let j=0;j<6;j++)path([[151,-42+j*14],[174,-42+j*14]]);
      path([[151,-49],[151,46]]);path([[174,-49],[174,46]]);
      if(i===0){
        const x=-125+239*lift;
        sprite(x,28,false);
        for(let k=0;k<3;k++){
          if(progress<.29+k*.18)sprite(26+k*49-progress*112,28,true);
        }
        if(progress<.68){
          c.fillStyle=paper;
          c.fillRect(x+48+((progress*6)%1)*127,14,16,5);
          if((progress*6)%1<.32)path([[x+50,5],[x+66,15],[x+50,25]],paper);
        }
      }else{
        for(let k=0;k<3;k++)sprite(-81+k*82+13*sin(t*tau+i+k),28,true);
      }
      c.restore();
    }
  }
  function stage(t){
    // Ranks march down the glass while the ship below picks them off, one per clue.
    const cans=['00111111100','01100000110','11000000011','11000000011','11100000111','11100000111','11100000111','01000000010'];
    const mic=['00001110000','00011111000','00011111000','01011111010','01001110010','00111111100','00000100000','00011111000'];
    const note=['00011111110','00011111110','00010000010','00010000010','00010000010','01110001110','11110011110','01100001100'];
    const step=Math.floor(t*24), hit=Math.floor(t*8), sway=[0,1,2,3,2,1][step%6]*9-14;
    c.fillStyle=ink;
    for(let i=0;i<12;i++){
      if(i<hit)continue;
      const x=-168+i%4*92+sway, y=-172+Math.floor(i/4)*72+Math.floor(t*3)*8+(step+i)%2*4;
      [cans,mic,note][Math.floor(i/4)].forEach((row,j)=>[...row].forEach((v,k)=>{if(v==='1')c.fillRect(x+k*6,y+j*6,5.4,5.4);}));
    }
    const target=-168+hit%4*92+33+sway, shot=t*8%1, ship=target;
    c.fillRect(ship-34,158,68,18);c.fillRect(ship-22,146,44,14);c.fillRect(ship-6,132,12,16);
    const top=-172+Math.floor(hit/4)*72+48;
    if(shot<.8)c.fillRect(ship-3,130-(130-top)*shot/.8,6,20);
    else for(let k=0;k<8;k++){const a=k*tau/8,r=20+90*(shot-.8);c.fillRect(target+cos(a)*r-4,top-24+sin(a)*r-4,8,8);}
  }
  const scenes={track:music,artist:stage,dingers,tower};
  function draw(s){
    const {width:w,height:h}=s.canvas;
    const scale=Math.min(w/440,h/410);
    if(!scale)return;
    c=s.context;
    paper=tube.paper;[ink,label]=tube[s.name];
    tilt=s.tilt;
    c.resetTransform();
    c.globalAlpha=1;
    c.fillStyle=paper;
    c.fillRect(0,0,w,h);
    c.save();
    c.translate(w/2,h/2);
    c.scale(scale,scale);
    c.strokeStyle=ink;
    c.lineWidth=3;
    c.lineJoin='round';
    c.textAlign='left';
    scenes[s.name]((phase/tau+s.shift)%1);
    c.restore();
  }
  function tick(now){
    if(now-last>=1000/30){
      phase=(phase+Math.min(now-last,80)*tau/9000)%(tau*60);
      last=now;
      for(const s of screens)if(s.visible){s.tilt+=(s.aim-s.tilt)*.09;draw(s);}
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    button.setAttribute('aria-label',paused?'Play motion':'Pause motion');
    document.documentElement.classList.toggle('motion-off',paused);
    if(screens.some(s=>s.visible)&&!paused&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  button.onclick=()=>{
    paused=!paused;
    NSKN.motion.set(paused);
  };
  NSKN.motion.on(off=>{if(off||!reduced.matches)paused=off;sync()});
  reduced.addEventListener('change',()=>{if(reduced.matches)paused=true;sync()});
  document.addEventListener('visibilitychange',sync);
  const size=new ResizeObserver(list=>list.forEach(({target})=>{
    const s=screens.find(x=>x.canvas===target), ratio=Math.min(devicePixelRatio,2);
    target.width=Math.round(target.clientWidth*ratio);
    target.height=Math.round(target.clientHeight*ratio);
    draw(s);
  }));
  const view=new IntersectionObserver(list=>{for(const e of list)screens.find(s=>s.canvas===e.target).visible=e.isIntersecting;sync();});
  const plug=()=>{
    screens=[...document.querySelectorAll('.arcade [data-game]')].map((tile,i)=>{
      const canvas=tile.querySelector('canvas'), s={canvas,context:canvas.getContext('2d'),name:['track','artist','dingers','tower'][i],shift:[0,0,.2,.1][i],tilt:0,aim:0,visible:false};
      tile.onpointermove=e=>{const b=tile.getBoundingClientRect();s.aim=2*(e.clientX-b.left)/b.width-1;};
      tile.onpointerleave=()=>{s.aim=0;};
      return s;
    });
    for(const s of screens){size.observe(s.canvas);view.observe(s.canvas);}
    sync();
  };
  if(document.querySelector('.arcade [data-game]'))plug();else addEventListener('nskn-arcade',plug,{once:true});
})();

// Only fetch a silent gameplay clip when a visitor requests one.
(() => {
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let active;
 function stop(){
  if(!active)return;
  active.pause();active.remove();active=null;
 }
 function wire(){
  document.querySelectorAll('.arcade .tile').forEach((tile,i)=>{
   const screen=tile.querySelector('.crt');
   const src='/music/assets/plays/'+['track','artist','dingers','tower'][i]+'.webm';
   function preview(){
    if(reduce.matches||NSKN.motion.paused())return;
    if(screen.contains(active))return;
    stop();
    const video=active=document.createElement('video');
    video.muted=true;video.playsInline=true;
    video.src=src;
    video.onended=video.onerror=()=>{if(active===video)stop()};
    screen.append(video);
    video.play().catch(()=>{if(active===video)stop()});
   }
   tile.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')preview()});
   tile.addEventListener('focus',()=>{if(tile.matches(':focus-visible'))preview()});
   const leave=()=>{if(screen.contains(active))stop()};
   tile.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')leave()});
   tile.addEventListener('blur',leave);
   const b=document.createElement('button');
   b.textContent=['Track','Artist','Dingers','Zombie Tower'][i];
   b.onclick=()=>{
    stop();
    const dialog=document.createElement('dialog');
    dialog.className='game-clip';
    dialog.innerHTML='<button type="button">Close</button><strong></strong><video controls muted playsinline></video>';
    const title=tile.querySelector('.tile-t').textContent+' preview';
    dialog.setAttribute('aria-label',title);
    dialog.querySelector('strong').textContent=title;
    const movie=dialog.querySelector('video');
    movie.muted=true;
    movie.onerror=()=>{dialog.querySelector('strong').textContent='This browser cannot play the preview.'};
    movie.src=src;
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclose=()=>{movie.pause();dialog.remove()};
    document.body.append(dialog);
    dialog.showModal();
    movie.play().catch(()=>{});
   };
   const machine=document.createElement('div');
   machine.className='machine';
   tile.before(machine);machine.append(tile,b);
   b.setAttribute('aria-label','Preview '+b.textContent);
   b.textContent='▷  Preview';
   b.className='watch';
   const position=()=>{b.style.top=(screen.offsetTop+screen.offsetHeight-46)+'px'};
   new ResizeObserver(position).observe(tile);
   position();
  });
 }
 if(document.querySelector('.arcade .tile'))wire();else addEventListener('nskn-arcade',wire,{once:true});
 NSKN.motion.on(stop);addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
})();
