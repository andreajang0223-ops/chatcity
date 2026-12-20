// 把訊息變成幾何：月是街區，日是樓，訊息是窗，跨年是河。
import * as THREE from 'three';
import { TYPE, TOPICS } from './parse.js';
import { LANDMARKS } from './landmarks.js';

export const FLOOR = 0.115, BASE = 0.07, PER = 12, ST = 1.7, M = 1.2, WATER = -0.4;
const COLS = 4, ROWS = 3, RIVER = 5, ROW = 5.3, STRIP = ROW * 2 + 0.6, TERRACE = 0.95; // 前排矮、後排墊高。 STRIP：每年南側放特色建築的濱水帶
const BW = COLS * 7 + (COLS - 1) * ST, BD = ROWS * 6 + (ROWS - 1) * ST;
const WD = ['日', '一', '二', '三', '四', '五', '六'];
export const ymd = (n) => { const d = new Date(n * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), w: d.getUTCDay() }; };
export const dateText = (n) => { const t = ymd(n); return `${t.y} 年 ${t.m + 1} 月 ${t.d} 日，星期${WD[t.w]}`; };
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function plan(data) {
  const { msgs, people } = data;
  const start = msgs[0].day, end = msgs[msgs.length - 1].day;
  const y0 = ymd(start).y, y1 = ymd(end).y, years = y1 - y0 + 1;
  // 舊城在前、新城在後，中間隔著跨年的河
  const bankZ = (y) => ((years - 1) / 2 - (y - y0)) * (BD + 2 * M + STRIP + RIVER) - STRIP / 2;
  const lot = (n) => {
    const t = ymd(n), fw = new Date(Date.UTC(t.y, t.m, 1)).getUTCDay(), c = fw + t.d - 1;
    return [
      -BW / 2 + (t.m % COLS) * (7 + ST) + (c % 7) + 0.5,
      bankZ(t.y) - BD / 2 + Math.floor(t.m / COLS) * (6 + ST) + Math.floor(c / 7) + 0.5,
    ];
  };
  const days = new Map();
  msgs.forEach((m, i) => {
    let d = days.get(m.day);
    if (!d) days.set(m.day, (d = { day: m.day, from: i, n: 0, by: people.map(() => 0), type: [0, 0, 0, 0, 0, 0, 0], topic: TOPICS.map(() => 0), late: 0 }));
    d.n++; d.by[m.p]++; d.type[m.type]++; if (m.min < 300) d.late++;
    for (let k = 0; k < TOPICS.length; k++) if (m.topics >> k & 1) d.topic[k]++;
  });
  const list = [...days.values()];
  for (const d of list) {
    [d.x, d.z] = lot(d.day);
    d.w = 0.5 + Math.min(d.by.filter(Boolean).length, 10) * 0.027;
    d.h = BASE + Math.ceil(d.n / PER) * FLOOR + 0.05;
  }
  nameBuildings(list, msgs.length, data.titles);
  return { start, end, y0, y1, years, bankZ, lot, days, list, W: BW + 2 * M, D: BD + 2 * M + STRIP, span: years * (BD + 2 * M + STRIP) + (years - 1) * RIVER, riverZ: (y) => bankZ(y) - BD / 2 - M - RIVER / 2 };
}

// 樓名取自當天「比平常多」的現象
function nameBuildings(list, total, titles) {
  const avg = TOPICS.map((_, k) => list.reduce((a, d) => a + d.topic[k], 0) / total);
  const top = (f) => list.reduce((a, b) => (f(b) > f(a) ? b : a));
  const size = (n) => (n < 12 ? '小屋' : n < 60 ? '公寓' : '大樓');
  for (const d of list) {
    let best = -1, s = 1.6;
    TOPICS.forEach((_, k) => { const lift = (d.topic[k] + 1) / (d.n * avg[k] + 2); if (d.topic[k] >= 3 && lift > s) { s = lift; best = k; } });
    d.kind = best;
    const t = titles?.[d.day], w = t ? (/[a-z0-9]$/i.test(t) ? `${t} ` : t) : best >= 0 ? TOPICS[best].building : d.late > d.n * 0.5 ? '熬夜' : d.type[TYPE.photo] > d.n * 0.2 ? '貼照片' : '閒聊';
    d.name = w + size(d.n);
  }
  const tag = (d, n) => { d.role = n; d.name = n; };
  tag(top((d) => d.n), '不眠塔');
  const photo = top((d) => d.type[TYPE.photo] * (d.role ? 0 : 1)); tag(photo, '相館');
  const call = top((d) => d.type[TYPE.callStart] * 1000 + d.n * (d.type[TYPE.callStart] ? 1 : 0)); if (call.type[TYPE.callStart] && !call.role) tag(call, '總機大樓');
  if (!list[0].role) tag(list[0], '奠基石');
}

export function tourStops(P, marks) {
  const { list } = P, out = [], by = (n) => list.find((d) => d.role === n), num = (n) => n.toLocaleString('en-US');
  out.push({ d: list[0], text: `記錄從這一天開始，當天只有 ${num(list[0].n)} 則訊息。` });
  let gap = [0], run = 1, best = [1, list[0]];
  for (let i = 1; i < list.length; i++) {
    const g = list[i].day - list[i - 1].day;
    if (g > gap[0]) gap = [g, list[i]];
    run = g === 1 ? run + 1 : 1;
    if (run > best[0]) best = [run, list[i]];
  }
  if (gap[0] > 7) out.push({ d: gap[1], text: `在這之前群組安靜了 ${gap[0]} 天，所以那幾個街區只有樹。這天有人開口，群組就活了過來。` });
  const add = (n, f) => { const d = by(n); if (d) out.push({ d, text: f(d) }); };
  add('相館', (d) => `這一天傳了 ${num(d.type[TYPE.photo])} 張照片，是最多的一天。`);
  add('總機大樓', (d) => `這天開了 ${d.type[TYPE.callStart]} 次群組通話，是最多的一天。屋頂紅燈就是通話。`);
  add('不眠塔', (d) => `全城最高，一天聊了 ${num(d.n)} 則。${d.late > d.n * 0.3 ? `其中 ${num(d.late)} 則在凌晨五點前。` : ''}`);
  const spark = list.reduce((a, b) => (b.topic[1] > a.topic[1] && b.role !== '不眠塔' ? b : a));
  if (spark.topic[1] > 3 && !out.some((o) => o.d === spark)) out.push({ d: spark, text: `笑最多的一天，光是「笑死」「好笑」就出現 ${spark.topic[1]} 次。` });
  out.push({ d: best[1], text: best[1] === list[list.length - 1] ? `最新的一天。到這裡為止，群組連續 ${num(best[0])} 天每天都有人說話。` : `連續聊天紀錄停在這裡，一共 ${num(best[0])} 天。` });
return [out[0], ...marks.slice(0, 12).map((m) => ({ mark: m })), ...out.slice(1)];
}

const bodyOf = (m) => m.text.replace(/https?:\/\/\S+/g, '').replace(/@\S+/g, '');
export function countMarks(data, defs) {
  const out = {};
  for (const l of defs) for (const m of data.msgs) if (m.type === TYPE.text && l.re.test(bodyOf(m))) { const y = ymd(m.day).y; (out[l.key] ||= {})[y] = (out[l.key][y] || 0) + 1; }
  return out;
}
// 決定每座特色建築放哪一年、哪個位置：話題在哪一年佔比高，就蓋在那一年
export function placeMarks(P, data) {
  const years = []; for (let y = P.y0; y <= P.y1; y++) years.push(y);
  const all = LANDMARKS.map((def) => {
    let by = {}, hits = [];
    if (data.hasText) data.msgs.forEach((m, i) => { if (m.type === TYPE.text && def.re.test(bodyOf(m))) { hits.push(i); const y = ymd(m.day).y; by[y] = (by[y] || 0) + 1; } }); else by = data.marks?.[def.key] || {};
    const n = Object.values(by).reduce((a, b) => a + b, 0);
    const good = hits.map((i) => data.msgs[i].text).filter((t) => t.length >= 2 && t.length <= 22 && !/[〔（＊\n@]/.test(t));
    const lines = good.length ? Array.from({ length: Math.min(40, good.length) }, (_, i) => good[Math.floor((i * good.length) / Math.min(40, good.length))]) : def.fallback;
    return { def, n, by, hits, lines, name: def.name, text: def.text(n.toLocaleString('en-US')) };
  }).filter((m) => m.n >= (m.def.key === 'bottle' ? 3 : 5)).sort((a, b) => b.n - a.n).slice(0, years.length * 16);
  const total = years.map((y) => P.list.reduce((a, d) => a + (ymd(d.day).y === y ? d.n : 0), 0)), room = years.map(() => Math.min(16, Math.ceil(all.length / years.length)));
  const score = (m, i) => (m.by[years[i]] || 0) / total[i] / m.n;
  const picks = []; all.forEach((m) => years.forEach((_, i) => picks.push([score(m, i), m, i]))); picks.sort((a, b) => b[0] - a[0]);
  const done = new Map(); for (const [, m, i] of picks) if (!done.has(m) && room[i] > 0) { done.set(m, i); room[i]--; }
  // 同一年裡高的放後排台地，矮的放前排；每排從中間往外排，最常聊的在中間
  const order = [3, 4, 2, 5, 1, 6, 0, 7];
  years.forEach((y, i) => {
    const mine = all.filter((m) => done.get(m) === i), tall = new Set([...mine].sort((a, b) => b.def.h - a.def.h).slice(0, Math.min(8, Math.ceil(mine.length / 2))));
    for (const back of [true, false]) mine.filter((m) => tall.has(m) === back).forEach((m, j) => {
      const s = order[j]; m.x = -BW / 2 + Math.floor(s / 2) * (7 + ST) + 1.75 + (s % 2) * 3.5; m.y = back ? TERRACE : 0; m.z = P.bankZ(y) + BD / 2 + M + (back ? ROW / 2 : ROW * 1.5 + 0.15); m.year = y; m.back = back;
    });
  });
  return all;
}

const tmp = new THREE.Object3D();
function inst(geo, mat, items, opt = {}) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(items.length, 1));
  m.count = items.length;
  const c = new THREE.Color();
  items.forEach((o, i) => {
    tmp.position.set(o.x, o.y, o.z); tmp.scale.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1); tmp.rotation.set(0, o.r || 0, 0);
    tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix);
    if (o.c) m.setColorAt(i, c.set(o.c));
  });
  m.castShadow = !!opt.cast; m.receiveShadow = opt.receive !== false;
  return m;
}

export function buildStatic(P) {
  const g = new THREE.Group();
  const L = (c, o) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const box = new THREE.BoxGeometry(1, 1, 1), white = L('#ffffff');
  const road = '#6a7690', walk = '#b9bfc9', grass = '#76927a', quay = '#8d96a6';
  const slabs = [], trees = [], trunks = [], lamps = [], marks = [];
  for (let y = P.y0; y <= P.y1; y++) {
    const cz = P.bankZ(y);
    const pz = cz + STRIP / 2;
    slabs.push({ x: 0, y: -0.36, z: pz, sx: P.W, sy: 0.7, sz: P.D, c: road });
    slabs.push({ x: 0, y: -0.43, z: pz, sx: P.W + 0.35, sy: 0.7, sz: P.D + 0.35, c: quay });
    for (let c = 0; c < COLS; c++) { const bx = -BW / 2 + c * (7 + ST) + 3.5, b0 = cz + BD / 2 + M, back = b0 + ROW / 2, front = b0 + ROW * 1.5; slabs.push({ x: bx, y: TERRACE / 2, z: back, sx: 7.3, sy: TERRACE, sz: ROW - 0.4, c: '#d9cdb6' }, { x: bx, y: TERRACE * 0.75, z: back + ROW / 2 - 0.16, sx: 7.34, sy: TERRACE * 0.5 + 0.02, sz: 0.1, c: '#b9aa8e' }, { x: bx, y: 0.005, z: front + 0.15, sx: 7.3, sy: 0.05, sz: ROW - 0.1, c: '#cdbfa6' }); for (const s of [-1, 1]) lamps.push({ x: bx + s * 3.55, z: front + ROW / 2 }, { x: bx + s * 3.55, z: back + ROW / 2 + 0.05 }); }
    for (let m = 0; m < 12; m++) {
      const first = Date.UTC(y, m, 1) / 864e5, last = Date.UTC(y, m + 1, 0) / 864e5;
      const bx = -BW / 2 + (m % COLS) * (7 + ST) + 3.5, bz = cz - BD / 2 + Math.floor(m / COLS) * (6 + ST) + 3;
      slabs.push({ x: bx, y: 0.005, z: bz, sx: 7.3, sy: 0.05, sz: 6.3, c: walk });
      let used = 0;
      for (let n = first; n <= last; n++) if (P.days.has(n)) used++;
      if (!used && first < P.end) slabs.push({ x: bx, y: 0.02, z: bz, sx: 7, sy: 0.05, sz: 6, c: grass });
      for (let n = first; n <= last; n++) {
        if (P.days.has(n) || n > P.end) continue;
        const [x, z] = P.lot(n);
        if (used) slabs.push({ x, y: 0.02, z, sx: 0.86, sy: 0.05, sz: 0.86, c: grass });
        for (let k = 0; k < (used ? 2 : 4); k++) {
          const q = n * 7 + k, s = 0.13 + rnd(q) * 0.15, tx = x + (rnd(q + 0.3) - 0.5) * 0.7, tz = z + (rnd(q + 0.6) - 0.5) * 0.7;
          trees.push({ x: tx, y: 0.1 + s * 1.5, z: tz, s, sy: s * 1.25, r: rnd(q) * 6, c: ['#4f7d5c', '#5f8b58', '#3f6b57', '#7c9a55'][Math.floor(rnd(q + 0.9) * 4)] });
          trunks.push({ x: tx, y: 0.1 + s * 0.4, z: tz, sx: 0.025, sz: 0.025, sy: s });
        }
      }
      for (const [dx, dz] of [[-3.55, -3.05], [3.55, -3.05], [-3.55, 3.05], [3.55, 3.05], [0, 3.05], [0, -3.05]]) lamps.push({ x: bx + dx, z: bz + dz });
      marks.push(monthMark(y, m, bx, bz + 3 + 0.62));
    }
  }
  const lanes = [];
  for (let c = 0; c <= COLS; c++) {
    const x = c === 0 ? -BW / 2 - 0.6 : c === COLS ? BW / 2 + 0.6 : -BW / 2 + c * (7 + ST) - ST / 2, inner = c > 0 && c < COLS;
    if (inner) {
      lanes.push({ x0: x, x1: x, z0: -P.span / 2 + 0.6, z1: P.span / 2 - 0.6 });
      for (let y = P.y0; y < P.y1; y++) {
        const z = P.riverZ(y);
        slabs.push({ x, y: -0.07, z, sx: 1.25, sy: 0.14, sz: RIVER + 0.3, c: road });
        for (const s of [-1, 1]) slabs.push({ x: x + s * 0.64, y: 0.05, z, sx: 0.05, sy: 0.14, sz: RIVER + 0.2, c: '#e7e9ec' });
        for (const s of [-1, 1]) slabs.push({ x, y: -0.5, z: z + s * 1.2, sx: 1, sy: 0.8, sz: 0.25, c: quay });
      }
    } else for (let y = P.y0; y <= P.y1; y++) lanes.push({ x0: x, x1: x, z0: P.bankZ(y) - BD / 2 - 0.6, z1: P.bankZ(y) + BD / 2 + 0.6 });
  }
  for (let y = P.y0; y <= P.y1; y++) for (let r = 0; r <= ROWS; r++) {
    const z = P.bankZ(y) - BD / 2 + (r === 0 ? -0.6 : r === ROWS ? BD + 0.6 : r * (6 + ST) - ST / 2);
    lanes.push({ x0: -BW / 2 - 0.6, x1: BW / 2 + 0.6, z0: z, z1: z });
  }
  g.add(inst(box, white, slabs, { cast: false }));
  g.add(inst(new THREE.IcosahedronGeometry(1, 1), white, trees, { cast: true }));
  g.add(inst(box, L('#6b5a4c'), trunks, {}));
  g.add(inst(box, L('#3c465c'), lamps.map((l) => ({ ...l, y: 0.2, sx: 0.018, sz: 0.018, sy: 0.4 })), {}));
  const bulb = new THREE.MeshBasicMaterial({ color: '#ffd9a0' });
  g.add(inst(new THREE.SphereGeometry(0.03, 6, 5), bulb, lamps.map((l) => ({ ...l, y: 0.41 })), { receive: false }));
  marks.forEach((m) => g.add(m));
  const pc = document.createElement('canvas'); pc.width = pc.height = 64; // 路燈在地上的光暈
  const pk = pc.getContext('2d'), gr = pk.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#d9a066'); gr.addColorStop(0.3, '#6b4522'); gr.addColorStop(0.65, '#24170c'); gr.addColorStop(1, '#000'); pk.fillStyle = gr; pk.fillRect(0, 0, 64, 64);
  const pools = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const pg = new THREE.PlaneGeometry(1.5, 1.5); pg.rotateX(-Math.PI / 2);
  g.add(inst(pg, pools, lamps.map((l) => ({ ...l, y: 0.052 })), { receive: false }));
  return { group: g, bulb, pools, lanes, marks };
}

function monthMark(y, m, x, z) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 80;
  const k = c.getContext('2d');
  k.font = '700 58px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
  k.fillStyle = '#f4f6f8'; k.textBaseline = 'middle';
  k.fillText(`${y} 年 ${m + 1} 月`, 8, 43);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.72), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(x - 1.2, 0.012, z); mesh.renderOrder = 2;
  return mesh;
}

// 屋頂：水塔、鐵皮、天線、尖塔
export function buildRoofs(P) {
  const tanks = [], sheds = [], masts = [], reds = [], spires = [];
  for (const d of P.list) {
    const r = rnd(d.day), q = d.w * 0.27, sx = r < 0.5 ? -1 : 1, sz = rnd(d.day + 0.5) < 0.5 ? -1 : 1;
    const at = { d: d.day, base: d.h };
    if (d.n >= 300) {
      let w = d.w * 0.72, y = 0;
      for (let k = 0; k < 3; k++) { const h = 0.2 + d.n / 2600; spires.push({ ...at, x: d.x, z: d.z, y: y + h / 2, sx: w, sz: w, sy: h, c: '#e3e6ea' }); y += h; w *= 0.66; }
      masts.push({ ...at, x: d.x, z: d.z, y: y + 0.4, sx: 0.025, sz: 0.025, sy: 0.8 }); reds.push({ ...at, x: d.x, z: d.z, y: y + 0.82 });
    } else {
      if (r < 0.62) tanks.push({ ...at, x: d.x + sx * q, z: d.z + sz * q, y: 0.07, s: 1 });
      if (r > 0.45 && d.n > 10) sheds.push({ ...at, x: d.x - sx * q * 0.5, z: d.z - sz * q * 0.6, y: 0.045, sx: d.w * 0.46, sy: 0.09, sz: d.w * 0.36, c: ['#4f8f86', '#b0574b', '#5d7fa8', '#a9afb8'][Math.floor(r * 40) % 4] });
      if (d.type[TYPE.callStart]) { masts.push({ ...at, x: d.x, z: d.z, y: 0.2, sx: 0.016, sz: 0.016, sy: 0.4 }); reds.push({ ...at, x: d.x, z: d.z, y: 0.42 }); }
    }
  }
  const L = (c) => new THREE.MeshLambertMaterial({ color: c });
  const box = new THREE.BoxGeometry(1, 1, 1), red = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });
  const sets = [
    [tanks, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 10), L('#d4dae2')], [sheds, box, L('#ffffff')], [masts, box, L('#8a93a5')], [spires, box, L('#ffffff')],
    [reds, new THREE.SphereGeometry(0.035, 6, 5), red],
  ].map(([items, geo, mat]) => { const m = inst(geo, mat, items, { cast: mat !== red }); m.frustumCulled = false; return { m, items }; });
  const group = new THREE.Group(); sets.forEach((s) => group.add(s.m));
  const update = (grow) => {
    for (const { m, items } of sets) {
      items.forEach((o, i) => {
        const g = grow(o.d), k = g >= 0.999 ? 1 : 0;
        tmp.rotation.set(0, 0, 0); tmp.position.set(o.x, o.base + o.y, o.z);
        tmp.scale.set((o.sx ?? 1) * k, (o.sy ?? 1) * k, (o.sz ?? 1) * k); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
  };
  return { group, update, red };
}
