'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {Store}=require('./store.cjs');
const parent=fs.realpathSync(__dirname),dir=fs.mkdtempSync(path.join(parent,'.test-')),filename=path.join(dir,'durability.sqlite');
const token=crypto.randomUUID(),password=crypto.randomUUID()+'Z9!',options={setupToken:token,clock:()=>new Date('2026-11-23T03:00:00Z')};
const checks=[];let db;
try{
 db=new Store(filename,options);const admin=db.setup({setupToken:token,username:'durability_admin',displayName:'가짜 보존 관리자',password}).user;
 const invite=db.createUser(admin,{username:'durability_editor',displayName:'가짜 보존 수정자',role:'editor_all',departmentId:null,allowedDepartmentIds:[]}),session=db.activate(invite.activationToken,password),actor=session.user,id=crypto.randomUUID(),requestId=crypto.randomUUID();
 const changes=[{id,expectedVersion:0,kind:'설계',departmentId:'contract-team',data:{contract:{id,service_name:'가짜 보존 검증 용역',client:'가상 발주처',contract_code:'가짜 외부 번호',amount:100000000,advance:0,partners:[]},claims:[],invoices:[]}}];
 const first=db.apply(actor,{requestId,changes});db.close();db=new Store(filename,options);
 assert.equal(db.setupRequired(),false);checks.push({name:'재시작 후 관리자·계정 보존',passed:true});
 const sameUser=db.authenticate(session.token).user;assert.equal(sameUser.id,actor.id);checks.push({name:'재시작 후 유효 로그인 세션 보존',passed:true});
 assert.equal(db.read(sameUser,id).number,first.saved[0].number);checks.push({name:'재시작 후 계약과 번호 보존',passed:true});
 assert.equal(db.apply(sameUser,{requestId,changes}).saved[0].number,first.saved[0].number);checks.push({name:'재시작 후 동일 저장 요청 중복 방지',passed:true});
 const id2=crypto.randomUUID(),second=JSON.parse(JSON.stringify(changes));second[0].id=id2;second[0].data.contract.id=id2;
 assert.equal(db.apply(sameUser,{requestId:crypto.randomUUID(),changes:second}).saved[0].number,'설-2026-000002');checks.push({name:'재시작 후 일련번호 이어서 발급',passed:true});
 assert(db.auditLog(admin,id).length>0);checks.push({name:'재시작 후 수정 이력 보존',passed:true});
 const result={date:'2026-11-23',scope:'가짜 자료 전용 SQLite 파일을 닫고 다시 열어 보존 여부 확인',passed:checks.length,failed:0,checks};fs.writeFileSync(path.resolve(__dirname,'../docs/공유형_보존검사.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}finally{
 db?.close();
 const absolute=fs.realpathSync(dir);
 if(!absolute.toLowerCase().startsWith((parent+path.sep).toLowerCase())||!path.basename(absolute).startsWith('.test-'))throw Error('임시 검사 폴더 경계 확인 실패');
 fs.rmSync(absolute,{recursive:true,force:true});
}
