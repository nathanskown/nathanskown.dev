// The skyline is illustrative. Each building selects one sector ETF from the dashboard.
(()=>{
const root=document.querySelector('#district');
if(!root||!document.documentElement.classList.contains('modern'))return;
const lots=[
 ['XLE',230,256,133],['XLK',358,229,178],['XLF',488,257,151],
 ['XLI',135,303,87],['XLV',282,303,129],['XLC',422,307,107],['XLY',580,305,94],
 ['XLB',209,354,77],['XLRE',355,361,113],['XLP',504,354,75],['XLU',355,425,49]
];
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const diamond=(x,y,w,fill)=>'<path fill="'+fill+'" d="M'+x+' '+(y-w*.46)+'l'+w+' '+w*.46+' -'+w+' '+w*.46+' -'+w+' -'+w*.46+'Z"/>';
function tower([sym,x,y,h],i){
 const w=i===1?44:40;
 let g='<g class="block" data-sym="'+sym+'" transform="translate('+x+' '+y+')">';
 g+=diamond(0,0,w+12,'#0b343a');
 function floor(width,base,height){
 let a='';
 for(const side of [-1,1]){
 a+='<g transform="translate(0 '+base+') matrix('+side+' -.46 0 1 0 0)"><rect y="-'+height+'" width="'+width+'" height="'+height+'" fill="'+(side<0?'#287e72':'#0b4046')+'"/>';
 a+=repeat(Math.floor(height/8),k=>'<path d="M2 -'+(k*8+4)+'h'+(width-4)+'" stroke="'+(side<0?'#8ad6b5':'#38746a')+'" stroke-width="4" stroke-dasharray="'+(i%3===0?'3 2':'7 2')+'"/>');
 a+='<path class="lights" style="animation-delay:-'+i*.7+'s" stroke="#ffe196" stroke-width="4" d="'+repeat(Math.ceil(height/9),j=>'M'+(2+((j*23+i*13+side*7+45)%Math.floor((width-6)/5))*5)+' -'+(4+8*((j*7+i)%Math.max(1,Math.floor(height/8))))+'h3')+'"/>';
 if(i%3===2&&width>=40)a+=repeat(4,j=>'<path stroke="#99c7a4" d="M'+j*10+' 0v-'+height+'"/>');
 a+='</g>';
 }
 return a+diamond(0,base-height,width,'#b3e6bf').replace('<path','<path class="roof"');
 }
 // Distinct outlines keep the districts identifiable even without their lights.
 const crown=[19,25,29,10,14,12,16,5,14,8,6][i];
 if([0,5,9].includes(i)){
  const r=i===0?32:38;
  g+='<g transform="translate(0 -'+h+')"><path fill="#155654" d="M-'+r+' 0v'+h+'a'+r+' 15 0 0 0 '+2*r+' 0V0Z"/>';
  g+=repeat(Math.floor(h/7),j=>'<path fill="none" stroke="'+(j%5===2?'#ffdd97':'#8ad6b5')+'" stroke-width="2.5" d="M-'+r+' '+j*7+'a'+r+' 15 0 0 0 '+2*r+' 0"/>');
  g+='<ellipse class="roof" rx="'+r+'" ry="15" fill="#b3e6bf"/><ellipse rx="22" ry="10" fill="#287e72"/><ellipse rx="17" ry="7" fill="#9edbb4"/></g>';
 }else if([1,4,7].includes(i)){
  g+=floor(43,0,h-47)+floor(34,47-h,32)+floor(25,15-h,15+crown);
 }else if(i===2||i===6){
  g+=floor(w,0,h)+'<g transform="translate(0 -'+h+')"><path fill="#5cb59d" d="M-40 0L0 -'+(crown+16)+' 0 18Z"/><path class="roof" fill="#c4efc3" d="M0 18V-'+(crown+16)+'L40 0Z"/></g>';
 }else{
  g+=floor(w,0,h);
  if(i===8){
   g+=repeat(3,k=>'<path stroke="#b6dfb9" stroke-width="2.4" fill="none" d="M-39 '+(-h+k*38)+'l38 55v-37l-38 20Z"/>');
  }
  g+=floor(26,-h,crown);
 }
 if(i===1||i===2)g+='<path stroke="var(--line)" stroke-width="2" d="M0 -'+(h+crown)+'v-24"/><circle r="2.6" cy="-'+(h+crown+24)+'" fill="#ffab6a"/>';
 return g+'<g class="flag" transform="translate(0 -'+(h+crown+(i<3?25:10))+')"><rect x="-33" y="-16" width="66" height="28" rx="14" fill="#ffdb89"/><text text-anchor="middle" y="4" style="font:700 16px var(--sans);fill:#12353b">'+sym+'</text></g></g>';
}
root.innerHTML=`<svg viewBox="0 -42 720 530" aria-hidden="true">
<circle class="orb" cx="575" cy="70" r="39"/>
<defs><linearGradient id="streetFade"><stop stop-color="white" stop-opacity="0"/><stop offset=".48" stop-color="white"/></linearGradient><mask id="streets"><rect width="720" height="500" fill="url(#streetFade)"/></mask></defs><g mask="url(#streets)" stroke="var(--line)" opacity=".26" fill="none">${repeat(7,i=>'<circle cx="575" cy="70" r="'+(49+i*12)+'" stroke-dasharray="1 5"/>')}
${repeat(15,i=>'<path d="M'+(50+i*49)+' 185l-630 290M'+(50+i*49)+' 185l630 290"/>')}</g>
<path fill="#092f36" d="M30 309L356 159 682 309v13L356 472 30 322Z"/>
${diamond(356,309,326,'#458d7c')}
${diamond(356,309,319,'#145552')}
<g stroke="#99c8a5" stroke-width="3" opacity=".75" fill="none"><path d="M110 272l326 150M195 233l326 150M280 194l326 150M602 272L276 422M517 233L191 383M432 194L106 344"/></g>
${lots.map(tower).join('')}
<path stroke="#79bfab" stroke-width="2" fill="none" d="M30 315L356 465 682 315"/>
<path class="train" stroke="#ffe59e" stroke-width="5" fill="none" stroke-dasharray="14 3 14 3 14 802" d="M30 315L356 465 682 315"/></svg>
<div class="readout"><button hidden aria-label="Next sector">→</button><div aria-live="polite"><strong>New York</strong><small>Financial district</small></div></div>
<button class="motion"></button>`;
const blocks=[...root.querySelectorAll('.block')],next=root.querySelector('.readout button'),motion=root.querySelector('.motion');
const media=matchMedia('(prefers-reduced-motion: reduce)');
let visible=false;
function sync(){
 const off=NSKN.motion.paused()||media.matches;
 root.classList.toggle('running',visible&&!off&&!document.hidden);
 motion.hidden=media.matches;
 motion.textContent=off?'▶︎':'Ⅱ';
 motion.setAttribute('aria-label',off?'Play motion':'Pause motion');
}
motion.onclick=()=>NSKN.motion.set(!NSKN.motion.paused());
NSKN.motion.on(sync);media.addEventListener('change',sync);
document.addEventListener('visibilitychange',sync);
new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()}).observe(root);
sync();
fetch('/data/finance/dashboard.json').then(r=>r.json()).then(d=>{
 const stamp=new Date(d.sectionAsOf?.sectors||d.updated||NaN);
 if(!d.sectors?.length||!Number.isFinite(+stamp))throw Error();
 const when=stamp.toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
 let current=-1;
 function select(i){
 current=i;
 const sym=lots[i][0],item=d.sectors.find(s=>s.sym===sym);
 blocks.forEach((b,j)=>b.classList.toggle('active',j===i));
 const pct=item?.pct;
 root.querySelector('strong').textContent=(item?.name||sym)+' '+(Number.isFinite(pct)?(pct>0?'+':'')+pct.toFixed(2)+'%':'unavailable');
 root.querySelector('small').textContent=sym+' · '+when;
 }
 next.hidden=false;
 next.onclick=()=>select((current+1)%blocks.length);
 blocks.forEach((b,i)=>{
 b.onclick=()=>select(i);
 b.onpointerenter=e=>{if(e.pointerType==='mouse')select(i)};
 });
 root.querySelector('strong').textContent='Explore 11 sector ETFs';
 root.querySelector('small').textContent='Select a tower or use the arrow';
}).catch(()=>{root.querySelector('small').textContent='Sector data unavailable'});
})();
