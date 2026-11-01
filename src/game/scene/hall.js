// 62F の作業部屋の、手前の壁（エレベーターのある壁）。ガチャの舞台。
//
// 正典（~/アニメ・ドラマ/世界観/住まい.md）：
//   エレベーターはステンレスの扉、上に階の表示（アンバー）、呼びボタンは人の高さと Clawd の高さ（0.4m）の 2 つ。
//   かごの中は木の奥の壁・ステンレスの横の壁・手すり。表示は B3〜62（サーバ室は地下 B3）。
//   手前の壁ぎわにコーヒースタンド（大理石の天板、白い浮いた棚、エスプレッソマシン、グラインダー、バリスタのアーム）。
//   手前の右の隅に、ヘッドホンの Clawd を塗った箱（tile_043.dat）。天井の縁に水色の間接照明。床は磨いたコンクリート。
// 座標：壁の前の面が z = 0、部屋は +Z 側（カメラ側）。床 y = 0、天井 3.1m。扉の真ん中が x = 0。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeStatic } from '../../core/merge.js';

// 部屋の奥行き：エレベーターの壁（z = 0）から窓（office.js の WINDOW_Z）まで
const ROOM_D = 7.0;

export const HALL = {
  CEIL: 3.1,
  DOOR_W: 1.1,       // 開口の幅
  DOOR_H: 2.15,
  PANEL_W: 0.548,    // 扉 1 枚（真ん中に 4mm のすき間）
  CAR: { x0: -0.72, x1: 0.72, z0: -1.7, z1: -0.24, h: 2.3 },
  BTN_LOW: new THREE.Vector3(0.84, 0.4, 0.02),   // Clawd の高さの呼びボタン
  BTN_HIGH: new THREE.Vector3(0.84, 1.08, 0.02),
  INDICATOR: new THREE.Vector3(0, 2.47, 0.03),
};

const tex = (w, h, draw, { srgb = true, repeat = null } = {}) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
};

// 乱数（場面の並びを毎回同じにする）
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class Hall {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'hall';
    this.t = 0;
    this.open = 0;
    this.seam = 0;
    this.carColor = new THREE.Color(1, 0.8, 0.5);
    this.carIntensity = 0;
    this.label = '';
    this._build();
    this.setFloor('62', 0);
  }

  _build() {
    const G = this.group;
    const R = rng(62);
    // ---------------------------------------------------------- 材質
    const concrete = tex(1024, 1024, (c, w, h) => {
      c.fillStyle = '#7b7c80'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = R() * w, y = R() * h, r = 60 + R() * 200;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        const d = R() < 0.5 ? '0,0,0' : '255,255,255';
        g.addColorStop(0, `rgba(${d},${0.03 + R() * 0.04})`); g.addColorStop(1, `rgba(${d},0)`);
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '20,20,24' : '230,230,230'},${0.05 + R() * 0.12})`; c.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
      // 目地（大きな割り付け）
      c.strokeStyle = 'rgba(30,30,34,0.35)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
    }, { repeat: [4, 3] });
    const floorMat = new THREE.MeshStandardMaterial({ map: concrete, color: 0x9a9ba0, roughness: 0.46, metalness: 0.05, envMapIntensity: 0.5 });
    const plaster = new THREE.MeshStandardMaterial({ color: 0xe4ded4, roughness: 0.93, envMapIntensity: 0.4 });
    const stone = tex(512, 1024, (c, w, h) => {
      c.fillStyle = '#2c2e34'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        c.strokeStyle = `rgba(${150 + R() * 60},${150 + R() * 60},${160 + R() * 60},${0.05 + R() * 0.1})`; c.lineWidth = 1 + R() * 2;
        c.beginPath(); let x = R() * w, y = R() * h; c.moveTo(x, y);
        for (let k = 0; k < 8; k++) { x += (R() - 0.3) * 90; y += (R() - 0.5) * 120; c.lineTo(x, y); }
        c.stroke();
      }
    });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stone, roughness: 0.28, metalness: 0.0, envMapIntensity: 0.9 });
    const brushed = tex(256, 1024, (c, w, h) => {
      c.fillStyle = '#c7cbd1'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '60,64,72'},${0.04 + R() * 0.07})`; c.fillRect(R() * w, 0, 1, h); }
    });
    const steel = new THREE.MeshStandardMaterial({ map: brushed, color: 0xffffff, metalness: 1, roughness: 0.3, envMapIntensity: 1.0 });
    this.steel = steel;
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.8, roughness: 0.35 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf1efea, roughness: 0.55 });
    const coral = new THREE.MeshStandardMaterial({ color: 0xe8806a, roughness: 0.45 });

    const box = (w, h, d, mat, x, y, z, parent = G, r = 0) => {
      const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // ---------------------------------------------------------- 床・壁・天井
    // 床・天井・左右の壁は、窓（z = ROOM_D）で終える。越えると、窓の外にも床が続いて見える
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, ROOM_D + 2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, (ROOM_D - 2) / 2);
    floor.receiveShadow = true;
    G.add(floor);
    const { DOOR_W: DW, DOOR_H: DH, CEIL } = HALL;
    const WD = 0.3; // 壁の厚さ（開いた扉が中に隠れる）
    box(8 - DW / 2, CEIL, WD, plaster, -(DW / 2 + (8 - DW / 2) / 2), CEIL / 2, -WD / 2);
    box(8 - DW / 2, CEIL, WD, plaster, DW / 2 + (8 - DW / 2) / 2, CEIL / 2, -WD / 2);
    box(DW, CEIL - DH, WD, plaster, 0, DH + (CEIL - DH) / 2, -WD / 2);
    // 幅木
    box(16, 0.08, 0.02, darkSteel, 0, 0.04, 0.01);
    // 天井
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, ROOM_D + 2), new THREE.MeshStandardMaterial({ color: 0x1b1c21, roughness: 0.9 }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, CEIL, (ROOM_D - 2) / 2);
    G.add(ceil);
    // 天井の縁の水色の間接照明
    const cove = new THREE.Mesh(new THREE.BoxGeometry(16, 0.03, 0.05), new THREE.MeshStandardMaterial({ color: 0x0a1c22, emissive: 0x7fe0ff, emissiveIntensity: 0.85 }));
    cove.position.set(0, CEIL - 0.05, 0.05);
    G.add(cove);
    // 扉のまわりの石の板（開口はあけておく）
    const SW = 1.9, SH = 2.75, side = (SW - DW) / 2;
    for (const [w, h, x, y] of [[side, SH, -(DW / 2 + side / 2), SH / 2], [side, SH, DW / 2 + side / 2, SH / 2], [DW, SH - DH, 0, DH + (SH - DH) / 2]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), stoneMat);
      m.position.set(x, y, 0.01);
      m.receiveShadow = true;
      G.add(m);
    }
    // ステンレスの枠
    box(0.07, DH + 0.07, 0.07, steel, -DW / 2 - 0.035, (DH + 0.07) / 2, 0.035, G, 0.01);
    box(0.07, DH + 0.07, 0.07, steel, DW / 2 + 0.035, (DH + 0.07) / 2, 0.035, G, 0.01);
    box(DW + 0.14, 0.07, 0.07, steel, 0, DH + 0.035, 0.035, G, 0.01);
    // 敷居
    box(DW + 0.1, 0.012, 0.12, darkSteel, 0, 0.006, -0.02);

    // ---------------------------------------------------------- 扉（2 枚、真ん中から開く）
    this.doors = [-1, 1].map((s) => {
      const d = box(HALL.PANEL_W, DH, 0.035, steel, s * (HALL.PANEL_W / 2 + 0.002), DH / 2, -0.045, G, 0.004);
      d.userData.side = s;
      d.userData.dynamic = true;
      return d;
    });
    // すき間の光（扉の後ろの光る板と、前ににじむ光）
    const leakTex = tex(64, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const v = c.createLinearGradient(0, 0, 0, h);
      v.addColorStop(0, 'rgba(0,0,0,0.6)'); v.addColorStop(0.1, 'rgba(0,0,0,0)'); v.addColorStop(0.9, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = v; c.fillRect(0, 0, w, h);
    });
    this.leakMat = new THREE.MeshBasicMaterial({ map: leakTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    const leak = new THREE.Mesh(new THREE.PlaneGeometry(0.1, DH), this.leakMat);
    leak.position.set(0, DH / 2, 0.004);
    leak.renderOrder = 5;
    G.add(leak);
    this.leak = leak;

    // ---------------------------------------------------------- かご（扉の奥）
    const { x0, x1, z0, z1, h: CH } = HALL.CAR;
    const car = new THREE.Group();
    car.name = 'car';
    G.add(car);
    const wood = tex(512, 512, (c, w, h) => {
      c.fillStyle = '#7a5235'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 2) { c.fillStyle = `rgba(${R() < 0.5 ? '40,22,10' : '190,140,90'},${0.08 + R() * 0.12})`; c.fillRect(x, 0, 1 + R() * 2, h); }
      for (let x = 0; x < w; x += 128) { c.fillStyle = 'rgba(25,14,6,0.6)'; c.fillRect(x, 0, 3, h); }
    });
    const woodMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 });
    box(x1 - x0, CH, 0.04, woodMat, 0, CH / 2, z0, car);
    box(0.04, CH, z1 - z0, steel, x0, CH / 2, (z0 + z1) / 2, car);
    box(0.04, CH, z1 - z0, steel, x1, CH / 2, (z0 + z1) / 2, car);
    box(x1 - x0, 0.03, z1 - z0, darkSteel, 0, 0.015, (z0 + z1) / 2, car);
    box(x1 - x0, 0.04, z1 - z0, darkSteel, 0, CH, (z0 + z1) / 2, car);
    // 手すり
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, x1 - x0 - 0.2, 16), steel);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, 0.92, z0 + 0.08);
    car.add(rail);
    // 天井の光る板（レア度の色）
    this.carPanelMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 0 });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.24, z1 - z0 - 0.24), this.carPanelMat);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(0, CH - 0.025, (z0 + z1) / 2);
    car.add(panel);
    this.car = car;
    // かごの明かり（扉が開くと外へ）
    const spot = new THREE.SpotLight(0xffffff, 0, 12, 0.95, 0.75, 1.3);
    spot.position.set(0, CH - 0.1, z0 + 0.35);
    spot.target.position.set(0, 0, 3.2);
    spot.castShadow = true;
    spot.shadow.bias = -0.0004;
    spot.shadow.normalBias = 0.02;
    spot.shadow.camera.near = 0.2;
    spot.shadow.camera.far = 10;
    G.add(spot, spot.target);
    this.carSpot = spot;
    const fill = new THREE.PointLight(0xffffff, 0, 3.5, 1.6);
    fill.position.set(0, CH - 0.4, (z0 + z1) / 2);
    car.add(fill);
    this.carFill = fill;

    // 床ににじむ光（扉の前）と光の筋
    const spillTex = tex(256, 512, (c, w, h) => {
      for (let y = 0; y < h; y++) {
        const k = y / h;           // 0 が扉の側
        const half = (0.18 + k * 0.32) * w;
        const a = Math.pow(1 - k, 1.6);
        const g = c.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, y, w, 1);
      }
    });
    this.spillMat = new THREE.MeshBasicMaterial({ map: spillTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), this.spillMat);
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(0, 0.004, 2.1);
    spill.renderOrder = 2;
    G.add(spill);
    this.spill = spill;
    const shaftTex = tex(128, 256, (c, w, h) => {
      for (let y = 0; y < h; y++) {
        const k = y / h;
        const g = c.createLinearGradient(0, 0, w, 0);
        const a = Math.pow(1 - k, 2.2) * 0.9;
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, y, w, 1);
      }
    });
    this.shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide });
    this.shafts = [];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.4), this.shaftMat);
      s.position.set((i - 1.5) * 0.18, 1.0, 1.4);
      s.rotation.set(-1.1, (i - 1.5) * 0.35, 0);
      s.renderOrder = 4;
      G.add(s);
      this.shafts.push(s);
    }

    // ---------------------------------------------------------- 階の表示（アンバーの点の文字）
    this.indCanvas = document.createElement('canvas');
    this.indCanvas.width = 384; this.indCanvas.height = 128;
    this.indTex = new THREE.CanvasTexture(this.indCanvas);
    this.indTex.colorSpace = THREE.SRGBColorSpace;
    const indBox = box(0.56, 0.2, 0.03, new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.55, metalness: 0.2 }), 0, HALL.INDICATOR.y, 0.02);
    indBox.castShadow = false;
    this.indMat = new THREE.MeshBasicMaterial({ map: this.indTex, color: new THREE.Color(1.8, 1.8, 1.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const ind = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5 / 3), this.indMat);
    ind.position.set(0, HALL.INDICATOR.y, 0.037);
    G.add(ind);

    // ---------------------------------------------------------- 呼びボタン（人の高さと、Clawd の高さ）
    const plate = (w, h, y) => box(w, h, 0.012, steel, HALL.BTN_HIGH.x, y, 0.006, G, 0.004);
    plate(0.11, 0.24, HALL.BTN_HIGH.y);
    plate(0.1, 0.17, HALL.BTN_LOW.y + 0.025);
    this.btnMats = [];
    const button = (y, arrowUp) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x8a8d93, metalness: 0.7, roughness: 0.25, emissive: 0xffb347, emissiveIntensity: 0 });
      this.btnMats.push(m);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 32), m);
      b.rotation.x = Math.PI / 2;
      b.position.set(HALL.BTN_HIGH.x, y, 0.016);
      G.add(b);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.003, 8, 32), m);
      ring.position.set(HALL.BTN_HIGH.x, y, 0.02);
      G.add(ring);
      return m;
    };
    button(HALL.BTN_HIGH.y + 0.05, true);
    button(HALL.BTN_HIGH.y - 0.05, false);
    this.lowBtn = button(HALL.BTN_LOW.y, true);
    // Clawd のボタンの上の小さな絵（ピクセルの Clawd）
    const icon = tex(64, 48, (c) => {
      c.fillStyle = '#c67d5f';
      c.fillRect(14, 4, 36, 28); c.fillRect(4, 14, 10, 9); c.fillRect(50, 14, 10, 9);
      for (const x of [14, 23, 36, 45]) c.fillRect(x, 32, 5, 10);
      c.fillStyle = '#141414'; c.fillRect(21, 10, 6, 6); c.fillRect(37, 10, 6, 6);
    });
    const iconMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.0375), new THREE.MeshBasicMaterial({ map: icon, transparent: true, color: new THREE.Color(0.9, 0.9, 0.9) }));
    iconMesh.position.set(HALL.BTN_LOW.x, HALL.BTN_LOW.y + 0.065, 0.0135);
    G.add(iconMesh);

    // ---------------------------------------------------------- コーヒースタンド（左）
    const stand = new THREE.Group();
    stand.position.set(-3.05, 0, 0);
    G.add(stand);
    const marble = tex(512, 256, (c, w, h) => {
      c.fillStyle = '#efece6'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        c.strokeStyle = `rgba(120,120,130,${0.12 + R() * 0.2})`; c.lineWidth = 0.8 + R() * 1.6;
        c.beginPath(); let x = R() * w, y = R() * h; c.moveTo(x, y);
        for (let k = 0; k < 7; k++) { x += (R() - 0.2) * 80; y += (R() - 0.5) * 50; c.lineTo(x, y); }
        c.stroke();
      }
    });
    const marbleMat = new THREE.MeshStandardMaterial({ map: marble, roughness: 0.18, envMapIntensity: 0.9 });
    box(1.7, 0.86, 0.56, white, 0, 0.43, 0.3, stand, 0.01);
    box(1.76, 0.04, 0.62, marbleMat, 0, 0.88, 0.31, stand, 0.008);
    // 足もとの水色の光
    const toe = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.012, 0.02), new THREE.MeshStandardMaterial({ color: 0x061418, emissive: 0x7fe0ff, emissiveIntensity: 1.4 }));
    toe.position.set(0, 0.05, 0.585);
    stand.add(toe);
    // エスプレッソマシン（銀の箱）
    const mac = box(0.38, 0.38, 0.34, steel, -0.3, 0.9 + 0.19, 0.24, stand, 0.03);
    box(0.3, 0.06, 0.02, new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.2 }), 0, 0.1, 0.17, mac);
    for (const s of [-1, 1]) {
      box(0.04, 0.05, 0.05, darkSteel, s * 0.08, -0.06, 0.18, mac, 0.01);
    }
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x101010, emissive: 0x6fe3ff, emissiveIntensity: 2 });
    box(0.05, 0.012, 0.01, ledMat, 0.1, 0.1, 0.18, mac);
    // グラインダー
    box(0.13, 0.2, 0.15, white, 0.0, 0.9 + 0.1, 0.24, stand, 0.02);
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.16, 20), new THREE.MeshStandardMaterial({ color: 0xdfeef5, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }));
    hopper.position.set(0, 0.9 + 0.28, 0.24);
    stand.add(hopper);
    const beans = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.08, 16), new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.8 }));
    beans.position.set(0, 0.9 + 0.24, 0.24);
    stand.add(beans);
    // カップ 4 つ
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.3 });
    for (let i = 0; i < 4; i++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.07, 20), cupMat);
      cup.position.set(0.28 + i * 0.09, 0.9 + 0.035, 0.42);
      cup.castShadow = true;
      stand.add(cup);
    }
    // バリスタのアーム（白とコーラルの 2 関節）
    const armBase = box(0.1, 0.05, 0.1, white, 0.62, 0.9 + 0.025, 0.2, stand, 0.02);
    armBase.userData.dynamic = true;
    const a1 = new THREE.Group(); a1.position.set(0, 0.025, 0); a1.rotation.z = 0.45; armBase.add(a1);
    box(0.06, 0.34, 0.06, white, 0, 0.17, 0, a1, 0.025);
    const j1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 10), coral); j1.position.y = 0.34; a1.add(j1);
    const a2 = new THREE.Group(); a2.position.y = 0.34; a2.rotation.z = -1.5; a1.add(a2);
    box(0.05, 0.26, 0.05, white, 0, 0.13, 0, a2, 0.02);
    const grip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), coral); grip.position.y = 0.27; a2.add(grip);
    this.baristaArm = { a1, a2 };
    // 白い浮いた棚とびん
    box(1.2, 0.035, 0.22, white, 0.1, 1.62, 0.11, stand, 0.008);
    const jarMat = new THREE.MeshStandardMaterial({ color: 0xe9f3f6, transparent: true, opacity: 0.45, roughness: 0.05, depthWrite: false });
    const fillCols = [0x3b2316, 0x6b4128, 0xc9a77a, 0x3b2316];
    for (let i = 0; i < 4; i++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 18), jarMat);
      jar.position.set(-0.32 + i * 0.2, 1.62 + 0.0975, 0.12);
      stand.add(jar);
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 16), new THREE.MeshStandardMaterial({ color: fillCols[i], roughness: 0.8 }));
      fl.position.set(-0.32 + i * 0.2, 1.62 + 0.065, 0.12);
      stand.add(fl);
    }
    // 棚の下の暖色の帯
    const under = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.008, 0.02), new THREE.MeshStandardMaterial({ color: 0x201008, emissive: 0xffc58a, emissiveIntensity: 1.6 }));
    under.position.set(0.1, 1.598, 0.2);
    stand.add(under);
    // ドローンの充電台（いまは空。ドローンは呼ぶと来る）
    const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.03, 32), white);
    dock.position.set(0.78, 1.62 + 0.03, 0.1);
    stand.add(dock);
    const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 8, 32), new THREE.MeshStandardMaterial({ color: 0x041014, emissive: 0x5fe3ff, emissiveIntensity: 1.5 }));
    dockRing.rotation.x = Math.PI / 2;
    dockRing.position.set(0.78, 1.62 + 0.047, 0.1);
    stand.add(dockRing);
    // 上の吊り戸のペンダントライト
    const pend = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.12, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x23252b, roughness: 0.5, side: THREE.DoubleSide }));
    pend.position.set(0, 2.3, 0.45);
    stand.add(pend);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 10), new THREE.MeshStandardMaterial({ color: 0x302010, emissive: 0xffd2a0, emissiveIntensity: 4 }));
    bulb.position.set(0, 2.25, 0.45);
    stand.add(bulb);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, CEIL - 2.36, 6), darkSteel);
    cord.position.set(0, (CEIL + 2.36) / 2, 0.45);
    stand.add(cord);
    const pl = new THREE.PointLight(0xffc890, 2.2, 4, 1.6);
    pl.position.set(-3.05, 2.1, 0.5);
    G.add(pl);

    // ---------------------------------------------------------- 右の隅：tile_043.dat の置き物とモンステラ、ネオン
    const t43 = tex(300, 310, (c, w, h) => {
      c.fillStyle = '#d9875f'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(${200 + R() * 40},${110 + R() * 40},${70 + R() * 30},0.22)`; c.fillRect(R() * w, R() * h, 40 + R() * 80, 6 + R() * 8); }
      c.fillStyle = '#f4f4f6'; c.fillRect(30, 40, 240, 20); c.fillRect(20, 50, 24, 120); c.fillRect(256, 50, 24, 120);
      c.fillStyle = '#5fe3ff'; c.fillRect(20, 110, 24, 30); c.fillRect(256, 110, 24, 30);
      c.fillStyle = '#141414'; c.fillRect(84, 110, 38, 38); c.fillRect(180, 110, 38, 38);
      c.fillStyle = 'rgba(255,255,255,0.45)'; c.font = '14px ui-monospace, Menlo, monospace'; c.fillText('tile_043.dat', 10, h - 12);
    });
    const tSide = new THREE.MeshStandardMaterial({ color: 0x0d1b33, roughness: 0.15, emissive: 0x0a2440, emissiveIntensity: 0.5, envMapIntensity: 1 });
    const tFront = new THREE.MeshStandardMaterial({ map: t43, roughness: 0.6 });
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.62, 0.4), [tSide, tSide, tSide, tSide, tFront, tSide]);
    tile.position.set(3.7, 0.31, 0.45);
    tile.rotation.y = -0.35;
    tile.castShadow = tile.receiveShadow = true;
    G.add(tile);
    const edgeM = new THREE.MeshStandardMaterial({ color: 0x041018, emissive: 0x4fd8ff, emissiveIntensity: 1.6 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.63, 0.01), edgeM); e.position.set(x * 0.3, 0, z * 0.2); tile.add(e); }
    // モンステラ（白い鉢）
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.38, 28), white);
    pot.position.set(2.55, 0.19, 0.5);
    pot.castShadow = pot.receiveShadow = true;
    G.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.6, side: THREE.DoubleSide });
    const leafGeo = new THREE.CircleGeometry(0.16, 20);
    leafGeo.scale(1, 1.35, 1);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + R() * 0.4;
      const stem = new THREE.Group();
      stem.position.set(2.55, 0.38, 0.5);
      stem.rotation.set(0, a, 0);
      G.add(stem);
      const len = 0.35 + R() * 0.35;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(0, len * 0.9 + 0.1, len * 0.45);
      leaf.rotation.set(-0.9 + R() * 0.4, 0, R() * 0.4 - 0.2);
      leaf.castShadow = true;
      stem.add(leaf);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, len, 6), leafMat);
      st.position.set(0, len / 2 + 0.05, len * 0.22);
      st.rotation.x = 0.45;
      stem.add(st);
    }
    // ネオン「62F」（ピンク）
    const neon = tex(512, 192, (c, w, h) => {
      c.font = 'italic 700 150px "Instrument Serif", Georgia, serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = 'rgba(255,90,170,1)'; c.shadowBlur = 24;
      c.fillStyle = '#ffd6ea'; c.fillText('62F', w / 2, h / 2 + 8);
    });
    const neonMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.28), new THREE.MeshBasicMaterial({ map: neon, transparent: true, color: new THREE.Color(2.2, 1.4, 1.9), depthWrite: false }));
    neonMesh.position.set(2.15, 2.05, 0.015);
    G.add(neonMesh);
    this.neonMat = neonMesh.material;

    // 右の壁（木のルーバー）と左の窓（夜の街）
    const louver = tex(1024, 512, (c, w, h) => {
      c.fillStyle = '#3a2618'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        const g = c.createLinearGradient(x, 0, x + 26, 0);
        g.addColorStop(0, '#8a5d3b'); g.addColorStop(0.5, '#b07a4f'); g.addColorStop(1, '#6e4529');
        c.fillStyle = g; c.fillRect(x + 3, 0, 24, h);
      }
    }, { repeat: [3 * ROOM_D / 8, 1] });
    const rwall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_D, CEIL), new THREE.MeshStandardMaterial({ map: louver, roughness: 0.65 }));
    rwall.rotation.y = -Math.PI / 2;
    rwall.position.set(4.6, CEIL / 2, ROOM_D / 2);
    rwall.receiveShadow = true;
    G.add(rwall);
    const city = tex(1024, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0f24'); g.addColorStop(0.55, '#1c1838'); g.addColorStop(1, '#3a2347');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const bw = 30 + R() * 70, bh = 80 + R() * 300, x = R() * w;
        c.fillStyle = `rgba(${8 + R() * 14},${10 + R() * 14},${24 + R() * 20},1)`; c.fillRect(x, h - bh, bw, bh);
        for (let y = h - bh + 6; y < h; y += 9) for (let xx = x + 4; xx < x + bw - 4; xx += 7) if (R() < 0.32) {
          c.fillStyle = R() < 0.7 ? `rgba(255,${190 + R() * 50},${120 + R() * 60},0.85)` : 'rgba(140,220,255,0.8)'; c.fillRect(xx, y, 3, 4);
        }
      }
    });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_D, CEIL), new THREE.MeshBasicMaterial({ map: city, color: new THREE.Color(0.9, 0.9, 1.0) }));
    win.rotation.y = Math.PI / 2;
    win.position.set(-4.6, CEIL / 2, ROOM_D / 2);
    G.add(win);
    for (let i = 0; i < 5; i++) box(0.06, CEIL, 0.06, darkSteel, -4.57, CEIL / 2, 0.8 + i * 1.5);

    // ---------------------------------------------------------- 部屋の明かり
    const hemi = new THREE.HemisphereLight(0x52608a, 0x1d1915, 0.85);
    G.add(hemi);
    this.hemi = hemi;
    const key = new THREE.SpotLight(0xffdcb4, 22, 9, 0.8, 0.85, 1.4);
    key.position.set(0.5, CEIL - 0.05, 1.9);
    key.target.position.set(0.3, 0, 0.6);
    key.castShadow = true;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    G.add(key, key.target);
    this.key = key;
    // ダウンライトの見えている円
    const dl = new THREE.Mesh(new THREE.CircleGeometry(0.08, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 2.1) }));
    dl.rotation.x = Math.PI / 2;
    dl.position.set(0.5, CEIL - 0.01, 1.9);
    G.add(dl);
    const cityLight = new THREE.DirectionalLight(0x7f95ff, 0.55);
    cityLight.position.set(-6, 2.5, 5);
    G.add(cityLight);
    const coveLight = new THREE.PointLight(0x8fe6ff, 1.4, 6, 1.4);
    coveLight.position.set(0, CEIL - 0.3, 0.6);
    G.add(coveLight);
    this.coveLight = coveLight;
    this.cityLight = cityLight;
    this.base = { key: key.intensity, hemi: hemi.intensity, cove: coveLight.intensity, city: cityLight.intensity };
    this.dim = 1;
    this.shadowLights = [key, spot];
    // 動かない部品を材質ごとにまとめる（draw call を減らす。扉・アーム・光の板は動くので dynamic）
    mergeStatic(G);
  }

  /** 画質に合わせて影の解像度を変える */
  setShadowSize(n, on = true) {
    for (const l of this.shadowLights) {
      l.castShadow = on;
      l.shadow.mapSize.set(n, n);
      l.shadow.map?.dispose();
      l.shadow.map = null;
    }
  }

  /** 階の表示（'B3'・'1'・'62'・'42' …）。arrow：1 上 / -1 下 / 0 なし。color：点の色（アンバー以外の演出用） */
  setFloor(label, arrow = 0, color = '#ffb347') {
    const key = `${label}|${arrow}|${color}`;
    if (key === this.label) return;
    this.label = key;
    drawDots(this.indCanvas, label, arrow, color);
    this.indTex.needsUpdate = true;
  }

  setButton(on) { this.lowBtn.emissiveIntensity = on ? 3.2 : 0; }

  /** かごの光の色と強さ（0〜1 くらい。1 を超えるとまぶしい） */
  setCarLight(rgb, k) {
    this.carColor.setRGB(rgb[0], rgb[1], rgb[2]);
    this.carIntensity = k;
  }

  update(dt) {
    this.t += dt;
    const o = this.open;
    const ko = o * o * (3 - 2 * o);
    for (const d of this.doors) d.position.x = d.userData.side * (HALL.PANEL_W / 2 + 0.002 + ko * (HALL.PANEL_W + 0.02));
    const k = this.carIntensity;
    const c = this.carColor;
    this.carPanelMat.emissive.copy(c);
    this.carPanelMat.emissiveIntensity = 0.4 + k * 5;
    this.carSpot.color.copy(c);
    this.carSpot.intensity = k * 46 * Math.min(1, ko * 1.6 + 0.02);
    this.carFill.color.copy(c);
    this.carFill.intensity = k * 6;
    // すき間の光：閉じているときに強く、開くと消える
    const seam = this.seam * (1 - ko);
    this.leakMat.color.copy(c).multiplyScalar(1.4);
    this.leakMat.opacity = Math.min(1, seam * (0.85 + 0.15 * Math.sin(this.t * 30)));
    this.leak.scale.x = 0.6 + seam * 1.2;
    // 床の光と光の筋
    this.spillMat.color.copy(c);
    this.spillMat.opacity = Math.min(1.2, (seam * 0.25 + ko * k * 0.9));
    this.spill.scale.x = 0.05 + ko * 0.95 + seam * 0.04;
    this.shaftMat.color.copy(c);
    this.shaftMat.opacity = ko * k * 0.16;
    for (const s of this.shafts) s.visible = this.shaftMat.opacity > 0.002;
    // 演出のあいだは部屋を少し暗く
    const dm = this.dim;
    this.key.intensity = this.base.key * dm;
    this.hemi.intensity = this.base.hemi * (0.5 + 0.5 * dm);
    this.coveLight.intensity = this.base.cove * dm;
    this.cityLight.intensity = this.base.city * (0.6 + 0.4 * dm);
    // バリスタのアームはときどき動く
    this.baristaArm.a1.rotation.z = 0.45 + Math.sin(this.t * 0.4) * 0.08;
    this.baristaArm.a2.rotation.z = -1.5 + Math.sin(this.t * 0.55 + 1) * 0.12;
    this.neonMat.color.setRGB(2.2, 1.4, 1.9).multiplyScalar(Math.random() < 0.01 ? 0.6 : 1);
  }
}

// ---------------------------------------------------------------- 点の文字（5×7）
const GLYPHS = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  '?': ['01110', '10001', '00001', '00010', '00100', '00000', '00100'],
  '*': ['00100', '10101', '01110', '11111', '01110', '10101', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  '^': ['00100', '01110', '11111', '00100', '00100', '00100', '00000'],
  'v': ['00000', '00100', '00100', '00100', '11111', '01110', '00100'],
};

function drawDots(canvas, label, arrow, color) {
  const c = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  c.clearRect(0, 0, W, H);
  const text = (arrow > 0 ? '^' : arrow < 0 ? 'v' : ' ') + ' ' + label.padStart(2, ' ');
  const cols = text.length * 6 - 1;
  const cell = Math.min((W - 24) / cols, (H - 24) / 7);
  const x0 = (W - cols * cell) / 2, y0 = (H - 7 * cell) / 2;
  for (let i = 0; i < text.length; i++) {
    const g = GLYPHS[text[i]] || GLYPHS['?'];
    for (let r = 0; r < 7; r++) for (let k = 0; k < 5; k++) {
      const on = g[r][k] === '1';
      const x = x0 + (i * 6 + k) * cell + cell / 2, y = y0 + r * cell + cell / 2;
      c.beginPath();
      c.arc(x, y, cell * 0.36, 0, Math.PI * 2);
      c.fillStyle = on ? color : 'rgba(255,170,90,0.06)';
      c.fill();
    }
  }
}
