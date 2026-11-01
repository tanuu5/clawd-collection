// 抽選と記録（画面や 3D は持たない。乱数は差しこめるので、確かめるときは固定できる）。
//
//   通貨はトークン：1 回 2,500 ／ 10 回 25,000
//   天井は「コンテキスト」：1 回ごとに 2.5K たまり、200K（80 回）で満杯 → auto-compact で ★5 確定（★5 が出たら 0 に戻る）
//   10 回の 10 枠目は ★4 以上。★5 のうち半分はピックアップ
//   ひみつ（tile_042.dat）：10 回のとき 4.2%、1 回のとき 0.42% で、ひとり多く出てくる（ほかの抽選には影響しない）
import { BY_ID, BANNER_BY_ID, ROSTER } from './roster.js';
import { createStore } from '../core/save.js';
import { STARTERS, TEAM_SIZE, LV_MAX, lvCost } from './idle.js';

export const COST = { 1: 2500, 10: 25000 };
export const CONTEXT_STEP = 2500;
export const CONTEXT_MAX = 200000;
export const PITY = CONTEXT_MAX / CONTEXT_STEP; // 80
export const RATE = { 5: 0.03, 4: 0.14, 3: 0.83 };
export const SECRET_RATE = { 1: 0.0042, 10: 0.042 };
export const START_TOKENS = 100000;
export const REFILL = 100000;
const HISTORY_MAX = 300;

export function createGachaStore() {
  return createStore('clawd-collection.save', {
    tokens: START_TOKENS,
    pity: 0,            // 最後の ★5 からの回数
    pulls: 0,
    owned: {},          // id → 持っている数
    seen: {},           // id → 図鑑で見たか（NEW の印を消すため）
    history: [],        // [{ t, b, id, r }]（新しい順）
    banner: 'general',
    refills: 0,
    // 放置（バグ取り）
    team: [],           // 編成（5 人まで）
    levels: {},         // id → レベル（ないものは 1）
    task: 1,            // いまのタスクの番号
    fixed: 0,           // いまのタスクで直した数（42 で次へ）
    bugsTotal: 0,
    earned: 0,          // バグ取りで得たトークンの合計
    lastSeen: 0,        // 最後に遊んでいた時刻（ms）。留守のあいだの計算に使う
    starter: false,     // はじめの 2 人を渡したか
  }, 1);
}

/** そのバナーの、キャラごとの出る確率（表示用。足すと 1）。 */
export function rateTable(bannerId) {
  const b = BANNER_BY_ID[bannerId];
  const rows = [];
  for (const r of [5, 4, 3]) {
    const pool = b.pool[r];
    for (const id of pool) rows.push({ id, rarity: r, rate: RATE[r] * share(b, r, id) });
  }
  return rows;
}

/** レア度 r の中で、そのキャラが占める割合。weight（相対の重み、既定 1）で偏らせられる（三角コーンは半分） */
function share(b, r, id) {
  const pool = b.pool[r];
  const w = (x) => b.weight?.[x] ?? 1;
  const rest = (skip) => pool.filter((x) => x !== skip).reduce((a, x) => a + w(x), 0);
  if (r === 5 && b.pickup && pool.includes(b.pickup)) return id === b.pickup ? 0.5 : (0.5 * w(id)) / rest(b.pickup);
  if (r === 3 && b.up3 && pool.includes(b.up3)) return id === b.up3 ? b.up3Share : ((1 - b.up3Share) * w(id)) / rest(b.up3);
  return w(id) / rest(null);
}

function pickIn(b, r, rng) {
  const pool = b.pool[r];
  let x = rng();
  for (const id of pool) {
    x -= share(b, r, id);
    if (x < 0) return id;
  }
  return pool[pool.length - 1];
}

export class Gacha {
  constructor(store = createGachaStore()) {
    this.store = store;
    const d = this.data;
    // 名簿から消えたキャラ・壊れた値を直す
    for (const id of Object.keys(d.owned)) if (!BY_ID[id] || !(d.owned[id] > 0)) delete d.owned[id];
    if (!BANNER_BY_ID[d.banner]) d.banner = 'general';
    if (!Number.isFinite(d.tokens) || d.tokens < 0) d.tokens = START_TOKENS;
    if (!Number.isFinite(d.pity) || d.pity < 0 || d.pity >= PITY) d.pity = 0;
    // はじめの 2 人（haiku）。図鑑にも入る
    if (!d.starter) {
      for (const id of STARTERS) if (!(d.owned[id] > 0)) { d.owned[id] = 1; d.seen[id] = false; }
      if (!d.team.length) d.team = [...STARTERS];
      d.starter = true;
    }
    d.team = [...new Set(d.team)].filter((id) => d.owned[id] > 0).slice(0, TEAM_SIZE);
    for (const id of Object.keys(d.levels)) if (!BY_ID[id] || !(d.levels[id] >= 1)) delete d.levels[id];
    if (!(d.task >= 1)) d.task = 1;
    if (!(d.fixed >= 0)) d.fixed = 0;
    this.save();
  }

  level(id) { return this.data.levels[id] || 1; }
  levelCost(id) { return this.level(id) >= LV_MAX ? 0 : lvCost(this.level(id)); }

  /** レベルを 1 上げる。上げられたら true */
  levelUp(id) {
    const d = this.data;
    const lv = this.level(id);
    if (!(d.owned[id] > 0) || lv >= LV_MAX) return false;
    const c = lvCost(lv);
    if (d.tokens < c) return false;
    d.tokens -= c;
    d.levels[id] = lv + 1;
    this.save();
    return true;
  }

  setTeam(ids) {
    this.data.team = [...new Set(ids)].filter((id) => this.data.owned[id] > 0).slice(0, TEAM_SIZE);
    this.save();
  }

  earn(n) {
    this.data.tokens += n;
    this.data.earned = (this.data.earned || 0) + n;
  }

  get data() { return this.store.data; }
  save() { this.store.save(); }

  canAfford(n) { return this.data.tokens >= COST[n]; }
  get context() { return this.data.pity * CONTEXT_STEP; }
  get untilCompact() { return PITY - this.data.pity; }

  /** 図鑑の進み具合（ひみつも数に入れる） */
  progress() {
    const total = ROSTER.length;
    const got = ROSTER.filter((c) => this.data.owned[c.id] > 0).length;
    return { got, total };
  }

  /**
   * 引く。戻り値 { results, extra, spent, compacted, maxRarity }
   *   results：[{ id, rarity, pickup, isNew, forced }]（forced は天井で確定した ★5）
   *   extra：ひみつが出たら { id: 'tile42', rarity: 6, isNew }、出なければ null
   * force（確かめる用）：{ ids: [...], secret: true/false } を渡すと、その結果にする（記録・天井はふつうに動く）
   */
  pull(bannerId, n, rng = Math.random, force = null) {
    const d = this.data;
    const b = BANNER_BY_ID[bannerId] || BANNER_BY_ID.general;
    if (!force && d.tokens < COST[n]) return null;
    d.tokens = Math.max(0, d.tokens - COST[n]);
    const results = [];
    let compacted = false;
    for (let i = 0; i < n; i++) {
      let r, id, forced = false;
      if (force?.ids?.[i]) {
        id = force.ids[i];
        r = BY_ID[id].rarity;
      } else {
        if (d.pity + 1 >= PITY) { r = 5; forced = true; }
        else {
          const x = rng();
          if (n === 10 && i === 9) r = x < RATE[5] ? 5 : 4;
          else r = x < RATE[5] ? 5 : x < RATE[5] + RATE[4] ? 4 : 3;
        }
        id = pickIn(b, r, rng);
      }
      if (r === 5) { if (d.pity > 0) compacted = true; d.pity = 0; } else d.pity = Math.min(PITY - 1, d.pity + 1);
      results.push(this._record(b, id, r, { pickup: id === b.pickup, forced }));
    }
    let extra = null;
    const secret = force ? !!force.secret : rng() < SECRET_RATE[n];
    if (secret) extra = this._record(b, 'tile42', 6, { pickup: false, forced: false });
    d.pulls += n;
    this.save();
    const maxRarity = Math.max(...results.map((x) => x.rarity));
    return { results, extra, spent: COST[n], compacted, maxRarity, n };
  }

  _record(b, id, rarity, o) {
    const d = this.data;
    const isNew = !(d.owned[id] > 0);
    d.owned[id] = (d.owned[id] || 0) + 1;
    if (isNew) d.seen[id] = false;
    d.history.unshift({ t: Date.now(), b: b.id, id, r: rarity });
    if (d.history.length > HISTORY_MAX) d.history.length = HISTORY_MAX;
    return { id, rarity, pickup: o.pickup, forced: o.forced, isNew };
  }

  refill() {
    this.data.tokens += REFILL;
    this.data.refills++;
    this.save();
  }

  markSeen(id) {
    if (this.data.seen[id] === false) { this.data.seen[id] = true; this.save(); }
  }

  resetAll() {
    this.store.reset();
    const d = this.store.data;
    d.tokens = START_TOKENS;
    for (const id of STARTERS) { d.owned[id] = 1; d.seen[id] = false; }
    d.team = [...STARTERS];
    d.starter = true;
    this.save();
  }
}
