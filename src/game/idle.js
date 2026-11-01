// 放置（バグ取り）の計算。画面や 3D は持たない（field.js が動きを、ここが数字を受け持つ）。
//
//   ホームでは、Clawd が机でコードを書くと画面からバグが飛び出し、編成したチーム（5 人まで）が追いかけて直す。
//   直すとトークン。42 匹で 1 件のタスクが終わり、ボーナスと次のタスク（バグが硬く、ごほうびも大きい）へ。
//   キャラの強さ：かしこさ → 作業の速さ、はやさ → 歩く速さ、おてごろ → 1 匹あたりのトークン。レア度・レベル・重ねで伸びる。
//   特技（SKILLS）はキャラの係から：debugger は自分の作業が速い、code-reviewer はバグが見つかる数が増える、三角コーンは何もしない…
//   留守のあいだも、今のチームの見こみの速さで直しつづける（8 時間まで）。
import { BY_ID } from './roster.js';

export const TEAM_SIZE = 5;
export const BUGS_PER_TASK = 42;
export const LV_MAX = 30;
export const OFFLINE_CAP = 8 * 3600;
export const OFFLINE_RATE = 0.6;     // 留守のあいだは、見こみの 6 割の速さ
// 留守のあいだに終わらせるのは、1 人がバグ 1 匹にかける時間（歩くのも入れた平均）が 8 秒までのタスク。
// 上限なしだと 5 時間で TASK #40〜50 まで進み、戻るとバグ 1 匹に 1〜4 分かかって、ホームの全員が止まって見えた。
// 1 件にかかる時間で区切ると、人数の少ないチーム（はじめの 2 人）が TASK #1 から進めなかった
export const OFFLINE_BUG_SEC = 8;
export const WORK_SHARE = 0.8;       // 休憩・ぶらぶら・おしゃべりのぶん、見こみを下げる（ホームで実際に動かした速さに合わせた値）
export const TAP_DAMAGE = 0.34;      // タップ 1 回で減らす HP（最大の割合）
export const STARTERS = ['explore', 'melon'];

const RAR = { 3: 1.0, 4: 1.7, 5: 2.8, 6: 1.0 };

// 特技。team：チーム全員にかかる、self：自分だけ。
//   work（作業の速さ）・speed（歩く速さ）・reward（トークン）・hp（バグの硬さ。負で柔らかく）・bonus（タスク完了のボーナス）は「+割合」。
//   catch:false は自分ではバグを取らない（親のホログラム・コーン・箱）。fly は飛んで高いバグにすぐ届く。lucky42 は 42 匹目ごとに ×42
export const SKILLS = {
  general: { team: { work: 0.15 } },
  lounge: { team: { reward: 0.25 }, self: { work: -0.3 } },
  parent: { team: { work: 0.35 }, catch: false },
  witch: { team: { reward: 0.25 } },
  plan: { team: { speed: 0.2 } },
  debugger: { self: { work: 0.8 } },
  reviewer: { team: { hp: -0.2 } },
  artist: { team: { reward: 0.15 } },
  vacuum: { self: { speed: 0.4 } },
  drone: { self: { work: 0.2 }, fly: true },
  courier: { team: { bonus: 0.5 } },
  explore: { self: { speed: 0.3 } },
  melon: { self: { work: 0.15 } },
  judge: { team: { bonus: 0.2 } },
  mummy: { self: { work: 0.25 } },
  cone: { catch: false, nothing: true },
  tile42: { catch: false, lucky42: true },
};

/** タスク n のバグの硬さ（HP）と、1 匹のごほうび（トークン） */
export const bugHp = (task) => 30 * Math.pow(1.12, task - 1);
export const bugReward = (task) => 30 * Math.pow(1.09, task - 1);
/** レベル lv → lv+1 にかかるトークン */
export const lvCost = (lv) => Math.round((400 * Math.pow(1.22, lv - 1)) / 10) * 10;

export function rankOf(owned) { return Math.max(0, Math.min(5, (owned || 0) - 1)); }

/** チームにかかる倍率をまとめる */
export function teamMods(team) {
  const m = { work: 1, speed: 1, reward: 1, hp: 1, bonus: 1, lucky42: false };
  for (const id of team) {
    const s = SKILLS[id];
    if (!s) continue;
    if (s.team) for (const [k, v] of Object.entries(s.team)) m[k] += v;
    if (s.lucky42) m.lucky42 = true;
  }
  return m;
}

/** 1 人の強さ（作業 HP/秒、歩く m/秒、トークンの倍率）。mods はチームの倍率（省略すると 1） */
export function memberStats(id, data, mods = null) {
  const def = BY_ID[id];
  const sk = SKILLS[id] || {};
  const [smart, speed, thrift] = def.stats;
  const lv = data.levels?.[id] || 1;
  const rank = rankOf(data.owned?.[id]);
  const grow = (1 + 0.12 * (lv - 1)) * (1 + 0.3 * rank);
  const self = sk.self || {};
  const t = mods || { work: 1, speed: 1, reward: 1 };
  const canCatch = sk.catch !== false;
  return {
    id, lv, rank, canCatch,
    fly: !!sk.fly,
    work: canCatch ? RAR[def.rarity] * (4 + 3 * smart) * grow * (1 + (self.work || 0)) * t.work : 0,
    speed: (0.45 + 0.12 * speed) * (1 + (self.speed || 0)) * t.speed,
    reward: (0.7 + 0.12 * thrift) * t.reward,
  };
}

/** チームの「修正力」（作業 HP/秒の合計）と、見こみの速さ（匹/秒・トークン/秒） */
export function teamRate(team, data, task = data.task || 1) {
  const mods = teamMods(team);
  const H = bugHp(task) * mods.hp, W = bugReward(task);
  let power = 0, bugs = 0, rewardSum = 0, catchers = 0;
  for (const id of team) {
    const s = memberStats(id, data, mods);
    if (!s.canCatch || s.work <= 0) continue;
    power += s.work;
    // 1 匹にかかる時間：作業＋歩く（平均 2.2m。飛ぶなら短い）＋手間
    const tBug = H / s.work + (s.fly ? 1.0 : 2.2) / s.speed + 0.6;
    bugs += 1 / tBug;
    catchers++;
    rewardSum += s.reward / tBug;
  }
  // 画面から出てくる速さ（1 秒に 2.5 匹まで）で頭打ち。ふつうは届かない
  const k = bugs > 2.5 ? 2.5 / bugs : 1;
  const bugsPerSec = bugs * k * WORK_SHARE;
  const avgReward = bugs > 0 ? rewardSum / bugs : 0;
  const perBug = W * avgReward;
  const bonusPerBug = (taskBonus(task, mods) / BUGS_PER_TASK);
  const lucky = mods.lucky42 ? (W * avgReward * 41) / 42 : 0; // 42 匹に 1 匹が ×42
  // secPerBug：1 人がバグ 1 匹にかける時間の平均（秒）
  return { power, bugsPerSec, perBug, tokensPerSec: bugsPerSec * (perBug + bonusPerBug + lucky), mods, secPerBug: bugs > 0 ? catchers / bugs : Infinity };
}

export function taskBonus(task, mods) { return Math.round(BUGS_PER_TASK * bugReward(task) * 0.5 * (mods?.bonus || 1)); }

/**
 * 留守のあいだの稼ぎ。sec 秒（上限 8 時間）ぶん、今のチームで直しつづけたことにする（速さは 6 割）。
 * タスクも進めるが、硬すぎるタスク（1 人がバグ 1 匹に OFFLINE_BUG_SEC 秒より長くかかる）は進めず、残りの時間はそのタスクのバグのぶんだけ稼ぐ。
 * 戻り値 { sec, bugs, tokens, tasks, task, fixed, wall }（wall：硬いタスクで止まった。data は書きかえない。適用は applyOffline）
 */
export function offlineGain(team, data, sec) {
  const s = Math.max(0, Math.min(OFFLINE_CAP, sec));
  let left = s * OFFLINE_RATE, task = data.task || 1, fixed = data.fixed || 0, bugs = 0, tokens = 0, tasks = 0, guard = 0, wall = false;
  while (left > 0.5 && guard++ < 2000) {
    const r = teamRate(team, data, task);
    if (r.bugsPerSec <= 0) break;
    const lucky = r.mods.lucky42 ? 1 + 41 / 42 : 1;
    const need = BUGS_PER_TASK - fixed;
    const tNeed = need / r.bugsPerSec;
    if (r.secPerBug > OFFLINE_BUG_SEC) {
      // 硬すぎるタスク：進めない（タスクの数え方はそのまま）。残りの時間も、このタスクのバグを直したぶん稼ぐ
      const n = Math.floor(left * r.bugsPerSec);
      bugs += n;
      tokens += n * r.perBug * lucky;
      left = 0;
      wall = true;
    } else if (tNeed <= left) {
      bugs += need;
      tokens += need * r.perBug * lucky + taskBonus(task, r.mods);
      left -= tNeed;
      task++; fixed = 0; tasks++;
    } else {
      const n = Math.floor(left * r.bugsPerSec);
      bugs += n;
      tokens += n * r.perBug * lucky;
      fixed += n;
      left = 0;
    }
  }
  return { sec: s, bugs, tokens: Math.round(tokens), tasks, task, fixed, wall };
}

export function applyOffline(data, gain) {
  data.tokens += gain.tokens;
  data.task = gain.task;
  data.fixed = gain.fixed;
  data.bugsTotal = (data.bugsTotal || 0) + gain.bugs;
}

/** 持っているキャラから、修正力がいちばん高くなる 5 人（特技も見る。総当たりは重いので、強い順＋入れ替えで探す） */
export function autoTeam(data) {
  const ids = Object.keys(data.owned).filter((id) => data.owned[id] > 0);
  const score = (team) => teamRate(team, data).tokensPerSec;
  let team = [];
  const pool = [...ids];
  while (team.length < TEAM_SIZE && pool.length) {
    let best = null, bestS = -1;
    for (const id of pool) {
      const s = score([...team, id]);
      if (s > bestS) { bestS = s; best = id; }
    }
    team.push(best);
    pool.splice(pool.indexOf(best), 1);
  }
  // 入れ替えで少しでも良くなるなら替える
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < team.length; i++) for (const id of pool.slice()) {
      const t2 = team.slice(); t2[i] = id;
      if (score(t2) > score(team) + 1e-9) { pool.push(team[i]); pool.splice(pool.indexOf(id), 1); team = t2; }
    }
  }
  return team;
}
