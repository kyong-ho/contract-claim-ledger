'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createDemo}=require('./demo.cjs'),{createServer}=require('./server.cjs');
(async()=>{
 const app=createDemo(),normal=createServer(),checks=[];
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));await new Promise(r=>normal.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port,normalOrigin='http://127.0.0.1:'+normal.server.address().port;
 async function req(client,method,route,body,headers={},base=origin){const r=await fetch(base+route,{method,headers:{...(body?{'Content-Type':'application/json',Origin:base}:{}),...(client?{Cookie:client.cookie,'X-CSRF-Token':client.csrf}:{}),...headers},body:body?JSON.stringify(body):undefined});return{status:r.status,value:await r.json(),cookie:r.headers.get('set-cookie')};}
 async function login(key){const r=await req(null,'POST','/api/demo/session',{key});assert.equal(r.status,200);return{cookie:r.cookie.split(';')[0],csrf:r.value.csrf,user:r.value.user};}
 const test=async(name,fn)=>{try{await fn();checks.push({name,passed:true});}catch(error){checks.push({name,passed:false,error:error.message});}};
 try{
  await test('체험 저장소는 디스크 파일 없이 실행',()=>assert.equal(app.store.db.prepare('PRAGMA database_list').get().file,''));
  await test('가짜 계약 122건·청구 31건·계산서 31건 연결',()=>{assert.equal(app.records.length,122);assert.equal(app.records.flatMap(r=>r.data.claims).length,31);assert.equal(app.records.flatMap(r=>r.data.invoices).length,31);for(const r of app.records)for(const i of r.data.invoices)assert(r.data.claims.some(c=>c.id===i.claimId));});
  await test('실제 프로그램에는 체험 로그인 경로 없음',async()=>{assert.equal((await req(null,'POST','/api/demo/session',{key:'admin'},{},normalOrigin)).status,404);assert.equal((await req(null,'GET','/api/status',null,{},normalOrigin)).value.demo,null);assert.equal(normal.store.setupRequired(),true);});
  await test('허용된 체험 계정만 선택·다른 출처 거부',async()=>{assert.equal((await req(null,'POST','/api/demo/session',{key:'unknown'})).status,403);assert.equal((await req(null,'POST','/api/demo/session',{key:'admin'},{Origin:'http://other.invalid'})).status,403);});
  let editor,viewer,admin;
  await test('체험 쿠키는 실제 로그인과 별도',async()=>{const r=await req(null,'POST','/api/demo/session',{key:'editor1'});assert(r.cookie.startsWith('contract_demo_session='));assert(r.cookie.includes('HttpOnly')&&r.cookie.includes('SameSite=Strict'));editor=await login('editor1');viewer=await login('viewerA');admin=await login('admin');});
  await test('가짜 조회자는 자기 부서 41건만 조회',async()=>{const r=await req(viewer,'GET','/api/state');assert.equal(r.value.records.length,41);assert(r.value.records.every(r=>r.departmentId===app.departments[0].id));assert.equal((await req(viewer,'GET','/api/contracts/'+app.records[4].id)).status,404);});
  await test('변경 알림 목록도 허용 부서만 반환',async()=>{const r=await req(viewer,'GET','/api/revisions');assert.equal(r.status,200);assert.equal(r.value.length,41);assert(r.value.every(v=>app.records.filter(r=>r.departmentId===app.departments[0].id).some(r=>r.id===v.id)));assert(r.value.every(v=>Object.keys(v).sort().join(',')==='id,version'));assert.equal((await req(null,'GET','/api/revisions')).status,401);});
  const record=app.records[0],draft=JSON.parse(JSON.stringify(record.data));draft.contract.client='가상 수정 확인';
  const changes=[{id:record.id,expectedVersion:record.version,kind:record.kind,departmentId:record.departmentId,data:draft}];
  await test('체험 조회자도 저장 변조 차단',async()=>assert.equal((await req(viewer,'POST','/api/changes',{requestId:crypto.randomUUID(),changes})).status,403));
  await test('체험 관리자는 전체 조회·권한 관리 전용',async()=>{assert.equal((await req(admin,'GET','/api/state')).value.records.length,122);assert.equal((await req(admin,'POST','/api/changes',{requestId:crypto.randomUUID(),changes})).status,403);});
  await test('업무담당 저장은 알림 수정 차수에 반영',async()=>{assert.equal((await req(editor,'POST','/api/changes',{requestId:crypto.randomUUID(),changes})).status,200);assert.equal((await req(viewer,'GET','/api/revisions')).value.find(v=>v.id===record.id).version,record.version+1);});
  await test('실제 로그인 쿠키로 체험 자료를 읽지 못함',async()=>assert.equal((await req({cookie:'session=not-a-demo-token'},'GET','/api/state')).status,401));
  await test('체험 재시작은 초기 가짜 자료로 복원',()=>{const fresh=createDemo();try{assert.equal(fresh.records.length,122);assert(fresh.records.every(r=>r.version===(r.data.contract.demoBillingCase?2+r.data.claims.length*3:1)&&r.data.contract.client!=='가상 수정 확인'));}finally{fresh.store.close();}});
 }finally{await Promise.all([new Promise(r=>app.server.close(r)),new Promise(r=>normal.server.close(r))]);app.store.close();normal.store.close();}
 const result={date:'2026-11-30',scope:'실제 계정 지정 전 가짜 공동 저장 체험·분리·변경 알림 권한 검사',checks,passed:checks.filter(c=>c.passed).length,failed:checks.filter(c=>!c.passed).length};
 fs.writeFileSync(path.resolve(__dirname,'../docs/가짜공유체험_검사결과.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));process.exitCode=result.failed?1:0;
})().catch(error=>{console.error(error);process.exitCode=1;});
