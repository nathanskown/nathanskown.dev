// Keep the same role controls and links as the text résumé.
document.addEventListener('DOMContentLoaded',()=>{
 const hero=document.querySelector('html.modern[data-section=career] .hero');
 if(!hero)return;
 const map=hero.querySelector('.transit'),group=hero.querySelector('.seats');
 if(!map||!group)return;
 const seats=[...group.querySelectorAll('button')],cards=[...hero.querySelectorAll('.roles article')];
 if(seats.length!==3||cards.length!==3)return;
 const chapters=[
  ['2017 – 2019','Corporate finance','Early career','Michigan State · Mercedes-Benz · Horizon Global','What do the numbers tell us?','At Horizon Global, I helped collect $1 million in aged receivables in three months. At Michigan State, I read SEC filings to study how companies reported earnings.'],
  ['2020 – 2023','Investment research','Plante Moran','Intern, 2020 · Investment Research Analyst, 2021–23','Which managers would I recommend?','I interviewed portfolio managers and compared their funds with benchmarks. I presented my recommendations to the Research Committee.'],
  ['2023 – Present','Investor relations','Alpha IR Group','Analyst, 2023 → Senior Analyst, 2024 → Associate, 2025','How do investors see the company?','I advise 6–8 public companies. I interview portfolio managers and analysts about how they value each business and share what I learn with its executives.']
 ];
 hero.classList.add('path-hero');
 hero.querySelector('.lede').textContent='I started inside finance teams, then moved to the investor side. Today I help public companies understand how investors see them.';
 const art=document.createElementNS('http://www.w3.org/2000/svg','svg');
 art.setAttribute('class','illustration weave');
 art.setAttribute('viewBox','0 0 500 320');
 art.setAttribute('aria-hidden','true');
 // A fan of fine contours twists through each bend. The two inputs share the final run.
 const paths=[
  (t,b=0)=>'M18 '+(72+t*44)+' C144 '+(72-t*54)+' 133 '+(268+t*85+b)+' 264 160',
  (t,b=0)=>'M18 '+(248-t*44)+' C144 '+(248+t*54)+' 133 '+(52-t*85-b)+' 264 160',
  (t,b=0)=>'M264 160 C343 '+(92-t*105)+' 370 '+(188+t*194+b)+' 480 '+(160-t*40)
 ];
 art.innerHTML=paths.map((fn,i)=>'<g class="strand c'+i+'">'+Array.from({length:23},(_,j)=>'<path d="'+fn(j/11-1)+'"/>').join('')+'<path class="pulse" pathLength="100" d="'+fn(0)+'"/></g>').join('')+
 [[18,72],[18,248],[480,160]].map(([x,y],i)=>'<circle class="pin c'+i+'" cx="'+x+'" cy="'+y+'" r="6"/>').join('');
 hero.querySelector('.illustration').replaceWith(art);
 map.remove();
 group.className='chapter-line';
 group.setAttribute('aria-label','Career timeline');
 function light(i){
  hero.dataset.chapter=i;
  art.querySelectorAll('.strand').forEach((g,j)=>{
   g.classList.toggle('current',i===j);
   g.classList.toggle('related',i===2||j===2);
  });
  art.querySelectorAll('.pin').forEach((g,j)=>g.classList.toggle('current',i===j))
 }
 seats.forEach((seat,i)=>{
  const [years,field,org,role,question,example]=chapters[i];
  seat.className='chapter c'+i;
  seat.innerHTML='<span>'+years+'</span><b>'+field+'</b>';
  seat.addEventListener('click',()=>light(i));
  const card=cards[i],link=card.querySelector('a');
  link.textContent='Full experience ↓';
  card.classList.add('c'+i);
  card.innerHTML='<div><h2>'+org+'</h2><p class="progression">'+role+'</p></div><div><h3>'+question+'</h3><p>'+example+'</p></div>';
  card.lastChild.append(link)
 });
 light(2);
 const strands=[...art.querySelectorAll('.strand')].map(g=>[...g.children]);
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 let timer,phase=0,visible=false;
 function motion(){
  clearInterval(timer);
  if(!visible||document.hidden||reduced.matches||NSKN.motion.paused())return;
  timer=setInterval(()=>{
   phase+=.045;
   strands.forEach((lines,i)=>{
    const offset=Math.sin(phase+i*.7)*(+hero.dataset.chapter===i?33:12);
    lines.forEach((line,j)=>line.setAttribute('d',paths[i](j===23?0:j/11-1,offset)))
   })
  },50)
 }
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;motion()}).observe(art);
 NSKN.motion.on(motion);
 reduced.addEventListener('change',motion);
 document.addEventListener('visibilitychange',motion);
});
