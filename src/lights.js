// 每個人不是名字，是一種光。依照真實的發言習慣分配。
export const LIGHTS = [
  { name: '霓虹', color: '#ff4488', line: '整座城最常亮的光' },
  { name: '燈塔', color: '#ffd23c', line: '一直把遠方的船引進港' },
  { name: '鎂光燈', color: '#e4f0ff', line: '不解釋，直接閃給你看' },
  { name: '仙女棒', color: '#ff8a30', line: '一笑就噴火花' },
  { name: '夕照', color: '#ff7468', line: '傍晚以後才現身' },
  { name: '走馬燈', color: '#a566ff', line: '用圖案代替說話' },
  { name: '月光', color: '#86a9ff', line: '夜越深越清楚' },
  { name: '車尾燈', color: '#f0263c', line: '話題常常開上路' },
  { name: '爐火', color: '#2c78ff', line: '聊到吃就點著' },
  { name: '晨光', color: '#fff0b8', line: '白天比別人亮' },
  { name: '螢火蟲', color: '#aef03a', line: '短短一閃，又一閃' },
  { name: '螢幕光', color: '#46e0ff', line: '不睡覺，一開口就很長' },
  { name: '路燈', color: '#dfa050', line: '偶爾亮，但一直在' },
  { name: '漁火', color: '#37cfb4', line: '遠遠的一點' },
  { name: '燭光', color: '#e6b48a', line: '剛剛點上' },
  { name: '星光', color: '#9aa8c8', line: '分不清是誰的微光' },
];
const id = (n) => LIGHTS.findIndex((l) => l.name === n);

export function assignLights(stats) {
  const map = new Map();
  const left = [...stats].sort((a, b) => b.n - a.n);
  const take = (light, score, min) => {
    const pool = left.filter((s) => s.n >= min);
    if (!pool.length) return;
    const best = pool.reduce((a, b) => (score(b) > score(a) ? b : a));
    map.set(best.who, id(light));
    left.splice(left.indexOf(best), 1);
  };
  const floor = Math.max(30, (left[0]?.n || 0) * 0.02);
  const rate = (f) => (s) => f(s) / s.n;
  const talky = left.find((s) => s.len / s.n > 120 && s.n >= 20);
  if (talky) { map.set(talky.who, id('螢幕光')); left.splice(left.indexOf(talky), 1); }
  take('霓虹', (s) => s.n, 0);
  take('燈塔', rate((s) => s.type[4]), floor);
  take('鎂光燈', rate((s) => s.type[1]), floor);
  take('仙女棒', rate((s) => s.topic[1]), floor);
  take('夕照', rate((s) => s.eve), floor);
  take('月光', rate((s) => s.late), floor);
  take('走馬燈', rate((s) => s.type[2]), floor);
  take('車尾燈', rate((s) => s.topic[2]), floor);
  take('螢火蟲', rate((s) => -s.len), floor);
  take('晨光', rate((s) => s.day), floor);
  take('爐火', rate((s) => s.topic[0]), floor);
  for (const l of ['路燈', '漁火', '燭光']) if (left.length) map.set(left.shift().who, id(l));
  for (const s of left) map.set(s.who, id('星光'));
  return map;
}
