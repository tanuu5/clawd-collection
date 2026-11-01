// 光の粒・紙ふぶき・床に広がる輪。演出（director）が呼ぶ。全部ゲームの時計で動く（撮影でも同じ絵になる）。
import * as THREE from 'three';

function spriteTex(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (kind === 'star') {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.85)'); r.addColorStop(0.45, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(31, 2, 2, 60); g.fillRect(2, 31, 60, 2);
  } else {
    g.fillStyle = '#fff'; g.fillRect(14, 22, 36, 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aRot;
  attribute vec3 aColor;
  varying float vAlpha;
  varying float vRot;
  varying vec3 vColor;
  uniform float uScale;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float d = max(-mv.z, 0.05);
    gl_PointSize = aSize * uScale / d;
    vAlpha = aAlpha;
    vRot = aRot;
    vColor = aColor;
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying float vRot;
  varying vec3 vColor;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float cs = cos(vRot), sn = sin(vRot);
    p = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y) + 0.5;
    vec4 t = texture2D(uMap, p);
    float a = t.a * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * t.rgb * a, a);
  }`;

class Particles {
  constructor(n, kind, additive) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.rot = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.life = new Float32Array(n);
    this.age = new Float32Array(n);
    this.base = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aRot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uMap: { value: spriteTex(kind) }, uScale: { value: 300 } },
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      premultipliedAlpha: true,
    });
    if (!additive) this.mat.blending = THREE.CustomBlending, this.mat.blendSrc = THREE.OneFactor, this.mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  emit(p, v, color, size, life, grav = 0, spin = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set(color, i * 3);
    this.base[i] = size;
    this.life[i] = life;
    this.age[i] = 0;
    this.grav[i] = grav;
    this.spin[i] = spin;
    this.rot[i] = Math.random() * 6.28;
  }

  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; this.size[i] = 0; continue; }
      this.age[i] += dt;
      const k = this.age[i] / this.life[i];
      if (k >= 1) { this.life[i] = 0; this.alpha[i] = 0; this.size[i] = 0; continue; }
      const j = i * 3;
      const drag = Math.exp(-dt * 1.6);
      this.vel[j] *= drag; this.vel[j + 2] *= drag;
      this.vel[j + 1] = this.vel[j + 1] * drag - this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.rot[i] += this.spin[i] * dt;
      this.alpha[i] = Math.min(1, k * 8) * (1 - k * k);
      this.size[i] = this.base[i] * (0.6 + 0.4 * Math.sin(Math.min(1, k * 3) * Math.PI * 0.5));
    }
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha', 'aRot']) this.geo.attributes[name].needsUpdate = true;
  }

  clear() { this.life.fill(0); this.alpha.fill(0); this.size.fill(0); }
}

export class Fx {
  constructor(scene) {
    this.sparks = new Particles(700, 'star', true);
    this.confetti = new Particles(400, 'quad', false);
    scene.add(this.sparks.points, this.confetti.points);
    // 床に広がる輪
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 80, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.7, 'rgba(255,255,255,0.9)'); r.addColorStop(0.85, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    this.rings = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 3;
      scene.add(m);
      this.rings.push({ m, age: 0, life: 0, size: 1 });
    }
    this._v = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }

  setPixelScale(h) { this.sparks.mat.uniforms.uScale.value = h * 0.45; this.confetti.mat.uniforms.uScale.value = h * 0.45; }

  /** 光の粒をはじけさせる。color は [r,g,b]（1 を超えると光る） */
  burst(pos, color, { count = 60, speed = 2.2, size = 0.09, life = 1.2, up = 0.6, grav = 0.6 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.3 + Math.random() * 0.7);
      this._v.set(Math.sin(b) * Math.cos(a) * s, Math.abs(Math.cos(b)) * s * up + 0.3, Math.sin(b) * Math.sin(a) * s);
      this._p.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2));
      const k = 0.7 + Math.random() * 0.6;
      this.sparks.emit(this._p, this._v, [color[0] * k, color[1] * k, color[2] * k], size * (0.5 + Math.random()), life * (0.6 + Math.random() * 0.6), grav);
    }
  }

  /** 立ちのぼる光（昇るきらめき） */
  rise(pos, color, { count = 20, spread = 0.4, size = 0.06, life = 1.6 } = {}) {
    for (let i = 0; i < count; i++) {
      this._p.set(pos.x + (Math.random() - 0.5) * spread, pos.y + Math.random() * 0.2, pos.z + (Math.random() - 0.5) * spread * 0.6);
      this._v.set((Math.random() - 0.5) * 0.15, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.15);
      this.sparks.emit(this._p, this._v, color, size * (0.5 + Math.random()), life * (0.6 + Math.random() * 0.8), -0.1);
    }
  }

  /** 紙ふぶき（★5） */
  confettiRain(center, { count = 160, width = 3, height = 2.6 } = {}) {
    const cols = [[0.85, 0.47, 0.34], [0.95, 0.78, 0.35], [1, 1, 1], [0.42, 0.72, 0.88], [0.66, 0.55, 1.0]];
    for (let i = 0; i < count; i++) {
      this._p.set(center.x + (Math.random() - 0.5) * width, center.y + height + Math.random() * 0.6, center.z + (Math.random() - 0.5) * width * 0.5);
      this._v.set((Math.random() - 0.5) * 0.6, -0.2 - Math.random() * 0.6, (Math.random() - 0.5) * 0.4);
      this.confetti.emit(this._p, this._v, cols[i % cols.length], 0.05 + Math.random() * 0.04, 2.6 + Math.random() * 1.6, 0.25, (Math.random() - 0.5) * 12);
    }
  }

  /** 床に広がる輪 */
  ring(pos, color, { size = 3, life = 0.9 } = {}) {
    const r = this.rings.find((x) => x.life <= 0) || this.rings[0];
    r.m.position.set(pos.x, 0.01, pos.z);
    r.m.material.color.setRGB(color[0], color[1], color[2]);
    r.age = 0; r.life = life; r.size = size;
    r.m.visible = true;
  }

  update(dt) {
    this.sparks.update(dt);
    this.confetti.update(dt);
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.age += dt;
      const k = r.age / r.life;
      if (k >= 1) { r.life = 0; r.m.visible = false; continue; }
      const s = 0.2 + (1 - Math.pow(1 - k, 3)) * r.size;
      r.m.scale.set(s, s, 1);
      r.m.material.opacity = (1 - k) * 0.9;
    }
  }

  clear() {
    this.sparks.clear();
    this.confetti.clear();
    for (const r of this.rings) { r.life = 0; r.m.visible = false; }
  }
}
