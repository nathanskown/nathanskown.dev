(() => {
  const html = document.documentElement;
  const home = document.querySelector('#portfolio');
  const menu = document.querySelector('#appearance');
  const classic = html.dataset.home === 'classic';
  const choices = menu.querySelectorAll('button');
  const preference = document.querySelector('meta[name=theme-color]');
  function select(theme) {
    const url = new URL(location.href);
    url.searchParams.set('theme', theme);
    url.hash = '';
    try {
      localStorage.setItem('nskn.home', theme);
      if (theme !== 'classic') localStorage.setItem('nskn.modern', theme);
    } catch {}
    if (classic || theme === 'classic') return location.assign(url);
    history.replaceState(null, '', url);
    html.dataset.home = theme;
    menu.open = false;
    menu.querySelector('summary').focus();
    paint();
  }
  if (classic) {
    home.remove();
    document.body.classList.add('nk-crt-on');
    document.querySelector('#return-home').onclick = () => {
      let previous;
      try { previous = localStorage.getItem('nskn.modern'); } catch {}
      select(previous === 'dark' ? 'dark' : 'light');
    };
    const script = document.createElement('script');
    script.src = document.currentScript.dataset.terminal;
    document.body.append(script);
    return;
  }
  document.querySelector('#root').remove();
  choices.forEach(button => button.onclick = () => select(button.dataset.choice));
  document.addEventListener('focusin',event=>{if(!menu.contains(event.target)) menu.open=false;});
  document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
  document.addEventListener('keydown', event => {
    if (menu.open && event.key === 'Escape') {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  window.addEventListener('hashchange', () => {
    if (['#contact','#digest'].includes(location.hash)) location.reload();
  });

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
  const {sin,cos,exp,PI} = Math;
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
  const portrait = surface.parentElement;
  let visible = true;
  let aim=0, tilt=0;
  portrait.addEventListener('pointermove', e=>{
    aim = (e.clientX - innerWidth/2)/innerWidth;
  });
  portrait.addEventListener('pointerleave',()=>{aim=0;});

  // A projected height field. Draw far rows first, masking hidden lines
  // with the paper color so the folds remain legible on both palettes.
  function draw(force=false){
    prints.forEach((canvas,i)=>{if(force || onscreen.has(canvas)) print(canvas,i);});
    if(!force && !onscreen.has(surface)) return;
    const {ctx:c,w,h} = frame;
    c.clearRect(0,0,w,h);
    c.lineWidth = .85;
    c.strokeStyle = accent;
    c.fillStyle = preference.content;
    let back;
    for(let j=0;j<=45;j++){
      const z=j/45, row=[];
      for(let i=0;i<=84;i++){
        const x=i/84, u=x+.18*z;
        const ridge = exp(-((u-.69-.08*sin(time+z*4))**2)*25);
        const height = ridge*(.29+.12*cos(5*z+time)) + .062*sin(14*u+z*5-time)*sin(PI*x);
        const d=.82+.18*z;
        const px = .50+(x-.5)*d*.83+(z-.5)*(.15+.06*tilt);
        const py = .48+.33*z-.11*x-height*d+.07*cos(8*x+time+z*2);
        row.push([px*w,py*h]);
      }
      c.globalAlpha=1;
      c.beginPath();
      row.forEach(([x,y])=>c.lineTo(x,y));
      c.lineTo(row[84][0],h);
      c.lineTo(row[0][0],h);
      c.fill();
      c.beginPath();
      row.forEach(([x,y])=>c.lineTo(x,y));
      c.globalAlpha=.32+.47*z;
      c.stroke();
      if(back){
        c.beginPath();
        for(let i=0;i<=84;i+=2){
          c.moveTo(...back[i]);
          c.lineTo(...row[i]);
        }
        c.globalAlpha=.29;
        c.stroke();
      }
      back=row;
    }
  }
  function paint(){
    const style=getComputedStyle(html);
    preference.content=style.getPropertyValue('--paper').trim();
    accent=style.getPropertyValue('--accent').trim();
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===html.dataset.home)));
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
    control.textContent=paused?'Play motion':'Pause motion';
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
