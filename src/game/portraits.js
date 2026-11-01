// カード用の絵（ポートレート）。名簿の全キャラを、小さな別の WebGLRenderer で 1 枚ずつ描いて dataURL にする。
// 背景は透明（カードの色は CSS）。描き終えたら renderer を捨てる（GL の文脈を 1 つ返す）。
import * as THREE from 'three';
import { ROSTER } from './roster.js';
import { Character } from './models/index.js';
import { makeEnvironment } from './scene/env.js';

export async function makePortraits({ w = 320, h = 400 } = {}) {
  const out = {};
  let r;
  try {
    r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  } catch (e) {
    console.warn('[portraits] WebGL を作れませんでした', e);
    return out;
  }
  r.setPixelRatio(1);
  r.setSize(w, h, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.15;
  r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  // 環境マップは GL の文脈ごとに作る（本番の renderer で作ったものは、この renderer では使えない）
  const env = makeEnvironment(r);
  scene.environment = env;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.6));
  const key = new THREE.DirectionalLight(0xfff0dc, 2.6);
  key.position.set(1.5, 2.5, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 2.2);
  rim.position.set(-2.5, 1.5, -2);
  scene.add(rim);
  const cam = new THREE.PerspectiveCamera(26, w / h, 0.05, 50);
  for (const def of ROSTER) {
    const ch = new Character(def);
    scene.add(ch.root);
    if (ch.loco === 'holo') { ch.rig.reveal = 1.3; ch.root.scale.setScalar(0.5); }
    // 少し動かして、ポーズを落ち着かせる
    for (let i = 0; i < 40; i++) ch.update(1 / 60);
    ch.bubble.sprite.visible = false;
    ch.root.rotation.y = -0.38;
    // 大きさに合わせてカメラを引く（加算の光の筋・吹き出しは数えない）
    const box = new THREE.Box3();
    ch.root.updateMatrixWorld(true);
    ch.root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.isInstancedMesh) { o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); return; }
      if (o.material?.blending === THREE.AdditiveBlending) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
    });
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const fitH = size.y / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const fitW = size.x / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / cam.aspect;
    const dist = Math.max(fitH, fitW) * 1.22 + size.z / 2;
    cam.position.set(center.x + dist * 0.12, center.y + dist * 0.16, center.z + dist);
    cam.lookAt(center.x, center.y - size.y * 0.04, center.z);
    r.render(scene, cam);
    out[def.id] = r.domElement.toDataURL('image/png');
    ch.dispose();
    await new Promise((res) => setTimeout(res, 0));
  }
  env.dispose();
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
