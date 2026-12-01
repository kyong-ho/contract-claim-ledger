'use strict';
// 실제 client 파일의 드롭 처리 함수를 작은 가짜 문서에서 실행한다. 업무 저장 요청은 하지 않는다.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const {workbook}=require('./file-test.cjs'),{convert}=require('./spreadsheet-import.cjs');
class Element extends EventTarget{constructor(){super();this.nodes={};const set=new Set();this.classList={add:n=>set.add(n),remove:n=>set.delete(n),contains:n=>set.has(n)};this.className='';}setAttribute(){}contains(node){return node===this;}querySelector(name){return this.nodes[name]||(this.nodes[name]=new Element());}before(){} }
class Transfer{constructor(){this.files=[];this.items={add:file=>this.files.push(file)};}}
function event(kind,files){const e=new Event(kind,{cancelable:true});Object.defineProperty(e,'dataTransfer',{value:{types:['Files'],files,dropEffect:'none'}});return e;}
(async()=>{
 const checks=[],elements={csvFile:new Element(),servicePick:{value:'fake-contract'},importStatus:{textContent:''}},created=[];elements.csvFile.closest=()=>({insertAdjacentElement:(_,zone)=>created.push(zone)});
 const doc=new Element();doc.body={};doc.getElementById=id=>elements[id];doc.createElement=()=>new Element();doc.querySelector=()=>null;doc.defaultView={File,Event,DataTransfer:Transfer};
 let reads=0,saves=0,imports=0;elements.csvFile.addEventListener('change',()=>reads++);
 const globalDoc={addEventListener(){}},box={window:{},document:globalDoc,crypto:require('node:crypto').webcrypto,File,console};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'files.js'),'utf8'),box);
 const workspace=box.window.createFileWorkspace({api:async(url,options)=>{if(url==='/api/import/preview'){imports++;return convert(decodeURIComponent(options.headers['X-File-Name']),Buffer.from(options.raw));}saves++;throw Error('검사 중 업무 저장 금지');},isDemo:()=>true,records:()=>[],canEdit:()=>true,toast(){},onVersion(){},onDenied(){}});
 workspace.mountFrame({contentDocument:doc});const zone=created[0];assert(zone);
 const csv=new File(['열1,열2\n가짜,123'],'가짜.csv',{type:'text/csv'}),drag=event('dragover',[csv]);zone.dispatchEvent(drag);assert(drag.defaultPrevented&&zone.classList.contains('drag-over'));checks.push({name:'파일 드래그 시 영역 강조·기본 이동 방지',passed:true});
 const drop=event('drop',[csv]);zone.dispatchEvent(drop);await new Promise(setImmediate);assert(drop.defaultPrevented);assert.equal(reads,1);assert.equal(await elements.csvFile.files[0].text(),'열1,열2\n가짜,123');checks.push({name:'CSV 드롭이 기존 가져오기 미리보기로 연결',passed:true});
 const excel=new File([workbook([['용역명','계약금액'],['가짜 드롭','123']])],'가짜.xlsx');zone.dispatchEvent(event('drop',[excel]));for(let i=0;i<20&&reads<2;i++)await new Promise(setImmediate);assert.equal(imports,1);assert.equal(reads,2);assert((await elements.csvFile.files[0].text()).includes('가짜 드롭'));checks.push({name:'XLSX 드롭 변환 후 미리보기 연결',passed:true});
 assert.equal(saves,0);checks.push({name:'드롭만으로 계약 자료를 자동 저장하지 않음',passed:true});
 const result={date:'2026-11-27',scope:'가짜 문서·파일의 실제 드롭 이벤트 처리 검사',checks,passed:checks.length,failed:0};fs.writeFileSync(path.resolve(__dirname,'../docs/파일드롭_검사결과.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
