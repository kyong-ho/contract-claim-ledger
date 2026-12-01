'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {createDemo}=require('./demo.cjs');
(async()=>{
 const app=createDemo(),checks=[];await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+app.server.address().port;
 async function login(key){const r=await fetch(origin+'/api/demo/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({key})});return r.headers.get('set-cookie').split(';')[0];}
 const editor=await login('editor1'),viewer=await login('viewerA');
 const rows=await fetch(origin+'/api/demo/bond-cases',{headers:{Cookie:editor}}).then(r=>r.json());
 function test(name,fn){try{fn();checks.push({name,passed:true});}catch(error){checks.push({name,passed:false,error:error.message});}}
 try{
  test('전국 17개 시도 명칭의 가짜 사례 포함',()=>assert.equal(new Set(rows.filter(r=>r.province!=='지역 확인 사례').map(r=>r.province)).size,17));
  test('지역 107건·원래 계약 12건·10억 사례 3건 보존',()=>{assert.equal(rows.length,107);assert.equal(app.records.length,122);});
  test('지역별 대표 시군구 설계·감리 사례 포함',()=>{for(const p of new Set(rows.map(r=>r.province).filter(p=>p!=='지역 확인 사례'))){assert(rows.some(r=>r.province===p&&r.scenario==='시·군·구 설계'));assert(rows.some(r=>r.province===p&&r.kind==='감리'));}});
  const basic=p=>rows.find(r=>r.province===p&&r.scenario==='기본 청구');
  test('기존 경기도 예시 공급가액 기준 결과',()=>assert.equal(basic('경기도').bond,150000));
  test('기존 부산 예시 계약금액 기준 결과',()=>assert.equal(basic('부산광역시').bond,2200000));
  test('기존 충북 예시 만원 단위 결과',()=>{assert.equal(basic('충청북도').bond,250000);assert.equal(basic('충청북도').unit,10000);});
  test('기존 제주 예시 부가세 포함 청구 기준 결과',()=>assert.equal(basic('제주특별자치도').bond,220000));
  test('소액 제외 기준 바로 아래와 경계 구분',()=>{for(const p of ['경기도','충청남도','강원특별자치도','경상남도']){assert.equal(rows.find(r=>r.province===p&&r.scenario==='기준금액 바로 아래').bond,0);assert(rows.find(r=>r.province===p&&r.scenario==='기준금액 경계').bond>0);}});
  test('전체 단위 절사 결과는 해당 단위의 배수',()=>{for(const r of rows.filter(r=>r.scenario==='단위 절사'&&r.bond!==null))assert.equal(r.bond%r.unit,0);});
  test('기준 없는 서울은 0원이 아닌 확인 필요',()=>{assert.equal(basic('서울특별시').bond,null);assert.equal(basic('서울특별시').status,'확인 필요');});
  test('중복 지명·교육기관·공기업·미확정 지역은 확인 필요',()=>{for(const name of ['시·도 없는 중복 지명','교육기관 적용 확인','공기업 적용 확인','지역 정보 없음'])assert.equal(rows.find(r=>r.scenario===name).bond,null);assert.equal(rows.find(r=>r.scenario==='경기도 광주시 구분').resolved,'경기도');});
  const scoped=await fetch(origin+'/api/demo/bond-cases',{headers:{Cookie:viewer}}).then(r=>r.json());
  test('테스트 목록에도 부서 조회 권한 적용',()=>{assert.equal(scoped.length,36);assert(scoped.every(r=>app.store.row(r.id).department_id===app.departments[0].id));});
 }finally{await new Promise(r=>app.server.close(r));app.store.close();}
 const result={date:'2026-11-30',scope:'기존 파일 기준으로 전국 가짜 공채 사례 검사. 최신 조례 검증 아님.',checks,passed:checks.filter(c=>c.passed).length,failed:checks.filter(c=>!c.passed).length};fs.writeFileSync(path.resolve(__dirname,'../docs/전국지역_검사결과.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));process.exitCode=result.failed?1:0;
})().catch(error=>{console.error(error);process.exitCode=1;});
