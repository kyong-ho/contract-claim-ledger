'use strict';
// 시범 화면 확인용. 같은 PC의 127.0.0.1에서 지정한 정적 파일만 제공한다.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const allowed = { '/': ['index.html', 'text/html; charset=utf-8'], '/index.html': ['index.html', 'text/html; charset=utf-8'], '/styles.css': ['styles.css', 'text/css; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/contract-workspace.js':['contract-workspace.js','text/javascript; charset=utf-8'], '/contract-bridge.js':['contract-bridge.js','text/javascript; charset=utf-8'], '/browser-check.html': ['docs/검사화면.html', 'text/html; charset=utf-8'], '/browser-check.js': ['docs/browser-check.js', 'text/javascript; charset=utf-8'], '/contract-check.html':['docs/계약청구_검사화면.html','text/html; charset=utf-8'], '/contract-check.js':['docs/contract-check.js','text/javascript; charset=utf-8'] };
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  const entry = allowed[pathname];
  if (req.method !== 'GET' || !entry) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(path.join(__dirname, entry[0]), (error, data) => {
    if (error) { res.writeHead(500); res.end('Read failed'); return; }
    res.writeHead(200, { 'Content-Type': entry[1], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(data);
  });
});
for(const [url,file,type] of [['/workbench.css','workbench.css','text/css'],['/display-rules.js','display-rules.js','text/javascript'],['/workbench-start.js','workbench-start.js','text/javascript']])allowed[url]=[file,type+'; charset=utf-8'];
server.listen(17863, '127.0.0.1', () => console.log('Preview: http://127.0.0.1:17863'));
