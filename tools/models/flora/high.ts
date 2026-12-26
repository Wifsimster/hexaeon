import { TAU } from '../buildings.ts';
import { clamp, cross, dice, dot, lerp, smoothstep, sub, unit, type Affine, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, sphere, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Ce qui pousse et ce qui affleure sur les hauteurs : la montagne, ses pierres litées, son pin tordu et ses fleurs rases ;
 * le volcan, ses arbres calcinés, son soufre, et les plantes qui y reviennent les premières.
 */

type Dice = () => number;

const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));

/** Vrai quand on fabrique la version allégée : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length < 40;

const times = (hex: string, k: number): Vec3 => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Vec3;
const blend = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const along = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const flip = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];
const middle = (ring: readonly Vec3[]): Vec3 => ring.reduce<Vec3>((s, p) => along(s, p, 1 / ring.length), [0, 0, 0]);
/** De -k à k. */
const any = (r: Dice, k: number): number => (r() - 0.5) * 2 * k;
const pick = <T>(r: Dice, all: readonly T[]): T => all[Math.floor(r() * all.length)];

/** Repasse un modèle fini au pinceau : `brush` donne la nouvelle couleur de chaque point. */
function wash(m: MeshData, brush: (p: Vec3, c: Vec3, glow: number) => Vec3): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    const c = brush([m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]], [m.col[k * 4], m.col[k * 4 + 1], m.col[k * 4 + 2]], m.mat[k * 4 + 2]);
    for (let i = 0; i < 3; i++) m.col[k * 4 + i] = clamp(Math.round(c[i]), 0, 255);
  }
  return m;
}
/** La terre remonte un peu sur le pied des pierres. */
const soiled = (m: MeshData, soil: string, top: number): MeshData => wash(m, ([, y], c, glow) => (glow ? c : blend(c, times(soil, 0.9), 0.5 * (1 - smoothstep(-0.02, top, y)))));

/** Pose ce que l'on dessine en `p`, son dessus tourné vers `n`. */
function onto(p: Vec3, n: Vec3): Affine {
  const u = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
  const v = cross(u, n);
  return [u[0], n[0], v[0], p[0], u[1], n[1], v[1], p[1], u[2], n[2], v[2], p[2]];
}

// ------------------------------------------------------------ la roche

/** Un coup de scie : on garde ce qui est en deçà de `d` le long de `n`. */
type Cut = readonly [n: Vec3, d: number];
interface Face {
  n: Vec3;
  ring: Vec3[];
}

/** Garde la part d'un contour où `side` est négatif. */
const clip = (ring: readonly Vec3[], side: (p: Vec3) => number): Vec3[] =>
  ring.flatMap((p, k) => {
    const q = ring[(k + 1) % ring.length];
    const [a, b] = [side(p), side(q)];
    const out = a <= 0 ? [p] : [];
    return a > 0 !== b > 0 ? [...out, along(p, sub(q, p), a / (a - b))] : out;
  });

/** Les faces du bloc que laissent tous ces coups de scie. */
function carve(cuts: readonly Cut[]): Face[] {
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
      if (j !== cut) ring = clip(ring, (p) => dot(p, m) - e);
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

interface Chisel {
  /** La largeur de l'arête éclaircie. */
  rim?: number;
  edge?: string;
  vary?: number;
  snow?: number;
  /** Du verre : toutes les arêtes brillent, et certaines faces renvoient le ciel. */
  shine?: boolean;
}

/** Pose un bloc taillé, et rend celles de ses faces que l'on verra. */
export function hew(b: Builder, cuts: readonly Cut[], hues: readonly string[], o: Chisel = {}): Face[] {
  const { rim = 0.012, edge = '#fff4e0', vary = 0.07, snow = 1, shine = false } = o;
  const plain = rim === 0 || far();
  const faces = carve(cuts).filter(({ n }) => n[1] > -0.7);
  faces.forEach(({ n, ring }, k) => {
    const hue = hues[k % hues.length];
    const tone = times(hue, (1 + any(b.random, vary)) * (0.94 + 0.08 * n[1]));
    b.use(hue, { snow, glow: shine && k % 3 === 1 ? 1 : 0 });
    if (plain) return void b.face(ring, 1, tone);
    const inner = inset(ring, rim).map((p) => along(p, n, 0.0025));
    if (shine) {
      b.face(inner, 1, tone).use(edge, { snow, glow: 1 }).face(ring, 1, times(mix(hue, edge, 0.4), 1.03));
      return;
    }
    // Une pierre ne s'use et ne s'éclaire que sur ses arêtes du haut.
    b.face(ring, 1, tone);
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      if (unit(cross(n, sub(q, p)))[1] > -0.45) return;
      const [s, t] = [inner[i], inner[(i + 1) % ring.length]];
      b.face([along(p, n, 0.002), along(q, n, 0.002), blend(q, t, 0.6 + b.random() * 0.7), blend(p, s, 0.6 + b.random() * 0.7)].map((e, j) => (j > 1 ? along(e, n, 0.001) : e)), 1, times(mix(hue, edge, 0.2), 1.02));
    });
  });
  return faces;
}

/** Un bloc rond posé à y = 0 : des pans tout autour, d'autres rabattus vers le ciel, un dessus à peine de travers. */
export function boulder(r: Dice, w: number, h: number, d: number, o: { low?: number; high?: number; box?: number; wild?: number; taper?: number; foot?: number; lid?: number } = {}): Cut[] {
  const { low = 7, high = 5, box = 0.35, wild = 0.2, taper = 0.16, foot = 0.12, lid = 1 } = o;
  const spin = r() * TAU;
  const cut = (n: Vec3): Cut => [n, lerp(Math.hypot((n[0] * w) / 2, n[1] * h, (n[2] * d) / 2), (Math.abs(n[0]) * w) / 2 + Math.abs(n[1]) * h + (Math.abs(n[2]) * d) / 2, box) * (1 + any(r, wild * 0.35))];
  const ring = (count: number, turn: number, up: () => number): Cut[] => Array.from({ length: count }, (_, k) => {
    const a = spin + turn + ((k + any(r, wild)) / count) * TAU;
    return cut(unit([Math.sin(a), up(), Math.cos(a)]));
  });
  return [[[0, -1, 0], foot], ...ring(low, 0, () => taper + any(r, wild * 0.6)), ...ring(high, 0.5, () => 0.8 + r() * 0.7), cut(unit([any(r, wild), 1, any(r, wild)]))].map(([n, d]): Cut => [n, n[1] > 0.95 ? d * lid : d]);
}

/** Une corne de roche, haute de `h` : ses pans se rejoignent en pointe, et la cime a cassé en biseau. */
export function horn(r: Dice, wide: number, h: number, sides = 6): Cut[] {
  const spin = r() * TAU;
  const cuts: Cut[] = [[[0, -1, 0], 0.42]];
  const pan = (a: number, up: number, out: number): void => {
    const n = unit([Math.sin(a), up, Math.cos(a)]);
    cuts.push([n, dot(n, [Math.sin(a) * out, 0, Math.cos(a) * out])]);
  };
  const turns = Array.from({ length: sides }, (_, k) => spin + ((k + any(r, 0.24)) / sides) * TAU);
  turns.forEach((a, k) => {
    pan(a, (wide / h) * (1 + any(r, 0.5)), wide * (1 + any(r, 0.12)));
    // Deux pans trop écartés feraient une aile : on casse leur coin.
    const gap = (k + 1 < sides ? turns[k + 1] : turns[0] + TAU) - a;
    if (gap > 1.2) pan(a + gap / 2, wide / h, wide * 1.12);
  });
  const lean = r() * TAU;
  const bevel = unit([Math.sin(lean) * 0.9, 1, Math.cos(lean) * 0.9]);
  const top = (all: readonly Cut[]): number => Math.max(...carve(all).flatMap(({ ring }) => ring.map((p) => p[1])));
  cuts.push([bevel, bevel[1] * top(cuts) * 0.88]);
  // Étirée jusqu'à la bonne hauteur, quels que soient les pans.
  const s = h / top(cuts);
  return cuts.map(([n, d], k) => {
    if (!k) return [n, d];
    const m: Vec3 = [n[0], n[1] / s, n[2]];
    return [unit(m), d / Math.hypot(...m)];
  });
}

interface Beds extends Chisel {
  /** Vers où regardent les lits, et à quelles hauteurs ils se séparent. */
  bed: Vec3;
  levels: readonly number[];
  hues: readonly string[];
  /** 1 : le flanc reste lisse. Vers 0, chaque lit fait une marche. */
  step?: number;
  /** De combien le gel a rogné un lit plus qu'un autre. */
  wear?: number;
  /** Une fente qui traverse tous les lits. */
  joint?: Cut;
  dark?: string;
}

/** Une roche litée : le bloc se débite en bancs, séparés par des joints d'ombre. */
function strata(b: Builder, r: Dice, cuts: readonly Cut[], o: Beds): Face[] {
  const { bed, levels, hues, step = 0.6, wear = 0.02, joint, dark = '#4d4a4a' } = o;
  const lite = far();
  const gap = lite ? 0 : 0.006;
  const all = [-9, ...levels, 9];
  const faces: Face[] = [];
  for (let k = 1; k < all.length; k++) {
    const [lo, hi] = [all[k - 1], all[k]];
    const mid = hi > 5 ? Math.max(0, lo) + 0.05 : lo < -5 ? hi / 2 : (lo + hi) / 2;
    const slab = cuts.map(([n, d]): Cut => {
      const worn = r() * wear;
      const flat = Math.hypot(n[0], n[2]);
      if (flat < 0.8) return [n, d];
      const m = unit([n[0], n[1] * step, n[2]]);
      const out = (d - n[1] * mid) / flat;
      return [m, dot(m, [(n[0] / flat) * out, mid, (n[2] / flat) * out]) - worn];
    });
    if (hi < 5) slab.push([bed, hi - gap]);
    if (lo > -5) slab.push([flip(bed), -lo - gap]);
    const hue = hues[(k - 1) % hues.length];
    const halves = joint && !lite ? [[...slab, [joint[0], joint[1] - gap] as Cut], [...slab, [flip(joint[0]), -joint[1] - gap] as Cut]] : [slab];
    for (const half of halves) if (carve(half).length > 3) faces.push(...hew(b, half, [hue], o));
  }
  // Le cœur, que l'on ne devine qu'au fond des joints.
  if (!lite) hew(b, cuts.map(([n, d]): Cut => [n, n[1] < -0.9 ? 0 : d - wear - 0.035]), [dark], { rim: 0, snow: 0 });
  return faces;
}

const area = ({ ring }: Face): number => ring.reduce((s, p, k) => (k > 1 ? s + Math.hypot(...cross(sub(ring[k - 1], ring[0]), sub(p, ring[0]))) / 2 : s), 0);
/** Les faces tournées vers le ciel, la plus grande d'abord ; puis les flancs. */
export const lids = (all: readonly Face[]): Face[] => all.filter(({ n }) => n[1] > 0.8).sort((p, q) => area(q) - area(p));
export const flanks = (all: readonly Face[]): Face[] => all.filter(({ n }) => n[1] < 0.8 && n[1] > -0.2).sort((p, q) => area(q) - area(p));

const LICHENS = [['#c08a45', '#d2a05a'], ['#b5b867', '#c9ca86'], ['#d0d0bd', '#b9beaa']] as const;

/** Du lichen collé sur une face : une tache aux bords mangés, et ses rejetons. Il ne dépasse jamais du bord. */
export function lichen(b: Builder, r: Dice, { n, ring }: Face, size: number, kind: number): void {
  const heart = middle(ring);
  const u = unit(sub(ring[0], heart));
  const v = cross(n, u);
  for (let k = 0; k < 5; k++) {
    const p = along(along(heart, sub(pick(r, ring), heart), 0.1 + r() * 0.6), n, 0.0045);
    const room = Math.min(...ring.map((q, i) => Math.hypot(...cross(sub(p, q), unit(sub(ring[(i + 1) % ring.length], q))))));
    const s = Math.min(size * (k ? 0.22 + r() * 0.2 : 1), room * 0.95);
    const sides = k ? 5 : 11;
    const spin = r() * TAU;
    const edge = Array.from({ length: sides }, (_, i): Vec3 => {
      const [a, f] = [spin + ((i + any(r, 0.25)) / sides) * TAU, s * (0.5 + r() * 0.5)];
      return along(along(p, u, Math.cos(a) * f), v, Math.sin(a) * f);
    });
    if (s < 0.006 || far()) continue;
    b.use(LICHENS[kind][k % 2], { vary: 0.05, snow: 1 });
    if (k) b.face(edge);
    else edge.forEach((q, i) => b.face([p, q, edge[(i + 1) % sides]]));
  }
}

/** Une fissure : un trait d'ombre qui part du bord et s'amincit en zigzag. */
export function crack(b: Builder, r: Dice, { n, ring }: Face, hue: string): void {
  const k = Math.floor(r() * ring.length);
  const [from, heart] = [middle([ring[k], ring[(k + 1) % ring.length]]), middle(ring)];
  const way = unit(sub(heart, from));
  const side = cross(n, way);
  const long = Math.hypot(...sub(heart, from)) * (1 + r() * 0.5);
  const line = [0, 0.3, 0.66, 1].map((f, i) => along(along(along(from, way, f * long), side, i ? any(r, 0.14) * long : 0), n, 0.0045));
  const wide = [0.009, 0.007, 0.005, 0];
  if (far()) return;
  b.use(hue, { vary: 0.05, snow: 0 });
  for (let i = 1; i < 4; i++) b.face([along(line[i - 1], side, -wide[i - 1]), along(line[i], side, -wide[i]), ...(wide[i] ? [along(line[i], side, wide[i])] : []), along(line[i - 1], side, wide[i - 1])]);
}

const MOSS = ['#6e8238', '#7f9440', '#8fa34a', '#5f7434'] as const;
const TURF = ['#7d9244', '#8b9d4a', '#a0b058', '#c9b76c'] as const;

/** Un tapis de mousse ou d'herbe rase sur le dessus d'une roche : il en couvre la part `keep` du côté `way`, et déborde. */
export function carpet(b: Builder, r: Dice, { n, ring }: Face, way: Vec3, keep: number, hues: readonly string[], thick: number): Vec3 {
  const reach = ring.map((p) => dot(p, way));
  const lim = lerp(Math.max(...reach), Math.min(...reach), keep);
  const bed = clip(ring, (p) => lim - dot(p, way));
  const lite = far();
  const edge = bed.flatMap((p, k) => {
    const d = sub(bed[(k + 1) % bed.length], p);
    const cuts = Math.max(1, Math.round(Math.hypot(...d) / (lite ? 0.16 : thick * 4.4)));
    return Array.from({ length: cuts }, (_, i) => along(p, d, i / cuts));
  });
  const heart = middle(edge);
  const low = edge.map((p) => along(along(p, unit(sub(p, heart)), 0.012 - r() * 0.03), n, -0.005 - r() * 0.014));
  const high = edge.map((p) => along(blend(heart, p, 0.7 + r() * 0.14), n, thick * (0.85 + r() * 0.3)));
  const top = along(heart, n, thick * 1.08);
  b.use(hues[0], { snow: 1 });
  edge.forEach((_, k) => {
    const m = (k + 1) % edge.length;
    b.face([top, high[k], high[m]], 1, times(mix(hues[1], hues[2], r()), 1 + any(r, 0.03)));
    b.face([high[k], low[k], low[m], high[m]], 1, times(mix(hues[0], hues[1], r()), 0.94 + any(r, 0.05)));
  });
  return top;
}

/** Quelques brins d'herbe courte. */
function sward(b: Builder, r: Dice, p: Vec3, count: number, s: number, hues: readonly string[] = TURF): void {
  const lite = far();
  for (let k = 0; k < count; k++) {
    const [a, lean, long] = [k * 2.4 + r(), 0.25 + r() * 0.5, s * (0.7 + r() * 0.6)];
    const [x, z] = [Math.cos(a), Math.sin(a)];
    if (lite && k % 2) continue;
    b.use(hues[k % hues.length], { vary: 0.1, sway: 0.06, snow: 0.7 }).blade([p[0] + x * s * 0.14, p[1] - 0.01, p[2] + z * s * 0.14], [x * lean, 1, z * lean], long, s * (lite ? 0.36 : 0.24), [x * 0.4, 1, z * 0.4], 0.95);
  }
}

/** Une petite pierre à quatre ou cinq pans. */
const pebble = (b: Builder, r: Dice, p: Vec3, s: number, hue: string, o: Chisel = {}): void =>
  void b.move(...p, () => hew(b, boulder(r, s * 1.5, s * 0.9, s * 1.2, { low: 5, high: 0, wild: 0.35, taper: 0.3, foot: 0.03 }), [hue], { rim: 0, vary: 0.1, ...o }));

const GREYS = ['#949b9f', '#a5abad', '#868d92', '#9d9f9c'] as const;
/** Les lits d'un rocher, le travers de sa fente, et ses blocs : x, z, largeur, hauteur, profondeur, joints. */
const ROCKS = [
  { bed: [0.3, 1, 0.18], joint: [1, 0.1, 0.35, 0.06], parts: [[0, 0, 0.5, 0.38, 0.45, [0.08, 0.23]], [0.22, 0.09, 0.3, 0.17, 0.26, [0.08]], [-0.16, 0.19, 0.22, 0.11, 0.19, []]] },
  { bed: [-0.42, 1, 0.26], joint: [0.5, 0.06, 1, -0.05], parts: [[-0.05, 0, 0.43, 0.5, 0.4, [0.12, 0.2, 0.38]], [0.17, -0.05, 0.33, 0.23, 0.3, [0.13]], [0.03, 0.22, 0.2, 0.1, 0.18, []]] },
  { bed: [0.14, 1, -0.2], joint: [1, -0.08, -0.5, -0.09], parts: [[0.06, 0, 0.56, 0.235, 0.47, [0.1]], [-0.18, -0.05, 0.32, 0.225, 0.3, [0.07, 0.16]], [0.21, 0.2, 0.19, 0.1, 0.17, []]] },
] as const;

/** Un rocher : des bancs gris qui penchent, une fente au travers, du lichen au soleil et de la mousse sur le dos. */
const rock = (v: number): MeshData => {
  const [b, r] = [new Builder(1501 + v), dice(1511 + v)];
  const { bed, joint, parts } = ROCKS[v];
  parts.forEach(([x, z, w, h, d, levels], k) => {
    b.move(x, 0, z, () => {
      const cuts = boulder(r, w, h, d, k ? { low: 6, high: 5, box: 0.3, lid: 0.94 } : { low: 8, high: 6, box: 0.3, lid: 0.9 });
      const [split, deep] = [unit([joint[0], joint[1], joint[2]]), joint[3]];
      const faces = strata(b, r, cuts, { bed: unit(bed), levels, hues: k % 2 ? [...GREYS].reverse() : GREYS, step: 0.8, wear: 0.026, joint: k ? undefined : [split, deep] });
      const sides = flanks(faces);
      // La mousse tient sur le dos, du côté de l'ombre, et descend sur les pans voisins.
      const shade = unit([Math.sin(v * 2.1 + 2.4), 0, Math.cos(v * 2.1 + 2.4)]);
      const back = faces.filter(({ n, ring }) => n[1] > 0.55 && middle(ring)[1] > h * 0.62 && area({ n, ring }) > 0.004);
      if (k < 2) back.forEach((face) => {
        const turned = dot(face.n, shade);
        if (turned > -0.25) carpet(b, r, face, shade, turned > 0.3 ? 0.82 : 0.6, MOSS, 0.014);
      });
      for (let i = 0; i < (k ? 1 : 3); i++) lichen(b, r, sides[(i * 2) % sides.length], 0.05 - k * 0.01, (i + v + k) % 3);
      if (!k) for (const i of [1, 3]) crack(b, r, sides[i], '#5d6165');
    });
  });
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + v;
    sward(b, r, [Math.sin(a) * 0.31, 0, Math.cos(a) * 0.28], 4, 0.1);
  }
  return soiled(b.build(0.7), '#66663f', 0.07);
};

const CLIFF = ['#a0988e', '#8b847d', '#b2aa9f', '#978a7e', '#7f7a77'] as const;

/** Un pic : une corne de bancs inclinés, ses contreforts, de l'herbe sur les vires et des blocs tombés au pied. */
const crag = (v: number): MeshData => {
  const [b, r] = [new Builder(1521 + v), dice(1531 + v)];
  const bed = unit([[0.52, 1, -0.24], [-0.4, 1, 0.34], [0.3, 1, 0.5]][v] as unknown as Vec3);
  const tall = 1 + v * 0.12;
  for (let k = 0; k < 5; k++) {
    const a = k * 1.35 + v * 1.1 + 0.4;
    const out = k ? 0.36 + r() * 0.12 : 0;
    const h = k ? [0, 0.62, 0.34, 0.5, 0.26][k] * (0.85 + r() * 0.3) : tall;
    const levels = (k ? [0.24, 0.55, 0.8] : [0.1, 0.17, 0.38, 0.45, 0.66, 0.8]).slice(0, k ? (h > 0.45 ? 2 : 1) : 6).map((f) => f * h);
    b.move(Math.sin(a) * out, 0, Math.cos(a) * out, () => {
      const cuts = horn(r, k ? 0.2 + r() * 0.07 : 0.43, h, k ? 5 : 7);
      const faces = strata(b, r, cuts, { bed, levels, hues: [...CLIFF.slice(k % 3), ...CLIFF], step: 0.72, wear: k ? 0.035 : 0.06, rim: k ? 0.01 : 0.013, joint: k ? undefined : [unit([1, 0.12, 0.5 - v * 0.6]), 0.05 - v * 0.05], dark: '#4b4644' });
      const [ledges, sides] = [lids(faces), flanks(faces)];
      const [x, z] = [Math.sin(a + 0.6), Math.cos(a + 0.6)];
      for (let i = 0; i < (k ? 1 : 3) && i < ledges.length; i++) {
        const turn = i * 2.2;
        const way: Vec3 = [x * Math.cos(turn) - z * Math.sin(turn), 0, x * Math.sin(turn) + z * Math.cos(turn)];
        const p = carpet(b, r, ledges[i], way, k ? 0.5 : 0.34, i % 2 ? MOSS : TURF, 0.022);
        sward(b, r, p, 4, 0.12);
      }
      for (let i = 0; i < (k ? 1 : 4); i++) lichen(b, r, sides[(i * 3) % sides.length], k ? 0.045 : 0.07, (i + v) % 3);
      if (!k) for (const i of [0, 2]) crack(b, r, sides[i], '#5a5450');
    });
  }
  for (let k = 0; k < 5; k++) {
    const [a, s] = [k * 2.4 + v, 0.06 + r() * 0.06];
    pebble(b, r, [Math.sin(a) * (0.5 + r() * 0.12), 0.05, Math.cos(a) * (0.5 + r() * 0.12)], s, CLIFF[k % 5]);
  }
  return b.build(0.75);
};

const SLABS = ['#b9b1a4', '#a39c93', '#c6beb0', '#94908b', '#b0a292'] as const;

/** Un éboulis : des dalles qui ont glissé, les grosses en bas, le menu en haut ; la mousse et l'herbe recousent le tout. */
const scree = (): MeshData => {
  const [b, r] = [new Builder(1541), dice(1551)];
  for (let k = 0; k < 30; k++) {
    const [a, f] = [k * 2.4 + any(r, 0.3), Math.sqrt((k + 0.4) / 30) * 0.31];
    const [x, z] = [Math.sin(a) * f, Math.cos(a) * f * 0.9];
    // Ce qui est lourd roule plus loin.
    const s = (0.034 + 0.048 * smoothstep(-0.3, 0.3, z)) * (0.7 + r() * 0.65);
    const big = s > 0.058;
    const y = 0.03 * (1 - f / 0.4) + (big ? 0.004 : 0.012);
    b.move(x, y, z, () => b.turn(a + any(r, 0.6), () => b.pitch((0.06 + r() * 0.24) * (big ? 0.7 : 1), () => b.roll(any(r, big ? 0.08 : 0.16), () => {
      const cuts = boulder(r, s * 2, s * 0.5, s * 1.5, { low: big && k % 2 ? 7 : 5, high: 0, box: 0.6, wild: big ? 0.38 : 0.28, taper: 0.22, foot: 0.04 });
      const faces = hew(b, cuts, [SLABS[k % 5]], { rim: big ? 0.007 : 0, vary: 0.08 });
      if (!big) return;
      const [top] = lids(faces);
      if (!top) return;
      if (k % 3 === 0) carpet(b, r, top, unit([any(r, 1), 0, any(r, 1)]), 0.4, MOSS, 0.014);
      else lichen(b, r, top, 0.034, k % 3);
    }))));
  }
  for (const [x, z, n] of [[0.12, -0.05, 5], [-0.18, 0.1, 5], [0.02, 0.27, 4], [0.3, 0.08, 4], [-0.12, -0.22, 4]]) sward(b, r, [x, 0.02, z], n, 0.09);
  return soiled(b.build(0.6), '#6b6549', 0.05);
};

/** Des pierres que le gel a redressées : elles se tiennent de guingois, serrées les unes contre les autres. */
const cairn = (): MeshData => {
  const [b, r] = [new Builder(1561), dice(1571)];
  const plates = [[0, 0, 0.13, 0.31, 0.055, 0.3, 0.16], [0.075, 0.045, 0.11, 0.23, 0.05, 0.55, 0.36], [-0.07, -0.05, 0.12, 0.25, 0.05, 0.12, -0.24], [-0.14, 0.03, 0.1, 0.16, 0.045, -0.2, -0.5], [0.15, -0.03, 0.1, 0.15, 0.05, 0.8, 0.6], [0.03, 0.13, 0.12, 0.13, 0.05, 1.3, 0.3]] as const;
  plates.forEach(([x, z, w, h, d, yaw, lean], k) => b.move(x, 0, z, () => b.turn(yaw, () => b.pitch(lean, () => {
    const cuts = boulder(r, w * 1.5, h, d * 1.7, { low: 6, high: 4, box: 0.62, wild: 0.24, taper: 0.1, foot: 0.09 });
    const faces = hew(b, cuts, [[...SLABS, ...GREYS][(k * 2) % 9]], { rim: 0.008 });
    const sides = flanks(faces);
    lichen(b, r, sides[0], 0.034, k % 3);
    if (k < 3) lichen(b, r, sides[1], 0.028, (k + 1) % 3);
    if (k < 2) crack(b, r, sides[k], '#6b655e');
  }))));
  for (let k = 0; k < 11; k++) {
    const [a, f] = [k * 2.4 + 0.5, 0.17 + r() * 0.12];
    pebble(b, r, [Math.sin(a) * f, 0.005, Math.cos(a) * f], 0.03 + r() * 0.032, SLABS[k % 5]);
  }
  for (const [x, z] of [[0.2, 0.12], [-0.19, -0.13], [-0.1, 0.17]]) sward(b, r, [x, 0, z], 5, 0.11);
  return soiled(b.build(0.6), '#6b6549', 0.06);
};

// -------------------------------------------------- le pin des hauteurs

interface Pine {
  /** Le tronc, du pied à la cime. */
  spine: readonly Vec3[];
  girth: number;
  /** Les plateaux d'aiguilles : leur milieu, leur rayon, et l'endroit du tronc d'où part la branche. */
  pads: ReadonlyArray<readonly [x: number, y: number, z: number, r: number, from: number]>;
  /** Les bois morts, blanchis par le vent. */
  dead: ReadonlyArray<readonly [from: number, a: number, long: number]>;
}

const GNARLED: readonly Pine[] = [
  // Un S, la tête revenue au-dessus du pied.
  {
    spine: [[0, 0, 0], [0.05, 0.16, 0.02], [0.18, 0.34, 0.05], [0.2, 0.52, 0], [0.06, 0.7, -0.05], [-0.04, 0.88, -0.02], [0, 1.02, 0.02]],
    girth: 0.105,
    pads: [[0.0, 1.13, 0.02, 0.3, 6], [0.42, 0.72, 0.1, 0.27, 3], [-0.36, 0.86, -0.06, 0.27, 5], [0.1, 0.8, 0.36, 0.22, 4], [0.16, 0.86, -0.36, 0.23, 4], [-0.2, 0.62, 0.24, 0.17, 4]],
    dead: [[2, 1.9, 0.26], [5, 0.7, 0.2]],
  },
  // Couché par le vent, tout son feuillage du même côté.
  {
    spine: [[0, 0, 0], [-0.07, 0.14, 0.01], [-0.12, 0.32, 0.02], [-0.02, 0.5, 0.05], [0.14, 0.66, 0.03], [0.24, 0.84, -0.02], [0.34, 0.98, 0]],
    girth: 0.115,
    pads: [[0.36, 1.12, 0, 0.29, 6], [0.62, 0.84, 0.1, 0.24, 5], [0.04, 0.98, -0.04, 0.24, 5], [0.42, 0.66, 0.32, 0.22, 4], [0.36, 0.7, -0.34, 0.24, 4], [-0.2, 0.7, 0.1, 0.18, 3]],
    dead: [[2, -1.5, 0.3], [3, -1.1, 0.24], [6, 0.4, 0.18]],
  },
  // Trapu : le tronc s'est enroulé sur lui-même.
  {
    spine: [[0, 0, 0], [0.09, 0.12, -0.05], [0.12, 0.28, 0.07], [-0.04, 0.42, 0.13], [-0.14, 0.58, 0], [-0.03, 0.74, -0.09], [0.07, 0.88, -0.02]],
    girth: 0.125,
    pads: [[0.08, 0.99, -0.01, 0.33, 6], [-0.42, 0.72, 0.02, 0.29, 4], [0.4, 0.76, 0.02, 0.27, 5], [-0.06, 0.62, 0.42, 0.25, 3], [0.02, 0.76, -0.42, 0.24, 5], [0.36, 0.5, 0.3, 0.17, 2]],
    dead: [[3, 2.6, 0.24], [1, 1.2, 0.18]],
  },
];

/** La couronne : des plateaux plats comme des nuages, hérissés de bouquets d'aiguilles dressées vers la lumière. */
const gnarled = (v: number): MeshData => {
  const b = new Builder(1601 + v);
  const r = b.random;
  const lite = far();
  const { pads } = GNARLED[v];
  const SQUASH = 0.46;
  const [low, high] = [Math.min(...pads.map((p) => p[1])) - 0.08, Math.max(...pads.map((p) => p[1])) + 0.14];
  for (const [x, y, z, rad] of pads) b.use(lite ? '#93a59b' : '#76867e', { tint: 1, sway: 0.05, vary: 0.04, snow: 0.7 }).move(x, y, z, () => b.ball(rad * 0.86, rad * SQUASH * 0.8, rad * 0.86, { detail: lite ? 0 : 1, rough: 0.07, under: 0.5 }));
  pads.forEach(([x, y, z, rad], p) => {
    const count = Math.round(rad * 110);
    for (let k = 0; k < count; k++) {
      const up = 1 - (k / count) * 1.28;
      const a = k * 2.4 + r() * 0.5;
      const flat = Math.sqrt(1 - up * up);
      const d: Vec3 = [Math.cos(a) * flat, up, Math.sin(a) * flat];
      const at: Vec3 = [x + d[0] * rad * 0.84, y + d[1] * rad * SQUASH * 0.78, z + d[2] * rad * 0.84];
      const [shade, long, spin] = [(r() - 0.5) * 0.16, 0.125 + r() * 0.05, r() * TAU];
      const buried = pads.some(([u, w, t, q], j) => j !== p && ((at[0] - u) / q) ** 2 + ((at[1] - w) / (q * SQUASH)) ** 2 + ((at[2] - t) / q) ** 2 < 0.7);
      if (buried || (lite && k % 2)) continue;
      const h = clamp((at[1] - low) / (high - low), 0, 1);
      const out = unit([d[0] * 0.8, 0.55 + up * 0.5, d[2] * 0.8]);
      b.use(mix('#c4dcdc', '#fffde0', 0.5 * h + 0.5 * clamp(up, 0, 1)), { tint: 1, vary: 0.07, snow: 1 });
      // Un bouquet : trois aiguillées qui s'écartent de la même pousse.
      for (let i = 0; i < 3; i++) {
        const t = spin + (i / 3) * TAU;
        b.blade(at, [out[0] + Math.cos(t) * 0.62, out[1] + 0.12, out[2] + Math.sin(t) * 0.62], long * (lite ? 1.3 : 1), lite ? 0.075 : 0.05, unit([d[0] * 0.8, 0.6 + up * 0.6, d[2] * 0.8]), 0.68 + 0.2 * clamp(up + 0.3, 0, 1) + 0.14 * h + shade, 0.05 + h * 0.04);
      }
    }
    // Une pomme de pin, sous le bord du plateau.
    if (p > 2 || lite) return;
    const a = p * 2.2 + v;
    b.use('#7d5638', { sway: 0.05, snow: 0.3, vary: 0.1 }).move(x + Math.cos(a) * rad * 0.8, y - 0.075, z + Math.sin(a) * rad * 0.8, () => b.lathe([[0, -0.05], [0.026, -0.02], [0.022, 0.02], [0, 0.035]], 6, { smooth: false }));
  });
  return b.build(0.5);
};

/** Le tronc : court, vrillé, agrippé à son rocher ; du bois mort couleur d'argent, une écorce rousse vers le haut. */
const gnarledTrunk = (v: number): MeshData => {
  const b = new Builder(1611 + v);
  const r = b.random;
  const { spine, girth, pads, dead } = GNARLED[v];
  const [bark, dark, warm] = ['#8a7566', '#5e4d43', '#93694d'];
  const thick = (k: number): number => girth * (1 - 0.68 * (k / 6)) + (k ? 0 : 0.02);
  b.use(bark, { vary: 0.03, snow: 0.4 }).tube([[-spine[1][0] * 0.4, -0.15, 0], ...spine], [girth * 1.5, ...spine.map((_, k) => thick(k))], 8);
  // L'écorce tourne avec le tronc, en cordes.
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + r() * 0.4;
    const line = spine.slice(0, 6).map((p, i): Vec3 => {
      const [t, g] = [a + i * 0.62, thick(i) * 0.86];
      return [p[0] + Math.sin(t) * g, p[1] - (i ? 0 : 0.1), p[2] + Math.cos(t) * g];
    });
    b.use(k % 2 ? dark : '#9c8573', { vary: 0.08, snow: 0.4 }).tube(line, [0.04, 0.032, 0.028, 0.024, 0.02, 0.006], 4);
  }
  // Une branche par plateau : elle part à plat, puis se relève.
  for (const [x, y, z, , from] of pads) {
    const p = spine[from];
    const elbow: Vec3 = [lerp(p[0], x, 0.5), lerp(p[1], y, 0.22) + any(r, 0.02), lerp(p[2], z, 0.5)];
    b.use(warm, { vary: 0.07, sway: 0.02, snow: 0.8 }).tube([p, elbow, [lerp(p[0], x, 0.86), y - 0.05, lerp(p[2], z, 0.86)]], [thick(from) * 0.62, 0.028, 0.014], 5);
    for (const s of [-1, 1]) b.tube([elbow, [x + s * (z - p[2]) * 0.34 + any(r, 0.05), y - 0.02, z - s * (x - p[0]) * 0.34 + any(r, 0.05)]], [0.018, 0.007], 3);
  }
  for (const [from, a, long] of dead) {
    b.use('#cfc6b8', { vary: 0.06, snow: 0.9 });
    limb(b, spine[from], unit([Math.sin(a), 0.42, Math.cos(a)]), long, 0.026, 1, far());
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + r() * 0.6;
    const [x, z, long] = [Math.sin(a), Math.cos(a), 0.24 + r() * 0.12];
    b.use(k % 3 ? bark : dark, { vary: 0.08, snow: 0.4 }).tube([[x * girth * 0.6, 0.1, z * girth * 0.6], [x * girth * 1.6, 0.05 + r() * 0.03, z * girth * 1.6], [x * long, -0.06, z * long]], [0.05, 0.036, 0.012], 5);
  }
  // Le rocher qu'il a fendu.
  const own = dice(1621 + v);
  b.move(-0.13 + v * 0.02, 0, 0.13, () => {
    const faces = hew(b, boulder(own, 0.24, 0.12, 0.2, { low: 6, high: 3 }), ['#9a938a'], { rim: 0.008 });
    lichen(b, own, flanks(faces)[0], 0.03, v);
  });
  return wash(b.build(0.5), ([, y], c) => (c[0] > 185 ? c : blend(blend(c, times(warm, 1), 0.5 * smoothstep(0.45, 0.95, y)), times('#4f4a38', 1), 0.4 * (1 - smoothstep(-0.02, 0.12, y)))));
};

/** Le même, vu de très loin : un tronc coudé, trois plateaux. */
const speckGnarled = (): MeshData => {
  const b = new Builder(1631);
  b.use('#80654f', { vary: 0.03 }).tube([[0, -0.05, 0], [0.17, 0.42, 0.03], [0, 0.95, 0]], [0.12, 0.09, 0.04], 4);
  b.use('#c3d2c9', { tint: 1, vary: 0.06, sway: 0.03 });
  for (const [x, y, z, rad] of [[0, 0.98, 0, 0.36], [0.36, 0.62, 0.12, 0.32], [-0.32, 0.72, -0.08, 0.33]]) b.move(x, y, z, () => b.lathe([[rad, 0], [rad * 0.66, 0.15], [0, 0.23]], 5, { smooth: false, rough: 0.1 }));
  return b.build(0.4);
};

// ----------------------------------------------- les fleurs d'altitude

/** Un pétale ou une feuille : un ruban de facettes le long de `path`, une teinte par tronçon, un envers plus sombre. */
function ribbon(b: Builder, path: readonly Vec3[], wide: readonly number[], up: Vec3, hues: readonly string[], back = 0.72): void {
  const rows = path.map((p, k) => {
    const dir = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const side = unit(cross(up, dir));
    return wide[k] ? [along(p, side, wide[k] / 2), along(p, side, -wide[k] / 2)] : [p];
  });
  for (let k = 1; k < rows.length; k++) {
    const ring = [...rows[k - 1], ...[...rows[k]].reverse()];
    const hue = hues[Math.min(k - 1, hues.length - 1)];
    const tone = times(hue, 1 + any(b.random, 0.05));
    b.face(ring, 1, tone);
    if (back) b.face([...ring].reverse(), 1, times(hue, back));
  }
}

/** La bruyère : un coussin sombre d'où montent de vraies hampes, chargées de clochettes jusqu'au bout. */
const heather = (): MeshData => {
  const [b, r] = [new Builder(1641), dice(1651)];
  const lite = far();
  const hues = ['#8d4498', '#a557aa', '#ba6fbb', '#cf90cb', '#e6bbdf'];
  for (const [x, z, rad, count] of [[0, 0, 0.13, 11], [0.18, 0.08, 0.1, 7], [-0.16, 0.1, 0.105, 7], [0.05, -0.17, 0.09, 6], [-0.15, -0.11, 0.08, 5]]) {
    b.use('#5b7049', { vary: 0.08, sway: 0.02, snow: 0.8 }).move(x, 0, z, () => b.turn(r() * 6, () => b.ball(rad * 0.92, rad * 0.48, rad * 0.92, { detail: 0, rough: 0.12, under: 0.7 })));
    for (let k = 0; k < count; k++) {
      const [a, f] = [k * 2.4 + r() * 0.5, Math.sqrt((k + 0.3) / count)];
      const d = unit([Math.sin(a) * f * 0.62, 1, Math.cos(a) * f * 0.62]);
      const foot: Vec3 = [x + Math.sin(a) * f * rad * 0.85, 0.04 * (1 - f * 0.6), z + Math.cos(a) * f * rad * 0.85];
      const [long, spin, tone] = [0.125 + r() * 0.03 - f * 0.032, r() * TAU, r()];
      if (lite && k % 2) continue;
      const side = unit([Math.cos(a), 0, -Math.sin(a)]);
      b.use('#6f8a56', { vary: 0.08, sway: 0.08, snow: 0.6 }).face([along(foot, side, -0.007), along(foot, side, 0.007), along(foot, d, long)]);
      // Les clochettes tournent autour de la hampe : ouvertes en bas, en boutons pâles en haut.
      const bells = lite ? 4 : 7;
      for (let i = 0; i < bells; i++) {
        const [t, g] = [spin + i * 2.4, i / (bells - 1)];
        const s = lerp(0.034, 0.016, g) * (lite ? 1.6 : 1);
        const [o, w]: Vec3[] = [[Math.sin(t), 0, Math.cos(t)], [Math.cos(t), 0, -Math.sin(t)]];
        const at = along(along(foot, d, long * lerp(0.26, 1, g)), o, s * 0.5);
        b.use(hues[Math.min(4, Math.floor(g * 2.8 + tone * 1.5))], { vary: 0.06, sway: 0.08, snow: 0.7 });
        b.face([along(along(at, o, -s * 0.45), d, s * 0.9), along(along(at, w, -s * 0.62), d, -s * 0.1), along(along(at, o, s * 0.3), d, -s * 0.95), along(along(at, w, s * 0.62), d, -s * 0.1)], 1);
      }
    }
  }
  return b.build(0.15);
};

/** Des gentianes : des trompettes d'un bleu profond, à même une rosette de feuilles. */
const gentian = (): MeshData => {
  const [b, r] = [new Builder(1661), dice(1671)];
  const lite = far();
  for (let k = 0; k < 15; k++) {
    const [a, long] = [k * 2.4 + r() * 0.4, 0.085 + r() * 0.035];
    const [x, z, f] = [Math.sin(a), Math.cos(a), 0.02 + (k / 15) * 0.1];
    if (lite && k % 2) continue;
    b.use('#ffffff', { sway: 0.03, snow: 0.6 });
    ribbon(b, [[x * f, 0, z * f], [x * (f + long * 0.5), 0.035, z * (f + long * 0.5)], [x * (f + long), 0.02, z * (f + long)]], [0.022, 0.044, 0], [0, 1, 0], [['#4f7a4a', '#5f8c52'][k % 2], ['#6b9a58', '#587f4c'][k % 2]], 0);
  }
  for (const [x, z, h, s] of [[0.0, 0.01, 0.125, 1.1], [0.085, 0.045, 0.1, 1], [-0.075, 0.06, 0.105, 1], [0.03, -0.09, 0.115, 0.95], [-0.085, -0.045, 0.09, 0.9], [0.115, -0.05, 0.08, 0.85]]) {
    const sway = 0.1;
    const lean = unit([x * 1.8 + any(r, 0.12), 1, z * 1.8 + any(r, 0.12) + 0.12]);
    const spin = r() * TAU;
    b.within(onto([x, 0, z], lean), () => {
      b.use('#5a7f45', { sway: 0.05, snow: 0.2 }).tube([[0, -0.02, 0], [0, h * 0.4, 0]], 0.009, 3);
      b.use('#2a3fae', { sway, vary: 0.05, snow: 0.2 }).move(0, h * 0.3, 0, () => b.lathe([[0.009 * s, 0], [0.021 * s, h * 0.34], [0.034 * s, h * 0.68]], lite ? 4 : 6));
      const y = h * 0.98;
      // La gorge, claire et piquetée ; puis cinq lobes ouverts en étoile.
      b.use('#dfe9ff', { sway, vary: 0.02, snow: 0 }).move(0, y - 0.004, 0, () => b.lathe([[0.017 * s, 0], [0, -0.012]], 5, { smooth: false }));
      for (let i = 0; i < 5; i++) {
        const t = spin + (i / 5) * TAU;
        const at = (f: number, up: number): Vec3 => [Math.sin(t) * f * s, y + up, Math.cos(t) * f * s];
        b.use('#ffffff', { sway, snow: 0.2 });
        ribbon(b, [at(0.014, -0.004), at(0.042, 0.012), at(0.076, 0.004)], [0.02 * s, 0.05 * s, 0], [0, 1, 0], ['#2338c4', '#3f63ee'], lite ? 0 : 0.7);
        if (lite) continue;
        // Entre deux lobes, une dent pâle.
        const u = t + TAU / 10;
        b.use('#7f9cf6', { sway, snow: 0.2 }).face([[Math.sin(u - 0.35) * 0.026 * s, y + 0.004, Math.cos(u - 0.35) * 0.026 * s], [Math.sin(u + 0.35) * 0.026 * s, y + 0.004, Math.cos(u + 0.35) * 0.026 * s], [Math.sin(u) * 0.045 * s, y + 0.012, Math.cos(u) * 0.045 * s]]);
      }
    });
  }
  return b.build(0.2);
};

/** L'edelweiss : une étoile de feutre blanc, inégale, autour de ses petits boutons d'or. */
const edelweiss = (): MeshData => {
  const [b, r] = [new Builder(1681), dice(1691)];
  const lite = far();
  const felt = ['#8fa287', '#a3b59a', '#7f957c'];
  for (let k = 0; k < 10; k++) {
    const [a, long] = [k * 2.4 + r() * 0.4, 0.09 + r() * 0.05];
    const [x, z] = [Math.sin(a), Math.cos(a)];
    if (lite && k % 2) continue;
    b.use('#ffffff', { sway: 0.05, snow: 0.6 });
    ribbon(b, [[x * 0.03, 0, z * 0.03], [x * (0.03 + long * 0.5), 0.05 + r() * 0.02, z * (0.03 + long * 0.5)], [x * (0.03 + long), 0.03, z * (0.03 + long)]], [0.014, 0.026, 0], [0, 1, 0], [felt[k % 3], '#b9c7ad'], 0);
  }
  for (const [x, z, h, s] of [[0.01, 0.02, 0.175, 1.1], [0.11, 0.05, 0.13, 0.95], [-0.1, 0.05, 0.145, 1], [0.05, -0.1, 0.15, 0.95], [-0.07, -0.09, 0.115, 0.8]]) {
    const sway = 0.12;
    const [px, pz] = [x * 1.25, z * 1.25];
    b.use('#9fb096', { sway, snow: 0.2 }).tube([[x * 0.6, -0.01, z * 0.6], [x * 0.95, h * 0.55, z * 0.95], [px, h, pz]], [0.008, 0.007, 0.008], 3);
    for (const f of [0.35, 0.62]) {
      const a = f * 14 + x * 30;
      b.use(felt[1], { sway: 0.08, snow: 0.3 }).blade([x * 0.9, h * f, z * 0.9], [Math.sin(a), 0.8, Math.cos(a)], 0.05, 0.016, [0, 1, 0]);
    }
    const spin = r() * TAU;
    b.within(onto([px, h, pz], unit([x * 1.4, 1, z * 1.4 + 0.15])), () => {
      for (let i = 0; i < 9; i++) {
        const long = (i % 2 ? 0.056 : 0.082) * s * (0.88 + r() * 0.24);
        const t = spin + (i / 9) * TAU + any(r, 0.1);
        const [u, w, y] = [Math.sin(t), Math.cos(t), i % 2 ? 0.01 : 0.002];
        if (lite && i % 2) continue;
        b.use('#ffffff', { sway, snow: 0.3 });
        ribbon(b, [[u * 0.008, y, w * 0.008], [u * long * 0.5, y + 0.012, w * long * 0.5], [u * long, y + 0.002, w * long]], [0.014 * s, 0.03 * s, 0], [0, 1, 0], ['#dfe3cd', '#fbf9ef'], i % 2 ? 0 : 0.8);
      }
      for (let i = 0; i < 6; i++) {
        const [t, f] = [spin + i * 1.256, i === 5 ? 0 : 0.017 * s];
        if (lite && i < 5) continue;
        b.use(i % 2 ? '#e3c04c' : '#cda63a', { sway, snow: 0.1 }).move(Math.sin(t) * f, 0.012, Math.cos(t) * f, () => b.lathe([[0.0105 * s * (lite ? 2 : 1), 0], [0, 0.011]], 5, { smooth: false }));
      }
    });
  }
  return b.build(0.15);
};

/** Le genévrier rampant : des bras couchés contre le vent, le bout relevé, d'un vert bleuté, et ses baies poudrées. */
const juniper = (): MeshData => {
  const [b, r] = [new Builder(1701), dice(1711)];
  const lite = far();
  const greens = ['#4b7664', '#5a8a76', '#6b9b86', '#426b5b'];
  b.use('#4b7664', { vary: 0.08, snow: 0.7 }).ball(0.095, 0.075, 0.095, { detail: 0, rough: 0.15, under: 0.6 });
  for (let k = 0; k < 12; k++) {
    const a = ((k + any(r, 0.25)) / 12) * TAU;
    // Le vent les pousse d'un côté.
    const long = 0.29 + 0.06 * Math.sin(a + 0.4) + r() * 0.05;
    const lift = 0.05 + r() * 0.05;
    const bend = any(r, 0.35);
    const at = (t: number): Vec3 => {
      const c = a + bend * t;
      return [Math.sin(c) * long * t, 0.05 + lift * Math.sin(t * 2.6) + 0.05 * t ** 4, Math.cos(c) * long * t];
    };
    b.use('#6d5647', { vary: 0.08, snow: 0.5 }).tube([at(0), at(0.5), at(0.95)], [0.016, 0.011, 0.004], 3);
    for (let i = 0; i < 7; i++) {
      const t = 0.18 + (i / 6) * 0.8;
      const p = at(t);
      const c = a + bend * t;
      for (const s of [-1, 1]) {
        const [size, luck] = [(0.105 - 0.035 * t) * (0.85 + r() * 0.3), r()];
        if (lite && (i + (s > 0 ? 1 : 0)) % 2) continue;
        const w = c + s * (0.95 - t * 0.35);
        const top = i > 4;
        b.use(top ? pick(b.random, ['#86b49c', '#79a892']) : greens[(i + k) % 4], { vary: 0.08, sway: 0.03, snow: 1 });
        b.blade(p, [Math.sin(w), 0.35 + luck * 0.5, Math.cos(w)], size * (lite ? 1.35 : 1), 0.042 * (lite ? 1.4 : 1), [Math.sin(w) * 0.35, 1, Math.cos(w) * 0.35], 0.8 + 0.2 * t, 0.03);
      }
      if (i % 3 === 1) b.use(greens[(i + k + 1) % 4], { vary: 0.08, sway: 0.03, snow: 1 }).blade(p, [Math.sin(c) * 0.5, 1, Math.cos(c) * 0.5], 0.08, 0.04, [Math.sin(c), 0.7, Math.cos(c)], 0.98, 0.03);
    }
    if (k % 2 || lite) continue;
    const q = at(0.45 + r() * 0.25);
    b.use(k % 4 ? '#4d5f9e' : '#7486bd', { vary: 0.08, snow: 0.3 });
    for (const s of [-1, 1]) b.move(q[0] + s * 0.024, q[1] + 0.028, q[2] + s * 0.012, () => b.ball(0.019, 0.019, 0.019, { detail: 0 }));
  }
  return b.build(0.55);
};

/** L'herbe rase d'altitude : une touffe sèche, et le coussin de saxifrage qui s'y abrite. */
const alpine = (): MeshData => {
  const [b, r] = [new Builder(1721), dice(1731)];
  const lite = far();
  for (let k = 0; k < 20; k++) {
    const [a, lean, long] = [k * 2.4 + r() * 0.5, 0.2 + (k / 20) * 0.7, 0.13 + r() * 0.07];
    const [x, z] = [Math.sin(a), Math.cos(a)];
    if (lite && k % 2) continue;
    b.use(['#8f9f4c', '#b0b25c', '#7c9046', '#cdbb70'][k % 4], { vary: 0.08, sway: 0.13, snow: 0.6 }).blade([-0.07 + x * 0.025, -0.01, -0.04 + z * 0.025], [x * lean, 1, z * lean], long, 0.018 * (lite ? 1.6 : 1), [x * 0.4, 1, z * 0.4], 0.95, 0.13, lean * 0.03);
  }
  const cushions = [[0.08, 0.05, 0.1], [-0.05, 0.12, 0.068], [0.1, -0.09, 0.06]] as const;
  cushions.forEach(([x, z, rad], k) => {
    b.use(['#5f8250', '#6d9058', '#557748'][k], { vary: 0.05, snow: 0.8 }).move(x, 0, z, () => b.turn(k, () => b.ball(rad, rad * 0.55, rad * 0.92, { detail: k || lite ? 0 : 1, rough: 0.1, flat: true, under: 0.65 })));
    for (let i = 0; i < [8, 4, 4][k]; i++) {
      const [a, f] = [i * 2.4 + k, Math.sqrt((i + 0.4) / [8, 4, 4][k]) * 0.85];
      const [u, w] = [Math.sin(a) * f, Math.cos(a) * f];
      const [y, h, spin] = [rad * 0.55 * Math.sqrt(1 - f * f * 0.9), 0.024 + r() * 0.026, r() * TAU];
      const p: Vec3 = [x + u * rad * 1.1, y + h, z + w * rad * 1.1];
      if (lite && i % 2) continue;
      b.use('#a4564e', { sway: 0.06, snow: 0.2 }).blade([x + u * rad, y - 0.01, z + w * rad], sub(p, [x + u * rad, y - 0.01, z + w * rad]), h + 0.012, 0.007, [u, 0.5, w]);
      for (let q = 0; q < 5; q++) {
        const t = spin + (q / 5) * TAU;
        b.use(k === 1 ? '#f3a9c4' : '#fbeef2', { sway: 0.06, vary: 0.04, snow: 0.2 }).blade(p, [Math.sin(t) + u * 0.3, 0.3, Math.cos(t) + w * 0.3], 0.03 * (lite ? 1.4 : 1), 0.023 * (lite ? 1.4 : 1), unit([u * 0.5, 1, w * 0.5]), 1, 0.06);
      }
      if (!lite) b.use('#e2b93c', { sway: 0.06, snow: 0 }).move(p[0], p[1] + 0.002, p[2], () => b.lathe([[0.007, 0], [0, 0.007]], 4, { smooth: false }));
    }
  });
  return b.build(0.2);
};

// ------------------------------------------------------- le bois brûlé

/** Une branche nue : elle zigzague, s'amincit, et se divise tant qu'il reste de l'ordre. De loin, sans ses brindilles. */
function limb(b: Builder, from: Vec3, dir: Vec3, long: number, r: number, order: number, lite: boolean): void {
  const wild = (k: number): number => any(b.random, k / 2);
  const mid = along(from, unit([dir[0] + wild(0.5), dir[1] + wild(0.4), dir[2] + wild(0.5)]), long * 0.5);
  const tip = along(mid, unit([dir[0] + wild(0.8), dir[1] + 0.25 + wild(0.5), dir[2] + wild(0.8)]), long * 0.5);
  if (order || !lite) b.tube([from, mid, tip], [r, r * 0.68, order ? r * 0.42 : r * 0.12], order > 1 ? 5 : order ? 4 : 3);
  if (!order) return;
  for (const [p, k] of [[mid, 0.62], [tip, 0.6], [tip, 0.5]] as const) {
    limb(b, p, unit([dir[0] + wild(2), dir[1] * 0.6 + 0.3 + wild(0.4), dir[2] + wild(2)]), long * k * (0.85 + b.random() * 0.3), r * (p === mid ? 0.42 : 0.4), order - 1, lite);
  }
}

const SNAGS = [
  { tall: 0.98, lean: 0.12, girth: 0.088, arms: [[0.42, 0.6, 0.42], [0.56, 3.5, 0.5], [0.72, 1.9, 0.38], [0.84, 5.0, 0.34]], split: 0.24, hot: [[0.16, 0.5], [0.36, 4.4], [0.62, 1.2]] },
  { tall: 0.66, lean: -0.16, girth: 0.11, arms: [[0.55, 2.2, 0.5], [0.8, 4.6, 0.44], [0.9, 0.9, 0.4]], split: 0.16, hot: [[0.2, 0.2], [0.5, 3.6]] },
  { tall: 0.8, lean: 0.22, girth: 0.08, arms: [[0.34, 4.0, 0.3], [0.6, 1.2, 0.5], [0.74, 5.6, 0.42], [0.88, 3.0, 0.4]], split: 0.3, hot: [[0.14, 5.6], [0.44, 1.6]] },
] as const;

/** Un arbre que le volcan a pris : l'écorce s'est craquelée en écailles de charbon, et la braise couve au fond des fentes. */
const snag = (v: number): MeshData => {
  const b = new Builder(1331 + v);
  const r = b.random;
  const own = dice(1751 + v);
  const lite = far();
  const { tall, lean, girth, arms, split, hot } = SNAGS[v];
  const at = (f: number): Vec3 => [lean * f * f + 0.03 * Math.sin(f * 7 + v), f * tall, 0.03 * Math.sin(f * 5 + v * 2)];
  const wide = (f: number): number => girth * (1 + 0.5 * (1 - clamp(f, 0, 1)) ** 7) * (1 - 0.42 * f);
  const skin = (f: number, a: number, more: number): Vec3 => {
    const [p, g] = [at(f), wide(f) + more];
    return [p[0] + Math.sin(a) * g, p[1], p[2] + Math.cos(a) * g];
  };
  const heat = (f: number, a: number): number => Math.max(...hot.map(([g, c]) => {
    const turn = Math.abs(((((a - c) % TAU) + TAU * 1.5) % TAU) - Math.PI);
    return Math.exp(-(((f - g) * tall) ** 2) / 0.011 - turn ** 2 / 0.55);
  }));
  // Le bois sous l'écorce : noir, sauf là où il couve encore.
  const [rows, cols] = [Math.round(tall / 0.12), 8];
  b.use('#171314', { vary: 0.02, snow: 0.3 }).tube([[0, -0.14, 0], at(0)], [girth * 1.75, wide(0)], cols);
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < cols; k++) {
      const [f0, f1, a0, a1] = [j / rows, (j + 1) / rows, (k / cols) * TAU, ((k + 1) / cols) * TAU];
      const h = heat((f0 + f1) / 2, (a0 + a1) / 2);
      b.use(h > 0.6 ? '#d9500f' : h > 0.25 ? '#83260a' : lite ? '#2b2627' : '#171314', { vary: 0.12, snow: 0, glow: h > 0.25 ? 2 : 0 });
      b.face([skin(f0, a0, 0), skin(f0, a1, 0), skin(f1, a1, 0), skin(f1, a0, 0)]);
    }
  }
  // L'écorce : de longues écailles de charbon qui s'emboîtent, plus écartées là où le feu les a rétractées.
  const [plates, ribs] = [Math.round(tall / 0.16), 8];
  for (let k = 0; k < (lite ? 0 : ribs); k++) {
    for (let j = 0; j <= plates; j++) {
      const [mid, turn] = [(j + (k % 2) * 0.5 + any(own, 0.12)) / plates, ((k + any(own, 0.1)) / ribs) * TAU];
      const h = heat(mid, turn);
      const [tone, high] = [own(), (0.6 + own() * 0.09) / plates];
      const half = (TAU / ribs) * (0.5 - h * 0.08);
      const put = (f: number, a: number, more: number): Vec3 => skin(clamp(mid + f * high * (1 - h * 0.08), -0.03, 1.02), turn + a * half, more);
      const rim = [[-1, 0], [-0.55, 1], [0.55, 1], [1, 0], [0.55, -1], [-0.55, -1]].map(([f, a]) => put(f + any(own, 0.14), a * (0.9 + any(own, 0.1)) + any(own, 0.12), 0.001));
      const [low, up] = [put(-0.42, any(own, 0.4), 0.017), put(0.42, any(own, 0.4), 0.015)];
      b.use(mix(tone > 0.8 ? '#5d5657' : tone > 0.4 ? '#403a3b' : '#302b2c', '#5a2413', h * 0.45), { vary: 0.05, snow: 0.5 });
      const [r0, r1, r2, r3, r4, r5] = rim;
      b.face([r0, r1, low], 0.8).face([r1, r2, up, low]).face([r2, r3, up], 1.15).face([r3, r4, up], 1.15).face([r4, r5, low, up]).face([r5, r0, low], 0.8);
    }
  }
  // La cime a cassé : des échardes, le cœur plus clair.
  const top = at(1);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU;
    const w = wide(1) * (0.45 + (k % 2) * 0.3);
    b.use(k % 2 ? '#a08c76' : '#4c423c', { vary: 0.1, snow: 0.4 });
    b.move(top[0] + Math.sin(a) * w, top[1] - 0.04, top[2] + Math.cos(a) * w, () => b.roll(-Math.sin(a) * 0.14, () => b.pitch(Math.cos(a) * 0.14, () => b.lathe([[0.024, 0], [0.015, 0.06], [0, 0.07 + r() * split]], 4, { smooth: false }))));
  }
  for (const [f, a, long] of arms) {
    b.use('#332e2d', { vary: 0.08, snow: 0.9 });
    limb(b, at(f), unit([Math.sin(a), 0.62, Math.cos(a)]), long, wide(f) * 0.55, 2, lite);
  }
  for (let k = 0; k < 6; k++) {
    const a = k * 1.047 + r() * 0.5;
    const long = 0.24 + r() * 0.08;
    b.use(k % 2 ? '#2b2523' : '#3a3334', { snow: 0.5 }).tube([[Math.sin(a) * girth * 0.8, 0.12, Math.cos(a) * girth * 0.8], [Math.sin(a) * 0.16, 0.035, Math.cos(a) * 0.16], [Math.sin(a) * long, -0.06, Math.cos(a) * long]], [0.05, 0.036, 0.012], 5);
  }
  return wash(b.build(0.4), ([x, y, z], c, glow) => {
    // Le bois d'argent commence au bout des branches.
    if (glow || c[0] > 130) return c;
    const out = Math.hypot(x - lean * (y / tall) ** 2, z);
    return blend(c, [166, 154, 142], 0.7 * smoothstep(0.13, 0.42, out) * smoothstep(0.2, 0.6, y));
  });
};

/** Un buisson calciné, et la pousse verte qui en repart. */
const charred = (): MeshData => {
  const [b, r] = [new Builder(1761), dice(1771)];
  const lite = far();
  for (let k = 0; k < 9; k++) {
    const [a, up] = [k * 2.4 + any(r, 0.3), 0.55 + r() * 0.9];
    b.use(k % 3 ? '#2c2627' : '#453b39', { vary: 0.08, snow: 0.9 });
    limb(b, [Math.sin(a) * 0.035, -0.03, Math.cos(a) * 0.035], unit([Math.sin(a), up, Math.cos(a)]), 0.2 + r() * 0.08, 0.017, 1, lite);
  }
  b.use('#231e1f', { vary: 0.06, snow: 0.6 }).ball(0.07, 0.06, 0.066, { detail: 0, rough: 0.2, flat: true });
  // Des charbons tombés au pied.
  for (let k = 0; k < 5; k++) {
    const [a, f] = [k * 2.4 + 1, 0.1 + r() * 0.1];
    b.use(k % 2 ? '#2c2627' : '#6b6260', { vary: 0.1, snow: 0.8 }).move(Math.sin(a) * f, 0.004, Math.cos(a) * f, () => b.turn(r() * 6, () => b.roll(0.3, () => b.box(0.05 + r() * 0.03, 0.02, 0.022, { bevel: 0 }))));
  }
  // Le vert revient par la souche.
  for (const [x, z, h, turn] of [[0.05, 0.065, 0.22, 0.4], [-0.05, 0.075, 0.14, 2.2]]) {
    const top: Vec3 = [x * 1.5, h, z * 1.5];
    b.use('#7fa043', { snow: 0.2 }).tube([[x, -0.01, z], [x * 1.1, h * 0.5, z * 1.2], top], [0.011, 0.009, 0.005], 4);
    const leaves = h > 0.15 ? 9 : 6;
    for (let k = 0; k < leaves; k++) {
      const [a, f] = [turn + k * 2.4, 0.35 + (k / leaves) * 0.68];
      const p: Vec3 = [lerp(x, top[0], f), h * f, lerp(z, top[2], f)];
      const long = lerp(0.098, 0.062, k / leaves);
      const d: Vec3 = [Math.sin(a), lerp(0.35, 1.3, k / leaves), Math.cos(a)];
      const u = unit(d);
      b.use('#ffffff', { snow: 0.3 });
      ribbon(b, [p, along(along(p, u, long * 0.5), [0, 1, 0], 0.008), along(p, u, long)], [0.014, 0.05, 0], [0, 1, 0], [['#6fae3c', '#86c24a'][k % 2], '#a5d85e'], 0.8);
    }
  }
  return wash(b.build(0.35), ([x, y, z], c) => (c[1] > 90 || c[2] > 90 ? c : blend(c, [150, 138, 128], 0.75 * smoothstep(0.1, 0.27, Math.hypot(x, y * 0.8, z)))));
};

// --------------------------------------------- les pierres du volcan

const SCORIA = ['#3b3536', '#7a3d28', '#4a4040', '#8f4a2e', '#322d2f'] as const;

/** Une pierre qui a bouilli : bosselée, et percée de `pits` bulles rondes ; la première garde sa braise si `ember`. */
function clinker(b: Builder, r: Dice, s: number, hue: string, pits = 0, ember = false): void {
  const { points, faces } = sphere(s > 0.06 && !far() ? 1 : 0);
  const seed = r() * 100;
  const at = points.map((v): Vec3 => {
    const k = 1 + 0.24 * Math.sin(v[0] * 4.7 + seed) * Math.sin(v[1] * 4.1 + seed * 1.7) + 0.12 * Math.sin(v[2] * 6 + seed) + any(r, 0.07);
    return [v[0] * s * k, v[1] * s * 0.84 * k, v[2] * s * 0.9 * k];
  });
  // Une bulle crève à un sommet, jamais à côté d'une autre.
  const holes: number[] = [];
  for (let k = 0; k < 60 && holes.length < pits && !far(); k++) {
    const i = Math.floor(r() * points.length);
    if (points[i][1] > -0.25 && holes.every((j) => dot(points[i], points[j]) < 0.72)) holes.push(i);
  }
  const lip = (i: number, j: number): number => 0.5 + 0.13 * Math.sin(j * 12.9 + i + seed);
  for (const f of faces) {
    const y = (points[f[0]][1] + points[f[1]][1] + points[f[2]][1]) / 3;
    if (y < -0.6) continue;
    const light = lerp(0.62, 1.04, (y + 1) / 2);
    const turn = f.findIndex((i) => holes.includes(i));
    b.use(hue, { vary: 0.09, snow: 0.9 });
    if (turn < 0) {
      b.face(f.map((i) => at[i]), light);
      continue;
    }
    const [i, j, k] = [0, 1, 2].map((t) => f[(turn + t) % 3]);
    const [p, q] = [blend(at[i], at[j], lip(i, j)), blend(at[i], at[k], lip(i, k))];
    const sunk = (e: Vec3, d: number): Vec3 => along(blend(at[i], e, 0.66), points[i], -s * d);
    const [u, v] = [sunk(p, 0.2), sunk(q, 0.2)];
    const hot = ember && i === holes[0];
    b.face([p, at[j], at[k], q], light);
    b.use(hot ? '#6e2410' : mix(hue, '#1d1819', 0.55), { vary: 0.06, snow: 0.4 }).face([u, p, q, v], light);
    b.use(hot ? '#d2480e' : '#1a1516', { vary: 0.1, snow: 0, glow: hot ? 2 : 0 }).face([sunk(at[i], 0.24), u, v]);
  }
}

/** Des scories : noires et rouille, pleines de trous, et de la braise au fond d'un ou deux. */
const cinder = (v: number): MeshData => {
  const [b, r] = [new Builder(1391 + v), dice(1781 + v)];
  const big = [[[0, 0, 0.12], [0.17, 0.07, 0.076]], [[-0.07, 0.03, 0.09], [0.09, -0.06, 0.105], [0.05, 0.13, 0.055]]][v];
  big.forEach(([x, z, s], k) => b.move(x, s * 0.42, z, () => b.turn(r() * 6, () => clinker(b, r, s, SCORIA[k], [6, 4, 0][k], !k))));
  for (let k = 0; k < 8; k++) {
    const [a, f, s] = [k * 2.4 + v, 0.13 + (k / 8) * 0.17, 0.02 + r() * 0.026];
    b.move(Math.sin(a) * f, s * 0.4, Math.cos(a) * f, () => b.turn(r() * 6, () => clinker(b, r, s, SCORIA[k % 5])));
  }
  return wash(b.build(0.6), ([x, y, z], c, glow) => (glow ? c : blend(c, times('#a4512d', 1), 0.7 * smoothstep(0.35, 0.8, Math.sin(x * 23 + v * 2) * Math.sin(z * 19 + 1) + Math.sin(y * 31 + v) * 0.5))));
};

const SULPHUR = ['#e8cb42', '#d6ac2c', '#efe084', '#c8931f'] as const;

/** Un cristal de soufre : deux pyramides pointe en bas et pointe en haut, un peu écimées. */
function crystal(b: Builder, r: Dice, s: number, tall: number, hue: string, rim: number): void {
  const spin = r() * TAU;
  const cuts: Cut[] = [];
  for (let k = 0; k < 4; k++) {
    const a = spin + (k / 4) * TAU + any(r, 0.18);
    for (const up of [1, -1]) {
      const n = unit([Math.sin(a), (up * s) / tall, Math.cos(a)]);
      cuts.push([n, dot(n, [0, up * tall, 0]) * (0.92 + r() * 0.16)]);
    }
  }
  const lid = unit([any(r, 0.4), 1, any(r, 0.4)]);
  cuts.push([lid, tall * 0.72]);
  hew(b, cuts, [hue, mix(hue, '#fff3a0', 0.4), mix(hue, '#c07a10', 0.3)], { rim, edge: '#fffbe0', vary: 0.06, snow: 0.3, shine: rim > 0 });
}

/** Une fumerolle : la croûte crevée, le feu au fond, le soufre qui en a coulé et cristallisé tout autour. */
const vent = (): MeshData => {
  const [b, r] = [new Builder(1401), dice(1791)];
  const lite = far();
  const around = lite ? 9 : 15;
  // Des coulées : la croûte est jaune plus bas à certains endroits.
  const flow = (a: number): number => 0.5 + 0.32 * Math.sin(a * 3 + 0.8) + 0.2 * Math.sin(a * 5 + 2.2);
  const ring = (f: number, y: number, wild: number): Vec3[] => Array.from({ length: around }, (_, k) => {
    const a = ((k + any(r, 0.22)) / around) * TAU;
    const d = f * (1 + any(r, wild * 0.5));
    return [Math.sin(a) * d, y + any(r, wild * 0.07), Math.cos(a) * d];
  });
  const rows = [ring(0.056, 0.07, 0), ring(0.078, 0.14, 0.14), ring(0.1, 0.186, 0.2), ring(0.142, 0.18, 0.26), ring(0.185, 0.125, 0.18), ring(0.245, 0.07, 0.18), ring(0.31, 0.02, 0.14), ring(0.37, -0.07, 0.1)];
  b.use(SCORIA[0], { snow: 0.4 });
  for (let j = 1; j < rows.length; j++) {
    for (let k = 0; k < around; k++) {
      const m = (k + 1) % around;
      const melt = smoothstep(-0.16, 0.2, flow(((k + 0.5) / around) * TAU) - (j - 3) * 0.24 + any(r, 0.07));
      const crust = pick(r, ['#453c3a', '#393233', '#57483f', '#4d423e']);
      const gold = j < 5 ? pick(r, SULPHUR) : pick(r, ['#c4a035', '#a98a34', '#b08f3a']);
      const hue = j === 1 ? '#a33c10' : j === 2 ? pick(r, ['#c98a1e', '#b8741a']) : mix(crust, gold, melt);
      const [p, q, s, t] = [rows[j - 1][k], rows[j][k], rows[j][m], rows[j - 1][m]];
      const tone = (): Vec3 => times(hue, 1 + any(r, 0.08));
      if ((j + k) % 2) b.face([p, q, s], 1, tone()).face([p, s, t], 1, tone());
      else b.face([p, q, t], 1, tone()).face([q, s, t], 1, tone());
    }
  }
  b.use('#e25200', { glow: 2, snow: 0, vary: 0.12 });
  rows[0].forEach((p, k) => b.face([[0, 0.064, 0], p, rows[0][(k + 1) % around]]));
  // Les cristaux, serrés sur la lèvre et plus rares en bas.
  for (let k = 0; k < 20; k++) {
    const [a, luck, turn] = [k * 2.4, r(), any(r, 0.5)];
    const f = k < 11 ? 0.115 + luck * 0.045 : 0.19 + luck * 0.11;
    const s = (k < 11 ? 0.017 : 0.021) + r() * 0.012;
    const y = f < 0.17 ? 0.185 : lerp(0.125, 0.012, (f - 0.185) / 0.13);
    if (lite && k % 2) continue;
    b.move(Math.sin(a) * f, y, Math.cos(a) * f, () => b.turn(a, () => b.pitch(0.35 + turn, () => crystal(b, r, s, s * 1.7, SULPHUR[k % 4], 0))));
  }
  for (let k = 0; k < 6; k++) {
    const a = k * 1.1 + 0.6;
    const s = 0.032 + r() * 0.034;
    b.move(Math.sin(a) * 0.335, 0.012, Math.cos(a) * 0.335, () => clinker(b, r, s, SCORIA[k % 5]));
  }
  return b.build(0.55);
};

/** Des cristaux de soufre, en gerbe sur une croûte pâle. */
const sulphur = (): MeshData => {
  const [b, r] = [new Builder(1801), dice(1811)];
  const crust = (f: number, y: number): Vec3[] => Array.from({ length: 11 }, (_, k) => {
    const a = ((k + any(r, 0.2)) / 11) * TAU;
    const d = f * (0.92 + 0.07 * Math.sin(a * 2 + 1) + any(r, 0.1));
    return [Math.sin(a) * d, y + any(r, 0.01), Math.cos(a) * d];
  });
  const [heart, rim, foot] = [crust(0.11, 0.05), crust(0.2, 0.024), crust(0.32, -0.1)];
  b.use('#cdb768', { snow: 0.5, vary: 0.07 });
  heart.forEach((p, k) => {
    const m = (k + 1) % 11;
    b.use(k % 3 ? '#d9c26a' : '#e6d78e', { snow: 0.5 }).face([[0, 0.06, 0], p, heart[m]]);
    b.use(k % 2 ? '#c9a83c' : '#b9974a', { snow: 0.5 }).face([p, rim[k], rim[m], heart[m]]);
    b.use(k % 2 ? '#54473d' : '#463b37', { snow: 0.5 }).face([rim[k], foot[k], foot[m], rim[m]]);
  });
  // La plus haute au milieu, les autres s'écartent.
  const all = [[0, 0, 0.058, 0.15, 0.08], [0.075, 0.03, 0.046, 0.115, 0.5], [-0.065, 0.045, 0.05, 0.12, 0.45], [0.02, -0.08, 0.043, 0.1, 0.55], [-0.075, -0.05, 0.036, 0.08, 0.7], [0.03, 0.1, 0.038, 0.085, 0.7], [0.12, -0.05, 0.03, 0.064, 0.8], [-0.14, 0.02, 0.027, 0.055, 0.8], [0.14, 0.08, 0.024, 0.05, 0.6], [-0.04, 0.16, 0.024, 0.045, 0.8], [-0.12, -0.13, 0.026, 0.05, 0.5], [0.07, -0.16, 0.022, 0.045, 0.6]] as const;
  all.forEach(([x, z, s, tall, lean], k) => {
    const a = Math.atan2(x, z);
    b.move(x, 0.045 + tall * 0.34, z, () => b.turn(a, () => b.pitch(lean, () => crystal(b, r, s, tall, SULPHUR[k % 4], k < 6 ? 0.006 : 0))));
  });
  return b.build(0.5);
};

const GLASS = ['#1b1c23', '#101116', '#2a2733', '#1b2a31'] as const;
const SHARDS = [
  [[0, 0, 0.13, 0.36, 0.1, 0.12, 0.2], [0.09, 0.03, 0.11, 0.25, 0.09, 1.3, 0.42], [-0.08, 0.04, 0.12, 0.21, 0.085, -1.1, 0.5], [0.02, -0.1, 0.1, 0.18, 0.08, 2.9, 0.55], [0.04, 0.13, 0.085, 0.12, 0.07, 0.3, 0.65]],
  [[-0.04, 0, 0.21, 0.19, 0.14, 0.4, 0.3], [0.13, 0.05, 0.14, 0.24, 0.085, 1.2, 0.5], [0.02, 0.14, 0.12, 0.1, 0.09, 0, 0.5], [-0.15, -0.07, 0.1, 0.12, 0.08, -2, 0.6]],
] as const;

/** Des éclats d'obsidienne : du verre noir à reflets violets, cassé en grandes écailles aux arêtes vives. */
const obsidian = (v: number): MeshData => {
  const [b, r] = [new Builder(1821 + v), dice(1831 + v)];
  const glass: Chisel = { rim: 0.0055, edge: '#cdd6ea', vary: 0.22, snow: 0.2, shine: true };
  SHARDS[v].forEach(([x, z, w, h, d, yaw, lean], k) => b.move(x, 0, z, () => b.turn(yaw, () => b.pitch(lean, () => {
    const spin = r() * TAU;
    // Des pans presque droits, puis deux ou trois cassures en biais : une lame, pas une colonne.
    const cuts: Cut[] = [[[0, -1, 0], 0.09]];
    for (let i = 0; i < 5; i++) {
      const a = spin + ((i + any(r, 0.3)) / 5) * TAU;
      const n = unit([Math.sin(a), 0.06 + r() * 0.2, Math.cos(a)]);
      cuts.push([n, dot(n, [(Math.sin(a) * w) / 2, 0, (Math.cos(a) * d) / 2])]);
    }
    for (let i = 0; i < 3; i++) {
      const a = spin + 0.4 + i * 1.5 + any(r, 0.3);
      const n = unit([Math.sin(a), 0.42 + i * 0.3, Math.cos(a)]);
      cuts.push([n, n[1] * h * (1 - i * 0.05)]);
    }
    hew(b, cuts, [GLASS[k % 4], GLASS[(k + 1) % 4], GLASS[(k + 2) % 4]], glass);
  }))));
  for (let k = 0; k < 9; k++) {
    const [a, f, s] = [k * 2.4 + v, 0.17 + r() * 0.11, 0.022 + r() * 0.026];
    pebble(b, r, [Math.sin(a) * f, 0.004, Math.cos(a) * f], s, k % 4 ? GLASS[k % 4] : '#4d4543', { shine: k % 4 > 0, snow: 0.2 });
  }
  return b.build(0.5);
};

// ------------------------------------------------ ce qui revient après

/** Le lis de cendre : six pétales qui se renversent, la gorge orangée, sur une hampe noire. */
const ashlily = (): MeshData => {
  const [b, r] = [new Builder(1411), dice(1841)];
  const lite = far();
  for (let k = 0; k < 11; k++) {
    const [a, long] = [k * 2.4 + r() * 0.5, 0.13 + r() * 0.06];
    const [x, z] = [Math.sin(a), Math.cos(a)];
    if (lite && k % 2) continue;
    b.use('#ffffff', { sway: 0.06, snow: 0.5 });
    ribbon(b, [[x * 0.015, -0.01, z * 0.015], [x * long * 0.45, 0.085 + r() * 0.03, z * long * 0.45], [x * long, 0.05, z * long]], [0.02, 0.034, 0], [0, 1, 0], [['#4d5b3a', '#5a6a40'][k % 2], ['#74824c', '#66763f'][k % 2]], 0.7);
  }
  const heads = [[0.01, 0.02, 0.27, 0.4, 1.08], [-0.1, 0.05, 0.205, 4.6, 0.95], [0.1, 0.06, 0.185, 1.1, 0.92], [0.03, -0.1, 0.225, 2.9, 1]] as const;
  for (const [x, z, h, a, s] of heads) {
    const sway = 0.16;
    const lean = unit([Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5]);
    const top: Vec3 = [x + Math.sin(a) * 0.035, h, z + Math.cos(a) * 0.035];
    b.use('#4a3a30', { sway: 0.1, snow: 0.2 }).tube([[x * 0.4, -0.02, z * 0.4], [x, h * 0.62, z], top], [0.009, 0.008, 0.007], 3);
    b.within(onto(top, lean), () => {
      for (let p = 0; p < 6; p++) {
        const c = (p / 6) * TAU + any(r, 0.08);
        const at = (f: number, y: number): Vec3 => [Math.sin(c) * f * s, y * s, Math.cos(c) * f * s];
        b.use('#ffffff', { sway, snow: 0.1 });
        // Un pétale sur deux est plus large, et passe dessous.
        ribbon(b, [at(0.006, 0), at(0.034, 0.036), at(0.072, 0.04), at(0.1, 0.008)], [0.012 * s, (p % 2 ? 0.044 : 0.034) * s, (p % 2 ? 0.038 : 0.03) * s, 0], [0, 1, 0], ['#f08a24', p % 2 ? '#d81c0c' : '#e8290f', '#b30c0a'], 0.66);
      }
      for (let p = 0; p < (lite ? 0 : 5); p++) {
        const c = p * 1.257 + 0.3;
        const tip: Vec3 = [Math.sin(c) * 0.03 * s, 0.068 * s, Math.cos(c) * 0.03 * s];
        b.use('#f9b45a', { sway, snow: 0 }).blade([0, 0.01, 0], tip, 0.074 * s, 0.007, [Math.sin(c), 0.5, Math.cos(c)], 1, sway);
        b.use('#5e2a14', { sway, snow: 0 }).blade(along(tip, [Math.cos(c), 0, -Math.sin(c)], -0.009), [Math.cos(c), 0.1, -Math.sin(c)], 0.02, 0.009, [0, 1, 0], 1, sway);
      }
    });
  }
  // Un bouton, encore fermé.
  b.use('#4a3a30', { sway: 0.1, snow: 0.2 }).tube([[0.02, -0.01, 0.01], [0.075, 0.11, -0.03], [0.095, 0.155, -0.035]], [0.008, 0.007, 0.006], 3);
  b.use('#a8321a', { sway: 0.12, snow: 0.1 }).within(onto([0.095, 0.15, -0.035], unit([0.35, 1, -0.1])), () => b.lathe([[0.006, 0], [0.017, 0.022], [0.012, 0.045], [0, 0.062]], 5, { smooth: false }));
  return b.build(0.1);
};

/** La fougère de braise : des frondes de charbon, et le feu qui court encore dans leurs nervures. */
const emberfern = (): MeshData => {
  const [b, r] = [new Builder(1851), dice(1861)];
  const lite = far();
  for (let k = 0; k < 8; k++) {
    const a = k * 2.4 + any(r, 0.2);
    const [long, high] = [0.25 + r() * 0.06, k < 4 ? 0.23 : 0.15 + r() * 0.04];
    const [x, z] = [Math.sin(a), Math.cos(a)];
    // Une crosse qui monte, puis retombe du bout.
    const at = (t: number): Vec3 => [x * long * (t * 0.62 + t * t * 0.38), 0.005 + high * Math.sin(Math.min(1, t) * 2.25) * 0.98, z * long * (t * 0.62 + t * t * 0.38)];
    const side: Vec3 = [z, 0, -x];
    const pairs = 6;
    for (let i = 0; i < pairs; i++) {
      const t = 0.24 + (i / pairs) * 0.72;
      const [p, q] = [at(t), at(t + 0.05)];
      const fwd = unit(sub(q, p));
      const size = 0.12 * Math.sin(clamp(0.5 + (i / pairs) * 2.5, 0, 3.0)) * (0.9 + r() * 0.2);
      const [tone, luck] = [r(), r()];
      if (lite && i % 2) continue;
      for (const s of [-1, 1]) {
        const d = unit([side[0] * s + fwd[0] * 0.75, 0.1 + fwd[1] * 0.5, side[2] * s + fwd[2] * 0.75]);
        const up: Vec3 = unit([-x * 0.25 + side[0] * s * 0.3, 1, -z * 0.25 + side[2] * s * 0.3]);
        b.use(tone > 0.5 ? '#342b2f' : '#28222a', { vary: 0.1, sway: 0.1, snow: 0.6 }).blade(p, d, size * (lite ? 1.3 : 1), 0.046 * (lite ? 1.6 : 1), up, 1, 0.1, size * 0.22);
        if (lite) continue;
        // La veine s'éteint avant le bout du limbe.
        const [w, l] = [unit(cross(up, d)), size * (0.5 + luck * 0.2)];
        const vein = (f: number, o: number): Vec3 => along(along(along(p, d, l * f), w, o), up, 0.0035 - size * 0.12 * f);
        b.use(['#e2560f', '#c8420b', '#a83208', '#862507'][i >> 1], { glow: 2, vary: 0.08, sway: 0.1, snow: 0 }).face([vein(0, 0.003), vein(0, -0.003), vein(1, 0)]);
      }
    }
    b.use('#d4500d', { glow: 2, vary: 0.05, sway: 0.1, snow: 0 }).tube([0, 0.3, 0.62, 0.98].map(at), [0.0058, 0.005, 0.0036, 0.001], 3);
  }
  // Deux jeunes crosses, encore enroulées.
  for (const [a, h] of [[0.9, 0.13], [3.7, 0.1]]) {
    const [x, z] = [Math.sin(a) * 0.05, Math.cos(a) * 0.05];
    b.use('#3a2f33', { sway: 0.06, snow: 0.3 }).tube([[x * 0.4, 0, z * 0.4], [x, h * 0.7, z], [x * 1.5, h, z * 1.5], [x * 1.95, h * 0.9, z * 1.95]], [0.009, 0.008, 0.008, 0.008], 4);
    b.use('#ff6a14', { glow: 2, sway: 0.06, snow: 0 }).move(x * 1.8, h * 0.84, z * 1.8, () => b.ball(0.011, 0.011, 0.011, { detail: 0 }));
  }
  return b.build(0.15);
};

/** Des champignons de feu : ils poussent sur une bûche éteinte, et luisent doucement par en dessous. */
const firecap = (): MeshData => {
  const [b, r] = [new Builder(1871), dice(1881)];
  const lite = far();
  // La bûche.
  b.move(-0.02, 0.022, -0.05, () => b.turn(0.5, () => {
    b.use('#2e2829', { vary: 0.04, snow: 0.8 }).tube([[-0.17, 0, 0], [-0.05, 0.012, 0.01], [0.16, -0.008, 0]], [0.042, 0.05, 0.036], 7);
    b.use('#6b5a4c', { snow: 0.6 }).move(-0.17, 0, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0.042, 0], [0, 0.006]], 7, { smooth: false })));
    b.use('#5a4a40', { snow: 0.6 }).move(0.16, -0.008, 0, () => b.roll(-Math.PI / 2, () => b.lathe([[0.036, 0], [0, 0.012]], 7, { smooth: false })));
  }));
  // x, z, hauteur, taille, pied ; puis de combien le chapeau est pointu.
  for (const [x, z, h, s, y, tip] of [[0.03, 0.035, 0.12, 1.15, 0, 0.9], [-0.07, 0.05, 0.1, 0.85, 0, 1.5], [0.12, 0.0, 0.08, 0.9, 0, 0.7], [-0.01, 0.12, 0.055, 0.62, 0, 1.4], [-0.1, -0.02, 0.05, 0.6, 0.04, 1], [0.05, -0.12, 0.06, 0.6, 0, 1]]) {
    const spin = r() * TAU;
    const around = lite ? 5 : s > 0.7 ? 8 : 6;
    b.move(x, y, z, () => b.roll(-x * 1.6, () => b.pitch(z * 1.6, () => {
      b.use('#d98f4e', { glow: 3, vary: 0.05, snow: 0.1 }).lathe([[0.014 * s, -0.02], [0.0095 * s, h * 0.5], [0.012 * s, h]], s > 0.7 ? 5 : 3);
      // Le dessous luit, et la marge avec lui ; le chapeau, lui, est de charbon.
      b.move(0, h, 0, () => {
        b.use('#ff8a2a', { glow: 3, vary: 0.04, snow: 0 }).lathe([[0.012 * s, 0.002], [0.05 * s, -0.007]], around);
        b.use('#e2591a', { glow: 3, vary: 0.04, snow: 0.3 }).lathe(s > 0.7 ? [[0.05 * s, -0.007], [0.056 * s, 0.002], [0.051 * s, 0.013 * s]] : [[0.05 * s, -0.007], [0.051 * s, 0.013 * s]], around);
        b.use('#6a2a1e', { vary: 0.06, snow: 0.6 }).lathe([[0.051 * s, 0.013 * s], [0.04 * s, 0.024 * s * tip + 0.004]], around);
        b.use('#332a2c', { vary: 0.06, snow: 0.6 }).lathe([[0.04 * s, 0.024 * s * tip + 0.004], [0.018 * s, 0.044 * s * tip], [0, 0.052 * s * tip]], around);
      });
      if (lite || s < 0.7) return;
      // Des gouttes de braise sur le cuir.
      for (let k = 0; k < 5; k++) {
        const [t, f] = [spin + k * 1.257 + any(r, 0.2), (0.03 + (k % 2) * 0.012) * s];
        const high = lerp(0.036, 0.018, (k % 2)) * s * tip + 0.005;
        b.use('#ffa04a', { glow: 3, snow: 0 }).within(onto([Math.sin(t) * f, h + high, Math.cos(t) * f], unit([Math.sin(t) * tip, 0.9, Math.cos(t) * tip])), () => b.lathe([[0.0058 * s, -0.001], [0, 0.0035 * s]], 5, { smooth: false }));
      }
    })));
  }
  return b.build(0.4);
};

/** Une rosette de joubarbe : des feuilles charnues en spirale, vertes au cœur, le bout rouge sang. */
function rosette(b: Builder, r: Dice, s: number, rings: readonly number[]): void {
  const lite = far();
  const spin = r() * TAU;
  rings.forEach((count, j) => {
    const f = j / rings.length;
    const [reach, rise] = [s * (1 - f * 0.62), 0.22 + f * 1.5];
    for (let k = 0; k < count; k++) {
      const a = spin + j * 0.5 + (k / count) * TAU + any(r, 0.06);
      const [x, z] = [Math.sin(a), Math.cos(a)];
      const at = (d: number, y: number, w: number): Vec3 => [x * d * reach + z * w * reach, y * s, z * d * reach - x * w * reach];
      const y0 = 0.1 + f * 0.3;
      const [foot, left, right, ridge, tip] = [at(0.16, y0, 0), at(0.68, y0 + rise * 0.34, -0.25), at(0.68, y0 + rise * 0.34, 0.25), at(0.62, y0 + rise * 0.34 + 0.12, 0), at(1, y0 + rise * 0.5 + 0.06, 0)];
      const [core, red] = [mix('#7c9a5c', '#b0463e', 0.18 + (1 - f) * 0.34), f > 0.5 ? '#c23a3a' : pick(r, ['#a8202c', '#bb2d33', '#96202f'])];
      if (lite) {
        b.use(mix(core, red, 0.6), { vary: 0.07, snow: 0.7 }).face([foot, left, tip, right]);
        continue;
      }
      b.use(core, { vary: 0.07, snow: 0.7 }).face([foot, ridge, right]).face([foot, left, ridge], 0.92);
      b.use(red, { vary: 0.07, snow: 0.7 }).face([right, ridge, tip]).face([ridge, left, tip], 0.92);
      if (!j) b.use('#6e2a30', { vary: 0.05, snow: 0 }).face([foot, right, tip, left]);
    }
  });
}

/** La joubarbe rouge : une mère, ses rejets serrés contre elle, et une hampe d'étoiles roses. */
const succulent = (): MeshData => {
  const [b, r] = [new Builder(1891), dice(1901)];
  const lite = far();
  for (const [x, z, s, tip, rings] of [[0, 0, 0.11, 0, [9, 7, 5]], [0.145, 0.05, 0.08, 0.2, [8, 6, 4]], [-0.11, 0.11, 0.075, 0.2, [8, 5, 3]], [-0.13, -0.06, 0.062, 0.25, [7, 5]], [0.05, -0.14, 0.066, 0.2, [7, 5]], [0.06, 0.15, 0.05, 0.3, [6, 4]]] as const) {
    b.within(onto([x, 0, z], unit([x * tip * 6, 1, z * tip * 6])), () => rosette(b, r, s, rings));
  }
  const stem: readonly Vec3[] = [[-0.105, 0.03, 0.105], [-0.118, 0.1, 0.112], [-0.112, 0.165, 0.125]];
  b.use('#a35a4c', { sway: 0.06, snow: 0.2 }).tube(stem, [0.013, 0.011, 0.008], 5);
  if (!lite) for (let k = 0; k < 6; k++) b.use(k % 2 ? '#a83a3a' : '#8a7a4a', { sway: 0.05, snow: 0.2 }).blade([lerp(-0.105, -0.115, k / 6), 0.05 + k * 0.017, 0.11], [Math.sin(k * 2.4), 0.9, Math.cos(k * 2.4)], 0.03, 0.016, [0, 1, 0]);
  for (const [x, y, z] of [[-0.112, 0.178, 0.125], [-0.075, 0.158, 0.135], [-0.146, 0.16, 0.112], [-0.118, 0.152, 0.163]]) {
    const spin = r() * TAU;
    b.use('#a35a4c', { sway: 0.08, snow: 0.1 }).blade(stem[2], sub([x, y, z], stem[2]), Math.hypot(...sub([x, y, z], stem[2])) + 0.004, 0.008, [0, 1, 0]);
    for (let k = 0; k < 7; k++) {
      const a = spin + (k / 7) * TAU;
      if (lite && k % 2) continue;
      b.use(k % 2 ? '#f59ab2' : '#ee7f9e', { sway: 0.08, vary: 0.04, snow: 0.1 }).blade([x, y, z], [Math.sin(a), 0.35, Math.cos(a)], 0.034, 0.014 * (lite ? 2 : 1), [0, 1, 0], 1, 0.08);
    }
    b.use('#f7d66a', { sway: 0.08, snow: 0 }).move(x, y + 0.002, z, () => b.lathe([[0.007, 0], [0, 0.007]], 4, { smooth: false }));
  }
  return b.build(0.45);
};

export const HIGH_FLORA: Record<string, () => MeshData> = {
  heather,
  scree,
  ...many('rock', 3, rock),
  ...many('crag', 3, crag),
  ...many('gnarled', 3, gnarled),
  ...many('gnarledTrunk', 3, gnarledTrunk),
  speckGnarled,
  gentian,
  edelweiss,
  juniper,
  alpine,
  cairn,
  ashlily,
  ...many('cinder', 2, cinder),
  ...many('snag', 3, snag),
  vent,
  emberfern,
  sulphur,
  ...many('obsidian', 2, obsidian),
  firecap,
  succulent,
  charred,
};
