'use strict';
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..'),client=path.join(root,'shared/client.js'),start='/* SHEET_GRID_START */',end='/* SHEET_GRID_END */';
let text=fs.readFileSync(client,'utf8'),a=text.indexOf(start),b=text.indexOf(end);if(a>=0){if(b<a)throw Error('대장 모듈 경계 확인 필요');text=text.slice(0,a)+text.slice(b+end.length).replace(/^\s*\r?\n/,'');}
fs.writeFileSync(client,start+'\n'+fs.readFileSync(path.join(root,'shared/sheet-grid.js'),'utf8')+'\n'+end+'\n'+text);console.log('엑셀형 대장 모듈 연결 완료');
