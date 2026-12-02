'use strict';
const {DatabaseSync}=require('node:sqlite');
const assignmentModel=require('./assignment-model.js');
const crypto=require('node:crypto');
class AppError extends Error{constructor(status,message,extra={}){super(message);this.status=status;this.extra=extra;}}
const fail=(status,message,extra)=>{throw new AppError(status,message,extra);};
const uuid=()=>crypto.randomUUID();
const hash=value=>crypto.createHash('sha256').update(String(value)).digest('hex');
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const clean=value=>JSON.parse(JSON.stringify(value));
const amount=value=>{if(!Number.isSafeInteger(value)||value<0||value>999999999999)fail(422,'금액은 0 이상의 정수로 입력하세요.');return value;};
const name=(value,max=160)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail(422,'이름과 입력 길이를 확인하세요.');return value.trim();};
const safeEqual=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y);};
const passwordHash=value=>{if(typeof value!=='string'||value.length<12||value.length>256)fail(422,'비밀번호는 12자 이상으로 입력하세요.');const salt=crypto.randomBytes(16).toString('hex');return salt+':'+crypto.scryptSync(value,salt,64).toString('hex');};
const passwordMatches=(value,stored)=>{try{const [salt,key]=stored.split(':');return safeEqual(crypto.scryptSync(String(value),salt,64).toString('hex'),key);}catch{return false;}};
class Store{
 constructor(filename,options={}){
  this.db=new DatabaseSync(filename);this.clock=options.clock||(()=>new Date());this.setupToken=options.setupToken||'';
  this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS departments(id TEXT PRIMARY KEY,name TEXT NOT NULL UNIQUE);
   CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL,password_hash TEXT,role TEXT NOT NULL CHECK(role IN ('admin','editor_all','viewer','none')),department_id TEXT REFERENCES departments(id),allowed_json TEXT NOT NULL DEFAULT '[]',version INTEGER NOT NULL DEFAULT 1);
   CREATE TABLE IF NOT EXISTS invites(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,used_at INTEGER);
   CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,department_id TEXT NOT NULL REFERENCES departments(id),kind TEXT NOT NULL,number TEXT NOT NULL UNIQUE,data_json TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,deleted_at TEXT);
   CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),data_json TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
   CREATE TABLE IF NOT EXISTS counters(year INTEGER NOT NULL,kind TEXT NOT NULL,value INTEGER NOT NULL,PRIMARY KEY(year,kind));
   CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,actor_id TEXT NOT NULL,action TEXT NOT NULL,record_id TEXT,version INTEGER,before_json TEXT,after_json TEXT);
   CREATE TABLE IF NOT EXISTS requests(actor_id TEXT NOT NULL,key TEXT NOT NULL,payload_hash TEXT NOT NULL,result_json TEXT NOT NULL,PRIMARY KEY(actor_id,key));`);
  this.db.exec('CREATE TABLE IF NOT EXISTS child_keys(type TEXT NOT NULL,id TEXT NOT NULL,record_id TEXT NOT NULL REFERENCES records(id),PRIMARY KEY(type,id)); CREATE TABLE IF NOT EXISTS source_keys(key TEXT PRIMARY KEY,record_id TEXT NOT NULL UNIQUE REFERENCES records(id));');
  this.db.exec('CREATE TABLE IF NOT EXISTS attachments(id TEXT PRIMARY KEY,record_id TEXT NOT NULL REFERENCES records(id),filename TEXT NOT NULL,byte_size INTEGER NOT NULL,sha256 TEXT NOT NULL,content BLOB NOT NULL,actor_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS attachments_record ON attachments(record_id);');
  this.db.prepare('INSERT OR IGNORE INTO departments(id,name) VALUES (?,?)').run('contract-team','업무부 계약팀');
  this.db.prepare('INSERT OR IGNORE INTO settings(id,data_json) VALUES (1,?)').run(JSON.stringify({designPrefix:'설',supervisionPrefix:'감',generalPrefix:'일',separator:'-',digits:6}));
 }
 now(){return this.clock().toISOString();}
 nowMs(){return this.clock().getTime();}
 year(){return Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric'}).format(this.clock()));}
 transaction(fn){this.db.exec('BEGIN IMMEDIATE');try{const result=fn();this.db.exec('COMMIT');return result;}catch(error){this.db.exec('ROLLBACK');throw error;}}
 audit(actor,action,id,version,before,after){this.db.prepare('INSERT INTO audit(at,actor_id,action,record_id,version,before_json,after_json) VALUES (?,?,?,?,?,?,?)').run(this.now(),actor.id,action,id||null,version||null,before?JSON.stringify(before):null,after?JSON.stringify(after):null);}
 publicUser(row){if(!row)return null;return{id:row.id,username:row.username,name:row.display_name,role:row.role,departmentId:row.department_id,allowedDepartmentIds:JSON.parse(row.allowed_json),version:row.version};}
 user(id){const u=this.publicUser(this.db.prepare('SELECT * FROM users WHERE id=?').get(id));if(!u)fail(401,'다시 로그인하세요.');return u;}
 requireAdmin(user){if(user.role!=='admin')fail(403,'관리자 권한이 필요합니다.');}
 requireEditor(user){if(user.role!=='editor_all'||user.departmentId!=='contract-team')fail(403,'업무부 계약팀의 수정 권한이 필요합니다.');}
 readable(user,record){return user.role==='admin'||user.role==='editor_all'||user.role==='viewer'&&user.allowedDepartmentIds.includes(record.department_id);}
 setupRequired(){return this.db.prepare('SELECT COUNT(*) AS n FROM users').get().n===0;}
 setup(value){return this.transaction(()=>{if(!this.setupRequired())fail(409,'관리자 등록은 이미 완료되었습니다.');if(!this.setupToken||!safeEqual(value.setupToken,this.setupToken))fail(403,'초기 등록키를 확인하세요.');const username=this.username(value.username),display=name(value.displayName,80),id=uuid(),ph=passwordHash(value.password);this.db.prepare('INSERT INTO users(id,username,display_name,password_hash,role,department_id,allowed_json) VALUES (?,?,?,?,?,?,?)').run(id,username,display,ph,'admin','contract-team','[]');this.audit({id},'admin-setup',null,null,null,null);return this.session(id);});}
 username(value){if(typeof value!=='string'||!/^[a-z0-9_.-]{3,50}$/.test(value))fail(422,'아이디는 영문 소문자·숫자·밑줄·점·하이픈으로 3~50자 입력하세요.');return value;}
 login(username,password){const row=this.db.prepare('SELECT * FROM users WHERE username=?').get(String(username));if(!row?.password_hash||!passwordMatches(password,row.password_hash))fail(401,'아이디와 비밀번호를 확인하세요.');if(row.role==='none')fail(403,'접근 권한이 회수된 계정입니다.');return this.session(row.id);}
 session(userId){const token=crypto.randomBytes(32).toString('base64url'),csrf=crypto.randomBytes(24).toString('base64url');this.db.prepare('INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES (?,?,?,?)').run(hash(token),userId,csrf,this.nowMs()+8*60*60*1000);return{token,csrf,user:this.user(userId)};}
 authenticate(token){if(!token)fail(401,'로그인이 필요합니다.');const s=this.db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires_at>?').get(hash(token),this.nowMs());if(!s)fail(401,'로그인이 만료되었습니다. 다시 로그인하세요.');const user=this.user(s.user_id);if(user.role==='none')fail(403,'접근 권한이 회수되었습니다.');return{user,csrf:s.csrf};}
 logout(token){this.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token));}
 departments(){return this.db.prepare('SELECT id,name FROM departments ORDER BY name').all();}
 addDepartment(user,label){this.requireAdmin(user);return this.transaction(()=>{const id=uuid(),n=name(label,80);if(this.db.prepare('SELECT id FROM departments WHERE name=?').get(n))fail(409,'같은 부서가 이미 있습니다.');this.db.prepare('INSERT INTO departments(id,name) VALUES (?,?)').run(id,n);this.audit(user,'department-create',id,1,null,{name:n});return{id,name:n};});}
 permissions(value){const role=value.role;if(!['editor_all','viewer','none'].includes(role))fail(422,'권한을 확인하세요.');if(!Array.isArray(value.allowedDepartmentIds))fail(422,'조회 부서를 확인하세요.');const ids=[...new Set(value.allowedDepartmentIds)];if(ids.length>100||ids.some(id=>typeof id!=='string'||!this.db.prepare('SELECT id FROM departments WHERE id=?').get(id)))fail(422,'조회 부서를 확인하세요.');return{role,departmentId:role==='editor_all'?'contract-team':value.departmentId||null,allowed:role==='viewer'?ids:[]};}
 createUser(user,value){this.requireAdmin(user);return this.transaction(()=>{const p=this.permissions(value),id=uuid(),username=this.username(value.username);if(this.db.prepare('SELECT id FROM users WHERE username=?').get(username))fail(409,'이미 사용 중인 아이디입니다.');this.db.prepare('INSERT INTO users(id,username,display_name,role,department_id,allowed_json) VALUES (?,?,?,?,?,?)').run(id,username,name(value.displayName,80),p.role,p.departmentId,JSON.stringify(p.allowed));const token=crypto.randomBytes(32).toString('base64url');this.db.prepare('INSERT INTO invites(token_hash,user_id,expires_at) VALUES (?,?,?)').run(hash(token),id,this.nowMs()+24*60*60*1000);this.audit(user,'user-create',id,1,null,{username,role:p.role,allowed:p.allowed});return{user:this.user(id),activationToken:token};});}
 activate(token,password){return this.transaction(()=>{const invite=this.db.prepare('SELECT * FROM invites WHERE token_hash=? AND used_at IS NULL AND expires_at>?').get(hash(token),this.nowMs());if(!invite)fail(403,'등록 링크가 만료되었거나 이미 사용되었습니다.');const u=this.user(invite.user_id);if(u.role==='none')fail(403,'계정 권한을 확인하세요.');this.db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(passwordHash(password),u.id);this.db.prepare('UPDATE invites SET used_at=? WHERE token_hash=?').run(this.nowMs(),hash(token));return this.session(u.id);});}
 updateUser(user,id,value){this.requireAdmin(user);return this.transaction(()=>{const before=this.user(id);if(before.role==='admin')fail(403,'초기 관리자의 권한은 이 화면에서 변경하지 않습니다.');if(value.expectedVersion!==before.version)fail(409,'다른 관리자가 먼저 변경했습니다.',{latest:before});const p=this.permissions(value);this.db.prepare('UPDATE users SET role=?,department_id=?,allowed_json=?,version=version+1 WHERE id=? AND version=?').run(p.role,p.departmentId,JSON.stringify(p.allowed),id,before.version);this.audit(user,'permission-change',id,before.version+1,before,this.user(id));return this.user(id);});}
 numbering(user){this.requireAdmin(user);const row=this.db.prepare('SELECT * FROM settings WHERE id=1').get();return{...JSON.parse(row.data_json),version:row.version};}
 updateNumbering(user,value){this.requireAdmin(user);return this.transaction(()=>{const before=this.numbering(user);if(value.expectedVersion!==before.version)fail(409,'번호 규칙이 먼저 변경되었습니다.',{latest:before});const p={designPrefix:name(value.designPrefix,8),supervisionPrefix:name(value.supervisionPrefix,8),generalPrefix:name(value.generalPrefix??before.generalPrefix??'일',8),separator:value.separator,digits:Number(value.digits)};if(new Set([p.designPrefix,p.supervisionPrefix,p.generalPrefix]).size!==3||!['-','/',''].includes(p.separator)||!Number.isInteger(p.digits)||p.digits<3||p.digits>10||/[\r\n]/.test(p.designPrefix+p.supervisionPrefix+p.generalPrefix))fail(422,'접두어·구분자·번호 자릿수를 확인하세요.');this.db.prepare('UPDATE settings SET data_json=?,version=version+1 WHERE id=1').run(JSON.stringify(p));this.audit(user,'number-rule',null,before.version+1,before,p);return this.numbering(user);});}
 importNumber(value,kind){const number=name(value,100);if(/[\x00-\x1f]/.test(number))fail(422,'CSV 계약번호를 확인하세요.');if(this.db.prepare('SELECT id FROM records WHERE number=?').get(number))fail(409,'CSV 계약번호가 이미 저장되었습니다. 최신 자료로 다시 확인하세요.');const m=number.match(/((?:19|20)\d{2})[-/ ]?(\d+)$/);if(m&&Number.isSafeInteger(Number(m[2])))this.db.prepare('INSERT INTO counters(year,kind,value) VALUES (?,?,?) ON CONFLICT(year,kind) DO UPDATE SET value=MAX(value,excluded.value)').run(Number(m[1]),kind,Number(m[2]));return number;}
 allocate(kind){const year=this.year(),cfg=JSON.parse(this.db.prepare('SELECT data_json FROM settings WHERE id=1').get().data_json);this.db.prepare('INSERT INTO counters(year,kind,value) VALUES (?,?,1) ON CONFLICT(year,kind) DO UPDATE SET value=value+1').run(year,kind);const n=this.db.prepare('SELECT value FROM counters WHERE year=? AND kind=?').get(year,kind).value;if(String(n).length>cfg.digits)fail(422,'계약번호 자릿수를 늘려 주세요.');return[(kind==='설계'?cfg.designPrefix:kind==='감리'?cfg.supervisionPrefix:(cfg.generalPrefix||'일')),year,String(n).padStart(cfg.digits,'0')].join(cfg.separator);}
 row(id){return this.db.prepare('SELECT * FROM records WHERE id=?').get(id);}
 pack(row){return{id:row.id,departmentId:row.department_id,number:row.number,kind:row.kind,version:row.version,data:JSON.parse(row.data_json)};}
 read(user,id){const row=this.row(id);if(!row||row.deleted_at||!this.readable(user,row))fail(404,'조회할 수 있는 계약이 없습니다.');return this.pack(row);}
 state(user){const rows=this.db.prepare('SELECT * FROM records WHERE deleted_at IS NULL ORDER BY number DESC').all().filter(row=>this.readable(user,row));return{user,departments:this.departments(),records:rows.map(row=>this.pack(row)),users:user.role==='admin'?this.db.prepare('SELECT * FROM users ORDER BY username').all().map(row=>this.publicUser(row)):undefined,numbering:user.role==='admin'?this.numbering(user):undefined};}
 revisions(user){return this.db.prepare('SELECT id,department_id,version FROM records WHERE deleted_at IS NULL ORDER BY id').all().filter(row=>this.readable(user,row)).map(({id,version})=>({id,version}));}
 validate(data,departmentId,kind,previous){
  if(!data||typeof data!=='object'||!data.contract||!Array.isArray(data.claims)||!Array.isArray(data.invoices)||data.claims.length>5000||data.invoices.length>5000)fail(422,'계약·청구·계산서 자료 구조를 확인하세요.');
  const d=clean(data),c=d.contract;c.service_name=name(c.service_name);c.client=typeof c.client==='string'?c.client.slice(0,160):'';c.amount=amount(c.amount);c.advance=amount(Number(c.advance||0));if(c.advance>c.amount)fail(422,'선금은 계약금액을 초과할 수 없습니다.');c.serviceKind=kind;
  const dept=this.db.prepare('SELECT name FROM departments WHERE id=?').get(departmentId);if(!dept)fail(422,'조회 담당 부서를 지정하세요.');c.department=dept.name;
  for(const key of ['originalContractNumber','procurementType','leadDepartment','assignee'])if(c[key]!=null&&(typeof c[key]!=='string'||c[key].length>160))fail(422,'업무 대장 입력 길이를 확인하세요.');
  if(c.ledgerSerial!=null&&c.ledgerSerial!==''&&(!Number.isSafeInteger(c.ledgerSerial)||c.ledgerSerial<1||c.ledgerSerial>99999999))fail(422,'순번은 1 이상의 정수로 입력하세요.');
  for(const key of ['contractDate','startDate','suspendedDate','resumedDate','completionDate'])if(c[key]!=null&&c[key]!==''){const date=c[key];if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)fail(422,'업무 일자를 올바른 날짜로 입력하세요.');}
  if(!Array.isArray(c.partners)||c.partners.length>30)fail(422,'공동도급사 목록을 확인하세요.');
  for(const p of c.partners){if(typeof p.name!=='string'||p.name.length>100||!Number.isFinite(Number(p.rate))||Number(p.rate)<0||Number(p.rate)>100)fail(422,'업체 이름과 지분율을 확인하세요.');if(p.shareAmount!=null)amount(Number(p.shareAmount));delete p.editing;}
   const ids=new Set();let progress=0;
  for(const x of d.claims){if(typeof x.id!=='string'||ids.has(x.id)||!['선금','기성','준공'].includes(x.kind))fail(422,'청구 연결번호와 종류를 확인하세요.');ids.add(x.id);x.amount=amount(x.amount);x.settlement=amount(Number(x.settlement||0));x.payment=amount(Number(x.payment||0));if(!x.amount||x.amount>c.amount||x.settlement>x.amount||x.payment>x.amount-x.settlement)fail(422,'청구·정산·입금 금액을 확인하세요.');if(x.kind!=='선금')progress+=x.amount;x.contractId=c.id;if(x.userCreated&&(c.partnerNeedsReview||!c.partners.length||Math.abs(c.partners.reduce((s,p)=>s+Number(p.rate),0)-100)>.05))fail(422,'회사별 전체 지분율을 먼저 확인하세요.');}
  if(progress>c.amount)fail(422,'기성·준공 청구 누계가 계약금액을 초과합니다.');
  let billed=0;const invoiceIds=new Set(),linked=new Set();
  for(const i of d.invoices){if(typeof i.id!=='string'||invoiceIds.has(i.id))fail(422,'계산서 연결번호를 확인하세요.');invoiceIds.add(i.id);i.amount=amount(i.amount);i.paid=amount(Number(i.paid||0));if(!i.amount||i.paid>i.amount)fail(422,'계산서 금액과 입금액을 확인하세요.');if(i.claimId){if(!ids.has(i.claimId)||linked.has(i.claimId))fail(422,'청구 연결이 잘못되었거나 중복되었습니다.');linked.add(i.claimId);}billed+=i.amount;}
  if(billed>c.amount)fail(422,'계산서 누계가 계약금액을 초과합니다.');
  try{assignmentModel.validate(d,previous);}catch(error){fail(422,error.message);}
  return d;
 }
 apply(user,value){this.requireEditor(user);const key=value.requestId;if(typeof key!=='string'||key.length<8||key.length>100)fail(422,'저장 요청 번호를 확인하세요.');if(!Array.isArray(value.changes)||!value.changes.length||value.changes.length>2000)fail(422,'저장할 변경 내용을 확인하세요.');const payloadHash=hash(canonical(value.changes));
  return this.transaction(()=>{
   const old=this.db.prepare('SELECT * FROM requests WHERE actor_id=? AND key=?').get(user.id,key);if(old){if(old.payload_hash!==payloadHash)fail(409,'같은 요청 번호에 다른 내용을 저장할 수 없습니다.');return JSON.parse(old.result_json);}
   const seen=new Set(),conflicts=[];
   for(const change of value.changes){if(typeof change.id!=='string'||change.id.length>120||seen.has(change.id)||!Number.isSafeInteger(change.expectedVersion)||change.expectedVersion<0)fail(422,'계약 연결번호와 수정 차수를 확인하세요.');seen.add(change.id);const row=this.row(change.id);if(row&&row.version!==change.expectedVersion||!row&&change.expectedVersion!==0)conflicts.push({id:change.id,latest:row&&!row.deleted_at?this.pack(row):null,deleted:!!row?.deleted_at});else if(row?.deleted_at)conflicts.push({id:change.id,latest:null,deleted:true});}
   if(conflicts.length)fail(409,'다른 사용자가 먼저 수정했습니다. 내 입력은 보관되어 있습니다.',{conflicts});
   const saved=[];
   for(const change of value.changes){const row=this.row(change.id);if(change.delete){if(!row)fail(404,'계약을 찾지 못했습니다.');this.db.prepare('UPDATE records SET deleted_at=?,version=version+1 WHERE id=? AND version=?').run(this.now(),row.id,row.version);this.audit(user,'contract-delete',row.id,row.version+1,JSON.parse(row.data_json),null);saved.push({id:row.id,deleted:true,version:row.version+1});continue;}
    const kind=change.kind||row?.kind;if(!['설계','감리','일반'].includes(kind)||row&&kind!==row.kind)fail(422,'설계·감리·일반 구분을 확인하세요.');
    if(!change.data?.contract)fail(422,'계약 자료를 확인하세요.');
    const dept=change.departmentId||row?.department_id||'contract-team';let d=clean(change.data),number;
    if(row){number=row.number;if(d.contract.contract_code!==number||d.contract.number&&d.contract.number!==number)fail(422,'관리 계약번호는 일반 수정에서 바꾸지 않습니다.');}
    else{number=change.importNumber===undefined?this.allocate(kind):this.importNumber(change.importNumber,kind);d.contract.externalNumber=d.contract.externalNumber||d.contract.contract_code||'';}
    const sourceKey=!row&&d.contract.sourceImport?hash(canonical([kind,dept,d.contract.management_no||'',d.contract.externalNumber||'',d.contract.contract_seq||'',d.contract.service_name||'',d.contract.client||''])):null;
    if(sourceKey&&this.db.prepare('SELECT record_id FROM source_keys WHERE key=?').get(sourceKey))fail(409,'같은 CSV 계약을 다른 사용자가 먼저 등록했습니다. 화면을 새로 연 뒤 다시 가져오세요.');
    d.contract.id=change.id;d.contract.contract_code=number;d.contract.number=number;d.contract.projectId=d.contract.projectId||uuid();d=this.validate(d,dept,kind,row?JSON.parse(row.data_json):undefined);const version=(row?.version||0)+1;
    if(row)this.db.prepare('UPDATE records SET department_id=?,data_json=?,version=? WHERE id=? AND version=?').run(dept,JSON.stringify(d),version,row.id,row.version);
    else this.db.prepare('INSERT INTO records(id,department_id,kind,number,data_json,version) VALUES (?,?,?,?,?,?)').run(change.id,dept,kind,number,JSON.stringify(d),version);
    if(sourceKey)this.db.prepare('INSERT INTO source_keys(key,record_id) VALUES (?,?)').run(sourceKey,change.id);
    this.db.prepare('DELETE FROM child_keys WHERE record_id=?').run(change.id);
    for(const [type,list] of [['claim',d.claims],['invoice',d.invoices]])for(const item of list){if(this.db.prepare('SELECT record_id FROM child_keys WHERE type=? AND id=?').get(type,item.id))fail(422,'다른 계약에 이미 연결된 기록 번호입니다.');this.db.prepare('INSERT INTO child_keys(type,id,record_id) VALUES (?,?,?)').run(type,item.id,change.id);}
    this.audit(user,row?'contract-update':'contract-create',change.id,version,row?JSON.parse(row.data_json):null,d);saved.push(this.pack(this.row(change.id)));
   }
   const result={saved};this.db.prepare('INSERT INTO requests(actor_id,key,payload_hash,result_json) VALUES (?,?,?,?)').run(user.id,key,payloadHash,JSON.stringify(result));return result;
  });
 }
 auditLog(user,id){if(id)this.read(user,id);else if(!['admin','editor_all'].includes(user.role))fail(403,'전체 변경 이력 조회 권한이 없습니다.');const sql='SELECT a.id,a.at,a.actor_id,u.display_name AS actorName,a.action,a.record_id,a.version,a.before_json,a.after_json FROM audit a JOIN users u ON u.id=a.actor_id';const rows=id?this.db.prepare(sql+' WHERE a.record_id=? ORDER BY a.id DESC LIMIT 100').all(id):this.db.prepare(sql+' ORDER BY a.id DESC LIMIT 100').all();return rows.map(row=>{const before=row.before_json?JSON.parse(row.before_json):{},after=row.after_json?JSON.parse(row.after_json):{},fields=[];for(const [key,label] of [['service_name','용역명'],['client','발주처'],['amount','계약금액'],['partners','지분'],['externalNumber','발주처 계약번호'],['assignments','분장·분장 청구·수금']])if(canonical(before.contract?.[key])!==canonical(after.contract?.[key]))fields.push(label);if(canonical(before.claims)!==canonical(after.claims))fields.push('청구 내역');if(canonical(before.invoices)!==canonical(after.invoices))fields.push('계산서·입금 내역');if(before.attachment||after.attachment)fields.push('첨부파일');delete row.before_json;delete row.after_json;return{...row,fields};});}
 listAttachments(user,id){this.read(user,id);return this.db.prepare('SELECT a.id,a.record_id AS recordId,a.filename,a.byte_size AS size,a.sha256,a.created_at AS createdAt,u.display_name AS actorName FROM attachments a JOIN users u ON u.id=a.actor_id WHERE a.record_id=? ORDER BY a.created_at DESC,a.id').all(id);}
 attachment(user,id){const row=this.db.prepare('SELECT record_id FROM attachments WHERE id=?').get(id);if(!row)fail(404,'첨부파일을 찾지 못했습니다.');this.read(user,row.record_id);return this.db.prepare('SELECT filename,byte_size AS size,content FROM attachments WHERE id=?').get(id);}
 addAttachment(user,id,value,content){
  this.requireEditor(user);this.read(user,id);
  if(typeof value.filename!=='string'||!value.filename.trim()||value.filename.length>180||/[<>:"/\\|?*\x00-\x1f]/.test(value.filename)||! /\.(pdf|hwp|hwpx|doc|docx|xls|xlsx|csv|png|jpe?g|txt)$/i.test(value.filename))fail(422,'PDF·한글·문서·엑셀·CSV·사진·텍스트 파일을 선택하세요.');
  if(!Buffer.isBuffer(content)||!content.length||content.length>20*1024*1024)fail(413,'빈 파일은 저장할 수 없으며 파일 하나는 20MB까지입니다.');
  if(typeof value.requestId!=='string'||value.requestId.length<8||value.requestId.length>100||!Number.isSafeInteger(value.expectedVersion))fail(422,'파일 저장 요청을 다시 확인하세요.');
  const sha256=crypto.createHash('sha256').update(content).digest('hex'),payloadHash=hash(canonical({id,...value,sha256,size:content.length}));
  return this.transaction(()=>{
   const old=this.db.prepare('SELECT * FROM requests WHERE actor_id=? AND key=?').get(user.id,value.requestId);if(old){if(old.payload_hash!==payloadHash)fail(409,'같은 요청 번호에 다른 파일을 저장할 수 없습니다.');return JSON.parse(old.result_json);}
   const record=this.read(user,id);if(record.version!==value.expectedVersion)fail(409,'다른 화면에서 계약이 변경되었습니다. 입력을 확인한 뒤 자료를 새로고침하고 다시 첨부하세요.');
   const totals=this.db.prepare('SELECT COUNT(*) AS n,COALESCE(SUM(byte_size),0) AS bytes FROM attachments WHERE record_id=?').get(id);if(totals.n>=30||totals.bytes+content.length>100*1024*1024)fail(422,'계약별 첨부는 30개·합계 100MB까지입니다.');
   const fileId=uuid(),at=this.now(),version=record.version+1;
   this.db.prepare('INSERT INTO attachments(id,record_id,filename,byte_size,sha256,content,actor_id,created_at) VALUES (?,?,?,?,?,?,?,?)').run(fileId,id,value.filename,content.length,sha256,content,user.id,at);
   this.db.prepare('UPDATE records SET version=? WHERE id=? AND version=?').run(version,id,record.version);
   this.audit(user,'attachment-add',id,version,null,{attachment:{id:fileId,filename:value.filename,size:content.length}});
   const result={attachment:{id:fileId,recordId:id,filename:value.filename,size:content.length,sha256,createdAt:at,actorName:user.name},recordVersion:version};
   this.db.prepare('INSERT INTO requests(actor_id,key,payload_hash,result_json) VALUES (?,?,?,?)').run(user.id,value.requestId,payloadHash,JSON.stringify(result));return result;
  });
 }
 close(){this.db.close();}
}
module.exports={Store,AppError,hash,safeEqual};
