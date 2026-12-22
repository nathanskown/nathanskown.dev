// Keep the application mount point intact, including pages that redraw on data updates.
(() => {
  const root=document.documentElement;
  const section=location.pathname.split('/')[1];
  const theme=root.dataset.home;
  if(theme==='classic') return;
  // The full-screen story and daily puzzle already have their own compact navigation.
  if(location.pathname.startsWith('/wip/nuke-survival-story/')){
    root.dataset.section='narrative';
    return;
  }
  root.dataset.section=section;
  if(location.pathname.startsWith('/wip/redrawn/')) return;
  const links=[['about','About'],['career','Career'],['finance','Markets'],['sports','Sports'],['music','Games'],['under-the-hood','Under the hood']];
  const top=document.createElement('div');
  top.id='masthead';
  top.setAttribute('role','navigation');
  top.setAttribute('aria-label','Site');
  top.innerHTML=`
    <a href="/" aria-label="Nathan Skown home"><svg viewBox="0 0 36 30" width="32" aria-hidden="true"><path d="M2 27V3l17 24V3M17 3l17 24V3" stroke="currentColor" fill="none" stroke-width="4" stroke-linejoin="bevel"/></svg>NSKN</a>
    <button type="button" aria-expanded="false" aria-controls="site-links">Menu</button>
    <div id="site-links">${links.map(([path,name])=>`<a href="/${path}/" ${section===path?'aria-current="true"':''}>${name}</a>`).join('')}</div>
    <label><span aria-hidden="true">◐</span> <select aria-label="Appearance"><option value="light">Light</option><option value="dark">Dark</option><option value="classic">Classic Terminal</option></select></label>`;
  const toggle=top.querySelector('button');
  toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
  top.onkeydown=e=>{
    if(e.key==='Escape' && toggle.getAttribute('aria-expanded')==='true'){
      toggle.setAttribute('aria-expanded','false');
      toggle.focus();
    }
  };
  const select=top.querySelector('select');
  function apply(mode){
    select.value=mode;
    root.dataset.home=mode;
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta) meta.content=mode==='dark'?'#091215':'#faf9f5';
  }
  apply(theme);
  select.onchange=()=>{
    const mode=select.value;
    const url=new URL(location.href);
    try {
      localStorage.setItem('nskn.home',mode);
      if(mode!=='classic') localStorage.setItem('nskn.modern',mode);
      url.searchParams.delete('theme');
    } catch {url.searchParams.set('theme',mode);}
    if(mode==='classic') {
      url.searchParams.set('theme',mode);
      location.assign(url);
    } else {
      history.replaceState(history.state,'',url);
      apply(mode);
    }
  };
  document.body.prepend(top);
  document.addEventListener('DOMContentLoaded',()=>{
    // Preserve existing skip handlers and make them the first stop on every route.
    const skip=document.querySelector('.skip,.nk-skiplink,.t-skip,.mx-skip');
    if(skip) top.prepend(skip);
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
