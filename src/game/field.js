// ホームのバグ取り（3D の動き）。数字は idle.js。
//   Clawd が机でコードを書くと、ホログラムの画面からバグが飛び出す。編成したチームが部屋の中で追いかけて、つかまえて直す。
//   直すとトークン（画面に「+120」）。42 匹でタスクが 1 件終わり、ボーナスと次のタスクへ。バグはタップしても手伝える。
//   mode：'work'（バグ取り）・'lineup'（編成の画面：机の前に並ぶ）・'off'（ガチャのあいだ。隠して、数字だけ進める）
import * as THREE from 'three';
import { BY_ID } from './roster.js';
import { Character } from './models/index.js';
import { Bug, FIELD } from './models/bug.js';
import { memberStats, teamMods, teamRate, bugHp, bugReward, BUGS_PER_TASK, taskBonus, TAP_DAMAGE } from './idle.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HOMES = [V(-1.2, 0, 3.0), V(1.7, 0, 2.9), V(-0.1, 0, 3.9), V(2.5, 0, 4.0), V(-2.2, 0, 3.8)];
const LINEUP_Z = 4.45;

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
        m = { id, ch, state: 'idle', bug: null, t: Math.random(), pos: HOMES[i % HOMES.length].clone(), face: Math.PI + (Math.random() - 0.5) };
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
    if (mode !== 'work') for (const m of this.members) { this.release(m); m.state = 'idle'; m.ch.rig.set('idle'); m.ch.rig.walkSpeed = 0; }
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
    if (this.spawnT > 0 || this.bugs.length >= Math.min(9, want)) return;
    this.spawnT = 0.55 + Math.random() * 0.6;
    const task = this.data.task;
    const from = this.g.office.spawnPoint(this._p).clone();
    const b = new Bug(from, bugHp(task) * (this.mods?.hp || 1), bugReward(task));
    this.group.add(b.group);
    this.bugs.push(b);
    this.g.office.bugOut();
    this.g.main.rig.lookAt(from);
    clearTimeout(this._lookT);
    this._lookT = setTimeout(() => this.g.main.rig.lookAt(null), 700);
    this.g.audio.sfx('spawn', { minGap: 0.15 });
  }

  /** いちばん近い、まだ人が少ないバグ */
  pick(m) {
    let best = null, bd = 1e9;
    for (const b of this.bugs) {
      if (!b.catchable || b.catchers >= 2) continue;
      const dd = this._v.set(b.pos.x - m.pos.x, 0, b.pos.z - m.pos.z).length() + b.catchers * 1.5;
      if (dd < bd) { bd = dd; best = b; }
    }
    return best;
  }

  updateMember(m, dt) {
    const ch = m.ch, s = m.stats;
    m.t -= dt;
    // 並ぶ（編成の画面）
    if (this.mode === 'lineup') {
      this.moveTo(m, m.lineAt, s.speed * 1.6, dt, Math.PI);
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
    if (m.state === 'idle') {
      ch.rig.walkSpeed = 0;
      if (m.t <= 0) {
        const b = this.pick(m);
        if (b) { m.bug = b; b.catchers++; m.state = 'seek'; m.t = 7; }
        else m.t = 0.3 + Math.random() * 0.4;
      }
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
    }
  }

  cheer(m) {
    m.state = 'cheer';
    m.t = 0.55;
    m.bug = null;
    m.ch.rig.set(Math.random() < 0.4 ? 'joy' : 'idle', 0.6);
    if (m.ch.loco === 'fly') m.ch.root.position.y *= 0.5;
  }

  moveTo(m, to, speed, dt, faceEnd = null) {
    const ch = m.ch;
    const dx = to.x - m.pos.x, dz = to.z - m.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.03) {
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
    for (const m of this.members) { m.bug = null; m.state = 'idle'; }
  }

  snapshot() {
    return { mode: this.mode, team: this.members.map((m) => m.id), bugs: this.bugs.length, states: this.members.map((m) => m.state) };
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
