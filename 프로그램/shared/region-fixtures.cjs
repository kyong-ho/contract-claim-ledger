'use strict';
// 기존 파일의 기준을 시험하는 가짜 사례다. 최신 조례·행정구역을 새로 확인한 자료가 아니다.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const box={window:{}};vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../contract-workspace.js'),'utf8'),box);
const script=[...box.window.ContractWorkspaceHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].find(m=>m[1].includes('root.ContractRegion=api'));
if(!script)throw Error('기존 지역 기준 모듈을 찾지 못했습니다.');
const context={module:{exports:{}}};vm.runInNewContext(script[1],context);const region=context.module.exports;
const provinces=['서울특별시','부산광역시','대구광역시','인천광역시','광주광역시','대전광역시','울산광역시','세종특별자치시','경기도','강원특별자치도','충청북도','충청남도','전북특별자치도','전라남도','경상북도','경상남도','제주특별자치도'];
function describe(contract,rate=10){
 const resolved=region.resolve(contract),rule=region.ruleFor(contract),claim=Math.trunc(contract.amount*rate/100);
 let bond=null,excluded=false;
 if(rule){const gross=BigInt(contract.amount),minBase=rule.minBase==='supply'?gross*10n/11n:gross;excluded=minBase<BigInt(rule.minContract);const c=BigInt(claim),base=rule.calculationBase==='contract'?(claim?gross:0n):rule.calculationBase==='claim'?c:c*10n/11n;bond=excluded?0:Number(base*BigInt(rule.rateBps)/10000n/BigInt(rule.unit)*BigInt(rule.unit));}
 return{province:contract.demoCase.province,municipality:contract.demoCase.municipality||'',scenario:contract.demoCase.scenario,rate,claim,amount:contract.amount,regionInput:contract.region,client:contract.client,resolved:resolved.province||'확인 필요',basis:region.describe(contract),bond,status:bond===null?'확인 필요':excluded?'소액 제외':'계산 가능',unit:rule?.unit||null};
}
function cases(){const out=[];
 for(const province of provinces){
  const r=region.regions.find(r=>r.aliases.includes(province));let cities=Array.from(r?.municipalities||[]);
  if(province==='광주광역시')cities=cities.filter(c=>c.endsWith('구'));
  if(province==='전라남도')cities=cities.filter(c=>!c.endsWith('구'));
  const rule=region.ruleFor({region:province}),threshold=rule?.minContract?(rule.minBase==='supply'?Math.ceil(rule.minContract*11/10):rule.minContract):null;
  const push=(scenario,amount,municipality='',kind='설계',rate=10)=>out.push({province,municipality,scenario,amount,region:province,client:'가상 '+province+(municipality?' '+municipality:'')+' 발주처',kind,rate});
  push('기본 청구',110000000);
  push('시·군·구 설계',33000000,cities[0]||'');push('시·군·구 감리',55000000,cities[1]||cities[0]||'','감리');
  push(threshold?'기준금액 바로 아래':'소액 청구',threshold?threshold-1:19999999);
  push(threshold?'기준금액 경계':'소액 추가',threshold||20000000);
  push('단위 절사',110012340,'','설계',13.7);
 }
 out.push({province:'지역 확인 사례',municipality:'중구',scenario:'시·도 없는 중복 지명',region:'',client:'가상 중구 발주처',amount:110000000,kind:'설계',rate:10},
 {province:'지역 확인 사례',municipality:'광주시',scenario:'경기도 광주시 구분',region:'',client:'가상 경기도 광주시 발주처',amount:110000000,kind:'설계',rate:10},
 {province:'지역 확인 사례',municipality:'',scenario:'교육기관 적용 확인',region:'대전광역시',client:'가상 대전광역시 교육청',amount:110000000,kind:'설계',rate:10},
 {province:'지역 확인 사례',municipality:'',scenario:'공기업 적용 확인',region:'경기도',client:'가상 한국수자원공사',amount:110000000,kind:'설계',rate:10},
 {province:'지역 확인 사례',municipality:'',scenario:'지역 정보 없음',region:'',client:'가상 지역미정 발주처',amount:110000000,kind:'설계',rate:10});
 return out;
}
module.exports={cases,describe,provinces};
