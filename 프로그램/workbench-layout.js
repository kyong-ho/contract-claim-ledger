
(()=> {
document.addEventListener('DOMContentLoaded',()=>{
 const $=id=>document.getElementById(id),e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const originalShell=document.querySelector('main.shell'),nativePick=$('servicePick'),sourceSearch=$('serviceSearch');
 if(!originalShell||!nativePick||!sourceSearch)return;
 document.body.dataset.claimKind='기성';
 const studio=document.createElement('div');studio.id='workbench';
 studio.innerHTML='<aside class="contract-shelf"><div class="shelf-head"><h2>계약 목록</h2><p id="contractCount">현재 부서의 계약</p></div><div class="shelf-search"></div><div class="contract-filters"><button type="button" class="selected" data-filter-kind="">전체</button><button type="button" data-filter-kind="설계">설계</button><button type="button" data-filter-kind="감리">감리</button></div><div class="contract-list"></div><details class="shelf-settings"><summary>계약 정보 수정</summary><div class="settings-content"></div></details><div class="native-stash"></div></aside><section class="studio-body"><header class="studio-heading"><div class="heading-row"><div><div class="project-code" id="workCode"></div><div class="project-heading"><h1 id="workName">청구 작업실</h1><span id="workKind" class="contract-type"></span></div><p class="work-subtitle" id="workDepartment"></p></div><div class="heading-actions"><button type="button" class="quiet-button" id="showHistory">청구 이력</button><button type="button" class="doc-button" id="showDocument">청구서 미리보기</button></div></div><div class="studio-tabs"></div></header><div class="work-content"><div class="editor-canvas"></div><aside class="insight-stack"><section class="insight-section"><div class="insight-head"><h2>회사별 예상 수금액</h2><span>이번 청구 기준</span></div><div id="companySummary"></div><p class="insight-note">회사별 지분과 선금 정산을 반영한 예상 금액입니다.</p></section><section class="insight-section"><div class="insight-head"><h2>최근 청구 이력</h2><button type="button" id="showAllHistory">전체 보기</button></div><div id="historySummary"></div></section><section class="insight-section"><div class="insight-head"><h2>계약 요약</h2></div><div id="contractSummary"></div></section><div class="preview-note">계약·청구 작업 공간입니다.<br>저장 결과를 확인한 뒤 다음 작업을 진행하세요.</div></aside></div></section>';
 document.body.insertBefore(studio,document.body.firstChild);
 studio.querySelector('#companySummary')?.closest('.insight-section').remove();
 const tabs=originalShell.querySelector('.tabs');
 studio.querySelector('.studio-tabs').append(tabs);
 const labels={claim:'청구 작성',collection:'수금 현황',data:'기록 검색',import:'자료 가져오기'};
 for(const key of ['claim','collection','data','import']){const b=tabs.querySelector('[data-panel="'+key+'"]');if(b){b.textContent=labels[key];tabs.append(b);}}
 const canvas=studio.querySelector('.editor-canvas');
 for(const id of ['claim','collection','data','import']){const panel=$(id);panel.hidden=false;panel.style.removeProperty('display');canvas.append(panel);}
 const searchCard=sourceSearch.closest('.card');
 studio.querySelector('.shelf-search').append(sourceSearch.closest('.field'));
 studio.querySelector('.native-stash').append(nativePick.closest('.field'));
 searchCard.remove();
 studio.querySelector('.native-stash').append($('claimServicePin'));
 const area=$('claimArea');
 const amountRow=$('contractAmountEdit').closest('.row');studio.querySelector('.settings-content').append(amountRow);
 const kindBar=document.createElement('div');kindBar.innerHTML='<div class="claim-entry-heading"><h2>청구 조건</h2><span id="currentDraft">작성 중</span></div><div class="kind-switch"><button type="button" data-choose-kind="선금">선금</button><button type="button" class="selected" data-choose-kind="기성">기성</button><button type="button" data-choose-kind="준공">준공</button></div>';
 area.insertBefore(kindBar,$('claimKinds'));
 const historyBox=$('serviceHistory').parentElement;
 const historyFold=document.createElement('details');historyFold.className='work-fold';historyFold.innerHTML='<summary>과거 청구 상세 내역</summary><div class="fold-content"></div>';historyFold.querySelector('.fold-content').append(historyBox);area.append(historyFold);
 const partnerHeading=[...area.querySelectorAll(':scope>h2')].find(n=>n.textContent.includes('공동도급'));
 if(partnerHeading){const nodes=[];let node=partnerHeading;while(node&&node!==historyFold){nodes.push(node);node=node.nextSibling;}const fold=document.createElement('details');fold.className='work-fold';fold.innerHTML='<summary>회사별 지분 정보 수정</summary><div class="fold-content"></div>';nodes.forEach(n=>fold.querySelector('.fold-content').append(n));area.append(fold);}
 let filterKind='',scheduled=false,lastListKey='';
 const snapshot=()=>parent.ContractDemoBridge.load().snapshot;
 const selected=()=>snapshot().contracts.find(c=>c.id===nativePick.value);
 const currency=n=>Math.trunc(Number(n)||0).toLocaleString('ko-KR')+'원';
 function refresh(){
   const data=snapshot(),c=data.contracts.find(c=>c.id===nativePick.value);
   const visible=new Set([...nativePick.options].map(o=>o.value));
   const list=data.contracts.filter(c=>visible.has(c.id)&&(!filterKind||c.serviceKind===filterKind)).sort((a,b)=>b.contract_code.localeCompare(a.contract_code,'ko',{numeric:true}));
   const key=list.map(c=>[c.id,c.service_name,c.amount].join('|')).join(';');
   if(key!==lastListKey){lastListKey=key;studio.querySelector('.contract-list').innerHTML=list.map(c=>'<button type="button" class="contract-card" data-contract="'+e(c.id)+'"><span class="card-top"><span>'+e(c.contract_code)+'</span><span class="contract-type '+(c.serviceKind==='감리'?'supervision':'')+'">'+e(c.serviceKind)+'</span></span><strong>'+e(c.service_name.replace(/ · (설계|감리)$/,''))+'</strong><span class="card-bottom"><span>'+e(c.department.replace('가상 ',''))+'</span><b>'+currency(c.amount)+'</b></span></button>').join('')||'<p class="insight-note" style="padding:15px">검색된 계약이 없습니다.</p>';}
   studio.querySelectorAll('[data-contract]').forEach(b=>b.classList.toggle('selected',b.dataset.contract===nativePick.value));
   $('contractCount').textContent=data.contracts.length+'개 계약 · 현재 부서';
   if(!c){$('workName').textContent='계약을 선택하세요';$('workCode').textContent='계약 목록에서 선택';return;}
   $('workName').textContent=c.service_name.replace(/ · (설계|감리)$/,'');$('workCode').textContent=[c.contract_code,c.management_no].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(' / ');$('workKind').textContent=c.serviceKind;$('workKind').classList.toggle('supervision',c.serviceKind==='감리');$('workDepartment').textContent=c.department+'  |  '+c.client;
   const kind=document.body.dataset.claimKind;
   studio.querySelectorAll('[data-choose-kind]').forEach(b=>b.classList.toggle('selected',b.dataset.chooseKind===kind));
   const entries=data.claims.filter(x=>x.contractId===c.id);
   $('currentDraft').textContent=kind+' '+(Math.max(0,...entries.filter(x=>x.kind===kind).map(x=>Number(x.number)||0))+1)+'회 작성 중';
   $('historySummary').innerHTML=entries.slice().sort((a,b)=>String(b.claimDate||b.date).localeCompare(String(a.claimDate||a.date))).slice(0,3).map(x=>'<div class="history-mini"><div class="history-mark">▤</div><div class="history-mini-content"><strong>'+e(x.kind)+' '+e(x.number)+'회</strong><small>'+e(x.claimDate||x.date||'날짜 미입력')+'</small></div><div class="history-mini-right">'+currency(x.amount)+'<small>'+(x.payment>=x.amount?'입금 완료':x.payment>0?'일부 입금':'미입금')+'</small></div></div>').join('')||'<div class="insight-note">아직 청구 이력이 없습니다.</div>';
   $('contractSummary').innerHTML='<div class="contract-detail-row"><span>계약금액</span><b>'+currency(c.amount)+'</b></div><div class="contract-detail-row"><span>기존 수금</span><b>'+currency(entries.reduce((s,x)=>s+(Number(x.payment)||0),0))+'</b></div><div class="contract-detail-row"><span>담당 부서</span><b>'+e(c.department)+'</b></div><div class="contract-detail-row"><span>채권 기준 지역</span><b>'+e(c.region||'확인 필요')+'</b></div>';
   for(const b of area.querySelectorAll('[data-save-kind]'))if(b.textContent!=='청구 내역 저장')b.textContent='청구 내역 저장';
   document.body.dataset.workbenchReady='true';parent.document.body.dataset.layoutPreviewReady='true';
 }
 function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;refresh();});}
 studio.addEventListener('click',ev=>{
   const card=ev.target.closest('[data-contract]');if(card){nativePick.value=card.dataset.contract;nativePick.dispatchEvent(new Event('change',{bubbles:true}));schedule();}
   const filter=ev.target.closest('[data-filter-kind]');if(filter){filterKind=filter.dataset.filterKind;studio.querySelectorAll('[data-filter-kind]').forEach(b=>b.classList.toggle('selected',b===filter));lastListKey='';schedule();}
   const kind=ev.target.closest('[data-choose-kind]');if(kind){document.body.dataset.claimKind=kind.dataset.chooseKind;for(const panel of area.querySelectorAll('[data-kind-panel]'))panel.open=panel.dataset.kindPanel===kind.dataset.chooseKind;schedule();}
 });
 nativePick.addEventListener('change',schedule);
 const observer=new MutationObserver(schedule);observer.observe($('claimKinds'),{childList:true,subtree:true,characterData:true});observer.observe($('partnersArea'),{childList:true,subtree:true});observer.observe(nativePick,{childList:true});observer.observe($('serviceHistory'),{childList:true,subtree:true});
 $('showHistory').onclick=$('showAllHistory').onclick=()=>{tabs.querySelector('[data-panel="data"]').click();};
 $('showDocument').onclick=()=>{area.querySelector('[data-document-kind="'+document.body.dataset.claimKind+'"]')?.click();};
 tabs.querySelector('[data-panel="claim"]').click();
 for(const panel of area.querySelectorAll('[data-kind-panel]'))panel.open=panel.dataset.kindPanel==='기성';
 schedule();
});
})();
