import { TAU, upright } from './buildings.ts';
import { CERAMIC, GLASS, GOLD, blooms } from './epochs.ts';
import { WOOD, WOOD_DARK } from './lib/assets/homes.ts';
import { clamp, cross, dot, lerp, smoothstep, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from './lib/engine/mesh.ts';

/**
 * Ce qui pousse ou traîne sur le sol, selon ce que les gens en ont fait : la terre soignée fleurit, la terre abîmée se
 * couvre de cendre et de ferraille, la terre réparée luit doucement. Et l'uranium, tel qu'on le voit et qu'on le porte.
 * Tout se lit de haut : une silhouette, deux ou trois couleurs. Le pied plonge sous y = 0, le sol n'est pas plat.
 */

/** `SHEEN` : le ciel se reflète, comme sur une vitre. `INNER` : la matière luit du dedans. */
const SHEEN: Glow = 1;
const INNER: Glow = 3;

type Flat = readonly [number, number];
type Draw = (b: Builder) => void;

/** Vrai quand on fabrique la version allégée : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length < 40;

const times = (hex: string, k: number): Vec3 => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Vec3;
const blend = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const along = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const middle = (ring: readonly Vec3[]): Vec3 => ring.reduce<Vec3>((s, p) => along(s, p, 1 / ring.length), [0, 0, 0]);
/** À l'angle `a`, au rayon `r` : `a` croît dans le sens des faces vues de haut. */
const polar = (a: number, r: number, y = 0): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** Repasse un modèle fini au pinceau : `brush` donne la nouvelle couleur de chaque point. */
function wash(m: MeshData, brush: (p: Vec3, c: Vec3, glow: number) => Vec3): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    const c = brush([m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]], [m.col[k * 4], m.col[k * 4 + 1], m.col[k * 4 + 2]], m.mat[k * 4 + 2]);
    for (let i = 0; i < 3; i++) m.col[k * 4 + i] = clamp(Math.round(c[i]), 0, 255);
  }
  return m;
}

const made = (seed: number, draw: Draw, ao = 0.5): MeshData => {
  const b = new Builder(seed);
  draw(b);
  return b.build(ao);
};

/** Le contour d'une flaque ou d'une motte : ni rond, ni régulier. */
const outline = (b: Builder, wild = 1): ((a: number) => number) => {
  const [p, q, s] = [b.random() * 6, b.random() * 6, b.random() * 6];
  return (a) => 0.9 + wild * (0.08 * Math.sin(a * 2 + p) + 0.06 * Math.sin(a * 3 + q) + 0.03 * Math.sin(a * 5 + s));
};

/** Des couronnes, du centre au bord : `rows` donne le rayon et la hauteur, `colors` la teinte de chaque bande. */
function patch(b: Builder, reach: (a: number) => number, rows: readonly Flat[], around: number, colors: readonly string[], vary = 0.05, bumpy = 0): void {
  const ring = rows.map(([r, y]) => Array.from({ length: around }, (_, k) => polar((k / around) * TAU, r * reach((k / around) * TAU), y + (bumpy ? (b.random() - 0.5) * bumpy : 0))));
  for (let j = 0; j < rows.length; j++) {
    for (let k = 0; k < around; k++) {
      const m = (k + 1) % around;
      const tone = times(colors[Math.min(j, colors.length - 1)], 1 + (b.random() - 0.5) * 2 * vary);
      b.face(j ? [ring[j - 1][k], ring[j][k], ring[j][m], ring[j - 1][m]] : [[0, rows[0][1], 0], ring[0][k], ring[0][m]], 1, tone);
    }
  }
}

/** Une fleur ouverte, tournée vers `out`. */
function daisy(b: Builder, at: Vec3, out: Vec3, r: number, petal: string, heart: string, n = 5): void {
  const spin = b.random() * 6;
  upright(b, at, along(at, out, 1), () => {
    b.use(petal, { vary: 0.05, snow: 0.8, sway: 0.02 });
    for (let k = 0; k < n; k++) {
      const [a, w] = [spin + (k / n) * TAU, 2.3 / n];
      b.face([[0, 0, 0], polar(a - w, r * 0.72, r * 0.16), polar(a, r, r * 0.3), polar(a + w, r * 0.72, r * 0.16)]);
    }
    b.use(heart, { vary: 0.03, snow: 0.8, sway: 0.02 });
    for (let k = 0; k < 4; k++) b.face([[0, r * 0.34, 0], polar((k / 4) * TAU, r * 0.32, r * 0.08), polar(((k + 1) / 4) * TAU, r * 0.32, r * 0.08)]);
  });
}

/** Une feuille plaquée comme une écaille, la pointe à peine levée ; `fall` la tourne vers le bas. Sans `sway`, l'automne ne la dore pas. */
function scale(b: Builder, at: Vec3, out: Vec3, long: number, color: string, fall = 0, sway = 0): void {
  const n = unit(out);
  const any: Vec3 = [b.random() - 0.5, b.random() - 0.5 - fall, b.random() - 0.5];
  const d = unit(along(any, n, -dot(any, n)));
  const side = cross(n, d);
  const spot = (u: number, v: number, w: number): Vec3 => along(along(along(at, d, u * long), side, v * long), n, w * long);
  b.use(color, { vary: 0.03, snow: 0.9, sway }).face([spot(-0.5, 0, 0), spot(0.02, -0.36, 0.13), spot(0.5, 0, 0.2), spot(0.02, 0.36, 0.13)]);
}

/** Un fuseau le long de `dir` : un épi, une tige, une graine. `belly` : où il est le plus large. */
function spike(b: Builder, at: Vec3, dir: Vec3, long: number, r: number, sides = 4, belly = 0.38): void {
  upright(b, at, along(at, dir, 1), () => {
    const ring = Array.from({ length: sides }, (_, k) => polar((k / sides) * TAU, r, long * belly));
    ring.forEach((p, k) => b.face([[0, 0, 0], ring[(k + 1) % sides], p]).face([p, ring[(k + 1) % sides], [0, long, 0]]));
  });
}

/** Un caillou à facettes. */
const stone = (b: Builder, [x, y, z]: Vec3, [w, h, d]: Vec3, color: string, turn = b.random() * 6): void =>
  void b.use(color, { vary: 0.08, snow: 0.9 }).move(x, y, z, () => b.turn(turn, () => b.ball(w, h, d, { detail: 0, flat: true, rough: 0.1, under: 0.8 })));

// ------------------------------------------------------- terre soignée

const HERB = ['#4c8a34', '#8cc04a'] as const;
const LOAM = '#6d4a33';

/** Un coussin de fleurs, en rond : blanc au bord, rose au milieu, un cœur d'or. */
const flowerbed: Draw = (b) => {
  b.use(LOAM, { snow: 0.9 });
  b.lathe([[0.165, -0.05], [0.158, 0.012], [0.12, 0.03]], 11, { rough: 0.04 });
  b.use(HERB[0], { snow: 0.9, vary: 0.02, sway: 0.005 }).lathe([[0.132, 0.01], [0.128, 0.055], [0.08, 0.1], [0, 0.118]], 9);
  for (let k = 0; k < 13; k++) {
    const a = (k / 13) * TAU + b.random() * 0.2;
    b.use(mix(...HERB, b.random()), { vary: 0.06, snow: 0.9 }).leaf(polar(a, 0.108, 0.035), unit(polar(a, 1, 0.5)), 0.075, 1, 0.02, 0.4);
  }
  for (let k = 0; k < 9; k++) daisy(b, polar((k / 9) * TAU, 0.112, 0.078), polar((k / 9) * TAU, 1, 1.1), 0.047, '#fff4e4', '#f5b52e');
  for (let k = 0; k < 5; k++) daisy(b, polar((k / 5) * TAU + 0.3, 0.056, 0.118), polar((k / 5) * TAU + 0.3, 0.6, 1.4), 0.046, '#ee4a80', '#ffd24a');
  daisy(b, [0, 0.14, 0], [0.05, 1, 0.08], 0.05, '#ffc52e', '#e0762a', 6);
};

/** Une haie de buis taillée au cordeau, une boule à chaque bout ; elle reste verte l'hiver. */
const hedge: Draw = (b) => {
  const [long, wide, high] = [0.43, 0.13, 0.145];
  b.use('#3f8033', { vary: 0.02, snow: 0.9 }).move(0, -0.04, 0, () => b.box(long, high + 0.04, wide, { bevel: 0.024, taper: 0.97 }));
  const [y, r] = [high + 0.045, 0.062];
  for (const s of [-1, 1]) b.use('#3f8033', { vary: 0.02, snow: 0.9 }).move(s * 0.155, y, 0, () => b.lathe([[r * 0.7, -r * 0.7], [r, 0], [r * 0.7, r * 0.7], [0, r]], 7));
  const green = (light: number): string => mix('#458a35', '#93cc50', clamp(light + (b.random() - 0.5) * 0.24, 0, 1));
  // Le dessus prend la lumière ; les flancs gardent leur ombre.
  for (let k = 0; k < 36; k++) scale(b, [lerp(-0.2, 0.2, (k + 0.5) / 36), high, ((k % 3) - 1) * 0.04], [0, 1, ((k % 3) - 1) * 0.35], 0.056, green(0.75));
  for (let k = 0; k < 54; k++) {
    const [s, row] = [k % 2 ? 1 : -1, (k >> 1) % 3];
    scale(b, [lerp(-0.205, 0.205, (k + 0.5) / 54), 0.03 + row * 0.044, (s * wide) / 2], [0, 0.12, s], 0.056, green(0.1 + row * 0.2), 0.5);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) scale(b, [(s * long) / 2, 0.03 + (k >> 1) * 0.044, ((k % 2) - 0.5) * 0.06], [s, 0.12, 0], 0.056, green(0.1 + (k >> 1) * 0.2), 0.5);
  for (let k = 0; k < 44; k++) {
    const up = 1 - (1.6 * ((k >> 1) + 0.5)) / 22;
    const out = polar(k * 1.2, Math.sqrt(1 - up * up), up);
    scale(b, along([(k % 2 ? 1 : -1) * 0.155, y, 0], out, r * 0.98), out, 0.048, green(0.45 + up * 0.5));
  }
};

const DRY = ['#d9ccb2', '#b9ab95', '#c9b99c', '#a89c8b'] as const;

/** Un muret de pierres sèches ; deux coussins roses retombent sur ses flancs. */
const drywall: Draw = (b) => {
  b.use('#7d7264', { snow: 0.3 }).move(0, -0.04, 0, () => b.box(0.35, 0.15, 0.06, { bevel: 0 }));
  for (let k = 0; k < 5; k++) stone(b, [-0.184 + k * 0.092, 0.018, (b.random() - 0.5) * 0.016], [0.06, 0.05, 0.064], DRY[(k * 3) % 4], b.random() * 0.5 - 0.25);
  for (let k = 0; k < 4; k++) stone(b, [-0.142 + k * 0.095, 0.078, (b.random() - 0.5) * 0.02], [0.06, 0.042, 0.058], DRY[(k * 3 + 1) % 4], b.random() * 0.5 - 0.25);
  // Des pierres plates en couronnement.
  for (let k = 0; k < 3; k++) stone(b, [-0.125 + k * 0.125, 0.124, 0], [0.075, 0.026, 0.062], DRY[[0, 2, 0][k]], b.random() * 0.4 - 0.2);
  for (const [x, s] of [[-0.075, 1], [0.12, -1]] as const) {
    for (let k = 0; k < 5; k++) b.use(mix(...HERB, b.random()), { vary: 0.06, snow: 0.8 }).leaf([x + (k - 2) * 0.02, 0.135 - (k % 2) * 0.03, s * (0.03 + (k % 2) * 0.03)], unit([(k - 2) * 0.2, 0.8, s * 0.8]), 0.07, 1, 0.02, 0.42);
    for (const [u, y, z] of [[0, 0.158, 0.02], [-0.034, 0.136, 0.055], [0.034, 0.128, 0.06], [0.004, 0.088, 0.074]]) daisy(b, [x + u, y, s * z], [u * 6, 0.8, s * z * 14], 0.034, '#d868c0', '#ffe07a', 4);
  }
};

/** Un petit arbre fruitier taillé en boule, chargé de pommes rouges. */
const orchardTree: Draw = (b) => {
  b.use(LOAM, { snow: 0.9 }).lathe([[0.085, -0.04], [0.07, 0.014], [0, 0.024]], 7, { rough: 0.06 });
  b.use('#8a6040', { vary: 0.03, snow: 0.4 }).tube([[0, 0, 0], [0.008, 0.07, 0.004], [0, 0.14, 0]], [0.026, 0.018, 0.021], 5);
  const [y, r, n] = [0.2, 0.112, 72];
  b.use('#478c34', { vary: 0.02, sway: 0.01, snow: 0.8 }).move(0, y, 0, () => b.ball(r * 0.95, r * 0.9, r * 0.95, { detail: 1, under: 0.62 }));
  for (let k = 0; k < n; k++) {
    const up = 1 - (1.72 * (k + 0.5)) / n;
    const out = polar(k * 2.4, Math.sqrt(1 - up * up), up);
    scale(b, along([0, y, 0], [out[0], out[1] * 0.95, out[2]], r * 0.97), out, 0.064, mix('#4b9034', '#a6d654', clamp(0.45 + up * 0.55 + (b.random() - 0.5) * 0.2, 0, 1)), 0.8, 0.008);
  }
  blooms(b, 7, (k) => { const up = [0.72, 0.3, 0.42, 0.1, 0.5, 0.05, 0.2][k]; return along([0, y, 0], polar(k * 2.4 + 0.5, Math.sqrt(1 - up * up), up), r * 1.06); }, 0.024, ['#e8362c', '#f04a34']);
};

/** Une ruche de paille : cinq boudins cousus, sur un banc ; une abeille s'y repose. */
const skep: Draw = (b) => {
  b.use(WOOD, { snow: 0.7 }).move(0, 0.05, 0, () => b.box(0.24, 0.022, 0.21, { bevel: 0.006 }));
  for (const [x, z] of [[-0.085, -0.07], [0.085, -0.07], [-0.085, 0.07], [0.085, 0.07]]) b.use(WOOD_DARK, { snow: 0.3 }).move(x, -0.05, z, () => b.box(0.026, 0.102, 0.026, { bevel: 0 }));
  const r = [0.092, 0.098, 0.093, 0.077, 0.052, 0.018];
  for (let k = 0; k < 5; k++) {
    const y = 0.072 + k * 0.037;
    b.use(k % 2 ? '#d9a648' : '#efc566', { vary: 0.02, snow: 0.8 }).lathe([[r[k], y], [lerp(r[k], r[k + 1], 0.4) + 0.011, y + 0.018], [r[k + 1], y + 0.037]], 10);
  }
  b.use('#c98f38', { snow: 0.8 }).move(0, 0.257, 0, () => b.lathe([[0.02, 0], [0.024, 0.012], [0, 0.026]], 7));
  b.use('#3a2415', { snow: 0 }).move(0, 0.094, 0.092, () => b.ball(0.03, 0.03, 0.021, { detail: 0 }));
  b.move(0.052, 0.226, 0.047, () => b.turn(0.6, () => b.pitch(0.7, () => {
    b.use('#ffb81f', { snow: 0 }).ball(0.013, 0.012, 0.021, { detail: 0 });
    b.use('#fdfaf0', { snow: 0 });
    for (const s of [-1, 1]) b.blade([0, 0.01, 0], [s, 0.35, -0.6], 0.034, 0.02, [0, 1, 0.2]);
  })));
};

/** Un carré de simples : quatre herbes, quatre verts, qui débordent d'un cadre de planches. */
const herbs: Draw = (b) => {
  const s = 0.12;
  b.use('#5b3e2c', { snow: 0.9 }).face([[-s, 0.03, -s], [-s, 0.03, s], [s, 0.03, s], [s, 0.03, -s]]);
  for (let k = 0; k < 4; k++) b.use(k % 2 ? '#b98750' : '#a87645', { snow: 0.8 }).turn((k * TAU) / 4, () => b.move(0, -0.045, s, () => b.box(s * 2 + (k % 2 ? 0.024 : -0.024), 0.09, 0.024, { bevel: 0 })));
  for (const a of [0, TAU / 4]) b.use('#c4955e', { snow: 0.8 }).turn(a, () => b.move(0, 0.014, 0, () => b.box(s * 2 - 0.02, 0.026, 0.014, { bevel: 0 })));
  const q = 0.058;
  // La sauge, d'argent.
  for (let k = 0; k < 14; k++) b.use(k % 2 ? '#a9c4a4' : '#c9dec0', { vary: 0.05, snow: 0.8, sway: 0.01 }).blade([-q, 0.03, -q], polar(k * 2.4, 1, 0.5 + (k / 14) * 1.9), 0.092, 0.054, polar(k * 2.4, -0.4, 1));
  // Le basilic, en boule vive.
  b.use('#4f9a2c', { snow: 0.8 }).move(q, 0.058, -q, () => b.ball(0.046, 0.044, 0.046, { detail: 0 }));
  for (let k = 0; k < 13; k++) { const up = 1 - (1.2 * (k + 0.5)) / 13; const out = polar(k * 2.4, Math.sqrt(1 - up * up), up); b.use(k % 2 ? '#7cc93a' : '#9be24f', { vary: 0.05, snow: 0.8 }).leaf(along([q, 0.06, -q], out, 0.038), out, 0.056, 1, 0.015, 0.5); }
  // Le thym, tapis de fleurs mauves.
  b.use('#5e8a52', { snow: 0.8 }).move(-q, 0.025, q, () => b.lathe([[0.058, 0], [0.05, 0.034], [0, 0.052]], 7));
  for (let k = 0; k < 8; k++) daisy(b, along([-q, 0.076 - (k ? 0.012 : 0), q], polar(k * 0.9, k ? 0.036 : 0), 1), polar(k * 0.9, k ? 0.5 : 0, 1), 0.026, k % 2 ? '#b57be8' : '#d09cf4', '#f3e0ff', 3);
  // La ciboulette, et ses pompons.
  for (let k = 0; k < 9; k++) b.use(k % 2 ? '#3f8f46' : '#5fb354', { vary: 0.06, snow: 0.6, sway: 0.02 }).blade(along([q, 0.02, q], polar(k * 2.4, 0.004 + k * 0.003), 1), polar(k * 2.4, 0.36, 1), 0.1 + (k % 3) * 0.014, 0.026, polar(k * 2.4, 0.7, 0.8));
  blooms(b, 3, (k) => along([q, 0.122 + k * 0.01, q], polar(k * 2.1, 0.032), 1), 0.02, ['#f08ac4']);
};

/** Un arc de galets clairs, trois touffes de lavande derrière. */
const lavender: Draw = (b) => {
  for (let k = 0; k < 5; k++) {
    const a = lerp(-0.92, 0.92, k / 4);
    b.use(['#f0e6d4', '#cfc6ba', '#e2d3bd'][k % 3], { vary: 0.04, snow: 0.9 }).move(Math.sin(a) * 0.17, 0.018, Math.cos(a) * 0.16 - 0.035, () => b.turn(a, () => b.ball(0.041 - (k % 2) * 0.005, 0.034, 0.031, { detail: 0, rough: 0.12 })));
  }
  for (const [x, z, s] of [[-0.088, -0.04, 0.92], [0.005, 0.005, 1], [0.093, -0.045, 0.9]]) {
    for (let k = 0; k < 6; k++) b.use(k % 2 ? '#8fae8c' : '#a8c29c', { vary: 0.05, snow: 0.8 }).blade([x, -0.02, z], polar(k * 1.05, 0.8, 1), 0.12 * s, 0.042, polar(k * 1.05, -0.4, 1), 1, 0.02);
    for (let k = 0; k < 9; k++) {
      const dir = unit(polar(k * 2.4, 0.06 + 0.44 * Math.sqrt(k / 9), 1));
      b.use(k % 3 ? '#8a5fe0' : '#b088f5', { vary: 0.05, snow: 0.6, sway: 0.02 });
      spike(b, along([x, 0.02, z], dir, 0.06 * s), dir, 0.12 * s, 0.0145);
    }
  }
};

/** Du blé mûr encore sur pied, des coquelicots tout autour. */
const wheat: Draw = (b) => {
  const n = 17;
  for (let k = 0; k < n; k++) {
    const f = Math.sqrt((k + 0.5) / n);
    const [foot, dir] = [polar(k * 2.4, 0.07 * f, -0.04), unit(polar(k * 2.4, 0.04 + 0.26 * f, 1))];
    const long = 0.25 - 0.06 * f + b.random() * 0.02;
    b.use(k % 2 ? '#c4a83e' : '#d9bd52', { vary: 0.05, snow: 0.6, sway: 0.02 });
    spike(b, foot, dir, long, 0.0085, 3);
    b.use(k % 3 ? '#f0b434' : '#ffd564', { vary: 0.05, snow: 0.7, sway: 0.03 });
    spike(b, along(foot, dir, long * 0.7), dir, 0.112, 0.0185);
  }
  for (let k = 0; k < 6; k++) b.use('#7ea63e', { vary: 0.08, snow: 0.7 }).blade(polar(k * 1.05, 0.05, -0.03), polar(k * 1.05 + 0.6, 0.9, 1), 0.15, 0.036, polar(k * 1.05, -0.5, 1), 1, 0.04, 0.02);
  for (const [a, r, h] of [[0.4, 0.125, 0.115], [1.75, 0.13, 0.085], [3.1, 0.125, 0.11], [4.1, 0.125, 0.075], [5.2, 0.13, 0.1]]) {
    const head = polar(a, r, h);
    b.use('#6f9a3c', { snow: 0.5 }).tube([polar(a, r * 0.75, -0.03), head], [0.009, 0.007], 3);
    daisy(b, head, polar(a, 0.6, 1), 0.052, '#f03426', '#2c1a22', 4);
  }
};

// -------------------------------------------------------- terre abîmée

const CHAR = ['#3a3536', '#474142', '#2e2a2c'] as const;
const RUST = ['#99492a', '#753723', '#bb6a38'] as const;
const ASH = ['#a8a29f', '#8f8987', '#716c6b'] as const;

/** Une souche que le feu a prise : l'écorce en charbon, le cœur roussi, de la cendre autour. */
const charredStump: Draw = (b) => {
  b.use(ASH[1], { snow: 0.9 });
  patch(b, outline(b), [[0.13, 0.03], [0.182, -0.03]], 11, [ASH[1], ASH[2]]);
  const n = 10;
  const rim = Array.from({ length: n }, (_, k) => 0.105 + 0.045 * b.random() + (k === 6 ? 0.075 : k === 7 ? 0.05 : 0));
  const at = (k: number, r: number, y: number): Vec3 => polar(((k % n) / n) * TAU, r * (1 + 0.09 * Math.sin((k % n) * 2.3)), y);
  for (let k = 0; k < n; k++) {
    const [p, q] = [rim[k], rim[(k + 1) % n]];
    b.use(CHAR[k % 3], { vary: 0.1, snow: 0.6 });
    b.face([at(k, 0.13, -0.04), at(k + 1, 0.13, -0.04), at(k + 1, 0.1, 0.045), at(k, 0.1, 0.045)]);
    b.face([at(k, 0.1, 0.045), at(k + 1, 0.1, 0.045), at(k + 1, 0.096, q), at(k, 0.096, p)]);
    // Le bois mis à nu, plus clair vers le dehors.
    b.use(k % 2 ? '#c98f5c' : '#b57d4d', { vary: 0.05, snow: 0.8 }).face([at(k, 0.096, p), at(k + 1, 0.096, q), at(k + 1, 0.058, 0.094), at(k, 0.058, 0.094)]);
    b.use(k % 2 ? '#7a4e35' : '#63402c', { vary: 0.04, snow: 0.8 }).face([at(k, 0.058, 0.094), at(k + 1, 0.058, 0.094), [0, 0.084, 0]]);
  }
  for (let k = 0; k < 5; k++) {
    const a = k * 1.26 + b.random() * 0.4;
    b.use(CHAR[k % 3], { vary: 0.08, snow: 0.6 }).tube([polar(a, 0.075, 0.065), polar(a + 0.1, 0.13, 0.034), polar(a + 0.25, 0.19, -0.03)], [0.034, 0.025, 0.012], 5);
  }
  // L'écorce craquelée se décolle en écailles.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.3;
    b.use(k % 2 ? '#655d5e' : '#544d4e', { vary: 0.08, snow: 0.6 }).turn(a, () => b.move(0, 0.045 + (k % 3) * 0.014, 0.106, () => b.pitch(-0.08, () => b.box(0.036, 0.05, 0.016, { bevel: 0, taper: 0.8 }))));
  }
};

/** Des scories jetées là : des blocs couleur de nuit, de la rouille, et le verre bleu du laitier qui renvoie le ciel. */
const slag: Draw = (b) => {
  b.use('#3b343a', { vary: 0.1, snow: 0.8 }).lathe([[0.166, -0.035], [0.135, 0.035], [0.07, 0.1], [0, 0.125]], 10, { smooth: false, rough: 0.1 });
  const [night, glass] = ['#5b5167', '#4f86b8'];
  const bits: ReadonlyArray<readonly [a: number, r: number, y: number, s: number, color: string]> = [
    [0.3, 0.108, 0.035, 0.056, night], [1.2, 0.115, 0.03, 0.05, RUST[2]], [2.1, 0.112, 0.034, 0.052, night], [3.0, 0.114, 0.03, 0.044, glass], [3.9, 0.112, 0.034, 0.056, RUST[0]], [4.6, 0.12, 0.024, 0.036, glass], [5.35, 0.11, 0.034, 0.054, night],
    [0.8, 0.062, 0.085, 0.05, glass], [2.5, 0.062, 0.088, 0.054, RUST[0]], [4.6, 0.06, 0.09, 0.052, night], [5.8, 0.066, 0.078, 0.038, RUST[2]], [1.6, 0.012, 0.135, 0.05, '#6c6079'],
  ];
  for (const [a, r, y, s, color] of bits) {
    b.use(color, { vary: 0.07, snow: 0.7, glow: color === glass ? SHEEN : 0 });
    const [w, d] = [0.95 + b.random() * 0.4, 0.62 + b.random() * 0.25];
    b.move(...polar(a, r, y), () => b.turn(b.random() * 6, () => b.pitch(0.45, () => b.ball(s * w, s * 0.72, s * d, { detail: 0, flat: true, rough: 0.26, under: 0.8 }))));
  }
};

/** Une branche nue : elle zigzague, s'amincit, et se divise tant qu'il reste de l'ordre. Rend le bout de ses rameaux. */
function limb(b: Builder, from: Vec3, dir: Vec3, long: number, r: number, order: number): Vec3[] {
  const wild = (k: number): number => (b.random() - 0.5) * k;
  const mid = along(from, unit([dir[0] + wild(0.4), dir[1] + wild(0.3), dir[2] + wild(0.4)]), long * 0.5);
  const tip = along(mid, unit([dir[0] + wild(0.6), dir[1] + wild(0.4), dir[2] + wild(0.6)]), long * 0.5);
  b.tube([from, mid, tip], [r, r * 0.72, order ? r * 0.5 : r * 0.2], order > 0 ? 4 : 3);
  if (!order) return [tip];
  return ([[mid, 1], [tip, -1]] as const).flatMap(([p, s]) => limb(b, p, unit([dir[0] - dir[2] * s * 0.8, dir[1] * 0.8 + 0.15, dir[2] + dir[0] * s * 0.8]), long * 0.6, r * 0.62, order - 1));
}

/** Un buisson mort : des rameaux d'os gris, quelques feuilles rousses qui tiennent encore au bout. */
const deadBush: Draw = (b) => {
  b.use('#6e5f55', { snow: 0.9 });
  patch(b, outline(b), [[0.06, 0.022], [0.105, -0.03]], 8, ['#6e5f55', '#5a4d47']);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + b.random() * 0.3;
    b.use(['#c2b09d', '#a39284', '#d4c5b1'][k % 3], { vary: 0.05, snow: 0.7, sway: 0.006 });
    const tips = limb(b, polar(a, 0.012, -0.01), unit(polar(a, 1, k % 2 ? 1.7 : 0.85)), 0.135 + b.random() * 0.02, 0.017, 1);
    b.use(k % 2 ? '#cc6a2c' : '#a84e28', { vary: 0.08, snow: 0.6 }).leaf(tips[k % 2], unit(polar(a, 0.6, 1)), 0.062, 1, 0.01, 0.42);
  }
};

const FILM = ['#7a35a8', '#2f62d0', '#1fb0a6', '#e0b13c', '#d84f8c'].map((h) => rgb(h) as Vec3);

/** Une flaque d'huile au creux d'une ornière : des lisières d'arc-en-ciel sur du noir. */
const oilPool = (): MeshData => {
  const b = new Builder(1607);
  const edge = outline(b, 1.25);
  const pool = 0.027;
  const around = far() ? 14 : 20;
  b.use('#5c4a40', { snow: 0.6 });
  patch(b, edge, [[0.112, pool - 0.012], [0.15, 0.047], [0.172, 0.034], [0.2, -0.035]], around, ['#2a2228', '#594840', '#6b574b', '#514139'], 0.08, 0.016);
  b.use('#17131a', { snow: 0, vary: 0 });
  patch(b, edge, [0.03, 0.055, 0.08, 0.103, 0.13].map((r): Flat => [r, pool]), around, ['#17131a'], 0);
  // Deux cailloux que l'huile a pris.
  for (const [a, r, s] of [[0.9, 0.14, 0.032], [3.7, 0.15, 0.026]]) stone(b, polar(a, r * edge(a), 0.036), [s, s * 0.8, s], '#8a7c72');
  return wash(b.build(0.3), ([x, y, z], c) => {
    if (Math.abs(y - pool) > 0.0005 || Math.hypot(x, z) > 0.114 * edge(Math.atan2(x, z))) return c;
    // Des bandes larges, pour qu'elles se voient de haut.
    const swirl = Math.hypot(x - 0.03, z + 0.02) * 38 + Math.sin(x * 26 + 1) * 0.7 + Math.sin(z * 24) * 0.6;
    const hue = ((swirl % 5) + 5) % 5;
    const film = 0.5 + 0.34 * Math.sin(swirl * 1.7 + 0.6);
    return blend(c, blend(FILM[Math.floor(hue)], FILM[(Math.floor(hue) + 1) % 5], hue % 1), film);
  });
};

/** Un tas de cendre versé là ; des bouts de bois calciné ont roulé dedans. */
const ashHeap: Draw = (b) => {
  b.use(ASH[2], { snow: 0.9 });
  patch(b, outline(b), [[0.125, 0.026], [0.182, -0.035]], 12, [ASH[2], '#5e5958']);
  for (const [x, z, r, h, k] of [[-0.02, -0.02, 0.134, 0.132, 0], [0.09, 0.05, 0.07, 0.066, 1], [-0.07, 0.09, 0.056, 0.045, 1]]) {
    b.use(ASH[k], { vary: 0.03, snow: 0.95 }).move(x, 0, z, () => b.lathe([[r, -0.02], [r * 0.78, h * 0.28], [r * 0.32, h * 0.78], [0, h]], 10, { rough: 0.07, spin: k }));
  }
  // Une coulée plus claire, versée la dernière.
  b.use('#c4bebb', { vary: 0.02, snow: 0.95 }).move(-0.02, 0, -0.02, () => b.lathe([[0.066, 0.083], [0.035, 0.114], [0, 0.139]], 8, { rough: 0.16 }));
  // Couchés sur la pente, en désordre ; un seul se dresse.
  const logs: ReadonlyArray<readonly [Vec3, Vec3, number]> = [[[-0.14, 0.024, 0.045], [0.002, 0.034, 0.125], 0.019], [[0.075, 0.062, -0.075], [0.1, 0.05, 0.045], 0.018], [[-0.06, 0.06, -0.07], [-0.105, 0.125, -0.125], 0.017], [[0.05, 0.03, 0.125], [0.15, 0.028, 0.055], 0.016]];
  for (const [from, to, r] of logs) {
    b.use(CHAR[2], { vary: 0.1, snow: 0.6 }).tube([from, along(along(from, sub(to, from), 0.5), [0, 0.006, 0], 1), to], [r * 0.9, r, r * 0.8], 5);
    for (const [end, start] of [[to, from], [from, to]]) {
      b.use('#a06c46', { snow: 0.5 });
      upright(b, end, along(end, sub(end, start), 1), () => b.lathe([[r * 0.82, 0], [0, 0.006]], 5));
    }
  }
};

/** Des traverses jetées l'une sur l'autre, un bout de rail et une roue dentée que la rouille mange. */
const scrap: Draw = (b) => {
  for (const [x, y, z, turn, lean, color] of [[-0.02, -0.018, 0.055, 0.12, 0, '#6b5142'], [0.01, -0.018, -0.07, -0.2, 0, '#5b4438'], [-0.03, 0.026, -0.005, 1.15, 0.05, '#7a5d4a']] as const) {
    b.use(color, { vary: 0.05, snow: 0.8 }).move(x, y, z, () => b.turn(turn, () => b.roll(lean, () => b.box(0.3, 0.046, 0.058, { bevel: 0.007 }))));
  }
  // Le rail : semelle, âme, champignon.
  b.move(0.03, 0.074, -0.03, () => b.turn(0.42, () => b.roll(-0.1, () => {
    b.use(RUST[1], { vary: 0.06, snow: 0.8 }).box(0.3, 0.009, 0.05, { bevel: 0 });
    b.use(RUST[0], { vary: 0.06, snow: 0.8 }).box(0.3, 0.03, 0.013, { bevel: 0 });
    b.use(RUST[2], { vary: 0.04, snow: 0.8 }).move(0, 0.028, 0, () => b.box(0.3, 0.017, 0.028, { bevel: 0.005 }));
  })));
  b.move(-0.06, 0.06, 0.105, () => b.turn(-0.35, () => b.pitch(1.05, () => {
    const t = 0.024;
    b.use(RUST[0], { vary: 0.03, snow: 0.8 }).lathe([[0.03, 0], [0.066, 0], [0.066, t], [0.03, t], [0.03, 0]], 9);
    for (let k = 0; k < 7; k++) b.use(RUST[k % 2 ? 0 : 2], { vary: 0.08, snow: 0.8 }).turn((k / 7) * TAU, () => b.move(0, 0.002, 0.071, () => b.box(0.028, t - 0.004, 0.026, { bevel: 0, taper: 1, taperZ: 1 })));
  })));
};

/** Un fût couché dans ce qu'il a perdu. */
const leakyDrum = (): MeshData => {
  const b = new Builder(1613);
  const [r, long] = [0.078, 0.2];
  const [goo, blue] = ['#c8820f', '#3d8fa6'];
  b.use(goo, { snow: 0 });
  b.move(0.05, 0, 0.05, () => patch(b, outline(b, 1.6), [[0.085, 0.028], [0.118, 0.02], [0.132, -0.03]], 13, [goo, '#d6952a', '#99600f'], 0.02));
  b.move(-0.115, 0.058, -0.045, () => b.turn(-0.32, () => b.roll(-Math.PI / 2 - 0.05, () => {
    b.use(blue, { vary: 0, snow: 0.8 });
    b.lathe([[r, 0.008], [r, long * 0.32]], 11).lathe([[r, long * 0.38], [r, long * 0.62]], 11).lathe([[r, long * 0.68], [r, long - 0.008]], 11);
    b.use('#5fb0c4', { vary: 0, snow: 0.8 });
    for (const f of [0.32, 0.62]) b.lathe([[r, long * f], [r + 0.007, long * (f + 0.03)], [r, long * (f + 0.06)]], 11);
    b.lathe([[r, long - 0.012], [r + 0.006, long], [r * 0.88, long]], 11).lathe([[r * 0.88, 0], [r + 0.006, 0], [r, 0.012]], 11);
    b.use('#357f95', { vary: 0, snow: 0.8 });
    b.lathe([[r * 0.9, long - 0.007], [0, long - 0.007]], 11).lathe([[0, 0.007], [r * 0.9, 0.007]], 11);
    // La bonde, et ce qui en coule.
    b.use('#4a2d1e', { snow: 0 }).move(-0.036, long - 0.008, 0.012, () => b.lathe([[0.021, 0], [0.017, 0.01], [0, 0.01]], 7));
  })));
  b.use(goo, { snow: 0 }).tube([[0.076, 0.092, 0.017], [0.1, 0.082, 0.024], [0.105, 0.045, 0.026], [0.11, 0.015, 0.03]], [0.011, 0.014, 0.013, 0.026], 5);
  // La rouille monte des bords et du dessous.
  return wash(b.build(0.45), ([x, y, z], c) => {
    if (c[2] < c[0]) return c;
    const eaten = Math.sin(x * 41 + z * 23) * 0.5 + Math.sin(y * 57 - x * 19 + 2) * 0.5 + 0.55 - y * 3.2;
    return blend(c, rgb(eaten > 0.75 ? RUST[1] : RUST[2]), smoothstep(0.12, 0.55, eaten));
  });
};

/** Ce qui est plus près du germe `k` que de tous les autres, à `gap` près. */
function cell(seeds: readonly Flat[], k: number, gap: number): Vec3[] {
  const [x, z] = seeds[k];
  let ring: Vec3[] = [[x - 9, 0, z - 9], [x - 9, 0, z + 9], [x + 9, 0, z + 9], [x + 9, 0, z - 9]];
  seeds.forEach(([u, w], j) => {
    if (j === k) return;
    const l = Math.hypot(u - x, w - z);
    const side = (p: Vec3): number => ((p[0] - x) * (u - x) + (p[2] - z) * (w - z)) / l - l / 2 + gap;
    ring = ring.flatMap((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const [a, c] = [side(p), side(q)];
      const out = a <= 0 ? [p] : [];
      return a > 0 !== c > 0 ? [...out, along(p, sub(q, p), a / (a - c))] : out;
    });
  });
  return ring.filter((p, i) => Math.hypot(...sub(p, ring[(i + 1) % ring.length])) > 0.012);
}

/** Une terre morte de soif : des plaques d'argile, chacune basculée vers le dehors. */
const crackedEarth: Draw = (b) => {
  b.use('#3f322d', { snow: 0.5 });
  patch(b, outline(b, 0.7), [[0.13, 0.014], [0.19, -0.03]], 11, ['#46372f', '#5b483c']);
  // Les germes des plaques, puis ceux qui les bornent : quatre ou cinq côtés chacune, aucune pareille.
  const seeds: readonly Flat[] = [[0.03, -0.028], [-0.025, 0.003], [0.07, 0.058], [-0.014, -0.058], [-0.081, -0.041], [-0.067, -0.009], [0.022, -0.079], [0.028, 0.247], [0.169, 0.174], [0.247, 0.01], [0.19, -0.133], [0.03, -0.227], [-0.117, -0.205], [-0.186, -0.161], [-0.248, -0.016], [-0.18, 0.153]];
  for (let k = 0; k < 7; k++) {
    const ring = cell(seeds, k, 0.004);
    const mid = middle(ring);
    const dir = unit(mid);
    const tilt = Math.min(0.34, 0.08 + Math.hypot(mid[0], mid[2]) * 1.8) * (0.75 + b.random() * 0.5);
    const low = Math.min(...ring.map((p) => dot(sub(p, mid), dir)));
    const at = (p: Vec3, f: number, y: number): Vec3 => { const q = along(mid, sub(p, mid), f); return [q[0], 0.03 + y + (dot(sub(q, mid), dir) - low) * tilt, q[2]]; };
    const clay = ['#a98a6c', '#96785d', '#b59677'][k % 3];
    b.use(clay, { snow: 0.95 });
    const [foot, high, flat] = [[0.9, -0.024], [0.97, 0], [0.86, 0.006]].map(([f, y]) => ring.map((p) => at(p, f, y)));
    b.face(flat, 1, times(clay, 1 + (b.random() - 0.5) * 0.1));
    ring.forEach((_, i) => {
      const j = (i + 1) % ring.length;
      b.face([flat[i], high[i], high[j], flat[j]], 1, times(mix(clay, '#f0dcc0', 0.5), 1)).face([high[i], foot[i], foot[j], high[j]], 1, times('#6e5542', 1));
    });
    b.face([...foot].reverse(), 1, times('#4d3b30', 1));
  }
  // Une herbe sèche, seule dans une fente.
  for (let k = 0; k < 7; k++) b.use(k % 2 ? '#d8c07a' : '#bfa561', { vary: 0.06, snow: 0.6 }).blade([0.012 + (k % 3) * 0.006, 0, 0.022], polar(k * 0.9, 0.5, 1), 0.105 + (k % 3) * 0.02, 0.02, polar(k * 0.9, 0.7, 0.7), 1, 0.04);
};

// ------------------------------------------------------- terre réparée

/** Une feuille ronde et pliée, dessus et dessous. */
function leaflet(b: Builder, at: Vec3, yaw: number, rise: number, long: number, wide: number, color: string): void {
  b.move(...at, () => b.turn(yaw, () => b.pitch(-rise, () => {
    b.use(color, { vary: 0.03, snow: 0, glow: INNER });
    const [root, mid, tip]: Vec3[] = [[0, 0, 0], [0, -long * 0.05, long * 0.55], [0, long * 0.02, long]];
    for (const s of [-1, 1]) {
      const [p, q]: Vec3[] = [[s * wide * 0.42, long * 0.1, long * 0.28], [s * wide * 0.44, long * 0.13, long * 0.68]];
      const half = s > 0 ? [mid, tip, q, p, root] : [mid, root, p, q, tip];
      b.face(half, 1, times(color, s > 0 ? 1.06 : 0.94)).face([...half].reverse(), 1, times(color, 0.8));
    }
  })));
}

/**
 * Une jeune pousse sous sa cloche, verte en toute saison. Le verre n'est dessiné que par le dedans : la paroi du fond se voit, celle de devant
 * non, d'où que l'on regarde.
 */
const cloche: Draw = (b) => {
  b.use(CERAMIC, { vary: 0.01, snow: 0.9 }).lathe([[0.128, -0.05], [0.134, 0.018], [0.124, 0.032], [0.112, 0.034]], 13);
  b.use('#7a5236', { snow: 0 }).lathe([[0.114, 0.03], [0.06, 0.05], [0, 0.056]], 9, { rough: 0.04 });
  b.use('#62a83a', { snow: 0, glow: INNER }).tube([[0, 0.04, 0], [0.006, 0.1, 0.004], [0, 0.155, 0]], [0.013, 0.01, 0.009], 4);
  leaflet(b, [0, 0.142, 0], 0.9, 0.45, 0.1, 0.092, '#62b52c');
  leaflet(b, [0, 0.146, 0], 0.9 + Math.PI, 0.65, 0.094, 0.086, '#83cc3a');
  leaflet(b, [0.004, 0.092, 0.002], 2.4, 0.3, 0.07, 0.058, '#4ea028');
  leaflet(b, [0.004, 0.085, 0.002], 5.5, 0.3, 0.064, 0.052, '#4ea028');
  const line: readonly Flat[] = [[0.11, 0.034], [0.112, 0.13], [0.092, 0.195], [0.05, 0.235], [0, 0.248]];
  b.use(mix(GLASS, '#d8f6ff', 0.55), { vary: 0, snow: 0, glow: SHEEN }).size(-1, 1, 1, () => b.lathe(line, 12));
  b.use(GOLD, { vary: 0, snow: 0.3 }).move(0, 0.25, 0, () => b.ball(0.02, 0.018, 0.02, { detail: 0 }));
  // Deux reflets courent sur la paroi de devant.
  for (const [a, k] of [[0.55, 1], [0.8, 0.45], [0.55 + Math.PI, 1]]) {
    b.use('#f6feff', { vary: 0, snow: 0, glow: SHEEN });
    const w = 0.055 * k;
    for (let j = 1; j < 3; j++) {
      const [[p, y0], [q, y1]] = [line[j - 1], line[j]].map(([r, y], i) => [r + 0.002, j === 1 && i === 0 ? 0.075 : y]);
      b.face([polar(a - w, p, y0), polar(a + w, p, y0), polar(a + w, q, y1), polar(a - w, q, y1)]);
    }
  }
};

/** Une colonnette de céramique ; la brume en sort, s'amasse au-dessus d'elle et s'en va en bouffées et en volute. */
const mister: Draw = (b) => {
  b.use(CERAMIC, { vary: 0.01, snow: 0.9 }).lathe([[0.07, -0.05], [0.066, 0.02], [0.036, 0.046], [0.029, 0.14], [0.046, 0.184]], 8);
  b.use(GOLD, { vary: 0, snow: 0.3 }).lathe([[0.046, 0.18], [0.053, 0.192], [0, 0.198]], 8);
  const mist = ['#a9e0ea', '#bfecf2', '#97d6e2'];
  const puffs: ReadonlyArray<readonly [x: number, y: number, z: number, r: number, detail: number]> = [
    [0.004, 0.225, 0, 0.062, 1], [0.066, 0.243, 0.012, 0.05, 1], [-0.012, 0.21, 0.05, 0.042, 0],
    [0.12, 0.252, -0.012, 0.031, 0], [0.147, 0.26, -0.034, 0.02, 0], [0.026, 0.214, -0.05, 0.042, 0],
  ];
  puffs.forEach(([x, y, z, r, detail], k) => b.use(mist[k % 3], { vary: 0, snow: 0, glow: INNER, sway: 0.012 }).move(x, y, z, () => b.turn(k, () => b.ball(r, r * 0.76, r * 0.92, { detail, rough: detail ? 0 : 0.16, under: 0.82 }))));
  const path = Array.from({ length: 11 }, (_, k): Vec3 => {
    const t = k / 10;
    const p = polar(1.9 - t * 7, 0.011 + 0.041 * (1 - t) ** 0.8);
    return [p[0] - 0.088, 0.214 - 0.012 * t, p[2] - 0.018];
  });
  b.use(mist[1], { vary: 0, snow: 0, glow: INNER, sway: 0.012 }).tube(path, path.map((_, k) => 0.021 - 0.0014 * k), 4);
};

/** Des coussins de mousse qui luisent, leurs graines au bout d'un fil. */
const moss: Draw = (b) => {
  const beds: ReadonlyArray<readonly [number, number, number, number, string]> = [[-0.045, -0.03, 0.092, 0.092, '#23b58c'], [0.07, -0.01, 0.072, 0.07, '#4bdc9a'], [0, 0.085, 0.07, 0.056, '#1fa39a'], [-0.115, 0.055, 0.046, 0.038, '#66e8a4'], [0.075, -0.1, 0.05, 0.042, '#1fa39a']];
  for (const [x, z, r, h, color] of beds) b.use(color, { vary: 0.04, snow: 0, glow: INNER }).move(x, 0, z, () => b.lathe([[r * 0.92, -0.035], [r, h * 0.3], [r * 0.66, h * 0.82], [0, h]], 9, { rough: 0.05, spin: b.random() }));
  for (const [x, y, z, a, long] of [[-0.06, 0.085, -0.04, 4, 0.062], [-0.03, 0.088, -0.015, 0.7, 0.074], [-0.07, 0.08, 0, 5.3, 0.052], [0.075, 0.062, 0, 1.5, 0.062], [0.055, 0.06, -0.03, 3, 0.048], [0.01, 0.05, 0.09, 0.3, 0.056]]) {
    const [foot, dir] = [[x, y - 0.014, z] as Vec3, unit(polar(a, 0.3, 1))];
    b.use('#8ff0c0', { vary: 0.03, snow: 0, sway: 0.01 });
    spike(b, foot, dir, long * 1.5, 0.0075, 3);
    b.use('#f2ffd8', { vary: 0, snow: 0, glow: INNER, sway: 0.01 });
    spike(b, along(foot, dir, long - 0.014), dir, 0.034, 0.0165, 5, 0.45);
  }
};

/** Une fougère bleu-vert : sous chaque fronde sombre, une autre plus large, qui luit et déborde. */
const fern = (): MeshData => {
  const b = new Builder(1624);
  const n = 6;
  const frond = (yaw: number, reach: number, high: number, wide: number, leaf: string): void => {
    const spine = (t: number): Vec3 => [0, high * Math.sin(Math.min(1.1, t) * 2.05) - 0.02 * (1 - t), 0.012 + reach * t];
    b.turn(yaw, () => {
      for (let k = 0; k < n; k++) {
        const [p, q, front] = [spine((k + 0.2) / n), spine((k + 1.2) / n), spine((k + 1.45) / n)];
        for (const s of [-1, 1]) {
          const w = s * wide * [0.55, 0.9, 1, 0.9, 0.68, 0.4][k];
          const [tip, near]: Vec3[] = [[w, front[1] - 0.008, front[2]], [w * 0.68, lerp(q[1], front[1], 0.4) - 0.001, lerp(p[2], front[2], 0.78)]];
          const turned = (t: Vec3[]): Vec3[] => (s > 0 ? t.reverse() : t);
          b.use(leaf, { vary: 0.05, snow: 0.8, sway: 0.02 }).face(turned([along(p, [0, 1, 0], 0.004), near, along(q, [0, 1, 0], 0.004)]));
          const lit = turned([p, tip, q]);
          b.use('#74f0d0', { vary: 0, snow: 0, glow: INNER, sway: 0.02 }).face(lit).face([...lit].reverse());
        }
      }
    });
  };
  for (let k = 0; k < 7; k++) frond((k / 7) * TAU + b.random() * 0.15, 0.15 + b.random() * 0.015, 0.105 + (k % 2) * 0.04, 0.052, k % 2 ? '#17707e' : '#1f8c8a');
  // Trois crosses encore enroulées, au cœur.
  for (let k = 0; k < 3; k++) {
    b.turn((k / 3) * TAU + 0.15, () => {
      const curl = [2.6, 1.1, -0.4, -1.9, -3.4].map((a, i): Vec3 => { const r = 0.024 - i * 0.0036; return [0, 0.118 + k * 0.02 + Math.sin(a) * r, 0.044 + Math.cos(a) * r]; });
      b.use('#38b8a4', { vary: 0.03, snow: 0.2, sway: 0.02 }).tube([[0, -0.03, 0.004], [0, 0.07, 0.012], ...curl], [0.008, 0.008, 0.009, 0.0095, 0.009, 0.008, 0.007], 3);
      b.use('#b8ffe6', { vary: 0, snow: 0, glow: INNER, sway: 0.02 }).move(...curl[4], () => b.ball(0.013, 0.013, 0.013, { detail: 0 }));
    });
  }
  const m = b.build(0.3);
  // Une seule masse douce plutôt que cent facettes.
  for (let k = 0; k < m.pos.length / 3; k++) {
    const down = m.nrm[k * 4 + 1] < 0 ? -1 : 1;
    const nrm = unit([m.pos[k * 3] * 3, down, m.pos[k * 3 + 2] * 3]);
    for (let a = 0; a < 3; a++) m.nrm[k * 4 + a] = Math.round(nrm[a] * 127);
  }
  return m;
};

// ------------------------------------------------------------ uranium

/** Un coup de scie : on garde ce qui est en deçà de `d` le long de `n`. */
type Cut = readonly [n: Vec3, d: number];

/** Les faces du bloc que laissent tous ces coups de scie. */
function carve(cuts: readonly Cut[]): Array<{ n: Vec3; ring: Vec3[] }> {
  const seen: Vec3[] = [];
  // Deux coins presque confondus n'en font qu'un : pas d'éclats invisibles.
  const snap = (p: Vec3): Vec3 => {
    const known = seen.find((q) => Math.hypot(...sub(p, q)) < 0.006);
    if (!known) seen.push(p);
    return known ?? p;
  };
  return cuts.flatMap(([n, d], cut) => {
    const u = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
    const v = cross(n, u);
    let ring = ([[-9, -9], [9, -9], [9, 9], [-9, 9]] as const).map(([a, b]) => along(along(along([0, 0, 0], n, d), u, a), v, b));
    cuts.forEach(([m, e], j) => {
      if (j === cut) return;
      ring = ring.flatMap((p, k) => {
        const q = ring[(k + 1) % ring.length];
        const [a, b] = [dot(p, m) - e, dot(q, m) - e];
        const out = a <= 0 ? [p] : [];
        return a > 0 !== b > 0 ? [...out, along(p, sub(q, p), a / (a - b))] : out;
      });
    });
    const clean = ring.map(snap).filter((p, k, all) => p !== all[(k + 1) % all.length]);
    return clean.length > 2 ? [{ n, ring: clean }] : [];
  });
}

const URANIUM = '#8fd81f';

/** Un dé d'uranium, trapu, à pans inégaux, comme au gisement ; `rim` : la largeur de ses arêtes claires. */
function nugget(b: Builder, r: number, h: number, rim: number, sides = 5): void {
  const cuts: Cut[] = [[[0, -1, 0], 0]];
  const spin = b.random() * 6;
  for (let k = 0; k < sides; k++) {
    const a = spin + ((k + (b.random() - 0.5) * 0.5) / sides) * TAU;
    cuts.push([unit(polar(a, 1, -0.06)), r * (0.85 + b.random() * 0.25)]);
  }
  for (let k = 0; k < 3; k++) {
    const n = unit(polar(spin + 0.4 + k * 2.1 + (b.random() - 0.5) * 0.7, 1, 2.4 * (0.8 + b.random() * 0.5)));
    cuts.push([n, n[1] * h * (1 + b.random() * 0.05)]);
  }
  b.use(URANIUM, { snow: 0, glow: INNER });
  for (const { n, ring } of carve(cuts)) {
    // Le dessous ne se verra jamais.
    if (n[1] < -0.95) continue;
    const tone = times(URANIUM, (0.86 + b.random() * 0.26) * (0.95 + 0.07 * n[1]));
    if (far()) {
      b.face(ring, 1, tone);
      continue;
    }
    // La face rentrée, un rien au-dessus de l'arête qui l'entoure.
    const heart = middle(ring);
    b.face(ring, 1, times(mix(URANIUM, '#fbffd0', 0.55), 1.04));
    b.face(ring.map((p) => { const d = sub(p, heart); return along(along(heart, d, 1 - rim / Math.max(rim * 2.5, Math.hypot(...d))), n, 0.002); }), 1, tone);
  }
}

/** Le creux des pierres est plus sombre, comme dans la géode. */
const deep = (m: MeshData, low: number, top: number): MeshData => wash(m, ([, y], c, glow) => (glow ? blend(times('#4f8a12', 1), c, 0.4 + 0.6 * smoothstep(low, top, y)) : c));

/** Le berceau : une gouttière d'émail crème, bordée d'acier, entre deux chevalets. */
function cradle(b: Builder, long: number, r: number, n: number): void {
  const [thick, lift] = [r * 0.11, r * 0.3];
  const at = (k: number, q: number, x: number): Vec3 => { const a = lerp(-1.3, 1.3, k / n); return [x, lift + r - Math.cos(a) * q, Math.sin(a) * q]; };
  const x = long / 2;
  for (let k = 0; k < n; k++) {
    b.use('#fbf1dd', { vary: 0.01, snow: 0.6 }).face([at(k, r, x), at(k + 1, r, x), at(k + 1, r, -x), at(k, r, -x)]);
    b.use('#cfc4b0', { vary: 0.01, snow: 0.3 }).face([at(k, r - thick, -x), at(k + 1, r - thick, -x), at(k + 1, r - thick, x), at(k, r - thick, x)]);
    b.use('#7f9bb5', { vary: 0.01, snow: 0.4 });
    b.face([at(k + 1, r, x), at(k, r, x), at(k, r - thick, x), at(k + 1, r - thick, x)]).face([at(k, r, -x), at(k + 1, r, -x), at(k + 1, r - thick, -x), at(k, r - thick, -x)]);
  }
  for (const s of [-1, 1]) {
    const lip = at(s < 0 ? 0 : n, r - thick / 2, 0);
    b.use('#7f9bb5', { vary: 0.01, snow: 0.4 }).move(0, lip[1], lip[2], () => b.box(long + 0.006, r * 0.14, r * 0.17, { bevel: 0, middle: true }));
    b.use('#5f7890', { vary: 0.01, snow: 0.4 }).move(s * long * 0.31, 0, 0, () => b.box(long * 0.13, r * 0.62, r * 1.5, { bevel: 0.008, taper: 1, taperZ: 0.8 }));
  }
}

const uraniumPile = (): MeshData => {
  const b = new Builder(1651);
  // Le studio photographie de trois quarts.
  b.turn(-0.62, () => {
    cradle(b, 0.36, 0.15, 8);
    for (const [x, y, z, r, h, to, lean] of [[-0.035, 0.09, -0.02, 0.092, 0.26, -0.6, 0.1], [0.105, 0.1, 0.01, 0.068, 0.175, 1.4, 0.32], [-0.13, 0.1, 0.02, 0.058, 0.15, -1.5, 0.35], [0.03, 0.1, 0.075, 0.056, 0.14, 0.3, 0.4]]) {
      b.move(x, y, z, () => b.turn(to, () => b.pitch(lean, () => nugget(b, r, h, 0.011))));
    }
  });
  return deep(b.build(0.3), 0.1, 0.27);
};

const uraniumLoad = (): MeshData => {
  const b = new Builder(1652);
  cradle(b, 0.28, 0.11, 6);
  for (const [x, y, z, r, h, to, lean] of [[-0.03, 0.06, -0.01, 0.068, 0.19, -0.6, 0.1], [0.078, 0.07, 0.01, 0.052, 0.135, 1.4, 0.32], [-0.1, 0.07, 0.01, 0.042, 0.11, -1.5, 0.35]]) {
    b.move(x, y, z, () => b.turn(to, () => b.pitch(lean, () => nugget(b, r, h, 0.009))));
  }
  return deep(b.build(0.3), 0.06, 0.2);
};

export const SOIL: Record<string, () => MeshData> = {
  tended0: () => made(1601, flowerbed),
  tended1: () => made(1602, hedge),
  tended2: () => made(1603, drywall),
  tended3: () => made(1604, orchardTree),
  tended4: () => made(1605, skep),
  tended5: () => made(1606, herbs),
  tended6: () => made(1608, lavender),
  tended7: () => made(1609, wheat, 0.3),
  sooted0: () => made(1610, charredStump),
  sooted1: () => made(1611, slag),
  sooted2: () => made(1612, deadBush, 0.35),
  sooted3: oilPool,
  sooted4: () => made(1614, ashHeap, 0.4),
  sooted5: () => made(1615, scrap),
  sooted6: leakyDrum,
  sooted7: () => made(1616, crackedEarth, 0.45),
  healed0: () => made(1621, cloche, 0.12),
  healed1: () => made(1622, mister, 0.2),
  healed2: () => made(1623, moss, 0.35),
  healed3: fern,
  'pile:uranium': uraniumPile,
  'carried:uranium': uraniumLoad,
};
