// Two overlapping, independent clips let a long boss fight keep a playable ending.
// No audio or page capture. Only a qualifying finish is persisted.
(()=>{
 const key='nskn.highlights.enabled';
 const enabled=()=>{try{return localStorage.getItem(key)==='yes'}catch{return false}};
 const supported=!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream&&'indexedDB' in window);
 function db(action){
  return new Promise((resolve,reject)=>{
   const open=indexedDB.open('nskn-replays',1);
   open.onupgradeneeded=()=>open.result.createObjectStore('clips');
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const conn=open.result,tx=conn.transaction('clips','readwrite'),req=action(tx.objectStore('clips'));
    tx.oncomplete=()=>{conn.close();resolve(req.result)};
    tx.onabort=()=>{conn.close();reject(tx.error)};
   };
  })
 }
 let current;
 function stop(){
  const s=current;if(!s)return;
  current=null;clearInterval(s.timer);
  for(const r of s.clips)if(r.rec.state!=='inactive')r.rec.stop();
  s.stream.getTracks().forEach(t=>t.stop())
 }
 function start(canvas,game){
  stop();if(!supported||!enabled()||!canvas)return;
  try{
   const stream=canvas.captureStream(20),s=current={stream,game,clips:[]};
   function rotate(){
    try{
     if(!enabled()||document.hidden)return stop();
     if(s.clips.length>=2){const old=s.clips.shift();if(old.rec.state!=='inactive')old.rec.stop()}
     const rec=new MediaRecorder(stream,{videoBitsPerSecond:2200000}),parts=[],r={rec};
     rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
     rec.onstop=()=>{
      if(!r.title||!parts.length||!enabled())return;
      const blob=new Blob(parts,{type:rec.mimeType||parts[0].type});
      if(blob.size<1000)return;
      db(store=>store.put({blob,title:r.title,at:Date.now()},game)).catch(()=>{})
     };
     rec.start();s.clips.push(r)
    }catch{stop()}
   }
   s.timer=setInterval(rotate,6000);rotate()
  }catch{stop()}
 }
 function finish(title){
  const s=current;if(!s||!s.clips.length)return;
  clearInterval(s.timer);s.clips[0].title=title;
  setTimeout(()=>{if(current===s)stop()},750)
 }
 window.NSKNClips={start,finish,stop,supported,enabled,set:on=>localStorage.setItem(key,on?'yes':'no'),
  read:k=>db(store=>store.get(k)),remove:k=>db(store=>store.delete(k))};
 addEventListener('pagehide',stop);
 addEventListener('storage',e=>{if(e.key===key&&!enabled())stop()});
})();
