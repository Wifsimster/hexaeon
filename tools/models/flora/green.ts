import { clamp, cross, dice, dot, lerp, smoothstep, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type MeshData } from '../lib/engine/mesh.ts';

/**
 * La flore de la prairie et de la forêt : les grands arbres, les buissons à baies, les fleurs des prés, le sous-bois.
 * Ce qui prend la teinte du terrain (cimes, buissons, fougères) est presque blanc avec `tint` ; le reste a ses vraies couleurs.
 */

const TAU = Math.PI * 2;
/** L'angle d'une feuille à la suivante : rien ne s'aligne. */
const GOLDEN = 2.39996;

const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));

/** Vrai quand on fabrique la version allégée : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length < 40;

const times = (hex: string, k: number): Vec3 => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Vec3;
const blend = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const along = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
/** Le point à `r` du milieu, dans la direction `a`. */
const polar = (a: number, r: number, y = 0): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** Repasse un modèle fini : `brush` rend la couleur et la normale de chaque point. */
function retouch(m: MeshData, brush: (p: Vec3, c: Vec3, n: Vec3, k: number) => { c?: Vec3; n?: Vec3 }): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    const three = (a: ArrayLike<number>, at: number, by = 1): Vec3 => [a[at] / by, a[at + 1] / by, a[at + 2] / by];
    const { c, n } = brush(three(m.pos, k * 3), three(m.col, k * 4), three(m.nrm, k * 4, 127), k);
    for (let i = 0; i < 3; i++) {
      if (c) m.col[k * 4 + i] = clamp(Math.round(c[i]), 0, 255);
      if (n) m.nrm[k * 4 + i] = Math.round(n[i] * 127);
    }
  }
  return m;
}

// ------------------------------------------------------------- gestes

/** Une facette tournée vers `out`, et son envers si on peut le voir. */
function flap(b: Builder, ring: readonly Vec3[], out: Vec3, light = 1, both = false): void {
  const n = cross(sub(ring[1], ring[0]), sub(ring[2], ring[0]));
  const front = dot(n, out) < 0 ? [...ring].reverse() : ring;
  b.face(front, light);
  if (both) b.face([...front].reverse(), light * 0.84);
}

/** Une feuille ou un pétale : pliée sur sa nervure, large à `belly` de sa longueur. */
function petal(b: Builder, at: Vec3, dir: Vec3, long: number, wide: number, up: Vec3, o: { light?: number; both?: boolean; sag?: number; belly?: number; fold?: number } = {}): void {
  const { light = 1, both = false, sag = 0, belly = 0.45, fold = 0.12 } = o;
  const d = unit(dir);
  const side = unit(cross(up, d));
  const face = cross(d, side);
  const mid = along(along(at, d, long * belly), face, wide * fold);
  const tip: Vec3 = [at[0] + d[0] * long, at[1] + d[1] * long - sag, at[2] + d[2] * long];
  flap(b, [at, along(mid, side, wide / 2), tip], up, light, both);
  flap(b, [at, along(mid, side, -wide / 2), tip], up, light * 0.93, both);
}

/** Une fronde : une nervure, et des dents de chaque côté. */
function frond(b: Builder, spine: readonly Vec3[], width: (f: number) => number, light: (f: number) => number, o: { sweep?: number; sag?: number; both?: boolean } = {}): void {
  const { sweep = 0.5, sag = 0.12, both = false } = o;
  const n = spine.length - 1;
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n;
    const d = unit(sub(spine[k + 1], spine[k]));
    const side = unit(cross([0, 1, 0], d));
    const up = cross(d, side);
    for (const s of [-1, 1]) {
      const w = width(f);
      const tip = along(along(along(spine[k], sub(spine[k + 1], spine[k]), 0.5), side, s * w), d, w * sweep);
      flap(b, [spine[k], spine[k + 1], [tip[0], tip[1] - w * sag, tip[2]]], up, light(f) * (s > 0 ? 1.04 : 0.94), both);
    }
  }
}

/** Dessine au bout d'une tige : le haut du dessin suit la tige, penchée de `tilt` vers `yaw`. */
const poise = (b: Builder, p: Vec3, yaw: number, tilt: number, draw: () => void): void => void b.move(...p, () => b.turn(yaw, () => b.pitch(tilt, draw)));

/** Une tige courbe du sol jusqu'à `top`. */
const stem = (b: Builder, foot: Vec3, top: Vec3, r = 0.006, bend = 0.35): void => {
  if (far()) b.tube([foot, top], r, 3);
  else b.tube([foot, [lerp(foot[0], top[0], bend), lerp(foot[1], top[1], 0.55), lerp(foot[2], top[2], bend)], top], [r * 1.25, r, r * 0.8], 3);
};

/** Une perle : une baie, un bouton. */
const bead = (b: Builder, p: Vec3, r: number, tall = 1): void => void b.move(...p, () => {
  if (far()) b.lathe([[0, -r * tall], [r, 0], [0, r * tall]], 4);
  else b.ball(r, r * tall, r, { detail: 0 });
});

// ---------------------------------------------------------- feuillages

export type Lobe = readonly [x: number, y: number, z: number, r: number, squash: number];

interface Leafage {
  seed: number;
  leaves: number;
  size: number;
  sway: number;
  wide?: number;
  /** De combien les feuilles se redressent. */
  lift?: number;
  /** Jusqu'où elles descendent sous chaque boule : -1, tout autour. */
  under?: number;
  /** L'ombre du cœur, le bas de la cime, son sommet. */
  hues?: readonly [heart: string, cool: string, warm: string];
  tint?: 0 | 1;
  /** En dessous de cette taille, une boule se contente de vingt facettes. */
  fine?: number;
}

/** Une cime : des boules sombres, couvertes de feuilles posées comme des écailles, plus claires vers le ciel. */
export function foliage(b: Builder, lobes: readonly Lobe[], o: Leafage): void {
  const { leaves, size, sway, wide = 0.36, lift = 0.3, under = -0.6, hues = ['#7f8f78', '#bcd6dc', '#fffde0'], tint = 1, fine = 0.12 } = o;
  const [heart, cool, warm] = hues;
  const lite = far();
  const r = dice(o.seed);
  const low = Math.min(...lobes.map(([, y, , rad, q]) => y - rad * q));
  const high = Math.max(...lobes.map(([, y, , rad, q]) => y + rad * q));
  const area = lobes.reduce((s, l) => s + l[3] * l[3], 0);
  lobes.forEach(([x, y, z, rad, q], i) => {
    const k = rad * (lite ? 0.94 : 0.87);
    b.use(heart, { tint, sway: sway * 0.8, vary: 0.04, snow: 0.6 }).move(x, y, z, () => b.turn(i * 1.7, () => b.ball(k, k * q, k, { detail: lite || rad < fine ? 0 : 1, flat: true, rough: 0.05, under: 0.55, light: 0.86 + 0.2 * ((y - low) / (high - low)) })));
  });
  lobes.forEach(([x, y, z, rad, q], i) => {
    const n = Math.round((leaves * rad * rad) / area);
    for (let k = 0; k < n; k++) {
      const up = clamp(1 - ((k + 0.5) / n) * (1 - under) + ((r() - 0.5) * 1.6) / n, -1, 1);
      const a = k * GOLDEN + i + (r() - 0.5) * 0.35;
      const flat = Math.sqrt(1 - up * up);
      const [twist, raise, long, luck] = [r(), r(), size * (0.72 + r() * 0.56), r()];
      const out: Vec3 = [Math.sin(a) * flat, up, Math.cos(a) * flat];
      const at: Vec3 = [x + out[0] * rad * 0.93, y + out[1] * rad * q * 0.93, z + out[2] * rad * 0.93];
      const hidden = lobes.some(([u, v, w, s, p], j) => j !== i && ((at[0] - u) / s) ** 2 + ((at[1] - v) / (s * p)) ** 2 + ((at[2] - w) / s) ** 2 < 0.62);
      if (hidden || (lite && k % 2)) continue;
      // Vers le bas de la boule, plus ou moins ; au sommet, dans tous les sens.
      const down: Vec3 = [Math.sin(a) * up, -flat, Math.cos(a) * up];
      const turn = (twist - 0.5) * (up > 0.8 ? TAU : 2.5);
      const dir = along(along(along([0, 0, 0], down, Math.cos(turn)), cross(out, down), Math.sin(turn)), out, 0.08 + raise * lift * 2);
      const span = long * (lite ? 1.4 : 1);
      const h = (at[1] - low) / (high - low);
      b.use(mix(cool, warm, clamp(h * 0.6 + up * 0.45 + 0.08, 0, 1)), { tint, sway: sway * (0.85 + 0.3 * h), vary: 0.05, snow: 0.95 });
      // Centrée sur son point : le sommet d'une boule ne reste pas nu.
      petal(b, along(at, dir, -0.36 * span), dir, span, span * wide * 2, out, { light: 0.66 + 0.22 * h + 0.2 * up + (luck - 0.5) * 0.2, both: raise > 0.8 && !lite, sag: long * 0.12, fold: 0.16 });
    }
  });
}

/** Éclaire une cime d'un seul tenant : les normales suivent les boules, et ce qui est enfoui s'assombrit. */
function rounded(m: MeshData, lobes: readonly Lobe[], soft = 0.68): MeshData {
  const heart = lobes.reduce<Vec3>((s, l) => along(s, [l[0], l[1], l[2]], 1 / lobes.length), [0, 0, 0]);
  return retouch(m, (p, c, n) => {
    const [out, deep] = lobes.reduce<readonly [Vec3, number]>((best, [x, y, z, r, q]) => {
      const d: Vec3 = [(p[0] - x) / r, (p[1] - y) / (r * q), (p[2] - z) / r];
      const l = Math.hypot(...d);
      return l < best[1] ? [d, l] : best;
    }, [[0, 1, 0], 9]);
    const whole = unit(sub(p, heart));
    const round = unit([out[0] + whole[0] * 0.5, out[1] + whole[1] * 0.5 + 0.16, out[2] + whole[2] * 0.5]);
    return { c: blend([0, 0, 0], c, lerp(0.8, 1.06, smoothstep(0.84, 1.12, deep))), n: unit(blend(n, round, soft)) };
  });
}

// ------------------------------------------------------------- troncs

interface Bole {
  /** Le fil du tronc, de 0 au sol à 1 en haut, et sa grosseur. */
  at: (f: number) => Vec3;
  wide: (f: number) => number;
  rings: readonly number[];
  bark: readonly [ridge: string, furrow: string];
  ribs?: number;
  twist?: number;
  /** Le pied : combien de racines, et de combien elles s'écartent. */
  toes?: number;
  flare?: number;
  sway?: number;
}

/** Un tronc : des côtes d'écorce qui tournent un peu, et un pied qui s'ouvre en racines. */
function bole(b: Builder, o: Bole): void {
  const { at, wide, rings, bark, ribs = 6, twist = 0.5, toes = 5, flare = 0.9, sway = 0 } = o;
  const lite = far();
  const n = lite ? ribs : ribs * 2;
  const rows = (lite ? rings.filter((_, k) => k % 2 === 0 || k === rings.length - 1) : rings).map((f) => Array.from({ length: n }, (_, s): Vec3 => {
    const a = (s / n) * TAU + twist * f;
    const foot = flare * (1 - clamp(f / 0.2, 0, 1)) ** 2 * (0.45 + 0.55 * Math.cos(toes * a + 1));
    const r = wide(f) * (s % 2 && !lite ? 0.86 : 1) * (1 + foot);
    const [x, y, z] = at(f);
    return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
  }));
  b.use(bark[0], { sway, snow: 0.5 });
  for (let k = 1; k < rows.length; k++) {
    for (let s = 0; s < n; s++) {
      const t = (s + 1) % n;
      const tone = mix(bark[0], bark[1], s % 2 ? 0.15 : 0.7);
      b.face([rows[k - 1][s], rows[k - 1][t], rows[k][t], rows[k][s]], 1, times(tone, 0.92 + b.random() * 0.16));
    }
  }
}

/** Des racines qui sortent du pied et replongent. */
function roots(b: Builder, n: number, girth: number, reach: number, color: string, seed: number): void {
  const r = dice(seed);
  for (let k = 0; k < n; k++) {
    const a = ((k + r() * 0.6) / n) * TAU;
    const long = reach * (0.75 + r() * 0.5);
    const swerve = (r() - 0.5) * 0.7;
    b.use(color, { vary: 0.08, snow: 0.6 }).tube([polar(a, girth * 0.7, girth * 0.95), polar(a + swerve * 0.3, long * 0.55, 0.035 + r() * 0.015), polar(a + swerve, long, -0.06)], [girth * 0.5, girth * 0.36, girth * 0.12], 5);
  }
}

/** Une branche maîtresse, son coude, et une fourche. */
function limb(b: Builder, from: Vec3, to: Vec3, r: number, color: string, seed: number, sag = 0.1): void {
  const luck = dice(seed);
  const elbow: Vec3 = [lerp(from[0], to[0], 0.55) + (luck() - 0.5) * 0.08, lerp(from[1], to[1], 0.4) - sag * 0.3, lerp(from[2], to[2], 0.55) + (luck() - 0.5) * 0.08];
  b.use(color, { vary: 0.08, sway: 0.02, snow: 0.9 }).tube([from, elbow, to], [r, r * 0.72, r * 0.25], 5);
  const a = luck() * TAU;
  if (!far()) b.tube([elbow, [elbow[0] + Math.sin(a) * 0.14, elbow[1] + 0.13, elbow[2] + Math.cos(a) * 0.14]], [r * 0.45, r * 0.12], 4);
}

/** Du lierre qui grimpe autour d'un tronc, par la face `a`. */
function ivy(b: Builder, o: Bole, a: number, top: number, leaves: number, seed: number): void {
  const r = dice(seed);
  const on = (f: number, t: number, out = 1): Vec3 => {
    const [p, w] = [o.at(f), o.wide(f) * out * (1 + 0.5 * (1 - clamp(f / 0.16, 0, 1)) ** 2)];
    return [p[0] + Math.sin(t) * w, p[1], p[2] + Math.cos(t) * w];
  };
  const wind = (f: number): number => a + 1.5 * Math.sin((f / top) * 4.4) * (0.4 + 0.6 * (f / top));
  b.use('#6b5a3c', { snow: 0.3 }).tube([0, 0.25, 0.5, 0.75, 1].map((k) => on(k * top + 0.01, wind(k * top))), 0.009, 3);
  for (let k = 0; k < leaves; k++) {
    const f = 0.015 + (k / leaves) ** 0.9 * top;
    const t = wind(f) + (r() - 0.5) * (1.5 - (f / top) * 0.8);
    const out: Vec3 = [Math.sin(t), 0.35, Math.cos(t)];
    const s = 0.062 * (1.15 - 0.5 * (f / top)) * (0.8 + r() * 0.4);
    b.use(['#3d7434', '#4f8b3c', '#2f6230', '#69a348'][k % 4], { vary: 0.08, snow: 0.7 });
    petal(b, along(on(f, t, 1.06), [0, 1, 0], s * 0.4), [Math.sin(t) * 0.35 + (r() - 0.5), -1, Math.cos(t) * 0.35 + (r() - 0.5)], s, s * 1.05, out, { belly: 0.32, fold: 0.16 });
  }
}

/** De la mousse : elle prend le nord et ce qui regarde le ciel, jusqu'à `top`. `first` : seuls les premiers points en portent. */
const mossed = (m: MeshData, top: number, north = 2.6, much = 0.72, first = Infinity): MeshData =>
  retouch(m, (p, c, n, k) => {
    if (k >= first) return {};
    const side = n[0] * Math.sin(north) + n[2] * Math.cos(north);
    const patch = Math.sin(p[0] * 41 + p[1] * 17) * Math.sin(p[2] * 37 - p[1] * 23) * 0.22;
    const cover = smoothstep(0.75 - much, 1.35 - much, side * 0.7 + n[1] * 0.6 + patch) * (1 - smoothstep(top * 0.5, top, p[1] + patch * 0.3));
    return c[1] > c[0] * 1.15 ? {} : { c: blend(c, times('#487a34', 0.95 + patch), cover * much) };
  });

const cushion = (b: Builder, p: Vec3, r: number, hue = '#5f9038', fine = false): void => void b.use(hue, { vary: 0.09, snow: 1 }).move(...p, () => b.turn(p[0] * 40, () => b.ball(r, r * 0.42, r * 0.8, { detail: fine && !far() ? 1 : 0, flat: true, rough: 0.12, under: 0.7 })));

// -------------------------------------------------------------- chênes

interface Tree {
  lobes: readonly Lobe[];
  /** Où le tronc se divise, de combien il penche, et sa grosseur au pied. */
  fork: number;
  lean: readonly [number, number];
  girth: number;
}

const OAKS: readonly Tree[] = [
  // Le chêne des prés : rond, bien assis.
  { fork: 0.66, lean: [0.05, 0.02], girth: 0.085, lobes: [[0.0, 1.12, 0.0, 0.4, 0.86], [0.44, 0.93, 0.14, 0.29, 0.8], [0.12, 0.86, 0.45, 0.27, 0.8], [-0.4, 0.96, 0.25, 0.29, 0.8], [-0.36, 0.88, -0.26, 0.28, 0.8], [0.14, 0.92, -0.43, 0.29, 0.8], [0.1, 1.4, 0.04, 0.26, 0.84]] },
  // L'élancé : deux étages et un chapeau.
  { fork: 0.6, lean: [-0.06, 0.05], girth: 0.08, lobes: [[-0.02, 1.02, 0.02, 0.32, 0.9], [0.36, 0.83, 0.2, 0.27, 0.8], [-0.34, 0.86, 0.22, 0.26, 0.82], [-0.08, 0.84, -0.4, 0.28, 0.8], [0.28, 1.2, -0.12, 0.27, 0.84], [-0.24, 1.25, 0.06, 0.28, 0.84], [0.06, 1.53, 0.02, 0.24, 0.92]] },
  // Le vieux : large, en parasol, porté par trois bras.
  { fork: 0.5, lean: [0.08, -0.05], girth: 0.1, lobes: [[0.05, 1.12, 0.02, 0.37, 0.8], [0.52, 0.94, -0.08, 0.28, 0.76], [0.3, 0.84, 0.42, 0.27, 0.76], [-0.24, 0.9, 0.44, 0.27, 0.78], [-0.52, 1.0, 0.0, 0.29, 0.76], [-0.2, 0.86, -0.46, 0.28, 0.76], [0.26, 1.02, -0.42, 0.26, 0.76], [-0.16, 1.3, -0.04, 0.24, 0.8]] },
];

const oakCrown = (v: number): MeshData => {
  const b = new Builder(2011 + v);
  const { lobes } = OAKS[v];
  foliage(b, lobes, { seed: 2021 + v, leaves: [950, 950, 860][v], size: 0.138, sway: 0.13 });
  return rounded(b.build(0.5), lobes);
};

const BARK = ['#94704f', '#5b4230'] as const;
const oakTrunk = (v: number): MeshData => {
  const b = new Builder(2031 + v);
  const { lobes, fork, lean, girth } = OAKS[v];
  const tall = fork + 0.16;
  const o: Bole = {
    at: (f) => [lean[0] * Math.sin(f * 2.6), f * tall - (f === 0 ? 0.12 : 0), lean[1] * Math.sin(f * 3.4)],
    wide: (f) => girth * (1.18 - 0.42 * f),
    rings: [0, 0.03, 0.1, 0.22, 0.42, 0.68, 1], bark: BARK, ribs: 6, toes: 5, flare: 1.1, twist: v % 2 ? -0.7 : 0.7,
  };
  bole(b, o);
  roots(b, 5, girth, girth * 3.2, '#7d5c42', 2041 + v);
  lobes.forEach(([x, y, z], k) => limb(b, o.at(k ? 0.72 + (k % 3) * 0.1 : 0.97), [x, y, z], girth * (k ? 0.46 : 0.62), k % 2 ? '#7d5c42' : '#87644a', 2051 + v * 10 + k));
  // Un vieux nœud, creux comme une oreille.
  const [p, w] = [o.at(0.5), o.wide(0.5)];
  const t = 0.7 + v * 1.9;
  poise(b, [p[0] + Math.sin(t) * w * 0.86, p[1], p[2] + Math.cos(t) * w * 0.86], t, Math.PI / 2, () => {
    b.use('#a37f5c', { vary: 0.05 }).size(1, 1, 1.35, () => b.lathe([[0.036, 0], [0.026, 0.016], [0.018, 0.008]], 7));
    b.use('#3a281c', { snow: 0 }).size(1, 1, 1.35, () => b.move(0, 0.008, 0, () => b.lathe([[0.02, 0], [0, 0.001]], 7)));
  });
  if (v !== 1) ivy(b, o, v ? 5.2 : 1.1, v ? 0.78 : 0.62, far() ? 14 : 34, 2061 + v);
  for (const [a, r, s] of [[2.6, 1.7, 0.05], [3.4, 1.9, 0.038], [0.3, 1.8, 0.034]]) cushion(b, polar(a + v, girth * r, 0.03), s);
  return mossed(b.build(0.5), 0.42, 2.6 + v);
};

// ------------------------------------------------------------ bouleaux

const BIRCHES: readonly Tree[] = [
  { fork: 1.5, lean: [0.05, 0.03], girth: 0.047, lobes: [[0.02, 1.02, 0.0, 0.22, 1.15], [0.24, 0.86, 0.1, 0.18, 0.95], [-0.2, 0.92, 0.14, 0.19, 0.95], [-0.05, 0.82, -0.23, 0.18, 0.95], [0.17, 1.2, -0.1, 0.19, 1.0], [-0.14, 1.32, 0.06, 0.18, 1.05], [0.07, 1.55, 0.03, 0.17, 1.2], [0.03, 1.75, 0.0, 0.1, 1.25]] },
  { fork: 1.64, lean: [-0.06, 0.05], girth: 0.045, lobes: [[-0.02, 1.12, 0.02, 0.21, 1.2], [-0.23, 0.94, -0.06, 0.18, 0.95], [0.21, 0.98, -0.12, 0.18, 0.95], [0.06, 0.88, 0.24, 0.18, 0.95], [-0.16, 1.32, 0.12, 0.18, 1.0], [0.15, 1.42, 0.02, 0.18, 1.05], [-0.04, 1.66, -0.03, 0.16, 1.2], [-0.04, 1.89, -0.02, 0.09, 1.3]] },
  // Une cépée : trois troncs d'un seul pied.
  { fork: 1.34, lean: [0.0, 0.0], girth: 0.04, lobes: [[0.3, 1.0, 0.1, 0.21, 1.0], [0.36, 1.27, 0.12, 0.18, 1.15], [-0.27, 1.08, 0.17, 0.21, 1.0], [-0.31, 1.4, 0.2, 0.18, 1.2], [0.0, 1.22, -0.22, 0.23, 1.05], [0.02, 1.57, -0.25, 0.19, 1.2], [0.04, 1.06, 0.04, 0.2, 0.95], [0.03, 1.8, -0.26, 0.1, 1.2]] },
];

/** Des rameaux fins qui pendent sous la cime. */
function tresses(b: Builder, lobes: readonly Lobe[], n: number, seed: number): void {
  const r = dice(seed);
  for (let k = 0; k < n; k++) {
    const [x, y, z, rad, q] = lobes[k % (lobes.length - 1)];
    const a = Math.atan2(x, z) + (r() - 0.5) * 2.2 + (Math.hypot(x, z) < 0.1 ? k * 2 : 0);
    const [reach, from] = [rad * (0.86 + r() * 0.24), y - rad * q * (0.1 + r() * 0.3)];
    const drops = 3 + Math.floor(r() * 2);
    for (let s = 0; s < drops; s++) {
      const at: Vec3 = [x + Math.sin(a) * reach * (1 + s * 0.05), from - s * 0.062, z + Math.cos(a) * reach * (1 + s * 0.05)];
      b.use(mix('#cfe2cf', '#fffde0', clamp(at[1] - 0.6, 0, 1)), { tint: 1, vary: 0.08, snow: 0.7, sway: 0.2 + s * 0.02 });
      petal(b, at, [Math.sin(a) * 0.3 + (r() - 0.5) * 0.5, -1, Math.cos(a) * 0.3 + (r() - 0.5) * 0.5], 0.088, 0.06 - s * 0.006, [Math.sin(a), 0.3, Math.cos(a)], { light: 0.86 + r() * 0.14, both: true });
    }
  }
}

const birchCrown = (v: number): MeshData => {
  const b = new Builder(2111 + v);
  const { lobes } = BIRCHES[v];
  foliage(b, lobes, { seed: 2121 + v, leaves: 780, size: 0.094, wide: 0.37, sway: 0.17, lift: 0.4, under: -0.75 });
  tresses(b, lobes, far() ? 8 : 22, 2131 + v);
  return rounded(b.build(0.45), lobes, 0.6);
};

/** L'écorce du bouleau : blanche, rayée de tirets, fendue de noir au pied. */
function birchBark(b: Builder, o: Bole, seed: number): void {
  const r = dice(seed);
  bole(b, o);
  const mark = (f: number, a: number, w: number, h: number): void => {
    const [p, g] = [o.at(f), o.wide(f) * 1.07];
    const on = (t: number, y: number): Vec3 => [p[0] + Math.sin(t) * g, p[1] + y, p[2] + Math.cos(t) * g];
    const s = w / g;
    b.use('#3f3833', { snow: 0.2, vary: 0.12 });
    flap(b, [on(a - s, 0), on(a, -h), on(a + s, 0.004), on(a, h)], [Math.sin(a), 0, Math.cos(a)]);
  };
  for (let k = 0; k < (far() ? 7 : 20); k++) mark(0.07 + (k / 20) * 0.8, k * GOLDEN, 0.016 + r() * 0.012, 0.005 + r() * 0.004);
}

const BIRCH = ['#f4eee2', '#d9d1c2'] as const;
const birchTrunk = (v: number): MeshData => {
  const b = new Builder(2141 + v);
  const { lobes, fork, lean, girth } = BIRCHES[v];
  const rings = [0, 0.02, 0.07, 0.16, 0.34, 0.58, 0.8, 1];
  if (v < 2) {
    const o: Bole = { at: (f) => [lean[0] * Math.sin(f * 3.6), f * fork - (f === 0 ? 0.12 : 0), lean[1] * Math.sin(f * 4.4)], wide: (f) => girth * (1.12 - 0.86 * f), rings, bark: BIRCH, ribs: 4, toes: 4, flare: 1.0, twist: 0.4 };
    birchBark(b, o, 2151 + v);
    lobes.slice(1, -1).forEach(([x, y, z], k) => limb(b, o.at(clamp((y - 0.34) / fork, 0.3, 0.9)), [x, y, z], girth * 0.42, '#e6decf', 2161 + v * 10 + k));
  } else {
    // Chaque tronc rejoint ses deux boules.
    [[0.36, 1.27, 0.12], [-0.31, 1.4, 0.2], [0.03, 1.72, -0.26]].forEach(([x, y, z], k) => {
      const o: Bole = { at: (f) => [x * (0.1 + 0.9 * f ** 0.8), f * y - (f === 0 ? 0.12 : 0), z * (0.1 + 0.9 * f ** 0.8)], wide: (f) => girth * (1.1 - 0.8 * f), rings: [0, 0.03, 0.1, 0.3, 0.6, 1], bark: BIRCH, ribs: 3, toes: 3, flare: 0.8, twist: 0.5 };
      birchBark(b, o, 2171 + k);
      const [u, w, t] = lobes[[0, 2, 4][k]];
      limb(b, o.at(0.56), [u, w, t], girth * 0.4, '#e6decf', 2181 + k);
    });
    limb(b, [0.0, 0.4, 0.0], [0.04, 0.98, 0.02], girth * 0.5, '#e6decf', 2191);
  }
  roots(b, 4, girth * 1.2, 0.17, '#cfc6b6', 2195 + v);
  for (const [a, r, s] of [[2.4, 0.09, 0.04], [0.2, 0.1, 0.03]]) cushion(b, polar(a + v, r, 0.02), s, '#8fae48');
  // Le pied se crevasse de noir.
  return mossed(retouch(b.build(0.45), ([x, y, z], c) => (c[1] > c[0] * 1.1 ? {} : { c: blend(times('#544a42', 1), c, clamp(smoothstep(-0.02, 0.2, y + 0.07 * Math.sin(x * 90) * Math.sin(z * 80)), 0, 1)) })), 0.16, 2.4 + v);
};

// --------------------------------------------------------------- pins

export interface Spruce {
  seed: number;
  tall: number;
  /** Où commencent les branches, et jusqu'où elles vont. */
  low: number;
  reach: number;
  tiers: number;
  boughs: number;
  hues: readonly [heart: string, cool: string, warm: string];
  tint: 0 | 1;
}

/** Un épicéa : des étages de branches dentelées, qui retombent puis relèvent la pointe. */
export function spruce(b: Builder, o: Spruce): void {
  const { tall, low, reach, tiers, boughs, hues, tint } = o;
  const r = dice(o.seed);
  const lite = far();
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = lerp(low, tall - 0.14, f ** 0.92);
    const rad = reach * (1 - f) ** 0.86 + 0.075;
    const sway = 0.03 + f * 0.09;
    b.use(mix(hues[0], hues[1], f * 0.3), { tint, sway, vary: 0.05, snow: 0.1 }).move(0, y - rad * 0.3, 0, () => b.lathe([[rad * 0.62, 0], [0, 0.16 + rad * 0.55]], 7, { smooth: false, rough: 0.12, spin: t }));
    const n = Math.max(4, Math.round(lerp(boughs, 4.5, f) * (lite ? 0.7 : 1)));
    for (const row of [0, 1]) {
      for (let k = 0; k < n; k++) {
        const a = ((k + row * 0.5) / n) * TAU + t * 0.9 + (r() - 0.5) * 0.3;
        const long = rad * (row ? 0.74 : 1) * (0.82 + r() * 0.36);
        const lift = (row ? 0.09 : 0) + (r() - 0.5) * 0.04;
        const drop = long * (0.42 + r() * 0.16);
        const spine = (lite ? [0.1, 0.55, 1] : [0.12, 0.34, 0.52, 0.68, 0.82, 0.93, 1.03]).map((s): Vec3 => polar(a, long * s, y + lift + 0.05 * (1 - s) - drop * (s ** 1.2 - 0.3 * s ** 5)));
        b.use(mix(hues[1], hues[2], f * 0.6 + row * 0.25), { tint, sway, vary: 0.06, snow: 0.4 + row * 0.25 + r() * 0.35 });
        const wide = long * (lite ? 0.42 : 0.25) + 0.012;
        frond(b, spine, (s) => wide * (s < 0.2 ? 0.8 : 1.12 - s * 0.72), (s) => 0.62 + s * 0.44 + f * 0.14 + row * 0.08 + (r() - 0.5) * 0.06, { sweep: 0.95, sag: 0.3 });
      }
    }
  }
  b.use(hues[2], { tint, sway: 0.13, vary: 0.05, snow: 1 });
  for (let k = 0; k < 4; k++) petal(b, [0, tall - 0.13, 0], [Math.sin(k * 1.6) * 0.26, 1, Math.cos(k * 1.6) * 0.26], 0.15, 0.07, polar(k * 1.6, 1, 0.3), { both: true, light: 0.95 });
}
/** Éclaire un épicéa : chaque branche regarde vers le dehors et vers le ciel. */
export const lofty = (m: MeshData): MeshData => retouch(m, ([x, , z], _, n) => {
  const l = Math.hypot(x, z) || 1;
  return { n: unit(blend(n, unit([(x / l) * 0.62, 0.78, (z / l) * 0.62]), 0.6)) };
});

const cone = (b: Builder, p: Vec3): void => void b.use('#64442f', { vary: 0.1, sway: 0.05, snow: 0.4 }).move(...p, () => b.lathe([[0, -0.085], [0.024, -0.06], [0.026, -0.03], [0, 0]], 5, { smooth: false }));

const FIRS = [{ tall: 1.96, low: 0.4, reach: 0.56, tiers: 8, boughs: 12 }, { tall: 2.18, low: 0.34, reach: 0.5, tiers: 10, boughs: 11 }] as const;
/** Le pin à plateaux : un tronc roux et nu, des coussins d'aiguilles étagés. */
const SCOTS: Tree = { fork: 1.5, lean: [0.13, 0.06], girth: 0.075, lobes: [[0.42, 0.9, 0.14, 0.25, 0.56], [-0.37, 1.02, 0.2, 0.27, 0.56], [0.0, 1.06, -0.38, 0.26, 0.56], [0.14, 1.2, 0.36, 0.23, 0.56], [0.35, 1.34, -0.13, 0.26, 0.6], [-0.13, 1.46, 0.08, 0.27, 0.62], [0.13, 1.7, 0.0, 0.25, 0.7]] };

const pineCrown = (v: number): MeshData => {
  const b = new Builder(2211 + v);
  if (v === 2) {
    foliage(b, SCOTS.lobes, { seed: 2221, leaves: 830, size: 0.124, wide: 0.155, sway: 0.08, lift: 0.95, under: -0.35, hues: ['#849894', '#c4d8d4', '#fbfff4'] });
    return rounded(b.build(0.5), SCOTS.lobes, 0.62);
  }
  spruce(b, { seed: 2231 + v, ...FIRS[v], hues: ['#76837e', '#d2e4e0', '#fffff0'], tint: 1 });
  if (!far()) for (const [a, y, r] of [[0.6, 1.36, 0.22], [2.7, 1.14, 0.29], [4.6, 1.44, 0.19]]) cone(b, polar(a + v, r, y + v * 0.12));
  return lofty(b.build(0.45));
};

const pineTrunk = (v: number): MeshData => {
  const b = new Builder(2241 + v);
  const r = dice(2251 + v);
  if (v === 2) {
    const { lobes, fork, lean, girth } = SCOTS;
    const o: Bole = { at: (f) => [lean[0] * Math.sin(f * 3.4) * f, f * fork - (f === 0 ? 0.12 : 0), lean[1] * Math.sin(f * 4)], wide: (f) => girth * (1.1 - 0.62 * f), rings: [0, 0.03, 0.09, 0.22, 0.42, 0.66, 1], bark: ['#b57850', '#7f4c34'], ribs: 5, toes: 5, flare: 0.9, twist: 0.9 };
    bole(b, o);
    lobes.forEach(([x, y, z], k) => limb(b, o.at(clamp((y - 0.16) / fork, 0, 0.98)), [x, y - 0.03, z], girth * 0.44, k % 2 ? '#a86a45' : '#9a5f40', 2261 + k));
    roots(b, 5, girth, 0.22, '#7b5540', 2271);
    for (const [a, d, s] of [[2.7, 0.13, 0.045], [0.6, 0.14, 0.036]]) cushion(b, polar(a, d, 0.02), s);
    // Gris et rugueux au pied, roux en montant.
    return mossed(retouch(b.build(0.5), ([, y], c) => (c[1] > c[0] ? {} : { c: blend(times('#6d5a4c', c[0] / 170), c, smoothstep(0.1, 0.6, y)) })), 0.3);
  }
  const { tall, low } = FIRS[v];
  const o: Bole = { at: (f) => [0.015 * Math.sin(f * 7 + v), f * (tall - 0.7) - (f === 0 ? 0.12 : 0), 0.012 * Math.sin(f * 6)], wide: (f) => 0.074 * (1.1 - 0.72 * f), rings: [0, 0.04, 0.12, 0.26, 0.5, 1], bark: ['#8d6a50', '#59402f'], ribs: 5, toes: 5, flare: 1.0, twist: 0.3 };
  bole(b, o);
  roots(b, 5, 0.075, 0.24, '#745541', 2281 + v);
  // Les branches basses, mortes, cassées court.
  for (let k = 0; k < 6; k++) {
    const [a, y] = [k * GOLDEN, low * (0.55 + k * 0.09)];
    b.use('#7d6656', { vary: 0.1, snow: 0.9 }).tube([polar(a, 0.04, y), polar(a + 0.2, 0.14 + r() * 0.1, y - 0.02 + r() * 0.03)], [0.014, 0.005], 4);
  }
  for (const [a, d, s] of [[2.7, 0.13, 0.045], [3.5, 0.17, 0.034], [0.4, 0.14, 0.03]]) cushion(b, polar(a + v, d, 0.02), s);
  return mossed(b.build(0.5), 0.4, 2.7 + v);
};

// ----------------------------------------------------- buissons et baies

const BUSHES: ReadonlyArray<readonly Lobe[]> = [
  [[0.0, 0.22, 0.0, 0.225, 0.92], [0.22, 0.15, 0.1, 0.185, 0.9], [-0.2, 0.17, 0.12, 0.185, 0.9], [-0.13, 0.15, -0.19, 0.185, 0.9], [0.16, 0.16, -0.18, 0.175, 0.9]],
  [[-0.02, 0.22, 0.01, 0.22, 0.92], [0.21, 0.17, 0.04, 0.185, 0.9], [0.05, 0.14, 0.21, 0.185, 0.9], [-0.22, 0.15, 0.03, 0.185, 0.9], [-0.02, 0.17, -0.21, 0.19, 0.9]],
];
const bush = (v: number): MeshData => {
  const b = new Builder(2311 + v);
  foliage(b, BUSHES[v], { seed: 2321 + v, leaves: 480, size: 0.09, wide: 0.36, sway: 0.09, lift: 0.4, under: -0.45 });
  return rounded(b.build(0.45), BUSHES[v]);
};

/** Une poignée de baies sur les quatre qu'un buisson peut porter : trois grappes, posées là où les deux buissons ont la même épaisseur. */
const BUNCHES: ReadonlyArray<ReadonlyArray<readonly [a: number, up: number, far: number]>> = [
  [[0.1, 0.75, 0.278], [1.0, 0.6, 0.305], [1.4, 0.2, 0.401]],
  [[1.9, 0.2, 0.338], [2.8, 0.3, 0.357], [2.25, 0.72, 0.268]],
  [[4.3, 0.2, 0.331], [3.5, 0.3, 0.382], [3.8, 0.75, 0.278]],
  [[4.9, 0.45, 0.356], [5.9, 0.2, 0.31], [5.3, 0.77, 0.286]],
];
const berries = (k: number): MeshData => {
  const b = new Builder(2331 + k);
  const r = dice(2341 + k);
  // De loin, elles grossissent : on doit toujours voir où l'on mange.
  const plump = far() ? 0.046 : 0.035;
  for (const [a, up, long] of BUNCHES[k]) {
    const flat = Math.sqrt(1 - up * up);
    const out: Vec3 = [Math.sin(a) * flat, up, Math.cos(a) * flat];
    const at = along([0, 0.13, 0], out, long + 0.012);
    for (let i = 0; i < 3; i++) {
      const t = i * 2.4 + r();
      const p: Vec3 = i ? [at[0] + Math.sin(t) * 0.04, at[1] - 0.012 - r() * 0.02, at[2] + Math.cos(t) * 0.04] : along(at, out, 0.016);
      b.use(['#e8284c', '#c91a40', '#ee3f5a'][i], { sway: 0.05, snow: 0.2, vary: 0.08 }).move(...p, () => b.ball(plump - i * 0.002, plump - i * 0.002, plump - i * 0.002, { detail: 1, under: 0.7 }));
      if (far()) continue;
      b.use('#ffd9de', { sway: 0.05, snow: 0 });
      flap(b, [[p[0] + 0.004, p[1] + 0.034, p[2] + 0.002], [p[0] + 0.02, p[1] + 0.03, p[2] + 0.006], [p[0] + 0.012, p[1] + 0.03, p[2] + 0.018]], [0.3, 1, 0.3]);
    }
  }
  return b.build(0);
};

// ----------------------------------------------------------- fougères

/** Une fronde en arc, posée à `foot`, vers `a`. */
function arch(b: Builder, foot: Vec3, a: number, long: number, high: number, wide: number, steps: number, light = 1): void {
  const spine = Array.from({ length: steps + 1 }, (_, k): Vec3 => {
    const t = k / steps;
    return along(foot, polar(a + t * t * 0.25, long * t, high * (2.7 * t - 2.35 * t * t)), 1);
  });
  frond(b, spine, (f) => wide * Math.sin(Math.PI * (0.14 + f * 0.82)) ** 0.8, (f) => light * (0.76 + f * 0.32), { sweep: 0.3, sag: 0.25, both: true });
}

/** Une crosse : la jeune fronde encore roulée. */
function crosier(b: Builder, foot: Vec3, a: number, high: number): void {
  const points = [[0, 0], [0.006, 0.5], [0.014, 0.86], [0.03, 1], [0.047, 0.93], [0.044, 0.8], [0.03, 0.82]].map(([d, h]) => along(foot, polar(a, d, h * high), 1));
  b.tube(points, [0.011, 0.01, 0.01, 0.011, 0.012, 0.011, 0.007], 4);
}

const fern = (): MeshData => {
  const b = new Builder(2411);
  const r = dice(2421);
  const n = far() ? 6 : 9;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU * 2 + (r() - 0.5) * 0.4;
    const inner = k >= n / 2;
    b.use(inner ? '#fffbd2' : ['#f0f8e4', '#e0f0da', '#fbffe4'][k % 3], { tint: 1, vary: 0.05, sway: 0.13, snow: 0.8 });
    arch(b, polar(a, 0.012), a, (inner ? 0.2 : 0.265) * (0.9 + r() * 0.2), (inner ? 0.24 : 0.17) * (0.9 + r() * 0.2), far() ? 0.056 : 0.05, far() ? 5 : 10, inner ? 1.06 : 0.96);
  }
  b.use('#fff0b0', { tint: 1, vary: 0.06, sway: 0.1, snow: 0.5 });
  for (const [x, z, a, h] of [[0.014, 0.022, 0.6, 0.17], [-0.02, 0.0, 3.4, 0.135], [0.012, -0.024, 5.1, 0.11]]) crosier(b, [x, 0, z], a, h);
  return retouch(b.build(0.25), (_, _c, n) => ({ n: unit([n[0], n[1] + 0.9, n[2]]) }));
};

// ------------------------------------------------------ fleurs des prés

type Sprig = readonly [x: number, z: number, h: number, yaw: number, tilt: number];
const SOFT = { sway: 0.25, snow: 0.2 } as const;

/** Une rosette au pied : des feuilles couchées tout autour. */
function rosette(b: Builder, p: Vec3, n: number, long: number, wide: number, hues: readonly string[], rise = 0.4, seed = 1): void {
  const r = dice(seed);
  for (let k = 0; k < n; k++) {
    const a = k * GOLDEN + r();
    b.use(hues[k % hues.length], { sway: 0.1, snow: 0.4, vary: 0.07 });
    petal(b, along(p, polar(a, 0.012), 1), polar(a, 1, rise * (0.7 + r() * 0.6)), long * (0.75 + r() * 0.45), wide, [-Math.sin(a) * 0.3, 1, -Math.cos(a) * 0.3], { both: true, sag: long * 0.14 });
  }
}

/** Chaque tige, puis sa fleur au bout. */
function posy(b: Builder, sprigs: readonly Sprig[], green: string, flower: (k: number) => void, r = 0.006): void {
  sprigs.forEach(([x, z, h, yaw, tilt], k) => {
    const top: Vec3 = [x, h, z];
    b.use(green, SOFT);
    stem(b, [x * 0.45, -0.02, z * 0.45], top, r);
    poise(b, top, yaw, tilt, () => flower(k));
  });
}

/** Une couronne de pétales. */
function ring(b: Builder, n: number, long: number, wide: number, rise: number, o: { from?: number; y?: number; spin?: number; both?: boolean; belly?: number; sag?: number; fold?: number } = {}): void {
  const { from = 0.006, y = 0, spin = 0, both = false, belly = 0.62, sag = 0, fold = 0.1 } = o;
  for (let k = 0; k < n; k++) {
    const a = spin + (k / n) * TAU;
    petal(b, polar(a, from, y), polar(a, 1, rise), long, wide, polar(a, -Math.min(0.9, rise), 1), { both, belly, sag, fold, light: 0.97 + b.random() * 0.06 });
  }
}
const calyx = (b: Builder, r: number, h: number, hue: string): void => void b.use(hue, SOFT).lathe(far() ? [[0, -h], [r, 0]] : [[0, -h], [r, -h * 0.2], [r * 0.7, h * 0.1]], far() ? 4 : 5);

/** La marguerite : douze pétales blancs, un cœur d'or bombé. */
const daisy = (): MeshData => {
  const b = new Builder(2511);
  const lite = far();
  posy(b, [[0.03, 0.06, 0.19, 0.3, 0.3], [-0.1, 0.02, 0.165, 5.0, 0.36], [0.115, -0.04, 0.17, 1.8, 0.34], [-0.03, -0.12, 0.18, 3.4, 0.2], [-0.075, 0.13, 0.135, 5.8, 0.3], [0.13, 0.09, 0.125, 0.9, 0.24]], '#5f9440', (k) => {
    if (k === 5) {
      calyx(b, 0.014, 0.014, '#6fa548');
      b.use('#ffffff', SOFT);
      return ring(b, 5, 0.026, 0.016, 2.2, { both: true });
    }
    calyx(b, 0.018, 0.012, '#5f9440');
    b.use('#ffffff', { ...SOFT, vary: 0.02 });
    ring(b, lite ? 8 : 13, 0.05, lite ? 0.03 : 0.021, 0.16, { spin: k, belly: 0.72, sag: 0.005 });
    b.use('#ffc21c', { ...SOFT, snow: 0 }).move(0, 0.004, 0, () => b.ball(0.0185, 0.013, 0.0185, { detail: 0, under: 0.7 }));
  });
  rosette(b, [0, 0, 0], 9, 0.1, 0.034, ['#5c9138', '#74a845', '#4d8034'], 0.35, 2521);
  return b.build(0);
};

/** Le bouton d'or : une coupe vernie, des feuilles en patte d'oie. */
const buttercup = (): MeshData => {
  const b = new Builder(2512);
  posy(b, [[0.02, 0.07, 0.185, 0.2, 0.3], [-0.11, 0.0, 0.17, 4.8, 0.35], [0.12, 0.01, 0.175, 1.6, 0.32], [0.02, -0.13, 0.165, 3.1, 0.3], [-0.08, 0.13, 0.15, 5.7, 0.25], [0.13, 0.12, 0.13, 0.8, 0.3], [-0.12, -0.1, 0.135, 4.0, 0.3]], '#6a9c3e', (k) => {
    if (k > 5) {
      b.use('#e6dc2a', SOFT);
      return bead(b, [0, 0.006, 0], 0.013, 1.1);
    }
    calyx(b, 0.013, 0.01, '#8bb04a');
    b.use('#fbe000', { ...SOFT, vary: 0.05 });
    ring(b, 5, 0.041, 0.041, 0.62, { spin: k, both: true, belly: 0.68, from: 0.004, sag: -0.004, fold: 0.05 });
    b.use('#e8b800', { ...SOFT, snow: 0 });
    bead(b, [0, 0.013, 0], 0.012, 0.8);
  });
  for (let k = 0; k < (far() ? 4 : 7); k++) {
    const a = k * GOLDEN + 0.4;
    const [p, h] = [polar(a, 0.05 + (k % 3) * 0.02), 0.03 + (k % 2) * 0.02];
    b.use(['#5f9a38', '#78ad42', '#4f8733'][k % 3], { sway: 0.12, snow: 0.4, vary: 0.06 });
    for (const t of [-0.85, 0, 0.85]) petal(b, [p[0], h, p[2]], polar(a + t, 1, 0.2), 0.062 - Math.abs(t) * 0.012, 0.03, [0, 1, 0], { belly: 0.66, sag: 0.012 });
  }
  return b.build(0);
};

/** Le coquelicot : quatre pétales froissés, un cœur noir, des boutons velus qui baissent la tête. */
const poppy = (): MeshData => {
  const b = new Builder(2513);
  const r = dice(2523);
  const sprigs: readonly Sprig[] = [[0.02, 0.07, 0.158, 0.2, 0.36], [-0.115, -0.02, 0.145, 4.7, 0.42], [0.125, -0.03, 0.15, 1.8, 0.36], [-0.04, -0.13, 0.14, 3.6, 0.25], [0.1, 0.13, 0.13, 0.6, 0.3]];
  posy(b, sprigs, '#6f9a48', (k) => {
    // Chaque pétale est un éventail ondulé ; deux dessous, deux dessus.
    for (let p = 0; p < 4; p++) {
      const a = (p / 4) * TAU + k;
      const [long, lift] = [p % 2 ? 0.058 : 0.064, p % 2 ? 0.032 : 0.016];
      const rim = [-0.95, -0.35, 0.35, 0.95].map((t) => polar(a + t, long * (1 - 0.16 * t * t) * (0.94 + r() * 0.12), lift + (r() - 0.5) * 0.014));
      b.use(p % 2 ? '#f45c8a' : '#e44a78', { ...SOFT, vary: 0.05 });
      for (let i = 1; i < 4; i++) flap(b, [[0, 0, 0], rim[i - 1], rim[i]], [0, 1, 0], 1, true);
      b.use('#3a1a2c', SOFT);
      petal(b, polar(a, 0.004, 0.006 + lift * 0.12), polar(a, 1, lift * 13), 0.028, 0.026, [0, 1, 0], { belly: 0.6 });
    }
    b.use('#b9c97a', SOFT).move(0, 0.006, 0, () => b.lathe([[0.008, 0], [0.012, 0.012], [0, 0.017]], 6));
    b.use('#2a1722', SOFT);
    ring(b, 7, 0.024, 0.007, 0.5, { from: 0.008, y: 0.008 });
  });
  for (const [x, z, h, a] of [[-0.12, 0.1, 0.13, 5.4], [0.05, -0.05, 0.168, 2.4]]) {
    const top = polar(a, 0.03, h);
    b.use('#6f9a48', SOFT).tube([[x * 0.4, -0.02, z * 0.4], [x, h * 0.8, z], [x + top[0] * 0.5, h, z + top[2] * 0.5], [x + top[0], h - 0.025, z + top[2]]], 0.005, 3);
    b.use('#86a85a', SOFT);
    bead(b, [x + top[0], h - 0.04, z + top[2]], 0.014, 1.5);
  }
  // Des feuilles découpées comme des plumes.
  for (let k = 0; k < (far() ? 4 : 7); k++) {
    b.use(['#62944a', '#76a552', '#547f41'][k % 3], { sway: 0.12, snow: 0.4, vary: 0.06 });
    arch(b, [0, 0, 0], k * GOLDEN, 0.13 + r() * 0.03, 0.06, 0.03, 4, 1.05);
  }
  return b.build(0);
};

/** La lavande : un coussin gris-vert, et des épis violets serrés. */
const lavender = (): MeshData => {
  const b = new Builder(2514);
  const r = dice(2524);
  const n = far() ? 8 : 13;
  for (let k = 0; k < n; k++) {
    const a = k * GOLDEN;
    const lean = 0.045 + Math.sqrt(k / n) * 0.125;
    const h = 0.175 - lean * 0.35 + r() * 0.025;
    const top = polar(a, lean, h - 0.045);
    b.use('#8ea877', SOFT);
    stem(b, polar(a, lean * 0.3, -0.02), top, 0.0045);
    const d = 0.013;
    b.use(['#8a5fd0', '#9d74e0', '#7a50c2', '#ab88e8'][k % 4], { ...SOFT, vary: 0.07 });
    poise(b, top, a, 0.28, () => b.lathe([[0, -0.006], [d, 0.008], [d * 0.6, 0.024], [d * 1.02, 0.036], [0, 0.068]], 4, { smooth: false, spin: k }));
  }
  for (let k = 0; k < (far() ? 12 : 26); k++) {
    const a = k * GOLDEN + 1;
    b.use(['#8fae80', '#a3bd90', '#789a6c'][k % 3], { sway: 0.12, snow: 0.5, vary: 0.06 });
    petal(b, polar(a, 0.03 + (k % 5) * 0.012, 0.0), polar(a, 1, 1.4 - (k % 5) * 0.15), 0.082 + r() * 0.03, 0.02, polar(a, -1, 0.9), { both: true });
  }
  return b.build(0.2);
};

/** Le souci : trois rangs de pétales orange, une tête pleine. */
const marigold = (): MeshData => {
  const b = new Builder(2515);
  const lite = far();
  posy(b, [[0.03, 0.07, 0.18, 0.4, 0.32], [-0.11, 0.03, 0.155, 5.0, 0.38], [0.12, -0.03, 0.165, 1.8, 0.34], [-0.02, -0.12, 0.17, 3.2, 0.2], [0.11, 0.13, 0.12, 0.7, 0.3], [-0.12, -0.1, 0.12, 4.2, 0.3]], '#6c9a40', (k) => {
    calyx(b, 0.02, 0.018, '#7fa84a');
    if (k > 4) {
      b.use('#f08a10', SOFT);
      return ring(b, 6, 0.024, 0.014, 2.4, { both: true, from: 0.012 });
    }
    b.use('#ea5f00', { ...SOFT, vary: 0.05 });
    ring(b, lite ? 8 : 12, 0.044, lite ? 0.028 : 0.02, 0.12, { spin: k, belly: 0.74, from: 0.01 });
    b.use('#f47c00', { ...SOFT, vary: 0.05 });
    ring(b, lite ? 6 : 10, 0.033, 0.019, 0.5, { spin: k + 0.3, belly: 0.74, y: 0.005, from: 0.008 });
    if (!lite) ring(b.use('#f79a10', { ...SOFT, vary: 0.05 }), 7, 0.021, 0.016, 1.0, { spin: k + 0.1, belly: 0.7, y: 0.008, from: 0.004 });
    b.use('#b8541a', { ...SOFT, snow: 0 }).move(0, 0.012, 0, () => b.ball(0.01, 0.007, 0.01, { detail: 0 }));
  }, 0.0075);
  rosette(b, [0, 0, 0], 11, 0.115, 0.038, ['#6ea342', '#85b64f', '#5c8f3a'], 0.55, 2525);
  return b.build(0);
};

/** Le bleuet : des trompettes bleues dentelées autour d'un cœur violet, sur un bourgeon écailleux. */
const cornflower = (): MeshData => {
  const b = new Builder(2516);
  const lite = far();
  posy(b, [[0.02, 0.06, 0.158, 0.2, 0.3], [-0.11, 0.01, 0.145, 4.9, 0.36], [0.12, -0.01, 0.15, 1.7, 0.36], [-0.01, -0.125, 0.142, 3.2, 0.26], [-0.08, 0.135, 0.125, 5.7, 0.3], [0.12, 0.12, 0.125, 0.8, 0.3]], '#7f9f70', (k) => {
    b.use('#5f7d4c', SOFT).move(0, -0.008, 0, () => b.ball(0.0155, 0.02, 0.0155, { detail: 0, flat: true }));
    if (k > 4) return ring(b.use('#3f6fe0', SOFT), 5, 0.024, 0.012, 2.6, { both: true, y: 0.006 });
    const n = lite ? 6 : 9;
    for (let p = 0; p < n; p++) {
      // Une trompette : elle s'ouvre, et son bord est fendu.
      const a = (p / n) * TAU + k;
      const [root, notch] = [polar(a, 0.006, 0.01), polar(a, 0.044, 0.03)];
      const wing = (t: number, d: number): Vec3 => polar(a + t, d, 0.026);
      b.use(['#3f78ee', '#5a90f7', '#3366d8'][p % 3], { ...SOFT, vary: 0.05 });
      flap(b, [root, wing(-0.34, 0.056), notch], [0, 1, 0], 1, true);
      flap(b, [root, notch, wing(0.34, 0.056)], [0, 1, 0], 0.93, true);
    }
    b.use('#6a3fc0', { ...SOFT, vary: 0.1 });
    ring(b, lite ? 4 : 6, 0.026, 0.009, 1.7, { both: true, y: 0.01, spin: 0.4 });
  }, 0.0055);
  for (let k = 0; k < (lite ? 8 : 14); k++) {
    const a = k * GOLDEN + 0.8;
    b.use(['#8aa97c', '#779a6a', '#9dba8c'][k % 3], { sway: 0.14, snow: 0.4, vary: 0.05 });
    petal(b, polar(a, 0.02 + (k % 3) * 0.012), polar(a, 1, 1.5 - (k % 4) * 0.25), 0.1, 0.014, polar(a, -1, 0.8), { both: true, sag: 0.014 });
  }
  return b.build(0);
};

// -------------------------------------------------------- champignons

const amanita = (b: Builder, x: number, z: number, s: number, yaw: number, tilt: number): void => poise(b, [x, -0.01, z], yaw, tilt, () => b.size(s, s, s, () => {
  b.use('#f6ecd9', { snow: 0.2, vary: 0.03 }).lathe([[0.034, 0], [0.036, 0.014], [0.021, 0.03], [0.018, 0.085]], 6);
  // L'anneau, comme une jupe.
  b.use('#fffaf0', { snow: 0.2, vary: 0.02 }).move(0, 0.062, 0, () => b.lathe([[0.034, -0.012], [0.018, 0.004]], 7, { rough: 0.12 }));
  b.use('#efe0c4', { snow: 0 }).move(0, 0.082, 0, () => b.lathe([[0.064, 0.004], [0.016, -0.004]].reverse() as [number, number][], 9));
  const dome: ReadonlyArray<readonly [number, number]> = [[0.064, 0], [0.071, 0.012], [0.061, 0.034], [0.036, 0.052], [0, 0.058]];
  b.use('#df3a26', { snow: 0.9, vary: 0.04 }).move(0, 0.082, 0, () => b.lathe(dome, 10));
  b.use('#fff6e6', { snow: 0.6, vary: 0.02 });
  const warts = far() ? 4 : s > 0.8 ? 11 : 7;
  for (let k = 0; k < warts; k++) {
    const [a, f] = [k * GOLDEN, Math.sqrt((k + 0.3) / warts)];
    const y = 0.082 + 0.058 * Math.sqrt(1 - (f * 0.94) ** 2);
    poise(b, polar(a, f * 0.066, y - 0.002), a, f * 0.95, () => b.lathe([[0.0105 - f * 0.002, 0], [0, 0.007]], 5, { smooth: false }));
  }
}));

const girolle = (b: Builder, x: number, z: number, s: number, yaw: number, tilt: number): void => poise(b, [x, -0.008, z], yaw, tilt, () => b.size(s, s, s, () => {
  b.use('#eba126', { snow: 0.4, vary: 0.05 }).lathe([[0.01, 0], [0.014, 0.024], [0.04, 0.052]], 7, { rough: 0.06 });
  b.use('#ffc23a', { snow: 0.7, vary: 0.05 }).lathe([[0.04, 0.052], [0.034, 0.057], [0, 0.038]], 7, { rough: 0.06 });
}));

/** Une famille d'amanites tue-mouches, et des girolles à côté. */
const mushrooms = (): MeshData => {
  const b = new Builder(2611);
  for (const [x, z, s, yaw, tilt] of [[0.0, -0.02, 1, 0.8, 0.07], [0.095, 0.035, 0.66, 1.6, 0.2], [-0.075, -0.075, 0.5, 4.2, 0.2]]) amanita(b, x, z, s, yaw, tilt);
  for (const [x, z, s, yaw] of [[-0.09, 0.075, 1, 5.4], [-0.045, 0.11, 0.8, 0.2], [-0.125, 0.04, 0.68, 4.6], [-0.1, 0.12, 0.55, 5.9]]) girolle(b, x, z, s, yaw, 0.22);
  cushion(b, [0.045, 0.0, 0.06], 0.036);
  b.use('#b3713a', { vary: 0.12, snow: 0.8 });
  for (const [x, z, a] of [[0.12, -0.07, 0.6], [0.02, 0.13, 2.2], [-0.13, -0.02, 4]]) petal(b, [x, 0.012, z], polar(a, 1, 0.12), 0.055, 0.03, [0, 1, 0], { sag: 0.006 });
  return b.build(0.4);
};

// ------------------------------------------------- la prairie, plus bas

/** Un brin d'herbe : il monte, se courbe, et finit en pointe. */
function wisp(b: Builder, foot: Vec3, a: number, lean: number, high: number, wide: number): void {
  const side = polar(a + Math.PI / 2, wide / 2);
  const out: Vec3 = [-Math.sin(a), 0.7, -Math.cos(a)];
  const [mid, tip] = [along(foot, polar(a, lean * 0.35, high * 0.62), 1), along(foot, polar(a, lean, high * (1 - lean * 0.9)), 1)];
  flap(b, [along(foot, side, -0.7), along(foot, side, 0.7), along(mid, side, 1), along(mid, side, -1)], out, 0.86, true);
  flap(b, [along(mid, side, -1), along(mid, side, 1), tip], out, 1.06, true);
}

const MEADOW = ['#78ab42', '#90bd4c', '#649840', '#b0c860'] as const;
/** Une touffe d'herbes hautes : la folle avoine, la fléole, l'orge des prés. */
const grass = (v: number): MeshData => {
  const b = new Builder(2711 + v);
  const r = dice(2721 + v);
  const lite = far();
  const blades = lite ? 9 : 19;
  for (let k = 0; k < blades; k++) {
    const a = k * GOLDEN + r() * 0.5;
    const f = 0.02 + (k / blades) * 0.075;
    b.use(MEADOW[k % 4], { vary: 0.07, sway: 0.26, snow: 0.4 });
    wisp(b, polar(a, f, -0.03), a + (r() - 0.5) * 0.9, 0.05 + r() * 0.13, 0.2 + r() * 0.12, (lite ? 0.024 : 0.017) + (v === 1 ? 0.005 : 0));
  }
  const ears = [7, 8, 7][v] - (lite ? 3 : 0);
  for (let k = 0; k < ears; k++) {
    const a = k * GOLDEN + v;
    const lean = 0.03 + Math.sqrt(k / ears) * 0.12;
    const h = [0.39, 0.35, 0.37][v] - lean * 0.45 + r() * 0.035;
    const top = polar(a, lean, h);
    const straw = { sway: 0.34, snow: 0.3, vary: 0.07 };
    b.use(['#9fb555', '#8fae55', '#b5b058'][v], straw);
    stem(b, polar(a, lean * 0.25, -0.02), top, 0.0042, 0.25);
    if (v === 0) {
      // Des épillets qui pendent, chacun à son fil.
      for (let s = 0; s < (lite ? 4 : 8); s++) {
        const [t, y] = [a + s * GOLDEN, h - 0.013 * s];
        const [from, p] = [along(polar(a, lean * (1 - (0.013 * s) / h), y), [0, 1, 0], 0.004), along(polar(t, 0.014 + s * 0.0032, y + 0.012), polar(a, lean), 1)];
        b.use('#b3b45e', straw);
        flap(b, [along(from, [0, 1, 0], 0.003), along(from, [0, 1, 0], -0.003), p], polar(t + 1.6, 1, 0.4), 1, true);
        b.use(['#e3c878', '#d4b45e', '#efd98e'][s % 3], straw);
        petal(b, p, [Math.sin(t) * 0.55, -0.8, Math.cos(t) * 0.55], 0.046, 0.019, [Math.sin(t), 0.6, Math.cos(t)], { both: true, belly: 0.4 });
      }
    } else if (v === 1) {
      b.use(['#a9b27c', '#c0a9a0', '#b7bd86'][k % 3], straw);
      poise(b, top, a, lean * 1.6, () => b.lathe([[0, -0.036], [0.0125, -0.028], [0.0135, 0.022], [0.007, 0.042], [0, 0.046]], 6, { rough: 0.05 }));
    } else {
      poise(b, top, a, 0.55 + lean * 3, () => {
        for (let s = 0; s < (lite ? 3 : 5); s++) {
          for (const side of [-1, 1]) {
            b.use(s % 2 ? '#e6c25e' : '#d5a945', straw);
            petal(b, [0, s * 0.013 - 0.012, 0], [side * 0.55, 1, 0.12], 0.032, 0.015, [0, 0.3, 1], { both: true });
            if (!lite) flap(b, [[side * 0.008, s * 0.013, 0], [side * 0.013, s * 0.013, 0], [side * (0.034 - s * 0.003), 0.07 + s * 0.014, 0.006]], [0, 0.3, 1], 1.1, true);
          }
        }
      });
    }
  }
  return b.build(0.2);
};

/** Un pissenlit ouvert. */
function dandelion(b: Builder, p: Vec3, yaw: number, tilt: number): void {
  b.use('#7da34a', SOFT);
  stem(b, [p[0] * 0.8, -0.01, p[2] * 0.8], p, 0.0055);
  poise(b, p, yaw, tilt, () => {
    calyx(b, 0.015, 0.016, '#6f9a40');
    b.use('#f5c800', { ...SOFT, vary: 0.05 });
    ring(b, far() ? 8 : 13, 0.036, 0.013, 0.2, { belly: 0.8, from: 0.005 });
    b.use('#ffde1f', { ...SOFT, vary: 0.05 });
    ring(b, 8, 0.024, 0.012, 0.8, { belly: 0.8, y: 0.004, spin: 0.2 });
  });
}

/** Un tapis de trèfle, ses pompons, deux pissenlits et une boule de graines que le vent n'a pas encore soufflée. */
const clover = (): MeshData => {
  const b = new Builder(2731);
  const r = dice(2741);
  const lite = far();
  const n = lite ? 14 : 31;
  for (let k = 0; k < n; k++) {
    const a = k * GOLDEN + r() * 0.4;
    const f = Math.sqrt((k + 0.5) / n) * 0.21;
    const s = 0.034 + r() * 0.012;
    const p = polar(a, f, 0.05 + r() * 0.035 - f * 0.1);
    poise(b, p, r() * TAU, 0.2, () => {
      for (let t = 0; t < 3; t++) {
        const c = (t / 3) * TAU;
        b.use(['#4f9440', '#63a648', '#418238'][k % 3], { sway: 0.12, snow: 0.5, vary: 0.06 });
        petal(b, [0, 0, 0], polar(c, 1, 0.12), s, s * 1.0, [0, 1, 0], { belly: 0.66, fold: -0.06 });
        // Le chevron pâle.
        if (!lite) flap(b.use('#a4d68e', { sway: 0.12, snow: 0.5 }), [polar(c - 0.42, s * 0.46, 0.006), polar(c + 0.42, s * 0.46, 0.006), polar(c, s * 0.72, 0.006)], [0, 1, 0]);
      }
    });
  }
  for (const [x, z, h, pink] of [[0.05, 0.1, 0.115, 0], [-0.12, 0.05, 0.1, 1], [0.14, -0.03, 0.105, 1], [-0.05, -0.13, 0.11, 0], [0.11, 0.15, 0.085, 1]]) {
    b.use('#7fae52', SOFT);
    stem(b, [x * 0.8, 0, z * 0.8], [x, h, z], 0.005);
    b.use(pink ? '#e58fbd' : '#f6efe4', { ...SOFT, vary: 0.04 }).move(x, h + 0.008, z, () => b.ball(0.021, 0.019, 0.021, { detail: 0, flat: true, under: 0.72 }));
    b.use(pink ? '#f6b9d6' : '#fffaf2', { ...SOFT, vary: 0.04 });
    b.move(x, h + 0.008, z, () => ring(b, lite ? 5 : 7, 0.026, 0.013, 0.8, { from: 0.005 }));
  }
  dandelion(b, [-0.05, 0.12, 0.17], 6, 0.3);
  dandelion(b, [0.17, 0.11, 0.07], 1.2, 0.3);
  const [x, y, z] = [-0.15, 0.17, -0.07];
  b.use('#93a866', SOFT);
  stem(b, [x * 0.8, -0.01, z * 0.8], [x, y, z], 0.0055);
  b.use('#8a6b48', SOFT);
  bead(b, [x, y, z], 0.01);
  b.use('#cfd6d2', { sway: 0.3, snow: 0.3, vary: 0.02 });
  bead(b, [x, y, z], 0.029);
  const seeds = lite ? 14 : 30;
  for (let k = 0; k < seeds; k++) {
    const up = 1 - ((k + 0.5) / seeds) * 1.8;
    const flat = Math.sqrt(1 - up * up);
    const d: Vec3 = [Math.sin(k * GOLDEN) * flat, up, Math.cos(k * GOLDEN) * flat];
    // Chaque graine porte son ombrelle.
    const side = unit(cross(d, [0.3, 1, 0.2]));
    const wing = cross(d, side);
    const at = along([x, y, z], d, 0.035);
    b.use(k % 3 ? '#f4f4f0' : '#dfe4e2', { sway: 0.3, snow: 0.2, vary: 0.03 });
    flap(b, [along(at, side, 0.015), along(along(at, side, -0.007), wing, 0.013), along(along(at, side, -0.007), wing, -0.013)], d);
  }
  return b.build(0.2);
};

/** Le chardon : une rosette d'épines, des boules griffues, des pinceaux pourpres. */
const thistle = (): MeshData => {
  const b = new Builder(2751);
  const r = dice(2761);
  const lite = far();
  const green = { sway: 0.08, snow: 0.6, vary: 0.06 };
  const spiny = (foot: Vec3, a: number, long: number, high: number): void => {
    const spine = [0, 0.22, 0.42, 0.62, 0.8, 1].filter((_, k) => !lite || k % 2 === 0 || k === 5).map((t) => along(foot, polar(a, long * t, high * (2.3 * t - 1.9 * t * t)), 1));
    frond(b, spine, (f) => long * 0.3 * (1.1 - f * 0.75), (f) => 0.8 + f * 0.26, { sweep: 0.55, sag: -0.2, both: !lite && high > 0.05 });
  };
  for (let k = 0; k < 8; k++) {
    b.use(['#5c8f56', '#75a566', '#4c7d4c'][k % 3], green);
    spiny([0, 0, 0], k * GOLDEN, 0.17 + r() * 0.05, 0.08);
  }
  const heads: ReadonlyArray<readonly [x: number, z: number, h: number, s: number, from: number]> = [[0.015, 0.01, 0.42, 1.15, 0], [-0.1, 0.06, 0.32, 0.92, 0.16], [0.11, 0.05, 0.345, 0.95, 0.2], [0.03, -0.11, 0.28, 0.82, 0.12], [-0.035, 0.12, 0.23, 0.7, 0.08]];
  for (const [x, z, h, s, from] of heads) {
    b.use('#7f9f78', { ...green, sway: 0.12 });
    b.tube([[from ? 0.01 : 0, from - 0.02, 0], [x * 0.75, lerp(from, h, 0.45), z * 0.75], [x, h, z]], [0.011 * s, 0.009 * s, 0.008 * s], 4);
    if (from) for (const t of [0.4]) spiny([x * 0.6, lerp(from, h, t), z * 0.6], Math.atan2(x, z) + 1.4, 0.085, 0.045);
    poise(b, [x, h, z], Math.atan2(x, z), Math.hypot(x, z) * 2.6, () => b.size(s, s, s, () => {
      b.use('#6d9560', { sway: 0.13, snow: 0.6, vary: 0.06 }).move(0, 0.018, 0, () => b.ball(0.031, 0.029, 0.031, { detail: 0, under: 0.75 }));
      for (let k = 0; k < (lite ? 4 : 8); k++) {
        const a = k * GOLDEN;
        const y = 0.004 + (k % 4) * 0.01;
        b.use(k % 2 ? '#9dbb80' : '#82a56e', { sway: 0.13, snow: 0.4, vary: 0.05 });
        petal(b, polar(a, 0.026, y), polar(a, 1, 0.5), 0.024, 0.015, polar(a, 0.5, 1));
      }
      b.use('#a03fb4', { sway: 0.14, snow: 0.3, vary: 0.05 }).move(0, 0.038, 0, () => b.lathe([[0.018, 0], [0.03, 0.03], [0, 0.034]], 7, { smooth: false }));
      for (const [n, long, rise, hue] of [[lite ? 5 : 8, 0.046, 1.1, '#c05ad0'], [lite ? 0 : 5, 0.044, 2.4, '#d98be4']] as const) ring(b.use(hue, { sway: 0.14, snow: 0.3, vary: 0.06 }), n, long, 0.014, rise, { both: true, from: 0.014, y: 0.036, belly: 0.75 });
    }));
  }
  return b.build(0.25);
};

const HEDGE: readonly Lobe[] = [[-0.36, 0.23, 0.03, 0.19, 0.95], [-0.15, 0.31, -0.05, 0.21, 0.92], [0.1, 0.27, 0.05, 0.2, 0.95], [0.32, 0.29, -0.03, 0.19, 0.95], [0.49, 0.19, 0.04, 0.14, 0.95], [-0.02, 0.17, 0.15, 0.14, 0.9], [-0.51, 0.16, -0.02, 0.12, 0.95]];
/** Une haie sauvage : de l'aubépine en fleur, un églantier pris dedans. */
const hedge = (): MeshData => {
  const b = new Builder(2771);
  const r = dice(2781);
  const lite = far();
  foliage(b, HEDGE, { seed: 2791, leaves: 470, size: 0.073, wide: 0.4, sway: 0.08, lift: 0.4, under: -0.4, hues: ['#33602f', '#3d7a3a', '#79b048'], tint: 0, fine: 0.2 });
  for (const [x, z, a] of [[-0.42, 0.02, 0.5], [-0.24, 0, 2.6], [-0.08, 0.06, 4], [0.14, 0, 1.2], [0.34, 0.02, 5.4]]) b.use('#75604c', { vary: 0.1, snow: 0.5 }).tube([[x, -0.08, z], [x + Math.sin(a) * 0.04, 0.09, z + Math.cos(a) * 0.05], [x + 0.03, 0.24, z]], [0.026, 0.019, 0.012], 4);
  const on = (k: number, n: number): { p: Vec3; out: Vec3 } => {
    const [x, y, z, rad, q] = HEDGE[k % HEDGE.length];
    const up = 0.97 - (k / n) * 0.8;
    const [a, flat] = [k * GOLDEN + r() * 0.5, Math.sqrt(1 - up * up)];
    const out: Vec3 = [Math.sin(a) * flat, up, Math.cos(a) * flat];
    return { p: [x + out[0] * rad * 1.08, y + out[1] * rad * q * 1.08, z + out[2] * rad * 1.08], out };
  };
  const bloom = (p: Vec3, out: Vec3, s: number, hue: string, heart: string): void => {
    const u = unit(cross(out, [0.2, 0.4, 1]));
    const w = cross(out, u);
    const star = (k: number, rad: number, lift: number): Vec3 => along(along(along(p, u, Math.cos((k / 5) * TAU) * rad), w, Math.sin((k / 5) * TAU) * rad), out, lift);
    b.use(hue, { sway: 0.08, snow: 1, vary: 0.04 });
    // La grande a cinq pétales ; de loin, un pentagone suffit à la petite.
    if (s > 0.035) for (let k = 0; k < 5; k++) flap(b, [p, star(k - 0.42, s, 0.008), star(k, s * 1.1, 0.004), star(k + 0.42, s, 0.008)], out, 0.95 + 0.1 * (k % 2));
    else flap(b, [0, 1, 2, 3, 4].map((k) => star(k, s, 0)), out);
    b.use(heart, { sway: 0.08, snow: 0.2 });
    flap(b, [0, 1.67, 3.33].map((k) => star(k + 0.4, s * 0.27, 0.009)), out);
  };
  const n = lite ? 20 : 39;
  for (let k = 0; k < n; k++) {
    const { p, out } = on(k, n);
    const hidden = HEDGE.some(([x, y, z, rad, q], j) => j !== k % HEDGE.length && ((p[0] - x) / rad) ** 2 + ((p[1] - y) / (rad * q)) ** 2 + ((p[2] - z) / rad) ** 2 < 0.9);
    if (hidden) continue;
    // L'aubépine fleurit par bouquets de trois ; l'églantine est seule, et rose.
    if (k % 5 === 2) bloom(p, out, 0.038, '#f584ae', '#ffd24a');
    else for (let j = 0; j < (lite ? 1 : 3); j++) bloom([p[0] + Math.sin(j * 2.1 + k) * 0.027, p[1] + (r() - 0.5) * 0.016, p[2] + Math.cos(j * 2.1 + k) * 0.027], out, lite ? 0.034 : 0.022, j ? '#ffffff' : '#fff0f2', '#d9b06a');
  }
  return rounded(b.build(0.45), HEDGE, 0.55);
};

// ----------------------------------------------------------- sous-bois

/** Un petit pied de fougère, aux vraies couleurs. */
function tuftFern(b: Builder, p: Vec3, n: number, long: number, seed: number): void {
  const r = dice(seed);
  for (let k = 0; k < n; k++) {
    b.use(['#4f8f3e', '#66a548', '#43803a'][k % 3], { sway: 0.1, snow: 0.7, vary: 0.05 });
    arch(b, p, k * GOLDEN + r(), long * (0.8 + r() * 0.35), long * 0.75, long * 0.24, far() ? 4 : 7);
  }
}

/** Un polypore : une console de bois, des bandes brunes et crème. */
function bracket(b: Builder, p: Vec3, yaw: number, s: number): void {
  b.move(...p, () => b.turn(yaw, () => {
    const arc = (r: number, y: number): Vec3[] => [-1.5, -0.8, 0, 0.8, 1.5].map((a) => polar(a, s * r, y));
    const rows = [arc(0.45, s * 0.3), arc(0.82, s * 0.2), arc(1, s * 0.1), arc(0.9, -s * 0.04)];
    ['#9c5a30', '#c98a4c', '#f6e6c4', '#e9d3a8'].forEach((hue, j) => {
      b.use(hue, { vary: 0.05, snow: 1 });
      for (let k = 1; k < 5; k++) flap(b, j ? [rows[j - 1][k - 1], rows[j][k - 1], rows[j][k], rows[j - 1][k]] : [[0, s * 0.34, -s * 0.2], rows[0][k - 1], rows[0][k]], j === 3 ? [0, -0.5, 1] : [0, 1, 0.3]);
    });
  }));
}

/** Le bout d'un tronc : l'aubier, les cernes, le cœur. */
function sawn(b: Builder, r: number, hollow = false): void {
  const hues = hollow ? ['#c9995f', '#4a3524', '#2c1f16'] : ['#c9995f', '#e3bd84', '#cf9f64', '#e6c48e'];
  const depth = hollow ? [0, 0, -0.06, -0.1] : [0, 0.002, 0.002, 0.003];
  hues.forEach((hue, k) => {
    const [a, c] = [r * (1 - k / hues.length), k === hues.length - 1 ? 0 : r * (1 - (k + 1) / hues.length)];
    b.use(hue, { vary: 0.04, snow: 0.5 }).lathe([[a, depth[k]], [c, depth[k + 1] ?? depth[k]]], 10, { smooth: false });
  });
}

/** Une pelisse de mousse, épaisse, posée sur un tronc de `from` à `to` : elle pend en festons de part et d'autre de `mid`. */
function pelt(b: Builder, o: Bole, from: number, to: number, mid: number, half: number, seed: number): void {
  const r = dice(seed);
  const [rows, cols] = far() ? [4, 4] : [8, 6];
  const wobble = (much: number): number => (r() - 0.5) * much;
  const grid = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    const reach = half * (0.3 + 0.7 * Math.sqrt(Math.sin(Math.PI * clamp(t, 0.02, 0.98))));
    const hang = [0.72 + r() * 0.5, 0.72 + r() * 0.5];
    return Array.from({ length: cols + 1 }, (_, j): Vec3 => {
      const u = (j / cols) * 2 - 1;
      const a = mid + u * reach * hang[u < 0 ? 0 : 1] + wobble(0.2);
      const f = clamp(lerp(from, to, t + wobble(0.7 / rows)), 0.01, 0.99);
      const edge = Math.abs(u) === 1 || i === 0 || i === rows;
      const w = o.wide(f) * (edge ? 0.97 : 1.12 + wobble(0.1));
      const [x, y, z] = o.at(f);
      return [x + Math.sin(a) * w, y, z + Math.cos(a) * w];
    });
  });
  for (let i = 1; i <= rows; i++) {
    const [x, y, z] = o.at(lerp(from, to, (i - 0.5) / rows));
    for (let j = 1; j <= cols; j++) {
      const [p, q, s, t] = [grid[i - 1][j - 1], grid[i - 1][j], grid[i][j], grid[i][j - 1]];
      // Sombre en bas des festons, claire là où le jour tombe.
      const day = 1 - Math.abs((j - 0.5) / cols - 0.5) * 2;
      b.use(mix('#47793a', '#66983f', clamp(day * 0.8 + 0.2 * Math.sin(y * 19 + j), 0, 1)), { vary: 0.03, snow: 1 });
      for (const ring of (i + j) % 2 ? [[p, q, s], [p, s, t]] : [[p, q, t], [q, s, t]]) flap(b, ring, unit([ring[0][0] - x, 0, ring[0][2] - z]));
    }
  }
}

/** Un tronc couché que la forêt reprend : mousse, consoles, fougères. */
const log = (v: number): MeshData => {
  const b = new Builder(2811 + v);
  const [long, girth] = v ? [0.82, 0.145] : [1.16, 0.115];
  const o: Bole = {
    at: (f) => [0.05 * Math.sin(f * 3) * (v ? 0.6 : 1), f * long, 0.03 * Math.sin(f * 5 + v)],
    wide: (f) => girth * (1.06 - 0.22 * f), rings: [0, 0.12, 0.3, 0.5, 0.72, 0.88, 1], bark: ['#8a6a4e', '#584232'], ribs: 8, toes: 0, flare: 0, twist: v ? -0.5 : 0.6,
  };
  const lying = (draw: () => void): void => void b.move(-long / 2, girth * 0.62, 0, () => b.roll(-Math.PI / 2, draw));
  lying(() => bole(b, o));
  // Un moignon de branche, tourné vers le ciel.
  const [sx, sz] = v ? [0.12, -0.05] : [-0.2, -0.04];
  b.use('#7d5f46', { vary: 0.06, snow: 0.6 }).tube([[sx, girth, sz], [sx + 0.03, girth * 1.75, sz - 0.03], [sx + 0.07, girth * 2.1, sz - 0.06]], [0.06, 0.037, 0.03], 6);
  // La mousse prend l'écorce, pas ce qui vient après.
  const bark = b.build(0).pos.length / 3;
  poise(b, [sx + 0.071, girth * 2.11, sz - 0.061], 2.3, 0.75, () => sawn(b, 0.03));
  lying(() => {
    b.pitch(Math.PI, () => sawn(b, girth, v === 1));
    b.move(...o.at(1), () => {
      if (!v) return sawn(b, girth * 0.83);
      // Il a cassé net : des échardes autour d'un cœur sombre.
      b.use('#6b4a30', { snow: 0.3 }).move(0, 0.001, 0, () => b.lathe([[girth * 0.83, 0], [0, -0.03]], 8, { smooth: false }));
      for (let k = 0; k < 9; k++) b.use(k % 2 ? '#c8a06e' : '#a07a50', { vary: 0.08, snow: 0.4 }).move(...polar(k * 0.7, girth * 0.62, -0.02), () => b.lathe([[0.024, 0], [0, 0.03 + b.random() * 0.07]], 3, { smooth: false }));
    });
  });
  const shelves = v ? [[0.02, 0.1, 0.14, 0.2, 0.066], [0.13, 0.05, 0.145, 0, 0.055], [-0.11, 0.06, 0.15, -0.1, 0.05], [0.25, 0.1, 0.12, 0.2, 0.045]] : [[0.18, 0.09, 0.115, 0.1, 0.062], [0.28, 0.05, 0.12, 0.2, 0.05], [0.09, 0.045, 0.125, -0.1, 0.045], [-0.34, 0.08, 0.115, 0, 0.05], [0.37, 0.1, 0.1, 0.1, 0.04]];
  for (const [x, y, z, yaw, s] of shelves) bracket(b, [x, y, z - 0.012], yaw, s);
  lying(() => (v ? [[-0.02, 0.5, 0.2, 1.25], [0.68, 0.97, -0.3, 0.9]] : [[0.03, 0.3, 0.25, 1.1], [0.42, 0.8, -0.15, 1.25], [0.84, 0.98, 0.2, 0.8]]).forEach(([from, to, turn, half], k) => pelt(b, o, from, to, turn - Math.PI / 2, half, 2841 + v * 10 + k)));
  tuftFern(b, v ? [-0.36, 0, 0.17] : [-0.5, 0, 0.13], 6, 0.17, 2821 + v);
  tuftFern(b, v ? [0.32, 0, -0.19] : [0.42, 0, -0.16], 5, 0.15, 2831 + v);
  for (const [x, z, s] of v ? [[0.3, 0.2, 0.42], [0.35, 0.17, 0.3]] : [[-0.16, 0.16, 0.42], [-0.21, 0.18, 0.3], [-0.12, 0.19, 0.26]]) girolle(b, x, z, s * 1.7, x * 9, 0.2);
  return mossed(b.build(0.55), 1.2, 2.8, 0.95, bark);
};

/** La digitale : des cloches pourpres d'un seul côté de la hampe. */
const foxglove = (): MeshData => {
  const b = new Builder(2851);
  const lite = far();
  rosette(b, [0, 0, 0], lite ? 7 : 10, 0.17, 0.066, ['#5d9348', '#74a856', '#4c813f'], 0.4, 2861);
  for (const [x, z, h, yaw, bells, hue] of [[0.015, 0.02, 0.5, 0.4, 10, 0], [-0.08, -0.01, 0.38, 5.2, 8, 1], [0.085, -0.045, 0.33, 1.9, 6, 2]] as const) {
    const at = (f: number): Vec3 => [x * (0.35 + 0.65 * f) + Math.sin(yaw) * 0.03 * f ** 4, h * f, z * (0.35 + 0.65 * f) + Math.cos(yaw) * 0.03 * f ** 4];
    b.use('#6f9d52', { sway: 0.12, snow: 0.3 }).tube([[x * 0.3, -0.02, z * 0.3], at(0.4), at(0.75), at(1)], [0.011, 0.009, 0.007, 0.003], 4);
    const [bell, lip] = [['#c94a9c', '#f2a6d2'], ['#b23f92', '#ea94c8'], ['#d966ac', '#f7bcdc']][hue];
    for (let k = 0; k < bells; k++) {
      const f = 0.42 + (k / bells) * 0.5;
      const s = 1.25 - 0.6 * (k / bells);
      const a = yaw + [-0.75, 0.6, -0.1][k % 3] + (b.random() - 0.5) * 0.3;
      poise(b, along(at(f), polar(a, 0.006), 1), a, 1.95 - 0.3 * (k / bells), () => b.size(s, s, s, () => {
        b.use(bell, { sway: 0.13, snow: 0.4, vary: 0.06 }).lathe(lite ? [[0.007, 0], [0.021, 0.046]] : [[0.007, 0], [0.0155, 0.018], [0.021, 0.046]], lite ? 4 : 5);
        b.use(lip, { sway: 0.13, snow: 0.2 });
        b.face([0, 1, 2, 3, 4].map((j) => polar((j / 5) * TAU, 0.0245, 0.047)));
      }));
    }
    b.use('#a9c47a', { sway: 0.14, snow: 0.3 });
    for (let k = 0; k < 6; k++) petal(b, at(0.9 + k * 0.018), polar(yaw + k * GOLDEN, 0.8, 0.5), 0.022, 0.012, [0, 1, 0], { both: true });
  }
  return b.build(0.2);
};

const THICKET: readonly Lobe[] = [[0.0, 0.11, 0.0, 0.17, 0.78], [0.17, 0.07, 0.09, 0.13, 0.78], [-0.15, 0.08, 0.07, 0.135, 0.78], [0.0, 0.07, -0.17, 0.135, 0.78]];
/** Des ronces : un fouillis de feuilles, de longs arceaux qui en sortent et retombent, des mûres de toutes les couleurs. */
const bramble = (): MeshData => {
  const b = new Builder(2871);
  const r = dice(2881);
  const lite = far();
  foliage(b, THICKET, { seed: 2891, leaves: 230, size: 0.074, wide: 0.42, sway: 0.07, lift: 0.5, under: -0.1, hues: ['#2f5a30', '#3b7437', '#6da446'], tint: 0, fine: 0.2 });
  const canes = 7;
  for (let c = 0; c < canes; c++) {
    const a = (c / canes) * TAU + (r() - 0.5) * 0.4;
    const [long, high] = [0.34 + r() * 0.13, 0.27 + r() * 0.09];
    const at = (t: number): Vec3 => along(polar(a + 1.6, 0.04), polar(a + t * 0.4, long * t, 0.03 + high * (3.3 * t - 3.15 * t * t)), 1);
    b.use(c % 2 ? '#8a4a48' : '#7c6a40', { sway: 0.05, snow: 0.8, vary: 0.08 }).tube([0.12, 0.35, 0.6, 0.85, 1.04].map(at), [0.01, 0.009, 0.008, 0.006, 0.003], 3);
    const n = lite ? 3 : 6;
    for (let k = 0; k < n; k++) {
      const t = 0.26 + (k / n) * 0.78;
      const side = a + (k % 2 ? 1.15 : -1.15) + (r() - 0.5) * 0.6;
      const s = 0.082 * (1.15 - t * 0.3) * (lite ? 1.3 : 1);
      b.use(['#4d8f3e', '#66a848', '#3f7c38', '#82b24e'][(k + c) % 4], { sway: 0.08, snow: 0.8, vary: 0.05 });
      for (const turn of [-1, 0, 1]) petal(b, along(at(t), polar(side, 0.012, 0.008), 1), polar(side + turn, 1, 0.25), s * (turn ? 0.85 : 1.1), s * 0.66, [0, 1, 0], { sag: s * 0.3, fold: 0.18 });
    }
    // Chaque arceau porte sa grappe, plus ou moins mûre.
    for (let k = 0; k < (lite ? 1 : 2); k++) {
      const p = along(at(0.72 + k * 0.12), polar(a + 1.6, (k - 0.5) * 0.05, 0.028), 1);
      b.use(['#2f1d3a', '#a3243c', '#3b2145', '#2a1a33', '#d0504a'][(c * 2 + k) % 5], { sway: 0.06, snow: 0.3, vary: 0.2 }).move(...p, () => b.lathe([[0, -0.026], [0.023, -0.012], [0.024, 0.01], [0, 0.026]], 6, { smooth: false, spin: c }));
    }
    if (c % 3 === 0) b.move(...along(at(0.45), [0, 1, 0], 0.03), () => {
      b.use('#fdeef4', { sway: 0.08, snow: 0.4 });
      ring(b, 5, 0.034, 0.026, 0.25);
      b.use('#e8d27a', { sway: 0.08 });
      bead(b, [0, 0.006, 0], 0.009);
    });
  }
  return rounded(b.build(0.4), THICKET, 0.35);
};

const SAPLING: readonly Lobe[] = [[0.02, 0.5, 0.0, 0.115, 0.95], [0.13, 0.4, 0.05, 0.09, 0.9], [-0.11, 0.44, 0.07, 0.095, 0.9], [-0.02, 0.4, -0.12, 0.09, 0.9], [0.03, 0.66, 0.01, 0.085, 1.1]];
/** Un jeune arbre : un baliveau de chêne, ou un petit épicéa aux pousses neuves. */
const sapling = (v: number): MeshData => {
  const b = new Builder(2911 + v);
  if (v) {
    b.use('#7d5c42', { snow: 0.4 }).tube([[0, -0.08, 0], [0, 0.03, 0], [0.004, 0.35, 0]], [0.03, 0.021, 0.012], 6);
    spruce(b, { seed: 2921, tall: 0.72, low: 0.13, reach: 0.21, tiers: 5, boughs: 9, hues: ['#24523c', '#2f704a', '#7cc488'], tint: 0 });
    return lofty(b.build(0.4));
  }
  const bark = '#8f7052';
  b.use(bark, { snow: 0.4 }).tube([[0, -0.08, 0], [0, 0.02, 0], [0.018, 0.24, 0.01], [0.0, 0.48, 0.0], [0.03, 0.66, 0.01]], [0.028, 0.018, 0.014, 0.01, 0.004], 6);
  SAPLING.slice(1, 4).forEach(([x, y, z], k) => b.use(bark, { snow: 0.8, vary: 0.08 }).tube([[0.012, 0.2 + k * 0.05, 0.006], [x * 0.6, y - 0.07, z * 0.6], [x, y, z]], [0.008, 0.006, 0.003], 4));
  foliage(b, SAPLING, { seed: 2931, leaves: 250, size: 0.088, wide: 0.36, sway: 0.16, lift: 0.75, under: -0.8, hues: ['#3a7434', '#4c8f3e', '#8cc452'], tint: 0 });
  tuftFern(b, [0.07, 0, -0.05], 4, 0.11, 2941);
  return rounded(b.build(0.35), SAPLING, 0.5);
};

/** Une pierre que la mousse a presque avalée. */
const moss = (): MeshData => {
  const b = new Builder(2951);
  const r = dice(2961);
  const lumps = [[0, 0.07, 0, 0.2, 0.17], [0.2, 0.03, 0.08, 0.11, 0.1], [-0.16, 0.02, 0.13, 0.085, 0.07]] as const;
  lumps.forEach(([x, y, z, s, h], k) => b.use(k ? '#8d918b' : '#999d96', { vary: 0.08 }).move(x, y, z, () => b.turn(k * 2 + 0.7, () => b.ball(s, h, s * 0.86, { detail: far() ? 0 : k ? 1 : 2, rough: 0.13, flat: true, under: 0.7 }))));
  for (const [x, y, z, w, tilt, yaw] of [[0.02, 0.232, 0.01, 0.1, 0, 0], [0.11, 0.17, 0.07, 0.07, 0.6, 1.0], [-0.12, 0.17, 0.04, 0.075, 0.7, 5.1], [0.0, 0.14, 0.15, 0.06, 0.9, 0.2], [0.21, 0.12, 0.08, 0.06, 0.2, 1.2], [-0.16, 0.08, 0.13, 0.045, 0.2, 5.4]]) {
    poise(b, [x, y, z], yaw, tilt, () => cushion(b, [0, 0, 0], w, w > 0.065 ? '#5f9038' : '#74a340', w > 0.09));
  }
  // Ses petites urnes rousses, sur un fil.
  for (let k = 0; k < (far() ? 4 : 9); k++) {
    const [a, d] = [k * GOLDEN, 0.02 + r() * 0.08];
    const p = polar(a, d, 0.275 - d * 0.5);
    b.use('#a8643a', { sway: 0.1, snow: 0.2 });
    petal(b, p, [(r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4], 0.05, 0.005, [0.3, 0.3, 1], { both: true, belly: 0.9 });
    bead(b, [p[0], p[1] + 0.048, p[2]], 0.006, 1.6);
  }
  tuftFern(b, [-0.12, 0.02, -0.12], 5, 0.13, 2971);
  return mossed(b.build(0.6), 1, 2.6, 0.97);
};

export const GREEN_FLORA: Record<string, () => MeshData> = {
  ...many('oak', 3, oakCrown),
  ...many('oakTrunk', 3, oakTrunk),
  ...many('birch', 3, birchCrown),
  ...many('birchTrunk', 3, birchTrunk),
  ...many('pine', 3, pineCrown),
  ...many('pineTrunk', 3, pineTrunk),
  ...many('bush', 2, bush),
  ...many('berries', 4, berries),
  fern,
  flowers0: daisy,
  flowers1: buttercup,
  flowers2: poppy,
  flowers3: lavender,
  flowers4: marigold,
  flowers5: cornflower,
  mushrooms,
  ...many('grass', 3, grass),
  clover,
  thistle,
  hedge,
  ...many('log', 2, log),
  foxglove,
  bramble,
  ...many('sapling', 2, sapling),
  moss,
};
