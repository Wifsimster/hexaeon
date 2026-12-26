import { barrel, WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { clamp, cross, dice, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb } from '../lib/engine/mesh.ts';
import {
  along, basket, cloth, CREAM, cream, crown, facing, firepit, hanging, heap, HEARTH_FIRE, hoop, jar, normal, over, pan, pennon, pole, rock, ROPE, size, TAU, team, WHITE, type Spot,
} from '../buildings.ts';
import {
  AMBER, AQUA, arch, ASHLAR, awning, bar, blocks, blooms, box, BRICK, BRONZE, bronzeShield, CERAMIC, ceramic, CHROME, CLAYTILE, clock, COPPER, disc, DRESSED, drum, frieze, gaslight, GLASS, glazed, GOLD, halo, hearthstone, HONEY, IRON, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, PATINA,
  pans, petal, PLASTER, plate, recast, roundDoor, sash, SEA, sheer, SHELLAC, shell, shrub, slopes, starburst, TEAK, tiles, timber, walls, type Craft, type Flat, type Skin,
} from '../epochs.ts';
import { arc, bullseye, curtain, teeth } from './arms.ts';
import { landed } from './plans.ts';

/**
 * La montagne, du bronze (2) au stellaire (6). Le lieu impose toujours la même chose : du vent, du froid, de la pente, la roche
 * partout et peu de bois. On bâtit donc bas et large, le dos au rocher, sur une terrasse que l'on a montée soi-même.
 * Ce qui change est la réponse : murs cyclopéens et bronze, puis chalets de mélèze sur pied de pierre, puis granit, ardoise et
 * viaducs, puis béton doux, toits en A et télécabines, puis dômes pris dans la roche, où poussent des cristaux.
 */

// ------------------------------------------------------------- matières

export const STONES = ['#d6cfc2', '#c6bfb2', '#b3aca1', '#cfc2b0', '#beb7ad'] as const;
export const LAUZE = ['#7c7f86', '#8b8f96', '#9aa0a6', '#898685', '#a3a4a4'] as const;
export const CLIFF = ['#a7a198', '#979188', '#b6b0a6'] as const;
export const LARCH = ['#b87741', '#a76838', '#c98d55'] as const;
export const LARCH_DARK = '#7d4a29';
export const GRANITE = ['#c8cbcd', '#b6bbbf', '#d8dad9'] as const;
export const PALE = '#ebe9e2';
export const SLATES = ['#626a74', '#727b85', '#565e69'] as const;
export const CONCRETE = '#e6e1d6';
export const FLAG = ['#b7a996', '#a0968a', '#cbbfac', '#8f877d'] as const;
export const ICE = '#a6dcf0';
const DEEP = '#5fb1d6';
const SNOW = '#f7fbfd';
const CORE = '#7d766c';
const GRAVEL = '#b5ab9a';
const HORN = '#5d4a3d';

type Tone = readonly [number, number, number];
const tone = (hex: string, k = 1): Tone => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Tone;
const times = (c: Tone, k: number): Tone => c.map((x) => Math.min(255, x * k)) as unknown as Tone;
const pick = <T>(b: Builder, all: readonly T[]): T => all[Math.floor(b.random() * all.length) % all.length];
const span = (s: Spot, v: number, u0: number, u1: number): number => { let l = 0; for (let k = 0; k < 16; k++) l += size(sub(s(lerp(u0, u1, (k + 1) / 16), v), s(lerp(u0, u1, k / 16), v))); return l; };
const loops = (s: Spot, u0: number, u1: number, v: number): boolean => u1 - u0 > 0.999 && size(sub(s(u0, v), s(u1, v))) < 0.01;
/** Des largeurs inégales qui remplissent [u0, u1] ; `wild` : combien. */
const shares = (b: Pick<Builder, 'random'>, n: number, u0: number, u1: number, wild = 1, slip = 0): number[] => { const cuts = [0]; for (let k = 0; k < n; k++) cuts.push(cuts[k] + 1 + (b.random() - 0.5) * 0.84 * wild); return cuts.map((c) => u0 + (c / cuts[n] + slip) * (u1 - u0)); };

// --------------------------------------------------------------- pierre

interface Courses { rows: number; width?: number; deep?: number; u0?: number; u1?: number; colors?: readonly string[]; gap?: (p: Vec3) => boolean; wild?: number; snow?: number; bend?: number }
/** Un mur de pierres, assise par assise. `wild` : 1 pour la pierre sèche, 0 pour la pierre taillée ; `gap` ouvre une porte. */
export function courses(b: Builder, wall: Spot, o: Courses): void {
  const { rows, width = 0.14, deep = 0.024, u0 = 0, u1 = 1, colors = STONES, gap, wild = 1, snow = 0.6 } = o;
  const r = b.random;
  const closed = loops(wall, u0, u1, 0);
  const cols = gap ? Math.max(4, Math.round(span(wall, 0.5, u0, u1) / 0.07)) : (o.bend ?? (closed ? 14 : 1));
  const deck = gap ? rows * 2 : 1;
  b.use(mix(CORE, colors[1], 0.25), { vary: 0, snow: 0 });
  for (let i = 0; i < cols; i++) for (let k = 0; k < deck; k++) {
    const [a, c, d, e] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols), k / deck, (k + 1) / deck];
    if (!gap?.(wall((a + c) / 2, (d + e) / 2))) b.face([over(wall, a, d, -0.012), over(wall, c, d, -0.012), over(wall, c, e, -0.012), over(wall, a, e, -0.012)]);
  }
  const lay = shares(b, rows, 0, 1, wild * 0.7);
  b.use('#ffffff', { snow });
  for (let k = 0; k < rows; k++) {
    const [lo, hi] = [lay[k], lay[k + 1]];
    const n = Math.max(1, Math.round(span(wall, (lo + hi) / 2, u0, u1) / width));
    const half = wild < 0.3 && k % 2 && !closed ? 0.5 : 0;
    const cuts = shares(b, n, u0, u1, wild, closed ? r() : 0);
    const lean = cuts.map((_, q) => (q % n ? ((r() - 0.5) * 0.36 * wild * (u1 - u0)) / n : 0));
    for (let q = half ? -1 : 0; q < n; q++) {
      const [ca, cc] = half ? [Math.max(u0, (cuts[q] ?? u0) + (half * (u1 - u0)) / n), Math.min(u1, cuts[q + 1] + (half * (u1 - u0)) / n)] : [cuts[q], cuts[q + 1]];
      const [a0, a1] = q < 0 ? [u0, u0 + (half * (u1 - u0)) / n] : [ca, cc];
      if (a1 - a0 < 0.004) continue;
      const m = (a0 + a1) / 2;
      const c = tone(pick(b, colors), 0.95 + r() * 0.1);
      const out = deep * (1 - wild * 0.5 + r() * wild * 0.95);
      const j = wild ? lean : [];
      if (gap?.(wall(m, (lo + hi) / 2))) continue;
      const p = (u: number, l: number, h: number): Vec3 => over(wall, u + l, h, -0.01);
      const [jl, jr] = q < 0 ? [0, 0] : [j[q] ?? 0, j[q + 1] ?? 0];
      const base = [p(a0, -jl, lo), p(a1, -jr, lo), p(a1, jr, hi), p(a0, jl, hi)];
      const nrm = normal(wall, m, (lo + hi) / 2);
      const f = base.map((s, e): Vec3 => {
        const [side, rise] = [sub(base[e ^ 1], s), sub(base[3 - e], s)];
        const [i1, i2] = [Math.min(0.3, (0.006 + r() * 0.012 * wild) / (size(side) || 1)), Math.min(0.3, (0.005 + r() * 0.01 * wild) / (size(rise) || 1))];
        return [0, 1, 2].map((x) => s[x] + side[x] * i1 + rise[x] * i2 + nrm[x] * (out + 0.01)) as unknown as Vec3;
      });
      b.face(f, 1, c).face([f[3], f[2], base[2], base[3]], 1, times(c, 1.12)).face([base[0], f[0], f[3], base[3]], 1, times(c, 0.9)).face([f[1], base[1], base[2], f[2]], 1, times(c, 0.9));
    }
  }
}
/** Quatre murs qui se resserrent vers le haut ; `door` : l'ouverture de la façade (milieu, largeur, hauteur). */
function fort(b: Builder, w: number, d: number, y0: number, y1: number, lean: number, o: Omit<Courses, 'gap'> & { door?: readonly [number, number, number]; which?: readonly number[] }): void {
  const { door, which, ...rest } = o;
  const e = (rest.deep ?? 0.024) * 0.8;
  walls(b, w, d, (len, side) => {
    const h = len / 2 + e;
    courses(b, pan([-h, y0, 0], [h, y0, 0], [h - lean, y1, -lean], [-h + lean, y1, -lean]), { ...rest, gap: door && !side ? (p) => Math.abs(p[0] - door[0]) < door[1] / 2 && p[1] < door[2] : undefined });
  }, which);
}
/** Le pignon d'un mur, du bord de toit `y0` au faîte `y1`, en z = 0. */
const pignon = (b: Builder, w: number, y0: number, y1: number, o: Courses): void => courses(b, pan([-w / 2, y0, 0], [w / 2, y0, 0], [0.012, y1, 0], [-0.012, y1, 0]), o);
/** Des dalles posées à plat sur une crête. */
export function caps(b: Builder, crest: (u: number) => Vec3, o: { u0?: number; u1?: number; wide?: number; thick?: number; width?: number; gap?: (u: number) => boolean; colors?: readonly string[]; wild?: number } = {}): void {
  const { u0 = 0, u1 = 1, wide = 0.1, thick = 0.03, width = 0.15, gap, colors = STONES, wild = 1 } = o;
  const r = b.random;
  const n = Math.max(1, Math.round(span((u) => crest(u), 0, u0, u1) / width));
  const cuts = shares(b, n, u0, u1, wild);
  b.use('#ffffff', { snow: 1 });
  for (let k = 0; k < n; k++) {
    if (gap?.((cuts[k] + cuts[k + 1]) / 2)) continue;
    const [p, q] = [crest(cuts[k]), crest(cuts[k + 1])];
    const t = sub(q, p);
    const m = unit(cross(t, [0, 1, 0]));
    const [y, w, c] = [thick * (1 + (r() - 0.3) * 0.5 * wild), wide * (0.5 + (r() - 0.5) * 0.12 * wild), tone(pick(b, colors), 0.97 + r() * 0.1)];
    const at = (e: Vec3, s: number, h: number, f: number): Vec3 => [e[0] + m[0] * s * w + t[0] * f, e[1] + h, e[2] + m[2] * s * w + t[2] * f];
    const j = [0, 0, 0, 0].map(() => 0.02 + r() * 0.06 * wild);
    const lay = (h: number): Vec3[] => [at(p, 1, h, j[0]), at(q, 1, h, -j[1]), at(q, -1, h, -j[2]), at(p, -1, h, j[3])];
    const [low, top] = [lay(-0.012), lay(y)];
    b.face(top, 1, times(c, 1.06));
    for (let e = 0; e < 4; e++) b.face([low[e], low[(e + 1) % 4], top[(e + 1) % 4], top[e]], 1, times(c, 0.9));
  }
}
interface Crag { sides?: number; steps?: number; oval?: number; foot?: number; colors?: readonly string[]; slim?: number; green?: number; frost?: number }
/** Un rocher : des bancs qui penchent tous du même côté, et la neige qui reste sur les ressauts. Rend sa cime. */
export function crag(b: Builder, x: number, z: number, r: number, h: number, o: Crag = {}): Vec3 {
  const { sides = 7, steps = 3, oval = 1, foot = -0.35, colors = CLIFF, slim = 0.6, green = 0.25, frost = 0.4 } = o;
  const own = { random: dice(Math.round(Math.abs(x * 31 + z * 17 + h * 7 + r * 3) * 1000)) };
  const any = (k: number): number => (own.random() - 0.5) * 2 * k;
  const spin = own.random() * 6;
  const angles = Array.from({ length: sides }, (_, k) => spin + ((k + any(0.42)) / sides) * TAU);
  const pull = (1 - slim) ** (1 / steps);
  let reach = angles.map(() => 0.8 + own.random() * 0.22);
  let shift: readonly [number, number] = [0, 0];
  const lay = (f: number, y: number, tilt: number, chips?: readonly number[]): Vec3[] => angles.map((a, k) => {
    const [dx, dz] = [Math.sin(a) * r * reach[k] * f + shift[0], Math.cos(a) * r * reach[k] * f * oval + shift[1]];
    return [x + dx, y + (dx * 0.5 - dz * 0.22) * tilt + (chips?.[k] ?? 0), z + dz];
  });
  const cuts = shares(own, steps, 0, 1);
  let from = lay(1.04, foot, 0);
  let tip: Vec3 = [x, h, z];
  for (let s = 0; s < steps; s++) {
    const y = h * cuts[s + 1] * (s === steps - 1 ? 0.93 : 1);
    const chips = angles.map(() => any((h / steps) * 0.17));
    const [edge, top] = [lay(0.95, y - 0.018, 1, chips), lay(0.88, y, 1, chips)];
    const color = colors[s % colors.length];
    b.use(color, { vary: 0.075, snow: 1 });
    for (let k = 0; k < sides; k++) {
      const [p, q, t, w] = [from[k], from[(k + 1) % sides], edge[(k + 1) % sides], edge[k]];
      if (k % 2) b.face([p, q, t]).face([p, t, w]); else b.face([p, q, w]).face([q, t, w]);
    }
    for (let k = 0; k < sides; k++) b.use(mix(color, '#fff6e4', k % 3 ? 0.14 : 0.36), { vary: 0.04, snow: 1 }).face([edge[k], edge[(k + 1) % sides], top[(k + 1) % sides], top[k]]);
    if (s < steps - 1) {
      reach = reach.map((q) => q * 0.93 * pull * (0.84 + own.random() * 0.3));
      shift = [shift[0] + any(r * 0.09), shift[1] - own.random() * r * 0.07];
      from = lay(1, y + 0.002, 1, chips);
      for (let k = 0; k < sides; k++) {
        const f = own.random();
        const [on, moss] = [f < frost, f > 1 - green];
        const lift = (p: Vec3): Vec3 => (on ? [p[0], p[1] + 0.012, p[2]] : p);
        b.use(on ? SNOW : mix(color, '#8b9a50', moss ? 0.55 : 0.08), { vary: on ? 0.01 : 0.05, snow: 1 }).face([top[k], top[(k + 1) % sides], lift(from[(k + 1) % sides]), lift(from[k])]);
      }
    } else {
      const m = top.reduce<Vec3>((q, p) => [q[0] + p[0] / sides, q[1] + p[1] / sides, q[2] + p[2] / sides], [0, 0, 0]);
      tip = [m[0] + r * 0.12, m[1] + r * 0.16, m[2] - r * 0.1];
      for (let k = 0; k < sides; k++) b.use(own.random() < frost + 0.25 ? SNOW : mix(colors[2], '#fff6e4', 0.12), { vary: 0.03, snow: 1 }).face([top[k], top[(k + 1) % sides], tip]);
    }
  }
  return tip;
}
/** Une plaque de neige qui ne fond pas, à l'ombre d'un mur. */
export const drift = (b: Builder, x: number, y: number, z: number, r: number, h = 0.03): void =>
  void b.use(SNOW, { vary: 0.01, snow: 1 }).move(x, y, z, () => b.turn(b.random() * 6, () => b.size(1, 1, 0.72, () => b.lathe([[r, -0.015], [r * 0.86, h * 0.55], [r * 0.45, h], [0, h * 1.08]], 8, { rough: 0.14 }))));
/** Une touffe d'herbe d'altitude, courte et un peu sèche. */
export function grass(b: Builder, p: Vec3, s = 1): void {
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + b.random();
    b.use(k === 3 ? '#c9b76c' : k % 2 ? '#8b9d4a' : '#a6b85e', { vary: 0.1, sway: 0.05, snow: 0.8 }).blade([p[0] + Math.cos(a) * 0.014, p[1], p[2] + Math.sin(a) * 0.014], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], (0.06 + b.random() * 0.05) * s, 0.026 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.97);
  }
}
type Reach = (a: number) => number;
interface Bed { rings?: ReadonlyArray<readonly [number, number, string]>; top?: number; rows?: number; width?: number; deep?: number; colors?: readonly string[]; wild?: number; floor?: string; rim?: number; rimColors?: readonly string[]; slabs?: number; slabColors?: readonly string[]; tufts?: number; drifts?: ReadonlyArray<readonly [number, number, number]> }
/** La terrasse que l'on monte avant de bâtir : un mur dans la pente, un rebord de dalles, un sol de gravier, la neige aux creux. */
function bed(b: Builder, reach: Reach, o: Bed = {}): void {
  const { top = 0.03, rows = 1, width = 0.17, deep = 0.02, colors = STONES, wild = 1, floor = GRAVEL, rim = 0.085, rimColors = colors, slabs = 0, slabColors = colors, tufts = 5, drifts = [] } = o;
  const at = (u: number, f: number, y: number): Vec3 => { const r = reach(u * TAU) * f; return [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r]; };
  const n = 24;
  b.use(mix(CORE, colors[2], 0.4), { vary: 0.03, snow: 0.2 });
  for (let k = 0; k < n; k++) b.face([at(k / n, 0.985, -0.3), at((k + 1) / n, 0.985, -0.3), at((k + 1) / n, 0.99, -0.07), at(k / n, 0.99, -0.07)]);
  courses(b, (u, v) => at(u, 0.99 - v * 0.02, lerp(-0.09, top, v)), { rows, width, deep, colors, wild, snow: 0.5 });
  for (const [f0, f1, c] of o.rings ?? [[0, 0.4, mix(floor, '#ffffff', 0.12)], [0.4, 0.74, floor], [0.74, 0.96, mix(floor, '#8b8c63', 0.22)]] as const) for (let k = 0; k < n; k++) {
    const quad = [at(k / n, f1, top + 0.003 - f1 * 0.004), at((k + 1) / n, f1, top + 0.003 - f1 * 0.004), at((k + 1) / n, f0, top + 0.003 - f0 * 0.004), at(k / n, f0, top + 0.003 - f0 * 0.004)];
    b.use(c, { vary: 0.03, snow: 0.85 }).face(f0 ? quad : quad.slice(0, 3));
  }
  if (rim) caps(b, (u) => at(u, 0.95, top), { wide: rim, thick: 0.018, width: width * 1.1, colors: rimColors, wild });
  for (let k = 0; k < slabs; k++) {
    const p = at(k * 0.382 + 0.05, 0.28 + 0.5 * Math.sqrt((k + 0.5) / slabs), top + 0.001);
    b.use(pick(b, slabColors), { vary: 0.05, snow: 0.9 }).move(p[0], p[1], p[2], () => { const r = 0.05 + b.random() * 0.03; b.lathe([[r, 0], [r * 0.88, 0.013], [0, 0.015]], 7, { smooth: false, rough: 0.12, spin: k }); });
  }
  for (let k = 0; k < tufts; k++) grass(b, at((k + b.random() * 0.7) / tufts, 0.9, top), 1.1);
  for (const [x, z, r] of drifts) drift(b, x, top, z, r);
}
/** Des marches de pierre qui montent vers -z ; la dernière affleure en `y1`. */
function stairs(b: Builder, x: number, z: number, w: number, n: number, y0: number, y1: number, colors: readonly string[] = STONES, tread = 0.07): void {
  for (let k = 0; k < n; k++) b.use(colors[k % 2 ? 0 : 3 % colors.length], { vary: 0.04, snow: 0.9 }).move(x, -0.1, z - k * tread, () => b.box(w * (1 - k * 0.04), 0.1 + lerp(y0, y1, (k + 1) / n), tread * 1.35, { bevel: 0.009 }));
}
/** Les claveaux d'une voûte et ses piédroits, en saillie ; le noir ou la lueur du dedans. */
export function vaulted(b: Builder, x: number, y: number, r: number, spring: number, z: number, o: { n?: number; w?: number; deep?: number; colors?: readonly string[]; inside?: string; glow?: 0 | 1 | 2; back?: number } = {}): void {
  const { n = 7, w = 0.05, deep = 0.06, colors = STONES, inside = '#2e261f', glow = 0, back = 0.004 } = o;
  b.use(inside, { vary: 0, snow: 0, glow }).face(arch(r * 2 + 0.004, spring + r, 8, x, y).map(([p, q]): Vec3 => [p, q, z + back]));
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI;
    const key = k === (n - 1) / 2 ? 1.35 : 1;
    b.use(colors[(k * 3) % colors.length], { vary: 0.05, snow: 0.6 }).move(x + Math.cos(a) * (r + w * 0.46 * key), y + spring + Math.sin(a) * (r + w * 0.46 * key), z + deep * 0.25, () => b.roll(a - Math.PI / 2, () => b.box(((r + w * 0.5) * Math.PI * 0.95) / n, w * key, deep, { bevel: 0, middle: true })));
  }
  const m = Math.max(1, Math.round(spring / 0.075));
  for (const s of [-1, 1]) for (let k = 0; k < m; k++) b.use(colors[(k * 2 + (s > 0 ? 1 : 0)) % colors.length], { vary: 0.05, snow: 0.3 }).move(x + s * (r + w * 0.48), y + (k * spring) / m, z + deep * 0.25, () => b.box(w * (k % 2 ? 1 : 1.25), spring / m - 0.003, deep, { bevel: 0 }));
}

// --------------------------------------------------------------- toits

interface Lauzes { rows: number; width?: number; thick?: number; from?: number; to?: number; u0?: number; u1?: number; colors?: readonly string[]; wild?: number; dye?: (row: number, k: number, n: number) => 0 | 1 | 2 }
/** Des lauzes : de grandes pierres plates, épaisses, posées à recouvrement. `dye` en peint : 1 à la couleur du joueur, 2 en clair. */
export function lauzes(b: Builder, roof: Spot, o: Lauzes): void {
  const { rows, width = 0.14, thick = 0.026, from = 0, to = 1, u0 = 0, u1 = 1, colors = LAUZE, wild = 1, dye } = o;
  const r = b.random;
  const closed = loops(roof, u0, u1, from);
  const cols = closed ? 14 : 3;
  for (let i = 0; i < cols; i++) for (let k = 0; k < 2; k++) {
    const [a, c, d, e] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols), lerp(from, to, k / 2), lerp(from, to, (k + 1) / 2)];
    const quad = [roof(a, d), roof(c, d), roof(c, e), roof(a, e)];
    b.use('#4d4a4b', { vary: 0, snow: 0 }).face(quad).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.014, z]).reverse(), 0.8);
  }
  const step = (to - from) / rows;
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to + (closed ? 0 : 0.01), v + step * 1.4);
    const n = Math.max(closed ? 6 : 1, Math.round(span(roof, v + step * 0.3, u0, u1) / width));
    const cuts = shares(b, n, u0, u1, wild, closed ? r() : 0);
    for (let i = 0; i < n; i++) {
      const w = (cuts[i + 1] - cuts[i]) * 0.02;
      const [a, c] = [cuts[i] + w, cuts[i + 1] - w];
      const lift = thick * (1.35 + r() * 0.75 * wild);
      const j = [r(), r(), r()].map((q) => v + (q - 0.55) * step * 0.32 * wild);
      const on = dye?.(k, i, n) ?? 0;
      const t = tone(on ? (on === 1 ? WHITE : CREAM) : r() < 0.1 * wild ? mix(pick(b, colors), '#c2a552', 0.3) : pick(b, colors), 0.95 + r() * 0.1);
      b.use('#ffffff', { snow: 1, tint: on === 1 ? 1 : 0 });
      const mid = lerp(a, c, 0.35 + r() * 0.3);
      const dip = j[1] - step * 0.12;
      const [fl, fm, fr] = [over(roof, a, j[0], lift), over(roof, mid, dip, lift), over(roof, c, j[2], lift)];
      const [gl, gm, gr] = [over(roof, a, j[0], lift - thick), over(roof, mid, dip, lift - thick), over(roof, c, j[2], lift - thick)];
      const [hl, hr] = [over(roof, a, top, thick * 0.5), over(roof, c, top, thick * 0.5)];
      b.face([hl, fl, fm, fr, hr], 1, t).face([gl, gm, fm, fl], 1, times(t, 0.72)).face([gm, gr, fr, fm], 1, times(t, 0.72));
      b.face([gl, fl, hl], 1, times(t, 0.8)).face([fr, gr, hr], 1, times(t, 0.8));
    }
  }
}
/** Une couche de neige qui tient sur un pan de toit, le bord fondu en festons. */
export function snowlay(b: Builder, roof: Spot, u0: number, u1: number, v0: number, v1: number, lift = 0.05, n = 7): void {
  // Bombée au milieu, amincie sur les bords ; le bas ondule sans faire de pointes.
  const puff = (i: number): number => 0.3 + 0.7 * Math.sin((i / n) * Math.PI) ** 0.5;
  const at = (i: number, j: number): Vec3 => over(roof, lerp(u0, u1, i / n), lerp(v0 + Math.max(0, Math.sin(i * 1.25 + u0 * 9)) * 0.09 * (v1 - v0) + (i % n ? 0 : (v1 - v0) * 0.16), v1, j / 2), lift * (j === 2 && v1 < 0.98 ? 0.35 : 1) * puff(i));
  for (let i = 0; i < n; i++) {
    b.use(SNOW, { vary: 0.008, snow: 1 });
    for (let j = 0; j < 2; j++) b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    const low = (k: number): Vec3 => { const p = at(k, 0); return [p[0], p[1] - lift * 0.95 * puff(k), p[2]]; };
    b.use(mix(SNOW, '#b7cfe0', 0.35), { vary: 0.01, snow: 1 }).face([low(i), low(i + 1), at(i + 1, 0), at(i, 0)]);
  }
}
/** Des pierres posées sur un toit, et la perche qu'elles calent : sans elles, le vent l'emporte. */
function ballast(b: Builder, roof: Spot, v: number, n: number, lift = 0.055, r = 0.032): void {
  b.use(LARCH[1], { vary: 0.05, snow: 0.6 }).tube([over(roof, -0.01, v, lift), over(roof, 0.5, v, lift), over(roof, 1.01, v, lift)], 0.012, 4);
  for (let k = 0; k < n; k++) { const p = over(roof, (k + 0.3 + b.random() * 0.4) / n, v + 0.035, lift + 0.012); rock(b, p[0], p[1], p[2], r * (0.85 + b.random() * 0.35), pick(b, STONES)); }
}

// ------------------------------------------------------------ bouquetins

/** Deux longues cornes annelées, arquées vers l'arrière, la base en y = 0. */
export function horns(b: Builder, s = 1, color = HORN, skin: Skin = { vary: 0.05, snow: 0.3 }, n = 7): void {
  b.size(s, s, s, () => {
    for (const q of [-1, 1]) {
      const path = Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = (k / n) * 2.8; return [q * (0.024 + 0.12 * (k / n) ** 1.2), Math.sin(a) * 0.18 + a * 0.012, 0.01 - (1 - Math.cos(a)) * 0.12]; });
      b.use(color, skin).tube(path, path.map((_, k) => 0.029 * (1 - k / (n + 0.4)) * (k % 2 ? 0.86 : 1.12) + 0.003), 5);
    }
  });
}
/** Un bouquetin sculpté, face à +z, l'emblème de la montagne ; environ 0,5 de haut avec ses cornes. */
function ibex(b: Builder, coat: string, horn: string, skin: Skin = {}, hornSkin: Skin = skin): void {
  b.use(coat, { vary: 0.03, snow: 0.5, ...skin });
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * 0.034, 0.19, z * 0.075], [x * 0.042, 0.1, z * 0.088 - (z < 0 ? 0.012 : 0)], [x * 0.04, -0.005, z * 0.082]], [0.03, 0.017, 0.014], 5);
  b.move(0, 0.215, -0.005, () => b.ball(0.062, 0.066, 0.13, { detail: 1 }));
  b.tube([[0, 0.22, 0.075], [0, 0.29, 0.125], [0, 0.355, 0.15]], [0.055, 0.041, 0.03], 7);
  b.move(0, 0.365, 0.175, () => b.pitch(0.45, () => b.ball(0.031, 0.033, 0.056, { detail: 1 })));
  b.tube([[0, 0.25, -0.12], [0, 0.28, -0.145]], [0.016, 0.005], 4);
  for (const q of [-1, 1]) b.blade([q * 0.022, 0.375, 0.155], [q, 0.15, -0.3], 0.055, 0.026, [0, 1, 0.3], 0.95, 0);
  b.blade([0, 0.345, 0.205], [0, -1, -0.1], 0.06, 0.026, [0, 0.1, 1], 0.85, 0);
  b.move(0, 0.385, 0.165, () => horns(b, 0.92, horn, { vary: 0.03, snow: 0.3, ...hornSkin }, 6));
}
/** Une chèvre du village ; `graze` baisse la tête vers l'herbe, `quilt` lui met la couverture du joueur. */
function goat(b: Builder, coat: string, patchy: string, o: { s?: number; graze?: number; quilt?: boolean; bell?: boolean } = {}): void {
  const { s = 1, graze = 0, quilt = false, bell = true } = o;
  b.size(s, s, s, () => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(z > 0 ? coat : patchy, { vary: 0.03, snow: 0.1 }).tube([[x * 0.045, 0.15, z * 0.09], [x * 0.047, 0.07, z * 0.095 - (z < 0 ? 0.012 : 0)], [x * 0.047, 0, z * 0.092]], [0.032, 0.017, 0.015], 5);
    b.use(coat, { vary: 0.02, snow: 0.3 }).move(0, 0.195, 0.005, () => b.ball(0.073, 0.077, 0.14, { detail: 1, under: 0.8 }));
    b.use(patchy, { vary: 0.03, snow: 0.3 }).move(0, 0.2, -0.08, () => b.ball(0.0745, 0.073, 0.078, { detail: 1, under: 0.8 }));
    b.tube([[0, 0.225, -0.13], [0, 0.275, -0.165]], [0.018, 0.005], 4);
    if (quilt) cloth(b, (u, v) => [Math.sin((u - 0.5) * 2.8) * 0.084, 0.197 + Math.cos((u - 0.5) * 2.8) * 0.088, -0.07 + v * 0.12], 5, 3, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)), 0.004);
    const nape: Vec3 = [0, lerp(0.33, 0.185, graze), lerp(0.165, 0.25, graze)];
    const chest: Vec3 = [0, 0.205, 0.09];
    b.use(coat, { vary: 0.02, snow: 0.2 }).tube([chest, [0, lerp(0.27, 0.215, graze), lerp(0.14, 0.18, graze)], nape], [0.058, 0.043, 0.034], 7);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0 }).tube([along(chest, nape, 0.5), along(chest, nape, 0.72)], [0.05, 0.046], 7);
    if (bell) { const p = along(chest, nape, 0.5); b.use('#e0a24c', { glow: 1, snow: 0, vary: 0 }).move(0, p[1] - 0.075, p[2] + 0.045, () => b.lathe([[0.022, 0], [0.018, 0.03], [0, 0.036]], 6)); }
    b.move(...nape, () => b.pitch(0.45 + graze * 0.75, () => {
      b.use(coat, { vary: 0.02, snow: 0.1 }).move(0, 0.012, 0.04, () => b.ball(0.036, 0.038, 0.064, { detail: 1 }));
      for (const q of [-1, 1]) {
        b.use(patchy, { snow: 0.1 }).blade([q * 0.028, 0.026, 0.01], [q, -0.15, -0.1], 0.062, 0.034, [0, 1, 0.2], 0.95, 0);
        b.use('#1c1512', { snow: 0 }).move(q * 0.032, 0.024, 0.055, () => b.ball(0.007, 0.009, 0.008, { detail: 0 }));
        b.use('#cdb98f', { vary: 0.04, snow: 0.1 }).tube([[q * 0.016, 0.04, 0.016], [q * 0.028, 0.1, -0.01], [q * 0.046, 0.115, -0.07], [q * 0.06, 0.085, -0.115]], [0.0155, 0.013, 0.009, 0.003], 4);
      }
      b.use(CREAM, { vary: 0.05, snow: 0 }).blade([0, -0.018, 0.075], [0, -1, -0.35], 0.07, 0.03, [0, 0.1, 1], 1, 0);
    }));
  });
}
/** Une cordelette de fanions, tendue dans le vent. */
function garland(b: Builder, from: Vec3, to: Vec3, n: number, sag = 0.1, s = 1): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - Math.sin(f * Math.PI) * sag, p[2]]; };
  b.use(ROPE, { vary: 0.02, snow: 0.2 }).tube(Array.from({ length: 7 }, (_, k) => at(k / 6)), 0.0065, 3);
  for (let k = 0; k < n; k++) {
    const [a, c, h] = [at((k + 0.16) / n), at((k + 0.84) / n), (0.085 + b.random() * 0.02) * s];
    cloth(b, (u, v) => { const p = along(a, c, u); return [p[0], p[1] - (1 - v) * h, p[2] + (1 - v) * 0.02]; }, 1, 1, () => (k % 3 === 1 ? cream(b, 0.03) : team(b, 0.03)), 0.004);
  }
}
/** Une tomme de fromage. */
const cheese = (b: Builder, x: number, y: number, z: number, r = 0.05, color = '#f0cd68'): void => void b.use(color, { vary: 0.05, snow: 0.3 }).move(x, y, z, () => b.lathe([[r, 0], [r, r * 0.55], [r * 0.9, r * 0.7], [0, r * 0.72]], 9));

// ------------------------------------------------------ bronze et fer (2)

export const GILT = '#e0a24c';
const METAL: Skin = { glow: 1, vary: 0.03, snow: 0.15 };
/** L'entrée : deux pierres debout, un linteau énorme plaqué de bronze, un battant aux couleurs du joueur. Le mur est en z = 0. */
function gate(b: Builder, w: number, h: number, heavy = 1): void {
  b.use('#2a201b', { snow: 0, vary: 0 }).face([[-w / 2 - 0.02, 0, 0.006], [w / 2 + 0.02, 0, 0.006], [w / 2, h + 0.01, 0.006], [-w / 2, h + 0.01, 0.006]]);
  b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 }).move(0, 0, 0.008, () => plate(b, [[-w * 0.47, 0.005], [w * 0.47, 0.005], [w * 0.42, h], [-w * 0.42, h]], 0.014));
  b.use(GILT, METAL);
  for (const f of [0.2, 0.7]) b.move(0, 0, 0.02, () => plate(b, box(w * 0.86, h * 0.09, 0, h * f), 0.008));
  b.move(w * 0.24, h * 0.5, 0.034, () => b.ball(0.016, 0.016, 0.012, { detail: 0 }));
  for (const s of [-1, 1]) b.use(STONES[s > 0 ? 1 : 3], { vary: 0.03, snow: 0.5 }).move(s * (w / 2 + 0.036 * heavy), -0.1, 0.035, () => b.roll(s * 0.05, () => b.box(0.08 * heavy, h + 0.105, 0.11, { bevel: 0.014, taper: 0.88 })));
  b.use(STONES[0], { vary: 0.03, snow: 0.9 }).move(0, h, 0.042, () => b.box(w + 0.23 * heavy, 0.088 * heavy, 0.135, { bevel: 0.018, taper: 0.93 }));
  b.use(GILT, METAL).move(0, h + 0.014, 0.108, () => plate(b, box(w + 0.14 * heavy, 0.036 * heavy), 0.006));
  for (let k = 0; k < 5; k++) b.move((k - 2) * (w + 0.08 * heavy) * 0.23, h + 0.014 + 0.018 * heavy, 0.116, () => b.ball(0.011, 0.011, 0.008, { detail: 0 }));
}
/** Le faîte de bronze d'un toit de lauzes, une paire de cornes à chaque bout. `path` va de gauche à droite. */
function ridge2(b: Builder, a: Vec3, c: Vec3, s = 1): void {
  b.use(mix(BRONZE, '#8a5526', 0.25), METAL).tube([a, along(a, c, 0.5), c], [0.032 * s, 0.03 * s, 0.032 * s], 6);
  const n = Math.round(size(sub(c, a)) / 0.09);
  b.use(GILT, METAL);
  for (let k = 0; k <= n; k++) b.move(...along(a, c, k / n), () => b.roll(Math.PI / 2, () => b.lathe([[0.031 * s, -0.009], [0.039 * s, 0], [0.031 * s, 0.009]], 6)));
  for (const [p, turn] of [[a, -Math.PI / 2], [c, Math.PI / 2]] as const) b.move(p[0], p[1] + 0.005, p[2], () => b.turn(turn, () => { b.ball(0.036 * s, 0.036 * s, 0.03 * s, { detail: 0 }); b.move(0, 0.01, 0.01, () => horns(b, 0.92 * s, '#c98a3c', METAL)); }));
}

const hut2: Partial<Craft> = (() => {
  const [cx, cz, w, d, eave, peak] = [-0.04, -0.1, 0.78, 0.48, 0.42, 0.86];
  const roof = pans(w + 0.13, w - 0.3, eave - 0.02, peak, -0.03, d + 0.15, 0.03);
  return {
    base: (b) => {
      bed(b, (a) => 0.63 + 0.02 * Math.cos(a * 2 + 2.6), { width: 0.2, deep: 0.028, slabs: 4, tufts: 6, drifts: [[-0.48, -0.26, 0.1], [0.46, -0.24, 0.08]] });
      crag(b, -0.39, -0.37, 0.26, 1.0, { steps: 4, slim: 0.55 });
      crag(b, 0.02, -0.46, 0.2, 0.7, { steps: 3 });
      crag(b, 0.39, -0.36, 0.24, 0.72, { steps: 3, slim: 0.5 });
      b.use('#8d8477', { vary: 0.02, snow: 0.6 }).move(cx, 0, cz, () => loft(b, oblong(w + 0.1, d + 0.1, 0.05), [[0, -0.3], [0, 0.05], [-0.015, 0.062]]));
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      // Des blocs que seuls des géants ont pu lever.
      fort(b, w, d, 0.03, eave, 0.035, { rows: 3, width: 0.19, deep: 0.034, door: [0, 0.2, 0.31] });
      b.move(0, 0.06, d / 2 - 0.01, () => gate(b, 0.19, 0.25));
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      roof.forEach((s, k) => {
        lauzes(b, s, { rows: 4, width: 0.13 });
        if (k % 2 === 0) frieze(b, s, 0.42, 0.7, 7, 0.062, 0.1); else frieze(b, s, 0.42, 0.7, 3, 0.062, 0.1);
      });
      ridge2(b, [-(w - 0.3) / 2 - 0.02, peak + 0.022, 0], [(w - 0.3) / 2 + 0.02, peak + 0.022, 0]);
      for (const [k, u] of [[0, 0.06], [0, 0.94], [0, 0.5], [2, 0.3], [2, 0.7]] as const) { const p = over(roof[k], u, 0.42, 0.075); rock(b, p[0], p[1], p[2], 0.032, pick(b, STONES)); }
    }),
    trade: (b) => {
      // Le bouclier au-dessus de la porte, l'auvent sur la dalle où l'on sert le fromage.
      b.move(cx, 0.45, cz + d / 2 + 0.055, () => b.pitch(-0.25, () => bronzeShield(b, 0.075, 11)));
      const x = 0.27;
      for (const s of [-1, 1]) pole(b, [x + s * 0.125, -0.1, 0.36], [x + s * 0.125, 0.31, 0.35], 0.014, WOOD_DARK, { around: 5 });
      b.move(x, 0, 0, () => awning(b, 0.28, [0.41, 0.13], [0.31, 0.38], 5, 1.06, 0.015));
      for (const s of [-1, 1]) b.use(STONES[2], { vary: 0.05, snow: 0.2 }).move(x + s * 0.085, 0, 0.27, () => b.box(0.06, 0.13, 0.1, { bevel: 0.01 }));
      b.use(STONES[0], { vary: 0.02, snow: 0.4 }).move(x, 0.125, 0.275, () => b.box(0.27, 0.032, 0.14, { bevel: 0.01 }));
      for (const [dx, y, r] of [[-0.075, 0, 0.044], [-0.07, 0.032, 0.04], [0.02, 0, 0.042]] as const) cheese(b, x + dx, 0.158 + y, 0.28, r);
      jar(b, x + 0.095, 0.285, 0.55, '#c8703f', 0.157);
    },
    decor: (b) => {
      stairs(b, cx, 0.31, 0.27, 2, 0.02, 0.06);
      // Le potager, sur son gradin, à l'abri d'un muret.
      const at = (u: number): Vec3 => [lerp(-0.56, -0.27, u), 0, lerp(0.17, 0.46, u) + 0.05 * Math.sin(u * 3.1)];
      courses(b, (u, v) => { const p = at(u); return [p[0] - 0.01, lerp(0, 0.1, v), p[2] + 0.01]; }, { rows: 2, width: 0.09, bend: 4 });
      b.use('#8a6a48', { vary: 0.03, snow: 0.8 }).face([at(0), at(0.33), at(0.67), at(1), [-0.27, 0, 0.2]].map((p): Vec3 => [p[0], 0.09, p[2]]));
      for (let k = 0; k < 5; k++) { const [x, z] = [-0.44 + (k % 3) * 0.075, 0.23 + (k > 2 ? 0.085 : 0) + (k % 3) * 0.03]; for (let q = 0; q < 5; q++) b.use(q % 2 ? '#a9c08a' : '#8bab70', { vary: 0.08, sway: 0.01, snow: 0.7 }).blade([x, 0.09, z], [Math.cos(q * 1.26), 0.7, Math.sin(q * 1.26)], 0.055, 0.05, [0, 1, 0], 0.9, 0.01, 0.01); }
      jar(b, 0.13, 0.42, 0.9, undefined, 0.03);
      rock(b, 0.5, 0.05, 0.1, 0.06, STONES[1]);
    },
  };
})();

const hearth2: Partial<Craft> = (() => {
  const [z0, w, d, eave, peak] = [-0.19, 0.92, 0.46, 0.5, 0.98];
  const roof = slopes(w + 0.09, d + 0.2, eave - 0.03, peak, -0.02, 0.03);
  const [pz, half] = [0.26, 0.23];
  let tip: Vec3 = [0.14, 1.5, -0.42];
  return {
    base: (b) => {
      bed(b, (a) => 0.7 + 0.015 * Math.sin(a * 3 + 1), { width: 0.21, deep: 0.03, slabs: 3, tufts: 5, drifts: [[-0.55, -0.16, 0.1], [0.56, -0.12, 0.1], [0.0, -0.6, 0.12]] });
      crag(b, -0.24, -0.47, 0.25, 1.12, { steps: 4, slim: 0.6 });
      tip = crag(b, 0.12, -0.47, 0.27, 1.5, { steps: 5, slim: 0.7 });
      crag(b, 0.44, -0.36, 0.2, 0.7, { steps: 3 });
      b.use('#8d8477', { vary: 0.02, snow: 0.6 }).move(0, 0, z0, () => loft(b, oblong(w + 0.12, d + 0.12, 0.05), [[0, -0.3], [0, 0.07], [-0.015, 0.085]]));
      b.use('#a9a093', { vary: 0.03, snow: 0.6 }).move(0, 0, 0.2, () => loft(b, oblong(0.6, 0.34, 0.04), [[0, -0.3], [0, 0.05], [-0.014, 0.062]]));
      stairs(b, 0, 0.5, 0.36, 2, 0.015, 0.062);
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        fort(b, w, d, 0.04, eave, 0.03, { rows: 3, width: 0.2, deep: 0.034 });
        for (const s of [1, 3]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, w / 2 - 0.045, () => pignon(b, d - 0.02, eave - 0.01, peak - 0.03, { rows: 3, width: 0.16, deep: 0.024 })));
        // Quatre boucliers de bronze gardent la façade.
        for (const s of [-1, 1]) b.move(s * 0.34, 0.27, d / 2 + 0.028, () => bronzeShield(b, 0.082, 12));
      });
      // La porte des bouquetins : deux murs qui s'avancent, un linteau pour trois hommes, le triangle de décharge.
      for (const s of [-1, 1]) {
        courses(b, pan([s * half - 0.055, 0.04, pz], [s * half + 0.055, 0.04, pz], [s * half + 0.045, 0.44, pz - 0.01], [s * half - 0.045, 0.44, pz - 0.01]), { rows: 3, width: 0.12, deep: 0.028 });
        const x = s * (half + 0.055);
        courses(b, s > 0 ? pan([x, 0.04, pz], [x, 0.04, 0.02], [x - 0.01, 0.44, 0.02], [x - 0.01, 0.44, pz]) : pan([x, 0.04, 0.02], [x, 0.04, pz], [x + 0.01, 0.44, pz], [x + 0.01, 0.44, 0.02]), { rows: 3, width: 0.16, deep: 0.028 });
      }
      b.move(0, 0.055, pz - 0.05, () => gate(b, 0.24, 0.31, 1.15));
      b.use(STONES[0], { vary: 0.02, snow: 0.8 }).move(0, 0.44, 0.15, () => b.box(0.64, 0.085, 0.3, { bevel: 0.02, taper: 0.97 }));
      b.use(GILT, METAL).move(0, 0.462, pz + 0.045, () => plate(b, box(0.52, 0.042), 0.006));
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.1 }).move(-0.24 + k * 0.06, 0.466, pz + 0.051, () => plate(b, box(0.046, 0.034), 0.004));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        for (const s of roof) { lauzes(b, s, { rows: 5, width: 0.14 }); frieze(b, s, 0.5, 0.76, 11, 0.064, 0.09); }
        ridge2(b, [-w / 2 - 0.02, peak + 0.05, 0], [w / 2 + 0.02, peak + 0.05, 0], 1.15);
        for (let k = 0; k < 6; k++) { const p = over(roof[k % 2], (k + 0.6) / 6.2, 0.3, 0.055); rock(b, p[0], p[1], p[2], 0.032, pick(b, STONES)); }
      });
      // Le toit du porche, et les deux bouquetins de bronze dressés contre leur colonne.
      b.move(0, 0, 0.09, () => b.turn(Math.PI / 2, () => {
        for (const s of slopes(0.34, 0.7, 0.51, 0.83)) lauzes(b, s, { rows: 3, width: 0.13 });
        b.use(BRONZE, METAL).tube([[-0.2, 0.855, 0], [0.19, 0.855, 0]], 0.026, 6);
      }));
      b.use('#4b433b', { vary: 0, snow: 0 }).face([[-0.26, 0.52, 0.215], [0.26, 0.52, 0.215], [0, 0.79, 0.215]]);
      b.move(0, 0.525, 0.238, () => {
        b.use(STONES[0], { vary: 0.02, snow: 0.3 }).lathe([[0.03, 0], [0.018, 0.02], [0.026, 0.15], [0.036, 0.16], [0.036, 0.18], [0, 0.185]], 8);
        for (const s of [-1, 1]) b.move(s * 0.155, 0.0, 0.012, () => b.turn(-s * Math.PI / 2, () => b.size(0.5, 0.5, 0.5, () => b.move(0, 0.02, 0.06, () => b.pitch(-0.72, () => ibex(b, GILT, '#8a5526', METAL))))));
      });
    },
    trade: (b) => {
      // La pierre levée du village, son bouquetin de bronze au sommet.
      b.move(-0.49, 0, 0.29, () => {
        for (let k = 0; k < 4; k++) rock(b, Math.sin(k * 1.57 + 0.4) * 0.11, 0.045, Math.cos(k * 1.57 + 0.4) * 0.11, 0.045, pick(b, STONES));
        b.use(STONES[1], { vary: 0.03, snow: 0.8 }).lathe([[0.1, -0.2], [0.098, 0.02], [0.1, 0.2], [0.086, 0.44], [0.088, 0.5], [0, 0.51]], 8, { smooth: false, rough: 0.05 });
        for (const y of [0.13, 0.33]) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }).lathe([[0.103, y], [0.111, y + 0.006], [0.105, y + 0.08], [0.095, y + 0.085]], 9);
        b.move(0, 0.505, 0, () => b.turn(0.35, () => b.size(0.92, 0.92, 0.92, () => ibex(b, GILT, '#8a5526', METAL))));
      });
      firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.125, 0);
      // Les landiers de bronze, à cornes.
      for (const s of [-1, 1]) b.move(HEARTH_FIRE[0] + s * 0.115, 0, HEARTH_FIRE[2] + 0.02, () => {
        b.use(GILT, METAL).tube([[0, 0, 0.04], [0, 0.18, 0.02]], [0.014, 0.011], 5);
        b.move(0, 0.18, 0.02, () => horns(b, 0.45, GILT, METAL, 5));
      });
    },
    decor: (b) => {
      // Des fanions descendent du piton : ils disent d'où vient le vent.
      const end: Vec3 = [0.62, 0.6, 0.02];
      pole(b, [end[0], -0.1, end[2]], [end[0], end[1] + 0.03, end[2]], 0.014, WOOD_DARK, { around: 5, tip: 'point' });
      garland(b, tip, end, 7, 0.1);
      garland(b, tip, [-0.52, 0.86, 0.25], 9, 0.1);
      pennon(b, [tip[0], tip[1] - 0.06, tip[2]], 0.36, 0.013, 0.34);
      jar(b, 0.53, 0.13, 1.05, undefined, 0.03);
      jar(b, 0.44, 0.18, 0.75, '#d9b27a', 0.03);
      for (const [x, y, z] of [[-0.33, 0.03, 0.44], [-0.33, 0.065, 0.44], [-0.25, 0.03, 0.49]] as const) cheese(b, x, y, z, 0.048);
    },
  };
})();

// ----------------------------------------------------------- médiéval (3)

/** Un mur de madriers de mélèze, croisés aux angles, posé sur le soubassement. */
function planks(b: Builder, w: number, d: number, y0: number, y1: number, n: number, o: { over?: number; skip?: readonly number[] } = {}): void {
  const { over: past = 0.045, skip = [] } = o;
  const h = (y1 - y0) / n;
  walls(b, w, d, (len, side) => {
    b.use(LARCH_DARK, { vary: 0, snow: 0 }).face([[-len / 2, y0, -0.018], [len / 2, y0, -0.018], [len / 2, y1, -0.018], [-len / 2, y1, -0.018]]);
    for (let k = 0; k < n; k++) if (!skip.includes(side)) b.use(LARCH[(k + side) % 3], { vary: 0.05, snow: 0.15 }).move(0, y0 + (k + (side % 2 ? 0.5 : 0)) * h, -0.014, () => b.box(len + past * 2, h * 0.93, 0.034, { bevel: 0 }));
  });
}
/** Un grand toit de lauzes à deux pans doux, son faîte le long de x, lesté de perches et de pierres ; planches de rive découpées. */
function chaletRoof(b: Builder, len: number, wide: number, low: number, high: number, o: { rows?: number; width?: number; stones?: number; dye?: Lauzes['dye']; boards?: boolean } = {}): Spot[] {
  const { rows = 5, width = 0.13, stones = 4, boards = true, dye = (row, k) => (row === rows - 2 ? (k % 2 ? 2 : 1) : row === rows - 3 && k % 2 === 0 ? 1 : 0) } = o;
  const roof = slopes(len, wide, low, high);
  for (const s of roof) {
    lauzes(b, s, { rows, width, dye });
    if (stones) { ballast(b, s, 0.16, stones); ballast(b, s, 0.83, stones - 1); }
    if (boards) for (const u of [0, 1]) {
      const e = u ? 0.012 : -0.012;
      const [p, q] = [s(u, -0.02), s(u, 1)];
      b.use(LARCH[2], { vary: 0.03, snow: 0.5 });
      bar(b, [p[0] + e, p[1] - 0.012, p[2]], [q[0] + e, q[1] - 0.006, q[2]], 0.02, 0.052, [1, 0, 0]);
    }
  }
  caps(b, (u) => [lerp(-len / 2 + 0.01, len / 2 - 0.01, u), high + 0.022, 0], { wide: 0.11, thick: 0.028, width: 0.12, colors: LAUZE });
  return roof;
}
/** Un balcon de bois découpé, ses fleurs ; le mur est en z = 0. */
function balcony(b: Builder, w: number, y: number, deep: number, flowers = true): void {
  b.use(LARCH[1], { vary: 0.03, snow: 0.6 }).move(0, y, deep / 2, () => b.box(w, 0.022, deep, { bevel: 0 }));
  for (const x of [-1, 0, 1]) b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }).tube([[x * w * 0.42, y - 0.09, 0], [x * w * 0.42, y, deep * 0.8]], 0.011, 4);
  const n = Math.round(w / 0.036);
  for (let k = 0; k < n; k++) b.use(LARCH[k % 2 ? 2 : 0], { vary: 0.04, snow: 0.2 }).move(((k + 0.5) / n - 0.5) * w, y + 0.018, deep - 0.012, () => plate(b, [[-0.013, 0], [0.013, 0], [0.007, 0.04], [0.013, 0.085], [-0.013, 0.085], [-0.007, 0.04]], 0.01));
  b.use(LARCH[2], { vary: 0.03, snow: 0.7 }).move(0, y + 0.098, deep - 0.006, () => b.box(w + 0.02, 0.018, 0.028, { bevel: 0 }));
  for (const s of [-1, 1]) b.move(s * w * 0.5, y + 0.098, deep / 2, () => b.box(0.016, 0.018, deep, { bevel: 0 }));
  if (!flowers) return;
  for (let k = 0; k < 7; k++) b.use('#7fa548', { vary: 0.05, sway: 0.02, snow: 0.6 }).move(((k + 0.5) / 7 - 0.5) * w * 0.9, y + 0.122, deep + 0.006, () => b.ball(0.026, 0.017, 0.02, { detail: 0 }));
  blooms(b, 10, (k) => [((k + 0.5) / 10 - 0.5) * w * 0.92, y + 0.134 + (k % 2) * 0.008, deep + 0.016], 0.013, ['#ff8fb0', '#ffffff', '#ffc2d2']);
}
/** Deux volets pleins, à la couleur du joueur, un cœur clair au milieu. */
function shutters(b: Builder, w: number, h: number): void {
  for (const s of [-1, 1]) b.move(s * (w / 2 + 0.034), -0.006, 0.004, () => {
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 });
    plate(b, box(0.04, h + 0.012), 0.012);
    b.use(CREAM, { vary: 0, snow: 0 }).face([[0, h * 0.42, 0.0135], [0.011, h * 0.56, 0.0135], [0, h * 0.66, 0.0135], [-0.011, h * 0.56, 0.0135]]);
  });
}
/** Une large cheminée de pierre, sa dalle posée sur quatre cales contre le vent. */
function flue(b: Builder, y0: number, y1: number, w = 0.13, d = 0.15, colors: readonly string[] = STONES, wild = 0.7): void {
  fort(b, w, d, y0, y1, 0.008, { rows: Math.max(2, Math.round((y1 - y0) / 0.075)), width: 0.075, deep: 0.014, colors, wild });
  b.use('#2a2320', { snow: 0 }).face([[-w / 2, y1 - 0.004, d / 2], [w / 2, y1 - 0.004, d / 2], [w / 2, y1 - 0.004, -d / 2], [-w / 2, y1 - 0.004, -d / 2]]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(colors[2], { snow: 0.3 }).move(x * w * 0.36, y1 - 0.01, z * d * 0.36, () => b.box(0.03, 0.05, 0.03, { bevel: 0 }));
  b.use(LAUZE[2], { vary: 0.03, snow: 1 }).move(0, y1 + 0.038, 0, () => b.box(w + 0.07, 0.024, d + 0.07, { bevel: 0.006 }));
  rock(b, 0.01, y1 + 0.075, 0, 0.03, STONES[0]);
}
/** Du bois fendu, rangé au sec contre un mur, sur `w` de long. */
function woodpile(b: Builder, w: number, rows: number, s = 0.036): void {
  const n = Math.floor(w / (s * 2.05));
  for (let r = 0; r < rows; r++) for (let k = 0; k < n - (r % 2); k++) {
    const [x, y] = [(k + 0.5 + (r % 2) * 0.5) * s * 2.05 - w / 2, s + r * s * 1.8];
    b.use(k % 3 ? '#8f6745' : '#7c5638', { vary: 0.07, snow: 0.2 }).tube([[x, y, 0], [x, y, 0.13]], s, 5);
    b.use('#e6c290', { vary: 0.05, snow: 0.3 }).face(Array.from({ length: 5 }, (_, q): Vec3 => [x + Math.cos((q / 5) * TAU) * s, y + Math.sin((q / 5) * TAU) * s, 0.131]));
  }
}

const hut3: Partial<Craft> = (() => {
  const [cx, cz, w, d] = [-0.02, -0.08, 0.6, 0.48];
  const [low, eave, peak] = [0.33, 0.6, 0.95];
  const front = cz + d / 2;
  return {
    base: (b) => {
      bed(b, (a) => 0.62 + 0.02 * Math.sin(a * 2 + 2), { width: 0.15, wild: 0.7, slabs: 5, tufts: 6, drifts: [[-0.46, -0.28, 0.1], [0.47, 0.02, 0.07]] });
      crag(b, -0.36, -0.37, 0.23, 0.9, { steps: 4, slim: 0.48 });
      crag(b, 0.34, -0.38, 0.22, 0.66, { steps: 3, slim: 0.45 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // Le pied de pierre, où l'on rentre les bêtes et le bois ; la maison de mélèze dessus.
        fort(b, w, d, -0.02, low, 0.02, { rows: 5, width: 0.12, wild: 0.75 });
        b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }).move(0, low - 0.012, 0, () => b.box(w + 0.12, 0.03, d + 0.13, { bevel: 0 }));
        planks(b, w + 0.08, d + 0.08, low + 0.018, eave + 0.02, 5);
        walls(b, w + 0.08, d + 0.08, (len, side) => {
          if (side % 2) return void b.move(0, low + 0.09, 0.004, () => { sash(b, 0.09, 0.11, { frame: LARCH[2], lit: side === 3, bars: [1, 1] }); shutters(b, 0.09, 0.11); });
          // Le pignon de planches debout, son cœur.
          b.use(LARCH_DARK, { vary: 0, snow: 0 }).face([[-len / 2, eave + 0.02, 0], [len / 2, eave + 0.02, 0], [0, peak - 0.02, 0]]);
          const n = 13;
          for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * len; const top = (q: number): number => lerp(peak - 0.03, eave + 0.02, Math.abs(q) / (len / 2)); const h = len / n / 2 - 0.002; b.use(LARCH[(k * 2) % 3], { vary: 0.05, snow: 0.1 }); plate(b, [[x - h, eave + 0.02], [x + h, eave + 0.02], [x + h, Math.max(eave + 0.021, top(x + h))], [x - h, Math.max(eave + 0.021, top(x - h))]], k % 2 ? 0.008 : 0.013); }
          b.move(0, eave + 0.08, 0.014, () => sash(b, 0.075, 0.1, { frame: LARCH[2], round: true, lit: !side, bars: [1, 0] }));
          for (const x of [-0.17, 0.17]) b.move(x, low + 0.08, 0.006, () => { sash(b, 0.1, 0.13, { frame: LARCH[2], lit: x > 0 && !side, bars: [1, 1] }); shutters(b, 0.1, 0.13); });
          if (!side) balcony(b, len + 0.04, low + 0.0, 0.1);
        });
      });
      b.move(cx - 0.1, 0.045, front + 0.01, () => roundDoor(b, 0.12, { frame: STONES[0], sill: STONES[1], metal: '#4a4542', deep: 0.03 }));
    },
    roof: (b) => {
      b.move(cx, 0, cz + 0.02, () => b.turn(Math.PI / 2, () => {
        const roof = chaletRoof(b, 0.82, 1.02, eave - 0.09, peak + 0.015, { rows: 5, width: 0.125, stones: 4 });
        snowlay(b, roof[1], 0.55, 1.0, 0.0, 0.2, 0.05, 5);
      }));
      b.move(cx + 0.2, 0, cz - 0.1, () => flue(b, 0.76, 1.12, 0.12, 0.15));
    },
    trade: (b) => {
      // L'auvent rayé couvre le bûcher et la table aux fromages.
      b.move(cx + 0.21, 0.03, front + 0.0, () => woodpile(b, 0.2, 3, 0.03));
      for (const s of [-1, 1]) pole(b, [cx + 0.21 + s * 0.13, -0.1, 0.36], [cx + 0.21 + s * 0.125, 0.24, 0.35], 0.012, LARCH[1], { around: 5 });
      b.move(cx + 0.21, 0, 0, () => awning(b, 0.26, [0.315, front + 0.05], [0.235, front + 0.24], 5, 1.06, 0.01));
    },
    decor: (b) => {
      // La fontaine : un tronc creusé, l'eau qui n'arrête jamais.
      b.move(-0.43, 0, 0.25, () => b.turn(0.75, () => {
        b.use(LARCH[1], { vary: 0.03, snow: 0.4 }).move(0, 0.03, 0, () => b.box(0.24, 0.085, 0.11, { bevel: 0.012 }));
        b.use('#6fc4dd', { glow: 1, vary: 0, snow: 0 }).face([[-0.1, 0.117, 0.038], [0.1, 0.117, 0.038], [0.1, 0.117, -0.038], [-0.1, 0.117, -0.038]]);
        b.use(LARCH[0], { vary: 0.03, snow: 0.6 }).move(0, 0, -0.075, () => b.box(0.05, 0.27, 0.05, { bevel: 0.008, taper: 0.8 }));
        b.use('#4a4542', { snow: 0.1 }).tube([[0, 0.2, -0.05], [0, 0.205, 0]], 0.008, 4);
        b.use('#c9ecf6', { glow: 1, vary: 0, snow: 0 }).tube([[0, 0.2, 0], [0, 0.17, 0.012], [0, 0.118, 0.016]], 0.006, 4);
      }));
      b.move(0.42, 0.03, 0.14, () => barrel(b, 0.85));
      for (const [x, y, z] of [[0.35, 0.03, 0.36], [0.35, 0.062, 0.36], [0.43, 0.03, 0.31]] as const) cheese(b, x, y, z, 0.044);
    },
  };
})();

const hearth3: Partial<Craft> = (() => {
  const [z0, w, d] = [-0.17, 0.86, 0.44];
  const [low, eave, peak] = [0.34, 0.6, 0.94];
  const [k0, kz, top] = [0.33, 0.045, 1.2];
  return {
    base: (b) => {
      bed(b, (a) => 0.7 + 0.015 * Math.sin(a * 3 + 1), { width: 0.17, wild: 0.6, slabs: 5, tufts: 5, drifts: [[-0.56, -0.12, 0.1], [0.57, -0.16, 0.09]] });
      crag(b, -0.42, -0.42, 0.27, 1.16, { steps: 4, slim: 0.56 });
      crag(b, 0.42, -0.42, 0.26, 0.86, { steps: 4, slim: 0.5 });
      crag(b, 0.02, -0.55, 0.18, 0.7, { steps: 3 });
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        fort(b, w, d, -0.02, low, 0.025, { rows: 4, width: 0.15, wild: 0.6 });
        b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }).move(0, low - 0.012, 0, () => b.box(w + 0.1, 0.03, d + 0.1, { bevel: 0 }));
        planks(b, w + 0.06, d + 0.06, low + 0.018, eave + 0.02, 5);
        walls(b, w + 0.06, d + 0.06, (len, side) => {
          for (const x of side % 2 ? [0] : [-0.3, 0.3]) b.move(x, low + 0.085, 0.004, () => { sash(b, 0.095, 0.12, { frame: LARCH[2], lit: x < 0 || side === 1, bars: [1, 1] }); shutters(b, 0.095, 0.12); });
          if (side % 2) { b.use(LARCH[1], { vary: 0.03, snow: 0.1 }); plate(b, [[-len / 2, eave + 0.02], [len / 2, eave + 0.02], [0, peak - 0.02]], 0.008); for (const x of [-0.12, 0, 0.12]) { b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }); timber(b, x, eave + 0.02, x, lerp(peak - 0.05, eave + 0.05, Math.abs(x) / (len / 2)), 0.014, 0.014); } }
        });
        for (const s of [-1, 1]) b.move(s * 0.32, 0.1, d / 2 - 0.012, () => vaulted(b, 0, 0, 0.055, 0.085, 0, { n: 5, w: 0.035, deep: 0.05, inside: LAMP, glow: 2 }));
      });
      // Le donjon : le pied s'évase, le haut porte un hourd de mélèze d'où l'on voit toute la vallée.
      b.move(0, 0, kz, () => {
        fort(b, k0 + 0.12, k0 + 0.12, -0.02, 0.4, 0.06, { rows: 4, width: 0.13, wild: 0.6, door: [0, 0.25, 0.33] });
        fort(b, k0, k0, 0.4, top, 0.012, { rows: 9, width: 0.12, wild: 0.6 });
        b.move(0, 0.055, k0 / 2 + 0.022, () => roundDoor(b, 0.125, { frame: STONES[0], sill: STONES[1], metal: '#4a4542', deep: 0.05 }));
        stairs(b, 0, k0 / 2 + 0.27, 0.36, 2, 0.02, 0.05);
        const g = k0 + 0.13;
        walls(b, k0, k0, () => { for (const x of [-0.12, 0, 0.12]) b.use(LARCH_DARK, { vary: 0.04, snow: 0.1 }).tube([[x, top - 0.16, -0.01], [x, top - 0.02, 0.07]], 0.013, 4); });
        b.use(LARCH[1], { vary: 0.03, snow: 0.3 }).move(0, top - 0.025, 0, () => b.box(g, 0.028, g, { bevel: 0 }));
        walls(b, g - 0.03, g - 0.03, (len, side) => {
          b.use('#3a271b', { vary: 0, snow: 0 }).face([[-len / 2, top, -0.005], [len / 2, top, -0.005], [len / 2, top + 0.21, -0.005], [-len / 2, top + 0.21, -0.005]]);
          const n = 9;
          for (let k = 0; k < n; k++) { const slit = k === 2 || k === 6; b.use(LARCH[(k + side) % 3], { vary: 0.05, snow: 0.2 }).move(((k + 0.5) / n - 0.5) * len, top, 0, () => plate(b, box(len / n - 0.004, slit ? 0.085 : 0.205), k % 2 ? 0.014 : 0.01)); }
          b.use(LARCH_DARK, { vary: 0.03, snow: 0.3 });
          timber(b, -len / 2 - 0.01, top + 0.2, len / 2 + 0.01, top + 0.2, 0.026, 0.02);
        });
        // La sonnaille : la cloche du village est celle de la chèvre meneuse, en plus grand.
        b.move(0, 0.86, k0 / 2 + 0.085, () => {
          b.use(LARCH_DARK, { snow: 0.2 }).tube([[0, 0.23, -0.1], [0, 0.23, 0.02]], 0.015, 5);
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).tube([[-0.055, 0.12, 0], [-0.05, 0.2, 0], [0, 0.235, 0], [0.05, 0.2, 0], [0.055, 0.12, 0]], 0.016, 4);
          b.use('#d69a45', METAL).lathe([[0.075, 0], [0.074, 0.025], [0.066, 0.04], [0.058, 0.115], [0.035, 0.135], [0, 0.138]], 10);
          b.use('#8a5a24', { snow: 0 }).move(0, -0.008, 0, () => b.ball(0.02, 0.024, 0.02, { detail: 0 }));
        });
        for (const s of [-1, 1]) b.move(s * 0.12, 0.78, k0 / 2 + 0.03, () => hanging(b, 0.072, 0.3));
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => { chaletRoof(b, w + 0.2, d + 0.36, eave - 0.06, peak + 0.01, { rows: 5, width: 0.14, stones: 4 }); });
      b.move(0, 0, kz, () => {
        const hat = pans(k0 + 0.27, 0.02, top + 0.19, top + 0.66, 0.03);
        for (const s of hat) lauzes(b, s, { rows: 5, width: 0.1, thick: 0.02, dye: (row, k) => (row === 2 ? (k % 2 ? 2 : 1) : row === 1 && k % 2 === 0 ? 1 : 0) });
        for (const s of hat) b.use(LAUZE[2], { vary: 0.04, snow: 1 }).tube([0, 0.4, 0.75, 1].map((v) => over(s, 0, v, 0.012)), [0.018, 0.016, 0.014, 0.01], 4);
        pennon(b, [0, top + 0.6, 0], 0.36, 0.012, 0.3);
      });
    },
    trade: (b) => {
      b.move(-0.48, 0, 0.3, () => {
        b.use(STONES[1], { vary: 0.03, snow: 0.6 }).lathe([[0.14, -0.2], [0.14, 0.04], [0.105, 0.05], [0.1, 0.09], [0.07, 0.1], [0.064, 0.4], [0.1, 0.45], [0.105, 0.48], [0, 0.485]], 8, { smooth: false });
        for (const y of [0.16, 0.31]) b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.1 }).lathe([[0.066, y], [0.076, y + 0.005], [0.075, y + 0.065], [0.066, y + 0.07]], 8, { smooth: false });
        b.move(0, 0.48, 0, () => b.turn(0.35, () => b.size(0.95, 0.95, 0.95, () => ibex(b, '#e2dccf', '#d9a441', { vary: 0.02, snow: 0.6 }, METAL))));
      });
      firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.115);
    },
    decor: (b) => {
      b.move(0.52, 0.03, 0.12, () => b.turn(1.35, () => woodpile(b, 0.2, 3, 0.032)));
      b.move(-0.47, 0.03, 0.05, () => barrel(b, 0.95));
      for (const [x, y, z] of [[-0.24, 0.03, 0.5], [-0.24, 0.062, 0.5], [-0.32, 0.03, 0.54]] as const) cheese(b, x, y, z, 0.046);
    },
  };
})();

// --------------------------------------------------------- industriel (4)

const DRESS: Bed = { width: 0.13, wild: 0.12, colors: GRANITE, floor: '#a9abab', rimColors: [PALE, '#dcdcd6'], rim: 0.075, slabColors: GRANITE };
/** Un volume de granit : le corps lisse, des pierres en relief, des chaînes claires aux angles. */
function granite(b: Builder, w: number, d: number, y0: number, y1: number, o: { share?: number; foot?: number; chain?: boolean; h?: number } = {}): void {
  const { share = 0.55, foot = 0.025, chain = true, h = 0.062 } = o;
  b.use(GRANITE[1], { vary: 0.015, snow: 0.25 });
  loft(b, oblong(w, d, 0.012), [[foot, y0], [foot, y0 + 0.06], [0, y0 + 0.08], [0, y1]], false);
  walls(b, w, d, (len, side) => blocks(b, sheer(len - (chain ? 0.1 : 0.02), y0 + 0.09, y1), Math.max(1, Math.round((y1 - y0 - 0.09) / h)), 0.105, (_, k) => b.use(GRANITE[(k + side) % 3], { vary: 0.05, snow: 0.25 }), { depth: 0.009, share, gap: 0.02 }));
  if (!chain) return;
  const n = Math.round((y1 - y0) / 0.075);
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let k = 0; k < n; k++) {
    const [p, q] = k % 2 ? [0.066, 0.042] : [0.042, 0.066];
    b.use(PALE, { vary: 0.03, snow: 0.3 }).move(x * (w / 2 - p / 2 + 0.009), y0 + (k * (y1 - y0)) / n + 0.002, z * (d / 2 - q / 2 + 0.009), () => b.box(p, (y1 - y0) / n - 0.005, q, { bevel: 0 }));
  }
}
/** Un pignon à redents : des marches de pierre claire où la neige se pose. */
function redents(b: Builder, w: number, y0: number, y1: number, thick: number, n = 5): void {
  const line: Flat[] = [[-w / 2, y0]];
  const h = (y1 - y0) / n;
  for (let k = 0; k < n; k++) line.unshift();
  const right: Flat[] = [];
  for (let k = 0; k < n; k++) { const x = (w / 2) * (1 - k / (n + 0.35)); right.push([x, y0 + k * h], [x, y0 + (k + 1) * h]); }
  const outline = [...right, ...right.map(([x, y]): Flat => [-x, y]).reverse()];
  b.use(GRANITE[1], { vary: 0.02, snow: 0.3 }).slab(outline, thick);
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const [x0, x1] = [(w / 2) * (1 - (k + 1) / (n + 0.35)), (w / 2) * (1 - k / (n + 0.35))];
    if (k === n - 1 && s > 0) continue;
    b.use(k % 2 ? PALE : SNOW, { vary: 0.02, snow: 1 }).move(k === n - 1 ? 0 : (s * (x0 + x1)) / 2, y0 + (k + 1) * h - 0.002, 0, () => b.box(k === n - 1 ? x1 * 2 + 0.024 : x1 - x0 + 0.018, 0.022, thick + 0.03, { bevel: 0 }));
  }
}
/** Un pan d'ardoise raide, son collier émaillé, ses arrêts de neige. */
function slated(b: Builder, s: Spot, rows: number, wide = 0.062, t = rows - 2): void {
  tiles(b, s, { rows, wide, thick: 0.013, under: '#3c434c', paint: glazed(b, SLATES, t) });
}
/** Les claveaux d'une arche, posés en relief sur une face en `z`. */
export function claveaux(b: Builder, x: number, spring: number, r: number, z: number, n: number, colors: readonly string[], w = 0.044): void {
  for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * Math.PI; const key = k === (n - 1) / 2 ? 1.35 : 1; b.use(colors[k % colors.length], { vary: 0.03, snow: 0.3 }).move(x + Math.cos(a) * (r + w * 0.45), spring + Math.sin(a) * (r + w * 0.45), z, () => b.roll(a - Math.PI / 2, () => b.box(((r + w * 0.4) * Math.PI * 0.94) / n, w * key, 0.022, { bevel: 0, middle: true }))); }
}
/** Un rang d'arches vraiment ouvertes, entre les plans `z0` (derrière) et `z1` (devant) ; `shut` : ce qu'on voit au fond. */
function arcade(b: Builder, o: { n: number; bay: number; r: number; spring: number; top: number; z0: number; z1: number; foot?: number; wall?: string; shut?: (k: number) => void }): void {
  const { n, bay, r, spring, top, z0, z1, foot = -0.3, wall = GRANITE[0], shut } = o;
  const m = 5;
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * bay;
    const ring = Array.from({ length: m + 1 }, (_, q): Flat => { const a = (Math.PI / 2) * (1 - q / m); return [Math.cos(a) * r, spring + Math.sin(a) * r]; });
    for (const s of [-1, 1]) {
      const line: Flat[] = [[bay / 2, top], [0, top], ...ring, [r, foot], [bay / 2, foot]];
      const at = (i: number, z: number): Vec3 => [x + s * line[i][0], line[i][1], z];
      b.use(wall, { vary: 0.02, snow: 0.3 });
      for (const z of [z0, z1]) for (let i = 1; i < line.length - 1; i++) { const tri = [at(0, z), at(i, z), at(i + 1, z)]; b.face((s > 0) === (z === z1) ? tri : tri.reverse()); }
      b.use(mix(wall, CORE, 0.35), { vary: 0.03, snow: 0 });
      for (let i = 2; i < m + 3; i++) { const quad = [at(i, z0), at(i + 1, z0), at(i + 1, z1), at(i, z1)]; b.face(s > 0 ? quad : quad.reverse()); }
    }
    if (shut) { shut(k); b.face(arch(r * 2, spring + r - 0.02, 8, x, 0.02).map(([p, q]): Vec3 => [p, q, z0 + 0.02])); }
  }
  const e = (n * bay) / 2;
  b.use(wall, { vary: 0.02, snow: 0.3 }).face([[e, foot, z1], [e, foot, z0], [e, top, z0], [e, top, z1]]).face([[-e, foot, z0], [-e, foot, z1], [-e, top, z1], [-e, top, z0]]);
}
/** Une voie à crémaillère le long d'un tracé : deux rails, ses traverses, la denture au milieu. */
function track(b: Builder, at: (f: number) => Vec3, n: number, gauge = 0.042, seg = 1): void {
  const way = (f: number): Vec3 => unit(sub(at(Math.min(1, f + 0.01)), at(Math.max(0, f - 0.01))));
  for (let k = 0; k < n; k++) {
    const [p, t] = [at((k + 0.5) / n), way((k + 0.5) / n)];
    b.move(...p, () => b.turn(Math.atan2(-t[2], t[0]), () => b.roll(Math.asin(clamp(t[1], -1, 1)), () => {
      b.use(k % 2 ? '#6d5140' : '#7d5f4a', { vary: 0.06, snow: 0.6 }).box(0.022, 0.012, gauge * 2.9, { bevel: 0 });
      b.use('#59636a', { vary: 0, snow: 0.2 }).move(0, 0.01, 0, () => b.box(0.014, 0.016, 0.018, { bevel: 0 }));
    })));
  }
  b.use('#8d979c', { glow: 1, vary: 0, snow: 0.2 });
  for (const s of [-1, 1]) b.tube(Array.from({ length: seg + 1 }, (_, k): Vec3 => { const [p, t] = [at(k / seg), way(k / seg)]; const l = Math.hypot(t[0], t[2]); return [p[0] - (t[2] / l) * s * gauge, p[1] + 0.02, p[2] + (t[0] / l) * s * gauge]; }), 0.0075, 4);
}
/** Quatre roues pleines sous un wagon, l'essieu en travers. */
function wheels(b: Builder, dx: number, dz: number, r = 0.024): void {
  for (const z of [-1, 1]) for (const x of [-dx, dx]) b.move(x, r, z * dz, () => b.pitch(Math.PI / 2, () => b.use(IRON, { vary: 0, snow: 0.1 }).lathe([[0, -0.008], [r, -0.007], [r, 0.007], [0, 0.008]], 8)));
}
/** Un wagonnet de mine et son chargement. */
function tub(b: Builder, load: readonly string[], own = false): void {
  wheels(b, 0.055, 0.044);
  b.use(own ? WHITE : COPPER, { tint: own ? 1 : 0, vary: 0.02, snow: 0.3 }).move(0, 0.026, 0, () => loft(b, oblong(0.16, 0.085, 0.012), [[0, 0], [0.004, 0.012], [0.03, 0.09]]));
  b.use(IRON, { vary: 0.02, snow: 0.3 }).move(0, 0.026, 0, () => loft(b, oblong(0.16, 0.085, 0.012), [[0.03, 0.084], [0.04, 0.086], [0.04, 0.1], [0.022, 0.1], [0.018, 0.08]], false));
  for (let k = 0; k < 8; k++) rock(b, Math.sin(k * 2.4) * 0.06 * Math.sqrt((k + 0.5) / 8), 0.112 + (k < 3 ? 0.03 : 0.004), Math.cos(k * 2.4) * 0.035, 0.034, load[k % load.length]);
}
/** Une rambarde de fonte le long d'un tracé. */
export function railing(b: Builder, path: readonly Vec3[], h = 0.09, gap = 0.05, color = IRON): void {
  b.use(color, { vary: 0.02, snow: 0.4 });
  for (let k = 1; k < path.length; k++) {
    const [p, q] = [path[k - 1], path[k]];
    const n = Math.max(1, Math.round(size(sub(q, p)) / gap));
    b.tube([[p[0], p[1] + h, p[2]], [q[0], q[1] + h, q[2]]], 0.0075, 4);
    b.tube([[p[0], p[1] + h * 0.18, p[2]], [q[0], q[1] + h * 0.18, q[2]]], 0.005, 3);
    for (let i = k > 1 ? 1 : 0; i <= n; i++) { const m = along(p, q, i / n); b.tube([m, [m[0], m[1] + h, m[2]]], i % 3 ? 0.0045 : 0.008, 3); }
  }
}
/** Une benne de fonte, suspendue par son étrier ; l'attache est en y = 0. */
function skip(b: Builder, s: number, load: readonly string[], own = true): void {
  b.size(s, s, s, () => {
    b.use(IRON, { vary: 0.02, snow: 0.2 }).tube([[-0.085, -0.17, 0], [-0.085, -0.06, 0], [0, -0.03, 0], [0.085, -0.06, 0], [0.085, -0.17, 0]], 0.009, 4);
    b.tube([[0, -0.03, 0], [0, 0.0, 0]], 0.008, 4);
    b.use(own ? WHITE : COPPER, { tint: own ? 1 : 0, vary: 0.02, snow: 0.3 }).move(0, -0.28, 0, () => loft(b, oblong(0.15, 0.15, 0.03), [[-0.035, 0], [0, 0.05], [0, 0.13]], false));
    b.use(IRON, { vary: 0.02, snow: 0.3 }).move(0, -0.28, 0, () => { loft(b, oblong(0.15, 0.15, 0.03), [[-0.035, -0.001], [-0.036, 0]], true); loft(b, oblong(0.15, 0.15, 0.03), [[0.001, 0.118], [0.01, 0.122], [0.01, 0.138], [-0.01, 0.138]], false); });
    for (let k = 0; k < 6; k++) rock(b, Math.sin(k * 2.4) * 0.04, -0.15 + (k > 3 ? 0.03 : 0), Math.cos(k * 2.4) * 0.04, 0.034, load[k % load.length]);
  });
}

const hut4: Partial<Craft> = (() => {
  const [cx, cz, w, d] = [-0.04, -0.15, 0.7, 0.4];
  const [eave, peak] = [0.5, 0.87];
  const front = cz + d / 2;
  const [tx, tw, td, th] = [0.18, 0.44, 0.24, 0.17];
  return {
    base: (b) => {
      bed(b, (a) => 0.62 + 0.015 * Math.sin(a * 2 + 2), { ...DRESS, slabs: 0, tufts: 4, drifts: [[-0.5, -0.12, 0.08], [0.5, -0.1, 0.07]] });
      crag(b, -0.39, -0.33, 0.23, 0.82, { steps: 4, slim: 0.48 });
      crag(b, 0.37, -0.34, 0.23, 0.64, { steps: 3, slim: 0.45 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        granite(b, w, d, -0.02, eave, { share: 0.6 });
        b.use(PALE, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w, d, 0.012), [[0, eave - 0.03], [0.02, eave - 0.012], [0.02, eave + 0.01], [0, eave + 0.02]], false);
        for (const s of [-1, 1]) b.move(s * (w / 2 - 0.012), 0, 0, () => b.turn(Math.PI / 2, () => redents(b, d + 0.03, eave, peak + 0.06, 0.055)));
        walls(b, w, d, (_, side) => {
          for (const [x, y] of side % 2 ? [[0, 0.18]] : side ? [[-0.18, 0.18], [0.18, 0.18]] : [[0.1, 0.26], [0.25, 0.26]]) b.move(x, y, 0.006, () => { sash(b, 0.08, 0.15, { frame: PALE, bars: [1, 1], lit: side === 1 || (!side && x > 0.2), edge: 0.018, round: !side }); });
          if (side % 2) b.move(0, eave + 0.09, 0.022, () => { b.use(PALE, { vary: 0, snow: 0.2 }); plate(b, disc(0.05, 0, 12), 0.01); b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(0, 0.013, 0.012, () => b.face(disc(0.037, 0, 12).map(([p, q]): Vec3 => [p, q, 0]))); });
        });
      });
      // La terrasse sur deux arches, comme un bout de viaduc : dessous, la cave ; dessus, le soleil.
      b.move(tx, 0, front + td / 2 - 0.01, () => {
        granite(b, tw, td, -0.02, th, { share: 0, chain: false, foot: 0.012 });
        for (const x of [-0.1, 0.1]) b.move(0, 0, td / 2, () => vaulted(b, x, 0.03, 0.062, 0.045, 0.004, { n: 7, w: 0.03, deep: 0.04, colors: [PALE, ...GRANITE], inside: x > 0 ? LAMP : '#2c2a2b', glow: x > 0 ? 2 : 0 }));
        b.turn(Math.PI / 2, () => b.move(0, 0, tw / 2, () => vaulted(b, 0, 0.03, 0.062, 0.045, 0.004, { n: 5, w: 0.03, deep: 0.04, colors: [PALE, ...GRANITE] })));
        b.use(PALE, { vary: 0.02, snow: 0.7 });
        loft(b, oblong(tw, td, 0.01), [[0, th - 0.01], [0.02, th], [0.02, th + 0.02], [0, th + 0.022]]);
        const [x, z, y] = [tw / 2 + 0.004, td / 2 + 0.004, th + 0.02];
        railing(b, [[-x, y, -z + 0.04], [-x, y, z], [x, y, z], [x, y, -z + 0.02]], 0.085, 0.036);
      });
      b.move(cx - 0.16, 0.055, front + 0.006, () => roundDoor(b, 0.115, { frame: PALE, sill: GRANITE[2], metal: '#d9a441' }));
      stairs(b, cx - 0.16, front + 0.21, 0.28, 2, 0.02, 0.05, GRANITE);
    },
    roof: (b) => b.move(cx, 0, cz, () => {
      const roof = slopes(w - 0.06, d + 0.12, eave - 0.01, peak, 0.012);
      for (const s of roof) slated(b, s, 7, 0.06, 5);
      snowlay(b, roof[0], 0.02, 0.42, 0.02, 0.24, 0.045, 5);
      snowlay(b, roof[1], 0.3, 0.98, 0.02, 0.35, 0.045, 7);
      b.use('#8f979f', { vary: 0.03, snow: 0.9 }).tube([[-w / 2 + 0.05, peak + 0.012, 0], [w / 2 - 0.05, peak + 0.012, 0]], 0.02, 5);
      b.use(IRON, { vary: 0, snow: 0.5 }).tube([over(roof[0], 0.45, 0.2, 0.04), over(roof[0], 0.98, 0.2, 0.04)], 0.008, 4);
      // Une seule grosse souche de granit, ses trois mitrons.
      b.move(0.16, 0, -0.05, () => {
        granite(b, 0.2, 0.12, 0.7, 1.08, { share: 0.6, foot: 0, chain: false });
        b.use(PALE, { vary: 0.02, snow: 0.9 });
        loft(b, oblong(0.2, 0.12, 0.01), [[0, 1.065], [0.02, 1.08], [0.02, 1.105], [-0.01, 1.11]]);
        for (const x of [-0.06, 0, 0.06]) b.use('#c06f4b', { vary: 0.05, snow: 0.3 }).move(x, 1.105, 0, () => b.lathe([[0.026, 0], [0.02, 0.06], [0.027, 0.066], [0.015, 0.066], [0.014, 0.03]], 7));
      });
    }),
    trade: (b) => {
      // L'auvent de la terrasse, sur ses consoles de fonte.
      b.move(tx, 0, 0, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) b.tube([[s * 0.17, 0.34, front + 0.01], [s * 0.172, 0.4, front + 0.13]], 0.008, 4);
        awning(b, 0.36, [0.475, front + 0.012], [0.4, front + 0.16], 7, 1.05, 0.006);
      });
      // Le treuil, qui monte le charbon de la vallée.
      b.move(tx + tw / 2 - 0.03, th + 0.02, front + td - 0.05, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).tube([[0, 0, 0], [0, 0.3, 0]], [0.016, 0.011], 6);
        b.tube([[0, 0.28, 0], [0.06, 0.32, 0.05], [0.12, 0.3, 0.1]], 0.011, 5);
        b.tube([[0, 0.14, 0], [0.09, 0.3, 0.075]], 0.007, 4);
        b.move(0.12, 0.3, 0.1, () => { b.use(ROPE, { snow: 0 }).tube([[0, 0, 0], [0, -0.1, 0]], 0.005, 3); b.move(0, -0.1, 0, () => skip(b, 0.72, ['#33313a', '#45434d'])); });
      });
    },
    decor: (b) => {
      gaslight(b, -0.36, 0.42, 0.34);
      for (const [x, z, r] of [[-0.42, 0.18, 0.055], [-0.47, 0.3, 0.05]] as const) shrub(b, x, 0.06, z, r, 9, '#4f7f52', '#93b98a');
      heap(b, 0.5, 0.2, 0.06, 6, 0.03, ['#33313a', '#25242b', '#45434d'], 0.03);
    },
  };
})();

const hearth4: Partial<Craft> = (() => {
  const [z0, w, d, top] = [-0.17, 0.9, 0.44, 0.58];
  const [t, stage] = [0.29, 1.08];
  return {
    base: (b) => {
      bed(b, (a) => 0.7 + 0.012 * Math.sin(a * 4 + 1), { ...DRESS, slabs: 0, tufts: 3, drifts: [[-0.56, -0.1, 0.08], [-0.06, -0.62, 0.1]] });
      crag(b, 0.4, -0.4, 0.25, 0.92, { steps: 4, slim: 0.5 });
      crag(b, -0.42, -0.42, 0.25, 0.94, { steps: 4, slim: 0.55 });
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        granite(b, w, d, -0.02, top, { share: 0.22, h: 0.075 });
        b.use(PALE, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w, d, 0.012), [[0, 0.315], [0.016, 0.32], [0.016, 0.34], [0, 0.348]], false);
        loft(b, oblong(w, d, 0.012), [[0, top - 0.03], [0.02, top - 0.015], [0.02, top], [0.04, top + 0.018], [0.04, top + 0.032], [0, top + 0.036]]);
        walls(b, w, d, (_, side) => {
          // De grandes arches au rez-de-chaussée, celles du viaduc voisin.
          const n = side % 2 ? 1 : 2;
          for (const s of n === 1 ? [0] : [-1, 1]) b.move(0, 0, 0.002, () => vaulted(b, s * 0.31, 0.06, 0.085, 0.1, 0.004, { n: 7, w: 0.038, deep: 0.04, colors: [PALE, ...GRANITE], inside: s < 0 || side === 1 ? LAMP : GLASS, glow: s < 0 || side === 1 ? 2 : 1 }));
          for (const x of side % 2 ? [-0.1, 0.1] : [-0.37, -0.25, 0.25, 0.37]) b.move(x, 0.385, 0.006, () => sash(b, 0.066, 0.13, { frame: PALE, lit: (Math.round(x * 100) + side) % 3 === 0, bars: [1, 1], edge: 0.015 }));
        });
      });
      // La tour de l'horloge, sa flèche d'ardoise raide comme une aiguille.
      b.move(0, 0, 0.055, () => {
        granite(b, t, t, -0.02, stage, { share: 0.22, h: 0.075 });
        walls(b, t, t, (_, side) => b.move(0, 0.62, 0.006, () => { if (side !== 2) sash(b, 0.085, 0.18, { frame: PALE, round: true, lit: !side, bars: [1, 2], edge: 0.018 }); }));
        b.use(PALE, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(t, t, 0.012), [[0, stage - 0.27], [0.02, stage - 0.255], [0.02, stage - 0.235], [0, stage - 0.23]], false);
        loft(b, oblong(t, t, 0.012), [[0, stage - 0.02], [0.03, stage], [0.03, stage + 0.025], [0, stage + 0.03]]);
        walls(b, t, t, () => b.move(0, stage - 0.125, 0.004, () => clock(b, 0.095)), [0, 1, 3]);
        b.move(0, 0.055, t / 2 + 0.006, () => roundDoor(b, 0.12, { frame: PALE, sill: GRANITE[2], metal: '#d9a441' }));
        stairs(b, 0, t / 2 + 0.22, 0.36, 2, 0.02, 0.05, GRANITE);
        const canopy = pan([-0.2, 0.37, 0.33], [0.2, 0.37, 0.33], [0.165, 0.44, 0.14], [-0.165, 0.44, 0.14]);
        cloth(b, canopy, 5, 2, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), 0.008);
        b.use(IRON, { vary: 0.02, snow: 0.4 }).tube([over(canopy, 0, 0, 0.004), over(canopy, 1, 0, 0.004)], 0.011, 5);
        for (const s of [-1, 1]) b.tube([[s * 0.15, 0.24, 0.145], [s * 0.165, 0.27, 0.23], [s * 0.18, 0.36, 0.32]], 0.009, 4);
      });
      // Le viaduc : une arche saute du rocher à l'hôtel de ville, la crémaillère passe dessus.
      const [vx, vy, vz] = [0.57, 0.62, -0.05];
      b.move(vx, 0, vz, () => b.turn(Math.PI / 2, () => {
        const [l, r] = [0.52, 0.15];
        arcade(b, { n: 1, bay: l, r, spring: vy - 0.24, top: vy, z0: -0.075, z1: 0.075 });
        for (const z of [-0.08, 0.08]) claveaux(b, 0, vy - 0.24, r, z, 7, [GRANITE[2], PALE]);
        b.use(PALE, { vary: 0.02, snow: 0.8 }).move(0, vy - 0.002, 0, () => b.box(l + 0.02, 0.03, 0.19, { bevel: 0 }));
        track(b, (f) => [(f - 0.5) * l, vy + 0.027, 0], 9);
        // Le petit wagon rouge, ou bleu, qui monte à la mine.
        b.move(-0.06, vy + 0.045, 0, () => {
          b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.3 }).move(0, 0.018, 0, () => b.box(0.19, 0.075, 0.11, { bevel: 0.01 }));
          b.use(CREAM, { vary: 0, snow: 0.2 }).move(0, 0.09, 0, () => b.box(0.185, 0.05, 0.106, { bevel: 0 }));
          for (const z of [-1, 1]) for (const x of [-0.055, 0, 0.055]) b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(x, 0.098, z * 0.0545, () => b.box(0.036, 0.032, 0.002, { bevel: 0 }));
          b.use(SLATES[0], { vary: 0, snow: 1 }).move(0, 0.138, 0, () => b.box(0.215, 0.018, 0.13, { bevel: 0.006 }));
          b.move(0, -0.012, 0, () => wheels(b, 0.055, 0.05));
        });
      }));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = pans(w + 0.05, w - 0.22, top + 0.025, top + 0.32, 0.015, d + 0.05, 0.05);
        roof.forEach((s, k) => {
          slated(b, s, 5, 0.115, 3);
          b.use('#8f979f', { vary: 0.04, snow: 0.8 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.01)), 0.013, 5);
          if (k !== 3) snowlay(b, s, k ? 0.1 : 0.03, k ? 0.6 : 0.3, 0.0, 0.3, 0.04, 5);
        });
        b.use('#8f979f', { vary: 0.03, snow: 0.8 }).tube([[-(w - 0.22) / 2, top + 0.335, 0], [(w - 0.22) / 2, top + 0.335, 0]], 0.022, 5);
        for (const x of [-0.31, 0.31]) b.move(x, top + 0.05, d / 2 - 0.02, () => { b.use(PALE, { vary: 0.02, snow: 0.6 }).move(0, 0, -0.1, () => plate(b, [[-0.06, 0], [0.06, 0], [0.06, 0.09], [0, 0.17], [-0.06, 0.09]], 0.12)); b.move(0, 0.02, 0.02, () => sash(b, 0.066, 0.085, { frame: PALE, lit: true, bars: [1, 0], edge: 0.01 })); });
        b.move(-0.36, 0, -0.08, () => {
          granite(b, 0.12, 0.12, 0.62, 1.16, { share: 0.15, foot: 0, chain: false });
          b.use(PALE, { vary: 0.02, snow: 0.9 });
          loft(b, oblong(0.12, 0.12, 0.01), [[0, 1.14], [0.018, 1.155], [0.018, 1.18], [-0.02, 1.185]]);
          b.use('#c06f4b', { vary: 0.04, snow: 0.3 }).move(0, 1.18, 0, () => b.lathe([[0.034, 0], [0.026, 0.07], [0.034, 0.076], [0.018, 0.076], [0.016, 0.03]], 8));
        });
      });
      b.move(0, 0, 0.055, () => {
        const y = stage + 0.028;
        const hat = pans(t + 0.05, 0.012, y, y + 0.62, 0.04);
        for (const s of hat) { slated(b, s, 7, 0.078, 2); b.use('#8f979f', { vary: 0.03, snow: 0.8 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.008)), [0.013, 0.01, 0.007], 4); }
        for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) b.use(PALE, { vary: 0.02, snow: 0.9 }).move(x * 0.155, y - 0.004, z * 0.155, () => b.lathe([[0.03, 0], [0.026, 0.05], [0.034, 0.055], [0, 0.15]], 6, { smooth: false }));
        pennon(b, [0, y + 0.58, 0], 0.38, 0.01, 0.32);
        b.use('#d9a441', METAL).move(0, y + 0.62, 0, () => b.ball(0.022, 0.022, 0.022, { detail: 0 }));
      });
    },
    trade: (b) => {
      b.move(-0.48, 0, 0.31, () => {
        b.use(GRANITE[0], { vary: 0.02, snow: 0.6 });
        loft(b, oblong(0.2, 0.24, 0.01), [[0.02, -0.25], [0.02, 0.04], [0, 0.055], [-0.012, 0.32], [0.012, 0.345], [0.012, 0.37], [-0.01, 0.378]]);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 });
        walls(b, 0.185, 0.225, (len) => plate(b, box(len - 0.05, 0.1, 0, 0.15), 0.008), [0, 1, 3]);
        b.move(0, 0.375, 0, () => b.turn(0.35, () => b.size(1.05, 1.05, 1.05, () => ibex(b, '#8d6a3e', '#c9964e', { glow: 1, vary: 0.03, snow: 0.4 }))));
      });
      hearthstone(b, { wall: GRANITE[1], lip: PALE, around: 12 });
    },
    decor: (b) => {
      gaslight(b, -0.24, 0.53);
      gaslight(b, 0.24, 0.55);
    },
  };
})();

// ---------------------------------------------------------- atomique (5)

/** La place de l'âge atomique : une dalle de béton doux, un muret de pierre plate, du gravier et de la neige autour. */
function deck(b: Builder, reach: Reach, inner = 0.8, drifts: Bed['drifts'] = []): void {
  bed(b, reach, { width: 0.16, wild: 0.35, deep: 0.014, colors: FLAG, floor: '#c2bcb0', rim: 0, tufts: 5, drifts });
  const plan = Array.from({ length: 26 }, (_, k): Flat => { const a = (k / 26) * TAU; const r = reach(a) * inner; return [Math.sin(a) * r, Math.cos(a) * r]; });
  b.use(CONCRETE, { vary: 0.008, snow: 0.8 });
  loft(b, plan, [[0, 0.0], [0, 0.036], [-0.008, 0.042]]);
}
/** Un mur de pierre plate, en lits minces ; en z = 0. */
const flagstones = (b: Builder, w: number, y0: number, y1: number, x = 0, wide = 0.11): void => courses(b, sheer(w, y0, y1, x), { rows: Math.max(2, Math.round((y1 - y0) / 0.044)), width: wide, deep: 0.012, colors: FLAG, wild: 0.55, snow: 0.3 });
/** Un pilier de pierre plate, coiffé de béton. */
function pylon(b: Builder, w: number, d: number, y0: number, y1: number, cap = true): void {
  walls(b, w, d, (len) => flagstones(b, len + 0.016, y0, y1, 0, 0.09));
  b.use(CONCRETE, { vary: 0, snow: 1 });
  if (cap) loft(b, oblong(w, d, 0.01), [[0.012, y1 - 0.004], [0.03, y1], [0.03, y1 + 0.025], [0, y1 + 0.03]]);
}
/** Un grand toit en A, son faîte le long de z : deux voiles, une bande aux couleurs du joueur, la neige en haut. */
export function aframe(b: Builder, o: { w: number; foot: number; high: number; z0: number; z1: number; prow?: number; flare?: number; n?: number; snow?: number }): Spot[] {
  const { w, foot, high, z0, z1, prow = 0.1, flare = 0.05, n = 7, snow = 0.6 } = o;
  const sides = [1, -1].map((s): Spot => (u, v) => {
    const q = s > 0 ? 1 - u : u;
    return [s * (w / 2) * (1 - v) ** 1.0 + s * flare * (1 - v) ** 4, lerp(foot, high, v), lerp(z0 - prow * v * 0.5, z1 + prow * v, q)];
  });
  for (const s of sides) {
    shell(b, s, n, 6, 0.026, (i, j) => (j === 0 ? b.use(SLATES[1], { vary: 0.02, snow: 0.9 }) : j < 3 ? (i % 2 ? cream(b, 0) : team(b, 0)) : b.use(SLATES[(i + j) % 2 ? 1 : 0], { vary: 0.03, snow: 1 })), () => b.use(TEAK, { vary: 0.04, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.9 }));
    if (snow < 1) snowlay(b, s, 0, 1, snow, 1, 0.034, 8);
  }
  return sides;
}
/** Une cabine de télécabine, ronde comme une goutte ; le câble passe en y = 0. */
function gondola(b: Builder, s = 1, own = true): void {
  b.size(s, s, s, () => {
    b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[0, 0.01, 0], [0.045, -0.03, 0], [0.045, -0.1, 0], [0, -0.13, 0]], 0.008, 4);
    b.move(0, 0.004, 0, () => b.box(0.03, 0.022, 0.08, { bevel: 0 }));
    b.use(own ? WHITE : MUSTARD, { tint: own ? 1 : 0, vary: 0, snow: 0.3 }).move(0, -0.3, 0, () => loft(b, oblong(0.16, 0.13, 0.04, 2), [[-0.04, 0], [0, 0.025], [0.006, 0.075]], false));
    b.use(SEA, { glow: 1, vary: 0, snow: 0 }).move(0, -0.3, 0, () => loft(b, oblong(0.16, 0.13, 0.04, 2), [[0.004, 0.075], [-0.004, 0.14]], false));
    b.use(SHELLAC, { vary: 0, snow: 1 }).move(0, -0.3, 0, () => loft(b, oblong(0.16, 0.13, 0.04, 2), [[-0.002, 0.138], [0.01, 0.142], [0.004, 0.16], [-0.04, 0.172]]));
    b.use(SHELLAC, { vary: 0, snow: 0 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * 0.07, -0.226, z * 0.056], [x * 0.066, -0.16, z * 0.052]], 0.006, 3);
  });
}
/** Un hublot dans une porte ronde émaillée. */
const porthole = (b: Builder, r: number, rim: string, pane: string, glow: 2 | 3) => (): void => {
  b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
  plate(b, disc(r * 0.92, 0.14), 0.008);
  b.use(rim, { vary: 0, snow: 0, glow: rim === GOLD ? 1 : 0 }).move(0, r * 0.43, 0.008, () => plate(b, disc(r * 0.4, 0, 12), 0.006));
  b.use(pane, { glow, snow: 0, vary: 0 }).move(0, r * 0.51, 0.0155, () => b.face(disc(r * 0.32, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
};
/** Une paire de skis plantée dans la neige. */
function skis(b: Builder, x: number, z: number, yaw: number, y = 0.03): void {
  drift(b, x, y, z, 0.07, 0.035);
  b.move(x, y, z, () => b.turn(yaw, () => {
    for (const s of [-1, 1]) b.use(s > 0 ? WHITE : MUSTARD, { tint: s > 0 ? 1 : 0, vary: 0, snow: 0.1 }).move(s * 0.02, 0, 0, () => b.roll(-s * 0.06, () => b.slab([[-0.012, 0], [0.012, 0], [0.012, 0.3], [0, 0.335], [-0.012, 0.3]], 0.008)));
    b.use(CHROME, { snow: 0.1 }).tube([[0.055, 0, 0.02], [0.075, 0.25, 0]], 0.0045, 3);
  }));
}
/** La façade de verre d'un toit en A : montants de teck, carreaux éclairés, `h` au faîte, en z = 0. */
function glassA(b: Builder, w: number, y0: number, h: number, n: number, lit: (i: number, j: number) => boolean): void {
  const half = (y: number): number => (w / 2) * (1 - (y - y0) / (h - y0));
  const rows = [y0, lerp(y0, h, 0.36), lerp(y0, h, 0.66), h];
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
    const [q0, q1] = [(i / n) * 2 - 1, ((i + 1) / n) * 2 - 1];
    const on = lit(i, j);
    b.use(on ? LAMP : SEA, { glow: on ? 2 : 1, vary: 0.03, snow: 0 });
    const quad: Vec3[] = [[q0 * half(rows[j]), rows[j], 0], [q1 * half(rows[j]), rows[j], 0], [q1 * half(rows[j + 1]), rows[j + 1], 0], [q0 * half(rows[j + 1]), rows[j + 1], 0]];
    b.face(j === 2 ? quad.slice(0, 3) : quad);
  }
  b.use(TEAK, { vary: 0.04, snow: 0.1 });
  for (let i = 1; i < n; i++) { const q = (i / n) * 2 - 1; bar(b, [q * half(y0), y0, 0.004], [0, h, 0.004], 0.014, 0.018); }
  for (const j of [1, 2]) bar(b, [-half(rows[j]), rows[j], 0.006], [half(rows[j]), rows[j], 0.006], 0.014, 0.018);
}

/** Un parasol rayé aux couleurs du joueur : le toit ouvre, la terrasse le réclame. */
function parasol(b: Builder, x: number, y: number, z: number, r: number, h: number): void {
  b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[x, y, z], [x, y + h + 0.065, z]], 0.007, 5);
  b.move(x, y + h, z, () => cloth(b, (u, v) => [Math.sin(u * TAU) * r * (1 - v), v ** 0.8 * 0.055, Math.cos(u * TAU) * r * (1 - v)], 12, 2, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), 0.005));
}

const hut5: Partial<Craft> = (() => {
  const [cx, z0, z1, floor, high] = [-0.06, -0.38, 0.12, 0.09, 1.05];
  return {
    base: (b) => {
      deck(b, (a) => 0.63 + 0.012 * Math.sin(a * 2 + 2), 0.0001, [[0.42, -0.28, 0.12], [-0.5, -0.05, 0.09], [0.08, -0.52, 0.1]]);
      crag(b, 0.38, -0.32, 0.21, 0.56, { steps: 3, slim: 0.45 });
      crag(b, -0.42, -0.36, 0.2, 0.44, { steps: 2, slim: 0.4 });
      // La terrasse en porte-à-faux, sur son mur de pierre plate.
      b.move(cx, 0, 0, () => {
        b.move(0, 0, -0.12, () => walls(b, 0.62, 0.52, (len) => flagstones(b, len, -0.04, floor - 0.015, 0, 0.13)));
        b.use(CONCRETE, { vary: 0.008, snow: 0.7 }).move(0, 0, -0.02, () => loft(b, oblong(0.8, 0.76, 0.03, 2), [[-0.02, floor - 0.035], [0, floor - 0.028], [0, floor - 0.004], [-0.006, floor]]));
        for (let k = 0; k < 7; k++) b.use(k % 2 ? TEAK : '#c08a52', { vary: 0.04, snow: 0.6 }).move(0, floor, 0.155 + k * 0.03, () => b.box(0.76, 0.006, 0.026, { bevel: 0 }));
      });
    },
    walls: (b) => b.move(cx, 0, 0, () => {
      b.move(0, 0, z1 - 0.04, () => glassA(b, 0.62, floor, high - 0.1, 6, (i, j) => (j === 1 && i > 1 && i < 4) || (j === 0 && i > 3)));
      b.move(0, 0, z0 + 0.03, () => b.turn(Math.PI, () => { b.use(TEAK, { vary: 0.03, snow: 0.1 }); plate(b, [[-0.32, floor], [0.32, floor], [0, high - 0.08]], 0.01); for (let k = 1; k < 8; k++) { const x = (k / 8 - 0.5) * 0.62; b.use('#8f5c30', { vary: 0.03, snow: 0.1 }); timber(b, x, floor, x, lerp(high - 0.12, floor + 0.05, Math.abs(x) / 0.31), 0.01, 0.016); } }));
      b.move(-0.1, floor, z1 - 0.034, () => roundDoor(b, 0.105, { frame: SHELLAC, sill: SHELLAC, leaf: porthole(b, 0.105, SHELLAC, LAMP, 2), step: 0.08 }));
    }),
    roof: (b) => {
      b.move(cx, 0, 0, () => aframe(b, { w: 0.78, foot: 0.06, high, z0, z1: z1 + 0.05, prow: 0.13, flare: 0.05, snow: 0.62 }));
      // La cheminée de pierre plate perce le pan de droite.
      b.move(cx + 0.19, 0, -0.18, () => { pylon(b, 0.12, 0.17, 0.42, 1.13); b.use('#c06f4b', { vary: 0.04, snow: 0.2 }).move(0, 1.155, 0, () => b.lathe([[0.03, 0], [0.026, 0.05], [0.017, 0.05], [0.016, 0.02]], 9)); });
    },
    trade: (b) => {
      // La rambarde de la terrasse, un auvent rayé, deux fauteuils face au soleil.
      const y = floor;
      railing(b, [[cx - 0.385, y, 0.13], [cx - 0.385, y, 0.35], [cx - 0.2, y, 0.35]], 0.08, 0.07, CHROME);
      railing(b, [[cx + 0.03, y, 0.35], [cx + 0.385, y, 0.35], [cx + 0.385, y, 0.13]], 0.08, 0.07, CHROME);
      parasol(b, cx + 0.225, y, 0.275, 0.125, 0.3);
      for (const [x, a] of [[cx + 0.17, 0.2], [cx + 0.28, -0.2]] as const) b.move(x, y + 0.006, 0.25, () => b.turn(a, () => {
        shell(b, (u, v) => [(u - 0.5) * 0.07, 0.025 + 0.085 * Math.max(0, v) ** 2.4, 0.06 - v * 0.12], 2, 3, 0.006, (i) => (i ? cream(b, 0) : team(b, 0)), () => b.use(SHELLAC, { vary: 0, snow: 0 }));
        b.use(TEAK, { vary: 0.04, snow: 0.3 });
        for (const s of [-1, 1]) bar(b, [s * 0.04, 0, 0.05], [s * 0.04, 0.09, -0.06], 0.008, 0.01, [1, 0, 0]);
      }));
    },
    decor: (b) => {
      stairs(b, cx - 0.085, 0.44, 0.2, 2, 0.02, 0.075, [CONCRETE]);
      skis(b, -0.47, 0.22, 0.6);
      // La luge contre le muret, et le bonhomme de neige des enfants.
      b.move(0.36, 0.03, 0.42, () => {
        b.use(SNOW, { vary: 0, snow: 1 }).move(0, 0.05, 0, () => b.ball(0.062, 0.058, 0.062, { detail: 1 }));
        b.move(0, 0.135, 0, () => b.ball(0.044, 0.044, 0.044, { detail: 1 }));
        b.move(0, 0.2, 0, () => b.ball(0.032, 0.032, 0.032, { detail: 1 }));
        b.use('#f0862e', { snow: 0 }).tube([[0, 0.2, 0.028], [0, 0.198, 0.062]], [0.008, 0.001], 4);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 }).move(0, 0.165, 0, () => b.lathe([[0.036, 0], [0.04, 0.008], [0.032, 0.018]], 9));
        b.use('#2a2320', { snow: 0 });
        for (const s of [-1, 1]) b.move(s * 0.012, 0.21, 0.028, () => b.ball(0.005, 0.005, 0.004, { detail: 0 }));
        for (const s of [-1, 1]) b.use(LARCH_DARK, { snow: 0.1 }).tube([[s * 0.035, 0.145, 0], [s * 0.095, 0.18, 0.01]], 0.005, 3);
      });
      drift(b, 0.42, 0.03, 0.34, 0.09);
    },
  };
})();

const hearth5: Partial<Craft> = (() => {
  const [z0, z1, floor, high] = [-0.36, 0.14, 0.085, 1.44];
  return {
    base: (b) => {
      deck(b, (a) => 0.71 + 0.008 * Math.sin(a * 3), 0.84, [[-0.56, -0.22, 0.1], [0.12, -0.61, 0.11], [0.6, -0.02, 0.08]]);
      crag(b, -0.41, -0.4, 0.24, 0.92, { steps: 4, slim: 0.5 });
      crag(b, 0.42, -0.4, 0.23, 0.6, { steps: 3, slim: 0.45 });
    },
    walls: (b) => {
      // Deux ailes basses de pierre plate, sous un toit de béton qui déborde de partout.
      b.move(0, 0, -0.17, () => {
        const [w, d, y] = [0.98, 0.42, 0.36];
        walls(b, w, d, (len, side) => {
          if (side % 2 || side === 2) return void flagstones(b, len, 0.02, y, 0, 0.14);
          for (const s of [-1, 1]) {
            flagstones(b, 0.1, 0.02, y, s * (len / 2 - 0.05), 0.08);
            for (let k = 0; k < 2; k++) { const x = s * (len / 2 - 0.145 - k * 0.09); b.use(k ? SEA : LAMP, { glow: k ? 1 : 2, vary: 0.02, snow: 0 }).face(box(0.088, y - 0.04, x, 0.04).map(([p, q]): Vec3 => [p, q, -0.01])); b.use(SHELLAC, { vary: 0, snow: 0.1 }); bar(b, [x + 0.045, 0.04, -0.004], [x + 0.045, y, -0.004], 0.01, 0.014); }
          }
        });
        b.use(CONCRETE, { vary: 0.008, snow: 0.95 });
        loft(b, oblong(w, d, 0.03, 2), [[0.03, y], [0.1, y + 0.012], [0.105, y + 0.05], [0.09, y + 0.058], [0, y + 0.06]]);
        for (const s of [-1, 1]) for (const [x, r] of [[0.4, 0.1], [0.46, 0.07]] as const) drift(b, s * x, y + 0.058, s * 0.08 - 0.03, r, 0.035);
      });
      // La nef : un seul grand toit en A, du verre jusqu'au faîte.
      b.move(0, 0, z1 - 0.05, () => glassA(b, 0.6, floor - 0.02, high - 0.13, 6, (i, j) => (j === 0 && i !== 2 && i !== 3) || (j === 1 && (i === 2 || i === 3))));
      b.move(0, 0, z0 + 0.03, () => b.turn(Math.PI, () => { b.use(TEAK, { vary: 0.03, snow: 0.1 }); plate(b, [[-0.32, 0.05], [0.32, 0.05], [0, high - 0.1]], 0.012); }));
      b.move(0, floor - 0.02, z1 - 0.044, () => roundDoor(b, 0.13, { frame: SHELLAC, sill: SHELLAC, leaf: porthole(b, 0.13, SHELLAC, LAMP, 2) }));
    },
    roof: (b) => {
      aframe(b, { w: 0.74, foot: 0.04, high, z0, z1: z1 + 0.07, prow: 0.17, flare: 0.07, n: 9, snow: 0.66 });
      // La proue du toit, et son étoile.
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[0, high - 0.01, z1 + 0.2], [0, high + 0.17, z1 + 0.2]], [0.012, 0.007], 5);
      b.move(0, high + 0.27, z1 + 0.2, () => starburst(b, 0.12, 12));
    },
    trade: (b) => {
      // La télécabine passe derrière la nef, d'un pylône à l'autre, au-dessus des toits.
      const feet: Vec3[] = [[-0.5, 1.28, -0.47], [0.53, 1.46, -0.44]];
      for (const [px, top, pz] of feet) {
        for (const [x, z] of [[-0.05, 0.05], [0.05, 0.05], [0, -0.06]] as const) b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[px + x, -0.1, pz + z], [px + x * 0.3, top, pz + z * 0.3]], [0.017, 0.012], 6);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).move(px, top, pz, () => b.box(0.06, 0.035, 0.2, { bevel: 0.008 }));
        b.use(MUSTARD, { vary: 0, snow: 0.2 }).move(px, top + 0.045, pz, () => b.lathe([[0.05, -0.012], [0.09, -0.01], [0.075, 0], [0.09, 0.01], [0.05, 0.012], [0, 0.014]], 14));
      }
      const rope = (s: number, f: number): Vec3 => { const p = along(feet[0], feet[1], f); return [p[0], p[1] + 0.045 - f * (1 - f) * 0.2, p[2] + s * 0.08]; };
      b.use('#4c5358', { glow: 1, vary: 0, snow: 0.1 });
      for (const s of [-1, 1]) b.tube(Array.from({ length: 6 }, (_, k) => rope(s, k / 5)), 0.0065, 3);
      b.move(...rope(1, 0.79), () => b.turn(Math.PI / 2, () => gondola(b, 1.15)));
      b.move(...rope(-1, 0.22), () => b.turn(Math.PI / 2, () => gondola(b, 0.95, false)));
      // Le bouquetin émaillé sur son galet.
      b.move(-0.48, 0, 0.3, () => {
        b.use(CONCRETE, { vary: 0.005, snow: 0.6 }).lathe([[0.15, -0.2], [0.15, 0.05], [0.13, 0.065], [0, 0.068]], 18);
        b.use(SHELLAC, { vary: 0, snow: 0.5 }).lathe([[0.03, 0.06], [0.045, 0.36], [0.1, 0.4], [0, 0.415]], 14);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.038, 0.17], [0.046, 0.175], [0.048, 0.27], [0.041, 0.275]], 14);
        b.move(0, 0.41, 0, () => b.turn(0.35, () => ibex(b, '#3f7f86', MUSTARD, { glow: 1, vary: 0, snow: 0.5 })));
      });
      hearthstone(b, { wall: FLAG[2], lip: SHELLAC, around: 16 });
    },
    decor: (b) => {
      skis(b, -0.29, 0.46, 0.2, 0.042);
      b.move(0.2, 0.04, 0.56, () => b.turn(0.35, () => { b.use(TEAK, { vary: 0.04, snow: 0.5 }).move(0, 0.045, 0, () => b.box(0.17, 0.016, 0.05, { bevel: 0.004 })); b.use(CONCRETE, { snow: 0.2 }); for (const s of [-1, 1]) b.move(s * 0.055, 0, 0, () => b.box(0.03, 0.046, 0.045, { bevel: 0 })); }));
    },
  };
})();

// --------------------------------------------------------- stellaire (6)

/** Un cristal à cinq pans, né de la roche. */
export function crystal(b: Builder, p: Vec3, dir: Vec3, r: number, h: number, color: string = ICE, glow: 1 | 3 = 1): void {
  const y = unit(dir);
  facing(b, p, unit(cross(y, [0.3, 0.1, 1])), cross(unit(cross(y, [0.3, 0.1, 1])), y), () => {
    b.use(color, { vary: 0.05, snow: 0.2, glow }).lathe([[r * 0.8, -0.03], [r, h * 0.16], [r * 0.86, h * 0.72], [0, h]], 5, { smooth: false, rough: 0.06, spin: b.random() * 3 });
  });
}
/** Une grappe de cristaux, le plus grand au milieu, qui s'ouvre vers `out`. */
export function geode(b: Builder, x: number, y: number, z: number, s: number, n = 5, out: readonly [number, number] = [0, 0]): void {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + x * 7;
    const f = k ? 0.45 + (k % 3) * 0.13 : 0.06;
    crystal(b, [x + Math.cos(a) * s * 0.26 * (k ? 1 : 0), y, z + Math.sin(a) * s * 0.26 * (k ? 1 : 0)], [Math.cos(a) * f + out[0], 1, Math.sin(a) * f + out[1]], s * (k ? 0.13 : 0.19), s * (k ? 0.5 + (k % 3) * 0.14 : 1.05), k % 3 === 1 ? DEEP : k % 3 ? '#cdeefa' : ICE, k === 0 ? 3 : 1);
  }
}
/** Le sol des étoiles : la roche nue qu'on a laissée, une margelle de céramique, l'eau de fonte qui court entre les deux. */
function perch(b: Builder, reach: Reach, drifts: Bed['drifts'] = []): void {
  bed(b, reach, { width: 0.24, deep: 0.03, colors: CLIFF, floor: '#c9cbc8', rim: 0, tufts: 4, drifts });
  const n = 30;
  const at = (k: number, f: number, y: number): Vec3 => { const a = (k / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  for (let k = 0; k < n; k++) {
    b.use(CERAMIC, { vary: 0.01, snow: 0.9 }).face([at(k, 0.9, 0.05), at(k + 1, 0.9, 0.05), at(k + 1, 0.84, 0.054), at(k, 0.84, 0.054)]).face([at(k, 0.915, 0.0), at(k + 1, 0.915, 0.0), at(k + 1, 0.9, 0.05), at(k, 0.9, 0.05)]);
    b.face([at(k, 0.84, 0.054), at(k + 1, 0.84, 0.054), at(k + 1, 0.835, 0.02), at(k, 0.835, 0.02)]);
    b.use(AQUA, { glow: 1, vary: 0.03, snow: 0 }).face([at(k, 0.835, 0.037), at(k + 1, 0.835, 0.037), at(k + 1, 0.79, 0.037), at(k, 0.79, 0.037)]);
  }
}
/** Une coupole : le rayon, la hauteur ; `v` va du pied au sommet. */
const cupola = (r: number, h: number, y = 0.05): Spot => (u, v) => { const a = clamp(v, 0, 1) * Math.PI * 0.5; const f = r * Math.cos(a) ** 0.8 * (1 + 0.06 * Math.sin(a * 2)); return [Math.sin(u * TAU) * f, y + Math.sin(a) * h, Math.cos(u * TAU) * f]; };
const turned = (s: Spot, v0: number, v1: number, n: number): Flat[] => Array.from({ length: n + 1 }, (_, k) => { const p = s(0, lerp(v0, v1, k / n)); return [Math.max(p[2], 1e-5), p[1]] as Flat; });
/** Un hublot posé sur une coupole. */
function porto(b: Builder, dome: Spot, u: number, v: number, r: number, lit: boolean): void {
  const [p, n] = [dome(u, v), normal(dome, u, v)];
  facing(b, p, [Math.cos(u * TAU), 0, -Math.sin(u * TAU)], [n[0] * n[1], n[1] ** 2 - 1, n[2] * n[1]], () => {
    b.use(DEEP, { vary: 0.02, snow: 0.2, glow: 1 }).lathe([[r, -0.02], [r, 0.012], [r * 0.74, 0.014]], 14);
    b.use(lit ? LAMP : AQUA, { glow: lit ? 2 : 1, snow: 0, vary: 0 }).lathe([[r * 0.75, 0.01], [0, 0.014]], 14);
  });
}
/** Un paravent : une voile de céramique courbe, dressée du côté d'où vient le vent. */
function windscreen(b: Builder, turn: number, r: number, y: number, h: number, wide: number, own = false): void {
  const s = petal(turn, wide, (v) => [r + 0.09 * Math.sin(v * 1.9) - 0.05 * v ** 3, y + v * h], (v) => 1 - v ** 3 * 0.75);
  shell(b, s, 3, 6, 0.018, (i, j) => (own && (j === 3 || j === 4) ? (i % 2 ? cream(b, 0) : team(b, 0)) : ceramic(b)), () => b.use('#d3e4ea', { vary: 0.01, snow: 0.2 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.2 }));
}

const hut6: Partial<Craft> = (() => {
  const [cx, cz] = [-0.05, -0.09];
  const big = cupola(0.385, 0.69);
  return {
    base: (b) => {
      perch(b, (a) => 0.625 + 0.015 * Math.sin(a * 3 + 1), [[0.12, -0.5, 0.1]]);
      // La roche tient le dôme comme une pince.
      crag(b, -0.33, -0.36, 0.26, 0.72, { steps: 3, slim: 0.55, green: 0 });
      crag(b, 0.3, -0.37, 0.24, 0.52, { steps: 3, slim: 0.5, green: 0 });
      crag(b, 0.0, -0.5, 0.2, 0.86, { steps: 4, green: 0 });
      crag(b, 0.4, -0.02, 0.15, 0.24, { steps: 2, slim: 0.4, green: 0 });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      ceramic(b);
      b.lathe([[0.42, -0.2], [0.42, 0.045], [0.405, 0.062], [0.36, 0.064]], 28);
      b.use(CERAMIC, { vary: 0, snow: 0.9 }).lathe(turned(big, 0, 0.985, 10), 30);
      for (const u of [0.17, 0.3, 0.7, 0.83]) porto(b, big, u, 0.32, 0.066, u === 0.17 || u === 0.7);
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.02; const r = lerp(0.205, 0.17, v); return [-Math.sin(a) * r, 0.05 + Math.cos(a) * (r + 0.06), lerp(0.43, 0.22, v) - Math.cos(a) * 0.02 * (1 - v)]; };
      shell(b, hood, 10, 2, 0.022, () => ceramic(b), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
      b.move(0, 0.055, 0.345, () => roundDoor(b, 0.125, { frame: '#d3e4ea', sill: CLIFF[2], deep: 0.03, leaf: porthole(b, 0.125, GOLD, ICE, 3) }));
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      b.use(DEEP, { glow: 1, vary: 0, snow: 0.3 });
      hoop(b, big, 0.13, 0.007, 0.002, 0, 1, 26);
      tiles(b, big, { rows: 3, from: 0.5, to: 0.78, wide: 0.085, tip: 0.6, thick: 0.016, closed: true, under: '#dfe6e6', paint: (row, k) => (row === 1 || (row === 0 && k % 2) ? team(b, 0) : cream(b, 0)) });
      hoop(b, big, 0.8, 0.008, 0.008, 0, 1, 18);
      // Au sommet, un cristal boit la lumière à la place du feu.
      b.use('#d3e4ea', { vary: 0, snow: 0.6 }).move(0, 0.715, 0, () => b.lathe([[0.12, 0], [0.115, 0.03], [0.07, 0.045], [0, 0.047]], 16));
      geode(b, 0, 0.75, 0, 0.35, 6);
    }),
    trade: (b) => {
      // Trois paravents du côté du vent, le dernier à la couleur du joueur.
      windscreen(b, 0.755, 0.46, 0.03, 0.5, 0.09);
      windscreen(b, 0.85, 0.47, 0.03, 0.4, 0.085, true);
      // L'auvent, tendu entre la roche et deux cannes.
      b.move(0.33, 0, 0.17, () => b.turn(0.75, () => {
        for (const s of [-1, 1]) b.use('#d3e4ea', { vary: 0.02, snow: 0.3 }).tube([[s * 0.12, 0, 0.12], [s * 0.135, 0.34, 0.14]], [0.011, 0.008], 5);
        awning(b, 0.24, [0.42, -0.1], [0.34, 0.15], 5, 1.12, 0.03);
      }));
    },
    decor: (b) => {
      // Les cristaux poussent au joint, entre le dôme et la pierre.
      geode(b, 0.33, 0.12, -0.12, 0.26, 5, [0.3, 0.1]);
      geode(b, -0.44, 0.1, -0.12, 0.24, 5, [-0.35, 0.2]);
      geode(b, 0.4, 0.03, 0.32, 0.13, 4);
      for (let k = 0; k < 2; k++) b.use(k ? '#d3d5d2' : CLIFF[2], { vary: 0.03, snow: 0.8 }).move(cx, 0.03, 0.41 + k * 0.055, () => b.box(0.28 - k * 0.03, 0.024 - k * 0.006, 0.05, { bevel: 0.006 }));
    },
  };
})();

const hearth6: Partial<Craft> = (() => {
  const z0 = -0.13;
  const big = cupola(0.46, 0.6, 0.06);
  return {
    base: (b) => {
      perch(b, (a) => 0.705 + 0.01 * Math.sin(a * 5), [[-0.52, -0.3, 0.1], [0.54, -0.26, 0.09]]);
      crag(b, -0.34, -0.42, 0.27, 0.95, { steps: 4, slim: 0.6, green: 0 });
      crag(b, 0.32, -0.42, 0.28, 1.12, { steps: 4, slim: 0.6, green: 0 });
      crag(b, 0.0, -0.55, 0.2, 0.6, { steps: 3, green: 0 });
      crag(b, 0.52, -0.1, 0.15, 0.32, { steps: 2, slim: 0.4, green: 0 });
      crag(b, -0.53, -0.08, 0.14, 0.26, { steps: 2, slim: 0.4, green: 0 });
    },
    walls: (b) => b.move(0, 0, z0, () => {
      ceramic(b);
      b.lathe([[0.5, -0.2], [0.5, 0.055], [0.485, 0.072], [0.42, 0.074]], 30);
      b.use(CERAMIC, { vary: 0, snow: 0.9 }).lathe(turned(big, 0, 0.8, 8), 32);
      for (const u of [0.13, 0.25, 0.75, 0.87]) porto(b, big, u, 0.3, 0.07, u === 0.13 || u === 0.75);
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.02; const r = lerp(0.235, 0.19, v); return [-Math.sin(a) * r, 0.06 + Math.cos(a) * (r + 0.07), lerp(0.53, 0.28, v) - Math.cos(a) * 0.02 * (1 - v)]; };
      shell(b, hood, 10, 2, 0.024, () => ceramic(b), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
      b.move(0, 0.065, 0.43, () => roundDoor(b, 0.145, { frame: '#d3e4ea', sill: CLIFF[2], deep: 0.03, leaf: porthole(b, 0.145, GOLD, ICE, 3) }));
      for (let k = 0; k < 2; k++) b.use(k ? '#d3d5d2' : CLIFF[2], { vary: 0.03, snow: 0.8 }).move(0, 0.03, 0.63 + k * 0.06, () => b.box(0.34 - k * 0.04, 0.03 - k * 0.008, 0.055, { bevel: 0.006 }));
    }),
    roof: (b) => b.move(0, 0, z0, () => {
      b.use(DEEP, { glow: 1, vary: 0, snow: 0.3 });
      hoop(b, big, 0.12, 0.008, 0.002, 0, 1, 28);
      hoop(b, big, 0.8, 0.012, 0.004, 0, 1, 20);
      // Le toit s'ouvre comme une bogue : la grande aiguille du village a poussé là, plus vieille que lui.
      for (let k = 0; k < 6; k++) {
        const s = petal((k + 0.5) / 6, 0.13, (v) => [0.19 + 0.1 * v ** 1.4, 0.62 + v * 0.3], (v) => 1 - v ** 2.4 * 0.9);
        shell(b, s, 3, 4, 0.016, (_, j) => (j === 1 || j === 2 ? (k % 2 ? cream(b, 0) : team(b, 0)) : ceramic(b)), () => b.use('#d3e4ea', { vary: 0, snow: 0.2 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.2 }));
      }
      b.use('#9fb6be', { vary: 0.03, snow: 0.3 }).move(0, 0.61, 0, () => b.lathe([[0.2, 0], [0, 0.03]], 14));
      for (const [x, z, dx, dz, r, h, c] of [[0, 0, 0.04, -0.02, 0.095, 1.12, ICE], [0.1, 0.03, 0.22, 0.08, 0.06, 0.72, '#cdeefa'], [-0.09, 0.05, -0.2, 0.12, 0.056, 0.64, DEEP], [0.02, -0.1, 0.05, -0.28, 0.06, 0.76, '#cdeefa'], [-0.03, 0.11, -0.05, 0.3, 0.045, 0.42, ICE], [-0.11, -0.06, -0.3, -0.15, 0.042, 0.46, ICE]] as const) crystal(b, [x, 0.62, z], [dx, 1, dz], r, h, c, h > 1 ? 3 : 1);
      // L'anneau du village tourne autour, un peu penché.
      b.move(0, 1.03, 0, () => b.roll(-0.1, () => b.pitch(0.1, () => halo(b, 0.44, 0.05, 24))));
    }),
    trade: (b) => {
      b.move(-0.48, 0, 0.3, () => {
        ceramic(b);
        b.lathe([[0.14, -0.2], [0.14, 0.055], [0.12, 0.07], [0, 0.072]], 18);
        b.use(ICE, { glow: 3, snow: 0, vary: 0 }).lathe([[0.1, 0.074], [0, 0.077]], 14);
        b.use(CLIFF[2], { vary: 0.04, snow: 0.5 }).lathe([[0.085, 0.07], [0.07, 0.24], [0.085, 0.33], [0, 0.345]], 7, { smooth: false, rough: 0.09 });
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.078, 0.17], [0.092, 0.175], [0.09, 0.25], [0.074, 0.255]], 12);
        b.move(0, 0.34, 0, () => b.turn(0.35, () => b.size(1.05, 1.05, 1.05, () => ibex(b, '#fbf8f1', ICE, { vary: 0.005, snow: 0.6 }, { glow: 3, vary: 0 }))));
      });
      hearthstone(b, { wall: CERAMIC, lip: DEEP, around: 18 });
    },
    decor: (b) => {
      windscreen(b, 0.72, 0.55, 0.03, 0.56, 0.075);
      windscreen(b, 0.27, 0.56, 0.03, 0.48, 0.07);
      geode(b, 0.45, 0.14, -0.28, 0.26, 5, [0.25, 0.25]);
      geode(b, -0.44, 0.14, -0.26, 0.26, 5, [-0.25, 0.2]);
    },
  };
})();

// ================================================================ le dépôt

/** Le pied du dépôt : le devant grand ouvert, le bois à gauche, la pierre devant à droite, l'auvent sur ce qui se garde au frais. */
const YARD: Reach = (a) => 0.605 + 0.02 * Math.sin(a * 2 + 0.8);
const BOARD = '#c99a62';
/** Des troncs couchés vers l'avant, rang sur rang. */
function trunks(b: Builder, x: number, y: number, z: number, o: { n?: number; rows?: number; r?: number; len?: number; bark?: readonly string[]; cut?: string } = {}): void {
  const { n = 4, rows = 3, r = 0.035, len = 0.27, bark = ['#8a5f3f', '#9b6c47'], cut = '#eac391' } = o;
  for (let row = 0; row < rows; row++) for (let k = 0; k < n - row; k++) {
    const [px, py, z1] = [x + (k + row / 2) * r * 2.04, y + r + row * r * 1.77, z + len + b.random() * 0.025];
    b.use(bark[(k + row) % bark.length], { vary: 0.07, snow: 0.6 }).tube([[px, py, z], [px, py, z1]], r, 7);
    b.use(cut, { vary: 0.05, snow: 0.3 }).face(Array.from({ length: 7 }, (_, q): Vec3 => [px + Math.cos((q / 7) * TAU) * r, py + Math.sin((q / 7) * TAU) * r, z1 + 0.001]));
  }
}
/** Un tonneau : douves, fond, deux cercles. */
function cask(b: Builder, x: number, y: number, z: number, s = 1, wood: string = WOOD, iron = '#6b7075'): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(wood, { vary: 0.05, snow: 0.4 }).lathe([[0.066, 0], [0.083, 0.06], [0.083, 0.12], [0.066, 0.18]], 10);
    b.use(mix(wood, '#f0d2a0', 0.4), { vary: 0.03, snow: 0.7 }).lathe([[0.067, 0.179], [0, 0.18]], 10);
    b.use(iron, { vary: 0.02, snow: 0.3 }).lathe([[0.0785, 0.036], [0.0835, 0.054]], 10).lathe([[0.0835, 0.126], [0.0785, 0.144]], 10);
  }));
}
/** Une caisse : ses planches et son cadre. */
function crate(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, o: { yaw?: number; wood?: string; frame?: string } = {}): void {
  const { yaw = 0, wood = BOARD, frame = '#a5764a' } = o;
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use(wood, { vary: 0.05, snow: 0.6 }).box(w, h, d, { bevel: 0 });
    const t = Math.min(w, h, d) * 0.15;
    walls(b, w, d, (len) => { b.use(frame, { vary: 0.04, snow: 0.4 }); for (const [x0, y0, x1, y1] of [[-len / 2, 0, len / 2, t], [-len / 2, h - t, len / 2, h], [-len / 2, t, t - len / 2, h - t], [len / 2 - t, t, len / 2, h - t]]) b.face([[x0, y0, 0.004], [x1, y0, 0.004], [x1, y1, 0.004], [x0, y1, 0.004]]); });
  }));
}
/** Un sac de toile ; `grain` le laisse ouvert, plein à ras bord. */
function sack(b: Builder, x: number, y: number, z: number, s: number, color = '#dcc39a', grain = ''): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.04, snow: 0.6 });
    if (!grain) return void b.lathe([[0.07, 0], [0.093, 0.05], [0.082, 0.125], [0.03, 0.172], [0.052, 0.21], [0, 0.2]], 8, { rough: 0.04 });
    b.lathe([[0.07, 0], [0.092, 0.05], [0.082, 0.13], [0.097, 0.137], [0.093, 0.155], [0.074, 0.145]], 9, { rough: 0.03 });
    b.use(grain, { vary: 0.04, snow: 0.4 }).lathe([[0.079, 0.14], [0.045, 0.165], [0, 0.175]], 9, { rough: 0.05 });
  }));
}
/** Des pierres taillées, empilées à joints croisés. */
function squared(b: Builder, x: number, y: number, z: number, yaw: number, tones: readonly string[], n = 6, s = 1): void {
  const spots: ReadonlyArray<readonly [number, number, number, number]> = [[-0.078, 0, -0.054, 0], [0.078, 0, -0.054, 0.05], [-0.078, 0, 0.056, 0.03], [0.08, 0, 0.056, -0.04], [-0.02, 1, 0.0, 1.62], [0.095, 1, 0.01, 1.52], [0.03, 2, 0.0, 0.25]];
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => spots.slice(0, n).forEach(([p, row, q, a], k) => void b.use(tones[k % tones.length], { vary: 0.05, snow: 0.7 }).move(p, row * 0.079, q, () => b.turn(a, () => b.box(0.146, 0.076, 0.1, { bevel: 0.01 })))))));
}
/** Une grande jarre de réserve et sa frise peinte. */
function pithos(b: Builder, x: number, y: number, z: number, s: number, color: string, lid = false): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.03, snow: 0.3 }).lathe([[0.05, 0], [0.098, 0.1], [0.112, 0.18], [0.092, 0.26], [0.055, 0.3], [0.07, 0.325], [0.07, 0.34], [0.05, 0.34], [0.045, 0.31]], 10);
    b.use(CREAM, { vary: 0.02, snow: 0.2 }).lathe([[0.1105, 0.158], [0.1145, 0.18], [0.1085, 0.206]], 10);
    if (lid) b.use(STONES[1], { vary: 0.04, snow: 0.7 }).lathe([[0.08, 0.341], [0.08, 0.36], [0, 0.366]], 7, { smooth: false });
    else b.use('#3b2418', { snow: 0, vary: 0 }).lathe([[0.05, 0.326], [0, 0.327]], 8);
  }));
}
/** Deux supports et l'auvent rayé, le même depuis la hutte. */
function porch(b: Builder, x: number, w: number, back: Flat, front: Flat, n: number, post: (x: number, z: number) => void): void {
  for (const s of [-1, 1]) post(x + s * w * 0.51, front[1] - 0.025);
  b.move(x, 0, 0, () => awning(b, w, back, front, n, 1.08, 0.018));
}
/** Le dedans d'un volume ouvert devant : le fond et les deux côtés, vus de l'intérieur. */
function inner(b: Builder, w: number, d: number, y0: number, y1: number, color: string, glow: 0 | 1 | 2 = 0): void {
  const [x, z] = [w / 2, d / 2];
  b.use(color, { vary: 0.03, snow: 0, glow }).face([[-x, y0, -z], [x, y0, -z], [x, y1, -z], [-x, y1, -z]]);
  b.face([[-x, y0, z], [-x, y0, -z], [-x, y1, -z], [-x, y1, z]]).face([[x, y0, -z], [x, y0, z], [x, y1, z], [x, y1, -z]]);
}
/** Une étagère de fromages qui s'affinent. */
function ripening(b: Builder, x: number, y: number, z: number, w: number, rows: number, o: { board?: string; gap?: number; r?: number; colors?: readonly string[] } = {}): void {
  const { board = LARCH[1], gap = 0.105, r = 0.045, colors = ['#f0cd68', '#e6b84e', '#f4dc93'] } = o;
  const n = Math.floor(w / (r * 2.15));
  for (let k = 0; k < rows; k++) {
    b.use(board, { vary: 0.04, snow: 0.2 }).move(x, y + k * gap, z, () => b.box(w, 0.014, r * 2.1, { bevel: 0 }));
    for (let q = 0; q < n; q++) if ((q + k * 2) % 5 !== 4) cheese(b, x + ((q + 0.5) / n - 0.5) * w, y + k * gap + 0.014, z, r, colors[(q + k) % colors.length]);
  }
}

const store2: Partial<Craft> = (() => {
  const [w, d, z0, floor, eave] = [0.84, 0.34, -0.17, 0.06, 0.47];
  const front = z0 + d / 2;
  return {
    seed: 7032,
    base: (b) => {
      bed(b, YARD, { width: 0.2, deep: 0.028, slabs: 4, tufts: 5, drifts: [[-0.53, -0.1, 0.07]] });
      crag(b, -0.37, -0.33, 0.23, 0.98, { steps: 4, slim: 0.5 });
      crag(b, 0.1, -0.46, 0.18, 0.78, { steps: 3 });
      crag(b, 0.38, -0.32, 0.22, 0.66, { steps: 3, slim: 0.45 });
      b.use('#a29a8d', { vary: 0.02, snow: 0.7 }).move(0, 0, -0.07, () => loft(b, oblong(0.9, 0.56, 0.05), [[0, -0.3], [0, 0.05], [-0.012, floor]]));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        fort(b, w, d, 0.04, eave + 0.06, 0.02, { rows: 3, width: 0.19, deep: 0.032, which: [1, 2, 3] });
        inner(b, w - 0.03, d, floor, eave + 0.06, '#6d6459');
      });
      // Quatre pierres debout portent des linteaux que l'on n'explique plus.
      for (const [k, x] of [-0.385, -0.135, 0.135, 0.385].entries()) b.use(STONES[(k * 2) % 5], { vary: 0.04, snow: 0.3 }).move(x, floor - 0.03, front - 0.005, () => b.roll((k - 1.5) * -0.02, () => b.box(0.09, eave - floor + 0.035, 0.1, { bevel: 0.016, taper: 0.86 })));
      for (const [k, x] of [-0.28, 0.0, 0.28].entries()) b.use(STONES[[0, 3, 1][k]], { vary: 0.03, snow: 0.7 }).move(x, eave, front, () => b.box(0.284, 0.095, 0.15, { bevel: 0.018 }));
      for (let k = 0; k < 15; k++) b.use(k % 2 ? GILT : WHITE, { tint: k % 2 ? 0 : 1, glow: k % 2 ? 1 : 0, vary: 0.02, snow: 0.1 }).move(-0.392 + k * 0.056, eave + 0.072, front + 0.074, () => plate(b, [[-0.026, 0], [0, -0.058], [0.026, 0]], 0.008));
    },
    roof: (b) => {
      b.move(0, 0, z0 + 0.01, () => {
        const roof = pans(w + 0.13, w - 0.3, eave + 0.07, 0.94, -0.025, d + 0.17, 0.03);
        roof.forEach((s, k) => { lauzes(b, s, { rows: 4, width: 0.135 }); frieze(b, s, 0.36, 0.64, k % 2 ? 3 : 9, 0.062, 0.1); });
        ridge2(b, [-(w - 0.3) / 2 - 0.02, 0.965, 0], [(w - 0.3) / 2 + 0.02, 0.965, 0], 0.85);
        for (const [k, u] of [[0, 0.05], [0, 0.95], [0, 0.35], [2, 0.3], [2, 0.7]] as const) { const p = over(roof[k], u, 0.33, 0.07); rock(b, p[0], p[1], p[2], 0.032, pick(b, STONES)); }
      });
      porch(b, 0.285, 0.42, [0.5, 0.07], [0.4, 0.37], 7, (x, z) => pole(b, [x, -0.2, z], [x, 0.41, z], 0.016, WOOD_DARK, { around: 5 }));
    },
    trade: (b) => {
      for (const [x, s, c, lid] of [[-0.27, 0.95, '#c8703f', 1], [-0.0, 1.0, '#b5602f', 0], [0.26, 0.95, '#d08a52', 1]] as const) pithos(b, x, floor, z0 + 0.02, s, c, !!lid);
      pithos(b, -0.035, floor, 0.13, 1.1, '#cf7a45', true);
      trunks(b, -0.44, floor - 0.02, 0.05);
      // L'étal de pierre, ses tommes ; du bronze en lingots.
      for (const x of [0.17, 0.4]) b.use(STONES[2], { vary: 0.05, snow: 0.2 }).move(x, 0.02, 0.2, () => b.box(0.07, 0.12, 0.12, { bevel: 0.01 }));
      b.use(STONES[0], { vary: 0.02, snow: 0.4 }).move(0.285, 0.135, 0.2, () => b.box(0.38, 0.035, 0.16, { bevel: 0.01 }));
      for (const [x, y, r] of [[0.15, 0, 0.05], [0.155, 0.036, 0.045], [0.26, 0, 0.05], [0.37, 0, 0.052], [0.365, 0.037, 0.046]]) cheese(b, x, 0.17 + y, 0.2, r);
      for (let k = 0; k < 4; k++) b.use(GILT, { ...METAL, vary: 0.08 }).move(-0.14, 0.034 + k * 0.03, 0.42, () => b.turn(0.2 + [0, 0.22, -0.12, 0.1][k], () => b.pitch(Math.PI / 2, () => b.slab([[-0.09, -0.06], [-0.04, -0.04], [0.04, -0.04], [0.09, -0.06], [0.075, 0], [0.09, 0.06], [0.04, 0.04], [-0.04, 0.04], [-0.09, 0.06], [-0.075, 0]], 0.028))));
      jar(b, 0.06, 0.38, 1, undefined, 0.03);
      heap(b, 0.34, 0.45, 0.11, 11, 0.052, STONES);
    },
    decor: (b) => { b.move(0, eave + 0.15, front + 0.13, () => b.pitch(-0.35, () => bronzeShield(b, 0.075, 11))); },
  };
})();

const store3: Partial<Craft> = (() => {
  const [w, d, z0, sill, eave, peak] = [0.74, 0.4, -0.15, 0.32, 0.66, 1.08];
  const front = z0 + d / 2;
  const hx = -0.1;
  return {
    seed: 7033,
    base: (b) => {
      bed(b, YARD, { width: 0.16, wild: 0.6, slabs: 5, tufts: 5, drifts: [[-0.52, -0.12, 0.08]] });
      crag(b, -0.36, -0.36, 0.22, 0.94, { steps: 4, slim: 0.5 });
      crag(b, 0.36, -0.36, 0.21, 0.72, { steps: 3, slim: 0.45 });
      b.move(0, 0, z0, () => { fort(b, w + 0.04, d + 0.06, -0.05, 0.07, 0, { rows: 1, width: 0.14, wild: 0.5 }); b.use('#aca498', { vary: 0.02, snow: 0.5 }).face([[-0.39, 0.07, 0.23], [0.39, 0.07, 0.23], [0.39, 0.07, -0.23], [-0.39, 0.07, -0.23]]); });
    },
    walls: (b) => b.move(0, 0, z0, () => {
      // Le grenier perché : des pieds et des disques de pierre, qu'aucune souris ne passe.
      for (const x of [-0.3, 0, 0.3]) for (const z of [-0.14, 0.15]) {
        b.use(STONES[x ? 1 : 0], { vary: 0.04, snow: 0.1 }).move(x, 0.06, z, () => b.lathe([[0.05, 0], [0.036, 0.17], [0, 0.17]], 7, { smooth: false }));
        b.use(STONES[3], { vary: 0.04, snow: 0.6 }).move(x, 0.225, z, () => b.lathe([[0.03, -0.012], [0.095, 0], [0.09, 0.03], [0, 0.036]], 9, { smooth: false, rough: 0.05 }));
      }
      for (const z of [-0.14, 0.15]) b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }).move(0, 0.258, z, () => b.box(w + 0.1, 0.045, 0.05, { bevel: 0 }));
      b.use(LARCH[1], { vary: 0.03, snow: 0.3 }).move(0, 0.3, 0, () => b.box(w + 0.05, 0.024, d + 0.06, { bevel: 0 }));
      planks(b, w, d, sill, eave + 0.02, 6);
      for (const s of [1, 3]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, w / 2, () => {
        b.use(LARCH[1], { vary: 0.03, snow: 0.1 });
        plate(b, [[-d / 2, eave + 0.02], [d / 2, eave + 0.02], [0, peak - 0.03]], 0.008);
        for (const x of [-0.1, 0, 0.1]) { b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }); timber(b, x, eave + 0.02, x, lerp(peak - 0.06, eave + 0.05, Math.abs(x) / (d / 2)), 0.014, 0.014); }
        b.move(0, sill + 0.14, 0.006, () => sash(b, 0.08, 0.1, { frame: LARCH[2], lit: s === 1, bars: [1, 1] }));
      }));
      // Le collier peint sous l'avant-toit, en dents de scie.
      for (let k = 0; k < 13; k++) if (Math.abs(-0.33 + k * 0.055 - hx) > 0.12) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.1 }).move(-0.33 + k * 0.055, eave - 0.05, d / 2 + 0.006, () => plate(b, [[-0.026, 0.03], [0, -0.045], [0.026, 0.03]], 0.01));
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => { chaletRoof(b, w + 0.2, d + 0.32, eave - 0.05, peak, { rows: 5, width: 0.135, stones: 4 }); });
      // La lucarne du palan.
      b.use(LARCH[0], { vary: 0.03, snow: 0.2 }).move(hx, 0, front - 0.12, () => plate(b, [[-0.115, eave - 0.06], [0.115, eave - 0.06], [0.115, eave + 0.26], [0, eave + 0.38], [-0.115, eave + 0.26]], 0.15));
      b.move(hx, 0, front - 0.06, () => b.turn(Math.PI / 2, () => {
        for (const s of slopes(0.28, 0.36, eave + 0.2, eave + 0.41)) lauzes(b, s, { rows: 3, width: 0.1, thick: 0.02, dye: (row, k) => (row === 1 ? (k % 2 ? 2 : 1) : 0) });
        caps(b, (u) => [lerp(-0.14, 0.13, u), eave + 0.425, 0], { wide: 0.08, thick: 0.022, width: 0.1, colors: LAUZE });
      }));
      porch(b, 0.3, 0.38, [0.52, 0.07], [0.4, 0.37], 7, (x, z) => pole(b, [x, -0.2, z], [x, 0.41, z], 0.014, LARCH[1], { around: 5 }));
    },
    trade: (b) => {
      b.move(hx, eave, front + 0.03, () => {
        b.use('#3a271b', { vary: 0, snow: 0 }).face(box(0.14, 0.2, 0, 0.0).map(([x, y]): Vec3 => [x, y, 0.004]));
        b.use(LARCH[2], { vary: 0.04, snow: 0.2 });
        for (const s of [-1, 1]) timber(b, s * 0.078, -0.01, s * 0.078, 0.2, 0.02, 0.014);
        timber(b, -0.09, 0.2, 0.09, 0.2, 0.02, 0.016);
        for (let k = 0; k < 12; k++) b.use(k % 2 ? '#d9c25c' : '#b9b04c', { vary: 0.1, snow: 0.3, sway: 0.01 }).blade([-0.05 + (k % 6) * 0.02, 0.01 + (k % 3) * 0.03, 0.01], [(k % 5) * 0.3 - 0.6, 0.5 - (k % 4) * 0.35, 1], 0.08, 0.022, [0, 1, 0.4], 1);
        b.use(LARCH_DARK, { vary: 0.05, snow: 0.5 }).move(0, 0.27, 0.06, () => b.box(0.032, 0.032, 0.34, { bevel: 0 }));
        b.use('#4a4542', { snow: 0.2 }).move(0, 0.24, 0.19, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.009], [0.03, -0.009], [0.024, 0], [0.03, 0.009], [0, 0.009]], 9)));
        b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube([[0, 0.24, 0.218], [0, -0.06, 0.215]], 0.0065, 4).tube([[0, 0.24, 0.162], [-0.05, -0.2, 0.1], [-0.07, -0.55, 0.06]], 0.006, 4);
        // Le filet : trois meules montent au grenier.
        for (let k = 0; k < 3; k++) cheese(b, 0, -0.2 + k * 0.042, 0.215, 0.066 - k * 0.004, k % 2 ? '#e6b84e' : '#f0cd68');
        for (let k = 0; k < 4; k++) { const [x, z] = [Math.sin(k * 1.57 + 0.6) * 0.07, Math.cos(k * 1.57 + 0.6) * 0.07]; b.use(ROPE, { snow: 0.2 }).tube([[0, -0.06, 0.215], [x, -0.1, 0.215 + z], [x, -0.2, 0.215 + z], [0, -0.215, 0.215]], 0.005, 3); }
      });
      trunks(b, -0.47, 0.03, 0.06);
      // Sous le grenier, au frais entre les pieds : foudres, tonneaux, sacs.
      for (const x of [-0.17, 0.16]) b.move(x, 0.17, z0, () => b.pitch(Math.PI / 2, () => {
        b.use(WOOD, { vary: 0.04, snow: 0.3 }).lathe([[0.08, -0.12], [0.095, 0], [0.08, 0.12], [0.07, 0.12], [0.068, 0.108]], 12);
        b.use(BOARD, { vary: 0.03, snow: 0.1 }).lathe([[0.07, 0.109], [0, 0.11]], 12);
        b.use('#4a4542', { vary: 0.02, snow: 0.2 }).lathe([[0.0905, 0.05], [0.087, 0.075]], 12);
      }));
      cask(b, 0.12, 0.03, 0.2, 1);
      ripening(b, 0.33, 0.07, 0.19, 0.3, 2);
      sack(b, 0.02, 0.03, 0.33, 0.95, '#e0c79c', '#b98a52');
      squared(b, 0.33, 0.03, 0.43, -0.35, STONES, 6, 0.8);
    },
    decor: (b) => b.move(0.4, peak + 0.04, z0, () => {
      // La girouette : une chèvre dorée.
      b.use('#4a4542', { snow: 0.3 }).tube([[0, -0.03, 0], [0, 0.14, 0]], 0.006, 4);
      b.use(GILT, { glow: 1, vary: 0.02, snow: 0.3 });
      const parts: Flat[][] = [[[-0.05, 0.055], [0.045, 0.055], [0.05, 0.095], [-0.055, 0.095]], [[-0.045, 0.0], [-0.03, 0.0], [-0.025, 0.06], [-0.05, 0.06]], [[0.025, 0.0], [0.04, 0.0], [0.045, 0.06], [0.02, 0.06]], [[0.03, 0.085], [0.05, 0.075], [0.09, 0.125], [0.085, 0.145], [0.06, 0.14]], [[0.06, 0.135], [0.07, 0.14], [0.04, 0.185], [0.02, 0.18]]];
      for (const part of parts) b.move(0, 0.13, 0, () => b.slab(part, 0.012));
    }),
  };
})();

const store4: Partial<Craft> = (() => {
  const [bay, r, spring, top, za, zf] = [0.292, 0.112, 0.25, 0.47, -0.37, -0.03];
  const deckTop = top + 0.03;
  return {
    seed: 7034,
    base: (b) => {
      bed(b, YARD, { ...DRESS, slabs: 0, tufts: 3, drifts: [[-0.5, 0.0, 0.07]] });
      crag(b, -0.42, -0.26, 0.25, 0.8, { steps: 4, slim: 0.42 });
      crag(b, 0.36, -0.38, 0.2, 0.5, { steps: 3, slim: 0.45 });
      b.use(GRANITE[1], { vary: 0.03, snow: 0.5 }).move(0, 0, -0.1, () => loft(b, oblong(0.92, 0.56, 0.02), [[0, -0.3], [0, 0.045], [-0.008, 0.055]]));
    },
    walls: (b) => {
      // Trois arches du viaduc : la voie passe dessus, tout se garde dessous.
      arcade(b, { n: 3, bay, r, spring, top, z0: za, z1: zf, shut: (k) => b.use(k === 1 ? LAMP : '#6a6a6c', { glow: k === 1 ? 2 : 0, vary: 0.02, snow: 0 }) });
      for (const k of [-1, 0, 1]) claveaux(b, k * bay, spring, r, zf + 0.004, 7, [GRANITE[2], PALE], 0.042);
      b.move(0, 0, (za + zf) / 2, () => walls(b, bay * 3, zf - za, (len, side) => blocks(b, sheer(len - 0.02, 0.06, top), 5, 0.115, (_, k) => b.use(GRANITE[k % 3], { vary: 0.05, snow: 0.2 }), { depth: 0.008, share: side === 2 ? 0.35 : 0.5, gap: 0.02 }), [1, 2, 3]));
      for (const x of [-1.5, -0.5, 0.5, 1.5]) for (let k = 0; k < 4; k++) b.use(k % 2 ? PALE : GRANITE[2], { vary: 0.03, snow: 0.3 }).move(x * bay * 0.985, 0.055 + k * 0.05, zf + 0.004, () => b.box(k % 2 ? 0.07 : 0.055, 0.047, 0.03, { bevel: 0 }));
    },
    roof: (b) => {
      const l = bay * 3;
      b.use(PALE, { vary: 0.02, snow: 0.8 }).move(0, top - 0.004, (za + zf) / 2, () => b.box(l + 0.05, 0.034, zf - za + 0.09, { bevel: 0.006 }));
      // Les dents émaillées pendent au bord du tablier.
      for (let k = 0; k < 15; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.01, snow: 0.2 }).move(-0.42 + k * 0.06, top - 0.004, zf + 0.037, () => plate(b, [[-0.028, 0.03], [-0.028, -0.02], [0, -0.056], [0.028, -0.02], [0.028, 0.03]], 0.01));
      track(b, (f) => [lerp(-0.4, 0.46, f), deckTop, -0.24], 13);
      railing(b, [[-0.2, deckTop, za - 0.03], [0.45, deckTop, za - 0.03], [0.45, deckTop, zf + 0.02], [0.06, deckTop, zf + 0.02]], 0.085, 0.048);
      // Le tunnel : la voie sort du rocher.
      b.move(-0.3, deckTop, -0.24, () => b.turn(Math.PI / 2, () => vaulted(b, 0, 0, 0.085, 0.085, 0, { n: 7, w: 0.036, deep: 0.1, colors: [PALE, ...GRANITE], inside: '#25262a' })));
      b.move(0.1, deckTop + 0.02, -0.24, () => tub(b, ['#d9d2c4', '#bdb6aa', '#eae3d6'], true));
      b.move(-0.115, deckTop + 0.02, -0.24, () => tub(b, ['#33313a', '#45434d']));
      porch(b, 0.275, 0.42, [0.41, zf + 0.03], [0.335, 0.3], 7, (x, z) => { b.use(IRON, { vary: 0.02, snow: 0.3 }).move(x, 0.02, z, () => b.lathe([[0.02, 0], [0.018, 0.03], [0.009, 0.045], [0.009, 0.3], [0.018, 0.315]], 6)); });
    },
    trade: (b) => {
      crate(b, -0.06, 0.055, -0.2, 0.13, 0.12, 0.13);
      crate(b, 0.045, 0.055, -0.16, 0.1, 0.09, 0.1, { yaw: 0.2, wood: '#d8ae78' });
      cask(b, 0.25, 0.055, -0.14, 0.95, '#a87c50', COPPER);
      cask(b, 0.36, 0.055, -0.1, 1, '#a87c50', COPPER);
      trunks(b, -0.4, 0.05, -0.12, { n: 3, rows: 3, r: 0.036, len: 0.3 });
      ripening(b, 0.3, 0.055, 0.1, 0.32, 2, { gap: 0.1 });
      sack(b, 0.1, 0.05, 0.11, 0.95, '#e6d3ae');
      // Le treuil : une benne pleine descend du tablier.
      b.move(0.0, deckTop, zf - 0.02, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).tube([[-0.05, 0, 0], [0, 0.25, 0.03]], 0.011, 5).tube([[0.05, 0, 0], [0, 0.25, 0.03]], 0.011, 5).tube([[0, 0, -0.1], [0, 0.23, 0.02], [0, 0.27, 0.17]], 0.012, 5);
        b.use(MUSTARD, { vary: 0, snow: 0.3 }).move(0, 0.255, 0.165, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.01], [0.034, -0.01], [0.027, 0], [0.034, 0.01], [0, 0.01]], 10)));
        b.use(COPPER, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.06, -0.03, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.036], [0.034, -0.034], [0.025, -0.026], [0.025, 0.026], [0.034, 0.034], [0, 0.036]], 9)));
        b.use('#9aa3a5', { vary: 0, snow: 0.2 }).tube([[0, 0.255, 0.199], [0, 0.02, 0.2]], 0.005, 3);
        b.move(0, 0.02, 0.2, () => skip(b, 0.78, ['#d9d2c4', '#bdb6aa', '#eae3d6'], false));
      });
      squared(b, 0.33, 0.03, 0.42, -0.3, [PALE, ...GRANITE], 7, 0.82);
      b.move(-0.22, 0.03, 0.4, () => b.turn(0.25, () => tub(b, ['#33313a', '#25242b', '#45434d'])));
    },
    decor: (b) => { gaslight(b, -0.5, 0.2, 0.34); },
  };
})();

/** Une dameuse, ses chenilles et sa lame : le mulet de l'âge atomique. */
function groomer(b: Builder): void {
  for (const x of [-1, 1]) {
    b.use('#37393c', { vary: 0, snow: 0.2 }).move(x * 0.064, 0, 0, () => b.box(0.042, 0.052, 0.21, { bevel: 0.016 }));
    for (const z of [-0.065, 0, 0.065]) b.use(SHELLAC, { vary: 0, snow: 0 }).move(x * 0.086, 0.026, z, () => b.roll(-x * (Math.PI / 2), () => b.lathe([[0.018, 0], [0, 0.004]], 7)));
  }
  b.use(MUSTARD, { vary: 0.01, snow: 0.4 }).move(0, 0.03, -0.01, () => b.box(0.105, 0.05, 0.19, { bevel: 0.012 }));
  b.use(SEA, { glow: 1, vary: 0, snow: 0 }).move(0, 0.078, 0.03, () => b.box(0.096, 0.06, 0.085, { bevel: 0, taper: 0.86 }));
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.8 }).move(0, 0.136, 0.03, () => b.box(0.1, 0.014, 0.09, { bevel: 0.004 }));
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.006, 0.14, () => b.pitch(-0.15, () => b.box(0.2, 0.07, 0.014, { bevel: 0 })));
  b.use(AMBER, { glow: 2, vary: 0, snow: 0 }).move(0.03, 0.156, 0.01, () => b.ball(0.012, 0.012, 0.012, { detail: 0 }));
}
/** La grande roue horizontale où tourne le câble. */
const sheave = (b: Builder, p: Vec3, r = 0.085): void => void b.use(MUSTARD, { vary: 0, snow: 0.2 }).move(...p, () => b.lathe([[r * 0.6, -0.012], [r, -0.01], [r * 0.83, 0], [r, 0.01], [r * 0.6, 0.012], [0, 0.014]], 13));
/** Un pylône à trois pieds, du sol à `top`. */
const tripod = (b: Builder, x: number, top: number, z: number, r = 0.016): void => { for (const [dx, dz] of [[-0.045, 0.045], [0.045, 0.045], [0, -0.055]] as const) b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[x + dx, -0.1, z + dz], [x + dx * 0.3, top, z + dz * 0.3]], [r, r * 0.7], 6); };

const store5: Partial<Craft> = (() => {
  const [w, d, z0, floor, low, high] = [0.84, 0.34, -0.19, 0.055, 0.42, 0.72];
  const front = z0 + d / 2;
  // Trois toits en A soudés l'un à l'autre : un seul pli de béton, la neige dans les creux.
  const folded: Spot = (u, v) => { const k = clamp(u, 0, 1) * 6; const up = 1 - Math.abs((k % 2) - 1); return [lerp(-w / 2 - 0.05, w / 2 + 0.05, clamp(u, 0, 1)), lerp(low, high, up) + (1 - v) * 0.05 * up, lerp(front + 0.17 + up * 0.05, z0 - d / 2 - 0.05, v)]; };
  return {
    seed: 7035,
    base: (b) => {
      deck(b, YARD, 0.84, [[-0.5, -0.16, 0.09], [0.52, -0.14, 0.08], [0.0, -0.53, 0.09]]);
      crag(b, -0.38, -0.38, 0.2, 0.62, { steps: 3, slim: 0.45 });
      crag(b, 0.36, -0.4, 0.18, 0.44, { steps: 2, slim: 0.4 });
      b.use(CONCRETE, { vary: 0.008, snow: 0.6 }).move(0, 0, z0 + 0.04, () => loft(b, oblong(w + 0.08, d + 0.14, 0.03, 2), [[0, -0.2], [0, floor - 0.008], [-0.008, floor]]));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        walls(b, w, d, (len, side) => {
          flagstones(b, len + 0.012, floor - 0.01, side === 2 ? 0.3 : low, 0, 0.13);
          if (side !== 2) return;
          b.use(SEA, { glow: 1, vary: 0.03, snow: 0 }).face(box(len, low - 0.3, 0, 0.3).map(([x, y]): Vec3 => [x, y, 0]));
          b.use(SHELLAC, { vary: 0, snow: 0.3 });
          for (let k = 0; k <= 6; k++) bar(b, [(k / 6 - 0.5) * len, 0.3, 0.002], [(k / 6 - 0.5) * len, low, 0.002], 0.014, 0.016);
        }, [1, 2, 3]);
        inner(b, w - 0.02, d, floor, low, '#c9b9a2');
        // Les pignons du fond, en verre éclairé.
        for (const [q, z] of [[0, -d / 2 + 0.01], [1, -d / 2 - 0.002]] as const) b.move(0, 0, z, () => b.turn(q * Math.PI, () => { for (const k of [-1, 0, 1]) { const x = (k * (w + 0.1)) / 3; b.use(k ? SEA : LAMP, { glow: k ? 1 : 2, vary: 0, snow: 0 }).face([[x - 0.15, low, 0], [x + 0.15, low, 0], [x, high - 0.01, 0]]); } }));
      });
      for (const x of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[(x * (w + 0.1)) / 6, floor, front + 0.08], [((x * (w + 0.1)) / 6) * 1.08, low + 0.01, front + 0.12]], [0.012, 0.018], 6);
    },
    roof: (b) => {
      shell(b, folded, 6, 6, 0.028, (i, j) => (j < 2 ? ((i + (j ? 1 : 0)) % 2 ? cream(b, 0) : team(b, 0)) : b.use(CONCRETE, { vary: 0.01, snow: 1 })), () => b.use(TEAK, { vary: 0.03, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.8 }));
      // La neige tassée au fond des plis, et celle qui coiffe les faîtes.
      for (const k of [1, 2]) {
        const x = lerp(-w / 2 - 0.05, w / 2 + 0.05, k / 3);
        const at = (q: number, f: number): Vec3 => [x + q * 0.075, low + 0.11 - (q ? 0 : 0.014), lerp(front - 0.02, z0 - d / 2 - 0.04, f)];
        b.use(SNOW, { vary: 0.008, snow: 1 });
        for (let q = 0; q < 3; q++) b.face([at(-1, q / 3), at(0, q / 3), at(0, (q + 1) / 3), at(-1, (q + 1) / 3)]).face([at(0, q / 3), at(1, q / 3), at(1, (q + 1) / 3), at(0, (q + 1) / 3)]);
        b.use(mix(SNOW, '#b7cfe0', 0.3), { vary: 0, snow: 1 }).face([[x, low + 0.02, front], at(1, 0), at(0, 0), at(-1, 0)]);
      }
      for (const k of [0, 1, 2]) for (const s of [-1, 1]) snowlay(b, (p, v) => folded((k * 2 + 1 + s * 0.42 + (p - 0.5) * 0.78) / 6, v), 0, 1, 0.42 + (k % 2) * 0.1, 0.99, 0.026, 5);
      parasol(b, 0.33, 0.035, 0.34, 0.17, 0.33);
    },
    trade: (b) => {
      // La télécabine de service descend les caisses au milieu de la cour.
      const [from, far]: Vec3[] = [[-0.52, 1.165, 0.06], [0.4, 0.92, -0.42]];
      tripod(b, from[0], 1.12, from[2]);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).move(from[0], 1.12, from[2], () => b.box(0.07, 0.035, 0.16, { bevel: 0.008 }));
      b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[far[0], 0.2, far[2]], far], [0.018, 0.012], 6);
      sheave(b, from);
      sheave(b, far);
      const rope = (s: number, f: number): Vec3 => { const p = along(from, far, f); return [p[0] + s * 0.035, p[1] - f * (1 - f) * 0.12, p[2] + s * 0.068]; };
      b.use('#4c5358', { glow: 1, vary: 0, snow: 0.1 });
      for (const s of [-1, 1]) b.tube(Array.from({ length: 5 }, (_, k) => rope(s, k / 4)), 0.006, 3);
      b.move(...rope(1, 0.2), () => b.turn(0.5, () => gondola(b, 0.95)));
      // Les rayons ; dehors, la dameuse, le bois, les fûts, la pierre.
      const goods = [MUSTARD, '#ec8a6b', MINT, SHELLAC];
      b.use(SHELLAC, { vary: 0, snow: 0.1 }).move(0, 0.2, z0 - 0.08, () => b.box(0.78, 0.014, 0.13, { bevel: 0 }));
      for (let k = 0; k < 12; k++) if (k % 5 !== 3) crate(b, -0.31 + (k % 6) * 0.124, k < 6 ? floor : 0.214, z0 - 0.08, 0.095, 0.08 + b.random() * 0.03, 0.095, { wood: goods[(k * 3) % 4], frame: k % 2 ? TEAK : SHELLAC });
      ripening(b, 0.25, floor, z0 + 0.1, 0.26, 2, { board: SHELLAC, gap: 0.1, r: 0.04 });
      b.move(-0.03, 0.044, 0.24, () => b.turn(0.35, () => groomer(b)));
      trunks(b, -0.45, 0.04, 0.17, { r: 0.032, len: 0.22, bark: ['#b0753f', '#c08650'], cut: '#efcf9c' });
      for (const [x, z, c] of [[0.24, 0.28, MINT], [0.42, 0.24, ''], [0.4, 0.38, MUSTARD]] as const) b.move(x, 0.042, z, () => void b.use(c || WHITE, { tint: c ? 0 : 1, vary: 0.01, snow: 0.6 }).lathe([[0.046, 0], [0.046, 0.045], [0.05, 0.048], [0.046, 0.052], [0.046, 0.1], [0.024, 0.13], [0.03, 0.15], [0, 0.152]], 10));
      squared(b, 0.2, 0.042, 0.47, -0.25, FLAG, 6, 0.72);
    },
    decor: (b) => { skis(b, 0.52, 0.06, -0.5, 0.03); },
  };
})();

/** Une caisse ronde : un tambour clair, son cercle, son couvercle de céramique. */
function drumlet(b: Builder, x: number, y: number, z: number, s = 1, own = false): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#d9a96b', { vary: 0.03, snow: 0.3 }).lathe([[0.05, 0], [0.054, 0.078]], 10);
    b.use(own ? WHITE : DEEP, { tint: own ? 1 : 0, vary: 0, snow: 0.6 }).lathe([[0.053, 0.024], [0.0545, 0.05]], 10);
    ceramic(b);
    b.lathe([[0.059, 0.074], [0.059, 0.09], [0, 0.1]], 10);
  }));
}

const store6: Partial<Craft> = (() => {
  // Trois alvéoles prises dans la même roche, la plus haute au milieu.
  const cells: ReadonlyArray<readonly [number, number, number, number, number]> = [[-0.27, 0.24, -0.09, 0.19, -0.22], [0.25, 0.23, -0.1, 0.185, 0.24], [-0.01, 0.56, -0.19, 0.19, 0]];
  const skin = (r: number): Spot => (u, v) => { const f = lerp(1.0, Math.PI, clamp(v, 0, 1)); const q = r * Math.sin(f); return [Math.sin(u * TAU) * q, Math.cos(u * TAU) * q, r * 1.2 * Math.cos(f)]; };
  const inCell = (b: Builder, k: number, draw: (r: number) => void): void => { const [x, y, z, r, yaw] = cells[k]; b.move(x, y, z, () => b.turn(yaw, () => b.pitch(-0.2, () => draw(r)))); };
  return {
    seed: 7036,
    base: (b) => {
      perch(b, YARD, [[-0.5, 0.05, 0.07]]);
      crag(b, -0.3, -0.27, 0.29, 0.56, { steps: 3, slim: 0.35, green: 0, sides: 8 });
      crag(b, 0.29, -0.28, 0.29, 0.5, { steps: 3, slim: 0.35, green: 0, sides: 8 });
      crag(b, -0.01, -0.33, 0.29, 0.88, { steps: 4, slim: 0.45, green: 0, sides: 8 });
      crag(b, 0, -0.13, 0.24, 0.3, { steps: 2, slim: 0.3, green: 0 });
    },
    walls: (b) => {
      for (let k = 0; k < 3; k++) inCell(b, k, (r) => {
        shell(b, skin(r), 16, 5, 0.018, (i, j) => (j > 0 ? ceramic(b) : i % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#e9d9bd', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
        b.pitch(0.2, () => { b.use('#d3e4ea', { vary: 0.02, snow: 0.2 }).move(0, -r * 0.42, 0.01, () => b.lathe([[r * 0.86, -0.012], [r * 0.86, 0.002], [0, 0.003]], 14)); });
      });
    },
    roof: (b) => {
      geode(b, -0.01, 0.78, -0.23, 0.22, 5);
      geode(b, 0.13, 0.4, -0.1, 0.2, 4, [0.15, 0.4]);
      geode(b, -0.14, 0.4, -0.08, 0.17, 4, [-0.1, 0.5]);
      porch(b, 0.31, 0.38, [0.42, 0.08], [0.35, 0.37], 7, (x, z) => { b.use('#d3e4ea', { vary: 0, snow: 0.3 }).tube([[x, 0, z - 0.03], [x, 0.22, z - 0.01], [x, 0.37, z + 0.01]], [0.013, 0.01, 0.008], 5); });
    },
    trade: (b) => {
      for (const [k, x, z, s, own] of [[0, -0.065, 0.03, 0.95, 0], [0, 0.055, 0.045, 1, 1], [0, 0.0, -0.07, 1.05, 0], [1, -0.055, 0.045, 1, 0], [1, 0.065, 0.03, 0.95, 1], [1, 0.0, -0.07, 1.05, 0], [2, -0.055, 0.04, 1, 1], [2, 0.06, 0.04, 0.95, 0], [2, 0.0, -0.07, 1.05, 0]] as const) { const [px, py, pz, r, yaw] = cells[k]; b.move(px, py - r * 0.42 + 0.003, pz, () => b.turn(yaw, () => drumlet(b, x, 0, z, s, !!own))); }
      // Le traîneau sans patins : un plateau que trois cristaux tiennent en l'air.
      b.move(-0.02, 0.17, 0.27, () => b.turn(0.25, () => {
        ceramic(b);
        loft(b, oblong(0.3, 0.17, 0.05, 2), [[-0.03, -0.02], [0, 0], [0.004, 0.018], [-0.01, 0.024]]);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        loft(b, oblong(0.3, 0.17, 0.05, 2), [[0.003, 0.002], [0.007, 0.01], [0.004, 0.016]], false);
        for (const [x, z] of [[-0.09, 0], [0.09, 0.03], [0.05, -0.04]]) crystal(b, [x, -0.02, z], [0, -1, 0], 0.022, 0.085, ICE, 3);
        drumlet(b, -0.075, 0.024, 0, 1.05, true);
        drumlet(b, 0.05, 0.024, 0.02, 1.1);
        cheese(b, 0.05, 0.13, 0.02, 0.048, '#f4dc93');
      }));
      trunks(b, -0.46, 0.055, 0.14, { r: 0.033, len: 0.21, bark: ['#c08a55', '#cf9a5f'], cut: '#f3dcb2' });
      ceramic(b);
      for (const z of [0.17, 0.31]) b.tube([[-0.535, 0.115, z], [-0.497, 0.05, z], [-0.355, 0.036, z], [-0.213, 0.05, z], [-0.175, 0.115, z]], [0.004, 0.013, 0.013, 0.013, 0.004], 5);
      drumlet(b, 0.25, 0.032, 0.2, 1.2);
      drumlet(b, 0.39, 0.032, 0.21, 1.15, true);
      drumlet(b, 0.25, 0.15, 0.2, 1, true);
      b.move(0.3, 0.03, 0.43, () => {
        ceramic(b);
        b.lathe([[0.08, 0], [0.12, 0.045], [0.126, 0.062], [0.112, 0.062], [0.095, 0.04], [0, 0.036]], 14);
        for (let k = 0; k < 9; k++) { const f = Math.sqrt((k + 0.5) / 9); rock(b, Math.sin(k * 2.4) * f * 0.08, 0.072 + (1 - f) * 0.06, Math.cos(k * 2.4) * f * 0.08, 0.046, CLIFF[k % 3]); }
      });
    },
    decor: (b) => { geode(b, -0.13, 0.03, 0.48, 0.13, 4); windscreen(b, 0.73, 0.5, 0.03, 0.42, 0.07); },
  };
})();

// ================================================================ le champ

/** L'alpage : les chèvres au milieu, une sente à mi-rayon où marchent trois personnes, les gradins derrière. */
const ALP: Reach = (a) => 0.745 + 0.025 * Math.sin(a * 2 + 0.7) + 0.015 * Math.sin(a * 3 + 2.2);
const MEAD = '#8fae52';
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
const meadow = (b: Builder, path: string, o: Bed = {}, green = MEAD): void => bed(b, ALP, { rim: 0, tufts: 9, ...o, rings: [[0, 0.37, mix(green, '#dfe39a', 0.15)], [0.37, 0.67, path], [0.67, 0.99, green]] });
/** Une rosette de feuilles : `rise` les dresse. */
function rosette(b: Builder, [x, y, z]: Vec3, n: number, long: number, wide: number, rise: number, tones: readonly string[]): void {
  const spin = b.random() * TAU;
  for (let k = 0; k < n; k++) { const a = spin + (k / n) * TAU; b.use(tones[k % tones.length], { sway: 0.02, vary: 0.09, snow: 0.8 }).blade([x, y, z], [Math.cos(a), rise, Math.sin(a)], long * (0.9 + b.random() * 0.25), wide, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.95, 0.02, 0.02); }
}
type Sow = (p: Vec3, k: number) => void;
/** Le chou des montagnes, bleuté, autour d'un cœur clair. */
const kale = (b: Builder, tones: readonly string[] = ['#6f9f7c', '#8db993'], heart = '#c9e0a8'): Sow => (p) => { rosette(b, p, 5, 0.07, 0.066, 0.7, tones); b.use(heart, { vary: 0.05, snow: 0.8 }).move(p[0], p[1] + 0.024, p[2], () => b.ball(0.03, 0.028, 0.03, { detail: 0 })); };
/** Une plante à fleurs : lin bleu, gentiane, edelweiss selon la couleur. */
const herb = (b: Builder, petals: readonly string[], leaves: readonly string[] = ['#7da05a', '#94b56a'], glow: 0 | 1 = 0): Sow => (p, k) => {
  rosette(b, p, 4, 0.075, 0.034, 1.6, leaves);
  for (let q = 0; q < 3; q++) { const a = k * 1.9 + q * 2.1; b.use(petals[(k + q) % petals.length], { vary: 0.04, snow: 0.5, glow, sway: 0.03 }).move(p[0] + Math.sin(a) * 0.028, p[1] + 0.068 + q * 0.012, p[2] + Math.cos(a) * 0.028, () => b.ball(0.017, 0.012, 0.017, { detail: 0 })); }
};
interface Tier { r: number; u0?: number; u1?: number; y0?: number; y1: number; rows?: number; width?: number; deep?: number; colors?: readonly string[]; wild?: number; soil?: string; lip?: readonly string[]; plain?: string }
/** Un gradin en croissant, au fond de l'alpage : son mur vers le milieu, sa terre, et ce qu'on y plante (rayon, combien, quoi). */
function tier(b: Builder, o: Tier, sown: ReadonlyArray<readonly [number, number, Sow]> = []): void {
  const { r, u0 = 0.3, u1 = 0.7, y0 = 0, y1, rows = 2, width = 0.11, deep = 0.018, colors = STONES, wild = 1, soil = '#7a5b3d', lip, plain } = o;
  const far = (f: number): number => ALP(lerp(u0, u1, f) * TAU) * 0.965;
  const near = (f: number): number => lerp(r, far(f) - 0.015, Math.abs(f * 2 - 1) ** 5);
  const at = (f: number, d: number, y: number): Vec3 => polar(lerp(u0, u1, f), d, y);
  const n = 14;
  if (plain) for (let k = 0; k < n; k++) { const [f, g] = [k / n, (k + 1) / n]; b.use(plain, { vary: 0.008, snow: 0.6 }).face([at(g, near(g), y0), at(f, near(f), y0), at(f, near(f), y1), at(g, near(g), y1)]).face([at(f, far(f), y0 - 0.05), at(g, far(g), y0 - 0.05), at(g, far(g), y1), at(f, far(f), y1)]); }
  else {
    courses(b, (u, v) => at(1 - u, near(1 - u) + v * 0.012, lerp(y0, y1, v)), { rows, width, deep, colors, wild, bend: n });
    courses(b, (u, v) => at(u, far(u) - v * 0.012, lerp(y0 - 0.02, y1, v)), { rows: Math.max(1, rows - 1), width: width * 1.7, deep, colors, wild, bend: n });
  }
  for (let k = 0; k < n; k++) { const [f, g] = [k / n, (k + 1) / n]; b.use(soil, { vary: 0.04, snow: 0.9 }).face([at(f, far(f), y1 - 0.004), at(g, far(g), y1 - 0.004), at(g, near(g), y1 - 0.004), at(f, near(f), y1 - 0.004)]); }
  if (lip) caps(b, (u) => at(lerp(0.96, 0.04, u), near(lerp(0.96, 0.04, u)) + 0.02, y1 - 0.004), { wide: 0.05, thick: 0.02, width: width * 1.2, colors: lip, wild });
  for (const [d, count, sow] of sown) for (let k = 0; k < count; k++) sow(at(lerp(0.12, 0.88, (k + 0.5) / count), d, y1 - 0.006), k);
}
/** Le rocher du milieu, plat au sommet, d'où la chèvre meneuse surveille tout le monde. Rend sa hauteur. */
function dais(b: Builder, colors: readonly string[], h = 0.17, r = 0.2): number {
  b.use(colors[0], { vary: 0.06, snow: 1 }).lathe([[r, -0.1], [r * 0.97, h * 0.4], [r * 0.86, h * 0.46]], 8, { smooth: false, rough: 0.1 });
  b.use(colors[1], { vary: 0.06, snow: 1 }).lathe([[r * 0.8, h * 0.4], [r * 0.74, h * 0.94], [r * 0.68, h], [0, h + 0.004]], 8, { smooth: false, rough: 0.1, spin: 0.5 });
  return h;
}
const FLOCK = [['#f6f1e6', '#8a5b3c'], ['#d9a873', '#f6efe0'], ['#6d5548', '#e8d9c2'], ['#fbf8f1', '#c9b8a2']] as const;
/** Une chèvre du troupeau, sur le pourtour (`u` en tours). */
const stray = (b: Builder, u: number, r: number, yaw: number, k: number, graze: number, y = 0.03, s = 0.78): void => { const p = polar(u, r, y); b.move(...p, () => b.turn(yaw, () => goat(b, FLOCK[k][0], FLOCK[k][1], { s, graze, bell: false }))); };
/** La meneuse, sa clochette et sa couverture aux couleurs du joueur. */
const leader = (b: Builder, y: number, s = 1.2): void => void b.move(0, y, -0.01, () => b.turn(0.35, () => goat(b, '#fbf8f1', '#c9b8a2', { s, quilt: true })));
/** Une boille à lait. */
const churn = (b: Builder, x: number, y: number, z: number, s = 1, color = '#c3c9cc', own = false): void => void b.move(x, y, z, () => b.size(s, s, s, () => {
  b.use(color, { glow: 1, vary: 0.02, snow: 0.3 }).lathe([[0.04, 0], [0.042, 0.075], [0.024, 0.1], [0.026, 0.12]], 9);
  b.use(own ? WHITE : color, { tint: own ? 1 : 0, glow: own ? 0 : 1, vary: 0, snow: 0.3 }).lathe([[0.032, 0.118], [0.032, 0.13], [0.012, 0.136], [0, 0.137]], 9);
}));

const field2: Partial<Craft> = {
  seed: 7022,
  base: (b) => {
    meadow(b, '#b9a988', { width: 0.17, deep: 0.026, drifts: [[-0.33, -0.62, 0.08]] });
    crag(b, 0.05, -0.62, 0.15, 0.42, { steps: 3 });
    crag(b, 0.27, -0.58, 0.13, 0.32, { steps: 2 });
  },
  walls: (b) => {
    // Deux gradins de pierre sèche : le chou en bas, le lin en haut, l'eau qui descend de l'un à l'autre.
    tier(b, { r: 0.52, u0: 0.28, u1: 0.74, y1: 0.12, rows: 2, width: 0.1 }, [[0.575, 13, kale(b)]]);
    tier(b, { r: 0.635, u0: 0.33, u1: 0.69, y0: 0.1, y1: 0.22, rows: 2, width: 0.1 }, [[0.69, 12, herb(b, ['#7ea7e6', '#9fc0f2'])]]);
    // Le muret du devant, pour que les chevreaux restent.
    for (const [u0, u1] of [[0.045, 0.2], [0.82, 0.955]]) {
      courses(b, (u, v) => polar(lerp(u0, u1, u), 0.695 - v * 0.012, lerp(0, 0.085, v)), { rows: 2, width: 0.085, deep: 0.018, bend: 5 });
      courses(b, (u, v) => polar(lerp(u1, u0, u), 0.635 + v * 0.012, lerp(0, 0.085, v)), { rows: 2, width: 0.085, deep: 0.018, bend: 5 });
      caps(b, (u) => polar(lerp(u0, u1, u), 0.665, 0.082), { wide: 0.09, thick: 0.024, width: 0.1 });
    }
  },
  roof: (b) => {
    // La bergerie en encorbellement : une ruche de pierre sèche, sans une poutre.
    b.move(...polar(0.775, 0.6, 0.02), () => b.turn(0.75, () => {
      const hive = cupola(0.165, 0.3, 0);
      courses(b, (u, v) => hive(u, v * 0.86), { rows: 5, width: 0.09, deep: 0.022, wild: 0.9 });
      b.use(LAUZE[2], { vary: 0.03, snow: 1 }).move(0, 0.285, 0, () => b.lathe([[0.07, 0], [0.068, 0.022], [0, 0.028]], 7, { smooth: false, rough: 0.08 }));
      b.move(0, 0, 0.125, () => b.size(0.62, 0.62, 0.9, () => gate(b, 0.17, 0.22)));
      b.move(0, 0.3, 0, () => horns(b, 0.62, '#c98a3c', METAL, 6));
    }));
  },
  trade: (b) => {
    leader(b, dais(b, CLIFF));
    stray(b, 0.135, 0.575, -0.9, 0, 1);
    stray(b, 0.24, 0.63, -1.9, 1, 0);
  },
  decor: (b) => {
    // La source, sa rigole de bronze, le bassin où l'on boit.
    const run: Vec3[] = [[0.16, 0.26, -0.58], [0.2, 0.24, -0.5], [0.23, 0.15, -0.44]];
    b.use(GILT, METAL).tube(run, 0.02, 5);
    b.use('#6fc4dd', { glow: 1, vary: 0, snow: 0 }).tube(run.map(([x, y, z]): Vec3 => [x, y + 0.012, z]), 0.014, 5).tube([[0.23, 0.155, -0.44], [0.235, 0.12, -0.425], [0.236, 0.05, -0.42]], 0.011, 5);
    b.move(0.33, 0.02, -0.46, () => { b.use(STONES[0], { vary: 0.04, snow: 0.5 }).lathe([[0.085, 0], [0.095, 0.055], [0.075, 0.058], [0.07, 0.04]], 8, { smooth: false }); b.use('#6fc4dd', { glow: 1, vary: 0, snow: 0 }).lathe([[0.074, 0.045], [0, 0.046]], 8); });
    jar(b, -0.36, 0.55, 0.85, undefined, 0.03);
    for (const [x, z] of [[-0.05, 0.665], [0.03, 0.66]]) cheese(b, x, 0.03, z, 0.045);
  },
};

const field3: Partial<Craft> = {
  seed: 7023,
  base: (b) => {
    meadow(b, '#b8a27c', { width: 0.15, wild: 0.6, drifts: [[0.05, -0.66, 0.08]] });
    crag(b, -0.02, -0.63, 0.13, 0.36, { steps: 2 });
  },
  walls: (b) => {
    tier(b, { r: 0.525, u0: 0.27, u1: 0.72, y1: 0.12, rows: 2, width: 0.11, wild: 0.6, lip: STONES }, [[0.58, 12, (p, k) => { if (k > 2 && k < 8) kale(b)(p, k); }]]);
    // La cave d'affinage : une voûte sous l'herbe, les meules alignées dans le noir.
    b.move(...polar(0.79, 0.59, 0), () => b.turn(0.8, () => {
      const d = 0.2;
      // La butte s'évase au pied et retombe vers la pente : de la terre rapportée, pas une caisse.
      const hump: Spot = (u, v) => { const a = (1 - u) * Math.PI; const up = Math.max(0, Math.sin(a)); const fall = Math.cos(v * 1.25); return [Math.cos(a) * (0.182 + 0.05 * (1 - up)) * lerp(1, 0.8, v * v), up ** 0.9 * 0.285 * fall, lerp(d / 2 - 0.01, -d / 2 - 0.02, v)]; };
      for (let j = 0; j < 3; j++) for (let k = 0; k < 9; k++) b.use(k < 1 || k > 7 ? STONES[(j + k) % 5] : ['#8c9f5c', '#7f9455', '#98a767'][(k + j) % 3], { vary: 0.06, snow: 1 }).face([hump(k / 9, j / 3), hump(k / 9, (j + 1) / 3), hump((k + 1) / 9, (j + 1) / 3), hump((k + 1) / 9, j / 3)].reverse());
      b.use('#7f9455', { vary: 0, snow: 1 }).face(Array.from({ length: 10 }, (_, k) => hump(k / 9, 1)));
      rock(b, -0.09, 0.2, -0.05, 0.04, STONES[1]);
      rock(b, 0.13, 0.15, -0.02, 0.032, STONES[3]);
      b.use(STONES[1], { vary: 0.02, snow: 0.3 }).move(0, 0, d / 2 - 0.02, () => plate(b, arch(0.39, 0.285, 9), 0.03));
      b.move(0, 0, d / 2 + 0.012, () => vaulted(b, 0, 0, 0.115, 0.07, 0, { n: 9, w: 0.042, deep: 0.045, colors: STONES, inside: '#4a3526' }));
      ripening(b, 0, 0.035, d / 2 + 0.03, 0.19, 2, { r: 0.034, gap: 0.075 });
      for (let k = 0; k < 5; k++) grass(b, [(k - 2) * 0.06, 0.25 - Math.abs(k - 2) * 0.02, 0], 0.9);
    }));
    // Le chalet d'alpage, sur le gradin : pierre dessous, mélèze dessus.
    b.move(...polar(0.4, 0.59, 0.1), () => b.turn(-0.45, () => {
      fort(b, 0.3, 0.19, 0, 0.12, 0.004, { rows: 2, width: 0.09, wild: 0.7, deep: 0.014 });
      planks(b, 0.3, 0.19, 0.12, 0.29, 3, { over: 0.025 });
      for (const s of [1, 3]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, 0.15, () => { b.use(LARCH[1], { vary: 0.03, snow: 0.1 }); plate(b, [[-0.095, 0.29], [0.095, 0.29], [0, 0.44]], 0.006); }));
      b.move(-0.06, 0, 0.1, () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }); plate(b, box(0.09, 0.2), 0.012); b.use(LARCH[2], { vary: 0, snow: 0.2 }); for (const s of [-1, 1]) timber(b, s * 0.05, 0, s * 0.05, 0.21, 0.014, 0.018); timber(b, -0.056, 0.205, 0.056, 0.205, 0.014, 0.018); });
      b.move(0.075, 0.16, 0.108, () => sash(b, 0.065, 0.075, { frame: LARCH[2], lit: true, bars: [1, 1], edge: 0.012 }));
    }));
  },
  roof: (b) => {
    b.move(...polar(0.4, 0.59, 0.1), () => b.turn(-0.45, () => {
      const roof = chaletRoof(b, 0.42, 0.34, 0.25, 0.46, { rows: 3, width: 0.1, stones: 0, dye: (row, k) => (row === 1 ? (k % 2 ? 2 : 1) : 0) });
      for (const s of roof) for (const u of [0.2, 0.75]) { const p = over(s, u, 0.22, 0.05); rock(b, p[0], p[1], p[2], 0.026, STONES[0]); }
      b.move(0.09, 0, -0.03, () => { fort(b, 0.07, 0.08, 0.36, 0.66, 0.004, { rows: 4, width: 0.06, deep: 0.01, wild: 0.5 }); b.use(LAUZE[2], { vary: 0.03, snow: 1 }).move(0, 0.675, 0, () => b.box(0.12, 0.018, 0.13, { bevel: 0 })); b.use(STONES[2], { snow: 0.2 }).move(0, 0.65, 0, () => b.box(0.05, 0.03, 0.05, { bevel: 0 })); rock(b, 0, 0.7, 0, 0.022, STONES[0]); });
    }));
  },
  trade: (b) => {
    leader(b, dais(b, CLIFF));
    stray(b, 0.13, 0.58, -0.9, 1, 1);
    stray(b, 0.235, 0.62, -2.2, 2, 0);
    // La clôture de mélèze.
    for (const [u0, u1, n] of [[0.04, 0.215, 4], [0.86, 0.965, 3]]) for (let k = 0; k <= n; k++) {
      const p = polar(lerp(u0, u1, k / n), 0.675, 0);
      pole(b, p, [p[0], 0.17, p[2]], 0.014, LARCH_DARK, { around: 5 });
      if (k < n) { const q = polar(lerp(u0, u1, (k + 1) / n), 0.675, 0); for (const y of [0.075, 0.13]) b.use(LARCH[k % 3], { vary: 0.05, snow: 0.6 }).tube([[p[0], y, p[2]], [q[0], y + 0.012, q[2]]], 0.01, 4); }
    }
  },
  decor: (b) => {
    // La baratte, une meule de foin sur sa perche.
    b.move(-0.41, 0.03, 0.44, () => { b.use(LARCH[0], { vary: 0.04, snow: 0.3 }).lathe([[0.055, 0], [0.042, 0.14], [0, 0.142]], 9); b.use('#6b7075', { vary: 0, snow: 0.2 }).lathe([[0.0535, 0.03], [0.0515, 0.045]], 9).lathe([[0.0465, 0.1], [0.045, 0.115]], 9); b.use(LARCH_DARK, { snow: 0.2 }).tube([[0, 0.14, 0], [0.01, 0.27, 0]], 0.008, 4); });
    b.move(...polar(0.61, 0.62, 0.11), () => { b.use('#cdb65a', { vary: 0.08, snow: 0.9 }).lathe([[0.075, 0], [0.085, 0.07], [0.05, 0.17], [0, 0.23]], 9, { smooth: false, rough: 0.07 }); b.use(LARCH_DARK, { snow: 0.3 }).tube([[0, 0.2, 0], [0, 0.29, 0]], 0.008, 4); });
    for (const [x, z] of [[-0.12, 0.655], [-0.03, 0.67]]) cheese(b, x, 0.03, z, 0.046);
  },
};

const field4: Partial<Craft> = (() => {
  const rail = (f: number): Vec3 => polar(lerp(0.66, 0.345, f), 0.585, lerp(0.125, 0.165, f));
  const dairy = (b: Builder, draw: () => void): void => void b.move(...polar(0.79, 0.6, 0), () => b.turn(0.75, draw));
  return {
    seed: 7024,
    base: (b) => {
      meadow(b, '#b3afa3', { ...DRESS, drifts: [[0.42, -0.5, 0.07]] });
      crag(b, 0.28, -0.62, 0.1, 0.36, { steps: 2 });
    },
    walls: (b) => {
      tier(b, { r: 0.52, u0: 0.28, u1: 0.72, y1: 0.12, rows: 2, width: 0.11, wild: 0.12, colors: GRANITE, lip: [PALE, '#dcdcd6'], soil: '#a9abab' });
      tier(b, { r: 0.648, u0: 0.4, u1: 0.68, y0: 0.1, y1: 0.24, rows: 2, width: 0.11, wild: 0.12, colors: GRANITE, lip: [PALE, '#dcdcd6'] }, [[0.695, 10, kale(b)]]);
      // La laiterie : du granit, une cheminée, la voûte éclairée.
      dairy(b, () => {
        granite(b, 0.3, 0.2, -0.05, 0.27, { share: 0.4, h: 0.055, foot: 0.012 });
        for (const s of [-1, 1]) b.move(s * 0.143, 0, 0, () => b.turn(Math.PI / 2, () => redents(b, 0.22, 0.27, 0.5, 0.04, 4)));
        b.move(-0.07, 0, 0.104, () => vaulted(b, 0, 0.01, 0.05, 0.1, 0, { n: 7, w: 0.024, deep: 0.03, colors: [PALE, ...GRANITE], inside: LAMP, glow: 2 }));
        b.move(0.075, 0.1, 0.106, () => sash(b, 0.06, 0.1, { frame: PALE, lit: true, bars: [1, 1], edge: 0.012, round: true }));
      });
    },
    roof: (b) => dairy(b, () => {
      for (const s of slopes(0.26, 0.27, 0.255, 0.45, 0.01)) slated(b, s, 5, 0.052, 3);
      b.move(0.08, 0, -0.03, () => { granite(b, 0.07, 0.07, 0.35, 0.62, { share: 0, foot: 0, chain: false }); b.use(PALE, { vary: 0, snow: 0.9 }).move(0, 0.615, 0, () => b.box(0.095, 0.02, 0.095, { bevel: 0 })); b.use('#c06f4b', { snow: 0.3 }).move(0, 0.632, 0, () => b.lathe([[0.024, 0], [0.018, 0.05], [0.012, 0.05], [0.012, 0.02]], 7)); });
    }),
    trade: (b) => {
      leader(b, dais(b, GRANITE, 0.16));
      stray(b, 0.12, 0.58, -0.9, 2, 1);
      stray(b, 0.2, 0.6, -2.4, 0, 0);
      // Le petit train à crémaillère : le lait descend, le sel remonte.
      track(b, rail, 13, 0.03, 9);
      for (const [f, own] of [[0.52, 1], [0.7, 0]] as const) {
        const [p, q] = [rail(f - 0.02), rail(f + 0.02)];
        b.move(...rail(f), () => b.move(0, 0.024, 0, () => b.turn(Math.atan2(-(q[2] - p[2]), q[0] - p[0]), () => {
          wheels(b, 0.045, 0.032, 0.018);
          if (own) {
            b.use(IRON, { vary: 0.02, snow: 0.3 }).move(-0.012, 0.03, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.03], [0.034, -0.028], [0.034, 0.058], [0, 0.062]], 9)));
            b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0.045, 0.02, 0, () => b.box(0.062, 0.1, 0.08, { bevel: 0 }));
            b.use(SLATES[0], { snow: 1 }).move(0.045, 0.12, 0, () => b.box(0.085, 0.014, 0.1, { bevel: 0 }));
            b.use(COPPER, { glow: 1, vary: 0, snow: 0.2 }).move(-0.045, 0.055, 0, () => b.lathe([[0.012, 0], [0.011, 0.05], [0.018, 0.065], [0.018, 0.075], [0, 0.076]], 7));
          } else {
            b.use(COPPER, { vary: 0.02, snow: 0.3 }).move(0, 0.024, 0, () => b.box(0.15, 0.02, 0.08, { bevel: 0 }));
            for (const x of [-0.045, 0, 0.045]) churn(b, x, 0.044, 0, 0.62, '#c9cfd1');
          }
        })));
      }
    },
    decor: (b) => {
      // La cuve de cuivre sur son foyer, les boilles alignées au bord du chemin.
      b.move(-0.44, 0.03, 0.4, () => {
        b.use(GRANITE[1], { vary: 0.03, snow: 0.3 }).lathe([[0.09, -0.05], [0.088, 0.05], [0.07, 0.055]], 9, { smooth: false });
        b.use(COPPER, { glow: 1, vary: 0.02, snow: 0.3 }).lathe([[0.05, 0.03], [0.082, 0.07], [0.09, 0.13], [0.098, 0.135], [0.094, 0.147], [0.08, 0.14]], 12);
        b.use('#fbf6e8', { vary: 0, snow: 0 }).lathe([[0.084, 0.132], [0, 0.133]], 12);
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face(arch(0.05, 0.04, 5, 0, 0).map(([x, y]): Vec3 => [x, y, 0.09]));
      });
      for (let k = 0; k < 4; k++) { const p = polar(0.945 + k * 0.026, 0.665, 0.03); churn(b, p[0], p[1], p[2], 0.95, '#c9cfd1', k % 2 === 1); }
      railing(b, [0.07, 0.12, 0.17, 0.22, 0.265].map((u) => polar(u, 0.7, 0.03)), 0.1, 0.06);
      for (const [x, z] of [[-0.24, 0.63], [-0.31, 0.6]]) cheese(b, x, 0.03, z, 0.044);
    },
  };
})();

const field5: Partial<Craft> = {
  seed: 7025,
  base: (b) => {
    meadow(b, CONCRETE, { width: 0.16, wild: 0.35, deep: 0.014, colors: FLAG, drifts: [[0.55, -0.36, 0.09]] }, '#97b85a');
    crag(b, 0.6, 0.1, 0.12, 0.2, { steps: 2, slim: 0.4 });
  },
  walls: (b) => {
    // Deux jardinières de béton, l'une au-dessus de l'autre.
    tier(b, { r: 0.52, u0: 0.27, u1: 0.73, y1: 0.09, plain: CONCRETE, soil: '#6f553d' }, [[0.56, 15, kale(b, ['#5f9f7a', '#86c096'])]]);
    tier(b, { r: 0.605, u0: 0.31, u1: 0.7, y0: 0.07, y1: 0.18, plain: CONCRETE, soil: '#6f553d' }, [[0.645, 14, herb(b, ['#ff8f7a', '#ffc46b'])]]);
    // Un muret de pierre plate et son banc.
    courses(b, (u, v) => polar(lerp(0.055, 0.19, u), 0.7, lerp(0, 0.09, v)), { rows: 3, width: 0.1, deep: 0.012, colors: FLAG, wild: 0.5, bend: 4 });
    courses(b, (u, v) => polar(lerp(0.19, 0.055, u), 0.65, lerp(0, 0.09, v)), { rows: 3, width: 0.1, deep: 0.012, colors: FLAG, wild: 0.5, bend: 4 });
    for (let k = 0; k < 6; k++) { const [u, v] = [lerp(0.05, 0.195, k / 6), lerp(0.05, 0.195, (k + 1) / 6)]; b.use(k % 2 ? TEAK : '#c08a52', { vary: 0.04, snow: 0.7 }).face([polar(u, 0.715, 0.1), polar(v, 0.715, 0.1), polar(v, 0.635, 0.1), polar(u, 0.635, 0.1)]).face([polar(u, 0.715, 0.085), polar(v, 0.715, 0.085), polar(v, 0.715, 0.1), polar(u, 0.715, 0.1)]); }
  },
  roof: (b) => {
    // Le pâturage sous verre : une vague de verre portée par des côtes blanches, ouverte vers le soleil.
    const n = 10;
    const wave: Spot = (u, v) => { const a = v * 2.0; return polar(lerp(0.315, 0.685, u), 0.722 - (1 - Math.cos(a)) * 0.125, 0.06 + Math.sin(a) * 0.37 + v * 0.05); };
    shell(b, wave, n, 5, 0.01, (i, j) => (j === 4 ? (i % 2 ? cream(b, 0) : team(b, 0)) : b.use((i * 2 + j) % 5 ? '#a9dbe2' : '#d5f0f0', { glow: 1, vary: 0.02, snow: 0.5 })), () => b.use('#c4e8ea', { glow: 1, vary: 0.02, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.6 }));
    for (let k = 0; k <= n; k += 2) b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube(Array.from({ length: 6 }, (_, q) => wave(k / n, q / 5)), 0.011, 4);
  },
  trade: (b) => {
    // Le galet en porte-à-faux de la meneuse.
    b.use(FLAG[1], { vary: 0.05, snow: 0.5 }).lathe([[0.13, -0.1], [0.125, 0.12]], 9, { smooth: false, rough: 0.05 });
    b.use(CONCRETE, { vary: 0.005, snow: 0.9 }).lathe([[0.1, 0.115], [0.2, 0.125], [0.215, 0.145], [0.2, 0.162], [0, 0.166]], 18);
    leader(b, 0.165);
    stray(b, 0.225, 0.59, -2.1, 1, 0);
    stray(b, 0.885, 0.6, 1.1, 0, 1);
    // Le lait part par les airs.
    const feet: Vec3[] = [[-0.6, 0.84, -0.18], [0.6, 0.92, -0.24]];
    for (const p of feet) { tripod(b, p[0], p[1], p[2], 0.015); sheave(b, [p[0], p[1] + 0.01, p[2]], 0.075); }
    const rope = (s: number, f: number): Vec3 => { const p = along(feet[0], feet[1], f); return [p[0], p[1] + 0.01 - f * (1 - f) * 0.22, p[2] - f * (1 - f) * 0.7 + s * 0.066]; };
    b.use('#4c5358', { glow: 1, vary: 0, snow: 0.1 });
    for (const s of [-1, 1]) b.tube(Array.from({ length: 8 }, (_, k) => rope(s, k / 7)), 0.006, 3);
    for (const f of [0.18, 0.84]) b.move(...rope(1, f), () => {
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[0, 0, 0], [0, -0.09, 0]], 0.006, 4);
      for (const q of [-1, 1]) b.tube([[0, -0.09, 0], [q * 0.06, -0.2, 0]], 0.005, 3);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, -0.215, 0, () => b.box(0.15, 0.022, 0.085, { bevel: 0.004 }));
      for (const x of [-0.04, 0.035]) churn(b, x, -0.193, 0, 0.75, '#dfe5e6');
    });
  },
  decor: (b) => {
    for (const [u, c] of [[0.96, MINT], [0.99, ''], [0.02, MUSTARD]] as const) { const p = polar(u, 0.655, 0.03); churn(b, p[0], p[1], p[2], 0.95, c || '#eef2f2', !c); }
    b.move(...polar(0.82, 0.66, 0.03), () => { b.use(CHROME, { glow: 1, snow: 0.2 }).tube([[0, 0, 0], [0, 0.3, 0]], 0.007, 4); b.move(0, 0.36, 0, () => starburst(b, 0.07, 9)); });
  },
};

const field6: Partial<Craft> = {
  seed: 7026,
  base: (b) => {
    bed(b, ALP, { width: 0.24, deep: 0.03, colors: CLIFF, rim: 0, tufts: 8, rings: [[0, 0.37, '#a9c46c'], [0.37, 0.67, '#e6e2d6'], [0.67, 0.99, '#9dbd62']] });
    crag(b, -0.05, -0.62, 0.15, 0.46, { steps: 3, green: 0 });
    crag(b, 0.33, -0.55, 0.12, 0.3, { steps: 2, green: 0 });
    for (const r of [0.292, 0.497]) b.use(CERAMIC, { vary: 0.01, snow: 0.9 }).move(0, 0.026, 0, () => b.lathe([[r + 0.012, 0], [r + 0.01, 0.012], [r - 0.01, 0.012], [r - 0.012, 0]], 28));
  },
  walls: (b) => {
    // Des vasques de céramique en croissant, et les herbes qui luisent la nuit.
    tier(b, { r: 0.525, u0: 0.27, u1: 0.72, y1: 0.1, plain: CERAMIC, soil: '#6c5a4c' }, [[0.57, 14, herb(b, ['#8fe6f0', '#c7b6ff'], ['#6fae8a', '#92cc9c'], 1)]]);
    tier(b, { r: 0.625, u0: 0.33, u1: 0.66, y0: 0.08, y1: 0.2, plain: CERAMIC, soil: '#6c5a4c' }, [[0.67, 11, kale(b, ['#6fb59a', '#9ad6b4'], '#eaf6c8')]]);
  },
  roof: (b) => {
    // Les jardins suspendus : trois anneaux portés par la lumière du cristal, chacun son étage de verdure.
    for (const [y, r, dx, dz, tilt, n] of [[0.64, 0.255, 0.02, -0.03, 0.1, 13], [0.86, 0.19, -0.02, -0.03, -0.12, 9], [1.05, 0.125, 0.01, -0.03, 0.12, 6]] as const) b.move(dx, y, dz, () => b.roll(tilt, () => b.pitch(tilt * 0.6, () => {
      b.use(CERAMIC, { vary: 0.005, snow: 0.6 }).lathe([[r - 0.045, 0.01], [r - 0.03, -0.028], [r + 0.03, -0.028], [r + 0.045, 0.012], [r + 0.036, 0.016]], 22);
      b.use('#6c5a4c', { vary: 0.03, snow: 0.8 }).lathe([[r + 0.037, 0.013], [r - 0.045, 0.01]], 22);
      for (let k = 0; k < 11; k++) { const q = (i: number): Vec3 => [Math.sin((i / 22) * TAU) * (r + 0.043), 0, Math.cos((i / 22) * TAU) * (r + 0.043)]; if (k % 2) cream(b, 0); else team(b, 0); const [p, s] = [q(k * 2), q(k * 2 + 1.7)]; b.face([[p[0], -0.012, p[2]], [s[0], -0.012, s[2]], [s[0] * 1.008, 0.009, s[2] * 1.008], [p[0] * 1.008, 0.009, p[2] * 1.008]]); }
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU;
        const p: Vec3 = [Math.sin(a) * r, 0.012, Math.cos(a) * r];
        if (k % 3 === 2) kale(b, ['#6fb59a', '#9ad6b4'], '#eaf6c8')(p, k); else rosette(b, p, 4, 0.07, 0.04, 1.1, ['#7fb866', '#a6d183']);
        if (k % 2) b.use(k % 4 === 1 ? '#a9cf68' : '#7fb04f', { vary: 0.1, sway: 0.03, snow: 0.6 }).blade([Math.sin(a) * (r + 0.04), 0.01, Math.cos(a) * (r + 0.04)], [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35], 0.11, 0.03, [Math.sin(a), 0.4, Math.cos(a)], 1, 0.03, 0.02);
      }
    })));
    crystal(b, [0, 0.98, -0.03], [0.02, 1, 0], 0.036, 0.26, ICE, 3);
    crystal(b, [0, 1.0, -0.03], [-0.02, -1, 0], 0.036, 0.24, DEEP, 3);
  },
  trade: (b) => {
    b.use(CLIFF[2], { vary: 0.06, snow: 0.8 }).lathe([[0.16, -0.1], [0.15, 0.06], [0.12, 0.1]], 8, { smooth: false, rough: 0.09 });
    ceramic(b);
    b.lathe([[0.1, 0.09], [0.185, 0.115], [0.2, 0.135], [0.186, 0.15], [0, 0.154]], 18);
    geode(b, -0.17, 0.03, 0.12, 0.13, 4, [-0.4, 0.3]);
    geode(b, 0.19, 0.03, -0.05, 0.13, 4, [0.5, 0]);
    leader(b, 0.153, 1.1);
    stray(b, 0.13, 0.6, -0.9, 3, 1);
    stray(b, 0.235, 0.63, -2.1, 1, 0);
    stray(b, 0.87, 0.61, 1.2, 0, 1);
  },
  decor: (b) => {
    // La source de cristal, qui tombe d'un étage à l'autre.
    geode(b, 0.13, 0.18, -0.6, 0.27, 6, [0.1, 0.25]);
    b.use(AQUA, { glow: 1, vary: 0, snow: 0 }).tube([[0.13, 0.21, -0.61], [0.12, 0.2, -0.6], [0.11, 0.1, -0.585]], [0.02, 0.022, 0.018], 5).tube([[0.11, 0.105, -0.55], [0.105, 0.1, -0.51], [0.1, 0.03, -0.5]], [0.016, 0.02, 0.016], 5);
    // L'abri du troupeau : une demi-coque, le dos au vent.
    b.move(...polar(0.785, 0.62, 0.02), () => b.turn(0.8, () => shell(b, (u, v) => { const a = lerp(-1.9, 1.9, u) + Math.PI; const f = Math.cos(v * 1.45); return [Math.sin(a) * 0.16 * f, Math.sin(v * 1.45) * 0.27, Math.cos(a) * 0.13 * f + v * 0.05]; }, 10, 4, 0.014, (i, j) => (j === 2 ? (i % 2 ? cream(b, 0) : team(b, 0)) : ceramic(b)), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }))));
  },
};

// ------------------------------------------------------------- ateliers

/** Un pignon maçonné sous un toit : `line` donne la hauteur du toit en chaque point du mur, `y0` le bas des assises. */
const under = (b: Builder, len: number, y0: number, line: (x: number) => number, o: Courses): void => courses(b, (u, v) => { const x = (u - 0.5) * len; return [x, lerp(y0, line(x), v), 0]; }, o);
/** Le manche d'une enseigne de géant : du bois clair, deux bagues à la couleur du joueur. */
function shaft(b: Builder, long: number, r = 0.026): void {
  b.use(WOOD_PALE, { vary: 0.03, snow: 0.4 }).tube([[0, -0.08, 0], [0, long * 0.5, 0], [0, long + 0.05, 0]], [r * 1.08, r * 0.92, r], 8);
  for (const f of [0.32, 0.54]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, long * f, 0, () => b.lathe([[r * 0.95, 0], [r * 1.28, 0.004], [r * 1.28, 0.046], [r * 0.95, 0.05]], 8));
}
/** Un disque épais, face à +z. */
const puck = (b: Builder, r: number, d: number, n = 14): void => void b.pitch(Math.PI / 2, () => b.lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], n));

/** Le métier tel que la prairie le montre, avec le bois et la pierre d'ici : `swap` dit quelle matière en devient une autre. */
const dyed = (b: Builder, swap: Record<string, string>, draw: () => void): void => recast(b, (c, stuff) => [swap[c] ?? c, stuff], draw);

const workshop2: (plain: Craft) => Partial<Craft> = (plain) => {
  const [w, zb, zf, eave, back, peak, zr] = [0.96, -0.5, -0.06, 0.59, 0.42, 0.95, -0.25];
  const front = pan([-0.57, eave, 0.15], [0.57, eave, 0.15], [0.55, peak, zr], [-0.55, peak, zr], 0.012);
  const rear = pan([0.57, back, -0.58], [-0.57, back, -0.58], [-0.55, peak, zr], [0.55, peak, zr], 0.012);
  const line = (z: number): number => (z > zr ? lerp(peak, eave, (z - zr) / (0.15 - zr)) : lerp(peak, back, (z - zr) / (-0.58 - zr))) - 0.03;
  const [cz, d] = [(zb + zf) / 2, zf - zb];
  return {
    base: (b) => {
      bed(b, (a) => 0.7 + 0.015 * Math.sin(a * 2 + 2), { width: 0.2, deep: 0.028, slabs: 4, drifts: [[-0.6, -0.05, 0.08], [0.55, -0.2, 0.08]] });
      crag(b, -0.42, -0.42, 0.25, 1.06, { steps: 4, slim: 0.55 });
      crag(b, 0.44, -0.43, 0.23, 0.72, { steps: 3, slim: 0.5 });
    },
    walls: (b) => {
      b.use(CORE, { vary: 0.02, snow: 0.2 }).turn(Math.PI / 2, () => b.slab([[-zf, 0], [-zb, 0], [-zb, line(zb) - 0.02], [-zr, peak - 0.05], [-zf, line(zf) - 0.02]], w - 0.03));
      b.move(0, 0, cz, () => walls(b, w, d, (len, side) => {
        const o = { deep: 0.034, width: 0.2 };
        if (side === 0) courses(b, sheer(len + 0.05, 0.03, line(zf)), { ...o, rows: 5, gap: (p) => Math.abs(p[0] + 0.315) < 0.12 && p[1] < 0.31 });
        else if (side === 2) courses(b, sheer(len + 0.05, 0.03, line(zb)), { ...o, rows: 3, width: 0.26 });
        else {
          under(b, len + 0.05, 0.03, (x) => line(cz + (side === 1 ? -x : x)), { ...o, rows: 5, width: 0.17 });
          b.move(side === 1 ? 0.03 : -0.03, 0.6, 0.03, () => bronzeShield(b, 0.085, 11));
        }
      }));
      // La galerie : des pierres levées, et des linteaux qu'aucun homme n'aurait portés seul.
      for (const [k, x] of [-0.51, -0.155, 0.125, 0.52].entries()) {
        b.use(STONES[k % 2 ? 0 : 3], { vary: 0.03, snow: 0.3 }).move(x, -0.1, 0.085, () => b.roll((k % 2 ? 1 : -1) * 0.02, () => b.box(0.105, 0.59, 0.105, { bevel: 0.016, taper: 0.82 })));
        b.use(GILT, METAL).move(x, 0.4, 0.085, () => loft(b, oblong(0.1, 0.1, 0.014), [[-0.004, 0], [0.004, 0.004], [0.002, 0.03], [-0.006, 0.034]], false));
      }
      for (const [x, l, c] of [[-0.34, 0.45, 0], [-0.005, 0.24, 1], [0.34, 0.47, 3]] as const) b.use(STONES[c], { vary: 0.03, snow: 0.6 }).move(x, 0.485, 0.085, () => b.box(l - 0.006, 0.085, 0.14, { bevel: 0.016 }));
      b.use(GILT, METAL);
      for (let k = 0; k < 11; k++) b.move((k - 5) * 0.1, 0.527, 0.156, () => b.ball(0.013, 0.013, 0.01, { detail: 0 }));
    },
    roof: (b) => {
      lauzes(b, front, { rows: 4, width: 0.14 });
      lauzes(b, rear, { rows: 3, width: 0.17 });
      frieze(b, front, 0.42, 0.7, 10, 0.062, 0.1);
      frieze(b, rear, 0.42, 0.7, 5, 0.062, 0.1);
      ridge2(b, [-0.57, peak + 0.022, zr], [0.57, peak + 0.022, zr], 0.95);
      for (const [u, v] of [[0.05, 0.36], [0.95, 0.38], [0.38, 0.8], [0.7, 0.34]] as const) { const p = over(front, u, v, 0.075); rock(b, p[0], p[1], p[2], 0.032, pick(b, STONES)); }
      // La grande hache, plantée au plus haut du rocher.
      b.move(-0.36, 1.03, -0.42, () => b.turn(0.2, () => b.roll(-0.2, () => {
        shaft(b, 0.44, 0.03);
        b.move(0, 0.39, 0, () => {
          b.use(GILT, METAL).slab([[-0.08, -0.05], [0.12, -0.062], [0.12, 0.062], [-0.08, 0.05]], 0.07);
          b.slab([[0.1, -0.06], [0.2, -0.155], [0.245, -0.08], [0.258, 0], [0.245, 0.08], [0.2, 0.155], [0.1, 0.06]], 0.046);
          b.use('#f6cf86', METAL).slab([[0.196, -0.176], [0.262, -0.09], [0.278, 0], [0.262, 0.09], [0.196, 0.176]], 0.02);
        });
      })));
    },
    trade: (b) => dyed(b, { '#b9b0a2': STONES[0] }, () => plain.trade(b)),
    decor: (b) => {
      stairs(b, -0.32, 0.19, 0.24, 1, 0.02, 0.05);
      trunks(b, 0.55, 0.03, 0.02, { n: 2, rows: 2, r: 0.036, len: 0.2 });
      jar(b, -0.6, 0.06, 0.9);
      for (const [x, y] of [[0.1, 0.03], [0.15, 0.03], [0.125, 0.07]] as const) b.use('#d9824a', { vary: 0.05, snow: 0.2, glow: 1 }).move(x, y, 0.55, () => b.box(0.045, 0.036, 0.1, { bevel: 0.006, taper: 0.8 }));
    },
  };
};

const workshop3: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cx, cz, w, d] = [0.07, -0.19, 0.7, 0.4];
  const [w2, d2, z2] = [0.78, 0.5, -0.16];
  const [low, eave, peak, xr] = [0.36, 0.66, 1.1, 0.1];
  const [z0, z1] = [-0.45, 0.27];
  // Le long pan descend sur la grande roue ; le court s'arrête au mur.
  const right = pan([0.62, 0.62, z1], [0.62, 0.62, z0], [xr, peak, z0], [xr, peak, z1], 0.012);
  const left = pan([-0.65, 0.56, z0], [-0.65, 0.56, z1], [xr, peak, z1], [xr, peak, z0], 0.03);
  return {
    base: (b) => {
      bed(b, (a) => 0.7 + 0.015 * Math.sin(a * 2 + 2), { width: 0.15, wild: 0.7, slabs: 5, drifts: [[-0.58, -0.2, 0.09], [0.6, -0.12, 0.07]] });
      crag(b, -0.38, -0.46, 0.22, 0.6, { steps: 3, slim: 0.45 });
      crag(b, 0.42, -0.46, 0.22, 0.86, { steps: 4, slim: 0.5 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => fort(b, w, d, -0.02, low, 0.015, { rows: 5, width: 0.13, wild: 0.75, deep: 0.02, door: [-0.065, 0.24, 0.3] }));
      b.move(cx, 0, z2, () => {
        b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }).move(0, low - 0.01, 0, () => b.box(w2 + 0.04, 0.03, d2 + 0.05, { bevel: 0 }));
        planks(b, w2, d2, low + 0.02, eave + 0.02, 5);
        walls(b, w2, d2, (len, side) => {
          if (side % 2) return void b.move(0, low + 0.09, 0.004, () => { sash(b, 0.09, 0.12, { frame: LARCH[2], lit: side === 3, bars: [1, 1] }); shutters(b, 0.09, 0.12); });
          // Le pignon, en planches debout.
          const s = side ? -1 : 1;
          const n = 15;
          const top = (x: number): number => { const q = s * x + cx; return Math.max(eave + 0.022, (q > xr ? lerp(peak, 0.62, (q - xr) / (0.62 - xr)) : lerp(peak, 0.56, (xr - q) / (xr + 0.65))) - 0.035); };
          b.use(LARCH_DARK, { vary: 0, snow: 0 });
          plate(b, [[-len / 2, eave], [len / 2, eave], [len / 2, top(len / 2)], [s * (xr - cx), peak - 0.03], [-len / 2, top(-len / 2)]], 0.004);
          for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * len; const h = len / n / 2 - 0.002; b.use(LARCH[(k * 2) % 3], { vary: 0.05, snow: 0.1 }); plate(b, [[x - h, eave + 0.02], [x + h, eave + 0.02], [x + h, top(x + h)], [x - h, top(x - h)]], k % 2 ? 0.01 : 0.015); }
          if (side) return void [-0.18, 0.18].forEach((x) => b.move(x, low + 0.09, 0.006, () => sash(b, 0.1, 0.13, { frame: LARCH[2], lit: x > 0, bars: [1, 1] })));
          for (const x of [-0.25, -0.075]) b.move(x, low + 0.09, 0.006, () => { sash(b, 0.085, 0.13, { frame: LARCH[2], lit: x < -0.1, bars: [1, 1] }); });
          b.move(0.03, eave + 0.06, 0.016, () => sash(b, 0.11, 0.17, { frame: LARCH[2], round: true, lit: true, bars: [1, 1] }));
          b.move(0.03, 0, 0, () => balcony(b, 0.42, eave + 0.015, 0.1));
        });
      });
      // Deux poteaux tiennent le long pan, au-dessus de la roue.
      for (const z of [0.23, -0.26]) { b.use(STONES[0], { vary: 0.04, snow: 0.4 }).move(-0.61, -0.1, z, () => b.box(0.085, 0.17, 0.085, { bevel: 0.012, taper: 0.85 })); b.use(LARCH[1], { vary: 0.03, snow: 0.2 }).move(-0.61, 0.06, z, () => b.box(0.045, 0.52, 0.045, { bevel: 0 })); }
      b.use(LARCH[1], { vary: 0.03, snow: 0.2 });
      bar(b, [-0.61, 0.57, z1], [-0.61, 0.57, z0], 0.04, 0.04);
      bar(b, [-0.61, 0.42, 0.23], [-0.5, 0.6, 0.23], 0.028, 0.028);
      bar(b, [-0.61, 0.57, 0.23], [cx - w2 / 2, 0.6, 0.09], 0.034, 0.034);
    },
    roof: (b) => {
      for (const s of [right, left]) {
        lauzes(b, s, { rows: s === left ? 6 : 5, width: 0.14, dye: (row, k) => { const t = s === left ? 4 : 3; return row === t ? (k % 2 ? 2 : 1) : row === t - 1 && k % 2 === 0 ? 1 : 0; } });
        for (const v of [0.14, 0.86]) ballast(b, s, v, 3);
        for (const u of [0, 1]) { const e = (u ? 1 : -1) * (s === right ? -0.012 : 0.012); const [p, q] = [s(u, -0.02), s(u, 1)]; b.use(LARCH[2], { vary: 0.03, snow: 0.5 }); bar(b, [p[0], p[1] - 0.012, p[2] + e], [q[0], q[1] - 0.006, q[2] + e], 0.02, 0.052, [0, 0, 1]); }
      }
      caps(b, (u) => [xr, peak + 0.022, lerp(z1 - 0.01, z0 + 0.01, u)], { wide: 0.11, thick: 0.028, width: 0.12, colors: LAUZE });
      snowlay(b, left, 0.05, 0.6, 0.0, 0.2, 0.05, 5);
      b.move(0.3, 0, -0.34, () => flue(b, 0.78, 1.18, 0.13, 0.15));
      // Le maillet de pierre, cerclé de laiton.
      b.move(xr, peak + 0.03, 0.08, () => b.turn(0.1, () => b.roll(-0.3, () => {
        shaft(b, 0.34);
        b.move(0, 0.34, 0, () => {
          b.use(GRANITE[1], { vary: 0.03, snow: 0.6 }).box(0.3, 0.14, 0.14, { bevel: 0.024, middle: true });
          for (const s of [-1, 1]) b.use('#d9a441', { glow: 1, vary: 0, snow: 0.4 }).move(s * 0.085, 0, 0, () => b.box(0.03, 0.152, 0.152, { bevel: 0.008, middle: true }));
        });
      })));
    },
    trade: (b) => dyed(b, { '#8f6440': LARCH[1], '#c79a66': LARCH[2], '#c8935c': LARCH[2] }, () => plain.trade(b)),
    decor: (b) => {
      b.move(cx + w / 2 + 0.005, 0.03, -0.17, () => b.turn(Math.PI / 2, () => woodpile(b, 0.32, 5, 0.032)));
      b.move(0.58, 0.02, 0.14, () => barrel(b, 0.8));
    },
  };
};

const workshop4: (plain: Craft) => Partial<Craft> = (plain) => {
  const [w, d, cz, top, peak] = [1.0, 0.48, -0.2, 0.52, 0.97];
  const face = cz + d / 2;
  return {
    base: (b) => {
      bed(b, (a) => 0.7 + 0.012 * Math.sin(a * 2 + 2), { ...DRESS, tufts: 4, drifts: [[-0.6, -0.1, 0.07], [0.6, -0.12, 0.07]] });
      crag(b, -0.42, -0.47, 0.22, 0.86, { steps: 4, slim: 0.48 });
      crag(b, 0.44, -0.47, 0.2, 0.68, { steps: 3, slim: 0.45 });
    },
    walls: (b) => b.move(0, 0, cz, () => {
      granite(b, w, d, -0.02, top, { share: 0.3 });
      b.use(PALE, { vary: 0.02, snow: 0.6 });
      loft(b, oblong(w, d, 0.012), [[0, top - 0.03], [0.018, top - 0.014], [0.018, top + 0.008], [0, top + 0.016]]);
      walls(b, w, d, (_, side) => {
        const xs = side === 0 ? [-0.36] : side === 2 ? [-0.27, 0, 0.27] : [0];
        for (const x of xs) b.move(0, 0, 0.004, () => { vaulted(b, x, 0.06, 0.09, 0.17, 0.0, { n: 7, w: 0.036, deep: 0.03, colors: [PALE, ...GRANITE], inside: x || side === 1 ? LAMP : GLASS, glow: x || side === 1 ? 2 : 1 }); b.use(IRON, { vary: 0, snow: 0.1 }); for (const q of [-0.045, 0, 0.045]) timber(b, x + q, 0.06, x + q, 0.31, 0.009, 0.012); for (const y of [0.14, 0.22]) timber(b, x - 0.09, y, x + 0.09, y, 0.009, 0.012); });
      });
      // Deux pignons à redents sur la rue, une rose de fonte dans chacun.
      for (const x of [-w / 4, w / 4]) for (const s of [1, -1]) b.move(x, 0, s * (d / 2 - 0.03), () => b.turn(s > 0 ? 0 : Math.PI, () => {
        redents(b, w / 2 - 0.006, top + 0.01, peak + 0.05, 0.06, s > 0 ? 5 : 3);
        if (s < 0) return;
        b.move(0, top + 0.1, 0.03, () => {
          b.use(PALE, { vary: 0, snow: 0.2 });
          plate(b, disc(0.092, 0, 14), 0.012);
          b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(0, 0.016, 0.014, () => b.face(disc(0.076, 0, 14).map(([p, q]): Vec3 => [p, q, 0])));
          b.use(IRON, { vary: 0, snow: 0.1 });
          for (let k = 0; k < 4; k++) b.move(0, 0.092, 0.018, () => b.roll((k * Math.PI) / 4, () => b.box(0.008, 0.152, 0.006, { bevel: 0, middle: true })));
        });
      }));
    }),
    roof: (b) => {
      for (const x of [-w / 4, w / 4]) b.move(x, 0, cz, () => b.turn(Math.PI / 2, () => {
        const pair = slopes(d - 0.1, w / 2 - 0.02, top + 0.02, peak, 0.0);
        for (const [k, s] of pair.entries()) { slated(b, s, 5, 0.075, 3); if ((k === 0) === (x < 0)) snowlay(b, s, 0, 1, 0.0, 0.36, 0.05, 6); }
        b.use('#8f979f', { vary: 0.03, snow: 0.9 }).tube([[-d / 2 + 0.05, peak + 0.012, 0], [d / 2 - 0.05, peak + 0.012, 0]], 0.02, 5);
      }));
      // L'enseigne, entre les deux pignons : la roue dentée, et le marteau en travers.
      b.move(0, top + 0.03, face - 0.02, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) b.tube([[s * 0.07, 0, 0], [s * 0.05, 0.4, 0]], 0.011, 5);
        b.move(0, 0.53, 0.02, () => {
          b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.4 });
          puck(b, 0.17, 0.04, 22);
          for (let k = 0; k < 12; k++) b.roll((k * TAU) / 12, () => b.move(0, 0.182, 0, () => b.box(0.042, 0.05, 0.04, { bevel: 0, middle: true, taper: 0.8 })));
          b.use(PALE, { vary: 0, snow: 0.3 });
          puck(b, 0.125, 0.052, 18);
          b.roll(-0.62, () => b.move(0, -0.2, 0.01, () => {
            b.use(IRON, { vary: 0.02, snow: 0.4 }).box(0.032, 0.38, 0.062, { bevel: 0 });
            b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).move(0, 0.35, 0, () => b.box(0.2, 0.1, 0.085, { bevel: 0.012, middle: true }));
            for (const s of [-1, 1]) b.use(PALE, { vary: 0, snow: 0.4 }).move(s * 0.072, 0.35, 0, () => b.box(0.018, 0.108, 0.093, { bevel: 0, middle: true }));
          }));
        });
      });
      // Le treuil d'angle : ici, tout arrive par les airs.
      b.move(w / 2 - 0.03, top + 0.01, face - 0.06, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).tube([[0, 0, 0], [0, 0.46, 0]], [0.018, 0.012], 6);
        const tip: Vec3 = [0.11, 0.44, 0.24];
        b.tube([[0, 0.43, 0], tip], 0.012, 5).tube([[0, 0.2, 0], along([0, 0.43, 0], tip, 0.7)], 0.008, 4);
        b.use(COPPER, { vary: 0.02, snow: 0.3 }).move(0, 0.12, 0.03, () => b.turn(0.4, () => b.pitch(Math.PI / 2, () => b.lathe([[0, -0.03], [0.034, -0.03], [0.024, -0.02], [0.024, 0.02], [0.034, 0.03], [0, 0.03]], 9))));
        b.move(...tip, () => { b.use(ROPE, { snow: 0 }).tube([[0, 0, 0], [0, -0.07, 0]], 0.005, 3); b.move(0, -0.07, 0, () => b.turn(0.4, () => skip(b, 0.78, ['#8a5f3f', '#c79a66', '#9b6c47']))); });
      });
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      gaslight(b, 0.12, 0.56, 0.32);
      squared(b, 0.6, 0.03, 0.1, 0.2, GRANITE, 5, 0.9);
      crate(b, -0.14, 0.03, 0.52, 0.12, 0.09, 0.1, { yaw: 0.2 });
      crate(b, -0.28, 0.03, 0.54, 0.1, 0.075, 0.09, { yaw: -0.25 });
    },
  };
};

const workshop5: (plain: Craft) => Partial<Craft> = (plain) => {
  const [w, zb, zf, floor] = [0.92, -0.47, -0.04, 0.05];
  // Le toit est un tremplin : il dévale du rocher et se relève au-dessus de l'entrée.
  const run = (v: number): Flat => [lerp(0.19, -0.56, v), 0.58 + 0.62 * Math.max(0, v - 0.3) ** 1.7 / 0.7 ** 1.7 + 0.17 * Math.max(0, 0.3 - v) ** 1.6 / 0.3 ** 1.6];
  const ramp: Spot = (u, v) => { const [z, y] = run(clamp(v, 0, 1)); return [(u - 0.5) * lerp(1.12, 0.78, v), y, z]; };
  const ceil = (z: number): number => run((0.19 - z) / 0.75)[1] - 0.03;
  return {
    base: (b) => {
      deck(b, (a) => 0.7 + 0.01 * Math.sin(a * 2 + 2), 0.0001, [[-0.62, -0.12, 0.09], [0.62, -0.18, 0.09]]);
      crag(b, -0.36, -0.49, 0.22, 0.95, { steps: 4, slim: 0.42 });
      crag(b, 0.36, -0.5, 0.21, 0.8, { steps: 3, slim: 0.42 });
      crag(b, 0.0, -0.57, 0.18, 1.02, { steps: 4, slim: 0.4 });
      b.use(CONCRETE, { vary: 0.008, snow: 0.6 }).move(0, 0, (zb + zf) / 2, () => loft(b, oblong(w + 0.08, zf - zb + 0.08, 0.05, 2), [[0, -0.2], [0, floor - 0.008], [-0.01, floor]]));
    },
    walls: (b) => {
      const [cz, d] = [(zb + zf) / 2, zf - zb];
      // Deux joues de pierre plate portent le tremplin, la façade est de verre.
      for (const s of [-1, 1]) b.move(s * (w / 2 - 0.02), 0, cz, () => {
        for (const side of [0, 1]) b.turn(side ? -Math.PI / 2 : Math.PI / 2, () => b.move(0, 0, 0.03, () => under(b, d + 0.03, floor - 0.02, (x) => ceil(cz + (side ? x : -x)), { rows: 9, width: 0.12, deep: 0.012, colors: FLAG, wild: 0.55, snow: 0.3 })));
        b.move(0, 0, d / 2, () => flagstones(b, 0.086, floor - 0.02, ceil(zf), 0, 0.1));
      });
      const n = 8;
      const at = (k: number): number => (k / n - 0.5) * (w - 0.12);
      for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
        const kind = [0, 3, 1, 2, 0, 3, 0, 1, 3, 0, 0, 3, 1, 0, 2, 0][k * 2 + j];
        b.use([SEA, TEAK, MINT, LAMP][kind], { glow: kind === 3 ? 2 : kind ? 0 : 1, vary: 0.03, snow: 0 }).face([[at(k), j ? 0.33 : floor, zf], [at(k + 1), j ? 0.33 : floor, zf], [at(k + 1), j ? ceil(zf) : 0.33, zf], [at(k), j ? ceil(zf) : 0.33, zf]]);
      }
      b.use(SHELLAC, { vary: 0, snow: 0.2 });
      for (let k = 0; k <= n; k++) bar(b, [at(k), floor, zf + 0.004], [at(k), ceil(zf), zf + 0.004], 0.014, 0.022);
      bar(b, [at(0), 0.33, zf + 0.004], [at(n), 0.33, zf + 0.004], 0.014, 0.022);
      b.use(TEAK, { vary: 0.03, snow: 0.1 }).face([[w / 2, floor, zb], [-w / 2, floor, zb], [-w / 2, 0.8, zb], [w / 2, 0.8, zb]]);
      // Les béquilles en V, sous le nez du tremplin.
      for (const x of [-0.5, 0.52]) for (const q of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[x, 0, 0.1], [x + q * 0.045, 0.6, 0.11]], [0.009, 0.013], 5);
    },
    roof: (b) => {
      const n = 10;
      shell(b, ramp, n, 10, 0.045, (i, j) => (j === 0 ? b.use(CONCRETE, { vary: 0, snow: 0.9 }) : i === 0 || i === n - 1 ? b.use(CONCRETE, { vary: 0, snow: 0.9 }) : i === 1 || i === 2 || i === n - 2 || i === n - 3 ? (i % 2 ? team(b, 0) : j % 2 ? cream(b, 0) : team(b, 0)) : b.use(SNOW, { vary: 0.01, snow: 1 })), () => b.use(TEAK, { vary: 0.03, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.9 }));
      // Les traces laissées par les skis, tout droit vers la rue.
      for (const x of [0.475, 0.525]) b.use('#a9cfe2', { vary: 0, snow: 0.6 }).tube(Array.from({ length: 9 }, (_, k) => over(ramp, x, 0.12 + (k / 8) * 0.84, 0.0)), 0.008, 4);
      for (const s of [0, 1]) railing(b, Array.from({ length: 5 }, (_, k) => over(ramp, s ? 0.985 : 0.015, 0.45 + k * 0.135, 0.0)), 0.07, 0.12, CHROME);
      // La cabane du départ, ses fanions.
      b.move(0, 1.2, -0.55, () => {
        b.use(TEAK, { vary: 0.03, snow: 0.2 }).move(0, -0.12, 0, () => b.box(0.3, 0.13, 0.12, { bevel: 0 }));
        for (const s of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[s * 0.14, 0, 0.04], [s * 0.14, 0.17, 0.04]], 0.009, 5);
        b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[0, 0, -0.03], [0, 0.2, -0.03]], [0.014, 0.008], 6);
        b.move(0, 0.24, -0.03, () => starburst(b, 0.1, 12));
      });
      garland(b, [-0.14, 1.37, -0.51], [0.14, 1.37, -0.51], 4, 0.02, 0.8);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      skis(b, -0.62, 0.1, 0.5);
      stairs(b, -0.08, 0.13, 0.22, 1, 0.02, 0.05, [CONCRETE]);
      for (const [x, z, s] of [[-0.18, 0.54, 0.075], [0.22, 0.6, 0.06], [0.6, 0.12, 0.07]] as const) drift(b, x, 0.035, z, s);
    },
  };
};

/** Deux cornes de bouquetin, hautes comme une maison ; leurs pointes se referment sur `y`, à `gap` l'une de l'autre. */
function tusks(b: Builder, foot: number, y: number, gap: number, z0: number, z1: number, r = 0.055, bulge = 0.2): void {
  for (const s of [-1, 1]) {
    const n = 13;
    const path = Array.from({ length: n + 1 }, (_, k): Vec3 => { const f = k / n; return [s * (lerp(foot, gap, f) + bulge * Math.sin(f * Math.PI) ** 0.9), y * Math.sin((f * Math.PI) / 2) ** 0.92, lerp(z0, z1, f)]; });
    const thick = (f: number): number => r * (1 - 0.62 * f);
    b.use('#c9b59a', { vary: 0.03, snow: 0.4 }).tube(path, path.map((_, k) => thick(k / n)), 7);
    // Les anneaux de la corne, un par hiver.
    for (let k = 1; k < n - 1; k++) b.use('#8a7460', { vary: 0.03, snow: 0.3 }).tube([along(path[k], path[k + 1], 0.3), along(path[k], path[k + 1], 0.5), along(path[k], path[k + 1], 0.7)], [thick(k / n) * 0.98, thick(k / n) * 1.24, thick(k / n) * 0.96], 7);
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube([along(path[n - 1], path[n], 0.3), path[n]], [r * 0.42, r * 0.36], 7);
  }
}

const workshop6: (plain: Craft) => Partial<Craft> = (plain) => {
  const cave: Spot = (u, v) => {
    const [turn, open] = [(u - 0.5) * Math.PI * 0.97, lerp(1.86, 0.14, v)];
    return [Math.sin(open) * Math.sin(turn) * 0.47, 0.055 + Math.sin(open) * Math.cos(turn) * 0.62, -0.06 - Math.cos(open) * 0.44];
  };
  return {
    base: (b) => {
      perch(b, (a) => 0.71 + 0.012 * Math.sin(a * 3 + 1), [[0.3, -0.5, 0.1]]);
      crag(b, -0.42, -0.35, 0.25, 0.8, { steps: 4, slim: 0.55, green: 0 });
      crag(b, 0.42, -0.37, 0.24, 0.56, { steps: 3, slim: 0.5, green: 0 });
      crag(b, 0.05, -0.56, 0.22, 0.95, { steps: 4, slim: 0.55, green: 0 });
      ceramic(b);
      b.move(0, 0, -0.08, () => b.lathe([[0.53, -0.2], [0.53, 0.05], [0.515, 0.062], [0.44, 0.064]], 28));
      b.use('#c3c7c6', { vary: 0.02, snow: 0.3 }).move(0, 0, -0.08, () => b.lathe([[0.46, 0.0635], [0, 0.066]], 22));
    },
    walls: () => undefined,
    roof: (b) => {
      // La géode ouverte : la roche dehors, la céramique au bord, la lumière bleue dedans.
      const n = 14;
      shell(b, cave, n, 8, 0.03, (i, j) => (j === 0 ? ceramic(b) : j === 1 || j === 2 ? (i % 2 ? cream(b, 0) : team(b, 0)) : ceramic(b)), (i, j) => b.use(j > 4 ? DEEP : j > 2 ? '#86cfe8' : '#c4e6f1', { glow: 1, vary: 0.06, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.2 }));
      b.use(DEEP, { glow: 1, vary: 0, snow: 0.3 });
      hoop(b, cave, 0.375, 0.007, 0.003, 0, 1, 20);
      // Des cristaux pendent sous la voûte.
      for (let k = 1; k < 8; k++) { const p = cave(k / 8, 0.12 + (k % 3) * 0.12); crystal(b, [p[0] * 0.95, p[1] * 0.96, p[2]], [-p[0] * 0.9, -p[1] * 0.8, 0.1], 0.026, 0.1 + (k % 2) * 0.05, k % 2 ? ICE : DEEP, k % 2 ? 3 : 1); }
      tusks(b, 0.44, 1.0, 0.33, -0.06, 0.06, 0.066, 0.17);
      for (const s of [-1, 1]) b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(s * 0.33, 1.0, 0.06, () => b.ball(0.034, 0.034, 0.034, { detail: 1 }));
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      geode(b, -0.5, 0.05, 0.02, 0.26, 5, [-0.35, 0.3]);
      geode(b, 0.5, 0.05, -0.04, 0.3, 5, [0.35, 0.3]);
      geode(b, -0.2, 0.62, -0.42, 0.24, 5, [-0.2, 0]);
      windscreen(b, 0.7, 0.62, 0.03, 0.3, 0.05, true);
      windscreen(b, 0.3, 0.62, 0.03, 0.3, 0.05, true);
      for (let k = 0; k < 2; k++) b.use(k ? '#d3d5d2' : CLIFF[2], { vary: 0.03, snow: 0.8 }).move(0, 0.03, 0.47 + k * 0.055, () => b.box(0.28 - k * 0.03, 0.024 - k * 0.006, 0.05, { bevel: 0.006 }));
    },
  };
};

// ----------------------------------------------------------- fonderies

/** Ce que l'on voit d'en haut dans une cheminée : la braise et ses charbons. */
function embers(b: Builder, r: number, y: number): void {
  b.use('#ff7a24', { glow: 2, vary: 0, snow: 0 }).move(0, y, 0, () => b.lathe([[r, 0], [0, 0.012]], 12));
  for (let k = 0; k < 5; k++) { b.use(k % 2 ? '#2b2422' : '#ffb347', { glow: k % 2 ? 0 : 2, vary: 0, snow: 0 }); b.move(Math.cos(k * 1.26) * r * 0.5, y + 0.015, Math.sin(k * 1.26) * r * 0.5, () => b.ball(r * 0.26, r * 0.2, r * 0.26, { detail: 0 })); }
}

const smelter2: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cx, cz] = [-0.11, -0.14];
  const line: Flat[] = [[0.315, 0], [0.3, 0.28], [0.275, 0.5], [0.215, 0.8], [0.19, 1.02]];
  const wide = (y: number): number => { const k = Math.max(1, line.findIndex((p) => p[1] >= y)); const [p, q] = [line[k - 1], line[k]]; return lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); };
  const lean = pan([0.2, 0.44, 0.06], [0.62, 0.42, 0.02], [0.58, 0.7, -0.42], [0.18, 0.72, -0.46], 0.01);
  return {
    base: (b) => {
      bed(b, (a) => 0.665 + 0.015 * Math.sin(a * 2 + 2), { width: 0.2, deep: 0.028, floor: '#a8967f', drifts: [[-0.56, -0.12, 0.08], [0.6, -0.3, 0.07]] });
      crag(b, -0.36, -0.42, 0.23, 0.98, { steps: 4, slim: 0.5 });
      crag(b, 0.12, -0.5, 0.21, 0.78, { steps: 3, slim: 0.5 });
      crag(b, 0.5, -0.4, 0.17, 0.5, { steps: 2, slim: 0.4 });
    },
    // Le four est une tour de blocs énormes, montée contre la falaise.
    walls: (b) => b.move(cx, 0, cz, () => {
      courses(b, drum(wide, 0.01, 1.0), { rows: 8, width: 0.17, deep: 0.03, bend: 16 });
      b.use('#4a3a33', { vary: 0.02, snow: 0.1 }).lathe([[0.17, 0.99], [0.155, 1.12], [0.165, 1.135], [0.165, 1.18], [0.14, 1.2], [0.104, 1.19], [0.096, 1.06]], 16, { rough: 0.02 });
      embers(b, 0.104, 1.1);
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[0.235, 0.82], [0.252, 0.823], [0.236, 0.955], [0.215, 0.958]], 20);
      for (let k = 0; k < 9; k++) b.use(CREAM, { vary: 0.02, snow: 0.3 }).turn((k / 9) * TAU + 0.35, () => b.move(0, 0.888, 0.246, () => b.pitch(-0.12, () => b.slab([[-0.034, -0.034], [0.034, -0.034], [0, 0.042]], 0.012))));
      b.use(GILT, METAL);
      for (const [y, r] of [[0.795, 0.246], [0.955, 0.226]] as const) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.02, 0.006], [r + 0.019, 0.026], [r - 0.01, 0.032]], 20));
      // Deux cornes de bronze au bord de la gueule du haut.
      b.move(0, 1.0, 0.145, () => horns(b, 1.5, '#c98a3c', METAL, 8));
    }),
    roof: (b) => {
      const skirt = crown({ x: cx, z: cz, rx: 0.4, low: 0.5, high: 0.98, belly: 0 });
      lauzes(b, skirt, { rows: 3, width: 0.13, to: 0.44, thick: 0.024, dye: (row, k) => (row === 2 ? 2 : row === 1 ? 1 : k % 2 ? 0 : 1) });
      b.move(cx, 0, cz, () => { for (let k = 0; k < 9; k++) b.turn(((k + 0.5) * TAU) / 9, () => b.use(STONES[k % 3], { vary: 0.04, snow: 0.2 }).move(0, 0.44, 0.315, () => b.box(0.055, 0.06, 0.08, { bevel: 0.01 }))); });
      // L'appentis du charbon, sur deux pierres levées et le rocher.
      lauzes(b, lean, { rows: 4, width: 0.12, dye: (row, k) => (row === 2 ? (k % 2 ? 2 : 1) : 0) });
      ballast(b, lean, 0.14, 3);
      for (const [u, v] of [[0.08, 0.1], [0.92, 0.1], [0.92, 0.85]] as const) { const p = lean(u, v); b.use(STONES[0], { vary: 0.04, snow: 0.3 }).move(p[0], -0.1, p[2], () => b.box(0.08, p[1] + 0.09, 0.08, { bevel: 0.014, taper: 0.8 })); }
    },
    trade: (b) => dyed(b, { '#7d5540': '#8f8578' }, () => plain.trade(b)),
    decor: (b) => {
      jar(b, 0.46, 0.44, 0.9);
      basket(b, -0.6, 0.07, 0.75, '#d8763a');
      b.move(-0.36, 0.2, 0.08, () => b.turn(-0.75, () => b.pitch(-0.12, () => bronzeShield(b, 0.085, 11))));
    },
  };
};

const smelter3: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cx, hz] = [0.08, -0.24];
  const top = 1.32;
  return {
    base: (b) => {
      bed(b, (a) => 0.665 + 0.015 * Math.sin(a * 2 + 2), { width: 0.15, wild: 0.7, floor: '#a8967f', drifts: [[-0.6, -0.2, 0.06], [0.6, -0.16, 0.08]] });
      crag(b, -0.41, -0.43, 0.18, 0.7, { steps: 3, slim: 0.4 });
      crag(b, 0.42, -0.42, 0.19, 0.62, { steps: 3, slim: 0.45 });
      // La source sort du rocher et file dans le canal.
      b.use('#7cc4d8', { glow: 1, vary: 0, snow: 0 }).tube([[-0.44, 0.66, -0.36], [-0.455, 0.62, -0.31], [-0.468, 0.575, -0.3]], [0.03, 0.036, 0.04], 6);
    },
    walls: (b) => {
      b.move(cx, 0, hz, () => {
        fort(b, 0.72, 0.36, -0.02, 0.3, 0.012, { rows: 4, width: 0.14, wild: 0.75, deep: 0.02, which: [1, 2, 3, 0] });
        planks(b, 0.72, 0.36, 0.3, 0.44, 2, { over: 0.03 });
        walls(b, 0.72, 0.36, (len, side) => {
          if (side % 2 === 0) return;
          const n = 7;
          b.use(LARCH_DARK, { vary: 0, snow: 0 }).face([[-len / 2, 0.44, 0], [len / 2, 0.44, 0], [0, 0.7, 0]]);
          for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * len; const h = len / n / 2 - 0.002; const y = (q: number): number => Math.max(0.442, lerp(0.7, 0.44, Math.abs(q) / (len / 2))); b.use(LARCH[(k * 2) % 3], { vary: 0.05, snow: 0.1 }); plate(b, [[x - h, 0.44], [x + h, 0.44], [x + h, y(x + h)], [x - h, y(x - h)]], k % 2 ? 0.008 : 0.013); }
          b.move(0, 0.45, 0.014, () => sash(b, 0.08, 0.1, { frame: LARCH[2], round: true, lit: true, bars: [1, 0] }));
        });
      });
      // Le fourneau : un donjon de pierre brute, trapu en bas, qui se resserre jusqu'à sa dalle.
      b.move(cx, 0, 0, () => fort(b, 0.5, 0.33, -0.02, 0.4, 0.004, { rows: 5, width: 0.13, wild: 0.8, deep: 0.02, which: [0, 1, 3], door: [0, 0.31, 0.31] }));
      b.use('#8d8477', { vary: 0.02, snow: 0.5 }).move(cx, 0.395, 0, () => b.box(0.5, 0.02, 0.33, { bevel: 0 }));
      b.move(cx, 0, -0.03, () => fort(b, 0.46, 0.4, 0.4, top, 0.085, { rows: 9, width: 0.13, wild: 0.8, deep: 0.024 }));
    },
    roof: (b) => {
      b.move(cx, 0, hz - 0.01, () => chaletRoof(b, 0.86, 0.54, 0.39, 0.76, { rows: 4, width: 0.13, stones: 3 }));
      b.move(cx, 0, -0.03, () => {
        for (const s of pans(0.52, 0.36, 0.82, 1.0, 0, 0.46, 0.3)) lauzes(b, s, { rows: 2, width: 0.12, thick: 0.02, dye: (row, k) => (row ? 2 : 1 + (k % 2 && 0)) as 1 | 2 });
        // Le chapeau : quatre cales, une grande lauze, une pierre pour la tenir.
        b.use('#2b2422', { snow: 0, vary: 0 }).move(0, top - 0.012, 0, () => b.box(0.27, 0.012, 0.21, { bevel: 0 }));
        embers(b, 0.088, top);
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(STONES[2], { vary: 0.04, snow: 0.3 }).move(x * 0.115, top - 0.01, z * 0.085, () => b.box(0.05, 0.13, 0.05, { bevel: 0.008, taper: 0.85 }));
        b.use(LAUZE[2], { vary: 0.03, snow: 1 }).move(0, top + 0.115, 0, () => b.box(0.36, 0.032, 0.3, { bevel: 0.01 }));
        b.use(LAUZE[1], { vary: 0.03, snow: 1 }).move(0.02, top + 0.145, 0, () => b.box(0.22, 0.024, 0.2, { bevel: 0.008 }));
        rock(b, 0.02, top + 0.185, 0, 0.042, STONES[0]);
      });
    },
    trade: (b) => dyed(b, { '#8f6440': LARCH[1], '#c79a66': LARCH[2], '#a87a4c': LARCH[2] }, () => plain.trade(b)),
    decor: (b) => {
      b.move(-0.06, 0.02, 0.53, () => barrel(b, 0.62));
      heap(b, 0.47, 0.35, 0.085, 9, 0.034, ['#33313a', '#25242b', '#45434d']);
      b.move(0.5, 0.03, -0.12, () => b.turn(Math.PI / 2, () => woodpile(b, 0.22, 3, 0.032)));
    },
  };
};

const smelter4: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cx, cz, sw, sd, sh, deck] = [-0.04, -0.13, 0.5, 0.44, 0.34, 1.22];
  const pull = (y: number): number => 0.105 * ((y - sh) / (deck - sh));
  const [from, to]: Vec3[] = [[-0.53, 0.05, 0.27], [cx - 0.1, deck + 0.17, cz + 0.06]];
  return {
    base: (b) => {
      bed(b, (a) => 0.67 + 0.012 * Math.sin(a * 2 + 2), { ...DRESS, floor: '#a59c92', tufts: 3, drifts: [[0.62, -0.05, 0.06]] });
      crag(b, -0.2, -0.52, 0.21, 0.86, { steps: 4, slim: 0.45 });
      crag(b, 0.22, -0.53, 0.2, 0.62, { steps: 3, slim: 0.45 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // Le fourneau de granit, carré, cerclé de fer, qui se resserre jusqu'au gueulard.
        granite(b, sw, sd, -0.02, sh, { share: 0.6 });
        walls(b, sw, sd, (_, side) => { if (side) vaulted(b, 0, 0.05, 0.075, 0.09, 0.004, { n: 7, w: 0.034, deep: 0.03, colors: [PALE, ...GRANITE] }); });
        b.use(PALE, { vary: 0.02, snow: 0.7 });
        loft(b, oblong(sw, sd, 0.012), [[0, sh - 0.02], [0.024, sh - 0.006], [0.024, sh + 0.016], [-0.02, sh + 0.024]]);
        const [w1, d1] = [sw - 0.03, sd - 0.03];
        b.use(GRANITE[1], { vary: 0.015, snow: 0.25 });
        loft(b, oblong(w1, d1, 0.01), [[0, sh], [-pull(deck), deck]], false);
        walls(b, w1, d1, (len, side) => {
          const s = pan([-len / 2, sh + 0.02, 0], [len / 2, sh + 0.02, 0], [len / 2 - pull(deck), deck, -pull(deck)], [-len / 2 + pull(deck), deck, -pull(deck)]);
          if (side !== 2) blocks(b, s, 12, 0.11, (_, k) => b.use(GRANITE[(k + side) % 3], { vary: 0.05, snow: 0.25 }), { depth: 0.009, share: 0.2, gap: 0.02 });
          b.use(PALE, { vary: 0.03, snow: 0.3 });
          bar(b, over(s, 0, 0, -0.006), over(s, 0, 1, -0.006), 0.05, 0.05);
          // La bande peinte, trois losanges clairs par face.
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).face([over(s, -0.02, 0.47, 0.018), over(s, 1.02, 0.47, 0.018), over(s, 1.02, 0.67, 0.018), over(s, -0.02, 0.67, 0.018)]);
          b.use(CREAM, { vary: 0, snow: 0.3 });
          for (const u of [0.2, 0.5, 0.8]) b.face([over(s, u, 0.49, 0.022), over(s, u + 0.11, 0.57, 0.022), over(s, u, 0.65, 0.022), over(s, u - 0.11, 0.57, 0.022)]);
        });
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const v of [0.2, 0.46, 0.68, 0.93]) { const y = lerp(sh + 0.02, deck, v); loft(b, oblong(w1, d1, 0.01), [[-pull(y), y - 0.012], [0.022 - pull(y), y - 0.01], [0.022 - pull(y), y + 0.01], [-pull(y), y + 0.012]], false); }
      });
      // Le plan incliné repose sur des piles de granit, comme un viaduc.
      for (const f of [0.26, 0.44, 0.62]) {
        const p = along(from, to, f);
        const h = p[1] - 0.07 - f * 0.09;
        b.move(p[0], 0, p[2], () => b.turn(0.72, () => {
          b.use(GRANITE[1], { vary: 0.02, snow: 0.25 });
          loft(b, oblong(0.09, 0.12, 0.008), [[0.022, -0.2], [0.022, 0.05], [0.012, 0.06], [-0.004, h]], false);
          walls(b, 0.09, 0.12, (len, k) => blocks(b, sheer(len, 0.07, h - 0.02), Math.max(1, Math.round(h / 0.08)), 0.07, (_, q) => b.use(GRANITE[(k + q) % 3], { vary: 0.05, snow: 0.2 }), { depth: 0.006, share: 0.45 }));
          b.use(PALE, { vary: 0.02, snow: 0.7 }).move(0, h - 0.004, 0, () => b.box(0.12, 0.026, 0.15, { bevel: 0.006 }));
        }));
      }
      // Une cheminée de granit pour les fumées, et le tuyau de cuivre qui l'alimente.
      b.move(0.41, 0, -0.32, () => {
        granite(b, 0.17, 0.17, -0.02, 0.94, { share: 0.45, chain: false, foot: 0.03 });
        b.use(PALE, { vary: 0.02, snow: 0.8 });
        loft(b, oblong(0.17, 0.17, 0.01), [[0, 0.9], [0.026, 0.92], [0.026, 0.95], [-0.03, 0.955], [-0.035, 0.85]], false);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        loft(b, oblong(0.17, 0.17, 0.01), [[0, 0.74], [0.011, 0.744], [0.011, 0.82], [0, 0.824]], false);
        b.use('#2b2422', { vary: 0, snow: 0 }).face([[-0.06, 0.9, 0.06], [0.06, 0.9, 0.06], [0.06, 0.9, -0.06], [-0.06, 0.9, -0.06]]);
      });
      b.use(COPPER, { vary: 0.02, snow: 0.5 });
      b.tube([[0.04, 1.375, -0.14], [0.17, 1.385, -0.2], [0.27, 1.34, -0.25], [0.32, 1.2, -0.28], [0.33, 0.7, -0.3], [0.37, 0.62, -0.31]], [0.026, 0.028, 0.028, 0.028, 0.028, 0.028], 7);
      b.tube([[0.41, 0.3, -0.24], [0.3, 0.42, -0.16], [cx + 0.18, 0.46, cz]], 0.024, 6);
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        b.use(PALE, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(0.4, 0.38, 0.02), [[-0.06, deck - 0.07], [0, deck - 0.02], [0, deck + 0.006], [-0.006, deck + 0.012]]);
        const [x, z, y] = [0.185, 0.175, deck + 0.012];
        railing(b, [[-x, y, -z], [x, y, -z], [x, y, z], [-0.02, y, z]], 0.09, 0.095);
        b.use(GRANITE[0], { vary: 0.02, snow: 0.3 }).lathe([[0.125, deck + 0.01], [0.115, deck + 0.05], [0.115, deck + 0.165]], 16);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.113, deck + 0.155], [0.14, deck + 0.17], [0.14, deck + 0.205], [0.106, deck + 0.212], [0.1, deck + 0.12]], 16);
        embers(b, 0.104, deck + 0.165);
      });
      // La maison du souffle, contre le rocher : redents et ardoise.
      b.move(-0.4, 0, -0.27, () => {
        granite(b, 0.27, 0.28, -0.02, 0.34, { share: 0.4, chain: false });
        walls(b, 0.27, 0.28, (_, side) => b.move(0, 0.12, 0.004, () => sash(b, 0.08, 0.15, { frame: PALE, round: true, lit: side !== 1, bars: [1, 1], edge: 0.016 })), [0, 3]);
        for (const s of [-1, 1]) b.move(0, 0, s * 0.125, () => redents(b, 0.28, 0.33, 0.6, 0.04, 4));
        b.turn(Math.PI / 2, () => { for (const s of slopes(0.22, 0.27, 0.34, 0.56, 0)) slated(b, s, 5, 0.06, 3); });
      });
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      gaslight(b, -0.27, 0.53, 0.3);
      b.move(0.24, 0.03, 0.57, () => b.turn(0.1, () => { for (const [x, y] of [[-0.03, 0], [0.03, 0], [0, 0.03]] as const) b.use('#d9a06a', { vary: 0.05, snow: 0.2, glow: 1 }).move(x, y, 0, () => b.box(0.052, 0.03, 0.11, { bevel: 0.006, taper: 0.76 })); }));
    },
  };
};

const smelter5: (plain: Craft) => Partial<Craft> = (plain) => {
  // Le barrage : une voûte de béton entre deux rochers, la retenue derrière ; c'est lui qui donne l'éclair du four.
  const [crest, half] = [0.86, 0.46];
  const dam: Spot = (u, v) => { const a = (u - 0.5) * 2; return [a * half * (1 - 0.1 * (1 - v)), v * crest, -0.42 - 0.13 * (1 - a * a) - 0.05 * v + 0.11 * (1 - v) ** 2]; };
  const lip = (u: number, back = 0): Vec3 => { const p = dam(u, 1); return [p[0], p[1], p[2] - back]; };
  return {
    base: (b) => {
      deck(b, (a) => 0.665 + 0.01 * Math.sin(a * 3), 0.0001, [[-0.55, 0.0, 0.07], [0.6, -0.1, 0.07]]);
      crag(b, -0.48, -0.35, 0.2, 1.12, { steps: 4, slim: 0.42 });
      crag(b, 0.49, -0.38, 0.19, 0.96, { steps: 4, slim: 0.42 });
      b.use(CONCRETE, { vary: 0.01, snow: 0.6 }).move(0.13, 0, 0.08, () => b.lathe([[0.27, -0.2], [0.27, 0.036], [0.255, 0.05], [0, 0.052]], 24));
      // La retenue.
      const n = 8;
      b.use('#79c6dc', { glow: 1, vary: 0.02, snow: 0 });
      for (let k = 0; k < n; k++) { const [p, q] = [lip(k / n), lip((k + 1) / n)]; b.face([[p[0], 0.8, p[2]], [q[0], 0.8, q[2]], [q[0] * 0.85, 0.8, -0.64], [p[0] * 0.85, 0.8, -0.64]]); }
      b.use(CLIFF[0], { vary: 0.05, snow: 1 });
      for (let k = 0; k < 4; k++) crag(b, -0.24 + k * 0.16, -0.65, 0.11, 0.84 + (k % 2) * 0.08, { steps: 2, slim: 0.3, sides: 6 });
    },
    walls: (b) => {
      const n = 12;
      const band = (j: number): boolean => j === 6;
      shell(b, dam, n, 8, 0.06, (i, j) => (band(j) ? (i % 2 ? cream(b, 0) : team(b, 0)) : b.use(j % 2 ? CONCRETE : '#dad4c8', { vary: 0.012, snow: 0.35 })), () => b.use(CONCRETE, { vary: 0, snow: 0 }), () => b.use(CONCRETE, { vary: 0, snow: 0.9 }));
      // Le chemin de crête et ses lampes.
      b.use(SHELLAC, { vary: 0, snow: 0.9 });
      for (let k = 0; k < n; k++) { const [p, q, r, s] = [lip(k / n, -0.035), lip((k + 1) / n, -0.035), lip((k + 1) / n, 0.07), lip(k / n, 0.07)]; const y = crest + 0.02; b.face([p, q, r, s].map((c): Vec3 => [c[0], y, c[2]])).face([[p[0], y - 0.035, p[2]], [q[0], y - 0.035, q[2]], [q[0], y, q[2]], [p[0], y, p[2]]]); }
      railing(b, Array.from({ length: 7 }, (_, k) => { const p = lip(k / 6, -0.03); return [p[0], crest + 0.02, p[2]] as Vec3; }), 0.07, 0.08, CHROME);
      // Le déversoir : l'eau tombe en nappe jusqu'au bassin.
      const fall = (u: number, v: number): Vec3 => over(dam, 0.36 + (u - 0.5) * lerp(0.2, 0.13, v), v, 0.02);
      for (let k = 0; k < 3; k++) for (let j = 0; j < 6; j++) b.use(k === 1 ? '#f2fbfd' : '#9ed8e8', { glow: 1, vary: 0.03, snow: 0 }).face([fall(k / 3, j / 6.3), fall((k + 1) / 3, j / 6.3), fall((k + 1) / 3, (j + 1) / 6.3), fall(k / 3, (j + 1) / 6.3)]);
      b.use(CONCRETE, { vary: 0, snow: 0.5 }).move(-0.17, 0, -0.26, () => loft(b, oblong(0.28, 0.2, 0.05, 2), [[0, -0.1], [0, 0.08], [-0.02, 0.085], [-0.025, 0.05]], false));
      b.use('#79c6dc', { glow: 1, vary: 0, snow: 0 }).move(-0.17, 0.062, -0.26, () => b.face(oblong(0.24, 0.16, 0.04, 2).map(([x, z]): Vec3 => [x, 0, z])));
      for (let k = 0; k < 5; k++) b.use('#ffffff', { glow: 1, vary: 0, snow: 0 }).move(-0.235 + k * 0.035, 0.07, -0.32 + (k % 2) * 0.03, () => b.ball(0.03, 0.022, 0.026, { detail: 0 }));
      // L'éclair, sur son disque de menthe.
      b.move(-0.36, 0.46, -0.31, () => b.turn(0.35, () => b.pitch(-0.12, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        puck(b, 0.105, 0.05, 20);
        b.use(MINT, { vary: 0, snow: 0.2 });
        puck(b, 0.092, 0.058, 20);
        b.use('#ffd24a', { glow: 2, vary: 0, snow: 0 });
        for (const s of [1, -1]) b.roll(s > 0 ? 0 : Math.PI, () => b.face([[-0.034, -0.012, 0.031], [0.012, -0.012, 0.031], [0.036, 0.072, 0.031], [-0.004, 0.072, 0.031]]));
      })));
    },
    roof: (b) => {
      // L'usine au pied du barrage : pierre plate, bandeau de verre, dalle en porte-à-faux sous la neige.
      b.move(0.36, 0, -0.22, () => {
        const [w, d] = [0.38, 0.22];
        walls(b, w, d, (len) => flagstones(b, len + 0.016, -0.02, 0.28));
        b.use(LAMP, { glow: 2, vary: 0.03, snow: 0 });
        loft(b, oblong(w - 0.03, d - 0.03, 0.01), [[0, 0.28], [0, 0.38]], false);
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        for (let k = 0; k < 6; k++) b.move((k / 5 - 0.5) * (w - 0.03), 0.28, d / 2 - 0.012, () => b.box(0.012, 0.1, 0.014, { bevel: 0 }));
        b.move(0, 0, 0.03, () => {
          b.use(CONCRETE, { vary: 0, snow: 0.9 });
          loft(b, oblong(w + 0.12, d + 0.14, 0.03, 2), [[-0.03, 0.372], [0, 0.385], [0, 0.42], [-0.01, 0.426]]);
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 });
          loft(b, oblong(w + 0.12, d + 0.14, 0.03, 2), [[0, 0.392], [0.006, 0.394], [0.006, 0.413], [0, 0.415]], false);
          b.use(SNOW, { vary: 0.01, snow: 1 });
          loft(b, oblong(w + 0.06, d + 0.08, 0.06, 2), [[0, 0.424], [0, 0.448], [-0.03, 0.466]]);
        });
      });
      // Les conduites forcées, du barrage à l'usine.
      for (const x of [0.24, 0.35]) {
        const top = over(dam, 0.5 + x * 1.0, 0.8, 0.0);
        const path: Vec3[] = [top, [top[0], top[1] - 0.02, top[2] + 0.06], [x + 0.02, 0.5, -0.36], [x + 0.03, 0.44, -0.33]];
        b.use(MUSTARD, { vary: 0.01, snow: 0.6 }).tube(path, 0.036, 8);
        b.use(SHELLAC, { vary: 0, snow: 0.6 }).tube([along(path[1], path[2], 0.4), along(path[1], path[2], 0.52)], 0.044, 8);
      }
      // Le pylône, au plus haut, porte le courant.
      b.move(-0.45, 1.12, -0.42, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.3 });
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * 0.05, -0.1, z * 0.05], [x * 0.012, 0.22, z * 0.012]], 0.007, 4);
        for (const [y, l] of [[0.12, 0.11], [0.2, 0.08]] as const) { b.tube([[-l, y, 0], [l, y, 0]], 0.008, 4); for (const s of [-1, 1]) b.move(s * l, y - 0.035, 0, () => { b.use(MINT, { vary: 0, snow: 0.2 }).lathe([[0.014, 0], [0.018, 0.012], [0.012, 0.03]], 7); b.use(SHELLAC, { vary: 0, snow: 0.3 }); }); }
        b.move(0, 0.26, 0, () => starburst(b, 0.07, 10));
      });
      b.use('#4d5a5e', { vary: 0, snow: 0.2 });
      for (const s of [-1, 1]) b.tube(Array.from({ length: 7 }, (_, k): Vec3 => { const f = k / 6; return [lerp(-0.45 + s * 0.11, 0.13 + s * 0.04, f), lerp(1.2, 0.72, f) - Math.sin(f * Math.PI) * 0.1, lerp(-0.42, 0.06, f)]; }), 0.005, 3);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      for (const [x, z, s] of [[-0.18, 0.42, 0.07], [-0.6, 0.12, 0.05], [0.62, 0.05, 0.06]] as const) drift(b, x, 0.035, z, s);
      skis(b, -0.6, -0.08, 0.7);
    },
  };
};

const smelter6: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cx, cz] = [-0.05, -0.13];
  const line: Flat[] = [[0.315, 0.05], [0.318, 0.14], [0.295, 0.28], [0.235, 0.46], [0.175, 0.62], [0.145, 0.76], [0.148, 0.84]];
  const radius = (y: number): number => { const k = Math.max(1, line.findIndex((p) => p[1] >= y)); const [p, q] = [line[k - 1], line[k]]; return lerp(p[0], q[0], clamp((y - p[1]) / (q[1] - p[1]), 0, 1)); };
  return {
    base: (b) => {
      perch(b, (a) => 0.665 + 0.012 * Math.sin(a * 3 + 1), [[-0.58, -0.05, 0.05]]);
      // Le rocher tient le ventre du four à pleines mains.
      crag(b, -0.34, -0.36, 0.23, 0.74, { steps: 4, slim: 0.5, green: 0 });
      crag(b, 0.27, -0.42, 0.23, 0.6, { steps: 3, slim: 0.5, green: 0 });
      crag(b, -0.05, -0.5, 0.2, 0.86, { steps: 4, slim: 0.5, green: 0 });
      crag(b, 0.33, -0.12, 0.13, 0.3, { steps: 2, slim: 0.4, green: 0 });
      ceramic(b);
      b.move(cx, 0, cz, () => b.lathe([[0.4, -0.2], [0.4, 0.05], [0.386, 0.064], [0.3, 0.066]], 28));
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      b.use(CERAMIC, { vary: 0, snow: 0.6 }).lathe(line, 28);
      b.use(DEEP, { glow: 1, vary: 0, snow: 0.3 });
      for (const y of [0.075, 0.77]) b.move(0, y, 0, () => b.lathe([[radius(y) - 0.002, 0], [radius(y) + 0.009, 0.004], [radius(y) + 0.009, 0.014], [radius(y) - 0.002, 0.018]], 24));
      b.use('#ff9a2e', { glow: 2, vary: 0, snow: 0 }).move(0, 0.82, 0, () => b.lathe([[0.14, 0], [0.06, 0.03], [0, 0.04]], 14));
      // Le col éclate en géode : sept grands cristaux portent le petit soleil.
      for (let k = 0; k < 7; k++) { const a = ((k + 0.5) / 7) * TAU; crystal(b, [Math.sin(a) * 0.125, 0.8, Math.cos(a) * 0.125], [Math.sin(a) * 0.42, 1, Math.cos(a) * 0.42], 0.05, k % 2 ? 0.3 : 0.37, k % 2 ? ICE : DEEP, k % 2 ? 3 : 1); }
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      const coat: Spot = (u, v) => { const y = lerp(0.3, 0.66, v); return [Math.sin(u * TAU) * radius(y), y, Math.cos(u * TAU) * radius(y)]; };
      tiles(b, coat, { rows: 5, wide: 0.1, tip: 0.6, thick: 0.014, closed: true, under: '#dfe6e6', paint: (row, k) => (row === 4 || (row === 1 && k % 2) ? cream(b, 0) : row ? team(b, 0) : cream(b, 0)) });
      // La couronne : un anneau de céramique, des éclats de glace tout autour, face à la vallée.
      b.move(0, 1.24, 0, () => b.pitch(0.95, () => {
        b.use(CERAMIC, { vary: 0, snow: 0.5 }).lathe([[0.212, -0.018], [0.238, -0.014], [0.238, 0.014], [0.212, 0.018], [0.212, -0.018]], 26);
        for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; crystal(b, [Math.sin(a) * 0.236, 0, Math.cos(a) * 0.236], [Math.sin(a), 0.02, Math.cos(a)], k % 2 ? 0.024 : 0.034, k % 2 ? 0.075 : 0.14, k % 2 ? '#cdeefa' : ICE, k % 2 ? 1 : 3); }
      }));
    }),
    trade: (b) => plain.trade(b),
    decor: (b) => {
      geode(b, -0.42, 0.1, -0.08, 0.24, 5, [-0.4, 0.3]);
      geode(b, 0.4, 0.2, -0.16, 0.22, 5, [0.3, 0.3]);
      windscreen(b, 0.735, 0.56, 0.03, 0.46, 0.085, true);
      windscreen(b, 0.645, 0.57, 0.03, 0.4, 0.08);
    },
  };
};

// --------------------------------------------------------------- tours

/** Se placer sur un cercle, face au dehors ; `u` en tours, 0 devant. */
const round1 = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
/** Un toit de lauzes en pavillon, ses arêtiers de mélèze. */
function pavilion3(b: Builder, w: number, low: number, high: number, rows: number, dye: Lauzes['dye'], width = 0.12): void {
  for (const s of pans(w, 0.03, low, high, 0.03)) {
    lauzes(b, s, { rows, width, dye });
    b.use(LARCH[1], { vary: 0.03, snow: 0.7 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.03)), [0.022, 0.018, 0.014], 5);
  }
}
/** Un fût carré qui s'affine, de `y0` à `y1` : granit lisse, pierres en relief, chaînes claires. Rend le retrait à une hauteur. */
function shaft4(b: Builder, w: number, y0: number, y1: number, thin: number, share = 0.35): (y: number) => number {
  const pull = (y: number): number => (thin * (y - y0)) / (y1 - y0);
  b.use(GRANITE[1], { vary: 0.015, snow: 0.25 });
  loft(b, oblong(w, w, 0.01), [[0.05, -0.3], [0.05, 0.05], [0.03, 0.09], [0, y0], [-thin, y1]], false);
  walls(b, w, w, (len, side) => {
    const s = pan([-len / 2, y0, 0], [len / 2, y0, 0], [len / 2 - thin, y1, -thin], [-len / 2 + thin, y1, -thin]);
    blocks(b, s, Math.round((y1 - y0) / 0.07), 0.11, (_, k) => b.use(GRANITE[(k + side) % 3], { vary: 0.05, snow: 0.25 }), { depth: 0.009, share, gap: 0.02 });
    b.use(PALE, { vary: 0.03, snow: 0.3 });
    bar(b, over(s, 0, 0, -0.012), over(s, 0, 1, -0.012), 0.056, 0.056);
  });
  return pull;
}

const tower2: (plain: Craft) => Partial<Craft> = (plain) => {
  const deck = 1.42;
  const wide = (y: number): number => lerp(0.35, 0.255, clamp(y / 1.32, 0, 1));
  return {
    base: (b) => {
      bed(b, (a) => 0.405 + 0.01 * Math.sin(a * 2 + 1), { width: 0.17, deep: 0.024, tufts: 3, drifts: [[0.28, -0.16, 0.06]] });
      crag(b, -0.23, -0.24, 0.16, 0.92, { steps: 4, slim: 0.5 });
      crag(b, 0.2, -0.28, 0.14, 0.5, { steps: 3, slim: 0.45 });
    },
    // Une tour conique de blocs énormes, sans mortier, coiffée de dalles en encorbellement.
    walls: (b) => {
      courses(b, drum(wide, -0.02, 1.3), { rows: 8, width: 0.2, deep: 0.034, bend: 16, gap: (p) => p[2] > 0 && Math.abs(p[0]) < 0.11 && p[1] < 0.3 });
      b.move(0, 0.03, 0.34, () => {
        for (const s of [-1, 1]) b.use(STONES[s > 0 ? 1 : 3], { vary: 0.03, snow: 0.4 }).move(s * 0.155, -0.15, 0.0, () => b.roll(s * 0.05, () => b.box(0.085, 0.42, 0.13, { bevel: 0.014, taper: 0.88 })));
        b.use(STONES[0], { vary: 0.03, snow: 0.9 }).move(0, 0.265, 0.005, () => b.box(0.43, 0.1, 0.15, { bevel: 0.018, taper: 0.93 }));
        b.use(GILT, METAL).move(0, 0.285, 0.08, () => plate(b, box(0.3, 0.04), 0.006));
        for (let k = 0; k < 5; k++) b.move((k - 2) * 0.064, 0.305, 0.088, () => b.ball(0.012, 0.012, 0.009, { detail: 0 }));
        b.move(0, 0.015, 0.02, () => roundDoor(b, 0.108, { frame: '#5f7f78', sill: STONES[0], step: 0.09 }));
      });
      for (const [u, y] of [[0.0, 0.72], [0.16, 0.98], [0.84, 0.95]] as const) round1(b, u, wide(y) + 0.02, y, () => b.pitch(-0.07, () => { b.use('#2a201b', { snow: 0, vary: 0 }).move(0, 0, 0.006, () => b.box(0.05, 0.13, 0.03, { bevel: 0 })); b.use(STONES[0], { vary: 0.03, snow: 0.6 }).move(0, 0.13, 0.005, () => b.box(0.13, 0.035, 0.05, { bevel: 0.008 })); }));
      for (let k = 0; k < 12; k++) round1(b, k / 12, 0.29, 1.24, () => b.use(STONES[k % 5], { vary: 0.04, snow: 0.3 }).box(0.075, 0.13, 0.13, { bevel: 0.014 }));
      b.use('#a39a8c', { vary: 0.02, snow: 0.7 }).lathe([[0.25, 1.35], [0.355, 1.36], [0.355, deck], [0, deck + 0.004]], 16);
      courses(b, drum(() => 0.35, 1.365, 1.52), { rows: 1, width: 0.15, deep: 0.026, bend: 14 });
      caps(b, (u) => [Math.sin(u * TAU) * 0.335, 1.52, Math.cos(u * TAU) * 0.335], { wide: 0.1, thick: 0.026, width: 0.17 });
      for (let k = 0; k < 6; k++) round1(b, (k + 0.5) / 6, 0.378, 1.445, () => bronzeShield(b, 0.07, 9));
    },
    roof: (b) => {
      for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
        b.use(STONES[x > 0 ? 0 : 3], { vary: 0.03, snow: 0.2 }).move(x * 0.215, deck, z * 0.215, () => b.box(0.075, 0.58, 0.075, { bevel: 0.012, taper: 0.8 }));
        b.use(GILT, METAL).move(x * 0.215, 1.93, z * 0.215, () => loft(b, oblong(0.075, 0.075, 0.01), [[-0.004, 0], [0.008, 0.004], [0.008, 0.03], [-0.004, 0.034]], false));
      }
      b.use(STONES[1], { vary: 0.03, snow: 0.6 });
      for (let q = 0; q < 4; q++) b.turn((q * Math.PI) / 2, () => b.move(0, 1.97, 0.215, () => b.box(0.54, 0.055, 0.1, { bevel: 0.012 })));
      lauzes(b, crown({ rx: 0.42, low: 1.99, high: 2.56, belly: -0.03 }), { rows: 5, width: 0.13, to: 0.9, dye: (row, k) => (row === 3 ? 2 : row === 2 || (row === 1 && k % 2) ? 1 : 0) });
      b.use(GILT, METAL).move(0, 2.48, 0, () => b.lathe([[0.062, 0], [0.066, 0.03], [0.03, 0.06], [0.036, 0.09], [0, 0.12]], 10));
      b.move(0, 2.5, 0.03, () => horns(b, 1.15, '#c98a3c', METAL, 7));
      pennon(b, [0, 2.55, 0], 0.48, 0.013, 0.32);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => heap(b, -0.32, 0.18, 0.065, 5, 0.032, STONES),
  };
};

const tower3: Partial<Craft> = (() => {
  const [w, top, lean] = [0.48, 1.6, 0.035];
  return {
    base: (b) => {
      bed(b, (a) => 0.41 + 0.01 * Math.sin(a * 2 + 1), { width: 0.14, wild: 0.7, tufts: 3, drifts: [[-0.05, -0.36, 0.06]] });
      crag(b, -0.235, -0.22, 0.15, 0.74, { steps: 4, slim: 0.5 });
      crag(b, 0.24, -0.22, 0.14, 0.46, { steps: 3, slim: 0.45 });
    },
    walls: (b) => {
      // Le donjon : la pierre jusqu'au guet, puis une chambre de mélèze qui déborde de partout.
      b.move(0, 0, 0, () => fort(b, w, w, -0.02, top, lean, { rows: 13, width: 0.14, wild: 0.65, deep: 0.02, door: [0, 0.23, 0.31] }));
      const z = (y: number): number => w / 2 - (lean * y) / top;
      b.move(0, 0.05, z(0.1) + 0.012, () => roundDoor(b, 0.112, { frame: STONES[0], sill: STONES[1], metal: '#4a4542', step: 0.09 }));
      b.move(0, 0.92, z(0.95) + 0.014, () => { sash(b, 0.08, 0.15, { frame: STONES[0], lit: true, round: true, bars: [1, 1], edge: 0.02 }); shutters(b, 0.08, 0.13); });
      for (const [side, y, x] of [[1, 0.7, 0.05], [1, 1.2, -0.05], [3, 0.95, 0], [2, 0.8, 0]] as const) b.turn((side * Math.PI) / 2, () => b.move(x, y, z(y) + 0.016, () => sash(b, 0.036, 0.13, { frame: STONES[0], pane: '#33231b', bars: [0, 0] })));
      for (const s of [-1, 1]) b.move(s * 0.15, 1.44, z(1.4) + 0.03, () => hanging(b, 0.1, 0.42));
      // Les corbeaux et la chambre.
      walls(b, w - lean * 2, w - lean * 2, () => { for (const x of [-0.16, 0, 0.16]) b.use(LARCH_DARK, { vary: 0.04, snow: 0.2 }).tube([[x, top - 0.18, 0], [x, top - 0.02, 0.11]], 0.018, 4); });
      b.use(LARCH_DARK, { vary: 0.03, snow: 0.2 }).move(0, top - 0.02, 0, () => b.box(0.63, 0.035, 0.63, { bevel: 0 }));
      planks(b, 0.56, 0.56, top + 0.015, 1.98, 5, { over: 0.03 });
      walls(b, 0.56, 0.56, (_, side) => {
        for (const x of [-0.155, 0, 0.155]) b.move(x, top + 0.17, 0.006, () => { b.use(LARCH[2], { vary: 0.03, snow: 0.2 }); plate(b, box(0.095, 0.13, 0, -0.012), 0.012); b.use(x || side % 2 ? '#33231b' : LAMP, { glow: x || side % 2 ? 0 : 2, vary: 0, snow: 0 }).move(0, 0, 0.0125, () => b.face(box(0.07, 0.106).map(([p, q]): Vec3 => [p, q, 0]))); b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.6 }).move(0, 0.115, 0.018, () => b.pitch(-0.55, () => b.box(0.1, 0.085, 0.012, { bevel: 0 }))); });
      });
    },
    roof: (b) => {
      pavilion3(b, 0.64, 1.95, 2.66, 7, (row, k) => (row === 4 ? 2 : row === 3 || (row === 2 && k % 2) ? 1 : 0), 0.11);
      for (const [q, s] of pans(0.64, 0.03, 1.95, 2.66, 0.03).entries()) { if (q === 3) snowlay(b, s, 0.05, 0.95, 0.0, 0.16, 0.05, 6); for (const u of [0.2, 0.55, 0.85]) { const p = over(s, u, 0.2, 0.055); rock(b, p[0], p[1], p[2], 0.03, pick(b, STONES)); } }
      b.use('#d9a441', { glow: 1, snow: 0.3 }).move(0, 2.64, 0, () => b.lathe([[0.034, -0.03], [0.016, 0.02], [0.03, 0.045], [0.01, 0.07], [0, 0.08]], 8));
      pennon(b, [0, 2.68, 0], 0.4, 0.012, 0.32);
    },
    trade: (b) => {
      // Le grand cor de mélèze : on l'entend d'une vallée à l'autre.
      b.use(LARCH[2], { vary: 0.03, snow: 0.3 }).tube([[0.02, 1.84, 0.18], [0.03, 1.71, 0.36], [0.035, 1.67, 0.415], [0.04, 1.69, 0.46]], [0.012, 0.022, 0.03, 0.05], 8);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).tube([[0.0275, 1.745, 0.312], [0.03, 1.71, 0.36]], [0.025, 0.028], 8);
      b.use(LARCH_DARK, { vary: 0, snow: 0 }).tube([[0.0375, 1.685, 0.445], [0.0405, 1.693, 0.464]], [0.042, 0.046], 8);
    },
    decor: (b) => b.move(0.33, 0.03, 0.12, () => barrel(b, 0.7)),
  };
})();

const tower4: (plain: Craft) => Partial<Craft> = (plain) => {
  const [w, y1, deck, eave] = [0.46, 1.62, 1.72, 2.16];
  return {
    base: (b) => {
      bed(b, (a) => 0.405 + 0.008 * Math.sin(a * 2 + 1), { ...DRESS, rim: 0.06, tufts: 3, drifts: [[0.3, -0.12, 0.05]] });
      crag(b, -0.22, -0.25, 0.15, 0.62, { steps: 3, slim: 0.45 });
      crag(b, 0.22, -0.25, 0.14, 0.42, { steps: 3, slim: 0.45 });
    },
    walls: (b) => {
      const pull = shaft4(b, w, 0.12, y1, 0.07, 0.3);
      const belt = (y: number, h: number, out: number, paint: () => void): void => { paint(); const e = -pull(y); loft(b, oblong(w, w, 0.01), [[e, y - 0.012], [e + out, y], [e + out, y + h], [e, y + h + 0.014]], false); };
      // Une grande arche aveugle par face, comme une pile de viaduc, vitrée de bas en haut.
      walls(b, w, w, (_, side) => {
        const lean = 0.07 / (y1 - 0.12);
        const low = side ? 0.2 : 0.46;
        b.move(0, low, -pull(low), () => b.pitch(-lean, () => {
          vaulted(b, 0, 0, 0.075, 1.2 - low, 0.006, { n: 7, w: 0.036, deep: 0.036, colors: [PALE, ...GRANITE], inside: side % 2 ? GLASS : LAMP, glow: side % 2 ? 1 : 2 });
          b.use(IRON, { vary: 0, snow: 0.1 });
          b.move(0, 0, 0.012, () => { timber(b, 0, 0, 0, 1.27 - low, 0.01, 0.01); for (let k = 1; k < 7; k++) timber(b, -0.075, (k * (1.2 - low)) / 6.4, 0.075, (k * (1.2 - low)) / 6.4, 0.009, 0.01); });
        }));
      });
      for (const y of [0.4, 1.32]) belt(y, 0.03, 0.026, () => b.use(PALE, { vary: 0.02, snow: 0.8 }));
      belt(1.38, 0.13, 0.016, () => b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }));
      walls(b, w, w, () => { for (const x of [-0.12, 0, 0.12]) b.use(CREAM, { vary: 0, snow: 0.2 }).move(x, 1.445, 0.022 - pull(1.445), () => b.face([[0, -0.045, 0], [0.036, 0, 0], [0, 0.045, 0], [-0.036, 0, 0]])); });
      b.move(0, 0.07, w / 2 + 0.03, () => roundDoor(b, 0.108, { frame: PALE, sill: GRANITE[2], metal: '#d9a441', step: 0.1 }));
      // La galerie : des consoles de pierre, un plancher carré, une rambarde de fonte.
      walls(b, w - 0.14, w - 0.14, () => { for (const x of [-0.12, 0.12]) b.use(PALE, { vary: 0.03, snow: 0.3 }).move(x, y1 - 0.12, 0, () => b.turn(-Math.PI / 2, () => b.slab([[0, 0], [0.04, 0], [0.13, 0.12], [0.13, 0.17], [0, 0.17]], 0.045))); });
      b.use(PALE, { vary: 0.02, snow: 0.7 });
      loft(b, oblong(0.6, 0.6, 0.02), [[-0.03, deck - 0.055], [0.01, deck - 0.03], [0.01, deck], [0, deck + 0.012]]);
      const e = 0.285;
      railing(b, [[-e, deck + 0.01, e], [e, deck + 0.01, e], [e, deck + 0.01, -e], [-e, deck + 0.01, -e], [-e, deck + 0.01, e]], 0.15, 0.075);
    },
    roof: (b) => {
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (const x of [-1, 1]) for (const q of [-1, 1]) { b.tube([[x * 0.22, deck, q * 0.22], [x * 0.22, eave, q * 0.22]], 0.014, 5); b.tube([[x * 0.22, eave - 0.12, q * 0.22], [x * 0.1, eave - 0.01, q * 0.22]], 0.008, 3); b.tube([[x * 0.22, eave - 0.12, q * 0.22], [x * 0.22, eave - 0.01, q * 0.1]], 0.008, 3); }
      b.use(PALE, { vary: 0.01, snow: 0.3 });
      loft(b, oblong(0.52, 0.52, 0.01), [[0, eave - 0.03], [0.03, eave - 0.012], [0.03, eave + 0.012], [-0.02, eave + 0.02]]);
      // Un toit d'ardoise très raide : la neige n'y tient que dans le pli du bas.
      for (const [k, s] of pans(0.6, 0.05, eave + 0.01, 2.7, 0.07).entries()) {
        slated(b, s, 8, 0.06, 4);
        b.use('#8f979f', { vary: 0.03, snow: 0.9 }).tube([0, 0.4, 0.7, 1].map((v) => over(s, 0, v, 0.012)), 0.013, 4);
        if (k !== 1) snowlay(b, s, 0.03, 0.97, 0.0, 0.17, 0.04, 6);
      }
      b.use(COPPER, { vary: 0.03, snow: 0.8 }).move(0, 2.68, 0, () => b.lathe([[0.045, 0], [0.05, 0.02], [0.02, 0.05], [0.034, 0.075], [0, 0.12]], 9));
      pennon(b, [0, 2.72, 0], 0.36, 0.011, 0.32);
    },
    trade: (b) => {
      plain.trade(b);
      // Le treuil des guetteurs, sa benne.
      b.move(0.27, deck, -0.02, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).tube([[0, 0, 0], [0.01, 0.26, 0], [0.15, 0.3, 0.02]], [0.013, 0.012, 0.01], 5);
        b.use('#4a4542', { snow: 0 }).tube([[0.15, 0.3, 0.02], [0.15, -0.28, 0.02]], 0.005, 3);
        b.move(0.15, -0.28, 0.02, () => skip(b, 0.72, GRANITE));
      });
    },
    decor: (b) => {
      gaslight(b, 0.3, 0.24, 0.28);
      crate(b, -0.31, 0.03, 0.17, 0.1, 0.085, 0.09, { yaw: 0.4 });
    },
  };
};

const tower5: (plain: Craft) => Partial<Craft> = (plain) => {
  const [w, d, y0, y1] = [0.66, 0.5, 1.53, 1.81];
  return {
    base: (b) => {
      deck(b, (a) => 0.405 + 0.006 * Math.sin(a * 3), 0.86, [[0.33, -0.16, 0.06], [-0.3, 0.2, 0.06]]);
      crag(b, -0.22, -0.28, 0.15, 0.44, { steps: 3, slim: 0.4 });
      crag(b, 0.22, -0.3, 0.13, 0.3, { steps: 2, slim: 0.4 });
    },
    walls: (b) => {
      // Un pilier de pierre plate, pincé entre deux voiles de béton qui s'ouvrent pour porter la cabine.
      b.move(0, 0, -0.02, () => walls(b, 0.22, 0.27, (len) => flagstones(b, len + 0.012, -0.02, 1.46, 0, 0.1)));
      for (const s of [-1, 1]) b.move(s * 0.135, 0, -0.02, () => {
        b.use(CONCRETE, { vary: 0.008, snow: 0.6 }).turn(-Math.PI / 2, () => b.slab([[-0.23, -0.2], [0.23, -0.2], [0.17, 0.3], [0.14, 0.9], [0.17, 1.25], [0.26, 1.5], [-0.26, 1.5], [-0.17, 1.25], [-0.14, 0.9], [-0.17, 0.3]], 0.05));
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 });
        for (const q of [-1, 1]) b.turn((q * Math.PI) / 2, () => b.move(0, 0, 0.0265, () => { if (q === s) for (let k = 0; k < 4; k++) b.face([[-0.1, 0.5 + k * 0.17, 0], [0.1, 0.5 + k * 0.17, 0], [0.1, 0.59 + k * 0.17, 0], [-0.1, 0.59 + k * 0.17, 0]]); }));
      });
      b.move(0, 0.04, 0.125, () => roundDoor(b, 0.105, { frame: SHELLAC, sill: SHELLAC, leaf: porthole(b, 0.105, SHELLAC, LAMP, 2) }));
      // La cabine en porte-à-faux : deux dalles, un bandeau de verre, la coursive.
      b.use(CONCRETE, { vary: 0.008, snow: 0.5 });
      loft(b, oblong(w + 0.1, d + 0.12, 0.05, 2), [[-0.09, y0 - 0.08], [0, y0 - 0.02], [0, y0], [-0.004, y0 + 0.004]]);
      b.use(SEA, { glow: 1, vary: 0, snow: 0 });
      loft(b, oblong(w - 0.02, d - 0.02, 0.01), [[0, y0], [0.02, y1 + 0.02]], false);
      walls(b, w, d, (len, side) => {
        const n = side % 2 ? 4 : 6;
        for (let k = 0; k < n; k++) {
          const [x0, x1] = [(k / n - 0.5) * (len - 0.03), ((k + 1) / n - 0.5) * (len - 0.03)];
          const kind = [0, 2, 0, 1, 0, 2, 0][(k + side * 2) % 7];
          b.use([SEA, TEAK, LAMP][kind], { glow: kind === 2 ? 2 : kind ? 0 : 1, vary: 0.03, snow: 0 }).face([[x0, y0, -0.006], [x1, y0, -0.006], [x1, y1, 0.014], [x0, y1, 0.014]]);
          b.use(SHELLAC, { vary: 0, snow: 0.2 });
          bar(b, [x0, y0, -0.002], [x0, y1, 0.018], 0.014, 0.018);
        }
      });
      const [x, z] = [w / 2 + 0.04, d / 2 + 0.05];
      railing(b, [[-x, y0, z], [x, y0, z], [x, y0, -z], [-x, y0, -z], [-x, y0, z]], 0.08, 0.13, CHROME);
    },
    roof: (b) => {
      b.use(CONCRETE, { vary: 0, snow: 0.9 });
      loft(b, oblong(w + 0.14, d + 0.14, 0.05, 2), [[-0.03, y1 + 0.002], [0, y1 + 0.016], [0, y1 + 0.07], [-0.01, y1 + 0.078]]);
      const n = 26;
      const edge = oblong(w + 0.14, d + 0.14, 0.05, 2);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 });
      loft(b, edge, [[0, y1 + 0.022], [0.007, y1 + 0.025], [0.007, y1 + 0.06], [0, y1 + 0.063]], false);
      for (let k = 0; k < n / 2; k++) b.use(CREAM, { vary: 0, snow: 0.5 }).move((k - 6) * 0.06, y1 + 0.0425, (d + 0.14) / 2 + 0.0085, () => b.face([[-0.016, -0.0165, 0], [0.016, -0.0165, 0], [0.016, 0.0165, 0], [-0.016, 0.0165, 0]]));
      b.use(SNOW, { vary: 0.01, snow: 1 });
      loft(b, oblong(w + 0.06, d + 0.06, 0.08, 2), [[0, y1 + 0.075], [0.005, y1 + 0.1], [-0.02, y1 + 0.115], [-0.06, y1 + 0.12]]);
      plain.roof(b);
    },
    trade: (b) => {
      plain.trade(b);
      // Le téléphérique s'arrête ici : un câble de chaque côté, une cabine à quai.
      for (const s of [-1, 1]) {
        const at = (z: number): Vec3 => [s * 0.355, 1.4 + (s > 0 ? 0.06 : -0.06) * (z / 0.3), z];
        b.use(CONCRETE, { vary: 0, snow: 0.6 }).move(0, 0, 0, () => bar(b, [s * 0.14, 1.36, -0.02], [s * 0.34, 1.47, -0.02], 0.05, 0.07));
        b.use('#4d5a5e', { vary: 0, snow: 0.3 }).tube([at(-0.32), at(0), at(0.32)], 0.007, 4);
        for (const z of [-0.24, 0.24]) b.move(at(z)[0], at(z)[1] + 0.02, z, () => b.pitch(0, () => b.roll(Math.PI / 2, () => { b.use(MUSTARD, { vary: 0, snow: 0.2 }).lathe([[0, -0.012], [0.034, -0.012], [0.026, 0], [0.034, 0.012], [0, 0.012]], 10); })));
        const z = s > 0 ? 0.13 : 0.02;
        b.move(...at(z), () => gondola(b, 1.02, s > 0));
      }
    },
    decor: (b) => {
      skis(b, 0.3, 0.2, -0.5);
      b.move(-0.28, 0.036, 0.22, () => b.turn(0.5, () => b.size(0.7, 0.7, 0.7, () => groomer(b))));
    },
  };
};

const tower6: (plain: Craft) => Partial<Craft> = (plain) => {
  const [deckY, r] = [1.62, 0.25];
  const dome = cupola(r, 0.42, deckY + 0.03);
  return {
    base: (b) => {
      perch(b, (a) => 0.405 + 0.006 * Math.sin(a * 3 + 1));
      crag(b, -0.2, -0.22, 0.19, 0.86, { steps: 4, slim: 0.5, green: 0 });
      crag(b, 0.22, -0.19, 0.17, 0.56, { steps: 3, slim: 0.5, green: 0 });
    },
    walls: (b) => {
      // L'aiguille : la roche seule jusqu'aux nuages, trois bagues de céramique la retiennent.
      crag(b, 0, -0.03, 0.29, 0.72, { sides: 9, steps: 3, slim: 0.25, green: 0, frost: 0.3 });
      crag(b, 0.0, -0.04, 0.225, 1.68, { sides: 8, steps: 5, slim: 0.36, foot: 0.55, green: 0, frost: 0.35 });
      for (const [y, q] of [[0.7, 0.262], [1.03, 0.222]] as const) b.move(0, y, -0.035, () => b.roll(0.06, () => {
        ceramic(b);
        b.lathe([[q - 0.05, -0.05], [q, -0.02], [q + 0.03, 0], [q + 0.03, 0.03], [q - 0.05, 0.034]], 22);
        b.use(DEEP, { glow: 1, vary: 0, snow: 0.3 }).lathe([[q + 0.03, 0.008], [q + 0.037, 0.012], [q + 0.037, 0.02], [q + 0.03, 0.024]], 22);
      }));
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.02; const q = lerp(0.18, 0.15, v); return [-Math.sin(a) * q, 0.045 + Math.cos(a) * (q + 0.07), lerp(0.375, 0.14, v) - Math.cos(a) * 0.02 * (1 - v)]; };
      shell(b, hood, 10, 2, 0.02, () => ceramic(b), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
      b.move(0, 0.05, 0.3, () => roundDoor(b, 0.105, { frame: '#d3e4ea', sill: CLIFF[2], deep: 0.03, step: 0.08, leaf: porthole(b, 0.105, GOLD, ICE, 3) }));
      // La vigie, posée sur la pointe.
      ceramic(b);
      b.lathe([[0.1, 1.42], [0.2, 1.52], [0.34, deckY - 0.03], [0.35, deckY], [0.34, deckY + 0.016], [0.2, deckY + 0.02]], 26);
      b.use(CERAMIC, { vary: 0, snow: 0.9 }).lathe(turned(dome, 0, 0.985, 8), 24);
      for (let k = 0; k < 8; k++) porto(b, dome, (k + 0.5) / 8, 0.36, 0.052, k % 3 === 1);
    },
    roof: (b) => {
      tiles(b, dome, { rows: 2, from: 0.56, to: 0.84, wide: 0.07, tip: 0.6, thick: 0.014, closed: true, under: '#dfe6e6', paint: (row, k) => (row || k % 2 ? team(b, 0) : cream(b, 0)) });
      // Le cristal du phare : il boit le soleil des cimes et le rend la nuit.
      b.use('#d3e4ea', { vary: 0, snow: 0.6 }).move(0, 2.04, 0, () => b.lathe([[0.1, 0], [0.095, 0.03], [0.06, 0.045], [0, 0.047]], 16));
      geode(b, 0, 2.08, 0, 0.5, 7);
      b.move(0, 2.24, 0, () => b.roll(0.08, () => b.pitch(0.1, () => halo(b, 0.3, 0.045, 18))));
      pennon(b, [0, 2.5, 0], 0.48, 0.009, 0.3);
    },
    trade: (b) => {
      plain.trade(b);
      for (let k = 0; k < 5; k++) windscreen(b, k / 5 + 0.13, 0.315, deckY + 0.01, 0.24, 0.07, k % 2 === 0);
    },
    decor: (b) => {
      geode(b, -0.3, 0.05, 0.12, 0.2, 5, [-0.3, 0.3]);
      geode(b, 0.3, 0.05, 0.14, 0.15, 4, [0.3, 0.3]);
      geode(b, -0.17, 0.72, 0.06, 0.18, 4, [-0.4, 0.4]);
    },
  };
};

// --------------------------------------------------------------- camps

/** La place de l'abri, et celle de la cible. */
const [TX, TZ] = [-0.15, -0.19];
const CAMP: Reach = (a) => 0.7 + 0.025 * Math.sin(a * 2 + 1.4);
/** Des flèches plantées, le nez vers -z, la penne vers +z. */
function arrows(b: Builder, spots: ReadonlyArray<Flat>, vane: string = CREAM): void {
  for (const [x, y] of spots) {
    const tail: Vec3 = [x * 1.4, y * 1.4 + 0.05, 0.22];
    b.use(WOOD_PALE, { vary: 0.05, snow: 0.2 }).tube([[x, y, 0.01], tail], 0.008, 4);
    const m = along([x, y, 0.01], tail, 0.66);
    for (const q of [0.4, 2.5, 4.6]) b.use(vane, { vary: 0.02 }).blade(m, [Math.cos(q) * 0.45, Math.sin(q) * 0.45, 1], 0.08, 0.034, [Math.sin(q), -Math.cos(q), 0]);
  }
}
/** Un carquois plein, debout. */
function quiver(b: Builder, s = 1, hide = '#a97848'): void {
  b.size(s, s, s, () => {
    b.use(hide, { vary: 0.03, snow: 0.2 }).lathe([[0, 0], [0.028, 0], [0.04, 0.15], [0.028, 0.15]], 8);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).lathe([[0.034, 0.07], [0.04, 0.074], [0.042, 0.1], [0.037, 0.104]], 8);
    for (let k = 0; k < 5; k++) { const a = k * 1.26; const top: Vec3 = [Math.cos(a) * 0.036, 0.26, Math.sin(a) * 0.036]; b.use(WOOD_PALE, { vary: 0.05 }).tube([[Math.cos(a) * 0.015, 0.1, Math.sin(a) * 0.015], top], 0.006, 3); if (k % 2) cream(b); else team(b); b.blade([top[0] * 0.8, 0.21, top[2] * 0.8], [top[0] * 2, 1, top[2] * 2], 0.07, 0.03, [Math.sin(a), 0, -Math.cos(a)]); }
  });
}
/** Un aigle, les ailes grandes ouvertes, face à +z. */
function eagle(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    const [back, dark] = ['#6d4a34', '#4b3326'];
    b.use(back, { vary: 0.03, snow: 0.3 }).move(0, 0.07, 0, () => b.pitch(-0.5, () => b.ball(0.036, 0.07, 0.036, { detail: 1 })));
    for (const q of [-1, 0, 1]) b.use(q ? back : dark, { vary: 0.05, snow: 0.4 }).blade([q * 0.01, 0.035, -0.035], [q * 0.25, -0.6, -0.8], 0.13, 0.055, [0, 0.7, -0.7]);
    for (const q of [-1, 1]) for (let k = 0; k < 6; k++) { const a = 0.85 - k * 0.2; b.use(k % 2 ? back : dark, { vary: 0.05, snow: 0.4 }).blade([q * (0.02 + k * 0.006), 0.095 - k * 0.006, -0.012], [q * Math.cos(a), Math.sin(a) * 0.8, -0.2], 0.27 - k * 0.024, 0.07, [0, 0.35, 1]); }
    b.use('#fbf5e8', { vary: 0.02, snow: 0.3 }).move(0, 0.14, 0.03, () => b.ball(0.03, 0.03, 0.034, { detail: 1 }));
    b.use('#eeb03c', { snow: 0 }).tube([[0, 0.143, 0.055], [0, 0.137, 0.08], [0, 0.116, 0.084]], [0.014, 0.011, 0.002], 5);
    for (const q of [-1, 1]) b.use('#2a2320', { snow: 0 }).move(q * 0.021, 0.15, 0.05, () => b.ball(0.006, 0.007, 0.006, { detail: 0 }));
    for (const q of [-1, 1]) b.use('#eeb03c', { snow: 0 }).tube([[q * 0.014, 0.03, 0.01], [q * 0.016, 0, 0.02]], 0.008, 4);
  });
}

const camp2: Partial<Craft> = (() => {
  // Un abri sous roche : la falaise fait le mur du fond, une peau immense fait le reste.
  const sail = pan([-0.68, 0.4, 0.2], [0.24, 0.4, 0.38], [0.08, 1.14, -0.36], [-0.32, 1.2, -0.34], 0.12);
  const HIDE = ['#e2c08f', '#d1a871', '#eccfa3'] as const;
  return {
    base: (b) => {
      bed(b, CAMP, { width: 0.19, deep: 0.028, slabs: 4, drifts: [[0.52, -0.34, 0.08], [-0.6, -0.1, 0.06]] });
      crag(b, -0.14, -0.46, 0.27, 1.3, { steps: 5, slim: 0.55 });
      crag(b, -0.46, -0.35, 0.21, 0.86, { steps: 4, slim: 0.5 });
      crag(b, 0.2, -0.5, 0.2, 0.74, { steps: 3, slim: 0.5 });
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      // Un cercle de pierres levées coupe le vent.
      courses(b, arc(0.44, -0.02, 0.42, 0.3, 0.07, 0.36), { rows: 3, width: 0.16, deep: 0.03, bend: 6 });
      courses(b, arc(0.36, -0.02, 0.36, 0.3, 0.36, 0.07), { rows: 3, width: 0.17, deep: 0.02, bend: 6 });
      caps(b, (u) => { const a = lerp(0.07, 0.36, u) * TAU; return [Math.sin(a) * 0.39, 0.3, Math.cos(a) * 0.39]; }, { wide: 0.13, thick: 0.03, width: 0.16 });
      courses(b, arc(0.44, -0.02, 0.42, 0.3, 0.68, 0.93), { rows: 3, width: 0.16, deep: 0.03, bend: 6 });
      courses(b, arc(0.36, -0.02, 0.36, 0.3, 0.93, 0.68), { rows: 3, width: 0.17, deep: 0.02, bend: 6 });
      caps(b, (u) => { const a = lerp(0.68, 0.93, u) * TAU; return [Math.sin(a) * 0.39, 0.3, Math.cos(a) * 0.39]; }, { wide: 0.13, thick: 0.03, width: 0.16 });
      b.use('#4a352a', { vary: 0.02, snow: 0 }).move(0, 0.034, 0, () => b.lathe([[0.35, 0], [0, 0.004]], 16));
      for (const u of [0.3, 0.76]) round1(b, u, 0.446, 0.17, () => bronzeShield(b, 0.09, 11));
      // Une couche de fourrures, un feu.
      for (const [x, z, c] of [[-0.18, -0.08, '#8a5b3c'], [0.16, -0.1, '#efe6d6']] as const) b.use(c, { vary: 0.03, snow: 0 }).move(x, 0.05, z, () => b.ball(0.1, 0.03, 0.14, { detail: 1 }));
      firepit(b, 0, 0.1, 0.075);
    }),
    roof: (b) => {
      cloth(b, sail, 8, 6, (i, j) => (j === 1 || j === 2 ? (i % 2 ? cream(b, 0) : team(b, 0)) : b.use(HIDE[(i + (j >> 1)) % 3], { vary: 0.03, snow: 0.7 })));
      teeth(b, sail, 8, 0.075, (i) => (i % 2 ? cream(b, 0.003) : team(b, 0.003)));
      for (const u of [0, 1]) b.use(ROPE, { vary: 0.02, snow: 0.3 }).tube([0, 0.33, 0.66, 1].map((v) => over(sail, u, v, 0.006)), 0.01, 4);
      for (const u of [0.03, 0.5, 0.97]) { const p = sail(u, 0); pole(b, [p[0] * 1.02, -0.15, p[2] + 0.02], [p[0], p[1] + 0.09, p[2] - 0.005], 0.02, WOOD_DARK, { around: 6 }); b.use(GILT, METAL).move(p[0], p[1] + 0.09, p[2] - 0.005, () => b.ball(0.024, 0.026, 0.024, { detail: 0 })); }
      // Les cordes sont nouées à des coins de bronze, plantés dans la roche ; au-dessus, les cornes de l'ancêtre.
      for (const u of [0, 0.5, 1]) { const p = sail(u, 1); b.use(GILT, METAL).tube([[p[0], p[1] - 0.02, p[2] - 0.1], [p[0], p[1] + 0.02, p[2] + 0.03]], 0.018, 5); }
      b.move(-0.12, 1.24, -0.36, () => { b.use('#f0e6d2', { vary: 0.03, snow: 0.4 }).move(0, -0.02, 0.02, () => b.pitch(0.3, () => b.ball(0.05, 0.075, 0.045, { detail: 1 }))); horns(b, 1.45, HORN, undefined, 8); });
      pennon(b, [-0.12, 1.22, -0.48], 0.5, 0.013, 0.34);
    },
    trade: (b) => {
      b.move(0.45, 0, 0.16, () => b.turn(-0.16, () => {
        for (const s of [-1, 1]) pole(b, [s * 0.19, -0.15, 0.07], [s * 0.035, 0.58, -0.05], 0.018, WOOD_DARK, { around: 6 });
        pole(b, [0, -0.15, -0.2], [0, 0.56, -0.055], 0.017, WOOD_DARK, { around: 5 });
        b.move(0, 0.31, 0.05, () => b.pitch(-0.2, () => { bullseye(b, 0.2, { rim: () => b.use(BRONZE, METAL), heart: () => b.use('#f0bd68', METAL) }); arrows(b, [[0.03, -0.02], [-0.1, -0.05], [0.09, 0.08]]); }));
      }));
      // Pas de char sur ces chemins : une chèvre bâtée porte les carquois.
      b.move(-0.4, 0.03, 0.42, () => b.turn(0.75, () => {
        goat(b, '#6d5548', '#e8d9c2', { s: 1.15, quilt: true });
        for (const s of [-1, 1]) b.move(s * 0.115, 0.14, -0.05, () => b.roll(-s * 0.2, () => quiver(b, 0.8)));
      }));
      b.move(0.46, 0, -0.24, () => b.turn(0.3, () => {
        for (const s of [-1, 1]) b.use(STONES[s > 0 ? 0 : 3], { vary: 0.03, snow: 0.3 }).move(s * 0.14, -0.1, 0, () => b.box(0.06, 0.5, 0.06, { bevel: 0.01, taper: 0.8 }));
        b.use(STONES[1], { vary: 0.03, snow: 0.9 }).move(0, 0.395, 0, () => b.box(0.39, 0.05, 0.085, { bevel: 0.01 }));
        b.use(ROPE).tube([[-0.05, 0.4, 0], [0, 0.31, 0.005], [0.05, 0.4, 0]], 0.004, 3);
        b.move(0, 0.225, 0.01, () => bronzeShield(b, 0.092, 11));
      }));
    },
    decor: (b) => {
      jar(b, 0.17, 0.42, 0.85, undefined, 0.03);
      b.move(0.24, 0.03, 0.36, () => quiver(b, 1.05, '#c8703f'));
    },
  };
})();

const camp3: (plain: Craft) => Partial<Craft> = (plain) => {
  const [w, d, low, eave, peak] = [0.5, 0.46, 0.46, 0.8, 1.42];
  return {
    base: (b) => {
      bed(b, CAMP, { width: 0.15, wild: 0.7, slabs: 5, drifts: [[0.42, -0.4, 0.09], [-0.62, 0.05, 0.06]] });
      crag(b, -0.42, -0.43, 0.2, 1.0, { steps: 4, slim: 0.5 });
      crag(b, 0.2, -0.52, 0.21, 0.72, { steps: 3, slim: 0.45 });
      // La butte de tir : un rocher moussu derrière la cible.
      crag(b, 0.5, 0.0, 0.17, 0.4, { steps: 2, slim: 0.4, green: 0.7 });
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      fort(b, w, d, -0.02, low, 0.025, { rows: 5, width: 0.13, wild: 0.75, door: [0, 0.26, 0.32] });
      b.move(0, 0.055, d / 2 + 0.002, () => roundDoor(b, 0.122, { frame: STONES[0], sill: STONES[1], metal: '#4a4542' }));
      b.use(LARCH_DARK, { vary: 0.03, snow: 0.2 }).move(0, low - 0.012, 0, () => b.box(w + 0.2, 0.034, d + 0.24, { bevel: 0 }));
      planks(b, w + 0.04, d + 0.04, low + 0.02, eave + 0.02, 5);
      walls(b, w + 0.04, d + 0.04, (len, side) => {
        for (const x of side % 2 ? [0] : [-0.17, 0.17]) b.move(x, low + 0.09, 0.006, () => { sash(b, 0.085, 0.13, { frame: LARCH[2], lit: (x > 0) === !side, bars: [1, 1] }); shutters(b, 0.085, 0.13); });
        for (const x of [-len / 2, 0, len / 2]) b.use(LARCH_DARK, { vary: 0.03, snow: 0.1 }).tube([[x * 0.9, low - 0.14, -0.02], [x * 0.9, low - 0.01, 0.09]], 0.014, 4);
      });
      // Le chemin de guet, tout autour.
      const [x, z, y] = [w / 2 + 0.085, d / 2 + 0.105, low + 0.022];
      for (const [p, q] of [[[-x, y, z], [x, y, z]], [[x, y, z], [x, y, -z]], [[-x, y, -z], [-x, y, z]]] as const) {
        const n = Math.round(size(sub(q, p)) / 0.055);
        b.use(LARCH[2], { vary: 0.03, snow: 0.6 });
        bar(b, [p[0], y + 0.1, p[2]], [q[0], y + 0.1, q[2]], 0.024, 0.018);
        for (let k = 0; k <= n; k++) { const m = along(p as Vec3, q as Vec3, k / n); b.use(LARCH[k % 2], { vary: 0.04, snow: 0.2 }).move(m[0], y, m[2], () => b.box(0.018, 0.1, 0.018, { bevel: 0 })); }
      }
    }),
    roof: (b) => b.move(TX, 0, TZ, () => {
      // Un grand toit à croupes ; tout en haut, l'aire de l'aigle.
      const roof = pans(0.83, 0.2, eave - 0.03, peak, 0.03, 0.78, 0.08);
      for (const [k, s] of roof.entries()) {
        lauzes(b, s, { rows: 6, width: 0.135, dye: (row, q) => (row === 4 ? 2 : row === 3 || (row === 2 && q % 2) ? 1 : 0) });
        b.use(LARCH[1], { vary: 0.03, snow: 0.7 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.035)), [0.024, 0.02, 0.017], 5);
        if (k !== 2) for (const u of [0.15, 0.5, 0.82]) { const p = over(s, u, 0.2, 0.06); rock(b, p[0], p[1], p[2], 0.032, pick(b, STONES)); }
      }
      snowlay(b, roof[3], 0.05, 0.95, 0.0, 0.18, 0.05, 6);
      caps(b, (u) => [lerp(-0.12, 0.12, u), peak + 0.02, 0], { wide: 0.12, thick: 0.03, width: 0.1, colors: LAUZE });
      for (let k = 0; k < 14; k++) { const a = k * 2.4; const q = 0.075 + (k % 3) * 0.016; pole(b, [Math.cos(a) * q, peak + 0.055 + (k % 4) * 0.014, Math.sin(a) * q], [Math.cos(a + 1.9) * q * 1.25, peak + 0.075 + (k % 3) * 0.016, Math.sin(a + 1.9) * q * 1.25], 0.009, k % 2 ? '#8f6745' : '#b08a62', { around: 4 }); }
      b.move(0, peak + 0.1, 0.0, () => b.turn(0.25, () => eagle(b, 1.35)));
      pennon(b, [-0.13, peak, -0.05], 0.66, 0.013, 0.34);
    }),
    trade: (b) => plain.trade(b),
    decor: (b) => {
      // Le cor de mélèze, posé sur la terrasse, le pavillon vers la vallée.
      b.use(LARCH[2], { vary: 0.03, snow: 0.3 }).tube([[-0.02, 0.36, 0.2], [0.06, 0.24, 0.32], [0.16, 0.085, 0.48], [0.19, 0.062, 0.525], [0.215, 0.08, 0.565]], [0.011, 0.016, 0.028, 0.038, 0.058], 8);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).tube([[0.095, 0.187, 0.376], [0.12, 0.147, 0.416]], [0.025, 0.028], 8);
      for (const s of [-1, 1]) b.use(LARCH_DARK, { vary: 0.03, snow: 0.2 }).tube([[0.02 + s * 0.05, 0.03, 0.25 - s * 0.03], [0.03 - s * 0.012, 0.31, 0.27]], 0.01, 4);
      b.move(-0.6, 0.03, 0.0, () => b.turn(-1.3, () => woodpile(b, 0.24, 3, 0.032)));
      b.move(0.3, 0.03, 0.0, () => quiver(b, 1.15, '#9b6c47'));
    },
  };
};

/** Un piolet, le fer en haut. */
function iceaxe(b: Builder, h: number): void {
  b.use(LARCH[2], { vary: 0.03, snow: 0.2 }).tube([[0, 0, 0], [0, h, 0]], [0.012, 0.014], 5);
  b.use('#c3ccd0', { glow: 1, vary: 0, snow: 0.3 }).move(0, h, 0, () => b.slab([[-0.11, -0.035], [-0.06, 0.004], [0, 0.014], [0.05, 0.008], [0.085, 0.03], [0.09, -0.024], [0.05, -0.012], [0, -0.014], [-0.055, -0.018]], 0.016));
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).tube([[0, h * 0.6, 0], [0, h * 0.74, 0]], 0.0165, 5);
}

const camp4: (plain: Craft) => Partial<Craft> = (plain) => {
  const [w, d, eave, peak] = [0.6, 0.44, 0.44, 0.84];
  const front = d / 2;
  return {
    base: (b) => {
      bed(b, CAMP, { ...DRESS, slabs: 0, tufts: 4, drifts: [[-0.62, 0.0, 0.06]] });
      crag(b, -0.44, -0.42, 0.2, 0.82, { steps: 4, slim: 0.5 });
      crag(b, -0.05, -0.56, 0.18, 0.92, { steps: 4, slim: 0.5 });
      // Le socle du ballon, taillé dans le rocher.
      b.use(GRANITE[0], { vary: 0.02, snow: 0.6 }).move(0.33, 0, -0.33, () => b.lathe([[0.2, -0.2], [0.2, 0.034], [0.17, 0.036]], 12, { smooth: false }));
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      granite(b, w, d, -0.02, eave, { share: 0.45 });
      for (const s of [-1, 1]) b.move(s * (w / 2 - 0.012), 0, 0, () => b.turn(Math.PI / 2, () => redents(b, d + 0.02, eave, peak + 0.06, 0.055)));
      walls(b, w, d, (_, side) => { for (const x of side % 2 ? [0] : side ? [-0.16, 0.16] : [-0.2, 0.2]) b.move(x, 0.16, 0.006, () => { sash(b, 0.085, 0.16, { frame: PALE, bars: [1, 1], lit: x > 0 || side === 3, edge: 0.018, round: true }); }); });
      // L'avant-corps du refuge : la porte, les piolets croisés, la cloche des jours de brume.
      b.move(0, 0, front, () => {
        granite(b, 0.28, 0.12, -0.02, 0.62, { share: 0.4 });
        b.move(0, 0.055, 0.066, () => roundDoor(b, 0.118, { frame: IRON, sill: PALE, metal: '#d9a441' }));
        b.move(0, 0.36, 0.075, () => { for (const s of [-1, 1]) b.move(-s * 0.07, 0, s * 0.006, () => b.roll(-s * 0.55, () => iceaxe(b, 0.24))); });
        b.use(PALE, { vary: 0.02, snow: 0.9 });
        loft(b, oblong(0.28, 0.12, 0.01), [[0, 0.6], [0.025, 0.615], [0.025, 0.64], [-0.01, 0.65]]);
        for (const x of [-0.095, 0.095]) b.use(GRANITE[2], { vary: 0.03, snow: 0.3 }).move(x, 0.645, 0, () => b.box(0.06, 0.2, 0.09, { bevel: 0 }));
        b.use(GRANITE[1], { vary: 0.02, snow: 0.3 }).move(0, 0.84, 0, () => b.slab([[-0.14, 0], [0.14, 0], [0.14, 0.035], [0.07, 0.035], [0.07, 0.09], [-0.07, 0.09], [-0.07, 0.035], [-0.14, 0.035]], 0.1));
        for (const [x, y, l] of [[-0.105, 0.875, 0.08], [0.105, 0.875, 0.08], [0, 0.93, 0.16]] as const) b.use(PALE, { vary: 0.02, snow: 1 }).move(x, y, 0, () => b.box(l, 0.02, 0.13, { bevel: 0 }));
        b.use('#d9a441', METAL).move(0, 0.69, 0, () => b.lathe([[0.058, 0], [0.05, 0.02], [0.038, 0.07], [0.022, 0.1], [0, 0.105]], 12));
        b.use(IRON, { vary: 0, snow: 0.1 }).tube([[0, 0.78, 0], [0, 0.845, 0]], 0.009, 4);
      });
    }),
    roof: (b) => {
      b.move(TX, 0, TZ, () => {
        const roof = slopes(w - 0.06, d + 0.12, eave - 0.01, peak, 0.012);
        for (const s of roof) slated(b, s, 7, 0.062, 5);
        snowlay(b, roof[0], 0.0, 0.3, 0.02, 0.3, 0.045, 4);
        snowlay(b, roof[0], 0.72, 1.0, 0.02, 0.24, 0.045, 4);
        snowlay(b, roof[1], 0.2, 0.98, 0.02, 0.35, 0.045, 7);
        b.use('#8f979f', { vary: 0.03, snow: 0.9 }).tube([[-w / 2 + 0.05, peak + 0.012, 0], [w / 2 - 0.05, peak + 0.012, 0]], 0.02, 5);
        b.move(0.17, 0, -0.06, () => { granite(b, 0.11, 0.11, 0.66, 1.0, { share: 0.4, foot: 0, chain: false }); b.use(PALE, { vary: 0.02, snow: 0.9 }); loft(b, oblong(0.11, 0.11, 0.01), [[0, 0.985], [0.018, 1.0], [0.018, 1.02], [-0.01, 1.025]]); b.use('#c06f4b', { vary: 0.05, snow: 0.3 }).move(0, 1.02, 0, () => b.lathe([[0.03, 0], [0.024, 0.06], [0.031, 0.066], [0.018, 0.066], [0.017, 0.03]], 7)); });
        pennon(b, [-w / 2 + 0.01, peak + 0.06, 0], 0.5, 0.011, 0.34);
      });
      // L'auvent, de part et d'autre de la porte.
      b.move(TX + 0.235, 0, TZ + front, () => { b.use(IRON, { vary: 0.02, snow: 0.3 }); for (const s of [-1, 1]) b.tube([[s * 0.07, 0.3, 0.01], [s * 0.072, 0.35, 0.12]], 0.008, 4); awning(b, 0.16, [0.43, 0.012], [0.355, 0.15], 3, 1.05, 0.006); });
    },
    trade: (b) => dyed(b, { '#b5563c': GRANITE[1] }, () => plain.trade(b)),
    decor: (b) => plain.decor(b),
  };
};

const camp5: (plain: Craft) => Partial<Craft> = (plain) => {
  // Le bivouac : un fuselage pris dans la falaise, la porte sur le vide.
  const [r, len, y] = [0.215, 0.78, 0.56];
  const hull: Spot = (u, v) => { const a = (u - 0.5) * TAU; return [-Math.sin(a) * r, y + Math.cos(a) * r, lerp(0.2, 0.2 - len, v)]; };
  return {
    base: (b) => {
      deck(b, CAMP, 0.0001, [[-0.55, 0.15, 0.09], [0.14, -0.5, 0.1], [0.62, -0.1, 0.06]]);
      crag(b, -0.2, -0.46, 0.27, 1.02, { steps: 4, slim: 0.45 });
      crag(b, -0.48, -0.28, 0.19, 0.6, { steps: 3, slim: 0.45 });
      crag(b, 0.12, -0.46, 0.18, 0.5, { steps: 2, slim: 0.4 });
    },
    walls: (b) => b.move(-0.16, 0, 0.0, () => b.turn(0.16, () => {
      const metal: Skin = { glow: 1, vary: 0.012, snow: 0.6 };
      const [n, m] = [18, 9];
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        const band = j === 1 || j === 3;
        if (band) { if (j === 1) team(b, 0); else cream(b, 0); } else b.use(i > 5 && i < 12 && j > 3 ? SNOW : '#bac7ca', metal);
        b.face([hull((i + 1) / n, j / m), hull(i / n, j / m), hull(i / n, (j + 1) / m), hull((i + 1) / n, (j + 1) / m)]);
      }
      b.use('#9aa7ab', { glow: 1, vary: 0, snow: 0.4 });
      for (const v of [0.02, 0.45, 0.68]) b.tube(Array.from({ length: 19 }, (_, k) => over(hull, k / 18, v, 0.0)), 0.009, 4);
      // Les hublots de flanc.
      for (const s of [-1, 1]) for (const [k, z] of [-0.06, -0.24].entries()) b.move(s * r * 0.985, y + 0.05, z, () => b.turn((s * Math.PI) / 2, () => { b.use(SHELLAC, { vary: 0, snow: 0.2 }); puck(b, 0.06, 0.03, 14); b.use(k ? SEA : LAMP, { glow: k ? 1 : 2, vary: 0, snow: 0 }); puck(b, 0.045, 0.036, 14); }));
      // Le nez : un disque d'émail, la porte ronde, un perron de caillebotis.
      b.move(0, y, 0.2, () => { b.use(SHELLAC, { vary: 0, snow: 0.4 }); puck(b, r + 0.018, 0.04, 22); b.move(0, 0, 0.022, () => { for (let k = 0; k < 14; k++) b.use('#9aa7ab', { glow: 1, vary: 0, snow: 0.2 }).move(Math.sin((k / 14) * TAU) * (r - 0.008), Math.cos((k / 14) * TAU) * (r - 0.008), 0, () => b.ball(0.01, 0.01, 0.007, { detail: 0 })); }); });
      b.move(0, y - 0.14, 0.222, () => roundDoor(b, 0.115, { frame: '#9aa7ab', sill: SHELLAC, deep: 0.02, step: 0.03, leaf: porthole(b, 0.115, SHELLAC, LAMP, 2) }));
      b.use(TEAK, { vary: 0.03, snow: 0.6 }).move(0, y - 0.19, 0.32, () => b.box(0.34, 0.025, 0.2, { bevel: 0 }));
      railing(b, [[-0.165, y - 0.17, 0.24], [-0.165, y - 0.17, 0.41], [-0.05, y - 0.17, 0.41]], 0.1, 0.06, CHROME);
      railing(b, [[0.165, y - 0.17, 0.41], [0.165, y - 0.17, 0.24]], 0.1, 0.06, CHROME);
      for (let k = 0; k < 5; k++) b.use(k % 2 ? TEAK : '#c08a52', { vary: 0.03, snow: 0.6 }).move(0.06, y - 0.235 - k * 0.062, 0.435 + k * 0.034, () => b.box(0.19, 0.018, 0.05, { bevel: 0 }));
      for (const s of [-1, 1]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[0.06 + s * 0.1, y - 0.2, 0.41], [0.06 + s * 0.1, 0.02, 0.58]], 0.01, 4);
      // Les jambes de force, jusqu'au rocher.
      b.use(SHELLAC, { vary: 0, snow: 0.3 });
      for (const s of [-1, 1]) { b.tube([[s * 0.2, 0, 0.12], [s * 0.1, y - r + 0.02, 0.05]], [0.014, 0.018], 6); b.tube([[s * 0.2, 0, 0.12], [s * 0.1, y - r + 0.02, -0.18]], [0.014, 0.014], 6); }
    })),
    roof: (b) => {
      b.move(-0.16, 0, 0.0, () => b.turn(0.16, () => snowlay(b, (u, v) => hull(0.5 + (v - 0.5) * 0.32, 0.36 + u * 0.55), 0, 1, 0, 1, 0.05, 7)));
      pennon(b, [-0.2, 1.05, -0.48], 0.78, 0.012, 0.34);
      b.move(-0.2, 1.86, -0.48, () => starburst(b, 0.075, 12));
      // La corde des bivouacs, ses fanions, du rocher à l'antenne.
      garland(b, [-0.18, 1.4, -0.47], [0.34, 0.92, -0.36], 7, 0.1, 0.85);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      // Une petite tente de toile, rayée, et les skis de ceux qui dorment.
      b.move(-0.5, 0.035, 0.28, () => b.turn(0.6, () => {
        const tent: Spot = (u, v) => { const a = (u - 0.5) * Math.PI; const q = Math.cos(v * Math.PI * 0.5) ** 0.7; return [Math.sin(a) * 0.15 * q, Math.cos(a) * 0.17 * q, 0.13 - v * 0.27]; };
        shell(b, tent, 8, 5, 0.008, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#c98a3c', { vary: 0.02, snow: 0 }), () => b.use(MUSTARD, { vary: 0, snow: 0.3 }));
        b.use('#3b3836', { vary: 0, snow: 0 }).face(Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8 - 0.5) * Math.PI; return [-Math.sin(a) * 0.13, Math.cos(a) * 0.15, 0.09]; }).reverse());
      }));
      skis(b, -0.64, -0.02, 0.8);
      b.move(0.12, 0.03, 0.5, () => { for (let k = 0; k < 8; k++) round1(b, k / 8, 0.075, 0.008, () => { b.use(k % 2 ? SHELLAC : FLAG[2], { vary: 0.03, snow: 0.5 }); b.ball(0.026, 0.02, 0.022, { detail: 0 }); }); b.use('#ff9a3c', { glow: 2, vary: 0, snow: 0 }).lathe([[0.04, 0.0], [0.025, 0.05], [0, 0.11]], 6, { smooth: false }); });
    },
  };
};

const camp6: (plain: Craft) => Partial<Craft> = (plain) => {
  const [r, y] = [0.33, 0.2];
  const dome = cupola(r, 0.6, y);
  return {
    base: (b) => {
      perch(b, CAMP, [[0.55, -0.22, 0.06]]);
      crag(b, -0.42, -0.38, 0.24, 0.94, { steps: 4, slim: 0.55, green: 0 });
      crag(b, 0.1, -0.52, 0.2, 0.7, { steps: 3, slim: 0.5, green: 0 });
      crag(b, -0.52, 0.02, 0.15, 0.36, { steps: 2, slim: 0.45, green: 0 });
      // Un socle de roche taillée porte la coque au-dessus de la neige.
      b.use(CLIFF[2], { vary: 0.05, snow: 0.7 }).move(TX, 0, TZ, () => b.lathe([[0.46, -0.3], [0.44, 0.06], [0.4, 0.14], [0.37, y - 0.01]], 11, { smooth: false, rough: 0.05 }));
      ceramic(b);
      b.move(TX, 0, TZ, () => b.lathe([[0.36, y - 0.03], [0.395, y - 0.02], [0.395, y + 0.01], [0.36, y + 0.02], [0.3, y + 0.022]], 26));
    },
    walls: (b) => b.move(TX, 0, TZ, () => {
      b.use(CERAMIC, { vary: 0, snow: 0.9 }).lathe(turned(dome, 0, 0.985, 7), 22);
      for (const u of [0.14, 0.86, 0.27, 0.73]) porto(b, dome, u, 0.34, 0.06, u === 0.14 || u === 0.73);
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.02; const q = lerp(0.19, 0.16, v); return [-Math.sin(a) * q, y + Math.cos(a) * (q + 0.07), lerp(0.42, 0.2, v) - Math.cos(a) * 0.02 * (1 - v)]; };
      shell(b, hood, 10, 2, 0.022, () => ceramic(b), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
      b.move(0, y + 0.01, 0.33, () => roundDoor(b, 0.118, { frame: '#d3e4ea', sill: CLIFF[2], deep: 0.03, step: 0.05, leaf: porthole(b, 0.118, GOLD, ICE, 3) }));
      for (let k = 0; k < 3; k++) b.use(k % 2 ? '#d3d5d2' : CLIFF[2], { vary: 0.03, snow: 0.8 }).move(0, 0, 0.455 + k * 0.05, () => b.box(0.27, 0.155 - k * 0.045, 0.052, { bevel: 0.006 }));
    }),
    roof: (b) => b.move(TX, 0, TZ, () => {
      // Cinq paravents s'ouvrent autour de la coque comme une fleur des cimes.
      for (let k = 0; k < 5; k++) {
        const leaf = petal((k + 0.5) / 5, 0.135, (v) => [0.385 + 0.02 * Math.sin(v * 2.4) + 0.12 * v ** 2, y + v * 0.86], (v) => 1 - v ** 2.6 * 0.85);
        shell(b, leaf, 3, 7, 0.018, (i, j) => (j === 4 || j === 5 ? (i % 2 ? cream(b, 0) : team(b, 0)) : ceramic(b)), () => b.use('#d3e4ea', { vary: 0.01, snow: 0.2 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.2 }));
      }
      tiles(b, dome, { rows: 2, from: 0.6, to: 0.82, wide: 0.08, tip: 0.6, thick: 0.016, closed: true, under: '#dfe6e6', paint: (row, k) => (row || k % 2 ? team(b, 0) : cream(b, 0)) });
      b.use('#d3e4ea', { vary: 0, snow: 0.6 }).move(0, y + 0.57, 0, () => b.lathe([[0.1, 0], [0.095, 0.03], [0.06, 0.045], [0, 0.047]], 16));
      geode(b, 0, y + 0.61, 0, 0.55, 7);
      pennon(b, [0, 1.3, 0], 0.55, 0.01, 0.34);
    }),
    trade: (b) => plain.trade(b),
    decor: (b) => {
      geode(b, -0.56, 0.05, 0.2, 0.2, 5, [-0.3, 0.3]);
      geode(b, 0.32, 0.05, -0.02, 0.13, 4);
      for (const [x, z] of [[-0.3, 0.55], [0.3, 0.55]] as const) crystal(b, [x, 0.03, z], [0, 1, 0], 0.028, 0.15, ICE, 3);
    },
  };
};

// ------------------------------------------------------------- casernes

const YARD5: Reach = (a) => 0.875 + 0.015 * Math.sin(a * 3 + 1);
/** Un secteur d'anneau, à plat, vu d'en haut. */
function sector(b: Builder, r0: number, r1: number, y: number, u0 = 0, u1 = 1, n = 24): void {
  const at = (r: number, k: number): Vec3 => polar(lerp(u0, u1, k / n), r, y);
  for (let k = 0; k < n; k++) b.face([at(r1, k), at(r1, k + 1), at(r0, k + 1), at(r0, k)]);
}
/** Un rempart de pierre qui tourne autour de la cour : dehors, dedans, ses dalles de crête. */
function rampart(b: Builder, r: number, t: number, y0: number, y1: number, u0: number, u1: number, o: Courses & { top?: readonly string[] }): void {
  const bend = Math.max(3, Math.ceil((u1 - u0) * 20));
  courses(b, arc(r, y0, r - 0.02, y1, u0, u1), { ...o, bend });
  const [inside, tones] = [arc(r - t, y0, r - t, y1, u1, u0), o.colors ?? STONES];
  b.use(mix(tones[2], CORE, 0.25), { vary: 0.02, snow: 0.2 });
  for (let k = 0; k < bend; k++) b.face([inside(k / bend, 0), inside((k + 1) / bend, 0), inside((k + 1) / bend, 1), inside(k / bend, 1)]);
  blocks(b, inside, o.rows, (o.width ?? 0.14) * 1.1, (_, k) => b.use(tones[k % 3], { vary: 0.05, snow: 0.2 }), { depth: 0.012, share: 0.35 });
  caps(b, (u) => { const a = lerp(u0, u1, u) * TAU; return [Math.sin(a) * (r - t / 2 - 0.005), y1, Math.cos(a) * (r - t / 2 - 0.005)]; }, { wide: t + 0.05, thick: 0.03, width: (o.width ?? 0.14) * 1.15, colors: o.top ?? o.colors, wild: o.wild });
}

/** Un bouclier de bronze vu de loin : un bord, un anneau peint, un cœur bombé. Face à +z. */
const boss = (b: Builder, r: number, n = 11): void => void b.pitch(Math.PI / 2, () => {
  b.use(BRONZE, METAL).lathe([[r * 0.9, -0.01], [r, 0.004], [r * 0.78, 0.018]], n);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).lathe([[r * 0.78, 0.018], [r * 0.42, 0.026]], n);
  b.use('#f0bd68', METAL).lathe([[r * 0.42, 0.026], [r * 0.3, 0.045], [0, 0.055]], n);
});

const barracks2: (plain: Craft) => Partial<Craft> = (plain) => {
  const [hz, w, d, eave, peak] = [-0.5, 0.54, 0.38, 0.44, 0.92];
  const bronze = { [LIME]: '#c6bfb2', [PATINA]: '#9c6b34', [CLAYTILE[0]]: '#8b8f96', [CLAYTILE[1]]: '#7c7f86' };
  return {
    base: (b) => {
      bed(b, YARD5, { width: 0.22, deep: 0.03, rim: 0, slabs: 3, drifts: [[-0.44, -0.12, 0.08], [0.5, 0.05, 0.07]] });
      crag(b, 0.02, -0.76, 0.28, 1.12, { steps: 5, slim: 0.55 });
      crag(b, -0.42, -0.7, 0.2, 0.78, { steps: 4, slim: 0.5 });
      crag(b, 0.46, -0.66, 0.19, 0.66, { steps: 3, slim: 0.5 });
      // Le cercle des lutteurs, bordé de dalles couchées.
      b.use('#cdbf9f', { vary: 0.02, snow: 0.7 }).move(0, 0.034, 0.12, () => b.lathe([[0.37, 0], [0, 0.004]], 20));
      caps(b, (u) => [Math.sin(u * TAU) * 0.38, 0.03, 0.12 + Math.cos(u * TAU) * 0.38], { wide: 0.07, thick: 0.018, width: 0.17 });
    },
    walls: (b) => {
      // L'enceinte cyclopéenne : des blocs qu'on n'a jamais su porter, hauts contre la montagne, bas sur le devant.
      for (const [u0, u1] of [[0.165, 0.4], [0.6, 0.835]]) rampart(b, 0.835, 0.12, -0.02, 0.46, u0, u1, { rows: 4, width: 0.21, deep: 0.036 });
      for (const [u0, u1] of [[0.066, 0.15], [0.85, 0.934]]) rampart(b, 0.835, 0.12, -0.02, 0.19, u0, u1, { rows: 2, width: 0.2, deep: 0.034 });
      for (const u of [0.16, 0.84]) round1(b, u, 0.775, -0.1, () => { b.use(STONES[0], { vary: 0.03, snow: 0.7 }).box(0.13, 0.74, 0.17, { bevel: 0.018, taper: 0.8 }); b.use(GILT, METAL).move(0, 0.57, 0, () => loft(b, oblong(0.115, 0.15, 0.01), [[-0.004, 0], [0.008, 0.004], [0.006, 0.05], [-0.006, 0.054]], false)); });
      for (const [u, y, r] of [[0.11, 0.105, 0.075], [0.89, 0.105, 0.075], [0.235, 0.26, 0.1], [0.765, 0.26, 0.1], [0.32, 0.26, 0.1], [0.68, 0.26, 0.1]]) round1(b, u, 0.862, y, () => boss(b, r));
      // Des monolithes portent la galerie.
      for (const u of [0.18, 0.27, 0.36]) for (const s of [u, 1 - u]) round1(b, s, 0.5, -0.02, () => { b.use(STONES[s > 0.5 ? 1 : 3], { vary: 0.04, snow: 0.2 }).box(0.065, 0.36, 0.065, { bevel: 0, taper: 0.85 }); });
      // La grande salle des anciens : trois dalles pour porte, la montagne pour mur du fond.
      b.move(0, 0, hz, () => {
        const line = (x: number): number => lerp(peak - 0.05, eave, Math.min(1, Math.abs(x) / (w / 2)));
        fort(b, w, d, -0.02, eave, 0.012, { rows: 4, width: 0.17, deep: 0.03, door: [0, 0.25, 0.36], which: [0, 1, 3] });
        b.move(0, 0, d / 2 - 0.012, () => under(b, w - 0.02, eave - 0.01, line, { rows: 3, width: 0.15, deep: 0.026 }));
        b.use('#2a201b', { vary: 0, snow: 0 }).move(0, 0, d / 2 - 0.05, () => b.face(box(0.28, 0.4).map(([x, y]): Vec3 => [x, y, 0])));
        b.use('#ff8a2a', { glow: 2, vary: 0, snow: 0 }).move(0, 0.05, d / 2 - 0.045, () => b.face(disc(0.05, 0, 10).map(([x, y]): Vec3 => [x, y, 0])));
        b.move(0, 0, d / 2 + 0.02, () => {
          for (const s of [-1, 1]) b.use(STONES[s > 0 ? 0 : 2], { vary: 0.03, snow: 0.3 }).move(s * 0.165, -0.05, 0, () => b.roll(s * 0.04, () => b.box(0.095, 0.44, 0.11, { bevel: 0.016, taper: 0.88 })));
          b.use(STONES[0], { vary: 0.03, snow: 0.9 }).move(0, 0.385, 0.005, () => b.box(0.5, 0.11, 0.14, { bevel: 0.02, taper: 0.94 }));
          b.use(GILT, METAL).move(0, 0.405, 0.076, () => plate(b, box(0.38, 0.05), 0.006));
          b.move(0, 0.62, 0.012, () => boss(b, 0.11, 14));
        });
      });
    },
    roof: (b) => {
      for (const [u0, u1] of [[0.17, 0.4], [0.6, 0.83]]) {
        const lean = arc(0.44, 0.365, 0.76, 0.525, u1, u0);
        b.use(LARCH_DARK, { vary: 0.03, snow: 0 });
        for (let k = 0; k < 5; k++) b.face([over(lean, (k + 1) / 5, 0, -0.012), over(lean, k / 5, 0, -0.012), over(lean, k / 5, 1, -0.012), over(lean, (k + 1) / 5, 1, -0.012)]);
        lauzes(b, lean, { rows: 3, width: 0.16, dye: (row, k) => (row === 1 ? (k % 2 ? 2 : 1) : 0) });
        snowlay(b, lean, u0 < 0.5 ? 0.02 : 0.55, u0 < 0.5 ? 0.45 : 0.98, 0.72, 1, 0.045, 5);
      }
      b.move(0, 0, hz + 0.02, () => b.turn(Math.PI / 2, () => {
        const roof = slopes(d + 0.16, w + 0.22, eave - 0.06, peak, 0.015);
        for (const s of roof) { lauzes(b, s, { rows: 5, width: 0.145, thick: 0.03, dye: (row, k) => (row === 3 ? 2 : row === 2 || (row === 1 && k % 2) ? 1 : 0) }); ballast(b, s, 0.14, 3); }
        caps(b, (u) => [lerp(-d / 2 - 0.07, d / 2 + 0.07, u), peak + 0.02, 0], { wide: 0.13, thick: 0.034, width: 0.14, colors: LAUZE });
      }));
      // Les cornes du grand bouquetin, au pignon.
      b.move(0, peak + 0.0, hz + d / 2 + 0.05, () => { b.use('#f0e6d2', { vary: 0.03, snow: 0.4 }).move(0, 0.02, 0.03, () => b.pitch(0.35, () => b.ball(0.05, 0.085, 0.045, { detail: 1 }))); b.move(0, 0.05, 0, () => horns(b, 1.5, HORN, undefined, 8)); });
    },
    trade: (b) => dyed(b, bronze, () => plain.trade(b)),
    decor: (b) => dyed(b, bronze, () => plain.decor(b)),
  };
};

const barracks3: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cz, r3, kx, kz] = [-0.055, 0.745, 0.33, -0.42];
  const rock3 = { '#a2967f': '#b3aca1', [ASHLAR[0]]: '#c6bfb2', [ASHLAR[1]]: '#beb7ad', [ASHLAR[2]]: '#d6cfc2', [OAK]: LARCH_DARK };
  return {
    base: (b) => {
      bed(b, YARD5, { width: 0.21, wild: 0.7, rim: 0, slabs: 3, tufts: 3, drifts: [[-0.55, -0.12, 0.07]] });
      crag(b, 0.5, -0.64, 0.19, 0.96, { steps: 4, slim: 0.5 });
      crag(b, -0.32, -0.76, 0.21, 0.84, { steps: 4, slim: 0.5 });
      // La douve est gelée d'un bord à l'autre ; on y patine l'hiver, et l'été aussi.
      b.use('#8a8378', { vary: 0.03, snow: 0.5 });
      sector(b, 0.64, 0.86, 0.034, -0.19, 0.19, 12);
      b.use('#bfe4f0', { glow: 1, vary: 0.04, snow: 0.3 });
      sector(b, 0.67, 0.83, 0.038, -0.185, 0.185, 14);
      b.use('#eefafd', { glow: 1, vary: 0, snow: 0 });
      for (const [u, r] of [[0.09, 0.78], [-0.12, 0.76], [0.14, 0.75], [-0.08, 0.8], [-0.15, 0.79]] as const) sector(b, r - 0.004, r + 0.004, 0.0395, u - 0.016, u + 0.016, 2);
      caps(b, (u) => polar(lerp(-0.19, 0.19, u), 0.862, 0.03), { wide: 0.08, thick: 0.03, width: 0.15, wild: 0.8 });
      for (const [u, r] of [[0.165, 0.8], [-0.17, 0.8], [0.1, 0.83]] as const) { const p = polar(u, r); drift(b, p[0], 0.036, p[2], 0.055, 0.03); }
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        rampart(b, r3, 0.085, -0.02, 0.33, 0.078, 0.922, { rows: 3, width: 0.2, wild: 0.65, deep: 0.02 });
        // Le chemin de ronde, en mélèze, déborde du mur sur chaque flanc.
        for (const [u0, u1] of [[0.175, 0.375], [0.625, 0.825]]) {
          b.use(LARCH_DARK, { vary: 0.03, snow: 0.3 });
          curtain(b, r3 + 0.05, 0.18, 0.335, 0.36, u0, u1, 8);
          for (let k = 0; k < 6; k++) for (const h of [0, 1]) round1(b, lerp(u0, u1, (k + 0.5) / 6), r3 + 0.036, 0.362 + h * 0.055, () => b.use(LARCH[(k + h) % 3], { vary: 0.05, snow: 0.2 }).box(((u1 - u0) * TAU * (r3 + 0.05)) / 6 + 0.006, 0.05, 0.022, { bevel: 0 }));
          for (let k = 0; k <= 4; k++) for (const q of k % 2 ? [0.035] : [0.035, -0.12]) round1(b, lerp(u0 + 0.004, u1 - 0.004, k / 4), r3 + q, 0.35, () => b.use(LARCH[0], { vary: 0.04, snow: 0.1 }).box(0.026, 0.19, 0.026, { bevel: 0 }));

        }
      });
      // Le chalet des gardes : la pierre en bas, le mélèze en haut, un balcon fleuri même en caserne.
      b.move(-0.17, 0, -0.47, () => {
        fort(b, 0.54, 0.28, -0.02, 0.29, 0.012, { rows: 3, width: 0.17, wild: 0.65, which: [0, 1, 3] });
        b.use('#2e261f', { vary: 0, snow: 0 }).move(0, 0.04, 0.15, () => plate(b, arch(0.12, 0.19), 0.008));
        for (const x of [-0.17, 0.17]) b.move(x, 0.1, 0.158, () => sash(b, 0.07, 0.11, { frame: STONES[0], lit: x > 0, bars: [1, 0] }));
        planks(b, 0.58, 0.32, 0.29, 0.54, 4, { over: 0.03, skip: [2] });
        for (const x of [-0.17, 0, 0.17]) b.move(x, 0.35, 0.168, () => { sash(b, 0.07, 0.11, { frame: LARCH[2], lit: !x, bars: [1, 1] }); shutters(b, 0.07, 0.11); });
        b.move(0, 0, 0.165, () => balcony(b, 0.58, 0.3, 0.09, false));
      });
      // Le donjon, carré et trapu, et sa chambre de guet en bois.
      b.move(kx, 0, kz, () => {
        fort(b, 0.27, 0.27, 0.1, 1.0, 0.008, { rows: 6, width: 0.15, wild: 0.65, deep: 0.018 });
        walls(b, 0.27, 0.27, (_, side) => { if (side !== 2) b.move(0, side ? 0.7 : 0.42, 0.012, () => sash(b, 0.055, 0.13, { frame: STONES[0], round: true, lit: !side, bars: [1, 1] })); });
        b.use(LARCH_DARK, { vary: 0.03, snow: 0.2 }).move(0, 0.99, 0, () => b.box(0.4, 0.03, 0.4, { bevel: 0 }));
        planks(b, 0.35, 0.35, 1.02, 1.21, 3, { over: 0.025 });
        walls(b, 0.35, 0.35, () => { for (const x of [-0.08, 0.08]) b.use('#33231b', { vary: 0, snow: 0 }).move(x, 1.09, 0.008, () => b.face(box(0.05, 0.07).map(([p, q]): Vec3 => [p, q, 0]))); });
      });
    },
    roof: (b) => {
      const dye: Lauzes['dye'] = (row, k) => (row === 1 ? (k % 2 ? 2 : 1) : 0);
      b.move(0, 0, cz, () => {
        for (const [u0, u1] of [[0.17, 0.38], [0.62, 0.83]]) {
          lauzes(b, arc(r3 + 0.085, 0.49, r3 - 0.04, 0.6, u0, u1), { rows: 2, width: 0.17, dye });
          lauzes(b, arc(r3 - 0.165, 0.49, r3 - 0.04, 0.6, u1, u0), { rows: 2, width: 0.17, dye });
          caps(b, (u) => polar(lerp(u0, u1, u), r3 - 0.04, 0.61), { wide: 0.075, thick: 0.024, width: 0.15, colors: LAUZE });
        }
      });
      b.move(-0.17, 0, -0.47, () => { const roof = chaletRoof(b, 0.74, 0.62, 0.48, 0.92, { rows: 4, width: 0.165, stones: 0 }); snowlay(b, roof[1], 0.05, 0.95, 0.02, 0.5, 0.05, 6); snowlay(b, roof[0], 0.02, 0.3, 0.0, 0.24, 0.045, 4); });
      b.move(kx, 0, kz, () => {
        pavilion3(b, 0.46, 1.17, 1.64, 4, (row, k) => (row === 2 ? 2 : row === 1 ? 1 : row ? 1 : 0), 0.13);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 1.61, 0, () => b.lathe([[0.026, -0.02], [0.012, 0.02], [0.022, 0.04], [0, 0.07]], 7));
        pennon(b, [0, 1.64, 0], 0.32, 0.01, 0.28);
      });
      for (const s of [-1, 1]) b.move(s * 0.26, 0, 0.6, () => {
        lauzes(b, crown({ rx: 0.185, low: 0.5, high: 0.86, belly: -0.03 }), { rows: 3, width: 0.16, thick: 0.022, to: 0.94, dye: (row, k) => (row === 1 ? (k % 2 ? 2 : 1) : 0) });
        b.use(LAUZE[2], { vary: 0.03, snow: 1 }).move(0, 0.835, 0, () => b.lathe([[0.034, 0], [0.026, 0.03], [0, 0.05]], 7, { smooth: false }));
      });
    },
    trade: (b) => dyed(b, rock3, () => plain.trade(b)),
    decor: (b) => {
      b.move(0.5, 0.03, 0.02, () => b.turn(-1.35, () => woodpile(b, 0.3, 3, 0.034)));
      b.move(0.42, 0.03, 0.26, () => quiver(b, 1, '#9b6c47'));
    },
  };
};

const barracks4: (plain: Craft) => Partial<Craft> = (plain) => {
  const [bz, w, d, eave, peak] = [-0.52, 1.0, 0.28, 0.47, 0.82];
  const cut = { [BRICK]: GRANITE[1] };
  return {
    base: (b) => {
      bed(b, YARD5, { ...DRESS, width: 0.24, rim: 0, slabs: 0, tufts: 3, drifts: [[0.6, -0.12, 0.07], [-0.32, -0.26, 0.08]] });
      crag(b, -0.26, -0.78, 0.2, 0.84, { steps: 4, slim: 0.5 });
      crag(b, 0.24, -0.8, 0.18, 1.0, { steps: 4, slim: 0.55 });
      team(b, 0);
      b.move(0, 0, 0.13, () => b.lathe([[0.4, 0.034], [0.34, 0.037]], 28));
    },
    walls: (b) => {
      b.move(0, 0, bz, () => {
        granite(b, w, d, -0.02, eave, { share: 0.03 });
        for (const s of [-1, 1]) b.move(s * (w / 2 - 0.01), 0, 0, () => b.turn(Math.PI / 2, () => redents(b, d + 0.02, eave, peak + 0.07, 0.055, 4)));
        walls(b, w, d, (_, side) => { if (side === 2) return; for (const x of side ? [0] : [-0.37, -0.23, 0.23, 0.37]) b.move(x, 0.13, 0.006, () => sash(b, 0.076, 0.24, { frame: PALE, round: true, lit: Math.abs(x) === 0.23 || side === 3, bars: [1, 2], edge: 0.017 })); });
        // L'avant-corps, haut comme un clocher : le grand écu, les piolets croisés.
        b.move(0, 0, d / 2, () => {
          granite(b, 0.28, 0.13, -0.02, 0.7, { share: 0.25, chain: false });
          b.use(PALE, { vary: 0.02, snow: 0.3 });
          for (const s of [-1, 1]) b.move(s * 0.122, -0.02, 0.062, () => b.box(0.044, 0.72, 0.018, { bevel: 0 }));
          redents(b, 0.3, 0.7, 0.98, 0.14, 4);
          b.move(0, 0.04, 0.07, () => { b.use(PALE, { vary: 0.02, snow: 0.3 }); plate(b, arch(0.18, 0.27), 0.012); b.use(IRON, { vary: 0.02, snow: 0.1 }).move(0, 0, 0.012, () => plate(b, arch(0.136, 0.24), 0.006)); b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(0, 0.14, 0.019, () => b.face(arch(0.1, 0.075).map(([x, y]): Vec3 => [x, y, 0]))); });
          for (const s of [-1, 1]) b.move(-s * 0.1, 0.4, 0.085 + s * 0.006, () => b.roll(-s * 0.62, () => iceaxe(b, 0.32)));
          b.move(0, 0.55, 0.095, () => bullseye(b, 0.085, { rim: () => b.use('#d9a441', { glow: 1, vary: 0, snow: 0.2 }), heart: () => b.use('#d9a441', { glow: 1, vary: 0, snow: 0 }), thick: 0.02, n: 12 }));
        });
      });
      // L'enceinte est un petit viaduc : dessous des voûtes, dessus la voie des bennes.
      for (const [u0, u1] of [[0.07, 0.365], [0.635, 0.93]]) {
        b.use(GRANITE[1], { vary: 0.02, snow: 0.3 });
        curtain(b, 0.83, 0.11, -0.3, 0.27, u0, u1, 14);
        b.use(PALE, { vary: 0.02, snow: 0.8 });
        curtain(b, 0.85, 0.15, 0.268, 0.3, u0, u1, 14);
        for (let k = 0; k < 4; k++) round1(b, lerp(u0, u1, (k + 0.5) / 4), 0.826, 0, () => vaulted(b, 0, 0.0, 0.1, 0.085, 0, { n: 5, w: 0.036, deep: 0.034, colors: [PALE, GRANITE[2], GRANITE[0]], inside: k % 3 === 1 ? LAMP : '#48515a', glow: k % 3 === 1 ? 2 : 0 }));
        for (let k = 0; k < 11; k++) round1(b, lerp(u0, u1, (k + 0.5) / 11), 0.775, 0.3, () => b.use(k % 2 ? '#6d5140' : '#7d5f4a', { vary: 0.06, snow: 0.6 }).box(0.03, 0.014, 0.1, { bevel: 0 }));
        b.use('#8d979c', { glow: 1, vary: 0, snow: 0.2 });
        for (const q of [-0.03, 0.03]) b.tube(Array.from({ length: 11 }, (_, k) => polar(lerp(u0, u1, k / 10), 0.775 + q, 0.322)), 0.008, 4);
      }
      round1(b, 0.17, 0.775, 0.322, () => b.size(0.92, 0.92, 0.92, () => tub(b, GRANITE, true)));

    },
    roof: (b) => {
      b.move(0, 0, bz, () => {
        const roof = slopes(w - 0.06, d + 0.1, eave - 0.01, peak, 0.012);
        for (const s of roof) slated(b, s, 5, 0.085, 3);
        for (const [k, u0, u1] of [[0, 0.02, 0.3], [0, 0.74, 0.98], [1, 0.05, 0.95]] as const) snowlay(b, roof[k], u0, u1, 0.02, k ? 0.4 : 0.26, 0.042, k ? 7 : 4);
        b.use('#8f979f', { vary: 0.03, snow: 0.9 }).tube([[-w / 2 + 0.05, peak + 0.01, 0], [w / 2 - 0.05, peak + 0.01, 0]], 0.02, 5);
        for (const x of [-0.27, 0.27]) b.move(x, 0, -0.05, () => { granite(b, 0.1, 0.1, 0.72, 0.96, { share: 0, foot: 0, chain: false }); b.use(PALE, { vary: 0.02, snow: 0.9 }); loft(b, oblong(0.1, 0.1, 0.01), [[0, 0.945], [0.018, 0.96], [0.018, 0.98], [-0.01, 0.985]]); b.use('#c06f4b', { vary: 0.05, snow: 0.3 }).move(0, 0.98, 0, () => b.lathe([[0.028, 0], [0.022, 0.05], [0.029, 0.056], [0.016, 0.056], [0.015, 0.03]], 7)); });
      });
      // L'aiguille d'escalade, au milieu de la cour : l'école des chasseurs alpins.
      const tip = crag(b, 0, 0.12, 0.2, 0.68, { steps: 4, slim: 0.62, foot: 0, green: 0 });
      const top: Vec3 = [tip[0], tip[1] - 0.02, tip[2]];
      pennon(b, top, 0.3, 0.009, 0.24);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).tube([[top[0], top[1] + 0.02, top[2]], [0.09, 0.56, 0.2], [0.13, 0.3, 0.27], [0.15, 0.05, 0.33]], 0.008, 4);
      for (const s of [-1, 1]) b.use(LARCH[2], { vary: 0.03, snow: 0.2 }).tube([[-0.02 + s * 0.035, 0.03, 0.37], [-0.02 + s * 0.028, 0.46, 0.2]], 0.009, 4);
      for (let k = 1; k < 7; k++) { const f = k / 7; b.tube([[-0.055, lerp(0.03, 0.46, f), lerp(0.37, 0.2, f)], [0.015, lerp(0.03, 0.46, f), lerp(0.37, 0.2, f)]], 0.007, 4); }
      for (const s of [-1, 1]) garland(b, top, [s * 0.52, 0.36, -0.18], 5, 0.08, 0.7);
    },
    trade: (b) => dyed(b, cut, () => plain.trade(b)),
    decor: (b) => { for (const s of [-1, 1]) gaslight(b, s * 0.5, -0.2, 0.28); },
  };
};

const barracks5: (plain: Craft) => Partial<Craft> = (plain) => {
  const front = 0.15;
  return {
    base: (b) => {
      deck(b, YARD5, 0.93, [[-0.68, -0.12, 0.09], [0.66, -0.06, 0.08], [0.2, 0.62, 0.05]]);
      // La montagne est creuse.
      crag(b, 0.02, -0.4, 0.5, 1.08, { sides: 10, steps: 5, slim: 0.66, frost: 0.55, green: 0.12 });
      crag(b, 0.5, -0.46, 0.27, 0.62, { steps: 3, slim: 0.5, frost: 0.55 });
      crag(b, -0.5, -0.44, 0.28, 0.5, { steps: 3, slim: 0.5, frost: 0.55 });
      b.use(MINT, { vary: 0, snow: 0.6 }).move(0, 0.043, 0.38, () => b.lathe([[0.25, 0], [0.24, 0.003], [0.21, 0.003]], 28));
      team(b, 0);
      b.move(0, 0.043, 0.38, () => b.lathe([[0.2, 0.001], [0.12, 0.003]], 28));
    },
    walls: (b) => {
      // Le portail : une bouche de béton dans le rocher, cernée de voussoirs peints, deux battants glissés de côté.
      b.use(CONCRETE, { vary: 0.008, snow: 0.7 }).move(0, -0.05, -0.05, () => b.slab(arch(0.74, 0.55, 14), 0.4));
      b.move(0, 0.045, front, () => {
        const [r, y] = [0.315, 0.13];
        for (let k = 0; k < 13; k++) { const a = ((k + 0.5) / 13) * Math.PI; if (k % 2) cream(b, 0); else team(b, 0); b.move(Math.cos(a) * r, y + Math.sin(a) * r, 0.004, () => b.roll(a - Math.PI / 2, () => b.box(0.079, 0.055, 0.028, { bevel: 0, middle: true }))); }
        b.use('#3b3836', { vary: 0, snow: 0 }).face(arch(0.56, 0.41, 14).map(([x, p]): Vec3 => [x, p, 0.003]));
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 });
        for (const [x, h] of [[-0.11, 0.24], [0, 0.29], [0.11, 0.24]] as const) b.move(x, 0.02, 0.005, () => b.face(box(0.055, h).map(([p, q]): Vec3 => [p, q, 0])));
        for (const s of [-1, 1]) {
          const leaf = Array.from({ length: 7 }, (_, k): Flat => { const a = (k / 6) * (Math.PI / 2); return [s * Math.cos(a) * 0.275, 0.13 + Math.sin(a) * 0.275]; }).filter(([x]) => Math.abs(x) > 0.17);
          const line: Flat[] = [[s * 0.17, 0], [s * 0.275, 0], ...leaf, [s * 0.17, 0.13 + Math.sqrt(0.275 ** 2 - 0.17 ** 2)]];
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(0, 0, 0.014, () => b.slab(s > 0 ? line : [...line].reverse(), 0.016));
          b.use(SHELLAC, { vary: 0, snow: 0.1 });
          for (const y0 of [0.07, 0.17]) b.face(box(0.1, 0.022, s * 0.222, y0).map(([p, q]): Vec3 => [p, q, 0.0235]));
        }
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.1 }).tube([[-0.4, 0.002, 0.03], [0.4, 0.002, 0.03]], 0.007, 4);
      });
      // La salle des cartes, en porte-à-faux au-dessus du vide : deux dalles, un bandeau de verre.
      b.move(-0.02, 0, -0.17, () => {
        const [w, d, y0, y1] = [0.66, 0.4, 0.64, 0.78];
        b.use(CONCRETE, { vary: 0.008, snow: 0.6 });
        loft(b, oblong(w + 0.06, d + 0.06, 0.05, 2), [[-0.04, y0 - 0.05], [0, y0 - 0.02], [0, y0], [-0.02, y0 + 0.004]]);
        walls(b, w, d, (len, side) => { const n = side % 2 ? 4 : 7; for (let k = 0; k < n; k++) { const kind = [0, 2, 0, 0, 2, 0, 1][(k + side) % 7]; const [x0, x1] = [(k / n - 0.5) * len, ((k + 1) / n - 0.5) * len]; b.use([SEA, TEAK, LAMP][kind], { glow: kind === 2 ? 2 : kind ? 0 : 1, vary: 0.03, snow: 0 }).face([[x0, y0, -0.02], [x1, y0, -0.02], [x1, y1, 0.01], [x0, y1, 0.01]]); b.use(SHELLAC, { vary: 0, snow: 0.2 }); bar(b, [x0, y0, -0.016], [x0, y1, 0.014], 0.012, 0.016); } });
        b.use(CONCRETE, { vary: 0, snow: 1 });
        loft(b, oblong(w + 0.12, d + 0.12, 0.06, 2), [[-0.03, y1], [0, y1 + 0.014], [0, y1 + 0.05], [-0.02, y1 + 0.056]]);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 });
        loft(b, oblong(w + 0.12, d + 0.12, 0.06, 2), [[0, y1 + 0.018], [0.006, y1 + 0.02], [0.006, y1 + 0.042], [0, y1 + 0.044]], false);
        b.use(SNOW, { vary: 0.01, snow: 1 });
        loft(b, oblong(w + 0.02, d + 0.03, 0.08, 2), [[0, y1 + 0.052], [0.008, y1 + 0.08], [-0.02, y1 + 0.095], [-0.06, y1 + 0.1]]);
      });
      // L'enceinte : la pierre plate en lits minces, un chaperon de béton, une bande d'émail.
      for (const [u0, u1] of [[0.066, 0.36], [0.64, 0.934]]) {
        courses(b, arc(0.845, -0.02, 0.845, 0.17, u0, u1), { rows: 4, width: 0.15, deep: 0.012, colors: FLAG, wild: 0.5, snow: 0.3, bend: 8 });
        b.use(FLAG[0], { vary: 0.02, snow: 0.3 });
        curtain(b, 0.835, 0.05, 0.0, 0.17, u0, u1, 12);
        b.use(CONCRETE, { vary: 0, snow: 1 });
        curtain(b, 0.865, 0.085, 0.168, 0.196, u0, u1, 16);
      }
    },
    roof: (b) => {
      b.move(0, 0, 0, () => snowlay(b, (u, v) => { const a = (u - 0.5) * 1.9; return [Math.sin(a) * 0.372, 0.125 + Math.cos(a) * 0.372, lerp(0.15, -0.2, v)]; }, 0, 1, 0, 0.9, 0.05, 8));
      // L'antenne des sommets, une parabole qui écoute le ciel.
      b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[-0.04, 0.95, -0.48], [-0.04, 1.2, -0.48]], [0.014, 0.008], 6);
      b.move(-0.04, 1.2, -0.48, () => starburst(b, 0.075, 12));
      b.move(0.2, 0.93, -0.2, () => { b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0, -0.06, 0], [0, 0.05, 0]], 0.014, 6); b.move(0, 0.1, 0.02, () => b.turn(0.4, () => b.pitch(0.95, () => { b.use(SHELLAC, { vary: 0, snow: 0.6 }).lathe([[0.02, -0.04], [0.075, -0.01], [0.105, 0.03]], 16); b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.105, 0.03], [0.07, -0.002]], 16); b.use(CREAM, { vary: 0, snow: 0.3 }).lathe([[0.07, -0.002], [0, -0.026]], 14); b.use(CHROME, { glow: 1, vary: 0 }).tube([[0, -0.02, 0], [0, 0.06, 0]], 0.006, 4); }))); });
      // Des skis pour barrière, plantés en rang.
      for (const u of [0.13, 0.19, 0.25, 0.75, 0.81]) { const p = polar(u, 0.73); skis(b, p[0], p[2], u * TAU, 0.042); }
    },
    trade: (b) => dyed(b, { [MINT]: SEA }, () => plain.trade(b)),
    decor: (b) => {
      b.move(-0.24, 0.045, 0.62, () => { b.use(TEAK, { vary: 0.02 }).tube([[0, -0.03, 0], [0, 0.17, 0]], 0.009, 5); b.use('#ffe0a0', { glow: 3, vary: 0, snow: 0.3 }).move(0, 0.2, 0, () => b.ball(0.036, 0.036, 0.036)); });
      b.move(0.02, 0.045, 0.36, () => b.turn(0.5, () => b.size(0.95, 0.95, 0.95, () => groomer(b))));
    },
  };
};

const barracks6: (plain: Craft) => Partial<Craft> = (plain) => {
  const cell = cupola(0.165, 0.37, 0.03);
  const collar = arc(0.5, 0.385, 0.665, 0.462, 0.952, 0.048);
  const cells = [0.118, 0.2, 0.282, 0.364, 0.636, 0.718, 0.8, 0.882];
  return {
    base: (b) => {
      perch(b, YARD5, [[0.35, -0.72, 0.07]]);
      // Le cloître est taillé dans une couronne de roche ; elle est plus haute du côté du vent.
      for (const [u, h, r] of [[0.159, 0.56, 0.14], [0.241, 0.66, 0.15], [0.323, 0.78, 0.17], [0.42, 1.0, 0.21], [0.5, 0.82, 0.2], [0.58, 0.92, 0.2], [0.677, 0.76, 0.17], [0.759, 0.6, 0.15], [0.841, 0.52, 0.14]] as const) { const p = polar(u, 0.79); crag(b, p[0], p[2], r, h, { steps: h > 0.7 ? 3 : 2, slim: 0.6, green: 0, frost: 0.5 }); }
      // Sous le bouclier, il fait doux : l'herbe pousse, et l'on s'entraîne pieds nus.
      b.use('#a9c46a', { vary: 0.02, snow: 0.5 }).lathe([[0.6, 0.04], [0.28, 0.05]], 28);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }).lathe([[0.285, 0.046], [0.28, 0.058], [0.268, 0.058]], 28);
      team(b, 0);
      b.lathe([[0.268, 0.058], [0.215, 0.0575]], 28);
      b.use('#eef2f0', { vary: 0.01, snow: 0.8 }).lathe([[0.217, 0.0565], [0, 0.058]], 24);
    },
    walls: (b) => {
      // Entre les rochers, huit cellules rondes, un hublot chacune.
      for (const [k, u] of cells.entries()) {
        const p = polar(u, 0.7);
        b.move(p[0], 0, p[2], () => b.turn(u * TAU, () => { b.use(CERAMIC, { vary: 0, snow: 0.9 }).lathe(turned(cell, 0, 0.99, 4), 11); porto(b, cell, 0, 0.36, 0.062, k % 3 === 1); }));
      }
      for (const u of [0.1, 0.18, 0.26, 0.34, 0.66, 0.74, 0.82, 0.9]) round1(b, u, 0.53, 0.05, () => { ceramic(b); b.lathe([[0.026, 0], [0.013, 0.04], [0.017, 0.24], [0.055, 0.345]], 7); });
    },
    roof: (b) => {
      shell(b, collar, 32, 1, 0.02, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
      teeth(b, collar, 32, 0.055, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
      ceramic(b);
      curtain(b, 0.77, 0.115, 0.425, 0.468, 0.048, 0.952, 28);
      b.use(DEEP, { glow: 1, vary: 0, snow: 0.3 });
      for (let k = 0; k < 28; k++) { const s = arc(0.774, 0.438, 0.774, 0.452, 0.048, 0.952); b.face([s(k / 28, 0), s((k + 1) / 28, 0), s((k + 1) / 28, 1), s(k / 28, 1)]); }
      // Aux joints de la roche et de la céramique, les cristaux poussent.
      for (const [u, y, s] of [[0.159, 0.46, 0.17], [0.3, 0.46, 0.24], [0.375, 0.47, 0.28], [0.62, 0.47, 0.3], [0.7, 0.46, 0.22], [0.82, 0.46, 0.17]] as const) { const p = polar(u, 0.79, y); geode(b, p[0], p[1], p[2], s, 4, [Math.sin(u * TAU) * 0.4, Math.cos(u * TAU) * 0.4]); }
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      // Les anneaux à traverser, la balle qui danse sur un souffle de lumière, la mousse des cimes.
      for (const [x, y, z, r, a] of [[-0.12, 0.2, 0.03, 0.1, 0.5], [0.13, 0.26, -0.06, 0.085, -0.5]] as const) {
        b.use('#d3e4ea', { vary: 0, snow: 0.3 }).tube([[x, 0.05, z], [x, y - r, z]], [0.014, 0.008], 5);
        b.move(x, y, z, () => b.turn(a, () => b.pitch(Math.PI / 2, () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[r - 0.014, -0.012], [r + 0.004, -0.012], [r + 0.004, 0.012], [r - 0.014, 0.012], [r - 0.014, -0.012]], 14); })));
      }
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0.01, 0.056, 0.13, () => b.lathe([[0.05, 0], [0, 0.014]], 12));
      b.use(CERAMIC, { vary: 0, snow: 0.4 }).move(0.01, 0.17, 0.13, () => b.ball(0.045, 0.045, 0.045));
      for (const [x, z, s] of [[-0.3, -0.22, 0.09], [0.31, -0.18, 0.1], [0, -0.38, 0.11], [0.36, 0.14, 0.07]] as const) b.use('#8fb556', { vary: 0.05, snow: 0.6 }).move(x, 0.045, z, () => b.ball(s, s * 0.55, s, { detail: 0 }));
      blooms(b, 8, (k) => [Math.sin(k * 2.4) * 0.4, 0.09 + (k % 3) * 0.012, Math.cos(k * 2.4) * 0.36], 0.016, ['#ffffff', '#c9b8ff', '#ffb6c9']);
    },
  };
};

// ------------------------------------------------------------- marchés

const PLAZA: Reach = (a) => 0.765 + 0.015 * Math.sin(a * 3 + 0.6);
/** Les deux étals, tournés l'un vers l'autre, à gauche et à droite de la place. */
const stalls = (b: Builder, draw: (s: number) => void): void => { b.move(-0.47, 0, 0.115, () => b.turn(1.02, () => draw(-1))); b.move(0.475, 0, 0.1, () => b.turn(-1.02, () => draw(1))); };
/** Un étal : ses quatre montants, l'auvent rayé, le comptoir dont le dessus est à 0,182. */
function stall(b: Builder, o: { low?: number; high?: number; post: (x: number, z: number, y: number) => void; top: () => void; snow?: boolean }): void {
  const { low = 0.42, high = 0.6, post, top, snow = false } = o;
  for (const s of [-1, 1]) { post(s * 0.235, 0.16, low + 0.012); post(s * 0.225, -0.125, high); }
  awning(b, 0.46, [high + 0.012, -0.15], [low + 0.012, 0.19], 5, 1.1, 0.02);
  if (snow) snowlay(b, pan([-0.253, low + 0.012, 0.19], [0.253, low + 0.012, 0.19], [0.23, high + 0.012, -0.15], [-0.23, high + 0.012, -0.15]), 0.0, 1, 0.74, 1.02, 0.03, 5);
  top();
}

const market2: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cz, w, d] = [-0.385, 0.92, 0.4];
  const roof = pan([-0.51, 0.485, -0.1], [0.51, 0.485, -0.1], [0.48, 0.84, -0.45], [-0.48, 0.84, -0.45], 0.012);
  const lee = pan([0.5, 0.58, -0.64], [-0.5, 0.58, -0.64], [-0.48, 0.84, -0.45], [0.48, 0.84, -0.45], 0.01);
  const tall = (z: number): number => (z > -0.45 ? lerp(0.8, 0.46, (z + 0.45) / 0.33) : lerp(0.8, 0.55, (-0.45 - z) / 0.18));
  return {
    base: (b) => {
      bed(b, PLAZA, { width: 0.21, deep: 0.028, slabs: 2, tufts: 3, drifts: [[-0.62, -0.22, 0.07], [0.3, 0.3, 0.05]] });
      crag(b, -0.34, -0.62, 0.21, 1.02, { steps: 4, slim: 0.5 });
      crag(b, 0.32, -0.64, 0.19, 0.78, { steps: 4, slim: 0.5 });
      b.use(STONES[1], { vary: 0.02, snow: 0.6 }).move(0, 0, cz, () => loft(b, oblong(w + 0.06, d + 0.08, 0.02), [[0, -0.2], [0, 0.05], [-0.01, 0.062]]));
      b.move(0, 0, cz, () => walls(b, w + 0.06, d + 0.08, (len) => blocks(b, sheer(len, -0.02, 0.055), 1, 0.17, (_, k) => b.use(STONES[k % 5], { vary: 0.05, snow: 0.6 }), { depth: 0.018, share: 0.8 }), [0, 1, 3]));
    },
    walls: (b) => {
      // Une galerie de dalles dressées : des piles, des linteaux, la montagne derrière.
      b.move(0, 0, cz, () => {
        fort(b, w, d, 0.02, 0.56, 0, { rows: 4, width: 0.2, deep: 0.03, which: [2] });
        for (const s of [-1, 1]) b.move(s * (w / 2), 0, 0, () => b.turn((s * Math.PI) / 2, () => under(b, d, 0.02, (x) => tall(cz - s * x), { rows: 4, width: 0.17, deep: 0.03 })));
        inner(b, w - 0.02, d - 0.02, 0.06, 0.58, '#8d8377');
      });
      for (const x of [-0.42, -0.145, 0.145, 0.42]) b.use(STONES[x < 0 ? 0 : 3], { vary: 0.04, snow: 0.2 }).move(x, 0.05, -0.17, () => b.box(0.085, 0.36, 0.085, { bevel: 0, taper: 0.84 }));
      for (const [x, l] of [[-0.31, 0.36], [0.02, 0.32], [0.32, 0.32]] as const) b.use(STONES[x > 0.1 ? 1 : 0], { vary: 0.04, snow: 0.8 }).move(x, 0.4, -0.165, () => b.box(l - 0.006, 0.08, 0.12, { bevel: 0.014 }));
      for (const x of [-0.145, 0.145]) b.move(x, 0.44, -0.1, () => boss(b, 0.05, 9));
    },
    roof: (b) => {
      lauzes(b, roof, { rows: 5, width: 0.155, thick: 0.03, dye: (row, k) => (row === 3 ? 2 : row === 2 || (row === 1 && k % 2) ? 1 : 0) });
      lauzes(b, lee, { rows: 2, width: 0.18, thick: 0.03 });
      ballast(b, roof, 0.12, 5);
      snowlay(b, roof, 0.03, 0.36, 0.8, 0.99, 0.045, 5);
      caps(b, (u) => [lerp(-0.5, 0.5, u), 0.86, -0.45], { wide: 0.13, thick: 0.034, width: 0.16, colors: LAUZE });
      for (const s of [-1, 1]) b.move(s * 0.47, 0.87, -0.45, () => b.turn((s * Math.PI) / 2, () => horns(b, 0.95, HORN, undefined, 7)));
      stalls(b, () => stall(b, {
        post: (x, z, y) => { b.use(STONES[x > 0 ? 0 : 2], { vary: 0.04, snow: 0.2 }).move(x, -0.05, z, () => b.box(0.05, y + 0.05, 0.05, { bevel: 0, taper: 0.8 })); b.use(GILT, METAL).move(x, y - 0.03, z, () => b.box(0.052, 0.026, 0.052, { bevel: 0 })); },
        top: () => {
          for (const s of [-1, 1]) b.use(STONES[2], { vary: 0.04, snow: 0.2 }).move(s * 0.16, -0.05, 0, () => b.box(0.07, 0.2, 0.16, { bevel: 0 }));
          b.use(STONES[0], { vary: 0.03, snow: 0.7 }).move(0, 0.15, 0, () => b.box(0.44, 0.032, 0.21, { bevel: 0 }));
        },
      }));
    },
    trade: (b) => dyed(b, { [PATINA]: '#9c6b34' }, () => plain.trade(b)),
    decor: (b) => {
      for (const s of [-1, 1]) garland(b, [0, 1.1, -0.43], [s * 0.62, 0.46, 0.355], 8, 0.07);
      // La chèvre du colporteur attend, ses ballots sur le dos.
      b.move(0.1, 0.03, 0.4, () => b.turn(-0.5, () => { goat(b, '#efe4d2', '#a9825e', { s: 1.05, quilt: true }); for (const s of [-1, 1]) b.use(s > 0 ? '#c9543f' : '#e6b04a', { vary: 0.04, snow: 0.4 }).move(s * 0.09, 0.15, -0.03, () => b.ball(0.045, 0.045, 0.06, { detail: 0 })); }));
    },
  };
};

const market3: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cz, w, d, floor] = [-0.36, 0.84, 0.42, 0.062];
  const front = cz + d / 2;
  return {
    base: (b) => {
      bed(b, PLAZA, { width: 0.16, wild: 0.7, slabs: 6, drifts: [[0.62, -0.25, 0.07], [-0.66, 0.05, 0.05]] });
      crag(b, 0.4, -0.58, 0.21, 0.9, { steps: 4, slim: 0.5 });
      crag(b, -0.4, -0.6, 0.19, 0.66, { steps: 3, slim: 0.5 });
      b.use(STONES[1], { vary: 0.02, snow: 0.6 }).move(0, 0, cz, () => loft(b, oblong(w + 0.1, d + 0.08, 0.02), [[0, -0.2], [0, 0.05], [-0.01, floor]]));
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        // Le bas est une halle de pierre à trois arches, le haut un grenier de mélèze qui la déborde.
        fort(b, w, d, 0.02, 0.45, 0, { rows: 4, width: 0.17, wild: 0.65, deep: 0.02, which: [1, 2, 3] });
        inner(b, w - 0.02, d - 0.02, 0.06, 0.45, '#7d7266');
        b.move(0, 0, d / 2 - 0.02, () => {
          const [r, spring, bay] = [0.112, 0.235, 0.28];
          for (const s of [-1, 0, 1]) {
            const x = s * bay;
            const ring = Array.from({ length: 9 }, (_, k): Flat => { const a = Math.PI * (1 - k / 8); return [x + Math.cos(a) * r, spring + Math.sin(a) * r]; });
            const top = 0.45;
            b.use(STONES[1], { vary: 0.02, snow: 0.2 });
            for (let k = 0; k < 8; k++) b.face([[ring[k][0], ring[k][1], 0.02], [ring[k + 1][0], ring[k + 1][1], 0.02], [ring[k + 1][0], top, 0.02], [ring[k][0], top, 0.02]]);
            for (const q of [-1, 1]) { const [p0, p1] = q < 0 ? [x - bay / 2, x - r] : [x + r, x + bay / 2]; b.face([[p0, 0.04, 0.02], [p1, 0.04, 0.02], [p1, top, 0.02], [p0, top, 0.02]]); b.use('#8d8377', { vary: 0.02, snow: 0 }).face(q < 0 ? [[x - r, 0.04, 0.02], [x - r, 0.04, -0.06], [x - r, spring, -0.06], [x - r, spring, 0.02]] : [[x + r, 0.04, -0.06], [x + r, 0.04, 0.02], [x + r, spring, 0.02], [x + r, spring, -0.06]]).use(STONES[1], { vary: 0.02, snow: 0.2 }); }
            for (let k = 0; k < 7; k++) { const a = ((k + 0.5) / 7) * Math.PI; b.use(STONES[(k * 2) % 5], { vary: 0.05, snow: 0.4 }).move(x + Math.cos(a) * (r + 0.022), spring + Math.sin(a) * (r + 0.022), 0.026, () => b.roll(a - Math.PI / 2, () => b.box(0.056, k === 3 ? 0.06 : 0.046, 0.032, { bevel: 0, middle: true }))); }
          }
          for (const x of [-0.42, -0.14, 0.14, 0.42]) for (let k = 0; k < 3; k++) b.use(STONES[(k * 2 + (x > 0 ? 1 : 0)) % 5], { vary: 0.05, snow: 0.3 }).move(x, 0.03 + k * 0.066, 0.02, () => b.box(k % 2 ? 0.052 : 0.066, 0.063, 0.06, { bevel: 0 }));
        });
        b.use(LARCH_DARK, { vary: 0.03, snow: 0.2 }).move(0, 0.44, 0.02, () => b.box(w + 0.1, 0.03, d + 0.12, { bevel: 0 }));
        b.move(0, 0, 0.02, () => {
          planks(b, w + 0.04, d + 0.06, 0.47, 0.72, 4, { over: 0.03 });
          walls(b, w + 0.04, d + 0.06, (_, side) => { for (const x of side % 2 ? [0] : side ? [] : [-0.3, -0.1, 0.1, 0.3]) b.move(x, 0.52, 0.006, () => { sash(b, 0.075, 0.12, { frame: LARCH[2], lit: Math.abs(x) < 0.2, bars: [1, 1] }); shutters(b, 0.075, 0.12); }); });
        });
      });
    },
    roof: (b) => {
      b.move(0, 0, cz + 0.02, () => { const roof = chaletRoof(b, 1.06, 0.76, 0.64, 1.09, { rows: 5, width: 0.16, stones: 3 }); snowlay(b, roof[1], 0.05, 0.95, 0, 0.4, 0.05, 6); snowlay(b, roof[0], 0.7, 0.99, 0, 0.22, 0.045, 4); });
      // Le petit toit du porche, sous lequel pend la balance publique.
      b.move(0, 0, -0.06, () => b.turn(Math.PI / 2, () => { for (const s of slopes(0.24, 0.44, 0.425, 0.66, 0.01)) lauzes(b, s, { rows: 3, width: 0.13, dye: (row) => (row === 1 ? 1 : 0) }); caps(b, (u) => [lerp(-0.12, 0.12, u), 0.675, 0], { wide: 0.08, thick: 0.024, width: 0.12, colors: LAUZE }); }));
      for (const s of [-1, 1]) { b.use(LARCH[0], { vary: 0.04, snow: 0.2 }).move(s * 0.165, 0.0, 0.0, () => b.box(0.034, 0.43, 0.034, { bevel: 0 })); b.use(STONES[2], { vary: 0.03, snow: 0.5 }).move(s * 0.165, 0, 0, () => b.box(0.07, 0.06, 0.07, { bevel: 0 })); }
      stalls(b, () => stall(b, {
        post: (x, z, y) => void b.use(LARCH[x > 0 ? 0 : 1], { vary: 0.05, snow: 0.2 }).move(x, -0.05, z, () => b.box(0.03, y + 0.05, 0.03, { bevel: 0 })),
        top: () => {
          for (const s of [-1, 1]) b.use(STONES[1], { vary: 0.05, snow: 0.2 }).move(s * 0.16, -0.05, 0, () => b.box(0.08, 0.2, 0.15, { bevel: 0 }));
          for (let k = 0; k < 3; k++) b.use(LARCH[k], { vary: 0.05, snow: 0.4 }).move(0, 0.152, (k - 1) * 0.066, () => b.box(0.43, 0.03, 0.062, { bevel: 0 }));
        },
      }));
    },
    // Le blé ne pousse pas ici : ce que l'on porte au marché en gerbe, c'est le foin.
    trade: (b) => dyed(b, { [PLASTER]: LARCH[2], '#7a5034': LARCH_DARK, '#dcae56': '#b4bb74', '#8fbf45': '#8db993', '#a9d65c': '#a9cfa6' }, () => plain.trade(b)),
    decor: (b) => {
      for (const s of [-1, 1]) garland(b, [s * 0.1, 1.05, front - 0.12], [s * 0.61, 0.46, 0.355], 8, 0.07);
      stray(b, 0.03, 0.42, -0.6, 1, 0, 0.03, 0.85);
    },
  };
};

/** Une petite locomotive à crémaillère, la chaudière penchée pour que l'eau reste droite dans la pente ; elle va vers +x. */
function rackEngine(b: Builder): void {
  wheels(b, 0.055, 0.046, 0.028);
  b.use(IRON, { vary: 0.02, snow: 0.3 }).move(0, 0.034, 0, () => b.box(0.21, 0.024, 0.11, { bevel: 0 }));
  b.move(-0.06, 0.056, 0, () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
    loft(b, oblong(0.078, 0.1, 0.008), [[0, 0], [0, 0.07]], false);
    b.use(LAMP, { glow: 2, vary: 0, snow: 0 });
    loft(b, oblong(0.07, 0.092, 0.006), [[0, 0.07], [0, 0.105]], false);
    b.use(IRON, { vary: 0.02, snow: 1 });
    loft(b, oblong(0.1, 0.12, 0.01), [[0, 0.104], [0, 0.114], [-0.012, 0.122]]);
  });
  b.move(-0.02, 0.1, 0, () => b.roll(-Math.PI / 2 - 0.16, () => { b.use('#3f4a50', { vary: 0.01, snow: 0.3 }).lathe([[0.038, 0], [0.038, 0.115], [0.03, 0.125], [0, 0.128]], 10); b.use('#d9a441', { glow: 1, vary: 0, snow: 0.2 }); for (const y of [0.03, 0.085]) b.lathe([[0.04, y], [0.042, y + 0.004], [0.04, y + 0.01]], 10); }));
  b.use(COPPER, { vary: 0.02, snow: 0.2 }).move(0.065, 0.12, 0, () => b.lathe([[0.016, 0], [0.014, 0.06], [0.026, 0.085], [0.018, 0.09]], 9));
  b.use('#ffd98a', { glow: 2, vary: 0, snow: 0 }).move(0.108, 0.075, 0, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
}

const market4: (plain: Craft) => Partial<Craft> = (plain) => {
  const [z0, z1, bay, n] = [-0.53, -0.17, 0.31, 3];
  const [mid, len] = [(z0 + z1) / 2, n * bay];
  return {
    base: (b) => {
      bed(b, PLAZA, { ...DRESS, width: 0.2, slabs: 0, tufts: 3, drifts: [[0.68, -0.18, 0.06]] });
      crag(b, -0.56, -0.38, 0.22, 1.08, { steps: 4, slim: 0.42 });
      crag(b, 0.12, -0.68, 0.17, 0.6, { steps: 3, slim: 0.4 });
      crag(b, 0.56, -0.5, 0.17, 0.66, { steps: 3, slim: 0.42 });
      b.use(GRANITE[0], { vary: 0.02, snow: 0.6 }).move(0, 0, mid + 0.03, () => loft(b, oblong(len + 0.06, 0.5, 0.01), [[0.01, -0.2], [0.01, 0.055], [0, 0.07], [0, 0.09]]));
      b.use(PALE, { vary: 0.02, snow: 0.7 }).move(0, 0, -0.08, () => b.box(0.3, 0.05, 0.12, { bevel: 0 }));
    },
    walls: (b) => {
      // Le marché se tient sous le viaduc : trois arches, trois boutiques ; là-haut, le petit train livre.
      arcade(b, { n, bay, r: 0.122, spring: 0.36, top: 0.66, z0, z1, foot: 0, wall: GRANITE[0], shut: (k) => void b.use(k === 1 ? LAMP : '#59646c', { glow: k === 1 ? 2 : 0, vary: 0.02, snow: 0 }) });
      for (const x of [-bay, 0, bay]) claveaux(b, x, 0.36, 0.122, z1 + 0.008, 7, [PALE, GRANITE[2]], 0.04);
      for (const x of [-1.5, -0.5, 0.5, 1.5]) {
        b.use(PALE, { vary: 0.02, snow: 0.5 }).move(x * bay, 0.34, z1, () => b.box(0.075, 0.026, 0.05, { bevel: 0 }));
        for (let k = 0; k < 3; k++) b.use(GRANITE[(k + 2) % 3], { vary: 0.05, snow: 0.2 }).move(x * bay, 0.09 + k * 0.083, z1 - 0.005, () => b.box(k % 2 ? 0.05 : 0.064, 0.08, 0.034, { bevel: 0 }));
      }
      for (const s of [-1, 1]) b.move((s * len) / 2, 0, mid, () => b.turn((s * Math.PI) / 2, () => blocks(b, sheer(z1 - z0, 0.1, 0.64), 7, 0.1, (_, k) => b.use(GRANITE[k % 3], { vary: 0.05, snow: 0.2 }), { depth: 0.009, share: 0.4, gap: 0.02 })));
      b.use(PALE, { vary: 0.02, snow: 0.8 }).move(0, 0, mid, () => loft(b, oblong(len, z1 - z0, 0.01), [[0, 0.645], [0.03, 0.662], [0.03, 0.69], [0, 0.7]]));
      // Le parapet, le pilier de l'horloge.
      for (const z of [z0, z1]) b.use(SNOW, { vary: 0.01, snow: 1 }).move(z === z1 ? -0.31 : 0, 0.696, z, () => b.box(z === z1 ? 0.3 : len, 0.02, 0.05, { bevel: 0.008 }));
      b.use(GRANITE[1], { vary: 0.02, snow: 0.3 }).move(0, 0.66, z1 + 0.01, () => b.slab([[-0.17, 0], [0.17, 0], [0.17, 0.07], [0.125, 0.07], [0.125, 0.13], [-0.125, 0.13], [-0.125, 0.07], [-0.17, 0.07]], 0.09));
      for (const s of [-1, 1]) b.use(SNOW, { vary: 0.01, snow: 1 }).move(s * 0.148, 0.728, z1 + 0.01, () => b.box(0.05, 0.02, 0.1, { bevel: 0.006 }));
    },
    roof: (b) => {
      // La voie sort du rocher par un tunnel.
      b.move(-0.47, 0.69, mid, () => b.turn(Math.PI / 2, () => {
        b.use(GRANITE[1], { vary: 0.03, snow: 0.5 }).move(0, -0.02, -0.05, () => b.slab(arch(0.36, 0.34, 8), 0.1));
        vaulted(b, 0, 0, 0.095, 0.095, 0.004, { n: 7, w: 0.042, deep: 0.03, colors: [PALE, ...GRANITE] });
      }));
      track(b, (f) => [lerp(-0.46, 0.46, f), 0.702, mid + 0.02], 11, 0.045);
      // Dans la pente, la locomotive pousse : elle reste en bas du convoi.
      b.move(-0.27, 0.718, mid + 0.02, () => b.size(1.15, 1.15, 1.15, () => rackEngine(b)));
      const goods = [['#e9a63a', '#f0c65a'], ['#8fb96a', '#a9cf80']] as const;
      for (const [k, x] of [-0.03, 0.3].entries()) b.move(x, 0.718, mid + 0.02, () => tub(b, goods[k], k === 1));
      // Le lambrequin des boutiques.
      const edge: Spot = (u, v) => [lerp(-len / 2, len / 2, u), 0.652 + v * 0.03, z1 + 0.034];
      teeth(b, edge, 17, 0.075, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
      stalls(b, () => stall(b, {
        snow: true,
        post: (x, z, y) => { b.use(IRON, { vary: 0.02, snow: 0.2 }).tube([[x, -0.05, z], [x, y, z]], 0.012, 6); b.use(PALE, { vary: 0.02, snow: 0.5 }).move(x, -0.05, z, () => b.box(0.05, 0.1, 0.05, { bevel: 0 })); },
        top: () => {
          for (const s of [-1, 1]) b.use(GRANITE[1], { vary: 0.03, snow: 0.2 }).move(s * 0.16, -0.05, 0, () => b.box(0.07, 0.2, 0.16, { bevel: 0 }));
          b.use(PALE, { vary: 0.02, snow: 0.6 }).move(0, 0.152, 0, () => b.box(0.44, 0.03, 0.21, { bevel: 0.006 }));
        },
      }));
    },
    trade: (b) => dyed(b, { [DRESSED]: PALE }, () => plain.trade(b)),
    decor: (b) => {
      for (const s of [-1, 1]) { gaslight(b, s * 0.33, 0.6, 0.36); garland(b, [s * 0.12, 0.86, z1 + 0.03], [s * 0.61, 0.46, 0.355], 7, 0.06); }
    },
  };
};

const market5: (plain: Craft) => Partial<Craft> = (plain) => {
  const slab: Spot = (u, v) => [lerp(-0.6, 0.6, u) * lerp(1, 0.86, v), lerp(0.8, 0.56, v) + 0.02 * Math.sin(v * Math.PI), lerp(0.1, -0.69, v)];
  const [hx, hy, hz, hr] = [-0.24, 0.985, -0.05, 0.17];
  return {
    base: (b) => {
      deck(b, PLAZA, 0.92, [[0.55, -0.45, 0.09], [-0.66, -0.16, 0.07], [-0.12, 0.64, 0.05]]);
      crag(b, -0.22, -0.66, 0.22, 1.12, { steps: 4, slim: 0.5, frost: 0.6 });
      crag(b, 0.34, -0.63, 0.17, 0.62, { steps: 3, slim: 0.45, frost: 0.6 });
      b.use(CONCRETE, { vary: 0.008, snow: 0.6 }).move(0, 0, -0.4, () => loft(b, oblong(0.96, 0.46, 0.03), [[0, -0.1], [0, 0.066], [-0.01, 0.078]]));
    },
    walls: (b) => {
      dyed(b, { [MINT]: SEA, '#8a5a34': TEAK }, () => plain.walls(b));
      // Deux joues de pierre plate prennent la boutique en pince.
      for (const s of [-1, 1]) b.move(s * 0.5, 0, -0.39, () => {
        for (const side of [0, 1, 3]) b.turn((side * Math.PI) / 2, () => b.move(0, 0, side ? 0.045 : 0.2, () => flagstones(b, side ? 0.4 : 0.1, 0.0, side ? 0.6 : 0.63, 0, 0.12)));
        b.use(FLAG[1], { vary: 0.02, snow: 0.4 }).box(0.09, 0.58, 0.39, { bevel: 0 });
      });
      b.move(0, 0, -0.62, () => b.turn(Math.PI, () => flagstones(b, 1.0, 0, 0.55, 0, 0.14)));
    },
    roof: (b) => {
      // Une dalle tendue vers la place, si loin du mur que l'on se demande ce qui la tient.
      shell(b, slab, 14, 4, 0.05, () => b.use(CONCRETE, { vary: 0.006, snow: 1 }), () => b.use(TEAK, { vary: 0.03, snow: 0 }), () => b.use(CONCRETE, { vary: 0, snow: 0.7 }));
      const n = 17;
      for (let k = 0; k < n; k++) { const [p, q] = [slab(k / n, 0), slab((k + 1) / n, 0)]; if (k % 2) cream(b, 0); else team(b, 0); b.face([[p[0], p[1] - 0.05, p[2] + 0.022], [q[0], q[1] - 0.05, q[2] + 0.022], [q[0], q[1] + 0.012, q[2] + 0.006], [p[0], p[1] + 0.012, p[2] + 0.006]]).face([[p[0], p[1] + 0.012, p[2] + 0.006], [q[0], q[1] + 0.012, q[2] + 0.006], [q[0], q[1] + 0.003, q[2] - 0.05], [p[0], p[1] + 0.003, p[2] - 0.05]]); }
      snowlay(b, slab, 0.02, 0.98, 0.16, 1, 0.06, 9);
      b.use('#ffd98a', { glow: 2, vary: 0, snow: 0 }).tube([over(slab, 0.03, 0.08, -0.06), over(slab, 0.97, 0.08, -0.06)], 0.009, 4);
      // La gare d'arrivée : la grande roue, son câble, la cabine rouge qui livre.
      b.use(CONCRETE, { vary: 0.008, snow: 0.7 }).move(hx, 0.6, hz - 0.06, () => b.turn(-Math.PI / 2, () => b.slab([[-0.09, 0.14], [0.02, 0.14], [0.09, 0.355], [0.03, 0.365]], 0.09)));
      b.use(MUSTARD, { vary: 0, snow: 0.4 }).move(hx, hy, hz, () => b.lathe([[hr - 0.05, -0.012], [hr, -0.018], [hr - 0.016, 0], [hr, 0.018], [hr - 0.05, 0.012], [hr - 0.05, -0.012]], 18));
      for (let k = 0; k < 5; k++) b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[hx, hy, hz], polar(k / 5, hr - 0.04).map((x, i) => x + [hx, hy, hz][i]) as unknown as Vec3], 0.011, 4);
      b.use(SHELLAC, { vary: 0, snow: 0.8 }).move(hx, hy, hz, () => b.lathe([[0.04, -0.05], [0.04, 0.03], [0, 0.045]], 10));
      b.use('#4d5a5e', { vary: 0, snow: 0.2 });
      for (const s of [-1, 1]) b.tube([[hx + s * hr, hy, hz], [hx + s * 0.07, 1.06, -0.62]], 0.007, 4);
      b.tube(Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8 - 0.5) * Math.PI; return [hx + Math.sin(a) * hr, hy, hz + Math.cos(a) * hr]; }), 0.007, 4);
      b.move(hx, hy + 0.0, hz + hr, () => b.turn(Math.PI / 2, () => gondola(b, 1.08)));
      stalls(b, (s) => stall(b, {
        low: 0.37, high: 0.5, snow: true,
        post: (x, z, y) => void b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[x * 1.1, -0.05, z * 1.1], [x, y, z]], 0.01, 5),
        top: () => { for (const side of [0, 1, 2, 3]) { const long = side % 2 ? 0.17 : 0.42; b.turn((side * Math.PI) / 2, () => b.move(0, 0, side % 2 ? 0.21 : 0.085, () => flagstones(b, long, 0, 0.15, 0, 0.13))); } b.use(s < 0 ? SEA : MUSTARD, { vary: 0, snow: 0.5 }).move(0, 0.148, 0, () => loft(b, oblong(0.45, 0.21, 0.03, 2), [[0, 0], [0.004, 0.008], [0.004, 0.026], [0, 0.034]])); },
      }));
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      skis(b, -0.64, 0.36, 0.7, 0.042);
      for (const s of [-1, 1]) garland(b, [s * 0.5, 0.78, 0.1], [s * 0.6, 0.4, 0.35], 5, 0.04, 0.9);
    },
  };
};

const market6: (plain: Craft) => Partial<Craft> = (plain) => {
  const cz = -0.355;
  const [r, h] = [0.43, 0.655];
  /** La géode du marché : ouverte vers la place, fermée au vent. */
  const cave: Spot = (u, v) => { const a = lerp(0.2, 0.8, u) * TAU; const e = v * 1.32; const q = r * Math.cos(e) ** 0.72 * (1 + 0.1 * Math.sin(v * 3)); return [Math.sin(a) * q, 0.03 + Math.sin(e) * h, cz + Math.cos(a) * q]; };
  const sail: Spot = (u, v) => { const x = (0.5 - u) * lerp(0.4, 0.62, Math.sin(v * 2.2)); return [x, 0.16 + 0.36 * Math.sin(v * 1.9) - x * x * 0.4 * v, lerp(-0.17, 0.2, Math.max(0, v) ** 1.35)]; };
  return {
    base: (b) => {
      perch(b, PLAZA, [[-0.6, -0.3, 0.06]]);
      crag(b, -0.38, -0.56, 0.2, 0.78, { steps: 3, slim: 0.55, green: 0, frost: 0.5 });
      crag(b, 0.4, -0.54, 0.2, 0.6, { steps: 3, slim: 0.55, green: 0, frost: 0.5 });
      ceramic(b);
      b.move(0, 0, cz, () => b.lathe([[0.44, -0.2], [0.44, 0.052], [0.425, 0.066], [0, 0.068]], 24));
    },
    walls: (b) => {
      shell(b, cave, 18, 6, 0.03, (_, j) => (j === 4 ? (_ % 2 ? cream(b, 0) : team(b, 0)) : ceramic(b)), (_, j) => b.use(j > 3 ? DEEP : j > 1 ? '#86cfe8' : '#c4e6f1', { glow: 1, vary: 0.06, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.2 }));
      // L'étagère, taillée dans la céramique.
      b.use('#e8f1f3', { vary: 0.01, snow: 0 }).move(0, 0.195, cz, () => { for (let k = 0; k < 12; k++) { const at = (q: number, i: number, y: number): Vec3 => polar(lerp(0.25, 0.75, i / 12), q, y); b.face([at(0.36, k, 0.026), at(0.36, k + 1, 0.026), at(0.24, k + 1, 0.026), at(0.24, k, 0.026)]).face([at(0.24, k + 1, 0), at(0.24, k, 0), at(0.24, k, 0.026), at(0.24, k + 1, 0.026)]); } });
      for (let k = 1; k < 6; k++) { const p = cave(k / 6, 0.62 + (k % 2) * 0.12); crystal(b, [p[0] * 0.95, p[1] - 0.02, cz + (p[2] - cz) * 0.95], [-p[0] * 0.8, -0.9, 0.1], 0.024, 0.1 + (k % 2) * 0.05, k % 2 ? ICE : DEEP, k % 2 ? 3 : 1); }
    },
    roof: (b) => {
      b.move(0, 0, cz, () => { ceramic(b); b.lathe([[0.17, 0.6], [0.2, 0.655], [0.2, 0.68], [0.17, 0.69], [0, 0.692]], 22); b.use(DEEP, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.2, 0.663], [0.205, 0.667], [0.205, 0.674], [0.2, 0.678]], 22); });
      for (const [k, u] of [0.17, 0.83].entries()) windscreen(b, u, 0.45, 0.03, 0.62 - k * 0.1, 0.06, true);
      // Chaque étal s'abrite sous un paravent rabattu comme une vague de neige.
      stalls(b, () => {
        shell(b, sail, 8, 5, 0.016, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
        ceramic(b);
        loft(b, oblong(0.44, 0.2, 0.07, 3), [[-0.02, -0.05], [-0.03, 0.1], [0, 0.15], [0.004, 0.175], [-0.006, 0.182]]);
      });
    },
    trade: (b) => dyed(b, { [HONEY]: '#dfe9ec', '#6b9f49': '#8fb6a2', '#86a86a': '#a5c4b0', '#b7d866': '#d3ead9', '#d9e8b0': '#eaf5ec' }, () => plain.trade(b)),
    decor: (b) => {
      geode(b, -0.44, 0.05, -0.16, 0.24, 5, [-0.35, 0.2]);
      geode(b, 0.45, 0.05, -0.2, 0.2, 4, [0.35, 0.2]);
      for (const s of [-1, 1]) garland(b, [s * 0.17, 0.72, -0.2], [s * 0.4, 0.5, 0.2], 5, 0.06, 0.8);
    },
  };
};

// -------------------------------------------------------------- écoles

const SCHOOL: Reach = (a) => 0.715 + 0.012 * Math.sin(a * 3 + 0.9);
/** La pierre gravée où l'on s'assied depuis le premier âge : un soleil, son anneau, ses rayons, son style. */
function engraved(b: Builder, r: number, h: number, o: { side: string; top: string; ink: string; glow?: 0 | 3; style?: string; n?: number; rough?: number }): void {
  const { side, top, ink, glow = 0, style, n = 16, rough = 0.02 } = o;
  b.use(side, { vary: 0.03, snow: 0.6 }).lathe([[r * 1.02, -0.1], [r * 1.05, h * 0.35], [r, h - 0.014], [r * 0.93, h]], n, { smooth: false, rough });
  b.use(top, { vary: 0.01, snow: 0.7 }).lathe([[r * 0.95, h], [0, h + 0.002]], n);
  b.use(ink, { vary: 0, snow: 0.1, glow });
  for (const [r0, r1] of [[0.8, 0.7], [0.33, 0.24], [0.13, 0]] as const) b.lathe([[r * r0, h + 0.005], [r * r1, h + 0.005]], r0 > 0.5 ? 18 : 12);
  for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.face([[0, h + 0.005, r * 0.66], [-r * 0.085, h + 0.005, r * 0.4], [r * 0.085, h + 0.005, r * 0.4]]));
  if (style) b.use(style, METAL).tube([[0, h - 0.01, 0], [0, h + r * 0.62, -r * 0.12]], [r * 0.055, r * 0.012], 5);
}
/** Un petit sapin d'altitude, serré contre le vent, la neige sur les branches. */
function fir(b: Builder, x: number, z: number, h: number, y = 0.03): void {
  b.move(x, y, z, () => {
    b.use('#6d5140', { vary: 0.05, snow: 0.2 }).lathe([[h * 0.06, -0.06], [h * 0.05, h * 0.25]], 6);
    for (let k = 0; k < 4; k++) { const [r, y0] = [h * (0.27 - k * 0.055), h * (0.16 + k * 0.2)]; b.use(['#4d7355', '#567f5e', '#60896a', '#6d9676'][k], { vary: 0.05, snow: 0.8 }).lathe([[r * 0.3, y0 + 0.01], [r, y0], [r * 0.12, y0 + h * 0.27]], 7, { smooth: false, rough: 0.1, spin: k }); if (k % 2) b.use(SNOW, { vary: 0.01, snow: 1 }).lathe([[r * 0.62, y0 + h * 0.118], [r * 0.1, y0 + h * 0.28]], 7, { smooth: false, rough: 0.1, spin: k }); }
  });
}
/** Le bout d'une galerie en arc : se placer devant, le regard vers la place. */
const mouth = (b: Builder, s: number, u: number, r: number, draw: () => void): void => { const a = s * u * TAU; b.move(Math.sin(a) * r, 0, Math.cos(a) * r, () => b.turn(a - (s * Math.PI) / 2, draw)); };

const lore2: (plain: Craft) => Partial<Craft> = (plain) => {
  const [u0, u1] = [0.27, 0.73];
  const swell = (u: number): number => 1 + 0.06 * Math.sin(((u - u0) / (u1 - u0)) * Math.PI);
  const moon = (r0: number, y0: number, r1: number, y1: number, inward: boolean): Spot => (u, v) => { const t = inward ? lerp(u1, u0, u) : lerp(u0, u1, u); return polar(t, lerp(r0, r1, v) * swell(t), lerp(y0, y1, v) + 0.1 * Math.sin(((t - u0) / (u1 - u0)) * Math.PI)); };
  const [out, inw] = [moon(0.7, 0.44, 0.56, 0.64, false), moon(0.41, 0.47, 0.56, 0.64, true)];
  return {
    base: (b) => {
      bed(b, SCHOOL, { width: 0.2, deep: 0.028, slabs: 3, rim: 0, drifts: [[0.26, -0.68, 0.06]] });
      crag(b, 0.06, -0.6, 0.23, 1.0, { steps: 4, slim: 0.5 });
      crag(b, -0.44, -0.46, 0.19, 0.76, { steps: 4, slim: 0.5 });
      crag(b, 0.49, -0.42, 0.17, 0.58, { steps: 3, slim: 0.5 });
      engraved(b, 0.165, 0.11, { side: '#b5aa9b', top: '#e0d8c9', ink: '#a8622c', style: BRONZE, n: 11, rough: 0.05 });
      // Deux gradins de pierre pour ceux qui viennent seulement écouter.
      for (const [r, y] of [[0.42, 0.075], [0.5, 0.14]] as const) caps(b, (u) => polar(lerp(0.17, 0.83, u), r + 0.035, y), { wide: 0.1, thick: 0.026, width: 0.17 });
      for (const [r, y] of [[0.41, 0.075], [0.485, 0.14]] as const) courses(b, arc(r, 0.02, r, y, 0.835, 0.165), { rows: 1, width: 0.18, deep: 0.014, bend: 14 });
    },
    walls: (b) => {
      // Le cercle des pierres levées : deux dalles, un linteau, et le soleil passe entre elles aux grands jours.
      for (const u of [0.145, 0.21, 0.79, 0.855]) round1(b, u, 0.625, 0, () => { b.use(STONES[u < 0.5 ? 0 : 3], { vary: 0.05, snow: 0.4 }).move(0, -0.2, 0, () => b.roll((u - 0.5) * 0.06, () => b.box(0.115, 0.74, 0.12, { bevel: 0.018, taper: 0.8 }))); });
      for (const u of [0.1775, 0.8225]) round1(b, u, 0.622, 0.53, () => { b.use(STONES[1], { vary: 0.04, snow: 0.9 }).box(0.4, 0.1, 0.15, { bevel: 0.022, taper: 0.93 }); b.use(GILT, METAL).move(0, 0.032, 0.078, () => plate(b, box(0.27, 0.036), 0.006)); b.move(0, 0.032, -0.078, () => b.turn(Math.PI, () => plate(b, box(0.27, 0.036), 0.006))); });
      for (const u of [0.145, 0.21, 0.79, 0.855]) round1(b, u, 0.69, 0.32, () => boss(b, 0.055, 9));
      // Au fond, la bibliothèque des anciens : une galerie de lauzes, ses niches, ses rouleaux.
      courses(b, arc(0.7, -0.02, 0.69, 0.46, u0, u1), { rows: 4, width: 0.19, deep: 0.03, bend: 8 });
      const wall = arc(0.625, 0.14, 0.625, 0.62, u1, u0);
      b.use('#8d8377', { vary: 0.02, snow: 0 });
      for (let k = 0; k < 10; k++) b.face([wall(k / 10, 0), wall((k + 1) / 10, 0), wall((k + 1) / 10, 1), wall(k / 10, 1)]);
      for (const u of [0.28, 0.36, 0.44, 0.56, 0.64, 0.72]) round1(b, u, 0.455, 0.12, () => b.use(STONES[(u * 100) % 5 | 0] ?? STONES[0], { vary: 0.04, snow: 0.2 }).box(0.06, 0.4, 0.06, { bevel: 0, taper: 0.86 }));
      for (const u of [0.32, 0.4, 0.5, 0.6, 0.68]) round1(b, u, 0.6, 0.22, () => b.turn(Math.PI, () => {
        b.use(LARCH[1], { vary: 0.04, snow: 0 }).box(0.17, 0.018, 0.07, { bevel: 0 });
        for (let k = 0; k < 4; k++) b.use(k % 3 === 1 ? WHITE : '#efe0c2', { tint: k % 3 === 1 ? 1 : 0, vary: 0.04, snow: 0 }).move(-0.055 + k * 0.037, 0.018, 0.01, () => b.lathe([[0.015, 0], [0.015, 0.1], [0, 0.103]], 6));
      }));
    },
    roof: (b) => {
      const dye: Lauzes['dye'] = (row, k) => (row === 1 ? (k % 2 ? 2 : 1) : 0);
      for (const s of [out, inw]) lauzes(b, s, { rows: 3, width: 0.16, thick: 0.03, dye });
      snowlay(b, inw, 0.05, 0.4, 0.62, 1, 0.045, 5);
      caps(b, (u) => { const p = out(u, 1); return [p[0], p[1] + 0.02, p[2]]; }, { wide: 0.12, thick: 0.034, width: 0.16, colors: LAUZE });
      for (const s of [-1, 1]) mouth(b, s, u0, 0.56, () => { b.use(STONES[1], { vary: 0.03, snow: 0.3 }).move(0, 0, -0.03, () => b.slab([[-0.15, -0.1], [0.14, -0.1], [0.14, 0.42], [0, 0.62], [-0.15, 0.43]], 0.07)); b.move(0, 0.36, 0.006, () => boss(b, 0.06, 9)); });
    },
    trade: (b) => dyed(b, { [PATINA]: '#a8702f' }, () => plain.trade(b)),
    decor: (b) => {
      plain.decor(b);
      // Deux vasques de bronze gardent la galerie éclairée.
      for (const u of [0.33, 0.67]) round1(b, u, 0.4, 0.1, () => { b.use(BRONZE, METAL).lathe([[0.03, 0], [0.012, 0.03], [0.012, 0.13], [0.05, 0.18], [0.04, 0.185], [0, 0.16]], 8); b.use('#ff9a3a', { glow: 2, vary: 0, snow: 0 }).lathe([[0.034, 0.17], [0.026, 0.2], [0, 0.27]], 6); });
    },
  };
};

/** Une rosace : la pierre en rayons, le verre entre. */
function rosace(b: Builder, r: number, tones: readonly string[], frame: string = STONES[0]): void {
  b.use(frame, { vary: 0.02, snow: 0.3 });
  puck(b, r * 1.22, 0.03, 16);
  const n = 8;
  for (let k = 0; k < n; k++) b.roll((k * TAU) / n, () => b.use(tones[k % tones.length], { glow: 2, vary: 0, snow: 0 }).face([[0, r * 0.3, 0.0165], [r * 0.3, r * 0.72, 0.0165], [r * 0.2, r * 0.97, 0.0165], [-r * 0.2, r * 0.97, 0.0165], [-r * 0.3, r * 0.72, 0.0165]]));
  b.use('#ffd873', { glow: 2, vary: 0, snow: 0 }).face(disc(r * 0.22, 0, 8).map(([x, y]): Vec3 => [x, y - r * 0.22, 0.017]));
}
const STAINED = ['#4f9fd0', '#e2a248', '#5fb7a0', '#e8604a'] as const;

const lore3: (plain: Craft) => Partial<Craft> = (plain) => {
  const [nz, nw, nd, eave, peak] = [-0.29, 0.4, 0.54, 0.54, 1.02];
  return {
    base: (b) => {
      bed(b, SCHOOL, { width: 0.16, wild: 0.7, slabs: 5, tufts: 4, drifts: [[0.6, -0.14, 0.05]] });
      crag(b, -0.36, -0.5, 0.2, 0.86, { steps: 4, slim: 0.5 });
      crag(b, 0.36, -0.52, 0.19, 0.64, { steps: 3, slim: 0.5 });
      b.move(0, 0, 0.38, () => engraved(b, 0.145, 0.12, { side: STONES[2], top: '#e6dfd0', ink: '#3f6f9a', style: '#d9a441' }));
    },
    walls: (b) => {
      // La chapelle du monastère : la pierre jusqu'au pignon, pas une fente où le vent puisse entrer.
      b.move(0, 0, nz, () => {
        fort(b, nw, nd, -0.02, eave + 0.02, 0.012, { rows: 6, width: 0.15, wild: 0.65, deep: 0.02, which: [0, 1, 3], door: [0, 0.23, 0.3] });
        const line = (x: number): number => lerp(peak - 0.04, eave, Math.min(1, Math.abs(x) / (nw / 2)));
        b.move(0, 0, nd / 2 - 0.012, () => under(b, nw - 0.02, eave + 0.01, line, { rows: 4, width: 0.13, wild: 0.65, deep: 0.02 }));
        b.move(0, 0, -nd / 2 + 0.012, () => b.turn(Math.PI, () => { b.use(STONES[1], { vary: 0.02, snow: 0.3 }).face([[-nw / 2, -0.1, 0], [nw / 2, -0.1, 0], [nw / 2, eave, 0], [0, peak - 0.03, 0], [-nw / 2, eave, 0]]); }));
        b.move(0, 0, nd / 2 + 0.012, () => {
          b.move(0, 0.05, 0, () => roundDoor(b, 0.118, { frame: STONES[0], sill: STONES[1], metal: '#4a4542' }));
          b.move(0, 0.6, 0.012, () => rosace(b, 0.088, STAINED));
        });
        // Des contreforts qui descendent dans la roche.
        for (const s of [-1, 1]) for (const z of [-0.14, 0.09]) {
          b.move(s * (nw / 2 + 0.03), -0.05, z, () => { b.use(STONES[z > 0 ? 1 : 2], { vary: 0.03, snow: 0.4 }).box(0.09, 0.5, 0.075, { bevel: 0, taper: 0.55, taperZ: 0.95 }); });
          b.move(s * (nw / 2 + 0.01), 0.2, z + 0.115, () => b.turn((s * Math.PI) / 2, () => sash(b, 0.05, 0.2, { frame: STONES[0], round: true, lit: true, bars: [1, 1] })));
        }
      });
      // Le cloître, de part et d'autre : un mur dehors, des poteaux de mélèze dedans.
      for (const [a, c] of [[0.165, 0.36], [0.64, 0.835]] as const) {
        courses(b, arc(0.64, -0.02, 0.63, 0.31, a, c), { rows: 3, width: 0.16, wild: 0.7, deep: 0.02, bend: 6 });
        b.use('#a59b8d', { vary: 0.02, snow: 0 });
        const back = arc(0.6, 0.02, 0.6, 0.34, c, a);
        for (let k = 0; k < 6; k++) b.face([back(k / 6, 0), back((k + 1) / 6, 0), back((k + 1) / 6, 1), back(k / 6, 1)]);
        for (let k = 0; k < 4; k++) round1(b, lerp(a + 0.008, c - 0.03, k / 3), 0.47, 0, () => { b.use(STONES[2], { vary: 0.04, snow: 0.4 }).move(0, -0.05, 0, () => b.box(0.055, 0.13, 0.055, { bevel: 0 })); b.use(LARCH[k % 2], { vary: 0.04, snow: 0.1 }).move(0, 0.08, 0, () => b.box(0.028, 0.24, 0.028, { bevel: 0 })); });
      }
      for (const s of [-1, 1]) mouth(b, s, 0.163, 0.55, () => {
        b.use(STONES[1], { vary: 0.03, snow: 0.3 }).move(0, 0, -0.025, () => b.slab([[-0.1, -0.1], [0.1, -0.1], [0.1, 0.3], [0, 0.44], [-0.1, 0.3]], 0.05));
        vaulted(b, 0, 0.03, 0.05, 0.13, 0.002, { n: 5, w: 0.03, deep: 0.022, inside: '#3a2c22' });
      });
    },
    roof: (b) => {
      b.move(0, 0, nz, () => b.turn(Math.PI / 2, () => {
        const roof = slopes(nd + 0.12, nw + 0.2, eave - 0.06, peak, 0.03);
        for (const s of roof) { lauzes(b, s, { rows: 6, width: 0.14, dye: (row, k) => (row === 4 ? 2 : row === 3 || (row === 2 && k % 2) ? 1 : 0) }); ballast(b, s, 0.12, 3); }
        snowlay(b, roof[1], 0.04, 0.5, 0.02, 0.26, 0.045, 5);
        caps(b, (u) => [lerp(-nd / 2 - 0.05, nd / 2 + 0.05, u), peak + 0.018, 0], { wide: 0.1, thick: 0.028, width: 0.13, colors: LAUZE });
      }));
      const dye: Lauzes['dye'] = (row, k) => (row === 1 ? (k % 2 ? 2 : 1) : 0);
      for (const [a, c] of [[0.155, 0.365], [0.635, 0.845]] as const) {
        lauzes(b, arc(0.7, 0.28, 0.55, 0.45, a, c), { rows: 3, width: 0.15, dye });
        lauzes(b, arc(0.42, 0.3, 0.55, 0.45, c, a), { rows: 2, width: 0.15, dye });
        caps(b, (u) => polar(lerp(a, c, u), 0.55, 0.462), { wide: 0.08, thick: 0.026, width: 0.15, colors: LAUZE });
      }
    },
    trade: (b) => dyed(b, { [PLASTER]: '#d6cfc2', [OAK]: LARCH_DARK }, () => plain.trade(b)),
    decor: (b) => {
      dyed(b, { [OAK]: LARCH_DARK }, () => plain.decor(b));
    },
  };
};

const lore4: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cz, r, drumY] = [-0.27, 0.31, 0.72];
  const dome = cupola(r + 0.015, 0.4, drumY + 0.03);
  const plan = Array.from({ length: 8 }, (_, k): Flat => { const a = ((k + 0.5) / 8) * TAU; return [Math.sin(a) * r, Math.cos(a) * r]; });
  const flat = r * Math.cos(Math.PI / 8);
  return {
    base: (b) => {
      bed(b, SCHOOL, { ...DRESS, slabs: 0, tufts: 3, drifts: [[-0.6, 0.08, 0.05]] });
      crag(b, -0.2, -0.56, 0.2, 0.92, { steps: 4, slim: 0.5 });
      crag(b, 0.24, -0.56, 0.19, 0.7, { steps: 3, slim: 0.5 });
      b.move(0, 0, 0.475, () => engraved(b, 0.13, 0.11, { side: GRANITE[0], top: PALE, ink: '#2f6f69', style: '#d9a441', n: 20, rough: 0 }));
    },
    walls: (b) => {
      // L'observatoire des cimes : une tour de granit à huit pans, là où l'air est si pur que l'on compte les étoiles.
      b.move(0, 0, cz, () => {
        b.use(GRANITE[1], { vary: 0.015, snow: 0.25 });
        loft(b, plan, [[0.03, -0.1], [0.03, 0.07], [0, 0.09], [0, drumY]], false);
        for (let k = 0; k < 8; k++) {
          b.turn((k / 8) * TAU, () => b.move(0, 0, flat, () => {
            if (k === 0 || k === 4) return;
            blocks(b, sheer(0.19, 0.1, drumY - 0.06), 8, 0.1, (_, q) => b.use(GRANITE[q % 3], { vary: 0.05, snow: 0.25 }), { depth: 0.008, share: 0.25, gap: 0.02 });
            b.move(0, 0.4, 0.006, () => sash(b, 0.085, 0.2, { frame: PALE, round: true, lit: k % 2 === 1, bars: [1, 2], edge: 0.018 }));
          }));
          b.turn(((k + 0.5) / 8) * TAU, () => b.use(PALE, { vary: 0.03, snow: 0.3 }).move(0, 0.05, r - 0.022, () => b.box(0.05, drumY - 0.06, 0.05, { bevel: 0 })));
        }
        b.use(PALE, { vary: 0.02, snow: 0.8 });
        loft(b, plan, [[0, drumY - 0.03], [0.035, drumY - 0.01], [0.035, drumY + 0.02], [-0.02, drumY + 0.032]]);
      });
      // Deux ailes basses, leurs pignons à redents.
      for (const s of [-1, 1]) b.move(s * 0.42, 0, -0.23, () => {
        granite(b, 0.25, 0.34, -0.02, 0.33, { share: 0.3, chain: false });
        for (const q of [-1, 1]) b.move(0, 0, q * 0.16, () => redents(b, 0.27, 0.33, 0.58, 0.045, 4));
        b.move(0, 0.1, 0.177, () => sash(b, 0.1, 0.18, { frame: PALE, round: true, lit: s > 0, bars: [1, 1], edge: 0.02 }));
        b.move(0, 0.4, 0.19, () => { b.use(PALE, { vary: 0, snow: 0.2 }); puck(b, 0.038, 0.016, 12); b.use(WHITE, { tint: 1, vary: 0, snow: 0 }); puck(b, 0.027, 0.022, 12); });
      });
      // Le porche.
      b.move(0, 0, cz + flat, () => {
        granite(b, 0.29, 0.16, -0.02, 0.4, { share: 0.35, chain: false });
        b.move(0, 0, 0.06, () => redents(b, 0.31, 0.4, 0.64, 0.05, 4));
        b.use(PALE, { vary: 0.02, snow: 0.3 });
        for (const x of [-1, 1]) b.move(x * 0.13, 0, 0.082, () => b.box(0.036, 0.4, 0.014, { bevel: 0 }));
        b.move(0, 0.05, 0.082, () => roundDoor(b, 0.11, { frame: PALE, sill: GRANITE[2], metal: '#d9a441', step: 0.08 }));
        b.move(0, 0.46, 0.092, () => clock(b, 0.055, 0.3));
      });
    },
    roof: (b) => {
      b.move(0, 0, cz, () => {
        // La coupole d'ardoise, son collier d'émail, la neige du côté du nord.
        tiles(b, dome, { rows: 6, from: 0, to: 0.9, wide: 0.085, tip: 0.5, thick: 0.013, closed: true, under: '#3c434c', paint: (row, k) => (row === 2 || (row === 1 && k % 2) ? team(b, 0) : row === 3 ? cream(b, 0) : b.use(SLATES[(k + row) % 3], { vary: 0.05, snow: 0.8 })) });
        b.use(COPPER, { vary: 0.03, snow: 0.7 }).move(0, 1.115, 0, () => b.lathe([[0.075, 0], [0.08, 0.02], [0.05, 0.035], [0.035, 0.05], [0, 0.052]], 12));
        snowlay(b, dome, 0.52, 0.86, 0.32, 0.92, 0.04, 6);
        // La lunette sort par la fente, pointée sur un col.
        const [foot, eye]: Vec3[] = [[0.06, 0.88, 0.06], [0.3, 1.13, 0.3]];
        b.use('#33404a', { vary: 0, snow: 0.2 }).tube([along(foot, eye, 0.12), along(foot, eye, 0.3)], [0.095, 0.075], 10);
        b.use('#d9a441', { glow: 1, vary: 0.01, snow: 0.3 }).tube([foot, along(foot, eye, 0.62)], [0.046, 0.05], 10);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).tube([along(foot, eye, 0.6), along(foot, eye, 0.72)], [0.056, 0.057], 10);
        b.use('#d9a441', { glow: 1, vary: 0.01, snow: 0.3 }).tube([along(foot, eye, 0.72), eye], [0.058, 0.064], 10);
        b.use('#a6dcf0', { glow: 1, vary: 0, snow: 0 }).tube([along(foot, eye, 0.99), along(foot, eye, 1.02)], [0.05, 0.048], 10);
      });
      for (const s of [-1, 1]) b.move(s * 0.42, 0, -0.23, () => b.turn(Math.PI / 2, () => { const roof = slopes(0.3, 0.33, 0.315, 0.54, 0.012); for (const q of roof) slated(b, q, 4, 0.08, 2); snowlay(b, roof[s > 0 ? 1 : 0], 0.05, 0.95, 0.02, 0.4, 0.04, 4); }));
      b.move(0, 0, cz + flat - 0.02, () => b.turn(Math.PI / 2, () => { for (const q of slopes(0.14, 0.34, 0.39, 0.58, 0.01)) slated(b, q, 3, 0.08, 1); }));
    },
    trade: (b) => dyed(b, { [DRESSED]: PALE }, () => plain.trade(b)),
    decor: (b) => {
      fir(b, 0.44, 0.4, 0.42);
      fir(b, 0.55, 0.24, 0.28);
      for (const x of [-0.24, 0.24]) gaslight(b, x, 0.62, 0.3);
    },
  };
};

const lore5: (plain: Craft) => Partial<Craft> = (plain) => {
  const [cz, n] = [-0.18, 8];
  const [low, crest, top, rv, rr] = [0.41, 0.71, 0.93, 0.43, 0.525];
  const valley = (k: number, f = 1): Vec3 => polar((k - 0.5) / n, lerp(0.07, rv, f), lerp(top, low, f));
  const ridge = (k: number, f = 1): Vec3 => polar(k / n, lerp(0.07, rr, f), lerp(top + 0.012, crest, f));
  return {
    base: (b) => {
      deck(b, SCHOOL, 0.93, [[-0.56, -0.36, 0.08], [0.6, 0.12, 0.06]]);
      crag(b, 0.33, -0.54, 0.19, 0.62, { steps: 3, slim: 0.45, frost: 0.6 });
      crag(b, -0.3, -0.56, 0.18, 0.5, { steps: 3, slim: 0.45, frost: 0.6 });
      b.use(CONCRETE, { vary: 0.008, snow: 0.7 }).move(0, 0, cz, () => b.lathe([[0.47, 0], [0.47, 0.055], [0.46, 0.066], [0, 0.068]], 24));
      b.move(0, 0.03, 0.41, () => engraved(b, 0.14, 0.09, { side: SEA, top: SHELLAC, ink: '#2f7f80', n: 24, rough: 0 }));
    },
    walls: (b) => b.move(0, 0, cz, () => {
      for (let k = 0; k < n; k++) {
        const [p, q] = [valley(k), valley(k + 1)];
        const [f0, f1]: Vec3[] = [[p[0] * 0.95, 0.06, p[2] * 0.95], [q[0] * 0.95, 0.06, q[2] * 0.95]];
        const pane = (u: number, v: number): Vec3 => { const x = lerp(-0.5, 0.5, u); const a = along(f0, f1, u); const y = v <= 1 ? lerp(0.06, low, v) : lerp(low, lerp(low, crest - 0.03, 1 - Math.abs(x) * 2), v - 1); const r = v > 1 ? lerp(1, 1.0 + 0.1 * (1 - Math.abs(x) * 2), v - 1) : 1; return [a[0] * r, y, a[2] * r]; };
        // Le verre monte jusque dans le pli : chaque pignon a sa lumière.
        for (let i = 0; i < 4; i++) for (const j of [0, 1]) {
          if (k === 0 && j === 0 && (i === 1 || i === 2)) b.use(CONCRETE, { vary: 0, snow: 0 }); else { const lit = (i * 3 + k * 5 + j) % 7 < 2; const wood = !j && (i + k) % 4 === 1; b.use(wood ? TEAK : lit ? LAMP : SEA, { glow: wood ? 0 : lit ? 2 : 1, vary: 0.03, snow: 0 }); }
          b.face([pane(i / 4, j), pane((i + 1) / 4, j), pane((i + 1) / 4, j + 1), pane(i / 4, j + 1)]);
        }
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        for (const i of [1, 2, 3]) bar(b, over((u, v) => pane(u, v), i / 4, 0, 0.004), over((u, v) => pane(u, v), i / 4, 1.98, 0.004), 0.012, 0.016);
        bar(b, [f0[0], low, f0[2]], [f1[0], low, f1[2]], 0.014, 0.016);
        // À chaque creux du toit, un contrefort de pierre plate.
        b.turn(((k - 0.5) / n) * TAU, () => b.move(0, 0, 0.425, () => { for (const side of [0, 1, 3]) b.turn((side * Math.PI) / 2, () => b.move(0, 0, side ? 0.04 : 0.055, () => flagstones(b, side ? 0.12 : 0.09, 0.0, low - 0.01, 0, 0.1))); }));

      }
      b.move(0, 0.06, 0.387, () => roundDoor(b, 0.112, { frame: SHELLAC, sill: SHELLAC, deep: 0.03, step: 0.05, leaf: porthole(b, 0.112, SHELLAC, LAMP, 2) }));
    }),
    roof: (b) => b.move(0, 0, cz, () => {
      // Le toit plié comme une feuille : huit pignons, une étoile de neige vue du ciel.
      for (let k = 0; k < n; k++) for (const s of [0, 1]) {
        const v = (f: number): Vec3 => valley(k + s, f);
        const at = (e: number, f: number): Vec3 => along(v(f), ridge(k, f), e);
        const quad = (e0: number, e1: number, f0: number, f1: number, lift = 0): Vec3[] => { const c = [at(e0, f1), at(e1, f1), at(e1, f0), at(e0, f0)].map(([x, y, z]): Vec3 => [x, y + lift, z]); return s ? c.reverse() : c; };
        for (const [f0, f1, own] of [[0, 0.5, 0], [0.5, 0.72, 2], [0.72, 0.9, 1], [0.9, 1, 2]] as const) {
          if (own === 1) team(b, 0); else b.use(own ? CONCRETE : SNOW, { vary: 0.008, snow: 1 });
          b.face(quad(0, 1, f0, f1, own ? 0 : 0.014));
        }
        b.use(TEAK, { vary: 0.03, snow: 0 }).face(quad(0, 1, 0.55, 1, -0.02).reverse());
        const [p, q] = [v(1), ridge(k)];
        const lip = [[p[0], p[1] - 0.02, p[2]], [q[0], q[1] - 0.02, q[2]], q, p] as Vec3[];
        b.use(CONCRETE, { vary: 0, snow: 0.6 }).face(s ? lip.reverse() : lip);
      }
      for (let k = 0; k < n; k++) b.use(SNOW, { vary: 0.01, snow: 1 }).tube([0.2, 0.5, 0.8].map((f) => { const p = valley(k, f); return [p[0], p[1] + 0.012, p[2]] as Vec3; }), [0.012, 0.034, 0.012], 5);
      b.use(SHELLAC, { vary: 0, snow: 0.9 }).move(0, top - 0.02, 0, () => b.lathe([[0.12, -0.01], [0.115, 0.02], [0.07, 0.05], [0.04, 0.062], [0, 0.064]], 16));
    }),
    trade: (b) => dyed(b, { [MINT]: SEA }, () => plain.trade(b)),
    decor: (b) => {
      skis(b, 0.5, 0.36, -0.6, 0.042);
      fir(b, -0.27, 0.6, 0.2, 0.04);
      fir(b, 0.6, -0.08, 0.34, 0.04);
      b.move(-0.6, 0.04, 0.0, () => b.turn(0.6, () => b.size(0.85, 0.85, 0.85, () => groomer(b))));
    },
  };
};

const lore6: (plain: Craft) => Partial<Craft> = (plain) => {
  /** La conque : une demi-voûte où l'on voit le ciel en plein jour. */
  const vault: Spot = (u, v) => { const a = lerp(0.215, 0.785, u) * TAU; const e = v * 1.12; const back = Math.max(0, -Math.cos(a)); const q = (0.47 + 0.045 * back) * Math.cos(e) ** 0.62; return [Math.sin(a) * q, 0.05 + Math.sin(e) * lerp(0.62, 1.0, back), -0.04 + Math.cos(a) * q + 0.1 * v * v]; };
  return {
    base: (b) => {
      perch(b, SCHOOL, [[0.44, 0.38, 0.05]]);
      for (const [x, z, r, h] of [[-0.05, -0.665, 0.13, 0.98], [-0.47, -0.46, 0.14, 0.82], [0.47, -0.46, 0.14, 0.66], [-0.63, -0.08, 0.12, 0.46], [0.63, -0.1, 0.12, 0.4]] as const) crag(b, x, z, r, h, { steps: h > 0.6 ? 4 : 2, slim: 0.55, green: 0, frost: 0.5 });
      ceramic(b);
      b.lathe([[0.44, -0.1], [0.44, 0.05], [0.43, 0.06], [0, 0.062]], 28);
      team(b, 0);
      b.lathe([[0.345, 0.0615], [0.318, 0.063]], 28);
      b.move(0, 0.06, 0, () => engraved(b, 0.155, 0.1, { side: CERAMIC, top: '#fffaf0', ink: '#4fc3e4', glow: 3, n: 26, rough: 0 }));
    },
    walls: (b) => {
      shell(b, vault, 18, 8, 0.03, (i, j) => (i === 0 || i === 17 || j === 7 ? ((i + j) % 2 ? cream(b, 0) : team(b, 0)) : ceramic(b)), (_, j) => b.use(['#4f86bd', '#3f6fa8', '#355f98', '#2d5088', '#284778', '#243f6c', '#203862', '#203862'][j], { glow: 1, vary: 0.04, snow: 0 }), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.2 }));
      // Les étoiles de la voûte, et les traits que l'on tire de l'une à l'autre.
      const stars = Array.from({ length: 22 }, (_, k): Vec3 => over(vault, 0.1 + ((k * 0.382) % 1) * 0.8, 0.2 + ((k * 0.618) % 1) * 0.72, -0.04));
      for (const [k, p] of stars.entries()) b.use(k % 4 ? '#eaf8ff' : '#ffe39a', { glow: 3, vary: 0, snow: 0 }).move(...p, () => { const s = k % 4 ? 0.012 : 0.02; b.ball(s, s, s, { detail: 0 }); });
      b.use('#9fd4f2', { glow: 3, vary: 0, snow: 0 });
      for (const [i, j] of [[13, 5], [5, 18], [2, 15], [15, 7], [7, 20], [20, 12], [4, 17], [17, 9], [9, 1], [1, 14], [14, 6], [6, 19], [3, 16], [16, 8]] as const) b.tube([stars[i], stars[j]], 0.0045, 3);
      // Deux gradins de céramique, chauffés par la roche.
      for (const [r0, r1, y] of [[0.44, 0.355, 0.115]] as const) { ceramic(b); sector(b, r1, r0, y, 0.24, 0.76, 18); const f = arc(r1, 0.06, r1, y, 0.76, 0.24); for (let k = 0; k < 18; k++) b.face([f(k / 18, 0), f((k + 1) / 18, 0), f((k + 1) / 18, 1), f(k / 18, 1)]); }
    },
    roof: (b) => {
      dyed(b, { [HONEY]: '#dfe9ec' }, () => plain.roof(b));
      // Les cristaux ont poussé en couronne derrière la conque.
      for (const [x, y, z, s] of [[-0.24, 0.66, -0.52, 0.3], [0.22, 0.6, -0.52, 0.34], [-0.5, 0.44, -0.24, 0.26], [0.5, 0.36, -0.22, 0.24]] as const) geode(b, x, y, z, s, 5, [x * 0.7, z * 0.4]);
    },
    trade: (b) => dyed(b, { [HONEY]: '#dfe9ec' }, () => plain.trade(b)),
    decor: (b) => {
      geode(b, -0.46, 0.05, 0.36, 0.2, 5, [-0.2, 0.3]);
      windscreen(b, 0.17, 0.6, 0.03, 0.34, 0.05, true);
      windscreen(b, 0.83, 0.6, 0.03, 0.34, 0.05, true);
      for (let k = 0; k < 2; k++) b.use(k ? '#d3d5d2' : CLIFF[2], { vary: 0.03, snow: 0.8 }).move(0, 0.03, 0.47 + k * 0.055, () => b.box(0.3 - k * 0.03, 0.024 - k * 0.006, 0.05, { bevel: 0 }));
    },
  };
};


// -------------------------------------------------------- manufactures

const BAKED = ['#d48a62', '#c67852', '#e09d76', '#b96b49'] as const;
const RAW = ['#e6dcc8', '#d8cbb3', '#efe7d6'] as const;
/** Une brique, plus grosse que nature : on doit la voir de loin. */
const brick = (b: Builder, x: number, y: number, z: number, yaw: number, tones: readonly string[], s = 1): void =>
  void b.use(pick(b, tones), { vary: 0.07, snow: 0.6 }).move(x, y, z, () => b.turn(yaw, () => b.box(0.098 * s, 0.037 * s, 0.047 * s, { bevel: 0 })));
/** Une haie de briques à claire-voie, un rang en long, un rang en travers : l'air passe entre elles. */
function rick(b: Builder, w: number, d: number, rows: number, tones: readonly string[], ragged = 0): void {
  for (let k = 0; k < rows; k++) {
    const [long, deep] = k % 2 ? [0.115, 0.066] : [0.066, 0.115];
    const [nx, nz] = [Math.max(1, Math.round(w / long)), Math.max(1, Math.round(d / deep))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (k >= rows - ragged && b.random() < 0.45) continue;
      brick(b, ((i + 0.5) / nx - 0.5) * w, k * 0.0385, ((j + 0.5) / nz - 0.5) * d, (k % 2 ? 0 : Math.PI / 2) + (b.random() - 0.5) * 0.12, tones);
    }
  }
}
/** La meule qui broie la pierre : une roue debout dans son auge ronde, au bout d'une perche. */
function mill(b: Builder, r = 0.17): void {
  b.use(STONES[1], { vary: 0.03, snow: 0.5 }).lathe([[r, -0.1], [r, 0.075], [r - 0.028, 0.085], [r - 0.034, 0.05]], 14, { rough: 0.02 });
  b.use('#d9d0bf', { vary: 0.03, snow: 0.3 }).lathe([[r - 0.032, 0.054], [0.03, 0.058], [0, 0.058]], 14);
  b.use(LARCH[1], { vary: 0.03, snow: 0.3 }).tube([[0, 0, 0], [0, 0.33, 0]], [0.022, 0.017], 6);
  b.use(GILT, METAL).move(0, 0.33, 0, () => b.ball(0.024, 0.02, 0.024, { detail: 0 }));
  b.turn(0.55, () => {
    b.move(0.093, 0.185, 0, () => b.roll(Math.PI / 2, () => {
      b.use(STONES[0], { vary: 0.03, snow: 0.6 }).lathe([[0, -0.034], [0.112, -0.034], [0.122, -0.024], [0.122, 0.024], [0.112, 0.034], [0, 0.034]], 16);
      b.use(GILT, METAL).lathe([[0.036, -0.042], [0.036, 0.042], [0, 0.043]], 8);
    }));
    b.use(LARCH[2], { vary: 0.03, snow: 0.4 }).tube([[-0.05, 0.185, 0], [0.37, 0.19, 0]], [0.015, 0.012], 6);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).tube([[0.29, 0.19, 0], [0.345, 0.19, 0]], 0.018, 6);
  });
}

/** Bronze : le four grimpe la pente, une chambre par terrasse, et c'est la pente qui le fait tirer. La brique y entre pâle, elle en sort rouge. */
const factory2: Craft = (() => {
  // Milieu, sol de la terrasse : l'une chauffe, l'autre cuit portes murées, la plus haute refroidit.
  const rooms: ReadonlyArray<readonly [number, number]> = [[0.37, 0.09], [0.04, 0.29], [-0.3, 0.5]];
  const [half, spring, z0, z1, ledge] = [0.168, 0.09, -0.56, -0.2, -0.0];
  const skin = (x: number, y: number, s: number): Spot => (u, v) => {
    const l = v * (spring + (half * Math.PI) / 2);
    const a = Math.max(0, l - spring) / half;
    return [x + s * Math.cos(a) * half, y + Math.min(l, spring) + Math.sin(a) * half, s > 0 ? lerp(z1 + 0.02, z0, u) : lerp(z0, z1 + 0.02, u)];
  };
  return {
    seed: 7062,
    base: (b) => {
      bed(b, (a) => 0.7 + 0.015 * Math.sin(a * 2 + 2), { width: 0.2, deep: 0.028, floor: '#b8a78f', drifts: [[0.6, -0.16, 0.07], [-0.63, -0.08, 0.06]] });
      crag(b, -0.42, -0.5, 0.26, 1.16, { steps: 4, slim: 0.55 });
      crag(b, 0.06, -0.62, 0.2, 0.84, { steps: 3, slim: 0.5 });
      crag(b, 0.5, -0.5, 0.2, 0.56, { steps: 3, slim: 0.45 });
    },
    walls: (b) => {
      // Les trois terrasses, en blocs que seuls des géants ont pu lever.
      rooms.forEach(([x, y], k) => {
        const [w, d] = [0.345, ledge - z0];
        b.move(x, 0, (ledge + z0) / 2, () => {
          fort(b, w, d, 0.0, y, 0.012, { rows: k + 1, width: 0.17, deep: 0.03, door: k === 2 ? [-0.015, 0.2, 0.31] : undefined });
          b.use(CORE, { vary: 0, snow: 0 }).move(0, -0.3, 0, () => b.box(w - 0.04, y + 0.28, d - 0.04, { bevel: 0 }));
          b.use(GRAVEL, { vary: 0.03, snow: 0.9 }).move(0, y - 0.012, 0, () => b.box(w - 0.02, 0.014, d - 0.02, { bevel: 0 }));
        });
        caps(b, (u) => [x + (u - 0.5) * (w + 0.01), y, ledge - 0.03], { wide: 0.1, thick: 0.02, width: 0.12 });
      });
      b.move(-0.315, 0.03, ledge - 0.012, () => gate(b, 0.18, 0.26, 0.9));
    },
    roof: (b) => {
      rooms.forEach(([x, y], k) => {
        b.use(CLIFF[1], { vary: 0.03, snow: 0.3 }).move(x, 0, z0 + 0.01, () => b.turn(Math.PI, () => b.face(arch(half * 2, spring + half, 8, 0, y).map(([p, q]): Vec3 => [p, q, 0]))));
        for (const s of [1, -1]) lauzes(b, skin(x, y, s), { rows: 4, width: 0.13, thick: 0.022, dye: (row, i, n) => (row < 1 ? 0 : (s > 0 ? i === 0 : i === n - 1) ? (row % 2 ? 1 : 2) : 0) });
        caps(b, (u) => [x, y + spring + half + 0.012, lerp(z1 + 0.03, z0, u)], { wide: 0.08, thick: 0.024, width: 0.11, colors: LAUZE });
        // La façade de brique, sous son arche de pierre.
        const R = half - 0.006;
        b.use(mix(BAKED[3], CORE, 0.25), { vary: 0, snow: 0 }).face(arch(R * 2, spring + R, 9, x, y).map(([p, q]): Vec3 => [p, q, z1]));
        for (let row = 0; row < 7; row++) {
          const h = 0.036;
          const top = (row + 1) * h;
          const reach = top <= spring ? R : Math.sqrt(Math.max(0, R * R - (top - spring) ** 2));
          const n = Math.max(1, Math.round((reach * 2) / 0.07));
          for (let q = 0; q < n; q++) { const m = ((q + 0.5) / n - 0.5) * reach * 2; b.use(pick(b, BAKED), { vary: 0.06, snow: 0.2 }).move(x + m, y + row * h + 0.002, z1, () => plate(b, box((reach * 2) / n - 0.006, h - 0.006), 0.008)); }
        }
        vaulted(b, x, y, 0.072, 0.07, z1 + 0.012, { n: 5, w: 0.04, deep: 0.05, inside: k ? '#3a221a' : '#ff7a24', glow: k ? 0 : 2 });
        if (k === 0) for (let q = 0; q < 6; q++) b.use(q % 2 ? '#ffc257' : '#2b2422', { glow: q % 2 ? 2 : 0, vary: 0, snow: 0 }).move(x + ((q + 0.5) / 6 - 0.5) * 0.13, y + 0.014, z1 + 0.035, () => b.ball(0.02, 0.018, 0.018, { detail: 0 }));
        // On a muré la deuxième le temps de la cuisson : le feu se voit entre les briques.
        if (k === 1) {
          b.use('#ff8a2e', { glow: 2, vary: 0, snow: 0 }).face(arch(0.144, 0.142, 8, x, y).map(([p, q]): Vec3 => [p, q, z1 + 0.018]));
          for (const [p, q] of [[-0.036, 0], [0.036, 0], [-0.058, 1], [0, 1], [0.058, 1], [-0.034, 2], [0.034, 2], [0, 3]] as const) b.use(pick(b, BAKED), { vary: 0.06, snow: 0 }).move(x + p, y + q * 0.036, z1 + 0.018, () => plate(b, box(Math.abs(p) > 0.05 ? 0.024 : 0.052, 0.028), 0.016));
        }
        if (k === 2) b.move(x, y, z1 + 0.05, () => rick(b, 0.12, 0.06, 3, BAKED));
      });
      // Le tirage : une cheminée de brique, montée contre la cime.
      b.move(-0.36, 0, -0.44, () => {
        fort(b, 0.23, 0.22, 0.7, 0.94, 0.012, { rows: 2, width: 0.13, deep: 0.026 });
        fort(b, 0.19, 0.18, 0.94, 1.36, 0.018, { rows: 8, width: 0.075, deep: 0.014, colors: BAKED, wild: 0.2, snow: 0.2 });
        b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 });
        loft(b, oblong(0.18, 0.17, 0.01), [[0, 1.05], [0.02, 1.054], [0.014, 1.19], [0, 1.194]], false);
        walls(b, 0.18, 0.17, (len) => { for (const x of [-0.045, 0.045]) b.use(CREAM, { vary: 0.02, snow: 0.3 }).move(x, 1.122, 0.018, () => b.slab([[-0.032, -0.04], [0.032, -0.04], [0, 0.045]], 0.012)); void len; });
        b.use(GILT, METAL);
        for (const y of [1.035, 1.19]) loft(b, oblong(0.18, 0.17, 0.01), [[0, y], [0.03, y + 0.004], [0.028, y + 0.02], [0, y + 0.024]], false);
        b.use(STONES[0], { vary: 0.03, snow: 1 });
        loft(b, oblong(0.17, 0.16, 0.01), [[0, 1.35], [0.03, 1.36], [0.03, 1.395], [-0.035, 1.4], [-0.035, 1.36]], false);
        embers(b, 0.07, 1.36);
      });
    },
    trade: (b) => {
      // Elles sortent du four, on les met en haie sous des lauzes, une pierre dessus contre le vent.
      b.move(0.4, 0.03, 0.35, () => b.turn(-0.14, () => {
        for (const x of [-0.13, 0.13]) b.use(STONES[2], { vary: 0.04, snow: 0.3 }).move(x, -0.05, 0, () => b.box(0.07, 0.075, 0.24, { bevel: 0.008 }));
        b.move(0, 0.025, 0, () => rick(b, 0.41, 0.23, 7, BAKED));
        const top = slopes(0.5, 0.31, 0.295, 0.375);
        for (const s of top) lauzes(b, s, { rows: 2, width: 0.12, thick: 0.022, dye: (row, k) => (row ? (k % 2 ? 2 : 1) : 0) });
        caps(b, (u) => [(u - 0.5) * 0.48, 0.39, 0], { wide: 0.08, thick: 0.022, width: 0.12, colors: LAUZE });
        rock(b, -0.13, 0.43, 0, 0.03, STONES[0]);
        rock(b, 0.12, 0.43, 0, 0.034, STONES[3]);
      }));
      // Moulées le matin, encore pâles : au sol et sur les terrasses, au vent.
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) brick(b, -0.14 + i * 0.083, 0.034, 0.44 + j * 0.068, 0.35 + (i + j) * 0.02, RAW, 0.95);
      for (const [x, y, n, tones] of [[0.065, 0.308, 3, RAW], [-0.33, 0.518, 3, BAKED]] as const) for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) brick(b, x + (i - (n - row - 1) / 2) * 0.104, y + row * 0.0385, -0.06, (b.random() - 0.5) * 0.24, tones);
      brick(b, -0.17, 0.518, -0.05, 0.9, BAKED);
      b.move(-0.46, 0.03, 0.34, () => mill(b, 0.165));
      heap(b, -0.24, 0.27, 0.075, 8, 0.03, ['#d9d0bf', '#c6bfb2', '#e4ddcf'], 0.03);
    },
    decor: (b) => {
      stairs(b, -0.32, 0.14, 0.24, 1, 0.02, 0.05);
      stairs(b, 0.17, 0.09, 0.16, 3, 0.04, 0.26, STONES, 0.05);
      jar(b, 0.62, 0.03, 0.85, '#c8703f', 0.03);
      b.move(-0.13, 0.36, ledge + 0.02, () => bronzeShield(b, 0.07, 11));
    },
  };
})();

/** Garance, guède, safran, orpin et lichen : ce que donnent les plantes d'ici, jamais aussi vif que les couleurs d'un joueur. */
const [MADDER, WOAD, SAFFRON, SEDUM, ORCHIL] = ['#b5566a', '#5d87b8', '#e9b94c', '#86a35c', '#8f74a6'];
const FLEECE = '#f4ecdc';
/** Une brebis ; `dab` : la tache qu'elle a prise en frôlant les cuves. */
function ewe(b: Builder, s: number, graze: number, dab = ''): void {
  b.size(s, s, s, () => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.use('#5b4a42', { vary: 0.03, snow: 0 }).tube([[x * 0.045, 0.12, z * 0.07], [x * 0.047, 0, z * 0.075]], [0.02, 0.014], 5);
    b.use(FLEECE, { vary: 0.02, snow: 0.4 }).move(0, 0.18, -0.005, () => b.ball(0.096, 0.09, 0.138, { detail: 1, rough: 0.06, under: 0.78 }));
    if (dab) b.use(dab, { vary: 0.03, snow: 0.2 }).move(0.045, 0.2, -0.035, () => b.ball(0.06, 0.055, 0.07, { detail: 1, rough: 0.05 }));
    b.move(0, lerp(0.245, 0.12, graze), lerp(0.13, 0.17, graze), () => b.pitch(0.5 + graze * 0.5, () => {
      b.use(FLEECE, { vary: 0.02, snow: 0.4 }).move(0, 0.03, -0.01, () => b.ball(0.05, 0.042, 0.05, { detail: 1, rough: 0.05 }));
      b.use('#5b4a42', { vary: 0.03, snow: 0 }).move(0, 0, 0.035, () => b.ball(0.034, 0.036, 0.058, { detail: 1 }));
      for (const q of [-1, 1]) b.blade([q * 0.03, 0.015, 0.01], [q, -0.25, 0], 0.05, 0.028, [0, 1, 0.2], 1, 0);
    }));
  });
}
/** Un lé d'étoffe : ses liteaux clairs, et une frange au bout. `line` va du bas au haut. */
function length(b: Builder, x: number, w: number, line: (v: number) => Flat, color: string, n = 10): void {
  const strip: Spot = (u, v) => { const [z, y] = line(v); return [x + (u - 0.5) * w, y + Math.sin(u * Math.PI) * 0.008, z]; };
  const dye = (j: number): void => void (j === 1 || j === n - 3 ? b.use(CREAM, { vary: 0.02, snow: 0.3, sway: 0.008 }) : color ? b.use(j % 5 === 4 ? mix(color, '#ffffff', 0.18) : color, { vary: 0.03, snow: 0.3, sway: 0.008 }) : team(b, 0.008));
  cloth(b, strip, 2, n, (_, j) => dye(j), 0.008);
  dye(0);
  for (let k = 0; k < 6; k++) { const p = strip((k + 0.5) / 6, 0); b.face([[p[0] - 0.008, p[1], p[2]], [p[0], p[1] - 0.035, p[2]], [p[0] + 0.008, p[1], p[2]]]).face([[p[0] + 0.008, p[1], p[2]], [p[0], p[1] - 0.035, p[2]], [p[0] - 0.008, p[1], p[2]]], 0.85); }
}
/** Un écheveau de laine pendu à sa perche, tordu en bas. */
const skein = (b: Builder, x: number, y: number, z: number, color: string, s = 1): void =>
  void b.use(color, { vary: 0.05, snow: 0.2, sway: 0.006 }).move(x, y, z, () => b.size(s, s, s, () => { b.tube([[-0.006, 0.01, 0], [-0.026, -0.04, 0], [-0.02, -0.09, 0], [0.002, -0.13, 0]], [0.012, 0.016, 0.017, 0.012], 5); b.tube([[0.006, 0.01, 0], [0.026, -0.04, 0], [0.02, -0.09, 0], [-0.002, -0.13, 0]], [0.012, 0.016, 0.017, 0.012], 5); }));
/** Le bouquetin, tel qu'il se tisse : un signe par point. */
const WOVEN = ['..#.#......', '.#.#.......', '.#.#.......', '..##.....#.', '.###.....#.', '...#######.', '...#######.', '...#.#.#.#.', '...#.#.#.#.'];
/** Le grand métier debout, tel qu'en montagne : les fils pendent, chacun tiré par sa pierre. */
function loom(b: Builder, w: number, h: number): void {
  b.use(LARCH[1], { vary: 0.03, snow: 0.3 });
  for (const s of [-1, 1]) {
    b.move(s * (w / 2 + 0.03), -0.1, 0, () => b.box(0.045, h + 0.14, 0.05, { bevel: 0.006 }));
    bar(b, [s * (w / 2 + 0.03), 0.0, -0.2], [s * (w / 2 + 0.03), h * 0.8, 0], 0.03, 0.03);
    b.use(STONES[2], { vary: 0.03, snow: 0.4 }).move(s * (w / 2 + 0.03), -0.1, 0, () => b.box(0.085, 0.14, 0.095, { bevel: 0.01 }));
    b.use(LARCH[1], { vary: 0.03, snow: 0.3 });
  }
  // L'ensouple, avec ce qui est déjà tissé ; les fourches la tiennent.
  b.use(LARCH[2], { vary: 0.03, snow: 0.6 }).tube([[-w / 2 - 0.1, h, 0.03], [w / 2 + 0.1, h, 0.03]], 0.02, 7);
  b.use(WOAD, { vary: 0.03, snow: 0.6 }).tube([[-w / 2, h, 0.03], [w / 2, h, 0.03]], 0.042, 9);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
  for (const s of [-1, 1]) b.tube([[s * (w / 2 + 0.065), h, 0.03], [s * (w / 2 + 0.1), h, 0.03]], 0.028, 7);
  const [cols, rows] = [WOVEN[0].length, WOVEN.length];
  const [px, py] = [w / cols, (h * 0.5) / rows];
  const lean = (y: number): number => 0.07 * ((y - 0.1) / (h - 0.1));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [x, y] = [-w / 2 + i * px, h - 0.035 - (j + 1) * py];
    b.use(WOVEN[j][i] === '#' ? CREAM : (i + j) % 2 ? WOAD : mix(WOAD, '#ffffff', 0.08), { vary: 0.02, snow: 0.1 }).face([[x, y, lean(y)], [x + px, y, lean(y)], [x + px, y + py, lean(y + py)], [x, y + py, lean(y + py)]]);
  }
  const low = h - 0.035 - rows * py;
  b.use(mix(WOAD, '#22303f', 0.3), { vary: 0, snow: 0 }).face([[w / 2, low, lean(low) - 0.008], [-w / 2, low, lean(low) - 0.008], [-w / 2, h, 0.05], [w / 2, h, 0.05]]);
  b.use(SAFFRON, { vary: 0.02, snow: 0.1 }).move(0, low - 0.014, lean(low) + 0.002, () => b.box(w, 0.016, 0.014, { bevel: 0 }));
  for (let k = 0; k < 13; k++) { const x = ((k + 0.5) / 13 - 0.5) * w; b.use(FLEECE, { vary: 0.03, snow: 0 }).tube([[x, low, lean(low)], [x, 0.09, 0.0]], 0.0045, 3); if (k % 2 === 0) b.use(STONES[(k / 2) % 5], { vary: 0.05, snow: 0.2 }).move(x, 0.07, 0, () => b.lathe([[0, -0.03], [0.02, -0.028], [0.026, 0.006], [0.012, 0.03]], 7)); }
  // La lisse, sur ses deux chevilles.
  b.use(LARCH[2], { vary: 0.03, snow: 0.2 });
  for (const s of [-1, 1]) b.tube([[s * (w / 2 + 0.03), h * 0.34, 0], [s * (w / 2 + 0.03), h * 0.34, 0.1]], 0.01, 5);
  b.tube([[-w / 2 - 0.06, h * 0.34 + 0.018, 0.075], [w / 2 + 0.06, h * 0.34 + 0.018, 0.075]], 0.013, 6);
}
/** Une cuve de teinture, cerclée, sa couleur jusqu'au bord. */
function vat(b: Builder, x: number, z: number, r: number, h: number, color: string): void {
  b.move(x, 0.02, z, () => {
    b.use(LARCH[1], { vary: 0.04, snow: 0.3 }).lathe([[r * 0.9, -0.05], [r, h], [r * 0.86, h], [r * 0.84, h - 0.03]], 12, { smooth: false });
    b.use('#6b7075', { vary: 0.02, snow: 0.2 });
    for (const f of [0.22, 0.74]) b.lathe([[r * (0.9 + f * 0.1), h * f], [r * (0.93 + f * 0.1), h * f + 0.004], [r * (0.93 + f * 0.1), h * f + 0.018], [r * (0.9 + f * 0.1), h * f + 0.022]], 12);
    b.use(color, { vary: 0, snow: 0, glow: 1 }).move(0, h - 0.022, 0, () => b.lathe([[r * 0.86, 0], [0, 0.002]], 12));
    b.use(mix(color, '#ffffff', 0.35), { vary: 0, snow: 0, glow: 1 }).move(r * 0.2, h - 0.018, r * 0.15, () => b.lathe([[r * 0.38, 0], [r * 0.3, 0.003]], 9));
  });
}

/** Médiéval : les tisserands. Du haut séchoir, les lés tout juste teints dévalent la pente dans le vent ; le métier a pour poids les pierres du torrent. */
const factory3: Craft = (() => {
  const [cx, cz, w, d, low, eave, peak] = [-0.22, -0.22, 0.68, 0.4, 0.34, 0.52, 0.93];
  const [tx, tz, tw, td, foot, deckY, top, tip] = [0.35, -0.33, 0.47, 0.28, 0.46, 0.76, 1.19, 1.52];
  const face = cz + d / 2;
  return {
    seed: 7063,
    base: (b) => {
      bed(b, (a) => 0.7 + 0.015 * Math.sin(a * 2 + 2), { width: 0.15, wild: 0.7, slabs: 4, drifts: [[-0.62, -0.14, 0.07]] });
      crag(b, -0.42, -0.5, 0.22, 0.78, { steps: 3, slim: 0.45 });
      crag(b, 0.02, -0.57, 0.2, 0.98, { steps: 4, slim: 0.5 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        fort(b, w, d, -0.02, low, 0.012, { rows: 5, width: 0.14, wild: 0.75, deep: 0.022, door: [0.225, 0.24, 0.3] });
        planks(b, w, d, low, eave, 3, { over: 0.035 });
        // Les pignons, en planches debout.
        for (const side of [1, 3]) b.turn((side * Math.PI) / 2, () => b.move(0, 0, w / 2, () => {
          const n = 7;
          b.use(LARCH_DARK, { vary: 0, snow: 0 }).face([[-d / 2, eave, 0], [d / 2, eave, 0], [0, peak - 0.03, 0]]);
          const line = (x: number): number => Math.max(eave + 0.002, lerp(peak - 0.035, eave, Math.abs(x) / (d / 2)));
          for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * d; const h = d / n / 2 - 0.002; b.use(LARCH[(k * 2) % 3], { vary: 0.05, snow: 0.1 }); plate(b, [[x - h, eave], [x + h, eave], [x + h, line(x + h)], [x - h, line(x - h)]], k % 2 ? 0.008 : 0.013); }
          b.move(0, eave + 0.05, 0.014, () => sash(b, 0.08, 0.1, { frame: LARCH[2], round: true, lit: true, bars: [1, 0] }));
        }));
      });
      // Le séchoir : un pied de pierre, puis des claires-voies où passe le vent.
      b.move(tx, 0, tz, () => {
        b.use(CORE, { vary: 0, snow: 0 }).move(0, -0.3, 0, () => b.box(tw, 0.32, td, { bevel: 0 }));
        fort(b, tw, td, -0.02, foot, 0.015, { rows: 5, width: 0.145, wild: 0.75, deep: 0.022 });
        planks(b, tw - 0.03, td - 0.03, foot, deckY, 5, { over: 0.03 });
        b.use(LARCH_DARK, { vary: 0.03, snow: 0.3 }).move(0, deckY, 0, () => b.box(tw + 0.05, 0.026, td + 0.05, { bevel: 0 }));
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(LARCH[1], { vary: 0.03, snow: 0.2 }).move(x * (tw / 2 - 0.03), deckY, z * (td / 2 - 0.03), () => b.box(0.045, top - deckY + 0.05, 0.045, { bevel: 0 }));
        for (const x of [-1, 1]) {
          b.use(LARCH[2], { vary: 0.03, snow: 0.2 });
          bar(b, [x * (tw / 2 - 0.03), deckY + 0.02, td / 2 - 0.04], [x * (tw / 2 - 0.03), top - 0.02, 0.04 - td / 2], 0.024, 0.024);
          bar(b, [x * (tw / 2 - 0.03), deckY + 0.02, 0.04 - td / 2], [x * (tw / 2 - 0.03), top - 0.02, td / 2 - 0.04], 0.024, 0.024);
        }
        b.use(LARCH_DARK, { vary: 0.02, snow: 0 }).face([[tw / 2 - 0.05, deckY, 0.03 - td / 2], [0.05 - tw / 2, deckY, 0.03 - td / 2], [0.05 - tw / 2, top, 0.03 - td / 2], [tw / 2 - 0.05, top, 0.03 - td / 2]]);
        for (let k = 0; k < 6; k++) b.use(LARCH[k % 3], { vary: 0.05, snow: 0.2 }).move(((k + 0.5) / 6 - 0.5) * (tw - 0.1), deckY + 0.03, 0.02 - td / 2, () => b.box(0.03, top - deckY - 0.04, 0.014, { bevel: 0 }));
      });
    },
    roof: (b) => {
      b.move(cx - 0.03, 0, cz, () => chaletRoof(b, w + 0.14, d + 0.22, eave - 0.03, peak, { rows: 5, width: 0.13, stones: 3 }));
      b.move(-0.42, 0, cz - 0.1, () => flue(b, 0.6, 1.05, 0.12, 0.13));
      b.move(tx, 0, tz, () => {
        for (const s of pans(tw + 0.16, 0.2, top, tip, 0.02, td + 0.22, 0.02)) lauzes(b, s, { rows: 4, width: 0.12, thick: 0.022, dye: (row, k) => (row === 2 ? (k % 2 ? 2 : 1) : row === 1 && k % 2 === 0 ? 1 : 0) });
        caps(b, (u) => [(u - 0.5) * 0.24, tip + 0.012, 0], { wide: 0.09, thick: 0.026, width: 0.11, colors: LAUZE });
        rock(b, 0.05, tip + 0.06, 0, 0.032, STONES[0]);
      });
    },
    trade: (b) => {
      b.move(cx + 0.225, 0.05, face + 0.012, () => roundDoor(b, 0.115, { frame: LARCH_DARK, sill: STONES[1], metal: '#4a4542', step: 0.1 }));
      // Les lés : du rouleau, tout en haut, à la perche du bas, où ils retombent.
      const lanes = [MADDER, SAFFRON, '', WOAD];
      const wide = 0.118;
      const [z0, y0, z1, y1] = [0.36, 0.33, tz + td / 2 - 0.02, top - 0.06];
      const slide = (drop: number) => (v: number): Flat => {
        const f = 0.17;
        if (v < f) return [z0 + 0.024, y0 - drop * (1 - v / f)];
        const q = (v - f) / (1 - f);
        return [lerp(z0, z1, q) + (q < 0.02 ? 0.02 : 0), lerp(y0 + 0.02, y1, q ** 1.12) - Math.sin(q * Math.PI) * 0.1];
      };
      b.use(LARCH[1], { vary: 0.03, snow: 0.4 }).tube([[tx - 0.31, y0, z0], [tx + 0.31, y0, z0]], 0.016, 6);
      for (const s of [-1, 1]) { b.use(STONES[1], { vary: 0.03, snow: 0.4 }).move(tx + s * 0.285, -0.1, z0, () => b.box(0.08, 0.15, 0.08, { bevel: 0.01, taper: 0.85 })); b.use(LARCH[1], { vary: 0.03, snow: 0.3 }).move(tx + s * 0.285, 0.04, z0, () => b.box(0.034, y0 - 0.02, 0.034, { bevel: 0 })); }
      lanes.forEach((c, k) => {
        const x = tx + (k - 1.5) * (wide + 0.016);
        length(b, x, wide, slide([0.2, 0.13, 0.22, 0.16][k]), c);
        if (c) b.use(c, { vary: 0.02, snow: 0.2 }); else team(b, 0);
        b.tube([[x - wide / 2, y1 + 0.005, z1 - 0.015], [x + wide / 2, y1 + 0.005, z1 - 0.015]], 0.034, 8);
      });
      b.use(LARCH[2], { vary: 0.03, snow: 0.2 }).tube([[tx - 0.3, y1 + 0.005, z1 - 0.015], [tx + 0.3, y1 + 0.005, z1 - 0.015]], 0.014, 5);
      b.move(-0.4, 0.03, 0.27, () => b.turn(0.16, () => loom(b, 0.4, 0.62)));
      // Les cuves ; un lé y trempe encore.
      vat(b, 0.2, 0.52, 0.088, 0.13, WOAD);
      vat(b, 0.4, 0.5, 0.075, 0.115, SAFFRON);
    },
    decor: (b) => {
      // Les écheveaux sèchent au pignon ; les pelotes attendent au pied du métier.
      b.use(LARCH[2], { vary: 0.03, snow: 0.3 }).tube([[-0.61, 0.5, -0.4], [-0.61, 0.5, -0.02]], 0.009, 5);
      [SEDUM, MADDER, SAFFRON, ORCHIL].forEach((c, k) => b.move(-0.61, 0.495, -0.07 - k * 0.095, () => b.turn(Math.PI / 2, () => skein(b, 0, 0, 0, c, 1.15))));
      basket(b, -0.11, 0.33, 0.72, FLEECE, 0.03, 0);
      [MADDER, SAFFRON, SEDUM, ORCHIL].forEach((c, k) => b.use(c, { vary: 0.03, snow: 0.2 }).move(-0.11 + Math.cos(k * 1.57 + 0.5) * 0.034, 0.105 + (k === 3 ? 0.02 : 0), 0.33 + Math.sin(k * 1.57 + 0.5) * 0.034, () => b.ball(0.034, 0.032, 0.034, { detail: 1 })));
      b.move(-0.5, 0.03, 0.42, () => b.turn(1.0, () => ewe(b, 0.78, 0.9)));
      b.move(-0.24, 0.03, 0.57, () => b.turn(-0.75, () => ewe(b, 0.74, 0.0, WOAD)));
      for (const [x, z, c] of [[0.58, 0.24, FLEECE], [0.62, 0.12, FLEECE]] as const) sack(b, x, 0.03, z, 0.8, '#dcc39a', c);
    },
  };
})();

const [STEEL, HOT, WHITE_HOT] = ['#a9b8c1', '#ff8a34', '#fff2cf'];
/** Une poutrelle : deux ailes, une âme, couchée le long de z. */
const girder = (b: Builder, x: number, y: number, z: number, long: number, color: string, s = 1, skin: Skin = { vary: 0.04, snow: 0.5, glow: 1 }): void =>
  void b.use(color, skin).move(x, y, z, () => b.slab(([[-0.032, 0], [0.032, 0], [0.032, 0.012], [0.007, 0.018], [0.007, 0.052], [0.032, 0.058], [0.032, 0.07], [-0.032, 0.07], [-0.032, 0.058], [-0.007, 0.052], [-0.007, 0.018], [-0.032, 0.012]] as const).map(([p, q]): Flat => [p * s, q * s]), long));
/** Le convertisseur : une poire de tôle rivée, l'axe le long de y, la gueule en haut ; les tourillons sont en y = 0, le long de x. */
function pear(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    const line: Flat[] = [[0, -0.3], [0.11, -0.295], [0.185, -0.25], [0.23, -0.16], [0.238, -0.05], [0.238, 0.045], [0.215, 0.13]];
    b.use('#4d676e', { vary: 0, snow: 0.6 }).lathe(line, 20);
    // Le col rougit : la fonte bout là-dedans.
    b.use('#8a5b50', { vary: 0, snow: 0.2 }).lathe([[0.216, 0.128], [0.17, 0.215]], 20);
    b.use('#c9683f', { vary: 0, snow: 0, glow: 1 }).lathe([[0.171, 0.213], [0.122, 0.3], [0.112, 0.34]], 20);
    b.use('#5b4a44', { vary: 0, snow: 0 }).lathe([[0.11, 0.33], [0.132, 0.335], [0.132, 0.365], [0.1, 0.37], [0.092, 0.3]], 18);
    b.use(WHITE_HOT, { glow: 2, vary: 0, snow: 0 }).lathe([[0.097, 0.34], [0, 0.325]], 16);
    // La ceinture qui porte tout, ses boulons, ses couvre-joints.
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).lathe([[0.236, -0.052], [0.262, -0.046], [0.262, 0.046], [0.236, 0.052]], 20);
    b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 });
    for (const y of [-0.054, 0.046]) b.move(0, y, 0, () => b.lathe([[0.25, 0], [0.268, 0.001], [0.268, 0.009], [0.25, 0.01]], 20));
    for (let k = 0; k < 14; k++) b.turn(((k + 0.5) * TAU) / 14, () => { b.move(0, 0, 0.262, () => b.ball(0.014, 0.014, 0.01, { detail: 0 })); });
    b.use(IRON, { vary: 0, snow: 0.4 });
    for (let k = 0; k < 7; k++) { const a = ((k + 0.5) * TAU) / 7; b.tube(line.slice(1, 5).map(([r, y]): Vec3 => [Math.sin(a) * (r + 0.004), y, Math.cos(a) * (r + 0.004)]), 0.011, 4); }
    b.lathe([[0.18, 0.196], [0.19, 0.199], [0.178, 0.219], [0.165, 0.216]], 20);
    b.use('#8f9da4', { glow: 1, vary: 0, snow: 0.3 }).tube([[-0.33, 0, 0], [0.33, 0, 0]], 0.036, 9);
  });
}
/** Une poche de coulée sur son wagon, pleine à ras bord. */
function ladle(b: Builder, r: number): void {
  b.move(0, 0.012, 0, () => wheels(b, 0.055, 0.044, 0.024));
  b.use(IRON, { vary: 0.02, snow: 0.2 }).move(0, 0.045, 0, () => b.box(0.2, 0.02, 0.1, { bevel: 0 }));
  b.move(0, 0.062, 0, () => {
    b.use('#5b6a70', { vary: 0, snow: 0.1 }).lathe([[r * 0.74, 0], [r, 0.115], [r * 1.1, 0.12], [r * 1.1, 0.138], [r * 0.9, 0.138], [r * 0.88, 0.11]], 14);
    b.use('#d9a441', { glow: 1, vary: 0, snow: 0.1 }).lathe([[r * 0.88, 0.055], [r * 0.95, 0.057], [r * 0.97, 0.073], [r * 0.9, 0.076]], 14);
    b.use(HOT, { glow: 2, vary: 0, snow: 0 }).lathe([[r * 0.92, 0.12], [r * 0.5, 0.122]], 14);
    b.use(WHITE_HOT, { glow: 2, vary: 0, snow: 0 }).lathe([[r * 0.52, 0.122], [0, 0.126]], 14);
  });
}

/** Industrie : l'aciérie. La houille sort de la montagne par sa galerie, la poire bascule devant l'arche, l'acier part en poutrelles. */
const factory4: Craft = (() => {
  const [ax, r, spring, top, z0, z1] = [0.17, 0.3, 0.56, 1.0, -0.47, -0.21];
  const bay = 0.78;
  const [px, py, pz, yaw, tilt] = [0.12, 0.6, 0.0, Math.PI / 4, 1.96];
  const gx = -0.42;
  const rail = (f: number): Vec3 => {
    const s = f * 1.27;
    if (s < 0.12) return [gx, 0.034, 0.0 + s];
    if (s < 0.4185) { const a = (s - 0.12) / 0.19; return [gx + 0.19 - 0.19 * Math.cos(a), 0.034, 0.12 + 0.19 * Math.sin(a)]; }
    return [gx + 0.19 + s - 0.4185, 0.034, 0.31];
  };
  return {
    seed: 7064,
    base: (b) => {
      bed(b, (a) => 0.7 + 0.012 * Math.sin(a * 2 + 2), { ...DRESS, floor: '#9c9893', tufts: 3, drifts: [[0.62, -0.06, 0.06], [-0.63, 0.16, 0.05]] });
      crag(b, -0.43, -0.4, 0.27, 1.12, { steps: 4, slim: 0.5 });
      crag(b, -0.12, -0.56, 0.2, 0.84, { steps: 3, slim: 0.45 });
      crag(b, 0.46, -0.54, 0.19, 0.66, { steps: 3, slim: 0.45 });
      track(b, rail, 19, 0.044, 14);
    },
    walls: (b) => {
      // L'arche du viaduc, qui abrite la coulée ; au fond, les reflets du feu.
      b.move(ax, 0, 0, () => {
        arcade(b, { n: 1, bay, r, spring, top, z0, z1, shut: () => void b.use('#6b4238', { vary: 0, snow: 0 }) });
        b.use(GRANITE[1], { vary: 0.02, snow: 0.3 }).face([[bay / 2, -0.3, z0], [-bay / 2, -0.3, z0], [-bay / 2, top, z0], [bay / 2, top, z0]]);
        b.move(0, 0, z1, () => {
          claveaux(b, 0, spring, r, 0.008, 13, [PALE, GRANITE[0], PALE, GRANITE[1]], 0.066);
          for (const s of [-1, 1]) {
            blocks(b, sheer(bay / 2 - r - 0.012, 0.0, spring + 0.02, (s * (bay / 2 + r)) / 2), 8, 0.075, (_, k) => b.use(k % 2 ? PALE : GRANITE[2], { vary: 0.04, snow: 0.3 }), { depth: 0.014, share: 0.7, gap: 0.03 });
            b.use(PALE, { vary: 0.02, snow: 0.5 }).move((s * (bay / 2 + r)) / 2, spring - 0.01, 0.0, () => b.box(bay / 2 - r + 0.03, 0.028, 0.05, { bevel: 0 }));
          }
        });
        for (const side of [1, 3]) b.turn((side * Math.PI) / 2, () => b.move(side === 1 ? -(z0 + z1) / 2 : (z0 + z1) / 2, 0, bay / 2, () => blocks(b, sheer(z1 - z0 - 0.02, 0.02, top - 0.03), 13, 0.1, (_, k) => b.use(GRANITE[k % 3], { vary: 0.05, snow: 0.3 }), { depth: 0.009, share: 0.26, gap: 0.02 })));
        b.move(0, 0, z0, () => b.turn(Math.PI, () => blocks(b, sheer(bay - 0.04, 0.02, top - 0.06), 12, 0.13, (_, k) => b.use(GRANITE[k % 3], { vary: 0.05, snow: 0.3 }), { depth: 0.009, share: 0.22, gap: 0.02 })));
      });
      // La galerie, taillée dans le rocher : on y entre par là.
      b.move(gx, 0, -0.1, () => {
        granite(b, 0.36, 0.2, -0.1, 0.44, { share: 0.4, chain: false, foot: 0.012 });
        b.use(PALE, { vary: 0.02, snow: 0.9 });
        loft(b, oblong(0.36, 0.2, 0.012), [[0, 0.425], [0.02, 0.44], [0.02, 0.465], [-0.01, 0.475]]);
        b.move(0, 0, 0.1, () => {
          vaulted(b, 0, 0.0, 0.105, 0.2, 0.008, { n: 9, w: 0.042, deep: 0.05, colors: [PALE, ...GRANITE], inside: '#201c1c' });
          for (const s of [-1, 1]) { b.use(IRON, { vary: 0, snow: 0.2 }).move(s * 0.158, 0.3, 0.012, () => b.box(0.014, 0.05, 0.04, { bevel: 0 })); b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(s * 0.158, 0.262, 0.03, () => b.box(0.032, 0.044, 0.032, { bevel: 0 })); }
        });
      });
    },
    roof: (b) => {
      b.move(ax, 0, (z0 + z1) / 2, () => {
        const d = z1 - z0;
        b.use(PALE, { vary: 0.02, snow: 0.8 });
        loft(b, oblong(bay, d, 0.012), [[0, top - 0.05], [0.03, top - 0.03], [0.03, top], [0.018, top + 0.012]]);
        b.use(GRAVEL, { vary: 0.03, snow: 1 }).move(0, top + 0.006, 0, () => b.box(bay, 0.01, d, { bevel: 0 }));
        // Le collier d'émail, sous la corniche.
        b.move(0, 0, d / 2, () => { for (let k = 0; k < 12; k++) { const [u, h] = [((k + 0.5) / 12 - 0.5) * bay, bay / 24]; b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.01, snow: 0.3 }); plate(b, [[u, top - 0.155], [u + h, top - 0.115], [u + h, top - 0.045], [u - h, top - 0.045], [u - h, top - 0.115]], 0.016); } });
        track(b, (f) => [lerp(-bay / 2 - 0.02, bay / 2 - 0.05, f), top + 0.016, 0.0], 9, 0.04);
        b.move(-0.12, top + 0.028, 0, () => tub(b, ['#2f2d33', '#25242b', '#45434d'], true));
        railing(b, [[-bay / 2, top + 0.014, d / 2 + 0.005], [bay / 2, top + 0.014, d / 2 + 0.005], [bay / 2, top + 0.014, -d / 2]], 0.075, 0.09);
        // Deux cheminées de tôle : la soufflerie est derrière.
        for (const [x, h] of [[0.2, 1.42], [0.31, 1.31]] as const) b.move(x, 0, -0.055, () => {
          b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0.05, top], [0.042, top + 0.03], [0.036, h - 0.07], [0.052, h - 0.05], [0.052, h - 0.02], [0.038, h], [0.032, h - 0.04]], 12);
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, h - 0.17, 0, () => b.lathe([[0.037, 0], [0.043, 0.003], [0.042, 0.055], [0.036, 0.058]], 12));
          b.use('#2b2422', { vary: 0, snow: 0 }).move(0, h - 0.03, 0, () => b.lathe([[0.036, 0], [0, 0.001]], 10));
        });
      });
      b.move(gx, 0, 0, () => awning(b, 0.32, [0.435, 0.018], [0.355, 0.135], 5, 1.06, 0.008));
    },
    trade: (b) => {
      // La poire bascule entre ses deux paliers, sa roue dentée devant.
      const ear = (s: number, y = py): Vec3 => [px + s * 0.265 * Math.cos(yaw), y, pz - s * 0.265 * Math.sin(yaw)];
      b.move(px, py, pz, () => b.turn(yaw, () => b.pitch(tilt, () => pear(b, 0.86))));
      for (const s of [-1, 1]) {
        const e = ear(s);
        b.move(e[0], 0, e[2], () => b.turn(yaw, () => {
          b.use(PALE, { vary: 0.02, snow: 0.6 }).move(0, -0.2, 0, () => b.box(0.11, 0.29, 0.25, { bevel: 0.01 }));
          b.use(IRON, { vary: 0.02, snow: 0.3 });
          for (const q of [-1, 1]) bar(b, [0, 0.08, q * 0.095], [0, py, q * 0.02], 0.034, 0.03, [1, 0, 0]);
          bar(b, [0, 0.33, -0.06], [0, 0.33, 0.06], 0.024, 0.024, [1, 0, 0]);
          b.move(0, py, 0, () => b.box(0.06, 0.09, 0.1, { bevel: 0.01, middle: true }));
          if (s > 0) return;
          b.move(-0.055, py, 0, () => b.turn(-Math.PI / 2, () => {
            b.use('#d9a441', { glow: 1, vary: 0.01, snow: 0.3 });
            puck(b, 0.105, 0.026, 18);
            for (let k = 0; k < 12; k++) b.roll((k * TAU) / 12, () => b.move(0, 0.112, 0, () => b.box(0.028, 0.03, 0.026, { bevel: 0, middle: true, taper: 0.75 })));
            b.use(IRON, { vary: 0, snow: 0.2 });
            puck(b, 0.074, 0.034, 14);
            b.use('#d9a441', { glow: 1, vary: 0, snow: 0.2 });
            puck(b, 0.03, 0.05, 9);
          }));
        }));
      }
      // La coulée blanche, et ses étincelles.
      const d = [Math.sin(yaw), Math.cos(yaw)];
      const at = (q: number, y: number): Vec3 => [px + d[0] * q, y, pz + d[1] * q];
      const path = [at(0.26, 0.445), at(0.315, 0.42), at(0.355, 0.37), at(0.378, 0.3), at(0.386, 0.17)];
      b.use(WHITE_HOT, { glow: 2, vary: 0, snow: 0 }).tube(path, [0.044, 0.038, 0.032, 0.027, 0.024], 8);
      const end = path[4];
      b.move(end[0], 0.034, rail(0.8)[2], () => ladle(b, 0.092));
      for (let k = 0; k < 7; k++) { const [a, f] = [k * 2.4, 0.09 + (k % 4) * 0.032]; b.use(k % 3 ? '#ffc65a' : WHITE_HOT, { glow: 2, vary: 0, snow: 0 }).move(end[0] + Math.cos(a) * f, 0.25 + Math.sin(k * 1.9) * 0.06 + (k % 4) * 0.022, end[2] + Math.sin(a) * f, () => b.ball(0.0095, 0.0095, 0.0095, { detail: 0 })); }
      // La houille sort, l'acier part.
      b.move(gx, 0.044, 0.145, () => b.turn(Math.PI / 2, () => tub(b, ['#2f2d33', '#25242b', '#45434d'], false)));
      b.move(-0.13, 0.03, 0.49, () => b.turn(0.34, () => {
        for (const x of [-0.12, 0.12]) b.use('#7d5f4a', { vary: 0.05, snow: 0.4 }).move(0, -0.01, x, () => b.box(0.24, 0.024, 0.03, { bevel: 0 }));
        for (const [x, y, c] of [[-0.073, 0.014, 0], [0, 0.014, 1], [0.073, 0.014, 0], [-0.037, 0.085, 1], [0.037, 0.085, 0], [0, 0.156, 2]] as const) girder(b, x, y, (x * 7) % 0.03, 0.32, [STEEL, '#98a8b2', '#e27a45'][c], 1, c === 2 ? { vary: 0, snow: 0, glow: 1 } : undefined);
      }));
    },
    decor: (b) => {
      // Des rails neufs, prêts pour la ligne d'à côté.
      b.move(0.24, 0.03, 0.51, () => b.turn(0.2, () => { for (let k = 0; k < 5; k++) girder(b, (k % 3) * 0.036 - 0.036 + (k > 2 ? 0.018 : 0), k > 2 ? 0.036 : 0, 0, 0.26, k % 2 ? STEEL : '#98a8b2', 0.5); }));
      heap(b, -0.6, 0.02, 0.07, 9, 0.03, ['#33313a', '#25242b', '#45434d'], 0.03);
    },
  };
})();

const [CORAL, BUTTER, LILAC] = ['#f3a894', '#f6da93', '#c9b6e0'];
/** Ce que la montagne a de plastique : des luges, et leurs granulés. */
const PLASTIC = ['#ff9d86', '#ffd35c', '#58cfc4', '#c890e6'] as const;
const SHALE = ['#8b817c', '#6f6a70', '#a0958c'] as const;
/** Un tuyau aux coudes francs, qui ne se pince pas en tournant. */
function duct(b: Builder, path: readonly Vec3[], r: number, n = 8): void {
  let side: Vec3 | undefined;
  const rows = path.map((p, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const s: Vec3 = side ?? cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d);
    const f = s[0] * d[0] + s[1] * d[1] + s[2] * d[2];
    const x = side = unit([s[0] - d[0] * f, s[1] - d[1] * f, s[2] - d[2] * f]);
    const y = cross(d, x);
    return Array.from({ length: n }, (_, i): Vec3 => { const [u, v] = [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]; return [p[0] + x[0] * u + y[0] * v, p[1] + x[1] * u + y[1] * v, p[2] + x[2] * u + y[2] * v]; });
  });
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.face([rows[k - 1][i], rows[k - 1][j], rows[k][j], rows[k][i]]); }
}
/** Une colonne de distillation : ses plateaux se comptent aux bagues ; le dernier étage est au joueur. */
function still(b: Builder, x: number, z: number, r: number, h: number, color: string, trays: number, own = 0): void {
  b.move(x, 0, z, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.4 }).lathe([[r * 1.25, -0.3], [r * 1.25, 0.1], [r * 1.02, 0.14]], 16);
    b.use(color, { vary: 0, snow: 0.3 }).lathe([[r, 0.13], [r, h - r * 0.8], [r * 0.86, h - r * 0.32], [r * 0.5, h - r * 0.06], [0, h]], 16);
    for (let k = 0; k < trays; k++) {
      const y = lerp(0.24, h - r * 1.1, k / (trays - 1));
      const on = k === own;
      b.use(on ? WHITE : SHELLAC, { tint: on ? 1 : 0, vary: 0, snow: 0.6 }).move(0, y, 0, () => b.lathe(on ? [[r * 1.0, -0.035], [r * 1.12, -0.03], [r * 1.12, 0.03], [r * 1.0, 0.035]] : [[r * 0.99, -0.014], [r * 1.14, 0], [r * 0.99, 0.014]], 16));
    }
    b.use(CHROME, { glow: 1, vary: 0, snow: 0.5 }).lathe([[0.016, h - 0.01], [0.016, h + 0.035], [0.026, h + 0.038], [0.026, h + 0.05], [0, h + 0.052]], 8);
  });
}
/** Une passerelle ronde autour d'une colonne, son garde-corps. */
function gallery5(b: Builder, x: number, y: number, z: number, r: number): void {
  b.use(CONCRETE, { vary: 0, snow: 0.9 }).move(x, y, z, () => b.lathe([[r * 0.5, -0.014], [r, -0.012], [r, 0.004], [r * 0.5, 0.006]], 14));
  railing(b, Array.from({ length: 10 }, (_, k): Vec3 => { const a = (k / 9 - 0.5) * TAU * 0.78; return [x + Math.sin(a) * r * 0.95, y + 0.004, z + Math.cos(a) * r * 0.95]; }), 0.06, 0.2, SHELLAC);
}
/** Une luge moulée d'une pièce : le fond plat, le bord relevé, le nez en volute vers +z. */
function sled(b: Builder, color: string, s = 1): void {
  const hull: Spot = (u, v) => {
    const q = u * 2 - 1;
    const nose = Math.max(0, v - 0.7) / 0.3;
    return [q * 0.058 * s * (1 - 0.22 * nose ** 2), (0.006 + 0.026 * clamp((Math.abs(q) - 0.62) / 0.3, 0, 1) + 0.062 * nose ** 1.6) * s, (lerp(-0.115, 0.1, v) - 0.012 * nose ** 3) * s];
  };
  // Vue de dessus, une bande claire au milieu.
  shell(b, (u, v) => hull(u, 1 - v), 6, 5, 0.008 * s, (i) => b.use(i === 2 || i === 3 ? mix(color, '#ffffff', 0.6) : color, { vary: 0, snow: 0.2 }), () => b.use(mix(color, '#4a3a5a', 0.14), { vary: 0, snow: 0 }), () => b.use(mix(color, '#ffffff', 0.3), { vary: 0, snow: 0.2 }));
}
/** Un bac de granulés, bombé à ras bord. */
function pellets(b: Builder, x: number, z: number, r: number, color: string): void {
  b.move(x, 0.038, z, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[r * 0.8, -0.02], [r, 0.065], [r * 1.08, 0.068], [r * 1.08, 0.082], [r * 0.92, 0.082], [r * 0.9, 0.06]], 14);
    b.use(color, { vary: 0, snow: 0.1 }).lathe([[r * 0.93, 0.07], [r * 0.6, 0.098], [0, 0.118]], 12);
    for (let k = 0; k < 8; k++) { const f = Math.sqrt((k + 0.3) / 8); b.use(mix(color, '#ffffff', (k % 3) * 0.16), { vary: 0.03, snow: 0.1 }).move(Math.cos(k * 2.4) * r * 0.82 * f, 0.116 - f * 0.036, Math.sin(k * 2.4) * r * 0.82 * f, () => b.ball(0.0165, 0.0135, 0.0165, { detail: 0 })); }
  });
}

/** Atome : la raffinerie. Le schiste descend par le câble, les colonnes se serrent dans un repli de roche, et il en sort des luges. */
const factory5: Craft = (() => {
  const [hx, hz, hw, hd, floor, high] = [-0.09, -0.12, 0.44, 0.24, 0.045, 0.34];
  const face = hz + hd / 2;
  const [sx, sy, sz, sr] = [0.44, 0.36, -0.12, 0.18];
  const [from, far]: Vec3[] = [[-0.49, 0.75, 0.2], [-0.47, 1.27, -0.42]];
  return {
    seed: 7065,
    base: (b) => {
      deck(b, (a) => 0.7 + 0.01 * Math.sin(a * 2 + 2), 0.84, [[-0.63, -0.12, 0.06], [0.55, 0.22, 0.1], [0.42, 0.31, 0.06]]);
      crag(b, -0.45, -0.42, 0.23, 1.12, { steps: 4, slim: 0.48 });
      crag(b, 0.45, -0.45, 0.22, 0.92, { steps: 4, slim: 0.45 });
      crag(b, 0.04, -0.62, 0.17, 0.62, { steps: 3, slim: 0.4 });
      b.use(CONCRETE, { vary: 0.008, snow: 0.6 }).move(hx, 0, hz, () => loft(b, oblong(hw + 0.08, hd + 0.08, 0.04, 2), [[0, -0.2], [0, floor - 0.008], [-0.008, floor]]));
    },
    walls: (b) => {
      // La salle de contrôle : pierre plate, bandeau de verre éclairé.
      b.move(hx, 0, hz, () => {
        walls(b, hw, hd, (len) => flagstones(b, len + 0.014, floor - 0.02, high - 0.08), [0, 1, 3]);
        b.use(FLAG[1], { vary: 0.03, snow: 0.3 }).move(0, floor - 0.02, 0, () => b.box(hw - 0.02, high - 0.08 - floor, hd - 0.02, { bevel: 0 }));
        b.use(LAMP, { glow: 2, vary: 0.03, snow: 0 });
        loft(b, oblong(hw - 0.02, hd - 0.02, 0.01), [[0, high - 0.08], [0, high]], false);
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        for (let k = 0; k < 7; k++) b.move((k / 6 - 0.5) * (hw - 0.02), high - 0.08, hd / 2 - 0.008, () => b.box(0.012, 0.08, 0.014, { bevel: 0 }));
      });
      still(b, -0.2, -0.36, 0.085, 1.16, MINT, 5, 4);
      still(b, 0.01, -0.4, 0.1, 1.46, CORAL, 7, 6);
      still(b, 0.215, -0.36, 0.078, 0.98, BUTTER, 4, 3);
      gallery5(b, 0.01, 0.93, -0.4, 0.165);
      // La torchère.
      b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0.3, 0.2, -0.52], [0.3, 1.36, -0.52]], [0.024, 0.017], 8);
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).move(0.3, 1.36, -0.52, () => b.lathe([[0.017, 0], [0.03, 0.03], [0.022, 0.03]], 8));
      b.use('#ff9a3c', { glow: 2, vary: 0, snow: 0 }).move(0.3, 1.38, -0.52, () => b.lathe([[0.012, 0], [0.036, 0.045], [0.022, 0.1], [0, 0.17]], 8));
      b.use('#ffe08a', { glow: 2, vary: 0, snow: 0 }).move(0.296, 1.385, -0.49, () => b.lathe([[0.01, 0], [0.02, 0.03], [0, 0.085]], 7));
    },
    roof: (b) => {
      b.move(hx, 0, hz + 0.02, () => {
        const plan = (e: number): Flat[] => oblong(hw + 0.14 + e, hd + 0.12 + e, 0.04, 3);
        b.use(CONCRETE, { vary: 0, snow: 0.9 });
        loft(b, plan(0), [[-0.03, high - 0.006], [0, high + 0.006], [0, high + 0.05], [-0.01, high + 0.056]]);
        for (let k = 0; k < 13; k++) { b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.4 }).move(((k + 0.5) / 13 - 0.5) * (hw + 0.07), high + 0.009, (hd + 0.12) / 2 + 0.001, () => plate(b, box((hw + 0.07) / 13, 0.038), 0.005)); }
        b.use(SNOW, { vary: 0.01, snow: 1 });
        loft(b, plan(-0.05), [[0, high + 0.05], [0, high + 0.074], [-0.012, high + 0.092]]);
      });
      // La sphère, sur ses pattes, sa ceinture.
      b.move(sx, sy, sz, () => {
        b.use(SEA, { vary: 0, snow: 0.5 }).ball(sr, sr, sr, { detail: 2 });
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).lathe([[sr * 0.985, -0.03], [sr * 1.03, -0.024], [sr * 1.03, 0.024], [sr * 0.985, 0.03]], 22);
        b.use(SHELLAC, { vary: 0, snow: 0.5 });
        for (const y of [-0.036, 0.03]) b.move(0, y, 0, () => b.lathe([[sr * 0.97, 0], [sr * 1.045, 0.001], [sr * 1.045, 0.005], [sr * 0.97, 0.006]], 22));
        b.use(SNOW, { vary: 0, snow: 1 }).lathe([[sr * 0.62, sr * 0.8], [sr * 0.45, sr * 0.93], [0, sr * 1.04]], 14, { rough: 0.04 });
        for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * TAU; b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[Math.sin(a) * sr * 0.98, 0.0, Math.cos(a) * sr * 0.98], [Math.sin(a) * sr * 1.12, -sy - 0.05, Math.cos(a) * sr * 1.12]], 0.012, 5); }
      });
    },
    trade: (b) => {
      b.move(-0.075, floor, face + 0.006, () => roundDoor(b, 0.112, { frame: SHELLAC, sill: SHELLAC, step: 0.09, leaf: porthole(b, 0.112, SHELLAC, LAMP, 2) }));
      // Les tuyaux, un ton par ce qu'ils portent, et leurs vannes.
      const paint = (c: string): void => void b.use(c, { vary: 0, snow: 0.5 });
      paint(LILAC);
      duct(b, [[-0.2, 1.16, -0.36], [-0.2, 1.23, -0.36], [-0.17, 1.27, -0.365], [-0.1, 1.27, -0.38], [-0.02, 1.24, -0.4]], 0.024);
      paint(MUSTARD);
      duct(b, [[0.05, 0.72, -0.31], [0.05, 0.72, -0.24], [0.07, 0.72, -0.215], [0.36, 0.72, -0.2], [0.42, 0.71, -0.185], [0.44, 0.66, -0.15], [0.44, 0.5, -0.12]], 0.026);
      paint(MINT);
      duct(b, [[0.215, 0.5, -0.29], [0.215, 0.5, -0.2], [0.23, 0.47, -0.17], [0.23, 0.18, -0.13], [0.25, 0.14, -0.1], [0.3, 0.14, -0.06]], 0.024);
      paint(CORAL);
      duct(b, [[-0.27, 0.6, -0.33], [-0.32, 0.6, -0.29], [-0.36, 0.57, -0.2], [-0.4, 0.33, -0.02], [-0.44, 0.3, 0.06]], 0.028);
      for (const [x, y, z, a] of [[0.2, 0.72, -0.17, 0], [0.23, 0.33, -0.1, 0]] as const) b.move(x, y, z, () => b.turn(a, () => { b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[0, 0, -0.04], [0, 0, 0.03]], 0.008, 5); b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(0, 0, 0.03, () => { puck(b, 0.036, 0.012, 12); }); b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, 0, 0.033, () => puck(b, 0.02, 0.014, 10)); }));
      // Le téléphérique à bennes, la trémie, le schiste.
      b.move(from[0], 0, from[2], () => {
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[x * 0.105, -0.15, z * 0.105], [x * 0.085, 0.36, z * 0.085]], 0.014, 5);
        b.use(BUTTER, { vary: 0, snow: 0.3 });
        loft(b, oblong(0.23, 0.23, 0.02), [[-0.075, 0.16], [-0.07, 0.22], [0, 0.36], [0.008, 0.36], [0.008, 0.39], [-0.012, 0.39], [-0.02, 0.36]], false);
        for (let k = 0; k < 9; k++) rock(b, Math.sin(k * 2.4) * 0.075 * Math.sqrt((k + 0.4) / 9), 0.37 + (k < 3 ? 0.03 : 0), Math.cos(k * 2.4) * 0.075 * Math.sqrt((k + 0.4) / 9), 0.042, SHALE[k % 3]);
      });
      b.use(SHELLAC, { vary: 0, snow: 0.3 });
      b.tube([[far[0], 0.9, far[2]], [far[0], far[1], far[2]]], [0.022, 0.014], 6);
      b.tube([[-0.62, -0.1, from[2]], [-0.62, from[1], from[2]], [-0.49, from[1] + 0.004, from[2]]], 0.015, 6);
      sheave(b, from, 0.07);
      sheave(b, far, 0.07);
      const rope = (s: number, f: number): Vec3 => { const p = along(from, far, f); return [p[0] + s * 0.066, p[1] - f * (1 - f) * 0.1, p[2]]; };
      b.use('#4c5358', { glow: 1, vary: 0, snow: 0.1 });
      for (const s of [-1, 1]) b.tube(Array.from({ length: 5 }, (_, k) => rope(s, k / 4)), 0.006, 3);
      b.move(...rope(1, 0.34), () => skip(b, 0.6, SHALE));
      // Le tapis : une luge toutes les dix secondes.
      b.move(0.29, 0, 0.23, () => {
        b.use(CONCRETE, { vary: 0, snow: 0.4 }).move(0, -0.05, -0.21, () => loft(b, oblong(0.19, 0.13, 0.03, 2), [[0, 0], [0, 0.29], [-0.02, 0.31]]));
        b.use(LILAC, { vary: 0, snow: 0.3 }).move(0, 0.1, -0.2, () => loft(b, oblong(0.2, 0.13, 0.03, 2), [[0, 0.02], [0.004, 0.024], [0.004, 0.09], [0, 0.094]], false));
        b.use('#2f2a30', { vary: 0, snow: 0 }).face(box(0.13, 0.075, 0, 0.115).map(([x, y]): Vec3 => [x, y, -0.143]));
        b.use('#5a5f66', { vary: 0, snow: 0.2 }).move(0, 0.085, 0.045, () => b.box(0.14, 0.022, 0.4, { bevel: 0 }));
        for (const x of [-1, 1]) { b.use(MUSTARD, { vary: 0, snow: 0.3 }).move(x * 0.078, 0.078, 0.045, () => b.box(0.016, 0.036, 0.41, { bevel: 0 })); for (const z of [-0.06, 0.2]) b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[x * 0.078, -0.06, z], [x * 0.078, 0.08, z]], 0.01, 5); }
        for (let k = 0; k < 2; k++) b.move(0, 0.109, -0.045 + k * 0.215, () => b.turn(k ? -0.07 : 0.05, () => sled(b, PLASTIC[k * 2], 0.88)));
      });
      pellets(b, -0.42, 0.43, 0.068, PLASTIC[0]);
      pellets(b, -0.27, 0.5, 0.068, PLASTIC[1]);
      pellets(b, -0.12, 0.555, 0.068, PLASTIC[2]);
    },
    decor: (b) => {
      // Les luges finies, plantées dans la neige, prêtes pour dimanche.
      for (const [x, z, k, a] of [[0.435, 0.29, 3, 0.05], [0.535, 0.22, 1, 0.4], [0.6, 0.11, 0, 0.75]] as const) b.move(x, 0.135, z, () => b.turn(a, () => b.pitch(1.3, () => b.turn(Math.PI, () => sled(b, PLASTIC[k], 1.08)))));
    },
  };
})();

/** Le cristal que l'on taille est presque blanc : chaque pan prend une autre couleur du jour. */
const CLEAR = ['#ffffff', '#dff3ff', '#ffe4f3', '#e9e0ff', '#fff6d6'] as const;
const [AMETHYST, VIOLET, NIGHT] = ['#c9a9ee', '#9673d0', '#5d4197'];
const RAINBOW = ['#ff8f9c', '#ffbe7d', '#ffec8f', '#9be8a8', '#86ccff', '#c4a2f5'] as const;
/** Un prisme taillé : un pied, un fût, une couronne de facettes ; `n` pans, et la lumière dedans. */
function gem(b: Builder, p: Vec3, dir: Vec3, r: number, h: number, n: number, tints: readonly string[] = CLEAR, spin = 0.3): void {
  const y = unit(dir);
  const x = unit(cross(y, [0.3, 0.1, 1]));
  const rings: readonly Flat[] = [[r * 0.8, -0.03], [r, h * 0.1], [r * 0.92, h * 0.74], [r * 0.5, h * 0.92]];
  facing(b, p, x, cross(x, y), () => {
    const at = (k: number, j: number): Vec3 => { const a = spin + ((k + (j > 2 ? 0.5 : 0)) / n) * TAU; return [Math.sin(a) * rings[j][0], rings[j][1], Math.cos(a) * rings[j][0]]; };
    const facet = (k: number): void => void b.use(tints[k % tints.length], { vary: 0.015, snow: 0.1, glow: k % 3 === 0 ? 2 : 3 });
    for (let k = 0; k < n; k++) {
      for (const j of [0, 1]) { facet(k + j * 2); b.face([at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j + 1)]); }
      facet(k + 1);
      b.face([at(k, 2), at(k + 1, 2), at(k, 3)]);
      facet(k + 2);
      b.face([at(k + 1, 2), at(k + 1, 3), at(k, 3)]);
      facet(k);
      b.face([at(k, 3), at(k + 1, 3), [0, h, 0]]);
    }
  });
}
/** Une moitié de géode, ouverte vers +z : la roche dehors, la tranche polie en bandes, l'améthyste au creux. */
function halved(b: Builder, R: number, D: number, n = 16): void {
  const own = dice(77);
  const chip = Array.from({ length: n }, () => 0.93 + own() * 0.13);
  const at = (k: number, f: number, z: number): Vec3 => { const a = (k / n) * TAU; const r = R * f * lerp(1, chip[k % n], clamp(f, 0, 1) ** 2); return [Math.sin(a) * r, Math.cos(a) * r, z]; };
  // La croûte.
  const rind = [0, 0.55, 1.05, 1.45].map((a, j): Flat => [Math.cos(a) * (j ? 1.02 : 1), -Math.sin(a) * D]);
  const knock = rind.map((_, j) => Array.from({ length: n }, () => (j ? (own() - 0.5) * 0.09 : 0)));
  const crust = (k: number, j: number): Vec3 => at(k, rind[j][0] + knock[j][k % n], rind[j][1] + knock[j][k % n] * 0.4);
  for (let j = 0; j < 3; j++) for (let k = 0; k < n; k++) b.use(CLIFF[(k * 2 + j) % 3], { vary: 0.07, snow: 0.9 }).face([crust(k, j), crust(k + 1, j), crust(k + 1, j + 1), crust(k, j + 1)]);
  b.use(CLIFF[1], { vary: 0.03, snow: 0.3 }).face(Array.from({ length: n }, (_, k) => crust(n - k, 3)).reverse());
  // La tranche, du gris au violet.
  const cut: ReadonlyArray<readonly [number, number, string, 0 | 1]> = [[1, 0.93, '#d9d2c6', 0], [0.93, 0.87, '#fdf8ff', 0], [0.87, 0.835, VIOLET, 1], [0.835, 0.77, '#efe4fb', 0], [0.77, 0.7, AMETHYST, 1]];
  for (const [f0, f1, c, glow] of cut) for (let k = 0; k < n; k++) b.use(c, { vary: 0.012, snow: 0.3, glow }).face([at(k, f1, 0), at(k + 1, f1, 0), at(k + 1, f0, 0), at(k, f0, 0)]);
  // Le creux.
  const hollow = [0, 0.5, 1.0, 1.5].map((a): Flat => [0.7 * Math.cos(a), -Math.sin(a) * D * 0.82]);
  for (let j = 0; j < 3; j++) for (let k = 0; k < n; k++) b.use([VIOLET, mix(VIOLET, NIGHT, 0.5), NIGHT][j], { vary: 0.07, snow: 0, glow: 1 }).face([at(k, hollow[j + 1][0], hollow[j + 1][1]), at(k + 1, hollow[j + 1][0], hollow[j + 1][1]), at(k + 1, hollow[j][0], hollow[j][1]), at(k, hollow[j][0], hollow[j][1])]);
  for (let k = 0; k < 21; k++) {
    const row = k % 3 ? 0 : 1;
    const a = ((k + own() * 0.6) / 21) * TAU;
    const [f, z] = row ? [0.52, -D * 0.52] : [0.69, -D * 0.12];
    const o: Vec3 = [Math.sin(a) * R * f, Math.cos(a) * R * f, z];
    crystal(b, o, [-Math.sin(a), -Math.cos(a), row ? 1.1 : 0.75], 0.03 + own() * 0.012, 0.1 + own() * 0.07, [AMETHYST, VIOLET, '#e4d2fa'][k % 3], k % 4 ? 1 : 3);
  }
}

/** Étoiles : la cristallerie. On a fendu la paroi ; dans la géode, les prismes poussent, on les taille, et le premier rayon dit s'ils sont justes. */
const factory6: Craft = (() => {
  const pz = -0.2;
  const [gy, gz, lean] = [0.71, -0.2, 0.5];
  const [tx, tz] = [0.35, 0.37];
  return {
    seed: 7066,
    base: (b) => {
      perch(b, (a) => 0.71 + 0.012 * Math.sin(a * 3 + 1), [[-0.58, -0.02, 0.05]]);
      crag(b, -0.45, -0.38, 0.24, 0.92, { steps: 4, slim: 0.52, green: 0 });
      crag(b, 0.46, -0.38, 0.24, 0.72, { steps: 3, slim: 0.5, green: 0 });
      crag(b, 0.06, -0.62, 0.19, 0.74, { steps: 3, slim: 0.45, green: 0 });
    },
    walls: (b) => {
      // Un socle de céramique tient la roche ouverte ; la porte est dessous.
      b.move(0, 0, pz, () => {
        ceramic(b);
        b.lathe([[0.44, -0.2], [0.44, 0.05], [0.425, 0.066], [0.365, 0.07], [0.35, 0.12], [0.35, 0.27], [0.372, 0.29], [0.372, 0.31], [0, 0.325]], 28);
        b.use(AQUA, { glow: 1, vary: 0, snow: 0 }).lathe([[0.366, 0.071], [0.358, 0.095]], 28);
        // Le collier du joueur, ouvert au-dessus de la porte.
        const band = drum(() => 0.351, 0.12, 0.28);
        const n = 22;
        for (let k = 2; k < n - 2; k++) {
          const [a, m, c] = [k / n, (k + 0.5) / n, (k + 1) / n];
          b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.2 }).face([over(band, a, 0.45, 0.004), over(band, m, 0.1, 0.004), over(band, c, 0.45, 0.004), over(band, c, 1, 0.004), over(band, a, 1, 0.004)]);
        }
      });
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.04; const r = lerp(0.158, 0.14, v); return [-Math.sin(a) * r, 0.062 + Math.cos(a) * (r + 0.075), lerp(0.235, 0.1, v)]; };
      shell(b, hood, 10, 1, 0.02, () => ceramic(b), () => b.use('#d3e4ea', { vary: 0, snow: 0 }), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }));
      b.move(0, 0.062, 0.148, () => roundDoor(b, 0.108, { frame: '#d3e4ea', sill: CLIFF[2], step: 0.09, leaf: porthole(b, 0.108, GOLD, AQUA, 3) }));
    },
    roof: (b) => {
      b.move(0, gy, gz, () => b.pitch(-lean, () => {
        halved(b, 0.47, 0.4);
        // Sertie comme une pierre : des griffes au bord, à la couleur du joueur.
        for (let k = 0; k < 9; k++) b.roll(((k - 4) / 9) * TAU, () => b.move(0, 0.468, 0, () => {
          ceramic(b);
          b.move(0, 0, -0.045, () => b.box(0.1, 0.05, 0.16, { bevel: 0.012, middle: true }));
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).slab([[-0.046, 0.022], [-0.046, -0.022], [0, -0.075], [0.046, -0.022], [0.046, 0.022]], 0.034);
          b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).move(0, -0.018, 0.02, () => b.ball(0.014, 0.014, 0.01, { detail: 0 }));
        }));
      }));
      // Les grands prismes, encore sur leur roche.
      gem(b, [0.0, 0.5, -0.2], [0.02, 1, 0.1], 0.105, 0.92, 8);
      gem(b, [0.15, 0.5, -0.18], [0.36, 1, 0.22], 0.074, 0.62, 5, CLEAR, 0.9);
      gem(b, [-0.15, 0.5, -0.2], [-0.4, 1, 0.16], 0.07, 0.68, 5, CLEAR, 0.1);
      gem(b, [0.07, 0.42, -0.06], [0.24, 1, 0.5], 0.052, 0.36, 4, CLEAR, 0.4);
      gem(b, [-0.08, 0.42, -0.06], [-0.3, 1, 0.55], 0.048, 0.3, 5, CLEAR, 0.7);
      // L'anneau qui les fait croître, une goutte de lumière à la fois.
      b.move(0.012, 1.13, -0.135, () => b.pitch(0.12, () => {
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.16, -0.008], [0.176, -0.006], [0.176, 0.006], [0.16, 0.008], [0.16, -0.008]], 22);
        for (let k = 0; k < 8; k++) b.turn(((k + 0.5) / 8) * TAU, () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, 0, 0.182, () => b.ball(0.021, 0.021, 0.021, { detail: 0 })); b.use(AQUA, { glow: 2, vary: 0, snow: 0 }).tube([[0, 0, 0.16], [0, -0.012, 0.115]], [0.006, 0.002], 4); });
      }));
    },
    trade: (b) => {
      // La taille : un prisme sur son tour, le bras et son trait de lumière.
      b.move(tx, 0.03, tz, () => {
        ceramic(b);
        b.lathe([[0.105, -0.05], [0.105, 0.045], [0.09, 0.06], [0, 0.062]], 18);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.078, 0.06], [0.078, 0.076], [0.05, 0.08], [0, 0.081]], 14);
        gem(b, [0, 0.1, 0], [0, 1, 0], 0.062, 0.3, 8, CLEAR, 0.2);
      });
      const tip: Vec3 = [0.47, 0.42, 0.29];
      ceramic(b);
      b.move(0.57, 0, 0.12, () => b.lathe([[0.062, -0.1], [0.06, 0.06], [0.036, 0.085], [0, 0.09]], 12));
      b.tube([[0.57, 0.06, 0.12], [0.6, 0.22, 0.13], [0.595, 0.38, 0.17], [0.55, 0.45, 0.22], tip], [0.03, 0.026, 0.022, 0.02, 0.017], 8);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).tube([[0.602, 0.27, 0.142], [0.598, 0.345, 0.16]], 0.029, 8);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).tube([along([0.55, 0.45, 0.22], tip, 0.8), along([0.55, 0.45, 0.22], tip, 1.25)], [0.022, 0.009], 7);
      b.use('#fff0a8', { glow: 2, vary: 0, snow: 0 }).tube([along([0.55, 0.45, 0.22], tip, 1.25), [tx + 0.045, 0.345, tz - 0.02]], 0.0055, 4);
      // Le rayon qui l'éprouve se défait en six couleurs, sur le sol.
      const [ox, oz] = [tx - 0.09, tz + 0.03];
      for (let k = 0; k < 6; k++) {
        const ray = (q: number, d: number): Vec3 => { const a = lerp(-1.5, -0.8, q / 6); return [ox + Math.sin(a) * d, 0.0405, oz + Math.cos(a) * d * 0.9]; };
        b.use(RAINBOW[k], { vary: 0, snow: 0, glow: 1 }).face([ray(k, 0.02), ray(k, 0.36), ray(k + 1, 0.36), ray(k + 1, 0.02)]);
      }
      // Les prismes finis, rangés debout.
      b.move(-0.4, 0.03, 0.34, () => b.turn(-0.75, () => {
        b.use(HONEY, { vary: 0.03, snow: 0.2 }).move(0, 0.045, 0, () => b.box(0.42, 0.028, 0.13, { bevel: 0.008 }));
        for (const x of [-0.16, 0.16]) b.use(CERAMIC, { vary: 0, snow: 0.3 }).move(x, -0.06, 0, () => b.box(0.05, 0.11, 0.1, { bevel: 0.01 }));
        for (const [x, r, h, n, c] of [[-0.15, 0.04, 0.2, 4, ['#ffd9ea', '#ffc2dc', '#fff0f7']], [-0.05, 0.043, 0.25, 8, ['#ffffff', '#e2f4ff', '#f6ecff']], [0.055, 0.042, 0.18, 5, ['#ffeeb0', '#fff8dc', '#ffe08a']], [0.15, 0.039, 0.22, 4, ['#bff0e6', '#e4fbf6', '#a2e4da']]] as const) gem(b, [x, 0.08, 0], [0, 1, 0], r, h, n, c, 0.5);
      }));
    },
    decor: (b) => {
      // L'améthyste affleure aussi dans la falaise.
      for (const [x, y, z, s, q] of [[-0.42, 0.28, -0.13, 1, -0.5], [0.45, 0.28, -0.14, 0.9, 0.5], [-0.38, 0.93, -0.42, 0.75, -0.3]] as const) for (let k = 0; k < 5; k++) crystal(b, [x + Math.cos(k * 2.4) * 0.045 * s * (k ? 1 : 0), y, z + Math.sin(k * 2.4) * 0.045 * s * (k ? 1 : 0)], [q + Math.cos(k * 2.4) * 0.5, 1, 0.5 + Math.sin(k * 2.4) * 0.5], (k ? 0.028 : 0.042) * s, (k ? 0.11 + (k % 3) * 0.03 : 0.22) * s, [AMETHYST, VIOLET, '#e4d2fa'][k % 3], k ? 1 : 3);
      windscreen(b, 0.71, 0.6, 0.03, 0.42, 0.075, true);
      windscreen(b, 0.285, 0.6, 0.03, 0.46, 0.065, true);
      for (let k = 0; k < 2; k++) b.use(k ? '#d3d5d2' : CLIFF[2], { vary: 0.03, snow: 0.8 }).move(0, 0.03, 0.29 + k * 0.055, () => b.box(0.24 - k * 0.03, 0.026 - k * 0.008, 0.05, { bevel: 0.006 }));
    },
  };
})();

export const MOUNTAIN_AGES = landed('mountain', {
  'make:lore@2': lore2,
  'make:lore@3': lore3,
  'make:lore@4': lore4,
  'make:lore@5': lore5,
  'make:lore@6': lore6,
  'make:market@2': market2,
  'make:market@3': market3,
  'make:market@4': market4,
  'make:market@5': market5,
  'make:market@6': market6,
  'make:tower@2': tower2,
  'make:tower@3': tower3,
  'make:tower@4': tower4,
  'make:tower@5': tower5,
  'make:tower@6': tower6,
  'make:barracks@2': barracks2,
  'make:barracks@3': barracks3,
  'make:barracks@4': barracks4,
  'make:barracks@5': barracks5,
  'make:barracks@6': barracks6,
  'make:camp@2': camp2,
  'make:camp@3': camp3,
  'make:camp@4': camp4,
  'make:camp@5': camp5,
  'make:camp@6': camp6,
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
  'make:factory@2': factory2,
  'make:factory@3': factory3,
  'make:factory@4': factory4,
  'make:factory@5': factory5,
  'make:factory@6': factory6,
});
