// クロコレ（CLAWD COLLECTION）。雛形の形（init / step / render / STATES / setState / snapshot）はそのまま。
//
//   title   → タイトル（はじめる）
//   home    → ホーム（62F の窓側。Clawd が机でコードを書くとバグが出て、チームが直す。放置でトークンがたまる）
//   welcome → 留守のあいだの稼ぎ
//   team    → 編成（5 人。特技・レベルアップ。チームは机の前に並ぶ）
//   gacha   → 召喚のトップ（エレベーターの前）。confirm / limit → 確認・トークン不足
//   summon  → 演出（director）。reveal / result → 1 回・10 回の結果。closing → 後片づけ
//   dex / detail / history / rates → 図鑑・詳細（3D）・履歴・提供割合（いまの画面の上に重なる）
//
// 場面は 1 つの部屋：ホームと編成は窓側を、召喚はエレベーターの壁を見る。行き来は短い暗転で、Clawd も机とエレベーターの前を行き来する。
import * as THREE from 'three';
import { events } from '../core/events.js';
import { t } from '../core/i18n.js';
import { Hall } from './scene/hall.js';
import { Office, OFFICE } from './scene/office.js';
import { Fx } from './scene/fx.js';
import { makeEnvironment } from './scene/env.js';
import { CameraRig } from './camera.js';
import { Character } from './models/index.js';
import { BY_ID } from './roster.js';
import { Gacha, COST } from './gacha.js';
import { Director, SPOT, HOME_FACE } from './director.js';
import { Field } from './field.js';
import { autoTeam, offlineGain, applyOffline, TEAM_SIZE, memberStats } from './idle.js';
import { makePortraits } from './portraits.js';
import { GachaUI } from '../ui/GachaUI.js';
import { Chrome } from '../ui/Chrome.js';
import { HomeUI } from '../ui/HomeUI.js';
import { TeamUI } from '../ui/TeamUI.js';

// where：部屋のどちらを見るか（home＝窓側、gacha＝エレベーター）。field：チームの動き（work・lineup・off）。
// base：いまの画面（home・team・gacha）の上に重ねる窓。tab：下のナビで光らせる所
export const STATES = {
  title: { title: true, input: 'menu', music: 'work', where: 'home', field: 'work' },
  home: { input: 'menu', music: 'work', chrome: true, home: true, where: 'home', field: 'work', tab: 'home' },
  welcome: { input: 'menu', modal: 'welcome', chrome: true, home: true, where: 'home', field: 'work', tab: 'home' },
  team: { input: 'menu', music: 'work', chrome: true, team: true, where: 'home', field: 'lineup', tab: 'team' },
  gacha: { input: 'menu', music: 'lounge', chrome: true, gacha: true, where: 'gacha', field: 'off', tab: 'summon' },
  confirm: { input: 'menu', modal: 'confirm', chrome: true, gacha: true, where: 'gacha', field: 'off', tab: 'summon' },
  limit: { input: 'menu', modal: 'limit', base: true },
  rates: { input: 'menu', modal: 'rates', base: true },
  history: { input: 'menu', modal: 'history', base: true },
  dex: { input: 'menu', modal: 'dex', base: true },
  detail: { input: 'menu', modal: 'detail', show: true, field: 'off' },
  summon: { input: 'actions', skip: true, where: 'gacha', field: 'off' },
  reveal: { input: 'menu', where: 'gacha', field: 'off' },
  result: { input: 'menu', modal: 'result', where: 'gacha', field: 'off' },
  closing: { input: 'menu', where: 'gacha', field: 'off' },
};
const BASES = ['home', 'team', 'gacha'];

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Game {
  constructor({ renderer, input, audio, screens, touch, hud }) {
    Object.assign(this, { renderer, input, audio, screens, touch, hud });
    this.gacha = new Gacha();
    this.time = 0;
    this.state = 'title';
    this.base = 'home';
    this.where = null;
    this.force = null;       // 確かめる用：次の抽選の結果を決める
    this.pendingN = 1;
    this.uiT = 0;

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x07080d);
    scene.fog = new THREE.FogExp2(0x0b0d16, 0.03);
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.06, 1200);
    this.rig = new CameraRig(this.camera);
    renderer.setScene(scene, this.camera);
    renderer.setLook({ exposure: 1.05, bloomStrength: 0.62, bloomRadius: 0.55, bloomThreshold: 0.86, vignette: 0.42, saturation: 1.08, contrast: 1.05, grain: 0.022, lift: [0.012, 0.011, 0.024] });
    this.env = makeEnvironment(renderer.renderer);
    scene.environment = this.env;

    this.hall = new Hall();
    scene.add(this.hall.group);
    this.office = new Office();
    scene.add(this.office.group);
    renderer.onQuality = (p) => { this.shadowPreset = p; this.applyShadows(); };
    this.shadowPreset = renderer.preset;
    this.fx = new Fx(scene);

    // 主役の Clawd（62F の作業部屋の Clawd。仕事中なのでヘッドホン）。ホームでは机でコードを書き、召喚ではエレベーターの前へ
    this.main = new Character(BY_ID.general);
    this.main.root.name = 'mainClawd';
    scene.add(this.main.root);

    this.director = new Director(this);
    const uiRoot = document.getElementById('ui');
    this.chrome = new Chrome(uiRoot);
    this.ui = new GachaUI(uiRoot, screens, this.gacha);
    this.ui.home = new HomeUI(uiRoot, screens);
    this.teamUI = new TeamUI(uiRoot, this.gacha);
    this.field = new Field(this);
    renderer.onResize = (w, h) => { this.rig.resize(w, h); this.layout(); };
    this.rig.resize(innerWidth, innerHeight);

    // 画面のタップ：演出を進める・バグを手伝う・Clawd をさわる・詳細で回す
    this.ray = new THREE.Raycaster();
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    addEventListener('pointermove', (e) => this.onPointerMove(e));
    addEventListener('pointerup', () => { this.drag = null; });
    this.ui.nc.addEventListener('click', (e) => { if (!e.target.closest('button')) this.tap(); });
    // 裏に回ったら時刻を残し、戻ったら留守のあいだのぶんを足す
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.gacha.data.lastSeen = Date.now(); this.gacha.save(); }
      else this.catchUp(false);
    });
    addEventListener('pagehide', () => { this.gacha.data.lastSeen = Date.now(); this.gacha.save(); });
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
    this.ui.home.setPortraits(this.portraits);
    this.teamUI.setPortraits(this.portraits);
    this.decorateTitle();
    this.field.setTeam(this.gacha.data.team);
    this.catchUp(true);
    this.reset();
    this.setState('title');
  }

  decorateTitle() {
    const title = this.screens.title;
    title.querySelector('h1').innerHTML = '<span class="tl-en">CLAWD</span><span class="tl-en2">Collection</span><span class="tl-ja" data-i18n="game.title">' + t('game.title') + '</span>';
    title.querySelector('h1').removeAttribute('data-i18n');
    title.querySelector('.tagline').insertAdjacentHTML('afterend', `<p class="tl-what" data-i18n="title.what">${t('title.what')}</p>`);
    title.querySelector('.copyright').insertAdjacentHTML('afterbegin', `<span class="tl-legal" data-i18n="title.legal">${t('title.legal')}</span>`);
    const s = this.screens.modals.settings.querySelector('.card');
    s.querySelector('[data-act="back"]').insertAdjacentHTML('beforebegin',
      `<button class="danger" data-act="wipe" data-i18n="settings.wipe">${t('settings.wipe')}</button><button data-act="toTitleFromSettings" data-i18n="settings.toTitle">${t('settings.toTitle')}</button>`);
    const h = this.screens.modals.howto.querySelector('.card');
    h.querySelector('p').insertAdjacentHTML('afterend', `<p data-i18n="howto.idle">${t('howto.idle')}</p><p data-i18n="howto.rare">${t('howto.rare')}</p><p data-i18n="howto.keys">${t('howto.keys')}</p>`);
  }

  /** 留守のあいだの稼ぎを足す。first：起動したとき（窓で知らせる）。それ以外は短い知らせ */
  catchUp(first) {
    const d = this.gacha.data;
    const now = Date.now();
    const sec = d.lastSeen ? (now - d.lastSeen) / 1000 : 0;
    d.lastSeen = now;
    if (sec < (first ? 60 : 30) || !d.team.length) { this.gacha.save(); return; }
    const g = offlineGain(d.team, d, sec);
    if (g.tokens <= 0) { this.gacha.save(); return; }
    applyOffline(d, g);
    this.gacha.save();
    this.field.refreshStats();
    this.uiDirty = true;
    if (first || sec > 600) { this.welcome = g; if (!first && (this.state === 'home' || this.state === 'team')) this.setState('welcome'); }
    else this.ui.toast(t('welcome.toast', { n: Math.round(g.tokens).toLocaleString('en-US') }));
  }

  reset() {
    this.director.stop();
    this.where = null;
    this.hall.open = 0;
    this.hall.seam = 0;
    this.hall.carIntensity = 0;
    this.hall.setFloor('62', 0);
    this.ui.refresh();
    this.refreshUI();
  }

  // ------------------------------------------------------------ 状態
  setState(s) {
    const S = STATES[s];
    if (!S) throw new Error('状態がありません: ' + s);
    const prev = this.state;
    this[`exit_${prev}`]?.(s);
    this.state = s;
    if (BASES.includes(s)) this.base = s;
    const B = S.base ? STATES[this.base] : S;
    this.screens.showTitle(!!S.title);
    this.hud.show(false);
    this.touch.setVisible(false);
    this.input.mode = S.input || 'menu';
    if (!S.modal) this.screens.closeAll();
    else {
      for (const name of Object.keys(this.screens.modals)) if (name !== S.modal && name !== 'settings' && this.screens.isOpen(name)) { this.screens.closeAll(); break; }
      if (!this.screens.isOpen(S.modal)) this.screens.open(S.modal);
    }
    this.chrome.show(!!(S.chrome || S.base));
    this.chrome.setTab(B.tab || '');
    this.ui.showHome(!!B.gacha && !S.show);
    this.ui.home.show(!!B.home && !S.show);
    this.teamUI.show(!!B.team && !S.show);
    this.ui.showSkip(!!S.skip);
    if (S.music) this.audio.music(S.music);
    this.input.menu.ok = false; // 開いた窓に、開いたときの決定が届かないように
    const where = S.where || B.where;
    if (where && where !== this.where) this.goWhere(where, prev === 'title' || !this.where);
    this.field.setMode(S.field || B.field || 'off');
    this[`enter_${s}`]?.(prev);
    this.layout();
    if (prev !== s) events.emit('state', { from: prev, to: s });
  }

  /** 部屋のどちらを見るか（ホーム＝窓側・机、召喚＝エレベーター）。instant でなければ短い暗転をはさむ */
  goWhere(where, instant = false) {
    const prevWhere = this.where;
    this.where = where;
    const apply = () => {
      const m = this.main;
      m.rig.lookAt(null);
      m.bubble.show(false);
      if (where === 'home') {
        m.root.position.copy(OFFICE.SEAT);
        m.root.rotation.y = Math.PI;
        m.rig.seated = true;
        m.rig.seatK = 1;
        m.rig.walkSpeed = 0;
        m.rig.set('idle');
      } else {
        m.root.position.copy(SPOT.home);
        m.root.rotation.y = HOME_FACE;
        m.rig.seated = false;
        m.rig.seatK = 0;
        m.rig.set('idle');
      }
      this.applyShadows();
      this.viewFor(this.state, 0);
    };
    if (instant || !prevWhere) apply();
    else this.director.transition(apply);
  }

  applyShadows() {
    const p = this.shadowPreset || this.renderer.preset;
    const home = this.where !== 'gacha';
    this.hall.setShadowSize(p.shadowSize, p.shadows && !home);
    this.office.setShadows(p.shadows && home, p.shadowSize);
  }

  start() {
    this.setState(this.welcome ? 'welcome' : 'home');
  }

  enter_title() {
    this.reset();
    this.ui.hideNameCard();
    this.goWhere('home', true);
  }

  enter_home(prev) {
    this.refreshUI();
    if (prev === 'title' || prev === 'welcome') this.viewFor('home', prev === 'title' ? 1.4 : 0.6);
    else if (prev === 'team' || prev === 'detail') this.viewFor('home', 0.8);
  }

  enter_welcome() { this.ui.home.fillWelcome(this.welcome); this.audio.sfx('coins'); }
  exit_welcome() { this.welcome = null; }

  enter_team(prev) {
    this.teamUI.refresh();
    this.field.lineup();
    if (prev === 'home' || prev === 'detail' || prev === 'dex') this.viewFor('team', 0.9);
  }

  exit_team() { this.teamUI.sel = null; }

  enter_gacha(prev) {
    this.ui.refresh();
    if (prev === 'closing') this.viewFor('gacha', 0);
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
    // いま場面にいる人を隠して、1 人だけ前に出す（窓側でもエレベーター側でも、カメラの前に置く）
    this.hidden = [...this.director.cast, this.main].filter((c) => c.root.visible);
    for (const c of this.hidden) c.root.visible = false;
    this.savedCam = { pos: this.rig.pos.clone(), target: this.rig.target.clone(), fov: this.rig.fov };
    const ch = (this.show = new Character(BY_ID[id]));
    const home = this.where === 'home';
    // 窓側では机の横（夜景の前）に立たせる。机の前だと、明るい机にホログラム（光を足して描く）が重なって白くとぶ
    const at = home ? V(SHOW_HOME_X, 0, 3.6) : V(0, 0, 1.25);
    ch.root.position.copy(at);
    ch.root.rotation.y = home ? Math.PI : 0;
    if (ch.loco === 'holo') { ch.rig.reveal = 1.3; ch.root.scale.setScalar(0.62); }
    this.scene.add(ch.root);
    ch.rig.set('joy', 1.6);
    ch.bubble.show(true);
    this.showYaw = (home ? Math.PI : 0) - 0.25;
    const h = Math.min(ch.headY * (ch.loco === 'holo' ? 0.42 : 0.5), 1.0);
    const dir = home ? -1 : 1;
    // 背の高い人ほど離れて撮る。ただしカメラは部屋の中まで（窓側でエレベーターの壁を越えると、かごの中から閉じた扉を写していた）。
    // 届かないぶんは画角を広げて、同じ大きさに写す
    const dist = 1.7 + ch.height * 1.6;
    const d = Math.min(dist, home ? at.z - 0.6 : 6.6 - at.z);
    const fov = (2 * Math.atan(Math.tan((16 * Math.PI) / 180) * (dist / d)) * 180) / Math.PI;
    this.rig.to(V(at.x + 0.12, h + 0.25, at.z + dir * d), V(at.x, h, at.z), fov, 0.6, 'out');
  }

  exit_detail(next) {
    this.show?.dispose();
    this.show = null;
    for (const c of this.hidden || []) c.root.visible = true;
    this.hidden = null;
    if (this.savedCam) this.rig.to(this.savedCam.pos, this.savedCam.target, this.savedCam.fov, 0.5, 'inOut');
  }

  /** カメラの決まった位置（ホーム・編成・召喚） */
  viewFor(state, dur = 1) {
    const aspect = innerWidth / innerHeight;
    const land = aspect >= 1.15;
    const B = STATES[state]?.base ? this.base : state;
    let pos, target, fov;
    if (B === 'team') {
      pos = land ? V(0.25, 1.5, 0.5) : V(0.5, 1.85, 0.4);
      target = land ? V(0.5, 0.42, LINEUP_TARGET_Z) : V(0.5, 0.45, LINEUP_TARGET_Z);
      fov = land ? 48 : 56;
    } else if (B === 'gacha' || this.where === 'gacha') {
      // 横長でも 16:9 より狭い画面（4:3 など）では、右の板に Clawd が隠れないよう画角を広げる
      fov = land ? 46 * Math.min(1.25, Math.max(1, 1.62 / aspect)) : 48;
      pos = land ? V(1.05, 1.08, 4.85) : V(0.72, 1.15, 5.1);
      target = land ? V(0.5, 1.12, 0.7) : V(0.58, 1.12, 0.7);
    } else {
      // 少し上から部屋全体を見下ろす（チームが散らばって働く・休む様子が見えるように）
      pos = land ? V(1.4, 2.7, 0.45) : V(0.95, 3.0, 0.4);
      target = land ? V(0.3, 0.38, 4.3) : V(0.45, 0.4, 4.2);
      fov = land ? 50 : 56;
    }
    if (dur > 0) this.rig.to(pos, target, fov, dur, 'inOut');
    else this.rig.set(pos, target, fov);
  }

  /** 画面の向きと状態から、主役を置く位置を決める */
  layout() {
    const w = innerWidth, h = innerHeight;
    const land = w / h >= 1.15;
    const S = STATES[this.state] || {};
    const B = S.base ? STATES[this.base] : S;
    let fx = 0.5, fy = 0.5;
    if (B.gacha) {
      const free = 1 - (Math.min(430, 0.41 * w) + 16) / w;
      if (land) fx = free * 0.5; else fy = 0.31;
    } else if (B.team) {
      const free = 1 - (Math.min(470, 0.44 * w) + 16) / w;
      if (land) fx = free * 0.5; else fy = 0.19;
    } else if (B.home && !land) fy = 0.5;
    if (S.show) { if (land) fx = 0.3; else fy = 0.27; }
    if (this.ui && !this.ui.nc.classList.contains('hidden')) fy = Math.min(fy, land ? 0.4 : 0.36);
    this.rig.frameWant = { x: fx, y: fy };
    this.rig.minAspect = land ? 1 : B.gacha || B.team ? 0.95 : B.home || this.state === 'title' ? 0.62 : 0.8;
    const L = land ? 'land' : 'port';
    if (document.documentElement.dataset.layout !== L) document.documentElement.dataset.layout = L;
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
      this.refreshUI();
      this.ui.toast(t('refill.done'));
      this.setState(this.base);
      return;
    }
    if (act === 'rates' || act === 'history' || act === 'dex') return this.setState(act);
    if (act === 'close') {
      if (s === 'detail') return this.setState(this.detailReturn || this.base);
      return this.setState(this.base);
    }
    if (act === 'welcomeOk') return this.setState('home');
    if (act === 'skip') return this.director.skip();
    if (act === 'card' || act === 'dexCard') { this.detailId = el.dataset.id; return this.setState('detail'); }
    if (act === 'resultClose') return this.closeResult();
    if (act === 'again1' || act === 'again10') return this.closeResult(act === 'again10' ? 10 : 1);
    if (act === 'nav') return this.goTab(el.dataset.tab);
    // 編成
    if (act === 'pick') { this.teamUI.select(el.dataset.id); this.audio.sfx('ui_move'); this.waveMember(el.dataset.id); return; }
    if (act === 'slot') { this.teamUI.sel = null; this.teamUI.refresh(); return; }
    if (act === 'teamIn' || act === 'teamOut') {
      const id = el.dataset.id;
      const team = this.gacha.data.team.filter((x) => x !== id);
      if (act === 'teamIn' && team.length < TEAM_SIZE) team.push(id);
      this.setTeam(team);
      this.audio.sfx(act === 'teamIn' ? 'ui_ok' : 'ui_back');
      return;
    }
    if (act === 'autoTeam') { this.setTeam(autoTeam(this.gacha.data)); this.audio.sfx('powerup'); return; }
    if (act === 'lvUp') {
      const id = el.dataset.id;
      if (this.gacha.levelUp(id)) {
        this.audio.sfx('lvup');
        this.field.refreshStats();
        this.teamUI.refresh();
        this.refreshUI();
        this.waveMember(id, true);
        this.ui.toast(t('team.lvToast', { name: t(`char.${id}.name`), n: this.gacha.level(id) }));
      } else this.audio.sfx('buzz');
      return;
    }
    if (act === 'wipe') {
      if (!this._wipeArmed) { this._wipeArmed = true; el.textContent = t('settings.wipeSure'); return; }
      this._wipeArmed = false;
      el.textContent = t('settings.wipe');
      this.gacha.resetAll();
      this.ui.setBanner(this.gacha.data.banner);
      this.field.clearBugs();
      this.field.setTeam(this.gacha.data.team);
      this.refreshUI();
      this.ui.toast(t('settings.wiped'));
      return;
    }
    if (act === 'toTitleFromSettings') { this.screens.closeAll(); this.setState('title'); }
  }

  goTab(tab) {
    if (!BASES.includes(this.state) && !STATES[this.state]?.base) return;
    if (tab === 'home') this.setState('home');
    else if (tab === 'team') this.setState('team');
    else if (tab === 'summon') this.setState('gacha');
    else if (tab === 'dex') this.setState('dex');
    else this.ui.toast(t('nav.shopSoon'));
  }

  setTeam(ids) {
    this.gacha.setTeam(ids);
    this.field.setTeam(this.gacha.data.team);
    if (this.state === 'team') this.field.lineup();
    this.teamUI.refresh();
    this.refreshUI();
  }

  /** 編成の画面で選んだ人に手を振らせる */
  waveMember(id, joy = false) {
    const m = this.field.members.find((x) => x.id === id);
    if (!m) return;
    m.ch.rig.set(joy ? 'joy' : 'wave', 1.2);
    m.ch.bubble.say(null, 0.28, 1.3);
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
    // チームに空きがあれば、出てきた人を入れておく（強い順）
    const d = this.gacha.data;
    if (d.team.length < TEAM_SIZE) {
      const got = [...pull.results, ...(pull.extra ? [pull.extra] : [])].map((r) => r.id).filter((id, i, a) => a.indexOf(id) === i && !d.team.includes(id));
      got.sort((a, b) => memberStats(b, d).work - memberStats(a, d).work);
      const team = [...d.team];
      for (const id of got) if (team.length < TEAM_SIZE && memberStats(id, d).canCatch) team.push(id);
      if (team.length !== d.team.length) { this.gacha.setTeam(team); this.field.setTeam(this.gacha.data.team); }
    }
    this.audio.sfx('coins');
    this.ui.refresh();
    this.refreshUI();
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
      this.viewFor('gacha', 0);
      if (again) {
        if (this.gacha.canAfford(again)) this.startPull(again);
        else { this.ui.fillLimit('limit'); this.audio.sfx('buzz'); this.setState('limit'); }
      }
    });
  }

  tap() { if (this.state === 'summon') this.director.tap(); }

  /** ゲームパッド・キーボードで選ぶ相手（窓が開いていないとき） */
  navContainer() {
    if (this.state === 'gacha') return this.navGroup('gacha', [this.ui.el, this.chrome.el]);
    if (this.state === 'home') return this.navGroup('home', [this.ui.home.el, this.chrome.el]);
    if (this.state === 'team') return this.navGroup('team', [this.teamUI.el, this.chrome.el]);
    if (this.state === 'reveal') return this.ui.nc;
    return null; // 演出の中は決定＝先へ、もどる＝SKIP（update_summon）
  }

  /** いくつかの要素を、MenuNav から 1 つの画面として見せる（同じ物を返す。MenuNav は画面ごとに選んでいた所を覚える） */
  navGroup(key, els) {
    this._nav ??= {};
    return (this._nav[key] ??= {
      querySelectorAll: (sel) => els.flatMap((e) => [...e.querySelectorAll(sel)]),
      querySelector: (sel) => els.map((e) => e.querySelector(sel)).find(Boolean) || null,
    });
  }

  rayFrom(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(p, this.camera);
    return this.ray;
  }

  onPointerDown(e) {
    this.audio.unlock();
    if (this.state === 'summon') { this.tap(); return; }
    if (this.state === 'detail') { this.drag = { x: e.clientX, yaw: this.showYaw }; return; }
    if (this.state === 'home' || this.state === 'gacha' || this.state === 'title' || this.state === 'team') {
      const ray = this.rayFrom(e);
      if (this.state === 'home' && this.field.tap(ray)) return;
      if (ray.intersectObject(this.main.root, true).length) { this.pokeMain(); return; }
      for (const m of this.field.members) {
        if (m.ch.root.visible && ray.intersectObject(m.ch.root, true).length) {
          if (this.state === 'team') { this.teamUI.select(m.id); this.audio.sfx('ui_move'); }
          this.waveMember(m.id);
          this.audio.sfx('boop');
          return;
        }
      }
    }
  }

  onPointerMove(e) {
    if (!this.drag || this.state !== 'detail') return;
    this.showYaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.012;
  }

  pokeMain() {
    const m = this.main;
    m.rig.set(Math.random() < 0.5 ? 'joy' : 'wave', 1.4);
    m.bubble.say(null, 0.3, 1.5);
    this.audio.sfx('boop');
  }

  // ------------------------------------------------------------ 稼ぎ
  onEarn() { this.uiDirty = true; }

  onTaskDone(task, bonus) {
    this.uiDirty = true;
    this.office.log(`TASK #${task} done  +${bonus}`);
    this.main.rig.set('joy', 1.6);
    if (this.where === 'home' && this.state !== 'title') {
      this.ui.home.taskDone(task, bonus);
      this.fx.confettiRain(V(0.5, 0, 3.2), { count: 140, width: 3.6, height: 2.4 });
      this.audio.sfx('taskDone');
      for (const m of this.field.members) m.ch.rig.set('joy', 1.4);
    }
  }

  /** トークン・タスク・チームの表示をそろえる */
  refreshUI() {
    const d = this.gacha.data;
    const r = this.field.rate || { tokensPerSec: 0, power: 0 };
    this.chrome.setTokens(d.tokens);
    this.chrome.setRate(r.tokensPerSec * 60);
    this.ui.home.setTask({ task: d.task, fixed: d.fixed, perMin: r.tokensPerSec * 60, power: r.power });
    this.ui.home.setTeam(d.team, d.levels);
    this.office.setTask(d.task, d.fixed, r.tokensPerSec * 60);
    this.uiDirty = false;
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
    if (this.backPressed() && this.screens.back()) this.audio.sfx('ui_back');
    const k = this.time * 0.08;
    const land = innerWidth / innerHeight >= 1.15;
    // 机の Clawd と窓の夜景を、ゆっくり回りこみながら
    const a = 0.55 + Math.sin(k) * 0.35;
    if (!this.rig.moving) this.rig.set(V(0.5 + Math.sin(a) * 3.2, 1.25 + Math.sin(k * 1.3) * 0.06, 5.65 - Math.cos(a) * 3.2), V(0.35, 0.95, 5.9), land ? 44 : 54);
  }

  /** もどる（Backspace・B）か、Esc・Start */
  backPressed() { const m = this.input.menu; return m.back || m.start || this.input.pressed('pause'); }

  updateBase() {
    const back = this.backPressed();
    if (back && !this.screens.top) { this.screens.open('settings'); return; }
    if (back && this.screens.top) { this.screens.back(); this.audio.sfx('ui_back'); }
  }
  update_gacha() { this.updateBase(); }
  update_home() { this.updateBase(); }
  update_team() { this.updateBase(); }

  updateModal(name) {
    if (!this.screens.isOpen(name)) { this.setState(name === 'detail' ? this.detailReturn || this.base : this.base); return; }
    if (this.backPressed()) {
      if (this.screens.top !== this.screens.modals[name]) { this.screens.back(); return; }
      this.audio.sfx('ui_back');
      this.onAction(name === 'welcome' ? 'welcomeOk' : 'close');
    }
  }
  update_confirm() { this.updateModal('confirm'); }
  update_limit() { this.updateModal('limit'); }
  update_rates() { this.updateModal('rates'); }
  update_history() { this.updateModal('history'); }
  update_dex() { this.updateModal('dex'); }
  update_welcome() { this.updateModal('welcome'); }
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
    this.field.update(dt);
    this.layout();
    // 曲に合わせて Clawd が揺れる（立っているとき）
    const seq = this.audio.seq;
    const m = this.main;
    if (seq?.playing && this.audio.ctx && !m.rig.seated) {
      const beats = (this.audio.ctx.currentTime - seq.t0) / (seq.stepDur * 4);
      m.rig.beat = beats;
      m.rig.groove += (1 - m.rig.groove) * Math.min(1, dt * 2);
    } else m.rig.groove *= Math.max(0, 1 - dt * 2);
    // 机の Clawd も、ときどき伸びをする（Flow Desk の休憩の伸び）
    if (m.rig.seated && this.where === 'home') {
      this.mainBreakT = (this.mainBreakT ?? 30) - dt;
      if (this.mainBreakT <= 0) {
        this.mainBreakT = 40 + Math.random() * 35;
        m.rig.set('stretch', 2.4);
        m.bubble.say(Math.random() < 0.5 ? 'coffee' : null, 0.26, 2.2);
      }
    }
    m.update(dt);
    this.hall.update(dt);
    this.office.update(dt);
    this.rig.update(dt);
    this.chrome.update(dt);
    this.ui.home.update(dt, this.camera);
    this.uiT -= dt;
    if (this.uiDirty && this.uiT <= 0) { this.uiT = 0.2; this.refreshUI(); if (this.state === 'team') this.teamUI.fillDetail(); }
    const bufH = innerHeight * this.renderer.pixelRatio;
    this.fx.setPixelScale(bufH / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)));
    this.renderer.setFx({ time: this.time });
  }

  render(dt) { this.renderer.render(dt); }

  snapshot() {
    const d = this.gacha.data;
    return {
      state: this.state,
      base: this.base,
      where: this.where,
      tokens: Math.round(d.tokens),
      pity: d.pity,
      pulls: d.pulls,
      banner: this.ui.banner,
      owned: Object.keys(d.owned).length,
      task: d.task, fixed: d.fixed,
      team: d.team,
      field: this.field.snapshot(),
      director: this.director.snapshot(),
      last: this.lastPull ? { n: this.lastPull.n, ids: this.lastPull.results.map((r) => r.id), extra: !!this.lastPull.extra, promote: this.lastPull.promote } : null,
    };
  }

  /** __dev.goto('summon', { n, ids, secret, promote }) から */
  devSummon(opts = {}) {
    const n = opts.n || 1;
    if (this.state !== 'gacha') { this.reset(); this.setState('gacha'); this.goWhere('gacha', true); this.viewFor('gacha', 0); }
    this.gacha.data.tokens = Math.max(this.gacha.data.tokens, COST[n]);
    this.startPull(n, opts.ids || opts.secret || opts.promote ? { ids: opts.ids, secret: !!opts.secret, promote: opts.promote } : null);
    return this.state;
  }

  /** 確かめる用：sec 秒留守にしていたことにする */
  devAway(sec) {
    this.gacha.data.lastSeen = Date.now() - sec * 1000;
    this.catchUp(true);
    if (this.welcome) this.setState('welcome');
    return this.welcome;
  }
}

const LINEUP_TARGET_Z = 4.45;
const SHOW_HOME_X = -1.5; // 図鑑の詳細を窓側で見せる所（机の横）
