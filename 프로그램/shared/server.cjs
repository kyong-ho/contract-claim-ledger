'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Store,AppError,safeEqual}=require('./store.cjs');
const spreadsheetImport=require('./spreadsheet-import.cjs');
const runtimeConfig=require('./runtime-config.cjs');
const zlib=require('node:zlib');
const ROOT=path.resolve(__dirname,'..');
const assets=new Map([['styles.css','text/css'],['workbench.css','text/css'],['display-rules.js','text/javascript'],['contract-workspace.js','text/javascript']]);
function createServer(options={}){
 let publicOrigin=runtimeConfig.publicOrigin(options.publicOrigin||'');const secure=!!publicOrigin,attempts=new Map();
 const store=options.store||new Store(options.database||':memory:',{setupToken:options.setupToken});
 const demo=options.demo||null,cookieName=demo?'contract_demo_session':'session';
 if(demo&&publicOrigin)throw Error('가짜 체험은 이 PC 전용 주소에서만 실행합니다.');
 const fail=(s,m)=>{throw new AppError(s,m);};
 const server=http.createServer(async(req,res)=>{
  const origin=publicOrigin||'http://127.0.0.1:'+server.address().port;
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self' about: blob: data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"};
  const send=(code,value,type,extra={})=>{let bytes=Buffer.isBuffer(value)?value:Buffer.from(value);const gzip=String(req.headers['accept-encoding']||'').split(',').some(entry=>{const [name,...params]=entry.trim().split(';');return name==='gzip'&&!params.some(p=>/^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(p));});const encoding={};if(gzip&&bytes.length>2048){bytes=zlib.gzipSync(bytes);encoding['Content-Encoding']='gzip';}res.writeHead(code,{...headers,'Content-Type':type+'; charset=utf-8',Vary:'Accept-Encoding',...encoding,...extra});res.end(bytes);};
  const json=(code,value,extra={})=>send(code,JSON.stringify(value),'application/json',extra);
  const serve=(file,type)=>send(200,fs.readFileSync(file),type);
  try{
   const url=new URL(req.url,origin),route=url.pathname;
   if(options.temporaryShare&&req.headers['x-forwarded-proto']==='http'){res.writeHead(302,{...headers,Location:origin+url.pathname+url.search});res.end();return;}
   if(demo&&!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))fail(403,'가짜 체험은 이 PC에서만 접속합니다.');
   const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
   const cookie=value=>cookieName+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800'+(secure?'; Secure':'');
   const body=async()=>{let size=0,chunks=[];for await(const chunk of req){size+=chunk.length;if(size>4*1024*1024)fail(413,'한 번에 가져올 자료 양을 줄여 주세요.');chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');}catch{fail(400,'요청 내용이 올바르지 않습니다.');}};
   const auth=()=>store.authenticate(token);
   const writeOrigin=(binary=false)=>{if(req.headers.origin!==origin)fail(403,'이 프로그램 화면에서 다시 시도하세요.');if(!String(req.headers['content-type']||'').startsWith(binary?'application/octet-stream':'application/json'))fail(415,'화면에서 선택한 파일을 다시 확인하세요.');};
   const writeAuth=(binary=false)=>{writeOrigin(binary);const session=auth();if(!safeEqual(req.headers['x-csrf-token']||'',session.csrf))fail(403,'화면을 새로 연 뒤 다시 시도하세요.');return session.user;};
   const fileBody=async()=>{let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>20*1024*1024)fail(413,'파일 하나는 20MB까지 올릴 수 있습니다.');chunks.push(chunk);}return Buffer.concat(chunks);};
   const fileName=()=>{try{return decodeURIComponent(String(req.headers['x-file-name']||''));}catch{fail(422,'파일 이름을 확인하세요.');}};
   const limit=key=>{const now=Date.now(),entry=attempts.get(key);if(!entry||entry.until<now){attempts.set(key,{n:1,until:now+15*60*1000});return;}if(++entry.n>12)fail(429,'잠시 후 다시 로그인해 주세요.');};
   if(req.method==='GET'&&route==='/api/status')return json(200,{setupRequired:store.setupRequired(),service:'계약·청구 공동 사용',temporaryShare:options.temporaryShare?{expiresAt:options.temporaryShare.expiresAt}:null,demo:demo?{projectId:crypto.createHash('sha256').update(ROOT.toLowerCase()).digest('hex'),accounts:demo.accounts.map(({key,label,description})=>({key,label,description}))}:null});
   if(req.method==='POST'&&route==='/api/demo/session'&&demo){writeOrigin();const value=await body(),account=demo.accounts.find(a=>a.key===value.key);if(!account||store.user(account.userId).role==='none')fail(403,'체험할 계정을 선택하세요.');store.logout(token);const result=store.session(account.userId);return json(200,{user:result.user,csrf:result.csrf},{'Set-Cookie':cookie(result.token)});}
   if(req.method==='POST'&&['/api/auth/setup','/api/auth/login','/api/auth/activate'].includes(route)){
    writeOrigin();const value=await body();limit(req.socket.remoteAddress+':'+route+':'+String(value.username||''));
    const result=route.endsWith('/setup')?store.setup(value):route.endsWith('/login')?store.login(value.username,value.password):store.activate(value.token,value.password);
    return json(200,{user:result.user,csrf:result.csrf},{'Set-Cookie':cookie(result.token)});
   }
   if(req.method==='GET'&&route==='/api/session'){const s=auth();return json(200,{user:s.user,csrf:s.csrf});}
   if(req.method==='POST'&&route==='/api/auth/logout'){writeOrigin();store.logout(token);return json(200,{ok:true},{'Set-Cookie':cookieName+'=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'+(secure?'; Secure':'')});}
   if(req.method==='GET'&&route==='/api/state')return json(200,store.state(auth().user));
   if(req.method==='GET'&&route==='/api/revisions')return json(200,store.revisions(auth().user));
   const attachmentList=route.match(/^\/api\/contracts\/([^/]+)\/attachments$/);
   if(attachmentList&&req.method==='GET')return json(200,store.listAttachments(auth().user,decodeURIComponent(attachmentList[1])));
   if(attachmentList&&req.method==='POST'){const user=writeAuth(true);store.requireEditor(user);const id=decodeURIComponent(attachmentList[1]);store.read(user,id);const value={filename:fileName(),expectedVersion:Number(req.headers['x-record-version']),requestId:String(req.headers['x-request-id']||'')};return json(201,store.addAttachment(user,id,value,await fileBody()));}
   if(req.method==='GET'&&route.startsWith('/api/attachments/')){const file=store.attachment(auth().user,decodeURIComponent(route.slice('/api/attachments/'.length))),encoded=encodeURIComponent(file.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());res.writeHead(200,{...headers,'Content-Type':'application/octet-stream','Content-Length':file.size,'Content-Disposition':"attachment; filename*=UTF-8''"+encoded});res.end(Buffer.from(file.content));return;}
   if(req.method==='POST'&&route==='/api/import/preview'){const user=writeAuth(true);store.requireEditor(user);return json(200,spreadsheetImport.convert(fileName(),await fileBody()));}
   if(req.method==='GET'&&route==='/api/demo/bond-cases'&&demo?.bondCases)return json(200,demo.bondCases(store.state(auth().user).records));
   if(req.method==='GET'&&route.startsWith('/api/contracts/'))return json(200,store.read(auth().user,decodeURIComponent(route.slice('/api/contracts/'.length))));
   if(req.method==='POST'&&route==='/api/changes'){const user=writeAuth();return json(200,store.apply(user,await body()));}
   if(req.method==='GET'&&route==='/api/audit')return json(200,store.auditLog(auth().user,url.searchParams.get('recordId')));
   if(req.method==='POST'&&route==='/api/departments'){const user=writeAuth(),value=await body();return json(201,store.addDepartment(user,value.name));}
   if(req.method==='POST'&&route==='/api/users'){const user=writeAuth();return json(201,store.createUser(user,await body()));}
   if(req.method==='PATCH'&&route.startsWith('/api/users/')){const user=writeAuth();return json(200,store.updateUser(user,decodeURIComponent(route.slice('/api/users/'.length)),await body()));}
   if(req.method==='PATCH'&&route==='/api/numbering'){const user=writeAuth();return json(200,store.updateNumbering(user,await body()));}
   if(req.method==='GET'&&route.startsWith('/assets/')){
    const key=route.slice(8);if(!assets.has(key))fail(404,'파일을 찾지 못했습니다.');
    if(key==='contract-workspace.js'){
      const raw=fs.readFileSync(path.join(ROOT,key),'utf8');
      let html=JSON.parse(raw.trim().slice(raw.indexOf('=')+1).replace(/;\s*$/,''));
      html=html.replace('const reply=bridge.save(db,bridgeInfo.actorId,bridgeInfo.revision);','const reply=await bridge.save(db,bridgeInfo.actorId,bridgeInfo.revision);');
      html=html.replace('if(csvChanged||bondChanged||partnersChanged)saveDb();','if((csvChanged||bondChanged||partnersChanged)&&!parent.SharedRuntime)saveDb();');
      html=html.replace('if(ContractPartners.repairClaims(db,ClaimDocument.allocatePayment))partnersChanged=true;','if(!parent.SharedRuntime&&ContractPartners.repairClaims(db,ClaimDocument.allocatePayment))partnersChanged=true;');
      html=html.replaceAll('개 계약 · 현재 부서','개 계약 · 허용 범위');
      html=html.replace('let existing=db.contracts.find(c=>c.management_no===item.management_no&&c.service_name===item.service_name&&c.client===item.client&&c.contract_code===item.contract_code&&c.contract_seq===item.contract_seq);','item.sourceImport=true;item.externalNumber=item.contract_code;let existing=db.contracts.find(c=>c.management_no===item.management_no&&c.service_name===item.service_name&&c.client===item.client&&(c.externalNumber||c.contract_code)===item.contract_code&&c.contract_seq===item.contract_seq&&c.serviceKind===item.serviceKind&&c.department===item.department);');
      html=html.replace('let id=target.id;Object.assign(target,item,{id})','let id=target.id,contract_code=target.contract_code,number=target.number;Object.assign(target,item,{id,contract_code,number})');
      html=html.replace('현재 부서의 가짜 계약·청구와 연결 대장 기록을 지울까요? 다른 부서는 유지됩니다.','현재 조회 범위의 모든 계약·청구·계산서 기록을 삭제할까요? 업무부 계약팀의 전체 조회에서는 모든 부서에 적용됩니다.');
      html=html.replaceAll('브라우저 자동 저장은 막혀 있어 기록 파일에 연결해야 보존됩니다.','공용 저장에 실패했습니다. 오류 안내와 보관된 입력을 확인하세요.');
      html=html.replaceAll('현재는 가짜 자료가 상위 시범 화면과 같은 브라우저에 저장됩니다. 실제 공동 저장 기능은 연결 전입니다.','공용 저장소에 연결되어 있습니다. 저장할 때 서버에서 권한과 수정 차수를 확인합니다.');
      html=html.replaceAll('상위 시범 화면의 부서별 가짜 자료와 연결되어 있습니다. 가짜 기록은 JSON 파일로 저장하거나 다시 가져올 수 있습니다.','허용된 범위의 계약·청구 자료가 공용 저장소에 저장됩니다. JSON 내보내기는 계약·청구 참고용이며 계정·계산서를 포함한 전체 백업은 아닙니다.');
      send(200,'window.ContractWorkspaceHtml='+JSON.stringify(html)+';','text/javascript');return;
    }
    return serve(path.join(ROOT,key),assets.get(key));
   }
   if(req.method==='GET'&&route==='/client.js')return serve(path.join(__dirname,'client.js'),'text/javascript');
   if(req.method==='GET'&&route==='/files.js')return serve(path.join(__dirname,'files.js'),'text/javascript');
   if(req.method==='GET'&&['/csv-import.js','/import-workspace.js','/import-workspace.css'].includes(route))return serve(path.join(__dirname,route.slice(1)),route.endsWith('.css')?'text/css':'text/javascript');
   if(req.method==='GET'&&route==='/shared.css')return serve(path.join(__dirname,'shared.css'),'text/css');
   if(req.method==='GET'&&['/','/setup','/activate'].includes(route))return serve(path.join(__dirname,'index.html'),'text/html');
   fail(404,'요청한 내용을 찾지 못했습니다.');
  }catch(error){const code=error instanceof AppError?error.status:500;if(code===500)console.error('Request failed:',error.code||error.name);json(code,{error:code===500?'요청을 처리하지 못했습니다. 다시 시도하세요.':error.message,...(error.extra||{})});}
 });
 return {server,store,setPublicOrigin(value){const next=runtimeConfig.publicOrigin(value);if(!next||!secure)throw Error('HTTPS 공유 주소만 변경할 수 있습니다.');publicOrigin=next;}};
}
if(require.main===module){
 const cfg=runtimeConfig.resolveRuntime(),data=cfg.dataDirectory;fs.mkdirSync(data,{recursive:true});
 const keyFile=path.join(data,'setup-key.txt');
 let setupToken=process.env.ADMIN_SETUP_TOKEN;if(!setupToken){if(!fs.existsSync(keyFile))fs.writeFileSync(keyFile,crypto.randomBytes(32).toString('base64url'),{mode:0o600});setupToken=fs.readFileSync(keyFile,'utf8').trim();}
 const {host,port,publicOrigin}=cfg;
 const app=createServer({database:path.join(data,'shared.sqlite'),setupToken,publicOrigin});
 app.server.listen(port,host,()=>{console.log('계약청구관리대장 접속 주소: '+(publicOrigin||'http://127.0.0.1:'+port));if(app.store.setupRequired())console.log('최초 관리자 등록키 파일: '+keyFile);});
}
module.exports={createServer};
