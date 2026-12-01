'use strict';
// 실제 자료와 분리한 10억 원 용역 체험 자료. 비율은 JSON에 한 번 추첨해 보관한다.
const crypto=require('node:crypto'),config=require('./claim-scenarios.json'),regions=require('./region-fixtures.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
function idFor(seed,label){const h=crypto.createHash('sha256').update(seed+':'+label).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32);}
function allocate(total,rates){let used=0;return rates.map((rate,i)=>{const value=i===rates.length-1?total-used:Math.trunc(total*rate/100);used+=value;return value;});}
function estimate(contract,amount,companyAmount=contract.amount){return regions.describe({...contract,amount:companyAmount,demoCase:{province:contract.region}},amount/companyAmount*100).bond;}
function build(){
 if(config.fakeOnly!==true)throw Error('가짜 사례 표시가 필요합니다.');
 return config.cases.map((definition,index)=>{
  const id=definition.id,amount=config.contractAmount,rates=definition.shares;
  const contract={id,projectId:idFor(id,'project'),serviceKind:'설계',service_name:'가짜 10억 · '+String(index+1).padStart(2,'0')+' '+definition.label,client:'가상 10억 시험 발주처 '+(index+1),externalNumber:'가짜-10억-'+definition.key,management_no:'가짜-10억-'+definition.key,contract_code:'',contract_seq:'1',region:definition.region,amount,advance:0,ownShareAmount:amount*rates[0]/100,jointRate:rates[0],collectionRate:0,partners:rates.map((rate,i)=>({name:['가상 주관사','가상 협력사 A','가상 협력사 B'][i],rate,shareAmount:amount*rate/100})),demoBillingCase:{key:definition.key,label:definition.label,advanceRate:definition.advanceRate,progressRates:definition.progressRates,complete:false}};
  Object.assign(contract,require('./ledger-fixtures.cjs').fields(119+index));
  const stages=[{kind:'선금',rate:definition.advanceRate,claimDate:'2026-05-12',paymentDate:'2026-05-19'}];
  definition.progressRates.forEach((rate,i)=>stages.push({kind:'기성',rate,claimDate:['2026-08-11','2026-09-15'][i],paymentDate:['2026-08-18','2026-09-22'][i]}));
  if(definition.key==='completion')stages.push({kind:'준공',rate:100-definition.progressRates.reduce((s,n)=>s+n,0),claimDate:'2026-11-17',paymentDate:'2026-11-24'});
  const events=[],state={contract,claims:[],invoices:[]};events.push({label:'계약 등록',data:copy(state)});
  let cash=0,settled=0;const advanceAmount=amount*definition.advanceRate/100;
  for(const [position,stage]of stages.entries()){
   const gross=amount*stage.rate/100,settlement=stage.kind==='선금'?0:stage.kind==='준공'?advanceAmount-settled:Math.trunc(advanceAmount*stage.rate/100),net=gross-settlement;
   settled+=settlement;
   const grossParts=allocate(gross,rates),cashParts=allocate(net,rates),number=stages.slice(0,position+1).filter(s=>s.kind===stage.kind).length;
   const claim={id:idFor(id,'claim-'+position),contractId:id,kind:stage.kind,number,userCreated:true,rate:stage.rate,amount:gross,settlement,expectedPayment:net,payment:0,claimDate:stage.claimDate,date:stage.claimDate,paymentDate:'',balance:amount-cash,bond:estimate(contract,gross),partnerClaims:contract.partners.map((p,i)=>({name:p.name,shareRate:p.rate,shareAmount:p.shareAmount,claimAmount:grossParts[i],paymentAmount:0,bondAmount:estimate(contract,grossParts[i],p.shareAmount)}))};
   state.claims.push(claim);events.push({label:stage.kind+' '+number+'회 청구',data:copy(state)});
   const invoice={id:idFor(id,'invoice-'+position),claimId:claim.id,amount:net,paid:0,issued:stage.claimDate,due:stage.paymentDate};state.invoices.push(invoice);events.push({label:stage.kind+' '+number+'회 계산서 기록',data:copy(state)});
   cash+=net;claim.payment=net;claim.paymentDate=stage.paymentDate;claim.balance=amount-cash;claim.partnerClaims.forEach((p,i)=>p.paymentAmount=cashParts[i]);invoice.paid=net;invoice.paidAt=stage.paymentDate;state.contract.collectionRate=cash/amount;
   if(position===stages.length-1){state.contract.demoBillingCase.complete=true;const assignmentAmount=[200000000,300000000,150000000][index],billed=[20000000,80000000,120000000][index],paid=[10000000,40000000,120000000][index],billDate=['2026-05-20','2026-08-19','2026-11-25'][index],paidDate=['2026-05-22','2026-08-21','2026-11-27'][index];state.contract.assignments=[{id:idFor(id,'assignment'),name:['가짜 기초조사 분장','가짜 자료정리 분장','가짜 성과정리 분장'][index],company:'가짜 분장회사 '+['A','B','C'][index],amount:assignmentAmount,memo:'원용역 수금률과 연동하는 가짜 분장 예시 · 금액은 부가세 포함',bills:[{id:idFor(id,'assignment-bill'),date:billDate,amount:billed,payments:[{id:idFor(id,'assignment-payment'),date:paidDate,amount:paid}]}]}];}
   events.push({label:stage.kind+' '+number+'회 수금',data:copy(state)});
  }
  return{id,departmentIndex:index,definition,events,data:copy(state),filename:'가짜_10억_'+definition.key+'_연결내역.txt'};
 });
}
function numbered(data,row){const value=copy(data);if(row){value.contract.contract_code=row.number;value.contract.number=row.number;}return value;}
function documentFor(sample,row){const c=row.data.contract,lines=['가짜 자료 · 시험용 연결 내역 (실제 발급·입금 증빙 아님)',c.service_name,'관리 계약번호: '+row.number,'계약금액: '+c.amount.toLocaleString('ko-KR')+'원','조회 부서: '+c.department,'지역: '+c.region,''];for(const claim of row.data.claims){const invoice=row.data.invoices.find(i=>i.claimId===claim.id);lines.push(claim.kind+' '+claim.number+'회 / '+claim.rate+'%','청구: '+claim.amount+'원 · 선금 정산: '+claim.settlement+'원 · 실입금: '+claim.payment+'원','청구일: '+claim.claimDate+' · 입금일: '+claim.paymentDate+' · 잔액: '+claim.balance+'원','공채 시험액: '+claim.bond+'원','계산서 연결: '+invoice.id+' · 금액/입금액: '+invoice.amount+'/'+invoice.paid+'원');for(const p of claim.partnerClaims)lines.push('  '+p.name+' '+p.shareRate+'% · 청구 '+p.claimAmount+'원 · 입금 '+p.paymentAmount+'원 · 공채 '+p.bondAmount+'원');lines.push('');}for(const a of c.assignments||[]){const t=require('./assignment-model.js').calculate(row.data,a);lines.push('연결 분장: '+a.name+' / '+a.company,'분장 계약금액: '+a.amount+'원 · 발주처 수금률: '+(t.rate*100)+'%','누적 분장 청구: '+t.billed+'원 · 분장 수금: '+t.paid+'원 · 추가 청구 가능: '+t.available+'원');}lines.push('공채는 기존 프로그램의 가짜 시험 기준이며 최신 조례를 새로 확인한 자료가 아닙니다.');return Buffer.from('\ufeff'+lines.join('\r\n'),'utf8');}
function seed(store,user,departments){return build().map(sample=>{let row;for(const [i,event]of sample.events.entries())row=store.apply(user,{requestId:sample.id+'-event-'+i,changes:[{id:sample.id,expectedVersion:row?.version||0,kind:'설계',departmentId:departments[sample.departmentIndex].id,data:numbered(event.data,row)}]}).saved[0];store.addAttachment(user,row.id,{filename:sample.filename,expectedVersion:row.version,requestId:sample.id+'-attachment'},documentFor(sample,row));return store.read(user,row.id);});}
module.exports={build,seed,numbered,documentFor};
