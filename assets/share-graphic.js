// Render only the selected public series or the result the player chose.
window.shareGraphic=async function(button,{title,value,caption,source,points=[],labels=[],game=false}){
 const paper='#faf9f5',ink='#1e1e26',accent=game?'#5035c7':'#146244';
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=750;
 const c=canvas.getContext('2d');
 function text(s,x,y,size,weight=600,color=ink,max=1060){
  c.fillStyle=color;c.font=weight+' '+size+'px "DM Sans", system-ui';c.fillText(String(s),x,y,max)
 }
 c.fillStyle=paper;c.fillRect(0,0,1200,750);
 c.fillStyle=accent;c.fillRect(0,0,1200,14);
 text('NSKN   /   '+(game?'Games':'Markets'),64,85,32,750,accent);
 text(title,64,174,60);text(value,64,290,103,800,accent);text(caption,66,352,34,500);
 if(points.length>1&&points.every(Number.isFinite)){
  const lo=Math.min(...points),hi=Math.max(...points);
  for(let j=0;j<4;j++){c.fillStyle='#d0d6ce';c.fillRect(66,410+j*60,1060,2)}
  c.beginPath();points.forEach((v,i)=>c.lineTo(66+1060*i/(points.length-1),590-180*(v-lo)/(hi-lo||1)));
  c.lineWidth=7;c.strokeStyle=accent;c.lineJoin='round';c.stroke();
  text(labels[0]||'',66,638,25);c.textAlign='right';text(labels[1]||'',1126,638,25);c.textAlign='left'
 }else{
  for(let i=0;i<18;i++){c.fillStyle=accent;c.globalAlpha=.18+.8*i/17;const h=36+145*Math.abs(Math.sin(.64*i));c.fillRect(66+i*60,515-h/2,42,h)}
  c.globalAlpha=1;
 }
 text(source,66,704,25,500,ink,780);text('nathanskown.dev',905,704,24,700,accent,225);
 const blob=await new Promise(r=>canvas.toBlob(r));
 if(!blob)return;
 const file=new File([blob],'NSKN-'+title.replace(/[^a-z0-9]+/gi,'-')+'.png',{type:'image/png'});
 if(navigator.canShare?.({files:[file]})){
  try{await navigator.share({files:[file],title});return}catch(e){if(e.name==='AbortError')return}
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 const label=button.textContent;button.textContent='PNG downloaded';setTimeout(()=>button.textContent=label,2000)
};
