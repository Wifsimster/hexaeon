import {
  along, antlers, away, basket, bones, cloth, collar, cream, crown, facing, firepit, heap, HEARTH_FIRE, hanging, hoop, jar, knot, ladder, over, pan, pegs, pennon, pile, pole, ring, scaffold, shield, size, spear, TAU, team, upright, WHITE, CREAM, ROPE, BONE, FLINT, HIDE, CLAY,
  type Spot, type Stage,
} from '../buildings.ts';
import { lerp, sub, cross, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Le marais : l'eau est partout et le sol s'enfonce. On vit donc au-dessus : pilotis, planchers, passerelles, et de grands
 * berceaux de roseau posés sur des arches de gerbes liées. Les murs sont d'osier, on circule en pirogue, on brûle la tourbe.
 * Mêmes règles que `buildings.ts` : façade vers +z, pieux jusqu'à y = -0.3, `tint: 1` porte la couleur du joueur.
 */

const REED = { low: '#9c9c58', high: '#d6d190' } as const;
const DRY = '#dccb86';
const WET = '#5d4d3b';
const WET_DARK = '#463a2d';
const DECK = ['#93805f', '#7f6c50', '#a18d69'] as const;
const OSIER = ['#a87c4a', '#c79d63'] as const;
const MUD = '#4b4032';
const PEAT = ['#6b4c36', '#80593d', '#593d2c'] as const;
/** Le niveau de l'eau. */
const LEVEL = 0.021;

// -------------------------------------------------------- l'eau, la vase

/** Une touffe de joncs, une ou deux massettes brunes. */
function rush(b: Builder, x: number, z: number, s = 1, heads = 1): void {
  const r = b.random;
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + r();
    b.use(k % 3 ? '#7f9448' : '#a3ad5c', { vary: 0.1, sway: 0.12, snow: 0.4 }).blade([x + Math.cos(a) * 0.022, -0.03, z + Math.sin(a) * 0.022], [Math.cos(a) * 0.28, 1, Math.sin(a) * 0.28], (0.17 + r() * 0.12) * s, 0.026 * s, [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]);
  }
  for (let k = 0; k < heads; k++) {
    const [dx, dz, h] = [(r() - 0.5) * 0.05, (r() - 0.5) * 0.05, (0.24 + r() * 0.07) * s];
    b.use('#a3ad5c', { sway: 0.12, snow: 0.3 }).tube([[x + dx, 0, z + dz], [x + dx * 1.7, h, z + dz * 1.7]], 0.005, 3);
    b.use('#7c4a2a', { sway: 0.12, snow: 0.4 }).move(x + dx * 1.7, h - 0.02, z + dz * 1.7, () => b.lathe([[0, 0], [0.014, 0.01], [0.014, 0.06], [0, 0.072]], 5));
  }
}
/** Des feuilles de nénuphar, une fleur. */
function pads(b: Builder, x: number, z: number, n = 3, flower = false): void {
  for (let k = 0; k < n; k++) {
    const [a, s] = [k * 2.3 + x * 9, 0.034 + b.random() * 0.014];
    b.use(k % 2 ? '#6f9c4c' : '#87b058', { vary: 0.08, snow: 0.3 }).move(x + Math.cos(a) * 0.05, LEVEL + 0.004 + k * 0.001, z + Math.sin(a) * 0.05, () => b.lathe([[s, 0], [0, 0.004]], 7, { smooth: false }));
  }
  if (flower) for (let k = 0; k < 6; k++) b.use('#ffd9e6', { snow: 0 }).blade([x, LEVEL + 0.01, z], [Math.cos(k * 1.05), 0.9, Math.sin(k * 1.05)], 0.036, 0.02, [0, 1, 0], 1, 0);
}
/** Le sol : une vase en creux et en bosses, une nappe d'eau à hauteur fixe qui en dessine les rives. `dry` relève la terre où il faut. */
function mire(b: Builder, reach: (a: number) => number, dry: (x: number, z: number) => number = () => 0, wild = 3): void {
  const n = 32;
  const steps = [0, 0.2, 0.4, 0.58, 0.73, 0.85, 0.94, 1];
  const at = (k: number, i: number): Vec3 => {
    const a = ((k % n) / n) * TAU;
    const f = steps[i];
    const r = reach(a) * f;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    if (i === steps.length - 1) return [x, -0.03, z];
    const swell = 0.013 * Math.sin(x * 11 + wild) * Math.sin(z * 13 + wild * 2) + 0.009 * Math.sin(x * 23 - z * 19 + wild);
    return [x, Math.max(dry(x, z), i === 6 ? 0.034 + swell * 0.5 : (i === 5 ? 0.017 : 0.011) + swell), z];
  };
  for (let i = 1; i < steps.length; i++) {
    for (let k = 0; k < n; k++) {
      const quad = [at(k, i), at(k + 1, i), at(k + 1, i - 1), at(k, i - 1)];
      const y = (quad[0][1] + quad[1][1] + quad[2][1]) / 3;
      const tone = i === 7 ? mix(MUD, '#6d6f3c', 0.45) : y < LEVEL + 0.004 ? '#3d3429' : y < 0.033 ? MUD : '#65553e';
      b.use(tone, { vary: 0.06, snow: 0.8 }).face(i === 1 ? quad.slice(0, 3) : quad);
    }
  }
  for (let k = 0; k < n; k++) { const [p, q] = [at(k, 7), at(k + 1, 7)]; b.use('#3d3429', { vary: 0.04, snow: 0.4 }).face([[p[0] * 0.985, -0.3, p[2] * 0.985], [q[0] * 0.985, -0.3, q[2] * 0.985], q, p]); }
  // L'eau, plus claire vers les bords.
  const shore = (k: number, f: number): Vec3 => { const a = ((k % n) / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, LEVEL, Math.cos(a) * r]; };
  const deep = (k: number): number => 0.6 + 0.09 * Math.sin((k % n) * 0.589 + wild) + 0.05 * Math.sin((k % n) * 1.178 + wild * 3);
  for (let k = 0; k < n; k++) {
    b.use('#2f4a22', { glow: 1, vary: 0.02, snow: 0 }).face([shore(k, deep(k)), shore(k + 1, deep(k + 1)), [0, LEVEL, 0]]);
    b.use('#5b7d36', { glow: 1, vary: 0.03, snow: 0 }).face([shore(k, 0.935), shore(k + 1, 0.935), shore(k + 1, deep(k + 1)), shore(k, deep(k))]);
  }
  // Quelques rides claires.
  for (let k = 0; k < 9; k++) {
    const [a, l, w] = [k * 0.698 + b.random() * 0.5, 0.05 + b.random() * 0.05, 0.005 + b.random() * 0.003];
    const r = reach(a) * (0.7 + b.random() * 0.16);
    b.use('#c3dcc0', { glow: 1, vary: 0.05, snow: 0 }).move(Math.sin(a) * r, LEVEL + 0.002, Math.cos(a) * r, () => b.turn(a, () => b.face([[-l, 0, 0], [0, 0, w], [l, 0, 0], [0, 0, -w]])));
  }
}
/** Une bosse de terre sèche de rayon `r` autour d'un point, haute de `h`. */
const hump = (x0: number, z0: number, r: number, h = 0.031) => (x: number, z: number): number => { const d = Math.hypot(x - x0, z - z0) / r; return d < 0.62 ? h : h * Math.max(0, 1 - (d - 0.62) / 0.5); };

// ------------------------------------------------------ bois et planchers

/** Des pilotis, une ceinture d'algues au ras de l'eau. */
function stilts(b: Builder, at: ReadonlyArray<readonly [number, number]>, top: number, r = 0.028): void {
  at.forEach(([x, z], k) => {
    pole(b, [x, -0.3, z], [x + (b.random() - 0.5) * 0.02, top, z + (b.random() - 0.5) * 0.02], r, k % 2 ? WET : WET_DARK, { around: 6, bend: 0.3 });
    b.use('#5f6b3c', { vary: 0.1, snow: 0 }).move(x, 0, z, () => b.lathe([[r * 1.2, 0], [r * 1.12, 0.055 + b.random() * 0.03]], 6));
  });
}
/** Des planches fendues, couchées le long de x de `z0` à `z1` ; `span` donne le début et la fin de chacune. */
function floor(b: Builder, y: number, z0: number, z1: number, span: (z: number) => readonly [number, number], step = 0.075): void {
  const n = Math.max(1, Math.round((z1 - z0) / step));
  const w = (z1 - z0) / n;
  for (let k = 0; k < n; k++) {
    const z = z0 + (k + 0.5) * w;
    const [x0, x1] = span(z);
    const l = x1 - x0 + (b.random() - 0.5) * 0.035;
    b.use(DECK[(k * 2) % 3], { vary: 0.09, snow: 0.9 }).move((x0 + x1) / 2 + (b.random() - 0.5) * 0.02, y - 0.03 + b.random() * 0.007, z, () => b.turn((b.random() - 0.5) * 0.03, () => b.box(l, 0.03, w * 0.88, { bevel: 0 })));
  }
}
/** Une passerelle : deux longerons, des planches en travers, et une corde sur des piquets si `rail`. */
function gangway(b: Builder, from: Vec3, to: Vec3, w: number, rail = 0): void {
  const dir = unit(sub(to, from));
  const across = unit(cross([0, 1, 0], dir));
  const far = size(sub(to, from));
  const at = (f: number, s: number, y = 0): Vec3 => { const p = along(from, to, f); return [p[0] + across[0] * s, p[1] + y, p[2] + across[2] * s]; };
  for (const s of [-1, 1]) pole(b, at(-0.02, s * w * 0.36, -0.03), at(1.02, s * w * 0.36, -0.03), 0.016, WET, { around: 5, both: true, bend: 0.2 });
  const n = Math.round(far / 0.062);
  for (let k = 0; k < n; k++) facing(b, at((k + 0.5) / n, 0, -0.012), across, dir, () => b.use(DECK[(k * 2) % 3], { vary: 0.1, snow: 0.9 }).turn((b.random() - 0.5) * 0.09, () => b.box(w * (0.96 + b.random() * 0.1), 0.02, (far / n) * 0.8, { bevel: 0 })));
  if (rail) for (const s of [-1, 1]) {
    const tops = [0.05, 0.5, 0.95].map((f): Vec3 => { const p = at(f, s * w * 0.56); pole(b, [p[0], -0.25, p[2]], [p[0], p[1] + rail, p[2]], 0.014, WET, { around: 5 }); return [p[0], p[1] + rail - 0.02, p[2]]; });
    line(b, tops[0], tops[1], 0.02);
    line(b, tops[1], tops[2], 0.02);
  }
}
/** Une corde qui pend un peu entre deux points. */
const line = (b: Builder, p: Vec3, q: Vec3, sag = 0.03, r = 0.007): void => { const m = along(p, q, 0.5); b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube([p, [m[0], m[1] - sag, m[2]], q], r, 4); };

// ------------------------------------------------------- roseau et osier

/** Une gerbe de roseaux serrée qui suit un chemin tracé dans un plan ; `axis` est perpendiculaire à ce plan. Chaque face est une poignée de tiges. */
function bundle(b: Builder, path: readonly Vec3[], r: number | readonly number[], axis: Vec3, n = 6, color: string = DRY, caps = true): void {
  const rows = path.map((p, k): Vec3[] => {
    const up = unit(cross(unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)])), axis));
    const q = typeof r === 'number' ? r : r[k];
    return Array.from({ length: n }, (_, s) => { const [c, d] = [Math.cos((s / n) * TAU) * q, Math.sin((s / n) * TAU) * q]; return [p[0] + axis[0] * c + up[0] * d, p[1] + axis[1] * c + up[1] * d, p[2] + axis[2] * c + up[2] * d] as Vec3; });
  });
  b.use(color, { vary: 0.1, snow: 0.7 });
  for (let k = 1; k < rows.length; k++) for (let s = 0; s < n; s++) b.face([rows[k - 1][s], rows[k - 1][(s + 1) % n], rows[k][(s + 1) % n], rows[k][s]]);
  if (caps) { b.use(mix(color, '#fff3c4', 0.45), { snow: 0.5 }).face([...rows[0]].reverse()); b.face(rows[rows.length - 1]); }
}
/** Un lien de corde autour d'une gerbe, en `p`, le long de `dir`. */
const tie = (b: Builder, p: Vec3, dir: Vec3, r: number, axis: Vec3, n = 6): void => { const d = unit(dir); bundle(b, [-0.012, 0.012].map((q): Vec3 => [p[0] + d[0] * q, p[1] + d[1] * q, p[2] + d[2] * q]), r, axis, n, '#8a6236', false); };

/** Des bottes de roseau rang sur rang, en quinconce : trois poignées de tiges par botte, coupées inégales au pied. */
function thatch(b: Builder, roof: Spot, o: { rows: number; width?: number; thick?: number; low?: string; high?: string; from?: number; to?: number; u0?: number; u1?: number }): void {
  const { rows, width = 0.1, thick = 0.032, low = REED.low, high = REED.high, from = 0, to = 1, u0 = 0, u1 = 1 } = o;
  const r = b.random;
  const step = (to - from) / rows;
  const wide = (v: number): number => { let l = 0; for (let i = 0; i < 12; i++) l += size(sub(roof(lerp(u0, u1, (i + 1) / 12), v), roof(lerp(u0, u1, i / 12), v))); return l; };
  // Dessous, une peau sombre qui ne laisse rien passer.
  const cols = u1 - u0 > 0.999 && size(sub(roof(u0, 0), roof(u1, 0))) < 0.01 ? 10 : 4;
  for (let i = 0; i < cols; i++) for (let k = 0; k < 4; k++) {
    const [a, c, d, e] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols), lerp(from, to, k / 4), lerp(from, to, (k + 1) / 4)];
    const quad = [roof(a, d), roof(c, d), roof(c, e), roof(a, e)];
    b.use('#57502f', { vary: 0, snow: 0 }).face(quad);
    b.use('#6b5f3a', { vary: 0.03, snow: 0 }).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse());
  }
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to + 0.02, v + step * 1.45);
    const n = Math.max(2, Math.round(wide(v + step * 0.3) / width));
    for (let i = 0; i < n + (k % 2); i++) {
      const [a, c] = [Math.max(0, (i - (k % 2) * 0.5) / n), Math.min(1, (i + 1 - (k % 2) * 0.5) / n)].map((f) => lerp(u0, u1, f));
      const t = thick * (0.8 + r() * 0.4);
      const tone = mix(low, high, Math.min(1, (0.2 + v * 0.7) * (0.7 + r() * 0.6)));
      const at = (q: number, w: number, lift: number): Vec3 => over(roof, lerp(a, c, 0.02 + q * 0.96), w, lift);
      const foot = [1.35, 1.9, 1.8, 1.25].map((g, q) => at(q / 3, v - (r() - 0.25) * step * 0.22, t * g));
      const head = [0.3, 0.55, 0.55, 0.3].map((g, q) => at(q / 3, top, t * g));
      const [bl, br] = [at(0, v, 0), at(1, v, 0)];
      b.use(tone, { vary: 0.075, snow: 1 });
      for (let q = 0; q < 3; q++) b.face([foot[q], foot[q + 1], head[q + 1], head[q]]);
      b.use(mix(tone, '#5f5228', 0.45), { vary: 0.05, snow: 0.3 }).face([bl, br, foot[3], foot[2], foot[1], foot[0]]).face([head[0], bl, foot[0]]).face([head[3], foot[3], br]);
      if (k === 0 && i % 2 === 0) { const p = at(0.5, v + 0.02, t); const f = unit(sub(foot[1], head[1])); b.use(mix(low, high, r()), { vary: 0.1, snow: 0.5 }).blade(p, [f[0] + (r() - 0.5) * 0.3, f[1] - 0.3, f[2] + (r() - 0.5) * 0.3], 0.09, 0.026, unit(sub(foot[1], bl)), 1, 0); }
    }
  }
}
/** Un berceau de roseau, la faîtière le long de z. Les deux bouts se relèvent (`sweep`) et le faîte avance (`over`). */
interface Hull { half: number; long: number; low: number; high: number; sweep?: number; over?: number; round?: number }
/** Le flanc droit (`s` = 1) ou gauche (-1) d'un berceau, comme une pente ordinaire. */
const flank = (h: Hull, s: number): Spot => (u, v) => {
  const { sweep = 0.1, over: reach = 0.08, round = 0.9 } = h;
  const t = s > 0 ? 1 - 2 * u : 2 * u - 1;
  const a = Math.min(v, 1.05) * Math.PI * 0.5;
  const c = Math.cos(a);
  return [s * h.half * Math.sign(c) * Math.abs(c) ** round, h.low + (h.high - h.low) * Math.sin(a) + sweep * t * t * Math.max(0, v) ** 1.5, t * (h.long + reach * v * v)];
};
/** Le point d'un berceau en `t` (-1 derrière, 1 devant), `v` du bord au faîte, sur le flanc `s`. */
const onHull = (h: Hull, s: number, t: number, v: number, lift: number): Vec3 => over(flank(h, s), s > 0 ? (1 - t) / 2 : (t + 1) / 2, v, lift);
/** L'arche de gerbes liées qui porte le berceau, ou qui le serre par-dessus. */
function arch(b: Builder, h: Hull, t: number, lift: number, r: number, foot: number, color: string = DRY, ties = true): void {
  const vs = [0.02, 0.2, 0.4, 0.6, 0.8];
  const top = onHull(h, 1, t, 0.98, lift);
  const path: Vec3[] = [...vs.map((v) => onHull(h, 1, t, v, lift)), [0, top[1], top[2]], ...[...vs].reverse().map((v) => onHull(h, -1, t, v, lift))];
  path.unshift([path[0][0], foot, path[0][2]]);
  path.push([path[path.length - 1][0], foot, path[path.length - 1][2]]);
  bundle(b, path, path.map((_, k) => r * (1.15 - 0.3 * Math.sin((k / (path.length - 1)) * Math.PI))), [0, 0, 1], 5, color, false);
  if (ties) for (const k of [2, 4, 8, 10]) tie(b, path[k], sub(path[k + 1], path[k - 1]), r * 1.25, [0, 0, 1], 5);
}
/** Le boudin de roseau du faîte, lié de place en place, les deux bouts dressés comme des proues. */
function keel(b: Builder, h: Hull, r: number, horn = 0.12): void {
  const top = (t: number): Vec3 => { const p = flank(h, 1)((1 - t) / 2, 1); return [0, p[1] + 0.055, p[2]]; };
  const path: Vec3[] = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map(top);
  for (const s of [-1, 1]) { const e = top(s); const tips: Vec3[] = [[0, e[1] + horn * 0.35, e[2] + s * horn * 0.6], [0, e[1] + horn, e[2] + s * horn * 0.85]]; if (s < 0) path.unshift(...tips.reverse()); else path.push(...tips); }
  bundle(b, path, path.map((_, k) => (k === 0 || k === path.length - 1 ? r * 0.35 : k === 1 || k === path.length - 2 ? r * 0.8 : r)), [1, 0, 0], 7, '#e3cf85');
  for (let k = 2; k < path.length - 2; k++) tie(b, path[k], sub(path[k + 1], path[k - 1]), r * 1.14, [1, 0, 0], 7);
}
/** Le roseau d'un berceau, ses nervures et son boudin de faîte. */
function reeded(b: Builder, h: Hull, o: { rows?: number; ribs?: readonly number[]; foot?: number; keel?: number; horn?: number; width?: number } = {}): void {
  const { rows = 5, ribs = [-0.94, 0, 0.94], foot = h.low - 0.05, keel: roll = 0.045, horn = 0.12, width = 0.095 } = o;
  for (const s of [-1, 1]) thatch(b, flank(h, s), { rows, width });
  for (const t of ribs) arch(b, h, t, 0.062, 0.026, foot);
  keel(b, h, roll, horn);
}
/** Une natte teinte jetée d'un flanc à l'autre, entre `t0` et `t1`. */
function mat(b: Builder, h: Hull, t0: number, t1: number, v0 = 0.1, lift = 0.088): void {
  for (const s of [-1, 1]) {
    const lay: Spot = (u, v) => onHull(h, s, s > 0 ? lerp(t1, t0, u) : lerp(t0, t1, u), v0 + v * (1 - v0), lift);
    cloth(b, lay, 1, 7, (_, j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)));
  }
}
/** Le fond d'un berceau, à la distance `z` du milieu (vers +z, ou vers -z si négatif). */
const gable = (h: Hull, z: number): Spot => (u, v) => {
  const [t, s] = [Math.abs(z) / (h.long + (h.over ?? 0.08) * v * v), Math.sign(z)];
  const p = flank(h, 1)((1 - t) / 2, v);
  return [s * (2 * u - 1) * p[0] * 0.98, p[1] - 0.012, z];
};
/** Un mur de gerbes dressées qui ferme un berceau en `z`, deux lisses en travers. */
function reedwall(b: Builder, h: Hull, z: number, foot: number, n: number): void {
  const [s, web] = [Math.sign(z), gable(h, z)];
  const head = (x: number): number => { const v = (2 / Math.PI) * Math.acos(Math.min(1, (Math.abs(x) / (h.half * 0.98)) ** (1 / (h.round ?? 0.9)))); return web(1, v)[1]; };
  for (let k = 0; k < n; k++) {
    const [x, w] = [((k + 0.5) / n - 0.5) * h.half * 1.94, (h.half * 0.97) / n];
    const top = Math.max(foot + 0.05, head(x));
    const [p, q] = [head(x - w), head(x + w)];
    b.use(k % 2 ? '#c2ab62' : '#d8c67f', { vary: 0.07, snow: 0.3 });
    const at = (dx: number, y: number, out: number): Vec3 => [x + dx * w * s, y, z + out * s];
    const [l, m] = s > 0 ? [p, q] : [q, p];
    b.face([at(-1, foot, 0), at(-0.4, foot, 0.022), at(-0.4, lerp(l, top, 0.6), 0.022), at(-1, l, 0)]);
    b.face([at(-0.4, foot, 0.022), at(0.4, foot, 0.022), at(0.4, lerp(top, m, 0.4), 0.022), at(-0.4, lerp(l, top, 0.6), 0.022)]);
    b.face([at(0.4, foot, 0.022), at(1, foot, 0), at(1, m, 0), at(0.4, lerp(top, m, 0.4), 0.022)]);
  }
  for (const v of [0.3, 0.62]) { const p = web(1, v); bundle(b, [[-Math.abs(p[0]) * 0.97, p[1], z + s * 0.032], [Math.abs(p[0]) * 0.97, p[1], z + s * 0.032]], 0.014, [0, 1, 0], 5, '#8a6236', false); }
}
/** De l'osier tressé sur une surface : chaque brin passe devant un montant, puis derrière le suivant. */
function weave(b: Builder, wall: Spot, nu: number, nv: number, o: { v0?: number; v1?: number; u0?: number; u1?: number; colors?: readonly string[]; bulge?: number; snow?: number; paint?: (i: number, j: number) => boolean } = {}): void {
  const { v0 = 0, v1 = 1, u0 = 0, u1 = 1, colors = OSIER, bulge = 0.013, snow = 0.25, paint } = o;
  const p = (i: number, j: number, lift: number): Vec3 => over(wall, lerp(u0, u1, i / nu), lerp(v0, v1, j / nv), lift);
  const cut = Math.min(nu, 12);
  for (let i = 0; i < cut; i++) for (let j = 0; j < 3; j++) {
    const [a, c, d, e] = [(i / cut) * nu, ((i + 1) / cut) * nu, (j / 3) * nv, ((j + 1) / 3) * nv];
    b.use('#4d3a26', { vary: 0, snow: 0 }).face([p(a, d, -0.012), p(c, d, -0.012), p(c, e, -0.012), p(a, e, -0.012)]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const out = (i + j) % 2 ? bulge : -bulge * 0.3;
    if (!paint?.(i, j)) b.use(colors[(i + j) % 2], { vary: 0.07, snow });
    b.face([p(i, j, 0), p(i + 0.5, j, out), p(i + 0.5, j + 0.9, out), p(i, j + 0.9, 0)]);
    b.face([p(i + 0.5, j, out), p(i + 1, j, 0), p(i + 1, j + 0.9, 0), p(i + 0.5, j + 0.9, out)]);
  }
}
/** Une colonne de roseaux liés, son panache au sommet. */
function mast(b: Builder, x: number, z: number, foot: number, top: number, r = 0.036): void {
  bundle(b, [[x, foot, z], [x, lerp(foot, top, 0.5), z], [x, top - 0.05, z], [x, top, z]], [r * 1.15, r, r * 0.7, r * 1.05], [0, 0, 1], 7);
  for (const f of [0.18, 0.45, 0.72]) tie(b, [x, lerp(foot, top, f), z], [0, 1, 0], r * 1.2, [0, 0, 1], 7);
  tie(b, [x, top - 0.05, z], [0, 1, 0], r * 0.85, [0, 0, 1], 7);
  for (let k = 0; k < 8; k++) b.use(k % 2 ? '#e9d998' : REED.high, { vary: 0.1, sway: 0.015, snow: 0.6 }).blade([x, top - 0.02, z], [Math.cos(k * 0.79) * 0.6, 1, Math.sin(k * 0.79) * 0.6], 0.13, 0.036, [Math.cos(k * 0.79), 0.8, Math.sin(k * 0.79)]);
}
/** Une gerbe de roseau coupé, debout ou couchée le long de z. */
function sheaf(b: Builder, x: number, y: number, z: number, s = 1, yaw = 0, lying = true): void {
  b.move(x, y + (lying ? 0.045 * s : 0), z, () => b.turn(yaw, () => b.pitch(lying ? Math.PI / 2 : 0, () => b.size(s, s, s, () => {
    bundle(b, [[0, lying ? -0.17 : 0, 0], [0, lying ? 0 : 0.17, 0], [0, lying ? 0.17 : 0.34, 0]], [0.05, 0.036, 0.055], [0, 0, 1], 7, b.random() < 0.5 ? DRY : REED.high);
    tie(b, [0, lying ? 0 : 0.17, 0], [0, 1, 0], 0.044, [0, 0, 1], 7);
  }))));
}

// ------------------------------------------------------- pirogues, filets

const sheet = (b: Builder, grid: readonly (readonly Vec3[])[], flip = false): void => {
  for (let i = 1; i < grid.length; i++) for (let j = 1; j < grid[i].length; j++) { const quad = [grid[i - 1][j - 1], grid[i][j - 1], grid[i][j], grid[i - 1][j]]; b.face(flip ? quad.reverse() : quad); }
};
/** Une pirogue creusée dans un tronc, la proue vers +x, le fond en y = 0. `solid` : la part du tronc, vers +x, qui reste à creuser. */
function canoe(b: Builder, long: number, wide: number, high: number, o: { out?: string; inside?: string; rim?: string; solid?: number; band?: boolean } = {}): void {
  const { out = '#6f5334', inside = '#9a7648', rim = '#a9855a', solid = 0, band = false } = o;
  const n = 10;
  const spot = (f: number, q: number, k: number, lift: number): Vec3 => {
    const e = 2 * f - 1;
    const w = wide * 0.5 * Math.sin(Math.PI * (0.05 + 0.9 * f)) ** 0.6 * k;
    const [bottom, top] = [Math.abs(e) ** 5 * high * 0.55 + lift, high * (1 + 0.55 * e ** 4)];
    const a = (q * Math.PI) / 2;
    return [(f - 0.5) * long * (1 - lift * 0.8), lerp(bottom, top, 1 - Math.cos(a) ** 0.75), Math.sin(a) * w];
  };
  const qs = [-1, -0.62, -0.25, 0.25, 0.62, 1];
  const hull = Array.from({ length: n + 1 }, (_, i) => qs.map((q) => spot(i / n, q, 1, 0)));
  const well = Array.from({ length: n + 1 }, (_, i) => qs.map((q) => spot(i / n, q, 0.78, i / n > 1 - solid ? high * 0.86 : high * 0.2)));
  b.use(out, { vary: 0.07, snow: 0.2 });
  sheet(b, hull);
  b.face(hull[0]).face([...hull[n]].reverse());
  if (band) for (const j of [0, 4]) for (let i = 1; i <= n; i++) if (i % 2) { const g = [hull[i - 1][j], hull[i][j], hull[i][j + 1], hull[i - 1][j + 1]].map(([x, y, z]): Vec3 => [x, y, z + (j ? 0.004 : -0.004)]); b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }).face(g); }
  b.use(inside, { vary: 0.07, snow: 0.6 });
  sheet(b, well, true);
  b.use(rim, { vary: 0.05, snow: 0.7 });
  sheet(b, [hull.map((r) => r[0]), well.map((r) => r[0])]);
  sheet(b, [hull.map((r) => r[5]), well.map((r) => r[5])], true);
  b.face([hull[0][0], well[0][0], well[0][5], hull[0][5]].reverse()).face([hull[n][0], well[n][0], well[n][5], hull[n][5]]);
}
/** Un filet : des brins plats en losanges sur une surface. */
function net(b: Builder, web: Spot, nu: number, nv: number, color = '#c9b98d', w = 0.006): void {
  const strand = (p: Vec3, q: Vec3): void => {
    const s = unit(cross(sub(q, p), [0.3, 0.2, 1]));
    const quad: Vec3[] = [[p[0] - s[0] * w, p[1] - s[1] * w, p[2] - s[2] * w], [q[0] - s[0] * w, q[1] - s[1] * w, q[2] - s[2] * w], [q[0] + s[0] * w, q[1] + s[1] * w, q[2] + s[2] * w], [p[0] + s[0] * w, p[1] + s[1] * w, p[2] + s[2] * w]];
    b.use(color, { vary: 0.05, snow: 0.2, sway: 0.01 }).face(quad).face([...quad].reverse());
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const at = (x: number, y: number): Vec3 => web(x / nu, y / nv);
    if ((i + j) % 2) strand(at(i, j), at(i + 1, j + 1)); else strand(at(i + 1, j), at(i, j + 1));
  }
}
/** Une pagaie, la pelle en `to`. */
function paddle(b: Builder, from: Vec3, to: Vec3): void {
  pole(b, from, to, 0.009, '#b98f58', { around: 5, tip: 'none' });
  upright(b, to, along(from, to, 2), () => b.use('#c79a66', { vary: 0.05, snow: 0.3 }).slab([[-0.01, -0.02], [0.01, -0.02], [0.03, 0.03], [0.026, 0.09], [0, 0.11], [-0.026, 0.09], [-0.03, 0.03]], 0.012));
}

// ------------------------------------------------------------- foyer

/** Le totem du marais : un brochet dressé, et sur son nez un héron. Face à +z. */
function heron(b: Builder): void {
  // Le brochet, la queue dans l'eau, la gueule vers le ciel.
  b.use('#75824a', { vary: 0.03, snow: 0.3 }).lathe([[0.05, -0.3], [0.055, 0.02], [0.082, 0.16], [0.088, 0.32], [0.074, 0.45], [0.062, 0.5]], 9);
  b.use('#e6dfae', { vary: 0.03, snow: 0.2 }).move(0, 0, 0.022, () => b.lathe([[0.045, 0.05], [0.072, 0.17], [0.077, 0.32], [0.062, 0.43], [0, 0.47]], 8));
  for (let k = 0; k < 8; k++) { const a = 0.9 + (k % 4) * 1.15; const y = 0.13 + Math.floor(k / 4) * 0.1 + (k % 2) * 0.04; b.use('#c8cc7c', { vary: 0.06, snow: 0 }).move(Math.sin(a) * 0.082, y, Math.cos(a) * 0.082, () => b.ball(0.017, 0.013, 0.017, { detail: 0 })); }
  for (const s of [-1, 1]) {
    b.use('#b5713e', { vary: 0.05, snow: 0.3 }).move(s * 0.085, 0.24, 0.01, () => b.roll(s * 0.5, () => b.slab([[-0.01, 0.05], [s * 0.075, -0.01], [s * 0.06, -0.06], [-0.01, -0.03]].sort((p, q) => Math.atan2(p[1], p[0] - s * 0.02) - Math.atan2(q[1], q[0] - s * 0.02)) as Array<[number, number]>, 0.014)));
    // Les deux mâchoires, des dents entre elles.
    b.use('#75824a', { vary: 0.03, snow: 0.3 }).tube([[0, 0.47, s * 0.028], [0, 0.56, s * 0.05], [0, 0.66, s * 0.062]], [0.055, 0.042, 0.016], 7);
    b.use(BONE, { snow: 0 });
    for (let k = 0; k < 3; k++) b.blade([(k - 1) * 0.026, 0.56 + (k === 1 ? 0.04 : 0), s * 0.03], [0, 0.35, -s], 0.034, 0.016, [1, 0.2, 0]);
    b.use(BONE, { snow: 0 }).move(s * 0.055, 0.5, 0.045, () => b.ball(0.021, 0.023, 0.017, { detail: 0 }));
    b.use('#2a1c16', { snow: 0 }).move(s * 0.061, 0.502, 0.057, () => b.ball(0.009, 0.011, 0.008, { detail: 0 }));
  }
  b.use(WHITE, { tint: 1, vary: 0.02 }).move(0, 0.055, 0, () => b.lathe([[0.066, 0], [0.082, 0.008], [0.09, 0.05], [0.078, 0.058]], 9));
  // Le héron, perché sur une perche tenue dans la gueule.
  pole(b, [0, 0.45, 0], [0, 0.7, 0], 0.018, WET_DARK, { around: 5 });
  for (const s of [-1, 1]) b.use('#d9a441', { snow: 0 }).tube([[s * 0.02, 0.7, 0.005], [s * 0.022, 0.79, -0.01], [s * 0.018, 0.86, 0]], 0.0075, 4);
  b.move(0, 0.91, -0.02, () => b.pitch(0.5, () => { b.use('#dfe5e6', { vary: 0.02, snow: 0.5 }).ball(0.062, 0.065, 0.115); }));
  b.use('#eef1ee', { vary: 0.02, snow: 0.4 }).tube([[0, 0.93, 0.06], [0, 0.985, 0.105], [0, 1.05, 0.085], [0, 1.11, 0.07]], [0.036, 0.026, 0.021, 0.024], 6);
  b.move(0, 1.13, 0.085, () => b.ball(0.034, 0.032, 0.046));
  b.use('#eeb03c', { snow: 0.1 }).tube([[0, 1.13, 0.115], [0, 1.105, 0.25]], [0.017, 0.003], 5);
  for (const s of [-1, 1]) {
    b.use('#2a1c16', { snow: 0 }).move(s * 0.03, 1.138, 0.1, () => b.ball(0.008, 0.009, 0.008, { detail: 0 }));
    // Les ailes ouvertes, aux couleurs du joueur.
    for (let k = 0; k < 5; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.03, snow: 0.6 }).move(s * (0.075 + k * 0.038), 0.945 + k * 0.02, -0.03 - k * 0.012, () => b.roll(s * (0.2 + k * 0.13), () => b.slab([[-0.027, 0.045], [-0.025, -0.1 - k * 0.008], [0, -0.135 - k * 0.008], [0.025, -0.1 - k * 0.008], [0.027, 0.045]], 0.015)));
    b.use('#8b98a5', { vary: 0.03, snow: 0.5 }).tube([[s * 0.04, 0.94, -0.02], [s * 0.13, 1.0, -0.035], [s * 0.26, 1.03, -0.07]], [0.028, 0.024, 0.011], 6);
    b.use('#39434d', { snow: 0.2, sway: 0.02 }).blade([s * 0.012, 1.15, 0.05], [s * 0.2, 0.15, -1], 0.13, 0.026, [0, 1, 0.2]);
  }
}

const hearth = (stage: Stage): MeshData => {
  const b = new Builder(2201);
  const deck = 0.2;
  const [cx, cz, yaw] = [-0.075, -0.15, -0.08];
  const isle = ring(cx, cz, 0.465, 0.45);
  const h: Hull = { half: 0.415, long: 0.3, low: 0.29, high: 1.08, sweep: 0.2, over: 0.15 };
  const house = (draw: () => void): void => void b.move(cx, 0, cz, () => b.turn(yaw, draw));
  mire(b, (a) => 0.71 + 0.02 * Math.sin(a * 3 + 1), hump(HEARTH_FIRE[0], HEARTH_FIRE[2], 0.27));
  // L'île : des rondins fichés côte à côte, comblés de terre et de planches.
  const crib = (n: number, tall: (k: number) => number): void => {
    for (let k = 0; k < n; k++) {
      const [x, z] = isle(k / n);
      const y = tall(k);
      b.use(k % 3 ? '#7a6044' : '#65503a', { vary: 0.1, snow: 0.6 }).move(x, -0.3, z, () => b.lathe([[0.052, 0], [0.049, y + 0.3]], 6));
      b.use('#c2a070', { vary: 0.06, snow: 0.7 }).move(x, y, z, () => b.lathe([[0.049, 0], [0, 0.012]], 6));
    }
  };
  const inner = (z: number): readonly [number, number] => { const w = Math.sqrt(Math.max(0.01, 1 - ((z - cz) / 0.45) ** 2)) * 0.45; return [cx - w, cx + w]; };
  if (stage === 0) {
    crib(38, (k) => (k < 9 || k > 24 ? 0.13 + b.random() * 0.12 : 0.05 + b.random() * 0.04));
    pegs(b, ring(0, 0, 0.63), 12, 0.12);
    pile(b, -0.12, -0.05, 0.3, 9, 1.15);
    for (const [x, z, a] of [[0.12, -0.3, 1.2], [-0.02, -0.38, 1.5], [0.2, -0.2, 0.9]]) sheaf(b, x, 0.03, z, 1.05, a);
    b.move(-0.35, 0.0, 0.42, () => b.turn(-0.69, () => canoe(b, 0.44, 0.14, 0.07)));
    return b.build();
  }
  crib(33, () => deck - 0.02 + b.random() * 0.03);
  floor(b, deck, cz - 0.42, cz + 0.42, inner, 0.085);
  gangway(b, [-0.1, deck + 0.01, 0.27], [-0.13, 0.03, 0.7], 0.19, stage === 2 ? 0.13 : 0);
  if (stage === 1) {
    house(() => {
      for (const t of [-0.94, -0.48, 0, 0.48, 0.94]) arch(b, h, t, 0, 0.026, deck - 0.02, t ? DRY : '#cbb877', t !== 0);
      for (const s of [-1, 1]) for (const v of [0.22, 0.45, 0.7]) b.use('#b98f58', { vary: 0.06 }).tube([-0.98, -0.4, 0.4, 0.98].map((t) => onHull(h, s, t, v, 0.02)), 0.013, 4);
      thatch(b, flank(h, 1), { rows: 2, from: 0, to: 0.42, u0: 0.35, u1: 0.98, width: 0.1 });
      thatch(b, flank(h, -1), { rows: 2, from: 0, to: 0.42, u0: 0.02, u1: 0.4, width: 0.1 });
      pennon(b, [0, 1.1, 0], 0.34, 0.012, 0.22);
    });
    scaffold(b, 0.42, -0.06, 1.4, 0.34, 0.5);
    ladder(b, [-0.02, deck, 0.24], [-0.05, 1.02, -0.05]);
    for (const [x, z, a] of [[0.38, 0.32, 2.4], [0.46, 0.38, 2.4]]) sheaf(b, x, 0.03, z, 1, a);
    b.move(-0.45, 0, 0.36, () => b.size(1, 0.8, 1, () => { b.use('#8a6446').lathe([[0.06, -0.37], [0.085, 0.16], [0.074, 0.45]], 8); b.use('#e2bd8a').move(0, 0.45, 0, () => b.lathe([[0.074, 0], [0, 0.004]], 8)); }));
    return b.build();
  }
  // La passerelle qui ceint l'île, sur ses pieux, et sa corde.
  const [u0, u1, n] = [0.235, 0.94, 30];
  for (let k = 0; k < n; k++) {
    const u = lerp(u0, u1, (k + 0.5) / n);
    const [x, z] = ring(0, 0, 0.635)(u);
    b.use(DECK[(k * 2) % 3], { vary: 0.1, snow: 0.9 }).move(x, 0.125 + b.random() * 0.006, z, () => b.turn(u * TAU + (b.random() - 0.5) * 0.1, () => b.box(0.062, 0.022, 0.138 + b.random() * 0.02, { bevel: 0 })));
  }
  b.use(WET, { vary: 0.03 }).tube(Array.from({ length: 19 }, (_, k): Vec3 => { const [x, z] = ring(0, 0, 0.672)(lerp(u0, u1, k / 18)); return [x, 0.108, z]; }), 0.014, 4);
  const tops = Array.from({ length: 10 }, (_, k): Vec3 => { const [x, z] = ring(0, 0, 0.692)(lerp(u0 + 0.004, u1 - 0.004, k / 9)); pole(b, [x, -0.3, z], [x, 0.25 + b.random() * 0.03, z], 0.016, k % 2 ? WET : WET_DARK, { around: 5 }); return [x, 0.235, z]; });
  for (let k = 1; k < tops.length; k++) line(b, tops[k - 1], tops[k]);
  house(() => {
    reeded(b, h, { rows: 5, ribs: [-0.94, -0.36, 0.36, 0.94], foot: deck - 0.02, keel: 0.055, horn: 0.14 });
    mat(b, h, -0.26, 0.26, 0.14);
    for (const s of [-1, 1]) mat(b, h, s * 0.62 - 0.1, s * 0.62 + 0.1, 0.55);
    // La façade de gerbes, ses claires-voies, le porche et ses deux grandes colonnes liées.
    reedwall(b, h, 0.27, deck - 0.02, 11);
    reedwall(b, h, -0.27, deck - 0.02, 9);
    for (const [x, y, w, t] of [[0, 0.8, 0.085, 0.13], [-0.17, 0.72, 0.055, 0.1], [0.17, 0.72, 0.055, 0.1]]) b.move(x, y, 0.3, () => {
      b.use('#2c2018', { snow: 0, vary: 0 }).slab([[-w, -t], [w, -t], [w, t * 0.6], [0, t], [-w, t * 0.6]], 0.014);
      for (const s of [-1, 1]) for (const q of [-0.5, 0.35]) b.use(DRY, { vary: 0.06, snow: 0.2 }).move(0, q * t, 0.012, () => b.roll(s * 0.75, () => b.box(w * 2.1, 0.014, 0.01, { bevel: 0, middle: true })));
    });
    b.move(0, deck, 0.285, () => {
      b.use('#2c2018', { snow: 0, vary: 0 }).slab([[-0.115, 0], [0.115, 0], [0.115, 0.22], [0.06, 0.32], [-0.06, 0.32], [-0.115, 0.22]], 0.04);
      cloth(b, (u, v) => [-0.11 + u * 0.1 * (1.1 + v * 0.9), 0.02 + v * 0.28, 0.035 + Math.sin(u * 6) * 0.01 + (1 - v) * 0.02], 3, 3, () => team(b));
    });
    const porch: Hull = { half: 0.165, long: 0.07, low: 0.34, high: 0.6, sweep: 0.03, over: 0.05 };
    b.move(0, 0, 0.37, () => { reeded(b, porch, { rows: 3, ribs: [0.9], foot: deck, keel: 0.03, horn: 0.1, width: 0.08 }); mat(b, porch, -0.6, 0.45, 0.05, 0.075); });
    for (const s of [-1, 1]) mast(b, s * 0.33, 0.35, deck - 0.02, 1.02, 0.042);
    pennon(b, [0, 1.12, 0], 0.62, 0.016, 0.42);
  });
  b.move(-0.4, 0, 0.36, () => b.turn(-0.28, () => b.size(0.88, 0.96, 0.88, () => heron(b))));
  // Le feu sur sa langue de terre, tenue par quelques pieux.
  firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.13, 0);
  jar(b, 0.24, 0.12, 0.95, CLAY, deck);
  basket(b, 0.29, -0.0, 0.85, '#b9c6cc', deck, 6);
  for (const [u, s] of [[0.2, 1], [0.05, 0.9], [0.52, 1.1], [0.72, 1], [0.93, 0.8]]) { const [x, z] = ring(0, 0, 0.64)(u); rush(b, x, z, s); }
  pads(b, 0.2, 0.55, 3, true);
  pads(b, -0.28, 0.52, 3);
  return b.build();
};

// ------------------------------------------------------- petites choses

/** Un plumet de roseau noué, au sommet d'un toit rond. */
function crest(b: Builder, [x, y, z]: Vec3, s = 1): void {
  bundle(b, [[x, y - 0.05 * s, z], [x, y + 0.03 * s, z], [x, y + 0.1 * s, z]], [0.07 * s, 0.036 * s, 0.05 * s], [0, 0, 1], 7, '#e3cf85');
  tie(b, [x, y + 0.03 * s, z], [0, 1, 0], 0.046 * s, [0, 0, 1], 7);
  for (let k = 0; k < 8; k++) b.use(k % 2 ? '#e9d998' : REED.high, { vary: 0.1, sway: 0.01, snow: 0.7 }).blade([x, y + 0.08 * s, z], [Math.cos(k * 0.79) * 0.75, 1, Math.sin(k * 0.79) * 0.75], 0.13 * s, 0.036 * s, [Math.cos(k * 0.79), 0.8, Math.sin(k * 0.79)]);
}
/** Des briques de tourbe montées à claire-voie pour sécher, le long de x. */
function peat(b: Builder, x: number, y: number, z: number, yaw: number, cols: number, rows: number, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols - (r % 2); k++) {
      b.use(PEAT[(k * 2 + r) % 3], { vary: 0.09, snow: 0.7 }).move((k - (cols - 1) / 2 + (r % 2) * 0.5) * 0.088, r * 0.037, (b.random() - 0.5) * 0.012, () => b.turn((b.random() - 0.5) * 0.12, () => b.box(0.064, 0.035, 0.062, { bevel: 0 })));
    }
  })));
}
/** Un poisson pendu la tête en haut, ou couché sur le flanc. */
function fish(b: Builder, x: number, y: number, z: number, s = 1, color = '#a9c6d3', lying = false, yaw = 0): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.pitch(lying ? Math.PI / 2 : 0, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.06, snow: 0.1 }).ball(lying ? 0.028 : 0.016, 0.055, lying ? 0.016 : 0.028, { detail: 0 });
    b.turn(lying ? 0 : Math.PI / 2, () => b.move(0, -0.062, 0, () => b.slab([[-0.022, -0.02], [0.022, -0.02], [0.004, 0.022], [-0.004, 0.022]], 0.01)));
  }))));
}
/** Un appelant : un canard de bois peint, posé sur l'eau, le bec vers +x. */
function duck(b: Builder, x: number, z: number, yaw: number, drake = true, s = 1): void {
  b.move(x, LEVEL, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use(drake ? '#d8cdb8' : '#b08a5c', { vary: 0.05, snow: 0.3 }).move(0, 0.022, 0, () => b.ball(0.075, 0.04, 0.045, { detail: 1 }));
    b.use(drake ? '#6b4a34' : '#8f6a42', { vary: 0.04, snow: 0.3 }).move(0.05, 0.03, 0, () => b.ball(0.034, 0.034, 0.036, { detail: 0 }));
    b.use(drake ? '#3a3a40' : '#7a5836', { snow: 0.3 }).tube([[-0.05, 0.035, 0], [-0.1, 0.066, 0]], [0.022, 0.004], 5);
    b.use(drake ? '#2f7d53' : '#a07846', { vary: 0.03, snow: 0.3 }).move(0.066, 0.092, 0, () => b.ball(0.029, 0.029, 0.026, { detail: 1 }));
    b.use(CREAM, { snow: 0 }).tube([[0.054, 0.05, 0], [0.064, 0.068, 0.002]], 0.021, 6);
    b.use('#eeb03c', { snow: 0 }).move(0.1, 0.086, 0, () => b.box(0.034, 0.011, 0.024, { bevel: 0, middle: true }));
  })));
}
/** Un arc bandé, debout, le ventre vers +x. */
function bow(b: Builder, h: number, r = 0.011): void {
  const at = (f: number): Vec3 => [Math.sin(Math.min(1, Math.max(0, f)) * Math.PI) ** 0.8 * h * 0.2 - (f < 0.06 || f > 0.94 ? h * 0.03 : 0), f * h, 0];
  bundle(b, [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map(at), [r * 0.6, r, r, r * 1.2, r, r, r * 0.6], [0, 0, 1], 5, '#a5683a');
  b.use(CREAM, { vary: 0, snow: 0 }).tube([at(0.03), along(at(0.03), at(0.97), 0.5), at(0.97)], 0.004, 3);
  b.use(WHITE, { tint: 1, vary: 0 }).move(h * 0.2, h * 0.46, 0, () => b.lathe([[r * 1.35, 0], [r * 1.35, h * 0.09]], 6));
}
/** Une herminette : le manche le long de y, la lame de pierre rabattue vers -x. */
function adze(b: Builder, long: number, s = 1): void {
  pole(b, [0, 0, 0], [0.02 * s, long, 0], 0.013 * s, '#c79a66', { around: 6 });
  pole(b, [0.05 * s, long + 0.004 * s, 0], [-0.1 * s, long - 0.012 * s, 0], 0.017 * s, '#a5784c', { around: 6, both: true });
  b.use(FLINT, { vary: 0.05, snow: 0.3 }).move(-0.095 * s, long - 0.045 * s, 0, () => b.roll(-0.35, () => b.turn(Math.PI / 2, () => b.slab([[-0.05, -0.05], [0, -0.066], [0.05, -0.05], [0.03, 0.045], [-0.03, 0.045]].map(([x, y]) => [x * s, y * s] as const), 0.024 * s))));
  b.use(ROPE, { vary: 0.05 }).move(-0.07 * s, long - 0.012 * s, 0, () => b.box(0.045 * s, 0.05 * s, 0.05 * s, { bevel: 0.01 * s, middle: true }));
}
/** Un panier en cours : le fond tressé, les brins encore dressés. */
function weaving(b: Builder, x: number, y: number, z: number, s = 1): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    weave(b, (u, v) => { const r = 0.075 + v * 0.025; return [Math.sin(u * TAU) * r, v * 0.08, Math.cos(u * TAU) * r]; }, 12, 3);
    b.use('#5b4226', { snow: 0.3 }).move(0, 0.03, 0, () => b.lathe([[0.075, 0], [0, 0.002]], 10));
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; b.use(OSIER[k % 2], { vary: 0.08, sway: 0.02, snow: 0.3 }).tube([[Math.sin(a) * 0.09, 0.06, Math.cos(a) * 0.09], [Math.sin(a) * 0.13, 0.17, Math.cos(a) * 0.13], [Math.sin(a) * 0.15, 0.25 + (k % 3) * 0.02, Math.cos(a) * 0.15]], [0.006, 0.005, 0.002], 3); }
  }));
}
/** Une panse d'osier, grenier ou nacelle : `r` au ventre, de `y0` à `y1`. */
const belly = (x: number, z: number, r: number, y0: number, y1: number, foot = 0.62, lip = 0.8): Spot => (u, v) => {
  const w = r * (lerp(foot, lip, v) + (1 - lerp(foot, lip, 0.5)) * Math.sin(v * Math.PI));
  return [x + Math.sin(u * TAU) * w, lerp(y0, y1, v), z + Math.cos(u * TAU) * w];
};
/** Un auvent arqué et rayé sur quatre perches : `w` de large, `d` de profond, face à +z. */
function awning(b: Builder, w: number, d: number, y: number, foot: number, rise = 0.12, n = 6): void {
  for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * w * 0.5, foot, q * d * 0.42], [s * w * 0.5, y + 0.01, q * d * 0.42], 0.014, q > 0 ? WET : WET_DARK, { around: 5, tip: 'none' });
  const paint = (i: number, sway = 0.006): void => (i % 2 ? cream(b, sway) : team(b, sway));
  cloth(b, (u, v) => [(u - 0.5) * w * 1.1, y + Math.sin(u * Math.PI) * rise + v * 0.04, d * (0.55 - v * 1.1)], n, 2, (i) => paint(i));
  for (let k = 0; k < n; k++) {
    const [p, q] = [k / n, (k + 1) / n].map((u): Vec3 => [(u - 0.5) * w * 1.1, y + Math.sin(u * Math.PI) * rise, d * 0.551]);
    const m: Vec3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.055, p[2] + 0.006];
    paint(k);
    b.face([p, m, q]).face([q, m, p]);
  }
}

// ------------------------------------------------------------- dépôt

const store = (stage: Stage): MeshData => {
  const b = new Builder(2221);
  const deck = 0.23;
  mire(b, (a) => 0.595 + 0.02 * Math.sin(a * 2 + 0.8), undefined, 1.7);
  const legs = [[-0.47, -0.2], [-0.26, -0.42], [0.06, -0.47], [0.34, -0.36], [0.5, -0.12], [-0.49, 0.08], [-0.2, 0.24], [0.14, 0.24], [0.47, 0.17]] as const;
  const span = (z: number): readonly [number, number] => { const w = Math.min(0.53, Math.sqrt(0.56 ** 2 - z * z)); return [-w, w]; };
  const jugs = [[-0.2, -0.15, 0.275, 0.3, 0.79], [0.25, -0.24, 0.185, 0.3, 0.61]] as const;
  const hats = [crown({ x: -0.2, z: -0.15, rx: 0.3, low: 0.75, high: 1.07, belly: 0.26 }), crown({ x: 0.25, z: -0.24, rx: 0.205, low: 0.58, high: 0.82, belly: 0.26 })] as const;
  if (stage === 0) {
    stilts(b, legs, 0.18, 0.032);
    for (const [x, z] of legs.slice(1, 4)) pole(b, [x, 0.15, z], [x * 0.6, 0.15, 0.24], 0.02, WET, { both: true, around: 5 });
    pegs(b, ring(0, 0, 0.54), 9, 0.12);
    pile(b, 0.12, 0.42, 0.1, 7);
    for (const [x, z, a] of [[-0.24, 0.38, 1.3], [-0.12, -0.14, 0.7], [0.0, -0.22, 0.8]]) sheaf(b, x, 0.03, z, 0.95, a);
    return b.build();
  }
  stilts(b, legs, deck - 0.02);
  floor(b, deck, -0.46, 0.28, span, 0.082);
  gangway(b, [-0.34, deck + 0.01, 0.24], [-0.36, 0.03, 0.45], 0.15);
  if (stage === 1) {
    jugs.forEach(([x, z, r, y0, y1], k) => {
      const wall = belly(x, z, r, y0, y1);
      for (let q = 0; q < 12; q++) b.use(OSIER[q % 2], { vary: 0.08, snow: 0.3 }).tube([0, 0.33, 0.66, 1].map((v) => wall(q / 12, v)), 0.009, 4);
      weave(b, wall, 18, k ? 5 : 4, { v1: k ? 0.75 : 0.45 });
    });
    for (let q = 0; q < 10; q++) b.use('#c79a66', { vary: 0.1, snow: 0.5 }).tube([0, 0.35, 0.7, 0.98].map((v) => hats[0]((q + 0.5) / 10, v)), 0.011, 4);
    thatch(b, hats[0], { rows: 2, from: 0, to: 0.4, u0: 0.4, u1: 0.75, width: 0.1 });
    ladder(b, [-0.12, deck, 0.24], [-0.16, 0.8, 0.06], 0.055);
    sheaf(b, 0.3, deck, 0.1, 0.95, 1.2);
    b.move(0, deck, 0, () => pile(b, 0.12, 0.12, 0.3, 4, 0.9));
    pennon(b, [-0.2, 1.04, -0.15], 0.2, 0.011, 0.2);
    return b.build();
  }
  // Deux greniers ventrus : la panse d'osier hors de portée de l'eau et des rats, une coiffe de roseau.
  jugs.forEach(([x, z, r, y0, y1], k) => {
    for (let q = 0; q < 4; q++) { const a = q * 1.571 + 0.785; b.use('#8f8779', { vary: 0.05, snow: 0.3 }).move(x + Math.sin(a) * r * 0.6, deck, z + Math.cos(a) * r * 0.6, () => b.lathe([[0.03, 0], [0.026, 0.04], [0.055, 0.045], [0.05, 0.07], [0, 0.071]], 7)); }
    weave(b, belly(x, z, r, y0, y1), k ? 14 : 18, k ? 6 : 8, { paint: (i, j) => { if (j !== (k ? 3 : 4)) return false; b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.03, snow: 0.2 }); return true; } });
    thatch(b, hats[k], { rows: k ? 4 : 5, width: 0.09, thick: 0.03 });
    collar(b, hats[k], 0.52, 0.74, k ? 8 : 10, 0.09, 0.06);
    crest(b, hats[k](0, 0.99), k ? 0.85 : 1.1);
  });
  // La trappe du grand grenier et son échelle.
  b.move(-0.2, 0.48, 0.115, () => {
    b.use('#2c2018', { snow: 0, vary: 0 }).slab([[-0.055, 0], [0.055, 0], [0.055, 0.13], [-0.055, 0.13]], 0.03);
    for (const [x0, y0, x1, y1] of [[-0.06, -0.02, -0.06, 0.15], [0.06, -0.02, 0.06, 0.15], [-0.08, 0.14, 0.08, 0.14], [-0.08, -0.01, 0.08, -0.01]]) pole(b, [x0, y0, 0.018], [x1, y1, 0.018], 0.012, WET, { around: 5, both: true });
  });
  ladder(b, [-0.2, deck, 0.25], [-0.2, 0.51, 0.145], 0.045);
  // Les réserves sous la toile rayée : jarres, paniers, pierres, bois.
  b.move(0.29, 0, 0.13, () => b.turn(-0.12, () => awning(b, 0.4, 0.26, 0.56, deck, 0.09)));
  for (const [x, z, s, c] of [[0.16, 0.06, 1.05, CLAY], [0.28, 0.03, 1.15, '#b5602f'], [0.4, 0.05, 0.95, '#d08a52']] as const) jar(b, x, z, s, c, deck);
  basket(b, 0.2, 0.2, 0.95, '#d8344a', deck);
  basket(b, 0.36, 0.18, 1.0, '#a9c6d3', deck);
  heap(b, 0.02, 0.18, 0.085, 9, 0.04, ['#b7b1a6', '#a09a8f', '#c4beb2'], deck);
  b.move(0, deck, 0, () => pile(b, -0.43, 0.06, 1.35, 6, 0.85));
  // La pirogue, à quai et chargée.
  b.move(0.15, 0.0, 0.43, () => b.turn(0.34, () => {
    canoe(b, 0.7, 0.2, 0.1, { band: true });
    for (let k = 0; k < 6; k++) { const [z, y] = k < 3 ? [(k - 1) * 0.05, 0.07] : k < 5 ? [(k - 3.5) * 0.05, 0.112] : [0, 0.152]; pole(b, [-0.24, y, z], [0.05, y, z], 0.025, k % 2 ? '#8f6745' : '#a57a50', { around: 6, both: true, bend: 0 }); }
    basket(b, 0.13, 0, 0.75, '#e8c98a', 0.05, 7);
    basket(b, 0.25, 0, 0.6, '#d8344a', 0.06, 7);
    paddle(b, [0.08, 0.16, 0.055], [-0.2, 0.165, 0.075]);
  }));
  line(b, [0.47, 0.2, 0.17], [0.47, 0.11, 0.35], 0.03);
  rush(b, -0.5, -0.2, 0.95, 2);
  rush(b, 0.02, -0.53, 1);
  rush(b, -0.19, 0.5, 0.8);
  pads(b, -0.24, 0.42, 3, true);
  return b.build();
};

// ----------------------------------------------------------- atelier

const workshop = (stage: Stage): MeshData => {
  const b = new Builder(2241);
  const deck = 0.22;
  mire(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), undefined, 2.4);
  const h: Hull = { half: 0.25, long: 0.42, low: 0.5, high: 0.83, sweep: 0.09, over: 0.1 };
  const roof = (draw: () => void): void => void b.move(-0.02, 0, -0.22, () => b.turn(Math.PI / 2 + 0.04, draw));
  const legs = [[-0.5, -0.36], [-0.17, -0.48], [0.17, -0.48], [0.5, -0.36], [-0.58, 0.0], [0.58, 0.0], [-0.46, 0.36], [-0.12, 0.38], [0.2, 0.38], [0.48, 0.34]] as const;
  const span = (z: number): readonly [number, number] => { const w = Math.min(0.58, Math.sqrt(0.655 ** 2 - z * z)); return [-w, w]; };
  if (stage === 0) {
    stilts(b, legs, 0.17, 0.034);
    pole(b, [-0.5, 0.15, -0.36], [-0.46, 0.15, 0.36], 0.022, WET, { both: true, around: 5 });
    pole(b, [-0.17, 0.15, -0.48], [-0.12, 0.15, 0.38], 0.022, WET, { both: true, around: 5 });
    floor(b, deck, -0.42, -0.18, (z) => [span(z)[0], -0.05], 0.08);
    pegs(b, ring(0, 0, 0.63), 10, 0.1);
    pile(b, 0.3, 0.06, 0.4, 9, 1.1);
    for (const [x, z, a] of [[0.2, 0.52, 1.4], [0.3, -0.22, 0.6]]) sheaf(b, x, 0.03, z, 1, a);
    return b.build();
  }
  stilts(b, legs, deck - 0.02);
  floor(b, deck, -0.46, 0.41, span, 0.087);
  gangway(b, [-0.26, deck + 0.01, 0.38], [-0.3, 0.03, 0.62], 0.17);
  if (stage === 1) {
    roof(() => {
      for (const t of [-0.94, -0.32, 0.32, 0.94]) arch(b, h, t, 0, 0.022, deck, DRY, Math.abs(t) > 0.5);
      for (const s of [-1, 1]) for (const v of [0.15, 0.5, 0.85]) b.use('#b98f58', { vary: 0.06 }).tube([-0.98, 0, 0.98].map((t) => onHull(h, s, t, v, 0.02)), 0.012, 4);
      thatch(b, flank(h, -1), { rows: 2, from: 0, to: 0.55, u0: 0.02, u1: 0.45, width: 0.1 });
    });
    b.move(0.12, deck, 0.2, () => b.turn(0.1, () => pole(b, [-0.36, 0.09, 0], [0.36, 0.09, 0], 0.085, '#8a6446', { around: 9, both: true, bend: 0.1 })));
    ladder(b, [-0.3, deck, 0.24], [-0.28, 0.76, -0.04]);
    b.move(0, deck, 0, () => { sheaf(b, -0.46, 0, 0.12, 0.95, 0.1); sheaf(b, -0.36, 0, 0.14, 0.95, 0.2); });
    pennon(b, [0.42, 0.85, -0.23], 0.24, 0.011, 0.2);
    return b.build();
  }
  // L'auvent de roseau, ouvert sur le chantier, un fond d'osier.
  roof(() => {
    reeded(b, h, { rows: 5, ribs: [-0.94, 0, 0.94], foot: deck, horn: 0.13 });
    for (const s of [-1, 1]) mat(b, h, s * 0.5 - 0.16, s * 0.5 + 0.16, 0.06);
  });
  weave(b, (u, v) => [-0.42 + u * 0.8, deck + v * 0.32, -0.44], 14, 6);
  weave(b, (u, v) => [0.38 - u * 0.8, deck + v * 0.32, -0.465], 8, 4);
  // L'enseigne : une herminette de géant sur le faîte.
  b.move(0.06, 0.81, -0.22, () => b.turn(-0.35, () => b.roll(0.3, () => adze(b, 0.42, 2))));
  // La pirogue en chantier : à moitié creusée, du bois frais, des copeaux.
  b.move(0.08, 0, 0.17, () => b.turn(0.09, () => {
    for (const x of [-0.27, 0.27]) for (const s of [-1, 1]) pole(b, [x + s * 0.045, deck - 0.02, s * 0.1], [x - s * 0.045, deck + 0.15, -s * 0.1], 0.016, WET, { around: 5 });
    b.move(0, deck + 0.075, 0, () => canoe(b, 0.92, 0.25, 0.14, { out: '#a8713f', inside: '#e0b079', rim: '#eac48e', solid: 0.4 }));
    b.move(0.1, deck + 0.19, 0.0, () => b.roll(-0.75, () => adze(b, 0.27, 1.05)));
    for (let k = 0; k < 8; k++) b.use('#f0cf9c', { vary: 0.08, snow: 0.3 }).move(-0.2 + b.random() * 0.3, deck + 0.12, (b.random() - 0.5) * 0.09, () => b.turn(k * 1.3, () => b.box(0.034, 0.01, 0.016, { bevel: 0 })));
  }));
  for (let k = 0; k < 18; k++) { const a = k * 2.4; const f = 0.12 + b.random() * 0.3; b.use(k % 3 ? '#e8c28c' : '#d2a066', { vary: 0.1, snow: 0.4 }).move(0.1 + Math.sin(a) * f, deck + 0.006, 0.2 + Math.cos(a) * f * 0.5, () => b.turn(k, () => b.box(0.038, 0.009, 0.018, { bevel: 0, taper: 0.6 }))); }
  // La vannerie sous l'auvent : brins dressés, corbeilles finies, bottes d'osier.
  weaving(b, -0.28, deck, 0.05, 1.05);
  basket(b, -0.42, -0.08, 1.1, '#e8c98a', deck, 0);
  basket(b, -0.42, -0.08, 0.9, '#e8c98a', deck + 0.075, 0);
  for (let k = 0; k < 3; k++) b.move(-0.3 + k * 0.1, deck, -0.36, () => b.pitch(-0.08, () => { bundle(b, [[0, 0, 0], [0, 0.17, 0], [0, 0.36, 0]], [0.034, 0.027, 0.042], [0, 0, 1], 6, k % 2 ? '#b5713e' : '#c98a4c'); tie(b, [0, 0.17, 0], [0, 1, 0], 0.033, [0, 0, 1], 6); }));
  // Les pieux taillés en pointe, en tas, et le billot.
  for (let k = 0; k < 6; k++) { const [x, y] = k < 3 ? [k * 0.055, 0.026] : k < 5 ? [0.027 + (k - 3) * 0.055, 0.072] : [0.055, 0.118]; pole(b, [-0.57 + x, deck + y, -0.02 + x * 0.3], [-0.5 + x, deck + y, 0.31 - x * 0.2], 0.025, k % 2 ? '#a57a50' : '#8f6745', { around: 6, tip: 'point', bend: 0 }); }
  b.use('#8a6446', { vary: 0.04 }).move(0.44, deck, -0.2, () => b.lathe([[0.075, 0], [0.068, 0.13]], 9));
  b.use('#e6c08e').move(0.44, deck + 0.13, -0.2, () => b.lathe([[0.068, 0], [0, 0.003]], 9));
  b.move(0.44, deck + 0.13, -0.2, () => b.roll(0.5, () => adze(b, 0.2, 0.75)));
  jar(b, 0.3, -0.3, 0.9, CLAY, deck);
  // Deux perches de garde aux couleurs du joueur.
  for (const [x, z] of [[-0.46, 0.37], [0.49, 0.34]]) { mast(b, x, z, -0.2, 0.48, 0.022); b.use(WHITE, { tint: 1, vary: 0 }).move(x, 0.3, z, () => b.lathe([[0.03, 0], [0.032, 0.005], [0.03, 0.05]], 7)); }
  for (const [x, z, s] of [[-0.62, 0.16, 1], [0.6, -0.22, 1.05], [0.1, -0.62, 1], [0.22, 0.6, 0.85]]) rush(b, x, z, s);
  pads(b, 0.05, 0.54, 4, true);
  return b.build();
};

// ----------------------------------------------------------- fonderie

const smelter = (stage: Stage): MeshData => {
  const b = new Builder(2251);
  const [cx, cz, base] = [-0.09, -0.11, 0.17];
  const deck = 0.18;
  const ORE = ['#9a6f58', '#d8763a', '#8d7468', '#f0a45c'] as const;
  mire(b, (a) => 0.67 + 0.02 * Math.sin(a * 3 + 2), undefined, 0.6);
  // La butte : de l'argile rapportée au panier, tenue par un cercle de pieux.
  const hill = (top: number): void => void b.use('#92583a', { vary: 0.03, snow: 0.6 }).move(cx, 0, cz, () => b.lathe([[0.45, -0.3], [0.43, 0.03], [0.39, top * 0.75], [0.34, top], [0, top + 0.008]], 20, { rough: 0.02 }));
  const ringed = (n: number, tall: () => number, gap: number): void => {
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      if (away(u, 0.04) < gap) continue;
      const [x, z] = ring(cx, cz, 0.44)(u);
      const y = tall();
      b.use(k % 3 ? '#6f5a43' : '#8a7052', { vary: 0.1, snow: 0.5 }).move(x, -0.3, z, () => b.lathe([[0.034, 0], [0.031, y + 0.3], [0, y + 0.36]], 5));
    }
  };
  const legs = [[0.36, 0.14], [0.6, 0.1], [0.38, -0.4], [0.62, -0.18]] as const;
  const span = (z: number): readonly [number, number] => [0.3, Math.min(0.63, Math.sqrt(0.66 ** 2 - z * z))];
  if (stage === 0) {
    hill(0.09);
    ringed(34, () => 0.08 + b.random() * 0.13, 0.07);
    stilts(b, legs, 0.16, 0.032);
    pegs(b, ring(0, 0, 0.62), 10, 0.1);
    heap(b, cx, cz, 0.13, 8, 0.05, ['#a8603c', '#8f4f33'], 0.09);
    for (const [x, z, a] of [[0.1, 0.46, 1.3], [-0.12, 0.47, 1.7]]) sheaf(b, x, 0.03, z, 0.95, a);
    peat(b, 0.48, 0.03, 0.02, 1.4, 3, 3);
    return b.build();
  }
  hill(base);
  ringed(36, () => 0.17 + b.random() * 0.07, 0.085);
  b.use(ROPE, { vary: 0.03 }).tube(Array.from({ length: 19 }, (_, k): Vec3 => { const [x, z] = ring(cx, cz, 0.475)(lerp(0.13, 0.95, k / 18)); return [x, 0.12, z]; }), 0.011, 4);
  stilts(b, legs, deck - 0.02);
  floor(b, deck, -0.44, 0.18, span, 0.08);
  gangway(b, [0.02, base + 0.015, 0.27], [0.1, 0.03, 0.63], 0.17);
  if (stage === 1) {
    // La cage d'osier que l'on enduira de terre, déjà prise jusqu'à mi-hauteur.
    b.move(cx, base - 0.01, cz, () => b.use('#b5673f', { vary: 0.02 }).lathe([[0.26, 0], [0.285, 0.12], [0.27, 0.22], [0.24, 0.225], [0.24, 0.1], [0, 0.06]], 14, { rough: 0.03 }));
    const cage: Spot = (u, v) => { const r = lerp(0.25, 0.1, Math.max(0, v) ** 1.4); return [cx + Math.sin(u * TAU) * r, base + 0.18 + v * 0.55, cz + Math.cos(u * TAU) * r]; };
    for (let k = 0; k < 10; k++) b.use('#c79a66', { vary: 0.08 }).tube([0, 0.4, 0.75, 1].map((v) => cage((k + 0.5) / 10, v)), 0.011, 4);
    b.use('#b98f58');
    for (const v of [0.25, 0.5, 0.78]) hoop(b, cage, v, 0.01, 0.01, 0, 1, 14);
    ladder(b, [-0.2, base, 0.26], [-0.14, 0.82, 0.03]);
    peat(b, 0.46, deck, -0.31, -0.95, 4, 5);
    heap(b, 0.42, 0.08, 0.09, 7, 0.04, ['#a8603c', '#8f4f33'], deck);
    b.move(-0.42, 0.0, 0.4, () => b.turn(-0.75, () => canoe(b, 0.5, 0.2, 0.09)));
    for (const [x, z] of [[0.33, -0.42], [0.62, -0.14]]) pole(b, [x, deck, z], [x, 0.62, z], 0.016, WET, { around: 5 });
    cloth(b, pan([0.33, 0.5, -0.42], [0.62, 0.48, -0.14], [0.62, 0.6, -0.14], [0.33, 0.6, -0.42], 0.03), 4, 1, () => team(b, 0.03));
    return b.build();
  }
  // Le four : des boudins d'argile rouge montés en jarre, un long col noirci.
  b.move(cx, base, cz, () => {
    const r = (y: number): number => (y < 0.22 ? lerp(0.265, 0.3, Math.sin((Math.max(0, y) / 0.22) * 1.571)) : lerp(0.3, 0.12, Math.min(1, ((y - 0.22) / 0.5) ** 1.15)));
    const coils = (y0: number, y1: number, n: number): Array<readonly [number, number]> => Array.from({ length: n }, (_, k) => { const [p, q] = [lerp(y0, y1, k / n), lerp(y0, y1, (k + 1) / n)]; return [[r(p) - 0.004, p + 0.002], [r((p + q) / 2) + 0.012, (p + q) / 2], [r(q) - 0.004, q - 0.002]] as const; }).flat();
    b.use('#b9532f', { vary: 0.01, snow: 0.3 }).lathe([[0.27, -0.03], ...coils(0, 0.4, 6)], 18, { rough: 0.012 });
    b.use('#94442c', { snow: 0.25 }).lathe(coils(0.4, 0.62, 4), 16, { rough: 0.012 });
    b.use('#5a3529', { snow: 0.2 }).lathe(coils(0.62, 0.72, 2), 14, { rough: 0.02 });
    b.use('#38271f', { snow: 0 }).lathe([[0.118, 0.715], [0.115, 0.8], [0.142, 0.86], [0.128, 0.87], [0.098, 0.84], [0.09, 0.76]], 14, { rough: 0.03 });
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0.8, 0, () => b.lathe([[0.1, 0], [0, 0.012]], 12));
    for (let k = 0; k < 5; k++) b.use(k % 2 ? '#2b2422' : '#ffb347', { glow: k % 2 ? 0 : 2, snow: 0 }).move(Math.cos(k * 1.26) * 0.05, 0.815, Math.sin(k * 1.26) * 0.05, () => b.ball(0.026, 0.02, 0.026, { detail: 0 }));
    // La bande peinte à la couleur du joueur, des dents claires.
    b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[r(0.39) + 0.006, 0.388], [r(0.4) + 0.02, 0.392], [r(0.5) + 0.02, 0.498], [r(0.51) + 0.006, 0.502]], 18);
    for (let k = 0; k < 10; k++) b.use(CREAM, { vary: 0.02 }).turn((k / 10) * TAU + 0.31, () => b.move(0, 0.445, r(0.445) + 0.022, () => b.pitch(-0.38, () => b.slab([[-0.032, -0.03], [0.032, -0.03], [0, 0.034]], 0.008))));
    // La gueule rougeoie sous une voûte de briques.
    b.turn(0.12, () => b.move(0, 0, 0.27, () => {
      b.use('#2b1712', { snow: 0, vary: 0 }).move(0, 0, -0.01, () => b.slab([[-0.125, 0], [0.125, 0], [0.125, 0.13], [0.07, 0.215], [-0.07, 0.215], [-0.125, 0.13]], 0.075));
      b.use('#ff5a14', { glow: 2, snow: 0, vary: 0 }).move(0, 0.012, 0.031, () => b.slab([[-0.108, 0], [0.108, 0], [0.095, 0.105], [0.03, 0.175], [-0.045, 0.155], [-0.1, 0.085]], 0.012));
      for (let k = 0; k < 13; k++) b.use(k % 4 === 2 ? '#3a2420' : k % 3 ? '#ff7a1f' : '#ffc04a', { glow: k % 4 === 2 ? 0 : 2, snow: 0 }).move(-0.09 + (k % 7) * 0.03, 0.03 + (k > 6 ? 0.032 : 0), 0.055 + (k > 6 ? -0.012 : 0.02), () => b.ball(0.024, 0.02, 0.024, { detail: 0 }));
      for (let k = 0; k < 9; k++) { const a = (k / 8) * Math.PI; b.use(k % 2 ? '#8e4a32' : '#a35a3c', { vary: 0.07, snow: 0.2 }).move(Math.cos(a) * 0.148, 0.09 + Math.sin(a) * 0.14, 0.03, () => b.roll(a - Math.PI / 2, () => b.box(0.052, 0.05, 0.1, { bevel: 0, middle: true }))); }
    }));
  });
  // Le métal, dans son moule au bord de la butte.
  b.move(cx - 0.1, 0, cz + 0.36, () => {
    b.use('#6b3f2c', { snow: 0 }).move(0, base - 0.012, 0, () => b.box(0.15, 0.045, 0.07, { bevel: 0.006 }));
    b.use('#ffb648', { glow: 2, snow: 0, vary: 0 }).move(0, base + 0.034, 0, () => b.box(0.1, 0.006, 0.034, { bevel: 0 }));
  });
  // La tourbe : des murs de briques à claire-voie, au sec sous la toile du joueur.
  peat(b, 0.45, deck, -0.33, -0.95, 4, 8);
  peat(b, 0.35, deck, -0.2, 1.571, 3, 5, 0.95);
  peat(b, 0.58, deck, -0.075, 1.6, 3, 7);
  for (const [x, z, y] of [[0.3, -0.45, 0.74], [0.63, -0.21, 0.71], [0.2, -0.31, 0.61], [0.52, -0.06, 0.58]] as const) pole(b, [x, 0.1, z], [x, y, z], 0.016, WET, { around: 5 });
  cloth(b, pan([0.17, 0.6, -0.31], [0.535, 0.56, -0.03], [0.655, 0.72, -0.2], [0.29, 0.76, -0.485], 0.04), 5, 2, (i) => (i % 2 ? cream(b) : team(b)));
  // Deux soufflets de peau, leurs tuyères de terre.
  for (const [k, x, z] of [[0, 0.36, 0.1], [1, 0.52, 0.12]] as const) {
    const pump = 0.75 + k * 0.4;
    b.use('#8a5b38', { vary: 0.04 }).move(x, deck, z, () => b.lathe([[0.075, 0], [0.072, 0.03]], 9));
    b.use(HIDE[k ? 2 : 0], { vary: 0.03, snow: 0.2 }).move(x, deck + 0.02, z, () => b.lathe([[0.075, 0], [0.092, 0.04 * pump], [0.08, 0.09 * pump], [0.03, 0.135 * pump], [0, 0.14 * pump]], 9));
    pole(b, [x, deck + 0.02 + 0.13 * pump, z], [x + 0.03, 0.44 + k * 0.08, z - 0.02], 0.011, '#c79a66', { around: 5 });
    b.use('#a8502f').tube([[x - 0.05, deck + 0.04, z - 0.02], [cx + 0.27, base + 0.07, cz + 0.1 - k * 0.05]], [0.026, 0.02], 6);
  }
  // Le minerai est venu par l'eau.
  b.move(-0.4, 0.0, 0.39, () => b.turn(-0.8, () => { canoe(b, 0.56, 0.21, 0.1); heap(b, -0.05, 0, 0.09, 9, 0.042, ORE, 0.075); heap(b, 0.11, 0, 0.07, 6, 0.036, ORE, 0.075); paddle(b, [0.1, 0.15, -0.09], [0.32, 0.12, -0.15]); }));
  for (let k = 0; k < 4; k++) b.use('#d9824a', { vary: 0.07, snow: 0.2 }).move(0.22 + (k % 2) * 0.05, base + (k > 1 ? 0.036 : 0.008), 0.14 - (k > 1 ? 0.01 : 0), () => b.turn(0.5, () => b.box(0.044, 0.028, 0.09, { bevel: 0, taper: 0.75 })));
  for (const [x, z, s] of [[-0.59, -0.08, 1], [-0.12, -0.59, 1.0], [0.35, 0.48, 0.9]]) rush(b, x, z, s);
  pads(b, 0.32, 0.4, 3, true);
  return b.build();
};

// -------------------------------------------------- camp de chasseurs

const camp = (stage: Stage): MeshData => {
  const b = new Builder(2261);
  const deck = 0.25;
  const [cx, cz, yaw] = [-0.19, -0.2, 0.12];
  const h: Hull = { half: 0.25, long: 0.23, low: 0.33, high: 0.8, sweep: 0.05, over: 0.07 };
  const hut = (draw: () => void): void => void b.move(cx, 0, cz, () => b.turn(yaw, draw));
  mire(b, (a) => 0.71 + 0.022 * Math.sin(a * 2 + 1.4), undefined, 4.1);
  const legs = [[-0.27, -0.26], [0.27, -0.26], [-0.28, 0.06], [0.28, 0.06], [-0.27, 0.34], [0.27, 0.34]] as const;
  // Les deux mâts du filet à oiseaux.
  const [p0, p1]: Vec3[] = [[0.2, 0, -0.56], [0.62, 0, -0.06]];
  if (stage === 0) {
    hut(() => { stilts(b, legs, 0.2, 0.032); for (const s of [-1, 1]) pole(b, [s * 0.27, 0.17, -0.3], [s * 0.27, 0.17, 0.38], 0.02, WET, { both: true, around: 5 }); });
    pegs(b, ring(0, 0, 0.64), 11, 0.1);
    for (const [x, z, a] of [[0.32, 0.16, 0.8], [0.42, 0.1, 0.9], [0.36, 0.26, 0.6]]) sheaf(b, x, 0.03, z, 1, a);
    for (let k = 0; k < 4; k++) pole(b, [-0.3 + k * 0.05, 0.045 + (k % 2) * 0.03, 0.56 - k * 0.012], [0.2 + k * 0.04, 0.045 + (k % 2) * 0.03, 0.42 - k * 0.02], 0.018, k % 2 ? WET : '#8f6745', { both: true, around: 5 });
    return b.build();
  }
  hut(() => { stilts(b, legs, deck - 0.02); floor(b, deck, -0.3, 0.38, () => [-0.32, 0.32], 0.085); });
  ladder(b, [-0.06, -0.05, 0.46], [-0.08, deck + 0.05, 0.19], 0.07);
  for (const p of [p0, p1]) pole(b, [p[0], -0.3, p[2]], [p[0], stage === 2 ? 0.92 : 0.7, p[2]], 0.02, WET_DARK, { around: 6 });
  if (stage === 1) {
    hut(() => {
      for (const t of [-0.94, 0, 0.94]) arch(b, h, t, 0, 0.022, deck);
      for (const s of [-1, 1]) for (const v of [0.2, 0.5, 0.8]) b.use('#b98f58', { vary: 0.06 }).tube([-0.98, 0, 0.98].map((t) => onHull(h, s, t, v, 0.02)), 0.011, 4);
      thatch(b, flank(h, 1), { rows: 3, from: 0, to: 0.6, u0: 0.4, u1: 0.98, width: 0.1 });
      pennon(b, [0, 0.82, -0.2], 0.28, 0.011, 0.2);
    });
    b.move(0.36, 0, 0.36, () => b.turn(0.75, () => canoe(b, 0.46, 0.17, 0.08, { out: HIDE[0], inside: HIDE[3], rim: WET })));
    duck(b, 0.1, 0.56, 0.4);
    for (let k = 0; k < 3; k++) b.use(HIDE[k], { vary: 0.03 }).move(-0.02, deck + k * 0.026, 0.06, () => b.turn(k * 0.3, () => b.box(0.2, 0.026, 0.14, { bevel: 0.01 })));
    return b.build();
  }
  // La hutte d'affût : hérissée de joncs verts pour ne pas être vue du ciel.
  hut(() => {
    for (const s of [-1, 1]) thatch(b, flank(h, s), { rows: 4, width: 0.09, low: '#7f8c4c', high: '#b9bd74' });
    for (const s of [-1, 1]) for (let k = 0; k < 26; k++) {
      const [t, v] = [-0.95 + (k % 9) * 0.235 + b.random() * 0.06, 0.16 + Math.floor(k / 9) * 0.32];
      const p = onHull(h, s, t, v, 0.05);
      const n = unit(sub(onHull(h, s, t, v, 0.15), p));
      b.use(k % 3 ? '#7f9448' : '#a9b260', { vary: 0.12, sway: 0.04, snow: 0.6 }).blade(p, [n[0] * 0.6 + (b.random() - 0.5) * 0.4, 0.9, n[2] * 0.6 + (b.random() - 0.5) * 0.5], 0.16 + b.random() * 0.08, 0.034, n);
    }
    for (const t of [-0.94, 0.94]) arch(b, h, t, 0.06, 0.024, deck);
    keel(b, h, 0.04, 0.1);
    mat(b, h, -0.3, 0.3, 0.32, 0.082);
    reedwall(b, h, 0.205, deck - 0.02, 9);
    reedwall(b, h, -0.205, deck - 0.02, 7);
    b.move(0, deck, 0.24, () => {
      b.use('#241a13', { snow: 0, vary: 0 }).slab([[-0.09, 0], [0.09, 0], [0.09, 0.2], [0.05, 0.27], [-0.05, 0.27], [-0.09, 0.2]], 0.026);
      cloth(b, (u, v) => [-0.095 + u * (0.09 + v * 0.1), 0.01 + v * 0.26, 0.022 + Math.sin(u * 5) * 0.008 + (1 - v) * 0.02], 3, 2, () => team(b));
    });
    b.move(0, 0.62, 0.3, () => antlers(b, 0.72));
    // Les arcs et les flèches sous la main.
    for (const [x, q] of [[-0.24, 0.2], [0.2, -0.15], [0.25, 0.1]]) b.move(x, deck, 0.31, () => b.turn(x < 0 ? Math.PI : 0, () => b.roll(q * 0.4, () => bow(b, 0.44))));
    b.use(HIDE[3], { vary: 0.03, snow: 0.2 }).move(-0.16, deck, 0.3, () => b.lathe([[0.03, 0], [0.036, 0.13], [0.03, 0.13], [0, 0.11]], 7));
    for (let k = 0; k < 5; k++) { const a = k * 1.26; pole(b, [-0.16, deck + 0.08, 0.3], [-0.16 + Math.cos(a) * 0.025, deck + 0.22, 0.3 + Math.sin(a) * 0.025], 0.005, '#c79a66', { around: 3, tip: 'none' }); b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0 }).blade([-0.16 + Math.cos(a) * 0.024, deck + 0.19, 0.3 + Math.sin(a) * 0.024], [0, 1, 0], 0.05, 0.022, [Math.sin(a), 0.2, Math.cos(a)]); }
  });
  // Le filet tendu entre deux mâts, ses flotteurs, un fanion.
  const web: Spot = (u, v) => { const p = along(p0, p1, u); const sag = Math.sin(u * Math.PI); return [p[0] + sag * (0.05 + (1 - v) * 0.07), lerp(0.16, 0.87, v) - sag * v * 0.07, p[2] - sag * (0.04 + (1 - v) * 0.05)]; };
  net(b, web, 9, 9);
  for (const v of [0, 1]) b.use(ROPE).tube([0, 0.25, 0.5, 0.75, 1].map((u) => web(u, v)), 0.008, 4);
  for (let k = 1; k < 6; k++) b.use(k % 2 ? WHITE : CREAM, { tint: k % 2 ? 1 : 0, vary: 0.03, snow: 0.4 }).move(...web(k / 6, 1), () => b.ball(0.024, 0.02, 0.024, { detail: 0 }));
  pennon(b, [p0[0], 0.9, p0[2]], 0.3, 0.012, 0.28);
  line(b, [p1[0], 0.88, p1[2]], [0.66, 0.02, 0.14], 0);
  // Les appelants, sur l'eau, attirent les vrais.
  duck(b, 0.24, 0.2, 2.6);
  duck(b, 0.4, 0.1, 0.5, false);
  duck(b, 0.42, 0.32, 2.2, true, 0.95);
  duck(b, 0.2, 0.42, -0.4, false, 0.95);
  duck(b, 0.28, 0.58, 0.3, true, 0.9);
  // La pirogue de peau, légère, tirée au pied de l'échelle.
  b.move(-0.42, 0.012, 0.36, () => b.turn(-0.86, () => { canoe(b, 0.62, 0.17, 0.085, { out: HIDE[0], inside: HIDE[3], rim: WET, band: true }); paddle(b, [-0.2, 0.09, 0.0], [0.14, 0.12, 0.03]); spear(b, [-0.24, 0.1, -0.04], [0.2, 0.13, -0.05]); }));
  for (const [x, z, s] of [[-0.62, 0.02, 1.15], [-0.39, -0.5, 1.15], [0.55, 0.32, 1.1], [0.04, -0.62, 1.1], [0.0, 0.63, 0.8]]) rush(b, x, z, s, 2);
  pads(b, 0.12, 0.28, 3, true);
  pads(b, 0.54, 0.16, 3);
  return b.build();
};

// ---------------------------------------------------------- caserne

const barracks = (stage: Stage): MeshData => {
  const b = new Builder(2271);
  const deck = 0.2;
  const yard = ring(0, -0.01, 0.755);
  mire(b, (a) => 0.88 + 0.015 * Math.sin(a * 3 + 1), undefined, 3.3);
  const h: Hull = { half: 0.23, long: 0.42, low: 0.43, high: 0.84, sweep: 0.1, over: 0.1 };
  const hall = (draw: () => void): void => void b.move(0, 0, -0.38, () => b.turn(0.04, draw));
  const roof = (draw: () => void): void => void b.turn(Math.PI / 2, draw);
  const stake = (u: number, y: number): void => {
    const [x, z] = yard(u);
    const r = 0.045;
    b.use(b.random() < 0.5 ? '#7d6247' : '#94775a', { vary: 0.09, snow: 0.5 }).move(x, -0.3, z, () => b.lathe([[r * 1.05, 0], [r, y + 0.3]], 6));
    b.use('#d3ae7d', { vary: 0.06, snow: 0.5 }).move(x, y, z, () => b.lathe([[r, 0], [0, r * 2]], 6));
  };
  const fence = (n: number, tall: (u: number) => number, gap: number): void => { for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; if (away(u, 0) > gap) stake(u, tall(u) * (0.94 + b.random() * 0.12)); } };
  const span = (z: number): readonly [number, number] => { const w = Math.sqrt(Math.max(0.02, 0.735 ** 2 - z * z)); return [-w, w]; };
  const inside = Array.from({ length: 9 }, (_, k) => ring(0, 0, 0.42)(k / 9));
  if (stage === 0) {
    fence(50, (u) => (away(u, 0.62) < 0.16 ? 0.42 : 0.12), 0.07);
    stilts(b, inside, 0.17, 0.036);
    for (const x of [-0.3, 0, 0.3]) pole(b, [x, 0.15, -0.62], [x, 0.15, -0.05], 0.024, WET, { both: true, around: 5 });
    pile(b, 0.02, 0.3, 0.2, 10, 1.4);
    for (const [x, z, a] of [[-0.42, 0.18, 0.4], [-0.32, 0.2, 0.5], [0.44, 0.08, 2.4]]) sheaf(b, x, 0.03, z, 1.1, a);
    pegs(b, (u) => yard(0.12 + u * 0.24).map((q) => q * 0.86) as unknown as [number, number], 6, 0);
    return b.build();
  }
  for (const [x, z] of inside) pole(b, [x, -0.3, z], [x, 0.17, z], 0.034, WET_DARK, { around: 5, tip: 'none' });
  floor(b, deck, -0.7, 0.7, span, 0.1);
  gangway(b, [0, deck + 0.012, 0.68], [0, 0.035, 0.87], 0.28);
  if (stage === 1) {
    fence(50, () => 0.42, 0.36);
    for (const u of [0.16, 0.22, 0.28, 0.72, 0.78, 0.84]) stake(u, 0.3);
    hall(() => {
      roof(() => {
        for (const t of [-0.94, 0, 0.94]) arch(b, h, t, 0, 0.024, deck, DRY, t !== 0);
        for (const s of [-1, 1]) for (const v of [0.12, 0.5, 0.88]) b.use('#b98f58', { vary: 0.06 }).tube([-0.98, 0, 0.98].map((t) => onHull(h, s, t, v, 0.02)), 0.013, 4);
        thatch(b, flank(h, 1), { rows: 2, from: 0, to: 0.5, u0: 0.05, u1: 0.5, width: 0.1 });
      });
      weave(b, (u, v) => [-0.4 + u * 0.3, deck + v * 0.18, 0.2], 6, 3);
      pennon(b, [0, 0.84, 0], 0.3, 0.013, 0.26);
    });
    b.move(0, deck, 0, () => { pile(b, 0.3, 0.3, 0.5, 6, 1.15); ladder(b, [-0.24, 0, 0.12], [-0.22, 0.56, -0.2]); });
    sheaf(b, -0.34, deck, 0.3, 1.05, 0.8);
    return b.build();
  }
  // La palissade : haute derrière, basse devant pour que l'on voie la cour.
  fence(48, (u) => deck + 0.16 + 0.12 * Math.min(1, away(u, 0) / 0.3), 0.047);
  for (const y of [0.27, 0.12]) b.use(ROPE, { vary: 0.03 }).tube(Array.from({ length: 19 }, (_, k): Vec3 => { const [x, z] = yard(lerp(0.055, 0.945, k / 18)); return [x * 1.062, y, z * 1.062]; }), 0.012, 4);
  for (const u of [0.11, 0.21, 0.79, 0.89]) { const [x, z] = yard(u); b.move(x * 1.075, 0.23, z * 1.075, () => b.turn(u * TAU, () => shield(b, 0.085))); }
  // La salle au toit arqué, ses murs d'osier, ses boucliers.
  hall(() => {
    roof(() => {
      reeded(b, h, { rows: 5, ribs: [-0.94, 0, 0.94], foot: deck, keel: 0.05, horn: 0.2, width: 0.1 });
      for (const s of [-1, 1]) mat(b, h, s * 0.5 - 0.17, s * 0.5 + 0.17, 0.08);
      for (const z of [0.39, -0.39]) weave(b, gable({ ...h, half: 0.215 }, z), 8, 5);
    });
    for (const [s, n] of [[1, 14], [-1, 8]] as const) weave(b, (u, v) => [s * (-0.4 + u * 0.8), deck + v * 0.27, s * 0.205], n, 4);
    for (const s of [-1, 1]) weave(b, (u, v) => [s * 0.395, deck + v * 0.27, s * (0.2 - u * 0.4)], 6, 4);
    b.move(0, deck, 0.225, () => {
      b.use('#241a13', { snow: 0, vary: 0 }).slab([[-0.1, 0], [0.1, 0], [0.1, 0.25], [-0.1, 0.25]], 0.03);
      cloth(b, (u, v) => [-0.1 + u * (0.09 + v * 0.1), 0.01 + v * 0.24, 0.026 + Math.sin(u * 5) * 0.008 + (1 - v) * 0.02], 3, 2, () => b.use(HIDE[1], { vary: 0.04, snow: 0 }));
      for (const [x, plain] of [[-0.24, false], [0.24, false]] as const) b.move(x, 0.12, 0.0, () => shield(b, 0.075, plain));
    });
  });
  // La porte du pont : deux grandes colonnes de roseau, des bannières, un bouclier entre des défenses.
  for (const s of [-1, 1]) {
    mast(b, s * 0.215, 0.74, -0.3, 0.84, 0.042);
    b.move(s * 0.215, 0.6, 0.79, () => hanging(b, 0.12, 0.23));
  }
  pole(b, [-0.29, 0.66, 0.745], [0.29, 0.66, 0.745], 0.024, WET, { both: true, around: 6 });
  b.move(0, 0.68, 0.775, () => { shield(b, 0.095); for (const s of [-1, 1]) bones(b, [[s * 0.07, -0.05, 0.0], [s * 0.14, 0.0, 0.01], [s * 0.15, 0.09, 0.02], [s * 0.1, 0.15, 0.03]], [0.021, 0.018, 0.012, 0.003], 5); });
  // La cour : un homme d'osier, un râtelier, un brasier d'argile.
  b.move(-0.32, deck, 0.2, () => b.turn(0.3, () => {
    pole(b, [0, -0.1, 0], [0, 0.42, 0], 0.02, WET_DARK);
    pole(b, [-0.19, 0.3, 0], [0.19, 0.32, 0], 0.016, WET, { both: true, around: 5 });
    bundle(b, [[0, 0.08, 0], [0, 0.16, 0], [0, 0.26, 0], [0, 0.34, 0]], [0.055, 0.082, 0.09, 0.05], [0, 0, 1], 8);
    for (const s of [-1, 1]) bundle(b, [[s * 0.05, 0.31, 0], [s * 0.17, 0.315, 0]], [0.042, 0.032], [0, 0, 1], 6);
    b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.19, 0, () => b.lathe([[0.09, 0], [0.097, 0.006], [0.098, 0.05], [0.09, 0.056]], 9));
    bundle(b, [[0, 0.35, 0], [0, 0.4, 0], [0, 0.45, 0], [0, 0.48, 0]], [0.035, 0.062, 0.055, 0.025], [0, 0, 1], 7, REED.high);
  }));
  b.move(0.38, deck, 0.14, () => b.turn(-0.75, () => {
    for (const s of [-1, 1]) pole(b, [s * 0.17, -0.05, 0], [s * 0.17, 0.31, 0], 0.016, WET_DARK, { around: 5 });
    pole(b, [-0.22, 0.29, 0], [0.22, 0.29, 0], 0.014, WET, { both: true, around: 5 });
    for (let k = 0; k < 5; k++) spear(b, [-0.13 + k * 0.065, 0.01, 0.12], [-0.14 + k * 0.07, 0.48 + (k % 2) * 0.05, -0.05]);
  }));
  b.use('#a8502f', { vary: 0.04, snow: 0.3 }).move(0.1, deck, 0.36, () => b.lathe([[0.05, 0], [0.042, 0.03], [0.09, 0.075], [0.095, 0.095], [0.08, 0.09], [0, 0.07]], 10));
  for (let k = 0; k < 6; k++) b.use(k % 2 ? '#33291f' : '#ff8a30', { glow: k % 2 ? 0 : 2, snow: 0 }).move(0.1 + Math.cos(k * 1.05) * 0.04, deck + 0.092, 0.36 + Math.sin(k * 1.05) * 0.04, () => b.ball(0.024, 0.02, 0.024, { detail: 0 }));
  jar(b, 0.26, -0.06, 0.9, CLAY, deck);
  peat(b, -0.5, deck, -0.03, 1.3, 3, 3);
  for (const [u, s] of [[0.09, 0.8], [0.31, 0.9], [0.66, 0.9], [0.93, 0.8]]) { const [x, z] = ring(0, 0, 0.83)(u); rush(b, x, z, s); }
  return b.build();
};

// ----------------------------------------------------- tour de guet

const tower = (stage: Stage): MeshData => {
  const b = new Builder(2281);
  const nest = 1.34;
  mire(b, (a) => 0.41 + 0.012 * Math.sin(a * 3), undefined, 5);
  // Huit hauts pieux, quatre penchés dans un sens et quatre dans l'autre : ils se croisent et se tiennent.
  const lean = 2.15;
  const leg = (k: number, s: number, f: number): Vec3 => {
    const a = (k / 4) * TAU + 0.785;
    return along([Math.sin(a) * 0.345, 0, Math.cos(a) * 0.345], [Math.sin(a + s * lean) * 0.25, nest, Math.cos(a + s * lean) * 0.25], f);
  };
  const frame = (top: (k: number, s: number) => number): void => {
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {
      const [foot, tone] = [leg(k, s, 0), s > 0 ? WET : '#745f47'];
      pole(b, foot, leg(k, s, top(k, s)), 0.025, tone, { around: 6, bend: 0.2 });
      b.use(tone, { snow: 0 }).tube([[foot[0], -0.3, foot[2]], foot], 0.027, 6);
    }
    for (let k = 0; k < 4; k++) { const p = leg(k, 1, 0); b.use('#5f6b3c', { vary: 0.1, snow: 0 }).move(p[0], 0, p[2], () => b.lathe([[0.034, 0], [0.032, 0.07]], 6)); }
  };
  /** Une ceinture de perches au niveau `f`, liée à chaque pieu. */
  const belt = (f: number, ties = true): void => {
    const all = Array.from({ length: 4 }, (_, k) => [leg(k, 1, f), leg(k, -1, f)]).flat().sort((p, q) => Math.atan2(p[0], p[2]) - Math.atan2(q[0], q[2]));
    b.use(WET_DARK, { vary: 0.05 }).tube([...all, all[0]].map(([x, y, z]): Vec3 => [x * 1.09, y, z * 1.09]), 0.013, 5);
    if (ties) for (const p of all) knot(b, p[0] * 1.04, p[1], p[2] * 1.04, 0.032);
  };
  if (stage === 0) {
    frame((k, s) => 0.2 + ((k * 3 + s + 1) % 4) * 0.035);
    pegs(b, ring(0, 0, 0.37), 8, 0.05);
    belt(0.13, false);
    for (let k = 0; k < 3; k++) pole(b, [-0.2, 0.05 + (k === 2 ? 0.045 : 0), -0.05 + (k % 2) * 0.055], [0.2, 0.05 + (k === 2 ? 0.045 : 0), -0.02 + (k % 2) * 0.055], 0.025, '#8f6745', { both: true });
    return b.build();
  }
  const basketry: Spot = belly(0, 0, 0.29, nest - 0.05, nest + 0.27, 0.62, 0.92);
  if (stage === 1) {
    frame((k, s) => 0.78 + ((k * 3 + s + 1) % 4) * 0.05);
    belt(0.3);
    belt(0.66);
    b.move(0, 0.92, 0, () => floor(b, 0, -0.17, 0.17, (z) => { const w = Math.sqrt(0.05 - z * z); return [-w, w]; }, 0.07));
    ladder(b, [0.0, -0.05, 0.38], [0.0, 1.0, 0.2], 0.05);
    // La nacelle se tresse sur un plancher provisoire.
    b.move(0, 0.97 - nest, 0, () => { for (let q = 0; q < 12; q++) b.use(OSIER[q % 2], { vary: 0.08, snow: 0.3 }).tube([0, 0.4, 0.8, 1.1].map((v) => basketry(q / 12, v)), 0.008, 4); weave(b, basketry, 18, 3, { v1: 0.45 }); });
    pennon(b, leg(0, 1, 0.78), 0.34, 0.011, 0.2);
    return b.build();
  }
  frame(() => 1);
  belt(0.3);
  belt(0.62);
  belt(0.93);
  // La nacelle d'osier, sa ceinture peinte et son bourrelet.
  b.move(0, nest, 0, () => floor(b, 0, -0.23, 0.23, (z) => { const w = Math.sqrt(0.062 - z * z); return [-w, w]; }, 0.075));
  weave(b, basketry, 24, 7, { paint: (i, j) => { if (j !== 3 && j !== 4) return false; const q = Math.floor(i / 3) % 2; b.use(q ? CREAM : WHITE, { tint: q ? 0 : 1, vary: 0.03, snow: 0.2 }); return true; } });
  b.use('#6b5236', { vary: 0.02, snow: 0.3 });
  for (let k = 0; k < 14; k++) { const [p, q] = [k / 14, (k + 1) / 14]; const at = (u: number, v: number): Vec3 => { const w = basketry(u, v); return [w[0] * 0.93, w[1], w[2] * 0.93]; }; b.face([at(q, 0.15), at(p, 0.15), at(p, 1), at(q, 1)]); }
  b.use('#d9bd7c', { vary: 0.04, snow: 0.7 }).tube(Array.from({ length: 17 }, (_, k): Vec3 => [Math.sin((k / 16) * TAU) * 0.27, nest + 0.275, Math.cos((k / 16) * TAU) * 0.27]), 0.022, 6);
  // Quatre perches portent la coiffe de roseau.
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.785; pole(b, [Math.sin(a) * 0.24, nest, Math.cos(a) * 0.24], [Math.sin(a) * 0.2, 2.0, Math.cos(a) * 0.2], 0.016, WET_DARK, { around: 5, tip: 'none' }); }
  const roof = crown({ rx: 0.35, low: 1.87, high: 2.2, belly: 0.26 });
  thatch(b, roof, { rows: 4, thick: 0.03, width: 0.085 });
  collar(b, roof, 0.56, 0.78, 8, 0.085, 0.09);
  crest(b, roof(0, 0.99), 0.95);
  pennon(b, [0, 2.2, 0], 0.5, 0.014, 0.36);
  // Les haubans, l'échelle, une trompe d'alarme.
  for (let k = 1; k < 4; k++) { const a = (k / 4) * TAU; const [x, z] = [Math.sin(a), Math.cos(a)]; line(b, [x * 0.26, nest + 0.02, z * 0.26], [x * 0.385, 0.08, z * 0.385], 0, 0.008); pole(b, [x * 0.38, -0.25, z * 0.38], [x * 0.4, 0.13, z * 0.4], 0.018, WET, { around: 5 }); }
  ladder(b, [0.02, -0.05, 0.4], [0.02, nest + 0.3, 0.29], 0.055);
  bones(b, [[-0.16, nest + 0.2, 0.26], [-0.09, nest + 0.15, 0.31], [-0.03, nest + 0.17, 0.32], [0.0, nest + 0.24, 0.32]], [0.006, 0.014, 0.022, 0.034], 6);
  rush(b, -0.32, 0.12, 0.95, 2);
  rush(b, 0.29, -0.18, 0.85);
  pads(b, 0.22, 0.24, 3);
  return b.build();
};

// ------------------------------------------------------------- marché

/** Un fil de coquillages, la monnaie, tendu entre deux points. */
function shells(b: Builder, p: Vec3, q: Vec3, n: number, sag = 0.08, r = 0.019): void {
  const at = (f: number): Vec3 => { const m = along(p, q, f); return [m[0], m[1] - sag * 4 * f * (1 - f), m[2]]; };
  b.use(ROPE, { vary: 0, snow: 0 }).tube([0, 0.25, 0.5, 0.75, 1].map(at), 0.005, 3);
  for (let k = 0; k < n; k++) b.use(['#fff4e4', '#f0c9b4', '#ffe2cc'][k % 3], { vary: 0.03, snow: 0.2 }).move(...at((k + 0.5) / n), () => b.move(0, -r * 0.6, 0, () => b.ball(r, r * 0.85, r, { detail: 0 })));
}
/** Un étal : une table de planches sous sa toile arquée ; `wares` pose la marchandise, y = 0 sur la table. */
function stall(b: Builder, x: number, z: number, yaw: number, foot: number, w: number, wares: () => void): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    awning(b, w, 0.27, foot + 0.4, foot, 0.1, 6);
    for (const s of [-1, 1]) b.use(WET, { vary: 0.05, snow: 0.2 }).move(s * w * 0.36, foot, 0.02, () => b.box(0.03, 0.12, 0.13, { bevel: 0 }));
    for (let k = 0; k < 3; k++) b.use(DECK[(k * 2) % 3], { vary: 0.08, snow: 0.5 }).move(0, foot + 0.12, -0.035 + k * 0.055, () => b.box(w * 0.92, 0.02, 0.051, { bevel: 0 }));
    b.move(0, foot + 0.14, 0.02, wares);
  }));
}
/** Un ballot de toile ficelé, une bande à la couleur du joueur. */
function bale(b: Builder, x: number, y: number, z: number, yaw: number, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#d9c08f', { vary: 0.05, snow: 0.6 }).box(0.15, 0.1, 0.11, { bevel: 0.022 });
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.5 }).move(0, -0.001, 0, () => b.box(0.045, 0.104, 0.114, { bevel: 0.022 }));
    for (const q of [-0.05, 0.05]) b.use('#8a6236', { snow: 0.3 }).move(q, -0.002, 0, () => b.box(0.01, 0.107, 0.117, { bevel: 0 }));
  })));
}

const market = (stage: Stage): MeshData => {
  const b = new Builder(2291);
  const deck = 0.2;
  mire(b, (a) => 0.795 + 0.018 * Math.sin(a * 3 + 0.5), undefined, 2.9);
  const span = (z: number): readonly [number, number] => { const w = Math.sqrt(Math.max(0.02, 0.6 ** 2 - (z + 0.03) ** 2)); return [-w, w]; };
  const legs = Array.from({ length: 12 }, (_, k) => ring(0, -0.03, 0.57)((k + 0.5) / 12));
  const boats = [[-0.7, -0.02, 1.6], [0.69, 0.12, 1.4], [0.2, -0.69, -0.28]] as const;
  if (stage === 0) {
    stilts(b, legs, 0.15, 0.034);
    for (const x of [-0.3, 0, 0.3]) pole(b, [x, 0.12, -0.5], [x, 0.12, 0.46], 0.022, WET, { both: true, around: 5 });
    floor(b, deck, -0.56, -0.3, span, 0.09);
    pegs(b, ring(0, 0, 0.73), 13, 0.09);
    pile(b, 0.1, 0.16, 0.3, 9, 1.2);
    for (const [x, z, a] of [[-0.36, 0.1, 0.6], [-0.26, 0.16, 0.7]]) sheaf(b, x, 0.03, z, 1.05, a);
    b.move(0.68, 0, 0.12, () => b.turn(1.4, () => canoe(b, 0.5, 0.17, 0.085)));
    return b.build();
  }
  stilts(b, legs, deck - 0.02);
  floor(b, deck, -0.6, 0.53, span, 0.094);
  gangway(b, [0, deck + 0.012, 0.5], [0, 0.035, 0.8], 0.32);
  const places = [[-0.37, -0.19, 0.95], [0.02, -0.42, 0], [0.39, -0.16, -0.98]] as const;
  if (stage === 1) {
    for (const [x, z, a] of places) b.move(x, 0, z, () => b.turn(a, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * 0.17, deck, q * 0.11], [s * 0.17, deck + 0.4, q * 0.11], 0.014, q > 0 ? WET : WET_DARK, { around: 5 });
      for (const q of [-1, 1]) bundle(b, [0, 0.25, 0.5, 0.75, 1].map((u): Vec3 => [(u - 0.5) * 0.36, deck + 0.4 + Math.sin(u * Math.PI) * 0.1, q * 0.11]), 0.013, [0, 0, 1], 5, DRY);
      b.use(DECK[0], { vary: 0.06, snow: 0.6 }).move(0, deck + 0.12, 0.02, () => b.box(0.3, 0.02, 0.15, { bevel: 0 }));
    }));
    b.move(places[0][0], 0, places[0][1], () => b.turn(places[0][2], () => cloth(b, (u, v) => [(u - 0.5) * 0.38, deck + 0.415 + Math.sin(u * Math.PI) * 0.1, 0.14 - v * 0.28], 6, 1, (i) => (i % 2 ? cream(b) : team(b)))));
    mast(b, -0.2, -0.47, deck, 1.0, 0.03);
    ladder(b, [0.1, deck, 0.02], [0.05, 0.66, -0.3], 0.05);
    b.move(0, deck, 0, () => pile(b, 0.24, 0.24, 0.5, 5, 1.05));
    sheaf(b, -0.26, deck, 0.24, 1, 0.7);
    b.move(0.68, 0, 0.12, () => b.turn(1.4, () => canoe(b, 0.56, 0.17, 0.085)));
    return b.build();
  }
  // Trois étals en arc : le poisson, les coquillages, le roseau.
  stall(b, places[0][0], places[0][1], places[0][2], deck, 0.36, () => {
    for (let k = 0; k < 6; k++) fish(b, -0.12 + k * 0.048, 0.018, 0.01 + (k % 2) * 0.01, 0.95, k % 3 === 1 ? '#dd9a72' : '#a9c6d3', true, 0.15);
    pole(b, [-0.18, 0.2, 0.09], [0.18, 0.2, 0.09], 0.008, WET, { around: 4 });
    for (let k = 0; k < 4; k++) fish(b, -0.12 + k * 0.08, 0.135, 0.09, 0.85, k % 2 ? '#a9c6d3' : '#dd9a72');
  });
  stall(b, places[1][0], places[1][1], places[1][2], deck, 0.38, () => {
    for (let k = 0; k < 4; k++) shells(b, [-0.15 + k * 0.08, 0.2, 0.095], [-0.09 + k * 0.08, 0.2, 0.095], 4, 0.1, 0.015);
    pole(b, [-0.19, 0.205, 0.095], [0.19, 0.205, 0.095], 0.008, WET, { around: 4 });
    for (const [x, c] of [[-0.12, '#ffe2cc'], [0.13, '#f0c9b4']] as const) b.move(x, 0, 0.01, () => b.size(0.6, 0.6, 0.6, () => basket(b, 0, 0, 1, c, 0)));
    // Les bâtons de compte, encochés.
    for (let k = 0; k < 4; k++) b.use(k % 2 ? BONE : '#c79a66', { vary: 0.04, snow: 0.2 }).move(-0.035 + k * 0.024, 0, 0.0, () => b.turn(0.1 * k, () => b.box(0.013, 0.014, 0.11, { bevel: 0 })));
  });
  stall(b, places[2][0], places[2][1], places[2][2], deck, 0.36, () => {
    for (let k = 0; k < 3; k++) sheaf(b, -0.1 + k * 0.075, 0, 0.0, 0.52, 0.05 * k);
    b.move(0.12, 0, 0.02, () => b.size(0.62, 0.62, 0.62, () => basket(b, 0, 0, 1.1, '#e8c98a', 0, 0)));
  });
  // La grande balance, au bord de la place : la tourbe contre les coquillages.
  b.move(0.27, deck, 0.2, () => b.turn(-0.5, () => {
    pole(b, [0, -0.05, 0], [0, 0.4, 0], 0.018, WET_DARK, { around: 6 });
    pole(b, [-0.16, 0.37, 0.022], [0.16, 0.41, 0.022], 0.012, '#c79a66', { around: 5, both: true });
    knot(b, 0, 0.39, 0.02, 0.026);
    for (const [s, y] of [[-1, 0.13], [1, 0.17]]) {
      for (let k = 0; k < 3; k++) b.use(ROPE, { vary: 0 }).tube([[s * 0.15, 0.39 + s * 0.018, 0.022], [s * 0.15 + Math.sin(k * 2.1) * 0.055, y, 0.022 + Math.cos(k * 2.1) * 0.055]], 0.004, 3);
      b.use(OSIER[1], { vary: 0.04, snow: 0.3 }).move(s * 0.15, y - 0.018, 0.022, () => b.lathe([[0.035, 0], [0.064, 0.02], [0.056, 0.022], [0, 0.01]], 9));
      for (let k = 0; k < 4; k++) b.use(s < 0 ? PEAT[1] : '#ffe9d6', { vary: 0.05, snow: 0.2 }).move(s * 0.15 + Math.cos(k * 1.6) * 0.024, y + 0.012, 0.022 + Math.sin(k * 1.6) * 0.024, () => b.ball(0.02, 0.017, 0.02, { detail: 0 }));
    }
  }));
  // Le mât, son fanion, les guirlandes de coquillages qui descendent vers les étals.
  mast(b, -0.2, -0.5, -0.2, 1.12, 0.036);
  pennon(b, [-0.2, 1.08, -0.5], 0.42, 0.014, 0.4);
  shells(b, [-0.2, 1.0, -0.48], [-0.46, 0.65, -0.02], 11, 0.05, 0.022);
  shells(b, [-0.18, 1.0, -0.48], [0.5, 0.65, -0.02], 15, 0.05, 0.022);
  // Les ballots prêts à partir.
  for (const [x, y, z, a, s] of [[-0.42, 0, 0.14, 1.2, 1.1], [-0.3, 0, 0.3, 0.5, 1.05], [-0.43, 0, 0.28, 0.8, 0.95], [-0.38, 0.105, 0.21, 0.9, 0.9]]) bale(b, x, deck + y, z, a, s);
  jar(b, 0.4, 0.3, 0.9, CLAY, deck);
  // Les pirogues amarrées, chacune sa charge : la tourbe, le poisson, le roseau.
  boats.forEach(([x, z, a], k) => {
    b.move(x, 0, z, () => b.turn(a, () => {
      canoe(b, 0.6, 0.17, 0.09, { band: true });
      if (k === 0) { peat(b, -0.06, 0.05, 0.018, 0, 3, 3, 0.85); peat(b, 0.1, 0.05, 0, 1.571, 1, 3, 0.85); }
      if (k === 1) for (const [q, c] of [[-0.14, '#a9c6d3'], [0, '#dd9a72'], [0.14, '#a9c6d3']] as const) basket(b, q, 0, 0.62, c, 0.05, 7);
      if (k === 2) for (const [q, y] of [[-0.03, 0.05], [0.03, 0.05], [0, 0.09]]) sheaf(b, 0, y, q, 0.8, 1.571);
    }));
    const m = Math.hypot(x, z);
    line(b, [(x / m) * 0.57, 0.2, (z / m) * 0.57], [x * 0.93, 0.09, z * 0.93], 0.02);
  });
  for (const [u, s] of [[0.07, 0.8], [0.16, 0.9], [0.33, 1], [0.62, 1.05], [0.9, 0.85]]) { const [x, z] = ring(0, 0, 0.73)(u); rush(b, x, z, s); }
  pads(b, 0.38, 0.6, 3, true);
  pads(b, -0.4, 0.6, 4);
  return b.build();
};

const STAGED = { hearth, store, workshop, smelter, camp, barracks, tower, market } as const;

export const MARSH: Record<string, () => MeshData> = Object.fromEntries(
  Object.entries(STAGED).flatMap(([name, make]) => [[`make:${name}.marsh0`, () => make(2)], [`site:${name}.marsh0`, () => make(0)], [`site:${name}.marsh1`, () => make(1)]]),
);
