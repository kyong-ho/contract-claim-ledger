'use strict';
// 외부 확인용 가짜 자료 전용. 실제 저장소는 열지 않으며 역할 버튼으로 로그인하지 않는다.
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {createDemo}=require('./demo.cjs'),{createServer}=require('./server.cjs'),config=require('./runtime-config.cjs');
const randomPassword=()=>crypto.randomBytes(15).toString('base64url');
function passwordHash(password){if(typeof password!=='string'||password.length<16)throw Error('임시 비밀번호 길이를 확인하세요.');const salt=crypto.randomBytes(16).toString('hex');return salt+':'+crypto.scryptSync(password,salt,64).toString('hex');}
function createSharedDemo({publicOrigin,passwords={},expiresAt=new Date(Date.now()+8*60*60*1000).toISOString()}={}){
 const origin=config.publicOrigin(publicOrigin);if(!origin)throw Error('임시 HTTPS 접속 주소가 필요합니다.');
 const expiry=Date.parse(expiresAt);if(!Number.isFinite(expiry)||expiry<=Date.now()||expiry>Date.now()+24*60*60*1000)throw Error('공유 종료 시각을 확인하세요.');
 const seed=createDemo(),credentials=[];
 // 로컬 체험용 HTTP 서버는 실행하지 않고 가짜 저장소만 사용한다.
 for(const account of seed.accounts){
  if(account.key==='admin'){seed.store.db.prepare('UPDATE users SET role=?,password_hash=NULL,version=version+1 WHERE id=?').run('none',account.userId);continue;}
  const password=passwords[account.key]||randomPassword();
  seed.store.db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(passwordHash(password),account.userId);
  credentials.push({key:account.key,username:seed.store.user(account.userId).username,label:account.label,description:account.description,password});
 }
 const app=createServer({store:seed.store,publicOrigin:origin,temporaryShare:{expiresAt}});
 app.server.prependListener('request',(req,res)=>res.setHeader('X-Robots-Tag','noindex, nofollow'));
 return{...app,credentials,expiresAt,accounts:seed.accounts};
}
if(require.main===module){
 const prepare=process.argv[2]==='--prepare',filename=path.resolve(process.argv[prepare?3:2]||'');
 const permitted=path.resolve(__dirname,'../.share-run')+path.sep;
 if(!filename.startsWith(permitted))throw Error('임시 실행 정보 경로를 확인하세요.');
 if(prepare){const publicOrigin=config.publicOrigin(process.argv[4]);if(!publicOrigin)throw Error('공유 주소가 필요합니다.');const session={publicOrigin,port:17869,expiresAt:new Date(Date.now()+8*60*60*1000).toISOString(),passwords:Object.fromEntries(['editor1','editor2','viewerA','viewerB'].map(key=>[key,randomPassword()]))};fs.writeFileSync(filename,JSON.stringify(session,null,2),{mode:0o600});console.log('SHARE_SESSION_PREPARED');process.exit(0);}
 const session=JSON.parse(fs.readFileSync(filename,'utf8').replace(/^\uFEFF/,'')),app=createSharedDemo(session),port=config.port(session.port||17869);
 // 비밀번호와 계정별 URL은 표준 출력이나 외부 상태 응답에 남기지 않는다.
 app.server.listen(port,'127.0.0.1',()=>console.log('SHARE_READY '+session.publicOrigin));
 const tunnelLog=path.join(path.dirname(filename),'tunnel.stdout.log');
 fs.watchFile(tunnelLog,{interval:1500,persistent:false},()=>{try{const events=fs.readFileSync(tunnelLog,'utf8').split(/\r?\n/).flatMap(line=>{try{return[JSON.parse(line)];}catch{return[];}}),address=events.filter(e=>e.type==='run.localhost.tunnel.registered').at(-1)?.data?.address;if(!address||!/^[-a-z0-9.]+\.(?:lhr\.life|localhost\.run)$/.test(address))return;const next='https://'+address;if(next!==session.publicOrigin){app.setPublicOrigin(next);session.publicOrigin=next;fs.writeFileSync(filename,JSON.stringify(session,null,2));console.log('SHARE_ADDRESS_UPDATED '+next);}}catch{}});
 const expire=setTimeout(()=>{fs.unwatchFile(tunnelLog);app.server.closeAllConnections();app.server.close(()=>{app.store.close();process.exit(0);});},Date.parse(app.expiresAt)-Date.now());
 const stop=()=>{clearTimeout(expire);fs.unwatchFile(tunnelLog);app.server.closeAllConnections();app.server.close(()=>{app.store.close();process.exit(0);});};process.once('SIGTERM',stop);process.once('SIGINT',stop);
}
module.exports={createSharedDemo,randomPassword};
