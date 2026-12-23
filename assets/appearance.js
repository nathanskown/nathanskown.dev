// Resolve before paint. Never let a stale URL or a restored page override a choice.
window.NSKN = (() => {
  const root=document.documentElement;
  const modes=['light','dark','classic'];
  const system=window.matchMedia('(prefers-color-scheme: dark)');
  // 'system' (the default) follows the device; it is a choice, never a look of its own
  const picked=()=>{const saved=read('nskn.home');return modes.includes(saved)?saved:'system';};
  const links=[['about','About'],['career','Career'],['finance','Markets'],['sports','Sports'],['music','Games'],['under-the-hood','Under the hood']];
  const read=key=>{try{return localStorage.getItem(key);}catch{return null;}};
  function preferred(){
    const saved=read('nskn.home');
    const request=new URL(location.href).searchParams.get('theme');
    return modes.includes(saved)?saved:modes.includes(request)?request:(system.matches?'dark':'light');
  }
  function apply(mode){
    root.dataset.home=mode;
    root.classList.toggle('modern',mode!=='classic');
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta) meta.content=mode==='dark'?'#091215':mode==='classic'?'#020402':'#faf9f5';
    document.querySelectorAll('#appearance [data-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.choice===picked())));
    window.dispatchEvent(new Event('nskn-theme'));
  }
  function choose(mode){
    if(mode!=='system'&&!modes.includes(mode)) return;
    const url=new URL(location.href);
    try{
      localStorage.setItem('nskn.home',mode);
      if(mode==='system') localStorage.removeItem('nskn.modern');
      else if(mode!=='classic') localStorage.setItem('nskn.modern',mode);
      url.searchParams.delete('theme');
    }catch{url.searchParams.set('theme',mode);}
    if(mode==='system') mode=system.matches?'dark':'light';
    history.replaceState(history.state,'',url);
    if((root.dataset.home==='classic')!==(mode==='classic')) location.reload();
    else apply(mode);
  }
  apply(preferred());
  system.addEventListener('change',()=>{if(picked()==='system'&&root.dataset.home!=='classic') apply(preferred());});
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
  /* One icon family: 24-unit box, 1.7 line, rounded ends. Arrows in text come from assets/fonts/nskn-icons.ttf. */
  const icons={
    search:'M17 17l5 5M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0',
    half:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18V21M15 5v14M18 7v10',
    more:'M6 9l6 6 6-6'
  };
  const icon=(name,size=20)=>'<svg class="icon" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';
  // Marks which sides of a sideways scroller hide more content (data-more="left right"), so its CSS fades only those.
  function edges(box){
    if(box.markEdges) return box.markEdges();
    const mark=box.markEdges=()=>{
      const more=(box.scrollLeft>2?'left ':'')+(box.scrollLeft+box.clientWidth<box.scrollWidth-2?'right':'');
      if(box.dataset.more!==more) box.dataset.more=more;
    };
    box.addEventListener('scroll',mark,{passive:true});
    box.addEventListener('focusin',e=>e.target.scrollIntoView({block:'nearest',inline:'nearest'}));
    const watch=new ResizeObserver(mark);
    watch.observe(box);
    for(const child of box.children) watch.observe(child);
    document.fonts.ready.then(mark);
    mark();
  }
  // Wide tables: marks the box each one scrolls in, so its CSS can pin the first column and fade the side with more.
  function tables(root){
    for(const table of root.querySelectorAll('main table')){
      let box=table.parentElement;
      while(box&&box.tagName!=='MAIN'&&!/auto|scroll/.test(getComputedStyle(box).overflowX)) box=box.parentElement;
      if(!box||box.tagName==='MAIN') continue;
      box.dataset.table='';
      if(table.rows[0]?.cells[0]?.textContent.trim()==='#') table.dataset.pin='2';   // a rank column scrolls away; the name after it stays
      edges(box);
    }
  }
  function footer(parent){
    const foot=document.createElement('footer');
    foot.id='site-footer';
    foot.innerHTML='<div class="sf-lead"><div><h2>Let’s get in touch.</h2><p><strong>Nathan Skown</strong><span>Investor Relations · Chicago, IL</span></p></div>'+
      '<div class="sf-actions"><a class="solid" href="/career/#contact">Contact me →</a><a href="https://www.linkedin.com/in/nathan-skown">LinkedIn ↗</a><a href="https://github.com/nathanskown">GitHub ↗</a></div></div>'+
      '<nav aria-label="Site information"><a href="/status/">Site status</a><a href="/editions/">Site editions</a><a href="/under-the-hood/">Under the hood</a>'+
      // Work in progress stays under /wip/. The homepage holds the only link to it.
      (location.pathname==='/'?'<a href="/wip/">Work in progress</a>':'')+'</nav><p class="sf-credit">Designed by Nathan Skown. Built and maintained with Claude, ChatGPT and Grok.</p>';
    parent.append(foot);
    return foot;
  }
  function picker(parent){
    const menu=document.createElement('details');
    menu.id='appearance';
    menu.innerHTML='<summary>'+icon('half',18)+'Appearance</summary><div>'+
      ['system',...modes].map((mode,i)=>'<button type="button" data-choice="'+mode+'" aria-pressed="'+(mode===picked())+'">'+['Match my device','Light','Dark','Classic Terminal'][i]+'</button>').join('')+'</div>';
    const summary=menu.querySelector('summary');
    function close(){menu.open=false;summary.focus();}
    menu.onkeydown=e=>{if(e.key==='Escape'&&menu.open){e.stopPropagation();close();}};
    menu.querySelectorAll('button').forEach(b=>b.onclick=()=>{close();choose(b.dataset.choice);});
    for(const type of ['click','focusin']) document.addEventListener(type,e=>{if(!menu.contains(e.target))menu.open=false;});
    parent.append(menu);
  }
  const exit=()=>choose(read('nskn.modern')||'system');
  return {navigation,picker,footer,edges,tables,icon,exit};
})();
