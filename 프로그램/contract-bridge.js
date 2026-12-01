'use strict';
// 가짜 자료 화면끼리의 연결이다. 실제 인증·서버 접근 통제를 대신하지 않는다.
window.createContractBridge = function (host) {
  const copy = v => JSON.parse(JSON.stringify(v));
  const integer = n => Number.isSafeInteger(n) && n >= 0 && n <= 999999999999;
  const text = (s, max = 160) => typeof s === 'string' && s.length <= max;
  const region = ['경기도', '부산광역시', '대구광역시'];
  function ensure() {
    const state = host.getState();
    if (!state.contractBook) state.contractBook = { contracts: [], claims: [] };
    const book = state.contractBook;
    for (const p of state.projects) {
      for (const kind of ['설계', '감리']) {
        const id = `contract-${p.id}-${kind}`;
        let c = book.contracts.find(c => c.projectId === p.id && c.serviceKind === kind);
        const amount = kind === '설계' ? p.design : p.supervision;
        if (!c) {
          c = { id, projectId: p.id, serviceKind: kind, management_no: p.code + '-' + kind, contract_code: (kind === '설계' ? '설' : '감') + p.code.replace(/^예시-/, ''), contract_seq: '1', service_name: p.name + ' · ' + kind, client: p.client, department: p.dept, region: region[Math.max(0, host.departments.indexOf(p.dept))], amount, advance: 0, ownShareAmount: Math.trunc(amount * .6), jointRate: 60, jointRateRaw: '전체지분율 가상 주관사 60%; 가상 협력사 A 25%; 가상 협력사 B 15%', partners: [{ name: '가상 주관사', rate: 60 }, { name: '가상 협력사 A', rate: 25 }, { name: '가상 협력사 B', rate: 15 }] };
          book.contracts.push(c);
        }
        if (c.amount !== amount) { c.amount = amount; c.ownShareAmount = Math.min(amount, Math.trunc(amount * .6)); c.partners.forEach(p => { delete p.shareAmount; }); }
        c.department = p.dept;
        c.client = p.client;
        const invoices = state.invoices.filter(i => i.projectId === p.id && i.kind === kind && !i.contractClaimId);
        c.collectionRate = amount ? invoices.reduce((s, i) => s + i.paid, 0) / amount : 0;
        for (const i of invoices) {
          const claimId = 'invoice-history-' + i.id;
          let x = book.claims.find(x => x.id === claimId);
          if (!x) { x = { id: claimId, contractId: c.id, kind: '기성', number: book.claims.filter(x => x.contractId === c.id).length + 1, imported: true, sourceInvoiceId: i.id, settlement: 0, date: i.issued, claimDate: i.issued, partnerClaims: [] }; book.claims.push(x); }
          Object.assign(x, { amount: i.amount, payment: i.paid, expectedPayment: i.amount, paymentDate: i.paid ? i.due : '', rate: amount ? i.amount / amount * 100 : 0 });
        }
      }
    }
    const pids = new Set(state.projects.map(p => p.id));
    book.contracts = book.contracts.filter(c => pids.has(c.projectId));
    const cids = new Set(book.contracts.map(c => c.id));
    book.claims = book.claims.filter(x => cids.has(x.contractId) && (!x.sourceInvoiceId || state.invoices.some(i => i.id === x.sourceInvoiceId)));
    state.contractRevision ||= 0;
    return book;
  }
  function scope(book) {
    const projects = host.getState().projects;
    const contracts = book.contracts.filter(c => host.canRead(projects.find(p => p.id === c.projectId)));
    const ids = new Set(contracts.map(c => c.id));
    return { contracts, claims: book.claims.filter(x => ids.has(x.contractId)) };
  }
  function load() {
    const snapshot = scope(ensure()), a = host.actor();
    return { snapshot: copy(snapshot), actorId: a.id, department: a.dept, readOnly: a.role !== 'editor', revision: host.getState().contractRevision };
  }
  function save(value, actorId, revision) {
    const current = host.getState(), a = host.actor();
    if (a.id !== actorId || a.role !== 'editor') return { ok: false, error: '현재 사용자는 이 자료를 수정할 수 없습니다.' };
    if (revision !== current.contractRevision) return { ok: false, error: '다른 화면에서 자료가 바뀌었습니다. 계약·청구 메뉴를 다시 열어 최신 자료로 작업하세요.' };
    try {
      if (!value || !Array.isArray(value.contracts) || !Array.isArray(value.claims) || value.contracts.length > 2000 || value.claims.length > 20000) throw Error('기록 파일의 구조나 크기를 확인하세요.');
      const incoming = copy(value), book = ensure(), previousScope = scope(book), allowed = new Set(previousScope.contracts.map(c => c.id));
      const next = copy(current), nextBook = next.contractBook;
      const ids = new Set();
      for (const c of incoming.contracts) {
        if (!text(c.id, 100) || !c.id || ids.has(c.id) || !text(c.service_name) || !c.service_name.trim() || !text(c.client) || !integer(c.amount) || !integer(Number(c.advance || 0))) throw Error('계약 번호·이름·금액을 확인하세요.');
        ids.add(c.id);
        const existing = book.contracts.find(old => old.id === c.id);
        if (existing && !allowed.has(existing.id)) throw Error('다른 부서 계약을 변경할 수 없습니다.');
        if (c.department && c.department !== a.dept) throw Error('다른 부서의 CSV나 기록은 가져올 수 없습니다.');
        c.department = a.dept;
        c.serviceKind = existing?.serviceKind || (c.serviceKind === '감리' ? '감리' : '설계');
        c.projectId = existing?.projectId || 'import-' + c.id;
        if (!Array.isArray(c.partners) || c.partners.length > 30 || c.partners.some(p => !text(p.name, 100) || !Number.isFinite(Number(p.rate)) || Number(p.rate) < 0 || Number(p.rate) > 100)) throw Error('업체명과 지분율을 확인하세요.');
        c.ownShareAmount = Math.min(c.amount, Math.max(0, Number(c.ownShareAmount) || 0));
        let p = next.projects.find(p => p.id === c.projectId);
        if (!p) {
          p = { id: c.projectId, code: c.contract_code || c.management_no || '가짜-가져오기', name: c.service_name.replace(/ · (설계|감리)$/, ''), dept: a.dept, client: c.client || '가상 발주처', design: 0, supervision: 0, designProgress: 0, supervisionProgress: 0, due: '2026-12-31' };
          next.projects.push(p);
        }
        if (p.dept !== a.dept) throw Error('연결 용역의 소속 부서가 다릅니다.');
        p[c.serviceKind === '감리' ? 'supervision' : 'design'] = c.amount;
        if (next.invoices.filter(i => i.projectId === p.id && i.kind === c.serviceKind).reduce((s, i) => s + i.amount, 0) > c.amount) throw Error('계약금액을 이미 기록한 계산서 누계보다 작게 변경할 수 없습니다.');
      }
      const claimIds = new Set();
      for (const x of incoming.claims) {
        if (!text(x.id, 120) || !x.id || claimIds.has(x.id) || !ids.has(x.contractId) || !['선금', '기성', '준공'].includes(x.kind) || !integer(x.amount) || !integer(Number(x.settlement || 0)) || !integer(Number(x.payment || 0)) || Number(x.settlement || 0) > x.amount || Number(x.payment || 0) > x.amount - Number(x.settlement || 0)) throw Error('청구 연결·청구액·정산액·수금액을 확인하세요.');
        claimIds.add(x.id);
      }
      // 제거된 것은 현재 부서의 가짜 기록에 한정한다.
      for (const old of previousScope.contracts) if (!ids.has(old.id)) {
        const p = next.projects.find(p => p.id === old.projectId);
        if (p) p[old.serviceKind === '감리' ? 'supervision' : 'design'] = 0;
      }
      nextBook.contracts = nextBook.contracts.filter(c => !allowed.has(c.id)).concat(incoming.contracts);
      nextBook.claims = nextBook.claims.filter(x => !allowed.has(x.contractId)).concat(incoming.claims);
      const keptProjects = new Set(nextBook.contracts.map(c => c.projectId));
      next.projects = next.projects.filter(p => p.dept !== a.dept || keptProjects.has(p.id));
      const pids = new Set(next.projects.map(p => p.id));
      next.invoices = next.invoices.filter(i => pids.has(i.projectId));
      const allClaimIds = new Set(nextBook.claims.map(x => x.id));
      next.invoices.forEach(i => { if (i.contractClaimId && !allClaimIds.has(i.contractClaimId)) delete i.contractClaimId; });
      next.contractRevision = current.contractRevision + 1;
      host.replaceState(next);
      host.persist('가짜 계약·청구 기록을 저장했습니다');
      return { ok: true, revision: next.contractRevision, snapshot: copy(scope(nextBook)) };
    } catch (error) { return { ok: false, error: error.message }; }
  }
  function prepareInvoice(claimId) {
    const book = ensure(), x = book.claims.find(x => x.id === claimId), c = x && book.contracts.find(c => c.id === x.contractId);
    const p = c && host.getState().projects.find(p => p.id === c.projectId);
    if (!x || !host.canEdit(p)) return host.toast('수정 가능한 사용자는 자기 부서 청구만 연결할 수 있습니다.');
    if (x.sourceInvoiceId || host.getState().invoices.some(i => i.contractClaimId === x.id)) return host.toast('이미 계산서 기록에 연결된 청구입니다.');
    host.onInvoice({ projectId: p.id, kind: c.serviceKind, amount: x.amount, claimId: x.id });
  }
  function sampleCsv() {
    const dept = host.actor().dept || host.departments[0];
    return '\uFEFF관리번호,계약번호,용역명,발주처,부서명,계약금액,선금,전체지분율,가상 주관사지분(차수),발주처지역,1차기성,1차기성청구일,1차기성입금일,수금률\r\n' +
      `가짜-CSV-001,설2026-100,가짜 예시 용역 CSV,가상 발주처 CSV,${dept},100000000,0,가상 주관사 60%; 가상 협력사 A 25%; 가상 협력사 B 15%,60000000,경기도,6000000,2026-11-01,2026-11-10,10%\r\n`;
  }
  function downloadSample() { const url = URL.createObjectURL(new Blob([sampleCsv()], {type:'text/csv;charset=utf-8'})); const a = document.createElement('a'); a.href = url; a.download = '가짜_계약자료_양식.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return { load, save, prepareInvoice, downloadSample, sampleCsv };
};
