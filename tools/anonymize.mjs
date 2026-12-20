// 用法：node tools/anonymize.mjs <LINE匯出.txt>
// 產生 data/demo.json：只留時段、光、類型、現象。沒有文字，也沒有名字。
import fs from 'node:fs';
import { parseLine } from '../src/parse.js';

const d = parseLine(fs.readFileSync(process.argv[2], 'utf8'));
const start = d.msgs[0].day;
const days = [];
const buf = Buffer.alloc(d.msgs.length * 3);
d.msgs.forEach((m, i) => {
  const off = m.day - start;
  if (!days.length || days[days.length - 1][0] !== off) days.push([off, 0]);
  days[days.length - 1][1]++;
  buf[i * 3] = Math.floor(m.min / 10);
  buf[i * 3 + 1] = m.p | (m.type << 4);
  buf[i * 3 + 2] = m.topics;
});
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/demo.json', JSON.stringify({ start, lights: d.people.map((p) => p.light), days, b64: buf.toString('base64') }));
console.log(`${d.msgs.length} 則、${days.length} 天、${d.people.length} 種光`);
