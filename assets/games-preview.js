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

  function music(){
    c.rotate(-.32+.055*sin(phase)+tilt*.13);
    for(let layer=1;layer>=-1;layer--)record(layer);
  }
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
    music();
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
