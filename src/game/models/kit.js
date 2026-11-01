// 模型の小道具：形の使い回し（同じ寸法の形は 1 つだけ作る）と、キャラクター用の材質。
//
// キャラクターの材質には「シルエット」の値（uSil 0〜1）を入れてある。1 にすると本体は暗くなり、縁だけがレア度の色に光る
// （扉が開いた直後の逆光の姿 → 光がおさまると本当の色、の演出）。値はキャラクターごとに 1 つ（sil）で、その材質すべてが見る。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const geoCache = new Map();
const cached = (key, make) => {
  let g = geoCache.get(key);
  if (!g) { g = make(); g.userData.shared = true; geoCache.set(key, g); }
  return g;
};

/** 角の丸い箱（寸法ごとに使い回す） */
export function rbox(w, h, d, r = 0.01, seg = 2) {
  const rr = Math.max(0.0005, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  return cached(`rb:${w.toFixed(4)}:${h.toFixed(4)}:${d.toFixed(4)}:${rr.toFixed(4)}:${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, rr));
}
export function box(w, h, d) { return cached(`b:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d)); }
export function cyl(rt, rb, h, seg = 24, open = false) {
  return cached(`c:${rt}:${rb}:${h}:${seg}:${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
}
export function sphere(r, ws = 24, hs = 16) { return cached(`s:${r}:${ws}:${hs}`, () => new THREE.SphereGeometry(r, ws, hs)); }
export function torus(R, r, rs = 8, ts = 32, arc = Math.PI * 2) {
  return cached(`t:${R}:${r}:${rs}:${ts}:${arc}`, () => new THREE.TorusGeometry(R, r, rs, ts, arc));
}
export function cone(r, h, seg = 24, open = false) { return cached(`k:${r}:${h}:${seg}:${open}`, () => new THREE.ConeGeometry(r, h, seg, 1, open)); }

/** キャラクター 1 体ぶんのシルエットの値。材質はこれを共有する */
export function makeSil() {
  return { amount: { value: 0 }, color: { value: new THREE.Color(1, 0.7, 0.3) }, base: { value: new THREE.Color(0.012, 0.013, 0.02) } };
}

const SIL_HEAD = /* glsl */ `
uniform float uSil;
uniform vec3 uSilColor;
uniform vec3 uSilBase;`;
const SIL_BODY = /* glsl */ `
{
  // 逆光のシルエット：本体は暗く、縁（視線とほぼ直角の面）だけ光る。NaN を出さないよう長さ 0 を避ける
  vec3 sn = normal;
  float snl = length(sn);
  sn = snl > 1e-5 ? sn / snl : vec3(0.0, 0.0, 1.0);
  vec3 sv = vViewPosition;
  float svl = length(sv);
  sv = svl > 1e-5 ? sv / svl : vec3(0.0, 0.0, 1.0);
  float ndv = clamp(dot(sn, sv), 0.0, 1.0);
  float rimF = pow(max(1.0 - ndv, 0.0), 2.2);
  vec3 silCol = uSilBase + uSilColor * rimF * 3.0;
  outgoingLight = mix(outgoingLight, silCol, clamp(uSil, 0.0, 1.0));
}
#include <opaque_fragment>`;

function inject(mat, sil) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSil = sil.amount;
    shader.uniforms.uSilColor = sil.color;
    shader.uniforms.uSilBase = sil.base;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>' + SIL_HEAD)
      .replace('#include <opaque_fragment>', SIL_BODY);
  };
  mat.customProgramCacheKey = () => 'clawd-sil';
  return mat;
}

/**
 * キャラクターの材質を作る係。作った材質を覚えておき、片づけるときにまとめて捨てる。
 *   const M = new MatKit(sil);  M.std({ color: 0xc67d5f, roughness: 0.6 })
 */
export class MatKit {
  constructor(sil) {
    this.sil = sil;
    this.list = [];
    this.byKey = new Map();
  }
  /** 同じ指定なら同じ材質を返す（1 体の中で使い回す） */
  std(p, key = null) {
    const k = key || JSON.stringify(p, (_, v) => (v && v.isColor ? '#' + v.getHexString() : v && v.isTexture ? v.uuid : v));
    let m = this.byKey.get(k);
    if (m) return m;
    m = inject(new THREE.MeshStandardMaterial(p), this.sil);
    this.list.push(m);
    this.byKey.set(k, m);
    return m;
  }
  phys(p) {
    const m = inject(new THREE.MeshPhysicalMaterial(p), this.sil);
    this.list.push(m);
    return m;
  }
  /** シルエットの影響を受けない材質（ホログラムなど）も、片づけの対象として覚える */
  keep(m) { this.list.push(m); return m; }
  dispose() {
    for (const m of this.list) { m.map?.userData?.owned && m.map.dispose(); m.dispose(); }
    this.list.length = 0;
    this.byKey.clear();
  }
}

/** メッシュを作って親に付ける（位置・回転・拡大つき） */
export function mesh(geo, mat, parent, pos = null, rot = null, scale = null, name = '') {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2], rot[3] || 'XYZ');
  if (scale) typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent?.add(m);
  return m;
}

export function group(parent, pos = null, name = '') {
  const g = new THREE.Group();
  if (name) g.name = name;
  if (pos) g.position.set(pos[0], pos[1], pos[2]);
  parent?.add(g);
  return g;
}

/** canvas で描いた絵をテクスチャにする（片づけのときに捨てる印つき） */
export function canvasTex(w, h, draw, { srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.owned = true;
  return t;
}

export const smooth = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const ease = {
  inOut: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
  out: (k) => 1 - Math.pow(1 - k, 3),
  in: (k) => k * k * k,
  outBack: (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
  outElastic: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};
