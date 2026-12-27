// Keep the application mount point intact, including pages that redraw on data updates.
(() => {
  const root=document.documentElement;
  const section=location.pathname.split('/')[1];
  const theme=root.dataset.home;
  // A partially visible tab stop can sit behind a fixed score or market tape.
  if (['sports','finance','music'].includes(section)) {
    document.addEventListener('focusin', ({target})=>{
      const tape=document.querySelector('.s-crawl,.f-tape,.mx-tape');
      if (!tape || tape.contains(target) || target.closest('dialog') || !target.matches(':focus-visible')) return;
      if (getComputedStyle(tape).position!=='fixed') return;
      const bottom=tape.getBoundingClientRect().top-8, rect=target.getBoundingClientRect();
      if (rect.bottom>bottom && rect.height<bottom-120) window.scrollBy({top:rect.bottom-bottom,behavior:'instant'});
    });
  }
  const compact=location.pathname.startsWith('/wip/redrawn/')||location.pathname.startsWith('/wip/nuke-survival-story/');
  if(theme==='classic'||compact){
    if(theme!=='classic') root.dataset.section=location.pathname.includes('nuke-survival-story')?'narrative':section;
    // The text adventure's screen is laid out by its own scripts: hold its panels until they have run.
    if(root.dataset.section==='narrative'){
      root.classList.add('settling');
      const show=()=>root.classList.remove('settling');
      document.addEventListener('DOMContentLoaded',()=>setTimeout(show));
      setTimeout(show,3000);
    }
    const add=()=>{
      const tools=document.createElement('div');
      tools.id=theme==='classic'?'classic-tools':'compact-tools';
      tools.setAttribute('role','navigation');
      tools.setAttribute('aria-label','Appearance settings');
      document.body.prepend(tools);
      NSKN.picker(tools);
    };
    if(document.body) add(); else document.addEventListener('DOMContentLoaded',add);
    return;
  }
  root.dataset.section=section;
  // Markets and Sports: search sits in the header, and their landing pages list the section's pages under the main graphic.
  const data=['finance','sports'].includes(section), landing=data&&/^\/[a-z]+\/(index\.html)?$/.test(location.pathname);
  if(data) root.classList.add('slim-nav');
  // One row per section: its pages, with the less used ones under More.
  // It sits outside the renderer's tree, so a data refresh never rebuilds it.
  function bar(after){
    const pages={
      finance:[[['overview/','Overview'],['quote/','Quotes'],['ir/','IR view'],['earnings/','Earnings'],['macro/','Macro'],['screener/','Screener']],
        [['digest/','Digest'],['headlines/','Headlines'],['wire/','Wire'],['ownership/','Ownership'],['fed/','Fed'],['index-calendar/','Index dates'],['notes/','Notes']]],
      sports:[[['scores/','Scores'],['teams/','Teams'],['simulator/','Simulator'],['odds/','Playoff odds'],['injuries/','Injuries'],['schedule-strength/','Schedule']],
        [['luck-watch/','Luck'],['track-record/','Track record'],['methodology/','Method'],['model-history/','Model history']]],
      music:[[['','Overview'],['track/','Guess the track'],['artist/','Guess the artist'],['/wip/dingers/','Dingers'],['/wip/zombie-tower/','Zombie Tower']],[['leaderboard/','Leaderboard']]]
    }[section];
    if(!pages) return;
    let [main,rest]=pages;
    const here=location.pathname.split('/').slice(2).join('/').replace(/index\.html$/,'');
    main=main.concat(rest.filter(p=>p[0]===here));
    rest=rest.filter(p=>p[0]!==here);
    // A path that starts with / is a page outside the section (Dingers and Zombie Tower still live under /wip/).
    const link=([path,name])=>'<a href="'+(path[0]==='/'?path:'/'+section+'/'+path)+'"'+(path===here?' aria-current="page"':'')+'>'+name+'</a>';
    const el=document.createElement('div');
    el.id='section-bar';
    el.innerHTML='<nav aria-label="'+{finance:'Markets',sports:'Sports',music:'Games'}[section]+' pages"><div class="pages">'+main.map(link).join('')+'</div>'+
      '<div id="section-more"><button type="button" aria-expanded="false" aria-controls="section-more-links">More'+NSKN.icon('more',16)+'</button><div id="section-more-links">'+rest.map(link).join('')+'</div></div></nav>';
    after.after(el);
    const more=el.querySelector('#section-more button');
    const open=v=>more.setAttribute('aria-expanded',String(v));
    more.onclick=()=>open(more.getAttribute('aria-expanded')!=='true');
    el.onkeydown=e=>{if(e.key==='Escape'&&more.getAttribute('aria-expanded')==='true'){open(false);more.focus();}};
    for(const type of ['click','focusin']) document.addEventListener(type,e=>{if(!more.parentNode.contains(e.target))open(false);});
    // On a phone, tabs that don't fit whole move into More. The current page always keeps its tab.
    const nav=el.querySelector('.pages'), box=el.querySelector('#section-more'), menu=box.lastChild, tabs=[...nav.children];
    const fit=()=>{
      nav.append(...tabs);
      box.hidden=!rest.length;
      if(getComputedStyle(nav).display==='contents') return;
      const over=()=>nav.scrollWidth>nav.clientWidth;
      if(over()) box.hidden=false;
      while(over()){
        const last=[...nav.children].reverse().find(a=>!a.hasAttribute('aria-current'));
        if(!last) break;
        menu.prepend(last);
      }
    };
    fit();
    document.fonts.ready.then(fit);
    let width=innerWidth, wait;
    addEventListener('resize',()=>{clearTimeout(wait);wait=setTimeout(()=>{if(innerWidth!==width){width=innerWidth;fit();}},120);});
  }
  const top=document.createElement('div');
  top.id='masthead';
  top.setAttribute('role','region');
  top.setAttribute('aria-label','Site header');
  top.innerHTML=`
    <a href="/" aria-label="NSKN, Nathan Skown home"><svg viewBox="0 0 36 30" width="32" aria-hidden="true"><path d="M2 27V3l17 24V3M17 3l17 24V3" stroke="currentColor" fill="none" stroke-width="3" stroke-linejoin="bevel"/></svg>NSKN</a>
  `;
  NSKN.navigation(top);
  NSKN.searchButton(top,data);
  NSKN.picker(top);
  document.body.prepend(top);
  if(!landing) bar(top);
  // Looking up a company is the main job on these pages, so the box is always in sight (assets/ticker-box.js adds the matches).
  const look=section==='finance'&&(location.pathname.match(/^\/finance\/(overview|quote|ir)\//)||[])[1];
  if(look){
    const form=document.createElement('form');
    form.className='tkbox slim';
    form.action='/finance/'+(look==='overview'?'quote':look)+'/';
    form.setAttribute('action',new URL(form.action).pathname);
    form.setAttribute('role','search');
    form.setAttribute('aria-label','Look up a company');
    if(look==='ir') form.dataset.companies='';
    form.innerHTML='<label for="tk">'+(look==='quote'?'Look up another company':form.hasAttribute('data-companies')?'See who owns a company':'Look up a company')+'</label><div class="tk-row"><input id="tk" name="sym" type="search" placeholder="Ticker or company name" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="40"><button>Look up</button></div>';
    document.getElementById('section-bar').after(form);
  }
  if(data) tuck();
  // The header stays within reach: it slides away on a deliberate scroll down and comes back on a scroll up.
  // It never leaves while something in it is open or being used with the keyboard. Its space on the page never changes.
  function tuck(){
    const parts=[top,document.getElementById('section-bar')].filter(Boolean);
    const busy=()=>parts.some(p=>p.querySelector('[aria-expanded=true],details[open],:focus-visible'))||document.querySelector('#find-box[open]');
    const set=away=>root.classList.toggle('nav-away',away);
    let last=scrollY, run=0;
    addEventListener('scroll',()=>{
      const y=Math.max(0,Math.min(scrollY,root.scrollHeight-innerHeight)), step=y-last;   // ignore the bounce past either end
      last=y;
      if(!step) return;
      if(y<120||busy()){run=0;set(false);return;}
      run=Math.sign(run)===Math.sign(step)?run+step:step;
      if(run>40) set(true); else if(run<-24) set(false);
    },{passive:true});
    addEventListener('resize',()=>{last=scrollY;run=0;});
    for(const p of parts) p.addEventListener('focusin',()=>{if(busy())set(false);});
  }
  // These pages are rearranged once their markup has arrived, so hold the first paint until that is done.
  if(['career','about','under-the-hood','music'].includes(section)){
    root.classList.add('settling');
    const show=()=>root.classList.remove('settling');
    document.addEventListener('DOMContentLoaded',()=>setTimeout(show));
    setTimeout(show,3000);
  }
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
    NSKN.tables(document);
    if(section!=='wip'||location.pathname==='/wip/') NSKN.footer(document.body).classList.toggle('quiet',section==='career');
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
  let stopped = NSKN.motion.paused();
  root.classList.toggle('motion-off',stopped);
  document.addEventListener('DOMContentLoaded',()=>{
    const menu = document.querySelector('#appearance div');
    if (menu && section !== 'narrative') {
      const pause = document.createElement('button');
      pause.type='button';
      const sync=()=>{pause.textContent=stopped?'Play motion':'Pause motion';pause.hidden=motion.matches;};
      pause.onclick=()=>{
        NSKN.motion.set(!stopped);
      };
      NSKN.motion.on(off=>{stopped=off;sync();});
      sync();
      motion.addEventListener('change',sync);
      menu.append(pause);
    }
    // Chapter links that run off a phone's edge fade there, and scroll into view when reached by keyboard.
    if(section==='career') NSKN.edges(document.querySelector('nav.bar'));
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
    const kick=document.querySelector('main .kick');
    if(kick){
      kick.className='kicker';
      kick.innerHTML={about:'About<span aria-hidden="true"> / </span>Nathan Skown, Chicago',career:'Associate at Alpha IR Group<span aria-hidden="true"> / </span>Chicago','under-the-hood':'Under the hood<span aria-hidden="true"> / </span>Methods'}[section]||kick.innerHTML;
    }
    if(section==='about'){
      const h=document.querySelector('.hero #h-top');
      if(h){
        h.textContent='The reason I built this site.';
        const intro=document.createElement('p');
        intro.className='lede';
        intro.textContent='I wanted to see what AI could really do and make the data I care about easier to trust.';
        h.after(intro);
      }
      // Story first, then the projects, then a few figures.
      const main=document.querySelector('main');
      for(const id of ['why','split','map','numbers','trust','story']) main.append(document.getElementById(id));
      // It reads as a letter. Each paragraph gets a small sketch and a short aside in the margin.
      const letter=document.querySelector('#why .why>div:last-child');
      const notes=[
        ['Investor relations by day. Sports the rest of the time.','<path d="M8 74h104M14 66l18-22 15 10 20-31 14 12 22-24"/><path d="M95 8l9 2-2 9"/><circle cx="32" cy="44" r="3"/><circle cx="67" cy="23" r="3"/>'],
        ['I decide what gets built. Nothing goes live until I have looked at it.','<path d="M22 6l70 1-1 72-70-1zM36 25l5 6 9-12M58 26l22-1M36 45l5 6 9-12M58 46l19-1M36 65l5 6 9-12"/><path d="M58 66l10-1" stroke-dasharray="2 4"/>'],
        ['The answer comes quickly. Checking it is the job.','<circle cx="50" cy="35" r="26"/><path d="M69 54l27 27M39 33c1-13 23-13 22 0 0 8-10 8-10 15M51 55v1"/>']
      ];
      letter.classList.add('letter');
      letter.querySelectorAll('p').forEach((p,i)=>{
        const note=document.createElement('aside');
        note.innerHTML='<svg viewBox="0 0 120 88" width="120" height="88" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+notes[i][1]+'</svg><span>'+notes[i][0]+'</span>';
        p.after(note);
      });
      const sign=document.createElement('p');
      sign.className='signed';
      sign.textContent='Nathan';
      letter.append(sign);
    }
    if(section==='career'){
      const hero=document.querySelector('.hero');
      const art=hero.querySelector('.illustration');
      const rings=[...art.querySelectorAll('g')];
      hero.querySelector('.lede').textContent='I’ve worked inside corporate finance teams, recommended investment managers to a research committee, and now advise public companies on how investors see them.';
      // Chapter links belong between the introduction and the detail.
      const chapters=document.querySelector('nav.bar');
      chapters.querySelector('a').remove();
      hero.after(chapters);
      // Newest role first. Each panel repeats facts already written in the timeline below, never new ones.
      const list=document.getElementById('stops');
      const stops=[...list.children];
      const line=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;};
      const panels=document.createElement('div');
      panels.className='roles';
      panels.id='roles';
      panels.setAttribute('aria-live','polite');
      stops.forEach((stop,i)=>{
        stop.id='role-'+(i+1);
        const card=document.createElement('article');
        const left=document.createElement('div'), right=document.createElement('div');
        left.append(line('p',stop.querySelector('.yr').textContent,'kicker'),line('h2',stop.querySelector('.org').textContent),line('p',stop.querySelector(':scope>.role').textContent,'role-line'));
        const points=document.createElement('ul');
        const subs=[...stop.querySelectorAll('.sub')];
        if(subs.length) subs.forEach(sub=>points.append(line('li',sub.querySelector('h4').textContent+': '+sub.querySelector('.role').textContent)));
        else [...stop.querySelectorAll('ul li')].slice(0,3).forEach(li=>points.append(line('li',li.textContent)));
        const more=line('a','Read the detail ↓','link');
        more.href='#role-'+(i+1);
        right.append(points,more);
        card.append(left,right);
        panels.append(card);
      });
      stops.reverse().forEach(stop=>list.append(stop));
      const cards=[...panels.children];
      const choose=active=>{
        seats.forEach((seat,j)=>{
          const on=j===active;
          seat.setAttribute('aria-pressed',String(on));
          rings[j].classList.toggle('chosen',on);
          rings[j].classList.toggle('dim-ring',!on);
          cards[j].classList.toggle('on',on);
          cards[j].inert=!on;
        });
      };
      const seats=[...hero.querySelectorAll('.seat')].map((item,i)=>{
        const button=document.createElement('button');
        button.type='button';
        button.className=item.className;
        button.append(...item.childNodes);
        button.setAttribute('aria-controls','roles');
        button.onclick=()=>choose(i);
        rings[i].style.setProperty('--shift',['0 -14px','12px 8px','-12px 8px'][i]);
        item.replaceWith(button);
        return button;
      });
      const group=hero.querySelector('.seats');
      group.setAttribute('role','group');
      group.setAttribute('aria-label','Choose a part of my background');
      group.before(art);
      group.after(panels);
      choose(2);
      // The same path as a train map. Every name and date is read from the timeline further down.
      const last=text=>text.split('·').pop().trim();
      const [now,investor,company]=[...list.children];
      const stations=[...company.querySelectorAll('.sub')].reverse().map(sub=>({line:'co',name:sub.querySelector('h4').textContent.split(',')[0].replace(' Financial Services USA',''),when:last(sub.querySelector('.role').textContent),href:'#'+company.id}));
      const start=investor.querySelector('.pre').textContent.match(/\w+ – \w+ \d{4}/);
      if(start) stations.push({line:'iv',name:'Plante Moran, intern',when:start[0],href:'#'+investor.id});
      stations.push({line:'iv',name:'Plante Moran, analyst',when:last(investor.querySelector(':scope>.role').textContent),href:'#'+investor.id});
      now.querySelectorAll('.rung .t').forEach((rung,i)=>stations.push({line:'br',name:(i?'':'Alpha IR, ')+(i?rung.firstChild.textContent:rung.firstChild.textContent.toLowerCase()),when:rung.querySelector('small').textContent,href:'#'+now.id}));
      const map=document.createElement('section');
      map.className='transit';
      map.setAttribute('aria-label','My path as a train map');
      map.innerHTML='<page-art kind="transit"></page-art><p class="art-key"><span><i class="co"></i>Corporate finance</span><span><i class="iv"></i>Investment research</span><span><i class="br"></i>Investor relations</span></p>';
      for(const s of stations)if(/^Michigan State/.test(s.n||s.name||''))s[s.n?'n':'name']='Michigan State, research role';   // these dates are the job's; the degree is 2021
      map.firstChild.setAttribute('data-v',JSON.stringify(stations));
      group.before(map);
      hero.querySelector('.by').remove();
      hero.querySelector('.cue').remove();
      // The ownership example is the clearest proof of the work, so it follows the jobs directly.
      document.getElementById('path').after(document.getElementById('case'));
      const link=to=>chapters.querySelector('a[href="#'+to+'"]');
      if(link('path')&&link('case')) link('path').after(link('case'));
      // On a phone each job shows its first points; the rest opens on a tap, for a hiring lens, and on paper.
      if(matchMedia('(max-width:760px)').matches){
        const fold=(items,label,wrap)=>{
          if(!items.length) return;
          const box=document.createElement('details'), top=document.createElement('summary');
          box.className='more-of';
          top.textContent=label;
          items[0].before(box);
          const inside=wrap?document.createElement(wrap):box;
          box.append(top);
          if(wrap) box.append(inside);
          inside.append(...items);
          return box;
        };
        for(const stop of list.children){
          const subs=[...stop.querySelectorAll(':scope>.sub')];
          if(subs.length) fold(subs.slice(1),subs.slice(1).map(sub=>sub.querySelector('h4').textContent.split(',')[0].replace(' Financial Services USA','')).join(' and '));
          else{
            const points=stop.querySelector(':scope>ul'), rest=[...points.children].slice(3);
            if(rest.length) points.after(fold(rest,rest.length+' more responsibilities','ul'));
          }
        }
        const added=document.querySelector('#path .full');
        added.querySelector('h3').remove();
        fold([added],'What each role added');
        let shut=[];
        addEventListener('beforeprint',()=>{shut=[...document.querySelectorAll('.more-of:not([open])')];shut.forEach(box=>box.open=true);});
        addEventListener('afterprint',()=>shut.forEach(box=>box.open=false));
      }
    }
    if(section==='under-the-hood'){
      // The site pulled apart: one plate per step of the pipeline, in the words of the section below.
      const stack=document.createElement('div');
      stack.className='exploded';
      const plates=document.createElement('div'), told=document.createElement('p');
      told.setAttribute('aria-live','polite');
      const parts=[...document.querySelectorAll('.flow>*')].map(step=>({name:step.querySelector('b').textContent.replace(/^\d · /,''),text:step.querySelector('span').textContent.trim()}));
      parts.forEach((part,i)=>{
        const plate=document.createElement('button');
        plate.type='button';
        plate.style.setProperty('--i',i);
        plate.innerHTML='<svg viewBox="0 0 260 112" aria-hidden="true"><path d="M4 50L130 4l126 46v10L130 106 4 60Z"/><path d="M4 50l126 46 126-46M130 96v10"/>'+Array.from({length:7},(_,k)=>'<path class="grain" d="M'+(20+k*16)+' '+(56+k*5.8)+'l126-46"/>').join('')+'</svg><span></span>';
        plate.lastChild.textContent=part.name;
        plate.onclick=()=>open(i);
        plates.append(plate);
      });
      const open=i=>{
        [...plates.children].forEach((plate,k)=>plate.setAttribute('aria-pressed',String(k===i)));
        told.textContent=parts[i].text;
      };
      stack.append(plates,told);
      if(parts.length) open(0);
      const lead=document.querySelector('main .lead');
      const box=document.createElement('div');
      box.className='hood-hero';
      const words=document.createElement('div');
      lead.before(box);
      words.append(document.querySelector('main .kicker'),document.querySelector('main h1'),lead);
      box.append(words,stack);
      const steps=document.querySelectorAll('.trace li');
      if('IntersectionObserver' in window && !motion.matches && !stopped){
        const seen=new IntersectionObserver(list=>list.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');seen.unobserve(e.target);}}),{rootMargin:'0px 0px -8% 0px'});
        steps.forEach(step=>{step.classList.add('waits');seen.observe(step);});
      }
    }
    if(section==='wip'){
      const hooks=document.querySelector('.nk-wip-cards');
      if(hooks){
        [...hooks.children].forEach(item=>item.classList.toggle('early',/early/i.test(item.querySelector('.nk-wip-status').textContent)));
        const spare=document.createElement('li');
        spare.className='empty';
        spare.textContent='An empty hook for whatever comes next';
        hooks.append(spare);
      }
    }
    // The section pages share their labels with Classic, which prints them in capitals.
    if(section==='finance'||section==='sports'){
      const fixed=/\b(?:csv|sec|edgar|fred|us|uk|et|ct|mt|pt|utc|est|edt|cst|cdt|mst|mdt|pst|pdt|am|pm|ir|eps|etf|etfs|nfl|nba|mlb|nhl|ncaa|ncaaf|ncaab|ncaah|epl|ucl|mls|pga|atp|wta|fomc|x)\b/g;
      const labels='button,.t-badge,.t-tag,.t-live,.t-chipbtn,.t-th,.t-k,.ir-label,.ir-h';
      // Labels the rule below can't fix: codes spelled out, and capitals outside the usual label spots.
      const plain={'YLD':'Yield','FUT':'Futures','IDX':'Index','SPOT':'Spot','UNCH':'No change','EST. DATE':'Estimated date','TIME N/A':'Time not given','NEXT FOMC':'Next Fed meeting','FED FUNDS TARGET':'Fed funds target','PART 1':'Part 1','PART 2':'Part 2',
        'HIKE':'Hike','HOLD':'Hold','CUT':'Cut','EDIT':'Edit','MIXED':'Mixed','POSITIVE':'Positive','NEGATIVE':'Negative','NO ESTIMATE':'No estimate','IN LINE':'In line'};
      ['ALL HEADLINES','COMING UP','BOTTOM LINE','TOP BUYERS','TOP SELLERS','LATEST READINGS','FULL CALENDAR','REPORTING TODAY (LARGEST FIRST)','ON THE CALENDAR TODAY','RELEASES','INDEX','MACRO','RATES','MOVER','EUROPE','JAPAN'].forEach(x=>{plain[x]=x[0]+x.slice(1).toLowerCase();});
      const title=w=>w[0]+w.slice(1).toLowerCase();
      const calm=node=>{
        const raw=node.nodeValue,key=raw.trim();
        if(key&&key===key.toUpperCase()&&/[A-Z]{2}/.test(key)){
          if(key==='GO'&&node.parentNode?.closest('a .t-k,button .t-k')){node.parentNode.style.display='none';return;}
          const to=plain[key]||(/^(MON|TUE|WED|THU|FRI|SAT|SUN)( [A-Z]{3})? \d+$/.test(key)||/^\d+ (MON|TUE|WED|THU|FRI|SAT|SUN)$/.test(key)?key.replace(/[A-Z]+/g,title):
            /^NEXT FOMC · /.test(key)?'Next Fed meeting · '+key.slice(12).replace(/[A-Z]+/g,title):/^(BEAT|MISS) [+−-]/.test(key)?title(key):/^ALREADY REPORTED \(/.test(key)?key.replace(/[A-Z]+/g,(w,i)=>i&&!/^(MON|TUE|WED|THU|FRI|SAT|SUN|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)$/.test(w)?w.toLowerCase():title(w)):'');
          if(to){node.nodeValue=raw.replace(key,to);return;}
        }
        const t=node.nodeValue,letters=t.replace(/[^A-Za-z]/g,'');
        // Five letters or fewer in one word may be a ticker or a league, so leave those alone.
        if(letters.length<5||t!==t.toUpperCase()||(letters.length<6&&!t.trim().includes(' '))||!node.parentNode?.closest(labels)) return;
        const next=t.toLowerCase().replace(fixed,w=>w.toUpperCase()).replace(/[a-z]/,c=>c.toUpperCase());
        // Writing the same text back would wake the observer again, forever.
        if(next!==t) node.nodeValue=next;
      };
      const sweep=el=>{const w=document.createTreeWalker(el,4);while(w.nextNode())calm(w.currentNode);};
      const root=document.querySelector('.t')?.parentNode;
      if(root){
        sweep(root);
        new MutationObserver(list=>list.forEach(m=>{
          if(m.type==='characterData')calm(m.target);
          else m.addedNodes.forEach(n=>n.nodeType===3?calm(n):n.nodeType===1&&sweep(n));
        })).observe(root,{childList:true,subtree:true,characterData:true});
      }
    }
    if(section==='music'){
      const title=document.querySelector('.mx-hero #pgTitle');
      const hub=document.querySelector('.tiles .tile');
      const kicker=document.querySelector('.mx-kicker');
      if(title){
        // One countdown per page, beside the page name.
        kicker.innerHTML=(hub?'Games':location.pathname.includes('leaderboard')?'Daily scores':'Daily game')+'<span aria-hidden="true"> / </span><span>Next in <b class="mxCd"></b></span>';
        document.querySelector('.mx-hero-side')?.remove();
        MX.countdown && (kicker.querySelector('b').textContent=MX.countdown());
      }
      // The game scripts write their labels in capitals. Show them in sentence case.
      const calm=node=>{
        const t=node.nodeValue;
        if(t.length<3||t!==t.toUpperCase()||!/[A-Z]{3}/.test(t)||!node.parentNode?.closest('button,th,h2,summary,.stat,.lbhead,.pfx,.badge,.dc-tag,.tab,.k,.labels,.rlab,.db-t'))return;
        const next=t.toLowerCase().replace(/[a-z]/,c=>c.toUpperCase()).replace(/\bi\b/g,'I').replace(/\bpts\b/g,'points');
        if(next!==t)node.nodeValue=next;
      };
      const sweep=el=>{const w=document.createTreeWalker(el,4);while(w.nextNode())calm(w.currentNode);};
      const area=document.querySelector('.mx main');
      if(area){
        sweep(area);
        new MutationObserver(list=>list.forEach(m=>{
          if(m.type==='characterData')calm(m.target);
          else m.addedNodes.forEach(n=>n.nodeType===3?calm(n):n.nodeType===1&&sweep(n));
        })).observe(area,{childList:true,subtree:true,characterData:true});
      }
      document.querySelectorAll('.tiles .tile[data-music]').forEach((tile,i)=>{
        const name=tile.dataset.music;
        const heading=tile.querySelector('.tile-t');
        if(!heading) return;
        heading.textContent='Guess the '+name;
        const today=(MX.stats&&MX.stats.dailyToday(name))||null;
        const go=tile.querySelector('.tile-go');
        go.innerHTML='<span class="solid"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M6 4l13 8-13 8Z"/></svg>'+(today?'Practice ':'Play ')+name+'</span><span class="played">'+(today?'Today '+today.dailyScore+' / '+today.dailyMax:'Not played today')+'</span>';
        tile.querySelector('.tile-top').innerHTML='<span class="kicker">0'+(i+1)+'<span> / </span>'+name+'</span>';
        let drawing='';
        if(i){
          ['00100000100','00010001000','00111111100','01101110110','11111111111','10111111101','10100000101','00011011000'].forEach((row,y)=>{
            [...row].forEach((cell,x)=>{
              if(cell==='1')drawing+='<rect x="'+(102+27*x)+'" y="'+(55+27*y)+'" width="24" height="24" fill="currentColor" stroke="none"/>';
            });
          });
        }else{
          for(let k=0;k<55;k++){
            const z=Math.sin(k/54*Math.PI)*(34+100*Math.pow(Math.sin(k*.18),2));
            drawing+='<path style="--delay:'+k*3+'ms" d="M'+(34+8*k)+' '+(160-z)+'v'+2*z+'"/>';
          }
        }
        heading.before(graphic('game-study '+name,drawing));
      });
      // The arcade: every game is a machine. assets/games-preview.js plays on its screen.
      const row=document.querySelector('.tiles');
      if(row&&hub){
        const hall=document.createElement('div');
        hall.className='hall';
        const hero=document.querySelector('.mx-hero');
        hero.before(hall);
        hall.append(hero,row);
        row.classList.add('arcade');
        row.querySelectorAll('.tile').forEach((tile,i)=>{
          const part=(name,html='')=>{const el=document.createElement('span');el.className=name;el.innerHTML=html;return el;};
          const title=tile.querySelector('.tile-t'), text=tile.querySelector('.tile-d'), go=tile.querySelector('.tile-go');
          const screen=part('crt','<canvas></canvas>'), deck=part('deck','<i></i><b></b><b></b><b></b>'), front=part('front');
          for(const el of [screen,deck]) el.setAttribute('aria-hidden','true');
          tile.dataset.game=i;
          const coin=go.querySelector('.solid').lastChild;   // the marquee above already names the game
          coin.nodeValue=/^Practice/.test(coin.nodeValue)?'Practice':'Play';
          front.append(go,text);
          tile.replaceChildren(title,screen,deck,front);
        });
        dispatchEvent(new Event('nskn-arcade'));
      }
    }
  });
}

// The plots use equally spaced observations. Read the original samples, never interpolate prices.
if(document.documentElement.classList.contains('modern') && document.documentElement.dataset.section==='finance'){
  const tip=document.createElement('output');
  tip.className='chart-readout';
  const cross=document.createElement('div');
  cross.className='chart-cross';
  cross.innerHTML='<i></i>';
  tip.hidden=cross.hidden=true;
  document.body.append(cross,tip);
  const hide=()=>{tip.hidden=cross.hidden=true;};
  const cache=new WeakMap();
  function bind(svg){
    const source=svg.dataset.series;
    const previous=cache.get(svg);
    if(previous?.source===source){
      // The template restores role=img on each render, including clock ticks.
      if(previous.interactive) svg.setAttribute('role','slider');
      return;
    }
    const [times,values,dec,unit,prior]=JSON.parse(source);
    const max=values.length-1;
    const state={source,index:max};
    cache.set(svg,state);
    hide();
    svg.onpointermove=svg.onpointerdown=svg.onfocus=svg.onkeydown=null;
    if(max<1 || times.length!==values.length){
      svg.removeAttribute('tabindex');
      svg.setAttribute('role','img');
      for(const attr of ['min','max','now','text'])svg.removeAttribute('aria-value'+attr);
      return;
    }
    state.interactive=true;
    svg.classList.add('has-data');   // the line draws itself once, when its first prices arrive
    svg.setAttribute('role','slider');
    svg.setAttribute('tabindex','0');
    svg.setAttribute('aria-valuemin','0');
    svg.setAttribute('aria-valuemax',max);
    const span=times[max]-times[0];
    const when=at=>new Date(at*1000).toLocaleString('en-US',span>8*86400?{month:'short',day:'numeric',year:'numeric'}:{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    // the template scales prices to y 20-240 of a 260 box, with 8% room above and below (prior close included)
    const known=values.concat(prior?[prior]:[]).filter(Number.isFinite);
    let lo=Math.min(...known), hi=Math.max(...known);
    const pad=(hi-lo)*.08||1; lo-=pad; hi+=pad;
    function move(index,show=true){
      state.index=Math.max(0,Math.min(max,index));
      const at=times[state.index], price=values[state.index];
      const value=Number.isFinite(price)?(unit==='$'?'$':'')+price.toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+(unit==='%'?'%':''):'Unavailable';
      svg.setAttribute('aria-valuenow',state.index);
      svg.setAttribute('aria-valuetext',when(at)+', '+value);
      if(!show)return;
      const rect=svg.getBoundingClientRect(), x=rect.left+rect.width*state.index/max;
      tip.innerHTML='<b></b><span></span>';
      tip.firstChild.textContent=value;
      tip.lastChild.textContent=when(at);
      tip.hidden=cross.hidden=false;
      tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-4,x-tip.offsetWidth/2))+'px';
      tip.style.top=Math.max(4,rect.top-tip.offsetHeight-4)+'px';
      cross.style.cssText='left:'+x+'px;top:'+rect.top+'px;height:'+rect.height+'px';
      cross.firstChild.style.cssText=Number.isFinite(price)?'top:'+(20+(1-(price-lo)/(hi-lo))*220)/260*100+'%':'display:none';
    }
    move(max,false);
    svg.onfocus=()=>{if(svg.matches(':focus-visible'))move(state.index);};
    svg.onpointermove=svg.onpointerdown=e=>{
      const rect=svg.getBoundingClientRect();
      move(Math.round((e.clientX-rect.left)/rect.width*max));
    };
    svg.onpointerleave=svg.onblur=svg.onpointercancel=hide;
    svg.onkeydown=e=>{
      const next={ArrowLeft:state.index-1,ArrowDown:state.index-1,ArrowRight:state.index+1,ArrowUp:state.index+1,PageDown:state.index-10,PageUp:state.index+10,Home:0,End:max};
      if(e.key==='Escape')hide();
      if(Object.hasOwn(next,e.key)){e.preventDefault();move(next[e.key]);}
    };
  }
  addEventListener('scroll',hide,{passive:true});
  document.addEventListener('nskn-plot',e=>bind(e.target));
}
