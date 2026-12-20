// 特色建築：聊天裡反覆出現的話題，各長出一座。
import * as THREE from 'three';

export const LANDMARKS = [
  { key: 'bottle', name: '傳送門水壺', re: /水壺|傳送門|重生錨|瞬移|空間傳送/, text: (n) => `「水壺是傳送門」的原點。有人明明在高雄，下一秒又出現在學校，大家就說是水壺把他傳回來的。`, fallback: ['水壺是傳送門'] },
  { key: 'broom', name: '勞掃總部', re: /勞掃|牢掃|掃地|垃圾車|清潔隊|倒垃圾|清垃圾/, text: (n) => `約時間、填表單、早上八點半集合。掃地這件事被講了 ${n} 次。`, fallback: ['掃地是哪天'] },
  { key: 'pot', name: '今晚吃什麼大鍋', re: /羊肉|火鍋|鍋燒|宵夜|晚餐|吃飯|便當|鹹酥雞|拉麵|咖喱|牛排/, text: (n) => `每天都要重新討論一次。光是約吃飯就講了 ${n} 次。`, fallback: ['有人要吃晚餐嗎'] },
  { key: 'race', name: '賽車場', re: /\bf1\b|賽道|紅旗|安全車|頒獎台|排位|[桿竿]位|維修區|輪胎|法拉利|norris|russell|馬丁|杜卡迪|motogp|卡丁車|老漢|潘子|塔潘|紅牛|賓士|麥拉倫/i, text: (n) => `比賽日的即時轉播席，連卡丁車也算。一共 ${n} 句。`, fallback: ['安全車出來了'] },
  { key: 'board', name: '笑死看板大樓', re: /笑死|超好笑|恨帥潮|幹靈涼|幹零涼/, text: (n) => `全群的口頭禪輪播中，累計 ${n} 次。`, fallback: ['笑死', '超好笑', '我要笑死'] },
  { key: 'four', name: '「4」紀念碑', re: /^\(?4\)?$|^\(four\)$/, text: (n) => `在這裡，「是」要寫成 4。一共這樣回答了 ${n} 次。`, fallback: ['4'] },
  { key: 'game', name: '遊戲機廣場', re: /\bgta|forza|steam|ps5|switch|遊戲|麥塊|minecraft|抽卡|課金/i, text: (n) => `等 GTA、跑 Forza、蓋麥塊，講了 ${n} 句。`, fallback: ['有人要上線嗎'] },
  { key: 'ai', name: 'AI 機房', re: /\bai\b|[^a-z]ai[^a-z]|gpt|claude|gemini|\bopus|deepseek|kimi|openai|anthropic|\btoken/i, text: (n) => `哪個模型比較強，每個月都要重吵一次。${n} 句。`, fallback: ['新模型又出了'] },
  { key: 'stock', name: 'K 線大樓', re: /股票|美股|台股|台積|槓桿|\betf\b|比特幣|\bbtc\b|海力士|漲停|跌停|牛市|熊市|平倉|梭哈|輝達|nvidia/i, text: (n) => `紅的是漲，綠的是跌。進出場心得 ${n} 句。`, fallback: ['明天開盤見'] },
  { key: 'studio', name: '工設系館', re: /系館|評圖|畢製|畢業製作|作品集|新一代|工設|噴漆|展場|指導老師/, text: (n) => `木板、噴漆、畢製和新一代，都從這裡出去。${n} 句。`, fallback: ['有人在系館嗎'] },
  { key: 'camp', name: '國軍營區', re: /當兵|新兵|軍營|國軍|班長|懇親|操槍|入伍|退伍|教召|軍歌|替代役|陸戰|志願役|禁假/, text: (n) => `2026 年開始陸續有人進去，這裡就熱鬧了起來。${n} 句。`, fallback: ['什麼時候放假'] },
  { key: 'cinema', name: 'IMAX 大戲院', re: /imax|電影|奧德賽|諾蘭|二刷|影城|預告/i, text: (n) => `二刷要不要看 IMAX，是個嚴肅的問題。${n} 句。`, fallback: ['明天要不要二刷'] },
  { key: 'temple', name: '群組宮廟', re: /佛母|拜拜|神棍|媽祖|神明|廟|信徒|乩童|算命|塔羅|奇門/, text: (n) => `求籤、算命、奇門遁甲，還有人想自己開宮。${n} 句。`, fallback: ['先拜再說'] },
  { key: 'court', name: '羽球館', re: /羽球|打球|球場|殺球/, text: (n) => `幾點打、打到幾點、誰可以載。約了 ${n} 次。`, fallback: ['明天記得打球'] },
];

// 局部座標：x 左右（±1.6）、z 前後（前方為 +，±2.1）、y 由地面往上
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 20), cone: new THREE.ConeGeometry(0.5, 1, 20), ball: new THREE.SphereGeometry(0.5, 16, 12),
  ring: new THREE.TorusGeometry(0.5, 0.06, 8, 32), bowl: new THREE.CylinderGeometry(0.5, 0.36, 1, 24), prism: new THREE.CylinderGeometry(0.58, 0.58, 1, 3), feather: new THREE.CylinderGeometry(0.5, 0.2, 1, 16, 1, true),
};
const R = (a, b) => a + Math.random() * (b - a);

const SHAPES = {
  bottle(k) {
    k.cyl(0.5, 1.25, -0.2, 1.15, 2.3, 1.15, '#2f86c9'); k.cyl(0.5, 0.75, -0.2, 1.17, 0.5, 1.17, '#e9eef2'); k.cyl(0.5, 2.5, -0.2, 0.85, 0.25, 0.85, '#1f5f94'); k.cyl(0.5, 2.8, -0.2, 0.6, 0.4, 0.6, '#22283a'); k.ring(0.5, 3.1, -0.2, 0.6, 0.6, 1.3, '#22283a');
    k.ball(0.22, 1.5, 0.38, 0.12, 0.7, 0.05, '#bfe3fb');
    k.ring(-0.85, 1.05, 0.5, 1.5, 2, 1.6, '#a35bff', { glow: 2 }); k.cyl(-0.85, 1.05, 0.5, 1.4, 0.02, 1.9, '#3d1c86', { rx: Math.PI / 2, glow: 1 });
    for (let i = 0; i < 3; i++) k.anim('ring', '#c79bff', 1.6, (m, t) => { const s = (t * 0.35 + i / 3) % 1; m.position.set(-0.85, 1.05, 0.5 + s * 0.6); m.scale.set(1.4 * (1 - s), 1.9 * (1 - s), 1); });
    k.ring(1.2, 0.5, 1.2, 0.7, 0.9, 1.6, '#ff9a3d', { glow: 2, ry: -0.5 });
  },
  broom(k) {
    k.cyl(0.35, 2.15, -0.5, 0.13, 3.6, 0.13, '#c98d4b', { rz: 0.32 }); k.cone(0.86, 0.55, -0.5, 1.1, 1.1, 0.55, '#e3b93f', { rz: 0.32 }); k.box(0.7, 1.05, -0.5, 0.5, 0.14, 0.4, '#b23a35', { rz: 0.32 });
    k.box(-0.5, 0.14, 1.35, 1.1, 0.08, 0.8, '#2d9a6a'); k.box(-0.5, 0.3, 0.95, 1.1, 0.4, 0.08, '#2d9a6a'); k.cyl(-0.5, 0.75, 0.75, 0.1, 0.9, 0.1, '#2d9a6a', { rx: -0.5 });
    k.box(-0.95, 0.6, -0.9, 0.8, 0.8, 1.5, '#e8b52c'); k.box(-0.95, 0.5, 0.15, 0.78, 0.6, 0.5, '#f2f2ee'); k.box(-0.95, 0.62, 0.41, 0.64, 0.26, 0.02, '#2a3550'); for (const z of [-1.3, 0.1]) for (const x of [-1.34, -0.56]) k.cyl(x, 0.2, z, 0.3, 0.1, 0.3, '#22252e', { rz: Math.PI / 2 });
    k.ball(1.2, 0.22, 1.2, 0.5, 0.45, 0.5, '#2b2f38'); k.ball(0.85, 0.17, 1.6, 0.36, 0.34, 0.36, '#3a3f49'); k.ball(1.3, 0.16, 1.75, 0.34, 0.3, 0.34, '#2b2f38');
  },
  pot(k) {
    k.cyl(0, 0.15, 0, 2.3, 0.2, 2.3, '#4b5263'); k.bowl(0, 0.75, 0, 3, 1, 3, '#c7ced8'); k.ring(0, 1.25, 0, 3, 3, 1.7, '#e6ebf0', { rx: Math.PI / 2 }); k.cyl(0, 1.25, 0, 2.8, 0.05, 2.8, '#d9692a', { glow: 0.9 });
    k.box(0, 1.4, 0, 2.7, 0.35, 0.05, '#c7ced8'); for (const s of [-1, 1]) k.ring(s * 1.5, 1.05, 0, 0.5, 0.5, 1.3, '#2b2f38', { ry: Math.PI / 2 });
    [[-0.8, 0.6, '#f5e3c0'], [0.5, 0.8, '#c98b56'], [0.95, 0.3, '#f5e3c0'], [-0.3, 0.95, '#b4553c'], [0.2, -0.7, '#c98b56'], [-0.8, -0.55, '#b4553c'], [0.85, -0.6, '#f5e3c0']].forEach(([x, z, c]) => k.ball(x, 1.27, z, 0.36, 0.3, 0.36, c));
    k.box(-0.15, 1.3, 0.45, 0.32, 0.2, 0.3, '#fbf6e6', { ry: 0.4 }); k.box(-0.5, 1.3, -0.85, 0.5, 0.1, 0.2, '#5fa052', { ry: 0.8 });
    k.cyl(0.95, 2.1, 0.5, 0.09, 2.8, 0.09, '#a2342c', { rz: -0.5, rx: 0.15 }); k.cyl(1.15, 2.05, 0.35, 0.09, 2.8, 0.09, '#a2342c', { rz: -0.6, rx: 0.15 });
    for (let i = 0; i < 7; i++) k.anim('ball', '#ffffff', 0, (m, t) => { const s = (t * 0.16 + i / 7) % 1; m.position.set(Math.sin(i * 2.4 + t * 0.4) * 0.7, 1.5 + s * 2.3, Math.cos(i * 1.9) * 0.6); m.scale.setScalar(0.2 + s * 0.7); m.material.opacity = 0.12 * Math.sin(Math.PI * s); }, true);
  },
  race(k) {
    k.box(0, 0.03, 0, 3.2, 0.04, 4.2, '#4f8a58');
    const path = (a) => [Math.cos(a) * 1.18 + Math.cos(a * 2) * 0.14, Math.sin(a) * 1.62];
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, [x, z] = path(a), [x2, z2] = path(a + 0.1), r = Math.atan2(x2 - x, z2 - z); k.box(x, 0.06, z, 0.5, 0.03, 0.28, '#3a4152', { ry: r }); if (i % 2) k.box(x + Math.cos(r) * 0.27, 0.07, z - Math.sin(r) * 0.27, 0.06, 0.04, 0.2, i % 4 === 1 ? '#e03131' : '#ffffff', { ry: r }); }
    ['#e10f23', '#ff8a1e', '#18c7b5', '#3257d6', '#f2d32b'].forEach((c, i) => k.anim('box', c, 0.4, (m, t) => { const a = t * (0.85 - i * 0.018) - i * 0.42, [x, z] = path(a), [x2, z2] = path(a + 0.05); m.position.set(x, 0.13, z); m.rotation.y = Math.atan2(x2 - x, z2 - z); m.scale.set(0.15, 0.09, 0.34); }));
    for (let i = 0; i < 4; i++) k.box(-0.1, 0.16 + i * 0.14, -0.15 - i * 0.16, 1.1, 0.1 + i * 0.02, 0.17, ['#d7dce4', '#e14b4b', '#d7dce4', '#e14b4b'][i]); k.box(-0.1, 1.05, -0.5, 1.3, 0.05, 0.8, '#f3f5f7', { rx: 0.14 }); for (const x of [-0.65, 0.45]) k.cyl(x, 0.55, -0.8, 0.05, 1, 0.05, '#8a93a5');
    [[0, 0.5, '#f1c232'], [-0.32, 0.36, '#cfd5dd'], [0.32, 0.28, '#c98850']].forEach(([x, h, c]) => k.box(x - 0.1, h / 2 + 0.05, 0.65, 0.3, h, 0.3, c));
    for (const x of [0.86, 1.52]) k.cyl(x, 0.55, 0.1, 0.05, 1.05, 0.05, '#2b3142'); k.box(1.19, 1.1, 0.1, 0.8, 0.24, 0.1, '#1c2130'); for (let i = 0; i < 5; i++) k.ball(0.91 + i * 0.14, 1.1, 0.17, 0.1, 0.1, 0.1, '#ff2020', { glow: 2 });
  },
  board(k) {
    k.box(0, 1.9, -0.5, 2.6, 3.7, 1.4, '#39425c'); k.box(0, 3.85, -0.5, 2.2, 0.25, 1.1, '#4d5876'); k.screen(0, 2.35, 0.23, 2.4, 1.9, { big: true, bg: '#ff3d7f', fg: '#ffffff' }); k.screen(0, 0.95, 0.23, 2.4, 0.55, { bg: '#ffd23c', fg: '#1c2340', off: 3 });
    for (const x of [-1.32, 1.32]) k.box(x, 1.9, 0.23, 0.07, 3.7, 0.07, '#46e0ff', { glow: 0.95 }); k.box(0, 3.75, 0.23, 2.7, 0.07, 0.07, '#46e0ff', { glow: 0.95 }); k.box(0, 0.35, 0.21, 0.7, 0.6, 0.04, '#ffe9b0', { glow: 1 });
    [['#ff8a30', -1], ['#aef03a', 0], ['#46e0ff', 1]].forEach(([c, x]) => k.ball(x, 0.17, 1.4, 0.3, 0.3, 0.3, c));
  },
  four(k) {
    k.cyl(0, 0.12, 0, 2.9, 0.18, 2.9, '#c5cbd5'); k.cyl(0, 0.28, 0, 2.2, 0.16, 2.2, '#e6e9ee'); const c = '#ffd23c', o = { glow: 1.15 };
    k.box(0.4, 1.85, 0, 0.36, 3, 0.4, c, o); k.box(-0.02, 1.25, 0, 1.75, 0.36, 0.42, c, o); k.box(-0.27, 2.3, 0, 0.36, 2.2, 0.38, c, { ...o, rz: -0.6 });
    for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) k.box(s * (1.42 - Math.abs(i) * Math.abs(i) * 0.055), 1.85 + i * 0.5, 0, 0.12, 0.54, 0.16, '#ffffff', { glow: 1, rz: s * i * 0.19 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.ball(Math.cos(a) * 1.3, 0.25, Math.sin(a) * 1.3, 0.12, 0.12, 0.12, '#fff0c0', { glow: 1.6 }); }
  },
  game(k) {
    k.box(0, 1.75, -1.2, 2.9, 1.9, 0.2, '#232a3d'); k.screen(0, 1.75, -1.09, 2.7, 1.65, { bg: '#2140c9', fg: '#ffffff', pixel: true }); k.box(0, 0.45, -1.2, 0.5, 0.8, 0.3, '#232a3d');
    const t = { rx: 0.28 }; k.box(0, 0.5, 0.6, 2, 0.4, 1.1, '#eef1f5', t); for (const s of [-1, 1]) { k.ball(s * 1.05, 0.45, 0.85, 1, 0.55, 1.5, '#eef1f5', { rx: 0.28, ry: s * 0.25 }); k.cyl(s * 0.45, 0.72, 0.95, 0.42, 0.22, 0.42, '#2b3142', t); k.ball(s * 0.45, 0.84, 0.98, 0.36, 0.12, 0.36, '#454e66', t); }
    k.box(-1.02, 0.86, 0.5, 0.5, 0.08, 0.15, '#2b3142', t); k.box(-1.02, 0.86, 0.5, 0.15, 0.08, 0.5, '#2b3142', t); [[0, -0.2, '#2fd08a'], [0.2, 0, '#ff4d5e'], [0, 0.2, '#4b8bff'], [-0.2, 0, '#ff7ad1']].forEach(([x, z, c]) => k.ball(1.02 + x, 0.86 - z * 0.28, 0.5 + z, 0.17, 0.12, 0.17, c, { glow: 1.2 }));
  },
  ai(k) {
    k.box(0, 0.1, 0, 3.1, 0.12, 3.9, '#aab3c2');
    for (let r = 0; r < 3; r++) { const x = -1.05 + r * 1.05; k.box(x, 1.2, -0.9, 0.85, 2.2, 1.5, '#1f2638'); for (let y = 0; y < 9; y++) k.box(x, 0.35 + y * 0.22, -0.14, 0.75, 0.15, 0.03, '#343d57'); k.cyl(x, 2.4, -0.9, 0.6, 0.2, 0.6, '#8a95aa'); k.anim('box', '#d5dce8', 0, (m, t) => { m.position.set(x, 2.52, -0.9); m.rotation.y = t * 5 + r; m.scale.set(0.54, 0.03, 0.1); }); }
    for (let i = 0; i < 54; i++) { const x = -1.05 + (i % 3) * 1.05 + ((Math.floor(i / 27) * 2 - 1) * 0.22), y = 0.35 + (Math.floor(i / 3) % 9) * 0.22; k.led(x, y, -0.11, 0.1, 0.05, 0.02, ['#3dffa0', '#46c8ff', '#ffb02e'][i % 3]); }
    k.box(0, 0.75, 1, 0.95, 0.75, 0.75, '#f0f3f7'); k.box(0, 0.77, 1.39, 0.75, 0.48, 0.03, '#16203a'); for (const s of [-1, 1]) k.ball(s * 0.18, 0.82, 1.41, 0.15, 0.18, 0.05, '#46e0ff', { glow: 2 }); k.box(0, 0.64, 1.41, 0.22, 0.04, 0.02, '#46e0ff', { glow: 1.5 }); k.cyl(0, 1.27, 1, 0.05, 0.3, 0.05, '#8a95aa'); k.ball(0, 1.45, 1, 0.16, 0.16, 0.16, '#ff5b5b', { glow: 1.6 }); k.box(0, 0.25, 1, 0.5, 0.25, 0.5, '#aab3c2');
  },
  stock(k) {
    k.box(0, 0.08, 0, 3.1, 0.1, 3.9, '#2a3349'); let base = 0.7;
    [0.5, 0.4, -0.3, 0.7, 0.5, -0.25, 0.8, 0.45, -1.5, -0.6].forEach((d, i) => { const x = -1.35 + i * 0.3, up = d > 0, c = up ? '#f0304a' : '#1fb573', lo = Math.min(base, base + d), h = Math.abs(d); k.box(x, lo + h / 2, -0.3, 0.22, h, 0.5, c, { glow: 0.95 }); k.box(x, lo + h / 2, -0.3, 0.035, h + 0.5, 0.05, '#e6ebf3'); base += d; });
    for (let i = 0; i < 5; i++) k.box(0, 0.6 + i * 0.75, -0.75, 3.1, 0.02, 0.02, '#8694b3'); k.screen(0, 0.55, 1.1, 2.9, 0.62, { bg: '#10182c', fg: '#ffcf4a' }); k.box(0, 0.5, 1, 3, 0.8, 0.12, '#1c2438');
  },
  studio(k) {
    for (let f = 0; f < 3; f++) { k.box(-0.4, 0.45 + f * 0.75, -0.7, 2.2, 0.62, 1.9, '#c3bdb2'); k.box(-0.4, 0.8 + f * 0.75, -0.7, 2.4, 0.1, 2.1, '#a39c90'); for (let i = 0; i < 4; i++) k.box(-1.2 + i * 0.53, 0.45 + f * 0.75, 0.26, 0.4, 0.4, 0.02, f === 1 && i === 2 ? '#8fa0b8' : '#ffe2a0', { glow: 1 }); }
    const p = { rz: -0.35 }; k.cyl(1.05, 1.75, 0.1, 0.36, 2.8, 0.36, '#f2b92e', p); k.cone(1.62, 3.3, 0.1, 0.36, 0.5, 0.36, '#f0d7b0', p); k.cone(1.72, 3.5, 0.1, 0.13, 0.18, 0.13, '#22252e', p); k.cyl(0.52, 0.3, 0.1, 0.38, 0.3, 0.38, '#e8788a', p);
    for (let i = 0; i < 5; i++) k.box(-0.7, 0.1 + i * 0.07, 1.35, 1.3, 0.06, 0.75, i % 2 ? '#d9ac6c' : '#c69350', { ry: i * 0.06 }); k.cyl(0.6, 0.28, 1.5, 0.2, 0.42, 0.2, '#e23d4e'); k.cyl(0.85, 0.28, 1.35, 0.2, 0.42, 0.2, '#2f7de0'); k.cyl(1.1, 0.28, 1.55, 0.2, 0.42, 0.2, '#f0f0f0'); for (const [x, z] of [[0.6, 1.5], [0.85, 1.35], [1.1, 1.55]]) k.cyl(x, 0.53, z, 0.11, 0.08, 0.11, '#dfe3e8');
  },
  camp(k) {
    k.box(0, 0.03, 0, 3.2, 0.04, 4.2, '#9a9472'); for (const z of [-1.5, -0.7]) { k.box(-0.35, 0.4, z, 2.1, 0.65, 0.55, '#6f7d56'); k.prism(-0.35, 0.83, z, 0.55, 2.25, 0.7, '#4c5a3c', { rz: Math.PI / 2, rx: Math.PI / 2 }); for (let i = 0; i < 5; i++) k.box(-1.2 + i * 0.42, 0.42, z + 0.285, 0.2, 0.2, 0.01, '#ffe2a0', { glow: 1 }); }
    for (const [x, z] of [[1, -1.75], [1.45, -1.75], [1, -1.3], [1.45, -1.3]]) k.cyl(x, 0.85, z, 0.06, 1.7, 0.06, '#5d513e'); k.box(1.22, 1.95, -1.52, 0.7, 0.5, 0.7, '#6f7d56'); k.cone(1.22, 2.4, -1.52, 1.1, 0.4, 1.1, '#4c5a3c'); k.ball(1.22, 1.98, -1.13, 0.16, 0.16, 0.16, '#fff2c0', { glow: 2 });
    k.cyl(1.25, 1.35, 1.2, 0.05, 2.6, 0.05, '#dfe3e8'); k.anim('box', '#e9752b', 0.3, (m, t) => { m.position.set(1.25 - 0.36, 2.4, 1.2 + Math.sin(t * 3) * 0.04); m.rotation.y = Math.sin(t * 3) * 0.16; m.scale.set(0.7, 0.44, 0.02); });
    for (let i = 0; i < 12; i++) { const x = -1.2 + (i % 4) * 0.42, z = 0.3 + Math.floor(i / 4) * 0.5; k.anim('cyl', '#55623f', 0, (m, t) => { const b = Math.abs(Math.sin(t * 4 + (i % 2) * 1.57)) * 0.06, o = Math.sin(t * 0.5) * 0.25; m.position.set(x + o, 0.26 + b, z); m.scale.set(0.17, 0.36, 0.17); }); k.anim('ball', '#76865a', 0, (m, t) => { const b = Math.abs(Math.sin(t * 4 + (i % 2) * 1.57)) * 0.06, o = Math.sin(t * 0.5) * 0.25; m.position.set(x + o, 0.5 + b, z); m.scale.set(0.22, 0.19, 0.22); }); }
  },
  cinema(k) {
    k.box(0, 1.5, -1.5, 3.2, 2.9, 0.5, '#1d2233'); k.screen(0, 1.65, -1.23, 2.95, 2.1, { bg: '#e9dfc6', fg: '#1a1f30', big: true, dim: '#a0a0a0' }); k.box(0, 0.12, 0.3, 3.1, 0.1, 3, '#5a2330');
    for (let r = 0; r < 4; r++) for (let i = 0; i < 7; i++) { k.box(-1.2 + i * 0.4, 0.28 + r * 0.14, 0 + r * 0.45, 0.28, 0.16, 0.24, '#c22c3f'); k.box(-1.2 + i * 0.4, 0.43 + r * 0.14, 0.13 + r * 0.45, 0.28, 0.26, 0.06, '#d93a4e'); }
    for (let r = 1; r < 4; r++) k.box(0, 0.12 + r * 0.07, 0.02 + r * 0.45, 3.1, r * 0.14, 0.45, '#3b2030'); for (const s of [-1, 1]) k.box(s * 1.55, 1.5, -1.2, 0.08, 2.9, 0.1, '#ffcf4a', { glow: 1.5 });
    k.bowl(1.15, 0.5, 1.75, 0.5, 0.6, 0.5, '#e23d4e'); for (let i = 0; i < 9; i++) k.ball(1.15 + Math.cos(i * 2.4) * 0.16, 0.84 + (i % 3) * 0.05, 1.75 + Math.sin(i * 2.4) * 0.16, 0.17, 0.15, 0.17, '#fff3cf');
  },
  temple(k) {
    k.box(0, 0.16, -0.4, 3, 0.24, 2.9, '#b9b2a6'); for (const x of [-1.15, -0.42, 0.42, 1.15]) { k.cyl(x, 0.9, 0.7, 0.17, 1.25, 0.17, '#c22a26'); k.cyl(x, 0.9, -1.4, 0.17, 1.25, 0.17, '#c22a26'); } k.box(0, 0.9, -0.7, 2.3, 1.25, 1.4, '#a52a25'); k.box(0, 0.75, 0.02, 0.7, 0.95, 0.04, '#ffc860', { glow: 1 });
    const roof = (y, w, d) => { for (const s of [-1, 1]) { k.box(0, y, -0.35 + s * d * 0.25, w, 0.09, d * 0.56, '#e2792c', { rx: s * 0.5 }); k.box(s * w * 0.5, y + 0.1, -0.35, 0.5, 0.09, d * 0.9, '#f0a03c', { rz: s * 0.5 }); } k.box(0, y + 0.3, -0.35, w, 0.12, 0.14, '#2f8f78'); for (const s of [-1, 1]) k.cone(s * w * 0.46, y + 0.5, -0.35, 0.16, 0.45, 0.16, '#2f8f78', { rz: -s * 0.5 }); };
    roof(1.75, 2.8, 2.7); k.box(0, 2.2, -0.4, 1.5, 0.55, 1.1, '#a52a25'); roof(2.65, 1.9, 1.7); k.ball(0, 3.2, -0.35, 0.28, 0.28, 0.28, '#ffcf4a', { glow: 1.4 });
    for (const x of [-0.78, 0.78]) { k.ball(x, 1.25, 0.85, 0.3, 0.36, 0.3, '#ff3b22', { glow: 1.6 }); k.cyl(x, 1.04, 0.85, 0.08, 0.1, 0.08, '#ffcf4a'); } k.bowl(0, 0.35, 1.5, 0.75, 0.45, 0.55, '#b88a2c'); for (let i = -2; i < 3; i++) { k.cyl(i * 0.1, 0.75, 1.5, 0.025, 0.5, 0.025, '#b13a30'); k.ball(i * 0.1, 1.01, 1.5, 0.05, 0.05, 0.05, '#ff6a2a', { glow: 2 }); }
    for (let i = 0; i < 5; i++) k.anim('ball', '#e9edf5', 0, (m, t) => { const s = (t * 0.14 + i / 5) % 1; m.position.set(Math.sin(s * 5 + i) * 0.16, 1.05 + s * 1.7, 1.5 + s * 0.2); m.scale.setScalar(0.12 + s * 0.45); m.material.opacity = 0.13 * Math.sin(Math.PI * s); }, true);
  },
  court(k) {
    k.box(0, 0.05, 0, 3.1, 0.06, 4.1, '#2f8a5d'); for (const x of [-1.35, 1.35]) k.box(x, 0.09, 0, 0.05, 0.02, 3.7, '#ffffff'); for (const z of [-1.85, -0.6, 0.6, 1.85]) k.box(0, 0.09, z, 2.75, 0.02, 0.05, '#ffffff'); for (const s of [-1, 1]) k.box(0, 0.09, s * 1.22, 0.05, 0.02, 1.25, '#ffffff');
    for (const x of [-1.5, 1.5]) k.cyl(x, 0.45, 0, 0.06, 0.85, 0.06, '#d7dce4'); for (let i = 0; i < 4; i++) k.box(0, 0.5 + i * 0.1, 0, 3, 0.015, 0.02, '#f3f5f7'); for (let i = 0; i < 16; i++) k.box(-1.4 + i * 0.187, 0.65, 0, 0.012, 0.32, 0.015, '#f3f5f7');
    const sh = (kind, c, y, w, h) => k.anim(kind, c, 0.12, (m, t) => { const b = 1.55 + Math.abs(Math.sin(t * 1.5)) * 0.35; m.position.set(0.35, b + y, -1); m.scale.set(w, h, w); }); sh('ball', '#f0d9ae', -0.55, 0.72, 0.6); sh('cyl', '#d83a44', -0.34, 0.76, 0.12); sh('feather', '#ffffff', 0.4, 1.7, 1.4);
    k.ring(-0.85, 1.75, 1.05, 1.15, 1.4, 1.3, '#2f6fe0', { rz: 0.3 }); for (let i = -3; i <= 3; i++) { k.box(-0.85 + i * 0.14 * 0.95, 1.75 + i * 0.04, 1.05, 0.015, 1.2 - Math.abs(i) * 0.17, 0.015, '#ffffff', { rz: 0.3 }); k.box(-0.85 - i * 0.05, 1.75 + i * 0.17, 1.05, 1 - Math.abs(i) * 0.14, 0.015, 0.015, '#ffffff', { rz: 0.3 }); } k.cyl(-0.58, 0.62, 1.05, 0.1, 1, 0.1, '#22283a', { rz: 0.3 });
  },
};

const font = (w, s) => `${w} ${s}px "PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif`;
function wrap(c, t, max) { const out = []; let l = ''; for (const ch of t) { if (ch === '\n' || c.measureText(l + ch).width > max) { out.push(l); l = ch === '\n' ? '' : ch; } else l += ch; } if (l) out.push(l); return out; }
function drawScreen(s) {
  const { c, o, lines } = s, w = c.canvas.width, h = c.canvas.height, t = lines[(s.i + (o.off || 0)) % lines.length] || '';
  c.fillStyle = o.bg; c.fillRect(0, 0, w, h); if (o.pixel) { c.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 3); }
  c.fillStyle = o.fg; c.textAlign = 'center'; c.textBaseline = 'middle'; let z = Math.min(h * (o.big ? 0.42 : 0.5), 150), ls;
  for (;; z *= 0.9) { c.font = font(800, z); ls = wrap(c, t, w * 0.9); if ((ls.length * z * 1.2 < h * 0.92 && (t.length > 6 || ls.length === 1)) || z < 16) break; }
  ls.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (ls.length - 1) / 2) * z * 1.2)); s.tex.needsUpdate = true;
}

// items: [{ def, x, z, lines }]
export function buildLandmarks(items) {
  const group = new THREE.Group(), solid = {}, glow = {}, leds = [], anims = [], screens = [], proxies = [], q = new THREE.Object3D(), M = new THREE.Matrix4();
  for (const it of items) {
    const { def, x: X, z: Z } = it, Y = 0.05;
    const put = (kind) => (x, y, z, sx, sy, sz, color, o = {}) => {
      q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); q.updateMatrix(); M.makeTranslation(X, Y, Z).multiply(q.matrix);
      const list = o.glow ? glow : solid; (list[kind] ||= []).push({ m: M.clone(), c: new THREE.Color(color).multiplyScalar(o.glow || 1) });
    };
    const k = {};
    for (const n of Object.keys(G)) k[n] = put(n);
    k.led = (x, y, z, sx, sy, sz, c) => leds.push({ x: X + x, y: Y + y, z: Z + z, sx, sy, sz, c: new THREE.Color(c), p: R(0, 9), v: R(1, 5) });
    k.anim = (kind, color, em, fn, soft) => {
      const mat = soft ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }) : em > 1 ? new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(em) }) : new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: em * 0.5, side: kind === 'feather' ? THREE.DoubleSide : THREE.FrontSide });
      const m = new THREE.Mesh(G[kind], mat), holder = new THREE.Group(); holder.position.set(X, Y, Z); holder.add(m); m.castShadow = !soft; group.add(holder); anims.push((t) => fn(m, t)); fn(m, 0);
    };
    k.screen = (x, y, z, w, h, o) => {
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round((512 * h) / w); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: o.dim || '#b9b9b9' })); m.position.set(X + x, Y + y, Z + z + 0.01); group.add(m); const s = { c: cv.getContext('2d'), tex, o, lines: it.lines, i: 0 }; drawScreen(s); screens.push(s);
    };
    SHAPES[def.key](k);
    // 招牌
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const c = cv.getContext('2d'); c.fillStyle = '#0a6a48'; c.fillRect(0, 0, 512, 96); c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(6, 6, 500, 84); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let z = 56; do { c.font = font(700, z); z -= 2; } while (c.measureText(def.name).width > 460); c.fillText(def.name, 256, 50);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.43), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, color: '#d8d8d8' })); sign.position.set(X, 0.62, Z + 2.2); sign.rotation.x = -0.22; group.add(sign); for (const s of [-0.95, 0.95]) put('cyl')(s, 0.2, 2.18, 0.05, 0.4, 0.05, '#dfe3e8');
    const hit = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial()); hit.position.set(X, 1.6, Z); hit.scale.set(3.1, 3.2, 4.4); hit.visible = false; hit.updateMatrixWorld(); hit.userData.item = it; group.add(hit); proxies.push(hit);
  }
  const flush = (lists, mk, shadow) => { for (const [kind, a] of Object.entries(lists)) { const m = new THREE.InstancedMesh(G[kind], mk(kind), a.length); a.forEach((o, i) => { m.setMatrixAt(i, o.m); m.setColorAt(i, o.c); }); m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; group.add(m); } };
  flush(solid, () => new THREE.MeshLambertMaterial(), true); flush(glow, () => new THREE.MeshBasicMaterial(), false);
  const lm = new THREE.InstancedMesh(G.box, new THREE.MeshBasicMaterial(), Math.max(leds.length, 1)); lm.count = leds.length; leds.forEach((l, i) => { q.position.set(l.x, l.y, l.z); q.scale.set(l.sx, l.sy, l.sz); q.rotation.set(0, 0, 0); q.updateMatrix(); lm.setMatrixAt(i, q.matrix); lm.setColorAt(i, l.c); }); lm.frustumCulled = false; group.add(lm);
  const cc = new THREE.Color(); let next = 3;
  const update = (t) => {
    anims.forEach((f) => f(t));
    leds.forEach((l, i) => lm.setColorAt(i, cc.copy(l.c).multiplyScalar(Math.sin(t * l.v + l.p) > 0 ? 1.8 : 0.15))); if (leds.length) lm.instanceColor.needsUpdate = true;
    if (t > next) { next = t + 2.6; screens.forEach((s) => { s.i++; drawScreen(s); }); }
  };
  return { group, proxies, update, dispose: () => { group.traverse((o) => { if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); } };
}
