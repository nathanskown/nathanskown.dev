window.pageExtra=c=>{
 const q=c.state?.q,ch=q?.charts?.[c.eventRange],svg=document.querySelector('svg[data-series]');
 const host=document.querySelector('[data-extra=explore]');
 if(host)window.quoteExplorer?.(host,q,c.eventRange,svg);
 if(!svg||!ch?.t?.length)return;
 const root=extraRoot(document.querySelector('[data-extra=events]'),q.sym+c.eventRange+ch.t.at(-1)+ch.c.at(-1),`
 <style>:host{margin-top:12px}#rail{position:relative;height:44px;margin:0 12px;background:linear-gradient(var(--edge),var(--edge)) center/100% 1px no-repeat}#rail button{position:absolute;transform:translateX(-50%);padding:0;width:24px;min-height:44px;color:var(--accent);background:none;border:0}#rail button:hover{font-size:20px;background:none}#links a{display:flex;align-items:center;min-height:44px;border-top:1px solid var(--hair);text-decoration:none;color:var(--ink);padding:6px 0}#links a:hover{color:var(--accent)}#links{margin-top:8px}.row{flex-wrap:nowrap;margin-top:8px}</style>
 <details><summary>Chart annotations · filings and headlines</summary>
 <div id="rail"></div><p class="sub">Choose a marker or a point on the price chart. Events within three days may have occurred after the close.</p>
 <div class="row"><button id="before" aria-label="Previous point">←</button><b></b><button id="after" aria-label="Next point">→</button></div><div id="links"></div></details>`);
 if(!root)return;
 const share=document.createElement('button');
 share.textContent='Share price chart';share.style.marginTop='12px';
 root.append(share);
 share.onclick=()=>{
  const series=ch.c.map((v,j)=>[v,ch.t[j]]).filter(([v,t])=>Number.isFinite(v)&&Number.isFinite(t));
  if(!series.length)return;
  const when=t=>new Date(t*1000).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  shareGraphic(share,{title:q.sym+' · '+c.eventRange+' price',value:'$'+series.at(-1)[0].toFixed(2),caption:'Last chart price · '+when(series.at(-1)[1])+' ET',source:'Yahoo Finance · Delayed prices (ET)',points:series.map(v=>v[0]),labels:[when(series[0][1]),when(series.at(-1)[1])]});
 };
 const $=s=>root.querySelector(s),fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'});
 const nice=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
 const days=ch.t.map(t=>fmt.format(t*1000));
 const news=(q.news||[]).filter(n=>Number.isFinite(Date.parse(n.published))).map(n=>({date:fmt.format(Date.parse(n.published)),label:n.title,url:n.link}));
 const events=[...(q.eightK||[]).map(e=>({...e,label:'SEC Form 8-K · '+e.items,filing:true})),...news].filter(e=>/^https?:\/\//i.test(e.url));
 let i=days.length-1;
 function show(j){
  i=Math.max(0,Math.min(days.length-1,j));$('b').textContent=nice(days[i])+' · $'+Number(ch.c[i]).toFixed(2);
  $('#before').disabled=!i;$('#after').disabled=i===days.length-1;
  const dist=e=>Math.abs(Date.parse(days[i])-Date.parse(e.date));
  const links=$('#links');links.replaceChildren();
  for(const e of events.filter(e=>dist(e)<=259200000).sort((a,b)=>dist(a)-dist(b))){
   const a=document.createElement('a');a.textContent=nice(e.date).slice(0,-6)+' · '+e.label+' ↗';a.href=e.url;a.target='_blank';a.rel='noopener';links.append(a)
  }
  if(!links.childElementCount)links.textContent='No nearby events in this feed.';
 }
 for(const day of new Set(events.map(e=>e.date))){
  const j=days.indexOf(day);if(j<0)continue;
  const b=document.createElement('button');b.textContent=events.some(e=>e.date===day&&e.filing)?'◆':'●';b.title=nice(day);b.setAttribute('aria-label','Events on '+nice(day));b.style.left=100*j/Math.max(1,days.length-1)+'%';b.onclick=()=>show(j);$('#rail').append(b)
 }
 $('#before').onclick=()=>show(i-1);$('#after').onclick=()=>show(i+1);
 svg.eventObserver?.disconnect();
 svg.eventObserver=new MutationObserver(()=>{if($('details').open)show(+svg.getAttribute('aria-valuenow'))});
 svg.eventObserver.observe(svg,{attributes:true,attributeFilter:['aria-valuenow']});show(i)
};
