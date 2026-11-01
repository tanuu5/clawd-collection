// バグ：光るピンクの虫（正典『ひとり多い』の debugger が網で追いかけるもの）。
// Clawd のホログラムの画面から飛び出して、部屋の中をふわふわ飛ぶ。チームにつかまると直されて（HP が減って）はじける。
import * as THREE from 'three';

// カメラ（ホームは z=1.25 あたり）の近くまで来ると画面をふさぐので、部屋の奥寄り（机の手前まで）に限る
const BOUNDS = { x0: -2.6, x1: 3.0, z0: 3.1, z1: 4.8, y0: 0.38, y1: 1.4 };
export const FIELD = BOUNDS;

let shared = null;
function parts() {
  if (shared) return shared;
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,120,190,0.9)'); r.addColorStop(0.35, 'rgba(255,90,170,0.35)'); r.addColorStop(1, 'rgba(255,90,170,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  shared = {
    body: new THREE.SphereGeometry(0.034, 16, 10),
    head: new THREE.SphereGeometry(0.022, 12, 8),
    wing: new THREE.CircleGeometry(0.045, 12).scale(1.25, 0.75, 1).translate(0.045, 0, 0),
    ant: new THREE.CylinderGeometry(0.0022, 0.0022, 0.045, 5).translate(0, 0.0225, 0),
    tip: new THREE.SphereGeometry(0.006, 6, 4),
    hit: new THREE.SphereGeometry(0.16, 8, 6),
    bodyMat: new THREE.MeshStandardMaterial({ color: 0x3a0a20, emissive: 0xff4fa0, emissiveIntensity: 3.2, roughness: 0.4 }),
    headMat: new THREE.MeshStandardMaterial({ color: 0x2a0816, emissive: 0xc8306f, emissiveIntensity: 1.6, roughness: 0.4 }),
    wingMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.9, 1.2), transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    hitMat: new THREE.MeshBasicMaterial({ visible: false }),
    glowMat: new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(1.1, 0.75, 0.95), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
  for (const g of Object.values(shared)) if (g.isBufferGeometry) g.userData.shared = true;
  return shared;
}

const rand = (a, b) => a + Math.random() * (b - a);

export class Bug {
  constructor(from, hpMax, reward) {
    const S = parts();
    this.hpMax = hpMax;
    this.hp = hpMax;
    this.reward = reward;
    this.state = 'spawn';     // spawn → fly → caught → dead
    this.t = 0;
    this.phase = Math.random() * 10;
    this.pos = from.clone();
    this.target = new THREE.Vector3();
    this.pickTarget();
    // 画面から飛び出して、部屋のどこか（行き先）へ向かう。机のまわりで捕まって固まらないように
    this.vel = this.target.clone().sub(this.pos);
    this.vel.multiplyScalar(1.6 / Math.max(0.01, this.vel.length()));
    this.vel.y = Math.max(this.vel.y, 0) + 0.35;
    this.catchers = 0;        // 向かってきている人数
    this.hold = null;         // つかまえた位置（毎フレーム、つかまえた人が渡す）
    this.flash = 0;

    const g = (this.group = new THREE.Group());
    g.name = 'bug';
    this.body = new THREE.Group();
    g.add(this.body);
    const body = new THREE.Mesh(S.body, S.bodyMat);
    body.scale.set(1, 0.85, 1.35);
    const head = new THREE.Mesh(S.head, S.headMat);
    head.position.set(0, 0.006, 0.05);
    this.body.add(body, head);
    this.wings = [-1, 1].map((s) => {
      const w = new THREE.Mesh(S.wing, S.wingMat);
      w.position.set(0, 0.022, -0.005);
      w.rotation.set(-Math.PI / 2, 0, s < 0 ? Math.PI : 0);
      w.userData.s = s;
      w.renderOrder = 7;
      this.body.add(w);
      return w;
    });
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(S.ant, S.headMat);
      a.position.set(s * 0.01, 0.018, 0.06);
      a.rotation.set(0.9, 0, -s * 0.35);
      const tip = new THREE.Mesh(S.tip, S.bodyMat);
      tip.position.y = 0.045;
      a.add(tip);
      this.body.add(a);
    }
    this.glow = new THREE.Sprite(S.glowMat);
    this.glow.scale.setScalar(0.22);
    this.glow.renderOrder = 6;
    g.add(this.glow);
    // タップしやすい、見えない当たり
    this.hit = new THREE.Mesh(S.hit, S.hitMat);
    this.hit.userData.bug = this;
    g.add(this.hit);
    // 直している進み具合の輪
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x7fffb0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.ringGeo = new THREE.RingGeometry(0.085, 0.105, 40, 1); // 進み具合で描く範囲を変えるので、1 匹ずつ持つ
    this.ring = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.ring.renderOrder = 8;
    this.ring.visible = false;
    g.add(this.ring);
    g.position.copy(this.pos);
    g.scale.setScalar(0.01);
  }

  pickTarget() {
    const B = BOUNDS;
    this.target.set(rand(B.x0, B.x1), rand(B.y0, B.y1), rand(B.z0, B.z1));
    this.retarget = rand(1.5, 3.5);
  }

  get catchable() { return this.state === 'fly' || this.state === 'caught'; }

  /** 直す（HP を減らす）。0 になったら true */
  damage(n) {
    if (this.state === 'dead') return false;
    this.hp = Math.max(0, this.hp - n);
    this.flash = 1;
    if (this.hp <= 0) { this.state = 'dead'; return true; }
    return false;
  }

  update(dt, camera) {
    this.t += dt;
    const g = this.group;
    const sc = Math.min(1, this.t / 0.35);
    g.scale.setScalar(Math.max(0.01, sc));
    // 羽ばたき
    const flap = Math.sin(this.t * 48 + this.phase) * 0.7;
    for (const w of this.wings) w.rotation.z = (w.userData.s < 0 ? Math.PI : 0) + w.userData.s * (0.3 + flap);
    if (this.state === 'spawn') {
      // 画面から飛び出して、行き先へ（この間は捕まらない）
      const to = this.target.clone().sub(this.pos);
      const dist = to.length();
      to.multiplyScalar(1.6 / Math.max(0.01, dist));
      this.vel.lerp(to, 1 - Math.exp(-dt * 1.6));
      this.pos.addScaledVector(this.vel, dt);
      if (this.t > 1.2 || dist < 0.3) { this.state = 'fly'; this.pickTarget(); }
    } else if (this.state === 'fly') {
      this.retarget -= dt;
      const to = this.target.clone().sub(this.pos);
      if (to.length() < 0.25 || this.retarget <= 0) this.pickTarget();
      to.normalize().multiplyScalar(0.55);
      this.vel.lerp(to, 1 - Math.exp(-dt * 2.2));
      this.pos.addScaledVector(this.vel, dt);
    } else if (this.state === 'caught' && this.hold) {
      // つかまえた人の前へ引き寄せられて、じたばた
      this.pos.lerp(this.hold, 1 - Math.exp(-dt * 6));
      this.vel.set(0, 0, 0);
    }
    const B = BOUNDS;
    this.pos.x = Math.max(B.x0 - 0.5, Math.min(B.x1 + 0.5, this.pos.x));
    this.pos.y = Math.max(0.12, Math.min(2.2, this.pos.y));
    const bob = Math.sin(this.t * 3 + this.phase) * 0.03;
    g.position.set(this.pos.x, this.pos.y + bob, this.pos.z);
    // 向き：進む方へ（つかまっているときはじたばた）
    if (this.state === 'caught') this.body.rotation.set(Math.sin(this.t * 30) * 0.3, this.body.rotation.y + dt * 6, Math.sin(this.t * 23) * 0.3);
    else if (this.vel.lengthSq() > 1e-4) this.body.rotation.set(0, Math.atan2(this.vel.x, this.vel.z), 0);
    // 輪：つかまっているとき、直した割合
    const k = 1 - this.hp / this.hpMax;
    this.ring.visible = this.state === 'caught' || this.flash > 0.01;
    if (this.ring.visible) {
      this.ring.geometry.setDrawRange(0, Math.max(6, Math.round(k * 40) * 6));
      this.ringMat.color.setRGB(1 - k * 0.6 + 0.2, 0.6 + k * 0.6, 0.7);
      if (camera) this.ring.quaternion.copy(camera.quaternion);
    }
    this.flash = Math.max(0, this.flash - dt * 4);
    this.glow.scale.setScalar(0.22 + this.flash * 0.2 + Math.sin(this.t * 6 + this.phase) * 0.025);
  }

  dispose() {
    this.group.removeFromParent();
    this.ringMat.dispose();
    this.ringGeo.dispose();
  }
}
