// ホームのバグ取り（3D の動き）。数字は idle.js。
//   Clawd が机でコードを書くと、ホログラムの画面からバグが飛び出す。編成したチームが部屋の中で追いかけて、つかまえて直す。
//   直すとトークン（画面に「+120」）。42 匹でタスクが 1 件終わり、ボーナスと次のタスクへ。バグはタップしても手伝える。
//   mode：'work'（バグ取り）・'lineup'（編成の画面：机の前に並ぶ）・'off'（ガチャのあいだ。隠して、数字だけ進める）
//   みんなが 1 か所に固まらないよう、1 匹は 1 人で追い、人が集まっているバグは避け、近づきすぎたら押し合う。
//   しばらく働くと休憩する：窓の夜景を眺める・うたた寝・飲み物・伸び・2 人でおしゃべり（ホログラムの絵の吹き出し）、
//   掃除機は 8 の字でひと回り、ドローンは天井近くを周回、配達ロボットはこっそりダンス。バグがないときは部屋をぶらぶら
import * as THREE from 'three';
import { BY_ID } from './roster.js';
import { Character } from './models/index.js';
import { Bug, FIELD } from './models/bug.js';
import { memberStats, teamMods, teamRate, bugHp, bugReward, BUGS_PER_TASK, taskBonus, TAP_DAMAGE } from './idle.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HOMES = [V(-1.2, 0, 3.3), V(1.7, 0, 3.2), V(-0.1, 0, 4.1), V(2.5, 0, 4.2), V(-2.2, 0, 4.0)];
const LINEUP_Z = 4.45;
// 窓ぎわ（机の左右。窓は z=7）と、ぶらぶら歩く範囲。机と椅子のまわりには入らない
const WINDOW_SPOTS = [V(-3.3, 0, 6.35), V(-2.4, 0, 6.4), V(-1.45, 0, 6.45), V(2.45, 0, 6.45), V(3.35, 0, 6.4)];
const ROAM = { x0: -3.0, x1: 3.3, z0: 3.2, z1: 4.9 };
const ROOM = { x0: -4.1, x1: 4.1, z0: 2.9, z1: 6.6 };
const DESK_BOX = { x0: -0.78, x1: 1.78, z0: 5.05, z1: 6.75 };
const CHAT = ['note', 'excl', 'question', 'dots', 'heart', 'n42', 'star', 'coffee'];
const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

export class Field {
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    this.group.name = 'field';
    game.scene.add(this.group);
    this.members = [];
    this.bugs = [];
    this.spawnT = 1.2;
    this.mode = 'work';
    this.saveT = 5;
    this.t = 0;
    this._v = new THREE.Vector3();
    this._p = new THREE.Vector3();
  }

  get data() { return this.g.gacha.data; }

  /** 編成どおりにメンバーを出し直す（同じ人はそのまま） */
  setTeam(ids) {
    const keep = new Map(this.members.map((m) => [m.id, m]));
    const next = [];
    ids.forEach((id, i) => {
      let m = keep.get(id);
      if (m) keep.delete(id);
      else {
        const ch = new Character(BY_ID[id]);
        this.group.add(ch.root);
        m = { id, ch, state: 'idle', bug: null, t: Math.random(), pos: HOMES[i % HOMES.length].clone(), face: Math.PI + (Math.random() - 0.5),
          workT: rand(0, 12), breakAt: rand(16, 34), act: null };
        if (ch.loco === 'holo') { ch.root.scale.setScalar(0.42); ch.rig.reveal = 1.3; }
        ch.root.position.copy(m.pos);
        ch.root.rotation.y = m.face;
      }
      m.slot = i;
      next.push(m);
    });
    for (const m of keep.values()) { this.release(m); m.ch.dispose(); }
    this.members = next;
    this.refreshStats();
  }

  refreshStats() {
    const ids = this.members.map((m) => m.id);
    this.mods = teamMods(ids);
    for (const m of this.members) m.stats = memberStats(m.id, this.data, this.mods);
    this.rate = teamRate(ids, this.data);
  }

  release(m) {
    if (m.bug) { m.bug.catchers = Math.max(0, m.bug.catchers - 1); if (m.bug.catchers === 0 && m.bug.state === 'caught') { m.bug.state = 'fly'; m.bug.hold = null; } }
    m.bug = null;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.group.visible = mode !== 'off';
    for (const b of this.bugs) b.group.visible = mode === 'work';
    if (mode !== 'work') for (const m of this.members) { this.release(m); this.endBreak(m, true); m.state = 'idle'; m.ch.rig.set('idle'); m.ch.rig.walkSpeed = 0; }
    if (mode === 'lineup') this.lineup();
  }

  lineup() {
    const n = this.members.length;
    this.members.forEach((m, i) => {
      const x = (i - (n - 1) / 2) * 0.82;
      m.lineAt = V(x + 0.5, 0, LINEUP_Z);
    });
  }

  // ------------------------------------------------------------ 1 コマ
  update(dt) {
    this.t += dt;
    // バグが出た所を Clawd が少しだけ目で追う
    if (this.lookT > 0 && (this.lookT -= dt) <= 0) this.g.main.rig.lookAt(null);
    const d = this.data;
    const off = this.mode === 'off';
    // ガチャのあいだは、見こみの速さで数字だけ進める（演出の邪魔をしない）
    if (off) {
      const r = this.rate;
      if (r && r.bugsPerSec > 0) {
        this.acc = (this.acc || 0) + r.bugsPerSec * dt;
        while (this.acc >= 1) { this.acc -= 1; this.reward(null, null, this.avgReward()); }
      }
    } else {
      if (this.mode === 'work') this.spawn(dt);
      for (const m of this.members) this.updateMember(m, dt);
      this.separate(dt);
      for (let i = this.bugs.length - 1; i >= 0; i--) {
        const b = this.bugs[i];
        b.update(dt, this.g.camera);
        if (b.state === 'dead') { this.bugs.splice(i, 1); b.dispose(); }
      }
    }
    for (const m of this.members) m.ch.update(dt);
    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 5; d.lastSeen = Date.now(); this.g.gacha.save(); }
  }

  spawn(dt) {
    const catchers = this.members.filter((m) => m.stats?.canCatch).length;
    const want = catchers ? catchers + 2 : 1;
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.bugs.length >= Math.min(8, want)) return;
    this.spawnT = 0.6 + Math.random() * 0.6;
    const task = this.data.task;
    const from = this.g.office.spawnPoint(this._p).clone();
    const b = new Bug(from, bugHp(task) * (this.mods?.hp || 1), bugReward(task));
    this.group.add(b.group);
    this.bugs.push(b);
    this.g.office.bugOut();
    this.g.main.rig.lookAt(from);
    this.lookT = 0.7;
    this.g.audio.sfx('spawn', { minGap: 0.15 });
  }

  /** 追うバグを選ぶ：1 匹は 1 人で。近いほど良いが、ほかの人が集まっている所は避ける（みんなが 1 か所に固まらないように） */
  pick(m) {
    let best = null, bs = 1e9;
    for (const b of this.bugs) {
      if (!b.catchable || b.catchers >= 1) continue;
      const d = Math.hypot(b.pos.x - m.pos.x, b.pos.z - m.pos.z);
      let crowd = 0;
      for (const o of this.members) if (o !== m && o.stats?.canCatch && Math.hypot(o.pos.x - b.pos.x, o.pos.z - b.pos.z) < 1.2) crowd++;
      const score = d + crowd * 1.8;
      if (score < bs) { bs = score; best = b; }
    }
    return best;
  }

  updateMember(m, dt) {
    const ch = m.ch, s = m.stats;
    m.t -= dt;
    // 並ぶ（編成の画面）
    if (this.mode === 'lineup') {
      this.moveTo(m, m.lineAt, s.speed * 1.6, dt, Math.PI);
      if (ch.loco === 'fly') ch.root.position.y *= Math.exp(-dt * 3);
      return;
    }
    if (!s.canCatch) {
      // 取らない人：親は部屋の上に浮かび、コーンと箱はその場に立つ
      if (ch.loco === 'holo') {
        ch.root.position.set(0.5 + Math.sin(this.t * 0.2) * 0.4, 1.45, 3.2);
        ch.root.rotation.y = Math.PI + Math.sin(this.t * 0.3) * 0.25;
      } else this.moveTo(m, HOMES[m.slot % HOMES.length], 0.8, dt, Math.PI);
      return;
    }
    if (m.state === 'seek' || m.state === 'work') m.workT += dt;
    if (m.state === 'idle') {
      ch.rig.walkSpeed = 0;
      if (m.t > 0) return;
      if (m.workT >= m.breakAt) { this.startBreak(m); return; }
      const b = this.pick(m);
      if (b) { m.bug = b; b.catchers++; m.state = 'seek'; m.t = 7; return; }
      // バグがない：部屋をぶらぶら（人のいない所へ）
      m.state = 'roam';
      m.goal = this.freeSpot(m, ROAM);
      m.t = 8;
    } else if (m.state === 'roam') {
      const arrived = this.moveTo(m, m.goal, s.speed * 0.6, dt);
      if (ch.loco === 'fly') ch.root.position.y += (0.25 - ch.root.position.y) * (1 - Math.exp(-dt * 2));
      // 歩いているあいだも、空いたバグがあれば向かう
      if ((m.scanT = (m.scanT || 0) - dt) <= 0) {
        m.scanT = 0.5;
        const b = this.pick(m);
        if (b) { m.bug = b; b.catchers++; m.state = 'seek'; m.t = 7; return; }
      }
      if (arrived && m.state === 'roam') { m.state = 'look'; m.t = rand(1, 2.5); ch.rig.lookAt(null); }
      if (m.t <= 0) { m.state = 'idle'; m.t = 0.2; }
    } else if (m.state === 'look') {
      // 立ち止まって、きょろきょろ
      ch.rig.walkSpeed = 0;
      ch.root.rotation.y += Math.sin(this.t * 1.7 + m.slot) * dt * 0.6;
      if (m.t <= 0) { m.state = 'idle'; m.t = 0.1; }
    } else if (m.state === 'seek') {
      const b = m.bug;
      if (!b || b.state === 'dead') { this.release(m); m.state = 'idle'; m.t = 0.2; return; }
      // バグの下（地面）へ。飛べる人はバグの高さへ
      const to = this._v.set(b.pos.x - m.pos.x, 0, b.pos.z - m.pos.z);
      const dist = to.length();
      const reach = ch.loco === 'roll' ? 0.22 : 0.38;
      if (dist > reach) {
        to.multiplyScalar((dist - reach) / dist).add(m.pos);
        this.moveTo(m, to, s.speed, dt);
      }
      if (ch.loco === 'fly') ch.root.position.y += (Math.max(0, Math.min(0.9, b.pos.y - 0.82)) - ch.root.position.y) * (1 - Math.exp(-dt * 3));
      if (dist <= reach + 0.06 || m.t <= 0) {
        if (m.t <= 0) { this.release(m); m.state = 'idle'; m.t = 0.5; return; }
        m.state = 'work';
        b.state = 'caught';
        ch.rig.set('work');
        ch.rig.walkSpeed = 0;
      }
    } else if (m.state === 'work') {
      const b = m.bug;
      if (!b || b.state === 'dead') { this.release(m); this.cheer(m); return; }
      // 前に引き寄せて、直す
      const face = Math.atan2(b.pos.x - m.pos.x, b.pos.z - m.pos.z);
      ch.root.rotation.y = lerpAngle(ch.root.rotation.y, face, 1 - Math.exp(-dt * 10));
      const h = catchHeight(ch);
      b.hold = this._p.set(m.pos.x + Math.sin(face) * 0.3, ch.loco === 'fly' ? ch.root.position.y + 0.82 : h, m.pos.z + Math.cos(face) * 0.3).clone();
      ch.rig.set('work');
      if (b.damage(s.work * dt)) {
        this.reward(b, m, s.reward);
        this.release(m);
        this.cheer(m);
      }
    } else if (m.state === 'cheer') {
      if (m.t <= 0) { m.state = 'idle'; m.t = 0.15; ch.rig.set('idle'); }
    } else if (m.state === 'break') {
      this.updateBreak(m, dt);
    }
  }

  // ------------------------------------------------------------ 休憩
  startBreak(m) {
    const ch = m.ch;
    const kinds = ch.loco === 'roll' ? ['lap', 'lap', 'window']
      : ch.loco === 'fly' ? ['patrol', 'patrol', 'window']
      : ch.kind === 'courier' ? ['dance', 'window', 'chat']
      : m.id === 'melon' || m.id === 'lounge' ? ['drink', 'drink', 'window', 'nap', 'chat']
      : ['window', 'nap', 'drink', 'stretch', 'chat', 'chat'];
    let kind = pickOne(kinds);
    let partner = null;
    if (kind === 'chat') {
      partner = this.members.find((o) => o !== m && o.stats?.canCatch && o.ch.loco === 'walk' && (o.state === 'idle' || o.state === 'roam' || o.state === 'look'));
      if (!partner) kind = 'window';
    }
    m.state = 'break';
    m.act = { kind, t: 0, dur: 0, arrived: false, partner, say: 0 };
    ch.rig.walkSpeed = 0;
    if (kind === 'window') { m.act.at = this.freeSpot(m, null, WINDOW_SPOTS); m.act.dur = rand(6, 10); }
    else if (kind === 'nap') { m.act.dur = rand(6, 9); m.act.arrived = true; ch.rig.set('nap'); ch.bubble.say('zz', 0.24); }
    else if (kind === 'drink') { m.act.dur = rand(4, 5.5); m.act.arrived = true; ch.bubble.say(m.id === 'melon' ? 'melon' : m.id === 'lounge' ? 'soda' : 'coffee', 0.24); }
    else if (kind === 'stretch') { m.act.dur = 2.6; m.act.arrived = true; ch.rig.set('stretch'); }
    else if (kind === 'lap') { m.act.dur = rand(8, 11); m.act.u = 0; m.act.arrived = true; ch.rig.set('joy', 99); }
    else if (kind === 'patrol') { m.act.dur = rand(7, 9); m.act.u = Math.atan2(m.pos.z - 3.4, m.pos.x - 0.3); m.act.arrived = true; ch.bubble.say('camera', 0.24); }
    else if (kind === 'dance') { m.act.dur = rand(5, 7); m.act.arrived = true; ch.rig.set('joy', 99); ch.bubble.say('note', 0.26); }
    else if (kind === 'chat') {
      // ふたりで向かい合う所（まんなか）
      const p = partner;
      this.release(p);
      p.state = 'break';
      p.act = { kind: 'chat', t: 0, dur: 0, arrived: false, partner: m, say: 0.6 };
      const mid = this.freeSpot(m, ROAM);
      const ang = Math.random() * Math.PI;
      m.act.at = V(mid.x + Math.cos(ang) * 0.42, 0, mid.z + Math.sin(ang) * 0.42);
      p.act.at = V(mid.x - Math.cos(ang) * 0.42, 0, mid.z - Math.sin(ang) * 0.42);
      m.act.dur = p.act.dur = rand(5, 7);
    }
  }

  updateBreak(m, dt) {
    const ch = m.ch, a = m.act, s = m.stats;
    if (!a) { m.state = 'idle'; return; }
    if (!a.arrived) {
      // 行き先へ歩く（おしゃべりは相手も向かう）
      const done = this.moveTo(m, a.at, s.speed * 0.8, dt);
      if (done) {
        a.arrived = true;
        if (a.kind === 'window') { ch.rig.set('gaze', 99); ch.bubble.say('night', 0.24); a.say = 2.2; }
      }
      return;
    }
    a.t += dt;
    if (a.kind === 'window') {
      ch.root.rotation.y = lerpAngle(ch.root.rotation.y, 0, 1 - Math.exp(-dt * 4)); // 窓（+Z）を向く
      if (a.say > 0 && (a.say -= dt) <= 0) ch.bubble.show(false);
    } else if (a.kind === 'chat') {
      const p = a.partner;
      if (!p || p.state !== 'break' || p.act?.partner !== m) { this.endBreak(m); return; }
      if (p.act.arrived) {
        ch.root.rotation.y = lerpAngle(ch.root.rotation.y, Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z), 1 - Math.exp(-dt * 6));
        // 交互に吹き出し
        if ((a.say -= dt) <= 0) {
          a.say = 1.2;
          ch.bubble.say(Math.random() < 0.3 ? null : pickOne(CHAT), 0.24);
          p.ch.bubble.show(false);
          ch.rig.set(Math.random() < 0.35 ? 'wave' : 'idle', 0.8);
        }
      } else a.t -= dt; // 相手が着くまで時間を数えない
    } else if (a.kind === 'drink') {
      if (a.t > a.dur - 1 && ch.rig.state !== 'joy') ch.rig.set('joy', 0.9);
    } else if (a.kind === 'lap') {
      // 8 の字（掃除機の好きな動き。光の輪は虹＝ディスコ）
      a.u += dt * 0.55;
      const goal = this._v.set(0.4 + Math.sin(a.u) * 2.2, 0, 3.9 + Math.sin(a.u) * Math.cos(a.u) * 0.9);
      this.moveTo(m, goal, s.speed * 1.1, dt);
    } else if (a.kind === 'patrol') {
      // 天井の近くを周回して、ときどき撮る
      a.u += dt * 0.6;
      const goal = this._v.set(0.4 + Math.cos(a.u) * 2.3, 0, 4.25 + Math.sin(a.u) * 0.6);
      this.moveTo(m, goal, s.speed * 0.9, dt);
      ch.root.position.y += (0.85 - ch.root.position.y) * (1 - Math.exp(-dt * 2));
      if (Math.sin(a.t * 2.3) > 0.97) ch.rig.set('work', 0.25);
    } else if (a.kind === 'dance') {
      ch.root.rotation.y += Math.sin(a.t * 4) * dt * 2.2;
    }
    if (a.t >= a.dur) this.endBreak(m);
  }

  endBreak(m, quiet = false) {
    const a = m.act;
    if (!a) return;
    m.act = null;
    m.ch.bubble.show(false);
    m.ch.rig.set(quiet ? 'idle' : a.kind === 'nap' ? 'surprise' : 'idle', quiet ? 0 : 0.6);
    m.ch.rig.lookAt(null);
    m.workT = 0;
    m.breakAt = rand(18, 40);
    if (m.state === 'break') { m.state = 'idle'; m.t = rand(0.2, 0.8); }
    if (!quiet && a.kind === 'chat' && a.partner?.act?.partner === m) this.endBreak(a.partner);
  }

  /** 人のいない所（範囲 R の中か、spots の中から） */
  freeSpot(m, R, spots = null) {
    let best = null, bd = -1;
    for (let i = 0; i < 10; i++) {
      const p = spots ? pickOne(spots).clone() : V(rand(R.x0, R.x1), 0, rand(R.z0, R.z1));
      let near = 1e9;
      for (const o of this.members) if (o !== m) near = Math.min(near, Math.hypot(o.pos.x - p.x, o.pos.z - p.z), o.act?.at ? Math.hypot(o.act.at.x - p.x, o.act.at.z - p.z) : 1e9);
      if (near > bd) { bd = near; best = p; }
      if (near > 1.6) break;
    }
    return best;
  }

  /** 近づきすぎた人どうしを押し合う。机と椅子のまわり・部屋の外には出さない */
  separate(dt) {
    const ms = this.members;
    const k = 1 - Math.exp(-dt * 10);
    for (let i = 0; i < ms.length; i++) {
      const a = ms[i];
      if (a.ch.loco === 'holo') continue;
      for (let j = i + 1; j < ms.length; j++) {
        const b = ms[j];
        if (b.ch.loco === 'holo') continue;
        // 飛んでいるドローンは、ほかの人の上を通ってよい
        if ((a.ch.loco === 'fly' && a.ch.root.position.y > 0.3) || (b.ch.loco === 'fly' && b.ch.root.position.y > 0.3)) continue;
        const min = (a.ch.width + b.ch.width) * 0.48 + 0.08;
        let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        let d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d < 1e-4) { dx = Math.random() - 0.5; dz = Math.random() - 0.5; d = Math.hypot(dx, dz); }
        const push = (min - d) * k;
        const wa = a.stats?.canCatch === false ? 0 : a.state === 'work' ? 0.3 : 1;
        const wb = b.stats?.canCatch === false ? 0 : b.state === 'work' ? 0.3 : 1;
        const sum = wa + wb || 1;
        a.pos.x -= (dx / d) * push * (wa / sum); a.pos.z -= (dz / d) * push * (wa / sum);
        b.pos.x += (dx / d) * push * (wb / sum); b.pos.z += (dz / d) * push * (wb / sum);
      }
    }
    for (const m of ms) {
      if (m.ch.loco === 'holo') continue;
      m.pos.x = Math.max(ROOM.x0, Math.min(ROOM.x1, m.pos.x));
      m.pos.z = Math.max(ROOM.z0, Math.min(ROOM.z1, m.pos.z));
      // 机と椅子の箱から出す（いちばん近い辺へ）
      const B = DESK_BOX;
      if (m.pos.x > B.x0 && m.pos.x < B.x1 && m.pos.z > B.z0 && m.pos.z < B.z1) {
        const dl = m.pos.x - B.x0, dr = B.x1 - m.pos.x, df = m.pos.z - B.z0;
        if (df <= dl && df <= dr) m.pos.z = B.z0; else if (dl < dr) m.pos.x = B.x0; else m.pos.x = B.x1;
      }
      m.ch.root.position.x = m.pos.x;
      m.ch.root.position.z = m.pos.z;
    }
  }

  cheer(m) {
    m.state = 'cheer';
    m.t = 0.55;
    m.bug = null;
    m.ch.rig.set(Math.random() < 0.4 ? 'joy' : 'idle', 0.6);
    if (m.ch.loco === 'fly') m.ch.root.position.y *= 0.5;
  }

  /** to へ歩く。着いたら true */
  moveTo(m, to, speed, dt, faceEnd = null) {
    const ch = m.ch;
    const dx = to.x - m.pos.x, dz = to.z - m.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.06) {
      const step = Math.min(d, speed * dt);
      m.pos.x += (dx / d) * step;
      m.pos.z += (dz / d) * step;
      ch.rig.walkSpeed = speed;
      ch.root.rotation.y = lerpAngle(ch.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
    } else {
      ch.rig.walkSpeed = 0;
      if (faceEnd != null) ch.root.rotation.y = lerpAngle(ch.root.rotation.y, faceEnd, 1 - Math.exp(-dt * 5));
    }
    ch.root.position.x = m.pos.x;
    ch.root.position.z = m.pos.z;
    return d <= 0.06;
  }

  /** 1 匹直した。b・m が null なら見えないところで直した（ガチャのあいだ） */
  reward(b, m, mult) {
    const d = this.data;
    const task = d.task;
    let n = Math.round(bugReward(task) * mult);
    d.bugsTotal = (d.bugsTotal || 0) + 1;
    let lucky = false;
    if (this.mods?.lucky42 && d.bugsTotal % 42 === 0) { n *= 42; lucky = true; }
    this.g.gacha.earn(n);
    d.fixed += 1;
    if (b) {
      this.g.fx.burst(b.pos, [2.2, 0.6, 1.4], { count: lucky ? 60 : 18, speed: 1.4, size: 0.04, life: 0.6 });
      this.g.ui.home.popup(b.pos, `+${n.toLocaleString('en-US')}`, lucky ? 'lucky' : '');
      this.g.audio.sfx('pop', { minGap: 0.06, pitch: 0.9 + Math.random() * 0.25 });
      if (Math.random() < 0.35 || lucky) this.g.office.log(`✓ bug_${(d.bugsTotal & 0xfff).toString(16).padStart(3, '0')} ${m ? m.id : 'tap'} +${n}`);
    }
    if (d.fixed >= BUGS_PER_TASK) {
      const bonus = taskBonus(task, this.mods);
      this.g.gacha.earn(bonus);
      d.task += 1;
      d.fixed = 0;
      this.refreshStats();
      if (!this.g.director.active) this.g.onTaskDone(task, bonus);
    }
    this.g.onEarn();
  }

  /** 画面のタップ：当たったバグを手伝って直す */
  tap(ray) {
    if (this.mode !== 'work') return false;
    const hits = ray.intersectObjects(this.bugs.map((b) => b.hit), false);
    if (!hits.length) return false;
    const b = hits[0].object.userData.bug;
    if (!b || b.state === 'dead') return false;
    this.g.audio.sfx('tapBug');
    if (b.damage(b.hpMax * TAP_DAMAGE)) this.reward(b, null, this.avgReward());
    else this.g.fx.burst(b.pos, [2.2, 0.6, 1.4], { count: 6, speed: 0.8, size: 0.03, life: 0.4 });
    return true;
  }

  avgReward() {
    const c = this.members.filter((m) => m.stats?.canCatch);
    return c.length ? c.reduce((a, m) => a + m.stats.reward, 0) / c.length : 1;
  }

  clearBugs() {
    for (const b of this.bugs) b.dispose();
    this.bugs = [];
    for (const m of this.members) { m.bug = null; this.endBreak(m, true); m.state = 'idle'; }
  }

  snapshot() {
    return { mode: this.mode, team: this.members.map((m) => m.id), bugs: this.bugs.length, states: this.members.map((m) => (m.act ? `break:${m.act.kind}` : m.state)) };
  }
}

function catchHeight(ch) {
  if (ch.loco === 'roll') return 0.2;
  if (ch.kind === 'courier') return 0.95;
  return Math.max(0.3, ch.height * 0.72);
}

function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

export { FIELD };
