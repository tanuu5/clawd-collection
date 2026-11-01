// ガチャの画面（DOM）：トップ（バナー・コンテキスト・呼ぶボタン）、名前の札、SKIP、結果・図鑑・詳細・履歴・提供割合・確認・上限の窓。
// 押したボタンは data-act で Screens → Game.onAction に届く（main.js がつないである）。
// 窓（modal）は Game の状態（STATES）が開け閉めする。閉じるボタンは data-act="close"（Game が状態を戻す）。
import { t, onLangChange } from '../core/i18n.js';
import { ROSTER, BY_ID, RARITIES, BANNERS, BANNER_BY_ID, DEX_ORDER } from '../game/roster.js';
import { COST, CONTEXT_MAX, CONTEXT_STEP, rateTable } from '../game/gacha.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const kfmt = (n) => (n >= 1000 ? (n / 1000).toFixed(n % 1000 ? 1 : 0) + 'K' : String(n));
const stars = (r) => (r === 6 ? '？' : '★'.repeat(r));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const name = (id) => t(`char.${id}.name`);

const TOKEN = '<i class="tok" aria-hidden="true"></i>';

export class GachaUI {
  constructor(root, screens, gacha) {
    this.root = root;
    this.screens = screens;
    this.gacha = gacha;
    this.portraits = {};
    this.banner = gacha.data.banner;
    root.insertAdjacentHTML('beforeend', `
<div id="gacha" class="hidden">
  <section class="gc-panel">
    <div class="gc-pulls">
      <button class="gc-pull one" data-act="pull1"><span data-i18n="gc.pull1">${t('gc.pull1')}</span><small>${TOKEN}${fmt(COST[1])}</small></button>
      <button class="gc-pull ten" data-act="pull10"><em data-i18n="gc.tenNote">${t('gc.tenNote')}</em><span data-i18n="gc.pull10">${t('gc.pull10')}</span><small>${TOKEN}${fmt(COST[10])}</small></button>
    </div>
    <nav class="gc-tabs">${BANNERS.map((b) => `<button data-act="banner" data-id="${b.id}" data-i18n="banner.${b.id}.tab">${t(`banner.${b.id}.tab`)}</button>`).join('')}</nav>
    <article class="gc-banner">
      <div class="gc-banner-art"><img alt="" data-bind="bannerImg"></div>
      <div class="gc-banner-text">
        <p class="gc-pickup"><span data-i18n="gc.pickup">${t('gc.pickup')}</span><em data-bind="limited"></em></p>
        <h2 data-bind="bannerTitle"></h2>
        <p class="gc-sub" data-bind="bannerSub"></p>
        <p class="gc-rate" data-i18n="gc.rate">${t('gc.rate')}</p>
        <p class="gc-period" data-i18n="gc.period">${t('gc.period')}</p>
      </div>
    </article>
    <div class="gc-context">
      <div class="gc-ctx-label"><span data-i18n="gc.ctx">${t('gc.ctx')}</span><b data-bind="ctx"></b></div>
      <div class="gc-ctx-bar"><i data-bind="ctxFill"></i></div>
      <p class="gc-ctx-note" data-bind="ctxNote"></p>
    </div>
    <div class="gc-links">
      <button data-act="rates" data-i18n="gc.rates">${t('gc.rates')}</button>
      <button data-act="history" data-i18n="gc.history">${t('gc.history')}</button>
      <button data-act="dex"><span data-i18n="gc.dex">${t('gc.dex')}</span> <small data-bind="dexCount"></small></button>
    </div>
  </section>
  <header class="gc-top">
    <div class="gc-brand"><b>CLAWD</b><i>Collection</i></div>
    <div class="gc-wallet"><span class="gc-tok">${TOKEN}<b data-bind="tokens">0</b></span>
      <button class="gc-plus" data-act="refill" data-i18n-aria="gc.refill" aria-label="${t('gc.refill')}">＋</button></div>
    <button class="gc-icon" data-act="settings" data-i18n-aria="title.settings" aria-label="${t('title.settings')}">
      <svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.3 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.3 2.6h4l.3-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>
    </button>
  </header>
  <nav class="gc-nav">
    ${['home', 'team', 'summon', 'dex', 'shop'].map((k) => `<button data-act="nav" data-tab="${k}" class="${k === 'summon' ? 'on' : ''}" data-nav-skip><span class="ico ico-${k}"></span><span data-i18n="nav.${k}">${t('nav.' + k)}</span></button>`).join('')}
  </nav>
  <p class="gc-legal" data-i18n="gc.legal">${t('gc.legal')}</p>
</div>
<div id="skip" class="hidden"><button data-act="skip"><span data-i18n="gc.skip">${t('gc.skip')}</span> ▸▸</button></div>
<div id="namecard" class="hidden">
  <div class="nc-inner">
    <div class="nc-rarity"><span class="nc-label"></span><span class="nc-stars"></span></div>
    <div class="nc-name"></div>
    <div class="nc-role"></div>
    <div class="nc-badges"></div>
    <p class="nc-secret" data-i18n="secret.line">${t('secret.line')}</p>
    <div class="nc-buttons">
      <button data-act="resultClose" data-i18n="nc.close">${t('nc.close')}</button>
      <button class="nc-again" data-act="again1"><span data-i18n="nc.again">${t('nc.again')}</span><small>${TOKEN}${fmt(COST[1])}</small></button>
    </div>
    <p class="nc-tap" data-i18n="nc.tap">${t('nc.tap')}</p>
  </div>
</div>
<div id="toast" class="hidden"></div>`);
    this.el = root.querySelector('#gacha');
    this.skipEl = root.querySelector('#skip');
    this.nc = root.querySelector('#namecard');
    this.toastEl = root.querySelector('#toast');
    this.bind = Object.fromEntries([...this.el.querySelectorAll('[data-bind]')].map((e) => [e.dataset.bind, e]));

    // ---- 窓
    screens.addModal('confirm', `<section id="m-confirm" class="modal hidden"><div class="card small">
      <h2 data-i18n="confirm.title">${t('confirm.title')}</h2>
      <p class="cf-body"></p><p class="cf-after"></p>
      <div class="row2"><button class="primary" data-act="confirmPull" data-i18n="confirm.go">${t('confirm.go')}</button><button class="cancel" data-act="close" data-i18n="ui.cancel">${t('ui.cancel')}</button></div>
    </div></section>`);
    screens.addModal('limit', `<section id="m-limit" class="modal hidden"><div class="card small">
      <h2 class="lm-title"></h2><p class="lm-body"></p><p class="lm-note"></p>
      <div class="row2"><button data-act="close" data-i18n="ui.close">${t('ui.close')}</button><button class="primary lm-go" data-act="doRefill"></button></div>
    </div></section>`);
    screens.addModal('result', `<section id="m-result" class="modal hidden"><div class="card rs-card">
      <h2 data-i18n="result.title">${t('result.title')}</h2>
      <p class="rs-compact hidden" data-i18n="result.compacted">${t('result.compacted')}</p>
      <div class="row2 rs-buttons"><button data-act="resultClose" data-i18n="result.close">${t('result.close')}</button>
        <button class="primary" data-act="again10"><span data-i18n="result.again">${t('result.again')}</span><small>${TOKEN}${fmt(COST[10])}</small></button></div>
      <div class="rs-grid"></div>
      <p class="rs-summary"></p>
    </div></section>`);
    screens.addModal('dex', `<section id="m-dex" class="modal hidden"><div class="card dex-card">
      <header class="mh"><h2 data-i18n="dex.title">${t('dex.title')}</h2><span class="dex-prog"></span><button class="x" data-act="close" data-nav-skip aria-label="close">×</button></header>
      <p class="dex-hint" data-i18n="dex.hint">${t('dex.hint')}</p>
      <div class="dex-grid" data-scroll></div>
    </div></section>`);
    screens.addModal('detail', `<section id="m-detail" class="modal hidden"><div class="card dt-card">
      <div class="dt-head"><span class="dt-label"></span><span class="dt-stars"></span></div>
      <h2 class="dt-name"></h2><p class="dt-role"></p>
      <div class="dt-stats"></div>
      <p class="dt-profile"></p>
      <dl class="dt-meta"></dl>
      <p class="dt-drag" data-i18n="detail.drag">${t('detail.drag')}</p>
      <button data-act="close" data-i18n="ui.back">${t('ui.back')}</button>
    </div></section>`);
    screens.addModal('history', `<section id="m-history" class="modal hidden"><div class="card list-card">
      <header class="mh"><h2 data-i18n="history.title">${t('history.title')}</h2><button class="x" data-act="close" data-nav-skip aria-label="close">×</button></header>
      <p class="hs-total"></p>
      <ol class="hs-list" data-scroll></ol>
      <button data-act="close" data-i18n="ui.close">${t('ui.close')}</button>
    </div></section>`);
    screens.addModal('rates', `<section id="m-rates" class="modal hidden"><div class="card list-card">
      <header class="mh"><h2 data-i18n="rates.title">${t('rates.title')}</h2><button class="x" data-act="close" data-nav-skip aria-label="close">×</button></header>
      <div class="rt-body" data-scroll></div>
      <button data-act="close" data-i18n="ui.close">${t('ui.close')}</button>
    </div></section>`);
    this.m = screens.modals;
    onLangChange(() => { this.refresh(); this.ncRes && this.showNameCard(this.ncRes, this.ncOpts); });
  }

  setPortraits(p) { this.portraits = p; this.refresh(); }
  img(id) { return this.portraits[id] || ''; }

  showHome(on) { this.el.classList.toggle('hidden', !on); }
  showSkip(on) { this.skipEl.classList.toggle('hidden', !on); }

  /** トップの数字・バナーを今の記録にそろえる */
  refresh() {
    const d = this.gacha.data;
    const b = BANNER_BY_ID[this.banner];
    this.bind.tokens.textContent = fmt(d.tokens);
    const ctx = d.pity * CONTEXT_STEP;
    this.bind.ctx.textContent = `${kfmt(ctx)} / ${kfmt(CONTEXT_MAX)}`;
    this.bind.ctxFill.style.width = `${(ctx / CONTEXT_MAX) * 100}%`;
    this.bind.ctxFill.classList.toggle('hot', ctx / CONTEXT_MAX > 0.75);
    this.bind.ctxNote.textContent = t('gc.ctxNote', { n: this.gacha.untilCompact });
    const pr = this.gacha.progress();
    this.bind.dexCount.textContent = `${pr.got}/${pr.total}`;
    this.bind.bannerTitle.textContent = t(`banner.${b.id}.title`);
    this.bind.bannerSub.textContent = t(`banner.${b.id}.sub`);
    this.bind.limited.textContent = BY_ID[b.pickup].limited ? t('gc.limited') : '';
    this.bind.bannerImg.src = this.img(b.pickup);
    this.el.querySelector('.gc-banner').dataset.theme = b.theme;
    for (const tb of this.el.querySelectorAll('.gc-tabs button')) tb.classList.toggle('on', tb.dataset.id === b.id);
    this.el.querySelector('[data-act="pull1"]').classList.toggle('poor', d.tokens < COST[1]);
    this.el.querySelector('[data-act="pull10"]').classList.toggle('poor', d.tokens < COST[10]);
  }

  setBanner(id) {
    if (!BANNER_BY_ID[id]) return;
    this.banner = id;
    this.gacha.data.banner = id;
    this.gacha.save();
    this.refresh();
  }

  // ------------------------------------------------------------ 名前の札（演出の中）
  showNameCard(res, opts = {}) {
    this.ncRes = res;
    this.ncOpts = opts;
    const R = RARITIES[res.rarity];
    const nc = this.nc;
    nc.dataset.r = res.rarity;
    nc.classList.toggle('single', !!opts.single);
    nc.classList.toggle('secret', res.rarity === 6);
    nc.querySelector('.nc-label').textContent = R.label;
    nc.querySelector('.nc-stars').textContent = res.rarity === 6 ? '' : stars(res.rarity);
    nc.querySelector('.nc-name').textContent = name(res.id);
    nc.querySelector('.nc-role').textContent = t(`char.${res.id}.role`);
    const badges = [];
    if (res.isNew) badges.push(`<b class="new">${t('badge.new')}</b>`);
    if (res.pickup) badges.push(`<b class="pickup">${t('badge.pickup')}</b>`);
    if (res.forced) badges.push(`<b class="compact">${t('badge.compact')}</b>`);
    nc.querySelector('.nc-badges').innerHTML = badges.join('');
    nc.classList.remove('hidden');
    // 出るたびにアニメーションをやり直す
    nc.classList.remove('pop'); void nc.offsetWidth; nc.classList.add('pop');
    this.refresh();
  }

  hideNameCard() { this.nc.classList.add('hidden'); this.ncRes = null; }

  // ------------------------------------------------------------ 窓の中身
  fillConfirm(n) {
    const d = this.gacha.data;
    const m = this.m.confirm;
    m.querySelector('.cf-body').textContent = t('confirm.body', { cost: fmt(COST[n]), n });
    m.querySelector('.cf-after').innerHTML = `${TOKEN}${esc(t('confirm.after', { have: fmt(d.tokens), left: fmt(d.tokens - COST[n]) }))}`;
  }

  fillLimit(kind) {
    const m = this.m.limit;
    const lim = kind === 'limit';
    m.querySelector('.lm-title').textContent = t(lim ? 'limit.title' : 'refill.title');
    m.querySelector('.lm-body').textContent = t(lim ? 'limit.body' : 'refill.body');
    m.querySelector('.lm-note').textContent = lim ? t('limit.note') : '';
    m.querySelector('.lm-go').innerHTML = `${esc(t(lim ? 'limit.go' : 'refill.go'))}<small>${TOKEN}+100,000</small>`;
  }

  card(res, i, act = 'card') {
    const r = res.rarity;
    return `<button class="ccard" data-act="${act}" data-id="${res.id}" data-r="${r}" style="--i:${i}">
      <span class="cc-frame"><img alt="" src="${this.img(res.id)}"></span>
      <span class="cc-stars">${r === 6 ? 'SECRET' : stars(r)}</span>
      <span class="cc-name">${esc(name(res.id))}</span>
      ${res.isNew ? `<b class="cc-new">${t('badge.new')}</b>` : ''}
    </button>`;
  }

  fillResult(pull) {
    const m = this.m.result;
    const list = pull.extra ? [...pull.results, pull.extra] : pull.results;
    m.querySelector('.rs-grid').innerHTML = list.map((r, i) => this.card(r, i)).join('');
    m.querySelector('.rs-grid').classList.toggle('eleven', list.length > 10);
    const a = list.filter((x) => x.rarity === 5).length, b = list.filter((x) => x.rarity === 4).length, c = list.filter((x) => x.isNew).length;
    m.querySelector('.rs-summary').textContent = t('result.summary', { a, b, c });
    m.querySelector('.rs-compact').classList.toggle('hidden', !pull.results.some((x) => x.forced));
    m.querySelector('[data-act="again10"]').classList.toggle('poor', this.gacha.data.tokens < COST[10]);
  }

  fillDex() {
    const d = this.gacha.data;
    const m = this.m.dex;
    const pr = this.gacha.progress();
    m.querySelector('.dex-prog').textContent = t('dex.progress', pr);
    m.querySelector('.dex-grid').innerHTML = DEX_ORDER.map((id, i) => {
      const def = BY_ID[id];
      const n = d.owned[id] || 0;
      if (!n) {
        return `<button class="ccard unknown" data-r="${def.rarity}" disabled style="--i:${i}">
          <span class="cc-frame"><img alt="" src="${def.secret ? '' : this.img(id)}"></span>
          <span class="cc-stars">${def.rarity === 6 ? '？' : stars(def.rarity)}</span>
          <span class="cc-name">${t('dex.unknown')}</span></button>`;
      }
      return this.card({ id, rarity: def.rarity, isNew: d.seen[id] === false }, i, 'dexCard').replace('</button>', `<span class="cc-count">${t('dex.count', { n })}</span></button>`);
    }).join('');
  }

  fillDetail(id) {
    const def = BY_ID[id];
    const R = RARITIES[def.rarity];
    const m = this.m.detail;
    m.querySelector('.dt-card').dataset.r = def.rarity;
    m.querySelector('.dt-label').textContent = R.label;
    m.querySelector('.dt-stars').textContent = def.rarity === 6 ? '' : stars(def.rarity);
    m.querySelector('.dt-name').textContent = name(id);
    m.querySelector('.dt-role').textContent = t(`char.${id}.role`);
    const labels = ['detail.smart', 'detail.speed', 'detail.cheap'];
    m.querySelector('.dt-stats').innerHTML = def.stats.map((v, i) => `<div class="st"><span>${t(labels[i])}</span><i>${'<b></b>'.repeat(v)}${'<u></u>'.repeat(5 - v)}</i></div>`).join('');
    m.querySelector('.dt-profile').textContent = t(`char.${id}.profile`);
    m.querySelector('.dt-meta').innerHTML = `<dt>${t('detail.debut')}</dt><dd>${esc(t('debut.' + def.debut))}</dd><dt>${t('detail.owned')}</dt><dd>×${this.gacha.data.owned[id] || 0}</dd>`;
  }

  fillHistory() {
    const d = this.gacha.data;
    const m = this.m.history;
    const five = d.history.filter((h) => h.r === 5).length;
    m.querySelector('.hs-total').textContent = t('history.total', { n: fmt(d.pulls), f: five });
    const list = d.history.slice(0, 120);
    m.querySelector('.hs-list').innerHTML = list.length ? list.map((h) => {
      const dt = new Date(h.t);
      const ts = `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
      return `<li data-r="${h.r}"><time>${ts}</time><span class="hs-r">${h.r === 6 ? 'SECRET' : stars(h.r)}</span><span class="hs-n">${esc(name(h.id))}</span></li>`;
    }).join('') : `<li class="empty">${t('history.empty')}</li>`;
  }

  fillRates() {
    const b = BANNER_BY_ID[this.banner];
    const rows = rateTable(b.id);
    const pct = (x) => (x * 100).toFixed(x * 100 < 1 ? 3 : 2).replace(/\.?0+$/, '') + '%';
    const byR = [5, 4, 3].map((r) => ({ r, sum: rows.filter((x) => x.rarity === r).reduce((a, x) => a + x.rate, 0) }));
    this.m.rates.querySelector('.rt-body').innerHTML = `
      <h3>${esc(t(`banner.${b.id}.tab`))} ― ${esc(t(`banner.${b.id}.title`))}</h3>
      <table class="rt"><thead><tr><th>${t('rates.rarity')}</th><th></th></tr></thead><tbody>
        ${byR.map((x) => `<tr data-r="${x.r}"><td>${t('rarity.' + x.r)}</td><td>${pct(x.sum)}</td></tr>`).join('')}
        <tr data-r="6"><td>${t('rates.secret')}</td><td>${t('rates.secretRate')}</td></tr>
      </tbody></table>
      <ul class="rt-notes"><li>${t('rates.n1')}</li><li>${t('rates.n2')}</li><li>${t('rates.n3')}</li><li>${t('rates.n4')}</li></ul>
      <h3>${t('rates.chars')}</h3>
      <table class="rt"><tbody>
        ${rows.map((x) => `<tr data-r="${x.rarity}"><td><span class="rt-s">${stars(x.rarity)}</span> ${esc(name(x.id))}${x.id === b.pickup ? ` <b class="pk">${t('badge.pickup')}</b>` : ''}</td><td>${pct(x.rate)}</td></tr>`).join('')}
      </tbody></table>`;
  }

  toast(text, sec = 2.2) {
    const el = this.toastEl;
    el.textContent = text;
    el.classList.remove('hidden', 'show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.add('hidden'), sec * 1000);
  }
}

export { ROSTER };
