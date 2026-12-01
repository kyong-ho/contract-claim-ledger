'use strict';
const zlib=require('node:zlib'),path=require('node:path');
const {AppError}=require('./store.cjs');
const fail=message=>{throw new AppError(422,message);};
const LIMIT=32*1024*1024;
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(bytes){let crc=0xffffffff;for(const n of bytes)crc=crcTable[(crc^n)&255]^(crc>>>8);return(crc^0xffffffff)>>>0;}
function unzip(bytes){
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(bytes.readUInt32LE(i)===0x06054b50&&i+22+bytes.readUInt16LE(i+20)===bytes.length){end=i;break;}
 if(end<0)fail('올바른 XLSX 파일이 아닙니다.');
 const count=bytes.readUInt16LE(end+10),central=bytes.readUInt32LE(end+16),centralSize=bytes.readUInt32LE(end+12);
 if(count>2048||bytes.readUInt16LE(end+4)||bytes.readUInt16LE(end+6)||central+centralSize>end)fail('지원하는 엑셀 크기나 형식을 벗어났습니다.');
 const entries=new Map();let offset=central,total=0;
 for(let i=0;i<count;i++){
  if(offset+46>end||bytes.readUInt32LE(offset)!==0x02014b50)fail('엑셀 내부 목록을 읽지 못했습니다.');
  const flags=bytes.readUInt16LE(offset+8),method=bytes.readUInt16LE(offset+10),crc=bytes.readUInt32LE(offset+16),compressed=bytes.readUInt32LE(offset+20),size=bytes.readUInt32LE(offset+24),nameLen=bytes.readUInt16LE(offset+28),extra=bytes.readUInt16LE(offset+30),comment=bytes.readUInt16LE(offset+32),local=bytes.readUInt32LE(offset+42);
  if(offset+46+nameLen+extra+comment>end||flags&1||![0,8].includes(method)||size>LIMIT||(total+=size)>64*1024*1024)fail('암호화되었거나 너무 큰 엑셀 파일입니다.');
  const name=bytes.subarray(offset+46,offset+46+nameLen).toString('utf8');if(name.includes('..')||name.startsWith('/')||name.includes('\\')||entries.has(name))fail('엑셀 내부 경로가 올바르지 않습니다.');
  entries.set(name,{method,crc,compressed,size,local});offset+=46+nameLen+extra+comment;
 }
 return name=>{
  const e=entries.get(name);if(!e)return null;
  if(e.local+30>central||bytes.readUInt32LE(e.local)!==0x04034b50)fail('엑셀 내부 파일을 읽지 못했습니다.');
  const start=e.local+30+bytes.readUInt16LE(e.local+26)+bytes.readUInt16LE(e.local+28);if(start+e.compressed>central)fail('엑셀 내부 파일 크기가 올바르지 않습니다.');
  const packed=bytes.subarray(start,start+e.compressed);let result;try{result=e.method===0?packed:zlib.inflateRawSync(packed,{maxOutputLength:LIMIT});}catch{fail('엑셀 압축 내용을 읽지 못했습니다.');}
  if(result.length!==e.size||crc32(result)!==e.crc)fail('엑셀 파일이 손상되었습니다.');
  const xml=result.toString('utf8');if(/<!DOCTYPE|<!ENTITY/i.test(xml))fail('외부 정의가 있는 엑셀 파일은 읽지 않습니다.');return xml;
 };
}
function decode(value){return String(value||'').replace(/&#x([0-9a-f]+);|&#([0-9]+);|&(amp|lt|gt|quot|apos);/gi,(all,hex,num,named)=>{if(named)return{amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[named.toLowerCase()];const n=parseInt(hex||num,hex?16:10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';});}
function attributes(text){const out={};for(const m of text.matchAll(/([A-Za-z_][\w:.-]*)\s*=\s*(["'])(.*?)\2/g))out[m[1]]=decode(m[3]);return out;}
const textRuns=xml=>[...xml.matchAll(/<(?:\w+:)?t\b[^>]*>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>decode(m[1])).join('');
const csv=rows=>rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
function xlsx(bytes){
 const read=unzip(bytes),workbook=read('xl/workbook.xml'),rels=read('xl/_rels/workbook.xml.rels');if(!workbook||!rels)fail('엑셀 통합문서 정보를 찾지 못했습니다.');
 const sheets=[...workbook.matchAll(/<sheet\b([^>]*)\/?\s*>/g)].map(m=>attributes(m[1]));const sheet=sheets.find(s=>!s.state||s.state==='visible')||sheets[0];if(!sheet)fail('엑셀 시트가 없습니다.');
 const relations=[...rels.matchAll(/<Relationship\b([^>]*)\/?\s*>/g)].map(m=>attributes(m[1])),relation=relations.find(r=>r.Id===sheet['r:id']);if(!relation||relation.TargetMode==='External')fail('첫 시트를 찾지 못했습니다.');
 const sheetPath=relation.Target.startsWith('/')?relation.Target.slice(1):path.posix.normalize('xl/'+relation.Target);if(!sheetPath.startsWith('xl/'))fail('시트 경로가 올바르지 않습니다.');
 const xml=read(sheetPath);if(!xml)fail('시트 내용을 찾지 못했습니다.');
 const stringsXml=read('xl/sharedStrings.xml')||'',strings=[...stringsXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m=>textRuns(m[1]));
 const styles=read('xl/styles.xml')||'',custom=new Map([...styles.matchAll(/<numFmt\b([^>]*)\/?\s*>/g)].map(m=>{const a=attributes(m[1]);return[Number(a.numFmtId),a.formatCode||''];}));
 const xfs=(styles.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/)||[])[1]||'',dateStyles=[...xfs.matchAll(/<xf\b([^>]*)/g)].map(m=>{const id=Number(attributes(m[1]).numFmtId),format=(custom.get(id)||'').replace(/"[^"]*"|\\.|\[[^\]]*\]/g,'');return id>=14&&id<=22||id>=27&&id<=36||id>=50&&id<=58||/[dy]/i.test(format);});
 const date1904=/date1904\s*=\s*["'](?:1|true)["']/.test(workbook),rows=[];let missingFormulaValues=0;
 for(const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)){
  if(rows.length>=10000)fail('한 번에 1만 행까지 가져올 수 있습니다.');const values=[];let last=-1;
  for(const cell of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const a=attributes(cell[1]),body=cell[2]||'',letters=(a.r||'').match(/^([A-Z]+)/)?.[1];let index=last+1;if(letters){index=0;for(const ch of letters)index=index*26+ch.charCodeAt(0)-64;index--;}
   if(index<0||index>=200)fail('한 번에 200열까지 가져올 수 있습니다.');last=index;
   const raw=(body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)||[])[1];let value=raw===undefined?'':decode(raw);
   if(a.t==='s'){const n=Number(value);if(!Number.isInteger(n)||n<0||n>=strings.length)fail('엑셀 문자열을 읽지 못했습니다.');value=strings[n];}
   else if(a.t==='inlineStr')value=textRuns(body);
   else if(a.t==='b')value=value==='1'?'TRUE':'FALSE';
   else if(dateStyles[Number(a.s)]&&value!==''&&Number.isFinite(Number(value))){const n=Number(value);if(n>=0&&n<2958466){const epoch=date1904?Date.UTC(1904,0,1):n<60?Date.UTC(1899,11,31):Date.UTC(1899,11,30);value=new Date(epoch+Math.floor(n)*86400000).toISOString().slice(0,10);}}
   if(/<f\b/.test(body)&&raw===undefined)missingFormulaValues++;
   if(value.length>100000)fail('셀 내용이 너무 깁니다.');values[index]=value;
  }
  if(values.some(v=>String(v||'').trim()))rows.push(Array.from({length:values.length},(_,i)=>values[i]||''));
 }
 if(rows.length<2)fail('첫 시트에 열 제목과 자료 행이 필요합니다.');return{csv:csv(rows),sheet:sheet.name||'첫 시트',rowCount:rows.length-1,warning:missingFormulaValues?'계산 결과가 저장되지 않은 수식 셀이 있습니다. 엑셀에서 저장한 뒤 다시 가져오세요.':''};
}
function convert(filename,bytes){
 if(/\.xlsx$/i.test(filename))return xlsx(bytes);
 if(/\.xls$/i.test(filename)){
  const text=bytes.toString('utf8');if(/<Workbook\b/i.test(text)){
   if(/<!DOCTYPE|<!ENTITY/i.test(text))fail('외부 정의가 있는 파일입니다.');const first=(text.match(/<Worksheet\b[^>]*>([\s\S]*?)<\/Worksheet>/i)||[])[1]||text,rows=[];
   for(const row of first.matchAll(/<Row\b[^>]*>([\s\S]*?)<\/Row>/gi)){const values=[];for(const cell of row[1].matchAll(/<Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Cell>)/gi)){const a=attributes(cell[1]),index=a['ss:Index']?Number(a['ss:Index'])-1:values.length;if(index<0||index>=200)fail('열 수가 너무 많습니다.');values[index]=decode((cell[2]||'').replace(/<[^>]*>/g,''));}if(rows.length>=10000)fail('행 수가 너무 많습니다.');rows.push(Array.from({length:values.length},(_,i)=>values[i]||''));}if(rows.length<2)fail('자료 행이 없습니다.');return{csv:csv(rows),sheet:'첫 시트',rowCount:rows.length-1,warning:''};
  }
  fail('이 구형 XLS 파일은 엑셀에서 XLSX 또는 CSV로 저장한 뒤 끌어놓아 주세요.');
 }
 fail('엑셀 XLSX 또는 CSV 파일을 선택하세요.');
}
module.exports={convert,crc32};
