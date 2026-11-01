// 編成の画面：5 人の枠、持っているキャラの一覧、選んだキャラの詳しいこと（特技・強さ・レベルアップ・入れる／外す）、おまかせ。
// 3D の部屋では、チームが机の前に並ぶ（field の lineup）。
import { t, onLangChange } from '../core/i18n.js';
import { BY_ID, RARITIES, DEX_ORDER } from '../game/roster.js';
import { TEAM_SIZE, LV_MAX, memberStats, teamMods, teamRate, rankOf } from '../game/idle.js';
import { TOKEN, fmt } from './Chrome.js';

const stars = (r) => (r === 6 ? '？' : '★'.repeat(r));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class TeamUI {
  constructor(root, gacha) {
    this.gacha = gacha;
    this.portraits = {};
    this.sel = null;
    root.insertAdjacentHTML('beforeend', `
<div id="team" class="hidden">
  <section class="tm-panel">
    <header class="tm-head"><h2 data-i18n="team.title">${t('team.title')}</h2><span class="tm-sum"></span></header>
    <div class="tm-slots"></div>
    <div class="tm-detail"></div>
    <div class="tm-bar"><span data-i18n="team.owned">${t('team.owned')}</span><button data-act="autoTeam" data-i18n="team.auto">${t('team.auto')}</button></div>
    <div class="tm-roster" data-scroll></div>
  </section>
</div>`);
    this.el = root.querySelector('#team');
    onLangChange(() => this.refresh());
  }

  setPortraits(p) { this.portraits = p; }
  show(on) { this.el.classList.toggle('hidden', !on); if (on) this.refresh(); }
  get data() { return this.gacha.data; }

  refresh() {
    const d = this.data;
    const team = d.team;
    const rate = teamRate(team, d);
    this.el.querySelector('.tm-sum').innerHTML = `${t('team.power', { n: fmt(rate.power) })} ・ ${TOKEN}${t('home.rate', { n: fmt(rate.tokensPerSec * 60) })}`;
    // 枠
    const slots = [];
    for (let i = 0; i < TEAM_SIZE; i++) {
      const id = team[i];
      if (!id) { slots.push(`<button class="tm-slot empty" data-act="slot" data-i="${i}"><span>＋</span></button>`); continue; }
      const r = BY_ID[id].rarity;
      slots.push(`<button class="tm-slot ${this.sel === id ? 'sel' : ''}" data-act="pick" data-id="${id}" data-r="${r}">
        <img alt="" src="${this.portraits[id] || ''}"><small>Lv${d.levels[id] || 1}</small></button>`);
    }
    this.el.querySelector('.tm-slots').innerHTML = slots.join('');
    // 持っているキャラ（強い順。チームの人は印）
    const mods = teamMods(team);
    const owned = DEX_ORDER.filter((id) => d.owned[id] > 0)
      .map((id) => ({ id, s: memberStats(id, d, mods) }))
      .sort((a, b) => b.s.work - a.s.work || BY_ID[b.id].rarity - BY_ID[a.id].rarity);
    this.el.querySelector('.tm-roster').innerHTML = owned.map(({ id }) => {
      const def = BY_ID[id];
      const inTeam = team.includes(id);
      const rank = rankOf(d.owned[id]);
      return `<button class="ccard tm-card ${inTeam ? 'in' : ''} ${this.sel === id ? 'sel' : ''}" data-act="pick" data-id="${id}" data-r="${def.rarity}">
        <span class="cc-frame"><img alt="" src="${this.portraits[id] || ''}"></span>
        <span class="cc-stars">${def.rarity === 6 ? 'SECRET' : stars(def.rarity)}</span>
        <span class="cc-name">${esc(t(`char.${id}.name`))}</span>
        <span class="tm-lv">Lv${d.levels[id] || 1}${rank ? ` <i>◆${rank}</i>` : ''}</span>
        ${inTeam ? `<b class="tm-in">${t('team.in')}</b>` : ''}
      </button>`;
    }).join('');
    this.fillDetail();
  }

  select(id) { this.sel = this.sel === id ? null : id; this.refresh(); }

  fillDetail() {
    const box = this.el.querySelector('.tm-detail');
    const id = this.sel;
    if (!id) { box.innerHTML = `<p class="tm-help">${t('team.help')}</p>`; return; }
    const d = this.data;
    const def = BY_ID[id];
    const R = RARITIES[def.rarity];
    const team = d.team;
    const inTeam = team.includes(id);
    const lv = d.levels[id] || 1;
    const cost = this.gacha.levelCost(id);
    const s = memberStats(id, d, teamMods(team.includes(id) ? team : [...team, id]));
    const full = !inTeam && team.length >= TEAM_SIZE;
    box.innerHTML = `
      <div class="td-row"><img alt="" src="${this.portraits[id] || ''}">
        <div><span class="td-r" data-r="${def.rarity}">${R.label} ${def.rarity === 6 ? '' : stars(def.rarity)}</span>
          <b class="td-name">${esc(t(`char.${id}.name`))}</b>
          <span class="td-lv">Lv ${lv}${lv >= LV_MAX ? ' (MAX)' : ''}${rankOf(d.owned[id]) ? ` ・ ${t('team.rank', { n: rankOf(d.owned[id]) })}` : ''}</span></div></div>
      <p class="td-skill"><b>${esc(t(`skill.${id}.name`))}</b> ${esc(t(`skill.${id}.text`))}</p>
      <div class="td-stats">
        <span>${t('team.work')} <b>${s.canCatch ? s.work.toFixed(1) : '—'}</b></span>
        <span>${t('team.walk')} <b>${s.canCatch ? s.speed.toFixed(2) + 'm/s' : '—'}</b></span>
        <span>${t('team.tokens')} <b>×${s.reward.toFixed(2)}</b></span>
      </div>
      <div class="td-btns">
        ${inTeam ? `<button data-act="teamOut" data-id="${id}">${t('team.out')}</button>`
          : `<button data-act="teamIn" data-id="${id}" ${full ? 'disabled' : ''}>${full ? t('team.full') : t('team.inBtn')}</button>`}
        <button class="primary" data-act="lvUp" data-id="${id}" ${lv >= LV_MAX || d.tokens < cost ? 'disabled' : ''}>
          ${lv >= LV_MAX ? 'Lv MAX' : `${t('team.lvup')}<small>${TOKEN}${fmt(cost)}</small>`}</button>
      </div>`;
  }
}
