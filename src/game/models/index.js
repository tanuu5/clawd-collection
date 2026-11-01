// キャラクター 1 体（名簿の 1 行から組む）。種類ごとの模型と動きを、同じ形の操作で扱えるようにする。
//
//   const ch = new Character(BY_ID.plan);
//   scene.add(ch.root);  ch.update(dt)
//   ch.setSil(1, color)   逆光のシルエット（0 で本当の色）
//   ch.rig.set('joy', 2)  喜ぶ（種類ごとにできる範囲で）
//   ch.rig.walkSpeed = v  歩く・転がる・飛ぶ速さ（位置は動かす側が進める）
//   ch.bubble.show(true)  ホログラムの絵の吹き出し
//   ch.dispose()
import * as THREE from 'three';
import { MatKit, makeSil, canvasTex, smooth } from './kit.js';
import { buildClawd, ClawdRig, C as CLAWD } from './clawd.js';
import { buildVacuum, buildDrone, buildCourier } from './robots.js';
import { buildCone, buildTileBox, buildParentHolo } from './misc.js';

export class Character {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.kind = def.kind;
    this.sil = makeSil();
    this.M = new MatKit(this.sil);
    this.root = new THREE.Group();
    this.root.name = 'char:' + def.id;
    let built;
    if (def.kind === 'clawd') {
      const P = buildClawd(this.M, def.look);
      P.sil = this.sil;
      const s = def.look.mini ? CLAWD.MINI : 1;
      built = { P, rig: new ClawdRig(P, P.props.holdPose), height: 0.62 * s + (def.look.witch ? 0.3 : 0), width: 0.75 * s, headY: 0.62 * s + 0.2 + (def.look.witch ? 0.3 : 0), loco: 'walk' };
    } else if (def.kind === 'vacuum') built = buildVacuum(this.M);
    else if (def.kind === 'drone') built = buildDrone(this.M);
    else if (def.kind === 'courier') built = buildCourier(this.M);
    else if (def.kind === 'cone') built = buildCone(this.M);
    else if (def.kind === 'box') built = buildTileBox(this.M);
    else if (def.kind === 'holo') built = buildParentHolo(this.M);
    else throw new Error('知らない種類: ' + def.kind);
    Object.assign(this, built);
    this.root.add(this.P.root);
    // 小さな部品（目の光・絵の具・ほっぺ…）は影を落とさない（影の描画の回数を減らす）
    this.root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const sc = Math.max(o.scale.x, o.scale.y, o.scale.z);
      if (o.geometry.boundingSphere.radius * sc < 0.045) o.castShadow = false;
    });
    this.bubble = new Bubble(def.bubble);
    this.bubble.sprite.position.y = this.headY + 0.12;
    this.root.add(this.bubble.sprite);
  }

  setSil(v, color = null) {
    this.sil.amount.value = v;
    if (color) this.sil.color.value.setRGB(color[0], color[1], color[2]);
  }

  update(dt) {
    this.rig.update(dt);
    this.bubble.update(dt);
  }

  dispose() {
    this.root.removeFromParent();
    this.M.dispose();
    this.bubble.dispose();
    this.root.traverse((o) => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
  }
}

// ---------------------------------------------------------------- ホログラムの絵の吹き出し
// 正典：ロボットどうしは「ホログラムの絵の吹き出し」で話す。キャラはしゃべらず、これで反応する。
// 絵文字を描いてからシアン 1 色に塗りかえ、ホログラムらしくする（絵文字のない環境でも形の輪郭で出る）
const ICONS = {
  note: '♪', soda: '🍨', tiles: '42', pumpkin: '🎃', six: '6?', bug: '🐞', check: '✔', palette: '🎨', bump: '💥',
  camera: '📷', smile: '∩∩', light: '🔦', melon: '🥤', ten: '10', boo: '👻', dots: '…', question: '?',
  // 休憩とおしゃべり
  zz: 'Zz', coffee: '☕', night: '🌃', heart: '♥', excl: '!', n42: '42', star: '★',
};
const iconCache = new Map();

function bubbleTexture(key) {
  if (iconCache.has(key)) return iconCache.get(key);
  const glyph = ICONS[key] || '!';
  const tex = canvasTex(256, 256, (c, w, h) => {
    // 吹き出しの形
    const r = 34, x0 = 28, y0 = 22, bw = 200, bh = 168;
    c.beginPath();
    c.moveTo(x0 + r, y0); c.lineTo(x0 + bw - r, y0); c.quadraticCurveTo(x0 + bw, y0, x0 + bw, y0 + r);
    c.lineTo(x0 + bw, y0 + bh - r); c.quadraticCurveTo(x0 + bw, y0 + bh, x0 + bw - r, y0 + bh);
    c.lineTo(w / 2 + 22, y0 + bh); c.lineTo(w / 2, y0 + bh + 40); c.lineTo(w / 2 - 22, y0 + bh);
    c.lineTo(x0 + r, y0 + bh); c.quadraticCurveTo(x0, y0 + bh, x0, y0 + bh - r);
    c.lineTo(x0, y0 + r); c.quadraticCurveTo(x0, y0, x0 + r, y0); c.closePath();
    c.fillStyle = 'rgba(60,200,255,0.16)'; c.fill();
    c.lineWidth = 7; c.strokeStyle = 'rgba(140,235,255,0.95)'; c.stroke();
    // 走査線
    c.save(); c.clip();
    for (let y = 0; y < h; y += 6) { c.fillStyle = 'rgba(160,240,255,0.07)'; c.fillRect(0, y, w, 2); }
    c.restore();
    // 絵：別の canvas に描いてシアンに塗りかえる
    const ic = document.createElement('canvas');
    ic.width = ic.height = 160;
    const g = ic.getContext('2d');
    const isText = /^[0-9?…∩!♪✔Z♥★]/.test(glyph);
    g.font = isText ? `bold ${glyph.length > 1 ? 84 : 112}px system-ui, -apple-system, sans-serif` : '104px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.fillText(glyph, 80, 86);
    if (isText) {
      // 文字はそのままシアンに
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(150,240,255,0.92)';
      g.fillRect(0, 0, 160, 160);
    } else {
      // 絵文字は、明るさの濃淡を残して色だけシアンに（丸い絵が白い塊にならないように）。最後に元の形で切り抜く
      g.globalCompositeOperation = 'color';
      g.fillStyle = 'rgb(90,220,255)';
      g.fillRect(0, 0, 160, 160);
      g.globalCompositeOperation = 'destination-in';
      g.fillText(glyph, 80, 86);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 0.25;
      g.fillStyle = 'rgba(160,240,255,1)';
      g.globalCompositeOperation = 'source-atop';
      g.fillRect(0, 0, 160, 160);
    }
    c.drawImage(ic, w / 2 - 80, y0 + bh / 2 - 82);
  });
  iconCache.set(key, tex);
  return tex;
}

class Bubble {
  constructor(key) {
    this.key = key;
    this.mat = new THREE.SpriteMaterial({ map: bubbleTexture(key), transparent: true, depthWrite: false, opacity: 0, color: new THREE.Color(1.3, 1.3, 1.3) });
    this.sprite = new THREE.Sprite(this.mat);
    this.sprite.renderOrder = 6;
    this.sprite.center.set(0.5, 0.05);
    this.sprite.visible = false;
    this.on = false;
    this.k = 0;
    this.t = 0;
    this.size = 0.34;
    this.hold = 0;
  }
  /** hold 秒たったら自分で消える（ゲームの時間で数える。0 なら出したまま） */
  show(on, size = null, hold = 0) { this.on = on; this.hold = on ? hold : 0; if (size) this.size = size; }
  /** 絵を替えて出す（休憩・おしゃべり）。key を省くと、そのキャラのいつもの絵に戻す */
  say(key = null, size = 0.26, hold = 0) {
    this.mat.map = bubbleTexture(key || this.key);
    this.show(true, size, hold);
  }
  update(dt) {
    this.t += dt;
    if (this.hold > 0 && (this.hold -= dt) <= 0) this.on = false;
    this.k = smooth(this.k, this.on ? 1 : 0, this.on ? 9 : 12, dt);
    const flick = Math.random() < 0.05 ? 0.7 : 1;
    this.mat.opacity = this.k * flick;
    const pop = this.on ? 1 + Math.sin(Math.min(1, this.k) * Math.PI) * 0.12 : 1;
    this.sprite.scale.setScalar(this.size * Math.max(0.01, this.k) * pop);
    this.sprite.position.x = Math.sin(this.t * 1.5) * 0.01;
    this.sprite.visible = this.k > 0.01;
  }
  dispose() { this.mat.dispose(); }
}
