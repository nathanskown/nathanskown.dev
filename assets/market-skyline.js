// Decorative architecture. Heights are periodic waves, independent of quotes.
customElements.define('market-skyline', class extends HTMLElement {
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
      @media(max-width:760px){button{right:-6px;bottom:-10px;border-color:transparent;background:none}}
    </style><canvas aria-hidden="true"></canvas><button type="button" part="pause"></button>`;
    const canvas = shadow.querySelector('canvas');
    const button = shadow.querySelector('button');
    const c = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let paused = reduced.matches, visible = false, phase = 0, last = 0, frame;
    let aim = 0, tilt = 0, paper, ink, soft;
    paused ||= NSKN.motion.paused();

    function face(color,...points) {
      c.beginPath();
      for(const [x,y] of points) c.lineTo(x,y);
      c.closePath();
      c.fillStyle=color;
      c.fill();
      c.stroke();
    }
    // Landing page: a whole city, edge to edge. The tower nearest the chosen page rises.
    const wide=this.hasAttribute('wide');
    let lift=0,raise=0,spot=0;
    function city(){
      const scale=canvas.width<1100?canvas.width/620:Math.max(canvas.width/1500,canvas.height/620);
      const W=canvas.width/scale,H=canvas.height/scale,small=canvas.clientWidth<600;
      c.resetTransform();
      c.clearRect(0,0,canvas.width,canvas.height);
      c.scale(scale,scale);
      c.strokeStyle=ink;
      c.lineWidth=Math.max(1.2,1/scale);
      c.lineJoin='round';
      const at=spot*W;
      for(let s=0;s<13;s++){
        const y=H-118+s*14;
        for(let d=-1+s%2;d*32<W+40;d+=2){
          const x=d*32+tilt*(s-6)*1.6,u=x/W;
          // Low on the left, where the title stands; the downtown is on the right.
          const town=small?.5+.5*Math.sin(u*Math.PI):.1+.9/(1+Math.exp(-(u-.5)*11));
          const crest=Math.sin(d*.71+s*.93-phase);
          const block=.5+.5*Math.sin(d*12.9898+s*78.233);
          const near=lift*Math.exp(-(((x-at)/72)**2)-((s-7)/3.2)**2);
          const height=26+town*H*(small?.26:.4)*(.3+.7*block)*(1-.045*Math.abs(s-5))+16*crest*(.4+town)+near*H*.3;
          const top=y-height;
          face(paper,[x-28,y],[x,y+12],[x,top+12],[x-28,top]);
          face(ink,[x,y+12],[x+28,y],[x+28,top],[x,top+12]);
          face(crest>.62||near>.5?soft:paper,[x-28,top],[x,top-12],[x+28,top],[x,top+12]);
          c.beginPath();
          for(let floor=7;floor<height-2;floor+=7){
            c.moveTo(x-28,y-floor);
            c.lineTo(x,y+12-floor);
          }
          c.stroke();
        }
      }
    }
    this.point=u=>{   // 0 to 1 across the page, or null to let the tower settle
      raise=u===null?0:1;
      if(u!==null)spot=u;
      if(paused||reduced.matches){lift=raise;tilt=0;draw();}
    };
    function draw(){
      if(wide)return city();
      const w=canvas.width,h=canvas.height;
      const scale=Math.min(w/554,h/364);
      if(!scale) return;
      c.resetTransform();
      c.clearRect(0,0,w,h);
      c.translate(w/2,h/2+67*scale);
      c.scale(scale,scale);
      c.transform(1,0,tilt*.1,1,0,0);
      c.strokeStyle=ink;
      c.lineWidth=Math.max(1.35,1/scale);
      c.lineJoin='round';
      // A crest travels diagonally through the blocks. Paint the far row first.
      for(let j=0;j<8;j++) for(let k=0;k<8;k++){
        const x=(k-j)*32, y=(k+j-7)*14;
        const crest=Math.sin(k*.84+j*.58-phase);
        const ridge=Math.exp(-((k-4)**2+(j-2)**2)/6);
        const height=43+115*ridge+28*crest+11*Math.cos(j-2*phase);
        const top=y-height;
        face(paper,[x-28,y],[x,y+12],[x,top+12],[x-28,top]);
        face(ink,[x,y+12],[x+28,y],[x+28,top],[x,top+12]);
        face(crest>.62?soft:paper,[x-28,top],[x,top-12],[x+28,top],[x,top+12]);
        c.beginPath();
        for(let floor=7;floor<height-2;floor+=7){
          c.moveTo(x-28,y-floor);
          c.lineTo(x,y+12-floor);
        }
        c.stroke();
      }
    }
    const resize=()=>{
      const css=getComputedStyle(this);
      [paper,ink,soft]=['--paper','--accent','--soft'].map(key=>css.getPropertyValue(key).trim());
      const ratio=Math.min(devicePixelRatio,2);
      canvas.width=Math.round(canvas.clientWidth*ratio);
      canvas.height=Math.round(canvas.clientHeight*ratio);
      draw();
    };
    function tick(now){
      if(now-last>=1000/30){
        phase=(phase+Math.min(now-last,80)*Math.PI/6000)%(2*Math.PI);
        tilt+=(aim-tilt)*.09;
        lift+=(raise-lift)*.12;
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
