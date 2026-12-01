'use strict';
const path=require('node:path'),fs=require('node:fs');
function publicOrigin(value=''){
 if(typeof value!=='string')throw Error('외부 접속 주소는 HTTPS 주소로 입력하세요.');
 const text=value.trim();if(!text)return'';
 let url;try{url=new URL(text);}catch{throw Error('외부 접속 주소를 확인하세요. 예: https://선택한호스트명');}
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('외부 주소는 https://호스트명 형식으로 입력하세요. 주소 뒤의 경로·검색값·로그인 정보는 넣지 않습니다.');
 return url.origin;
}
function port(value){const text=String(value??17866);if(!/^\d+$/.test(text)||Number(text)<1||Number(text)>65535)throw Error('실행 포트는 1~65535의 정수로 지정하세요.');return Number(text);}
function resolveRuntime(env=process.env,root=path.resolve(__dirname,'..')){
 const host=String(env.HOST||'127.0.0.1'),origin=publicOrigin(env.PUBLIC_ORIGIN||'');
 if(!['127.0.0.1','localhost','::1'].includes(host)&&!origin)throw Error('외부 서비스는 HTTPS PUBLIC_ORIGIN 설정이 필요합니다.');
 return{host,port:port(env.PORT),publicOrigin:origin,dataDirectory:path.resolve(root,env.CONTRACT_DATA_DIR||'shared/.data')};
}
function windowsConfig(filename,root=path.resolve(__dirname,'..')){
 const source=JSON.parse(fs.readFileSync(filename,'utf8').replace(/^\uFEFF/,''));
 const origin=publicOrigin(source.PublicOrigin);if(!origin)throw Error('공유서버설정.json의 PublicOrigin에 확정한 HTTPS 접속 주소를 입력해야 합니다. 아직 외부 공유를 시작하지 않았습니다.');
 if(typeof source.DataDirectory!=='string'||!source.DataDirectory.trim()||path.isAbsolute(source.DataDirectory))throw Error('DataDirectory는 프로그램 폴더 안의 상대 경로로 지정하세요.');
 const dataDirectory=path.resolve(root,source.DataDirectory),relative=path.relative(root,dataDirectory);
 if(!relative||relative.startsWith('..'+path.sep)||relative==='..'||path.isAbsolute(relative))throw Error('저장 폴더는 프로그램 폴더 안의 별도 하위 폴더로 지정하세요.');
 return{host:'127.0.0.1',port:port(source.Port),publicOrigin:origin,dataDirectory};
}
if(require.main===module){try{console.log(JSON.stringify(windowsConfig(process.argv[2])));}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={publicOrigin,port,resolveRuntime,windowsConfig};
