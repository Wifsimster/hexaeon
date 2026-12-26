import { AQUA, CERAMIC, HONEY } from '../epochs.ts';
import { blade, CREAM, far, round, STILL, TEAM } from '../folk.ts';
import { polar } from '../folk/riders.ts';
import { lerp, unit, type Vec3 } from '../lib/engine/math.ts';
import type { Builder, MeshData } from '../lib/engine/mesh.ts';

/**
 * Ce que les trois sortes de légendes ont en commun : le laurier et la fibule de vieil or, les étoffes portées longtemps, les
 * fourrures. Une parure compte trois pièces par époque : `hat` sur la tête, `worn` sur le buste, `flow` qui vole derrière,
 * accrochée en haut du dos.
 */

export type Paint = (b: Builder) => void;
export type Make = () => MeshData;
export const TAU = Math.PI * 2;
export const SIDES = [-1, 1] as const;
export const METAL = { vary: 0.03, snow: 0 } as const;
export const GLAZE = { vary: 0, snow: 0 } as const;

export const dyed = (b: Builder, shade = '#ffffff'): Builder => b.use(shade, TEAM);
/** Le vieil or, et ses arêtes que l'usage a polies. */
export const old: Paint = (b) => void b.use('#d29a2e', METAL);
export const worn: Paint = (b) => void b.use('#f7cf6a', METAL);
export const clay: Paint = (b) => void b.use(CERAMIC, GLAZE);
export const honey: Paint = (b) => void b.use(HONEY, GLAZE);
export const light: Paint = (b) => void b.use(AQUA, { ...GLAZE, glow: 3 });
export const crystal: Paint = (b) => void b.use('#93e8db', { ...GLAZE, vary: 0.09, glow: 3 });
export const beam: Paint = (b) => void b.use('#cffff6', { ...GLAZE, glow: 2 });

/** Une coiffe suit l'arrondi du crâne, penchée un peu en arrière. */
export const crown = (b: Builder, draw: () => void, lean = -0.2): Builder => b.move(0, 0.272, -0.014, () => b.pitch(lean, draw));

/** Deux rameaux de laurier qui se rejoignent presque au front : toutes les légendes le portent. */
export function laurel(b: Builder, r = 0.268, y = 0.0, leaves = 8): void {
  old(b);
  b.move(0, y, 0, () => b.lathe(far() ? [[r + 0.012, -0.004], [r + 0.02, 0.026]] : [[r - 0.012, -0.008], [r + 0.004, -0.004], [r + 0.004, 0.008], [r - 0.012, 0.012]], 18));
  const n = far() ? 4 : leaves;
  for (const s of SIDES) for (let k = 0; k < n; k++) {
    const a = s * lerp(2.95, 0.3, k / (n - 1));
    const big = (far() ? 1.45 : 1) * lerp(0.92, 1.16, k / (n - 1));
    b.turn(a, () => b.move(0, y + 0.002, r, () => b.roll(s * 1.0, () => b.pitch(0.3, () => {
      (k % 2 ? worn : old)(b);
      blade(b, [[-0.008, 0.007, 0.004], [0.034 * big, 0.0245 * big, 0.01], [0.086 * big, 0, 0]]);
    }))));
    if (!far()) b.turn(a - s * 0.13, () => b.move(0, y - 0.004, r + 0.003, () => b.roll(s * 1.95, () => b.pitch(0.35, () => {
      old(b);
      blade(b, [[0, 0.005, 0.003], [0.026, 0.017, 0.007], [0.062, 0, 0]]);
    }))));
  }
}

/** Une fibule ronde, tournée vers +z. */
export function clasp(b: Builder, r = 0.028): void {
  old(b);
  b.pitch(Math.PI / 2, () => b.lathe(far() ? [[r, 0], [0, r * 0.6]] : [[r, -0.006], [r * 1.02, 0.004], [r * 0.78, 0.009], [r * 0.7, 0.004], [r * 0.42, 0.006], [0, 0.014]], 11));
}

/** Une mèche de fourrure par `at`, qui dit où elle part et vers où elle se couche. */
export function fur(b: Builder, n: number, colors: readonly string[], long: number, wide: number, at: (k: number, f: number) => readonly [Vec3, Vec3, Vec3], sway = 0): void {
  const count = far() ? Math.ceil(n * 0.5) : n;
  for (let k = 0; k < count; k++) {
    const [from, way, up] = at(k, (k + 0.5) / count);
    b.use(colors[k % colors.length], { vary: 0.08, snow: 0.25, sway });
    b.blade(from, way, long * (0.85 + b.random() * 0.3), wide * (n / count), up);
  }
}
/** Un col de fourrure, couché sur les épaules. */
export function ruff(b: Builder, colors: readonly string[], r = 0.115, y = 0.245, long = 0.1, rows = 2, n = 16): void {
  for (let j = 0; j < rows; j++) {
    fur(b, n, colors, long, (TAU * (r + 0.03 * j)) / n * 1.9, (_, f) => {
      const a = (f + j * 0.5 / n) * TAU;
      return [polar(a, r + (rows - 1 - j) * 0.032, y - (rows - 1 - j) * 0.024), [Math.sin(a), -0.75, Math.cos(a)], [Math.sin(a), 1.1, Math.cos(a)]];
    });
  }
}

export interface Cut {
  /** Sa longueur, puis son rayon en haut et en bas, puis son ouverture de même, en radians de chaque côté du dos. */
  long: number;
  wide: readonly [number, number];
  open: readonly [number, number];
  cols?: number;
  rows?: number;
  /** La profondeur des plis en bas. */
  fold?: number;
  /** De combien le bord est déchiré. */
  torn?: number;
  sway?: number;
}
export type Spot = (i: number, v: number, lift?: number) => Vec3;
/**
 * Une cape portée longtemps, accrochée à l'origine, en haut du dos. `out` peint le dehors selon la hauteur (0 en haut) et le
 * pan, `under` la doublure. Rend de quoi y coudre autre chose : le pan, la hauteur, et de combien on s'en écarte.
 */
export function cloak(b: Builder, cut: Cut, out: (v: number, i: number) => void, under: Paint): Spot {
  const cols = far() ? Math.ceil((cut.cols ?? 12) / 2) : cut.cols ?? 12;
  const rows = far() ? 2 : cut.rows ?? 5;
  const fold = cut.fold ?? 0.02;
  const full = cut.cols ?? 12;
  const at: Spot = (i, v, lift = 0) => {
    const u = i / full;
    const a = (1 - 2 * u) * lerp(cut.open[0], cut.open[1], v ** 0.7);
    const crease = Math.abs(((i + 1) % 2) - 1) * 2 - 1;
    const r = lerp(cut.wide[0], cut.wide[1], v ** 0.85) + crease * fold * v + lift;
    // Le haut suit la pente des épaules.
    return [Math.sin(a) * r, 0.03 * (1 - v) * Math.cos(a) - cut.long * v, 0.1 - Math.cos(a) * r];
  };
  const step = full / cols;
  const both = (pts: Vec3[], v: number, i: number, shine: number): void => {
    out(v, i);
    b.face(pts, shine);
    under(b);
    b.face([...pts].reverse(), 0.78);
  };
  for (let i = 0; i < cols; i++) {
    const [p, q] = [i * step, (i + 1) * step];
    for (let j = 0; j < rows; j++) both([at(p, (j + 1) / rows), at(q, (j + 1) / rows), at(q, j / rows), at(p, j / rows)], (j + 0.5) / rows, i, i % 2 ? 1 : 0.93);
    if (!cut.torn) continue;
    // Des languettes inégales, qui se touchent en haut.
    const hang = cut.torn * (0.35 + b.random() * 0.9);
    const mid = p + step * (0.3 + b.random() * 0.4);
    const low = (k: number, by: number): Vec3 => { const [x, y, z] = at(k, 1); return [x, y - by, z - by * 0.2]; };
    both(far() ? [at(p, 1), low(mid, hang), at(q, 1)] : [at(p, 1), low(lerp(p, mid, 0.55), hang * 0.45), low(mid, hang), low(lerp(mid, q, 0.7), hang * 0.3), at(q, 1)], 1, i, i % 2 ? 1 : 0.93);
  }
  return at;
}
/** Une pièce cousue sur une cape, du pan `i0` au pan `i1`, à gros points. */
export function patch(b: Builder, at: Spot, [i0, i1]: readonly [number, number], [v0, v1]: readonly [number, number], paint: Paint, thread = CREAM): void {
  for (let i = i0; i < i1; i++) {
    paint(b);
    b.face([at(i, v1, 0.008), at(i + 1, v1, 0.008), at(i + 1, v0, 0.008), at(i, v0, 0.008)], i % 2 ? 1 : 0.94);
  }
  if (far()) return;
  b.use(thread, STILL);
  const stitch = (i: number, v: number, di: number, dv: number): void => {
    const e = 0.012;
    const f = e / 0.35;
    if (di) b.face([at(i - 0.16, v + 0.008, e), at(i + 0.16, v + 0.008, e), at(i + 0.16, v - 0.008, e), at(i - 0.16, v - 0.008, e)]);
    else b.face([at(i - 0.05, v + f * dv, e), at(i + 0.05, v + f * dv, e), at(i + 0.05, v - f * dv, e), at(i - 0.05, v - f * dv, e)]);
  };
  for (const v of [lerp(v0, v1, 0.2), lerp(v0, v1, 0.5), lerp(v0, v1, 0.8)]) for (const i of [i0 + 0.05, i1 - 0.05]) stitch(i, v, 1, 0);
  for (let i = i0; i < i1; i++) for (const f of [0.3, 0.7]) for (const v of [v0 + 0.015, v1 - 0.015]) stitch(i + f, v, 0, 1);
}
/** Un galon qui suit une cape à cette hauteur. */
export function lace(b: Builder, at: Spot, cols: number, v0: number, v1: number, paint: Paint, lift = 0.005): void {
  const n = far() ? Math.ceil(cols / 2) : cols;
  for (let k = 0; k < n; k++) {
    const [p, q] = [(k / n) * cols, ((k + 1) / n) * cols];
    paint(b);
    b.face([at(p, v1, lift), at(q, v1, lift), at(q, v0, lift), at(p, v0, lift)], k % 2 ? 1 : 0.94);
  }
}

/** Un ruban qui suit `path`, large de `wide`, sa largeur couchée le long de `flat`. Il se voit des deux côtés. */
export function ribbon(b: Builder, path: readonly Vec3[], wide: number | ((f: number) => number), flat: Vec3 | ((f: number) => Vec3), paint: (k: number, f: number) => void): Vec3[][] {
  const n = path.length - 1;
  const edge = path.map((p, k): Vec3[] => {
    const w = typeof wide === 'number' ? wide : wide(k / n);
    const side = unit(typeof flat === 'function' ? flat(k / n) : flat);
    return [-1, 1].map((s): Vec3 => [p[0] + side[0] * w * s, p[1] + side[1] * w * s, p[2] + side[2] * w * s]);
  });
  for (let k = 0; k < n; k++) {
    paint(k, (k + 0.5) / n);
    const quad = [edge[k][0], edge[k][1], edge[k + 1][1], edge[k + 1][0]];
    b.face(quad, k % 2 ? 1 : 0.94).face([...quad].reverse(), k % 2 ? 0.86 : 0.8);
  }
  return edge;
}

/** Des crocs enfilés sur un cordon, d'une épaule à l'autre. */
export function fangs(b: Builder, n: number, drop: number, z: number, big = 1, tooth = '#f7ecd2', cord = '#4b3222'): void {
  const at = (f: number): Vec3 => { const a = (f - 0.5) * 2.5; return [Math.sin(a) * 0.118, 0.232 - Math.cos(a * 0.72) ** 2 * drop, 0.02 + Math.cos(a * 0.8) * z]; };
  b.use(cord, STILL).tube(Array.from({ length: far() ? 5 : 11 }, (_, k) => at(k / (far() ? 4 : 10))), 0.0062, 4);
  const m = far() ? Math.ceil(n / 2) : n;
  for (let k = 0; k < m; k++) {
    const f = (k + 0.5) / m;
    const long = big * (far() ? 1.4 : 1) * (0.034 + 0.026 * Math.sin(f * Math.PI));
    b.use(tooth, { vary: 0.05, snow: 0 }).move(...at(f), () => b.roll((f - 0.5) * 0.9, () => b.pitch(-0.35, () => blade(b, [[-long, 0, 0], [-long * 0.45, 0.0095 * big, 0.007], [0.004, 0.011 * big, 0.008]]))));
  }
}
/** Une plume dressée le long de y, vue des deux côtés. */
export function plume(b: Builder, tall: number, wide: number, body: Paint, tip: Paint): void {
  body(b);
  blade(b, [[0, 0.007, 0.005], [tall * 0.34, wide, 0.009], [tall * 0.72, wide * 0.94, 0.007]]);
  tip(b);
  blade(b, [[tall * 0.72, wide * 0.94, 0.007], [tall * 0.86, wide * 0.62, 0.005], [tall, 0, 0]]);
  if (!far()) b.use(CREAM, STILL).tube([[0, -0.02, 0], [0, tall * 0.8, 0]], [0.0085, 0.003], 4);
}
/** Autour de l'axe y, une rangée de choses. */
export const ringed = (b: Builder, n: number, r: number, y: number, draw: (k: number) => void, from = 0, to = TAU): void =>
  round(n, (a, k) => b.move(...polar(a, r, y), () => b.turn(a, () => draw(k))), from, to);
