(() => {
  if (!document.documentElement.classList.contains('modern')) return;
  const art=document.querySelector('.games-preview');
  const canvas=art.querySelector('canvas');
  const button=art.querySelector('button');
  const c=canvas.getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const {PI,sin,cos}=Math, tau=2*PI;
  let phase=.6, tilt=0, aim=0, last=0, frame, visible=false, paused=reduced.matches;
  let paper, ink, label;
  try { paused ||= localStorage.getItem('nskn.pause')==='yes'; } catch {}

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

  const choices=[...art.querySelectorAll('.previews button')];
  let selected=-1;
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
  const scenes=[music,dingers,tower];
  function draw(){
    const w=canvas.width,h=canvas.height;
    const scale=Math.min(w/492,h/410);
    if(!scale)return;
    c.resetTransform();
    c.clearRect(0,0,w,h);
    c.translate(w/2,h/2);
    c.scale(scale,scale);
    c.strokeStyle=ink;
    c.lineWidth=3;
    c.lineJoin='round';
    const position=phase*3/tau, index=Math.floor(position)%3;
    const t=position%1;
    if(index!==selected){
      selected=index;
      choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    }
    const edge=Math.min(t,1-t);
    if(!paused && !reduced.matches && edge<.055){
      const fade=sin(edge/.055*PI/2);
      c.globalAlpha=.32+.68*fade;
      c.translate((t<.5?1:-1)*76*(1-fade),0);
    }
    scenes[index](t);
    c.globalAlpha=1;
  }
  function resize(){
    const css=getComputedStyle(art);
    [paper,ink,label]=['--paper','--accent','--soft'].map(key=>css.getPropertyValue(key).trim());
    const ratio=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(canvas.clientWidth*ratio);
    canvas.height=Math.round(canvas.clientHeight*ratio);
    draw();
  }
  function tick(now){
    if(now-last>=1000/30){
      phase=(phase+Math.min(now-last,80)*tau/12000)%tau;
      tilt+=(aim-tilt)*.09;
      draw();
      last=now;
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    button.setAttribute('aria-label',paused?'Play motion':'Pause motion');
    if(visible && !paused && !document.hidden)frame=requestAnimationFrame(tick);
  }
  choices.forEach((choice,i)=>choice.onclick=()=>{
    phase=(i+.35)*tau/3;
    paused=true;
    draw();
    sync();
  });
  button.onclick=()=>{
    paused=!paused;
    try{localStorage.setItem('nskn.pause',paused?'yes':'no')}catch{}
    draw();
    sync();
  };
  canvas.onpointermove=e=>{aim=2*e.offsetX/canvas.clientWidth-1};
  canvas.onpointerleave=()=>{aim=0};
  reduced.addEventListener('change',()=>{if(reduced.matches)paused=true;draw();sync()});
  window.addEventListener('nskn-theme',resize);
  document.addEventListener('visibilitychange',sync);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(art);
  sync();
})();
