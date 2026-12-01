
const cp=require('node:child_process');
let demoTestApp;
const args=['--headless','--incognito','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--remote-debugging-port=0','--user-data-dir='+process.cwd()+'/.preview-browser','--window-size=1600,1080','about:blank'];
const browser=cp.spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args,{stdio:['ignore','ignore','pipe'],windowsHide:true});
(async()=>{
 let output='',timer;const address=await new Promise((resolve,reject)=>{timer=setTimeout(()=>reject(Error('브라우저 연결 시간 초과: '+output.slice(-600))),15000);browser.stderr.on('data',c=>{output+=c.toString();const m=output.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(timer);resolve(m[1]);}});browser.on('error',reject);});
 const ws=new WebSocket(address);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const pending=new Map();ws.onmessage=event=>{const msg=JSON.parse(event.data);if(msg.id&&pending.has(msg.id)){const p=pending.get(msg.id);pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});


 demoTestApp=require('./demo.cjs').createDemo();await new Promise(r=>demoTestApp.server.listen(0,'127.0.0.1',r));
 const fs=require('node:fs'),checks={},origin='http://127.0.0.1:'+demoTestApp.server.address().port;
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const ev=async(sid,expression)=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sid);if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 async function wait(sid,exp){for(let n=0;n<180;n++){if(await ev(sid,exp))return;await pause(100);}throw Error('화면 대기 실패: '+exp);}
 async function page(){const context=await call('Target.createBrowserContext'),target=await call('Target.createTarget',{url:'about:blank',browserContextId:context.browserContextId}),a=await call('Target.attachToTarget',{targetId:target.targetId,flatten:true}),sid=a.sessionId;await call('Emulation.setDeviceMetricsOverride',{width:1600,height:1080,deviceScaleFactor:1,mobile:false},sid);await call('Page.enable',{},sid);await call('Page.navigate',{url:origin},sid);await wait(sid,'document.querySelectorAll("[data-demo-key]").length===5');return sid;}
 async function choose(key){const sid=await page();await ev(sid,'document.querySelector("[data-demo-key='+key+']").click();true');await wait(sid,key==='admin'?'!!document.getElementById("departmentForm")':'document.getElementById("contractWorkspace")?.contentDocument?.body?.dataset.workbenchReady==="true"');return sid;}
 async function select(sid,id){await ev(sid,'(()=>{const d=document.getElementById("contractWorkspace").contentDocument,p=d.getElementById("servicePick");p.value='+JSON.stringify(id)+';p.dispatchEvent(new d.defaultView.Event("change",{bubbles:true}));return true;})()');await pause(100);}
 async function edit(sid,amount){await ev(sid,'(()=>{const d=document.getElementById("contractWorkspace").contentDocument;d.querySelector(".shelf-settings").open=true;d.getElementById("contractAmountEdit").value='+JSON.stringify(String(amount))+';d.getElementById("contractAmountEdit").dispatchEvent(new d.defaultView.Event("input",{bubbles:true}));d.getElementById("saveContractAmount").click();return true;})()');await pause(300);}
 const entry=await page();
 checks.oneClickEntryWithoutRegistration=await ev(entry,'document.getElementById("authForm").hidden&&!document.getElementById("demoBanner")&&document.querySelectorAll("[data-demo-key]").length===5&&!document.body.innerText.includes("추천 스킬")');
 const a=await choose('editor1'),b=await choose('editor2'),viewer=await choose('viewerA'),admin=await choose('admin');
 checks.fullDummyDataset=await ev(a,'ContractDemoBridge.load().snapshot.contracts.length===122&&ContractDemoBridge.load().snapshot.claims.length===31');
 checks.viewerDepartmentOnly=await ev(viewer,'(()=>{const a=ContractDemoBridge.load().snapshot.contracts;return a.length===40&&a.every(c=>c.department==="가짜 설계부서 A");})()');
 checks.viewerEditDisabled=await ev(viewer,'!document.querySelector("[data-new-contract]")&&[...document.getElementById("contractWorkspace").contentDocument.querySelectorAll("[data-save-kind]")].every(b=>b.disabled)');
 checks.adminSettingsAvailable=await ev(admin,'!!document.getElementById("userForm")&&!!document.getElementById("numberingForm")&&!document.querySelector("[data-new-contract]")');
 const first=await ev(a,'ContractDemoBridge.load().snapshot.contracts.find(c=>c.service_name==="가짜 푸른길 문화센터 · 설계")'),second=await ev(a,'ContractDemoBridge.load().snapshot.contracts.find(c=>c.service_name==="가짜 새봄 체육관 · 설계")');
 await select(a,first.id);await select(b,first.id);await edit(a,125000000);await wait(a,'fetch("/api/contracts/'+first.id+'").then(r=>r.json()).then(r=>r.version===2)');
 await edit(b,130000000);await wait(b,'document.getElementById("conflictDialog").open');
 checks.concurrentDraftRetained=await ev(b,'document.getElementById("conflictFields").textContent.includes("125,000,000")&&document.getElementById("conflictFields").textContent.includes("130,000,000")');
 await ev(b,'document.querySelector("#conflictFields input[value=draft]").checked=true;document.getElementById("resolveConflict").click();true');await wait(b,'!document.getElementById("conflictDialog").open&&document.getElementById("contractWorkspace")?.contentDocument?.body?.dataset.workbenchReady==="true"');
 checks.conflictResolutionSaved=await ev(b,'fetch("/api/contracts/'+first.id+'").then(r=>r.json()).then(r=>r.version===3&&r.data.contract.amount===130000000)');
 await select(a,second.id);await edit(a,145000000);await wait(a,'fetch("/api/contracts/'+second.id+'").then(r=>r.json()).then(r=>r.version===2)');
 await call('Page.bringToFront',{},viewer);await wait(viewer,'!document.getElementById("updateHint").hidden');
 checks.otherUserChangeNotifiesWithoutOverwrite=await ev(viewer,'ContractDemoBridge.load().snapshot.contracts.find(c=>c.id==='+JSON.stringify(second.id)+').amount===140000000');
 await ev(viewer,'document.getElementById("refreshData").click();true');await wait(viewer,'ContractDemoBridge.load().snapshot.contracts.find(c=>c.id==='+JSON.stringify(second.id)+').amount===145000000&&document.getElementById("updateHint").hidden');
 checks.refreshLoadsLatest=true;
 // 저장하지 않은 입력을 버리지 않도록 확인창에서 취소한다.
 await select(b,first.id);await ev(b,'(()=>{const d=document.getElementById("contractWorkspace").contentDocument,e=d.getElementById("claim-rate-기성");e.value="17";e.dispatchEvent(new d.defaultView.Event("input",{bubbles:true}));return true;})()');
 const promise=call('Runtime.evaluate',{expression:'document.getElementById("refreshData").click();true',returnByValue:true},b);await pause(200);await call('Page.handleJavaScriptDialog',{accept:false},b);await promise;
 checks.unsavedDraftRefreshCancelPreserved=await ev(b,'document.getElementById("contractWorkspace").contentDocument.getElementById("claim-rate-기성").value==="17"');
 await ev(a,'document.querySelector("[data-new-contract]").click();(()=>{const f=document.getElementById("entryForm");f.elements.name.value="가짜 화면 신규 계약";f.elements.amount.value="80000000";f.elements.departmentId.value='+JSON.stringify((await ev(a,'fetch("/api/state").then(r=>r.json()).then(s=>s.departments.find(d=>d.name==="가짜 설계부서 A").id)')))+';f.requestSubmit();return true;})()');
 await wait(a,'!document.getElementById("entryDialog").open&&ContractDemoBridge.load().snapshot.contracts.some(c=>c.service_name==="가짜 화면 신규 계약")');
 checks.newContractAutomaticNumber=await ev(a,'ContractDemoBridge.load().snapshot.contracts.find(c=>c.service_name==="가짜 화면 신규 계약").contract_code.startsWith("설-")');
 await ev(a,'document.querySelector("[data-nav=invoices]").click();true');
 checks.invoiceLedgerConnected=await ev(a,'document.querySelectorAll("#liveMain tbody tr").length===24&&!document.getElementById("liveMain").innerText.includes("미수금")');

 await ev(a,'document.querySelector("[data-nav=bondTests]").click();true');await wait(a,'document.querySelectorAll("#bondCaseRows tr").length===107');
 checks.nationalBondCasesShown=await ev(a,'document.querySelectorAll("#bondProvince option").length===19');
 await ev(a,'document.getElementById("bondProvince").value="경기도";document.getElementById("bondProvince").dispatchEvent(new Event("change",{bubbles:true}));document.getElementById("bondStatus").value="소액 제외";document.getElementById("bondStatus").dispatchEvent(new Event("change",{bubbles:true}));true');
 checks.provinceAndStatusFilter=await ev(a,'document.querySelectorAll("#bondCaseRows tr").length===1&&document.getElementById("bondCaseRows").textContent.includes("기준금액 바로 아래")');
 await ev(a,'document.getElementById("bondProvince").value="";document.getElementById("bondStatus").value="";document.getElementById("bondProvince").dispatchEvent(new Event("change",{bubbles:true}));true');
 await call('Page.bringToFront',{},a);const regionalShot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},a);fs.writeFileSync('docs/전국공채_테스트화면.png',Buffer.from(regionalShot.data,'base64'));
 const bondCases=await ev(a,'fetch("/api/demo/bond-cases").then(r=>r.json())');
 const selectedCases=bondCases.filter(r=>r.scenario==='기본 청구'||r.province==='지역 확인 사례'||r.province==='경기도'&&['기준금액 바로 아래','기준금액 경계','단위 절사'].includes(r.scenario)||r.province==='충청북도'&&r.scenario==='단위 절사');
 let matched=0;for(const row of selectedCases){
   await ev(a,'document.querySelector("[data-nav=bondTests]").click();true');await wait(a,'!!document.getElementById("bondCaseRows")');
   await ev(a,'document.querySelector(\"[data-bond-open=\\\"'+row.id+'\\\"]\").click();true');
   await wait(a,'document.getElementById("contractWorkspace")?.contentDocument?.getElementById("servicePick")?.value==='+JSON.stringify(row.id));
   await pause(100);
   const shown=await ev(a,'(()=>{const d=document.getElementById("contractWorkspace").contentDocument,p=d.querySelector("[data-kind-panel=기성]"),m=[...p.querySelectorAll(".metric")].find(m=>m.querySelector("span").textContent==="채권 예상액");return {bond:m.querySelector("strong").textContent,rate:d.getElementById("claim-rate-기성").value};})()');
   const expected=row.bond===null?'확인 필요':row.bond.toLocaleString('ko-KR')+'원';if(shown.bond!==expected||Number(shown.rate)!==row.rate)throw Error('공채 화면 불일치 '+JSON.stringify({row,shown,expected}));matched++;
 }
 checks.regionCaseOpensCorrectCalculation=matched===selectedCases.length&&matched>=26;
 await ev(a,'document.querySelector("[data-nav=contracts]").click();true');await wait(a,'document.getElementById("contractWorkspace")?.contentDocument?.body?.dataset.workbenchReady==="true"');await select(a,first.id);await pause(500);
 await call('Page.bringToFront',{},a);const screenshot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},a);fs.writeFileSync('docs/가짜공유체험_화면.png',Buffer.from(screenshot.data,'base64'));
 const result={date:'2026-11-27',scope:'계정 등록 없는 가짜 자료 체험의 실제 브라우저 조작',checks,passed:Object.values(checks).filter(Boolean).length,failed:Object.values(checks).filter(v=>!v).length};fs.writeFileSync('docs/가짜공유체험_브라우저검사.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));process.exitCode=result.failed?1:0;await call('Browser.close');ws.close();await new Promise(r=>demoTestApp.server.close(r));demoTestApp.store.close();
})().catch(error=>{console.error(error.stack||String(error));browser.kill();if(demoTestApp){demoTestApp.server.closeAllConnections();demoTestApp.server.close();demoTestApp.store.close();}process.exitCode=1;});