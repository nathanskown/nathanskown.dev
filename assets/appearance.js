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
  // Every page the site search and the Classic command line can open: address, name, other words for it.
  // Unlisted pages stay out, and so does everything under /wip/: those two games are named only inside Games.
  const pages=[
    ['/','Home','main menu start'],
    ['/about/','About','story why built nathan'],
    ['/career/','Career','experience work jobs'],
    ['/career/resume/','Résumé','resume cv one page print pdf experience'],
    ['/career/#case','IR case study','example ownership shift management questions'],
    ['/career/#contact','Contact','email message get in touch'],
    ['/finance/','Markets','market pages'],
    ['/finance/overview/','Market overview','market dashboard overview stocks indexes futures'],
    ['/finance/quote/','Quotes','stock price chart company'],
    ['/finance/ir/','IR view','investor relations holders who owns tear sheet'],
    ['/finance/ownership/','Ownership','13f holders institutions funds'],
    ['/finance/earnings/','Earnings','eps results calendar reporting'],
    ['/finance/macro/','Macro','economy inflation cpi jobs gdp unemployment rates'],
    ['/finance/screener/','Screener','filter stocks fundamentals'],
    ['/finance/digest/','Market digest','morning summary futures'],
    ['/finance/headlines/','Headlines','news'],
    ['/finance/wire/','Wire','x posts news'],
    ['/finance/fed/','Fed watch','fomc interest rate decision'],
    ['/finance/index-calendar/','Index dates','rebalance russell msci s&p calendar'],
    ['/finance/notes/','Data notes','monthly'],
    ['/sports/','Sports','sports pages'],
    ['/sports/scores/','Scores','sports games today'],
    ['/sports/teams/','Teams','standings records'],
    ['/sports/simulator/','Matchup simulator','sim win probability'],
    ['/sports/odds/','Playoff odds','playoffs chances title'],
    ['/sports/injuries/','Injuries','injury report'],
    ['/sports/schedule-strength/','Schedule strength','sos strength of schedule'],
    ['/sports/luck-watch/','Luck watch','lucky record'],
    ['/sports/track-record/','Track record','picks accuracy graded'],
    ['/sports/methodology/','How the model works','method methodology'],
    ['/sports/model-history/','Model history','hist versions'],
    ['/music/','Games','play daily'],
    ['/music/track/','Guess the Track','song music game daily','game'],
    ['/music/artist/','Guess the Artist','band singer music game daily','game'],
    ['/music/leaderboard/','Leaderboard','high scores daily'],
    ['/under-the-hood/','Under the hood','sources data methods how it works'],
    ['/status/','System status','feeds uptime delays'],
    ['/editions/','Editions','versions before after history'],
    ...(location.pathname.startsWith('/music/')?[['/wip/dingers/','Dingers','baseball home run game','game'],['/wip/zombie-tower/','Zombie Tower','zombies survival game','game']]:[])
  ];
  // Best page for a typed word: its name, the last part of its address, or one of its other words.
  function page(text){
    const q=text.trim().toLowerCase().replace(/^(go|open)\s+|^\//g,'').trim();
    if(!q) return null;
    const test=[p=>p[1].toLowerCase()===q,p=>p[0].split('/').slice(-2)[0].replace(/-/g,' ')===q.replace(/-/g,' '),p=>p[2].split(' ').includes(q),p=>q.length>3&&p[1].toLowerCase().startsWith(q)];
    for(const t of test){const hit=pages.find(t);if(hit)return hit[0];}
    return null;
  }
  // The search window arrives on first use, so it costs a page nothing until then.
  let searching;
  function search(from){
    searching=searching||new Promise((done,fail)=>{
      const s=document.createElement('script');
      s.src="/assets/search.js?v=1a3db0af";
      s.onload=done;
      s.onerror=()=>{searching=null;s.remove();fail();};
      document.head.append(s);
    });
    return searching.then(()=>NSKN.openSearch(from),()=>{location.href='/finance/quote/';});
  }
  const mac=/Mac|iP/.test(navigator.platform);
  // named: the button says Search and shows its shortcut where there is room (Markets and Sports).
  function searchButton(parent,named){
    const b=document.createElement('button');
    b.type='button';
    b.id='site-search';
    b.setAttribute('aria-label',named?'Search stocks, teams and pages':'Search the site');
    b.setAttribute('aria-haspopup','dialog');
    b.title=mac?'Search (⌘K)':'Search (Ctrl K)';
    b.innerHTML=icon('search',18)+(named?'<span>Search</span>':'');
    b.dataset.key=mac?'⌘K':'Ctrl K';
    b.classList.toggle('named',!!named);
    b.onclick=()=>search(b);
    parent.append(b);
  }
  // Caught before the page's own handler, which is for the Classic command line.
  window.addEventListener('keydown',e=>{
    if(!root.classList.contains('modern')||/^\/wip\/./.test(location.pathname)) return;
    const k=(e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='k';
    const t=e.target;
    if(!k&&(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName||'')||t.isContentEditable)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    search(document.activeElement);
  },true);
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
    for(const type of ['click','focusin']) document.addEventListener(type,e=>{if(!nav.contains(e.target))toggle.setAttribute('aria-expanded','false');});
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
    if(!box) return;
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
    // a redraw can also turn a marked box into something else: take the marks off again
    for(const box of root.querySelectorAll('[data-named]')) if(!box.querySelector('table')) for(const name of ['role','aria-label','tabindex','data-table','data-named','data-more']) box.removeAttribute(name);
    for(const table of root.querySelectorAll('main table')){
      let box=table.parentElement;
      while(box&&box.tagName!=='MAIN'&&!/auto|scroll/.test(getComputedStyle(box).overflowX)) box=box.parentElement;
      if(!box||box.tagName==='MAIN') continue;
      box.dataset.table='';
      if(!box.hasAttribute('role'))box.setAttribute('role','region');
      // a redraw can hand this box another table, so a name set here is always set again
      if('named' in box.dataset||!box.hasAttribute('aria-label')&&!box.hasAttribute('aria-labelledby'))box.dataset.named='',box.setAttribute('aria-label', (table.caption?.textContent.trim()||table.getAttribute('aria-label')||'Data table')+', scroll horizontally');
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
  // One motion setting for the whole site. Every pause button writes it, and everything that moves listens for it.
  const motion={
    paused(old){
      const v=read('nskn.pause');
      if(v) return v==='yes';
      return !!old&&read(old)==='1';   // paused with one of the older per-bar settings
    },
    set(off){
      try{localStorage.setItem('nskn.pause',off?'yes':'no');}catch{}
      if(root.classList.contains('modern')) root.classList.toggle('motion-off',off);
      window.dispatchEvent(new CustomEvent('nskn-motion',{detail:off}));
    },
    on(fn){
      window.addEventListener('nskn-motion',e=>fn(e.detail));
      window.addEventListener('storage',e=>{if(e.key==='nskn.pause')fn(e.newValue==='yes');});
    }
  };
  // Commands in Classic Terminal: a small window that lists what can be typed.
  function help(from){
    let box=document.querySelector('#cmd-help');
    if(!box){
      box=document.createElement('dialog');
      box.id='cmd-help';
      box.setAttribute('aria-labelledby','cmd-help-t');
      box.innerHTML='<h2 id="cmd-help-t">COMMANDS</h2><p>Type a ticker (MSFT), a company or a team, or one of these pages. If a page name is also a ticker, type GO first: GO IR.</p><ul>'+
        pages.map(p=>'<li><a href="'+p[0]+'">'+p[1]+'</a></li>').join('')+'</ul><button type="button">CLOSE</button>';
      box.querySelector('button').onclick=()=>box.close();
      document.body.append(box);
    }
    box.onclose=()=>from&&from.focus();
    box.showModal();
  }
  const exit=()=>choose(read('nskn.modern')||'system');
  // "Pick up where you left off" on the homepage: the last Markets, Sports or Games page, kept only in this browser for 7 days.
  function recent(forget){
    try{
      if(forget===true){localStorage.removeItem('nskn.recent');return null;}
      const v=JSON.parse(localStorage.getItem('nskn.recent')),age=Date.now()-v.at;
      if(/^\/(finance|sports|music)\//.test(v.url)&&v.title&&age>=0&&age<6048e5) return {url:v.url,title:String(v.title).slice(0,80)};
    }catch{}
    return null;
  }
  window.addEventListener('pagehide',()=>{
    if(!/^\/(finance|sports|music)\//.test(location.pathname)) return;
    if(/^\/(finance|sports|music)\/$/.test(location.pathname)) return;   // the pages where a visitor picks a page
    const q=new URL(location.href).searchParams,keep=new URLSearchParams();
    for(const k of ['sym','lg','id']) if(q.get(k)) keep.set(k,q.get(k));
    const known=pages.find(p=>p[0]===location.pathname),sym=(q.get('sym')||'').toUpperCase();
    const title=sym&&known?sym+' · '+known[1]:known&&!q.get('id')?known[1]:document.title.split(' · ')[0];
    try{localStorage.setItem('nskn.recent',JSON.stringify({url:location.pathname+(keep.size?'?'+keep:''),title,at:Date.now()}));}catch{}
  });
  function logo(url, size=96){
    const m=/^https?:\/\/a\.espncdn\.com\/i\/teamlogos\/([^?]+?)\/500(?:-dark)?\/([^/?]+\.png)$/.exec(url);
    return m ? 'https://a.espncdn.com/combiner/i?img=/i/teamlogos/'+m[1]+'/500/'+m[2]+'&w='+size+'&h='+size : url;
  }
  return {logo,navigation,picker,footer,recent,edges,tables,icon,exit,motion,help,pages,page,search,searchButton,searchKey:mac?'⌘K':'Ctrl K'};
})();
