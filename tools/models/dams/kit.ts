import { CREAM, normal, over, pennon, rock, tuft, WHITE, type Spot } from '../buildings.ts';
import * as epochs from '../epochs.ts';
import { loft, oblong, type Flat } from '../epochs.ts';
import { clamp, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';
import { Rig } from '../rig.ts';
import { both, seq } from '../trade.ts';
import * as forest from '../ages/forest.ts';
import { rush } from '../ages/marsh.ts';
import * as mountain from '../ages/mountain.ts';
import * as volcano from '../ages/volcano.ts';
import { oyat, pebble, scallop } from '../ages/coast.ts';

/**
 * Les barrages : une idée par époque, que chaque terrain bâtit avec ce qu'il a. Un barrage se pose en travers d'un gué :
 * sa longueur suit x, d'une rive à l'autre, le lac est du côté de -z, son eau à y = 0, et le lit à sec du côté de +z,
 * tout en bas. On passe sur la crête, plate et vide, à y = 0,5 ; ce qui dépasse se tient de part et d'autre du chemin.
 *
 * La rivière ne fait qu'une tuile et quart de large : au-delà de `SHORE`, la rive monte, et ce qui est plus bas s'enterre.
 */

export type Land = 'meadow' | 'forest' | 'marsh' | 'mountain' | 'volcano' | 'coast';
export const LANDS: readonly Land[] = ['meadow', 'forest', 'marsh', 'mountain', 'volcano', 'coast'];
/** Un chantier (1, puis 2), ou un barrage fini (3). */
export type Step = 1 | 2 | 3;
export type Dam = (b: Builder, land: Land, step: Step) => void;

/** Où l'on marche : la hauteur, la demi-largeur du chemin, jusqu'où il est plat, et où sa rampe est tout en bas. Voir `dam.rs`. */
export const CREST = 0.5;
export const PATH = 0.215;
export const FLAT = 1.26;
export const TIP = 1.78;
const RAMP = 0.4;
export const SHORE = 0.62;
/** Le pied de tout, sous le lit. */
export const BED = -0.8;
/** On dessine d'autant plus haut, le temps de calculer l'ombre : sous zéro, tout serait dans le noir. */
const UP = 0.82;

export const tread = (x: number): number => { const s = clamp((Math.abs(x) - FLAT) / (TIP - FLAT), 0, 1); return CREST - RAMP * s * s * (3 - 2 * s); };

/** Un barrage qui se démonte, et ses deux chantiers d'un bloc. */
export const works = (seed: number, land: Land, draw: Dam): (() => Rig) => () => {
  const r = new Rig(seed, 0.55, UP);
  r.move(0, UP, 0, () => void draw(r, land, 3));
  return r;
};
export const site = (seed: number, land: Land, draw: Dam, step: Step): (() => MeshData) => () => {
  const b = new Builder(seed);
  b.move(0, UP, 0, () => draw(b, land, step));
  const m = b.build(0.55);
  for (let k = 1; k < m.pos.length; k += 3) m.pos[k] -= UP;
  return { ...m, top: m.top - UP };
};

// ------------------------------------------------------------ outils

/** Vrai pendant que l'on dessine la version vue de loin : `sketch` ne le dit pas, mais ses tubes ont moins de pans. */
export const afar = (): boolean => new Builder(0).tube([[0, 0, 0], [0, 1, 0]], 1, 10).build(0).idx.length < 60;
/**
 * Un détail qui ne se voit que de près. De loin on le dessine quand même, puis on l'efface : les dés tombent pareil, et
 * rien d'autre ne bouge ni ne change de couleur d'une version à l'autre. Aucune pièce mobile là-dedans. `really` : pour n'en
 * garder qu'un sur deux ou trois.
 */
export function fine(b: Builder, draw: () => void, really = true): void {
  const all = b as unknown as Record<'p' | 'n' | 'c' | 'm' | 'i', number[]>;
  const [p, n, c, m, i] = [all.p.length, all.n.length, all.c.length, all.m.length, all.i.length];
  draw();
  if (really && afar()) [all.p.length, all.n.length, all.c.length, all.m.length, all.i.length] = [p, n, c, m, i];
}

export const pick = <T>(b: Builder, all: readonly T[]): T => all[Math.floor(b.random() * all.length) % all.length];
export const any = (b: Builder, k: number): number => (b.random() - 0.5) * 2 * k;
/** Le même hasard de près et de loin, de -1 à 1 : pour la place des pièces mobiles, que les deux versions partagent. */
export const steady = (n: number): number => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
/** L'éclat d'un métal peint. Bleuté, il passerait pour une vitre et s'allumerait le soir (voir `thing.wesl`) : il reste mat. */
export const sheen = (color: string): 0 | 1 => { const n = parseInt(color.slice(1), 16); return Math.min((n >> 8) & 255, n & 255) - (n >> 16) > 18 ? 0 : 1; };
/** Une mesure de près, une autre de loin. */
export const few = <T>(near: T, far: T): T => (afar() ? far : near);
type Args<F extends (...a: never[]) => unknown> = Parameters<F>;
/** Les parements et les toits des maisons, en pièces plus grosses quand on les voit de loin. */
const grown = (n: number): number => few(n, Math.max(1, Math.ceil(n * 0.55)));
export const courses = (b: Builder, s: Spot, o: Args<typeof mountain.courses>[2]): void => mountain.courses(b, s, { ...o, rows: grown(o.rows), width: (o.width ?? 0.14) * few(1, 1.9) });
export const caps = (b: Builder, line: (u: number) => Vec3, o: NonNullable<Args<typeof mountain.caps>[2]>): void => mountain.caps(b, line, { ...o, width: (o.width ?? 0.15) * few(1, 2.2) });
export const lauzes = (b: Builder, s: Spot, o: Args<typeof mountain.lauzes>[2]): void => mountain.lauzes(b, s, { ...o, width: (o.width ?? 0.14) * few(1, 1.7) });
export const stones = (b: Builder, s: Spot, rows: number, wide: number, o: NonNullable<Args<typeof volcano.stones>[4]> = {}): void => volcano.stones(b, s, grown(rows), wide * few(1, 1.9), o);
export const tiles = (b: Builder, s: Spot, o: Args<typeof epochs.tiles>[2]): void => epochs.tiles(b, s, { ...o, wide: o.wide * few(1, 1.7) });
export const scales = (b: Builder, s: Spot, o: Args<typeof forest.scales>[2]): void => { if (afar()) epochs.tiles(b, s, { ...o, wide: o.wide * 1.7, tip: 0.6 }); else forest.scales(b, s, o); };
export const bricksOn = (b: Builder, s: Spot, rows: number, n: number, tones: readonly string[], share: number): void => fine(b, () => epochs.bricksOn(b, s, rows, n, tones, share));
/** Une boîte par ses bords. */
export function block(b: Builder, [x0, x1]: Flat, [y0, y1]: Flat, [z0, z1]: Flat, bevel = 0): void {
  b.move((x0 + x1) / 2, y0, (z0 + z1) / 2, () => b.box(x1 - x0, y1 - y0, z1 - z0, { bevel }));
}
/** Une surface en carreaux, `nu` par `nv`. */
export function skin(b: Builder, s: Spot, nu: number, nv: number, paint: (i: number, j: number) => void, light = 1): void {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { paint(i, j); b.face([s(i / nu, j / nv), s((i + 1) / nu, j / nv), s((i + 1) / nu, (j + 1) / nv), s(i / nu, (j + 1) / nv)], light); }
}
/** Un mur droit, en `z`. */
export const face = (x0: number, x1: number, y0: number, y1: number, z: number): Spot => (u, v) => [lerp(x0, x1, u), lerp(y0, y1, v), z];
/** La face aval, de `x0` à `x1` : en `z0` au pied (`y0`), en `z1` en haut (`y1`). Et la face amont, vue du lac. */
export const downstream = (x0: number, x1: number, [y0, z0]: Flat, [y1, z1]: Flat): Spot => (u, v) => [lerp(x0, x1, u), lerp(y0, y1, v), lerp(z0, z1, v)];
export const upstream = (x0: number, x1: number, [y0, z0]: Flat, [y1, z1]: Flat): Spot => (u, v) => [lerp(x1, x0, u), lerp(y0, y1, v), -lerp(z0, z1, v)];
/** La crête, vue de dessus : `u` suit x, `v` va de l'aval à l'amont. */
export const walkway = (x0: number, x1: number, z = PATH, lift = 0): Spot => (u, v) => { const x = lerp(x0, x1, u); return [x, tread(x) + lift, lerp(z, -z, v)]; };
/** Un bloc dont le devant et le dos suivent une pente : `front(y)` et `back(y)` disent où ils sont. */
export function wedge(b: Builder, [x0, x1]: Flat, [y0, y1]: Flat, front: (y: number) => number, back: (y: number) => number): void {
  const at = (x: number, y: number, f: boolean): Vec3 => [x, y, f ? front(y) : back(y)];
  const [a, c, d, e] = [at(x0, y0, true), at(x1, y0, true), at(x1, y1, true), at(x0, y1, true)];
  const [p, q, r, s] = [at(x0, y0, false), at(x1, y0, false), at(x1, y1, false), at(x0, y1, false)];
  b.face([a, c, d, e]).face([q, p, s, r]).face([c, q, r, d]).face([p, a, e, s]).face([e, d, r, s]).face([p, q, c, a]);
}
type Hole = readonly [x0: number, x1: number, sill: number, head: number];
/** Le cœur du barrage, plein, percé d'ouvertures de `x0` à `x1` entre `sill` et `head`. Il se devine entre les pierres. */
export function core(b: Builder, half: number, holes: readonly Hole[], o: { front?: (y: number) => number; back?: (y: number) => number; top?: number; foot?: number } = {}): void {
  const { front = () => 0.2, back = () => -0.2, top = CREST - 0.05, foot = BED } = o;
  let from = -half;
  const put = (x: Flat, y0: number, y1: number): void => { if (y1 - y0 > 1e-3 && x[1] - x[0] > 1e-3) wedge(b, x, [y0, y1], front, back); };
  for (const [x0, x1, sill, head] of holes) {
    put([from, x0], foot, top);
    put([x0, x1], foot, Math.min(sill, top));
    put([x0, x1], head, top);
    from = x1;
  }
  put([from, half], foot, top);
}
/** Entre `a` et `c`, tenu aux deux bouts. */
export const slope = ([y0, z0]: Flat, [y1, z1]: Flat) => (y: number): number => lerp(z0, z1, clamp((y - y0) / (y1 - y0), -0.2, 1.2));
/** L'échafaudage d'un chantier, contre la face aval ou amont : des montants, des planches à deux hauteurs, une échelle. */
export function staging(b: Builder, x0: number, x1: number, z: number, y0: number, floors: readonly number[], pole: (from: Vec3, to: Vec3, r: number) => void, board: () => void): void {
  const n = Math.max(1, Math.round((x1 - x0) / 0.36));
  const deep = Math.sign(z) * 0.12;
  const high = Math.max(...floors) + 0.17;
  for (let k = 0; k <= n; k++) for (const d of [0, deep]) { const x = lerp(x0, x1, k / n) + any(b, 0.012); pole([x, y0, z + d], [x + any(b, 0.01), high + any(b, 0.04), z + d], 0.014); }
  for (const y of floors) {
    for (const d of [-0.02, deep + 0.02 * Math.sign(z)]) pole([x0 - 0.06, y - 0.02, z + d], [x1 + 0.06, y - 0.015, z + d], 0.011);
    for (let k = 0; k < 3; k++) { board(); b.move((x0 + x1) / 2 + any(b, 0.03), y, z + deep * (0.12 + k * 0.38), () => b.box(x1 - x0 + 0.1, 0.016, 0.044, { bevel: 0 })); }
  }
  for (let k = 0; k < n; k++) pole([lerp(x0, x1, k / n), y0 + 0.05, z + deep], [lerp(x0, x1, (k + 1) / n), high - 0.1, z + deep], 0.009);
}
/** Le cordeau tendu sur l'assise d'un chantier, d'un piquet à l'autre, et les pierres qu'on y a déjà posées. */
export function cordeau(b: Builder, y: number, spans: ReadonlyArray<readonly [number, number]>, tones: readonly string[]): void {
  for (const [x0, x1] of spans) {
    const n = Math.max(1, Math.round((x1 - x0) / 0.24));
    for (const z of [-0.26, 0.29]) {
      const line = seq(n).map((f): Vec3 => [lerp(x0, x1, f), y + 0.12 + any(b, 0.015), z]);
      b.use('#a87c50', { vary: 0.06, snow: 0.4 });
      for (const [x, h] of line) b.tube([[x, y - 0.06, z], [x + any(b, 0.01), h + 0.025, z]], 0.012, 4);
      b.use('#e6d3a0', { vary: 0.02, snow: 0.2 }).tube(line, 0.0055, 3);
    }
    for (let k = 0; k < n * 2; k++) b.use(pick(b, tones), { vary: 0.06, snow: 0.8 }).move(lerp(x0, x1, (k + 0.5) / (n * 2)), y - 0.012, (k % 3 - 1) * 0.13 + any(b, 0.03), () => b.turn(any(b, 0.6), () => b.box(0.08 + b.random() * 0.05, 0.035 + b.random() * 0.035, 0.07 + b.random() * 0.04, { bevel: 0.008 })));
  }
}
/** La grue d'un chantier : un mât haubané, sa flèche, sa corde, et ce qu'elle porte, dessiné sous le crochet. */
export function derrick(b: Builder, [x, y, z]: Vec3, high: number, reach: number, pole: (from: Vec3, to: Vec3, r: number) => void, rope: () => void, load?: () => void): void {
  const tip: Vec3 = [x + reach, y + high * 0.96, z];
  pole([x, y - 0.1, z], [x, y + high, z], 0.024);
  pole([x, y + high * 0.42, z], tip, 0.019);
  for (const [dx, dz] of [[-0.16, 0.1], [-0.16, -0.1], [0.14, 0.12]] as const) pole([x + dx, y - 0.06, z + dz], [x, y + high * 0.4, z], 0.013);
  const hook = y + high * 0.46;
  rope();
  b.tube([[x, y + high, z], tip, [tip[0], hook, z]], 0.007, 3);
  b.move(tip[0], hook, z, () => load?.());
}
/** Des pièces de bois couchées les unes sur les autres, sur n'importe quelle surface. */
export function lapped(b: Builder, s: Spot, rows: number, tones: readonly string[], dark: string, thick = 0.022): void {
  for (let k = 0; k < rows; k++) {
    const [v0, v1] = [(k + 0.08) / rows, (k + 1) / rows];
    const cut = 0.35 + b.random() * 0.3;
    for (const [u0, u1] of [[0, cut], [cut + 0.006, 1]]) {
      b.use(pick(b, tones), { vary: 0.06, snow: 0.3 }).face([over(s, u0, v0, thick), over(s, u1, v0, thick), over(s, u1, v1, thick * 0.5), over(s, u0, v1, thick * 0.5)]);
      b.use(dark, { vary: 0.03, snow: 0 }).face([over(s, u0, v0, 0), over(s, u1, v0, 0), over(s, u1, v0, thick), over(s, u0, v0, thick)], 0.8);
    }
  }
}
/** Des planches en travers de la crête. */
export function planks(b: Builder, x0: number, x1: number, step: number, tones: readonly string[], o: { thick?: number; half?: number; rag?: number; round?: boolean } = {}): void {
  const { thick = 0.036, half = 0.25, rag = 0.022, round = false } = o;
  const n = Math.round((x1 - x0) / step);
  const w = (x1 - x0) / n;
  for (let k = 0; k < n; k++) {
    const x = x0 + (k + 0.5) * w;
    const slope = Math.atan2(tread(x + 0.02) - tread(x - 0.02), 0.04);
    b.use(tones[(k * 2 + (k % 5 ? 0 : 1)) % tones.length], { vary: 0.08, snow: 0.9 });
    b.move(x, tread(x) - (round ? 0.022 : thick) + b.random() * 0.005, any(b, rag * 0.5), () => b.roll(slope, () => {
      const long = half * 2 + any(b, rag);
      if (round) b.size(1, 0.62, 1, () => b.tube([[0, 0, -long / 2], [0, 0, long / 2]], w * 0.54, 6));
      else b.box(w * 0.92, thick, long, { bevel: 0 });
    }));
  }
}
/** Des fils, des câbles, des chaînes : de `a` à `c`, avec du mou. */
export const sagging = (a: Vec3, c: Vec3, sag: number, n = 6): Vec3[] => seq(n).map((f): Vec3 => [lerp(a[0], c[0], f), lerp(a[1], c[1], f) - sag * Math.sin(f * Math.PI), lerp(a[2], c[2], f)]);
/** Un garde-corps bas de chaque côté du chemin ; `gaps` : là où un ouvrage le remplace, d'un côté ou de l'autre. */
export function rails(b: Builder, o: { h?: number; z?: number; from?: number; to?: number; every?: number; post: (x: number, z: number, y: number) => void; rail: (path: readonly Vec3[], q: number) => void; heights?: readonly number[]; gaps?: ReadonlyArray<readonly [side: number, x0: number, x1: number]> }): void {
  const { h = 0.13, z = 0.25, from = -FLAT, to = FLAT, every = 0.21, post, rail, heights = [1], gaps = [] } = o;
  both((s) => {
    const cuts = gaps.filter((g) => g[0] === s).sort((a, c) => a[1] - c[1]);
    let x0 = from;
    for (const [, g0, g1] of [...cuts, [s, to, to] as const]) {
      const n = Math.max(1, Math.round((g0 - x0) / every));
      if (g0 - x0 > 0.06) {
        for (let k = 0; k <= n; k++) { const x = lerp(x0, g0, k / n); post(x, s * z, tread(x)); }
        for (const q of heights) rail([x0, g0].map((x): Vec3 => [x, tread(x) + h * q, s * z]), q);
      }
      x0 = g1;
    }
  });
}

// ------------------------------------------------------------- rives

interface Bank { path: string; side: readonly string[]; foot: string; rough: number }
const BANKS: Record<Land, Bank> = {
  meadow: { path: '#c9a873', side: ['#8fae50', '#9dba5c', '#82a148'], foot: '#a08a5c', rough: 0.02 },
  forest: { path: '#8d6b44', side: ['#5f8238', '#6d9040', '#547433'], foot: '#6b5234', rough: 0.026 },
  marsh: { path: '#8a7350', side: ['#7c8a45', '#6d7a3c', '#8a964e'], foot: '#5a4a33', rough: 0.018 },
  mountain: { path: '#b5ab9a', side: ['#a3a06a', '#a7a198', '#979188'], foot: '#8f877b', rough: 0.034 },
  volcano: { path: '#7a625a', side: ['#5f524e', '#6d5b55', '#574a48'], foot: '#463a3c', rough: 0.032 },
  coast: { path: '#eedcb0', side: ['#e4cd96', '#d9c08a', '#ecd8a6'], foot: '#c2a878', rough: 0.016 },
};
/** Ce qui pousse ou traîne au bord, sur chaque terrain. */
export function sprig(b: Builder, land: Land, [x, y, z]: Vec3, k: number, s = 1): void {
  if (land === 'meadow') {
    tuft(b, [x, y, z], 1.15 * s);
    if (k % 3 === 0) for (let q = 0; q < 3; q++) b.use(['#ffffff', '#f2c84b', '#e88ab0'][(k / 3 + q) % 3], { vary: 0.05, sway: 0.03, snow: 0.4 }).move(x + any(b, 0.05), y + 0.07 * s + b.random() * 0.03, z + any(b, 0.05), () => b.ball(0.013, 0.01, 0.013, { detail: 0 }));
  } else if (land === 'forest') { if (k % 3 === 2) rock(b, x, y, z, 0.05 * s, '#8b8b72'); else forest.fern(b, x, z, 0.95 * s, y - 0.01); }
  else if (land === 'marsh') b.move(0, y - 0.02, 0, () => rush(b, x, z, 0.8 * s, k % 2));
  else if (land === 'mountain') { if (k % 2) rock(b, x, y - 0.01, z, (0.055 + b.random() * 0.03) * s, pick(b, ['#a7a198', '#b6b0a6', '#979188'])); else { mountain.grass(b, [x, y, z], 1.4 * s); if (k % 4 === 0) mountain.drift(b, x + 0.05, y, z, 0.05); } }
  else if (land === 'volcano') { if (k % 3 === 0) b.move(0, y, 0, () => volcano.column(b, x, z, 0.09 + b.random() * 0.08, 0.04 * s, { from: -0.2 })); else rock(b, x, y - 0.01, z, (0.045 + b.random() * 0.03) * s, k % 2 ? '#a4553d' : '#5b5058'); }
  else if (k % 3 === 2) { pebble(b, x, y, z, 0.03 * s); scallop(b, x + 0.06, y, z, 0.03, k); } else oyat(b, [x, y - 0.01, z], 1.1 * s);
}
/**
 * La rive et l'ouvrage se rejoignent dans un talus de la terre du pays, que le chemin monte. `from` : là où il sort de
 * l'ouvrage. `wide` : ce que le talus déborde de chaque côté du chemin ; `skip` : où rien ne pousse, d'un côté ou de l'autre.
 */
export function banks(b: Builder, land: Land, o: { from?: number; path?: string | null; half?: number; skip?: (x: number, z: number) => boolean; sprigs?: number; top?: (x: number) => number } = {}): void {
  const { from = 0.98, path, half = PATH + 0.02, skip = () => false, sprigs = 5, top = tread } = o;
  const { path: usual, side, foot, rough } = BANKS[land];
  const n = few(8, 4);
  both((q) => {
    // En travers : du pied amont au pied aval. L'écart au chemin, et la chute sous lui.
    const cross = [[-0.3, 0.72], [-0.17, 0.3], [-0.055, 0.045], [0, 0]] as const;
    const line = [...cross.map(([out, fall]) => [-half + out, fall] as const), ...[...cross].reverse().map(([out, fall]) => [half - out, fall] as const)];
    const bumps = Array.from({ length: (n + 1) * line.length }, () => any(b, 1));
    const at = (i: number, j: number): Vec3 => {
      const f = i / n;
      const x = lerp(from, TIP, f);
      const [z, fall] = line[j];
      const j2 = bumps[i * line.length + j];
      const slack = fall ? rough : rough * 0.25;
      return [q * (x + (i % n && fall ? j2 * 0.03 : 0)), top(x) - fall * (1 - f * 0.25) + j2 * slack - (fall ? 0 : 0.004), z * (1 + (fall ? f * 0.18 : 0)) + (fall > 0.1 ? j2 * 0.02 : 0)];
    };
    const put = (pts: Vec3[]): void => void b.face(q > 0 ? pts : pts.reverse());
    for (let i = 0; i < n; i++) for (let j = 1; j < line.length; j++) {
      const flat = line[j - 1][1] === 0 && line[j][1] === 0;
      if (flat && path === null) continue;
      const steep = Math.max(line[j - 1][1], line[j][1]) > 0.5;
      b.use(flat ? (path ?? usual) : steep ? mix(foot, side[0], 0.35) : side[(i * 2 + j) % 3], { vary: 0.045, snow: 0.95 });
      const quad = [at(i, j - 1), at(i, j), at(i + 1, j), at(i + 1, j - 1)];
      if (steep) { put([quad[0], quad[1], quad[2]]); put([quad[0], quad[2], quad[3]]); } else put(quad);
    }
    // Le bout du talus, côté rivière.
    b.use(foot, { vary: 0.03, snow: 0.4 });
    put(line.map((_, j) => at(0, j)).reverse());
    for (let k = 0; k < sprigs; k++) both((s) => {
      const f = (k + 0.25 + b.random() * 0.5) / sprigs;
      const x = lerp(from + 0.06, TIP - 0.06, f);
      const out = 0.07 + b.random() * 0.1;
      const z = s * (half + out);
      const put = (): void => sprig(b, land, [q * x, top(x) - 0.02 - (out - 0.04) * 1.9, z], k + (s > 0 ? 1 : 0) + (q > 0 ? 3 : 0));
      if (skip(q * x, z)) return;
      fine(b, put, k !== 1);
    });
  });
}
/** Au pied de l'ouvrage, dans le lit : des blocs que l'eau a roulés. */
export function apron(b: Builder, tones: readonly string[], n: number, o: { z?: Flat; y?: Flat; r?: Flat; clear?: (x: number) => boolean } = {}): void {
  const { z = [0.36, 0.56], y = [-0.72, -0.34], r = [0.05, 0.09], clear = () => false } = o;
  for (let k = 0; k < n; k++) {
    const x = lerp(-0.86, 0.86, (k + 0.15 + b.random() * 0.7) / n);
    if (clear(x)) continue;
    const near = Math.abs(x) / 0.86;
    fine(b, () => rock(b, x, lerp(y[0], y[1], near ** 1.6), lerp(z[1], z[0], near * 0.6 + b.random() * 0.4), lerp(r[0], r[1], b.random()), pick(b, tones), 0), k % 2 > 0);
  }
}

// --------------------------------------------------------------- eau

export interface Water { deep: string; mid: string; pale: string; foam: string; glow?: 0 | 1 | 2 | 3 }
export const WATER: Record<Land, Water> = {
  meadow: { deep: '#4fa6c4', mid: '#84c8dc', pale: '#bfe6f0', foam: '#f4fcff' },
  forest: { deep: '#4a9fb0', mid: '#7fc2cc', pale: '#b8e2e4', foam: '#f2fbf8' },
  marsh: { deep: '#5f9a88', mid: '#8dbda6', pale: '#c0dcc8', foam: '#f4f8ea' },
  mountain: { deep: '#5bb3d8', mid: '#92d3ea', pale: '#cdeef8', foam: '#ffffff' },
  volcano: { deep: '#4a9aa4', mid: '#80c0c2', pale: '#b9dfd9', foam: '#fbf6ef' },
  coast: { deep: '#45a8b8', mid: '#7fcdd2', pale: '#bce8e6', foam: '#f8fffc' },
};
/**
 * L'eau qui sort d'une vanne : une langue qui se bombe au bord, puis se défait en mèches jusqu'au fond du lit.
 * `lip` : là où elle bascule, `wide` sa largeur, `thick` son épaisseur à la sortie, `reach` jusqu'où elle va.
 */
export function jet(b: Builder, land: Land, lip: Vec3, wide: number, o: { thick?: number; reach?: number; when?: number; drops?: number; back?: number; strands?: number; water?: Water } = {}): void {
  const { thick = 0.13, reach = 0.26, when = 0, drops = 4, back = 0.12, strands: most = Math.max(4, Math.round(wide / 0.052)), water = WATER[land] } = o;
  const { deep, mid, pale, foam, glow = 0 } = water;
  const strands = few(most, Math.max(2, Math.ceil(most / 2)));
  if (!(b instanceof Rig)) return;
  const fall = lip[1] - BED + 0.04;
  const skinOf = { vary: 0.05, snow: 0, sway: 0.012, glow };
  // Le profil d'une mèche : il part à plat de dedans, s'arrondit, et tombe droit.
  const run = (t: number, f: number): Flat => (t < 0 ? [t * back, 0] : [reach * f * (1 - (1 - t) ** 1.8), -fall * t ** 1.75]);
  const stops = few([-1, 0, 0.13, 0.28, 0.46, 0.68, 1], [-1, 0, 0.25, 0.6, 1]);
  b.joint('jet', lip, () => b.move(...lip, () => {
    const seams = Array.from({ length: strands + 1 }, (_, k) => (k / strands - 0.5) * wide + (k % strands ? any(b, 0.008) : 0));
    const own = Array.from({ length: strands }, (_, k) => 0.93 + (k % 2 ? 0.1 : 0) + any(b, 0.05));
    const spread = (t: number): number => 1 + Math.max(0, t) * 0.28;
    for (let k = 0; k < strands; k++) {
      const at = (t: number, x: number, up: number): Vec3 => { const [z, y] = run(t, own[k]); const n = clamp(t * 1.5, 0, 1); return [x * spread(t), y + up * (1 - n * 0.75), z + up * n * 0.8]; };
      const [x0, x1] = [seams[k], seams[k + 1]];
      // En amont, elle sort du lac sans marche.
      const lift = (t: number): number => (thick / 2) * (1 + (k % 2 ? 0.22 : 0)) * (t < 0 ? 0.62 : 1 - 0.35 * t);
      for (let i = 1; i < stops.length; i++) {
        const [t0, t1] = [stops[i - 1], stops[i]];
        const f = i / (stops.length - 1);
        const tone = mix(mix(k % 2 ? mid : deep, pale, clamp(f * 1.1 - 0.15, 0, 1)), foam, clamp(f * 1.6 - 0.75 + (k % 3 === 0 ? 0.12 : 0), 0, 0.92));
        b.use(tone, skinOf);
        b.face([at(t1, x0, lift(t1)), at(t1, x1, lift(t1)), at(t0, x1, lift(t0)), at(t0, x0, lift(t0))]);
        if (i > 1) b.use(mix(tone, deep, 0.35), skinOf).face([at(t0, x0, -lift(t0)), at(t0, x1, -lift(t0)), at(t1, x1, -lift(t1)), at(t1, x0, -lift(t1))], 0.9);
        // Les bords de la nappe, et ceux d'une mèche qui dépasse de sa voisine.
        for (const s of [0, 1]) if (k % 2 || (s ? k === strands - 1 : k === 0)) {
          const x = s ? x1 : x0;
          const quad = [at(t0, x, -lift(t0)), at(t1, x, -lift(t1)), at(t1, x, lift(t1)), at(t0, x, lift(t0))];
          b.use(mix(tone, foam, 0.25), skinOf).face(s ? quad : quad.reverse());
        }
      }
    }
  }), wide, when);
  for (let k = 0; k < drops; k++) {
    const n = k * 7 + Math.round(lip[0] * 100);
    const x = lip[0] + ((k + 0.5) / drops - 0.5) * wide * 1.05 + steady(n) * 0.02;
    const r = 0.017 + b.random() * 0.014;
    b.joint('drop', [x, lip[1] + thick * 0.45, lip[2]], () => void b.use(k % 2 ? foam : pale, { vary: 0.03, snow: 0, glow }).move(x, lip[1] + thick * 0.45, lip[2], () => b.ball(r, r * 0.8, r * 1.1, { detail: 0 })), reach * (1.25 + steady(n + 3) * 0.2), (k * 0.382 + when) % 1);
  }
  // Le bouillon, là où elle touche.
  const pool: Vec3 = [lip[0], 0, lip[2] + reach * 1.05];
  const round = wide * 0.5 + 0.1;
  b.joint('boil', pool, () => b.move(...pool, () => {
    b.use(pale, { vary: 0.03, snow: 0, glow }).size(1, 1, 0.55, () => b.lathe([[round, -0.012], [round * 0.78, 0.02], [0, 0.03]], few(9, 7), { smooth: false, rough: 0.14 }));
    const n = few(4, 3) + Math.round(wide * few(13, 5));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + any(b, 0.2);
      const r = 0.032 + b.random() * 0.03;
      b.use(k % 3 ? foam : pale, { vary: 0.03, snow: 0, glow }).move(Math.sin(a) * round * (0.6 + b.random() * 0.28), 0.012, Math.cos(a) * round * 0.43 + 0.01, () => b.ball(r, r * 0.72, r, { detail: 0 }));
    }
  }), wide, when);
}
/** Un filet d'eau, de `from` à `to`, qui nourrit une roue. */
export function spill(b: Builder, land: Land, from: Vec3, to: Vec3, wide: number, water: Water = WATER[land], more: () => void = () => {}): void {
  if (!(b instanceof Rig)) return;
  b.joint('spill', from, () => {
    const line = seq(5).map((f): Vec3 => [lerp(from[0], to[0], 1 - (1 - f) ** 1.6), lerp(from[1], to[1], f ** 1.7), lerp(from[2], to[2], f)]);
    for (const [k, color] of [water.mid, water.foam, water.pale].entries()) b.use(color, { vary: 0.04, snow: 0, sway: 0.01, glow: water.glow ?? 0 }).tube(line.map(([x, y, z]): Vec3 => [x, y, z + (k - 1) * wide * 0.32]), [wide * 0.2, wide * 0.2, wide * 0.17, wide * 0.15, wide * 0.13, wide * 0.1], 5);
    b.use(water.mid, { vary: 0.04, snow: 0, glow: water.glow ?? 0 });
    more();
  });
}

// ------------------------------------------------------- ouvertures

export interface Portal { x: number; half: number; r: number; sill: number; spring: number; top: number; foot?: number; z: number; back: number; deep?: number; paint: (part: 'front' | 'side' | 'in') => void; ring: readonly string[]; n?: number; w?: number; dark?: string }
/** La tête d'une voûte : un massif en avant du mur, percé d'une arche dont on voit l'épaisseur, le noir au fond. */
export function portal(b: Builder, o: Portal): void {
  const { x, half, r, sill, spring, top, foot = BED, z, back, deep = 0.16, paint, ring, n = 9, w = 0.05, dark = '#2b2723' } = o;
  const m = 8;
  const arc = (k: number): Vec3 => { const a = (k / m) * Math.PI; return [x + Math.cos(a) * r, spring + Math.sin(a) * r, z]; };
  const rim = (k: number): Vec3 => { const a = (k / m) * Math.PI; return [x + clamp(Math.cos(a) * 1.4, -1, 1) * half, spring + clamp(Math.sin(a) * 1.4, 0, 1) * (top - spring), z]; };
  const deepen = (p: Vec3): Vec3 => [p[0], p[1], p[2] - deep];
  paint('front');
  b.face([[x - half, foot, z], [x + half, foot, z], [x + half, sill, z], [x - half, sill, z]]);
  for (const [p, q] of [[x - half, x - r], [x + r, x + half]]) b.face([[p, sill, z], [q, sill, z], [q, spring, z], [p, spring, z]]);
  for (let k = 0; k < m; k++) b.face([arc(k), rim(k), rim(k + 1), arc(k + 1)]);
  paint('side');
  b.face([[x + half, foot, z], [x + half, foot, back], [x + half, top, back], [x + half, top, z]]);
  b.face([[x - half, foot, back], [x - half, foot, z], [x - half, top, z], [x - half, top, back]]);
  b.face([[x - half, top, z], [x + half, top, z], [x + half, top, back], [x - half, top, back]]);
  paint('in');
  for (let k = 0; k < m; k++) b.face([arc(k), arc(k + 1), deepen(arc(k + 1)), deepen(arc(k))], 0.7);
  const [a, c, d, e]: Vec3[] = [[x - r, sill, z], [x + r, sill, z], [x + r, spring, z], [x - r, spring, z]];
  b.face([c, d, deepen(d), deepen(c)], 0.75).face([e, a, deepen(a), deepen(e)], 0.75).face([a, c, deepen(c), deepen(a)], 0.9);
  mountain.vaulted(b, x, sill, r, spring - sill, z, { n, w, deep: 0.03, colors: ring, inside: dark, back: -deep });
}
/** Une ouverture droite, sous un linteau : le noir au fond, et ses joues. */
export function recess(b: Builder, [x0, x1]: Flat, [y0, y1]: Flat, z: number, deep: number, paint: () => void, dark = '#2b2723'): void {
  const [a, c, d, e]: Vec3[] = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  const back = (p: Vec3): Vec3 => [p[0], p[1], p[2] - deep];
  paint();
  b.face([c, d, back(d), back(c)], 0.75).face([e, a, back(a), back(e)], 0.75).face([a, c, back(c), back(a)], 0.9).face([d, e, back(e), back(d)], 0.6);
  b.use(dark, { vary: 0, snow: 0 }).face([a, c, d, e].map(back));
}

// --------------------------------------------------------- signes


/** Un fanion au joueur sur sa hampe. */
export const flagpole = (b: Builder, p: Vec3, h: number, r = 0.012, long = 0.26): void => pennon(b, p, h, r, long);
export const own = (b: Builder, k = 0): void => void b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02, snow: 0.6 });
/** Une dalle au bord doux, posée en `y`. */
export function slab(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.02): void {
  b.move(x, y, z, () => loft(b, oblong(w, d, r, 1), [[-0.008, 0], [0, 0.008], [0, h - 0.008], [-0.008, h]]));
}
/** Ce qui dépasse d'une surface : un point et son dehors. */
export const out = (s: Spot, u: number, v: number, lift = 0): { p: Vec3; n: Vec3 } => ({ p: over(s, u, v, lift), n: normal(s, u, v) });
export const toward = (a: Vec3, c: Vec3): Vec3 => unit(sub(c, a));
