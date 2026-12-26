import * as coast from '../ages/coast.ts';
import * as forest from '../ages/forest.ts';
import * as marsh from '../ages/marsh.ts';
import * as mountain from '../ages/mountain.ts';
import * as volcano from '../ages/volcano.ts';
import { BONE, knot, pole, rock, ROPE, TAU, type Spot } from '../buildings.ts';
import { PATINA, prow, type Flat } from '../epochs.ts';
import { lerp, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder } from '../lib/engine/mesh.ts';
import { joint } from '../rig.ts';
import { both } from '../trade.ts';
import { any, apron, banks, caps, cordeau, core, courses, CREST, downstream, few, fine, flagpole, FLAT, jet, own, pick, planks, recess, skin, slope, sprig, staging, stones, upstream, walkway, type Dam, type Land, type Step } from './kit.ts';

/**
 * Le bronze : un barrage de castor bien rangé. Du bois couché entre des pieux, de la terre et des branches pour le boucher,
 * une vanne de planches que l'on lève à la corde. La montagne et le volcan, qui n'ont pas de bois, empilent leur pierre.
 */

/** L'ouverture de la vanne, et la pente des deux faces. */
const GAP = 0.17;
const [SILL, HEAD] = [-0.12, 0.33];
const face = slope([-0.8, 0.43], [0.45, 0.25]);
const back = slope([-0.3, 0.46], [0.44, 0.24]);
/** Là où la vanne coulisse, côté lac, et la hauteur du treuil. */
const GZ = -0.3;
const REEL = 0.86;
/** Jusqu'où va un rang, à cette hauteur : les plus bas s'arrêtent dans la rive. */
const reach = (y: number): number => lerp(0.74, 1.24, (y + 0.8) / 1.25);
const top = (step: Step): number => (step === 1 ? 0.03 : step === 2 ? 0.16 : 0.45);

/** Les rangs d'un bord à l'autre, coupés par la vanne : `lay` pose chacun, de `x0` à `x1`, à la hauteur `y`. */
function rows(step: Step, high: number, lay: (x0: number, x1: number, y: number, k: number) => void): void {
  for (let k = 0, y = -0.76; y < top(step) - high * 0.4; k++, y += high) {
    const far = reach(y);
    if (y + high * 0.5 > SILL && y - high * 0.5 < HEAD) { lay(-far, -GAP - 0.02, y, k); lay(GAP + 0.02, far, y, k); } else lay(-far, far, y, k);
  }
}
/** Le talus de terre et de branches, côté lac. */
function caulk(b: Builder, step: Step, clay: readonly string[], sticks: readonly string[], n: number, r = 0.013): void {
  if (step === 1) return;
  const y1 = top(step) - 0.01;
  for (const [x0, x1] of [[-1.16, -GAP - 0.1], [GAP + 0.1, 1.16]] as const) {
    const slab = upstream(x0, x1, [-0.32, 0.5], [y1, back(y1)]);
    const bump = Array.from({ length: 70 }, () => any(b, 0.022));
    const lay: Spot = (u, v) => { const p = slab(u, v); const k = Math.round(u * 9) * 5 + Math.round(v * 4); return [p[0], p[1], p[2] - 0.012 + bump[k]]; };
    skin(b, lay, 9, 4, (i, j) => b.use(pick(b, clay), { vary: 0.05, snow: 0.6 }));
    for (let k = 0; k < n; k++) {
      const [u, v] = [0.04 + 0.92 * ((k * 0.618) % 1), 0.4 + 0.58 * b.random()];
      const p = slab(u, v);
      const a = any(b, 0.7) + (k % 2 ? 0.5 : -0.4);
      const l = 0.09 + b.random() * 0.08;
      fine(b, () => pole(b, [p[0] - Math.cos(a) * l, p[1] - 0.035 - Math.abs(Math.sin(a)) * l * 0.5, p[2] - 0.05], [p[0] + Math.cos(a) * l, p[1] + Math.abs(Math.sin(a)) * l * 0.6, p[2] - 0.028], r * (0.8 + b.random() * 0.5), pick(b, sticks), { around: 4, both: true }));
    }
  }
}
/** Le treuil couché entre les deux montants, sa corde et ses poignées. */
function reel(b: Builder, wood: string, half: number, cord: string = ROPE, hand = wood): void {
  joint(b, 'winch', [0, REEL, GZ], () => b.move(0, REEL, GZ, () => {
    b.use(wood, { vary: 0.05, snow: 0.4 }).roll(Math.PI / 2, () => b.lathe([[0, -half], [0.026, -half], [0.028, 0], [0.026, half], [0, half]], 7));
    for (const x of [-0.1, 0.1]) b.use(cord, { vary: 0.04, snow: 0.3 }).move(x, 0, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0.028, -0.032], [0.038, -0.026], [0.038, 0.026], [0.028, 0.032]], 8)));
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) b.use(hand, { vary: 0.05, snow: 0.3 }).move(s * (half - 0.018), 0, 0, () => b.pitch((k * Math.PI) / 2 + 0.4, () => b.tube([[0, -0.08, 0], [0, 0.08, 0]], 0.01, 5)));
  }), -1.6);
  for (const x of [-0.1, 0.1]) joint(b, 'cord', [x, REEL, GZ - 0.036], () => void b.use(cord, { vary: 0.03, snow: 0.2 }).tube([[x, REEL, GZ - 0.036], [x, 0.4, GZ - 0.03]], 0.008, 4), 0.34 / 0.46);
}
/** La vanne : `leaf` dessine son vantail, large de `w`, de `y0` à `y1`, en `z`. */
function sluice(b: Builder, leaf: (w: number, y0: number, y1: number, z: number) => void): void {
  joint(b, 'gate', [0, 0, GZ], () => {
    leaf(0.4, -0.3, 0.4, GZ);
    // Les deux pitons où passe la corde, et la marque du joueur, la même des deux côtés.
    for (const x of [-0.1, 0.1]) knot(b, x, 0.405, GZ - 0.02, 0.02);
    for (const s of [-1, 1]) b.move(0, 0.23, GZ, () => b.turn(s > 0 ? 0 : Math.PI, () => {
      own(b);
      b.face([[-0.1, 0, 0.026], [0, -0.09, 0.026], [0.1, 0, 0.026], [0, 0.09, 0.026]]);
      own(b, 1);
      b.face([[-0.04, 0, 0.0275], [0, -0.036, 0.0275], [0.04, 0, 0.0275], [0, 0.036, 0.0275]]);
    }));
  }, 0.34);
}
const plankleaf = (b: Builder, tones: readonly string[], batten: string, n = 5) => (w: number, y0: number, y1: number, z: number): void => {
  for (let k = 0; k < n; k++) b.use(tones[k % tones.length], { vary: 0.07, snow: 0.4 }).move((k + 0.5 - n / 2) * (w / n), y0, z, () => b.box((w / n) * 0.93, y1 - y0 + any(b, 0.012), 0.036, { bevel: 0 }));
  for (const y of [y1 - 0.06, y1 - 0.34]) for (const s of [-1, 1]) b.use(batten, { vary: 0.04, snow: 0.4 }).move(0, y, z + s * 0.021, () => b.box(w * 0.96, 0.034, 0.012, { bevel: 0 }));
};
/** Le bec de bois ou de pierre où l'eau bascule. */
function lip(b: Builder, floor: () => void, cheek: () => void): void {
  floor();
  block3(b, -GAP, GAP, SILL - 0.045, SILL, -0.2, 0.4);
  cheek();
  for (const s of [-1, 1]) block3(b, s * GAP - 0.022, s * GAP + 0.022, SILL - 0.045, SILL + 0.13, 0.18, 0.41);
}
const block3 = (b: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => void b.move((x0 + x1) / 2, y0, (z0 + z1) / 2, () => b.box(x1 - x0, y1 - y0, z1 - z0, { bevel: 0.008 }));

interface Kind { core: string; stones: readonly string[]; wall: (b: Builder, step: Step) => void; lake: (b: Builder, step: Step) => void; deck: (b: Builder) => void; gate: (b: Builder, step: Step) => void; trim: (b: Builder) => void; rung: readonly [string, string] }

/** Une rangée de pieux devant la face aval, qui dépassent la crête. */
function stakes(b: Builder, step: Step, xs: readonly number[], draw: (foot: Vec3, head: Vec3, k: number) => void, high = 0.63): void {
  xs.forEach((x, k) => {
    const y1 = step === 1 ? 0.02 + any(b, 0.06) : step === 2 ? 0.42 + any(b, 0.05) : high + any(b, 0.035);
    const z = face(-0.8) + 0.075;
    draw([x + any(b, 0.01), -0.86, z], [x + any(b, 0.01), y1, face(0.45) + 0.055 - (y1 - 0.45) * 0.1], k);
  });
}
const lake = (b: Builder, step: Step, xs: readonly number[], draw: (foot: Vec3, head: Vec3, k: number) => void): void =>
  xs.forEach((x, k) => { const y1 = step === 1 ? 0.24 + any(b, 0.05) : 0.6 + any(b, 0.03); draw([x, -0.4, -0.31], [x + any(b, 0.01), y1, -0.265], k); });

const SPOTS = [-0.98, -0.66, -0.3, 0.3, 0.66, 0.98] as const;

const KINDS: Record<Land, Kind> = {
  // Des troncs clairs, écorcés, bouchés de glaise et de paille ; les chevaux de bois du foyer sur le portique.
  meadow: {
    core: '#9a6f42', stones: ['#b9b0a2', '#a39a8c', '#c3baab'], rung: ['#c9a26a', '#e0bb82'],
    wall: (b, step) => {
      rows(step, 0.122, (x0, x1, y, k) => {
        pole(b, [x0 - any(b, 0.04), y, face(y) + any(b, 0.008)], [x1 + any(b, 0.04) * (x1 > 0.5 ? 1 : 0), y + any(b, 0.01), face(y) + any(b, 0.008)], 0.064, pick(b, ['#c89f66', '#d8b27a', '#b98d55', '#cfa970']), { around: 8, both: true, bend: 0.4 });
        // La glaise et la paille, tassées entre deux troncs.
        fine(b, () => { for (let q = 0; q < 4; q++) { const x = lerp(x0, x1, (q + 0.2 + b.random() * 0.6) / 4); b.use(q % 2 ? '#b98a58' : '#d9b766', { vary: 0.08, snow: 0.6 }).move(x, y + 0.06, face(y) + 0.028, () => b.ball(0.08 + b.random() * 0.04, 0.02, 0.03, { detail: 0 })); } });
        if (k % 2) fine(b, () => { for (let q = 0; q < 3; q++) b.use('#e8cd82', { vary: 0.1, sway: 0.02, snow: 0.4 }).blade([lerp(x0, x1, b.random()), y + 0.06, face(y) + 0.045], [any(b, 0.6), -0.5, 1], 0.07, 0.014, [0, 1, 0.5]); });
      });
      stakes(b, step, SPOTS, (p, q) => { pole(b, p, q, 0.04, '#a87a48', { around: 7, tip: 'point', bend: 0.3 }); if (step > 1) fine(b, () => void b.use(ROPE, { vary: 0.04, snow: 0.3 }).move(q[0], 0.36, face(0.36) + 0.052, () => b.lathe([[0.042, -0.028], [0.05, -0.02], [0.05, 0.02], [0.042, 0.028]], 8))); });
    },
    lake: (b, step) => {
      caulk(b, step, ['#b48a5a', '#a67c4e', '#c09764'], ['#8f6b42', '#a8804f', '#c9a26a'], 20);
      lake(b, step, [-1.0, -0.68, -0.4, 0.4, 0.68, 1.0], (p, q) => pole(b, p, q, 0.032, '#a87a48', { around: 6, tip: 'point' }));
    },
    deck: (b) => planks(b, -FLAT - 0.12, FLAT + 0.12, 0.112, ['#d8b27a', '#c99f66', '#e2c08c'], { round: true, half: 0.255 }),
    gate: (b, step) => {
      for (const s of [-1, 1]) pole(b, [s * 0.235, -0.62, GZ], [s * 0.235, step === 2 ? 0.74 : 1.02, GZ], 0.036, '#a87a48', { around: 7, tip: 'none', bend: 0.1 });
      if (step < 3) return;
      pole(b, [-0.36, 0.99, GZ], [0.36, 0.99, GZ], 0.03, '#8d6238', { around: 6, both: true, bend: 0.1 });
      both((s) => { b.move(s * 0.36, 0.99, GZ, () => b.turn(s > 0 ? 0 : Math.PI, () => prow(b, 0.78))); knot(b, s * 0.235, 0.985, GZ + 0.03, 0.034); });
      reel(b, '#8d6238', 0.215, ROPE, '#d8b27a');
      sluice(b, plankleaf(b, ['#d2ab74', '#c1965c', '#dcb985'], '#8d6238'));
      lip(b, () => b.use('#b98d55', { vary: 0.05, snow: 0.3 }), () => b.use('#8d6238', { vary: 0.05, snow: 0.4 }));
    },
    trim: (b) => {
      flagpole(b, [0.235, 1.0, GZ], 0.42, 0.012, 0.27);
      for (const x of [-0.98, 0.98]) b.move(x, 0, 0, () => sprig(b, 'meadow', [0, 0.38, 0.33], 3, 0.8));
    },
  },
  // Les plus gros troncs de l'île, moussus, à peine ébranchés ; un cerf et un dragon de bois gardent la vanne.
  forest: {
    core: '#4d3b28', stones: ['#8b8b72', '#77795f', '#9a987f'], rung: ['#76543a', '#a06f43'],
    wall: (b, step) => {
      rows(step, 0.205, (x0, x1, y, k) => {
        const [p, q]: Vec3[] = [[x0 - any(b, 0.05), y + 0.03, face(y) - 0.03], [x1 + any(b, 0.05) * (x1 > 0.5 ? 1 : 0), y + 0.03 + any(b, 0.01), face(y) - 0.03]];
        forest.log(b, p, q, 0.112, pick(b, [forest.TRUNK.mid, forest.TRUNK.high, forest.TRUNK.low, '#6d4c34']), 9);
        // La mousse coiffe chaque tronc, des champignons sortent dessous.
        const n = Math.max(2, Math.round((q[0] - p[0]) / 0.2));
        for (let i = 0; i < n; i++) { const f = (i + 0.2 + b.random() * 0.6) / n; fine(b, () => b.move(lerp(p[0], q[0], f), y + 0.105, p[2] + 0.066, () => b.pitch(0.62, () => b.size(1.5, 1, 1, () => forest.pad(b, 0.046 + b.random() * 0.03, 0.026)))), i % 4 > 0); }
        fine(b, () => { for (let i = 0; i < n; i += 2) { const x = lerp(p[0], q[0], (i + 0.5 + any(b, 0.2)) / n); forest.shelf(b, x, y - 0.02 + b.random() * 0.05, p[2] + 0.118, 0.04 + b.random() * 0.02, ['#e6a54e', '#f0d3a0', '#d9793a'][(i + k) % 3]); } });
        if (k % 2) fine(b, () => forest.fern(b, lerp(p[0], q[0], 0.25 + 0.5 * b.random()), p[2] + 0.085, 0.72, y + 0.1));
      });
      stakes(b, step, [-0.92, -0.42, 0.42, 0.92], (p, q, k) => {
        pole(b, p, q, 0.06, forest.TRUNK.mid, { around: 8, tip: 'cut', bend: 0.5 });
        b.move(q[0], q[1] + 0.008, q[2], () => forest.pad(b, 0.052, 0.03));
        if (step === 3) fine(b, () => void b.use(ROPE, { vary: 0.05, snow: 0.3 }).move(q[0], 0.3, face(0.3) + 0.052, () => b.lathe([[0.062, -0.03], [0.072, -0.02], [0.072, 0.02], [0.062, 0.03]], 8)));
      }, 0.6);
    },
    lake: (b, step) => {
      caulk(b, step, ['#5c4630', '#6a5237', '#5f7236'], [forest.TRUNK.low, forest.TRUNK.mid, '#8d6846'], 22, 0.016);
      if (step > 1) for (const x of [-0.9, -0.55, 0.62, 0.95]) fine(b, () => forest.fern(b, x, -0.34, 0.9, 0.3), x < 0);
      lake(b, step, [-0.98, -0.5, 0.5, 0.98], (p, q) => pole(b, p, q, 0.042, forest.TRUNK.high, { around: 7, tip: 'point' }));
    },
    deck: (b) => {
      planks(b, -FLAT - 0.12, FLAT + 0.12, 0.132, ['#a8784a', '#916138', '#b98a58'], { round: true, half: 0.265, rag: 0.04 });
      fine(b, () => { for (let k = 0; k < 14; k++) b.move(lerp(-1.2, 1.2, (k + b.random()) / 14), CREST + 0.004, (k % 2 ? 1 : -1) * (0.23 + b.random() * 0.03), () => forest.pad(b, 0.034 + b.random() * 0.018, 0.022)); });
    },
    gate: (b, step) => {
      for (const s of [-1, 1]) {
        b.use(forest.TRUNK.mid, { vary: 0.05, snow: 0.4 }).tube([[s * 0.245, -0.62, GZ], [s * 0.245, 0.2, GZ], [s * 0.24, step === 2 ? 0.76 : 0.98, GZ]], [0.062, 0.052, 0.046], 8);
        if (step === 3) b.use('#d9954a', { glow: 1, vary: 0.02, snow: 0.2 }).move(s * 0.241, 0.72, GZ, () => b.lathe([[0.047, -0.02], [0.056, -0.014], [0.056, 0.014], [0.047, 0.02]], 9));
      }
      if (step < 3) return;
      forest.log(b, [-0.35, 1.0, GZ], [0.35, 1.0, GZ], 0.045, forest.TRUNK.high, 7);
      for (let k = 0; k < 4; k++) b.move(-0.24 + k * 0.16, 1.036, GZ, () => forest.pad(b, 0.05, 0.026));
      b.move(0.33, 1.02, GZ, () => forest.stag(b, 0.86));
      b.move(-0.33, 1.02, GZ, () => b.turn(Math.PI, () => forest.dragon(b, 0.86, PATINA, '#d9954a')));
      reel(b, forest.TRUNK.high, 0.215, '#b99b62', '#c98f58');
      sluice(b, plankleaf(b, ['#8d5f3a', '#7b5030', '#9c6c44'], forest.TRUNK.low, 4));
      lip(b, () => b.use('#8d6846', { vary: 0.05, snow: 0.3 }), () => b.use(forest.TRUNK.mid, { vary: 0.05, snow: 0.4 }));
    },
    trim: (b) => {
      flagpole(b, [-0.24, 0.98, GZ], 0.44, 0.013, 0.27);
      for (const [x, z, s] of [[0.52, 0.42, 1.2], [0.56, 0.44, 0.8], [-0.74, 0.35, 1]] as const) forest.cap(b, x, z > 0.4 ? -0.05 : 0.1, z, s);
    },
  },
  // Sur pilotis : l'osier tressé retient la vase, des bottes de roseau font le reste ; deux hérons tiennent le treuil.
  marsh: {
    core: '#4d3f2c', stones: ['#8d8468', '#7a7358', '#a19878'], rung: ['#8f7248', '#d9c07c'],
    wall: (b, step) => {
      const y1 = top(step);
      const wall = (x0: number, x1: number, y0: number): void => { if (y1 > y0 + 0.1) marsh.weave(b, downstream(x0, x1, [y0, face(y0) - 0.03], [y1 - 0.06, face(y1 - 0.06) - 0.03]), Math.round((x1 - x0) / few(0.115, 0.15)), Math.round((y1 - 0.06 - y0) / few(0.062, 0.09)), ['#a87c4a', '#caa368'], 0.02); };
      wall(-reach(-0.3), -GAP - 0.03, -0.62); wall(GAP + 0.03, reach(-0.3), -0.62); if (step > 1) wall(-GAP - 0.03, GAP + 0.03, -0.62 + 0);
      // Trois rangs de fascines : au pied, à mi-hauteur, sous la crête.
      for (const [y, r] of [[-0.68, 0.075], [-0.2, 0.05], [0.4, 0.058]] as const) if (y < y1) for (const [x0, x1] of y > SILL && y < HEAD ? [[-reach(y), -GAP], [GAP, reach(y)]] : [[-reach(y), reach(y)]]) {
        const z = face(y) + 0.02;
        const n = Math.max(3, Math.round((x1 - x0) / 0.4));
        marsh.bundle(b, Array.from({ length: n + 1 }, (_, k): Vec3 => [lerp(x0, x1, k / n), y + any(b, 0.006), z]), Array.from({ length: n + 1 }, (_, k) => r * (k % 2 ? 0.93 : 1.05)), [0, 0, 1], 7, y < 0 ? '#b7a45e' : marsh.DRY);
        fine(b, () => { for (let k = 0; k <= n * 2; k++) b.use('#8a6a3c', { vary: 0.05, snow: 0.3 }).move(lerp(x0, x1, (k + 0.5) / (n * 2 + 1)), y, z, () => b.roll(Math.PI / 2, () => b.lathe([[r * 1.0, -0.012], [r * 1.12, 0], [r * 1.0, 0.012]], 7))); });
      }
      stakes(b, step, [-1.02, -0.62, -0.23, 0.23, 0.62, 1.02], (p, q) => {
        const wide = 0.042;
        b.use(marsh.OAKEN[0], { vary: 0.06, snow: 0.3 }).tube([p, [lerp(p[0], q[0], 0.6), lerp(p[1], q[1], 0.6), lerp(p[2], q[2], 0.6)], q], [wide * 1.15, wide, wide * 0.95], 7);
        b.use('#cba272', { vary: 0.05, snow: 0.6 }).move(q[0], q[1], q[2], () => b.lathe([[wide * 0.95, -0.001], [0, 0.016]], 7));
        if (step === 3) fine(b, () => void b.use(marsh.RING, { glow: 1, vary: 0.02, snow: 0.2 }).move(q[0], q[1] - 0.06, q[2] + 0.002, () => b.lathe([[wide * 0.95, -0.018], [wide * 1.25, -0.012], [wide * 1.25, 0.012], [wide * 0.95, 0.018]], 8)));
      }, 0.66);
    },
    lake: (b, step) => {
      caulk(b, step, ['#6b5638', '#5c4a30', '#7a6642'], ['#8f7248', '#b99b5c', '#6b5742'], 12);
      if (step > 1) for (const [x, k] of [[-1.02, 1], [-0.62, 2], [0.56, 1], [0.94, 2]] as const) b.move(0, 0.02, 0, () => marsh.rush(b, x, -0.44, 1.35, k));
      lake(b, step, [-1.02, -0.62, 0.62, 1.02], (p, q) => { b.use(marsh.OAKEN[1], { vary: 0.06, snow: 0.3 }).tube([p, q], 0.036, 7); b.use('#cba272', { vary: 0.05, snow: 0.6 }).move(q[0], q[1], q[2], () => b.lathe([[0.036, -0.001], [0, 0.014]], 7)); });
    },
    deck: (b) => {
      planks(b, -FLAT - 0.12, FLAT + 0.12, 0.094, ['#a5865a', '#8f7248', '#b79869'], { half: 0.25, rag: 0.05 });
      // Deux nattes de roseau, bordées, là où l'on pose le pied.
      for (const [x0, x1] of [[-1.0, -0.36], [0.36, 1.0]] as const) skin(b, walkway(x0, x1, 0.12, 0.012), 9, 2, (i, j) => b.use((i + j) % 2 ? '#e2d08c' : '#cdb76e', { vary: 0.05, snow: 0.8 }));
    },
    gate: (b, step) => {
      both((s) => {
        marsh.bundle(b, [[s * 0.245, -0.62, GZ], [s * 0.245, 0.2, GZ], [s * 0.242, 0.72, GZ], [s * 0.24, step === 2 ? 0.76 : 1.0, GZ]], [0.055, 0.047, 0.04, 0.046], [0, 0, 1], 7);
        if (step === 3) for (const y of [0.12, 0.55, 0.92]) marsh.cuff(b, [s * 0.242, y, GZ], [0, 1, 0], 0.053, [0, 0, 1], 7);
      });
      if (step < 3) return;
      marsh.bundle(b, [[-0.36, 0.99, GZ], [0, 1.015, GZ], [0.36, 0.99, GZ]], [0.03, 0.036, 0.03], [0, 0, 1], 7);
      for (const x of [-0.15, 0.15]) marsh.cuff(b, [x, 1.007, GZ], [1, 0, 0], 0.041, [0, 0, 1], 7);
      both((s) => b.move(s * 0.34, 1.03, GZ, () => b.turn(s > 0 ? 0 : Math.PI, () => marsh.beak(b, 0.95))));
      reel(b, marsh.OAKEN[1], 0.21, '#d6bf80', '#b79869');
      sluice(b, (w, y0, y1, z) => {
        for (const s of [-1, 1]) b.move(0, 0, z, () => b.turn(s > 0 ? 0 : Math.PI, () => marsh.weave(b, (u, v) => [(u - 0.5) * w * 0.94, lerp(y0, y1 - 0.02, v), 0.012], few(6, 5), few(9, 6), ['#b98f58', '#d2ab74'], 0.009)));
        b.use(marsh.OAKEN[0], { vary: 0.05, snow: 0.4 });
        for (const x of [-w / 2, w / 2]) block3(b, x - 0.016, x + 0.016, y0, y1, z - 0.02, z + 0.02);
        for (const y of [y0, y1 - 0.03]) block3(b, -w / 2, w / 2, y, y + 0.032, z - 0.022, z + 0.022);
      });
      lip(b, () => b.use('#8f7248', { vary: 0.05, snow: 0.3 }), () => b.use(marsh.OAKEN[0], { vary: 0.05, snow: 0.4 }));
    },
    trim: (b) => {
      flagpole(b, [0.24, 1.0, GZ], 0.42, 0.012, 0.27);
      for (const [x, y, z, k] of [[-0.5, -0.5, 0.52, 2], [0.42, -0.54, 0.53, 1], [0.74, -0.2, 0.44, 2], [-0.84, -0.1, 0.43, 1]] as const) b.move(0, y, 0, () => marsh.rush(b, x, z, 1.15, k));
    },
  },
  // Pas un tronc à perdre : des blocs que l'on a roulés là, énormes, et trois pierres dressées en guise de portique.
  mountain: {
    core: '#5f5a55', stones: ['#a7a198', '#b6b0a6', '#979188', '#c6bfb2'], rung: ['#a76838', '#c98d55'],
    wall: (b, step) => {
      const y1 = top(step) + 0.01;
      const lay = (x0: number, x1: number, y0: number, h: number): void => { if (h > y0 + 0.08) courses(b, downstream(x0, x1, [y0, face(y0) - 0.05], [h, face(h) - 0.05]), { rows: Math.max(1, Math.round((h - y0) / 0.2)), width: 0.27, deep: 0.085, wild: 0.85, snow: 0.8 }); };
      lay(-reach(-0.1), reach(-0.1), -0.78, Math.min(y1, SILL - 0.02));
      if (step > 1) { lay(-1.2, -GAP - 0.02, SILL - 0.02, Math.min(y1, HEAD)); lay(GAP + 0.02, 1.2, SILL - 0.02, Math.min(y1, HEAD)); }
      if (step === 3) { // Le linteau, d'une seule pierre, et ses voisines.
        b.use(mountain.STONES[0], { vary: 0.03, snow: 0.9 }).move(0, 0.325, 0.29, () => b.box(0.56, 0.135, 0.17, { bevel: 0.03 }));
        lay(-1.22, -0.29, HEAD, 0.47); lay(0.29, 1.22, HEAD, 0.47);
      }
      for (const [x, y, r] of [[-0.44, 0.02, 0.05], [0.6, 0.18, 0.045], [-0.86, 0.3, 0.05]] as const) if (y < y1) mountain.drift(b, x, y, face(y) + 0.02, r);
    },
    lake: (b, step) => {
      const y1 = top(step);
      if (step > 1) courses(b, upstream(-1.2, 1.2, [-0.3, 0.38], [y1 + 0.01, 0.2]), { rows: 3, width: 0.27, deep: 0.08, wild: 0.9, snow: 0.8, gap: (p) => Math.abs(p[0]) < GAP + 0.03 && p[1] < HEAD });
      for (const [x, r] of [[-1.0, 0.11], [-0.76, 0.085], [-0.5, 0.1], [0.47, 0.1], [0.72, 0.12], [1.02, 0.09]] as const) rock(b, x, -0.02, -0.4 - any(b, 0.03), r, pick(b, ['#a7a198', '#b6b0a6']));
    },
    deck: (b) => {
      courses(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.25, -0.022), { rows: 3, width: 0.21, deep: 0.022, wild: 0.8, colors: ['#cfc7b8', '#bfb7a8', '#d8d1c3', '#b3aca1'], snow: 1 });
      both((s) => caps(b, (u) => { const x = lerp(-1.24, 1.24, u); return [x, CREST - 0.02, s * 0.272]; }, { wide: 0.075, thick: 0.075, width: 0.19, gap: (u) => s < 0 && Math.abs(u - 0.5) < 0.135 }));
    },
    gate: (b, step) => {
      both((s) => {
        const y1 = step === 2 ? 0.7 : 0.97;
        const w = Array.from({ length: 4 }, () => 0.9 + b.random() * 0.2);
        b.use(s > 0 ? '#b6b0a6' : '#a7a198', { vary: 0.04, snow: 0.8 }).move(s * 0.262, 0, GZ, () => b.lathe([[0.085 * w[0], -0.6], [0.078 * w[1], 0.1], [0.068 * w[2], 0.62], [0.058 * w[3], y1 - 0.02], [0.03, y1]], 7, { smooth: false, rough: 0.09, spin: s }));
      });
      if (step < 3) return;
      b.use('#c6bfb2', { vary: 0.03, snow: 1 }).move(0, 0.955, GZ, () => b.box(0.78, 0.1, 0.15, { bevel: 0.026 }));
      mountain.drift(b, -0.22, 1.052, GZ, 0.075, 0.035);
      b.move(0.0, 1.04, GZ, () => mountain.horns(b, 1.2));
      reel(b, mountain.LARCH[0], 0.2, ROPE, mountain.LARCH[2]);
      sluice(b, (w, y0, y1, z) => { plankleaf(b, mountain.LARCH, mountain.LARCH_DARK, 4)(w, y0, y1, z); for (const s of [-1, 1]) for (const y of [y1 - 0.043, y1 - 0.323]) for (const x of [-0.14, 0.14]) b.use(mountain.GILT, { glow: 1, vary: 0.02, snow: 0.2 }).move(x, y, z + s * 0.03, () => b.ball(0.014, 0.014, 0.009, { detail: 0 })); });
      lip(b, () => b.use('#b3aca1', { vary: 0.05, snow: 0.6 }), () => b.use('#8f887d', { vary: 0.05, snow: 0.7 }));
    },
    trim: (b) => {
      flagpole(b, [-0.33, 0.96, GZ], 0.46, 0.013, 0.26);
      for (const [x, y] of [[-0.36, 0.04], [0.5, 0.28], [-0.9, 0.12], [0.92, 0.04], [0.3, -0.34]] as const) mountain.grass(b, [x, y, face(y) + 0.035], 1.3);
    },
  },
  // Les orgues du volcan, couchées comme des rondins, à joints de terre rouge ; le portique est de colonnes debout.
  volcano: {
    core: '#8a3f2c', stones: ['#655c63', '#82777c', '#a4553d'], rung: ['#5d5051', '#a4553d'],
    wall: (b, step) => {
      rows(step, 0.142, (x0, x1, y, k) => {
        // Une orgue n'est jamais d'un seul tenant : elle casse net, de loin en loin.
        const n = Math.max(1, Math.round((x1 - x0) / 0.62));
        for (let i = 0; i < n; i++) {
          const [a, c] = [lerp(x0, x1, i / n) + (i ? any(b, 0.05) : any(b, 0.04)), lerp(x0, x1, (i + 1) / n) - 0.012];
          prism(b, [a, y, face(y) - 0.012], c - a, 0.08, [5, 7, 8, 7][(k + i) % 4], volcano.BASALT[(k * 2 + i) % 4]);
        }
        fine(b, () => { for (let q = 0; q < 3; q++) b.use(volcano.SCORIA[q], { vary: 0.08, snow: 0.4 }).move(lerp(x0, x1, (q + b.random()) / 3), y + 0.07, face(y) + 0.03, () => b.ball(0.07, 0.018, 0.026, { detail: 0 })); });
      });
      stakes(b, step, [-0.96, -0.6, 0.6, 0.96], (p, q) => b.move(0, 0, 0, () => volcano.column(b, q[0], (p[2] + q[2]) / 2 - 0.01, q[1], 0.056, { from: -0.86, sides: q[0] > 0 ? 7 : 5, lean: 0 })), 0.64);
    },
    lake: (b, step) => {
      if (step > 1) { const y1 = top(step) - 0.01; for (const [x0, x1] of [[-1.16, -GAP - 0.12], [GAP + 0.12, 1.16]] as const) skin(b, upstream(x0, x1, [-0.32, 0.46], [y1, back(y1)]), 8, 3, () => b.use(pick(b, ['#6a4a42', '#7a5046', '#5d4a48', '#8c4836']), { vary: 0.06, snow: 0.7 })); }
      for (const [x, h] of [[-1.04, 0.5], [-0.92, 0.62], [-0.66, 0.4], [-0.46, 0.56], [0.46, 0.44], [0.68, 0.6], [0.94, 0.5], [1.06, 0.38]] as const) volcano.column(b, x, -0.33 - any(b, 0.03), step === 1 ? h * 0.4 : h, 0.058, { from: -0.5 });
    },
    deck: (b) => {
      stones(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.25, -0.02), 3, 0.19, { depth: 0.022, lit: 0.45, accent: 0.12, gap: 0.009 });
      b.use('#8a3f2c', { vary: 0.02, snow: 0.6 });
      skin(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.25, -0.02), 12, 1, () => {});
    },
    gate: (b, step) => {
      both((s) => volcano.column(b, s * 0.255, GZ, step === 2 ? 0.7 : 0.98 + (s > 0 ? 0.05 : 0), 0.064, { from: -0.6, sides: s > 0 ? 7 : 5, lean: 0 }));
      if (step < 3) return;
      prism(b, [-0.37, 0.95, GZ], 0.74, 0.052, 7, volcano.BASALT[2]);
      both((s) => { volcano.shard(b, [s * 0.3, 0.98, GZ], [s * 0.38, 1.2, GZ - 0.01], 0.036); volcano.shard(b, [s * 0.25, 1.0, GZ + 0.02], [s * 0.26, 1.13, GZ + 0.03], 0.026); });
      reel(b, '#4a3a38', 0.195, '#c9a26a', volcano.BRASS);
      sluice(b, (w, y0, y1, z) => {
        b.use('#c9853a', { glow: 1, vary: 0.02, snow: 0.2 }).move(0, y0, z, () => b.box(w, y1 - y0, 0.034, { bevel: 0.006 }));
        for (const s of [-1, 1]) for (const y of [y1 - 0.04, y1 - 0.31, y0 + 0.05]) { b.use(volcano.BRASS, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, y, z + s * 0.018, () => b.box(w * 0.98, 0.028, 0.012, { bevel: 0, middle: true })); for (const x of [-0.16, -0.055, 0.055, 0.16]) b.move(x, y, z + s * 0.025, () => b.ball(0.012, 0.012, 0.008, { detail: 0 })); }
      });
      lip(b, () => b.use(volcano.BASALT[2], { vary: 0.05, snow: 0.6 }), () => b.use(volcano.BASALT[1], { vary: 0.05, snow: 0.6 }));
    },
    trim: (b) => {
      flagpole(b, [0.255, 1.02, GZ], 0.42, 0.013, 0.26);
      for (const s of [-1, 1]) b.move(s * 0.6, 0.66, face(0.4) + 0.06, () => volcano.firebasket(b, -0.02, 0.85));
    },
  },
  // Ce que la mer a rendu : des espars gris, des gabions de galets dans leurs filets, les côtes d'une baleine en portique.
  coast: {
    core: '#a89878', stones: ['#a3a5a2', '#c9c5bd', '#8f918f', '#e6e0d5'], rung: [coast.salted(0.2), coast.salted(0.8)],
    wall: (b, step) => {
      rows(step, 0.108, (x0, x1, y, k) => {
        const tilt = any(b, 0.014);
        coast.spar(b, [x1 + any(b, 0.06) * (x1 > 0.5 ? 1 : 0), y - tilt, face(y) + any(b, 0.014)], [x0 - any(b, 0.06), y + tilt, face(y) + any(b, 0.014)], 0.052 + b.random() * 0.012, 0.1 + b.random() * 0.8, 7);
        if (k % 3 === 0) fine(b, () => { for (let q = 0; q < 4; q++) coast.pebble(b, lerp(x0, x1, (q + b.random()) / 4), y + 0.05, face(y) + 0.045, 0.026); });
      });
      // Les gabions, entre les pieux.
      if (step > 1) for (const [x, y, w] of [[-0.5, -0.56, 0.3], [0.47, -0.55, 0.28], [-0.82, 0.04, 0.26], [0.84, 0.06, 0.26]] as const) {
        for (let k = 0; k < 13; k++) coast.pebble(b, x + (((k * 0.618) % 1) - 0.5) * w * 0.82, y + ((k % 4) - 1.5) * 0.058, face(y) + 0.075 + any(b, 0.012), 0.04 + b.random() * 0.012);
        fine(b, () => coast.net(b, (u, v) => [x + (u - 0.5) * w, y - 0.13 + v * 0.26, face(y) + 0.07 + 0.062 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) ** 0.5], 5, 4, 0));
      }
      stakes(b, step, [-1.02, -0.66, -0.27, 0.27, 0.66, 1.02], (p, q) => coast.spar(b, p, q, 0.037, 0.15 + b.random() * 0.3, 7), 0.66);
    },
    lake: (b, step) => {
      caulk(b, step, [coast.SAND, '#d9c08a', '#ecd8a6'], [coast.salted(0.2), coast.salted(0.5), coast.salted(0.9)], 16);
      lake(b, step, [-1.0, -0.62, 0.62, 1.0], (p, q) => coast.spar(b, p, q, 0.034, 0.3, 7));
      if (step === 3) { fine(b, () => coast.net(b, (u, v) => { const x = lerp(-0.95, -0.4, u); const y = lerp(0.12, 0.58 - 0.1 * Math.sin(u * Math.PI), v); return [x, y, -0.31 - (1 - v) * 0.12]; }, 7, 4, 5)); coast.oyat(b, [0.8, 0.28, -0.34], 1.2); coast.oyat(b, [-1.08, 0.3, -0.33], 1.1); }
    },
    deck: (b) => planks(b, -FLAT - 0.12, FLAT + 0.12, 0.1, [coast.salted(0.75), coast.salted(0.35), coast.salted(0.95), coast.salted(0.55)], { half: 0.25, rag: 0.055 }),
    gate: (b, step) => {
      // Deux côtes de baleine, qui se rejoignent au-dessus de la vanne.
      both((s) => coast.limb(b.use(BONE, { vary: 0.03, snow: 0.4 }), step === 2 ? [[s * 0.22, -0.6, GZ], [s * 0.27, 0, GZ], [s * 0.3, 0.5, GZ]] : [[s * 0.22, -0.6, GZ], [s * 0.27, 0, GZ], [s * 0.3, 0.5, GZ], [s * 0.255, 0.86, GZ], [s * 0.13, 1.08, GZ], [s * -0.02, 1.16, GZ - s * 0.02]], step === 2 ? [0.05, 0.05, 0.045] : [0.05, 0.05, 0.047, 0.041, 0.032, 0.018], 8, [0, 0, 1]));
      if (step < 3) return;
      knot(b, 0, 1.13, GZ, 0.05);
      b.use(coast.HEMP, { vary: 0.04, snow: 0.3 });
      both((s) => { b.move(s * 0.262, REEL, GZ, () => b.lathe([[0.05, -0.03], [0.058, -0.02], [0.058, 0.02], [0.05, 0.03]], 8)); coast.strung(b, [s * 0.25, 0.87, GZ + 0.03], [s * 0.07, 1.11, GZ + 0.03], 3, 0.8); });
      reel(b, coast.salted(0.25), 0.245, coast.HEMP, coast.salted(0.8));
      sluice(b, plankleaf(b, [coast.salted(0.6), '#6fae9f', coast.salted(0.85), '#86bfae'], coast.salted(0.1)));
      lip(b, () => b.use(coast.salted(0.4), { vary: 0.05, snow: 0.3 }), () => b.use(coast.salted(0.15), { vary: 0.05, snow: 0.4 }));
    },
    trim: (b) => {
      flagpole(b, [1.02, 0.6, 0.305], 0.5, 0.012, 0.26);
      for (const [x, y] of [[-0.36, 0.14], [0.4, -0.1], [0.95, 0.24]] as const) b.move(x, y, face(y) + 0.06, () => b.pitch(Math.PI / 2 - 0.2, () => coast.starfish(b, 0, 0, 0, 0.055, x > 0 ? '#ea8a4e' : '#d9604a')));
      for (const [x, z, k] of [[-0.62, 0.56, 0], [0.24, 0.6, 1], [0.7, 0.5, 2]] as const) coast.scallop(b, x, -0.6 + Math.abs(x) * 0.25, z, 0.05, k * 2, coast.SHELLS[k]);
      coast.gull(b, [-0.66, 0.68, 0.31], 0.5, 0.95);
    },
  },
};
/** Une orgue de basalte couchée le long de x : des pans inégaux, un bout clair. */
function prism(b: Builder, [x, y, z]: Vec3, long: number, r: number, sides: number, tone: string): void {
  const spin = b.random() * TAU;
  const plan = Array.from({ length: sides }, (_, k): Flat => { const a = ((k + any(b, 0.24)) / sides) * TAU + spin; const q = r * (0.9 + b.random() * 0.2); return [Math.sin(a) * q, Math.cos(a) * q]; });
  const at = (px: number, k: number, f = 1): Vec3 => { const [p, q] = plan[k % sides]; return [px, y + p * f, z + q * f]; };
  const cut = 0.012;
  for (let k = 0; k < sides; k++) {
    b.use(mix(tone, volcano.EDGE, b.random() * 0.22), { vary: 0.05, snow: 0.8 }).face([at(x, k + 1), at(x + long, k + 1), at(x + long, k), at(x, k)].reverse());
    b.use(mix(tone, volcano.EDGE, 0.5), { vary: 0.03, snow: 0.5 }).face([at(x, k), at(x - cut, k, 0.86), at(x - cut, k + 1, 0.86), at(x, k + 1)]).face([at(x + long, k + 1), at(x + long + cut, k + 1, 0.86), at(x + long + cut, k, 0.86), at(x + long, k)]);
  }
  b.use(mix(tone, volcano.EDGE, 0.35), { vary: 0.05, snow: 0.4 }).face(plan.map((_, k) => at(x - cut, sides - 1 - k, 0.86)).reverse()).face(plan.map((_, k) => at(x + long + cut, k, 0.86)).reverse());
}

export const bronze: Dam = (b, land, step) => {
  const kind = KINDS[land];
  const hole = [[-GAP, GAP, SILL, HEAD]] as const;
  joint(b, 'still', [0, 0, 0], () => {
    core(b.use(kind.core, { vary: 0.03, snow: 0.3 }), step === 1 ? 0.95 : 1.2, step === 1 ? [] : hole, { front: (y) => face(y) - 0.045, back: (y) => -back(y) + 0.02, top: top(step) - 0.02 });
    kind.wall(b, step);
    kind.lake(b, step);
    apron(b, kind.stones, step === 3 ? 13 : 8, { clear: (x) => step === 3 && Math.abs(x) < 0.2 });
    banks(b, land, { from: step === 3 ? 1.06 : 1.0 });
    if (step > 1) { recess(b, [-GAP, GAP], [SILL, Math.min(HEAD, top(step))], face(0.1) - 0.05, 0.19, () => b.use(kind.core, { vary: 0.03, snow: 0 })); kind.gate(b, step); }
    if (step === 3) { kind.deck(b); kind.trim(b); }
    else {
      const [post, board] = kind.rung;
      const put = (p: Vec3, q: Vec3, r: number): void => pole(b, p, q, r, post, { around: 5 });
      staging(b, 0.3, 1.0, 0.52, -0.55, step === 1 ? [0.1] : [-0.12, 0.3], put, () => b.use(board, { vary: 0.08, snow: 0.8 }));
      if (step === 1) cordeau(b, top(step) - 0.01, [[-0.72, 0.72]], kind.stones);
      if (step === 2) staging(b, -1.0, -0.35, 0.52, -0.55, [0.04], put, () => b.use(board, { vary: 0.08, snow: 0.8 }));
      // Ce qui attend sur la rive : les pièces du rang suivant.
      for (let k = 0; k < 5; k++) b.move(-1.32 + (k % 3) * 0.1 + (k > 2 ? 0.05 : 0), 0, 0, () => { const y = CREST - 0.02 + (k > 2 ? 0.115 : 0.03); if (land === 'mountain') b.use(pick(b, mountain.STONES), { vary: 0.05, snow: 0.8 }).move(0, y - 0.05, any(b, 0.06), () => b.box(0.1, 0.09, 0.16, { bevel: 0.014 })); else if (land === 'volcano') b.turn(Math.PI / 2, () => prism(b, [-0.2, y, 0], 0.38, 0.05, 7, volcano.BASALT[k % 4])); else pole(b, [0, y, -0.24], [any(b, 0.02), y, 0.24], 0.045, pick(b, [post, board]), { around: 7, both: true }); });
    }
  });
  if (step === 3) jet(b, land, [0, SILL + 0.08, 0.37], GAP * 1.9, { thick: 0.15, reach: 0.2, back: 0.4 });
};
