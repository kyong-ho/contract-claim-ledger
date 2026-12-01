(()=>{
 window.formatBondBasis=value=>{
  const text=String(value||'').trim(),parts=text.split(' · ');
  const result=text.startsWith('발주처 지역: ')&&parts.length>1?parts.slice(1).join(', '):text.replace(/^발주처 지역 확인 필요\s*·\s*/,'지역 확인 필요, ');
  return result.replace(/5,000원/g,'5천원').replace(/10,000원/g,'1만원');
 };
 document.addEventListener('DOMContentLoaded',()=>{
  const tracked=new WeakSet();
  function hide(doc, hideBalance){
   const facts=doc.getElementById('contractRegionFacts');
   if(facts)for(const node of facts.childNodes)if(node.nodeType===3){const text=window.formatBondBasis(node.textContent);if(text!==node.textContent)node.textContent=text;}
   for(const label of doc.querySelectorAll('.metric>span,th,.detail-facts span')){if(/^수금\s*후\s*(예상\s*)?잔액$/.test(label.textContent.trim()))label.textContent='잔액';}

   const match=text=>/미수금/.test(String(text||''))||(hideBalance&&/수금\s*후\s*(예상\s*)?잔액/.test(String(text||'')));
   for(const group of doc.querySelectorAll('.metric,.detail-facts>div,.summary-strip>span')){
    const label=group.querySelector('.metric-label,span')?.textContent||group.textContent;
    if(match(label)){group.style.setProperty('display','none','important');group.dataset.creditHidden='true';group.parentElement?.classList.add('credit-free');}
   }
   for(const table of doc.querySelectorAll('table')){
    const headers=[...table.querySelectorAll('thead tr:first-child th')];
    const indexes=headers.map((h,i)=>match(h.textContent)?i:-1).filter(i=>i>=0);
    for(const index of indexes)for(const row of table.rows)if(row.cells[index]){row.cells[index].style.setProperty('display','none','important');}
   }
  }
  function watch(doc,hideBalance){
   if(!doc?.body||tracked.has(doc))return;tracked.add(doc);
   let pending=false;const run=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;hide(doc,hideBalance);});};
   new MutationObserver(run).observe(doc.body,{subtree:true,childList:true,characterData:true});
   doc.addEventListener('load',event=>{if(event.target.tagName==='IFRAME'){try{watch(event.target.contentDocument,hideBalance);}catch{}}},true);
   hide(doc,hideBalance);
   for(const frame of doc.querySelectorAll('iframe'))try{watch(frame.contentDocument,hideBalance);}catch{}
  }
  watch(document,false);
 });
})();
