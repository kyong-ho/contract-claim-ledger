'use strict';
document.addEventListener('DOMContentLoaded',()=>{
  if(window.SharedRuntime)return;
  document.title='계약·청구 관리 · 저장된 시범 화면';
  const persona=document.getElementById('persona');
  persona.value='editor0';persona.dispatchEvent(new Event('change',{bubbles:true}));
  document.querySelector('[data-view="contracts"]').click();
  const frame=document.getElementById('contractWorkspace');
  frame.addEventListener('load',()=>{
    const d=frame.contentDocument,w=frame.contentWindow,p=d.getElementById('servicePick');
    if([...p.options].some(o=>o.value==='contract-p01-설계'))p.value='contract-p01-설계';
    p.dispatchEvent(new w.Event('change',{bubbles:true}));
    const rate=d.getElementById('claim-rate-기성');
    if(rate){rate.value='10';rate.dispatchEvent(new w.Event('input',{bubbles:true}));}
  },{once:true});
});

document.addEventListener('DOMContentLoaded',()=>{const bar=document.querySelector('.demo-bar'),nav=document.getElementById('navigation');if(!bar||!nav)return;const b=document.createElement('button');b.type='button';b.className='nav-toggle';b.setAttribute('aria-label','메뉴 열기');b.setAttribute('aria-expanded','false');b.textContent='☰';b.onclick=()=>{b.setAttribute('aria-expanded',String(document.body.classList.toggle('nav-open')));};bar.prepend(b);nav.addEventListener('click',()=>{document.body.classList.remove('nav-open');b.setAttribute('aria-expanded','false');});});
