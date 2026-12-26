import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { clamp, cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix } from '../lib/engine/mesh.ts';
import { along, antlers, basket, cloth, CREAM, cream, crown, facing, firepit, ground, hanging, HEARTH_FIRE, jar, over, pennon, pole, rock, ROPE, size, TAU, team, WHITE, ladder, type Spot } from '../buildings.ts';
import {
  AMBER, AQUA, arch, awning, bar, BRONZE, bronzeShield, box, CHROME, clock, coping, DARK, disc, blocks, gaslight, GLASS, GOLD, graded, halo, hearthstone, IRON, LAMP, loft, MINT, MUSTARD, oblong, pans, PATINA, PLASTER, plate, plaza, recast, round, roundDoor, roundShield, sash, SEA, sheer, SHELLAC, shell, shrub,
  slopes, starburst, tiles, timber, walls, type Craft, type Flat,
} from '../epochs.ts';
import { arc, curtain } from './arms.ts';
import { landed, type Change } from './plans.ts';

/**
 * Le village de la forêt, du bronze (2) aux étoiles (6). Le lieu ne change pas : du bois à foison, de l'ombre, de la mousse, et des arbres
 * que l'on n'abat pas. On bâtit contre eux, autour d'eux, puis dans leurs branches, et à la fin on les fait pousser en forme de maison.
 * Bronze : poutres équarries croisées aux coins, bardeaux d'écorce, têtes de cerf. Moyen Âge : bois debout goudronné, toits en étages,
 * dragons. Industrie : bardage miel, dentelle de bois découpé, bardeaux verts. Atome : toits en A de séquoia, verre, passerelles.
 * Étoiles : troncs tressés, coupoles de feuilles, chapeaux qui luisent.
 */

// ------------------------------------------------------------- matières

export const TRUNK = { low: '#5a3d28', mid: '#76543a', high: '#8d6846' } as const;
export const MOSS = ['#5f7236', '#6d8a3a', '#809c43'] as const;
export const CUT = '#e2b981';
const HUMUS = '#8d6b44';
const LEAVES = { low: '#4c9440', high: '#8cc552' } as const;
/** Les poutres équarries du bronze, et leurs bardeaux d'écorce. */
export const HEWN = ['#a06f43', '#8c5f38', '#b27f50'] as const;
export const BARKED = ['#6b4a32', '#7b573b', '#5d402b'] as const;
/** Le pin goudronné des églises de bois debout. */
export const TAR = ['#5b4131', '#6a4c38', '#4e372a'] as const;
export const STAVE = ['#8f5f38', '#9d6b41', '#815430'] as const;
/** Le bardage miel de l'industrie, sa dentelle, ses bardeaux verts. */
const SIDING = '#d3a05c';
const LACE = '#f8edd4';
export const GREEN = ['#4a6b50', '#567a5b', '#3f5e46'] as const;
/** Le séquoia de l'atome. */
export const REDWOOD = ['#a5583a', '#96492e', '#b4664a'] as const;
export const CEDAR = ['#7a5a44', '#8a684f', '#6b4d3a'] as const;
/** Le bois vivant des étoiles, et ce qui luit dessous. */
export const ALIVE = ['#a27a52', '#916a45', '#b38a5f'] as const;
const LILAC = '#c9a6f5';

const pick = <T>(b: Builder, list: readonly T[]): T => list[Math.floor(b.random() * list.length)];
const wood = (b: Builder, tones: readonly string[], snow = 0.3): void => void b.use(pick(b, tones), { vary: 0.07, snow });

// --------------------------------------------------------------- arbres

type Lobe = readonly [x: number, y: number, z: number, r: number, squash?: number];

/** Un coussin de mousse. */
export const pad = (b: Builder, r: number, h = r * 0.42): void => void b.use(pick(b, MOSS), { vary: 0.07, snow: 1 }).lathe([[r, -0.006], [r * 0.8, h * 0.65], [0, h]], 6, { rough: 0.14 });
/** Un tronc vivant, cannelé, évasé sur ses racines ; la mousse au pied et d'un côté. */
export function bole(b: Builder, path: readonly Vec3[], r: readonly number[], o: { around?: number; roots?: number; moss?: number; free?: number; tone?: { low: string; mid: string } } = {}): void {
  const { around = 10, roots = 5, moss = 2, free = -1, tone: { low, mid } = TRUNK } = o;
  const at = (k: number, i: number, f = 1): Vec3 => {
    const a = (i / around) * TAU + k * 0.09;
    const q = r[k] * (i % 2 ? 1.1 : 0.92) * f;
    return [path[k][0] + Math.sin(a) * q, path[k][1], path[k][2] + Math.cos(a) * q];
  };
  for (let k = 1; k < path.length; k++) for (let i = 0; i < around; i++) {
    const tone = i % 2 ? mid : mix(low, mid, 0.45);
    b.use(path[k][1] < 0.3 ? mix(tone, MOSS[0], 0.3 + 0.25 * Math.cos((i / around) * TAU + 1.2)) : tone, { vary: 0.05, snow: 0.3 }).face([at(k - 1, i), at(k - 1, i + 1), at(k, i + 1), at(k, i)]);
  }
  for (let q = 0; q < moss; q++) {
    const k = 1 + Math.floor(b.random() ** 1.5 * (path.length - 2));
    const [i, f] = [Math.floor(around * (0.55 + b.random() * 0.45)), b.random()];
    for (const [di, df, big] of [[0, 0, 0.46], [1, 0.16, 0.36], [0, -0.3, 0.3]]) {
      const [lo, hi] = [at(k, i + di, 0.985), at(Math.min(k + 1, path.length - 1), i + di, 0.985)];
      const [p, up, a] = [along(lo, hi, f + df), sub(hi, lo), ((i + di) / around) * TAU + k * 0.09];
      if (size(up) > 1e-3) facing(b, p, [Math.cos(a), 0, -Math.sin(a)], [-up[0], -up[1], -up[2]], () => b.size(1, 1, 1.35, () => pad(b, r[k] * big, 0.014)));
    }
  }
  const [foot, w] = [path[0], r[1]];
  for (let k = 0; k < roots; k++) {
    const u = (k + 0.35 + b.random() * 0.3) / roots;
    if (free >= 0 && Math.abs(((u - free + 1.5) % 1) - 0.5) < 0.12) continue;
    const long = w * (1.62 + b.random() * 0.33);
    const p = (f: number, y: number): Vec3 => [foot[0] + Math.sin(u * TAU) * f, y, foot[2] + Math.cos(u * TAU) * f];
    b.use(mix(mid, MOSS[0], k % 2 ? 0.1 : 0.4), { vary: 0.06, snow: 0.5 }).tube([p(w * 0.55, w * 0.85), p(w * 1.25, w * 0.2), p(long, -0.05)], [w * 0.42, w * 0.3, w * 0.12], 5);
  }
}
const bough = (b: Builder, from: Vec3, to: Vec3, r: number, lift = 0.05, tone: string = TRUNK.mid): void => {
  const m = along(from, to, 0.55);
  b.use(tone, { vary: 0.05, snow: 0.8, sway: 0.01 }).tube([from, [m[0], m[1] - lift, m[2]], to], [r, r * 0.72, r * 0.35], 5);
};
/** Une ramure : un cœur sombre par boule, puis des feuilles, plus claires vers le ciel. Aucune ne passe `reach`, l'emprise. */
export function foliage(b: Builder, lobes: readonly Lobe[], count: number, o: { reach?: number; size?: number; low?: string; high?: string } = {}): void {
  const { reach = 0.72, size: long = 0.13, low: dark = LEAVES.low, high: pale = LEAVES.high } = o;
  const r = b.random;
  const sway = 0.07;
  const [low, high] = [Math.min(...lobes.map(([, y, , q, s = 1]) => y - q * s)), Math.max(...lobes.map(([, y, , q, s = 1]) => y + q * s))];
  const area = lobes.reduce((s, l) => s + l[3] ** 2, 0);
  const mid = [0, 1, 2].map((k) => lobes.reduce((s, l) => s + l[k]!, 0) / lobes.length);
  for (const [x, y, z, q, s = 1] of lobes) b.use(mix(dark, '#1d3a22', 0.22), { sway, vary: 0.03, snow: 0.6 }).move(x, y, z, () => b.ball(q * 0.88, q * 0.88 * s, q * 0.88, { detail: q < 0.17 ? 0 : 1, under: 0.62, flat: true, rough: 0.05 }));
  for (const [x, y, z, q, s = 1] of lobes) for (let k = Math.round((count * q * q) / area); k > 0; k--) {
    const up = 1 - 1.6 * r();
    const a = r() * TAU;
    const flat = Math.sqrt(1 - up * up);
    const d: Vec3 = [Math.cos(a) * flat, up, Math.sin(a) * flat];
    const p: Vec3 = [x + d[0] * q * 0.92, y + d[1] * q * s * 0.92, z + d[2] * q * 0.92];
    if (lobes.some(([u, v, w, e, f = 1]) => (u !== x || v !== y || w !== z) && ((p[0] - u) / e) ** 2 + ((p[1] - v) / (e * f)) ** 2 + ((p[2] - w) / e) ** 2 < 0.6)) continue;
    const whole = unit([p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]]);
    const h = (p[1] - low) / (high - low);
    b.use(mix(dark, pale, h), { sway, vary: 0.1, snow: 0.95 });
    const dir = unit([d[0] + whole[0] * 0.7, d[1] + whole[1] * 0.7 + 0.18, d[2] + whole[2] * 0.7]);
    let l = long * (0.75 + r() * 0.5);
    while (l > 0.04 && Math.hypot(p[0] + dir[0] * l, p[2] + dir[2] * l) > reach) l *= 0.9;
    b.leaf(p, dir, l, 0.62 + 0.4 * h + (r() - 0.5) * 0.14, sway * (0.85 + 0.3 * h));
  }
}
/** Un arbre entier : le tronc, trois branches, la ramure. `h` est la hauteur de la fourche, `r` le rayon de la ramure. */
function tree(b: Builder, x: number, z: number, h: number, r: number, o: { trunk?: number; count?: number; reach?: number; lean?: Flat; from?: number; roots?: number } = {}): void {
  const { trunk = 0.07, count = 150, reach = 0.72, lean = [0, 0], from = 0, roots = 5 } = o;
  const at = (y: number): Vec3 => { const f = (y / h) ** 1.5; return [x + lean[0] * f, y, z + lean[1] * f]; };
  const path = from ? [from, lerp(from, h, 0.5), h] : [-0.14, 0.03, 0.18, h * 0.55, h];
  bole(b, path.map((y): Vec3 => at(Math.max(0, y)).map((q, k) => (k === 1 ? y : q)) as unknown as Vec3), from ? [trunk * 1.05, trunk, trunk * 0.85] : [trunk * 1.75, trunk * 1.4, trunk * 1.08, trunk, trunk * 0.85], { roots: from ? 0 : roots, moss: from ? 0 : 1 });
  const [cx, , cz] = at(h);
  const lobes: Lobe[] = [[cx, h + r * 0.95, cz, r * 0.78, 0.85], [cx - r * 0.55, h + r * 0.42, cz + r * 0.1, r * 0.6, 0.85], [cx + r * 0.52, h + r * 0.5, cz - r * 0.08, r * 0.6, 0.85], [cx + r * 0.08, h + r * 0.36, cz + r * 0.42, r * 0.52, 0.85]];
  for (const [p, y, q] of lobes.slice(1)) bough(b, [cx, h - 0.05, cz], [p, y - 0.02, q], trunk * 0.5, 0.03);
  foliage(b, lobes, count, { reach, size: Math.max(0.075, r * 0.42) });
}
/** Les étages d'un sapin, de `y0` à `y1`, qui retombent. */
function pine(b: Builder, x: number, z: number, y0: number, y1: number, rad: number, tiers: number, trunk = 0): void {
  const r = b.random;
  if (trunk) bole(b, [[x, -0.14, z], [x, 0.03, z], [x, 0.2, z], [x, y0 + 0.1, z]], [trunk * 1.7, trunk * 1.4, trunk, trunk * 0.8], { roots: 4, moss: 1, around: 8 });
  b.move(x, 0, z, () => {
    for (let t = 0; t < tiers; t++) {
      const f = t / Math.max(1, tiers - 1);
      const y = lerp(y0, y1 - 0.2, f);
      const q = rad * (1 - f) ** 0.86 + 0.05;
      b.use('#2b5a3e', { sway: 0.02 + f * 0.05, vary: 0.03, snow: 0.5 }).move(0, y - 0.05, 0, () => b.lathe([[q * 0.72, 0], [q * 0.3, 0.13], [0, 0.25]], 7));
      const n = Math.round(6 + (1 - f) * 6);
      for (const row of [0, 1]) for (let k = 0; k < n; k++) {
        const a = ((k + row * 0.5) / n) * TAU + t * 0.7 + (r() - 0.5) * 0.15;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const from = q * (row ? 0.12 : 0.34);
        const long = q * (row ? 0.62 : 0.72) * (0.85 + r() * 0.3);
        b.use(mix('#3f8358', '#6bb377', f * 0.6 + row * 0.35), { vary: 0.09, snow: 1 });
        b.blade([c * from, y + (row ? 0.1 : 0.03), s * from], [c, row ? -0.16 : -0.42, s], long, 0.24 * (0.45 + q), [c * 0.62, 0.78, s * 0.62], 0.72 + f * 0.2 + row * 0.1 + (r() - 0.5) * 0.1, 0.02 + f * 0.05, long * 0.22);
      }
    }
  });
}

// ------------------------------------------------------------ sous-bois

export function fern(b: Builder, x: number, z: number, s = 1, y = -0.012): void {
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4 + x * 9;
    b.use(k % 2 ? '#5f9440' : '#7fb04e', { vary: 0.08, sway: 0.05, snow: 0.8 }).blade([x, y, z], [Math.cos(a), 0.8 - (k % 3) * 0.2, Math.sin(a)], (0.13 + b.random() * 0.04) * s, 0.045 * s, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.06, 0.035 * s);
  }
}
/** Un champignon rouge à pois, ou d'une autre teinte. */
export function cap(b: Builder, x: number, y: number, z: number, s = 1, hue = '#d8452f', spots = true): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#f3e8d4', { snow: 0.2 }).lathe([[0.014, -0.01], [0.012, 0.045]], 5);
    b.use(hue, { vary: 0.08, snow: 0.8 }).move(0, 0.036, 0, () => b.lathe([[0.012, 0], [0.042, 0.004], [0.034, 0.024], [0, 0.036]], 7));
    if (spots) for (let k = 0; k < 3; k++) b.use(CREAM, { snow: 0 }).move(Math.cos(k * 2.1) * 0.02, 0.066, Math.sin(k * 2.1) * 0.02, () => b.ball(0.0065, 0.004, 0.0065, { detail: 0 }));
  }));
}
/** Un champignon en tablette, sur l'écorce. */
export const shelf = (b: Builder, x: number, y: number, z: number, r = 0.045, hue = b.random() < 0.5 ? '#e6a54e' : '#f0d3a0', glow: 0 | 3 = 0): void => {
  b.use(hue, { vary: 0.07, snow: 0.9 }).move(x, y, z, () => b.lathe([[r * 0.4, -r * 0.35], [r, 0], [r * 0.85, r * 0.28], [0, r * 0.4]], 8));
  if (glow) b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(x, y - 0.004, z, () => b.lathe([[r * 0.35, -r * 0.4], [r * 0.93, -0.004]], 8));
};
/** Un point au sol : `u` en tours, 0 devant ; `at2` donne [x, y, z], `at3` seulement [x, z]. */
const at2 = (u: number, r: number, y = 0.02): [number, number, number] => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
const at3 = (u: number, r: number): [number, number] => [Math.sin(u * TAU) * r, Math.cos(u * TAU) * r];
/** Le sol du sous-bois : humus, taches de mousse, feuilles mortes, fougères et champignons au bord. `u` en tours, 0 devant. */
function glade(b: Builder, reach: (a: number) => number, o: { ferns?: readonly number[]; caps?: readonly number[]; soil?: string; moss?: number; litter?: number } = {}): void {
  const { ferns = [], caps = [], soil = HUMUS, moss = 6, litter = 12 } = o;
  ground(b, reach, 0, soil);
  const at = (u: number, f: number): readonly [number, number] => [Math.sin(u * TAU) * reach(u * TAU) * f, Math.cos(u * TAU) * reach(u * TAU) * f];
  for (let k = 0; k < moss; k++) { const [x, z] = at(k * 0.618 + 0.31, 0.76 + 0.1 * b.random()); b.use(pick(b, MOSS), { vary: 0.05, snow: 0.9 }).move(x, 0.012, z, () => b.lathe([[0.1, 0], [0.085, 0.018], [0, 0.026]], 7, { smooth: false, rough: 0.2, spin: k })); }
  for (let k = 0; k < litter; k++) {
    const [x, z] = at(k * 0.381, 0.55 + 0.4 * b.random());
    const a = b.random() * TAU;
    b.use(pick(b, ['#c98c3f', '#d9a544', '#b0652f', '#9db552']), { vary: 0.08, snow: 0.5 }).blade([x, 0.031, z], [Math.cos(a), 0.16, Math.sin(a)], 0.045, 0.026, [0, 1, 0]);
  }
  for (const u of ferns) { const [x, z] = at(u, 1 - 0.1 / reach(u * TAU)); fern(b, x, z, 0.75 + b.random() * 0.25); }
  for (const u of caps) { const [x, z] = at(u, 0.88); cap(b, x, 0.008, z, 1.1); cap(b, x + 0.04, 0.006, z - 0.03, 0.7); }
}
/** Des rondelles de tronc posées dans la terre : le chemin. */
function rounds(b: Builder, spots: ReadonlyArray<readonly [number, number, number]>, y = 0.012, cut = CUT, rind: string = TRUNK.mid): void {
  for (const [x, z, r] of spots) b.move(x, y, z, () => {
    const n = r > 0.078 ? 14 : 9;
    b.use(rind, { vary: 0.06, snow: 0.7 }).lathe([[r, -0.05], [r, 0.02], [r * 0.86, 0.024]], n, { smooth: false, rough: 0.05 });
    b.use(cut, { vary: 0.05, snow: 0.8 }).lathe([[r * 0.87, 0.0235], [0, 0.025]], n);
    b.use(mix(cut, '#9a6a3a', 0.4), { vary: 0.03, snow: 0.8 }).lathe([[r * 0.52, 0.0245], [r * 0.4, 0.026]], n);
  });
}

// ---------------------------------------------------------------- bois

/** Un rondin couché, ses deux bouts frais. */
export function log(b: Builder, from: Vec3, to: Vec3, r: number, color: string = pick(b, [TRUNK.mid, TRUNK.high, '#9f744a']), around = 6): void {
  b.use(color, { vary: 0.09, snow: 0.5 }).tube([from, to], [r * 1.04, r * 0.97], around);
  const d = unit(sub(to, from));
  const side = unit(cross(Math.abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], d));
  const up = cross(d, side);
  for (const [end, way] of [[to, 1], [from, -1]] as const) b.use(CUT, { vary: 0.05, snow: 0.3 }).face(Array.from({ length: around }, (_, k): Vec3 => {
    const a = (k / around) * TAU * way;
    const [p, q] = [Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95];
    return [end[0] + side[0] * p + up[0] * q + d[0] * 0.001 * way, end[1] + side[1] * p + up[1] * q + d[1] * 0.001 * way, end[2] + side[2] * p + up[2] * q + d[2] * 0.001 * way];
  }));
}
/** Des rondins couchés en tas, bouts clairs vers l'avant. */
function stack(b: Builder, x: number, z: number, yaw: number, n: number, s = 1, y = 0.012): void {
  const base = Math.ceil(n * 0.6);
  b.move(x, y, z, () => b.turn(yaw, () => {
    for (let k = 0; k < n; k++) {
      const [row, i] = k < base ? [0, k] : [1, k - base + 0.5];
      const [px, j] = [(i - base / 2 + 0.5) * 0.075 * s, (b.random() - 0.5) * 0.03];
      log(b, [px, (0.037 + row * 0.064) * s, -0.115 * s + j], [px, (0.037 + row * 0.064) * s, 0.115 * s + j], 0.037 * s, pick(b, [TRUNK.mid, TRUNK.high, '#8d6540']), 7);
    }
  }));
}
/** Une poutre équarrie, ses deux bouts frais sciés. */
export function balk(b: Builder, a: Vec3, c: Vec3, t: number, h: number, tones: readonly string[] = HEWN, ends = true): void {
  wood(b, tones, 0.4);
  bar(b, a, c, t, h);
  if (!ends) return;
  const d = unit(sub(c, a));
  const s = unit([d[2], 0, -d[0]]);
  const at = (p: Vec3, q: number, y: number, w: number): Vec3 => [p[0] + s[0] * q * t * 0.42 + d[0] * w, p[1] + y * h * 0.42, p[2] + s[2] * q * t * 0.42 + d[2] * w];
  b.use(CUT, { vary: 0.05, snow: 0.3 });
  b.face([at(c, 1, -1, 0.0015), at(c, 1, 1, 0.0015), at(c, -1, 1, 0.0015), at(c, -1, -1, 0.0015)].reverse());
  b.face([at(a, 1, -1, -0.0015), at(a, 1, 1, -0.0015), at(a, -1, 1, -0.0015), at(a, -1, -1, -0.0015)]);
}
/** Quatre murs de poutres équarries, croisées à mi-bois aux coins ; la mousse calfeutre les joints. */
function hewn(b: Builder, w: number, d: number, y0: number, y1: number, rows: number, o: { tones?: readonly string[]; out?: number; t?: number } = {}): void {
  const { tones = HEWN, out = 0.055, t = 0.046 } = o;
  b.use('#66763a', { vary: 0.02, snow: 0 });
  loft(b, oblong(w + 0.016, d + 0.016, 0.004), [[0, y0 - 0.02], [0, y1]], false);
  const h = (y1 - y0) / rows;
  for (let k = 0; k < rows; k++) for (const s of [-1, 1]) {
    const y = y0 + h * (k + 0.5);
    balk(b, [-w / 2 - out, y, (s * d) / 2], [w / 2 + out, y, (s * d) / 2], t, h * 0.86, tones);
    balk(b, [(s * w) / 2, y + h / 2, -d / 2 - out], [(s * w) / 2, y + h / 2, d / 2 + out], t, h * 0.86, tones);
  }
}
/** Une rangée de planches debout sur un mur droit, en z = 0, leurs couvre-joints ; `top` donne la hauteur en x. */
export function staves(b: Builder, len: number, y0: number, top: (x: number) => number, n: number, tones: readonly string[] = STAVE, joint = true): void {
  for (let k = 0; k < n; k++) {
    const [x0, x1] = [(k / n - 0.5) * len, ((k + 1) / n - 0.5) * len];
    wood(b, tones, 0.2);
    b.face([[x0, y0, 0], [x1, y0, 0], [x1, top(x1), 0], ...(x0 < -1e-6 && x1 > 1e-6 ? [[0, top(0), 0] as Vec3] : []), [x0, top(x0), 0]]);
  }
  if (!joint) return;
  b.use(mix(tones[0], '#2b1a10', 0.45), { vary: 0.05, snow: 0.2 });
  for (let k = 1; k < n; k++) {
    const x = (k / n - 0.5) * len;
    const y = top(x);
    b.face([[x - 0.005, y0, 0.009], [x + 0.005, y0, 0.009], [x + 0.005, y, 0.009], [x - 0.005, y, 0.009]]);
    for (const s of [-1, 1]) { const side: Vec3[] = [[x + s * 0.005, y0, 0.009], [x + s * 0.007, y0, 0], [x + s * 0.007, y, 0], [x + s * 0.005, y, 0.009]]; b.face(s > 0 ? side : side.reverse(), 0.9); }
  }
}
/** Un trait de bois à plat, sans épaisseur : pour ce que l'on voit de loin. */
function strip(b: Builder, x0: number, y0: number, x1: number, y1: number, t: number, z = 0.008): void {
  const l = Math.hypot(x1 - x0, y1 - y0);
  const [nx, ny] = [(-(y1 - y0) / l) * (t / 2), ((x1 - x0) / l) * (t / 2)];
  b.face([[x0 - nx, y0 - ny, z], [x1 - nx, y1 - ny, z], [x1 + nx, y1 + ny, z], [x0 + nx, y0 + ny, z]]);
}
/** Des planches à clin, rang sur rang, sur un mur droit en z = 0 ; `half` donne la demi-largeur à chaque hauteur. */
function lap(b: Builder, y0: number, y1: number, rows: number, half: (y: number) => number, color = SIDING): void {
  for (let k = 0; k < rows; k++) {
    const [a, c] = [lerp(y0, y1, k / rows), lerp(y0, y1, (k + 1) / rows)];
    const [p, q] = [half(a), Math.max(0.0005, half(c))];
    b.use(color, { vary: 0.045, snow: 0.2 }).face([[-p, a, 0.012], [p, a, 0.012], [q, c, 0.002], [-q, c, 0.002]]);
    b.use(mix(color, '#5d3a1c', 0.55), { vary: 0.03, snow: 0 }).face([[-p, a, 0], [p, a, 0], [p, a, 0.012], [-p, a, 0.012]]);
  }
}
/** Une dentelle de bois découpé qui pend de `a` à `c`. */
export function lace(b: Builder, a: Vec3, c: Vec3, n: number, h: number, color = LACE): void {
  const d = unit(sub(c, a));
  const out = unit(cross(d, [0, 1, 0]));
  const at = (f: number, y: number, w = 0): Vec3 => { const p = along(a, c, f); return [p[0] + out[0] * w, p[1] - y * h, p[2] + out[2] * w]; };
  b.use(color, { vary: 0.02, snow: 0.6 });
  bar(b, a, c, 0.014, h * 0.34);
  for (let k = 0; k < n; k++) {
    const line = [[0.04, 0.1], [0.04, 0.55], [0.26, 0.82], [0.5, 1], [0.74, 0.82], [0.96, 0.55], [0.96, 0.1]].map(([f, y]) => at((k + f) / n, y));
    b.use(color, { vary: 0.02, snow: 0.5 }).face(line).face([...line].reverse());
    b.use('#6a4a30', { vary: 0, snow: 0 });
    const hole = [[0.38, 0.52], [0.5, 0.68], [0.62, 0.52], [0.5, 0.36]];
    b.face(hole.map(([f, y]) => at((k + f) / n, y, 0.0015))).face(hole.map(([f, y]) => at((k + f) / n, y, -0.0015)).reverse());
  }
}
/** Le soleil découpé sous un pignon : rayons, arc et poinçon. Pointe du pignon en (0, 0), face à +z ; `half` et `drop` donnent la pente. */
function sunburst(b: Builder, half: number, drop: number, color = LACE): void {
  b.use(color, { vary: 0.02, snow: 0.4 });
  const rim = (f: number): Flat => { const a = lerp(-1, 1, f) * 0.92; return [Math.sin(a) * half * 0.86, -drop + (Math.cos(a) - 0.6) * drop * 0.62]; };
  for (let k = 0; k < 8; k++) strip(b, ...rim(k / 8), ...rim((k + 1) / 8), 0.014, 0.01);
  for (let k = 0; k < 5; k++) { const [x, y] = rim((k + 0.5) / 5); if (x < 0) strip(b, x, y, x * 0.12, -drop * 0.16, 0.01, 0.007); else strip(b, x * 0.12, -drop * 0.16, x, y, 0.01, 0.007); }
  timber(b, 0, -drop * 1.08, 0, 0.05, 0.018, 0.013);
}

// -------------------------------------------------------------- toits

/** Ce qui couvre : une essence, le collier du joueur en dents de scie à partir du rang `collar`, et la mousse qui gagne par taches. */
export function shingled(b: Builder, tones: readonly string[], o: { collar?: number; full?: number; deep?: number; moss?: number; rows?: number; seed?: number } = {}) {
  const { collar = -9, full = 1, deep = 2, moss = 0.35, rows = 6, seed = 0 } = o;
  const spots = [0, 1, 2, 3].map((k) => [(seed * 0.37 + k * 0.29) % 1, k ? (seed * 0.61 + k * 0.43) % 0.9 : 0.05, 0.15 + 0.1 * ((k * 0.7 + seed) % 1)] as const);
  return (row: number, k: number, n = 8): void => {
    const i = ((k % 4) + 4) % 4;
    const d = collar - row;
    const on = d < 0 ? -d <= full - 1 : d === 0 ? true : d === 1 ? i === 1 || i === 2 : d === 2 && deep > 1 && i === 1;
    if (collar >= 0 && on) return void b.use(WHITE, { tint: 1, vary: 0.03, snow: 1 });
    if (collar >= 0 && (d === -full || (d === 1 && i !== 1 && i !== 2) || (d === 2 && deep > 1 && (i === 0 || i === 2)))) return void b.use(CREAM, { vary: 0.03, snow: 1 });
    const [u, v] = [(k + 0.5) / n, row / rows];
    const lush = moss > 0 && spots.some(([x, y, q]) => Math.hypot(u - x, (v - y) * 0.75) < q * (moss / 0.35) + (b.random() - 0.5) * 0.08);
    b.use(lush ? pick(b, MOSS) : pick(b, tones), { vary: 0.07, snow: 1 });
  };
}
/** Des écailles à bout rond, celles des églises de bois debout : l'arrondi prend tout ce que l'on voit. */
export function scales(b: Builder, roof: Spot, o: { rows: number; wide: number; paint: (row: number, k: number, n: number) => void; closed?: boolean; under?: string }): void {
  const { rows, wide, paint, closed = false, under = '#38271c' } = o;
  const [nu, nv] = closed ? [12, 2] : [4, 2];
  b.use(under, { vary: 0, snow: 0 });
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => roof(p / nu, q / nv));
    b.face(quad);
    if (!closed) b.face(quad.map(([x, y, z]): Vec3 => [x, y - 0.014, z]).reverse(), 0.85);
  }
  for (let row = 0; row < rows; row++) {
    const v = row / rows;
    let far = 0;
    for (let i = 0; i < 12; i++) far += size(sub(roof((i + 1) / 12, v), roof(i / 12, v)));
    const n = Math.max(1, Math.round(far / wide));
    const shift = (row % 2) / 2;
    for (let k = 0; k < n + (closed ? 0 : row % 2); k++) {
      const at = (f: number): number => { const u = (k - shift + 0.02 + f * 0.96) / n; return closed ? u : clamp(u, 0, 1); };
      const foot = [[0, 0.8], [0.18, 0.24], [0.5, 0], [0.82, 0.24], [1, 0.8]].map(([f, w]): Flat => [at(f), Math.min(1, v + w / rows)]);
      const rise = (w: number): number => 0.02 - 0.0095 * (w - v) * rows;
      const edge = foot.map(([u, w]) => over(roof, u, w, rise(w)));
      const top = Math.min(1, v + 1.85 / rows);
      paint(row, k, n);
      b.face([over(roof, at(0), top, rise(top)), ...edge, over(roof, at(1), top, rise(top))]);
      const deep = [1, 2, 3].map((q) => over(roof, foot[q][0], foot[q][1], 0.002));
      paint(row, k, n);
      b.face([edge[1], deep[0], deep[1], edge[2]], 0.72).face([edge[2], deep[1], deep[2], edge[3]], 0.72);
    }
  }
}
/** Une faîtière de rondin et ses coussins de mousse. */
export function mossRidge(b: Builder, from: Vec3, to: Vec3, r: number, n: number, tone: string = TRUNK.mid): void {
  log(b, from, to, r, tone);
  for (let k = 0; k < n; k++) { const p = along(from, to, (k + 0.3 + b.random() * 0.4) / n); b.move(p[0], p[1] + r * 0.7, p[2], () => pad(b, 0.045 + b.random() * 0.03, 0.026)); }
}
/** Deux longues toiles à cheval sur le faîte ; `x` et `w` en parts de la longueur. */
function strap(b: Builder, roof: readonly Spot[], x: number, w: number, low = 0.12, lift = 0.04): void {
  const tops: Vec3[][] = [];
  roof.forEach((side, s) => {
    const lay: Spot = (u, v) => over(side, (s ? 1 - x : x) + (u - 0.5) * w, low + v * (0.985 - low), lift + Math.sin(v * Math.PI) * 0.012);
    cloth(b, lay, 2, 5, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)));
    for (const q of [0, 0.5]) { const m = lay(q + 0.25, 0); const n = lay(q + 0.25, 0.1); team(b, 0); b.face([lay(q, 0), along(m, n, -0.55), lay(q + 0.5, 0)]); }
    tops.push([lay(0, 1), lay(1, 1)]);
  });
  const [a, c] = [roof[0](x - w / 2, 1), roof[0](x + w / 2, 1)].map((p): Vec3 => [p[0], p[1] + lift + 0.03, p[2]]);
  team(b, 0);
  b.face([tops[0][0], tops[0][1], c, a]).face([tops[1][0], tops[1][1], a, c]);
}
/** Les deux rives d'un toit à pignon : une planche le long de chaque pente. `u` vaut 0 ou 1, dans le sens du premier pan. */
function verge(b: Builder, roof: readonly Spot[], u: number, r: number, paint: () => void, out = 0.01): void {
  for (const s of roof) {
    paint();
    b.tube([-0.03, 0.35, 0.7, 1.02].map((v) => { const p = s(s === roof[0] ? u : 1 - u, v); return [p[0] + (u ? out : -out), p[1] + 0.008, p[2]] as Vec3; }), r, 4);
  }
}
/** Une tête de cerf sculptée au bout du faîte, tournée vers +x. */
export function stag(b: Builder, s = 1, fur: string = PATINA, horn: string = CREAM): void {
  b.size(s, s, s, () => {
    b.use(fur, { vary: 0.03, snow: 0.5 }).tube([[-0.05, -0.04, 0], [0.01, 0.03, 0], [0.05, 0.1, 0]], [0.036, 0.034, 0.028], 6);
    b.tube([[0.03, 0.125, 0], [0.08, 0.12, 0], [0.145, 0.085, 0]], [0.026, 0.033, 0.014], 6);
    b.use(horn, { vary: 0.03, snow: 0.5 });
    b.move(0.148, 0.082, 0, () => b.ball(0.016, 0.014, 0.014, { detail: 0 }));
    for (const q of [-1, 1]) {
      b.tube([[0.045, 0.14, q * 0.015], [0.02, 0.2, q * 0.06], [0.035, 0.27, q * 0.085]], [0.011, 0.009, 0.003], 4);
      b.tube([[0.024, 0.19, q * 0.055], [0.075, 0.235, q * 0.07]], [0.008, 0.003], 4);
    }
    for (const q of [-1, 1]) { b.use(fur, { vary: 0.03, snow: 0.4 }).tube([[0.045, 0.14, q * 0.02], [0.025, 0.15, q * 0.055]], [0.013, 0.003], 4); b.use(DARK, { snow: 0 }).move(0.09, 0.13, q * 0.025, () => b.ball(0.007, 0.008, 0.005, { detail: 0 })); }
  });
}
/** Une tête de dragon au bout du faîte : long cou, crête, langue. Tournée vers +x. */
export function dragon(b: Builder, s = 1, hue: string = TAR[1], trim: string = GOLD): void {
  b.size(s, s, s, () => {
    b.use(hue, { vary: 0.04, snow: 0.5 }).tube([[-0.05, -0.03, 0], [0.02, 0.015, 0], [0.055, 0.075, 0], [0.05, 0.145, 0], [0.085, 0.19, 0], [0.135, 0.18, 0], [0.19, 0.195, 0]], [0.026, 0.026, 0.023, 0.02, 0.026, 0.017, 0.005], 5);
    b.tube([[0.09, 0.17, 0], [0.135, 0.15, 0], [0.17, 0.15, 0]], [0.016, 0.01, 0.004], 4);
    b.use(trim, { glow: 1, vary: 0.03, snow: 0.3 });
    for (const [x, y, a] of [[0.0, 0.03, 0.5], [0.022, 0.085, 0.9], [0.02, 0.15, 1.2], [0.055, 0.205, 1.9]]) b.move(x, y, 0, () => b.roll(a, () => b.slab([[-0.018, 0], [0.018, 0], [0.004, 0.045]], 0.01)));
    b.tube([[0.17, 0.165, 0], [0.21, 0.17, 0], [0.225, 0.19, 0], [0.21, 0.2, 0]], [0.006, 0.005, 0.004, 0.002], 3);
  });
}
/** Un petit tas de bûches fendues entre deux piquets, contre un mur. */
function cordwood(b: Builder, x: number, z: number, yaw: number, w: number, h: number, y = 0.0): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    const [n, rows] = [Math.round(w / 0.062), Math.round(h / 0.056)];
    for (const s of [-1, 1]) pole(b, [(s * w) / 2 + s * 0.012, -0.1, 0], [(s * w) / 2 + s * 0.012, h + 0.04, 0], 0.012, WOOD_DARK, { around: 5 });
    b.use('#4b3322', { snow: 0.3 }).move(0, 0, -0.01, () => b.box(w - 0.02, h - 0.01, 0.1, { bevel: 0 }));
    for (let r = 0; r < rows; r++) for (let k = 0; k < n - (r % 2); k++) {
      const [px, py] = [(k + 0.5 + (r % 2) / 2 - n / 2) * (w / n), (r + 0.5) * (h / rows)];
      const line = round(0.029, 6, b.random()).map(([p, q]): Flat => [-p, q]);
      b.use(pick(b, [CUT, '#d3a56b', '#edcc9a']), { vary: 0.06, snow: 0.2 }).move(px, py, 0.04, () => plate(b, line, 0.02 + b.random() * 0.014));
    }
    b.use(TRUNK.mid, { vary: 0.05, snow: 1 }).move(0, h - 0.005, 0, () => b.box(w + 0.03, 0.016, 0.14, { bevel: 0 }));
  }));
}

/** La chouette du village, taillée dans une souche : la même à tous les âges, dans la matière du jour. */
function owl(b: Builder): void {
  b.use('#7c5636', { vary: 0.03, snow: 0.4 }).lathe([[0.112, -0.25], [0.105, 0.02], [0.098, 0.2], [0.106, 0.34]], 9);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - (k % 2); i++) b.use(k % 2 ? CREAM : '#e2c08a', { vary: 0.04, snow: 0.2 }).turn((i - (3 - (k % 2)) / 2) * 0.42, () => b.move(0, 0.1 + k * 0.07, 0.103, () => plate(b, [[-0.02, 0.04], [-0.017, 0], [0, -0.022], [0.017, 0], [0.02, 0.04]], 0.007)));
  b.use('#8d6540', { vary: 0.03, snow: 0.5 }).lathe([[0.104, 0.33], [0.13, 0.4], [0.128, 0.48], [0.094, 0.56], [0, 0.585]], 9);
  for (const q of [-1, 1]) {
    b.use(CREAM, { vary: 0, snow: 0 }).move(q * 0.052, 0.455, 0.105, () => b.turn(q * 0.35, () => b.pitch(Math.PI / 2, () => b.lathe([[0.05, 0], [0.046, 0.016], [0, 0.018]], 9))));
    b.use('#2a1c16', { snow: 0 }).move(q * 0.056, 0.455, 0.122, () => b.ball(0.024, 0.026, 0.012, { detail: 0 }));
    b.use('#9f744a', { vary: 0.03 }).move(q * 0.075, 0.55, 0.02, () => b.roll(-q * 0.35, () => b.lathe([[0.034, 0], [0, 0.1]], 5)));
    for (let k = 0; k < 3; k++) b.use(k === 1 ? CREAM : WHITE, { tint: k === 1 ? 0 : 1, vary: 0.02, snow: 0.3 }).turn(q * (1.05 + k * 0.34), () => b.move(0, 0.23, 0.112, () => plate(b, [[-0.028, 0.1], [-0.028, -0.06 - k * 0.012], [0, -0.1 - k * 0.012], [0.028, -0.06 - k * 0.012], [0.028, 0.1]].map(([x, y]): Flat => [x, y]), 0.012)));
  }
  b.use('#eeb03c', { snow: 0.2 }).move(0, 0.425, 0.12, () => b.pitch(0.9, () => b.lathe([[0.02, 0], [0, 0.06]], 5)));
}

// ------------------------------------------------------ l'atome, en l'air

/** Une passerelle suspendue de `a` à `c` : planches, mains courantes, suspentes. */
function footbridge(b: Builder, a: Vec3, c: Vec3, sag: number, w = 0.09, n = 9, plank: readonly string[] = REDWOOD, rope: string = SHELLAC): void {
  const d = unit([c[0] - a[0], 0, c[2] - a[2]]);
  const at = (f: number, s: number, y = 0): Vec3 => { const p = along(a, c, f); return [p[0] - d[2] * s * w * 0.5, p[1] - Math.sin(f * Math.PI) * sag + y, p[2] + d[0] * s * w * 0.5]; };
  for (let k = 0; k < n; k++) { wood(b, plank, 0.7); const [p, q] = [along(at((k + 0.12) / n, 0), at((k + 0.88) / n, 0), 0), at((k + 0.88) / n, 0)]; bar(b, p, q, w, 0.012); }
  for (const s of [-1, 1]) {
    b.use(rope, { vary: 0.02, snow: 0.3 });
    b.tube([0, 0.25, 0.5, 0.75, 1].map((f) => at(f, s, 0.095 + Math.sin(f * Math.PI) * sag * 0.15)), 0.006, 4);
    for (let k = 0; k <= 4; k++) b.tube([at(k / 4, s, 0), at(k / 4, s, 0.095 + Math.sin((k / 4) * Math.PI) * sag * 0.15)], 0.004, 3);
  }
}
/** Une plate-forme ronde autour d'un tronc, son garde-corps et ses jambes de force. */
function perch(b: Builder, x: number, y: number, z: number, r: number, hole: number, o: { rail?: number; tones?: readonly string[]; metal?: string } = {}): void {
  const { rail = 0.09, tones = REDWOOD, metal = SHELLAC } = o;
  b.move(x, y, z, () => {
    b.use(tones[0], { vary: 0.03, snow: 0.7 }).lathe([[hole, -0.03], [r, -0.022], [r, 0.004], [hole, 0.008]], 14);
    for (let k = 0; k < 6; k++) { const a = (k * TAU) / 6; wood(b, tones, 0.2); b.tube([[Math.sin(a) * hole, -0.17, Math.cos(a) * hole], [Math.sin(a) * r * 0.86, -0.025, Math.cos(a) * r * 0.86]], 0.011, 4); }
    if (!rail) return;
    b.use(metal, { vary: 0.02, snow: 0.4 });
    b.tube(Array.from({ length: 15 }, (_, k): Vec3 => [Math.sin((k * TAU) / 14) * r * 0.95, rail, Math.cos((k * TAU) / 14) * r * 0.95]), 0.007, 4);
    for (let k = 0; k < 7; k++) { const a = (k * TAU) / 7; b.tube([[Math.sin(a) * r * 0.95, 0, Math.cos(a) * r * 0.95], [Math.sin(a) * r * 0.95, rail, Math.cos(a) * r * 0.95]], 0.005, 3); }
  });
}
/** Un globe de verre éclairé, pendu ou posé. */
const globe = (b: Builder, x: number, y: number, z: number, r = 0.026): void => void b.use('#ffd98a', { glow: 2, snow: 0, vary: 0 }).move(x, y, z, () => b.ball(r, r, r, { detail: 1 }));
/** Un séquoia : fût rouge, droit, sa cime en étages. */
function sequoia(b: Builder, x: number, z: number, r: number, y0: number, y1: number, rad: number, tiers = 3): void {
  bole(b, [-0.14, 0.03, 0.22, y0 * 0.6, y0 + 0.16].map((y): Vec3 => [x, y, z]), [r * 1.9, r * 1.5, r * 1.08, r, r * 0.8], { roots: 5, moss: 1, tone: { low: '#7a3f28', mid: '#a35c3c' } });
  pine(b, x, z, y0, y1, rad, tiers);
}
/** Un toit en A, faîte le long de z, qui descend jusqu'au sol. Pan de droite, pan de gauche. */
const aframe = (half: number, low: number, high: number, back: number, front: number, lean = 0): Spot[] => [
  (u, v) => [half * (1 - v), lerp(low, high, v), lerp(front + lean * v, back, u)],
  (u, v) => [-half * (1 - v), lerp(low, high, v), lerp(back, front + lean * v, u)],
];
/** Une bande peinte en travers d'un pan, de `u0` à `u1` : cinq lés, celui du milieu et les bords à la couleur du joueur. */
function banded(b: Builder, side: Spot, u0: number, u1: number, v0 = 0.05, v1 = 0.96, lift = 0.026): void {
  shell(b, (u, v) => over(side, lerp(u0, u1, u), lerp(v0, v1, v), lift), 5, 3, 0.016, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(REDWOOD[1], { vary: 0, snow: 0 }));
}
/** Le pignon de verre d'un toit en A, face à +z : `half(y)` donne sa demi-largeur. */
function gable(b: Builder, y0: number, y1: number, half: (y: number) => number, rows: readonly number[], cols: number, o: { lit?: (r: number, k: number) => boolean; bar?: () => void; pane?: string } = {}): void {
  const { lit = () => false, bar: paint = () => b.use(REDWOOD[1], { vary: 0.03, snow: 0.2 }), pane = SEA } = o;
  const ys = [y0, ...rows, y1];
  for (let r = 1; r < ys.length; r++) for (let k = 0; k < cols; k++) {
    const x = (y: number, i: number): number => clamp(lerp(-half(y0), half(y0), i / cols), -half(y), half(y));
    const quad: Vec3[] = [[x(ys[r - 1], k), ys[r - 1], 0], [x(ys[r - 1], k + 1), ys[r - 1], 0], [x(ys[r], k + 1), ys[r], 0], [x(ys[r], k), ys[r], 0]];
    if (Math.abs(quad[1][0] - quad[0][0]) + Math.abs(quad[2][0] - quad[3][0]) < 1e-4) continue;
    const on = lit(r - 1, k);
    const line = quad.filter((p, i) => Math.hypot(p[0] - quad[(i + 1) % 4][0], p[1] - quad[(i + 1) % 4][1]) > 1e-4);
    b.use(on ? LAMP : pane, { glow: on ? 2 : 1, snow: 0, vary: 0.03 }).face(line);
  }
  paint();
  for (let i = 1; i < cols; i++) { const x = lerp(-half(y0), half(y0), i / cols); let y = y1; for (let q = 0; q < 40 && half(y) < Math.abs(x) + 0.004; q++) y -= (y1 - y0) / 40; timber(b, x, y0, x, y, 0.014, 0.012); }
  for (const y of rows) timber(b, -half(y), y, half(y), y, 0.018, 0.016);
}

// -------------------------------------------------- les étoiles, vivantes

/** Des troncs qui montent en se tressant : `line(v)` donne rayon et hauteur, `twist` en tours. `skip` laisse passer la porte. */
export function braid(b: Builder, n: number, line: (v: number) => Flat, twist: number, r: (v: number) => number, o: { steps?: number; around?: number; ways?: readonly number[]; from?: (k: number, way: number) => number; tones?: readonly string[]; spin?: number; squash?: number } = {}): void {
  const { steps = 7, around = 5, ways = [1, -1], from = () => 0, tones = ALIVE, spin = 0, squash = 1 } = o;
  for (const way of ways) for (let k = 0; k < n; k++) {
    const start = from(k, way);
    const vs = Array.from({ length: steps + 1 }, (_, i) => lerp(start, 1, i / steps));
    wood(b, tones, 0.3);
    b.tube(vs.map((v): Vec3 => { const [q, y] = line(v); const a = (spin + k / n + way * twist * v) * TAU; const f = q + (way > 0 ? 0.006 : -0.006); return [Math.sin(a) * f, y, Math.cos(a) * f * squash]; }), vs.map(r), around);
  }
}
const drumOf = (line: (v: number) => Flat): Spot => (u, v) => { const [r, y] = line(v); return [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r]; };
/** Un champignon des étoiles : le chapeau bombé, les lamelles qui luisent dessous, des pois de lumière. `stripes` : à la couleur du joueur. */
export function glowcap(b: Builder, x: number, y: number, z: number, r: number, h: number, o: { hue?: string; light?: string; stripes?: number; lean?: number; dots?: number; around?: number } = {}): void {
  const { hue = '#e9dcc3', light = AQUA, stripes = 0, lean = 0, dots = 5, around = 14 } = o;
  const [tx, ty] = [lean * h, h];
  b.move(x, y, z, () => {
    b.use('#efe2c8', { vary: 0.02, snow: 0.2 }).tube([[0, -0.08, 0], [0, h * 0.35, 0], [tx, ty, 0]], [r * 0.24 + 0.006, r * 0.15 + 0.004, r * 0.17 + 0.004], 7);
    b.move(tx, ty, 0, () => b.roll(-lean * 0.8, () => {
      b.use(light, { glow: 3, snow: 0, vary: 0 }).lathe([[r * 0.14, r * 0.02], [r * 0.93, r * 0.0]], around);
      const dome: Spot = (u, v) => { const a = clamp(v, 0, 1) * Math.PI * 0.5; const q = r * Math.cos(a) ** 0.8; return [Math.sin(u * TAU) * q, r * 0.02 + Math.sin(a) ** 0.9 * r * 0.62, Math.cos(u * TAU) * q]; };
      if (stripes) for (let i = 0; i < stripes; i++) for (let j = 0; j < 3; j++) { if (i % 2) cream(b, 0); else team(b, 0); const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => dome(p / stripes, q / 3)); b.face(j === 2 ? quad.slice(0, 3) : quad); }
      else b.use(hue, { vary: 0.02, snow: 0.9 }).lathe([0, 0.25, 0.55, 0.8, 1].map((v): Flat => { const p = dome(0, v); return [Math.max(0, p[2] < 1e-4 ? 0 : p[2]), p[1]]; }), around);
      b.use(stripes ? GOLD : mix(hue, '#8a6342', 0.35), { vary: 0.02, snow: 0.6, glow: stripes ? 1 : 0 }).lathe([[r * 0.93, -r * 0.01], [r * 1.02, r * 0.01], [r * 0.99, r * 0.07]], around);
      if (!stripes) for (let k = 0; k < dots; k++) { const p = over(dome, k * 0.381 + 0.08, 0.28 + (k % 3) * 0.2, 0.002); b.use(light, { glow: 3, snow: 0, vary: 0 }).move(p[0], p[1], p[2], () => b.ball(r * 0.09, r * 0.05, r * 0.09, { detail: 0 })); }
    }));
  });
}
/** Des spores qui luisent dans la mousse, par trois. */
function spores(b: Builder, reach: number, n: number, light = AQUA): void {
  for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) {
    const [a, f] = [(k / n) * TAU + 0.3 + q * 0.09, reach * (0.9 - (q % 2) * 0.07)];
    const s = 0.011 - q * 0.002;
    b.use(light, { glow: 3, snow: 0, vary: 0 }).move(Math.sin(a) * f, 0.03 + s, Math.cos(a) * f, () => b.ball(s, s, s, { detail: 0 }));
  }
}
/** Le sol des étoiles : une mousse épaisse, sans rien de sec. */
const mossy = (b: Builder, reach: (a: number) => number, soil = '#93a656', lawn = 0.8): void => plaza(b, reach, soil, '#6f9440', 0, lawn);
/** La porte ronde des étoiles : un bourrelet de bois vivant, un œil d'eau claire. */
const grownDoor = (b: Builder, r: number, deep = 0.04): void => roundDoor(b, r, { frame: ALIVE[2], sill: ALIVE[1], deep, leaf: () => {
  b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
  plate(b, disc(r * 0.92, 0.14), 0.008);
  b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).move(0, r * 0.4, 0.008, () => plate(b, disc(r * 0.42, 0, 12), 0.006));
  b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(0, r * 0.48, 0.0155, () => b.face(disc(r * 0.34, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
} });
/** La porte ronde de l'atome : un hublot clair sur la couleur du joueur. */
const portDoor = (b: Builder, r: number, frame: string = SHELLAC): void => roundDoor(b, r, { frame, sill: REDWOOD[2], leaf: () => {
  b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
  plate(b, disc(r * 0.92, 0.14), 0.008);
  b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, r * 0.42, 0.008, () => plate(b, disc(r * 0.4, 0, 12), 0.006));
  b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, r * 0.5, 0.0155, () => b.face(disc(r * 0.31, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
} });
/** Un œil dans le bois : une fenêtre ronde, son bourrelet, la lumière dedans. Le mur est en z = 0. */
const eye = (b: Builder, r: number, lit = true, rim: string = ALIVE[2]): void => void b.pitch(Math.PI / 2, () => {
  b.use(rim, { vary: 0.03, snow: 0.3 }).lathe([[r * 1.35, -0.03], [r * 1.38, 0.012], [r * 1.1, 0.026], [r * 0.95, 0.012]], 11);
  b.use(lit ? LAMP : AQUA, { glow: lit ? 2 : 1, snow: 0, vary: 0 }).lathe([[r * 0.98, 0.011], [0, 0.014]], 11);
});

// ============================================================ les huttes

const hut2: Partial<Craft> = (() => {
  const [cx, cz, w, d] = [-0.03, -0.12, 0.6, 0.5];
  const [floor, wall, eave, peak] = [0.1, 0.46, 0.38, 1.12];
  const roof = slopes(d + 0.24, w + 0.26, eave, peak, 0.025);
  return {
    base: (b) => {
      glade(b, (a) => 0.63 + 0.025 * Math.cos(a * 2 + 2.6), { ferns: [0.3, 0.62, 0.8], caps: [0.14] });
      // La maison ne touche pas le sol humide : des souches la portent.
      b.move(cx, 0, cz, () => {
        for (const x of [-1, 0, 1]) for (const z of [-1, 1]) if (x || z < 0) b.use(TRUNK.mid, { vary: 0.07, snow: 0.4 }).move((x * w) / 2, 0, (z * d) / 2, () => b.lathe([[0.062, -0.3], [0.056, 0.05], [0.05, floor - 0.01]], 8, { smooth: false, rough: 0.05 }));
        b.use('#4b3322', { vary: 0.03, snow: 0.3 });
        loft(b, oblong(w + 0.02, d + 0.02, 0.01), [[0, floor - 0.035], [0, floor + 0.01]]);
        for (let k = 0; k < 2; k++) log(b, [-0.17, 0.03 + k * 0.035, d / 2 + 0.17 - k * 0.075], [0.17, 0.03 + k * 0.035, d / 2 + 0.17 - k * 0.075], 0.036, HEWN[k + 1]);
      });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        hewn(b, w, d, floor, wall, 4);
        for (const side of [0, Math.PI]) b.turn(side, () => b.move(0, 0, d / 2 - 0.01, () => {
          staves(b, w - 0.02, wall - 0.03, (x) => Math.max(wall - 0.025, peak - 0.05 - (Math.abs(x) / (w / 2 + 0.13)) * (peak - eave)), 9, STAVE);
          balk(b, [-w / 2 - 0.05, wall + 0.03, 0.016], [w / 2 + 0.05, wall + 0.03, 0.016], 0.034, 0.046);
          // Un œil-de-bœuf au pignon, cerclé de bronze.
          b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.63, 0.008, () => plate(b, disc(0.058, 0, 12), 0.014));
          b.use(side ? GLASS : LAMP, { glow: side ? 1 : 2, snow: 0, vary: 0 }).move(0, 0.645, 0.0235, () => b.face(disc(0.043, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
        }));
        b.move(0, floor - 0.035, d / 2 + 0.022, () => roundDoor(b, 0.13, { frame: PATINA, sill: HEWN[2] }));
        // Deux troncs fourchus portent l'avancée du toit.
        for (const s of [-1, 1]) {
          const [x, z] = [s * (w / 2 + 0.03), d / 2 + 0.16];
          pole(b, [x, -0.25, z], [x, 0.38, z], 0.028, TRUNK.high, { around: 7, tip: 'none' });
          for (const q of [-1, 1]) b.use(TRUNK.high, { vary: 0.05, snow: 0.4 }).tube([[x, 0.33, z], [x - s * 0.02, 0.4, z + q * 0.03], [x - s * 0.045, 0.49, z + q * 0.05]], [0.022, 0.018, 0.012], 5);
          b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(x, 0.2, z, () => b.lathe([[0.029, 0], [0.034, 0.005], [0.034, 0.03], [0.029, 0.035]], 8));
        }
      });
    },
    roof: (b) => {
      b.move(cx, 0, cz + 0.06, () => b.turn(Math.PI / 2, () => {
        roof.forEach((s, k) => tiles(b, s, { rows: 6, wide: 0.098, thick: 0.026, under: '#3b2818', paint: shingled(b, BARKED, { rows: 6, moss: 0.4, seed: 1.2 + k * 2 }) }));
        strap(b, roof, 0.5, 0.36, 0.2, 0.042);
        verge(b, roof, 0, 0.022, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
        verge(b, roof, 1, 0.02, () => b.use(HEWN[1], { vary: 0.03, snow: 0.5 }));
        mossRidge(b, [-(d + 0.24) / 2 - 0.05, peak + 0.02, 0], [(d + 0.24) / 2 + 0.05, peak + 0.02, 0], 0.032, 5);
        b.move(-(d + 0.24) / 2 - 0.04, peak + 0.045, 0, () => b.turn(Math.PI, () => stag(b, 0.82)));
      }));
    },
    trade: (b) => b.move(cx, 0, 0, () => awning(b, 0.36, [0.47, 0.17], [0.37, 0.42])),
    decor: (b) => {
      tree(b, 0.38, -0.34, 0.72, 0.2, { count: 120, reach: 0.64, trunk: 0.048, lean: [0.03, 0] });
      cordwood(b, -0.42, 0.02, -Math.PI / 2, 0.26, 0.2);
      // La souche, sa hache de bronze.
      b.use(TRUNK.mid, { vary: 0.05, snow: 0.3 }).move(0.4, 0, 0.2, () => b.lathe([[0.09, -0.1], [0.075, 0.03], [0.07, 0.1]], 9, { smooth: false, rough: 0.05 }));
      b.use(CUT, { snow: 0.8 }).move(0.4, 0.1, 0.2, () => b.lathe([[0.07, 0], [0, 0.003]], 9));
      b.move(0.41, 0.1, 0.2, () => b.roll(-0.6, () => { b.use(WOOD_PALE, { vary: 0.03, snow: 0.3 }).tube([[0, 0.02, 0], [0, 0.22, 0]], 0.009, 5); b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.03, 0, () => b.slab([[-0.02, -0.018], [0.045, -0.035], [0.055, 0], [0.045, 0.035], [-0.02, 0.018]], 0.014)); }));
      basket(b, 0.28, 0.42, 0.72, '#d9793a');
      jar(b, -0.33, 0.36, 0.85, '#b5602f');
    },
  };
})();

const hut3: Partial<Craft> = (() => {
  const [cx, cz] = [-0.03, -0.1];
  const [w, d, w2, d2] = [0.6, 0.54, 0.44, 0.4];
  const [low, mid, eave, peak] = [0.34, 0.48, 0.66, 1.1];
  const roof = slopes(d2 + 0.24, w2 + 0.2, eave - 0.04, peak, 0.05, 0.03);
  return {
    base: (b) => {
      glade(b, (a) => 0.62 + 0.03 * Math.sin(a * 2 + 2), { ferns: [0.2, 0.36, 0.7], caps: [0.83] });
      rounds(b, [[cx - 0.12, 0.33, 0.062], [cx - 0.09, 0.45, 0.056], [cx - 0.17, 0.55, 0.05]]);
      b.use('#8f877b', { vary: 0.03, snow: 0.5 }).move(cx, 0, cz, () => loft(b, oblong(w + 0.03, d + 0.03, 0.02), [[0.01, -0.3], [0.01, 0.05], [-0.01, 0.065]]));
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // Bois debout : des planches dressées entre des mâts, à chaque étage.
        walls(b, w, d, (len, side) => {
          staves(b, len, 0.06, () => low, side % 2 ? 7 : 8);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -len / 2, 0.085, len / 2, 0.085, 0.04, 0.018);
          if (side) b.move(side === 2 ? 0.1 : 0, 0.15, 0.006, () => sash(b, 0.075, 0.12, { frame: TAR[2], round: true, lit: side === 3, bars: [1, 1] }));
        });
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move((x * w) / 2, 0, (z * d) / 2, () => b.lathe([[0.04, -0.2], [0.04, 0.09], [0.05, 0.1], [0.046, 0.13], [0.03, 0.14], [0.028, low]], 8));
          b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move((x * w2) / 2, 0, (z * d2) / 2, () => b.lathe([[0.026, mid - 0.06], [0.026, eave]], 7));
        }
        walls(b, w2, d2, (len, side) => {
          staves(b, len, mid - 0.06, () => eave, 5);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * len * 0.44, mid - 0.02, -s * len * 0.44, eave - 0.03, 0.02, s > 0 ? 0.011 : 0.013);
          b.move(0, mid + 0.02, 0.012, () => sash(b, 0.07, 0.075, { frame: STAVE[1], round: true, lit: side % 2 === 0, bars: [0, 0], edge: 0.014 }));
        });
        for (const side of [0, Math.PI]) b.turn(side, () => b.move(0, 0, d2 / 2, () => {
          staves(b, w2, eave - 0.01, (x) => Math.max(eave, peak - 0.06 - (Math.abs(x) / (w2 / 2 + 0.1)) * (peak - eave)), 5);
          b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, eave + 0.1, 0.004, () => plate(b, disc(0.036, 0, 10), 0.012));
        }));
        b.move(-0.12, 0.05, d / 2 + 0.012, () => roundDoor(b, 0.125, { frame: TAR[1], sill: '#b0a898', metal: GOLD }));
        b.move(0.16, 0.14, d / 2 + 0.006, () => sash(b, 0.14, 0.12, { frame: TAR[2], lit: true, bars: [2, 1] }));
      });
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        // Le bas-côté fait le tour, l'étage se dresse au milieu.
        pans(w + 0.17, w2 - 0.01, low - 0.05, mid + 0.02, 0.02, d + 0.17, d2 - 0.01).forEach((s, k) => {
          scales(b, s, { rows: 3, wide: 0.082, paint: shingled(b, TAR, { rows: 3, moss: 0.3, seed: k * 1.7 + 0.4 }) });
          b.use(TAR[2], { vary: 0.03, snow: 0.6 }).tube([-0.04, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.016, 0.013, 0.01], 4);
        });
        b.turn(Math.PI / 2, () => {
          roof.forEach((s, k) => scales(b, s, { rows: 7, wide: 0.08, paint: shingled(b, TAR, { rows: 7, collar: 4, moss: 0.3, seed: k * 2.1 + 0.8 }) }));
          for (const u of [0, 1]) verge(b, roof, u, 0.018, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
          coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, 0]; }, 7, 0.024, () => b.use(TAR[1], { vary: 0.08 }));
          for (const q of [-1, 1]) b.move((q * (d2 + 0.24)) / 2, peak + 0.03, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => dragon(b, 0.85)));
        });
        // Un lanterneau au faîte, coiffé d'une pointe.
        b.use(STAVE[1], { vary: 0.04, snow: 0.3 }).move(0, peak - 0.06, 0, () => b.box(0.1, 0.12, 0.1, { bevel: 0 }));
        for (const s of pans(0.17, 0.008, peak + 0.045, peak + 0.2, 0.02)) tiles(b, s, { rows: 2, wide: 0.06, tip: 0.4, under: '#38271c', paint: () => b.use(pick(b, TAR), { vary: 0.07 }) });
      });
    },
    trade: (b) => {
      // L'étal, ses pots de miel, sous l'auvent rayé.
      b.use(WOOD, { vary: 0.05, snow: 0.3 }).move(cx + 0.16, 0.115, cz + d / 2 + 0.05, () => b.box(0.2, 0.022, 0.1, { bevel: 0 }));
      for (let k = 0; k < 3; k++) jar(b, cx + 0.1 + k * 0.06, cz + d / 2 + 0.055, 0.42, k % 2 ? '#c8703f' : '#e8a83a', 0.137);
      for (const s of [-1, 1]) pole(b, [cx + s * 0.27, -0.2, 0.4], [cx + s * 0.265, 0.335, 0.39], 0.014, TRUNK.high, { around: 5 });
      b.move(cx, 0, 0, () => awning(b, 0.5, [0.42, 0.2], [0.325, 0.41], 7, 1.06, 0.012));
    },
    decor: (b) => {
      pine(b, 0.39, -0.34, 0.42, 1.2, 0.17, 4, 0.036);
      cordwood(b, -0.44, 0.0, -Math.PI / 2, 0.24, 0.17);
      stack(b, 0.42, 0.2, 0.5, 4, 0.8);
      fern(b, 0.36, 0.38, 0.8);
    },
  };
})();

const hut4: Partial<Craft> = (() => {
  const [cx, cz, w, d] = [-0.12, -0.14, 0.44, 0.46];
  const [floor, eave, peak] = [0.07, 0.48, 1.12];
  const roof = slopes(d + 0.12, w + 0.18, eave - 0.06, peak, 0.012);
  const [wx, ww, wd, we, wp] = [0.24, 0.32, 0.34, 0.4, 0.74];
  const wing = slopes(ww + 0.1, wd + 0.14, we - 0.04, wp, 0.01);
  const half = (wide: number, high: number, low: number) => (y: number): number => Math.min(wide / 2, (wide / 2 + 0.09) * ((high - 0.03 - y) / (high - low)));
  return {
    base: (b) => {
      glade(b, (a) => 0.625 + 0.02 * Math.sin(a * 2 + 2), { ferns: [0.18, 0.44, 0.78], caps: [0.92], soil: '#a27d50' });
      b.use('#8f877b', { vary: 0.03, snow: 0.5 });
      b.move(cx, 0, cz, () => loft(b, oblong(w, d, 0.01), [[0.015, -0.3], [0.015, floor]], false));
      b.move(cx + wx + 0.02, 0, cz - 0.03, () => loft(b, oblong(ww, wd, 0.01), [[0.012, -0.3], [0.012, floor]], false));
      // Le perron de planches.
      for (let k = 0; k < 4; k++) b.use(k % 2 ? '#c99a62' : '#b98a55', { vary: 0.05, snow: 0.6 }).move(cx + 0.02, -0.12, cz + d / 2 + 0.03 + k * 0.045, () => b.box(0.42, 0.12 + floor - 0.012, 0.042, { bevel: 0 }));
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        walls(b, w, d, (len, side) => {
          lap(b, floor, side % 2 ? eave : peak - 0.05, side % 2 ? 8 : 19, side % 2 ? () => len / 2 : half(w, peak, eave));
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.012), floor, s * (len / 2 - 0.012), eave - 0.02, 0.026, 0.016);
          if (side === 2) b.move(0, 0.2, 0.012, () => sash(b, 0.08, 0.15, { frame: LACE, bars: [1, 1], lit: true }));
          if (side === 3) for (const x of [-0.11, 0.11]) b.move(x, 0.2, 0.012, () => sash(b, 0.07, 0.15, { frame: LACE, bars: [1, 1], lit: x > 0 }));
          if (side % 2) return;
          // La lancette du pignon, comme dans une chapelle.
          b.move(0, 0.56, 0.012, () => {
            b.use(LACE, { vary: 0.02, snow: 0.3 });
            plate(b, [[-0.06, -0.015], [0.06, -0.015], [0.06, 0.1], [0.04, 0.16], [0, 0.205], [-0.04, 0.16], [-0.06, 0.1]], 0.014);
            b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face([[-0.042, 0, 0.0155], [0.042, 0, 0.0155], [0.042, 0.095, 0.0155], [0.028, 0.14, 0.0155], [0, 0.175, 0.0155], [-0.028, 0.14, 0.0155], [-0.042, 0.095, 0.0155]]);
            b.use(LACE, { vary: 0, snow: 0 });
            timber(b, 0, 0, 0, 0.17, 0.01, 0.02);
            timber(b, -0.04, 0.09, 0.04, 0.09, 0.01, 0.02);
          });
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          timber(b, -w / 2, 0.5, w / 2, 0.5, 0.022, 0.016);
        });
        b.move(-0.04, 0.055, d / 2 + 0.01, () => roundDoor(b, 0.12, { frame: LACE, sill: '#c99a62', metal: GOLD }));
      });
      b.move(cx + wx + 0.02, 0, cz - 0.03, () => walls(b, ww, wd, (len, side) => {
        lap(b, floor, side % 2 ? wp - 0.04 : we, side % 2 ? 11 : 6, side % 2 ? half(wd, wp, we) : () => len / 2);
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const s of side === 1 ? [-1, 1] : [side ? -1 : 1]) timber(b, s * (len / 2 - 0.012), floor, s * (len / 2 - 0.012), we - 0.02, 0.024, 0.016);
        if (side !== 3) b.move(side ? 0 : 0.03, 0.15, 0.012, () => sash(b, side ? 0.08 : 0.13, 0.15, { frame: LACE, bars: [side ? 1 : 2, 1], lit: side === 0 }));
      }));
    },
    roof: (b) => {
      b.move(cx, 0, cz + 0.02, () => {
        b.turn(Math.PI / 2, () => {
          roof.forEach((s, k) => tiles(b, s, { rows: 9, wide: 0.06, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 9, collar: 5, moss: 0.22, seed: k * 1.9 + 0.5 }) }));
          coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.008, 0]; }, 6, 0.02, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
        });
        // Des planches de rive découpées, devant et derrière, un poinçon au bout.
        for (const side of [0, Math.PI]) b.turn(side, () => b.move(0, 0, (d + 0.12) / 2 + 0.004, () => {
          for (const s of [-1, 1]) { const [p, q]: Vec3[] = [[s * (w / 2 + 0.09), eave - 0.055, 0], [0, peak + 0.012, 0]]; if (s > 0) lace(b, q, p, 8, 0.052); else lace(b, p, q, 8, 0.052); }
          b.move(0, peak + 0.01, -0.004, () => sunburst(b, 0.115, 0.23));
          b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, peak, 0, () => b.lathe([[0.011, -0.03], [0.009, 0.05], [0.017, 0.062], [0.005, 0.08], [0, 0.13]], 6));
        }));
      });
      b.move(cx + wx + 0.05, 0, cz - 0.03, () => {
        wing.forEach((s, k) => tiles(b, s, { rows: 5, wide: 0.06, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 5, moss: 0.3, seed: k + 2.6 }) }));
        lace(b, [-ww / 2 + 0.02, we - 0.045, (wd + 0.14) / 2], [ww / 2 + 0.05, we - 0.045, (wd + 0.14) / 2], 5, 0.045);
        // La cheminée de galets.
        b.use('#a49a8b', { vary: 0.04, snow: 0.4 });
        b.move(0.05, 0, -0.03, () => { loft(b, oblong(0.09, 0.1, 0.012), [[0, wp - 0.14], [0, 0.93], [0.012, 0.94], [0.012, 0.965], [-0.01, 0.97]]); b.use('#b8694a', { vary: 0.05, snow: 0.4 }).lathe([[0.026, 0.96], [0.02, 1.02], [0.027, 1.028], [0.015, 1.028], [0.014, 0.99]], 8); });
      });
    },
    trade: (b) => {
      b.move(cx - 0.0, 0, 0, () => {
        for (const s of [-1, 1]) {
          b.use(LACE, { vary: 0.02, snow: 0.4 }).move(s * 0.2, 0, cz + d / 2 + 0.17, () => b.lathe([[0.014, 0.04], [0.014, 0.1], [0.008, 0.115], [0.016, 0.15], [0.009, 0.24], [0.016, 0.3], [0.012, 0.33]], 7));
          b.move(0, 0, 0, () => lace(b, s > 0 ? [0.12, 0.335, cz + d / 2 + 0.17] : [-0.2, 0.335, cz + d / 2 + 0.17], s > 0 ? [0.2, 0.335, cz + d / 2 + 0.17] : [-0.12, 0.335, cz + d / 2 + 0.17], 2, 0.05));
        }
        awning(b, 0.42, [0.455, cz + d / 2 + 0.012], [0.35, cz + d / 2 + 0.21], 5, 1.06, 0.008);
      });
    },
    decor: (b) => {
      pine(b, -0.41, -0.32, 0.42, 1.24, 0.17, 4, 0.036);
      // Le chevalet et sa scie, une pile de planches, une lanterne sur sa souche.
      b.move(0.36, 0, 0.26, () => b.turn(0.5, () => {
        for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * 0.075, -0.06, q * 0.06], [s * 0.075, 0.15, -q * 0.04], 0.01, WOOD, { around: 4 });
        log(b, [-0.15, 0.13, 0], [0.15, 0.13, 0], 0.034, TRUNK.mid, 8);
        b.move(0.03, 0.205, 0, () => b.turn(Math.PI / 2, () => { b.use('#aeb9bf', { glow: 1, vary: 0.02, snow: 0.2 }); b.slab([[-0.11, -0.03], [0.11, -0.03], [0.11, 0], [-0.11, 0.01]], 0.006); for (const s of [-1, 1]) b.use(WOOD_DARK, { snow: 0.3 }).tube([[s * 0.105, -0.02, 0], [s * 0.12, 0.05, 0]], 0.01, 5); }));
      }));
      for (let k = 0; k < 4; k++) for (let i = 0; i < 2; i++) b.use(pick(b, ['#d8ae78', '#c79a66', '#e2bd8a']), { vary: 0.06, snow: 0.5 }).move(-0.44 + i * 0.05, 0.02 + k * 0.022, 0.12, () => b.box(0.046, 0.019, 0.26, { bevel: 0 }));
      gaslight(b, -0.36, 0.42, 0.3);
      for (const [x, z, r] of [[0.13, 0.17, 0.05], [0.26, 0.13, 0.045]]) shrub(b, x, 0.05, z, r, 8, '#5f9440', '#a4c95a');
    },
  };
})();

const hut5: Partial<Craft> = (() => {
  const [cx, z0, z1, floor, peak] = [-0.14, -0.44, 0.1, 0.09, 1.16];
  const roof = aframe(0.4, 0.02, peak, z0, z1, 0.14);
  const half = (y: number): number => 0.4 * (1 - (y - 0.02) / (peak - 0.02)) - 0.012;
  const [sx, sz, deck] = [0.43, -0.2, 0.52];
  return {
    base: (b) => {
      glade(b, (a) => 0.635 + 0.015 * Math.sin(a * 2 + 2), { ferns: [0.17, 0.4, 0.6, 0.85], caps: [0.31], soil: '#93744d', moss: 9 });
      // La terrasse de séquoia, levée sur ses plots.
      b.use('#4b3322', { vary: 0.02, snow: 0.2 }).move(cx, 0, 0, () => { for (const x of [-0.3, 0, 0.3]) for (const z of [-0.36, 0.3]) b.move(x, -0.25, z, () => b.box(0.04, 0.29, 0.04, { bevel: 0 })); });
      for (let k = 0; k < 12; k++) { wood(b, REDWOOD, 0.7); b.move(cx, floor - 0.04, z0 + 0.03 + k * 0.066, () => b.box(k > 7 ? 0.66 : 0.72, 0.034, 0.061, { bevel: 0 })); }
      for (let k = 0; k < 2; k++) { wood(b, REDWOOD, 0.7); b.move(cx + 0.09, 0.01 - k * 0.005, 0.4 + k * 0.055, () => b.box(0.28, 0.034 - k * 0.012, 0.05, { bevel: 0 })); }
    },
    walls: (b) => {
      b.move(cx, 0, z1 - 0.02, () => gable(b, floor, peak - 0.06, half, [0.44, 0.72], 6, { lit: (r, k) => (r === 0 && k < 2) || (r === 1 && k > 1 && k < 4) }));
      b.move(cx, 0, z0 + 0.03, () => b.turn(Math.PI, () => {
        staves(b, half(floor) * 2, floor, (x) => Math.max(floor + 0.005, peak - 0.06 - Math.abs(x) * ((peak - 0.02) / 0.4)), 9, REDWOOD);
        b.move(0, 0.42, 0.006, () => sash(b, 0.14, 0.14, { frame: SHELLAC, lit: true, bars: [1, 0] }));
      }));
      b.move(cx + 0.09, floor - 0.012, z1 - 0.016, () => portDoor(b, 0.115));
      // Le garde-corps de la terrasse.
      b.use(SHELLAC, { vary: 0, snow: 0.4 });
      for (const [x0, x1] of [[-0.33, -0.07], [0.24, 0.33]]) { b.tube([[cx + x0, 0.17, 0.33], [cx + x1, 0.17, 0.33]], 0.007, 4); for (let k = 0; k < (x1 - x0 > 0.2 ? 4 : 2); k++) { const x = lerp(x0, x1, k / (x1 - x0 > 0.2 ? 3 : 1)); b.tube([[cx + x, floor - 0.02, 0.33], [cx + x, 0.17, 0.33]], 0.005, 3); } }
    },
    roof: (b) => {
      b.move(cx, 0, 0, () => {
        roof.forEach((s, k) => {
          tiles(b, s, { rows: 10, wide: 0.095, thick: 0.016, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 10, moss: 0.4, seed: k * 2 + 0.7 }) });
          banded(b, s, k ? 0.32 : 0.28, k ? 0.72 : 0.68);
        });
        for (const u of [0, 1]) for (const s of roof) { const q = s === roof[0] ? u : 1 - u; wood(b, REDWOOD, 0.6); const [p, t] = [s(q, 0), s(q, 1.0)]; bar(b, [p[0], p[1] - 0.02, p[2]], [t[0] - p[0] * 0.09, t[1] + 0.085, t[2]], 0.026, 0.04, [0, 0, 1]); }
        b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, peak + 0.01, z0], [0, peak + 0.01, z1 + 0.14]], 0.018, 5);
      });
    },
    trade: (b) => {
      // Dans le séquoia, la cabane ronde des enfants ; une passerelle y mène depuis la mezzanine.
      sequoia(b, sx, sz, 0.062, 0.98, 1.5, 0.22, 3);
      perch(b, sx, deck, sz, 0.17, 0.055);
      footbridge(b, [cx + 0.2, deck + 0.01, sz + 0.02], [sx - 0.15, deck + 0.012, sz + 0.02], 0.035, 0.085, 6);
      b.move(sx, deck, sz, () => {
        b.use(SHELLAC, { vary: 0.01, snow: 0.3 }).lathe([[0.1, 0.005], [0.115, 0.08], [0.1, 0.18]], 12);
        b.use(LAMP, { glow: 2, snow: 0, vary: 0 }); for (const a of [-0.35, 0.55, 1.5]) b.turn(a, () => b.move(0, 0.065, 0.111, () => plate(b, disc(0.032, 0, 10), 0.006)));
        for (let k = 0; k < 10; k++) { if (k % 2) cream(b, 0); else team(b, 0); const at = (f: number, r: number, y: number): Vec3 => [Math.sin((f / 10) * TAU) * r, y, Math.cos((f / 10) * TAU) * r]; b.face([at(k, 0.155, 0.165), at(k + 1, 0.155, 0.165), at(k + 1, 0.06, 0.265), at(k, 0.06, 0.265)]).face([at(k + 1, 0.155, 0.16), at(k, 0.155, 0.16), at(k, 0.05, 0.2), at(k + 1, 0.05, 0.2)], 0.7); }
      });
    },
    decor: (b) => {
      // Une échelle de meunier, une chaise, un barbecue boule, des globes sur la terrasse.
      for (const s of [-1, 1]) b.use(REDWOOD[1], { vary: 0.03, snow: 0.4 }).tube([[sx - 0.02 + s * 0.035, -0.02, sz + 0.34], [sx - 0.02 + s * 0.035, deck + 0.02, sz + 0.155]], 0.009, 4);
      for (let k = 1; k < 6; k++) b.use(REDWOOD[2], { vary: 0.05, snow: 0.5 }).tube([[sx - 0.06, lerp(0, deck, k / 6), lerp(sz + 0.34, sz + 0.155, k / 6)], [sx + 0.02, lerp(0, deck, k / 6), lerp(sz + 0.34, sz + 0.155, k / 6)]], 0.008, 4);
      for (const x of [-0.3, 0.32]) globe(b, cx + x, 0.2, 0.33);
      b.move(cx - 0.18, floor, 0.22, () => b.turn(-0.3, () => {
        const seat: Spot = (u, v) => [(u - 0.5) * 0.08, 0.035 + 0.09 * Math.max(0, v) ** 2.2, 0.05 - v * 0.12];
        shell(b, seat, 2, 4, 0.006, () => b.use(MUSTARD, { vary: 0.02, snow: 0.5 }), () => b.use(REDWOOD[1], { vary: 0, snow: 0 }));
        for (const s of [-1, 1]) b.use(REDWOOD[1]).tube([[s * 0.035, 0, 0.05], [s * 0.03, 0.04, 0]], 0.005, 3);
      }));
      b.move(0.22, 0.02, 0.4, () => {
        b.use('#33302e', { snow: 0.2 }); for (let k = 0; k < 3; k++) b.tube([[Math.sin(k * 2.09) * 0.045, 0, Math.cos(k * 2.09) * 0.045], [Math.sin(k * 2.09) * 0.02, 0.09, Math.cos(k * 2.09) * 0.02]], 0.005, 3);
        b.use(MINT, { vary: 0, snow: 0.6 }).move(0, 0.12, 0, () => b.ball(0.05, 0.042, 0.05, { detail: 1 }));
      });
      fern(b, -0.5, 0.26, 0.9); fern(b, 0.36, 0.28, 0.8);
      rock(b, -0.56, 0.02, 0.05, 0.06);
    },
  };
})();

const hut6: Partial<Craft> = (() => {
  const [cx, cz] = [-0.1, -0.12];
  const line = (v: number): Flat => [0.36 + 0.075 * Math.sin(v * 2.5) - 0.2 * v ** 2.2, 0.02 + v * 0.72];
  return {
    base: (b) => {
      mossy(b, (a) => 0.63 + 0.015 * Math.sin(a * 3 + 1));
      spores(b, 0.6, 7);
      for (let k = 0; k < 3; k++) b.use(ALIVE[k], { vary: 0.04, snow: 0.7 }).move(cx + (k - 1) * 0.012, 0.03, 0.33 + k * 0.075, () => b.size(1.5, 1, 0.42, () => b.lathe([[0.1, -0.05], [0.1, 0.008], [0.09, 0.016], [0, 0.018]], 12)));
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // Une peau douce, et les troncs qui la tiennent, tressés.
        b.use('#d6ad7a', { vary: 0.01, snow: 0.3 }).lathe([0, 0.15, 0.35, 0.55, 0.75, 0.92].map((v): Flat => { const [r, y] = line(v); return [r * 0.955, v ? y : -0.15]; }), 22);
        const near = (k: number, n: number): boolean => Math.abs(((k / n + 0.03 + 0.5) % 1) - 0.5) < 0.085;
        braid(b, 11, line, 0.12, (v) => 0.038 - 0.014 * v, { from: (k) => (near(k, 11) ? 0.46 : 0), spin: 0.03 });
        for (let k = 0; k < 7; k++) { const a = ((k + 1) / 8) * TAU; const [s, c] = [Math.sin(a), Math.cos(a)]; b.use(mix(pick(b, ALIVE), MOSS[1], 0.25), { vary: 0.04, snow: 0.5 }).tube([[s * 0.35, 0.13, c * 0.35], [s * 0.44, 0.03, c * 0.44], [s * 0.5, -0.05, c * 0.5]], [0.036, 0.028, 0.01], 5); }
        for (const [u, y, r, lit] of [[0.15, 0.33, 0.066, 1], [0.32, 0.26, 0.055, 0], [0.5, 0.36, 0.066, 1], [0.68, 0.27, 0.055, 0], [0.86, 0.34, 0.066, 1], [0, 0.5, 0.05, 1]] as const) b.turn(u * TAU, () => b.move(0, y, line((y - 0.02) / 0.72)[0] + 0.018, () => b.pitch(-0.1, () => eye(b, r, !!lit))));
        b.move(0, 0.045, 0.375, () => grownDoor(b, 0.128, 0.05));
      });
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        // La coupole de feuilles, et l'anneau qui la ceint.
        foliage(b, [[0, 0.84, 0, 0.3, 0.72], [-0.2, 0.74, 0.08, 0.2, 0.75], [0.2, 0.75, 0.04, 0.2, 0.75], [0.02, 0.73, -0.2, 0.2, 0.75], [0.03, 0.72, 0.2, 0.17, 0.7]], 520, { reach: 0.42, size: 0.12, high: '#a8d860' });
        b.move(0, 0.65, 0, () => b.roll(0.05, () => halo(b, 0.44, 0.045, 20)));
        for (const [x, y, z, s] of [[0.13, 1.14, 0.1, 0.9], [-0.12, 1.17, -0.02, 1]]) b.move(x, y, z, () => b.size(s, s, s, () => { b.use(AMBER, { glow: 3, snow: 0, vary: 0 }).ball(0.026, 0.036, 0.026, { detail: 1 }); b.use(GOLD, { glow: 1, snow: 0.4, vary: 0 }).move(0, 0.026, 0, () => b.lathe([[0.028, 0], [0.02, 0.014], [0.004, 0.022], [0, 0.05]], 7)); }));
      });
    },
    trade: (b) => {
      // L'auvent rayé, devenu chapeau : un grand champignon abrite la terrasse.
      glowcap(b, 0.4, 0.02, 0.1, 0.2, 0.42, { stripes: 14, lean: 0.08, light: AMBER });
      glowcap(b, 0.36, 0.02, -0.18, 0.12, 0.26, { hue: '#d9c2ee', light: LILAC, lean: 0.12 });
    },
    decor: (b) => {
      glowcap(b, 0.24, 0.02, 0.38, 0.055, 0.1, { dots: 3, around: 9 });
      glowcap(b, 0.31, 0.02, 0.42, 0.036, 0.065, { dots: 2, around: 8, hue: '#d9c2ee', light: LILAC });
      glowcap(b, -0.42, 0.02, 0.3, 0.06, 0.12, { dots: 3, around: 9, lean: -0.1 });
      glowcap(b, -0.5, 0.02, 0.21, 0.04, 0.07, { dots: 2, around: 8, hue: '#d9c2ee', light: LILAC });
      // Deux tabourets, sous le chapeau.
      for (const [x, z] of [[0.3, 0.2], [0.5, 0.22]]) b.use(ALIVE[2], { vary: 0.05, snow: 0.6 }).move(x, 0.02, z, () => b.lathe([[0.03, -0.03], [0.022, 0.04], [0.04, 0.06], [0.036, 0.072], [0, 0.074]], 9));
      for (const [x, z] of [[-0.3, 0.42], [0.1, 0.5], [-0.55, -0.1]]) fern(b, x, z, 0.8, 0.02);
    },
  };
})();

// =========================================================== les foyers

/** La chouette du village, là où se dressait le totem ; `dye` lui donne la matière du jour. */
const perched = (b: Builder, dye: ReturnType<typeof graded> | null, y = 0.02, s = 0.95): Builder => b.move(-0.47, y, 0.31, () => b.turn(-0.12, () => b.size(s, s, s, () => (dye ? recast(b, dye, () => owl(b)) : owl(b)))));

const hearth2: Partial<Craft> = (() => {
  const [z0, w, d, floor, wall, eave, peak] = [-0.17, 0.88, 0.44, 0.08, 0.5, 0.43, 1.0];
  const roof = slopes(w + 0.2, d + 0.27, eave, peak, 0.025, 0.04);
  const porch = slopes(0.48, 0.68, 0.47, 0.88, 0.014);
  return {
    base: (b) => {
      glade(b, (a) => 0.69 + 0.02 * Math.sin(a * 3 + 1), { ferns: [0.27, 0.42, 0.6, 0.74], caps: [0.34], moss: 7 });
      b.move(0, 0, z0, () => {
        b.use('#4b3322', { vary: 0.03, snow: 0.3 });
        loft(b, oblong(w + 0.03, d + 0.03, 0.01), [[0, -0.3], [0, floor]]);
        for (const x of [-1, -0.33, 0.33, 1]) for (const z of [-1, 1]) b.use(TRUNK.mid, { vary: 0.07, snow: 0.4 }).move((x * w) / 2, 0, (z * d) / 2, () => b.lathe([[0.07, -0.3], [0.064, 0.04], [0.056, floor - 0.012]], 8, { smooth: false, rough: 0.05 }));
      });
      // Le plancher du porche, de poutres refendues.
      for (let k = 0; k < 6; k++) { wood(b, HEWN, 0.6); b.move(0, -0.2, 0.09 + k * 0.058, () => b.box(0.6 + (k % 2) * 0.03, 0.253, 0.053, { bevel: 0 })); }
      log(b, [-0.2, 0.01, 0.47], [0.2, 0.01, 0.47], 0.042, HEWN[1], 7);
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        hewn(b, w, d, floor, wall, 5);
        walls(b, w, d, (len, side) => {
          if (side % 2) {
            b.move(0, 0, -0.012, () => staves(b, len - 0.02, wall - 0.03, (x) => Math.max(wall - 0.02, peak - 0.06 - (Math.abs(x) / (d / 2 + 0.135)) * (peak - eave)), 8));
            b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.58, 0, () => plate(b, disc(0.062, 0, 12), 0.014));
            b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.596, 0.0155, () => b.face(disc(0.046, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
          } else for (const x of side ? [-0.26, 0, 0.26] : [-0.355, 0.355]) b.move(x, 0.22, 0.024, () => sash(b, 0.1, 0.12, { frame: HEWN[1], lit: side === 0 || x === 0, bars: [1, 1], edge: 0.022 }));
        });
      });
      b.move(0, 0.055, z0 + d / 2 + 0.022, () => roundDoor(b, 0.155, { frame: PATINA, sill: HEWN[2] }));
      // Le porche tient sur deux arbres fourchus, écorcés, cerclés de bronze.
      for (const s of [-1, 1]) {
        const x = s * 0.255;
        b.use(TRUNK.high, { vary: 0.04, snow: 0.3 }).tube([[x, -0.25, 0.36], [x + s * 0.008, 0.16, 0.355], [x, 0.33, 0.36]], [0.05, 0.036, 0.036], 8);
        for (const q of [-1, 1]) b.tube([[x, 0.3, 0.36], [x + q * 0.035, 0.38, 0.36], [x + q * 0.075, 0.475, 0.36]], [0.03, 0.024, 0.017], 6);
        b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(x, 0.105, 0.357, () => b.lathe([[0.04, 0], [0.047, 0.006], [0.046, 0.04], [0.038, 0.046]], 9));
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(x, 0.2, 0.357, () => b.lathe([[0.037, 0], [0.043, 0.005], [0.043, 0.06], [0.036, 0.065]], 9));
        balk(b, [x, 0.48, 0.03], [x, 0.48, 0.43], 0.044, 0.05);
      }
      balk(b, [-0.33, 0.5, 0.36], [0.33, 0.5, 0.36], 0.05, 0.06);
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.1 }).move(-0.24 + k * 0.06, 0.478, 0.385, () => plate(b, box(0.05, 0.044), 0.006));
      b.move(0, 0, 0.352, () => staves(b, 0.52, 0.52, (x) => Math.max(0.522, 0.825 - (Math.abs(x) / 0.34) * 0.41), 8, STAVE));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        roof.forEach((s, k) => tiles(b, s, { rows: 6, wide: 0.105, thick: 0.028, under: '#3b2818', paint: shingled(b, BARKED, { rows: 6, moss: 0.36, seed: 0.6 + k * 2.3 }) }));
        for (const x of [0.115, 0.885]) strap(b, roof, x, 0.13, 0.16, 0.046);
        for (const u of [0, 1]) verge(b, roof, u, 0.024, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
        for (const q of [-1, 1]) {
          mossRidge(b, [q * 0.14, peak + 0.022, 0], [q * (w / 2 + 0.14), peak + 0.062, 0], 0.036, 3);
          b.move(q * (w / 2 + 0.13), peak + 0.085, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => stag(b, 0.92)));
        }
      });
      b.move(0, 0, 0.17, () => b.turn(Math.PI / 2, () => {
        porch.forEach((s, k) => tiles(b, s, { rows: 4, wide: 0.1, thick: 0.026, under: '#3b2818', paint: shingled(b, BARKED, { rows: 4, moss: 0.3, seed: 2.1 + k }) }));
        verge(b, porch, 0, 0.022, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
        mossRidge(b, [-0.29, 0.9, 0], [0.2, 0.9, 0], 0.03, 2);
      }));
    },
    trade: (b) => {
      // Le vieux chêne : la halle s'est bâtie autour, il sort par le faîte.
      tree(b, 0, z0, 1.16, 0.3, { trunk: 0.085, count: 250, from: 0.82 });
      b.use(BARKED[2], { vary: 0.05, snow: 0.6 }).move(0, peak - 0.06, z0, () => b.lathe([[0.17, -0.03], [0.13, 0.06], [0.09, 0.1]], 9, { smooth: false, rough: 0.08 }));
      pennon(b, [0.03, 1.55, z0], 0.52, 0.014, 0.34);
      // La grande ramure de bronze, au fronton.
      recast(b, () => ['#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 }], () => b.move(0, 0.545, 0.375, () => antlers(b, 0.56)));
      perched(b, null);
      firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.125, 0);
      for (const s of [-1, 1]) b.move(HEARTH_FIRE[0] + s * 0.11, 0, HEARTH_FIRE[2] + 0.01, () => {
        b.use('#e0a24c', { glow: 1, snow: 0.2 }).tube([[0, 0.0, 0.05], [0, 0.17, 0.03], [s * 0.035, 0.215, 0.03]], [0.014, 0.011, 0.007], 5);
        b.tube([[0, 0.09, 0.04], [0, 0.07, -0.1]], 0.009, 4);
      });
    },
    decor: (b) => {
      cordwood(b, 0.6, -0.17, Math.PI / 2, 0.34, 0.22);
      log(b, [0.55, 0.045, 0.14], [0.67, 0.045, 0.3], 0.042, TRUNK.high, 7);
      jar(b, -0.6, 0.02, 1.0, '#b5602f');
      basket(b, -0.6, -0.12, 0.8, '#d9793a');
    },
  };
})();

const hearth3: Partial<Craft> = (() => {
  const z0 = -0.16;
  const [w, d, w1, d1, w2, d2] = [0.92, 0.58, 0.72, 0.4, 0.62, 0.32];
  const [low, mid, eave, peak] = [0.35, 0.52, 0.72, 1.2];
  const roof = slopes(w2 + 0.2, d2 + 0.22, eave - 0.05, peak, 0.05, 0.04);
  const portal = slopes(0.36, 0.42, 0.36, 0.86, 0.035);
  return {
    base: (b) => {
      glade(b, (a) => 0.695 + 0.015 * Math.sin(a * 3 + 1), { ferns: [0.25, 0.72], moss: 6, litter: 8 });
      b.use('#8f877b', { vary: 0.03, snow: 0.5 }).move(0, 0, z0, () => loft(b, oblong(w + 0.04, d + 0.04, 0.03), [[0.01, -0.3], [0.01, 0.045], [-0.01, 0.06]]));
      b.use('#a59c8e', { vary: 0.03, snow: 0.6 }).move(0, 0, 0.27, () => loft(b, oblong(0.44, 0.22, 0.03), [[0, -0.3], [0, 0.04], [-0.012, 0.052]]));
      rounds(b, [[0.02, 0.45, 0.075], [-0.03, 0.58, 0.066], [0.13, 0.53, 0.05]]);
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        walls(b, w1, d1, (len, side) => { staves(b, len, 0.05, () => mid, side % 2 ? 5 : 9, STAVE, false); b.move(side ? 0 : 0.24, 0.17, 0.004, () => sash(b, 0.1, 0.13, { frame: TAR[2], round: true, lit: true, bars: [1, 0] })); if (!side) b.move(-0.24, 0.17, 0.004, () => sash(b, 0.1, 0.13, { frame: TAR[2], round: true, lit: true, bars: [1, 0] })); });
        // La galerie qui fait le tour : un muret de planches, des colonnes, des arcs.
        walls(b, w, d, (len, side) => {
          const n = side % 2 ? 4 : 7;
          for (const [a, c] of side ? [[-1, 1]] : [[-1, -0.38], [0.38, 1]]) b.move(((a + c) / 2) * (len / 2), 0, -0.012, () => staves(b, ((c - a) * len) / 2, 0.055, () => 0.165, Math.round((c - a) * n * 0.75), TAR, false));
          b.use(STAVE[1], { vary: 0.03, snow: 0.4 });
          for (const [a, c] of side ? [[-1, 1]] : [[-1, -0.38], [0.38, 1]]) bar(b, [(a * len) / 2, 0.17, -0.01], [(c * len) / 2, 0.17, -0.01], 0.034, 0.018);
          for (let k = 0; k <= n; k++) {
            const x = (k / n - 0.5) * len;
            if (!side && Math.abs(x) < 0.17) continue;
            if (k < n) b.use(STAVE[2], { vary: 0.04, snow: 0.3 }).move(x, 0, -0.01, () => b.lathe([[0.02, 0.05], [0.017, 0.27], [0.028, 0.31]], 5));
            for (const s of [-1, 1]) if ((s > 0 && k < n) || (s < 0 && k)) b.use(STAVE[1], { vary: 0.03, snow: 0.2 }).move(x, 0, 0, () => (s > 0 ? strip(b, 0, 0.27, (len / n) * 0.45, 0.33, 0.026, 0.002) : strip(b, (-len / n) * 0.45, 0.33, 0, 0.27, 0.026, 0.002)));
          }
          b.use(STAVE[1], { vary: 0.03, snow: 0.3 });
          bar(b, [-len / 2, 0.335, -0.01], [len / 2, 0.335, -0.01], 0.036, 0.034);
        });
        // La claire-voie, ses croix de Saint-André.
        walls(b, w2, d2, (len, side) => {
          staves(b, len, mid - 0.06, () => eave, side % 2 ? 5 : 9);
          const n = side % 2 ? 2 : 4;
          for (let k = 0; k < n; k++) b.move(((k + 0.5) / n - 0.5) * len, mid + 0.055, 0.01, () => { b.use(GOLD, { glow: 1, vary: 0, snow: 0 }); plate(b, disc(0.038, 0, 10), 0.008); b.use((k + side) % 2 ? LAMP : GLASS, { glow: (k + side) % 2 ? 2 : 1, snow: 0, vary: 0 }).move(0, 0.009, 0.0095, () => b.face(disc(0.029, 0, 10).map(([x, y]): Vec3 => [x, y, 0]))); });
          if (side % 2) {
            staves(b, len, eave - 0.01, (x) => Math.max(eave, peak - 0.07 - (Math.abs(x) / (d2 / 2 + 0.11)) * (peak - eave)), 5);
            b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 });
            for (const s of [-1, 1]) timber(b, s * 0.07, eave + 0.04, -s * 0.03, eave + 0.22, 0.016, s > 0 ? 0.014 : 0.017);
          }
        });
      });
      // Le portail : un pignon étroit, sculpté de rinceaux dorés.
      b.move(0, 0, 0.2, () => {
        staves(b, 0.34, 0.04, (x) => 0.81 - (Math.abs(x) / 0.21) * 0.45, 7, STAVE);
        for (const q of [-1, 1]) b.turn((q * Math.PI) / 2, () => b.move(0, 0, 0.17, () => b.move(q * 0.09, 0, 0, () => staves(b, 0.2, 0.04, () => 0.42, 3, STAVE))));
        for (const s of [-1, 1]) {
          b.use(TAR[1], { vary: 0.04, snow: 0.3 }).move(s * 0.17, 0, 0.004, () => b.lathe([[0.034, -0.2], [0.034, 0.07], [0.026, 0.085], [0.024, 0.39], [0.036, 0.41], [0.036, 0.44]], 7));
          b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).tube([[s * 0.11, 0.42, 0.012], [s * 0.045, 0.47, 0.014], [s * 0.095, 0.54, 0.014], [s * 0.03, 0.6, 0.014], [s * 0.012, 0.68, 0.012]], [0.011, 0.011, 0.009, 0.008, 0.004], 4);
        }
        b.move(0, 0.055, 0.012, () => roundDoor(b, 0.14, { frame: TAR[1], sill: '#b0a898', metal: GOLD }));
      });
      for (const s of [-1, 1]) b.move(s * 0.31, 0.325, z0 + d / 2 + 0.035, () => hanging(b, 0.1, 0.2));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        pans(w + 0.12, w2 - 0.01, low - 0.04, mid + 0.05, 0.022, d + 0.12, d2 - 0.01).forEach((s, k) => {
          scales(b, s, { rows: 3, wide: 0.108, paint: shingled(b, TAR, { rows: 3, moss: 0.32, seed: k * 1.7 + 0.2 }) });
          b.use(TAR[2], { vary: 0.03, snow: 0.6 }).tube([-0.04, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.018, 0.015, 0.011], 4);
        });
        roof.forEach((s, k) => scales(b, s, { rows: 6, wide: 0.1, paint: shingled(b, TAR, { rows: 6, collar: 3, deep: 1, moss: 0.3, seed: k * 2.1 + 0.3 }) }));
        for (const u of [0, 1]) verge(b, roof, u, 0.02, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        for (const q of [-1, 1]) {
          coping(b, (f) => { const p = roof[0](q > 0 ? 0.62 + f * 0.38 : 0.38 - f * 0.38, 1); return [p[0], p[1] + 0.012, 0]; }, 4, 0.027, () => b.use(TAR[1], { vary: 0.08 }));
          b.move((q * (w2 + 0.2)) / 2, peak + 0.07, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => dragon(b, 1.05)));
        }
        // Le clocher, en trois sauts ; la cloche pend dans le premier.
        b.use(STAVE[2], { vary: 0.04, snow: 0.3 }).move(0, peak - 0.14, 0, () => b.box(0.22, 0.18, 0.22, { bevel: 0 }));
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(TAR[1], { vary: 0.05, snow: 0.3 }).move(x * 0.092, peak + 0.03, z * 0.092, () => b.box(0.028, 0.17, 0.028, { bevel: 0 }));
        b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0 }).move(0, peak + 0.07, 0, () => b.lathe([[0.055, 0], [0.042, 0.03], [0.034, 0.075], [0.012, 0.095], [0, 0.1]], 9));
        for (const s of pans(0.36, 0.14, peak + 0.17, peak + 0.31, 0.02)) tiles(b, s, { rows: 2, wide: 0.06, thick: 0.014, under: '#38271c', paint: shingled(b, TAR, { rows: 2, moss: 0 }) });
        b.use(STAVE[1], { vary: 0.04, snow: 0.3 }).move(0, peak + 0.29, 0, () => b.box(0.125, 0.1, 0.125, { bevel: 0 }));
        for (const s of pans(0.23, 0.012, peak + 0.37, peak + 0.8, 0.045)) tiles(b, s, { rows: 6, wide: 0.066, thick: 0.012, under: '#38271c', paint: (row) => { if (row === 2) team(b, 0); else if (row === 1 || row === 3) cream(b, 0); else b.use(pick(b, TAR), { vary: 0.07, snow: 1 }); } });
        pennon(b, [0, peak + 0.76, 0], 0.4, 0.011, 0.3);
      });
      b.move(0, 0, 0.11, () => b.turn(Math.PI / 2, () => {
        portal.forEach((s, k) => scales(b, s, { rows: 4, wide: 0.1, paint: shingled(b, TAR, { rows: 4, moss: 0.3, seed: 3 + k }) }));
        verge(b, portal, 0, 0.018, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        b.move(-0.18, 0.885, 0, () => b.turn(Math.PI, () => dragon(b, 0.85)));
      }));
    },
    trade: (b) => {
      perched(b, graded('#38261b', '#e2b271'), 0.05);
      b.use('#8f877b', { vary: 0.04, snow: 0.6 }).move(-0.47, 0, 0.31, () => b.lathe([[0.15, -0.2], [0.145, 0.045], [0.1, 0.055]], 10, { smooth: false }));
      hearthstone(b, { wall: '#8f877b', lip: '#b8ae9e', around: 12 });
    },
    decor: (b) => {
      tree(b, -0.42, -0.4, 0.94, 0.25, { count: 120, reach: 0.76, trunk: 0.062, lean: [0.02, 0.0] });
      stack(b, 0.6, 0.02, Math.PI / 2 + 0.2, 5, 0.85);
      fern(b, 0.61, 0.18, 0.8); fern(b, -0.26, 0.42, 0.8);
    },
  };
})();

const hearth4: Partial<Craft> = (() => {
  const [z0, w, d, floor, eave, peak] = [-0.17, 0.88, 0.42, 0.07, 0.6, 1.04];
  const [t, tz, stage] = [0.27, 0.055, 1.06];
  const roof = slopes(w + 0.12, d + 0.16, eave - 0.05, peak, 0.012);
  const gx = 0.295;
  const dormer = slopes(0.34, 0.3, 0.63, 0.98, 0.008);
  const plank = '#c99a62';
  const half = (y: number): number => Math.min(d / 2, (d / 2 + 0.08) * ((peak - 0.03 - y) / (peak - eave + 0.05)));
  return {
    base: (b) => {
      glade(b, (a) => 0.7 + 0.012 * Math.sin(a * 4 + 1), { ferns: [0.4, 0.72], soil: '#a27d50', moss: 5, litter: 8 });
      b.use('#8f877b', { vary: 0.03, snow: 0.5 }).move(0, 0, z0, () => loft(b, oblong(w, d, 0.01), [[0.015, -0.3], [0.015, floor]], false));
      // La véranda, d'un bout à l'autre ; deux marches devant la tour.
      for (let k = 0; k < 4; k++) b.use(k % 2 ? plank : '#b98a55', { vary: 0.05, snow: 0.6 }).move(0, -0.15, 0.066 + k * 0.046, () => b.box(w + 0.02, 0.15 + floor - 0.006, 0.043, { bevel: 0 }));
      for (let k = 0; k < 2; k++) b.use(k % 2 ? plank : '#b98a55', { vary: 0.05, snow: 0.6 }).move(0, -0.2, 0.27 + k * 0.06, () => b.box(0.38 + k * 0.06, 0.255 - k * 0.028, 0.06, { bevel: 0 }));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => walls(b, w, d, (len, side) => {
        lap(b, floor, side % 2 ? peak - 0.05 : eave, side % 2 ? 19 : 11, side % 2 ? half : () => len / 2);
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.014), floor, s * (len / 2 - 0.014), eave - 0.03, 0.028, 0.018);
        const n = side % 2 ? 2 : side ? 3 : 0;
        for (let k = 0; k < n; k++) for (const [y, h] of side === 2 ? [[0.25, 0.18]] : [[0.12, 0.16], [0.39, 0.13]]) b.move(((k + 0.5) / n - 0.5) * (len - 0.06), y, 0.012, () => sash(b, 0.08, h, { frame: LACE, lit: (k * 3 + side + (y > 0.3 ? 1 : 0)) % 3 === 0, bars: [1, 1] }));
        if (!side) for (const x of [-0.36, -0.23, 0.23, 0.36]) b.move(x, 0.1, 0.012, () => sash(b, 0.075, 0.2, { frame: LACE, lit: x * x < 0.1, round: true, bars: [1, 2] }));
        if (side % 2) b.move(0, 0.66, 0.01, () => sash(b, 0.08, 0.13, { frame: LACE, lit: true, round: true, bars: [1, 1] }));
      }));
      // La tour de l'horloge, tout en bois.
      b.move(0, 0, tz, () => {
        b.use('#8f877b', { vary: 0.03, snow: 0.5 });
        loft(b, oblong(t, t, 0.01), [[0.015, -0.3], [0.015, floor]], false);
        walls(b, t, t, (len, side) => {
          lap(b, side === 0 ? floor : 0.55, stage, side === 0 ? 18 : 9, () => len / 2, '#dcae6b');
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.013), floor, s * (len / 2 - 0.013), stage, 0.03, 0.018);
          timber(b, -len / 2, 0.56, len / 2, 0.56, 0.022, 0.019);
          if (side % 2 === 0) b.move(0, 0.63, 0.01, () => {
            b.use(LACE, { vary: 0.02, snow: 0.3 });
            plate(b, [[-0.066, -0.016], [0.066, -0.016], [0.066, 0.15], [0.04, 0.22], [0, 0.265], [-0.04, 0.22], [-0.066, 0.15]], 0.014);
            b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face([[-0.047, 0, 0.0155], [0.047, 0, 0.0155], [0.047, 0.145, 0.0155], [0.028, 0.195, 0.0155], [0, 0.23, 0.0155], [-0.028, 0.195, 0.0155], [-0.047, 0.145, 0.0155]]);
            b.use(LACE, { vary: 0, snow: 0 });
            timber(b, 0, 0, 0, 0.225, 0.01, 0.02);
            for (const y of [0.07, 0.14]) timber(b, -0.045, y, 0.045, y, 0.01, 0.02);
          });
        });
        // L'étage de l'horloge déborde, sur ses consoles.
        b.use(LACE, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(t, t, 0.01), [[0, stage - 0.05], [0.03, stage - 0.01], [0.03, stage + 0.01]], false);
        walls(b, t + 0.05, t + 0.05, (len) => { lap(b, stage + 0.01, stage + 0.24, 4, () => len / 2, '#dcae6b'); b.use(LACE, { vary: 0.02, snow: 0.3 }); for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.012), stage, s * (len / 2 - 0.012), stage + 0.24, 0.026, 0.017); b.move(0, stage + 0.125, 0.01, () => clock(b, 0.094)); }, [0, 1, 3]);
        b.turn(Math.PI, () => b.move(0, 0, t / 2 + 0.025, () => lap(b, stage + 0.01, stage + 0.24, 4, () => t / 2 + 0.025, '#dcae6b')));
        b.move(0, floor + 0.005, t / 2 + 0.01, () => roundDoor(b, 0.118, { frame: LACE, sill: plank, metal: GOLD }));
      });
      // Les colonnes tournées de la véranda, sa dentelle.
      for (const s of [-1, 1]) {
        for (const x of [0.2, 0.32, 0.44]) b.use(LACE, { vary: 0.02, snow: 0.4 }).move(s * x, 0, 0.215, () => b.lathe([[0.015, 0.04], [0.015, 0.11], [0.008, 0.13], [0.016, 0.3], [0.013, 0.355]], 5));
        for (const x of [0.2, 0.32]) lace(b, [s > 0 ? x : -x - 0.12, 0.36, 0.215], [s > 0 ? x + 0.12 : -x, 0.36, 0.215], 2, 0.055);
        b.use(LACE, { vary: 0.02, snow: 0.4 });
        bar(b, [s * 0.2, 0.15, 0.215], [s * 0.44, 0.15, 0.215], 0.012, 0.014);
        for (let k = 1; k < 6; k++) if (k !== 3) b.use(LACE, { vary: 0.02, snow: 0.2 }).move(s * (0.2 + k * 0.04), 0.06, 0.215, () => b.box(0.009, 0.09, 0.009, { bevel: 0 }));

      }
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        roof.forEach((s, k) => tiles(b, s, { rows: 7, wide: 0.084, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 7, collar: 4, moss: 0.2, seed: k * 1.9 + 0.5 }) }));
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.008, 0]; }, 9, 0.022, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
        for (const side of [1, -1]) b.turn((side * Math.PI) / 2, () => b.move(0, 0, (w + 0.12) / 2 + 0.004, () => {
          const [p, q]: Vec3[] = [[-(d / 2 + 0.08), eave - 0.045, 0], [0, peak + 0.012, 0]];
          lace(b, p, q, 5, 0.052); lace(b, q, [-p[0], p[1], 0], 5, 0.052);
          b.move(0, peak + 0.01, -0.004, () => sunburst(b, 0.13, 0.2));
        }));
        // Les deux pignons de façade, comme sur les maisons du bourg.
        for (const s of [-1, 1]) b.move(s * gx, 0, d / 2 - 0.11, () => {
          b.move(0, 0, 0.13, () => { lap(b, 0.55, 0.92, 8, (y) => Math.min(0.115, 0.15 * ((0.955 - y) / 0.33)), '#dcae6b'); b.move(0, 0.62, 0.01, () => sash(b, 0.075, 0.14, { frame: LACE, lit: true, round: true, bars: [1, 1] })); });
          b.turn(Math.PI / 2, () => { dormer.forEach((r, k) => tiles(b, r, { rows: 4, wide: 0.08, thick: 0.012, under: '#2f4234', paint: shingled(b, GREEN, { rows: 4, moss: 0.2, seed: k + s + 2 }) })); });
          b.move(0, 0, 0.174, () => { lace(b, [-0.15, 0.625, 0], [0, 0.99, 0], 4, 0.048); lace(b, [0, 0.99, 0], [0.15, 0.625, 0], 4, 0.048); b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, 0.97, 0, () => b.lathe([[0.01, -0.03], [0.008, 0.04], [0.016, 0.052], [0, 0.11]], 6)); });
        });
      });
      // Le toit de la véranda, de part et d'autre de la tour.
      for (const s of [-1, 1]) tiles(b, (u, v) => [s * 0.305 + (u - 0.5) * 0.34, lerp(0.375, 0.475, v), lerp(0.255, 0.035, v)], { rows: 3, wide: 0.07, thick: 0.012, under: '#2f4234', paint: () => b.use(pick(b, GREEN), { vary: 0.06, snow: 1 }) });
      // Le chapeau de sorcière.
      b.move(0, stage + 0.24, tz, () => {
        for (const s of pans(t + 0.17, 0.012, -0.02, 0.6, 0.12)) tiles(b, s, { rows: 8, wide: 0.075, thick: 0.013, under: '#2f4234', paint: (row) => { if (row === 3) team(b, 0); else if (row === 2 || row === 4) cream(b, 0); else b.use(pick(b, GREEN), { vary: 0.06, snow: 1 }); } });
        walls(b, t + 0.15, t + 0.15, (len) => lace(b, [-len / 2, -0.012, 0], [len / 2, -0.012, 0], 5, 0.045), [0, 1, 3]);
        b.use(GOLD, { glow: 1, snow: 0.3 }).move(0, 0.58, 0, () => b.lathe([[0.014, 0], [0.022, 0.02], [0.008, 0.04], [0, 0.05]], 7));
        pennon(b, [0, 0.58, 0], 0.36, 0.009, 0.3);
      });
    },
    trade: (b) => {
      b.move(-0.47, 0, 0.31, () => { b.use('#8f877b', { vary: 0.02, snow: 0.6 }); loft(b, round(0.14, 8, TAU / 16), [[0.012, -0.25], [0.012, 0.03], [-0.02, 0.045], [-0.02, 0.07], [-0.03, 0.08]]); });
      perched(b, graded('#6b3a1d', '#fbdc9c'), 0.075, 0.9);
      hearthstone(b, { wall: '#8f877b', lip: '#c3baab', around: 12 });
      // Le wagonnet de la coupe, sur ses rails de bois.
      b.move(0.585, 0, -0.12, () => {
        for (const x of [-0.035, 0.035]) b.use('#9a8f86', { glow: 1, vary: 0.03, snow: 0.4 }).move(x, 0.025, 0, () => b.box(0.012, 0.014, 0.6, { bevel: 0 }));
        for (let k = 0; k < 6; k++) b.use(TRUNK.mid, { vary: 0.07, snow: 0.6 }).move(0, 0.0, -0.25 + k * 0.1, () => b.box(0.14, 0.026, 0.034, { bevel: 0 }));
        b.use(IRON, { vary: 0.03, snow: 0.2 });
        for (const z of [-0.11, 0.11]) for (const x of [-0.035, 0.035]) b.move(x, 0.065, z, () => b.roll(Math.PI / 2, () => b.lathe([[0.028, -0.008], [0.028, 0.008], [0, 0.009]], 7)));
        b.use(plank, { vary: 0.05, snow: 0.4 }).move(0, 0.085, 0, () => b.box(0.12, 0.022, 0.34, { bevel: 0 }));
        for (const [x, y] of [[-0.036, 0.145], [0.036, 0.145], [0, 0.207]]) log(b, [x, y, -0.2], [x, y, 0.2], 0.037, pick(b, [TRUNK.mid, TRUNK.high]), 7);
        for (const z of [-0.1, 0.1]) b.use(IRON, { vary: 0.02, snow: 0.2 }).tube([[-0.066, 0.1, z], [-0.075, 0.17, z], [-0.02, 0.25, z], [0.02, 0.25, z], [0.075, 0.17, z], [0.066, 0.1, z]], 0.006, 4);
      });
    },
    decor: (b) => {
      tree(b, 0.37, -0.45, 0.98, 0.25, { count: 90, reach: 0.76, trunk: 0.062, lean: [-0.02, 0.04] });
      for (const s of [-1, 1]) gaslight(b, s * 0.235, 0.5, 0.33);
      rounds(b, [[0, 0.5, 0.07], [0.02, 0.63, 0.06]]);
      for (const [x, z, r] of [[-0.5, 0.12, 0.055], [-0.34, 0.27, 0.05]]) shrub(b, x, 0.05, z, r, 8, '#5f9440', '#a4c95a');
    },
  };
})();

const hearth5: Partial<Craft> = (() => {
  const [cx, z0, z1, peak] = [0.06, -0.5, 0.2, 1.42];
  const roof = aframe(0.47, 0.02, peak, z0, z1, 0.13);
  const half = (y: number): number => 0.47 * (1 - (y - 0.02) / (peak - 0.02)) - 0.014;
  const [wz, wx, wp] = [-0.17, 0.5, 0.86];
  const cross = aframe(0.3, 0.02, wp, 0, wx, 0.07);
  const [sx, sz, deck] = [-0.48, -0.08, 0.62];
  return {
    base: (b) => {
      glade(b, (a) => 0.7 + 0.012 * Math.sin(a * 2 + 2), { ferns: [0.3, 0.58, 0.8], caps: [0.64], soil: '#93744d', moss: 9 });
      b.use('#8a7f74', { vary: 0.03, snow: 0.4 }).move(cx, 0, -0.14, () => loft(b, oblong(0.9, 0.68, 0.02), [[0, -0.3], [0, 0.035]]));
      for (let k = 0; k < 11; k++) { wood(b, REDWOOD, 0.7); b.move(k > 7 ? 0.02 : cx, 0.03, z0 + 0.05 + k * 0.078, () => b.box(k > 7 ? 0.7 : 0.92, 0.036, 0.073, { bevel: 0 })); }
      // Des tranches de séquoia, posées en gué.
      rounds(b, [[0.0, 0.44, 0.1], [-0.12, 0.6, 0.075]], 0.012, '#c98a5e', '#7a3f28');
    },
    walls: (b) => {
      b.move(cx, 0, z1 - 0.02, () => gable(b, 0.066, peak - 0.06, half, [0.5, 0.82, 1.1], 6, { lit: (r, k) => (r === 0 && k > 0 && k < 5) || (r === 1 && (k === 1 || k === 4)) || (r === 2 && k === 2) }));
      b.move(cx, 0, z0 + 0.03, () => b.turn(Math.PI, () => {
        staves(b, half(0.06) * 2, 0.06, (x) => Math.max(0.065, peak - 0.07 - Math.abs(x) * ((peak - 0.02) / 0.47)), 11, REDWOOD);
        for (const [x, y] of [[-0.12, 0.3], [0.12, 0.3], [0, 0.68]]) b.move(x, y, 0.006, () => sash(b, 0.13, 0.16, { frame: SHELLAC, lit: x >= 0, bars: [1, 0] }));
      }));
      // L'aile, un A plus bas, verre au bout.
      b.move(cx, 0, wz, () => b.turn(Math.PI / 2, () => b.move(0, 0, wx - 0.02, () => gable(b, 0.066, wp - 0.05, (y) => 0.3 * (1 - (y - 0.02) / (wp - 0.02)) - 0.012, [0.42], 4, { lit: (r, k) => r === 0 && k < 2 }))));
      b.move(0, 0.066, z1 - 0.012, () => portDoor(b, 0.14));
    },
    roof: (b) => {
      const beam = (sides: readonly Spot[], out: number): void => { for (const u of [0, 1]) for (const s of sides) { const q = s === sides[0] ? u : 1 - u; wood(b, REDWOOD, 0.6); const [p, t] = [s(q, 0), s(q, 1)]; bar(b, [p[0], p[1] - 0.03, p[2]], [t[0] - p[0] * out, t[1] + out * (t[1] - p[1]), t[2]], 0.03, 0.046, [0, 0, 1]); } };
      b.move(cx, 0, 0, () => {
        roof.forEach((s, k) => {
          tiles(b, s, { rows: 11, wide: 0.115, thick: 0.017, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 11, moss: 0.36, seed: k * 2 + 1.1 }) });
          banded(b, s, k ? 0.1 : 0.62, k ? 0.38 : 0.9, 0.05, 0.97, 0.028);
        });
        beam(roof, 0.1);
        b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, peak + 0.012, z0], [0, peak + 0.012, z1 + 0.13]], 0.02, 5);
        b.move(0, 0, wz, () => b.turn(Math.PI / 2, () => {
          cross.forEach((s, k) => tiles(b, s, { rows: 7, wide: 0.115, thick: 0.017, under: '#4b3322', from: 0, to: 1, paint: shingled(b, CEDAR, { rows: 7, moss: 0.36, seed: k * 2 + 3.2 }) }));
          beam(cross, 0.1);
          b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, wp + 0.012, 0], [0, wp + 0.012, wx + 0.07]], 0.017, 5);
        }));
        // L'enseigne : une étoile au croisement des poutres.
        b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[0, peak, z1 + 0.13], [0, peak + 0.33, z1 + 0.13]], [0.012, 0.007], 5);
        b.move(0, peak + 0.36, z1 + 0.13, () => starburst(b, 0.105, 12));
      });
    },
    trade: (b) => {
      // L'auvent rayé s'envole devant la porte.
      const wing: Spot = (u, v) => { const q = u * 2 - 1; return [q * (0.27 + 0.05 * (1 - v)), 0.4 + 0.1 * Math.abs(q) ** 1.6 - 0.035 * v, lerp(0.45, 0.19, v)]; };
      shell(b, wing, 9, 2, 0.022, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(REDWOOD[2], { vary: 0, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.3 }));
      for (const s of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[s * 0.2, 0.02, 0.36], [s * 0.235, 0.43, 0.41]], [0.01, 0.008], 5);
      // Le vieux séquoia, sa plate-forme, et la passerelle qui entre dans la grande salle.
      sequoia(b, sx, sz, 0.074, 1.02, 1.84, 0.24, 4);
      perch(b, sx, deck, sz, 0.16, 0.07);
      footbridge(b, [sx + 0.14, deck + 0.01, sz + 0.02], [cx - half(deck) - 0.0, deck + 0.02, sz + 0.02], 0.03, 0.1, 6);
      b.move(cx - half(deck) - 0.012, deck + 0.02, sz + 0.02, () => { b.use(DARK, { snow: 0, vary: 0 }).move(0.03, 0.075, 0, () => b.box(0.1, 0.17, 0.13, { bevel: 0, middle: true })); b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(-0.022, 0.075, 0, () => b.box(0.004, 0.13, 0.1, { bevel: 0, middle: true })); wood(b, REDWOOD); b.move(-0.01, 0.165, 0, () => b.box(0.12, 0.018, 0.17, { bevel: 0 })); });
      b.use('#8a7f74', { vary: 0.03, snow: 0.6 }).move(-0.47, 0, 0.31, () => b.lathe([[0.145, -0.2], [0.145, 0.035], [0.12, 0.045]], 14));
      perched(b, graded('#7a3f28', '#ffe9c6'), 0.04, 0.92);
      hearthstone(b, { wall: '#7d7268', lip: SHELLAC, around: 14 });
    },
    decor: (b) => {
      // Une échelle, des globes, une banquette ronde, un lampion à la plate-forme.
      for (const s of [-1, 1]) b.use(REDWOOD[1], { vary: 0.03, snow: 0.4 }).tube([[sx - 0.02 + s * 0.038, -0.02, sz + 0.24], [sx - 0.02 + s * 0.038, deck + 0.03, sz + 0.145]], 0.01, 4);
      for (let k = 1; k < 7; k++) { const [y, z] = [lerp(0, deck, k / 7), lerp(sz + 0.24, sz + 0.145, k / 7)]; b.use(REDWOOD[2], { vary: 0.05, snow: 0.5 }).tube([[sx - 0.06, y, z], [sx + 0.02, y, z]], 0.008, 4); }
      for (const [x, z] of [[-0.27, 0.44], [0.2, 0.57]]) { b.use(SHELLAC, { vary: 0, snow: 0.4 }).move(x, 0, z, () => b.lathe([[0.022, -0.05], [0.02, 0.025], [0.007, 0.035], [0.006, 0.14]], 6)); globe(b, x, 0.165, z, 0.034); }
      b.move(0.62, 0.02, 0.18, () => b.turn(-1.1, () => {
        const back: Spot = (u, v) => [(u - 0.5) * 0.2, 0.045 + 0.1 * Math.max(0, v) ** 2, 0.045 - v * 0.09];
        shell(b, back, 3, 4, 0.008, () => b.use(MUSTARD, { vary: 0.02, snow: 0.5 }), () => b.use(REDWOOD[1], { vary: 0, snow: 0 }));
        for (const s of [-1, 1]) b.use(REDWOOD[1]).tube([[s * 0.08, -0.02, 0.04], [s * 0.07, 0.05, 0]], 0.006, 3);
      }));
      fern(b, 0.62, -0.3, 1); fern(b, -0.62, 0.05, 0.9);
    },
  };
})();

const hearth6: Partial<Craft> = (() => {
  const cz = -0.12;
  // Un tronc large comme une maison : évasé au pied, il se resserre et porte la ramure.
  const line = (v: number): Flat => [0.2 + 0.235 * (1 - v) ** 1.25 + 0.05 * Math.exp(-v * 9), 0.02 + v * 1.16];
  const skin = drumOf(line);
  return {
    base: (b) => {
      mossy(b, (a) => 0.7 + 0.012 * Math.sin(a * 3 + 1));
      spores(b, 0.68, 8);
      for (let k = 0; k < 3; k++) b.use(ALIVE[k], { vary: 0.04, snow: 0.7 }).move((k - 1) * 0.014, 0.03, 0.42 + k * 0.085, () => b.size(1.5, 1, 0.42, () => b.lathe([[0.12, -0.05], [0.12, 0.01], [0.108, 0.02], [0, 0.022]], 13)));
    },
    walls: (b) => b.move(0, 0, cz, () => {
      // Entre les brins, l'ambre : tout le tronc est une lanterne.
      for (let j = 0; j < 7; j++) for (let i = 0; i < 18; i++) {
        const [v0, v1] = [j / 7, (j + 1) / 7];
        const on = (i * 5 + j * 7) % 11 < 4 && j > 1;
        b.use(on ? LAMP : j < 2 ? '#c79a68' : '#e0b67c', { glow: on ? 2 : 0, vary: 0.02, snow: 0 }).face([[i, v0], [i + 1, v0], [i + 1, v1], [i, v1]].map(([k, v]) => { const p = skin(k / 18, v); return [p[0] * 0.95, v ? p[1] : -0.2, p[2] * 0.95] as Vec3; }));
      }
      const gate = (k: number, n: number): boolean => Math.abs(((k / n + 0.02 + 0.5) % 1) - 0.5) < 0.1;
      braid(b, 11, line, 0.17, (v) => 0.044 - 0.018 * v, { from: (k) => (gate(k, 11) ? 0.36 : 0), spin: 0.02, steps: 6 });
      // Les racines, dont deux font une arche de part et d'autre du seuil.
      for (let k = 0; k < 9; k++) {
        const a = ((k + 1) / 10) * TAU;
        const [s, c] = [Math.sin(a), Math.cos(a)];
        const far = 0.6 + (k % 2) * 0.05;
        b.use(mix(pick(b, ALIVE), MOSS[1], 0.25), { vary: 0.04, snow: 0.5 }).tube([[s * 0.4, 0.2, c * 0.4], [s * 0.5, 0.09, c * 0.5], [s * far, 0.03, c * far * 0.95], [s * (far + 0.07), -0.05, c * (far + 0.05)]], [0.05, 0.042, 0.028, 0.01], 6);
      }
      for (const [u, y, r, lit] of [[0.12, 0.5, 0.07, 1], [0.27, 0.36, 0.062, 0], [0.4, 0.6, 0.066, 1], [0.62, 0.45, 0.062, 1], [0.88, 0.5, 0.07, 1], [0, 0.6, 0.078, 1]] as const) b.turn(u * TAU, () => b.move(0, y, line((y - 0.02) / 1.16)[0] + 0.026, () => b.pitch(-0.2, () => eye(b, r, !!lit))));
      b.move(0, 0.045, 0.43, () => grownDoor(b, 0.15, 0.06));
      b.use(ALIVE[1], { vary: 0.04, snow: 0.4 }).tube([[-0.21, 0.02, 0.4], [-0.2, 0.22, 0.42], [-0.11, 0.38, 0.41], [0.02, 0.42, 0.39], [0.13, 0.37, 0.41], [0.2, 0.22, 0.42], [0.21, 0.02, 0.4]], [0.05, 0.044, 0.04, 0.036, 0.04, 0.044, 0.05], 6);
    }),
    roof: (b) => b.move(0, 0, cz, () => {
      // Trois étages de feuilles, des lampions sous chacun.
      for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.4; bough(b, [Math.sin(a) * 0.16, 1.1, Math.cos(a) * 0.16], [Math.sin(a) * 0.34, 1.26, Math.cos(a) * 0.34], 0.045, 0.03, ALIVE[1]); }
      foliage(b, [[0, 1.6, 0, 0.23, 0.85], [-0.24, 1.33, 0.12, 0.2, 0.75], [0.25, 1.36, 0.05, 0.2, 0.75], [0.02, 1.35, -0.24, 0.21, 0.75], [0.04, 1.28, 0.24, 0.17, 0.7]], 430, { reach: 0.6, size: 0.125, high: '#a8d860' });
      b.move(0, 0.87, 0, () => b.roll(0.05, () => halo(b, 0.5, 0.06, 22)));
      for (const [x, y, z] of [[-0.3, 1.1, 0.24], [0.33, 1.13, 0.16], [0.12, 1.06, 0.36], [-0.34, 1.12, -0.12], [0.24, 1.12, -0.3]]) { b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube([[x, y + 0.14, z], [x, y + 0.04, z]], 0.004, 3); b.use(AMBER, { glow: 3, snow: 0, vary: 0 }).move(x, y, z, () => b.lathe([[0, -0.045], [0.034, -0.01], [0.026, 0.03], [0, 0.044]], 7)); }
    }),
    trade: (b) => {
      const alive = graded('#6d4c33', '#f7e2b4');
      perched(b, (color, stuff) => (color === '#2a1c16' ? [AQUA, { glow: 3, snow: 0, vary: 0 }] : alive(color, stuff)), 0.02, 0.95);
      hearthstone(b, { wall: ALIVE[1], lip: GOLD, skin: { glow: 0 }, wood: ALIVE[0], around: 16 });
    },
    decor: (b) => {
      // Des champignons en tablettes montent en vis autour du tronc : l'escalier du guetteur.
      b.move(0, 0, cz, () => { for (let k = 0; k < 7; k++) { const u = 0.17 + k * 0.045; const y = 0.16 + k * 0.095; const q = line((y - 0.02) / 1.16)[0] + 0.045; shelf(b, Math.sin(u * TAU) * q, y, Math.cos(u * TAU) * q, 0.085 - k * 0.004, k % 2 ? '#f0d3a0' : '#e6b26a', 3); } });
      glowcap(b, -0.56, 0.02, 0.02, 0.1, 0.24, { lean: -0.1, hue: '#d9c2ee', light: LILAC });
      glowcap(b, -0.6, 0.02, 0.16, 0.055, 0.12, { dots: 3, around: 9 });
      glowcap(b, 0.62, 0.02, 0.12, 0.08, 0.17, { lean: 0.1, dots: 4, around: 11 });
      glowcap(b, 0.26, 0.02, 0.5, 0.045, 0.085, { dots: 3, around: 8, hue: '#d9c2ee', light: LILAC });
      for (const [x, z] of [[0.58, -0.3], [-0.26, 0.52]]) fern(b, x, z, 0.9, 0.02);
    },
  };
})();

// ============================================================ les champs

/** Le bord du champ, le même que sur la prairie. */
const RIM = (a: number): number => 0.735 + 0.045 * Math.sin(a * 2 + 0.7) + 0.03 * Math.sin(a * 3 + 2.2);
/** Une place au bord du champ, tournée vers le milieu ; `u` en tours, 0 devant, un quart à droite. */
const inward = (b: Builder, u: number, r: number, draw: () => void): Builder => b.move(Math.sin(u * TAU) * r, 0, Math.cos(u * TAU) * r, () => b.turn(u * TAU + Math.PI, draw));
/** La vieille souche du milieu, où trône la grande ruche. */
function stump(b: Builder, r = 0.165, h = 0.12, rind: string = '#80583a', cut = '#dcb27a'): void {
  b.use(rind, { vary: 0.04, snow: 0.4 }).lathe([[r * 1.5, -0.05], [r * 1.12, 0.035], [r, h]], 12, { smooth: false, rough: 0.08 });
  b.use(cut, { vary: 0.02, snow: 0.9 }).lathe([[r, h], [r * 0.72, h + 0.004], [0, h + 0.006]], 12, { rough: 0.04 });
  for (const q of [0.32, 0.62, 0.84]) b.use(mix(cut, '#8a5a2a', 0.35), { vary: 0.03, snow: 0.9 }).lathe([[r * q, h + 0.0045], [r * q + 0.012, h + 0.0065]], 12);
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.2; b.use(mix(rind, MOSS[0], k % 2 ? 0.1 : 0.45), { vary: 0.07, snow: 0.4 }).tube([[Math.sin(a) * r, 0.05, Math.cos(a) * r], [Math.sin(a + 0.1) * r * 1.42, 0.03, Math.cos(a + 0.1) * r * 1.42], [Math.sin(a + 0.2) * r * 1.78, 0, Math.cos(a + 0.2) * r * 1.78]], [0.04, 0.026, 0.008], 5); }
}
/** Une ruche de paille, boudin sur boudin, l'entrée vers +z ; `own` : les rangs à la couleur du joueur. */
function skep(b: Builder, s = 1, o: { rows?: number; around?: number; own?: readonly number[]; low?: string; high?: string; board?: string } = {}): void {
  const { rows = 5, around = 8, own = [], low = '#d9a548', high = '#edc268', board = WOOD_PALE } = o;
  const wide = (q: number): number => 0.125 * Math.cos((q / rows) ** 1.7 * 1.22);
  const h = 0.238 / rows;
  b.size(s, s, s, () => {
    for (let q = 0; q < rows; q++) {
      const [r, t] = [wide(q), wide(q + 0.85)];
      const mine = own.includes(q);
      b.use(mine ? WHITE : own.includes(q - 1) && own.includes(q + 1) ? CREAM : q % 2 ? high : low, { tint: mine ? 1 : 0, vary: 0.04, snow: 0.8 }).move(0, q * h, 0, () => b.lathe([[r * 0.97, 0], [r + 0.006, h * 0.48], [t * 0.97, h * 1.04]], around));
    }
    b.use(mix(low, '#8a5a1c', 0.25), { vary: 0.05, snow: 0.9 }).move(0, 0.232, 0, () => b.lathe([[0.05, 0], [0.018, 0.022], [0.027, 0.038], [0, 0.052]], 7));
    b.use('#3b2616', { snow: 0, vary: 0 }).move(0, 0.034, 0.121, () => b.ball(0.03, 0.023, 0.014, { detail: 0 }));
    b.use(board, { vary: 0.05, snow: 0.6 }).move(0, -0.004, 0.145, () => b.box(0.085, 0.012, 0.055, { bevel: 0 }));
  });
}
/** Un tronc creux dressé, ses trous d'envol, son chapeau d'écorce. */
function trunkHive(b: Builder, s = 1, own = true): void {
  b.size(s, s, s, () => {
    b.use('#8a6040', { vary: 0.05, snow: 0.4 }).lathe([[0.108, -0.04], [0.094, 0.05], [0.089, 0.22], [0.095, 0.34]], 9, { smooth: false, rough: 0.05 });
    for (const y of [0.12, 0.19]) b.use('#2d1c12', { snow: 0, vary: 0 }).move(0, y, 0.086, () => b.ball(0.018, 0.022, 0.01, { detail: 0 }));
    if (own) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.3 }).move(0, 0.245, 0, () => b.lathe([[0.09, 0], [0.1, 0.006], [0.102, 0.05], [0.093, 0.056]], 9));
    b.use('#5a3d28', { vary: 0.06, snow: 1 }).move(0, 0.33, 0, () => b.lathe([[0.02, 0.0], [0.158, -0.012], [0.15, 0.012], [0.075, 0.105], [0, 0.135]], 8, { smooth: false, rough: 0.07 }));
    b.move(-0.045, 0.405, 0.03, () => pad(b, 0.062, 0.02));
  });
}
/** Un petit champignon des couches : un pied, un chapeau. */
const button = (b: Builder, x: number, y: number, z: number, r: number, hue: string, glow: 0 | 2 | 3 = 0): Builder => b.move(x, y, z, () => {
  b.use('#f3e8d4', { snow: 0.2 }).lathe([[r * 0.42, -0.008], [r * 0.34, r * 0.95]], 4);
  b.use(hue, { vary: 0.08, snow: glow ? 0 : 0.6, glow }).lathe([[r * 0.3, r * 0.72], [r, r * 0.8], [r * 0.72, r * 1.45], [0, r * 1.75]], 6);
});
const FUNGI = ['#d9793a', '#f0dcb4', '#b9683c'] as const;
/** Un rondin où poussent des champignons. */
function mushlog(b: Builder, from: Vec3, to: Vec3, r: number, n: number, hues: readonly string[] = FUNGI): void {
  log(b, from, to, r, pick(b, [TRUNK.mid, TRUNK.high]), 7);
  const d = unit(sub(to, from));
  const side = unit(cross([0, 1, 0], d));
  for (let k = 0; k < n; k++) {
    const p = along(from, to, (k + 0.6) / (n + 0.2));
    const a = ((k % 3) - 1) * 0.75;
    button(b, p[0] + side[0] * Math.sin(a) * r, p[1] + Math.cos(a) * r - 0.004, p[2] + side[2] * Math.sin(a) * r, 0.024 + (k % 2) * 0.007, hues[k % hues.length]);
  }
}
/** Une claie : un plateau de lattes, ses champignons ou ses baies en rang. */
function tray(b: Builder, w: number, d: number, cols: number, rows: number, hues: readonly string[], o: { round?: boolean; r?: number; frame?: string; bed?: string; glow?: 0 | 2 | 3 } = {}): void {
  const { round: ball = false, r = 0.026, frame = WOOD, bed = '#d2ab74', glow = 0 } = o;
  b.use(bed, { vary: 0.05, snow: 0.5 }).box(w, 0.014, d, { bevel: 0 });
  for (const s of [-1, 1]) { b.use(frame, { vary: 0.05, snow: 0.4 }).move(0, -0.004, (s * d) / 2, () => b.box(w + 0.03, 0.03, 0.016, { bevel: 0 })); b.move((s * w) / 2, -0.004, 0, () => b.box(0.016, 0.03, d, { bevel: 0 })); }
  for (let k = 0; k < cols * rows; k++) {
    const [x, z] = [((k % cols) + 0.5 - cols / 2) * ((w - 0.02) / cols) + (b.random() - 0.5) * 0.012, (Math.floor(k / cols) + 0.5 - rows / 2) * ((d - 0.02) / rows) + (b.random() - 0.5) * 0.01];
    b.use(hues[(k * 2 + Math.floor(k / cols)) % hues.length], { vary: 0.08, snow: glow ? 0 : 0.5, glow }).move(x, 0.014, z, () => b.lathe(ball ? [[r * 0.7, 0], [r * 0.95, r * 0.7], [0, r * 1.6]] : [[r, 0], [r * 0.85, r * 0.6], [0, r]], 6));
  }
}
/** Un buisson et ses baies. */
function bush(b: Builder, x: number, y: number, z: number, r: number, fruit: string, o: { n?: number; fruits?: number; low?: string; high?: string; big?: number; glow?: 0 | 2 | 3 } = {}): void {
  const { n = 20, fruits = 9, low = '#47742f', high = '#8cc04f', big = 0.02, glow = 0 } = o;
  shrub(b, x, y + r * 0.6, z, r, n, low, high, 0.9);
  for (let k = 0; k < fruits; k++) {
    const up = 1 - (1.2 * (k + 0.6)) / fruits;
    const [a, f] = [k * 2.4 + 0.5, Math.sqrt(1 - up * up)];
    b.use(fruit, { vary: 0.08, snow: glow ? 0 : 0.4, sway: 0.01, glow }).move(x + Math.cos(a) * f * r * 1.02, y + r * (0.6 + up * 0.95), z + Math.sin(a) * f * r * 1.02, () => b.lathe([[0, -big], [big, 0], [0, big]], 5));
  }
}
/** Des abeilles autour de la ruche du milieu. */
function bees(b: Builder, n: number, y = 0.34, r = 0.2): void {
  for (let k = 0; k < n; k++) {
    const [x, h, z] = [Math.sin(k * 2.4) * (r + (k % 3) * 0.03), y + ((k * 0.37) % 1) * 0.22, Math.cos(k * 2.4) * (r + (k % 3) * 0.03)];
    b.use(k % 2 ? '#ffc62e' : '#4a3320', { sway: 0.35, snow: 0, vary: 0.02 }).move(x, h, z, () => b.lathe([[0, -0.011], [0.012, 0], [0, 0.011]], 4));
    for (const s of [-1, 1]) b.use('#fffdf4', { sway: 0.35, snow: 0 }).blade([x, h + 0.008, z], [s, 0.7, -0.3], 0.026, 0.016, [0, 1, 0], 1);
  }
}

const field2: Partial<Craft> = {
  base: (b) => {
    glade(b, RIM, { ferns: [0.02, 0.19, 0.34, 0.5, 0.66, 0.83], caps: [0.98], moss: 9, litter: 22, soil: '#7e6a3f' });
    stump(b);
  },
  walls: (b) => {
    // Deux ruchers couverts : un banc de poutres, trois ruches, un toit d'écorce sur des troncs fourchus.
    for (const [q, u] of [0.4, 0.6].entries()) inward(b, u, 0.63, () => {
      for (const x of [-0.215, 0.215]) {
        for (const z of [-0.085, 0.085]) pole(b, [x, -0.2, z], [x, 0.42, z], 0.022, TRUNK.high, { around: 6, tip: 'none' });
        b.use(TRUNK.mid, { vary: 0.06, snow: 0.4 }).move(x * 0.62, -0.1, 0, () => b.lathe([[0.064, 0], [0.056, 0.2]], 7, { smooth: false }));
        b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(x, 0.3, 0.085, () => b.lathe([[0.024, 0], [0.029, 0.004], [0.029, 0.026], [0.023, 0.03]], 7));
      }
      balk(b, [-0.26, 0.115, 0.045], [0.26, 0.115, 0.045], 0.088, 0.04);
      balk(b, [-0.26, 0.115, -0.045], [0.26, 0.115, -0.045], 0.088, 0.04);
      for (const [k, x] of [-0.145, 0, 0.145].entries()) b.move(x, 0.137, 0, () => skep(b, 0.52 + ((k + q) % 2) * 0.05, { rows: 4, around: 7, own: k === 1 ? [1] : [] }));
      for (const z of [-0.085, 0.085]) balk(b, [-0.27, 0.425, z], [0.27, 0.425, z], 0.036, 0.036);
    });
    for (const [u, s] of [[0.715, 0.8], [0.775, 0.68]]) inward(b, u, 0.6, () => trunkHive(b, s));
  },
  roof: (b) => {
    const roof = slopes(0.58, 0.31, 0.415, 0.62, 0.012);
    for (const [q, u] of [0.4, 0.6].entries()) inward(b, u, 0.63, () => {
      roof.forEach((s, k) => tiles(b, s, { rows: 3, wide: 0.1, thick: 0.02, under: '#3b2818', paint: shingled(b, BARKED, { rows: 3, moss: 0.42, seed: q * 1.3 + k * 2 }) }));
      strap(b, roof, 0.5, 0.22, 0.12, 0.032);
      mossRidge(b, [-0.31, 0.628, 0], [0.31, 0.628, 0], 0.024, 3);
    });
  },
  trade: (b) => {
    // La grande ruche du village, cerclée à la couleur du joueur.
    b.move(0, 0.124, 0, () => b.turn(0.15, () => skep(b, 1.36, { rows: 7, around: 11, own: [2, 4] })));
    bees(b, 9);
    // Le chaudron de bronze où l'on fond la cire, sur son trépied.
    inward(b, 0.245, 0.585, () => {
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; pole(b, [Math.sin(a) * 0.13, -0.05, Math.cos(a) * 0.13], [Math.sin(a) * 0.012, 0.4, Math.cos(a) * 0.012], 0.013, WOOD_DARK, { around: 5 }); }
      b.use(ROPE, { snow: 0.2 }).tube([[0, 0.385, 0], [0, 0.235, 0]], 0.006, 4);
      b.use('#c9853a', { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.11, 0, () => b.lathe([[0, 0], [0.066, 0.022], [0.086, 0.07], [0.076, 0.112], [0.088, 0.12], [0.07, 0.112]], 11));
      b.use('#f0b03a', { glow: 1, vary: 0.02, snow: 0 }).move(0, 0.21, 0, () => b.lathe([[0.075, 0], [0, 0.002]], 9));
      b.use('#4d4139', { snow: 0 }).move(0, 0.02, 0, () => b.lathe([[0.09, 0], [0, 0.02]], 8));
      for (let k = 0; k < 3; k++) pole(b, [Math.cos(k * 2.1) * 0.08, 0.03, Math.sin(k * 2.1) * 0.08], [0, 0.08, 0], 0.014, '#5d4230', { around: 4 });
      jar(b, 0.17, 0.02, 0.72, '#e8a83a'); jar(b, -0.16, -0.03, 0.8, '#b5602f');
    });
    // Les claies : champignons en haut, baies en bas.
    inward(b, 0.115, 0.6, () => {
      for (const x of [-0.17, 0.17]) for (const z of [-0.08, 0.08]) pole(b, [x, -0.12, z], [x, 0.23 + (z < 0 ? 0.05 : 0), z], 0.013, WOOD_DARK, { around: 5 });
      b.move(0, 0.1, 0, () => b.pitch(0.05, () => tray(b, 0.37, 0.18, 6, 3, ['#d8344a', '#d8344a', '#4b4f9e'], { round: true, r: 0.021 })));
      b.move(0, 0.225, 0, () => b.pitch(0.24, () => tray(b, 0.37, 0.18, 6, 3, FUNGI)));
    });
  },
  decor: (b) => {
    // Des rondins ensemencés, une haie de mûres et de framboises.
    inward(b, 0.5, 0.63, () => { mushlog(b, [-0.05, 0.05, -0.06], [-0.05, 0.05, 0.1], 0.045, 4); mushlog(b, [0.05, 0.05, -0.08], [0.05, 0.05, 0.08], 0.045, 4); });
    bush(b, ...at2(0.86, 0.61), 0.1, '#d8344a', { n: 24, fruits: 11 });
    bush(b, ...at2(0.915, 0.62), 0.085, '#5257a8', { fruits: 9 });
    basket(b, ...at3(0.035, 0.56), 0.85, '#d9793a');
    basket(b, ...at3(0.965, 0.55), 0.75, '#d8344a');
  },
};

const field3: Partial<Craft> = {
  base: (b) => {
    glade(b, RIM, { ferns: [0.2, 0.64, 0.83], caps: [0.93], moss: 7, litter: 12, soil: '#7a653f' });
    // Le chemin de ronde : des rondelles, à fleur de terre.
    for (let k = 0; k < 11; k++) { const [x, z] = at3(k / 11, 0.39); const r = 0.064 + (k % 3) * 0.009; b.use(TRUNK.high, { vary: 0.06, snow: 0.8 }).move(x, 0.026, z, () => b.lathe([[r, -0.02], [r * 0.88, 0.006]], 8, { spin: k })); b.use(CUT, { vary: 0.05, snow: 0.8 }).move(x, 0.032, z, () => b.lathe([[r * 0.88, 0], [0, 0.001]], 8, { spin: k })); }
    stump(b, 0.16, 0.1);
  },
  walls: (b) => {
    // La maison des abeilles : trois niches à l'étage, trois en bas, sous des toits de bois debout.
    inward(b, 0.5, 0.6, () => {
      b.use('#8f877b', { vary: 0.03, snow: 0.5 });
      loft(b, oblong(0.6, 0.23, 0.02), [[0, -0.3], [0, 0.05]]);
      b.move(0, 0, -0.09, () => staves(b, 0.54, 0.05, () => 0.72, 9, STAVE, false));
      b.turn(Math.PI, () => b.move(0, 0, 0.09, () => staves(b, 0.54, 0.05, () => 0.62, 9, STAVE)));
      for (const x of [-0.27, -0.09, 0.09, 0.27]) for (const z of [-0.085, 0.085]) b.use(TAR[1], { vary: 0.05, snow: 0.3 }).move(x, 0, z, () => b.lathe([[0.02, 0.04], [0.017, 0.34]], 6));
      for (const x of [-0.18, 0, 0.18]) for (const z of [-0.075, 0.075]) b.use(TAR[1], { vary: 0.05, snow: 0.3 }).move(x, 0, z, () => b.lathe([[0.016, 0.4], [0.014, 0.6]], 5));
      for (const y of [0.05, 0.4]) { b.use(TAR[0], { vary: 0.03, snow: 0.3 }).move(0, y, 0, () => b.box(y > 0.3 ? 0.46 : 0.58, 0.022, 0.19, { bevel: 0 })); }
      for (const [k, x] of [-0.18, 0, 0.18].entries()) b.move(x, 0.075, 0.0, () => skep(b, 0.72, { own: k === 1 ? [1, 3] : [], around: 7 }));
      for (const [k, x] of [-0.09, 0.09].entries()) b.move(x, 0.424, 0.0, () => skep(b, 0.6, { own: k ? [2] : [1], rows: 4, around: 7 }));
      for (const side of [-1, 1]) b.move((side * 0.27), 0, 0, () => b.turn((side * Math.PI) / 2, () => { staves(b, 0.17, 0.05, () => 0.34, 3, STAVE); }));
    });
  },
  roof: (b) => {
    inward(b, 0.5, 0.6, () => {
      pans(0.7, 0.42, 0.31, 0.44, 0.012, 0.32, 0.16).forEach((s, k) => scales(b, s, { rows: 2, wide: 0.085, paint: shingled(b, TAR, { rows: 2, moss: 0.3, seed: k * 1.4 }) }));
      const roof = slopes(0.52, 0.3, 0.57, 0.88, 0.03, 0.03);
      roof.forEach((s, k) => scales(b, s, { rows: 4, wide: 0.085, paint: shingled(b, TAR, { rows: 4, collar: 1, deep: 1, moss: 0.3, seed: k * 2 + 0.5 }) }));
      for (const u of [0, 1]) verge(b, roof, u, 0.014, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
      coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.008, 0]; }, 5, 0.018, () => b.use(TAR[1], { vary: 0.08 }));
      for (const q of [-1, 1]) b.move(q * 0.26, 0.93, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => dragon(b, 0.55)));
    });
    // Un toit bas et moussu garde l'humide sur les rondins à champignons.
    inward(b, 0.74, 0.6, () => {
      const roof = slopes(0.5, 0.3, 0.27, 0.44, 0.01);
      roof.forEach((s, k) => scales(b, s, { rows: 3, wide: 0.09, paint: shingled(b, TAR, { rows: 3, moss: 0.75, seed: k * 2 + 1.5 }) }));
      mossRidge(b, [-0.26, 0.445, 0], [0.26, 0.445, 0], 0.02, 3);
      for (const x of [-0.2, 0.2]) for (const s of [-1, 1]) pole(b, [x, -0.15, s * 0.12], [x, 0.3, s * 0.105], 0.017, TAR[1], { around: 5, tip: 'none' });
    });
  },
  trade: (b) => {
    // Sur la souche, la ruche du village sous un chapeau pointu.
    b.move(0, 0.102, 0, () => b.turn(0.15, () => {
      skep(b, 1.25, { rows: 6, around: 10, own: [1, 3] });
      for (let k = 0; k < 4; k++) { const a = k * (TAU / 4) + TAU / 8; pole(b, [Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17], [Math.sin(a) * 0.17, 0.34, Math.cos(a) * 0.17], 0.013, TAR[1], { around: 5, tip: 'none' }); }
      tiles(b, (u, v) => { const r = lerp(0.24, 0.006, v) - 0.03 * Math.sin(v * Math.PI); return [Math.sin(u * TAU) * r, 0.32 + v * 0.3, Math.cos(u * TAU) * r]; }, { rows: 5, wide: 0.075, thick: 0.014, closed: true, under: '#38271c', paint: (row) => { if (row === 1) team(b, 0); else if (row === 2) cream(b, 0); else b.use(pick(b, TAR), { vary: 0.07, snow: 1 }); } });
      b.use(GOLD, { glow: 1, snow: 0.3 }).move(0, 0.61, 0, () => b.lathe([[0.014, 0], [0.02, 0.02], [0, 0.06]], 6));
    }));
    bees(b, 6);
    // Les rondins ensemencés, appuyés en chevrons sous le toit bas.
    inward(b, 0.74, 0.6, () => { for (let k = 0; k < 5; k++) { const x = -0.18 + k * 0.09; const s = k % 2 ? 1 : -1; mushlog(b, [x, 0.02, s * 0.13], [x + 0.01, 0.25, -s * 0.03], 0.03, 3); } });
    // L'espalier : des framboisiers palissés entre deux perches.
    inward(b, 0.25, 0.615, () => {
      for (const x of [-0.24, 0, 0.24]) pole(b, [x, -0.15, 0], [x, 0.33, 0], 0.014, WOOD_DARK, { around: 5 });
      for (const y of [0.12, 0.27]) pole(b, [-0.27, y, 0], [0.27, y, 0], 0.01, WOOD_PALE, { around: 5, both: true });
      for (const [k, x] of [-0.18, -0.06, 0.07, 0.19].entries()) bush(b, x, 0.03 + (k % 2) * 0.05, 0, 0.085, k % 2 ? '#7a2f6b' : '#d8344a', { n: 14, fruits: 6 });
    });
  },
  decor: (b) => {
    // Le banc du mielleur : jarres, rayons, un baquet.
    inward(b, 0.08, 0.6, () => {
      b.use(WOOD, { vary: 0.05, snow: 0.4 }).move(0, 0.1, 0, () => b.box(0.32, 0.022, 0.13, { bevel: 0 }));
      for (const s of [-1, 1]) b.use(TAR[1], { snow: 0.2 }).move(s * 0.12, -0.05, 0, () => b.box(0.03, 0.15, 0.1, { bevel: 0 }));
      for (const [k, x] of [-0.1, 0, 0.1].entries()) jar(b, x, 0.0, 0.52, k % 2 ? '#c8703f' : '#e8a83a', 0.122);
    });
    b.use('#a87c50', { vary: 0.05, snow: 0.4 }).move(...at2(0.93, 0.575), () => b.lathe([[0.07, 0], [0.082, 0.09], [0.074, 0.09], [0.07, 0.07]], 10));
    b.use('#f0b03a', { glow: 1, snow: 0 }).move(...at2(0.93, 0.575, 0.1), () => b.lathe([[0.075, 0], [0, 0.002]], 10));
    for (const [u, q, f] of [[0.87, 0.64, '#5257a8']] as const) bush(b, ...at2(u, q), 0.08, f, { n: 15, fruits: 7 });
    basket(b, ...at3(0.0, 0.58), 0.8, '#d9793a');
  },
};

const field4: Partial<Craft> = {
  base: (b) => {
    glade(b, RIM, { ferns: [0.31, 0.69, 0.86], caps: [0.2], moss: 7, litter: 12, soil: '#8a7046' });
    // Un trottoir de planches fait le tour du jardin.
    const n = 34;
    for (let k = 0; k < n; k++) {
      const at = (f: number, r: number): Vec3 => { const a = ((k + f) / n) * TAU; return [Math.sin(a) * r, 0.042, Math.cos(a) * r]; };
      b.use(k % 2 ? '#c99a62' : '#b98a55', { vary: 0.06, snow: 0.8 }).face([at(0.05, 0.475), at(0.95, 0.475), at(0.92, 0.3), at(0.08, 0.3)]);
      const foot = [at(0.05, 0.475), at(0.95, 0.475)].map(([x, , z]): Vec3 => [x, 0.018, z]);
      b.use('#7d5a36', { vary: 0.04, snow: 0 }).face([foot[0], foot[1], at(0.95, 0.475), at(0.05, 0.475)]);
    }
    stump(b, 0.155, 0.075);
  },
  walls: (b) => {
    // La verrière à miel : bois tourné, dentelle, vitres qui luisent d'or.
    inward(b, 0.5, 0.625, () => {
      b.use('#8f877b', { vary: 0.03, snow: 0.5 }); loft(b, oblong(0.72, 0.26, 0.01), [[0.01, -0.3], [0.01, 0.05]]);
      walls(b, 0.7, 0.24, (len, side) => {
        lap(b, 0.05, 0.13, 2, () => len / 2, '#dcae6b');
        const n = side % 2 ? 2 : 7;
        for (let k = 0; k < n; k++) {
          if (!side && k === 3) continue;
          const [x0, x1] = [(k / n - 0.5) * len, ((k + 1) / n - 0.5) * len];
          b.use((k + side) % 3 === 0 ? LAMP : GLASS, { glow: (k + side) % 3 === 0 ? 2 : 1, snow: 0, vary: 0.04 }).face([[x0, 0.13, 0], [x1, 0.13, 0], [x1, 0.31, 0], [x0, 0.31, 0]]);
        }
        b.use(LACE, { vary: 0.02, snow: 0.4 });
        for (let k = 0; k <= n; k++) strip(b, (k / n - 0.5) * len, 0.05, (k / n - 0.5) * len, 0.32, 0.018, 0.012);
        for (const y of [0.135, 0.31]) strip(b, -len / 2, y, len / 2, y, 0.02, 0.013);
      });
      b.move(0, 0.045, 0.13, () => roundDoor(b, 0.095, { frame: LACE, sill: '#c99a62', metal: GOLD, step: 0.08 }));
    });
    // Quatre ruches à cadres, chacune sa petite maison.
    for (const [k, u] of [0.665, 0.725, 0.785, 0.845].entries()) inward(b, u, 0.625, () => {
      for (const s of [-1, 1]) b.use(LACE, { snow: 0.3 }).move(s * 0.055, -0.1, 0, () => b.box(0.018, 0.17, 0.1, { bevel: 0 }));
      b.move(0, 0.07, 0, () => {
        const own = k % 2 === 0;
        if (own) team(b, 0); else cream(b, 0);
        b.box(0.15, 0.1, 0.13, { bevel: 0 });
        if (own) cream(b, 0); else team(b, 0);
        b.move(0, 0.103, 0, () => b.box(0.15, 0.065, 0.13, { bevel: 0 }));
        b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.014, 0.0665, () => b.face(box(0.09, 0.018).map(([x, y]): Vec3 => [x, y, 0])));
        b.use('#c99a62', { vary: 0.04, snow: 0.6 }).move(0, -0.002, 0.085, () => b.box(0.13, 0.01, 0.06, { bevel: 0 }));
        for (const s of [-1, 1]) b.use(GREEN[1 + s * 0 + (k % 2)], { vary: 0.05, snow: 1 }).face(s > 0 ? [[0.105, 0.155, 0.095], [0.105, 0.155, -0.095], [0, 0.245, -0.095], [0, 0.245, 0.095]] : [[-0.105, 0.155, -0.095], [-0.105, 0.155, 0.095], [0, 0.245, 0.095], [0, 0.245, -0.095]]);
        b.use(LACE, { snow: 0.3 }).face([[-0.09, 0.166, 0.066], [0.09, 0.166, 0.066], [0, 0.24, 0.066]]).face([[0.09, 0.166, -0.066], [-0.09, 0.166, -0.066], [0, 0.24, -0.066]]);
        lace(b, [-0.108, 0.157, 0.095], [0, 0.25, 0.095], 2, 0.034); lace(b, [0, 0.25, 0.095], [0.108, 0.157, 0.095], 2, 0.034);
      });
    });
  },
  roof: (b) => {
    inward(b, 0.5, 0.625, () => {
      const roof = slopes(0.76, 0.32, 0.3, 0.53, 0);
      for (const [q, s] of roof.entries()) {
        for (let k = 0; k < 8; k++) for (let j = 0; j < 2; j++) { const on = (k * 3 + j + q) % 4 === 1; b.use(on ? LAMP : GLASS, { glow: on ? 2 : 1, snow: 0.3, vary: 0.05 }).face([[k, j], [k + 1, j], [k + 1, j + 1], [k, j + 1]].map(([u, v]) => s(u / 8, v / 2))); }
        b.use(LACE, { vary: 0.02, snow: 0.6 });
        for (let k = 0; k <= 8; k++) b.tube([over(s, k / 8, 0, 0.004), over(s, k / 8, 1, 0.004)], 0.007, 3);
        b.tube([over(s, 0, 0.5, 0.004), over(s, 1, 0.5, 0.004)], 0.006, 3);
      }
      for (const x of [-1, 1]) { b.use(GLASS, { glow: 1, snow: 0, vary: 0.03 }).face(x > 0 ? [[0.35, 0.31, 0.13], [0.35, 0.31, -0.13], [0.35, 0.52, 0]] : [[-0.35, 0.31, -0.13], [-0.35, 0.31, 0.13], [-0.35, 0.52, 0]]); b.use(LACE, { snow: 0.6 }).move(x * 0.38, 0.52, 0, () => b.lathe([[0.012, -0.03], [0.009, 0.04], [0.018, 0.055], [0, 0.12]], 6)); }
      b.use(LACE, { vary: 0.02, snow: 0.9 }).tube([[-0.39, 0.535, 0], [0.39, 0.535, 0]], 0.012, 5);
      lace(b, [-0.38, 0.305, 0.163], [0.38, 0.305, 0.163], 10, 0.036);
      // Le pignon de la porte.
      b.move(0, 0, 0.1, () => {
        for (const [q, s] of slopes(0.2, 0.28, 0.29, 0.5).entries()) b.turn(Math.PI / 2, () => tiles(b, s, { rows: 3, wide: 0.07, thick: 0.01, under: '#2f4234', paint: (row) => { if (row === 1) team(b, 0); else b.use(GREEN[(row + q) % 3], { vary: 0.06, snow: 1 }); } }));
        b.move(0, 0, 0.104, () => { lace(b, [-0.14, 0.285, 0], [0, 0.505, 0], 3, 0.036); lace(b, [0, 0.505, 0], [0.14, 0.285, 0], 3, 0.036); });
      });
    });
  },
  trade: (b) => {
    // Au milieu, le palais des abeilles : une ruche-kiosque, chapeau de sorcière.
    b.move(0, 0.078, 0, () => {
      b.use('#dcae6b', { vary: 0.03, snow: 0.3 }).lathe([[0.125, 0], [0.12, 0.27]], 8, { smooth: false });
      b.use(LACE, { vary: 0.02, snow: 0.5 }).lathe([[0.12, -0.01], [0.145, 0], [0.145, 0.02], [0.12, 0.03]], 8, { smooth: false });
      for (let k = 0; k < 8; k++) {
        b.turn(((k + 0.5) * TAU) / 8, () => {
          b.use(LACE, { snow: 0.2 }).move(0, 0, 0.128, () => b.lathe([[0.011, 0.02], [0.007, 0.06], [0.011, 0.15], [0.008, 0.26]], 5));
        });
        b.turn((k * TAU) / 8, () => b.move(0, 0.06 + (k % 2) * 0.08, 0.113, () => { b.use(k % 2 ? DARK : WHITE, { tint: k % 2 ? 0 : 1, snow: 0, vary: 0 }).face(arch(0.05, 0.075, 4).map(([x, y]): Vec3 => [x, y, 0.006])); }));
      }
      tiles(b, (u, v) => { const r = lerp(0.215, 0.005, v) - 0.055 * Math.sin(v * Math.PI); return [Math.sin(u * TAU) * r, 0.26 + v * 0.31, Math.cos(u * TAU) * r]; }, { rows: 6, wide: 0.066, thick: 0.012, closed: true, under: '#2f4234', paint: (row) => { if (row === 1) team(b, 0); else if (row === 2) cream(b, 0); else b.use(pick(b, GREEN), { vary: 0.06, snow: 1 }); } });
      for (let k = 0; k < 8; k++) { const at = (q: number): Vec3 => [Math.sin((q * TAU) / 8) * 0.2, 0.262, Math.cos((q * TAU) / 8) * 0.2]; lace(b, at(k), at(k + 1), 2, 0.032); }
      b.use(GOLD, { glow: 1, snow: 0.3 }).move(0, 0.565, 0, () => b.lathe([[0.01, 0], [0.02, 0.018], [0.006, 0.034], [0, 0.07]], 6));
    });
    bees(b, 6, 0.3, 0.22);
    // La champignonnière : des plateaux empilés sur leurs montants.
    inward(b, 0.255, 0.62, () => {
      for (const x of [-0.24, 0.24]) for (const z of [-0.085, 0.085]) b.use(LACE, { vary: 0.02, snow: 0.4 }).move(x, -0.1, z, () => b.box(0.022, z < 0 ? 0.505 : 0.43, 0.022, { bevel: 0 }));
      for (const [k, y] of [0.07, 0.19].entries()) b.move(0, y, 0.0, () => b.pitch(0.12, () => tray(b, 0.45, 0.19, 7, 3, k ? ['#f5ead2', '#e8d3ab'] : FUNGI, { frame: LACE, bed: '#5d4630', r: 0.028 })));
      tiles(b, (u, v) => [(u - 0.5) * 0.56, lerp(0.33, 0.45, v), lerp(0.15, -0.13, v)], { rows: 3, wide: 0.08, thick: 0.012, under: '#2f4234', paint: shingled(b, GREEN, { rows: 3, moss: 0.4, seed: 1.2 }) });
      lace(b, [-0.28, 0.332, 0.152], [0.28, 0.332, 0.152], 8, 0.036);
    });
  },
  decor: (b) => {
    // L'extracteur à manivelle, tout en laiton ; des bocaux.
    inward(b, 0.105, 0.59, () => {
      for (let k = 0; k < 3; k++) b.use(IRON, { snow: 0.2 }).tube([[Math.sin(k * 2.1) * 0.1, -0.02, Math.cos(k * 2.1) * 0.1], [Math.sin(k * 2.1) * 0.07, 0.1, Math.cos(k * 2.1) * 0.07]], 0.009, 4);
      b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.3 }).lathe([[0.03, 0.05], [0.088, 0.09], [0.088, 0.23], [0.095, 0.235], [0.095, 0.25], [0.08, 0.25], [0, 0.262]], 12);
      b.use(IRON, { snow: 0.2 }).tube([[0, 0.26, 0], [0, 0.3, 0], [0.075, 0.3, 0], [0.075, 0.335, 0]], 0.008, 4);
      b.use(WHITE, { tint: 1, vary: 0 }).move(0.075, 0.34, 0, () => b.lathe([[0.012, -0.01], [0.015, 0.02], [0, 0.03]], 6));
      b.use('#f0b03a', { glow: 1, snow: 0 }).tube([[0, 0.08, 0.085], [0, 0.07, 0.105], [0, 0.04, 0.108]], 0.008, 4);
      for (const [x, z] of [[0.15, 0.03], [0.19, -0.04], [-0.15, 0.0]]) { b.use('#f2b13c', { glow: 1, vary: 0.05, snow: 0 }).move(x, 0.02, z, () => b.lathe([[0.028, 0], [0.03, 0.05], [0.022, 0.06]], 8)); b.use(LACE, { snow: 0.4 }).move(x, 0.078, z, () => b.lathe([[0.024, 0], [0.024, 0.014], [0, 0.015]], 8)); }
    });
    for (const [u, q, f] of [[0.92, 0.6, '#d8344a'], [0.98, 0.62, '#5257a8'], [0.345, 0.65, '#d8344a']] as const) bush(b, ...at2(u, q), 0.082, f, { n: 14, fruits: 7 });
    basket(b, ...at3(0.04, 0.6), 0.75, '#f0dcb4');
    gaslight(b, ...at3(0.62, 0.52), 0.34);
  },
};

/** Un anneau plat au sol, sans dessous. */
const hoopOf = (b: Builder, r0: number, r1: number, y: number, n = 26): void => void b.lathe([[r1, y - 0.004], [r1 - 0.004, y], [r0 + 0.004, y], [r0, y - 0.004]], n);

const field5: Partial<Craft> = {
  base: (b) => {
    glade(b, RIM, { ferns: [0.34, 0.66, 0.9], caps: [0.4], moss: 9, litter: 12, soil: '#80673f' });
    // L'allée ronde, de gravier clair entre deux lisses de séquoia.
    b.use('#dcc6a0', { vary: 0.02, snow: 0.9 }); hoopOf(b, 0.29, 0.47, 0.032);
    b.use(REDWOOD[0], { vary: 0.05, snow: 0.7 }); hoopOf(b, 0.47, 0.492, 0.044); hoopOf(b, 0.27, 0.292, 0.044, 20);
    stump(b, 0.15, 0.07, '#8a4a30', '#d99a6a');
  },
  walls: (b) => {
    // La miellerie : un A de séquoia et de verre, la lumière dedans.
    inward(b, 0.5, 0.6, () => {
      const half = (y: number): number => 0.31 * (1 - (y - 0.02) / 0.72) - 0.012;
      b.use('#8a7f74', { vary: 0.03, snow: 0.4 }); loft(b, oblong(0.62, 0.36, 0.02), [[0, -0.3], [0, 0.035]]);
      b.move(0, 0, 0.125, () => gable(b, 0.036, 0.7, half, [0.3, 0.5], 4, { lit: (r, k) => (r === 0 && (k === 0 || k === 3)) || (r === 1 && k === 2) }));
      b.move(0, 0, -0.165, () => b.turn(Math.PI, () => staves(b, half(0.036) * 2, 0.036, (x) => Math.max(0.04, 0.69 - Math.abs(x) * (0.72 / 0.31)), 7, REDWOOD)));
      b.move(0, 0.036, 0.13, () => portDoor(b, 0.095));
    });
    // Deux fûts coupés, une passerelle suspendue entre eux : les bacs à myrtilles y pendent au soleil.
    inward(b, 0.255, 0.615, () => {
      for (const s of [-1, 1]) b.move(s * 0.27, 0, 0, () => { b.use('#96492e', { vary: 0.05, snow: 0.3 }).lathe([[0.075, -0.1], [0.055, 0.04], [0.046, 0.4]], 9, { smooth: false, rough: 0.06 }); b.use('#d99a6a', { vary: 0.03, snow: 0.8 }).lathe([[0.046, 0.4], [0, 0.404]], 9); globe(b, 0, 0.435, 0, 0.034); });
      footbridge(b, [-0.24, 0.24, 0], [0.24, 0.24, 0], 0.05, 0.13, 7);
      for (const [k, x] of [-0.14, 0, 0.14].entries()) { b.use([MINT, MUSTARD, MINT][k], { vary: 0.02, snow: 0.4 }).move(x, 0.195 + Math.abs(x) * 0.12, 0, () => b.lathe([[0.04, 0], [0.055, 0.06], [0.046, 0.06]], 9)); bush(b, x, 0.225 + Math.abs(x) * 0.12, 0, 0.066, k === 1 ? '#d8344a' : '#5257a8', { n: 11, fruits: 7, big: 0.017 }); }
    });
  },
  roof: (b) => {
    inward(b, 0.5, 0.6, () => {
      const roof = aframe(0.31, 0.02, 0.74, -0.18, 0.14, 0.07);
      roof.forEach((s, k) => { tiles(b, s, { rows: 6, wide: 0.09, thick: 0.014, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 6, moss: 0.4, seed: k * 2 + 0.4 }) }); banded(b, s, 0.28, 0.72, 0.05, 0.96, 0.022); });
      for (const u of [0, 1]) for (const s of roof) { const q = s === roof[0] ? u : 1 - u; wood(b, REDWOOD, 0.6); const [p, t] = [s(q, 0), s(q, 1)]; bar(b, [p[0], p[1] - 0.02, p[2]], [t[0] - p[0] * 0.1, t[1] + 0.07, t[2]], 0.02, 0.032, [0, 0, 1]); }
    });
    // Trois parasols, comme trois champignons : dessous, des bacs de couche.
    for (const [k, [u, h, r]] of ([[0.665, 0.44, 0.16], [0.75, 0.36, 0.15], [0.835, 0.46, 0.155]] as const).entries()) inward(b, u, 0.605, () => {
      b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0, 0, 0], [0, h, 0]], [0.012, 0.008], 5);
      const n = 12;
      for (let i = 0; i < n; i++) {
        const at = (f: number, q: number, y: number): Vec3 => [Math.sin((f / n) * TAU) * q, y, Math.cos((f / n) * TAU) * q];
        const paint = (): void => { if (i % 2) b.use(SHELLAC, { vary: 0, snow: 0.8 }); else if (k === 1) team(b, 0); else b.use(k ? MUSTARD : MINT, { vary: 0.01, snow: 0.8 }); };
        paint(); b.face([at(i, r, h - 0.03), at(i + 1, r, h - 0.03), at(i + 1, r * 0.62, h + 0.035), at(i, r * 0.62, h + 0.035)]);
        paint(); b.face([at(i, r * 0.62, h + 0.035), at(i + 1, r * 0.62, h + 0.035), [0, h + 0.06, 0]]);
        b.use(REDWOOD[2], { vary: 0.02, snow: 0 }).face([at(i + 1, r, h - 0.03), at(i, r, h - 0.03), [0, h, 0]]);
      }
      b.use(REDWOOD[k], { vary: 0.03, snow: 0.4 }).lathe([[0.11, -0.05], [0.125, 0.09], [0.108, 0.09]], 12);
      b.use('#5d4630', { vary: 0.03, snow: 0.5 }).lathe([[0.112, 0.078], [0, 0.082]], 10);
      for (let i = 0; i < 9; i++) { const f = 0.085 * Math.sqrt((i + 0.6) / 9); button(b, Math.sin(i * 2.4) * f, 0.084, Math.cos(i * 2.4) * f, 0.023 + (i % 3) * 0.004, [FUNGI, ['#f5ead2', '#ecd9b4'], ['#c96f8a', '#e7a3b0']][k][i % 2]); }
    });
  },
  trade: (b) => {
    // La grande ruche : des anneaux tournés, un toit en soucoupe, une étoile.
    b.move(0, 0.074, 0, () => {
      for (let k = 0; k < 3; k++) { const a = k * 2.094; b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[Math.sin(a) * 0.14, -0.02, Math.cos(a) * 0.14], [Math.sin(a) * 0.075, 0.13, Math.cos(a) * 0.075]], [0.007, 0.012], 5); }
      for (let q = 0; q < 5; q++) { const r = [0.11, 0.142, 0.15, 0.136, 0.1][q]; if (q === 1 || q === 3) team(b, 0); else b.use(q === 2 ? SHELLAC : '#edc268', { vary: 0.01, snow: 0.4 }); b.move(0, 0.1 + q * 0.062, 0, () => b.lathe([[r * 0.86, 0], [r, 0.014], [r, 0.046], [r * 0.86, 0.06]], 14)); }
      b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.242, 0.15, () => b.pitch(Math.PI / 2, () => b.lathe([[0.034, 0], [0, 0.004]], 10)));
      b.use(LAMP, { glow: 2, vary: 0, snow: 0 }); for (const a of [2.1, 4.2]) b.turn(a, () => b.move(0, 0.242, 0.15, () => b.pitch(Math.PI / 2, () => b.lathe([[0.03, 0], [0, 0.004]], 9))));
      b.use(REDWOOD[1], { vary: 0.02, snow: 0.8 }).lathe([[0.08, 0.4], [0.225, 0.425], [0.23, 0.436], [0.13, 0.485], [0.05, 0.512], [0, 0.515]], 18);
      b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[0, 0.5, 0], [0, 0.68, 0]], [0.009, 0.005], 5);
      b.move(0, 0.72, 0, () => starburst(b, 0.085, 11));
    });
    bees(b, 7, 0.24, 0.24);
  },
  decor: (b) => {
    // Le triporteur du miel, ses pots sous une vitrine.
    inward(b, 0.115, 0.585, () => b.turn(-0.5, () => {
      b.use(MUSTARD, { vary: 0.01, snow: 0.5 }).move(0, 0.06, 0, () => b.box(0.2, 0.085, 0.13, { bevel: 0.014 }));
      for (const s of [-1, 1]) b.move(-0.03, 0.045, s * 0.075, () => b.pitch(s * (Math.PI / 2), () => { b.use('#33302e', { snow: 0.1 }).lathe([[0.045, -0.008], [0.045, 0.008], [0.028, 0.012]], 10); b.use(SHELLAC, { vary: 0 }).lathe([[0.028, 0.011], [0, 0.014]], 8); }));
      b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0.1, 0.1, 0], [0.17, 0.1, 0], [0.2, 0.19, 0]], 0.007, 4).tube([[0.2, 0.19, -0.05], [0.2, 0.19, 0.05]], 0.007, 4);
      for (const [x, z] of [[-0.055, -0.03], [0, -0.03], [0.055, -0.03], [-0.03, 0.03], [0.03, 0.03]]) { b.use('#f2b13c', { glow: 1, vary: 0.05, snow: 0 }).move(x, 0.146, z, () => b.lathe([[0.022, 0], [0.023, 0.04], [0.016, 0.048]], 7)); b.use(SHELLAC, { snow: 0.4 }).move(x, 0.192, z, () => b.lathe([[0.019, 0], [0.018, 0.01], [0, 0.011]], 7)); }
      for (const s of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[s * 0.09, 0.14, 0], [s * 0.09, 0.3, 0]], 0.005, 3);
      awning(b, 0.2, [0.32, -0.05], [0.29, 0.09], 5, 1.05, 0.004);
    }));
    for (const [u, q, f] of [[0.02, 0.62, '#5257a8'], [0.945, 0.61, '#d8344a'], [0.38, 0.64, '#5257a8']] as const) bush(b, ...at2(u, q), 0.08, f, { n: 14, fruits: 7 });
    basket(b, ...at3(0.05, 0.56), 0.72, '#d9793a');
  },
};

const field6: Partial<Craft> = {
  base: (b) => {
    mossy(b, RIM, '#93a656', 0.86);
    b.use('#c3cf86', { vary: 0.02, snow: 0.9 }); hoopOf(b, 0.29, 0.475, 0.038);
    b.use(AQUA, { glow: 3, vary: 0, snow: 0 }); hoopOf(b, 0.478, 0.488, 0.04); hoopOf(b, 0.276, 0.286, 0.04, 20);
    stump(b, 0.15, 0.08, ALIVE[1], '#e8c795');
  },
  walls: (b) => {
    // Les grands chapeaux : ils ont poussé au bord et se penchent sur le jardin ; le miel perle dessous, en lampions d'ambre.
    const leaning = (u: number, r: number, draw: () => void): Builder => inward(b, u, r, () => b.turn(-Math.PI / 2, draw));
    leaning(0.5, 0.62, () => {
      glowcap(b, 0, 0.02, 0, 0.3, 1.0, { stripes: 16, lean: 0.17, light: AMBER });
      for (const [x, z, l] of [[0.02, 0.17, 0.2], [0.02, -0.17, 0.26], [0.3, 0.13, 0.17], [0.3, -0.12, 0.23], [0.2, 0.22, 0.3]]) { b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube([[x, 1.0, z], [x, 1.02 - l, z]], 0.004, 3); b.use('#ffc04a', { glow: 3, vary: 0, snow: 0 }).move(x, 1.0 - l, z, () => b.lathe([[0, -0.07], [0.034, -0.03], [0.03, 0.005], [0, 0.03]], 8)); }
    });
    leaning(0.355, 0.62, () => glowcap(b, 0, 0.02, 0, 0.2, 0.62, { hue: '#d9c2ee', light: LILAC, lean: 0.16, dots: 7 }));
    leaning(0.635, 0.63, () => glowcap(b, 0, 0.02, 0, 0.17, 0.5, { hue: '#f2dcb4', light: AQUA, lean: 0.14, dots: 7 }));
    leaning(0.29, 0.66, () => glowcap(b, 0, 0.02, 0, 0.1, 0.3, { hue: '#f0c7c0', light: '#ffb3a8', lean: 0.1, dots: 4, around: 11 }));
    leaning(0.7, 0.66, () => glowcap(b, 0, 0.02, 0, 0.11, 0.32, { hue: '#d9c2ee', light: LILAC, lean: 0.1, dots: 4, around: 11 }));
  },
  roof: (b) => {
    // Deux arceaux de bois vivant ; les baies y luisent.
    for (const [q, u] of [0.155, 0.215].entries()) inward(b, u, 0.6, () => {
      const rib = (f: number): Vec3 => [Math.cos(f * Math.PI) * 0.17, 0.02 + Math.sin(f * Math.PI) ** 0.8 * 0.4, (q ? 0.03 : -0.03) * Math.sin(f * Math.PI)];
      b.use(ALIVE[q], { vary: 0.03, snow: 0.4 }).tube(Array.from({ length: 9 }, (_, k) => rib(k / 8)), [0.026, 0.022, 0.018, 0.016, 0.015, 0.016, 0.018, 0.022, 0.026], 5);
      for (let k = 0; k < 13; k++) { const p = rib((k + 1) / 14); const a = k * 2.4; b.use(k % 2 ? '#8fcf5a' : '#5fa348', { sway: 0.03, vary: 0.08, snow: 0.8 }).leaf(p, unit([Math.cos(a), 0.5, Math.sin(a)]), 0.095, 0.95, 0.03); }
      for (let k = 0; k < 7; k++) { const p = rib((k + 1.2) / 8.4); b.use(q ? '#ff8fb8' : '#8fd8ff', { glow: 2, vary: 0.02, snow: 0, sway: 0.02 }).move(p[0], p[1] - 0.05, p[2] + (k % 2 ? 0.03 : -0.03), () => b.lathe([[0, -0.024], [0.024, 0], [0, 0.026]], 6)); }
    });
  },
  trade: (b) => {
    // La grande ruche a poussé, elle aussi : des brins tressés autour d'un cœur d'ambre.
    b.move(0, 0.086, 0, () => {
      const line = (v: number): Flat => [0.06 + 0.12 * Math.sin((v * 0.86 + 0.12) * Math.PI) ** 0.8, v * 0.42];
      for (let j = 0; j < 5; j++) { const [v0, v1] = [j / 5, (j + 1) / 5]; b.use(['#e09a34', '#f2b13c', '#ffc65a', '#f2b13c', '#e09a34'][j], { glow: 2, vary: 0.02, snow: 0 }).lathe([line(v0), line(v1)].map(([r, y]): Flat => [r * 0.94, y]), 12); }
      braid(b, 8, line, 0.2, (v) => 0.02 - 0.006 * v, { steps: 6, around: 4 });
      b.use(ALIVE[2], { vary: 0.03, snow: 0.6 }).lathe([[0.07, 0.41], [0.075, 0.44], [0.03, 0.5], [0.02, 0.56], [0, 0.57]], 9);
      for (let k = 0; k < 9; k++) { const a = k * 2.4; b.use(k % 2 ? '#a8d860' : '#7fbf50', { sway: 0.05, vary: 0.08, snow: 0.8 }).leaf([Math.sin(a) * 0.03, 0.47 + (k % 3) * 0.03, Math.cos(a) * 0.03], unit([Math.sin(a), 0.7, Math.cos(a)]), 0.13, 0.95, 0.04); }
      b.move(0, 0.15, 0.178, () => eye(b, 0.034, true));
      b.move(0, 0.25, 0, () => b.roll(0.08, () => halo(b, 0.235, 0.04, 14)));
    });
    bees(b, 8, 0.34, 0.27);
  },
  decor: (b) => {
    // Les couches en croissant : des rangs de petits chapeaux, chaque rang sa lueur.
    for (let j = 0; j < 3; j++) {
      const [r, n] = [0.53 + j * 0.065, 8 + j];
      const hue = ['#c9a6f5', '#a4e6dd', '#ffc98a'][j];
      b.use(mix('#6b5636', MOSS[1], 0.3), { vary: 0.05, snow: 0.7 }).tube(Array.from({ length: 9 }, (_, k): Vec3 => { const a = lerp(0.775, 0.945, k / 8) * TAU; return [Math.sin(a) * r, 0.022, Math.cos(a) * r]; }), 0.028, 5);
      for (let k = 0; k < n; k++) { const a = lerp(0.78, 0.94, (k + 0.5) / n) * TAU; button(b, Math.sin(a) * r, 0.045, Math.cos(a) * r, 0.026 + ((k + j) % 3) * 0.004, hue, k % 2 ? 2 : 0); }
    }
    // La vasque où le miel se recueille.
    b.move(...at2(0.055, 0.575), () => {
      b.use(ALIVE[2], { vary: 0.03, snow: 0.5 }).lathe([[0.05, -0.02], [0.03, 0.04], [0.095, 0.1], [0.1, 0.115], [0.085, 0.112]], 13);
      b.use('#ffc04a', { glow: 2, vary: 0, snow: 0 }).lathe([[0.088, 0.106], [0, 0.109]], 12);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.099, 0.113], [0.106, 0.118], [0.099, 0.123]], 13);
    });
    for (const [u, r] of [[0.0, 0.66], [0.115, 0.68], [0.43, 0.68], [0.75, 0.68]] as const) fern(b, ...at3(u, r), 0.85, 0.02);
  },
};

// ============================================================ les dépôts

const YARD = (a: number): number => 0.6 + 0.025 * Math.sin(a * 2 + 0.8);
/** L'auvent rayé et ses deux perches. */
function porch(b: Builder, x: number, w: number, back: Flat, front: Flat, n: number, post: (x: number, z: number) => void): void {
  for (const s of [-1, 1]) post(x + s * w * 0.51, front[1] - 0.02);
  b.move(x, 0, 0, () => awning(b, w, back, front, n, 1.08, 0.018));
}
/** Des planches au sol, en long, de `x0` à `x1`, le dessus à `y`. */
function deck(b: Builder, x0: number, x1: number, z0: number, z1: number, y: number, n: number, tones: readonly string[], deep = 0.3): void {
  const s = (z1 - z0) / n;
  for (let k = 0; k < n; k++) { wood(b, tones, 0.6); const j = (b.random() - 0.5) * 0.02; b.move((x0 + x1) / 2 + j, k === 0 || k === n - 1 ? -deep : y - 0.03, z0 + (k + 0.5) * s, () => b.box(x1 - x0, (k === 0 || k === n - 1 ? deep : 0.03) + (k === 0 || k === n - 1 ? y : 0), s * 0.94, { bevel: 0 })); }
}

const store2: Change = () => {
  const [w, d, z0, floor, low, wall, eave, peak] = [0.82, 0.34, -0.19, 0.06, 0.48, 0.7, 0.62, 1.015];
  const roof = slopes(w + 0.18, d + 0.26, eave, peak, 0.025, 0.035);
  return {
    base: (b) => {
      glade(b, YARD, { ferns: [0.3, 0.62, 0.8], caps: [0.88], moss: 7, litter: 10 });
      deck(b, -0.45, 0.45, -0.345, 0.255, floor, 8, HEWN);
    },
    walls: (b) => {
      // Le grenier est levé hors d'atteinte des bêtes : des souches coiffées d'une pierre plate le portent.
      for (const x of [-0.38, -0.135, 0.13, 0.38]) for (const z of [z0 - 0.14, z0 + 0.14]) b.move(x, 0, z, () => {
        b.use(TRUNK.mid, { vary: 0.07, snow: 0.2 }).lathe([[0.05, floor - 0.02], [0.036, floor + 0.1], [0.03, low - 0.075]], 7, { smooth: false, rough: 0.05 });
        b.use('#a39a8c', { vary: 0.06, snow: 0.5 }).lathe([[0.03, low - 0.08], [0.066, low - 0.062], [0.062, low - 0.04], [0.03, low - 0.034]], 8, { smooth: false });
      });
      b.move(0, 0, z0 - d / 2 + 0.02, () => { staves(b, w - 0.06, floor, () => low, 9, STAVE, false); b.turn(Math.PI, () => staves(b, w - 0.06, floor, () => low, 9, STAVE)); });
      b.move(0, 0, z0, () => {
        b.use('#4b3322', { vary: 0.02, snow: 0 }).move(0, low - 0.03, 0, () => b.box(w + 0.02, 0.04, d + 0.02, { bevel: 0 }));
        hewn(b, w, d, low, wall, 3);
        walls(b, w, d, (len, side) => {
          if (side === 0) {
            // La trappe où l'on hisse, et l'échelle de poutre à côté.
            b.move(-0.14, low + 0.015, 0.026, () => { b.use(PATINA, { vary: 0.03, snow: 0.2 }); plate(b, box(0.17, 0.19), 0.014); b.use(DARK, { snow: 0, vary: 0 }).face(box(0.13, 0.15, 0, 0.018).map(([x, y]): Vec3 => [x, y, 0.0155])); });
            b.move(0.1, low + 0.12, 0.028, () => recast(b, () => ['#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 }], () => antlers(b, 0.34)));
            return;
          }
          if (side === 2) return;
          b.move(0, 0, -0.012, () => staves(b, len - 0.02, wall - 0.03, (x) => Math.max(wall - 0.02, peak - 0.06 - (Math.abs(x) / (d / 2 + 0.13)) * (peak - eave)), 7));
          b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, wall + 0.05, 0, () => plate(b, disc(0.045, 0, 11), 0.012));
        });
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        roof.forEach((s, k) => tiles(b, s, { rows: 5, wide: 0.11, thick: 0.026, under: '#3b2818', paint: shingled(b, BARKED, { rows: 5, moss: 0.38, seed: 1.7 + k * 2.3 }) }));
        for (const x of [0.2, 0.8]) strap(b, roof, x, 0.17, 0.16, 0.04);
        for (const u of [0, 1]) verge(b, roof, u, 0.02, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
        mossRidge(b, [-(w / 2 + 0.12), peak + 0.05, 0], [w / 2 + 0.12, peak + 0.05, 0], 0.03, 6);
        for (const q of [-1, 1]) b.move(q * (w / 2 + 0.12), peak + 0.075, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => stag(b, 0.5)));
      });
      porch(b, 0.285, 0.44, [0.53, 0.0], [0.41, 0.36], 7, (x, z) => { pole(b, [x, -0.2, z], [x, 0.42, z], 0.021, TRUNK.high, { around: 6, tip: 'none' }); b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(x, 0.24, z, () => b.lathe([[0.023, 0], [0.028, 0.004], [0.028, 0.026], [0.022, 0.03]], 7)); });
    },
    decor: () => undefined,
  };
};

const store3: Change = () => {
  const [w, d, z0, floor, low, eave, peak] = [0.84, 0.39, -0.165, 0.055, 0.49, 0.8, 1.25];
  const roof = slopes(w + 0.14, d + 0.22, eave - 0.03, peak, 0.05, 0.035);
  const hoist = -0.14;
  const dormer = slopes(0.42, 0.38, 0.8, 1.1, 0.02);
  return {
    base: (b) => {
      glade(b, YARD, { ferns: [0.3, 0.62], caps: [0.9], moss: 6, litter: 8 });
      b.use('#8f877b', { vary: 0.02, snow: 0.4 }).move(0, 0, z0 + 0.01, () => loft(b, oblong(w + 0.02, d + 0.04, 0.03), [[0, -0.3], [0, floor - 0.01], [-0.012, floor]]));
      rounds(b, [[-0.1, 0.4, 0.065], [0.02, 0.5, 0.055]]);
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        // En bas, trois murs de planches et des piliers ventrus ; à l'étage, le bois debout déborde.
        walls(b, w - 0.08, d - 0.06, (len, side) => { staves(b, len, floor, () => low, side % 2 ? 4 : 9); b.turn(Math.PI, () => staves(b, len, floor, () => low, side % 2 ? 3 : 6, STAVE, false)); }, [1, 2, 3]);
        for (const x of [-0.39, -0.255, 0.125, 0.39]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move(x, 0, d / 2 - 0.045, () => b.lathe([[0.026, floor], [0.036, floor + 0.09], [0.022, floor + 0.17], [0.03, floor + 0.3], [0.045, low - 0.04], [0.045, low]], 7));
        b.use(TAR[1], { vary: 0.04, snow: 0.3 }).move(0, low - 0.02, 0, () => b.box(w + 0.03, 0.045, d + 0.03, { bevel: 0 }));
        walls(b, w, d, (len, side) => {
          staves(b, len, low + 0.02, side % 2 ? (x) => Math.max(eave, peak - 0.07 - (Math.abs(x) / (d / 2 + 0.11)) * (peak - eave)) : () => eave, side % 2 ? 6 : 12, TAR);
          b.use(STAVE[1], { vary: 0.04, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.016), low, s * (len / 2 - 0.016), eave, 0.036, 0.02);
          if (side % 2) { for (const s of [-1, 1]) timber(b, s * len * 0.4, low + 0.05, -s * len * 0.4, eave - 0.03, 0.024, s > 0 ? 0.012 : 0.015); b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, eave + 0.1, 0.006, () => plate(b, disc(0.04, 0, 10), 0.012)); }
          else for (const x of side ? [-0.25, 0.0, 0.25] : [0.16, 0.3]) b.move(x, low + 0.1, 0.008, () => sash(b, 0.075, 0.13, { frame: STAVE[1], round: true, lit: x > 0.2, bars: [1, 0] }));
        });
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        roof.forEach((s, k) => scales(b, s, { rows: 6, wide: 0.1, paint: shingled(b, TAR, { rows: 6, collar: 3, deep: 1, moss: 0.32, seed: k * 2.1 + 1.3 }) }));
        for (const u of [0, 1]) verge(b, roof, u, 0.018, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.01, 0]; }, 9, 0.024, () => b.use(TAR[1], { vary: 0.08 }));
        for (const q of [-1, 1]) b.move((q * (w + 0.14)) / 2, peak + 0.055, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => dragon(b, 0.85)));
      });
      // La lucarne du palan.
      b.move(hoist, 0, 0.028, () => staves(b, 0.27, eave - 0.02, (x) => 1.07 - (Math.abs(x) / 0.19) * 0.29, 5, STAVE));
      b.move(hoist, 0, -0.06, () => b.turn(Math.PI / 2, () => {
        dormer.forEach((s, k) => scales(b, s, { rows: 3, wide: 0.09, paint: shingled(b, TAR, { rows: 3, moss: 0.4, seed: 2.6 + k }) }));
        verge(b, dormer, 0, 0.015, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        b.use(TAR[1], { vary: 0.04, snow: 0.7 }).tube([[-0.23, 1.11, 0], [0.12, 1.11, 0]], 0.018, 5);
      }));
      porch(b, 0.285, 0.44, [0.5, 0.04], [0.385, 0.35], 7, (x, z) => pole(b, [x, -0.2, z + 0.01], [x, 0.395, z], 0.016, TAR[1], { around: 5 }));
    },
    decor: () => undefined,
  };
};

const store4: Change = (plain) => {
  const [w, d, z0, dock, eave, peak] = [0.84, 0.32, -0.185, 0.1, 0.53, 0.82];
  const front = z0 + d / 2;
  const bay = w / 3;
  const roof = slopes(d + 0.12, bay + 0.03, eave - 0.02, peak, 0.004);
  return {
    base: (b) => {
      glade(b, YARD, { ferns: [0.33, 0.66], moss: 5, litter: 6, soil: '#a27d50' });
      // Le quai, tout en bois, sur ses pieux.
      deck(b, -0.445, 0.445, -0.355, 0.14, dock, 8, ['#c99a62', '#b98a55', '#d3a76e']);
      b.use('#6f4d30', { vary: 0.03, snow: 0.2 }); for (const s of [-1, 1]) b.move(s * 0.425, -0.3, -0.107, () => b.box(0.03, 0.37, 0.47, { bevel: 0 }));
      for (let k = 0; k < 9; k++) b.use(k % 2 ? TRUNK.mid : TRUNK.high, { vary: 0.08, snow: 0.7 }).move(-0.44 + k * 0.074, 0.018, 0.33, () => b.box(0.036, 0.016, 0.17, { bevel: 0 }));
      for (const z of [0.285, 0.375]) b.use('#9a8f86', { glow: 1, vary: 0.02, snow: 0.4 }).move(-0.145, 0.034, z, () => b.box(0.66, 0.014, 0.014, { bevel: 0 }));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        walls(b, w, d, (len, side) => {
          lap(b, dock, eave, 8, () => len / 2);
          b.turn(Math.PI, () => b.move(0, 0, 0.004, () => b.use('#a87a45', { vary: 0.03, snow: 0 }).face([[-len / 2, dock, 0], [len / 2, dock, 0], [len / 2, eave, 0], [-len / 2, eave, 0]])));
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.014), dock, s * (len / 2 - 0.014), eave, 0.03, 0.018);
          for (const x of side === 2 ? [-bay, 0, bay] : [0]) b.move(x, dock + 0.13, 0.012, () => sash(b, 0.1, 0.18, { frame: LACE, lit: x > 0 || side === 1, bars: [1, 1] }));
        }, [1, 2, 3]);
        // Trois pignons de front, un par travée : soleils découpés, dentelle, colonnes tournées.
        for (let k = 0; k < 3; k++) b.move((k - 1) * bay, 0, 0, () => {
          for (const side of [0, Math.PI]) b.turn(side, () => b.move(0, 0, d / 2 - 0.004, () => {
            lap(b, eave - 0.015, peak - 0.03, 6, (y) => Math.min(bay / 2, (bay / 2 + 0.015) * ((peak - 0.02 - y) / (peak - eave + 0.02))), '#dcae6b');
            b.move(0, 0, 0.012, () => { b.use(LACE, { vary: 0.02, snow: 0.3 }); strip(b, -bay / 2, eave - 0.01, bay / 2, eave - 0.01, 0.03, 0.008); });
            b.move(0, eave + 0.05, 0.01, () => { b.use(LACE, { vary: 0.02, snow: 0.2 }); plate(b, disc(0.05, 0, 12), 0.01); b.use(k === 1 ? LAMP : GLASS, { glow: k === 1 ? 2 : 1, snow: 0, vary: 0 }).face(disc(0.036, 0, 12).map(([x, y]): Vec3 => [x, y + 0.014, 0.012])); });
          }));
        });
      });
      for (const x of [-w / 2 + 0.02, -bay / 2, bay / 2, w / 2 - 0.02]) {
        b.use(LACE, { vary: 0.02, snow: 0.3 }).move(x, 0, front - 0.02, () => b.lathe([[0.024, dock], [0.024, dock + 0.08], [0.013, dock + 0.1], [0.02, dock + 0.3], [0.026, eave]], 6));
      }
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const x = (k - 1) * bay; const p: Vec3[] = [[x + s * (bay / 2 - 0.02), eave - 0.13, front - 0.012], [x + s * 0.03, eave - 0.02, front - 0.012]]; if (s < 0) lace(b, p[0], p[1], 3, 0.035); else lace(b, p[1], p[0], 3, 0.035); }
    },
    roof: (b) => {
      for (let k = 0; k < 3; k++) b.move((k - 1) * bay, 0, z0, () => {
        b.turn(Math.PI / 2, () => {
          roof.forEach((s, q) => tiles(b, s, { rows: 5, wide: 0.075, thick: 0.013, under: '#2f4234', paint: (row, i, n) => { if (row === 2 || (row === 1 && i % 2)) team(b, 0); else if (row === 3 || row === 1) cream(b, 0); else shingled(b, GREEN, { rows: 5, moss: 0.25, seed: k + q * 1.7 })(row, i, n); } }));
          coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.006, 0]; }, 4, 0.017, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
        });
        for (const side of [0, Math.PI]) b.turn(side, () => b.move(0, 0, (d + 0.12) / 2 + 0.004, () => {
          const q = bay / 2 + 0.012;
          lace(b, [-q, eave - 0.02, 0], [0, peak + 0.012, 0], 4, 0.042); lace(b, [0, peak + 0.012, 0], [q, eave - 0.02, 0], 4, 0.042);
          if (!side) b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, peak, 0, () => b.lathe([[0.01, -0.03], [0.008, 0.03], [0.015, 0.04], [0, 0.085]], 6));
        }));
      });
      porch(b, 0.255, 0.46, [0.44, front + 0.01], [0.375, 0.215], 7, (x, z) => { b.use(LACE, { vary: 0.02, snow: 0.3 }).move(x, dock, z - 0.045, () => b.lathe([[0.016, 0], [0.016, 0.06], [0.009, 0.08], [0.015, 0.2], [0.013, 0.265]], 6)); });
    },
    decor: plain.decor,
  };
};

const store5: Change = () => {
  const [cx, z0, z1, floor, peak] = [-0.045, -0.4, -0.01, 0.06, 1.08];
  const roof = aframe(0.48, 0.02, peak, z0, z1, 0.12);
  const half = (y: number): number => 0.48 * (1 - (y - 0.02) / (peak - 0.02)) - 0.014;
  return {
    base: (b) => {
      glade(b, YARD, { ferns: [0.32, 0.6], moss: 5, litter: 8, soil: '#93744d' });
      b.use('#dcc6a0', { vary: 0.03, snow: 0.8 }).move(0.04, 0, 0.17, () => b.size(1.25, 1, 0.92, () => b.lathe([[0.36, 0.01], [0.345, 0.032], [0, 0.034]], 20)));
      b.move(cx, 0, 0, () => deck(b, -0.47, 0.47, -0.41, 0.05, floor, 7, REDWOOD));
    },
    walls: (b) => {
      b.move(cx, 0, z0 + 0.03, () => {
        // Le fond : du verre en haut, du séquoia en bas.
        b.turn(Math.PI, () => { staves(b, half(floor) * 2, floor, (x) => Math.min(0.5, Math.max(floor + 0.005, peak - 0.08 - Math.abs(x) * ((peak - 0.02) / 0.48))), 10, REDWOOD); b.move(0, 0, 0.002, () => gable(b, 0.5, peak - 0.07, half, [0.72], 3, { lit: (r, k) => r === 0 && k === 1 })); });
        b.move(0, 0, 0.012, () => { staves(b, half(floor) * 2, floor, (x) => Math.min(0.5, Math.max(floor + 0.005, peak - 0.08 - Math.abs(x) * ((peak - 0.02) / 0.48))), 10, REDWOOD, false); gable(b, 0.5, peak - 0.07, half, [0.72], 3, { lit: (r, k) => r === 0 && k === 1 }); });
      });
      // Les rayonnages, et la mezzanine où pendent les globes.
      b.use(SHELLAC, { vary: 0, snow: 0.2 });
      for (const [y, l] of [[0.2, 0.62], [0.36, 0.5]]) b.move(cx, y, z0 + 0.12, () => b.box(l, 0.014, 0.12, { bevel: 0 }));
      for (const x of [-0.2, 0.0, 0.2]) b.tube([[cx + x, floor, z0 + 0.175], [cx + x, 0.44, z0 + 0.175]], 0.008, 4);
      wood(b, REDWOOD); b.move(cx, 0.54, z0 + 0.12, () => b.box(0.44, 0.022, 0.24, { bevel: 0 }));
      for (const x of [-0.12, 0.02, 0.16]) { b.use(SHELLAC, { vary: 0, snow: 0 }).tube([[cx + x, 0.54, -0.18], [cx + x, 0.47, -0.18]], 0.004, 3); globe(b, cx + x, 0.45, -0.18, 0.024); }
    },
    roof: (b) => {
      b.move(cx, 0, 0, () => {
        roof.forEach((s, k) => {
          tiles(b, s, { rows: 9, wide: 0.1, thick: 0.016, under: '#8a5136', paint: shingled(b, CEDAR, { rows: 9, moss: 0.4, seed: k * 2 + 2.2 }) });
          banded(b, s, 0.24, 0.76);
        });
        for (const u of [0, 1]) for (const s of roof) { const q = s === roof[0] ? u : 1 - u; wood(b, REDWOOD, 0.6); const [p, t] = [s(q, 0), s(q, 1)]; bar(b, [p[0], p[1] - 0.03, p[2]], [t[0] - p[0] * 0.1, t[1] + 0.1, t[2]], 0.028, 0.044, [0, 0, 1]); }
        b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, peak + 0.01, z0], [0, peak + 0.01, z1 + 0.12]], 0.018, 5);
      });
      // L'auvent prend son vol par-dessus les fûts.
      const wing: Spot = (u, v) => { const q = u * 2 - 1; return [0.32 + q * (0.25 + 0.02 * (1 - v)), 0.47 + 0.07 * Math.max(0, u) ** 1.6 - 0.05 * (1 - v), lerp(0.33, -0.05, v)]; };
      shell(b, wing, 9, 2, 0.018, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(REDWOOD[2], { vary: 0, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.6 }));
      for (const x of [0.12, 0.52]) b.use(REDWOOD[1], { vary: 0.03, snow: 0.2 }).tube([[x, -0.05, 0.27], [x + (x > 0.3 ? 0.02 : 0), x > 0.3 ? 0.47 : 0.42, 0.29]], [0.017, 0.012], 5);
    },
    decor: (b) => {
      // Un séquoia au coin, un nichoir-lanterne accroché, l'étoile de l'enseigne.
      sequoia(b, 0.43, -0.33, 0.055, 0.82, 1.38, 0.2, 3);
      b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[cx, peak, 0.11], [cx, peak + 0.13, 0.11]], [0.01, 0.006], 5);
      b.move(cx, peak + 0.17, 0.11, () => starburst(b, 0.08, 11));
      fern(b, -0.52, 0.02, 0.8);
      cap(b, 0.55, 0.01, -0.1, 1.3); cap(b, 0.51, 0.01, -0.05, 0.9);
    },
  };
};

const store6: Change = () => {
  const lobes = [[-0.235, 0.275, -0.14, 0.225, -0.18], [0.215, 0.275, -0.15, 0.225, 0.2], [-0.02, 0.655, -0.17, 0.215, 0]] as const;
  const skin = (r: number): Spot => (u, v) => { const f = lerp(1.0, Math.PI, clamp(v, 0, 1)); const q = r * Math.sin(f) * (1 + 0.06 * Math.cos(u * TAU)); return [Math.sin(u * TAU) * q, Math.cos(u * TAU) * q, r * 1.12 * Math.cos(f)]; };
  const inPod = (b: Builder, k: number, draw: (r: number) => void): void => { const [x, y, z, r, yaw] = lobes[k]; b.move(x, y, z, () => b.turn(yaw, () => b.pitch(-0.24, () => draw(r)))); };
  return {
    base: (b) => {
      mossy(b, (a) => 0.6 + 0.015 * Math.sin(a * 2 + 0.8));
      spores(b, 0.58, 5);
      // Une tranche de l'ancien tronc, large comme une place.
      b.move(0, 0, -0.13, () => b.size(1, 1, 0.68, () => { b.use(ALIVE[1], { vary: 0.03, snow: 0.6 }).lathe([[0.5, -0.2], [0.5, 0.045], [0.485, 0.06]], 22, { rough: 0.02 }); b.use('#e0b985', { vary: 0.02, snow: 0.7 }).lathe([[0.486, 0.06], [0.3, 0.064], [0, 0.065]], 22); for (const q of [0.42, 0.33, 0.2]) b.use('#c59a69', { vary: 0.02, snow: 0.7 }).lathe([[q, 0.0655], [q - 0.012, 0.067]], 22); }));
    },
    walls: (b) => {
      // Trois nids tressés, ouverts devant ; le tronc qui les tient monte entre eux.
      for (let k = 0; k < 3; k++) inPod(b, k, (r) => {
        shell(b, skin(r), 14, 5, 0.016, (i, j) => (j > 0 ? b.use(j % 2 ? '#c99f6c' : '#b98d5c', { vary: 0.02, snow: 0.3 }) : i % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#d6ad7a', { vary: 0.01, snow: 0 }), () => b.use(ALIVE[2], { vary: 0, snow: 0.4 }));
        for (const way of [1, -1]) for (let i = 0; i < 7; i++) { wood(b, ALIVE, 0.6); b.tube([0.2, 0.5, 0.84].map((v) => over(skin(r), i / 7 + way * (v - 0.2) * 0.3, v, way > 0 ? 0.01 : 0.004)), [0.019, 0.02, 0.012], 4); }
        for (const [v, tone] of [[0.2, 1], [0, 2]] as const) b.use(ALIVE[tone], { vary: 0.03, snow: 0.5 }).tube(Array.from({ length: 14 }, (_, i) => over(skin(r), i / 13, v, v ? 0.008 : -0.004)), 0.02, 4);
        b.pitch(0.24, () => { b.use('#d8a76c', { vary: 0.03, snow: 0.2 }).move(0, -r * 0.42, 0.01, () => b.lathe([[r * 0.84, -0.012], [r * 0.84, 0.002], [0, 0.003]], 14)); });
        b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).tube(Array.from({ length: 7 }, (_, i): Vec3 => { const a = ((i - 3) / 3) * 1.0; return [Math.sin(a) * r * 0.86, Math.cos(a) * r * 0.86, r * 0.32]; }), 0.009, 4);
      });
      for (const [x, z, a] of [[-0.05, -0.32, 0.03], [0.06, -0.3, -0.05], [0.0, -0.36, 0]]) { wood(b, ALIVE); b.tube([[x * 3.2, -0.05, z], [x * 1.6, 0.14, z], [x + a, 0.45, z + 0.01], [x * 0.5 - 0.02, 0.8, z + 0.06]], [0.05, 0.05, 0.042, 0.03], 6); }
      for (const [x, z] of [[-0.24, -0.02], [0.215, -0.02], [-0.3, -0.27], [0.28, -0.27]]) { wood(b, ALIVE); b.tube([[x * 1.25, -0.02, z + 0.05], [x * 1.1, 0.06, z], [x * 1.02, 0.12, z * 0.96]], [0.018, 0.034, 0.024], 6); }
    },
    roof: (b) => {
      // Au sommet, un chapeau plat où les livreurs volants se posent.
      b.move(-0.02, 0.86, -0.17, () => {
        const n = 16;
        const at = (f: number, r: number, y: number): Vec3 => [Math.sin((f / n) * TAU) * r, y, Math.cos((f / n) * TAU) * r];
        for (let i = 0; i < n; i++) { if (i % 2) cream(b, 0); else team(b, 0); b.face([at(i, 0.245, -0.012), at(i + 1, 0.245, -0.012), at(i + 1, 0.215, 0.035), at(i, 0.215, 0.035)]).face([at(i, 0.215, 0.035), at(i + 1, 0.215, 0.035), at(i + 1, 0.09, 0.052), at(i, 0.09, 0.052)]); }
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.03, -0.045], [0.235, -0.018]], n).lathe([[0.092, 0.0505], [0.075, 0.053]], n);
        b.use('#f0dfc0', { vary: 0.01, snow: 0.7 }).lathe([[0.076, 0.053], [0, 0.055]], 14);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).lathe([[0.236, -0.02], [0.25, -0.014], [0.244, -0.004]], n);
      });
      porch(b, 0.3, 0.45, [0.47, -0.02], [0.37, 0.345], 7, (x, z) => { wood(b, ALIVE); b.tube([[x * 1.02, -0.04, z - 0.05], [x + 0.015, 0.2, z - 0.01], [x, 0.385, z + 0.02]], [0.02, 0.014, 0.011], 6); });
    },
    decor: (b) => {
      foliage(b, [[-0.31, 0.66, -0.24, 0.13, 0.8], [0.29, 0.7, -0.26, 0.14, 0.8]], 78, { reach: 0.6, size: 0.108, high: '#a8d860' });
      for (const s of [-1, 1]) bough(b, [s * 0.02, 0.5, -0.32], [s * 0.28, 0.64, -0.26], 0.03, 0.02, ALIVE[1]);
      glowcap(b, -0.52, 0.02, 0.05, 0.08, 0.2, { hue: '#d9c2ee', light: LILAC, lean: -0.1, dots: 4, around: 11 });
      glowcap(b, 0.53, 0.02, -0.06, 0.065, 0.15, { lean: 0.1, dots: 3, around: 10 });
      glowcap(b, 0.09, 0.02, 0.5, 0.05, 0.09, { dots: 3, around: 9 });
      fern(b, -0.1, 0.52, 0.8, 0.02);
    },
  };
};

// ========================================================== les ateliers

/** Une souche haute comme une maison, sa coupe fraîche et ses cernes. */
function tallStump(b: Builder, x: number, z: number, h: number, r: number, around = 12): void {
  bole(b, [-0.14, 0.03, 0.24, h * 0.6, h].map((y): Vec3 => [x, y, z]), [r * 1.5, r * 1.22, r * 1.08, r, r * 1.05], { around, roots: 5, moss: 3 });
  b.move(x, h, z, () => {
    b.use(CUT, { vary: 0.03, snow: 0.9 }).lathe([[r * 1.1, -0.012], [r * 1.02, 0.008], [0, 0.012]], around);
    for (const f of [0.78, 0.5, 0.24]) b.use('#c3935a', { vary: 0.03, snow: 0.9 }).lathe([[r * f, 0.011], [r * (f - 0.09), 0.014]], around);
  });
}
/** La grande hache de bronze, fichée dans le bois : le fer mord vers le bas, le manche monte vers la gauche. */
function plantedAxe(b: Builder, long: number): void {
  b.use(WOOD_PALE, { vary: 0.03, snow: 0.4 }).tube([[0.1, 0, 0], [-long * 0.5, -0.012, 0], [-long, 0.012, 0]], [0.029, 0.025, 0.03], 8);
  for (const f of [0.36, 0.6]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(-long * f, -0.008, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0.027, 0], [0.035, 0.004], [0.035, 0.05], [0.027, 0.054]], 8)));
  b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.3 }).slab([[-0.062, -0.09], [0.062, -0.09], [0.05, 0.075], [-0.05, 0.075]], 0.07);
  b.slab([[-0.06, -0.075], [-0.16, -0.19], [-0.09, -0.24], [0, -0.255], [0.09, -0.24], [0.16, -0.19], [0.06, -0.075]], 0.046);
  b.use('#f6cf86', { glow: 1, vary: 0, snow: 0.3 }).slab([[-0.178, -0.186], [-0.09, -0.256], [0, -0.275], [0.09, -0.256], [0.178, -0.186], [0.09, -0.222], [0, -0.238], [-0.09, -0.222]], 0.018);
  for (const y of [-0.055, 0.05]) b.use('#a8662c', { glow: 1, vary: 0, snow: 0.2 }).move(0, y, 0, () => b.box(0.13, 0.018, 0.08, { bevel: 0, middle: true }));
}
/** Un poteau pris dans une fourche d'arbre, son anneau à la couleur du joueur. */
function forked(b: Builder, x: number, z: number, h: number, r = 0.026, ring = true): void {
  pole(b, [x, -0.25, z], [x, h - 0.1, z], r, TRUNK.high, { around: 7, tip: 'none' });
  for (const q of [-1, 1]) b.use(TRUNK.high, { vary: 0.05, snow: 0.4 }).tube([[x, h - 0.14, z], [x + q * 0.026, h - 0.07, z], [x + q * 0.052, h + 0.012, z]], [r * 0.8, r * 0.68, r * 0.45], 5);
  if (ring) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }).move(x, h * 0.52, z, () => b.lathe([[r, 0], [r + 0.007, 0.005], [r + 0.007, 0.05], [r, 0.055]], 8));
}

/** Bronze : la halle de poutres du tourneur, adossée à une souche géante où l'on a planté la grande hache. */
const workshop2: Partial<Craft> = (() => {
  const [cz, w, d] = [-0.23, 0.86, 0.4];
  const front: Spot = (u, v) => [lerp(-0.56, 0.56, u), lerp(0.645, 1.0, v) - 0.02 * Math.sin(v * Math.PI), lerp(0.135, -0.2, v)];
  const back: Spot = (u, v) => [lerp(0.56, -0.56, u), lerp(0.46, 1.0, v) - 0.02 * Math.sin(v * Math.PI), lerp(-0.51, -0.2, v)];
  const roof = [front, back];
  return {
    base: (b) => {
      glade(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), { ferns: [0.22, 0.66, 0.78], caps: [0.87], moss: 7 });
      b.use('#8d8477', { vary: 0.03, snow: 0.5 }).move(0, 0, cz + 0.03, () => loft(b, oblong(w + 0.12, d + 0.2, 0.04), [[0, -0.3], [0, 0.044], [-0.015, 0.058]]));
      rounds(b, [[-0.31, 0.2, 0.07], [-0.35, 0.33, 0.06], [-0.31, 0.56, 0.055]]);
    },
    walls: (b) => {
      b.use(STAVE[2], { vary: 0.03, snow: 0.2 }).turn(Math.PI / 2, () => b.slab([[0.045, 0.05], [0.42, 0.05], [0.42, 0.5], [0.2, 0.95], [0.045, 0.76]], w - 0.02));
      b.move(0, 0, cz, () => {
        hewn(b, w, d, 0.055, 0.5, 6, { out: 0.05, t: 0.042 });
        for (let k = 0; k < 3; k++) balk(b, [-w / 2 - 0.04, 0.545 + k * 0.074, d / 2], [w / 2 + 0.04, 0.545 + k * 0.074, d / 2], 0.042, 0.064);
        // Les pignons de planches, un bouclier de bronze au milieu.
        for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, w / 2 - 0.004, () => {
          for (let k = 0; k < 5; k++) { const x = (q: number): number => (q / 5 - 0.5) * 0.4; const top = (q: number): number => { const z = -s * x(q) + cz; return z > -0.2 ? lerp(0.95, 0.66, (z + 0.2) / 0.2) : lerp(0.95, 0.52, (-0.2 - z) / 0.22); }; wood(b, STAVE, 0.2); b.face([[x(k), 0.5, 0], [x(k + 1), 0.5, 0], [x(k + 1), top(k + 1), 0], [x(k), top(k), 0]]); }
          b.move(0, 0.66, 0.01, () => bronzeShield(b, 0.075, 9));
        }));
      });
      // La galerie : des troncs fourchus portent la sablière.
      for (const x of [-0.49, -0.15, 0.07, 0.52]) forked(b, x, 0.09, 0.6);
      log(b, [-0.57, 0.615, 0.09], [0.57, 0.615, 0.09], 0.028, HEWN[1], 7);
      tallStump(b, 0.3, -0.42, 1.18, 0.155);
      for (const [y, a, r] of [[0.86, 0.5, 0.06], [0.95, 0.2, 0.045], [0.99, -0.9, 0.05]]) shelf(b, 0.3 + Math.sin(a) * 0.16, y, -0.42 + Math.cos(a) * 0.16, r);
    },
    roof: (b) => {
      roof.forEach((s, k) => tiles(b, s, { rows: 6, wide: 0.1, thick: 0.026, under: '#3b2818', paint: shingled(b, BARKED, { rows: 6, moss: 0.36, seed: k * 1.3 + 0.7 }) }));
      strap(b, roof, 0.24, 0.17, 0.1, 0.04);
      for (const u of [0, 1]) verge(b, roof, u, 0.022, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
      mossRidge(b, [-0.6, 1.02, -0.2], [0.6, 1.02, -0.2], 0.03, 6);
      b.move(-0.59, 1.045, -0.2, () => b.turn(Math.PI, () => stag(b, 0.85)));
      // La hache, et les rejets qui repartent de la souche.
      b.move(0.28, 1.35, -0.42, () => b.turn(-0.22, () => b.roll(-0.5, () => plantedAxe(b, 0.5))));
      foliage(b, [[0.45, 1.1, -0.4, 0.09, 0.8], [0.2, 1.0, -0.56, 0.08, 0.8]], 44, { reach: 0.7, size: 0.085 });
    },
    decor: (b) => {
      stack(b, 0.6, -0.06, 0.1, 5, 0.85);
      basket(b, 0.44, 0.5, 0.9, '#e0a24c');
      cordwood(b, -0.53, -0.18, -Math.PI / 2, 0.3, 0.28);
      for (let k = 0; k < 9; k++) b.use(k % 2 ? '#ecc795' : '#d8ae78', { vary: 0.05, snow: 0.3 }).move(-0.14 + Math.cos(k * 2.4) * 0.05 * Math.sqrt(k), 0.03, 0.55 + Math.sin(k * 2.4) * 0.03 * Math.sqrt(k), () => b.turn(k, () => b.box(0.036, 0.008, 0.014, { bevel: 0 })));
    },
  };
})();

/** Le maillet de géant : une bille de bois cerclée de laiton. */
function mallet(b: Builder, long: number): void {
  b.use(WOOD_PALE, { vary: 0.03, snow: 0.4 }).tube([[0, -0.1, 0], [0, long * 0.5, 0], [0, long + 0.1, 0]], [0.027, 0.024, 0.026], 8);
  for (const y of [0.3, 0.55]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, long * y, 0, () => b.lathe([[0.025, 0], [0.034, 0.004], [0.034, 0.046], [0.025, 0.05]], 8));
  b.move(-0.16, long, 0, () => b.roll(-Math.PI / 2, () => {
    b.use('#8f6440', { vary: 0.04, snow: 0.6 }).lathe([[0.076, 0], [0.084, 0.02], [0.074, 0.16], [0.084, 0.3], [0.076, 0.32]], 10);
    for (const y of [0.045, 0.235]) b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(0, y, 0, () => b.lathe([[0.076, 0], [0.09, 0.004], [0.09, 0.036], [0.076, 0.04]], 10));
    b.use(CUT, { vary: 0.03, snow: 0.3 }).move(0, 0.32, 0, () => b.lathe([[0.076, 0], [0.06, 0.012], [0, 0.014]], 10));
    b.pitch(Math.PI, () => b.lathe([[0.076, 0], [0.06, 0.012], [0, 0.014]], 10));
  }));
}
/** Quatre têtes de dragon aux coins d'un toit, qui regardent au large. */
const corners = (b: Builder, w: number, d: number, y: number, s: number): void => { for (const p of [-1, 1]) for (const q of [-1, 1]) b.move((p * w) / 2, y, (q * d) / 2, () => b.turn(Math.atan2(-q, p), () => dragon(b, s))); };

/** Médiéval : la loge des compagnons, étagée comme une église de bois debout ; le maillet lui sert de flèche. */
const workshop3: Partial<Craft> = (() => {
  const [cx, cz, w, d] = [0.07, -0.19, 0.7, 0.4];
  const [w2, d2, z2] = [0.76, 0.5, -0.16];
  const [low, eave, mid, peak] = [0.36, 0.63, 0.85, 1.27];
  return {
    base: (b) => {
      glade(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), { ferns: [0.2, 0.42, 0.62], caps: [0.55], moss: 7 });
      b.use('#8f877b', { vary: 0.03, snow: 0.5 }).move(cx, 0, cz, () => loft(b, oblong(w + 0.05, d + 0.05, 0.02), [[0, -0.3], [0, 0.05], [-0.012, 0.062]]));
      rounds(b, [[0.0, 0.3, 0.062], [0.05, 0.43, 0.058], [0.0, 0.56, 0.054]]);
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        walls(b, w, d, (len, side) => {
          staves(b, len, 0.055, () => low, side % 2 ? 6 : 10);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -len / 2, 0.08, len / 2, 0.08, 0.036, 0.018);
          if (side) b.move(side === 2 ? 0.16 : 0, 0.14, 0.006, () => sash(b, 0.09, 0.14, { frame: TAR[2], round: true, lit: side === 1, bars: [1, 1] }));
        });
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move((x * w) / 2, 0, (z * d) / 2, () => b.lathe([[0.036, -0.2], [0.036, 0.09], [0.046, 0.1], [0.042, 0.13], [0.028, 0.14], [0.026, low]], 8));
      });
      b.move(cx, 0, z2, () => {
        b.use(TAR[2], { vary: 0.03, snow: 0.2 }).move(0, low - 0.02, 0, () => b.box(w2 - 0.01, 0.036, d2 - 0.01, { bevel: 0 }));
        walls(b, w2, d2, (len, side) => {
          staves(b, len, low, () => eave + 0.02, side % 2 ? 7 : 10);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -len / 2 - 0.02, low + 0.012, len / 2 + 0.02, low + 0.012, 0.034, 0.024);
          // Des croix de Saint-André tout autour, comme sur les vieilles nefs.
          const n = side % 2 ? 2 : 4;
          for (let k = 0; k < n; k++) {
            const x = ((k + 0.5) / n - 0.5) * len;
            if (side === 0 && k === 1) { b.move(x, low + 0.07, 0.005, () => sash(b, 0.11, 0.13, { frame: TAR[2], lit: true, bars: [1, 1] })); b.use(TAR[0], { vary: 0.05, snow: 0.3 }); continue; }
            if (side === 0 && k === 2) continue;
            for (const s of [-1, 1]) timber(b, x - (s * len) / n / 2.3, low + 0.03, x + (s * len) / n / 2.3, eave - 0.02, 0.022, s > 0 ? 0.013 : 0.015);
            b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(x, (low + eave) / 2 - 0.02, 0.014, () => plate(b, disc(0.022, 0, 8), 0.008));
            b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          }
        });
        // Le lanterneau, entre les deux toits.
        walls(b, 0.46, 0.26, (len, side) => { staves(b, len, mid - 0.07, () => mid + 0.12, side % 2 ? 3 : 5); if (side % 2) return; for (const x of [-0.13, 0, 0.13]) b.use(side ? GLASS : LAMP, { glow: side ? 1 : 2, snow: 0, vary: 0 }).move(x, mid + 0.025, 0.012, () => b.face(disc(0.028, 0, 9).map(([p, q]): Vec3 => [p, q, 0]))); });
      });
    },
    roof: (b) => b.move(cx, 0, z2, () => {
      pans(w2 + 0.24, 0.45, eave - 0.03, mid + 0.02, 0.02, d2 + 0.24, 0.25).forEach((s, k) => {
        scales(b, s, { rows: 3, wide: 0.088, paint: shingled(b, TAR, { rows: 3, moss: 0.32, seed: k * 1.7 + 0.4 }) });
        b.use(TAR[2], { vary: 0.03, snow: 0.6 }).tube([-0.03, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.018, 0.015, 0.012], 4);
      });
      pans(0.7, 0.03, mid + 0.07, peak, 0.045, 0.5, 0.03).forEach((s, k) => {
        scales(b, s, { rows: 6, wide: 0.082, paint: shingled(b, TAR, { rows: 6, collar: 3, moss: 0.24, seed: k * 2.1 + 0.8 }) });
        b.use(TAR[2], { vary: 0.03, snow: 0.6 }).tube([-0.03, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.016, 0.013, 0.01], 4);
      });
      corners(b, w2 + 0.14, d2 + 0.13, eave + 0.02, 0.58);
      b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.4 }).move(0, peak - 0.02, 0, () => b.lathe([[0.05, 0], [0.055, 0.012], [0.032, 0.05]], 9));
      b.move(0, peak, 0, () => b.turn(0.12, () => b.roll(-0.2, () => mallet(b, 0.34))));
    }),
    decor: (b) => {
      stack(b, 0.62, -0.1, 0.12, 5, 0.85);
      for (let k = 0; k < 3; k++) for (let i = 0; i < 2; i++) b.use(pick(b, ['#d8ae78', '#c79a66', '#e2bd8a']), { vary: 0.06, snow: 0.5 }).move(-0.47 + i * 0.06, 0.02 + k * 0.024, -0.25, () => b.turn(0.1, () => b.box(0.054, 0.02, 0.32, { bevel: 0 })));
      for (let k = 0; k < 10; k++) b.use(k % 2 ? '#ecc795' : '#e2bd8a', { vary: 0.05, snow: 0.3 }).move(-0.26 + Math.cos(k * 2.4) * 0.045 * Math.sqrt(k), 0.03, 0.54 + Math.sin(k * 2.4) * 0.025 * Math.sqrt(k), () => b.turn(k, () => b.box(0.036, 0.008, 0.014, { bevel: 0 })));
    },
  };
})();

/** Une lame de scie circulaire, face à +z : des dents, un cœur à la couleur du joueur. */
function sawblade(b: Builder, r: number, teeth: number, d = 0.02): void {
  b.use('#c9d3d6', { glow: 1, vary: 0.02, snow: 0.3 }).pitch(Math.PI / 2, () => b.lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], teeth));
  for (let k = 0; k < teeth; k++) b.roll((k * TAU) / teeth, () => b.slab([[-0.022, r * 0.97], [0.03, r * 0.95], [-0.02, r * 1.16]], d * 0.9));
  b.pitch(Math.PI / 2, () => {
    b.use(CREAM, { vary: 0, snow: 0.3 }).lathe([[r * 0.56, d / 2], [r * 0.55, d / 2 + 0.006], [0, d / 2 + 0.007]], 16).lathe([[0, -d / 2 - 0.007], [r * 0.55, -d / 2 - 0.006], [r * 0.56, -d / 2]], 16);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[r * 0.42, d / 2 + 0.006], [r * 0.41, d / 2 + 0.012], [0, d / 2 + 0.013]], 14);
  });
}

/** Industriel : la scierie à vapeur, bardage miel et dentelle ; la grande lame tourne sur le toit, une grume monte par le côté. */
const workshop4: Partial<Craft> = (() => {
  const [w, d, cz, floor, eave, peak] = [1.0, 0.48, -0.2, 0.07, 0.63, 0.98];
  const face = cz + d / 2;
  const roof = slopes(w + 0.12, d + 0.16, eave - 0.02, peak, 0.01);
  const [gx, gw, gp] = [-0.2, 0.42, 1.12];
  const wing = slopes(0.34, gw + 0.14, eave - 0.01, gp, 0.008);
  const planks = ['#c99a62', '#b98a55'];
  return {
    base: (b) => {
      glade(b, (a) => 0.705 + 0.015 * Math.sin(a * 4 + 1), { ferns: [0.19, 0.6, 0.72], caps: [0.4], soil: '#a27d50', moss: 7 });
      b.use('#8f877b', { vary: 0.03, snow: 0.5 }).move(0, 0, cz, () => loft(b, oblong(w, d, 0.015), [[0.02, -0.3], [0.02, 0.055], [0.004, floor]], false));
      deck(b, -0.25, 0.56, face + 0.03, 0.2, 0.03, 9, planks);
    },
    walls: (b) => {
      b.move(0, 0, cz, () => walls(b, w, d, (len, side) => {
        lap(b, floor, side % 2 ? peak - 0.03 : eave + 0.04, side % 2 ? 14 : 10, side % 2 ? (y) => Math.min(len / 2, (len / 2 + 0.07) * ((peak - y) / (peak - eave))) : () => len / 2, '#dcae6b');
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.014), floor, s * (len / 2 - 0.014), eave, 0.03, 0.017);
        timber(b, -len / 2, floor + 0.016, len / 2, floor + 0.016, 0.03, 0.016);
        if (side === 0) return void b.move(-0.36, 0.17, 0.012, () => sash(b, 0.13, 0.25, { frame: LACE, lit: true, bars: [2, 2], edge: 0.018 }));
        if (side === 1) return;
        for (const x of side === 2 ? [-0.3, 0, 0.3] : [-0.11, 0.11]) b.move(x, 0.18, 0.012, () => sash(b, 0.11, 0.22, { frame: LACE, lit: x === 0 || x > 0.2, bars: [1, 2], edge: 0.016 }));
        if (side === 3) b.move(0, 0.68, 0.012, () => sash(b, 0.09, 0.12, { frame: LACE, lit: true, round: true, bars: [1, 1], edge: 0.016 }));
      }));
      // Le grand pignon de façade, son soleil découpé, sa fenêtre ronde.
      b.move(gx, 0, face + 0.014, () => {
        lap(b, eave - 0.02, gp - 0.03, 9, (y) => Math.min(gw / 2, (gw / 2 + 0.07) * ((gp - 0.02 - y) / (gp - eave))), '#dcae6b');
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        timber(b, -gw / 2 - 0.01, eave - 0.015, gw / 2 + 0.01, eave - 0.015, 0.034, 0.024);
        b.move(0, eave + 0.05, 0.012, () => { plate(b, disc(0.082, 0, 14), 0.014); b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.018, 0.0155, () => b.face(disc(0.064, 0, 14).map(([p, q]): Vec3 => [p, q, 0]))); b.use(LACE, { vary: 0, snow: 0 }); for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; timber(b, -Math.cos(a) * 0.066, 0.082 - Math.sin(a) * 0.066, Math.cos(a) * 0.066, 0.082 + Math.sin(a) * 0.066, 0.009, 0.02); } });
      });
      // La baie de la grume, et sa glissière.
      b.move(w / 2, 0, cz, () => {
        b.turn(Math.PI / 2, () => { b.use(LACE, { vary: 0.02, snow: 0.3 }); plate(b, box(0.24, 0.27, 0, 0.13), 0.016); b.use(DARK, { snow: 0, vary: 0 }).move(0, 0, 0.0175, () => b.face(box(0.19, 0.225, 0, 0.15).map(([x, y]): Vec3 => [x, y, 0]))); });
        for (const s of [-1, 1]) { wood(b, planks, 0.4); bar(b, [0.0, 0.185, s * 0.055], [0.24, 0.01, s * 0.055], 0.022, 0.03); }
        for (let k = 0; k < 4; k++) { const f = (k + 0.5) / 4; b.use(IRON, { vary: 0.02, snow: 0.3 }).tube([[f * 0.24, 0.2 - f * 0.175, -0.065], [f * 0.24, 0.2 - f * 0.175, 0.065]], 0.01, 5); }
        log(b, [-0.02, 0.28, 0], [0.22, 0.104, 0], 0.056, TRUNK.mid, 9);
      });
    },
    roof: (b) => {
      b.move(0, 0, cz, () => {
        roof.forEach((s, k) => tiles(b, s, { rows: 6, wide: 0.072, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 6, moss: 0.3, seed: k * 1.9 + 0.5 }) }));
        coping(b, (f) => [(f - 0.5) * (w + 0.12), peak + 0.008, 0], 9, 0.02, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
        for (const s of [-1, 1]) { const x = (s * (w + 0.12)) / 2 + s * 0.004; for (const q of [-1, 1]) { const [p, t]: Vec3[] = [[x, eave - 0.014, (q * (d + 0.16)) / 2], [x, peak + 0.01, 0]]; if (s * q > 0) lace(b, p, t, 6, 0.046); else lace(b, t, p, 6, 0.046); } }
        lace(b, [gx + gw / 2 + 0.09, eave - 0.03, (d + 0.16) / 2 + 0.004], [(w + 0.12) / 2, eave - 0.03, (d + 0.16) / 2 + 0.004], 9, 0.045);
      });
      b.move(gx, 0, face - 0.09, () => {
        b.turn(Math.PI / 2, () => {
          wing.forEach((s, k) => tiles(b, s, { rows: 7, wide: 0.062, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 7, collar: 4, moss: 0.2, seed: k * 1.3 + 0.9 }) }));
          coping(b, (f) => [(f - 0.5) * 0.34, gp + 0.008, 0], 3, 0.02, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
        });
        b.move(0, 0, 0.174, () => {
          lace(b, [-gw / 2 - 0.07, eave - 0.005, 0], [0, gp + 0.012, 0], 7, 0.05);
          lace(b, [0, gp + 0.012, 0], [gw / 2 + 0.07, eave - 0.005, 0], 7, 0.05);
          b.move(0, gp + 0.01, -0.004, () => sunburst(b, 0.1, 0.17));
          b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, gp, 0, () => b.lathe([[0.011, -0.03], [0.009, 0.05], [0.017, 0.062], [0.005, 0.08], [0, 0.12]], 6));
        });
      });
      // L'enseigne : la lame de la scierie, un marteau en travers.
      b.move(0.24, 1.17, cz + 0.06, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) for (const q of [-1, 1]) b.tube([[s * 0.13, -0.3, q * 0.09], [0, 0, q * 0.028]], 0.012, 5);
        sawblade(b, 0.185, 16);
        b.move(0, 0, 0.03, () => b.roll(-0.62, () => b.move(0, -0.2, 0, () => {
          b.use('#7a5535', { vary: 0.02, snow: 0.4 }).box(0.032, 0.38, 0.03, { bevel: 0 });
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).move(0, 0.36, 0, () => b.box(0.19, 0.09, 0.06, { bevel: 0.01, middle: true }));
          for (const s of [-1, 1]) b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(s * 0.07, 0.36, 0, () => b.box(0.016, 0.098, 0.068, { bevel: 0, middle: true }));
        })));
      });
      // La cheminée de la machine, évasée comme celle d'une locomotive de forêt.
      b.move(-0.42, 0, cz - 0.1, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0.036, 0.6], [0.032, 1.08], [0.066, 1.17], [0.07, 1.2], [0.034, 1.25], [0.03, 1.235], [0.03, 1.1]], 11);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.067, 1.165], [0.075, 1.17], [0.075, 1.195], [0.067, 1.2]], 11);
      });
    },
    decor: (b) => {
      gaslight(b, 0.1, 0.56, 0.32);
      stack(b, -0.6, -0.16, 0.05, 6, 0.95);
      for (let k = 0; k < 5; k++) for (let i = 0; i < 2; i++) b.use(pick(b, ['#e2bd8a', '#d8ae78', '#ecc795']), { vary: 0.05, snow: 0.5 }).move(-0.2 + i * 0.062, 0.02 + k * 0.022, 0.52, () => b.turn(0.2 + (k % 2) * 0.03, () => b.box(0.056, 0.019, 0.2, { bevel: 0 })));
      // Le tas de sciure, sous la scie.
      b.use('#e8c48c', { vary: 0.03, snow: 0.8 }).move(0.33, 0.02, 0.48, () => b.lathe([[0.09, 0], [0.05, 0.03], [0, 0.048]], 9, { rough: 0.08 }));
    },
  };
})();

/** Atomique : l'atelier rond, bâti autour d'un séquoia que l'on n'a pas coupé ; un porche en A, le bras mécanique devant. */
const workshop5: Partial<Craft> = (() => {
  const [cz, rx, rz, floor] = [-0.26, 0.47, 0.228, 0.05];
  const [low, high] = [0.6, 0.97];
  const at = (u: number, y: number, f = 1): Vec3 => [Math.sin(u * TAU) * rx * f, y, cz + Math.cos(u * TAU) * rz * f];
  const skirt: Spot = (u, w) => { const v = Math.max(0, w); return [Math.sin(u * TAU) * lerp(0.61, 0.085, v), lerp(low, high, v ** 1.35 * 0.9 + v * 0.1), cz + Math.cos(u * TAU) * lerp(0.39, 0.085, v)]; };
  const [px, half, tip] = [-0.075, 0.205, 0.86];
  const porch5 = aframe(half, 0.02, tip, -0.24, 0.09, 0.06);
  return {
    base: (b) => {
      glade(b, (a) => 0.705 + 0.01 * Math.sin(a * 3), { ferns: [0.2, 0.4, 0.55, 0.7], caps: [0.47], soil: '#93744d', moss: 9 });
      b.use('#e2d6bd', { vary: 0.02, snow: 0.6 }).move(0.08, 0, 0.3, () => loft(b, oblong(0.98, 0.48, 0.2, 4), [[0, -0.1], [0, 0.024], [-0.012, 0.03]]));
      b.use(REDWOOD[1], { vary: 0.02, snow: 0.6 });
      loft(b, round(rx + 0.05, 24, 0, rz + 0.05).map(([x, z]): Flat => [x, z + cz]), [[0, -0.3], [0, floor - 0.008], [-0.012, floor]]);
    },
    walls: (b) => {
      // Une couronne de verre et de séquoia, entre des montants clairs.
      const n = 22;
      for (let k = 0; k < n; k++) {
        const kind = [0, 1, 0, 2, 1, 0, 3, 1][(k * 3) % 8];
        const [u0, u1] = [k / n, (k + 1) / n];
        b.use([SEA, REDWOOD[0], LAMP, MINT][kind], { glow: kind === 2 ? 2 : kind ? 0 : 1, vary: 0.05, snow: 0 }).face([at(u0, floor), at(u1, floor), at(u1, low + 0.1), at(u0, low + 0.1)]);
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        bar(b, at(u0, floor, 1.01), at(u0, low + 0.1, 1.01), 0.014, 0.02);
      }
      for (const y of [floor + 0.012, 0.4]) b.use(REDWOOD[2], { vary: 0.02, snow: 0.3 }).tube(Array.from({ length: n + 1 }, (_, k) => at(k / n, y, 1.015)), y > 0.2 ? 0.01 : 0.016, 4);
      b.move(px, 0, 0.06, () => gable(b, 0.3, tip - 0.05, (y) => half * (1 - (y - 0.02) / (tip - 0.02)) - 0.01, [0.46], 4, { lit: (r, k) => r === 0 ? k % 3 === 0 : k > 1 }));
      b.move(px, 0, 0.055, () => { b.use(REDWOOD[1], { vary: 0.03, snow: 0.2 }); for (const s of [-1, 1]) timber(b, s * 0.115, 0.02, s * 0.115, 0.31, 0.022, 0.02); timber(b, -0.15, 0.305, 0.15, 0.305, 0.03, 0.024); });
    },
    roof: (b) => {
      tiles(b, skirt, { rows: 7, wide: 0.1, thick: 0.018, closed: true, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 7, collar: 4, deep: 1, moss: 0.4, seed: 1.4 }) });
      b.move(px, 0, 0, () => {
        porch5.forEach((s, k) => { tiles(b, s, { rows: 8, wide: 0.085, thick: 0.014, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 8, moss: 0.3, seed: k * 2 + 0.3 }) }); wood(b, REDWOOD, 0.6); const q = k ? 1 : 0; const [p, t] = [s(q, 0), s(q, 1)]; bar(b, [p[0], p[1] - 0.02, p[2]], [t[0] - p[0] * 0.1, t[1] + 0.08, t[2]], 0.024, 0.038, [0, 0, 1]); });
        b.move(0, tip + 0.1, 0.13, () => { b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0, -0.12, 0], [0, 0.02, 0]], 0.008, 4); b.move(0, 0.05, 0, () => starburst(b, 0.075, 10)); });
      });
      // Le séquoia passe par le milieu du toit ; un collier de cuivre l'en garde.
      sequoia(b, 0, cz, 0.072, 1.06, 1.47, 0.23, 3);
      b.use(SHELLAC, { vary: 0, snow: 0.7 }).move(0, high - 0.02, cz, () => b.lathe([[0.108, 0], [0.112, 0.012], [0.08, 0.04]], 12));
    },
    decor: (b) => {
      stack(b, 0.56, -0.26, 0.3, 5, 0.85);
      for (const x of [-0.17, 0.17]) globe(b, px + x, 0.36, 0.14);
      for (let k = 0; k < 4; k++) b.use(REDWOOD[k % 3], { vary: 0.05, snow: 0.5 }).move(-0.57, 0.02 + k * 0.022, -0.1, () => b.turn(0.35, () => b.box(0.1, 0.019, 0.26, { bevel: 0 })));
      fern(b, -0.3, 0.5, 0.9); fern(b, 0.18, 0.6, 0.8);
      rock(b, -0.6, 0.02, 0.12, 0.05);
    },
  };
})();

/** Stellaire : une souche polie pour plancher, un berceau de feuilles pour toit, et deux arbres qui tendent l'anneau où se tissent les outils. */
const workshop6: Partial<Craft> = (() => {
  const conch: Spot = (u, v) => {
    const [turn, open] = [(u - 0.5) * Math.PI * 1.02, lerp(1.8, 0.1, v)];
    return [Math.sin(open) * Math.sin(turn) * 0.46, 0.055 + Math.sin(open) * Math.cos(turn) * 0.62, -0.06 - Math.cos(open) * 0.43];
  };
  return {
    base: (b) => {
      mossy(b, (a) => 0.705 + 0.012 * Math.sin(a * 4 + 1));
      spores(b, 0.67, 7);
      // Le plancher : la coupe d'un arbre immense, ses cernes, son écorce.
      b.move(0, 0, -0.08, () => {
        b.use(TRUNK.mid, { vary: 0.05, snow: 0.5 }).lathe([[0.57, -0.2], [0.55, 0.02], [0.535, 0.055], [0.51, 0.06]], 26, { smooth: false, rough: 0.025 });
        b.use('#d9ab72', { vary: 0.02, snow: 0.4 }).lathe([[0.515, 0.0585], [0, 0.06]], 26);
        for (const r of [0.47, 0.39, 0.3, 0.2, 0.1]) b.use('#b9874f', { vary: 0.02, snow: 0.4 }).lathe([[r, 0.0605], [r - 0.014, 0.0612]], 24);
      });
    },
    walls: (b) => {
      // Deux troncs jumeaux, tressés, qui se penchent pour tenir l'anneau.
      for (const s of [-1, 1]) {
        for (let q = 0; q < 3; q++) {
          const path = Array.from({ length: 9 }, (_, k): Vec3 => { const f = k / 8; const a = f * 5 + (q * TAU) / 3; const e = 0.036 * (1 - 0.6 * f); return [s * (0.51 + 0.09 * Math.sin(f * 2.9) - 0.215 * f * f + Math.cos(a) * e), -0.03 + f * 1.05, 0.02 + 0.05 * f + Math.sin(a) * e]; });
          b.use(ALIVE[q], { vary: 0.05, snow: 0.3 }).tube(path, path.map((_, k) => 0.034 - 0.0024 * k), 6);
        }
        for (let k = 0; k < 4; k++) { const a = k * 1.5 + 0.4; b.use(mix(ALIVE[1], MOSS[1], 0.25), { vary: 0.04, snow: 0.5 }).tube([[s * 0.5 + Math.sin(a) * 0.03, 0.12, 0.02 + Math.cos(a) * 0.03], [s * 0.5 + Math.sin(a) * 0.085, 0.07, 0.02 + Math.cos(a) * 0.085], [s * 0.5 + Math.sin(a) * 0.14, 0.0, 0.02 + Math.cos(a) * 0.14]], [0.03, 0.024, 0.008], 5); }
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(s * 0.325, 1.0, 0.065, () => b.ball(0.036, 0.036, 0.036, { detail: 1 }));
        shelf(b, s * 0.6, 0.52, 0.06, 0.05, '#f0e3cb', 3);
        shelf(b, s * 0.585, 0.42, 0.07, 0.036, '#d9c2ee', 3);
      }
    },
    roof: (b) => {
      // Le berceau : des nervures de bois vivant, doublées de miel, sous les feuilles.
      shell(b, conch, 12, 6, 0.026, () => b.use('#5f8a3c', { vary: 0.05, snow: 0.8 }), (i) => b.use(i % 2 ? '#d6ad7a' : '#c79a66', { vary: 0.03, snow: 0.1 }), () => wood(b, ALIVE));
      for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6; b.use(ALIVE[i % 3], { vary: 0.04, snow: 0.2 }).tube([0, 0.3, 0.6, 0.95].map((v) => { const p = conch(u, v); return [p[0] * 0.95, 0.055 + (p[1] - 0.055) * 0.95, p[2] + 0.01] as Vec3; }), [0.02, 0.018, 0.015, 0.01], 5); }
      const lobes: Lobe[] = [[0.12, 0.3, 0.14], [0.3, 0.34, 0.17], [0.5, 0.36, 0.18], [0.7, 0.34, 0.17], [0.88, 0.3, 0.14], [0.36, 0.66, 0.16], [0.64, 0.66, 0.16]].map(([u, v, r]): Lobe => { const p = conch(u, v); return [p[0] * 1.02, p[1] + 0.02, p[2] - 0.02, r, 0.8]; });
      foliage(b, lobes, 330, { reach: 0.68, size: 0.12, high: '#a8d860' });
      // La rive, en dents à la couleur du joueur, et ses lampes.
      const n = 18;
      for (let i = 0; i < n; i++) {
        const lip = (u: number, v: number, f = 1.03): Vec3 => { const p = conch(u, v); return [p[0] * f, 0.055 + (p[1] - 0.055) * f, p[2]]; };
        const line = [lip(i / n, -0.075), lip((i + 1) / n, -0.075), lip((i + 1) / n, 0.075), lip((i + 0.5) / n, 0.14), lip(i / n, 0.075)];
        if (i % 2) cream(b, 0); else team(b, 0);
        b.face(line).face([...line].reverse());
      }
      for (let k = 1; k < 8; k++) { const p = conch(k / 8, 0.02); b.use(k % 2 ? AMBER : AQUA, { glow: 3, vary: 0, snow: 0 }).move(p[0] * 0.94, p[1] * 0.94 - 0.014, p[2], () => b.ball(0.018, 0.024, 0.018, { detail: 0 })); }
      foliage(b, [[-0.4, 0.98, 0.03, 0.09, 0.8], [0.4, 0.98, 0.03, 0.09, 0.8]], 50, { reach: 0.6, size: 0.085, high: '#a8d860' });
    },
    decor: (b) => {
      glowcap(b, 0.53, 0.02, 0.3, 0.085, 0.2, { lean: 0.1, dots: 4, around: 11 });
      glowcap(b, 0.6, 0.02, 0.18, 0.05, 0.1, { hue: '#d9c2ee', light: LILAC, dots: 3, around: 9 });
      glowcap(b, -0.52, 0.02, 0.33, 0.07, 0.15, { hue: '#d9c2ee', light: LILAC, lean: -0.1, dots: 4, around: 10 });
      glowcap(b, -0.43, 0.02, 0.44, 0.045, 0.08, { dots: 3, around: 9 });
      for (let k = 0; k < 2; k++) rounds(b, [[0.01 - k * 0.03, 0.51 + k * 0.1, 0.075 - k * 0.01]], 0.03, '#d9ab72');
      fern(b, 0.3, 0.56, 0.9, 0.02); fern(b, -0.62, -0.1, 0.8, 0.02);
    },
  };
})();

// ========================================================== les fonderies

const hot = (b: Builder, color: string): void => void b.use(color, { glow: 2, snow: 0, vary: 0 });
const puck = (b: Builder, r: number, d: number, n = 14): void => void b.pitch(Math.PI / 2, () => b.lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], n));
/** Le haut d'une cheminée, vu d'en haut : la braise, et quelques charbons. */
function throat(b: Builder, r: number, y: number): void {
  hot(b, '#ff7a24');
  b.move(0, y, 0, () => b.lathe([[r, 0], [0, 0.012]], 12));
  for (let k = 0; k < 5; k++) { if (k % 2) b.use('#2b2422', { snow: 0 }); else hot(b, '#ffb347'); b.move(Math.cos(k * 1.26) * r * 0.5, y + 0.015, Math.sin(k * 1.26) * r * 0.5, () => b.ball(r * 0.26, r * 0.2, r * 0.26, { detail: 0 })); }
}

/** Bronze : une meule de charbonnier, bûches dressées sous un dôme de gazon ; un arbre courbé sert de ressort aux soufflets. */
const smelter2: Partial<Craft> = (() => {
  const [cx, cz] = [-0.11, -0.14];
  const lean: Spot = (u, v) => [lerp(lerp(0.2, 0.62, u), lerp(0.2, 0.57, u), v), lerp(lerp(0.47, 0.45, u), 0.74, v) - 0.02 * Math.sin(v * Math.PI), lerp(lerp(0.05, 0.02, u), -0.43, v)];
  return {
    base: (b) => {
      glade(b, (a) => 0.67 + 0.022 * Math.sin(a * 3 + 2), { ferns: [0.62, 0.72, 0.82], caps: [0.79], soil: '#83603f', moss: 6 });
      b.move(cx, 0, cz, () => {
        b.use('#5a4331', { vary: 0.03, snow: 0.3 }).lathe([[0.36, -0.3], [0.35, 0], [0.31, 0.3], [0.28, 0.45]], 18);
        // Les bûches dressées contre la meule, qui laissent passer la gueule.
        for (let k = 0; k < 27; k++) {
          const a = 0.62 + ((k + 0.5) / 27) * (TAU - 1.24);
          const [s, c, h] = [Math.sin(a), Math.cos(a), 0.43 + b.random() * 0.06];
          log(b, [s * 0.385, -0.06, c * 0.385], [s * 0.315, h, c * 0.315], 0.036, pick(b, [TRUNK.mid, TRUNK.high, '#8d6540', '#6b4a32']));
        }
      });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      // Le dôme de terre et de gazon.
      b.use(MOSS[0], { vary: 0.09, snow: 0.8 }).lathe([[0.33, 0.4], [0.345, 0.45], [0.31, 0.56], [0.24, 0.68], [0.172, 0.75]], 14, { smooth: false, rough: 0.05 });
      for (let k = 0; k < 15; k++) { const [a, v] = [k * 2.4, (k % 5) / 5]; const [r, y] = [lerp(0.33, 0.2, v), lerp(0.48, 0.71, v)]; b.turn(a, () => b.move(0, y, r, () => b.pitch(0.8 - v * 0.2, () => pad(b, 0.085 - v * 0.025, 0.028)))); }
      for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.2; b.use(k % 2 ? '#7fb04e' : '#5f9440', { vary: 0.08, sway: 0.04, snow: 0.8 }).blade([Math.sin(a) * 0.31, 0.55, Math.cos(a) * 0.31], [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], 0.09, 0.03, [Math.sin(a), 0.3, Math.cos(a)], 0.95, 0.05, 0.02); }
      // La cheminée de terre, sa bande peinte entre deux cercles de bronze.
      b.use('#c98f60', { vary: 0.01, snow: 0.3 }).lathe([[0.182, 0.72], [0.162, 0.86], [0.15, 1.06]], 18, { rough: 0.012 });
      b.use('#8a5a42', { snow: 0.2 }).lathe([[0.152, 1.05], [0.144, 1.14], [0.138, 1.24]], 16, { rough: 0.02 });
      b.use('#40302b', { snow: 0 }).lathe([[0.14, 1.23], [0.158, 1.245], [0.158, 1.31], [0.136, 1.33], [0.1, 1.32], [0.092, 1.18]], 16, { rough: 0.02 });
      throat(b, 0.1, 1.23);
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[0.166, 0.86], [0.174, 0.862], [0.161, 1.0], [0.153, 1.002]], 18);
      for (let k = 0; k < 9; k++) b.use(CREAM, { vary: 0.02, snow: 0.2 }).turn((k / 9) * TAU + 0.35, () => b.move(0, 0.928, 0.17, () => b.pitch(-0.1, () => b.slab([[-0.032, -0.03], [0.032, -0.03], [0, 0.034]], 0.01))));
      b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 });
      for (const [y, r] of [[0.84, 0.166], [0.998, 0.154]]) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.017, 0.006], [r + 0.016, 0.022], [r - 0.006, 0.028]], 18));
    }),
    roof: (b) => {
      // L'appentis du charbon, sur ses fourches.
      tiles(b, lean, { rows: 5, wide: 0.095, thick: 0.024, under: '#3b2818', paint: shingled(b, BARKED, { rows: 5, moss: 0.42, seed: 0.7 }) });
      for (const u of [0, 1]) b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.04, 0.5, 1.03].map((v) => over(lean, u, v, 0.014)), 0.02, 4);
      for (const [u, v] of [[0.08, 0.07], [0.93, 0.07], [0.93, 0.9]]) { const p = lean(u, v); forked(b, p[0], p[2], p[1] - 0.012, 0.024, v < 0.5); }
      mossRidge(b, [0.17, 0.765, -0.43], [0.6, 0.765, -0.43], 0.026, 3);
    },
    decor: (b) => {
      // Le jeune arbre courbé : il relève les soufflets à chaque coup.
      const bow: Vec3[] = [[0.645, -0.12, 0.27], [0.655, 0.16, 0.27], [0.63, 0.5, 0.25], [0.55, 0.77, 0.22], [0.44, 0.88, 0.2], [0.33, 0.87, 0.2]];
      b.use(TRUNK.high, { vary: 0.05, snow: 0.6 }).tube(bow, [0.036, 0.029, 0.025, 0.02, 0.015, 0.009], 6);
      foliage(b, [[0.6, 0.8, 0.2, 0.12, 0.85], [0.42, 0.97, 0.18, 0.1, 0.8]], 90, { reach: 0.72, size: 0.095 });
      for (const [p, q] of [[[0.36, 0.87, 0.2], [0.36, 0.42, 0.19]], [[0.53, 0.79, 0.215], [0.55, 0.52, 0.09]]] as [Vec3, Vec3][]) b.use(ROPE, { vary: 0, snow: 0.2 }).tube([p, q], 0.006, 3);
      stack(b, -0.58, -0.1, 0.4, 5, 0.8);
      jar(b, 0.46, 0.45, 0.9);
      b.use(WOOD_PALE, { vary: 0.04, snow: 0.3 }).tube([[-0.56, 0.03, 0.12], [-0.47, 0.52, 0.0]], 0.012, 5);
      b.use('#4b3322', { vary: 0.03 }).move(-0.565, 0.02, 0.125, () => b.roll(-0.2, () => b.box(0.08, 0.1, 0.02, { bevel: 0.006 })));
    },
  };
})();

/** Quatre pans entre deux rectangles, le haut pouvant reculer : [largeur, profondeur, z, y]. */
const hood = ([w, d, z, y]: readonly number[], [w1, d1, z1, y1]: readonly number[]): Spot[] => ([[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]] as const).map(([p, q]): Spot => (u, v) => {
  const [s, t] = [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
  return [(s * lerp(w, w1, v)) / 2, lerp(y, y1, v) - 0.025 * Math.sin(Math.max(0, v) * Math.PI), lerp(z, z1, v) + (t * lerp(d, d1, v)) / 2];
});
const FIELDSTONE = ['#a49a8b', '#8f877b', '#b3a998'] as const;

/** Médiéval : la forge en bois debout ; seuls le foyer et la souche sont de pierre, un lanterneau à dragons abrite la braise. */
const smelter3: Partial<Craft> = (() => {
  const [cx, hz] = [0.08, -0.22];
  const [w, d, eave, peak] = [0.7, 0.35, 0.43, 0.9];
  const [low, high] = [[0.6, 0.42, -0.01, 0.4], [0.25, 0.25, -0.1, 0.98]] as const;
  const top = 1.35;
  const stones = (b: Builder, len: number, y0: number, y1: number, rows: number, wide: number, share: number, k: number): void => blocks(b, sheer(len - 0.02, y0, y1), rows, wide, (r, q) => b.use(FIELDSTONE[(q + r + k) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.012, share });
  return {
    base: (b) => {
      glade(b, (a) => 0.67 + 0.02 * Math.sin(a * 3 + 2), { ferns: [0.3, 0.42, 0.55], caps: [0.36], soil: '#83603f', moss: 6 });
      b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.5 }).move(cx, 0, 0.06, () => loft(b, oblong(0.6, 0.4, 0.03), [[0, -0.2], [0, 0.024], [-0.012, 0.034]]));
    },
    walls: (b) => {
      b.move(cx, 0, hz, () => {
        b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.4 });
        loft(b, oblong(w, d, 0.015), [[0.02, -0.3], [0.02, 0.06], [0, 0.075]], false);
        walls(b, w, d, (len, side) => {
          staves(b, len, 0.06, side % 2 ? (x) => Math.max(eave, peak - 0.05 - (Math.abs(x) / (len / 2 + 0.1)) * (peak - eave)) : () => eave + 0.03, side % 2 ? 6 : 9);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -len / 2, 0.1, len / 2, 0.1, 0.036, 0.018);
          if (side % 2) { timber(b, -len / 2, eave - 0.01, len / 2, eave - 0.01, 0.034, 0.02); b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, eave + 0.1, 0.012, () => plate(b, disc(0.045, 0, 10), 0.01)); }
          if (side) for (const x of side === 2 ? [-0.2, 0.2] : [0]) b.move(x, 0.16, 0.006, () => sash(b, 0.09, 0.15, { frame: TAR[2], round: true, lit: true, bars: [1, 1] }));
        });
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move((x * w) / 2, 0, (z * d) / 2, () => b.lathe([[0.036, -0.2], [0.036, 0.11], [0.046, 0.12], [0.042, 0.15], [0.027, 0.16], [0.025, eave]], 8));
      });
      b.move(cx, 0, 0, () => {
        // Le foyer de pierre.
        b.use('#8f877b', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(0.52, 0.36, 0.015), [[0.012, -0.2], [0.012, 0.05], [0, 0.06], [0, 0.42]], false);
        walls(b, 0.52, 0.36, (len, side) => stones(b, len, 0.05, 0.36, 3, 0.12, side ? 0.75 : 1, side), [0, 1, 3]);
        // La souche de pierre, sa braise, et le petit toit qui la couvre.
        b.move(0, 0, high[2], () => {
          b.use('#8f877b', { vary: 0.02, snow: 0.3 });
          loft(b, oblong(0.225, 0.225, 0.015), [[0, high[3] - 0.08], [-0.004, top], [0.014, top + 0.012], [0.014, top + 0.035], [-0.03, top + 0.036], [-0.035, top - 0.02]], false);
          walls(b, 0.215, 0.215, (_, k) => stones(b, 0.21, 1.0, top - 0.01, 4, 0.09, 0.62, k));
          b.use('#2b2422', { snow: 0, vary: 0 }).move(0, top - 0.02, 0, () => b.box(0.17, 0.008, 0.17, { bevel: 0 }));
          throat(b, 0.08, top - 0.008);
          for (const p of [-1, 1]) for (const q of [-1, 1]) { b.use(STAVE[1], { vary: 0.04, snow: 0.3 }).tube([[p * 0.102, top + 0.02, q * 0.102], [p * 0.108, top + 0.19, q * 0.108]], 0.014, 5); }
        });
      });
    },
    roof: (b) => {
      b.move(cx, 0, hz, () => {
        const roof = slopes(w + 0.12, d + 0.18, eave - 0.03, peak, 0.03, 0.03);
        roof.forEach((s, k) => scales(b, s, { rows: 5, wide: 0.112, paint: shingled(b, TAR, { rows: 5, moss: 0.34, seed: k * 2.1 + 0.8 }) }));
        for (const u of [0, 1]) verge(b, roof, u, 0.019, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        for (const q of [-1, 1]) b.move((q * (w + 0.12)) / 2, peak + 0.025, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => dragon(b, 0.8)));
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, 0]; }, 9, 0.026, () => b.use(TAR[1], { vary: 0.08 }));
      });
      b.move(cx, 0, 0, () => {
        // La hotte, couverte d'écailles jusqu'à la souche.
        hood(low, high).forEach((s, k) => {
          scales(b, s, { rows: 6, wide: 0.1, paint: shingled(b, TAR, { rows: 6, collar: 4, moss: 0.24, seed: k * 1.7 + 0.4 }) });
          b.use(TAR[2], { vary: 0.03, snow: 0.6 }).tube([-0.02, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.018, 0.015, 0.012], 4);
        });
        b.move(0, 0, high[2], () => {
          pans(0.36, 0.015, top + 0.17, top + 0.36, 0.04).forEach((s, k) => scales(b, s, { rows: 3, wide: 0.075, paint: shingled(b, TAR, { rows: 3, moss: 0.3, seed: k + 0.2 }) }));
          b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.4 }).move(0, top + 0.35, 0, () => b.lathe([[0.022, 0], [0.012, 0.02], [0.02, 0.035], [0, 0.07]], 7));
        });
      });
    },
    decor: (b) => {
      stack(b, 0.55, -0.24, 0.15, 3, 0.85);
      // La réserve de charbon de bois, dans une hotte d'osier.
      basket(b, 0.46, 0.35, 0.95, '#33313a');
      for (let k = 0; k < 2; k++) b.use(k % 2 ? '#33313a' : '#45434d', { vary: 0.05, snow: 0.3 }).move(-0.05 + k * 0.03, 0.03, 0.55 + (k % 2) * 0.03, () => b.ball(0.024, 0.02, 0.022, { detail: 0 }));
    },
  };
})();

/** Une cuve de bois cerclée de fer, son toit pointu de bardeaux. */
function vat(b: Builder, r: number, h: number, seed: number): void {
  const n = 12;
  const at = (k: number, y: number): Vec3 => [Math.sin((k / n) * TAU) * r, y, Math.cos((k / n) * TAU) * r];
  for (let k = 0; k < n; k++) b.use(pick(b, ['#c99a62', '#b98a55', '#d3a56b']), { vary: 0.05, snow: 0.2 }).face([at(k, -0.3), at(k + 1, -0.3), at(k + 1, h), at(k, h)]);
  b.use(IRON, { vary: 0.02, snow: 0.3 });
  for (const f of [0.14, 0.42, 0.7]) b.move(0, h * f, 0, () => b.lathe([[r - 0.004, 0], [r + 0.008, 0.003], [r + 0.008, 0.02], [r - 0.004, 0.023]], n));
  b.move(0, h, 0, () => {
    tiles(b, (u, v) => [Math.sin(u * TAU) * lerp(r + 0.045, 0.008, v), -0.02 + 0.2 * v, Math.cos(u * TAU) * lerp(r + 0.045, 0.008, v)], { rows: 4, wide: 0.075, thick: 0.013, closed: true, under: '#2f4234', paint: shingled(b, GREEN, { rows: 4, collar: 2, deep: 1, moss: 0.25, seed }) });
    b.use(LACE, { vary: 0.02, snow: 0.5 }).lathe([[0.016, 0.17], [0.01, 0.2], [0.018, 0.215], [0, 0.26]], 6);
  });
}

/** Industriel : le haut fourneau en habit de bois, tour à pans de bardage miel, galerie en dentelle, cuves cerclées. */
const smelter4: Partial<Craft> = (() => {
  const [cx, cz, sw, sd, sh, deckY] = [-0.04, -0.13, 0.5, 0.44, 0.33, 1.22];
  const n = 8;
  const wide = (y: number): number => lerp(0.238, 0.158, (y - 0.42) / 0.78);
  const at = (k: number, y: number, r = wide(y)): Vec3 => [Math.sin(((k + 0.5) / n) * TAU) * r, y, Math.cos(((k + 0.5) / n) * TAU) * r];
  return {
    base: (b) => {
      glade(b, (a) => 0.67 + 0.015 * Math.sin(a * 4 + 1), { ferns: [0.3, 0.45, 0.58], caps: [0.68], soil: '#a27d50', moss: 6 });
      b.use('#cbb894', { vary: 0.02, snow: 0.4 }).move(0, 0, 0.32, () => loft(b, oblong(0.5, 0.44, 0.03), [[0, -0.2], [0, 0.026], [-0.01, 0.03]]));
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // Le pied est de galets, pour le feu.
        b.use('#8f877b', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(sw, sd, 0.015), [[0.02, -0.3], [0.02, 0.05], [0, 0.06], [0, sh + 0.05]], false);
        walls(b, sw, sd, (len, side) => { blocks(b, sheer(len - 0.02, 0.05, sh), 3, 0.11, (r, q) => b.use(FIELDSTONE[(q + r + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.012, share: side ? 0.7 : 0.6 }); });
        for (const s of pans(0.66, 0.4, sh, 0.47, 0.014, 0.6, 0.4)) tiles(b, s, { rows: 3, wide: 0.066, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 3, moss: 0.25, seed: 0.6 }) });
        walls(b, 0.64, 0.58, (len) => lace(b, [-len / 2, sh + 0.005, 0], [len / 2, sh + 0.005, 0], 8, 0.04), [0, 1, 3]);
        // La tour à huit pans : planches à clin, cornières blanches, un lé peint.
        const rows = 12;
        for (let k = 0; k < n; k++) {
          for (let r = 0; r < rows; r++) {
            const [y0, y1] = [lerp(0.43, 1.19, r / rows), lerp(0.43, 1.19, (r + 1) / rows)];
            if (r > 4 && r < 9) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }); else if (r === 4 || r === 9) b.use(CREAM, { vary: 0.02, snow: 0.2 }); else b.use('#dcae6b', { vary: 0.045, snow: 0.2 });
            const [f, g] = [wide(y0) + 0.012, wide(y1) + 0.001];
            b.face([at(k - 1, y0, f), at(k, y0, f), at(k, y1, g), at(k - 1, y1, g)]);
            b.use('#8f6238', { vary: 0.03, snow: 0 }).face([at(k - 1, y0, f - 0.012), at(k, y0, f - 0.012), at(k, y0, f), at(k - 1, y0, f)]);
          }
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          bar(b, at(k, 0.42, wide(0.42) + 0.008), at(k, 1.2, wide(1.2) + 0.008), 0.026, 0.026);
          // Des ouïes où rougeoie la cuve.
          if (k % 2 === 0) b.turn((k / n) * TAU, () => b.move(0, 0.5, wide(0.52) * 0.924 + 0.012, () => b.pitch(-0.1, () => { b.use(LACE, { vary: 0, snow: 0.2 }); plate(b, arch(0.09, 0.13, 6), 0.014); b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.014, 0.0155, () => b.face(arch(0.062, 0.1, 6).map(([x, y]): Vec3 => [x, y, 0]))); })));
        }
        for (let k = 0; k < n; k++) b.use(CREAM, { vary: 0, snow: 0.3 }).turn((k / n) * TAU, () => b.move(0, 0.84, wide(0.84) * 0.924 + 0.014, () => b.pitch(-0.1, () => b.slab([[-0.045, -0.045], [0.045, -0.045], [0, 0.055]], 0.01))));
      });
      // Les cuves à vent, et les tuyaux de cuivre.
      b.move(0.31, 0, -0.4, () => vat(b, 0.092, 0.68, 0.4));
      b.move(0.5, 0, -0.24, () => vat(b, 0.092, 0.68, 1.3));
      b.use('#69b09a', { vary: 0.02, snow: 0.5 });
      b.tube([[0.05, 1.36, -0.16], [0.2, 1.37, -0.27], [0.27, 1.3, -0.33], [0.28, 1.1, -0.34], [0.28, 0.78, -0.35]], 0.026, 7);
      b.tube([[0.42, 0.3, -0.24], [0.3, 0.5, -0.18], [cx + 0.2, 0.55, cz - 0.02]], 0.024, 6);
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        // La galerie du gueulard : consoles, plancher, dentelle et garde-corps blanc.
        for (let k = 0; k < n; k++) {
          b.use(LACE, { vary: 0.02, snow: 0.4 });
          b.tube([at(k, 1.06, 0.18), at(k, deckY - 0.015, 0.235)], 0.011, 4);
          const [p, q] = [at(k - 1, deckY - 0.005, 0.25), at(k, deckY - 0.005, 0.25)];
          lace(b, p, q, 3, 0.05);
          b.use(LACE, { vary: 0.02, snow: 0.4 }).tube([at(k - 1, deckY + 0.105, 0.24), at(k, deckY + 0.105, 0.24)], 0.009, 4).tube([at(k, deckY, 0.24), at(k, deckY + 0.125, 0.24)], 0.01, 4);
          b.tube([at(k - 1, deckY + 0.01, 0.24), at(k, deckY + 0.1, 0.24)], 0.005, 3).tube([at(k - 1, deckY + 0.1, 0.24), at(k, deckY + 0.01, 0.24)], 0.005, 3);
          b.use('#c99a62', { vary: 0.06, snow: 0.6 }).face([at(k - 1, deckY + 0.012, 0.25), at(k, deckY + 0.012, 0.25), [0, deckY + 0.012, 0]]);
          b.use('#8f6238', { vary: 0.03, snow: 0 }).face([at(k, deckY - 0.01, 0.25), at(k - 1, deckY - 0.01, 0.25), [0, deckY - 0.01, 0]]);
        }
        b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0.13, deckY + 0.01], [0.115, deckY + 0.05], [0.115, deckY + 0.165]], 16);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.113, deckY + 0.155], [0.14, deckY + 0.17], [0.14, deckY + 0.205], [0.106, deckY + 0.212], [0.1, deckY + 0.12]], 16);
        throat(b, 0.104, deckY + 0.165);
      });
      // La maison du souffle : un pignon de dentelle, comme à la scierie.
      b.move(-0.38, 0, -0.29, () => {
        const [w, d, eave, peak] = [0.27, 0.28, 0.36, 0.64];
        b.use('#8f877b', { vary: 0.03, snow: 0.4 });
        loft(b, oblong(w, d, 0.01), [[0.012, -0.3], [0.012, 0.06], [0, 0.07]], false);
        walls(b, w, d, (len, side) => {
          lap(b, 0.065, side % 2 ? eave + 0.02 : peak - 0.03, side % 2 ? 6 : 11, side % 2 ? () => len / 2 : (y) => Math.min(len / 2, (len / 2 + 0.05) * ((peak - y) / (peak - eave))), '#dcae6b');
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.012), 0.06, s * (len / 2 - 0.012), eave, 0.024, 0.016);
          if (side !== 1) b.move(0, 0.14, 0.012, () => sash(b, 0.1, 0.16, { frame: LACE, lit: true, bars: [1, 1], edge: 0.016 }));
        });
        b.turn(Math.PI / 2, () => { slopes(d + 0.1, w + 0.1, eave - 0.02, peak, 0.008).forEach((s, k) => tiles(b, s, { rows: 5, wide: 0.062, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 5, collar: 3, deep: 1, moss: 0.25, seed: k + 0.6 }) })); coping(b, (f) => [(f - 0.5) * (d + 0.08), peak + 0.008, 0], 3, 0.02, () => b.use(LACE, { vary: 0.04, snow: 0.9 })); });
        b.move(0, 0, (d + 0.1) / 2 + 0.004, () => { lace(b, [-w / 2 - 0.05, eave - 0.015, 0], [0, peak + 0.01, 0], 5, 0.04); lace(b, [0, peak + 0.01, 0], [w / 2 + 0.05, eave - 0.015, 0], 5, 0.04); });
      });
    },
    decor: (b) => {
      gaslight(b, -0.27, 0.53, 0.3);
      stack(b, 0.6, 0.0, 0.2, 5, 0.8);
    },
  };
})();

/** Atomique : la tour de refroidissement en douves de séquoia, vrillée comme un sucre d'orge ; la salle des commandes en A. */
const smelter5: Partial<Craft> = (() => {
  const [tx, tz, fx, fz] = [-0.24, -0.22, 0.13, 0.08];
  const waist = (y: number): number => 0.172 + 0.14 * ((1.02 - y) / 0.92) ** 2 * (y < 1.02 ? 1 : 2.6);
  const [y0, y1] = [0.12, 1.36];
  const [ax, half, tip, zb, zf] = [0.38, 0.225, 0.86, -0.49, -0.12];
  const roof = aframe(half, 0.02, tip, zb, zf, 0.09);
  return {
    base: (b) => {
      glade(b, (a) => 0.67 + 0.01 * Math.sin(a * 3), { ferns: [0.18, 0.55, 0.8], caps: [0.83], soil: '#93744d', moss: 8 });
      b.use(REDWOOD[1], { vary: 0.02, snow: 0.6 }).move(tx, 0, tz, () => b.lathe([[0.345, -0.2], [0.345, 0.044], [0.33, 0.058], [0.28, 0.06]], 26));
      b.use(SEA, { glow: 1, vary: 0, snow: 0 }).move(tx, 0.052, tz, () => b.lathe([[0.285, 0], [0, 0.002]], 20));
      b.use('#e2d6bd', { vary: 0.02, snow: 0.6 }).move(0.12, 0, 0.27, () => loft(b, oblong(0.72, 0.46, 0.18, 4), [[0, -0.1], [0, 0.024], [-0.012, 0.03]]));
      b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(fx, 0, fz, () => b.lathe([[0.27, -0.2], [0.27, 0.036], [0.255, 0.05], [0, 0.052]], 24));
    },
    walls: (b) => {
      b.move(tx, 0, tz, () => {
        // Des douves vrillées : trois rayures montent en spirale à la couleur du joueur.
        const n = 24;
        const at = (k: number, y: number, f = 1): Vec3 => { const a = (k / n + 0.02 + ((y - y0) / (y1 - y0)) * 0.27) * TAU; return [Math.sin(a) * waist(y) * f, y, Math.cos(a) * waist(y) * f]; };
        const rows = [0, 0.17, 0.35, 0.53, 0.7, 0.86, 1].map((v) => lerp(y0, y1, v));
        for (let k = 0; k < n; k++) for (let r = 1; r < rows.length; r++) {
          const i = k % 8;
          if (i === 0 || i === 2) b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }); else if (i === 1) b.use(CREAM, { vary: 0, snow: 0.4 }); else b.use(REDWOOD[(k * 2) % 3], { vary: 0.02, snow: 0.3 });
          b.face([at(k, rows[r - 1]), at(k + 1, rows[r - 1]), at(k + 1, rows[r]), at(k, rows[r])]);
          if (r > 3) b.use('#7a4630', { vary: 0.03, snow: 0 }).face([at(k, rows[r], 0.93), at(k + 1, rows[r], 0.93), at(k + 1, rows[r - 1], 0.93), at(k, rows[r - 1], 0.93)]);
        }
        const [r0, r1] = [waist(y0), waist(y1)];
        b.use(SHELLAC, { vary: 0, snow: 0.7 });
        b.lathe([[r0 - 0.02, y0 - 0.012], [r0 + 0.012, y0 - 0.008], [r0 + 0.012, y0 + 0.018], [r0 - 0.002, y0 + 0.022]], 22);
        b.lathe([[r1 - 0.002, y1 - 0.02], [r1 + 0.018, y1 - 0.01], [r1 + 0.018, y1 + 0.016], [r1 - 0.016, y1 + 0.018], [r1 - 0.018, y1 - 0.03]], 22);
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 });
        for (const y of [0.34, 1.12]) b.move(0, y, 0, () => b.lathe([[waist(y) - 0.002, 0], [waist(y) + 0.009, 0.004], [waist(y + 0.02) + 0.009, 0.018], [waist(y + 0.02) - 0.002, 0.022]], 22));
        for (let k = 0; k < 11; k++) for (const s of [-1, 1]) { wood(b, REDWOOD, 0.3); b.tube([[Math.sin(((k + 0.5) / 11) * TAU) * 0.325, 0.04, Math.cos(((k + 0.5) / 11) * TAU) * 0.325], [Math.sin(((k + 0.5 + s * 0.42) / 11) * TAU) * (r0 - 0.004), y0, Math.cos(((k + 0.5 + s * 0.42) / 11) * TAU) * (r0 - 0.004)]], 0.012, 4); }
        b.use('#eef7f2', { vary: 0, snow: 0, glow: 1 }).move(0, 0.98, 0, () => b.lathe([[0.162, 0], [0.1, 0.03], [0, 0.04]], 14));
        // L'éclair : ici, on fond à l'électricité.
        b.turn(0.5, () => b.move(0, 0.72, waist(0.72) + 0.012, () => b.pitch(-0.12, () => {
          b.use(SHELLAC, { vary: 0, snow: 0.2 });
          puck(b, 0.105, 0.024, 18);
          b.use(MINT, { vary: 0, snow: 0.2 });
          puck(b, 0.092, 0.03, 18);
          b.use('#ffd24a', { glow: 2, vary: 0, snow: 0 });
          for (const s of [0, Math.PI]) b.roll(s, () => b.face([[-0.034, -0.012, 0.0165], [0.012, -0.012, 0.0165], [0.036, 0.072, 0.0165], [-0.004, 0.072, 0.0165]]));
        })));
      });
      // La salle des commandes : un pignon de verre sous un toit en A.
      const wide = (y: number): number => half * (1 - (y - 0.02) / (tip - 0.02)) - 0.01;
      b.move(ax, 0, zf - 0.02, () => gable(b, 0.04, tip - 0.05, wide, [0.3, 0.54], 4, { lit: (r, k) => (r === 0 && k > 1) || (r === 1 && k === 1) }));
      b.move(ax, 0, zb + 0.03, () => b.turn(Math.PI, () => staves(b, wide(0.03) * 2, 0.02, (x) => Math.max(0.03, tip - 0.05 - Math.abs(x) * (tip / half)), 7, REDWOOD, false)));
    },
    roof: (b) => {
      b.move(ax, 0, 0, () => {
        roof.forEach((s, k) => {
          tiles(b, s, { rows: 8, wide: 0.095, thick: 0.016, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 8, moss: 0.4, seed: k * 2 + 0.7 }) });
          if (!k) banded(b, s, 0.26, 0.7); else banded(b, s, 0.3, 0.74);
          for (const u of [0, 1]) { wood(b, REDWOOD, 0.6); const [p, t] = [s(u, 0), s(u, 1)]; bar(b, [p[0], p[1] - 0.02, p[2]], [t[0] - p[0] * 0.09, t[1] + 0.075, t[2]], 0.024, 0.038, [0, 0, 1]); }
        });
        b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, tip + 0.01, zb], [0, tip + 0.01, zf + 0.09]], 0.016, 5);
        b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0, tip, -0.32], [0, tip + 0.13, -0.32]], 0.008, 4);
        b.move(0, tip + 0.19, -0.32, () => starburst(b, 0.085, 11));
      });
      sequoia(b, 0.1, -0.45, 0.046, 0.88, 1.5, 0.17, 4);
    },
    decor: (b) => {
      stack(b, -0.52, 0.02, 0.5, 5, 0.8);
      for (const [x, z] of [[0.17, -0.06], [0.61, -0.06]]) globe(b, x, 0.12, z, 0.03);
      fern(b, -0.14, 0.44, 0.9); fern(b, 0.62, 0.02, 0.8); fern(b, -0.24, 0.54, 0.7);
      rock(b, -0.6, 0.02, 0.06, 0.05);
    },
  };
})();

/** Stellaire : un tronc creux où couve le feu, dont les branches portent un petit soleil ; l'or descend entre les racines. */
const smelter6: Partial<Craft> = (() => {
  const [cx, cz] = [-0.05, -0.13];
  const line: Flat[] = [[0.315, 0.05], [0.318, 0.14], [0.295, 0.28], [0.235, 0.46], [0.175, 0.62], [0.145, 0.76], [0.148, 0.88]];
  const radius = (y: number): number => { const k = Math.max(1, line.findIndex((p) => p[1] >= y)); const [p, q] = [line[k - 1], line[k] ?? line[line.length - 1]]; return lerp(p[0], q[0], clamp((y - p[1]) / (q[1] - p[1]), 0, 1)); };
  const sun: Vec3 = [0, 1.24, 0];
  return {
    base: (b) => {
      mossy(b, (a) => 0.67 + 0.012 * Math.sin(a * 4 + 1));
      spores(b, 0.63, 6, AMBER);
      b.move(cx, 0, cz, () => {
        b.use('#8a6a45', { vary: 0.03, snow: 0.6 }).lathe([[0.43, -0.2], [0.42, 0.03], [0.4, 0.052], [0.28, 0.06]], 22, { smooth: false, rough: 0.03 });
        // Les racines, qui laissent le devant à la coulée.
        for (let k = 0; k < 9; k++) { const a = 0.75 + (k / 8) * (TAU - 1.5); const [s, c] = [Math.sin(a), Math.cos(a)]; b.use(mix(pick(b, ALIVE), MOSS[1], 0.22), { vary: 0.04, snow: 0.5 }).tube([[s * 0.29, 0.17, c * 0.29], [s * 0.39, 0.075, c * 0.39], [s * 0.5, -0.03, c * 0.5]], [0.05, 0.036, 0.012], 5); }
      });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      // Le feu que l'on devine, et les troncs qui le tiennent, tressés.
      b.use('#ff9d3c', { glow: 2, vary: 0, snow: 0 }).lathe(line.map(([r, y]): Flat => [r * 0.9, y]), 18);
      const tress = (v: number): Flat => { const y = lerp(0.02, 0.9, v); return [radius(y) - 0.014, y]; };
      const near = (k: number, way: number): number => { const n = 11; const u = k / n + 0.02; const f = (((u + 0.5) % 1) + 1) % 1 - 0.5; return Math.abs(f + way * 0.02) < 0.11 ? 0.34 : 0; };
      braid(b, 11, tress, 0.16, (v) => 0.044 - 0.018 * v, { steps: 6, from: near, spin: 0.02 });
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.8, 0, () => b.lathe([[0.15, 0], [0.176, 0.006], [0.176, 0.022], [0.15, 0.028]], 18));
      hot(b, '#ff7a24');
      b.move(0, 0.862, 0, () => b.lathe([[0.12, 0], [0.05, 0.03], [0, 0.04]], 12));
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      // Six branches s'ouvrent et portent l'anneau ; un collier de feuilles et de pétales.
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) * TAU) / 6;
        const y = sun[1] - Math.sin(0.3) * 0.3 * Math.cos(a);
        b.use(ALIVE[k % 3], { vary: 0.04, snow: 0.4 }).turn(a, () => b.tube([0, 0.2, 0.42, 0.64, 0.84, 1].map((f): Vec3 => [0.03 * Math.sin(f * 6), lerp(0.74, y, f), 0.13 + 0.25 * Math.sin(f * 1.9) - 0.03 * f]), [0.04, 0.036, 0.03, 0.025, 0.02, 0.015], 6));
      }
      foliage(b, [0, 1, 2, 3, 4, 5].map((k): Lobe => { const a = (k * TAU) / 6; return [Math.sin(a) * 0.23, 0.92 + (k % 2) * 0.03, Math.cos(a) * 0.23, 0.1, 0.8]; }), 170, { reach: 0.42, size: 0.1, high: '#a8d860' });
      b.move(...sun, () => b.pitch(0.3, () => {
        // L'anneau : des dents de bois peint, le dedans qui luit.
        const n = 20;
        const at = (u: number, r: number, y: number): Vec3 => [Math.sin((u / n) * TAU) * r, y, Math.cos((u / n) * TAU) * r];
        for (let k = 0; k < n; k++) {
          const paint = (): void => (k % 2 ? cream(b, 0) : team(b, 0));
          paint();
          b.face([at(k, 0.34, 0.02), at(k + 1, 0.34, 0.02), at(k + 1, 0.285, 0.02), at(k, 0.285, 0.02)]).face([at(k, 0.34, 0.02), at(k + 0.5, 0.405, 0), at(k + 1, 0.34, 0.02)]);
          b.use(ALIVE[2], { vary: 0.03, snow: 0.2 }).face([at(k + 1, 0.34, -0.02), at(k + 0.5, 0.405, 0), at(k, 0.34, -0.02)]).face([at(k, 0.285, -0.02), at(k + 1, 0.285, -0.02), at(k + 1, 0.34, -0.02), at(k, 0.34, -0.02)]);
          b.face([at(k, 0.34, -0.02), at(k + 0.5, 0.405, 0), at(k, 0.34, 0.02)]).face([at(k + 1, 0.34, 0.02), at(k + 0.5, 0.405, 0), at(k + 1, 0.34, -0.02)]);
          b.use(AMBER, { glow: 3, snow: 0, vary: 0 }).face([at(k + 1, 0.285, -0.02), at(k, 0.285, -0.02), at(k, 0.285, 0.02), at(k + 1, 0.285, 0.02)]);
        }
        for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8; b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube([[Math.sin(a) * 0.29, 0.0, Math.cos(a) * 0.29], [Math.sin(a) * 0.17, 0.0, Math.cos(a) * 0.17]], [0.005, 0.009], 4); }
      }));
    }),
    decor: (b) => {
      glowcap(b, 0.5, 0.02, -0.28, 0.1, 0.26, { hue: '#f0d9b0', light: AMBER, lean: 0.12, dots: 5, around: 11 });
      glowcap(b, 0.36, 0.02, -0.43, 0.065, 0.15, { light: AMBER, dots: 3, around: 9 });
      glowcap(b, -0.52, 0.02, -0.18, 0.08, 0.2, { hue: '#f0d9b0', light: AMBER, lean: -0.12, dots: 4, around: 10 });
      glowcap(b, -0.34, 0.02, 0.45, 0.045, 0.08, { light: AMBER, dots: 3, around: 8 });
      shelf(b, cx + 0.27, 0.42, cz + 0.13, 0.05, '#f0e3cb', 3);
      shelf(b, cx - 0.28, 0.36, cz + 0.1, 0.045, '#f0e3cb', 3);
      fern(b, 0.26, 0.54, 0.8, 0.02); fern(b, -0.55, 0.05, 0.8, 0.02);
    },
  };
})();

// ============================================================ les tours

/** Des marches fichées dans un tronc, qui montent en tournant de `u0` à `u1` (en tours), et leur main courante. */
function pegs(b: Builder, n: number, [u0, u1]: Flat, [y0, y1]: Flat, r: (y: number) => number, long: number, o: { tones?: readonly string[]; rail?: () => void; wide?: number; thick?: number } = {}): void {
  const { tones = HEWN, rail, wide = 0.075, thick = 0.024 } = o;
  const hand: Vec3[] = [];
  for (let k = 0; k < n; k++) {
    const [u, y] = [lerp(u0, u1, k / (n - 1)), lerp(y0, y1, k / (n - 1))];
    b.turn(u * TAU, () => balk(b, [0, y, r(y) - 0.03], [0, y, r(y) + long], wide, thick, tones, false));
    const q = r(y) + long * 0.93;
    const top: Vec3 = [Math.sin(u * TAU) * q, y + 0.13, Math.cos(u * TAU) * q];
    hand.push(top);
    if (rail && k % 2 === 0) { rail(); b.tube([[top[0], y, top[2]], top], 0.006, 3); }
  }
  if (rail) { rail(); b.tube(hand, 0.0075, 4); }
}

/** Bronze : un chêne vivant étêté, la plate-forme prise dans ses branches ; un cerf veille sur la porte. */
const tower2: Partial<Craft> = (() => {
  const [deckY, eave] = [1.42, 1.98];
  const path: Vec3[] = [[0, -0.14, 0], [0, 0.03, 0], [0.004, 0.3, -0.004], [-0.012, 0.8, -0.012], [0, 1.4, 0]];
  const rad = [0.3, 0.205, 0.182, 0.152, 0.15];
  const girth = (y: number): number => lerp(0.185, 0.145, clamp(y / 1.2, 0, 1));
  return {
    base: (b) => {
      glade(b, (a) => 0.4 + 0.012 * Math.sin(a * 3), { ferns: [0.22, 0.6, 0.78], caps: [0.4], moss: 4, litter: 7 });
    },
    walls: (b) => {
      bole(b, path, rad, { around: 12, roots: 6, moss: 4, free: 0 });
      // Les branches maîtresses, sciées à la hauteur du plancher.
      for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.use(TRUNK.mid, { vary: 0.06, snow: 0.3 }).tube([[x * 0.06, 0.98, z * 0.06], [x * 0.17, 1.2, z * 0.17], [x * 0.235, 1.4, z * 0.235]], [0.05, 0.04, 0.032], 6);
      for (const [from, to] of [[[0.08, 0.86, 0], [0.27, 1.12, 0.02]], [[0, 0.84, -0.08], [0.03, 1.12, -0.27]], [[-0.1, 0.56, -0.02], [-0.27, 0.74, -0.06]]] as Vec3[][]) bough(b, from, to, 0.034, 0.02);
      foliage(b, [[0.3, 1.14, 0.02, 0.165, 0.85], [0.05, 1.16, -0.3, 0.165, 0.85], [-0.3, 0.78, -0.08, 0.15, 0.85]], 190, { reach: 0.48, size: 0.11 });
      pegs(b, 15, [0.1, 0.96], [0.1, 1.33], girth, 0.14, { rail: () => b.use(ROPE, { vary: 0.03, snow: 0.2 }) });
      b.move(0, 0.045, 0.155, () => roundDoor(b, 0.115, { frame: PATINA, sill: HEWN[2], deep: 0.075, step: 0.12 }));
      b.move(0, 0.58, 0.15, () => { b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).pitch(Math.PI / 2, () => b.lathe([[0, 0], [0.062, 0.004], [0.066, 0.02], [0.05, 0.028], [0, 0.03]], 11)); b.move(0, 0, 0.05, () => b.turn(-Math.PI / 2, () => stag(b, 0.92))); });
      // Le plancher de poutres, ses boucliers.
      for (const z of [-0.2, 0.2]) balk(b, [-0.34, deckY - 0.03, z], [0.34, deckY - 0.03, z], 0.05, 0.05);
      for (let k = 0; k < 7; k++) balk(b, [-0.258 + k * 0.086, deckY + 0.012, -0.31], [-0.258 + k * 0.086, deckY + 0.012, 0.31], 0.08, 0.034);
      walls(b, 0.55, 0.55, (len, side) => {
        balk(b, [-len / 2 - 0.05, deckY + (side ? 0.2 : 0.1), 0], [len / 2 + 0.05, deckY + (side ? 0.2 : 0.1), 0], 0.03, 0.036);
        for (let k = 0; k < 3; k++) if (side || k !== 1) b.move((k - 1) * 0.175, deckY + 0.125, 0.018, () => (k === 1 ? bronzeShield(b, 0.082, 9) : roundShield(b, 0.082)));
      });
      // Quatre fourches portent le toit.
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        b.use(TRUNK.high, { vary: 0.05, snow: 0.3 }).tube([[x * 0.255, deckY - 0.08, z * 0.255], [x * 0.215, eave - 0.02, z * 0.215]], [0.026, 0.021], 6);
        b.tube([[x * 0.235, eave - 0.2, z * 0.235], [x * 0.16, eave + 0.06, z * 0.22]], [0.016, 0.01], 4);
      }
    },
    roof: (b) => {
      pans(0.62, 0.02, eave - 0.04, 2.6, 0.045).forEach((s, k) => {
        tiles(b, s, { rows: 6, wide: 0.1, thick: 0.026, under: '#3b2818', paint: shingled(b, BARKED, { rows: 6, collar: 2, deep: 1, moss: 0.4, seed: k * 1.3 + 0.5 }) });
        b.use(TRUNK.high, { vary: 0.05, snow: 0.6 }).tube([-0.04, 0.4, 0.75, 1].map((v) => over(s, 0, v, 0.022)), [0.022, 0.019, 0.015, 0.012], 5);
      });
      b.use('#e0a24c', { glow: 1, snow: 0.3 }).move(0, 2.59, 0, () => b.lathe([[0.034, 0], [0.04, 0.02], [0.018, 0.04], [0.032, 0.065], [0, 0.09]], 9));
      pennon(b, [0, 2.66, 0], 0.36, 0.013, 0.32);
    },
    decor: (b) => {
      shelf(b, 0.17, 0.42, 0.08, 0.05); shelf(b, 0.165, 0.52, 0.05, 0.04); shelf(b, -0.16, 1.02, 0.07, 0.042);
      // Les traits de rechange, dans un pot.
      jar(b, 0.25, 0.27, 0.8, '#b5602f');
      for (let k = 0; k < 4; k++) { const [x, z] = [Math.sin(k * 1.9) * 0.02, Math.cos(k * 1.9) * 0.02]; b.use(WOOD_PALE, { vary: 0.05 }).tube([[0.25 + x, 0.05, 0.27 + z], [0.25 + x * 2.6, 0.27, 0.27 + z * 2.6]], 0.007, 3); b.use('#e0a24c', { glow: 1, vary: 0 }).move(0.25 + x * 2.6, 0.265, 0.27 + z * 2.6, () => b.lathe([[0.016, 0], [0, 0.045]], 4)); }
    },
  };
})();

/** Médiéval : un clocher de bois debout, trois toits l'un sur l'autre, des dragons aux angles, le guet sous la flèche. */
const tower3: Partial<Craft> = (() => {
  const [w, w2, w3, top] = [0.44, 0.35, 0.26, 1.72];
  const [a, c, turret, spire] = [0.72, 1.5, 2.08, 2.34];
  const posts = (b: Builder, len: number, y0: number, y1: number, r: number): void => { for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move((x * len) / 2, 0, (z * len) / 2, () => b.lathe([[r * 1.3, y0], [r * 1.3, y0 + 0.1], [r * 1.65, y0 + 0.115], [r * 1.5, y0 + 0.14], [r, y0 + 0.155], [r * 0.92, y1]], 7)); };
  return {
    base: (b) => {
      glade(b, (q) => 0.4 + 0.01 * Math.sin(q * 3), { ferns: [0.2, 0.66], caps: [0.82], soil: '#83603f', moss: 4, litter: 6 });
      b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.5 });
      loft(b, oblong(w + 0.05, w + 0.05, 0.015), [[0.02, -0.3], [0.02, 0.04], [0, 0.055]]);
      walls(b, w + 0.09, w + 0.09, (len, side) => blocks(b, sheer(len - 0.02, -0.06, 0.04), 1, 0.13, (_, k) => b.use(FIELDSTONE[(k + side) % 3], { vary: 0.07, snow: 0.4 }), { depth: 0.014, share: 0.8 }));
    },
    walls: (b) => {
      walls(b, w, w, (len, side) => {
        staves(b, len, 0.05, () => a + 0.06, 6);
        b.use(TAR[0], { vary: 0.05, snow: 0.3 });
        timber(b, -len / 2, 0.1, len / 2, 0.1, 0.04, 0.02);
        timber(b, -len / 2, a - 0.12, len / 2, a - 0.12, 0.034, 0.02);
        if (side) { timber(b, -len / 2 + 0.02, 0.12, len / 2 - 0.02, a - 0.14, 0.03, 0.013); timber(b, len / 2 - 0.02, 0.12, -len / 2 + 0.02, a - 0.14, 0.03, 0.015); }
      });
      posts(b, w, 0.0, a + 0.05, 0.03);
      b.move(0, 0.055, w / 2 + 0.012, () => roundDoor(b, 0.115, { frame: TAR[1], sill: '#b0a898', metal: GOLD, step: 0.1 }));
      // Deux dragons entrelacés au-dessus de la porte.
      b.move(0, 0.41, w / 2 + 0.02, () => { for (const s of [-1, 1]) b.use(s > 0 ? GOLD : '#c98f3a', { glow: 1, vary: 0.02, snow: 0.2 }).tube([[s * 0.15, -0.09, 0], [s * 0.12, 0.02, 0.006], [s * 0.04, 0.075, 0.01], [-s * 0.035, 0.09, 0.012], [-s * 0.06, 0.135, 0.01]], [0.006, 0.013, 0.013, 0.011, 0.004], 4); });
      // L'étage : planches, croix, une fenêtre par face.
      walls(b, w2, w2, (len, side) => {
        staves(b, len, a + 0.1, () => c + 0.04, 5);
        b.use(TAR[0], { vary: 0.05, snow: 0.3 });
        timber(b, -len / 2, 1.18, len / 2, 1.18, 0.034, 0.02);
        for (const [y0, y1] of [[1.2, c - 0.02]]) { timber(b, -len / 2 + 0.02, y0, len / 2 - 0.02, y1, 0.028, 0.012); timber(b, len / 2 - 0.02, y0, -len / 2 + 0.02, y1, 0.028, 0.014); }
        b.move(0, 0.97, 0.008, () => sash(b, 0.08, 0.13, { frame: TAR[2], round: true, lit: side % 2 === 0, bars: [1, 1] }));
        b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 1.31, 0.014, () => plate(b, disc(0.034, 0, 10), 0.01));
      });
      posts(b, w2, a + 0.08, c + 0.03, 0.024);
      // Le hourd : des planches qui s'évasent, un parapet de planches et de boucliers.
      const wide = 0.61;
      hood([wide, wide, 0, top], [w2 - 0.01, w2 - 0.01, 0, c - 0.02]).forEach((s) => {
        for (let k = 0; k < 7; k++) { wood(b, STAVE, 0.1); const f = (i: number, v: number): Vec3 => s(i / 7, v); b.face([f(k, 1), f(k + 1, 1), f(k + 1, 0), f(k, 0)].reverse()); }
        for (const u of [0.02, 0.35, 0.65, 0.98]) { wood(b, TAR, 0.2); bar(b, over(s, u, 1, -0.004), over(s, u, 0, -0.004), 0.03, 0.03); }
      });
      b.use(TAR[1], { vary: 0.04, snow: 0.5 }).move(0, top, 0, () => b.box(wide + 0.02, 0.05, wide + 0.02, { bevel: 0 }));
      walls(b, wide, wide, (len) => {
        for (const back of [0, 1]) b.move(0, 0, back ? -0.028 : 0, () => b.turn(back ? Math.PI : 0, () => staves(b, len - (back ? 0.05 : 0), top + 0.05, () => top + 0.17, 7, STAVE, !back)));
        wood(b, TAR, 0.6);
        b.move(0, top + 0.165, -0.014, () => b.box(len + 0.03, 0.026, 0.05, { bevel: 0 }));
        for (const x of [-0.2, 0, 0.2]) b.move(x, top + 0.115, 0.012, () => roundShield(b, 0.056));
      });
      for (const s of [-1, 1]) b.move(s * 0.21, top + 0.03, wide / 2 + 0.03, () => hanging(b, 0.115, 0.46));
      // La chambre du guetteur.
      walls(b, w3, w3, (len, side) => {
        staves(b, len, top + 0.05, () => turret + 0.03, 4, STAVE);
        b.move(0, top + 0.17, 0.006, () => sash(b, 0.09, 0.12, { frame: TAR[2], round: true, lit: side !== 2, bars: [1, 0] }));
      });
      posts(b, w3, top + 0.04, turret + 0.03, 0.017);
      walls(b, 0.17, 0.17, (len, side) => { staves(b, len, turret + 0.1, () => spire + 0.03, 3, STAVE, false); b.move(0, spire - 0.09, 0.004, () => sash(b, 0.055, 0.06, { frame: TAR[2], lit: side % 2 === 0, bars: [0, 0], edge: 0.012 })); });
    },
    roof: (b) => {
      const tier = (wide: number, tight: number, low: number, high: number, rows: number, size: number, seed: number, collar = -9): void => pans(wide, tight, low, high, 0.03).forEach((s, k) => {
        scales(b, s, { rows, wide: size, paint: shingled(b, TAR, { rows, collar, full: 1, deep: 1, moss: 0.3, seed: seed + k * 1.7 }) });
        b.use(STAVE[1], { vary: 0.03, snow: 0.6 }).tube([-0.03, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.016, 0.014, 0.011], 4);
      });
      tier(0.66, w2 - 0.01, a - 0.06, a + 0.2, 3, 0.088, 0.4);
      corners(b, 0.55, 0.55, a + 0.03, 0.55);
      tier(0.47, 0.16, turret - 0.04, turret + 0.17, 3, 0.08, 1.1, 1);
      corners(b, 0.42, 0.42, turret + 0.01, 0.48);
      tier(0.31, 0.014, spire - 0.02, 2.8, 5, 0.072, 2.3);
      b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.3 }).move(0, 2.77, 0, () => b.lathe([[0.03, -0.02], [0.014, 0.02], [0.028, 0.045], [0.01, 0.07], [0, 0.08]], 8));
      pennon(b, [0, 2.79, 0], 0.32, 0.012, 0.32);
    },
    decor: (b) => cordwood(b, -0.315, 0.0, -Math.PI / 2, 0.2, 0.17),
  };
})();

/** Industriel : la tour de guet des forestiers, un chevalet de bois croisé, une galerie en dentelle sous un chapeau vert. */
const tower4: Partial<Craft> = (() => {
  const [deckY, eave] = [1.72, 2.17];
  const half = (y: number): number => lerp(0.29, 0.17, y / 1.66);
  const leg = (x: number, z: number, y: number): Vec3 => [x * half(y), y, z * half(y)];
  const ring = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
  const g = 0.62;
  return {
    base: (b) => {
      glade(b, (a) => 0.4 + 0.012 * Math.sin(a * 4), { ferns: [0.3, 0.7], caps: [0.18], soil: '#a27d50', moss: 4, litter: 6 });
      for (const [x, z] of ring) b.use(FIELDSTONE[(x + z + 2) % 3], { vary: 0.04, snow: 0.5 }).move(x * 0.29, 0, z * 0.29, () => loft(b, oblong(0.1, 0.1, 0.012), [[0.012, -0.3], [0.012, 0.05], [-0.004, 0.065]]));
    },
    walls: (b) => {
      // Le chevalet : quatre montants inclinés, trois ceintures, des croix blanches.
      for (const [x, z] of ring) { b.use('#b98a55', { vary: 0.04, snow: 0.3 }); bar(b, leg(x, z, 0.05), leg(x, z, deckY - 0.02), 0.046, 0.046, [1, 0, 0]); }
      for (let q = 0; q < 4; q++) {
        const [p, n] = [ring[q], ring[(q + 1) % 4]];
        for (const y of [0.62, 1.12, 1.62]) { b.use('#c99a62', { vary: 0.05, snow: 0.5 }); bar(b, leg(p[0], p[1], y), leg(n[0], n[1], y), 0.03, 0.04); }
        b.use(LACE, { vary: 0.03, snow: 0.3 });
        for (const [y0, y1] of [[0.64, 1.1], [1.14, 1.6]]) { bar(b, leg(p[0], p[1], y0), leg(n[0], n[1], y1), 0.012, 0.03); bar(b, leg(n[0], n[1], y0), leg(p[0], p[1], y1), 0.018, 0.03); }
      }
      // Au pied, le chalet du garde ; au milieu, la cage de l'escalier.
      const w = 0.43;
      b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.3 });
      loft(b, oblong(w, w, 0.01), [[0.012, -0.3], [0.012, 0.06], [0, 0.07]], false);
      walls(b, w, w, (len, side) => {
        lap(b, 0.065, 0.5, 8, () => len / 2, '#dcae6b');
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.012), 0.06, s * (len / 2 - 0.012), 0.5, 0.026, 0.017);
        if (side) b.move(0, 0.17, 0.012, () => sash(b, 0.1, 0.16, { frame: LACE, lit: side !== 2, bars: [1, 1], edge: 0.016 }));
      });
      b.move(0, 0.065, w / 2 + 0.01, () => roundDoor(b, 0.112, { frame: LACE, sill: FIELDSTONE[0], metal: '#d9a441', step: 0.09 }));
      walls(b, 0.17, 0.17, (len, side) => {
        const rows = 14;
        for (let r = 0; r < rows; r++) {
          const [y0, y1] = [lerp(0.6, deckY, r / rows), lerp(0.6, deckY, (r + 1) / rows)];
          if (r > 7 && r < 11) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }); else if (r === 7 || r === 11) b.use(CREAM, { vary: 0.02, snow: 0.2 }); else b.use('#dcae6b', { vary: 0.045, snow: 0.2 });
          b.face([[-len / 2, y0, 0.01], [len / 2, y0, 0.01], [len / 2, y1, 0.001], [-len / 2, y1, 0.001]]);
        }
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) timber(b, (s * len) / 2, 0.6, (s * len) / 2, deckY, 0.02, 0.013);
        b.move(0, side % 2 ? 0.98 : 0.78, 0.01, () => sash(b, 0.06, 0.1, { frame: LACE, round: true, lit: true, bars: [1, 0], edge: 0.012 }));
      });
      // La galerie : plancher, dentelle, garde-corps blanc, des panneaux peints.
      for (const [x, z] of ring) { b.use('#c99a62', { vary: 0.04, snow: 0.3 }); b.tube([leg(x, z, 1.46), [x * (g / 2 - 0.02), deckY - 0.02, z * (g / 2 - 0.02)]], 0.014, 5); }
      for (let k = 0; k < 7; k++) { wood(b, ['#c99a62', '#b98a55', '#d3a76e'], 0.6); b.move(-g / 2 + ((k + 0.5) * g) / 7, deckY - 0.02, 0, () => b.box(g / 7 - 0.004, 0.034, g, { bevel: 0 })); }
      walls(b, g, g, (len, side) => {
        lace(b, [-len / 2 - 0.01, deckY + 0.004, 0.004], [len / 2 + 0.01, deckY + 0.004, 0.004], 7, 0.07);
        b.use(LACE, { vary: 0.02, snow: 0.4 });
        for (const s of [-1, 1]) b.move((s * len) / 2, deckY, 0, () => b.box(0.034, 0.19, 0.034, { bevel: 0 }));
        for (const y of [0.05, 0.165]) bar(b, [-len / 2, deckY + y, 0], [len / 2, deckY + y, 0], 0.016, 0.018);
        for (let k = 0; k < 4; k++) {
          const [x0, x1] = [(k / 4 - 0.5) * len, ((k + 1) / 4 - 0.5) * len];
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          if (k) b.move(x0, deckY, 0, () => b.box(0.018, 0.16, 0.018, { bevel: 0 }));
          if (!side && (k === 1 || k === 2)) continue;
          b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.2 });
          const line: Vec3[] = [[x0 + 0.014, deckY + 0.06, 0.004], [x1 - 0.014, deckY + 0.06, 0.004], [x1 - 0.014, deckY + 0.155, 0.004], [x0 + 0.014, deckY + 0.155, 0.004]];
          b.face(line).face(line.map(([x, y, z]): Vec3 => [x, y, z - 0.008]).reverse());
        }
      });
      for (const [x, z] of ring) { b.use(LACE, { vary: 0.02, snow: 0.3 }); b.tube([[x * 0.255, deckY, z * 0.255], [x * 0.255, eave + 0.02, z * 0.255]], 0.015, 5); for (const [p, q] of [[1, 0], [0, 1]]) b.tube([[x * 0.255, eave - 0.13, z * 0.255], [x * (0.255 - p * 0.1), eave - 0.01, z * (0.255 - q * 0.1)]], 0.009, 4); }
    },
    roof: (b) => {
      pans(0.66, 0.36, 0.45, 0.62, 0.014).forEach((s, k) => tiles(b, s, { rows: 3, wide: 0.08, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 3, moss: 0.3, seed: k + 0.3 }) }));
      // Le chapeau : une jupe douce, une flèche raide, la dentelle à l'égout.
      pans(0.69, 0.3, eave - 0.01, 2.4, 0.022).forEach((s, k) => tiles(b, s, { rows: 4, wide: 0.078, thick: 0.014, under: '#2f4234', paint: shingled(b, GREEN, { rows: 4, collar: 1, moss: 0.26, seed: k * 1.4 + 0.2 }) }));
      pans(0.33, 0.012, 2.385, 2.71, 0.03).forEach((s, k) => { tiles(b, s, { rows: 5, wide: 0.07, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 5, moss: 0.2, seed: k + 2.2 }) }); b.use(LACE, { vary: 0.02, snow: 0.6 }).tube([over(s, 0, 0, 0.01), over(s, 0, 1, 0.01)], 0.01, 4); });
      walls(b, 0.67, 0.67, (len) => lace(b, [-len / 2, eave + 0.012, 0], [len / 2, eave + 0.012, 0], 8, 0.055));
      b.use(LACE, { vary: 0.02, snow: 0.5 }).lathe([[0.022, 2.67], [0.012, 2.71], [0.026, 2.735], [0.01, 2.76], [0, 2.78]], 8);
      pennon(b, [0, 2.68, 0], 0.38, 0.011, 0.32);
    },
    decor: (b) => {
      gaslight(b, 0.18, 0.36, 0.26);
      stack(b, -0.31, 0.02, 0.0, 3, 0.62);
    },
  };
})();

/** Atomique : une cabine de séquoia et de verre, à mi-hauteur d'un arbre géant ; on y monte par des marches qui flottent. */
const tower5: Partial<Craft> = (() => {
  const [y0, y1] = [1.46, 1.75];
  const girth = (y: number): number => lerp(0.155, 0.118, clamp(y / 1.3, 0, 1));
  const n = 12;
  const at = (k: number, r: number, y: number): Vec3 => [Math.sin((k / n) * TAU) * r, y, Math.cos((k / n) * TAU) * r];
  return {
    base: (b) => {
      glade(b, (a) => 0.4 + 0.01 * Math.sin(a * 3), { ferns: [0.3, 0.42, 0.7], caps: [0.36], soil: '#93744d', moss: 5, litter: 5 });
    },
    walls: (b) => {
      bole(b, [-0.14, 0.03, 0.26, 0.8, 1.5].map((y): Vec3 => [0, y, 0]), [0.27, 0.185, 0.155, 0.135, 0.12], { around: 12, roots: 6, moss: 2, free: 0, tone: { low: '#7a3f28', mid: '#a35c3c' } });
      b.move(0, 0.04, 0.14, () => portDoor(b, 0.105));
      pegs(b, 16, [0.13, 1.08], [0.1, 1.34], girth, 0.15, { tones: REDWOOD, thick: 0.018, wide: 0.07, rail: () => b.use(SHELLAC, { vary: 0, snow: 0.3 }) });
      // Trois anneaux peints sur l'écorce : on les voit de la vallée.
      for (const [y, c] of [[0.5, 1], [0.56, 0], [0.62, 1]] as const) { if (c) team(b, 0); else cream(b, 0); b.lathe([[girth(y) * 1.04, y], [girth(y) * 1.13, y + 0.006], [girth(y) * 1.13, y + 0.05], [girth(y) * 1.04, y + 0.056]], 14); }
      // La cabine : un plancher rond sur des jambes de force, des vitres penchées, des montants de bois.
      for (let k = 0; k < 6; k++) { wood(b, REDWOOD, 0.2); bar(b, at(k * 2 + 1, girth(1.1) - 0.02, 1.08), at(k * 2 + 1, 0.31, y0 - 0.04), 0.022, 0.034); }
      b.use(REDWOOD[1], { vary: 0.02, snow: 0.4 }).lathe([[0.1, y0 - 0.075], [0.33, y0 - 0.05], [0.4, y0 - 0.045], [0.405, y0 - 0.02], [0.39, y0 - 0.004], [0.2, y0]], 24);
      for (let k = 0; k < n; k++) {
        const lit = k % 5 === 1;
        wood(b, REDWOOD, 0.2);
        b.face([at(k, 0.292, y0 - 0.01), at(k + 1, 0.292, y0 - 0.01), at(k + 1, 0.3, y0 + 0.085), at(k, 0.3, y0 + 0.085)]);
        b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, snow: 0, vary: 0.03 }).face([at(k, 0.3, y0 + 0.085), at(k + 1, 0.3, y0 + 0.085), at(k + 1, 0.325, y1), at(k, 0.325, y1)]);
        wood(b, CEDAR, 0.2);
        bar(b, at(k, 0.294, y0 - 0.01), at(k, 0.33, y1 + 0.01), 0.022, 0.022);
      }
      b.use(SHELLAC, { vary: 0, snow: 0.3 }).move(0, y0 + 0.075, 0, () => b.lathe([[0.298, 0], [0.316, 0.004], [0.316, 0.02], [0.3, 0.024]], 24));
      // La coursive et son garde-corps clair.
      b.use(SHELLAC, { vary: 0.02, snow: 0.4 }).tube(Array.from({ length: 25 }, (_, k): Vec3 => [Math.sin((k * TAU) / 24) * 0.393, y0 + 0.1, Math.cos((k * TAU) / 24) * 0.393]), 0.0075, 4);
      for (let k = 0; k < 12; k++) b.tube([at(k + 0.5, 0.393, y0 - 0.02), at(k + 0.5, 0.393, y0 + 0.1)], 0.0055, 3);
    },
    roof: (b) => {
      // Un toit plié en étoile : un pli sur deux à la couleur du joueur.
      const m = 12;
      const fold: Spot = (u, v) => { const z = Math.abs(((((u * m) % 2) + 2) % 2) - 1); const r = lerp(0.4 + 0.075 * z, 0.13, v); return [Math.sin(u * TAU) * r, lerp(y1 - 0.012 + 0.055 * z, 1.905, Math.max(0, v)), Math.cos(u * TAU) * r]; };
      shell(b, fold, m * 2, 2, 0.016, (i, j) => (j ? b.use(CEDAR[i % 3], { vary: 0.05, snow: 1 }) : (i >> 1) % 2 ? cream(b, 0) : team(b, 0)), () => b.use(REDWOOD[1], { vary: 0.03, snow: 0 }), () => b.use(REDWOOD[2], { vary: 0.02, snow: 0.6 }));
      b.use(REDWOOD[1], { vary: 0.02, snow: 0.7 }).lathe([[0.14, 1.88], [0.14, 1.9], [0, 1.905]], 16);
      // Le jeune séquoia d'à côté porte le fanion.
      b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[-0.16, 1.84, -0.24], [-0.16, 2.5, -0.24]], [0.014, 0.009], 5);
      pennon(b, [-0.16, 2.48, -0.24], 0.4, 0.009, 0.32);
      b.move(-0.16, 2.96, -0.24, () => starburst(b, 0.085, 12));
      // Les branches basses, sous la cabine.
      pine(b, 0, 0, 0.94, 1.36, 0.3, 2);
    },
    decor: (b) => {
      pine(b, 0.23, -0.2, 0.28, 0.86, 0.12, 3, 0.028);
      globe(b, 0.2, 0.42, 0.13, 0.026); globe(b, -0.2, 0.42, 0.13, 0.026);
      b.use(SHELLAC, { vary: 0, snow: 0.2 });
      for (const s of [-1, 1]) b.tube([[s * 0.12, 0.46, 0.09], [s * 0.2, 0.47, 0.13], [s * 0.2, 0.44, 0.13]], 0.005, 3);
    },
  };
})();

/** Stellaire : des troncs qui montent en tresse, des chapeaux qui luisent pour marches, une perle dans une corolle de feuilles. */
const tower6: Partial<Craft> = (() => {
  const line = (v: number): Flat => [0.075 + 0.2 * (1 - v) ** 2.1 + 0.075 * clamp((v - 0.7) / 0.3, 0, 1) ** 1.5, 0.02 + v * 1.98];
  const core = (v: number): Flat => { const [r, y] = line(v); return [Math.max(0.03, r - 0.05), y]; };
  return {
    base: (b) => {
      mossy(b, (a) => 0.4 + 0.008 * Math.sin(a * 3));
      spores(b, 0.38, 5);
      b.use('#8a6a45', { vary: 0.03, snow: 0.6 }).lathe([[0.33, -0.2], [0.32, 0.03], [0.3, 0.05], [0, 0.055]], 18, { smooth: false, rough: 0.03 });
      for (let k = 0; k < 8; k++) { const a = 0.6 + (k / 7) * (TAU - 1.2); const [s, c] = [Math.sin(a), Math.cos(a)]; b.use(mix(pick(b, ALIVE), MOSS[1], 0.25), { vary: 0.04, snow: 0.5 }).tube([[s * 0.24, 0.16, c * 0.24], [s * 0.32, 0.06, c * 0.32], [s * 0.4, -0.03, c * 0.4]], [0.042, 0.03, 0.01], 5); }
    },
    walls: (b) => {
      // Une lumière coule au cœur ; les troncs s'enroulent autour.
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe(Array.from({ length: 9 }, (_, k) => core(k / 8)), 9);
      const near = (k: number, way: number): number => { const u = k / 6 + 0.04; const f = (((u + 0.5) % 1) + 1) % 1 - 0.5; return Math.abs(f + way * 0.03) < 0.12 ? 0.19 : 0; };
      braid(b, 6, line, 0.62, (v) => 0.046 - 0.024 * v, { steps: 13, around: 6, from: near, spin: 0.04 });
      for (const y of [0.98, 1.52]) b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, y, 0, () => b.lathe([[0.1, 0], [0.13, 0.006], [0.13, 0.024], [0.1, 0.03]], 14));
      b.move(0, 0.06, 0.2, () => grownDoor(b, 0.105, 0.06));
      // Des chapeaux en tablette, du plus large au plus étroit : on monte de l'un à l'autre.
      const steps: ReadonlyArray<readonly [number, number, number]> = [[0.2, 0.46, 0.15], [0.36, 0.62, 0.14], [0.55, 0.78, 0.13], [0.74, 0.9, 0.12], [0.9, 1.6, 0.1], [0.12, 1.66, 0.09], [0.6, 1.58, 0.1]];
      for (const [u, y, r] of steps) b.turn(u * TAU, () => b.move(0, y, line(y / 2)[0] + r * 0.42, () => {
        b.use('#f0e0c4', { vary: 0.03, snow: 0.9 }).lathe([[r, 0], [r * 0.98, r * 0.16], [r * 0.6, r * 0.34], [0, r * 0.4]], 11);
        b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).lathe([[r * 0.2, -r * 0.4], [r * 0.95, -0.002]], 11);
        b.use(mix('#f0e0c4', '#8a6342', 0.3), { vary: 0.02, snow: 0.5 }).lathe([[r * 0.95, -r * 0.05], [r * 1.03, r * 0.03], [r * 0.98, r * 0.14]], 11);
        for (let k = 0; k < 3; k++) b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(Math.sin(k * 2.1 + 0.4) * r * 0.55, r * 0.34, Math.cos(k * 2.1 + 0.4) * r * 0.55, () => b.ball(r * 0.09, r * 0.06, r * 0.09, { detail: 0 }));
      }));
    },
    roof: (b) => {
      // Le grand chapeau rayé, la corolle de feuilles, la perle.
      const m = 16;
      const dome: Spot = (u, v) => { const a = clamp(v, 0, 1) * Math.PI * 0.5; const q = 0.12 + 0.26 * Math.cos(a) ** 0.85; return [Math.sin(u * TAU) * q, 1.86 + Math.sin(a) * 0.17, Math.cos(u * TAU) * q]; };
      b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).lathe([[0.09, 1.8], [0.365, 1.856]], 20);
      shell(b, dome, m, 3, 0.012, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(AQUA, { glow: 3, vary: 0, snow: 0 }));
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }).lathe([[0.37, 1.848], [0.39, 1.858], [0.382, 1.874], [0.37, 1.872]], 24);
      for (let k = 0; k < 14; k++) {
        const [way, tall] = k % 2 ? [0.62, 0.3] : [0.95, 0.25];
        const a = (k / 14) * TAU;
        b.use(mix(LEAVES.low, '#c2ec7a', k % 2 ? 0.85 : 0.45), { vary: 0.06, sway: 0.03, snow: 0.7 }).blade([Math.sin(a) * 0.1, 2.02, Math.cos(a) * 0.1], [Math.sin(a) * way, 1, Math.cos(a) * way], tall, 0.13, [-Math.sin(a), 0.5, -Math.cos(a)], 0.9, 0.03, 0.06);
      }
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0, 2.25, 0, () => b.ball(0.115, 0.125, 0.115, { detail: 2 }));
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 2.25, 0, () => { b.lathe([[0.118, -0.012], [0.128, 0], [0.118, 0.012]], 20); b.move(0, 0.115, 0, () => b.lathe([[0.05, 0], [0.03, 0.02], [0.01, 0.06], [0.006, 0.14]], 8)); });
      pennon(b, [0, 2.42, 0], 0.5, 0.009, 0.3);
    },
    decor: (b) => {
      glowcap(b, 0.3, 0.02, 0.24, 0.06, 0.12, { dots: 3, around: 9, lean: 0.1 });
      glowcap(b, -0.31, 0.02, 0.2, 0.045, 0.08, { dots: 3, around: 8 });
      fern(b, -0.28, -0.24, 0.8, 0.02); fern(b, 0.29, -0.22, 0.7, 0.02);
    },
  };
})();

// ========================================================== les campements

/** La tente se dresse là, la cible du métier devant à droite. */
const [TX, TZ] = [-0.15, -0.19];
const campground = (a: number): number => 0.71 + 0.028 * Math.sin(a * 2 + 1.4);
/** Changer une couleur pour une autre, sans toucher au dessin. */
const swapped = (map: Record<string, string>) => (color: string, stuff: Parameters<Builder['use']>[1]): readonly [string, NonNullable<typeof stuff>] => (map[color] ? [map[color], { ...stuff, glow: 0 }] : [color, stuff ?? {}]);
/** Des flèches debout dans un pot, leurs plumes à la couleur du joueur. */
function quiver(b: Builder, x: number, z: number, n: number, pot: () => void): void {
  b.move(x, 0, z, () => {
    pot();
    for (let k = 0; k < n; k++) {
      const [p, q] = [Math.sin(k * 2.4) * 0.024, Math.cos(k * 2.4) * 0.024];
      b.use(WOOD_PALE, { vary: 0.05, snow: 0.2 }).tube([[p * 0.5, 0.03, q * 0.5], [p * 1.7, 0.29, q * 1.7]], 0.0065, 3);
      for (const a of [0, 1.57]) { if (k % 2) cream(b, 0); else team(b, 0); b.blade([p * 1.5, 0.22, q * 1.5], [Math.cos(a + k) * 0.3, 1, Math.sin(a + k) * 0.3], 0.08, 0.034, [Math.sin(a + k), 0.1, -Math.cos(a + k)]); }
    }
  });
}
/** Un arc, corde vers -x, le milieu en (0, 0). */
function longbow(b: Builder, h: number, tone: string = WOOD): void {
  b.use(tone, { vary: 0.04, snow: 0.2 }).tube([-1, -0.6, 0, 0.6, 1].map((f): Vec3 => [0.06 * (1 - f * f), (f * h) / 2, 0]), [0.004, 0.01, 0.013, 0.01, 0.004], 5);
  b.use(WHITE, { tint: 1, vary: 0 }).tube([[0.06, -0.035, 0], [0.06, 0.035, 0]], 0.0165, 5);
  b.use(ROPE, { vary: 0 }).tube([[0, -h / 2, 0], [0, h / 2, 0]], 0.0035, 3);
}
/** Le râtelier des arcs : deux fourches, une perche. */
function bowrack(b: Builder, x: number, z: number, yaw: number, n: number): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    for (const s of [-1, 1]) forked(b, s * 0.17, 0, 0.36, 0.017, false);
    b.use(TRUNK.high, { vary: 0.05, snow: 0.5 }).tube([[-0.22, 0.34, 0], [0.22, 0.34, 0]], 0.014, 5);
    for (let k = 0; k < n; k++) b.move(-0.12 + (k * 0.24) / Math.max(1, n - 1), 0.23, 0.035, () => b.pitch(-0.16, () => longbow(b, 0.4 - (k % 2) * 0.05, k % 2 ? WOOD_DARK : WOOD)));
  }));
}
/** Une peau tendue à sécher entre deux jeunes troncs. */
function hide(b: Builder, x: number, z: number, yaw: number, fur = '#c98f55'): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    for (const s of [-1, 1]) pole(b, [s * 0.15, -0.2, 0], [s * 0.155, 0.4, 0], 0.016, TRUNK.high, { around: 5 });
    for (const y of [0.07, 0.37]) b.use(TRUNK.high, { vary: 0.05, snow: 0.5 }).tube([[-0.18, y, 0], [0.18, y, 0]], 0.012, 5);
    const skin: Flat[] = [[-0.1, 0.1], [-0.03, 0.125], [0.03, 0.125], [0.1, 0.1], [0.085, 0.17], [0.075, 0.24], [0.11, 0.33], [0.03, 0.305], [0, 0.345], [-0.03, 0.305], [-0.11, 0.33], [-0.075, 0.24], [-0.085, 0.17]];
    b.use(fur, { vary: 0.04, snow: 0.2 }).slab(skin, 0.012);
    b.use('#efd9b0', { vary: 0.02, snow: 0.1 }).face(skin.map(([p, q]): Vec3 => [p * 0.72, (q - 0.22) * 0.72 + 0.22, 0.0075]));
    b.use(ROPE, { vary: 0 });
    for (const [p, q, u, v] of [[-0.1, 0.1, -0.15, 0.07], [0.1, 0.1, 0.15, 0.07], [-0.11, 0.33, -0.15, 0.37], [0.11, 0.33, 0.15, 0.37]]) b.tube([[p, q, 0], [u, v, 0]], 0.004, 3);
  }));
}
/** Un arrière de rondins derrière la cible : les flèches perdues s'y plantent. */
function backstop(b: Builder, rows: number, tones: readonly string[], z = -0.13): void {
  b.move(0.48, 0, 0.16 + z, () => b.turn(-0.16, () => {
    for (let k = 0; k < rows; k++) log(b, [-0.19 + (k % 2) * 0.02, 0.04 + k * 0.074, 0], [0.19 + (k % 2) * 0.02, 0.04 + k * 0.074, 0], 0.039, pick(b, tones), 6);
    for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * 0.14, -0.2, q * 0.046], [s * 0.14, rows * 0.074 + 0.05, q * 0.046], 0.013, WOOD_DARK, { around: 5 });
  }));
}

/** Bronze : un grand tipi d'écorce, serré autour d'un arbre vivant dont la ramure sort par le haut. */
const camp2: Partial<Craft> = (() => {
  const [low, high] = [0.06, 1.12];
  return {
    base: (b) => {
      glade(b, campground, { ferns: [0.3, 0.45, 0.6, 0.72], caps: [0.4, 0.8], moss: 7 });
      b.use(TRUNK.low, { vary: 0.04, snow: 0.6 }).move(TX, 0, TZ, () => b.lathe([[0.44, -0.2], [0.44, 0.03], [0.42, 0.055], [0, 0.06]], 16, { smooth: false, rough: 0.03 }));
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      bole(b, [[0, 0.8, 0], [0.01, 1.05, 0], [0, 1.3, 0.01]], [0.1, 0.092, 0.075], { roots: 0, moss: 1 });
      for (const [p, q] of [[[0, 1.18, 0], [-0.15, 1.36, 0.05]], [[0, 1.2, 0], [0.16, 1.4, -0.03]], [[0, 1.16, 0.02], [0.03, 1.34, 0.15]]] as Vec3[][]) bough(b, p, q, 0.036, 0.02);
      // L'entrée : une avancée d'écorce, le noir du dedans, deux pans relevés.
      b.move(0, 0, 0.46, () => {
        b.use(DARK, { snow: 0, vary: 0 }).slab([[-0.17, 0.02], [0.17, 0.02], [0.17, 0.17], [0, 0.47], [-0.17, 0.17]], 0.03);
        for (const s of [-1, 1]) {
          const flap: Flat[] = [[0.0, 0.46], [s * 0.05, 0.27], [s * 0.095, 0.04], [s * 0.175, 0.03], [s * 0.175, 0.16]];
          const line = s > 0 ? [...flap].reverse() : flap;
          b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }).face(line.map(([x, y]): Vec3 => [x, y, 0.024]));
          b.use(CREAM, { vary: 0.02, snow: 0.2 }).face((s > 0 ? [[0.112, 0.115], [0.175, 0.105], [0.175, 0.15], [0.099, 0.16]] : [[-0.099, 0.16], [-0.175, 0.15], [-0.175, 0.105], [-0.112, 0.115]]).map(([x, y]): Vec3 => [x, y, 0.026]));
        }
      });
    }),
    roof: (b) => b.move(TX, 0, TZ, () => {
      tiles(b, crown({ rx: 0.47, low, high, belly: -0.02 }), { rows: 8, wide: 0.115, thick: 0.026, closed: true, to: 0.95, under: '#3b2818', paint: (row, k, n) => shingled(b, BARKED, { rows: 8, collar: 4, deep: 1, moss: 0.4, seed: 0.7 })(row, k, n) });
      // Les perches, croisées au col.
      for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * TAU; const [s, c] = [Math.sin(a), Math.cos(a)]; b.use(pick(b, [TRUNK.high, WOOD_PALE, TRUNK.mid]), { vary: 0.06, snow: 0.5 }).tube([[s * 0.2, 0.72, c * 0.2], [s * 0.115, 1.0, c * 0.115], [Math.sin(a + 0.7) * 0.15, 1.24, Math.cos(a + 0.7) * 0.15]], [0.016, 0.015, 0.01], 4); }
      b.use(ROPE, { vary: 0.03, snow: 0.3 }).move(0, 1.0, 0, () => b.lathe([[0.125, 0], [0.142, 0.012], [0.142, 0.036], [0.12, 0.05]], 12));
      foliage(b, [[0, 1.6, 0, 0.19, 0.88], [-0.17, 1.42, 0.06, 0.155, 0.85], [0.17, 1.46, -0.04, 0.155, 0.85], [0.03, 1.4, 0.16, 0.14, 0.85], [-0.02, 1.42, -0.17, 0.14, 0.85]], 210, { reach: 0.42, size: 0.115 });
      // L'avancée : deux pans d'écorce, deux planches croisées, le cerf.
      b.move(0, 0, 0.37, () => b.turn(Math.PI / 2, () => {
        const porch = slopes(0.36, 0.52, 0.12, 0.54, 0.01);
        porch.forEach((s, k) => tiles(b, s, { rows: 4, wide: 0.1, thick: 0.024, under: '#3b2818', paint: shingled(b, BARKED, { rows: 4, moss: 0.5, seed: k * 2 + 0.3 }) }));
        for (const s of porch) { b.use(PATINA, { vary: 0.03, snow: 0.5 }); const [p, q] = [s(s === porch[0] ? 0 : 1, -0.04), s(s === porch[0] ? 0 : 1, 1)]; b.tube([[p[0] - 0.012, p[1] + 0.02, p[2]], [q[0] - 0.012, q[1] + 0.02, q[2]], [q[0] - 0.012, q[1] + 0.12, -p[2] * 0.26]], [0.021, 0.019, 0.013], 5); }
        b.move(-0.185, 0.55, 0, () => b.turn(Math.PI, () => stag(b, 0.72)));
      }));
      pennon(b, [0.2, 0.62, 0.12], 0.62, 0.012, 0.3);
    }),
    decor: (b) => {
      quiver(b, 0.16, 0.13, 5, () => jar(b, 0, 0, 0.72, '#b5602f'));
      firepit(b, 0.17, 0.5, 0.085);
      hide(b, -0.61, -0.02, 1.1);
      bowrack(b, 0.2, -0.55, 0.45, 2);
    },
  };
})();

/** Médiéval : la loge des veneurs, quatre pignons de bois debout autour d'un guet, un dragon à chaque faîte. */
const camp3: Partial<Craft> = (() => {
  const [long, wide, eave, peak] = [0.63, 0.37, 0.43, 0.99];
  const roofs = slopes(0.79, 0.57, eave - 0.04, peak, 0.035, 0.03);
  const slope = (x: number): number => Math.max(eave, peak - 0.05 - (Math.abs(x) / 0.285) * (peak - eave));
  return {
    base: (b) => {
      glade(b, campground, { ferns: [0.32, 0.45, 0.6], caps: [0.4, 0.86], soil: '#83603f', moss: 6 });
      rounds(b, [[TX + 0.02, 0.4, 0.06], [TX - 0.02, 0.52, 0.056]]);
      backstop(b, 5, [TRUNK.mid, TRUNK.high, '#9f744a']);
      b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.5 }).move(TX, 0, TZ, () => { for (const [w, d] of [[long, wide], [wide, long]]) loft(b, oblong(w + 0.03, d + 0.03, 0.015), [[0.012, -0.3], [0.012, 0.05], [-0.006, 0.065]]); });
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      for (let q = 0; q < 4; q++) b.turn((q * Math.PI) / 2, () => {
        b.move(0, 0, long / 2, () => {
          staves(b, wide, 0.06, slope, 6);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -wide / 2, 0.09, wide / 2, 0.09, 0.04, 0.018);
          timber(b, -wide / 2, eave + 0.01, wide / 2, eave + 0.01, 0.036, 0.022);
          if (q) b.move(0, 0.16, 0.006, () => sash(b, 0.09, 0.15, { frame: TAR[2], round: true, lit: q !== 2, bars: [1, 1] }));
          b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, eave + (q ? 0.13 : 0.2), 0.006, () => plate(b, disc(0.044, 0, 11), 0.012));
          for (const s of [-1, 1]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move((s * wide) / 2, 0, 0, () => b.lathe([[0.034, -0.2], [0.034, 0.1], [0.044, 0.11], [0.04, 0.14], [0.026, 0.15], [0.024, eave]], 7));
        });
        // Le petit côté, dans l'angle.
        for (const s of [-1, 1]) b.move(s * (wide / 2 + 0.065), 0, wide / 2, () => staves(b, 0.13, 0.06, () => eave, 2, STAVE, false));
      });
      b.move(0, 0.05, long / 2 + 0.014, () => roundDoor(b, 0.125, { frame: TAR[1], sill: '#b0a898', metal: GOLD }));
      // Le guet, au croisement des toits.
      walls(b, 0.2, 0.2, (len, side) => {
        staves(b, len, 0.86, () => 1.19, 4, STAVE);
        b.move(0, 1.0, 0.004, () => sash(b, 0.08, 0.11, { frame: TAR[2], round: true, lit: side !== 2, bars: [0, 0] }));
      });
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(TAR[1], { vary: 0.03, snow: 0.3 }).tube([[x * 0.1, 0.8, z * 0.1], [x * 0.1, 1.2, z * 0.1]], 0.017, 5);
    }),
    roof: (b) => b.move(TX, 0, TZ, () => {
      for (const turn of [0, 1]) b.turn((turn * Math.PI) / 2, () => {
        roofs.forEach((s, k) => scales(b, s, { rows: 5, wide: 0.113, paint: shingled(b, TAR, { rows: 5, collar: 3, deep: 1, moss: 0.34, seed: turn * 1.3 + k * 2.1 + 0.4 }) }));
        for (const u of [0, 1]) verge(b, roofs, u, 0.019, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        for (const q of [-1, 1]) b.move(q * 0.395, peak + 0.045, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => dragon(b, 0.78)));
        b.use(TAR[1], { vary: 0.05, snow: 0.7 }).tube([[-0.395, peak + 0.035, 0], [0, peak + 0.01, 0], [0.395, peak + 0.035, 0]], 0.02, 5);
      });
      pans(0.36, 0.014, 1.15, 1.63, 0.05).forEach((s, k) => {
        scales(b, s, { rows: 5, wide: 0.08, paint: shingled(b, TAR, { rows: 5, moss: 0.24, seed: k + 1.2 }) });
        b.use(STAVE[1], { vary: 0.03, snow: 0.6 }).tube([-0.03, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.014, 0.012, 0.01], 4);
      });
      b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.3 }).move(0, 1.6, 0, () => b.lathe([[0.026, -0.02], [0.012, 0.02], [0.024, 0.045], [0, 0.075]], 7));
      pennon(b, [0, 1.63, 0], 0.4, 0.012, 0.32);
    }),
    decor: (b) => {
      b.move(TX, 0.36, TZ + long / 2 + 0.03, () => recast(b, () => [CREAM, { vary: 0.03, snow: 0.3 }], () => antlers(b, 0.42)));
      quiver(b, 0.13, 0.24, 5, () => { b.use(STAVE[0], { vary: 0.05, snow: 0.3 }).lathe([[0.045, -0.02], [0.056, 0.05], [0.05, 0.12], [0.04, 0.12], [0, 0.1]], 9, { smooth: false }); b.use('#4a4542', { snow: 0.2 }).move(0, 0.05, 0, () => b.lathe([[0.056, 0], [0.06, 0.003], [0.059, 0.016], [0.054, 0.018]], 9)); });
      bowrack(b, -0.63, -0.02, 1.1, 2);
      firepit(b, 0.09, 0.52, 0.07);
    },
  };
})();

/** Industriel : le pavillon de chasse, un kiosque de bardage miel ceint d'une véranda de dentelle, sous une cloche verte. */
const camp4: Change = (plain) => {
  const n = 10;
  const [r, rim, floor, eave] = [0.29, 0.415, 0.09, 0.46];
  const at = (k: number, q: number, y: number): Vec3 => [Math.sin(((k + 0.5) / n) * TAU) * q, y, Math.cos(((k + 0.5) / n) * TAU) * q];
  const bell: Spot = (u, v) => { const w = clamp(1 - v, 0, 1.2); const q = 0.055 + 0.315 * (0.35 * w + 0.65 * w ** 2.6); return [Math.sin(u * TAU) * q, lerp(0.75, 1.13, v), Math.cos(u * TAU) * q]; };
  const clap = (b: Builder, y0: number, y1: number, rows: number, wide: (y: number) => number): void => {
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < rows; i++) {
        const [a, c] = [lerp(y0, y1, i / rows), lerp(y0, y1, (i + 1) / rows)];
        b.use('#dcae6b', { vary: 0.045, snow: 0.2 }).face([at(k - 1, wide(a) + 0.011, a), at(k, wide(a) + 0.011, a), at(k, wide(c), c), at(k - 1, wide(c), c)]);
      }
      b.use(LACE, { vary: 0.02, snow: 0.3 });
      bar(b, at(k, wide(y0) + 0.004, y0), at(k, wide(y1) + 0.004, y1), 0.022, 0.022);
    }
  };
  return {
    base: (b) => {
      glade(b, campground, { ferns: [0.45, 0.6, 0.72], caps: [0.4, 0.84], soil: '#a27d50', moss: 6 });
      backstop(b, 5, ['#b98a55', '#c99a62', TRUNK.high]);
      b.move(TX, 0, TZ, () => {
        // Le plancher, sur des plots ; le dessous reste dans l'ombre.
        b.use('#5d3a1c', { vary: 0.03, snow: 0.3 }).lathe([[0.4, -0.2], [0.4, 0.05]], n, { smooth: false, spin: Math.PI / n });
        for (let k = 0; k < n; k++) {
          b.use('#c99a62', { vary: 0.06, snow: 0.6 }).face([at(k - 1, 0.445, floor), at(k, 0.445, floor), [0, floor, 0]]);
          b.use(LACE, { vary: 0.02, snow: 0.4 }).face([at(k - 1, 0.445, floor - 0.035), at(k, 0.445, floor - 0.035), at(k, 0.445, floor), at(k - 1, 0.445, floor)]);
        }
        for (let k = 0; k < 2; k++) b.use('#b98a55', { vary: 0.05, snow: 0.6 }).move(0, -0.1, 0.455 + k * 0.05, () => b.box(0.32, 0.165 - k * 0.028, 0.06, { bevel: 0 }));
      });
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      clap(b, floor, 0.6, 9, () => r);
      clap(b, 0.6, 0.76, 3, (y) => 0.255 - (y - 0.6) * 0.12);
      for (let k = 1; k < n; k++) b.turn((k / n) * TAU, () => {
        if (k > 1 && k < n - 1) b.move(0, 0.17, r * Math.cos(Math.PI / n) + 0.012, () => sash(b, 0.09, 0.18, { frame: LACE, round: true, lit: k % 3 !== 1, bars: [1, 1], edge: 0.014 }));
        if (k % 2 === 0) b.move(0, 0.645, 0.246 * Math.cos(Math.PI / n) + 0.008, () => sash(b, 0.055, 0.06, { frame: LACE, lit: true, bars: [0, 0], edge: 0.011 }));
      });
      // La véranda : des poteaux tournés, leurs aisseliers, la dentelle, un garde-corps.
      for (let k = 0; k < n; k++) {
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        const [p, q] = [at(k, rim, floor), at(k, rim, eave + 0.02)];
        b.tube([p, q], 0.014, 5);
        for (const s of [-1, 1]) b.tube([along(p, q, 0.68), along(at(k, rim, eave + 0.01), at(k + s, rim, eave + 0.01), 0.24)], 0.008, 3);
        lace(b, at(k - 1, 0.46, eave - 0.005), at(k, 0.46, eave - 0.005), 3, 0.05);
        if (k === 0) continue;
        b.use(LACE, { vary: 0.02, snow: 0.4 });
        b.tube([at(k - 1, rim, floor + 0.13), at(k, rim, floor + 0.13)], 0.009, 4);
        for (const s of [0, 1]) b.tube([at(k - 1, rim, floor + (s ? 0.02 : 0.12)), at(k, rim, floor + (s ? 0.12 : 0.02))], 0.006, 3);
      }
      // L'avant-corps et son pignon.
      const [w, z0, gate, tip] = [0.31, 0.385, 0.44, 0.74];
      b.use('#dcae6b', { vary: 0.03, snow: 0.2 }).move(0, floor - 0.02, 0.26, () => b.box(w, gate - floor + 0.03, 0.23, { bevel: 0 }));
      b.move(0, 0, z0 - 0.008, () => {
        lap(b, floor, tip - 0.03, 11, (y) => Math.min(w / 2, (w / 2 + 0.06) * ((tip - y) / (tip - gate))), '#dcae6b');
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) timber(b, s * (w / 2 - 0.012), floor, s * (w / 2 - 0.012), gate, 0.026, 0.018);
        b.move(0, floor - 0.005, 0.012, () => roundDoor(b, 0.123, { frame: LACE, sill: '#b98a55', metal: '#d9a441', step: 0.04 }));
        b.move(0, tip + 0.012, 0.04, () => sunburst(b, 0.17, 0.27));
      });
    }),
    roof: (b) => b.move(TX, 0, TZ, () => {
      tiles(b, (u, v) => { const q = lerp(0.49, 0.25, v); return [Math.sin(u * TAU) * q, lerp(eave - 0.01, 0.62, v) - 0.012 * Math.sin(v * Math.PI), Math.cos(u * TAU) * q]; }, { rows: 4, wide: 0.088, thick: 0.013, closed: true, under: '#2f4234', paint: shingled(b, GREEN, { rows: 4, moss: 0.3, seed: 0.9 }) });
      tiles(b, bell, { rows: 7, wide: 0.075, thick: 0.013, closed: true, to: 0.96, under: '#2f4234', paint: shingled(b, GREEN, { rows: 7, collar: 2, moss: 0.22, seed: 1.8 }) });
      b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, 0.735, 0, () => b.lathe([[0.27, 0], [0.38, 0.004], [0.385, 0.018], [0.36, 0.024]], 20));
      // Le lanternon.
      b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).lathe([[0.048, 1.1], [0.048, 1.22]], 8);
      b.use(LACE, { vary: 0.02, snow: 0.4 });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.tube([[Math.sin(a) * 0.056, 1.1, Math.cos(a) * 0.056], [Math.sin(a) * 0.056, 1.23, Math.cos(a) * 0.056]], 0.008, 4); }
      b.move(0, 1.1, 0, () => b.lathe([[0.075, -0.006], [0.08, 0.004], [0.06, 0.012]], 12));
      tiles(b, (u, v) => { const q = 0.09 * Math.max(0, 1 - v) + 0.004; return [Math.sin(u * TAU) * q, 1.22 + v * 0.19, Math.cos(u * TAU) * q]; }, { rows: 3, wide: 0.06, thick: 0.01, closed: true, under: '#2f4234', paint: () => b.use(pick(b, GREEN), { vary: 0.05, snow: 1 }) });
      pennon(b, [0, 1.38, 0], 0.4, 0.011, 0.32);
      b.move(0, 0, 0.29, () => b.turn(Math.PI / 2, () => slopes(0.3, 0.43, 0.42, 0.75, 0.008).forEach((s, k) => tiles(b, s, { rows: 4, wide: 0.07, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 4, moss: 0.3, seed: k * 2 + 0.6 }) }))));
      b.move(0, 0, 0.446, () => { lace(b, [-0.215, 0.425, 0], [0, 0.762, 0], 5, 0.035); lace(b, [0, 0.762, 0], [0.215, 0.425, 0], 5, 0.035); });
    }),
    decor: plain.decor,
  };
};

/** Atomique : le camp suspendu. Deux tentes en goutte pendent d'un séquoia, la caravane s'est habillée de bois. */
const camp5: Change = (plain) => {
  const [sx, sz] = [-0.12, -0.32];
  const drop = (b: Builder, x: number, y: number, z: number, r: number, h: number, on: number): Builder => b.move(x, y, z, () => {
    const line: Flat[] = [[0.01, 0], [0.62, 0.05], [0.95, 0.17], [1, 0.3], [0.86, 0.48], [0.56, 0.7], [0.25, 0.88], [0.05, 1]].map(([q, v]) => [q * r, v * h]);
    const n = 12;
    const p = (k: number, i: number): Vec3 => [Math.sin((k / n) * TAU) * line[i][0], line[i][1], Math.cos((k / n) * TAU) * line[i][0]];
    for (let k = 0; k < n; k++) for (let i = 1; i < line.length; i++) { if ((k + on) % 4 < 2) team(b, 0); else cream(b, 0); b.face([p(k, i - 1), p(k + 1, i - 1), p(k + 1, i), p(k, i)]); }
    b.use(REDWOOD[2], { vary: 0.03, snow: 0.4 });
    for (const i of [2, 5]) b.move(0, line[i][1], 0, () => b.lathe([[line[i][0] - 0.002, -0.008], [line[i][0] + 0.01, 0], [line[i][0] - 0.004, 0.012]], 14));
    b.tube([[0, h * 0.98, 0], [0, h + 0.08, 0]], 0.012, 5);
    b.move(0, h * 0.22, r * 0.96, () => b.pitch(0.1, () => eye(b, r * 0.36, true, SHELLAC)));
  });
  return {
    base: (b) => glade(b, campground, { ferns: [0.28, 0.42, 0.55, 0.7], caps: [0.36, 0.82], soil: '#93744d', moss: 8 }),
    walls: (b) => {
      // La caravane des vacances, plaquée de séquoia.
      recast(b, swapped({ '#bac7ca': REDWOOD[0], '#8b979b': CEDAR[2], '#aab4b6': REDWOOD[2] }), () => plain.walls(b));
      bole(b, [-0.14, 0.03, 0.26, 0.8, 1.3].map((y): Vec3 => [sx, y, sz]), [0.17, 0.12, 0.095, 0.085, 0.07], { around: 10, roots: 6, moss: 2, tone: { low: '#7a3f28', mid: '#a35c3c' } });
      // Deux bras portent les tentes.
      b.use('#a35c3c', { vary: 0.04, snow: 0.6 });
      b.tube([[sx, 0.98, sz], [sx - 0.14, 1.12, sz + 0.02], [sx - 0.3, 1.13, sz + 0.05]], [0.04, 0.032, 0.02], 6);
      b.tube([[sx, 0.86, sz], [sx + 0.12, 1.0, sz + 0.02], [sx + 0.24, 1.0, sz + 0.03]], [0.036, 0.028, 0.018], 6);
      drop(b, sx - 0.3, 0.44, sz + 0.05, 0.165, 0.62, 0);
      drop(b, sx + 0.24, 0.36, sz + 0.03, 0.14, 0.56, 2);
      perch(b, sx, 1.18, sz, 0.2, 0.06, { rail: 0.08 });
    },
    roof: (b) => {
      pine(b, sx, sz, 1.3, 1.88, 0.28, 4);
      pennon(b, [sx, 1.8, sz], 0.36, 0.009, 0.3);
    },
    decor: (b) => {
      // La guirlande, de l'arbre à l'antenne ; le feu et ses souches.
      const [p, q]: Vec3[] = [[sx + 0.18, 1.24, sz + 0.06], [0.36, 1.1, -0.35]];
      const cord = Array.from({ length: 7 }, (_, k): Vec3 => { const m = along(p, q, k / 6); return [m[0], m[1] - Math.sin((k / 6) * Math.PI) * 0.12, m[2]]; });
      b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube(cord, 0.004, 3);
      for (const k of [1, 2, 3, 4, 5]) globe(b, cord[k][0], cord[k][1] - 0.02, cord[k][2], 0.018);
      firepit(b, 0.05, 0.5, 0.075);
      for (const [x, z] of [[-0.12, 0.52], [0.2, 0.55]]) b.move(x, 0.0, z, () => { b.use('#a35c3c', { vary: 0.04, snow: 0.4 }).lathe([[0.05, -0.05], [0.045, 0.06]], 9, { smooth: false, rough: 0.04 }); b.use('#e8a988', { vary: 0.03, snow: 0.8 }).move(0, 0.06, 0, () => b.lathe([[0.046, 0], [0, 0.003]], 9)); });
      pine(b, -0.58, -0.08, 0.1, 0.52, 0.12, 3, 0.02);
      stack(b, -0.56, 0.24, 0.6, 3, 0.7);
    },
  };
};

/** Stellaire : un tipi de feuilles géantes, refermées en bouton, dont les nervures luisent. */
const camp6: Partial<Craft> = (() => {
  const line = (v: number): Flat => { const w = clamp(v, 0, 1); const curl = Math.max(0, w - 0.78) / 0.22; return [0.4 * (1 - w ** 1.7) + 0.03 + 0.24 * curl ** 1.5, 0.03 + 1.34 * w ** 0.94 - 0.04 * curl ** 3]; };
  return {
    base: (b) => {
      mossy(b, campground);
      spores(b, 0.66, 7);
      b.use('#8a6a45', { vary: 0.03, snow: 0.6 }).move(TX, 0, TZ, () => b.lathe([[0.49, -0.2], [0.48, 0.03], [0.45, 0.055], [0, 0.06]], 20, { smooth: false, rough: 0.03 }));
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      // Le jour doré qui filtre entre les feuilles, les racines qui les tiennent.
      b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).lathe(Array.from({ length: 7 }, (_, k): Flat => { const [r, y] = line((k / 6) * 0.9); return [Math.max(0.02, r - 0.05), y]; }), 12);
      for (let k = 0; k < 9; k++) { const a = 0.55 + (k / 8) * (TAU - 1.1); const [s, c] = [Math.sin(a), Math.cos(a)]; b.use(mix(pick(b, ALIVE), MOSS[1], 0.2), { vary: 0.04, snow: 0.5 }).tube([[s * 0.44, 0.2, c * 0.44], [s * 0.5, 0.07, c * 0.5], [s * 0.565, -0.03, c * 0.565]], [0.022, 0.03, 0.01], 5); }
      // La porte, dans un bourgeon de bois.
      b.use(ALIVE[1], { vary: 0.03, snow: 0.4 }).move(0, 0.03, 0.34, () => b.slab(arch(0.37, 0.4, 10), 0.18));
      b.move(0, 0.06, 0.432, () => grownDoor(b, 0.125));
    }),
    roof: (b) => b.move(TX, 0, TZ, () => {
      const m = 8;
      for (let k = 0; k < m; k++) {
        const front = k === 0;
        const leaf: Spot = (u, v) => { const w = front ? lerp(0.3, 1, v) : v; const [r, y] = line(w); const s = 0.178 * (1 - 0.95 * (Math.max(0, w - 0.72) / 0.28) ** 1.3); const a = (k / m + (u - 0.5) * s) * TAU; const fold = 0.042 * (1 - Math.abs(u * 2 - 1)) * (1 - w * 0.5) + (k % 2) * 0.022; return [Math.sin(a) * (r + fold), y, Math.cos(a) * (r + fold)]; };
        const tone = k % 2 ? '#8fca5c' : '#6fb04c';
        shell(b, leaf, 4, 8, 0.012, (i, j) => (k % 2 && (i === 0 || i === 3) ? (j === 4 ? cream(b, 0) : team(b, 0)) : b.use(mix(tone, '#d6f294', j / 11 + (i === 1 ? 0.12 : 0)), { vary: 0.035, snow: 0.8 })), () => b.use('#4d8f43', { vary: 0.02, snow: 0 }));
        b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).tube([0.02, 0.25, 0.5, 0.75, 0.95].map((v) => over(leaf, 0.5, v, 0.006)), [0.011, 0.01, 0.009, 0.007, 0.003], 4);
        for (const [v, s] of [[0.2, 1], [0.2, -1], [0.45, 1], [0.45, -1]]) b.tube([over(leaf, 0.5, v, 0.005), over(leaf, 0.5 + s * 0.2, v + 0.1, 0.005)], [0.007, 0.002], 3);
      }
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(0, 1.02, 0, () => b.lathe([[0.13, 0], [0.172, 0.008], [0.166, 0.034], [0.12, 0.042]], 16));
      pennon(b, [0, 1.36, 0], 0.5, 0.009, 0.32);
    }),
    decor: (b) => {
      glowcap(b, -0.6, 0.02, 0.06, 0.1, 0.24, { light: AQUA, lean: -0.1, dots: 4, around: 11 });
      glowcap(b, -0.55, 0.02, 0.24, 0.06, 0.12, { hue: '#d9c3f2', light: LILAC, dots: 3, around: 9 });
      glowcap(b, 0.12, 0.02, 0.5, 0.045, 0.08, { light: AQUA, dots: 3, around: 8 });
      fern(b, 0.55, -0.16, 0.8, 0.02); fern(b, -0.3, 0.52, 0.8, 0.02);
    },
  };
})();

// ========================================================== les casernes

const fortress = (a: number): number => 0.885 + 0.02 * Math.sin(a * 3 + 1);
/** Se placer sur l'enceinte, face au dehors ; `u` en tours, 0 devant. */
const ringed = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
const spot = (u: number, r: number, y: number): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
/** La cour où l'on s'entraîne : de la sciure, un trait autour. */
function court(b: Builder, z: number, r: number, color: string, edge: () => void): void {
  b.move(0, 0, z, () => {
    edge();
    b.lathe([[r + 0.03, 0.026], [r + 0.02, 0.042], [r, 0.043]], 26);
    b.use(color, { vary: 0.015, snow: 0.8 }).lathe([[r, 0.043], [0, 0.045]], 26);
  });
}

/** Bronze : une palissade de troncs taillés en pointe, la halle du chef au fond, un guetteur niché dans un arbre. */
const barracks2: Change = (plain) => {
  const [hz, w, d, floor, wall, eave, peak] = [-0.55, 0.7, 0.29, 0.07, 0.44, 0.38, 0.92];
  const roof = slopes(w + 0.2, d + 0.24, eave, peak, 0.022, 0.03);
  const [nx, nz, nest] = [0.6, -0.36, 0.72];
  return {
    base: (b) => {
      glade(b, fortress, { ferns: [0.3, 0.57], caps: [0.8], moss: 5, litter: 6 });
      court(b, 0.12, 0.4, '#dcb67c', () => team(b, 0));
      b.use('#4b3322', { vary: 0.03, snow: 0.3 }).move(0, 0, hz, () => loft(b, oblong(w + 0.03, d + 0.03, 0.01), [[0, -0.3], [0, floor + 0.01]]));
    },
    walls: (b) => {
      // La palissade : de vrais troncs, taillés à la hache, plus bas devant pour montrer la cour.
      for (const [u0, u1, n, h] of [[0.148, 0.852, 38, 0.45], [0.058, 0.148, 5, 0.22], [0.852, 0.942, 5, 0.22]]) {
        for (let k = 0; k < n; k++) {
          const u = lerp(u0, u1, (k + 0.5) / n);
          const [tall, q] = [h + (b.random() - 0.5) * 0.06, 0.045 + b.random() * 0.006];
          b.use(pick(b, [TRUNK.mid, TRUNK.high, '#7f5a3b']), { vary: 0.08, snow: 0.3 }).tube([spot(u, 0.815, -0.2), spot(u, 0.815, tall)], [q, q * 0.94], 5);
          b.use(CUT, { vary: 0.06, snow: 0.6 }).tube([spot(u, 0.815, tall - 0.004), spot(u, 0.815, tall + 0.07)], [q * 0.95, 0.004], 5);
        }
        const m = Math.ceil(n / 2.6);
        for (const r of [0.866, 0.764]) b.use(ROPE, { vary: 0.03, snow: 0.3 }).tube(Array.from({ length: m + 1 }, (_, k) => spot(lerp(u0, u1, k / m), r, h * 0.7)), 0.012, 3);
      }
      for (const u of [0.21, 0.3, 0.7, 0.79]) ringed(b, u, 0.865, 0.27, () => roundShield(b, 0.092));
      // La halle, son avancée, le noir de la porte.
      b.move(0, 0, hz, () => {
        hewn(b, w, d, floor, wall, 4);
        for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, w / 2 - 0.01, () => staves(b, d, wall - 0.03, (x) => Math.max(wall - 0.025, peak - 0.05 - (Math.abs(x) / (d / 2 + 0.12)) * (peak - eave)), 5, STAVE, false)));
        b.move(0, 0, d / 2 + 0.03, () => {
          b.use(DARK, { snow: 0, vary: 0 }).move(0, floor, 0, () => plate(b, box(0.2, 0.32), 0.004));
          for (const s of [-1, 1]) balk(b, [s * 0.115, 0, 0.01], [s * 0.115, floor + 0.35, 0.01], 0.034, 0.034, HEWN, false);
        });
        for (const s of [-1, 1]) { b.use(PATINA, { vary: 0.03, snow: 0.3 }).tube([[s * 0.16, -0.05, 0.3], [s * 0.16, 0.44, 0.3]], 0.024, 6); b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(s * 0.16, 0.2, 0.3, () => b.lathe([[0.024, 0], [0.031, 0.006], [0.031, 0.07], [0.024, 0.076]], 8)); }
        balk(b, [-0.2, 0.455, 0.3], [0.2, 0.455, 0.3], 0.04, 0.045);
        b.move(0, 0.55, 0.3, () => bronzeShield(b, 0.082, 10));
      });
      // Le nid du guetteur.
      bole(b, [-0.14, 0.03, 0.24, 0.5, nest].map((y): Vec3 => [nx, y, nz]), [0.13, 0.09, 0.07, 0.06, 0.06], { around: 8, roots: 5, moss: 2 });
      b.move(nx, 0, nz, () => {
        for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          b.use(TRUNK.mid, { vary: 0.05, snow: 0.3 }).tube([[x * 0.03, nest - 0.2, z * 0.03], [x * 0.105, nest, z * 0.105]], [0.024, 0.017], 5);
          b.use(TRUNK.high, { vary: 0.05, snow: 0.3 }).tube([[x * 0.115, nest, z * 0.115], [x * 0.105, nest + 0.27, z * 0.105]], 0.012, 5);
        }
        for (let k = 0; k < 4; k++) balk(b, [-0.105 + k * 0.07, nest + 0.012, -0.145], [-0.105 + k * 0.07, nest + 0.012, 0.145], 0.066, 0.026, HEWN, false);
        walls(b, 0.24, 0.24, (_, side) => { balk(b, [-0.15, nest + 0.12, 0], [0.15, nest + 0.12, 0], 0.02, 0.024, HEWN, false); if (!side) b.move(0, nest + 0.075, 0.012, () => roundShield(b, 0.058)); });
        for (let k = 0; k < 5; k++) b.use(TRUNK.high, { vary: 0.05, snow: 0.4 }).tube([[-0.13, 0.12 + k * 0.12, 0.1 - k * 0.007], [-0.03, 0.12 + k * 0.12, 0.12 - k * 0.007]], 0.009, 3);
        for (const x of [-0.12, -0.04]) b.use(WOOD, { vary: 0.03, snow: 0.3 }).tube([[x, -0.05, 0.12], [x, nest + 0.06, 0.075]], 0.01, 4);
      });
    },
    roof: (b) => {
      b.move(0, 0, hz, () => {
        roof.forEach((s, k) => tiles(b, s, { rows: 5, wide: 0.118, thick: 0.028, under: '#3b2818', paint: shingled(b, BARKED, { rows: 5, moss: 0.3, seed: k * 2 + 0.6 }) }));
        for (const x of [0.17, 0.83]) strap(b, roof, x, 0.15, 0.1, 0.042);
        for (const u of [0, 1]) verge(b, roof, u, 0.021, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
        mossRidge(b, [-w / 2 - 0.13, peak + 0.025, 0], [w / 2 + 0.13, peak + 0.025, 0], 0.03, 3);
        for (const s of [-1, 1]) b.move(s * (w / 2 + 0.12), peak + 0.05, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => stag(b, 0.92)));
        b.move(0, 0, 0.19, () => b.turn(Math.PI / 2, () => { const front = slopes(0.32, 0.5, 0.42, 0.72, 0.012); front.forEach((s, k) => tiles(b, s, { rows: 3, wide: 0.12, thick: 0.024, under: '#3b2818', paint: shingled(b, BARKED, { rows: 3, moss: 0.4, seed: k + 1.4 }) })); verge(b, front, 0, 0.018, () => b.use(PATINA, { vary: 0.03, snow: 0.5 })); }));
      });
      b.move(nx, 0, nz, () => pans(0.36, 0.014, nest + 0.25, nest + 0.56, 0.03).forEach((s, k) => tiles(b, s, { rows: 3, wide: 0.1, thick: 0.022, under: '#3b2818', paint: shingled(b, BARKED, { rows: 3, collar: 1, deep: 1, moss: 0.4, seed: k + 0.4 }) })));
      tree(b, -0.61, -0.38, 0.56, 0.2, { count: 56, reach: 0.9, trunk: 0.05, roots: 3 });
    },
    trade: (b) => recast(b, swapped({ '#f5e8cf': HEWN[0], '#a39a8c': TRUNK.mid, '#b9b0a2': HEWN[2], '#a5593a': BARKED[1] }), () => plain.trade(b)),
    decor: plain.decor,
  };
};

/** Médiéval : le petit châtelet de bois debout, son chemin de ronde sous écailles, la salle d'armes en étages. */
const barracks3: Change = (plain) => {
  const [cz, r] = [-0.055, 0.745];
  const [hx, hz, w, d, w2, d2] = [-0.13, -0.47, 0.52, 0.28, 0.42, 0.2];
  const [low, mid, eave, peak] = [0.33, 0.46, 0.58, 0.96];
  const roof = slopes(w2 + 0.2, d2 + 0.2, eave - 0.04, peak, 0.04, 0.03);
  const toWood = swapped({ '#a2967f': STAVE[2], '#c9bda6': STAVE[1], '#b6a98f': STAVE[0], '#d6cbb4': '#ab7a4c', '#b59a70': '#83603f' });
  return {
    base: (b) => {
      recast(b, toWood, () => plain.base(b));
      for (const u of [0.24, 0.5, 0.7]) { const p = spot(u, 0.83, 0); fern(b, p[0], p[2], 0.85); }
      for (const u of [0.3, 0.76]) { const p = spot(u, 0.82, 0.02); b.move(p[0], p[1], p[2], () => pad(b, 0.075, 0.03)); }
      cap(b, 0.6, 0.02, 0.36, 1.1);
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.4 });
        curtain(b, r + 0.02, 0.1, -0.3, 0.07, 0.07, 0.93, 22);
        // Des planches debout, taillées en pointe, entre des mâts.
        const n = 44;
        for (let k = 0; k < n; k++) {
          const [u0, u1] = [lerp(0.07, 0.93, k / n), lerp(0.07, 0.93, (k + 1) / n)];
          const top = 0.37 + (k % 2) * 0.025;
          for (const [q, back] of [[r, 0], [r - 0.035, 1]]) {
            wood(b, STAVE, 0.2);
            const line = [spot(u0, q, 0.05), spot(u1, q, 0.05), spot(u1, q, top), spot((u0 + u1) / 2, q, top + 0.05), spot(u0, q, top)];
            b.face(back ? line.reverse() : line);
          }
        }
        for (const [y, q] of [[0.13, r + 0.006], [0.3, r + 0.004]]) b.use(TAR[0], { vary: 0.04, snow: 0.4 }).tube(Array.from({ length: 17 }, (_, k) => spot(lerp(0.07, 0.93, k / 16), q, y)), 0.014, 3);
        // Le chemin de ronde couvert, sur chaque flanc.
        for (const [u0, u1] of [[0.17, 0.345], [0.655, 0.83]]) {
          for (let k = 0; k <= 3; k++) for (const q of [r + 0.015, r - 0.13]) { b.use(STAVE[1], { vary: 0.04, snow: 0.3 }).tube([spot(lerp(u0 + 0.004, u1 - 0.004, k / 3), q, q > r ? 0.05 : 0), spot(lerp(u0 + 0.004, u1 - 0.004, k / 3), q, 0.5)], 0.017, 5); }
          const [out, inn] = [arc(r + 0.085, 0.45, r - 0.055, 0.6, u0, u1), arc(r - 0.195, 0.45, r - 0.055, 0.6, u1, u0)];
          [out, inn].forEach((s, k) => scales(b, s, { rows: 2, wide: 0.12, paint: shingled(b, TAR, { rows: 2, moss: 0.45, seed: k + u0 * 3 }) }));
          b.use(TAR[1], { vary: 0.04, snow: 0.8 }).tube(Array.from({ length: 7 }, (_, k) => spot(lerp(u0, u1, k / 6), r - 0.055, 0.615)), 0.018, 5);
          ringed(b, u0 < 0.5 ? u0 : u1, r - 0.055, 0.63, () => b.turn(u0 < 0.5 ? Math.PI : 0, () => dragon(b, 0.6)));
        }
      });
      // La salle d'armes : un bas-côté, un étage, des écailles.
      b.move(hx, 0, hz, () => {
        b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.4 });
        loft(b, oblong(w, d, 0.015), [[0.015, -0.3], [0.015, 0.05], [0, 0.06]], false);
        walls(b, w, d, (len, side) => {
          staves(b, len, 0.05, () => low + 0.02, side % 2 ? 4 : 7);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -len / 2, 0.08, len / 2, 0.08, 0.034, 0.018);
          if (!side) for (const x of [-0.17, 0.17]) b.move(x, 0.13, 0.006, () => sash(b, 0.075, 0.12, { frame: TAR[2], round: true, lit: true, bars: [1, 1] }));
        }, [0, 1, 3]);
        b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.055, d / 2 + 0.006, () => plate(b, arch(0.12, 0.2), 0.008));
        walls(b, w2, d2, (len, side) => {
          staves(b, len, mid - 0.05, side % 2 ? (x) => Math.max(eave, peak - 0.05 - (Math.abs(x) / (len / 2 + 0.09)) * (peak - eave)) : () => eave + 0.02, side % 2 ? 4 : 6, STAVE, !side);
          if (!side) for (const x of [-0.09, 0.09]) b.move(x, mid + 0.015, 0.006, () => sash(b, 0.08, 0.065, { frame: TAR[2], lit: x > 0, bars: [0, 0], edge: 0.012 }));
        });
      });
      // Le clocher de guet, là où pend l'étendard.
      b.move(0.33, 0, -0.42, () => {
        const [k, top] = [0.24, 1.08];
        b.use(FIELDSTONE[2], { vary: 0.03, snow: 0.4 });
        loft(b, oblong(k + 0.02, k + 0.02, 0.012), [[0.012, -0.3], [0.012, 0.05], [0, 0.07]], false);
        walls(b, k, k, (len, side) => {
          staves(b, len, 0.06, () => top, 4);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          for (const y of [0.1, 0.56]) timber(b, -len / 2, y, len / 2, y, 0.032, 0.018);
          if (side) { timber(b, -len / 2, 0.6, len / 2, 0.98, 0.026, 0.013); timber(b, len / 2, 0.6, -len / 2, 0.98, 0.026, 0.015); }
          b.move(0, 0.3, 0.006, () => sash(b, 0.06, 0.14, { frame: TAR[2], round: true, lit: side % 2 === 0, bars: [0, 1] }));
        });
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).tube([[(x * k) / 2, 0, (z * k) / 2], [(x * k) / 2, top + 0.19, (z * k) / 2]], 0.021, 6);
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(0, top + 0.02, 0, () => b.box(0.15, 0.15, 0.15, { bevel: 0 }));
        b.use(TAR[1], { vary: 0.03, snow: 0.5 }).move(0, top - 0.015, 0, () => b.box(k + 0.05, 0.03, k + 0.05, { bevel: 0 }));
      });
    },
    roof: (b) => {
      b.move(hx, 0, hz, () => {
        pans(w + 0.15, w2 - 0.01, low - 0.04, mid + 0.01, 0.018, d + 0.15, d2 - 0.01).forEach((s, k) => scales(b, s, { rows: 2, wide: 0.118, paint: shingled(b, TAR, { rows: 2, moss: 0.36, seed: k + 0.8 }) }));
        roof.forEach((s, k) => scales(b, s, { rows: 4, wide: 0.115, paint: shingled(b, TAR, { rows: 4, collar: 2, deep: 1, moss: 0.3, seed: k * 2 + 0.2 }) }));
        for (const u of [0, 1]) verge(b, roof, u, 0.016, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        for (const s of [-1, 1]) b.move(s * (w2 / 2 + 0.1), peak + 0.035, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => dragon(b, 0.72)));
        b.use(TAR[1], { vary: 0.05, snow: 0.7 }).tube([[-w2 / 2 - 0.1, peak + 0.03, 0], [0, peak + 0.005, 0], [w2 / 2 + 0.1, peak + 0.03, 0]], 0.017, 5);
      });
      b.move(0.33, 0, -0.42, () => {
        pans(0.38, 0.012, 1.24, 1.64, 0.045).forEach((s, k) => { scales(b, s, { rows: 4, wide: 0.088, paint: shingled(b, TAR, { rows: 4, collar: 1, deep: 1, moss: 0.24, seed: k + 1.1 }) }); b.use(STAVE[1], { vary: 0.04, snow: 0.6 }).tube([-0.03, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.014, 0.012, 0.01], 4); });
        pennon(b, [0, 1.62, 0], 0.32, 0.01, 0.28);
      });
      // Les poivrières de la porte, en écailles.
      for (const s of [-1, 1]) b.move(s * 0.26, 0, 0.6, () => {
        scales(b, crown({ rx: 0.185, low: 0.5, high: 0.92, belly: -0.05 }), { rows: 3, wide: 0.105, closed: true, paint: shingled(b, TAR, { rows: 3, collar: 1, deep: 1, moss: 0.3, seed: s + 1.4 }) });
        b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.3 }).move(0, 0.9, 0, () => b.lathe([[0.018, -0.02], [0.01, 0.025], [0.019, 0.04], [0, 0.1]], 6));
      });
    },
    trade: (b) => recast(b, toWood, () => plain.trade(b)),
    decor: (b) => bowrack(b, 0.49, 0.15, -0.8, 2),
  };
};

/** Industriel : la caserne des forestiers, bardage miel et dentelle, une clôture à piquets blancs, un kiosque à musique. */
const barracks4: Change = (plain) => {
  const [hz, w, d, wall, eave, peak] = [-0.5, 0.98, 0.27, 0.52, 0.49, 0.84];
  const n = 8;
  const at = (k: number, q: number, y: number): Vec3 => [Math.sin(((k + 0.5) / n) * TAU) * q, y, Math.cos(((k + 0.5) / n) * TAU) * q];
  const roof = slopes(w + 0.12, d + 0.18, eave, peak, 0.012);
  return {
    base: (b) => {
      glade(b, fortress, { ferns: [0.3, 0.57], caps: [0.2], soil: '#a27d50', moss: 5, litter: 6 });
      court(b, 0.13, 0.44, '#e3c795', () => b.use(LACE, { vary: 0.02, snow: 0.6 }));
      team(b, 0);
      b.move(0, 0, 0.13, () => b.lathe([[0.425, 0.0445], [0.36, 0.0465]], 26));
      b.use(FIELDSTONE[1], { vary: 0.02, snow: 0.5 }).move(0, 0, hz, () => loft(b, oblong(w, d, 0.02), [[0.02, -0.3], [0.02, 0.05], [0.004, 0.07]], false));
    },
    walls: (b) => {
      b.move(0, 0, hz, () => {
        walls(b, w, d, (len, side) => {
          lap(b, 0.065, side % 2 ? peak - 0.02 : wall, side % 2 ? 13 : 8, side % 2 ? (y) => Math.min(len / 2, (len / 2 + 0.07) * ((peak - y) / (peak - eave))) : () => len / 2, '#dcae6b');
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.014), 0.06, s * (len / 2 - 0.014), wall, 0.028, 0.018);
          timber(b, -len / 2, 0.29, len / 2, 0.29, 0.026, 0.018);
          const m = side % 2 ? 1 : side ? 3 : 6;
          for (let k = 0; k < m; k++) {
            const x = m > 1 ? (side ? lerp(-0.32, 0.32, k / (m - 1)) : (k < 3 ? -1 : 1) * (0.2 + (k < 3 ? 2 - k : k - 3) * 0.105)) : 0;
            for (const y of side ? [0.34] : [0.115, 0.34]) b.move(x, y, 0.012, () => sash(b, 0.06, 0.11, { frame: LACE, round: y > 0.2, lit: (k * 3 + side + (y > 0.2 ? 1 : 0)) % 4 === 0, bars: [1, 0], edge: 0.013 }));
          }
        });
        // L'avant-corps : son pignon, son soleil, l'écu peint.
        const [f, tip, low] = [0.27, 0.93, 0.6];
        b.use('#dcae6b', { vary: 0.03, snow: 0.2 }).move(0, 0, d / 2 - 0.01, () => b.box(f, low, 0.1, { bevel: 0 }));
        b.move(0, 0, d / 2 + 0.042, () => {
          lap(b, 0.065, tip - 0.03, 14, (y) => Math.min(f / 2, (f / 2 + 0.06) * ((tip - y) / (tip - low))), '#dcae6b');
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * (f / 2 - 0.013), 0.06, s * (f / 2 - 0.013), low, 0.026, 0.018);
          b.move(0, 0.05, 0.01, () => { b.use(LACE, { vary: 0.02, snow: 0.3 }); plate(b, arch(0.16, 0.24), 0.012); b.use('#5d3a1c', { vary: 0, snow: 0 }).move(0, 0, 0.012, () => plate(b, arch(0.12, 0.21), 0.002)); });
          for (const x of [-0.055, 0.055]) b.move(x, 0.35, 0.012, () => sash(b, 0.055, 0.15, { frame: LACE, round: true, lit: x < 0, bars: [1, 2], edge: 0.013 }));
          b.move(0, 0.56, 0.01, () => { b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }); plate(b, disc(0.05, 0, 14), 0.012); b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(0, 0.009, 0.012, () => plate(b, disc(0.041, 0, 14), 0.004)); });
          b.move(0, tip + 0.016, 0.052, () => sunburst(b, 0.19, 0.3));
        });
      });
      // La clôture : un soubassement de planches, des piquets blancs, des poteaux à boule.
      for (const [u0, u1] of [[0.06, 0.375], [0.625, 0.94]]) {
        b.use('#c99a62', { vary: 0.05, snow: 0.3 });
        curtain(b, 0.835, 0.03, -0.3, 0.1, u0, u1, 14);
        b.use(LACE, { vary: 0.02, snow: 0.5 });
        for (const y of [0.105, 0.25]) b.tube(Array.from({ length: 15 }, (_, k) => spot(lerp(u0, u1, k / 14), 0.818, y)), 0.011, 4);
        const m = 28;
        for (let k = 1; k < m; k++) if (k % 7) ringed(b, lerp(u0, u1, k / m), 0.83, 0, () => { const line: Vec3[] = [[-0.022, 0.09, 0], [0.022, 0.09, 0], [0.022, 0.29, 0], [0, 0.325, 0], [-0.022, 0.29, 0]]; b.use(LACE, { vary: 0.03, snow: 0.3 }).face(line).face(line.map(([x, y]): Vec3 => [x, y, -0.024]).reverse()); });
        for (let k = 0; k <= 4; k++) { const p = spot(lerp(u0, u1, k / 4), 0.822, 0); b.use(LACE, { vary: 0.02, snow: 0.5 }).move(p[0], -0.1, p[2], () => b.turn(lerp(u0, u1, k / 4) * TAU, () => b.box(0.045, 0.46, 0.045, { bevel: 0 }))); b.use(WHITE, { tint: 1, vary: 0, snow: 0.5 }).move(p[0], 0.385, p[2], () => b.ball(0.03, 0.03, 0.03, { detail: 0 })); }
      }
      // Le kiosque : huit poteaux, la dentelle, un garde-corps.
      b.move(0, 0.04, 0.12, () => {
        b.use('#c99a62', { vary: 0.03, snow: 0.6 }).lathe([[0.235, -0.06], [0.235, 0.09], [0, 0.092]], n, { smooth: false, spin: Math.PI / n });
        for (let k = 0; k < n; k++) {
          b.use(LACE, { vary: 0.02, snow: 0.3 }).tube([at(k, 0.21, 0.08), at(k, 0.21, 0.46)], 0.012, 5);
          lace(b, at(k - 1, 0.222, 0.44), at(k, 0.222, 0.44), 2, 0.06);
          if (k) { b.use(LACE, { vary: 0.02, snow: 0.3 }).tube([at(k - 1, 0.21, 0.2), at(k, 0.21, 0.2)], 0.008, 4); for (const s of [0, 1]) b.tube([at(k - 1, 0.21, s ? 0.1 : 0.19), at(k, 0.21, s ? 0.19 : 0.1)], 0.005, 3); }
        }
        b.move(0, -0.06, 0.25, () => b.box(0.15, 0.1, 0.06, { bevel: 0 }));
      });
    },
    roof: (b) => {
      b.move(0, 0, hz, () => {
        roof.forEach((s, k) => tiles(b, s, { rows: 6, wide: 0.085, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 6, collar: 3, moss: 0.24, seed: k * 2 + 0.8 }) }));
        lace(b, [-w / 2 - 0.05, eave + 0.004, d / 2 + 0.09], [w / 2 + 0.05, eave + 0.004, d / 2 + 0.09], 13, 0.045);
        for (const u of [0, 1]) verge(b, roof, u, 0.012, () => b.use(LACE, { vary: 0.02, snow: 0.6 }));
        b.use(LACE, { vary: 0.02, snow: 0.7 }).tube([[-w / 2 - 0.06, peak + 0.012, 0], [w / 2 + 0.06, peak + 0.012, 0]], 0.012, 5);
        b.move(0, 0, d / 2 - 0.02, () => b.turn(Math.PI / 2, () => slopes(0.3, 0.41, 0.585, 0.95, 0.01).forEach((s, k) => tiles(b, s, { rows: 5, wide: 0.075, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 5, moss: 0.24, seed: k + 0.3 }) }))));
        // Le campanile et sa cloche.
        b.use('#dcae6b', { vary: 0.03, snow: 0.2 }).move(0, 0.78, -0.03, () => b.box(0.15, 0.14, 0.15, { bevel: 0 }));
        b.use(LACE, { vary: 0.02, snow: 0.4 }).move(0, 0.92, -0.03, () => { b.box(0.18, 0.016, 0.18, { bevel: 0 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * 0.066, 0.01, z * 0.066], [x * 0.066, 0.13, z * 0.066]], 0.011, 4); });
        b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.95, -0.03, () => b.lathe([[0.042, 0], [0.03, 0.02], [0.024, 0.06], [0, 0.075]], 9));
        b.move(0, 0, -0.03, () => pans(0.22, 0.012, 1.04, 1.24, 0.02).forEach((s, k) => tiles(b, s, { rows: 3, wide: 0.06, thick: 0.012, under: '#2f4234', paint: shingled(b, GREEN, { rows: 3, collar: 0, deep: 1, moss: 0.2, seed: k + 1.3 }) })));
      });
      b.move(0, 0.04, 0.12, () => {
        const bell: Spot = (u, v) => { const q = 0.265 * (0.05 + 0.95 * Math.max(0, 1 - v) ** 1.35); return [Math.sin(u * TAU) * q, lerp(0.45, 0.72, clamp(v, -1, 1.1)), Math.cos(u * TAU) * q]; };
        cloth(b, bell, 16, 3, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
        b.use(LACE, { vary: 0.02, snow: 0.6 }).lathe([[0.024, 0.7], [0.032, 0.72], [0.012, 0.76], [0.024, 0.785], [0, 0.85]], 8);
      });
    },
    trade: (b) => recast(b, swapped({ '#ae6549': '#dcae6b', '#efe2c8': LACE }), () => plain.trade(b)),
    decor: plain.decor,
  };
};

/** Atomique : un hangar en A de séquoia et de verre ; l'enceinte est une passerelle suspendue de mât en mât. */
const barracks5: Change = (plain) => {
  const [half, tip, zb, zf] = [0.45, 1.08, -0.74, -0.14];
  const roof = aframe(half, 0.02, tip, zb, zf, 0.11);
  const wide = (y: number): number => half * (1 - (y - 0.02) / (tip - 0.02)) - 0.012;
  const masts = [0.078, 0.165, 0.255, 0.345];
  const [r, y0] = [0.79, 0.37];
  return {
    base: (b) => {
      glade(b, fortress, { ferns: [0.22, 0.6], caps: [0.7], soil: '#93744d', moss: 6, litter: 6 });
      court(b, 0.3, 0.32, '#e9d2a6', () => b.use(MINT, { vary: 0, snow: 0.5 }));
      b.use('#e2d6bd', { vary: 0.02, snow: 0.6 }).move(0, 0, -0.42, () => loft(b, oblong(0.94, 0.66, 0.04), [[0, -0.2], [0, 0.03], [-0.01, 0.036]]));
    },
    walls: (b) => {
      b.move(0, 0, zf - 0.03, () => {
        gable(b, 0.04, tip - 0.06, wide, [0.38, 0.66], 6, { lit: (q, k) => (q + k) % 3 === 0 });
        // Les deux battants du hangar, sur leur rail.
        b.move(0, 0.03, 0.006, () => {
          b.use(DARK, { snow: 0, vary: 0 }); plate(b, box(0.24, 0.3), 0.002);
          b.use(LAMP, { glow: 2, snow: 0, vary: 0 });
          for (const x of [-0.06, 0.06]) b.move(x, 0.03, 0.004, () => b.face(box(0.05, 0.2).map(([p, q]): Vec3 => [p, q, 0])));
          for (const s of [-1, 1]) b.move(s * 0.185, 0, 0.004, () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }); plate(b, box(0.16, 0.31), 0.014); b.use(SHELLAC, { vary: 0, snow: 0.1 }); for (const q of [-1, 1]) timber(b, q * 0.065, 0.02, -q * 0.065, 0.29, 0.016, q > 0 ? 0.017 : 0.019); });
          b.use(SHELLAC, { vary: 0, snow: 0.3 }); b.move(0, 0.32, 0.016, () => b.box(0.56, 0.02, 0.02, { bevel: 0 }));
        });
      });
      b.move(0, 0, zb + 0.03, () => b.turn(Math.PI, () => staves(b, wide(0.03) * 2, 0.02, (x) => Math.max(0.03, tip - 0.06 - Math.abs(x) * (tip / half)), 11, REDWOOD, false)));
      // Les mâts et les passerelles, de part et d'autre de la porte.
      for (const s of [-1, 1]) {
        const u = (k: number): number => (s > 0 ? masts[k] : 1 - masts[k]);
        for (let k = 0; k < 4; k++) {
          const p = spot(u(k), r, 0);
          b.use(k % 2 ? '#a35c3c' : '#96502f', { vary: 0.05, snow: 0.3 }).tube([[p[0], -0.2, p[2]], [p[0], 0.55, p[2]]], [0.036, 0.03], 7);
          b.use(CUT, { vary: 0.04, snow: 0.8 }).move(p[0], 0.55, p[2], () => b.lathe([[0.03, 0], [0, 0.002]], 7));
          b.use(REDWOOD[0], { vary: 0.03, snow: 0.7 }).move(p[0], y0 - 0.016, p[2], () => b.lathe([[0.03, -0.02], [0.072, -0.01], [0.072, 0.014], [0.03, 0.016]], 10));
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(p[0], 0.475, p[2], () => b.lathe([[0.032, 0], [0.038, 0.004], [0.038, 0.04], [0.031, 0.044]], 9));
          if (k) footbridge(b, spot(u(k - 1) + s * 0.012, r, y0), spot(u(k) - s * 0.012, r, y0), 0.035, 0.09, 4);
          if (k === 1 || k === 2) globe(b, p[0], 0.59, p[2], 0.032);
        }
        // Dessous, une haie de rondins bas.
        for (let k = 0; k < 12; k++) { const [q, h] = [lerp(masts[0], masts[3], (k + 0.5) / 12), 0.13 + (k % 3) * 0.02]; const p = spot(s > 0 ? q : 1 - q, 0.82, 0); b.use(pick(b, REDWOOD), { vary: 0.05, snow: 0.4 }).move(p[0], 0, p[2], () => b.lathe([[0.05, -0.1], [0.048, h], [0, h + 0.012]], 6)); }
      }
    },
    roof: (b) => {
      roof.forEach((s, k) => {
        tiles(b, s, { rows: 9, wide: 0.115, thick: 0.016, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 9, moss: 0.4, seed: k * 2 + 0.4 }) });
        if (!k) banded(b, s, 0.22, 0.6); else banded(b, s, 0.4, 0.78);
        for (const u of [0, 1]) { wood(b, REDWOOD, 0.6); const [p, t] = [s(u, 0), s(u, 1)]; bar(b, [p[0], p[1] - 0.02, p[2]], [t[0] - p[0] * 0.09, t[1] + 0.09, t[2]], 0.028, 0.045, [0, 0, 1]); }
      });
      b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, tip + 0.01, zb], [0, tip + 0.01, zf + 0.11]], 0.018, 5);
      for (const [s, h] of [[-1, 1.26], [1, 1.14]]) { bole(b, [-0.1, 0.03, 0.25, 0.7].map((y): Vec3 => [s * 0.65, y, -0.42]), [0.08, 0.062, 0.048, 0.04], { around: 7, roots: 4, moss: 1, tone: { low: '#7a3f28', mid: '#a35c3c' } }); pine(b, s * 0.65, -0.42, 0.58, h, 0.19, 3); }
    },
    trade: (b) => recast(b, (color, stuff) => (color === SHELLAC && (stuff.snow === 0.5 || stuff.snow === 0.6) && !stuff.glow ? [REDWOOD[0], { ...stuff, vary: 0.03 }] : [color, stuff]), () => plain.trade(b)),
    decor: (b) => {
      for (const [x, z] of [[-0.3, 0.6], [0.25, 0.62]]) { b.use(REDWOOD[1], { vary: 0.03, snow: 0.3 }).tube([[x, -0.05, z], [x, 0.17, z]], 0.01, 5); globe(b, x, 0.2, z, 0.032); }
      stack(b, 0.56, -0.12, 0.1, 5, 0.8);
      fern(b, 0.3, -0.06, 0.8); fern(b, -0.33, -0.05, 0.8);
    },
  };
};

/** Stellaire : un cloître de troncs croisés que l'on a fait pousser en rond ; son toit est une haie en fleurs. */
const barracks6: Change = (plain) => {
  const [u0, u1] = [0.055, 0.945];
  const sheet = (b: Builder, s: Spot, n: number, paint: (i: number) => void): void => { for (let i = 0; i < n; i++) { paint(i); b.face([s(i / n, 0), s((i + 1) / n, 0), s((i + 1) / n, 1), s(i / n, 1)]); } };
  return {
    base: (b) => {
      mossy(b, fortress, '#93a656', 0.9);
      b.use('#8a6a45', { vary: 0.03, snow: 0.6 }).lathe([[0.86, -0.2], [0.855, 0.03], [0.84, 0.05], [0.8, 0.055]], 30, { smooth: false, rough: 0.012 });
      b.use(ALIVE[0], { vary: 0.03, snow: 0.3 }).lathe([[0.81, 0.055], [0.52, 0.058], [0.51, 0.045]], 28);
      b.use('#9cc25c', { vary: 0.02, snow: 0.9 }).lathe([[0.515, 0.045], [0.28, 0.05]], 26);
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.285, 0.046], [0.28, 0.056], [0.268, 0.057]], 26);
      team(b, 0);
      b.lathe([[0.268, 0.057], [0.215, 0.0565]], 26);
      b.use('#d9cf9a', { vary: 0.01, snow: 0.8 }).lathe([[0.217, 0.0565], [0, 0.058]], 22);
    },
    walls: (b) => {
      // La haie, sombre, et devant elle des troncs qui se croisent.
      b.use('#3f7a44', { vary: 0.05, snow: 0.2 });
      curtain(b, 0.795, 0.03, 0.03, 0.37, u0, u1, 26);
      const n = 24;
      for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
        const [a, c] = [lerp(u0, u1, (k + (s > 0 ? 0 : 1)) / n), lerp(u0, u1, (k + (s > 0 ? 1 : 0)) / n)];
        wood(b, ALIVE, 0.3);
        b.tube([spot(a, 0.835, -0.03), spot((a + c) / 2, 0.815 + (s > 0 ? 0.008 : -0.006), 0.17), spot(c, 0.83, 0.385)], [0.03, 0.022, 0.018], 5);
      }
      for (const f of [0.2, 0.34, 0.66, 0.8]) ringed(b, lerp(u0, u1, f), 0.835, 0.21, () => eye(b, 0.052, f > 0.3 && f < 0.7));
      // Les branches qui portent le toit, côté cour.
      const m = 12;
      for (let k = 0; k < m; k++) {
        const u = lerp(0.085, 0.915, k / (m - 1));
        wood(b, ALIVE, 0.3);
        b.tube([spot(u, 0.545, 0.03), spot(u, 0.54, 0.2), spot(u + 0.008, 0.6, 0.37)], [0.026, 0.017, 0.012], 6);
        b.tube([spot(u, 0.54, 0.19), spot(u - 0.028, 0.53, 0.36)], [0.014, 0.009], 4);
      }
    },
    roof: (b) => {
      const [v0, v1] = [0.039, 0.961];
      // Dehors, de la mousse ; vers la cour, le collier de pétales.
      sheet(b, arc(0.875, 0.375, 0.705, 0.475, v0, v1), 34, (i) => b.use(MOSS[(i * 2) % 3], { vary: 0.05, snow: 0.9 }));
      b.use(ALIVE[1], { vary: 0.03, snow: 0 });
      sheet(b, arc(0.875, 0.362, 0.51, 0.365, v1, v0), 30, () => undefined);
      sheet(b, arc(0.505, 0.385, 0.71, 0.47, v1, v0), 40, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
      for (let k = 0; k < 40; k++) {
        const s = arc(0.505, 0.385, 0.715, 0.47, v1, v0);
        const [p, q, c] = [over(s, k / 40, 0, 0.002), over(s, (k + 0.5) / 40, 0, 0.002), over(s, (k + 1) / 40, 0, 0.002)];
        const tip: Vec3 = [q[0] * 0.985, q[1] - 0.055, q[2] * 0.985];
        if (k % 2) cream(b, 0); else team(b, 0);
        b.face([p, tip, c]).face([c, tip, p]);
      }
      const loop = (r: number, y: number, t: number, m: number): void => void b.tube(Array.from({ length: m + 1 }, (_, k) => spot(lerp(v0, v1, k / m), r + 0.004 * Math.sin(k * 2.3), y + 0.006 * Math.sin(k * 1.7))), t, 5);
      wood(b, ALIVE, 0.4); loop(0.875, 0.372, 0.026, 26);
      wood(b, ALIVE, 0.4); loop(0.707, 0.475, 0.014, 22);
      for (const u of [v0, v1]) { wood(b, ALIVE, 0.4); b.tube([spot(u, 0.505, 0.375), spot(u, 0.7, 0.465), spot(u, 0.875, 0.372)], [0.02, 0.024, 0.024], 5); }
      // Des buissons en fleurs, et des chapeaux qui luisent.
      const lobes = [0.12, 0.2, 0.29, 0.38, 0.47, 0.56, 0.65, 0.74, 0.82, 0.89].map((u, k): Lobe => { const p = spot(u, 0.79, 0.45 + (k % 3) * 0.012); return [p[0], p[1], p[2], 0.072 + (k % 2) * 0.012, 0.8]; });
      foliage(b, lobes, 94, { reach: 0.92, size: 0.1, high: '#a8d860' });
      for (const [u, r, h] of [[0.16, 0.055, 0.09], [0.335, 0.07, 0.13], [0.515, 0.055, 0.1], [0.695, 0.07, 0.14], [0.855, 0.05, 0.08]]) { const p = spot(u, 0.775, 0.43); glowcap(b, p[0], p[1], p[2], r, h, { light: u < 0.5 ? AQUA : LILAC, hue: u < 0.5 ? '#e9dcc3' : '#d9c3f2', dots: 3, around: 9 }); }
    },
    trade: (b) => recast(b, (color, stuff) => (color === '#f8f1e6' ? ['#b98f62', { ...stuff, vary: 0.03 }] : [color, stuff]), () => plain.trade(b)),
    decor: (b) => {
      // Les anneaux de l'exercice, portés par des tiges qui poussent.
      for (const [x, y, z, q, a] of [[-0.12, 0.2, 0.03, 0.1, 0.5], [0.13, 0.26, -0.06, 0.085, -0.5]]) {
        b.use('#6fb04c', { vary: 0.03, snow: 0.3 }).tube([[x, 0.05, z], [x + 0.015, (y - q) * 0.6, z], [x, y - q, z]], [0.013, 0.01, 0.007], 5);
        b.move(x, y, z, () => b.turn(a, () => b.pitch(Math.PI / 2, () => { team(b, 0); b.lathe([[q - 0.012, -0.01], [q + 0.012, -0.01], [q + 0.012, 0.01], [q - 0.012, 0.01], [q - 0.012, -0.01]], 16); })));
      }
      fern(b, -0.33, -0.2, 0.8, 0.05); fern(b, 0.34, -0.18, 0.8, 0.05);
      for (let k = 0; k < 2; k++) b.use(ALIVE[k + 1], { vary: 0.04, snow: 0.6 }).move(0, 0.03, 0.845 + k * 0.03, () => b.box(0.34 - k * 0.03, 0.016, 0.028, { bevel: 0 }));
    },
  };
};

// =========================================================== les marchés

/** Le pied du marché, le même contour depuis l'âge de pierre. */
const bazaar = (a: number): number => 0.775 + 0.02 * Math.sin(a * 3 + 0.6);
/** Les deux étals, tournés vers le milieu ; `s` vaut -1 à gauche, 1 à droite. */
const stalls = (b: Builder, draw: (s: number) => void): void => { for (const s of [-1, 1]) b.move(s < 0 ? -0.47 : 0.475, 0, s < 0 ? 0.115 : 0.1, () => b.turn(s * -1.02, () => draw(s))); };
/** Les quatre coins d'un étal : les deux de devant à la hauteur `low`, les deux du fond à `high`. */
const legs = (low: number, high: number, post: (x: number, z: number, y: number) => void): void => { for (const s of [-1, 1]) { post(s * 0.235, 0.16, low); post(s * 0.225, -0.125, high); } };
/** Le comptoir : un demi-tronc, l'écorce dessous, la coupe claire dessus à 0,182. */
function halfLog(b: Builder, rind: string, cut: string, foot: (x: number) => void): void {
  for (const x of [-0.15, 0.15]) foot(x);
  b.use(rind, { vary: 0.05, snow: 0.3 }).turn(Math.PI / 2, () => b.slab([[-0.1, 0.181], [-0.088, 0.135], [-0.045, 0.108], [0.045, 0.108], [0.088, 0.135], [0.1, 0.181]], 0.44));
  b.use(cut, { vary: 0.04, snow: 0.5 }).face([[-0.219, 0.1825, 0.09], [0.219, 0.1825, 0.09], [0.219, 0.1825, -0.09], [-0.219, 0.1825, -0.09]]);
}
/** Les fanions tendus de la halle aux étals, un sur deux à la couleur du joueur. */
function flags(b: Builder, from: Vec3, to: Vec3, sag: number, n: number, rope: string = ROPE): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; };
  b.use(rope, { vary: 0, snow: 0.2 }).tube([0, 1, 2, 3, 4, 5, 6].map((k) => at(k / 6)), 0.005, 3);
  for (let k = 0; k < n; k++) {
    const [p, q] = [at((k + 0.14) / n), at((k + 0.86) / n)];
    const m: Vec3 = [(p[0] + q[0]) / 2, Math.min(p[1], q[1]) - 0.07, (p[2] + q[2]) / 2];
    for (const t of [[p, m, q], [q, m, p]]) { if (k % 2) cream(b, 0.03); else team(b, 0.03); b.face(t); }
  }
}

/** Bronze : une halle de poutres sur des fourches de troncs, le toit d'écorce raide, et le fléau posé sur un mât mal écorcé. */
const market2: Change = (plain) => {
  const [zf, zb, zr, floor, eave, peak] = [-0.2, -0.56, -0.43, 0.062, 0.47, 0.88];
  const roof: Spot[] = [
    (u, v) => [lerp(-0.51, 0.51, u), lerp(eave, peak, v) - 0.03 * Math.sin(v * Math.PI), lerp(zf + 0.11, zr, v)],
    (u, v) => [lerp(0.51, -0.51, u), lerp(eave + 0.03, peak, v) - 0.02 * Math.sin(v * Math.PI), lerp(zb - 0.08, zr, v)],
  ];
  const top = (z: number): number => (z > zr ? lerp(peak, eave, (z - zr) / (zf + 0.11 - zr)) : lerp(peak, eave + 0.03, (zr - z) / (zr - zb + 0.08))) - 0.03;
  return {
    base: (b) => {
      glade(b, bazaar, { ferns: [0.45, 0.73], caps: [], moss: 4, litter: 6 });
      deck(b, -0.47, 0.47, zb - 0.04, zf + 0.07, floor, 7, HEWN);
      rounds(b, [[0.02, -0.05, 0.075], [-0.1, 0.1, 0.06], [0.08, 0.19, 0.065], [-0.06, 0.34, 0.06]]);
    },
    walls: (b) => {
      for (const x of [-0.43, -0.155, 0.155, 0.43]) forked(b, x, zf, eave - 0.035, 0.027, Math.abs(x) < 0.2);
      balk(b, [-0.52, eave - 0.012, zf], [0.52, eave - 0.012, zf], 0.056, 0.058);
      // Le fond et les côtés, en poutres croisées à mi-bois.
      for (let k = 0; k < 6; k++) balk(b, [-0.5, 0.1 + k * 0.068, zb], [0.5, 0.1 + k * 0.068, zb], 0.05, 0.06);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 6; k++) balk(b, [s * 0.44, 0.134 + k * 0.068, zb - 0.05], [s * 0.44, 0.134 + k * 0.068, k > 4 ? zf + 0.08 : k > 2 ? zb + 0.12 : zf - 0.05], 0.05, 0.06, HEWN, k !== 5);
        // Le pignon de planches debout, un disque de bronze au milieu.
        const zs = [zf + 0.02, -0.28, -0.355, zr, -0.5, zb];
        for (let k = 1; k < zs.length; k++) {
          const [p, q] = [zs[k - 1], zs[k]];
          const line: Vec3[] = [[s * 0.455, eave, p], [s * 0.455, eave, q], [s * 0.455, top(q), q], [s * 0.455, top(p), p]];
          wood(b, STAVE, 0.2); b.face(s > 0 ? line : line.reverse());
          b.use('#5d3f28', { vary: 0.03, snow: 0 }).face([...line].reverse().map(([x, y, z]): Vec3 => [x - s * 0.012, y, z]));
        }
        b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(s * 0.457, 0.62, -0.4, () => b.turn((s * Math.PI) / 2, () => plate(b, disc(0.05, 0, 11), 0.014)));
      }
    },
    roof: (b) => {
      roof.forEach((s, k) => tiles(b, s, { rows: k ? 3 : 5, wide: 0.12, thick: 0.028, under: '#3b2818', paint: shingled(b, BARKED, { rows: k ? 3 : 5, moss: 0.4, seed: 2.6 + k * 1.9 }) }));
      for (const x of [0.2, 0.8]) strap(b, roof, x, 0.16, 0.14, 0.045);
      for (const u of [0, 1]) verge(b, roof, u, 0.02, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
      mossRidge(b, [-0.54, peak + 0.03, zr], [0.54, peak + 0.03, zr], 0.03, 5);
      for (const s of [-1, 1]) b.move(s * 0.53, peak + 0.05, zr, () => b.turn(s > 0 ? 0 : Math.PI, () => stag(b, 0.52)));
      stalls(b, () => {
        legs(0.42, 0.6, (x, z, y) => (z > 0 ? forked(b, x, z, y - 0.012, 0.019, false) : pole(b, [x, -0.22, z], [x, y, z], 0.019, TRUNK.high, { around: 6, tip: 'none' })));
        awning(b, 0.46, [0.612, -0.15], [0.432, 0.19], 5, 1.1, 0.02);
        halfLog(b, TRUNK.mid, CUT, (x) => { b.use(TRUNK.high, { vary: 0.06, snow: 0.3 }).move(x, 0, 0, () => b.lathe([[0.058, -0.1], [0.05, 0.02], [0.052, 0.12]], 8, { smooth: false, rough: 0.05 })); });
      });
    },
    // Le mât n'est plus peint : c'est un tronc.
    trade: (b) => recast(b, swapped({ [PATINA]: TRUNK.high }), () => plain.trade(b)),
    decor: (b) => {
      plain.decor(b);
      // Un jeune chêne, derrière l'étal de gauche.
      tree(b, -0.615, -0.235, 0.74, 0.165, { trunk: 0.032, count: 34, reach: 0.82, roots: 3 });
    },
  };
};

/** Médiéval : la halle de bois debout, ouverte en bas, qui monte en trois toits d'écailles jusqu'aux dragons. */
const market3: Change = (plain) => {
  const [z0, floor, w, d] = [-0.36, 0.062, 0.82, 0.42];
  const top = slopes(0.68, 0.47, 0.71, 1.1, 0.05, 0.035);
  const low = pans(0.94, 0.7, 0.375, 0.53, 0.02, 0.6, 0.36);
  const mid = pans(0.8, 0.55, 0.595, 0.725, 0.018, 0.46, 0.24);
  const porch3 = slopes(0.28, 0.44, 0.43, 0.7, 0.02);
  const cols = [-0.385, -0.145, 0.145, 0.385];
  return {
    base: (b) => {
      glade(b, bazaar, { ferns: [0.42], soil: '#83603f', moss: 3, litter: 5 });
      b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.4 }).move(0, 0, z0, () => loft(b, oblong(w + 0.08, d + 0.06, 0.03), [[0, -0.3], [0, 0.035], [-0.01, 0.04]]));
      b.move(0, 0, z0, () => deck(b, -0.435, 0.435, -0.22, 0.22, floor, 6, STAVE, 0.02));
      rounds(b, [[0.0, -0.05, 0.075], [0.08, 0.12, 0.065], [-0.05, 0.28, 0.065]]);
    },
    walls: (b) => b.move(0, 0, z0, () => {
      // Des colonnes ventrues, tournées dans un seul fût.
      for (const x of cols) for (const s of [-1, 1]) b.use(STAVE[1], { vary: 0.04, snow: 0.2 }).move(x, 0, s * 0.18, () => b.lathe([[0.03, floor], [0.038, floor + 0.07], [0.021, floor + 0.15], [0.042, 0.4]], 7));
      b.use(TAR[1], { vary: 0.04, snow: 0.3 });
      for (const s of [-1, 1]) { b.move(0, 0.385, s * 0.18, () => b.box(w + 0.02, 0.042, 0.05, { bevel: 0 })); b.move(s * 0.385, 0.385, 0, () => b.box(0.05, 0.042, 0.34, { bevel: 0 })); }
      // Le fond, fermé à mi-hauteur.
      b.move(0, 0, -0.18, () => { staves(b, 0.76, floor, () => 0.27, 8, STAVE, false); b.turn(Math.PI, () => staves(b, 0.76, floor, () => 0.27, 10, STAVE)); b.use(TAR[1], { vary: 0.04, snow: 0.3 }).move(0, 0.262, 0, () => b.box(0.78, 0.022, 0.04, { bevel: 0 })); });
      // Deux étages de grenier, chacun en retrait de l'autre.
      walls(b, 0.68, 0.34, (len, side) => { staves(b, len, 0.49, () => 0.64, side % 2 ? 4 : 8, STAVE, side === 0); if (!side) for (const x of [-0.24, 0.24]) b.move(x, 0.525, 0.008, () => sash(b, 0.085, 0.066, { frame: TAR[2], lit: x * (side - 1) < 0, bars: [1, 0], edge: 0.012 })); });
      walls(b, 0.54, 0.23, (len, side) => {
        staves(b, len, 0.68, side % 2 ? (x) => Math.max(0.75, 1.05 - (Math.abs(x) / 0.235) * 0.36) : () => 0.77, side % 2 ? 4 : 7, STAVE, side % 2 > 0);
        if (side % 2) b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.83, 0.006, () => plate(b, disc(0.04, 0, 10), 0.012));
        else if (!side) for (const x of [-0.13, 0, 0.13]) b.move(x, 0.722, 0.006, () => sash(b, 0.05, 0.04, { frame: TAR[2], lit: x === 0, bars: [0, 0], edge: 0.01 }));
      });
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => {
        low.forEach((s, k) => scales(b, s, { rows: 2, wide: 0.15, paint: shingled(b, TAR, { rows: 2, moss: 0.45, seed: k + 0.4 }) }));
        mid.forEach((s, k) => scales(b, s, { rows: 1, wide: 0.12, paint: shingled(b, TAR, { rows: 2, moss: 0.4, seed: k * 1.7 + 0.9 }) }));
        // Un seul rang peint : la forêt garde le reste.
        top.forEach((s, k) => scales(b, s, { rows: 4, wide: 0.118, paint: (row, i, n) => (row === 1 ? (i % 2 ? cream(b, 0) : team(b, 0)) : shingled(b, TAR, { rows: 4, moss: 0.34, seed: k * 2 + 1.6 })(row, i, n)) }));
        for (const four of [low, mid]) for (const s of four) b.use(TAR[1], { vary: 0.04, snow: 0.6 }).tube([over(s, 0, -0.04, 0.02), over(s, 0, 1, 0.02)], [0.018, 0.013], 4);
        for (const u of [0, 1]) verge(b, top, u, 0.017, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        b.use(TAR[1], { vary: 0.05, snow: 0.7 }).tube([[-0.35, 1.125, 0], [0, 1.1, 0], [0.35, 1.125, 0]], 0.018, 5);
        for (const s of [-1, 1]) b.move(s * 0.35, 1.135, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => dragon(b, 0.82)));
      });
      // Le porche où l'on pèse : un pignon raide, son dragon.
      b.move(0, 0, 0.012, () => staves(b, 0.36, 0.44, (x) => 0.69 - (Math.abs(x) / 0.2) * 0.25, 6, STAVE, false));
      b.move(0, 0, -0.085, () => b.turn(Math.PI / 2, () => {
        porch3.forEach((s, k) => scales(b, s, { rows: 3, wide: 0.1, paint: (row, i, n) => (row === 1 ? team(b, 0) : shingled(b, TAR, { rows: 3, moss: 0.3, seed: k + 2.2 })(row, i, n)) }));
        verge(b, porch3, 0, 0.015, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        b.use(TAR[1], { vary: 0.04, snow: 0.7 }).tube([[-0.17, 0.72, 0], [0.1, 0.705, 0]], 0.016, 5);
        b.move(-0.165, 0.73, 0, () => b.turn(Math.PI, () => dragon(b, 0.55)));
      }));
      // Les étals ont un toit raide, rayé des deux côtés.
      stalls(b, () => {
        legs(0.43, 0.43, (x, z, y) => pole(b, [x, -0.22, z], [x, y, z], 0.017, TAR[1], { around: 5, tip: 'none' }));
        b.move(0, 0, 0.02, () => { awning(b, 0.46, [0.645, 0], [0.432, 0.17], 5, 1.1, 0.02); b.turn(Math.PI, () => awning(b, 0.46, [0.645, 0], [0.432, 0.175], 5, 1.1, 0.02)); });
        b.use(TAR[1], { vary: 0.04, snow: 0.6 }).tube([[-0.29, 0.665, 0.02], [0, 0.65, 0.02], [0.29, 0.665, 0.02]], 0.015, 5);
        halfLog(b, TAR[0], '#c99a62', (x) => { b.use(STAVE[2], { vary: 0.05, snow: 0.2 }).move(x, -0.1, 0, () => b.box(0.045, 0.22, 0.15, { bevel: 0 })); });
      });
    },
    // Le pignon peint devient du bois ; la gerbe, un fagot d'osier vert.
    trade: (b) => recast(b, swapped({ [PLASTER]: STAVE[0], '#7a5034': TAR[1], '#dcae56': '#79a04a' }), () => plain.trade(b)),
    decor: (b) => {
      plain.decor(b);
      pine(b, -0.635, -0.27, 0.16, 0.92, 0.13, 3, 0.03);
    },
  };
};

/** Industriel : trois nefs de planches miel, la dentelle à tous les bords, un soleil découpé dans le grand pignon de verre. */
const market4: Change = (plain) => {
  const [zf, zb, floor] = [-0.115, -0.585, 0.09];
  const [half, eave, peak, zc] = [0.262, 0.575, 0.875, -0.335];
  const nave = slopes(0.61, half * 2, eave, peak, 0.004);
  const aisle: Spot[] = [
    (u, v) => [lerp(0.485, 0.205, v), lerp(0.405, 0.575, v), lerp(zf + 0.055, zb - 0.05, u)],
    (u, v) => [-lerp(0.485, 0.205, v), lerp(0.405, 0.575, v), lerp(zb - 0.05, zf + 0.055, u)],
  ];
  const pitch = (y: number): number => half * clamp((peak - 0.02 - y) / (peak - eave), 0, 1);
  const outline = (y: number): number => (y < 0.405 ? 0.43 : y < 0.57 ? lerp(0.43, 0.21, (y - 0.405) / 0.165) : Math.min(0.21, pitch(y)));
  const PLANKS = ['#c99a62', '#b98a55', '#d3a76e'] as const;
  return {
    base: (b) => {
      glade(b, bazaar, { ferns: [0.27, 0.44, 0.58, 0.75], caps: [0.5], soil: '#a27d50', moss: 5, litter: 5 });
      deck(b, -0.455, 0.455, zb - 0.02, zf + 0.055, floor, 8, PLANKS);
      b.use('#6f4d30', { vary: 0.03, snow: 0.2 }); for (const s of [-1, 1]) b.move(s * 0.435, -0.3, -0.32, () => b.box(0.03, 0.36, 0.5, { bevel: 0 }));
      // Le nez du quai et ses deux marches, puis le chemin de planches.
      for (let k = 0; k < 12; k++) if (Math.abs(k - 5.5) > 2) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02, snow: 0.4 }).move((k - 5.5) * 0.076, 0.03, zf + 0.063, () => b.box(0.076, 0.045, 0.02, { bevel: 0 }));
      b.use(PLANKS[1], { vary: 0.03, snow: 0.6 });
      b.move(0, -0.1, -0.055, () => b.box(0.3, 0.162, 0.07, { bevel: 0 }));
      b.move(0, -0.1, 0.008, () => b.box(0.34, 0.135, 0.07, { bevel: 0 }));
      for (let k = 0; k < 6; k++) { wood(b, PLANKS, 0.8); b.move((b.random() - 0.5) * 0.03, 0.014, 0.11 + k * 0.085, () => b.box(0.34, 0.018, 0.072, { bevel: 0 })); }
    },
    walls: (b) => {
      // Le fond, à clin jusqu'au faîte, la porte des livraisons dedans.
      b.move(0, 0, zb, () => {
        b.use('#a87a45', { vary: 0.03, snow: 0 }).face([[-0.43, floor, 0.004], [0.43, floor, 0.004], [0.43, 0.405, 0.004], [0.21, 0.57, 0.004], [0.21, 0.63, 0.004], [0, peak - 0.03, 0.004], [-0.21, 0.63, 0.004], [-0.21, 0.57, 0.004], [-0.43, 0.405, 0.004]]);
        b.turn(Math.PI, () => {
          lap(b, floor, peak - 0.03, 15, outline, '#dcae6b');
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) timber(b, s * 0.418, floor, s * 0.418, 0.405, 0.026, 0.017);
          for (const s of [-1, 1]) b.move(s * 0.29, 0.18, 0.012, () => sash(b, 0.1, 0.17, { frame: LACE, lit: s > 0, bars: [1, 1] }));
          b.use(LACE, { vary: 0.02, snow: 0.3 }).move(0, 0, 0.008, () => plate(b, box(0.27, 0.32, 0, floor), 0.014));
          b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 }).face(box(0.225, 0.295, 0, floor).map(([x, y]): Vec3 => [x, y, 0.0225]));
          b.use(LACE, { vary: 0.02, snow: 0.2 });
          for (const s of [-1, 1]) { strip(b, s * 0.112, floor + 0.01, 0, floor + 0.285, 0.016, 0.0245); strip(b, s * 0.006, floor, s * 0.006, floor + 0.29, 0.008, 0.026); }
          b.move(0, 0.6, 0.012, () => { b.use(LACE, { vary: 0.02, snow: 0.3 }); plate(b, disc(0.075, 0, 14), 0.012); b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).face(disc(0.056, 0, 14).map(([x, y]): Vec3 => [x, y + 0.019, 0.014])); });
        });
      });
      for (const s of [-1, 1]) b.move(s * 0.43, 0, (zf + zb) / 2, () => b.turn((s * Math.PI) / 2, () => {
        lap(b, floor, 0.415, 7, () => 0.235);
        b.turn(Math.PI, () => b.use('#a87a45', { vary: 0.03, snow: 0 }).face([[-0.235, floor, 0.004], [0.235, floor, 0.004], [0.235, 0.415, 0.004], [-0.235, 0.415, 0.004]]));
        for (const x of [-0.11, 0.11]) b.move(x, 0.18, 0.012, () => sash(b, 0.1, 0.17, { frame: LACE, lit: x * s > 0, bars: [1, 1] }));
      }));
      // Devant, des colonnes tournées, des arcs de dentelle, et le soleil de verre du grand pignon.
      for (const x of [-0.425, -0.21, 0.21, 0.425]) { const h = Math.abs(x) > 0.3 ? 0.42 : eave; b.use(LACE, { vary: 0.02, snow: 0.3 }).move(x, 0, zf, () => b.lathe([[0.028, floor], [0.028, floor + 0.07], [0.014, floor + 0.09], [0.021, floor + 0.24], [0.014, h - 0.05], [0.028, h]], 7)); }
      b.use(LACE, { vary: 0.02, snow: 0.3 });
      b.move(0, eave - 0.02, zf, () => b.box(0.48, 0.036, 0.04, { bevel: 0 }));
      for (const s of [-1, 1]) bar(b, [s * 0.44, 0.425, zf], [s * 0.2, 0.56, zf], 0.026, 0.03);
      lace(b, [-0.2, eave - 0.03, zf + 0.012], [0.2, eave - 0.03, zf + 0.012], 6, 0.075);
      lace(b, [-0.43, 0.415, zf + 0.016], [-0.21, 0.54, zf + 0.016], 3, 0.06); lace(b, [0.21, 0.54, zf + 0.016], [0.43, 0.415, zf + 0.016], 3, 0.06);
      b.move(0, 0, zf + 0.004, () => {
        gable(b, eave, peak - 0.03, pitch, [0.665], 4, { lit: (r, k) => r === 0 && (k === 1 || k === 2), bar: () => b.use(LACE, { vary: 0.02, snow: 0.2 }), pane: GLASS });
        b.move(0, peak - 0.02, 0.012, () => sunburst(b, half, peak - eave - 0.02));
      });
    },
    roof: (b) => {
      const green = (rows: number, seed: number) => shingled(b, GREEN, { rows, moss: 0.28, seed });
      aisle.forEach((s, k) => tiles(b, s, { rows: 3, wide: 0.09, thick: 0.014, under: '#2f4234', paint: (row, i, n) => (row === 1 ? (i % 2 ? cream(b, 0) : team(b, 0)) : green(3, k * 1.7 + 0.4)(row, i, n)) }));
      b.move(0, 0, zc, () => b.turn(Math.PI / 2, () => {
        nave.forEach((s, k) => tiles(b, s, { rows: 5, wide: 0.088, thick: 0.014, under: '#2f4234', paint: (row, i, n) => { if (row === 2) team(b, 0); else if (row === 3 || row === 1) cream(b, 0); else green(5, k * 2.1 + 1.2)(row, i, n); } }));
        coping(b, (f) => { const p = nave[0](f, 1); return [p[0], p[1] + 0.006, 0]; }, 6, 0.018, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
      }));
      for (const [z, turn] of [[zc + 0.309, 0], [zc - 0.309, Math.PI]] as const) b.move(0, 0, z, () => b.turn(turn, () => {
        lace(b, [-half - 0.01, eave - 0.012, 0], [0, peak + 0.012, 0], 6, 0.05); lace(b, [0, peak + 0.012, 0], [half + 0.01, eave - 0.012, 0], 6, 0.05);
      }));
      for (const s of [-1, 1]) if (s > 0) lace(b, [0.487, 0.41, zf + 0.055], [0.487, 0.41, zb - 0.05], 6, 0.045); else lace(b, [-0.487, 0.41, zb - 0.05], [-0.487, 0.41, zf + 0.055], 6, 0.045);
      stalls(b, () => {
        legs(0.42, 0.6, (x, z, y) => { b.use(LACE, { vary: 0.02, snow: 0.3 }).move(x, 0, z, () => b.lathe([[0.023, -0.2], [0.023, 0.07], [0.011, 0.09], [0.017, y * 0.6], [0.014, y]], 6)); b.move(x, y + 0.012, z, () => b.ball(0.02, 0.024, 0.02, { detail: 0 })); });
        awning(b, 0.46, [0.612, -0.15], [0.432, 0.19], 5, 1.1, 0.02);
        // Le comptoir a sa jupe à clin et son plateau blanc.
        b.use(SIDING, { vary: 0.04, snow: 0.3 }).move(0, -0.1, 0, () => b.box(0.41, 0.262, 0.15, { bevel: 0 }));
        for (const a of [0, Math.PI]) b.turn(a, () => b.move(0, 0, 0.075, () => { lap(b, 0.02, 0.15, 3, () => 0.205, '#dcae6b'); lace(b, [-0.21, 0.155, 0.018], [0.21, 0.155, 0.018], 6, 0.045); }));
        b.use('#fbf3e2', { vary: 0.01, snow: 0.6 }).move(0, 0.16, 0, () => b.box(0.44, 0.022, 0.2, { bevel: 0 }));
      });
    },
    decor: plain.decor,
  };
};

/** Atomique : un toit plissé en trois A de séquoia, ouvert en éventail sur la place, le verre au fond, les globes sous les plis. */
const market5: Change = () => {
  const [floor, back] = [0.078, -0.6];
  /** Le pli `q`, de -1,5 à 1,5 : creux aux demis, crête aux entiers ; `v` va du bord de la place au fond. */
  const fold = (q: number, v: number, crest: boolean): Vec3 => [(q / 1.5) * lerp(0.62, 0.43, v), crest ? lerp(0.85, 0.63, v) : lerp(0.44, 0.35, v), lerp(0.05, -0.65, v) + (crest ? 0.07 * (1 - v) : 0)];
  const pleats = [-1, 0, 1].flatMap((k) => [1, -1].map((s): Spot => (u, v) => { const f = s > 0 ? u : 1 - u; return along(fold(k + s * 0.5, f, false), fold(k, f, true), v); }));
  return {
    base: (b) => {
      mossy(b, bazaar, '#c9b48c', 0.9);
      b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.5 }).move(0, 0, -0.415, () => loft(b, oblong(0.82, 0.41, 0.03), [[0, -0.3], [0, 0.045]]));
      b.move(0, 0, 0, () => deck(b, -0.415, 0.415, -0.62, -0.205, floor, 6, REDWOOD, 0.02));
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.01, snow: 0.4 }).move((k - 4) * 0.074, 0.028, -0.196, () => b.box(0.074, 0.044, 0.025, { bevel: 0 }));
      // De larges pas de séquoia mènent à la place : un tronc entier, débité en tranches.
      rounds(b, [[0.0, -0.05, 0.1], [0.07, 0.15, 0.09], [-0.04, 0.34, 0.095]], 0.026, '#c98a63', '#7a3f28');
      rounds(b, [[0.03, 0.53, 0.085]], 0.012, '#c98a63', '#7a3f28');
    },
    walls: (b) => {
      // Trois pignons de verre au fond, sur un soubassement de planches.
      for (const k of [-1, 0, 1]) b.move((k / 1.5) * 0.445, 0, back, () => {
        const half = (y: number): number => (y < 0.36 ? 0.147 : 0.147 * clamp((0.635 - y) / 0.275, 0, 1));
        for (const turn of [0, Math.PI]) b.turn(turn, () => b.move(0, 0, 0.012, () => {
          staves(b, 0.294, floor - 0.01, () => 0.26, 3, REDWOOD, false);
          gable(b, 0.26, 0.625, half, [0.4], 2, { lit: (r, i) => r === 0 && (i + k) % 2 === 0 });
        }));
      });
      for (const s of [-1, 1]) for (const [x, turn] of [[s * 0.415, (s * Math.PI) / 2], [s * 0.4, (-s * Math.PI) / 2]]) b.move(x, 0, -0.5, () => b.turn(turn, () => staves(b, 0.2, floor - 0.01, () => 0.36, 2, REDWOOD, false)));
      // Le libre-service : deux rayons de couleurs, un étal de champignons sous la vitre.
      const goods = ['#ffb93a', '#8fce4a', '#f6ead0', '#f07a3a', '#6fae5a', '#c96fae', '#ffd84a', '#b9683c'];
      for (let j = 0; j < 2; j++) {
        wood(b, REDWOOD, 0); b.move(0, floor + 0.05 + j * 0.115, back + 0.05, () => b.box(0.74, 0.014, 0.07, { bevel: 0 }));
        for (let k = 0; k < 10; k++) { const h = 0.05 + b.random() * 0.03; b.use(goods[(k * 3 + j * 5 + (k >> 2)) % goods.length], { glow: 1, vary: 0.03, snow: 0 }).move((k - 4.5) * 0.07, floor + 0.064 + j * 0.115, back + 0.055, () => b.box(0.046, h, 0.03, { bevel: 0 })); }
      }
      b.move(-0.05, 0, -0.39, () => {
        b.use('#7a3f28', { vary: 0.04, snow: 0 }).turn(Math.PI / 2, () => b.slab([[-0.07, 0.19], [-0.06, 0.1], [0.06, 0.1], [0.07, 0.19]], 0.42));
        b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, 0.19, 0, () => b.box(0.44, 0.014, 0.16, { bevel: 0 }));
        for (let k = 0; k < 5; k++) button(b, (k - 2) * 0.08, 0.203, 0.01 * (k % 2 ? 1 : -1), 0.032, FUNGI[k % 3]);
      });
    },
    roof: (b) => {
      pleats.forEach((s, k) => tiles(b, s, {
        rows: 4, wide: 0.115, thick: 0.016, under: '#8a5136',
        // Les deux premiers rangs vers la place sont peints, le reste est du cèdre qui verdit.
        paint: (row, i, n) => { const f = k % 2 ? n - 1 - i : i; if (f < 2) { if ((row + f) % 2) cream(b, 0); else team(b, 0); } else shingled(b, CEDAR, { rows: 4, moss: 0.42, seed: k * 1.3 + 0.7 })(row, i, n); },
      }));
      for (const k of [-1, 0, 1]) {
        const [p, q] = [fold(k, -0.02, true), fold(k, 1, true)];
        b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[p[0], p[1] + 0.018, p[2]], [q[0], q[1] + 0.018, q[2]]], 0.017, 5);
        for (const s of [-1, 1]) { const e = fold(k + s * 0.5, 0, false); b.use(SHELLAC, { vary: 0, snow: 0.6 }); bar(b, [e[0], e[1] - 0.004, e[2] + 0.006], [p[0], p[1] - 0.004, p[2]], 0.014, 0.03, [0, 0, 1]); }
        const g = fold(k, 0.14, true); b.use(SHELLAC, { vary: 0, snow: 0 }).tube([[g[0], g[1] - 0.03, g[2]], [g[0], g[1] - 0.16, g[2]]], 0.004, 3); globe(b, g[0], g[1] - 0.18, g[2], 0.034);
      }
      // Des poteaux en V, taillés dans des perches de séquoia.
      for (const s of [-1, 1]) {
        const foot: Vec3 = [s * 0.36, -0.05, -0.13];
        for (const q of [0.5, 1.5]) { const h = fold(s * q, 0.1, false); b.use(REDWOOD[1], { vary: 0.03, snow: 0.3 }).tube([foot, [h[0], h[1] - 0.012, h[2]]], [0.022, 0.015], 6); }
        b.use(FIELDSTONE[0], { vary: 0.04, snow: 0.4 }).move(foot[0], 0, foot[2], () => b.lathe([[0.055, -0.1], [0.05, 0.035], [0, 0.05]], 7, { smooth: false }));
      }
      stalls(b, () => {
        legs(0.38, 0.5, (x, z, y) => { b.use(REDWOOD[1], { vary: 0.03, snow: 0.3 }).tube([[x * 0.86, -0.22, z * 0.66], [x, y, z]], [0.011, 0.017], 6); b.use(MUSTARD, { vary: 0, snow: 0.4 }).move(x, y + 0.014, z, () => b.ball(0.023, 0.023, 0.023, { detail: 0 })); });
        awning(b, 0.46, [0.512, -0.15], [0.382, 0.19], 5, 1.1, 0.02);
        halfLog(b, '#7a3f28', '#c98a63', (x) => { b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }); for (const q of [-1, 1]) b.tube([[x * 1.15, -0.1, q * 0.07], [x, 0.12, q * 0.03]], 0.009, 5); });
      });
    },
    decor: (b) => {
      for (const s of [-1, 1]) flags(b, [s * 0.42, 0.84, 0.12], [s * 0.6, 0.39, s < 0 ? 0.36 : 0.345], 0.04, 6, SHELLAC);
      sequoia(b, -0.545, -0.36, 0.042, 0.66, 1.36, 0.145, 3);
      fern(b, -0.64, 0.36, 1, 0.02); fern(b, 0.6, -0.32, 1.1, 0.02); cap(b, 0.62, 0.02, -0.22, 1.2);
    },
  };
};

/** Le chapeau d'un champignon géant, rayé comme un auvent, plat au sommet s'il le faut ; dessous, ses lamelles luisent. Avec `skin`, seul le bord est rayé, et des pois luisent dessus. */
function parasol(b: Builder, r: number, y0: number, y1: number, n: number, flat = 0, light: string = AQUA, skin = ''): void {
  const dome = (u: number, v: number): Vec3 => { const a = v * Math.PI * 0.5; const q = flat + (r - flat) * Math.max(0, Math.cos(a)) ** 0.8; return [Math.sin(u * TAU) * q, y0 + (y1 - y0) * Math.max(0, Math.sin(a)) ** 0.9, Math.cos(u * TAU) * q]; };
  const rows = [0, 0.3, 0.62, 1];
  for (let i = 0; i < n; i++) for (let j = 1; j < 4; j++) {
    if (skin && j > 1) b.use(skin, { vary: 0.03, snow: 0.8 }); else if (i % 2) cream(b, 0); else team(b, 0);
    const quad = [dome(i / n, rows[j - 1]), dome((i + 1) / n, rows[j - 1]), dome((i + 1) / n, rows[j]), dome(i / n, rows[j])];
    b.face(j === 3 && !flat ? quad.slice(0, 3) : quad);
  }
  if (skin) for (let k = 0; k < 11; k++) { const [p, s] = [dome(k * 0.381, 0.4 + (k % 3) * 0.13), 0.03 - (k % 3) * 0.006]; b.use(k % 2 ? light : CREAM, { glow: k % 2 ? 3 : 0, vary: 0, snow: 0.3 }).move(p[0], p[1], p[2], () => b.ball(s, s * 0.45, s, { detail: 0 })); }
  if (flat) b.use('#8fb04f', { vary: 0.03, snow: 0.9 }).lathe([[flat * 1.02, y1 - 0.002], [flat * 0.8, y1 + 0.012], [0, y1 + 0.014]], 12);
  for (let i = 0; i < n * 2; i++) {
    const at = (u: number, q: number, y: number): Vec3 => [Math.sin(u * TAU) * q, y, Math.cos(u * TAU) * q];
    const [p, q] = [i / (n * 2), (i + 1) / (n * 2)];
    if (i % 2) b.use(light, { glow: 3, snow: 0, vary: 0 }); else b.use('#f1e2c4', { snow: 0, vary: 0.02 });
    b.face([at(q, r * 0.95, y0 - 0.012), at(p, r * 0.95, y0 - 0.012), at(p, r * 0.16, y0 + 0.02), at(q, r * 0.16, y0 + 0.02)]);
  }
  b.use('#e6cf9f', { vary: 0.02, snow: 0.6 }).lathe([[r * 0.94, y0 - 0.014], [r * 1.025, y0 + 0.002], [r * 0.99, y0 + 0.03]], n);
}

/** Stellaire : trois champignons géants que l'on a laissés pousser ; le plus grand porte le jardin et le fléau. */
const market6: Change = (plain) => {
  const z0 = -0.355;
  const [u0, u1] = [0.23, 0.77];
  const at = (u: number, r: number, y: number): Vec3 => [Math.sin(u * TAU) * r, y, z0 + Math.cos(u * TAU) * r];
  return {
    base: (b) => {
      mossy(b, bazaar);
      // Le sol de la halle est la coupe d'un arbre immense ; la piste, celle d'un plus petit, ses cernes allumés.
      b.move(0, 0, z0, () => {
        b.use(ALIVE[1], { vary: 0.05, snow: 0.3 }).lathe([[0.4, -0.3], [0.395, 0.045], [0.375, 0.066]], 24, { smooth: false, rough: 0.02 });
        b.use('#dcb07a', { vary: 0.02, snow: 0.2 }).lathe([[0.378, 0.065], [0, 0.069]], 24);
        for (const r of [0.31, 0.21]) b.use('#b98650', { vary: 0, snow: 0.1 }).lathe([[r, 0.0675], [r - 0.012, 0.0695]], 24);
      });
      b.move(0, 0, 0.4, () => {
        b.use(ALIVE[1], { vary: 0.05, snow: 0.3 }).lathe([[0.25, 0.012], [0.242, 0.042], [0.226, 0.046]], 22);
        for (let k = 0; k < 22; k++) { const p = (u: number, r: number): Vec3 => [Math.sin((u / 22) * TAU) * r, 0.046, Math.cos((u / 22) * TAU) * r]; if (k % 2) b.use('#e8c795', { vary: 0.02, snow: 0.6 }); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.7 }); b.face([p(k, 0.227), p(k + 1, 0.227), p(k + 1, 0.172), p(k, 0.172)]); }
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.173, 0.046], [0.158, 0.0475]], 22);
        b.use('#e8c795', { vary: 0.02, snow: 0.5 }).lathe([[0.159, 0.0465], [0, 0.0475]], 22);
        for (const r of [0.125, 0.085]) b.use('#c99a62', { vary: 0, snow: 0.4 }).lathe([[r, 0.048], [r - 0.009, 0.0485]], 18);
        b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).lathe([[0.042, 0.048], [0, 0.0495]], 12);
      });
    },
    walls: (b) => {
      // Le fond : des pousses vivantes tressées en clôture, une étagère de lumière au dedans.
      const n = 15;
      for (let k = 0; k <= n; k += 1) { const u = lerp(u0, u1, k / n); if (k % 2 === 0) b.use(ALIVE[2], { vary: 0.05, snow: 0.3 }).tube([at(u, 0.352, 0.02), at(u, 0.355, 0.36)], [0.016, 0.011], 5); }
      for (let j = 0; j < 5; j++) b.use(ALIVE[j % 3], { vary: 0.05, snow: 0.3 }).tube(Array.from({ length: n + 1 }, (_, k) => at(lerp(u0, u1, k / n), 0.352 + ((k + j) % 2 ? 0.016 : -0.012), 0.1 + j * 0.056)), 0.021, 4);
      for (let k = 0; k < n; k++) {
        const [p, q] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)];
        b.use('#7b5738', { vary: 0.03, snow: 0 }).face([at(q, 0.326, 0.062), at(p, 0.326, 0.062), at(p, 0.326, 0.35), at(q, 0.326, 0.35)]).face([at(p, 0.33, 0.062), at(q, 0.33, 0.062), at(q, 0.33, 0.35), at(p, 0.33, 0.35)]);
        b.use(AMBER, { glow: 2, vary: 0, snow: 0 }).face([at(q, 0.262, 0.203), at(p, 0.262, 0.203), at(p, 0.262, 0.211), at(q, 0.262, 0.211)]);
        b.use('#dcb07a', { vary: 0.03, snow: 0 }).face([at(p, 0.262, 0.222), at(p, 0.327, 0.222), at(q, 0.327, 0.222), at(q, 0.262, 0.222)]).face([at(q, 0.262, 0.211), at(p, 0.262, 0.211), at(p, 0.262, 0.222), at(q, 0.262, 0.222)]);
      }
      // Cinq troncs montent du bord, se penchent et portent le grand chapeau.
      [0.15, 0.31, 0.5, 0.69, 0.85].forEach((u, k) => { const w = u + (k % 2 ? 0.04 : -0.04); b.use(ALIVE[k % 3], { vary: 0.05, snow: 0.3 }).tube([at(u, 0.385, -0.1), at(u, 0.35, 0.12), at((u + w) / 2, 0.33, 0.34), at(w, 0.2, 0.5), at(w, 0.09, 0.57)], [0.044, 0.031, 0.025, 0.021, 0.022], 6); });
      for (const [u, y] of [[0.36, 0.2], [0.44, 0.29], [0.6, 0.23]]) { const p = at(u, 0.385, y); shelf(b, p[0], p[1], p[2], 0.05, '#f1dcb4', 3); }
    },
    roof: (b) => {
      b.move(0, 0, z0, () => b.turn(TAU / 36, () => parasol(b, 0.41, 0.5, 0.685, 18, 0.115, AQUA, '#c98a5e')));
      stalls(b, () => {
        b.turn(TAU / 28, () => parasol(b, 0.262, 0.405, 0.555, 14, 0, AMBER));
        b.use('#efe2c8', { vary: 0.02, snow: 0.2 }).tube([[0, -0.12, -0.15], [0, 0.12, -0.165], [0, 0.31, -0.09], [0, 0.44, 0]], [0.04, 0.026, 0.022, 0.03], 7);
        halfLog(b, ALIVE[1], '#e6c08c', (x) => { b.use(ALIVE[0], { vary: 0.05, snow: 0.2 }).tube([[x * 1.2, -0.1, 0], [x, 0.13, 0]], [0.05, 0.034], 6); });
      });
    },
    trade: plain.trade,
    decor: (b) => {
      // Des gouttes de lumière tendues du grand chapeau aux petits ; dans la mousse, ce qui pousse sans qu'on le demande.
      for (const s of [-1, 1]) {
        const [p, q]: Vec3[] = [[s * 0.21, 0.54, 0.0], [s * 0.36, 0.5, 0.17]];
        for (let k = 0; k < 3; k++) { const m = along(p, q, (k + 0.5) / 3); b.use(k % 2 ? AMBER : AQUA, { glow: 2, vary: 0, snow: 0 }).move(m[0], m[1] - 0.05, m[2], () => b.ball(0.015, 0.02, 0.015, { detail: 0 })); }
        b.use(ALIVE[2], { vary: 0, snow: 0 }).tube([p, along(p, [q[0], q[1] - 0.07, q[2]], 0.5), q], 0.005, 3);
      }
      glowcap(b, -0.6, 0.02, -0.26, 0.085, 0.24, { around: 10, dots: 3 }); glowcap(b, -0.52, 0.02, -0.4, 0.055, 0.14, { light: LILAC, around: 9, dots: 3 });
      glowcap(b, 0.6, 0.02, -0.28, 0.07, 0.17, { light: LILAC, around: 10, dots: 3 });
    },
  };
};

// =========================================================== les savoirs

/** Le pied de la maison du savoir. */
const schoolyard = (a: number): number => 0.72 + 0.016 * Math.sin(a * 3 + 0.9);
/** La pierre des heures est ici une souche : ses cernes comptent les hivers, un soleil gravé compte les heures. */
function annals(b: Builder, r: number, h: number, o: { rind?: string; cut?: string; ink: string; glow?: 0 | 1 | 3; foot?: number; style?: () => void }): void {
  const { rind = '#6f4d33', cut = CUT, ink, glow = 0, foot = -0.2, style } = o;
  b.use(rind, { vary: 0.06, snow: 0.4 }).lathe([[r * 1.3, foot], [r * 1.18, h * 0.2], [r * 1.05, h * 0.55], [r, h]], 15, { smooth: false, rough: 0.045 });
  for (let k = 0; k < 4; k++) b.use(k % 2 ? mix(cut, '#9a6a3a', 0.45) : cut, { vary: 0.02, snow: 0.6 }).lathe([[r * (0.985 - k * 0.246), h + k * 0.0012], [Math.max(0, r * (0.739 - k * 0.246)), h + 0.0012 + k * 0.0012]], 16);
  b.use(ink, { glow, vary: 0.02, snow: 0.1 });
  const y = h + 0.008;
  b.lathe([[r * 0.86, y], [r * 0.78, y]], 18).lathe([[r * 0.3, y], [0, y]], 10);
  for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.face([[r * 0.095, y, r * 0.4], [-r * 0.095, y, r * 0.4], [0, y, r * 0.72]]));
  if (style) { style(); b.tube([[0, h - 0.01, 0], [0, h + r * 0.62, -r * 0.12]], [r * 0.055, r * 0.012], 5); }
}
/** Un rang de livres sur une planche, le dos vers +z, de -w/2 à w/2. */
function books(b: Builder, w: number, n: number, h: number, seed = 0): void {
  for (let k = 0; k < n; k++) b.use(['#b5482f', '#e0b45c', '#3f6f9a', '#5b7f46', CREAM, '#8f5f9a'][(k * 5 + seed) % 6], { vary: 0.05, snow: 0 }).move(((k + 0.5) / n - 0.5) * w, 0, 0, () => b.box((w / n) * 0.86, h * (0.78 + ((k * 3 + seed) % 4) * 0.07), 0.045, { bevel: 0 }));
}
/** Une lunette de laiton le long de y, le pied à l'origine, un manchon à la couleur du joueur. */
function spyglass(b: Builder, l: number, r: number, metal: () => void): void {
  metal();
  b.lathe([[r * 0.6, -l * 0.12], [r * 0.6, l * 0.3], [r * 0.8, l * 0.32], [r * 0.8, l * 0.36]], 11);
  team(b, 0);
  b.lathe([[r * 0.78, l * 0.36], [r * 0.78, l * 0.62]], 11);
  metal();
  b.lathe([[r * 0.9, l * 0.62], [r, l * 0.64], [r, l * 0.9], [r * 1.22, l * 0.92], [r * 1.22, l], [r * 0.98, l]], 11);
  b.use('#bfe6f2', { glow: 1, vary: 0, snow: 0 }).lathe([[r, l * 0.965], [0, l * 0.985]], 11);
}

/** Bronze : la longue maison des scribes, à cinq pans de poutres croisées ; les trois arbres de la première école ont grandi au travers. */
const lore2: Change = (plain) => {
  const n = 5;
  const us = Array.from({ length: n + 1 }, (_, k) => lerp(0.15, 0.85, k / n));
  const at = (k: number, r: number, y: number): Vec3 => spot(us[k], r, y * (1 - 0.1 * Math.cos(us[k] * TAU)));
  const wing = (k: number): Spot[] => [
    (u, v) => along(along(at(k, 0.72, 0.4), at(k + 1, 0.72, 0.4), u), along(at(k, 0.545, 0.73), at(k + 1, 0.545, 0.73), u), v),
    (u, v) => along(along(at(k + 1, 0.375, 0.45), at(k, 0.375, 0.45), u), along(at(k + 1, 0.545, 0.73), at(k, 0.545, 0.73), u), v),
  ];
  const top = (r: number): number => (r < 0.545 ? lerp(0.45, 0.73, (r - 0.375) / 0.17) : lerp(0.73, 0.4, (r - 0.545) / 0.175)) - 0.035;
  return {
    base: (b) => {
      glade(b, schoolyard, { ferns: [0.57], caps: [0.09], moss: 3, litter: 6 });
      annals(b, 0.165, 0.11, { ink: '#a8431f', style: () => b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.1 }) });
    },
    walls: (b) => {
      for (let k = 0; k < n; k++) {
        // Le mur du dehors : des poutres d'un angle à l'autre, qui se croisent.
        for (let j = 0; j < 4; j++) {
          const y = 0.08 + j * 0.092 + (k % 2) * 0.046;
          const [p, q] = [at(k, 0.665, y), at(k + 1, 0.665, y)];
          balk(b, along(p, q, -0.09), along(p, q, 1.09), 0.05, 0.082);
        }
        // Dedans, les rouleaux sur leur planche.
        if (k && k < n - 1) for (const y of [0.13, 0.25]) {
          const [p, q] = [at(k, 0.6, y), at(k + 1, 0.6, y)];
          balk(b, along(p, q, 0.06), along(p, q, 0.94), 0.09, 0.016, STAVE, false);
          for (let i = 0; i < 4; i++) { const m = along(p, q, 0.2 + i * 0.2); b.move(m[0], m[1] + 0.034, m[2], () => b.turn(lerp(us[k], us[k + 1], 0.5) * TAU, () => b.pitch(Math.PI / 2, () => { b.use('#f1e2bd', { vary: 0.03, snow: 0 }).lathe([[0, -0.05], [0.028, -0.05], [0.028, 0.045]], 7); if (i % 2) team(b, 0); else b.use('#e0a24c', { glow: 1, snow: 0 }); b.lathe([[0.031, -0.03], [0.031, 0.0]], 7); }))); }
        }
      }
      // Du côté de la cour, des fourches de troncs portent la sablière.
      for (let k = 0; k <= n; k++) { const p = at(k, 0.425, 0.44); forked(b, p[0], p[2], p[1], 0.024, k === 1 || k === n - 1); }
      for (let k = 0; k < n; k++) balk(b, along(at(k, 0.425, 0.455), at(k + 1, 0.425, 0.455), -0.04), along(at(k, 0.425, 0.455), at(k + 1, 0.425, 0.455), 1.04), 0.045, 0.045, HEWN, false);
      // Les deux bouts : des planches debout, un soleil de bronze.
      for (const k of [0, n]) {
        const rs = [0.42, 0.48, 0.545, 0.605, 0.665];
        const side = k ? 1 : -1;
        const out = spot(us[k] + side * 0.25, 1, 0);
        for (let j = 1; j < rs.length; j++) {
          const line = [at(k, rs[j - 1], 0.04), at(k, rs[j], 0.04), at(k, rs[j], top(rs[j])), at(k, rs[j - 1], top(rs[j - 1]))].map((p): Vec3 => [p[0] + out[0] * 0.012, p[1], p[2] + out[2] * 0.012]);
          wood(b, STAVE, 0.2); b.face(k ? line : [...line].reverse());
          b.use('#5d3f28', { vary: 0.03, snow: 0 }).face((k ? [...line].reverse() : line).map(([x, y, z]): Vec3 => [x - out[0] * 0.014, y, z - out[2] * 0.014]));
        }
        const m = at(k, 0.545, 0.4);
        b.move(m[0] + out[0] * 0.015, m[1], m[2] + out[2] * 0.015, () => b.turn(Math.atan2(out[0], out[2]), () => {
          b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }); plate(b, round(0.05, 14).map(([x, y]): Flat => [-x, y]), 0.014);
          for (let q = 0; q < 8; q++) b.roll((q * TAU) / 8, () => b.face([[-0.013, 0.056, 0.008], [0.013, 0.056, 0.008], [0, 0.088, 0.008]]));
          b.use(DARK, { snow: 0, vary: 0 }).face(arch(0.12, 0.23).map(([x, y]): Vec3 => [x, y - 0.355, 0.004]));
        }));
      }
    },
    roof: (b) => {
      for (let k = 0; k < n; k++) {
        const roof = wing(k);
        roof.forEach((s, q) => tiles(b, s, { rows: q ? 2 : 3, wide: 0.13, thick: 0.028, under: '#3b2818', paint: shingled(b, BARKED, { rows: 3, moss: 0.42, seed: k * 1.3 + q * 0.7 }) }));
        if (k % 2 === 0) strap(b, roof, 0.5, k === 2 ? 0.34 : 0.4, 0.12, 0.045);
        const [p, q] = [at(k, 0.545, 0.755), at(k + 1, 0.545, 0.755)];
        mossRidge(b, along(p, q, -0.03), along(p, q, 1.03), 0.026, 1);
      }
      for (const k of [0, n]) {
        const [p, q] = [at(k, 0.545, 0.785), at(k ? k - 1 : 1, 0.545, 0.785)];
        b.move(p[0], p[1], p[2], () => b.turn(Math.atan2(-(p[2] - q[2]), p[0] - q[0]), () => stag(b, 0.6)));
      }
    },
    // Les montants du ciel ne sont plus peints : deux perches de chêne, sur un billot.
    trade: (b) => recast(b, swapped({ [PATINA]: TRUNK.high, '#b5aa9b': '#80583a' }), () => plain.trade(b)),
    decor: (b) => {
      plain.decor(b);
      const reach = 0.79;
      for (const [u, h, r] of [[0.335, 0.86, 0.17], [0.55, 0.98, 0.19], [0.685, 0.8, 0.16]]) { const [x, z] = at3(u, 0.55); tree(b, x, z, h, r, { trunk: 0.042, count: 26, reach, roots: 0 }); }
    },
  };
};

/** Médiéval : une église de bois debout, trois toits d'écailles l'un sur l'autre, ses dragons, et deux galeries de livres. */
const lore3: Change = (plain) => {
  const [z0, w1, d1, w2, d2] = [-0.3, 0.52, 0.56, 0.36, 0.42];
  const [low, mid, eave, peak] = [0.3, 0.42, 0.56, 0.92];
  const nave = slopes(d2 + 0.16, w2 + 0.2, eave - 0.03, peak, 0.05, 0.035);
  const skirt = pans(w1 + 0.17, w2 - 0.01, low - 0.05, mid + 0.02, 0.022, d1 + 0.17, d2 - 0.01);
  const turret = pans(0.33, 0.16, 0.9, 1.0, 0.014);
  const porch3 = slopes(0.22, 0.4, 0.34, 0.63, 0.025);
  const spans = [[0.165, 0.345], [0.655, 0.835]] as const;
  return {
    base: (b) => {
      glade(b, schoolyard, { ferns: [0.42], soil: '#83603f', moss: 3, litter: 6 });
      b.use(FIELDSTONE[1], { vary: 0.03, snow: 0.4 }).move(0, 0, z0, () => loft(b, oblong(w1 + 0.03, d1 + 0.03, 0.02), [[0.01, -0.3], [0.01, 0.045], [0, 0.055]]));
      rounds(b, [[-0.05, 0.155, 0.055], [0.09, 0.62, 0.055], [-0.07, 0.62, 0.065]]);
      b.move(0, 0, 0.38, () => annals(b, 0.14, 0.12, { rind: TAR[0], cut: '#d3a468', ink: '#3f6f9a', style: () => b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.1 }) }));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        walls(b, w1, d1, (len, side) => {
          staves(b, len, 0.05, () => low, side ? 6 : 5);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -len / 2, 0.075, len / 2, 0.075, 0.034, 0.018);
          for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.014), 0.05, s * (len / 2 - 0.014), low, 0.034, 0.02);
          if (side) for (const x of [-0.12, 0.12]) b.move(x, 0.12, 0.008, () => sash(b, 0.065, 0.12, { frame: TAR[2], round: true, lit: x > 0, bars: [0, 0], edge: 0.014 }));
        });
        walls(b, w2, d2, (len, side) => {
          staves(b, len, mid - 0.04, side % 2 ? () => eave + 0.02 : (x) => Math.max(eave, peak - 0.05 - (Math.abs(x) / (w2 / 2 + 0.1)) * (peak - eave + 0.03)), side % 2 ? 5 : 6, STAVE, side !== 2);
          if (side % 2) return void [-0.13, 0, 0.13].forEach((x) => b.move(x, mid + 0.035, 0.008, () => sash(b, 0.05, 0.065, { frame: TAR[2], round: true, lit: !x, bars: [0, 0], edge: 0.012 })));
          // La rosace, taillée dans une planche : un entrelacs d'or autour d'un œil de verre.
          b.move(0, 0.66, 0.006, () => { b.use(TAR[1], { vary: 0.03, snow: 0.3 }); plate(b, round(0.088, 16).map(([x, y]): Flat => [-x, y]), 0.016); b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }); for (let k = 0; k < 8; k++) b.roll((k * TAU) / 8, () => b.face([[0, 0.03, 0.02], [0.02, 0.055, 0.02], [0, 0.08, 0.02], [-0.02, 0.055, 0.02]])); b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face(round(0.028, 10).map(([x, y]): Vec3 => [-x, y, 0.022])); });
        });
      });
      b.move(0, 0.05, z0 + d1 / 2 + 0.002, () => roundDoor(b, 0.128, { frame: TAR[1], sill: STAVE[2], metal: '#d9a441', step: 0.13 }));
      for (const s of [-1, 1]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move(s * 0.165, 0, 0.1, () => b.lathe([[0.03, -0.1], [0.03, 0.05], [0.02, 0.08], [0.027, 0.2], [0.032, 0.35]], 7));
      // Les galeries : un mur courbe de planches, une claire-voie sur la cour, des livres entre les deux.
      for (const [u0, u1] of spans) {
        const n = 8;
        for (let k = 0; k < n; k++) for (const [r, back] of [[0.628, 0], [0.61, 1]]) { const [p, q] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)]; const line = [spot(p, r, 0), spot(q, r, 0), spot(q, r, 0.3), spot(p, r, 0.3)]; wood(b, STAVE, 0.2); b.face(back ? line.reverse() : line); }
        for (let k = 0; k <= 3; k++) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).tube([spot(lerp(u0 + 0.006, u1 - 0.006, k / 3), 0.485, -0.1), spot(lerp(u0 + 0.006, u1 - 0.006, k / 3), 0.485, 0.29)], 0.016, 5);
        b.use(TAR[1], { vary: 0.04, snow: 0.3 }).tube(Array.from({ length: 6 }, (_, k) => spot(lerp(u0, u1, k / 5), 0.485, 0.275)), 0.018, 4);
        for (const f of [0.28, 0.72]) ringed(b, lerp(u0, u1, f), 0.585, 0.13, () => b.turn(Math.PI, () => { b.use(TAR[0], { vary: 0.03, snow: 0 }).move(0, -0.016, 0, () => b.box(0.24, 0.016, 0.07, { bevel: 0 })); books(b, 0.21, 6, 0.1, f > 0.5 ? 2 : 0); }));
      }
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        skirt.forEach((s, k) => { scales(b, s, { rows: 2, wide: 0.13, paint: shingled(b, TAR, { rows: 2, moss: 0.42, seed: k + 0.8 }) }); b.use(TAR[1], { vary: 0.04, snow: 0.6 }).tube([over(s, 0, -0.04, 0.02), over(s, 0, 1, 0.02)], [0.018, 0.013], 4); });
        b.turn(Math.PI / 2, () => {
          nave.forEach((s, k) => scales(b, s, { rows: 5, wide: 0.112, paint: shingled(b, TAR, { rows: 5, collar: 2, deep: 1, moss: 0.3, seed: k * 2 + 1.4 }) }));
          for (const u of [0, 1]) verge(b, nave, u, 0.017, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
          b.use(TAR[1], { vary: 0.05, snow: 0.7 }).tube([[-0.31, peak + 0.035, 0], [0, peak + 0.005, 0], [0.31, peak + 0.035, 0]], 0.018, 5);
          for (const s of [-1, 1]) b.move(s * 0.31, peak + 0.045, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => dragon(b, 0.85)));
        });
      });
      b.move(0, 0, -0.24, () => turret.forEach((s, k) => scales(b, s, { rows: 2, wide: 0.1, paint: shingled(b, TAR, { rows: 2, moss: 0.2, seed: k + 2.3 }) })));
      // Le porche, étroit et pointu, son dragon devant.
      b.move(0, 0, 0.03, () => {
        b.move(0, 0, 0.075, () => { staves(b, 0.3, 0.35, (x) => 0.6 - (Math.abs(x) / 0.2) * 0.27, 6, STAVE); b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.4, 0.008, () => plate(b, disc(0.036, 0, 10), 0.012)); });
        b.turn(Math.PI / 2, () => {
          porch3.forEach((s, k) => scales(b, s, { rows: 3, wide: 0.105, paint: (row, i, m) => (row === 1 ? team(b, 0) : shingled(b, TAR, { rows: 3, moss: 0.25, seed: k + 1.2 })(row, i, m)) }));
          verge(b, porch3, 0, 0.015, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
          b.move(-0.115, 0.665, 0, () => b.turn(Math.PI, () => dragon(b, 0.55)));
        });
      });
      for (const [u0, u1] of spans) {
        const [out, inn] = [arc(0.685, 0.265, 0.555, 0.43, u0 - 0.005, u1 + 0.005), arc(0.43, 0.265, 0.555, 0.43, u1 + 0.005, u0 - 0.005)];
        [out, inn].forEach((s, k) => scales(b, s, { rows: 2, wide: 0.135, paint: (row, i, n) => (row ? (i % 2 ? cream(b, 0) : team(b, 0)) : shingled(b, TAR, { rows: 2, moss: 0.4, seed: k * 1.7 + u0 * 4 })(row, i, n)) }));
        b.use(TAR[1], { vary: 0.04, snow: 0.8 }).tube(Array.from({ length: 7 }, (_, k) => spot(lerp(u0 - 0.008, u1 + 0.008, k / 6), 0.555, 0.445)), 0.018, 5);
        // Les deux bouts, fermés d'un petit pignon.
        for (const u of [u0, u1]) for (const way of [0, 1]) { wood(b, STAVE, 0.2); const line = [spot(u, 0.475, 0.27), spot(u, 0.64, 0.27), spot(u, 0.555, 0.405)]; b.face(way ? line.reverse() : line); }
      }
    },
    trade: (b) => recast(b, swapped({ [PLASTER]: STAVE[1] }), () => plain.trade(b)),
    decor: (b) => {
      plain.decor(b);
      pine(b, -0.485, -0.45, 0.2, 0.96, 0.115, 3, 0.032);
    },
  };
};

/** Industriel : une bibliothèque à huit pans, bardée de miel, sa véranda de dentelle tout autour, et la lunette qui sort du toit en cloche. */
const lore4: Change = (plain) => {
  const [az, R] = [-0.27, 0.34];
  const PLANKS = ['#c99a62', '#b98a55', '#d3a76e'] as const;
  /** L'angle `k` du plan à huit pans, au rayon `r`. */
  const oct = (k: number, r: number, y: number): Vec3 => spot((k + 0.5) / 8, r, y);
  const [wall, wide] = [R * Math.cos(Math.PI / 8), R * Math.sin(Math.PI / 8)];
  const line = [[0.425, 0.605], [0.35, 0.685], [0.265, 0.83], [0.165, 0.985], [0.082, 1.09]] as const;
  const bell = (v: number): Flat => { const f = clamp(v, 0, 1) * 4; const k = Math.min(3, Math.floor(f)); return [lerp(line[k][0], line[k + 1][0], f - k), lerp(line[k][1], line[k + 1][1], f - k)]; };
  const eaves = slopes(0.34, 0.5, 0.44, 0.665, 0.006);
  const green = (b: Builder, rows: number, seed: number) => shingled(b, GREEN, { rows, moss: 0.26, seed });
  return {
    base: (b) => {
      glade(b, schoolyard, { ferns: [0.42, 0.57], soil: '#a27d50', moss: 3, litter: 4 });
      b.move(0, 0, az, () => {
        b.use('#6f4d30', { vary: 0.04, snow: 0.3 }).lathe([[0.52, -0.3], [0.52, 0.045]], 8, { smooth: false, spin: Math.PI / 8 });
        for (let k = 0; k < 8; k++) for (let j = 0; j < 3; j++) { const [p, q] = [lerp(0.54, 0.3, j / 3), lerp(0.54, 0.3, (j + 1) / 3)]; wood(b, PLANKS, 0.6); b.face([oct(k - 1, p, 0.062), oct(k, p, 0.062), oct(k, q, 0.062), oct(k - 1, q, 0.062)]); if (!j) b.face([oct(k - 1, 0.54, 0.035), oct(k, 0.54, 0.035), oct(k, 0.54, 0.062), oct(k - 1, 0.54, 0.062)], 0.85); }
      });
      b.use(PLANKS[0], { vary: 0.03, snow: 0.6 }).move(0, -0.1, 0.16, () => b.box(0.48, 0.17, 0.26, { bevel: 0 }));
      b.use(PLANKS[1], { vary: 0.03, snow: 0.6 }).move(0, -0.1, 0.305, () => b.box(0.34, 0.135, 0.06, { bevel: 0 }));
      b.move(0, 0, 0.475, () => annals(b, 0.13, 0.11, { rind: '#7a5636', cut: '#e6c08c', ink: '#2f6f69', style: () => b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.1 }) }));
    },
    walls: (b) => {
      b.move(0, 0, az, () => {
        for (let k = 0; k < 8; k++) ringed(b, k / 8, wall, 0, () => {
          lap(b, 0.06, 0.62, 8, () => wide, '#dcae6b');
          b.use(LACE, { vary: 0.02, snow: 0.3 });
          timber(b, -wide, 0.06, -wide, 0.62, 0.034, 0.018);
          if (!k) return;
          b.move(0, 0.43, 0.012, () => sash(b, 0.13, 0.125, { frame: LACE, lit: k % 3 !== 0, bars: [2, 1], edge: 0.018 }));
          // Sous la véranda, on lit dehors : des rayons entre les fenêtres.
          if (k % 2) for (const y of k === 1 || k === 7 ? [0.1, 0.22] : [0.2]) { b.use('#8a5c36', { vary: 0.03, snow: 0 }).move(0, y - 0.014, 0.035, () => b.box(0.22, 0.014, 0.06, { bevel: 0 })); b.move(0, y, 0.035, () => books(b, 0.2, 5, 0.09, k + (y > 0.15 ? 3 : 0))); }
          else b.move(0, 0.1, 0.012, () => sash(b, 0.11, 0.21, { frame: LACE, lit: k === 4, bars: [1, 2] }));
        });
        for (let k = 0; k < 7; k++) { const p = oct(k, 0.52, 0.06); b.use(LACE, { vary: 0.02, snow: 0.3 }).move(p[0], p[1], p[2], () => b.lathe([[0.02, 0], [0.02, 0.05], [0.011, 0.065], [0.016, 0.16], [0.011, 0.23], [0.02, 0.255]], 6)); }
        for (let k = 1; k < 8; k++) lace(b, oct(k - 1, 0.525, 0.318), oct(k, 0.525, 0.318), 4, 0.06);
      });
      // L'entrée : un petit corps en avant, quatre colonnes tournées, un soleil découpé dans le fronton.
      b.move(0, 0, 0.03, () => {
        walls(b, 0.36, 0.16, (len, side) => { lap(b, 0.07, 0.46, 6, () => len / 2); if (!side) { b.use(LACE, { vary: 0.02, snow: 0.3 }); for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.012), 0.07, s * (len / 2 - 0.012), 0.46, 0.026, 0.017); } }, [0, 1, 3]);
        b.move(0, 0.07, 0.085, () => roundDoor(b, 0.13, { frame: LACE, sill: PLANKS[1], metal: '#d9a441', step: 0.06 }));
      });
      for (const x of [-0.2, 0.2]) b.use(LACE, { vary: 0.02, snow: 0.3 }).move(x, 0.07, 0.255, () => b.lathe([[0.027, 0], [0.027, 0.06], [0.013, 0.08], [0.02, 0.22], [0.013, 0.34], [0.027, 0.38]], 7));
      b.use(LACE, { vary: 0.02, snow: 0.3 }).move(0, 0.44, 0.255, () => b.box(0.46, 0.034, 0.036, { bevel: 0 }));
      lace(b, [-0.19, 0.438, 0.268], [0.19, 0.438, 0.268], 6, 0.07);
      b.move(0, 0, 0.255, () => { lap(b, 0.465, 0.645, 4, (y) => 0.235 * clamp((0.66 - y) / 0.2, 0, 1), '#dcae6b'); b.move(0, 0.655, 0.014, () => sunburst(b, 0.225, 0.17)); });
    },
    roof: (b) => {
      b.move(0, 0, az, () => {
        // La véranda, sept pans ; devant, le porche prend sa place.
        for (let k = 1; k < 8; k++) tiles(b, (u, v) => along(along(oct(k - 1, 0.575, 0.315), oct(k, 0.575, 0.315), u), along(oct(k - 1, 0.335, 0.415), oct(k, 0.335, 0.415), u), v), { rows: 2, wide: 0.115, thick: 0.013, under: '#2f4234', paint: (row, i, n) => (row ? green(b, 2, k * 0.7)(row, i, n) : i % 2 ? cream(b, 0) : team(b, 0)) });
        // Le toit en cloche, son collier, ses arêtiers clairs.
        for (let k = 0; k < 8; k++) {
          tiles(b, (u, v) => { const [r, y] = bell(v); return along(oct(k - 1, r, y), oct(k, r, y), u); }, { rows: 5, wide: 0.115, thick: 0.014, under: '#2f4234', paint: (row, i, n) => (row === 2 ? team(b, 0) : row === 3 ? cream(b, 0) : green(b, 5, k * 0.9 + 0.2)(row, i, n)) });
          b.use(LACE, { vary: 0.03, snow: 0.7 }).tube([0, 0.25, 0.5, 0.75, 1].map((v) => { const [r, y] = bell(v); return oct(k, r + 0.008, y + 0.008); }), 0.0095, 4);
          lace(b, oct(k - 1, 0.42, 0.612), oct(k, 0.42, 0.612), 3, 0.055);
        }
        b.use(LACE, { vary: 0.02, snow: 0.6 }).lathe([[0.085, 1.08], [0.082, 1.115], [0.1, 1.12], [0.1, 1.138], [0.03, 1.15]], 12);
        // La lunette, dans sa trappe.
        b.turn(0.125 * TAU, () => b.move(0, 0.8, 0.215, () => b.pitch(0.92, () => {
          b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, 0.045, 0, () => b.box(0.15, 0.05, 0.15, { bevel: 0 }));
          b.use(DARK, { snow: 0, vary: 0 }).face([[-0.058, 0.0965, 0.058], [0.058, 0.0965, 0.058], [0.058, 0.0965, -0.058], [-0.058, 0.0965, -0.058]]);
          spyglass(b, 0.4, 0.05, () => b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }));
        })));
      });
      b.move(0, 0, 0.13, () => b.turn(Math.PI / 2, () => {
        eaves.forEach((s, k) => tiles(b, s, { rows: 3, wide: 0.09, thick: 0.013, under: '#2f4234', paint: green(b, 3, k + 1.6) }));
        coping(b, (f) => { const p = eaves[0](f, 1); return [p[0], p[1] + 0.006, 0]; }, 3, 0.015, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
      }));
      b.move(0, 0, 0.304, () => { lace(b, [-0.255, 0.432, 0], [0, 0.672, 0], 5, 0.042); lace(b, [0, 0.672, 0], [0.255, 0.432, 0], 5, 0.042); b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, 0.665, 0, () => b.lathe([[0.01, -0.03], [0.008, 0.03], [0.015, 0.04], [0, 0.085]], 6)); });
    },
    decor: plain.decor,
  };
};

/** Atomique : un grand A de séquoia au pignon de verre, un dôme clair sur le faîte ; on étudie aussi dans les arbres, au bout des passerelles. */
const lore5: Change = () => {
  const [z0, z1, floor, peak] = [-0.5, 0.11, 0.075, 0.92];
  const roof = aframe(0.46, 0.02, peak, z0, z1, 0.11);
  const half = (y: number): number => Math.max(0, 0.46 * (1 - (y - 0.02) / (peak - 0.02)) - 0.016);
  const trees = [[-0.5, -0.4, 0.5], [0.515, -0.34, 0.56]] as const;
  return {
    base: (b) => {
      mossy(b, schoolyard, '#c9b48c', 0.88);
      deck(b, -0.45, 0.45, -0.5, 0.13, floor, 8, REDWOOD);
      b.use(REDWOOD[1], { vary: 0.03, snow: 0.6 }).move(0, -0.1, 0.165, () => b.box(0.4, 0.14, 0.07, { bevel: 0 }));
      b.move(0, 0.02, 0.41, () => {
        annals(b, 0.14, 0.09, { rind: '#7a3f28', cut: '#d79c74', ink: '#2f7f80' });
        b.use(CHROME, { glow: 1, snow: 0.2 }).tube([[0, 0.08, 0], [0, 0.2, -0.02]], [0.01, 0.005], 5);
        team(b, 0);
        b.move(0, 0.205, -0.021, () => b.ball(0.022, 0.022, 0.022, { detail: 1 }));
      });
    },
    walls: (b) => {
      // Le pignon de verre : trois étages de lumière, une galerie au milieu.
      b.move(0, 0, z1 - 0.02, () => {
        gable(b, floor, peak - 0.04, half, [0.36, 0.58], 6, { lit: (r, k) => (r * 3 + k * 2) % 5 === 1 });
        b.move(0, floor, 0.004, () => portDoor(b, 0.128));
      });
      b.move(0, 0, z0 + 0.03, () => b.turn(Math.PI, () => {
        staves(b, half(floor) * 2, floor, (x) => Math.min(0.42, Math.max(floor + 0.005, peak - 0.06 - Math.abs(x) * (peak / 0.46))), 10, REDWOOD);
        b.move(0, 0, 0.002, () => gable(b, 0.42, peak - 0.05, half, [0.62], 3, { lit: (r, k) => r === 0 && k === 1 }));
      }));
      // Deux études rondes, une dans chaque arbre : du verre, une ceinture de bois, un chapeau rayé.
      for (const [x, z, y] of trees) {
        perch(b, x, y, z, 0.145, 0.045, { rail: 0 });
        b.move(x, y, z, () => {
          b.use(REDWOOD[0], { vary: 0.05, snow: 0.3 }).lathe([[0.118, 0], [0.122, 0.07]], 14, { smooth: false });
          for (let k = 0; k < 14; k++) { const lit = k % 4 === 1; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, snow: 0, vary: 0.03 }).face([spot(k / 14, 0.12, 0.07), spot((k + 1) / 14, 0.12, 0.07), spot((k + 1) / 14, 0.127, 0.165), spot(k / 14, 0.127, 0.165)]); }
          b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[0.12, 0.066], [0.13, 0.07], [0.13, 0.084], [0.121, 0.088]], 14);
        });
        const s = Math.sign(x);
        footbridge(b, [x - s * 0.14, y + 0.005, z], [s * 0.19, 0.535, z], 0.02, 0.085, 4);
        // La lucarne où la passerelle arrive.
        b.move(s * 0.2, 0.52, z, () => { b.use(REDWOOD[1], { vary: 0.03, snow: 0.5 }).box(0.13, 0.17, 0.13, { bevel: 0 }); b.turn((s * Math.PI) / 2, () => b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face(arch(0.075, 0.13).map(([p, q]): Vec3 => [p, q + 0.012, 0.0665]))); });
      }
    },
    roof: (b) => {
      roof.forEach((s, k) => {
        tiles(b, s, { rows: 8, wide: 0.115, thick: 0.016, under: '#8a5136', paint: shingled(b, CEDAR, { rows: 8, moss: 0.42, seed: k * 2 + 1.1 }) });
        const [u0, u1] = [0.06, 0.4];
        banded(b, s, k ? 1 - u1 : u0, k ? 1 - u0 : u1);
      });
      for (const u of [0, 1]) for (const s of roof) { const q = s === roof[0] ? u : 1 - u; wood(b, REDWOOD, 0.6); const [p, t] = [s(q, 0), s(q, 1)]; bar(b, [p[0], p[1] - 0.05, p[2]], [t[0] - p[0] * 0.09, t[1] + 0.08, t[2]], 0.028, 0.044, [0, 0, 1]); }
      b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, peak + 0.01, z0], [0, peak + 0.01, z1 + 0.11]], 0.018, 5);
      // Le dôme d'où l'on regarde l'atome.
      b.move(0, 0, -0.18, () => {
        b.use(REDWOOD[2], { vary: 0.03, snow: 0.5 }).lathe([[0.145, 0.7], [0.145, 0.835], [0.155, 0.84], [0.155, 0.858], [0.135, 0.864]], 18);
        b.use(MINT, { glow: 1, vary: 0.01, snow: 0.6 }).lathe([[0.137, 0.862], [0.118, 0.905], [0.075, 0.938], [0.03, 0.95], [0, 0.952]], 18);
        for (let k = 0; k < 8; k++) ringed(b, k / 8, 0.145, 0.8, () => { b.use(k % 2 ? LAMP : SEA, { glow: k % 2 ? 2 : 1, snow: 0, vary: 0 }); plate(b, disc(0.018, 0, 9), 0.006); });
      });
      for (const [x, z, y] of trees) {
        const m = 12;
        for (let k = 0; k < m; k++) { if (k % 2) cream(b, 0); else team(b, 0); const [p, q] = [spot(k / m, 0.165, 0.155), spot((k + 1) / m, 0.165, 0.155)]; const [t, r] = [spot((k + 1) / m, 0.045, 0.245), spot(k / m, 0.045, 0.245)]; b.move(x, y, z, () => { b.face([p, q, t, r]); b.use(REDWOOD[1], { vary: 0.02, snow: 0 }).face([r, t, q, p].map(([i, j, l]): Vec3 => [i, j - 0.012, l])); }); }
        sequoia(b, x, z, 0.042, y + 0.36, y + 0.9, 0.115, 3);
      }
    },
    decor: (b) => {
      // Le tableau perforé des éléments, entre deux perches ; des fougères au pied.
      b.move(0.49, 0, 0.27, () => b.turn(-0.75, () => {
        for (const s of [-1, 1]) b.use(REDWOOD[1], { vary: 0.03, snow: 0.3 }).tube([[s * 0.13, -0.1, 0], [s * 0.13, 0.36, 0]], 0.013, 5);
        b.use(SHELLAC, { vary: 0.01, snow: 0.3 }).move(0, 0.09, 0, () => b.box(0.25, 0.24, 0.016, { bevel: 0 }));
        for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) if (j < 2 || i < 1 || i > 3 || (j === 2 && i > 2)) { const [x, y] = [(i - 2.5) * 0.038, 0.11 + j * 0.041]; if ((i + j) % 4 === 0) team(b, 0); else b.use([MINT, MUSTARD, SEA][(i * 2 + j) % 3], { vary: 0.03, snow: 0 }); for (const a of [0, Math.PI]) b.turn(a, () => b.face(box(0.031, 0.034, x, y).map(([p, q]): Vec3 => [p, q, 0.0095]))); }
      }));
      fern(b, -0.62, 0.02, 1, 0.02); fern(b, 0.62, 0.0, 1, 0.02); fern(b, -0.3, 0.6, 0.8, 0.02); cap(b, 0.6, 0.02, 0.1, 1.2); cap(b, 0.565, 0.02, 0.14, 0.8);
    },
  };
};

/** Stellaire : une corbeille de troncs vivants, tressée autour de la souche des heures ; l'étoile flotte au milieu, les feuilles la gardent. */
const lore6: Change = (plain) => {
  const [u0, u1] = [0.145, 0.855];
  const rise = (u: number): number => 0.6 - 0.31 * Math.cos(u * TAU);
  /** La corbeille : `u` en tours, `v` du sol au bord. */
  const wicker = (u: number, v: number, out = 0): Vec3 => spot(u, 0.455 + 0.045 * Math.sin(v * 2.8) + 0.17 * v ** 2 + out, 0.03 + v * rise(u));
  return {
    base: (b) => {
      mossy(b, schoolyard);
      // Le plancher est la coupe d'un arbre immense, tout d'une pièce.
      b.use(ALIVE[1], { vary: 0.05, snow: 0.3 }).lathe([[0.55, -0.2], [0.535, 0.03], [0.515, 0.058]], 28, { smooth: false, rough: 0.015 });
      b.use('#dcb07a', { vary: 0.02, snow: 0.3 }).lathe([[0.517, 0.057], [0, 0.063]], 28);
      for (const [r, glow] of [[0.44, 0], [0.37, 3], [0.23, 0]] as const) b.use(glow ? AQUA : '#b98650', { glow, vary: 0, snow: 0.2 }).lathe([[r, 0.0605], [r - (glow ? 0.007 : 0.013), 0.0645]], 28);
      rounds(b, [[0.0, 0.6, 0.075]], 0.024, '#e8c795', ALIVE[1]);
      b.move(0, 0.06, 0, () => annals(b, 0.155, 0.1, { rind: ALIVE[0], cut: '#efd3a2', ink: '#4fc3b4', glow: 3, foot: -0.02 }));
    },
    walls: (b) => {
      const n = 12;
      for (const way of [1, -1]) for (let k = 0; k < n; k++) {
        const from = lerp(u0, u1, (k + 0.5) / n);
        const path: Vec3[] = [];
        for (let i = 0; i <= 7; i++) { const u = from + way * 0.115 * (i / 7); if (u < u0 - 0.004 || u > u1 + 0.004) break; path.push(wicker(u, i / 7, way * 0.011)); }
        if (path.length < 3) continue;
        b.use(ALIVE[(k + (way > 0 ? 0 : 1)) % 3], { vary: 0.05, snow: 0.3 }).tube(path, path.map((_, i) => lerp(0.03, 0.014, i / 7)), 5);
      }
      // Le bord : une branche plus grosse, d'un bout à l'autre, et les deux montants de l'entrée.
      b.use(ALIVE[2], { vary: 0.04, snow: 0.4 }).tube(Array.from({ length: 19 }, (_, k) => wicker(lerp(u0, u1, k / 18), 1)), 0.024, 5);
      for (const u of [u0, u1]) b.tube([wicker(u, -0.1), wicker(u, 0.3), wicker(u, 0.7), wicker(u, 1.04)], [0.05, 0.036, 0.03, 0.026], 6);
      // Des tablettes de champignons montent la paroi : elles portent les livres et la lumière.
      for (let k = 0; k < 7; k++) { const p = wicker(0.29 + k * 0.07, 0.3 + (k % 3) * 0.13, -0.045); shelf(b, p[0], p[1], p[2], 0.058, '#f1dcb4', 3); if (k % 2) b.move(p[0], p[1] + 0.022, p[2], () => b.turn((0.29 + k * 0.07) * TAU + Math.PI, () => books(b, 0.07, 3, 0.07, k))); }
      // Sept grandes feuilles au bord, leur pointe à la couleur du joueur.
      for (let k = 0; k < 7; k++) {
        const u = lerp(u0 + 0.025, u1 - 0.025, k / 6);
        const leaf: Spot = (x, v) => { const w = (x - 0.5) * 0.105 * Math.sin(Math.min(1, 0.2 + v * 0.95) * Math.PI) ** 0.7; const y = 0.03 + rise(u) * (0.93 + 0.24 * v); const q = 0.64 + 0.115 * Math.sin(v * 1.7) - 0.03 * (Math.abs(x - 0.5) * 2) ** 2; return spot(u + w, q, y); };
        const paint = (i: number, j: number): void => (j > 2 ? (j === 3 ? cream(b, 0) : team(b, 0)) : void b.use(mix('#4c9440', '#a8d860', 0.2 + j * 0.25 + (i % 2) * 0.12), { vary: 0.04, snow: 0.7 }));
        shell(b, leaf, 4, 6, 0.012, paint, paint, () => b.use('#d8eca0', { vary: 0.02, snow: 0.6 }));
      }
    },
    roof: plain.roof,
    trade: plain.trade,
    decor: (b) => {
      // Des touffes entre les feuilles, et des chapeaux qui luisent au pied, dehors.
      const lobes = [0.265, 0.385, 0.5, 0.615, 0.735].map((u, k): Lobe => { const p = wicker(u, 0.98); return [p[0], p[1] + 0.01, p[2], 0.085 + (k % 2) * 0.012, 0.85]; });
      foliage(b, lobes, 74, { reach: 0.8, size: 0.085, high: '#a8d860' });
      for (const [u, r, h, light] of [[0.33, 0.065, 0.2, AQUA], [0.37, 0.045, 0.12, LILAC], [0.62, 0.07, 0.22, LILAC], [0.67, 0.045, 0.13, AQUA], [0.915, 0.06, 0.17, AQUA]] as const) { const [x, z] = at3(u, 0.62); glowcap(b, x, 0.02, z, r, h, { light, around: 10, dots: 3 }); }
      spores(b, 0.7, 6);
    },
  };
};

// ====================================================== les manufactures

/** L'argile du sous-bois : grise et rose tant qu'elle est crue, presque noire quand elle a cuit au bois. */
const RAWCLAY = ['#e2b48c', '#d5a37b', '#edc6a2'] as const;
const FIRED = ['#97422c', '#84382a', '#ab5236', '#6f3026'] as const;
/** Une brique posée à plat, son long côté sur x. */
const brick = (b: Builder, x: number, y: number, z: number, tones: readonly string[], yaw = 0, snow = 0.3, [l, h, w]: readonly [number, number, number] = [0.104, 0.046, 0.054]): Builder =>
  b.use(pick(b, tones), { vary: 0.07, snow }).move(x, y, z, () => b.turn(yaw, () => b.box(l, h, w, { bevel: 0 })));

/** Du bois fendu rangé entre deux piquets ; `w` de large, `h` de haut, les bouts vers +z. */
function billets(b: Builder, w: number, h: number): void {
  const [n, rows] = [Math.round(w / 0.066), Math.round(h / 0.06)];
  for (const s of [-1, 1]) pole(b, [s * (w / 2 + 0.014), -0.2, 0], [s * (w / 2 + 0.014), h + 0.05, 0], 0.014, WOOD_DARK, { around: 5 });
  b.use('#4b3322', { snow: 0.3 }).move(0, -0.1, -0.012, () => b.box(w - 0.02, h + 0.08, 0.11, { bevel: 0 }));
  for (let r = 0; r < rows; r++) for (let k = 0; k < n - (r % 2); k++) {
    const kind = Math.floor(b.random() * 3);
    // Des rondins entiers, des demis et des quartiers.
    const line = kind === 0 ? round(0.031, 8, 0.2) : kind === 1 ? round(0.036, 4, b.random() * 1.5) : round(0.035, 5, b.random());
    b.use(pick(b, [CUT, '#d3a56b', '#edcc9a']), { vary: 0.07, snow: 0.2 }).move((k + 0.5 + (r % 2) / 2 - n / 2) * (w / n), (r + 0.5) * (h / rows), 0.043, () => plate(b, line.map(([p, q]): Flat => [-p, q]), 0.014 + b.random() * 0.018));
  }
}

/** Bronze : sous les arbres, rien ne sèche au soleil. La tuilière fait monter ses briques crues dans une tour ouverte, contre la chaleur du four moussu où elles finiront. */
const factory2: Craft = (() => {
  const [tx, tz, w, d] = [-0.36, -0.25, 0.44, 0.32];
  const [kx, kz, kw, kd] = [0.27, -0.16, 0.58, 0.46];
  const [eave, peak] = [1.13, 1.52];
  const roof = slopes(0.54, 0.72, eave, peak, 0.03, 0.02);
  const floors = [[0.5, 0.2], [0.72, 0.16], [0.94, 0.12]] as const;
  return {
    seed: 7102,
    base: (b) => {
      glade(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), { ferns: [0.24, 0.4, 0.68], caps: [0.8], soil: '#8a6040', moss: 7 });
      b.use('#8d8477', { vary: 0.03, snow: 0.5 }).move(tx, 0, tz + 0.02, () => loft(b, oblong(w + 0.1, d + 0.14, 0.04), [[0, -0.3], [0, 0.044], [-0.015, 0.058]]));
      b.move(kx, 0, kz, () => loft(b, oblong(kw + 0.05, kd + 0.05, 0.03), [[0, -0.3], [0, 0.03], [-0.02, 0.045]]));
    },
    walls: (b) => {
      // La tour : en bas, une chambre de poutres croisées ; au-dessus, trois planchers ouverts à l'air.
      b.move(tx, 0, tz, () => {
        hewn(b, w, d, 0.055, 0.44, 5, { out: 0.045, t: 0.042 });
        for (const p of [-1, 1]) for (const q of [-1, 1]) pole(b, [p * 0.225, 0.42, q * 0.15], [p * 0.225, eave + 0.05, q * 0.15], 0.021, TRUNK.high, { around: 6, tip: 'none' });
        floors.forEach(([y, z], k) => {
          for (let i = 0; i < 4; i++) { wood(b, STAVE, 0.4); b.move(0, y - 0.03, lerp(-0.16, z, (i + 0.5) / 4), () => b.box(0.56, 0.022, (z + 0.16) / 4 - 0.008, { bevel: 0 })); }
          for (const p of [-1, 1]) log(b, [p * 0.225, y - 0.045, -0.2], [p * 0.225, y - 0.045, z + 0.05], 0.018, HEWN[k % 3], 8);
          // Les briques crues, sur chant, qui laissent passer l'air ; une seconde rangée en travers.
          for (let i = 0; i < 6; i++) for (const q of [0, 1]) brick(b, (i - 2.5) * 0.082, y - 0.008, z - 0.075 - q * 0.125, RAWCLAY, Math.PI / 2, 0.2, [0.108, 0.056, 0.042]);
          for (let i = 0; i < 4 - (k % 2); i++) brick(b, (i - 1.5 + (k % 2) * 0.5) * 0.122, y + 0.048, z - 0.06 - (i % 2) * 0.03, RAWCLAY, (b.random() - 0.5) * 0.2, 0.2);
        });
      });
      // Le four : une masse de briques et de braise, tenue entre deux piles de rondins.
      b.move(kx, 0, kz, () => {
        b.use('#5a2a21', { vary: 0.02, snow: 0.2 });
        loft(b, oblong(kw, kd, 0.01), [[0, 0], [0, 0.42]]);
        walls(b, kw, kd, (len) => blocks(b, sheer(len - 0.01, 0.045, 0.42), 7, 0.108, () => b.use(pick(b, FIRED), { vary: 0.06, snow: 0.2 }), { depth: 0.012, gap: 0.05 }), [0]);
        for (const x of [-0.15, 0.15]) b.move(x, 0.035, kd / 2, () => {
          for (let k = 0; k < 7; k++) { const a = ((k + 0.5) / 7) * Math.PI; b.use(pick(b, FIRED), { vary: 0.08, snow: 0.2 }).move(-Math.cos(a) * 0.093, 0.085 + Math.sin(a) * 0.093, 0.012, () => b.roll(Math.PI / 2 - a, () => b.box(0.036, 0.05, 0.05, { bevel: 0, middle: true }))); }
          for (const s of [-1, 1]) b.use(FIRED[3], { vary: 0.05, snow: 0.2 }).move(s * 0.093, 0, 0.012, () => b.box(0.046, 0.082, 0.05, { bevel: 0 }));
          b.use('#ff8a2e', { glow: 2, snow: 0, vary: 0 }).move(0, 0, 0.0155, () => b.face(arch(0.142, 0.158, 7).map(([p, q]): Vec3 => [p, q, 0])));
          b.use('#ffd06a', { glow: 2, snow: 0, vary: 0 }).move(0, 0, 0.018, () => b.face(arch(0.082, 0.1, 6).map(([p, q]): Vec3 => [p, q, 0])));
          for (const [p, y] of [[-0.03, 0.025], [0.032, 0.022], [0.002, 0.058]]) log(b, [p, y, -0.01], [p * 1.25, y - 0.004, 0.115], 0.021, pick(b, [TRUNK.mid, TRUNK.high]), 8);
        });
        for (const s of [-1, 1]) {
          for (let k = 0; k < 5; k++) { const j = (b.random() - 0.5) * 0.04; log(b, [s * (kw / 2 + 0.042), 0.05 + k * 0.082, -kd / 2 - 0.05 + j], [s * (kw / 2 + 0.042), 0.05 + k * 0.082, kd / 2 + 0.05 + j], 0.044, pick(b, [TRUNK.mid, TRUNK.high, '#8d6540']), 9); }
          for (const q of [-1, 1]) pole(b, [s * (kw / 2 + 0.095), -0.25, q * 0.17], [s * (kw / 2 + 0.09), 0.5, q * 0.17], 0.02, WOOD_DARK, { around: 5 });
        }
      });
    },
    roof: (b) => {
      // Le four respire par son dos : la terre et la mousse sur les épaules, la braise entre les derniers rangs.
      b.move(kx, 0, kz, () => {
        b.use('#6d5a33', { vary: 0.04, snow: 0.7 });
        loft(b, oblong(kw + 0.03, kd + 0.03, 0.05, 2), [[0, 0.4], [0.012, 0.43], [-0.02, 0.475], [-0.075, 0.5]]);
        for (let k = 0; k < 15; k++) { const a = (k / 15) * TAU + b.random() * 0.2; const f = Math.min(kw / 2 / Math.abs(Math.sin(a)), kd / 2 / Math.abs(Math.cos(a))) - 0.02; b.move(Math.sin(a) * f, 0.455, Math.cos(a) * f, () => pad(b, 0.05 + b.random() * 0.045, 0.045)); }
        for (const [n, m, y] of [[4, 5, 0.495], [3, 4, 0.545], [2, 3, 0.595], [1, 2, 0.645]] as const) {
          if (y < 0.63) b.use('#ff6a1f', { glow: 2, snow: 0, vary: 0 }).move(0, y, 0, () => b.box(n * 0.112 - 0.03, 0.04, m * 0.062 - 0.022, { bevel: 0 }));
          for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) if (i % (n - 1 || 1) === 0 || k % (m - 1) === 0 || y > 0.55) brick(b, (i - (n - 1) / 2) * 0.112, y, (k - (m - 1) / 2) * 0.062, FIRED);
        }
      });
      b.move(tx, 0, tz + 0.02, () => {
        b.turn(-Math.PI / 2, () => {
          roof.forEach((s, k) => tiles(b, s, { rows: 6, wide: 0.1, thick: 0.026, under: '#3b2818', paint: shingled(b, BARKED, { rows: 6, moss: 0.36, seed: k * 1.3 + 1.9 }) }));
          strap(b, roof, 0.5, 0.42, 0.14, 0.04);
          for (const u of [0, 1]) verge(b, roof, u, 0.022, () => b.use(PATINA, { vary: 0.03, snow: 0.5 }));
          mossRidge(b, [-0.29, peak + 0.02, 0], [0.29, peak + 0.02, 0], 0.028, 3);
          b.move(0.28, peak + 0.045, 0, () => stag(b, 0.8));
        });
        // Le pignon ouvert, et sa ferme.
        for (const z of [-0.2, 0.2]) { log(b, [-0.3, eave + 0.035, z], [0.3, eave + 0.035, z], 0.022, HEWN[1], 8); log(b, [0, eave + 0.03, z], [0, peak - 0.03, z], 0.018, HEWN[0]); }
        b.move(0, 1.3, 0.225, () => bronzeShield(b, 0.07, 9));
      });
    },
    trade: (b) => {
      b.move(tx + 0.045, 0.06, tz + d / 2 + 0.03, () => roundDoor(b, 0.118, { frame: PATINA, sill: '#b9b0a2', step: 0.09 }));
      // Les briques cuites, en piles croisées, prêtes à partir.
      b.move(0.5, 0, 0.4, () => b.turn(-0.3, () => {
        for (const x of [-0.11, 0.11]) balk(b, [x, 0.03, -0.14], [x, 0.03, 0.14], 0.04, 0.036);
        for (let y = 0; y < 4; y++) for (let i = 0; i < (y % 2 ? 5 : 3); i++) for (let k = 0; k < (y % 2 ? 2 : 4); k++) {
          if (y === 3 && (i + k * 2) % 5 > 2) continue;
          if (y % 2) brick(b, (i - 2) * 0.06, 0.05 + y * 0.048, (k - 0.5) * 0.11, FIRED, Math.PI / 2); else brick(b, (i - 1) * 0.108, 0.05 + y * 0.048, (k - 1.5) * 0.057, FIRED);
        }
      }));
      // La table à mouler : un cadre de bois à trois cases, l'argile battue, trois briques qui en sortent.
      b.move(0.03, 0, 0.4, () => b.turn(0.16, () => {
        for (const [x, z] of [[-0.12, -0.06], [0.12, -0.06], [-0.12, 0.06], [0.12, 0.06]]) pole(b, [x, -0.1, z], [x, 0.15, z], 0.016, TRUNK.high, { around: 5, tip: 'none' });
        b.use('#caa06c', { vary: 0.04, snow: 0.4 }).move(0, 0.148, 0, () => b.box(0.32, 0.026, 0.19, { bevel: 0.006 }));
        b.use('#b08a76', { vary: 0.04, snow: 0.2 }).move(-0.095, 0.172, -0.01, () => b.lathe([[0.056, 0], [0.05, 0.035], [0.022, 0.06], [0, 0.064]], 9, { rough: 0.08 }));
        b.move(0.06, 0.174, 0, () => {
          b.use(WOOD_DARK, { vary: 0.04, snow: 0.3 });
          for (const z of [-0.065, 0.065]) b.move(0, 0, z, () => b.box(0.17, 0.034, 0.012, { bevel: 0 }));
          for (const x of [-0.08, -0.027, 0.027, 0.08]) b.move(x, 0, 0, () => b.box(0.01, 0.034, 0.13, { bevel: 0 }));
          for (const x of [-0.053, 0, 0.053]) b.use(pick(b, RAWCLAY), { vary: 0.05, snow: 0.2 }).move(x, 0, 0, () => b.box(0.042, 0.03, 0.116, { bevel: 0 }));
        });
      }));
    },
    decor: (b) => {
      // Dehors, les fraîches du jour sur une planche, à côté de la fosse d'argile.
      b.move(-0.46, 0, 0.32, () => b.turn(0.42, () => {
        for (const z of [-0.085, 0, 0.085]) { wood(b, STAVE, 0.5); b.move(0, 0.03, z, () => b.box(0.38, 0.018, 0.076, { bevel: 0 })); for (let i = 0; i < 3; i++) brick(b, (i - 1) * 0.122, 0.048, z, RAWCLAY, (b.random() - 0.5) * 0.12); }
      }));
      ladder(b, [-0.65, 0, 0.06], [-0.635, 0.98, -0.13], 0.045);
      stack(b, 0.02, -0.52, 0.1, 5, 0.9);
      b.move(0.3, 0, -0.5, () => b.turn(Math.PI, () => billets(b, 0.46, 0.34)));
      for (let k = 0; k < 4; k++) b.use(pick(b, FIRED), { vary: 0.1, snow: 0.3 }).move(0.2 + Math.cos(k * 2.4) * 0.07, 0.024, 0.55 + Math.sin(k * 2.4) * 0.04, () => b.turn(k, () => b.box(0.034, 0.022, 0.026, { bevel: 0 })));
    },
  };
})();

/** Les teintures du sous-bois : écorce de chêne, pastel, baies de sureau, feuilles de bouleau, brou de noix. */
const DYES = { oak: '#eab03a', woad: '#5a8dc4', elder: '#93598f', birch: '#b9c653', walnut: '#a8653a' } as const;
const LINEN = '#f0e2c4';
/** Un lé d'étoffe : deux liserés clairs, le reste d'une seule teinte. Sans teinte, à la couleur du joueur. */
function length3(b: Builder, lay: Spot, dye: string | null, n = 6, sway = 0.014): void {
  cloth(b, lay, 1, n, (_, j) => (j === 0 || j === n - 2 ? cream(b, sway) : dye ? b.use(dye, { vary: 0.03, snow: 0.4, sway }) : team(b, sway)));
}
/** Un cuveau de teinture : douves, cercles, et le bain. */
function dyetub(b: Builder, x: number, z: number, r: number, h: number, dye: string): void {
  b.move(x, 0, z, () => {
    const at = (k: number, y: number, f = 1): Vec3 => [Math.sin((k / 11) * TAU) * r * f * (1 + y * 0.35), y, Math.cos((k / 11) * TAU) * r * f * (1 + y * 0.35)];
    for (let k = 0; k < 11; k++) { wood(b, STAVE, 0.3); b.face([at(k, -0.1), at(k + 1, -0.1), at(k + 1, h), at(k, h)]).face([at(k, h), at(k + 1, h), at(k + 1, h, 0.84), at(k, h, 0.84)]).face([at(k + 1, h - 0.03, 0.84), at(k, h - 0.03, 0.84), at(k, h, 0.84), at(k + 1, h, 0.84)]); }
    for (const y of [0.03, h - 0.035]) b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.3 }).move(0, y, 0, () => b.lathe([[r * (1 + y * 0.35) + 0.008, 0.006], [r * (1 + y * 0.35) + 0.008, 0.017], [r * (1 + y * 0.35), 0.019]], 11));
    b.use(dye, { vary: 0, snow: 0 }).move(0, h - 0.022, 0, () => b.lathe([[r * 0.9, 0], [0, 0.002]], 11));
    b.use(mix(dye, '#ffffff', 0.35), { vary: 0, snow: 0 }).move(r * 0.15, h - 0.0195, r * 0.1, () => b.lathe([[r * 0.42, 0], [r * 0.32, 0.001]], 9));
  });
}
/** Un rouleau d'étoffe couché, sa spirale au bout. */
function bolt(b: Builder, x: number, y: number, z: number, l: number, r: number, dye: string): void {
  b.move(x, y, z, () => b.pitch(Math.PI / 2, () => {
    b.use(dye, { vary: 0.03, snow: 0.4 }).lathe([[r, -l / 2], [r, l / 2]], 10);
    b.use(mix(dye, '#ffffff', 0.3), { vary: 0.02, snow: 0.3 }).lathe([[r, l / 2], [r * 0.66, l / 2 + 0.003]], 10).lathe([[0, -l / 2], [r, -l / 2]], 10);
    b.use(mix(dye, '#3a2418', 0.25), { vary: 0.02, snow: 0.3 }).lathe([[r * 0.66, l / 2 + 0.003], [r * 0.3, l / 2 + 0.004]], 10);
    b.use(CUT, { vary: 0.02, snow: 0.3 }).lathe([[r * 0.36, l / 2], [r * 0.3, l / 2 + 0.024], [0, l / 2 + 0.024]], 7);
  }));
}

/** Médiéval : la maison des tisserands. Deux tilleuls vivants portent dans leurs fourches l'ensouple d'un métier haut comme la façade ; on y tisse leur écorce, et le motif est la forêt. */
const factory3: Craft = (() => {
  const [w, z0, z1, floor2] = [0.72, -0.46, 0.07, 0.37];
  const [tx, tz, beam] = [0.44, 0.1, 1.2];
  const [cy, eave, peak] = [-0.27, 0.62, 1.32];
  const [loomW, top, fell, foot] = [0.6, beam - 0.03, 0.72, 0.47];
  const web: Spot = (u, v) => [(u - 0.5) * loomW, lerp(foot, top, v), lerp(0.185, 0.115, v)];
  const at = (y: number): number => (y - foot) / (top - foot);
  // Du haut vers le bas : on tisse en descendant, entre les liserés.
  const weave = ['ooooooooooooooooooo', 'wwwwwwwwwwwwwwwwwww', 'lllllllllllllllllll', 'lllglllllglllllglll', 'llggglllggglllgggll', 'lggggglggggglgggggl', 'llggglllggglllgggll', 'lggggglggggglgggggl', 'lllnlllllnlllllnlll', 'bbbbbbbbbbbbbbbbbbb', 'lllllllllllllllllll'];
  const ink: Record<string, string> = { o: DYES.oak, w: DYES.walnut, l: LINEN, g: '#4f8552', n: '#7a4a2c', b: DYES.woad };
  const roof = slopes(0.86, 0.66, eave, peak, 0.05, 0.05);
  return {
    seed: 7103,
    base: (b) => {
      glade(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), { ferns: [0.27, 0.42, 0.73], caps: [0.55], moss: 7 });
      b.use('#8f877b', { vary: 0.03, snow: 0.5 }).move(0, 0, (z0 + z1) / 2, () => loft(b, oblong(w + 0.05, z1 - z0 + 0.05, 0.02), [[0, -0.3], [0, 0.05], [-0.012, 0.062]]));
      rounds(b, [[0.0, 0.32, 0.062], [0.04, 0.45, 0.056], [-0.01, 0.57, 0.052]]);
      // Les deux tilleuls : le tronc, la fourche où dort l'ensouple.
      for (const s of [-1, 1]) {
        bole(b, [[s * (tx + 0.015), -0.14, tz], [s * (tx + 0.012), 0.03, tz], [s * tx, 0.24, tz], [s * (tx - 0.006), 0.66, tz - 0.005], [s * tx, 1.06, tz]], [0.105, 0.084, 0.064, 0.055, 0.056], { roots: 5, moss: 2 });
        for (const [q, x, y, z, r] of [[1, 0.06, 1.36, 0.12, 0.034], [-1, 0.03, 1.4, -0.14, 0.036]] as const) b.use(TRUNK.mid, { vary: 0.05, snow: 0.5 }).tube([[s * tx, 1.0, tz + q * 0.012], [s * (tx + 0.004), 1.14, tz + q * 0.056], [s * (tx + x), y, tz + z]], [r * 1.25, r, r * 0.5], 6);
      }
    },
    walls: (b) => {
      // Le bas, de planches debout ; la porte passe sous le métier.
      b.move(0, 0, (z0 + z1) / 2, () => {
        walls(b, w, z1 - z0, (len, side) => {
          staves(b, len, 0.055, () => floor2, side % 2 ? 6 : 9);
          b.use(TAR[0], { vary: 0.05, snow: 0.3 });
          timber(b, -len / 2, 0.08, len / 2, 0.08, 0.036, 0.018);
          for (const x of side === 0 ? [-0.24, 0.24] : side === 2 ? [-0.18, 0.18] : [0]) b.move(x, 0.13, 0.006, () => sash(b, 0.085, 0.14, { frame: TAR[2], round: true, lit: side !== 3, bars: [1, 1] }));
        });
        for (const x of [-1, 1]) b.use(STAVE[1], { vary: 0.03, snow: 0.3 }).move((x * w) / 2, 0, -(z1 - z0) / 2, () => b.lathe([[0.036, -0.2], [0.036, 0.09], [0.046, 0.1], [0.042, 0.13], [0.028, 0.14], [0.026, floor2]], 8));
      });
      // La galerie, ses têtes de poutres.
      wood(b, TAR, 0.4);
      b.move(0, floor2 - 0.005, -0.02, () => b.box(0.8, 0.028, 0.46, { bevel: 0 }));
      for (let k = 0; k < 6; k++) balk(b, [(k - 2.5) * 0.135, floor2 - 0.022, 0.0], [(k - 2.5) * 0.135, floor2 - 0.022, 0.235], 0.03, 0.03, STAVE);
      // La nef, au-dessus.
      b.move(0, 0, cy, () => walls(b, 0.62, 0.36, (len, side) => staves(b, len, floor2, side % 2 ? (x) => Math.max(eave, peak - 0.06 - (Math.abs(x) / 0.33) * (peak - eave)) : () => eave + 0.06, side % 2 ? 6 : 8)));
      for (const s of [-1, 1]) b.move(s * 0.31, 0.7, cy, () => b.turn((s * Math.PI) / 2, () => b.move(0, 0, 0.006, () => sash(b, 0.09, 0.15, { frame: TAR[2], round: true, lit: true, bars: [1, 1] }))));
    },
    roof: (b) => {
      b.move(0, 0, cy, () => {
        // Un premier toit ceint la nef, sauf devant ; le second monte droit.
        pans(0.94, 0.6, floor2 - 0.02, 0.55, 0.012, 0.6, 0.34).forEach((s, k) => { if (k) scales(b, s, { rows: 2, wide: 0.112, paint: shingled(b, TAR, { rows: 2, moss: 0.4, seed: k * 1.7 + 0.4 }) }); });
        roof.forEach((s, k) => scales(b, s, { rows: 6, wide: 0.112, paint: shingled(b, TAR, { rows: 6, collar: 5, deep: 1, moss: 0.3, seed: k * 2.1 + 0.8 }) }));
        for (const u of [0, 1]) verge(b, roof, u, 0.019, () => b.use(STAVE[1], { vary: 0.03, snow: 0.5 }));
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, 0]; }, 9, 0.027, () => b.use(TAR[1], { vary: 0.08 }));
        for (const q of [-1, 1]) b.move(q * 0.43, peak + 0.075, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => dragon(b, 0.85)));
      });
    },
    trade: (b) => {
      b.move(0, 0.055, z1 + 0.012, () => roundDoor(b, 0.112, { frame: TAR[1], sill: '#a49a8b', metal: GOLD, step: 0.12 }));
      // L'ensouple, d'une fourche à l'autre, et l'étoffe qui s'y enroule.
      log(b, [-0.56, beam, tz], [0.56, beam, tz], 0.034, STAVE[1], 9);
      b.use(LINEN, { vary: 0.02, snow: 0.6 }).move(-loomW / 2, beam, tz, () => b.roll(-Math.PI / 2, () => b.lathe([[0.034, 0], [0.056, 0.002], [0.056, loomW - 0.002], [0.034, loomW]], 10)));
      for (const s of [-1, 1]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(s * 0.36 - 0.02, beam, tz, () => b.roll(-Math.PI / 2, () => b.lathe([[0.034, 0], [0.043, 0.003], [0.043, 0.037], [0.034, 0.04]], 9)));
      // Ce qui est tissé : couleur par couleur, rang par rang.
      const [v0, v1] = [at(fell), 1];
      weave.forEach((line, r) => {
        const n = line.length;
        const [a, c] = [lerp(v1, v0, (r + 1) / weave.length), lerp(v1, v0, r / weave.length)];
        for (let i = 0; i < line.length;) {
          let j = i;
          while (line[j] === line[i]) j++;
          const quad = [web(i / n, a), web(j / n, a), web(j / n, c), web(i / n, c)];
          b.use(ink[line[i]], { vary: 0.025, snow: 0.2 }).face(quad).face([...quad].reverse().map(([x, y, z]): Vec3 => [x, y, z - 0.006]), 0.86);
          i = j;
        }
      });
      // Les fils de chaîne, tendus par des pierres percées.
      for (let k = 0; k < 21; k++) { const u = (k + 0.5) / 21; b.use(k % 2 ? LINEN : '#d9c49a', { vary: 0.03, snow: 0.1 }).tube([web(u, at(fell)), web(u, 0.02)], 0.0055, 3); }
      for (let k = 0; k < 7; k++) { const p = web((k + 0.5) / 7, -0.03); b.use(pick(b, FIELDSTONE), { vary: 0.06, snow: 0.3 }).move(p[0], p[1], p[2], () => b.size(1, 1, 0.65, () => b.lathe([[0, -0.036], [0.028, -0.026], [0.035, 0], [0.026, 0.026], [0, 0.034]], 8))); }
      // Les lisses, et le couteau de bois qui tasse la trame.
      for (const [y, out] of [[0.655, 0.05], [0.575, 0.03]]) { const p = web(0.5, at(y)); log(b, [-0.36, y, p[2] + out], [0.36, y, p[2] + out], 0.014, STAVE[0], 8); }
      for (const s of [-1, 1]) for (const y of [0.655]) balk(b, [s * 0.4, y - 0.01, tz], [s * 0.35, y - 0.01, 0.26], 0.022, 0.022, STAVE);
      b.use('#f3d9a0', { vary: 0.02, snow: 0.2 }).move(0.13, 0.7, 0.2, () => b.roll(-0.1, () => b.slab([[-0.17, -0.012], [0.1, -0.016], [0.16, 0], [0.1, 0.014], [-0.17, 0.012]], 0.012)));
      // Les longues étoffes qui sèchent : d'une perche haute au sol, de part et d'autre.
      for (const s of [-1, 1]) {
        const [hx, ly, lz] = [s * 0.625, 0.13, 0.43];
        log(b, [s * 0.4, 0.99, tz + 0.07], [s * 0.77, 0.96, tz + 0.03], 0.017, STAVE[1], 8);
        pole(b, [s * 0.75, -0.25, tz - 0.02], [s * 0.735, 0.99, tz + 0.02], 0.018, STAVE[0], { around: 6, tip: 'none' });
        for (const q of [-1, 1]) pole(b, [hx + q * 0.115, -0.25, lz + 0.01], [hx + q * 0.115, ly + 0.05, lz + 0.01], 0.013, STAVE[0], { around: 5 });
        log(b, [hx - 0.135, ly, lz], [hx + 0.135, ly, lz], 0.014, STAVE[1], 8);
        ([[-1, s < 0 ? DYES.oak : null], [1, s < 0 ? DYES.woad : DYES.elder]] as const).forEach(([q, dye]) => {
          const x = hx + q * 0.056;
          length3(b, (u, v) => [x + (u - 0.5) * 0.1, lerp(ly + 0.016, 0.995, v) - Math.sin(v * Math.PI) * 0.055, lerp(lz, tz + 0.07, v) + Math.sin(v * Math.PI) * 0.03], dye, 7);
        });
      }
    },
    decor: (b) => {
      // Trois bains, trois couleurs, et la hotte de feuilles.
      dyetub(b, -0.4, 0.3, 0.076, 0.15, DYES.oak);
      dyetub(b, -0.28, 0.46, 0.082, 0.14, DYES.woad);
      dyetub(b, -0.45, 0.5, 0.066, 0.12, DYES.elder);
      b.use(WOOD_PALE, { vary: 0.03, snow: 0.3 }).tube([[-0.31, 0.09, 0.45], [-0.2, 0.33, 0.5]], 0.01, 5);
      for (const [x, y, dye] of [[0.28, 0.054, DYES.birch], [0.375, 0.054, DYES.woad], [0.47, 0.054, DYES.walnut], [0.327, 0.134, DYES.oak], [0.422, 0.134, DYES.elder]] as const) b.move(0, 0, 0.33, () => b.turn(-0.12, () => bolt(b, x, y, 0, 0.26, 0.046, dye)));
      // Derrière, l'écorce de tilleul qui rouit puis sèche, en longs écheveaux.
      for (const x of [-0.3, 0.3]) pole(b, [x, -0.25, -0.62], [x, 0.4, -0.62], 0.018, WOOD_DARK, { around: 5 });
      log(b, [-0.36, 0.36, -0.62], [0.36, 0.36, -0.62], 0.014, STAVE[0], 8);
      for (let k = 0; k < 6; k++) { const x = (k - 2.5) * 0.095; const hue = ['#e3cf9f', DYES.birch, '#d6b980', DYES.walnut, '#e3cf9f', DYES.oak][k]; for (const z of [-0.64, -0.6]) b.use(hue, { vary: 0.05, snow: 0.3, sway: 0.012 }).tube([[x, 0.372, -0.62], [x, 0.3, z], [x, 0.1, z]], [0.02, 0.026, 0.017], 5); }
      stack(b, 0.6, -0.34, 0.12, 5, 0.85);
      // Les couronnes des tilleuls.
      for (const s of [-1, 1]) foliage(b, [[s * 0.53, 1.44, 0.24, 0.115, 0.85], [s * 0.5, 1.5, -0.03, 0.15, 0.85], [s * 0.62, 1.32, 0.09, 0.105, 0.85]], 100, { reach: 0.8, size: 0.1, high: '#a3cf5c' });
    },
  };
})();

const STEEL = ['#93a6b0', '#a3b5be', '#84979f'] as const;
/** Une poutrelle en I de longueur `l`, posée sur son aile, le long de z ; l'âme et les ailes se voient au bout. */
function girder(b: Builder, l: number, w = 0.07, h = 0.078, t = 0.013): void {
  const n = t * 0.55;
  const line: Flat[] = [[-w / 2, 0], [w / 2, 0], [w / 2, t], [n, t * 1.4], [n, h - t * 1.4], [w / 2, h - t], [w / 2, h], [-w / 2, h], [-w / 2, h - t], [-n, h - t * 1.4], [-n, t * 1.4], [-w / 2, t]];
  const tone = pick(b, STEEL);
  b.use(tone, { glow: 1, vary: 0.03, snow: 0.4 });
  for (let k = 0; k < 12; k++) { const [p, q] = [line[k], line[(k + 1) % 12]]; b.face([[p[0], p[1], l / 2], [p[0], p[1], -l / 2], [q[0], q[1], -l / 2], [q[0], q[1], l / 2]]); }
  for (const s of [1, -1]) for (const part of [[0, 1, 2, 11], [3, 4, 9, 10], [5, 6, 7, 8]]) b.use(mix(tone, '#ffffff', 0.35), { glow: 1, vary: 0.02, snow: 0.2 }).face((s > 0 ? part : [...part].reverse()).map((k): Vec3 => [line[k][0], line[k][1], (s * l) / 2]));
}
/** Le convertisseur : une poire de fonte rivetée, debout, le bec vers +x ; sa ceinture est à la couleur du joueur. */
function converter(b: Builder): void {
  const n = 16;
  const rings: ReadonlyArray<readonly [number, number, string]> = [[0.1, -0.255, IRON], [0.166, -0.215, '#223a39'], [0.196, -0.12, IRON], [0.203, -0.05, IRON], [0.203, 0.05, 'team'], [0.19, 0.13, IRON], [0.158, 0.21, IRON], [0.12, 0.28, '#3d4a43'], [0.1, 0.32, '#6e4a3a']];
  const at = (k: number, i: number, f = 1): Vec3 => { const [r, y] = rings[k]; const a = (i / n) * TAU; const lean = y > 0.05 ? ((y - 0.05) / 0.27) ** 1.6 * 0.05 : 0; return [Math.sin(a) * r * f + lean, y, Math.cos(a) * r * f]; };
  b.use('#223a39', { vary: 0.02, snow: 0.3 }).face(Array.from({ length: n }, (_, i) => at(0, n - i)));
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) {
    const hue = rings[k][2];
    if (hue === 'team') b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }); else b.use(hue, { vary: 0.03, snow: 0.3 });
    b.face([at(k - 1, i), at(k - 1, i + 1), at(k, i + 1), at(k, i)]);
  }
  // Les cercles rivetés, le bourrelet du bec, et ce qui bout dedans.
  for (const y of [-0.058, 0.044]) {
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, y, 0, () => b.lathe([[0.2, 0], [0.213, 0.003], [0.213, 0.014], [0.2, 0.017]], n));
    for (let k = 0; k < 8; k++) b.turn(((k + 0.5) / 8) * TAU, () => b.move(0, y + 0.0085, 0.214, () => b.box(0.014, 0.014, 0.008, { bevel: 0, middle: true })));
  }
  b.move(0.05, 0.32, 0, () => {
    b.use('#a85a38', { vary: 0.03, snow: 0 }).lathe([[0.1, -0.012], [0.12, 0], [0.12, 0.022], [0.092, 0.028]], n);
    hot(b, '#ffb24a');
    b.lathe([[0.092, 0.028], [0.076, -0.03]], n);
    hot(b, '#fff1bd');
    b.lathe([[0.078, -0.022], [0, -0.01]], n);
  });
}
/** Une meule de charbonnier : du bois qui couve sous la terre et la mousse, deux évents rouges au pied. */
function charcoalMound(b: Builder, x: number, z: number, r: number, h: number): void {
  b.move(x, 0, z, () => {
    b.use('#4e3a2b', { vary: 0.05, snow: 0.5 }).lathe([[r * 1.06, -0.25], [r, 0.02], [r * 0.9, h * 0.42], [r * 0.6, h * 0.8], [r * 0.24, h]], 13, { smooth: false, rough: 0.05 });
    for (let k = 0; k < 9; k++) { const [a, v] = [k * 2.4, (k % 3) / 3]; b.turn(a, () => b.move(0, h * (0.3 + v * 0.55), r * (0.93 - v * 0.42), () => b.pitch(0.95 - v * 0.35, () => pad(b, r * 0.34, 0.022)))); }
    for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * TAU; const [s, c] = [Math.sin(a), Math.cos(a)]; log(b, [s * r * 1.12, -0.05, c * r * 1.12], [s * r * 0.92, h * 0.36, c * r * 0.92], 0.02, pick(b, [TRUNK.mid, TRUNK.high]), 5); }
    hot(b, '#ff7a24');
    b.lathe([[r * 0.25, h - 0.004], [0, h + 0.012]], 9);
    for (const a of [-0.35, 0.55]) b.turn(a, () => b.move(0, 0.05, r * 0.985, () => b.face(disc(0.024, 0, 8).map(([p, q]): Vec3 => [p, q, 0.012]))));
  });
}

/** Industriel : l'aciérie au charbon de bois. La poire de fonte bascule entre deux tréteaux de bois découpé et verse sa coulée blanche ; la forêt fume à côté, en meules. */
const factory4: Craft = (() => {
  const [cx, cz, w, d, floor, eave, peak] = [-0.08, -0.36, 0.8, 0.3, 0.06, 0.58, 0.9];
  const face = cz + d / 2;
  const [gx, gw, gz, gp] = [-0.355, 0.41, 0.0, 1.08];
  const roof = slopes(w + 0.1, d + 0.14, eave - 0.02, peak, 0.01);
  const wing = slopes(0.42, gw + 0.14, eave - 0.01, gp, 0.008);
  const monitor = slopes(0.42, 0.22, peak + 0.07, peak + 0.19, 0.004);
  const planks = ['#c99a62', '#b98a55'];
  // La poire : son axe, l'angle dont elle est tournée, celui dont elle bascule, et le point d'où tombe l'acier.
  const [px, py, pz, yaw, tilt, s] = [0.215, 0.77, 0.05, 0.45, 1.78, 1.05];
  const lip = ((): Vec3 => { const [u, v] = [0.165 * s, 0.345 * s]; const x = u * Math.cos(tilt) + v * Math.sin(tilt); return [px + x * Math.cos(yaw), py - u * Math.sin(tilt) + v * Math.cos(tilt), pz + x * Math.sin(yaw)]; })();
  const track = lip[0] + 0.035;
  return {
    seed: 7104,
    base: (b) => {
      glade(b, (a) => 0.705 + 0.015 * Math.sin(a * 4 + 1), { ferns: [0.6, 0.74], caps: [0.68], soil: '#9a764c', moss: 6 });
      b.use('#8f877b', { vary: 0.03, snow: 0.5 });
      b.move(cx, 0, cz, () => loft(b, oblong(w, d, 0.015), [[0.02, -0.3], [0.02, 0.045], [0.004, floor]], false));
      b.move(gx, 0, (cz + gz) / 2, () => loft(b, oblong(gw, gz - cz, 0.015), [[0.02, -0.3], [0.02, 0.045], [0.004, floor]], false));
      deck(b, -0.05, 0.36, face + 0.02, 0.26, 0.026, 7, planks, 0.2);
      // La voie : des traverses, deux rails, un heurtoir.
      for (let k = 0; k < 7; k++) b.use(k % 2 ? TRUNK.mid : TRUNK.high, { vary: 0.08, snow: 0.7 }).move(track, 0.014, -0.02 + k * 0.088, () => b.box(0.19, 0.018, 0.036, { bevel: 0 }));
      for (const q of [-1, 1]) b.use(STEEL[0], { glow: 1, vary: 0.02, snow: 0.3 }).move(track + q * 0.056, 0.03, 0.245, () => b.box(0.013, 0.018, 0.62, { bevel: 0 }));
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => walls(b, w, d, (len, side) => {
        lap(b, floor, side % 2 ? peak - 0.03 : eave + 0.03, side % 2 ? 12 : 8, side % 2 ? (y) => Math.min(len / 2, (len / 2 + 0.06) * ((peak - y) / (peak - eave))) : () => len / 2, '#dcae6b');
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const q of [-1, 1]) timber(b, q * (len / 2 - 0.014), floor, q * (len / 2 - 0.014), eave, 0.03, 0.017);
        if (side === 0) return;
        for (const x of side === 2 ? [-0.3, 0, 0.3] : [0]) b.move(x, 0.17, 0.012, () => sash(b, 0.11, 0.24, { frame: LACE, lit: x === 0 || x > 0.2, round: true, bars: [1, 2], edge: 0.016 }));
      }));
      // La baie du four, derrière la poire : du noir, et du feu tout au fond.
      b.move(0.13, 0, face + 0.012, () => {
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        plate(b, arch(0.34, 0.47, 8, 0, floor), 0.016);
        b.use('#3a2018', { snow: 0, vary: 0 }).face(arch(0.29, 0.44, 8, 0, floor).map(([x, y]): Vec3 => [x, y, 0.0175]));
        hot(b, '#ff8a2e');
        b.face(arch(0.21, 0.27, 7, 0, floor + 0.01).map(([x, y]): Vec3 => [x, y, 0.0185]));
        hot(b, '#ffc766');
        b.face(arch(0.12, 0.16, 6, 0, floor + 0.01).map(([x, y]): Vec3 => [x, y, 0.0195]));
      });
      // L'aile du devant : son grand pignon, son soleil découpé.
      const deep = gz - face;
      b.move(gx, 0, gz, () => {
        lap(b, floor, gp - 0.03, 16, (y) => Math.min(gw / 2, (gw / 2 + 0.07) * ((gp - 0.02 - y) / (gp - eave))), '#dcae6b');
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        for (const q of [-1, 1]) timber(b, q * (gw / 2 - 0.014), floor, q * (gw / 2 - 0.014), eave, 0.03, 0.017);
        timber(b, -gw / 2, floor + 0.016, gw / 2, floor + 0.016, 0.03, 0.016);
        timber(b, -gw / 2 - 0.01, eave - 0.015, gw / 2 + 0.01, eave - 0.015, 0.034, 0.024);
        b.move(-0.12, 0.19, 0.012, () => sash(b, 0.085, 0.22, { frame: LACE, lit: true, round: true, bars: [1, 2], edge: 0.016 }));
        // Une roue dentée ajourée, au pignon : le signe de la maison.
        b.move(0, eave + 0.15, 0.014, () => {
          b.use(LACE, { vary: 0, snow: 0.2 });
          puck(b, 0.092, 0.02, 18);
          b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).face(round(0.07, 16).map(([x, y]): Vec3 => [-x, y, 0.0115]));
          b.use(LACE, { vary: 0, snow: 0.2 });
          for (let k = 0; k < 8; k++) b.roll((k * TAU) / 8, () => b.slab([[-0.014, 0.086], [0.014, 0.086], [0.01, 0.112], [-0.01, 0.112]], 0.018));
          for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4; timber(b, -Math.cos(a) * 0.075, -Math.sin(a) * 0.075, Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.009, 0.018); }
          puck(b, 0.024, 0.042, 10);
        });
      });
      for (const q of [-1, 1]) b.move(gx + (q * gw) / 2, 0, gz - deep / 2, () => b.turn((q * Math.PI) / 2, () => {
        lap(b, floor, eave + 0.03, 8, () => deep / 2, '#dcae6b');
        b.use(LACE, { vary: 0.02, snow: 0.3 });
        timber(b, (-q * deep) / 2 + q * 0.014, floor, (-q * deep) / 2 + q * 0.014, eave, 0.03, 0.017);
      }));
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        roof.forEach((q, k) => tiles(b, q, { rows: 5, wide: 0.076, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 5, moss: 0.3, seed: k * 1.9 + 0.5 }) }));
        for (const q of [-1, 1]) { const x = (q * (w + 0.1)) / 2 + q * 0.004; for (const t of [-1, 1]) { const [p, r]: Vec3[] = [[x, eave - 0.014, (t * (d + 0.14)) / 2], [x, peak + 0.01, 0]]; if (q * t > 0) lace(b, p, r, 4, 0.046); else lace(b, r, p, 4, 0.046); } }
        lace(b, [0.1, eave - 0.03, (d + 0.14) / 2 + 0.004], [(w + 0.1) / 2, eave - 0.03, (d + 0.14) / 2 + 0.004], 6, 0.045);
        // Le lanterneau : la chaleur sort par le faîte, entre des ouïes.
        b.move(0.24, 0, 0, () => {
          walls(b, 0.36, 0.13, (len, side) => {
            b.use('#5a2a1c', { vary: 0, snow: 0 }).face([[-len / 2, peak - 0.12, 0], [len / 2, peak - 0.12, 0], [len / 2, peak + 0.09, 0], [-len / 2, peak + 0.09, 0]]);
            if (side % 2) return;
            hot(b, '#ff9a3a');
            b.face([[-len / 2 + 0.01, peak - 0.03, 0.002], [len / 2 - 0.01, peak - 0.03, 0.002], [len / 2 - 0.01, peak + 0.07, 0.002], [-len / 2 + 0.01, peak + 0.07, 0.002]]);
            b.use(LACE, { vary: 0.02, snow: 0.3 });
            for (let k = 0; k <= 6; k++) { const x = (k / 6 - 0.5) * (len - 0.014); strip(b, x, peak - 0.04, x, peak + 0.075, 0.014, 0.008); }
          });
          monitor.forEach((q, k) => tiles(b, q, { rows: 2, wide: 0.07, thick: 0.012, under: '#2f4234', paint: shingled(b, GREEN, { rows: 2, moss: 0.3, seed: k + 0.3 }) }));
          coping(b, (f) => [(f - 0.5) * 0.42, peak + 0.196, 0], 4, 0.016, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
        });
      });
      b.move(gx, 0, gz - 0.13, () => {
        b.turn(Math.PI / 2, () => {
          wing.forEach((q, k) => tiles(b, q, { rows: 7, wide: 0.072, thick: 0.013, under: '#2f4234', paint: shingled(b, GREEN, { rows: 7, collar: 4, moss: 0.22, seed: k * 1.3 + 0.9 }) }));
          coping(b, (f) => [(f - 0.5) * 0.42, gp + 0.008, 0], 4, 0.02, () => b.use(LACE, { vary: 0.04, snow: 0.9 }));
        });
        b.move(0, 0, 0.214, () => {
          lace(b, [-gw / 2 - 0.07, eave - 0.005, 0], [0, gp + 0.012, 0], 7, 0.05);
          lace(b, [0, gp + 0.012, 0], [gw / 2 + 0.07, eave - 0.005, 0], 7, 0.05);
          b.use(LACE, { vary: 0.02, snow: 0.5 }).move(0, gp, 0, () => b.lathe([[0.011, -0.03], [0.009, 0.05], [0.017, 0.062], [0.005, 0.08], [0, 0.12]], 6));
        });
      });
      // Le dos de l'aile, au-dessus du grand toit.
      b.move(gx, 0, gz - 0.325, () => b.turn(Math.PI, () => lap(b, eave + 0.1, gp - 0.03, 7, (y) => (gw / 2 + 0.07) * ((gp - 0.02 - y) / (gp - eave)), '#dcae6b')));
      // La cheminée de la soufflerie.
      b.move(-0.02, 0, cz - 0.07, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0.046, 0.6], [0.04, 1.22], [0.068, 1.3], [0.072, 1.34], [0.04, 1.38], [0.034, 1.36], [0.034, 1.2]], 11);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.069, 1.3], [0.078, 1.305], [0.078, 1.33], [0.069, 1.335]], 11);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.043, 1.06], [0.048, 1.064], [0.047, 1.12], [0.041, 1.124]], 11);
      });
    },
    trade: (b) => {
      b.move(gx + 0.065, 0.06, gz + 0.008, () => roundDoor(b, 0.112, { frame: LACE, sill: '#b9a27c', metal: GOLD, step: 0.1 }));
      b.move(px, 0, pz, () => b.turn(-yaw, () => {
        // Deux tréteaux de sapin, leurs goussets en dentelle, leurs paliers.
        for (const q of [-1, 1]) b.move(0, 0, q * 0.285, () => {
          for (const x of [-1, 1]) { b.use(LACE, { vary: 0.03, snow: 0.4 }); bar(b, [x * 0.2, -0.28, 0], [x * 0.028, py - 0.03, 0], 0.044, 0.05, [0, 0, 1]); }
          b.use(LACE, { vary: 0.03, snow: 0.4 });
          bar(b, [-0.145, 0.2, 0], [0.145, 0.2, 0], 0.034, 0.034);
          for (const x of [-1, 1]) bar(b, [x * 0.13, 0.215, 0], [x * 0.012, 0.44, 0], 0.022, 0.022, [0, 0, 1]);
          b.use(GOLD, { glow: 1, vary: 0.02, snow: 0.3 }).move(0, py, 0, () => b.box(0.1, 0.09, 0.062, { bevel: 0.014, middle: true }));
        });
        b.use(IRON, { vary: 0.02, snow: 0.3 }).tube([[0, py, -0.34], [0, py, 0.36]], 0.03, 9);
        // La roue dentée qui la fait basculer.
        b.move(0, py, 0.345, () => {
          b.use('#d08a3c', { glow: 1, vary: 0.02, snow: 0.3 });
          puck(b, 0.086, 0.026, 16);
          for (let k = 0; k < 10; k++) b.roll((k * TAU) / 10, () => b.slab([[-0.013, 0.08], [0.013, 0.08], [0.009, 0.104], [-0.009, 0.104]], 0.024));
          b.use(IRON, { vary: 0, snow: 0.2 });
          puck(b, 0.05, 0.03, 14);
          b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 });
          puck(b, 0.022, 0.044, 9);
        });
        b.move(0, py, 0, () => b.roll(-tilt, () => b.size(s, s, s, () => converter(b))));
      }));
      // La coulée, blanche, et sa gerbe.
      const foot: Vec3 = [track, 0.19, lip[2] + 0.02];
      hot(b, '#fff3c6');
      b.tube([[lip[0] - 0.045, lip[1] + 0.05, lip[2] - 0.02], [lip[0], lip[1] + 0.018, lip[2]], [lip[0] + 0.024, lip[1] - 0.06, lip[2] + 0.01], [track, lip[1] - 0.17, foot[2]], foot], [0.032, 0.03, 0.024, 0.02, 0.026], 8);
      for (let k = 0; k < 14; k++) {
        const a = k * 2.4;
        const [o, l]: [Vec3, number] = k < 8 ? [[foot[0], foot[1] + 0.015, foot[2]], 0.09 + b.random() * 0.06] : [[lip[0], lip[1] + 0.02, lip[2]], 0.07 + b.random() * 0.05];
        hot(b, k % 3 ? '#ffd873' : '#ffb03a');
        b.blade(o, [Math.cos(a), 0.55 + b.random() * 0.8, Math.sin(a)], l, 0.013, [0, 0.4, 1], 1, 0, 0.02);
      }
      // La poche sur son wagonnet, puis les lingots qui passent du blanc au gris.
      b.move(track, 0.048, foot[2], () => {
        for (const x of [-1, 1]) for (const z of [-0.05, 0.05]) b.use('#3b4a4c', { vary: 0.03, snow: 0.2 }).move(x * 0.056, 0.022, z, () => b.turn(Math.PI / 2, () => puck(b, 0.03, 0.016, 8)));
        b.use(IRON, { vary: 0.03, snow: 0.3 }).move(0, 0.034, 0, () => b.box(0.13, 0.02, 0.17, { bevel: 0 }));
        b.use('#4a5553', { vary: 0.02, snow: 0.2 }).lathe([[0.05, 0.05], [0.078, 0.07], [0.09, 0.15], [0.096, 0.155], [0.096, 0.168], [0.078, 0.168], [0.074, 0.14]], 13);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.083, 0.1], [0.09, 0.103], [0.092, 0.114], [0.086, 0.117]], 13);
        hot(b, '#ffe08a');
        b.lathe([[0.077, 0.148], [0, 0.152]], 13);
      });
      b.move(track, 0.048, 0.42, () => {
        for (const x of [-1, 1]) for (const z of [-0.06, 0.06]) b.use('#3b4a4c', { vary: 0.03, snow: 0.2 }).move(x * 0.056, 0.02, z, () => b.turn(Math.PI / 2, () => puck(b, 0.028, 0.016, 8)));
        b.use(TRUNK.high, { vary: 0.05, snow: 0.4 }).move(0, 0.03, 0, () => b.box(0.15, 0.022, 0.21, { bevel: 0 }));
        for (const [z, hue, lit] of [[-0.065, '#ffc45a', 2], [0, '#ff8636', 2], [0.065, '#c2502e', 2]] as const) b.use(hue, { glow: lit, vary: 0, snow: 0 }).move(0, 0.052, z, () => b.box(0.11, 0.042, 0.046, { bevel: 0.006, taper: 0.84 }));
      });
      // Ce qui en sort : des poutrelles, bouts vers la route.
      b.move(0.2, 0.016, 0.45, () => b.turn(0.16, () => {
        for (const z of [-0.11, 0.11]) b.use(TRUNK.high, { vary: 0.06, snow: 0.5 }).move(0, 0, z, () => b.box(0.31, 0.026, 0.034, { bevel: 0 }));
        for (const [x, y] of [[-0.1, 0], [-0.02, 0], [0.06, 0], [-0.06, 1], [0.02, 1], [-0.02, 2]]) b.move(x + 0.02, 0.026 + y * 0.079, (b.random() - 0.5) * 0.03, () => girder(b, 0.34));
      }));
      // Le marteau à came : la roue pousse la queue, la tête retombe sur l'enclume.
      b.move(-0.47, 0, 0.27, () => b.turn(0.32, () => {
        b.use('#caa06c', { vary: 0.04, snow: 0.5 }).move(0, -0.1, 0, () => b.box(0.4, 0.128, 0.16, { bevel: 0 }));
        for (const z of [-0.052, 0.052]) { b.use(LACE, { vary: 0.03, snow: 0.4 }).move(-0.015, 0.02, z, () => b.box(0.045, 0.2, 0.026, { bevel: 0, taper: 0.8 })); }
        b.use(TRUNK.high, { vary: 0.03, snow: 0.4 });
        bar(b, [-0.13, 0.145, 0], [0.15, 0.215, 0], 0.036, 0.04);
        b.use(IRON, { vary: 0.03, snow: 0.3 }).move(0.145, 0.16, 0, () => b.roll(0.24, () => b.box(0.064, 0.115, 0.07, { bevel: 0.01, middle: true })));
        b.use('#5e6a6c', { glow: 1, vary: 0.03, snow: 0.3 }).move(0.16, 0.026, 0, () => b.box(0.08, 0.05, 0.08, { bevel: 0.01, taper: 0.8 }));
        hot(b, '#ff9238');
        b.move(0.16, 0.076, 0, () => b.box(0.075, 0.018, 0.034, { bevel: 0 }));
        b.move(-0.15, 0.1, 0.0, () => {
          b.use('#a8794a', { vary: 0.03, snow: 0.4 });
          puck(b, 0.062, 0.05, 13);
          for (let k = 0; k < 4; k++) b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).roll((k * TAU) / 4 + 0.35, () => b.move(0, 0.074, 0, () => b.box(0.026, 0.036, 0.044, { bevel: 0, middle: true })));
          b.use(IRON, { vary: 0, snow: 0.2 });
          puck(b, 0.018, 0.12, 8);
        });
      }));
    },
    decor: (b) => {
      charcoalMound(b, 0.565, -0.25, 0.165, 0.33);
      // Le charbon de bois, en tas contre la halle.
      b.move(0.28, 0, -0.585, () => { b.use('#322c26', { vary: 0.03, snow: 0.5 }).lathe([[0.13, -0.1], [0.12, 0.01], [0.07, 0.07], [0, 0.1]], 9, { rough: 0.12, smooth: false }); for (let k = 0; k < 7; k++) b.use(k % 2 ? '#40382f' : '#544a3f', { vary: 0.06, snow: 0.4 }).move(Math.cos(k * 2.4) * 0.08, 0.05 + (k % 3) * 0.012, Math.sin(k * 2.4) * 0.07, () => b.ball(0.026, 0.02, 0.024, { detail: 0 })); });
      b.move(-0.12, 0, -0.565, () => b.turn(Math.PI, () => billets(b, 0.42, 0.28)));
      stack(b, -0.63, -0.1, 0.05, 5, 0.85);
    },
  };
})();

/** Les tons des cuves et des tuyaux, et ceux, plus francs, de ce qui sort du moule. */
const PASTEL = { mint: MINT, rose: '#f3b0ae', butter: '#f7dc8c', sky: '#9ccbe8', lilac: '#cbb4e4' } as const;
const PLASTIC = ['#ff8f7a', '#ffd23f', '#4fc3b0', '#6aa8f0', '#f28cc0'] as const;
const painted5 = (b: Builder, hue: string, snow = 0.4): void => void b.use(hue, { vary: 0.012, snow });
/** Une colonne à distiller : viroles peintes de deux tons, cercles de chrome, calotte ronde. */
function column(b: Builder, x: number, z: number, r: number, h: number, hue: string, ours = -1): void {
  b.move(x, 0, z, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.4 }).lathe([[r * 1.32, -0.25], [r * 1.32, 0.05], [r, 0.07]], 12);
    const cuts = [0.07, 0.3, 0.42, 0.64, 0.76, 1].map((f) => lerp(0.07, h - r * 0.8, (f - 0.07) / 0.93));
    cuts.forEach((y, k) => { if (!k) return; if (k === ours) b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }); else painted5(b, k % 2 ? hue : SHELLAC); b.lathe([[r, cuts[k - 1]], [r, y]], 12); });
    painted5(b, hue, 0.8);
    b.lathe([[r, h - r * 0.8], [r * 0.86, h - r * 0.36], [r * 0.5, h - r * 0.08], [0, h]], 12);
    b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 });
    for (const y of cuts.slice(1)) b.move(0, y, 0, () => b.lathe([[r, -0.009], [r + 0.01, 0], [r, 0.009]], 12));
  });
}
/** Une sphère de stockage sur ses jambes ; sa ceinture est à la couleur du joueur, ou d'un autre ton. */
function sphere5(b: Builder, x: number, z: number, y: number, r: number, hue: string, belt: string | null, legs = 5): void {
  b.move(x, 0, z, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.3 });
    for (let k = 0; k < legs; k++) { const a = ((k + 0.5) / legs) * TAU; b.tube([[Math.sin(a) * r * 1.02, -0.2, Math.cos(a) * r * 1.02], [Math.sin(a) * r * 0.9, y - r * 0.25, Math.cos(a) * r * 0.9]], 0.0135, 5); }
    b.move(0, y, 0, () => {
      const row = (from: number, to: number, n = 2): Flat[] => Array.from({ length: n + 1 }, (_, k): Flat => { const a = lerp(from, to, k / n); return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r]; });
      painted5(b, SHELLAC); b.lathe(row(-Math.PI / 2, -0.3, 2), 14);
      if (belt) painted5(b, belt); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
      b.lathe(row(-0.3, 0.3), 14);
      painted5(b, hue, 0.9); b.lathe(row(0.3, Math.PI / 2, 3), 14);
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 });
      for (const a of [-0.3, 0.3]) b.move(0, Math.sin(a) * r, 0, () => b.lathe([[Math.cos(a) * r, -0.006], [Math.cos(a) * r + 0.009, 0], [Math.cos(a) * r, 0.008]], 14));
      b.lathe([[r * 0.24, r * 0.97], [r * 0.24, r * 1.08], [0, r * 1.1]], 9);
    });
  });
}
/** Un tuyau peint, ses brides claires aux deux bouts. */
function duct(b: Builder, path: readonly Vec3[], r: number, hue: string): void {
  painted5(b, hue, 0.6);
  b.tube(path, r, 7);
  b.use(SHELLAC, { vary: 0, snow: 0.4 });
  for (const [p, q] of [[path[0], path[1]], [path[path.length - 1], path[path.length - 2]]]) b.tube([along(p, q, 0.02), along(p, q, 0.02 + 0.026 / size(sub(q, p)))], r * 1.45, 7);
}
/** Un bac rond de granulés. */
function pellets(b: Builder, x: number, z: number, r: number, hue: string): void {
  b.move(x, 0.02, z, () => {
    painted5(b, SHELLAC); b.lathe([[r * 0.86, -0.06], [r, 0.075], [r * 1.06, 0.09], [r * 0.9, 0.086]], 11);
    b.use(mix(hue, '#6a3a3a', 0.12), { vary: 0, snow: 0.3 }).lathe([[r * 0.93, 0.076], [r * 0.5, 0.108], [0, 0.124]], 11);
    for (let k = 0; k < 7; k++) { const [a, f] = [k * 2.4, Math.sqrt((k + 0.4) / 7) * 0.8]; b.use(mix(hue, '#ffffff', (k % 3) * 0.16), { vary: 0.03, snow: 0.2 }).move(Math.cos(a) * r * f, 0.124 - f * f * 0.04, Math.sin(a) * r * f, () => b.ball(0.0155, 0.014, 0.0155, { detail: 0 })); }
  });
}
/** Un canard de bain, jaune et creux : ce que devient la résine. */
function duck(b: Builder, s: number): void {
  b.size(s, s, s, () => {
    painted5(b, '#ffd23f', 0.3);
    b.move(0, 0.05, 0, () => b.ball(0.062, 0.05, 0.082, { detail: 1 }));
    b.move(0, 0.128, 0.042, () => b.ball(0.042, 0.042, 0.042, { detail: 1 }));
    b.tube([[0, 0.07, -0.05], [0, 0.1, -0.095]], [0.036, 0.006], 6);
    painted5(b, '#ff8a3c', 0.1);
    b.move(0, 0.12, 0.085, () => b.ball(0.02, 0.008, 0.022, { detail: 0 }));
    for (const q of [-1, 1]) b.use('#33231b', { snow: 0, vary: 0 }).move(q * 0.026, 0.142, 0.074, () => b.ball(0.008, 0.009, 0.006, { detail: 0 }));
  });
}

/** Atomique : la distillerie de résine. Sous trois portiques de séquoia, ouverts au vent, les colonnes pastel percent la charpente ; la gomme du pin entre d'un côté, le plastique sort de l'autre. */
const factory5: Craft = (() => {
  const [half, peak, z0, mid, z1] = [0.54, 1.2, -0.5, -0.17, 0.12];
  const roof = aframe(half - 0.02, 0.02, peak - 0.01, z0, mid, 0.03);
  const wide = (y: number): number => (half - 0.02) * (1 - (y - 0.02) / (peak - 0.03)) - 0.012;
  const slope = (y: number): number => half * (1 - y / peak);
  const [gx, gz] = [-0.49, 0.2];
  return {
    seed: 7105,
    base: (b) => {
      glade(b, (a) => 0.705 + 0.01 * Math.sin(a * 3), { ferns: [0.42, 0.55, 0.8], caps: [0.47], soil: '#93744d', moss: 8 });
      b.use('#e2d6bd', { vary: 0.02, snow: 0.6 }).move(0.02, 0, 0.08, () => loft(b, oblong(1.16, 0.5, 0.12, 4), [[0, -0.2], [0, 0.044], [-0.01, 0.05]]));
      b.use(REDWOOD[1], { vary: 0.02, snow: 0.6 }).move(0, 0, (z0 + mid) / 2, () => loft(b, oblong(half * 2 - 0.02, mid - z0, 0.02), [[0, -0.3], [0, 0.042], [-0.008, 0.05]]));
      rounds(b, [[-0.06, 0.45, 0.085], [-0.1, 0.6, 0.068]], 0.012, '#c98a5e', '#7a3f28');
    },
    walls: (b) => {
      // La salle des commandes, au fond, derrière son pignon de verre.
      b.move(0, 0, mid - 0.012, () => gable(b, 0.05, peak - 0.07, wide, [0.42, 0.76], 6, { lit: (r, k) => (r === 0 && k % 2 === 0) || (r === 1 && k === 3) }));
      b.move(0, 0, z0 + 0.03, () => b.turn(Math.PI, () => {
        staves(b, wide(0.05) * 2, 0.05, (x) => Math.max(0.055, peak - 0.07 - Math.abs(x) * (peak / (half - 0.02))), 11, REDWOOD);
        for (const [x, y] of [[-0.16, 0.26], [0.16, 0.26], [0, 0.62]]) b.move(x, y, 0.006, () => sash(b, 0.13, 0.16, { frame: SHELLAC, lit: x >= 0, bars: [1, 0] }));
      }));
      b.move(-0.06, 0.05, mid + 0.002, () => portDoor(b, 0.115));
    },
    roof: (b) => {
      roof.forEach((s, k) => {
        tiles(b, s, { rows: 10, wide: 0.1, thick: 0.016, under: '#4b3322', paint: shingled(b, CEDAR, { rows: 10, moss: 0.4, seed: k * 2 + 0.7 }) });
        banded(b, s, k ? 0.22 : 0.2, k ? 0.8 : 0.78);
      });
      // Les portiques : deux arbalétriers croisés au faîte, un entrait, et les pannes qui les lient.
      for (const z of [z1, mid + 0.035, z0]) {
        for (const s of [-1, 1]) { wood(b, REDWOOD, 0.6); const over5 = 0.09; bar(b, [s * (half + 0.012), -0.12, z + s * 0.012], [-s * half * over5, peak * (1 + over5), z + s * 0.012], 0.034, 0.052, [0, 0, 1]); b.use(SHELLAC, { vary: 0, snow: 0.4 }).move(s * (half + 0.004), 0.0, z + s * 0.012, () => b.box(0.06, 0.075, 0.056, { bevel: 0.006 })); }
        if (z !== z0) { wood(b, REDWOOD, 0.6); bar(b, [-slope(0.86), 0.86, z], [slope(0.86), 0.86, z], 0.028, 0.036); }
      }
      for (const s of [-1, 1]) for (const y of [0.31, 0.93]) { wood(b, REDWOOD, 0.6); bar(b, [s * slope(y), y, mid], [s * slope(y), y, z1 + 0.05], 0.026, 0.026); }
      b.use(REDWOOD[1], { vary: 0.03, snow: 0.8 }).tube([[0, peak + 0.01, z0 - 0.03], [0, peak + 0.01, z1 + 0.06]], 0.018, 5);
      for (const x of [-0.1, 0.1]) { b.use(SHELLAC, { vary: 0, snow: 0 }).tube([[x, 0.86, z1], [x, 0.76, z1]], 0.004, 3); globe(b, x, 0.735, z1, 0.03); }
    },
    trade: (b) => {
      // Les trois colonnes, et la grande crosse qui passe par-dessus le faîte.
      column(b, -0.265, -0.02, 0.074, 1.42, PASTEL.mint, 4);
      column(b, 0.225, -0.03, 0.064, 1.14, PASTEL.rose);
      column(b, 0.36, 0.015, 0.048, 0.76, PASTEL.butter);
      duct(b, [[-0.265, 1.4, -0.02], [-0.262, 1.48, -0.02], [-0.2, 1.545, -0.02], [-0.06, 1.55, -0.024], [0.1, 1.5, -0.028], [0.2, 1.38, -0.03], [0.225, 1.24, -0.03], [0.225, 1.12, -0.03]], 0.024, PASTEL.sky);
      duct(b, [[0.225, 0.62, 0.02], [0.24, 0.62, 0.1], [0.3, 0.6, 0.115], [0.355, 0.56, 0.1], [0.36, 0.55, 0.05]], 0.017, PASTEL.lilac);
      duct(b, [[0.36, 0.74, 0.015], [0.362, 0.83, 0.02], [0.41, 0.88, 0.05], [0.49, 0.84, 0.09], [0.52, 0.74, 0.11], [0.52, 0.53, 0.11]], 0.019, PASTEL.rose);
      perch(b, -0.265, 1.02, -0.02, 0.135, 0.074, { rail: 0.075 });
      // Les sphères.
      sphere5(b, 0.52, 0.11, 0.37, 0.158, PASTEL.sky, null);
      sphere5(b, 0.555, -0.25, 0.26, 0.108, PASTEL.butter, PASTEL.rose, 4);
      duct(b, [[0.545, 0.26, -0.14], [0.55, 0.265, -0.1], [0.545, 0.3, -0.05], [0.535, 0.33, -0.02]], 0.017, PASTEL.mint);
      // L'alambic : un ballon de verre plein de résine, un feu dessous, un col de cygne vers la première colonne.
      b.move(gx, 0, gz, () => {
        for (let k = 0; k < 4; k++) { const a = ((k + 0.5) / 4) * TAU; b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[Math.sin(a) * 0.12, -0.1, Math.cos(a) * 0.12], [Math.sin(a) * 0.09, 0.2, Math.cos(a) * 0.09]], 0.011, 5); }
        b.use(SHELLAC, { vary: 0, snow: 0.3 }).move(0, 0.02, 0, () => b.lathe([[0.05, 0], [0.044, 0.045], [0.03, 0.05]], 10));
        hot(b, '#ffb23c');
        b.move(0, 0.066, 0, () => b.lathe([[0.03, 0], [0.036, 0.02], [0, 0.075]], 8));
        b.use('#e8952c', { glow: 1, vary: 0, snow: 0 }).move(0, 0.29, 0, () => b.lathe([[0, -0.13], [0.075, -0.106], [0.121, -0.045], [0.13, 0.012], [0.119, 0.054]], 14));
        b.use('#ffcf70', { glow: 1, vary: 0, snow: 0 }).move(0, 0.344, 0, () => b.lathe([[0.119, 0], [0.108, 0.02]], 14));
        b.use('#dff1ee', { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.29, 0, () => b.lathe([[0.108, 0.074], [0.066, 0.112], [0.036, 0.135], [0.03, 0.19]], 14));
        for (const [p, y, q] of [[0.06, 0.29, 0.116], [-0.05, 0.25, 0.115], [0.0, 0.325, 0.126]]) b.use('#ffe0a0', { glow: 1, vary: 0, snow: 0 }).move(p, y, q, () => b.ball(0.012, 0.012, 0.006, { detail: 0 }));
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.2, 0, () => b.lathe([[0.108, 0], [0.12, 0.004], [0.124, 0.014], [0.116, 0.018]], 14));
      });
      duct(b, [[gx, 0.46, gz], [gx, 0.56, gz], [gx + 0.03, 0.64, gz - 0.02], [gx + 0.09, 0.66, gz - 0.07], [gx + 0.155, 0.6, gz - 0.13], [-0.3, 0.52, -0.0]], 0.022, PASTEL.rose);
    },
    decor: (b) => {
      // Le pin gemmé : trois godets sur l'écorce, un fil d'ambre au-dessous de chaque entaille.
      const [px, pz] = [-0.59, -0.27];
      sequoia(b, px, pz, 0.046, 0.94, 1.38, 0.145, 3);
      for (const [y, a, k] of [[0.34, 0.1, 0], [0.5, 0.75, 1], [0.64, -0.2, 4]] as const) b.move(px, y, pz, () => b.turn(a, () => {
        for (const q of [-1, 1]) b.use('#ffcf7a', { vary: 0, snow: 0 }).move(0, 0.05, 0.056, () => b.roll(q * 0.7, () => b.box(0.05, 0.008, 0.008, { bevel: 0, middle: true })));
        b.use('#f0a030', { glow: 1, vary: 0, snow: 0 }).tube([[0, 0.045, 0.06], [0, 0.0, 0.068]], 0.005, 4);
        painted5(b, PLASTIC[k]); b.move(0, -0.035, 0.074, () => b.lathe([[0.016, 0], [0.026, 0.036], [0.02, 0.036]], 9));
      }));
      // La sortie : un bec, des bacs de granulés, et ce que l'on en moule.
      duct(b, [[0.52, 0.3, 0.255], [0.52, 0.3, 0.31], [0.505, 0.285, 0.345], [0.49, 0.24, 0.36], [0.488, 0.19, 0.362]], 0.02, PASTEL.mint);
      ([[0.49, 0.37], [0.36, 0.46], [0.2, 0.505]] as const).forEach(([x, z], k) => pellets(b, x, z, 0.066 - k * 0.002, PLASTIC[[0, 2, 1][k]]));
      b.move(0.285, 0.02, 0.33, () => { painted5(b, PLASTIC[3]); b.lathe([[0.034, 0], [0.046, 0.075], [0.052, 0.078], [0.05, 0.086], [0.038, 0.08], [0.032, 0.02]], 11); painted5(b, PLASTIC[4]); b.move(0, 0.038, 0, () => b.lathe([[0.036, 0.03], [0.047, 0.075], [0.053, 0.078], [0.051, 0.086], [0.038, 0.08], [0.0, 0.05]], 11)); });
      b.move(-0.33, 0.02, 0.44, () => b.turn(0.5, () => duck(b, 1.05)));
      // Une chaise coque et un ballon, frais démoulés.
      b.move(-0.47, 0.02, 0.45, () => b.turn(0.35, () => {
        const seat: Spot = (u, v) => [(u - 0.5) * (0.11 - 0.02 * v), 0.065 + 0.12 * Math.max(0, v) ** 2.2, 0.06 - v * 0.12];
        shell(b, seat, 3, 4, 0.008, () => painted5(b, PLASTIC[0]), () => painted5(b, PLASTIC[0]));
        for (const s of [-1, 1]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[s * 0.05, -0.02, 0.06], [s * 0.03, 0.062, 0.01], [s * 0.05, -0.02, -0.05]], 0.0055, 4);
      }));
      fern(b, 0.62, 0.3, 0.8); fern(b, -0.2, 0.62, 0.7);
      rock(b, 0.42, 0.02, -0.55, 0.055);
    },
  };
})();

/** Les eaux des prismes : le cœur, le corps, la pointe. */
const WATERS = { dew: ['#3fd8f0', '#74d8f4', '#dcf9ff'], lilac: ['#ab78f5', '#c4a0fa', '#eee0ff'], rose: ['#ff78a6', '#fb9fbf', '#ffe0ea'], honey: ['#ffac2e', '#ffc95c', '#ffeeb4'], leaf: ['#45dc92', '#86e8b4', '#dcffe9'] } as const;
type Water = readonly [string, string, string];
/** Un prisme taillé, le pied en y = 0 : le cœur luit au pied, chaque pan a son ton, la pointe est presque blanche. `cut` : une table au lieu d'une pointe. */
function gem(b: Builder, n: 4 | 5 | 8, r: number, h: number, [low, mid, high]: Water, o: { spin?: number; skew?: number; cut?: boolean; edges?: boolean } = {}): void {
  const { spin = 0.4, skew = 0.3, cut = false, edges = false } = o;
  const at = (i: number, q: number, y: number): Vec3 => { const a = spin + (i / n) * TAU; return [Math.sin(a) * q, y, Math.cos(a) * q]; };
  const knee = (i: number): number => h * ((cut ? 0.84 : 0.72) + (cut ? 0 : 0.07) * Math.cos(spin + (i / n) * TAU + 0.8));
  const tip: Vec3 = [r * skew, h, -r * skew * 0.5];
  const tones = [0.12, 0.72, 0.36, 0.95, 0.24, 0.82, 0.5, 1];
  for (let i = 0; i < n; i++) {
    b.use(low, { glow: 3, vary: 0, snow: 0 }).face([at(i, r * 0.6, 0), at(i + 1, r * 0.6, 0), at(i + 1, r, h * 0.17), at(i, r, h * 0.17)]);
    const [half, waist] = [h * (0.4 + 0.06 * (i % 2)), h * (0.4 + 0.06 * ((i + 1) % 2 && i + 1 < n ? 1 : 0))];
    b.use(mix(mix(low, mid, 0.3), high, tones[i % 8] * 0.42), { glow: 1, vary: 0, snow: 0.05 }).face([at(i, r, h * 0.17), at(i + 1, r, h * 0.17), at(i + 1, r * 0.975, waist), at(i, r * 0.975, half)]);
    b.use(mix(mid, high, tones[i % 8] * 0.75), { glow: 1, vary: 0, snow: 0.05 }).face([at(i, r * 0.975, half), at(i + 1, r * 0.975, waist), at(i + 1, r * 0.94, knee(i + 1)), at(i, r * 0.94, knee(i))]);
    b.use(mix(mid, high, 0.35 + 0.65 * tones[(i + 3) % 8]), { glow: 1, vary: 0, snow: 0.1 });
    if (cut) b.face([at(i, r * 0.94, knee(i)), at(i + 1, r * 0.94, knee(i + 1)), at(i + 1, r * 0.62, h), at(i, r * 0.62, h)]);
    else b.face([at(i, r * 0.94, knee(i)), at(i + 1, r * 0.94, knee(i + 1)), tip]);
    if (edges && i % 2 === 0) { const w = 0.05; b.use(high, { glow: 3, vary: 0, snow: 0 }).face([at(i - w, r * 1.006, h * 0.17), at(i + w, r * 1.006, h * 0.17), at(i + w, r * 0.947, knee(i)), at(i - w, r * 0.947, knee(i))]); }
  }
  if (cut) b.use(high, { glow: 1, vary: 0, snow: 0.3 }).face(Array.from({ length: n }, (_, i) => at(i, r * 0.62, h)));
}

/** Étoiles : le verger de lumière. L'arbre boit la clarté du sol, une sève qui luit la monte aux branches, et l'on y greffe des prismes qui mûrissent comme des poires. */
const factory6: Craft = (() => {
  const cz = -0.13;
  const line = (v: number): Flat => [0.29 - 0.17 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5) + 0.225 * Math.max(0, v - 0.72), 0.02 + v * 0.55];
  // Les branches : l'angle, la hauteur de l'épaule, la portée, puis le fruit.
  const arms: ReadonlyArray<readonly [number, number, number, 4 | 5 | 8, number, number, Water]> = [
    [0.86, 0.83, 0.5, 5, 0.078, 0.36, WATERS.rose], [-0.86, 0.87, 0.51, 8, 0.076, 0.38, WATERS.dew],
    [1.72, 0.95, 0.53, 8, 0.074, 0.38, WATERS.honey], [-1.72, 0.92, 0.53, 4, 0.08, 0.38, WATERS.lilac],
    [2.62, 1.04, 0.48, 4, 0.076, 0.34, WATERS.leaf], [-2.62, 1.06, 0.48, 5, 0.076, 0.34, WATERS.honey],
  ];
  const limb = ([a, y, far]: (typeof arms)[number]): Vec3[] => ([[0.1, 0.38], [0.2, 0.6], [0.32, lerp(0.6, y, 0.82)], [far - 0.07, y], [far, y - 0.05], [far + 0.004, y - 0.115]] as const).map(([q, h]): Vec3 => [Math.sin(a) * q, h, Math.cos(a) * q]);
  const girth = [0.05, 0.043, 0.034, 0.025, 0.019, 0.015];
  return {
    seed: 7106,
    base: (b) => {
      mossy(b, (a) => 0.69 + 0.012 * Math.sin(a * 4 + 0.6));
      spores(b, 0.65, 6);
      for (let k = 0; k < 3; k++) b.use(ALIVE[k], { vary: 0.04, snow: 0.7 }).move((k - 1) * 0.016, 0.03, 0.24 + k * 0.09, () => b.size(1.45, 1, 0.46, () => b.lathe([[0.1, -0.05], [0.1, 0.008], [0.09, 0.016], [0, 0.018]], 12)));
      // Les racines s'étalent, et laissent le seuil libre.
      for (let k = 0; k < 8; k++) { const a = 0.72 + (k / 7) * (TAU - 1.44); const [s, c] = [Math.sin(a), Math.cos(a)]; b.use(mix(pick(b, ALIVE), MOSS[1], 0.2), { vary: 0.04, snow: 0.5 }).tube([[s * 0.2, 0.2, cz + c * 0.2], [s * 0.32, 0.08, cz + c * 0.32], [s * 0.46, -0.05, cz + c * 0.46]], [0.05, 0.038, 0.012], 5); }
    },
    walls: (b) => b.move(0, 0, cz, () => {
      b.use('#d6ad7a', { vary: 0.01, snow: 0.3 }).lathe([0, 0.2, 0.42, 0.65, 0.85, 1].map((v): Flat => { const [r, y] = line(v); return [r * 0.95, v ? y : -0.15]; }), 18);
      const near = (k: number, n: number): boolean => Math.abs(((k / n + 0.03 + 0.5) % 1) - 0.5) < 0.1;
      braid(b, 9, line, 0.13, (v) => 0.04 - 0.014 * v, { steps: 6, from: (k) => (near(k, 9) ? 0.52 : 0), spin: 0.03 });
      for (const [u, y, r, lit] of [[0.2, 0.25, 0.05, 1], [0.5, 0.27, 0.056, 1], [0.8, 0.25, 0.05, 1]] as const) b.turn(u * TAU, () => b.move(0, y, line((y - 0.02) / 0.55)[0] + 0.02, () => b.pitch(-0.25, () => eye(b, r, !!lit))));
      b.move(0, 0.045, 0.262, () => grownDoor(b, 0.122, 0.06));
      for (const [k, arm] of arms.entries()) { b.use(ALIVE[k % 3], { vary: 0.04, snow: 0.5 }); b.tube(limb(arm), girth, 6); }
    }),
    roof: (b) => b.move(0, 0, cz, () => {
      // La fleur qui tient le grand prisme : douze pétales effilés, un sur deux à la couleur du joueur.
      const n = 12;
      for (const row of [0, 1]) for (let k = 0; k < n; k++) {
        if ((k + row) % 2) continue;
        const petal: Spot = (u, v) => { const [r, y] = [[0.115, 0.5], [0.163, 0.57], [0.184, 0.65], [0.198, 0.735], [0.246, 0.835]][Math.round(v * 4)]; const a = ((k + 0.5 + (u - 0.5) * [1.1, 1.22, 1.08, 0.66, 0.03][Math.round(v * 4)]) / n) * TAU; const q = r * (row ? 0.94 : 1) + (u === 0.5 ? 0.012 : 0); return [Math.sin(a) * q, y + (row ? 0.014 : 0), Math.cos(a) * q]; };
        shell(b, petal, 2, 4, 0.006, () => (row ? cream(b, 0.3) : team(b, 0.3)), () => (row ? cream(b, 0) : team(b, 0)));
      }
      foliage(b, arms.map((arm, k): Lobe => { const p = limb(arm)[2]; return [p[0] * 1.12, p[1] + 0.055, p[2] * 1.12, 0.1 + (k % 2) * 0.012, 0.78]; }), 190, { reach: 0.5, size: 0.1, high: '#a8d860' });
    }),
    trade: (b) => {
      b.move(0, 0, cz, () => {
        // Le grand prisme, dressé dans sa fleur, et ses deux jumeaux.
        b.move(0, 0.55, 0, () => gem(b, 8, 0.118, 0.82, WATERS.dew, { edges: true, spin: 0.2 }));
        for (const [x, z, roll, pitch, m, r, h, w] of [[0.08, 0.07, -0.2, 0.1, 5, 0.056, 0.5, WATERS.lilac], [-0.085, 0.065, 0.22, 0.1, 4, 0.056, 0.43, WATERS.rose], [0.02, -0.1, -0.05, -0.2, 5, 0.056, 0.46, WATERS.leaf]] as const) b.move(x, 0.56, z, () => b.roll(roll, () => b.pitch(pitch, () => gem(b, m, r, h, w))));
        for (const [k, arm] of arms.entries()) {
          const [a, , , m, r, h, water] = arm;
          const path = limb(arm);
          const end = path[path.length - 1];
          // La sève : elle court sur l'écorce, de la racine au fruit.
          b.use(water[0], { glow: 3, vary: 0, snow: 0 }).tube([[Math.sin(a) * 0.5, 0.03, Math.cos(a) * 0.5], [Math.sin(a) * 0.36, 0.05, Math.cos(a) * 0.36], ...[0.21, 0.3, 0.39, 0.48].map((y): Vec3 => { const q = line((y - 0.02) / 0.55)[0] + 0.034; return [Math.sin(a) * q, y, Math.cos(a) * q]; }), ...path.slice(1, 5).map((p, i): Vec3 => { const q = girth[i + 1]; const out = [0.9, 0.7, 0.1, 0.8][i]; return [p[0] + Math.sin(a) * q * out, p[1] + q * (i > 1 ? 0.85 : -0.1), p[2] + Math.cos(a) * q * out]; })], [0.005, 0.008, 0.009, 0.01, 0.01, 0.01, 0.01, 0.009, 0.008, 0.007], 4);
          // La greffe : une coiffe d'or, sa ligature, deux feuilles ; le fruit pend dessous.
          b.move(end[0], end[1], end[2], () => {
            b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r * 0.86, -0.03], [r * 0.9, -0.016], [r * 0.5, 0.006], [0.018, 0.016], [0.018, 0.034]], 10);
            b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.02, 0.03], [0.027, 0.038], [0.027, 0.056], [0.02, 0.064]], 8);
            for (const s of [-1, 1]) { b.use(s > 0 ? '#a8d860' : LEAVES.high, { sway: 0.05, vary: 0.06, snow: 0.8 }); b.leaf([0, 0.03, 0], unit([Math.sin(a + s * 1.3), 0.35, Math.cos(a + s * 1.3)]), 0.105, 0.7, 0.05); }
            b.move(0, -0.018, 0, () => b.roll(Math.PI, () => gem(b, m, r, h, water, { spin: 0.3 + k, edges: k < 4, skew: 0.15 })));
          });
        }
      });
      // La pépinière : le même prisme, de la graine au jeune plant, chacun dans son godet de bois.
      ([[-0.2, 0.56, 0.055, 'honey'], [-0.33, 0.5, 0.1, 'dew'], [-0.445, 0.4, 0.155, 'rose'], [-0.53, 0.265, 0.21, 'lilac']] as const).forEach(([x, z, h, w], k) => b.move(x, 0.02, z, () => {
        const r = 0.042 + k * 0.006;
        b.use(ALIVE[k % 3], { vary: 0.04, snow: 0.4 }).lathe([[r * 0.7, -0.05], [r * 1.08, 0.036], [r * 1.12, 0.05], [r * 0.88, 0.05]], 10);
        b.use(MOSS[1], { vary: 0.05, snow: 0.8 }).lathe([[r * 0.9, 0.045], [0, 0.056]], 8);
        b.move(0, 0.044, 0, () => { gem(b, ([4, 8, 5, 8] as const)[k], 0.02 + h * 0.13, h, WATERS[w], { spin: k }); if (k > 1) for (const s of [-1, 1]) b.move(s * r * 0.5, 0, 0.012, () => b.roll(-s * 0.5, () => gem(b, 4, 0.014, h * 0.42, WATERS[w], { spin: k + s }))); });
        for (const s of [-1, 1]) { b.use('#a8d860', { sway: 0.03, vary: 0.05, snow: 0.7 }); b.leaf([s * 0.016, 0.05, 0.02], unit([s, 0.55, 0.5]), 0.05 + k * 0.006, 0.6, 0.03); }
      }));
      // La récolte : une table de souche, et les prismes taillés, prêts à partir.
      b.move(0.46, 0.02, 0.36, () => {
        b.use(ALIVE[1], { vary: 0.04, snow: 0.4 }).lathe([[0.075, -0.06], [0.055, 0.03], [0.07, 0.075], [0.128, 0.092], [0.132, 0.108], [0.122, 0.114]], 14);
        b.use('#d6ad7a', { vary: 0.02, snow: 0.7 }).lathe([[0.123, 0.113], [0, 0.116]], 14);
        for (const [x, z, m, r, h, w] of [[-0.045, -0.045, 8, 0.042, 0.17, 'dew'], [0.055, -0.04, 5, 0.04, 0.13, 'rose'], [0.045, 0.05, 4, 0.038, 0.085, 'honey'], [-0.045, 0.045, 5, 0.034, 0.075, 'leaf']] as const) b.move(x, 0.114, z, () => gem(b, m, r, h, WATERS[w], { cut: true, spin: x * 9 }));
      });
      b.move(0.3, 0.02, 0.53, () => b.turn(0.5, () => {
        // Un prisme cueilli, couché dans son berceau, une sangle à la couleur du joueur.
        for (const s of [-1, 1]) b.use(ALIVE[2], { vary: 0.04, snow: 0.5 }).tube([[s * 0.06, 0.055, -0.058], [s * 0.06, 0.0, -0.034], [s * 0.06, 0.0, 0.034], [s * 0.06, 0.055, 0.058]], 0.0115, 5);
        b.move(-0.125, 0.058, 0, () => b.roll(-Math.PI / 2, () => gem(b, 8, 0.046, 0.26, WATERS.lilac, { edges: true, skew: 0 })));
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(0, 0.058, 0, () => b.roll(-Math.PI / 2, () => b.lathe([[0.047, -0.016], [0.0505, -0.012], [0.0505, 0.012], [0.047, 0.016]], 8, { smooth: false })));
      }));
    },
    decor: (b) => {
      glowcap(b, 0.6, 0.02, 0.13, 0.05, 0.1, { dots: 3, around: 9, lean: 0.1 });
      glowcap(b, -0.36, 0.02, -0.54, 0.07, 0.17, { hue: '#d9c2ee', light: LILAC, dots: 4, around: 10, lean: -0.1 });
      glowcap(b, 0.3, 0.02, -0.57, 0.05, 0.1, { dots: 3, around: 9 });
      for (const [x, z] of [[-0.62, 0.08], [0.13, 0.63], [0.5, -0.42]]) fern(b, x, z, 0.8, 0.02);
    },
  };
})();

// ================================================================ le tout

const CHANGES: Record<string, Change> = {
  'make:hut@2': hut2,
  'make:hut@3': hut3,
  'make:hut@4': hut4,
  'make:hut@5': hut5,
  'make:hut@6': hut6,
  'make:hearth@2': hearth2,
  'make:hearth@3': hearth3,
  'make:hearth@4': hearth4,
  'make:hearth@5': hearth5,
  'make:hearth@6': hearth6,
  'make:field@2': field2,
  'make:field@3': field3,
  'make:field@4': field4,
  'make:field@5': field5,
  'make:field@6': field6,
  'make:store@2': store2,
  'make:store@3': store3,
  'make:store@4': store4,
  'make:store@5': store5,
  'make:store@6': store6,
  'make:workshop@2': workshop2,
  'make:workshop@3': workshop3,
  'make:workshop@4': workshop4,
  'make:workshop@5': workshop5,
  'make:workshop@6': workshop6,
  'make:smelter@2': smelter2,
  'make:smelter@3': smelter3,
  'make:smelter@4': smelter4,
  'make:smelter@5': smelter5,
  'make:smelter@6': smelter6,
  'make:tower@2': tower2,
  'make:tower@3': tower3,
  'make:tower@4': tower4,
  'make:tower@5': tower5,
  'make:tower@6': tower6,
  'make:camp@2': camp2,
  'make:camp@3': camp3,
  'make:camp@4': camp4,
  'make:camp@5': camp5,
  'make:camp@6': camp6,
  'make:barracks@2': barracks2,
  'make:barracks@3': barracks3,
  'make:barracks@4': barracks4,
  'make:barracks@5': barracks5,
  'make:barracks@6': barracks6,
  'make:market@2': market2,
  'make:market@3': market3,
  'make:market@4': market4,
  'make:market@5': market5,
  'make:market@6': market6,
  'make:lore@2': lore2,
  'make:lore@3': lore3,
  'make:lore@4': lore4,
  'make:lore@5': lore5,
  'make:lore@6': lore6,
  'make:factory@2': factory2,
  'make:factory@3': factory3,
  'make:factory@4': factory4,
  'make:factory@5': factory5,
  'make:factory@6': factory6,
};

/** Les bâtiments de la forêt aux époques 2 à 6. */
export const FOREST_AGES = landed('forest', CHANGES);
