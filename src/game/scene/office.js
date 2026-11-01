// 62F の作業部屋の窓側：全面ガラスの窓と夜景、Clawd の机（ホーム画面の舞台）。
// 寸法・色は「アニメ・ドラマ」の資料（住まい_詳細.md の 9 章、Flow Desk）から：
//   机は昇降デスク（オークの天板 2.1×0.76、上面 y=0.625、白い脚）、窓の手前。Clawd は机の窓側の椅子（座面 y=0.52、背もたれは低め）。
//   腕が短いので分割キーボード（下が RGB に光る）。机の奥から投影バー、ホログラムの画面 3 枚（コード／ターミナル／上の画面）。
//   ニキシー管（時刻 HH:MM、オレンジ）、多肉植物、机の右にロボットアーム（白とコーラル）、真上に細長いペンダントライト。
// 座標は hall.js と同じ（エレベーターの壁が z=0、窓は z=7）。左右は、ガチャの見せ方に合わせて正典とは決めていない。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeStatic } from '../../core/merge.js';

export const OFFICE = {
  WINDOW_Z: 7.0,
  DESK: { x: 0.5, y: 0.625, z: 5.65, w: 2.1, d: 0.76 },
  SEAT: new THREE.Vector3(0.5, 0.52, 6.28),
};

function canvasTex(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { c, g: c.getContext('2d'), t };
}

const CODE = [
  ['// bugs.ts — 画面から飛び出したやつを、みんなで直す', 'c'],
  ['import { summon, team } from "./subagents";', 'k'],
  ['', ''],
  ['export function fix(bug: Bug): Tokens {', 'k'],
  ['  const crew = team.pick(5);', 'n'],
  ['  for (const a of crew) a.chase(bug);', 'k'],
  ['  if (bug.hp <= 0) return reward(bug);', 'k'],
  ['  return retry(bug, { net: true });', 'k'],
  ['}', 'n'],
  ['', ''],
  ['// 42 匹で 1 件。終わったら次のタスクへ', 'c'],
  ['export const PER_TASK = 42;', 'k'],
  ['', ''],
  ['function write(line: string) {', 'k'],
  ['  // 書くと、だいたいバグも出る', 'c'],
  ['  return compile(line) ?? spawn("bug");', 'k'],
  ['}', 'n'],
];
const COL = { k: '#ff7ab8', s: '#b7e07a', n: '#d8e6ff', c: '#6f7f99', t: '#7fd8ff' };

export class Office {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'office';
    this.t = 0;
    this.scroll = 0;
    this.redrawT = 0;
    this.logLines = ['$ claude --task fix_bugs', '  subagents ready.'];
    this.task = { n: 1, fixed: 0, rate: 0 };
    this.squiggle = 0;
    this._build();
  }

  _build() {
    const G = this.group;
    const { WINDOW_Z: WZ, DESK: D } = OFFICE;
    const box = (w, h, d, mat, x, y, z, parent = G, r = 0) => {
      const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x23252c, metalness: 0.7, roughness: 0.35 });

    // ---------------------------------------------------------- 窓（全面ガラス、縦枠は 1.5m おき）
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0.2, envMapIntensity: 1.5, depthWrite: false });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 3.1), glass);
    pane.position.set(0, 1.55, WZ);
    pane.rotation.y = Math.PI;
    pane.renderOrder = 1;
    G.add(pane);
    for (let x = -4.5; x <= 4.51; x += 1.5) box(0.06, 3.1, 0.09, darkMetal, x, 1.55, WZ);
    box(9.2, 0.12, 0.14, darkMetal, 0, 0.06, WZ - 0.02);
    box(9.2, 0.1, 0.14, darkMetal, 0, 3.05, WZ - 0.02);

    // ---------------------------------------------------------- 窓の外：夜の湾岸の街（空・ビル・空飛ぶ車）
    this.city = buildCity();
    G.add(this.city.group);

    // ---------------------------------------------------------- 机
    const oak = new THREE.MeshStandardMaterial({ color: 0xb89c78, roughness: 0.5 });
    const white = new THREE.MeshStandardMaterial({ color: 0xe9e9ee, roughness: 0.35, metalness: 0.4 });
    const desk = new THREE.Group();
    desk.position.set(D.x, 0, D.z);
    G.add(desk);
    box(D.w, 0.04, D.d, oak, 0, D.y - 0.02, 0, desk, 0.012);
    for (const s of [-1, 1]) {
      box(0.07, D.y - 0.04, 0.07, white, s * 0.83, (D.y - 0.04) / 2, 0, desk);
      box(0.09, 0.03, 0.68, white, s * 0.83, 0.015, 0, desk);
    }
    box(1.6, 0.05, 0.06, white, 0, D.y - 0.08, 0.2, desk);
    // 分割キーボード（下が RGB に光る）
    const kbBase = new THREE.MeshStandardMaterial({ color: 0x26272e, roughness: 0.6 });
    const keyTex = canvasTex(256, 128);
    {
      const { g } = keyTex;
      g.fillStyle = '#2a2b33'; g.fillRect(0, 0, 256, 128);
      for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) {
        g.fillStyle = (r === 4 && k > 1 && k < 5) ? '#c9c7cf' : (r + k) % 5 === 0 ? '#e3846a' : '#eceaf0';
        g.fillRect(6 + k * 35, 6 + r * 24, 30, 19);
      }
    }
    const keyMat = new THREE.MeshStandardMaterial({ map: keyTex.t, roughness: 0.5 });
    this.rgbMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff60c0, emissiveIntensity: 2 });
    for (const s of [-1, 1]) {
      const kb = new THREE.Group();
      kb.position.set(OFFICE.SEAT.x + s * 0.335 - D.x, D.y, 0.3);
      kb.rotation.y = -s * 0.18;
      desk.add(kb);
      box(0.27, 0.018, 0.13, kbBase, 0, 0.009, 0, kb, 0.004);
      box(0.25, 0.008, 0.115, keyMat, 0, 0.022, 0, kb);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.004, 0.14), this.rgbMat);
      glow.position.y = 0.002;
      kb.add(glow);
    }
    // 投影バーとホログラムの画面 3 枚（カメラ側から読める向き）
    box(1.0, 0.025, 0.05, darkMetal, 0, D.y + 0.012, -0.3, desk);
    const barLine = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.004, 0.012), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.0, 2.4) }));
    barLine.position.set(0, D.y + 0.026, -0.32);
    desk.add(barLine);
    this.code = canvasTex(640, 380);
    this.term = canvasTex(480, 320);
    this.top = canvasTex(640, 300);
    const holo = (tex, w, h, x, y, z, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex.t, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1.15, 1.15, 1.15) }));
      m.position.set(x, y, z);
      m.rotation.y = Math.PI + ry;
      m.renderOrder = 3;
      desk.add(m);
      return m;
    };
    // 左右の画面は Clawd の顔を隠さないよう外へ、上の画面は頭の上に
    this.codeMesh = holo(this.code, 0.74, 0.44, -0.8, 1.0, -0.22, -0.38);
    this.termMesh = holo(this.term, 0.6, 0.4, 0.82, 0.98, -0.22, 0.38);
    this.topMesh = holo(this.top, 0.82, 0.385, 0, 1.45, -0.3, 0);
    // ニキシー管（時刻）
    const nixie = new THREE.Group();
    nixie.position.set(-0.75, D.y, -0.22);
    nixie.rotation.y = Math.PI - 0.35;
    desk.add(nixie);
    box(0.3, 0.045, 0.085, new THREE.MeshStandardMaterial({ color: 0x4a2c1a, roughness: 0.6 }), 0, 0.0225, 0, nixie, 0.008);
    this.nixie = canvasTex(256, 96);
    const nixiePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09), new THREE.MeshBasicMaterial({ map: this.nixie.t, transparent: true, color: new THREE.Color(2.2, 1.6, 1.3), depthWrite: false }));
    nixiePlane.position.set(0, 0.095, 0.0);
    nixie.add(nixiePlane);
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0xffe8d0, transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false });
    for (const x of [-0.105, -0.045, 0.045, 0.105]) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.085, 16), tubeMat);
      tube.position.set(x, 0.09, 0);
      nixie.add(tube);
    }
    // 多肉植物
    const pot = box(0.1, 0.07, 0.1, new THREE.MeshStandardMaterial({ color: 0xf0ebe2, roughness: 0.7 }), -0.92, D.y + 0.035, 0.18, desk, 0.03);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x6f9a6a, roughness: 0.6 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), leafMat);
      leaf.scale.set(0.7, 1.6, 0.7);
      leaf.position.set(Math.cos(a) * 0.025, 0.06, Math.sin(a) * 0.025);
      leaf.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
      pot.add(leaf);
    }
    // ロボットアーム（机の右。白とコーラル）とアイスコーヒー
    const coral = new THREE.MeshStandardMaterial({ color: 0xe8806a, roughness: 0.45 });
    const armBase = box(0.12, 0.05, 0.12, white, 0.92, D.y + 0.025, 0.05, desk, 0.02);
    armBase.userData.dynamic = true;
    const a1 = new THREE.Group(); a1.position.y = 0.025; a1.rotation.set(0, 0, 0.5); armBase.add(a1);
    box(0.06, 0.36, 0.06, white, 0, 0.18, 0, a1, 0.025);
    const j1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 10), coral); j1.position.y = 0.36; a1.add(j1);
    const a2 = new THREE.Group(); a2.position.y = 0.36; a2.rotation.z = -1.7; a1.add(a2);
    box(0.05, 0.28, 0.05, white, 0, 0.14, 0, a2, 0.02);
    const grip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), coral); grip.position.y = 0.29; a2.add(grip);
    this.arm = { a1, a2 };
    const coffee = new THREE.Group();
    coffee.position.set(0.78, D.y, 0.22);
    desk.add(coffee);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.125, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
    cup.position.y = 0.0625;
    const cof = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.026, 0.07, 20), new THREE.MeshStandardMaterial({ color: 0x5a3420, roughness: 0.3 }));
    cof.position.y = 0.036;
    const milk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.031, 0.022, 20), new THREE.MeshStandardMaterial({ color: 0xe8d2b4, roughness: 0.5 }));
    milk.position.y = 0.082;
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.17, 8), new THREE.MeshStandardMaterial({ color: 0x3fb7c9, roughness: 0.4 }));
    straw.position.set(-0.01, 0.1, 0);
    straw.rotation.z = 0.2;
    coffee.add(cof, milk, cup, straw);

    // ---------------------------------------------------------- 椅子（白いシェル＋紺のクッション、背もたれは低め）
    const chair = new THREE.Group();
    chair.position.set(OFFICE.SEAT.x, 0, OFFICE.SEAT.z);
    chair.rotation.y = Math.PI;
    G.add(chair);
    const shell = new THREE.MeshStandardMaterial({ color: 0xd9d8de, roughness: 0.45 });
    const cushion = new THREE.MeshStandardMaterial({ color: 0x2c2f3a, roughness: 0.8 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xe3846a, roughness: 0.5 });
    box(0.66, 0.06, 0.56, shell, 0, 0.45, 0, chair, 0.02);
    box(0.62, 0.05, 0.5, cushion, 0, 0.495, 0, chair, 0.02);
    const back = box(0.66, 0.4, 0.07, shell, 0, 0.66, -0.27, chair, 0.02);
    back.rotation.x = -0.1;
    box(0.3, 0.02, 0.008, accent, 0, 0.12, 0.04, back);
    box(0.04, 0.4, 0.04, new THREE.MeshStandardMaterial({ color: 0x9a9ba3, metalness: 0.9, roughness: 0.3 }), 0, 0.22, 0, chair);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = box(0.03, 0.025, 0.3, darkMetal, Math.sin(a) * 0.15, 0.04, Math.cos(a) * 0.15, chair);
      leg.rotation.y = a;
    }
    this.chair = chair;

    // ---------------------------------------------------------- 明かり：机の真上の細長いペンダントと、画面の光、部屋の真ん中のスポット
    const pend = new THREE.Group();
    pend.position.set(D.x, 2.12, D.z);
    G.add(pend);
    box(1.3, 0.035, 0.07, darkMetal, 0, 0, 0, pend);
    const pendGlow = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.004, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 1.6) }));
    pendGlow.position.y = -0.02;
    pend.add(pendGlow);
    for (const s of [-1, 1]) box(0.004, 3.1 - 2.12, 0.004, darkMetal, s * 0.55, (3.1 - 2.12) / 2, 0, pend);
    const deskSpot = new THREE.SpotLight(0xffd6a8, 10, 4.5, 1.0, 0.75, 1.5);
    deskSpot.position.set(D.x, 2.08, D.z);
    deskSpot.target.position.set(D.x, 0.6, D.z);
    deskSpot.castShadow = true;
    deskSpot.shadow.bias = -0.0005;
    deskSpot.shadow.normalBias = 0.02;
    G.add(deskSpot, deskSpot.target);
    const screenLight = new THREE.PointLight(0x5fd8ff, 2.2, 2.6, 1.6);
    screenLight.position.set(D.x, 1.05, D.z - 0.35);
    G.add(screenLight);
    // 部屋の真ん中（チームがバグを取る所）を照らす。影はホームのときだけ
    // 強くすると、真下に来た配達ロボット（クリーム色）の頭が白くとぶ（15 でとんだ）。カメラ側の斜め上から当てると背中がとぶ
    const field = new THREE.SpotLight(0xfff0e0, 8, 7, 1.05, 0.9, 1.3);
    field.position.set(0.3, 3.0, 3.4);
    field.target.position.set(0.3, 0, 4.1);
    field.castShadow = true;
    field.shadow.bias = -0.0004;
    field.shadow.normalBias = 0.02;
    G.add(field, field.target);
    const cityRim = new THREE.DirectionalLight(0x6f86ff, 0.16);
    cityRim.position.set(-1, 2.5, 14);
    G.add(cityRim);
    this.shadowLights = [deskSpot, field];
    this.lights = { deskSpot, field, screenLight, cityRim };
    // 動かない部品を材質ごとにまとめる（街・アームは別。画面の絵の差しかえは材質のままなので、まとめてもよい）
    this.city.group.userData.dynamic = true;
    mergeStatic(G);
  }

  /** 画面に出すタスクの進み具合 */
  setTask(n, fixed, perMin) { this.task = { n, fixed, rate: perMin }; this.redrawT = 0; }

  /** ターミナルに 1 行（新しいものが下） */
  log(line) {
    this.logLines.push(line);
    if (this.logLines.length > 9) this.logLines.shift();
    this.redrawT = Math.min(this.redrawT, 0.05);
  }

  /** バグが出たとき（コードに赤い波線） */
  bugOut() { this.squiggle = 1; }

  /** バグが出てくる所（画面の前） */
  spawnPoint(out) {
    const m = Math.random() < 0.6 ? this.codeMesh : Math.random() < 0.5 ? this.termMesh : this.topMesh;
    m.updateWorldMatrix(true, false);
    return out.set((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.2, 0.02).applyMatrix4(m.matrixWorld);
  }

  setShadows(on, size) {
    for (const l of this.shadowLights) {
      l.castShadow = on;
      if (size) { l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null; }
    }
  }

  update(dt) {
    this.t += dt;
    this.scroll += dt * 0.6;
    this.squiggle = Math.max(0, this.squiggle - dt * 0.8);
    this.rgbMat.emissive.setHSL((this.t * 0.08) % 1, 0.85, 0.55);
    this.arm.a1.rotation.z = 0.5 + Math.sin(this.t * 0.35) * 0.08;
    this.arm.a2.rotation.z = -1.7 + Math.sin(this.t * 0.5 + 1) * 0.15;
    this.city.update(dt);
    this.redrawT -= dt;
    if (this.redrawT <= 0) { this.redrawT = 0.25; this.redraw(); }
  }

  redraw() {
    // コード（ゆっくりスクロール。バグが出ると赤い波線）
    {
      const { g, c, t } = this.code;
      g.clearRect(0, 0, c.width, c.height);
      frame(g, c.width, c.height, 'rgba(70,200,255,0.10)', 'rgba(140,230,255,0.85)');
      g.font = '15px "JetBrains Mono", ui-monospace, Menlo, monospace';
      g.fillStyle = 'rgba(140,230,255,0.7)'; g.fillText('bugs.ts', 18, 26);
      const off = Math.floor(this.scroll) % CODE.length;
      for (let i = 0; i < 14; i++) {
        const [line, kind] = CODE[(off + i) % CODE.length];
        const y = 54 + i * 22;
        g.fillStyle = 'rgba(160,190,220,0.35)'; g.fillText(String(((off + i) % CODE.length) + 1).padStart(2, ' '), 14, y);
        g.fillStyle = COL[kind] || COL.n; g.fillText(line, 46, y);
        if (i === 5 && this.squiggle > 0) {
          g.strokeStyle = `rgba(255,70,120,${this.squiggle})`; g.lineWidth = 2; g.beginPath();
          for (let x = 46; x < 360; x += 6) g.lineTo(x, y + 5 + (x / 6 % 2 ? 3 : 0));
          g.stroke();
        }
      }
      t.needsUpdate = true;
    }
    // ターミナル
    {
      const { g, c, t } = this.term;
      g.clearRect(0, 0, c.width, c.height);
      frame(g, c.width, c.height, 'rgba(20,40,30,0.25)', 'rgba(140,255,190,0.75)');
      g.font = '15px "JetBrains Mono", ui-monospace, Menlo, monospace';
      this.logLines.forEach((l, i) => {
        g.fillStyle = l.startsWith('$') ? '#e6f2ea' : l.includes('✓') ? '#8fe3a0' : l.includes('TASK') ? '#ffd27a' : '#9fc7b0';
        g.fillText(l.slice(0, 44), 16, 34 + i * 30);
      });
      if (Math.floor(this.t * 2) % 2) { g.fillStyle = '#e6f2ea'; g.fillRect(16, 34 + this.logLines.length * 30 - 14, 9, 16); }
      t.needsUpdate = true;
    }
    // 上の画面：タスクと進み具合
    {
      const { g, c, t } = this.top;
      const T = this.task;
      g.clearRect(0, 0, c.width, c.height);
      frame(g, c.width, c.height, 'rgba(255,170,110,0.10)', 'rgba(255,200,150,0.85)');
      g.fillStyle = '#ffd2b0'; g.font = 'bold 30px "JetBrains Mono", ui-monospace, Menlo, monospace';
      g.fillText(`TASK #${T.n}  fix_bugs`, 24, 60);
      g.textAlign = 'right'; g.fillText(`${T.fixed}/42`, c.width - 24, 60); g.textAlign = 'left';
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(24, 90, c.width - 48, 26);
      g.fillStyle = '#ff9a6e'; g.fillRect(24, 90, (c.width - 48) * T.fixed / 42, 26);
      for (let i = 1; i < 42; i++) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(24 + (c.width - 48) * i / 42, 90, 1, 26); }
      g.font = '22px "JetBrains Mono", ui-monospace, Menlo, monospace';
      g.fillStyle = '#ffe2c8';
      g.fillText(`+${Math.round(T.rate).toLocaleString('en-US')} tokens/min`, 24, 170);
      g.fillStyle = 'rgba(255,220,190,0.6)';
      g.fillText('subagents at work', 24, 214);
      t.needsUpdate = true;
    }
    // ニキシー管：時刻 HH:MM
    {
      const { g, c, t } = this.nixie;
      g.clearRect(0, 0, c.width, c.height);
      const d = new Date();
      const s = String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
      g.font = 'bold 72px "JetBrains Mono", ui-monospace, Menlo, monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(255,140,60,1)'; g.shadowBlur = 16;
      g.fillStyle = '#ffb36a';
      [0, 1, 2, 3].forEach((i) => g.fillText(s[i], 32 + i * 64 + (i > 1 ? 0 : 0), 52));
      g.fillStyle = Math.floor(this.t) % 2 ? '#ffb36a' : 'rgba(255,179,106,0.2)';
      g.fillRect(126, 36, 6, 6); g.fillRect(126, 60, 6, 6);
      t.needsUpdate = true;
    }
  }
}

function frame(g, w, h, fill, stroke) {
  const r = 18;
  g.beginPath();
  g.moveTo(r, 2); g.lineTo(w - r, 2); g.quadraticCurveTo(w - 2, 2, w - 2, r); g.lineTo(w - 2, h - r); g.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
  g.lineTo(r, h - 2); g.quadraticCurveTo(2, h - 2, 2, h - r); g.lineTo(2, r); g.quadraticCurveTo(2, 2, r, 2); g.closePath();
  g.fillStyle = fill; g.fill();
  g.strokeStyle = stroke; g.lineWidth = 3; g.stroke();
  g.save(); g.clip();
  for (let y = 0; y < h; y += 5) { g.fillStyle = 'rgba(180,240,255,0.04)'; g.fillRect(0, y, w, 2); }
  g.restore();
}

// ---------------------------------------------------------------- 窓の外の街
// 62F（地面から 200m ほど）から見下ろす夜の湾岸の街。ビルは 1 つの InstancedMesh で、窓の明かりはシェーダーで描く。
// 霧は場面のものを使わず（遠くが全部消えるので）、距離で空の色へ溶かす。空飛ぶ車（桃とシアン）が横切る（正典の city.js の色）
function buildCity() {
  const group = new THREE.Group();
  group.name = 'city';
  const SKY = new THREE.Color(0x1a1530);
  // 空
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {},
    vertexShader: /* glsl */ `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        float l = length(vP);
        float h = l > 1e-4 ? vP.y / l : 0.0;
        vec3 top = vec3(0.012, 0.016, 0.05);
        vec3 mid = vec3(0.07, 0.045, 0.14);
        vec3 glow = vec3(0.32, 0.13, 0.2);
        vec3 c = mix(glow, mid, smoothstep(-0.12, 0.08, h));
        c = mix(c, top, smoothstep(0.05, 0.45, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMat);
  sky.position.set(0, 0, 0);
  sky.renderOrder = -10;
  group.add(sky);
  // ビル
  const N = 260;
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const seed = new Float32Array(N);
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { uSky: { value: SKY }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec3 vWP; varying vec3 vN; varying float vSeed;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vSeed = aSeed;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSky; uniform float uTime;
      varying vec3 vWP; varying vec3 vN; varying float vSeed;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 n = normalize(vN);
        vec3 col = vec3(0.018, 0.022, 0.045) + vec3(0.02, 0.025, 0.06) * max(n.y, 0.0);
        float side = 1.0 - abs(n.y);
        vec2 uv = abs(n.x) > 0.5 ? vWP.zy : vWP.xy;
        vec2 cs = vec2(1.7, 2.9);
        vec2 cell = floor(uv / cs);
        vec2 f = fract(uv / cs);
        float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.78);
        float h = hash(cell + vSeed * 13.7);
        float lit = step(0.58, h);
        float warm = step(0.3, hash(cell * 1.31 + vSeed));
        vec3 wc = mix(vec3(0.45, 0.7, 1.0), vec3(1.0, 0.68, 0.38), warm);
        float tw = 0.8 + 0.2 * sin(uTime * (0.5 + h * 2.0) + h * 30.0);
        col += win * lit * side * wc * 0.95 * tw;
        // 屋上の赤い灯り
        float roof = step(0.98, n.y) * step(0.985, hash(floor(vWP.xz * 0.2) + vSeed));
        col += roof * vec3(2.0, 0.2, 0.15);
        float d = length(vWP - cameraPosition);
        col = mix(col, uSky, clamp((d - 60.0) / 520.0, 0.0, 0.88));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const inst = new THREE.InstancedMesh(geo, mat, N);
  const m4 = new THREE.Matrix4();
  let s = 7;
  const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < N; i++) {
    const z = 55 + Math.pow(R(), 0.75) * 520;
    const x = (R() - 0.5) * (160 + z * 1.7);
    const w = 16 + R() * 30, d = 16 + R() * 30;
    // 62F（地面から 200m ほど）から見下ろす：ほとんどの屋上は目の高さより下。ときどき高い塔
    const top = -120 + R() * 105 + (R() < 0.08 ? 80 : 0);
    const base = -260;
    m4.compose(new THREE.Vector3(x, base, z), new THREE.Quaternion(), new THREE.Vector3(w, top - base, d));
    inst.setMatrixAt(i, m4);
    seed[i] = R() * 100;
  }
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  inst.frustumCulled = false;
  group.add(inst);
  // 空飛ぶ車（桃とシアン）と光の尾
  const cars = [];
  const trailTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 8;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 8);
    const t = new THREE.CanvasTexture(c);
    return t;
  })();
  for (let i = 0; i < 12; i++) {
    const pink = i % 2 === 0;
    const col = pink ? new THREE.Color(1.6, 0.3, 0.9) : new THREE.Color(0.3, 1.2, 1.7);
    const car = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 1.6), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.4), fog: false }));
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(30, 0.5), new THREE.MeshBasicMaterial({ map: trailTex, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    car.add(body, trail);
    const z = 70 + R() * 260, y = -60 + R() * 70, dir = R() < 0.5 ? 1 : -1, speed = 18 + R() * 30;
    car.position.set((R() - 0.5) * 600, y, z);
    trail.position.x = -dir * 15;
    trail.scale.x = 1;
    car.userData = { dir, speed, trail };
    group.add(car);
    cars.push(car);
  }
  return {
    group,
    update(dt) {
      mat.uniforms.uTime.value += dt;
      for (const c of cars) {
        c.position.x += c.userData.dir * c.userData.speed * dt;
        if (c.position.x > 320) c.position.x = -320;
        if (c.position.x < -320) c.position.x = 320;
      }
    },
  };
}
