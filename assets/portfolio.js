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
// Orthographic trefoil. The tube is the union of spheres along a closed
// curve. A small reusable depth map clips hoops at all three crossings.
function mountKnot(canvas,refresh,isPaused) {
  const {cos,sin,PI,hypot}=Math;
  const tau=2*PI, r=.76, grid=384, step=grid/8, mid=grid/2;
  const depth=new Float32Array(grid*grid);
  const rows=[];
  for(let y=-Math.floor(r*step);y<=r*step;y++){
    const dx=Math.floor(Math.sqrt((r*step)**2-y*y));
    const zs=new Float32Array(2*dx+1);
    for(let x=-dx;x<=dx;x++)zs[x+dx]=Math.sqrt(r*r-(x*x+y*y)/(step*step));
    rows.push({offset:y*grid-dx,zs});
  }
  const n=396;
  const base=Array.from({length:n},(_,i)=>{
    const a=tau*i/n;
    return [2*cos(2*a)+cos(a),2*sin(2*a)-sin(a),1.12*sin(3*a)];
  });
  const centers=base.map(()=>new Float32Array(3));
  const arcs=Array.from({length:49},(_,i)=>[r*cos(i*PI/48),r*sin(i*PI/48)]);
  let yaw=0,pitch=0,drag=null,start=0,restYaw=0,restPitch=0;
  const hint=document.getElementById('knot-hint');
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=(v,max)=>Math.min(max,Math.max(-max,v));
  let pan=0,lift=0,px=0,py=0;
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||drag||isPaused()||calm.matches)return;
    px=clamp(2*e.clientX/innerWidth-1,1);
    py=clamp(2*e.clientY/innerHeight-1,1);
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',()=>{px=py=0});
  function draw(c,w,h,color,t){
    if(!isPaused()&&!calm.matches&&!drag){
      pan+=(px-pan)*.085;lift+=(py-lift)*.085;
    }
    const frequency=t*tau/(12*.46);
    const ax=pitch-.14*lift+.17*sin(frequency),ay=yaw+.18*pan+.21*cos(frequency),az=-.36+.13*sin(frequency);
    const cx=cos(ax),sx=sin(ax),cy=cos(ay),sy=sin(ay),cz=cos(az),sz=sin(az);
    let left=4,right=-4,top=4,bottom=-4;
    depth.fill(-10);
    for(let i=0;i<n;i++){
      const [x,y,z]=base[i];
      const a=x*cy+z*sy,b=z*cy-x*sy,d=y*cx-b*sx;
      const p=centers[i];
      p[0]=a*cz-d*sz;p[1]=a*sz+d*cz;p[2]=b*cx+y*sx;
      left=Math.min(left,p[0]);right=Math.max(right,p[0]);
      top=Math.min(top,p[1]);bottom=Math.max(bottom,p[1]);
      const center=Math.round(mid+p[0]*step)+grid*Math.round(mid+p[1]*step);
      for(const {offset,zs} of rows){
        const j=center+offset;
        for(let k=0;k<zs.length;k++){
          const height=p[2]+zs[k];
          if(depth[j+k]<height)depth[j+k]=height;
        }
      }
    }
    const scale=Math.min(w/7.76,h/7.76);
    if(!scale)return;
    c.save();
    c.translate(w/2-scale*(left+right)*.5,h/2-scale*(top+bottom)*.5);
    c.scale(scale,scale);
    c.strokeStyle=color;c.lineWidth=Math.max(.023,.85/scale);c.lineCap='round';
    c.beginPath();
    const stride=scale<26?4:scale<37?3:2;
    for(let i=0;i<n;i+=stride){
      const [x,y,z]=centers[i],p=centers[(i+n-1)%n],q=centers[(i+1)%n];
      const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2];
      const len=hypot(dx,dy,dz),flat=hypot(dx,dy)||.0001;
      const u=dx/flat,v=dy/flat,slant=dz/len;
      let pen=false;
      for(const [a,b] of arcs){
        const X=x-v*a-u*slant*b,Y=y+u*a-v*slant*b,Z=z+flat/len*b;
        const gx=mid+X*step, gy=mid+Y*step;
        const cell=Math.floor(gx)+grid*Math.floor(gy);
        const fx=gx%1,fy=gy%1;
        const front=(1-fy)*((1-fx)*depth[cell]+fx*depth[cell+1])
          +fy*((1-fx)*depth[cell+grid]+fx*depth[cell+grid+1]);
        // Allow a little more raster error where the surface grazes the camera.
        if(front-Z>.055+.03/(.12+b*flat/len)){pen=false;continue}
        if(pen)c.lineTo(X,Y);else c.moveTo(X,Y);
        pen=true;
      }
    }
    c.stroke();c.restore();
  }
  function settle(){
    if(drag||!start)return;
    const s=Math.min(1,(performance.now()-start)/1050);
    const weight=(1+5*s)*(1-s)**5;
    yaw=restYaw*weight;pitch=restPitch*weight;
    if(s===1)start=0;
  }
  function release(){
    if(!drag)return;
    drag=null;
    canvas.classList.remove('held');
    hint.textContent='Drag to turn';
    if(!isPaused()&&!calm.matches){
      restYaw=yaw%tau; if(Math.abs(restYaw)>PI)restYaw-=Math.sign(restYaw)*tau;
      restPitch=pitch;start=performance.now();
    }
    refresh();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||drag)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch};
    start=0;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('held');
    hint.textContent=isPaused()||calm.matches?'Release to hold':'Release to settle';
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const factor=4/Math.max(160,Math.min(canvas.clientWidth,canvas.clientHeight));
    yaw=drag.yaw+(e.clientX-drag.x)*factor;
    pitch=clamp(drag.pitch-(e.clientY-drag.y)*factor,1.45);
    refresh();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(event,e=>{if(drag?.id===e.pointerId)release()});
  }
  window.addEventListener('blur',release);
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','Escape'].includes(e.key))return;
    e.preventDefault();start=0;
    if(e.key==='Home'||e.key==='Escape')pitch=yaw=0;
    else{
      yaw+=(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)*.22;
      pitch=clamp(pitch+(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)*.22,1.45);
    }
    refresh();
  });
  return {draw,settle,held:()=>!!drag};
}

// Each scene uses the existing project canvas and the homepage animation clock.
const portalArt=(()=>{
    const {sin,cos,PI,sqrt} = Math;
    const tau=PI*2;
    // A continuous raised seam on a unit sphere, with tangent and cross-seam
    // directions precomputed so the stitches turn with the leather.
    function seam(t){
      return [.75*cos(t)+.25*cos(3*t), .75*sin(t)-.25*sin(3*t), sqrt(.75)*sin(2*t)];
    }
    const stitches=Array.from({length:108},(_,i)=>{
      const t=tau*i/108, p=seam(t), q=seam(t+.001);
      const d=q.map((v,k)=>v-p[k]), len=Math.hypot(...d);
      const [x,y,z]=p, [a,b,f]=d.map(v=>v/len);
      const cross=[y*f-z*b,z*a-x*f,x*b-y*a];
      return [-1,0,1].map(s=>p.map((v,k)=>v+s*.065*cross[k]+Math.abs(s)*.034*d[k]/len));
    });
    const curve=Array.from({length:433},(_,i)=>seam(tau*i/432));

  function stadium(c,w,h,ink,paper,seconds,tilt){
      const scale=Math.min(w/560,h/345);
      const phase=(seconds*1.16+.1)%tau;
      c.scale(scale,scale);
      c.lineCap='round';
      c.lineJoin='round';
      c.strokeStyle=ink;
      const weight=Math.max(1.55,1/scale);
      const pitch=.32*sin(phase)+.36*tilt;
      const yaw=.28*cos(phase)+.24*tilt;
      const radius=144;
      function project([x,y,z]){
        const u=x*cos(yaw)+z*sin(yaw),v=z*cos(yaw)-x*sin(yaw);
        return [radius*u,radius*(y*cos(pitch)-v*sin(pitch)),y*sin(pitch)+v*cos(pitch)];
      }
      function disk(x,y,r,color){
        c.fillStyle=color;
        c.beginPath();
        c.arc(x,y,r,0,tau);
        c.fill();
        c.stroke();
      }
      c.rotate(-.36+.09*sin(phase)+tilt*.15);
      const orbit=phase*2;
      function satellite(){
        c.lineWidth=3;
        c.strokeStyle=paper;
        disk(259*cos(orbit),71*sin(orbit),10,ink);
        c.strokeStyle=ink;
      }
      function tracks(start){
        c.lineWidth=weight;
        for(let i=0;i<5;i++){
          c.beginPath();
          c.ellipse(0,0,259-i*6,71-i*7,0,start,start+PI);
          c.stroke();
        }
      }
      tracks(PI);
      if(sin(orbit)<0)satellite();
      // Wide paper borders keep the channels distinct from the fine contour lines.
      function channel(width){
        c.strokeStyle=paper;
        c.lineWidth=width+7;
        c.stroke();
        c.strokeStyle=ink;
        c.lineWidth=width;
        c.stroke();
      }
      function football(){
        c.rotate(-.14+.1*sin(phase)+.1*tilt);
        const length=188;
        const depth=x=>112*Math.pow(Math.max(0,1-(x/length)**2),.76);
        function panel(start,end,factor,step){
          for(let x=start;step>0?x<=end:x>=end;x+=step)c.lineTo(x,depth(x)*factor);
        }
        c.beginPath();
        panel(-length,length,-1,2);
        panel(length,-length,1,-2);
        c.closePath();
        c.fillStyle=paper;
        c.fill();
        c.lineWidth=weight*1.5;
        c.stroke();
        c.clip();
        for(let j=-17;j<=17;j++){
          c.beginPath();
          panel(-length,length,sin(j*PI/36),2);
          c.lineWidth=weight;
          c.stroke();
        }
        for(const sign of [-1,1]){
          c.beginPath();
          c.moveTo(98*sign,-100);
          c.quadraticCurveTo(143*sign,0,98*sign,100);
          c.strokeStyle=paper;
          c.lineWidth=24;
          c.stroke();
          c.strokeStyle=ink;
          c.lineWidth=13;
          c.stroke();
        }
        const seamHeight=-.3+.18*sin(phase)+.1*tilt;
        c.beginPath();
        panel(-length,length,seamHeight,2);
        channel(4);
        c.beginPath();
        for(let x=-56;x<=56;x+=16){
          const y=depth(x)*seamHeight;
          c.moveTo(x,y-15);
          c.quadraticCurveTo(x*1.07,y,x,y+15);
        }
        channel(6);
      }
      function basketball(){
        c.rotate(.52+.34*cos(phase)+.24*tilt);
        c.beginPath();
        for(let j=-50;j<=50;j++){
          const t=j/50, edge=sqrt(1-t*t);
          c.lineTo(radius*t,radius*edge*pitch);
        }
        c.moveTo(0,-radius);
        for(let j=-50;j<=50;j++){
          const t=j/50, edge=sqrt(1-t*t);
          c.lineTo(radius*edge*yaw,radius*t);
        }
        for(const sign of [-1,1]){
          c.moveTo(sign*110,-110);
          c.bezierCurveTo(sign*20+yaw*110,-54,sign*20+yaw*110,54,sign*110,110);
        }
        channel(6);
      }
      function baseball(){
        c.beginPath();
        let pen=false;
        for(const p of curve){
          const [x,y,z]=project(p);
          if(z>0){
            if(pen)c.lineTo(x,y);else c.moveTo(x,y);
          }
          pen=z>0;
        }
        c.strokeStyle=paper;
        c.lineWidth=26;
        c.stroke();
        c.strokeStyle=ink;
        c.lineWidth=2.6;
        c.stroke();
        c.lineWidth=3.2;
        for(const stitch of stitches){
          const [a,b,d]=stitch.map(project);
          if(b[2]<=0)continue;
          c.beginPath();
          c.moveTo(a[0],a[1]);
          c.lineTo(b[0],b[1]);
          c.lineTo(d[0],d[1]);
          c.stroke();
        }
      }
      function sphere(type){
        c.save();
        c.rotate(-PI/4+.22*sin(phase)+.22*tilt);
        c.lineWidth=weight;
        disk(0,0,radius,paper);
        c.clip();
        // Project parallel circles around the ball, drawing only their near sides.
        c.save();
        c.rotate(PI/4);
        for(let j=-21;j<=21;j++){
          const y=j/22, r=sqrt(1-y*y);
          c.beginPath();
          c.ellipse(0,y*radius*.98,r*radius,r*radius*.19,0,0,PI);
          c.stroke();
        }
        c.restore();
        if(type===0)baseball();
        else basketball();
        c.restore();
        c.lineWidth=weight;
        c.beginPath();
        c.arc(0,0,radius,0,tau);
        c.stroke();
      }
      // Flip edge-on at each change while the orbital track keeps moving.
      const turn=(seconds/1.72+2.55)%3;
      const type=Math.round(turn)%3;
      const distance=Math.abs(turn-Math.round(turn));
      const flip=Math.max(0,(distance-.43)/.07);
      c.save();
      c.scale(Math.max(.002,cos(flip*PI/2)),1);
      if(type===1)football();
      else sphere(type);
      c.restore();
      c.lineWidth=11;
      c.strokeStyle=paper;
      c.beginPath();
      c.ellipse(0,0,259,71,0,0,PI);
      c.stroke();
      c.strokeStyle=ink;
      tracks(0);
      if(sin(orbit)>=0)satellite();
    };

  function market(c,w,h,ink,paper,seconds,tilt){
    const scale=Math.min(w/520,h/365),phase=seconds*2.7;
    c.scale(scale,scale);
    c.translate(0,60);
    function face(color,...points) {
      c.beginPath();
      for(const [x,y] of points) c.lineTo(x,y);
      c.closePath();
      c.fillStyle=color;
      c.fill();
      c.stroke();
    }
      c.transform(1,0,tilt*.1,1,0,0);
      c.strokeStyle=ink;
      c.lineWidth=Math.max(1.35,1/scale);
      c.lineJoin='round';
      // A crest travels diagonally through the blocks. Paint the far row first.
      for(let j=0;j<8;j++) for(let k=0;k<8;k++){
        const x=(k-j)*32, y=(k+j-7)*14;
        const crest=Math.sin(k*.84+j*.58-phase);
        const ridge=Math.exp(-((k-4)**2+(j-2)**2)/6);
        const rise=Math.min(1,Math.max(0,seconds*2.3-(j+k)*.063));
        const height=12 + (31+115*ridge+28*crest+11*Math.cos(j-2*phase))*rise;
        const top=y-height;
        face(paper,[x-28,y],[x,y+12],[x,top+12],[x-28,top]);
        face(ink,[x,y+12],[x+28,y],[x+28,top],[x,top+12]);
        face(paper,[x-28,top],[x,top-12],[x+28,top],[x,top+12]);
        c.beginPath();
        for(let floor=11;floor<height-2;floor+=11){
          c.moveTo(x-28,y-floor);
          c.lineTo(x,y+12-floor);
        }
        c.stroke();
      }
    }

  function arcade(c,w,h,ink,paper,seconds,tilt){
    // A scrolling platform, one jump per note. Use integer pixel shapes.
    const fade=c.globalAlpha;
    const scale=Math.min(w/76,h/31);
    c.scale(scale,scale);
    c.translate(-38,-15);
    c.fillStyle=ink;
    const t=(seconds/1.95)%1;
    const leap=Math.max(0,1-((t-.5)/.315)**2);
    const y=17-Math.round(12*leap);
    const x=22+Math.round(2*tilt);
    const pixel=(a,b,dx=1,dy=1)=>c.fillRect(Math.round(a),Math.round(b),dx,dy);
    function stamp(rows,a,b){
      rows.forEach((row,j)=>{for(let k=0;k<row.length;k++)if(row[k]==='1')pixel(a+k,b+j)});
    }
    for(let j=0;j<15;j++){
      const px=(j*23+85-t*14)%76,py=(j*13)%18+2;
      c.globalAlpha=fade*(.25+.15*sin(j+seconds*3));
      pixel(px,py);
      if(j%4===2){pixel(px-1,py,3);pixel(px,py-1,1,3)}
    }
    c.globalAlpha=fade;
    pixel(1,26,74);
    for(let i=0;i<12;i++)pixel((i*7+70-70*t)%77,28,3);
    const step=Math.floor(seconds*7)%2;
    stamp(['00100000100','00010001000','00111111100','01101110110','11111111111','10111111101',leap?'00100000100':step?'10100000101':'00100000100',leap?'01000000010':step?'10100000101':'00011011000'],x-5,y);
    for(let i=0;i<2;i++){
      const a=22+70*(i+.5-t);
      if(a<-4||a>75)continue;
      stamp(['1111111','1000001','1100011','1010101','1001001','1111111'],a-3,20);
      if(t<.435||i){
        stamp(['00111','00101','00100','00100','11100','11100'],a,5);
      }else if(t<.76){
        c.globalAlpha=fade*(1-(t-.435)/.325);
        for(let k=0;k<9;k++){
          const d=5+(t-.435)*24;
          pixel(x+cos(k*tau/9)*d,9+sin(k*tau/9)*d);
        }
        c.globalAlpha=fade;
      }
    }
  }
  return [market,stadium,arcade];
})();

  const header=home.querySelector('header');
  header.querySelector('nav').remove();
  NSKN.navigation(header);
  NSKN.searchButton(header);
  NSKN.picker(header);
  NSKN.footer(home);
  window.addEventListener('nskn-theme',()=>paint());
  function showPanel(){
    if(location.hash==='#contact') location.replace('/career/#contact');
    if(location.hash==='#digest') location.replace('/sports/#digest');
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
  const cards=prints.map(el=>el.parentElement);
  const states=cards.map(()=>({mix:0,seconds:0,aim:0,tilt:0}));
  const mobile=matchMedia('(hover:none) and (pointer:coarse)');
  let active=-1,hover=-1,focus=-1;
  function activate(i){
    if(active===i)return;
    active=i;
    home.dataset.scene=i;
    cards.forEach((a,j)=>a.classList.toggle('open',j===i));
    if(paused||reduced.matches)draw(true);
  }
  function choose(){
    let pick=focus>=0?focus:hover;
    if(pick<0 && mobile.matches){
      let nearest=Infinity;
      cards.forEach((card,i)=>{
        const box=card.getBoundingClientRect();
        const d=Math.abs(box.top+box.height/2-innerHeight*.5);
        if(d<nearest && d<innerHeight*.32){nearest=d;pick=i;}
      });
    }
    activate(pick);
  }
  cards.forEach((a,i)=>{
    a.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'){hover=i;choose()}});
    a.addEventListener('pointermove',e=>{
      if(e.pointerType==='touch')return;
      const r=a.getBoundingClientRect();
      states[i].aim=2*(e.clientX-r.left)/r.width-1;
      if(!paused&&!reduced.matches){
        a.style.setProperty('--glint-x',100*(e.clientX-r.left)/r.width+'%');
        a.style.setProperty('--glint-y',100*(e.clientY-r.top)/r.height+'%');
      }
    });
    a.addEventListener('pointerleave',()=>{if(hover===i)hover=-1;states[i].aim=0;choose()});
    a.addEventListener('focus',()=>{if(a.matches(':focus-visible')){focus=i;choose()}});
    a.addEventListener('blur',()=>{if(focus===i)focus=-1;choose()});
  });
  let pending=false;
  function scrollCheck(){
    if(!mobile.matches||pending)return;
    pending=true;requestAnimationFrame(()=>{pending=false;choose()});
  }
  window.addEventListener('scroll',scrollCheck,{passive:true});
  window.addEventListener('resize',scrollCheck);
  function print(canvas, index) {
    const {ctx:c,w,h} = sheets[index];
    c.clearRect(0,0,w,h);
    c.save();
    const state=states[index],still=paused||reduced.matches;
    const mix=still?Number(index===active):state.mix;
    const open=mix*mix*(3-2*mix);
    c.translate(w/2,h/2);
    if(open>0){
      c.save();
      c.globalAlpha=open;
      c.scale(.76+.24*open,.76+.24*open);
      portalArt[index](c,w,h,sheets[index].ink,sheets[index].paper,still ? [1.1,.42,.7][index] : state.seconds,still?0:state.tilt);
      c.restore();
    }
    if(open===1){c.restore();return;}
    c.globalAlpha=1-open;
    c.scale(1-.24*open,1-.24*open);
    c.fillStyle = c.strokeStyle = sheets[index].ink;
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
        c.globalAlpha = (1-open)*(.11 + i*.008);
        c.fill();
        c.globalAlpha = .8*(1-open);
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
  paused ||= NSKN.motion.paused();
  let visible=true,manualFrame,knotTime=0;
  const knot=mountKnot(surface,()=>{
    if(!manualFrame)manualFrame=requestAnimationFrame(()=>{manualFrame=0;draw(true)});
  },()=>paused);

  function draw(force=false){
    prints.forEach((canvas,i)=>{if(force || onscreen.has(canvas)) print(canvas,i);});
    if(!force && !onscreen.has(surface)) return;
    const {ctx:c,w,h} = frame;
    c.clearRect(0,0,w,h);
    let pigment=accent;
    if(!paused&&!reduced.matches){
      const amount=states.reduce((sum,s)=>sum+s.mix,0);
      if(amount>0&&CSS.supports("color","color-mix(in srgb,red,blue)")){
        const gradient=c.createLinearGradient(0,0,w,h);
        const palette=html.dataset.home==='dark'?['#8af3ae','#ffac76','#e599ff']:['#00734e','#c24a13','#7d27c9'];
        for(const stop of [0,.55,1]){
          let ink=accent;
          states.forEach((s,i)=>{
            if(s.mix>0)ink='color-mix(in srgb,'+ink+','+palette[i]+' '+Math.round(s.mix*(stop===0?38:stop===1?64:99))+'%)';
          });
          gradient.addColorStop(stop,ink);
        }
        pigment=gradient;
      }
    }
    knot.draw(c,w,h,pigment,knotTime);
  }
  function paint(){
    const style=getComputedStyle(html);
    preference.content=style.getPropertyValue('--paper').trim();
    accent=style.getPropertyValue('--accent').trim();
    sheets=prints.map(canvas=>({...size(canvas),paper:getComputedStyle(canvas.parentElement).backgroundColor,ink:getComputedStyle(canvas).getPropertyValue('--art').trim()}));
    frame=size(surface);
    draw(true);
  }
  function tick(now){
    if(now-last>=1000/30){
      const dt=Math.min(now-last,80)*.00046;
      const elapsed=dt/.46;
      states.forEach((state,i)=>{
        state.mix=Math.min(1,Math.max(0,state.mix+elapsed*(active===i?3.2:-4.8)));
        state.seconds=state.mix?state.seconds+elapsed:0;
        state.tilt+=(state.aim-state.tilt)*.14;
      });
      time+=dt;
      if(!knot.held())knotTime+=dt;
      last=now;
      knot.settle();
      draw();
    }
    animation=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(animation);
    control.setAttribute('aria-label',paused?'Play motion':'Pause motion');
    control.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+(paused?'M8 5l11 7-11 7Z':'M9 6v12M15 6v12')+'"/></svg>';
    html.classList.toggle('motion-off',paused);
    if(paused)draw(true);
    if(!paused && visible && !document.hidden) animation=requestAnimationFrame(tick);
  }
  control.hidden=false;
  control.onclick=()=>{
    paused=!paused;
    NSKN.motion.set(paused);
  };
  NSKN.motion.on(off=>{if(off||!reduced.matches)paused=off;sync();});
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
  choose();
  sync();
})();

if(document.querySelector("#portfolio")){
// A dated editorial snapshot. Rotate only when in view and motion is enabled.
(()=>{
 const panel=document.querySelector('#today');
 const stories=[...panel.querySelectorAll('.today-list a')];
 const counter=panel.querySelector('output');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let index=0,visible=false,hovered=false,timer;
 function schedule(){
   clearTimeout(timer);
   if(!visible || document.hidden || hovered || panel.contains(document.activeElement)
      || document.documentElement.classList.contains('motion-off') || reduce.matches)return;
   timer=setTimeout(()=>show(index+1),7500);
 }
 function show(i,manual=false){
   index=(i+stories.length)%stories.length;
   stories.forEach((story,n)=>{
     story.classList.toggle('current',n===index);
     story.inert=n!==index;
   });
   counter.textContent=(index+1)+' / '+stories.length;
   if(manual)panel.querySelector('.announcement').textContent=stories[index].innerText;
   schedule();
 }
 panel.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{
   show(index+Number(btn.dataset.step),true);
 });
 panel.addEventListener('pointerenter',e=>{hovered=e.pointerType==='mouse';schedule()});
 panel.addEventListener('pointerleave',()=>{hovered=false;schedule()});
 panel.addEventListener('focusin',schedule);
 panel.addEventListener('focusout',()=>queueMicrotask(schedule));
 document.addEventListener('visibilitychange',schedule);
 reduce.addEventListener('change',schedule);
 new MutationObserver(()=>{
   schedule();
 }).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 new IntersectionObserver(([entry])=>{visible=entry.intersectionRatio>=.65;schedule()},{threshold:[0,.65]}).observe(panel);
 show(0);
})();

(()=>{
  const icons={
    sports:'<g transform="rotate(-34 24 24)"><path d="M5 24Q24 3 43 24Q24 45 5 24ZM6 24Q24 17 42 24M12 18Q17 24 12 30M36 18Q31 24 36 30M20 18v6m4-6v6m4-6v6"/></g>',
    markets:'<path d="M8 34h32M10 30V20m7 10V17m7 13v-7m7 7V16m7 14V11M9 16l9-5 6 5 13-10"/>',
    games:'<g transform="rotate(25 24 24)"><circle cx="24" cy="24" r="16"/><path d="M14 12Q27 24 14 36M34 12Q21 24 34 36M16 16l5-2m-3 7 5-1m-5 5h5m-6 5 5 2m10-16-5-2m3 7-5-1m5 5h-5m6 5-5 2"/></g>',
    music:'<path d="M8 21v6m5-11v16m5-23v30m6-24v18m6-22v26m5-18v10m5-8v6" stroke-width="2.8"/>'
  };
  const box=document.querySelector('#resume'),link=box.querySelector('a');
  // assets/appearance.js notes the last Markets, Sports or Games page this browser left (kept here for 7 days, never sent).
  function display(){
    const item=NSKN.recent();
    box.hidden=!item;
    if(!item)return;
    const area=item.url.split('/')[1];
    link.href=item.url;
    box.dataset.area=area==='finance'?'markets':area==='sports'?'sports':'games';
    link.querySelector('strong').textContent=item.title;
    link.querySelector('svg').innerHTML=icons[/^\/music\/(track|artist)\//.test(item.url)?'music':box.dataset.area];
  }
  display();
  box.querySelector('button').onclick=()=>{
    NSKN.recent(true);
    display();
    document.querySelector('.links a:last-child').focus({preventScroll:true});
  };
  window.addEventListener('pageshow',e=>{if(e.persisted)display()});
})();

// A fictional waterfront. The local clock sets the scene without geolocation.
(()=>{
 const holder=document.createElement('div'),canvas=document.createElement('canvas');
 holder.className='waterfront';
 holder.setAttribute('aria-hidden','true');
 holder.append(canvas);
 document.querySelector('#today').before(holder);
 const c=canvas.getContext('2d');
 const {sin,cos,PI,min,max,abs,exp,floor}=Math;
 const clamp=x=>max(0,min(x,1)),lerp=(a,b,t)=>a+t*(b-a);
 const rgb=h=>h.match(/[a-f0-9]{2}/gi).map(v=>parseInt(v,16));
 const mix=(a,b,t)=>'rgb('+a.map((v,i)=>Math.round(lerp(v,b[i],clamp(t)))).join(',')+')';
 const root=document.documentElement;
 const scene=document.querySelector('#portfolio');
 const colorWeights=[0,0,0];
 const local=()=>{const now=new Date();return now.getHours()+now.getMinutes()/60};
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let width,height,visible=false,elapsed=0,timer,controls;
 function render(){
  if(!width||!height)return;
  let seed=4471;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const hr=local(),dark=root.dataset.home==='dark';
  const daylight=clamp(min(hr-5,20-hr)/3);
  const twilight=exp(-(((hr-18.75)/1.55)**2))+exp(-(((hr-6.15)/1.35)**2));
  const night=1-daylight;
  const base=rgb(getComputedStyle(root).getPropertyValue('--paper').trim());
  const blend=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
  const tone=(day,evening,midnight)=>blend(blend(rgb(day),rgb(midnight),night),rgb(evening),twilight);
  const sky=dark?tone('335c66','875078','203650'):tone('e5e8f9','e9b8ca','9399cf');
  const horizon=dark?tone('8ab7b6','ffa878','566790'):tone('d8e4f9','ffc78f','8f91c3');
  const ink=dark?tone('163338','20213c','0b172b'):tone('676a9c','413b70','27284e');
  const light=dark?'#ffdb9e':'#fff1bf';
  const W=width,H=height,water=H*.85,unit=H/165;
  const x=v=>v*W;
  const gradient=(y,z,stops)=>{
    const g=c.createLinearGradient(0,y,0,z);
    stops.forEach(([n,color])=>g.addColorStop(n,color));return g;
  };
  function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
  function circle(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*PI);c.fill()}
  function line(points,color,w=1){
    c.beginPath();for(const p of points)c.lineTo(...p);
    c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function glow(u,v,r,color){
    const g=c.createRadialGradient(u,v,0,u,v,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');box(u-r,v-r,r*2,r*2,g);
  }
  const page=getComputedStyle(root).getPropertyValue('--paper').trim();
  box(0,0,W,H,gradient(0,water,[[0,page],[.27,mix(base,sky,.15)],[.64,mix(base,sky,.77)],[1,mix(horizon,sky,.08)]]));
  const sunX=x(.12+.76*clamp((hr-5)/15));
  const sunY=water-H*(.20+.39*sin(PI*clamp((hr-5)/15)));
  const glowX=hr<12?.22:.78;
  // A faint bank of wind-swept cloud, independent of the building seed.
  for(let i=0;i<7;i++){
    const u=((i*.317*W+elapsed*(1.4+i*.16))%(W+360))-180;
    const v=H*(.28+.045*(i%4)),r=H*(.36+.14*(i%3));
    c.save();c.translate(u,v);c.scale(1,.105);
    c.globalAlpha=.17+.26*daylight;
    glow(0,0,r*2.6,dark?'#b5b6fe66':'#ffffffed');
    glow(-r*.62,-r*.4,r,dark?'#9395db66':'#fffdf2de');
    c.restore();
  }
  const quiet=reduce.matches||root.classList.contains('motion-off');
  colorWeights.forEach((value,i)=>{
    const power=colorWeights[i]=quiet?0:value+((Number(scene.dataset.scene)===i?1:0)-value)*.35;
    if(power<.01)return;
    c.save();c.globalAlpha=power;
    glow(W*(.21+.29*i),water,H*1.65,['#4ddb968f','#ff8232a6','#986aff9c'][i]);
    c.restore();
  });
  c.save();
  c.globalAlpha=.54*twilight;
  const wash=c.createRadialGradient(x(glowX),water,0,x(glowX),water,H*2.05);
  wash.addColorStop(0,'#ffca74');wash.addColorStop(.32,'#fe96763b');wash.addColorStop(1,'#ffaf8200');
  box(0,0,W,water,wash);c.restore();
  for(let i=0;i<W/12;i++){
    const u=rnd()*W,v=(.14+rnd()*.56)*H;
    c.globalAlpha=night*(.4+.45*rnd())*(.8+.2*sin(elapsed+i));
    circle(u,v,.4+rnd()*.8,dark?'#ffefce':'#514687');
  }
  c.globalAlpha=1;
  c.save();
  c.globalAlpha=clamp(min(hr-5.25,19.95-hr)*1.3);
  glow(sunX,sunY,H*.33,'#ffbc644a');
  circle(sunX,sunY,H*.105,twilight>.3?'#fff1b3':'#ffcb71');
  c.restore();
  const moonX=x(.77+.04*sin(hr*.4)),moonY=.30*H;
  c.save();
  c.globalAlpha=clamp(max(hr-19,6-hr));
  c.translate(moonX,moonY);c.rotate(-.42);
  const mr=H*.077;
  c.beginPath();c.arc(0,0,mr,.65,PI*2-.65);c.bezierCurveTo(-mr*.53,-mr*.56,-mr*.53,mr*.56,mr*cos(.65),mr*sin(.65));
  c.fillStyle=dark?'#fff0cc':'#605896';c.fill();c.restore();
  for(let i=0;i<12;i++){
    const u=(rnd()*(W+150)+elapsed*(.7+rnd()))%(W+150)-75,v=(.26+rnd()*.36)*H;
    box(u,v,(18+rnd()*86)*unit,.9,dark?'#fbdec22b':'#ffffffad');
  }
  // Receding blocks follow two clusters separated by an open channel.
  function district(layer){
    let u=-8;
    while(u<W){
      const w=(10+rnd()*22)*unit;
      const t=u/W;
      const density=.16+.68*exp(-(((t-.23)/.127)**2))+.51*exp(-(((t-.69)/.10)**2));
      const h=H*(.04+density*(.09+rnd()*.38))*(1-layer*.16);
      const y=water-h;
      const color=mix(horizon,ink,.18+layer*.28+rnd()*.11);
      box(u,y,w,h+.5,color);
      if(rnd()<.5)box(u+w*.3,y-3,w*.46,4,color);
      if(layer>0){
        box(u+w*.7,y,w*.3,h,mix(ink,horizon,layer===1?.49:.16));
        for(let j=3;j<h-1;j+=4*unit)for(let k=2;k<w*.69-1;k+=4*unit){
          const p=rnd();
          const strength=clamp((.06+.39*night+.2*twilight-p)*9+.4*sin(elapsed*.45+p*957+u));
          if(strength>0){
            c.globalAlpha=strength;
            box(u+k,y+j,1.5*unit,1.8*unit,night>.15?light:mix(horizon,ink,.35));
            c.globalAlpha=1;
          }
        }
      }
      u+=w+unit*(rnd()*4-1);
    }
  }
  district(0);district(1);
  function tower(t,high,wide,roof){
    const u=x(t),w=wide*unit,h=high*H,y=water-h;
    const facade=mix(horizon,ink,.76),side=mix(horizon,ink,.98);
    if(roof===1){
      box(u-w*.32,y-7*unit,w*.64,8*unit,side);
      box(u-w*.17,y-11*unit,w*.34,6*unit,facade);
      box(u-.65,y-26*unit,1.3,16*unit,side);
      circle(u,y-26*unit,1,night>.4?'#ff875b':side);
    }
    if(roof===2){
      c.beginPath();c.moveTo(u-w*.5,y);c.lineTo(u+w*.5,y-14*unit);c.lineTo(u+w*.5,y+2);c.fillStyle=side;c.fill();
    }
    box(u-w*.5,y,w,h,facade);
    box(u+w*.19,y,w*.31,h,side);
    for(let j=3;j<high*165-1;j+=4){
      for(let k=2;k<wide-1;k+=3.6){
        const threshold=rnd();
        const lit=threshold<.05+night*.33+.21*twilight;
        if(lit)c.globalAlpha=.84+.16*sin(elapsed*.55+threshold*453);
        const color=lit&&night>.18?light:mix(horizon,ink,lit?.3:.61);
        box(u-w*.5+k*unit,y+j*unit,1.65*unit,2*unit,color);c.globalAlpha=1;
      }
    }
  }
  const compact=W<670;
  if(!compact){tower(.132,.27,32,2);tower(.273,.34,38,0);tower(.65,.32,24,1);tower(.742,.29,31,0);tower(.93,.23,23,0)}
  tower(.19,.39,22,0);tower(.24,.54,24,1);tower(.31,.30,18,2);
  tower(.693,.441,32,2);tower(.865,.30,23,1);
  district(2);
  const near=mix(ink,base,dark?.21:.06);
  // Suspension bridge, deck lights and piers.
  const span=x(.215),a=x(.395),b=a+span,deck=water-10*unit,peak=water-54*unit;
  box(a-span*.46,water-32*unit,span*1.92,33*unit,gradient(water-32*unit,water,[[0,'rgba('+ink.map(Math.round).join(',')+',0)'],[1,mix(horizon,ink,.73)]]));
  for(const u of [a,b]){
    box(u-2.3*unit,peak,4.6*unit,water-peak,near);
    box(u-4*unit,water-4,8*unit,5,near);
    circle(u,peak-1,1.4,night>.2?light:near);
  }
  const cable=[];
  for(let k=-12;k<=40;k++){
    const t=k/28,px=a+t*span;
    const py=t<0||t>1?peak+min(1,abs(t<0?t:1-t)*2.32)*40*unit:peak+4*t*(1-t)*36*unit;
    cable.push([px,py]);if(k%2===0)line([[px,py],[px,deck]],near,.65);
  }
  line(cable,near,1.25);
  c.globalAlpha=night*.92;
  for(let i=0;i<cable.length;i+=compact?5:2)circle(...cable[i],.92,light);
  c.globalAlpha=1;
  box(a-span*.45,deck,span*1.9,2.6*unit,near);
  for(let i=0;i<7;i++)box(a-span*.41+(i/7+elapsed*.043)%1*span*1.83,deck-2,3,1.7,night>.2?light:page);
  // Waterfront reflections use the same buildings, broken into short ripples.
  box(0,water,W,H-water,gradient(water,H,[[0,mix(ink,horizon,.36)],[1,mix(base,sky,.18)]]));
  const ratio=canvas.width/W;
  c.globalAlpha=.32;
  for(let j=1;j<H-water;j+=2){
    const shift=sin(j*1.52+elapsed*1.3)*j*.22;
    c.drawImage(canvas,0,(water-2-j*1.75)*ratio,canvas.width,ratio*1.65,shift,water+j,W,1.45);
  }
  c.globalAlpha=1;
  for(let i=0;i<W*.32;i++){
    const px=rnd()*W,py=rnd()*(H-water);
    c.globalAlpha=(1-py/(H-water))*.5;
    box(px+sin(elapsed+py)*2,water+py,1+rnd()*10,.8,rnd()<.2&&night>.3?light:page);
  }
  c.globalAlpha=1;
  c.save();
  const reflection=hr>=20||hr<5.5?moonX:sunX;
  for(let j=1;j<H-water;j+=2){
    const len=(5+22*rnd())*unit;
    c.globalAlpha=.64*(1-j/(H-water));
    box(reflection-len/2+4*sin(elapsed*2+j),water+j,len,1.3,'#fff4c9');
  }
  c.restore();
  box(0,water,W,1,near);
  // The ferry and its wake travel as one silhouette along the waterline.
  const boatX=(W*.39+elapsed*8*unit)%(W+120)-60;
  c.save();c.translate(boatX,water+H*.069);c.scale(unit,unit);
  for(let i=0;i<12;i++){
    c.globalAlpha=.6*(1-i/12);
    box(-18-i*4,1+sin(i+elapsed*3)*1.2,3,.9,light);
  }
  c.globalAlpha=1;c.fillStyle=near;c.beginPath();c.moveTo(-18,-5);c.lineTo(20,-5);c.lineTo(14,0);c.lineTo(-15,0);c.fill();
  box(-13,-10,25,5,mix(horizon,ink,.69));box(-7,-14,11,4,near);
  for(let i=0;i<6;i++)box(-11+4*i,-9,2.5,2.5,night>.2?light:page);
  box(-2,-18,1,4,near);circle(-1.5,-18,1.1,'#ff7846');
  c.globalAlpha=.46;box(-13,2,26,1,near);box(-7+sin(elapsed*3),4,14,1,light);
  c.restore();
  for(let j=0;j<4;j++){
    const px=(W*.38+elapsed*4+16*j)%(W+70)-20,py=H*(.35+.035*j+.02*sin(j*3));
    const f=2+sin(elapsed*2+j)*1.2;
    c.globalAlpha=daylight*.85;
    line([[px-4,py-f],[px,py],[px+4,py-f]],near,1.2);
  }
  c.globalAlpha=1;
 }
 function resize(){
   width=holder.clientWidth;height=holder.clientHeight;
   const dpr=min(2,devicePixelRatio);
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
   c.setTransform(dpr,0,0,dpr,0,0);render();
 }
 function sync(){
   clearInterval(timer);render();
   if(visible&&!document.hidden&&!reduce.matches&&!root.classList.contains('motion-off'))
      timer=setInterval(()=>{elapsed+=.10;render()},100);
 }
 new ResizeObserver(resize).observe(holder);
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(holder);
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['class','data-home']});
 document.addEventListener('visibilitychange',sync);
 reduce.addEventListener('change',sync);
 setInterval(()=>{if(!document.hidden)render()},60000);resize();
})();
}
if(document.querySelector('#today')){
 const time=document.querySelector('#today time');
 time.textContent=new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
 const stories=document.querySelectorAll('.today-copy');
 fetch('/data/finance/dashboard.json').then(r=>r.json()).then(d=>{
   const t=d.tiles.find(x=>x.id==='spx');
   // the line is the index itself: the last stretch of closes on file
   const v=(t?.c||[]).filter(Number.isFinite),lo=Math.min(...v),hi=Math.max(...v);
   if(v.length>5&&hi>lo)document.querySelector('.today-list svg').innerHTML='<polyline stroke-width="2.2" points="'+v.map((y,i)=>(2+94*i/(v.length-1)).toFixed(1)+','+(43-38*(y-lo)/(hi-lo)).toFixed(1)).join(' ')+'"/>';
   if(Number.isFinite(t?.pct)&&t.time)stories[0].textContent='S&P 500 · '+(t.pct>0?'+':'')+t.pct.toFixed(2)+'% as of '+new Date(t.time*1000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
 }).catch(()=>{});
 fetch('/data/sports/track/summary.json').then(r=>r.json()).then(d=>{
   const next=Object.entries(d.leagues).flatMap(([key,l])=>(l.pending||[]).map(g=>({...g,key,at:Date.parse(g.d+'Z')}))).filter(g=>g.at>Date.now()&&g.at<Date.now()+86400000).sort((a,b)=>a.at-b.at)[0];
   if(next)stories[1].textContent=next.key.toUpperCase()+' · Next scheduled start '+new Date(next.at).toLocaleString('en-US',{weekday:'short',hour:'numeric',minute:'2-digit'});
 }).catch(()=>{});
}
