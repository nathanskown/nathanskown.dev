// Resolve before paint. Never let a stale URL or a restored page override a choice.
window.NSKN = (() => {
  const root=document.documentElement;
  const modes=['light','dark','classic'];
  const links=[['about','About'],['career','Career'],['finance','Markets'],['sports','Sports'],['music','Games'],['under-the-hood','Under the hood']];
  const read=key=>{try{return localStorage.getItem(key);}catch{return null;}};
  function preferred(){
    const saved=read('nskn.home');
    const request=new URL(location.href).searchParams.get('theme');
    return modes.includes(saved)?saved:modes.includes(request)?request:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
  }
  function apply(mode){
    root.dataset.home=mode;
    root.classList.toggle('modern',mode!=='classic');
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta) meta.content=mode==='dark'?'#091215':mode==='classic'?'#020402':'#faf9f5';
    document.querySelectorAll('#appearance [data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===mode)));
    window.dispatchEvent(new Event('nskn-theme'));
  }
  function choose(mode){
    if(!modes.includes(mode)) return;
    const url=new URL(location.href);
    try{
      localStorage.setItem('nskn.home',mode);
      if(mode!=='classic') localStorage.setItem('nskn.modern',mode);
      url.searchParams.delete('theme');
    }catch{url.searchParams.set('theme',mode);}
    history.replaceState(history.state,'',url);
    if((root.dataset.home==='classic')!==(mode==='classic')) location.reload();
    else apply(mode);
  }
  apply(preferred());
  window.addEventListener('pageshow',e=>{
    if(!e.persisted) return;
    const next=preferred();
    if((next==='classic')!==(root.dataset.home==='classic')) location.reload();
    else if(next!==root.dataset.home) apply(next);
  });
  function navigation(parent){
    const section=location.pathname.split('/')[1];
    const nav=document.createElement('nav');
    nav.id='section-navigation';
    nav.setAttribute('aria-label','Site');
    nav.innerHTML='<button type="button" aria-expanded="false" aria-controls="site-links">Menu</button>'+
      '<div id="site-links">'+links.map(([path,name])=>'<a href="/'+path+'/"'+(section===path?' aria-current="page"':'')+'>'+name+'</a>').join('')+'</div>';
    parent.append(nav);
    const toggle=nav.querySelector('button');
    toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
    nav.onkeydown=e=>{
      if(e.key==='Escape'){toggle.setAttribute('aria-expanded','false');toggle.focus();}
    };
    document.addEventListener('click',e=>{if(!nav.contains(e.target))toggle.setAttribute('aria-expanded','false');});
  }
  function picker(parent){
    const menu=document.createElement('details');
    menu.id='appearance';
    menu.innerHTML='<summary><span aria-hidden="true">◐</span> Appearance</summary><div>'+
      modes.map((mode,i)=>'<button type="button" data-choice="'+mode+'" aria-pressed="'+(mode===root.dataset.home)+'">'+['Light','Dark','Classic Terminal'][i]+'</button>').join('')+'</div>';
    const summary=menu.querySelector('summary');
    function close(){menu.open=false;summary.focus();}
    menu.onkeydown=e=>{if(e.key==='Escape'&&menu.open){e.stopPropagation();close();}};
    menu.querySelectorAll('button').forEach(b=>b.onclick=()=>{close();choose(b.dataset.choice);});
    for(const type of ['click','focusin']) document.addEventListener(type,e=>{if(!menu.contains(e.target))menu.open=false;});
    parent.append(menu);
  }
  const exit=()=>choose(read('nskn.modern')==='dark'?'dark':'light');
  return {navigation,picker,exit};
})();
