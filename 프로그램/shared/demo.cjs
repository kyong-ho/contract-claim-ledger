'use strict';
// 사용자 체험 전용. 실제 저장소를 열지 않으며 종료하면 가짜 기록 전체가 사라진다.
const crypto=require('node:crypto');
const {Store}=require('./store.cjs'),{createServer}=require('./server.cjs');
const regionFixtures=require('./region-fixtures.cjs');
const claimScenarios=require('./claim-scenarios.cjs'),ledgerFixtures=require('./ledger-fixtures.cjs');
function createDemo(){
 const setupToken=crypto.randomUUID(),password=crypto.randomUUID()+'Demo9!';
 const store=new Store(':memory:',{setupToken});
 const admin=store.setup({setupToken,username:'demo_admin',displayName:'가짜 관리자',password}).user;
 const departments=['가짜 설계부서 A','가짜 설계부서 B','가짜 설계부서 C'].map(name=>store.addDepartment(admin,name));
 const accounts=[{key:'admin',userId:admin.id,label:'가짜 관리자',description:'전체 조회 · 계정·권한 설정 체험'}];
 function account(key,label,role,allowed=[]){const invite=store.createUser(admin,{username:'demo_'+key.toLowerCase(),displayName:label,role,departmentId:null,allowedDepartmentIds:allowed});const user=store.activate(invite.activationToken,password).user;accounts.push({key,userId:user.id,label,description:role==='editor_all'?'모든 부서의 자료 조회·수정':departments.filter(d=>allowed.includes(d.id)).map(d=>d.name).join(', ')+' 자료만 조회'});return user;}
 const editor=account('editor1','가짜 업무담당 1','editor_all');account('editor2','가짜 업무담당 2','editor_all');
 account('viewerA','가짜 조회자 A','viewer',[departments[0].id]);account('viewerB','가짜 조회자 B','viewer',[departments[1].id]);
 const samples=['가짜 푸른길 문화센터','가짜 새봄 체육관','가짜 은하 공원','가짜 다온 도서관','가짜 햇살 복지관','가짜 누리 주민센터'];
 const records=[];
 for(let p=0;p<samples.length;p++){
  const dept=departments[Math.floor(p/2)],projectId=crypto.randomUUID();
  for(const kind of ['설계','감리']){
   const id=crypto.randomUUID(),amount=kind==='설계'?120000000+p*20000000:30000000+p*5000000;
   const advance=Math.trunc(amount*.2),progress=Math.trunc(amount*.1),settlement=Math.trunc(progress*.2);
   const contract={id,projectId,serviceKind:kind,service_name:samples[p]+' · '+kind,client:'가상 발주처 '+(p+1),management_no:'가짜-P'+String(p+1).padStart(2,'0'),contract_code:'가짜-발주-'+(p+1)+'-'+kind,contract_seq:'1',region:['경기도','부산광역시','대구광역시'][Math.floor(p/2)],amount,advance,ownShareAmount:Math.trunc(amount*.6),jointRate:60,collectionRate:.2,partners:[{name:'가상 주관사',rate:60},{name:'가상 협력사 A',rate:25},{name:'가상 협력사 B',rate:15}]};
   const companyClaims=(sum,paid)=>contract.partners.map(x=>({name:x.name,rate:x.rate,claimAmount:Math.trunc(sum*x.rate/100),paymentAmount:Math.trunc(paid*x.rate/100)}));
   Object.assign(contract,ledgerFixtures.fields(p*2+(kind==='감리'?1:0)));
   const claims=[{id:crypto.randomUUID(),contractId:id,kind:'선금',number:1,userCreated:true,rate:20,amount:advance,settlement:0,payment:advance,expectedPayment:advance,claimDate:'2026-10-15',date:'2026-10-15',paymentDate:'2026-10-22',balance:amount,companyClaims:companyClaims(advance,advance)},
    {id:crypto.randomUUID(),contractId:id,kind:'기성',number:1,userCreated:true,rate:10,amount:progress,settlement,payment:0,expectedPayment:progress-settlement,claimDate:'2026-11-10',date:'2026-11-10',paymentDate:'',balance:amount-progress,companyClaims:companyClaims(progress,0)}];
   const invoices=claims.map((c,i)=>({id:crypto.randomUUID(),claimId:c.id,amount:c.amount,paid:i===0?c.amount:0,issued:c.claimDate,due:i===0?'2026-10-22':'2026-11-30'}));
   records.push(store.apply(editor,{requestId:crypto.randomUUID(),changes:[{id,expectedVersion:0,kind,departmentId:dept.id,data:{contract,claims,invoices}}]}).saved[0]);
  }
 }
 for(const [index,sample] of regionFixtures.cases().entries()){
  const id=crypto.randomUUID(),kind=sample.kind,departmentId=departments[index%departments.length].id;
  const contract={id,projectId:crypto.randomUUID(),serviceKind:kind,service_name:'가짜 공채 · '+sample.province+(sample.municipality?' '+sample.municipality:'')+' · '+sample.scenario,client:sample.client,management_no:'가짜-지역-'+String(index+1).padStart(3,'0'),contract_code:'가짜-지역외부-'+(index+1),contract_seq:'1',region:sample.region,amount:sample.amount,advance:0,ownShareAmount:Math.trunc(sample.amount*.6),jointRate:60,partners:[{name:'가상 주관사',rate:60},{name:'가상 협력사 A',rate:25},{name:'가상 협력사 B',rate:15}],demoCase:{province:sample.province,municipality:sample.municipality,scenario:sample.scenario,rate:sample.rate}};
  Object.assign(contract,ledgerFixtures.fields(12+index));
  records.push(store.apply(editor,{requestId:crypto.randomUUID(),changes:[{id,expectedVersion:0,kind,departmentId,data:{contract,claims:[],invoices:[]}}]}).saved[0]);
 }
 records.push(...claimScenarios.seed(store,editor,departments));
 const app=createServer({store,demo:{accounts,bondCases:rows=>rows.filter(r=>r.data.contract.demoCase).map(r=>({id:r.id,number:r.number,kind:r.kind,...regionFixtures.describe(r.data.contract,r.data.contract.demoCase.rate)}))}});
 return{...app,accounts,departments,records};
}
if(require.main===module){const app=createDemo(),port=Number(process.env.CONTRACT_DEMO_PORT||17868);app.server.listen(port,'127.0.0.1',()=>console.log('가짜 자료 체험: http://127.0.0.1:'+port+'\n계정 등록 없이 역할 버튼을 누르세요. 종료 후 다시 실행하면 가짜 자료가 초기화됩니다.'));}
module.exports={createDemo};
