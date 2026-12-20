// 讀 LINE 匯出的 .txt，轉成城市用得到的資料。全部在本機執行，不連網。
import { LIGHTS, assignLights } from './lights.js';

// 對話裡的「現象」。順序就是 topics 的位元順序。
export const TOPICS = [
  { key: 'smoke', name: '吃飯', building: '飯桌', verb: '聊到吃的', re: /吃|晚餐|宵夜|便當|火鍋|滷肉|羊肉|飲料|咖啡|好餓|餐廳|外送|炸雞/ },
  { key: 'spark', name: '笑死', building: '笑死', verb: '笑出來', re: /笑死|好笑|哈哈|笑爛|笑到/ },
  { key: 'traffic', name: '車', building: '車庫', verb: '聊到車', re: /車|f1|賽道|引擎|馬力|forza|motogp|bmw|輪胎/i },
  { key: 'radio', name: 'AI', building: 'AI ', verb: '聊到 AI', re: /\bai\b|[^a-z]ai[^a-z]|gpt|claude|gemini|opus|deepseek|kimi|模型|token|openai/i },
  { key: 'bell', name: '學校', building: '下課', verb: '聊到學校', re: /老師|教授|作業|畢業|上課|學校|系館|報告|評圖|設計|研究所|學長|學姊/ },
  { key: 'tide', name: '股市', building: '開盤', verb: '聊到錢', re: /股|美金|買進|槓桿|漲|跌|台積|投資|比特幣|牛市|\betf\b|\bbtc\b|\bipo\b/i },
  { key: 'market', name: '玩樂', building: '玩樂', verb: '聊到玩的', re: /遊戲|電影|動畫|imax|\bgta\b|演唱會|steam|看片|影集|漫畫|羽球/i },
];
export const TYPE = { text: 0, photo: 1, sticker: 2, file: 3, link: 4, callStart: 5, callEnd: 6 };

const DAY = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})(?:[（(\s].*)?$/;
const MSG = /^(上午|下午)?(\d{1,2}):(\d{2})\t([^\t]*)(?:\t([\s\S]*))?$/;

function tag(m, type) {
  m.type = type;
  const body = m.text.replace(/https?:\/\/\S+/g, '');
  m.topics = type === TYPE.text || type === TYPE.link
    ? TOPICS.reduce((b, t, i) => (t.re.test(body) ? b | (1 << i) : b), 0) : 0;
  return body;
}
const newStat = (who) => ({ who, n: 0, late: 0, eve: 0, day: 0, len: 0, type: [0, 0, 0, 0, 0, 0, 0], topic: TOPICS.map(() => 0) });
function count(s, m, body) {
  s.n++; s.type[m.type]++; s.len += body.length;
  if (m.min < 360) s.late++; else if (m.min >= 1080) s.eve++; else s.day++;
  TOPICS.forEach((_, i) => { if (m.topics >> i & 1) s.topic[i]++; });
}

// 已經換好綽號的完整版資料：{ names, msgs: [[日, 分, 人, 類型, 內文]], titles }
export function unpackFull(d) {
  const stats = d.names.map((_, i) => newStat(i));
  const msgs = d.msgs.map(([day, min, p, ty, text]) => {
    const m = { day, min, p, text };
    count(stats[p], m, tag(m, ty >= 0 ? ty : typeOf(text)));
    return m;
  });
  const map = assignLights(stats.filter((s) => s.n));
  return { people: d.names.map((name, i) => ({ name, light: map.get(i) })), msgs: stableByDay(msgs), titles: d.titles, hasText: true };
}

function typeOf(s) {
  if (/^\[(照片|圖片)\]/.test(s)) return TYPE.photo;
  if (/^\[貼圖\]/.test(s)) return TYPE.sticker;
  if (/^\[(影片|檔案|語音訊息)\]/.test(s)) return TYPE.file;
  if (/通話已開始/.test(s)) return TYPE.callStart;
  if (/通話已結束/.test(s)) return TYPE.callEnd;
  if (/https?:\/\//.test(s)) return TYPE.link;
  return TYPE.text;
}

export function parseLine(raw) {
  const lines = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const msgs = [];
  let day = null;
  for (const l of lines) {
    let m = DAY.exec(l);
    if (m) { day = Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5; continue; }
    if (day === null) continue;
    m = MSG.exec(l);
    if (m) {
      if (m[5] === undefined) continue; // 系統訊息
      let h = +m[2];
      if (m[1] === '下午' && h < 12) h += 12;
      if (m[1] === '上午' && h === 12) h = 0;
      msgs.push({ day, min: h * 60 + +m[3], who: m[4].trim(), text: m[5] });
    } else if (msgs.length && l.trim()) msgs[msgs.length - 1].text += '\n' + l;
  }
  if (!msgs.length) throw new Error('empty');

  // 「51077某某」和「某某」是同一個人：數字前綴視為改過暱稱
  const names = new Set(msgs.map((m) => m.who));
  const alias = {};
  for (const n of names) {
    const base = n.replace(/^\d+\s*/, '');
    alias[n] = base && base !== n && names.has(base) ? base : n;
  }
  const tally = new Map();
  for (const m of msgs) {
    m.who = alias[m.who];
    const body = tag(m, typeOf(m.text));
    let s = tally.get(m.who);
    if (!s) tally.set(m.who, (s = newStat(m.who)));
    count(s, m, body);
  }
  const map = assignLights([...tally.values()]);
  const order = [...new Set(map.values())];
  const people = order.map((id) => ({ light: id }));
  for (const m of msgs) m.p = order.indexOf(map.get(m.who));

  // 內文裡的成員名字一律換成特徵代稱
  const swaps = [];
  for (const n of names) {
    const light = LIGHTS[map.get(alias[n])].name;
    for (const part of [n, ...n.split(/[\s（）()]+/)]) {
      if (/[\u4e00-\u9fff]{2}|[a-z]{3}/i.test(part)) swaps.push([part, light]);
    }
  }
  swaps.sort((a, b) => b[0].length - a[0].length);
  const dict = new Map(swaps);
  const re = new RegExp([...dict.keys()].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '(?!)', 'g');
  for (const m of msgs) { m.text = m.text.replace(re, (s) => dict.get(s)); delete m.who; }

  return { people, msgs: stableByDay(msgs), hasText: true };
}

function stableByDay(msgs) {
  return msgs.map((m, i) => [m, i]).sort((a, b) => a[0].day - b[0].day || a[1] - b[1]).map((x) => x[0]);
}

// 內建的去識別資料：每則 3 bytes（10 分鐘時段、光＋類型、現象），沒有任何文字
export function unpackDemo(d) {
  const bin = atob(d.b64);
  const msgs = [];
  let k = 0;
  for (const [off, n] of d.days) {
    const seen = {};
    const at = k;
    for (let i = 0; i < n; i++) seen[bin.charCodeAt((at + i) * 3)] = (seen[bin.charCodeAt((at + i) * 3)] || 0) + 1;
    const used = {};
    for (let i = 0; i < n; i++, k++) {
      const b = bin.charCodeAt(k * 3), c = bin.charCodeAt(k * 3 + 1);
      const u = (used[b] = (used[b] || 0) + 1);
      msgs.push({ day: d.start + off, min: b * 10 + (10 * (u - 0.5)) / seen[b], p: c & 15, type: c >> 4, topics: bin.charCodeAt(k * 3 + 2) });
    }
  }
  return { people: d.lights.map((light) => ({ light })), msgs, marks: d.marks, hasText: false };
}
