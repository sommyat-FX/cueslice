/* Produce the demo script and one portable offline HTML file. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
const read = file => fs.readFileSync(file, 'utf8');
const demo = JSON.stringify(read('examples/lagos.srt')).replaceAll('<', '\\u003c');
fs.writeFileSync('src/demo.js', '// Generated from examples/lagos.srt\nconst demoText = ' + demo + ';\n');
let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, file) =>
  '<style>\n' + read(file) + '</style>');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, file) =>
  '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '</script>');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/CueSlice.html', html);
