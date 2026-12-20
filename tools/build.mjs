// 把 src/ 和 data/demo.json 打包成單一檔案 index.html
// 加上 --full 會把 private/data.json（含對話原文）一起包進 private/，那個資料夾不進 repo
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const full = process.argv.includes('--full');
const out = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'inline', loader: { '.json': 'json' } });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/index.html', 'utf8')
  .replace('/*STYLE*/', () => fs.readFileSync('src/style.css', 'utf8'))
  .replace('<!--FULL-->', () => (full ? `<script type="text/plain" id="full">${gzipSync(fs.readFileSync('private/data.json'), { level: 9 }).toString('base64')}</script>` : ''))
  .replace('/*SCRIPT*/', () => js);
const to = full ? 'private/聊天城_完整版.html' : 'index.html';
fs.writeFileSync(to, html);
console.log(`${to} ${(html.length / 1024).toFixed(0)} KB`);
