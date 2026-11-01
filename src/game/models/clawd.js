// Clawd（オレンジのカニ）の模型と動き。立ち姿版。
//
// 形は clawd-mascot スキルの SVG（150×110）をそのまま 3D にしたもの。1px = 0.007m（「アニメ・ドラマ」の世界観と同じ）。
//   胴 86×66、腕 24×22（肩＝胴の側面の内側が回転軸）、脚 11×22 が 4 本（外側の 2 本の外端が胴の側面にそろう）、目 13×13。
// 前は +Z（目のある面）。root は足元の中心、hips は胴の底の中心。haiku（ちび）は root を 0.62 倍にする。
// 元にしたのは Flow Desk の clawd.js（座っている版）。腕の向きの約束も同じ：raise ＋ で腕の先が上がる、fwd ＋ で前へ回る。
import * as THREE from 'three';
import { rbox, mesh, group, smooth } from './kit.js';
import { addProps } from './props.js';

export const PX = 0.007;
export const C = {
  BODY_W: 86 * PX, BODY_H: 66 * PX, BODY_D: 0.4,
  ARM_W: 24 * PX, ARM_H: 22 * PX, ARM_D: 0.15,
  LEG_W: 11 * PX, LEG_H: 22 * PX, LEG_D: 0.085,
  EYE: 13 * PX,
  COLOR: 0xc67d5f,
  MINI: 0.62,
};

/** Clawd を組む。look は roster の着せかえ（phones, helmet, …）。戻り値は部品の辞書 */
export function buildClawd(M, look = {}) {
  const root = new THREE.Group();
  root.name = 'clawd';
  const bodyMat = M.std({ color: C.COLOR, roughness: 0.55, metalness: 0, envMapIntensity: 0.6 }, 'clawdBody');
  const eyeMat = M.std({ color: 0x121212, roughness: 0.5, metalness: 0, envMapIntensity: 0.3 }, 'clawdEye');

  const scaler = group(root, null, 'scaler');
  if (look.mini) scaler.scale.setScalar(C.MINI);
  const hips = group(scaler, [0, C.LEG_H, 0], 'hips');
  const body = mesh(rbox(C.BODY_W, C.BODY_H, C.BODY_D, 0.02, 3), bodyMat, hips, [0, C.BODY_H / 2, 0], null, null, 'body');

  // 目（SVG の y=22〜35 → 胴の上端から 14〜27px 下）
  const eyes = group(hips, [0, C.BODY_H - 20.5 * PX, C.BODY_D / 2 + 0.003], 'eyes');
  const eyeGeo = rbox(C.EYE, C.EYE, 0.014, 0.003);
  const eyeL = mesh(eyeGeo, eyeMat, eyes, [-19 * PX, 0, 0], null, null, 'eyeL');
  const eyeR = mesh(eyeGeo, eyeMat, eyes, [19 * PX, 0, 0], null, null, 'eyeR');

  // 腕：回転軸は肩（SVG の x=36 / x=114、y=46）
  const armGeo = rbox(C.ARM_W, C.ARM_H, C.ARM_D, 0.014);
  const mkArm = (side) => {
    const pivot = group(hips, [side * 39 * PX, (74 - 46) * PX, 0], side < 0 ? 'armL' : 'armR');
    mesh(armGeo, bodyMat, pivot, [side * C.ARM_W / 2, 0, 0], null, null, pivot.name + 'Block');
    // 手の先（持ち物を付ける所）
    const hand = group(pivot, [side * (C.ARM_W - 0.012), 0, 0], pivot.name + 'Hand');
    pivot.userData.hand = hand;
    return pivot;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // 脚：上端が回転軸。x の中心は SVG の 37.5 / 58.5 / 91.5 / 112.5
  const legGeo = rbox(C.LEG_W, C.LEG_H, C.LEG_D, 0.01);
  const legs = [-37.5, -16.5, 16.5, 37.5].map((x, i) => {
    const pivot = group(hips, [x * PX, 0, 0], 'leg' + i);
    mesh(legGeo, bodyMat, pivot, [0, -C.LEG_H / 2, 0], null, null, 'leg' + i + 'Block');
    return pivot;
  });

  const P = { root, scaler, hips, body, eyes, eyeL, eyeR, armL, armR, legs, bodyMat, eyeMat, look };
  P.props = addProps(M, P, look);
  return P;
}

/** raise：＋で腕の先が上がる。fwd：＋で腕が体の前へ回る。 */
function setArm(pivot, side, raise, fwd) {
  pivot.rotation.set(0, -side * fwd, side * raise, 'YZX');
}

// 立ち姿のポーズ。armL / armR：[raise, fwd]。lean：前かがみ（＋で前）。eye：目の開き
const POSES = {
  idle: { armL: [-0.16, 0.12], armR: [-0.16, 0.12], lean: 0, eye: 1 },
  joy: { armL: [0.82, 0.16], armR: [0.82, 0.16], lean: -0.06, eye: 0.35 },
  wave: { armL: [-0.16, 0.12], armR: [1.0, 0.3], lean: -0.02, eye: 1 },
  press: { armL: [-0.1, 0.1], armR: [0.32, 1.25], lean: 0.08, eye: 1 },
  surprise: { armL: [0.5, 0.05], armR: [0.5, 0.05], lean: -0.1, eye: 1.25 },
  bow: { armL: [-0.3, 0.2], armR: [-0.3, 0.2], lean: 0.32, eye: 0.3 },
  sweat: { armL: [-0.05, 0.6], armR: [-0.05, 0.6], lean: 0.12, eye: 0.85 },
  // バグ取り：腕を前に上げて、左右交互にぱたぱた
  work: { armL: [0.45, 0.95], armR: [0.45, 0.95], lean: 0.1, eye: 1 },
  // 机でタイピング（座っているとき。Flow Desk の type と同じ）
  type: { armL: [-0.13, 1.2], armR: [-0.13, 1.2], lean: 0.07, eye: 1 },
  // 休憩：うたた寝・伸び・窓の外を眺める
  nap: { armL: [-0.38, 0.15], armR: [-0.38, 0.15], lean: 0.16, eye: 0.06 },
  stretch: { armL: [1.15, 0.05], armR: [1.15, 0.05], lean: -0.16, eye: 0.15 },
  gaze: { armL: [-0.22, 0.2], armR: [-0.22, 0.2], lean: -0.06, eye: 1 },
};
const SEATED_POSES = { idle: 'type', joy: 'joy', wave: 'wave', surprise: 'surprise', work: 'type', stretch: 'stretch', nap: 'nap' };

/**
 * Clawd の動き。毎フレーム update(dt)。
 *   rig.set('joy', 2)     そのポーズを 2 秒（0 ならずっと）
 *   rig.walkSpeed = 0.6   歩く速さ（m/s。根の位置は動かす側が進める）
 *   rig.lookAt(v3|null)   目線（ワールド座標）
 */
export class ClawdRig {
  constructor(P, holdPose = null) {
    this.P = P;
    this.base = holdPose ? { ...POSES.idle, ...holdPose } : POSES.idle;
    this.state = 'idle';
    this.timer = 0;
    this.cur = { armL: [...this.base.armL], armR: [...this.base.armR], lean: 0, eye: 1 };
    this.t = Math.random() * 10;
    this.walkSpeed = 0;
    this.walkPhase = 0;
    this.walkAmt = 0;
    this.blinkT = 1 + Math.random() * 2;
    this.blink = 0;
    this.look = new THREE.Vector2();
    this.lookTarget = new THREE.Vector2();
    this.lookAtPos = null;
    this.lookHold = 0;
    this.jump = 0;
    this.groove = 0;     // 音楽に合わせて揺れる量（0〜1）
    this.beat = 0;
    this.seated = false; // 机の椅子に座る（root を座面の高さに置く）。脚は前へ、ふだんはタイピング
    this.seatK = 0;
    this.taps = [0, 0];
    this.nextTap = 0;
    this.burst = 0;
    this._v = new THREE.Vector3();
    this._m = new THREE.Matrix4();
  }

  set(state, dur = 0) {
    this.state = state;
    this.timer = dur;
    if (state === 'joy' || state === 'surprise') this.jump = 1;
  }

  lookAt(pos) { this.lookAtPos = pos ? pos.clone() : null; }

  update(dt) {
    const P = this.P;
    this.t += dt;
    if (this.timer > 0 && (this.timer -= dt) <= 0) this.state = 'idle';
    const st = this.seated ? SEATED_POSES[this.state] || this.state : this.state;
    const target = st === 'idle' ? this.base : { ...this.base, ...POSES[st] };
    this.seatK = smooth(this.seatK, this.seated ? 1 : 0, 12, dt);
    const rate = this.state === 'joy' || this.state === 'surprise' ? 10 : 7;
    const c = this.cur;
    for (const k of ['armL', 'armR']) { c[k][0] = smooth(c[k][0], target[k][0], rate, dt); c[k][1] = smooth(c[k][1], target[k][1], rate, dt); }
    c.lean = smooth(c.lean, target.lean, rate, dt);
    c.eye = smooth(c.eye, target.eye, 12, dt);

    // 歩き：2 組の脚を交互に（0 と 2、1 と 3）
    this.walkAmt = smooth(this.walkAmt, this.walkSpeed > 0.02 ? 1 : 0, 10, dt);
    this.walkPhase += dt * Math.min(this.walkSpeed, 1.6) / 0.16 * Math.PI;
    const sw = Math.sin(this.walkPhase) * 0.5 * this.walkAmt;
    // 座ると脚を前へ投げ出す（Flow Desk の座り方：脚の付け根を胴の前の下へ寄せる）
    const sk = this.seatK;
    P.legs.forEach((leg, i) => {
      leg.rotation.x = (i % 2 === 0 ? sw : -sw) * (1 - sk) - Math.PI / 2 * 0.72 * sk;
      leg.position.y = C.LEG_D / 2 * sk;
      leg.position.z = (C.BODY_D / 2 - C.LEG_D / 2 - 0.01) * sk;
    });
    const bob = Math.abs(Math.cos(this.walkPhase)) * 0.012 * this.walkAmt;

    // ジャンプ（喜ぶ・驚く）
    this.jump = Math.max(0, this.jump - dt * 1.5);
    const jumpY = this.jump > 0 ? Math.pow(Math.sin((1 - this.jump) * Math.PI * 2), 2) * 0.06 * this.jump : 0;
    // 息と揺れ
    const breathe = Math.sin(this.t * 2.1) * 0.006;
    const sway = Math.sin(this.beat * Math.PI) * 0.03 * this.groove + Math.sin(this.walkPhase) * 0.04 * this.walkAmt;
    P.hips.position.y = C.LEG_H * (1 - sk) + bob + jumpY * (1 - sk);
    P.hips.rotation.set(c.lean + (this.state === 'joy' ? Math.sin(this.t * 12) * 0.03 : 0), 0, sway, 'YXZ');
    P.body.scale.set(1 - breathe * 0.4, 1 + breathe, 1);

    let rL = c.armL[0], rR = c.armR[0];
    if (this.state === 'joy') { rL += Math.sin(this.t * 13) * 0.1; rR += Math.sin(this.t * 13 + 1) * 0.1; }
    if (this.state === 'wave') rR += Math.sin(this.t * 10) * 0.3;
    if (this.state === 'sweat') { rL += Math.sin(this.t * 16) * 0.12; rR -= Math.sin(this.t * 16) * 0.12; }
    if (st === 'work') { rL += Math.sin(this.t * 17) * 0.38; rR -= Math.sin(this.t * 17) * 0.38; }
    // タイピング：ひと続き（4〜12 打）→ 小休止。左右の手を交互に下ろす
    if (st === 'type') {
      this.nextTap -= dt;
      if (this.nextTap <= 0) {
        if (this.burst <= 0) { this.burst = 4 + Math.floor(Math.random() * 9); this.nextTap = 0.25 + Math.random() * 0.7; }
        else { this.taps[Math.random() < 0.5 ? 0 : 1] = 1; this.burst--; this.nextTap = 0.07 + Math.random() * 0.06; }
      }
    }
    this.taps[0] = Math.max(0, this.taps[0] - dt * 9);
    this.taps[1] = Math.max(0, this.taps[1] - dt * 9);
    rL -= Math.sin(Math.min(1, this.taps[0]) * Math.PI) * 0.11;
    rR -= Math.sin(Math.min(1, this.taps[1]) * Math.PI) * 0.11;
    // 歩くときは腕を前後に
    const armSwing = Math.sin(this.walkPhase) * 0.25 * this.walkAmt;
    setArm(P.armL, -1, rL, c.armL[1] + armSwing);
    setArm(P.armR, 1, rR, c.armR[1] - armSwing);
    // 机に手が届くよう、座っているときは肩の軸を前へ
    P.armL.position.z = P.armR.position.z = 0.13 * sk;

    // まばたきと目線
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blink = 1; this.blinkT = 2.2 + Math.random() * 3.5; }
    this.blink = Math.max(0, this.blink - dt * 9);
    const close = this.blink > 0 ? Math.sin(this.blink * Math.PI) : 0;
    const open = Math.max(0.08, c.eye * (1 - close * 0.92));
    this.lookHold -= dt;
    if (this.lookAtPos) {
      // 見たい点を目の座標に直して、左右・上下のずれにする
      P.eyes.updateWorldMatrix(true, false);
      this._v.copy(this.lookAtPos).applyMatrix4(this._m.copy(P.eyes.matrixWorld).invert());
      if (this._v.z > 0.05) this.lookTarget.set(THREE.MathUtils.clamp(this._v.x / this._v.z, -1, 1), THREE.MathUtils.clamp(this._v.y / this._v.z, -1, 1));
      else this.lookTarget.set(Math.sign(this._v.x) || 0, 0);
    } else if (this.lookHold < 0) {
      this.lookHold = 0.8 + Math.random() * 2.4;
      this.lookTarget.set((Math.random() - 0.5) * 1.4, (Math.random() - 0.35) * 0.7);
    }
    this.look.x = smooth(this.look.x, this.lookTarget.x, 14, dt);
    this.look.y = smooth(this.look.y, this.lookTarget.y, 14, dt);
    const lx = this.look.x * 0.016, ly = this.look.y * 0.011;
    const big = c.eye > 1.05 ? c.eye : 1;
    P.eyeL.position.set(-19 * PX + lx, ly, 0);
    P.eyeR.position.set(19 * PX + lx, ly, 0);
    P.eyeL.scale.set(big, open, 1);
    P.eyeR.scale.set(big, open, 1);

    P.props.update?.(dt, this);
  }
}
