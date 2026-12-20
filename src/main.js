import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import demo from '../data/demo.json';
import { parseLine, unpackDemo, unpackFull, TOPICS, TYPE } from './parse.js';
import { LIGHTS } from './lights.js';
import { buildLandmarks } from './landmarks.js';
import { plan, placeMarks, buildStatic, buildRoofs, tourStops, dateText, ymd, FLOOR, BASE, PER, WATER } from './city.js';
import * as S from './shaders.js';

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const still = new URLSearchParams(location.search).has('still'); // 測試用：不自動跑
const narrow = () => innerWidth <= 720;
const fmt = (n) => n.toLocaleString('en-US');
const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ───────── 場景 ─────────
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: false, powerPreference: 'high-performance' }); } catch (e) {
  $('note').textContent = '這個瀏覽器打不開 3D 畫面。換用 Chrome、Edge 或 Safari 的新版再試。'; $('note').hidden = false; throw e;
}
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
let ratio = Math.min(devicePixelRatio, narrow() ? 1.75 : 2);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#16213f', 70, 190);
const camera = new THREE.PerspectiveCamera(38, 1, 0.08, 600);
const ctl = new OrbitControls(camera, renderer.domElement);
Object.assign(ctl, { enableDamping: true, dampingFactor: 0.07, minDistance: 1.6, maxDistance: 130, maxPolarAngle: 1.52, zoomToCursor: true });
const sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
const hemi = new THREE.HemisphereLight('#fff', '#777', 1);
scene.add(sun, sun.target, hemi);

const skyU = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: new THREE.Color() }, uNight: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: S.skyVert, fragmentShader: S.skyFrag, side: THREE.BackSide, depthWrite: false }));
const waterU = { uDeep: { value: new THREE.Color() }, uHor: skyU.uHor, uTime: { value: 0 } };
const water = new THREE.Mesh(new THREE.PlaneGeometry(760, 760), new THREE.ShaderMaterial({ uniforms: waterU, vertexShader: S.waterVert, fragmentShader: S.waterFrag, transparent: true }));
water.rotation.x = -Math.PI / 2; water.position.y = WATER;
scene.add(sky, water);

const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.85);
// 保險：單一像素算壞時，不讓泛光把它擴散到整個畫面
const hp = bloom.materialHighPassFilter, texel = 'vec4 texel = texture2D( tDiffuse, vUv );';
if (hp.fragmentShader.includes(texel)) { hp.fragmentShader = hp.fragmentShader.replace(texel, `${texel}\n if ( any( isnan( texel ) ) || any( isinf( texel ) ) ) texel = vec4( 0., 0., 0., 1. ); texel = clamp( texel, 0., 32. );`); hp.needsUpdate = true; } else console.warn('bloom guard missing');
composer.addPass(bloom); composer.addPass(new OutputPass());

// 天色：時刻 → 天頂、地平線、日光、環境光、夜的程度
const KEY = [
  [0, '#101b42', '#35508a', '#9db4ea', 1.0, 1.15, 1], [270, '#12204a', '#3d5891', '#a4baea', 0.95, 1.15, 1],
  [335, '#33508c', '#e79a86', '#ffb389', 0.9, 0.85, 0.65], [400, '#6d9fd0', '#f4d6bd', '#ffdcae', 2.1, 1.3, 0.12],
  [540, '#5e9fd8', '#cfe3ee', '#fff1dc', 2.7, 1.5, 0], [900, '#5b97d0', '#d3e2ea', '#ffefd2', 2.7, 1.5, 0],
  [1035, '#5a78b4', '#f3b98a', '#ffb063', 2.2, 1.15, 0.15], [1095, '#34457f', '#ee8069', '#ff8657', 1.2, 0.85, 0.6],
  [1150, '#1d2f68', '#7c7fb0', '#a3b0ea', 0.9, 1.15, 0.92], [1260, '#14214e', '#42609c', '#a0b6ea', 1.0, 1.15, 1], [1440, '#101b42', '#35508a', '#9db4ea', 1.0, 1.15, 1],
].map((k) => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), new THREE.Color(k[3]), k[4], k[5], k[6]]);
let night = 1;
function paintSky(t) {
  let i = 0; while (i < KEY.length - 2 && KEY[i + 1][0] <= t) i++;
  const a = KEY[i], b = KEY[i + 1], f = (t - a[0]) / (b[0] - a[0]), mix = (k) => a[k] + (b[k] - a[k]) * f;
  skyU.uTop.value.lerpColors(a[1], b[1], f); skyU.uHor.value.lerpColors(a[2], b[2], f);
  sun.color.lerpColors(a[3], b[3], f); sun.intensity = mix(4); hemi.intensity = mix(5); night = mix(6);
  skyU.uGlow.value.copy(sun.color).multiplyScalar(0.8 - night * 0.65); skyU.uNight.value = night;
  hemi.color.copy(skyU.uTop.value).lerp(new THREE.Color('#ffffff'), 0.45 - night * 0.25); hemi.groundColor.copy(skyU.uHor.value).multiplyScalar(0.55);
  const day = t > 330 && t < 1110, p = day ? (t - 330) / 780 : ((t + 1440 - 1110) % 1440) / 660, an = Math.PI * p;
  skyU.uSun.value.set(Math.cos(an) * 0.95, Math.max(Math.sin(an) * (day ? 0.85 : 0.8), 0.13), day ? 0.45 : 0.55).normalize();
  sun.position.copy(skyU.uSun.value).multiplyScalar(90);
  scene.fog.color.copy(skyU.uHor.value);
  waterU.uDeep.value.copy(skyU.uTop.value).multiplyScalar(0.55);
  bloom.strength = 0.12 + night * 0.42; renderer.toneMappingExposure = 1.02;
}

// ───────── 城市 ─────────
const nameOf = (p) => data.people[p].name || LIGHTS[data.people[p].light].name;
const colorOf = (p) => LIGHTS[data.people[p].light].color;
let marks = [], lm, data, P, city, winU, wins, mirror, towers, towersM, roofs, stat, cars, boats, bursts, hours, hoursBy, hoursTopic, weeks, laughs, stops;
const st = { mode: 'clock', clock: 1130, day: 0, play: !calm, sel: null, win: -1, filter: 0, person: -1, topic: -1, query: '', walk: false, tour: -1 };
const grow = (d) => { const g = clamp((st.day - d) / 5, 0, 1); return 1 - (1 - g) ** 3; };
const dummy = new THREE.Object3D();

function build(next) {
  if (city) { scene.remove(city); city.remove(lm.group); city.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); }
  lm?.dispose(); data = next; P = plan(data); marks = placeMarks(P, data); stops = tourStops(P, marks);
  city = new THREE.Group(); scene.add(city);
  stat = buildStatic(P); roofs = buildRoofs(P); lm = buildLandmarks(marks); city.add(stat.group, roofs.group, lm.group);
  const box = new THREE.BoxGeometry(1, 1, 1);
  towers = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), P.list.length);
  towers.castShadow = towers.receiveShadow = true; towers.frustumCulled = false;
  const tint = ['#eceae6', '#e2e5ea', '#e9e2d8', '#dde4e6', '#f1efec'], c = new THREE.Color();
  P.list.forEach((d, i) => towers.setColorAt(i, c.set(tint[(d.day * 7) % 5])));
  towersM = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: '#445' }), P.list.length); towersM.frustumCulled = false;
  city.add(towers, towersM);

  const N = data.msgs.length, aB = new Float32Array(N * 4), aW = new Float32Array(N * 4);
  for (const d of P.list) for (let i = 0; i < d.n; i++) {
    const k = d.from + i, m = data.msgs[k];
    aB.set([d.x, d.z, d.w, d.day - P.start], k * 4); aW.set([i, m.min, m.p, m.type], k * 4);
  }
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; g.instanceCount = N;
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4)); g.setAttribute('aW', new THREE.InstancedBufferAttribute(aW, 4));
  g.setAttribute('aHit', new THREE.InstancedBufferAttribute(new Float32Array(N), 1));
  const cols = Array.from({ length: 16 }, (_, i) => new THREE.Color(LIGHTS[data.people[i]?.light ?? 15].color));
  winU = { uCol: { value: cols }, uFog: skyU.uHor, uGlass: { value: new THREE.Color() }, uClock: { value: 0 }, uNight: { value: 1 }, uAll: { value: 0 }, uFilter: { value: 0 }, uPerson: { value: 0 }, uDay: { value: 0 }, uTime: waterU.uTime, uWater: { value: WATER }, uFloor: { value: FLOOR }, uBase: { value: BASE }, uFogN: { value: 70 }, uFogF: { value: 190 }, uMirror: { value: 0 } };
  const mat = (m) => new THREE.ShaderMaterial({ uniforms: { ...winU, uMirror: { value: m } }, vertexShader: S.windowVert, fragmentShader: S.windowFrag, side: m ? THREE.DoubleSide : THREE.FrontSide });
  wins = new THREE.Mesh(g, mat(0)); mirror = new THREE.Mesh(g, mat(1)); wins.frustumCulled = mirror.frustumCulled = false;
  city.add(wins, mirror);

  // 每個十分鐘有多少人說話，決定車、船、煙火
  hours = new Float32Array(144); laughs = new Float32Array(144);
  hoursBy = data.people.map(() => new Float32Array(144)); hoursTopic = TOPICS.map(() => new Float32Array(144));
  const links = new Float32Array(144); weeks = new Float32Array(Math.ceil((P.end - P.start + 1) / 7));
  for (const m of data.msgs) {
    const b = Math.floor(m.min / 10);
    hours[b]++; hoursBy[m.p][b]++; if (m.type === TYPE.link) links[b]++; if (m.topics & 2) laughs[b]++;
    TOPICS.forEach((_, k) => { if (m.topics >> k & 1) hoursTopic[k][b]++; });
    weeks[Math.floor((m.day - P.start) / 7)]++;
  }
  makeTraffic(links); makeFireworks(); makeMarker();
  const s = sun.shadow.camera, r = Math.max(P.W, P.span) * 0.62; Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 200 }); s.updateProjectionMatrix();
  st.sel = null; st.filter = 0; st.person = st.topic = -1; st.query = ''; st.mark = null; clearBubbles(); pool = null;
  chips(); $('bFind').hidden = !data.hasText; $('find').hidden = true; $('q').value = '';
}

let lastGrow = NaN;
function growCity() {
  if (st.day === lastGrow) return;
  lastGrow = st.day; winU.uDay.value = st.day - P.start;
  P.list.forEach((d, i) => {
    const h = d.h * grow(d.day);
    dummy.rotation.set(0, 0, 0); dummy.position.set(d.x, h / 2, d.z); dummy.scale.set(h ? d.w : 0, h || 1e-5, h ? d.w : 0); dummy.updateMatrix(); towers.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 2 * WATER - h / 2; dummy.updateMatrix(); towersM.setMatrixAt(i, dummy.matrix);
  });
  towers.instanceMatrix.needsUpdate = towersM.instanceMatrix.needsUpdate = true; towers.boundingSphere = null;
  roofs.update(grow); renderer.shadowMap.needsUpdate = true;
}

function makeTraffic(links) {
  const total = data.msgs.length, max = Math.max(...hours), share = data.people.map((_, i) => hoursBy[i].reduce((a, b) => a + b, 0));
  const pool = [];
  share.forEach((n, p) => { for (let i = 0, k = Math.max(1, Math.round((n / total) * 190)); i < k; i++) pool.push({ p, rank: (i + 0.5) / k, peak: Math.max(...hoursBy[p]) }); });
  pool.forEach((c, i) => {
    const L = stat.lanes[(i * 7) % stat.lanes.length];
    Object.assign(c, { L, len: Math.hypot(L.x1 - L.x0, L.z1 - L.z0), s: (i * 37.7) % 200, v: 0.9 + ((i * 13) % 10) / 12, k: 0 });
  });
  const geo = new THREE.BoxGeometry(0.15, 0.085, 0.29), mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), pool.length);
  const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.028, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.35, 1) }), pool.length);
  const tail = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.028, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.08, 0.06) }), pool.length);
  const c = new THREE.Color(); pool.forEach((x, i) => mesh.setColorAt(i, c.set(colorOf(x.p))));
  for (const m of [mesh, head, tail]) { m.frustumCulled = false; city.add(m); }
  cars = { pool, mesh, head, tail };

  const nb = 14, hull = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.16, 0.36), new THREE.MeshLambertMaterial({ color: '#f2f4f6' }), nb);
  const cargo = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 0.26), new THREE.MeshLambertMaterial({ color: '#d1493f' }), nb);
  const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.3) }), nb);
  for (const m of [hull, cargo, lamp]) { m.frustumCulled = false; city.add(m); }
  const rows = []; for (let y = P.y0; y < P.y1; y++) rows.push(P.riverZ(y));
  rows.push(P.span / 2 + 3, -P.span / 2 - 3);
  boats = { n: nb, hull, cargo, lamp, rows, links, peak: Math.max(...links, 1), k: new Float32Array(nb) };
  cars.max = max;
}
const near = (arr, t) => { const x = t / 10 - 0.5, i = Math.floor(x), f = x - i; return arr[(i + 144) % 144] * (1 - f) + arr[(i + 1) % 144] * f; };
function moveTraffic(dt, time) {
  const all = st.mode !== 'clock';
  cars.pool.forEach((c, i) => {
    const want = (all ? 0.5 : near(hoursBy[c.p], st.clock) / c.peak) > c.rank && (st.filter !== 1 || st.person === c.p) ? 1 : 0;
    c.k += clamp(want - c.k, -dt * 1.5, dt * 1.5); c.s += dt * c.v;
    const L = c.L, u = c.s % (2 * c.len), back = u > c.len, f = (back ? 2 * c.len - u : u) / c.len, dx = (L.x1 - L.x0) / c.len, dz = (L.z1 - L.z0) / c.len, side = back ? -1 : 1;
    const x = L.x0 + (L.x1 - L.x0) * f - dz * 0.27 * side, z = L.z0 + (L.z1 - L.z0) * f + dx * 0.27 * side, r = Math.atan2(dx * side, dz * side);
    const put = (m, o, y) => { dummy.position.set(x + Math.sin(r) * o, y, z + Math.cos(r) * o); dummy.rotation.set(0, r, 0); dummy.scale.setScalar(c.k || 1e-5); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); };
    put(cars.mesh, 0, 0.06); put(cars.head, 0.145, 0.055); put(cars.tail, -0.145, 0.055);
  });
  cars.mesh.instanceMatrix.needsUpdate = cars.head.instanceMatrix.needsUpdate = cars.tail.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < boats.n; i++) {
    const want = (all ? 0.5 : near(boats.links, st.clock) / boats.peak) > i / boats.n ? 1 : 0;
    boats.k[i] += clamp(want - boats.k[i], -dt, dt);
    const dir = i % 2 ? 1 : -1, range = P.W + 60, x = (((i * 23.7 + time * (0.8 + (i % 4) * 0.15)) % range) - range / 2) * dir, z = boats.rows[i % 3 < 2 ? 0 : 1 + ((i >> 2) % (boats.rows.length - 1))] + dir * 0.9;
    const k = boats.k[i] || 1e-5, bob = Math.sin(time * 1.4 + i) * 0.02; dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(k);
    [[boats.hull, 0, 0.06], [boats.cargo, -0.18 * dir, 0.22], [boats.lamp, 0.42 * dir, 0.3]].forEach(([m, o, y]) => { dummy.position.set(x + o, WATER + y + bob, z); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.instanceMatrix.needsUpdate = true; });
  }
}

const NB = 14, NP = 70;
function makeFireworks() {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(NB * NP * 3), col = new Float32Array(NB * NP * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  pts.frustumCulled = false; city.add(pts);
  const funny = data.msgs.map((m, i) => (m.topics & 2 ? i : -1)).filter((i) => i >= 0);
  bursts = { pts,  pos, col, next: 0, wait: 0, funny, b: Array.from({ length: NB }, () => ({ t: 9 })), dir: Array.from({ length: NP }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / NP, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)]; }) };
}
function launch(i) {
  const m = data.msgs[i], d = P.days.get(m.day), b = bursts.b[bursts.next++ % NB];
  Object.assign(b, { t: 0, x: d.x, y0: d.h, y: d.h + 1.8 + (i % 7) * 0.25, z: d.z, c: new THREE.Color(colorOf(m.p)), r: 0.8 + (i % 5) * 0.16 });
}
function moveFireworks(dt, time) {
  if (!bursts.funny.length) return;
  const rate = st.mode === 'clock' && st.play && !st.filter ? (near(laughs, st.clock) / Math.max(...laughs)) * 2.4 : 0;
  bursts.wait -= dt * rate;
  if (bursts.wait < 0) {
    bursts.wait = 0.5 + ((time * 7.3) % 1);
    const c = bursts.funny.filter((i) => Math.abs(data.msgs[i].min - st.clock) < 15); if (c.length) launch(c[Math.floor(time * 977) % c.length]);
  }
  bursts.b.forEach((b, n) => {
    b.t += dt; const rise = 0.7, e = b.t - rise, fade = e < 0 ? 1 : Math.max(0, 1 - e / 1.7);
    for (let i = 0; i < NP; i++) {
      const k = (n * NP + i) * 3, v = bursts.dir[i];
      if (b.t > 2.5) { bursts.pos[k + 1] = -50; bursts.col[k] = bursts.col[k + 1] = bursts.col[k + 2] = 0; continue; }
      if (e < 0) { if (i > 5) { bursts.pos[k + 1] = -50; continue; } const u = 1 - (1 - b.t / rise) ** 2; bursts.pos[k] = b.x; bursts.pos[k + 1] = b.y0 + (b.y - b.y0) * u - i * 0.006; bursts.pos[k + 2] = b.z; } else {
        const r = b.r * (1 - Math.exp(-e * 3.2)); bursts.pos[k] = b.x + v[0] * r; bursts.pos[k + 1] = b.y + v[1] * r - e * e * 0.28; bursts.pos[k + 2] = b.z + v[2] * r;
      }
      const l = e < 0 ? 0.35 : fade * Math.min(1, 0.06 + e * 2.2) * (1.6 + 0.8 * ((i * 7) % 3)); bursts.col[k] = b.c.r * l; bursts.col[k + 1] = b.c.g * l; bursts.col[k + 2] = b.c.b * l;
    }
  });
  bursts.pts.geometry.attributes.position.needsUpdate = bursts.pts.geometry.attributes.color.needsUpdate = true;
}

// 被選中的樓：一道光柱；被選中的窗：白框
let beam, frame;
function makeMarker() {
  beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  const s = new THREE.Shape([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map((p) => new THREE.Vector2(...p)));
  s.holes.push(new THREE.Path([[-0.36, -0.34], [0.36, -0.34], [0.36, 0.34], [-0.36, 0.34]].map((p) => new THREE.Vector2(...p))));
  frame = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), side: THREE.DoubleSide, depthTest: false, transparent: true, fog: false }));
  frame.renderOrder = 9; beam.visible = frame.visible = false; city.add(beam, frame);
}
function markWindow(i) {
  st.win = i; const d = st.sel; if (!d || i < 0) { frame.visible = false; return; }
  const r = i % PER, s = Math.floor(r / 3), c = (r % 3) - 1, a = (s * Math.PI) / 2, cell = d.w / 3, off = d.w / 2 + 0.02;
  frame.position.set(d.x + Math.cos(a) * c * cell + Math.sin(a) * off, BASE + (Math.floor(i / PER) + 0.5) * FLOOR, d.z - Math.sin(a) * c * cell + Math.cos(a) * off);
  frame.rotation.y = a; frame.scale.set(cell * 1.15, FLOOR * 1.15, 1); frame.visible = true;
}

// ───────── 鏡頭 ─────────
let fly = null;
function flyTo(pos, look, secs = 1.5) {
  if (calm) secs = 0.01;
  fly = { t: 0, secs, p0: camera.position.clone(), l0: ctl.target.clone(), p1: pos, l1: look };
}
function home(quick) {
  // 橫式：低角度看天際線；直式：正對街區，兩岸都入鏡
  const tall = camera.aspect < 1, look = tall ? new THREE.Vector3(0, 0, P.span * 0.03) : new THREE.Vector3(0, 0, 0);
  const dir = (tall ? new THREE.Vector3(0.12, 0.6, 0.79) : new THREE.Vector3(0, 0, 1)).normalize();
  const t = Math.tan((38 * Math.PI) / 360), r = tall ? Math.max((P.W * 0.64) / (t * camera.aspect), P.span * 1.1) : Math.max((P.W * 0.72) / (t * camera.aspect), P.span * 1.2);
  const pos = look.clone().addScaledVector(dir, Math.min(r, 128));
  if (!tall) { look.set(-3.5, 0, P.span * 0.02); pos.set(P.W * 0.24, P.span * 0.25 + 1, P.span * 0.86); }
  if (quick) { camera.position.copy(pos); ctl.target.copy(look); } else flyTo(pos, look, 2);
}
function visit(d, close = 1) {
  const r = (3.2 + d.h * 1.5) * close * (camera.aspect < 1 ? 1.9 : 1), look = new THREE.Vector3(d.x, d.h * 0.5, d.z);
  const dir = camera.position.clone().sub(ctl.target); dir.y = 0; if (dir.lengthSq() < 0.01) dir.set(0.4, 0, 1); dir.normalize();
  flyTo(look.clone().add(new THREE.Vector3(dir.x * r, r * 0.42, dir.z * r)), look, 1.6);
}
function offsetView() {
  const w = innerWidth, h = innerHeight;
  if ($('sheet').hidden) { if (!st.walk) camera.setViewOffset(w, h, 0, h * (camera.aspect < 1 ? 0.07 : 0.12), w, h); else camera.clearViewOffset(); } else if (narrow()) camera.setViewOffset(w, h, 0, h * 0.24, w, h); else camera.setViewOffset(w, h, 180, h * 0.11, w, h);
}

// 鏡頭在這個位置至少要多高，才不會鑽進特色建築。靠近時逐漸抬高，所以不會跳
function clearance(x, z) {
  let y = 0.3;
  const over = (o, hx, hz, top) => {
    const d = Math.max(Math.abs(o.x - x) - hx, Math.abs(o.z - z) - hz, 0); if (d > 1.6) return;
    const k = 1 - d / 1.6; y = Math.max(y, (top + 0.4) * k * k * (3 - 2 * k));
  };
  for (const m of marks) over(m, 1.6, 2.2, (m.y || 0) + m.def.h);
  return y;
}

// 走在街上
const keys = new Set(), walk = { yaw: 0, pitch: 0.12, sx: 0, sy: 0, drag: null };
function setWalk(on) {
  st.walk = on; $('bWalk').setAttribute('aria-pressed', on); ctl.enabled = !on; $('stick').hidden = !on || !matchMedia('(pointer:coarse)').matches; keys.clear();
  if (on) {
    const d = st.sel || P.list.reduce((a, b) => (b.n > a.n ? b : a)); closeSheet();
    const streets = stat.lanes.filter((l) => l.x0 === l.x1).map((l) => l.x0), x = streets.reduce((a, b) => (Math.abs(b - d.x) < Math.abs(a - d.x) ? b : a));
    walk.yaw = Math.atan2(-(d.x - x), 6.5); walk.pitch = 0.22;
    const pos = new THREE.Vector3(x, 0.24, d.z + 6.5); flyTo(pos, pos.clone().add(lookDir()), 1.8);
    say(matchMedia('(pointer:coarse)').matches ? '搖桿走路，拖曳畫面轉頭，點樓看那一天' : 'WASD 或方向鍵走路，拖曳轉頭，點樓看那一天', 5000);
  } else home();
  offsetView(); camera.fov = on ? (camera.aspect < 1 ? 78 : 62) : 38; camera.updateProjectionMatrix();
}
const lookDir = () => new THREE.Vector3(-Math.sin(walk.yaw) * Math.cos(walk.pitch), Math.sin(walk.pitch), -Math.cos(walk.yaw) * Math.cos(walk.pitch));
function stepWalk(dt) {
  const k = (...a) => a.some((c) => keys.has(c));
  const f = (k('w', 'arrowup') ? 1 : 0) - (k('s', 'arrowdown') ? 1 : 0) - walk.sy, r = (k('d', 'arrowright') ? 1 : 0) - (k('a', 'arrowleft') ? 1 : 0) + walk.sx;
  const v = 2.4 * dt, s = Math.sin(walk.yaw), c = Math.cos(walk.yaw), p = camera.position;
  const go = (x, z) => { const hit = P.list.some((d) => grow(d.day) > 0 && Math.abs(d.x - x) < d.w / 2 + 0.12 && Math.abs(d.z - z) < d.w / 2 + 0.12); const wall = marks.some((m) => Math.abs(m.x - x) < (m.back ? 1.95 : 1.3) && Math.abs(m.z - z) < (m.back ? 2.6 : 1.7)); if (!hit && !wall && Math.abs(x) < P.W / 2 && Math.abs(z) < P.span / 2) { p.x = x; p.z = z; } };
  go(p.x + (-s * f + c * r) * v, p.z); go(p.x, p.z + (-c * f - s * r) * v);
  p.y = 0.24; ctl.target.copy(p).add(lookDir()); camera.lookAt(ctl.target);
}

// ───────── 點選 ─────────
const ray = new THREE.Raycaster();
function pick(cx, cy) {
  for (const [ox, oy] of [[0, 0], [0, -9], [9, 0], [-9, 0], [0, 9], [0, -18]]) {
    ray.setFromCamera(new THREE.Vector2(((cx + ox) / innerWidth) * 2 - 1, -((cy + oy) / innerHeight) * 2 + 1), camera);
    const h = ray.intersectObject(towers)[0], g = ray.intersectObjects(lm.proxies)[0];
    if (g && (!h || g.distance < h.distance)) return { mark: g.object.userData.item }; if (!h) continue;
    const d = P.list[h.instanceId], n = h.face.normal; let w = -1;
    if (Math.abs(n.y) < 0.5) {
      const s = n.z > 0.5 ? 0 : n.x > 0.5 ? 1 : n.z < -0.5 ? 2 : 3, a = (s * Math.PI) / 2, u = (h.point.x - d.x) * Math.cos(a) - (h.point.z - d.z) * Math.sin(a);
      w = Math.floor((h.point.y - BASE) / FLOOR) * PER + s * 3 + clamp(Math.floor((u / d.w + 0.5) * 3), 0, 2);
      if (w < 0 || w >= d.n) w = -1;
    }
    return { d, w };
  }
  return null;
}
let down = null;
const gl = renderer.domElement;
gl.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; fly = null; if (st.walk) { walk.drag = [e.clientX, e.clientY]; gl.setPointerCapture(e.pointerId); } });
gl.addEventListener('pointermove', (e) => { if (st.walk && walk.drag && down?.id === e.pointerId) { walk.yaw += (e.clientX - walk.drag[0]) * 0.005; walk.pitch = clamp(walk.pitch + (e.clientY - walk.drag[1]) * 0.004, -0.6, 1.35); walk.drag = [e.clientX, e.clientY]; } });
gl.addEventListener('pointerup', (e) => {
  walk.drag = null;
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) { const h = pick(e.clientX, e.clientY); if (h) { st.tour = -1; if (h.mark) openMark(h.mark, { fly: !st.walk }); else open(h.d, h.w, { fly: !st.walk }); } else if (!$('sheet').hidden) closeSheet(); }
  down = null;
});

// ───────── 一天的內頁 ─────────
function narrate(m) {
  const t = [];
  if (m.type === TYPE.photo) t.push('傳了照片'); else if (m.type === TYPE.sticker) t.push('傳了貼圖'); else if (m.type === TYPE.file) t.push('傳了檔案'); else if (m.type === TYPE.link) t.push('貼了連結'); else if (m.type === TYPE.callStart) t.push('開了群組通話'); else if (m.type === TYPE.callEnd) t.push('結束通話');
  TOPICS.forEach((k, i) => { if (m.topics >> i & 1) t.push(k.verb); });
  return t.join('，');
}
function rowsOf(d) {
  const out = [];
  for (let i = 0; i < d.n; i++) {
    const m = data.msgs[d.from + i];
    if (data.hasText) { out.push({ i, n: 1, m, s: m.text }); continue; }
    const s = narrate(m), last = out[out.length - 1];
    if (!s && last && last.plain && last.m.p === m.p) { last.n++; last.s = `說了 ${last.n} 句話`; } else out.push({ i, n: 1, m, s: s || '說了一句話', plain: !s });
  }
  return out;
}
let mute = 0;
function bubbleRow(m, text, i, head) {
  const b = document.createElement('button'); b.className = 'w'; b.dataset.i = i; b.tabIndex = -1; b.style.setProperty('--c', colorOf(m.p));
  if (head) { const n = document.createElement('b'); n.textContent = nameOf(m.p); b.append(n); }
  const s = document.createElement('span'), t = document.createElement('time'); s.textContent = text; t.textContent = hhmm(data.hasText ? m.min : Math.floor(m.min / 10) * 10); b.append(s, t); return b;
}
function foot(prev, next, a, b) {
  const t = st.tour >= 0; $('shPrev').disabled = t ? st.tour === 0 : !prev; $('shNext').disabled = !t && !next;
  $('shPrev').textContent = t ? '上一站' : a; $('shNext').textContent = !t ? b : st.tour === stops.length - 1 ? '結束導覽' : `下一站（${st.tour + 1}/${stops.length}）`;
}
// 特色建築：列出真的講過的話，前後各帶一句，點了跳到那天
function openMark(m, opt = {}) {
  st.sel = null; st.mark = m; markChip(); clearBubbles(); frame.visible = beam.visible = false;
  $('shName').textContent = m.name; $('shDate').textContent = m.hits.length ? `${dateText(data.msgs[m.hits[0]].day).split('，')[0]}第一次提到` : `位在 ${m.year} 年的區`; $('shText').textContent = m.text; $('shBar').hidden = true;
  const list = $('shList'), rows = []; let lastDay = -1, lastI = -9, lastP = -1;
  const step = Math.max(1, m.hits.length / 120), pickd = m.hits.length ? Array.from({ length: Math.min(120, m.hits.length) }, (_, i) => m.hits[Math.floor(i * step)]) : [];
  for (const h of pickd) for (let i = Math.max(h - 1, lastI + 1); i <= h + 1; i++) {
    const x = data.msgs[i]; if (!x || x.day !== data.msgs[h].day) continue;
    if (x.day !== lastDay || i > lastI + 1) { if (x.day !== lastDay || i > lastI + 8) { const s = document.createElement('div'); s.className = 'w day'; s.textContent = x.day !== lastDay ? dateText(x.day) : '⋯'; rows.push(s); } lastP = -1; }
    const r = bubbleRow(x, x.text, i, x.p !== lastP); if (i === h) r.classList.add('on'); rows.push(r); lastDay = x.day; lastI = i; lastP = x.p;
  }
  if (!rows.length) { const s = document.createElement('div'); s.className = 'w day'; s.textContent = '這個版本不含對話原文。按右上角「匯入」選你的 LINE 匯出檔，就能讀到。'; rows.push(s); }
  list.replaceChildren(...rows); list.scrollTop = 0;
  const k = marks.indexOf(m); foot(k > 0, k < marks.length - 1, '上一座', '下一座');
  $('sheet').hidden = false; document.body.classList.add('open'); $('note').hidden = true; offsetView();
  if (opt.fly !== false) { const r = camera.aspect < 1 ? 15.5 : 9, look = new THREE.Vector3(m.x, (m.y || 0) + Math.max(1, m.def.h * 0.45), m.z); flyTo(new THREE.Vector3(m.x + r * 0.3, (m.y || 0) + r * (m.back ? 0.72 : 0.42) + 0.6, m.z + r * 0.86), look, 1.5); }
}

// 對話泡泡：時鐘走到的那一刻，真的有人說過的話，從那扇窗冒出來
let pool = null, bubs = [], bubWait = 0.4;
const bubBox = $('bubbles'), v3 = new THREE.Vector3();
function clearBubbles() { bubs.forEach((b) => b.el.remove()); bubs = []; }
function moveBubbles(dt) {
  if (!data.hasText || !$('sheet').hidden) return;
  if (!pool) { pool = Array.from({ length: 144 }, () => []); data.msgs.forEach((m, i) => { if (m.type === TYPE.text && m.text.length > 3 && m.text.length < 34 && !/[〔＊\n]|^（|^\[|通話已|^(@\S+\s*)+$/.test(m.text)) pool[Math.floor(m.min / 10)].push(i); }); }
  const w = innerWidth, h = innerHeight, max = narrow() ? 3 : 6, lo = h - (narrow() ? 215 : 190);
  bubs = bubs.filter((b) => { b.t += dt; if (b.t > 4.6) { b.el.remove(); return false; } b.el.style.opacity = b.t > 4.2 ? 0 : 1; return true; });
  const place = (b) => { v3.set(b.x, b.y, b.z).project(camera); b.sx = ((v3.x + 1) / 2) * w; b.sy = ((1 - v3.y) / 2) * h; return v3.z < 1 && b.sx > 4 && b.sx + (b.w || 150) < w - 4 && b.sy - (b.h || 50) > 70 && b.sy < lo; };
  bubs.forEach((b) => { const ok = place(b); b.el.style.visibility = ok ? '' : 'hidden'; b.el.style.transform = `translate(${b.sx}px,${b.sy - b.h - 8}px)`; });
  bubWait -= dt; if (bubWait > 0 || bubs.length >= max || st.mode === 'history') return; bubWait = 0.25;
  const src = st.mode === 'clock' ? pool[Math.floor(st.clock / 10) % 144] : pool[Math.floor(Math.random() * 144)]; if (!src.length) return;
  for (let k = 0; k < 14; k++) {
    const i = src[Math.floor(Math.random() * src.length)], m = data.msgs[i]; if (st.filter === 1 && m.p !== st.person) continue; if (st.filter === 2 && !wins.geometry.attributes.aHit.array[i]) continue;
    const d = P.days.get(m.day), b = { t: 0, x: d.x, y: d.h + 0.1, z: d.z, w: 190, h: 56 }; if (!place(b)) continue;
    if (bubs.some((o) => Math.abs(o.sx - b.sx) < 215 && Math.abs(o.sy - b.sy) < 76)) continue;
    const el = document.createElement('div'), n = document.createElement('b'); el.className = 'bub'; n.textContent = nameOf(m.p); el.style.setProperty('--c', colorOf(m.p)); el.append(n, m.text); bubBox.append(el);
    b.el = el; b.w = el.offsetWidth; b.h = el.offsetHeight; el.style.transform = `translate(${b.sx}px,${b.sy - b.h - 8}px)`; bubs.push(b); break;
  }
}
function open(d, w = -1, opt = {}) {
  st.sel = d; st.mark = null; clearBubbles();
  if (grow(d.day) < 1 && st.mode === 'history') { st.day = d.day + 6; st.play = false; }
  $('shName').textContent = d.name; $('shDate').textContent = `${dateText(d.day)}，${fmt(d.n)} 則`;
  const rank = d.by.map((n, p) => [n, p]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]);
  const kind = d.kind >= 0 ? `這天特別常${TOPICS[d.kind].verb}。` : '';
  $('shText').textContent = opt.text || `${nameOf(rank[0][1])}話最多，佔 ${Math.round((rank[0][0] / d.n) * 100)}%。${kind}`;
  $('shBar').replaceChildren(...rank.map(([n, p]) => { const i = document.createElement('i'); i.style.cssText = `flex:${n};--c:${colorOf(p)}`; return i; }));
  $('shBar').hidden = false;
  const rows = rowsOf(d), list = $('shList');
  let last = -1;
  list.replaceChildren(...rows.map((r) => { const b = bubbleRow(r.m, r.s, r.i, r.m.p !== last); b.dataset.n = r.n; last = r.m.p; return b; }));
  const k = P.list.indexOf(d);
  foot(k > 0, k < P.list.length - 1, '前一天', '後一天');
  $('sheet').hidden = false; document.body.classList.add('open'); $('note').hidden = true; offsetView();
  list.scrollTop = 0; beam.visible = true; beam.scale.y = 14; beam.position.set(d.x, d.h + 7, d.z);
  if (w >= 0) choose(w, true); else choose(0);
  if (opt.fly !== false) visit(d);
}
function choose(i, scroll) {
  const list = $('shList'), el = st.sel && [...list.children].find((b) => +b.dataset.i <= i && i < +b.dataset.i + +b.dataset.n); if (!el) return;
  list.querySelector('.on')?.classList.remove('on'); el.classList.add('on'); markWindow(i);
  if (scroll) { mute = performance.now() + 300; list.scrollTop = el.offsetTop - list.clientHeight * 0.35; }
}
// 捲動對話，亮框就沿著樓往上爬
$('shList').addEventListener('scroll', () => {
  if (performance.now() < mute) return; const l = $('shList'); if (!st.sel) return; const max = l.scrollHeight - l.clientHeight; if (max < 4) return;
  const y = l.scrollTop + (l.scrollTop / max) * (l.clientHeight - 10) + 5; let a = 0, b = l.children.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (l.children[m].offsetTop <= y) a = m; else b = m - 1; }
  choose(+l.children[a].dataset.i);
}, { passive: true });
$('shList').addEventListener('click', (e) => { const b = e.target.closest('.w'); if (!b || !b.dataset.i) return; if (st.mark) { const i = +b.dataset.i, d = P.days.get(data.msgs[i].day); st.tour = -1; open(d, i - d.from); } else choose(+b.dataset.i); });
function closeSheet() { st.sel = null; st.mark = null; markChip(); st.tour = -1; $('sheet').hidden = true; document.body.classList.remove('open'); beam.visible = frame.visible = false; offsetView(); }
$('shClose').onclick = () => { closeSheet(); if (!st.walk) home(); };
const tourGo = (i) => { st.tour = i; const s = stops[i]; if (s.mark) openMark(s.mark); else open(s.d, -1, { text: s.text }); };
const hop = (k) => { if (st.tour >= 0) { const i = st.tour + k; if (i >= stops.length) { closeSheet(); home(); } else tourGo(Math.max(i, 0)); } else if (st.mark) { const i = marks.indexOf(st.mark) + k; if (marks[i]) openMark(marks[i]); } else { const d = P.list[P.list.indexOf(st.sel) + k]; if (d) open(d); } };
$('shPrev').onclick = () => hop(-1); $('shNext').onclick = () => hop(1);

// ───────── 篩選、搜尋 ─────────
function say(t, ms) { const n = $('note'); n.textContent = t; n.hidden = !t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => { n.hidden = true; }, ms); }
let tabs = {}, tab = 'marks';
function showTab(t) { tab = t; document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === t)); $('chips').replaceChildren(...(tabs[t] || [])); $('chips').scrollLeft = 0; }
document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => { if (st.filter) { setFilter(null, 0); } showTab(b.dataset.tab); }; });
function markChip() { (tabs.marks || []).forEach((b) => b.setAttribute('aria-pressed', b._m === st.mark)); }
function chips() {
  const tot = data.people.map(() => 0); data.msgs.forEach((m) => tot[m.p]++);
  const mk = (cls, name, color, fn) => { const b = document.createElement('button'); b.className = cls; b.setAttribute('aria-pressed', 'false'); if (color) b.style.setProperty('--c', color); b.append(document.createElement('i'), name); b.onclick = () => fn(b); return b; };
  const ppl = tot.map((n, p) => [n, p]).sort((a, b) => b[0] - a[0]).map(([n, p]) => { const l = LIGHTS[data.people[p].light]; return mk('', nameOf(p), l.color, (b) => setFilter(b, 1, p, `${nameOf(p)}：${l.line}，共 ${fmt(n)} 則。`)); });
  const tps = TOPICS.map((t, k) => mk('t', t.name, '', (b) => { const hit = mark((m) => m.topics >> k & 1); setFilter(b, 2, k, `${t.name}：一共 ${fmt(hit)} 則。`); }));
  const lms = marks.map((m) => { const b = mk('m', m.name, '#0a6a48', () => { st.tour = -1; if (st.walk) setWalk(false); openMark(m); }); b._m = m; return b; });
  tabs = { marks: lms, people: ppl, topics: tps }; showTab(tab);
}
function mark(f) { const a = wins.geometry.attributes.aHit; let n = 0; data.msgs.forEach((m, i) => { const h = f(m) ? 1 : 0; a.array[i] = h; n += h; }); a.needsUpdate = true; return n; }
function setFilter(b, mode, who, text) {
  const on = mode && b?.getAttribute('aria-pressed') !== 'true';
  document.querySelectorAll('#chips button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
  st.filter = on ? mode : 0; st.person = on && mode === 1 ? who : -1; st.topic = on && mode === 2 ? who : -1; if (b && on) b.setAttribute('aria-pressed', 'true');
  winU.uFilter.value = st.filter; winU.uPerson.value = st.person; say(on ? text : ''); drawScrub();
}
$('bFind').onclick = () => { const f = $('find'); f.hidden = !f.hidden; if (!f.hidden) $('q').focus(); else if (st.query) { st.query = ''; $('q').value = ''; setFilter(null, 0); say(''); } };
let hits = [], hitAt = -1;
$('nextHit').onclick = () => { if (!hits.length) return; hitAt = (hitAt + 1) % hits.length; const i = hits[hitAt], d = P.days.get(data.msgs[i].day); st.tour = -1; open(d, i - d.from, { text: `「${st.query}」第 ${fmt(hitAt + 1)} 則，共 ${fmt(hits.length)} 則。` }); };
$('find').onsubmit = (e) => {
  e.preventDefault(); const q = $('q').value.trim().toLowerCase(); st.query = q; $('q').blur(); hits = []; hitAt = -1; $('nextHit').hidden = true;
  if (!q) { document.querySelectorAll('#chips button').forEach((x) => x.setAttribute('aria-pressed', 'false')); st.filter = winU.uFilter.value = 0; say(''); return; }
  const n = mark((m) => m.text.toLowerCase().includes(q)); data.msgs.forEach((m, i) => { if (m.text.toLowerCase().includes(q)) hits.push(i); }); $('nextHit').hidden = !n; setFilter(null, 2, -1, n ? `「${q}」出現在 ${fmt(n)} 則訊息，已在城市裡點亮` : `沒有人說過「${q}」，換個詞試試`);
};

// ───────── 時間軸 ─────────
const scrub = $('scrub'), sk = scrub.getContext('2d');
function drawScrub() {
  const w = scrub.clientWidth, h = scrub.clientHeight, r = Math.min(devicePixelRatio, 2); if (!w) return;
  if (scrub.width !== Math.round(w * r)) { scrub.width = w * r; scrub.height = h * r; }
  sk.setTransform(r, 0, 0, r, 0, 0); sk.clearRect(0, 0, w, h);
  const hist = st.mode === 'history', A = hist ? weeks : hours, B = hist || !st.filter ? null : st.person >= 0 ? hoursBy[st.person] : st.topic >= 0 ? hoursTopic[st.topic] : null;
  const f = hist ? (st.day - P.start) / (P.end - P.start + 6) : st.clock / 1440, bh = h - 15, src = B || A, max = Math.max(...src), bw = w / src.length;
  const col = B && st.person >= 0 ? colorOf(st.person) : '#ffffff';
  for (let i = 0; i < src.length; i++) { const v = Math.max((src[i] / max) * bh, 1), past = (i + 0.5) / src.length <= f; sk.globalAlpha = st.mode === 'all' ? 0.8 : hist ? (past ? 0.95 : 0.3) : 0.35 + 0.6 * Math.exp(-((((f - (i + 0.5) / src.length + 1) % 1) * 24) / 2.2)); sk.fillStyle = col; sk.fillRect(i * bw, bh - v, Math.max(bw - 0.8, 0.8), v); }
  sk.globalAlpha = 0.85; sk.fillStyle = '#fff'; sk.font = '11px system-ui,sans-serif'; sk.textBaseline = 'alphabetic';
  if (hist) { let last = -99; for (let y = P.y0; y <= P.y1; y++) for (let m = 0; m < 12; m += 3) { const x = ((Date.UTC(y, m, 1) / 864e5 - P.start) / (P.end - P.start)) * w; if (x >= 0 && x < w - 30 && x - last > 44) { sk.fillText(m ? `${m + 1} 月` : `${y}`, x, h - 2); last = x; } } } else for (const t of [0, 6, 12, 18]) sk.fillText(`${t} 點`, (t / 24) * w + 1, h - 2);
  sk.globalAlpha = 1; if (st.mode !== 'all') sk.fillRect(clamp(f * w - 1, 0, w - 2), 0, 2, bh);
}
function label() {
  const o = $('now'), s = document.createElement('small');
  if (st.mode === 'clock') { const t = hhmm(Math.floor(st.clock / 5) * 5); if (o.dataset.k === t) return; o.dataset.k = t; s.textContent = `這個鐘點共 ${fmt(hourCount(st.clock))} 則`; o.replaceChildren(t, s); } else if (st.mode === 'history') {
    const n = Math.min(Math.floor(st.day), P.end), k = 'd' + n; if (o.dataset.k === k) return; o.dataset.k = k; const t = ymd(Math.max(n, P.start)); let c = 0; for (const d of P.list) if (d.day <= n) c += d.n; s.textContent = `累計 ${fmt(c)} 則`; o.replaceChildren(`${t.y}.${t.m + 1}.${t.d}`, s);
  } else { if (o.dataset.k === 'all') return; o.dataset.k = 'all'; s.textContent = `${fmt(P.list.length)} 天`; o.replaceChildren(`${fmt(data.msgs.length)} 則`, s); }
  scrub.setAttribute('aria-valuemax', st.mode === 'history' ? P.end - P.start : 1439); scrub.setAttribute('aria-valuenow', Math.round(st.mode === 'history' ? st.day - P.start : st.clock)); scrub.setAttribute('aria-valuetext', o.textContent);
}
const hourCount = (t) => { const h = Math.floor(t / 60) % 24; let n = 0; for (let i = 0; i < 6; i++) n += hours[h * 6 + i]; return n; };
function setMode(m) {
  st.mode = m; document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
  if (m === 'history') { if (st.day > P.end) st.day = P.start - 1; st.play = !calm; } else st.day = P.end + 6;
  if (m === 'clock' && !calm) st.play = true;
  $('play').hidden = m === 'all'; ui();
}
function ui() { $('play').classList.toggle('on', st.play); label(); drawScrub(); }
document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); });
$('play').onclick = () => { st.play = !st.play; if (st.mode === 'history' && st.play && st.day > P.end) st.day = P.start - 1; ui(); };
const seek = (e) => { const b = scrub.getBoundingClientRect(), f = clamp((e.clientX - b.left) / b.width, 0, 0.9999); if (st.mode === 'all') setMode('clock'); if (st.mode === 'clock') st.clock = f * 1440; else st.day = P.start + f * (P.end - P.start + 6); st.play = false; ui(); };
scrub.addEventListener('pointerdown', (e) => { scrub.setPointerCapture(e.pointerId); seek(e); });
scrub.addEventListener('pointermove', (e) => { if (scrub.hasPointerCapture(e.pointerId)) seek(e); });
scrub.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!k) return; e.preventDefault(); e.stopPropagation(); if (st.mode === 'history') st.day = clamp(st.day + k * 7, P.start, P.end + 6); else st.clock = (st.clock + k * 10 + 1440) % 1440; st.play = false; ui(); });

// ───────── 工具列、匯入 ─────────
$('bTour').onclick = () => { if (st.walk) setWalk(false); setMode('all'); tourGo(0); };
$('bWalk').onclick = () => setWalk(!st.walk);
$('bLoad').onclick = () => { $('dlgErr').textContent = ''; $('dlgDemo').hidden = !imported; $('dlg').showModal(); };
$('dlgClose').onclick = () => $('dlg').close();
$('dlgPick').onclick = () => $('file').click();
$('dlgDemo').onclick = () => { $('dlg').close(); imported = false; start(base()); };
$('file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) load(f); };
let imported = false;
async function load(f) {
  try { const d = parseLine(await f.text()); if ($('dlg').open) $('dlg').close(); imported = true; start(d); say(`讀到 ${fmt(d.msgs.length)} 則訊息。點任何一棟樓，就能讀到那天的對話。`, 6000); } catch (err) {
    console.error(err); $('dlgErr').textContent = '這個檔案裡找不到 LINE 的聊天記錄。請選 LINE 匯出的原始 .txt 檔。'; if (!$('dlg').open) $('dlg').showModal();
  }
}
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) load(f); });
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' || $('dlg').open) return; if (e.key === 'Escape') { if (!$('sheet').hidden) $('shClose').click(); else if (st.walk) setWalk(false); } if (st.walk) { keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); } else if (st.sel && e.key === 'ArrowRight') hop(1); else if (st.sel && e.key === 'ArrowLeft') hop(-1); });
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
const stick = $('stick'), knob = stick.firstElementChild;
const stickMove = (e) => { const b = stick.getBoundingClientRect(); let x = (e.clientX - b.left - 56) / 40, y = (e.clientY - b.top - 56) / 40; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } walk.sx = x; walk.sy = y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); stickMove(e); }); stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) stickMove(e); });
for (const n of ['pointerup', 'pointercancel']) stick.addEventListener(n, () => { walk.sx = walk.sy = 0; knob.style.transform = ''; });

// ───────── 主迴圈 ─────────
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); bloom.setSize(w * ratio * 0.5, h * ratio * 0.5);
  camera.aspect = w / h; offsetView(); camera.updateProjectionMatrix(); drawScrub();
}
addEventListener('resize', resize);
let time = 0, tick = 0, allMix = 0;
function step(dt) {
  time += dt; tick++; waterU.uTime.value = calm ? 0 : time;
  if (st.play && st.mode === 'clock') st.clock = (st.clock + dt * 14) % 1440;
  if (st.play && st.mode === 'history') { st.day += (dt * (P.end - P.start)) / 24; if (st.day > P.end + 6) { st.day = P.end + 6; st.play = false; ui(); } }
  allMix += clamp((st.mode === 'clock' ? 0 : 1) - allMix, -dt * 1.2, dt * 1.2);
  paintSky(st.mode === 'clock' ? st.clock : 1225);
  winU.uClock.value = st.clock; winU.uNight.value = night; winU.uAll.value = allMix; winU.uGlass.value.set('#4a5a78').lerp(new THREE.Color('#141c36'), night);
  towersM.material.color.copy(skyU.uHor.value).multiplyScalar(0.55 - night * 0.2);
  stat.bulb.color.setRGB(0.35 + night * 2, 0.33 + night * 1.5, 0.3 + night * 0.8); stat.marks.forEach((m) => { m.material.opacity = 0.95 - night * 0.2; }); stat.pools.opacity = night * 0.5;
  roofs.red.color.setRGB(0.6 + (calm ? 1 : Math.max(0, Math.sin(time * 2.6))) * 2.4, 0.05, 0.04);
  const fogN = Math.max(60, camera.position.distanceTo(ctl.target) * 1.35); scene.fog.near = winU.uFogN.value = fogN; scene.fog.far = winU.uFogF.value = fogN * 2.6;
  if (beam.visible) beam.scale.x = beam.scale.z = Math.max(0.12, camera.position.distanceTo(beam.position) * 0.022);
  growCity(); lm.update(calm ? 0 : time, st.clock); moveBubbles(dt); moveTraffic(calm ? 0 : dt, time); moveFireworks(dt, time);
  if (tick % 8 === 1) renderer.shadowMap.needsUpdate = true;
  if (fly) { fly.t = Math.min(1, fly.t + dt / fly.secs); const e = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2; camera.position.lerpVectors(fly.p0, fly.p1, e); ctl.target.lerpVectors(fly.l0, fly.l1, e); camera.lookAt(ctl.target); if (fly.t >= 1) fly = null; } else if (st.walk) stepWalk(dt); else {
    // 雙指拖曳時別讓視角跑出城市或鑽到地底
    const t = ctl.target, x = clamp(t.x, -P.W * 0.6, P.W * 0.6), y = clamp(t.y, 0, 12), z = clamp(t.z, -P.span * 0.6, P.span * 0.6); camera.position.x += x - t.x; camera.position.y += y - t.y; camera.position.z += z - t.z; t.set(x, y, z);
    ctl.update(); const need = Math.max(0.3, clearance(camera.position.x, camera.position.z)) - camera.position.y;
    if (need > 0) camera.position.y += need * Math.min(1, dt * 9); if (camera.position.y < 0.3) camera.position.y = 0.3;
  }
  if (st.play && tick % 4 === 0) { label(); drawScrub(); }
}
function start(d) {
  if (st.walk) { st.walk = false; $('bWalk').setAttribute('aria-pressed', false); ctl.enabled = true; $('stick').hidden = true; camera.fov = 38; }
  $('sheet').hidden = true; document.body.classList.remove('open'); lastGrow = NaN; build(d); st.day = P.end + 6; say(''); fly = null; resize(); home(true); setMode('clock'); if (calm) st.clock = 1380;
}
const full = $('full');
async function readFull() {
  const bytes = Uint8Array.from(atob(full.textContent), (c) => c.charCodeAt(0)); full.remove();
  return unpackFull(JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()));
}
let base = () => unpackDemo(demo);
if (full) { const d = await readFull(); base = () => d; }
start(base());
window.chatcity = { st, get marks() { return marks; }, openMark, showTab, step, render: () => composer.render(), open, tourGo, setWalk, load: (t) => start(parseLine(t)), P: () => P, camera, ctl, launch, get bursts() { return bursts; } };
if (!still) {
  let prev = performance.now(), slow = 0;
  const loop = (t) => {
    requestAnimationFrame(loop); const raw = (t - prev) / 1000, dt = Math.min(raw, 0.05); prev = t;
    if (raw < 0.5) slow = slow * 0.96 + raw * 0.04;
    if (tick > 90 && slow > 0.03 && ratio > 0.9 && !down) { ratio = Math.max(0.85, ratio * 0.8); slow = 0.016; resize(); } // 跑不動就降解析度
    step(dt); composer.render();
  };
  requestAnimationFrame(loop);
}
