import { clamp, lerp, sub, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder, type MeshData } from '../lib/engine/mesh.ts';
import {
  along, away, basket, BONE, heap, cloth, CREAM, cream, crown, hanging, HEARTH_FIRE, jar, normal, over, pan, pennon, rock, ROPE, size, TAU, team, upright, WHITE, type Spot,
} from '../buildings.ts';
import {
  arch, awning, bar, blooms, box, BRONZE, bronzeShield, CHROME, clock, COPPER, IRON, OAK, PATINA, coping, disc, drum, frieze, glazed, GOLD, halo, loft, oblong, pans, petal, plate, recast, ringed, round, roundShield,
  AQUA, CERAMIC, HONEY, MINT, MUSTARD, SEA, roundDoor, bubbleCar, sheer, SHELLAC, shell, shrub, slopes, starburst, tiles, walls, type Craft, type Draw, type Flat, type Skin,
} from '../epochs.ts';
import { WOOD, WOOD_DARK } from '../lib/assets/homes.ts';
import { arc, canvas, curtain, teeth } from './arms.ts';
import { landed, type Change } from './plans.ts';

/**
 * Le village du volcan, du bronze (2) aux étoiles (6). Ce qui ne change jamais : la pierre noire, la braise dans les ouvertures,
 * la chaleur qui monte du sol, presque pas de bois. Ce qui change : la façon de la contenir. Des mastabas aux coulures de bronze,
 * des forteresses aux joints rouges, la brique de lave et ses tuyaux de vapeur, des coques peintes en volcans, et la céramique
 * noire aux joints d'or. Le noir se lit par ses arêtes claires et par la terre rouge ; les colonnes ont cinq, sept ou huit côtés.
 */

// ------------------------------------------------------------ matières

export const BASALT = ['#746a70', '#655c63', '#82777c', '#6d6369'] as const;
export const EDGE = '#c0b3ae';
export const JOINT = '#ab9c8f';
export const SCORIA = ['#a4553d', '#8c4836', '#b8694f'] as const;
export const OBSIDIAN = ['#2a2333', '#1a1620', '#372e43'] as const;
export const LAVA = '#ff5f16';
export const MOLTEN = '#ffbf4a';
const PUMICE = '#d6c8b8';
const SULPHUR = '#efcf55';
const REDEARTH = '#a85c42';
const ASHES = '#5d5051';
const POOL = ['#2f9fa6', '#6fdccf'] as const;
export const BRASS = '#e0a24c';
const STEAM = '#fbf6ef';
/** Les joints rouges du Moyen Âge, qui luisent la nuit. */
export const SEAM = '#d4472a';
/** Tuiles de lave vernissées : prune et violet, un éclat de braise ici et là. */
export const GLAZE = ['#6d4a5e', '#7d5568', '#5d4056', '#6d4a5e', '#8a4a4c'] as const;
/** La brique de lave, et le cuivre rouge. */
export const LAVABRICK = '#8a4038';
export const BAKED = ['#9d4e40', '#74342f', '#ab5b48', '#672f2d'] as const;
export const REDCOPPER = '#bd632a';
export const COPPERY = ['#b8652c', '#9f5324', '#c87a3e'] as const;
/** L'atome : la coque de lave, les pastels des tours. */
export const CRUST = '#5c5058';
export const CORAL = '#ff9a7a';
export const PEACH = '#ffd0a8';
const LILAC = '#c9b3e6';
const AQUAPALE = '#9fdccf';
const TINTED = '#e88a3c';
/** Les étoiles : céramique noire et joints d'or. */
export const ONYX = '#5b5060';
export const ONYXPALE = '#766a7c';

const pick = <T>(b: Builder, of: readonly T[]): T => of[Math.floor(b.random() * of.length)];
const flat = (line: readonly Flat[], z = 0): Vec3[] => line.map(([x, y]): Vec3 => [x, y, z]);
/** Un point du sol : `u` en tours, 0 devant, un quart à droite. */
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];

// ------------------------------------------------------------ la trousse

/** Un sol en anneaux, du milieu vers le bord : part du rayon, hauteur, couleur. */
type Band = readonly [f: number, y: number, color: string, skin?: Skin];
const disk = (b: Builder, reach: (a: number) => number, rows: readonly Band[], n = 28): void => {
  const at = (k: number, [f, y]: Band): Vec3 => { const a = (k / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) {
    const quad = [at(k, rows[r]), at(k + 1, rows[r]), at(k + 1, rows[r - 1]), at(k, rows[r - 1])];
    b.use(rows[r][2], { vary: 0.03, ...rows[r][3] }).face(r === 1 ? quad.slice(0, 3) : quad);
  }
};
/** Bronze : la terre rouge battue, la cendre au bord, des scories. */
const cinders = (b: Builder, r: number, wave = 1, stones = 10): void => {
  const reach = (a: number): number => r + 0.018 * Math.sin(a * 3 + wave);
  disk(b, reach, [[0, 0.034, REDEARTH], [0.35, 0.033, mix(REDEARTH, '#d08a68', 0.3)], [0.62, 0.031, mix(REDEARTH, '#d08a68', 0.12)], [0.8, 0.027, REDEARTH], [0.93, 0.02, mix(ASHES, REDEARTH, 0.35)], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']]);
  scatter(b, reach, stones);
};
const scatter = (b: Builder, reach: (a: number) => number, n: number, y = 0.012): void => {
  for (let k = 0; k < n; k++) { const a = ((k + b.random() * 0.8) / n) * TAU; const f = reach(a) * 0.94; rock(b, Math.sin(a) * f, y, Math.cos(a) * f, 0.018 + b.random() * 0.018, k % 3 === 1 ? PUMICE : k % 3 ? pick(b, SCORIA) : pick(b, BASALT)); }
};
/** Un dallage en couronne : des pierres de sol entre deux rayons, les joints dessous. */
const flags = (b: Builder, reach: (a: number) => number, rows: ReadonlyArray<readonly [number, number, number]>, paint: (k: number) => void, y = 0.04, skip: (u: number, f: number) => boolean = () => false): void => {
  for (const [f0, f1, n] of rows) for (let k = 0; k < n; k++) {
    const [u0, u1] = [(k + 0.04 + f1 * 3) / n, (k + 0.96 + f1 * 3) / n];
    if (skip((u0 + u1) / 2, (f0 + f1) / 2)) continue;
    const at = (u: number, f: number): Vec3 => { const a = u * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    paint(k);
    b.face([at(u0, f1 - 0.012), at(u1, f1 - 0.012), at(u1, f0 + 0.012), at(u0, f0 + 0.012)]);
  }
};

/** Une colonne de basalte : cinq, sept ou huit pans inégaux, la tête plus claire. */
export const column = (b: Builder, x: number, z: number, h: number, r: number, o: { from?: number; tone?: string; sides?: number; lean?: number } = {}): void => {
  const { from = -0.3, tone = pick(b, BASALT), sides = [5, 7, 8][Math.floor(b.random() * 3)], lean = 0.05 } = o;
  const spin = b.random() * TAU;
  const plan = Array.from({ length: sides }, (_, k): Flat => { const a = ((k + (b.random() - 0.5) * 0.5) / sides) * TAU + spin; const q = r * (0.86 + b.random() * 0.24); return [Math.sin(a) * q, Math.cos(a) * q]; });
  b.move(x, 0, z, () => b.pitch((b.random() - 0.5) * lean, () => {
    const cut = lerp(Math.max(from, 0), h, 0.45 + b.random() * 0.2);
    b.use(tone, { vary: 0.1 });
    loft(b, plan, [[r * 0.05, from], [0.0, cut - 0.004]], false);
    b.use(mix(tone, EDGE, 0.12), { vary: 0.1 });
    loft(b, plan, [[-r * 0.05, cut], [-r * 0.03, h - r * 0.22]], false);
    b.use(mix(tone, EDGE, 0.5), { vary: 0.05 });
    loft(b, plan, [[-r * 0.03, h - r * 0.22], [-r * 0.2, h]]);
  }));
};
/** Des blocs taillés sur une surface, aux arêtes claires ; `skip` laisse la place des ouvertures. */
export const stones = (b: Builder, wall: Spot, rows: number, wide: number, o: { tone?: readonly string[]; edge?: string; lit?: number; depth?: number; gap?: number; closed?: boolean; accent?: number; skip?: (u: number, v: number) => boolean } = {}): void => {
  const { tone = BASALT, edge = EDGE, lit = 0.34, depth = 0.016, gap = 0.007, closed = false, accent = 0.07, skip = () => false } = o;
  for (let k = 0; k < rows; k++) {
    const [v0, v1] = [k / rows, (k + 1) / rows];
    let far = 0;
    for (let i = 0; i < 10; i++) far += size(sub(wall((i + 1) / 10, (v0 + v1) / 2), wall(i / 10, (v0 + v1) / 2)));
    const high = size(sub(wall(0.5, v1), wall(0.5, v0)));
    const n = Math.max(closed ? 5 : 1, Math.round(far / wide));
    const shift = k % 2 ? 0.5 : 0;
    const cuts = Array.from({ length: n + 2 }, (_, i) => (i - shift + (i > 0 && i < n + (shift ? 1 : 0) ? (b.random() - 0.5) * 0.3 : 0)) / n);
    if (closed) { cuts[0] = -shift / n; cuts[n] = cuts[0] + 1; }
    const [gu, gv] = [gap / far, (gap / high) * (v1 - v0)];
    const [bu, bv] = [(0.013 / far), (0.013 / high) * (v1 - v0)];
    for (let i = 0; i < n + (closed || !shift ? 0 : 1); i++) {
      const [u0, u1] = closed ? [cuts[i] + gu, cuts[i + 1] - gu] : [clamp(cuts[i], 0, 1) + gu, clamp(cuts[i + 1], 0, 1) - gu];
      if (u1 - u0 < bu * 2.4 || skip((u0 + u1) / 2, (v0 + v1) / 2)) continue;
      const own = b.random() < accent ? pick(b, SCORIA) : pick(b, tone);
      const l = depth * (0.75 + b.random() * 0.5);
      const low = [over(wall, u0, v0 + gv, 0), over(wall, u1, v0 + gv, 0), over(wall, u1, v1 - gv, 0), over(wall, u0, v1 - gv, 0)];
      const top = [over(wall, u0 + bu, v0 + gv + bv, l), over(wall, u1 - bu, v0 + gv + bv, l), over(wall, u1 - bu, v1 - gv - bv, l), over(wall, u0 + bu, v1 - gv - bv, l)];
      b.use(own, { vary: 0.06 }).face(top);
      b.use(mix(own, edge, lit), { vary: 0.03 });
      for (let e = 0; e < 4; e++) b.face([low[e], low[(e + 1) % 4], top[(e + 1) % 4], top[e]], e === 2 ? 1.12 : 0.95);
    }
  }
};
/** Un pan de mur en fruit, dans le repère de `walls` : il s'écarte de `lean` au pied. */
const batter = (len: number, y0: number, y1: number, lean: number): Spot => (u, v) => [(u - 0.5) * (len + 2 * lean * (1 - v)), lerp(y0, y1, v), lean * (1 - v)];
/** Un massif de pierre noire en fruit : `w` et `d` se mesurent en haut. `on` dessine sur chaque face. */
const mastaba = (b: Builder, w: number, d: number, y0: number, y1: number, lean: number, rows: number, wide: number, o: { joint?: string; glow?: 0 | 2 | 3; tone?: readonly string[]; lit?: number; edge?: string; accent?: number; sink?: number; skip?: (x: number, y: number, side: number) => boolean; on?: (len: number, side: number, face: Spot) => void } = {}): void => {
  const { joint = JOINT, glow = 0, sink = 0, skip, on } = o;
  b.use(joint, { vary: 0.01, glow });
  const slope = lean / (y1 - y0);
  loft(b, oblong(w, d, 0.008), [[lean + slope * sink, y0 - sink], [0, y1]], false);
  walls(b, w, d, (len, side) => {
    const face = batter(len, y0, y1, lean);
    stones(b, face, rows, wide, { ...o, skip: skip ? (u, v) => skip((u - 0.5) * len, lerp(y0, y1, v), side) : undefined });
    on?.(len, side, face);
  });
};
/** Le couronnement d'une terrasse : une lèvre, et un sol clair en creux. */
const terrace = (b: Builder, w: number, d: number, y: number, o: { lip?: string; floor?: string; out?: number; h?: number; skin?: Skin } = {}): void => {
  const { lip = SCORIA[0], floor = '#9c8578', out = 0.022, h = 0.05, skin = {} } = o;
  b.use(lip, { vary: 0.03, ...skin });
  loft(b, oblong(w, d, 0.012), [[-0.01, y - 0.012], [out, y - 0.004], [out, y + h], [-0.022, y + h], [-0.026, y + h * 0.35]], false);
  b.use(floor, { vary: 0.03 }).face(oblong(w - 0.05, d - 0.05, 0.01).map(([x, z]): Vec3 => [x, y + h * 0.35, z]));
};
/** Des coulures de métal le long d'un mur, depuis `v` : un bourrelet, puis des gouttes de longueurs inégales. */
export const pour = (b: Builder, wall: Spot, n: number, long: number, o: { v?: number; u0?: number; u1?: number; r?: number; bead?: boolean; skip?: (u: number) => boolean } = {}): void => {
  const { v = 0.985, u0 = 0.03, u1 = 0.97, r = 0.013, bead = true, skip = () => false } = o;
  if (bead) b.use(BRASS, { glow: 1, vary: 0.02 }).tube([u0, 0.35, 0.65, u1].map((u) => over(wall, u, v, 0.012)), r * 1.15, 5);
  for (let k = 0; k < n; k++) {
    const u = lerp(u0, u1, (k + 0.5 + (b.random() - 0.5) * 0.5) / n);
    const l = long * (0.35 + b.random() * 0.75);
    if (skip(u)) continue;
    const q = r * (0.8 + b.random() * 0.5);
    b.use(k % 3 ? BRONZE : BRASS, { glow: 1, vary: 0.05 }).tube([over(wall, u, v, 0.01), over(wall, u, v - l * 0.55, 0.017), over(wall, u, v - l, 0.018)], [q * 1.1, q * 0.72, q * 1.05], 5);
    b.move(...over(wall, u, v - l, 0.018), () => b.ball(q * 1.2, q * 1.5, q * 1.2, { detail: 0 }));
  }
};

/** La braise au fond d'une ouverture : le noir en haut, l'or au ras du sol. */
const ember = (b: Builder, line: readonly Flat[], z = 0): void => {
  const rows: ReadonlyArray<readonly [string, number, number, 0 | 2]> = [['#3b1418', 1, 1, 0], ['#8a2412', 0.88, 0.8, 2], ['#dd4a1a', 0.72, 0.56, 2], ['#ff9a3c', 0.5, 0.3, 2]];
  rows.forEach(([c, fx, fy, glow], k) => b.use(c, { glow, vary: 0 }).face(line.map(([x, y]): Vec3 => [x * fx, y * fy + 0.0015 * k, z + 0.003 * k])));
};
const trapeze = (w: number, h: number, t = w * 0.74): Flat[] => [[-w / 2, 0], [w / 2, 0], [t / 2, h], [-t / 2, h]];
/** L'arc brisé des forteresses. */
const ogive = (w: number, h: number, n = 5): Flat[] => {
  const s = h - w * 0.72;
  const side = Array.from({ length: n + 1 }, (_, k): Flat => { const t = k / n; return [(w / 2) * (1 - t ** 1.9), s + (h - s) * t]; });
  return [[-w / 2, 0], [w / 2, 0], ...side, ...side.slice(0, -1).reverse().map(([x, y]): Flat => [-x, y])];
};
/** Un encadrement en relief autour d'une ouverture : `n` pierres le long du tracé, la première de chaque côté au sol. */
const surround = (b: Builder, line: readonly Flat[], t: number, deep: number, paint: (k: number) => void): void => {
  const pts = [line[1], ...line.slice(2), line[0]];
  const c: Flat = [0, Math.max(...line.map((p) => p[1])) * 0.45];
  const out = pts.map(([x, y], k): Flat => {
    if (k === 0 || k === pts.length - 1) return [x + Math.sign(x) * t, y];
    const [a, e] = [pts[k - 1], pts[k + 1]];
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
    const [nx, ny] = [(e[1] - a[1]) / l, -(e[0] - a[0]) / l];
    const s = nx * (x - c[0]) + ny * (y - c[1]) < 0 ? -1 : 1;
    return [x + nx * t * s, y + ny * t * s];
  });
  for (let k = 0; k < pts.length - 1; k++) {
    const [p, q, r, s] = [pts[k], out[k], out[k + 1], pts[k + 1]];
    paint(k);
    b.face([[p[0], p[1], deep], [q[0], q[1], deep], [r[0], r[1], deep], [s[0], s[1], deep]]);
    b.face([[q[0], q[1], deep], [q[0], q[1], -0.02], [r[0], r[1], -0.02], [r[0], r[1], deep]], 0.9);
    b.face([[s[0], s[1], deep], [s[0], s[1], -0.02], [p[0], p[1], -0.02], [p[0], p[1], deep]], 0.8);
  }
};

/** Un bassin d'eau chaude : une margelle sur un contour, deux bleus, des bulles, le soufre au bord. */
const bath = (b: Builder, plan: readonly Flat[], rim: () => void, o: { h?: number; wide?: number; sulphur?: number; colors?: readonly string[]; bubbles?: number } = {}): void => {
  const { h = 0.07, wide = 0.035, sulphur = 5, colors = POOL, bubbles = 5 } = o;
  rim();
  loft(b, plan, [[wide, -0.28], [wide, h - 0.012], [wide * 0.6, h], [0.004, h], [0, h - 0.03]], false);
  b.use(colors[0], { glow: 1, vary: 0 }).face(plan.map(([x, z]): Vec3 => [x, h - 0.022, z]));
  b.use(colors[1], { glow: 1, vary: 0 }).face(plan.map(([x, z]): Vec3 => [x * 0.68, h - 0.019, z * 0.68]));
  for (let k = 0; k < bubbles; k++) { const [x, z] = plan[(k * 5) % plan.length]; const f = 0.15 + 0.5 * ((k * 0.37) % 1); b.use('#eafff8', { glow: 1, vary: 0 }).move(x * f, h - 0.016, z * f, () => b.ball(0.012, 0.009, 0.012, { detail: 0 })); }
  for (let k = 0; k < sulphur; k++) { const [x, z] = plan[(k * 3 + 1) % plan.length]; b.use(SULPHUR, { vary: 0.08 }).move(x * 0.93, h - 0.016, z * 0.93, () => b.ball(0.02, 0.011, 0.016, { detail: 0 })); }
};
/** Un petit nuage de vapeur, en trois boules. */
const puff = (b: Builder, x: number, y: number, z: number, s = 1): void => {
  for (const [dx, dy, dz, r] of [[0, 0, 0, 0.022], [0.022, 0.034, 0.008, 0.03], [-0.006, 0.074, -0.01, 0.022]]) b.use(STEAM, { vary: 0.01, sway: 0.02 }).move(x + dx * s, y + dy * s, z + dz * s, () => b.ball(r * s, r * s * 0.86, r * s, { detail: s > 1.6 ? 1 : 0 }));
};
/** Une faille : la lave entre deux lèvres. `lips` dessine le bord ; sans lui, de la croûte et des pierres. */
const crack = (b: Builder, path: readonly Flat[], w: number, o: { y?: number; lips?: () => void; lip?: number; rocks?: boolean } = {}): void => {
  const { y = 0.046, lips = () => b.use('#33272b', { vary: 0.05 }), lip = 0.022, rocks = !o.lips } = o;
  const dir = path.map((_, k): Flat => { const [p, q] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const strip = (half: number, up: number): void => { for (let k = 1; k < path.length; k++) { const at = (i: number, s: number): Vec3 => [path[i][0] + dir[i][0] * s * half, up, path[i][1] + dir[i][1] * s * half]; b.face([at(k - 1, 1), at(k - 1, -1), at(k, -1), at(k, 1)]); } };
  lips();
  strip(w / 2 + lip, y - 0.005);
  b.use(LAVA, { glow: 2, vary: 0.02 });
  strip(w / 2, y);
  b.use(MOLTEN, { glow: 2, vary: 0.02 });
  strip(w * 0.2, y + 0.003);
  if (rocks) path.forEach((p, k) => { for (const s of [-1, 1]) rock(b, p[0] + dir[k][0] * s * (w / 2 + 0.024), y - 0.012, p[1] + dir[k][1] * s * (w / 2 + 0.024), 0.02 + b.random() * 0.016, k % 3 === 1 ? pick(b, SCORIA) : pick(b, BASALT)); });
};
/** Le feu du village sort du sol, à sa place de toujours : une vasque, un lit de braise. */
const hearthfire = (b: Builder, o: { wall: () => void; lip: () => void; around?: number; smooth?: boolean; stones?: boolean }): void => {
  const { wall, lip, around = 14, smooth = true, stones: rough = false } = o;
  b.move(HEARTH_FIRE[0], 0, HEARTH_FIRE[2], () => {
    wall();
    b.lathe([[0.142, -0.25], [0.14, 0.03], [0.128, 0.045]], around, { smooth });
    lip();
    b.lathe([[0.126, 0.042], [0.146, 0.048], [0.145, 0.066], [0.114, 0.07], [0.104, 0.034]], around, { smooth });
    b.use('#7a2412', { glow: 2, vary: 0 }).lathe([[0.108, 0.036], [0.07, 0.04]], 12);
    b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.078, 0.041], [0, 0.044]], 11, { rough: 0.14 });
    b.use(MOLTEN, { glow: 2, vary: 0 }).lathe([[0.04, 0.047], [0, 0.049]], 8, { rough: 0.2 });
    if (rough) for (let k = 0; k < 9; k++) rock(b, Math.sin(k * 0.698) * 0.13, 0.055, Math.cos(k * 0.698) * 0.13, 0.036, k % 3 ? pick(b, BASALT) : SCORIA[0]);
  });
};
/** Un fanion dont la hampe est de métal ou d'os. */
const flag = (b: Builder, from: Vec3, h: number, color: string, r = 0.013, long = 0.32): void => recast(b, () => [color, { glow: 1, vary: 0.02 }], () => pennon(b, from, h, r, long));
const banner = (b: Builder, w: number, h: number, color: string): void => recast(b, (c, s) => (c === CREAM ? [c, s] : [color, { glow: 1, vary: 0.02 }]), () => hanging(b, w, h));

// ---------------------------------------------- l'obsidienne et le masque

const facet = (b: Builder, p: readonly Vec3[], shine = 0.3): void => {
  const lit = b.random() < shine;
  b.use(lit ? '#5d5278' : pick(b, OBSIDIAN), { glow: lit ? 1 : 0, vary: 0.2 }).face(p);
};
/** Un éclat d'obsidienne, large au tiers, pointu en `tip`. */
export const shard = (b: Builder, foot: Vec3, tip: Vec3, r: number): void => {
  const l = size(sub(tip, foot));
  upright(b, foot, tip, () => {
    const spin = b.random() * 2;
    const rows = ([[0.78, 0], [1, 0.34], [0.52, 0.76]] as const).map(([f, y]) => Array.from({ length: 5 }, (_, k): Vec3 => { const q = r * f * (0.9 + b.random() * 0.2); return [Math.sin(spin + (k / 5) * TAU) * q, y * l, Math.cos(spin + (k / 5) * TAU) * q * 0.66]; }));
    for (let k = 0; k < 5; k++) { const j = (k + 1) % 5; for (const i of [0, 1]) facet(b, [rows[i][k], rows[i][j], rows[i + 1][j], rows[i + 1][k]]); facet(b, [rows[2][k], rows[2][j], [0, l, 0]], 0.5); }
  });
};
/** Le masque de l'aïeul, face à +z : `skin` est sa matière, `trim` ses yeux, ses dents, ses sourcils. */
export const mask = (b: Builder, s: number, o: { skin?: (lit: boolean) => void; trim?: () => void; plumes?: boolean } = {}): void => {
  const { skin, trim = () => b.use(BONE, { vary: 0.02 }), plumes = true } = o;
  const side = (p: readonly Vec3[], shine: number): void => { if (!skin) return facet(b, p, shine); skin(b.random() < shine); b.face(p); };
  b.size(s, s, s, () => {
    const rim: Vec3[] = ([[0, -0.14], [0.07, -0.115], [0.112, -0.03], [0.108, 0.07], [0.06, 0.125], [0, 0.14], [-0.06, 0.125], [-0.108, 0.07], [-0.112, -0.03], [-0.07, -0.115]] as const).map(([x, y]) => [x, y, 0]);
    const [nose, brow]: Vec3[] = [[0, -0.025, 0.078], [0, 0.05, 0.06]];
    rim.forEach((p, k) => {
      const q = rim[(k + 1) % rim.length];
      side([p, q, k > 1 && k < 8 ? brow : nose], 0.36);
      side([[p[0], p[1], -0.03], [q[0], q[1], -0.03], q, p], 0.2);
    });
    b.use('#33292e', { vary: 0 }).face(rim.map(([x, y]): Vec3 => [x, y, -0.03]).reverse());
    side([rim[2], brow, nose], 0);
    side([rim[8], nose, brow], 1);
    for (const q of [-1, 1]) {
      trim();
      b.move(q * 0.05, 0.018, 0.034, () => b.pitch(Math.PI / 2, () => b.lathe([[0.031, 0], [0.031, 0.012], [0, 0.014]], 9)));
      b.use('#ff8a24', { glow: 2, vary: 0 }).move(q * 0.048, 0.018, 0.048, () => b.pitch(Math.PI / 2, () => b.lathe([[0.02, 0], [0.012, 0.007], [0, 0.009]], 8)));
      trim();
      b.move(q * 0.05, 0.062, 0.05, () => b.roll(q * -0.22, () => b.box(0.066, 0.015, 0.02, { bevel: 0, middle: true })));
      b.move(q * 0.118, -0.03, 0, () => b.lathe([[0, -0.022], [0.018, -0.012], [0.018, 0.01], [0, 0.02]], 6));
    }
    trim();
    for (let k = 0; k < 5; k++) b.move(-0.036 + k * 0.018, -0.084 + Math.abs(k - 2) * 0.006, 0.044, () => b.box(0.0145, 0.024, 0.016, { bevel: 0, middle: true }));
    if (plumes) for (let k = 0; k < 7; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.03, sway: 0.01 }).move((k - 3) * 0.026, 0.1, -0.022, () => b.roll(-(k - 3) * 0.27, () => b.slab([[-0.019, 0], [0.019, 0], [0.027, 0.1], [0, 0.155], [-0.027, 0.1]], 0.01)));
  });
};
/** Le totem du volcan : trois tambours de pierre, une bande au joueur, le grand masque, deux petits. */
const idol = (b: Builder, x: number, z: number, o: { stone?: (k: number) => void; skin?: (lit: boolean) => void; trim?: () => void; band?: () => void } = {}): void => {
  const { stone = (k) => void b.use(BASALT[k % 4], { vary: 0.07 }), skin, trim, band = () => b.use(BRASS, { glow: 1, vary: 0.02 }) } = o;
  b.move(x, 0, z, () => b.turn(-0.3, () => {
    [[0.082, -0.25, 0.2], [0.074, 0.2, 0.43], [0.066, 0.43, 0.6]].forEach(([r, y0, y1], k) => { stone(k); b.lathe([[r, y0], [r * 1.04, (y0 + y1) / 2 + 0.05], [r * 0.94, y1 - 0.012], [r * 0.86, y1]], 8, { smooth: false, spin: k * 0.4 }); });
    team(b, 0);
    b.lathe([[0.076, 0.205], [0.092, 0.212], [0.092, 0.252], [0.076, 0.26]], 10);
    band();
    b.lathe([[0.068, 0.43], [0.08, 0.436], [0.08, 0.456], [0.066, 0.462]], 10);
    b.lathe([[0, 0.6], [0.075, 0.604], [0.07, 0.625], [0, 0.632]], 9);
    b.move(0, 0.345, 0.062, () => mask(b, 0.62, { skin, trim, plumes: false }));
    b.move(0, 0.75, 0.0, () => mask(b, 1.08, { skin, trim }));
  }));
};

// -------------------------------------------------------------- foyer

/** Bronze : un mastaba à trois degrés, le bronze qui a débordé du couronnement, la vasque de lave au sommet, l'eau chaude à son pied. */
const ziggurat = (): Partial<Craft> => {
  const z0 = -0.17;
  const [front, door] = [z0 + 0.25, 0.23];
  return {
    seed: 7012,
    base: (b) => {
      cinders(b, 0.7, 1, 11);
      crack(b, [[0.09, 0.4], [0.17, 0.47], [0.24, 0.44], [0.31, 0.41]], 0.03, { y: 0.045 });
      for (const [x, z, h, r] of [[-0.6, -0.25, 0.5, 0.05], [-0.53, -0.35, 0.78, 0.056], [-0.43, -0.46, 0.5, 0.05], [0.6, -0.24, 0.34, 0.048], [0.54, -0.36, 0.56, 0.054]]) column(b, x, z, h, r);
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        mastaba(b, 0.88, 0.5, 0, 0.42, 0.075, 4, 0.14, { sink: 0.3, skip: (x, y, s) => s === 0 && Math.abs(x) < 0.17 && y < 0.4, on: (_, s, face) => { if (s !== 2) pour(b, face, s ? 5 : 11, 0.5, { skip: (u) => !s && Math.abs(u - 0.5) < 0.19 }); } });
        terrace(b, 0.88, 0.5, 0.42);
        mastaba(b, 0.58, 0.32, 0.44, 0.8, 0.05, 3, 0.125, { on: (_, s, face) => frieze(b, face, 0.42, 0.86, s % 2 ? 5 : 9, 0.03, 0.2) });
        terrace(b, 0.58, 0.32, 0.8, { h: 0.04 });
        // Des cornes de pierre aux angles, le bout trempé dans le bronze.
        for (const [w, d, y, s] of [[0.86, 0.48, 0.46, 1], [0.56, 0.3, 0.83, 0.8]]) for (const x of [-1, 1]) for (const z of [-1, 1]) {
          const at = (f: number, h: number): Vec3 => [x * (w / 2 - 0.02 + f * s), y + h * s, z * (d / 2 - 0.02 + f * s * 0.7)];
          b.use(BASALT[2], { vary: 0.05 }).tube([at(0, -0.02), at(0.012, 0.05), at(0.036, 0.1)], [0.034 * s, 0.026 * s, 0.017 * s], 5);
          b.use(BRASS, { glow: 1, vary: 0.02 }).tube([at(0.034, 0.095), at(0.056, 0.14)], [0.019 * s, 0.003], 5);
        }
      });
      // Le portail : deux pylônes trapus, un linteau, la braise ; un rideau à la couleur du joueur.
      b.move(0, 0, front + 0.05, () => {
        for (const s of [-1, 1]) b.move(s * 0.185, 0, 0.02, () => mastaba(b, 0.095, 0.13, 0, 0.47, 0.022, 4, 0.12, { sink: 0.25, lit: 0.45 }));
        b.use(mix(BASALT[2], EDGE, 0.2), { vary: 0.04 }).move(0, 0.335, 0.035, () => b.box(0.3, 0.085, 0.13, { bevel: 0.014 }));
        for (const s of [-1, 1]) b.use(BRASS, { glow: 1, vary: 0.02 }).move(s * 0.185, 0.468, 0.02, () => b.box(0.125, 0.03, 0.16, { bevel: 0.008 }));
        ember(b, trapeze(door + 0.04, 0.335, door - 0.02), 0.045);
        pour(b, (u, v) => [(u - 0.5) * 0.27, 0.335 + v * 0.085, 0.1], 5, 0.8, { v: 0.95, r: 0.011 });
        cloth(b, (u, v) => [-0.115 + u * 0.085 * (1 + v * 0.5), 0.035 + v * 0.29, 0.07 + Math.sin(u * 7) * 0.01], 3, 3, () => team(b, 0.004));
        for (const [z, w, h] of [[0.12, 0.3, 0.135], [0.2, 0.36, 0.115]]) b.use(PUMICE, { vary: 0.03 }).move(0, -0.1, z, () => b.box(w, h, 0.125, { bevel: 0.012 }));
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        // La vasque du sommet, sur quatre colonnes courtes.
        for (const x of [-1, 1]) for (const z of [-1, 1]) column(b, x * 0.1, z * 0.075, 0.99, 0.036, { from: 0.8, lean: 0 });
        b.use(BRONZE, { glow: 1, vary: 0.02 }).lathe([[0.06, 0.95], [0.17, 1.0], [0.225, 1.09], [0.24, 1.1], [0.24, 1.125], [0.205, 1.125], [0.19, 1.08]], 16);
        for (let k = 0; k < 9; k++) b.turn((k / 9) * TAU, () => b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02 }).face([[0, 1.012, 0.194], [0.05, 1.06, 0.222], [0.055, 1.094, 0.244], [-0.055, 1.094, 0.244], [-0.05, 1.06, 0.222]]));
        b.use('#7a2412', { glow: 2, vary: 0 }).lathe([[0.2, 1.1], [0.12, 1.106]], 14);
        b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.14, 1.106], [0, 1.115]], 13, { rough: 0.12 });
        flames(b, 0, 1.1, 0, 1);
        flag(b, [0.0, 0.84, -0.13], 1.0, BRASS, 0.016, 0.4);
      });
    },
    trade: (b) => {
      b.move(0, 0.57, front + 0.045, () => b.pitch(-0.12, () => mask(b, 1.15)));
      // L'idole, debout dans la source chaude.
      b.move(-0.47, 0, 0.32, () => bath(b, round(0.145, 11, 0.2).map(([x, z], k): Flat => [x * (1 + 0.1 * Math.sin(k * 2)), z * (1 + 0.1 * Math.cos(k * 3))]), () => b.use(SCORIA[0], { vary: 0.09 }), { h: 0.08, wide: 0.04, sulphur: 7 }));
      idol(b, -0.47, 0.32);
      hearthfire(b, { wall: () => b.use(BASALT[1], { vary: 0.05 }), lip: () => b.use(BRONZE, { glow: 1, vary: 0.03 }), stones: true });
    },
    decor: (b) => {
      jar(b, 0.56, 0.07, 1.05, '#c8703f');
      jar(b, 0.62, -0.03, 0.8, '#d9b27a');
      shard(b, [0.3, -0.02, 0.6], [0.33, 0.14, 0.62], 0.028);
      shard(b, [-0.28, -0.02, 0.58], [-0.3, 0.12, 0.61], 0.026);
    },
  };
};
/** Des langues de feu au-dessus d'une braise. */
const flames = (b: Builder, x: number, y: number, z: number, s = 1, n = 7): void => {
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU; b.use(k % 2 ? MOLTEN : LAVA, { glow: 2, vary: 0.03, sway: 0.02 }).move(x + Math.sin(a) * 0.062 * s, y, z + Math.cos(a) * 0.062 * s, () => b.lathe([[0.034 * s, 0], [0.04 * s, 0.035 * s], [0, (0.13 + (k % 3) * 0.04) * s]], 5)); }
};

/** Une fenêtre en arc brisé, la braise derrière. */
const lancet = (b: Builder, w: number, h: number, frame = '#a5968f'): void => {
  surround(b, ogive(w, h, 3), 0.018, 0.02, () => b.use(frame, { vary: 0.06 }));
  b.use('#ff8a3a', { glow: 2, vary: 0 }).face(flat(ogive(w, h, 3), 0.006));
  b.use('#ffc060', { glow: 2, vary: 0 }).face(flat(ogive(w * 0.55, h * 0.6, 3), 0.009));
  b.use('#3b2c31', { vary: 0 }).face(flat(box(0.009, h * 0.94), 0.013)).face(flat(box(w, 0.009, 0, h * 0.42), 0.013));
};
/** Un contrefort : deux ressauts, un glacis clair. Le mur est en z = 0. */
const buttress = (b: Builder, w: number, h: number, deep: number): void => {
  for (const [y0, y1, d, s] of [[-0.3, h * 0.55, deep, 1.1], [h * 0.55, h, deep * 0.55, 0.92]]) {
    b.use(BASALT[1], { vary: 0.05 });
    plate(b, box(w * s, y1 - y0, 0, y0), d);
    b.use('#b3a49c', { vary: 0.05 });
    const e = w * s * 0.56;
    b.face([[-e, y1 - 0.012, d + 0.01], [e, y1 - 0.012, d + 0.01], [e, y1 + d * 0.75, 0.002], [-e, y1 + d * 0.75, 0.002]]);
    b.face([[-e, y1 - 0.03, d + 0.01], [e, y1 - 0.03, d + 0.01], [e, y1 - 0.012, d + 0.01], [-e, y1 - 0.012, d + 0.01]], 0.85);
    for (const q of [-1, 1]) { const tri: Vec3[] = [[q * e, y1 - 0.03, 0], [q * e, y1 - 0.03, d + 0.01], [q * e, y1 - 0.012, d + 0.01], [q * e, y1 + d * 0.75, 0.002]]; b.face(q < 0 ? tri : tri.reverse(), 0.9); }
  }
  for (let k = 0; k < 2; k++) b.use(pick(b, BASALT), { vary: 0.07 }).move((k % 2 ? 1 : -1) * w * 0.12, h * (0.1 + k * 0.2), deep + 0.001, () => plate(b, box(w * 0.7, h * 0.095), 0.006));
};
/** Une lanterne de fer où dort une braise. */
export const lantern = (b: Builder, s = 1, metal = '#3f3338'): void => void b.size(s, s, s, () => {
  b.use('#ffb04a', { glow: 2, vary: 0 }).lathe([[0.018, 0], [0.026, 0.026], [0.018, 0.056]], 6, { smooth: false });
  b.use(metal, { vary: 0.04 });
  for (let k = 0; k < 4; k++) b.turn(k * 1.571, () => b.tube([[0.02, -0.004, 0.02], [0.02, 0.06, 0.02]], 0.0045, 3));
  b.lathe([[0.03, -0.012], [0.03, 0], [0, 0.001]], 6, { smooth: false });
  b.lathe([[0.036, 0.056], [0.012, 0.084], [0, 0.1]], 6, { smooth: false });
});
/** Le dallage des forteresses : des pierres noires, la terre rouge entre elles. */
const ward = (b: Builder, r: number, wave = 1, o: { from?: number; skip?: (u: number, f: number) => boolean } = {}): void => {
  const { from = 0.44, skip } = o;
  const reach = (a: number): number => r + 0.014 * Math.sin(a * 3 + wave);
  disk(b, reach, [[0, 0.03, REDEARTH], [0.4, 0.03, REDEARTH], [0.9, 0.028, '#b5563a'], [0.96, 0.012, ASHES], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']]);
  const rows = [0, 1, 2].map((k) => [from + k * 0.165, Math.min(0.93, from + (k + 1) * 0.165), 13 + k * 5] as const).filter((q) => q[1] - q[0] > 0.08);
  flags(b, reach, rows, (k) => b.use(k % 5 === 2 ? '#8f8084' : pick(b, BASALT), { vary: 0.07 }), 0.038, skip);
  scatter(b, reach, 7);
};
/** Des merlons le long d'un rebord droit, en z = 0. */
const merlons = (b: Builder, len: number, y: number, n: number, h = 0.055, deep = 0.045): void => {
  for (let k = 0; k < n; k++) {
    const x = ((k + 0.5) / n - 0.5) * len;
    b.use(pick(b, BASALT), { vary: 0.05 }).move(x, y, -deep / 2, () => b.box((len / n) * 0.62, h, deep, { bevel: 0 }));
    b.use('#b3a49c', { vary: 0.04 }).move(x, y + h, -deep / 2, () => b.box((len / n) * 0.7, 0.012, deep * 1.25, { bevel: 0 }));
  }
};
const redjoint = { joint: SEAM, glow: 3 as const, lit: 0.2, gap: 0.008, accent: 0 };
/** Des joints rouges tracés sur un pignon lisse : `[x0, y0, x1, y1]`, droits. */
const seams = (b: Builder, lines: ReadonlyArray<readonly [number, number, number, number]>, z = 0.006): void => {
  b.use(SEAM, { glow: 3, vary: 0 });
  for (const [x0, y0, x1, y1] of lines) b.face(flat(y0 === y1 ? box(x1 - x0, 0.009, (x0 + x1) / 2, y0) : box(0.009, y1 - y0, x0, y0), z));
};

/** Médiéval : un donjon noir aux joints rouges, ses contreforts, ses toits de lave vernissée, et le feu de guet à la place de la cloche. */
const blackKeep = (): Partial<Craft> => {
  const [z0, w, d, eave, peak] = [-0.18, 0.8, 0.42, 0.62, 1.08];
  const [k0, kz, top] = [0.3, 0.04, 1.28];
  return {
    seed: 7013,
    base: (b) => {
      ward(b, 0.7, 1, { skip: (u) => Math.abs(u - 0.14) < 0.03 });
      // Une rigole de lave, du pied de la tour au feu du village.
      crack(b, [[0.12, 0.2], [0.2, 0.28], [0.26, 0.36], [0.33, 0.37]], 0.036, { y: 0.046, lips: () => b.use('#a5968f', { vary: 0.05 }), lip: 0.02 });
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        mastaba(b, w, d, 0, eave, 0.03, 4, 0.17, { ...redjoint, sink: 0.3, skip: (x, _, s) => s === 0 && Math.abs(x) < 0.13, on: (len, s) => {
          for (const x of s % 2 ? [0] : [-0.29, 0.29]) b.move(x, 0.24, 0.024, () => lancet(b, 0.075, 0.2));
          if (s % 2 === 0) return;
          b.use(BASALT[1], { vary: 0.04 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave], [len / 2, eave], [0, peak - 0.05]], 0.034));
          seams(b, [[-0.14, 0.7, 0.14, 0.7], [-0.09, 0.8, 0.09, 0.8], [0, 0.7, 0, 0.8], [-0.07, 0.62, -0.07, 0.7], [0.07, 0.62, 0.07, 0.7], [-0.045, 0.8, -0.045, 0.89], [0.045, 0.8, 0.045, 0.89]]);
        } });
        for (const s of [-1, 1]) { b.move(s * 0.205, 0, d / 2, () => buttress(b, 0.06, 0.5, 0.085)); for (const z of [-0.13, 0.13]) b.move((s * w) / 2, 0, z, () => b.turn((s * Math.PI) / 2, () => buttress(b, 0.06, 0.48, 0.1))); }
        for (const x of [-0.28, 0, 0.28]) b.move(x, 0, -d / 2, () => b.turn(Math.PI, () => buttress(b, 0.06, 0.5, 0.09)));
      });
      // La tour de guet, en fruit, sa herse, son mâchicoulis.
      b.move(0, 0, kz, () => {
        mastaba(b, k0, k0, 0, top, 0.035, 8, 0.15, { ...redjoint, sink: 0.3, skip: (x, y, s) => (s === 0 && Math.abs(x) < 0.1 && y < 0.36) || (s === 2 && y < 0.8) || (s % 2 === 1 && y < 0.6 && x * (2 - s) > 0.03), on: (len, s) => {
          if (s !== 2) b.move(0, 1.0, 0.018, () => lancet(b, s ? 0.05 : 0.075, s ? 0.14 : 0.18));
          for (let k = 0; k < 4; k++) b.use(BASALT[2], { vary: 0.06 }).move(((k + 0.5) / 4 - 0.5) * len * 1.1, top - 0.07, 0.022, () => b.box(0.03, 0.07, 0.05, { bevel: 0 }));
        } });
        b.use(BASALT[1], { vary: 0.03 });
        loft(b, oblong(k0, k0, 0.01), [[0.0, top - 0.01], [0.052, top + 0.0], [0.052, top + 0.05], [0.03, top + 0.052], [-0.02, top + 0.052]]);
        walls(b, k0 + 0.1, k0 + 0.1, (len) => merlons(b, len, top + 0.05, 4, 0.06, 0.04));
        // La porte : l'arc brisé, la braise, la herse levée à demi.
        b.move(0, 0.055, k0 / 2 + 0.036, () => portcullis(b, 0.19, 0.29));
        for (let k = 0; k < 2; k++) b.use(k ? '#8f8084' : '#a5968f', { vary: 0.04 }).move(0, -0.2, k0 / 2 + 0.12 + k * 0.035, () => b.box(0.34 + k * 0.08, 0.25 - k * 0.024, 0.2 + k * 0.05, { bevel: 0.012 }));
        for (const s of [-1, 1]) { b.move(s * 0.1, 0.92, k0 / 2 + 0.045, () => banner(b, 0.08, 0.36, '#3f3338')); b.move(s * 0.19, 0.34, k0 / 2 + 0.09, () => { b.use('#3f3338', { vary: 0 }).tube([[-s * 0.035, 0.08, -0.06], [0, 0.105, 0]], 0.007, 4); lantern(b, 1.05); }); }
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = slopes(w + 0.14, d + 0.17, eave - 0.03, peak, 0.03, 0.02);
        for (const s of roof) tiles(b, s, { rows: 5, wide: 0.088, tip: 0.55, under: '#3a2a33', paint: glazed(b, GLAZE, 3) });
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 7, 0.032, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
        for (const s of roof) for (const u of [0, 1]) b.use(SCORIA[1], { vary: 0.03 }).tube([0, 0.35, 0.7, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.019, 4);
        for (const q of [-1, 1]) b.move(q * 0.43, 0, d / 2 + 0.02, () => bartizan(b, 0.084, 0.45, 0.74, 1.2));
      });
      // Le feu de guet, sous un toit en flèche.
      b.move(0, 0, kz, () => {
        for (const x of [-1, 1]) for (const z of [-1, 1]) column(b, x * 0.12, z * 0.12, top + 0.27, 0.024, { from: top + 0.04, lean: 0, sides: 5 });
        firebasket(b, top + 0.05, 1);
        const hat = pans(0.39, 0.012, top + 0.26, top + 0.68, 0.045);
        for (const s of hat) tiles(b, s, { rows: 4, wide: 0.08, tip: 0.5, under: '#5a2418', paint: ringed(b, GLAZE, [0, 2], [1]) });
        for (const s of hat) b.use(SCORIA[2], { vary: 0.04 }).tube([0, 0.4, 0.75, 1].map((v) => over(s, 0, v, 0.012)), [0.014, 0.012, 0.01, 0.008], 4);
        flag(b, [0, top + 0.64, 0], 0.22, BRASS, 0.011, 0.26);
      });
    },
    trade: (b) => {
      b.use('#a5968f', { vary: 0.04 }).move(-0.47, 0, 0.32, () => b.lathe([[0.16, -0.2], [0.16, 0.035], [0.12, 0.04], [0.115, 0.075], [0, 0.08]], 8, { smooth: false }));
      idol(b, -0.47, 0.32, { skin: (lit) => void b.use(lit ? '#a2596b' : pick(b, GLAZE), { glow: 1, vary: 0.1 }) });
      hearthfire(b, { wall: () => b.use(BASALT[1], { vary: 0.05 }), lip: () => b.use('#a5968f', { vary: 0.04 }), around: 9, smooth: false });
    },
    decor: (b) => {
      for (const [x, z, h, r] of [[-0.62, -0.2, 0.3, 0.045], [-0.6, -0.31, 0.46, 0.05], [0.62, -0.24, 0.36, 0.048]]) column(b, x, z, h, r);
      jar(b, 0.58, 0.08, 0.95, '#a9552f');
    },
  };
};
/** L'arc brisé, la braise au fond, la herse levée à demi. */
const portcullis = (b: Builder, w: number, h: number): void => {
  ember(b, ogive(w, h), 0.008);
  surround(b, ogive(w, h), w * 0.26, 0.05, (k) => b.use(k % 2 ? SCORIA[0] : '#a5968f', { vary: 0.05 }));
  b.use('#33282d', { vary: 0.03 });
  const n = w > 0.24 ? 5 : 4;
  for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * w * 0.86; b.face(flat(box(w * 0.058, h * 0.57 - Math.abs(x) * 0.7, x, h * 0.35), 0.03)); b.face(flat([[x - w * 0.045, h * 0.35], [x, h * 0.24], [x + w * 0.045, h * 0.35]], 0.03)); }
  for (const f of [0.44, 0.63]) b.face(flat(box(w * (1.02 - (f - 0.4) * 0.9), w * 0.058, 0, h * f), 0.032));
};
/** Une échauguette noire aux joints rouges, son toit en pointe. */
const bartizan = (b: Builder, r: number, y0: number, y1: number, high: number, rows = 3): void => {
  b.use(BASALT[0], { vary: 0.03 }).lathe([[r * 0.14, y0 - r * 2.5], [r * 0.6, y0 - r * 1.3], [r * 0.66, y0 - r * 1.25], [r * 1.13, y0 - r * 0.35], [r * 1.13, y0], [r, y0 + 0.005]], 9);
  b.use(SEAM, { glow: 3, vary: 0 }).lathe([[r * 0.95, y0], [r * 0.95, y1]], 10);
  stones(b, drum(() => r * 0.965, y0 + 0.005, y1), rows, r * 1.1, { closed: true, depth: 0.01, accent: 0, lit: 0.22 });
  for (const a of [0, 1.3, -1.3]) b.turn(a, () => b.move(0, (y0 + y1) / 2 - 0.045, r * 1.05, () => b.use('#ff8a3a', { glow: 2, vary: 0 }).face(flat(ogive(r * 0.36, 0.09, 2), 0.006))));
  tiles(b, crown({ rx: r * 1.55, low: y1 - 0.02, high, belly: -0.07 }), { rows: 4, wide: 0.085, tip: 0.5, closed: true, under: '#3a2a33', paint: ringed(b, GLAZE, [0, 2], [1]) });
  b.use(BRASS, { glow: 1 }).move(0, high - 0.02, 0, () => b.lathe([[0.016, -0.02], [0.01, 0.03], [0.02, 0.045], [0, 0.11]], 6));
};
/** Une corbeille de fer pleine de feu. */
export const firebasket = (b: Builder, y: number, s = 1): void => {
  b.use('#3f3338', { vary: 0.03 }).move(0, y, 0, () => b.lathe([[0.03 * s, 0], [0.04 * s, 0.03 * s], [0.095 * s, 0.08 * s], [0.1 * s, 0.095 * s], [0.08 * s, 0.095 * s]], 10));
  b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.084 * s, y + 0.085 * s], [0, y + 0.092 * s]], 9);
  flames(b, 0, y + 0.085 * s, 0, 0.68 * s, 5);
};

// --------------------------------------------- la vapeur de la terre (4)

export const FLANGE = '#6a3a34';
/** Un tuyau de cuivre rouge le long d'un tracé, ses brides. */
export const pipe = (b: Builder, path: readonly Vec3[], r: number, o: { flanges?: readonly number[]; color?: string; around?: number } = {}): void => {
  const { color = REDCOPPER, around = 6 } = o;
  // Les coudes se cassent en deux, pour rester ronds.
  const line = path.flatMap((p, k): Vec3[] => (k === 0 || k === path.length - 1 ? [p] : [k - 1, k + 1].map((j) => along(p, path[j], Math.min(0.4, (r * 1.7) / size(sub(p, path[j])))))));
  b.use(color, { glow: 1, vary: 0.03 }).tube(line, r, around);
  for (const f of o.flanges ?? path.slice(1).map((_, k) => k + 0.5)) {
    const k = Math.min(path.length - 2, Math.floor(f));
    upright(b, along(path[k], path[k + 1], f - k), along(path[k], path[k + 1], f - k + 1), () => b.use(FLANGE, { vary: 0.03 }).lathe([[r, -0.012], [r * 1.5, -0.01], [r * 1.5, 0.01], [r, 0.012]], around));
  }
};
/** Une vanne : un volant au joueur, face à +z. */
export const valve = (b: Builder, r: number): void => {
  b.use(FLANGE, { vary: 0 }).pitch(Math.PI / 2, () => b.lathe([[r * 0.3, -0.03], [r * 0.24, 0.02], [0, 0.022]], 7));
  team(b, 0);
  b.tube(Array.from({ length: 13 }, (_, k): Vec3 => [Math.sin((k / 12) * TAU) * r, Math.cos((k / 12) * TAU) * r, 0.016]), r * 0.15, 5);
  for (let k = 0; k < 2; k++) b.roll(k * 1.571 + 0.4, () => b.move(0, 0, 0.012, () => b.box(r * 1.9, r * 0.17, 0.008, { bevel: 0, middle: true })));
};
/** Un manomètre : cadran clair, zone rouge, aiguille. */
export const gauge = (b: Builder, r: number, f = 0.7): void => {
  const face = (q: number): Flat[] => round(q, 12).map(([x, y]): Flat => [-x, y]);
  b.use(BRASS, { glow: 1, vary: 0 });
  plate(b, face(r), 0.016);
  b.use('#fff6e4', { vary: 0 }).face(flat(face(r * 0.82), 0.0175));
  const at = (a: number, q: number, z = 0.019): Vec3 => [-Math.cos(a) * r * q, Math.sin(a) * r * q, z];
  for (let k = 0; k < 5; k++) { b.use(k > 2 ? '#d8451a' : k > 1 ? '#eeb03c' : '#7fae9a', { vary: 0 }); const [a, c] = [-0.5 + k * 0.83, -0.5 + (k + 0.86) * 0.83]; b.face([at(a, 0.76), at(c, 0.76), at(c, 0.58), at(a, 0.58)].reverse()); }
  const a = -0.5 + f * 4.15;
  b.use('#33282d', { vary: 0 }).face([at(a + 1.571, 0.09, 0.021), at(a, 0.64, 0.021), at(a - 1.571, 0.09, 0.021)].reverse());
};
/** Une soupape à cloche : le chapeau de laiton se soulève sur un petit nuage. */
const relief = (b: Builder, s = 1, steam = true): void => void b.size(s, s, s, () => {
  b.use(FLANGE, { vary: 0.03 }).lathe([[0.05, 0], [0.05, 0.018], [0.03, 0.024], [0.03, 0.06], [0.042, 0.066]], 9);
  b.use(BRASS, { glow: 1, vary: 0.02 }).move(0, 0.084, 0, () => b.lathe([[0.056, 0], [0.05, 0.022], [0.026, 0.044], [0.01, 0.05], [0.014, 0.066], [0, 0.074]], 10));
  b.use('#8a5a24', { vary: 0 }).lathe([[0.008, 0.06], [0.008, 0.09]], 5);
  if (steam) for (const q of [-1, 1]) puff(b, q * 0.062, 0.088, 0.01, 0.62);
});
/** Un mur de brique de lave : le fond, des briques d'un autre ton, un soubassement et des chaînes d'angle de basalte. */
const lavabrick = (b: Builder, w: number, d: number, y0: number, y1: number, share = 0.26, plinth = 0.1): void => {
  b.use(LAVABRICK, { vary: 0.012 });
  loft(b, oblong(w, d, 0.01), [[0, y0], [0, y1]], false);
  walls(b, w, d, (len) => {
    const [bw, bh] = [0.064, 0.031];
    const [rows, n] = [Math.floor((y1 - y0 - plinth) / bh), Math.round((len - 0.08) / bw)];
    for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
      const x = ((i + 0.5 + (k % 2) * 0.5) / n - 0.5) * (len - 0.1);
      if (b.random() > share || x > len / 2 - 0.08) continue;
      b.use(pick(b, BAKED), { vary: 0.05 }).face(flat(box(bw * 0.9, bh * 0.8, x, y0 + plinth + k * bh + 0.003), 0.004));
    }
  });
  if (plinth) mastaba(b, w + 0.02, d + 0.02, y0, y0 + plinth, 0.018, 1, 0.13, { sink: 0.3, accent: 0, lit: 0.4 });
  const n = Math.max(2, Math.round((y1 - y0 - plinth) / 0.085));
  const h = (y1 - y0 - plinth) / n;
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let k = 0; k < n; k++) { const [p, q] = k % 2 ? [0.075, 0.05] : [0.05, 0.075]; b.use(k % 2 ? BASALT[2] : BASALT[0], { vary: 0.04 }).move(x * (w / 2 - p / 2 + 0.009), y0 + plinth + k * h, z * (d / 2 - q / 2 + 0.009), () => loft(b, oblong(p, q, 0.006), [[0, 0.002], [0, h - 0.005]], false)); }
};
/** Un toit de cuivre rouge en berceau, le faîte le long de x ; `v` va du bord de devant (0) au bord de derrière (1). */
export const barrelroof = (w: number, d: number, low: number, rise: number): Spot => (u, v) => { const a = (v - 0.5) * Math.PI; return [(u - 0.5) * w, low + Math.max(0, Math.cos(a)) ** 0.72 * rise, -Math.sin(a) * (d / 2)]; };
export const copperroof = (b: Builder, roof: Spot, nu: number, nv: number, o: { ribs?: number; ends?: string } = {}): void => {
  const { ribs = nu, ends = LAVABRICK } = o;
  shell(b, roof, nu, nv, 0.018, (i, j) => b.use(COPPERY[(i * 2 + j) % 3], { glow: 1, vary: 0.04 }), () => b.use('#5d3328', { vary: 0 }), () => b.use('#9c5038', { glow: 1, vary: 0 }));
  b.use('#dc8258', { glow: 1, vary: 0.02 });
  for (let i = 0; i <= ribs; i++) b.tube(Array.from({ length: nv + 1 }, (_, j) => over(roof, i / ribs, j / nv, 0.004)), 0.0065, 3);
  // Les pignons, sous le berceau.
  for (const u of [0.03, 0.97]) { const fan = Array.from({ length: nv + 1 }, (_, j): Vec3 => { const p = roof(u, j / nv); return [p[0], p[1] - 0.012, p[2]]; }); b.use(ends, { vary: 0 }).face(u < 0.5 ? fan : fan.reverse()); }
};
/** Le collier du toit, une demi-pente à la fois. */
const saddle = (b: Builder, roof: Spot, v0: number, v1: number, n: number, lift = 0.016, point = 0.05): void => {
  frieze(b, (u, v) => roof(u, v / 2), v0, v1, n, lift, point);
  frieze(b, (u, v) => roof(1 - u, 1 - v / 2), v0, v1, n, lift, point);
};
/** Un hublot sur la braise : un cadre, le feu en trois tons. */
const eye = (b: Builder, r: number, o: { frame?: string; metal?: 0 | 1; thick?: number; n?: number; bars?: boolean; deep?: number } = {}): void => {
  const { frame = CREAM, metal = 0, thick = 0.2, n = 16, bars = false, deep = 0.022 } = o;
  const hoop2 = (q: number, y = 0): Flat[] => round(q, n).map(([p, s]): Flat => [-p, s + y]);
  b.use(frame, { glow: metal, vary: 0.02 });
  plate(b, hoop2(r * (1 + thick)), deep);
  b.use('#b8381a', { glow: 2, vary: 0 }).face(flat(hoop2(r), deep + 0.002));
  b.use('#ff7a2a', { glow: 2, vary: 0 }).face(flat(hoop2(r * 0.8, -r * 0.12), deep + 0.004));
  b.use('#ffc060', { glow: 2, vary: 0 }).face(flat(hoop2(r * 0.48, -r * 0.34), deep + 0.006));
  if (bars) b.use(frame, { glow: metal, vary: 0 }).face(flat(box(r * 0.13, r * 2, 0, -r), deep + 0.009)).face(flat(box(r * 2, r * 0.13, 0, -r * 0.06), deep + 0.009));
};
/** L'anneau de braise derrière la porte ronde, qui en déborde. */
const doorglow = (b: Builder, r: number, sill: number): void => void b.use('#ff7a2a', { glow: 2, vary: 0 }).move(0, sill, -0.006, () => plate(b, round(r, 18).map(([x, y]): Flat => [-x, Math.max(y, -sill)]), 0.016));
/** Le sol de l'industrie : des pavés rouges, une bordure claire. */
const yard = (b: Builder, r: number, wave = 1, o: { from?: number; skip?: (u: number, f: number) => boolean } = {}): void => {
  const { from = 0.5, skip } = o;
  const reach = (a: number): number => r + 0.012 * Math.sin(a * 4 + wave);
  disk(b, reach, [[0, 0.03, '#7d5a50'], [0.45, 0.03, '#7d5a50'], [0.86, 0.03, '#7d5a50'], [0.87, 0.045, '#a5968f'], [0.93, 0.045, '#a5968f'], [0.94, 0.012, ASHES], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']]);
  const rows = Array.from({ length: Math.round((0.86 - from) / 0.09) }, (_, k) => [from + k * 0.09, from + (k + 1) * 0.09, Math.round(28 * (from + k * 0.09) + 8)] as const);
  flags(b, reach, rows, () => b.use(pick(b, ['#b0705c', '#9d5f4e', '#c08470', '#8a5a4e']), { vary: 0.06 }), 0.036, skip);
};
/** Une baie cintrée de brique, ses barreaux, la braise derrière. */
const oriel = (b: Builder, w: number, h: number): void => {
  const line = arch(w, h, 6, 0, -h / 2);
  surround(b, line, w * 0.2, 0.02, (k) => b.use(k % 2 ? BASALT[2] : '#b3a49c', { vary: 0.04 }));
  b.use('#d8451a', { glow: 2, vary: 0 }).face(flat(line, 0.005));
  b.use('#ffab4e', { glow: 2, vary: 0 }).face(flat(arch(w, h * 0.6, 6, 0, -h / 2), 0.008));
  b.use('#4a3236', { vary: 0 });
  for (const q of [-0.25, 0, 0.25]) b.face(flat(box(0.008, h * 0.95, q * w, -h / 2), 0.011));
  b.face(flat(box(w, 0.008, 0, h * 0.08), 0.011));
};

/** Industriel : l'hôtel de la vapeur. Brique de lave, berceau de cuivre, l'horloge, et la chaleur de la terre qui monte par deux conduites. */
const steamHall = (): Partial<Craft> => {
  const [z0, w, d, top] = [-0.18, 0.9, 0.44, 0.56];
  const [t, stage] = [0.28, 1.14];
  const PALE = '#b3a49c';
  return {
    seed: 7014,
    base: (b) => yard(b, 0.7),
    walls: (b) => {
      b.move(0, 0, z0, () => {
        lavabrick(b, w, d, 0, top, 0.13);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(w, d, 0.015), [[0, top - 0.03], [0.022, top - 0.015], [0.022, top + 0.01], [0, top + 0.02]]);
        walls(b, w, d, (_, side) => { for (const x of side % 2 ? [0] : [-0.3, 0.3]) b.move(x, 0.3, 0.004, () => oriel(b, 0.13, 0.2)); });
      });
      // La tour du régulateur.
      b.move(0, 0, 0.05, () => {
        lavabrick(b, t, t, 0, stage, 0.13, 0.09);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(t, t, 0.012), [[0, stage - 0.02], [0.028, stage], [0.028, stage + 0.022], [0, stage + 0.03]], false);
        b.use(LAVABRICK, { vary: 0.01 });
        loft(b, oblong(t, t, 0.012), [[0, stage + 0.02], [0, stage + 0.25]], false);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(t, t, 0.012), [[0, stage + 0.24], [0.035, stage + 0.265], [0.035, stage + 0.285], [0, stage + 0.29]]);
        walls(b, t, t, (_, side) => {
          b.move(0, stage + 0.135, 0.002, () => (side % 2 ? gauge(b, 0.092, 0.4 + side * 0.12) : clock(b, 0.094)));
          if (!side) b.move(0, 0.82, 0.004, () => eye(b, 0.055, { frame: PALE, bars: true }));
        });
        b.move(0, 0.075, t / 2 + 0.006, () => { doorglow(b, 0.152, 0.115); roundDoor(b, 0.118, { frame: REDCOPPER, sill: PALE, metal: BRASS }); });
        for (let k = 0; k < 2; k++) b.use(PALE, { vary: 0.03 }).move(0, -0.2, t / 2 + 0.09 + k * 0.03, () => loft(b, oblong(0.36 + k * 0.08, 0.2 + k * 0.05, 0.02), [[0, 0], [0, 0.255 - k * 0.026], [-0.008, 0.263 - k * 0.026]]));
        // La marquise de cuivre, sur deux consoles.
        const canopy: Spot = (u, v) => { const q = u * 2 - 1; return [q * lerp(0.2, 0.165, v), 0.4 + v * 0.055 - q * q * 0.045, lerp(0.35, 0.14, v)]; };
        shell(b, canopy, 6, 2, 0.012, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#5d3328', { vary: 0 }), () => b.use(REDCOPPER, { glow: 1, vary: 0 }));
        for (const s of [-1, 1]) { b.use(FLANGE, { vary: 0 }).tube([[s * 0.15, 0.24, 0.145], [s * 0.165, 0.27, 0.23], [s * 0.18, 0.355, 0.33]], 0.009, 4); b.move(s * 0.093, 0.79, t / 2 + 0.03, () => banner(b, 0.075, 0.28, BRASS)); }
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = barrelroof(w + 0.07, d + 0.1, top + 0.012, 0.34);
        copperroof(b, roof, 8, 6);
        saddle(b, roof, 0.42, 0.78, 9, 0.02, 0.09);
        for (const s of [-1, 1]) b.move(s * 0.3, top + 0.34, 0, () => relief(b, 1.05));
        for (const s of [-1, 1]) b.move((s * w) / 2 + s * 0.012, top + 0.12, 0, () => b.turn((s * Math.PI) / 2, () => eye(b, 0.062, { frame: PALE, bars: true })));
      });
      b.move(0, 0, 0.05, () => {
        // Le dôme de cuivre et sa lanterne.
        const bulb: Flat[] = [[0.16, 0.285], [0.172, 0.33], [0.165, 0.39], [0.13, 0.455], [0.08, 0.5], [0.05, 0.525], [0.045, 0.55]];
        b.use(COPPERY[0], { glow: 1, vary: 0.02 }).lathe(bulb.map(([r, y]) => [r, stage + y] as const), 12, { smooth: false });
        for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; b.use('#dc8258', { glow: 1, vary: 0 }).tube(bulb.map(([r, y]): Vec3 => [Math.sin(a) * r, stage + y, Math.cos(a) * r]), 0.0055, 3); }
        b.use('#ffb04a', { glow: 2, vary: 0 }).lathe([[0.036, stage + 0.55], [0.036, stage + 0.605]], 8);
        b.use(COPPERY[2], { glow: 1, vary: 0 }).lathe([[0.062, stage + 0.6], [0.045, stage + 0.63], [0.016, stage + 0.65], [0.008, stage + 0.69], [0, stage + 0.7]], 9);
        flag(b, [0, stage + 0.66, 0], 0.32, BRASS, 0.01, 0.34);
      });
    },
    trade: (b) => {
      // Les deux conduites qui sortent de terre et montent à la tour, leurs vannes, leurs cols.
      for (const s of [-1, 1]) {
        pipe(b, [[s * 0.215, -0.1, 0.13], [s * 0.215, 0.74, 0.13], [s * 0.12, 0.86, 0.13]], 0.032, { flanges: [0.22, 0.6, 0.86] });
        b.use(FLANGE, { vary: 0.03 }).move(s * 0.215, 0, 0.13, () => b.lathe([[0.075, -0.1], [0.072, 0.05], [0.05, 0.06], [0.05, 0.085], [0.034, 0.09]], 10));
        b.move(s * 0.215, 0.33, 0.165, () => valve(b, 0.046));
      }
      // Derrière, la tête du puits : la vapeur haute, son échappement.
      b.move(0.34, 0, -0.5, () => wellhead(b, 1.25, 0.05, 1.4));
      idol(b, -0.47, 0.32, { stone: (k) => void b.use(k % 2 ? FLANGE : LAVABRICK, { vary: 0.03 }), skin: (lit) => void b.use(lit ? '#f0a47c' : pick(b, COPPERY), { glow: 1, vary: 0.08 }), trim: () => b.use(BRASS, { glow: 1, vary: 0 }) });
      b.use(PALE, { vary: 0.03 }).move(-0.47, 0, 0.32, () => b.lathe([[0.15, -0.2], [0.15, 0.05], [0.12, 0.062], [0, 0.064]], 12));
      hearthfire(b, { wall: () => b.use(LAVABRICK, { vary: 0.02 }), lip: () => b.use(REDCOPPER, { glow: 1, vary: 0.02 }) });
    },
    decor: (b) => {
      pipe(b, [[0.43, 0.03, 0.22], [0.43, 0.03, 0.02], [0.43, -0.1, 0.02]], 0.024, { flanges: [0.2, 0.75] });
      for (const s of [-1, 1]) lamppost(b, s * 0.235, 0.53);
    },
  };
};
/** La tête d'un puits de vapeur : un fût de cuivre, ses colliers, une bague au joueur, un panache. */
const wellhead = (b: Builder, h: number, r: number, steam = 1.5): void => {
  b.use(FLANGE, { vary: 0.03 }).lathe([[r * 2, -0.3], [r * 2, 0.06], [r * 1.4, 0.08], [r * 1.4, 0.12], [r, 0.13]], 9);
  b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[r, 0.1], [r, h - 0.07], [r * 1.24, h - 0.05], [r * 1.24, h - 0.01], [r, h], [r * 0.72, h], [r * 0.68, h - 0.05]], 9);
  b.use('#3b2c31', { vary: 0 }).lathe([[r * 0.7, h - 0.02], [0, h - 0.019]], 8);
  for (const f of [0.34, 0.62]) b.use(FLANGE, { vary: 0.02 }).move(0, h * f, 0, () => b.lathe([[r, 0], [r * 1.36, 0.004], [r * 1.36, 0.026], [r, 0.03]], 9));
  b.use(WHITE, { tint: 1, vary: 0 }).move(0, h * 0.8, 0, () => b.lathe([[r * 1.02, 0], [r * 1.14, 0.005], [r * 1.14, 0.09], [r * 1.02, 0.095]], 9));
  if (steam) puff(b, 0, h + 0.02, 0, steam);
};
const lamppost = (b: Builder, x: number, z: number, h = 0.3): void => void b.move(x, 0, z, () => { b.use(FLANGE, { vary: 0.02 }).lathe([[0.03, -0.1], [0.028, 0.03], [0.014, 0.05], [0.011, h], [0.024, h + 0.02]], 7); b.move(0, h + 0.03, 0, () => lantern(b, 1.1, BRASS)); });

// ------------------------------------------- la coque et les pastels (5)

/** Le sol de l'atome : une dalle sombre piquée d'éclats, bordée de corail ; la cendre autour. */
const terrazzo = (b: Builder, r: number, o: { stone?: string; edge?: string; lawn?: number; wave?: number; bits?: number } = {}): void => {
  const { stone = '#8b7a80', edge = CORAL, lawn = 0.84, wave = 1, bits = 34 } = o;
  const reach = (a: number): number => r + 0.012 * Math.sin(a * 3 + wave);
  disk(b, reach, [[0, 0.034, stone], [0.35, 0.034, stone], [lawn - 0.05, 0.033, stone], [lawn - 0.049, 0.04, edge], [lawn, 0.04, edge], [lawn + 0.012, 0.016, ASHES], [0.96, 0.012, REDEARTH], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']], 30);
  for (let k = 0; k < bits; k++) { const a = k * 2.4; const f = 0.28 + (lawn - 0.37) * Math.sqrt((k + 0.5) / bits); const [x, z] = [Math.sin(a) * reach(a) * f, Math.cos(a) * reach(a) * f]; const s = 0.012 + b.random() * 0.012; b.use([CREAM, CORAL, '#5b4d54', PEACH][k % 4], { vary: 0.03 }).face([[x - s, 0.037, z + s * 0.6], [x + s * 0.9, 0.037, z + s], [x + s * 0.5, 0.037, z - s]]); }
};
/** Une tour de refroidissement : un sablier pastel, deux filets clairs, un panache. */
export const cooler = (b: Builder, r: number, h: number, color: string, o: { steam?: number; band?: boolean; around?: number; legs?: boolean } = {}): void => {
  const { steam = 1, band = true, around = 18, legs = true } = o;
  const at = (v: number): number => r * (0.62 + 0.62 * Math.abs(v - 0.68) ** 1.7 * (v < 0.68 ? 1.18 : 2.4));
  const y0 = legs ? h * 0.07 : 0;
  if (legs) {
    b.use(CREAM, { vary: 0.02 });
    for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; b.tube([[Math.sin(a) * r, -0.08, Math.cos(a) * r], [Math.sin(a + 0.2) * at(0), y0 + 0.01, Math.cos(a + 0.2) * at(0)]], r * 0.05, 3); }
    b.use('#d8451a', { glow: 2, vary: 0 }).lathe([[r * 0.7, -0.05], [r * 0.7, y0 + 0.01]], 10);
  }
  b.use(color, { vary: 0.01 }).lathe(Array.from({ length: 9 }, (_, k): readonly [number, number] => [at(k / 8), lerp(y0, h, k / 8)]), around);
  b.use(CREAM, { vary: 0 }).lathe([[at(1), h - 0.004], [at(1) * 1.07, h], [at(1) * 1.07, h + r * 0.12], [at(1) * 0.94, h + r * 0.12], [at(1) * 0.86, h - r * 0.1]], around);
  b.use('#6e5a62', { vary: 0 }).lathe([[at(1) * 0.9, h - r * 0.03], [0, h - r * 0.02]], 10);
  if (band) for (const v of [0.76, 0.86]) { const [y1, y2] = [lerp(y0, h, v), lerp(y0, h, v + 0.07)]; b.use(v < 0.8 ? WHITE : CREAM, { tint: v < 0.8 ? 1 : 0, vary: 0 }).lathe([[at(v), y1 - 0.001], [at(v) * 1.03 + 0.002, y1 + 0.003], [at(v + 0.07) * 1.03 + 0.002, y2 - 0.003], [at(v + 0.07), y2]], around); }
  if (steam) for (const [dx, dy, dz, q] of [[-0.2, 0.2, 0, 0.5], [0.25, 0.36, 0.1, 0.55], [0.0, 0.72, -0.1, 0.6], [0.3, 1.05, 0, 0.42]]) b.use(STEAM, { vary: 0.01, sway: 0.02 }).move(dx * r, h + dy * r, dz * r, () => b.ball(q * r * steam, q * r * steam * 0.82, q * r * steam, { detail: 1 }));
};
/** La lampe à lave : un pied, une ogive de verre ambré, les bulles qui montent, un chapeau. */
const lavalamp = (b: Builder, h: number, r: number, metal = BRASS): void => {
  b.use(metal, { glow: 1, vary: 0.01 }).lathe([[r * 1.05, -0.12], [r * 0.62, h * 0.1], [r * 0.6, h * 0.12], [r, h * 0.25], [r * 1.03, h * 0.262]], 14);
  const glass: ReadonlyArray<readonly [string, number, number, number, number]> = [['#ff6a26', 0.98, 0.26, 1, 0.34], ['#ff8636', 1, 0.34, 0.93, 0.48], ['#ffa24a', 0.93, 0.48, 0.82, 0.63], ['#ffbe66', 0.82, 0.63, 0.68, 0.77], ['#ffd68c', 0.68, 0.77, 0.56, 0.88]];
  for (const [c, r0, y0, r1, y1] of glass) b.use(c, { glow: 2, vary: 0 }).lathe([[r * r0, h * y0], [r * r1, h * y1]], 14);
  b.use(metal, { glow: 1, vary: 0.01 }).lathe([[r * 0.6, h * 0.87], [r * 0.62, h * 0.885], [r * 0.36, h * 0.985], [r * 0.3, h], [0, h + 0.004]], 14);
  // Les bulles touchent le verre et débordent un peu : on les voit de tous les côtés.
  for (const [y, a, q, s] of [[0.44, 1.9, 0.56, 0.5], [0.5, 4.2, 0.52, 0.48], [0.58, 0.2, 0.56, 0.4], [0.68, 2.6, 0.46, 0.38], [0.72, 5.2, 0.44, 0.36], [0.8, 0.8, 0.4, 0.28]]) b.use('#e8340f', { glow: 2, vary: 0.02 }).move(Math.sin(a) * r * q, h * y, Math.cos(a) * r * q, () => b.ball(r * s, r * s * 1.25, r * s, { detail: 1 }));
};
/** Des coulées rayées au joueur, qui descendent d'un cratère. */
const streaks = (b: Builder, skin: Spot, n: number, longs: readonly number[], top = 0.98, lift = 0.01): void => {
  for (let i = 0; i < n; i++) {
    const long = longs[i % longs.length];
    const at = (q: number, v: number): Vec3 => over(skin, (i + 0.5 + q) / n, v, lift);
    const paint = (): void => void b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.01 });
    for (let j = 0; j < 4; j++) { const [v0, v1] = [lerp(long, top, j / 4), lerp(long, top, (j + 1) / 4)]; paint(); b.face([at(-0.42, v0), at(0.42, v0), at(0.42, v1), at(-0.42, v1)]); }
    paint();
    b.face([at(-0.42, long), at(-0.24, long - 0.05), at(0, long - 0.07), at(0.24, long - 0.05), at(0.42, long)]);
  }
};
/** Le battant des portes de l'atome : au joueur, un hublot sur la braise. */
export const porthole = (b: Builder, r: number, pale: () => void): void => {
  b.use(WHITE, { tint: 1, vary: 0 });
  plate(b, disc(r * 0.92, 0.14), 0.008);
  pale();
  b.move(0, r * 0.43, 0.008, () => plate(b, disc(r * 0.4, 0, 12), 0.006));
  b.use('#ff9a3c', { glow: 2, vary: 0 }).move(0, r * 0.51, 0.016, () => b.face(flat(disc(r * 0.32, 0, 12))));
};

/** Atomique : la salle commune est un volcan de béton mince, rayé au joueur ; le salon du cratère, la braise dans les hublots. */
const crater = (): Partial<Craft> => {
  const [z0, rx, rz] = [-0.15, 0.44, 0.37];
  const cone = (v: number): Flat => [lerp(1.3, 0.44, Math.sin(clamp(v, 0, 1) * 1.571) ** 0.82), 0.4 + 0.62 * clamp(v, 0, 1) ** 1.35];
  return {
    seed: 7015,
    base: (b) => terrazzo(b, 0.71),
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.size(rx, 1, rz, () => {
          b.use(CREAM, { vary: 0.01 }).lathe([[1.12, -0.25], [1.12, 0.055], [1.08, 0.07], [0, 0.075]], 26);
          b.use(CRUST, { vary: 0.01 }).lathe([[0.965, 0.07], [0.895, 0.48]], 26);
        });
        // Entre des ailettes claires, du verre teinté et des hublots sur la braise.
        const n = 18;
        const wall = (u: number, y: number, lift = 0): Vec3 => { const f = lerp(1.0, 0.93, (y - 0.07) / 0.41) + lift; return [Math.sin(u * TAU) * rx * f, y, Math.cos(u * TAU) * rz * f]; };
        for (let k = 0; k < n; k++) {
          const [u0, u1] = [k / n, (k + 1) / n];
          if (Math.abs(k + 0.5 - n / 2) > n / 2 - 1.6) continue;
          if (k % 3 === 1) { const [p, q] = [wall(u0 + 0.5 / n, 0.26, 0.012), wall(u0 + 0.5 / n + 0.01, 0.26, 0.012)]; b.move(...p, () => b.turn(Math.atan2(-(q[2] - p[2]), q[0] - p[0]), () => eye(b, 0.066, { frame: k % 2 ? CREAM : CORAL }))); }
          else for (const [c, y0, y1, glow] of [[k % 3 ? '#e8682a' : '#d8501f', 0.08, 0.2, 2], [k % 3 ? TINTED : '#f0a860', 0.2, 0.44, 1]] as const) b.use(c, { glow, vary: 0.02 }).face([wall(u0, y0), wall(u1, y0), wall(u1, y1), wall(u0, y1)]);
          b.use(CREAM, { vary: 0.01 });
          const [p, q] = [wall(u0, 0.07, 0.01), wall(u0, 0.46, 0.012)];
          bar(b, p, q, 0.014, 0.03, [p[2] / rz, 0, -p[0] / rx]);
        }
      });
      b.move(0, 0.072, z0 + rz + 0.012, () => { doorglow(b, 0.17, 0.125); roundDoor(b, 0.13, { frame: CREAM, sill: CREAM, leaf: () => porthole(b, 0.13, () => b.use(CREAM, { vary: 0 })) }); });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const skin: Spot = (u, v) => { const [f, y] = cone(v); return [Math.sin(u * TAU) * rx * f, y, Math.cos(u * TAU) * rz * f]; };
        b.size(rx, 1, rz, () => {
          b.use(mix(CRUST, '#2a2025', 0.3), { vary: 0 }).lathe([[0.9, 0.44], [1.24, 0.375]], 28);
          b.use(CREAM, { vary: 0 }).lathe([[1.24, 0.375], [1.32, 0.378], [1.33, 0.396], [1.3, 0.408]], 28);
          b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 }).lathe(Array.from({ length: 9 }, (_, k) => cone(k / 8)), 28);
        });
        streaks(b, skin, 14, [0.2, 0.42, 0.3, 0.5]);
        // Le salon du cratère : une bague claire, une lentille de feu, des hublots.
        b.size(1, 1, rz / rx, () => craterlens(b, 0.2, 1.0));
      });
      // L'auvent en boomerang.
      const wing: Spot = (u, v) => { const q = u * 2 - 1; const f = Math.abs(q); return [q * 0.27, 0.41 + 0.1 * f ** 1.6 + (1 - v) * 0.02, lerp(0.5 - 0.12 * f ** 1.6, 0.24 - 0.04 * f, v)]; };
      shell(b, wing, 10, 2, 0.022, () => cream(b, 0), () => b.use(CORAL, { vary: 0.01 }), () => b.use(CORAL, { vary: 0 }));
      for (const s of [-1, 1]) b.use(CREAM, { vary: 0 }).tube([[s * 0.2, 0, 0.42], [s * 0.17, 0.43, 0.4]], [0.009, 0.013], 5);
    },
    trade: (b) => {
      b.move(0.5, 0, -0.03, () => { b.use(CREAM, { vary: 0.01 }).lathe([[0.13, -0.3], [0.13, 0.05], [0.11, 0.07], [0, 0.072]], 16); b.move(0, 0.06, 0, () => lavalamp(b, 1.3, 0.1)); b.move(0, 1.5, 0, () => starburst(b, 0.15)); });
      b.move(-0.44, 0, -0.42, () => cooler(b, 0.15, 0.72, LILAC));
      b.use(CREAM, { vary: 0.01 }).move(-0.47, 0, 0.32, () => b.lathe([[0.15, -0.2], [0.15, 0.05], [0.13, 0.065], [0, 0.068]], 18));
      idol(b, -0.47, 0.32, { stone: (k) => void b.use([AQUAPALE, PEACH, AQUAPALE][k], { vary: 0.01 }), skin: (lit) => void b.use(lit ? '#ffb79c' : pick(b, [CORAL, '#f08868', '#ffa68a']), { vary: 0.03 }), trim: () => b.use(SHELLAC, { vary: 0 }), band: () => b.use(CREAM, { vary: 0 }) });
      hearthfire(b, { wall: () => b.use(CREAM, { vary: 0.01 }), lip: () => b.use(CORAL, { vary: 0.01 }), around: 18 });
    },
    decor: (b) => {
      for (const [x, z, s] of [[-0.24, 0.42, 0.11], [0.24, 0.5, 0.1]]) aloe(b, x, 0.034, z, s);
    },
  };
};
/** Le haut d'un volcan de l'atome : une bague claire percée de hublots, une lentille de feu sous ses nervures. */
const craterlens = (b: Builder, r: number, y: number, n = 11): void => void b.move(0, y, 0, () => {
  const s = r / 0.2;
  b.use(CREAM, { vary: 0 }).lathe([[0.95 * r, 0], [1.075 * r, 0.012 * s], [1.075 * r, 0.09 * s], [1.175 * r, 0.1 * s], [1.175 * r, 0.12 * s], [0.95 * r, 0.13 * s], [0.85 * r, 0.1 * s]], 22);
  b.use('#ff7a2a', { glow: 2, vary: 0 }).lathe([[0.9 * r, 0.1 * s], [0.75 * r, 0.15 * s], [0.45 * r, 0.185 * s], [0, 0.2 * s]], 16);
  b.use('#ffc060', { glow: 2, vary: 0 }).lathe([[0.43 * r, 0.188 * s], [0, 0.206 * s]], 12, { rough: 0.1 });
  b.use(CREAM, { vary: 0 });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; b.tube([[0.9, 0.115], [0.75, 0.155], [0.45, 0.19], [0, 0.205]].map(([q, h]): Vec3 => [Math.sin(a) * q * r, h * s, Math.cos(a) * q * r]), 0.006 * s, 3); }
  for (let k = 0; k < n; k++) b.turn((k * TAU) / n, () => b.move(0, 0.03 * s, 1.065 * r, () => { b.use(k % 2 ? '#ff8a3a' : AQUAPALE, { glow: k % 2 ? 2 : 1, vary: 0 }); plate(b, disc(0.02 * s, 0, 8), 0.005); }));
});
/** Un aloès : des lames charnues, une hampe de fleurs rouges. */
export const aloe = (b: Builder, x: number, y: number, z: number, s: number, bloom = true): void => {
  for (let k = 0; k < 10; k++) { const a = k * 2.4; b.use(k % 2 ? '#7fae86' : '#a5cc98', { vary: 0.06, sway: 0.01 }).blade([x, y, z], [Math.cos(a), 0.45 + (k / 10) * 1.6, Math.sin(a)], s * (1 - k * 0.02), s * 0.28, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.85 + k * 0.02, 0.01, s * 0.12); }
  if (!bloom) return;
  b.use('#8fae6a', { sway: 0.02 }).tube([[x, y, z], [x + s * 0.12, y + s * 1.7, z]], s * 0.035, 4);
  for (let k = 0; k < 5; k++) b.use(k % 2 ? '#ff6a3a' : '#ff8f4a', { vary: 0.05, sway: 0.02 }).move(x + s * (0.08 + k * 0.011), y + s * (1.15 + k * 0.14), z, () => b.lathe([[s * 0.11 * (1 - k * 0.14), 0], [s * 0.04, s * 0.16], [0, s * 0.17]], 5, { smooth: false }));
};

// ------------------------------------------------ la céramique noire (6)

export const onyx = (b: Builder, color: string = ONYX): void => void b.use(color, { glow: 1, vary: 0.02 });
export const gilt = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0.01 });
/** La veine : un fil de lave que l'on conduit. */
export const vein = (b: Builder, path: readonly Vec3[], r: number, around = 5): void => void b.use('#ff7a2a', { glow: 2, vary: 0 }).tube(path, r, around);
/** Les joints d'or d'une coque réparée : des lignes brisées, du pied vers le haut, une branche chacune. */
export const kintsugi = (b: Builder, skin: Spot, n: number, v0: number, v1: number, r = 0.0055, u0 = 0, u1 = 1): void => {
  const step = (u1 - u0) / n;
  for (let k = 0; k < n; k++) {
    let u = u0 + (k + 0.3 + b.random() * 0.4) * step;
    const line = Array.from({ length: 6 }, (_, j): Flat => { if (j) u += (b.random() - 0.5) * step * 0.7; return [u, lerp(v0, v1, j / 5)]; });
    gilt(b);
    b.tube(line.map(([p, v]) => over(skin, p, v, r * 0.4)), r, 4);
    const [p, v] = line[2];
    const s = k % 2 ? 1 : -1;
    b.tube(([[p, v], [p + s * step * 0.32, v + (v1 - v0) * 0.09], [p + s * step * 0.5, v + (v1 - v0) * 0.24]] as const).map(([q, e]) => over(skin, q, e, r * 0.4)), [r, r * 0.9, r * 0.6], 4);
  }
};
/** Le sol des étoiles : de grandes dalles noires, l'or entre elles, un anneau de lave conduite. */
const lacquer = (b: Builder, r: number, o: { rings?: ReadonlyArray<readonly [number, number, number]>; flow?: number; wave?: number; skip?: (u: number, f: number) => boolean } = {}): void => {
  const { rings = [[0.42, 0.66, 9], [0.74, 0.92, 14]], flow = 0.7, wave = 1, skip } = o;
  const reach = (a: number): number => r + 0.012 * Math.sin(a * 5 + wave);
  const shine: Skin = { glow: 1 };
  disk(b, reach, [[0, 0.03, ONYX, shine], [0.4, 0.03, ONYX, shine], [flow - 0.03, 0.031, GOLD, shine], [flow - 0.018, 0.034, GOLD, shine], [flow - 0.017, 0.026, '#ff7a2a', { glow: 2 }], [flow + 0.017, 0.026, '#ff7a2a', { glow: 2 }], [flow + 0.018, 0.034, GOLD, shine], [0.93, 0.031, GOLD, shine], [0.945, 0.012, ASHES], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']], 32);
  flags(b, reach, rings, (k) => b.use(k % 4 === 1 ? ONYXPALE : mix(ONYX, ONYXPALE, 0.3 * b.random()), { glow: 1, vary: 0.03 }), 0.038, skip);
};
/** Une voile qui boit la chaleur : un pétale mince doublé de cuivre, son mât courbe, une nervure de braise. */
export const heatsail = (b: Builder, foot: Vec3, head: Vec3, w: number, o: { lean?: number; own?: (i: number, j: number) => boolean; mast?: number } = {}): void => {
  const { lean = 0.3, own = (_, j) => j === 2, mast = 0.012 } = o;
  const axis = sub(head, foot);
  const l = size(axis);
  b.move(...foot, () => b.turn(Math.atan2(axis[0], axis[2]), () => b.pitch(-Math.atan2(axis[1], Math.hypot(axis[0], axis[2])), () => {
    // Le long de z ; le creux de la voile regarde vers le haut.
    const skin: Spot = (u, v) => { const t = clamp(1 - v, 0, 1); const half = w * Math.sin(Math.min(1, 0.12 + t * 0.9) * Math.PI) ** 0.62 * 0.5; const q = u * 2 - 1; return [q * half, lean * (t * t - t) * l * 0.6 + q * q * half * 0.45, t * l]; };
    shell(b, skin, 4, 6, 0.01, (i, j) => (own(i, j) ? team(b, 0.004) : b.use(j === 1 ? CREAM : (i + j) % 2 ? ONYXPALE : '#857a90', { glow: 1, vary: 0.02, sway: 0.004 })), () => b.use('#e8a05a', { glow: 1, vary: 0 }), () => gilt(b));
    vein(b, [0.05, 0.35, 0.65, 0.95].map((v) => over(skin, 0.5, v, 0.004)), 0.006, 4);
    gilt(b);
    for (const u of [0.25, 0.75]) b.tube([0.08, 0.35, 0.62, 0.9].map((v) => over(skin, u, v, 0.002)), 0.0035, 3);
    if (mast) { onyx(b); b.tube([0.98, 0.65, 0.35, 0.05].map((v) => over(skin, 0.5, v, -0.018)), [mast * 1.3, mast, mast * 0.8, mast * 0.4], 5); }
  })));
};
/** L'anneau qui flotte, en céramique noire et en braise. */
const emberhalo = (b: Builder, r: number, h: number, n: number): void => recast(b, (c, s) => (c === '#a4e6dd' ? ['#ff8a3a', { ...s, glow: 2 }] : c === '#cf9a5f' || c === CREAM ? [ONYXPALE, { ...s, glow: 1 }] : [c, s]), () => halo(b, r, h, n));

/** Stellaire : cinq pétales de céramique noire recousus d'or tiennent la lave au creux de la main ; les voiles boivent sa chaleur. */
const lavaLotus = (): Partial<Craft> => {
  const z0 = -0.12;
  const line = (v: number): Flat => [0.42 + 0.07 * Math.sin(v * 2.6) - 0.19 * v ** 2.2, 0.07 + v * 1.0];
  return {
    seed: 7016,
    base: (b) => lacquer(b, 0.71, { flow: 0.86, rings: [[0.56, 0.7, 13], [0.7, 0.82, 17]] }),
    walls: (b) => {
      b.move(0, 0, z0, () => {
        onyx(b);
        b.lathe([[0.55, -0.25], [0.55, 0.05], [0.53, 0.07], [0.5, 0.07]], 28);
        gilt(b);
        b.lathe([[0.532, 0.066], [0.538, 0.074], [0.52, 0.078], [0.515, 0.068]], 28);
        b.use('#7a2412', { glow: 2, vary: 0 }).lathe([[0.5, 0.062], [0.3, 0.066], [0, 0.07]], 20);
        for (let q = 0; q < 5; q++) {
          // Entre les pétales, un verre fumé où la braise monte.
          const glass = petal((q + 0.5) / 5, 0.2, (v) => { const [r, y] = line(v * 0.6); return [r * 0.95, y]; }, () => 1);
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) b.use(['#ff9a4a', '#e8682a', '#a83e26'][j], { glow: 2, vary: 0.03 }).face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => glass(x / 3, y / 3)));
          gilt(b);
          for (const j of [1, 2, 3]) b.tube(Array.from({ length: 4 }, (_, i) => glass(i / 3, j / 3)), 0.006, 4);
          const skin = petal(q / 5, 0.172, line, (v) => 1 - 0.1 * Math.sin(v * Math.PI) - 0.86 * v ** 5);
          shell(b, skin, 4, 8, 0.03, (i, j) => onyx(b, mix(ONYX, ONYXPALE, 0.1 * j + (i % 2) * 0.1)), () => b.use('#e8682a', { glow: 1, vary: 0.02 }), () => gilt(b));
          kintsugi(b, skin, 2, 0.02, 0.86, 0.008, 0.1, 0.9);
        }
      });
      b.move(0, 0.07, z0 + 0.455, () => { doorglow(b, 0.183, 0.13); roundDoor(b, 0.14, { frame: ONYX, sill: GOLD, deep: 0.05, leaf: () => porthole(b, 0.14, () => gilt(b)) }); });
      for (let k = 0; k < 3; k++) { onyx(b, k % 2 ? ONYXPALE : ONYX); b.move(0, 0.026, 0.5 + k * 0.055, () => b.box(0.3 - k * 0.04, 0.022, 0.046, { bevel: 0.004 })); }
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        // Le cœur : une goutte de lave tenue dans un verre, ses bulles, sa bague d'or.
        const drop: ReadonlyArray<readonly [string, number, number, number, number]> = [['#e8481a', 0.18, 0.3, 0.23, 0.6], ['#ff6a26', 0.23, 0.6, 0.225, 0.8], ['#ff8a3a', 0.225, 0.8, 0.18, 0.95], ['#ffa850', 0.18, 0.95, 0.11, 1.08], ['#ffc878', 0.11, 1.08, 0.05, 1.2]];
        for (const [c, r0, y0, r1, y1] of drop) b.use(c, { glow: 2, vary: 0 }).lathe([[r0, y0], [r1, y1]], 16);
        for (const [y, a, q, s] of [[0.9, 0.5, 0.16, 0.07], [0.98, 2.4, 0.11, 0.06], [0.88, 4.0, 0.16, 0.07], [1.05, 5.2, 0.07, 0.05]]) b.use('#e8340f', { glow: 2, vary: 0.02 }).move(Math.sin(a) * q, y, Math.cos(a) * q, () => b.ball(s, s * 1.2, s, { detail: 1 }));
        gilt(b);
        b.lathe([[0.052, 1.17], [0.075, 1.19], [0.075, 1.21], [0.045, 1.24], [0.03, 1.32], [0, 1.33]], 12);
        // Les voiles, en fleur au-dessus.
        for (let k = 0; k < 5; k++) { const a = ((k + 0.5) / 5) * TAU; heatsail(b, [Math.sin(a) * 0.03, 1.24, Math.cos(a) * 0.03], [Math.sin(a) * 0.4, k === 2 ? 1.86 : 1.66 + (k % 2) * 0.09, Math.cos(a) * 0.4], 0.27, { lean: 0.5 }); }
        b.move(0, 0.9, 0, () => b.roll(0.08, () => b.pitch(0.08, () => emberhalo(b, 0.55, 0.045, 26))));
      });
    },
    trade: (b) => {
      onyx(b);
      b.move(-0.47, 0, 0.32, () => { b.lathe([[0.15, -0.2], [0.15, 0.05], [0.125, 0.065], [0, 0.068]], 18); b.use('#ff7a2a', { glow: 2, vary: 0 }).lathe([[0.112, 0.069], [0.098, 0.071]], 16); });
      idol(b, -0.47, 0.32, { stone: (k) => onyx(b, k % 2 ? ONYXPALE : ONYX), skin: (lit) => void b.use(lit ? '#a394b8' : pick(b, [ONYX, ONYXPALE, '#4d4454']), { glow: 1, vary: 0.05 }), trim: () => gilt(b), band: () => gilt(b) });
      hearthfire(b, { wall: () => onyx(b), lip: () => gilt(b), around: 18 });
    },
    decor: (b) => {
      for (const [x, z, s] of [[-0.24, 0.5, 0.09], [0.24, 0.55, 0.08]]) aloe(b, x, 0.03, z, s);
    },
  };
};

// -------------------------------------------------------------- hutte

/** Un chapelet de piments qui sèche. */
const ristra = (b: Builder, x: number, y: number, z: number, long = 0.14, n = 8): void => {
  b.use('#7c8a3f', { vary: 0.05 }).tube([[x, y, z], [x, y - long, z]], 0.005, 3);
  for (let k = 0; k < n; k++) { const a = k * 2.4; b.use(k % 3 ? '#d8321f' : '#f0622a', { vary: 0.08 }).tube([[x, y - 0.015 - (k / n) * long, z], [x + Math.sin(a) * 0.02, y - 0.03 - (k / n) * long, z + Math.cos(a) * 0.018], [x + Math.sin(a) * 0.027, y - 0.056 - (k / n) * long, z + Math.cos(a) * 0.025]], [0.008, 0.009, 0.001], 4); }
};
/** Un pied de piments : une touffe, des gousses rouges qui pendent. */
const pepper = (b: Builder, x: number, y: number, z: number, r: number, n = 7, fruit = '#e2341f'): void => {
  shrub(b, x, y + r * 0.8, z, r, 10, '#4f8a3c', '#97c455');
  for (let k = 0; k < n; k++) { const a = k * 2.4 + 0.5; const f = r * 0.92; const h = y + r * (0.55 + (k % 3) * 0.38); b.use(k % 4 === 3 ? '#ffb02e' : fruit, { vary: 0.06, sway: 0.01 }).tube([[x + Math.sin(a) * f, h + r * 0.25, z + Math.cos(a) * f], [x + Math.sin(a) * f * 1.12, h, z + Math.cos(a) * f * 1.12], [x + Math.sin(a) * f * 1.1, h - r * 0.4, z + Math.cos(a) * f * 1.1]], [r * 0.13, r * 0.16, r * 0.02], 4); }
};
/** Un évent de pierre : un tambour de blocs qui se resserre, la braise au fond. */
const vent = (b: Builder, r0: number, r1: number, y0: number, y1: number, rows: number, o: { joint?: string; glow?: 0 | 3; team?: boolean } = {}): void => {
  const at = (y: number): number => lerp(r0, r1, clamp((y - y0) / (y1 - y0), 0, 1));
  b.use(o.joint ?? JOINT, { glow: o.glow ?? 0, vary: 0.01 }).lathe([[at(y0), y0 - 0.02], [at(y1), y1]], 14);
  const side = drum(at, y0, y1);
  stones(b, side, rows, 0.12, { closed: true, depth: 0.018 });
  if (o.team ?? true) frieze(b, side, 0.52, 0.84, 12, 0.026, 0.14);
  b.use(SCORIA[0], { vary: 0.03 }).lathe([[r1 * 0.98, y1 - 0.02], [r1 * 1.24, y1 - 0.01], [r1 * 1.24, y1 + 0.03], [r1 * 0.86, y1 + 0.035], [r1 * 0.78, y1 - 0.03]], 12);
  b.use('#8a2412', { glow: 2, vary: 0 }).lathe([[r1 * 0.84, y1], [r1 * 0.5, y1 + 0.004]], 11);
  b.use(LAVA, { glow: 2, vary: 0 }).lathe([[r1 * 0.55, y1 + 0.004], [0, y1 + 0.012]], 10, { rough: 0.12 });
};

/** Bronze : une petite maison-mastaba, son toit où sèchent les piments, l'escalier dehors, l'évent où rougeoie la terre. */
const terraceHouse = (): Partial<Craft> => {
  const [x0, z0, w, d, h] = [-0.03, -0.13, 0.62, 0.44, 0.5];
  return {
    seed: 7022,
    base: (b) => {
      cinders(b, 0.63, 2, 9);
      crack(b, [[-0.3, 0.32], [-0.2, 0.42], [-0.08, 0.47], [0.05, 0.53]], 0.024, { y: 0.045 });
      for (const [x, z, q, r] of [[-0.5, -0.24, 0.42, 0.048], [-0.44, -0.35, 0.68, 0.055], [-0.34, -0.44, 0.46, 0.048]]) column(b, x, z, q, r);
    },
    walls: (b) => {
      b.move(x0, 0, z0, () => {
        mastaba(b, w, d, 0, h, 0.075, 4, 0.14, { sink: 0.3, skip: (x, y, s) => s === 0 && Math.abs(x) < 0.15 && y < 0.36, on: (_, s, face) => { if (s < 2 || s === 3) pour(b, face, s ? 5 : 8, 0.5, { skip: (u) => !s && Math.abs(u - 0.5) < 0.27 }); } });
        terrace(b, w, d, h);
        // Une petite fenêtre de braise de chaque côté, au ras du linteau.
        for (const s of [-1, 1]) b.move(s * 0.225, 0.27, d / 2 + 0.05, () => { b.use(mix(BASALT[2], EDGE, 0.3), { vary: 0.03 }).move(0, -0.018, 0, () => plate(b, trapeze(0.105, 0.115, 0.085), 0.012)); b.move(0, 0, 0.014, () => ember(b, trapeze(0.066, 0.078, 0.052))); });
      });
      b.move(x0, 0, z0 + d / 2 + 0.055, () => {
        for (const s of [-1, 1]) b.move(s * 0.145, 0, 0.0, () => mastaba(b, 0.062, 0.09, 0, 0.35, 0.02, 3, 0.12, { sink: 0.25, lit: 0.45 }));
        b.use(mix(BASALT[2], EDGE, 0.25), { vary: 0.04 }).move(0, 0.33, 0.0, () => b.box(0.38, 0.075, 0.13, { bevel: 0.014 }));
        b.use(BRASS, { glow: 1, vary: 0.02 }).move(0, 0.404, 0, () => b.box(0.34, 0.022, 0.1, { bevel: 0.006 }));
        ember(b, trapeze(0.225, 0.335, 0.18), 0.02);
        cloth(b, (u, v) => [-0.1 + u * 0.075 * (1 + v * 0.5), 0.035 + v * 0.29, 0.042 + Math.sin(u * 7) * 0.008], 3, 3, () => team(b, 0.004));
        awning(b, 0.36, [0.405, 0.06], [0.335, 0.255], 5);
        for (const s of [-1, 1]) b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[s * 0.185, -0.05, 0.24], [s * 0.185, 0.35, 0.24]], 0.011, 5);
        b.use(PUMICE, { vary: 0.03 }).move(0, -0.1, 0.1, () => b.box(0.32, 0.13, 0.13, { bevel: 0.012 }));
      });
      // L'escalier du toit, le long du flanc.
      for (let k = 0; k < 6; k++) { const y = 0.08 * (k + 1); b.use(k % 2 ? BASALT[2] : BASALT[0], { vary: 0.04 }).move(0.385, -0.2, 0.12 - k * 0.075, () => b.box(0.13, y + 0.186, 0.078, { bevel: 0 })); b.use('#b3a49c', { vary: 0.03 }).move(0.387, y - 0.016, 0.122 - k * 0.075, () => b.box(0.14, 0.018, 0.084, { bevel: 0 })); }
    },
    roof: (b) => {
      b.move(x0, 0, z0, () => {
        b.move(-0.13, 0, -0.03, () => { vent(b, 0.17, 0.105, h + 0.02, 0.92, 4); flames(b, 0, 0.94, 0, 0.72, 5); });
        // Le séchoir : deux montants de bronze, les chapelets.
        for (const x of [0.07, 0.27]) b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[x, h, -0.05], [x, h + 0.27, -0.05]], 0.009, 5);
        b.use(BRASS, { glow: 1, vary: 0.02 }).tube([[0.045, h + 0.255, -0.05], [0.295, h + 0.255, -0.05]], 0.008, 5);
        for (let k = 0; k < 4; k++) ristra(b, 0.095 + k * 0.05, h + 0.255, -0.05, 0.13 + (k % 2) * 0.03, 7);
        for (const [x, z] of [[1, 1], [1, -1], [-1, 1]]) { b.use(BASALT[2], { vary: 0.05 }).tube([[x * (w / 2 - 0.02), h + 0.02, z * (d / 2 - 0.02)], [x * (w / 2 + 0.01), h + 0.11, z * (d / 2 + 0.005)]], [0.03, 0.014], 5); b.use(BRASS, { glow: 1 }).tube([[x * (w / 2 + 0.008), h + 0.105, z * (d / 2 + 0.003)], [x * (w / 2 + 0.024), h + 0.15, z * (d / 2 + 0.014)]], [0.016, 0.003], 5); }
      });
    },
    trade: (b) => {
      b.move(-0.42, 0, 0.27, () => bath(b, round(0.12, 11, 0.4).map(([x, z], k): Flat => [x * (1.1 + 0.12 * Math.sin(k * 2)), z * (0.95 + 0.12 * Math.cos(k * 3))]), () => b.use(SCORIA[0], { vary: 0.09 }), { h: 0.075, sulphur: 7 }));
      puff(b, -0.44, 0.1, 0.25, 1.1);
    },
    decor: (b) => {
      jar(b, 0.34, 0.33, 1.05, '#c8703f');
      jar(b, 0.44, 0.26, 0.8, '#d9b27a');
      shard(b, [0.18, -0.02, 0.5], [0.2, 0.12, 0.52], 0.024);
    },
  };
};

/** Un pignon à redents : des assises noires qui rétrécissent, une dalle claire sur chacune. La base est en `y0`, la face vers +z. */
const stepped = (b: Builder, w: number, y0: number, y1: number, top: number, n: number, t = 0.07): void => {
  for (let k = 0; k < n; k++) {
    const q = lerp(w, top, k / (n - 1));
    const [a, c] = [lerp(y0, y1, k / n), lerp(y0, y1, (k + 1) / n)];
    b.use(SEAM, { glow: 3, vary: 0 }).move(0, a, 0, () => b.box(q - 0.016, c - a, t - 0.014, { bevel: 0 }));
    const m = Math.max(1, Math.round(q / 0.15));
    for (let i = 0; i < m; i++) b.use(pick(b, BASALT), { vary: 0.07 }).move(((i + 0.5) / m - 0.5) * q, a + 0.004, 0, () => b.box(q / m - 0.009, c - a - 0.01, t, { bevel: 0.007 }));
    if (k < n - 1) { const next = lerp(w, top, (k + 1) / (n - 1)); for (const s of [-1, 1]) b.use('#b3a49c', { vary: 0.04 }).move(s * (next + q + 0.012) / 4 + s * 0.004, c - 0.002, 0, () => b.box((q - next) / 2 + 0.022, 0.018, t + 0.024, { bevel: 0 })); }
    else b.use('#b3a49c', { vary: 0.04 }).move(0, c - 0.002, 0, () => b.box(q + 0.03, 0.022, t + 0.03, { bevel: 0 }));
  }
};
/** Un vantail de fer entrouvert, clouté. */
const irondoor = (b: Builder, w: number, h: number): void => {
  b.use('#54434a', { glow: 1, vary: 0.03 });
  plate(b, [[0, 0], [w, 0], [w, h * 0.96], [w * 0.55, h * 0.86], [0, h * 0.58]], 0.016);
  b.use('#a5968f', { glow: 1, vary: 0 });
  for (const y of [0.16, 0.46]) b.face(flat(box(w * 0.92, 0.018, w / 2, h * y), 0.018));
};

/** Médiéval : une maison forte à redents. Joints rouges, toit de lave vernissée, la porte en ogive, le lanternon où monte la chaleur. */
const redGable = (): Partial<Craft> => {
  const [x0, z0, w, d, eave, peak] = [-0.03, -0.12, 0.54, 0.52, 0.5, 0.94];
  return {
    seed: 7023,
    base: (b) => {
      ward(b, 0.63, 2);
      crack(b, [[0.24, 0.02], [0.35, 0.12], [0.41, 0.24], [0.38, 0.34]], 0.032, { y: 0.046, lips: () => b.use('#a5968f', { vary: 0.05 }), lip: 0.018 });
    },
    walls: (b) => {
      b.move(x0, 0, z0, () => {
        mastaba(b, w, d, 0, eave, 0.03, 4, 0.155, { ...redjoint, sink: 0.3, skip: (x, y, s) => s === 0 && Math.abs(x) < 0.1 && y < 0.36, on: (_, s) => { if (s % 2) for (const x of [-0.13, 0.13]) b.move(x, 0.2, 0.02, () => lancet(b, 0.07, 0.18)); } });
        for (const s of [-1, 1]) for (const z of [-0.25, 0, 0.25]) b.move((s * w) / 2, 0, z * 0.92, () => b.turn((s * Math.PI) / 2, () => buttress(b, 0.055, 0.4, 0.075)));
        for (const s of [-1, 1]) b.move(0, 0, s * (d / 2 - 0.022), () => b.turn(s < 0 ? Math.PI : 0, () => { stepped(b, w + 0.05, eave, peak + 0.05, 0.15, 5); b.move(0, eave + 0.09, 0.036, () => lancet(b, 0.085, 0.19)); }));
        b.move(0, 0.045, d / 2 + 0.034, () => {
          ember(b, ogive(0.18, 0.31), 0.004);
          surround(b, ogive(0.18, 0.31), 0.045, 0.045, (k) => b.use(k % 2 ? SCORIA[0] : '#a5968f', { vary: 0.05 }));
          b.move(-0.09, 0, 0.02, () => b.turn(-0.75, () => irondoor(b, 0.09, 0.3)));
        });
        b.use('#a5968f', { vary: 0.04 }).move(0, -0.2, d / 2 + 0.1, () => b.box(0.32, 0.245, 0.16, { bevel: 0.012 }));
        // L'auvent d'étoffe, sur deux potences de fer.
        b.move(0, 0, d / 2 + 0.02, () => { awning(b, 0.36, [0.475, 0.03], [0.4, 0.23], 5); for (const s of [-1, 1]) b.use('#3f3338', { vary: 0 }).tube([[s * 0.17, 0.3, 0.02], [s * 0.18, 0.34, 0.12], [s * 0.185, 0.405, 0.22]], 0.008, 4); });
      });
      for (const s of [-1, 1]) b.move(x0 + s * 0.235, 0.3, z0 + d / 2 + 0.075, () => { b.use('#3f3338', { vary: 0 }).tube([[0, 0.09, -0.06], [0, 0.105, 0]], 0.006, 3); lantern(b, 0.95); });
    },
    roof: (b) => {
      b.move(x0, 0, z0, () => {
        b.turn(Math.PI / 2, () => {
          const roof = slopes(d - 0.06, w + 0.15, eave - 0.06, peak, 0.03, 0.015);
          for (const s of roof) tiles(b, s, { rows: 6, wide: 0.08, tip: 0.55, under: '#3a2a33', paint: glazed(b, GLAZE, 3) });
          coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 6, 0.03, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
        });
        // Le lanternon : quatre piliers noirs, la braise, un chapeau de tuiles.
        b.move(0, 0, -0.07, () => {
          b.use(BASALT[0], { vary: 0.04 }).move(0, peak - 0.1, 0, () => b.box(0.17, 0.13, 0.17, { bevel: 0.008 }));
          b.use('#ff8a3a', { glow: 2, vary: 0 }).move(0, peak + 0.03, 0, () => b.box(0.09, 0.1, 0.09, { bevel: 0 }));
          for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(BASALT[2], { vary: 0.04 }).move(x * 0.062, peak + 0.03, z * 0.062, () => b.box(0.034, 0.1, 0.034, { bevel: 0 }));
          for (const s of pans(0.25, 0.01, peak + 0.11, peak + 0.29, 0.03)) tiles(b, s, { rows: 3, wide: 0.07, tip: 0.5, under: '#5a2418', paint: ringed(b, GLAZE, [1], []) });
          b.use(BRASS, { glow: 1 }).move(0, peak + 0.275, 0, () => b.lathe([[0.012, 0], [0.018, 0.02], [0, 0.07]], 6));
        });
      });
    },
    trade: (b) => {
      // Le bac de piments contre la rigole chaude.
      b.use(BASALT[2], { vary: 0.04 }).move(-0.42, -0.1, 0.26, () => b.turn(0.75, () => loft(b, oblong(0.26, 0.12, 0.01), [[0, 0], [0, 0.18], [-0.018, 0.182], [-0.02, 0.16]])));
      for (const q of [-1, 0, 1]) pepper(b, -0.42 + q * 0.06, 0.06, 0.26 - q * 0.056, 0.055, 6);
    },
    decor: (b) => {
      jar(b, 0.33, 0.4, 0.95, '#a9552f');
      column(b, -0.52, -0.16, 0.3, 0.045);
      column(b, -0.49, -0.27, 0.46, 0.05);
    },
  };
};

/** Industriel : un cottage de brique de lave, sa voûte de cuivre, le tuyau qui prend la chaleur du sol, la soupape au bout. */
const boilerCottage = (): Partial<Craft> => {
  const [x0, z0, w, d, eave] = [-0.02, -0.13, 0.64, 0.42, 0.45];
  const PALE = '#b3a49c';
  return {
    seed: 7024,
    base: (b) => yard(b, 0.63, 2),
    walls: (b) => {
      b.move(x0, 0, z0, () => {
        lavabrick(b, w, d, 0, eave, 0.26, 0.09);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(w, d, 0.012), [[0, eave - 0.025], [0.02, eave - 0.012], [0.02, eave + 0.008], [0, eave + 0.015]]);
        for (const s of [-1, 1]) b.move((s * w) / 2, 0.25, 0, () => b.turn((s * Math.PI) / 2, () => oriel(b, 0.13, 0.19)));
        b.move(0, 0.26, -d / 2, () => b.turn(Math.PI, () => { for (const x of [-0.17, 0.17]) b.move(x, 0, 0, () => oriel(b, 0.12, 0.19)); }));
        b.move(-0.215, 0.25, d / 2 + 0.004, () => oriel(b, 0.11, 0.19));
        // Le bow-window : trois pans de verre sur la braise, son bac de piments.
        b.move(0.205, 0, d / 2, () => {
          const bow = [[-0.095, 0], [-0.062, 0.068], [0.062, 0.068], [0.095, 0]] as const;
          b.use(LAVABRICK, { vary: 0.01 });
          for (let k = 0; k < 3; k++) { const [p, q] = [bow[k], bow[k + 1]]; const quad = (y0: number, y1: number): Vec3[] => [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]]; b.use(LAVABRICK, { vary: 0.01 }).face(quad(-0.2, 0.15)); b.use(k === 1 ? '#ffab4e' : '#f08838', { glow: 2, vary: 0 }).face(quad(0.15, 0.36)); b.use(REDCOPPER, { glow: 1, vary: 0 }); for (const c of [p, q]) b.tube([[c[0], 0.14, c[1]], [c[0], 0.37, c[1]]], 0.009, 4); b.tube([[p[0], 0.275, p[1] + 0.002], [q[0], 0.275, q[1] + 0.002]], 0.005, 3); }
          b.use(PALE, { vary: 0.03 }).face([[-0.105, 0.155, 0], [-0.07, 0.155, 0.08], [0.07, 0.155, 0.08], [0.105, 0.155, 0]]).face([[-0.105, 0.135, 0], [-0.07, 0.135, 0.08], [-0.07, 0.155, 0.08], [-0.105, 0.155, 0]]).face([[-0.07, 0.135, 0.08], [0.07, 0.135, 0.08], [0.07, 0.155, 0.08], [-0.07, 0.155, 0.08]]).face([[0.07, 0.135, 0.08], [0.105, 0.135, 0], [0.105, 0.155, 0], [0.07, 0.155, 0.08]]);
          b.use(COPPERY[0], { glow: 1, vary: 0.03 });
          for (let k = 0; k < 3; k++) { const f = 1.2; const [p, q] = [bow[k], bow[k + 1]]; b.face([[p[0] * f, 0.36, p[1] * f], [q[0] * f, 0.36, q[1] * f], [q[0] * 0.3, 0.435, 0.004], [p[0] * 0.3, 0.435, 0.004]]); }
        });
        b.move(-0.01, 0.062, d / 2 + 0.004, () => { doorglow(b, 0.142, 0.1); roundDoor(b, 0.112, { frame: REDCOPPER, sill: PALE, metal: BRASS }); });
        b.use(PALE, { vary: 0.03 }).move(-0.01, -0.2, d / 2 + 0.09, () => loft(b, oblong(0.3, 0.18, 0.02), [[0, 0], [0, 0.25], [-0.008, 0.258]]));
        b.move(-0.01, 0, d / 2, () => { awning(b, 0.34, [0.44, 0.01], [0.365, 0.21], 5); for (const s of [-1, 1]) b.use(FLANGE, { vary: 0 }).tube([[s * 0.16, 0.25, 0.005], [s * 0.168, 0.29, 0.1], [s * 0.175, 0.365, 0.2]], 0.007, 4); });
      });
    },
    roof: (b) => {
      b.move(x0, 0, z0, () => {
        const roof = barrelroof(w + 0.08, d + 0.1, eave + 0.01, 0.34);
        copperroof(b, roof, 7, 8);
        saddle(b, roof, 0.45, 0.8, 9, 0.02, 0.09);
        for (const s of [-1, 1]) b.move((s * w) / 2 + s * 0.02, eave + 0.13, 0, () => b.turn((s * Math.PI) / 2, () => eye(b, 0.055, { frame: PALE, bars: true })));
        b.move(0.18, eave + 0.335, 0, () => relief(b, 1.0));
      });
    },
    trade: (b) => {
      // La conduite : elle sort de terre, longe le flanc et finit en soupape au-dessus du toit.
      const [x, z] = [-0.425, -0.02];
      b.use(FLANGE, { vary: 0.03 }).move(x, 0, z, () => b.lathe([[0.085, -0.1], [0.08, 0.055], [0.055, 0.065], [0.055, 0.1], [0.038, 0.105]], 10));
      pipe(b, [[x, -0.05, z], [x, 0.98, z]], 0.036, { flanges: [0.3, 0.62, 0.93], around: 8 });
      pipe(b, [[x, 0.52, z], [x + 0.08, 0.52, z], [x + 0.16, 0.52, z]], 0.024, { flanges: [0.9] });
      b.use(WHITE, { tint: 1, vary: 0 }).move(x, 0.78, z, () => b.lathe([[0.038, 0], [0.043, 0.005], [0.043, 0.07], [0.038, 0.075]], 10));
      b.move(x, 0.97, z, () => relief(b, 1.25));
      b.move(x, 0.28, z + 0.038, () => valve(b, 0.052));
      b.move(x, 0.42, z + 0.036, () => gauge(b, 0.034, 0.6));
    },
    decor: (b) => {
      for (const [q, z] of [[-0.42, 0.27], [0.43, 0.27]]) { b.use(LAVABRICK, { vary: 0.02 }).move(q, 0, z, () => b.lathe([[0.07, -0.1], [0.075, 0.075], [0.085, 0.08], [0.085, 0.1], [0.066, 0.1], [0.06, 0.08]], 12)); b.use('#4a3236', { vary: 0.03 }).move(q, 0.086, z, () => b.lathe([[0.066, 0], [0, 0.004]], 9)); pepper(b, q, 0.085, z, 0.072, 8); }
      lamppost(b, 0.2, 0.47, 0.27);
    },
  };
};

/** Une coque en vague, pliée le long de x : `line(u)` donne la hauteur, `z(u)` le bord de devant et celui de derrière. */
const waveroof = (x0: number, x1: number, line: (u: number) => number, edge: (u: number) => Flat): Spot => (u, v) => { const [front, back] = edge(clamp(u, 0, 1)); return [lerp(x0, x1, u), line(clamp(u, 0, 1)) + 0.03 * Math.sin(v * Math.PI), lerp(front, back, v)]; };

/** Atomique : une vague de lave figée posée sur du verre, le grand hublot sur la braise, une tour pastel en guise de cheminée. */
const lavaWave = (): Partial<Craft> => {
  const [x0, z0] = [-0.03, -0.1];
  const line = (u: number): number => 0.03 + 0.62 * Math.sin(Math.min(1, u * 1.75) * 1.571) ** 0.85 - 0.2 * clamp((u - 0.45) / 0.4, 0, 1) ** 1.6 + 0.12 * clamp((u - 0.82) / 0.18, 0, 1) ** 2;
  const edge = (u: number): Flat => [0.34 - 0.1 * (1 - u) ** 2 + 0.03 * Math.sin(u * 3), -0.32 + 0.08 * (1 - u) ** 2];
  return {
    seed: 7025,
    base: (b) => terrazzo(b, 0.64, { wave: 2, bits: 28, lawn: 0.85 }),
    walls: (b) => {
      b.move(x0, 0, z0, () => {
        b.use(CREAM, { vary: 0.01 }).move(0.03, -0.25, 0, () => loft(b, oblong(0.76, 0.52, 0.12, 5), [[0, 0], [0, 0.305], [-0.012, 0.32]]));
        // Le verre, sous la vague : devant, derrière, et le bout haut.
        const [xa, xb] = [-0.37, 0.36];
        const under = (x: number): number => line((x + 0.47) / 0.94) - 0.02;
        for (const s of [1, -1]) for (let k = 0; k < 8; k++) {
          const [p, q] = [lerp(xa, xb, k / 8), lerp(xa, xb, (k + 1) / 8)];
          const z = s * 0.215;
          const quad = (y0: (x: number) => number, y1: (x: number) => number): Vec3[] => { const f: Vec3[] = [[p, y0(p), z], [q, y0(q), z], [q, y1(q), z], [p, y1(p), z]]; return s > 0 ? f : f.reverse(); };
          b.use(k % 2 ? '#e8682a' : '#d8501f', { glow: 2, vary: 0 }).face(quad(() => 0.06, (x) => Math.min(0.2, under(x))));
          if (under(p) > 0.21) b.use(k % 2 ? '#f0a860' : TINTED, { glow: 1, vary: 0.02 }).face(quad(() => 0.2, under));
          b.use(CREAM, { vary: 0 });
          bar(b, [p, 0.05, z + s * 0.004], [p, under(p), z + s * 0.004], 0.013, 0.024, [0, 0, s]);
        }
        b.use(CRUST, { vary: 0.02 }).face([[xb, 0.05, 0.215], [xb, 0.05, -0.215], [xb, under(xb), -0.215], [xb, under(xb), 0.215]]);
        b.move(xb, 0.27, 0, () => b.turn(Math.PI / 2, () => eye(b, 0.1)));
        // Le grand hublot, et la porte à côté.
        b.move(0.185, 0.265, 0.21, () => eye(b, 0.142, { thick: 0.19, n: 22, bars: true, deep: 0.05 }));
        b.move(-0.07, 0.066, 0.212, () => { doorglow(b, 0.15, 0.105); roundDoor(b, 0.118, { frame: CREAM, sill: CREAM, leaf: () => porthole(b, 0.118, () => b.use(CREAM, { vary: 0 })) }); });
      });
    },
    roof: (b) => {
      b.move(x0, 0, z0, () => {
        const roof = waveroof(-0.47, 0.47, line, edge);
        shell(b, roof, 16, 4, 0.03, (i) => (i === 8 || i === 10 || i === 12 ? team(b, 0) : i === 9 || i === 11 ? cream(b, 0) : b.use(mix(CRUST, EDGE, 0.1 + (i % 2) * 0.05), { vary: 0.01 })), () => b.use(CORAL, { vary: 0.01 }), () => b.use(CREAM, { vary: 0 }));
      });
      // L'antenne et son étoile.
      b.use(CREAM, { vary: 0 }).tube([[-0.1, 0.62, -0.12], [-0.1, 1.24, -0.12]], [0.011, 0.005], 5);
      b.move(-0.1, 1.26, -0.12, () => starburst(b, 0.085, 10));
    },
    trade: (b) => {
      b.move(0.27, 0, -0.4, () => cooler(b, 0.125, 0.86, LILAC, { steam: 0.85 }));
      b.move(0.39, 0, 0.26, () => bath(b, round(0.12, 14, 0.4).map(([x, z], k): Flat => [x * (1.05 + 0.14 * Math.sin(k * 0.9)), z * (0.95 + 0.1 * Math.cos(k * 0.9))]), () => b.use(CREAM, { vary: 0.01 }), { h: 0.06, wide: 0.026, sulphur: 0, colors: ['#4fbfc4', '#a4ece0'] }));
      puff(b, 0.4, 0.07, 0.24, 1);
    },
    decor: (b) => {
      b.move(-0.42, 0.03, 0.24, () => b.turn(0.5, () => bubbleCar(b, CORAL)));
      aloe(b, 0.2, 0.034, 0.42, 0.09);
      aloe(b, -0.52, 0.02, -0.12, 0.1, false);
    },
  };
};

/** Stellaire : trois écailles de céramique noire refermées sur une perle de lave, l'or dans les brisures, une voile qui boit la chaleur. */
const onyxPearl = (): Partial<Craft> => {
  const [x0, z0] = [-0.03, -0.1];
  const line = (v: number): Flat => { const a = v * 1.5; return [0.4 * Math.cos(a) ** 0.78 * (1 + 0.05 * Math.sin(a * 2)), 0.065 + Math.sin(a) * 0.66]; };
  return {
    seed: 7026,
    base: (b) => lacquer(b, 0.64, { flow: 0.84, wave: 2, rings: [[0.6, 0.79, 15]] }),
    walls: (b) => {
      b.move(x0, 0, z0, () => {
        onyx(b);
        b.lathe([[0.45, -0.25], [0.45, 0.045], [0.43, 0.062], [0.36, 0.064]], 26);
        gilt(b);
        b.lathe([[0.432, 0.058], [0.438, 0.066], [0.42, 0.07], [0.415, 0.06]], 26);
        // La perle.
        const pearl: ReadonlyArray<readonly [string, number, number]> = [['#c43a16', 0, 0.2], ['#e8541e', 0.2, 0.42], ['#ff7a2a', 0.42, 0.66], ['#ffa24a', 0.66, 1]];
        for (const [c, v0, v1] of pearl) b.use(c, { glow: 2, vary: 0 }).lathe([0, 0.5, 1].map((t) => { const [r, y] = line(lerp(v0, v1, t)); return [r * 0.93, y - 0.01] as const; }), 20);
        // Les écailles, décalées, qui se referment en haut.
        for (let q = 0; q < 3; q++) {
          const skin = petal(0.5 + q / 3 + 0.035, 0.252, (v) => { const [r, y] = line(v * 0.97); return [r * 1.03, y]; }, (v) => 1 + 0.1 * Math.sin(v * 3.1) - 0.3 * v ** 3);
          shell(b, skin, 7, 8, 0.032, (i, j) => onyx(b, mix(ONYX, ONYXPALE, 0.08 * j + (i % 2) * 0.1)), () => b.use('#e8682a', { glow: 1, vary: 0 }), () => gilt(b));
          kintsugi(b, skin, 3, 0.03, 0.9, 0.0075, 0.06, 0.94);
          for (const v of [0.3]) b.move(...over(skin, q ? 0.5 : 0.22, v, 0.012), () => { const n = normal(skin, q ? 0.5 : 0.22, v); b.turn(Math.atan2(n[0], n[2]), () => b.pitch(-Math.asin(n[1]), () => eye(b, 0.052, { frame: GOLD, metal: 1, n: 14, deep: 0.014 }))); });
        }
      });
      b.move(x0, 0.066, z0 + 0.37, () => { doorglow(b, 0.158, 0.11); roundDoor(b, 0.124, { frame: ONYX, sill: GOLD, deep: 0.05, leaf: () => porthole(b, 0.124, () => gilt(b)) }); });
    },
    roof: (b) => {
      b.move(x0, 0, z0, () => {
        // Le collier d'écailles au joueur, puis l'anneau d'or.
        const cap = (u: number, v: number): Vec3 => { const [r, y] = line(v); return [Math.sin(u * TAU) * r * 1.13, y, Math.cos(u * TAU) * r * 1.13]; };
        frieze(b, cap, 0.66, 0.84, 14, 0.012, 0.09);
        gilt(b);
        const [r, y] = line(0.84);
        b.lathe([[r * 1.16, y - 0.004], [r * 1.24, y + 0.008], [r * 1.16, y + 0.03], [r * 0.9, y + 0.03]], 18);
        b.use('#ffc878', { glow: 2, vary: 0 }).lathe([[r * 0.96, y + 0.026], [r * 0.6, y + 0.055], [0, y + 0.07]], 14);
        // La voile, au bout de son mât courbe.
        onyx(b);
        b.tube([[0, 0.74, -0.02], [0.0, 0.92, -0.05], [0.0, 1.06, -0.03]], [0.02, 0.014, 0.012], 7);
        heatsail(b, [0, 0.98, -0.33], [0, 1.2, 0.36], 0.5, { lean: -0.42, own: (_, j) => j === 0 || j === 5, mast: 0 });
      });
    },
    trade: (b) => {
      // Le bassin en terrasses, nourri par une veine.
      b.move(0.41, 0, 0.24, () => { bath(b, round(0.12, 16), () => onyx(b), { h: 0.075, wide: 0.024, sulphur: 0, colors: ['#3fb3b8', '#9be8dc'] }); gilt(b); b.lathe([[0.126, 0.072], [0.134, 0.078], [0.122, 0.082], [0.116, 0.074]], 18); });
      b.move(0.5, 0, 0.06, () => { bath(b, round(0.07, 13), () => onyx(b, ONYXPALE), { h: 0.13, wide: 0.02, sulphur: 0, colors: ['#3fb3b8', '#9be8dc'], bubbles: 3 }); gilt(b); b.lathe([[0.075, 0.127], [0.082, 0.133], [0.072, 0.137], [0.067, 0.129]], 14); });
      puff(b, 0.42, 0.085, 0.22, 1.1);
    },
    decor: (b) => {
      aloe(b, -0.4, 0.03, 0.3, 0.11);
      aloe(b, -0.5, 0.02, 0.12, 0.08, false);
    },
  };
};

// -------------------------------------------------------------- dépôt

/** Le tracé d'une baie, du pied droit au pied gauche en passant par le haut. */
const span = (line: readonly Flat[]): Flat[] => [line[1], ...line.slice(2), line[0]];
/** Une galerie voûtée, son entrée en z = 0, creusée vers l'arrière : l'intradós sombre, la braise au fond, l'arc de pierres claires, des blocs sur le dos. */
const gallery = (b: Builder, line: readonly Flat[], t: number, deep: number, o: { rows?: number; joint?: string; glow?: 0 | 3; tone?: readonly string[]; inner?: string; back?: boolean; hide?: (v: number) => boolean; arch?: (k: number) => void } = {}): Spot => {
  const { rows = 7, joint = JOINT, glow = 0, tone = BASALT, inner = '#5a4448', back = true, hide = () => false, arch: paint = (k) => void b.use(k % 2 ? mix(BASALT[2], EDGE, 0.3) : BASALT[0], { vary: 0.05 }) } = o;
  const pts = span(line);
  const top = Math.max(...pts.map((p) => p[1]));
  const c: Flat = [(pts[0][0] + pts[pts.length - 1][0]) / 2, top * 0.45];
  const out = pts.map(([x, y], k): Flat => (k === 0 || k === pts.length - 1 ? [x + Math.sign(x - c[0]) * t, y] : [x + Math.sign(x - c[0]) * t * Math.min(1, Math.abs(x - c[0]) / Math.abs(pts[0][0] - c[0]) + 0.02), y + t * clamp((y - c[1]) / (top - c[1]), 0, 1)]));
  for (let k = 0; k < pts.length - 1; k++) {
    const [p, q] = [pts[k], pts[k + 1]];
    b.use(mix(inner, '#2c1c20', 0.25 * (1 - q[1] / top)), { vary: 0.03 }).face([[p[0], p[1], 0.012], [q[0], q[1], 0.012], [q[0], q[1], -deep], [p[0], p[1], -deep]]);
  }
  if (back) { b.use('#7a2a1a', { glow: 2, vary: 0 }).face(flat(line, 0.004 - deep)); b.use('#d8501f', { glow: 2, vary: 0 }).face(line.map(([x, y]): Vec3 => [c[0] + (x - c[0]) * 0.72, y * 0.55, 0.008 - deep])); }
  // L'arc de tête.
  for (let k = 0; k < pts.length - 1; k++) {
    const [p, q, r, s] = [pts[k], out[k], out[k + 1], pts[k + 1]];
    paint(k);
    b.face([[p[0], p[1], 0.014], [q[0], q[1], 0.014], [r[0], r[1], 0.014], [s[0], s[1], 0.014]]);
    b.face([[q[0], q[1], 0.014], [q[0], q[1], -0.03], [r[0], r[1], -0.03], [r[0], r[1], 0.014]], 0.9);
  }
  // Le dos : `u` va de l'avant vers l'arrière, `v` d'un pied à l'autre.
  const far = [0];
  for (let k = 1; k < out.length; k++) far.push(far[k - 1] + Math.hypot(out[k][0] - out[k - 1][0], out[k][1] - out[k - 1][1]));
  const skin: Spot = (u, v) => {
    const l = clamp(v, 0, 1) * far[far.length - 1];
    let k = 1;
    while (k < far.length - 1 && far[k] < l) k++;
    const f = (l - far[k - 1]) / (far[k] - far[k - 1] || 1);
    return [lerp(out[k - 1][0], out[k][0], f), lerp(out[k - 1][1], out[k][1], f), -0.02 - u * (deep - 0.02)];
  };
  b.use(joint, { glow, vary: 0.01 });
  for (let k = 0; k < out.length - 1; k++) b.face([[out[k][0], out[k][1], -0.02], [out[k][0], out[k][1], -deep], [out[k + 1][0], out[k + 1][1], -deep], [out[k + 1][0], out[k + 1][1], -0.02]]);
  b.use(BASALT[1], { vary: 0.03 }).face([...out].reverse().map(([x, y]): Vec3 => [x, y, -deep]));
  if (rows) stones(b, skin, rows, 0.15, { tone, skip: (_, v) => hide(v), accent: glow ? 0 : 0.07, lit: glow ? 0.2 : 0.34 });
  return skin;
};
/** L'étoffe rayée jetée sur une voûte, ses pointes vers l'avant. */
const swath = (b: Builder, skin: Spot, u0: number, u1: number, v0: number, v1: number, n: number, lift = 0.03): void =>
  frieze(b, (u, v) => skin(lerp(u1, u0, v), lerp(v0, v1, u)), 0, 1, n, lift, 0.12);

/** Trois murs creux, vus du dehors et du dedans ; le devant reste ouvert. */
const hollow = (b: Builder, w: number, d: number, y0: number, y1: number, rows: number, wide: number, o: { joint?: string; glow?: 0 | 3; tone?: readonly string[]; lit?: number; edge?: string; accent?: number; gap?: number; depth?: number; inner?: string } = {}): void => {
  const { joint = JOINT, glow = 0, inner = '#5a4448' } = o;
  walls(b, w, d, (len) => {
    b.use(joint, { glow, vary: 0.01 }).face(flat(box(len, y1 - y0 + 0.3, 0, y0 - 0.3)));
    b.use(inner, { vary: 0.03 }).face(flat(box(len - 0.03, y1 - y0, 0, y0), -0.03).reverse());
    stones(b, sheer(len, y0, y1), rows, wide, o);
  }, [1, 2, 3]);
};
/** Une arcade en façade, en z = 0 : des baies percées dans un mur, leurs claveaux, l'épaisseur de l'arc. */
const arcade = (b: Builder, bays: ReadonlyArray<readonly [number, number]>, y0: number, y1: number, line: (w: number) => Flat[], deep: number, wall: () => void, stone: (k: number) => void, t = 0.03): void => {
  for (const [x0, x1] of bays) {
    const c = (x0 + x1) / 2;
    const pts = span(line(x1 - x0)).map(([x, y]): Flat => [x + c, y + y0]);
    for (let k = 0; k < pts.length - 1; k++) {
      const [p, q] = [pts[k], pts[k + 1]];
      if (p[0] - q[0] > 1e-4) { wall(); b.face([[q[0], q[1], 0], [p[0], p[1], 0], [p[0], y1, 0], [q[0], y1, 0]]); }
      b.use('#4d3a3f', { vary: 0.02 }).face([[p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], -deep], [p[0], p[1], -deep]]);
    }
    b.move(c, y0, 0, () => surround(b, line(x1 - x0), t, 0.014, stone));
  }
};

/** Bronze : trois galeries de lave voûtées côte à côte ; dans chacune une grande jarre, la braise au fond. */
const lavaCellars = (): Partial<Craft> => {
  const [floor, front] = [0.06, 0.0];
  return {
    seed: 7032,
    base: (b) => {
      cinders(b, 0.64, 3, 8);
      b.move(0, 0, -0.045, () => { mastaba(b, 0.88, 0.58, 0, floor - 0.012, 0.02, 1, 0.16, { sink: 0.2, skip: (_, __, s) => s === 2 }); b.use('#9c8578', { vary: 0.02 }); loft(b, oblong(0.89, 0.59, 0.02), [[0, floor - 0.014], [0, floor]]); });
      for (const [x, z, h, r] of [[-0.53, -0.2, 0.44, 0.05], [-0.47, -0.33, 0.62, 0.052], [0.52, -0.22, 0.36, 0.048]]) column(b, x, z, h, r);
    },
    walls: (b) => {
      b.move(0, 0, front, () => {
        for (const s of [-1, 1]) b.move(s * 0.285, 0, 0, () => {
          const skin = gallery(b, arch(0.23, 0.43, 8, 0, floor), 0.055, 0.38, { rows: 6, hide: (v) => (s > 0 ? v > 0.62 : v < 0.38) });
          swath(b, skin, 0.1, 0.62, s > 0 ? 0.24 : 0.36, s > 0 ? 0.64 : 0.76, 5, 0.03);
        });
        b.move(0, 0, 0.045, () => {
          gallery(b, arch(0.25, 0.56, 9, 0, floor), 0.06, 0.44, { rows: 0 });
          // La travée du milieu monte plus haut, en mastaba, coulée de bronze.
          b.move(0, 0, -0.22, () => { mastaba(b, 0.36, 0.38, 0.5, 0.82, 0.028, 3, 0.13, { skip: (x, y, s) => s === 0 && Math.abs(x) < 0.12 && y < 0.62, on: (_, s, face) => { if (s !== 2) pour(b, face, s ? 5 : 6, 0.5, { skip: (u) => !s && Math.abs(u - 0.5) < 0.2 }); } }); terrace(b, 0.36, 0.38, 0.82); });
          b.move(0, 0.7, 0.0, () => { b.use(BRASS, { glow: 1, vary: 0 }).move(0, 0, -0.01, () => plate(b, round(0.078, 14).map(([x, y]): Flat => [-x, y]), 0.02)); b.move(0, 0, 0.012, () => bronzeShield(b, 0.066, 11)); });
          for (const s of [-1, 1]) for (const z of [0, -1]) { b.use(BASALT[2], { vary: 0.05 }).tube([[s * 0.165, 0.84, -0.045 + z * 0.345], [s * 0.2, 0.94, -0.04 + z * 0.355]], [0.032, 0.015], 5); b.use(BRASS, { glow: 1 }).tube([[s * 0.198, 0.935, -0.04 + z * 0.355], [s * 0.218, 0.99, -0.036 + z * 0.36]], [0.017, 0.003], 5); }
        });
      });
    },
    roof: (b) => {
      b.move(0.31, 0, 0, () => awning(b, 0.42, [0.5, 0.03], [0.4, 0.37], 7, 1.08, 0.018));
      for (const x of [0.095, 0.525]) { b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[x, -0.1, 0.345], [x, 0.41, 0.345]], 0.014, 6); b.use(BRASS, { glow: 1 }).move(x, 0.425, 0.345, () => b.ball(0.022, 0.022, 0.022, { detail: 0 })); }
      // Le brasier du guet sur la terrasse.
      b.move(0, 0, -0.18, () => { b.use(BRONZE, { glow: 1, vary: 0.02 }).lathe([[0.04, 0.84], [0.035, 0.87], [0.09, 0.91], [0.095, 0.93], [0.075, 0.925]], 11); flames(b, 0, 0.92, 0, 0.62, 5); });
    },
    trade: (b) => {},
    decor: (b) => {
      jar(b, -0.5, 0.33, 0.9, '#efcf55');
      shard(b, [0.55, -0.02, 0.2], [0.58, 0.14, 0.22], 0.028);
      shard(b, [0.5, -0.02, 0.27], [0.49, 0.1, 0.3], 0.022);
    },
  };
};

/** Médiéval : la grange-forteresse. Trois arcs brisés sur la braise, des joints rouges, des pignons à redents, un grand toit de lave vernissée. */
const blackBarn = (): Partial<Craft> => {
  const [w, d, z0, floor, eave, peak] = [0.84, 0.36, -0.165, 0.055, 0.5, 1.02];
  return {
    seed: 7033,
    base: (b) => {
      ward(b, 0.64, 3, { from: 0.5 });
      b.use(BASALT[1], { vary: 0.03 }).move(0, 0, z0 + 0.03, () => loft(b, oblong(w + 0.06, d + 0.1, 0.02), [[0, -0.3], [0, floor - 0.012], [-0.01, floor]]));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        hollow(b, w, d, floor, eave, 3, 0.17, { ...redjoint, inner: '#6b3a36' });
        b.move(0, 0, d / 2, () => {
          const wall = (): void => void b.use(BASALT[0], { vary: 0.05 });
          arcade(b, [[-0.385, -0.16], [-0.11, 0.115], [0.165, 0.385]], floor, eave, (q) => ogive(q, 0.39), 0.05, wall, (k) => b.use(k % 2 ? SCORIA[0] : '#a5968f', { vary: 0.05 }), 0.028);
          for (const x of [-0.41, -0.135, 0.14, 0.41]) b.move(x, 0, -0.03, () => buttress(b, 0.052, 0.44, 0.075));
          b.use('#a5968f', { vary: 0.04 }).move(0, eave - 0.012, -0.03, () => b.box(w + 0.03, 0.024, 0.09, { bevel: 0 }));
        });
        for (const s of [-1, 1]) for (const z of [-0.12, 0.1]) b.move((s * w) / 2, 0, z, () => b.turn((s * Math.PI) / 2, () => buttress(b, 0.055, 0.4, 0.075)));
        for (const s of [-1, 1]) b.move(s * (w / 2 - 0.03), 0, 0, () => b.turn((s * Math.PI) / 2, () => { stepped(b, d + 0.08, eave, peak + 0.05, 0.12, 5); b.move(0, eave + 0.1, 0.036, () => lancet(b, 0.08, 0.17)); }));
      });
      // La lueur du sous-sol, au ras du dallage.
      b.use('#d8501f', { glow: 2, vary: 0 }).move(0, 0, z0 - d / 2 + 0.036, () => b.face(flat(box(w - 0.1, 0.09, 0, floor))));
      // Les joues de la lucarne au palan.
      for (const s of [-1, 1]) b.use(BASALT[s > 0 ? 0 : 2], { vary: 0.04 }).move(-0.14 + s * 0.105, eave - 0.02, -0.055, () => b.box(0.03, 0.33, 0.17, { bevel: 0 }));
      b.use('#3b2c31', { vary: 0 }).move(-0.14, eave + 0.02, 0.026, () => b.face(flat(box(0.19, 0.3))));
      b.use(SCORIA[0], { vary: 0.04 }).move(-0.14, eave - 0.014, 0.0, () => b.box(0.28, 0.034, 0.1, { bevel: 0 }));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = slopes(w - 0.06, d + 0.15, eave - 0.02, peak, 0.03, 0.02);
        for (const s of roof) tiles(b, s, { rows: 6, wide: 0.092, tip: 0.55, under: '#3a2a33', paint: glazed(b, GLAZE, 4) });
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 7, 0.032, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
      });
      // Le petit toit de la lucarne.
      b.move(-0.14, 0, -0.07, () => b.turn(Math.PI / 2, () => {
        for (const s of slopes(0.27, 0.32, eave + 0.3, eave + 0.45, 0.01)) tiles(b, s, { rows: 3, wide: 0.07, tip: 0.5, under: '#3a2a33', paint: ringed(b, GLAZE, [1], [0]) });
        coping(b, (f) => [-0.14 + f * 0.25, eave + 0.465, 0], 3, 0.024, () => b.use(SCORIA[0], { vary: 0.05 }));
      }));
      b.move(0.31, 0, 0, () => { awning(b, 0.42, [0.45, 0.06], [0.375, 0.34], 7, 1.06, 0.018); });
      for (const x of [0.1, 0.52]) b.use('#54434a', { glow: 1, vary: 0.02 }).tube([[x, -0.1, 0.315], [x, 0.385, 0.315]], 0.013, 6);
      // Un évent de lave au bout du faîte.
      b.move(0.24, 0, z0, () => { b.use(BASALT[0], { vary: 0.05 }).move(0, peak - 0.08, 0, () => b.box(0.13, 0.2, 0.13, { bevel: 0.008 })); b.use('#b3a49c', { vary: 0.03 }).move(0, peak + 0.11, 0, () => b.box(0.16, 0.024, 0.16, { bevel: 0 })); b.use(LAVA, { glow: 2, vary: 0 }).move(0, peak + 0.134, 0, () => b.face([[-0.05, 0.002, 0.05], [0.05, 0.002, 0.05], [0.05, 0.002, -0.05], [-0.05, 0.002, -0.05]])); flames(b, 0, peak + 0.13, 0, 0.6, 4); });
    },
    trade: (b) => {},
    decor: (b) => {
      for (const s of [-1, 1]) b.move(s > 0 ? 0.005 : -0.27, 0.33, 0.115, () => { b.use('#3f3338', { vary: 0 }).tube([[0, 0.09, -0.08], [0, 0.105, 0]], 0.006, 3); lantern(b, 0.95); });
      column(b, -0.55, -0.12, 0.28, 0.045);
      column(b, -0.52, -0.24, 0.42, 0.05);
    },
  };
};
/** Les couleurs du volcan sur ce que vend la prairie : le foin devient du piment qui sèche, le chêne du fer noir, le vert-de-gris du cuivre rouge. */
const volcanic = (b: Builder, draw: () => void, more: Record<string, string> = {}): void => {
  const dye: Record<string, string> = { '#e8c25c': '#e2452a', '#d9ac48': '#c22c1e', '#e8c04e': '#d8321f', '#8fbf45': '#e8602c', [OAK]: '#5f4c52', [COPPER]: REDCOPPER, [IRON]: FLANGE, [PATINA]: BRONZE, ...more };
  recast(b, (c, s) => [dye[c] ?? c, { ...s, glow: c === COPPER || c === PATINA ? 1 : s.glow }], draw);
};

/** Industriel : l'entrepôt de brique de lave, trois arches, une longue voûte de cuivre que la vapeur tient au sec. */
const steamDepot = (): Partial<Craft> => {
  const [w, d, z0, dock, eave] = [0.86, 0.34, -0.185, 0.1, 0.5];
  const PALE = '#b3a49c';
  return {
    seed: 7034,
    base: (b) => {
      yard(b, 0.65, 3, { from: 0.68 });
      b.use(LAVABRICK, { vary: 0.02 }).move(0, 0, -0.1, () => loft(b, oblong(w + 0.05, 0.53, 0.01), [[0, -0.3], [0, dock - 0.02]], false));
      b.use(PALE, { vary: 0.02 }).move(0, 0, -0.1, () => loft(b, oblong(w + 0.05, 0.53, 0.01), [[0.014, dock - 0.022], [0.014, dock - 0.002], [0.004, dock]]));
      // La voie, ses traverses de basalte.
      for (let k = 0; k < 9; k++) b.use(k % 2 ? BASALT[0] : BASALT[2], { vary: 0.05 }).move(-0.44 + k * 0.074, 0.018, 0.33, () => b.box(0.032, 0.016, 0.17, { bevel: 0 }));
      for (const s of [-1, 1]) b.use(FLANGE, { glow: 1, vary: 0.02 }).move(-0.145, 0.032, 0.33 + s * 0.045, () => b.box(0.66, 0.014, 0.012, { bevel: 0 }));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        hollow(b, w, d, dock, eave, 7, 0.12, { joint: LAVABRICK, tone: BAKED, lit: 0.08, depth: 0.004, gap: 0.006, accent: 0, inner: '#7a4238' });
        b.use('#d8501f', { glow: 2, vary: 0 }).move(0, 0, -d / 2 + 0.034, () => { for (const x of [-0.27, 0, 0.27]) b.face(flat(arch(0.13, 0.2, 6, x, dock + 0.12))); });
        b.move(0, 0, d / 2, () => {
          arcade(b, [[-0.385, -0.155], [-0.115, 0.115], [0.155, 0.385]], dock, eave, (q) => arch(q, 0.33, 8), 0.05, () => b.use(LAVABRICK, { vary: 0.02 }), (k) => b.use(k % 2 ? PALE : BASALT[2], { vary: 0.04 }), 0.026);
          for (const x of [-0.41, -0.135, 0.135, 0.41]) { b.use(LAVABRICK, { vary: 0.02 }).move(x, dock, -0.025, () => b.box(0.05, eave - dock, 0.05, { bevel: 0 })); b.use(BASALT[2], { vary: 0.04 }).move(x, dock, -0.02, () => b.box(0.056, 0.075, 0.056, { bevel: 0 })); }
        });
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(w, d, 0.01), [[0, eave - 0.015], [0.018, eave - 0.004], [0.018, eave + 0.014], [0, eave + 0.018]]);
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = barrelroof(w + 0.08, d + 0.11, eave + 0.012, 0.25);
        copperroof(b, roof, 8, 6);
        saddle(b, roof, 0.42, 0.8, 11, 0.02, 0.09);
        for (const s of [-1, 1]) b.move((s * w) / 2 + s * 0.02, eave + 0.1, 0, () => b.turn((s * Math.PI) / 2, () => eye(b, 0.055, { frame: PALE, bars: true })));
        for (const x of [-0.28, 0, 0.28]) b.move(x, eave + 0.245, 0, () => relief(b, 0.95));
      });
      b.move(0.27, 0, 0, () => awning(b, 0.4, [0.43, -0.01], [0.36, 0.22], 7, 1.06, 0.018));
      for (const x of [0.075, 0.47]) b.use(FLANGE, { glow: 1, vary: 0.02 }).tube([[x, -0.1, 0.205], [x, 0.37, 0.205]], 0.013, 6);
    },
    trade: (b) => {},
    decor: (b) => {
      // La conduite qui tient les réserves au sec : elle sort de terre, court sous l'avant-toit et redescend.
      pipe(b, [[-0.49, -0.1, -0.05], [-0.49, 0.44, -0.05], [-0.49, 0.44, -0.33], [-0.49, 0.7, -0.33]], 0.028, { flanges: [0.3, 0.75, 1.5, 2.7] });
      b.move(-0.49, 0.27, -0.02, () => valve(b, 0.045));
      b.move(-0.49, 0.7, -0.33, () => relief(b, 1.0));
      lamppost(b, -0.52, 0.17, 0.3);
      lamppost(b, 0.53, 0.24, 0.28);
    },
  };
};

/** Atomique : une conque de lave ouverte sur le quai, ses côtes claires, une tour pastel derrière qui garde le froid et le chaud. */
const lavaConch = (): Partial<Craft> => {
  const [cx, floor] = [-0.045, 0.06];
  const conch: Spot = (u, v) => {
    const [a, c] = [(1 - clamp(u, 0, 1)) * Math.PI, clamp(v, 0, 1) * 1.45];
    const q = Math.cos(c) ** 0.72;
    return [cx + Math.cos(a) * 0.41 * q * (1 + 0.03 * Math.sin(a)), 0.02 + Math.sin(a) ** 0.85 * 0.72 * q, 0.02 + 0.09 * Math.sin(a) * (1 - v) - Math.sin(c) * 0.4];
  };
  return {
    seed: 7035,
    base: (b) => {
      terrazzo(b, 0.65, { wave: 3, bits: 26, lawn: 0.86 });
      b.use(CREAM, { vary: 0.01 }).move(cx, 0, 0, () => { b.lathe([[0.43, -0.25], [0.43, 0.045], [0.42, floor - 0.002]], 26); b.use('#8a7a80', { vary: 0.01 }).lathe([[0.42, floor - 0.002], [0, floor]], 26); });
    },
    walls: (b) => {
      const own = [2, 5, 8, 11];
      shell(b, conch, 14, 5, 0.03, (i) => (own.includes(i) ? team(b, 0) : own.includes(i + 1) ? cream(b, 0) : b.use(mix(CRUST, EDGE, 0.1 + (i % 2) * 0.05), { vary: 0.01 })), () => b.use('#8a4a3e', { vary: 0.03 }), () => b.use(CREAM, { vary: 0 }));
      // Le bord : un arc clair, des ampoules de braise.
      const lip = Array.from({ length: 19 }, (_, k): Vec3 => { const p = conch(k / 18, 0); return [p[0], p[1] + 0.005, p[2] + 0.004]; });
      b.use(CORAL, { vary: 0.01 }).tube(lip, 0.022, 6);
      for (let k = 1; k < 18; k += 2) b.use('#ffb04a', { glow: 2, vary: 0 }).move(lip[k][0], lip[k][1], lip[k][2] + 0.02, () => b.ball(0.014, 0.014, 0.012, { detail: 0 }));
      // La lueur du fond, et les deux étagères.
      b.use('#ff7a2a', { glow: 2, vary: 0 }).move(cx, floor, -0.345, () => b.face(flat(disc(0.13, 0.4, 12))));
      for (const y of [0.198, 0.358]) { const q = y > 0.3 ? 0.44 : 0.58; b.use(CREAM, { vary: 0.01 }).move(-0.045, y, -0.255, () => b.box(q, 0.016, 0.13, { bevel: 0 })); }
      for (const s of [-1, 1]) b.use(CORAL, { vary: 0 }).tube([[-0.045 + s * 0.215, floor, -0.2], [-0.045 + s * 0.215, 0.4, -0.2]], 0.009, 5);
    },
    roof: (b) => {
      // L'auvent en aile, sur ses piquets.
      const wing: Spot = (u, v) => { const q = u * 2 - 1; return [0.35 + q * 0.23, 0.43 + q * q * 0.055 - v * 0.03, lerp(0.34, 0.0, v)]; };
      shell(b, wing, 6, 2, 0.014, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(CORAL, { vary: 0.01 }), () => b.use(CREAM, { vary: 0 }));
      for (const s of [-1, 1]) for (const z of [0.05, 0.3]) b.use(CREAM, { vary: 0 }).tube([[0.35 + s * 0.22, -0.05, z], [0.35 + s * 0.195, 0.455, z]], 0.01, 5);
      b.move(0.33, 0, -0.33, () => cooler(b, 0.13, 1.0, LILAC, { steam: 0.85 }));
    },
    trade: (b) => {},
    decor: (b) => { aloe(b, 0.55, 0.03, 0.2, 0.08); aloe(b, -0.12, 0.03, 0.52, 0.075); },
  };
};

/** Stellaire : trois géodes de céramique noire sur une tige de lave, l'or au bord, la braise dedans. */
const onyxGeodes = (): Partial<Craft> => {
  const lobes: ReadonlyArray<readonly [number, number, number, number, number]> = [[-0.235, 0.275, -0.14, 0.225, -0.18], [0.215, 0.275, -0.15, 0.225, 0.2], [-0.02, 0.655, -0.17, 0.215, 0]];
  return {
    seed: 7036,
    base: (b) => {
      lacquer(b, 0.65, { flow: 0.86, wave: 3, rings: [[0.5, 0.66, 11], [0.67, 0.82, 15]] });
      vein(b, [[0, 0.04, -0.1], [0.02, 0.042, 0.1], [-0.03, 0.042, 0.24], [0.04, 0.042, 0.36], [0.0, 0.042, 0.54]], 0.013, 5);
    },
    walls: (b) => {
      // La tige : une torsade noire, la lave au milieu.
      b.use('#ff7a2a', { glow: 2, vary: 0 }).move(-0.01, 0, -0.17, () => b.lathe([[0.13, 0.02], [0.075, 0.12], [0.06, 0.42], [0.1, 0.5]], 12));
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; onyx(b, k % 2 ? ONYXPALE : ONYX); b.tube([0, 0.3, 0.6, 1].map((t): Vec3 => { const q = lerp(0.17, 0.09, Math.sin(t * Math.PI)); return [-0.01 + Math.sin(a + t * 2.2) * q, 0.02 + t * 0.5, -0.17 + Math.cos(a + t * 2.2) * q]; }), [0.036, 0.026, 0.024, 0.03], 5); }
      lobes.forEach(([x, y, z, r, yaw], q) => b.move(x, y, z, () => b.turn(yaw, () => b.pitch(-0.24, () => {
        const skin: Spot = (u, v) => { const f = lerp(1.0, Math.PI, clamp(v, 0, 1)); const s = r * Math.sin(f) * (1 + 0.06 * Math.cos(u * TAU)); return [Math.sin(u * TAU) * s, Math.cos(u * TAU) * s, r * 1.12 * Math.cos(f)]; };

        shell(b, skin, 13, 5, 0.022, (i, j) => (j === 1 ? (i % 2 ? team(b, 0.004) : onyx(b, ONYXPALE)) : onyx(b, mix(ONYX, ONYXPALE, ((i + j) % 3) * 0.25))), () => b.use('#c8502a', { glow: 1, vary: 0.05 }), () => gilt(b));
        kintsugi(b, skin, 5, 0.42, 0.98, 0.0055);
        gilt(b);
        b.tube(Array.from({ length: 17 }, (_, k) => skin(k / 16, 0)), 0.014, 5);
        if (q === 2) { onyx(b); b.pitch(0.24, () => b.move(0, r * 0.98, 0, () => b.lathe([[0.1, -0.02], [0.12, 0.03], [0.1, 0.05], [0, 0.052]], 14))); }
      }))));
      // Les planchers d'or où posent les réserves.
      for (const [x, y, z, r, yaw] of lobes) b.move(x, y - r * 0.42, z, () => b.turn(yaw, () => { gilt(b); b.move(0, 0, -0.012, () => b.lathe([[0, -0.012], [r * 0.8, -0.012], [r * 0.82, -0.004], [r * 0.8, 0.0], [0, 0.002]], 16)); }));
    },
    roof: (b) => {
      b.move(-0.02, 0.92, -0.17, () => emberhalo(b, 0.2, 0.036, 16));
      b.move(0.32, 0, 0, () => recast(b, (c, s) => (c === CREAM ? [ONYXPALE, { ...s, glow: 1 }] : [c, s]), () => awning(b, 0.38, [0.42, 0.0], [0.36, 0.31], 7, 1.06, 0.02)));
      for (const x of [0.13, 0.51]) { onyx(b); b.tube([[x, -0.05, 0.29], [x, 0.37, 0.29]], [0.014, 0.01], 6); gilt(b); b.move(x, 0.385, 0.29, () => b.ball(0.017, 0.02, 0.017, { detail: 0 })); }
    },
    trade: (b) => {},
    decor: (b) => { aloe(b, -0.51, 0.03, -0.1, 0.1); aloe(b, 0.1, 0.03, 0.5, 0.075); aloe(b, 0.53, 0.02, -0.08, 0.08, false); },
  };
};
/** Un dépôt garde les réserves de la prairie, dans les couleurs du volcan. */
const stocked = (made: Partial<Craft>, more: Record<string, string> = {}): Change => (plain) => ({ ...made, trade: (b) => volcanic(b, () => plain.trade(b), more) });

// -------------------------------------------------------------- champ

/** Le sol du jardin : la terre rouge au cœur et au bord, entre les deux la cendre ratissée où l'on marche. */
const ashgarden = (b: Builder, wave: number, o: { bed?: string; ash?: readonly [string, string]; edge?: readonly Band[] } = {}): void => {
  const { bed = '#96543c', ash = ['#74686c', '#82767a'], edge = [[0.955, 0.03, '#a5968f'], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']] } = o;
  const reach = (a: number): number => 0.79 + 0.012 * Math.sin(a * 3 + wave);
  const rake = Array.from({ length: 6 }, (_, k): Band => [0.35 + (k + 1) * 0.045, 0.033, ash[k % 2]]);
  disk(b, reach, [[0, 0.034, bed], [0.35, 0.034, bed], ...rake, [0.64, 0.045, bed], [0.78, 0.05, mix(bed, '#d08a68', 0.18)], [0.93, 0.045, bed], ...edge], 34);
};
/** Un pied de vigne : un cep tordu, une touffe, des grappes sombres. */
const vine = (b: Builder, x: number, y: number, z: number, h: number, r: number, bunches = 3, grape = '#8a4fa8'): void => {
  b.use('#7d5a48', { vary: 0.06 }).tube([[x, y - 0.02, z], [x + r * 0.2, y + h * 0.5, z - r * 0.1], [x, y + h, z]], [0.013, 0.01, 0.008], 4);
  shrub(b, x, y + h, z, r, 11, '#5a9440', '#b4d45e', 0.75);
  for (let k = 0; k < bunches; k++) { const a = (k / bunches) * TAU + 0.4; b.use(k % 2 ? grape : mix(grape, '#e8a0c8', 0.25), { vary: 0.08, sway: 0.01 }).move(x + Math.sin(a) * r * 0.88, y + h - r * 0.75, z + Math.cos(a) * r * 0.88, () => b.lathe([[0, 0], [0.012, 0.01], [0.021, 0.038], [0.013, 0.056], [0, 0.058]], 6, { smooth: false, rough: 0.12 })); }
};
/** Un melon côtelé, deux verts en quartiers, posé dans ses feuilles. */
const melon = (b: Builder, x: number, y: number, z: number, r: number, tones: readonly [string, string] = ['#5f9e3e', '#cfe48a'], leaves = 5): void => {
  for (let k = 0; k < 10; k++) {
    const at = (j: number, t: number): Vec3 => { const a = (j / 10) * TAU + x * 20; const f = Math.sin(t * Math.PI) * r; return [x + Math.sin(a) * f, y + r * 0.82 - Math.cos(t * Math.PI) * r * 0.86, z + Math.cos(a) * f]; };
    b.use(tones[k % 2], { vary: 0.03 }).face([at(k, 0.02), at(k + 1, 0.3), at(k, 0.3)]).face([at(k, 0.3), at(k + 1, 0.3), at(k + 1, 0.7), at(k, 0.7)]).face([at(k, 0.7), at(k + 1, 0.7), at(k, 0.98)]);
  }
  for (let k = 0; k < leaves; k++) { const a = k * 2.4 + x * 9; b.use(k % 2 ? '#4f8f3a' : '#79b84c', { vary: 0.08, sway: 0.01 }).blade([x + Math.cos(a) * r * 0.7, y, z + Math.sin(a) * r * 0.7], [Math.cos(a), 0.5, Math.sin(a)], r * 1.35, r * 1.05, [Math.cos(a) * -0.3, 1, Math.sin(a) * -0.3], 1, 0.02, r * 0.5); }
};
/** Une salade, tout en feuilles. */
const lettuce = (b: Builder, x: number, y: number, z: number, s: number, tones: readonly [string, string]): void => {
  for (let k = 0; k < 7; k++) { const a = k * 2.4 + x * 11; b.use(tones[k % 2], { vary: 0.07, sway: 0.01 }).blade([x, y, z], [Math.cos(a), 0.5 + (k / 7) * 1.3, Math.sin(a)], s * (1 - k * 0.05), s * 0.75, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 1, 0.02, s * 0.2); }
};
const sown = (b: Builder, q: number, us: readonly number[], s: number, tones: readonly [string, string], y = 0.045): void => { for (const u of us) lettuce(b, ...polar(u, q, y), s, tones); };
/** Un pied chargé de fruits ronds. */
const fruited = (b: Builder, x: number, y: number, z: number, r: number, fruit: string, n = 7, low = '#4f8a3c', high = '#97c455', glow: 0 | 2 = 0): void => {
  shrub(b, x, y + r * 0.8, z, r, 11, low, high);
  for (let k = 0; k < n; k++) { const a = k * 2.4 + 0.5; const h = 0.35 + (k / n) * 1.05; const f = r * (1.02 - 0.35 * (k / n)); b.use(fruit, { glow, vary: 0.06, sway: 0.01 }).move(x + Math.sin(a) * f, y + h * r, z + Math.cos(a) * f, () => b.ball(r * 0.23, r * 0.22, r * 0.23, { detail: 0 })); }
};
/** Une orchidée : deux feuilles, une hampe courbe, des fleurs larges. */
const orchid = (b: Builder, x: number, y: number, z: number, h: number, colors: readonly [string, string], yaw = 0, n = 4): void => void b.move(x, y, z, () => b.turn(yaw, () => {
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.4; b.use(k % 2 ? '#4f9a5a' : '#7cc07a', { vary: 0.05, sway: 0.01 }).blade([0, 0, 0], [Math.cos(a), 0.55, Math.sin(a)], h * 0.45, h * 0.18, [0, 1, 0], 1, 0.01, h * 0.12); }
  const stem = [[0, 0, 0], [0, h * 0.55, -0.012], [0, h * 0.95, 0.02], [0, h * 0.95, h * 0.24]] as const;
  b.use('#7da65a', { sway: 0.02 }).tube(stem, 0.006, 4);
  for (let k = 0; k < n; k++) {
    const t = k / Math.max(1, n - 1);
    b.move((k % 2 ? 1 : -1) * 0.012, lerp(h * 0.62, h * 0.97, Math.min(1, t * 1.5)), lerp(0.004, h * 0.22, Math.max(0, t * 1.5 - 0.5)) + 0.014, () => {
      const s = h * 0.17;
      for (let q = 0; q < 5; q++) { const a = (q / 5) * TAU; b.use(q % 2 ? colors[0] : mix(colors[0], '#ffffff', 0.35), { vary: 0.03, sway: 0.02 }).face([[0, 0, 0.004], [Math.sin(a + 0.55) * s * 0.7, Math.cos(a + 0.55) * s * 0.7, 0], [Math.sin(a) * s, Math.cos(a) * s, 0.006], [Math.sin(a - 0.55) * s * 0.7, Math.cos(a - 0.55) * s * 0.7, 0]]); }
      b.use(colors[1], { vary: 0, sway: 0.02 }).move(0, 0, 0.008, () => b.ball(s * 0.24, s * 0.24, s * 0.24, { detail: 0 }));
    });
  }
}));
/** Le gardien du jardin : la tunique du joueur, les bras en croix, le masque de l'aïeul. */
const guardian = (b: Builder, x: number, y: number, z: number, o: { skin?: (lit: boolean) => void; trim?: () => void; stick?: () => void; hem?: () => void; yaw?: number } = {}): void => {
  const { skin, trim, stick = () => b.use(BRONZE, { glow: 1, vary: 0.03 }), hem = () => cream(b, 0.004), yaw = 0.1 } = o;
  b.move(x, y, z, () => b.turn(yaw, () => {
    stick();
    b.tube([[0, -0.1, 0], [0, 0.46, 0]], 0.014, 6).tube([[-0.22, 0.385, 0], [0.22, 0.385, 0]], 0.012, 5);
    team(b, 0.006);
    b.lathe([[0.108, 0.17], [0.082, 0.3], [0.05, 0.41], [0.03, 0.43]], 10, { smooth: false });
    for (const s of [-1, 1]) b.tube([[s * 0.03, 0.385, 0], [s * 0.17, 0.375, 0]], [0.042, 0.052], 6);
    hem();
    b.lathe([[0.114, 0.165], [0.106, 0.2], [0.09, 0.205]], 10, { smooth: false });
    for (const s of [-1, 1]) { const [p, q]: Vec3[] = [[s * 0.2, 0.385, 0], [s * 0.2, 0.27, 0.01]]; shard(b, p, q, 0.022); }
    b.move(0, 0.5, 0.02, () => mask(b, 0.72, { skin, trim }));
  }));
};
/** La source au cœur du jardin, le gardien debout sur sa pierre au milieu. */
const spring = (b: Builder, r: number, rim: () => void, stone: () => void, o: { n?: number; h?: number; wide?: number; colors?: readonly string[]; sulphur?: number; keeper?: Parameters<typeof guardian>[4] } = {}): void => {
  const { n = 14, h = 0.075, wide = 0.035, colors, sulphur = 7, keeper } = o;
  bath(b, round(r, n, 0.2), rim, { h, wide, colors, sulphur, bubbles: 0 });
  stone();
  b.lathe([[0.088, 0], [0.082, h + 0.012], [0, h + 0.014]], 9, { smooth: false });
  for (let k = 0; k < 7; k++) { const a = k * 2.4; b.use('#eafff8', { glow: 1, vary: 0 }).move(Math.sin(a) * r * 0.74, h - 0.014, Math.cos(a) * r * 0.74, () => b.ball(0.013, 0.01, 0.013, { detail: 0 })); }
  puff(b, r * 0.62, h, r * 0.3, 1.1);
  puff(b, -r * 0.7, h, -r * 0.1, 0.9);
  guardian(b, 0, h, 0, keeper);
};
/** Un mur courbe autour du centre ; `inward` le tourne vers le milieu. */
const curved = (q: number, u0: number, u1: number, y0: number, y1: number, inward: boolean): Spot => (u, v) => { const a = (inward ? lerp(u1, u0, u) : lerp(u0, u1, u)) * TAU; return [Math.sin(a) * q, lerp(y0, y1, v), Math.cos(a) * q]; };
/** Un ruban de sol le long d'un arc. */
const arcstrip = (b: Builder, q0: number, q1: number, u0: number, u1: number, y: number, n: number): void => { for (let k = 0; k < n; k++) { const [a, c] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)]; b.face([polar(a, q1, y), polar(c, q1, y), polar(c, q0, y), polar(a, q0, y)]); } };

/** Bronze : des croissants de pierre noire dans la cendre, un creux abrité pour chaque pied ; l'eau chaude au milieu. */
const crescents = (): Partial<Craft> => ({
  seed: 7042,
  ao: 0.65,
  base: (b) => ashgarden(b, 1),
  walls: (b) => {
    for (let k = 0; k < 8; k++) {
      const u = 0.1 + k * 0.1143;
      const [cx, , cz] = polar(u, 0.635);
      for (let j = 0; j < 8; j++) { const [x, , z] = polar(u + (j / 7 - 0.5) * 0.62, 0.112); rock(b, cx + x, 0.05, cz + z, 0.037 + b.random() * 0.007, pick(b, BASALT)); if (j > 0 && j < 7) rock(b, cx + x * 1.02, 0.1, cz + z * 1.02, 0.033 + b.random() * 0.006, b.random() < 0.2 ? SCORIA[0] : pick(b, [BASALT[0], BASALT[2], '#93878b'])); }
    }
  },
  roof: () => {},
  trade: (b) => {
    spring(b, 0.175, () => b.use(BRONZE, { glow: 1, vary: 0.03 }), () => b.use(BASALT[2], { vary: 0.05 }), { wide: 0.03 });
    for (let k = 0; k < 8; k++) {
      const [x, , z] = polar(0.1 + k * 0.1143, 0.625);
      if (k % 3 === 0) { melon(b, x, 0.045, z, 0.062); melon(b, x * 0.9 + z * 0.06, 0.045, z * 0.9 - x * 0.06, 0.042, ['#e8a83a', '#f8e08a'], 3); }
      else if (k % 3 === 1) vine(b, x, 0.05, z, 0.15, 0.078, 4);
      else pepper(b, x, 0.045, z, 0.08, 9);
    }
  },
  decor: (b) => {
    sown(b, 0.545, [0.045, 0.157, 0.215, 0.271, 0.5, 0.557, 0.614, 0.671, 0.728, 0.785, 0.843, 0.955], 0.07, ['#8fd04e', '#c2ea78']);
    // La toile du joueur tendue entre deux colonnes, les jarres dessous.
    const [ta, tc, tb]: Vec3[] = [polar(0.29, 0.72, 0.4), polar(0.43, 0.72, 0.48), polar(0.355, 0.5, 0.36)];
    column(b, ta[0], ta[2], 0.41, 0.045);
    column(b, tc[0], tc[2], 0.49, 0.048);
    const [ux, , uz] = polar(0.355, 0.5);
    b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[ux * 1.03, -0.05, uz * 1.03], [ux, 0.37, uz]], 0.011, 5);
    cloth(b, (u, v) => { const p = along(along(ta, tc, u), tb, v * 0.98); return [p[0], p[1] - Math.sin(u * Math.PI) * 0.03 * (1 - v), p[2]]; }, 6, 4, (i) => (i % 2 ? cream(b, 0.01) : team(b, 0.01)), 0.008);
    for (let k = 0; k < 3; k++) { const p = along(ta, tc, 0.2 + k * 0.3); ristra(b, p[0], p[1] - 0.015, p[2], 0.12, 6); }
    jar(b, 0.12, 0.71, 0.85, '#c8703f', 0.03);
    basket(b, -0.1, 0.7, 0.95, '#d8321f', 0.035);
    pennon(b, [...polar(0.62, 0.74)] as Vec3, 0.6, 0.012, 0.22);
  },
});

/** Une terrasse en arc : le mur aux joints rouges vers le milieu, la terre dessus, une bordure claire. */
const ledge = (b: Builder, q0: number, q1: number, u0: number, u1: number, low: number, y: number, n: number, rows: number): void => {
  const inner = curved(q0, u0, u1, low, y, true);
  b.use(SEAM, { glow: 3, vary: 0 });
  for (let k = 0; k < n; k++) b.face([inner(k / n, 0), inner((k + 1) / n, 0), inner((k + 1) / n, 1), inner(k / n, 1)]);
  stones(b, inner, rows, 0.13, { accent: 0, lit: 0.26, gap: 0.008 });
  b.use('#b3a49c', { vary: 0.05 });
  arcstrip(b, q0 - 0.012, q0 + 0.026, u0, u1, y + 0.012, n);
  for (let k = 0; k < n; k++) { const s = curved(q0 - 0.012, u0, u1, y - 0.01, y + 0.012, true); b.face([s(k / n, 0), s((k + 1) / n, 0), s((k + 1) / n, 1), s(k / n, 1)], 0.9); }
  b.use('#8a4c38', { vary: 0.06 });
  arcstrip(b, q0 + 0.02, q1, u0, u1, y + 0.004, n);
  // Les deux bouts.
  for (const u of [u0, u1]) { const quad = [polar(u, q0, -0.05), polar(u, q1, -0.05), polar(u, q1, y + 0.004), polar(u, q0, y + 0.004)]; b.use(BASALT[1], { vary: 0.04 }).face(u === u0 ? quad : quad.reverse()); }
};

/** Médiéval : deux terrasses noires en amphithéâtre, la vigne en haut, les melons en bas, la tour de vapeur qui les tient au chaud. */
const vineyard = (): Partial<Craft> => ({
  seed: 7043,
  ao: 0.65,
  base: (b) => { ashgarden(b, 2); b.use('#4fbfc4', { glow: 1, vary: 0 }).face([[-0.022, 0.04, -0.2], [0.022, 0.04, -0.2], [0.022, 0.04, -0.53], [-0.022, 0.04, -0.53]]); for (const s of [-1, 1]) b.use('#a5968f', { vary: 0.03 }).face([[s * 0.031 - 0.009, 0.041, -0.2], [s * 0.031 + 0.009, 0.041, -0.2], [s * 0.031 + 0.009, 0.041, -0.53], [s * 0.031 - 0.009, 0.041, -0.53]]); },
  walls: (b) => {
    ledge(b, 0.52, 0.66, 0.255, 0.745, 0.03, 0.105, 16, 2);
    ledge(b, 0.655, 0.775, 0.275, 0.725, 0.1, 0.215, 16, 2);
    // Le dos de l'amphithéâtre.
    const back = curved(0.775, 0.275, 0.725, -0.28, 0.215, false);
    b.use(SEAM, { glow: 3, vary: 0 });
    for (let k = 0; k < 16; k++) b.face([back(k / 16, 0), back((k + 1) / 16, 0), back((k + 1) / 16, 1), back(k / 16, 1)]);
    stones(b, curved(0.775, 0.275, 0.725, 0.0, 0.219, false), 2, 0.17, { accent: 0, lit: 0.26, gap: 0.008 });
    // La tour de vapeur.
    b.move(0, 0, -0.655, () => {
      b.use(SEAM, { glow: 3, vary: 0 }).lathe([[0.112, -0.2], [0.1, 0.62]], 12);
      stones(b, drum((y) => lerp(0.112, 0.1, y / 0.62), 0, 0.62), 6, 0.13, { closed: true, accent: 0, lit: 0.26, gap: 0.008 });
      b.use(BASALT[1], { vary: 0.03 }).lathe([[0.1, 0.6], [0.128, 0.625], [0.128, 0.655], [0.09, 0.66]], 12);
      b.move(0, 0.43, 0.105, () => lancet(b, 0.055, 0.13));
      for (const s of [-1, 1]) b.turn(s * 1.5, () => b.move(0, 0.4, 0.103, () => lancet(b, 0.05, 0.12)));
      tiles(b, crown({ rx: 0.165, low: 0.635, high: 0.9, belly: -0.06 }), { rows: 5, wide: 0.085, tip: 0.5, closed: true, under: '#3a2a33', paint: ringed(b, GLAZE, [1, 3], [2]) });
      b.use(BRASS, { glow: 1 }).move(0, 0.885, 0, () => b.lathe([[0.014, -0.01], [0.018, 0.02], [0, 0.09]], 6));
      // La gueule qui crache l'eau chaude dans la rigole.
      b.use(BRASS, { glow: 1, vary: 0.02 }).tube([[0, 0.27, 0.08], [0, 0.275, 0.15], [0, 0.26, 0.17]], [0.026, 0.028, 0.032], 7);
      b.use('#8fe4de', { glow: 1, vary: 0.02 }).tube([[0, 0.262, 0.165], [0, 0.2, 0.205], [0, 0.04, 0.215]], [0.016, 0.018, 0.026], 5);
      puff(b, 0, 0.06, 0.225, 0.9);
    });
  },
  roof: () => {},
  trade: (b) => {
    spring(b, 0.175, () => b.use('#a5968f', { vary: 0.05 }), () => b.use(BASALT[2], { vary: 0.05 }), { n: 8, wide: 0.036, sulphur: 5, keeper: { skin: (lit) => void b.use(lit ? '#a2596b' : pick(b, GLAZE), { glow: 1, vary: 0.1 }), stick: () => b.use('#54434a', { glow: 1, vary: 0.02 }) } });
    // En haut, la vigne sur ses fils ; en bas, melons et piments.
    const us = [0.295, 0.335, 0.375, 0.415, 0.585, 0.625, 0.665, 0.705];
    for (const [k, u] of us.entries()) {
      vine(b, ...polar(u, 0.72, 0.22), 0.13, 0.062, 3);
      const [x, y, z] = polar(u + 0.02, 0.72, 0.2);
      if (k % 4 < 3) b.use('#54434a', { glow: 1, vary: 0.02 }).tube([[x, y, z], [x, y + 0.2, z]], 0.007, 4);
    }
    for (const [u0, u1] of [[0.285, 0.43], [0.57, 0.715]]) for (const y of [0.33, 0.39]) b.use('#8a7a74', { vary: 0 }).tube([0, 0.33, 0.67, 1].map((t) => polar(lerp(u0, u1, t), 0.72, y)), 0.004, 3);
    for (const [k, u] of [0.285, 0.325, 0.365, 0.405, 0.595, 0.635, 0.675, 0.715].entries()) { const p = polar(u, 0.595, 0.108); if (k % 2) pepper(b, ...p, 0.05, 6); else melon(b, ...p, 0.043, k % 4 ? ['#e8a83a', '#f8e08a'] : undefined, 4); }
    // Devant, deux planches de tomates.
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) fruited(b, ...polar(s * (0.115 + k * 0.045), 0.64, 0.045), 0.062, '#f0402a', 6);
  },
  decor: (b) => {
    for (const s of [-1, 1]) { const [x, , z] = polar(s * 0.06, 0.7); b.use('#a5968f', { vary: 0.04 }).move(x, -0.1, z, () => b.box(0.07, 0.28, 0.07, { bevel: 0.008 })); b.move(x, 0.19, z, () => lantern(b, 1.15)); }
    basket(b, ...([-0.44, 0.52] as const), 0.95, '#8a4fa8', 0.035);
    for (const s of [-1, 1]) flag(b, polar(s * 0.247, s > 0 ? 0.6 : 0.72, 0.02), 0.52, '#54434a', 0.011, 0.2);
  },
});

/** La serre en arc : une voûte de verre sur des côtes de cuivre, une travée sur deux ouverte vers le milieu. */
const hothouse = (b: Builder, u0: number, u1: number, n: number, o: { q?: number; half?: number; h?: number; rib?: () => void; glass?: readonly string[]; inside: (u: number, k: number) => void }): void => {
  const { q = 0.64, half = 0.115, h = 0.215, rib = () => b.use(REDCOPPER, { glow: 1, vary: 0.02 }), glass = ['#bfe4d4', '#d6efdf'] } = o;
  const skin: Spot = (u, v) => { const a = v * Math.PI; return polar(lerp(u0, u1, u), q - Math.cos(a) * half, 0.075 + Math.sin(a) ** 0.8 * h); };
  // Le muret de brique, la terre, les cultures.
  b.use(LAVABRICK, { vary: 0.03 });
  for (const inward of [true, false]) { const s = curved(inward ? q - half - 0.008 : q + half + 0.008, u0, u1, inward ? 0.02 : -0.25, 0.08, inward); for (let k = 0; k < n; k++) b.face([s(k / n, 0), s((k + 1) / n, 0), s((k + 1) / n, 1), s(k / n, 1)]); }
  b.use('#b3a49c', { vary: 0.03 });
  arcstrip(b, q - half - 0.012, q - half + 0.012, u0, u1, 0.082, n);
  b.use('#7a4433', { vary: 0.05 });
  arcstrip(b, q - half + 0.01, q + half, u0, u1, 0.078, n);
  for (let k = 0; k < n; k++) o.inside(lerp(u0, u1, (k + 0.5) / n), k);
  const m = 6;
  for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) {
    if (j < 3 && k % 2 === 0) continue;
    const quad = [skin(k / n, j / m), skin((k + 1) / n, j / m), skin((k + 1) / n, (j + 1) / m), skin(k / n, (j + 1) / m)];
    const own = (j === 3 || j === 2) && k % 2 === 1;
    const paint = (): void => void (own ? team(b, 0) : b.use(glass[(k + j) % glass.length], { glow: 1, vary: 0.02 }));
    paint();
    b.face([...quad].reverse());
    b.use(own ? '#c8a894' : '#8fb8ac', { glow: 1, vary: 0 }).face(quad);
  }
  rib();
  for (let k = 0; k <= n; k++) b.tube(Array.from({ length: m + 1 }, (_, j) => skin(k / n, j / m)), 0.0085, 4);
  for (const v of [0.5]) b.tube(Array.from({ length: n + 1 }, (_, k) => { const p = skin(k / n, v); return [p[0], p[1] + 0.004, p[2]] as Vec3; }), 0.01, 4);
  for (const u of [0, 1]) { const line = Array.from({ length: m + 1 }, (_, j) => skin(u, j / m)); b.use('#a8d4c4', { glow: 1, vary: 0 }).face(u ? line : [...line].reverse()); b.use(REDCOPPER, { glow: 1, vary: 0 }).tube([polar(u ? u1 : u0, q, 0.07), polar(u ? u1 : u0, q, 0.075 + h)], 0.007, 4); }
};

/** Industriel : les serres à vapeur. Le verre et le cuivre en arc, la tête de puits au fond, les tuyaux chauds sous les tomates. */
const steamgarden = (): Partial<Craft> => ({
  seed: 7044,
  ao: 0.7,
  base: (b) => ashgarden(b, 3),
  walls: (b) => {
    const inside = (u: number, k: number): void => { if (k % 2 === 0) for (const d of [-0.055, 0.045]) { const p = polar(u + (d > 0 ? 0.012 : -0.012), 0.625 + d, 0.08); if ((k / 2) % 2) fruited(b, ...p, 0.052, '#f0402a', 5); else pepper(b, ...p, 0.052, 5, '#ffb02e'); } };
    hothouse(b, 0.265, 0.455, 5, { inside });
    hothouse(b, 0.545, 0.735, 5, { inside });
  },
  roof: () => {},
  trade: (b) => {
    // La tête de puits, son chapeau, ses deux conduites vers les serres.
    b.move(0, 0, -0.64, () => {
      b.use(LAVABRICK, { vary: 0.03 }).lathe([[0.13, -0.28], [0.125, 0.1], [0.132, 0.105], [0.132, 0.125], [0.08, 0.13]], 14);
      wellhead(b, 0.56, 0.062, 1.3);
      b.move(0, 0.3, 0.062, () => gauge(b, 0.052, 0.7));
      for (const s of [-1, 1]) { pipe(b, [[s * 0.04, 0.2, 0], [s * 0.17, 0.2, -0.01], [s * 0.17, 0.05, -0.01]], 0.022, { flanges: [0.5, 1.4] }); }
      b.move(0, 0.17, 0.128, () => valve(b, 0.045));
    });
    spring(b, 0.17, () => b.use(REDCOPPER, { glow: 1, vary: 0.03 }), () => b.use(LAVABRICK, { vary: 0.04 }), { wide: 0.028, sulphur: 4, keeper: { skin: (lit) => void b.use(lit ? '#f0a47c' : pick(b, COPPERY), { glow: 1, vary: 0.08 }), trim: () => b.use(BRASS, { glow: 1, vary: 0 }), stick: () => b.use(FLANGE, { glow: 1, vary: 0.02 }) } });
    // Le tuyau chaud qui court au pied des planches de devant.
    for (const s of [-1, 1]) {
      pipe(b, [0.235, 0.19, 0.145, 0.1, 0.065].map((u) => polar(s * u, 0.535, 0.062)), 0.017, { flanges: [0.5, 1.5, 2.5] });
      for (let k = 0; k < 4; k++) { const p = polar(s * (0.09 + k * 0.042), 0.645, 0.045); if (k % 2) melon(b, ...p, 0.05, undefined, 5); else fruited(b, ...p, 0.066, s > 0 ? '#f0402a' : '#ff8a2a', 7); }
      b.move(...polar(s * 0.065, 0.535, 0.062), () => relief(b, 0.8));
    }
  },
  decor: (b) => {
    // La bordure : un muret bas de basalte, deux réverbères à l'entrée.
    for (const s of [-1, 1]) { const [x, , z] = polar(s * 0.045, 0.72); lamppost(b, x, z, 0.26); }
    b.move(-0.17, 0.03, 0.7, () => { b.use(BASALT[2], { vary: 0.03 }).lathe([[0.05, 0], [0.066, 0.05], [0.058, 0.052], [0, 0.044]], 10); blooms(b, 7, (k) => [Math.sin(k * 2.4) * 0.034, 0.06, Math.cos(k * 2.4) * 0.034], 0.02, ['#f0402a', '#ff8a2a']); });
  },
});

/** Une bulle de verre teinté ouverte vers le milieu : des côtes claires, les orchidées dedans. */
const bubble = (b: Builder, u: number, q: number, r: number, h: number, own: boolean): void => {
  const [x, , z] = polar(u, q);
  b.move(x, 0, z, () => b.turn(u * TAU + Math.PI, () => {
    b.use(CREAM, { vary: 0.01 }).lathe([[r * 1.12, -0.1], [r * 1.12, 0.06], [r * 1.04, 0.074], [r * 0.9, 0.074], [r * 0.88, 0.05]], 18);
    b.use('#7a4a48', { vary: 0.03 }).lathe([[r * 0.9, 0.056], [0, 0.066]], 12);
    // Le dôme fait le tour, sauf un tiers devant.
    const dome: Spot = (p, v) => { const a = lerp(0.17, 0.83, p) * TAU; const t = v * 1.5; return [Math.sin(a) * r * Math.cos(t) ** 0.8, 0.07 + Math.sin(t) * h, Math.cos(a) * r * Math.cos(t) ** 0.8]; };
    shell(b, dome, 8, 5, 0.008, (i, j) => (own && j === 3 ? team(b, 0) : b.use(['#ffd2a8', '#ffc29a', '#ffdfc0'][(i + j) % 3], { glow: 1, vary: 0.01 })), () => b.use('#e8a07a', { glow: 1, vary: 0.01 }), () => b.use(CREAM, { vary: 0 }));
    b.use(CREAM, { vary: 0 });
    for (const p of [0, 0.25, 0.5, 0.75, 1]) b.tube([0, 0.3, 0.6, 0.85, 1].map((v) => over(dome, p, v, 0.006)), 0.0075, 4);
    b.move(0, 0.07 + h, 0, () => b.lathe([[0.03, -0.012], [0.026, 0.01], [0, 0.014]], 9));
  }));
};
/** Un agrume en bac pastel. */
const citrus = (b: Builder, x: number, z: number, color: string, fruit: string, s = 1): void => void b.move(x, 0.03, z, () => {
  b.use(color, { vary: 0.01 }).lathe([[0.042 * s, 0], [0.062 * s, 0.075 * s], [0.068 * s, 0.078 * s], [0.066 * s, 0.09 * s], [0.052 * s, 0.084 * s]], 12);
  b.use('#7d5a48', { vary: 0.05 }).tube([[0, 0.07 * s, 0], [0, 0.16 * s, 0]], 0.012 * s, 5);
  fruited(b, 0, 0.145 * s, 0, 0.078 * s, fruit, 8, '#3f8f4a', '#8fcf6a');
});

/** Atomique : des bulles de verre teinté pleines d'orchidées, une piscine pastel, des agrumes en bac, une petite tour qui fume. */
const orchidarium = (): Partial<Craft> => ({
  seed: 7045,
  ao: 0.7,
  base: (b) => ashgarden(b, 1.5, { bed: '#8a5648', ash: ['#8b7a80', '#9a8a90'], edge: [[0.94, 0.05, CORAL], [0.975, 0.05, CORAL], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']] }),
  walls: (b) => { bubble(b, 0.5, 0.62, 0.155, 0.27, true); bubble(b, 0.325, 0.625, 0.13, 0.22, true); bubble(b, 0.675, 0.625, 0.13, 0.22, true); },
  roof: () => {},
  trade: (b) => {
    const PINK = ['#ff7fae', '#ffd23f'] as const;
    const SUN = ['#ff9a3c', '#d8322a'] as const;
    const MAUVE = ['#b98cf0', '#ffd23f'] as const;
    for (const [u, q, h, c, yaw] of [[0.5, 0.63, 0.25, PINK, 0], [0.475, 0.56, 0.17, MAUVE, 0.4], [0.527, 0.56, 0.18, SUN, -0.4], [0.335, 0.64, 0.2, SUN, -1.1], [0.312, 0.57, 0.15, PINK, -1.3], [0.665, 0.64, 0.2, MAUVE, 1.1], [0.69, 0.57, 0.15, SUN, 1.3]] as const) orchid(b, ...polar(u, q, 0.065), h, c, yaw, 4);
    spring(b, 0.18, () => b.use(CREAM, { vary: 0.01 }), () => b.use(CORAL, { vary: 0.02 }), { n: 18, wide: 0.03, sulphur: 0, colors: ['#4fbfc4', '#a4ece0'], keeper: { skin: (lit) => void b.use(lit ? '#ffb79c' : pick(b, [CORAL, '#f08868', '#ffa68a']), { vary: 0.03 }), trim: () => b.use(SHELLAC, { vary: 0 }), stick: () => b.use(CREAM, { vary: 0 }) } });
    for (const [u, c, f, s] of [[0.225, AQUAPALE, '#ffb02e', 1.1], [0.155, LILAC, '#ff8a2a', 1], [0.775, PEACH, '#ffd23f', 1.1], [0.845, AQUAPALE, '#ff8a2a', 1]] as const) citrus(b, polar(u, 0.63)[0], polar(u, 0.63)[2], c, f, s);
    for (const s of [-1, 1]) { melon(b, ...polar(s * 0.09, 0.64, 0.045), 0.062, ['#ff9a7a', '#ffd0a8'], 5); melon(b, ...polar(s * 0.045, 0.66, 0.045), 0.045, ['#7fcf9a', '#dff4c0'], 4); }
  },
  decor: (b) => {
    sown(b, 0.545, [0.06, 0.1, 0.14, 0.18, 0.82, 0.86, 0.9, 0.94], 0.072, ['#a78be0', '#d6c4f6']);
    // Le chauffage : la petite tour, et l'étoile sur son mât.
    const [x, , z] = polar(0.412, 0.69);
    b.move(x, 0, z, () => cooler(b, 0.085, 0.62, LILAC, { steam: 1, around: 14 }));
    const [sx, , sz] = polar(0.588, 0.71);
    b.use(CREAM, { vary: 0 }).tube([[sx, -0.05, sz], [sx, 0.8, sz]], [0.013, 0.007], 5);
    b.move(sx, 0.83, sz, () => starburst(b, 0.095, 11));
  },
});

/** Une cloche de céramique noire entrouverte vers le milieu, sa braise au plafond, un fruit géant dessous. */
const cloche = (b: Builder, u: number, q: number, r: number, h: number, yaw: number, fruit: () => void): void => {
  const [x, , z] = polar(u, q);
  b.move(x, 0.035, z, () => b.turn(yaw, () => {
    const hood: Spot = (p, v) => { const a = lerp(0.23, 0.77, p) * TAU; const t = v * 1.75; const f = r * Math.cos(t * 0.86) ** 0.8; return [Math.sin(a) * f, Math.sin(Math.min(t, 1.57)) * h, Math.cos(a) * f + Math.max(0, v - 0.35) * r * 0.85]; };
    shell(b, hood, 7, 6, 0.018, (i, j) => (j === 4 ? (i % 2 ? team(b, 0) : onyx(b, ONYXPALE)) : onyx(b, mix(ONYX, ONYXPALE, ((i + j) % 2) * 0.3))), () => b.use('#ff8a3a', { glow: 2, vary: 0.02 }), () => gilt(b));
    kintsugi(b, hood, 2, 0.04, 0.62, 0.006, 0.12, 0.88);
    fruit();
  }));
};
/** Un grand fruit de l'espace : des quartiers clairs qui luisent un peu, trois feuilles. */
const starfruit = (b: Builder, r: number, tones: readonly [string, string], z = 0.02): void => { melon(b, 0, 0.01, z, r, tones, 5); b.use('#6fae5a', { vary: 0.04 }).tube([[0, r * 1.62, z], [0.006, r * 1.95, z - 0.01]], [0.01, 0.006], 5); };

/** Stellaire : des fruits géants sous des cloches noires cousues d'or, un anneau de lave conduite, deux voiles qui boivent la chaleur au-dessus. */
const clochegarden = (): Partial<Craft> => ({
  seed: 7046,
  ao: 0.7,
  base: (b) => {
    ashgarden(b, 2.5, { bed: '#6f4a48', ash: [ONYX, ONYXPALE], edge: [[0.93, 0.05, GOLD, { glow: 1 }], [0.95, 0.05, ONYX, { glow: 1 }], [0.98, 0.045, ONYX, { glow: 1 }], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']] });
    gilt(b);
    arcstrip(b, 0.482, 0.518, 0, 1, 0.047, 40);
    b.use('#ff7a2a', { glow: 2, vary: 0 });
    arcstrip(b, 0.489, 0.511, 0, 1, 0.05, 40);
  },
  walls: (b) => {
    const kinds: ReadonlyArray<readonly [string, string]> = [['#ff8a5a', '#ffd9a0'], ['#ffc83a', '#fff0a8'], ['#ff6a8a', '#ffc0cc'], ['#8fe0a0', '#e4ffd0']];
    for (const [k, u] of [0.13, 0.245, 0.36, 0.64, 0.755, 0.87].entries()) cloche(b, u, 0.665, k % 2 ? 0.125 : 0.11, k % 2 ? 0.27 : 0.23, [0.35, -0.45, -0.75, 0.75, 0.45, -0.35][k], () => starfruit(b, k % 2 ? 0.072 : 0.062, kinds[k % 4]));
  },
  roof: (b) => {
    // Les voiles, sur un mât courbe planté au fond.
    b.move(0, 0, -0.655, () => {
      onyx(b);
      b.lathe([[0.11, -0.2], [0.1, 0.05], [0.05, 0.09], [0.03, 0.12]], 14);
      b.tube([[0, 0.05, 0], [0, 0.5, -0.04], [0, 0.86, -0.01], [0, 0.98, 0.06]], [0.032, 0.026, 0.02, 0.014], 7);
      gilt(b);
      b.lathe([[0.052, 0.085], [0.06, 0.092], [0.05, 0.1]], 14);
      vein(b, [[0, 0.1, 0.034], [0, 0.5, -0.012], [0, 0.84, 0.012]], 0.007, 4);
      for (const s of [-1, 1]) heatsail(b, [s * 0.02, 0.93, 0.02], [s * 0.43, 1.19, 0.2], 0.34, { lean: 0.45 });
      heatsail(b, [0, 0.96, 0.03], [0, 1.26, -0.06], 0.2, { lean: 0.3, own: (_, j) => j === 1 });
    });
  },
  trade: (b) => {
    spring(b, 0.18, () => onyx(b), () => gilt(b), { n: 18, wide: 0.03, sulphur: 0, colors: ['#3fb3b8', '#9be8dc'], keeper: { skin: (lit) => void b.use(lit ? '#a394b8' : pick(b, [ONYX, ONYXPALE, '#4d4454']), { glow: 1, vary: 0.05 }), trim: () => gilt(b), stick: () => gilt(b), hem: () => gilt(b) } });
    const PEARL = ['#fff0e0', '#ff8a3a'] as const;
    const ROSE = ['#ff8fc0', '#ffe08a'] as const;
    for (const [k, u] of [0.075, 0.19, 0.305, 0.435, 0.565, 0.695, 0.81, 0.925].entries()) orchid(b, ...polar(u, 0.63, 0.045), 0.15 + (k % 2) * 0.03, k % 2 ? PEARL : ROSE, u * TAU + Math.PI, 3);
    for (const s of [-1, 1]) fruited(b, ...polar(s * 0.04, 0.655, 0.045), 0.05, '#ffc83a', 6, '#4f9a5a', '#a8dc8a', 2);
  },
  decor: (b) => {
    sown(b, 0.565, [0.045, 0.1, 0.165, 0.21, 0.28, 0.72, 0.79, 0.835, 0.9, 0.955], 0.066, ['#5fc4b0', '#b4f0dc']);
    for (const u of [0.02, 0.98]) { const [x, , z] = polar(u, 0.72); onyx(b); b.move(x, 0, z, () => { b.lathe([[0.016, -0.05], [0.011, 0.14]], 7); b.use('#ffb04a', { glow: 3, vary: 0 }).move(0, 0.165, 0, () => b.ball(0.028, 0.034, 0.028, { detail: 1 })); }); }
  },
});

// ------------------------------------------------------------- atelier

/** Un métier garde les outils de la prairie ; le bois des bâtis devient bronze, fer noir, cuivre, corail, céramique noire, selon l'âge. */
const AGED: Record<number, Record<string, string>> = {
  2: { [WOOD_DARK]: '#8a5a34', '#d9a86c': '#a5968f', '#c79a66': '#93878b', '#ecc795': '#d6c8b8', '#d8ae78': '#c0b3ae' },
  3: { [WOOD_DARK]: '#5f4c52', [WOOD]: '#7a5a50', '#8f6440': '#8c4836', '#c79a66': '#82777c', '#c8935c': '#a5968f', '#a87a4c': '#6d5a5e' },
  4: { [WOOD]: '#7a5048', '#c79a66': '#b08a78', '#96693f': FLANGE, '#5f7f7a': '#93878b' },
  5: { [MINT]: LILAC, [MUSTARD]: CORAL, [SEA]: AQUAPALE },
  6: { [CREAM]: ONYXPALE, [HONEY]: ONYX, '#d8a76c': ONYXPALE, '#b9824a': GOLD, [CERAMIC]: ONYXPALE, [AQUA]: '#ff8a3a', '#c9f6ee': '#ffd08a' },
};
const aged = (age: number, made: Partial<Craft>, more: Record<string, string> = {}): Change => (plain) => ({ ...made, trade: (b) => { volcanic(b, () => plain.trade(b), { ...AGED[age], ...more }); made.trade?.(b); } });

/** La lame géante d'obsidienne : un croissant à facettes, monté sur une hampe de bronze. */
const obsidianaxe = (b: Builder, h: number, r: number): void => {
  b.use(BRONZE, { glow: 1, vary: 0.02 }).lathe([[r * 0.17, 0], [r * 0.14, h * 0.5], [r * 0.15, h + r * 0.3], [r * 0.2, h + r * 0.33], [0, h + r * 0.42]], 8);
  const edge = Array.from({ length: 8 }, (_, k): Flat => { const a = lerp(-1.0, 1.0, k / 7); return [r * (0.25 + Math.cos(a) * 0.95), Math.sin(a) * r * 0.98]; });
  const line: Flat[] = [[-r * 0.5, -r * 0.2], [r * 0.2, -r * 0.24], ...edge, [r * 0.2, r * 0.24], [-r * 0.5, r * 0.2]];
  b.move(0, h, 0, () => {
    const ridge = (x: number, y: number, s: number): Vec3 => [clamp(x * 0.55 + r * 0.05, -r * 0.4, r * 0.72), y * 0.42, s * r * 0.17];
    for (const s of [1, -1]) {
      line.forEach((p, k) => {
        const q = line[(k + 1) % line.length];
        const quad: Vec3[] = [[p[0], p[1], 0], [q[0], q[1], 0], ridge(q[0], q[1], s), ridge(p[0], p[1], s)];
        facet(b, s > 0 ? quad : quad.reverse(), k > 1 && k < 9 ? 0.55 : 0.2);
      });
      const flatpart = line.map(([x, y]) => ridge(x, y, s));
      facet(b, s > 0 ? flatpart : flatpart.reverse(), 0);
    }
    // Le tranchant, taillé clair.
    b.use('#8f84b4', { glow: 1, vary: 0.05 }).tube(edge.map(([x, y]): Vec3 => [x, y, 0]), r * 0.028, 4);
    b.use(WHITE, { tint: 1, vary: 0.02 }).box(r * 0.5, r * 0.62, r * 0.46, { bevel: r * 0.08, middle: true });
    b.use(BRASS, { glow: 1, vary: 0 });
    for (const y of [-0.24, 0.24]) b.move(0, y * r, 0, () => b.box(r * 0.54, r * 0.09, r * 0.5, { bevel: 0, middle: true }));
  });
};
/** Un râtelier de lames noires : un cadre, des éclats d'obsidienne en rang. */
const bladerack = (b: Builder, w: number, y: number, n: number, frame: () => void): void => {
  frame();
  for (const s of [-1, 1]) b.tube([[(s * w) / 2, 0, 0], [(s * w) / 2, y + 0.03, 0]], 0.01, 5);
  for (const h of [y * 0.42, y]) b.tube([[-w / 2 - 0.02, h, 0], [w / 2 + 0.02, h, 0]], 0.008, 4);
  for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * w; shard(b, [x, y * 0.98, 0.012], [x + (k % 2 ? 0.006 : -0.006), y * 0.98 - 0.12 - (k % 3) * 0.02, 0.018], 0.02); }
};
/** La cheminée d'orgues : des colonnes inégales serrées autour de la braise. */
const organ = (b: Builder, r: number, y0: number, y1: number, n: number, each = 0.045, step = 0.09): void => {
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU + 0.2; column(b, Math.sin(a) * r, Math.cos(a) * r, y1 - (k % 3) * step - (Math.cos(a) > 0.3 ? step * 0.6 : 0), each * (0.92 + (k % 2) * 0.16), { from: y0, lean: 0.03, sides: [7, 5, 8][k % 3] }); }
};

/** Bronze : la taille d'obsidienne. Un mastaba bas, son étage sous la hache géante, les lames noires au râtelier. */
const knappers = (): Partial<Craft> => {
  const [w, d, cz, h] = [0.98, 0.36, -0.27, 0.52];
  return {
    seed: 7052,
    base: (b) => {
      cinders(b, 0.71, 1, 9);
      for (const [x, z, q, r] of [[0.58, -0.3, 0.72, 0.056], [0.64, -0.19, 0.48, 0.05], [0.49, -0.42, 0.5, 0.05]]) column(b, x, z, q, r);
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        mastaba(b, w, d, 0, h, 0.065, 4, 0.15, { sink: 0.3, skip: (x, y, s) => s === 0 && ((Math.abs(x + 0.315) < 0.085 && y < 0.34) || (x > 0.1 && x < 0.38 && y < 0.36)), on: (_, s, face) => { if (s !== 2) pour(b, face, s ? 4 : 9, 0.45, { skip: (u) => !s && ((u > 0.09 && u < 0.29) || (u > 0.55 && u < 0.92)) }); } });
        terrace(b, w, d, h);
        // Un étage à gauche, son collier au joueur.
        b.move(-0.17, 0, -0.02, () => {
          mastaba(b, 0.42, 0.24, h + 0.02, 0.86, 0.045, 3, 0.13, { on: (_, s, face) => frieze(b, face, 0.4, 0.86, s % 2 ? 4 : 7, 0.03, 0.2) });
          terrace(b, 0.42, 0.24, 0.86, { h: 0.04 });
        });
      });
      // La loge de taille, ouverte sur la braise, sous l'auvent.
      b.move(0.24, 0, cz + d / 2 + 0.036, () => { ember(b, trapeze(0.32, 0.36, 0.28), 0.018); surround(b, trapeze(0.32, 0.36, 0.28), 0.035, 0.034, () => b.use(mix(BASALT[2], EDGE, 0.25), { vary: 0.05 })); });
    },
    roof: (b) => {
      b.move(-0.17, 0.88, cz - 0.02, () => obsidianaxe(b, 0.43, 0.2));
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const [p, q] = [x * (w / 2 - 0.02), cz + z * (d / 2 - 0.02)]; b.use(BASALT[2], { vary: 0.05 }).tube([[p, h + 0.02, q], [p + x * 0.03, h + 0.12, q + z * 0.02]], [0.032, 0.015], 5); b.use(BRASS, { glow: 1 }).tube([[p + x * 0.028, h + 0.115, q + z * 0.018], [p + x * 0.045, h + 0.165, q + z * 0.03]], [0.017, 0.003], 5); }
      b.move(0.28, h + 0.02, cz + 0.02, () => bladerack(b, 0.3, 0.2, 6, () => b.use(BRONZE, { glow: 1, vary: 0.03 })));
    },
    decor: (b) => {
      // Le bloc à tailler, ses éclats, un panier de nucléus.
      heap(b, 0.44, 0.49, 0.085, 9, 0.034, [...OBSIDIAN, '#5d5278']);
      jar(b, -0.6, 0.0, 0.95, '#c8703f');
      for (const [x, z, a] of [[0.1, 0.6, 0.02], [0.16, 0.56, -0.02], [0.02, 0.56, 0.01]]) shard(b, [x, 0.02, z], [x + 0.03, 0.05, z + a * 3], 0.016);
    },
  };
};

/** Un marteau de guerre noir, cerclé de rouge : l'enseigne des maîtres. */
const blackhammer = (b: Builder, h: number, s: number, head = '#6b5d64', band: string = SCORIA[0], metal = BRASS): void => {
  b.use('#54434a', { glow: 1, vary: 0.02 }).lathe([[0.03 * s, 0], [0.025 * s, h], [0.032 * s, h + 0.13 * s], [0, h + 0.15 * s]], 8);
  team(b, 0);
  for (const f of [0.35, 0.6]) b.move(0, h * f, 0, () => b.lathe([[0.029 * s, 0], [0.036 * s, 0.004], [0.036 * s, 0.05 * s], [0.028 * s, 0.054 * s]], 8));
  b.move(0, h, 0, () => {
    b.use(head, { glow: 1, vary: 0.04 }).box(0.24 * s, 0.15 * s, 0.15 * s, { bevel: 0.02 * s, middle: true });
    for (const q of [-1, 1]) { b.use(band, { vary: 0.03 }).move(q * 0.12 * s, 0, 0, () => b.box(0.026 * s, 0.17 * s, 0.17 * s, { bevel: 0, middle: true })); b.use(mix(head, EDGE, 0.35), { glow: 1, vary: 0.03 }).move(q * 0.158 * s, 0, 0, () => b.box(0.05 * s, 0.185 * s, 0.185 * s, { bevel: 0.016 * s, middle: true })); }
    b.use(metal, { glow: 1, vary: 0 }).box(0.06 * s, 0.158 * s, 0.158 * s, { bevel: 0, middle: true });
  });
};

/** Médiéval : la maison des maîtres. Une salle basse de pierre noire, l'étage en encorbellement sur ses corbeaux, un toit à quatre pans de lave vernissée. */
const mastersHall = (): Partial<Craft> => {
  const [cx, cz, w, d, low, eave, peak] = [0.07, -0.19, 0.7, 0.4, 0.36, 0.67, 1.1];
  const [w2, d2, z2] = [0.78, 0.48, -0.17];
  return {
    seed: 7053,
    base: (b) => ward(b, 0.71, 1, { from: 0.5 }),
    walls: (b) => {
      b.move(cx, 0, cz, () => mastaba(b, w, d, 0, low, 0.012, 3, 0.15, { ...redjoint, sink: 0.3, skip: (x, y, s) => s === 0 && (Math.abs(x + 0.065) < 0.14 && y < 0.33), on: (_, s) => { if (s % 2) b.move(0, 0.12, 0.012, () => lancet(b, 0.085, 0.18)); } }));
      b.move(cx, 0, z2, () => {
        // Les corbeaux qui portent l'étage.
        walls(b, w2, d2, (len, s) => { const n = s % 2 ? 4 : 7; for (let k = 0; k < n; k++) b.use(BASALT[2], { vary: 0.06 }).move(((k + 0.5) / n - 0.5) * (len - 0.03), low - 0.045, -0.035, () => b.box(0.04, 0.07, 0.07, { bevel: 0 })); });
        b.use('#a5968f', { vary: 0.03 });
        loft(b, oblong(w2, d2, 0.01), [[-0.03, low + 0.01], [0.012, low + 0.014], [0.012, low + 0.04], [0, low + 0.044]], false);
        mastaba(b, w2, d2, low + 0.02, eave, 0.0001, 2, 0.17, { ...redjoint, on: (_, s) => { for (const x of s % 2 ? [-0.1, 0.1] : [-0.27, 0.0, 0.27]) b.move(x, low + 0.085, 0.006, () => lancet(b, 0.08, 0.17)); } });
      });
      for (const s of [-1, 1]) b.move(cx + s * 0.31, 0, cz + d / 2, () => buttress(b, 0.055, 0.31, 0.07));
    },
    roof: (b) => {
      b.move(cx, 0, z2, () => {
        const roof = pans(w2 + 0.17, 0.34, eave - 0.035, peak, 0.05, d2 + 0.17, 0.03);
        for (const s of roof) { tiles(b, s, { rows: 6, wide: 0.09, tip: 0.55, under: '#3a2a33', paint: ringed(b, GLAZE, [3, 4], [5]) }); b.use(SCORIA[1], { vary: 0.03 }).tube([0, 0.3, 0.65, 1].map((v) => over(s, 0, v, 0.014)), 0.019, 5); }
        coping(b, (f) => [-0.17 + f * 0.31, peak + 0.012, 0], 4, 0.032, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
        // Deux épis, le marteau géant sur le faîte, l'évent de la forge derrière.
        for (const s of [-1, 1]) b.use(BRASS, { glow: 1 }).move(s * 0.17, peak + 0.02, 0, () => b.lathe([[0.02, 0], [0.013, 0.03], [0.022, 0.045], [0, 0.11]], 6));
        b.move(0.02, peak - 0.02, 0, () => b.roll(-0.12, () => blackhammer(b, 0.39, 1.1)));
      });
      // Le tuyau de pierre de la forge, au pignon gauche.
      b.move(cx - 0.31, 0, z2 - 0.17, () => { mastaba(b, 0.13, 0.13, eave - 0.06, 1.1, 0.012, 4, 0.12, { ...redjoint }); terrace(b, 0.13, 0.13, 1.1, { lip: '#a5968f', floor: LAVA, h: 0.035, out: 0.018, skin: {} }); flames(b, 0, 1.11, 0, 0.55, 4); });
    },
    decor: (b) => {
      jar(b, 0.58, 0.1, 0.9, '#a9552f');
      column(b, -0.62, -0.1, 0.3, 0.046);
      column(b, -0.6, -0.22, 0.44, 0.05);
      b.move(cx - 0.3, 0.3, cz + d / 2 + 0.1, () => lantern(b, 0.9));
    },
  };
};

/** Une roue dentée, face à +z. */
const gear = (b: Builder, r: number, n: number, d: number, rim: () => void, hub: () => void): void => {
  rim();
  const pts = Array.from({ length: n * 4 }, (_, k): Flat => { const a = (k / (n * 4)) * TAU; const q = k % 4 < 2 ? r * 1.14 : r * 0.94; return [Math.cos(a) * q, Math.sin(a) * q]; });
  for (let k = 0; k < pts.length; k++) { const [p, q] = [pts[k], pts[(k + 1) % pts.length]]; const [i, j] = [[p[0] * 0.62, p[1] * 0.62], [q[0] * 0.62, q[1] * 0.62]].map(([x, y]): Flat => { const l = (Math.hypot(x, y) / (r * 0.68)) || 1; return [x / l, y / l]; }); b.face([[i[0], i[1], d / 2], [p[0], p[1], d / 2], [q[0], q[1], d / 2], [j[0], j[1], d / 2]]).face([[j[0], j[1], -d / 2], [q[0], q[1], -d / 2], [p[0], p[1], -d / 2], [i[0], i[1], -d / 2]]).face([[p[0], p[1], d / 2], [p[0], p[1], -d / 2], [q[0], q[1], -d / 2], [q[0], q[1], d / 2]]).face([[j[0], j[1], d / 2], [j[0], j[1], -d / 2], [i[0], i[1], -d / 2], [i[0], i[1], d / 2]]); }
  hub();
  for (let k = 0; k < 3; k++) b.roll((k * Math.PI) / 3, () => b.box(r * 1.4, r * 0.15, d * 0.7, { bevel: 0, middle: true }));
  b.pitch(Math.PI / 2, () => b.lathe([[0, -d * 0.8], [r * 0.24, -d * 0.8], [r * 0.24, d * 0.8], [0, d * 0.85]], 12));
};

/** Industriel : trois voûtes de cuivre côte à côte sur de la brique de lave, leurs grands demi-ronds de braise, la vapeur entre elles. */
const vaultedWorks = (): Partial<Craft> => {
  const [w, d, cz, top] = [1.0, 0.44, -0.18, 0.5];
  const PALE = '#b3a49c';
  const face = cz + d / 2;
  return {
    seed: 7054,
    base: (b) => yard(b, 0.71, 1, { from: 0.68 }),
    walls: (b) => {
      b.move(0, 0, cz, () => {
        lavabrick(b, w, d, 0, top, 0.2, 0.09);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(w, d, 0.01), [[0, top - 0.02], [0.02, top - 0.008], [0.02, top + 0.012], [0, top + 0.018]]);
      });
      b.move(-0.35, 0.29, face + 0.004, () => oriel(b, 0.13, 0.2));
      for (const s of [-1, 1]) b.move((s * w) / 2, 0.28, cz, () => b.turn((s * Math.PI) / 2, () => oriel(b, 0.13, 0.2)));
    },
    roof: (b) => {
      const r = w / 6;
      for (const k of [-1, 0, 1]) b.move((k * w) / 3, 0, cz, () => {
        b.turn(Math.PI / 2, () => {
          const roof = barrelroof(d + 0.1, w / 3 + 0.004, top + 0.015, 0.235);
          copperroof(b, roof, 4, 7, { ribs: 4 });
          if (k) saddle(b, roof, 0.32, 0.72, 5, 0.018, 0.12);
        });
        // Le demi-rond de verre, ses rayons.
        for (const s of [1, -1]) b.move(0, top + 0.015, s * (d / 2 + 0.036), () => b.turn(s > 0 ? 0 : Math.PI, () => {
          const fan = (q: number, y = 0): Flat[] => Array.from({ length: 11 }, (_, i): Flat => { const a = (i / 10) * Math.PI; return [Math.cos(a) * q, y + Math.sin(a) ** 0.8 * q * 1.36]; });
          b.use(PALE, { vary: 0.02 });
          plate(b, fan(r * 0.9), 0.014);
          b.use('#d8501f', { glow: 2, vary: 0 }).face(flat(fan(r * 0.76, 0.006), 0.017));
          b.use('#ffab4e', { glow: 2, vary: 0 }).face(flat(fan(r * 0.46, 0.006), 0.019));
          b.use(REDCOPPER, { glow: 1, vary: 0 });
          for (const a of [0.55, 1.05, 1.57, 2.09, 2.59]) b.tube([[Math.cos(a) * r * 0.1, 0.02, 0.022], [Math.cos(a) * r * 0.76, Math.sin(a) ** 0.8 * r * 1.03 + 0.006, 0.022]], 0.005, 3);
        }));
      });
      // Les tuyaux dans les deux noues, leurs soupapes ; la roue et le marteau de l'enseigne.
      for (const s of [-1, 1]) { pipe(b, [[s * r, top + 0.05, cz + d / 2 + 0.04], [s * r, top + 0.05, cz - 0.1], [s * r, top + 0.36, cz - 0.1]], 0.026, { flanges: [0.4, 1.7] }); b.move(s * r, top + 0.36, cz - 0.1, () => relief(b, 1.05)); }
      b.move(0, 1.0, cz + 0.13, () => { gear(b, 0.155, 11, 0.045, () => b.use(BRASS, { glow: 1, vary: 0.02 }), () => b.use(FLANGE, { glow: 1, vary: 0.02 })); });
      b.move(-0.09, 0.79, cz + 0.175, () => b.roll(-0.42, () => blackhammer(b, 0.3, 0.72, REDCOPPER, BRASS)));
      b.use(FLANGE, { glow: 1, vary: 0.02 }).move(0, 0.72, cz + 0.13, () => b.box(0.05, 0.16, 0.05, { bevel: 0 }));
    },
    decor: (b) => {
      lamppost(b, 0.12, 0.56, 0.3);
      b.move(0.62, 0, -0.12, () => wellhead(b, 0.72, 0.045, 1.2));
    },
  };
};

/** Atomique : l'usine sous une vague de coques, le verre teinté en façade, sa petite tour pastel. */
const waveworks = (): Partial<Craft> => {
  const [w, zb, zf, floor] = [0.92, -0.47, -0.04, 0.05];
  const n = 4;
  const crest = (u: number): number => { const t = (clamp(u, 0, 1) * n) % 1; return Math.sin((u >= 1 ? 1 : t) * Math.PI) ** 0.75; };
  const roof: Spot = (u, v) => { const x = (u - 0.5) * 1.06; const up = crest(u); return [x * lerp(1, 0.95, v), lerp(0.6 + up * 0.17 + Math.abs(x) * 0.05, 0.5 + up * 0.08, v), lerp(0.13 + up * 0.08, zb - 0.04, v)]; };
  return {
    seed: 7055,
    base: (b) => { terrazzo(b, 0.71, { wave: 1, bits: 30, lawn: 0.86 }); b.use(CREAM, { vary: 0.01 }).move(0, 0, (zb + zf) / 2, () => loft(b, oblong(w + 0.07, zf - zb + 0.09, 0.05, 3), [[0, -0.25], [0, floor - 0.012], [-0.012, floor]])); },
    walls: (b) => {
      b.move(0, 0, (zb + zf) / 2, () => {
        b.use(CRUST, { vary: 0.01 });
        loft(b, oblong(w - 0.02, zf - zb - 0.02, 0.02), [[0, floor], [0, 0.56]]);
        walls(b, w, zf - zb, (len, side) => {
          const m = side % 2 ? 4 : 9;
          for (let k = 0; k < m; k++) {
            const [x0, x1] = [(k / m - 0.5) * len, ((k + 1) / m - 0.5) * len];
            if (!(side === 0 && x0 < 0.05 && x1 > -0.2)) {
              b.use(k % 2 ? '#e8682a' : '#d8501f', { glow: 2, vary: 0 }).face(flat(box(x1 - x0, 0.13, (x0 + x1) / 2, floor + 0.01), -0.004));
              b.use(k % 2 ? TINTED : '#f0a860', { glow: 1, vary: 0.02 }).face(flat(box(x1 - x0, 0.36, (x0 + x1) / 2, floor + 0.14), -0.004));
            }
            b.use(CREAM, { vary: 0 });
            bar(b, [x0, floor, 0], [x0, 0.54, 0], 0.016, 0.03, [1, 0, 0]);
          }
        });
        b.move(0.27, 0.32, (zf - zb) / 2, () => eye(b, 0.1, { bars: true }));
      });
    },
    roof: (b) => {
      const nu = n * 6;
      shell(b, roof, nu, 4, 0.024, (i, j) => { const k = i % 6; return k === 2 || k === 3 ? team(b, 0) : k === 1 || k === 4 ? cream(b, 0) : b.use(mix(CRUST, EDGE, 0.12 + (j % 2) * 0.05), { vary: 0.01 }); }, () => b.use(CORAL, { vary: 0.01 }), () => b.use(CREAM, { vary: 0 }));
      // Sous chaque vague, un demi-rond de verre.
      for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * 1.02; b.use('#ffab4e', { glow: 2, vary: 0 }).move(x, 0.55, zf + 0.008, () => b.face(flat(Array.from({ length: 9 }, (_, i): Flat => { const a = (i / 8) * Math.PI; return [Math.cos(a) * 0.105, Math.sin(a) ** 0.8 * 0.135]; })))); }
      b.move(0.37, 0, -0.52, () => cooler(b, 0.11, 0.98, PEACH, { steam: 0.9, around: 16 }));
    },
    decor: (b) => { aloe(b, -0.24, 0.03, 0.13, 0.085); aloe(b, 0.6, 0.03, 0.0, 0.085); aloe(b, -0.6, 0.03, -0.14, 0.1, false); },
  };
};

/** Stellaire : la conque de céramique noire, cousue d'or, sur un cœur de lave ; deux cornes tiennent l'anneau du métier. */
const veinloom = (): Partial<Craft> => {
  const conch: Spot = (u, v) => { const [turn, open] = [(u - 0.5) * Math.PI * 0.97, lerp(1.86, 0.14, v)]; return [Math.sin(open) * Math.sin(turn) * 0.47, 0.055 + Math.sin(open) * Math.cos(turn) * 0.62, -0.06 - Math.cos(open) * 0.44]; };
  return {
    seed: 7056,
    base: (b) => {
      lacquer(b, 0.71, { flow: 0.87, wave: 1, rings: [[0.75, 0.84, 17]] });
      b.move(0, 0, -0.08, () => { onyx(b); b.lathe([[0.53, -0.2], [0.53, 0.042], [0.51, 0.057], [0.2, 0.059]], 28); gilt(b); b.lathe([[0.512, 0.055], [0.518, 0.062], [0.5, 0.066], [0.494, 0.058]], 28); });
      // Le cœur : un bassin de lave au milieu de l'établi, ses veines vers le bord.
      b.move(0, 0, 0.0, () => { gilt(b); b.lathe([[0.19, 0.056], [0.19, 0.078], [0.17, 0.082], [0.162, 0.064]], 20); b.use('#e8481a', { glow: 2, vary: 0 }).lathe([[0.165, 0.066], [0.09, 0.069]], 16); b.use('#ffab4e', { glow: 2, vary: 0 }).lathe([[0.095, 0.0695], [0, 0.072]], 14, { rough: 0.12 }); });
      for (const s of [-1, 1]) vein(b, [[s * 0.18, 0.064, 0.02], [s * 0.3, 0.064, 0.1], [s * 0.36, 0.064, 0.24], [s * 0.42, 0.05, 0.33]], 0.011, 5);
    },
    walls: () => undefined,
    roof: (b) => {
      shell(b, conch, 12, 8, 0.03, (i, j) => (j === 1 || j === 2 ? (i % 2 ? team(b, 0) : onyx(b, ONYXPALE)) : onyx(b, mix(ONYX, ONYXPALE, ((i + j) % 2) * 0.25))), () => b.use('#b8462a', { glow: 1, vary: 0.05 }), () => gilt(b));
      for (let i = 0; i < 12; i++) { const [p, q, m] = [conch(i / 12, 0), conch((i + 1) / 12, 0), conch((i + 0.5) / 12, -0.085)]; onyx(b, i % 2 ? ONYX : ONYXPALE); b.face([p, m, q]); b.use('#b8462a', { glow: 1, vary: 0 }).face([[q[0] * 0.985, q[1] - 0.012, q[2]], [m[0] * 0.985, m[1] - 0.012, m[2]], [p[0] * 0.985, p[1] - 0.012, p[2]]]); }
      kintsugi(b, conch, 5, 0.42, 0.98, 0.007, 0.05, 0.95);
      gilt(b);
      for (const v of [1 / 8, 3 / 8]) b.tube(Array.from({ length: 13 }, (_, i) => over(conch, i / 12, v, 0.004)), 0.008, 4);
      for (let k = 1; k < 8; k++) { const p = conch(k / 8, 0.05); b.use('#ffb04a', { glow: 3, vary: 0 }).move(p[0] * 0.93, p[1] * 0.93 - 0.012, p[2] - 0.01, () => b.ball(0.017, 0.022, 0.017, { detail: 0 })); }
      // Les deux cornes, une veine de lave le long du dos.
      for (const s of [-1, 1]) {
        const horn = Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8) * 1.42; return [s * (0.345 + 0.18 * Math.cos(a) ** 0.6 - 0.02 * (1 - k / 8)), 0.02 + Math.sin(a) * 0.99, k * 0.0075]; });
        onyx(b);
        b.tube(horn, [0.05, 0.047, 0.043, 0.039, 0.035, 0.031, 0.027, 0.023, 0.02], 8);
        vein(b, horn.map(([x, y, z], k): Vec3 => [x + s * 0.012, y, z + 0.042 - k * 0.003]), 0.007, 4);
        gilt(b);
        b.move(s * 0.36, 1.02, 0.06, () => b.ball(0.034, 0.038, 0.034, { detail: 1 }));
        b.move(s * 0.505, 0, 0, () => b.lathe([[0.075, -0.05], [0.072, 0.05], [0.05, 0.062]], 12));
      }
    },
    decor: (b) => { for (const [x, z, s] of [[-0.54, 0.31, 0.09], [0.55, 0.29, 0.08], [0.5, -0.4, 0.09]]) aloe(b, x, 0.03, z, s); },
  };
};

// ------------------------------------------------------------ fonderie

/** Pas de charbon ici : le tas noir devient du soufre. */
const BRIMSTONE: Record<string, string> = { '#33313a': '#e8c43f', '#25242b': '#cfa52e', '#45434d': '#f6e07a' };
/** Une veine de lave qui serpente sur une surface, entre deux lèvres sombres. */
const seep = (b: Builder, skin: Spot, line: readonly Flat[], r: number, lip = '#4a3a3f'): void => {
  b.use(lip, { vary: 0.05 }).tube(line.map(([u, v]) => over(skin, u, v, 0.004)), r * 1.8, 5);
  b.use(LAVA, { glow: 2, vary: 0.02 }).tube(line.map(([u, v]) => over(skin, u, v, r * 1.05)), r, 5);
};

/** Bronze : un petit volcan de blocs noirs, la lave qui suinte entre eux, un bouquet de colonnes pour cheminée. */
const coneFurnace = (): Partial<Craft> => {
  const [cx, cz] = [-0.11, -0.14];
  const r = (y: number): number => lerp(0.335, 0.165, clamp(y / 0.86, 0, 1) ** 0.85);
  return {
    seed: 7062,
    base: (b) => {
      cinders(b, 0.68, 1, 9);
      crack(b, [[-0.52, -0.12], [-0.46, -0.02], [-0.5, 0.08], [-0.44, 0.13]], 0.034, { y: 0.045 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        const skin = drum(r, 0, 0.86);
        b.use(JOINT, { vary: 0.01 }).lathe([0, 0.2, 0.45, 0.7, 0.86].map((y) => [y ? r(y) : r(0) + 0.04, y || -0.3] as const), 16);
        // Devant, la gueule : on lui laisse sa place.
        stones(b, skin, 7, 0.145, { closed: true, skip: (u, v) => v < 0.42 && away(u, 0) < 0.085 });
        frieze(b, skin, 0.56, 0.76, 14, 0.026, 0.1);
        b.use(BRASS, { glow: 1, vary: 0.02 });
        for (const v of [0.545, 0.77]) b.tube(Array.from({ length: 17 }, (_, k) => over(skin, k / 16, v, 0.022)), 0.012, 5);
        for (const [u, w] of [[0.13, 0.52], [0.86, 0.5], [0.32, 0.46], [0.6, 0.5]]) seep(b, skin, [[u, w], [u + 0.012, w * 0.75], [u - 0.012, w * 0.5], [u + 0.018, w * 0.25], [u, 0.03]], 0.012);
      });
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        b.use('#8a2412', { glow: 2, vary: 0 }).lathe([[0.16, 0.86], [0.1, 0.9]], 12);
        b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.11, 0.97], [0, 0.985]], 11, { rough: 0.1 });
        organ(b, 0.142, 0.78, 1.17, 9, 0.054, 0.075);
        flames(b, 0, 0.98, 0, 1.25, 7);
      });
      // La toile des fondeurs, sur trois hampes de bronze.
      const [p, q, s]: Vec3[] = [[0.28, 0.6, -0.36], [0.6, 0.56, -0.26], [0.44, 0.45, 0.0]];
      for (const [x, y, z] of [p, q, s]) b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[x, -0.05, z], [x, y + 0.03, z]], 0.012, 5);
      cloth(b, (u, v) => { const m = along(along(q, p, u), s, v * 0.98); return [m[0], m[1] - Math.sin(u * Math.PI) * 0.03 * (1 - v), m[2]]; }, 6, 4, (i) => (i % 2 ? cream(b, 0.006) : team(b, 0.006)), 0.006);
    },
    decor: (b) => {
      jar(b, 0.44, 0.44, 0.95, '#c8703f');
      column(b, 0.6, -0.08, 0.36, 0.046);
      b.move(cx, 0.36, cz + 0.33, () => b.pitch(-0.2, () => mask(b, 0.72)));
    },
  };
};

/** Médiéval : la forge-forteresse. Une hotte de pierre noire aux joints rouges, un donjon-cheminée crénelé, des toits de lave vernissée. */
const keepForge = (): Partial<Craft> => {
  const [cx, hz] = [0.08, -0.22];
  const top = 1.43;
  return {
    seed: 7063,
    base: (b) => ward(b, 0.67, 1, { from: 0.5 }),
    walls: (b) => {
      // La halle derrière.
      b.move(cx, 0, hz, () => {
        mastaba(b, 0.7, 0.34, 0, 0.41, 0.02, 3, 0.16, { ...redjoint, sink: 0.3, skip: (_, __, s) => s === 0, on: (_, s) => { if (s % 2) b.move(0, 0.14, 0.014, () => lancet(b, 0.085, 0.19)); } });
        for (const s of [-1, 1]) b.move(s * 0.325, 0, 0, () => b.turn((s * Math.PI) / 2, () => stepped(b, 0.36, 0.41, 0.84, 0.11, 4)));
      });
      // La hotte, en fruit, et son donjon.
      b.move(cx, 0, 0, () => {
        mastaba(b, 0.5, 0.36, 0, 0.38, 0.012, 3, 0.14, { ...redjoint, sink: 0.3, skip: (x, y, s) => s === 2 || (s === 0 && Math.abs(x) < 0.2 && y < 0.34) });
        b.move(0, 0, -0.055, () => mastaba(b, 0.25, 0.25, 0.4, 0.9, 0.12, 4, 0.13, { ...redjoint, skip: (_, y, s) => s === 2 && y < 0.7 }));
        b.move(0, 0, -0.055, () => {
          mastaba(b, 0.23, 0.23, 0.88, top, 0.006, 4, 0.12, { ...redjoint, on: (_, s) => b.move(0, 1.08, 0.008, () => { if (s < 2) lancet(b, 0.055, 0.15); }) });
          for (const s of [-1, 1]) for (const q of [-1, 1]) b.use(BASALT[2], { vary: 0.05 }).move(s * 0.12, 0.84, q * 0.12, () => b.box(0.05, 0.16, 0.05, { bevel: 0.006, taper: 0.7, taperZ: 0.7 }));
          b.use(BASALT[1], { vary: 0.03 });
          loft(b, oblong(0.23, 0.23, 0.01), [[0, top - 0.03], [0.042, top - 0.005], [0.042, top + 0.045], [0.02, top + 0.048], [-0.03, top + 0.02]], false);
          b.use('#8a2412', { glow: 2, vary: 0 }).face(oblong(0.2, 0.2, 0.01).map(([x, z]): Vec3 => [x, top + 0.02, z]));
          b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.08, top + 0.024], [0, top + 0.03]], 10, { rough: 0.12 });
          walls(b, 0.31, 0.31, (len) => merlons(b, len, top + 0.045, 3, 0.07, 0.036));
          flames(b, 0, top + 0.02, 0, 0.9, 6);
          b.move(0, 0.86, 0.16, () => b.pitch(-0.18, () => banner(b, 0.12, 0.3, '#54434a')));
        });
      });
      for (const s of [-1, 1]) b.move(cx + s * 0.225, 0, 0.18, () => buttress(b, 0.055, 0.36, 0.06));
    },
    roof: (b) => {
      b.move(cx, 0, hz, () => {
        const roof = slopes(0.62, 0.5, 0.39, 0.82, 0.03, 0.02);
        for (const s of roof) tiles(b, s, { rows: 5, wide: 0.09, tip: 0.55, under: '#3a2a33', paint: ringed(b, GLAZE, [2, 3], [4]) });
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 5, 0.03, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
      });
    },
    decor: (b) => {
      heap(b, 0.47, 0.35, 0.085, 9, 0.034, Object.values(BRIMSTONE));
      column(b, 0.62, -0.05, 0.3, 0.046);
      b.move(-0.06, 0, 0.53, () => { b.use(BASALT[0], { vary: 0.05 }).lathe([[0.05, 0], [0.056, 0.08], [0.046, 0.085], [0.042, 0.06]], 9, { smooth: false }); b.use(POOL[0], { glow: 1, vary: 0 }).lathe([[0.046, 0.066], [0, 0.067]], 9); });
    },
  };
};

/** Industriel : le convertisseur à vapeur. Une cuve de brique cerclée de cuivre, deux dômes à soupapes, les tuyaux qui l'enlacent. */
const steamFurnace = (): Partial<Craft> => {
  const [cx, cz, sw, sd, sh, deck] = [-0.04, -0.13, 0.5, 0.44, 0.33, 1.22];
  const PALE = '#b3a49c';
  const body: Flat[] = [[0.2, sh], [0.232, 0.44], [0.232, 0.56], [0.2, 0.76], [0.152, 1.06], [0.146, deck]];
  const at = (y: number): number => { const k = Math.max(1, body.findIndex((p) => p[1] >= y)); const [p, q] = [body[k - 1], body[k]]; return lerp(p[0], q[0], clamp((y - p[1]) / (q[1] - p[1]), 0, 1)); };
  return {
    seed: 7064,
    base: (b) => yard(b, 0.67, 1, { from: 0.6 }),
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        lavabrick(b, sw, sd, 0, sh, 0.2, 0.08);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(sw, sd, 0.015), [[0, sh - 0.03], [0.022, sh - 0.012], [0.022, sh + 0.012], [-0.02, sh + 0.02]]);
        for (const s of [-1, 1]) b.move((s * sw) / 2, 0.2, 0, () => b.turn((s * Math.PI) / 2, () => oriel(b, 0.12, 0.16)));
        // La cuve : brique et cercles de cuivre, sa ceinture au joueur.
        b.use(LAVABRICK, { vary: 0.02 }).lathe(body, 18);
        const skin = drum(at, sh, deck);
        for (let k = 0; k < 46; k++) { const [u, v] = [b.random(), 0.04 + b.random() * 0.9]; b.use(pick(b, BAKED), { vary: 0.05 }).face([over(skin, u, v, 0.004), over(skin, u + 0.036, v, 0.004), over(skin, u + 0.036, v + 0.03, 0.004), over(skin, u, v + 0.03, 0.004)]); }
        for (const y of [0.4, 0.585, 0.99]) b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[at(y) - 0.002, y], [at(y) + 0.016, y + 0.004], [at(y + 0.035) + 0.016, y + 0.032], [at(y + 0.035) - 0.002, y + 0.036]], 18);
        frieze(b, (u, v) => skin(u, lerp((0.7 - sh) / (deck - sh), (0.96 - sh) / (deck - sh), v)), 0.25, 1, 14, 0.012, 0.25);
        for (let k = 0; k < 5; k++) b.turn(-0.9 + k * 0.45, () => b.move(0, 0.5, at(0.5), () => eye(b, 0.03, { frame: BRASS, metal: 1, n: 10, deep: 0.014 })));
      });
      // Les deux dômes à vapeur, derrière : du cuivre, des rivets, une soupape chacun.
      for (const [x, z, h] of [[0.31, -0.4, 0.86], [0.5, -0.24, 0.68]]) b.move(x, 0, z, () => {
        b.use(LAVABRICK, { vary: 0.03 }).lathe([[0.108, -0.25], [0.105, 0.09], [0.09, 0.1]], 12);
        b.use(COPPERY[0], { glow: 1, vary: 0.02 }).lathe([[0.088, 0.09], [0.088, h - 0.08], [0.074, h - 0.03], [0.042, h], [0, h + 0.008]], 14);
        for (const f of [0.18, 0.52, 0.86]) b.use(BRASS, { glow: 1, vary: 0.02 }).lathe([[0.088, h * f], [0.097, h * f + 0.004], [0.097, h * f + 0.024], [0.088, h * f + 0.028]], 14);
        b.move(0, h, 0, () => relief(b, 1.15));
        b.move(0, h * 0.36, 0.088, () => gauge(b, 0.04, 0.6));
      });
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        // Le gueulard : la passerelle, la braise.
        b.use(FLANGE, { glow: 1, vary: 0.02 }).lathe([[0.145, deck - 0.05], [0.225, deck - 0.01], [0.225, deck + 0.012], [0.14, deck + 0.012]], 16);
        for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; b.use(FLANGE, { vary: 0.02 }).tube([[Math.sin(a) * 0.218, deck, Math.cos(a) * 0.218], [Math.sin(a) * 0.218, deck + 0.1, Math.cos(a) * 0.218]], 0.006, 3); }
        b.use(BRASS, { glow: 1, vary: 0 }).tube(Array.from({ length: 17 }, (_, k): Vec3 => [Math.sin((k / 16) * TAU) * 0.218, deck + 0.1, Math.cos((k / 16) * TAU) * 0.218]), 0.008, 4);
        b.use(WHITE, { tint: 1, vary: 0 }).lathe([[0.135, deck + 0.01], [0.13, deck + 0.17], [0.15, deck + 0.18], [0.15, deck + 0.205], [0.12, deck + 0.21], [0.11, deck + 0.17]], 16);
        b.use('#8a2412', { glow: 2, vary: 0 }).lathe([[0.114, deck + 0.18], [0.07, deck + 0.184]], 12);
        b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.075, deck + 0.185], [0, deck + 0.195]], 11, { rough: 0.12 });
      });
      // Les conduites : des dômes au ventre, et la grande boucle vers le gueulard.
      pipe(b, [[0.31, 0.62, -0.32], [0.31, 0.62, -0.18], [cx + 0.2, 0.52, cz]], 0.026, { flanges: [0.3, 1.5] });
      pipe(b, [[0.31, 0.72, -0.4], [0.2, 1.14, -0.4], [cx + 0.09, 1.14, cz - 0.05]], 0.03, { flanges: [0.12, 0.85, 1.4] });
      b.move(0.31, 0.62, -0.17, () => valve(b, 0.042));
    },
    decor: (b) => { lamppost(b, -0.27, 0.53, 0.3); },
  };
};

/** Atomique : un volcan de béton mince rayé au joueur, qui verse dans la marmite pastel ; deux petites tours refroidissent le tout. */
const craterFurnace = (): Partial<Craft> => {
  const [tx, tz] = [-0.25, -0.2];
  const cone = (v: number): Flat => { const t = clamp(v, 0, 1); return [lerp(0.35, 0.125, Math.sin(t * 1.571) ** 0.8), 0.05 + 1.05 * t ** 1.18]; };
  return {
    seed: 7065,
    base: (b) => terrazzo(b, 0.68, { wave: 1, bits: 28, lawn: 0.87 }),
    walls: (b) => {
      b.move(tx, 0, tz, () => {
        const skin: Spot = (u, v) => { const [r, y] = cone(v); return [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r]; };
        b.use(CREAM, { vary: 0.01 }).lathe([[0.385, -0.25], [0.385, 0.05], [0.37, 0.066], [0.34, 0.07]], 26);
        b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 }).lathe(Array.from({ length: 10 }, (_, k) => cone(k / 9)), 24);
        streaks(b, skin, 12, [0.3, 0.5, 0.4, 0.58]);
        craterlens(b, 0.135, 1.075, 9);
        for (const u of [0.02, 0.86, 0.72]) b.turn(u * TAU, () => { const [r, y] = cone(0.16); b.move(0, y, r - 0.012, () => b.pitch(-0.5, () => eye(b, 0.055))); });
      });
      b.move(0.17, 0, -0.42, () => cooler(b, 0.12, 0.84, LILAC, { steam: 0.9, around: 16 }));
      b.move(0.43, 0, -0.3, () => cooler(b, 0.095, 0.6, AQUAPALE, { steam: 0.85, around: 14 }));
    },
    roof: (b) => {
      // La goulotte de lave, du flanc du volcan à la marmite.
      const slide: Vec3[] = [[-0.1, 0.62, -0.13], [-0.02, 0.57, -0.06], [0.05, 0.5, 0.0], [0.08, 0.47, 0.03]];
      b.use(CREAM, { vary: 0.01 }).tube(slide, 0.034, 7);
      b.use(LAVA, { glow: 2, vary: 0 }).tube(slide.map(([x, y, z]): Vec3 => [x, y + 0.016, z]), 0.024, 6);
      b.use(CREAM, { vary: 0 }).tube([[-0.02, 0, -0.06], [-0.02, 0.55, -0.06]], [0.016, 0.012], 6);
    },
    decor: (b) => {
      aloe(b, -0.13, 0.03, 0.46, 0.085);
      aloe(b, 0.6, 0.03, -0.08, 0.085);
      b.use(CREAM, { vary: 0 }).tube([[0.31, 0, -0.14], [0.31, 0.74, -0.14]], [0.012, 0.007], 5);
      b.move(0.31, 0.78, -0.14, () => starburst(b, 0.095, 11));
    },
  };
};

/** Stellaire : un vase de céramique noire recousu d'or, l'écaille du joueur à l'épaule, quatre voiles ouvertes autour du petit soleil. */
const onyxForge = (): Partial<Craft> => {
  const [cx, cz] = [-0.05, -0.13];
  const line: Flat[] = [[0.315, 0.05], [0.318, 0.14], [0.295, 0.28], [0.235, 0.46], [0.175, 0.62], [0.145, 0.76], [0.148, 0.88]];
  const at = (y: number): number => { const k = Math.max(1, line.findIndex((p) => p[1] >= y)); const [p, q] = [line[k - 1], line[k] ?? line[line.length - 1]]; return lerp(p[0], q[0], clamp((y - p[1]) / (q[1] - p[1] || 1), 0, 1)); };
  return {
    seed: 7066,
    base: (b) => lacquer(b, 0.68, { flow: 0.86, wave: 1, rings: [[0.55, 0.69, 12], [0.7, 0.82, 16]] }),
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        onyx(b);
        b.lathe([[0.37, -0.2], [0.37, 0.045], [0.35, 0.06], [0.3, 0.062]], 26);
        gilt(b);
        b.lathe([[0.352, 0.057], [0.36, 0.065], [0.342, 0.07], [0.334, 0.06]], 26);
        onyx(b);
        b.lathe(line, 24);
        const skin = drum(at, 0.05, 0.88);
        kintsugi(b, skin, 9, 0.04, 0.5, 0.0075);
        frieze(b, skin, 0.5, 0.64, 13, 0.02, 0.07);
        frieze(b, (u, v) => skin(u + 0.5 / 13, v), 0.62, 0.74, 13, 0.016, 0.06);
        gilt(b);
        b.lathe([[at(0.665) + 0.004, 0.66], [at(0.68) + 0.022, 0.668], [at(0.69) + 0.02, 0.684], [at(0.7), 0.69]], 20);
        for (const u of [0.24, 0.76]) b.turn(u * TAU, () => b.move(0, 0.24, at(0.24) - 0.01, () => b.pitch(-0.2, () => eye(b, 0.055, { frame: GOLD, metal: 1 }))));
        // Le calice : la braise dans la corolle noire.
        onyx(b, ONYXPALE);
        b.lathe([[0.145, 0.87], [0.165, 0.9], [0.205, 0.97], [0.19, 0.975], [0.14, 0.92]], 18);
        gilt(b);
        b.lathe([[0.204, 0.964], [0.213, 0.972], [0.204, 0.982], [0.188, 0.975]], 18);
        b.use('#ff7a2a', { glow: 2, vary: 0 }).lathe([[0.165, 0.945], [0.08, 0.97], [0, 0.98]], 14);
      });
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => { for (let k = 0; k < 5; k++) { const a = ((k + 0.5) / 5) * TAU; heatsail(b, [Math.sin(a) * 0.185, 0.97, Math.cos(a) * 0.185], [Math.sin(a) * 0.4, k === 2 ? 1.36 : 1.26, Math.cos(a) * 0.4], 0.24, { lean: 0.4, mast: 0.009 }); } });
    },
    decor: (b) => { for (const [x, z, s] of [[-0.33, 0.47, 0.09], [0.25, 0.53, 0.08], [0.5, -0.32, 0.1]]) aloe(b, x, 0.03, z, s); },
  };
};

// --------------------------------------------------------------- tour

/** Bronze : un faisceau de colonnes cerclé de bronze, d'autres qui montent autour en spirale ; la baliste, et le brasero sur son toit de pierre. */
const columnWatch = (): Partial<Craft> => {
  const [deck, eave] = [1.42, 1.99];
  return {
    seed: 7082,
    base: (b) => {
      cinders(b, 0.405, 1, 7);
      crack(b, [[-0.3, 0.14], [-0.25, 0.22], [-0.17, 0.27], [-0.12, 0.34]], 0.024, { y: 0.045, rocks: false });
    },
    walls: (b) => {
      b.use('#8a2412', { glow: 3, vary: 0 }).lathe([[0.2, -0.2], [0.2, deck - 0.08]], 11);
      for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU; column(b, Math.sin(a) * 0.196, Math.cos(a) * 0.196, deck - 0.05, 0.064, { lean: 0 }); }
      // La spirale des colonnes cassées, de la porte jusqu'au dos.
      for (let k = 0; k < 11; k++) { const u = 0.135 + (k / 10) * 0.73; column(b, ...([Math.sin(u * TAU) * 0.29, Math.cos(u * TAU) * 0.29] as const), 0.24 + k * 0.088, 0.058, { lean: 0.02 }); }
      const ring = drum(() => 0.258, 0.9, 1.33);
      for (const v of [0.24, 0.98]) b.use(BRASS, { glow: 1, vary: 0.02 }).tube(Array.from({ length: 19 }, (_, k) => ring(k / 18, v)), 0.017, 5);
      pour(b, ring, 9, 0.42, { v: 0.97, u0: 0, u1: 1, bead: false, r: 0.012 });
      // Le porche trapu, sa braise, ses marches.
      b.move(0, 0, 0.235, () => mastaba(b, 0.27, 0.13, 0, 0.33, 0.03, 3, 0.1, { sink: 0.3, skip: (x, y, s) => s === 2 || (s === 0 && Math.abs(x) < 0.1 && y < 0.27) }));
      b.move(0, 0.05, 0.322, () => b.pitch(-0.09, () => { ember(b, trapeze(0.18, 0.22, 0.14), 0.004); surround(b, trapeze(0.18, 0.22, 0.14), 0.028, 0.024, () => b.use(mix(BASALT[2], EDGE, 0.25), { vary: 0.05 })); }));
      b.move(0, 0, 0.235, () => terrace(b, 0.27, 0.13, 0.33, { h: 0.03, out: 0.014 }));
      b.use('#a5968f', { vary: 0.05 }).move(0, -0.1, 0.385, () => b.box(0.24, 0.145, 0.09, { bevel: 0.01 }));
      // La plate-forme, ses lames debout, ses boucliers.
      b.use(BASALT[1], { vary: 0.03 });
      loft(b, oblong(0.56, 0.56, 0.02), [[-0.1, deck - 0.12], [0, deck - 0.05], [0, deck - 0.03]], false);
      terrace(b, 0.56, 0.56, deck - 0.03, { h: 0.045, floor: '#9c8578' });
      walls(b, 0.58, 0.58, (len, side) => {
        pour(b, batter(len, deck - 0.2, deck, 0), 5, 0.6, { v: 0.95, bead: false, r: 0.011 });
        for (let k = 0; k < 3; k++) if (side || k !== 1) b.move((k - 1) * 0.185, deck + 0.075, 0.004, () => (k === 1 ? bronzeShield(b, 0.08, 9) : roundShield(b, 0.08)));
        b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[-len / 2, deck + 0.13, 0], [len / 2, deck + 0.13, 0]], 0.012, 5);
      });
      for (const x of [-1, 1]) for (const z of [-1, 1]) column(b, x * 0.235, z * 0.235, eave + 0.02, 0.036, { from: deck - 0.02, lean: 0 });
    },
    roof: (b) => {
      // Un petit mastaba posé sur quatre colonnes, ses cornes, le feu au sommet.
      b.use('#4c4046', { vary: 0 }).face(oblong(0.6, 0.6, 0.01).map(([x, z]): Vec3 => [x, eave, z]).reverse());
      mastaba(b, 0.46, 0.46, eave, eave + 0.23, 0.07, 2, 0.13, { on: (_, __, face) => frieze(b, face, 0.36, 1, 7, 0.03, 0.24) });
      terrace(b, 0.46, 0.46, eave + 0.23, { h: 0.035 });
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        const at = (f: number, h: number): Vec3 => [x * (0.22 + f), eave + 0.24 + h, z * (0.22 + f)];
        b.use(BASALT[2], { vary: 0.05 }).tube([at(0, 0), at(0.012, 0.05), at(0.034, 0.095)], [0.03, 0.023, 0.015], 5);
        b.use(BRASS, { glow: 1, vary: 0.02 }).tube([at(0.032, 0.09), at(0.052, 0.135)], [0.017, 0.003], 5);
      }
      mastaba(b, 0.24, 0.24, eave + 0.24, eave + 0.36, 0.025, 1, 0.12);
      b.use(BRONZE, { glow: 1, vary: 0.02 }).move(0, eave + 0.35, 0, () => b.lathe([[0.06, 0], [0.05, 0.03], [0.11, 0.075], [0.17, 0.13], [0.178, 0.15], [0.155, 0.15], [0.12, 0.11]], 14));
      b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.145, eave + 0.475], [0, eave + 0.5]], 11, { rough: 0.12 });
      flames(b, 0, eave + 0.47, 0, 1.5, 7);
      flag(b, [-0.2, eave + 0.24, -0.2], 0.78, BRASS, 0.013, 0.32);
    },
    decor: (b) => {
      jar(b, 0.3, 0.28, 0.8, '#c8703f');
      shard(b, [-0.31, -0.02, 0.24], [-0.34, 0.13, 0.26], 0.026);
    },
  };
};

/** Médiéval : un donjon noir aux joints rouges, une longue meurtrière où monte la lave, quatre échauguettes et le feu de guet au milieu. */
const cragKeep = (): Partial<Craft> => {
  const [top, w, lean] = [1.66, 0.36, 0.075];
  const out = (y: number): number => lean * (1 - y / top);
  const tilt = -Math.atan(lean / top);
  return {
    seed: 7083,
    base: (b) => ward(b, 0.405, 1, { from: 0.6 }),
    walls: (b) => {
      mastaba(b, w, w, 0, top, lean, 11, 0.135, { ...redjoint, sink: 0.3, skip: (x, y, s) => s === 0 && ((Math.abs(x) < 0.1 && y < 0.36) || (Math.abs(x) < 0.055 && y > 0.52 && y < 1.24)), on: (_, s) => {
        if (s) for (const [x, y] of s === 2 ? [[0, 0.7], [0, 1.15]] : [[0, 0.95]]) b.move(x, y, out(y) + 0.014, () => b.pitch(tilt, () => lancet(b, 0.055, 0.17)));
        // Les contreforts pris dans le fruit des angles.
        for (const q of [-1, 1]) b.move(q * (w / 2 + 0.02), 0, 0.05, () => buttress(b, 0.065, s ? 0.62 : 0.5, 0.055));
      } });
      // Le cœur de lave, visible du bas de la colline.
      b.move(0, 0.54, w / 2 + out(0.54) + 0.002, () => b.pitch(tilt, () => {
        const slot = ogive(0.085, 0.7, 4);
        b.use('#b8381a', { glow: 2, vary: 0 }).face(flat(slot, 0.004));
        b.use('#ff7a2a', { glow: 2, vary: 0 }).face(flat(slot.map(([x, y]): Flat => [x * 0.8, y * 0.74]), 0.007));
        b.use('#ffc060', { glow: 2, vary: 0 }).face(flat(slot.map(([x, y]): Flat => [x * 0.5, y * 0.42]), 0.01));
        surround(b, slot, 0.045, 0.03, (k) => b.use(k % 2 ? '#a5968f' : '#8f8084', { vary: 0.05 }));
        for (const y of [0.18, 0.36, 0.53]) b.use('#3f3338', { vary: 0 }).face(flat(box(0.1, 0.012, 0, y), 0.02));
      }));
      b.move(0, 0.05, w / 2 + lean + 0.006, () => portcullis(b, 0.17, 0.26));
      b.use('#a5968f', { vary: 0.04 }).move(0, -0.2, w / 2 + 0.16, () => b.box(0.28, 0.245, 0.13, { bevel: 0.012 }));
      // Le chemin de ronde : corbeaux, joint rouge, merlons.
      const wide = 0.56;
      b.use(BASALT[1], { vary: 0.03 });
      loft(b, oblong(w, w, 0.01), [[0, top - 0.02], [(wide - w) / 2, top + 0.02], [(wide - w) / 2, top + 0.052], [(wide - w) / 2 - 0.05, top + 0.054]]);
      walls(b, w, w, (len) => { for (let k = 0; k < 4; k++) { b.use(BASALT[2], { vary: 0.06 }); b.move(((k + 0.5) / 4 - 0.5) * (len + 0.06), top - 0.13, 0, () => b.turn(-Math.PI / 2, () => b.slab([[0, 0], [0.035, 0.02], [0.06, 0.07], [0.09, 0.1], [0.09, 0.15], [0, 0.15]], 0.036))); } });
      b.use(SEAM, { glow: 3, vary: 0 });
      loft(b, oblong(wide - 0.02, wide - 0.02, 0.01), [[0, top + 0.05], [0, top + 0.13], [-0.045, top + 0.13], [-0.045, top + 0.05]], false);
      walls(b, wide - 0.02, wide - 0.02, (len, side) => {
        stones(b, (u, v) => [(u - 0.5) * len, top + 0.055 + v * 0.075, 0], 1, 0.13, { accent: 0, lit: 0.2, depth: 0.012 });
        b.move(0, 0, 0.012, () => merlons(b, len - 0.1, top + 0.128, 3, 0.085, 0.05));
        if (side !== 2) b.move(0, top + 0.18, 0.014, () => roundShield(b, 0.055));
      });
      for (const s of [-1, 1]) b.move(s * 0.13, top - 0.16, w / 2 + 0.045, () => banner(b, 0.085, 0.4, '#3f3338'));
    },
    roof: (b) => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.move(x * 0.26, 0, z * 0.26, () => bartizan(b, 0.07, top + 0.02, top + 0.33, top + 0.68));
      // La lanterne du guetteur : des colonnes, une flèche de tuiles vernissées.
      for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * TAU; column(b, Math.sin(a) * 0.15, Math.cos(a) * 0.15, top + 0.44, 0.024, { from: top + 0.04, lean: 0, sides: 5 }); }
      b.use(BASALT[1], { vary: 0.02 }).lathe([[0.15, top + 0.41], [0.19, top + 0.425], [0.19, top + 0.45], [0.1, top + 0.46]], 14);
      tiles(b, crown({ rx: 0.235, low: top + 0.43, high: 2.78, belly: -0.08 }), { rows: 7, wide: 0.076, tip: 0.55, closed: true, under: '#5a2418', paint: ringed(b, GLAZE, [1, 3], [2]) });
      b.use(BRASS, { glow: 1 }).move(0, 2.74, 0, () => b.lathe([[0.03, -0.03], [0.014, 0.02], [0.028, 0.045], [0.01, 0.07], [0, 0.08]], 8));
      flag(b, [0, 2.78, 0], 0.32, BRASS, 0.012, 0.32);
    },
    trade: (b) => firebasket(b, top + 0.05, 1.15),
    decor: (b) => {
      for (const s of [-1, 1]) b.move(s * 0.2, 0.36, w / 2 + 0.12, () => { b.use('#3f3338', { vary: 0 }).tube([[-s * 0.02, 0.08, -0.07], [0, 0.105, 0]], 0.007, 4); lantern(b, 1); });
      column(b, -0.33, 0.2, 0.2, 0.04);
    },
  };
};

/** Industriel : un fût de brique de lave cerclé de cuivre, la vapeur qui grimpe en spirale, deux cheminées à soupape, un dôme de chaudière. */
const steamBeacon = (): Partial<Craft> => {
  const [y1, deck, eave] = [1.62, 1.72, 2.17];
  const radius = (y: number): number => 0.28 - (y / y1) * 0.075;
  return {
    seed: 7084,
    base: (b) => yard(b, 0.405, 1, { from: 0.6 }),
    walls: (b) => {
      const PALE = '#b3a49c';
      b.use(LAVABRICK, { vary: 0.015 }).lathe([[radius(0.05), 0.05], [radius(y1), y1]], 18);
      const skin = drum(radius, 0.18, y1 - 0.05);
      for (let k = 0; k < 120; k++) { const [u, v] = [b.random(), Math.floor(b.random() * 40) / 40]; b.use(pick(b, BAKED), { vary: 0.05 }).face([over(skin, u, v, 0.004), over(skin, u + 0.045, v, 0.004), over(skin, u + 0.045, v + 0.02, 0.004), over(skin, u, v + 0.02, 0.004)]); }
      b.use(PALE, { vary: 0.02 }).lathe([[0.3, -0.3], [0.295, 0.02], [0.285, 0.15], [0.262, 0.17]], 16);
      stones(b, drum((y) => 0.297 - y * 0.05, 0, 0.15), 1, 0.13, { closed: true, accent: 0, lit: 0.4, skip: (u) => away(u, 0) < 0.08 });
      for (const y of [0.46, 0.84, 1.2]) b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[radius(y), y - 0.004], [radius(y) + 0.02, y], [radius(y) + 0.02, y + 0.03], [radius(y), y + 0.034]], 18);
      // Le collier du joueur, entre deux cercles.
      b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[radius(1.52), 1.5], [radius(1.52) + 0.02, 1.505], [radius(1.52) + 0.02, 1.535], [radius(1.52), 1.54]], 18);
      frieze(b, drum(radius, 1.24, 1.5), 0.12, 1, 12, 0.012, 0.22);
      for (const [a, y] of [[-0.55, 0.6], [2.4, 0.56], [0.5, 0.96], [3.6, 0.96]]) b.turn(a, () => b.move(0, y + 0.075, radius(y) + 0.004, () => b.pitch(-0.045, () => oriel(b, 0.075, 0.15))));
      b.move(0, 0.63, radius(0.63) + 0.004, () => gauge(b, 0.062, 0.62));
      b.move(0, 0.05, 0.284, () => { doorglow(b, 0.142, 0.1); roundDoor(b, 0.108, { frame: PALE, sill: PALE, metal: BRASS, step: 0.11 }); });
      // La vapeur grimpe : du pied, un tour et demi, jusqu'à la chaudière.
      const climb = Array.from({ length: 17 }, (_, k): Vec3 => { const y = lerp(0.16, 1.44, k / 16); const a = 0.8 + (k / 16) * TAU * 1.35; const q = radius(y) + 0.036; return [Math.sin(a) * q, y, Math.cos(a) * q]; });
      b.use(COPPERY[2], { glow: 1, vary: 0.03 }).tube(climb, 0.024, 6);
      for (const k of [3, 6, 9, 12]) upright(b, climb[k], climb[k + 1], () => b.use(FLANGE, { vary: 0.03 }).lathe([[0.024, 0.02], [0.038, 0.022], [0.038, 0.044], [0.024, 0.046]], 7));
      // Les deux cheminées de vapeur, hors du balcon.
      for (const [x, z, h] of [[-0.29, -0.26, 2.42], [0.3, -0.24, 2.0]]) b.move(x, 0, z, () => {
        b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[0.042, -0.2], [0.042, h]], 9);
        for (const f of [0.02, 0.26, 0.5, 0.74, 0.97]) b.use(FLANGE, { vary: 0.03 }).lathe([[0.042, h * f], [0.058, h * f + 0.004], [0.058, h * f + 0.028], [0.042, h * f + 0.032]], 9);
        b.move(0, h, 0, () => relief(b, 1.15));
        pipe(b, [[0, 1.0, 0], [-x * 0.5, 1.0, -z * 0.5]], 0.02, { flanges: [0.5] });
      });
      // La galerie : consoles, plancher de fonte, garde-corps de laiton.
      b.use(FLANGE, { vary: 0.02 });
      for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.tube([[0, y1 - 0.13, 0.2], [0, y1 - 0.02, 0.24], [0, deck - 0.02, 0.34]], 0.012, 5));
      b.lathe([[0.2, y1 - 0.01], [0.215, y1], [0.215, deck - 0.03], [0.36, deck - 0.02], [0.37, deck], [0.355, deck + 0.012], [0, deck + 0.014]], 16);
      const at = (k: number, y: number): Vec3 => [Math.sin((k * TAU) / 16) * 0.348, y, Math.cos((k * TAU) / 16) * 0.348];
      b.use(BRASS, { glow: 1, vary: 0.02 }).tube(Array.from({ length: 17 }, (_, k) => at(k, deck + 0.17)), 0.011, 4);
      b.use(FLANGE, { vary: 0.02 }).tube(Array.from({ length: 17 }, (_, k) => at(k, deck + 0.09)), 0.006, 3);
      for (let k = 0; k < 16; k++) b.tube([at(k, deck), at(k, deck + 0.17)], 0.008, 4);
      for (let k = 1; k < 8; k++) if (k !== 4) b.turn((k * TAU) / 8, () => b.move(0, deck + 0.09, 0.352, () => b.size(0.8, 0.8, 0.8, () => valve(b, 0.075))));
    },
    roof: (b) => {
      // Le dôme : des tôles de cuivre rivetées sur huit poteaux, le collier, la grande soupape.
      for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.use(FLANGE, { vary: 0.02 }).tube([[0, deck, 0.262], [0, eave, 0.262]], 0.013, 5));
      const line: Flat[] = [[0.335, eave + 0.01], [0.34, eave + 0.07], [0.32, eave + 0.16], [0.27, eave + 0.26], [0.18, eave + 0.34], [0.07, eave + 0.375]];
      const dome: Spot = (u, v) => { const t = clamp(v, 0, 1) * (line.length - 1); const k = Math.min(line.length - 2, Math.floor(t)); const [p, q] = [line[k], line[k + 1]]; const r = lerp(p[0], q[0], t - k); return [Math.sin(u * TAU) * r, lerp(p[1], q[1], t - k), Math.cos(u * TAU) * r]; };
      b.use('#4a3034', { vary: 0 }).lathe([[0.2, eave + 0.0], [0.33, eave - 0.005]], 16);
      for (let i = 0; i < 16; i++) for (let j = 0; j < 5; j++) { if (j === 1 || j === 2) b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.02 }); else b.use(COPPERY[(i * 2 + j) % 3], { glow: 1, vary: 0.04 }); b.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => dome(p / 16, q / 5))); }
      b.use(BRASS, { glow: 1, vary: 0.02 }).lathe([[0.33, eave - 0.012], [0.356, eave - 0.004], [0.356, eave + 0.022], [0.336, eave + 0.03]], 18);
      for (let k = 0; k < 8; k++) b.use('#dc8258', { glow: 1, vary: 0 }).tube([0.6, 0.8, 1].map((v) => over(dome, (k + 0.5) / 8, v, 0.004)), 0.008, 4);
      b.use(FLANGE, { vary: 0.02 }).lathe([[0.085, eave + 0.36], [0.085, eave + 0.4], [0.06, eave + 0.405]], 12);
      b.move(0, eave + 0.4, 0, () => relief(b, 1.5));
      flag(b, [0, eave + 0.49, 0], 0.38, BRASS, 0.011, 0.32);
    },
    decor: (b) => lamppost(b, 0.3, 0.26, 0.26),
  };
};

/** Atomique : une tour de refroidissement devenue vigie, rayée au joueur, sa cabine de verre ambré, deux petites sœurs pastel au pied. */
const craterRadar = (): Partial<Craft> => {
  const line: Flat[] = [[0.315, 0.05], [0.262, 0.2], [0.205, 0.44], [0.165, 0.72], [0.148, 1.0], [0.155, 1.25], [0.19, 1.46]];
  const skin: Spot = (u, v) => { const t = clamp(v, 0, 1) * (line.length - 1); const k = Math.min(line.length - 2, Math.floor(t)); const [p, q] = [line[k], line[k + 1]]; const r = lerp(p[0], q[0], t - k); return [Math.sin(u * TAU) * r, lerp(p[1], q[1], t - k), Math.cos(u * TAU) * r]; };
  return {
    seed: 7085,
    base: (b) => terrazzo(b, 0.405, { wave: 2, bits: 12, lawn: 0.9 }),
    walls: (b) => {
      b.use(CREAM, { vary: 0.01 }).lathe([[0.335, -0.2], [0.335, 0.045], [0.32, 0.06], [0.3, 0.062]], 24);
      b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 }).lathe(line, 22);
      streaks(b, skin, 10, [0.42, 0.62, 0.5, 0.7], 0.99);
      // Trois coulées de braise montent du sol, entre les raies.
      for (const u of [0.2, 0.42, 0.62, 0.8]) seep(b, skin, [[u, 0.02], [u + 0.02, 0.12], [u - 0.012, 0.22], [u + 0.01, 0.34]], 0.011, CREAM);
      for (const u of [0.13, 0.87]) b.turn(u * TAU, () => { const p = skin(0, 0.2); b.move(0, p[1], p[2] - 0.004, () => b.pitch(-0.22, () => eye(b, 0.042))); });
      b.move(0, 0.055, 0.262, () => { doorglow(b, 0.142, 0.095); roundDoor(b, 0.105, { frame: CREAM, sill: CREAM, deep: 0.05, leaf: () => porthole(b, 0.105, () => b.use(CREAM, { vary: 0 })) }); });
      // La cabine : un ventre de corail, une couronne de verre fumé, la casquette.
      b.use(CREAM, { vary: 0 }).lathe([[0.18, 1.44], [0.215, 1.455], [0.215, 1.475], [0.18, 1.48]], 22);
      b.use(CORAL, { vary: 0.01 }).lathe([[0.19, 1.475], [0.3, 1.53], [0.375, 1.575]], 24);
      b.use(CREAM, { vary: 0 }).lathe([[0.37, 1.57], [0.392, 1.58], [0.392, 1.61], [0.37, 1.62], [0.315, 1.625]], 24);
      const n = 16;
      const pane = (k: number, y: number): Vec3 => { const a = (k / n) * TAU; const r = lerp(0.31, 0.36, (y - 1.62) / 0.19); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      for (let k = 0; k < n; k++) {
        b.use(k % 5 === 1 ? '#ffb04a' : k % 2 ? '#f07a34' : '#d8602c', { glow: 2, vary: 0.02 }).face([pane(k, 1.62), pane(k + 1, 1.62), pane(k + 1, 1.81), pane(k, 1.81)]);
        b.use(CREAM, { vary: 0 }).tube([pane(k, 1.615), pane(k, 1.815)], 0.009, 4);
        if (k % 2) b.move(...along(pane(k, 1.6), pane(k + 1, 1.6), 0.5), () => b.use(k % 4 === 1 ? LILAC : AQUAPALE, { vary: 0 }).ball(0.018, 0.018, 0.018, { detail: 0 }));
      }
      b.use(CREAM, { vary: 0 }).lathe([[0.33, 1.8], [0.405, 1.812], [0.415, 1.83], [0.4, 1.848], [0.16, 1.9], [0, 1.905]], 26);
      frieze(b, (u, v) => { const r = lerp(0.4, 0.16, v); return [Math.sin(u * TAU) * r, lerp(1.848, 1.9, v), Math.cos(u * TAU) * r]; }, 0.24, 0.98, 18, 0.008, 0.2);
      b.move(0.31, 0, -0.17, () => cooler(b, 0.085, 0.66, LILAC, { steam: 0.9, around: 12, band: false }));
      b.move(-0.31, 0, -0.13, () => cooler(b, 0.07, 0.44, AQUAPALE, { steam: 0.9, around: 11, band: false }));
    },
    roof: (b) => {
      b.use(CREAM, { vary: 0 }).tube([[-0.16, 1.86, -0.24], [-0.16, 2.5, -0.24]], [0.014, 0.009], 5);
      flag(b, [-0.16, 2.48, -0.24], 0.4, CHROME, 0.009, 0.32);
      b.move(-0.16, 2.96, -0.24, () => starburst(b, 0.085, 12));
    },
    decor: (b) => { aloe(b, 0.22, 0.04, 0.29, 0.075); aloe(b, -0.24, 0.04, 0.27, 0.065); },
  };
};

/** Stellaire : cinq tambours de céramique noire flottent l'un sur l'autre autour d'un fil de lave ; en haut, les voiles s'ouvrent sur la perle. */
const floatingDrums = (): Partial<Craft> => ({
  seed: 7086,
  base: (b) => lacquer(b, 0.405, { rings: [[0.6, 0.76, 9]], flow: 0.86, wave: 2 }),
  walls: (b) => {
    onyx(b);
    b.lathe([[0.31, -0.2], [0.31, 0.045], [0.295, 0.06], [0.1, 0.062]], 24);
    gilt(b);
    b.lathe([[0.296, 0.056], [0.302, 0.064], [0.286, 0.069], [0.28, 0.059]], 24);
    b.use('#ff6a26', { glow: 2, vary: 0 }).lathe([[0.13, 0.06], [0.1, 0.5], [0.082, 1.0], [0.066, 1.5], [0.06, 1.98]], 11);
    const parts: ReadonlyArray<readonly [number, number, number, number, number]> = [[0.075, 0.5, 0.262, 0.215, 0], [0.575, 0.9, 0.2, 0.168, 1], [0.975, 1.27, 0.156, 0.134, 0], [1.345, 1.58, 0.128, 0.118, 1], [1.655, 1.86, 0.112, 0.15, 0]];
    parts.forEach(([y0, y1, r0, r1, own], q) => {
      const swell = 0.006 + 0.01 * (y1 - y0);
      const at = (y: number): number => { const t = clamp((y - y0) / (y1 - y0), 0, 1); return lerp(r0, r1, t) + swell * Math.sin(t * Math.PI); };
      onyx(b, q % 2 ? mix(ONYX, ONYXPALE, 0.5) : ONYX);
      b.lathe([[r0 * 0.5, y0 + 0.012], [r0 - 0.012, y0], [r0, y0 + 0.012], [at((y0 + y1) / 2), (y0 + y1) / 2], [r1, y1 - 0.012], [r1 - 0.012, y1], [r1 * 0.5, y1 - 0.012]], 18);
      gilt(b);
      for (const [r, y] of [[r0, y0 + 0.012], [r1, y1 - 0.024]]) b.lathe([[r - 0.002, y - 0.004], [r + 0.01, y], [r + 0.01, y + 0.012], [r - 0.002, y + 0.016]], 18);
      const skin = drum(at, y0, y1);
      if (own) frieze(b, skin, 0.2, 0.9, 9, 0.008, 0.16);
      else kintsugi(b, skin, q ? 5 : 7, 0.06, 0.9, 0.006, q ? 0 : 0.12, q ? 1 : 0.88);
    });
    // Le fil de lave déborde un peu entre deux tambours.
    for (const [y, r] of [[0.537, 0.13], [0.937, 0.11], [1.307, 0.092], [1.617, 0.08]]) b.use('#ffb04a', { glow: 2, vary: 0 }).lathe([[r * 0.8, y - 0.022], [r, y], [r * 0.8, y + 0.022]], 11);
    b.move(0, 0.062, 0.232, () => { doorglow(b, 0.14, 0.095); roundDoor(b, 0.105, { frame: ONYX, sill: GOLD, deep: 0.055, leaf: () => porthole(b, 0.105, () => gilt(b)) }); });
  },
  roof: (b) => {
    // La corolle, la perle de braise, l'anneau.
    onyx(b, ONYXPALE);
    b.lathe([[0.06, 1.9], [0.12, 1.94], [0.17, 2.0], [0.155, 2.004], [0.09, 1.97]], 16);
    gilt(b);
    b.lathe([[0.168, 1.994], [0.177, 2.001], [0.168, 2.01], [0.154, 2.004]], 16);
    b.use('#ff8a3a', { glow: 2, vary: 0 }).move(0, 2.2, 0, () => b.ball(0.12, 0.13, 0.12, { detail: 2 }));
    gilt(b);
    b.move(0, 2.2, 0, () => { b.lathe([[0.122, -0.012], [0.133, 0], [0.122, 0.012]], 18); b.move(0, 0.12, 0, () => b.lathe([[0.05, 0], [0.03, 0.02], [0.01, 0.06], [0.006, 0.12]], 8)); });
    for (let k = 0; k < 5; k++) { const a = ((k + 0.5) / 5) * TAU; heatsail(b, [Math.sin(a) * 0.13, 1.99, Math.cos(a) * 0.13], [Math.sin(a) * 0.36, k === 2 ? 2.62 : 2.52, Math.cos(a) * 0.36], 0.24, { lean: 0.35, mast: 0.009 }); }
    flag(b, [0, 2.36, 0], 0.58, GOLD, 0.009, 0.3);
  },
  decor: (b) => { for (const [x, z, s] of [[-0.25, 0.27, 0.07], [0.3, 0.2, 0.065], [0.18, -0.3, 0.07]]) aloe(b, x, 0.035, z, s); },
});

// --------------------------------------------------------------- camp

/** Le cuir sombre des tentes du volcan. */
const HIDE = ['#5e4a55', '#6f5866'] as const;
/** La tente est au fond à gauche, comme dans la prairie : la cible garde sa place à droite. */
const [TX, TZ] = [-0.15, -0.19];
const about = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
const striped = (b: Builder, sway = 0) => (i: number): void => (i % 2 ? cream(b, sway) : team(b, sway));

/** Bronze : une tente de cuir noir tendue entre dix colonnes de basalte, au-dessus d'un muret de blocs et de sa braise. */
const columnTent = (): Partial<Craft> => {
  const tent = canvas(0.5, 0.44, 1.18, 10, 0.2, 0.09);
  return {
    seed: 7092,
    base: (b) => {
      cinders(b, 0.71, 1.4, 9);
      crack(b, [[0.08, 0.36], [0.15, 0.42], [0.21, 0.4], [0.27, 0.45]], 0.026, { y: 0.045 });
    },
    walls: (b) => {
      b.move(TX, 0, TZ, () => {
        b.use(JOINT, { vary: 0.01 }).lathe([[0.4, -0.3], [0.375, 0.05], [0.35, 0.44]], 16);
        stones(b, drum((y) => 0.378 - y * 0.075, 0, 0.42), 3, 0.15, { closed: true, skip: (u) => away(u, 0) < 0.05 });
        // Les colonnes qui portent la toile ; derrière, un bouquet plus haut.
        for (let k = 1; k < 10; k++) column(b, Math.sin((k / 10) * TAU) * 0.5, Math.cos((k / 10) * TAU) * 0.5, 0.47, 0.044, { lean: 0 });
        for (const [u, r, h] of [[0.43, 0.54, 0.98], [0.51, 0.52, 0.78], [0.37, 0.54, 0.66]]) column(b, Math.sin(u * TAU) * r, Math.cos(u * TAU) * r, h, 0.055, { lean: 0.02 });
        // L'entrée : deux fûts, un linteau d'où le bronze a coulé, la braise, le masque.
        b.move(0, 0, 0.39, () => {
          b.use(BASALT[1], { vary: 0.03 }).move(0, 0, -0.05, () => plate(b, box(0.3, 0.43), 0.05));
          b.move(0, 0.035, 0.002, () => ember(b, trapeze(0.21, 0.3, 0.18), 0.002));
          for (const s of [-1, 1]) column(b, s * 0.15, 0.03, 0.42, 0.048, { lean: 0 });
          b.use(BASALT[2], { vary: 0.04 }).move(0, 0.36, 0.03, () => b.box(0.4, 0.075, 0.1, { bevel: 0.012 }));
          pour(b, (u, v) => [(u - 0.5) * 0.38, 0.2 + v * 0.23, 0.082], 6, 0.6, { v: 0.98, r: 0.011 });
          b.use('#a5968f', { vary: 0.05 }).move(0, -0.1, 0.1, () => b.box(0.24, 0.135, 0.09, { bevel: 0.01 }));
        });
        b.move(0, 0.545, 0.455, () => b.pitch(-0.25, () => mask(b, 0.8)));
      });
    },
    roof: (b) => {
      b.move(TX, 0, TZ, () => {
        cloth(b, tent, 20, 5, (i, j) => (j === 2 || j === 1 ? ((i >> 1) % 2 ? cream(b, 0) : team(b, 0)) : b.use(HIDE[(i >> 1) % 2], { vary: 0.03 })));
        teeth(b, tent, 20, 0.07, (i) => b.use(i % 2 ? HIDE[1] : BRASS, { glow: i % 2 ? 0 : 1, vary: 0.02 }));
        // Des œillets de bronze à la tête des colonnes, des coutures le long des arêtes.
        for (let k = 0; k < 10; k++) {
          b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([0, 0.35, 0.7, 0.97].map((v) => over(tent, k / 10, v, 0.006)), [0.012, 0.009, 0.009, 0.012], 4);
          if (k) b.move(...tent(k / 10, 0), () => b.lathe([[0.03, 0], [0.03, 0.03], [0, 0.04]], 6));
        }
        // La couronne de verre noir autour du mât.
        b.use(BRASS, { glow: 1, vary: 0.02 }).move(0, 1.12, 0, () => b.lathe([[0.05, -0.02], [0.066, 0], [0.066, 0.03], [0.04, 0.045]], 10));
        for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; shard(b, [Math.sin(a) * 0.045, 1.13, Math.cos(a) * 0.045], [Math.sin(a) * 0.115, 1.32 + (k % 2) * 0.04, Math.cos(a) * 0.115], 0.024); }
        flag(b, [0, 1.12, 0], 0.54, BRASS, 0.013, 0.34);
      });
    },
    decor: (b) => {
      // Les flèches d'obsidienne contre le muret, un pot de braise.
      b.move(0.17, 0, 0.12, () => { jar(b, 0, 0, 0.95, '#c8703f'); for (let k = 0; k < 5; k++) { const a = k * 1.3; b.use(BONE, { vary: 0.03 }).tube([[Math.sin(a) * 0.012, 0.05, Math.cos(a) * 0.012], [Math.sin(a) * 0.04, 0.27, Math.cos(a) * 0.04]], 0.005, 3); shard(b, [Math.sin(a) * 0.04, 0.265, Math.cos(a) * 0.04], [Math.sin(a) * 0.048, 0.33, Math.cos(a) * 0.048], 0.012); } });
      column(b, -0.62, 0.02, 0.26, 0.046);
    },
  };
};

/** Médiéval : une tour basse aux joints rouges, épaulée de contreforts ; sur sa terrasse crénelée, le pavillon des éclaireurs. */
const ramparttent = (): Partial<Craft> => {
  const r = (y: number): number => 0.42 - y * 0.1;
  const tent = canvas(0.345, 0.88, 1.66, 10, 0.24, 0.05);
  return {
    seed: 7093,
    base: (b) => ward(b, 0.71, 1.4, { from: 0.58 }),
    walls: (b) => {
      b.move(TX, 0, TZ, () => {
        b.use(SEAM, { glow: 3, vary: 0 }).lathe([[r(0) + 0.02, -0.3], [r(0), 0], [r(0.6), 0.6]], 18);
        stones(b, drum(r, 0, 0.59), 4, 0.15, { ...redjoint, closed: true, skip: (u, v) => away(u, 0) < 0.06 && v < 0.6 });
        for (const u of [0.15, 0.32, 0.5, 0.68, 0.85]) about(b, u, 0.385, 0, () => buttress(b, 0.085, 0.42, 0.085));
        for (const u of [0.235, 0.41, 0.59, 0.765]) about(b, u, r(0.3) + 0.012, 0.24, () => b.pitch(-0.1, () => lancet(b, 0.06, 0.19)));
        // La terrasse et ses merlons.
        b.use(BASALT[1], { vary: 0.03 }).lathe([[0.355, 0.57], [0.41, 0.61], [0.41, 0.655], [0.37, 0.66], [0, 0.662]], 18);
        for (let k = 0; k < 11; k++) about(b, (k + 0.5) / 11, 0.385, 0.65, () => { b.use(pick(b, BASALT), { vary: 0.05 }).box(0.115, 0.085, 0.045, { bevel: 0 }); b.use('#b3a49c', { vary: 0.04 }).move(0, 0.085, 0, () => b.box(0.13, 0.014, 0.058, { bevel: 0 })); });
        // La porte : la herse, ses marches, deux lanternes.
        b.move(0, 0.05, 0.425, () => portcullis(b, 0.2, 0.31));
        b.use('#a5968f', { vary: 0.04 }).move(0, -0.2, 0.53, () => b.box(0.32, 0.245, 0.12, { bevel: 0.012 }));
        for (const s of [-1, 1]) about(b, s * 0.075, 0.45, 0.33, () => { b.use('#3f3338', { vary: 0 }).tube([[0, 0.09, -0.07], [0, 0.105, 0]], 0.007, 4); lantern(b, 1.05); });
      });
    },
    roof: (b) => {
      b.move(TX, 0, TZ, () => {
        // Le pavillon : des lés prune, le collier au joueur, une lueur dans la fente.
        cloth(b, (u, v) => { const q = 0.285 + 0.012 * Math.sin(u * 10 * TAU); return [Math.sin((u * 0.92 + 0.04) * TAU) * q, 0.66 + v * 0.24, Math.cos((u * 0.92 + 0.04) * TAU) * q]; }, 18, 1, (i) => b.use(i % 2 ? GLAZE[1] : HIDE[0], { vary: 0.02 }));
        b.use('#ff8a3a', { glow: 2, vary: 0 }).lathe([[0.2, 0.67], [0.2, 0.88]], 9);
        cloth(b, tent, 20, 5, (i, j) => (j === 1 || j === 2 ? ((i >> 1) % 2 ? cream(b, 0) : team(b, 0)) : b.use(GLAZE[(i >> 1) % 2], { vary: 0.03 })));
        teeth(b, tent, 20, 0.07, striped(b));
        for (let k = 0; k < 10; k++) b.use(BRASS, { glow: 1, vary: 0.02 }).tube([0, 0.4, 0.97].map((v) => over(tent, k / 10, v, 0.004)), 0.006, 3);
        b.use(BRASS, { glow: 1 }).move(0, 1.62, 0, () => b.lathe([[0.034, -0.03], [0.016, 0.03], [0.032, 0.055], [0.012, 0.085], [0, 0.1]], 8));
        flag(b, [0, 1.66, 0], 0.4, BRASS, 0.012, 0.34);
      });
    },
    decor: (b) => {
      // Le râtelier aux arcs noirs, un tonnelet de flèches, deux colonnes.
      b.move(0.14, 0, 0.21, () => { b.use('#5f4c52', { vary: 0.04 }).lathe([[0.045, 0], [0.056, 0.06], [0.046, 0.13], [0.038, 0.13]], 9); b.use(BRASS, { glow: 1 }).lathe([[0.054, 0.035], [0.06, 0.04], [0.06, 0.05], [0.054, 0.055]], 9); for (let k = 0; k < 6; k++) { const a = k * 2.4; const q = 0.012 + (k % 3) * 0.01; b.use(PUMICE, { vary: 0.04 }).tube([[Math.sin(a) * q * 0.5, 0.06, Math.cos(a) * q * 0.5], [Math.sin(a) * q * 1.6, 0.29, Math.cos(a) * q * 1.6]], 0.006, 3); if (k % 2) cream(b); else team(b); for (const w of [0, 1.57]) b.blade([Math.sin(a) * q * 1.5, 0.24, Math.cos(a) * q * 1.5], [Math.cos(w) * 0.3, 1, Math.sin(w) * 0.3], 0.06, 0.03, [Math.sin(w), 0.1, -Math.cos(w)]); } });
      for (const [x, z, h] of [[-0.64, -0.08, 0.3], [-0.6, 0.03, 0.18], [0.27, -0.45, 0.34]]) column(b, x, z, h, 0.046);
    },
  };
};

/** Industriel : la tente est devenue chaudière. Un tambour de brique de lave ceint de tuyaux, une cloche de cuivre, la vapeur qui gonfle le ballon. */
const boilerTent = (): Partial<Craft> => {
  const R = 0.385;
  const bell: Spot = (u, v) => { const w = Math.max(0, 1 - v); const r = 0.53 * (0.2 + 0.8 * w ** 1.5); return [Math.sin(u * TAU) * r, lerp(0.52, 0.99, clamp(v, -1, 1.2)), Math.cos(u * TAU) * r]; };
  return {
    seed: 7094,
    base: (b) => {
      yard(b, 0.71, 1.4, { from: 0.6 });
      // La conduite du ballon, du puits jusqu'au treuil.
      pipe(b, [[0.13, 0.07, -0.36], [0.33, 0.07, -0.36]], 0.024, { flanges: [0.6] });
    },
    walls: (b) => {
      b.move(TX, 0, TZ, () => {
        b.use('#a5968f', { vary: 0.02 }).lathe([[0.45, -0.3], [0.45, 0.04], [0.435, 0.055], [0.36, 0.06]], 22);
        b.use(LAVABRICK, { vary: 0.015 }).lathe([[R, 0.05], [R, 0.31]], 24);
        const skin = drum(() => R, 0.06, 0.3);
        for (let k = 0; k < 70; k++) { const [u, v] = [b.random(), Math.floor(b.random() * 7) / 7]; b.use(pick(b, BAKED), { vary: 0.05 }).face([over(skin, u, v + 0.01, 0.004), over(skin, u + 0.025, v + 0.01, 0.004), over(skin, u + 0.025, v + 0.12, 0.004), over(skin, u, v + 0.12, 0.004)]); }
        b.use('#b3a49c', { vary: 0.02 }).lathe([[R, 0.3], [R + 0.022, 0.31], [R + 0.022, 0.328], [R - 0.012, 0.334]], 24);
        // La bande de verre fumé, la chaleur derrière.
        const n = 14;
        const pane = (k: number, y: number): Vec3 => polar(k / n, R - 0.014, y);
        for (let k = 1; k < n; k++) b.use(k % 4 === 1 ? '#ffb04a' : k % 2 ? '#c2542c' : '#8f3d2a', { glow: 2, vary: 0.02 }).face([pane(k - 0.5, 0.33), pane(k + 0.5, 0.33), pane(k + 0.5, 0.52), pane(k - 0.5, 0.52)]);
        // Les montants sont des tuyaux : ils portent le toit et la vapeur.
        for (let k = 0; k < n; k++) if (k) b.use(REDCOPPER, { glow: 1, vary: 0.02 }).tube([polar((k + 0.5) / n, 0.41, 0.04), polar((k + 0.5) / n, 0.41, 0.5)], 0.0145, 5);
        for (const y of [0.42, 0.5]) b.use(y > 0.45 ? REDCOPPER : FLANGE, { glow: 1, vary: 0.02 }).tube(Array.from({ length: 25 }, (_, k) => polar(0.045 + (k / 24) * 0.91, 0.41, y)), y > 0.45 ? 0.02 : 0.008, 5);
        for (const u of [0.21, 0.79]) about(b, u, 0.43, 0.5, () => valve(b, 0.05));
        b.use('#a5968f', { vary: 0.02 }).move(0, 0.04, R - 0.05, () => plate(b, box(0.32, 0.47), 0.055));
        b.move(0, 0.085, R + 0.004, () => { doorglow(b, 0.165, 0.12); roundDoor(b, 0.125, { frame: '#a5968f', sill: '#b3a49c', metal: BRASS }); });
      });
    },
    roof: (b) => {
      b.move(TX, 0, TZ, () => {
        b.use('#4a3034', { vary: 0 }).lathe([[0.36, 0.5], [0.52, 0.515]], 20);
        for (let i = 0; i < 20; i++) for (let j = 0; j < 6; j++) { if (j === 1 || j === 2) b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.02 }); else b.use(COPPERY[(i * 2 + j) % 3], { glow: 1, vary: 0.04 }); b.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => bell(p / 20, q / 6))); }
        for (let k = 0; k < 10; k++) b.use('#dc8258', { glow: 1, vary: 0 }).tube([0, 0.25, 0.5, 0.75, 1].map((v) => over(bell, k / 10, v, 0.003)), 0.0075, 3);
        b.use(BRASS, { glow: 1, vary: 0.02 }).lathe([[0.525, 0.508], [0.545, 0.514], [0.545, 0.536], [0.52, 0.542]], 24);
        // La lanterne, son chapeau de chaudière, la grande soupape.
        b.use(FLANGE, { vary: 0.02 }).lathe([[0.115, 0.97], [0.135, 0.98], [0.135, 1.005], [0.1, 1.01]], 14);
        b.use('#ffb04a', { glow: 2, vary: 0 }).lathe([[0.092, 1.0], [0.092, 1.1]], 10, { smooth: false });
        for (let k = 0; k < 10; k++) b.use(FLANGE, { vary: 0.02 }).tube([polar(k / 10, 0.096, 1.0), polar(k / 10, 0.096, 1.105)], 0.008, 4);
        b.use(COPPERY[0], { glow: 1, vary: 0.02 }).lathe([[0.1, 1.095], [0.142, 1.1], [0.142, 1.116], [0.12, 1.16], [0.06, 1.2], [0, 1.205]], 14);
        b.move(0, 1.2, 0, () => relief(b, 1.25));
        flag(b, [0, 1.27, 0], 0.5, BRASS, 0.011, 0.34);
      });
    },
    decor: (b) => {
      lamppost(b, 0.12, 0.33, 0.3);
      b.move(0.13, 0, -0.36, () => wellhead(b, 0.3, 0.034, 1.1));
      b.move(-0.46, 0.0, 0.33, () => { b.use('#a5968f', { vary: 0.03 }).lathe([[0.12, -0.2], [0.12, 0.035], [0.1, 0.045], [0, 0.046]], 12); b.use(FLANGE, { vary: 0.02 }).lathe([[0.05, 0.04], [0.02, 0.06], [0.018, 0.25], [0.03, 0.26]], 8); b.move(0, 0.31, 0, () => b.turn(0.4, () => b.pitch(-0.25, () => gauge(b, 0.085, 0.8)))); });
      b.move(-0.62, 0, 0.13, () => { b.use(LAVABRICK, { vary: 0.03 }).lathe([[0.05, -0.05], [0.05, 0.05], [0.044, 0.06]], 9); aloe(b, 0, 0.05, 0, 0.08); });
    },
  };
};

/** Atomique : une roulotte de lave bombée sous une étoile de toile, tendue de fuseaux de béton blanc ; on y campe au bord de l'eau chaude. */
const starSail = (): Partial<Craft> => {
  const at: Vec3 = [-0.12, 0, -0.27];
  const sail: Spot = (u, v) => { const w = Math.max(0, 1 - v); const c = Math.cos(u * 6 * TAU); const r = 0.4 * (0.035 + 0.965 * w ** 1.65) * (1 + 0.22 * c * w ** 1.5); return [Math.sin(u * TAU) * r, lerp(0.56, 1.42, v) - 0.075 * c * w ** 2.4, Math.cos(u * TAU) * r]; };
  return {
    seed: 7095,
    base: (b) => terrazzo(b, 0.71, { wave: 1.4, bits: 26, lawn: 0.87 }),
    walls: (b) => {
      b.move(-0.17, 0.034, 0.105, () => b.turn(0.1, () => {
        const plan = oblong(0.66, 0.29, 0.14, 5);
        const crust = mix(CRUST, EDGE, 0.14);
        for (const s of [-1, 1]) for (const z of [-1, 1]) b.use(CREAM, { vary: 0 }).tube([[s * 0.24, -0.02, z * 0.12], [s * 0.2, 0.09, z * 0.07]], [0.014, 0.024], 5);
        b.use(crust, { vary: 0.01 });
        loft(b, plan, [[-0.06, 0.05], [-0.015, 0.08], [0.002, 0.12], [0.004, 0.15]], false);
        b.use(WHITE, { tint: 1, vary: 0 });
        loft(b, plan, [[0.008, 0.15], [0.01, 0.2]], false);
        b.use(CREAM, { vary: 0 });
        loft(b, plan, [[0.012, 0.142], [0.016, 0.147], [0.012, 0.153]], false);
        loft(b, plan, [[0.013, 0.197], [0.017, 0.203], [0.012, 0.209]], false);
        b.use(crust, { vary: 0.01 });
        loft(b, plan, [[0.006, 0.205], [0.002, 0.29], [-0.014, 0.345], [-0.044, 0.385], [-0.08, 0.408]]);
        // Des hublots de braise tout autour, la porte au milieu, une bulle de verre ambré sur le toit.
        for (const side of [0, 1]) b.turn(side * Math.PI, () => { for (const x of side ? [-0.18, 0, 0.18] : [-0.215, 0.215]) b.move(x, 0.285, 0.147, () => b.pitch(-0.06, () => eye(b, 0.046, { n: 12 }))); });
        b.move(0, 0.0, 0.143, () => { doorglow(b, 0.138, 0.095); roundDoor(b, 0.102, { frame: CREAM, sill: CREAM, step: 0.1, leaf: () => porthole(b, 0.102, () => b.use(CREAM, { vary: 0 })) }); });
        b.use(CREAM, { vary: 0 }).move(0.15, 0.4, 0, () => b.lathe([[0.1, 0], [0.105, 0.012], [0.09, 0.02]], 14));
        b.use('#ff9a4a', { glow: 2, vary: 0 }).move(0.15, 0.415, 0, () => b.lathe([[0.09, 0], [0.078, 0.04], [0.045, 0.066], [0, 0.076]], 12));
        b.move(-0.17, 0.39, 0, () => { b.use(CORAL, { vary: 0 }).lathe([[0.03, 0], [0.026, 0.09], [0.038, 0.1], [0.038, 0.115], [0.024, 0.115]], 10); puff(b, 0, 0.12, 0, 1); });
      }));
    },
    roof: (b) => {
      b.move(...at, () => {
        cloth(b, sail, 24, 6, (i) => { const k = ((i + 1) >> 1) % 4; if (k === 0) team(b, 0.004); else b.use(k === 2 ? mix(CRUST, LILAC, 0.25) : CREAM, { vary: 0.01, sway: 0.004 }); });
        b.use(CREAM, { vary: 0 }).tube([[0, 0, 0], [0, 1.46, 0]], 0.013, 6);
        for (let k = 1; k < 6; k++) {
          const p = sail(k / 6, 0);
          b.use(CREAM, { vary: 0 }).tube([[p[0] * 1.05, -0.02, p[2] * 1.05], [p[0] * 1.04, 0.22, p[2] * 1.04], p], [0.032, 0.02, 0.009], 6);
          b.use(k % 2 ? CORAL : AQUAPALE, { vary: 0 }).move(...p, () => b.ball(0.024, 0.024, 0.024, { detail: 1 }));
        }
        b.use(CORAL, { vary: 0 }).move(...sail(0, 0), () => b.ball(0.024, 0.024, 0.024, { detail: 1 }));
        flag(b, [0, 1.42, 0], 0.42, CHROME, 0.01, 0.34);
        b.move(0, 1.9, 0, () => starburst(b, 0.075, 12));
      });
    },
    decor: (b) => {
      // Le bain, à la place du feu de camp, et ses deux poufs ; la lunette des éclaireurs.
      b.move(0.0, 0, 0.5, () => { bath(b, round(0.1, 14), () => b.use(CREAM, { vary: 0 }), { h: 0.06, wide: 0.024, sulphur: 0, bubbles: 6 }); puff(b, -0.03, 0.07, -0.02, 0.9); });
      for (const [x, z, c] of [[-0.2, 0.47, CORAL], [0.2, 0.44, LILAC]] as const) b.move(x, 0.03, z, () => b.use(c, { vary: 0.01 }).lathe([[0.04, 0], [0.052, 0.025], [0.045, 0.055], [0, 0.062]], 11));
      b.move(-0.5, 0.02, 0.34, () => {
        b.use(CREAM, { vary: 0.01 }).lathe([[0.06, -0.05], [0.055, 0.015], [0.022, 0.03], [0.018, 0.22], [0.032, 0.25]], 10);
        b.move(0, 0.3, 0, () => b.turn(0.35, () => b.pitch(0.1, () => { for (const s of [-1, 1]) b.move(s * 0.035, 0, 0, () => b.pitch(Math.PI / 2, () => { b.use(CORAL, { vary: 0 }).lathe([[0, -0.06], [0.026, -0.055], [0.036, -0.02], [0.036, 0.05], [0.043, 0.06], [0.043, 0.075], [0.032, 0.075]], 10); b.use(AQUAPALE, { glow: 1, vary: 0 }).lathe([[0.034, 0.07], [0, 0.074]], 10); })); })));
      });
      aloe(b, 0.6, 0.03, -0.1, 0.09);
      aloe(b, -0.6, 0.03, -0.12, 0.1);
    },
  };
};

/** Stellaire : sept voiles noires doublées de cuivre montent en flamme autour d'un cœur de lave ; l'anneau du joueur flotte à mi-hauteur. */
const flameTent = (): Partial<Craft> => ({
  seed: 7096,
  base: (b) => {
    lacquer(b, 0.71, { flow: 0.88, wave: 1.4, rings: [[0.66, 0.82, 17]] });
    b.move(TX, 0, TZ, () => {
      onyx(b);
      b.lathe([[0.49, -0.2], [0.49, 0.05], [0.475, 0.066], [0, 0.07]], 28);
      gilt(b);
      b.lathe([[0.476, 0.062], [0.482, 0.07], [0.464, 0.075], [0.458, 0.066]], 28);
    });
  },
  walls: (b) => {
    b.move(TX, 0, TZ, () => {
      // La goutte de lave, qu'on voit entre les voiles.
      const drop: ReadonlyArray<readonly [string, number, number, number, number]> = [['#e8481a', 0.27, 0.07, 0.29, 0.3], ['#ff6a26', 0.29, 0.3, 0.2, 0.55], ['#ff8a3a', 0.2, 0.55, 0.11, 0.8], ['#ffb04a', 0.11, 0.8, 0.045, 1.1]];
      for (const [c, r0, y0, r1, y1] of drop) b.use(c, { glow: 2, vary: 0 }).lathe([[r0, y0], [r1, y1]], 14);
      // L'entrée : une coquille noire à filet d'or.
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.04; const r = lerp(0.2, 0.16, v); return [-Math.sin(a) * r, 0.07 + Math.cos(a) * (r + 0.09), lerp(0.56, 0.3, v) - Math.cos(a) * 0.03 * (1 - v)]; };
      shell(b, hood, 10, 2, 0.022, () => onyx(b), () => b.use('#e8a05a', { glow: 1, vary: 0.02 }), () => gilt(b));
      b.move(0, 0.075, 0.44, () => { doorglow(b, 0.165, 0.12); roundDoor(b, 0.125, { frame: ONYX, sill: GOLD, deep: 0.03, step: 0.1, leaf: () => porthole(b, 0.125, () => gilt(b)) }); });
    });
  },
  roof: (b) => {
    b.move(TX, 0, TZ, () => {
      for (let k = 0; k < 7; k++) { const a = ((k + 0.5) / 7) * TAU; heatsail(b, [Math.sin(a) * 0.46, 0.07, Math.cos(a) * 0.46], [Math.sin(a) * 0.03, 1.32 + (k % 2) * 0.05, Math.cos(a) * 0.03], 0.31, { lean: 0.32, mast: 0.013 }); }
      b.move(0, 0.8, 0, () => b.roll(0.08, () => b.pitch(0.1, () => emberhalo(b, 0.42, 0.05, 24))));
      gilt(b);
      b.move(0, 1.33, 0, () => b.lathe([[0.034, 0], [0.018, 0.04], [0.03, 0.065], [0.01, 0.09], [0, 0.13]], 8));
      flag(b, [0, 1.38, 0], 0.48, GOLD, 0.01, 0.34);
    });
  },
  decor: (b) => {
    for (let k = 0; k < 3; k++) { onyx(b, k % 2 ? ONYXPALE : ONYX); b.move(TX, 0.03, 0.39 + k * 0.05, () => b.box(0.3 - k * 0.03, 0.018, 0.044, { bevel: 0 })); }
    for (const [x, z, s] of [[-0.52, 0.3, 0.09], [0.12, 0.36, 0.075], [0.58, -0.08, 0.08]]) aloe(b, x, 0.035, z, s);
    // Deux graines de braise sur leurs tiges.
    for (const [x, z] of [[-0.3, 0.52], [0.3, 0.55]]) b.move(x, 0.02, z, () => { onyx(b); b.tube([[0, -0.03, 0], [0, 0.11, 0]], 0.008, 5); b.use('#ff9a3c', { glow: 2, vary: 0 }).move(0, 0.13, 0, () => b.ball(0.022, 0.028, 0.022)); });
  },
});

// ------------------------------------------------------------ caserne

/** L'enceinte s'ouvre devant, de `GAP` tours de chaque côté de la porte. */
const [GATE, GAP] = [0.775, 0.045];
const band = (b: Builder, s: Spot, n: number, paint: (i: number) => void): void => { for (let i = 0; i < n; i++) { paint(i); b.face([s(i / n, 0), s((i + 1) / n, 0), s((i + 1) / n, 1), s(i / n, 1)]); } };
const same = (draw: () => void) => (): void => draw();
/** Le cercle où l'on s'entraîne : un bord, du sable. */
const ringfloor = (b: Builder, z: number, r: number, sand: string, edge: () => void): void => void b.move(0, 0, z, () => {
  edge();
  b.lathe([[r + 0.03, 0.03], [r + 0.02, 0.046], [r, 0.047]], 26);
  b.use(sand, { vary: 0.015 }).lathe([[r, 0.047], [0, 0.049]], 26);
});

/** Bronze : une arène de blocs noirs, des colonnes à pointes d'obsidienne sur le mur, des vélums rayés ; au fond, la salle en deux degrés. */
const blackArena = (): Partial<Craft> => {
  const hz = -0.58;
  return {
    seed: 7102,
    base: (b) => {
      cinders(b, 0.885, 1, 8);
      ringfloor(b, 0.12, 0.4, '#d99a72', () => team(b, 0));
      crack(b, [[-0.24, 0.62], [-0.33, 0.6], [-0.4, 0.55], [-0.47, 0.56]], 0.026, { y: 0.045 });
    },
    walls: (b) => {
      const [u0, u1] = [0.15, 0.85];
      b.use(JOINT, { vary: 0.01 });
      curtain(b, 0.825, 0.09, -0.3, 0.44, u0, u1, 22);
      stones(b, arc(0.852, -0.02, 0.828, 0.44, u0, u1), 3, 0.235);
      stones(b, arc(0.734, 0.04, 0.734, 0.44, u1, u0), 2, 0.36, { accent: 0.14, depth: 0.01 });
      b.use(SCORIA[0], { vary: 0.03 });
      curtain(b, 0.855, 0.145, 0.44, 0.475, u0, u1, 22);
      pour(b, arc(0.858, 0, 0.845, 0.44, u0, u1), 9, 0.45, { v: 0.99, bead: false, r: 0.015 });
      for (const [a, c] of [[GAP + 0.01, u0], [u1, 0.99 - GAP]]) {
        b.use(JOINT, { vary: 0.01 });
        curtain(b, 0.825, 0.08, -0.3, 0.2, a, c, 5);
        stones(b, arc(0.84, -0.02, 0.828, 0.2, a, c), 1, 0.15);
        b.use(SCORIA[0], { vary: 0.03 });
        curtain(b, 0.85, 0.13, 0.2, 0.23, a, c, 5);
        for (const f of [0.3, 0.74]) about(b, lerp(a, c, f), 0.853, 0.11, () => roundShield(b, 0.074));
      }
      for (const u of [0.31, 0.69]) about(b, u, 0.866, 0.27, () => roundShield(b, 0.09));
      // Les colonnes du mur, jamais deux de même hauteur, leurs pointes de verre noir.
      [0.15, 0.172, 0.25, 0.33, 0.4, 0.6, 0.67, 0.75, 0.828, 0.85].forEach((u, k) => {
        const far = away(u, 0) / 0.5;
        const h = 0.44 + far * 0.3 + (k % 3) * 0.07;
        const p = polar(u, 0.785);
        column(b, p[0], p[2], h, 0.056, { lean: 0 });
        if (k % 3 !== 1) shard(b, [p[0], h - 0.03, p[2]], [p[0] * 1.03, h + 0.2, p[2] * 1.03], 0.034);
      });
      // La salle : deux degrés, le portail de braise entre deux fûts.
      b.move(0, 0, hz, () => {
        mastaba(b, 0.48, 0.32, 0, 0.6, 0.05, 4, 0.165, { sink: 0.3, skip: (x, y, s) => s === 0 && Math.abs(x) < 0.12 && y < 0.42, on: (_, s, face) => { if (!s) pour(b, face, 6, 0.32, { skip: (u) => Math.abs(u - 0.5) < 0.25 }); } });
        terrace(b, 0.48, 0.32, 0.6);
        mastaba(b, 0.3, 0.2, 0.62, 0.86, 0.035, 2, 0.12, { on: (_, s, face) => frieze(b, face, 0.3, 0.92, s % 2 ? 3 : 5, 0.03, 0.22) });
        terrace(b, 0.3, 0.2, 0.86, { h: 0.035 });
        b.move(0, 0.04, 0.2, () => { ember(b, trapeze(0.2, 0.34, 0.16), 0.004); surround(b, trapeze(0.2, 0.34, 0.16), 0.034, 0.03, () => b.use(mix(BASALT[2], EDGE, 0.25), { vary: 0.05 })); });
        for (const s of [-1, 1]) column(b, s * 0.17, 0.23, 0.5, 0.045, { lean: 0 });
        b.move(0, 0.5, 0.215, () => mask(b, 0.95));
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          const at = (f: number, h: number): Vec3 => [x * (0.225 + f), 0.62 + h, z * (0.145 + f * 0.7)];
          b.use(BASALT[2], { vary: 0.05 }).tube([at(0, 0), at(0.014, 0.07), at(0.04, 0.13)], [0.036, 0.027, 0.018], 5);
          b.use(BRASS, { glow: 1, vary: 0.02 }).tube([at(0.038, 0.125), at(0.062, 0.18)], [0.02, 0.003], 5);
        }
      });
    },
    roof: (b) => {
      // Les vélums, du mur jusqu'à leurs hampes de bronze.
      for (const [a, c] of [[0.18, 0.4], [0.6, 0.82]]) {
        const sail: Spot = (u, v) => { const [x, y, z] = arc(0.5, 0.36, 0.76, 0.52, a, c)(u, v); return [x, y - 0.03 * Math.sin(v * Math.PI), z]; };
        cloth(b, sail, 8, 2, striped(b, 0.004));
        teeth(b, sail, 8, 0.05, striped(b, 0.004));
        for (const f of [0.02, 0.35, 0.67, 0.98]) { const p = sail(f, 0); b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[p[0], 0, p[2]], [p[0], p[1] + 0.03, p[2]]], 0.013, 5); }
      }
      // Le faisceau d'obsidienne au sommet de la salle.
      b.move(0, 0.88, hz, () => { shard(b, [0, 0, 0], [0.02, 0.42, 0], 0.062); for (const [x, z, h] of [[-0.09, 0.02, 0.27], [0.085, 0.03, 0.24], [0.02, -0.06, 0.29], [-0.03, 0.07, 0.2]]) shard(b, [x, 0, z], [x * 1.7, h, z * 1.7], 0.042); });
    },
    trade: (b) => {
      // Les pylônes de la porte, en blocs comme le reste.
      for (const s of [-1, 1]) b.move(s * 0.245, 0, GATE + 0.076, () => stones(b, (u, v) => [(u - 0.5) * 0.165, 0.07 + v * 0.36, 0], 3, 0.1, { depth: 0.01 }));
    },
    decor: (b) => {
      // Le râtelier de lames, deux vasques de feu à la porte.
      b.move(0.43, 0.03, 0.47, () => b.turn(-0.75, () => bladerack(b, 0.32, 0.3, 6, () => b.use(BRONZE, { glow: 1, vary: 0.03 }))));
      for (const s of [-1, 1]) b.move(s * 0.41, 0, 0.77, () => { column(b, 0, 0, 0.15, 0.036, { lean: 0 }); b.use(BRONZE, { glow: 1, vary: 0.02 }).lathe([[0.02, 0.14], [0.052, 0.18], [0.056, 0.2], [0.044, 0.196]], 9); flames(b, 0, 0.19, 0, 0.5, 5); });
    },
  };
};

/** Médiéval : une petite forteresse noire aux joints rouges, sa douve de lave, son donjon, ses deux bastions. */
const lavaMoat = (): Partial<Craft> => {
  const [cz, R] = [-0.055, 0.745];
  return {
    seed: 7103,
    base: (b) => {
      ward(b, 0.885, 1, { from: 0.42, skip: (u, f) => away(u, 0) < 0.17 && f > 0.6 });
      b.use(BASALT[1], { vary: 0.03 });
      curtain(b, 0.9, 0.045, -0.3, 0.06, -0.17, 0.17, 14);

      band(b, arc(0.856, 0.041, 0.64, 0.041, -0.17, 0.17), 14, same(() => b.use('#e8481a', { glow: 2, vary: 0.02 })));
      band(b, arc(0.815, 0.043, 0.755, 0.043, -0.165, 0.165), 14, same(() => b.use('#ff8a2a', { glow: 2, vary: 0.02 })));
      for (const [u, r, s] of [[0.1, 0.79, 0.034], [-0.115, 0.78, 0.038], [0.14, 0.81, 0.026]]) about(b, u, r, 0.04, () => b.use('#4a3a3f', { vary: 0.06 }).lathe([[s, 0], [s * 0.8, 0.008], [0, 0.01]], 7, { rough: 0.2 }));
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        b.use(SEAM, { glow: 3, vary: 0 });
        curtain(b, R, 0.07, -0.3, 0.35, 0.07, 0.93, 22);
        stones(b, arc(R, -0.01, R, 0.35, 0.075, 0.925), 2, 0.25, redjoint);
        stones(b, arc(R - 0.07, 0.03, R - 0.07, 0.35, 0.925, 0.075), 2, 0.5, { ...redjoint, depth: 0.01 });
        b.use(BASALT[1], { vary: 0.03 });
        curtain(b, R + 0.016, 0.1, 0.35, 0.376, 0.07, 0.93, 22);
        for (let k = 0; k < 19; k++) { const u = lerp(0.085, 0.915, (k + 0.5) / 19); if (Math.abs(away(u, 0) - 0.25) < 0.02) continue; about(b, u, R - 0.02, 0.374, () => b.use(k % 2 ? '#a5968f' : pick(b, BASALT), { vary: 0.05 }).box(0.12, 0.075, 0.045, { bevel: 0 })); }
        for (const u of [0.17, 0.5, 0.83]) about(b, u, R, 0, () => buttress(b, 0.085, 0.27, 0.075));
        for (const u of [0.25, 0.75]) about(b, u, R - 0.01, 0, () => bartizan(b, 0.115, 0.33, 0.6, 1.0, 2));
      });
      // Le logis, pignons à gradins, arcs brisés sur la braise.
      b.move(-0.13, 0, -0.45, () => {
        mastaba(b, 0.5, 0.29, 0, 0.5, 0.025, 3, 0.17, { ...redjoint, sink: 0.3, skip: (_, __, s) => s === 2, on: (_, s) => { if (!s) for (const x of [-0.17, 0.02]) b.move(x, x < 0 ? 0.2 : 0.05, x < 0 ? 0.016 : 0.022, () => lancet(b, x < 0 ? 0.075 : 0.12, x < 0 ? 0.2 : 0.26)); else if (s !== 2) b.move(0, 0.22, 0.016, () => lancet(b, 0.06, 0.17)); } });
        for (const s of [-1, 1]) b.move(s * 0.235, 0, 0, () => b.turn((s * Math.PI) / 2, () => stepped(b, 0.32, 0.5, 0.9, 0.1, 3)));
      });
      // Le donjon.
      b.move(0.33, 0, -0.42, () => {
        const [k, top] = [0.24, 1.06];
        mastaba(b, k, k, 0, top, 0.035, 6, 0.19, { ...redjoint, sink: 0.3, skip: (_, y, s) => s === 2 && y < 0.5, on: (_, s) => { if (s !== 2) b.move(0, s ? 0.66 : 0.4, 0.024, () => lancet(b, 0.055, 0.16)); } });
        b.use(BASALT[1], { vary: 0.03 });
        loft(b, oblong(k, k, 0.01), [[0, top - 0.03], [0.045, top], [0.045, top + 0.045], [0.02, top + 0.048], [-0.02, top + 0.048]]);
        walls(b, k + 0.085, k + 0.085, (len) => merlons(b, len, top + 0.045, 2, 0.06, 0.036));
      });
    },
    roof: (b) => {
      b.move(-0.13, 0, -0.45, () => {
        const roof = slopes(0.42, 0.42, 0.48, 0.88, 0.02, 0.02);
        for (const s of roof) tiles(b, s, { rows: 4, wide: 0.098, tip: 0.55, under: '#3a2a33', paint: ringed(b, GLAZE, [1], [2]) });
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 3, 0.03, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
      });
      b.move(0.33, 0, -0.42, () => {
        b.use('#ff8a3a', { glow: 2, vary: 0 });
        loft(b, oblong(0.15, 0.15, 0.01), [[0, 1.1], [0, 1.27]], false);
        for (let k = 0; k < 4; k++) b.turn(k * 1.571, () => b.use(BASALT[1], { vary: 0.04 }).move(0.08, 1.1, 0.08, () => b.box(0.04, 0.17, 0.04, { bevel: 0 })));
        for (const s of pans(0.29, 0.012, 1.25, 1.62, 0.04)) { tiles(b, s, { rows: 3, wide: 0.1, tip: 0.5, under: '#5a2418', paint: ringed(b, GLAZE, [1], [2]) }); b.use(SCORIA[2], { vary: 0.04 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.01)), [0.012, 0.01, 0.007], 4); }
        b.use(BRASS, { glow: 1 }).move(0, 1.6, 0, () => b.lathe([[0.02, 0], [0.01, 0.03], [0.02, 0.05], [0, 0.08]], 7));
        flag(b, [0, 1.62, 0], 0.32, BRASS, 0.01, 0.28);
      });
      for (const s of [-1, 1]) b.move(s * 0.26, 0, 0.6, () => {
        tiles(b, crown({ rx: 0.18, low: 0.5, high: 0.86, belly: -0.06 }), { rows: 3, wide: 0.105, tip: 0.56, under: '#3a2a33', closed: true, paint: ringed(b, GLAZE, [0, 2], [1]) });
        b.use(BRASS, { glow: 1 }).move(0, 0.84, 0, () => b.lathe([[0.018, -0.02], [0.01, 0.025], [0.019, 0.04], [0, 0.1]], 6));
      });
    },
    trade: (b) => {
      // Le mur de la porte, en pierres noires.
      b.move(0, 0, 0.682, () => stones(b, (u, v) => [(u - 0.5) * 0.3, 0.06 + v * 0.34, 0], 2, 0.1, { ...redjoint, depth: 0.01 }));
    },
    decor: (b) => {
      b.move(0.47, 0.02, 0.16, () => b.turn(-0.8, () => bladerack(b, 0.3, 0.27, 4, () => b.use('#5f4c52', { vary: 0.04 }))));
      column(b, 0.55, -0.04, 0.2, 0.05);
    },
  };
};

/** Industriel : une caserne de brique de lave sous sa voûte de cuivre, deux cheminées à soupape ; la grille d'enceinte est une conduite de vapeur. */
const steamBarracks = (): Partial<Craft> => {
  const [bz, bw, bd, top] = [-0.5, 1.0, 0.29, 0.5];
  const PALE = '#b3a49c';
  return {
    seed: 7104,
    base: (b) => {
      yard(b, 0.885, 1, { from: 0.6 });
      ringfloor(b, 0.13, 0.42, '#c99a80', () => b.use(PALE, { vary: 0.02 }));
      team(b, 0);
      b.move(0, 0, 0.13, () => b.lathe([[0.405, 0.049], [0.35, 0.051]], 26));
    },
    walls: (b) => {
      b.move(0, 0, bz, () => {
        lavabrick(b, bw, bd, 0, top, 0.1, 0.08);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(bw, bd, 0.012), [[0, top - 0.03], [0.022, top - 0.012], [0.022, top + 0.012], [-0.02, top + 0.02]]);
        walls(b, bw, bd, (_, side) => {
          for (const x of side % 2 ? [0] : side ? [0] : [-0.39, -0.25, 0.25, 0.39]) b.move(x, 0.27, 0.004, () => oriel(b, 0.095, 0.24));
        });
        // L'avant-corps, la porte de braise, le grand manomètre au fronton.
        b.move(0, 0, bd / 2, () => {
          b.use(LAVABRICK, { vary: 0.012 });
          loft(b, oblong(0.3, 0.1, 0.01), [[0, -0.1], [0, 0.56]], false);
          for (const x of [-0.125, 0.125]) for (let k = 0; k < 6; k++) b.use(k % 2 ? BASALT[2] : BASALT[0], { vary: 0.04 }).move(x, 0.02 + k * 0.09, 0.05, () => plate(b, box(k % 2 ? 0.05 : 0.066, 0.082), 0.01));
          b.move(0, 0.04, 0.052, () => { const line = arch(0.14, 0.25, 8); ember(b, line, 0.002); surround(b, line, 0.03, 0.024, (k) => b.use(k % 2 ? BASALT[2] : PALE, { vary: 0.04 })); });
          b.use(PALE, { vary: 0.03 });
          loft(b, oblong(0.3, 0.1, 0.01), [[0, 0.54], [0.022, 0.556], [0.022, 0.576], [0, 0.58]]);
          b.use(LAVABRICK, { vary: 0.01 }).move(0, 0.578, 0, () => plate(b, arch(0.27, 0.23, 10), 0.05));
          b.move(0, 0.69, 0.05, () => gauge(b, 0.09, 0.86));
        });
      });
      for (const [a, c] of [[0.06, 0.375], [0.625, 0.94]]) {
        b.use(LAVABRICK, { vary: 0.015 });
        curtain(b, 0.835, 0.05, -0.3, 0.13, a, c, 12);
        const skin = arc(0.835, 0.0, 0.835, 0.125, a, c);
        for (let k = 0; k < 14; k++) { const [u, v] = [b.random() * 0.95, Math.floor(b.random() * 4) / 4]; b.use(pick(b, BAKED), { vary: 0.05 }).face([over(skin, u, v + 0.03, 0.004), over(skin, u + 0.034, v + 0.03, 0.004), over(skin, u + 0.034, v + 0.22, 0.004), over(skin, u, v + 0.22, 0.004)]); }
        b.use(PALE, { vary: 0.02 });
        curtain(b, 0.846, 0.072, 0.126, 0.148, a, c, 12);
        const at = (f: number, y: number): Vec3 => polar(lerp(a, c, f), 0.81, y);
        for (const [y, q, tone] of [[0.215, 0.015, COPPERY[2]], [0.3, 0.024, REDCOPPER]] as const) b.use(tone, { glow: 1, vary: 0.03 }).tube(Array.from({ length: 12 }, (_, k) => at(k / 11, y)), q, 5);
        for (let k = 0; k <= 5; k++) about(b, lerp(a, c, k / 5), 0.81, 0, () => {
          b.use(FLANGE, { vary: 0.03 }).lathe([[0.034, 0.14], [0.018, 0.17], [0.018, 0.29], [0.04, 0.3], [0.036, 0.33]], 6);
          if (k === (a < 0.5 ? 1 : 4)) b.move(0, 0.25, 0.026, () => valve(b, 0.05));
          if (k % 5 === 0) b.use(BRASS, { glow: 1, vary: 0.02 }).move(0, 0.33, 0, () => b.lathe([[0.02, 0], [0.028, 0.02], [0, 0.05]], 7));
        });
      }
    },
    roof: (b) => {
      b.move(0, 0, bz, () => {
        const roof = barrelroof(bw + 0.07, bd + 0.09, top + 0.01, 0.23);
        copperroof(b, roof, 8, 7, { ribs: 4 });
        saddle(b, roof, 0.1, 0.78, 9, 0.02, 0.12);
        for (const s of [-1, 1]) b.move(s * 0.4, 0, -0.03, () => {
          b.use(FLANGE, { vary: 0.03 }).lathe([[0.085, 0.66], [0.085, 0.74], [0.06, 0.76]], 10);
          b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[0.052, 0.72], [0.052, 1.04]], 10);
          for (const y of [0.98]) b.use(FLANGE, { vary: 0.03 }).lathe([[0.052, y], [0.068, y + 0.004], [0.068, y + 0.028], [0.052, y + 0.032]], 10);
          b.move(0, 1.04, 0, () => relief(b, 1.2));
        });
      });
      // Le ring : un dais rayé sur des tuyaux, la grille où monte la chaleur.
      b.move(0, 0.04, 0.12, () => {
        const dais: Spot = (u, v) => { const w = Math.max(0, 1 - v); const r = 0.255 * (0.1 + 0.9 * w ** 1.3); return [Math.sin(u * TAU) * r, lerp(0.45, 0.68, clamp(v, -1, 1.1)), Math.cos(u * TAU) * r]; };
        cloth(b, dais, 16, 3, striped(b));
        teeth(b, dais, 16, 0.06, (i) => striped(b)(i + 1));
        b.move(0, 0.67, 0, () => relief(b, 0.8, false));
        for (let k = 0; k < 8; k++) about(b, (k + 0.5) / 8, 0.19, 0, () => b.use(REDCOPPER, { glow: 1, vary: 0.02 }).tube([[0, 0.05, 0], [0, 0.47, 0]], 0.012, 5));
        b.use(LAVABRICK, { vary: 0.02 }).lathe([[0.22, 0], [0.22, 0.066]], 15);
        b.use(PALE, { vary: 0.02 }).lathe([[0.22, 0.06], [0.236, 0.07], [0.236, 0.09], [0.13, 0.092]], 15);
        b.use('#ff7a2a', { glow: 2, vary: 0 }).lathe([[0.132, 0.088], [0, 0.089]], 14);
        b.use(FLANGE, { vary: 0.02 });
        for (let k = -2; k <= 2; k++) { const l = Math.sqrt(0.0174 - (k * 0.045) ** 2); b.tube([[k * 0.045, 0.093, -l], [k * 0.045, 0.093, l]], 0.008, 4); }
      });
    },
    decor: (b) => lamppost(b, -0.52, -0.18, 0.3),
  };
};

/** Atomique : un volcan-bouclier de lave mince, sa lentille de feu, le hangar ouvert sur la braise, deux tours pastel derrière. */
const shieldDome = (): Partial<Craft> => {
  const [dz, n] = [-0.27, 28];
  const line: Flat[] = [[0.5, 0.2], [0.468, 0.255], [0.395, 0.335], [0.31, 0.425], [0.235, 0.53], [0.185, 0.64]];
  const skin: Spot = (u, v) => { const t = clamp(v, 0, 1) * (line.length - 1); const k = Math.min(line.length - 2, Math.floor(t)); const [p, q] = [line[k], line[k + 1]]; const r = lerp(p[0], q[0], t - k); return [Math.sin(u * TAU) * r, lerp(p[1], q[1], t - k), Math.cos(u * TAU) * r]; };
  return {
    seed: 7105,
    base: (b) => {
      terrazzo(b, 0.885, { wave: 1, bits: 34, lawn: 0.91 });
      ringfloor(b, 0.3, 0.32, '#f0d2b4', () => b.use(CORAL, { vary: 0 }));
      b.move(0, 0, dz, () => b.use(CREAM, { vary: 0.01 }).lathe([[0.55, -0.2], [0.55, 0.05], [0.535, 0.065], [0.5, 0.07]], 30));
    },
    walls: (b) => {
      b.move(0, 0, dz, () => {
        for (let k = 3; k < n - 3; k++) {
          const kind = [0, 1, 2, 0, 3, 0, 1, 2][k % 8];
          band(b, arc(0.485, 0.06, 0.485, 0.2, k / n, (k + 1) / n), 1, same(() => b.use(['#f07a34', '#7a4a4c', LILAC, '#ffb04a'][kind], { glow: kind % 3 ? 0 : 2, vary: 0.03 })));
          about(b, k / n, 0.487, 0.06, () => { b.use(CREAM, { vary: 0 }); b.box(0.014, 0.14, 0.024, { bevel: 0 }); });
        }
        b.use(CREAM, { vary: 0 }).lathe([[0.485, 0.17], [0.53, 0.182], [0.54, 0.196], [0.53, 0.21], [0.49, 0.216]], 30);
      });
      for (const [x, h, tone] of [[0.5, 0.74, LILAC], [-0.52, 0.56, AQUAPALE]] as const) b.move(x, 0, -0.5, () => cooler(b, h * 0.15, h, tone, { steam: 0.9, around: 12, legs: false }));
      // L'enceinte de lave, son bandeau clair, ses pastilles.
      const [a, c] = [GAP + 0.01, 0.99 - GAP];
      b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 });
      curtain(b, 0.845, 0.045, -0.2, 0.19, a, c, 38);
      b.use(CREAM, { vary: 0 });
      curtain(b, 0.853, 0.061, 0.186, 0.208, a, c, 38);
      for (let k = 0; k < 20; k++) about(b, lerp(a, c, (k + 0.5) / 20), 0.846, 0.055, () => { const t = k % 4; b.use([WHITE, CORAL, AQUAPALE, '#ff8a3a'][t], { tint: t ? 0 : 1, glow: t === 3 ? 2 : 0, vary: 0 }); plate(b, disc(0.042, 0, 10), 0.006); });
    },
    roof: (b) => {
      b.move(0, 0, dz, () => {
        b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 }).lathe(line, 28);
        streaks(b, skin, 14, [0.24, 0.42, 0.32, 0.5], 0.98);
        craterlens(b, 0.185, 0.63, 9);
        b.use(CHROME, { glow: 1, vary: 0 }).lathe([[0.03, 0.815], [0.012, 0.84], [0.009, 1.0], [0, 1.0]], 8);
        b.move(0, 1.06, 0, () => starburst(b, 0.09, 12));
        // Le portail du hangar, ses battants glissés de côté.
        b.use(CREAM, { vary: 0 }).move(0, 0.05, 0.42, () => b.slab(arch(0.46, 0.36, 12), 0.2));
        b.move(0, 0.055, 0.521, () => {
          ember(b, arch(0.36, 0.29, 12), 0.002);
          for (const s of [-1, 1]) b.move(s * 0.125, 0, 0.012, () => {
            const leaf = Array.from({ length: 7 }, (_, k): Flat => { const t = (k / 6) * (Math.PI / 2); return [s * Math.cos(t) * 0.17, 0.11 + Math.sin(t) * 0.17]; });
            const shape: Flat[] = [[0, 0], [s * 0.17, 0], ...leaf];
            b.use(WHITE, { tint: 1, vary: 0 });
            b.move(0, 0, 0.006, () => b.slab(s > 0 ? shape : [...shape].reverse(), 0.012));
            b.use(CREAM, { vary: 0 });
            for (const y of [0.05, 0.11]) b.face(flat(box(0.14, 0.02, s * 0.078, y), 0.0135));
          });
          b.use(CHROME, { glow: 1, vary: 0 }).tube([[-0.3, -0.002, 0.03], [0.3, -0.002, 0.03]], 0.006, 4);
        });
      });
    },
    decor: (b) => {
      for (const [x, z, s] of [[0.66, -0.12, 0.09], [-0.68, -0.14, 0.1], [0.24, 0.6, 0.07]]) aloe(b, x, 0.035, z, s);
      for (const [x, z] of [[-0.24, 0.63], [0.63, 0.06]]) b.move(x, 0.03, z, () => { b.use(CREAM, { vary: 0 }).tube([[0, -0.03, 0], [0, 0.17, 0]], 0.009, 5); b.use('#ff9a4a', { glow: 2, vary: 0 }).move(0, 0.2, 0, () => b.ball(0.036, 0.036, 0.036)); });
    },
  };
};

/** Stellaire : un cloître de céramique noire recousu d'or, un anneau de lave au pied des cours ; sur le toit, une couronne de voiles dressées. */
const sailCloister = (): Partial<Craft> => {
  const [u0, u1] = [0.055, 0.945];
  return {
    seed: 7106,
    base: (b) => {
      disk(b, (a) => 0.885 + 0.012 * Math.sin(a * 5 + 1), [[0, 0.03, ONYX], [0.93, 0.031, GOLD, { glow: 1 }], [0.945, 0.012, ASHES], [1, -0.03, ASHES], [0.985, -0.32, '#463a3c']], 30);
      onyx(b);
      b.lathe([[0.85, -0.2], [0.85, 0.045], [0.835, 0.06], [0.59, 0.062]], 30);
      b.use(LAVA, { glow: 2, vary: 0.02 }).lathe([[0.585, 0.053], [0.5, 0.054]], 28);
      b.use(MOLTEN, { glow: 2, vary: 0.02 }).lathe([[0.555, 0.056], [0.53, 0.056]], 28);
      gilt(b);
      b.lathe([[0.602, 0.06], [0.597, 0.068], [0.58, 0.066], [0.578, 0.05]], 28);
      // Le tapis de combat, au milieu de l'anneau de lave.
      onyx(b, ONYXPALE);
      b.lathe([[0.5, 0.03], [0.49, 0.05], [0.28, 0.056]], 28);
      gilt(b);
      b.lathe([[0.508, 0.05], [0.503, 0.066], [0.482, 0.062], [0.48, 0.05]], 28).lathe([[0.285, 0.054], [0.28, 0.063], [0.268, 0.063]], 24);
      team(b, 0);
      b.lathe([[0.268, 0.063], [0.215, 0.0625]], 26);
      onyx(b);
      b.lathe([[0.217, 0.0615], [0, 0.063]], 22);
    },
    walls: (b) => {
      onyx(b);
      curtain(b, 0.82, 0.04, 0.05, 0.36, u0, u1, 34);
      kintsugi(b, arc(0.82, 0.05, 0.82, 0.36, u0, u1), 7, 0.04, 0.94, 0.0075);
      for (let k = 0; k < 6; k++) about(b, lerp(0.14, 0.86, k / 5), 0.818, 0.2, () => eye(b, 0.05, { frame: GOLD, metal: 1, n: 12, deep: 0.014 }));
      for (let k = 0; k < 8; k++) about(b, lerp(0.085, 0.915, k / 7), 0.64, 0.055, () => { onyx(b, k % 2 ? ONYXPALE : ONYX); b.lathe([[0.028, 0], [0.014, 0.04], [0.018, 0.22], [0.056, 0.32]], 7); });
    },
    roof: (b) => {
      const [a, c] = [0.042, 0.958];
      const inner = arc(0.555, 0.375, 0.745, 0.455, c, a);
      band(b, arc(0.82, 0.352, 0.555, 0.36, c, a), 34, same(() => b.use('#c8743a', { glow: 1, vary: 0.02 })));
      band(b, arc(0.56, 0.355, 0.555, 0.375, c, a), 34, same(() => gilt(b)));
      band(b, inner, 40, (i) => (i % 2 ? onyx(b, ONYXPALE) : team(b, 0)));
      for (let k = 0; k < 40; k++) {
        const [p, m, q] = [over(inner, k / 40, 0, 0.002), over(inner, (k + 0.5) / 40, 0, 0.002), over(inner, (k + 1) / 40, 0, 0.002)];
        const tip: Vec3 = [m[0] * 0.985, m[1] - 0.05, m[2] * 0.985];
        if (k % 2) onyx(b, ONYXPALE); else team(b, 0);
        b.face([p, tip, q]).face([q, tip, p]);
      }
      onyx(b);
      band(b, arc(0.82, 0.352, 0.865, 0.36, a, c), 34, () => undefined);
      band(b, arc(0.865, 0.36, 0.865, 0.4, a, c), 34, () => undefined);
      band(b, arc(0.865, 0.4, 0.745, 0.455, a, c), 30, () => undefined);
      gilt(b);
      for (const [r, y] of [[0.745, 0.458], [0.866, 0.402]]) b.tube(Array.from({ length: 31 }, (_, k) => polar(lerp(a, c, k / 30), r, y)), 0.01, 3);
      for (const [u, s] of [[a, 1], [c, -1]]) about(b, u, 0, 0, () => { onyx(b); const end: Vec3[] = [[0, 0.352, 0.555], [0, 0.352, 0.865], [0, 0.4, 0.865], [0, 0.455, 0.745], [0, 0.375, 0.555]]; b.face(s > 0 ? end : end.reverse()); });
      // Les voiles : les plus hautes au fond, rien devant la porte.
      for (let k = 0; k < 7; k++) {
        const u = lerp(0.17, 0.83, k / 6);
        const h = 0.24 + 0.4 * away(u, 0);
        heatsail(b, polar(u, 0.79, 0.43), polar(u, 0.94, 0.43 + h), 0.36, { lean: 0.3, own: (_, j) => j === 3, mast: 0.014 });
      }
    },
    decor: (b) => {
      // Des anneaux à traverser, une balle qui danse sur un souffle de braise.
      onyx(b);
      for (const [x, y, z, r] of [[-0.12, 0.2, 0.03, 0.1], [0.13, 0.26, -0.06, 0.085]]) b.tube([[x, 0.05, z], [x, y - r, z]], [0.014, 0.008], 6);
      for (const [x, y, z, r, t] of [[-0.12, 0.2, 0.03, 0.1, 0.5], [0.13, 0.26, -0.06, 0.085, -0.5]]) b.move(x, y, z, () => b.turn(t, () => b.pitch(Math.PI / 2, () => { team(b, 0); b.lathe([[r - 0.014, -0.01], [r + 0.004, -0.01], [r + 0.004, 0.01], [r - 0.014, 0.01], [r - 0.014, -0.01]], 12); })));
      b.use('#ff9a3c', { glow: 2, vary: 0 }).move(0.01, 0.063, 0.15, () => b.lathe([[0.05, 0], [0.036, 0.012], [0, 0.014]], 12));
      onyx(b, ONYXPALE);
      b.move(0.01, 0.17, 0.15, () => b.ball(0.045, 0.045, 0.045, { detail: 1 }));
      gilt(b);
      b.move(0.01, 0.17, 0.15, () => b.lathe([[0.045, -0.006], [0.05, 0], [0.045, 0.006]], 12));
      for (const [x, z, s] of [[-0.36, -0.2, 0.08], [0.36, -0.2, 0.085]]) aloe(b, x, 0.05, z, s);
    },
  };
};

// -------------------------------------------------------------- marché

/** Les deux étals, à la place du premier marché, tournés vers le milieu : `side` vaut -1 à gauche, 1 à droite. */
const stalls = (b: Builder, draw: (side: number) => void): void => {
  b.move(-0.47, 0, 0.115, () => b.turn(1.02, () => draw(-1)));
  b.move(0.475, 0, 0.1, () => b.turn(-1.02, () => draw(1)));
};
/** Un fil qui pend entre deux points. */
const slack = (from: Vec3, to: Vec3, sag: number) => (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; };
/** Les fanions tendus du marché, d'un point haut à un étal. */
const garland = (b: Builder, from: Vec3, to: Vec3, sag: number, n: number, rope: () => void = () => b.use(ROPE, { vary: 0 })): void => {
  const at = slack(from, to, sag);
  rope();
  b.tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.005, 3);
  for (let k = 0; k < n; k++) {
    const [p, q] = [at((k + 0.14) / n), at((k + 0.86) / n)];
    const m: Vec3 = [(p[0] + q[0]) / 2, Math.min(p[1], q[1]) - 0.07, (p[2] + q[2]) / 2];
    for (const t of [[p, m, q], [q, m, p]]) { if (k % 2) cream(b, 0.03); else team(b, 0.03); b.face(t); }
  }
};
/** La monnaie du volcan : des coquillages enfilés. */
const cowries = (b: Builder, from: Vec3, to: Vec3, sag: number, n: number, s = 1): void => {
  const at = slack(from, to, sag);
  b.use(ROPE, { vary: 0 }).tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.0045, 3);
  for (let k = 0; k < n; k++) b.use(['#f6cdb8', '#fff1dc', '#e9a88f'][k % 3], { vary: 0.04 }).move(...at((k + 0.5) / n), () => b.ball(0.017 * s, 0.021 * s, 0.013 * s, { detail: 0 }));
};
/** Le soufre en tas, et des lames noires plantées à côté : ce que le volcan vend de tout temps. */
const brimstone = (b: Builder, x: number, y: number, z: number, n = 7): void => {
  heap(b, x, z, 0.055, n, 0.026, [SULPHUR, '#f5dd74', '#d8b03a'], y);
};

/** Bronze : une halle à degrés. Quatre fûts de basalte trapus portent une dalle d'où le bronze a coulé ; trois niches de braise au fond. */
const basaltstoa = (): Partial<Craft> => {
  const [z0, floor, front, eave, deck, top] = [-0.385, 0.062, -0.21, 0.455, 0.545, 0.77];
  const PALE = mix(BASALT[2], EDGE, 0.35);
  const stall = (b: Builder): void => {
    for (const s of [-1, 1]) {
      column(b, s * 0.235, 0.16, 0.415, 0.031, { lean: 0, sides: 7 });
      column(b, s * 0.225, -0.125, 0.6, 0.034, { lean: 0, sides: 5 });
      b.use(BASALT[1], { vary: 0.06 }).move(s * 0.14, 0, 0, () => b.lathe([[0.068, -0.1], [0.064, 0.13], [0.056, 0.156]], 7, { smooth: false, spin: s }));
    }
    b.use(PALE, { vary: 0.04 }).move(0, 0.156, 0, () => b.box(0.43, 0.026, 0.2, { bevel: 0.007 }));
    awning(b, 0.46, [0.612, -0.15], [0.432, 0.19], 5, 1.1, 0.02);
  };
  return {
    seed: 7112,
    base: (b) => {
      cinders(b, 0.772, 0.6, 8);
      b.move(0, 0, z0, () => {
        mastaba(b, 0.945, 0.425, 0, floor - 0.012, 0.007, 1, 0.19, { sink: 0.25, skip: (_, __, s) => s === 2 });
        b.use('#9c8578', { vary: 0.02 });
        loft(b, oblong(0.95, 0.43, 0.02), [[0, floor - 0.014], [0, floor]]);
      });
      // Une margelle de dalles autour de la source.
      b.move(0, 0, 0.13, () => flags(b, () => 0.3, [[0.52, 0.97, 11]], (k) => b.use(k % 4 === 2 ? '#8f8084' : pick(b, BASALT), { vary: 0.07 }), 0.04));
      for (const [x, z, h, r] of [[0.7, -0.22, 0.34, 0.05], [0.645, -0.35, 0.62, 0.056], [-0.7, -0.2, 0.46, 0.052], [-0.65, -0.34, 0.86, 0.058]]) column(b, x, z, h, r);
    },
    walls: (b) => {
      const bays = [[-0.29, 0.15, 0.29], [0, 0.26, 0.33], [0.29, 0.15, 0.29]] as const;
      b.move(0, 0, -0.515, () => mastaba(b, 0.84, 0.15, floor, eave, 0.03, 3, 0.17, { skip: (x, y, s) => s === 0 && y < 0.36 && bays.some(([c, w]) => Math.abs(x - c) < w * 0.6), on: (_, s) => {
        if (!s) for (const [x, w, h] of bays) b.move(x, 0.002, 0.03, () => { ember(b, trapeze(w, h)); surround(b, trapeze(w, h), 0.026, 0.018, () => b.use(PALE, { vary: 0.05 })); });
      } }));
      for (const x of [-0.41, -0.155, 0.155, 0.41]) {
        column(b, x, front, eave, 0.048, { from: floor - 0.02, lean: 0, sides: Math.abs(x) > 0.3 ? 8 : 7 });
        b.use(BRASS, { glow: 1, vary: 0.02 }).move(x, 0, front, () => b.lathe([[0.046, eave - 0.062], [0.058, eave - 0.055], [0.058, eave - 0.03], [0.047, eave - 0.022]], 8));
      }
      // La dalle, ses plaques au joueur, ses coulures, ses cornes.
      b.use(BASALT[0], { vary: 0.02 }).move(0, 0, z0, () => loft(b, oblong(0.97, 0.46, 0.012), [[-0.012, eave - 0.002], [0.008, eave + 0.012], [0.008, deck - 0.014], [-0.006, deck]]));
      b.use(PALE, { vary: 0.03 }).move(0, 0, z0, () => loft(b, oblong(0.97, 0.46, 0.012), [[0.004, deck - 0.02], [0.018, deck - 0.012], [0.018, deck + 0.004], [-0.004, deck + 0.012], [-0.04, deck + 0.012]]));
      for (let k = 0; k < 13; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02 }).move((k - 6) * 0.07, eave + 0.014, z0 + 0.239, () => plate(b, box(0.058, 0.05), 0.005));
      pour(b, (u, v) => [(u - 0.5) * 0.94, lerp(eave, eave + 0.02, v), z0 + 0.236], 6, 4.4, { v: 0, r: 0.0115 });
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        const at = (f: number, h: number): Vec3 => [x * (0.455 + f), deck + h, z0 + z * (0.2 + f * 0.7)];
        b.use(BASALT[2], { vary: 0.05 }).tube([at(0, -0.01), at(0.012, 0.055), at(0.036, 0.1)], [0.032, 0.025, 0.017], 5);
        b.use(BRASS, { glow: 1, vary: 0.02 }).tube([at(0.034, 0.095), at(0.056, 0.14)], [0.019, 0.003], 5);
      }
    },
    roof: (b) => {
      // Le second degré, son collier au joueur ; la balance s'y pose.
      b.move(0, 0, -0.45, () => {
        mastaba(b, 0.6, 0.2, deck, top, 0.05, 2, 0.14, { on: (_, s, face) => frieze(b, face, 0.36, 0.92, s % 2 ? 4 : 8, 0.03, 0.2) });
        terrace(b, 0.6, 0.2, top, { h: 0.04 });
      });
      stalls(b, () => stall(b));
    },
    trade: (b) => {
      b.move(0, 0, 0.13, () => bath(b, round(0.115, 11, 0.2).map(([x, z], k): Flat => [x * (1 + 0.1 * Math.sin(k * 2)), z * (1 + 0.1 * Math.cos(k * 3))]), () => b.use(SCORIA[0], { vary: 0.09 }), { h: 0.075, wide: 0.034, sulphur: 3, bubbles: 3 }));
      brimstone(b, -0.27, 0.035, -0.09, 5);
      for (const [x, z, h, q] of [[0.25, -0.09, 0.17, 0.02], [0.3, -0.07, 0.12, 0.03], [0.21, -0.06, 0.1, -0.02]]) shard(b, [x, 0.02, z], [x + q, h, z + 0.01], 0.027);
    },
    decor: (b) => {
      for (const s of [-1, 1]) garland(b, [0, 1.1, -0.43], s < 0 ? [-0.62, 0.46, 0.36] : [0.625, 0.46, 0.345], 0.07, 8);
      for (const s of [-1, 1]) cowries(b, [s * 0.36, eave - 0.03, -0.155], [s * 0.2, eave - 0.03, -0.155], 0.05, 4, 1.25);
    },
  };
};

/** Médiéval : une halle forte. Trois arcs brisés aux joints rouges, une plate-forme crénelée, l'étage entre deux pignons à redents. */
const blackHall = (): Partial<Craft> => {
  const [z0, w, d, floor, deck, eave, ridge] = [-0.36, 0.84, 0.43, 0.062, 0.5, 0.79, 1.09];
  const PALE = '#a5968f';
  const stall = (b: Builder): void => {
    for (const s of [-1, 1]) for (const [x, z, y] of [[0.235, 0.16, 0.43], [0.225, -0.125, 0.612]]) b.use(z > 0 ? BASALT[2] : BASALT[0], { vary: 0.04 }).move(s * x, 0, z, () => b.lathe([[0.04, -0.2], [0.036, 0.065], [0.023, 0.075], [0.022, y - 0.03], [0.036, y]], 5, { smooth: false, spin: s }));
    // Le comptoir : des blocs noirs, les joints rouges entre eux, une dalle claire.
    b.use(SEAM, { glow: 3, vary: 0 }).move(0, -0.1, 0, () => b.box(0.4, 0.255, 0.16, { bevel: 0 }));
    for (let k = 0; k < 5; k++) b.use(BASALT[k % 4], { vary: 0.06 }).move(k < 3 ? (k - 1) * 0.134 : (k - 3.5) * 0.2, k < 3 ? 0.01 : 0.086, 0, () => b.box(k < 3 ? 0.126 : 0.192, 0.069, 0.172, { bevel: 0 }));
    b.use(PALE, { vary: 0.03 }).move(0, 0.156, 0, () => b.box(0.43, 0.026, 0.2, { bevel: 0.007 }));
    awning(b, 0.46, [0.612, -0.15], [0.432, 0.19], 5, 1.1, 0.02);
  };
  return {
    seed: 7113,
    base: (b) => {
      ward(b, 0.775, 0.6, { from: 0.3 });
      b.move(0, 0, z0, () => {
        b.use(BASALT[1], { vary: 0.02 });
        loft(b, oblong(w + 0.05, d + 0.05, 0.02), [[0.004, -0.3], [0, 0.045]], false);
        b.use(PALE, { vary: 0.02 });
        loft(b, oblong(w + 0.05, d + 0.05, 0.02), [[0.008, 0.043], [0.008, 0.055], [-0.006, floor]]);
      });
    },
    walls: (b) => b.move(0, 0, z0, () => {
      hollow(b, w, d, floor, deck, 3, 0.23, redjoint);
      walls(b, w, d, (_, side) => { for (const x of side === 2 ? [-0.2, 0.2] : [0]) b.move(x, 0.2, 0.018, () => lancet(b, 0.075, 0.2)); }, [1, 2, 3]);
      // Au fond, trois foyers.
      for (const [x, q, h] of [[-0.28, 0.13, 0.24], [0, 0.2, 0.3], [0.28, 0.13, 0.24]]) b.move(x, floor, -d / 2 + 0.034, () => ember(b, ogive(q, h, 3)));
      b.move(0, 0, d / 2, () => {
        arcade(b, [[-0.365, -0.2], [-0.145, 0.145], [0.2, 0.365]], floor, deck, (q) => ogive(q, q > 0.2 ? 0.335 : 0.28, 4), 0.05, () => b.use(BASALT[0], { vary: 0.03 }), (k) => b.use(k % 2 ? SCORIA[0] : PALE, { vary: 0.04 }), 0.024);
        seams(b, [[-0.42, 0.43, -0.2, 0.43], [0.2, 0.43, 0.42, 0.43], [-0.34, 0.43, -0.34, 0.5], [0.34, 0.43, 0.34, 0.5], [-0.23, 0.36, -0.23, 0.43], [0.23, 0.36, 0.23, 0.43]], 0.004);
        for (const x of [-0.3925, -0.1725, 0.1725, 0.3925]) {
          b.use(BASALT[1], { vary: 0.05 }).move(x, floor, -0.025, () => b.box(0.056, deck - floor, 0.05, { bevel: 0 }));
          b.use(BASALT[2], { vary: 0.05 }).move(x, 0, 0.012, () => b.lathe([[0.036, floor], [0.034, floor + 0.035], [0.023, floor + 0.045], [0.022, 0.29], [0.036, 0.335], [0, 0.35]], 5, { smooth: false, spin: x * 9 }));
        }
      });
      // La plate-forme et ses créneaux.
      b.use(BASALT[1], { vary: 0.03 });
      loft(b, oblong(w, d, 0.012), [[0, deck - 0.012], [0.034, deck + 0.004], [0.034, deck + 0.034], [0.012, deck + 0.036], [-0.02, deck + 0.036]]);
      walls(b, w + 0.066, d + 0.066, (len, side) => { if (side) merlons(b, len, deck + 0.034, side % 2 ? 2 : 4, 0.05, 0.04); else for (const s of [-1, 1]) b.move(s * 0.34, 0, 0, () => merlons(b, 0.23, deck + 0.034, 2, 0.05, 0.04)); });
      // L'étage.
      mastaba(b, 0.62, 0.27, deck + 0.03, eave, 0.012, 2, 0.2, { ...redjoint, on: (_, side) => { for (const x of side ? [] : [-0.21, 0, 0.21]) b.move(x, deck + 0.085, 0.02, () => lancet(b, 0.065, 0.14)); } });
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = slopes(0.62, 0.42, eave - 0.03, ridge, 0.02);
        for (const s of roof) tiles(b, s, { rows: 4, wide: 0.1, tip: 0.55, under: '#3a2a33', paint: glazed(b, GLAZE, 2) });
        coping(b, (f) => [lerp(-0.29, 0.29, f), ridge + 0.01, 0], 5, 0.03, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
        // Les pignons à redents.
        for (const s of [-1, 1]) b.move(s * 0.325, 0, 0, () => b.turn((s * Math.PI) / 2, () => {
          for (let k = 0; k < 4; k++) {
            const [q, a, c] = [0.4 - k * 0.1, eave - 0.05 + k * 0.095, eave + 0.045 + k * 0.095];
            b.use(BASALT[k % 2 ? 2 : 0], { vary: 0.05 }).move(0, a, 0, () => b.box(q, c - a + 0.004, 0.056, { bevel: 0 }));
            for (const e of k < 3 ? [-1, 1] : [0]) b.use('#b3a49c', { vary: 0.04 }).move(e * (q / 2 - 0.022), c, 0, () => b.box(e ? 0.068 : 0.13, 0.018, 0.08, { bevel: 0 }));
          }
          seams(b, [[-0.19, 0.835, 0.19, 0.835], [-0.14, 0.93, 0.14, 0.93], [-0.09, 1.025, 0.09, 1.025], [-0.07, 0.74, -0.07, 0.835], [0.07, 0.74, 0.07, 0.835], [0, 0.835, 0, 0.93], [0, 1.025, 0, 1.11]], 0.031);
        }));
        // Deux échauguettes aux angles.
        for (const s of [-1, 1]) b.move(s * 0.425, 0, d / 2 + 0.005, () => {
          b.use(BASALT[0], { vary: 0.03 }).lathe([[0.01, 0.29], [0.04, 0.35], [0.066, 0.4], [0.06, 0.42], [0.06, 0.62]], 8, { smooth: false });
          b.use(SEAM, { glow: 3, vary: 0 }).lathe([[0.062, 0.455], [0.062, 0.464]], 8, { smooth: false });
          for (const a of [0, s * 1.3]) b.turn(a, () => b.move(0, 0.485, 0.0595, () => b.use('#ff8a3a', { glow: 2, vary: 0 }).face(flat(ogive(0.032, 0.09, 2), 0.004))));
          tiles(b, crown({ rx: 0.094, low: 0.6, high: 0.88, belly: -0.07 }), { rows: 3, wide: 0.1, tip: 0.5, closed: true, under: '#3a2a33', paint: ringed(b, GLAZE, [0], [1]) });
          b.use(BRASS, { glow: 1 }).move(0, 0.86, 0, () => b.lathe([[0.016, -0.02], [0.012, 0.03], [0, 0.09]], 5));
        });
      });
      // Le porche où l'on pèse, sous un petit toit vernissé.
      b.move(0, 0, -0.085, () => b.turn(Math.PI / 2, () => {
        for (const s of slopes(0.27, 0.42, 0.44, 0.665, 0.012)) tiles(b, s, { rows: 3, wide: 0.088, tip: 0.5, under: '#3a2a33', paint: (row) => (row === 1 ? team(b, 0) : b.use(pick(b, GLAZE), { vary: 0.05 })) });
        coping(b, (f) => [lerp(-0.14, 0.1, f), 0.672, 0], 2, 0.024, (k) => b.use(SCORIA[k % 2 ? 0 : 2], { vary: 0.05 }));
      }));
      stalls(b, () => stall(b));
    },
    trade: (b) => {
      b.move(0, 0, 0.2, () => bath(b, round(0.1, 8, 0.4), () => b.use(PALE, { vary: 0.05 }), { h: 0.085, wide: 0.032, sulphur: 0, bubbles: 3 }));
    },
    decor: (b) => {
      for (const s of [-1, 1]) {
        garland(b, [s * 0.1, 1.07, z0 + 0.04], s < 0 ? [-0.61, 0.46, 0.36] : [0.61, 0.46, 0.345], 0.07, 8);

      }
    },
  };
};

/** Industriel : trois voûtes de cuivre rouge sur une façade de brique de lave ; la vapeur de la terre monte par les côtés et siffle au faîte. */
const steamArcade = (): Partial<Craft> => {
  const [z0, w, d, floor, spring, r] = [-0.35, 0.9, 0.53, 0.09, 0.6, 0.235];
  const [zf, zb] = [-0.115, -0.585];
  const PALE = '#b3a49c';
  const brick = (b: Builder) => (): void => void b.use(LAVABRICK, { vary: 0.012 });
  /** Des briques d'un autre ton sur un pan de mur. */
  const speckle = (b: Builder, len: number, y0: number, y1: number, share: number): void => {
    for (let k = 0; k < Math.floor((y1 - y0) / 0.032); k++) for (let i = 0; i < Math.round(len / 0.066); i++) if (b.random() < share) b.use(pick(b, BAKED), { vary: 0.05 }).face(flat(box(0.058, 0.025, ((i + 0.5 + (k % 2) * 0.4) * 0.066 - len / 2) * 0.96, y0 + k * 0.032 + 0.003), 0.004));
  };
  const stall = (b: Builder): void => {
    for (const s of [-1, 1]) for (const [x, z, y] of [[0.235, 0.17, 0.42], [0.225, -0.14, 0.6]]) {
      b.use(REDCOPPER, { glow: 1, vary: 0.02 }).move(s * x, 0, z, () => b.lathe([[0.017, -0.2], [0.017, y]], 7));
      b.use(FLANGE, { vary: 0.02 }).move(s * x, 0, z, () => { b.lathe([[0.034, -0.1], [0.034, 0.035], [0.017, 0.045]], 7); });
      b.use(BRASS, { glow: 1, vary: 0 }).move(s * x, y + 0.012, z, () => b.ball(0.024, 0.022, 0.024, { detail: 0 }));
    }
    // L'auvent en quart de cylindre.
    const hood: Spot = (u, v) => [(u - 0.5) * 0.46 * lerp(1.1, 1, v), 0.43 + Math.sin(v * 1.571) * 0.18, lerp(0.2, -0.16, v ** 1.2)];
    const paint = (i: number): void => { if (i % 2) cream(b, 0.004); else team(b, 0.004); };
    cloth(b, hood, 7, 4, paint);
    for (let i = 0; i < 7; i++) { const [p, q] = [hood(i / 7, 0), hood((i + 1) / 7, 0)]; const m: Vec3 = [(p[0] + q[0]) / 2, p[1] - 0.045, p[2] + 0.004]; paint(i); b.face([p, m, q]).face([q, m, p], 0.85); }
    b.use(LAVABRICK, { vary: 0.012 });
    loft(b, oblong(0.4, 0.17, 0.012), [[0, -0.1], [0, 0.15]], false);
    for (const a of [0, Math.PI]) b.turn(a, () => b.move(0, 0, 0.085, () => speckle(b, 0.38, 0.02, 0.14, 0.4)));
    b.use(COPPERY[2], { glow: 1, vary: 0.02 });
    loft(b, oblong(0.43, 0.2, 0.03), [[-0.012, 0.146], [0.004, 0.152], [0.004, 0.174], [-0.004, 0.18]]);
  };
  return {
    seed: 7114,
    base: (b) => {
      yard(b, 0.775, 0.6, { from: 0.32 });
      b.move(0, 0, z0, () => {
        b.use(LAVABRICK, { vary: 0.012 });
        loft(b, oblong(w, d, 0.02), [[0, -0.3], [0, 0.062]], false);
        b.use(PALE, { vary: 0.02 });
        loft(b, oblong(w, d, 0.02), [[0, 0.058], [0.012, 0.062], [0.012, 0.082], [0.004, floor]]);
      });
      for (let k = 0; k < 12; k++) if (Math.abs(k - 5.5) > 2) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02 }).move((k - 5.5) * 0.076, 0.03, z0 + d / 2 + 0.018, () => b.box(0.076, 0.03, 0.022, { bevel: 0 }));
      b.use(PALE, { vary: 0.03 });
      b.move(0, -0.1, z0 + d / 2 + 0.03, () => b.box(0.3, 0.162, 0.06, { bevel: 0.008 }));
      b.move(0, -0.1, z0 + d / 2 + 0.085, () => b.box(0.34, 0.135, 0.07, { bevel: 0.008 }));
    },
    walls: (b) => {
      const fan = (q: number, n = 9): Flat[] => Array.from({ length: n + 1 }, (_, k): Flat => [Math.cos((k / n) * Math.PI) * q, spring + Math.sin((k / n) * Math.PI) * q]);
      b.move(0, 0, (zf + zb) / 2, () => walls(b, 0.86, zf - zb, (len, side) => {
        brick(b)();
        b.face(flat(box(len, 0.43 - floor, 0, floor)));
        b.use('#7a4238', { vary: 0.02 }).face(flat(box(len - 0.03, 0.43 - floor, 0, floor), -0.03).reverse());
        speckle(b, len - 0.04, floor + 0.01, 0.42, 0.15);
        for (const x of side === 2 ? [-0.32, 0, 0.32] : [-0.12, 0.12]) b.move(x, 0.27, 0.004, () => oriel(b, 0.09, 0.18));
        if (side !== 2) return;
        brick(b)();
        b.face(flat(box(r * 2, spring - 0.42, 0, 0.42)));
        b.use('#d8501f', { glow: 2, vary: 0 }).face(flat(fan(r * 0.9), 0.02));
        b.use(FLANGE, { vary: 0 });
        for (const x of [-0.1, 0, 0.1]) b.face(flat(box(0.009, Math.sqrt((r * 0.9) ** 2 - x * x), x, spring), 0.023));
        b.use(PALE, { vary: 0.03 }).move(0, spring - 0.016, 0.012, () => b.box(r * 2 + 0.04, 0.028, 0.03, { bevel: 0 }));
      }, [1, 2, 3]));
      b.use('#d8501f', { glow: 2, vary: 0 }).move(0, 0, zb + 0.034, () => { for (const [x, q, h] of [[-0.33, 0.11, 0.2], [0, 0.24, 0.32], [0.33, 0.11, 0.2]]) b.face(flat(arch(q, h, 6, x, floor))); });
      // La façade : une grande baie, deux petites, leurs claveaux de basalte.
      b.move(0, 0, zf, () => {
        const stone = (k: number): void => void b.use(k % 2 ? PALE : BASALT[2], { vary: 0.04 });
        arcade(b, [[-0.395, -0.268], [0.268, 0.395]], floor, 0.43, (q) => arch(q, 0.27, 6), 0.045, brick(b), stone, 0.02);
        arcade(b, [[-0.192, 0.192]], floor, spring, (q) => arch(q, 0.45, 10), 0.045, brick(b), stone, 0.028);
        for (const s of [-1, 1]) {
          brick(b)();
          b.move(s * 0.23, floor, -0.0225, () => b.box(0.076, spring - floor, 0.045, { bevel: 0 }));
          b.move(s * 0.4125, floor, -0.0225, () => b.box(0.036, 0.43 - floor, 0.045, { bevel: 0 }));
          b.use(BASALT[1], { vary: 0.04 }).move(s * 0.23, floor, -0.016, () => b.box(0.088, 0.075, 0.062, { bevel: 0 }));
          b.move(s * 0.23, 0.36, 0.002, () => gauge(b, 0.042, s < 0 ? 0.5 : 0.75));
        }
        b.use(PALE, { vary: 0.03 }).move(0, spring - 0.016, -0.014, () => b.box(r * 2 + 0.05, 0.03, 0.064, { bevel: 0 }));
        // L'éventail de braise, sous la voûte.
        b.use('#d8451a', { glow: 2, vary: 0 }).face(flat(fan(r * 0.92), 0.004));
        b.use('#ffab4e', { glow: 2, vary: 0 }).face(flat(fan(r * 0.55), 0.007));
        b.use(FLANGE, { vary: 0 });
        for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; const [c, e] = [Math.cos(a), Math.sin(a)]; b.face([[e * 0.005, spring - c * 0.005, 0.01], [c * r * 0.92 + e * 0.005, spring + e * r * 0.92 - c * 0.005, 0.01], [c * r * 0.92 - e * 0.005, spring + e * r * 0.92 + c * 0.005, 0.01], [-e * 0.005, spring + c * 0.005, 0.01]]); }
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        b.turn(Math.PI / 2, () => {
          const nave = barrelroof(0.506, 0.5, spring, r);
          copperroof(b, nave, 5, 8, { ribs: 4 });
          saddle(b, nave, 0.4, 0.8, 6, 0.018, 0.08);
        });
        for (const s of [-1, 1]) {
          b.move(s * 0.35, 0, 0, () => b.turn(Math.PI / 2, () => copperroof(b, barrelroof(0.506, 0.24, 0.425, 0.13), 4, 5, { ribs: 2 })));
          b.move(s * 0.35, 0.545, -0.1, () => { relief(b, 0.95, false); puff(b, s * 0.05, 0.1, 0.01, 0.7); });
        }
      });
      stalls(b, () => stall(b));
    },
    trade: (b) => {
      // Deux conduites montent du sol aux voûtes ; derrière, la tête du puits.
      for (const s of [-1, 1]) {
        pipe(b, [[s * 0.468, -0.1, -0.07], [s * 0.468, 0.4, -0.07], [s * 0.4, 0.53, -0.12]], 0.024, { flanges: [0.32, 0.8] });
      }
      b.move(0.3, 0, -0.64, () => {
        b.use(FLANGE, { vary: 0.03 }).lathe([[0.07, -0.3], [0.07, 0.06], [0.036, 0.09]], 8);
        b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[0.036, 0.08], [0.036, 0.9], [0.047, 0.92], [0.047, 0.97], [0.026, 0.975], [0, 0.94]], 8);
        b.use(WHITE, { tint: 1, vary: 0 }).lathe([[0.038, 0.76], [0.041, 0.765], [0.041, 0.86], [0.038, 0.865]], 8);
        puff(b, 0, 0.98, 0, 1.2);
      });
      // La cuve d'eau chaude, son robinet.
      b.move(0, 0, 0.19, () => { bath(b, round(0.1, 13), () => b.use(REDCOPPER, { glow: 1, vary: 0.02 }), { h: 0.09, wide: 0.024, sulphur: 0, bubbles: 5 }); });
    },
    decor: (b) => {
      for (const s of [-1, 1]) {
        lamppost(b, s * 0.33, 0.605, 0.32);
        garland(b, [s * 0.09, 0.92, zf + 0.03], s < 0 ? [-0.61, 0.46, 0.36] : [0.61, 0.46, 0.345], 0.06, 8, () => b.use(FLANGE, { vary: 0 }));
      }
    },
  };
};

/** Un parasol-volcan : un cône à grand bord rayé au joueur, la braise dans son cratère, le dessous corail. */
const volcanohat = (b: Builder, r: number, y: number, h: number, o: { mouth?: number; gores?: number; around?: number; longs?: readonly number[]; stem?: number } = {}): void => {
  const { mouth = r * 0.3, gores = 10, around = 16, longs = [0.1, 0.36, 0.2, 0.46], stem } = o;
  const line = (v: number): Flat => [lerp(r, mouth, Math.sin(clamp(v, 0, 1) * 1.571) ** 0.8), y + h * clamp(v, 0, 1) ** 1.5];
  if (stem !== undefined) b.use(CREAM, { vary: 0.01 }).lathe([[r * 0.24, stem], [r * 0.11, stem + 0.05], [r * 0.08, lerp(stem, y, 0.6)], [r * 0.15, y - 0.01], [r * 0.36, y + h * 0.18]], 8);
  b.use(CORAL, { vary: 0.01 }).lathe([[mouth * 0.7, y + h * 0.5], [r * 0.7, y + 0.012], [r, y]], around);
  b.use(CREAM, { vary: 0 }).lathe([[r * 1.0, y - 0.003], [r * 1.035, y + 0.012], [r * 0.98, y + 0.018]], around);
  b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 }).lathe([0, 0.25, 0.6, 1].map(line), around);
  streaks(b, (u, v) => { const [q, e] = line(v); return [Math.sin(u * TAU) * q, e, Math.cos(u * TAU) * q]; }, gores, longs, 0.98, 0.007);
  const top = y + h;
  b.use(CREAM, { vary: 0 }).lathe([[mouth * 0.95, top - 0.004], [mouth * 1.16, top + 0.004], [mouth * 1.16, top + mouth * 0.32], [mouth * 0.82, top + mouth * 0.3]], 13);
  b.use('#ff7a2a', { glow: 2, vary: 0 }).lathe([[mouth * 0.88, top + mouth * 0.22], [mouth * 0.5, top + mouth * 0.5], [0, top + mouth * 0.62]], 10);
};
/** Atomique : trois parasols-volcans de hauteurs inégales au-dessus d'un mur de verre teinté ; le pylône sort du cratère de droite. */
const hatmarket = (): Partial<Craft> => {
  const [z0, floor] = [-0.415, 0.078];
  const kidney = Array.from({ length: 16 }, (_, k): Flat => { const a = (k / 16) * TAU; const q = 0.115 * (1 + 0.24 * Math.cos(a * 2) - 0.16 * Math.sin(a)); return [Math.sin(a) * q * 1.15, Math.cos(a) * q]; });
  const behind = (q: number, y: number, dz = 0): Vec3 => [q * 0.4, y, -0.52 - 0.075 * (1 - q * q) + dz];
  return {
    seed: 7115,
    base: (b) => {
      terrazzo(b, 0.775, { wave: 0.6, bits: 38 });
      b.move(0, 0, z0, () => {
        b.use(CREAM, { vary: 0.01 });
        loft(b, oblong(0.82, 0.41, 0.06, 3), [[0, -0.3], [0, 0.058], [-0.006, 0.066]], false);
        b.use('#a08c92', { vary: 0.01 });
        loft(b, oblong(0.82, 0.41, 0.06, 3), [[-0.006, 0.064], [-0.012, floor]]);
      });
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.01 }).move((k - 4) * 0.074, 0.028, z0 + 0.213, () => b.box(0.074, 0.044, 0.03, { bevel: 0 }));
    },
    walls: (b) => {
      // Le fond, en verre teinté entre des ailettes claires, les rayons devant.
      const n = 10;
      for (let k = 0; k < n; k++) {
        const [p, q] = [(k / n) * 2 - 1, ((k + 1) / n) * 2 - 1];
        const lit = k % 3 === 1;
        b.use([TINTED, '#ffb45a', CORAL][k % 3], { glow: lit ? 2 : 1, vary: 0.02 }).face([behind(q, floor), behind(p, floor), behind(p, 0.43), behind(q, 0.43)]);
        b.use('#7a4a4c', { vary: 0.02 }).face([behind(p, floor, 0.014), behind(q, floor, 0.014), behind(q, 0.43, 0.014), behind(p, 0.43, 0.014)]);
      }
      b.use(CREAM, { vary: 0.01 });
      for (let k = 0; k <= n; k++) { const q = (k / n) * 2 - 1; const [x, , z] = behind(q, 0, 0.004); b.move(x, floor - 0.01, z, () => b.box(0.016, 0.37, 0.036, { bevel: 0 })); }
      b.tube(Array.from({ length: n + 1 }, (_, k) => behind((k / n) * 2 - 1, 0.435, 0.004)), 0.02, 6);
      for (let j = 0; j < 2; j++) {
        b.use(CREAM, { vary: 0.01 }).move(0, 0.2 + j * 0.115, -0.525, () => b.box(0.7, 0.014, 0.07, { bevel: 0 }));
        for (let k = 0; k < 9; k++) b.use([CORAL, SULPHUR, AQUAPALE, CREAM, '#ff8a3a', LILAC][(k * 5 + j * 3) % 6], { glow: 1, vary: 0.03 }).move((k - 4) * 0.074, 0.214 + j * 0.115, -0.505, () => b.box(0.05, 0.05 + b.random() * 0.03, 0.04, { bevel: 0 }));
      }
      // Le comptoir rond, au pied du grand parasol.
      b.move(-0.05, floor, -0.34, () => {
        b.use(LILAC, { vary: 0.01 }).lathe([[0.125, 0], [0.135, 0.015], [0.135, 0.105]], 18);
        b.use(CREAM, { vary: 0 }).lathe([[0.135, 0.1], [0.15, 0.106], [0.15, 0.122], [0.13, 0.128], [0, 0.129]], 18);
        for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.4; b.use([CORAL, SULPHUR, AQUAPALE][k % 3], { vary: 0.03 }).move(Math.sin(a) * 0.1, 0.14, Math.cos(a) * 0.1, () => b.ball(0.024, 0.02, 0.024, { detail: 0 })); }
      });
      for (const [x, z, r, h, c, s] of [[-0.6, -0.42, 0.088, 0.66, AQUAPALE, 1.7], [0.615, -0.4, 0.076, 0.44, LILAC, 1.4]] as const) b.move(x, 0, z, () => {
        cooler(b, r, h, c, { around: 12, band: x < 0, steam: 0, legs: false });
        puff(b, 0, h + 0.02, 0, s);
      });
    },
    roof: (b) => {
      b.move(-0.05, 0, -0.34, () => volcanohat(b, 0.31, 0.7, 0.2, { gores: 12, around: 20, stem: floor }));
      b.move(-0.36, 0, -0.32, () => volcanohat(b, 0.215, 0.49, 0.14, { stem: floor }));
      b.move(0.3, 0, -0.32, () => volcanohat(b, 0.24, 0.52, 0.14, { mouth: 0.085 }));
      stalls(b, (side) => {
        b.move(0, 0, -0.03, () => volcanohat(b, 0.27, 0.42, 0.13, { gores: 12, longs: [0.06, 0.12], mouth: 0.07 }));
        b.use(CREAM, { vary: 0.01 });
        for (const s of [-1, 1]) b.tube([[s * 0.05, -0.1, -0.14], [s * 0.035, 0.3, -0.11], [s * 0.1, 0.44, -0.06]], [0.016, 0.013, 0.013], 6);
        // Le comptoir en haricot.
        const line = oblong(0.44, 0.2, 0.09, 3);
        b.use(CRUST, { vary: 0.01 });
        loft(b, line, [[-0.05, -0.1], [-0.045, 0.03], [-0.012, 0.15]], false);
        b.use(side < 0 ? CORAL : AQUAPALE, { vary: 0.01 });
        loft(b, line, [[-0.012, 0.148], [0.002, 0.154], [0.002, 0.172], [-0.006, 0.18]]);
      });
    },
    trade: (b) => {
      b.move(0, 0, 0.17, () => bath(b, kidney, () => b.use(CREAM, { vary: 0 }), { h: 0.058, wide: 0.026, sulphur: 0, bubbles: 6 }));
    },
    decor: (b) => {
      b.use(CREAM, { vary: 0.01 }).move(-0.63, 0, 0.36, () => b.lathe([[0.045, -0.05], [0.066, 0.075], [0.054, 0.075], [0, 0.06]], 10));
      aloe(b, -0.63, 0.07, 0.36, 0.11);
      garland(b, [-0.34, 0.75, -0.2], [-0.56, 0.45, 0.24], 0.05, 6, () => b.use(CREAM, { vary: 0 }));
      garland(b, [0.36, 0.72, -0.2], [0.57, 0.45, 0.24], 0.05, 6, () => b.use(CREAM, { vary: 0 }));
    },
  };
};

/** Stellaire : une coupe de lave tenue par quatre défenses noires, ouverte en soleil de voiles ; deux voiles plus petites ombragent les étals. */
const lavaSun = (): Partial<Craft> => {
  const [z0, high] = [-0.355, 0.68];
  return {
    seed: 7116,
    base: (b) => {
      lacquer(b, 0.775, { flow: 0.88, wave: 0.6, rings: [[0.3, 0.52, 9], [0.54, 0.76, 14]] });
      b.move(0, 0, z0, () => {
        onyx(b);
        b.lathe([[0.395, -0.3], [0.395, 0.05], [0.385, 0.064], [0, 0.068]], 28);
        gilt(b);
        b.lathe([[0.39, 0.056], [0.4, 0.064], [0.383, 0.071]], 28);
      });
      // La piste des porteurs, à plat : un anneau de dents, un anneau de braise.
      b.move(0, 0, 0.4, () => {
        const flatring = (r0: number, r1: number, y: number, n: number, paint: (k: number) => void): void => { for (let k = 0; k < n; k++) { paint(k); b.face([polar(k / n, r1, y), polar((k + 1) / n, r1, y), polar((k + 1) / n, r0, y), polar(k / n, r0, y)]); } };
        flatring(0.228, 0.24, 0.046, 24, () => gilt(b));
        flatring(0.17, 0.228, 0.045, 24, (k) => b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0 }));
        flatring(0.15, 0.17, 0.046, 24, () => b.use('#ff7a2a', { glow: 2, vary: 0 }));
        b.use(ONYXPALE, { glow: 1, vary: 0.01 }).lathe([[0.15, 0.045], [0, 0.047]], 24);
        b.use(MOLTEN, { glow: 2, vary: 0 }).lathe([[0.04, 0.049], [0, 0.05]], 12);
      });
    },
    walls: (b) => b.move(0, 0, z0, () => {
      const skin: Spot = (u, v) => polar(lerp(0.23, 0.77, u), 0.35 + 0.018 * Math.sin(v * Math.PI), lerp(0.06, 0.35, v));
      shell(b, skin, 14, 2, 0.034, (i) => onyx(b, i % 2 ? ONYX : mix(ONYX, ONYXPALE, 0.35)), () => b.use('#e8682a', { glow: 1, vary: 0.02 }), () => gilt(b));
      kintsugi(b, skin, 4, 0.04, 0.96, 0.0065);
      // L'étagère, une ligne de braise dessous.
      for (let k = 0; k < 12; k++) {
        const [p, q] = [lerp(0.24, 0.76, k / 12), lerp(0.24, 0.76, (k + 1) / 12)];
        b.use(ONYXPALE, { glow: 1, vary: 0 }).face([polar(p, 0.262, 0.222), polar(p, 0.325, 0.222), polar(q, 0.325, 0.222), polar(q, 0.262, 0.222)]);
        gilt(b);
        b.face([polar(q, 0.262, 0.206), polar(p, 0.262, 0.206), polar(p, 0.262, 0.222), polar(q, 0.262, 0.222)]);
      }
      // Quatre défenses, baguées d'or.
      for (const a of [0.13, 0.87, 0.37, 0.63]) {
        const back = a > 0.3 && a < 0.7;
        const path = ([[0.35, back ? 0.33 : 0.03], [0.385, back ? 0.44 : 0.28], [0.36, 0.56], [0.26, 0.64]] as const).map(([r, y]) => polar(a, r, y));
        onyx(b, ONYXPALE);
        b.tube(path, [0.034, 0.028, 0.022, 0.016], 6);
        gilt(b);
        b.move(...path[1], () => b.lathe([[0.027, -0.012], [0.036, -0.008], [0.036, 0.008], [0.027, 0.012]], 7));
      }
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => {
        // La coupe : noire dessous, la lave dedans, une île d'or au milieu.
        onyx(b);
        b.lathe([[0.08, 0.545], [0.2, 0.585], [0.32, 0.64], [0.36, high - 0.006]], 24);
        b.use('#ff7a2a', { glow: 2, vary: 0 }).lathe([[0.3, high - 0.004], [0.2, high + 0.004]], 24);
        b.use('#ffb04a', { glow: 2, vary: 0 }).lathe([[0.2, high + 0.004], [0.12, high + 0.006]], 20);
        gilt(b);
        b.lathe([[0.15, high], [0.15, high + 0.014], [0.135, high + 0.02], [0, high + 0.02]], 18);
        // Douze voiles en soleil, une sur deux au joueur.
        const line = (v: number): Flat => [lerp(0.2, 0.465, v), high + 0.012 + 0.1 * v ** 1.8];
        for (let k = 0; k < 12; k++) {
          const leafy = petal((k + 0.5) / 12, 0.08, line, (v) => 0.66 + 0.34 * Math.sin(v * 2.2) - 0.72 * v ** 6);
          const skin: Spot = (u, v) => leafy(1 - u, v);
          const own = k % 2 === 0;
          shell(b, skin, 2, 4, 0.012, (_, j) => (own ? (j === 3 ? cream(b, 0) : team(b, 0)) : onyx(b, j === 3 ? '#857a90' : ONYXPALE)), () => b.use('#e8a05a', { glow: 1, vary: 0 }), () => gilt(b));
        }
      });
      stalls(b, () => {
        onyx(b);
        b.tube([[0, -0.1, -0.19], [0, 0.2, -0.2], [0, 0.42, -0.17]], [0.026, 0.02, 0.014], 6);
        heatsail(b, [0, 0.4, -0.18], [0, 0.5, 0.24], 0.5, { lean: -0.75, own: (i) => i === 1 || i === 2, mast: 0.01 });
        // Le comptoir : la céramique noire, un fil de braise sous le plateau d'or.
        const pebble = oblong(0.42, 0.19, 0.09, 3);
        onyx(b);
        loft(b, pebble, [[-0.06, -0.1], [-0.05, 0.03], [-0.012, 0.142]], false);
        b.use('#ff7a2a', { glow: 2, vary: 0 });
        loft(b, pebble, [[-0.014, 0.14], [-0.006, 0.146], [-0.006, 0.156]], false);
        onyx(b, ONYXPALE);
        loft(b, pebble, [[-0.006, 0.155], [0.004, 0.16], [0.004, 0.174], [-0.004, 0.182]]);
      });
    },
    decor: (b) => {
      for (const s of [-1, 1]) {
        const at = slack([s * 0.2, high + 0.09, z0 + 0.4], [s * 0.34, 0.52, 0.2], 0.05);
        gilt(b);
        b.tube([0, 0.33, 0.67, 1].map(at), 0.004, 3);
        for (let k = 0; k < 4; k++) { const p = at((k + 0.5) / 4); b.use(k % 2 ? '#ffb04a' : '#ff7a2a', { glow: 2, vary: 0 }).move(p[0], p[1] - 0.02, p[2], () => b.ball(0.016, 0.02, 0.016, { detail: 0 })); }
        crack(b, [[s * 0.2, 0.02], [s * 0.27, 0.05], [s * 0.36, 0.06]], 0.02, { y: 0.045, lips: () => gilt(b), lip: 0.008 });
      }
    },
  };
};

// -------------------------------------------------------------- savoir

/** Un savoir garde ses instruments ; le soleil de la prairie devient une bombe de lave, qui éclaire. `keep` garde aussi le petit décor. */
const learned = (age: number, made: Partial<Craft>, more: Record<string, string> = {}, keep = false): Change => (plain) => {
  const [gold, ray] = ['#f3b53a', mix('#f3b53a', '#fff0b8', 0.45)];
  const dyed = (b: Builder, draw: () => void): void => recast(b, (c, s) => (c === gold ? ['#ff7a22', { ...s, glow: 2 }] : c === ray || c === '#ffd873' ? ['#ffbf4a', { ...s, glow: 2 }] : [c, s]), () => volcanic(b, draw, { ...AGED[age], ...more }));
  return { ...made, trade: (b) => { dyed(b, () => plain.trade(b)); made.trade?.(b); }, ...(keep ? { decor: (b: Builder) => { dyed(b, () => plain.decor(b)); made.decor?.(b); } } : {}) };
};
/** La table du savoir, la même depuis la pierre : l'obsidienne, la rose gravée à la lave. */
const lavatable = (b: Builder, r: number, h: number, o: { n?: number; foot?: number; rough?: number; side?: () => void; top?: () => void } = {}): void => {
  const { n = 11, foot = -0.2, rough = 0.03, side = () => b.use('#2f2739', { vary: 0.12, glow: 1 }), top = () => b.use('#241d2e', { vary: 0.02, glow: 1 }) } = o;
  side();
  b.lathe([[r * 1.02, foot], [r * 1.05, h * 0.35], [r, h - 0.014], [r * 0.93, h]], n, { smooth: false, rough });
  top();
  b.lathe([[r * 0.95, h], [0, h + 0.002]], n);
  const y = h + 0.005;
  b.use('#ff8a2a', { glow: 2, vary: 0 });
  b.lathe([[r * 0.8, y], [r * 0.7, y]], 16).lathe([[r * 0.33, y], [r * 0.24, y]], 12).lathe([[r * 0.13, y], [0, y]], 7);
  for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.face([[r * 0.085, y, r * 0.4], [-r * 0.085, y, r * 0.4], [0, y, r * 0.66]]));
};
/** Un profil `[rayon, hauteur]` mené le long d'un croissant, du pied du dehors au pied du dedans ; `cap` ferme les deux bouts. */
const sweep = (b: Builder, line: (u: number) => readonly Flat[], u0: number, u1: number, n: number, paint: (j: number, i: number) => void, cap?: () => void): void => {
  const rows = Array.from({ length: n + 1 }, (_, i) => { const u = lerp(u0, u1, i / n); return line(u).map(([r, y]) => polar(u, r, y)); });
  for (let i = 0; i < n; i++) for (let j = 0; j < rows[0].length - 1; j++) { paint(j, i); b.face([rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]); }
  if (cap) { cap(); b.face(rows[0]).face([...rows[n]].reverse()); }
};
/** Dessine à `u` tours, au rayon `r`, le dos au centre ; `inward` se tourne vers la cour. */
const about2 = (b: Builder, u: number, r: number, y: number, draw: () => void, inward = false): void => void b.turn(u * TAU, () => b.move(0, y, r, () => (inward ? b.turn(Math.PI, draw) : draw())));
/** La carte du ciel sur son chevalet : des étoiles, et la montagne qui fume. */
const starchart = (b: Builder, w: number, h: number, frame: () => void, dye: string): void => void b.pitch(-0.16, () => {
  frame();
  for (const s of [-1, 1]) b.tube([[s * w * 0.56, -0.05, 0.01], [s * w * 0.53, h + 0.06, 0]], 0.012, 5);
  for (const y of [0.05, h + 0.02]) b.tube([[-w * 0.6, y, 0], [w * 0.6, y, 0]], 0.01, 4);
  b.use(dye, { vary: 0.02 }).face(flat(box(w, h - 0.03, 0, 0.05), 0.008)).face(flat(box(w, h - 0.03, 0, 0.05), -0.004).reverse());
  b.use('#ff8a2a', { glow: 2, vary: 0 }).face(flat([[-w * 0.3, 0.085], [w * 0.3, 0.085], [w * 0.06, h * 0.45], [-w * 0.06, h * 0.45]], 0.011));
  b.use('#ffe7a6', { glow: 3, vary: 0 });
  for (const [x, y] of [[-0.32, 0.82], [-0.12, 0.7], [0.1, 0.85], [0.3, 0.68], [0.34, 0.45], [-0.36, 0.52]]) b.face(flat([[x * w - 0.011, y * h], [x * w, y * h - 0.014], [x * w + 0.011, y * h], [x * w, y * h + 0.014]], 0.011));
});

/** Bronze : une galerie de basalte en fer à cheval, sa terrasse bordée de scorie ; les signes dorment dans des niches de braise. */
const signhouse = (): Partial<Craft> => {
  const [u0, u1, floor] = [0.165, 0.835, 0.06];
  const eave = (u: number): number => 0.42 + 0.17 * Math.sin(((u - u0) / (u1 - u0)) * Math.PI);
  const wall: Spot = (u, v) => { const t = lerp(u0, u1, u); return polar(t, lerp(0.692, 0.655, v), v * eave(t)); };
  const PALE = mix(BASALT[2], EDGE, 0.35);
  return {
    seed: 7122,
    base: (b) => {
      cinders(b, 0.722, 0.9, 9);
      sweep(b, () => [[0.69, 0.02], [0.69, floor], [0.4, floor], [0.4, 0.0]], u0 - 0.01, u1 + 0.01, 16, (j) => b.use(j === 1 ? '#9c8578' : PALE, { vary: 0.04 }), () => b.use(PALE, { vary: 0 }));
      lavatable(b, 0.168, 0.1);
      // Trois filets de lave nourrissent la table.
      for (const u of [0.03, 0.3, 0.7]) crack(b, [0.17, 0.23, 0.3, 0.37].map((r, k): Flat => { const s = polar(u + [0, 0.012, 0.004, 0.022][k], r); return [s[0], s[2]]; }), 0.03, { y: 0.042, rocks: false, lip: 0.012 });
    },
    walls: (b) => {
      sweep(b, (u) => [[0.715, -0.28], [0.655, eave(u)], [0.6, eave(u)], [0.6, floor]], u0, u1, 18, (j) => b.use(j === 2 ? '#6b4a46' : JOINT, { vary: 0.02 }));
      stones(b, wall, 3, 0.17);
      frieze(b, (u, v) => wall(u, v), 0.6, 0.93, 24, 0.026, 0.12);
      pour(b, wall, 9, 0.34, { v: 0.985, u0: 0.02, u1: 0.98, r: 0.011, bead: false });
      // Les niches : la braise, et devant elle les éclats gravés.
      for (let k = 0; k < 7; k++) {
        const u = lerp(0.225, 0.775, k / 6);
        about2(b, u, 0.6, floor, () => { ember(b, trapeze(0.13, eave(u) - 0.13, 0.1), 0.004); surround(b, trapeze(0.13, eave(u) - 0.13, 0.1), 0.02, 0.014, () => b.use(PALE, { vary: 0.05 })); }, true);
        for (const s of [-1, 1]) about2(b, u + s * 0.013, 0.555, floor, () => b.pitch(-0.12, () => b.use((k + (s > 0 ? 1 : 0)) % 2 ? '#75699a' : '#453b5c', { glow: 1, vary: 0.15 }).slab([[-0.022, 0], [0.022, 0], [0.028, 0.07], [0, 0.13], [-0.028, 0.07]], 0.02)), true);
        if (k < 6) { const c = polar(u + 0.0458, 0.455); column(b, c[0], c[2], eave(u + 0.0458) + 0.005, 0.034, { from: floor - 0.02, lean: 0, sides: k % 2 ? 7 : 5 }); }
      }
      // Les deux pylônes de l'entrée.
      for (const s of [-1, 1]) b.move(s * 0.475, 0, 0.285, () => b.turn(s * 0.42, () => {
        mastaba(b, 0.2, 0.17, 0, 0.52, 0.03, 4, 0.14, { sink: 0.2, skip: (x, y, side) => !side && Math.abs(x) < 0.07 && y < 0.3 });
        b.move(0, floor - 0.02, 0.112, () => { ember(b, trapeze(0.12, 0.25, 0.09), 0.004); surround(b, trapeze(0.12, 0.25, 0.09), 0.022, 0.016, () => b.use(BRASS, { glow: 1, vary: 0.02 })); });
        terrace(b, 0.2, 0.17, 0.52, { h: 0.04, out: 0.018 });
        b.move(0, 0.42, 0.094, () => { b.use(BRASS, { glow: 1, vary: 0 }).pitch(Math.PI / 2, () => b.lathe([[0.05, 0], [0.044, 0.014], [0.026, 0.018]], 12)); team(b, 0); b.pitch(Math.PI / 2, () => b.lathe([[0.028, 0.018], [0, 0.03]], 9)); });
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          const at = (f: number, h: number): Vec3 => [x * (0.09 + f), 0.55 + h, z * (0.075 + f * 0.7)];
          b.use(BASALT[2], { vary: 0.05 }).tube([at(0, -0.01), at(0.026, 0.075)], [0.026, 0.017], 5);
          b.use(BRASS, { glow: 1, vary: 0.02 }).tube([at(0.025, 0.07), at(0.046, 0.115)], [0.018, 0.003], 5);
        }
      }));
    },
    roof: (b) => {
      sweep(b, (u) => { const e = eave(u); return [[0.665, e - 0.01], [0.69, e + 0.002], [0.69, e + 0.05], [0.655, e + 0.05], [0.65, e + 0.024], [0.455, e + 0.024], [0.452, e + 0.046], [0.425, e + 0.046], [0.425, e - 0.012]]; }, u0 + 0.004, u1 - 0.004, 20, (j, i) => b.use(j === 4 ? mix(BASALT[i % 4], EDGE, 0.12) : SCORIA[j > 4 ? 2 : 0], { vary: 0.03 }), () => b.use(SCORIA[1], { vary: 0 }));
      // Le lambrequin rayé, sous le bord de la terrasse.
      const hem: Spot = (u, v) => { const t = lerp(u1 - 0.03, u0 + 0.03, u); return polar(t, 0.423 - v * 0.04, eave(t) - 0.005 - v * 0.085); };
      for (let k = 0; k < 18; k++) { const [p, q, m] = [k / 18, (k + 1) / 18, (k + 0.5) / 18]; const line = [hem(p, 1), hem(m, 1.6), hem(q, 1), hem(q, 0), hem(p, 0)]; for (const side of [line, [...line].reverse()]) { if (k % 2) cream(b, 0.004); else team(b, 0.004); b.face(side); } }
    },
    decor: (b) => {
      b.move(-0.38, 0, 0.5, () => b.turn(0.3, () => starchart(b, 0.24, 0.3, () => b.use(BRASS, { glow: 1, vary: 0.02 }), '#5a2f45')));
      jar(b, 0.4, 0.53, 0.8, '#a5482f');
      jar(b, 0.49, 0.47, 0.6, '#d9b27a');
    },
  };
};

/** Médiéval : une salle capitulaire à huit pans, sa rosace de braise, ses contreforts ; deux ailes crénelées, une tourelle au bout de chacune. */
const blackCollege = (): Partial<Craft> => {
  const [zc, A, eave] = [-0.24, 0.285, 0.6];
  const [W, C] = [2 * A * Math.tan(Math.PI / 8), A / Math.cos(Math.PI / 8)];
  const PALE = '#a5968f';
  const wings = [[0.165, 0.365], [0.635, 0.835]] as const;
  /** La rosace : huit pétales de feu dans la pierre claire. */
  const rose = (b: Builder, r: number): void => {
    const hoop2 = (q: number, n: number): Flat[] => round(q, n).map(([p, s]): Flat => [-p, s]);
    b.use(PALE, { vary: 0.03 });
    plate(b, hoop2(r * 1.24, 16), 0.03);
    b.use('#3b2c31', { vary: 0 }).face(flat(hoop2(r, 16), 0.032));
    for (let k = 0; k < 8; k++) b.roll((k / 8) * TAU, () => b.use(['#ff8a3a', '#ffc860', '#e0502a', '#b79ae0'][k % 4], { glow: 2, vary: 0 }).face([[-r * 0.13, r * 0.36, 0.035], [r * 0.13, r * 0.36, 0.035], [r * 0.29, r * 0.76, 0.035], [0, r * 0.95, 0.035], [-r * 0.29, r * 0.76, 0.035]]));
    b.use('#ffd88a', { glow: 2, vary: 0 }).face(flat(hoop2(r * 0.25, 9), 0.036));
  };
  return {
    seed: 7123,
    base: (b) => {
      ward(b, 0.722, 0.9, { from: 0.3 });
      b.move(0, 0, 0.38, () => {
        lavatable(b, 0.13, 0.11, { n: 8, rough: 0 });
        for (const [r0, r1, y, c, glow] of [[0.196, 0.15, 0.042, PALE, 0], [0.184, 0.162, 0.045, LAVA, 2]] as const) b.use(c, { glow, vary: 0.02 }).lathe([[r0, y], [r1, y]], 20);
      });
      for (let k = 0; k < 2; k++) b.use(k ? '#8f8084' : PALE, { vary: 0.04 }).move(0, -0.2, 0.05 + k * 0.035, () => b.box(0.3 + k * 0.07, 0.25 - k * 0.024, 0.14 + k * 0.05, { bevel: 0.01 }));
    },
    walls: (b) => {
      b.move(0, 0, zc, () => {
        for (let k = 0; k < 8; k++) {
          b.turn((k / 8) * TAU, () => b.move(0, 0, A, () => {
            b.use(SEAM, { glow: 3, vary: 0 }).face(flat(box(W, eave + 0.3, 0, -0.3)));
            stones(b, sheer(W, 0, eave), 4, 0.13, { ...redjoint, skip: (u, v) => k === 0 && (v < 0.5 || Math.abs(u - 0.5) < 0.2) });
            if (k === 0) { b.move(0, 0.055, 0.01, () => portcullis(b, 0.15, 0.25)); b.move(0, 0.455, 0, () => rose(b, 0.088)); }
            else b.move(0, k % 7 === 1 || k === 7 ? 0.24 : 0.36, 0.018, () => lancet(b, 0.07, k === 1 || k === 7 ? 0.26 : 0.17));
          }));
          // Un contrefort à chaque angle, son pinacle vernissé.
          b.turn(((k + 0.5) / 8) * TAU, () => b.move(0, 0, C - 0.012, () => {
            buttress(b, 0.052, 0.47, 0.075);
            b.use(BASALT[2], { vary: 0.05 }).move(0, 0.55, 0.02, () => b.box(0.045, 0.09, 0.045, { bevel: 0 }));
            b.use(pick(b, GLAZE), { vary: 0.05 }).move(0, 0.64, 0.02, () => b.lathe([[0.036, 0], [0, 0.11]], 5, { smooth: false }));
          }));
        }
        b.use(PALE, { vary: 0.03 });
        loft(b, round(C, 8, Math.PI / 8), [[-0.005, eave - 0.03], [0.026, eave - 0.012], [0.026, eave + 0.012], [-0.02, eave + 0.02]]);
      });
      // Les ailes : un mur double, un chemin de ronde.
      for (const [p, q] of wings) {
        sweep(b, () => [[0.665, -0.28], [0.65, 0.33], [0.495, 0.33], [0.495, 0.02]], p, q, 8, (j) => b.use(j === 1 ? '#8f8084' : SEAM, { glow: j === 1 ? 0 : 3, vary: 0 }), () => b.use(BASALT[1], { vary: 0 }));
        stones(b, (u, v) => polar(lerp(p, q, u), lerp(0.658, 0.65, v), v * 0.33), 2, 0.17, redjoint);
        stones(b, (u, v) => polar(lerp(q, p, u), 0.495, 0.03 + v * 0.3), 2, 0.17, { ...redjoint, depth: 0.008 });
        for (let k = 0; k < 3; k++) { const u = lerp(p, q, (k + 0.6) / 3.2); about2(b, u, 0.482, 0.07, () => lancet(b, 0.075, 0.18), true); if (k < 2) about2(b, u + 0.03, 0.664, 0.09, () => lancet(b, 0.07, 0.17)); }
        for (let k = 0; k < 6; k++) about2(b, lerp(p, q, (k + 0.5) / 6), 0.632, 0.32, () => { b.use(pick(b, BASALT), { vary: 0.05 }).box(0.085, 0.07, 0.045, { bevel: 0 }); b.use('#b3a49c', { vary: 0.04 }).move(0, 0.07, 0, () => b.box(0.096, 0.013, 0.058, { bevel: 0 })); });
        const [x, , z] = polar(p < 0.5 ? p - 0.004 : q + 0.004, 0.575);
        b.move(x, 0, z, () => {
          b.use(BASALT[1], { vary: 0.04 }).lathe([[0.1, -0.28], [0.092, 0.1], [0.088, 0.36], [0.104, 0.39], [0.104, 0.44]], 9, { smooth: false });
          b.use(SEAM, { glow: 3, vary: 0 });
          for (const y of [0.13, 0.25]) b.lathe([[0.0935, y], [0.0925, y + 0.009]], 9, { smooth: false });
          for (const a of [0, x > 0 ? -1.2 : 1.2]) b.turn(a, () => b.move(0, 0.2, 0.084, () => lancet(b, 0.045, 0.12)));
          tiles(b, crown({ rx: 0.142, low: 0.42, high: 0.72, belly: -0.05 }), { rows: 4, wide: 0.1, tip: 0.5, closed: true, under: '#3a2a33', paint: ringed(b, GLAZE, [0], [1]) });
          b.use(BRASS, { glow: 1 }).move(0, 0.7, 0, () => b.lathe([[0.016, -0.02], [0.012, 0.03], [0, 0.1]], 5));
        });
      }
    },
    roof: (b) => b.move(0, 0, zc, () => {
      tiles(b, crown({ rx: 0.36, low: eave + 0.005, high: 1.08, belly: -0.04 }), { rows: 5, wide: 0.092, tip: 0.5, closed: true, under: '#3a2a33', paint: ringed(b, GLAZE, [1], [2]) });
    }),
  };
};

/** Industriel : la rotonde des vapeurs. Des conduites de cuivre montent du sol à la coupole ; la lunette sort d'un fuseau ouvert, un grand cadran tient les comptes. */
const steamAcademy = (): Partial<Craft> => {
  const [zc, R, top] = [-0.27, 0.325, 0.56];
  const PALE = '#b3a49c';
  const wings = [[0.175, 0.385], [0.615, 0.825]] as const;
  const dome: Spot = (u, v) => polar(u, 0.342 * Math.cos(v * 1.44), 0.64 + 0.4 * Math.sin(v * 1.44));
  const scope = (b: Builder, l: number, r: number): void => {
    b.use(BRASS, { glow: 1, vary: 0.02 }).lathe([[r * 0.6, -l * 0.1], [r * 0.6, l * 0.3], [r * 0.82, l * 0.34]], 10);
    team(b, 0);
    b.lathe([[r * 0.8, l * 0.34], [r * 0.8, l * 0.62]], 10);
    b.use(BRASS, { glow: 1, vary: 0.02 }).lathe([[r * 0.8, l * 0.6], [r, l * 0.64], [r, l * 0.9], [r * 1.22, l * 0.92], [r * 1.22, l], [r * 0.98, l]], 10);
    b.use('#ffc060', { glow: 2, vary: 0 }).lathe([[r, l * 0.965], [0, l * 0.985]], 10);
  };
  return {
    seed: 7124,
    base: (b) => {
      yard(b, 0.722, 0.9, { from: 0.32 });
      b.move(0, 0, zc, () => { b.use(BASALT[1], { vary: 0.03 }).lathe([[R + 0.035, -0.3], [R + 0.03, 0.09], [R, 0.11]], 22, { smooth: false }); });
      for (let k = 0; k < 2; k++) b.use(PALE, { vary: 0.03 }).move(0, -0.2, 0.1 + k * 0.045, () => loft(b, oblong(0.4 + k * 0.06, 0.24, 0.02), [[0, 0], [0, 0.272 - k * 0.034], [-0.008, 0.278 - k * 0.034]]));
      b.move(0, 0, 0.475, () => lavatable(b, 0.13, 0.11, { n: 18, rough: 0, side: () => b.use(REDCOPPER, { glow: 1, vary: 0.02 }) }));
    },
    walls: (b) => {
      b.move(0, 0, zc, () => {
        b.use(LAVABRICK, { vary: 0.012 }).lathe([[R, 0.1], [R, top]], 22, { smooth: false });
        for (let j = 0; j < 12; j++) for (let k = 0; k < 28; k++) if (b.random() < 0.17) { const u = (k + (j % 2) / 2) / 28; const [p, q, y] = [u, u + 0.031, 0.13 + j * 0.034]; b.use(pick(b, BAKED), { vary: 0.05 }).face([polar(p, R + 0.003, y), polar(q, R + 0.003, y), polar(q, R + 0.003, y + 0.026), polar(p, R + 0.003, y + 0.026)]); }
        b.use(PALE, { vary: 0.02 }).lathe([[R, top - 0.03], [R + 0.03, top - 0.01], [R + 0.03, top + 0.02], [R + 0.055, top + 0.035], [R + 0.055, top + 0.06], [R + 0.01, top + 0.085]], 24);
        for (const u of [0.13, 0.25, 0.375, 0.5, 0.625, 0.75, 0.87]) about2(b, u, R - 0.004, 0.36, () => eye(b, 0.062, { frame: PALE, bars: true, n: 12 }));
        // Les conduites, en arcs-boutants.
        for (const u of [0.19, 0.3125, 0.4375, 0.5625, 0.6875, 0.81]) {
          const at = (r: number, y: number): Vec3 => polar(u, r, y);
          pipe(b, [at(0.405, -0.1), at(0.405, 0.62), at(0.315, 0.76)], 0.023, { flanges: [0.62] });
          b.use(FLANGE, { vary: 0.03 }).move(...at(0.405, 0), () => b.lathe([[0.05, -0.1], [0.046, 0.05], [0.024, 0.075]], 7));
        }
      });
      // Le porche : une voûte de cuivre courte, un manomètre pour fronton.
      b.use(LAVABRICK, { vary: 0.012 }).move(0, 0.07, 0.085, () => b.box(0.36, 0.34, 0.16, { bevel: 0 }));
      for (const s of [-1, 1]) b.use(BASALT[2], { vary: 0.04 }).move(s * 0.17, 0.07, 0.15, () => b.box(0.05, 0.35, 0.05, { bevel: 0.006 }));
      b.move(0, 0.075, 0.168, () => { doorglow(b, 0.148, 0.112); roundDoor(b, 0.115, { frame: REDCOPPER, sill: PALE, metal: BRASS }); });
      // Les galeries basses.
      for (const [p, q] of wings) {
        sweep(b, () => [[0.65, -0.28], [0.64, 0.29], [0.48, 0.29], [0.48, 0.02]], p, q, 9, () => b.use(LAVABRICK, { vary: 0.012 }), () => b.use(LAVABRICK, { vary: 0 }));
        for (let k = 0; k < 4; k++) { const u = lerp(p, q, (k + 0.55) / 4.1); about2(b, u, 0.644, 0.17, () => oriel(b, 0.075, 0.14)); if (k % 2 === (p < 0.5 ? 0 : 1)) about2(b, u, 0.48, 0.17, () => oriel(b, 0.075, 0.14), true); }
      }
    },
    roof: (b) => {
      b.move(0, 0, 0.085, () => b.turn(Math.PI / 2, () => copperroof(b, barrelroof(0.2, 0.42, 0.41, 0.17), 3, 7, { ribs: 2 })));
      b.move(0, 0.485, 0.186, () => gauge(b, 0.062, 0.66));
      for (const [p, q] of wings) {
        const n = 11;
        const line = (): Flat[] => Array.from({ length: 6 }, (_, k): Flat => { const a = (k / 5) * Math.PI; return [0.56 + Math.cos(a) * 0.105, 0.285 + Math.sin(a) ** 0.8 * 0.13]; });
        sweep(b, line, p - 0.004, q + 0.004, n, (_, i) => { if (i % 4 === 1) team(b, 0); else if (i % 4 === 3) cream(b, 0); else b.use(COPPERY[i % 3], { glow: 1, vary: 0.04 }); }, () => b.use(LAVABRICK, { vary: 0 }));
        for (const u of [p, q]) b.use('#dc8258', { glow: 1, vary: 0 }).tube(line().map(([r, y]) => polar(u, r, y + 0.003)), 0.012, 4);
        about2(b, p < 0.5 ? p + 0.026 : q - 0.026, 0.56, 0.41, () => relief(b, 0.9, false));
        about2(b, p < 0.5 ? p - 0.0045 : q + 0.0045, 0.56, 0.03, () => b.turn(p < 0.5 ? -Math.PI / 2 : Math.PI / 2, () => { b.use(PALE, { vary: 0.02 }); plate(b, arch(0.115, 0.23, 6), 0.012); b.use('#ff8a3a', { glow: 2, vary: 0 }).face(flat(arch(0.08, 0.2, 6), 0.014)); }));
      }
      b.move(0, 0, zc, () => {
        // La coupole : quatorze fuseaux de cuivre, un collier au joueur, un fuseau ouvert.
        const [n, m, slit] = [14, 5, 1];
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
          const open = i === slit && j < m - 1;
          if (open) b.use('#3a1c1c', { vary: 0 }); else if (j === 1) { if (i % 2) cream(b, 0); else team(b, 0); } else b.use(COPPERY[(i + j) % 3], { glow: 1, vary: 0.04 });
          b.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => over(dome, p / n, q / m, open ? -0.045 : 0)));
        }
        b.use('#dc8258', { glow: 1, vary: 0.02 });
        for (let i = 0; i < n; i++) b.tube([0, 0.33, 0.66, 1].map((v) => over(dome, i / n, v, 0.003)), i === slit || i === slit + 1 ? 0.014 : 0.0075, 4);
        const eye2 = polar((slit + 0.5) / n, 0.78, 0.6);
        upright(b, [eye2[0] * 0.14, 0.66 + eye2[1] * 0.14, eye2[2] * 0.14], [eye2[0], 0.66 + eye2[1], eye2[2]], () => scope(b, 0.5, 0.054));
        b.use(PALE, { vary: 0.02 }).lathe([[0.075, 1.02], [0.08, 1.07], [0.095, 1.076], [0.095, 1.098], [0.03, 1.13]], 12);
      });
    },
    trade: (b) => {
      // Le grand manomètre sur pied, et son tuyau.
      b.move(0.4, 0, 0.43, () => b.turn(-0.5, () => {
        b.use(FLANGE, { vary: 0.03 }).lathe([[0.075, -0.1], [0.07, 0.03], [0.03, 0.05]], 9);
        b.use(REDCOPPER, { glow: 1, vary: 0.02 }).lathe([[0.022, 0.04], [0.022, 0.24]], 8);
        b.move(0, 0.32, -0.01, () => { b.use(REDCOPPER, { glow: 1, vary: 0.02 }).pitch(Math.PI / 2, () => b.lathe([[0, -0.03], [0.08, -0.03], [0.1, -0.015], [0.1, 0.002]], 14)); gauge(b, 0.096, 0.55); });
        b.use(BRASS, { glow: 1, vary: 0 }).move(0, 0.425, -0.01, () => b.ball(0.02, 0.024, 0.02, { detail: 0 }));
      }));
      b.move(0.3, 0, -0.6, () => wellhead(b, 0.72, 0.034, 1.2));
    },
    decor: (b) => { for (const x of [-0.24, 0.24]) lamppost(b, x, 0.62, 0.28); },
  };
};

/** Atomique : le laboratoire est une planète de lave, du verre teinté entre des côtes de croûte, son anneau rayé autour ; des éprouvettes de feu pour orgues. */
const lavaPlanet = (): Partial<Craft> => {
  const [zc, R, mid] = [-0.18, 0.365, 0.48];
  const skin: Spot = (u, v) => { const a = lerp(-1.0, 1.28, v); return polar(u, Math.cos(a) * R, mid + Math.sin(a) * R); };
  return {
    seed: 7125,
    base: (b) => {
      terrazzo(b, 0.722, { wave: 0.9, bits: 34 });
      b.use(CREAM, { vary: 0.01 }).move(0, 0, zc, () => b.lathe([[0.33, -0.2], [0.33, 0.06], [0.315, 0.075], [0.24, 0.08], [0.2, 0.17]], 24));
      b.move(0, 0.02, 0.41, () => lavatable(b, 0.14, 0.09, { n: 22, rough: 0, side: () => b.use(LILAC, { vary: 0.01 }) }));
    },
    walls: (b) => {
      b.move(0, 0, zc, () => {
        const [n, m] = [24, 6];
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
          if (i % 3 === 0) continue;
          b.use(['#c8401a', '#e2541e', '#f56c26', '#ff8230', '#ff9a42', '#ffb45a'][j], { glow: 2, vary: 0.04 }).face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => skin(p / n, q / m)));
        }
        // Les côtes : la croûte noire, bombée, un filet clair au milieu.
        for (let i = 0; i < n; i += 3) {
          const rib: Spot = (u, v) => over(skin, (i + lerp(0, 1, u)) / n, v, u > 0.1 && u < 0.9 ? 0.026 : -0.004);
          for (let j = 0; j < m; j++) for (let k = 0; k < 3; k++) { b.use(k === 1 ? mix(CRUST, EDGE, 0.24) : CRUST, { vary: 0.02 }); b.face([[k, j], [k + 1, j], [k + 1, j + 1], [k, j + 1]].map(([p, q]) => rib([0, 0.22, 0.78, 1][p], q / m))); }
        }
        // Le col, d'où part l'atome.
        b.use(CREAM, { vary: 0 }).lathe([[0.14, mid + R * 0.93], [0.15, mid + R * 0.97], [0.15, mid + R + 0.02], [0.12, mid + R + 0.035], [0.05, mid + R + 0.075], [0, mid + R + 0.08]], 18);
        for (let k = 0; k < 9; k++) about2(b, k / 9, 0.149, mid + R * 0.965, () => { b.use(k % 2 ? '#ff8a3a' : AQUAPALE, { glow: k % 2 ? 2 : 1, vary: 0 }); plate(b, disc(0.013, 0, 7), 0.004); });
        // Quatre pieds clairs jusqu'à l'anneau.
        b.use(CREAM, { vary: 0.01 });
        for (const u of [0.15, 0.34, 0.66, 0.85]) b.tube([polar(u, 0.45, -0.05), polar(u, 0.48, 0.3), polar(u, 0.5, mid - 0.005)], [0.018, 0.012, 0.015], 6);
      });
      // Le sas rond.
      b.use(CREAM, { vary: 0.01 }).move(0, 0.205, 0.19, () => b.pitch(Math.PI / 2, () => b.lathe([[0.162, -0.17], [0.162, 0.0]], 18)));
      b.move(0, 0.075, 0.192, () => { doorglow(b, 0.166, 0.125); roundDoor(b, 0.13, { frame: CREAM, sill: CREAM, leaf: () => porthole(b, 0.13, () => b.use(CREAM, { vary: 0 })) }); });
      // Les éprouvettes, en croissant de chaque côté : la lave y monte.
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
        const u = 0.5 + s * lerp(0.315, 0.2, k / 4);
        const [h, p] = [0.24 + k * 0.055, polar(u, 0.636)];
        const c = [CORAL, AQUAPALE, LILAC, PEACH, SULPHUR][k];
        b.move(p[0], 0, p[2], () => {
          b.use(CREAM, { vary: 0 }).lathe([[0.05, -0.1], [0.05, 0.045], [0.036, 0.055]], 9);
          b.use('#ff6a26', { glow: 2, vary: 0 }).lathe([[0.036, 0.05], [0.038, h * 0.62]], 9);
          b.use('#ffc27a', { glow: 1, vary: 0 }).lathe([[0.038, h * 0.62], [0.038, h - 0.02]], 9);
          b.use(c, { vary: 0 }).lathe([[0.046, h - 0.025], [0.046, h + 0.006], [0.03, h + 0.03], [0, h + 0.036]], 9);
          b.use('#e8340f', { glow: 2, vary: 0 }).move(0.012, h * 0.74, 0.024, () => b.ball(0.02, 0.024, 0.02, { detail: 0 }));
        });
      }
    },
    roof: (b) => b.move(0, 0, zc, () => {
      // L'anneau de la planète, à la couleur du joueur.
      sweep(b, () => [[0.4, mid - 0.012], [0.552, mid - 0.012], [0.566, mid + 0.002], [0.552, mid + 0.016], [0.36, mid + 0.034]], 0, 1, 32, (j, i) => { if (j === 0) b.use(CORAL, { vary: 0.01 }); else if (j < 3) b.use(CREAM, { vary: 0 }); else if ((i >> 1) % 2) cream(b, 0); else team(b, 0); });
    }),
    decor: (b) => { for (const [x, z, s] of [[0.47, 0.32, 0.11], [0.38, 0.55, 0.08], [-0.3, 0.6, 0.08]]) aloe(b, x, 0.034, z, s); },
  };
};

/** Stellaire : neuf griffes de céramique noire recousues d'or se referment sur la cour ; la lave en étoile flotte au milieu, les voiles boivent dehors. */
const blackObservatory = (): Partial<Craft> => {
  const high = (u: number): number => 0.56 - 0.32 * Math.cos(u * TAU);
  return {
    seed: 7126,
    base: (b) => {
      lacquer(b, 0.722, { flow: 0.84, wave: 0.9, rings: [[0.86, 0.92, 18]] });
      onyx(b);
      b.lathe([[0.53, -0.2], [0.53, 0.045], [0.51, 0.062], [0.4, 0.064]], 30);
      gilt(b);
      b.lathe([[0.4, 0.064], [0.388, 0.0665]], 30).lathe([[0.532, 0.036], [0.538, 0.044], [0.527, 0.052]], 30);
      for (let k = 0; k < 20; k++) b.use(k % 2 ? ONYXPALE : mix(ONYX, ONYXPALE, 0.4), { glow: 1, vary: 0.03 }).face([polar(k / 20, 0.388, 0.066), polar((k + 1) / 20, 0.388, 0.066), polar((k + 1) / 20, 0.15, 0.067), polar(k / 20, 0.15, 0.067)]);
      for (let k = 0; k < 3; k++) { onyx(b, k % 2 ? ONYXPALE : ONYX); b.move(0, 0.024, 0.545 + k * 0.05, () => b.box(0.3 - k * 0.04, 0.022, 0.042, { bevel: 0.004 })); }
      b.move(0, 0.06, 0, () => lavatable(b, 0.155, 0.1, { n: 24, foot: -0.02, rough: 0, side: () => gilt(b) }));
    },
    walls: (b) => {
      for (let k = 0; k < 9; k++) {
        const u = lerp(0.175, 0.825, k / 8);
        const h = high(u);
        const skin = petal(u, 0.074, (v) => [0.5 + 0.13 * Math.sin(v * 2.35) - 0.12 * v ** 2.4, 0.04 + v * h], (v) => 1 - 0.1 * v - 0.86 * v ** 3.2);
        shell(b, skin, 3, 7, 0.028, (_, j) => (j === 5 ? cream(b, 0) : j === 4 || j === 6 ? team(b, 0) : onyx(b, mix(ONYX, ONYXPALE, j * 0.12))), (_, j) => (j === 5 ? cream(b, 0) : j === 4 || j === 6 ? team(b, 0) : j ? onyx(b, mix(ONYX, ONYXPALE, 0.3 + j * 0.12)) : b.use('#e2541e', { glow: 2, vary: 0.02 })), () => gilt(b));
        kintsugi(b, skin, 1, 0.03, 0.56, 0.0065, 0.15, 0.85);
        // Dedans, la veine qui monte dans la griffe.
        vein(b, [0.08, 0.26, 0.44, 0.62].map((v) => over(skin, 0.5, v, -0.034)), 0.011);
      }
      // Dehors, quatre voiles basses.
      for (const u of [0.257, 0.419, 0.581, 0.743]) heatsail(b, polar(u, 0.6, 0.05), polar(u, 0.735, 0.2 + high(u) * 0.42), 0.21, { lean: 0.5, mast: 0 });
    },
    roof: (b) => {
      // La lave en étoile, dans son anneau.
      b.move(0, 1.2, -0.03, () => {
        b.pitch(1.02, () => {
          emberhalo(b, 0.3, 0.045, 24);
          for (const [u, c] of [[0.62, CREAM], [0.17, '#ffbf4a']] as const) b.use(c, { glow: 2, vary: 0 }).move(...polar(u, 0.3, 0.02), () => b.ball(0.034, 0.034, 0.034, { detail: 1 }));
        });
        gilt(b);
        b.turn(0.5, () => b.pitch(0.35, () => b.lathe([[0.226, -0.012], [0.226, 0.012], [0.208, 0.012], [0.208, -0.012], [0.226, -0.012]], 26)));
        b.use('#ff6a1c', { glow: 2, vary: 0.05 }).ball(0.105, 0.105, 0.105, { detail: 1, flat: true });
        for (let k = 0; k < 14; k++) {
          const [y, a] = [1 - ((k + 0.5) / 14) * 2, k * 2.4];
          const f = Math.sqrt(1 - y * y);
          const d: Vec3 = [Math.cos(a) * f, y, Math.sin(a) * f];
          upright(b, [d[0] * 0.096, d[1] * 0.096, d[2] * 0.096], d, () => b.use(MOLTEN, { glow: 2, vary: 0 }).lathe([[0.026, 0], [0, k % 2 ? 0.085 : 0.055]], 5));
        }
      });
      for (const [x, y, z, r] of [[0.01, 0.32, 0, 0.026], [-0.025, 0.47, -0.02, 0.021], [0.02, 0.62, -0.01, 0.018], [-0.008, 0.76, -0.03, 0.015]]) b.use('#ff8a3a', { glow: 2, vary: 0 }).move(x, y, z, () => b.ball(r, r * 1.3, r, { detail: 1 }));
    },
    decor: (b) => {
      onyx(b);
      b.move(-0.43, 0.02, 0.44, () => { b.lathe([[0.05, -0.05], [0.045, 0.02], [0.088, 0.075], [0.07, 0.072]], 14); gilt(b); b.lathe([[0.086, 0.07], [0.094, 0.077], [0.08, 0.083]], 14); });
      aloe(b, -0.43, 0.085, 0.44, 0.13);
      aloe(b, 0.56, 0.03, 0.3, 0.08, false);
    },
  };
};

// --------------------------------------------------------- manufacture

/** La manufacture ne prend rien à la prairie : `aged` reçoit un métier vide, les marchandises sont celles du volcan. */
const native = (age: number, made: Partial<Craft>): Change => (plain) => { const change = aged(age, made); return typeof change === 'function' ? change({ ...plain, trade: () => undefined }) : change; };

/** La brique de cendre, crue, à demi cuite, cuite. */
const ASHBRICK = ['#b9aca3', '#aa9d95', '#c6bab0'] as const;
const HALFBAKED = ['#c08a72', '#b47a63', '#cd9a82'] as const;
const COOKED = ['#d2603a', '#bd4f30', '#e07a4a', '#c85a3a'] as const;
/** Une brique couchée, sa longueur le long de x. */
const brick = (b: Builder, x: number, y: number, z: number, yaw: number, color: string, s = 1, glow: 0 | 2 = 0): void => void b.use(color, { glow, vary: 0.06 }).move(x, y, z, () => b.turn(yaw, () => b.box(0.1 * s, 0.038 * s, 0.05 * s, { bevel: 0 })));
/** Une pile rangée : des lits croisés de huit briques, un jour entre elles ; il peut en manquer au dernier lit. */
const brickpile = (b: Builder, x: number, z: number, yaw: number, beds: number, paint: (bed: number) => string, o: { y?: number; s?: number; last?: number; cols?: number } = {}): void => {
  const { y = 0.03, s = 1, last = 8, cols = 2 } = o;
  b.move(x, y, z, () => b.turn(yaw, () => {
    for (let k = 0; k < beds; k++) for (let i = 0; i < cols * 4; i++) {
      if (k === beds - 1 && i >= last) break;
      const [p, q] = [(Math.floor(i / 4) - (cols - 1) / 2) * 0.106 * s, ((i % 4) - 1.5) * 0.054 * s];
      const cross = k % 2 && cols === 2;
      brick(b, cross ? q : p, k * 0.04 * s, cross ? p : q, (cross ? Math.PI / 2 : 0) + (b.random() - 0.5) * 0.08, paint(k), s);
    }
  }));
};
/** Une petite tente carrée sur quatre hampes : lés rayés, lambrequin en pointes. */
const canopy = (b: Builder, w: number, d: number, low: number, high: number, n: number, post: (x: number, z: number) => void): void => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) post((x * w) / 2, (z * d) / 2);
  for (const s of pans(w * 1.12, 0.03, low, high, 0.05, d * 1.12, 0.03)) {
    cloth(b, s, n, 3, (i) => (i % 2 ? cream(b, 0.004) : team(b, 0.004)), 0.008);
    for (let i = 0; i < n; i++) { const [p, q] = [s(i / n, 0), s((i + 1) / n, 0)]; const m: Vec3 = [(p[0] + q[0]) / 2, p[1] - 0.055, (p[2] + q[2]) / 2]; for (const tri of [[p, m, q], [q, m, p]]) { if (i % 2) cream(b, 0.004); else team(b, 0.004); b.face(tri); } }
  }
};

/** Bronze : la briqueterie de cendre. Le four est la pile elle-même, à cheval sur la faille : grise en haut, rouge en bas, la braise entre les briques. */
const ashworks = (): Partial<Craft> => {
  const [hx, hz, hw, hd, hh] = [-0.37, -0.23, 0.38, 0.34, 0.5];
  const [kx, kz] = [0.21, -0.18];
  const tiers = [
    { w: 0.6, d: 0.42, y0: 0, y1: 0.34, rows: 7, tone: COOKED, joint: '#ff5a14', glow: 2 as const },
    { w: 0.45, d: 0.29, y0: 0.34, y1: 0.63, rows: 6, tone: HALFBAKED, joint: '#d8451a', glow: 2 as const },
    { w: 0.3, d: 0.17, y0: 0.63, y1: 0.87, rows: 5, tone: ASHBRICK, joint: '#7a4a40', glow: 0 as const },
  ];
  const joints = { gap: 0.0075, depth: 0.011 };
  /** La faille, du four vers le bord : les briques y sont posées en travers, comme du pain sur un gril. */
  const path: Flat[] = [[0.1, 0.03], [0.05, 0.16], [0.08, 0.28], [0.02, 0.4], [0.04, 0.56]];
  return {
    seed: 7142,
    base: (b) => {
      cinders(b, 0.71, 1, 8);
      crack(b, path, 0.105, { y: 0.045 });
      for (const [x, z, q, r] of [[-0.52, -0.42, 0.6, 0.05], [-0.42, -0.5, 0.78, 0.056], [-0.62, -0.28, 0.4, 0.046]]) column(b, x, z, q, r);
    },
    walls: (b) => {
      // La maison du briquetier.
      b.move(hx, 0, hz, () => {
        mastaba(b, hw, hd, 0, hh, 0.05, 4, 0.14, { sink: 0.3, skip: (x, y, s) => s === 0 && Math.abs(x - 0.055) < 0.1 && y < 0.34, on: (_, s, face) => { if (s !== 2) frieze(b, face, 0.72, 0.98, s ? 5 : 6, 0.028, 0.16); } });
        terrace(b, hw, hd, hh);
        b.move(0.055, 0.06, hd / 2 + 0.045, () => roundDoor(b, 0.115, { frame: '#a5968f', sill: '#93878b', step: 0.09 }));
      });
      // Le four : trois gradins de briques, la chaleur dans les joints.
      b.move(kx, 0, kz, () => {
        tiers.forEach(({ w, d, y0, y1, rows, tone, joint, glow }, t) => {
          mastaba(b, w, d, y0, y1, 0.024, rows, 0.104, { joint, glow, tone, accent: 0, lit: 0.22, edge: '#ffe0c0', ...joints, sink: t ? 0 : 0.3, skip: (x, y, s) => t === 0 && ((s === 0 && Math.min(Math.abs(x + 0.13), Math.abs(x - 0.13)) < 0.08 && y < 0.26) || (s === 1 && Math.abs(x) < 0.08 && y < 0.26)) });
          b.use(mix(tone[1], '#4a3236', 0.35), { vary: 0.02 }).face(oblong(w, d, 0.008).map(([x, z]): Vec3 => [x, y1 - 0.004, z]));
          // Le bord de chaque gradin : des briques en boutisse.
          walls(b, w, d, (len) => { const n = Math.round(len / 0.06); for (let k = 0; k < n; k++) brick(b, ((k + 0.5) / n - 0.5) * len, y1 - 0.004, -0.043, Math.PI / 2 + (b.random() - 0.5) * 0.06, pick(b, tone), 0.92); });
        });
        // Les trois gueules, au ras de la faille.
        const mouth = (): void => { ember(b, trapeze(0.15, 0.24, 0.1), 0.012); surround(b, trapeze(0.15, 0.24, 0.1), 0.03, 0.022, (k) => b.use(k % 2 ? COOKED[2] : BASALT[2], { vary: 0.05 })); };
        for (const x of [-0.13, 0.13]) b.move(x, 0.01, 0.21 + 0.022, mouth);
        b.move(0.3 + 0.022, 0.01, 0, () => b.turn(Math.PI / 2, mouth));
      });
    },
    roof: (b) => {
      // Sur la terrasse, les briques crues au soleil.
      for (let k = 0; k < 10; k++) brick(b, hx - 0.115 + (k % 3) * 0.115, hh + 0.02, hz - 0.1 + Math.floor(k / 3) * 0.068, (b.random() - 0.5) * 0.12, pick(b, ASHBRICK));
      // La toile qui garde la pile de la pluie de cendre.
      b.move(kx, 0, kz, () => canopy(b, 0.42, 0.3, 1.1, 1.4, 5, (x, z) => { b.use(BRONZE, { glow: 1, vary: 0.02 }).tube([[x, 0.6, z], [x, 1.13, z]], 0.014, 6); b.use(BRASS, { glow: 1, vary: 0 }).move(x, 0.62, z, () => b.lathe([[0.024, 0], [0.024, 0.03], [0.014, 0.036]], 6)); }));
      b.use(BRASS, { glow: 1, vary: 0 }).move(kx, 1.38, kz, () => b.lathe([[0.024, 0], [0.014, 0.03], [0.026, 0.05], [0, 0.1]], 7));
    },
    trade: (b) => {
      // Sur la faille : de la cendre grise, au bord, au rouge vif, près du four.
      const n = 5;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.72) / (n + 0.35);
        const j = Math.min(path.length - 2, Math.floor(f * (path.length - 1)));
        const g = f * (path.length - 1) - j;
        const [x, z] = [lerp(path[j][0], path[j + 1][0], g), lerp(path[j][1], path[j + 1][1], g)];
        b.use(k < 2 ? COOKED[k] : k < 3 ? HALFBAKED[0] : ASHBRICK[k - 3], { vary: 0.05 }).move(x, 0.05, z, () => b.turn((b.random() - 0.5) * 0.2 - (path[j + 1][0] - path[j][0]) * 2, () => b.box(0.165, 0.026, 0.052, { bevel: 0 })));
      }
      // Les piles prêtes à partir.
      brickpile(b, 0.5, 0.24, 0.3, 4, () => pick(b, COOKED), { last: 5 });
      brickpile(b, 0.34, 0.47, -0.3, 3, () => pick(b, COOKED), { last: 5, s: 0.95 });
      // Le champ de briques crues, posées de chant sur la cendre.
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) brick(b, -0.48 + k * 0.128 + r * 0.02, 0.028, 0.2 + r * 0.095, 0.1 + (b.random() - 0.5) * 0.12, pick(b, ASHBRICK), 1.1);
      // Le moule de bronze, plein de cendre mouillée.
      b.move(-0.17, 0.03, 0.53, () => b.turn(0.2, () => {
        b.use(BRONZE, { glow: 1, vary: 0.02 });
        for (const z of [-0.066, 0, 0.066]) b.move(0, 0, z, () => b.box(0.15, 0.034, 0.012, { bevel: 0 }));
        for (const x of [-0.07, 0.07]) b.move(x, 0, 0, () => b.box(0.012, 0.034, 0.14, { bevel: 0 }));
        b.use('#7d7070', { vary: 0.04 });
        for (const z of [-0.033, 0.033]) b.move(0, 0, z, () => b.box(0.13, 0.026, 0.054, { bevel: 0 }));
      }));
    },
    decor: (b) => {
      // L'eau chaude qui lie la cendre, la jarre, le tas de cendre fine.
      b.move(-0.6, 0, 0.06, () => bath(b, round(0.075, 9), () => b.use(BASALT[2], { vary: 0.05 }), { h: 0.075, wide: 0.026, bubbles: 3, sulphur: 3 }));
      heap(b, -0.06, 0.2, 0.06, 6, 0.022, [...ASHBRICK]);
      jar(b, 0.6, 0.02, 0.85, '#c8703f');
    },
  };
};


/** L'étoffe de roche : gris argent, un fil de lave dedans ; et les teintures du volcan. */
const SILVER = ['#b9c0cc', '#adb5c3', '#c3c9d3'] as const;
const LAVATHREAD = '#ff8a2e';
const INKED = '#5a5568';
const SAFFRON = '#f2b33c';
const WOAD = '#7d9cc6';
const MADDER = '#a63a52';
/** Un lé jeté sur ses perches : `line` donne la hauteur et la profondeur, d'un bout à l'autre. */
const bolt = (b: Builder, x: number, w: number, line: readonly Flat[], paint: (i: number, j: number) => void, nu = 4): void => {
  const n = line.length - 1;
  cloth(b, (u, v) => { const j = Math.round(clamp(v, 0, 1) * n); const [y, z] = line[j]; return [x + (u - 0.5) * w, y - Math.sin(u * Math.PI) * 0.006, z]; }, nu, n, paint, 0.008);
};
/** La pente d'une perche haute à une perche basse, qui fait un creux, et le bout qui pend devant. */
const slackline = (high: Flat, low: Flat, sag: number, tail: number, n = 7): Flat[] => [[low[0] - tail, low[1] + 0.012], [low[0] - tail * 0.5, low[1] + 0.018], ...Array.from({ length: n + 1 }, (_, k): Flat => { const f = k / n; return [lerp(low[0], high[0], f) + 0.012 - Math.sin(f * Math.PI) * sag, lerp(low[1], high[1], f)]; }), [high[0] - 0.09, high[1] - 0.016]];
/** Un fuseau géant de basalte, debout, son fil enroulé en deux cônes. */
const spindle = (b: Builder, x: number, z: number, h: number, yarn: string, thread: string, glow: 0 | 2 = 0): void => void b.move(x, 0, z, () => {
  b.use(BASALT[2], { vary: 0.04 }).lathe([[0.02, 0], [0.018, h], [0.03, h + 0.014], [0.022, h + 0.04], [0, h + 0.052]], 7, { smooth: false });
  b.use(SCORIA[0], { vary: 0.03 }).lathe([[0.07, -0.05], [0.074, 0.03], [0.058, 0.052], [0.02, 0.056]], 10, { smooth: false });
  b.use(yarn, { vary: 0.02 }).lathe([[0.02, h * 0.18], [0.042, h * 0.3], [0.058, h * 0.44], [0.036, h * 0.64], [0.019, h * 0.82]], 12);
  b.use(thread, { glow, vary: 0 });
  for (const [f, r] of [[0.34, 0.049], [0.44, 0.059], [0.55, 0.049]]) b.lathe([[r, h * f - 0.006], [r + 0.004, h * f], [r, h * f + 0.006]], 12);
});
/** Un rouleau d'étoffe couché le long de x, la spirale au bout. */
const clothroll = (b: Builder, x: number, y: number, z: number, long: number, r: number, color: string, band: string): void => {
  const face = (s: number, q: number, up: number): Vec3[] => { const p = Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 9) * TAU * s; return [s * (long / 2 + up), Math.cos(a) * q, -Math.sin(a) * q]; }); return p; };
  b.move(x, y, z, () => {
    b.use(color, { vary: 0.03 }).tube([[-long / 2, 0, 0], [long / 2, 0, 0]], r, 9);
    b.use(band, { vary: 0 });
    for (const q of [-0.3, 0.3]) b.tube([[q * long - 0.012, 0, 0], [q * long + 0.012, 0, 0]], r + 0.003, 9);
    for (const s of [-1, 1]) for (const [q, c, up] of [[1, color, 0], [0.72, band, 0.002], [0.5, color, 0.004], [0.24, INKED, 0.006]] as const) b.use(c, { vary: 0 }).face(face(s, r * q, up));
  });
};

/** Médiéval : les tisserands de lave. La façade entière est un métier : l'étoffe d'argent descend au-dessus de la porte, ses fils encore rouges tendus par des poids de basalte. */
const lavaweavers = (): Partial<Craft> => {
  const [hz, w, d, eave, peak] = [-0.25, 0.62, 0.38, 0.55, 1.08];
  const [half, high] = [0.35, 1.42];
  const bowl: Vec3 = [-0.46, 0.5, 0.06];
  /** Le motif de l'étoffe : des volcans en gradins, orange sur argent, entre deux filets sombres. */
  const figure = (b: Builder, i: number, j: number): void => {
    const [m, q] = [j % 7, Math.abs((i % 6) - 2.5)];
    if (m === 0) return void b.use(INKED, { vary: 0.03, sway: 0.004 });
    if (m < 4 && q < 4 - m) return void b.use(m === 3 ? SAFFRON : LAVATHREAD, { glow: 1, vary: 0.03, sway: 0.004 });
    b.use(SILVER[j % 3], { glow: 1, vary: 0.012, sway: 0.004 });
  };
  return {
    seed: 7143,
    base: (b) => ward(b, 0.71, 1, { from: 0.5 }),
    walls: (b) => {
      b.move(0, 0, hz, () => {
        mastaba(b, w, d, 0, eave, 0.012, 4, 0.15, { ...redjoint, sink: 0.3, skip: (x, y, s) => s === 0 && Math.abs(x) < 0.13 && y < 0.33, on: (_, s) => { if (s % 2) for (const x of [-0.08, 0.08]) b.move(x, 0.2, 0.012, () => lancet(b, 0.08, 0.2)); } });
        b.move(0, 0, -d / 2 + 0.03, () => stepped(b, w + 0.02, eave, 1.14, 0.13, 5));
      });
      b.move(0, 0.05, hz + d / 2 + 0.012, () => roundDoor(b, 0.115, { frame: '#5f4c52', sill: '#a5968f', metal: '#4a4542', step: 0.12 }));
      for (const s of [-1, 1]) b.move(s * 0.2, 0.3, hz + d / 2 + 0.07, () => { b.use('#3f3338', { vary: 0 }).tube([[0, 0.09, -0.08], [0, 0.105, 0]], 0.006, 3); lantern(b, 0.9); });
    },
    roof: (b) => {
      b.move(0, 0, hz + 0.036, () => b.turn(Math.PI / 2, () => {
        const roof = slopes(d + 0.04, w + 0.2, eave - 0.04, peak, 0.035, 0.01);
        for (const s of roof) tiles(b, s, { rows: 6, wide: 0.09, tip: 0.55, under: '#3a2a33', paint: ringed(b, GLAZE, [2, 3], [4]) });
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 4, 0.03, (k) => b.use(k % 2 ? SCORIA[0] : SCORIA[2], { vary: 0.05 }));
      }));
    },
    trade: (b) => {
      // Le métier, dressé contre la façade et un peu couché vers elle.
      b.move(0, 0, 0.17, () => b.pitch(-0.115, () => {
        for (const s of [-1, 1]) {
          column(b, s * half, 0, high, 0.05, { lean: 0, sides: 8, tone: BASALT[0] });
          column(b, s * (half + 0.065), 0.02, high * 0.72, 0.042, { lean: 0, sides: 7, tone: BASALT[1] });
          column(b, s * (half + 0.045), 0.075, high * 0.4, 0.038, { lean: 0, sides: 5, tone: BASALT[2] });
        }
        // L'ensouple : la poutre, le rouleau d'étoffe finie, ses joues de laiton.
        b.use('#4a3b40', { vary: 0.03 }).tube([[-half - 0.1, high - 0.03, 0.05], [half + 0.1, high - 0.03, 0.05]], 0.028, 7);
        b.use(SILVER[1], { glow: 1, vary: 0 }).tube([[-half + 0.06, high - 0.03, 0.05], [half - 0.06, high - 0.03, 0.05]], 0.052, 10);
        for (const s of [-1, 1]) upright(b, [s * (half - 0.065), high - 0.03, 0.05], [s * half, high - 0.03, 0.05], () => b.use(BRASS, { glow: 1, vary: 0 }).lathe([[0, 0], [0.074, 0], [0.074, 0.016], [0, 0.018]], 12));
        const [top, low] = [high - 0.03, 0.78];
        const web: Spot = (u, v) => [(u - 0.5) * 0.56, lerp(low, top, v), 0.1 - Math.sin(v * Math.PI) * 0.012];
        for (let i = 0; i < 12; i++) for (let j = 0; j < 14; j++) { figure(b, i, j); b.face([web(i / 12, j / 14), web((i + 1) / 12, j / 14), web((i + 1) / 12, (j + 1) / 14), web(i / 12, (j + 1) / 14)]); }
        b.use(SILVER[1], { vary: 0 }).face([web(0, 1), web(1, 1), web(1, 0), web(0, 0)].reverse().map(([x, y, z]): Vec3 => [x, y, z - 0.008]).reverse());
        // Les fils encore chauds, les poids, la barre de lisse et la navette.
        const n = 22;
        for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * 0.55; const out = k % 2 ? 0.125 : 0.085; b.use(k % 2 ? LAVATHREAD : '#ffc27a', { glow: k % 2 ? 2 : 1, vary: 0 }).tube([[x, low + 0.004, 0.1], [x, 0.66, out], [x, 0.5, 0.1]], 0.0045, 3); }
        for (let k = 0; k < 11; k++) b.use(k % 2 ? BASALT[2] : BASALT[0], { vary: 0.05 }).move(((k + 0.5) / 11 - 0.5) * 0.55, 0.43 + (k % 2) * 0.012, 0.1, () => b.lathe([[0, 0], [0.024, 0.01], [0.021, 0.055], [0.008, 0.078]], 5, { smooth: false }));
        b.use(BRASS, { glow: 1, vary: 0 }).tube([[-half - 0.02, 0.665, 0.135], [half + 0.02, 0.665, 0.135]], 0.013, 6);
        for (const s of [-1, 1]) b.use('#4a3b40', { vary: 0 }).tube([[s * (half - 0.01), 0.665, 0.02], [s * (half - 0.01), 0.665, 0.15]], 0.011, 5);
        b.use('#3f3338', { vary: 0 }).move(0.16, low - 0.03, 0.125, () => b.roll(-0.12, () => b.slab([[-0.075, 0], [-0.03, -0.018], [0.03, -0.018], [0.075, 0], [0.03, 0.018], [-0.03, 0.018]], 0.02)));
        b.use(LAVATHREAD, { glow: 2, vary: 0 }).move(0.16, low - 0.03, 0.137, () => b.roll(-0.12, () => b.box(0.05, 0.014, 0.006, { bevel: 0, middle: true })));
        // Le fanion des tisserands, à chaque bout de la poutre.
        for (const s of [-1, 1]) b.move(s * (half + 0.085), high - 0.055, 0.1, () => banner(b, 0.1, 0.24, '#4a3b40'));
      }));
      // La coulée que l'on file : de la gargouille au creuset, du creuset aux trois fuseaux.
      b.use(BASALT[1], { vary: 0.03 }).tube([[-0.29, 0.52, -0.2], [-0.4, 0.505, -0.05], [bowl[0], 0.51, bowl[2] - 0.04]], [0.036, 0.032, 0.03], 6);
      b.use(LAVA, { glow: 2, vary: 0 }).tube([[-0.29, 0.54, -0.2], [-0.4, 0.525, -0.05], [bowl[0], 0.527, bowl[2] - 0.02]], 0.021, 5);
      column(b, bowl[0], bowl[2], 0.42, 0.062, { lean: 0, sides: 8 });
      b.move(...bowl, () => {
        b.use(BASALT[2], { vary: 0.03 }).lathe([[0.05, -0.1], [0.105, -0.045], [0.122, 0.012], [0.12, 0.03], [0.098, 0.03], [0.09, 0.008]], 10, { smooth: false });
        b.use(LAVA, { glow: 2, vary: 0 }).lathe([[0.1, 0.014], [0.055, 0.017]], 12);
        b.use(MOLTEN, { glow: 2, vary: 0 }).lathe([[0.058, 0.018], [0, 0.021]], 10, { rough: 0.12 });
      });
      const reels: ReadonlyArray<readonly [number, number, number, string]> = [[-0.6, 0.27, 0.34, SAFFRON], [-0.45, 0.38, 0.4, SILVER[0]], [-0.28, 0.46, 0.34, WOAD]];
      for (const [x, z, h, yarn] of reels) {
        spindle(b, x, z, h, yarn, yarn === SILVER[0] ? LAVATHREAD : SILVER[2], yarn === SILVER[0] ? 2 : 0);
        const from: Vec3 = [lerp(bowl[0], x, 0.3), bowl[1] + 0.02, bowl[2] + 0.11];
        const to: Vec3 = [x, h * 0.6, z - 0.035];
        const mid: Vec3 = [lerp(from[0], to[0], 0.45), lerp(from[1], to[1], 0.62), lerp(from[2], to[2], 0.45)];
        b.use(MOLTEN, { glow: 2, vary: 0 }).tube([from, mid], [0.009, 0.005], 4);
        b.use(LAVATHREAD, { glow: 2, vary: 0 }).tube([mid, to], [0.005, 0.0035], 4);
      }
      // Les lés qui sèchent sur leurs perches : à droite deux longs, à gauche deux courts, dont celui du joueur.
      const rack = (x: number, wide: number, up: Flat, down: Flat): void => {
        b.use('#4a3b40', { vary: 0.03 });
        for (const s of [-1, 1]) for (const [y, z] of [up, down]) b.tube([[x + (s * wide) / 2, -0.25, z], [x + (s * wide) / 2, y + 0.05, z]], 0.013, 5);
        for (const [y, z] of [up, down]) b.tube([[x - wide / 2 - 0.03, y, z], [x + wide / 2 + 0.03, y, z]], 0.011, 5);
      };
      const [ra, rb]: Flat[] = [[1.0, -0.3], [0.44, 0.3]];
      rack(0.553, 0.285, ra, rb);
      const long = slackline(ra, rb, 0.05, 0.13);
      bolt(b, 0.483, 0.13, long, (i, j) => b.use(i % 3 ? SILVER[j % 3] : LAVATHREAD, { glow: 1, vary: 0.02, sway: 0.008 }));
      bolt(b, 0.623, 0.13, long, (i, j) => b.use(j % 4 === 2 ? CREAM : SAFFRON, { vary: 0.03, sway: 0.008 }), 3);
      const [la, lb]: Flat[] = [[1.0, -0.4], [0.62, -0.08]];
      rack(-0.515, 0.25, la, lb);
      const short = slackline(la, lb, 0.035, 0.15, 5);
      bolt(b, -0.575, 0.115, short, () => team(b, 0.008), 3);
      bolt(b, -0.455, 0.115, short, (i, j) => b.use(j % 3 === 1 ? SILVER[0] : WOAD, { vary: 0.03, sway: 0.008 }), 3);
    },
    decor: (b) => {
      // Les rouleaux prêts à partir, la corbeille de laine de roche.
      for (const [x, y, z, c, t] of [[0.36, 0.075, 0.44, SILVER[0], LAVATHREAD], [0.38, 0.075, 0.54, MADDER, SAFFRON], [0.37, 0.155, 0.49, SAFFRON, INKED]] as const) clothroll(b, x, y, z, 0.24, 0.047, c, t);
      b.move(0.17, 0.02, 0.36, () => {
        b.use('#6a5a60', { vary: 0.03 }).lathe([[0.06, 0], [0.085, 0.05], [0.09, 0.085], [0.076, 0.085], [0, 0.06]], 10, { smooth: false });
        for (let k = 0; k < 6; k++) b.use(SILVER[k % 3], { vary: 0.03 }).move(Math.sin(k * 1.26) * (k < 5 ? 0.045 : 0), 0.098 + (k < 5 ? 0 : 0.035), Math.cos(k * 1.26) * (k < 5 ? 0.045 : 0), () => b.ball(0.042, 0.034, 0.04, { detail: 0 }));
      });
    },
  };
};


const STEEL = ['#9aa3ab', '#878f98', '#adb5bb'] as const;
const WHITEHOT = '#fff0b8';
/** Une poutrelle en I couchée le long de z, l'âme debout. */
const girder = (b: Builder, x: number, y: number, z: number, long: number, s: number, color: string, glow: 0 | 2 = 0): void => {
  const [f, h, t] = [0.062 * s, 0.07 * s, 0.016 * s];
  const line: Flat[] = [[-f / 2, 0], [f / 2, 0], [f / 2, t], [t / 2, t], [t / 2, h - t], [f / 2, h - t], [f / 2, h], [-f / 2, h], [-f / 2, h - t], [-t / 2, h - t], [-t / 2, t], [-f / 2, t]];
  b.use(color, { glow, vary: 0.04 }).move(x, y, z, () => {
    line.forEach(([p, q], k) => { const [u, v] = line[(k + 1) % line.length]; b.face([[p, q, long / 2], [p, q, -long / 2], [u, v, -long / 2], [u, v, long / 2]], k === 1 || k === 7 ? 0.92 : 1); });
    for (const e of [1, -1]) for (const [w, y0, y1] of [[f, 0, t], [t, t, h - t], [f, h - t, h]]) { const p = box(w, y1 - y0, 0, y0).map(([u, v]): Vec3 => [u, v, (e * long) / 2]); b.face(e > 0 ? p : p.reverse(), 1.12); }
  });
};
/** Deux rails sur leurs traverses de basalte, le long de z. */
const track = (b: Builder, z0: number, z1: number, gauge: number, y = 0.036): void => {
  const n = Math.round((z1 - z0) / 0.075);
  for (let k = 0; k < n; k++) b.use(pick(b, BASALT), { vary: 0.05 }).move(0, y, lerp(z0, z1, (k + 0.5) / n), () => b.box(gauge + 0.09, 0.014, 0.034, { bevel: 0 }));
  for (const s of [-1, 1]) b.use(STEEL[2], { glow: 1, vary: 0.02 }).move((s * gauge) / 2, y + 0.012, (z0 + z1) / 2, () => { b.box(0.024, 0.008, z1 - z0, { bevel: 0 }); b.box(0.012, 0.026, z1 - z0, { bevel: 0 }); });
};
/** Une toiture en dents de scie, les crêtes le long de z : une joue de braise vitrée face à l'est, un pan de cuivre qui redescend. */
const sawtooth = (b: Builder, w: number, d: number, low: number, rise: number, n: number, own: (k: number) => boolean): void => {
  for (let k = 0; k < n; k++) {
    const [x0, x1] = [(k / n - 0.5) * w, ((k + 1) / n - 0.5) * w];
    const roof = pan([x0, low + rise, d / 2], [x1, low, d / 2], [x1, low, -d / 2], [x0, low + rise, -d / 2]);
    shell(b, roof, 3, 4, 0.018, (i, j) => b.use(COPPERY[(i * 2 + j) % 3], { glow: 1, vary: 0.04 }), () => b.use('#5d3328', { vary: 0 }), () => b.use('#9c5038', { glow: 1, vary: 0 }));
    b.use('#dc8258', { glow: 1, vary: 0.02 });
    for (const v of [0, 0.25, 0.5, 0.75, 1]) b.tube([over(roof, 0, v, 0.004), over(roof, 1, v, 0.004)], 0.0065, 3);
    if (own(k)) frieze(b, (u, v) => roof(lerp(0.88, 0.2, v), lerp(0.04, 0.96, u)), 0.14, 1, 5, 0.014, 0.14);
    // Les deux pignons de la dent, leur baie de braise.
    for (const s of [1, -1]) b.move(0, 0, s * (d / 2 - 0.022), () => {
      const tri = (e: number): Flat[] => [[x0 + e, low + e * 0.4], [x1 - e * 2.6, low + e * 0.4], [x0 + e, low + rise - e * 2.2]];
      const put = (e: number, z: number): void => { const p = tri(e).map(([x, y]): Vec3 => [x, y, s * z]); b.face(s > 0 ? p : p.reverse()); };
      b.use(LAVABRICK, { vary: 0.02 }); put(0, 0);
      b.use('#d8501f', { glow: 2, vary: 0 }); put(0.028, 0.003);
      b.use('#ffab4e', { glow: 2, vary: 0 }); put(0.046, 0.005);
    });
    // La joue vitrée, à l'ouest de chaque dent.
    b.use('#ff9a44', { glow: 2, vary: 0 }).face([[x0, low, -d / 2 + 0.02], [x0, low, d / 2 - 0.02], [x0, low + rise - 0.012, d / 2 - 0.02], [x0, low + rise - 0.012, -d / 2 + 0.02]]);
    b.use(FLANGE, { vary: 0 });
    for (let j = 0; j <= 5; j++) bar(b, [x0 - 0.004, low, lerp(-d / 2 + 0.02, d / 2 - 0.02, j / 5)], [x0 - 0.004, low + rise, lerp(-d / 2 + 0.02, d / 2 - 0.02, j / 5)], 0.012, 0.01, [0, 0, 1]);
  }
};

/** Industriel : l'aciérie de la terre. Un convertisseur en poire basculé par sa roue dentée verse l'acier blanc dans la poche ; le vent vient d'un puits de vapeur, pas d'un gramme de charbon. */
const steamSteel = (): Partial<Craft> => {
  const [hx, hz, w, d, top] = [-0.25, -0.2, 0.62, 0.46, 0.5];
  const face = hz + d / 2;
  const PALE = '#b3a49c';
  const [cx, cy, cz, yaw, tilt] = [0.3, 0.73, -0.13, -0.42, 1.78];
  /** Là où tombe la coulée, au-dessus des rails. */
  const reach = 0.4;
  const [px, pz] = [cx + Math.sin(yaw) * reach, cz + Math.cos(yaw) * reach];
  /** La poire, l'axe des tourillons à l'origine ; le bec est désaxé, comme aux vraies. */
  const pear: ReadonlyArray<readonly [r: number, y: number]> = [[0, -0.255], [0.1, -0.25], [0.17, -0.2], [0.216, -0.08], [0.226, 0], [0.214, 0.08], [0.182, 0.16], [0.135, 0.25], [0.105, 0.33]];
  return {
    seed: 7144,
    base: (b) => {
      yard(b, 0.71, 1, { from: 0.68 });
      b.move(px, 0, 0, () => track(b, 0.08, 0.66, 0.12));
    },
    walls: (b) => {
      b.move(hx, 0, hz, () => {
        lavabrick(b, w, d, 0, top, 0.2, 0.09);
        b.use(PALE, { vary: 0.03 });
        loft(b, oblong(w, d, 0.01), [[0, top - 0.02], [0.02, top - 0.008], [0.02, top + 0.012], [0, top + 0.018]]);
        b.move(-w / 2, 0.28, 0, () => b.turn(-Math.PI / 2, () => { for (const x of [-0.11, 0.11]) b.move(x, 0, 0, () => oriel(b, 0.12, 0.2)); }));
        for (const x of [-0.16, 0.16]) b.move(x, 0.28, -d / 2, () => b.turn(Math.PI, () => oriel(b, 0.12, 0.2)));
      });
      b.move(-0.4, 0.29, face + 0.004, () => oriel(b, 0.13, 0.2));
      b.move(-0.055, 0.06, face + 0.006, () => roundDoor(b, 0.115, { frame: PALE, sill: PALE, metal: BRASS, step: 0.1 }));
      // La fosse du convertisseur : deux piles de brique, les paliers.
      b.move(cx, 0, cz, () => b.turn(yaw, () => {
        for (const s of [-1, 1]) b.move(s * 0.285, 0, 0, () => {
          lavabrick(b, 0.1, 0.2, 0, cy - 0.18, 0.2, 0.08);
          b.use(PALE, { vary: 0.02 }).move(0, cy - 0.18, 0, () => b.box(0.13, 0.026, 0.23, { bevel: 0.004 }));
          b.use(FLANGE, { glow: 1, vary: 0.02 }).move(0, cy - 0.154, 0, () => b.box(0.08, 0.12, 0.17, { bevel: 0, taper: 1, taperZ: 0.55 }));
          b.move(0, cy, 0, () => b.roll(Math.PI / 2, () => { b.use(BRASS, { glow: 1, vary: 0 }).lathe([[0, -0.052], [0.062, -0.05], [0.062, 0.05], [0, 0.052]], 12); }));
        });
      }));
    },
    roof: (b) => {
      b.move(hx, 0, hz, () => sawtooth(b, w + 0.05, d + 0.06, top + 0.016, 0.23, 3, (k) => k !== 1));
      // Le vent : du puits de vapeur à la poire, par le tourillon.
      b.move(0.6, 0, -0.32, () => wellhead(b, 0.92, 0.05, 1.3));
      const end: Vec3 = [cx + Math.cos(yaw) * 0.37, cy, cz - Math.sin(yaw) * 0.37];
      pipe(b, [[0.6, cy, -0.32], [end[0] + 0.05, cy, end[2] - 0.13], [end[0] + 0.05, cy, end[2] + 0.01], [end[0] - 0.04, cy, end[2] - 0.02]], 0.032, { flanges: [0.5, 1.4] });
      pipe(b, [[hx + 0.12, top + 0.02, hz - 0.18], [hx + 0.12, 0.92, hz - 0.18], [0.36, 0.92, -0.46], [0.57, 0.6, -0.36]], 0.026, { flanges: [0.6, 1.3, 1.8] });
      b.move(hx + 0.12, 0.93, hz - 0.18, () => relief(b, 1.05));
    },
    trade: (b) => {
      b.move(cx, cy, cz, () => b.turn(yaw, () => {
        b.pitch(tilt, () => {
          b.use(COPPERY[0], { glow: 1, vary: 0.02 }).lathe(pear, 20);
          const at = (y: number): number => { const k = Math.max(1, pear.findIndex((p) => p[1] >= y)); return lerp(pear[k - 1][0], pear[k][0], (y - pear[k - 1][1]) / (pear[k][1] - pear[k - 1][1])); };
          // Les cercles rivetés, la ceinture au joueur, le col rougi.
          for (const y of [-0.165, 0.175]) { b.use(FLANGE, { glow: 1, vary: 0.02 }).lathe([[at(y), y - 0.002], [at(y) + 0.013, y + 0.002], [at(y + 0.03) + 0.013, y + 0.028], [at(y + 0.03), y + 0.032]], 20); for (let k = 0; k < 12; k++) b.use(BRASS, { glow: 1, vary: 0 }).turn((k / 12) * TAU, () => b.move(0, y + 0.015, at(y + 0.015) + 0.013, () => b.box(0.014, 0.014, 0.012, { bevel: 0, middle: true }))); }
          for (let k = 0; k < 20; k++) for (const [y0, y1] of [[-0.08, 0], [0, 0.08]]) { const p = (u: number, y: number): Vec3 => polar(u / 20, at(y) + 0.006, y); if (k % 4 > 1) b.use(CREAM, { vary: 0.02 }); else team(b, 0); b.face([p(k, y0), p(k + 1, y0), p(k + 1, y1), p(k, y1)]); }
          b.use(FLANGE, { glow: 1, vary: 0 }).lathe([[at(-0.095) - 0.002, -0.095], [at(-0.09) + 0.014, -0.09], [at(-0.075) + 0.014, -0.074], [at(-0.07) - 0.002, -0.07]], 20).lathe([[at(0.07) - 0.002, 0.07], [at(0.075) + 0.014, 0.074], [at(0.09) + 0.014, 0.09], [at(0.095) - 0.002, 0.095]], 20);
          b.use('#c8401a', { glow: 2, vary: 0 }).lathe([[0.108, 0.31], [0.124, 0.318], [0.12, 0.35], [0.092, 0.35], [0.088, 0.31]], 16);
          b.use('#ffb03a', { glow: 2, vary: 0 }).lathe([[0.094, 0.335], [0.05, 0.333]], 14);
          b.use(WHITEHOT, { glow: 2, vary: 0 }).lathe([[0.066, 0.337], [0, 0.34]], 12);
        });
        // La grande roue dentée qui bascule la poire.
        b.move(-0.345, 0, 0, () => b.turn(-Math.PI / 2, () => gear(b, 0.135, 11, 0.035, () => b.use(BRASS, { glow: 1, vary: 0.02 }), () => b.use(FLANGE, { glow: 1, vary: 0.02 }))));
      }));
      // La coulée : une corde d'acier blanc dans sa gaine d'or, et les étincelles.
      b.move(px, 0, pz, () => {
        const up = (f: number, y: number): Vec3 => [-Math.sin(yaw) * f, y, -Math.cos(yaw) * f];
        const lip = cy + Math.cos(tilt) * 0.34;
        const fall: Vec3[] = [up(0.1, lip + 0.02), up(0.05, lip + 0.012), up(0.012, lip - 0.045), up(0, lip - 0.16), up(0, 0.25)];
        b.use('#ffb03a', { glow: 2, vary: 0 }).tube(fall, [0.05, 0.05, 0.04, 0.032, 0.038], 8);
        b.use(WHITEHOT, { glow: 2, vary: 0 }).tube(fall.map(([x, y, z]): Vec3 => [x, y + 0.008, z + 0.016]), [0.038, 0.04, 0.032, 0.026, 0.031], 8);
        for (let k = 0; k < 16; k++) { const a = k * 2.4; const q = 0.075 + 0.1 * ((k * 0.37) % 1); b.use(k % 3 ? MOLTEN : WHITEHOT, { glow: 2, vary: 0 }).move(Math.sin(a) * q, 0.28 + ((k * 0.61) % 1) * 0.2, Math.cos(a) * q, () => b.ball(0.012, 0.012, 0.012, { detail: 0 })); }
        // La poche sur son wagonnet, pleine de blanc.
        b.use(FLANGE, { vary: 0.03 }).move(0, 0.09, 0, () => b.box(0.18, 0.03, 0.24, { bevel: 0.004 }));
        for (const x of [-1, 1]) for (const z of [-1, 1]) upright(b, [x * 0.052, 0.087, z * 0.075], [x * 0.075, 0.087, z * 0.075], () => b.use(STEEL[1], { glow: 1, vary: 0.03 }).lathe([[0, 0], [0.036, 0], [0.036, 0.02], [0, 0.021]], 9));
        b.use('#5a4348', { glow: 1, vary: 0.02 }).lathe([[0.07, 0.115], [0.09, 0.13], [0.11, 0.24], [0.122, 0.246], [0.122, 0.264], [0.1, 0.264], [0.098, 0.235]], 14);
        team(b, 0);
        b.lathe([[0.096, 0.158], [0.104, 0.16], [0.111, 0.2], [0.1, 0.202]], 14);
        b.use('#ffb03a', { glow: 2, vary: 0 }).lathe([[0.104, 0.244], [0.064, 0.247]], 12);
        b.use(WHITEHOT, { glow: 2, vary: 0 }).lathe([[0.068, 0.248], [0, 0.251]], 10);
      });
    },
    decor: (b) => {
      // Les poutrelles, celle du dessus encore rouge.
      b.move(-0.43, 0.035, 0.3, () => b.turn(0.3, () => {
        for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) girder(b, (k - (2 - r) / 2) * 0.085, r * 0.076, (b.random() - 0.5) * 0.03, 0.4, 1.08, r === 2 ? '#ff7a2a' : STEEL[(k + r) % 3], r === 2 ? 2 : 0);
      }));
      // Les lingots, du blanc au gris, à mesure qu'ils refroidissent.
      const cooling: ReadonlyArray<readonly [string, 0 | 2]> = [['#ffc35a', 2], ['#ff8a3a', 2], ['#d8501f', 2], ['#8a5a55', 0], [STEEL[1], 0]];
      cooling.forEach(([c, glow], k) => { const [x, y, z] = polar(0.2 - k * 0.026, 0.56); b.use(c, { glow, vary: 0.02 }).move(x, y + 0.03, z, () => b.turn((0.2 - k * 0.026) * TAU, () => b.box(0.075, 0.1, 0.065, { bevel: 0.008, taper: 0.78 }))); });
      lamppost(b, -0.2, 0.57, 0.3);
    },
  };
};


const LEMON = '#ffd94f';
/** Les couleurs du plastique, vives sur la dalle sombre. */
const PLASTIC = ['#ff6f61', '#3fc0b4', LEMON, '#f59ac0', '#6fa8e8'] as const;
/** Une colonne de l'atome : des tronçons pastel, des plateaux clairs à garde-corps, un dôme. */
const still = (b: Builder, r: number, h: number, color: string, decks: readonly number[], own?: readonly [number, number]): void => {
  b.use(CREAM, { vary: 0.01 }).lathe([[r * 1.5, -0.25], [r * 1.5, 0.05], [r * 1.3, 0.068], [r, 0.07]], 14);
  // Au pied, la braise de la terre : c'est elle qui fait bouillir.
  b.use('#ff7a2a', { glow: 2, vary: 0 }).lathe([[r * 1.2, 0.066], [r * 1.12, 0.115]], 14);
  b.use(color, { vary: 0.01 }).lathe([[r * 1.24, 0.113], [r, 0.18], [r, h - r * 0.8], [r * 0.82, h - r * 0.32], [r * 0.45, h - r * 0.06], [0, h]], 14);
  if (own) { const [y0, y1] = own; const n = 12; for (let k = 0; k < n; k++) { if (k % 2) b.use(CREAM, { vary: 0 }); else b.use(WHITE, { tint: 1, vary: 0 }); const p = (u: number, y: number): Vec3 => polar(u, r * 1.03 + 0.003, y); b.face([p(k / n, y0), p((k + 1) / n, y0), p((k + 1) / n, y1), p(k / n, y1)]); } }
  for (const y of decks) {
    b.use(CREAM, { vary: 0 }).lathe([[r * 0.98, y - 0.018], [r * 1.62, y - 0.006], [r * 1.62, y + 0.008], [r * 0.98, y + 0.01]], 14);
    b.use(CORAL, { vary: 0 }).tube(Array.from({ length: 13 }, (_, k): Vec3 => polar(k / 12, r * 1.56, y + 0.062)), 0.006, 3);
    for (let k = 0; k < 6; k++) b.tube([polar(k / 6, r * 1.56, y), polar(k / 6, r * 1.56, y + 0.062)], 0.0045, 3);
  }
};
/** Un tuyau pastel aux coudes ronds, ses colliers clairs. */
const duct = (b: Builder, path: readonly Vec3[], r: number, color: string): void => recast(b, (c, s) => (c === FLANGE ? [CREAM, { ...s, glow: 0 }] : [color, { vary: 0.01 }]), () => pipe(b, path, r, { around: 6 }));
/** Une sphère de lave sur ses pieds : la coque sombre, une ceinture de verre où le feu remue, la calotte rayée. */
const lavaball = (b: Builder, r: number, y: number, cap: string | null): void => {
  const ball = (v: number): Flat => { const a = (v - 0.5) * Math.PI; return [Math.cos(a) * r, y + Math.sin(a) * r]; };
  for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * TAU; b.use(CREAM, { vary: 0.01 }).tube([[Math.sin(a) * r * 0.98, -0.2, Math.cos(a) * r * 0.98], [Math.sin(a) * r * 0.9, y - r * 0.25, Math.cos(a) * r * 0.9]], [r * 0.075, r * 0.06], 5); }
  const slice = (v0: number, v1: number, n: number, lift = 0): Array<readonly [number, number]> => Array.from({ length: n + 1 }, (_, k) => { const [q, h] = ball(lerp(v0, v1, k / n)); return [q + lift, h] as const; });
  b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 }).lathe(slice(0.02, 0.42, 4), 18);
  b.use('#e8481a', { glow: 2, vary: 0 }).lathe(slice(0.42, 0.52, 1), 18);
  b.use('#ff8a3a', { glow: 2, vary: 0 }).lathe(slice(0.52, 0.62, 1), 18);
  for (let k = 0; k < 7; k++) { const [q, h] = ball(0.49 + (k % 3) * 0.045); b.use('#ffc868', { glow: 2, vary: 0 }).move(...polar(k / 7 + 0.05, q * 0.95, h), () => b.ball(r * (0.13 + (k % 2) * 0.05), r * 0.15, r * (0.13 + (k % 2) * 0.05), { detail: 0 })); }
  for (const v of [0.42, 0.62]) { const [q, h] = ball(v); b.use(CREAM, { vary: 0 }).lathe([[q - 0.004, h - 0.012], [q + 0.012, h - 0.008], [q + 0.012, h + 0.008], [q - 0.006, h + 0.014]], 18); }
  b.use(mix(CRUST, EDGE, 0.16), { vary: 0.01 }).lathe(slice(0.62, 0.96, 4), 18);
  // Les coulées peintes, comme sur tous les volcans de cet âge.
  const n = 10;
  const longs = [0.66, 0.76, 0.7, 0.8];
  for (let i = 0; i < n; i++) {
    const paint = (): void => void (i % 2 ? b.use(CREAM, { vary: 0 }) : cap ? b.use(cap, { vary: 0.01 }) : b.use(WHITE, { tint: 1, vary: 0 }));
    const p = (u: number, v: number): Vec3 => { const [q, h] = ball(v); return polar((i + 0.5 + u) / n, q * 1.02 + 0.003, h + r * 0.02); };
    const long = longs[i % 4];
    for (let j = 0; j < 3; j++) { const [v0, v1] = [lerp(long, 0.96, j / 3), lerp(long, 0.96, (j + 1) / 3)]; paint(); b.face([p(-0.42, v0), p(0.42, v0), p(0.42, v1), p(-0.42, v1)]); }
    paint();
    b.face([p(-0.42, long), p(-0.22, long - 0.045), p(0.22, long - 0.045), p(0.42, long)]);
  }
  b.use(CREAM, { vary: 0 }).move(0, y + r * 0.96, 0, () => b.lathe([[r * 0.22, -0.01], [r * 0.22, 0.012], [r * 0.09, 0.02], [r * 0.09, 0.05], [0, 0.056]], 10));
};
/** Une chaise d'une seule coulée, sur quatre pieds de laiton. */
const mouldchair = (b: Builder, x: number, z: number, yaw: number, color: string, s = 1): void => void b.move(x, 0.036, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
  for (const p of [-1, 1]) for (const q of [-1, 1]) b.use(BRASS, { glow: 1, vary: 0 }).tube([[p * 0.055, 0, q * 0.055], [p * 0.03, 0.078, q * 0.03]], 0.005, 3);
  const seat: Spot = (u, v) => { const q = u * 2 - 1; const back = clamp((v - 0.45) / 0.55, 0, 1); return [q * (0.068 - 0.008 * v), 0.078 + back ** 1.5 * 0.13 + q * q * 0.018 * (1 - back), 0.066 - Math.min(v, 0.62) * 0.17 - back * 0.012 + q * q * (0.01 + back * 0.022)]; };
  shell(b, seat, 4, 5, 0.008, () => b.use(color, { vary: 0.01 }), () => b.use(mix(color, '#7a4a4c', 0.2), { vary: 0.01 }), () => b.use(mix(color, WHITE, 0.35), { vary: 0 }));
})));

/** Atomique : la raffinerie à la vapeur. Deux sphères de lave, trois colonnes pastel, et au bout des tuyaux une presse ronde qui pond des chaises, des seaux et des cerceaux de plastique. */
const steamCracker = (): Partial<Craft> => {
  const [hx, hz] = [-0.13, -0.2];
  const [px, pz] = [0.31, 0.12];
  return {
    seed: 7145,
    base: (b) => {
      terrazzo(b, 0.71, { wave: 1, bits: 22, lawn: 0.86 });
      b.use(CREAM, { vary: 0.01 }).move(hx, 0, hz, () => loft(b, oblong(0.5, 0.4, 0.06, 3), [[0, -0.25], [0, 0.038], [-0.012, 0.05]]));
    },
    walls: (b) => {
      // Le poste de conduite : une coque basse, du verre teinté sur la braise.
      b.move(hx, 0, hz, () => {
        const [w, d] = [0.42, 0.32];
        b.use(CRUST, { vary: 0.01 });
        loft(b, oblong(w - 0.02, d - 0.02, 0.02), [[0, 0.05], [0, 0.42]]);
        walls(b, w, d, (len, side) => {
          const m = side % 2 ? 3 : 4;
          for (let k = 0; k < m; k++) {
            const [x0, x1] = [(k / m - 0.5) * len, ((k + 1) / m - 0.5) * len];
            if (side || k === 0 || k === 3) { b.use(k % 2 ? '#e8682a' : '#d8501f', { glow: 2, vary: 0 }).face(flat(box(x1 - x0, 0.12, (x0 + x1) / 2, 0.06), -0.004)); b.use(k % 2 ? TINTED : '#f0a860', { glow: 1, vary: 0.02 }).face(flat(box(x1 - x0, 0.24, (x0 + x1) / 2, 0.18), -0.004)); }
            b.use(CREAM, { vary: 0 });
            bar(b, [x0, 0.05, 0], [x0, 0.42, 0], 0.016, 0.03, [1, 0, 0]);
          }
        });
      });
      b.move(-0.075, 0.05, hz + 0.166, () => roundDoor(b, 0.115, { frame: CREAM, sill: CREAM, step: 0.1, leaf: () => porthole(b, 0.115, () => b.use(CREAM, { vary: 0 })) }));
      // Les colonnes, de la plus haute à la plus basse.
      b.move(-0.3, 0, -0.44, () => still(b, 0.088, 1.42, PEACH, [0.62, 1.12], [0.72, 1.02]));
      b.move(-0.04, 0, -0.52, () => still(b, 0.075, 1.14, LILAC, [0.86]));
      b.move(0.17, 0, -0.5, () => still(b, 0.062, 0.92, AQUAPALE, [0.66]));
      for (const [x, y, z, s] of [[-0.3, 1.43, -0.44, 1.7], [-0.04, 1.15, -0.52, 1.3], [0.17, 0.93, -0.5, 1.1]]) puff(b, x, y, z, s);
    },
    roof: (b) => {
      // Le toit en boomerang du poste.
      b.move(hx, 0, hz, () => {
        const wing: Spot = (u, v) => { const q = u * 2 - 1; const f = Math.abs(q); return [q * 0.29, 0.43 + 0.1 * f ** 1.7 + (1 - v) * 0.02, lerp(0.27 - 0.05 * f ** 1.6, -0.21, v)]; };
        shell(b, wing, 10, 3, 0.022, (_, j) => b.use(mix(CRUST, EDGE, 0.12 + (j % 2) * 0.05), { vary: 0.01 }), () => b.use(CORAL, { vary: 0.01 }), () => b.use(CREAM, { vary: 0 }));
        frieze(b, (u, v) => wing(u, v), 0.0, 0.36, 9, 0.006, 0.12);
        for (const f of [0.02, 0.98]) b.use(CREAM, { vary: 0 }).tube([0, 0.33, 0.67, 1].map((v) => over(wing, f, v, 0.004)), 0.012, 4);
      });
      // Les sphères de lave.
      b.move(0.46, 0, -0.27, () => lavaball(b, 0.2, 0.46, null));
      b.move(-0.54, 0, -0.08, () => lavaball(b, 0.145, 0.33, LILAC));
      // Les tuyaux : des colonnes aux sphères, de la grande sphère à la presse.
      duct(b, [[-0.3, 1.02, -0.36], [-0.3, 1.02, -0.27], [-0.54, 0.86, -0.12], [-0.54, 0.5, -0.09]], 0.022, CORAL);
      duct(b, [[-0.23, 0.52, -0.44], [-0.04, 0.52, -0.42], [0.17, 0.52, -0.42], [0.36, 0.56, -0.34]], 0.024, LEMON);
      duct(b, [[0.17, 0.8, -0.45], [0.17, 0.8, -0.36], [0.46, 0.8, -0.27], [0.46, 0.68, -0.27]], 0.02, CORAL);
      duct(b, [[0.5, 0.38, -0.09], [0.5, 0.38, 0.02], [px + 0.02, 0.5, pz], [px, 0.4, pz]], 0.026, AQUAPALE);
    },
    trade: (b) => {
      // La presse : un œuf pastel sur son socle, un cadran, une bouche d'où sort le tapis.
      b.move(px, 0, pz, () => {
        b.use(CREAM, { vary: 0.01 }).lathe([[0.135, -0.2], [0.135, 0.05], [0.12, 0.062]], 18);
        b.use(LILAC, { vary: 0.01 }).lathe([[0.118, 0.06], [0.135, 0.13], [0.132, 0.22], [0.1, 0.32], [0.05, 0.375], [0, 0.385]], 16);
        b.use(WHITE, { tint: 1, vary: 0 }).lathe([[0.1345, 0.19], [0.141, 0.193], [0.137, 0.232], [0.129, 0.235]], 16);
        b.move(0, 0.27, 0.112, () => b.pitch(-0.5, () => gauge(b, 0.034, 0.6)));
        b.use('#4a3a42', { vary: 0 }).move(0, 0.065, 0.118, () => plate(b, box(0.13, 0.09), 0.02));
      });
      b.move(px, 0, 0, () => {
        const [z0, z1, y] = [pz + 0.12, 0.6, 0.105];
        for (const s of [-1, 1]) { b.use(CREAM, { vary: 0 }).move(s * 0.066, y - 0.012, (z0 + z1) / 2, () => b.box(0.014, 0.03, z1 - z0, { bevel: 0.003, middle: true })); for (const z of [z0 + 0.08, z1 - 0.05]) b.use(BRASS, { glow: 1, vary: 0 }).tube([[s * 0.062, 0, z], [s * 0.06, y - 0.01, z]], 0.007, 4); }
        b.use('#5b4d54', { vary: 0.01 }).move(0, y - 0.012, (z0 + z1) / 2, () => b.box(0.118, 0.026, z1 - z0, { bevel: 0, middle: true }));
      });
      // Sur le tapis : un gobelet, un ballon, un seau ; à côté, deux chaises d'une seule coulée.
      b.move(px, 0.107, 0.31, () => b.use(PLASTIC[3], { vary: 0.01 }).lathe([[0, 0], [0.026, 0], [0.036, 0.062], [0.03, 0.062], [0.022, 0.012]], 10));
      b.move(px, 0.147, 0.41, () => { b.use(PLASTIC[2], { vary: 0.01 }).ball(0.043, 0.043, 0.043, { detail: 1 }); b.use(PLASTIC[0], { vary: 0 }).lathe([[0.043, -0.008], [0.0455, 0], [0.043, 0.008]], 14); });
      b.move(px, 0.107, 0.53, () => { b.use(PLASTIC[1], { vary: 0.01 }).lathe([[0, 0], [0.036, 0], [0.05, 0.075], [0.056, 0.08], [0.045, 0.077], [0.038, 0.02]], 12); b.use(CREAM, { vary: 0 }).tube(Array.from({ length: 7 }, (_, k): Vec3 => { const a = (k / 6) * Math.PI; return [Math.cos(a) * 0.051, 0.075 + Math.sin(a) * 0.045, 0]; }), 0.005, 4); });
      mouldchair(b, 0.5, 0.42, -0.55, PLASTIC[0], 1.05);
      mouldchair(b, 0.1, 0.53, 0.45, PLASTIC[4], 1.05);
      // Les granulés, un bac par couleur.
      for (const [k, x, z] of [[0, -0.5, 0.21], [1, -0.4, 0.36], [2, -0.23, 0.46]] as const) b.move(x, 0, z, () => {
        const c = PLASTIC[[1, 2, 3][k]];
        b.use(CREAM, { vary: 0.01 }).lathe([[0.075, 0], [0.086, 0.06], [0.09, 0.064], [0.078, 0.066], [0.074, 0.05]], 16);
        b.use(c, { vary: 0.02 }).lathe([[0.078, 0.056], [0.05, 0.09], [0.02, 0.112], [0, 0.115]], 12, { rough: 0.05 });
        for (let i = 0; i < 8; i++) { const f = Math.sqrt((i + 0.5) / 8); b.use(i % 3 ? c : mix(c, WHITE, 0.35), { vary: 0.05 }).move(Math.sin(i * 2.4) * 0.072 * f, 0.118 - f * 0.052, Math.cos(i * 2.4) * 0.072 * f, () => b.ball(0.012, 0.01, 0.012, { detail: 0 })); }
      });
    },
    decor: (b) => {
      // Les cerceaux, enfilés sur leur mât : la mode de l'année.
      b.move(0.57, 0, 0.2, () => {
        b.use(CREAM, { vary: 0 }).lathe([[0.05, -0.1], [0.05, 0.045], [0.014, 0.055], [0.012, 0.4], [0.022, 0.415], [0, 0.44]], 10);
        PLASTIC.slice(1).forEach((c, k) => b.use(c, { vary: 0 }).move(0, 0.07 + k * 0.026, 0, () => b.pitch((b.random() - 0.5) * 0.12, () => b.tube(Array.from({ length: 15 }, (_, i): Vec3 => polar(i / 14, 0.092 - k * 0.002, 0)), 0.014, 5))));
        b.use(PLASTIC[0], { vary: 0 }).move(0.012, 0.3, 0.012, () => b.pitch(1.2, () => b.tube(Array.from({ length: 15 }, (_, i): Vec3 => polar(i / 14, 0.088, 0)), 0.014, 5)));
      });
      aloe(b, 0.05, 0.03, 0.02, 0.07);
    },
  };
};


/** Un prisme taillé, de quatre, cinq ou huit pans : rouge encore au pied, clair en haut, la pointe en biseau. */
const prism = (b: Builder, foot: Vec3, tip: Vec3, r: number, sides: 4 | 5 | 8, tint: string, o: { hot?: number; spin?: number } = {}): void => {
  const { hot = 0.34, spin = b.random() * TAU } = o;
  const l = size(sub(tip, foot));
  upright(b, foot, tip, () => {
    const lean = b.random() * TAU;
    const angle = (k: number): number => spin + (k / sides) * TAU + (sides === 8 ? (k % 2 ? 0.16 : -0.16) : 0);
    const at = (k: number, f: number, q = 1): Vec3 => [Math.sin(angle(k)) * r * q, f * l, Math.cos(angle(k)) * r * q];
    const neck = (k: number): Vec3 => { const p = at(k, 1); return [p[0] * 0.98, l - r * 1.7 + Math.cos(angle(k) - lean) * r * 0.5, p[2] * 0.98]; };
    const apex: Vec3 = [Math.sin(lean) * r * 0.22, l, Math.cos(lean) * r * 0.22];
    const rows: ReadonlyArray<readonly [number, string, 1 | 2 | 3]> = [[0, '#ff7a2a', 2], [hot * 0.4, '#ffa860', 2], [hot * 0.75, mix('#ffb070', tint, 0.5), 3], [hot, tint, 3]];
    for (let k = 0; k < sides; k++) {
      // Un pan sur deux plus clair : c'est la taille qui fait briller.
      const light = [1.04, 0.86, 0.97, 0.8][(k * (sides === 5 ? 3 : 1)) % 4];
      rows.forEach(([f, c, glow], j) => {
        const next = rows[j + 1];
        b.use(c, { glow, vary: 0.015 }).face([at(k, f, 0.86 + f * 0.14), at(k + 1, f, 0.86 + f * 0.14), next ? at(k + 1, next[0], 0.86 + next[0] * 0.14) : neck(k + 1), next ? at(k, next[0], 0.86 + next[0] * 0.14) : neck(k)], light);
      });
      b.use(mix(tint, WHITE, k % 2 ? 0.6 : 0.25), { glow: 3, vary: 0.01 }).face([neck(k), neck(k + 1), apex], k % 2 ? 1.06 : 0.9);
    }
    // Le reflet : une aiguille claire à fleur de deux pans.
    b.use('#fffaf0', { glow: 3, vary: 0 });
    for (const k of [0, Math.floor(sides / 2)]) { const m = (f: number, q: number): Vec3 => { const [p, c] = [at(k, f, 0.86 + f * 0.14), at(k + 1, f, 0.86 + f * 0.14)]; return [lerp(p[0], c[0], q) * 1.012, p[1], lerp(p[2], c[2], q) * 1.012]; }; b.face([m(hot * 1.1, 0.2), m(hot * 1.1, 0.42), m(1 - (r * 2.2) / l, 0.3)]); }
  });
};
const [ICE, ROSE, VIOLET] = ['#bfe6f5', '#fbbdb0', '#c6acf0'];

/** Stellaire : la cristallerie. Une géode de céramique noire recousue d'or, fendue par ce qui pousse dedans ; devant, la pépinière, de la graine au prisme. */
const lavaGeode = (): Partial<Craft> => {
  const [cz, rx, rz, high] = [-0.24, 0.45, 0.37, 0.6];
  /** Le bord de la coque, cassé en dents, plus bas devant. */
  const N = 20;
  const rim = (u: number): number => { const k = Math.round(((u % 1) + 1) % 1 * N) % N; return 0.7 + (k % 2 ? 0.13 : 0) + ((k * 7) % 5) * 0.03 - 0.1 * Math.cos((k / N) * TAU); };
  const skin: Spot = (u, v) => { const [i, f] = [Math.floor(u * N), u * N - Math.floor(u * N)]; const e = v * lerp(rim(i / N), rim((i + 1) / N), f); const q = Math.cos(e) * (1 + 0.05 * Math.sin(e * 2)); return [Math.sin(u * TAU) * rx * q, 0.05 + Math.sin(e) * high, cz + Math.cos(u * TAU) * rz * q]; };
  return {
    seed: 7146,
    base: (b) => {
      lacquer(b, 0.71, { flow: 0.87, wave: 1, rings: [[0.6, 0.72, 13], [0.72, 0.83, 17]] });
      b.move(0, 0, cz, () => b.size(1, 1, rz / rx, () => {
        onyx(b);
        b.lathe([[rx + 0.075, -0.25], [rx + 0.075, 0.042], [rx + 0.055, 0.058], [rx - 0.03, 0.06]], 28);
        gilt(b);
        b.lathe([[rx + 0.057, 0.055], [rx + 0.064, 0.063], [rx + 0.046, 0.068], [rx + 0.038, 0.057]], 28);
      }));
      // Les veines qui portent la lave de la géode aux bassins de la pépinière.
      for (const line of [[[-0.26, 0.1], [-0.35, 0.19], [-0.385, 0.31]], [[-0.35, 0.19], [-0.46, 0.18]], [[0.26, 0.1], [0.34, 0.2], [0.355, 0.34], [0.3, 0.41], [0.23, 0.44]]]) vein(b, line.map(([x, z]): Vec3 => [x, 0.044, z]), 0.012, 5);
    },
    walls: (b) => {
      shell(b, skin, N, 5, 0.035, (i, j) => onyx(b, mix(ONYX, ONYXPALE, 0.12 * j + (i % 2) * 0.14)), (_, j) => b.use(['#ff8a3a', '#e8682a', '#c8502a', '#a8446a', '#8a5a9a'][j], { glow: j < 3 ? 2 : 1, vary: 0.06 }), () => gilt(b));
      kintsugi(b, skin, 9, 0.02, 0.5, 0.0075);
      frieze(b, skin, 0.52, 0.74, 24, 0.014, 0.2);
      gilt(b);
      b.tube(Array.from({ length: N + 1 }, (_, k) => over(skin, k / N, 0.75, 0.012)), 0.011, 5);
      b.move(0, 0.06, cz + rz + 0.012, () => { doorglow(b, 0.155, 0.11); roundDoor(b, 0.12, { frame: ONYX, sill: GOLD, deep: 0.045, step: 0.08, leaf: () => porthole(b, 0.12, () => gilt(b)) }); });
    },
    roof: (b) => {
      // Le fond de lave, puis le bouquet : les grands au milieu et derrière, les petits devant.
      b.move(0, 0, cz, () => b.size(1, 1, rz / rx, () => { b.use('#e8481a', { glow: 2, vary: 0 }).lathe([[0.38, 0.34], [0.2, 0.36]], 18); b.use('#ffab4e', { glow: 2, vary: 0 }).lathe([[0.21, 0.361], [0, 0.375]], 14, { rough: 0.1 }); }));
      const y = 0.3;
      const cluster: ReadonlyArray<readonly [Vec3, Vec3, number, 4 | 5 | 8, string]> = [
        [[0.01, y, cz - 0.03], [0.04, 1.36, cz - 0.07], 0.125, 8, ICE],
        [[-0.13, y, cz - 0.03], [-0.36, 1.1, cz - 0.12], 0.092, 5, VIOLET],
        [[0.16, y, cz - 0.05], [0.42, 1.0, cz - 0.16], 0.088, 4, ROSE],
        [[-0.09, y, cz + 0.11], [-0.2, 0.88, cz + 0.22], 0.075, 4, ICE],
        [[0.12, y, cz + 0.1], [0.22, 0.98, cz + 0.17], 0.078, 5, VIOLET],
        [[0.02, y, cz + 0.15], [0.03, 0.74, cz + 0.29], 0.06, 8, ROSE],
        [[-0.21, y, cz + 0.05], [-0.42, 0.74, cz + 0.1], 0.055, 5, ICE],
        [[0.23, y, cz + 0.04], [0.43, 0.7, cz + 0.12], 0.055, 8, ICE],
        [[-0.04, y, cz - 0.13], [-0.1, 0.98, cz - 0.25], 0.07, 8, ROSE],
      ];
      for (const [foot, tip, r, n, tint] of cluster) prism(b, foot, tip, r, n, tint);
      // L'anneau qui taille le plus grand : un cercle d'or qui flotte, quatre têtes noires, un trait de feu chacune.
      b.move(0.035, 1.0, cz - 0.05, () => b.pitch(0.12, () => b.roll(0.1, () => {
        gilt(b);
        b.lathe([[0.215, -0.012], [0.232, 0], [0.215, 0.012], [0.205, 0], [0.215, -0.012]], 24);
        for (let k = 0; k < 4; k++) b.turn(0.5 + (k / 4) * TAU, () => {
          onyx(b, ONYXPALE);
          b.move(0, 0, 0.22, () => b.box(0.05, 0.055, 0.06, { bevel: 0.01, middle: true }));
          team(b, 0);
          b.move(0, 0.03, 0.22, () => b.box(0.034, 0.012, 0.044, { bevel: 0, middle: true }));
          b.use('#ff7a2a', { glow: 2, vary: 0 }).tube([[0, 0, 0.19], [0, 0, 0.115]], [0.012, 0.004], 4);
        });
      })));
    },
    trade: (b) => {
      // La pépinière : quatre bassins de lave en arc, la pousse y grandit de gauche à droite.
      const sizes = [0.07, 0.14, 0.21, 0.3] as const;
      sizes.forEach((h, k) => {
        const u = [-0.19, -0.14, 0.075, 0.127][k];
        const [x, , z] = polar(u, 0.5);
        b.move(x, 0, z, () => {
          onyx(b);
          b.lathe([[0.076, -0.05], [0.082, 0.05], [0.074, 0.066]], 12);
          gilt(b);
          b.lathe([[0.076, 0.062], [0.084, 0.068], [0.074, 0.076], [0.06, 0.066]], 12);
          b.use('#e8481a', { glow: 2, vary: 0 }).lathe([[0.064, 0.064], [0.03, 0.066]], 11);
          b.use('#ffc060', { glow: 2, vary: 0 }).lathe([[0.034, 0.067], [0, 0.069]], 9);
          prism(b, [0, 0.055, 0], [0.012, 0.07 + h, 0], 0.018 + h * 0.13, [4, 5, 8, 4][k] as 4 | 5 | 8, [ROSE, VIOLET, ICE, VIOLET][k], { hot: 0.3 });
          if (k > 0) prism(b, [0.028, 0.055, 0.012], [0.052, 0.07 + h * 0.55, 0.03], 0.012 + h * 0.07, 5, ICE, { hot: 0.3 });
          if (k > 1) prism(b, [-0.028, 0.055, 0.01], [-0.055, 0.07 + h * 0.62, 0.026], 0.012 + h * 0.07, 4, ROSE, { hot: 0.3 });
        });
      });
    },
    decor: (b) => {
      for (const [x, z, s] of [[-0.6, -0.02, 0.09], [0.6, -0.04, 0.09]]) aloe(b, x, 0.03, z, s);
    },
  };
};

// -------------------------------------------------------------- noms

/** Rien ne gèle ici : toutes les pièces, même celles qui viennent de la prairie, sont dessinées sans neige. */
const warm = (changes: Record<string, Change>): Record<string, Change> => Object.fromEntries(Object.entries(changes).map(([name, change]) => [name, (plain: Craft): Craft => {
  const craft = { ...plain, ...(typeof change === 'function' ? change(plain) : change) };
  const thaw = (draw: Draw): Draw => (b) => {
    const use = b.use;
    b.use = (color, stuff = {}) => use.call(b, color, { ...stuff, snow: 0 });
    draw(b);
    b.use = use;
  };
  return { ...craft, base: thaw(craft.base), walls: thaw(craft.walls), roof: thaw(craft.roof), trade: thaw(craft.trade), decor: thaw(craft.decor) };
}]));

export const VOLCANO_AGES: Record<string, () => MeshData> = landed('volcano', warm({
  'make:hearth@2': ziggurat(),
  'make:hearth@3': blackKeep(),
  'make:hearth@4': steamHall(),
  'make:hearth@5': crater(),
  'make:hearth@6': lavaLotus(),
  'make:hut@2': terraceHouse(),
  'make:hut@3': redGable(),
  'make:hut@4': boilerCottage(),
  'make:hut@5': lavaWave(),
  'make:hut@6': onyxPearl(),
  'make:store@2': stocked(lavaCellars()),
  'make:store@3': stocked(blackBarn()),
  'make:store@4': stocked(steamDepot()),
  'make:store@5': stocked(lavaConch()),
  'make:store@6': stocked(onyxGeodes()),
  'make:field@2': crescents(),
  'make:field@3': vineyard(),
  'make:field@4': steamgarden(),
  'make:field@5': orchidarium(),
  'make:field@6': clochegarden(),
  'make:workshop@2': aged(2, knappers()),
  'make:workshop@3': aged(3, mastersHall()),
  'make:workshop@4': aged(4, vaultedWorks()),
  'make:workshop@5': aged(5, waveworks()),
  'make:workshop@6': aged(6, veinloom()),
  'make:smelter@2': aged(2, coneFurnace(), BRIMSTONE),
  'make:smelter@3': aged(3, keepForge(), BRIMSTONE),
  'make:smelter@4': aged(4, steamFurnace(), BRIMSTONE),
  'make:smelter@5': aged(5, craterFurnace(), BRIMSTONE),
  'make:smelter@6': aged(6, onyxForge(), BRIMSTONE),
  'make:tower@2': aged(2, columnWatch()),
  'make:tower@3': cragKeep(),
  'make:tower@4': aged(4, steamBeacon()),
  'make:tower@5': aged(5, craterRadar()),
  'make:tower@6': aged(6, floatingDrums(), { [HONEY]: '#e8a05a' }),
  'make:camp@2': aged(2, columnTent()),
  'make:camp@3': aged(3, ramparttent()),
  'make:camp@4': aged(4, boilerTent(), { '#efe2c8': '#b3a49c', '#ae6549': LAVABRICK }),
  'make:camp@5': aged(5, starSail(), { '#b0753f': CREAM }),
  'make:camp@6': aged(6, flameTent()),
  'make:barracks@2': aged(2, blackArena(), { '#f5e8cf': '#746a70', '#a39a8c': '#655c63', '#b9b0a2': '#a5968f' }),
  'make:barracks@3': aged(3, lavaMoat(), { '#a2967f': SEAM, '#c9bda6': BASALT[0], '#b6a98f': '#a5968f', '#d6cbb4': BASALT[2] }),
  'make:barracks@4': aged(4, steamBarracks(), { '#efe2c8': '#b3a49c', '#ae6549': LAVABRICK }),
  'make:barracks@5': aged(5, shieldDome(), { '#b0753f': '#7a4a4c' }),
  'make:barracks@6': aged(6, sailCloister()),
  'make:market@2': aged(2, basaltstoa(), { '#8a4fa8': '#d8321f', '#a566c0': '#e8502f', '#3f6fa0': '#372e43', '#8e5f3a': '#93878b', '#a5764a': '#a5968f' }),
  'make:market@3': aged(3, blackHall(), { '#f3e4c6': '#6d6369', '#7a5034': '#4a3b40', '#3f6fa0': '#372e43', '#5f8f4a': '#c0432c', '#a9d65c': '#ffb03a', '#d8ae78': '#a5968f' }),
  'make:market@4': aged(4, steamArcade(), { '#efe2c8': '#b3a49c', '#4f8f5a': '#d8501f', '#4f6f9a': '#372e43' }),
  'make:market@5': aged(5, hatmarket(), { '#2f9aa8': CRUST, '#4fb3bf': LILAC, '#b0753f': '#7a4a4c' }),
  'make:market@6': aged(6, lavaSun(), { '#6b9f49': '#5f8f6e', '#86a86a': '#7fae86', '#b7d866': '#ff9a5a', '#fff4df': ONYXPALE, '#bfe3d6': '#c9b3e6' }),
  'make:lore@2': learned(2, signhouse(), { '#b5aa9b': '#82777c', [WOOD]: BASALT[0], '#b98a58': BASALT[2] }),
  'make:lore@3': learned(3, blackCollege(), { '#f3e4c6': '#6d6369', '#8d6040': '#5f4c52' }, true),
  'make:lore@4': learned(4, steamAcademy(), { '#efe2c8': '#b3a49c', '#3f7fae': '#5a2f45' }),
  'make:lore@5': learned(5, lavaPlanet(), { '#3fbf9f': '#ff7a3a', '#b4ebe0': '#ffd0a8', '#a9f0dc': '#ffb45a' }),
  'make:lore@6': learned(6, blackObservatory()),
  'make:factory@2': native(2, ashworks()),
  'make:factory@3': native(3, lavaweavers()),
  'make:factory@4': native(4, steamSteel()),
  'make:factory@5': native(5, steamCracker()),
  'make:factory@6': native(6, lavaGeode()),
}));
