document.addEventListener('DOMContentLoaded',()=>{
 if(!document.documentElement.classList.contains('modern'))return;
 const $=s=>document.querySelector(s), repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
 if($('.letter')){
  const hero=$('.hero'), words=[...document.querySelectorAll('.letter p:not(.signed)')];
  const titles=['Why I built this site.','How far could AI go?','What I’ve learned.'];
  const prints=[
   // Chicago seen from the lake
   '<circle cx="256" cy="132" r="88" fill="#ff9363"/>'+repeat(23,i=>{
    const h=35+((i*79)%101),x=i*18;
    return '<path fill="'+(i%2?'#297967':'#095b53')+'" d="M'+x+' 257v-'+h+'h19v'+h+'Z"/>';
   })+'<path d="M65 260V164h17v-48h13V76h9V32h4v44h20V42h4v34h6v62h16v122M262 260l10-140h5V88h3v32h18V88h3v32h5l10 140" fill="#092f36"/>'+
   repeat(18,i=>'<path stroke="#83d6b5" stroke-dasharray="3 4" d="M98 '+(86+i*9)+'h36"/>')+
   '<path fill="#092f36" d="M0 213l90 23 127-18 183 17v33H0Z"/>'+
   repeat(24,i=>'<path stroke="'+(i%3?'#157667':'#ff8754')+'" stroke-width="3" d="M'+(i*37%290)+' '+(273+i*2.8)+'h'+(30+i*43%105)+'"/>'),
   '<circle cx="200" cy="170" r="134" fill="#4c39bd"/>'+repeat(35,i=>'<ellipse cx="200" cy="170" rx="167" ry="65" transform="rotate('+i*5.14+' 200 170)" stroke="#9883ff" fill="none" stroke-width="1.7"/>')+'<circle cx="200" cy="170" r="37" fill="#ffad75"/>',
   repeat(15,i=>'<path stroke="#dc6434" stroke-width="3" fill="none" d="M0 '+(170+i*9)+'l97-85 95 43 94-82 115 32"/>')+
   '<path stroke="#152d3b" stroke-width="30" d="M246 217l98 98"/><circle cx="176" cy="153" r="103" fill="#ff925c" stroke="#152d3b" stroke-width="13"/><path stroke="#152d3b" stroke-width="15" fill="none" d="M119 152l42 42 72-85"/>'
  ];
  const deck=document.createElement('div');
  deck.className='prints';
  deck.innerHTML=prints.map((scene,i)=>'<svg aria-hidden="true" viewBox="0 0 400 340" style="background:'+['#b8ead5','#231c57','#ffddbf'][i]+'">'+scene+'</svg>').join('');
  $('.illustration').replaceWith(deck);
  const nav=document.createElement('div');nav.className='read-nav';
  nav.innerHTML='<button aria-label="Previous chapter">←</button><span aria-live="polite"></span><button aria-label="Next chapter">→</button>';
  hero.append(nav);hero.classList.add('notebook');
  let page=0;
  function read(i){
   page=(i+3)%3;
   $('#h-top').textContent=titles[page];
   $('.lede').textContent=words[page].textContent;
   nav.children[1].textContent='0'+(page+1)+' / 03';
   [...deck.children].forEach((el,k)=>el.dataset.depth=(k-page+3)%3);
  }
  nav.firstChild.onclick=()=>read(page-1);nav.lastChild.onclick=()=>read(page+1);
  $('#why').hidden=true;$('#why').style.setProperty('display','none','important');
  read(0);
 }
 if(!$('.hood-hero'))return;
 const box=$('.hood-hero'),rail=$('#trRail'),rows=[...document.querySelectorAll('.trace li')];
 const buttons=[...rail.querySelectorAll('button')];
 const icons=['M-22-27H9L22-14V27H-22ZM-12-5H12M-12 6H12M-12 17H4','M-25-20H25V-9H-25ZM-25-4H25V7H-25ZM-25 12H25V23H-25Z','M-26 0L-7 19 26-19','M-26 0H26M-4-16H4M-4 16H4','M-24 20V0H-14V20ZM-6 20V-11H4V20ZM12 20V-24H22V20Z'];
 rail.className='plates';
 buttons.forEach((btn,i)=>{
  btn.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 260 116"><path class="rim" d="M4 52L130 4 256 52V64L130 112 4 64Z"/><path class="face" d="M4 52L130 4 256 52 130 100Z"/><g transform="matrix(1 .38 -1 .38 130 52)" fill="none" stroke="currentColor" stroke-width="5"><path d="'+icons[i]+'"/></g></svg><em>0'+(i+1)+'</em>');
 });
 $('.exploded').replaceWith(rail);
 box.classList.add('pipeline');
 const detail=document.createElement('div');detail.className='reading';
 detail.innerHTML='<strong></strong><p></p><b></b>';
 $('.lead').replaceWith($('#trName'),detail,$('#trPlay'));
 const link=$("#trLink");$('#trPlay').after(link);link.className='detail-link';
 $('.trace').style.setProperty('display','none','important');
 function update(){
  const i=Math.max(0,buttons.findIndex(b=>b.hasAttribute('aria-current')));
  const row=rows[i];
  detail.firstChild.textContent=row.querySelector('h3').textContent;
  detail.children[1].textContent=row.querySelector('p').textContent;
  detail.lastChild.textContent=row.lastElementChild.textContent==='—'?'Figure unavailable':row.lastElementChild.textContent;
 }
 detail.setAttribute('aria-live','polite');
 const watch=new MutationObserver(update);
 watch.observe(rail,{attributes:true,attributeFilter:['aria-current'],subtree:true});
 watch.observe($('.trace ol'),{childList:true,subtree:true});
 buttons[0].click();update();
});
