(() => {
  const html = document.documentElement;
  const home = document.querySelector('#portfolio');
  const classic = html.dataset.home === 'classic';
  const preference = document.querySelector('meta[name=theme-color]');
  if (classic) {
    home.remove();
    document.body.classList.add('nk-crt-on');
    document.querySelector('#return-home').onclick=NSKN.exit;
    const script = document.createElement('script');
    script.src = document.currentScript.dataset.terminal;
    document.body.append(script);
    return;
  }
  document.querySelector('#root').remove();
  const header=home.querySelector('header');
  header.querySelector('nav').remove();
  NSKN.navigation(header);
  NSKN.picker(header);
  NSKN.footer(home);
  window.addEventListener('nskn-theme',()=>paint());
  const digest=document.querySelector('#digest-info');
  function showPanel(){
    if(location.hash==='#contact') location.replace('/career/#contact');
    if(location.hash==='#digest') digest.open=true;
  }
  showPanel();
  window.addEventListener('hashchange',showPanel);
  // Draw in CSS pixels, with a bounded backing resolution for high-DPI displays.
  const [surface, ...prints] = home.querySelectorAll('canvas');
  function size(canvas) {
    const {width:w,height:h} = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale,scale);
    return {ctx,w,h};
  }
  const {sin,cos,PI} = Math;
  function print(canvas, index) {
    const {ctx:c,w,h} = sheets[index];
    c.clearRect(0,0,w,h);
    c.save();
    c.fillStyle = c.strokeStyle = sheets[index].ink;
    c.translate(w/2,h/2);
    if (index === 0) {
      // Isometric sections cut through a rising ridge.
      c.scale(w/460,h/200);
      c.translate(-8,29);
      for (let i=0;i<33;i++) {
        const x = i*11-193, y = 44-i*2;
        const height = 21 + 39*(1+sin(i*.39-1-time*2))*.5 + i*1.24 + 5*sin(i*1.3+time*3);
        c.beginPath();
        c.moveTo(x,y);
        c.lineTo(x,y-height);
        c.lineTo(x+34,y-height+19);
        c.lineTo(x+34,y+19);
        c.closePath();
        c.globalAlpha = .11 + i*.008;
        c.fill();
        c.globalAlpha = .8;
        c.stroke();
      }
    } else if (index === 1) {
      const r = Math.min(w,h)*.43;
      c.rotate(-.45+time*.65);
      c.lineWidth = 1.6;
      for(let i=0;i<15;i++){
        c.beginPath();
        c.ellipse(0,0,r,r*(.06+i*.066),i*PI/14+.25*sin(i*.42+time*2),0,2*PI);
        c.stroke();
      }
    } else {
      const unit = Math.min(w/14,h/10);
      // Pixel sprite bobs and walks on a deliberately stepped clock.
      const step = Math.floor(time*5);
      c.translate(unit*sin(step*.35), unit*.64*cos(step*.7));
      c.rotate(-.14);
      const stride = step%4 < 2;
      ['00100000100','00010001000','00111111100','01101110110','11111111111','10111111101',stride?'10100000101':'00100000100',stride?'00011011000':'01100000110'].forEach((row,y)=>{
        [...row].forEach((v,x)=>{if(v==='1') c.fillRect((x-5.5)*unit,(y-4)*unit,unit*.88,unit*.88);});
      });
    }
    c.restore();
  }

  let sheets, frame, accent, time=0, last=0, animation;
  const control = document.querySelector('#motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  try { paused ||= localStorage.getItem('nskn.pause')==='yes'; } catch {}
  const portrait = home.querySelector('.portrait');
  let visible = true;
  let aim=0, tilt=0;
  portrait.addEventListener('pointermove', e=>{
    aim = Math.max(-1,Math.min(1,(e.clientX-portrait.getBoundingClientRect().left)/portrait.offsetWidth*2-1));
  });
  for(const type of ['pointerleave','pointerup','pointercancel']) portrait.addEventListener(type,()=>{aim=0;});

  function draw(force=false){
    prints.forEach((canvas,i)=>{if(force || onscreen.has(canvas)) print(canvas,i);});
    if(!force && !onscreen.has(surface)) return;
    const {ctx:c,w,h} = frame;
    c.clearRect(0,0,w,h);
    // Project a trefoil in depth order. Each paper-filled slice hides
    // the lines behind it, including where the three lobes cross.
    const scale = Math.min(w/536,h/468);
    const phase = time * 2*PI / (12*.46);
    const twist = .55*sin(phase) + .38*tilt;
    const rings = [];
    const count = w<400 || h<240 ? 156 : 264;
    for(let i=0;i<count;i++){
      const a = i*2*PI/count;
      const b = 3*a + twist;
      const radius = 143 + 48*cos(b);
      rings.push({x:radius*cos(2*a),y:radius*sin(2*a)*.83,
        z:sin(b),angle:2*a+.45*sin(b)+.18*cos(phase)});
    }
    rings.sort((a,b)=>a.z-b.z);
    c.save();
    c.translate(w/2,h/2);
    c.scale(scale,scale);
    c.rotate(-.32+.18*tilt+.09*sin(phase));
    c.lineWidth = Math.max(1.4,.85/scale);
    c.strokeStyle = accent;
    c.fillStyle = preference.content;
    for(const ring of rings){
      c.beginPath();
      c.ellipse(ring.x,ring.y,61+7*ring.z,39,ring.angle,0,2*PI);
      c.fill();
      c.stroke();
    }
    c.restore();
  }
  function paint(){
    const style=getComputedStyle(html);
    preference.content=style.getPropertyValue('--paper').trim();
    accent=style.getPropertyValue('--accent').trim();
    sheets=prints.map(canvas=>({...size(canvas),ink:getComputedStyle(canvas).getPropertyValue('--art').trim()}));
    frame=size(surface);
    draw(true);
  }
  function tick(now){
    if(now-last>=1000/30){
      time+=Math.min(now-last,80)*.00046;
      last=now;
      tilt+=(aim-tilt)*.07;
      draw();
    }
    animation=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(animation);
    control.setAttribute('aria-label',paused?'Play motion':'Pause motion');
    control.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paused?'M8 5l11 7-11 7Z':'M9 6v12M15 6v12')+'"/></svg>';
    html.classList.toggle('motion-off',paused);
    if(!paused && visible && !document.hidden) animation=requestAnimationFrame(tick);
  }
  control.hidden=false;
  control.onclick=()=>{
    paused=!paused;
    try { localStorage.setItem('nskn.pause',paused?'yes':'no'); } catch {}
    sync();
  };
  reduced.addEventListener('change',()=>{if(reduced.matches) paused=true;sync();});
  document.addEventListener('visibilitychange',sync);
  const onscreen = new Set();
  const observer = new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if(entry.isIntersecting) onscreen.add(entry.target);
      else onscreen.delete(entry.target);
    }
    visible=onscreen.size>0;
    sync();
  });
  [surface,...prints].forEach(canvas=>observer.observe(canvas));
  const resize=new ResizeObserver(paint);
  [surface,...prints].forEach(canvas=>resize.observe(canvas));
  paint();
  sync();
})();
