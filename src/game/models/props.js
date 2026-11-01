// Clawd の小物（着せかえ）。寸法と色は「アニメ・ドラマ」の世界観の資料（サーバ室_詳細.md・住まい_詳細.md）から。
// 座標は hips（胴の底の中心）から。前は +Z、上は +Y。胴の上面は y = BODY_H。
// 腕が短いので、持ち物は体の前に来ない。体の外へ離して持つ（正典の約束）。
import * as THREE from 'three';
import { rbox, cyl, sphere, torus, cone, mesh, group, canvasTex } from './kit.js';

const PX = 0.007;
const BODY_W = 86 * PX, BODY_H = 66 * PX, BODY_D = 0.4, ARM_D = 0.15;
const EYE_Y = BODY_H - 20.5 * PX;

/** 着せかえを付ける。戻り値 { update(dt, rig), holdPose, glow: [光る材質] } */
export function addProps(M, P, look) {
  const H = P.hips;
  const out = { holdPose: null, glow: [], updaters: [] };
  const hold = (side, raise, fwd) => {
    out.holdPose = out.holdPose || {};
    out.holdPose[side < 0 ? 'armL' : 'armR'] = [raise, fwd];
  };

  if (look.phones) headphones(M, H, out);
  if (look.witch) witchHat(M, H);
  if (look.helmet) helmet(M, H);
  if (look.clipboard) { clipboard(M, P.armL.userData.hand); hold(-1, 0.02, 0.55); }
  if (look.strawHat) strawHat(M, H);
  if (look.net) { bugNet(M, P.armR.userData.hand, out); hold(1, 0.5, 0.22); }
  if (look.glasses) glasses(M, H);
  if (look.magnifier) { magnifier(M, P.armL.userData.hand); hold(-1, 0.28, 0.95); }
  if (look.beret) beret(M, H);
  if (look.brush) { brush(M, P.armL.userData.hand); hold(-1, 0.22, 0.85); }
  if (look.paint) paintSpots(M, H, P);
  if (look.headlight) headlight(M, H, out);
  if (look.melon) { melonJuice(M, P.armR.userData.hand); hold(1, -0.18, 1.0); }
  if (look.score) { scoreCard(M, P.armR.userData.hand, out); hold(1, 0.92, 0.18); }
  if (look.mummy) mummyWrap(M, H, P);
  if (look.soda) { creamSoda(M, P.armR.userData.hand, H, out); hold(1, -0.24, 1.05); }

  out.update = (dt, rig) => { for (const fn of out.updaters) fn(dt, rig); };
  return out;
}

// ---------------------------------------------------------------- 頭の上・顔

function headphones(M, H, out) {
  const g = group(H, null, 'headphones');
  const white = M.std({ color: 0xeeeef2, roughness: 0.32, envMapIntensity: 0.8 }, 'hpWhite');
  const dark = M.std({ color: 0x2a2c34, roughness: 0.6 }, 'hpDark');
  const led = M.std({ color: 0x0a1a20, emissive: 0x5fe3ff, emissiveIntensity: 2.6, roughness: 0.4 }, 'hpLed');
  out.glow.push(led);
  const top = BODY_H + 0.028;
  const sx = BODY_W / 2 + 0.028;
  const z = -0.1; // 耳あては体の後ろ寄り（腕を上げても隠れないように）
  mesh(rbox(BODY_W + 0.085, 0.032, 0.07, 0.014), white, g, [0, top, z]);
  mesh(rbox(BODY_W * 0.7, 0.014, 0.05, 0.006), dark, g, [0, top - 0.02, z]);
  for (const s of [-1, 1]) {
    mesh(rbox(0.026, top - 0.4 + 0.016, 0.05, 0.01), white, g, [s * sx, (top + 0.4) / 2, z]);
    const cup = mesh(rbox(0.05, 0.14, 0.14, 0.03), white, g, [s * (sx + 0.006), 0.355, z]);
    mesh(rbox(0.02, 0.12, 0.12, 0.02), dark, cup, [-s * 0.028, 0, 0]);
    mesh(torus(0.038, 0.0045, 6, 28), led, cup, [s * 0.026, 0, 0], [0, Math.PI / 2, 0]);
  }
  return g;
}

function witchHat(M, H) {
  // ヘッドホンの帯にのせ、前へ少し傾ける（『屋上のハロウィン』）
  const g = group(H, [0, BODY_H + 0.05, -0.03], 'witchHat');
  g.rotation.set(0.2, 0, -0.06);
  const felt = M.std({ color: 0x2b1f44, roughness: 0.85 }, 'witchFelt');
  const band = M.std({ color: 0xd97757, roughness: 0.5 }, 'witchBand');
  const gold = M.std({ color: 0xf2c75a, roughness: 0.3, metalness: 0.8 }, 'witchGold');
  mesh(cyl(0.27, 0.27, 0.012, 48), felt, g, [0, 0, 0]);
  mesh(cone(0.15, 0.3, 40), felt, g, [0, 0.155, 0]);
  mesh(cyl(0.142, 0.152, 0.045, 40), band, g, [0, 0.03, 0]);
  mesh(rbox(0.05, 0.04, 0.012, 0.004), gold, g, [0, 0.03, 0.145], [0.05, 0, 0]);
  // 先が少し折れる
  const tip = group(g, [0, 0.27, 0]);
  tip.rotation.set(-0.7, 0, 0.1);
  mesh(cone(0.045, 0.12, 24), felt, tip, [0, 0.05, 0]);
}

function helmet(M, H) {
  // 黄色いヘルメット #F0BE2A（ドーム 0.235×0.185×0.15、つば 0.29×0.23、真ん中に稜線）
  const g = group(H, [0, BODY_H, 0], 'helmet');
  const yel = M.std({ color: 0xf0be2a, roughness: 0.48, envMapIntensity: 0.7 }, 'helmetYellow');
  const dome = cachedDome();
  mesh(dome, yel, g, [0, 0.008, 0], null, [0.235, 0.15, 0.185]);
  mesh(cyl(1, 1, 0.012, 48), yel, g, [0, 0.008, 0.02], null, [0.29, 1, 0.23]);
  mesh(torus(1, 0.07, 8, 32, Math.PI), yel, g, [0, 0.012, 0], [0, Math.PI / 2, 0], [0.19, 0.155, 0.17]);
}

let _dome = null;
function cachedDome() {
  if (!_dome) { _dome = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2); _dome.userData.shared = true; }
  return _dome;
}

function strawHat(M, H) {
  // 麦わら帽子（つば 0.36×0.30、王冠、赤 #B8322E の帯、少し傾く）
  const g = group(H, [0, BODY_H, 0], 'strawHat');
  g.rotation.set(-0.06, 0, 0.09);
  const tex = canvasTex(256, 64, (c, w, h) => {
    c.fillStyle = '#e2c47a'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { c.fillStyle = y % 8 ? 'rgba(150,110,40,0.28)' : 'rgba(255,240,190,0.25)'; c.fillRect(0, y, w, 2); }
    for (let x = 0; x < w; x += 6) { c.fillStyle = 'rgba(120,85,30,0.16)'; c.fillRect(x, 0, 1, h); }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  const straw = M.std({ color: 0xffffff, map: tex, roughness: 0.85 }, 'straw');
  const red = M.std({ color: 0xb8322e, roughness: 0.6 }, 'strawBand');
  mesh(cyl(1, 1, 0.012, 48), straw, g, [0, 0.008, 0], null, [0.36, 1, 0.3]);
  mesh(cyl(0.13, 0.155, 0.1, 40), straw, g, [0, 0.06, 0]);
  mesh(cyl(0.13, 0.13, 0.012, 40), straw, g, [0, 0.112, 0]);
  mesh(cyl(0.157, 0.159, 0.032, 40), red, g, [0, 0.028, 0]);
}

function glasses(M, H) {
  // 丸めがね（金 #C8A052、リム半径 0.062、つるは体の側面に沿う）
  const gold = M.std({ color: 0xc8a052, roughness: 0.28, metalness: 0.9, envMapIntensity: 1.2 }, 'glassGold');
  const lens = M.std({ color: 0xe8f4ff, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }, 'glassLens');
  const z = BODY_D / 2 + 0.014;
  for (const s of [-1, 1]) {
    mesh(torus(0.062, 0.0055, 8, 40), gold, H, [s * 19 * PX, EYE_Y, z]);
    mesh(cyl(0.058, 0.058, 0.002, 32), lens, H, [s * 19 * PX, EYE_Y, z], [Math.PI / 2, 0, 0]);
    mesh(rbox(0.004, 0.007, 0.27, 0.002), gold, H, [s * (BODY_W / 2 + 0.003), EYE_Y + 0.02, z - 0.14]);
    mesh(rbox(0.11, 0.007, 0.006, 0.002), gold, H, [s * (19 * PX + 0.062 + 0.05), EYE_Y + 0.02, z]);
  }
  mesh(cyl(0.004, 0.004, 0.142, 8), gold, H, [0, EYE_Y + 0.018, z], [0, 0, Math.PI / 2]);
}

function beret(M, H) {
  // ワイン色のベレー帽 #7E2333（ドーム 0.25×0.21×0.07、てっぺんに軸、少し傾く）
  const g = group(H, [0.03, BODY_H - 0.004, -0.01], 'beret');
  g.rotation.set(0.04, 0, -0.14);
  const felt = M.std({ color: 0x7e2333, roughness: 0.9 }, 'beretFelt');
  mesh(cachedDome(), felt, g, [0, 0, 0], null, [0.25, 0.075, 0.21]);
  mesh(cyl(0.252, 0.252, 0.012, 48), felt, g, [0, 0.004, 0], null, [1, 1, 0.84]);
  mesh(cyl(0.008, 0.01, 0.032, 10), felt, g, [0, 0.085, 0]);
}

function headlight(M, H, out) {
  // ヘッドライト：暗いバンド #2B2D33（頭の上 -0.05）＋黄色 #E7B53A の灯り 0.11×0.045×0.07、レンズは光る
  const y = BODY_H - 0.05;
  const band = M.std({ color: 0x2b2d33, roughness: 0.7 }, 'hlBand');
  const yel = M.std({ color: 0xe7b53a, roughness: 0.35 }, 'hlYellow');
  const lensMat = M.std({ color: 0x302810, emissive: 0xfff0c8, emissiveIntensity: 5.0, roughness: 0.2 }, 'hlLens');
  out.glow.push(lensMat);
  mesh(rbox(BODY_W + 0.012, 0.032, BODY_D + 0.012, 0.012), band, H, [0, y, 0]);
  const lamp = mesh(rbox(0.11, 0.045, 0.07, 0.012), yel, H, [0, y, BODY_D / 2 + 0.03]);
  mesh(cyl(0.017, 0.017, 0.012, 20), lensMat, lamp, [0, 0, 0.036], [Math.PI / 2, 0, 0]);
}

function mummyWrap(M, H, P) {
  // ミイラの仮装：包帯（『屋上のハロウィン』の haiku）。目のまわりはあけておく
  const cloth = M.std({ color: 0xeee6d3, roughness: 0.95 }, 'bandage');
  const strips = [[0.05, 0.05], [0.12, -0.07], [0.19, 0.04], [0.24, -0.1], [0.415, 0.06], [0.45, -0.04]];
  for (const [y, rz] of strips) mesh(rbox(BODY_W + 0.014, 0.036, BODY_D + 0.014, 0.012), cloth, H, [0, y, 0], [0, 0, rz]);
  // 前を斜めに 1 本（目の下）
  mesh(rbox(0.36, 0.03, 0.01, 0.005), cloth, H, [0.05, 0.24, BODY_D / 2 + 0.01], [0, 0, 0.35]);
  // 垂れた端
  mesh(rbox(0.035, 0.12, 0.008, 0.004), cloth, H, [0.22, 0.36, BODY_D / 2 + 0.012], [0, 0, 0.2]);
  for (const arm of [P.armL, P.armR]) {
    const s = arm === P.armL ? -1 : 1;
    mesh(rbox(0.05, 0.16, 0.16, 0.01), cloth, arm, [s * 0.06, 0, 0], [0.3, 0, 0]);
    mesh(rbox(0.04, 0.16, 0.16, 0.01), cloth, arm, [s * 0.13, 0, 0], [-0.25, 0, 0]);
  }
  for (const leg of P.legs) mesh(rbox(0.085, 0.035, 0.095, 0.008), cloth, leg, [0, -0.09, 0], [0, 0, 0.2]);
}

function paintSpots(M, H, P) {
  // 体に絵の具の跡（9 個の小さな円：シアン／黄／白／緑／橙、半径 0.008〜0.02、体の前と腕）
  const cols = [0x3fb7c9, 0xf2d04b, 0xf4f1ea, 0x7ac36a, 0xd9875f];
  const spots = [[-0.2, 0.1, 0.016], [-0.12, 0.05, 0.01], [0.17, 0.08, 0.02], [0.22, 0.16, 0.009], [0.04, 0.06, 0.012], [-0.24, 0.22, 0.011], [0.12, 0.2, 0.008]];
  spots.forEach(([x, y, r], i) => {
    const m = M.std({ color: cols[i % cols.length], roughness: 0.4 }, 'paint' + (i % cols.length));
    const d = mesh(new THREE.CircleGeometry(r, 16), m, H, [x, y, BODY_D / 2 + 0.0015]);
    d.castShadow = false;
  });
  for (const [arm, col] of [[P.armL, 0x3fb7c9], [P.armR, 0xf2d04b]]) {
    const s = arm === P.armL ? -1 : 1;
    const m = M.std({ color: col, roughness: 0.4 }, 'paintArm' + col);
    mesh(new THREE.CircleGeometry(0.013, 16), m, arm, [s * 0.1, 0.02, ARM_D / 2 + 0.0015]);
  }
}

// ---------------------------------------------------------------- 手に持つ物（腕の先 hand に付ける）

function clipboard(M, hand) {
  // クリップボード（茶 #8A6440 の板 0.17×0.008×0.23、紙 0.15×0.004×0.19、銀のクリップ）。腕の先から外へ 6 cm、外向き 45°
  const g = group(hand, [-0.06, 0.02, 0.05], 'clipboard');
  g.rotation.set(-0.15, -Math.PI / 4, 0.2);
  const wood = M.std({ color: 0x8a6440, roughness: 0.7 }, 'clipWood');
  const silver = M.std({ color: 0xcfd3d8, roughness: 0.25, metalness: 0.9 }, 'clipSilver');
  const paperTex = canvasTex(256, 320, (c, w, h) => {
    c.fillStyle = '#f7f4ec'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b3140'; c.font = 'bold 26px ui-monospace, Menlo, monospace'; c.fillText('SUBAGENTS', 20, 44);
    c.fillRect(20, 54, 216, 3);
    const rows = ['Plan', 'Explore', 'debugger', 'code-rev', 'artist', 'general'];
    c.font = '22px ui-monospace, Menlo, monospace';
    rows.forEach((r, i) => {
      const y = 92 + i * 34;
      c.fillStyle = '#2b3140'; c.fillText(r, 52, y);
      c.strokeStyle = '#2f8f5a'; c.lineWidth = 4; c.beginPath(); c.moveTo(22, y - 9); c.lineTo(30, y - 1); c.lineTo(42, y - 17); c.stroke();
    });
    c.strokeStyle = '#d23b3b'; c.lineWidth = 5; c.beginPath(); c.arc(206, 268, 30, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#d23b3b'; c.font = 'bold 44px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('6', 206, 284);
  });
  const paper = M.std({ color: 0xffffff, map: paperTex, roughness: 0.9 }, 'clipPaper');
  mesh(rbox(0.17, 0.23, 0.008, 0.006), wood, g, [0, 0, 0]);
  mesh(rbox(0.15, 0.19, 0.004, 0.001), paper, g, [0, -0.012, 0.006]);
  mesh(rbox(0.06, 0.02, 0.016, 0.004), silver, g, [0, 0.1, 0.008]);
}

function bugNet(M, hand, out) {
  // 虫取り網（右手、柄 #C49A62 長さ 0.56、輪 半径 0.11、半透明の袋 alpha 0.28）。柄は前へ 40°
  const g = group(hand, [0.03, 0, 0.02], 'bugNet');
  g.rotation.set(0.7, 0, -0.25);
  const wood = M.std({ color: 0xc49a62, roughness: 0.6 }, 'netWood');
  const ring = M.std({ color: 0x4e8f5a, roughness: 0.4, metalness: 0.3 }, 'netRing');
  const bag = M.std({ color: 0xf4f6f2, roughness: 0.9, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }, 'netBag');
  mesh(cyl(0.009, 0.01, 0.56, 10), wood, g, [0, 0.2, 0]);
  const hoop = group(g, [0, 0.48 + 0.11, 0]);
  mesh(torus(0.11, 0.006, 8, 40), ring, hoop, [0, 0, 0]);
  mesh(cone(0.106, 0.2, 28, true), bag, hoop, [0, 0, -0.1], [-Math.PI / 2, 0, 0]);
  // 光るピンクのバグ（網の先をうろうろ）
  const bugMat = M.std({ color: 0x401020, emissive: 0xff5fa8, emissiveIntensity: 3.2, roughness: 0.4 }, 'bugGlow');
  out.glow.push(bugMat);
  const bug = mesh(sphere(0.016, 12, 8), bugMat, g, [0.12, 0.72, 0.05]);
  let t = Math.random() * 6;
  out.updaters.push((dt) => {
    t += dt;
    bug.position.set(0.1 + Math.sin(t * 2.3) * 0.08, 0.66 + Math.sin(t * 3.1) * 0.06, 0.05 + Math.cos(t * 1.7) * 0.08);
    g.rotation.x = 0.7 + Math.sin(t * 1.4) * 0.08;
  });
}

function magnifier(M, hand) {
  // 虫めがね（黒い柄、銀のリム 半径 0.075、薄いレンズ）
  const g = group(hand, [-0.04, 0.02, 0.06], 'magnifier');
  g.rotation.set(0, -0.5, 0.35);
  const black = M.std({ color: 0x1e2026, roughness: 0.5 }, 'magBlack');
  const silver = M.std({ color: 0xd8dce2, roughness: 0.2, metalness: 0.95, envMapIntensity: 1.3 }, 'magSilver');
  const glass = M.std({ color: 0xdff2ff, roughness: 0.02, transparent: true, opacity: 0.22, depthWrite: false }, 'magGlass');
  mesh(cyl(0.012, 0.014, 0.11, 12), black, g, [0, 0.03, 0]);
  const head = group(g, [0, 0.16, 0]);
  mesh(torus(0.075, 0.008, 8, 40), silver, head, [0, 0, 0]);
  mesh(cyl(0.072, 0.072, 0.004, 40), glass, head, [0, 0, 0], [Math.PI / 2, 0, 0]);
}

function brush(M, hand) {
  // 絵筆（左手、青 #2F5F8C の柄、銀の口金、穂先 #D9875F。1.7 倍）
  const g = group(hand, [-0.03, 0.01, 0.04], 'brush');
  g.rotation.set(0.6, 0, 0.5);
  g.scale.setScalar(1.7);
  const blue = M.std({ color: 0x2f5f8c, roughness: 0.4 }, 'brushBlue');
  const silver = M.std({ color: 0xd8dce2, roughness: 0.25, metalness: 0.9 }, 'brushSilver');
  const tipM = M.std({ color: 0xd9875f, roughness: 0.6 }, 'brushTip');
  mesh(cyl(0.0055, 0.007, 0.16, 10), blue, g, [0, 0.04, 0]);
  mesh(cyl(0.0072, 0.0072, 0.025, 12), silver, g, [0, 0.13, 0]);
  mesh(cone(0.0075, 0.035, 12), tipM, g, [0, 0.16, 0]);
}

function glassCup(M, parent, h, rTop, rBot, key) {
  const glass = M.std({ color: 0xdff6ff, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }, 'glass' + key);
  const cup = mesh(cyl(rTop, rBot, h, 24, true), glass, parent, [0, h / 2, 0]);
  cup.renderOrder = 2;
  cup.castShadow = false;
  return cup;
}

function melonJuice(M, hand) {
  // haiku のメロンジュース（緑、ストローつき。『大仕事』）
  const g = group(hand, [0.035, -0.07, 0.06], 'melon');
  const h = 0.11, r = 0.03;
  const drink = M.std({ color: 0x7fd65a, emissive: 0x2f7a1e, emissiveIntensity: 0.5, roughness: 0.2, transparent: true, opacity: 0.9 }, 'melonDrink');
  const strawM = M.std({ color: 0xffd45a, roughness: 0.4 }, 'melonStraw');
  const rind = M.std({ color: 0x5c9a3a, roughness: 0.5 }, 'melonRind');
  const flesh = M.std({ color: 0xc9ec8f, roughness: 0.5 }, 'melonFlesh');
  mesh(cyl(r * 0.93, r * 0.8, h * 0.75, 24), drink, g, [0, h * 0.38, 0]);
  glassCup(M, g, h, r, r * 0.84, 'melon');
  mesh(cyl(0.0045, 0.0045, 0.17, 8), strawM, g, [-0.008, h * 0.75, 0], [0, 0, 0.25]);
  const slice = group(g, [0.022, h + 0.005, 0]);
  slice.rotation.set(0, 0, -0.3);
  mesh(cyl(0.028, 0.028, 0.01, 16, false), flesh, slice, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.55]);
  mesh(torus(0.028, 0.004, 6, 16, Math.PI), rind, slice, [0, 0, 0], [0, 0, Math.PI]);
}

function scoreCard(M, hand, out) {
  // 審判の札「10」（『上へまいります』で haiku たちが上げた札）
  const g = group(hand, [0.03, 0.02, 0.02], 'scoreCard');
  g.rotation.set(0, 0, -0.85);
  const wood = M.std({ color: 0xc9a06a, roughness: 0.7 }, 'scoreStick');
  const tex = canvasTex(256, 192, (c, w, h) => {
    c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d23b3b'; c.lineWidth = 10; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = '#20232c'; c.font = 'bold 132px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('10', w / 2, h / 2 + 6);
  });
  const card = M.std({ color: 0xffffff, map: tex, roughness: 0.8 }, 'scoreCardFace');
  const back = M.std({ color: 0xf2eee4, roughness: 0.85 }, 'scoreCardBack');
  mesh(cyl(0.006, 0.006, 0.2, 8), wood, g, [0, 0.08, 0]);
  const board = group(g, [0, 0.24, 0]);
  mesh(rbox(0.17, 0.13, 0.006, 0.004), back, board, [0, 0, 0]);
  const face = mesh(new THREE.PlaneGeometry(0.16, 0.12), card, board, [0, 0, 0.0035]);
  face.castShadow = false;
  let t = 0;
  out.updaters.push((dt, rig) => { t += dt; board.rotation.z = 0.85 + (rig.state === 'joy' ? Math.sin(t * 12) * 0.12 : Math.sin(t * 2) * 0.03); });
}

function creamSoda(M, hand, H, out) {
  // クリームソーダ（グラス 上 r 0.034・下 r 0.0279、高さ 0.15、ソーダ #35d067、クリーム、チェリー、ピンクのストロー）。
  // 腕が短いので、グラスを低く前に持ち、曲がるストローの方が口（胴の正面、目の下の真ん中）へ伸びる
  const g = group(hand, [0.0, -0.08, 0.16], 'creamSoda');
  const h = 0.15, r = 0.034;
  const soda = M.std({ color: 0x35d067, emissive: 0x1e8c3a, emissiveIntensity: 0.55, roughness: 0.15, transparent: true, opacity: 0.88 }, 'soda');
  const cream = M.std({ color: 0xfff7e8, roughness: 0.6 }, 'cream');
  const cherry = M.std({ color: 0xd1123b, emissive: 0x400010, emissiveIntensity: 1, roughness: 0.25 }, 'cherry');
  const strawM = M.std({ color: 0xff5f8f, roughness: 0.4 }, 'sodaStraw');
  mesh(cyl(r * 0.93, r * 0.8, h * 0.78, 24), soda, g, [0, h * 0.39, 0]);
  glassCup(M, g, h, r, 0.0279, 'soda');
  mesh(sphere(0.0347, 20, 14), cream, g, [0, 0.126, 0], null, [1, 0.75, 1]);
  mesh(sphere(0.012, 12, 8), cherry, g, [0.008, 0.1525, 0]);
  // 曲がるストロー：グラスの中 → 曲がり目 → 口のほう（手の向きで多少ずれても、口の方へ向ける）
  const stub = mesh(cyl(0.0045, 0.0045, 0.1, 8), strawM, g, [-0.012, 0.115, 0.004]);
  const tipStraw = mesh(cyl(0.0045, 0.0045, 1, 8), strawM, H, [0, 0, 0]);
  const bend = mesh(sphere(0.0047, 8, 6), strawM, H, [0, 0, 0]);
  stub.castShadow = false;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), inv = new THREE.Matrix4();
  out.updaters.push(() => {
    // 曲がり目（グラスの上）を hips の座標で
    g.updateWorldMatrix(true, false);
    a.set(-0.012, 0.165, 0.004);
    g.localToWorld(a);
    H.updateWorldMatrix(true, false);
    inv.copy(H.matrixWorld).invert();
    a.applyMatrix4(inv);
    b.set(0, EYE_Y - 0.11, BODY_D / 2 + 0.006); // 口
    const d = b.clone().sub(a);
    const len = Math.max(1e-4, d.length());
    tipStraw.position.copy(a).addScaledVector(d, 0.5);
    tipStraw.quaternion.setFromUnitVectors(up, d.divideScalar(len));
    tipStraw.scale.set(1, len, 1);
    bend.position.copy(a);
  });
}
