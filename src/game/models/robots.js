// ロボットたち：ロボット掃除機・カメラドローン・配達ロボット。寸法と色は「アニメ・ドラマ」の世界観の資料から。
// 前は +Z、上は +Y、root は足元（床）の中心。
import * as THREE from 'three';
import { rbox, cyl, sphere, torus, mesh, group, smooth, canvasTex } from './kit.js';

// ================================================================ ロボット掃除機
// 円盤 r 0.17 × 高さ 0.07、本体 #f2f2f5、上の円 #22232a、光の輪はシアン（ディスコで虹、ぶつかると赤、できたら緑）。
// てっぺんにセンサーの台。『爆走』のゼッケン 42 と小旗も付けておく
export function buildVacuum(M) {
  const root = new THREE.Group();
  root.name = 'vacuum';
  const body = group(root, null, 'body');
  const white = M.std({ color: 0xf2f2f5, roughness: 0.35, envMapIntensity: 0.8 }, 'vacWhite');
  const dark = M.std({ color: 0x22232a, roughness: 0.4, envMapIntensity: 0.9 }, 'vacDark');
  const gray = M.std({ color: 0x55585f, roughness: 0.6 }, 'vacGray');
  const ring = M.std({ color: 0x061418, emissive: 0x4fd8ff, emissiveIntensity: 2.8, roughness: 0.3 }, 'vacRing');
  mesh(cyl(0.17, 0.168, 0.06, 56), white, body, [0, 0.038, 0]);
  mesh(cyl(0.13, 0.13, 0.006, 48), dark, body, [0, 0.07, 0]);
  mesh(torus(0.142, 0.0055, 8, 64), ring, body, [0, 0.069, 0], [Math.PI / 2, 0, 0]);
  mesh(cyl(0.045, 0.05, 0.022, 32), dark, body, [0, 0.083, -0.02]);
  // 前のバンパー（前半分の弧）
  const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.173, 0.173, 0.035, 48, 1, true, -Math.PI / 2 - 1.1, 2.2), gray);
  bump.position.set(0, 0.032, 0);
  bump.castShadow = true;
  body.add(bump);
  // ゼッケン 42 と小旗
  const tex = canvasTex(128, 96, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d23b3b'; c.fillRect(0, 0, w, 14);
    c.fillStyle = '#1d2230'; c.font = 'bold 64px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('42', w / 2, h / 2 + 8);
  });
  const bib = M.std({ color: 0xffffff, map: tex, roughness: 0.8 }, 'vacBib');
  const bibMesh = mesh(new THREE.PlaneGeometry(0.11, 0.08), bib, body, [0, 0.0735, 0.06], [-Math.PI / 2, 0, 0]);
  bibMesh.castShadow = false;
  const pole = M.std({ color: 0xd8dce2, roughness: 0.3, metalness: 0.8 }, 'vacPole');
  mesh(cyl(0.003, 0.003, 0.24, 6), pole, body, [-0.09, 0.19, -0.11]);
  const flagTex = canvasTex(96, 64, (c, w, h) => {
    c.fillStyle = '#d97757'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff'; c.font = 'bold 34px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('42', w / 2, h / 2 + 2);
  });
  const flagM = M.std({ color: 0xffffff, map: flagTex, roughness: 0.8, side: THREE.DoubleSide }, 'vacFlag');
  const flag = mesh(new THREE.PlaneGeometry(0.09, 0.06), flagM, body, [-0.045, 0.28, -0.11], [0, 0, 0]);
  flag.castShadow = false;

  const P = { root, body, ring, flag };
  const rig = {
    state: 'idle', timer: 0, t: Math.random() * 10, walkSpeed: 0, spin: 0, red: 0,
    set(s, dur = 0) { this.state = s; this.timer = dur; if (s === 'joy') this.spin = 1; },
    lookAt() {},
    update(dt) {
      this.t += dt;
      if (this.timer > 0 && (this.timer -= dt) <= 0) this.state = 'idle';
      // 喜ぶとその場でくるっと回る。光の輪は虹（ディスコ）
      this.spin = Math.max(0, this.spin - dt * 0.8);
      const k = 1 - this.spin;
      if (this.state === 'work') { this.workRot = (this.workRot || 0) + dt * 9; body.rotation.y = this.workRot; }
      else body.rotation.y = this.spin > 0 ? Math.sin(k * Math.PI * 0.5) * Math.PI * 2 : Math.sin(this.t * 0.9) * 0.08;
      body.position.y = this.walkSpeed > 0.02 ? Math.abs(Math.sin(this.t * 30)) * 0.002 : 0;
      const hue = (this.t * 0.6) % 1;
      if (this.state === 'joy' || this.state === 'work') ring.emissive.setHSL(hue, 0.9, 0.6);
      else ring.emissive.setRGB(0.31, 0.85, 1.0);
      ring.emissiveIntensity = 2.2 + Math.sin(this.t * 3) * 0.6;
      flag.rotation.y = Math.sin(this.t * 6) * 0.25;
    },
  };
  return { P, rig, height: 0.3, width: 0.36, headY: 0.32, loco: 'roll' };
}

// ================================================================ カメラドローン（『IMG 0042』の。いまは 62F に住む、はたき係）
// 幅 36cm ほど。胴 0.112×0.175×0.046、ローター (±0.135, ±0.115)、プロペラ半径 0.062、ガード半径 0.071。
// 白 #EEEEEA の胴、灰 #9A9EA4 の腕、オレンジ #D97757 の差し色。レンズのまわりの LED の輪が「目」（ふだんシアン、うれしいと緑）
export function buildDrone(M) {
  const root = new THREE.Group();
  root.name = 'drone';
  const S = 1.35; // 小さいので少しだけ大きく見せる
  const hover = group(root, [0, 0.82, 0], 'hover');
  const body = group(hover, null, 'body');
  body.scale.setScalar(S);
  const white = M.std({ color: 0xeeeeea, roughness: 0.3, envMapIntensity: 0.9 }, 'drWhite');
  const gray = M.std({ color: 0x9a9ea4, roughness: 0.45, metalness: 0.3 }, 'drGray');
  const orange = M.std({ color: 0xd97757, roughness: 0.4 }, 'drOrange');
  const dark = M.std({ color: 0x15171c, roughness: 0.2, envMapIntensity: 1.2 }, 'drDark');
  const eye = M.std({ color: 0x041014, emissive: 0x5fe3ff, emissiveIntensity: 3.0, roughness: 0.3 }, 'drEye');
  const propM = M.std({ color: 0x6f7580, roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.2 }, 'drProp');
  mesh(rbox(0.112, 0.046, 0.175, 0.018), white, body, [0, 0, 0]);
  mesh(rbox(0.07, 0.008, 0.12, 0.004), orange, body, [0, 0.025, -0.01]);
  const props = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 0.135, z = sz * 0.115;
    const len = Math.hypot(x, z);
    const arm = mesh(rbox(0.016, 0.012, len, 0.005), gray, body, [x / 2, 0.006, z / 2]);
    arm.rotation.y = Math.atan2(x, z);
    mesh(cyl(0.014, 0.016, 0.026, 16), gray, body, [x, 0.014, z]);
    mesh(torus(0.071, 0.0035, 6, 40), white, body, [x, 0.03, z], [Math.PI / 2, 0, 0]);
    const p = mesh(cyl(0.062, 0.062, 0.002, 32), propM, body, [x, 0.03, z]);
    p.castShadow = false;
    props.push(p);
    mesh(rbox(0.012, 0.004, 0.11, 0.002), gray, p, [0, 0.002, 0]);
  }
  // ジンバルとカメラ（前の下）
  mesh(rbox(0.03, 0.02, 0.02, 0.006), gray, body, [0, -0.03, 0.072]);
  const cam = group(body, [0, -0.045, 0.078], 'cam');
  mesh(sphere(0.021, 20, 14), dark, cam, [0, 0, 0]);
  mesh(torus(0.026, 0.004, 8, 32), eye, cam, [0, 0, 0.012]);
  mesh(cyl(0.011, 0.011, 0.006, 16), M.std({ color: 0x30455c, roughness: 0.05, metalness: 0.2, envMapIntensity: 2 }, 'drLens'), cam, [0, 0, 0.019], [Math.PI / 2, 0, 0]);

  const P = { root, hover, body, eye, cam };
  const rig = {
    state: 'idle', timer: 0, t: Math.random() * 10, walkSpeed: 0, spin: 0, lookPos: null,
    set(s, dur = 0) { this.state = s; this.timer = dur; if (s === 'joy') this.spin = 1; },
    lookAt(p) { this.lookPos = p ? p.clone() : null; },
    update(dt) {
      this.t += dt;
      if (this.timer > 0 && (this.timer -= dt) <= 0) this.state = 'idle';
      for (const p of props) p.rotation.y += dt * 60;
      this.spin = Math.max(0, this.spin - dt * 0.9);
      const moving = this.walkSpeed > 0.02;
      hover.position.y = 0.82 + Math.sin(this.t * 2.2) * 0.025;
      body.rotation.x = smooth(body.rotation.x, moving ? 0.22 : Math.sin(this.t * 1.3) * 0.03, 4, dt);
      body.rotation.z = Math.sin(this.t * 1.7) * 0.04;
      body.rotation.y = this.spin > 0 ? (1 - this.spin) * Math.PI * 2 : 0;
      // 撮る（作業）ときは、白くぱちっと光る
      if (this.state === 'work') { const f = Math.sin(this.t * 9) > 0.86; eye.emissive.setRGB(f ? 3 : 1, f ? 3 : 0.75, f ? 3 : 0.15); }
      else if (this.state === 'joy') eye.emissive.setRGB(0.35, 1.0, 0.55); else eye.emissive.setRGB(0.25, 0.85, 1.0);
    },
  };
  return { P, rig, height: 1.0, width: 0.5, headY: 1.05, loco: 'fly' };
}

// ================================================================ 配達ロボット（『大仕事』の届けにくるロボット）
// 背丈 1.55m、クリーム色の丸い体、顔は頭の丸みに沿った画面（点の目、笑うと ∩、ピンクのほっぺ）、からし色の手・足・耳、
// 頭の上にアンテナの玉、胸に人のマーク（人間の使い）。寸法は bigjob.py の bot_build から
const HIP_Z = 0.34, THIGH = 0.155, SHIN = 0.145, HIP_X = 0.12, CHEST_Z = 0.06;
const TORSO = [0.52, 0.54, 0.38], TORSO_Z0 = -0.09, NECK_Z = 0.49, HEAD = [0.56, 0.43, 0.42];
const SHO = [0.3, 0.34, 0], UPPER = 0.19, FORE = 0.19;

function capsule(r, len, mat, parent) {
  // 関節から下へ伸びる丸い棒
  const g = new THREE.CapsuleGeometry(r, len, 6, 16);
  const m = new THREE.Mesh(g, mat);
  m.position.y = -len / 2;
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** 頭（角の丸い箱 = 内側の箱 + 球）の前の面に沿った、角の丸い四角の曲面（画面） */
function visorGeometry(a, b, zc, off) {
  const hx = HEAD[0] / 2, hy = HEAD[1] / 2, hz = HEAD[2] / 2, r = 0.16;
  const ix = hx - r, iy = hy - r, iz = hz - r;
  const rings = 12, segs = 64, n = 4;
  const pos = [], idx = [];
  const surf = (x, y) => {
    const dx = Math.max(Math.abs(x) - ix, 0), dy = Math.max(Math.abs(y) - iy, 0);
    return iz + Math.sqrt(Math.max(r * r - dx * dx - dy * dy, 0)) + off;
  };
  pos.push(0, zc, surf(0, zc));
  for (let i = 1; i <= rings; i++) {
    const k = i / rings;
    for (let j = 0; j < segs; j++) {
      const th = (j / segs) * Math.PI * 2;
      const ct = Math.cos(th), st = Math.sin(th);
      const x = a * k * Math.sign(ct) * Math.pow(Math.abs(ct), 2 / n);
      const y = zc + b * k * Math.sign(st) * Math.pow(Math.abs(st), 2 / n);
      pos.push(x, y, surf(x, y));
    }
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + j, 1 + ((j + 1) % segs));
  for (let i = 1; i < rings; i++) {
    const r0 = 1 + (i - 1) * segs, r1 = 1 + i * segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs;
      idx.push(r0 + j, r1 + j, r1 + j1, r0 + j, r1 + j1, r0 + j1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildCourier(M) {
  const root = new THREE.Group();
  root.name = 'courier';
  const body = M.std({ color: 0xe2dbcc, roughness: 0.5, envMapIntensity: 0.8 }, 'botBody');
  const joint = M.std({ color: 0x8e949d, roughness: 0.35, metalness: 0.6 }, 'botJoint');
  const neckM = M.std({ color: 0xc3c8cf, roughness: 0.4, metalness: 0.3 }, 'botNeck');
  const acc = M.std({ color: 0xe3a63a, roughness: 0.38 }, 'botAcc');
  const face = M.std({ color: 0x0b1116, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.4 }, 'botFace');
  const eyeM = M.std({ color: 0x0b1116, emissive: 0xbff4ff, emissiveIntensity: 3.2, roughness: 0.3 }, 'botEye');
  const antM = M.std({ color: 0x302410, emissive: 0xffd27a, emissiveIntensity: 3.5, roughness: 0.3 }, 'botAnt');
  const cheekM = M.std({ color: 0xff6f91, emissive: 0xff6f91, emissiveIntensity: 0.35, roughness: 0.5 }, 'botCheek');
  const badge = M.std({ color: 0xffffff, roughness: 0.5 }, 'botBadge');
  const ink = M.std({ color: 0x2a3038, roughness: 0.6 }, 'botInk');

  const hips = group(root, [0, HIP_Z, 0], 'hips');
  mesh(rbox(0.36, 0.12, 0.26, 0.05), joint, hips, [0, -0.01, 0]);
  const legs = [];
  for (const s of [-1, 1]) {
    const hp = group(hips, [s * HIP_X, -0.02, 0]);
    capsule(0.062, THIGH, body, hp);
    const kn = group(hp, [0, -THIGH, 0]);
    mesh(sphere(0.064, 24, 14), joint, kn);
    capsule(0.06, SHIN, body, kn);
    const an = group(kn, [0, -SHIN, 0]);
    mesh(rbox(0.15, 0.08, 0.22, 0.04), acc, an, [0, 0, 0.035]);
    legs.push({ hp, kn, an });
  }
  const chest = group(hips, [0, CHEST_Z, 0], 'chest');
  const tz = TORSO_Z0 + TORSO[1] / 2;
  mesh(rbox(TORSO[0], TORSO[1], TORSO[2], 0.17, 6), body, chest, [0, tz, 0]);
  // 胸のマーク：白い角丸の板に人のマーク
  const bz = tz + 0.07, fz = TORSO[2] / 2;
  mesh(rbox(0.13, 0.13, 0.012, 0.025), badge, chest, [0, bz, fz + 0.002]);
  mesh(sphere(0.019, 16, 8), ink, chest, [0, bz + 0.027, fz + 0.009], null, [1, 1, 0.35]);
  mesh(rbox(0.06, 0.034, 0.008, 0.014), ink, chest, [0, bz - 0.022, fz + 0.008]);
  for (let k = 0; k < 3; k++) mesh(sphere(0.009, 12, 6), eyeM, chest, [-0.04 + 0.04 * k, tz - 0.12, fz + 0.004], null, [1, 1, 0.5]);
  // 首と頭
  mesh(cyl(0.115, 0.1, 0.07, 40), joint, chest, [0, NECK_Z - 0.085, 0]);
  mesh(torus(0.108, 0.014, 8, 40), joint, chest, [0, NECK_Z - 0.016, 0], [Math.PI / 2, 0, 0]);
  const neck = group(chest, [0, NECK_Z, 0], 'neck');
  mesh(cyl(0.088, 0.082, 0.1, 40), neckM, neck, [0, -0.04, 0]);
  const head = group(neck, [0, 0.005, 0], 'head');
  const hz = HEAD[1] / 2;
  mesh(rbox(HEAD[0], HEAD[1], HEAD[2], 0.16, 7), body, head, [0, hz, 0]);
  const vis = new THREE.Mesh(visorGeometry(0.205, 0.145, 0, 0.003), face);
  vis.position.y = hz;
  head.add(vis);
  // 目：ふだん（丸い角の縦長）と、にっこり（∩）
  const eyes = group(head, [0, hz + 0.02, 0], 'eyes');
  const zEye = HEAD[2] / 2 + 0.008; // 画面（頭の前の面 + 3mm）の少し前
  const eyeMeshes = [], smiles = [];
  for (const s of [-1, 1]) {
    const e = mesh(rbox(0.05, 0.074, 0.01, 0.023), eyeM, eyes, [s * 0.085, 0, zEye]);
    eyeMeshes.push(e);
    const sm = mesh(torus(0.029, 0.009, 8, 16, Math.PI), eyeM, eyes, [s * 0.085, -0.012, zEye]);
    sm.visible = false;
    smiles.push(sm);
  }
  for (const s of [-1, 1]) {
    mesh(sphere(0.06, 20, 10), acc, head, [s * (HEAD[0] / 2 - 0.004), hz + 0.005, 0], null, [0.45, 1, 1]);
    mesh(sphere(0.024, 16, 8), cheekM, head, [s * 0.15, hz - 0.06, 0.212], null, [1, 0.62, 0.2]);
  }
  // アンテナ
  const rod = mesh(cyl(0.008, 0.008, 0.16, 8), joint, head, [0.09, HEAD[1] + 0.05, 0.02], [0, 0, -0.35]);
  rod.castShadow = true;
  const ball = mesh(sphere(0.03, 16, 10), antM, head, [0.118, HEAD[1] + 0.125, 0.02]);
  // 腕
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = group(chest, [s * SHO[0], SHO[1], SHO[2]]);
    mesh(sphere(0.07, 24, 14), joint, sh);
    capsule(0.05, UPPER, body, sh);
    const el = group(sh, [0, -UPPER, 0]);
    mesh(sphere(0.052, 20, 12), joint, el);
    capsule(0.048, FORE - 0.06, body, el);
    const hd = group(el, [0, -FORE, 0]);
    mesh(rbox(0.075, 0.115, 0.1, 0.036), acc, hd, [0, -0.01, 0]);
    arms.push({ sh, el, hd, s });
  }
  const P = { root, hips, chest, neck, head, eyes, eyeMeshes, smiles, arms, legs, ball, antM };
  const rig = {
    state: 'idle', timer: 0, t: Math.random() * 10, walkSpeed: 0, walkPhase: 0, walkAmt: 0, blinkT: 2, blink: 0, wave: 0,
    set(s, dur = 0) { this.state = s; this.timer = dur; },
    lookAt() {},
    update(dt) {
      this.t += dt;
      if (this.timer > 0 && (this.timer -= dt) <= 0) this.state = 'idle';
      const joy = this.state === 'joy';
      const work = this.state === 'work';
      this.walkAmt = smooth(this.walkAmt, this.walkSpeed > 0.02 ? 1 : 0, 8, dt);
      this.walkPhase += dt * Math.min(this.walkSpeed, 1.5) / 0.22 * Math.PI;
      const sw = Math.sin(this.walkPhase) * 0.45 * this.walkAmt;
      legs.forEach((L, i) => {
        const a = i === 0 ? sw : -sw;
        L.hp.rotation.x = -a;
        L.kn.rotation.x = Math.max(0, Math.sin(this.walkPhase + (i ? Math.PI : 0))) * 0.6 * this.walkAmt;
        L.an.rotation.x = a * 0.4;
      });
      hips.position.y = HIP_Z - Math.abs(Math.sin(this.walkPhase)) * 0.015 * this.walkAmt;
      chest.rotation.set(0.04 * this.walkAmt, 0, Math.sin(this.walkPhase) * 0.03 * this.walkAmt + Math.sin(this.t * 1.2) * 0.012);
      neck.rotation.set(Math.sin(this.t * 0.8) * 0.03, Math.sin(this.t * 0.5) * 0.08, joy ? Math.sin(this.t * 6) * 0.12 : 0);
      // 腕：歩くと前後に。喜ぶと右手を振る
      this.wave = smooth(this.wave, joy ? 1 : 0, 6, dt);
      arms.forEach((A, i) => {
        const swing = (i === 0 ? -sw : sw) * 0.7;
        if (work) {
          // 両手を前へのばして、交互につかむ
          const ph = Math.sin(this.t * 8 + i * Math.PI);
          A.sh.rotation.set(-1.5 - ph * 0.25, 0, -A.s * 0.15);
          A.el.rotation.set(-0.3 + ph * 0.2, 0, 0);
        } else if (A.s > 0 && this.wave > 0.01) {
          A.sh.rotation.set(-0.3 * this.wave + swing * (1 - this.wave), 0, (2.3 + Math.sin(this.t * 9) * 0.35) * this.wave + 0.12);
          A.el.rotation.set(-0.4 * this.wave, 0, 0);
        } else {
          A.sh.rotation.set(swing, 0, -A.s * 0.12);
          A.el.rotation.set(-0.25 - Math.abs(swing) * 0.3, 0, 0);
        }
      });
      // 顔：まばたき、喜ぶと ∩∩
      this.blinkT -= dt;
      if (this.blinkT < 0) { this.blink = 1; this.blinkT = 2.5 + Math.random() * 3; }
      this.blink = Math.max(0, this.blink - dt * 8);
      const close = this.blink > 0 ? Math.sin(this.blink * Math.PI) : 0;
      eyeMeshes.forEach((e) => { e.visible = !joy; e.scale.y = Math.max(0.1, 1 - close); });
      smiles.forEach((s) => { s.visible = joy; });
      P.antM.emissiveIntensity = 2.5 + Math.sin(this.t * 4) * 1.2;
    },
  };
  return { P, rig, height: 1.5, width: 0.7, headY: 1.62, loco: 'walk' };
}
