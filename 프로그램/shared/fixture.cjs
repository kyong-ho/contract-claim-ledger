'use strict';
// 브라우저 검증 전용. 실제 계정·업무 자료·디스크 데이터베이스를 만들지 않는다.
const crypto=require('node:crypto');
const {Store}=require('./store.cjs'),{createServer}=require('./server.cjs');
const setupToken=crypto.randomUUID(),password=crypto.randomUUID()+'A9!';
const store=new Store(':memory:',{setupToken,clock:()=>new Date('2026-11-23T03:00:00Z')});
const admin=store.setup({setupToken,username:'fixture_admin',displayName:'가짜 관리자',password}).user;
const a=store.addDepartment(admin,'가짜 설계부서 A'),b=store.addDepartment(admin,'가짜 설계부서 B');
function user(username,label,role,allowed=[]){const r=store.createUser(admin,{username,displayName:label,role,departmentId:null,allowedDepartmentIds:allowed});return store.activate(r.activationToken,password).user;}
const editor=user('fixture_editor','가짜 업무담당 1','editor_all'),editor2=user('fixture_editor_2','가짜 업무담당 2','editor_all');user('fixture_viewer','가짜 조회자 A','viewer',[a.id]);
function record(label,departmentId,kind='설계'){
 const id=crypto.randomUUID(),data={contract:{id,service_name:label,client:'가상 발주처',amount:100000000,advance:0,ownShareAmount:60000000,serviceKind:kind,contract_code:'가짜 외부 번호',region:'경기도',partners:[{name:'가상 주관사',rate:60},{name:'가상 협력사',rate:40}]},claims:[],invoices:[]};
 return store.apply(editor,{requestId:crypto.randomUUID(),changes:[{id,expectedVersion:0,departmentId,kind,data}]}).saved[0];
}
const recordA=record('가짜 공유 검증 용역 A',a.id),recordB=record('가짜 공유 검증 용역 B',b.id),recordS=record('가짜 공유 검증 감리',a.id,'감리');
const app=createServer({store});app.server.listen(17867,'127.0.0.1',()=>console.log(JSON.stringify({url:'http://127.0.0.1:17867',username:editor.username,otherUsername:editor2.username,viewerUsername:'fixture_viewer',password,recordA:recordA.id,recordB:recordB.id,recordS:recordS.id})));
