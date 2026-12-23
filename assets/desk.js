window.pageExtra=c=>{
 const d=c.desk;if(!d)return;
 document.querySelectorAll('[data-desk]').forEach(el=>{
  el.draggable=d.editing;
  el.style.cursor=d.editing?'grab':'';
  el.ondragstart=e=>{if(d.editing)e.dataTransfer.setData('application/x-nskn-panel',el.dataset.desk)};
  el.ondragover=e=>{if(d.editing&&e.dataTransfer.types.includes('application/x-nskn-panel')){e.preventDefault();el.classList.add('is-over')}};
  el.ondragleave=e=>{if(!el.contains(e.relatedTarget))el.classList.remove('is-over')};
  el.ondrop=e=>{
   el.classList.remove('is-over');
   if(!d.editing)return;
   const from=e.dataTransfer.getData('application/x-nskn-panel'),to=el.dataset.desk;
   if(!d.order.includes(from)||from===to)return;
   e.preventDefault();
   const order=d.order.filter(k=>k!==from);
   order.splice(d.order.indexOf(to),0,from);d.savePanels(order,d.hidden)
  };
 });
};
