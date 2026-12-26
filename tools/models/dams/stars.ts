import * as coast from '../ages/coast.ts';
import * as forest from '../ages/forest.ts';
import * as marsh from '../ages/marsh.ts';
import * as mountain from '../ages/mountain.ts';
import * as volcano from '../ages/volcano.ts';
import { TAU, type Spot } from '../buildings.ts';
import { AQUA, BLUSH, CERAMIC, ceramic, crownOf, GOLD, halo, HONEY, honey, loft, oblong, shell, type Flat } from '../epochs.ts';
import { clamp, lerp, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder } from '../lib/engine/mesh.ts';
import { joint } from '../rig.ts';
import { both, seq } from '../trade.ts';
import { any, apron, banks, BED, courses, CREST, derrick, few, fine, flagpole, jet, own, skin, sprig, staging, steady, tread, WATER, type Dam, type Land, type Step, type Water } from './kit.ts';

/**
 * Les étoiles : plus de mur. Deux pylônes fins sur chaque rive tendent un voile de lumière qui tient le lac debout ; on
 * passe au-dessus, sur une passerelle qui flotte, dalle après dalle. On ouvre en laissant le voile descendre.
 */

/** Le voile : sa demi-largeur, sa face aval, l'eau qu'il tient, le haut de sa lumière, et de combien il s'enfonce. */
const [WIDE, FACE, LEVEL, RIM, SINK] = [0.72, 0.285, 0.03, 0.25, 0.47];
const STRIPS = 8;
/** Le seuil d'où il monte. */
const FOOT = -0.42;
/** Les pylônes : où ils se plantent, leur hauteur. */
const [PX, PZ, HIGH] = [0.86, 0.345, 1.34];
/** La passerelle : ses dalles vont jusque-là, puis on marche sur la culée. */
const [SPAN, SLABS] = [0.66, 7];
const top = (step: Step): number => (step === 1 ? 0.05 : step === 2 ? 0.4 : CREST - 0.03);

interface Light { deep: string; mid: string; pale: string; rim: string }
interface Kind {
  light: Light;
  water: Water;
  /** Une culée sur la rive `s`, jusqu'à `y1`. */
  base: (b: Builder, s: number, y1: number, step: Step) => void;
  /** Le chemin sur la culée. */
  ramp: (b: Builder, s: number) => void;
  /** Un pylône : la courbe de son pied à sa pointe, de quel côté de la passerelle. */
  spire: (b: Builder, line: (f: number) => Vec3, s: number, z: number, f1: number) => void;
  /** Une dalle flottante, centrée, son dessus à zéro. */
  slab: (b: Builder, k: number, w: number) => void;
  sill: string;
  trim: (b: Builder) => void;
  stones: readonly string[];
}

const lit = (b: Builder, color: string): void => void b.use(color, { glow: 3, vary: 0, snow: 0 });
const gold = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
/** La courbe d'un pylône : il s'écarte de la rivière, puis se penche au-dessus d'elle. */
const curve = (s: number, z: number, high = HIGH) => (f: number): Vec3 => [s * (PX + 0.075 * Math.sin(f * 2.7) - 0.17 * f ** 2.4), lerp(0.12, high, f), z * (PZ + 0.035 * Math.sin(f * Math.PI))];
/** Le dessus d'une culée, qui rejoint le chemin de la rive. */
const onto = (s: number, half = 0.25, lift = 0): Spot => (u, v) => { const x = lerp(SPAN + 0.005, 1.38, s > 0 ? u : 1 - u); return [s * x, tread(x) + lift, lerp(half, -half, v)]; };
/** Un socle aux coins ronds, qui se resserre vers le haut. */
const plinth = (b: Builder, s: number, y1: number, rows: ReadonlyArray<readonly [number, number]>, r = 0.13, n = 3): void => void b.move(s * 0.985, 0, 0, () => loft(b, oblong(0.64, 0.84, r, few(n, 1)), rows.map(([q, f]): Flat => [q, lerp(-0.8, y1, f)])));
/** Un liseré de lumière au front d'une culée. */
const line = (b: Builder, s: number, y: number, r = 0.011, color: string = AQUA): void => { lit(b, color); b.move(s * 0.985, 0, 0, () => b.tube([[s * -0.2, y, 0.405], [s * -0.29, y, 0.36], [s * -0.318, y, 0.27], [s * -0.318, y, -0.27], [s * -0.29, y, -0.36], [s * -0.2, y, -0.405]].map(([x, h, z]): Vec3 => [x, h, z]), r, 4)); };
/** Une perle de lumière sur le bord de la passerelle. */
const bead = (b: Builder, x: number, z: number, r = 0.022, color = '#fff0d8', cup: () => void = () => gold(b)): void => { cup(); b.move(x, 0, z, () => { b.lathe([[r * 0.9, -0.004], [r * 0.55, 0.012], [r * 0.6, 0.02]], few(7, 5)); lit(b, color); b.move(0, 0.02 + r * 0.8, 0, () => b.ball(r, r, r, { detail: few(1, 0) as 0 | 1 })); }); };
/** Le dessous d'une dalle, qui luit : c'est ce qui la porte. */
const lift = (b: Builder, w: number, y: number, color: string): void => { lit(b, color); b.move(0, y, 0, () => loft(b, oblong(w * 0.66, 0.3, 0.05, 1).slice().reverse(), [[0, 0], [-0.03, -0.022]].map(([q, h]): Flat => [q, h]), false)); b.face([[-w * 0.3, y - 0.02, -0.12], [w * 0.3, y - 0.02, -0.12], [w * 0.3, y - 0.02, 0.12], [-w * 0.3, y - 0.02, 0.12]]); };
/** Les deux marques du joueur au bord d'une dalle, l'une en amont, l'autre en aval. */
const marks = (b: Builder, w: number, y = 0.0025): void => { for (const s of [-1, 1]) { own(b); const [a, c] = [s * 0.236, s * 0.206]; const quad: Vec3[] = [[-w * 0.36, y, a], [w * 0.36, y, a], [w * 0.36, y, c], [-w * 0.36, y, c]]; b.face(s > 0 ? quad : quad.reverse()); } };

/** Une bande du voile : l'eau debout derrière la lumière, et le liseré vif qui ondule en haut. */
function strip(b: Builder, { deep, mid, pale, rim }: Light, k: number): void {
  const at = (q: number): number => lerp(-WIDE, WIDE, q / STRIPS);
  const [x0, x1] = [at(k), at(k + 1)];
  const xm = (x0 + x1) / 2;
  // Bombée comme une voile que l'eau pousse, à peine, et creusée d'un pli entre deux bandes.
  const z = (x: number, y: number): number => FACE - 0.035 * (x / WIDE) ** 2 + 0.03 * Math.sin(clamp((y - FOOT) / 0.5, 0, 1) * Math.PI) + (Math.abs(x - xm) < 0.01 ? 0.02 : 0);
  const crest = (x: number): number => RIM + 0.028 * Math.sin(x * 9.4 + 0.6) + 0.018 * Math.sin(x * 21);
  const rows = few([-0.84, -0.5, -0.36, -0.22, -0.08, LEVEL], [-0.84, -0.36, LEVEL]);
  const glowing = (color: string, sway = 0): void => void b.use(color, { glow: 3, vary: 0.035, snow: 0, sway });
  for (const [p, q] of [[x0, xm], [xm, x1]] as const) {
    for (let i = 1; i < rows.length; i++) {
      const f = clamp((rows[i] + 0.55) / 0.6, 0, 1);
      glowing(mix(mix(deep, mid, clamp(f * 1.6, 0, 1)), pale, clamp(f * 1.7 - 0.85, 0, 1)));
      b.face([[p, rows[i - 1], z(p, rows[i - 1])], [q, rows[i - 1], z(q, rows[i - 1])], [q, rows[i], z(q, rows[i])], [p, rows[i], z(p, rows[i])]]);
    }
    // La lumière dépasse l'eau : une lame mince, pâle, puis son fil.
    const film: Vec3[] = [[p, LEVEL, z(p, LEVEL)], [q, LEVEL, z(q, LEVEL)], [q, crest(q), z(q, LEVEL) - 0.012], [p, crest(p), z(p, LEVEL) - 0.012]];
    glowing(pale, 0.004);
    b.face(film).face(film.map(([x, y, w]): Vec3 => [x, y, w - 0.008]).reverse());
    // L'eau du lac, jusqu'à la lumière.
    b.use(mix(mid, deep, 0.35), { glow: 3, vary: 0.03, snow: 0 }).face([[p, LEVEL, z(p, LEVEL) - 0.006], [q, LEVEL, z(q, LEVEL) - 0.006], [q, LEVEL * 0.3, -0.06], [p, LEVEL * 0.3, -0.06]]);
  }
  glowing(rim);
  b.tube([x0, xm, x1].map((x): Vec3 => [x, crest(x), z(x, LEVEL) - 0.014]), 0.0085, few(5, 3));
  glowing(mix(deep, mid, 0.4));
  for (const s of [0, 1]) { const x = s ? x1 : x0; const side: Vec3[] = [[x, -0.84, z(x, -0.84)], [x, -0.84, -0.06], [x, LEVEL * 0.3, -0.06], [x, LEVEL, z(x, LEVEL)]]; b.face(s ? side : side.reverse()); }
}
/** Le voile, ses lueurs, et l'ombre de deux poissons qu'il tient avec le reste. */
function veil(b: Builder, light: Light): void {
  for (let k = 0; k < STRIPS; k++) {
    const when = Math.abs((k + 0.5) / STRIPS - 0.5) * 2;
    joint(b, 'veil', [0, 0, 0], () => {
      strip(b, light, k);
      if (k === 2 || k === 5) fine(b, () => b.move(lerp(-WIDE, WIDE, (k + 0.3) / STRIPS), k === 2 ? -0.16 : -0.27, FACE + 0.043, () => b.turn(k === 2 ? 0 : Math.PI, () => b.size(1, 1, 0.3, () => marsh.fish(b, 0.95, mix(light.pale, '#ffffff', 0.5), 3)))));
    }, SINK, when);
  }
  // Des lueurs descendent le long du voile, et le retiennent.
  for (let k = 0; k < 6; k++) {
    const x = lerp(-0.52, 0.52, (k + 0.5) / 6) + steady(k) * 0.03;
    const w = 0.07 + b.random() * 0.05;
    joint(b, 'gleam', [x, 0.09, FACE + 0.035], () => { b.use(mix(light.rim, '#ffffff', 0.35), { glow: 3, vary: 0, snow: 0 }).face([[x - w, 0.075, FACE + 0.035], [x, 0.058, FACE + 0.043], [x + w, 0.075, FACE + 0.035], [x, 0.1, FACE + 0.043]]).face([[x - w * 0.55, 0.043, FACE + 0.036], [x, 0.03, FACE + 0.044], [x + w * 0.55, 0.043, FACE + 0.036], [x, 0.054, FACE + 0.044]]); }, 0.44, (k * 0.382) % 1);
  }
}
/** Le seuil de céramique au fond du lit, et la fente d'où monte la lumière. */
function sill(b: Builder, kind: Kind): void {
  const rows: ReadonlyArray<readonly [y: number, z: number]> = [[BED, 0.45], [-0.6, 0.42], [FOOT - 0.02, 0.36], [FOOT, 0.335], [FOOT, 0.32]];
  for (let i = 1; i < rows.length; i++) skin(b, (u, v) => [lerp(-0.76, 0.76, u), lerp(rows[i - 1][0], rows[i][0], v), lerp(rows[i - 1][1], rows[i][1], v)], few(6, 3), 1, () => b.use(i === 3 ? GOLD : kind.sill, { vary: 0.012, snow: 0.3, glow: i === 3 ? 1 : 0 }));
  lit(b, kind.light.rim);
  b.tube([[-0.74, FOOT + 0.006, 0.322], [0.74, FOOT + 0.006, 0.322]], 0.012, 4);
}
/** Des fils de lumière, des pylônes à la passerelle. */
function stays(b: Builder, color: string): void {
  b.use(color, { glow: 2, vary: 0, snow: 0 });
  both((s) => { for (const z of [-1, 1]) for (const [f, x] of [[0.62, 0.52], [0.79, 0.33], [0.94, 0.14]] as const) { const p = curve(s, z)(f); b.tube([p, [s * x, CREST - 0.012, z * 0.252]], 0.0038, 3); } });
}

const spin = (line: (f: number) => Vec3, f: number): Vec3 => line(f);
/** Une lame le long d'une courbe, large vers `z`, en écaille : `w(f)` sa demi-largeur, `bulge` sa bosse. */
const along = (line: (f: number) => Vec3, f1: number, w: (f: number) => number, s: number, bulge = 0.35): Spot => (u, v) => {
  const f = clamp(v, 0, 1) * f1;
  const [x, y, z] = line(f);
  const q = (s > 0 ? 1 : -1) * (1 - u * 2);
  // Le dos bombe vers la rive, le creux regarde la rivière.
  return [x + s * w(f) * bulge * (1 - q * q), y, z + q * w(f)];
};
/** L'anneau au joueur, enfilé sur un pylône. */
const ring = (b: Builder, p: Vec3, r = 0.075): void => void b.move(...p, () => halo(b, r, r * 0.42, few(10, 6), false));

const KINDS: Record<Land, Kind> = {
  // Quatre longs pétales de céramique doublés de miel, comme des arums, et des dalles blanches ourlées d'or.
  meadow: {
    light: { deep: '#3f9fc0', mid: '#6fcadb', pale: '#b6f0ea', rim: '#f2fffb' }, water: { ...WATER.meadow, glow: 3 }, sill: CERAMIC, stones: ['#e9decb', '#d9ccb6', '#f0e7d8'],
    base: (b, s, y1, step) => {
      ceramic(b, BLUSH);
      plinth(b, s, y1, [[0, 0], [0, 0.5], [-0.03, 0.8], [-0.06, 1]]);
      if (step === 1) return;
      // De grands pétales qui s'ouvrent autour du socle.
      for (const [x, z, yaw] of [[-0.27, 0.36, s > 0 ? -0.62 : 0.62], [0.02, 0.43, 0], [-0.27, -0.36, s > 0 ? -2.5 : 2.5], [-0.35, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2]] as const) b.move(s * (0.985 + x), 0, z, () => b.turn(yaw, () => { const leaf: Spot = (u, v) => { const w = 0.2 * Math.sin(Math.min(1, 0.32 + v * 0.7) * Math.PI) ** 0.7; const q = u * 2 - 1; return [q * w, lerp(-0.7, 0.4, v), 0.02 + 0.075 * Math.max(0, v) ** 1.6 - 0.05 * q * q]; }; shell(b, leaf, 2, few(4, 2), 0.016, (_, j) => ceramic(b, j === 0 ? BLUSH : CERAMIC), () => honey(b), () => gold(b)); }));
      line(b, s, y1 - 0.045);
    },
    ramp: (b, s) => skin(b, onto(s), 6, 3, (i, j) => (j === 1 ? ceramic(b, i % 2 ? CERAMIC : '#f1e7d8') : ceramic(b, BLUSH))),
    spire: (b, at, s, z, f1) => {
      const w = (f: number): number => 0.018 + 0.072 * Math.sin(clamp(f * 0.86 + 0.1, 0, 1) * Math.PI) ** 1.2;
      shell(b, along(at, f1, w, s, 0.55), 3, few(8, 4), 0.014, (_, j) => (j === 5 && f1 === 1 ? own(b) : ceramic(b, mix(BLUSH, CERAMIC, clamp(j / 4, 0, 1)))), (_, j) => (j === 5 && f1 === 1 ? own(b) : b.use('#e6c39a', { vary: 0.02, snow: 0.2 })), () => gold(b));
      if (f1 < 1) return;
      honey(b);
      b.tube([0, 0.2, 0.45, 0.62].map((f): Vec3 => { const p = at(f); return [p[0] - s * 0.004, p[1], p[2]]; }), [0.026, 0.018, 0.012, 0.007], 5);
      const p = at(0.64);
      lit(b, AQUA);
      b.move(p[0] - s * 0.012, p[1], p[2], () => b.ball(0.03, 0.04, 0.03, { detail: 1 }));
      if (z > 0) ring(b, at(0.17), 0.072);
    },
    slab: (b, k, w) => {
      ceramic(b, k % 2 ? CERAMIC : '#f3eadc');
      loft(b, oblong(w, 0.52, 0.045, few(2, 1)), [[-0.02, -0.05], [0, -0.032], [0, -0.008], [-0.007, 0]]);
      gold(b);
      loft(b, oblong(w, 0.52, 0.045, few(2, 1)), [[0.003, -0.034], [0.003, -0.026]], false);
      marks(b, w);
      lift(b, w, -0.045, AQUA);
      if (k % 2) for (const z of [-0.245, 0.245]) bead(b, 0, z);
    },
    trim: (b) => {
      flagpole(b, [1.14, 0.42, -0.35], 0.62, 0.011, 0.27);
      for (const [x, z] of [[1.24, 0.42], [-1.26, 0.38], [-1.2, -0.42]] as const) { b.use('#8a6a4a', { vary: 0.03, snow: 0.3 }).tube([[x, 0.2, z], [x + 0.02, 0.5, z]], [0.022, 0.013], 5); crownOf(b, [[x + 0.02, 0.58, z, 0.12], [x - 0.05, 0.5, z + 0.04, 0.085]], few(26, 12), 0.1); }
      for (const x of [-1.05, 1.02, -0.84]) sprig(b, 'meadow', [x, 0.16, 0.5], 3, 1);
    },
  },
  // On a fait pousser les pylônes : des troncs qui se tressent, une feuillée au bout, des dalles de bois vivant.
  forest: {
    light: { deep: '#2f8f88', mid: '#5fc4a8', pale: '#b4efc9', rim: '#f0ffe6' }, water: { ...WATER.forest, glow: 3 }, sill: '#c9a878', stones: ['#8b8b72', '#77795f', '#9a987f'],
    base: (b, s, y1, step) => {
      b.use('#6b5234', { vary: 0.04, snow: 0.4 });
      plinth(b, s, y1, [[0, 0], [-0.02, 0.55], [-0.05, 0.86], [-0.1, 1]], 0.16, 2);
      // Des racines empoignent la rive et descendent boire.
      for (let k = 0; k < few(7, 4); k++) {
        const a = lerp(-2.0, 2.0, k / few(6, 3));
        const [c, d] = [Math.cos(a), Math.sin(a)];
        const root = (f: number, out: number): Vec3 => [s * (0.985 - c * (0.3 + out) + any(b, 0.02)), lerp(y1 - 0.02, -0.76, f), d * (0.39 + out) + any(b, 0.03)];
        b.use(forest.ALIVE[k % 3], { vary: 0.04, snow: 0.5 }).tube([[s * (0.985 - c * 0.2), y1 - 0.01, d * 0.3], root(0.08, 0.02), root(0.42, 0.045), root(0.8, 0.03), root(1, 0.07)], [0.042, 0.046, 0.036, 0.026, 0.014], few(6, 4));
      }
      if (step === 1) return;
      fine(b, () => { for (let k = 0; k < 7; k++) b.move(s * (0.76 + (k % 3) * 0.17), y1 - 0.015, (k % 2 ? 1 : -1) * (0.3 + (k % 4) * 0.02), () => forest.pad(b, 0.07, 0.03)); });
    },
    ramp: (b, s) => { skin(b, onto(s), 7, 2, (i, j) => b.use(forest.ALIVE[(i + j) % 3], { vary: 0.04, snow: 1 })); },
    spire: (b, at, s, z, f1) => {
      for (let k = 0; k < 3; k++) {
        const n = few(7, 5);
        const pts = seq(n).map((f): Vec3 => { const p = spin(at, f * f1); const a = (k / 3 + f * f1 * 1.15 * s * z) * TAU; const r = lerp(0.05, 0.012, f * f1); return [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r]; });
        b.use(forest.ALIVE[k], { vary: 0.04, snow: 0.4 }).tube(pts, seq(n).map((f) => lerp(0.036, 0.014, f * f1)), few(5, 4));
      }
      if (f1 < 1) return;
      const tip = at(1);
      crownOf(b, [[tip[0], tip[1] + 0.03, tip[2], 0.13], [tip[0] - s * 0.09, tip[1] - 0.03, tip[2] + 0.02 * z, 0.09]], few(24, 10), 0.1);
      if (z > 0) ring(b, at(0.3), 0.074);
      for (const f of [0.6]) { const p = at(f); fine(b, () => forest.shelf(b, p[0] - s * 0.012, p[1], p[2] + 0.02, 0.045, '#d9fff2', 3)); }
    },
    slab: (b, k, w) => {
      // Une bille fendue, encore vive : le cœur clair dessus, l'écorce aux deux bouts, la mousse au bord.
      b.use(forest.ALIVE[k % 3], { vary: 0.03, snow: 0.4 });
      loft(b, oblong(w, 0.52, 0.06, few(2, 1)), [[-0.03, -0.07], [0, -0.035], [0, -0.006], [-0.008, 0]]);
      b.use('#d9b98a', { vary: 0.03, snow: 1 }).face([[-w * 0.41, 0.002, 0.2], [w * 0.41, 0.002, 0.2], [w * 0.41, 0.002, -0.2], [-w * 0.41, 0.002, -0.2]]);
      fine(b, () => { b.use('#b98f5e', { vary: 0.02, snow: 1 }); for (const x of [-0.24, 0.02, 0.26]) b.face([[w * x - 0.004, 0.0035, 0.19], [w * x + 0.004, 0.0035, 0.19], [w * x + 0.006, 0.0035, -0.19], [w * x - 0.002, 0.0035, -0.19]]); });
      for (const z of [-0.238, 0.238]) fine(b, () => b.move((k % 3 - 1) * 0.03, -0.004, z, () => forest.pad(b, 0.042, 0.024)));
      lift(b, w, -0.062, '#a4f0cf');
      if (k % 2) for (const z of [-0.25, 0.25]) forest.glowcap(b, 0.05, -0.01, z, 0.034, 0.06, { dots: 0, around: few(9, 5), hue: '#f1dcc0' });
      else marks(b, w, 0.004);
    },
    trim: (b) => {
      flagpole(b, [-1.16, 0.4, -0.36], 0.64, 0.012, 0.27);
      forest.glowcap(b, 1.16, 0.24, 0.45, 0.1, 0.24, { stripes: few(10, 6), around: few(12, 8) }); forest.glowcap(b, 1.02, 0.14, 0.52, 0.06, 0.13, { dots: 3, around: few(9, 7) }); forest.glowcap(b, -1.1, 0.22, 0.46, 0.08, 0.17, { dots: 3, around: few(9, 7) });
      forest.fern(b, -0.96, 0.5, 1, 0.12); forest.fern(b, 1.24, 0.38, 0.9, 0.24);
    },
  },
  // Des tiges qui sortent de l'eau et portent un bouton ; on passe de nénuphar en nénuphar.
  marsh: {
    light: { deep: '#3f8f86', mid: '#74c2ac', pale: '#c4f2d6', rim: '#fbfff0' }, water: { ...WATER.marsh, glow: 3 }, sill: '#e8d9c6', stones: ['#c9d6bd', '#a9c2a4', '#dfe6d2'],
    base: (b, s, y1, step) => {
      // Une coupe de céramique verte qui s'évase, comme un calice.
      b.use(marsh.CELADON[0], { vary: 0.015, snow: 0.5 });
      plinth(b, s, y1, [[-0.1, 0], [-0.08, 0.35], [-0.02, 0.72], [0.0, 0.92], [-0.02, 1]], 0.2);
      if (step === 1) return;
      ceramic(b);
      plinth(b, s, y1 + 0.012, [[0.004, 0.93], [0.012, 0.97], [-0.004, 1], [-0.03, 0.985]], 0.2);
      gold(b);
      fine(b, () => { for (let k = 0; k < 7; k++) { const a = lerp(-1.25, 1.25, k / 6); const [c, d] = [Math.cos(a) ** 0.6, Math.sin(a)]; b.tube([[s * (0.985 - c * 0.25), -0.66, d * 0.36], [s * (0.985 - c * 0.285), -0.1, d * 0.39], [s * (0.985 - c * 0.328), 0.36, d * 0.41]], [0.004, 0.007, 0.008], 3); } });
      line(b, s, y1 - 0.1, 0.009);
    },
    ramp: (b, s) => skin(b, onto(s), 6, 3, (i, j) => (j === 1 ? ceramic(b, i % 2 ? '#eaf2e2' : '#dcebd6') : b.use(marsh.CELADON[i % 2], { vary: 0.02, snow: 1 }))),
    spire: (b, at, s, z, f1) => {
      const n = few(8, 5);
      b.use('#8fbf7f', { vary: 0.03, snow: 0.3 }).tube(seq(n).map((f) => at(f * f1 * 0.9)), seq(n).map((f) => lerp(0.046, 0.017, f * f1)), few(7, 5));
      const cup = at(0.02);
      b.use(marsh.CELADON[2], { vary: 0.02, snow: 0.6 }).move(cup[0], cup[1] + 0.26, cup[2], () => b.lathe([[0.075, -0.05], [0.05, 0.03], [0.036, 0.075]], few(9, 6)));
      if (f1 < 1) return;
      const p = at(0.9);
      b.move(p[0], p[1] - 0.02, p[2], () => b.roll(s * 0.22, () => {
        const bud = (v: number): Flat => [0.012 + 0.082 * Math.sin(clamp(v * 0.8 + 0.1, 0, 1) * Math.PI) ** 0.8 * (1 - v * 0.25), v * 0.24];
        marsh.corolla(b, 5, 0.215, bud, { nu: 2, nv: few(4, 2), thick: 0.008, dipped: z > 0 ? 2 : 99, tip: '#f2a8bc' });
        lit(b, '#fff3c4');
        b.move(0, 0.12, 0, () => b.ball(0.045, 0.07, 0.045, { detail: 1 }));
      }));
      // Une feuille à mi-hauteur.
      const l = at(0.46);
      b.use('#a9d08a', { vary: 0.04, snow: 0.7, sway: 0.01 }).blade([l[0], l[1], l[2]], [s * 0.7, 0.75, z * 0.5], 0.26, 0.085, [-s * 0.6, 1, 0], 0.9, 0.012, 0.08);
      if (z > 0) ring(b, at(0.25), 0.07);
    },
    slab: (b, k) => {
      b.move(0, -0.012, 0, () => marsh.lily(b, 0.262, k % 2 ? 0.004 : 0, { n: few(16, 10), rim: 0.012, veins: few(5, 0), notch: k % 2 ? 0.01 : 0.51, gap: 0.026, tone: marsh.CELADON[k % 3] }));
      for (const z of [-0.232, 0.232]) { own(b); b.move(0, -0.002, z, () => b.lathe([[0.026, 0], [0.018, 0.012], [0, 0.015]], 6)); }
      if (k % 2) for (const z of [-0.236, 0.236]) bead(b, 0.09, z, 0.019, '#fff3c4');
    },
    trim: (b) => {
      flagpole(b, [1.16, 0.4, -0.36], 0.64, 0.011, 0.27);
      for (const [x, y, z, k] of [[-1.0, 0.1, 0.52, 2], [-1.18, 0.2, 0.46, 1], [1.06, 0.1, 0.52, 1], [1.22, 0.2, 0.44, 2]] as const) b.move(0, y, 0, () => marsh.rush(b, x, z, 1.15, k));
      fine(b, () => { for (const [x, z] of [[-0.42, -0.44], [0.3, -0.5]] as const) b.move(x, 0, z, () => marsh.lily(b, 0.09, 0.012, { n: 12, rim: 0.012, veins: 0 })); });
    },
  },
  // Des cristaux que la roche a laissés pousser, l'eau de fonte entre eux, et des dalles de pierre qui flottent.
  mountain: {
    light: { deep: '#3f97cc', mid: '#7cc8ea', pale: '#cdf1fc', rim: '#ffffff' }, water: { ...WATER.mountain, glow: 3 }, sill: '#dfe3e2', stones: ['#a7a198', '#b6b0a6', '#cdeefa'],
    base: (b, s, y1, step) => {
      b.use('#8f887d', { vary: 0.03, snow: 0.6 });
      plinth(b, s, y1, [[-0.03, 0], [-0.04, 0.6], [-0.08, 1]], 0.05, 1);
      const seen: Array<readonly [Spot, number]> = [[(u, v) => { const y = lerp(-0.78, y1 - 0.02, v); return [s * (0.985 + (s > 0 ? -1 : 1) * 0.29 + (s > 0 ? 1 : -1) * u * 0.58), y, 0.395 - 0.02 * v]; }, 4], [(u, v) => { const y = lerp(-0.6, y1 - 0.02, v); return [s * (0.69 + 0.015 * v), y, s > 0 ? lerp(-0.33, 0.33, u) : lerp(0.33, -0.33, u)]; }, 3]];
      for (const [wall, rows] of seen) courses(b, wall, { rows: step === 1 ? 3 : rows + 2, width: 0.2, deep: 0.035, wild: 0.95, snow: 0.8 });
      if (step === 1) return;
      const [x, z] = [0.985, 0.4];
      for (const [dx, h, r, tilt] of [[-0.26, 0.26, 0.045, -0.35], [-0.16, 0.15, 0.035, -0.1], [0.1, 0.2, 0.04, 0.25]] as const) mountain.crystal(b, [s * (x + dx), y1 - 0.42 + dx * 0.4, z - 0.02], [s * tilt, 0.8, 0.7], r, h, dx > 0 ? '#cdeefa' : mountain.ICE, 3);
      line(b, s, y1 - 0.03, 0.008, mountain.ICE);
    },
    ramp: (b, s) => { b.use('#8f887d', { vary: 0.02, snow: 1 }); skin(b, onto(s, 0.25, -0.014), 5, 1, () => {}); courses(b, onto(s, 0.245, -0.014), { rows: 3, width: 0.2, deep: 0.015, wild: 0.7, snow: 1 }); },
    spire: (b, at, s, z, f1) => {
      // Un grand cristal d'un jet, taillé, et ses rejets au pied.
      const n = few(6, 4);
      const pts = seq(n).map((f) => at(f * f1));
      const r = seq(n).map((f) => { const v = f * f1; return v > 0.98 ? 0.002 : 0.034 + 0.03 * Math.sin(clamp(v * 1.1, 0, 1) * Math.PI) - 0.012 * v; });
      for (let i = 1; i < pts.length; i++) b.use(mix('#5fb4dc', '#dff6fd', i / n), { glow: 3, vary: 0.03, snow: 0.2 }).tube([pts[i - 1], pts[i]], [r[i - 1], r[i]], 5);
      if (f1 < 1) return;
      for (const [dx, dz, h, w] of [[0.07, 0.03, 0.42, 0.034], [-0.06, 0.05, 0.3, 0.028], [0.02, -0.07, 0.24, 0.026]] as const) mountain.crystal(b, [at(0.12)[0] + s * dx, 0.3, at(0.12)[2] + z * dz], [s * dx * 2.6, 1, z * dz * 3], w, h, h > 0.4 ? '#cdeefa' : mountain.ICE, 3);
      b.use(CERAMIC, { vary: 0.01, snow: 0.8 }).move(...at(0.33), () => b.lathe([[0.058, -0.03], [0.074, -0.018], [0.074, 0.018], [0.058, 0.03]], few(8, 6)));
      if (z > 0) ring(b, at(0.42), 0.085);
    },
    slab: (b, k, w) => {
      b.use(mountain.STONES[k % 5], { vary: 0.03, snow: 1 });
      loft(b, oblong(w, 0.52, 0.03, 1), [[-0.045, -0.075], [-0.012, -0.045], [0, -0.03], [0, -0.007], [-0.008, 0]]);
      own(b);
      for (const z of [-0.223, 0.223]) b.face([[-w * 0.34, 0.0025, z + 0.013], [w * 0.34, 0.0025, z + 0.013], [w * 0.34, 0.0025, z - 0.013], [-w * 0.34, 0.0025, z - 0.013]]);
      // Dessous, les cristaux qui la portent.
      for (const [x, z, h] of [[0, 0.12, 0.13], [0.035, -0.12, 0.1], [-0.04, 0.0, 0.08]] as const) mountain.crystal(b, [x, -0.06, z], [x * 3, -1, z], 0.03, h, z > 0 ? '#cdeefa' : mountain.ICE, 3);
      if (k % 2) for (const z of [-0.246, 0.246]) mountain.crystal(b, [0.0, -0.01, z], [0.1, 1, z * 0.6], 0.017, 0.075, '#dff6fd', 3);
      if (k % 3 === 1) fine(b, () => mountain.drift(b, w * 0.2, 0.0, -0.215, 0.035, 0.014));
    },
    trim: (b) => {
      flagpole(b, [-1.16, 0.42, -0.35], 0.62, 0.012, 0.26);
      mountain.crag(b, 1.16, 0.47, 0.13, 0.42, { foot: -0.2, steps: 3 }); mountain.crag(b, -1.1, 0.5, 0.12, 0.3, { foot: -0.3, steps: 2 });
      for (const [x, z, h, r] of [[-1.24, 0.42, 0.21, 0.038], [-1.19, 0.45, 0.14, 0.027], [-1.28, 0.46, 0.12, 0.026]] as const) mountain.crystal(b, [x, 0.24, z], [(x + 1.24) * 9, 1, (z - 0.42) * 12], r, h, h > 0.2 ? '#cdeefa' : mountain.ICE, 3);
      mountain.drift(b, 1.0, 0.13, 0.52, 0.09, 0.035);
    },
  },
  // De la céramique noire recousue d'or, une veine de lave dans chaque pylône ; la chaleur tient l'eau.
  volcano: {
    light: { deep: '#3f8f96', mid: '#f0a45a', pale: '#ffd08a', rim: '#fff1c8' }, water: { ...WATER.volcano, glow: 3 }, sill: volcano.ONYX, stones: ['#5b5060', '#766a7c', '#a4553d'],
    base: (b, s, y1, step) => {
      const rows = [[0, 0], [-0.01, 0.55], [-0.05, 0.9], [-0.08, 1]] as const;
      volcano.onyx(b);
      plinth(b, s, y1, rows, 0.1, 2);
      if (step === 1) return;
      const wall = (side: number): Spot => (u, v) => { const y = lerp(-0.72, y1 - 0.1, v); return side ? [s * 0.985 + lerp(-0.2, 0.2, u), y, 0.42 - 0.022 * v] : [s * (0.665 + 0.022 * v), y, s > 0 ? lerp(-0.28, 0.28, u) : lerp(0.28, -0.28, u)]; };
      fine(b, () => { volcano.kintsugi(b, wall(1), 2, 0.05, 0.98, 0.0065); volcano.kintsugi(b, wall(0), 2, 0.05, 0.98, 0.0065); });
      volcano.vein(b, [[s * 0.8, y1 - 0.06, 0.41], [s * 0.84, 0.16, 0.424], [s * 0.78, -0.1, 0.43], [s * 0.86, -0.4, 0.434], [s * 0.82, -0.72, 0.436]], 0.012, 4);
      line(b, s, y1 - 0.035, 0.01, '#ff8a3a');
    },
    ramp: (b, s) => { skin(b, onto(s), 5, 2, (i, j) => b.use((i + j) % 2 ? volcano.ONYXPALE : mix(volcano.ONYX, volcano.ONYXPALE, 0.5), { glow: 1, vary: 0.02, snow: 0.8 })); volcano.gilt(b); for (const z of [-0.25, 0.25]) b.tube([SPAN + 0.01, 0.9, 1.2, 1.3, 1.37].map((x): Vec3 => [s * x, tread(x) + 0.002, z]), 0.007, 4); },
    spire: (b, at, s, z, f1) => {
      const w = (f: number): number => (f > 0.995 ? 0.003 : 0.052 * (1 - f * 0.62));
      const n = few(7, 4);
      // Une lame à quatre pans, l'arête vers la rivière ; la lave monte dans l'arête.
      const at4 = (f: number, k: number): Vec3 => { const p = at(f); const q = w(f); const [dx, dz] = [[-s * 1.25, 0], [0, q > 0 ? 0.8 : 0], [s * 0.7, 0], [0, -0.8]][k] as [number, number]; return [p[0] + dx * q, p[1], p[2] + dz * q]; };
      for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const [f0, g] = [(i / n) * f1, ((i + 1) / n) * f1]; const quad = [at4(f0, k), at4(f0, (k + 1) % 4), at4(g, (k + 1) % 4), at4(g, k)]; b.use(k % 2 ? volcano.ONYX : volcano.ONYXPALE, { glow: 1, vary: 0.03, snow: 0.2 }).face(s > 0 ? quad : quad.reverse()); }
      volcano.vein(b, seq(n).map((f) => { const p = at4(f * f1 * 0.97, 0); return [p[0] - s * 0.002, p[1], p[2]]; }), 0.0085, 4);
      volcano.gilt(b);
      for (const f of [0.24, 0.52, 0.78]) if (f < f1) { const r = w(f) * 1.12; b.move(...at(f), () => b.lathe([[r, -0.013], [r * 1.25, 0], [r, 0.013]], few(8, 6))); }
      if (f1 < 1) return;
      if (z > 0) ring(b, at(0.38), 0.076); else volcano.heatsail(b, at(0.6), [at(1)[0] + s * 0.26, HIGH + 0.03, at(1)[2] - 0.1], 0.2, { mast: 0 });
    },
    slab: (b, k, w) => {
      b.use(k % 2 ? volcano.ONYXPALE : mix(volcano.ONYX, volcano.ONYXPALE, 0.45), { glow: 1, vary: 0.02, snow: 0.8 });
      loft(b, oblong(w, 0.52, 0.03, 1), [[-0.03, -0.055], [0, -0.034], [0, -0.007], [-0.006, 0]]);
      volcano.gilt(b);
      loft(b, oblong(w, 0.52, 0.03, 1), [[0.003, -0.033], [0.003, -0.023]], false);
      fine(b, () => b.tube([[-w * 0.4, 0.001, 0.19 - (k % 3) * 0.1], [-w * 0.06, 0.001, 0.06 - (k % 2) * 0.07], [w * 0.1, 0.001, -0.04], [w * 0.42, 0.001, -0.16 + (k % 3) * 0.07]], 0.0042, 3));
      marks(b, w);
      lift(b, w, -0.05, '#ff9a4a');
      if (k % 2) for (const z of [-0.246, 0.246]) bead(b, 0, z, 0.021, '#ffbe66', () => volcano.gilt(b));
    },
    trim: (b) => {
      flagpole(b, [1.16, 0.42, -0.35], 0.62, 0.012, 0.27);
      volcano.aloe(b, 1.12, 0.18, 0.47, 0.11); volcano.aloe(b, -1.02, 0.14, 0.51, 0.09, false);
      volcano.column(b, -1.2, 0.45, 0.42, 0.055); volcano.column(b, -1.1, 0.47, 0.3, 0.05); volcano.column(b, 1.02, 0.54, 0.22, 0.05);
    },
  },
  // Des tours de nacre comme des turritelles, une perle à la pointe, des voiles qui boivent le soleil ; le corail tient la rive.
  coast: {
    light: { deep: '#2f9fb4', mid: '#66cfd2', pale: '#c6f3ee', rim: '#fff6f0' }, water: { ...WATER.coast, glow: 3 }, sill: coast.NACRE, stones: ['#f6d9c4', '#fbeadb', '#e3eef0'],
    base: (b, s, y1, step) => {
      ceramic(b, coast.BLUSHED);
      plinth(b, s, y1, [[-0.02, 0], [0, 0.5], [-0.02, 0.8], [-0.07, 1]], 0.2);
      if (step === 1) return;
      // Des côtes de coquille, du pied au bord.
      const n = few(11, 7);
      for (let k = 0; k < n; k++) {
        const a = lerp(-1.42, 1.42, k / (n - 1));
        const [c, d] = [Math.cos(a) ** 0.62, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.75];
        b.use(coast.PEARLY[k % 4], { vary: 0.012, snow: 0.6 }).tube([[s * (0.985 - c * 0.31), -0.74, d * 0.41], [s * (0.985 - c * 0.335), -0.2, d * 0.43], [s * (0.985 - c * 0.32), 0.2, d * 0.42], [s * (0.985 - c * 0.255), y1 - 0.01, d * 0.355]], [0.03, 0.044, 0.04, 0.02], few(6, 4));
      }
      line(b, s, y1 - 0.008, 0.009, '#fff0d8');
    },
    ramp: (b, s) => skin(b, onto(s), 6, 3, (i, j) => b.use(j === 1 ? coast.PEARLY[i % 2 ? 0 : 1] : coast.BLUSHED, { vary: 0.012, snow: 1 })),
    spire: (b, at, s, z, f1) => {
      // Les tours de spire, de plus en plus fins.
      const n = few(9, 6);
      for (let k = 0; k < n; k++) {
        const [f0, g] = [(k / n) * f1, ((k + 1) / n) * f1];
        const r = (f: number): number => 0.066 * (1 - f) ** 0.8 + 0.012;
        const [p, q] = [at(f0), at(g)];
        const mid: Vec3 = [lerp(p[0], q[0], 0.4), lerp(p[1], q[1], 0.4), lerp(p[2], q[2], 0.4)];
        b.use(coast.PEARLY[(k * 3) % 4], { vary: 0.012, snow: 0.5 }).tube([p, mid, q], [r(f0) * 0.82, r(f0) * 1.08, r(g) * 0.8], few(8, 5));
      }
      if (f1 < 1) return;
      const tip = at(1);
      gold(b);
      b.move(tip[0], tip[1], tip[2], () => b.lathe([[0.012, -0.01], [0.026, 0.012], [0.02, 0.016]], 7));
      coast.pearl(b, tip[0], tip[1] + 0.042, tip[2], 0.036);
      if (z > 0) ring(b, at(0.3), 0.078);
      else coast.sunsail(b, at(0.34), [at(0.34)[0] + s * 0.34, 0.62, at(0.34)[2] - 0.08], [tip[0], tip[1] - 0.05, tip[2]], [s * 0.02, 0, -0.07], few(5, 3), 1);
    },
    slab: (b, k, w) => {
      b.use(coast.PEARLY[k % 4], { vary: 0.012, snow: 1 });
      loft(b, oblong(w, 0.52, 0.06, few(2, 1)), [[-0.04, -0.06], [0, -0.034], [0, -0.007], [-0.007, 0]]);
      // Des côtes en éventail, à peine en relief.
      fine(b, () => { b.use(coast.BLUSHED, { vary: 0.01, snow: 1 }); for (const q of [-0.3, -0.1, 0.1, 0.3]) b.face([[w * q - 0.004, 0.0022, 0.19], [w * q + 0.004, 0.0022, 0.19], [w * q * 0.6 + 0.004, 0.0022, -0.19], [w * q * 0.6 - 0.004, 0.0022, -0.19]]); });
      gold(b);
      loft(b, oblong(w, 0.52, 0.06, few(2, 1)), [[0.003, -0.033], [0.003, -0.025]], false);
      marks(b, w);
      lift(b, w, -0.055, '#bdf3ee');
      if (k % 2) for (const z of [-0.246, 0.246]) bead(b, 0, z, 0.022);
    },
    trim: (b) => {
      flagpole(b, [1.16, 0.42, -0.35], 0.62, 0.012, 0.27);
      coast.coral(b, [1.08, 0.12, 0.5], [0.1, 1, 0.1], 0.14, 0.026, few(2, 1)); coast.coral(b, [-1.04, 0.12, 0.51], [-0.1, 1, 0], 0.12, 0.022, few(2, 1), '#e79f86');
      coast.oyat(b, [-1.22, 0.24, 0.43], 1.1); coast.oyat(b, [1.24, 0.24, 0.4], 1);
      for (const [x, y, z, k] of [[-0.9, 0.05, 0.56, 0], [0.92, 0.04, 0.57, 1]] as const) coast.scallop(b, x, y, z, 0.05, k * 2, coast.SHELLS[k * 2]);
      coast.gull(b, [-1.12, 0.49, -0.33], 0.7, 0.9);
    },
  },
};

export const stars: Dam = (b, land, step) => {
  const kind = KINDS[land];
  const lily = land === 'marsh';
  // Des nénuphars se chevauchent ; ailleurs, les dalles se suivent.
  const count = lily ? 5 : SLABS;
  const gap = lily ? 0.29 : (SPAN * 2) / count;
  joint(b, 'still', [0, 0, 0], () => {
    both((s) => {
      kind.base(b, s, top(step), step);
      for (const z of [-1, 1]) if (step > 1) kind.spire(b, curve(s, z), s, z, step === 2 ? 0.52 : 1);
      if (step === 3) kind.ramp(b, s);
    });
    sill(b, kind);
    apron(b, kind.stones, step === 3 ? 9 : 6, { z: [0.5, 0.62], r: [0.04, 0.075] });
    banks(b, land, { from: 1.24, sprigs: 4, half: 0.235 });
    if (step === 3) {
      stays(b, mix(kind.light.rim, kind.light.pale, 0.4));
      kind.trim(b);
      return;
    }
    // Le chantier : des perches claires, une grue légère qui porte une dalle encore éteinte.
    const thin = (p: Vec3, q: Vec3, r: number): void => void b.use(HONEY, { vary: 0.04, snow: 0.4 }).tube([p, q], r * 0.85, 4);
    const board = (): void => ceramic(b, '#eadfce');
    staging(b, -0.66, -0.2, 0.55, -0.72, step === 1 ? [0.07] : [-0.3, 0.06], thin, board);
    if (step === 2) staging(b, 0.22, 0.62, 0.55, -0.72, [-0.12], thin, board);
    derrick(b, [1.06, 0.2, 0.42], step === 1 ? 0.76 : 1.1, step === 1 ? -0.5 : -0.86, thin, () => b.use('#efe6d8', { vary: 0, snow: 0.2 }), () => b.move(0, -0.02, 0, () => b.turn(0.5, () => { if (lily) b.size(0.62, 1, 0.62, () => kind.slab(b, 0, gap)); else b.size(1, 1, 0.62, () => kind.slab(b, 0, gap)); })));
    // Les autres dalles attendent en pile sur la rive, et les perles qui tendront le voile, dans leur coffre.
    for (let k = 0; k < (step === 1 ? 3 : 2); k++) b.move(-1.34, 0.5 + k * 0.085, any(b, 0.02), () => b.turn(any(b, 0.12), () => (lily ? b.size(0.6, 1, 0.6, () => kind.slab(b, k * 2, gap)) : kind.slab(b, k * 2, gap))));
  });
  if (step < 3) return;
  for (let k = 0; k < count; k++) {
    const x = (k - (count - 1) / 2) * gap;
    joint(b, 'bob', [x, CREST, 0], () => b.move(x, CREST, 0, () => kind.slab(b, k, gap * 0.955)), 0.011, (k * 0.29) % 1);
  }
  veil(b, kind.light);
  // Le voile baissé, l'eau passe en trois nappes, celle du milieu devant.
  for (const [k, x] of [0, -0.37, 0.37].entries()) jet(b, land, [x, -0.055, FACE - 0.01], k ? 0.33 : 0.4, { thick: 0.15, reach: k ? 0.2 : 0.25, back: 0.3, drops: 2, strands: k ? 3 : 4, when: [0, 0.35, 0.7][k], water: kind.water });
};
