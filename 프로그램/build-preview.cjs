'use strict';
// 설치 없이 더블클릭해 볼 수 있는 한 파일짜리 화면을 만든다.
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const css = read('styles.css');
const scripts = ['contract-workspace.js', 'contract-bridge.js', 'app.js', 'display-rules.js', 'workbench-start.js'];
const inline = scripts.map(name => '<script>\n' + read(name).replace(/<\/script/gi, '<\\/script') + '\n</script>').join('\n');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${css}\n</style>`)
  .replace('<link rel="stylesheet" href="workbench.css">', () => '<style>'+read('workbench.css')+'</style>')
  .replace(/<script defer src="(?:app|contract-workspace|contract-bridge|display-rules|workbench-start)\.js"><\/script>/g, '')
  .replace('</body>', () => inline + '\n</body>');
fs.writeFileSync(path.join(__dirname, '시범화면_열기.html'), html, 'utf8');
console.log('완성: 시범화면_열기.html');
