// Site search: one window for stocks, teams, games and pages. Loaded the first time someone opens it (appearance.js).
(() => {
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const section=location.pathname.split('/')[1];
  const LEAGUE={nfl:'NFL',mlb:'MLB',nba:'NBA',nhl:'NHL',ncaaf:'College football',ncaab:'College basketball',ncaah:'College hockey'};
  // Not in the SEC company list, but people look them up by name.
  const INDEXES=[['^GSPC','S&P 500'],['^IXIC','Nasdaq Composite'],['^DJI','Dow Jones Industrial Average'],['^RUT','Russell 2000'],['^VIX','VIX volatility index'],['^TNX','10-year Treasury yield'],['GC=F','Gold futures'],['CL=F','Crude oil futures'],['BTC-USD','Bitcoin']];
  const START={finance:['/finance/ir/','/finance/earnings/','/finance/macro/','/finance/screener/'],sports:['/sports/teams/','/sports/odds/','/sports/simulator/','/sports/injuries/'],
    music:['/music/track/','/music/artist/','/wip/dingers/','/wip/zombie-tower/','/music/leaderboard/']}[section]||['/career/','/finance/','/sports/','/music/'];

  const box=document.createElement('dialog');
  box.id='find-box';
  box.setAttribute('aria-label','Search the site');
  box.innerHTML='<div class="top">'+NSKN.icon('search')+
    '<input type="search" role="combobox" aria-expanded="true" aria-controls="find-list" aria-autocomplete="list" aria-label="Search stocks, teams, games and pages" placeholder="Stock, team, game or page" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">'+
    '<button type="button">Close</button></div><div class="list" id="find-list" role="listbox" aria-label="Results"></div><p class="say" role="status"></p>'+
    '<div class="keys" aria-hidden="true"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></div>';
  document.body.append(box);
  const input=box.querySelector('input'), list=box.querySelector('.list'), say=box.querySelector('.say');
  let back=null, pick=0, seq=0, shown='', wait, teams;

  const mark=(text,q)=>{
    const at=q?text.toLowerCase().indexOf(q.toLowerCase()):-1;
    return at<0?esc(text):esc(text.slice(0,at))+'<mark>'+esc(text.slice(at,at+q.length))+'</mark>'+esc(text.slice(at+q.length));
  };
  const tidy=name=>name===name.toUpperCase()?name.toLowerCase().replace(/(^|[\s&/.(-])([a-z])/g,(m,a,b)=>a+b.toUpperCase()):name;
  // How well a set of names fits: 0 exact, 1 starts with it, 2 a later word starts with it.
  const fit=(names,q)=>{
    let best=9;
    for(const n of names){
      const v=n.toLowerCase(), at=v.indexOf(q);
      best=Math.min(best,v===q?0:at===0?1:at>0&&/[\s&-]/.test(v[at-1])?2:9);
    }
    return best;
  };
  const stockHref=sym=>(window.DC_DEFAULT_URL||'/finance/quote/?sym=')+encodeURIComponent(sym);

  function pages(q){
    const out=[];
    for(const [href,name,words,kind] of NSKN.pages){
      const score=Math.min(fit([name],q),fit(words.split(' ').concat(words),q)+1.5);
      if(score<9) out.push({score,href,kind,html:'<span class="main"><b>'+mark(name,q)+'</b></span><small>'+esc(kind?'Play':href.split('/')[1]?({finance:'Markets',sports:'Sports',music:'Games'}[href.split('/')[1]]||'Site'):'Site')+'</small>'});
    }
    return out.sort((a,b)=>a.score-b.score);
  }
  function teamList(){
    return teams||(teams=fetch('/data/sports/teams.json').then(r=>{if(!r.ok)throw 0;return r.json();}).then(j=>Object.entries(j.leagues||{}).flatMap(([lg,l])=>l.map(t=>({lg,t})))).catch(()=>{teams=null;return null;}));
  }
  async function findTeams(q){
    const all=await teamList();
    if(!all) return null;
    const order=Object.keys(LEAGUE);
    return all.map(({lg,t})=>({lg,t,score:fit([t.name,t.nick,t.loc,t.short,t.abbr].filter(Boolean),q)})).filter(x=>x.score<(q.length>1?9:0))
      .sort((a,b)=>a.score-b.score||order.indexOf(a.lg)-order.indexOf(b.lg)||a.t.name.localeCompare(b.t.name)).slice(0,6)
      .map(({lg,t,score})=>({score,href:'/sports/team/?lg='+lg+'&id='+encodeURIComponent(t.id),html:(/^https:\/\/a\.espncdn\.com\//.test(t.logo||'')?'<img src="'+esc(t.logo)+'" alt="" width="24" height="24">':'')+'<span class="main"><b>'+mark(t.name,q)+'</b></span><small>'+LEAGUE[lg]+'</small>'}));
  }
  const asked=new Map();
  async function findStocks(q){
    const stock=(sym,name,score,note)=>({score,href:stockHref(sym),html:'<span class="sym">'+esc(sym.replace(/^\^/,''))+'</span><span class="main">'+mark(name,q)+'</span><small>'+esc(note||'')+'</small>'});
    const known=INDEXES.map(([sym,name])=>stock(sym,name,fit([name,name.replace('&',' and '),sym.replace(/^\^/,'')],q),'Index or asset')).filter(x=>x.score<9);
    if(!asked.has(q)) asked.set(q,fetch('/api/ticker?q='+encodeURIComponent(q), {cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.json();}).catch(()=>{asked.delete(q);return null;}));
    const j=await asked.get(q);
    if(!j||!Array.isArray(j.matches)) return known.length?Object.assign(known,{down:true}):null;
    return known.concat(j.matches.map(x=>stock(x.sym,tidy(x.name),fit([x.sym,x.name],q),x.exch))).sort((a,b)=>a.score-b.score).slice(0,6);
  }

  function draw(groups,note){
    groups=groups.filter(g=>g[1]&&g[1].length);
    let i=0;
    list.innerHTML=groups.map(([name,rows],g)=>'<div role="group" aria-labelledby="find-g'+g+'"><h3 id="find-g'+g+'">'+name+'</h3>'+rows.map(r=>'<a role="option" tabindex="-1" id="find-'+i+'" aria-selected="'+(i++===0)+'" href="'+esc(r.href)+'">'+r.html+'</a>').join('')+'</div>').join('');
    list.scrollTop=0;
    say.textContent=note||'';
    say.hidden=!note;
    shown=note==='Searching…'?'':input.value.trim();
    choose(0);
  }
  function choose(n){
    const rows=list.querySelectorAll('[role=option]');
    if(!rows.length){input.removeAttribute('aria-activedescendant');return;}
    pick=(n+rows.length)%rows.length;
    rows.forEach((r,i)=>r.setAttribute('aria-selected',String(i===pick)));
    rows[pick].scrollIntoView({block:'nearest'});
    input.setAttribute('aria-activedescendant','find-'+pick);
  }
  function start(){
    draw([['Go to',START.map(h=>NSKN.pages.find(p=>p[0]===h)).filter(Boolean).map(p=>({href:p[0],html:'<span class="main"><b>'+esc(p[1])+'</b></span>'}))]],'');
  }
  async function run(){
    const mine=++seq, q=input.value.trim().toLowerCase().replace(/\s+/g,' ').slice(0,40);
    if(!q){start();return;}
    const found=pages(q), own=found.filter(p=>p.kind), rest=found.filter(p=>!p.kind).slice(0,5);
    const show=(stocks,clubs,done)=>{
      if(mine!==seq) return;
      const best=rows=>rows&&rows.length?rows[0].score:9;
      // The closest match leads. On a tie, the section you are in wins.
      const lean={finance:'Stocks',sports:'Teams',music:'Games'}[section];
      const groups=[['Stocks',stocks],['Teams',clubs],['Games',own],['Pages',rest]].sort((a,b)=>best(a[1])-best(b[1])||(b[0]===lean)-(a[0]===lean));
      const down=[done&&(!stocks||stocks.down)&&'Stock search',done&&!clubs&&'Team search'].filter(Boolean);
      const none=done&&!groups.some(g=>g[1]&&g[1].length);
      let note=down.length?down.join(' and ')+(down.length>1?' aren’t':' isn’t')+' available right now.':none?'Nothing matches “'+input.value.trim()+'”.':done?'':'Searching…';
      if(none&&/^[a-z0-9^][a-z0-9.\-=^]{0,11}$/.test(q)){
        groups.unshift(['Stocks',[{href:stockHref(q.toUpperCase().replace(/\./g,'-')),html:'<span class="main">Look up <b>'+esc(q.toUpperCase())+'</b> as a ticker</span>'}]]);
        note+=' It may be a fund or a foreign listing.';
      }
      draw(groups,note);
    };
    const a=findStocks(q), b=findTeams(q);
    const slow=setTimeout(()=>show([],[],false),250);
    const [s,t]=await Promise.all([a,b]);
    clearTimeout(slow);
    show(s,t,true);
  }
  input.addEventListener('input',()=>{clearTimeout(wait);seq++;wait=setTimeout(run,input.value.trim()?120:0);});
  input.addEventListener('keydown',async e=>{
    if(e.key==='Escape'){e.preventDefault();box.close();return;}   // a search field would only clear its text
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();choose(pick+(e.key==='ArrowDown'?1:-1));}
    if(e.key==='Enter'&&!e.isComposing){
      e.preventDefault();
      clearTimeout(wait);
      if(input.value.trim()&&input.value.trim()!==shown){await run();}
      list.querySelector('[aria-selected=true]')?.click();
    }
  });
  list.addEventListener('pointermove',e=>{const r=e.target.closest('[role=option]');if(r&&r.getAttribute('aria-selected')!=='true')choose([...list.querySelectorAll('[role=option]')].indexOf(r));});
  list.addEventListener('click',e=>{
    const a=e.target.closest('a');
    if(!a||e.metaKey||e.ctrlKey) return;
    // A link to a spot on this same page would otherwise stay hidden behind the window.
    const to=new URL(a.href);
    if(to.pathname===location.pathname&&to.search===location.search){back=null;box.close();}
  });
  box.addEventListener('click',e=>{if(e.target===box)box.close();});
  box.querySelector('button').onclick=()=>box.close();
  box.addEventListener('close',()=>{back?.focus?.();});
  window.addEventListener('pageshow',e=>{if(e.persisted&&box.open){back=null;box.close();}});

  NSKN.openSearch=from=>{
    if(box.open){input.select();return;}
    back=from&&from!==document.body?from:null;
    input.value='';
    start();
    box.showModal();
    input.focus();
    teamList();
  };
})();
