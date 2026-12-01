'use strict';
// 화면 검사용 가짜 업무 정보. 실제 조직·이름·사진 속 업무 값은 사용하지 않는다.
function fields(index){return{ledgerSerial:index+1,contract_seq:'0',originalContractNumber:'가짜-원계약-'+String(index+1).padStart(4,'0'),procurementType:index%2?'가짜 수의':'가짜 PQ',leadDepartment:'가짜 주관부서 '+['A','B','C'][index%3],assignee:'가짜 담당자 '+String(index%6+1).padStart(2,'0'),contractDate:'2026-03-02',startDate:'2026-03-09',suspendedDate:index%3===1?'2026-06-01':'',resumedDate:index%3===1?'2026-07-01':'',completionDate:index===121?'2026-11-24':'2027-03-31'};}
module.exports={fields};
