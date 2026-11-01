// ホームの画面：タスクの札（番号・進み具合・1 分あたり・修正力）、チームの列、バグの上に出る「+120」、タスク完了の帯、留守のあいだの窓。
import * as THREE from 'three';
import { t, onLangChange } from '../core/i18n.js';
import { BY_ID, RARITIES } from '../game/roster.js';
import { BUGS_PER_TASK } from '../game/idle.js';
import { TOKEN, fmt } from './Chrome.js';

export class HomeUI {
  constructor(root, screens) {
    this.screens = screens;
    this.portraits = {};
    root.insertAdjacentHTML('beforeend', `
<div id="popups" aria-hidden="true"></div>
<div id="home" class="hidden">
  <section class="hm-task">
    <div class="hm-head"><b class="hm-n"></b><span class="hm-name">fix_bugs</span><span class="hm-count"></span></div>
    <div class="hm-bar"><i></i></div>
    <div class="hm-meta"><span class="hm-rate"></span><span class="hm-power"></span></div>
  </section>
  <section class="hm-team">
    <div class="hm-slots"></div>
    <button class="hm-edit" data-act="nav" data-tab="team" data-i18n="home.edit">${t('home.edit')}</button>
  </section>
  <p class="hm-hint" data-i18n="home.hint">${t('home.hint')}</p>
</div>
<div id="taskdone" class="hidden"><b class="td-title"></b><span class="td-bonus"></span></div>`);
    this.el = root.querySelector('#home');
    this.pop = root.querySelector('#popups');
    this.doneEl = root.querySelector('#taskdone');
    this.popPool = [];
    this.active = [];
    screens.addModal('welcome', `<section id="m-welcome" class="modal hidden"><div class="card small wl-card">
      <h2 data-i18n="welcome.title">${t('welcome.title')}</h2>
      <p class="wl-body"></p>
      <p class="wl-tokens"></p>
      <p class="wl-task"></p>
      <p class="wl-wall"></p>
      <button class="primary" data-act="welcomeOk" data-i18n="welcome.ok">${t('welcome.ok')}</button>
    </div></section>`);
    this.m = screens.modals.welcome;
    this._v = new THREE.Vector3();
    onLangChange(() => this.last && this.setTask(this.last));
  }

  setPortraits(p) { this.portraits = p; }
  show(on) { this.el.classList.toggle('hidden', !on); this.pop.classList.toggle('hidden', !on); }

  /** タスクの札：{ task, fixed, perMin, power } */
  setTask(s) {
    this.last = s;
    const q = (sel) => this.el.querySelector(sel);
    q('.hm-n').textContent = `TASK #${s.task}`;
    q('.hm-count').textContent = `${s.fixed}/${BUGS_PER_TASK}`;
    q('.hm-bar i').style.width = `${(s.fixed / BUGS_PER_TASK) * 100}%`;
    q('.hm-rate').innerHTML = `${TOKEN}${t('home.rate', { n: fmt(s.perMin) })}`;
    q('.hm-power').textContent = t('home.power', { n: fmt(s.power) });
  }

  /** チームの列（小さな顔とレベル） */
  setTeam(team, levels) {
    const slots = [];
    for (let i = 0; i < 5; i++) {
      const id = team[i];
      if (!id) { slots.push('<button class="hm-slot empty" data-act="nav" data-tab="team" data-nav-skip>＋</button>'); continue; }
      const r = BY_ID[id].rarity;
      slots.push(`<button class="hm-slot" data-act="nav" data-tab="team" data-r="${r}" data-nav-skip><img alt="" src="${this.portraits[id] || ''}"><small>Lv${levels[id] || 1}</small></button>`);
    }
    this.el.querySelector('.hm-slots').innerHTML = slots.join('');
  }

  /** バグの上に「+120」。毎フレーム、3D の位置を画面に写す */
  popup(pos, text, kind = '') {
    let el = this.popPool.pop();
    if (!el) { el = document.createElement('span'); el.className = 'pop'; }
    el.textContent = text;
    el.dataset.kind = kind;
    this.pop.append(el);
    this.active.push({ el, pos: pos.clone(), t: 0, life: kind === 'lucky' ? 2.2 : 1.1 });
    if (this.active.length > 28) this.drop(0);
  }

  drop(i) {
    const p = this.active.splice(i, 1)[0];
    p.el.remove();
    this.popPool.push(p.el);
  }

  update(dt, camera) {
    const w = innerWidth, h = innerHeight;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { this.drop(i); continue; }
      this._v.copy(p.pos);
      this._v.y += 0.12 + k * 0.35;
      this._v.project(camera);
      if (this._v.z > 1) { p.el.style.opacity = '0'; continue; }
      const x = (this._v.x * 0.5 + 0.5) * w, y = (-this._v.y * 0.5 + 0.5) * h;
      p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - (k - 0.15) * 0.15).toFixed(3)})`;
      p.el.style.opacity = String(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
    }
    if (this.doneT > 0) {
      this.doneT -= dt;
      if (this.doneT <= 0) this.doneEl.classList.add('hidden');
    }
  }

  clearPopups() { while (this.active.length) this.drop(0); }

  taskDone(task, bonus) {
    this.doneEl.querySelector('.td-title').textContent = t('home.done', { n: task });
    this.doneEl.querySelector('.td-bonus').innerHTML = `${TOKEN}+${fmt(bonus)}`;
    this.doneEl.classList.remove('hidden', 'go');
    void this.doneEl.offsetWidth;
    this.doneEl.classList.add('go');
    this.doneT = 2.6;
  }

  fillWelcome(g) {
    const hrs = Math.floor(g.sec / 3600), mins = Math.floor((g.sec % 3600) / 60);
    const away = hrs ? t('welcome.hm', { h: hrs, m: mins }) : t('welcome.m', { m: Math.max(1, mins) });
    this.m.querySelector('.wl-body').textContent = t('welcome.body', { away, n: fmt(g.bugs) });
    this.m.querySelector('.wl-tokens').innerHTML = `${TOKEN}+${fmt(g.tokens)}`;
    this.m.querySelector('.wl-task').textContent = g.tasks ? t('welcome.tasks', { n: g.tasks }) : '';
    this.m.querySelector('.wl-wall').textContent = g.wall ? t('welcome.wall', { n: g.task }) : '';
  }
}

export { RARITIES };
