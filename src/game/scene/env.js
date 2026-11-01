// 映り込み用の環境マップ。夜の 62F に合わせて、暗い部屋に光る板を数枚置いた場面から作る
// （ステンレスの扉・Clawd の半つやに、暖色のダウンライト・水色の間接照明・窓の街の青が映る）。
import * as THREE from 'three';

export function makeEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: 0x0d0f17, side: THREE.BackSide }));
  room.position.y = 3;
  s.add(room);
  const panel = (w, h, hex, k, pos, look = [0, 1.2, 0]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(look[0], look[1], look[2]);
    s.add(m);
  };
  panel(10, 0.25, 0x8fe6ff, 2.2, [0, 6.6, -9]);     // 間接照明の帯
  panel(1.6, 1.6, 0xffd9b0, 9, [0.5, 6.9, 2]);      // ダウンライト
  panel(9, 4.5, 0x5a6cc8, 1.0, [-9.8, 2.5, 1]);     // 窓の外の街
  panel(4, 2, 0xffb070, 1.4, [9.5, 2.0, 3]);        // 右の暖かい反射
  panel(6, 1.2, 0xffc890, 0.8, [-4, 5, 8]);         // 背中側の明かり
  panel(16, 5, 0x9097a6, 0.55, [0, 2.4, 9.6]);      // 背中側の壁（ステンレスの扉に、ぼんやり明るく映る）
  panel(10, 0.4, 0xfff0e0, 1.6, [0, 4.8, 9.4]);     // 背中側の天井の帯
  const env = pmrem.fromScene(s, 0.035).texture;
  pmrem.dispose();
  return env;
}
