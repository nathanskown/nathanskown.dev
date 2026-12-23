customElements.define('sports-orbit', class extends HTMLElement {
  constructor() {
    super();
    const shadow = this.attachShadow({mode:'open'});
    shadow.innerHTML = `<style>
      :host{display:block;position:relative;min-width:0}
      canvas{display:block;width:100%;height:100%}
      button{position:absolute;bottom:0;right:0;border:1px solid var(--edge);border-radius:50%;
        background:var(--paper);color:var(--sub);width:44px;height:44px;cursor:pointer;display:grid;place-items:center}
      button:hover{color:var(--accent);border-color:currentColor}
      button:before{content:'';border-inline:2px solid;width:6px;height:14px}
      button[aria-label="Play motion"]:before{width:0;height:0;border:7px solid transparent;border-left:12px solid currentColor;border-right:0;margin-left:3px}
      @media(max-width:760px){button{right:-6px;bottom:-14px;border-color:transparent;background:none}}
    </style><canvas aria-hidden="true"></canvas><button type="button" part="pause"></button>`;
    const canvas = shadow.querySelector('canvas');
    const button = shadow.querySelector('button');
    const c = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let paused = reduced.matches, visible = false, phase = 0, last = 0, frame;
    let aim = 0, tilt = 0, paper, ink;
    paused ||= NSKN.motion.paused();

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
    let ball=-1;
    const draw=()=>{
      const w=canvas.width,h=canvas.height,scale=Math.min(w/566,h/356);
      if(!scale)return;
      c.resetTransform();
      c.clearRect(0,0,w,h);
      c.translate(w/2,h/2);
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
      const turn=phase*3/tau;
      const type=Math.round(turn)%3;
      if(type!==ball){ball=type;this.dispatchEvent(new CustomEvent('ball',{detail:type}));}
      const distance=Math.abs(turn-Math.round(turn));
      const flip=Math.max(0,(distance-.4)*10);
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
    const resize=()=>{
      const css=getComputedStyle(this);
      [paper,ink]=['--paper','--accent'].map(key=>css.getPropertyValue(key).trim());
      const ratio=Math.min(devicePixelRatio,2);
      canvas.width=Math.round(canvas.clientWidth*ratio);
      canvas.height=Math.round(canvas.clientHeight*ratio);
      draw();
    };
    function tick(now){
      if(now-last>=1000/30){
        phase=(phase+Math.min(now-last,80)*Math.PI/6000)%(2*Math.PI);
        tilt+=(aim-tilt)*.09;
        draw();
        last=now;
      }
      frame=requestAnimationFrame(tick);
    }
    function sync(){
      cancelAnimationFrame(frame);
      button.setAttribute('aria-label',paused?'Play motion':'Pause motion');
      if(visible && !paused && !document.hidden) frame=requestAnimationFrame(tick);
    }
    const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    const size=new ResizeObserver(resize);
    const reduce=()=>{if(reduced.matches){paused=true;sync()}};
    button.onclick=()=>{
      paused=!paused;
      NSKN.motion.set(paused);
    };
    NSKN.motion.on(off=>{if(off||!reduced.matches)paused=off;sync()});
    canvas.onpointermove=e=>{aim=2*e.offsetX/canvas.clientWidth-1};
    canvas.onpointerleave=()=>{aim=0};
    this.start=()=>{
      view.observe(this);
      size.observe(canvas);
      window.addEventListener('nskn-theme',resize);
      document.addEventListener('visibilitychange',sync);
      reduced.addEventListener('change',reduce);
      sync();
    };
    this.stop=()=>{
      view.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('nskn-theme',resize);
      document.removeEventListener('visibilitychange',sync);
      reduced.removeEventListener('change',reduce);
    };
  }
  connectedCallback(){this.start()}
  disconnectedCallback(){this.stop()}
});
