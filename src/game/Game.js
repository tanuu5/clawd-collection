// クロコレ（CLAWD COLLECTION）のガチャ。雛形の形（init / step / render / STATES / setState / snapshot）はそのまま。
//
//   title   → タイトル（はじめる）
//   gacha   → ガチャのトップ（62F のエレベーターの前。Clawd が待っている）
//   confirm → 「トークンを使って呼びますか？」   limit → トークンが足りない／補充
//   summon  → 演出（director）。SKIP・タップで進む
//   reveal  → 1 回の結果（名前の札と「もう1回」「とじる」）   result → 10 回の結果（カードの一覧）
//   closing → 後片づけ（暗転して元の場面へ）
//   dex / detail / history / rates → 図鑑・詳細（3D で回せる）・履歴・提供割合
import * as THREE from 'three';
import { events } from '../core/events.js';
import { t } from '../core/i18n.js';
import { Hall } from './scene/hall.js';
import { Fx } from './scene/fx.js';
import { makeEnvironment } from './scene/env.js';
import { CameraRig } from './camera.js';
import { Character } from './models/index.js';
import { BY_ID, BANNER_BY_ID } from './roster.js';
import { Gacha, COST } from './gacha.js';
import { Director, SPOT, HOME_FACE } from './director.js';
import { makePortraits } from './portraits.js';
import { GachaUI } from '../ui/GachaUI.js';

export const STATES = {
  title: { title: true, input: 'menu', music: 'lounge' },
  gacha: { input: 'menu', music: 'lounge', home: true },
  confirm: { input: 'menu', modal: 'confirm', home: true },
  limit: { input: 'menu', modal: 'limit', home: true },
  rates: { input: 'menu', modal: 'rates', home: true },
  history: { input: 'menu', modal: 'history', home: true },
  dex: { input: 'menu', modal: 'dex', home: true },
  detail: { input: 'menu', modal: 'detail', show: true },
  summon: { input: 'actions', skip: true },
  reveal: { input: 'menu' },
  result: { input: 'menu', modal: 'result' },
  closing: { input: 'menu' },
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Game {
  constructor({ renderer, input, audio, screens, touch, hud }) {
    Object.assign(this, { renderer, input, audio, screens, touch, hud });
    this.gacha = new Gacha();
    this.time = 0;
    this.state = 'title';
    this.force = null;       // 確かめる用：次の抽選の結果を決める
    this.pendingN = 1;

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x07080d);
    scene.fog = new THREE.FogExp2(0x0b0d16, 0.03);
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.05, 60);
    this.rig = new CameraRig(this.camera);
    renderer.setScene(scene, this.camera);
    renderer.setLook({ exposure: 1.05, bloomStrength: 0.62, bloomRadius: 0.55, bloomThreshold: 0.86, vignette: 0.42, saturation: 1.08, contrast: 1.05, grain: 0.022, lift: [0.012, 0.011, 0.024] });
    this.env = makeEnvironment(renderer.renderer);
    scene.environment = this.env;

    this.hall = new Hall();
    scene.add(this.hall.group);
    renderer.onQuality = (p) => this.hall.setShadowSize(p.shadowSize, p.shadows);
    renderer.onQuality(renderer.preset);
    this.fx = new Fx(scene);

    // 主役の Clawd（62F の作業部屋の Clawd。仕事中なのでヘッドホン）
    this.main = new Character(BY_ID.general);
    this.main.root.name = 'mainClawd';
    scene.add(this.main.root);

    this.director = new Director(this);
    this.ui = new GachaUI(document.getElementById('ui'), screens, this.gacha);
    renderer.onResize = (w, h) => { this.rig.resize(w, h); this.layout(); };
    this.rig.resize(innerWidth, innerHeight);

    // 画面のタップ：演出を進める・Clawd をさわる・詳細で回す
    this.ray = new THREE.Raycaster();
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    addEventListener('pointermove', (e) => this.onPointerMove(e));
    addEventListener('pointerup', () => { this.drag = null; });
    this.ui.nc.addEventListener('click', (e) => { if (!e.target.closest('button')) this.tap(); });
  }

  async init() {
    await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 2500))]);
    try {
      this.portraits = await makePortraits();
    } catch (e) {
      console.warn('[portraits]', e);
      this.portraits = {};
    }
    this.ui.setPortraits(this.portraits);
    this.decorateTitle();
    this.reset();
    this.setState('title');
  }

  decorateTitle() {
    const title = this.screens.title;
    title.querySelector('h1').innerHTML = '<span class="tl-en">CLAWD</span><span class="tl-en2">Collection</span><span class="tl-ja" data-i18n="game.title">' + t('game.title') + '</span>';
    title.querySelector('h1').removeAttribute('data-i18n');
    title.querySelector('.tagline').insertAdjacentHTML('afterend', `<p class="tl-what" data-i18n="title.what">${t('title.what')}</p>`);
    title.querySelector('.copyright').insertAdjacentHTML('afterbegin', `<span class="tl-legal" data-i18n="title.legal">${t('title.legal')}</span>`);
    // 設定の窓に「記録を消す」「タイトルへ」
    const s = this.screens.modals.settings.querySelector('.card');
    s.querySelector('[data-act="back"]').insertAdjacentHTML('beforebegin',
      `<button class="danger" data-act="wipe" data-i18n="settings.wipe">${t('settings.wipe')}</button><button data-act="toTitleFromSettings" data-i18n="settings.toTitle">${t('settings.toTitle')}</button>`);
    // あそびかた
    const h = this.screens.modals.howto.querySelector('.card');
    h.querySelector('p').insertAdjacentHTML('afterend', `<p data-i18n="howto.rare">${t('howto.rare')}</p><p data-i18n="howto.keys">${t('howto.keys')}</p>`);
  }

  reset() {
    this.director.stop();
    const m = this.main;
    m.root.position.copy(SPOT.home);
    m.root.rotation.y = HOME_FACE;
    m.root.visible = true;
    m.rig.set('idle');
    m.rig.lookAt(null);
    this.hall.open = 0;
    this.hall.seam = 0;
    this.hall.carIntensity = 0;
    this.hall.setFloor('62', 0);
    this.ui.refresh();
  }

  // ------------------------------------------------------------ 状態
  setState(s) {
    const S = STATES[s];
    if (!S) throw new Error('状態がありません: ' + s);
    const prev = this.state;
    this[`exit_${prev}`]?.(s);
    this.state = s;
    this.screens.showTitle(!!S.title);
    this.hud.show(false);
    this.touch.setVisible(false);
    this.input.mode = S.input || 'menu';
    if (!S.modal) this.screens.closeAll();
    else {
      // ほかの状態の窓が開いていれば閉じてから
      for (const name of Object.keys(this.screens.modals)) if (name !== S.modal && name !== 'settings' && this.screens.isOpen(name)) { this.screens.closeAll(); break; }
      if (!this.screens.isOpen(S.modal)) this.screens.open(S.modal);
    }
    this.ui.showHome(!!S.home);
    this.ui.showSkip(!!S.skip);
    if (S.music) this.audio.music(S.music);
    this.input.menu.ok = false; // 開いた窓に、開いたときの決定が届かないように
    this[`enter_${s}`]?.(prev);
    this.layout();
    if (prev !== s) events.emit('state', { from: prev, to: s });
  }

  start() { this.setState('gacha'); }

  enter_title() {
    this.reset();
    this.ui.hideNameCard();
  }

  enter_gacha(prev) {
    this.ui.refresh();
    if (prev === 'title' || prev === 'closing') this.homeCamera(prev === 'title' ? 1.6 : 0);
  }

  enter_summon() {
    this.audio.stopMusic(0.5);
    this.ui.hideNameCard();
  }

  enter_result() { this.ui.hideNameCard(); }

  enter_dex() { this.ui.fillDex(); }
  enter_history() { this.ui.fillHistory(); }
  enter_rates() { this.ui.fillRates(); }

  enter_detail(prev) {
    this.detailReturn = prev === 'detail' ? this.detailReturn : prev;
    const id = this.detailId;
    this.ui.fillDetail(id);
    this.gacha.markSeen(id);
    // いま場面にいる人を隠して、1 人だけ前に出す
    this.hidden = [...this.director.cast, this.main].filter((c) => c.root.visible);
    for (const c of this.hidden) c.root.visible = false;
    this.savedCam = { pos: this.rig.pos.clone(), target: this.rig.target.clone(), fov: this.rig.fov };
    const ch = (this.show = new Character(BY_ID[id]));
    ch.root.position.set(0, 0, 1.25);
    if (ch.loco === 'holo') { ch.rig.reveal = 1.3; ch.root.scale.setScalar(0.62); }
    this.scene.add(ch.root);
    ch.rig.set('joy', 1.6);
    ch.bubble.show(true);
    this.showYaw = -0.25;
    const h = Math.min(ch.headY * (ch.loco === 'holo' ? 0.42 : 0.5), 1.0);
    const dist = 1.7 + ch.height * 1.6;
    this.rig.to(V(0.12, h + 0.25, 1.25 + dist), V(0, h, 1.25), 32, 0.6, 'out');
    this.hall.dim = 0.85;
  }

  exit_detail() {
    this.show?.dispose();
    this.show = null;
    for (const c of this.hidden || []) c.root.visible = true;
    this.hidden = null;
    if (this.savedCam) this.rig.to(this.savedCam.pos, this.savedCam.target, this.savedCam.fov, 0.5, 'inOut');
  }

  /** 画面の向きと状態から、主役を置く位置を決める */
  layout() {
    const w = innerWidth, h = innerHeight;
    const land = w / h >= 1.15;
    const S = STATES[this.state] || {};
    let fx = 0.5, fy = 0.5;
    if (S.home || this.state === 'title') {
      // 右の板（幅 min(430px, 41vw)）を除いた左の空きの、真ん中より少し左に
      const free = 1 - (Math.min(430, 0.41 * w) + 16) / w;
      if (land) fx = this.state === 'title' ? 0.5 : free * 0.5;
      else fy = this.state === 'title' ? 0.5 : 0.31;
    } else if (S.show) {
      if (land) fx = 0.3; else fy = 0.27;
    }
    // 名前の札が出ているときは、主役を上へ（札に隠れないように）
    if (this.ui && !this.ui.nc.classList.contains('hidden')) fy = Math.min(fy, land ? 0.4 : 0.36);
    this.rig.frameWant = { x: fx, y: fy };
    this.rig.minAspect = land ? 1 : S.home ? 0.95 : 0.8;
    const L = land ? 'land' : 'port';
    if (document.documentElement.dataset.layout !== L) document.documentElement.dataset.layout = L;
  }

  homeCamera(dur = 1.2) {
    const aspect = innerWidth / innerHeight;
    const land = aspect >= 1.15;
    // 横長でも 16:9 より狭い画面（4:3 など）では、右の板に Clawd が隠れないよう画角を広げる
    const fov = land ? 40 * Math.min(1.3, Math.max(1, 1.62 / aspect)) : 42;
    const pos = land ? V(1.15, 1.05, 5.5) : V(0.75, 1.15, 6.4);
    const target = land ? V(0.5, 1.12, 0.7) : V(0.58, 1.12, 0.7);
    if (dur > 0) this.rig.to(pos, target, fov, dur, 'inOut');
    else this.rig.set(pos, target, fov);
  }

  // ------------------------------------------------------------ 操作
  onAction(act, el) {
    const s = this.state;
    if (act === 'banner') { this.ui.setBanner(el.dataset.id); this.audio.sfx('ui_move'); return; }
    if (act === 'pull1' || act === 'pull10') return this.requestPull(act === 'pull10' ? 10 : 1);
    if (act === 'confirmPull') return this.startPull(this.pendingN);
    if (act === 'refill') { this.ui.fillLimit('refill'); this.setState('limit'); return; }
    if (act === 'doRefill') {
      this.gacha.refill();
      this.audio.sfx('coins');
      this.ui.refresh();
      this.ui.toast(t('refill.done'));
      this.setState('gacha');
      return;
    }
    if (act === 'rates' || act === 'history' || act === 'dex') return this.setState(act);
    if (act === 'close') {
      if (s === 'detail') return this.setState(this.detailReturn || 'gacha');
      return this.setState('gacha');
    }
    if (act === 'skip') return this.director.skip();
    if (act === 'card' || act === 'dexCard') { this.detailId = el.dataset.id; return this.setState('detail'); }
    if (act === 'resultClose') return this.closeResult();
    if (act === 'again1' || act === 'again10') return this.closeResult(act === 'again10' ? 10 : 1);
    if (act === 'nav') {
      const tab = el.dataset.tab;
      if (tab === 'dex') return this.setState('dex');
      if (tab !== 'summon') this.ui.toast(t('nav.toast'));
      return;
    }
    if (act === 'wipe') {
      if (!this._wipeArmed) { this._wipeArmed = true; el.textContent = t('settings.wipeSure'); return; }
      this._wipeArmed = false;
      el.textContent = t('settings.wipe');
      this.gacha.resetAll();
      this.ui.setBanner(this.gacha.data.banner);
      this.ui.toast(t('settings.wiped'));
      return;
    }
    if (act === 'toTitleFromSettings') { this.screens.closeAll(); this.setState('title'); }
  }

  requestPull(n) {
    if (this.state !== 'gacha') return;
    if (!this.gacha.canAfford(n)) { this.ui.fillLimit('limit'); this.audio.sfx('buzz'); this.setState('limit'); return; }
    this.pendingN = n;
    this.ui.fillConfirm(n);
    this.setState('confirm');
  }

  /** 引いて、演出を始める。force：確かめる用（{ ids, secret, promote: '4>5' }） */
  startPull(n, force = this.force) {
    const pull = this.gacha.pull(this.ui.banner, n, Math.random, force);
    this.force = null;
    if (!pull) { this.ui.fillLimit('limit'); this.setState('limit'); return; }
    // 昇格の演出（★5 のとき 3 割、★4 のとき 2 割5分。結果は変わらない）
    pull.promote = null;
    const m = pull.maxRarity;
    if (force?.promote) { const [a, b] = force.promote.split('>').map(Number); pull.promote = { from: a, to: b }; }
    else if (m === 5 && Math.random() < 0.3) pull.promote = { from: 4, to: 5 };
    else if (m === 4 && Math.random() < 0.25) pull.promote = { from: 3, to: 4 };
    this.lastPull = pull;
    this.audio.sfx('coins');
    this.ui.refresh();
    this.setState('summon');
    this.director.start(pull);
  }

  /** 演出が終わった（director から） */
  onSummonDone() {
    const p = this.lastPull;
    if (p.n === 1 && !p.extra) this.setState('reveal');
    else { this.ui.fillResult(p); this.setState('result'); }
    this.ui.refresh();
  }

  closeResult(again = 0) {
    if (this.state !== 'reveal' && this.state !== 'result') return;
    this.ui.hideNameCard();
    this.setState('closing');
    this.director.finish(() => {
      this.setState('gacha');
      this.homeCamera(0);
      if (again) {
        if (this.gacha.canAfford(again)) this.startPull(again);
        else { this.ui.fillLimit('limit'); this.audio.sfx('buzz'); this.setState('limit'); }
      }
    });
  }

  tap() { if (this.state === 'summon') this.director.tap(); }

  /** ゲームパッド・キーボードで選ぶ相手（窓が開いていないとき） */
  navContainer() {
    if (this.state === 'gacha') return this.ui.el;
    if (this.state === 'reveal') return this.ui.nc;
    return null; // 演出の中は決定＝先へ、もどる＝SKIP（update_summon）
  }

  onPointerDown(e) {
    this.audio.unlock();
    if (this.state === 'summon') { this.tap(); return; }
    if (this.state === 'detail') { this.drag = { x: e.clientX, yaw: this.showYaw }; return; }
    if (this.state === 'gacha' || this.state === 'title') {
      // Clawd をさわると喜ぶ
      const r = this.renderer.domElement.getBoundingClientRect();
      const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(p, this.camera);
      if (this.ray.intersectObject(this.main.root, true).length) this.pokeMain();
    }
  }

  onPointerMove(e) {
    if (!this.drag || this.state !== 'detail') return;
    this.showYaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.012;
  }

  pokeMain() {
    const m = this.main;
    m.rig.set(Math.random() < 0.5 ? 'joy' : 'wave', 1.4);
    m.bubble.show(true, 0.3);
    clearTimeout(this._bubbleT);
    this._bubbleT = setTimeout(() => m.bubble.show(false), 1500);
    this.audio.sfx('boop');
  }

  // ------------------------------------------------------------ 1 コマ
  step(dt) {
    const input = this.input;
    input.update(dt);
    this.time += dt;
    this[`update_${this.state}`]?.(dt);
    this.updateWorld(dt);
    this.audio.listen(this.camera);
    this.audio.tick(dt);
    input.endFrame();
  }

  update_title(dt) {
    if (this.input.menu.back && this.screens.back()) this.audio.sfx('ui_back');
    const k = this.time * 0.08;
    const land = innerWidth / innerHeight >= 1.15;
    if (!this.rig.moving) this.rig.set(V(-0.5 + Math.sin(k) * 0.5, 1.4 + Math.sin(k * 1.3) * 0.08, land ? 5.4 : 6.2), V(0.4, 1.2, 0.3), land ? 44 : 46);
  }

  /** もどる（Backspace・B）か、Esc・Start */
  backPressed() { const m = this.input.menu; return m.back || m.start || this.input.pressed('pause'); }

  update_gacha() {
    const back = this.backPressed();
    if (back && !this.screens.top) { this.screens.open('settings'); return; }
    if (back && this.screens.top) { this.screens.back(); this.audio.sfx('ui_back'); }
  }

  updateModal(name) {
    if (!this.screens.isOpen(name)) { this.setState(name === 'detail' ? this.detailReturn || 'gacha' : 'gacha'); return; }
    if (this.backPressed()) {
      if (this.screens.top !== this.screens.modals[name]) { this.screens.back(); return; }
      this.audio.sfx('ui_back');
      this.onAction('close');
    }
  }
  update_confirm() { this.updateModal('confirm'); }
  update_limit() { this.updateModal('limit'); }
  update_rates() { this.updateModal('rates'); }
  update_history() { this.updateModal('history'); }
  update_dex() { this.updateModal('dex'); }
  update_detail(dt) {
    this.updateModal('detail');
    if (!this.show) return;
    if (!this.drag) this.showYaw += dt * 0.35;
    if (this.input.menu.left) this.showYaw -= 0.3;
    if (this.input.menu.right) this.showYaw += 0.3;
    this.show.root.rotation.y = this.showYaw;
    this.show.update(dt);
  }

  update_summon() {
    if (this.backPressed()) { this.director.skip(); return; }
    if (this.input.menu.ok || this.input.pressed('confirm')) this.tap();
  }

  update_reveal() {
    if (this.backPressed()) this.closeResult();
  }

  update_result() {
    if (!this.screens.isOpen('result')) { this.closeResult(); return; }
    if (this.backPressed()) {
      if (this.screens.top !== this.screens.modals.result) { this.screens.back(); return; }
      this.closeResult();
    }
  }

  updateWorld(dt) {
    this.director.update(dt);
    this.layout();
    // 曲に合わせて Clawd が揺れる
    const seq = this.audio.seq;
    const m = this.main;
    if (seq?.playing && this.audio.ctx) {
      const beats = (this.audio.ctx.currentTime - seq.t0) / (seq.stepDur * 4);
      m.rig.beat = beats;
      m.rig.groove += (1 - m.rig.groove) * Math.min(1, dt * 2);
    } else m.rig.groove *= Math.max(0, 1 - dt * 2);
    m.update(dt);
    this.hall.update(dt);
    this.rig.update(dt);
    // 光の粒の大きさ（画面の縦の画素と画角から）
    const bufH = innerHeight * this.renderer.pixelRatio;
    this.fx.setPixelScale(bufH / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)));
    this.renderer.setFx({ time: this.time });
  }

  render(dt) { this.renderer.render(dt); }

  snapshot() {
    const d = this.gacha.data;
    return {
      state: this.state,
      tokens: d.tokens,
      pity: d.pity,
      pulls: d.pulls,
      banner: this.ui.banner,
      owned: Object.keys(d.owned).length,
      director: this.director.snapshot(),
      last: this.lastPull ? { n: this.lastPull.n, ids: this.lastPull.results.map((r) => r.id), extra: !!this.lastPull.extra, promote: this.lastPull.promote } : null,
    };
  }

  /** __dev.goto('summon', { n, ids, secret, promote }) から */
  devSummon(opts = {}) {
    const n = opts.n || 1;
    if (this.state !== 'gacha') { this.reset(); this.setState('gacha'); this.homeCamera(0); }
    this.gacha.data.tokens = Math.max(this.gacha.data.tokens, COST[n]);
    this.startPull(n, opts.ids || opts.secret || opts.promote ? { ids: opts.ids, secret: !!opts.secret, promote: opts.promote } : null);
    return this.state;
  }
}
