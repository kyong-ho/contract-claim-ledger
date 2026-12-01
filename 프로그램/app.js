'use strict';
(() => {
  const TODAY = '2026-11-23';
  const STORAGE_KEY = 'linked-ledgers-fake-demo-v1';
  const PAGE_SIZE = 6;
  const DEPTS = ['가상 부서 A', '가상 부서 B', '가상 부서 C'];
  const ROLES = { viewer: '조회 전용', editor: '수정 가능', admin: '관리자', none: '접근 불가' };
  const NAV = [
    ['dashboard', '전체 현황', 'grid'], ['design', '설계 관리', 'plan'],
    ['supervision', '감리 관리', 'building'], ['invoices', '세금계산서', 'receipt'],
    ['contracts', '계약·청구 관리', 'plan'],
    ['permissions', '권한 관리', 'shield']
  ];
  const paths = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    plan: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>',
    building: '<path d="M3 21h18M5 21V5l7-3 7 3v16M9 7v2M15 7v2M9 12v2M15 12v2M10 21v-4h4v4"/>',
    receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3ZM9 7h6M9 11h6M9 15h3"/>',
    shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
    book: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1v15"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    money: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 15h4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const icon = name => `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.plan}</svg>`;
  const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Number(n).toLocaleString('ko-KR');
  const million = n => (n / 1000000).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  const sum = (rows, key) => rows.reduce((a, row) => a + Number(typeof key === 'function' ? key(row) : row[key]), 0);
  const $ = id => document.getElementById(id);
  const badge = (text, color = 'teal') => `<span class="badge ${color}">${esc(text)}</span>`;
  function seed() {
    const p = [
      ['p01', '예시-2026-001', '푸른길 문화센터 조성', 0, 240000000, 90000000, 82, 35, '2026-12-18'],
      ['p02', '예시-2026-002', '새봄 생활체육관 개선', 0, 150000000, 60000000, 100, 62, '2026-12-02'],
      ['p03', '예시-2026-003', '은하 공원 안내시설', 0, 80000000, 30000000, 45, 10, '2027-02-15'],
      ['p04', '예시-2026-004', '달빛 도서관 증축', 1, 320000000, 120000000, 100, 75, '2026-11-30'],
      ['p05', '예시-2026-005', '별마루 복합공간 조성', 1, 180000000, 75000000, 65, 22, '2027-01-22'],
      ['p06', '예시-2026-006', '솔빛 보행환경 정비', 1, 95000000, 45000000, 30, 0, '2027-03-12'],
      ['p07', '예시-2026-007', '해오름 주민공간 개선', 2, 210000000, 80000000, 90, 48, '2026-12-24'],
      ['p08', '예시-2026-008', '물결 생태쉼터 조성', 2, 130000000, 50000000, 100, 100, '2026-11-18'],
      ['p09', '예시-2026-009', '나래 전시공간 개선', 2, 110000000, 40000000, 55, 15, '2027-01-29']
    ].map(([id, code, name, d, design, supervision, designProgress, supervisionProgress, due]) => ({ id, code, name, dept: DEPTS[d], client: `가상 발주처 ${d + 1}`, design, supervision, designProgress, supervisionProgress, due }));
    const i = [
      ['i01', 'p01', '설계', 72000000, 72000000, '2026-06-12', '2026-06-26'],
      ['i02', 'p02', '설계', 75000000, 75000000, '2026-07-07', '2026-07-21'],
      ['i03', 'p04', '설계', 96000000, 96000000, '2026-07-15', '2026-07-29'],
      ['i04', 'p07', '설계', 63000000, 63000000, '2026-08-10', '2026-08-24'],
      ['i05', 'p03', '설계', 24000000, 24000000, '2026-08-20', '2026-09-03'],
      ['i06', 'p08', '설계', 130000000, 130000000, '2026-09-04', '2026-09-18'],
      ['i07', 'p05', '설계', 54000000, 54000000, '2026-09-11', '2026-09-25'],
      ['i08', 'p01', '감리', 27000000, 27000000, '2026-10-05', '2026-10-19'],
      ['i09', 'p04', '감리', 36000000, 36000000, '2026-10-08', '2026-10-22'],
      ['i10', 'p08', '감리', 50000000, 50000000, '2026-10-12', '2026-10-26'],
      ['i11', 'p02', '감리', 18000000, 0, '2026-11-02', '2026-11-20'],
      ['i12', 'p04', '설계', 96000000, 40000000, '2026-11-10', '2026-11-25'],
      ['i13', 'p07', '감리', 24000000, 0, '2026-11-11', '2026-11-27'],
      ['i14', 'p01', '설계', 48000000, 0, '2026-11-13', '2026-11-30'],
      ['i15', 'p09', '설계', 33000000, 0, '2026-11-16', '2026-12-01'],
      ['i16', 'p06', '설계', 28500000, 0, '2026-11-18', '2026-12-02']
    ].map(([id, projectId, kind, amount, paid, issued, due], k) => ({ id, number: `가상-계산서-${String(k + 1).padStart(3, '0')}`, projectId, kind, amount, paid, issued, due }));
    const users = [{ id: 'admin', name: '관리자 예시', dept: '', role: 'admin' }];
    DEPTS.forEach((dept, k) => {
      users.push({ id: `editor${k}`, name: `${String.fromCharCode(65 + k)} 수정 사용자`, dept, role: 'editor' });
      users.push({ id: `viewer${k}`, name: `${String.fromCharCode(65 + k)} 조회 사용자`, dept, role: 'viewer' });
    });
    return { version: 1, projects: p, invoices: i, users, audit: [] };
  }
  function validState(s) {
    if (!s || s.version !== 1 || !Array.isArray(s.projects) || !Array.isArray(s.invoices) || !Array.isArray(s.users) || !Array.isArray(s.audit)) return false;
    const base = seed();
    if (s.projects.length > 2000 || s.users.length !== base.users.length || s.invoices.length > 20000 || s.audit.length > 40) return false;
    const ids = new Set();
    for (const p of s.projects) {
      const orig = base.projects.find(x => x.id === p.id);
      if ((!orig && !String(p.id).startsWith('import-')) || ids.has(p.id) || !DEPTS.includes(p.dept) || typeof p.code !== 'string' || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 160 || typeof p.client !== 'string') return false;
      ids.add(p.id);
      if (![p.design, p.supervision].every(x => Number.isSafeInteger(x) && x >= 0 && x <= 999999999999) || ![p.designProgress, p.supervisionProgress].every(x => Number.isFinite(x) && x >= 0 && x <= 100)) return false;
    }
    for (const u of s.users) {
      const orig = base.users.find(x => x.id === u.id);
      if (!orig || typeof u.name !== 'string') return false;
      if (u.id === 'admin' ? u.role !== 'admin' || u.dept !== '' : !['viewer', 'editor', 'none'].includes(u.role) || !DEPTS.includes(u.dept)) return false;
    }
    const invoiceIds = new Set();
    for (const i of s.invoices) {
      if (!ids.has(i.projectId) || !['설계', '감리'].includes(i.kind) || typeof i.id !== 'string' || invoiceIds.has(i.id) || typeof i.number !== 'string' || !Number.isSafeInteger(i.amount) || !Number.isSafeInteger(i.paid) || i.amount <= 0 || i.amount > 999999999999 || i.paid < 0 || i.paid > i.amount || !validDate(i.issued) || !validDate(i.due)) return false;
      invoiceIds.add(i.id);
    }
    if (s.contractBook) {
      const b = s.contractBook;
      if (!Array.isArray(b.contracts) || !Array.isArray(b.claims) || b.contracts.length > 4000 || b.claims.length > 40000) return false;
      const cids = new Set();
      for (const c of b.contracts) {
        if (typeof c.id !== 'string' || cids.has(c.id) || !ids.has(c.projectId) || !['설계', '감리'].includes(c.serviceKind) || typeof c.service_name !== 'string' || !Number.isSafeInteger(c.amount) || c.amount < 0 || !Array.isArray(c.partners)) return false;
        cids.add(c.id);
      }
      if (b.claims.some(x => typeof x.id !== 'string' || !cids.has(x.contractId) || !Number.isSafeInteger(x.amount) || x.amount < 0 || !Number.isSafeInteger(x.payment) || x.payment < 0)) return false;
    }
    return true;
  }
  function validDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s; }
  let state = seed();
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (validState(saved)) state = saved; } catch (_) { /* 파일 열기 환경에서 저장이 차단되면 메모리로 체험한다. */ }
  let actorId = 'admin', view = 'dashboard', department = '', query = '', status = '', page = 1, toastTimer;
  const actor = () => state.users.find(u => u.id === actorId) || state.users[0];
  const isAdmin = () => actor().role === 'admin';
  const canRead = p => !!p && (isAdmin() || (actor().role !== 'none' && actor().dept === p.dept));
  const canEdit = p => canRead(p) && actor().role === 'editor';
  const visibleProjects = () => state.projects.filter(p => canRead(p) && (!isAdmin() || !department || p.dept === department));
  const visibleInvoices = () => { const ids = new Set(visibleProjects().map(p => p.id)); return state.invoices.filter(i => ids.has(i.projectId)); };
  const invoicesFor = p => state.invoices.filter(i => i.projectId === p.id);
  const contract = p => p.design + p.supervision;
  const progressStatus = n => n === 0 ? '착수 전' : n === 100 ? '완료' : '진행 중';
  const invoiceStatus = i => i.paid >= i.amount ? '입금 완료' : i.paid > 0 ? '일부 입금' : '미입금';
  const colorFor = s => s === '완료' || s === '입금 완료' ? 'teal' : s === '착수 전' ? 'gray' : s === '일부 입금' ? 'blue' : s === '미입금' ? 'orange' : 'blue';
  function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500); }
  function persist(message) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); toast(message + ' · 이 브라우저에만 반영됩니다.'); }
    catch (_) { toast(message + ' · 저장 공간이 차단되어 화면을 닫으면 초기화됩니다.'); }
  }
  function resetFilters() { query = ''; status = ''; page = 1; }
  function closeDialogs() {
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    $('detailContent').innerHTML = '';
    $('editForm').reset();
    $('invoiceForm').reset();
    $('invoiceForm').elements.projectId.innerHTML = '';
    $('editError').textContent = '';
    $('invoiceError').textContent = '';
  }
  function renderChrome() {
    $('navigation').innerHTML = NAV.filter(([key]) => key !== 'permissions' || isAdmin()).map(([key, label, sym], idx) => `${key === 'permissions' ? '<div class="nav-divider"></div>' : ''}<button type="button" data-view="${key}" class="${view === key ? 'active' : ''}" ${view === key ? 'aria-current="page"' : ''}><span class="nav-icon">${icon(sym)}</span>${label}</button>`).join('');
    $('breadcrumb').textContent = NAV.find(n => n[0] === view)?.[1] || '전체 현황';
    $('sessionName').textContent = actor().name;
    $('sessionScope').textContent = isAdmin() ? '전체 부서 조회 · 권한 관리' : `${actor().dept} · ${ROLES[actor().role]}`;
    $('persona').innerHTML = state.users.map(u => `<option value="${u.id}" ${actorId === u.id ? 'selected' : ''}>${esc(u.name)} · ${ROLES[u.role]}</option>`).join('');
  }
  function head(title, desc, actions = '') { return `<div class="page-head"><div><div class="eyebrow">설계 · 감리 · 세금계산서</div><h1>${title}</h1><p>${desc}</p></div><div class="tools">${actions || '<span class="date-chip">예시 기준일 2026.11.23</span>'}</div></div>`; }
  function scopeNote() {
    return `<div class="scope-note">${icon('shield')}<span>${isAdmin() ? '관리자 미리보기입니다. 모든 부서를 조회하고 사용자 권한을 변경해 볼 수 있습니다.' : actor().role === 'editor' ? `${esc(actor().dept)} 자료만 표시됩니다. 용역 정보 수정과 계산서 기록 추가를 체험할 수 있습니다.` : `${esc(actor().dept)} 자료만 표시됩니다. 조회 전용 사용자는 자료를 수정할 수 없습니다.`}</span></div>`;
  }
  function metric(label, amount, note, sym, primary = false, unit = '백만원') {
    return `<div class="metric ${primary ? 'primary' : ''}"><div class="metric-label">${label}${icon(sym)}</div><div class="value">${unit === '건' ? money(amount) : million(amount)}<span class="unit">${unit}</span></div><div class="metric-note">${note}</div></div>`;
  }
  function dashboard() {
    const projects = visibleProjects(), invoices = visibleInvoices();
    const total = sum(projects, contract), billed = sum(invoices, 'amount'), paid = sum(invoices, 'paid');
    const overdue = invoices.filter(i => i.paid < i.amount && i.due < TODAY);
    const active = projects.filter(p => p.designProgress < 100 || p.supervisionProgress < 100).length;
    const waiting = invoices.filter(i => i.paid < i.amount).sort((a, b) => a.due.localeCompare(b.due));
    const pending = waiting.slice(0, 3);
    return head('전체 업무 현황', '계약부터 계산서, 수금까지 한곳에서 확인하세요.') +
      `<div class="metrics">${metric('전체 계약금액', total, `${projects.length}개 용역 · 설계 + 감리 합계`, 'plan', true)}${metric('계산서 누적금액', billed, `${invoices.length}건 기록 · 부가세 포함 예시`, 'receipt')}${metric('계산서 미수금', billed - paid, `<span class="warn">입금 지연 ${overdue.length}건</span> · 계산서 금액 − 입금액`, 'money')}${metric('진행 중인 용역', active, `전체 ${projects.length}건 중 · 두 업무 완료 시 제외`, 'clock', false, '건')}</div>` +
      `<div class="middle-grid"><section class="panel"><div class="panel-head"><div><h2>계산서와 입금 현황</h2><p>선택한 조회 범위 · 발행월별 비교</p></div><div class="legend"><span><i></i>계산서</span><span><i class="light"></i>입금</span></div></div>${chart(invoices)}<div class="chart-foot">단위: 백만원 · 입금액은 해당 월 발행 계산서의 누적 입금액입니다.</div></section><section class="panel"><div class="panel-head"><div><h2>확인이 필요한 입금</h2><p>미수금이 있는 계산서 · 예정일이 빠른 순</p></div><button class="text-button" data-view="invoices">전체 보기</button></div><div class="attention-list">${pending.map(i => {
        const p = projects.find(p => p.id === i.projectId);
        return `<div class="attention-item"><div><button class="text-button" data-detail="${p.id}"><strong>${esc(p.name)}</strong></button><small>${esc(p.dept)} · ${i.kind} · ${i.due.replaceAll('-', '.')}</small></div><div class="attention-right">${badge(i.due < TODAY ? '예정일 지남' : '입금 예정', i.due < TODAY ? 'red' : 'orange')}<b>${money(i.amount - i.paid)}원</b></div></div>`;
      }).join('') || '<div class="empty">확인이 필요한 미수금이 없습니다.</div>'}</div></section></div>` +
      `<section class="panel"><div class="panel-head"><div><h2>용역별 연결 현황</h2><p>하나의 연결번호로 설계·감리·계산서 내역을 확인합니다.</p></div><span class="muted">금액: 백만원 · 부가세 포함 예시</span></div>${filters(false)}<div id="dataRegion">${projectTable(true)}</div></section>`;
  }
  function chart(invoices) {
    const months = ['06', '07', '08', '09', '10', '11'];
    const values = months.map(m => { const list = invoices.filter(i => i.issued.startsWith('2026-' + m)); return { billed: sum(list, 'amount'), paid: sum(list, 'paid') }; });
    const max = Math.max(50000000, ...values.map(v => v.billed));
    const top = Math.ceil(max / 50000000) * 50000000;
    return `<div class="chart" role="img" aria-label="발행월별 계산서 금액과 해당 계산서의 누적 입금액. ${months.map((m, k) => `${m}월 계산서 ${money(values[k].billed)}원, 입금 ${money(values[k].paid)}원`).join('. ')}"><div class="chart-axis"><span>${million(top)}</span><span>${million(top * 2 / 3)}</span><span>${million(top / 3)}</span><span>0</span></div><div class="chart-bars">${values.map((v, k) => `<div class="chart-group" title="${months[k]}월 계산서 ${money(v.billed)}원 / 입금 ${money(v.paid)}원"><div class="bar" style="height:${v.billed / top * 100}%"></div><div class="bar paid" style="height:${v.paid / top * 100}%"></div><span class="month">${Number(months[k])}월</span></div>`).join('')}</div></div>`;
  }
  function filters(withStatus = true) {
    const invoice = view === 'invoices';
    const statuses = invoice ? ['미입금', '일부 입금', '입금 완료'] : ['착수 전', '진행 중', '완료'];
    return `<div class="filters"><div class="search">${icon('search')}<input id="searchInput" type="search" value="${esc(query)}" placeholder="${invoice ? '용역명·연결번호·계산서번호 검색' : '용역명·연결번호 검색'}" aria-label="표 검색"></div>${isAdmin() ? `<select id="departmentFilter" aria-label="조회 부서"><option value="">전체 부서</option>${DEPTS.map(d => `<option ${department === d ? 'selected' : ''}>${d}</option>`).join('')}</select>` : `<span class="badge gray">${esc(actor().dept)}</span>`}${withStatus ? `<select id="statusFilter" aria-label="표 상태 필터"><option value="">전체 상태</option>${statuses.map(s => `<option ${status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}<span class="muted" style="font-size:12px">검색은 아래 표에 적용</span></div>`;
  }
  function pageRows(rows) { const count = Math.max(1, Math.ceil(rows.length / PAGE_SIZE)); page = Math.min(page, count); return rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE); }
  function pagination(total) {
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    return `<div class="table-footer"><span>${total ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)}` : '0'} / ${total}건</span><div class="page-buttons"><button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''} aria-label="이전 페이지">이전</button>${Array.from({ length: pages }, (_, i) => `<button data-page="${i + 1}" class="${page === i + 1 ? 'active' : ''}" ${page === i + 1 ? 'aria-current="page"' : ''}>${i + 1}</button>`).join('')}<button data-page="${page + 1}" ${page >= pages ? 'disabled' : ''} aria-label="다음 페이지">다음</button></div></div>`;
  }
  function progress(n) { return `<div class="progress-row"><span>${progressStatus(n)}</span><span>${n}%</span></div><div class="progress" role="progressbar" aria-label="진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${n}"><span style="width:${n}%"></span></div>`; }
  function filteredProjects() {
    const q = query.trim().toLowerCase();
    return visibleProjects().filter(p => (!q || [p.name, p.code].join(' ').toLowerCase().includes(q)) && (!status || progressStatus(view === 'supervision' ? p.supervisionProgress : p.designProgress) === status));
  }
  function projectTable(combined = false) {
    const rows = filteredProjects(), shown = pageRows(rows), supervision = view === 'supervision';
    const kind = supervision ? '감리' : '설계';
    const headers = combined ? ['용역명 / 연결번호', '담당 부서', '설계 계약', '감리 계약', '계산서 누계', '미수금', '진행 상태', ''] : ['용역명 / 연결번호', '담당 부서', `${kind} 계약금액`, '계산서 누계', '진행률', '완료 예정일', ''];
    return `<div class="tablewrap"><table><thead><tr>${headers.map((h, k) => `<th ${k >= 2 && k <= (combined ? 5 : 3) ? 'class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${shown.map(p => {
      const inv = invoicesFor(p).filter(i => combined || i.kind === kind), billed = sum(inv, 'amount'), outstanding = billed - sum(inv, 'paid');
      const pr = supervision ? p.supervisionProgress : p.designProgress;
      const done = p.designProgress === 100 && p.supervisionProgress === 100;
      return `<tr><td><button class="text-button project-name" data-detail="${p.id}">${esc(p.name)}</button><span class="subline">${p.code}</span></td><td>${esc(p.dept)}</td>${combined ? `<td class="num">${million(p.design)}</td><td class="num">${million(p.supervision)}</td><td class="num">${million(billed)}</td><td class="num">${million(outstanding)}</td><td>${badge(done ? '업무 완료' : '진행 중', done ? 'teal' : 'blue')}</td>` : `<td class="num">${million(supervision ? p.supervision : p.design)}</td><td class="num">${million(billed)}</td><td class="progress-cell">${progress(pr)}</td><td class="muted">${p.due.replaceAll('-', '.')}</td>`}<td><button class="button small" data-detail="${p.id}">상세</button>${canEdit(p) ? ` <button class="button small subtle" data-edit="${p.id}">수정</button>` : ''}</td></tr>`;
    }).join('') || `<tr><td colspan="${headers.length}" class="empty">조건에 맞는 용역이 없습니다. 검색어나 선택 조건을 바꿔보세요.</td></tr>`}</tbody></table></div>${pagination(rows.length)}`;
  }
  function ledger() {
    const supervision = view === 'supervision', kind = supervision ? '감리' : '설계', ps = visibleProjects();
    const total = sum(ps, supervision ? 'supervision' : 'design'), inv = visibleInvoices().filter(i => i.kind === kind);
    return head(`${kind} 관리`, `${kind} 계약과 진행률을 확인하고 연결된 계산서 내역을 살펴보세요.`) + scopeNote() + `<div class="summary-strip"><span>${kind} 계약 <strong>${million(total)} 백만원</strong></span><span>계산서 누계 <strong>${million(sum(inv, 'amount'))} 백만원</strong></span><span>용역 수 <strong>${ps.length}건</strong></span></div><section class="panel"><div class="panel-head"><h2>${kind} 용역 대장</h2><span class="muted" style="font-size:12px">금액: 백만원 · 부가세 포함 예시</span></div>${filters()}<div id="dataRegion">${projectTable()}</div></section>`;
  }
  function invoicesPage() {
    const inv = visibleInvoices();
    const actions = actor().role === 'editor' ? `<button class="button primary" data-new-invoice>${icon('plus')}계산서 기록 추가</button>` : '';
    return head('세금계산서 관리', '설계·감리 용역에 계산서를 연결하고 입금 현황을 확인하세요.', actions) + scopeNote() + `<div class="summary-strip"><span>계산서 누계 <strong>${million(sum(inv, 'amount'))} 백만원</strong></span><span>입금 누계 <strong>${million(sum(inv, 'paid'))} 백만원</strong></span><span>미수금 <strong>${million(sum(inv, i => i.amount - i.paid))} 백만원</strong></span></div><section class="panel"><div class="panel-head"><h2>계산서·수금 대장</h2><span class="muted" style="font-size:12px">금액: 백만원 · 부가세 포함 예시</span></div>${filters()}<div id="dataRegion">${invoiceTable()}</div></section>`;
  }
  function invoiceTable() {
    const q = query.trim().toLowerCase();
    const rows = visibleInvoices().filter(i => {
      const p = state.projects.find(p => p.id === i.projectId);
      return (!q || [p.name, p.code, i.number].join(' ').toLowerCase().includes(q)) && (!status || invoiceStatus(i) === status);
    }).sort((a, b) => b.issued.localeCompare(a.issued) || b.number.localeCompare(a.number));
    return `<div class="tablewrap"><table><thead><tr><th>계산서 / 연결 용역</th><th>담당 부서</th><th>구분</th><th class="num">계산서 금액</th><th class="num">입금액</th><th>입금 예정일</th><th>상태</th><th></th></tr></thead><tbody>${pageRows(rows).map(i => {
      const p = state.projects.find(p => p.id === i.projectId), s = invoiceStatus(i);
      return `<tr><td><button class="text-button project-name" data-detail="${p.id}">${esc(p.name)}</button><span class="subline">${i.number} · ${i.issued.replaceAll('-', '.')}</span>${i.contractClaimId ? '<span class="invoice-link-note">청구 기록 연결됨</span>' : ''}</td><td>${esc(p.dept)}</td><td>${badge(i.kind, i.kind === '설계' ? 'blue' : 'teal')}</td><td class="num">${million(i.amount)}</td><td class="num">${million(i.paid)}</td><td class="muted">${i.due.replaceAll('-', '.')}</td><td>${badge(s, colorFor(s))}${i.due < TODAY && i.paid < i.amount ? '<span class="subline" style="color:var(--red)">예정일 지남</span>' : ''}</td><td>${canEdit(p) && i.paid < i.amount ? `<button class="button small" data-paid="${i.id}">전액 입금 기록</button>` : '<span class="muted">—</span>'}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="empty">조건에 맞는 계산서가 없습니다.</td></tr>'}</tbody></table></div>${pagination(rows.length)}`;
  }
  function permissions() {
    if (!isAdmin()) return denied();
    return head('사용자 권한 관리', '사용자별 소속 부서와 조회·수정 권한을 지정합니다.') + `<div class="scope-note">${icon('shield')}<span>관리자 전용 화면입니다. ‘적용’을 누른 뒤 위의 권한 미리보기에서 해당 사용자로 전환해 보세요.</span></div><section class="panel"><div class="panel-head border"><div><h2>예시 사용자 ${state.users.length}명</h2><p>실제 계정을 생성하거나 초대하지 않는 화면 체험입니다.</p></div>${badge('관리자 전용')}</div><div class="tablewrap"><table class="permissions-table"><thead><tr><th>사용자</th><th>소속 부서</th><th>권한</th><th>접근 범위</th><th>변경</th></tr></thead><tbody>${state.users.map(u => u.role === 'admin' ? `<tr><td><strong>${u.name}</strong><span class="subline">가상 사용자</span></td><td>전체 부서</td><td>${badge('관리자')}</td><td>전체 조회 · 권한 관리</td><td><span class="muted">고정 예시</span></td></tr>` : `<tr data-user-row="${u.id}"><td><strong>${esc(u.name)}</strong><span class="subline">가상 사용자</span></td><td><select data-user-dept="${u.id}" aria-label="${esc(u.name)} 소속 부서">${DEPTS.map(d => `<option ${u.dept === d ? 'selected' : ''}>${d}</option>`).join('')}</select></td><td><select data-user-role="${u.id}" aria-label="${esc(u.name)} 권한">${['viewer', 'editor', 'none'].map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLES[r]}</option>`).join('')}</select></td><td>${u.role === 'none' ? '자료 접근 불가' : '선택한 자기 부서만'}</td><td><button class="button small" data-grant="${u.id}">적용</button></td></tr>`).join('')}</tbody></table></div></section><p class="compact-note" style="margin-top:16px">조회 전용 사용자는 자료를 변경할 수 없습니다. 수정 가능 사용자는 자기 부서 자료만 수정합니다.<br>관리자는 이 시범 화면에서 전체 조회와 권한 변경만 체험합니다. 삭제 및 추가 관리자 지정은 아직 정하지 않았습니다.</p><section class="panel"><div class="panel-head border"><h2>이 화면에서 바꾼 권한 이력</h2></div><div style="padding:0 23px 12px">${state.audit.length ? state.audit.slice().reverse().map(a => `<div class="audit"><time>${TODAY.replaceAll('-', '.')}</time><p>${esc(a)}</p></div>`).join('') : '<div class="empty">아직 변경한 권한이 없습니다.</div>'}</div></section>`;
  }
  function renderMain() {
    const focused = document.activeElement;
    const restoreSearch = focused?.id === 'searchInput';
    const cursor = restoreSearch ? focused.selectionStart : 0;
    if (actor().role === 'none') $('main').innerHTML = denied();
    else if (view === 'contracts') {
      $('main').innerHTML = head('계약·청구 관리', '기존 프로그램의 계약·지분·청구·수금·청구서 기능을 같은 가짜 용역에 연결했습니다.') + scopeNote() + '<iframe id="contractWorkspace" title="계약·청구 계산과 자료 관리" class="contract-workspace" sandbox="allow-scripts allow-same-origin allow-modals allow-downloads allow-popups"></iframe>';
      $('contractWorkspace').srcdoc = window.ContractWorkspaceHtml;
    }
    else $('main').innerHTML = view === 'dashboard' ? dashboard() : view === 'invoices' ? invoicesPage() : view === 'permissions' ? permissions() : ledger();
    if (restoreSearch && $('searchInput')) { $('searchInput').focus(); try { $('searchInput').setSelectionRange(cursor, cursor); } catch (_) {} }
  }
  function render() { renderChrome(); renderMain(); }
  function detail(id) {
    const p = state.projects.find(p => p.id === id);
    if (!canRead(p)) return toast('이 자료를 조회할 권한이 없습니다.');
    const inv = invoicesFor(p), billed = sum(inv, 'amount'), paid = sum(inv, 'paid');
    $('detailContent').innerHTML = `<div class="dialog-head"><div><div class="eyebrow">${p.code} · ${esc(p.dept)}</div><h2 id="detailTitle">${esc(p.name)}</h2></div><button class="icon-button" data-close="detailDialog" aria-label="닫기">×</button></div><div class="dialog-body"><div class="detail-facts"><div><span>전체 계약 · 백만원</span><b>${million(contract(p))}</b></div><div><span>계산서 누계 · 백만원</span><b>${million(billed)}</b></div><div><span>계산서 미수금 · 백만원</span><b>${million(billed - paid)}</b></div></div><p class="helper">${esc(p.client)} · 부가세 포함 예시 · 완료 예정 ${p.due.replaceAll('-', '.')}</p><div class="linked-flow"><div class="flow-card"><strong>설계 계약</strong><span>${money(p.design)}원</span><span>진행률 ${p.designProgress}% · ${progressStatus(p.designProgress)}</span></div><div class="flow-card"><strong>감리 계약</strong><span>${money(p.supervision)}원</span><span>진행률 ${p.supervisionProgress}% · ${progressStatus(p.supervisionProgress)}</span></div><div class="flow-card"><strong>계산서·수금</strong><span>계산서 ${inv.length}건</span><span>입금 ${money(paid)}원</span></div></div><p class="helper">공통 연결번호로 각 업무의 기록을 모았습니다. 아래 내역은 이 용역에 연결된 계산서만 표시합니다.</p><div class="detail-invoice tablewrap"><table><caption>연결된 계산서 내역</caption><thead><tr><th>구분 / 발행일</th><th class="num">금액 · 원</th><th class="num">입금액 · 원</th><th>상태</th></tr></thead><tbody>${inv.map(i => `<tr><td>${i.kind}<span class="subline">${i.issued}</span></td><td class="num">${money(i.amount)}</td><td class="num">${money(i.paid)}</td><td>${badge(invoiceStatus(i), colorFor(invoiceStatus(i)))}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">아직 계산서 기록이 없습니다.</td></tr>'}</tbody></table></div></div><div class="dialog-actions"><button class="button" data-close="detailDialog">닫기</button>${canEdit(p) ? `<button class="button primary" data-edit="${p.id}">용역 정보 수정</button>` : ''}</div>`;
    $('detailDialog').showModal();
  }
  function edit(id) {
    const p = state.projects.find(p => p.id === id);
    if (!canEdit(p)) return toast('이 자료를 수정할 권한이 없습니다.');
    closeDialogs();
    const form = $('editForm');
    ['id', 'name', 'design', 'supervision', 'designProgress', 'supervisionProgress'].forEach(k => form.elements[k].value = p[k]);
    $('editError').textContent = '';
    $('editDialog').showModal();
  }
  function newInvoice(linked = null) {
    if (actor().role !== 'editor') return toast('계산서 기록을 추가할 권한이 없습니다.');
    const ps = visibleProjects().filter(canEdit);
    if (!ps.length) return toast('기록을 연결할 용역이 없습니다.');
    $('invoiceForm').reset();
    $('invoiceForm').elements.projectId.innerHTML = ps.map(p => `<option value="${p.id}">${esc(p.name)} · ${p.code}</option>`).join('');
    $('invoiceClaimNote').textContent = linked ? '연결된 가짜 청구에서 전체 청구액을 가져왔습니다. 계산서 금액은 저장 전에 확인하세요. 청구 수금과 계산서 입금은 별도 기록입니다.' : '';
    if (linked) {
      const f = $('invoiceForm');
      f.elements.projectId.value = linked.projectId; f.elements.kind.value = linked.kind;
      f.elements.amount.value = linked.amount; f.elements.claimId.value = linked.claimId;
    }
    $('invoiceError').textContent = '';
    $('invoiceDialog').showModal();
  }
  function grant(id) {
    if (!isAdmin()) return toast('관리자만 권한을 변경할 수 있습니다.');
    const user = state.users.find(u => u.id === id);
    if (!user || user.role === 'admin') return;
    const dept = document.querySelector(`[data-user-dept="${id}"]`)?.value;
    const role = document.querySelector(`[data-user-role="${id}"]`)?.value;
    if (!DEPTS.includes(dept) || !['viewer', 'editor', 'none'].includes(role)) return;
    if (dept === user.dept && role === user.role) return toast('변경한 내용이 없습니다.');
    const old = `${user.dept} / ${ROLES[user.role]}`;
    user.dept = dept; user.role = role;
    state.audit.push(`${user.name}: ${old} → ${dept} / ${ROLES[role]}`);
    state.audit = state.audit.slice(-40);
    render(); persist('예시 사용자 권한을 변경했습니다');
  }
  document.addEventListener('click', event => {
    const close = event.target.closest('[data-close]');
    if (close) { $(close.dataset.close)?.close(); return; }
    const nav = event.target.closest('[data-view]');
    if (nav) {
      if (nav.dataset.view === 'permissions' && !isAdmin()) return toast('관리자 전용 화면입니다.');
      if (!NAV.some(n => n[0] === nav.dataset.view)) return;
      view = nav.dataset.view; resetFilters(); render(); window.scrollTo({ top: 0 }); return;
    }
    const details = event.target.closest('[data-detail]'); if (details) return detail(details.dataset.detail);
    const editor = event.target.closest('[data-edit]'); if (editor) return edit(editor.dataset.edit);
    const paged = event.target.closest('[data-page]'); if (paged && !paged.disabled) { page = Number(paged.dataset.page); renderMain(); return; }
    const newInv = event.target.closest('[data-new-invoice]'); if (newInv) return newInvoice();
    const granted = event.target.closest('[data-grant]'); if (granted) return grant(granted.dataset.grant);
    const paidBtn = event.target.closest('[data-paid]');
    if (paidBtn) {
      const i = state.invoices.find(i => i.id === paidBtn.dataset.paid);
      const p = i && state.projects.find(p => p.id === i.projectId);
      if (!i || !canEdit(p)) return toast('입금 내역을 수정할 권한이 없습니다.');
      if (i.paid === i.amount) return;
      i.paid = i.amount; renderMain(); persist('예시 계산서에 전액 입금을 기록했습니다');
    }
  });
  document.addEventListener('input', event => {
    if (event.target.id === 'searchInput') { query = event.target.value; page = 1; renderMain(); }
  });
  document.addEventListener('change', event => {
    if (event.target.id === 'persona') {
      if (!state.users.some(u => u.id === event.target.value)) return;
      actorId = event.target.value; department = ''; resetFilters(); closeDialogs();
      if (view === 'permissions' && !isAdmin()) view = 'dashboard';
      render(); toast(`${actor().name} 화면으로 전환했습니다. 실제 로그인이 아닌 시범 전환입니다.`);
    }
    if (event.target.id === 'departmentFilter') { department = DEPTS.includes(event.target.value) ? event.target.value : ''; page = 1; renderMain(); }
    if (event.target.id === 'statusFilter') { status = event.target.value; page = 1; renderMain(); }
  });
  $('editForm').addEventListener('submit', event => {
    event.preventDefault(); const f = event.currentTarget;
    const p = state.projects.find(p => p.id === f.elements.id.value);
    if (!canEdit(p)) { $('editError').textContent = '수정 권한이 없습니다.'; return; }
    const name = f.elements.name.value.trim();
    const design = Number(f.elements.design.value), supervision = Number(f.elements.supervision.value);
    const dp = Number(f.elements.designProgress.value), sp = Number(f.elements.supervisionProgress.value);
    if (!name || name.length > 80 || ![design, supervision].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 999999999999) || ![dp, sp].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) { $('editError').textContent = '용역명과 금액, 진행률을 확인해 주세요.'; return; }
    const inv = invoicesFor(p);
    if (sum(inv.filter(i => i.kind === '설계'), 'amount') > design || sum(inv.filter(i => i.kind === '감리'), 'amount') > supervision) { $('editError').textContent = '계약금액을 해당 업무의 계산서 누계보다 작게 줄일 수 없습니다.'; return; }
    Object.assign(p, { name, design, supervision, designProgress: dp, supervisionProgress: sp });
    $('editDialog').close(); renderMain(); persist('가짜 용역 정보를 저장했습니다');
  });
  $('invoiceForm').addEventListener('submit', event => {
    event.preventDefault(); const f = event.currentTarget;
    const p = state.projects.find(p => p.id === f.elements.projectId.value);
    if (!canEdit(p)) { $('invoiceError').textContent = '이 용역에 기록을 추가할 권한이 없습니다.'; return; }
    const amount = Number(f.elements.amount.value), kind = f.elements.kind.value;
    const issued = f.elements.issued.value, due = f.elements.due.value;
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 999999999999 || !['설계', '감리'].includes(kind) || !validDate(issued) || !validDate(due) || due < issued) { $('invoiceError').textContent = '금액과 날짜를 확인해 주세요. 입금 예정일은 발행일 이후여야 합니다.'; return; }
    const previous = sum(invoicesFor(p).filter(i => i.kind === kind), 'amount');
    if (amount + previous > (kind === '설계' ? p.design : p.supervision)) { $('invoiceError').textContent = '이 기록을 더하면 해당 업무의 계약금액을 초과합니다.'; return; }
    const number = state.invoices.length + 1;
    const claimId = f.elements.claimId.value;
    if (claimId) {
      const book = state.contractBook, x = book?.claims.find(x => x.id === claimId), c = x && book.contracts.find(c => c.id === x.contractId);
      if (!x || c.projectId !== p.id || c.serviceKind !== kind || state.invoices.some(i => i.contractClaimId === claimId)) { $('invoiceError').textContent = '연결 청구의 용역·업무 구분 또는 중복 여부를 확인하세요.'; return; }
    }
    state.invoices.push({ id: `demo-${Date.now()}-${number}`, number: `가상-계산서-${String(number).padStart(3, '0')}`, projectId: p.id, kind, amount, paid: 0, issued, due, ...(claimId ? {contractClaimId:claimId} : {}) });
    $('invoiceDialog').close(); page = 1; query = ''; status = ''; renderMain(); persist('가짜 계산서 기록을 추가했습니다');
  });
  $('resetDemo').addEventListener('click', () => $('resetDialog').showModal());
  $('confirmReset').addEventListener('click', () => {
    state = seed(); actorId = 'admin'; department = ''; view = 'dashboard'; resetFilters(); closeDialogs(); render(); persist('시범 화면의 예시 자료를 초기화했습니다');
  });
  window.ContractDemoBridge = window.createContractBridge({
    getState: () => state, replaceState: next => { state = next; }, actor, canRead, canEdit, departments: DEPTS, persist, toast,
    onInvoice: linked => { closeDialogs(); view = 'invoices'; resetFilters(); render(); newInvoice(linked); }
  });
  render();
})();
