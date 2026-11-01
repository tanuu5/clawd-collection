// カメラの台：位置・注視点・画角をなめらかに動かす（ゲームの時計で）。手持ちの揺れ・衝撃の揺れ、
// 画面の UI に合わせて主役を左や上へずらす（setViewOffset。カメラの向きは変えずに、写る窓だけをずらす）。
import * as THREE from 'three';
import { ease as E } from './models/kit.js';

export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.pos = new THREE.Vector3(0, 1.2, 4);
    this.target = new THREE.Vector3(0, 1, 0);
    this.fov = 40;
    this.tw = null;
    this.t = 0;
    this.shake = 0;
    this.hand = 1;        // 手持ちの揺れの量
    this.frame = { x: 0.5, y: 0.5 };     // 主役を置く画面の位置（0〜1、左上が 0）
    this.frameWant = { x: 0.5, y: 0.5 };
    this.minAspect = 1.0;  // これより縦長の画面では画角を広げる
    this.w = innerWidth;
    this.h = innerHeight;
    this._p = new THREE.Vector3();
    this._t = new THREE.Vector3();
  }

  set(pos, target, fov = this.fov) {
    this.tw = null;
    this.pos.copy(pos);
    this.target.copy(target);
    this.fov = fov;
  }

  /** dur 秒で移る。ease は kit.js の ease の名前 */
  to(pos, target, fov = this.fov, dur = 1, easeName = 'inOut') {
    this.tw = { p0: this.pos.clone(), t0: this.target.clone(), f0: this.fov, p1: pos.clone(), t1: target.clone(), f1: fov, dur: Math.max(1e-3, dur), k: 0, e: E[easeName] || E.inOut };
  }

  get moving() { return !!this.tw; }

  kick(amount = 1) { this.shake = Math.max(this.shake, amount); }

  resize(w, h) { this.w = w; this.h = h; }

  update(dt) {
    this.t += dt;
    if (this.tw) {
      const tw = this.tw;
      tw.k = Math.min(1, tw.k + dt / tw.dur);
      const k = tw.e(tw.k);
      this.pos.lerpVectors(tw.p0, tw.p1, k);
      this.target.lerpVectors(tw.t0, tw.t1, k);
      this.fov = tw.f0 + (tw.f1 - tw.f0) * k;
      if (tw.k >= 1) this.tw = null;
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const s = this.shake * this.shake * 0.04;
    const h = this.hand * 0.006;
    const t = this.t;
    this._p.copy(this.pos);
    this._p.x += Math.sin(t * 0.9) * h + Math.sin(t * 37) * s;
    this._p.y += Math.sin(t * 1.3 + 1) * h * 0.7 + Math.sin(t * 41 + 2) * s;
    this._t.copy(this.target);
    this._t.x += Math.sin(t * 0.7 + 2) * h * 0.5;
    this.cam.position.copy(this._p);
    this.cam.lookAt(this._t);
    // 主役の置き場所（UI がある側を避ける）
    const f = 1 - Math.exp(-dt * 5);
    this.frame.x += (this.frameWant.x - this.frame.x) * f;
    this.frame.y += (this.frameWant.y - this.frame.y) * f;
    this.applyView();
  }

  applyView() {
    const W = this.w, H = this.h;
    const cx = this.frame.x, cy = this.frame.y;
    const sx = 1 + Math.abs(1 - 2 * cx), sy = 1 + Math.abs(1 - 2 * cy);
    const fullW = W * sx, fullH = H * sy;
    const ox = cx < 0.5 ? W * (1 - 2 * cx) : 0;
    const oy = cy < 0.5 ? H * (1 - 2 * cy) : 0;
    const cam = this.cam;
    cam.aspect = fullW / fullH;
    // 縦長の画面では、横の見える幅が minAspect のときと同じになるまで画角を広げる（スマホ縦でも主役が切れない）
    let tanBase = Math.tan(THREE.MathUtils.degToRad(this.fov) / 2);
    const aspect = W / Math.max(1, H);
    if (aspect < this.minAspect) tanBase *= this.minAspect / aspect;
    // 縦に広げたぶん、見える範囲が狭くならないよう画角を足す
    const tanH = tanBase * sy;
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanH));
    if (sx > 1.001 || sy > 1.001) cam.setViewOffset(fullW, fullH, ox, oy, W, H);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }
}
