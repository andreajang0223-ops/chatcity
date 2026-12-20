// 每個人用對話裡的特徵代稱，並配一個顏色。名字完全由發言習慣算出來。
export const LIGHTS = [
  { name: '話最多的', color: '#ff4488', line: '整個群組話最多' },
  { name: '連結王', color: '#ffd23c', line: '最常貼連結' },
  { name: '照片王', color: '#e4f0ff', line: '最常傳照片' },
  { name: '笑點最低的', color: '#ff8a30', line: '最常笑出來' },
  { name: '晚班的', color: '#ff7468', line: '多半晚上六點後才出現' },
  { name: '貼圖王', color: '#a566ff', line: '用貼圖回話' },
  { name: '夜貓子', color: '#86a9ff', line: '越晚話越多' },
  { name: '車迷', color: '#f0263c', line: '最常聊車' },
  { name: '貪吃鬼', color: '#2c78ff', line: '最常聊吃的' },
  { name: '早班的', color: '#fff0b8', line: '白天比別人活躍' },
  { name: '短句王', color: '#aef03a', line: '一句話最短' },
  { name: '機器人', color: '#46e0ff', line: '一開口就是一大篇' },
  { name: '路人甲', color: '#dfa050', line: '偶爾出現' },
  { name: '路人乙', color: '#37cfb4', line: '偶爾出現' },
  { name: '路人丙', color: '#e6b48a', line: '偶爾出現' },
  { name: '其他人', color: '#9aa8c8', line: '話很少的人' },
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
  if (talky) { map.set(talky.who, id('機器人')); left.splice(left.indexOf(talky), 1); }
  take('話最多的', (s) => s.n, 0);
  take('連結王', rate((s) => s.type[4]), floor);
  take('照片王', rate((s) => s.type[1]), floor);
  take('笑點最低的', rate((s) => s.topic[1]), floor);
  take('晚班的', rate((s) => s.eve), floor);
  take('夜貓子', rate((s) => s.late), floor);
  take('貼圖王', rate((s) => s.type[2]), floor);
  take('車迷', rate((s) => s.topic[2]), floor);
  take('短句王', rate((s) => -s.len), floor);
  take('早班的', rate((s) => s.day), floor);
  take('貪吃鬼', rate((s) => s.topic[0]), floor);
  for (const l of ['路人甲', '路人乙', '路人丙']) if (left.length) map.set(left.shift().who, id(l));
  for (const s of left) map.set(s.who, id('其他人'));
  return map;
}
