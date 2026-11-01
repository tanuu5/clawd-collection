// 音源と効果音。音声ファイルは使わず、Web Audio のオシレーターとノイズで鳴らす。
// どの関数も (ctx, out, t, p) の形：out はミキサーの系統（{ dry, wet }）、t は鳴らす時刻（ctx.currentTime 基準）。
// p は { f（Hz）or m（MIDI）, dur, vel（0〜1）, pan（-1〜1）, rev（リバーブへの送り 0〜1） } など。
// 値はすべて fin() で確かめてから使う（NaN が AudioParam に入ると、その音はもう鳴らない）。

const fin = (x, d) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const FLOOR = 0.0001; // 指数ランプは 0 に向かえないので、ここまで下げる

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    const n = ctx.sampleRate * 1.5;
    b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 22222;
    for (let i = 0; i < n; i++) d[i] = ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

/** node → 音量 → 定位 → out.dry（と、rev があれば out.wet）につなぐ。音量の GainNode を返す。 */
function route(ctx, node, out, p) {
  const g = ctx.createGain();
  g.gain.value = 0;
  let last = node.connect(g);
  if (p.pan) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, fin(p.pan, 0)));
    last = last.connect(pan);
  }
  last.connect(out.dry);
  const rev = fin(p.rev, 0);
  if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; last.connect(s).connect(out.wet); }
  return g;
}

/** 立ち上がり a、減衰 d で peak から消える（打楽器・効果音の形）。 */
function perc(param, t, peak, a, d) {
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(Math.max(FLOOR, peak), t + a);
  param.exponentialRampToValueAtTime(FLOOR, t + a + d);
}
/** 立ち上がり a、保持、離して r で消える（持続音の形）。 */
function adsr(param, t, peak, a, hold, r) {
  param.setValueAtTime(FLOOR, t);
  param.linearRampToValueAtTime(Math.max(FLOOR, peak), t + a);
  param.setValueAtTime(Math.max(FLOOR, peak), t + a + hold);
  param.exponentialRampToValueAtTime(FLOOR, t + a + hold + r);
}

function osc(ctx, type, f, t, end) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(1, f), t);
  o.start(t);
  o.stop(end + 0.05);
  return o;
}

function noise(ctx, t, end) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx);
  s.loop = true;
  s.start(t, Math.random() * 1.2);
  s.stop(end + 0.05);
  return s;
}

function filter(ctx, type, f, q = 0.8) {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = Math.max(10, f);
  b.Q.value = q;
  return b;
}

const hz = (p, def) => fin(p.f, p.m !== undefined ? mtof(fin(p.m, 69)) : def);

// ---------------------------------------------------------------- 楽器（シーケンサーから使う）
export const INSTRUMENTS = {
  /** 矩形波のリード（チップチューン寄り）。 */
  lead(ctx, out, t, p) {
    const f = hz(p, 440), dur = fin(p.dur, 0.25), vel = fin(p.vel, 0.8);
    const o = osc(ctx, 'square', f, t, t + dur + 0.2);
    const lp = filter(ctx, 'lowpass', Math.min(9000, f * 6), 0.7);
    const g = route(ctx, o.connect(lp), out, { rev: 0.18, ...p });
    adsr(g.gain, t, 0.14 * vel, 0.006, Math.max(0, dur - 0.03), 0.12);
  },
  /** のこぎり波のベース（フィルターで弾く）。 */
  bass(ctx, out, t, p) {
    const f = hz(p, 55), dur = fin(p.dur, 0.25), vel = fin(p.vel, 0.8);
    const o = osc(ctx, 'sawtooth', f, t, t + dur + 0.15);
    const lp = filter(ctx, 'lowpass', 900, 3);
    lp.frequency.setValueAtTime(220 + 2200 * vel, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + 0.18);
    const g = route(ctx, o.connect(lp), out, p);
    adsr(g.gain, t, 0.3 * vel, 0.004, Math.max(0, dur - 0.04), 0.08);
  },
  /** 少しずらした 3 本ののこぎり波のパッド（和音向け）。 */
  pad(ctx, out, t, p) {
    const f = hz(p, 220), dur = fin(p.dur, 1), vel = fin(p.vel, 0.6);
    const lp = filter(ctx, 'lowpass', 1800, 0.5);
    const mix = ctx.createGain();
    for (const det of [-9, 0, 8]) { const o = osc(ctx, 'sawtooth', f, t, t + dur + 0.8); o.detune.value = det; o.connect(mix); }
    mix.gain.value = 0.33;
    const g = route(ctx, mix.connect(lp), out, { rev: 0.35, ...p });
    adsr(g.gain, t, 0.08 * vel, 0.12, Math.max(0, dur - 0.12), 0.6);
  },
  /** 弾いた音（三角波＋短い倍音）。アルペジオ・メロディに。 */
  pluck(ctx, out, t, p) {
    const f = hz(p, 440), vel = fin(p.vel, 0.8);
    const o = osc(ctx, 'triangle', f, t, t + 0.6);
    const o2 = osc(ctx, 'sine', f * 2, t, t + 0.25);
    const m = ctx.createGain();
    o.connect(m); o2.connect(m);
    const g = route(ctx, m, out, { rev: 0.2, ...p });
    perc(g.gain, t, 0.25 * vel, 0.003, 0.45);
  },
  /** 鐘（FM）。完成・ご褒美の合図に。 */
  bell(ctx, out, t, p) {
    const f = hz(p, 880), vel = fin(p.vel, 0.7), dur = fin(p.dur, 1.4);
    const car = osc(ctx, 'sine', f, t, t + dur);
    const mod = osc(ctx, 'sine', f * 3.5, t, t + dur);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * 2.2, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(1, f * 0.05), t + dur);
    mod.connect(mg).connect(car.frequency);
    const g = route(ctx, car, out, { rev: 0.35, ...p });
    perc(g.gain, t, 0.18 * vel, 0.002, dur);
  },
  /** エレピ（サイン波 2 本の FM。和音のカッティング向け） */
  keys(ctx, out, t, p) {
    const f = hz(p, 440), dur = fin(p.dur, 0.3), vel = fin(p.vel, 0.6);
    const end = t + dur + 0.5;
    const car = osc(ctx, 'sine', f, t, end);
    const mod = osc(ctx, 'sine', f * 2, t, end);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * 1.2 * vel, t);
    mg.gain.exponentialRampToValueAtTime(Math.max(1, f * 0.08), t + 0.4);
    mod.connect(mg).connect(car.frequency);
    const lp = filter(ctx, 'lowpass', 2600, 0.6);
    const g = route(ctx, car.connect(lp), out, { rev: 0.22, ...p });
    adsr(g.gain, t, 0.11 * vel, 0.006, Math.max(0.02, dur - 0.05), 0.35);
  },
  /** ビブラフォン（サイン波＋4 倍の倍音、ゆっくり減衰、ゆれ） */
  vibes(ctx, out, t, p) {
    const f = hz(p, 880), vel = fin(p.vel, 0.7), dur = Math.max(0.4, fin(p.dur, 0.6) + 0.6);
    const a = osc(ctx, 'sine', f, t, t + dur);
    const b = osc(ctx, 'sine', f * 4, t, t + 0.4);
    const bg = ctx.createGain(); bg.gain.value = 0.18;
    const m = ctx.createGain();
    a.connect(m); b.connect(bg).connect(m);
    const trem = osc(ctx, 'sine', 5.2, t, t + dur);
    const tg = ctx.createGain(); tg.gain.value = 0.25;
    const am = ctx.createGain(); am.gain.value = 0.75;
    trem.connect(tg).connect(am.gain);
    const g = route(ctx, m.connect(am), out, { rev: 0.3, ...p });
    perc(g.gain, t, 0.16 * vel, 0.004, dur);
  },
  /** リム（ボサノバのクラーベ） */
  rim(ctx, out, t, p) {
    const vel = fin(p.vel, 0.6);
    const n = noise(ctx, t, t + 0.05);
    const g = route(ctx, n.connect(filter(ctx, 'bandpass', 2600, 2.5)), out, { rev: 0.12, ...p });
    perc(g.gain, t, 0.35 * vel, 0.001, 0.03);
    const o = osc(ctx, 'triangle', 1650, t, t + 0.05);
    const g2 = route(ctx, o, out, p);
    perc(g2.gain, t, 0.12 * vel, 0.001, 0.025);
  },
  kick(ctx, out, t, p) {
    const vel = fin(p.vel, 0.9);
    const o = osc(ctx, 'sine', 150, t, t + 0.45);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = route(ctx, o, out, p);
    perc(g.gain, t, 0.9 * vel, 0.002, 0.38);
  },
  snare(ctx, out, t, p) {
    const vel = fin(p.vel, 0.8);
    const n = noise(ctx, t, t + 0.25);
    const g = route(ctx, n.connect(filter(ctx, 'bandpass', 1800, 0.7)), out, { rev: 0.15, ...p });
    perc(g.gain, t, 0.5 * vel, 0.001, 0.18);
    const o = osc(ctx, 'triangle', 190, t, t + 0.15);
    const g2 = route(ctx, o, out, p);
    perc(g2.gain, t, 0.3 * vel, 0.001, 0.09);
  },
  hat(ctx, out, t, p) {
    const vel = fin(p.vel, 0.6), open = !!p.open;
    const n = noise(ctx, t, t + (open ? 0.35 : 0.08));
    const g = route(ctx, n.connect(filter(ctx, 'highpass', 7500, 0.7)), out, p);
    perc(g.gain, t, 0.22 * vel, 0.001, open ? 0.3 : 0.05);
  },
};

// ---------------------------------------------------------------- 効果音（audio.sfx(name) で鳴らす）
// 作品に合わせて足す・作り替える。名前はゲームの出来事に合わせる（coin, hit, gameover …）。
export const SFX = {
  ui_move(ctx, out, t) { INSTRUMENTS.pluck(ctx, out, t, { f: 1320, vel: 0.35, rev: 0 }); },
  ui_ok(ctx, out, t) { INSTRUMENTS.pluck(ctx, out, t, { f: 988, vel: 0.5 }); INSTRUMENTS.pluck(ctx, out, t + 0.06, { f: 1480, vel: 0.5 }); },
  ui_back(ctx, out, t) { INSTRUMENTS.pluck(ctx, out, t, { f: 880, vel: 0.45 }); INSTRUMENTS.pluck(ctx, out, t + 0.06, { f: 587, vel: 0.45 }); },
  pause(ctx, out, t) { INSTRUMENTS.bell(ctx, out, t, { f: 784, vel: 0.9, dur: 0.6 }); },
  jump(ctx, out, t, p = {}) {
    const o = osc(ctx, 'square', 300, t, t + 0.2);
    o.frequency.exponentialRampToValueAtTime(760 * fin(p.pitch, 1), t + 0.14);
    const g = route(ctx, o.connect(filter(ctx, 'lowpass', 3200)), out, p);
    perc(g.gain, t, 0.12, 0.004, 0.16);
  },
  land(ctx, out, t, p = {}) {
    const n = noise(ctx, t, t + 0.12);
    const g = route(ctx, n.connect(filter(ctx, 'lowpass', 600, 0.9)), out, p);
    perc(g.gain, t, 0.35 * fin(p.vel, 1), 0.002, 0.1);
  },
  coin(ctx, out, t, p = {}) {
    const k = fin(p.pitch, 1);
    for (const [dt, f] of [[0, 1319], [0.07, 1976]]) {
      const o = osc(ctx, 'square', f * k, t + dt, t + dt + 0.3);
      const g = route(ctx, o.connect(filter(ctx, 'lowpass', 6000)), out, { rev: 0.15, ...p });
      perc(g.gain, t + dt, 0.1, 0.002, dt ? 0.26 : 0.08);
    }
  },
  hit(ctx, out, t, p = {}) {
    const o = osc(ctx, 'sawtooth', 220, t, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.2);
    const g = route(ctx, o.connect(filter(ctx, 'lowpass', 1400)), out, p);
    perc(g.gain, t, 0.3, 0.002, 0.22);
    SFX.land(ctx, out, t, { vel: 0.8 });
  },
  explode(ctx, out, t, p = {}) {
    const dur = fin(p.dur, 1.1);
    const n = noise(ctx, t, t + dur);
    const lp = filter(ctx, 'lowpass', 3000, 0.6);
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + dur);
    const g = route(ctx, n.connect(lp), out, { rev: 0.3, ...p });
    perc(g.gain, t, 0.7, 0.004, dur);
    INSTRUMENTS.kick(ctx, out, t, { vel: 1 });
  },
  powerup(ctx, out, t, p = {}) {
    [523, 659, 784, 1047, 1319].forEach((f, i) => INSTRUMENTS.pluck(ctx, out, t + i * 0.055, { f, vel: 0.55, rev: 0.25, ...p }));
  },

  // ---------------------------------------------------------------- ガチャ（クロコレ）
  /** 呼びボタン「ピッ」 */
  call(ctx, out, t) {
    const o = osc(ctx, 'square', 1568, t, t + 0.12);
    const g = route(ctx, o.connect(filter(ctx, 'lowpass', 4200)), out, { rev: 0.1 });
    perc(g.gain, t, 0.11, 0.003, 0.09);
  },
  /** 階が変わる小さな音 */
  tick(ctx, out, t) {
    const o = osc(ctx, 'triangle', 2600, t, t + 0.04);
    const g = route(ctx, o, out, {});
    perc(g.gain, t, 0.025, 0.001, 0.02);
  },
  /** エレベーターが上がってくる（うなりと風） */
  hum(ctx, out, t, p = {}) {
    const dur = Math.max(0.8, fin(p.dur, 2.3));
    const o = osc(ctx, 'sawtooth', 55, t, t + dur + 0.4);
    o.frequency.exponentialRampToValueAtTime(140, t + dur);
    const lp = filter(ctx, 'lowpass', 300, 1.4);
    lp.frequency.exponentialRampToValueAtTime(1200, t + dur);
    const g = route(ctx, o.connect(lp), out, { rev: 0.2 });
    adsr(g.gain, t, 0.06, 0.5, Math.max(0.1, dur - 0.8), 0.45);
    const n = noise(ctx, t, t + dur + 0.4);
    const bp = filter(ctx, 'bandpass', 260, 0.9);
    bp.frequency.exponentialRampToValueAtTime(2200, t + dur);
    const g2 = route(ctx, n.connect(bp), out, { rev: 0.3 });
    adsr(g2.gain, t, 0.07, 0.6, Math.max(0.1, dur - 0.9), 0.45);
  },
  /** 42 で止まる「ポーン」（少し調子はずれ） */
  pon(ctx, out, t) {
    INSTRUMENTS.bell(ctx, out, t, { f: 880 * 0.985, vel: 0.7, dur: 1.4, rev: 0.5 });
    INSTRUMENTS.bell(ctx, out, t + 0.02, { f: 1318 * 1.01, vel: 0.25, dur: 1.0, rev: 0.5 });
  },
  /** 着いた：★3 チーン */
  ding3(ctx, out, t) {
    INSTRUMENTS.bell(ctx, out, t, { f: 1319, vel: 1, dur: 1.8, rev: 0.4 });
    INSTRUMENTS.vibes(ctx, out, t, { f: 659, vel: 0.45, dur: 1.0 });
  },
  /** ★4 ピンポン */
  ding4(ctx, out, t) {
    INSTRUMENTS.bell(ctx, out, t, { f: 1319, vel: 0.85, dur: 1.4, rev: 0.4 });
    INSTRUMENTS.bell(ctx, out, t + 0.3, { f: 1047, vel: 0.85, dur: 1.8, rev: 0.45 });
    INSTRUMENTS.vibes(ctx, out, t + 0.3, { f: 523, vel: 0.5, dur: 1.2 });
  },
  /** ★5 C-A-D-E（シリーズの合言葉の旋律） */
  ding5(ctx, out, t) {
    [1047, 880, 1175, 1319].forEach((f, i) => {
      INSTRUMENTS.bell(ctx, out, t + i * 0.2, { f, vel: 0.9, dur: i === 3 ? 2.4 : 1.2, rev: 0.45 });
      INSTRUMENTS.vibes(ctx, out, t + i * 0.2, { f: f / 2, vel: 0.55, dur: 0.6 });
    });
    for (const f of [262, 330, 392, 494, 587]) INSTRUMENTS.pad(ctx, out, t + 0.6, { f, vel: 0.5, dur: 1.6, rev: 0.5 });
  },
  /** 昇格：ちらつき＋上がる音 */
  promote(ctx, out, t) {
    const n = noise(ctx, t, t + 0.7);
    const bp = filter(ctx, 'bandpass', 1200, 1.2);
    const g = route(ctx, n.connect(bp), out, { rev: 0.2 });
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 14; i++) { const tt = t + i * 0.045; g.gain.setValueAtTime(i % 2 ? 0.0001 : 0.18, tt); }
    g.gain.setValueAtTime(0.0001, t + 0.66);
    const o = osc(ctx, 'square', 180, t, t + 0.8);
    o.frequency.exponentialRampToValueAtTime(2400, t + 0.7);
    const g2 = route(ctx, o.connect(filter(ctx, 'lowpass', 3000)), out, { rev: 0.25 });
    adsr(g2.gain, t, 0.06, 0.05, 0.55, 0.12);
  },
  /** 扉が開く */
  door(ctx, out, t) {
    const n = noise(ctx, t, t + 1.1);
    const bp = filter(ctx, 'bandpass', 900, 0.7);
    bp.frequency.exponentialRampToValueAtTime(260, t + 1.0);
    const g = route(ctx, n.connect(bp), out, { rev: 0.25 });
    adsr(g.gain, t, 0.12, 0.15, 0.6, 0.3);
    const o = osc(ctx, 'sine', 95, t, t + 0.3);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.25);
    const g2 = route(ctx, o, out, {});
    perc(g2.gain, t, 0.3, 0.004, 0.25);
  },
  /** 光があふれる（レア度で和音が大きくなる） */
  swell(ctx, out, t, p = {}) {
    const r = fin(p.r, 3);
    const n = noise(ctx, t, t + 1.4);
    const hp = filter(ctx, 'highpass', 600, 0.7);
    hp.frequency.exponentialRampToValueAtTime(7000, t + 1.0);
    const g = route(ctx, n.connect(hp), out, { rev: 0.5 });
    adsr(g.gain, t, 0.08 + r * 0.02, 0.7, 0.1, 0.5);
    const chord = r >= 5 ? [523, 659, 784, 988, 1175] : r >= 4 ? [494, 622, 740, 932] : [523, 659, 784];
    chord.forEach((f, i) => INSTRUMENTS.bell(ctx, out, t + 0.75 + i * 0.03, { f: f * 2, vel: 0.35 + r * 0.06, dur: 1.6, rev: 0.6 }));
  },
  reveal3(ctx, out, t) {
    [1047, 1319, 1568].forEach((f, i) => INSTRUMENTS.pluck(ctx, out, t + i * 0.05, { f, vel: 0.5, rev: 0.3 }));
  },
  reveal4(ctx, out, t, p = {}) {
    const v = p.soft ? 0.4 : 0.6;
    [988, 1245, 1480, 1865].forEach((f, i) => INSTRUMENTS.pluck(ctx, out, t + i * 0.045, { f, vel: v, rev: 0.35 }));
    INSTRUMENTS.bell(ctx, out, t + 0.18, { f: 2489, vel: v * 0.8, dur: 1.2, rev: 0.5 });
  },
  /** ★5 ジャーン */
  reveal5(ctx, out, t) {
    for (const f of [131, 262, 330, 392, 494, 587]) INSTRUMENTS.pad(ctx, out, t, { f, vel: 0.85, dur: 2.2, rev: 0.55 });
    INSTRUMENTS.bass(ctx, out, t, { f: 65, vel: 1, dur: 1.2 });
    INSTRUMENTS.kick(ctx, out, t, { vel: 0.8 });
    [2093, 1760, 2349, 2637].forEach((f, i) => INSTRUMENTS.bell(ctx, out, t + 0.1 + i * 0.12, { f, vel: 0.6, dur: 1.6, rev: 0.55 }));
    const n = noise(ctx, t, t + 1.6);
    const g = route(ctx, n.connect(filter(ctx, 'highpass', 6000, 0.7)), out, { rev: 0.6 });
    perc(g.gain, t, 0.08, 0.01, 1.4);
  },
  /** 点呼の音（p.m は MIDI） */
  roll(ctx, out, t, p = {}) {
    const m = fin(p.m, 72), r = fin(p.r, 3);
    INSTRUMENTS.vibes(ctx, out, t, { m, vel: 0.75, dur: 0.5 });
    INSTRUMENTS.pluck(ctx, out, t, { m: m + 12, vel: 0.25 + (r - 3) * 0.12, rev: 0.3 });
  },
  /** コオロギ 1 回（リリリ） */
  cricket(ctx, out, t) {
    for (let k = 0; k < 3; k++) {
      const tt = t + k * 0.09;
      const o = osc(ctx, 'sine', 4300, tt, tt + 0.08);
      const am = osc(ctx, 'square', 70, tt, tt + 0.08);
      const ag = ctx.createGain(); ag.gain.value = 0.5;
      const m = ctx.createGain(); m.gain.value = 0.5;
      am.connect(ag).connect(m.gain);
      const g = route(ctx, o.connect(m), out, { rev: 0.35, pan: 0.3 });
      perc(g.gain, tt, 0.12, 0.004, 0.06);
    }
  },
  whoosh(ctx, out, t) {
    const n = noise(ctx, t, t + 0.45);
    const lp = filter(ctx, 'lowpass', 400, 0.8);
    lp.frequency.exponentialRampToValueAtTime(6000, t + 0.3);
    const g = route(ctx, n.connect(lp), out, { rev: 0.3 });
    adsr(g.gain, t, 0.18, 0.2, 0.05, 0.15);
  },
  /** ホログラムが組み上がる（ピクセルのぴこぴこ） */
  holo(ctx, out, t) {
    const sc = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];
    for (let i = 0; i < 16; i++) {
      const tt = t + i * 0.08;
      const o = osc(ctx, 'square', mtof(sc[(i * 7) % sc.length]), tt, tt + 0.07);
      const g = route(ctx, o.connect(filter(ctx, 'lowpass', 5000)), out, { rev: 0.2, pan: (i % 3 - 1) * 0.4 });
      perc(g.gain, tt, 0.06, 0.002, 0.06);
    }
  },
  /** トークンを使う・受け取る「シャラン」 */
  coins(ctx, out, t) {
    [2093, 2637, 3136, 4186].forEach((f, i) => INSTRUMENTS.bell(ctx, out, t + i * 0.04, { f, vel: 0.28, dur: 0.6, rev: 0.3 }));
  },
  /** 足りない「ブブー」 */
  buzz(ctx, out, t) {
    for (let i = 0; i < 2; i++) {
      const o = osc(ctx, 'square', 140, t + i * 0.18, t + i * 0.18 + 0.15);
      const g = route(ctx, o.connect(filter(ctx, 'lowpass', 900)), out, {});
      perc(g.gain, t + i * 0.18, 0.12, 0.004, 0.13);
    }
  },
  // ---------------------------------------------------------------- 放置のバグ取り
  /** 画面からバグが飛び出す（小さな電子音） */
  spawn(ctx, out, t) {
    const o = osc(ctx, 'square', 1760, t, t + 0.08);
    o.frequency.exponentialRampToValueAtTime(2640, t + 0.05);
    const g = route(ctx, o.connect(filter(ctx, 'lowpass', 5000)), out, { rev: 0.1, pan: -0.2 });
    perc(g.gain, t, 0.025, 0.002, 0.05);
  },
  /** バグを直した「ぽん」（p.pitch で少しずつ変える） */
  pop(ctx, out, t, p = {}) {
    const k = fin(p.pitch, 1);
    const o = osc(ctx, 'sine', 620 * k, t, t + 0.16);
    o.frequency.exponentialRampToValueAtTime(1240 * k, t + 0.05);
    const g = route(ctx, o, out, { rev: 0.15 });
    perc(g.gain, t, 0.09, 0.003, 0.12);
    INSTRUMENTS.pluck(ctx, out, t + 0.03, { f: 1568 * k, vel: 0.22, rev: 0.2 });
  },
  /** タップで手伝う「ぺしっ」 */
  tapBug(ctx, out, t) {
    const n = noise(ctx, t, t + 0.06);
    const g = route(ctx, n.connect(filter(ctx, 'bandpass', 2400, 1.5)), out, {});
    perc(g.gain, t, 0.18, 0.001, 0.05);
    const o = osc(ctx, 'triangle', 880, t, t + 0.08);
    const g2 = route(ctx, o, out, {});
    perc(g2.gain, t, 0.06, 0.001, 0.06);
  },
  /** タスク完了（C-A-D-E の短いファンファーレ） */
  taskDone(ctx, out, t) {
    [523, 440, 587, 659].forEach((f, i) => INSTRUMENTS.pluck(ctx, out, t + i * 0.09, { f: f * 2, vel: 0.6, rev: 0.3 }));
    for (const f of [262, 330, 392, 523]) INSTRUMENTS.pad(ctx, out, t + 0.36, { f, vel: 0.45, dur: 0.9, rev: 0.4 });
    INSTRUMENTS.bell(ctx, out, t + 0.36, { f: 2093, vel: 0.5, dur: 1.4, rev: 0.5 });
  },
  /** レベルアップ（上がる音） */
  lvup(ctx, out, t) {
    [392, 494, 587, 784, 988, 1175].forEach((f, i) => INSTRUMENTS.pluck(ctx, out, t + i * 0.045, { f, vel: 0.5, rev: 0.25 }));
    INSTRUMENTS.bell(ctx, out, t + 0.27, { f: 1568, vel: 0.5, dur: 1.0, rev: 0.4 });
  },
  /** Clawd をさわった「ぽよん」 */
  boop(ctx, out, t) {
    const o = osc(ctx, 'sine', 520, t, t + 0.3);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.06);
    o.frequency.exponentialRampToValueAtTime(660, t + 0.22);
    const g = route(ctx, o, out, { rev: 0.15 });
    perc(g.gain, t, 0.22, 0.005, 0.24);
  },
};
