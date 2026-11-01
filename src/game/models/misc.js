// 三角コーン・塗られた箱（tile_042.dat）・親エージェントのホログラム。
import * as THREE from 'three';
import { rbox, cyl, mesh, group, canvasTex } from './kit.js';

// ================================================================ 三角コーン
// Clawd と同じ背丈（0.64m）・同じ色。『IMG 0042』では見分けがつかなかった。動かない
export function buildCone(M) {
  const root = new THREE.Group();
  root.name = 'cone';
  const body = group(root, null, 'body');
  const orange = M.std({ color: 0xc87650, roughness: 0.5, envMapIntensity: 0.6 }, 'coneOrange');
  const white = M.std({ color: 0xf4f2ee, roughness: 0.3, emissive: 0x222222, emissiveIntensity: 0.5 }, 'coneWhite');
  const base = M.std({ color: 0x9c5a3c, roughness: 0.7 }, 'coneBase');
  mesh(rbox(0.38, 0.035, 0.38, 0.012), base, body, [0, 0.0175, 0]);
  mesh(cyl(0.028, 0.15, 0.6, 40), orange, body, [0, 0.035 + 0.3, 0]);
  mesh(cyl(0.106, 0.122, 0.07, 40), white, body, [0, 0.21, 0]);
  mesh(cyl(0.064, 0.08, 0.06, 40), white, body, [0, 0.4, 0]);
  const rig = {
    state: 'idle', timer: 0, t: 0, walkSpeed: 0, wob: 0,
    set(s) { if (s === 'joy' || s === 'surprise') this.wob = 1; this.state = 'idle'; },
    lookAt() {},
    update(dt) {
      // 喜べと言われても、ほんの少し揺れるだけ
      this.t += dt;
      this.wob = Math.max(0, this.wob - dt * 0.9);
      body.rotation.z = Math.sin(this.t * 14) * 0.035 * this.wob;
    },
  };
  return { P: { root, body }, rig, height: 0.64, width: 0.4, headY: 0.82, loco: 'none' };
}

// ================================================================ tile_042.dat（『ひとり多い』の 7 人目）
// データの箱（幅 0.60・高さ 0.62・奥行き 0.40、Clawd と同じ大きさ）。前の面にアート係が Clawd の顔を塗った。
// オレンジ #D9875F（本物より明るい）、目の大きさがずれ、右目から黒が垂れ、ほっぺはピンク。ほかの面は暗い青のガラスにデータの格子、縁がシアン。
// 最初から広場の端に立っていて、動かない
export function buildTileBox(M) {
  const root = new THREE.Group();
  root.name = 'tile42';
  const body = group(root, null, 'body');
  const W = 0.6, Hh = 0.62, D = 0.4;
  const front = canvasTex(300, 310, (c, w, h) => {
    c.fillStyle = '#d9875f'; c.fillRect(0, 0, w, h);
    // 筆の跡
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(${200 + Math.random() * 40},${110 + Math.random() * 40},${70 + Math.random() * 30},0.25)`;
      c.fillRect(Math.random() * w, Math.random() * h, 40 + Math.random() * 80, 6 + Math.random() * 8);
    }
    c.fillStyle = '#141414';
    c.fillRect(70, 92, 40, 40);    // 左目
    c.fillRect(176, 84, 54, 54);   // 右目（大きい）
    c.fillRect(196, 136, 12, 70);  // 垂れ
    c.beginPath(); c.arc(202, 206, 9, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,140,170,0.75)';
    c.beginPath(); c.ellipse(70, 168, 26, 14, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(236, 172, 26, 14, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = '14px ui-monospace, Menlo, monospace'; c.fillText('tile_042.dat', 10, h - 12);
  });
  const side = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#0d1b33'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(80,200,255,0.35)'; c.lineWidth = 1;
    for (let i = 0; i <= w; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
    c.fillStyle = 'rgba(120,220,255,0.55)'; c.font = '10px ui-monospace, Menlo, monospace';
    for (let y = 14; y < h; y += 16) c.fillText(Array.from({ length: 6 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join(' '), 4, y);
  });
  const sideM = M.std({ color: 0xffffff, map: side, roughness: 0.15, metalness: 0.1, emissive: 0x0a2440, emissiveIntensity: 0.6, envMapIntensity: 1.2 }, 'tileSide');
  const frontM = M.std({ color: 0xffffff, map: front, roughness: 0.6 }, 'tileFront');
  const mats = [sideM, sideM, sideM, sideM, frontM, sideM];
  const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(W, Hh, D), mats);
  boxMesh.position.y = Hh / 2;
  boxMesh.castShadow = boxMesh.receiveShadow = true;
  body.add(boxMesh);
  // 縁のシアンの光（細い角柱）
  const edge = M.std({ color: 0x041018, emissive: 0x4fd8ff, emissiveIntensity: 2.4 }, 'tileEdge');
  const e = 0.012;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) mesh(rbox(e, Hh + e, e, 0.003), edge, body, [x * W / 2, Hh / 2, z * D / 2]);
  for (const y of [0, Hh]) for (const z of [-1, 1]) mesh(rbox(W + e, e, e, 0.003), edge, body, [0, y, z * D / 2]);
  for (const y of [0, Hh]) for (const x of [-1, 1]) mesh(rbox(e, e, D + e, 0.003), edge, body, [x * W / 2, y, 0]);
  const rig = { state: 'idle', timer: 0, walkSpeed: 0, set() {}, lookAt() {}, update() {} };
  return { P: { root, body }, rig, height: 0.62, width: 0.6, headY: 0.85, loco: 'none' };
}

// ================================================================ 親エージェント（交差点の上空に浮かぶ、巨大なピクセルの Clawd のホログラム）
// 正典では 3.6×2.6m。エレベーターの前に出すので小さくする（幅 1.5m）。ピクセルの粒が集まって形になる（reveal 0→1）
const HOLO_SHADER = {
  vertexShader: /* glsl */ `
    attribute vec3 aFrom;
    attribute float aDelay;
    uniform float uReveal;
    varying float vY;
    varying float vA;
    void main() {
      float k = clamp((uReveal - aDelay) / 0.45, 0.0, 1.0);
      k = k * k * (3.0 - 2.0 * k);
      vec4 local = instanceMatrix * vec4(position, 1.0);
      local.xyz += aFrom * (1.0 - k);
      vec4 wp = modelMatrix * local;
      vY = wp.y;
      vA = k;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uFlicker;
    uniform vec3 uColor;
    varying float vY;
    varying float vA;
    void main() {
      float scan = 0.6 + 0.4 * sin(vY * 140.0 - uTime * 5.0);
      float a = vA * (0.55 + 0.45 * scan) * (0.82 + 0.18 * uFlicker);
      gl_FragColor = vec4(uColor * (0.38 + 0.3 * scan) * a, 1.0);
    }`,
};

export function buildParentHolo(M) {
  const root = new THREE.Group();
  root.name = 'parent';
  const float = group(root, [0, 0.95, 0], 'float');
  // SVG（150×110）を 5px のマスで粒にする。目は穴
  const rects = [[32, 8, 86, 66], [12, 35, 24, 22], [114, 35, 24, 22], [32, 74, 11, 22], [53, 74, 11, 22], [86, 74, 11, 22], [107, 74, 11, 22]];
  const holes = [[50, 22, 13, 13], [88, 22, 13, 13]];
  const inside = (x, y, r) => x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
  const cells = [];
  const CELL = 5, S = 0.01; // 1px = 1cm → 幅 1.5m
  for (let y = 0; y < 110; y += CELL) for (let x = 0; x < 150; x += CELL) {
    const cx = x + CELL / 2, cy = y + CELL / 2;
    if (rects.some((r) => inside(cx, cy, r)) && !holes.some((r) => inside(cx, cy, r))) cells.push([(cx - 75) * S, (55 - cy) * S]);
  }
  const geo = new THREE.BoxGeometry(CELL * S * 0.82, CELL * S * 0.82, CELL * S * 0.82);
  const from = new Float32Array(cells.length * 3);
  const delay = new Float32Array(cells.length);
  cells.forEach(([x, y], i) => {
    const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 1.4;
    from[i * 3] = Math.cos(a) * r; from[i * 3 + 1] = (Math.random() - 0.3) * 1.6; from[i * 3 + 2] = Math.sin(a) * r * 0.6;
    delay[i] = Math.random() * 0.5 + (0.55 - y) * 0.15;
  });
  geo.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 3));
  geo.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delay, 1));
  const uniforms = { uTime: { value: 0 }, uReveal: { value: 1 }, uFlicker: { value: 1 }, uColor: { value: new THREE.Color(1.0, 0.46, 0.22) } };
  const mat = M.keep(new THREE.ShaderMaterial({ ...HOLO_SHADER, uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const inst = new THREE.InstancedMesh(geo, mat, cells.length);
  const m4 = new THREE.Matrix4();
  cells.forEach(([x, y], i) => { m4.makeTranslation(x, y, 0); inst.setMatrixAt(i, m4); });
  inst.frustumCulled = false;
  inst.renderOrder = 4;
  float.add(inst);
  // 表示板（TASK と進み具合）
  const boardTex = canvasTex(512, 96, (c, w, h) => {
    c.fillStyle = 'rgba(255,140,80,0.12)'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,170,110,0.8)'; c.lineWidth = 3; c.strokeRect(2, 2, w - 4, h - 4);
    c.fillStyle = '#ffd2b0'; c.font = 'bold 34px ui-monospace, Menlo, monospace'; c.textBaseline = 'middle';
    c.fillText('TASK spawn_subagents', 20, h / 2 - 2);
    c.textAlign = 'right'; c.fillText('1/1', w - 20, h / 2 - 2);
  });
  const boardMat = M.keep(new THREE.MeshBasicMaterial({ map: boardTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1.0, 0.85, 0.75) }));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.17), boardMat);
  board.position.set(0, -0.72, 0);
  board.renderOrder = 4;
  float.add(board);
  // 下の投影の光（床の円）
  const ringTex = canvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,170,110,0.9)'); g.addColorStop(0.5, 'rgba(255,120,60,0.35)'); g.addColorStop(1, 'rgba(255,120,60,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const padMat = M.keep(new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.005;
  root.add(pad);

  const rig = {
    state: 'idle', timer: 0, t: 0, walkSpeed: 0, reveal: 1,
    set(s, dur = 0) { this.state = s; this.timer = dur; },
    lookAt() {},
    update(dt) {
      this.t += dt;
      uniforms.uTime.value = this.t;
      uniforms.uReveal.value = this.reveal;
      uniforms.uFlicker.value = Math.random() < 0.06 ? 0.4 : 1;
      float.position.y = 0.95 + Math.sin(this.t * 1.1) * 0.03;
      float.rotation.y = Math.sin(this.t * 0.6) * 0.12;
      const k = Math.min(1, this.reveal);
      boardMat.opacity = Math.max(0, (k - 0.6) / 0.4);
      padMat.opacity = k;
      if (this.state === 'joy') float.scale.setScalar(1 + Math.sin(this.t * 10) * 0.02); else float.scale.setScalar(1);
    },
  };
  return { P: { root, float, uniforms }, rig, height: 1.6, width: 1.5, headY: 1.65, loco: 'holo' };
}
