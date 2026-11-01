// どの画面にも出す枠：上のバー（ロゴ・トークンと 1 分あたりの稼ぎ・補充・設定）と、下のナビ（ホーム・編成・召喚・図鑑・ショップ）。
import { t, onLangChange } from '../core/i18n.js';

export const TOKEN = '<i class="tok" aria-hidden="true"></i>';
export const fmt = (n) => Math.round(n).toLocaleString('en-US');

const TABS = ['home', 'team', 'summon', 'dex', 'shop'];

export class Chrome {
  constructor(root) {
    root.insertAdjacentHTML('beforeend', `
<div id="chrome" class="hidden">
  <header class="gc-top">
    <div class="gc-brand"><b>CLAWD</b><i>Collection</i></div>
    <div class="gc-wallet"><span class="gc-tok">${TOKEN}<b data-bind="tokens">0</b></span><small class="gc-income" data-bind="rate"></small>
      <button class="gc-plus" data-act="refill" data-i18n-aria="gc.refill" aria-label="${t('gc.refill')}">＋</button></div>
    <button class="gc-icon" data-act="settings" data-i18n-aria="title.settings" aria-label="${t('title.settings')}">
      <svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.3 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.3 2.6h4l.3-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>
    </button>
  </header>
  <nav class="gc-nav">
    ${TABS.map((k) => `<button data-act="nav" data-tab="${k}"><span class="ico ico-${k}"></span><span data-i18n="nav.${k}">${t('nav.' + k)}</span></button>`).join('')}
  </nav>
  <p class="gc-legal" data-i18n="gc.legal">${t('gc.legal')}</p>
</div>`);
    this.el = root.querySelector('#chrome');
    this.tokens = this.el.querySelector('[data-bind="tokens"]');
    this.rateEl = this.el.querySelector('[data-bind="rate"]');
    this.shown = -1;
    this.rate = 0;
    onLangChange(() => this.setRate(this.rate, true));
  }

  show(on) { this.el.classList.toggle('hidden', !on); }

  /** トークンの表示（ふえるときは少しずつ数え上げる。描くのは update で） */
  setTokens(n, instant = false) {
    this.target = n;
    if (instant || this.shown < 0) { this.shown = n; this.tokens.textContent = fmt(n); }
  }

  setRate(perMin, force = false) {
    const r = Math.round(perMin);
    if (!force && r === this.rate) return;
    this.rate = r;
    this.rateEl.textContent = r > 0 ? t('chrome.rate', { n: fmt(r) }) : '';
  }

  setTab(tab) {
    for (const b of this.el.querySelectorAll('.gc-nav button')) b.classList.toggle('on', b.dataset.tab === tab);
  }

  update(dt) {
    if (this.target == null || this.shown === this.target) return;
    const d = this.target - this.shown;
    this.shown = Math.abs(d) < 2 ? this.target : this.shown + d * (1 - Math.exp(-dt * 10));
    this.tokens.textContent = fmt(this.shown);
  }
}
