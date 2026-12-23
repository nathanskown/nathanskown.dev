// Keep the application mount point intact, including pages that redraw on data updates.
(() => {
  const root=document.documentElement;
  const section=location.pathname.split('/')[1];
  const theme=root.dataset.home;
  const compact=location.pathname.startsWith('/wip/redrawn/')||location.pathname.startsWith('/wip/nuke-survival-story/');
  if(theme==='classic'||compact){
    if(theme!=='classic') root.dataset.section=location.pathname.includes('nuke-survival-story')?'narrative':section;
    document.addEventListener('DOMContentLoaded',()=>{
      const tools=document.createElement('div');
      tools.id=theme==='classic'?'classic-tools':'compact-tools';
      tools.setAttribute('role','navigation');
      tools.setAttribute('aria-label','Appearance settings');
      document.body.prepend(tools);
      NSKN.picker(tools);
    });
    return;
  }
  root.dataset.section=section;
  const top=document.createElement('div');
  top.id='masthead';
  top.setAttribute('role','region');
  top.setAttribute('aria-label','Site header');
  top.innerHTML=`
    <a href="/" aria-label="Nathan Skown home"><svg viewBox="0 0 36 30" width="32" aria-hidden="true"><path d="M2 27V3l17 24V3M17 3l17 24V3" stroke="currentColor" fill="none" stroke-width="4" stroke-linejoin="bevel"/></svg>NSKN</a>
  `;
  NSKN.navigation(top);
  NSKN.picker(top);
  document.body.prepend(top);
  document.addEventListener('DOMContentLoaded',()=>{
    // Preserve existing skip handlers and make them the first stop on every route.
    const skip=document.querySelector('.skip,.nk-skiplink,.t-skip,.mx-skip');
    if(skip) top.prepend(skip);
    if(section==='status') document.querySelector('h1').textContent='System status';
    if(section==='music'){
      for(const item of document.querySelectorAll('.mx-kicker,.k,#pillTrk,#pillArt')){
        for(const child of item.childNodes){
          if(child.nodeType===3) child.nodeValue=child.nodeValue.replace(/TRCK/g,'Track').replace(/ARTS/g,'Artist').replace(' DAILY',' daily');
        }
      }
    }
    const main=document.querySelector('main');
    if(main) main.tabIndex=-1;
  });
})();

// Line studies for the two personal pages. Each figure uses the section palette.
if(['about','career'].includes(document.documentElement.dataset.section)){
  document.addEventListener('DOMContentLoaded',()=>{
    const hero=document.querySelector('main .hero');
    if(!hero) return;
    const ns='http://www.w3.org/2000/svg';
    const art=document.createElementNS(ns,'svg');
    art.setAttribute('class','illustration');
    art.setAttribute('viewBox','0 0 360 390');
    art.setAttribute('aria-hidden','true');
    art.setAttribute('fill','none');
    if(document.documentElement.dataset.section==='career'){
      ['--co','--iv','--br'].forEach((tone,k)=>{
        const family=document.createElementNS(ns,'g');
        family.setAttribute('stroke','var('+tone+')');
        family.setAttribute('transform','rotate('+(k*120)+' 180 195)');
        for(let i=0;i<23;i++){
          const ring=document.createElementNS(ns,'ellipse');
          ring.setAttribute('cx',180);
          ring.setAttribute('cy',114+i*1.6);
          ring.setAttribute('rx',102-i*2.1);
          ring.setAttribute('ry',94-i*1.5);
          ring.setAttribute('transform','rotate('+(i*2.2)+' 180 133)');
          ring.setAttribute('opacity',.45+i*.02);
          family.append(ring);
        }
        art.append(family);
      });
    } else {
      for(let i=0;i<54;i++){
        const line=document.createElementNS(ns,'path');
        const offset=(i-27)*2.8;
        line.setAttribute('d','M 14 '+(240+offset)+' C 80 '+(360+offset)+' 230 '+(-130-offset)+' 328 '+(128+offset)+' S 55 '+(315-offset)+' 14 '+(240+offset)+'Z');
        line.setAttribute('stroke','currentColor');
        line.setAttribute('opacity',.55);
        art.append(line);
      }
    }
    hero.append(art);
  });
}

// Modern-only interactive figures. Never rewrite nodes managed by the dashboard renderer.
if (document.documentElement.classList.contains('modern')) {
  const root = document.documentElement;
  const section = root.dataset.section;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let stopped = false;
  try { stopped = localStorage.getItem('nskn.pause') === 'yes'; } catch {}
  root.classList.toggle('motion-off',stopped);
  document.addEventListener('DOMContentLoaded',()=>{
    const menu = document.querySelector('#appearance div');
    if (menu && section !== 'narrative') {
      const pause = document.createElement('button');
      pause.type='button';
      const sync=()=>{pause.textContent=stopped?'Play motion':'Pause motion';pause.hidden=motion.matches;};
      pause.onclick=()=>{
        stopped=!stopped;
        root.classList.toggle('motion-off',stopped);
        try { localStorage.setItem('nskn.pause',stopped?'yes':'no'); } catch {}
        sync();
      };
      sync();
      motion.addEventListener('change',sync);
      menu.append(pause);
    }
    const graphic=(name,lines)=>{
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 500 320');
      svg.setAttribute('class',name);
      svg.setAttribute('aria-hidden','true');
      svg.setAttribute('fill','none');
      svg.setAttribute('stroke','currentColor');
      svg.setAttribute('stroke-width','1.6');
      svg.innerHTML=lines;
      return svg;
    };
    if(section==='about'){
      const h=document.querySelector('.hero #h-top');
      if(h){
        h.textContent='The reason I built this site.';
        const intro=document.createElement('p');
        intro.className='lede';
        intro.textContent='I wanted to see what AI could really do and make the data I care about easier to trust.';
        h.after(intro);
      }
    }
    if(section==='career'){
      const rings=[...document.querySelectorAll('.hero .illustration g')];
      const seats=[...document.querySelectorAll('.hero .seat')].map((item,i)=>{
        const button=document.createElement('button');
        button.type='button';
        button.className=item.className;
        button.append(...item.childNodes);
        button.setAttribute('aria-pressed','false');
        button.onclick=()=>{
          const active=button.getAttribute('aria-pressed')!=='true';
          seats.forEach((seat,j)=>{
            seat.setAttribute('aria-pressed',String(active && i===j));
            rings[j].classList.toggle('chosen',active && i===j);
            rings[j].classList.toggle('dim-ring',active && i!==j);
          });
        };
        rings[i].style.setProperty('--shift',['0 -24px','24px 12px','-24px 12px'][i]);
        item.replaceWith(button);
        return button;
      });
    }
    if(section==='under-the-hood'){
      let layers='';
      for(let i=0;i<24;i++) layers+='<path style="--offset:'+((12-i)*4)+'px" d="M50 '+(102+i*5)+'l196 -89 204 89-204 89Z"/>';
      document.querySelector('main h1')?.before(graphic('layer-study',layers));
    }
    if(section==='music'){
      const title=document.querySelector('.mx-hero #pgTitle');
      if(title && document.querySelector('.tiles .tile')){
        title.textContent='How well do you know music?';
        title.parentNode.querySelector('.mx-lede').textContent='Two daily challenges. The same songs for everyone.';
        title.parentNode.querySelector('.mx-kicker').textContent='Daily games · Midnight CT';
        document.querySelectorAll('.mx-pill b').forEach(item=>{
          if(item.textContent==='NOT PLAYED')item.textContent='Not played';
        });
      }
      document.querySelectorAll('.tiles .tile').forEach((tile,i)=>{
        const name=i?'artist':'track';
        const heading=tile.querySelector('.tile-t');
        if(!heading) return;
        heading.textContent='Guess the '+name;
        tile.querySelector('.tile-go').textContent='Play '+name+' →';
        let drawing='';
        if(i){
          ['00100000100','00010001000','00111111100','01101110110','11111111111','10111111101','10100000101','00011011000'].forEach((row,y)=>{
            [...row].forEach((cell,x)=>{
              if(cell==='1')drawing+='<rect x="'+(102+27*x)+'" y="'+(55+27*y)+'" width="24" height="24" fill="currentColor" stroke="none"/>';
            });
          });
        }else{
          for(let k=0;k<55;k++){
            const z=Math.sin(k/54*Math.PI)*(36+86*Math.pow(Math.sin(k*.18),2));
            drawing+='<path style="--delay:'+k*3+'ms" d="M'+(34+8*k)+' '+(160-z)+'v'+2*z+'"/>';
          }
        }
        heading.before(graphic('game-study '+name,drawing));
      });
    }
  });
}

// The plots use equally spaced observations. Read the original samples, never interpolate prices.
if(document.documentElement.classList.contains('modern') && document.documentElement.dataset.section==='finance'){
  const tip=document.createElement('output');
  tip.className='chart-readout';
  tip.hidden=true;
  document.body.append(tip);
  const cache=new WeakMap();
  function bind(svg){
    const source=svg.dataset.series;
    const previous=cache.get(svg);
    if(previous?.source===source){
      // The template restores role=img on each render, including clock ticks.
      if(previous.interactive) svg.setAttribute('role','slider');
      return;
    }
    const [times,values,dec,unit]=JSON.parse(source);
    const max=values.length-1;
    const state={source,index:max};
    cache.set(svg,state);
    tip.hidden=true;
    svg.onpointermove=svg.onpointerdown=svg.onfocus=svg.onkeydown=null;
    if(max<1 || times.length!==values.length){
      svg.removeAttribute('tabindex');
      svg.setAttribute('role','img');
      for(const attr of ['min','max','now','text'])svg.removeAttribute('aria-value'+attr);
      return;
    }
    state.interactive=true;
    svg.setAttribute('role','slider');
    svg.setAttribute('tabindex','0');
    svg.setAttribute('aria-valuemin','0');
    svg.setAttribute('aria-valuemax',max);
    function move(index,show=true){
      state.index=Math.max(0,Math.min(max,index));
      const at=times[state.index], price=values[state.index];
      const value=Number.isFinite(price)?(unit==='$'?'$':'')+price.toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+(unit==='%'?'%':''):'Unavailable';
      const label=new Date(at*1000).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})+' · '+value;
      svg.setAttribute('aria-valuenow',state.index);
      svg.setAttribute('aria-valuetext',label);
      if(!show)return;
      const rect=svg.getBoundingClientRect();
      tip.textContent=label;
      tip.hidden=false;
      tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-4,rect.left+rect.width*state.index/max-tip.offsetWidth/2))+'px';
      tip.style.top=Math.max(4,rect.top-tip.offsetHeight)+'px';
    }
    move(max,false);
    svg.onfocus=()=>move(state.index);
    svg.onpointermove=svg.onpointerdown=e=>{
      const rect=svg.getBoundingClientRect();
      move(Math.round((e.clientX-rect.left)/rect.width*max));
    };
    svg.onpointerleave=svg.onblur=svg.onpointercancel=()=>{tip.hidden=true;};
    svg.onkeydown=e=>{
      const next={ArrowLeft:state.index-1,ArrowDown:state.index-1,ArrowRight:state.index+1,ArrowUp:state.index+1,Home:0,End:max};
      if(e.key==='Escape')tip.hidden=true;
      if(Object.hasOwn(next,e.key)){e.preventDefault();move(next[e.key]);}
    };
  }
  addEventListener('scroll',()=>{tip.hidden=true;},{passive:true});
  document.addEventListener('nskn-plot',e=>bind(e.target));
}
