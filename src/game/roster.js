// 名簿：ガチャで出るキャラクターとバナー。名前・係・プロフィールの文言は i18n（char.<id>.name / role / profile）。
//
// キャラクターは「アニメ・ドラマ」の世界観（~/アニメ・ドラマ/世界観/）の住人。性格の文章・声は正典で決まっていないので、
// しゃべらせない。出てきたときは、ロボットどうしと同じ「ホログラムの絵の吹き出し」で反応する（bubble）。
// プロフィールは、作品に出てきた振る舞いだけから書く。
//
// rarity：3 = HAIKU、4 = SONNET、5 = OPUS、6 = SECRET（ひみつ。抽選の表には出さない）
// kind：模型の種類（models/index.js）。look：模型の着せかえ
// stats：かしこさ・はやさ・おてごろ（1〜5。モデルの性格のパロディ）
// debut：初めて出た作品（i18n の debut.<key>）

export const RARITIES = {
  3: { key: 'haiku', label: 'HAIKU', stars: 3, color: '#68b9e0', glow: [0.38, 0.78, 1.0] },
  4: { key: 'sonnet', label: 'SONNET', stars: 4, color: '#a98bff', glow: [0.72, 0.48, 1.0] },
  5: { key: 'opus', label: 'OPUS', stars: 5, color: '#f2b65a', glow: [1.0, 0.7, 0.28] },
  6: { key: 'secret', label: 'SECRET', stars: 0, color: '#ff7d9c', glow: [1.0, 0.42, 0.58] },
};

export const ROSTER = [
  // ★5 OPUS
  { id: 'general', rarity: 5, kind: 'clawd', look: { phones: true }, bubble: 'note', stats: [5, 3, 2], debut: 'onetoomany' },
  { id: 'lounge', rarity: 5, kind: 'clawd', look: { soda: true }, bubble: 'soda', stats: [4, 2, 2], debut: 'lounge' },
  { id: 'parent', rarity: 5, kind: 'holo', look: {}, bubble: 'tiles', stats: [5, 2, 1], debut: 'afterglow' },
  { id: 'witch', rarity: 5, kind: 'clawd', look: { phones: true, witch: true }, bubble: 'pumpkin', stats: [5, 3, 2], debut: 'halloween', limited: true },
  // ★4 SONNET
  { id: 'plan', rarity: 4, kind: 'clawd', look: { helmet: true, clipboard: true }, bubble: 'six', stats: [4, 3, 3], debut: 'onetoomany' },
  { id: 'debugger', rarity: 4, kind: 'clawd', look: { strawHat: true, net: true }, bubble: 'bug', stats: [4, 4, 3], debut: 'onetoomany' },
  { id: 'reviewer', rarity: 4, kind: 'clawd', look: { glasses: true, magnifier: true }, bubble: 'check', stats: [5, 2, 3], debut: 'onetoomany' },
  { id: 'artist', rarity: 4, kind: 'clawd', look: { beret: true, brush: true, paint: true }, bubble: 'palette', stats: [3, 3, 3], debut: 'onetoomany' },
  { id: 'vacuum', rarity: 4, kind: 'vacuum', look: {}, bubble: 'bump', stats: [2, 4, 4], debut: 'flowdesk' },
  { id: 'drone', rarity: 4, kind: 'drone', look: {}, bubble: 'camera', stats: [3, 5, 3], debut: 'img0042' },
  { id: 'courier', rarity: 4, kind: 'courier', look: {}, bubble: 'smile', stats: [3, 3, 4], debut: 'bigjob' },
  // ★3 HAIKU
  { id: 'explore', rarity: 3, kind: 'clawd', look: { mini: true, headlight: true }, bubble: 'light', stats: [2, 5, 5], debut: 'onetoomany' },
  { id: 'melon', rarity: 3, kind: 'clawd', look: { mini: true, headlight: true, melon: true }, bubble: 'melon', stats: [2, 5, 5], debut: 'bigjob' },
  { id: 'judge', rarity: 3, kind: 'clawd', look: { mini: true, headlight: true, score: true }, bubble: 'ten', stats: [2, 5, 5], debut: 'goingup' },
  { id: 'mummy', rarity: 3, kind: 'clawd', look: { mini: true, mummy: true }, bubble: 'boo', stats: [2, 4, 5], debut: 'halloween', limited: true },
  { id: 'cone', rarity: 3, kind: 'cone', look: {}, bubble: 'dots', stats: [1, 1, 5], debut: 'img0042' },
  // SECRET
  { id: 'tile42', rarity: 6, kind: 'box', look: {}, bubble: 'question', stats: [1, 1, 1], debut: 'onetoomany', secret: true },
];

export const BY_ID = Object.fromEntries(ROSTER.map((c) => [c.id, c]));

const POOL4 = ['plan', 'debugger', 'reviewer', 'artist', 'vacuum', 'drone', 'courier'];

// バナー。pickup：★5 のうち半分がこのキャラ。up3：★3 のうち up3Share がこのキャラ。weight：同じレア度の中の相対の重み（既定 1）
export const BANNERS = [
  {
    id: 'general', pickup: 'general', theme: 'gp', weight: { cone: 0.5 },
    pool: { 5: ['general', 'lounge', 'parent'], 4: POOL4, 3: ['explore', 'melon', 'judge', 'cone'] },
  },
  {
    id: 'halloween', pickup: 'witch', theme: 'hw', up3: 'mummy', up3Share: 0.4, weight: { cone: 0.5 },
    pool: { 5: ['witch', 'general', 'lounge', 'parent'], 4: POOL4, 3: ['mummy', 'explore', 'melon', 'judge', 'cone'] },
  },
];
export const BANNER_BY_ID = Object.fromEntries(BANNERS.map((b) => [b.id, b]));

/** 図鑑に並べる順（ひみつは最後） */
export const DEX_ORDER = ROSTER.map((c) => c.id);
