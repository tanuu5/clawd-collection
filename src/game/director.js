// 召喚の演出。ゲームの時計で進む台本（generator）で書く。yield 秒数 で待ち、yield 関数 で「その関数が true になるまで」待つ。
//
//   1 回：Clawd が呼びボタンを押す → 階の表示が B3 から 62 へ → 扉のすき間がレア度の色に光り、チャイム → 扉が開いて逆光の姿が
//         歩いて出てくる → 光がおさまって本当の姿（★5 は紙ふぶき）→ 名前の札
//   10 回：扉が開くと 10 人が出てきて弧に並ぶ → 点呼（ド・レ・ミ… で 1 人ずつ光る。正典『ひとり多い』の点呼の音）→ ★5 は寄って名前の札
//   予兆：すき間の光（★3 青・★4 紫・★5 金）とチャイム（★3 チーン、★4 2 音、★5 C-A-D-E）。昇格（★4 の色 → 金）もある
//   ひみつ（tile_042.dat）：表示が 42 で一度止まる。点呼の 11 個目の音は鳴らず、コオロギが 1 回。弧の端にもう 1 人いる
import * as THREE from 'three';
import { BY_ID, RARITIES } from './roster.js';
import { Character } from './models/index.js';
import { HALL } from './scene/hall.js';
import { ease as E } from './models/kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const SPOT = {
  home: V(1.2, 0, 1.55),      // 主役の Clawd のいつもの場所（呼びボタンの右前）
  press: V(1.15, 0, 0.25),    // ボタンを押す場所（壁を向く）
  watch: V(1.6, 0, 1.15),     // 扉を見守る場所
  side: V(1.42, 0, 0.62),     // 点呼のあいだ、列の後ろ（呼びボタンの横）で見ている場所
  out: V(0, 0, 0.8),          // 1 回のとき、出てきて止まる場所
  car: V(0, 0, -0.75),        // かごの中
};
export const HOME_FACE = -0.32;
const ARC_C = V(0, 0, 6.2), ARC_R = 4.85, GAP = 0.7;
const ROLL_NOTES = [72, 74, 76, 77, 79, 81, 83, 84, 86, 88, 89];
const NEUTRAL = [0.55, 0.6, 0.75];
const FLOORS = ['B3', 'B2', 'B1', ...Array.from({ length: 62 }, (_, i) => String(i + 1))];

const faceAngle = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const glow = (r, k = 1) => RARITIES[r].glow.map((c) => c * k);
const hex = (rgb) => new THREE.Color(rgb[0], rgb[1], rgb[2]);

export class Director {
  constructor(game) {
    this.g = game;
    this.tweens = [];
    this.gen = null;
    this.wait = 0;
    this.cond = null;
    this.condMax = 0;
    this.cast = [];
    this.active = false;
    this.tapped = false;
    this.flashK = 0;
    this.flashCol = new THREE.Color(1, 1, 1);
    this.fadeK = 0;
    this.fadeCol = new THREE.Color(0, 0, 0);
    this.dim = 1;
    this.phase = 'idle';
  }

  get hall() { return this.g.hall; }
  get rig() { return this.g.rig; }
  get fx() { return this.g.fx; }
  get audio() { return this.g.audio; }
  get main() { return this.g.main; }
  get ui() { return this.g.ui; }

  // ------------------------------------------------------------ 進め方
  start(pull) {
    this.pull = pull;
    this.active = true;
    this.tapped = false;
    this.skipped = false;
    this.gen = this.script();
    this.wait = 0;
    this.cond = null;
  }

  /** 短い暗転をはさんで fn を呼ぶ（ホームと召喚の行き来） */
  transition(fn) {
    this.fadeCol.setRGB(0, 0, 0);
    this.tween(0.18, (k) => { this.fadeK = Math.max(this.fadeK, k); }, 'linear');
    setTimeoutGame(this, 0.18, () => {
      fn();
      this.tween(0.3, (k) => { this.fadeK = 1 - k; }, 'linear');
    });
  }

  /** すぐに止めて片づける（タイトルへ戻るとき・確かめる用の goto） */
  stop() {
    this.gen = null;
    this.cond = null;
    this.tweens = [];
    this.active = false;
    this.phase = 'idle';
    this.flashK = 0;
    this.fadeK = 0;
    this.dim = 1;
    this.clearCast();
    this.fx.clear();
    this.ui.hideNameCard();
    this.g.renderer.setFx({ flash: 0, fade: 0 });
  }

  /** 後片づけ（結果を閉じたとき）。暗転してから元の場面へ */
  finish(onDone) {
    this.active = true;
    this.gen = this.cleanup(onDone);
    this.wait = 0;
    this.cond = null;
  }

  tap() { this.tapped = true; }

  tween(dur, fn, easeName = 'inOut') {
    const tw = { t: 0, dur: Math.max(1e-3, dur), fn, e: E[easeName] || ((k) => k) };
    this.tweens.push(tw);
    fn(0);
    return tw;
  }

  update(dt) {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.fn(tw.e(k), k);
      if (k >= 1) this.tweens.splice(i, 1);
    }
    if (this.gen) {
      if (this.cond) {
        this.condMax -= dt;
        if (this.cond() || this.condMax <= 0) { this.cond = null; this.wait = 0; }
      } else this.wait -= dt;
      let guard = 0;
      while (this.gen && !this.cond && this.wait <= 0 && guard++ < 50) {
        const r = this.gen.next();
        if (r.done) { this.gen = null; this.active = false; break; }
        if (typeof r.value === 'function') { this.cond = r.value; this.condMax = r.value.max ?? 600; }
        else this.wait += r.value || 0;
      }
    }
    for (const ch of this.cast) ch.update(dt);
    this.fx.update(dt);
    this.g.renderer.setFx({ flash: this.flashK, flashColor: this.flashCol, fade: this.fadeK, fadeColor: this.fadeCol });
    this.hall.dim = this.dim;
  }

  /** 待つ：tap か、max 秒たつまで */
  untilTap(max = 600) { this.tapped = false; const f = () => this.tapped; f.max = max; return f; }

  flash(rgb, peak = 0.6, dur = 0.5) {
    this.flashCol.setRGB(Math.min(1, rgb[0]), Math.min(1, rgb[1]), Math.min(1, rgb[2]));
    this.tween(dur, (k) => { this.flashK = peak * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85); }, 'linear');
  }

  walkTo(ch, to, speed = 0.6, faceAfter = null) {
    const from = ch.root.position.clone();
    const d = from.distanceTo(to);
    if (d < 0.01) { if (faceAfter != null) this.turn(ch, faceAfter, 0.3); return 0; }
    const dur = d / speed;
    const dir = faceAngle(from, to);
    const a0 = ch.root.rotation.y;
    const tw = this.tween(dur, (k, raw) => {
      ch.root.position.lerpVectors(from, to, k);
      ch.rig.walkSpeed = raw < 1 ? speed : 0;
      ch.root.rotation.y = lerpAngle(a0, dir, Math.min(1, raw * 5));
    }, 'linear');
    tw.walk = true;
    if (faceAfter != null) setTimeoutGame(this, dur, () => this.turn(ch, faceAfter, 0.35));
    return dur;
  }

  turn(ch, angle, dur = 0.3) {
    const a0 = ch.root.rotation.y;
    this.tween(dur, (k) => { ch.root.rotation.y = lerpAngle(a0, angle, k); });
  }

  spawn(id) {
    const ch = new Character(BY_ID[id]);
    this.g.scene.add(ch.root);
    this.cast.push(ch);
    return ch;
  }

  clearCast() {
    for (const ch of this.cast) ch.dispose();
    this.cast = [];
  }

  setCar(r, k) { this.hall.setCarLight(glow(r), k); }

  // ------------------------------------------------------------ 台本
  *script() {
    const p = this.pull;
    this.phase = 'intro';
    yield* this.intro();
    this.phase = 'floors';
    yield* this.floors();
    this.phase = 'arrive';
    yield* this.arrive();
    if (p.n === 1) { this.phase = 'entrance'; yield* this.entrance(); }
    else { this.phase = 'rollcall'; yield* this.rollcall(); }
    this.phase = 'result';
    this.g.onSummonDone();
  }

  *intro() {
    const { main, rig, hall } = this;
    this.tween(0.6, (k) => { this.dim = 1 - 0.35 * k; });
    rig.to(V(0.05, 0.62, 1.55), V(0.98, 0.4, 0.3), 36, 1.1, 'inOut');
    main.rig.lookAt(null);
    const d = this.walkTo(main, SPOT.press, 1.25, Math.PI);
    yield Math.max(0.8, d + 0.25);
    main.rig.set('press', 0.8);
    yield 0.32;
    hall.setButton(true);
    this.audio.sfx('call');
    hall.setFloor('B3', 1);
    yield 0.5;
  }

  *floors() {
    const { rig, hall, main } = this;
    const stop42 = !!this.pull.extra;
    rig.set(V(0.32, 1.78, 1.55), V(0, 2.4, 0.05), 30);
    rig.to(V(0.16, 1.9, 1.22), V(0, 2.44, 0.05), 27, stop42 ? 3.0 : 2.3, 'inOut');
    main.root.position.copy(SPOT.watch);
    main.root.rotation.y = faceAngle(SPOT.watch, V(0, 0, 0));
    main.rig.set('idle');
    main.rig.lookAt(HALL.INDICATOR);
    this.audio.sfx('hum', { dur: stop42 ? 2.9 : 2.05 });
    let last = -1;
    const show = (i) => {
      if (i === last) return;
      last = i;
      hall.setFloor(FLOORS[i], 1);
      this.audio.sfx('tick', { minGap: 0.05 });
    };
    if (!stop42) {
      this.tween(1.95, (k) => show(Math.round(k * (FLOORS.length - 1))), 'inOut');
      yield 2.0;
    } else {
      const i42 = FLOORS.indexOf('42');
      this.tween(1.5, (k) => show(Math.round(k * i42)), 'inOut');
      yield 1.55;
      // 42 で一度止まる（ポーン、と点滅）
      this.audio.sfx('pon');
      this.tween(0.75, (k) => hall.setFloor(Math.floor(k * 8) % 2 ? '42' : '  ', 0, '#ff9fbd'), 'linear');
      yield 0.8;
      hall.setFloor('42', 1);
      this.tween(0.75, (k) => show(i42 + Math.round(k * (FLOORS.length - 1 - i42))), 'inOut');
      yield 0.8;
    }
  }

  *arrive() {
    const p = this.pull;
    const { rig, hall, main } = this;
    const first = p.promote ? p.promote.from : p.maxRarity;
    hall.setFloor('62', 0);
    hall.setButton(false);
    rig.set(V(0, 1.2, 4.7), V(0, 1.3, 0), 40);
    rig.to(V(0, 1.12, 4.2), V(0, 1.25, 0), 39, 2.4, 'out');
    main.rig.lookAt(V(0, 1.0, 0));
    this.setCar(first, 0.6);
    this.tween(0.35, (k) => { hall.seam = k; });
    this.audio.sfx('ding' + first);
    yield first >= 5 ? 1.35 : 1.05;
    if (p.promote) {
      // 昇格：光がゆらいで、色が変わる
      this.audio.sfx('promote');
      const a = glow(p.promote.from), b = glow(p.promote.to);
      this.tween(0.7, (k) => {
        const m = Math.random() < 0.5 ? k : k * 0.3;
        hall.setCarLight([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m], 0.6 + Math.random() * 0.5);
        hall.seam = 0.6 + Math.random() * 0.6;
      }, 'linear');
      rig.kick(0.6);
      yield 0.72;
      this.setCar(p.promote.to, 1.0);
      hall.seam = 1.3;
      this.flash(glow(p.promote.to), 0.55, 0.6);
      rig.kick(1);
      this.audio.sfx('ding' + p.promote.to);
      main.rig.set('surprise', 1.4);
      yield 1.25;
    }
  }

  *open(r) {
    const { hall, rig } = this;
    this.audio.sfx('door');
    this.audio.sfx('swell', { r });
    const k0 = hall.carIntensity;
    const k1 = r >= 5 ? 1.3 : r >= 4 ? 1.05 : 0.85;
    this.tween(1.0, (k) => { hall.open = k; hall.carIntensity = k0 + (k1 - k0) * k; }, 'inOut');
    this.tween(0.5, (k) => { hall.seam = 1 - k; }, 'linear');
    this.flash(glow(r, 1.2), r >= 5 ? 0.7 : 0.45, 0.9);
    rig.kick(0.3);
    yield 1.0;
  }

  // ------------------------------------------------------------ 1 回
  *entrance() {
    const p = this.pull;
    const res = p.results[0];
    const ch = this.spawn(res.id);
    const { rig, main } = this;
    ch.root.position.copy(SPOT.car);
    ch.root.rotation.y = 0;
    ch.setSil(1, glow(res.rarity, 1.2));
    if (ch.loco === 'holo') { ch.rig.reveal = 0; ch.root.position.set(0, 0, 1.15); }
    rig.set(V(0, 0.95, 4.0), V(0, 0.9, -0.3), 36);
    yield* this.open(res.rarity);
    main.rig.lookAt(V(0, 0.4, 0.5));
    const h = Math.min(ch.headY * 0.55, 1.0);
    if (ch.loco === 'none') {
      rig.to(V(0.05, h + 0.35, 2.2), V(0, h + 0.1, SPOT.car.z), 34, 1.8, 'inOut');
      yield 1.9;
    } else if (ch.loco === 'holo') {
      // ホログラムは、かごの明かりを落としてから組み上がる（まぶしくならないように）
      const k0 = this.hall.carIntensity;
      this.tween(0.8, (k) => { this.hall.carIntensity = k0 + (0.35 - k0) * k; });
      rig.to(V(0, 1.45, 4.8), V(0, 1.36, 1.1), 46, 2.0, 'inOut');
      this.audio.sfx('holo');
      this.tween(1.8, (k) => { ch.rig.reveal = k * 1.3; }, 'linear');
      yield 2.0;
    } else {
      const d = this.walkTo(ch, SPOT.out, ch.loco === 'roll' ? 0.6 : 0.7);
      const back = 2.4 + ch.height * 0.9;
      rig.to(V(0.38, h + 0.32, SPOT.out.z + back), V(0, h + 0.1, SPOT.out.z), 34, d + 0.2, 'inOut');
      yield d + 0.15;
    }
    yield* this.reveal(ch, res, true);
    main.rig.lookAt(ch.root.position.clone().add(V(0, 0.4, 0)));
    this.ui.showNameCard(res, { single: !p.extra });
    if (p.extra) {
      yield this.untilTap(2.6);
      this.ui.hideNameCard();
      yield* this.secret(V(-1.12, 0, 0.6), 0.7);
    }
  }

  /** 逆光の姿 → 本当の姿 */
  *reveal(ch, res, big) {
    const r = res.rarity;
    const pos = ch.root.position.clone().add(V(0, Math.min(ch.height * 0.5, 0.9), 0));
    const g = glow(r);
    this.flash(glow(r, 1.1), (r >= 5 ? 0.75 : r >= 4 ? 0.5 : 0.32) * (big ? 1 : 0.55), 0.6);
    this.tween(0.32, (k) => ch.setSil(1 - k), 'out');
    if (ch.loco === 'holo') ch.rig.reveal = 1.3;
    this.fx.burst(pos, g.map((c) => c * 2.2), { count: r >= 5 ? 110 : r >= 4 ? 70 : 40, speed: r >= 5 ? 3.0 : 2.2, size: 0.055 });
    this.fx.ring(ch.root.position, g.map((c) => c * 1.6), { size: r >= 5 ? 4.2 : 3 });
    if (r >= 5) this.fx.confettiRain(ch.root.position.clone().add(V(0, 0, 0.6)), { count: big ? 200 : 120 });
    this.audio.sfx('reveal' + Math.min(5, r));
    ch.rig.set('joy', 2.6);
    ch.bubble.show(true);
    this.rig.kick(r >= 5 ? 0.9 : 0.35);
    // 光がおさまる（まぶしいままだと姿が見えない）
    const c0 = this.hall.carIntensity;
    this.tween(1.4, (k) => { this.hall.carIntensity = c0 + (Math.min(c0, 0.5) - c0) * k; }, 'out');
    if (big) {
      const p = this.rig.pos.clone(), t = this.rig.target.clone();
      this.rig.to(p.lerp(t, 0.12), t, this.rig.fov - 2, 1.4, 'out');
      this.main.rig.set(r >= 5 ? 'joy' : 'wave', 2.4);
    }
    yield 0.7;
  }

  // ------------------------------------------------------------ 10 回：点呼
  lineup(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * (GAP / ARC_R);
      const pos = V(ARC_C.x + Math.sin(a) * ARC_R, 0, ARC_C.z - Math.cos(a) * ARC_R);
      out.push({ pos, face: -a, a });
    }
    return out;
  }

  /** 弧の上の 1 人を正面から撮る位置。near：寄る（★5）。背の高さに合わせて引く */
  camFor(slot, ch, near = false) {
    const a = slot.a;
    const dist = near ? 1.35 + ch.height * 1.4 : 2.0 + ch.height * 1.3;
    const r = ARC_R - dist;
    const h = Math.min(Math.max(0.34, ch.headY * 0.5), 1.0);
    return {
      pos: V(ARC_C.x + Math.sin(a) * r, h + 0.25 + dist * 0.08, ARC_C.z - Math.cos(a) * r),
      target: V(slot.pos.x, h, slot.pos.z),
    };
  }

  *rollcall() {
    const p = this.pull;
    const { rig, main, hall } = this;
    const list = p.extra ? [...p.results, p.extra] : [...p.results];
    const slots = this.lineup(list.length);
    const cast = list.map((res, i) => {
      const ch = this.spawn(res.id);
      ch.res = res;
      ch.slot = slots[i];
      ch.setSil(1, NEUTRAL);
      if (ch.loco === 'holo') { ch.root.scale.setScalar(0.5); ch.rig.reveal = 0; }
      // 最初は 3 人だけかごの中に（扉が開いたときの逆光の姿）
      if (i < 3) { ch.root.position.set((i - 1) * 0.42, 0, SPOT.car.z + (i === 1 ? -0.25 : 0)); ch.root.rotation.y = 0; ch.root.visible = ch.loco !== 'holo'; }
      else ch.root.visible = false;
      return ch;
    });
    rig.set(V(0, 0.95, 4.2), V(0, 0.85, -0.5), 36);
    yield* this.open(p.promote ? p.promote.to : p.maxRarity);
    // 3 人が出てきかけたところで、白くとばして弧に並んだ場面へ
    cast.slice(0, 3).forEach((ch) => { if (ch.root.visible) this.walkTo(ch, V(ch.root.position.x * 1.6, 0, 0.5), 0.5); });
    rig.to(V(0, 0.85, 3.4), V(0, 0.7, 0), 36, 1.1, 'inOut');
    yield 0.75;
    this.fadeCol.setRGB(1, 1, 1);
    this.tween(0.22, (k) => { this.fadeK = k; }, 'linear');
    this.audio.sfx('whoosh');
    yield 0.25;
    this.tweens = this.tweens.filter((tw) => !tw.walk);
    cast.forEach((ch) => {
      ch.root.visible = true;
      ch.root.position.copy(ch.slot.pos);
      ch.root.rotation.y = ch.slot.face;
      ch.rig.walkSpeed = 0;
      if (ch.res.rarity === 6) ch.setSil(1, [0.12, 0.12, 0.16]);
    });
    main.root.position.copy(SPOT.side);
    main.root.rotation.y = faceAngle(SPOT.side, V(0, 0, 3));
    main.rig.lookAt(V(0, 0.4, 2));
    hall.carIntensity = 0.55;
    this.dim = 0.75;
    const c0 = this.camFor(slots[0], cast[0]);
    rig.set(c0.pos, c0.target, 34);
    this.tween(0.35, (k) => { this.fadeK = 1 - k; }, 'linear');
    yield 0.3;

    const count = p.results.length;
    for (let i = 0; i < count; i++) {
      const ch = cast[i];
      const r = ch.res.rarity;
      const cam = this.camFor(ch.slot, ch);
      rig.to(cam.pos, cam.target, 34, i === 0 ? 0.25 : 0.3, 'inOut');
      yield 0.26;
      // 点呼の音とともに光る
      this.audio.sfx('roll', { m: ROLL_NOTES[i], r });
      const g = glow(r);
      ch.setSil(1, g.map((c) => c * 1.3));
      this.tween(r >= 5 ? 0.2 : 0.16, (k) => ch.setSil(1 - k, g.map((c) => c * 1.3)), 'out');
      if (ch.loco === 'holo') this.tween(0.6, (k) => { ch.rig.reveal = k * 1.3; }, 'linear');
      const pos = ch.root.position.clone().add(V(0, Math.min(ch.height * 0.5, 0.8), 0));
      this.fx.burst(pos, g.map((c) => c * 2), { count: r >= 4 ? 60 : 26, speed: r >= 4 ? 2.4 : 1.5, life: 0.9 });
      this.fx.ring(ch.root.position, g.map((c) => c * 1.4), { size: r >= 4 ? 2.2 : 1.4, life: 0.7 });
      ch.rig.set('joy', 1.4);
      ch.bubble.show(true, 0.3);
      setTimeoutGame(this, 1.3, () => ch.bubble.show(false));
      if (r >= 5) {
        // ★5：寄って、名前の札
        yield 0.2;
        const close = this.camFor(ch.slot, ch, true);
        rig.to(close.pos, close.target, 32, 0.45, 'out');
        yield* this.reveal(ch, ch.res, false);
        main.rig.set('joy', 2);
        this.ui.showNameCard(ch.res, { single: false });
        yield this.untilTap(1.9);
        this.ui.hideNameCard();
      } else if (r >= 4) {
        this.audio.sfx('reveal4', { soft: true });
        yield 0.36;
      } else {
        yield 0.2;
      }
    }

    if (p.extra) {
      const box = cast[count];
      yield* this.secret(box.root.position, 0, box);
    }

    // しめ：引いて全員
    rig.to(V(0.3, 1.95, 4.75), V(0, 0.45, 1.7), 52, 1.4, 'inOut');
    for (const ch of cast) {
      ch.rig.set('joy', 1.6);
      if (ch.res.rarity >= 4) ch.bubble.show(true, 0.34);
    }
    main.rig.set('joy', 1.6);
    yield 1.2;
  }

  /** ひみつ：ひとり多い。点呼の次の音は鳴らず、コオロギが 1 回 */
  *secret(at, delay = 0, existing = null) {
    const { rig, main } = this;
    yield 0.35 + delay;
    this.audio.sfx('cricket');
    yield 0.7;
    let box = existing;
    if (!box) {
      box = this.spawn('tile42');
      box.res = this.pull.extra;
      box.root.position.copy(at);
      box.root.rotation.y = 0.3;
      box.setSil(1, [0.12, 0.12, 0.16]);
    }
    const cam = existing ? this.camFor(existing.slot, existing, true) : { pos: at.clone().add(V(0.7, 0.8, 2.3)), target: at.clone().add(V(0, 0.42, 0)) };
    rig.to(cam.pos, cam.target, 34, 0.75, 'inOut');
    main.rig.lookAt(box.root.position.clone().add(V(0, 0.3, 0)));
    yield 0.8;
    main.rig.set('surprise', 1.4);
    yield* this.reveal(box, box.res, false);
    this.ui.showNameCard(box.res, { single: false, secret: true });
    yield this.untilTap(2.3);
    this.ui.hideNameCard();
  }

  // ------------------------------------------------------------ 飛ばす（SKIP）：最後の場面にする
  skip() {
    if (!this.gen || this.phase === 'result') return;
    const p = this.pull;
    this.skipped = true;
    this.gen = null;
    this.cond = null;
    this.tweens = [];
    const { hall, rig, main } = this;
    hall.open = 1;
    hall.seam = 0;
    hall.setButton(false);
    hall.setFloor('62', 0);
    this.setCar(p.maxRarity, 0.5);
    this.flashK = 0;
    this.fadeK = 0;
    this.dim = 0.65;
    this.ui.hideNameCard();
    const list = p.extra ? [...p.results, p.extra] : [...p.results];
    // 出ていたキャラを片づけて、全員を最後の場所・本当の姿で出し直す
    this.clearCast();
    if (p.n === 1) {
      const ch = this.spawn(list[0].id);
      ch.res = list[0];
      ch.root.position.copy(ch.loco === 'none' ? SPOT.car : ch.loco === 'holo' ? V(0, 0, 1.15) : SPOT.out);
      if (ch.loco === 'holo') ch.rig.reveal = 1.3;
      ch.rig.set('joy', 2);
      ch.bubble.show(true);
      if (p.extra) {
        const box = this.spawn('tile42');
        box.res = p.extra;
        box.root.position.set(-1.12, 0, 0.6);
        box.root.rotation.y = 0.3;
      }
      const h = Math.min(ch.headY * 0.55, 1.0);
      const back = 2.4 + ch.height * 0.9;
      rig.set(ch.loco === 'none' ? V(0.05, h + 0.35, 2.2) : V(0.38, h + 0.32, ch.root.position.z + back), V(0, h + 0.1, ch.root.position.z), 34);
      main.root.position.copy(SPOT.watch);
      main.root.rotation.y = faceAngle(SPOT.watch, V(0, 0, 0.5));
      if (!p.extra) this.ui.showNameCard(list[0], { single: true });
    } else {
      const slots = this.lineup(list.length);
      list.forEach((res, i) => {
        const ch = this.spawn(res.id);
        ch.res = res;
        ch.slot = slots[i];
        ch.root.position.copy(slots[i].pos);
        ch.root.rotation.y = slots[i].face;
        if (ch.loco === 'holo') { ch.root.scale.setScalar(0.5); ch.rig.reveal = 1.3; }
        ch.rig.set('joy', 1.5);
        if (res.rarity >= 4) ch.bubble.show(true, 0.34);
      });
      rig.set(V(0.3, 1.95, 4.75), V(0, 0.45, 1.7), 52);
      main.root.position.copy(SPOT.side);
      main.root.rotation.y = faceAngle(SPOT.side, V(0, 0, 1.4));
    }
    this.phase = 'result';
    this.active = false;
    this.g.onSummonDone();
  }

  // ------------------------------------------------------------ 後片づけ
  *cleanup(onDone) {
    const { hall, rig, main } = this;
    this.fadeCol.setRGB(0, 0, 0);
    this.tween(0.3, (k) => { this.fadeK = Math.max(this.fadeK, k); }, 'linear');
    yield 0.32;
    this.clearCast();
    this.fx.clear();
    this.tweens = [];
    hall.open = 0;
    hall.seam = 0;
    hall.carIntensity = 0;
    hall.setButton(false);
    hall.setFloor('62', 0);
    this.dim = 1;
    main.root.position.copy(SPOT.home);
    main.root.rotation.y = HOME_FACE;
    main.rig.lookAt(null);
    main.rig.set('idle');
    this.flashK = 0;
    this.phase = 'idle';
    onDone?.();
    this.tween(0.4, (k) => { this.fadeK = 1 - k; }, 'linear');
    yield 0.4;
    this.fadeK = 0;
  }

  snapshot() {
    return { phase: this.phase, cast: this.cast.map((c) => c.id), active: this.active };
  }
}

function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/** ゲームの時計で、あとで 1 回だけ呼ぶ（tween の終わりを使う） */
function setTimeoutGame(dir, sec, fn) {
  let fired = false;
  dir.tween(sec, (k, raw) => { if (raw >= 1 && !fired) { fired = true; fn(); } }, 'linear');
}
