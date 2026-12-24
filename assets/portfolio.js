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
      const turn=(seconds/1.72+1)%3;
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

  function market(c,w,h,ink,paper,t,tilt,open){
    const s=Math.min(w/302,h/162);
    c.scale(s,s);c.translate(tilt*6,7);
    const mint='#94dcb0',deep='#114f48',shade='#227569',cream='#e5ffbe';
    function poly(fill,...points){
      c.beginPath();for(const p of points)c.lineTo(...p);
      c.closePath();c.fillStyle=fill;c.fill();
    }
    function roof(x,y,r,fill){
      poly(fill,[x-r,y],[x,y-r*.39],[x+r,y],[x,y+r*.39]);
    }
    c.fillStyle='#ffb05c';c.beginPath();c.arc(78,-42,13,0,tau);c.fill();
    roof(0,16,138,deep);roof(0,11,138,mint);roof(0,11,130,shade);
    const lots=[[-47,2,49],[0,-16,55],[49,2,57],[-86,15,30],[-23,16,44],[25,17,34],[86,15,29],[-53,32,21],[0,36,37],[53,32,20],[0,53,15]];
    lots.forEach(([x,y,H],i)=>{
      let height=H*(.80+.2*open)+open*3*sin(t*2+i);
      if(i===0||i===5||i===9){
        c.fillStyle=deep;c.fillRect(x-14,y-height,28,height);
        for(let j=0;j<height;j+=4){
          c.strokeStyle=j%12?mint:cream;c.lineWidth=1.3;
          c.beginPath();c.ellipse(x,y-j,14,5,0,0,PI);c.stroke();
        }
        c.fillStyle=mint;c.beginPath();c.ellipse(x,y-height,14,5,0,0,tau);c.fill();return;
      }
      function block(r,z){
        for(const sign of [-1,1]){
          c.save();c.transform(sign,-.39,0,1,x,y);
          c.fillStyle=sign<0?shade:deep;c.fillRect(0,-z,r,z);
          for(let k=2;k<r-1;k+=4)for(let j=4;j<z;j+=5){
            c.fillStyle=open && (k+j+i+Math.floor(t*2))%7===0?'#ffe188':sign<0?mint:'#58a891';
            c.fillRect(k,-j,2,2);
          }
          c.restore();
        }
        y-=z;roof(x,y,r,cream);
      }
      block(17,height);
      if(i===1||i===4||i===8){
        block(12,i===1?11:6);block(7,5);
        if(i===1){c.fillStyle=ink;c.fillRect(x-1,y-10,2,10)}
      }else if(i===2||i===6){
        poly(mint,[x-17,y],[x,y-16],[x,y+7]);
        poly(cream,[x+17,y],[x,y-16],[x,y+7]);
      }
    });
  }

  function arcade(c,w,h,ink,paper,t,tilt,open){
    const scale=Math.min(w/248,h/152);
    c.scale(scale,scale);c.translate(tilt*6,0);
    const game=Math.floor(t/1.55)%4;
    const colors=['#c1b6ff','#7ef1d4','#ffab80','#bceb83'];
    const accent=colors[game],black='#161331';
    function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    function dot(x,y,r,color){c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill()}
    function pixel(rows,x,y,size,color){
      rows.forEach((row,j)=>[...row].forEach((v,k)=>{if(v==='1')rect(x+size*k,y+j*size,size,size,color)}));
    }
    for(let i=0;i<4;i++){
      const x=(i<2?-1:1)*(82+22*(i%2)), y=-9+26*(i%2)+4*sin(t*3+i);
      rect(x-6,y-1,14,3,ink);rect(x,y-7,2,15,ink);
    }
    rect(-59,-69,118,32,black);rect(-54,-64,108,20,accent);
    c.fillStyle=black;c.font='bold 14px monospace';c.textAlign='center';
    c.fillText(['TRCK','ARTS','DINGERS','ZOMBIE TOWER'][game],0,-49);
    rect(-55,-38,110,84,'#453585');rect(-49,-34,98,73,black);
    rect(-44,-29,88,63,'#24204b');
    if(game===0){
      dot(0,2,28,black);
      for(let r=10;r<=27;r+=4){
        c.strokeStyle=accent;c.lineWidth=1.5;c.beginPath();c.arc(0,2,r,t*3+r*.04,t*3+r*.04+5.6);c.stroke();
      }
      dot(0,2,8,accent);dot(0,2,2,black);
    }else if(game===1){
      for(let i=-8;i<=8;i++){
        const n=5+16*Math.abs(sin(i+t*5));rect(i*5-1.5,2-n,3,n*2,accent);
      }
    }else if(game===2){
      c.save();c.translate(0,1);c.rotate(PI/4);rect(-19,-19,38,38,accent);
      rect(-15,-15,30,30,black);
      for(let i=0;i<4;i++){rect(-20,-20,7,7,accent);c.rotate(PI/2)}
      c.restore();dot(0,2,3,accent);
    }else pixel(['00111100','01111110','11011011','11011011','11111111','00100100','11111111','10111101'], -24,-21,6,accent);
    for(let y=-28;y<34;y+=4)rect(-44,y,88,1,'#09052245');
    rect(-62,41,124,22,black);rect(-59,43,118,13,'#62519d');
    rect(-54,63,108,9,'#382972');rect(-38,31,4,20,black);dot(-36,30,8,'#fa795c');
    colors.forEach((color,i)=>dot(i*15+3,49,game===i?5:3.8,color));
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
    const scale=.89+.10*open;
    c.scale(scale,scale);
    portalArt[index](c,w,h,sheets[index].ink,sheets[index].paper,still?0:state.seconds,still?0:state.tilt,open);
    c.restore();
  }

  let sheets, frame, accent, last=0, animation;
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
   const from=stories[index],way=i<index?-1:1;
   index=(i+stories.length)%stories.length;
   const to=stories[index];
   stories.forEach((story,n)=>{
     story.classList.toggle('current',n===index);
     story.inert=n!==index;
   });
   // One card leaves as the next arrives, in the direction of travel.
   if(from!==to){
     to.dispatchEvent(new Event('show'));
     if(!reduce.matches&&!document.documentElement.classList.contains('motion-off')){
       from.animate([{visibility:'visible',opacity:1,transform:'none'},{visibility:'visible',opacity:0,transform:`translateX(${-28*way}px)`}],{duration:180,easing:'ease-in'});
       to.animate([{opacity:0,transform:`translateX(${28*way}px)`},{opacity:1,transform:'none'}],{duration:300,delay:110,fill:'backwards',easing:'cubic-bezier(.2,.7,.3,1)'});
     }
   }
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
  // A continuous pen drawing. Fade into the page at both edges of the strip.
  const pen=dark?mix(horizon,rgb('d4fbef'),.53):mix(ink,rgb('453099'),.45);
  const wash=mix(base,sky,.22+night*.18);
  const paper=mix(base,sky,.1);
  const mobile=W<700;
  box(0,0,W,H,gradient(0,H,[[0,page],[.36,mix(base,sky,.13)],[.81,mix(base,horizon,.52)],[1,page]]));
  const orb=x(.51+.055*sin((hr-12)*PI/12)),oy=H*(.28+.14*twilight);
  glow(orb,oy,H*1.35,twilight>.38?'#ff9d4866':dark?'#8edfcc33':'#ffcc813b');
  const radius=H*.103;
  if(night>.55&&twilight<.58){
   circle(orb,oy,radius,dark?light:pen);
   circle(orb+radius*.44,oy-radius*.31,radius*.89,mix(base,sky,.13));
  }else circle(orb,oy,radius,twilight>.35?'#fa8054':'#ffb653');
  c.save();
  for(let j=0;j<4;j++){
   c.globalAlpha=.24-j*.04;
   c.beginPath();c.arc(orb,oy,radius+4+j*4,0,PI*2);c.strokeStyle=pen;c.lineWidth=.65;c.stroke();
  }
  for(let j=0;j<W/19;j++){
   const u=rnd()*W,v=H*(.16+rnd()*.52);
   c.globalAlpha=night*.75;
   circle(u,v,.45+rnd()*.6,pen);
  }
  c.restore();
  const quiet=reduce.matches||root.classList.contains('motion-off');
  colorWeights.forEach((value,i)=>{
    const power=colorWeights[i]=quiet?0:value+((Number(scene.dataset.scene)===i?1:0)-value)*.35;
    if(power<.01)return;
    c.save();c.globalAlpha=power;
    glow(W*(.21+.29*i),water,H*1.65,['#4ddb968f','#ff8232a6','#986aff9c'][i]);
    c.restore();
  });
  box(0,0,W,H*.32,gradient(0,H*.32,[[0,page],[1,'rgba('+base.join(',')+',0)']]));
  // Two banks with open water in the middle.
  function building(u,w,h,style,far){
   const top=water-h,edge=u+w,mid=u+w*.5;
   const color=far?mix(base,ink,.36):pen;
   const lw=far?.65:1.1;
   let roof=[[u,top],[edge,top]];
   if(style===1)roof=[[u,top+12],[edge,top]];
   if(style===2)roof=[[u,top+10],[u+w*.18,top+10],[u+w*.18,top+4],[mid,top-3],[edge-w*.18,top+4],[edge-w*.18,top+10],[edge,top+10]];
   if(style===3)roof=Array.from({length:17},(_,k)=>[u+k*w/16,top+w*.48*(1-sin(PI*k/16))]);
   line([[u,water],...roof,[edge,water]],color,lw);
   c.fillStyle=far?wash:paper;c.fill();c.stroke();
   if(far)return;
   if(style===2)line([[mid,top-14],[mid,top]],color,1);
   c.save();c.clip();
   box(mid+w*.12,top,w*.4,h,mix(base,ink,.19+night*.24));
   for(let k=3;k<w-1;k+=4){
    if(style!==0)line([[u+k,top],[u+k,water]],pen,.5);
    for(let j=4;j<h-2;j+=6){
     const lit=rnd()<.26*night+.11*twilight;
     if(lit)box(u+k-1,top+j,2.6,3,dark?light:'#ef9855');
    }
   }
   for(let j=4;j<h;j+=style===0?4:12)line([[u,top+j],[edge,top+j]],pen,.52);
   c.restore();
  }
  const span=mobile?.32:.23;
  for(const far of [true,false]){
   for(let u=-8;u<W;){
    const w=(far?8+18*rnd():13+24*rnd())*unit;
    const t=(u+w/2)/W;
    const peak=t<.5?.23:.79;
    const h=H*(.09+.22*rnd()+.39*exp(-(((t-peak)/.084)**2))*(.45+.55*rnd()));
    if(abs(t-.5)>span*.5+w/(2*W))building(u,w,h*(far?.77:1),floor(4*rnd()),far);
    u+=w+(far?1:2)*unit;
   }
  }
  const a=x(.5-span*.5),b=W-a,deck=water-H*.12,rise=H*.23;
  const arch=(t,j)=>deck-4-rise*4*t*(1-t)+j*2.5;
  box(a-12,deck,b-a+24,water-deck,wash);
  for(let j=0;j<4;j++)line(Array.from({length:61},(_,k)=>[a+(b-a)*k/60,arch(k/60,j)]),pen,.95);
  for(let u=a+4;u<b;u+=7)line([[u,deck],[u,arch((u-a)/(b-a),0)]],pen,.65);
  for(const u of [a,b])box(u-2,deck,4,water-deck,pen);
  line([[0,deck],[W,deck]],pen,1.5);
  line([[0,deck+4],[W,deck+4]],pen,.7);
  // One train moves along the waterfront, reflected in the same water as the skyline.
  const train=(W*.55+elapsed*21*unit)%(W+120)-110;
  for(let k=0;k<3;k++){
   const u=train+k*33*unit;
   box(u,deck-8*unit,31*unit,8*unit,pen);
   for(let j=0;j<6;j++)box(u+(3+j*4.5)*unit,deck-6*unit,3*unit,3*unit,night>.3?light:page);
  }
  const scale=canvas.height/H;
  c.save();
  for(let j=1;j<H-water;j+=2){
   c.globalAlpha=.48*(1-j/(H-water));
   c.drawImage(canvas,0,(water-j*2.6)*scale,canvas.width,scale*1.6,sin(j*3)*3,water+j,W,1.3);
  }
  c.restore();
  line([[0,water],[W,water]],pen,1.2);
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
 setInterval(()=>{if(visible&&!document.hidden)render()},60000);resize();
})();
}
if(document.querySelector('#today'))(()=>{
 const time=document.querySelector('#today time');
 time.textContent=new Date().toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
 const cards=[...document.querySelectorAll('.today-list a')],copies=cards.map(c=>c.querySelector('.today-copy'));
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const read=k=>{try{const v=JSON.parse(localStorage.getItem(k));return v&&typeof v==='object'?v:{}}catch{return {}}};
 const json=u=>fetch(u).then(r=>{if(!r.ok)throw Error(r.status);return r.json()});
 const et=(ms,o)=>new Date(ms).toLocaleString('en-US',{timeZone:'America/New_York',...o});
 const clock={hour:'numeric',minute:'2-digit'};

 // Markets: the index's last session against its prior close, and what the time on the price means.
 json('/data/finance/dashboard.json').then(d=>{
   const t=d.tiles.find(x=>x.id==='spx');
   if(!Number.isFinite(t?.pct)||!Number.isFinite(t.price)||!t.time)return;
   const v=(t.c||[]).filter(Number.isFinite),lo=Math.min(...v,t.prev),hi=Math.max(...v,t.prev),y=p=>(43-38*(p-lo)/(hi-lo)).toFixed(1);
   if(v.length>5&&hi>lo)cards[0].querySelector('svg').innerHTML='<path opacity=".55" stroke-dasharray="3 4" d="M2 '+y(t.prev)+'H96"/><polyline stroke-width="2.2" points="'+v.map((p,i)=>(2+94*i/(v.length-1)).toFixed(1)+','+y(p)).join(' ')+'"/>';
   const at=t.time*1000,bell=Date.parse(d.session?.closeAt),day=et(at,{weekday:'short'});
   // an index stops with the bell, so a print stamped after it is that day's close
   const when=at>=bell-60000&&at<bell+43200000?'Closed · '+day+' close':Date.now()-at<2700000&&Date.now()<bell?'Open · '+et(at,clock)+' ET, delayed':'As of '+day+' '+et(at,clock)+' ET';
   const way=t.pct<0?'down':t.pct>0?'up':'';
   copies[0].innerHTML='<b>S&amp;P 500 <span class="n">'+t.price.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+'</span></b> <b class="n move '+way+'">'+(way==='up'?'▲ +':way?'▼ −':'')+Math.abs(t.pct).toFixed(2)+'%</b><small>'+when+'</small>';
 }).catch(()=>{});

 // Sports: one game at a time. A followed team comes first, then a live game, one about to start, and the latest final.
 const LG={nfl:['football/nfl','NFL'],nba:['basketball/nba','NBA'],nhl:['hockey/nhl','NHL'],mlb:['baseball/mlb','MLB'],ncaaf:['football/college-football','NCAAF','&groups=80'],ncaab:['basketball/mens-college-basketball','NCAAB','&groups=50'],ncaah:['hockey/mens-college-hockey','NCAAH']};
 let asked=0,leagues,coming;
 const follows=()=>{const l=read('skown.sports.follows.v2');return Array.isArray(l)?l:[]};
 async function scores(){
   if(Date.now()-asked<60000)return;
   asked=Date.now();
   const mine=follows(),now=Date.now(),near=g=>Math.abs(Date.parse(g.d+'Z')-now)<64800000;
   leagues||=await json('/data/sports/track/summary.json').then(d=>{
     coming=Object.keys(LG).flatMap(k=>(d.leagues[k]?.pending||[]).map(g=>[k,Date.parse(g.d+'Z')])).filter(g=>g[1]>now).sort((a,b)=>a[1]-b[1])[0];
     return Object.keys(LG).filter(k=>[...(d.leagues[k]?.pending||[]),...(d.leagues[k]?.recent||[])].some(near))});
   // a night's games belong to that evening's date until 4 AM Eastern
   const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(now-14400000).replace(/-/g,'');
   const wanted=[...new Set([...leagues.filter(k=>mine.some(f=>f.lg===k)),...leagues])].slice(0,4);
   const boards=await Promise.all(wanted.map(k=>json('/api/espn/site/v2/sports/'+LG[k][0]+'/scoreboard?dates='+day+(LG[k][2]||'')+'&limit=300').then(b=>(b.events||[]).map(e=>[k,e])).catch(()=>[])));
   const games=boards.flat().map(([k,e])=>{
     const c=e.competitions?.[0]||{},st=c.status?.type||e.status?.type||{},side=h=>{const x=(c.competitors||[]).find(x=>x.homeAway===h)||{};return {id:String(x.team?.id),name:x.team?.shortDisplayName||x.team?.abbreviation,score:typeof x.score==='object'?x.score?.displayValue:x.score,won:x.winner}};
     const a=side('away'),h=side('home');
     return {k,at:Date.parse(e.date),state:st.state,off:/POSTPONED|CANCELED/.test(st.name),detail:st.shortDetail||'',sides:[a,h],mine:mine.some(f=>f.lg===k&&(String(f.id)===a.id||String(f.id)===h.id))};
   }).filter(g=>!g.off&&g.sides.every(s=>s.name));
   const soon=g=>g.at-now<10800000,rank=g=>(g.mine?0:10)+(g.state==='in'?0:g.state==='pre'&&soon(g)?1:g.state==='post'?2:3);
   const g=games.sort((a,b)=>rank(a)-rank(b)||(a.state==='post'?b.at-a.at:a.at-b.at))[0];
   if(!g){if(coming)copies[1].innerHTML='<b>Next game: '+LG[coming[0]][1]+'</b><small>'+et(coming[1],{weekday:'short',...clock})+' ET</small>';return}
   const art={football:'<rect x="5" y="3" width="86" height="42" rx="2"/><path d="M15 3v42M81 3v42M26 3v42M37 3v42M48 3v42M59 3v42M70 3v42"/>',hockey:'<rect x="5" y="3" width="86" height="42" rx="14"/><path d="M48 3v42M35 3v42M61 3v42M14 6v36M82 6v36"/><circle cx="48" cy="24" r="7"/>',baseball:'<path d="M48 45 20 20Q48-8 76 20ZM48 45 36 33 48 22 60 33Z"/>'}[LG[g.k][0].split('/')[0]];
   if(art)cards[1].querySelector('svg').innerHTML='<g stroke-width="1.65">'+art+'</g>';
   const live=g.state==='in',pre=g.state==='pre',s=g.sides.map(x=>+x.score);
   const status=live?g.detail.replace(/^(.+) - (\w+)$/,'$2 · $1'):pre?et(g.at,clock)+' ET':/OT|SO|\/\d/.test(g.detail)?g.detail:'Final';
   copies[1].className='today-copy board';
   copies[1].innerHTML=g.sides.map((x,i)=>'<span class="team'+(!pre&&s[i]<s[1-i]?' behind':'')+'"><b>'+esc(x.name)+'</b>'+(pre?'':' <b class="n">'+esc(x.score)+'</b>')+'</span>').join('<i> '+(pre?'at':'')+' </i>')+'<span class="when'+(live?' live':'')+'"> '+esc(status)+'<small> '+LG[g.k][1]+(g.mine?' · Following':'')+'</small></span>';
 }
 const refresh=()=>scores().catch(()=>{});
 refresh();
 cards[1].addEventListener('show',refresh);

 // Games: today's four dailies, read from each game's own save and never written. Scores stay in their own games.
 function dailies(){
   const now=new Date(),two=n=>String(n).padStart(2,'0'),local=now.getFullYear()+'-'+two(now.getMonth()+1)+'-'+two(now.getDate());
   const part=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
   const central=part.year+'-'+part.month+'-'+part.day,m=read('nskn.music.v1');
   const list=[['Guess the Track','/music/track/',m.track?.dailyKey===central,1],['Guess the Artist','/music/artist/',m.artist?.dailyKey===central,1],['Dingers','/wip/dingers/',!!read('dingers.v2').days?.[local]?.done],['Zombie Tower','/wip/zombie-tower/',!!read('zombieTower.meta.v1').daily?.[local]?.score]];
   const left=list.filter(g=>!g[2]),next=left[0],done=4-left.length;
   const mins=(!next||next[3]?1440-(+part.hour*60+ +part.minute):1440-(now.getHours()*60+now.getMinutes())),reset=mins>=60?Math.floor(mins/60)+'h '+mins%60+'m':mins+'m';
   copies[2].innerHTML='<b>'+(next?(done?'Next: ':'')+next[0]:'All four dailies played')+'</b><span class="pips" role="img" aria-label="'+done+' of 4 daily games played today">'+list.map(g=>'<i'+(g[2]?' class="on"':'')+'></i>').join('')+'</span><small>'+(next?(done?done+' of 4 dailies played':next[3]?'Five songs, one second each':'Today’s daily')+'<span class="reset"> · resets in '+reset+'</span>':'New songs in '+reset)+'</small>';
   cards[2].href=next?next[1]:'/music/';
   cards[2].querySelector('.today-link').textContent=next?'Play now →':'Your results →';
 }
 dailies();
 cards[2].addEventListener('show',dailies);
 window.addEventListener('pageshow',e=>{if(e.persisted){dailies();refresh()}});
})();
