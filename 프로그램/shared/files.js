'use strict';
window.createFileWorkspace=({api,isDemo,records,canEdit,toast,onVersion,onDenied})=>{
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const size=n=>n>=1024*1024?(n/1024/1024).toFixed(1)+'MB':Math.max(1,Math.ceil(n/1024))+'KB';
 let mount=null,contractId='',stamp=0,busy=false,jobs=[],importing=false;
 const record=id=>records().find(r=>r.id===id);
 function showError(message){const node=mount?.querySelector('[data-file-error]');if(node)node.textContent=message;else toast(message);}
 function paintJobs(){if(!mount)return;const node=mount.querySelector('[data-file-jobs]');node.innerHTML=jobs.map(j=>'<div class="file-job"><span>'+esc(j.file.name)+'</span><small>'+esc(j.status||'대기')+'</small></div>').join('');mount.querySelector('[data-file-retry]').hidden=!jobs.length||busy;mount.querySelector('[data-file-cancel]').hidden=!jobs.length||busy;mount.querySelector('[data-file-picker]').disabled=busy||!canEdit();}
 async function list(){if(!mount||!contractId)return;const current=++stamp,id=contractId,host=mount;try{const rows=await api('/api/contracts/'+encodeURIComponent(id)+'/attachments');if(stamp!==current||mount!==host)return;const body=host.querySelector('[data-file-list]');body.innerHTML=rows.length?'<table><thead><tr><th>파일 이름</th><th>크기</th><th>저장한 사람</th><th>저장 시각</th><th></th></tr></thead><tbody>'+rows.map(f=>'<tr><td>'+esc(f.filename)+'</td><td>'+size(f.size)+'</td><td>'+esc(f.actorName)+'</td><td>'+esc(new Date(f.createdAt).toLocaleString('ko-KR'))+'</td><td><a class="button small" href="/api/attachments/'+encodeURIComponent(f.id)+'" download>내려받기</a></td></tr>').join('')+'</tbody></table>':'<div class="empty">아직 첨부파일이 없습니다.</div>';}catch(error){showError(error.message);}}
 async function upload(){
  if(busy||!jobs.length)return;if(!canEdit())return showError('수정 권한이 있는 계정만 첨부할 수 있습니다.');busy=true;showError('');paintJobs();
  try{for(const job of [...jobs]){
   const r=record(job.recordId);if(!r)throw Error('선택한 계약을 다시 확인하세요.');
   if(job.expectedVersion===undefined)job.expectedVersion=r.version;else if(job.status==='다른 변경 확인 필요'&&r.version!==job.expectedVersion){job.expectedVersion=r.version;job.requestId=crypto.randomUUID();}
   job.status='저장 중';paintJobs();
   const result=await api('/api/contracts/'+encodeURIComponent(r.id)+'/attachments',{method:'POST',raw:await job.file.arrayBuffer(),headers:{'X-File-Name':encodeURIComponent(job.file.name),'X-Record-Version':String(job.expectedVersion),'X-Request-Id':job.requestId}});
   onVersion(r.id,job.expectedVersion,result.recordVersion);jobs=jobs.filter(j=>j!==job);paintJobs();
  }await list();toast('첨부파일을 저장했습니다.');}
  catch(error){const job=jobs[0];if(job)job.status=error.status===409?'다른 변경 확인 필요':'저장되지 않음 / 재시도 가능';showError(error.message);if(error.status===401||error.status===403)await onDenied();}
  finally{busy=false;paintJobs();}
 }
 async function addFiles(fileList,id){
  if(!canEdit())return showError('수정 권한이 있는 계정만 첨부할 수 있습니다.');
  if(jobs.length||busy)return showError('앞서 선택한 파일의 저장 결과를 먼저 확인하거나 선택을 취소하세요.');
  const list=Array.from(fileList||[]);if(!list.length)return;if(!id)return showError('파일을 연결할 계약을 먼저 선택하세요.');
  if(list.some(f=>!f.size||f.size>20*1024*1024))return showError('빈 파일은 저장할 수 없으며 파일 하나는 20MB까지입니다.');
  if(list.some(f=>! /\.(pdf|hwp|hwpx|doc|docx|xls|xlsx|csv|png|jpe?g|txt)$/i.test(f.name)))return showError('PDF·한글·문서·엑셀·CSV·사진·텍스트 파일을 선택하세요.');
  jobs=list.map(file=>({file,recordId:id,requestId:crypto.randomUUID(),status:'대기'}));await upload();
 }
 function bindDrop(zone,callback){
  zone.addEventListener('dragover',event=>{if(!Array.from(event.dataTransfer?.types||[]).includes('Files'))return;event.preventDefault();event.stopPropagation();zone.classList.add('drag-over');event.dataTransfer.dropEffect='copy';});
  zone.addEventListener('dragleave',event=>{if(!zone.contains(event.relatedTarget))zone.classList.remove('drag-over');});
  zone.addEventListener('drop',event=>{event.preventDefault();event.stopPropagation();zone.classList.remove('drag-over');callback(event.dataTransfer.files);});
 }
 function render(host,preferred){
  mount=host;const rows=records();contractId=rows.some(r=>r.id===preferred)?preferred:rows.some(r=>r.id===contractId)?contractId:rows[0]?.id||'';
  host.innerHTML='<div class="file-workspace"><p class="live-panel-note">선택한 계약에 파일을 저장합니다.</p><label class="file-contract-label">첨부할 계약<select data-file-contract>'+rows.map(r=>'<option value="'+esc(r.id)+'" '+(r.id===contractId?'selected':'')+'>'+esc(r.number+' · '+r.data.contract.service_name)+'</option>').join('')+'</select></label>'+(canEdit()?'<div class="file-drop-zone" data-attachment-drop role="button" tabindex="0"><span class="file-drop-symbol">＋</span><strong>파일을 이곳에 끌어놓으세요</strong><span>또는 눌러서 파일 선택 · 파일당 20MB</span><small>PDF · 한글 · 문서 · 엑셀 · CSV · 사진 · 텍스트</small></div>':'<div class="scope-note">조회 전용 계정입니다. 첨부파일을 확인하고 내려받을 수 있습니다.</div>')+'<input data-file-picker type="file" multiple hidden accept=".pdf,.hwp,.hwpx,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.txt"><p class="error" data-file-error role="alert"></p><div data-file-jobs></div><div class="file-job-actions"><button type="button" class="button" data-file-retry hidden>같은 파일 다시 저장</button><button type="button" class="button" data-file-cancel hidden>선택 취소</button></div><div class="file-list" data-file-list></div></div>';
  host.querySelector('.live-panel-note').textContent=isDemo()?'선택한 계약에 첨부합니다. 체험 중 저장한 파일은 프로그램을 종료하면 초기화됩니다.':'선택한 계약에 파일을 저장합니다.';host.querySelector('.file-contract-label').firstChild.textContent='첨부할 계약';
  host.querySelector('[data-file-contract]').addEventListener('change',event=>{if(busy||jobs.length){event.target.value=contractId;return showError('선택한 파일의 저장 결과를 먼저 확인하세요.');}contractId=event.target.value;showError('');list();});
  const picker=host.querySelector('[data-file-picker]'),zone=host.querySelector('[data-attachment-drop]');
  picker.onchange=()=>{addFiles(picker.files,contractId);picker.value='';};
  if(zone){zone.onclick=()=>{if(!busy)picker.click();};zone.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();zone.click();}};bindDrop(zone,files=>addFiles(files,contractId));}
  host.querySelector('[data-file-retry]').onclick=upload;host.querySelector('[data-file-cancel]').onclick=()=>{if(!busy){jobs=[];showError('선택한 파일을 취소했습니다. 이미 저장된 파일은 유지됩니다.');paintJobs();}};
  paintJobs();list();
 }
 function openDialog(id,files){const dialog=document.getElementById('filesDialog');render(document.getElementById('filesDialogBody'),id);if(!dialog.open)dialog.showModal();if(files?.length)addFiles(files,id);}
 async function importFile(file,frame){
  if(!canEdit())return toast('수정 권한이 있는 계정만 자료를 가져올 수 있습니다.');if(importing)return toast('앞서 선택한 엑셀을 읽는 중입니다.');
  if(!file||! /\.(csv|xlsx|xls)$/i.test(file.name))return toast('엑셀 XLSX 또는 CSV 파일을 끌어놓으세요.');
  if(file.size>20*1024*1024)return toast('가져올 파일은 20MB까지입니다.');
  importing=true;const d=frame.contentDocument,w=d.defaultView,status=d.getElementById('importStatus');
  try{
   let value=file;if(! /\.csv$/i.test(file.name)){
    status.textContent='엑셀 자료를 읽는 중입니다…';const result=await api('/api/import/preview',{method:'POST',raw:await file.arrayBuffer(),headers:{'X-File-Name':encodeURIComponent(file.name)}});
    value=new w.File(['\ufeff'+result.csv],file.name.replace(/\.xlsx?$/i,'.csv'),{type:'text/csv;charset=utf-8'});if(result.warning)toast(result.warning);
   }
   const transfer=new w.DataTransfer();transfer.items.add(value);const picker=d.getElementById('csvFile');picker.files=transfer.files;picker.dispatchEvent(new w.Event('change',{bubbles:true}));
   toast('자료 미리보기를 확인한 뒤 가져오기 버튼을 누르세요.');
  }catch(error){status.textContent=error.message;status.className='status error';toast(error.message);if(error.status===401||error.status===403)await onDenied();}
  finally{importing=false;}
 }
 function mountFrame(frame){
  const d=frame.contentDocument;if(!d?.body)return;
  const hint=d.querySelector('#import .hint');if(hint)hint.textContent='엑셀 XLSX·CSV 파일을 선택하거나 아래 영역에 끌어놓으세요. 엑셀은 첫 시트를 읽습니다. 미리보기를 확인한 뒤 자료 가져오기를 누르면 반영합니다.';
  const getId=()=>d.getElementById('servicePick').value;
  d.addEventListener('dragover',event=>{if(Array.from(event.dataTransfer?.types||[]).includes('Files'))event.preventDefault();});
  d.addEventListener('drop',event=>{if(Array.from(event.dataTransfer?.types||[]).includes('Files')){event.preventDefault();toast('자료 가져오기 또는 첨부파일 영역에 놓아 주세요.');}});
  if(canEdit()){
   const picker=d.getElementById('csvFile');picker.accept='.csv,.xlsx,.xls';picker.addEventListener('change',event=>{const file=picker.files[0];if(file&&! /\.csv$/i.test(file.name)){event.stopImmediatePropagation();importFile(file,frame);}},true);
   const zone=d.createElement('div');zone.className='file-import-drop';zone.setAttribute('role','button');zone.tabIndex=0;zone.innerHTML='<strong>엑셀·CSV 파일을 이곳에 끌어놓으세요</strong><span>또는 눌러서 선택 · 엑셀 첫 시트의 자료를 미리 확인합니다</span>';picker.closest('.row').insertAdjacentElement('afterend',zone);zone.onclick=()=>picker.click();zone.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();picker.click();}};
   bindDrop(zone,files=>{if(files.length!==1)return toast('가져올 대장 파일은 한 번에 하나씩 놓아 주세요.');importFile(files[0],frame);});
  }
  const button=d.createElement('button');button.type='button';button.className='quiet-button';button.textContent='첨부파일';button.onclick=()=>openDialog(getId());d.querySelector('.heading-actions')?.prepend(button);
  const box=d.createElement('section');box.className='attachment-mini';box.innerHTML='<h2>첨부파일</h2><button type="button">파일 보기'+(canEdit()?' / 추가':'')+'</button>'+(canEdit()?'<p>계약서·계산서 파일을 이곳에 끌어놓으세요.</p>':'');box.querySelector('button').onclick=()=>openDialog(getId());
  if(canEdit())bindDrop(box,files=>{if(!getId())return toast('계약을 먼저 선택하세요.');openDialog(getId(),files);});d.querySelector('.insight-stack .preview-note')?.before(box);
 }
 document.addEventListener('dragover',event=>{if(Array.from(event.dataTransfer?.types||[]).includes('Files'))event.preventDefault();});
 document.addEventListener('drop',event=>{if(Array.from(event.dataTransfer?.types||[]).includes('Files')){event.preventDefault();toast('첨부파일 또는 자료 가져오기 영역에 파일을 놓아 주세요.');}});
 return{render,openDialog,mountFrame,hasPending:()=>busy||jobs.length>0,reset(){if(!busy){jobs=[];mount=null;stamp++;}}};
};
