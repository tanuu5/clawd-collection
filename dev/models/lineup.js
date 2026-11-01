// 名簿の全キャラを横に並べる（模型の確認用）。?m=lineup
import { ROSTER, RARITIES } from '../../src/game/roster.js';
import { Character } from '../../src/game/models/index.js';

export default {
  title: 'Roster lineup',
  create({ THREE }) {
    const root = new THREE.Group();
    const chars = ROSTER.map((def, i) => {
      const ch = new Character(def);
      ch.root.position.x = (i - (ROSTER.length - 1) / 2) * 0.85;
      root.add(ch.root);
      return ch;
    });
    return {
      root,
      chars,
      update(dt) { for (const c of chars) c.update(dt); },
      setSil(on) { for (const c of chars) c.setSil(on ? 1 : 0, RARITIES[c.def.rarity].glow); },
      joy() { for (const c of chars) { c.rig.set('joy', 2.5); c.bubble.show(true); } },
      walk(on) { for (const c of chars) c.rig.walkSpeed = on ? 0.6 : 0; },
    };
  },
  toggles: {
    sil: { on: false, set: (m, on) => m.setSil(on) },
    walk: { on: false, set: (m, on) => m.walk(on) },
  },
  actions: { joy: (m) => m.joy() },
  views: {
    v1: { pos: [-5.95, 0.75, 2.9], target: [-5.95, 0.42, 0], fov: 32 },
    v2: { pos: [-3.40, 0.75, 2.9], target: [-3.40, 0.42, 0], fov: 32 },
    v3: { pos: [-0.85, 0.75, 2.9], target: [-0.85, 0.42, 0], fov: 32 },
    v4: { pos: [1.70, 0.75, 2.9], target: [1.70, 0.42, 0], fov: 32 },
    v5: { pos: [4.25, 0.75, 2.9], target: [4.25, 0.42, 0], fov: 32 },
    v6: { pos: [6.80, 0.75, 2.9], target: [6.80, 0.42, 0], fov: 32 },
  },
  background: '#2a2f3a',
};
