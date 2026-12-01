(()=>{
 document.addEventListener('DOMContentLoaded',()=>{
  const $=id=>document.getElementById(id),studio=$('workbench'),area=$('claimArea'),pick=$('servicePick');
  if(!studio||!area||!pick)return;
  const bridge=parent.ContractDemoBridge,editable=!bridge.load().readOnly;
  document.body.classList.add('workspace-compact');
  const panelPrefs=bridge.panelLayout?.()||{};
  const shelf=studio.querySelector('.contract-shelf'),insights=studio.querySelector('.insight-stack');
  shelf.id='contractShelf';insights.id='contractInsights';
  function panelToggle(panel,id,label){const button=document.createElement('button');button.type='button';button.id=id;button.className='panel-edge-toggle';button.setAttribute('aria-controls',panel.id);panel.prepend(button);const rail=document.createElement('span');rail.className='panel-rail-label';rail.textContent=label;panel.prepend(rail);return button;}
  const shelfButton=panelToggle(shelf,'toggleContractShelf','계약 목록'),insightButton=panelToggle(insights,'toggleContractInsights','요약');
  let shelfClosed=panelPrefs.shelfClosed??matchMedia('(max-width:800px)').matches,insightClosed=panelPrefs.insightClosed??matchMedia('(max-width:1250px)').matches;
  function drawPanels(){studio.classList.toggle('shelf-collapsed',shelfClosed);studio.classList.toggle('insights-collapsed',insightClosed);shelfButton.textContent=shelfClosed?'›':'‹';insightButton.textContent=insightClosed?'‹':'›';for(const [button,closed,name]of [[shelfButton,shelfClosed,'계약 목록'],[insightButton,insightClosed,'오른쪽 요약']]){button.setAttribute('aria-expanded',String(!closed));button.setAttribute('aria-label',name+(closed?' 펼치기':' 접기'));button.title=name+(closed?' 펼치기':' 접기');}}
  shelfButton.onclick=()=>{shelfClosed=!shelfClosed;drawPanels();bridge.panelLayout?.({shelfClosed});};insightButton.onclick=()=>{insightClosed=!insightClosed;drawPanels();bridge.panelLayout?.({insightClosed});};drawPanels();
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const current=()=>area.querySelector('[data-kind-panel="'+document.body.dataset.claimKind+'"]');
  let step=1;
  if(editable){
   area.classList.add('claim-wizard');area.dataset.wizardStep='1';
   const head=document.createElement('section');head.className='flow-header';
   head.innerHTML='<div class="flow-caption">청구 작성 안내 <span>마지막 단계에서 저장합니다</span></div><nav class="flow-steps" aria-label="청구 작성 단계">'+['청구 조건','계산 확인','저장 확인'].map((name,i)=>'<button type="button" data-claim-step="'+(i+1)+'"><b>'+(i+1)+'</b>'+name+'</button>').join('')+'</nav><p class="flow-hint" id="claimStepHint"></p>';
   area.prepend(head);
   const review=document.createElement('section');review.className='flow-review';review.id='claimReview';review.setAttribute('aria-label','저장할 청구 확인');area.insertBefore(review,$('claimKinds'));
   const footer=document.createElement('div');footer.className='flow-footer';footer.innerHTML='<button type="button" class="secondary" id="claimPrevious">이전</button><span id="claimStepCount" aria-live="polite"></span><button type="button" id="claimNext">계산 확인으로</button>';
   $('claimKinds').after(footer);
   function valid(){const panel=current(),rate=panel?.querySelector('input[id^="claim-rate-"]');if(!pick.value){$('claimStepHint').textContent='계약 목록에서 계약을 먼저 선택하세요.';return false;}for(const input of panel?.querySelectorAll('.formgrid input')||[]){if(!input.checkValidity()){input.reportValidity();return false;}}if(!rate||!(Number(rate.value)>0)){$('claimStepHint').textContent='청구 비율을 0보다 크게 입력하세요.';rate?.focus();return false;}return true;}
   function draw(){
    area.dataset.wizardStep=String(step);
    head.querySelectorAll('[data-claim-step]').forEach(b=>{b.classList.toggle('active',Number(b.dataset.claimStep)===step);if(Number(b.dataset.claimStep)===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
    $('claimStepHint').textContent=['청구 종류와 비율, 입금일자를 입력하세요.','계산 금액과 공채 기준을 확인하세요. 회사별 지분은 아래에서 수정할 수 있습니다.','내용을 확인하고 청구 내역 저장을 누르세요. 청구서 만들기는 저장과 별도입니다.'][step-1];
    $('claimStepCount').textContent=step+' / 3';$('claimPrevious').disabled=step===1;$('claimNext').hidden=step===3;$('claimNext').textContent=step===1?'계산 확인으로':'저장 확인으로';
    if(step===3){const panel=current(),rate=panel?.querySelector('input[id^="claim-rate-"]'),date=panel?.querySelector('input[id^="claim-payment-date-"]');review.innerHTML='<h2>저장할 청구</h2><p>'+esc($('workName').textContent)+'</p><dl><div><dt>관리 계약번호</dt><dd>'+esc($('workCode').textContent)+'</dd></div><div><dt>청구 종류 · 비율</dt><dd>'+esc(document.body.dataset.claimKind)+' · '+esc(rate?.value)+'%</dd></div><div><dt>입금일자</dt><dd>'+esc(date?.value||'미입력')+'</dd></div>'+[...panel?.querySelectorAll('.metric')||[]].filter(n=>n.style.display!=='none'&&!n.hidden).map(n=>'<div><dt>'+esc(n.querySelector('span')?.textContent)+'</dt><dd>'+esc(n.querySelector('strong')?.textContent)+'</dd></div>').join('')+'</dl>';}
    studio.querySelector('.editor-canvas').scrollTop=0;
   }
   function go(target){if(target>step&&!valid())return;step=Math.max(1,Math.min(3,target));draw();}
   head.onclick=e=>{const b=e.target.closest('[data-claim-step]');if(b)go(Math.min(Number(b.dataset.claimStep),step+1));};
   $('claimPrevious').onclick=()=>go(step-1);$('claimNext').onclick=()=>go(step+1);
   pick.addEventListener('change',()=>{step=1;draw();});
   area.addEventListener('click',e=>{if(e.target.closest('[data-choose-kind]')){step=1;draw();}});
   area.addEventListener('click',e=>{if(e.target.closest('[data-save-kind]')&&step!==3){e.preventDefault();e.stopImmediatePropagation();go(3);}},true);
   window.ContractClaimFlow={start(){studio.querySelector('[data-panel="claim"]').click();step=1;draw();}};
   draw();
  }
  const menu=document.createElement('div');menu.className='contract-context';menu.hidden=true;menu.setAttribute('role','menu');menu.setAttribute('aria-label','계약 작업');document.body.append(menu);
  let targetId='',anchor=null;
  const actions=[...(editable?[['claim','청구 작성']]:[]),['history','청구 이력'],...(typeof bridge.openAttachments==='function'?[['files','첨부파일']]:[]),...(editable&&typeof bridge.openInvoiceForContract==='function'?[['invoice','세금계산서 작성']]:[])];
  const trigger=document.createElement('button');trigger.type='button';trigger.className='contract-actions-trigger';trigger.textContent='작업 메뉴 ⋯';trigger.setAttribute('aria-haspopup','menu');trigger.setAttribute('aria-expanded','false');studio.querySelector('.studio-tabs').append(trigger);
  function close(focus=false){menu.hidden=true;trigger.setAttribute('aria-expanded','false');if(focus)anchor?.focus();}
  function open(id,x,y,source){targetId=id;anchor=source;const contract=bridge.load().snapshot.contracts.find(c=>c.id===id);if(!contract)return;menu.innerHTML='<div class="context-label">'+esc(contract.contract_code)+'</div>'+actions.map(([key,label])=>'<button type="button" role="menuitem" data-context-action="'+key+'">'+label+'</button>').join('');menu.hidden=false;trigger.setAttribute('aria-expanded','true');menu.style.left=Math.max(8,Math.min(x,innerWidth-menu.offsetWidth-8))+'px';menu.style.top=Math.max(8,Math.min(y,innerHeight-menu.offsetHeight-8))+'px';menu.querySelector('button')?.focus();}
  studio.addEventListener('contextmenu',e=>{const card=e.target.closest('[data-contract]');if(!card)return;e.preventDefault();open(card.dataset.contract,e.clientX,e.clientY,card);});
  studio.addEventListener('keydown',e=>{const card=e.target.closest('[data-contract]');if(card&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')){e.preventDefault();const r=card.getBoundingClientRect();open(card.dataset.contract,r.right,r.top,card);}});
  trigger.onclick=()=>{if(!menu.hidden)return close();const r=trigger.getBoundingClientRect();open(pick.value,r.left,r.bottom+5,trigger);};
  menu.onclick=e=>{const button=e.target.closest('[data-context-action]');if(!button)return;const action=button.dataset.contextAction;if(targetId!==pick.value){if(bridge.confirmContractSwitch&&!bridge.confirmContractSwitch(targetId))return close(true);pick.value=targetId;pick.dispatchEvent(new Event('change',{bubbles:true}));}close();if(action==='claim')window.ContractClaimFlow?.start();if(action==='history')studio.querySelector('[data-panel="data"]').click();if(action==='files')bridge.openAttachments(targetId);if(action==='invoice')bridge.openInvoiceForContract(targetId);};
  menu.onkeydown=e=>{const items=[...menu.querySelectorAll('button')],i=items.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();close(true);}if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}};
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!trigger.contains(e.target))close();});document.addEventListener('keydown',e=>{if(e.key==='Escape')close(true);});document.addEventListener('scroll',()=>close(),true);window.addEventListener('resize',()=>close());
 });
})();
