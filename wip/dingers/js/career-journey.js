// Career-only side stories. No reads or writes to the daily game's storage.
(function(root){
  "use strict";
  let C,L,S,ST,D;
  const FANS=root.DingersCareerFans || (typeof require!=="undefined" ? require("./career-fans.js") : null);
  function bind(api,life,sim,story,pitching){ C=api; L=life; S=sim; ST=story; D=pitching.derby; }
  function scene(c,key,title,a,b){
    const once=c.once||(c.once={});
    if(once[key]) return;
    once[key]=true;
    c.scenes.push({id:"chapter",key,title,a:C.tidy(a),b:C.tidy(b)});
  }
  function start(c){
    if(c.summer?.year===c.year) return;
    const key="summer-"+c.seed+"-"+c.year,r=S.rng(key),names=[c.p.name];
    while(names.length<8){ const name=ST.person(r); if(!names.includes(name)) names.push(name); }
    c.summer={key,year:c.year,names,round:1,results:[],active:true,pitches:0,hr:0};
  }
  function pitch(c){
    const d=c.summer;
    if(!d?.active) return;
    if(!d.live){
      const sc=D.setup(d.key+"-"+d.round+"-"+d.pitches);
      const tag="Round "+d.round+" · "+(d.pitches<5?"Pitch "+(d.pitches+1)+" of 5":"Extra pitch")+" · "+d.hr+" HR";
      Object.assign(sc,{summer:true,lineup:[c.p.bats==="L"?"L":"R"],tag,intro:"Five pitches. Every homer counts once. Ties go to extra pitches."});
      d.live={sc,gs:D.newState(),log:[]};
    }
    return d.live;
  }
  function play(sc,gs,ab,input){
    const o=D.play(sc,gs,ab,input);
    o.gs.over=true;
    return o;
  }
  function settle(c,simulate=false){
    const d=c.summer;
    if(!d?.active) return;
    if(d.live?.gs.over){
      d.hr+=d.live.gs.hr;
      d.pitches++;
      delete d.live;
    } else if(!simulate) return;
    if(simulate) delete d.live;
    while(d.active){
      const you=d.names[0]===c.p.name;
      if(you && !simulate && d.pitches<5) return;
      const roll=(i,j)=>Number(S.rng(d.key+"|"+d.round+"|"+i+"|"+j)()<.38);
      const score=(i,n)=>Array.from({length:n},(_,j)=>roll(i,j)).reduce((a,b)=>a+b,0);
      const winners=[];
      for(let i=0;i<d.names.length;i+=2){
        let n=i===0&&you?Math.max(5,d.pitches):5;
        let a=i===0&&you?d.hr+score(0,5)-score(0,Math.min(5,d.pitches)):score(i,n),b=score(i+1,n);
        if(!i&&you&&!simulate&&a===b){ d.tie=b; return; }
        while(a===b){ a+=roll(i,n); b+=roll(i+1,n++); }
        winners.push(d.names[i+Number(b>a)]);
        d.results.push(d.names[i]+" "+a+"–"+b+" "+d.names[i+1]);
      }
      d.names=winners; d.round++; d.pitches=d.hr=0; delete d.tie;
      if(winners.length===1){
        d.active=false; d.winner=winners[0];
        const won=d.winner===c.p.name,title=c.year+" Summer Derby",text=d.winner+" wins the final. "+d.results.at(-1);
        L.memory(c,"summer"+c.year,{kind:"award",title,head:text,text:d.results.join(" · "),gold:won});
        scene(c,"derbyShow"+c.year,title,text,won?"The finalists lift you onto their shoulders. Chrome helmet unlocked in your locker.":"The finalists trade signed bats under the lights.");
        if(won) (c.inv||={own:{},eq:{}}).own["helmet:chrome"]=1;
        if(won) c.awards.push({name:"Summer Derby champion",y:c.year});
        c.derbyReaction=text;
      } else if(!simulate&&winners[0]===c.p.name) return;
    }
  }
  const stories=[
    ["A veteran loses a start","Share your film","Ask for a role review","I brought your reel to the meeting.","See you on the lineup card."],
    ["The new prospect","Explain the signs","Protect your routine","I still have the wrist card.","I learned by watching you."],
    ["The manager faces questions","Back the staff","Request a private meeting","That interview kept the room together.","The door stays open."],
    ["A contract leaks","Set the record straight","Call your agent","The correction made the front page.","The phones finally stopped."],
    ["Deadline whispers","Ask to stay","Listen to offers","I kept your locker ready.","Your agent called before the papers did."],
    ["Two fixes for a slump","Try a teammate’s drill","Study tape with the coach","We kept a tally on the cage wall.","The video session has a sequel."],
    ["A rival calls you out","Accept the challenge","Keep it private","The radio crew kept score.","I kept the scorecard for you."],
    ["The rebuild","Lead the younger group","Ask about a contender","They still use your warmup.","The scouts asked about your plans."],
    ["A hometown reunion","Invite the bus crew","Leave two quiet seats","The bus driver brought a banner.","We watched from the back row."],
    ["A teammate’s anniversary","Organize a tribute","Let the rookie host","The call is playing on local radio.","The rookie wrote every word."]
  ];
  // the setup line for each story, naming the teammate in it
  const setups=[
    m=>m+" lost a start to a younger bat, found out from the posted lineup card, and is waiting for you by the video room.",
    m=>"A new prospect keeps missing signs from third. "+m+" asks if you’ll help before the manager notices.",
    m=>"The manager took heat on the radio for a bullpen call. "+m+" thinks the hitters should say something.",
    m=>"Your contract numbers leaked overnight. "+m+" slides a phone across the locker: “People are talking.”",
    m=>"Your name is on a trade-rumor list. "+m+" asks, quietly, whether you’ll be on the bus next week.",
    m=>"Your swing has felt late all week. "+m+" swears by a tee drill. The hitting coach has tape cued up.",
    m=>"A rival hitter said on the radio that your numbers are soft. "+m+" heard it on the drive in.",
    m=>"The front office traded two veterans for prospects. "+m+" counts the empty lockers and looks at you.",
    m=>"The bus driver from your college team is coming to tonight’s game. "+m+" wants to help set something up.",
    m=>"This week marks ten years in the organization for "+m+". Somebody should make a fuss."
  ];
  function resolve(c,e,k){
    if(e.id==="legacyDesk"){
      const h=C.helpers(c), person=e.person;
      const choice=e.choices.find(a=>a[0]===k);
      if(!choice) return true;
      if(k==="mentor"||k==="quiet"||k==="film") h.chem(.25);
      else h.fans(1);
      const log=c.legacyDesk||=[];
      log.push({year:c.year,club:c.club,person,k,title:choice[1],follow:e.follow?e.title:null});
      if(k==="tour") c.tourYear=c.flags.farewell=c.year;
      C.news(c,c.p.name+" · "+choice[1]+". "+person+" kept the clubhouse photo.","story");
      return true;
    }
    if(e.id==="summer"){
      if(k!=="pass"){ start(c); if(k==="sim") settle(c,true); }
      return true;
    }
    if(e.id==="jersey"){
      if(k==="new")c.p.num=e.num;
      if(k==="swap"){L.pay(c,-100,"Jersey swap");C.helpers(c).chem(.5);}
      C.news(c,"Uniform desk · "+c.p.name+" will wear number "+c.p.num+" for the "+((c.crewInfo||{}).name||"club")+" in "+c.year+".","story");
      return true;
    }
    if(e.id==="local"){
      const a=e.choices.find(x=>x[0]===k);
      if(k==="club") C.helpers(c).chem(.2); else C.helpers(c).fans(1);
      L.post(c,{who:"@PorchSeats",t:e.title+" · "+a[1]+". Reported by "+c.crew.mate+" at "+C.teamFor(c,c.level).full+"."});
      return true;
    }
    if(e.id==="pressName"){ if(k==="yes") c.p.nick=e.nick; return true; }
    if(e.id!=="chapterChoice") return false;
    const i=Number(k),s=stories[e.index],h=C.helpers(c);
    if(c.level==="MLB"&&[4,7].includes(e.index)&&!c.season.dealt&&!c.flags.deadline)c.flags.deadline=i?(e.index===7?"request":"explore"):"commit";
    if(!i) h.chem(.25); else h.trust(.25);
    const bond=c.bonds[e.mate];
    if(bond){bond.points=Math.min(5,bond.points+Number(!i)); bond.note=s[i+1];}
    c.callback={remaining:5,mate:e.mate,text:s[i+3],choice:s[i+1],hits:0};
    return true;
  }
  function record(c,res){
    if(["BB","HBP"].includes(res.kind)) return;
    const k=/^K/.test(res.kind)?"K":!Number.isFinite(res.spray)?"unknown":res.spray< -15?"pull":res.spray>15?"opposite":"center";
    const z=c.zones||={pull:0,center:0,opposite:0,K:0,unknown:0};
    z[k]++;
    // this season's count, for scouting notes (the spray report keeps the career total)
    if(!c.zonesY||c.zonesY.year!==c.year) c.zonesY={year:c.year,pull:0,center:0,opposite:0,K:0,unknown:0};
    c.zonesY[k]++;
    if(res.kind==="HR"&&res.dist) c.longShots=[...(c.longShots||[]),res.dist].sort((a,b)=>b-a).slice(0,5);
  }
  // Approximate city centers for major league stops. Never bridge missing legs.
  const cities={ARI:[33.45,-112.07],ATL:[33.75,-84.39],BAL:[39.29,-76.61],BOS:[42.36,-71.06],CHC:[41.88,-87.63],CWS:[41.88,-87.63],CIN:[39.1,-84.51],CLE:[41.5,-81.69],COL:[39.74,-104.99],DET:[42.33,-83.05],HOU:[29.76,-95.37],KC:[39.1,-94.58],LAA:[33.84,-117.91],LAD:[34.05,-118.24],MIA:[25.76,-80.19],MIL:[43.04,-87.91],MIN:[44.98,-93.27],NYM:[40.71,-74],NYY:[40.71,-74],ATH:[38.58,-121.49],PHI:[39.95,-75.17],PIT:[40.44,-80],SD:[32.72,-117.16],SF:[37.77,-122.42],SEA:[47.61,-122.33],STL:[38.63,-90.2],TB:[27.77,-82.64],TEX:[32.74,-97.11],TOR:[43.65,-79.38],WSH:[38.91,-77.04]};
  function travel(c,g){
    const host=g.home?c.club:g.opp.club||g.opp.id;
    const route=c.route||={miles:0,list:[]},key=c.level==="MLB"&&cities[host]?host:null;
    const name=g.home?C.teamFor(c,c.level).full:g.opp.full;
    if(name===route.list.at(-1)?.name) return;
    const a=cities[route.last],b=cities[key],rad=Math.PI/180;
    if(a&&b){
      const dot=Math.sin(a[0]*rad)*Math.sin(b[0]*rad)+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.cos((a[1]-b[1])*rad);
      route.miles+=Math.round(3959*Math.acos(Math.max(-1,Math.min(1,dot))));
    }
    const r=S.rng("stop"+name), food=["cherry pie","pepper rolls","corn fritters","malted shakes","smoked tomato soup"],place=["the water tower","the old kilns","the ferry landing","the clock arcade","the depot"];
    route.list.push({name,key,stop:food[Math.floor(r()*5)]+" at "+place[Math.floor(r()*5)]});
    if(route.list.length>16)route.list.shift();
    route.last=key;
    if(!g.home)c.awayName=name;
  }
  function mail(c,x){
    const r=S.rng(c.seed+"mail"+c.n), who=ST.person(r), lines=typeof x==="string" ? [x+" – "+who] : FANS.letter(c,who,r,x), at=Math.floor(r()*lines.length), told=c.letters||=[];
    // each kind of letter once before any comes round again, and the newest kinds (your town, your choices) as soon as they can be written
    const i=[...lines.keys()].map(k=>(at+k)%lines.length).find(k=>lines.length===1||!told.includes(k))??at;
    if(typeof x!=="string"){ told.push(i); if(told.length>9) told.shift(); }
    L.post(c,{who:"@PorchSeats",kind:"fan",t:lines[i],thread:true,act:[["thank","Thank","Fans"],["like","Like","Chemistry"],["save","Save letter","Scrapbook"],["ignore","Pass","Trust"]]});
  }
  // Supporting simulation is downstream of the player's line and the team's result.
  // A runner needs a hit or walk. Reserve the player's R and RBI first.
  function box(b,mates,draw){
    const l=b.line||C.blank();
    const runs=b.score?Number(b.score.split("–")[0]):Math.max(l.r,l.rbi,b.won?1:0,l.r+Math.floor((draw()+draw())*5));
    if(!b.score){
      const margin=1+Math.floor(draw()*draw()*6);
      b.score=runs+"–"+(b.won?Math.max(0,runs-margin):runs+margin);
      b.simulated=true;
    }
    b.support=mates.map(m=>({name:m.name,h:0,r:0,rbi:0,bb:0,ab:0}));
    if(!b.support.length)return;
    const pick=()=>b.support[Math.floor(draw()*b.support.length)];
    for(let i=l.r;i<runs;i++)pick().r++;
    for(let i=l.rbi;i<runs;i++)pick().rbi++;
    for(const m of b.support){
      const pa=Math.max(m.r,4+Number(draw()<.22));
      for(let j=0;j<pa;j++){
        if(draw()<.09)m.bb++;
        else {m.ab++; if(draw()<.24)m.h++;}
      }
      m.h=Math.max(m.h,m.r-m.bb);
      if(m.rbi>0&&!m.h&&!m.bb)m.h=1;
    }
  }
  function calendar(c,g,rc){
    if(c.level!=="MLB"||g.post)return;
    const s=c.season,day=c.league.day;
    const people=L.people(c),room=people.roomie;
    if(room&&!room.outcome&&(room.level==="MLB"||c.svc>=3)){
      const big=room.level==="MLB";
      room.outcome=big?"Called up":"Coaching youth ball";
      if(!big){room.club=null;room.role="First roommate · youth coach";}
      scene(c,"roomLetter",room.name+" writes",big?"I got the call. Bring the old wrist card.":"I turned in my spikes. I coach fifteen kids on Saturdays now.","The old apartment key is taped inside the envelope.");
      C.news(c,room.name+" · "+room.outcome,"story");
    }
    if(people.coach&&c.svc>=2&&!people.coach.manages&&c.draft?.club){
      const club=C.affiliate(c.draft.club,"A");
      people.coach.manages=club.full;
      people.coach.role="Manager · "+club.full;
      C.news(c,people.coach.name+" takes over as manager at "+club.full+".","big");
    }
    if(day>=54&&!s.voteReport&&s.byLevel.MLB?.pa>=100){
      s.voteReport=true;
      L.post(c,{who:"@VoteWatch",t:C.teamFor(c,"MLB").full+" · "+c.year+" ballot watch. "+(s.byLevel.MLB.hr||"No")+" homers and "+(s.byLevel.MLB.h||"no")+" hits through game "+day+".",kind:"analyst"});
    }
    if(day>=88&&day<108&&!s.dealt&&!s.rumorWatch){
      s.rumorWatch=true;
      const stance=c.flags.deadline;
      const protectedDeal=c.contract?.ntc && stance!=="request";
      const message=protectedDeal?"A no-trade clause keeps the decision in the clubhouse.":stance==="commit"?"The agent says the bags are staying unpacked.":stance==="request"?"The trade request is in. No agreement yet.":"The deadline is approaching. The front office has yet to announce a deal.";
      L.post(c,{who:"@RosterWire",kind:"analyst",t:c.year+" trade watch · "+c.p.name+" • "+message});
    }
    if(day>=100&&!s.wire){
      s.wire=true;
      const me=c.league.teams.find(x=>x.club===c.club);
      const clubs=c.league.teams.filter(x=>x.club!==c.club&&x.lg===me?.lg&&x.div===me?.div);
      if(clubs.length>=2){
        const r=S.rng(c.seed+"wire"+c.year);
        const moves=c.moves||=[];
        const [a,b]=clubs.slice().sort((x,y)=>y.w-x.w);
        const player=ST.person(r);
        moves.push({year:c.year,player,from:a.club,to:b.club});
        L.post(c,{who:"@RosterWire",kind:"analyst",t:b.name+" acquire reliever "+player+" from "+a.name+" for a future pick."});
      }
    }
    const seen=c.scoutSeen||(c.scoutSeen=[]);
    if(c.zonesY&&c.zonesY.year===c.year&&!(c.n%13)&&(s.scoutN||0)<2&&!seen.includes(rc.opp)){
      const z=c.zonesY;
      const best=["pull","center","opposite"].sort((a,b)=>z[b]-z[a])[0];
      if(z[best]>=5){ s.scoutN=(s.scoutN||0)+1; seen.push(rc.opp); }
      if(z[best]>=5) C.news(c,rc.opp+" scouting notes · "+z[best]+" measured balls to "+({pull:"the pull side",center:"center",opposite:"the opposite field"})[best]+". The bench is talking about shading that way.","story");
    }
  }
  // small clubhouse moments, each once a career
  const locals=[
    m=>["Clubhouse court",m+" claims the last aisle seat on the bus. The clubhouse court is split.","Give up the seat","Ask for a recount"],
    m=>["The cracked bat","Your favorite practice bat cracked down the handle in batting practice.","Frame it for the clubhouse","Sign it for a fan"],
    m=>["Press day","The beat writer has one last question: who saved your week?","Credit the room","Thank the crowd"],
    m=>["The sunflower seeds","Someone ate "+m+"’s sunflower seeds. There is an investigation.","Restock the whole bench","Toss a bag to the front row"],
    m=>["The broken dryer","The clubhouse dryer quit. Every uniform is still wet two hours before first pitch.","Hang them up together","Joke about it on the pregame show"],
    m=>["Kids’ clinic","The club runs a clinic before the gates open. Forty kids, one bucket of balls.","Bring "+m+" along","Stay late signing caps"],
    m=>["The radio contest","The local station wants a player to name that tune live during the seventh inning.","Send the whole bench","Take the microphone yourself"],
    m=>["The birthday cake","It’s "+m+"’s birthday, and the clubhouse cake has the wrong name on it.","Eat it anyway, together","Show it on the video board"],
    m=>["Rain on the infield","A sudden shower soaks the field, and the grounds crew is two people short.","Grab a corner of the tarp","Keep the crowd singing"]
  ];
  function extras(c,g,rc,mate){
    const s=c.season;
    travel(c,g);calendar(c,g,rc);
    if(rc.line.h||!(rc.line.pa&&rc.line.bb===rc.line.pa)) c.hotRun=rc.line.h?(c.hotRun||0)+1:0; // only walks: the streak waits
    c.bestRun=Math.max(c.hotRun,c.bestRun||0);
    if(c.publicRole==="Showman"&&rc.line.hr) scene(c,"spot"+c.year,"Curtain call",c.p.song+" comes back over the speakers.",mate+" shoves you out for one more bow.");
    if(c.publicRole==="Mentor"&&s.played>=5) scene(c,"tutor"+c.year,"Early work",mate+" brings the rookie to your cage.","You hand over your notes. The rookie starts a fresh page.");
    if(c.identity==="Complete hitter"&&rc.line.bb&&rc.line.d+rc.line.t+rc.line.hr>0)
      L.memory(c,"both"+c.year,{kind:"award",title:"Complete hitter",head:"Patience and power",text:"A walk and extra bases against "+rc.opp+"."});
    if(c.contract?.promise&&c.level==="MLB"&&!g.post){
      const p=c.contract;
      if(!p.reviewed){
        p.reviewed=true;
        scene(c,"signed"+c.year+p.club,"Signed in ink",C.money(p.years*p.salary+p.bonus)+" guaranteed over "+p.years+" years.",c.crew.mgr+" checks in as promised. Your role is "+(p.role||"on the active roster")+".");
        C.news(c,"Role review completed with "+c.crew.mgr+".","story");
      }
    }
    const academy=c.projects?.find(job=>job.id==="academy");
    if(academy && c.year>academy.year-2 && academy.reportYear!==c.year){
      academy.reportYear=c.year;
      const reports=["The youngest class played its first night game.","The first group of hitters is back as volunteer coaches.","The equipment drive filled every locker.","The new girls’ league booked both diamonds.","Every team sent a player to the summer showcase."];
      C.news(c,"Academy report · "+c.year+" · "+reports[(c.year-academy.year+1)%reports.length],"story");
    }
    for(const job of c.projects||[])if(!job.done&&job.year<=c.year){
      job.done=true;
      const prospect=ST.person(S.rng(c.seed+job.id));
      const report={
        "lg-travel":["A suitcase rolls through the tunnel.",prospect+" points up at the seats. Both parents made the trip for the first time."],
        "lg-lights":["Six diamonds glow through the airplane window.","A text from "+prospect+" arrives at 9 PM. Still playing."],
        "lg-lab":[prospect+" leaves a ball on your stool.","The first pitch after eleven months of rehab. The date is written across the seams."],
        "lg-college":["The first scholarship class sends a group photo.",prospect+" taped a ticket from graduation to the back."],
        "lg-complex":["The last cage light is still on.",prospect+" waves you in for one more round."],
        "lg-found":["The board hands over the annual report.","You skip to the handwritten page from "+prospect+" and read it twice."]
      }[job.id];
      if(report) scene(c,"visit"+job.id,job.title,...report);
      else scene(c,"visit"+job.id,job.title,prospect+" brings back a glove from the first clinic.","Two years later, the glove finally fits. You sign the webbing.");
      L.memory(c,"gift"+job.id,{kind:"life",title:job.title,head:prospect,text:"A return visit two years later."});
    }
    const once=c.once||(c.once={});
    if(c.former&&!once["jersey"+c.club]&&!c.pending.length&&c.cash>=100){
      once["jersey"+c.club]=true;
      const num=(Number(c.p.num)+9)%100;
      c.pending.push({id:"jersey",num,title:"Two shirts, one number",text:mate+" wore your number here. The equipment manager has options.",choices:[["keep","Trade signed jerseys","Keep your number"],["new","Wear "+num,"New number on future cards"],["swap","Buy the team lunch","$100. Keep your number, and the clubhouse likes you more"]]});
    }
    if(!c.writer)c.writer=ST.person(S.rng(c.seed+"hometown"));
    if(g.town||rc.walkoff){
      const place=c.p.town||c.collegeName;
      L.post(c,{who:c.writer,kind:"analyst",t:place+" dispatch · "+(rc.walkoff?"Walk-off against "+rc.opp+".":"The bus crew learned every word of "+c.p.song+".")+" "+c.p.name+" finished "+rc.line.h+" for "+rc.line.ab+"."});
    }
    if(!s.local&&s.played>=6&&!c.pending.length){
      s.local=true;
      const used=once.local||(once.local=[]),order=locals.map((_,i)=>i),r=S.rng(c.seed+"locals");
      for(let i=order.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
      const event=order.find(i=>!used.includes(i));
      if(event!=null){
        used.push(event);
        const t=locals[event](mate);
        c.pending.push({id:"local",title:t[0],text:t[1],choices:[["club",t[2],"Closer with the clubhouse"],["press",t[3],"Wins over the fans"]]});
      }
    }
  }
  // Remember decisions across clubs. These scenes use a separate random stream.
  function legacy(c,g,rc){
    const past=c.legacyDesk||[], last=past[past.length-1];
    const person=c.people?.roomie?.name||c.firstRoomie||c.crew.mate;
    const reputation=c.reputationLog||={october:0,walkoffs:0};
    if(rc.walkoff&&rc.won&&rc.line.rbi)reputation.walkoffs++;
    if(g.post&&rc.won&&rc.gwrbi)reputation.october++;
    if(g.opp.id===c.rival?.club && c.rival.level==="MLB" && c.club!==g.opp.id){
      const r=c.rivalSeries||={w:0,l:0,hr:0,post:0};
      r[rc.won?"w":"l"]++; r.hr+=rc.line.hr;
      if(g.post) r.post++;
      const play=rc.pas?.find(p=>!p.sim && (p.walkoff||p.kind==="HR"||p.runs));
      const previous=r[g.post?"octoberLast":"regularLast"];
      if(previous?.club===g.opp.id && (rc.walkoff||r.w+r.l<=4||g.post)){
        L.post(c,{who:"@PressBox",kind:"analyst",t:c.rival.name+" vs. "+c.p.name+" · Last time "+previous.score+" in "+previous.year+". Tonight "+rc.us+"–"+rc.them+". "+(rc.walkoff?"A walk-off for the archive.":rc.line.hr?rc.line.hr+" HR by "+c.p.name+".":"The season series keeps growing.")});
      }
      r[g.post?"octoberLast":"regularLast"]={id:c.n,club:g.opp.id,year:c.year,score:rc.us+"–"+rc.them,
        play:play?.label||play?.banner||""};
      if(g.post||rc.walkoff||r.w+r.l===1){
        const title=g.post?"October rematch":rc.walkoff?"Last word":"Draft class reunion";
        scene(c,"rivalGame"+c.n,title,c.rival.name+" waits by the dugout after the "+rc.us+"–"+rc.them+" finish.",
          "Featured games against each other • "+r.w+(r.w===1?" win, ":" wins, ")+r.l+(r.l===1?" loss. ":" losses. ")+(rc.won?"You get to pick the restaurant.":"Dinner is on you."));
        C.news(c,c.rival.name+" and "+c.p.name+" meet again. "+c.year+" · "+rc.us+"–"+rc.them+" · series "+r.w+"–"+r.l,"rival");
      }
    }
    if(c.tourYear===c.year && !g.home){
      scene(c,"tour"+c.year+g.opp.id,"One more stop",g.opp.full+" presents a framed scorecard before the game.",
        rc.line.hr?"You leave a souvenir in the seats.":"You sign the other copy for the bat kid.");
    }
    if(g.post || c.season.legacyOpened) return;
    c.season.legacyOpened=true;
    if(last && last.year<c.year && !last.returned){
      last.returned=true;
      const note={mentor:"The rookie you taught to read a slide step just stole second against you.",
        press:"That interview put the whole bench on television. The crew wants a reunion.",
        quiet:"The clubhouse still keeps that last road table free for you.",
        tour:"The framed scorecards are hanging above the clubhouse lockers.",
        film:"Your old scouting notes are now required reading at spring training.",
        spotlight:"The camera finds your old roommate holding a homemade press pass."};
      if(last.follow)note[last.k]=last.person+" slips a clipping from “"+last.follow+"” into your locker. The whole team signed the back.";
      scene(c,"deskReturn"+last.year,"A message from "+last.person,last.year+" • "+last.title,note[last.k]);
      L.memory(c,"desk"+last.year,{title:last.title,head:last.person+" remembers "+last.year,text:note[last.k]});
    }
    const late=c.age>=35&&!c.tourYear&&!c.flags.farewell;
    if(!late && ![1,4,7,10,13,16].includes(c.svc))return;
    if(late && past.some(d=>d.k==="quiet"))return;
    const junior=ST.person(S.rng(c.seed+"|junior|"+c.year));
    const coaching=last?.k==="mentor"||last?.k==="film"||(!last&&c.p.personality==="grinder");
    const e=late?["The last lap?",person+" asks whether to tell the traveling secretary to plan a farewell season. Retirement stays your choice.",
      ["tour","Accept a road tribute","Fans and a ceremony at each new road stop this year"],["quiet","Keep it in the room","Clubhouse chemistry"]]:
      coaching?["A second pair of eyes",person+" is helping out at camp. "+junior+" keeps getting picked off first.",
      ["mentor","Stay late with "+junior,"Clubhouse chemistry"],["press","Give the bench the mic","Fans"]]:
      ["The room behind the camera",person+" brings a box of your old college tapes. A producer wants the outtakes.",
      ["film","Turn the tapes into scouting notes","Clubhouse chemistry"],["spotlight","Invite "+person+" on air","Fans"]];
    // Vary later invitations even when the same career path wins out.
    const back=late?0:past.filter(d=>e.slice(2).some(opt=>opt[0]===d.k)).length;
    if(back){
      const alternatives=coaching?[
        ["First road trip",junior+" is still sitting in the lobby in full uniform. The team bus left five minutes ago.","Split a cab to the park","Organize a rookie travel fund"],
        ["One empty hook",person+" wants a retired number above the visiting lockers. "+junior+" still wears it.","Help pick a new number","Tell the crowd why it matters"],
        ["The interview",junior+" is up for a coaching job and needs a reference.","Make a private call","Introduce the candidate at a clinic"],
        ["The last fungo",person+" asks who should lead tomorrow’s infield practice.","Hand the bat to "+junior,"Invite the youth coaches"]
      ]:[
        ["Rain check",person+" finds the ticket from a rainout at your first college park.","Restore the old broadcast","Throw a reunion for the ticket holders"],
        ["One camera left","The local station can cover your workout or a neighborhood championship.","Send your camera crew to the kids","Call the game with "+person],
        ["The exhibit","The city museum has one display case left. "+person+" has a box of mementos.","Catalog the whole team's gear","Let fans vote on the display"],
        ["Last edition","A sportswriter asks how you would tell the story of this clubhouse.","Record an oral history","Host a live audience Q&A"]
      ];
      const alt=alternatives[back-1];
      if(!alt)return;
      e[0]=alt[0];e[1]=alt[1];e[2][1]=alt[2];e[3][1]=alt[3];
    }
    c.pending.push({id:"legacyDesk",person,title:e[0],text:e[1],choices:e.slice(2),follow:!!back});
  }
  function game(c,g,rc,mine){
    const s=c.season,ml=c.level==="MLB",team=C.lineup(c).filter(x=>!x.you);
    if(ml) legacy(c,g,rc);
    const mate=team[c.n%team.length].name;
    c.bonds||={};
    for(const p of team) c.bonds[p.name]||={points:0,note:p.trait};
    if(mine.length){
      const a=c.attendanceDays||=[];
      if(a.length<7&&!a.includes(c.daily.day)){
        const ticket=["The usher saves the corner seat.","Someone leaves a pencil on the scorebook.","Your section starts a chant.","A kid in the row behind you learns to keep score.","The usher brings a fresh stack of lineup cards.","Six stubs. The seventh goes in a frame.","The whole section signs the frame."][a.length];
        C.news(c,"Ticket "+(a.length+1)+" · "+ticket,"story");
      }
      if(a.length<7&&!a.includes(c.daily.day)) a.push(c.daily.day);
      if(a.length===7) L.memory(c,"week",{kind:"first",title:"Seven days at the park",head:"A regular in the stands",text:"Seven ticket stubs, one for every day you stepped in."});
    }
    if(c.plan&&!c.injury&&!g.post){
      const p=c.plan;
      if(c.perks["tr-coach"]) L.grow(c,"cons",.15);
      const nm=C.TRAIN.find(x=>x[0]===p.k)[1];
      if(C.maxed(c,p.k)){ rc.drill=nm+" is at your ceiling ("+Math.round(c.cap[p.k])+"). The plan ends early."; delete c.plan; }
      else {
        C.train(c,p.k);
        rc.drill=nm+" · "+p.before+" → "+c.r[p.k].toFixed(1)+(C.maxed(c,p.k)?" · ceiling reached":"")+" · "+(--p.left)+(p.left===1?" session left":" sessions left");
        if(!p.left||C.maxed(c,p.k)) delete c.plan;
      }
    }
    if(c.derbyReaction){L.post(c,{who:"@MorningLine",t:c.derbyReaction});delete c.derbyReaction;}
    if(c.level==="COL") return;
    if(c.callback){
      const q=c.callback;
      q.hits+=rc.line.h;
      if((q.remaining=(q.remaining??5)-1)<=0){
        const text=q.mate+" on “"+q.choice+"” — "+q.text+" "+C.tidy(q.hits+" hits")+" over the next five featured games.";
        C.news(c,text,"story"); c.lastLetter=text;
        L.post(c,{who:q.mate,t:text}); delete c.callback;
      }
    }
    const once=c.once||(c.once={}),told=once.stories||(once.stories=[]);
    if(!g.post&&!c.callback&&!c.pending.length&&c.level!=="R"&&!s.arcs&&s.played>=4&&told.length<stories.length){
      const start=Math.floor(S.rng(c.seed+"arcs")()*stories.length);
      let index=start; while(told.includes(index)) index=(index+1)%stories.length;
      const t=stories[index],first=mate.split(" ")[0];
      told.push(index);c.arcCount=(c.arcCount||0)+1;s.arcs=1;
      c.pending.push({id:"chapterChoice",index,mate,title:t[0],text:setups[index](mate),choices:[["0",t[1],"Closer with "+first+" and the clubhouse"],["1",t[2],"The manager notices"]]});
    }
    if(!once.byline&&!c.p.nick&&rc.line.hr>=2&&!c.pending.length){
      once.byline=true;
      c.pending.push({id:"pressName",nick:"Double Take",title:"Tomorrow’s headline",text:"Two homers in one game. The local desk wants to call you Double Take.",choices:[["no","Keep my name","No change"],["yes","Use Double Take","Change your nickname"]]});
    }
    if(!(c.n%6)) mail(c,{opp:rc.opp,h:rc.line.h,choice:c.callback&&c.callback.choice});
    extras(c,g,rc,mate);
    const check=c.tx?.find(x=>x.n===c.n&&x.t.endsWith("salary after taxes"));
    if(check) scene(c,"firstDeposit","The first paycheck",C.money(check.amt)+" after taxes.","You call home"+(c.p.town?" to "+c.p.town:"")+" from the bus. The first dinner is on you.");
    if(ml && !c.pending.length && !c.scenes.length && !c.callback){
      const years=c.svc||0, town=c.p.town||"home";
      const pages=[
        ["A spare key",mate+" slips a key into your locker.","It opens the cage before the lights come on. Tomorrow at six."],
        ["Road whites","The jersey hanging in your hotel room still has the tags on.","You send a photo to "+town+" before peeling them off."],
        ["The lineup card","The manager hands you a folded card with tonight’s date.","Your name is in ink. Nobody penciled in a replacement."],
        ["A familiar broadcast","The radio from "+town+" is on in the equipment room.","You recognize the voice before the station ID."],
        ["Film at midnight",mate+" rewinds a pitch from the "+rc.opp+" game.","The giveaway was the glove. Both of you reach for the pause button."],
        ["An extra chair","The press room runs out of chairs before you arrive.","Someone from the grounds crew rolls one in. You take the questions standing."],
        ["No cameras","A rookie waits until the room empties to ask about a bad week.","You show the page in your notebook you used to keep folded shut."],
        ["Second copy","A scout sends the report from your college showcase.","You circle the word ‘maybe’ and pin it inside your locker."],
        ["The long table",mate+" saves the middle seat at dinner.","A dozen prospects listen to the story about your first bus ride."],
        ["The road kit","Your oldest pair of spikes finally splits at the toe.","The equipment staff stitches the date of your debut into the replacement pair."],
        ["An early flight","The youngest player on the roster falls asleep with a scouting report open.","You dim the reading light and mark the page."],
        ["The visitor","The coach who first watched you hit is down by the rail.","You flip a ball over. This time you ask for an autograph."],
        ["Before the gates","The grounds crew lets you take a slow lap around the warning track.","At the foul pole you stop and call "+town+"."],
        ["A nameplate","The clubhouse attendant opens a drawer of old nameplates.","You remember every locker on that wall. Some of the names are managers now."],
        ["Passing it on","A kid in number "+c.p.num+" takes a practice swing behind the net.","It’s your stance, right down to the hitch. You ask for a photo."],
        ["The spare key returns","A rookie finds you by the cages after midnight.","You slide the key across the bench. Tomorrow at six."]
      ];
      if(!g.post && s.played>=24 && !s.notebook){
        const index=Math.min(pages.length-1,Math.max(0,Math.floor(years)));
        if(!c.once?.["notebook"+index]){
          scene(c,"notebook"+index,...pages[index]);
          s.notebook=true;
          L.memory(c,"notebook"+index,{kind:"life",title:pages[index][0],head:mate+" · "+c.year,text:pages[index].slice(1).join(" ")});
        }
      }
    }
    if(!ml||g.post) return;
    if(c.league.day===1) scene(c,"opening","Opening Day","Before the first pitch, the tunnel went quiet.","Then the field opened up, and number "+c.p.num+" got the first introduction of spring.");
    scene(c,"telecast","The broadcast booth","The camera finds "+c.p.name+" in the dugout.",mate+" points out the red light. You wave at the wrong camera.");
    if(!g.home&&c.former?.[g.opp.club||g.opp.id]) scene(c,"return"+g.opp.id,"Back on familiar grass","A familiar face waits by the visitors’ dugout.",c.former[g.opp.club||g.opp.id]+" saved your old locker tag.");
    if(c.svc>=6&&c.chem>=1) scene(c,"miniNight","Giveaway night","A kid lifts a tiny number "+c.p.num+" over the rail.","The entire front row copies your celebration.");
  }
  function marks(c,line,sim){
    if(c.level!=="MLB") return;
    for(const [k,steps] of [["hr",[100,200,300,400,500,600,700]],["h",[500,1000,1500,2000,2500,3000,3500]]]){
      for(const n of steps) if(c.mlb[k]>=n&&c.mlb[k]-line[k]<n){
        const title=n.toLocaleString("en-US")+(k==="hr"?" home runs":" hits"),text="Kit Rowland on the radio · "+(sim?"Simulated game · ":"")+c.p.name+" reaches "+title+".";
        // career.js keeps its own page for these four, and career-plays.js shows the big-number scene for all of them
        if(!["h500","h1000","hr100","hr200"].includes(k+n)) L.memory(c,k+n+"radio",{kind:"big",title,head:text,text,gold:true});
      }
    }
  }
  // Wait for the official series score before choosing a single October beat.
  function october(c,rc,round){
    const {name,wa,wb,best,over,won}=rc.series;
    if(over){
      if(!won) scene(c,"octExit","The last bag",name+" · "+wa+"–"+wb+". The equipment cart rattles down the hall. Your locker is the only one still full.","A teammate sits down beside you. For ten minutes neither of you says a word.");
      else if(round!==3) scene(c,"octAdvance","Through to the next round",name+" · "+wa+"–"+wb+". The room erupts when the manager peels the tape off the next opponent’s slot.","You tuck the lineup card into your bag. Someone has circled the last out in red.");
    } else if(rc.won && wb===Math.floor(best/2)){
      const tied=wa===wb;
      scene(c,tied?"octDecider":"octAlive",tied?"One game for everything":"Still alive",
        "The travel bags were zipped before first pitch. Now the clubhouse staff is handing out clean uniforms.",
        tied?"Series tied. The manager writes a single number on the board. Game "+best+".":"The music cuts out. From the back of the room comes a chant. One more.");
    } else if(rc.walkoff) scene(c,"octWalk","Nobody leaves","The "+rc.opp+" dugout is empty. Your teammates are still at the plate.","A teammate points to the seats. The crowd is waiting for one more wave.");
    else if(rc.won) scene(c,"octWin","One square closer","A fresh mark goes up on the postseason board.","The manager hands you the marker. Keep it until tomorrow.");
  }
  const api={october,box,cities,mail,bind,start,pitch,play,settle,resolve,record,game,marks,scene};
  if(typeof module!=="undefined"&&module.exports) module.exports=api; else root.DingersJourney=api;
})(typeof self!=="undefined"?self:this);
