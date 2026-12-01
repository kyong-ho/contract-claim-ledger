(function(root){
 'use strict';
 const clone=x=>JSON.parse(JSON.stringify(x)),MAX=999999999999;
 const integer=(n,positive=false)=>Number.isSafeInteger(n)&&n>=(positive?1:0)&&n<=MAX;
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 function receipts(data){const c=data.contract;return(data.claims||[]).reduce((sum,x)=>sum+Number(x.payment||0),0)+((c.advance&&!data.claims.some(x=>x.kind==='선금'))?Number(c.advance):0);}
 function calculate(data,a){const originalAmount=Number(data.contract.amount)||0,received=receipts(data),used=Math.min(originalAmount,Math.max(0,received)),cap=originalAmount>0&&integer(a.amount)?Number(BigInt(a.amount)*BigInt(used)/BigInt(originalAmount)):0,billed=(a.bills||[]).reduce((s,b)=>s+b.amount,0),paid=(a.bills||[]).reduce((s,b)=>s+(b.payments||[]).reduce((n,p)=>n+p.amount,0),0);return{originalAmount,received,rate:originalAmount>0?used/originalAmount:0,cap,billed,paid,available:Math.max(0,cap-billed),overLimit:Math.max(0,billed-cap)};}
 function rows(records){return records.flatMap(record=>(record.data.contract.assignments||[]).map(a=>({record,assignment:a,...calculate(record.data,a)})));}
 function validate(data,previous){const c=data.contract,old=previous?.contract?.assignments||[];if(c.assignments===undefined){if(old.length)c.assignments=clone(old);return;}
  if(!Array.isArray(c.assignments)||c.assignments.length>200)throw Error('분장은 용역별 200건까지 등록할 수 있습니다.');
  const ids=new Set(),oldMap=new Map(old.map(a=>[a.id,a]));
  for(const a of c.assignments){if(!a||typeof a.id!=='string'||a.id.length>120||ids.has(a.id))throw Error('분장 연결번호가 중복되었거나 잘못되었습니다.');ids.add(a.id);
   for(const k of ['name','company'])if(typeof a[k]!=='string'||!a[k].trim()||a[k].length>160)throw Error('분장명과 상대회사를 입력하세요.');
   if(!integer(a.amount,true))throw Error('분장 계약금액은 1원 이상의 정수로 입력하세요.');if(a.memo!=null&&(typeof a.memo!=='string'||a.memo.length>1000))throw Error('분장 메모는 1,000자까지 입력하세요.');
   if(!Array.isArray(a.bills)||a.bills.length>500)throw Error('분장 청구 내역을 확인하세요.');const billIds=new Set(),oldA=oldMap.get(a.id),oldBills=new Map((oldA?.bills||[]).map(b=>[b.id,b]));let added=0;
   for(const b of a.bills){if(!b||typeof b.id!=='string'||b.id.length>120||billIds.has(b.id)||!date(b.date)||!integer(b.amount,true))throw Error('분장 청구번호·일자·금액을 확인하세요.');billIds.add(b.id);const prior=oldBills.get(b.id);if(prior&&(b.amount!==prior.amount||b.date!==prior.date))throw Error('저장된 분장 청구 금액·일자는 임의로 덮어쓸 수 없습니다.');if(!prior)added+=b.amount;
    if(!Array.isArray(b.payments)||b.payments.length>500)throw Error('분장 수금 내역을 확인하세요.');const payIds=new Set();let paid=0;for(const p of b.payments){if(!p||typeof p.id!=='string'||p.id.length>120||payIds.has(p.id)||!date(p.date)||!integer(p.amount,true))throw Error('분장 수금번호·입금일·금액을 확인하세요.');payIds.add(p.id);paid+=p.amount;}
    if(paid>b.amount)throw Error('분장 수금액이 해당 청구액을 초과합니다.');for(const p of prior?.payments||[]){const next=b.payments.find(x=>x.id===p.id);if(!next||next.amount!==p.amount||next.date!==p.date)throw Error('저장된 분장 수금 기록은 보존해야 합니다.');}
   }
   for(const b of oldA?.bills||[])if(!billIds.has(b.id))throw Error('저장된 분장 청구 기록은 보존해야 합니다.');const totals=calculate(data,a);if(totals.billed>a.amount)throw Error('분장 누적 청구액이 분장 계약금액을 초과합니다.');
   if(added>0&&totals.billed>totals.cap)throw Error('발주처 수금률에 따른 분장 청구 가능 금액을 초과합니다. 최신 수금 현황을 확인하세요.');
  }
  for(const a of old)if(!ids.has(a.id))throw Error('연결된 분장 기록은 보존해야 합니다.');
 }
 const api={calculate,receipts,rows,validate,date,integer};if(typeof module==='object'&&module.exports)module.exports=api;else root.AssignmentModel=api;
})(typeof window==='object'?window:globalThis);
