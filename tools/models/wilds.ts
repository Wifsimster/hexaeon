import { TAU, pole, tuft } from './buildings.ts';
import { WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { clamp, cross, dot, lerp, smoothstep, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, rgb, type MeshData } from './lib/engine/mesh.ts';

/**
 * Ce qui fait reconnaître une région : le saule et la tourbe du marais, l'arbre noirci, le basalte et la lave du
 * volcan, la bruyère et l'éboulis de la montagne.
 */

const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));

/** Vrai quand on fabrique la version allégée : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length < 40;

const times = (hex: string, k: number): Vec3 => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Vec3;
const blend = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const along = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];

/** Repasse un modèle fini au pinceau : `brush` donne la nouvelle couleur de chaque point. */
function wash(m: MeshData, brush: (p: Vec3, c: Vec3, glow: number) => Vec3): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    const c = brush([m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]], [m.col[k * 4], m.col[k * 4 + 1], m.col[k * 4 + 2]], m.mat[k * 4 + 2]);
    for (let i = 0; i < 3; i++) m.col[k * 4 + i] = clamp(Math.round(c[i]), 0, 255);
  }
  return m;
}
/** La terre remonte un peu sur le pied des pierres. */
const soiled = (m: MeshData, soil: string, top = 0.2): MeshData => wash(m, ([, y], c, glow) => (glow ? c : blend(c, times(soil, 0.9), 0.5 * (1 - smoothstep(-0.02, top, y)))));

// ------------------------------------------------------------ tailler

/** Un coup de scie : on garde ce qui est en deçà de `d` le long de `n`. */
type Cut = readonly [n: Vec3, d: number];

/** Les faces du bloc que laissent tous ces coups de scie. */
function carve(cuts: readonly Cut[]): Array<{ n: Vec3; ring: Vec3[] }> {
  const seen: Vec3[] = [];
  // Deux coins presque confondus n'en font qu'un : pas d'éclats invisibles.
  const snap = (p: Vec3): Vec3 => {
    const known = seen.find((q) => Math.hypot(...sub(p, q)) < 0.008);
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

/** Le même contour, rentré de `by` : chaque coin glisse le long de ses deux côtés. */
const inset = (ring: readonly Vec3[], by: number): Vec3[] =>
  ring.map((p, k) => {
    const [back, next] = [sub(ring[(k + ring.length - 1) % ring.length], p), sub(ring[(k + 1) % ring.length], p)];
    const [x, y] = [unit(back), unit(next)];
    const reach = Math.min(by / Math.max(0.2, Math.hypot(...cross(x, y))), 0.42 * Math.min(Math.hypot(...back), Math.hypot(...next)));
    return along(along(p, x, reach), y, reach);
  });

/** Pose un bloc taillé. `rim` : la largeur de l'arête éclaircie, peinte sous une face posée un rien au-dessus. */
function hew(b: Builder, cuts: readonly Cut[], colors: readonly string[], o: { vary?: number; rim?: number; edge?: string; shine?: boolean } = {}): void {
  const { vary = 0.1, rim = 0, edge = '#fff6e4', shine = false } = o;
  const plain = rim === 0 || far();
  carve(cuts).forEach(({ n, ring }, k) => {
    const color = colors[k % colors.length];
    const tone = times(color, (1 + (b.random() - 0.5) * 2 * vary) * (0.95 + 0.07 * n[1]));
    // Le dessous, enfoui, ne se verra jamais.
    if (n[1] < -0.95) return;
    if (shine) b.use(color, { snow: 0.15, glow: 1 });
    if (!plain) b.face(ring, 1, times(mix(color, edge, 0.3), 1.04));
    // Du verre, une face sur trois renvoie le ciel ; les autres restent noires.
    if (shine) b.use(color, { snow: 0.15, glow: k % 3 === 1 ? 1 : 0 });
    if (plain) b.face(ring, 1, tone);
    else b.face(inset(ring, rim).map((p) => along(p, n, 0.0025)), 1, tone);
  });
}

/** Les coups de scie d'un bloc de roche, posé à y = 0 et enfoncé de `foot`. */
function lump(b: Builder, w: number, h: number, d: number, shape: { sides?: number; chips?: number; wild?: number; taper?: number; foot?: number } = {}): Cut[] {
  const { sides = 5, chips = 3, wild = 0.16, taper = 0.2, foot = 0.1 } = shape;
  const any = (k: number): number => (b.random() - 0.5) * 2 * k;
  const top = unit([any(wild), 1, any(wild)]);
  const cuts: Cut[] = [[top, h * top[1]], [[0, -1, 0], foot]];
  const spin = b.random() * 6;
  for (let k = 0; k < sides; k++) {
    const a = spin + ((k + any(wild * 1.2)) / sides) * TAU;
    const n = unit([Math.sin(a), taper + any(wild * 0.6), Math.cos(a)]);
    cuts.push([n, dot(n, [(Math.sin(a) * w) / 2, h * 0.35, (Math.cos(a) * d) / 2])]);
  }
  for (let k = 0; k < chips; k++) {
    const a = ((k + b.random()) / chips) * TAU;
    const n = unit([Math.sin(a), 0.35 + b.random() * 0.75, Math.cos(a)]);
    cuts.push([n, (Math.abs(n[0]) * w * 0.5 + n[1] * h + Math.abs(n[2]) * d * 0.5) * (0.74 + b.random() * 0.14)]);
  }
  return cuts;
}

/** Le contour d'un éboulis ou d'une flaque : ni rond, ni régulier. */
const outline = (b: Builder): ((a: number) => number) => {
  const [p, q, s] = [b.random() * 6, b.random() * 6, b.random() * 6];
  return (a) => 0.9 + 0.08 * Math.sin(a * 2 + p) + 0.055 * Math.sin(a * 3 + q) + 0.03 * Math.sin(a * 7 + s);
};

/** Des anneaux de facettes, du dedans au dehors ; chaque bande a ses teintes. */
function bands(b: Builder, rows: ReadonlyArray<readonly Vec3[]>, paint: (row: number, k: number) => Vec3): void {
  for (let j = 1; j < rows.length; j++) {
    for (let k = 0; k < rows[j].length; k++) {
      const m = (k + 1) % rows[j].length;
      const [p, q, r, s] = [rows[j - 1][k], rows[j][k], rows[j][m], rows[j - 1][m]];
      if ((j + k) % 2) b.face([p, q, r], 1, paint(j, k)).face([p, r, s], 1, paint(j, k));
      else b.face([p, q, s], 1, paint(j, k)).face([q, r, s], 1, paint(j, k));
    }
  }
}

/** La terre mise à nu sous un gisement, assez bombée pour que l'herbe ne la perce pas. */
function bare(b: Builder, radius: number, color: string, high = 0.07): void {
  const edge = outline(b);
  const ring = (f: number, y: number): Vec3[] => Array.from({ length: 17 }, (_, k) => {
    const a = ((k + (b.random() - 0.5) * 0.5) / 17) * TAU;
    return [Math.sin(a) * radius * f * edge(a), y + (b.random() - 0.5) * 0.03, Math.cos(a) * radius * f * edge(a)];
  });
  const tone = (): Vec3 => times(color, 1 + (b.random() - 0.5) * 0.14);
  b.use(color, { snow: 0.7 });
  const heart = ring(0.5, high);
  heart.forEach((p, k) => b.face([[0, high, 0], p, heart[(k + 1) % 17]], 1, tone()));
  bands(b, [heart, ring(0.82, high * 0.55), ring(1.08, -0.1)], tone);
}

// ------------------------------------------------------------ alvéoles

type Point = readonly [x: number, z: number];

/** Ce qui est plus près du germe `k` que de tous les autres, à `gap` près : une alvéole de cinq à sept côtés. */
function cell(seeds: readonly Point[], k: number, gap = 0): Vec3[] {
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

/** Des germes en quinconce, un peu bousculés, jusqu'à `reach`. */
function scatter(b: Builder, step: number, reach: number, wild: number): Point[] {
  const out: Point[] = [];
  const n = Math.ceil(reach / step) + 1;
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const p: Point = [(i + (j % 2 ? 0.5 : 0) + (b.random() - 0.5) * wild) * step, (j * 0.866 + (b.random() - 0.5) * wild) * step];
      if (Math.hypot(...p) < reach) out.push(p);
    }
  }
  return out;
}

// ------------------------------------------------------------ saules

/** Une cascade : le bout d'une branche d'où tout retombe jusqu'à `low`. */
type Fall = readonly [x: number, y: number, z: number, r: number, low: number, strands: number];

const SQUASH = 0.8;
const WILLOWS: ReadonlyArray<readonly Fall[]> = [
  [[0.1, 1.12, 0, 0.32, 0.86, 20], [0.47, 0.96, 0.08, 0.24, 0.34, 17], [-0.24, 1.0, 0.22, 0.25, 0.3, 17], [0.16, 0.92, 0.38, 0.24, 0.24, 16], [0.2, 0.96, -0.36, 0.24, 0.3, 16], [-0.22, 0.95, -0.22, 0.23, 0.42, 15]],
  [[-0.12, 1.2, 0.04, 0.3, 0.92, 19], [-0.46, 1.0, -0.02, 0.25, 0.26, 17], [0.2, 1.02, 0.18, 0.25, 0.44, 17], [-0.2, 0.96, 0.38, 0.24, 0.3, 16], [-0.14, 1.0, -0.32, 0.24, 0.36, 16], [0.22, 0.94, -0.18, 0.21, 0.5, 13]],
];

/** Le feuillage : chaque rameau suit le dôme, passe le bord et pend, feuille après feuille. */
const willow = (v: number): MeshData => {
  const b = new Builder(1301 + v);
  const r = b.random;
  const falls = WILLOWS[v];
  const lite = far();
  const [cx, , cz] = falls[0];
  for (const [x, y, z, rad] of falls) b.use('#8a9a80', { tint: 1, sway: 0.08, vary: 0.03, snow: 0.8 }).move(x, y, z, () => b.ball(rad * 0.88, rad * 0.88 * SQUASH, rad * 0.88, { detail: 1, under: 0.45 }));
  falls.forEach(([x, y, z, rad, low, strands], f) => {
    const face = Math.atan2(x - cx, z - cz);
    const hidden = (p: Vec3): boolean => falls.some(([u, w, t, q], j) => j !== f && ((p[0] - u) / q) ** 2 + ((p[1] - w) / (q * SQUASH)) ** 2 + ((p[2] - t) / q) ** 2 < 0.8);
    for (let k = 0; k < strands; k++) {
      // Les rameaux tombent vers le dehors ; ceux du sommet, tout autour.
      const share = (k + r()) / strands - 0.5;
      const a = f ? face + share * 4.4 : k * 2.4 + r() * 0.5;
      // Un sur deux part de la cime, l'autre du flanc.
      const from = k % 2 ? 0.05 + r() * 0.25 : 0.55 + r() * 0.35;
      const end = low + Math.abs(share) * (f ? 0.3 : 0.1) + (r() - 0.5) * 0.16;
      const swing = 0.03 + r() * 0.06;
      const [shade, wide] = [(r() - 0.5) * 0.2, 0.115 + r() * 0.035];
      // Dans le plan du rameau : vers le dehors, et vers le haut.
      const path: Array<readonly [number, number]> = [];
      const steps = Math.max(1, Math.round((1.5 - from) / 0.5));
      for (let s = 0; s < steps; s++) {
        const t = lerp(from, 1.5, s / steps);
        path.push([Math.sin(t) * rad, y + Math.cos(t) * rad * SQUASH]);
      }
      const drops = Math.max(2, Math.round((y - end) / 0.19));
      for (let s = 0; s <= drops; s++) path.push([rad * (1.03 + 0.1 * Math.sin((s / drops) * 2.6)) + (swing * s) / drops, lerp(y - 0.01, end, s / drops)]);
      b.move(x, 0, z, () => b.turn(a - Math.PI / 2, () => {
        for (let s = 1; s < path.length; s++) {
          const [[p, h0], [q, h1]] = [path[s - 1], path[s]];
          const twist = (r() - 0.5) * 0.7;
          if ((lite && k % 3 === 2) || hidden([x + Math.sin(a) * q, h1, z + Math.cos(a) * q])) continue;
          const h = clamp((h1 - 0.25) / 1.1, 0, 1);
          b.use(mix('#bcd2c4', '#fffde2', h), { tint: 1, vary: 0.08, snow: 0.85 });
          b.blade([p, h0 + 0.012, 0], [q - p, h1 - h0, twist * 0.05], Math.hypot(q - p, h1 - h0) * 1.5, (lite ? 1.4 : 1) * wide * (1 - 0.45 * (s / path.length)), unit([1, 0.25 + h * 1.2, twist]), 0.64 + 0.36 * h + shade, 0.1 + (1 - h) * 0.2);
        }
      }));
    }
  });
  return b.build(0.5);
};

/** Le tronc : court, tors et renflé là où partent les branches ; les racines plongent dans l'eau. */
const willowTrunk = (v: number): MeshData => {
  const b = new Builder(1311 + v);
  const r = b.random;
  const [bark, dark] = ['#8a7355', '#5f4c39'];
  const lean = v ? -1 : 1;
  const at = (f: number): Vec3 => [lean * (0.14 * Math.sin(f * 1.5) + 0.03 * Math.sin(f * 6)), f * 0.72, 0.045 * Math.sin(f * 4 + v)];
  const girth = (f: number): number => 0.095 + 0.075 * (1 - f) ** 4 + 0.03 * smoothstep(0.65, 0.95, f);
  const steps = [0, 0.08, 0.22, 0.42, 0.62, 0.82, 1];
  b.use(bark, { vary: 0.02, snow: 0.4 }).tube([[0, -0.15, 0], ...steps.map(at)], [0.2, ...steps.map(girth)], 9);
  b.use(bark, { vary: 0.05, snow: 0.8 }).move(...at(1), () => b.ball(0.15, 0.1, 0.145, { detail: 1, rough: 0.12 }));
  // L'écorce fait des cordes qui s'enroulent.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + r() * 0.4;
    const line = [0.02, 0.25, 0.55, 0.9].map((f): Vec3 => {
      const [p, g, t] = [at(f), girth(f) * (f > 0.8 ? 0.84 : 0.95), a + f * 1.7];
      return [p[0] + Math.sin(t) * g, p[1], p[2] + Math.cos(t) * g];
    });
    b.use(k % 2 ? dark : '#a08763', { vary: 0.08, snow: 0.4 }).tube(line, [0.034, 0.024, 0.024, 0.008], 4);
  }
  for (const [f, a, s] of [[0.36, 0.5, 0.055], [0.68, 3.4, 0.05], [0.5, 5.2, 0.042]]) {
    const p = at(f);
    b.use(dark, { vary: 0.05, snow: 0.6 }).move(p[0] + Math.sin(a) * girth(f) * 0.95, p[1], p[2] + Math.cos(a) * girth(f) * 0.95, () => b.ball(s, s * 0.8, s, { detail: 0 }));
  }
  // Une grosse branche par cascade.
  const head = at(0.98);
  WILLOWS[v].forEach(([x, y, z], k) => {
    const elbow: Vec3 = [lerp(head[0], x, 0.55), lerp(head[1], y, k ? 0.72 : 0.5), lerp(head[2], z, 0.55)];
    b.use(bark, { vary: 0.08, sway: 0.03, snow: 0.8 }).tube([head, elbow, [lerp(elbow[0], x, 1.3), y + 0.05, lerp(elbow[2], z, 1.3)]], [0.055, 0.036, 0.006], 6);
    if (k) b.tube([elbow, [elbow[0] + (r() - 0.5) * 0.3, y - 0.02, elbow[2] + (r() - 0.5) * 0.3]], [0.026, 0.008], 4);
  });
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + r() * 0.5;
    const [x, z, long] = [Math.sin(a), Math.cos(a), 0.3 + r() * 0.13];
    b.use(k % 3 ? bark : '#75614a', { vary: 0.08, snow: 0.4 }).tube([[x * 0.09, 0.15, z * 0.09], [x * 0.2, 0.075 + r() * 0.03, z * 0.2], [x * long, -0.14, z * long]], [0.055, 0.04, 0.02], 5);
  }
  // De la mousse, plaquée sur le nord du tronc.
  for (const [f, a, s] of [[0.3, 2.7, 0.06], [0.16, 3.3, 0.075], [0.98, 1.2, 0.07]]) b.use('#7f9a40', { vary: 0.1 }).move(...at(f), () => b.turn(a, () => b.move(0, f > 0.9 ? 0.06 : 0, girth(f) * (f > 0.9 ? 0.6 : 0.88), () => b.ball(s, s * 1.2, 0.035, { detail: 0 }))));
  return wash(b.build(0.55), ([, y], c) => blend(c, times('#4a4a35', 1), 0.45 * (1 - smoothstep(-0.02, 0.16, y))));
};

/** Le saule vu de très loin : un dôme, et dix mèches qui pendent. */
const speckWillow = (): MeshData => {
  const b = new Builder(1321);
  b.use('#77634a').tube([[0, -0.05, 0], [0.04, 0.8, 0]], [0.13, 0.09], 5);
  b.use('#ffffff', { tint: 1, vary: 0.05, sway: 0.03 }).lathe([[0.3, 0.62], [0.5, 0.86], [0.38, 1.16], [0, 1.38]], 8, { smooth: false, rough: 0.1 });
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU + b.random() * 0.3;
    b.use('#dfe8d4', { tint: 1, vary: 0.1, sway: 0.08 }).turn(a, () => b.blade([0.4, 1.02, 0], [0.16, -0.7, 0], 0.62 + b.random() * 0.16, 0.36, [1, 0.5, 0], 0.86));
  }
  return b.build(0.4);
};

// ------------------------------------------------------- arbres brûlés

/** Une branche nue : elle zigzague, s'amincit, et se divise tant qu'il reste de l'ordre. */
function limb(b: Builder, from: Vec3, dir: Vec3, long: number, r: number, order: number): void {
  const wild = (k: number): number => (b.random() - 0.5) * k;
  const mid = along(from, unit([dir[0] + wild(0.5), dir[1] + wild(0.4), dir[2] + wild(0.5)]), long * 0.5);
  const tip = along(mid, unit([dir[0] + wild(0.8), dir[1] + 0.25 + wild(0.5), dir[2] + wild(0.8)]), long * 0.5);
  b.tube([from, mid, tip], [r, r * 0.68, order ? r * 0.42 : r * 0.12], order > 1 ? 6 : order ? 4 : 3);
  if (!order) return;
  for (const [p, k] of [[mid, 0.62], [tip, 0.6], [tip, 0.5]] as const) {
    limb(b, p, unit([dir[0] + wild(2), dir[1] * 0.6 + 0.3 + wild(0.4), dir[2] + wild(2)]), long * k * (0.85 + b.random() * 0.3), r * (p === mid ? 0.42 : 0.4), order - 1);
  }
}

const SNAGS = [
  { tall: 0.98, lean: 0.12, girth: 0.085, arms: [[0.42, 0.6, 0.42], [0.56, 3.5, 0.5], [0.72, 1.9, 0.38], [0.84, 5.0, 0.34]], split: 0.24 },
  { tall: 0.66, lean: -0.16, girth: 0.105, arms: [[0.55, 2.2, 0.5], [0.8, 4.6, 0.44], [0.9, 0.9, 0.4]], split: 0.16 },
  { tall: 0.8, lean: 0.22, girth: 0.075, arms: [[0.34, 4.0, 0.3], [0.6, 1.2, 0.5], [0.74, 5.6, 0.42], [0.88, 3.0, 0.4]], split: 0.3 },
] as const;

/** Un arbre que le volcan a pris : du charbon au pied, du bois d'argent au bout des branches, et la cime rompue. */
const snag = (v: number): MeshData => {
  const b = new Builder(1331 + v);
  const r = b.random;
  const { tall, lean, girth, arms, split } = SNAGS[v];
  const at = (f: number): Vec3 => [lean * f * f + 0.03 * Math.sin(f * 7 + v), f * tall, 0.03 * Math.sin(f * 5 + v * 2)];
  const wide = (f: number): number => girth * (1 + 0.4 * (1 - f) ** 9) * (1 - 0.45 * f);
  const steps = [0, 0.1, 0.3, 0.52, 0.76, 1];
  b.use('#2c2929', { vary: 0.02, snow: 0.5 }).tube([[0, -0.14, 0], ...steps.map(at)], [girth * 1.7, ...steps.map(wide)], 8);
  // La cime a cassé : des échardes, le cœur plus clair.
  const top = at(1);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    const w = wide(1) * 0.62;
    b.use(k % 2 ? '#8d7d6c' : '#4c423c', { vary: 0.1, snow: 0.4 });
    b.move(top[0] + Math.sin(a) * w, top[1] - 0.03, top[2] + Math.cos(a) * w, () => b.lathe([[0.02, 0], [0.013, 0.06], [0, 0.07 + r() * split]], 4, { smooth: false }));
  }
  for (const [f, a, long] of arms) {
    b.use('#332e2d', { vary: 0.08, snow: 0.9 });
    limb(b, at(f), unit([Math.sin(a), 0.62, Math.cos(a)]), long, wide(f) * 0.55, 2);
  }
  for (let k = 0; k < 5; k++) {
    const a = k * 1.26 + r() * 0.5;
    b.use('#2b2523', { snow: 0.5 }).tube([[Math.sin(a) * girth * 0.7, 0.1, Math.cos(a) * girth * 0.7], [Math.sin(a) * 0.15, 0.03, Math.cos(a) * 0.15], [Math.sin(a) * 0.26, -0.06, Math.cos(a) * 0.26]], [0.05, 0.034, 0.012], 5);
  }
  // Deux braises éteintes, au fond d'une fente du charbon.
  for (const [f, a, long] of [[0.2, 0.5 + v, 0.09], [0.45, 5.4 + v, 0.065]]) {
    const line = [-1, -0.2, 0.35, 1].map((k, i): Vec3 => {
      const [g, t] = [f + (k * long) / tall, a + (i % 2 ? 0.2 : -0.12)];
      return [at(g)[0] + Math.sin(t) * wide(g) * 0.97, at(g)[1], at(g)[2] + Math.cos(t) * wide(g) * 0.97];
    });
    b.use('#743019', { vary: 0.05, snow: 0 }).tube(line, [0.003, 0.012, 0.01, 0.002], 4);
  }
  return wash(b.build(0.45), ([x, y, z], c) => {
    if (c[0] > c[2] * 1.9) return c;
    const out = Math.hypot(x - lean * (y / tall) ** 2, z);
    return blend(c, [150, 138, 126], 0.62 * smoothstep(0.1, 0.42, out) * smoothstep(0.2, 0.7, y) + 0.12 * (Math.sin(y * 31 + x * 17) > 0.6 ? 1 : 0));
  });
};

const speckSnag = (): MeshData => {
  const b = new Builder(1341);
  b.use('#332c29', { vary: 0.04 }).tube([[0, -0.05, 0], [0.03, 0.45, 0], [0.12, 0.85, 0.02]], [0.12, 0.075, 0.03], 5);
  for (const [y, a, l] of [[0.42, 0.6, 0.42], [0.55, 3.5, 0.46], [0.66, 1.9, 0.36], [0.74, 5, 0.34]]) {
    const [x, z] = [Math.sin(a), Math.cos(a)];
    b.use('#5b504a', { vary: 0.1 }).tube([[0.05, y, 0], [0.05 + x * l * 0.6, y + l * 0.35, z * l * 0.6], [0.05 + x * l, y + l * 0.9, z * l]], [0.045, 0.034, 0.012], 3);
  }
  return b.build(0.3);
};

// --------------------------------------------------------- tourbière

const WET = '#38281f';
const DRY = '#7a563b';
const SOD = '#7f8f3c';

/** Une brique de tourbe : `dry` dit ce que le vent en a déjà bu. */
const brick = (b: Builder, x: number, y: number, z: number, yaw: number, dry: number, tip = 0): void =>
  void b.use(mix(WET, DRY, clamp(dry, 0, 1)), { vary: 0.09, snow: 1 }).move(x, y, z, () => b.turn(yaw, () => b.roll(tip, () => b.box(0.165, 0.062, 0.088, { bevel: 0.01 }))));

/** Un muret à claire-voie : un rang en long, un rang en travers, et du jour entre les briques. */
function drying(b: Builder, x: number, y: number, z: number, yaw: number, rows: readonly number[], bow = 0): void {
  b.move(x, y, z, () => b.turn(yaw, () => rows.forEach((n, row) => {
    const step = row % 2 ? 0.142 : 0.205;
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * step + (b.random() - 0.5) * 0.014;
      brick(b, u, row * 0.062 - 0.012, bow * u * u, (row % 2 ? Math.PI / 2 : 0) - bow * u * 2 + (b.random() - 0.5) * 0.16, 0.3 + row * 0.13 + b.random() * 0.25);
    }
  })));
}

/** Quatre briques debout qui s'épaulent, une cinquième en chapeau. */
function stook(b: Builder, x: number, y: number, z: number, yaw: number): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    for (let k = 0; k < 4; k++) {
      b.turn((k * TAU) / 4 + (b.random() - 0.5) * 0.2, () => b.move(0, -0.015, 0.088, () => b.pitch(-0.32, () => {
        b.use(mix(WET, DRY, 0.35 + b.random() * 0.5), { vary: 0.08, snow: 1 }).box(0.088, 0.17, 0.058, { bevel: 0.01 });
      })));
    }
    brick(b, 0, 0.142, 0, 0.5, 0.95, 0.08);
  }));
}

/** Une touffe de linaigrettes : des tiges fines, des houppes de coton. */
function cotton(b: Builder, x: number, y: number, z: number, n: number, s = 1): void {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + b.random() * 0.7;
    const lean = 0.1 + b.random() * 0.26;
    const [u, w, h] = [Math.sin(a) * lean, Math.cos(a) * lean, (0.17 + b.random() * 0.12) * s];
    const foot: Vec3 = [x + Math.sin(a) * 0.025, y - 0.03, z + Math.cos(a) * 0.025];
    b.use(k % 2 ? '#8f9a4a' : '#7a8a3f', { vary: 0.1, sway: 0.16, snow: 0.3 }).blade(foot, [u, 1, w], h + 0.03, 0.014, [Math.sin(a), 0.5, Math.cos(a)]);
    const l = (h + 0.03) / Math.hypot(u, 1, w);
    b.use('#fffaf0', { vary: 0.03, sway: 0.16, snow: 0.6 }).move(foot[0] + u * l, foot[1] + l, foot[2] + w * l, () => {
      // Une houppe ébouriffée, deux mèches au vent.
      b.ball(0.029 * s, 0.035 * s, 0.029 * s, { detail: 0, under: 0.86, rough: 0.16 });
      for (const t of [a, a + 2.4]) b.blade([0, 0, 0], [Math.sin(t), 0.55, Math.cos(t)], 0.05 * s, 0.034 * s, [Math.sin(t) * 0.5, 1, Math.cos(t) * 0.5], 0.97, 0.16, 0.008);
    });
  }
}

/** La bêche à tourbe : tout en bois, une aile sur le côté pour trancher la brique d'un seul coup. */
function spade(b: Builder, x: number, y: number, z: number, yaw: number, lean: number): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.pitch(lean, () => {
    b.use('#c08f58', { vary: 0.03, snow: 0.3 }).move(0, -0.07, 0, () => b.box(0.1, 0.2, 0.024, { bevel: 0.007 }));
    b.move(0.044, -0.07, 0.036, () => b.box(0.018, 0.13, 0.07, { bevel: 0.005 }));
    b.use(WOOD_DARK, { snow: 0.3 }).move(0, 0.115, 0, () => b.box(0.06, 0.034, 0.036, { bevel: 0.008 }));
    pole(b, [0, 0.1, 0], [0, 0.5, 0], 0.016, WOOD_PALE, { tip: 'none', bend: 0.3 });
    pole(b, [-0.065, 0.5, 0], [0.065, 0.5, 0], 0.017, WOOD_PALE, { both: true, bend: 0 });
  })));
}

const POOL = 0.105;
/** Le sol du chantier : la tranchée aux bords francs, une marche, puis la lande qui redescend. */
function cutting(b: Builder, [hx, hz]: Point, [cx, cz]: Point, high: number): void {
  const around = 28;
  const edge = outline(b);
  const trench = (a: number, more: number): Point => {
    const r = (Math.abs(Math.sin(a) / (hx + more)) ** 7 + Math.abs(Math.cos(a) / (hz + more)) ** 7) ** (-1 / 7);
    return [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
  };
  const ring = (y: number, put: (a: number) => Point): Vec3[] => Array.from({ length: around }, (_, k) => {
    const [x, z] = put((k / around) * TAU);
    return [x, y, z];
  });
  const land = (f: number) => (a: number): Point => [Math.sin(a) * 0.6 * f * edge(a), Math.cos(a) * 0.6 * f * edge(a)];
  const step = lerp(POOL, high, 0.5);
  const rows = [ring(POOL - 0.01, (a) => trench(a, 0)), ring(step, (a) => trench(a, 0.004)), ring(step + 0.002, (a) => trench(a, 0.045)), ring(high, (a) => trench(a, 0.049)), ring(high - 0.012, land(0.86)), ring(-0.1, land(1.08))];
  const hues = ['', '#2b1d17', '#4a3427', '#32231b', '#5a4230', '#66703a'];
  b.use(WET, { snow: 0.9 });
  bands(b, rows, (row) => times(hues[row], 1 + (b.random() - 0.5) * 0.14));
  // L'eau noire, et deux ou trois lames de ciel.
  b.use('#1b2226', { snow: 0, vary: 0 });
  const shore = ring(POOL, (a) => trench(a, 0.002));
  shore.forEach((p, k) => b.face([[cx, POOL, cz], p, shore[(k + 1) % around]]));
  b.use('#2c3a44', { glow: 1, snow: 0, vary: 0.1 });
  for (const [u, w, l] of [[-0.35, 0.25, 0.5], [0.3, -0.3, 0.42], [0.42, 0.42, 0.26]]) {
    const [x, z, long] = [cx + u * hx, cz + w * hz, l * hx];
    b.face([[x - long, POOL + 0.003, z + 0.01], [x + long * 0.2, POOL + 0.003, z + 0.024], [x + long, POOL + 0.003, z - 0.008], [x - long * 0.1, POOL + 0.003, z - 0.02]]);
  }
}

/** Le front de taille : deux gradins de briques encore dans la terre, sous leur couverture d'herbe. */
function bench(b: Builder, x: number, z: number, yaw: number, wide: number, y: number, rows: number): void {
  const w = 0.168;
  b.move(x, y, z, () => b.turn(yaw, () => {
    const long = wide * w;
    b.use(SOD, { vary: 0.03 }).move(rows > 1 ? -w * 0.4 : 0, -0.09, -0.12, () => b.ball(long * 0.6, 0.05 + rows * 0.11, 0.19, { detail: 1, rough: 0.05, flat: true, under: 0.7 }));
    for (let row = 0; row < rows; row++) {
      for (let k = 0; k < wide; k++) {
        // Au bord, le rang du haut est déjà parti : on en est là.
        if (row && k === wide - 1) continue;
        b.use([WET, '#432f24', '#4d3729'][(k + row * 2) % 3], { vary: 0.08, snow: 0.8 });
        b.move((k - (wide - 1) / 2) * w, row * 0.098, -row * 0.075 + (b.random() - 0.5) * 0.012, () => b.box(w - 0.012, 0.094, 0.2, { bevel: 0.009 }));
      }
    }
    for (let k = 0; k < wide - 1; k++) {
      const u = (k - (wide - 1) / 2) * w;
      b.use(k % 2 ? SOD : '#8d9a45', { vary: 0.07 }).move(u, rows * 0.098 - 0.006, -(rows - 1) * 0.075 - 0.01, () => b.box(w + 0.004, 0.036, 0.215, { bevel: 0.014 }));
      tuft(b, [u + (b.random() - 0.5) * 0.08, rows * 0.098 + 0.02, -(rows - 1) * 0.075 - 0.05], 1.15);
    }
  }));
}

const BOGS = [
  { pool: [0.27, 0.15], heart: [-0.06, 0.02], bench: [-0.06, -0.32, 0.05, 4], walls: [[0.41, 0.06, 1.45, [3, 4, 2, 3, 1], 0.2]], stooks: [[-0.14, 0.38, 0.3]], spade: [0.23, -0.23, -0.5, -0.22], rest: [0.26, -0.31], cotton: [[-0.5, 0.16, 6, 1.1], [0.2, 0.47, 5, 0.95], [-0.47, -0.2, 4, 0.9]] },
  { pool: [0.17, 0.26], heart: [-0.03, 0], bench: [-0.32, -0.02, 1.52, 4], walls: [[0.34, -0.1, 1.72, [3, 4, 3, 3, 2], -0.25]], stooks: [[0.24, 0.38, 0.8]], spade: [0.02, -0.38, 0.6, -0.2], rest: [0.05, -0.43], cotton: [[-0.18, 0.47, 7, 1.1], [0.48, 0.24, 4, 0.9], [0.16, -0.48, 4, 1]] },
  { pool: [0.3, 0.13], heart: [0.02, 0.05], bench: [0.2, -0.27, -0.35, 3], walls: [[-0.27, -0.3, 0.55, [3, 4, 3, 3, 1], 0]], stooks: [[0.42, 0.2, 0.2], [0.14, 0.42, 1]], spade: [-0.42, 0.06, 0.9, -0.24], rest: [-0.45, 0.06], cotton: [[-0.24, 0.42, 7, 1.1], [0.52, -0.14, 5, 0.9]] },
] as const;

/** Une tourbière : on y taille la terre en briques, on les empile au vent, et l'hiver elles brûlent. */
const peat = (v: number, low: boolean): MeshData => {
  const b = new Builder(1351 + v);
  const o = BOGS[v];
  const high = 0.185;
  cutting(b, low ? [o.pool[0] + 0.06, o.pool[1] + 0.06] : o.pool, low ? [o.heart[0], o.heart[1] - 0.02] : o.heart, low ? 0.17 : high);
  const [x, z, yaw, wide] = o.bench;
  if (low) {
    // Il ne reste qu'un lambeau du front, un rang de briques et des mottes.
    bench(b, x * 1.15, z * 1.24, yaw, 2, 0.12, 1);
    for (const [u, w, turn] of o.walls) drying(b, u * 1.08, 0.15, w, turn, [2, 1], 0);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + v;
      const s = 0.03 + b.random() * 0.025;
      b.use(k % 2 ? WET : '#5d4230', { vary: 0.1 }).move(Math.sin(a) * 0.43, 0.14, Math.cos(a) * 0.43, () => hew(b, lump(b, s * 2, s * 1.3, s * 1.6, { foot: 0.07 }), [k % 2 ? WET : '#5d4230']));
    }
  } else {
    bench(b, x, z, yaw, wide, high - 0.03, 2);
    for (const [u, w, turn, rows, bow] of o.walls) drying(b, u, high - 0.01, w, turn, rows, bow);
    for (const [u, w, turn] of o.stooks) stook(b, u, high - 0.025, w, turn);
  }
  const [u, w] = low ? o.rest : o.spade;
  spade(b, u, high - 0.05, w, o.spade[2], o.spade[3]);
  o.cotton.forEach(([u, w, n, s], k) => {
    if (low && k > 1) return;
    cotton(b, u, 0.11, w, n, s);
    tuft(b, [u + 0.05, 0.09, w], 1.2);
  });
  // Des joncs au bord de l'eau.
  for (let k = 0; k < 5; k++) b.use('#6f8a3c', { vary: 0.12, sway: 0.2, snow: 0.3 }).blade([o.heart[0] - o.pool[0] * 0.8 + b.random() * 0.07, POOL - 0.03, o.heart[1] + o.pool[1] * 0.6 - b.random() * 0.06], [(b.random() - 0.5) * 0.5, 1, (b.random() - 0.5) * 0.5], 0.17 + b.random() * 0.08, 0.018, [0.3, 0.8, 0.3]);
  return b.build(0.6);
};

// ------------------------------------------------- basalte et obsidienne

const BASALT = ['#5d5a60', '#6a6562', '#504f57'] as const;
const CAPS = ['#757070', '#827a75', '#696568'] as const;
const GLASS = ['#1b1c21', '#101114', '#26272e'] as const;

/** Une colonne : ses pans, ses arêtes rabattues qui prennent la lumière, son dessus de travers. */
function column(b: Builder, foot: readonly Vec3[], low: number, high: number, slope: Point, color: string, cap: string, soft = 0.013): void {
  const heart = foot.reduce<Vec3>((s, p) => along(s, p, 1 / foot.length), [0, 0, 0]);
  const lid = (p: Vec3): number => high + (p[0] - heart[0]) * slope[0] + (p[2] - heart[2]) * slope[1];
  const up = (p: Vec3, y: number): Vec3 => [p[0], y, p[2]];
  const n = foot.length;
  const luck = (k: number): number => 1 + (b.random() - 0.5) * k;
  if (far()) {
    foot.forEach((p, k) => {
      const q = foot[(k + 1) % n];
      b.face([up(p, low), up(q, low), up(q, lid(q)), up(p, lid(p))], 1, times(color, luck(0.16)));
    });
    b.face(foot.map((p) => up(p, lid(p))), 1, times(cap, 1));
    return;
  }
  const corner = foot.map((p, k) => [foot[(k + n - 1) % n], foot[(k + 1) % n]].map((q) => along(p, unit(sub(q, p)), Math.min(soft, 0.3 * Math.hypot(...sub(q, p))))));
  const crown = inset(foot, soft * 1.1).map((p) => up(p, lid(p)));
  const bright = mix(color, '#fff1dd', 0.24);
  foot.forEach((_, k) => {
    const [[a, c], [d]] = [corner[k], corner[(k + 1) % n]];
    const m = (k + 1) % n;
    const rise = (p: Vec3): Vec3 => up(p, lid(p) - soft);
    b.face([up(c, low), up(d, low), rise(d), rise(c)], 1, times(color, luck(0.18)));
    b.face([up(a, low), up(c, low), rise(c), rise(a)], 1, times(bright, luck(0.08)));
    b.face([rise(a), rise(c), crown[k]], 1, times(mix(cap, '#fff1dd', 0.35), 1));
    b.face([rise(c), rise(d), crown[m], crown[k]], 1, times(mix(cap, '#fff1dd', 0.3), luck(0.06)));
  });
  b.face(crown, 1, times(cap, luck(0.1)));
}

/** Un éclat d'obsidienne : du verre noir, quelques grandes facettes et des arêtes vives. */
function glass(b: Builder, cuts: readonly Cut[]): void {
  hew(b, cuts, GLASS, { vary: 0.2, rim: 0.007, edge: '#d3dae8', shine: true });
}

/** Des pointes de verre : une alvéole aux pans droits, brisée en biseau. */
function spike(b: Builder, foot: readonly Vec3[], high: number): Cut[] {
  const heart = foot.reduce<Vec3>((s, p) => along(s, p, 1 / foot.length), [0, 0, 0]);
  const cuts: Cut[] = [[[0, -1, 0], 0.1]];
  foot.forEach((p, k) => {
    const q = foot[(k + 1) % foot.length];
    const n = unit([p[2] - q[2], 0.004 + b.random() * 0.02, q[0] - p[0]]);
    cuts.push([n, dot(n, [p[0], 0.1, p[2]])]);
  });
  const spin = b.random() * 6;
  for (let k = 0; k < 3; k++) {
    const a = spin + k * 2.1 + b.random() * 0.8;
    const n = unit([Math.sin(a), 0.8 + b.random() * 0.9, Math.cos(a)]);
    cuts.push([n, dot(n, [heart[0], high, heart[2]])]);
  }
  return cuts;
}

const hexagon = (b: Builder, r: number): Vec3[] => Array.from({ length: 6 }, (_, k) => {
  const a = ((k + (b.random() - 0.5) * 0.25) / 6) * TAU;
  return [Math.sin(a) * r * (0.92 + b.random() * 0.16), 0, Math.cos(a) * r * (0.92 + b.random() * 0.16)];
});

const ORGANS = [
  { peak: [-0.12, -0.16], tall: 0.5, spread: 0.11, lean: [0.1, 0.04], vein: 0.5, off: 0.06, fallen: [[0.34, 0.36, 0.9, 0.3]] },
  { peak: [0.16, -0.12], tall: 0.58, spread: 0.075, lean: [-0.1, 0.08], vein: 2.3, off: 0.02, fallen: [[-0.36, 0.32, -0.5, 0.26], [0.1, 0.48, 1.3, 0.2]] },
  { peak: [-0.02, -0.22], tall: 0.38, spread: 0.2, lean: [0.03, -0.1], vein: 1.5, off: -0.05, fallen: [[0.4, 0.3, 0.2, 0.28]] },
] as const;

/** Des orgues de basalte, serrées comme les tuyaux, et la veine de verre noir qui les traverse. */
const basalt = (v: number, low: boolean): MeshData => {
  const b = new Builder(1371 + v);
  const o = ORGANS[v];
  bare(b, 0.6, '#4d4543');
  const seeds = scatter(b, 0.178, 0.86, 0.34);
  const inside = outline(b);
  b.within([1, o.lean[0], 0, 0, 0, 1, 0, 0, 0, o.lean[1], 1, 0], () =>
    seeds.forEach(([x, z], k) => {
      const luck = [b.random(), b.random(), b.random(), b.random()];
      if (Math.hypot(x, z) > 0.47 * inside(Math.atan2(x, z))) return;
      const near = Math.exp(-((x - o.peak[0]) ** 2 + (z - o.peak[1]) ** 2) / o.spread);
      const high = 0.1 + o.tall * near + (luck[0] - 0.5) * 0.17;
      const vein = Math.abs(x * Math.cos(o.vein) - z * Math.sin(o.vein) - o.off) < 0.075;
      const foot = cell(seeds, k, 0.004);
      if (vein && !(low && luck[1] > 0.45)) return glass(b, spike(b, foot, low ? 0.12 + luck[0] * 0.08 : high + 0.03 + luck[2] * 0.08));
      if (low && luck[1] > 0.72) return;
      const top = low ? 0.05 + high * 0.27 : Math.max(0.07, high);
      const slope: Point = low ? [(luck[2] - 0.5) * 1.1, (luck[3] - 0.3) * 0.9] : [(luck[2] - 0.5) * 0.3, (luck[3] - 0.5) * 0.3];
      b.use(BASALT[k % 3], { snow: 1 });
      const [color, cap] = [BASALT[Math.floor(luck[1] * 2.99)], low ? '#8f8781' : luck[3] > 0.88 ? '#86644f' : CAPS[k % 3]];
      // Les plus hautes ont des joints : la colonne s'est rompue en tambours.
      const joint = !low && high > 0.4 && luck[1] > 0.45 ? high * (0.45 + luck[2] * 0.2) : 0;
      if (joint) column(b, foot, -0.12, joint, [0, 0], color, cap);
      column(b, joint ? inset(foot, 0.006) : foot, joint ? joint - 0.012 : -0.12, top, slope, color, cap);
    }),
  );
  o.fallen.forEach(([x, z, yaw, long], k) => {
    const foot = hexagon(b, 0.082);
    const color = BASALT[(k + v) % 3];
    b.use(color, { snow: 1 });
    b.move(x, 0.09, z, () => b.turn(yaw, () => b.pitch(Math.PI / 2 + 0.06, () => {
      column(b, foot, -0.005, long / 2, [0.12, 0.2], color, '#8f8781');
      b.pitch(Math.PI, () => column(b, foot.map(([p, , q]): Vec3 => [p, 0, -q]).reverse(), -0.005, long / 2, [0.2, -0.1], color, '#8f8781'));
    })));
  });
  // Au pied : des éclats de verre, des tessons de colonne.
  const chips = low ? 9 : 5;
  for (let k = 0; k < chips; k++) {
    const a = k * 2.4 + v + b.random();
    const f = low ? 0.16 + b.random() * 0.38 : 0.46 + b.random() * 0.1;
    const s = (low ? 0.07 : 0.085) + b.random() * 0.06;
    b.move(Math.sin(a) * f, 0.03, Math.cos(a) * f, () => glass(b, lump(b, s, s * (0.9 + b.random() * 0.6), s * 0.75, { sides: 4, chips: 3, wild: 0.35, taper: 0.45, foot: 0.05 })));
  }
  for (let k = 0; k < (low ? 13 : 6); k++) {
    const a = k * 2.4 + 1 + b.random();
    const f = low ? 0.12 + b.random() * 0.44 : 0.48 + b.random() * 0.1;
    const s = 0.04 + b.random() * 0.045;
    b.use(BASALT[k % 3], { snow: 1 }).move(Math.sin(a) * f, 0.03, Math.cos(a) * f, () => hew(b, lump(b, s * 1.5, s, s * 1.2, { foot: 0.03 }), [k % 3 ? BASALT[k % 3] : '#8a4a30']));
  }
  return soiled(b.build(0.6), '#453c39', 0.14);
};

// ------------------------------------------------- petites choses

const SCORIA = ['#3b3536', '#7a3d28', '#4a4040', '#8f4a2e', '#322d2f'] as const;

/** Des scories : une pierre qui a bouilli, noire, que la rouille prend par plaques. */
const cinder = (v: number): MeshData => {
  const b = new Builder(1391 + v);
  const big = [[[0, 0, 0.115], [0.17, 0.07, 0.07]], [[-0.07, 0.03, 0.085], [0.09, -0.06, 0.1], [0.05, 0.13, 0.05]]][v];
  big.forEach(([x, z, s], k) => {
    b.use(SCORIA[k], { vary: 0.05, snow: 0.9 }).move(x, s * 0.42, z, () => b.turn(b.random() * 6, () => b.ball(s, s * 0.85, s * 0.88, { detail: s > 0.08 ? 1 : 0, rough: 0.3, flat: true, under: 0.6 })));
  });
  for (let k = 0; k < 8; k++) {
    const a = k * 2.4 + v;
    const f = 0.13 + (k / 8) * 0.17;
    const s = 0.02 + b.random() * 0.026;
    b.use(SCORIA[k % 5], { vary: 0.12, snow: 0.8 }).move(Math.sin(a) * f, s * 0.4, Math.cos(a) * f, () => b.turn(b.random() * 6, () => b.ball(s * 1.1, s * 0.8, s, { detail: 0, rough: 0.2, flat: true, under: 0.65 })));
  }
  return wash(b.build(0.6), ([x, y, z], c) => blend(c, times('#a4512d', 1), 0.75 * smoothstep(0.35, 0.8, Math.sin(x * 23 + v * 2) * Math.sin(z * 19 + 1) + Math.sin(y * 31 + v) * 0.5)));
};

/** Une fumerolle : un petit cratère ourlé de soufre, et le feu au fond. */
const vent = (): MeshData => {
  const b = new Builder(1401);
  const around = 11;
  // Chaque anneau est bousculé : la croûte a poussé là où la vapeur est passée.
  const ring = (f: number, y: number, wild: number): Vec3[] => Array.from({ length: around }, (_, k) => {
    const a = ((k + (b.random() - 0.5) * 0.5) / around) * TAU;
    const r = f * (1 + (b.random() - 0.5) * wild);
    return [Math.sin(a) * r, y + (b.random() - 0.5) * wild * 0.16, Math.cos(a) * r];
  });
  const rows = [ring(0.062, 0.085, 0), ring(0.088, 0.165, 0.2), ring(0.135, 0.19, 0.34), ring(0.175, 0.135, 0.2), ring(0.26, 0.06, 0.2), ring(0.36, -0.07, 0.1)];
  const hues = [[], ['#9c4a18', '#7f3413'], ['#eec63a', '#c98a1e'], ['#e3bd2c', '#f2d548', '#cf9c22', '#f7e272'], ['#4d423e', '#5a4838', '#584636'], ['#453c3a', '#393233']];
  b.use(SCORIA[0], { snow: 0.4 });
  // Le soufre s'éteint dans la cendre, plus bas d'un côté que de l'autre.
  bands(b, rows, (row, k) => times(row === 4 && k % 5 < 2 ? '#8d7432' : hues[row][Math.floor(b.random() * hues[row].length)], 1 + (b.random() - 0.5) * 0.16));
  b.use('#e25200', { glow: 2, snow: 0, vary: 0.12 });
  rows[0].forEach((p, k) => b.face([[0, 0.08, 0], p, rows[0][(k + 1) % around]]));
  // Le soufre a coulé, et cristallisé plus bas.
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    const f = 0.19 + b.random() * 0.12;
    const s = 0.022 + b.random() * 0.026;
    b.use(['#ecc93c', '#cf9c22', '#f7e272'][k % 3], { vary: 0.08, snow: 0.3 }).move(Math.sin(a) * f, 0.2 - f * 0.62, Math.cos(a) * f, () => b.ball(s * 1.3, s * 0.7, s, { detail: 0, rough: 0.15, flat: true }));
  }
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + 0.6;
    const s = 0.04 + b.random() * 0.03;
    b.use(SCORIA[k], { vary: 0.1 }).move(Math.sin(a) * 0.33, 0.01, Math.cos(a) * 0.33, () => b.ball(s, s * 0.8, s * 0.9, { detail: 0, rough: 0.2, flat: true, under: 0.65 }));
  }
  return b.build(0.55);
};

/** Le lis de cendre : la première couleur qui revient après le feu. */
const ashlily = (): MeshData => {
  const b = new Builder(1411);
  const r = b.random;
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + r() * 0.5;
    b.use(k % 2 ? '#5d6b3c' : '#4a5634', { vary: 0.1, sway: 0.08, snow: 0.5 }).blade([Math.sin(a) * 0.02, -0.02, Math.cos(a) * 0.02], [Math.sin(a), 0.75, Math.cos(a)], 0.17 + r() * 0.05, 0.036, [-Math.sin(a) * 0.5, 1, -Math.cos(a) * 0.5], 0.95, 0.1, 0.05);
  }
  for (const [x, z, h, a] of [[0.01, 0.02, 0.29, 0.4], [-0.09, 0.05, 0.22, 4.4], [0.09, 0.07, 0.2, 1.2], [0.03, -0.1, 0.24, 2.9]]) {
    const [u, w] = [Math.sin(a) * 0.045, Math.cos(a) * 0.045];
    const sway = 0.2;
    b.use('#5b4a34', { sway, snow: 0.2 }).tube([[x * 0.4, -0.03, z * 0.4], [x, h * 0.6, z], [x + u, h, z + w]], [0.009, 0.008, 0.007], 3);
    const up: Vec3 = unit([u * 9, 1, w * 9]);
    const side = unit(cross(up, [0, 0, 1]));
    const back = cross(up, side);
    for (let p = 0; p < 6; p++) {
      const c = (p / 6) * TAU;
      const d: Vec3 = [side[0] * Math.cos(c) + back[0] * Math.sin(c), side[1] * Math.cos(c) + back[1] * Math.sin(c), side[2] * Math.cos(c) + back[2] * Math.sin(c)];
      b.use(p % 2 ? '#bd0805' : '#dc1207', { sway, vary: 0.05, snow: 0.1 }).blade([x + u, h - 0.004, z + w], along(d, up, 0.75), 0.092, 0.048, up, 1, sway, 0.022);
    }
    for (let p = 0; p < 3; p++) {
      const c = p * 2.1 + 0.5;
      b.use('#ffc94a', { sway, snow: 0 }).blade([x + u, h, z + w], along(up, [Math.sin(c), 0, Math.cos(c)], 0.4), 0.062, 0.012, up, 1, sway);
    }
  }
  return b.build(0);
};

/** Un coin de marais fleuri : des joncs, des iris jaunes, des linaigrettes. */
const bogflower = (): MeshData => {
  const b = new Builder(1421);
  const r = b.random;
  for (let k = 0; k < 15; k++) {
    const a = k * 2.4;
    const f = 0.03 + (k / 15) * 0.13;
    b.use(['#4f7a38', '#6c9444', '#3f6a35'][k % 3], { vary: 0.08, sway: 0.2, snow: 0.4 }).blade([Math.sin(a) * f, -0.06, Math.cos(a) * f], [Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3], 0.27 + r() * 0.15, 0.032, [Math.sin(a) * 0.6, 0.7, Math.cos(a) * 0.6]);
  }
  for (const [x, z, h] of [[0.04, 0.06, 0.35], [-0.09, 0.02, 0.29], [0.09, -0.07, 0.31], [-0.02, -0.1, 0.38]]) {
    b.use('#5f8a3e', { sway: 0.2, snow: 0.2 }).blade([x * 0.7, -0.03, z * 0.7], [x * 0.9, 1, z * 0.9], h + 0.02, 0.018, [0.2, 1, 0.3]);
    for (let p = 0; p < 3; p++) {
      const c = p * 2.094 + x * 9;
      b.use('#f4d800', { sway: 0.2, vary: 0.05, snow: 0.1 }).blade([x, h, z], [Math.sin(c), 0.35, Math.cos(c)], 0.085, 0.064, [0, 1, 0], 1, 0.2, 0.05);
      b.use('#fff04a', { sway: 0.2, vary: 0.05, snow: 0.1 }).blade([x, h, z], [Math.sin(c + 1.05) * 0.4, 1, Math.cos(c + 1.05) * 0.4], 0.058, 0.03, [Math.sin(c + 1.05), 0.6, Math.cos(c + 1.05)], 1, 0.2);
    }
  }
  b.move(0.14, 0, 0.1, () => cotton(b, 0, 0, 0, 4, 1));
  b.move(-0.15, 0, -0.08, () => cotton(b, 0, 0, 0, 3, 0.9));
  return b.build(0);
};

/** La bruyère : des coussins bas, verts au pied, violets dessus, et des brins qui les ébouriffent. */
const heather = (): MeshData => {
  const b = new Builder(1431);
  const r = b.random;
  for (const [x, z, rad, n] of [[0, 0, 0.165, 27], [0.2, 0.09, 0.115, 15], [-0.17, 0.11, 0.12, 15], [0.06, -0.19, 0.1, 10], [-0.16, -0.12, 0.08, 7]]) {
    b.use('#86508d', { vary: 0.1, sway: 0.03, snow: 0.8 }).move(x, 0.01, z, () => b.turn(r() * 6, () => b.ball(rad, rad * 0.64, rad, { detail: 0, rough: 0.1 })));
    for (let k = 0; k < n; k++) {
      const up = 1 - ((k + 0.5) / n) * 0.92;
      const a = k * 2.4 + r() * 0.4;
      const flat = Math.sqrt(1 - up * up);
      const d: Vec3 = [Math.sin(a) * flat, up, Math.cos(a) * flat];
      b.use(k % 5 === 4 ? '#66803f' : ['#a163a6', '#b577b6', '#c48cc4', '#8f5496'][k % 4], { vary: 0.05, sway: 0.06, snow: 0.8 });
      b.blade([x + d[0] * rad * 0.9, 0.01 + d[1] * rad * 0.56, z + d[2] * rad * 0.9], [d[0] * 0.8, d[1] + 0.9, d[2] * 0.8], 0.074 + r() * 0.026, 0.044, unit([d[0], d[1] + 0.3, d[2]]), 0.88 + 0.16 * up);
    }
  }
  return wash(b.build(0.2), ([x, y, z], c) => blend(times('#4f6534', 1), c, smoothstep(0, 0.07, y + 0.025 * Math.sin(x * 30) * Math.sin(z * 27))));
};

/** Un éboulis : des dalles claires qui ont glissé les unes sur les autres. */
const scree = (): MeshData => {
  const b = new Builder(1441);
  for (let k = 0; k < 17; k++) {
    const a = k * 2.4 + b.random() * 0.6;
    const f = Math.sqrt(k / 17) * 0.33;
    const s = (0.12 - k * 0.003) * (0.8 + b.random() * 0.5);
    b.use('#cfc6b6', { snow: 1 }).move(Math.sin(a) * f, 0.055 - f * 0.13, Math.cos(a) * f, () => b.turn(a, () => b.pitch(0.12 + b.random() * 0.3, () => hew(b, lump(b, s * 1.7, s * 0.34, s * 1.25, { sides: 5, chips: 1, wild: 0.16, taper: 0.3, foot: 0.02 }), [['#d8d0c1', '#b3aca0', '#cbc0ae', '#e4ddd0'][k % 4]], { vary: 0.07 }))));
  }
  return b.build(0.6);
};

// ------------------------------------------------- le cratère et sa lave

/** Un lac de lave vu de haut : des plaques de croûte noire que le feu sépare. */
const lava = (): MeshData => {
  const b = new Builder(1451);
  const seeds: Point[] = [[0.03, -0.02]];
  // Les germes du dernier rang restent dehors : ils ne servent qu'à déchirer le bord.
  for (const [n, wide] of [[5, 0.3], [9, 0.6], [13, 0.88], [20, 1.13]]) {
    for (let k = 0; k < n; k++) {
      const a = ((k + (b.random() - 0.5) * 0.8) / n) * TAU + wide * 4;
      const f = wide + (b.random() - 0.5) * (n === 20 ? 0.05 : 0.17);
      seeds.push([Math.sin(a) * f, Math.cos(a) * f]);
    }
  }
  const open = new Set([3, 8, 11, 19]);
  for (let k = 0; k < 28; k++) {
    // Le bord reste déchiré, mais ses pointes ne sortent pas du cratère.
    const ring = cell(seeds, k).map(([u, , w]): Vec3 => {
      const l = Math.hypot(u, w);
      const pull = l > 1 ? (1 + (l - 1) * 0.2) / l : 1;
      return [u * pull, 0, w * pull];
    });
    const n = ring.length;
    const [x, z] = seeds[k];
    const plate = inset(ring, open.has(k) ? 0.085 : 0.016 + b.random() * 0.026);
    b.use('#f58a00', { glow: 2, snow: 0, vary: 0 });
    ring.forEach((p, i) => b.face([p, ring[(i + 1) % n], plate[(i + 1) % n], plate[i]]));
    const tilt: Point = [(b.random() - 0.5) * 0.06, (b.random() - 0.5) * 0.06];
    const lift = (p: Vec3, y: number): Vec3 => [p[0], y + (p[0] - x) * tilt[0] + (p[2] - z) * tilt[1], p[2]];
    const top = inset(plate, 0.012).map((p) => lift(p, 0.024));
    b.use('#2a2120', { snow: 0 });
    const tone = (hex: string): Vec3 => times(hex, 1 + (b.random() - 0.5) * 0.3);
    plate.forEach((p, i) => {
      const m = (i + 1) % n;
      b.face([p, plate[m], top[m], top[i]], 1, tone('#6e2413'));
      b.face([top[i], top[m], lift([x, 0, z], 0.034)], 1, tone(['#2d2423', '#231c1d', '#382b28'][(i + k) % 3]));
    });
  }
  return wash(b.build(0), ([x, , z], c, glow) => {
    if (!glow) return c;
    const [near, next] = seeds.map(([u, w]) => Math.hypot(x - u, z - w)).sort((p, q) => p - q);
    return blend(times('#f58a00', 1), times('#bd2600', 1), smoothstep(0, 0.045, (next - near) / 2));
  });
};

/** Le bord d'un cratère : une couronne de roches noires et rouille, ébréchée, brûlée au dedans. */
const crater = (): MeshData => {
  const b = new Builder(1461);
  const around = 34;
  const hues = ['#353032', '#443a38', '#6f3b29', '#2f2a2c', '#544844'];
  const crest = (a: number): number => 0.36 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5 + 2) - 0.2 * Math.exp(-(((((a - 0.5 + Math.PI) % TAU) - Math.PI) / 0.34) ** 2));
  const ring = (f: number, y: (a: number) => number, wild: number): Vec3[] => Array.from({ length: around }, (_, k) => {
    const a = ((k + (b.random() - 0.5) * 0.5 * (wild ? 1 : 0)) / around) * TAU;
    const r = f + (b.random() - 0.5) * wild;
    return [Math.sin(a) * r, y(a) + (b.random() - 0.5) * wild, Math.cos(a) * r];
  });
  b.use(hues[0], { snow: 0.8 });
  const rows = [ring(0.87, () => -0.6, 0), ring(0.91, () => -0.02, 0.04), ring(0.98, (a) => crest(a) * 0.62, 0.05), ring(1.07, crest, 0.07), ring(1.2, (a) => crest(a) * 0.6, 0.07), ring(1.34, () => 0.02, 0.06), ring(1.47, () => -0.6, 0)];
  bands(b, rows, (row, k) => times(row <= 1 ? '#5e2415' : row === 2 ? ['#4a2a22', '#3a2623'][k % 2] : hues[(k * 7 + row * 3) % 5], 1 + (b.random() - 0.5) * 0.3));
  // Les dents, plantées dans la crête et penchées vers le dehors.
  for (let k = 0; k < 19; k++) {
    const a = ((k + b.random() * 0.6) / 19) * TAU;
    const h = crest(a);
    const s = 0.16 + b.random() * 0.13;
    b.move(Math.sin(a) * 1.12, h - 0.16, Math.cos(a) * 1.12, () => b.turn(a, () => b.pitch(0.1 + b.random() * 0.3, () => hew(b, lump(b, s * 1.35, (k % 3 ? 0.2 : 0.3) + b.random() * 0.16, s * 1.05, { sides: 5, chips: 4, wild: 0.3, taper: 0.36, foot: 0.24 }), [hues[k % 5], hues[(k + 1) % 2]], { vary: 0.14, rim: 0.011, edge: '#b39a8a' }))));
  }
  for (let k = 0; k < 15; k++) {
    const a = ((k + b.random() * 0.8) / 15) * TAU;
    const s = 0.12 + b.random() * 0.14;
    b.move(Math.sin(a) * 1.29, 0.04, Math.cos(a) * 1.29, () => b.turn(a, () => b.pitch(0.35, () => hew(b, lump(b, s * 1.3, s, s, { sides: 5, chips: 2, wild: 0.2, taper: 0.3, foot: 0.1 }), [hues[(k * 2) % 5]], { vary: 0.14, rim: 0.011, edge: '#b39a8a' }))));
  }
  return b.build(0.6);
};

export const WILDS: Record<string, () => MeshData> = {
  ...many('willow', 2, willow),
  ...many('willowTrunk', 2, willowTrunk),
  ...many('snag', 3, snag),
  speckWillow,
  speckSnag,
  ...many('peat', 3, (v) => peat(v, false)),
  ...many('peatLow', 3, (v) => peat(v, true)),
  ...many('basalt', 3, (v) => basalt(v, false)),
  ...many('basaltLow', 3, (v) => basalt(v, true)),
  ...many('cinder', 2, cinder),
  vent,
  ashlily,
  bogflower,
  heather,
  scree,
  lava,
  crater,
};
