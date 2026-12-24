import { clamp, cross, dot, lerp, smoothstep, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type MeshData, type Stuff } from '../lib/engine/mesh.ts';

/**
 * La flore de l'eau : le marais (roseaux, nénuphars, iris, saules, bois noyé) et la côte (pins parasols, oyats, panicauts,
 * laisse de mer, rochers couverts de moules). Le pied est à y = 0 ; ce qui flotte y est posé, et un rocher de mer y a sa
 * ligne d'eau.
 */

const TAU = Math.PI * 2;
const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));
/** Vrai quand on fabrique la version allégée : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length < 40;

const along = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const blend = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
/** Un point du plan, à cet angle et à cette distance. */
const polar = (a: number, f: number, y = 0): Vec3 => [Math.sin(a) * f, y, Math.cos(a) * f];

// ------------------------------------------------------------- façons

type Finish = Omit<Stuff, 'color'>;

/** Une nuance : jamais deux feuilles de la même couleur. */
function tone(b: Builder, hex: string, vary = 0.08, light = 1): Vec3 {
  const k = light * (1 + (b.random() - 0.5) * 2 * vary);
  const [r, g, u] = rgb(hex);
  return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, u * k)];
}

/** Ce que `Builder` garde pour lui : une feuille souple pose ses sommets un par un, chacun avec sa lumière et sa nuance. */
interface Raw {
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Vec3): number;
  readonly i: number[];
}
interface Dot { p: Vec3; n: Vec3; c: Vec3 }
/** Une peau tendue sur des points ; `both` : elle se voit aussi de dos. */
function skin(b: Builder, dots: readonly Dot[], faces: ReadonlyArray<readonly number[]>, both = true): void {
  const raw = b as unknown as Raw;
  const ids = dots.map(({ p, n, c }) => raw.vertex(p[0], p[1], p[2], n[0], n[1], n[2], c));
  for (const f of faces) {
    for (let k = 2; k < f.length; k++) {
      raw.i.push(ids[f[0]], ids[f[k - 1]], ids[f[k]]);
      if (both) raw.i.push(ids[f[0]], ids[f[k]], ids[f[k - 1]]);
    }
  }
}

/** Un brin, une lanière : un ruban le long d'un tracé, foncé au pied, clair au bout, éclairé depuis `up`. */
function strap(b: Builder, path: readonly Vec3[], wide: readonly number[], up: Vec3, low: Vec3, high: Vec3, both = true): void {
  const dots: Dot[] = [];
  const rows = path.map((p, k): number[] => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const s = unit(cross(up, d));
    const c = blend(low, high, k / (path.length - 1));
    const first = dots.length;
    const n = unit(up);
    if (wide[k] < 1e-4) dots.push({ p, n, c });
    else dots.push({ p: along(p, s, -wide[k] / 2), n, c }, { p: along(p, s, wide[k] / 2), n, c });
    return wide[k] < 1e-4 ? [first, first] : [first, first + 1];
  });
  skin(b, dots, rows.slice(1).map(([r, l], k) => [rows[k][0], r, l, rows[k][1]].filter((v, j, all) => v !== all[(j + 1) % all.length])), both);
}

/** Un brin d'herbe qui part de `foot`, monte de `high` et s'arque vers `a` ; `bow` dit de combien. */
function grass(b: Builder, foot: Vec3, a: number, high: number, bow: number, wide: number, low: Vec3, tip: Vec3): void {
  const steps = far() ? [0, 0.6, 1] : [0, 0.4, 0.75, 1];
  const path = steps.map((f): Vec3 => along([foot[0], foot[1] + high * (f - 0.42 * bow * f * f * f), foot[2]], polar(a, 1), high * bow * f * f));
  const thin = far() ? [0.7, 1.5, 0] : [0.7, 1, 0.62, 0];
  strap(b, path, thin.map((w) => w * wide), unit([Math.sin(a) * -0.45, 1, Math.cos(a) * -0.45]), low, tip);
}

/** Un pétale : étroit à la base, creux au milieu, rond au bout ; sa pointe retombe de `droop`. */
function petal(b: Builder, at: Vec3, dir: Vec3, up: Vec3, long: number, wide: number, droop: number, inner: Vec3, outer: Vec3, both = true): void {
  const d = unit(dir);
  const s = unit(cross(up, d));
  const n = unit(cross(d, s));
  const put = (f: number, w: number, lift: number): Vec3 => along(along([at[0] + d[0] * long * f, at[1] + d[1] * long * f - droop * f * f, at[2] + d[2] * long * f], s, wide * w), n, long * lift);
  const lit = unit(along(n, [0, 1, 0], 0.7));
  const dot = (p: Vec3, c: Vec3): Dot => ({ p, n: lit, c });
  const half = blend(inner, outer, 0.6);
  if (far()) return skin(b, [dot(at, inner), dot(put(0.6, -0.5, 0.02), half), dot(put(1, 0, 0), outer), dot(put(0.6, 0.5, 0.02), half)], [[0, 1, 2, 3]], both);
  skin(b, [dot(at, inner), dot(put(0.5, -0.46, 0.05), half), dot(put(0.45, 0, -0.03), inner), dot(put(0.5, 0.46, 0.05), half), dot(put(0.86, -0.36, 0.02), outer), dot(put(0.86, 0.36, 0.02), outer), dot(put(1, 0, 0), outer)], [[0, 1, 2], [0, 2, 3], [1, 4, 2], [2, 4, 5], [2, 5, 3], [4, 6, 5]], both);
}

/** Un point d'un rameau : où il passe, d'où vient la lumière, la largeur de ses feuilles et leur couleur. */
interface Node { p: Vec3; n: Vec3; wide: number; c: Vec3 }
/**
 * Un rameau et ses feuilles, d'un seul ruban : la dent sort d'un côté puis de l'autre, claire à la pointe, sombre à l'aisselle.
 * `side` est le travers du ruban, `hang` ce dont chaque pointe retombe.
 */
function frond(b: Builder, nodes: readonly Node[], side: Vec3, o: { hang?: number; both?: boolean; seen?: (k: number) => boolean } = {}): void {
  const { hang = 0, both = false, seen = () => true } = o;
  const last = nodes.length - 1;
  const lite = far();
  const dots = nodes.flatMap(({ p, n, wide, c }, k) => [-1, 1].map((q): Dot => {
    const leaf = (k + (q > 0 ? 1 : 0)) % 2 === 0;
    const [reach, light] = lite ? [0.62, 1] : leaf ? [0.8 + b.random() * 0.34, 1.1] : [0.44, 0.86];
    return { p: along([p[0], p[1] - (leaf && !lite ? hang : 0), p[2]], side, k === last ? 0 : q * wide * reach), n, c: [Math.min(255, c[0] * light), Math.min(255, c[1] * light), Math.min(255, c[2] * light)] };
  }));
  const faces = Array.from({ length: last }, (_, k) => k).filter((k) => seen(k + 1)).map((k) => (k === last - 1 ? [k * 2, k * 2 + 2, k * 2 + 1] : [k * 2, k * 2 + 2, k * 2 + 3, k * 2 + 1]));
  if (faces.length) skin(b, dots, faces, both);
}

/** Adoucit un tracé : une courbe qui passe par les mêmes points, en `n` pas. */
function flow(path: readonly Vec3[], radii: readonly number[], n: number): { path: Vec3[]; radii: number[] } {
  const at = (k: number): Vec3 => path[clamp(k, 0, path.length - 1)];
  const steps = Array.from({ length: n + 1 }, (_, k) => (k / n) * (path.length - 1));
  return {
    path: steps.map((t) => {
      const k = Math.min(path.length - 2, Math.floor(t));
      const f = t - k;
      const [p, q, s, w] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
      return [0, 1, 2].map((i) => 0.5 * (2 * q[i] + (s[i] - p[i]) * f + (2 * p[i] - 5 * q[i] + 4 * s[i] - w[i]) * f * f + (3 * q[i] - p[i] - 3 * s[i] + w[i]) * f ** 3)) as unknown as Vec3;
    }),
    radii: steps.map((t) => lerp(radii[Math.floor(t)], radii[Math.min(radii.length - 1, Math.floor(t) + 1)], t - Math.floor(t))),
  };
}

/** Un point de l'écorce, et vers où elle regarde. */
interface Spot { p: Vec3; n: Vec3 }
type Rind = (f: number, a: number, out?: number) => Spot;
/**
 * Un tronc, une racine, un bois mort : des cordes d'écorce qui s'enroulent, une claire, une sombre. Rend de quoi poser quelque chose
 * dessus : `f` court de 0 à 1 le long du tracé. Debout, l'angle part de +z vers +x ; couché vers +x, le dessus est à TAU / 4.
 */
function bark(b: Builder, path: readonly Vec3[], radii: readonly number[], hues: readonly string[], o: { around?: number; ridge?: number; twist?: number; finish?: Finish } = {}): Rind {
  const { around = 8, ridge = 0.09, twist = 0, finish = {} } = o;
  const sides = far() ? Math.max(4, Math.round(around * 0.6)) : around;
  const first = unit(sub(path[1], path[0]));
  let u: Vec3 = Math.abs(first[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
  const frames = path.map((_, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    u = unit(along(u, d, -dot(u, d)));
    return { u, v: cross(u, d) };
  });
  const spot = (k: number, a: number, out: number): Spot => {
    const [i, j] = [Math.min(path.length - 1, Math.floor(k)), Math.min(path.length - 1, Math.floor(k) + 1)];
    const f = k - i;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const n = unit(blend(along(along([0, 0, 0], frames[i].u, s), frames[i].v, c), along(along([0, 0, 0], frames[j].u, s), frames[j].v, c), f));
    return { p: along(blend(path[i], path[j], f), n, lerp(radii[i], radii[j], f) * out), n };
  };
  const wild = Array.from({ length: sides }, () => (b.random() - 0.5) * 0.12);
  const ring = path.map((_, k) => Array.from({ length: sides }, (_, i) => spot(k, (i / sides) * TAU + k * twist, 1 + (i % 2 ? ridge : -ridge) + wild[i])));
  b.use('#ffffff', { snow: 0.4, ...finish });
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const c = tone(b, hues[i % hues.length], 0.05);
    for (let k = 1; k < path.length; k++) {
      const quad = [ring[k - 1][i], ring[k - 1][j], ring[k][j], ring[k][i]];
      const face = cross(sub(quad[2].p, quad[0].p), sub(quad[3].p, quad[1].p));
      const shade = 0.95 + b.random() * 0.1;
      skin(b, quad.map(({ p, n }) => ({ p, n: unit(along(n, unit(face), 0.9)), c: [c[0] * shade, c[1] * shade, c[2] * shade] as Vec3 })), [[0, 1, 2, 3]], false);
    }
  }
  return (f, a, out = 1) => spot(clamp(f, 0, 1) * (path.length - 1), a, out);
}

/** Dessine à cet endroit, « le haut » tourné vers `n`. */
function facing(b: Builder, { p, n }: Spot, draw: () => void): void {
  const x = unit(cross(Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], n));
  const z = cross(x, n);
  b.within([x[0], n[0], z[0], p[0], x[1], n[1], z[1], p[1], x[2], n[2], z[2], p[2]], draw);
}

/** Un coussin de mousse plaqué sur l'écorce ou la pierre. */
const moss = (b: Builder, at: Spot, r: number, hue = '#7f9a40', long = 1.3): void =>
  facing(b, at, () => void b.use(hue, { vary: 0.12, snow: 0.8 }).ball(r, r * 0.22, r * long, { detail: r > 0.05 && !far() ? 1 : 0, rough: 0.28, under: 0.7 }));

/** Le vent prend par le haut : le pied ne bouge presque pas, et deux pièces à la même hauteur bougent ensemble. */
function windy(m: MeshData, top: number, most: number, foot = 0): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    if (m.mat[k * 4]) m.mat[k * 4] = Math.round(255 * most * (0.12 + 0.88 * clamp((m.pos[k * 3 + 1] - foot) / (top - foot), 0, 1) ** 1.4));
  }
  return m;
}
/** Repasse un modèle fini au pinceau. */
function wash(m: MeshData, brush: (p: Vec3, c: Vec3) => Vec3): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    const c = brush([m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]], [m.col[k * 4], m.col[k * 4 + 1], m.col[k * 4 + 2]]);
    for (let i = 0; i < 3; i++) m.col[k * 4 + i] = clamp(Math.round(c[i]), 0, 255);
  }
  return m;
}

const SOFT: Finish = { sway: 1, snow: 0.5 };

// ------------------------------------------------- roseaux et compagnie

/** Une massette : la tige, le velours brun, et l'épi pâle qui la termine. */
function cattail(b: Builder, foot: Vec3, a: number, high: number, bow: number, s = 1): void {
  const at = (f: number): Vec3 => along([foot[0], foot[1] + high * f, foot[2]], polar(a, 1), high * bow * f * f);
  b.use('#93a04e', SOFT).tube([at(0), at(0.5), at(1)], [0.0075 * s, 0.0065 * s, 0.005 * s], 3);
  const d = unit(sub(at(1), at(0.8)));
  facing(b, { p: at(0.8), n: d }, () => {
    b.use('#6b3c20', { ...SOFT, vary: 0.12 }).lathe([[0, 0], [0.019 * s, 0.01], [0.022 * s, 0.05 * s], [0.02 * s, 0.1 * s], [0, 0.112 * s]], 6);
    b.use('#d3ad62', SOFT).move(0, 0.105 * s, 0, () => b.lathe([[0.008 * s, 0], [0.007 * s, 0.045 * s], [0, 0.062 * s]], 4));
  });
}

/** Un plumeau de roseau : des mèches fines que le vent couche toutes du même côté. */
function plume(b: Builder, foot: Vec3, a: number, high: number, bow: number): void {
  const at = (f: number): Vec3 => along([foot[0], foot[1] + high * f, foot[2]], polar(a, 1), high * bow * f * f);
  b.use('#b9a865', SOFT).tube([at(0), at(0.55), at(1)], [0.007, 0.006, 0.003], 3);
  b.use('#ffffff', { ...SOFT, snow: 0.7 });
  const n = far() ? 4 : 9;
  for (let k = 0; k < n; k++) {
    const p = at(0.72 + (k / n) * 0.27);
    const turn = a + (k % 2 ? 0.75 : -0.75) * (1 - k / n) + (b.random() - 0.5) * 0.5;
    const long = (0.13 - (k / n) * 0.05) * (0.85 + b.random() * 0.3);
    const tip: Vec3 = along([p[0], p[1] + long * 0.42, p[2]], polar(turn, 1), long * 0.62);
    strap(b, [p, along(blend(p, tip, 0.55), [0, 1, 0], long * 0.16), tip], [0.004, far() ? 0.05 : 0.032, 0], unit([0.2, 1, 0.3]), tone(b, '#93695c', 0.1), tone(b, '#e2c3a4', 0.06));
  }
}

const reeds = (): MeshData => {
  const b = new Builder(2001);
  const r = b.random;
  const lite = far();
  // Trois pieds, qui se mêlent.
  const roots: readonly Vec3[] = [[0.02, -0.15, 0.03], [-0.1, -0.15, -0.05], [0.09, -0.15, -0.09]];
  b.use('#ffffff', SOFT);
  for (let k = 0; k < 26; k++) {
    const a = k * 2.4 + r() * 0.6;
    const high = 0.44 + r() * 0.27;
    const foot = along(roots[k % 3], polar(a, 1), 0.02 + r() * 0.035);
    const dry = k % 6 === 4;
    const low = tone(b, dry ? '#a48a4c' : ['#4b7434', '#3f6a3a', '#5b7f38'][k % 3]);
    const tip = tone(b, dry ? '#ead79a' : ['#a5c763', '#8fb95c', '#c2cf72'][k % 3]);
    const [bow, wide] = [0.08 + r() ** 2 * 0.44, 0.031 + r() * 0.013];
    if (lite && k % 2) continue;
    grass(b, foot, a, high, bow, wide * (lite ? 1.4 : 1), low, tip);
  }
  for (const [k, a, high, bow, s] of [[0, 0.6, 0.73, 0.05, 1.05], [1, 3.9, 0.64, 0.1, 1], [2, 1.9, 0.55, 0.14, 0.95], [0, 5.2, 0.5, 0.2, 0.85]]) cattail(b, along(roots[k], polar(a, 1), 0.02), a, high, bow, s);
  for (const [k, a, high, bow] of [[2, 1.1, 0.76, 0.1], [1, 4.8, 0.64, 0.16]]) plume(b, along(roots[k], polar(a, 1), 0.02), a, high, bow);
  return windy(b.build(0.35), 0.64, 0.3, -0.1);
};

/** Une feuille de nénuphar, fendue jusqu'au cœur, l'ourlet rougi. `curl` la relève d'un côté et montre son envers. */
function lily(b: Builder, x: number, z: number, r: number, spin: number, hue: string, y: number, curl = 0): void {
  const n = far() ? 7 : 12;
  b.use('#ffffff', { snow: 0.3 });
  const up: Vec3 = [0, 1, 0];
  const at = (i: number, f: number): Vec3 => {
    const a = spin + 0.16 + (i / n) * (TAU - 0.32);
    const q = r * f * (1 + 0.035 * Math.sin(a * 5 + x * 40));
    const [u, w] = [Math.sin(a) * q, Math.cos(a) * q];
    // Le bord replié tourne autour d'une corde.
    const over = Math.max(0, Math.cos(a - spin - 2.4) * f - 0.42) * curl;
    return [x + u * (1 - over * 0.55), y + (f > 0.9 ? 0.006 : 0.002) + over * r * 1.15, z + w * (1 - over * 0.55)];
  };
  const heart: Vec3 = [x + Math.sin(spin) * r * 0.1, y, z + Math.cos(spin) * r * 0.1];
  const pale = tone(b, mix(hue, '#e6f0a4', 0.38), 0.04);
  const rim = tone(b, mix(hue, '#a8553c', 0.45), 0.05);
  for (let i = 0; i < n; i++) {
    const c = tone(b, hue, 0.05, i % 2 ? 1.05 : 0.93);
    const [p, q, s, t] = [at(i, 0.9), at(i + 1, 0.9), at(i, 1), at(i + 1, 1)];
    skin(b, [{ p: heart, n: up, c: pale }, { p, n: up, c }, { p: q, n: up, c }], [[0, 1, 2]], false);
    if (!far()) skin(b, [{ p, n: up, c }, { p: s, n: up, c: rim }, { p: t, n: up, c: rim }, { p: q, n: up, c }], [[0, 1, 2, 3]], false);
    if (!curl || s[1] < y + 0.012) continue;
    const back = tone(b, i % 2 ? '#a35a6c' : '#b86c78', 0.05);
    const n0 = unit([x - s[0], 0.5, z - s[2]]);
    skin(b, [s, t, q, p].map((v) => ({ p: v, n: [-n0[0], 0.5, -n0[2]] as Vec3, c: back })), [[0, 3, 2, 1]], false);
  }
}

const lilypads = (): MeshData => {
  const b = new Builder(2011);
  const r = b.random;
  const hues = ['#5b9e4b', '#74ad4e', '#4c8c4a', '#86b455'];
  ([[-0.01, 0, 0.13, 0.7], [0.205, 0.1, 0.1, 5.4], [-0.13, 0.19, 0.088, 3.6], [0.09, -0.19, 0.092, 2.2], [0.255, -0.09, 0.056, 1], [0.05, 0.255, 0.05, 4.4], [-0.09, -0.21, 0.046, 6]] as const).forEach(([x, z, s, spin], k) => lily(b, x, z, s, spin, hues[k % 4], 0.011 + (k % 3) * 0.003));
  lily(b, -0.22, -0.04, 0.088, 0.2, '#6aa84c', 0.016, 1.9);
  // La fleur ouverte : trois rangs de pétales autour d'un cœur d'or.
  const heart: Vec3 = [0.075, 0.018, 0.115];
  b.use('#ffffff', { snow: 0.1 });
  for (const [n, rise, long, wide, turn, inner, outer] of [[8, 0.32, 0.088, 0.044, 0, '#fbe0ea', '#ff9cc2'], [7, 0.85, 0.074, 0.036, 0.4, '#fff0f3', '#ffbdd5'], [5, 1.9, 0.052, 0.028, 0.1, '#fffaf0', '#ffdbe6']] as const) {
    for (let k = 0; k < n; k++) {
      const a = turn + ((k + (r() - 0.5) * 0.2) / n) * TAU;
      if (far() && n === 5) continue;
      petal(b, along(heart, polar(a, 1), 0.012), [Math.sin(a), rise, Math.cos(a)], unit([-Math.sin(a) * rise, 1, -Math.cos(a) * rise]), long * (0.94 + r() * 0.12), wide * (far() ? 1.25 : 1), 0, tone(b, inner, 0.02), tone(b, outer, 0.04), n > 7);
    }
  }
  b.use('#ffc21e', { snow: 0 }).move(heart[0], heart[1] + 0.016, heart[2], () => b.ball(0.017, 0.015, 0.017, { detail: 0 }));
  // Le bouton, encore serré dans ses sépales.
  b.use('#6f8f3e', { snow: 0.1 }).tube([[-0.13, -0.01, 0.07], [-0.124, 0.03, 0.075]], 0.006, 4);
  b.use('#ff8fb8', { snow: 0.1, vary: 0.03 }).move(-0.123, 0.026, 0.076, () => b.roll(-0.16, () => b.lathe([[0.008, 0], [0.021, 0.018], [0.015, 0.045], [0, 0.066]], 6, { smooth: false })));
  b.use('#ffffff', { snow: 0.1 });
  for (let k = 0; k < 4; k++) petal(b, along([-0.124, 0.022, 0.076], polar(k * 1.57, 1), 0.006), polar(k * 1.57, 0.55, 1), polar(k * 1.57, 1, 0.2), 0.048, 0.024, 0, tone(b, '#5c7f38'), tone(b, '#8aa64e'));
  return b.build(0.3);
};

/** Des lentilles d'eau : des centaines de grains verts, serrés en radeaux que le courant étire. */
const duckweed = (): MeshData => {
  const b = new Builder(2021);
  const r = b.random;
  const up: Vec3 = [0, 1, 0];
  b.use('#ffffff', { snow: 0.3 });
  const disc = (x: number, y: number, z: number, s: number, c: Vec3, n: number): void => {
    const spin = r() * TAU;
    skin(b, Array.from({ length: n }, (_, k) => ({ p: [x + Math.sin(spin + (k / n) * TAU) * s * 1.15, y, z + Math.cos(spin + (k / n) * TAU) * s] as Vec3, n: up, c })), [Array.from({ length: n }, (_, k) => k)], false);
  };
  const rafts = [[-0.09, 0.04, 0.2, 0.12, 0.5, 92], [0.18, -0.12, 0.12, 0.085, 2.2, 44], [0.13, 0.2, 0.09, 0.055, 1, 24], [-0.2, -0.18, 0.07, 0.05, 0, 14]] as const;
  for (const [x, z, long, wide, turn, n] of rafts) {
    for (let k = 0; k < n; k++) {
      const [a, f] = [k * 2.4 + r() * 0.5, ((k + 0.5) / n) ** 0.62];
      const [u, w] = [Math.sin(a) * f * long, Math.cos(a) * f * wide * (1 + 0.3 * Math.sin(a * 3 + x * 20))];
      const s = (0.0155 - f * 0.006) * (0.8 + r() * 0.5);
      const c = tone(b, ['#8cc63e', '#a9d653', '#6fae36', '#c3e06a'][k % 4], 0.07);
      if (far() && k % 2) continue;
      disc(x + u * Math.cos(turn) - w * Math.sin(turn), 0.009 + (k % 4) * 0.0012, z + u * Math.sin(turn) + w * Math.cos(turn), s * (far() ? 1.4 : 1), c, far() || k % 3 ? 4 : 5);
    }
  }
  // Quelques feuilles de grenouillette, et leur fleur blanche.
  for (const [x, z, s, spin] of [[0.03, -0.04, 0.036, 1], [-0.02, 0.17, 0.03, 4], [0.24, 0.05, 0.032, 2.4]]) lily(b, x, z, s, spin, '#5f9b46', 0.014);
  b.use('#ffffff', { snow: 0.1 });
  for (const [x, z] of [[0.05, -0.02], [-0.045, 0.16]]) {
    for (let k = 0; k < 3; k++) petal(b, [x, 0.022, z], polar(k * 2.094 + x * 30, 1, 0.5), up, 0.028, 0.03, 0.004, tone(b, '#ffe36a', 0.02), tone(b, '#ffffff', 0.02), false);
  }
  return b.build(0);
};

// ---------------------------------------------------- fleurs du marais

/** Une fleur d'iris : trois sépales qui retombent, tachés à la gorge, et trois pétales dressés. */
function flag(b: Builder, at: Vec3, spin: number, s: number, hue: { fall: string; throat: string; up: string }): void {
  b.use('#ffffff', { ...SOFT, snow: 0.1 });
  for (let k = 0; k < 3; k++) {
    const a = spin + (k / 3) * TAU;
    petal(b, at, polar(a, 1, 0.42), polar(a, -0.3, 1), 0.098 * s, 0.074 * s, 0.075 * s, tone(b, hue.throat, 0.03), tone(b, hue.fall, 0.05));
    petal(b, at, polar(a + TAU / 6, 0.36, 1), polar(a + TAU / 6, 1, 0.3), 0.078 * s, 0.044 * s, 0, tone(b, hue.up, 0.05, 0.86), tone(b, hue.up, 0.05));
  }
}
const YELLOW = { fall: '#f3f53a', throat: '#e0b018', up: '#f6fb86' };
const VIOLET = { fall: '#7a48d2', throat: '#ffe07a', up: '#a884f0' };

const iris = (): MeshData => {
  const b = new Builder(2031);
  const r = b.random;
  b.use('#ffffff', SOFT);
  // Les feuilles sont des sabres, rangées en éventail autour de chaque pied.
  for (const [x, z, face, n] of [[-0.06, 0.02, 0.4, 6], [0.09, -0.04, 1.9, 6], [0.01, 0.1, 2.9, 4]]) {
    for (let k = 0; k < n; k++) {
      const side = (k - (n - 1) / 2) / n;
      const a = face + (side < 0 ? Math.PI : 0) + (r() - 0.5) * 0.4;
      const [high, wide] = [0.4 - Math.abs(side) * 0.24 + r() * 0.05, 0.034 + r() * 0.008];
      const [low, tip] = [tone(b, ['#3d7040', '#4a7c3c'][k % 2]), tone(b, ['#86b65a', '#6fa758'][k % 2])];
      if (far() && k % 2) continue;
      grass(b, [x + Math.sin(face) * side * 0.09, -0.06, z + Math.cos(face) * side * 0.09], a, high, 0.06 + Math.abs(side) * 0.7, wide, low, tip);
    }
  }
  const stems = [[-0.07, 0.05, 0.4, 0, 1.08], [0.11, -0.03, 0.38, 1, 1.1], [0.0, 0.13, 0.32, 1, 0.98], [-0.13, -0.04, 0.3, 0, 0.92], [0.05, -0.12, 0.33, 0, 0.98], [0.17, 0.06, 0.28, 1, 0.9]];
  stems.forEach(([x, z, high, kind, s], k) => {
    const top: Vec3 = [x * 1.25, high, z * 1.25];
    b.use('#5f8f46', SOFT).tube([[x * 0.6, -0.05, z * 0.6], [x, high * 0.55, z], top], [0.009, 0.008, 0.007], 3);
    flag(b, top, k * 1.3 + x * 9, s, kind ? VIOLET : YELLOW);
    // Un bouton en fuseau, plus bas sur la même tige.
    if (k > 1) return;
    b.use(kind ? '#6a3fc0' : '#e6d820', SOFT).move(x + 0.02, high * 0.68, z + 0.012, () => b.roll(-0.3, () => b.lathe([[0.006, 0], [0.012, 0.018], [0, 0.056]], 5)));
  });
  return windy(b.build(0.25), 0.42, 0.22);
};

/** Une houppe de coton : un cœur rond, et des mèches défaites que le vent tire toutes du même côté. */
function cotton(b: Builder, at: Vec3, a: number, s: number): void {
  const heart = along([at[0], at[1] - 0.012 * s, at[2]], polar(a, 1), 0.01 * s);
  b.use('#fffdf6', { ...SOFT, vary: 0.02, snow: 0.6 }).move(...heart, () => b.ball(0.026 * s, 0.03 * s, 0.026 * s, { detail: 0, under: 0.9 }));
  const n = far() ? 4 : 11;
  for (let k = 0; k < n; k++) {
    const y = 0.8 - ((k + 0.5) / n) * 1.7;
    const flat = Math.sqrt(1 - y * y);
    const d = unit(along(along(polar(k * 2.4, flat, y), polar(a, 1), 0.55), [0, 1, 0], -0.25));
    strap(b, [along(heart, d, 0.014 * s), along(heart, d, (0.042 + b.random() * 0.012) * s)], [(far() ? 0.046 : 0.036) * s, 0], unit([d[0], d[1] + 0.9, d[2]]), tone(b, '#fff8e8', 0.01), tone(b, '#fffdf6', 0.01));
  }
}

const cottongrass = (): MeshData => {
  const b = new Builder(2041);
  const r = b.random;
  b.use('#ffffff', SOFT);
  for (let k = 0; k < 13; k++) {
    const a = k * 2.4 + r() * 0.5;
    const [high, bow, wide] = [0.14 + r() * 0.1, 0.35 + r() * 0.5, 0.016 + r() * 0.007];
    const [low, tip] = [tone(b, ['#6b7f38', '#7d8a3e'][k % 2]), tone(b, ['#b7bd62', '#cba95a', '#a3b85a'][k % 3])];
    if (far() && k % 2) continue;
    grass(b, polar(a, 0.02 + r() * 0.05, -0.03), a, high, bow, wide, low, tip);
  }
  // Toutes les houppes penchent du même côté.
  for (let k = 0; k < 8; k++) {
    const a = k * 2.4 + 0.4;
    const f = 0.03 + (k / 8) * 0.13;
    const high = 0.33 - f * 0.55 + r() * 0.05;
    const foot = polar(a, f * 0.5, -0.03);
    const neck = along(polar(a, f, high), [1, 0, 0.35], 0.012);
    const head = along(neck, [0.026, -0.012, 0.01], 1);
    b.use('#8f9450', SOFT).tube([foot, neck, head], [0.0055, 0.004, 0.003], 3);
    cotton(b, head, 1.25, 0.95 + r() * 0.35);
  }
  return windy(b.build(0.2), 0.36, 0.3);
};

/** Une feuille ronde en rein, celle du populage : luisante, plissée, un peu en coupe. */
function kidney(b: Builder, at: Vec3, a: number, r: number, tilt: number): void {
  const n = far() ? 5 : 7;
  const up = unit(polar(a, tilt, 1));
  const c = tone(b, ['#3f8a3c', '#549a3e', '#2f7a3c'][Math.floor(b.random() * 3)], 0.06);
  const pale: Vec3 = [Math.min(255, c[0] * 1.5), Math.min(255, c[1] * 1.3), c[2] * 1.2];
  const ring = Array.from({ length: n + 1 }, (_, i): Dot => {
    const t = a + Math.PI + 0.2 + (i / n) * (TAU - 0.4);
    const q = r * (i % n ? 1 : 0.86);
    const [u, w] = [Math.sin(t) * q, Math.cos(t) * q];
    return { p: [at[0] + u, at[1] - (u * up[0] + w * up[2]) / up[1] + r * 0.16, at[2] + w], n: up, c: i % 2 ? c : [c[0] * 1.14, c[1] * 1.1, c[2] * 1.1] };
  });
  skin(b, [{ p: at, n: up, c: pale }, ...ring], Array.from({ length: n }, (_, i) => [0, i + 1, i + 2]), false);
}

const marigold = (): MeshData => {
  const b = new Builder(2051);
  const r = b.random;
  for (let k = 0; k < 19; k++) {
    const a = k * 2.4 + r() * 0.4;
    const f = 0.03 + Math.sqrt(k / 19) * 0.17;
    const y = 0.085 - f * 0.28 + r() * 0.02;
    const at = polar(a, f, y);
    b.use('#6d9a45', SOFT);
    if (k % 3 === 0) b.tube([polar(a, f * 0.4, -0.03), at], 0.006, 3);
    b.use('#ffffff', { ...SOFT, snow: 0.7 });
    if (!far() || k % 2 === 0) kidney(b, at, a, 0.055 - f * 0.05 + r() * 0.012, 0.15 + f * 1.6);
  }
  for (let k = 0; k < 10; k++) {
    const a = k * 2.4 + 1 + r() * 0.3;
    const f = 0.02 + Math.sqrt(k / 10) * 0.145;
    const top = polar(a, f, 0.155 - f * 0.4 + r() * 0.025);
    b.use('#7da44c', SOFT).tube([polar(a, f * 0.6, 0.03), top], 0.006, 3);
    b.use('#ffffff', { ...SOFT, snow: 0.1 });
    const s = 0.9 + r() * 0.35;
    for (let p = 0; p < 5; p++) {
      const t = (p / 5) * TAU + k;
      petal(b, top, polar(t, 1, 0.42), unit(polar(t, -0.4, 1)), 0.04 * s, 0.044 * s, 0.006, tone(b, '#f0d800', 0.02), tone(b, p % 2 ? '#f4f838' : '#ecee1c', 0.03), false);
    }
    b.use('#e8a400', { ...SOFT, snow: 0 }).move(top[0], top[1] + 0.004, top[2], () => b.lathe([[0.012, 0], [0, 0.012]], 5));
  }
  return windy(b.build(0.45), 0.2, 0.12);
};

/** Un coin de tourbe fleuri : une bosse de sphaigne, des laîches, des salicaires pourpres et des myosotis. */
const bogflower = (): MeshData => {
  const b = new Builder(2061);
  const r = b.random;
  for (const [x, z, s, hue] of [[0, 0, 0.13, '#7c9a3c'], [0.12, 0.08, 0.085, '#b0a63c'], [-0.12, 0.08, 0.08, '#8b983c'], [0.04, -0.12, 0.085, '#8aa23e']] as const) {
    b.use(hue, { vary: 0.08, snow: 0.9 }).move(x, -0.015, z, () => b.ball(s, s * 0.62, s, { detail: s > 0.1 && !far() ? 1 : 0, rough: 0.1, under: 0.75 }));
  }
  b.use('#ffffff', SOFT);
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4 + r() * 0.5;
    const [high, bow, wide] = [0.2 + r() * 0.13, 0.3 + r() * 0.5, 0.02 + r() * 0.008];
    const [low, tip] = [tone(b, ['#4c7a36', '#5e8538'][k % 2]), tone(b, ['#a9c75c', '#8ab856', '#cfc46a'][k % 3])];
    if (far() && k % 2) continue;
    grass(b, polar(a, 0.03 + r() * 0.07, 0.01), a, high, bow, wide, low, tip);
  }
  // Les salicaires : des épis dressés, plus serrés et plus sombres vers la pointe.
  for (const [x, z, high, lean] of [[0.02, 0.02, 0.44, 0.5], [-0.1, -0.02, 0.35, 4.3], [0.1, -0.05, 0.38, 1.9], [0.03, 0.12, 0.29, 0.2]]) {
    const at = (f: number): Vec3 => along([x, high * f, z], polar(lean, 1), high * 0.12 * f * f);
    b.use('#8a4a3e', SOFT).tube([at(0), at(0.55), at(1)], [0.008, 0.006, 0.002], 3);
    b.use('#ffffff', { ...SOFT, snow: 0.2 });
    for (const [f, s] of [[0.2, 0], [0.3, Math.PI]]) petal(b, at(f), polar(lean + s + f * 9, 1, 0.55), [0, 1, 0], 0.075, 0.022, 0.02, tone(b, '#4f7d38'), tone(b, '#8db253'));
    const n = far() ? 8 : 13;
    for (let k = 0; k < n; k++) {
      const f = 0.42 + (k / n) * 0.58;
      const a = k * 2.4;
      const p = at(f);
      const long = (0.05 - (k / n) * 0.026) * (far() ? 1.4 : 1);
      const d = polar(a, 1, 0.5);
      strap(b, [p, along(p, d, long * 0.55), along(p, d, long)], [0.012, long * 1.2, 0], unit(polar(a, 0.35, 1)), tone(b, '#a01f7c', 0.08), tone(b, ['#e24fae', '#f07cc6', '#cf3c9e'][k % 3], 0.05));
    }
  }
  // Les myosotis, au ras de la mousse.
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + 0.9;
    const p = polar(a, 0.1 + r() * 0.055, 0.07 + r() * 0.025);
    const spin = r() * TAU;
    b.use('#ffffff', { ...SOFT, snow: 0.1 });
    if (far() && k % 2) continue;
    const c = tone(b, k % 4 ? '#6fb4ff' : '#ffb3d4', 0.05);
    skin(b, Array.from({ length: 5 }, (_, i) => ({ p: along(p, polar(spin + (i / 5) * TAU, 1), 0.016), n: [0, 1, 0] as Vec3, c })), [[0, 1, 2, 3, 4]], false);
    const gold = tone(b, '#ffe04a', 0.02);
    skin(b, Array.from({ length: 3 }, (_, i) => ({ p: along([p[0], p[1] + 0.002, p[2]], polar(spin + (i / 3) * TAU, 1), 0.006), n: [0, 1, 0] as Vec3, c: gold })), [[0, 1, 2]], false);
  }
  return windy(b.build(0.45), 0.44, 0.2);
};

/** Des prêles : des tiges à étages, un verticille de brins fins à chaque nœud, plus courts vers la cime. */
const horsetail = (): MeshData => {
  const b = new Builder(2071);
  const r = b.random;
  const lite = far();
  for (const [x, z, high, lean] of [[0.01, 0.01, 0.42, 0.3], [-0.1, 0.05, 0.34, 4.6], [0.1, 0.07, 0.31, 1.2], [0.06, -0.1, 0.36, 2.5], [-0.07, -0.09, 0.26, 3.9], [-0.01, 0.14, 0.21, 6]]) {
    const at = (f: number): Vec3 => along([x, high * f, z], polar(lean, 1), high * 0.14 * f * f);
    b.use('#5f9a50', { ...SOFT, vary: 0.04 }).tube([[x, -0.05, z], at(0.5), at(1)], [0.0095, 0.008, 0.003], 4);
    const nodes = Math.round(high / 0.056);
    for (let k = 1; k < nodes; k++) {
      const f = k / nodes;
      const p = at(f);
      // Le nœud porte une gaine sombre.
      if (!lite) b.use('#33502f', SOFT).move(p[0], p[1] - 0.006, p[2], () => b.lathe([[0.0125, 0], [0.0105, 0.012]], 3));
      b.use('#ffffff', { ...SOFT, snow: 0.6 });
      const n = lite ? 4 : 6;
      const long = (0.03 + 0.075 * Math.sin(Math.PI * clamp(1.08 - f, 0, 1) ** 0.75)) * (high / 0.4);
      for (let s = 0; s < n; s++) {
        const a = (s / n) * TAU + k * 0.5 + r() * 0.2;
        const tip = along([p[0], p[1] + long * 0.62, p[2]], polar(a, 1), long * 0.8);
        strap(b, [p, tip], [lite ? 0.024 : 0.014, 0], unit(polar(a, 0.4, 1)), tone(b, '#4a8a48', 0.06), tone(b, '#a5d06c', 0.06));
      }
    }
  }
  // Deux tiges fertiles, couleur chair, coiffées de leur épi.
  for (const [x, z, high] of [[0.15, -0.02, 0.2], [-0.15, -0.02, 0.16]]) {
    b.use('#d6b08c', SOFT).tube([[x, -0.04, z], [x * 1.05, high, z]], [0.01, 0.008], 4);
    for (const f of [0.35, 0.68]) b.use('#6b4a34', SOFT).move(x * (1 + 0.05 * f), high * f, z, () => b.lathe([[0.0125, 0], [0.015, 0.014]], 5));
    b.use('#b9804a', { ...SOFT, vary: 0.05 }).move(x * 1.05, high - 0.004, z, () => b.lathe([[0.007, 0], [0.017, 0.012], [0.015, 0.036], [0, 0.056]], 6, { smooth: false }));
  }
  return windy(b.build(0.25), 0.42, 0.18);
};

// ------------------------------------------------------------- saules

/** Une cascade : le bout d'une branche d'où tout retombe jusqu'à `low`. */
type Fall = readonly [x: number, y: number, z: number, r: number, low: number, strands: number];

const WILLOWS: ReadonlyArray<{ squash: number; falls: readonly Fall[] }> = [
  { squash: 0.8, falls: [[0.1, 1.12, 0, 0.32, 0.8, 42], [0.47, 0.96, 0.08, 0.24, 0.34, 19], [-0.24, 1.0, 0.22, 0.25, 0.3, 19], [0.16, 0.92, 0.38, 0.24, 0.24, 18], [0.2, 0.96, -0.36, 0.24, 0.3, 18], [-0.22, 0.95, -0.22, 0.23, 0.42, 17]] },
  { squash: 0.8, falls: [[-0.12, 1.2, 0.04, 0.3, 0.84, 42], [-0.46, 1.0, -0.02, 0.25, 0.26, 19], [0.2, 1.02, 0.18, 0.25, 0.44, 19], [-0.2, 0.96, 0.38, 0.24, 0.3, 18], [-0.14, 1.0, -0.32, 0.24, 0.36, 18], [0.22, 0.94, -0.18, 0.21, 0.5, 15]] },
  // Le têtard : on l'a tant de fois coupé que tout repart d'un poing, en gerbe, bien au-dessus du sol.
  { squash: 1.25, falls: [[0, 1.0, 0, 0.32, 0.66, 42], [0.29, 0.88, 0.12, 0.22, 0.48, 20], [-0.14, 0.9, 0.28, 0.22, 0.43, 20], [-0.29, 0.86, -0.1, 0.21, 0.52, 19], [0.1, 0.88, -0.29, 0.22, 0.46, 20]] },
];

/** Le feuillage : chaque rameau suit le dôme, passe le bord et pend ; ses feuilles sortent d'un côté, puis de l'autre. */
const willow = (v: number): MeshData => {
  const b = new Builder(2101 + v);
  const r = b.random;
  const lite = far();
  const { squash, falls } = WILLOWS[v];
  const [cx, , cz] = falls[0];
  falls.forEach(([x, y, z, rad], f) => void b.use('#7f947a', { tint: 1, vary: 0.03, snow: 0.8, sway: 0.1 }).move(x, y, z, () => b.ball(rad * 0.88, rad * 0.88 * squash, rad * 0.88, { detail: f ? 0 : 1, under: 0.45, rough: 0.04 })));
  falls.forEach(([x, y, z, rad, low, strands], f) => {
    const face = Math.atan2(x - cx, z - cz);
    const hidden = (p: Vec3): boolean => falls.some(([u, w, t, q], j) => j !== f && ((p[0] - u) / q) ** 2 + ((p[1] - w) / (q * squash)) ** 2 + ((p[2] - t) / q) ** 2 < 0.8);
    for (let k = 0; k < strands; k++) {
      // Les rameaux tombent vers le dehors ; ceux du sommet, tout autour.
      const share = (k + r()) / strands - 0.5;
      const a = f ? face + share * 4.6 : k * 2.4 + r() * 0.5;
      const from = k % 2 ? 0.06 + r() * 0.3 : 0.5 + r() * 0.35;
      const end = low + Math.abs(share) * (f ? 0.3 : 0.1) + (r() - 0.5) * 0.2;
      const [swing, drift] = [0.02 + r() * 0.07, ((r() - 0.5) * 0.18) / rad];
      const [shade, wide] = [(r() - 0.5) * 0.24, 0.05 + r() * 0.022];
      if (lite && k % 4 === 3) continue;
      const path: Array<readonly [out: number, y: number, turn: number]> = [];
      const arc = lite ? 1 : Math.max(1, Math.round((1.5 - from) / 0.3));
      for (let s = 0; s < arc; s++) {
        const t = lerp(from, 1.5, s / arc);
        path.push([Math.sin(t) * rad * 1.02, y + Math.cos(t) * rad * 1.02 * squash + 0.012, 0]);
      }
      const drops = Math.max(2, Math.round((y - end) / (lite ? 0.2 : 0.078)));
      for (let s = 0; s <= drops; s++) path.push([rad * (1.05 + 0.1 * Math.sin((s / drops) * 2.6)) + (swing * s) / drops, lerp(y - 0.01, end, s / drops), (s / drops) * drift]);
      const last = path.length - 1;
      const nodes = path.map(([out, h, turn], i): Node => {
        const g = clamp((h - 0.25) / 1.1, 0, 1);
        return {
          p: along([x, h, z], polar(a + turn, 1), out),
          n: unit([Math.sin(a), 0.2 + g * 1.3, Math.cos(a)]),
          wide: wide * (lite ? 1.55 : 1) * (1 - 0.5 * (i / last)) * clamp(0.35 + out / rad, 0, 1),
          c: tone(b, mix('#b4cdbc', '#fffde0', g), 0.05, 0.66 + 0.36 * g + shade),
        };
      });
      b.use('#ffffff', { tint: 1, sway: 0.1, snow: 0.85 });
      frond(b, nodes, [Math.cos(a), 0, -Math.sin(a)], { hang: 0.03, seen: (i) => !hidden(nodes[i].p) });
    }
  });
  // Le bas des rameaux flotte plus que la cime.
  const m = b.build(0.5);
  for (let k = 0; k < m.pos.length / 3; k++) m.mat[k * 4] = Math.round(255 * (0.08 + 0.2 * (1 - clamp((m.pos[k * 3 + 1] - 0.25) / 1.1, 0, 1))));
  return m;
};

/** Un champignon en console : une demi-lune à bandes, le bord clair. */
function bracket(b: Builder, at: Spot, r: number, hues: readonly [string, string, string]): void {
  const flat = unit([at.n[0], 0, at.n[2]]);
  const side: Vec3 = [flat[2], 0, -flat[0]];
  const n = far() ? 3 : 6;
  const put = (i: number, f: number, y: number): Vec3 => {
    const t = (i / n - 0.5) * Math.PI;
    return along(along([at.p[0], at.p[1] + y * r, at.p[2]], flat, Math.cos(t) * r * f), side, Math.sin(t) * r * f * 1.15);
  };
  b.use('#ffffff', { snow: 0.7 });
  const up: Vec3 = unit(along(flat, [0, 1, 0], 2.2));
  const [heart, band, rim] = hues.map((h) => tone(b, h, 0.05));
  for (let i = 0; i < n; i++) {
    skin(b, [{ p: put(i, 0, 0.3), n: up, c: heart }, { p: put(i, 0.62, 0.2), n: up, c: band }, { p: put(i + 1, 0.62, 0.2), n: up, c: band }], [[0, 1, 2]], false);
    skin(b, [{ p: put(i, 0.62, 0.2), n: up, c: band }, { p: put(i, 1, 0), n: up, c: rim }, { p: put(i + 1, 1, 0), n: up, c: rim }, { p: put(i + 1, 0.62, 0.2), n: up, c: band }], [[0, 1, 2, 3]], false);
    skin(b, [{ p: put(i, 1, 0), n: flat, c: rim }, { p: put(i, 0, -0.3), n: flat, c: heart }, { p: put(i + 1, 1, 0), n: flat, c: rim }], [[0, 1, 2]], false);
  }
}

const WILLOW_BARK = ['#94795a', '#5e4b39', '#a48a67', '#6b5743'] as const;
/** Le tronc : court, tors, noueux ; ses racines enjambent la berge et plongent dans l'eau. */
const willowTrunk = (v: number): MeshData => {
  const b = new Builder(2111 + v);
  const r = b.random;
  const [lean, tall, thick] = [[1, 0.72, 0.1], [-1, 0.74, 0.098], [0.25, 0.7, 0.125]][v];
  const at = (f: number): Vec3 => [lean * (0.14 * Math.sin(f * 1.5) + 0.028 * Math.sin(f * 6)), f * tall, 0.045 * Math.sin(f * 4 + v)];
  const steps = far() ? [0.02, 0.2, 0.6, 0.98] : [0.02, 0.12, 0.3, 0.5, 0.7, 0.86, 0.98];
  const girth = (f: number): number => thick * (1 + 0.85 * (1 - f) ** 5 + (v === 2 ? 0.75 : 0.34) * smoothstep(0.6, 0.92, f) + 0.1 * Math.sin(f * 11 + v));
  const on = bark(b, [[0, -0.15, 0], ...steps.map(at)], [thick * 2, ...steps.map(girth)], WILLOW_BARK, { around: 9, ridge: 0.1, twist: 0.2 + v * 0.04 });
  // La tête, d'où tout repart : un gros poing de bourrelets.
  const head = at(0.98);
  for (const [a, f, s] of v === 2 ? [[0.3, 0.6, 0.11], [1.9, 0.7, 0.1], [3.3, 0.6, 0.115], [4.9, 0.7, 0.1], [0, 0, 0.13]] : [[0.6, 0.5, 0.085], [2.8, 0.5, 0.08], [4.7, 0.5, 0.085]]) {
    b.use(WILLOW_BARK[Math.floor(r() * 2) * 2], { vary: 0.06, snow: 0.7 }).move(head[0] + Math.sin(a) * f * thick, head[1] - 0.01, head[2] + Math.cos(a) * f * thick, () => b.ball(s, s * 0.85, s, { detail: 0, flat: true, rough: 0.12, under: 0.7 }));
  }
  // Une grosse branche par cascade ; chez le têtard, elles jaillissent.
  WILLOWS[v].falls.forEach(([x, y, z], k) => {
    const elbow: Vec3 = v === 2 ? [lerp(head[0], x, 0.42), lerp(head[1], y, 0.72), lerp(head[2], z, 0.42)] : [lerp(head[0], x, 0.55), lerp(head[1], y, k ? 0.72 : 0.5), lerp(head[2], z, 0.55)];
    b.use(WILLOW_BARK[k % 2 ? 0 : 2], { vary: 0.08, sway: 0.03, snow: 0.8 }).tube([head, elbow, [lerp(elbow[0], x, 1.25), y + 0.04, lerp(elbow[2], z, 1.25)]], [0.05, 0.034, 0.006], 5);
    if (k && !far()) b.tube([elbow, [elbow[0] + (r() - 0.5) * 0.3, y - 0.02, elbow[2] + (r() - 0.5) * 0.3]], [0.024, 0.006], 4);
  });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + r() * 0.5;
    const long = 0.32 + r() * 0.16;
    const bend = a + (r() - 0.5) * 0.7;
    b.use(WILLOW_BARK[k % 3], { vary: 0.06, snow: 0.4 }).tube([polar(a, thick * 0.8, 0.17 + r() * 0.05), polar(a, thick * 1.9, 0.085 + r() * 0.03), polar(lerp(a, bend, 0.6), long * 0.8, 0.012), polar(bend, long, -0.15)], [0.05, 0.04, 0.028, 0.014], 5);
  }
  // Un creux noir où loge quelqu'un, des consoles, de la mousse du côté de l'ombre.
  const hole = on(0.6, 0.5 + v * 1.6, 1.02);
  facing(b, hole, () => {
    b.use('#b59a76', { snow: 0.3 }).size(1, 1, 1.5, () => b.lathe([[0.042, -0.012], [0.034, 0.012], [0.027, 0.004]], 7));
    b.use('#2a211b', { snow: 0 }).size(1, 1, 1.5, () => b.lathe([[0.03, 0.004], [0, 0.002]], 7));
  });
  for (const [f, a, s] of [[0.44, 2.6, 0.062], [0.54, 2.95, 0.05], [0.36, 2.9, 0.044]]) bracket(b, on(f, a + v * 1.6, 0.92), s, ['#8a5a34', '#c98a4a', '#f3e2bf']);
  for (const [f, a, s] of [[0.24, 4.4, 0.05], [0.32, 5.1, 0.05], [0.2, 1.4, 0.05]]) moss(b, on(f, a + v, 0.96), s);
  moss(b, { p: [head[0] - 0.02, head[1] + 0.06, head[2] + 0.03], n: [0, 1, 0] }, 0.07);
  return wash(b.build(0.55), ([, y], c) => blend(c, rgb('#454a32'), 0.5 * (1 - smoothstep(-0.02, 0.15, y))));
};

// ----------------------------------------------------- le bois noyé

/** Le bout d'un tronc rompu : des échardes autour d'un creux sombre. `a` et `z` : où finit l'écorce, et d'où elle vient. */
function snapped(b: Builder, on: Rind, end: 0 | 1, wood: string, sides = 9): void {
  const n = far() ? 5 : sides;
  const back = end ? 0.985 : 0.015;
  const heart = blend(on(end, 0).p, on(end, Math.PI).p, 0.5);
  const inside = blend(on(end ? 0.8 : 0.2, 0).p, on(end ? 0.8 : 0.2, Math.PI).p, 0.5);
  const d = unit(sub(heart, inside));
  const deep = along(heart, d, -0.05);
  b.use('#ffffff', { snow: 0.3 });
  const dark = tone(b, '#3a2a20', 0.05);
  for (let k = 0; k < n; k++) {
    const [a0, a1] = [(k / n) * TAU, ((k + 1) / n) * TAU];
    const [p, q] = [on(back, a0, 0.98), on(back, a1, 0.98)];
    const long = 0.03 + b.random() * 0.085;
    const tip = along(blend(p.p, q.p, 0.5), d, long);
    const c = tone(b, wood, 0.1);
    const mid = unit(blend(p.n, q.n, 0.5));
    skin(b, [{ p: p.p, n: mid, c }, { p: q.p, n: mid, c }, { p: along(tip, mid, -0.01), n: mid, c: [c[0] * 1.12, c[1] * 1.12, c[2] * 1.12] }], [[0, 1, 2]], true);
    const inner = end ? [0, 1, 2] : [0, 2, 1];
    skin(b, [{ p: deep, n: d, c: dark }, { p: p.p, n: d, c: tone(b, mix(wood, '#3a2a20', 0.35), 0.05) }, { p: q.p, n: d, c: tone(b, mix(wood, '#3a2a20', 0.35), 0.05) }], [inner, [inner[0], inner[2], inner[1]]], false);
  }
}

/** Un petit champignon : le pied crème, le chapeau miel. */
function toadstool(b: Builder, at: Vec3, s: number, cap: string, lean = 0): void {
  b.move(at[0], at[1], at[2], () => b.roll(lean, () => {
    b.use('#f0e2c6', { snow: 0.2 }).lathe([[0.011 * s, -0.01], [0.0085 * s, 0.062 * s]], 4);
    b.use(cap, { snow: 0.7, vary: 0.08 }).move(0, 0.052 * s, 0, () => b.lathe([[0.033 * s, 0], [0.028 * s, 0.012 * s], [0, 0.028 * s]], far() ? 5 : 7));
  }));
}

const DROWNED = ['#75614c', '#4a3c30', '#8b7459', '#57483a'] as const;
/** Un tronc mort à moitié noyé : la mousse sur le dos, les champignons au flanc, l'eau y dépose ses lentilles. */
const sunken = (v: number): MeshData => {
  const b = new Builder(2121 + v);
  const r = b.random;
  // La souche arrachée sort de l'eau d'un côté ; l'autre bout s'enfonce.
  const path: readonly Vec3[] = v
    ? [[-0.5, 0.2, 0.06], [-0.36, 0.12, 0.05], [-0.1, 0.035, 0.0], [0.2, 0.0, -0.03], [0.46, -0.05, 0.0], [0.66, -0.13, 0.05]]
    : [[-0.66, -0.12, -0.04], [-0.42, -0.02, 0.0], [-0.14, 0.03, 0.03], [0.16, 0.08, 0.02], [0.4, 0.14, -0.02], [0.56, 0.2, -0.05]];
  const on = bark(b, path, v ? [0.13, 0.115, 0.108, 0.1, 0.088, 0.07] : [0.085, 0.1, 0.112, 0.116, 0.108, 0.1], DROWNED, { around: 10, ridge: 0.09, twist: 0.12, finish: { snow: 0.9 } });
  snapped(b, on, v ? 0 : 1, '#c79d6a');
  const top = TAU / 4;
  // Des moignons de branches.
  for (const [f, a, long, rad] of v ? [[0.4, top + 0.5, 0.2, 0.036], [0.62, top - 0.7, 0.13, 0.03]] : [[0.52, top - 0.55, 0.22, 0.038], [0.3, top + 0.6, 0.13, 0.03], [0.8, top + 0.9, 0.1, 0.026]]) {
    const s = on(f, a, 0.85);
    const mid = along(s.p, s.n, long * 0.55);
    b.use(DROWNED[2], { vary: 0.05, snow: 0.9 }).tube([s.p, mid, along(along(mid, s.n, long * 0.4), [v ? -1 : 1, 0.3, 0], long * 0.3)], [rad * 1.25, rad * 0.8, rad * 0.45], 5);
  }
  if (v) {
    // Les racines, en couronne autour de la souche.
    for (let k = 0; k < 8; k++) {
      const s = on(0.03, (k / 8) * TAU + r() * 0.4, 0.8);
      const out = unit(along(s.n, [-1, 0.1, 0], 0.55));
      const far1 = along(s.p, out, 0.1 + r() * 0.05);
      const tip = along(far1, unit([out[0] - 0.4 + (r() - 0.5), out[1] + (r() - 0.6), out[2] + (r() - 0.5)]), 0.08 + r() * 0.07);
      b.use(DROWNED[k % 3], { vary: 0.08, snow: 0.8 }).tube([s.p, far1, tip], [0.036, 0.024, 0.006], 4);
    }
  }
  const back: ReadonlyArray<readonly [number, number, number]> = [[0.3, 0.1, 0.07], [0.37, -0.2, 0.09], [0.47, 0.25, 0.085], [0.55, -0.1, 0.075], [0.6, 0.4, 0.06], [0.73, 0.1, 0.07], [0.8, -0.35, 0.045], [0.44, -0.6, 0.05]];
  back.forEach(([f, a, s], k) => moss(b, on(v ? 1 - f : f, top + a, 0.97), s, ['#7f9a3a', '#93ab42', '#6b8a36'][k % 3], 1.5));
  // Les consoles, étagées sur le flanc ; une troupe de champignons sur le dos.
  for (const [f, a, s] of [[0.64, 1.15, 0.07], [0.72, 1.3, 0.058], [0.57, 1.35, 0.05], [0.79, 1.1, 0.044]]) bracket(b, on(v ? 1 - f : f, top + a, 0.9), s, ['#b4552a', '#ee9440', '#ffe6b0']);
  for (const [f, a, s] of [[0.655, -0.5, 1.2], [0.685, -0.2, 0.85], [0.61, -0.25, 1], [0.64, -0.85, 0.75], [0.7, -0.6, 0.65]]) {
    const p = on(v ? 1 - f : f, top + a, 0.96);
    toadstool(b, p.p, s, ['#c98644', '#e0a45c'][Math.round(s * 10) % 2], (p.p[0] * 7) % 0.4);
  }
  b.use('#ffffff', { ...SOFT, snow: 0.6 });
  for (let k = 0; k < (far() ? 4 : 8); k++) {
    const p = on(v ? 0.5 : 0.42, top + 0.05, 0.95).p;
    grass(b, along(p, polar(k * 2.4, 1), 0.015), k * 2.4, 0.09 + r() * 0.06, 0.6, 0.02, tone(b, '#4f7d38'), tone(b, '#a5c95a'));
  }
  // Au ras de l'eau : quelques lentilles prises contre le bois.
  b.use('#ffffff', { snow: 0.2 });
  for (let k = 0; k < (far() ? 8 : 22); k++) {
    const x = lerp(-0.45, 0.3, r());
    const [z, s, spin] = [(k % 2 ? 1 : -1) * (0.115 + r() * 0.07), 0.013 + r() * 0.007, r() * TAU];
    const c = tone(b, ['#8cc63e', '#a9d653', '#6fae36'][k % 3], 0.07);
    skin(b, Array.from({ length: 4 }, (_, i) => ({ p: [x + Math.sin(spin + (i / 4) * TAU) * s, 0.01, z + Math.cos(spin + (i / 4) * TAU) * s] as Vec3, n: [0, 1, 0] as Vec3, c })), [[0, 1, 2, 3]], false);
  }
  return windy(wash(b.build(0.55), ([, y], c) => blend(c, rgb('#2f3426'), 0.62 * (1 - smoothstep(-0.03, 0.05, y)))), 0.3, 0.14);
};

// ------------------------------------------------------ pins parasols

/** Un étage du parasol : un nuage aplati. */
type Cloud = readonly [x: number, y: number, z: number, r: number, flat: number];
/** Le vent du large vient de -x : tout penche et s'étire vers +x. */
const PARASOLS: ReadonlyArray<{ tall: number; lean: number; thick: number; fork: number; clouds: readonly Cloud[] }> = [
  { tall: 1.5, lean: 0.28, thick: 0.07, fork: 0.66, clouds: [[0.28, 1.62, 0, 0.42, 0.46], [0.62, 1.56, 0.08, 0.27, 0.44], [-0.06, 1.54, 0.12, 0.29, 0.46], [0.32, 1.54, 0.37, 0.28, 0.44], [0.24, 1.55, -0.35, 0.3, 0.44], [0.54, 1.5, -0.24, 0.24, 0.42]] },
  { tall: 1.2, lean: 0.52, thick: 0.075, fork: 0.6, clouds: [[0.46, 1.34, 0.02, 0.37, 0.46], [0.77, 1.28, -0.06, 0.24, 0.42], [0.5, 1.27, 0.34, 0.25, 0.44], [0.42, 1.26, -0.31, 0.26, 0.44], [0.13, 1.2, 0.08, 0.24, 0.46]] },
  { tall: 1.72, lean: 0.24, thick: 0.066, fork: 0.7, clouds: [[0.26, 1.86, 0, 0.37, 0.48], [0.58, 1.76, 0.12, 0.26, 0.44], [-0.02, 1.78, -0.1, 0.27, 0.46], [0.24, 1.75, 0.34, 0.25, 0.44], [0.34, 1.74, -0.33, 0.25, 0.44], [0.6, 1.38, -0.12, 0.2, 0.44]] },
];

/** La couronne : des nuages plats et serrés, hérissés de bouquets d'aiguilles, sombres dessous. */
const parasol = (v: number): MeshData => {
  const b = new Builder(2131 + v);
  const r = b.random;
  const lite = far();
  const { clouds } = PARASOLS[v];
  const [low, high] = [Math.min(...clouds.map(([, y, , q, f]) => y - q * f * 0.4)), Math.max(...clouds.map(([, y, , q, f]) => y + q * f))];
  const area = clouds.reduce((s, c) => s + c[3] ** 2, 0);
  clouds.forEach(([x, y, z, q, f]) => {
    // Le dessous est presque plat : on n'y voit que l'ombre et les branches.
    b.use('#77877c', { tint: 1, sway: 0.06, vary: 0.03, snow: 0.7 }).move(x, y, z, () => b.ball(q * 0.9, q * 0.9 * f, q * 0.9, { detail: 1, under: 0.5, rough: 0.05, shape: (d) => (d[1] < -0.1 ? 0.72 : 1) }));
  });
  clouds.forEach(([x, y, z, q, f], j) => {
    const n = Math.round(((lite ? 62 : 150) * q * q) / area);
    for (let k = 0; k < n; k++) {
      const up = 1 - ((k + 0.5) / n) * 1.12;
      const a = k * 2.39996 + j + (r() - 0.5) * 0.4;
      const flat = Math.sqrt(1 - up * up);
      const d: Vec3 = [Math.sin(a) * flat, up, Math.cos(a) * flat];
      const at: Vec3 = [x + d[0] * q * 0.9, y + d[1] * q * f * 0.92, z + d[2] * q * 0.9];
      if (clouds.some(([u, w, t, s, g], i) => i !== j && ((at[0] - u) / s) ** 2 + ((at[1] - w) / (s * g)) ** 2 + ((at[2] - t) / s) ** 2 < 0.72)) continue;
      const h = clamp((at[1] - low) / (high - low), 0, 1);
      const out = unit([d[0] * 0.75 + 0.12, d[1] + 0.55, d[2] * 0.75]);
      const side = unit(cross(Math.abs(out[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], out));
      const back = cross(out, side);
      const long = (0.105 + r() * 0.035) * (lite ? 1.5 : 1);
      const light = 0.6 + 0.4 * h + (r() - 0.5) * 0.16;
      b.use('#ffffff', { tint: 1, sway: 0.07 + 0.07 * h, snow: 0.95 });
      const rays = lite ? 5 : 7;
      const spin = r() * TAU;
      for (let s = 0; s < rays; s++) {
        const t = spin + (s / rays) * TAU;
        const dir = unit(along(along(along([0, 0, 0], side, Math.sin(t)), back, Math.cos(t)), out, 0.4 + (s % 2) * 0.55));
        strap(b, [along(at, dir, -long * 0.1), along(at, dir, long)], [long * (lite ? 0.5 : 0.36), 0], out, tone(b, mix('#9dbab4', '#eef0d0', h), 0.05, light * 0.8), tone(b, mix('#cfe2cf', '#fffde0', h), 0.05, light * 1.06));
      }
    }
  });
  return b.build(0.5);
};

const PINE_BARK = ['#9c6c52', '#6d4838', '#b58062', '#825a48'] as const;
/** Le tronc : nu, rougeâtre, écailleux, couché puis redressé par le vent ; il s'ouvre en éventail sous le parasol. */
const parasolTrunk = (v: number): MeshData => {
  const b = new Builder(2141 + v);
  const r = b.random;
  const { tall, lean, thick, fork, clouds } = PARASOLS[v];
  const at = (f: number): Vec3 => [lean * f ** 1.35 + 0.035 * Math.sin(f * 7 + v), f * tall, 0.05 * Math.sin(f * 4.4 + v * 2)];
  const steps = (far() ? [0.03, 0.4, 1] : [0.02, 0.1, 0.24, 0.42, 0.62, 0.82, 1]).map((f) => f * fork);
  const on = bark(b, [[-0.03, -0.14, 0], ...steps.map(at)], [thick * 2, ...steps.map((f) => thick * (1 + 0.55 * (1 - f) ** 7) * (1 - 0.42 * f))], PINE_BARK, { around: 10, ridge: 0.09, twist: 0.13, finish: { snow: 0.35 } });
  // Les plaques de l'écorce, plus claires, se soulèvent par endroits.
  for (let k = 0; k < (far() ? 0 : 11); k++) {
    const s = on(0.18 + (k / 11) * 0.72, k * 2.4, 1.02);
    facing(b, s, () => b.use(k % 3 ? '#cf9468' : '#6b4030', { vary: 0.08, snow: 0.3 }).size(1, 1, 1.7, () => b.lathe([[0.022, 0], [0.013, 0.007], [0, 0.008]], 5, { smooth: false, rough: 0.12 })));
  }
  const crotch = at(fork);
  clouds.forEach(([x, y, z, q, f], k) => {
    const from = k % 3 === 2 ? at(fork * 0.88) : crotch;
    const end: Vec3 = [x, y - q * f * 0.3, z];
    const elbow: Vec3 = [lerp(from[0], end[0], 0.6), lerp(from[1], end[1], 0.42), lerp(from[2], end[2], 0.6)];
    b.use(PINE_BARK[k % 2 ? 0 : 2], { vary: 0.07, sway: 0.02, snow: 0.5 }).tube([from, elbow, end], [thick * 0.62, thick * 0.42, thick * 0.2], 5);
    if (far()) return;
    for (const s of [-1, 1]) {
      const a = Math.atan2(x - from[0], z - from[2]) + s * (0.7 + r() * 0.4);
      b.tube([elbow, along([elbow[0], lerp(elbow[1], end[1], 0.95), elbow[2]], polar(a, 1), q * 0.62)], [thick * 0.26, thick * 0.1], 4);
    }
  });
  // Un chicot, là où le vent a eu une branche ; des racines qui s'agrippent du côté du large.
  const stub = on(0.62, 4.2, 0.9);
  b.use('#9a8573', { vary: 0.05, snow: 0.6 }).tube([stub.p, along(stub.p, unit(along(stub.n, [0, 1, 0], 0.4)), 0.13)], [0.022, 0.009], 4);
  for (let k = 0; k < 6; k++) {
    const a = -TAU / 4 + (k - 2.5) * 0.85 + (r() - 0.5) * 0.3;
    const long = 0.24 + r() * 0.12;
    b.use(PINE_BARK[k % 3], { vary: 0.06, snow: 0.4 }).tube([polar(a, thick * 0.7, 0.1), polar(a, thick * 1.9, 0.04), polar(a + 0.25, long, -0.05)], [thick * 0.62, thick * 0.42, thick * 0.14], 5);
  }
  return b.build(0.5);
};

/** Le pin parasol vu de très loin : une tige couchée et trois nuages plats. */
const speckParasol = (): MeshData => {
  const b = new Builder(2151);
  b.use('#96604a').tube([[0, -0.05, 0], [0.08, 0.75, 0], [0.28, 1.45, 0]], [0.09, 0.06, 0.05], 3);
  b.use('#b3c4b0', { tint: 1, vary: 0.06, sway: 0.03 });
  for (const [x, y, z, q, n] of [[0.24, 1.52, 0.06, 0.5, 6], [0.56, 1.46, 0.02, 0.32, 5], [0.12, 1.46, -0.26, 0.34, 5]]) b.move(x, y, z, () => b.lathe([[q * 0.8, -0.05], [q, 0.05], [0, 0.23]], n, { smooth: false, rough: 0.1 }));
  return b.build(0.45);
};

// ------------------------------------------------------------ la côte

/** Des oyats : une touffe pâle que le vent couche, et ses épis de paille. */
const dunegrass = (v: number): MeshData => {
  const b = new Builder(2161 + v);
  const r = b.random;
  const lite = far();
  b.use('#ffffff', SOFT);
  const roots: readonly Vec3[] = v ? [[-0.09, -0.05, 0.02], [0.05, -0.05, -0.06], [0.08, -0.05, 0.09], [-0.03, -0.05, 0.12]] : [[0, -0.05, 0], [0.07, -0.05, 0.05], [-0.06, -0.05, 0.05]];
  for (let k = 0; k < (v ? 44 : 40); k++) {
    // Presque tous les brins finissent du côté où va le vent.
    const a = k * 2.4 + r() * 0.6;
    const lee = TAU / 4 + (r() - 0.5) * 1.2;
    const foot = along(roots[k % roots.length], polar(a, 1), 0.02 + r() * 0.045);
    const [high, bow] = [(v ? 0.26 : 0.34) + r() * 0.15, 0.2 + r() * 0.6];
    const [low, tip] = [tone(b, ['#5f7f4c', '#7a8f54', '#54784e'][k % 3]), tone(b, ['#b9c78a', '#d3cf94', '#a3bd88', '#c6cf9a'][k % 4])];
    const wide = 0.013 + r() * 0.007;
    if (lite && k % 2) continue;
    const to = along(polar(a, 0.7), polar(lee, 1), 0.42);
    grass(b, foot, Math.atan2(to[0], to[2]), high, bow, wide * (lite ? 1.5 : 1), low, tip);
  }
  for (const [k, a, high, bow] of v ? [[0, 1.2, 0.42, 0.2], [2, 1.9, 0.38, 0.26], [3, 1.0, 0.34, 0.24]] : [[0, 1.5, 0.52, 0.18], [1, 1.1, 0.46, 0.24], [2, 2.1, 0.44, 0.22], [0, 0.7, 0.4, 0.26]]) {
    const foot = roots[k];
    const at = (f: number): Vec3 => along([foot[0], foot[1] + high * f, foot[2]], polar(a, 1), high * bow * f * f);
    b.use('#b9b076', SOFT).tube([at(0), at(0.6), at(0.8)], [0.0055, 0.0045, 0.004], 3);
    facing(b, { p: at(0.76), n: unit(sub(at(1), at(0.76))) }, () => b.use('#e8d08e', { ...SOFT, vary: 0.06, snow: 0.6 }).lathe([[0, 0], [0.013, 0.022], [0.012, 0.075], [0, 0.125]], 5, { smooth: false }));
  }
  return windy(b.build(0.35), 0.45, 0.34);
};

/** Un panicaut : du bleu partout, une collerette d'épines d'argent sous chaque tête. */
const seaholly = (): MeshData => {
  const b = new Builder(2171);
  const r = b.random;
  const lite = far();
  // Les feuilles, dentées comme du houx, blanchies par les nervures.
  for (let k = 0; k < 10; k++) {
    const a = k * 2.4 + r() * 0.4;
    const low = k < 6;
    const at = polar(a, low ? 0.02 : 0.03, low ? 0.02 : 0.1);
    const long = (low ? 0.17 : 0.12) * (0.85 + r() * 0.3);
    const rise = low ? 0.3 : 0.65;
    const d = unit(polar(a, 1, rise));
    const s: Vec3 = [Math.cos(a), 0, -Math.sin(a)];
    const n = unit(polar(a, -rise, 1));
    const [c, vein, tip] = [tone(b, ['#4c8590', '#5c988f', '#3f7892'][k % 3], 0.06), tone(b, '#b4d8cc', 0.03), tone(b, '#8fbcc8', 0.04)];
    b.use('#ffffff', { ...SOFT, snow: 0.7 });
    const put = (f: number, w: number): Vec3 => along(along([at[0] + d[0] * long * f, at[1] + d[1] * long * f - 0.05 * f * f, at[2] + d[2] * long * f], s, w * long), n, Math.abs(w) * long * 0.22);
    const rim = lite ? [[0.1, 0.1], [0.6, 0.36], [1, 0]] : [[0.12, 0.1], [0.38, 0.4], [0.5, 0.18], [0.74, 0.34], [0.82, 0.12], [1.06, 0]];
    for (const w of [-1, 1]) {
      const dots: Dot[] = [{ p: at, n, c: vein }, ...rim.map(([f, q], i) => ({ p: put(f, q * w), n, c: i % 2 ? tip : c })), { p: put(0.5, 0), n, c: vein }];
      const last = dots.length - 1;
      skin(b, dots, Array.from({ length: rim.length }, (_, i) => (w > 0 ? [last, i + 1, i] : [last, i, i + 1])), false);
    }
  }
  // Les tiges fourchues, puis les têtes.
  const heads: ReadonlyArray<readonly [number, number, number, number]> = [[0.01, 0.32, 0.01, 1.15], [0.11, 0.26, 0.05, 1], [-0.1, 0.27, 0.04, 1], [0.04, 0.24, -0.11, 0.95], [-0.05, 0.21, 0.13, 0.85], [-0.12, 0.19, -0.08, 0.8]];
  b.use('#7da3b4', { ...SOFT, snow: 0.2 }).tube([[0, -0.03, 0], [0.005, 0.13, 0.005]], [0.012, 0.009], 4);
  heads.forEach(([x, y, z, s], k) => {
    b.use('#6f9cc0', { ...SOFT, snow: 0.2 }).tube([[0.005, 0.12, 0.005], [x * 0.75, lerp(0.12, y, 0.6), z * 0.75], [x, y, z]], [0.008, 0.007, 0.006], 3);
    facing(b, { p: [x, y, z], n: unit([x * 2.2, 1, z * 2.2]) }, () => {
      const n = lite ? 5 : 8;
      b.use('#ffffff', { ...SOFT, snow: 0.4 });
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU + k;
        const long = (i % 2 ? 0.066 : 0.086) * s;
        strap(b, [polar(t, 0.008), polar(t, long * 0.5, 0.012 * s), polar(t, long, 0.034 * s)], [0.014 * s, 0.026 * s * (lite ? 1.5 : 1), 0], unit(polar(t, -0.3, 1)), tone(b, '#4f7fd0', 0.06), tone(b, '#c3dcf2', 0.04));
      }
      b.use('#4a55c8', { ...SOFT, vary: 0.06, snow: 0.5 }).lathe([[0.02 * s, 0], [0.029 * s, 0.018 * s], [0.024 * s, 0.044 * s], [0, 0.06 * s]], lite ? 5 : 7, { smooth: false });
      // Des étamines pâles hérissent la tête.
      b.use('#ffffff', { ...SOFT, snow: 0.4 });
      for (let i = 0; i < (lite ? 0 : 4); i++) {
        const [t, h] = [i * 2.4, 0.02 + (i / 4) * 0.032];
        const q = 0.027 * (1 - i / 8) * s;
        strap(b, [polar(t, q * 0.8, h * s), polar(t, q * 1.45, (h + 0.014) * s)], [0.013 * s, 0], unit(polar(t, 0.8, 1)), tone(b, '#7f8cf0', 0.05), tone(b, '#cfd6ff', 0.04));
      }
    });
  });
  return windy(b.build(0.4), 0.34, 0.12);
};

/** Une armérie : un coussin vert serré, et une nuée de pompons roses au-dessus. */
const seapink = (): MeshData => {
  const b = new Builder(2181);
  const r = b.random;
  const lite = far();
  for (const [x, z, s] of [[0, 0, 0.14], [0.115, 0.05, 0.095], [-0.1, 0.08, 0.1]] as const) {
    b.use('#5b9045', { vary: 0.08, snow: 0.9 }).move(x, -0.01, z, () => b.ball(s, s * 0.6, s, { detail: s > 0.1 && !lite ? 1 : 0, rough: 0.06, under: 0.6 }));
    b.use('#ffffff', { ...SOFT, snow: 0.8 });
    const n = Math.round((lite ? 900 : 1650) * s * s);
    for (let k = 0; k < n; k++) {
      const up = 1 - ((k + 0.5) / n) * 0.86;
      const a = k * 2.4 + x * 30;
      const flat = Math.sqrt(1 - up * up);
      const d: Vec3 = [Math.sin(a) * flat, up, Math.cos(a) * flat];
      const p: Vec3 = [x + d[0] * s * 0.92, -0.01 + d[1] * s * 0.55, z + d[2] * s * 0.92];
      const out = unit([d[0] + (r() - 0.5) * 0.9, d[1] + 0.3 + r() * 0.3, d[2] + (r() - 0.5) * 0.9]);
      strap(b, [p, along(p, out, 0.046 + r() * 0.026)], [lite ? 0.038 : 0.028, 0], unit([d[0], d[1] + 0.4, d[2]]), tone(b, '#4c8a40', 0.08), tone(b, k % 4 ? '#96c45c' : '#c2d680', 0.06));
    }
  }
  for (let k = 0; k < 10; k++) {
    const a = k * 2.4 + 0.6;
    const f = Math.sqrt((k + 0.4) / 10) * 0.17;
    const top = polar(a, f * 1.08, 0.215 - f * 0.45 + r() * 0.04);
    const s = 0.85 + r() * 0.35;
    const heart: Vec3 = [top[0], top[1] + 0.012 * s, top[2]];
    b.use('#8f9f58', SOFT).tube([polar(a, f * 0.75, 0.05), top], [0.005, 0.004], 3);
    const pink = ['#ee6cab', '#ff90c2', '#e4589c'][k % 3];
    b.use(pink, { ...SOFT, vary: 0.05, snow: 0.3 }).move(...heart, () => b.ball(0.031 * s, 0.024 * s, 0.031 * s, { detail: 0, under: 0.72 }));
    // Des fleurons plus pâles, couchés sur la boule.
    b.use('#ffffff', { ...SOFT, snow: 0.3 });
    for (let i = 0; i < (lite ? 0 : 6); i++) {
      const [t, rise] = [i * 2.4 + k, i < 2 ? 2 : 0.4];
      const d = unit(polar(t, 1, rise));
      const c = tone(b, mix(pink, '#ffe3f0', 0.55), 0.04);
      const q = along(heart, [d[0], d[1] * 0.78, d[2]], 0.033 * s);
      const u: Vec3 = [Math.cos(t), 0, -Math.sin(t)];
      const w = cross(d, u);
      skin(b, [along(q, u, -0.013 * s), along(q, w, -0.012 * s), along(q, u, 0.013 * s), along(q, w, 0.012 * s)].map((p): Dot => ({ p, n: d, c })), [[0, 3, 2, 1]], true);
    }
  }
  return windy(b.build(0.45), 0.23, 0.16);
};

const DRIFT = ['#b9ac98', '#857867', '#cabfab', '#9c8f7c', '#b1a592', '#776b5c'] as const;
/** Du bois flotté : un fût tordu que la mer a blanchi, ou un enchevêtrement de branches. */
const driftwood = (v: number): MeshData => {
  const b = new Builder(2191 + v);
  const r = b.random;
  const top = TAU / 4;
  const limb = (path: readonly Vec3[], radii: readonly number[], around = 6): Rind => {
    const line = flow(path, radii, (path.length - 1) * (far() ? 1 : around > 6 ? 3 : 2));
    return bark(b, line.path, line.radii, DRIFT, { around, ridge: 0.06, twist: 0.09, finish: { snow: 0.9 } });
  };
  /** Un bout usé par les vagues : rond, plus pâle, avec ses cernes. */
  const worn = (on: Rind, end: 0 | 1, s: number): void => {
    const middle = (f: number): Vec3 => blend(on(f, 0).p, on(f, Math.PI).p, 0.5);
    const mid = middle(end);
    facing(b, { p: mid, n: unit(sub(mid, middle(end ? 0.9 : 0.1))) }, () => {
      for (const [hue, line] of [['#f2e6cd', [[0.94, -0.06], [0.6, 0.2]]], ['#d2b48c', [[0.6, 0.2], [0.24, 0.26]]], ['#a9835c', [[0.24, 0.26], [0, 0.27]]]] as const) {
        b.use(hue, { snow: 0.7, vary: 0.03 }).lathe(line.map(([q, y]) => [q * s, y * s] as const), 7, { smooth: false });
      }
    });
  };
  if (v === 0) {
    const on = limb([[-0.46, 0.09, 0.02], [-0.3, 0.075, 0.03], [-0.08, 0.06, -0.02], [0.14, 0.085, -0.03], [0.36, 0.15, 0.04], [0.55, 0.27, 0.07]], [0.095, 0.082, 0.07, 0.062, 0.044, 0.014], 10);
    // La souche : des racines lisses, en griffe.
    for (let k = 0; k < 8; k++) {
      const s = on(0.02, (k / 8) * TAU + 0.2, 0.75);
      const out = unit([-0.6 - r() * 0.5, s.n[1] + 0.12, s.n[2]]);
      const mid = along(s.p, out, 0.1 + r() * 0.04);
      const tip = along(mid, unit([-0.2 + (r() - 0.5), out[1] + r() * 0.6, out[2] * 1.4]), 0.09 + r() * 0.08);
      limb([s.p, mid, [tip[0], Math.max(tip[1], -0.01), tip[2]]], [0.036, 0.024, 0.004], 5);
    }
    limb([on(0.5, top + 0.6, 0.5).p, [0.12, 0.17, -0.15], [0.2, 0.3, -0.23], [0.32, 0.36, -0.25]], [0.04, 0.03, 0.02, 0.004], 5);
    limb([on(0.66, top - 0.8, 0.5).p, [0.29, 0.14, 0.16], [0.33, 0.16, 0.28]], [0.028, 0.019, 0.004], 5);
    limb([on(0.3, top, 0.4).p, [-0.2, 0.19, 0.02], [-0.17, 0.24, 0.0]], [0.028, 0.022, 0.012], 5);
    facing(b, on(0.3, top - 0.85, 1), () => b.use('#8a7660', { snow: 0.4 }).size(1, 1, 1.6, () => b.lathe([[0.024, 0.001], [0.012, 0.004], [0, -0.002]], 6)));
  } else {
    const a = limb([[-0.4, 0.045, -0.12], [-0.14, 0.055, -0.03], [0.14, 0.05, 0.05], [0.4, 0.075, 0.16]], [0.052, 0.056, 0.046, 0.034], 9);
    const c = limb([[-0.27, 0.03, 0.24], [-0.08, 0.1, 0.1], [0.08, 0.145, -0.04], [0.27, 0.18, -0.2]], [0.04, 0.038, 0.034, 0.026], 7);
    const d = limb([[0.02, 0.02, -0.27], [0.06, 0.045, -0.12], [0.2, 0.12, 0.1], [0.24, 0.2, 0.26]], [0.026, 0.026, 0.02, 0.006], 5);
    for (const [on, end, s] of [[a, 0, 0.052], [a, 1, 0.034], [c, 0, 0.04], [c, 1, 0.026], [d, 0, 0.026]] as const) worn(on, end, s);
    limb([c(0.62, top, 0.4).p, [0.1, 0.25, -0.02], [0.17, 0.33, 0.03]], [0.022, 0.015, 0.003], 5);
    limb([a(0.2, top + 0.5, 0.4).p, [-0.33, 0.14, -0.21], [-0.41, 0.17, -0.29]], [0.022, 0.014, 0.003], 5);
    limb([[-0.36, 0.015, 0.05], [-0.22, 0.02, 0.09], [-0.1, 0.015, 0.21]], [0.012, 0.014, 0.004], 4);
  }
  // Un bout d'algue accroché, trois galets, du sable au pied.
  b.use('#ffffff', { snow: 0.6 });
  for (let k = 0; k < 5; k++) {
    const p: Vec3 = v ? [0.04 + k * 0.022, 0.155, -k * 0.012] : [0.1 + k * 0.02, 0.14 + k * 0.004, 0];
    const t = k % 2 ? 0.3 : 2.6;
    strap(b, [p, along(p, polar(t, 1, -0.3), 0.08), along(p, polar(t + 0.3, 1, -1.1), 0.12 + r() * 0.04)], [0.022, 0.03, 0.006], unit(polar(t, 0.6, 1)), tone(b, '#6b5a24', 0.08), tone(b, k % 2 ? '#7f9a3a' : '#94762c', 0.08));
  }
  for (const [x, z, s] of v ? [[0.3, 0.02, 0.026], [-0.18, -0.2, 0.03], [-0.05, 0.29, 0.02]] : [[0.02, 0.15, 0.03], [-0.1, -0.16, 0.024], [0.42, -0.08, 0.02]]) b.use(s > 0.025 ? '#a9a7a2' : '#cdb9a6', { vary: 0.08 }).move(x, s * 0.3, z, () => b.ball(s, s * 0.6, s * 0.8, { detail: 0 }));
  return wash(b.build(0.6), ([, y], c) => blend(c, rgb('#d9bf8c'), 0.5 * (1 - smoothstep(-0.02, 0.045, y))));
};

/** La laisse de mer : ce que la marée range en cordon, varech, laitue de mer, une moule, un bouchon de liège, une plume. */
const seaweed = (): MeshData => {
  const b = new Builder(2201);
  const r = b.random;
  const lite = far();
  const up: Vec3 = [0, 1, 0];
  b.use('#ffffff', { snow: 0.5 });
  /** Le cordon serpente. */
  const line = (u: number): Vec3 => [u * 0.48, 0, 0.07 * Math.sin(u * 3.2 + 0.6) + 0.03 * Math.sin(u * 7)];
  const hues: ReadonlyArray<readonly [string, string]> = [['#4b3a1c', '#8a6a26'], ['#5a4620', '#a8842f'], ['#3f3a1e', '#6f7a2c'], ['#6a2f2c', '#b0564a']];
  for (let k = 0; k < 42; k++) {
    const u = ((k + r()) / 42) * 2 - 1;
    const p = along(line(u), [0, 0, 1], (r() - 0.5) * 0.09);
    const a = r() * TAU;
    const long = (0.1 + r() * 0.1) * (1.15 - Math.abs(u) * 0.4);
    const [low, tip] = hues[k % 7 === 3 ? 3 : k % 3];
    const [c0, c1] = [tone(b, low, 0.1), tone(b, tip, 0.1)];
    const [bend, high, wide] = [(r() - 0.5) * 2, 0.014 + r() * 0.026, 0.021 + r() * 0.012];
    if (lite && k % 2) continue;
    const mid = along([p[0], high, p[2]], polar(a, 1), long * 0.5);
    const end = along([mid[0], 0.008 + (k % 3) * 0.003, mid[2]], polar(a + bend, 1), long * 0.55);
    strap(b, [[p[0], 0.008, p[2]], mid, along(blend(mid, end, 0.6), up, 0.006), end], [0.012, wide, wide * 0.8, 0.003], up, c0, c1, false);
    // Les flotteurs du varech, deux par deux.
    if (k % 5 || lite) continue;
    for (const s of [-1, 1]) b.use(tip, { vary: 0.08, snow: 0.4 }).move(mid[0] + Math.cos(a) * 0.013 * s, mid[1] + 0.004, mid[2] - Math.sin(a) * 0.013 * s, () => b.ball(0.0075, 0.007, 0.01, { detail: 0 }));
    b.use('#ffffff', { snow: 0.5 });
  }
  // La laitue de mer : des feuilles froissées, d'un vert presque transparent.
  for (const [u, off, s, a] of [[-0.62, 0.05, 0.062, 0.5], [0.12, -0.055, 0.07, 2.2], [0.68, 0.045, 0.055, 4]]) {
    const o = line(u);
    const n = lite ? 5 : 9;
    const heart: Dot = { p: [o[0], 0.03, o[2] + off], n: up, c: tone(b, '#4f9e34', 0.05) };
    const rim = Array.from({ length: n }, (_, i): Dot => {
      const t = a + (i / n) * TAU;
      return { p: [o[0] + Math.sin(t) * s * (0.8 + r() * 0.5), i % 2 ? 0.034 : 0.01, o[2] + off + Math.cos(t) * s * (0.7 + r() * 0.5)], n: unit(polar(t, i % 2 ? 0.5 : -0.2, 1)), c: tone(b, i % 2 ? '#93bf4e' : '#66a03c', 0.05) };
    });
    skin(b, [heart, ...rim], Array.from({ length: n }, (_, i) => [0, i + 1, ((i + 1) % n) + 1]), false);
  }
  const mussel = line(0.38);
  for (const s of [-1, 1]) b.use(s > 0 ? '#2c3658' : '#b9bfe0', { vary: 0.05, snow: 0.4 }).move(mussel[0] + 0.02 * s, 0.022, mussel[2] + 0.07, () => b.turn(0.4 * s, () => b.ball(0.018, 0.009, 0.034, { detail: 0 })));
  const cork = line(-0.28);
  b.use('#c99a62', { vary: 0.05, snow: 0.6 }).move(cork[0], 0.022, cork[2] - 0.075, () => b.turn(0.7, () => b.pitch(Math.PI / 2, () => b.lathe([[0, -0.026], [0.018, -0.026], [0.018, 0.026], [0, 0.026]], 7, { smooth: false }))));
  const [x, , z] = line(0.86);
  b.use('#ffffff', { snow: 0.5 });
  strap(b, [[x, 0.012, z - 0.03], [x + 0.04, 0.02, z - 0.055], [x + 0.085, 0.024, z - 0.06], [x + 0.13, 0.016, z - 0.05]], [0.004, 0.024, 0.022, 0], up, tone(b, '#ffffff', 0.01), tone(b, '#8f979c', 0.03), false);
  return b.build(0.45);
};

/** Un tamaris : quelques bois rougeâtres, et des plumes arquées, vertes au pied, roses jusqu'au bout. */
const tamarisk = (): MeshData => {
  const b = new Builder(2211);
  const r = b.random;
  const lite = far();
  for (const [x, z, h] of [[0.13, 0.03, 0.3], [-0.09, 0.08, 0.27], [0.02, -0.12, 0.28], [0.05, 0.02, 0.4]]) {
    b.use('#7d4a3a', { vary: 0.1, sway: 1, snow: 0.6 }).tube([[x * 0.15, -0.05, z * 0.15], [x * 0.7, h * 0.5, z * 0.7], [x * 1.3, h, z * 1.3]], [0.024, 0.017, 0.008], 5);
  }
  for (const [x, y, z, q, hue] of [[0.04, 0.24, 0.02, 0.13, '#69855a'], [0.07, 0.36, 0.02, 0.12, '#b9708f']] as const) {
    b.use(hue, { sway: 1, vary: 0.04, snow: 0.8 }).move(x, y, z, () => b.ball(q, q * 0.8, q, { detail: 0, rough: 0.12, under: 0.6 }));
  }
  b.use('#ffffff', { sway: 1, snow: 0.85 });
  const n = lite ? 14 : 26;
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + r() * 0.4;
    const f = Math.sqrt((k + 0.3) / n);
    const [high, out] = [0.6 - f * 0.26 + r() * 0.05, 0.06 + f * 0.31];
    // La plume part du cœur, s'arque, et le vent la tire vers +x.
    const at = (t: number): Vec3 => along(polar(a, out * (0.3 + 0.7 * t), high * (0.42 + 1.16 * t - 0.62 * t * t)), [1, 0, 0.2], 0.11 * t * t);
    const m = lite ? 9 : 20;
    for (let i = 0; i < m; i++) {
      const t = i / (m - 1);
      const [p, d] = [at(t), unit(sub(at(t + 0.05), at(t - 0.05)))];
      const side = unit(cross([0, 1, 0], d));
      // Une barbe à gauche, une à droite, une dessus.
      const way = [side, along([0, 0, 0], side, -1), cross(d, side)][i % 3];
      const barb = unit(along(along(d, way, i === m - 1 ? 0 : 1.1), [0, 1, 0], -0.12 - r() * 0.2));
      const long = (0.115 - 0.05 * t) * (0.8 + r() * 0.4) * (lite ? 1.35 : 1);
      const light = 0.72 + 0.3 * clamp(p[1] / 0.56, 0, 1) + (r() - 0.5) * 0.12;
      const pink = t > 0.16 + r() * 0.2;
      const [low, tip] = pink ? [tone(b, '#d873a0', 0.06, light), tone(b, ['#ffc4dc', '#ffafd1', '#ffd9e8'][k % 3], 0.04, light)] : [tone(b, '#5d8058', 0.06, light), tone(b, '#a9c78a', 0.05, light)];
      strap(b, [p, along(p, barb, long)], [lite ? 0.062 : 0.036, 0], unit(along(polar(a, 0.5, 1), way, 0.4)), low, tip);
    }
  }
  return windy(b.build(0.45), 0.6, 0.22);
};

// --------------------------------------------------- ce que la mer laisse

/** Une étoile de mer : cinq bras ronds, un peu tordus, piqués de grains clairs. */
function starfish(b: Builder, x: number, z: number, r: number, spin: number, hue: string): void {
  const [ridge, side, grain] = [tone(b, mix(hue, '#ffd2a0', 0.35), 0.03), tone(b, hue, 0.03), tone(b, '#ffe6c4', 0.02)];
  const up: Vec3 = [0, 1, 0];
  const at = (a: number, f: number, y: number): Vec3 => [x + Math.sin(a) * r * f, y, z + Math.cos(a) * r * f];
  b.use('#ffffff', { snow: 0.4 });
  for (let k = 0; k < 5; k++) {
    const a = spin + (k / 5) * TAU;
    const bend = 0.16 * Math.sin(k * 2.3 + 1);
    for (const s of [-1, 1]) {
      const n = unit(polar(a + 1.3 * s, 1, 0.9));
      const dots: Dot[] = [
        { p: [x, r * 0.34, z], n: up, c: ridge },
        { p: at(a + s * (TAU / 10), 0.4, 0), n, c: side },
        { p: at(a + s * 0.3 + bend * 0.5, 0.66, 0), n, c: side },
        { p: at(a + bend * 0.3, 0.52, r * 0.25), n: up, c: ridge },
        { p: at(a + s * 0.09 + bend, 1.02, 0), n, c: side },
        { p: at(a + bend, 1, r * 0.06), n: up, c: ridge },
      ];
      skin(b, dots, s < 0 ? [[0, 1, 2, 3], [3, 2, 4, 5]] : [[0, 3, 2, 1], [3, 5, 4, 2]], false);
    }
    if (far()) continue;
    for (const [f, h] of [[0.3, 0.33], [0.54, 0.26], [0.78, 0.17]]) {
      const [p, s] = [at(a + bend * f, f, r * h + 0.0016), r * 0.055];
      skin(b, [[-s, 0], [0, s], [s, 0], [0, -s]].map(([u, w]): Dot => ({ p: [p[0] + u, p[1], p[2] + w], n: up, c: grain })), [[0, 1, 2, 3]], false);
    }
  }
}

/** Une coque : un éventail bombé, une côte claire, un sillon sombre. */
function cockle(b: Builder, x: number, z: number, r: number, spin: number, hue: string, band: string): void {
  const n = far() ? 8 : 18;
  const rows = far() ? [0.55, 1] : [0.38, 0.74, 1];
  b.use('#ffffff', { snow: 0.4 });
  const heel: Vec3 = [x - Math.sin(spin) * r * 0.62, r * 0.3, z - Math.cos(spin) * r * 0.62];
  const put = (i: number, f: number): Dot => {
    const t = (i / n - 0.5) * 2.5;
    const crest = i % 2;
    const p = along(heel, polar(spin + t, 1), r * f * (1.62 - 0.42 * Math.abs(t) ** 1.6) * (f > 0.95 && crest ? 1.05 : 1));
    const y = r * (0.3 + 0.42 * Math.sin(Math.min(1, f * 1.02) * Math.PI) * (1 - 0.3 * Math.abs(t)) - 0.3 * f + crest * 0.05);
    return { p: [p[0], Math.max(0.001, y), p[2]], n: unit(polar(spin + t, 1.1 * f - 0.2, 1)), c: tone(b, f > 0.6 && f < 0.9 ? band : hue, 0.03, crest ? 1.08 : 0.86) };
  };
  const dots: Dot[] = [{ p: heel, n: unit(polar(spin, -0.8, 1)), c: tone(b, band, 0.03) }];
  for (const f of rows) for (let i = 0; i <= n; i++) dots.push(put(i, f));
  const id = (row: number, i: number): number => row * (n + 1) + i + 1;
  const faces: number[][] = [];
  for (let i = 0; i < n; i++) {
    faces.push([0, id(0, i), id(0, i + 1)]);
    for (let k = 1; k < rows.length; k++) faces.push([id(k - 1, i), id(k, i), id(k, i + 1), id(k - 1, i + 1)]);
  }
  skin(b, dots, faces, false);
}

/** Un bigorneau : une spirale qui s'enroule en s'amincissant, et sa bouche sombre. */
function winkle(b: Builder, x: number, z: number, s: number, spin: number, hue: string): void {
  b.move(x, s * 0.62, z, () => b.turn(spin, () => b.pitch(1.05, () => {
    const n = far() ? 7 : 14;
    const path = Array.from({ length: n + 1 }, (_, k): Vec3 => polar((k / n) * 2.3 * TAU, s * 0.56 * (1 - k / n) ** 0.9, s * (1.75 * (k / n) ** 0.8 - 0.25)));
    b.use(hue, { vary: 0.04, snow: 0.4 }).tube(path, path.map((_, k) => s * (0.62 * (1 - k / n) + 0.05)), 6);
    b.use('#3d2c2a', { snow: 0.1 }).move(...path[0], () => b.pitch(0.2, () => b.roll(1.45, () => b.lathe([[s * 0.5, 0.012 * s], [0, 0.08 * s]], 7))));
  })));
}

const shells = (): MeshData => {
  const b = new Builder(2221);
  starfish(b, -0.055, -0.035, 0.072, 0.4, '#e8613c');
  cockle(b, 0.062, 0.05, 0.037, 0.9, '#fbe9d2', '#e2a283');
  cockle(b, -0.035, 0.09, 0.022, 3.9, '#f6c9c0', '#d98a96');
  winkle(b, 0.055, -0.055, 0.026, 2.4, '#8a6f5c');
  winkle(b, 0.1, -0.015, 0.016, 5.2, '#c9964a');
  for (const [x, z, s, hue] of [[0.008, 0.028, 0.017, '#b9b3a8'], [-0.105, 0.05, 0.02, '#8f949a'], [0.0, -0.115, 0.015, '#d8c4ae']] as const) b.use(hue, { vary: 0.06, snow: 0.6 }).move(x, s * 0.35, z, () => b.turn(s * 90, () => b.ball(s * 1.2, s * 0.65, s * 0.9, { detail: 0 })));
  return b.build(0.25);
};

// ------------------------------------------------------ rochers de mer

/** Un bloc : son milieu, son rayon, sa hauteur. */
type Block = readonly [x: number, z: number, r: number, h: number];
const REEFS: ReadonlyArray<readonly Block[]> = [
  [[0, 0, 0.4, 0.62], [0.36, 0.14, 0.24, 0.29], [-0.27, 0.24, 0.22, 0.2]],
  [[0.03, 0, 0.46, 0.33], [-0.3, -0.1, 0.24, 0.36], [0.36, 0.22, 0.18, 0.18]],
];

/** Dresse un bloc en bancs, chacun rentré d'un cran ; rend les points de sa paroi, à cet angle et à cette hauteur. */
function ledges(b: Builder, [x, z, rad, h]: Block, spin: number): (a: number, y: number) => Spot {
  const r = b.random;
  const sides = far() ? 7 : 11;
  const [p, q, s] = [r() * 6, r() * 6, r() * 6];
  const round = (a: number): number => 1 + 0.11 * Math.sin(a * 2 + p) + 0.08 * Math.sin(a * 3 + q) + 0.05 * Math.sin(a * 5 + s);
  const rows: ReadonlyArray<readonly [number, number]> = [[-1, 1.18], [-0.1, 1.06], [0.075, 1], [Math.max(0.13, h * 0.38), 0.95], [Math.max(0.145, h * 0.43), 0.85], [h * 0.7, 0.79], [h * 0.75, 0.66], [h * 0.97, 0.52]];
  const tilt = [(r() - 0.5) * 0.3, (r() - 0.5) * 0.3];
  const rings = rows.map(([y, k], row) => Array.from({ length: sides }, (_, i): Vec3 => {
    const a = ((i + (r() - 0.5) * 0.45) / sides) * TAU + spin;
    const w = rad * k * round(a) * (1 + (r() - 0.5) * 0.09);
    const [u, t] = [Math.sin(a) * w, Math.cos(a) * w * 0.92];
    return [x + u, y + (row > 2 ? (u * tilt[0] + t * tilt[1]) * (y / h) + (r() - 0.5) * 0.045 * (h + 0.2) : 0), z + t];
  }));
  b.use('#ffffff', { snow: 1 });
  // Mouillée en bas, claire au-dessus ; le lichen jaune prend quelques facettes, vers le ciel et loin des vagues.
  const stone = (row: number, face: readonly Vec3[]): Vec3 => {
    if (row < 3) return tone(b, row < 2 ? '#3f5238' : '#5b574c', 0.1);
    const [u, y, w] = blend(blend(face[0], face[1], 0.5), face[2], 1 / 3);
    const patch = Math.sin(u * 9 + spin * 2) * Math.sin(w * 11 + 1) + 0.45 * Math.sin(y * 17 + u * 6);
    const c = tone(b, row % 2 ? '#a19d9e' : '#8d898c', 0.08);
    return patch > 0.55 && y > 0.17 ? blend(c, tone(b, '#d2a23c', 0.06), patch > 0.85 ? 0.5 : 0.28) : c;
  };
  for (let row = 1; row < rings.length; row++) {
    for (let i = 0; i < sides; i++) {
      const m = (i + 1) % sides;
      const [k, l, e, f] = [rings[row - 1][i], rings[row - 1][m], rings[row][m], rings[row][i]];
      for (const face of (row + i) % 2 ? [[k, l, e], [k, e, f]] : [[k, l, f], [l, e, f]]) b.face(face, 1, stone(row, face));
    }
  }
  const lid = rings[rings.length - 1];
  const peak = lid.reduce<Vec3>((sum, pt) => along(sum, pt, 1 / sides), [0, 0.018, 0]);
  lid.forEach((pt, i) => b.face([peak, pt, lid[(i + 1) % sides]], 1, stone(9, [peak, pt, lid[(i + 1) % sides]])));
  // Entre les deux arêtes voisines : on reste sur la pierre malgré ses bosses.
  const hit = (ring: readonly Vec3[], a: number): Vec3 => {
    const order = ring.map((pt) => [(Math.atan2(pt[0] - x, pt[2] - z) - a + TAU * 4) % TAU, pt] as const).sort((c, d) => c[0] - d[0]);
    const [[near, next], [round1, prior]] = [order[0], order[order.length - 1]];
    return blend(next, prior, near / Math.max(1e-6, near + TAU - round1));
  };
  return (a, y) => {
    const row = Math.max(1, rows.findIndex(([top]) => top >= y));
    const g = clamp((y - rows[row - 1][0]) / (rows[row][0] - rows[row - 1][0]), 0, 1);
    return { p: blend(hit(rings[row - 1], a), hit(rings[row], a), g), n: unit(polar(a, 1, 0.12)) };
  };
}

/** Des rochers dans la mer. La ligne d'eau est à y = 0 : le varech et les moules juste au-dessus, puis les bernacles, puis le lichen. */
const seaRock = (v: number): MeshData => {
  const b = new Builder(2231 + v);
  const r = b.random;
  const lite = far();
  const blocks = REEFS[v];
  const walls = blocks.map((block, j) => ledges(b, block, j));
  /** Pose quelque chose tout autour de chaque bloc, là où aucun autre ne le cache. */
  const around = (n: number, y: (k: number) => number, draw: (s: Spot, a: number, k: number) => void): void => blocks.forEach(([, , rad], j) => {
    const m = Math.round((n * rad) / 0.4);
    for (let k = 0; k < m; k++) {
      const a = ((k + r() * 0.8) / m) * TAU;
      const s = walls[j](a, y(k));
      if (!blocks.some(([x, z, q], i) => i !== j && Math.hypot(s.p[0] - x, s.p[2] - z) < q * 0.97)) draw(s, a, k);
    }
  });
  // Les moules, par grappes, la pointe vers le haut.
  around(lite ? 14 : 40, (k) => 0.04 + (k % 3) * 0.026 + r() * 0.014, (s, a, k) => {
    if (Math.sin(a * 3 + v * 2) < -0.1) return;
    facing(b, s, () => b.turn((r() - 0.5) * 1.2, () => {
      const [w, l] = [0.018 + r() * 0.007, 0.034 + r() * 0.014];
      const [c, pale] = [tone(b, k % 3 ? '#232c4a' : '#39466e', 0.12), tone(b, '#7f8fb8', 0.08)];
      const dot = (p: Vec3, u: number, t: number, hue = c): Dot => ({ p, n: unit([u, 0.8, t]), c: hue });
      b.use('#ffffff', { snow: 0.15 });
      skin(b, [dot([0, 0.004, -l], 0, -0.6), dot([-w, 0.002, l * 0.25], -1, 0), dot([0, 0.004, l * 0.9], 0, 0.8, pale), dot([w, 0.002, l * 0.25], 1, 0), dot([0, 0.026, l * 0.1], 0, 0)], [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], false);
    }));
  });
  // Les bernacles, plus haut : de petits cratères blancs.
  around(lite ? 0 : 26, () => 0.13 + r() * 0.07, (s, a) => {
    if (Math.sin(a * 2 + v * 3 + 1) < -0.1) return;
    const w = 0.012 + r() * 0.01;
    facing(b, s, () => void b.use(r() < 0.6 ? '#eee6d6' : '#d5cab8', { vary: 0.06, snow: 0.7 }).lathe([[w, -0.004], [w * 0.5, w * 0.9], [0, w * 0.5]], 5, { smooth: false }));
  });
  // Le varech, en franges serrées : il pend de la roche, et le bout flotte.
  around(lite ? 16 : 52, () => 0.09 + r() * 0.05, (s, a, k) => {
    if (Math.sin(a * 3 + v * 2 + 2.4) < -0.35) return;
    const t = a + (r() - 0.5) * 0.9;
    const [low, tip] = [['#3b3616', '#6d6625'], ['#4a3816', '#80621f'], ['#37491d', '#6c8531']][k % 3];
    const p = along(s.p, s.n, 0.004);
    const wet = along([p[0], 0.026, p[2]], polar(a, 1), 0.024);
    b.use('#ffffff', { snow: 0.05, sway: 0.03 });
    strap(b, [p, along(blend(p, wet, 0.5), s.n, 0.012), wet, along([wet[0], 0.015, wet[2]], polar(t, 1), 0.03 + r() * 0.05)], [0.012, 0.03, 0.036, 0.008], unit(polar(a, 0.9, 1)), tone(b, low, 0.1), tone(b, tip, 0.1), false);
  });
  // L'écume : un anneau déchiré qui épouse tous les blocs, puis des lambeaux un peu plus loin.
  const shore = (a: number): number => Math.max(...blocks.map(([x, z, rad]) => {
    const m = x * Math.sin(a) + z * Math.cos(a);
    const off = x * x + z * z - m * m;
    return off < rad * rad ? m + Math.sqrt(rad * rad - off) : 0;
  }));
  const foam = (from: (a: number) => number, to: (a: number) => number, y: number, hue: string): void => {
    const n = lite ? 22 : 44;
    b.use('#ffffff', { snow: 0 });
    for (let k = 0; k < n; k++) {
      const [a0, a1] = [(k / n) * TAU, ((k + 1) / n) * TAU];
      const [w0, w1] = [to(a0) - from(a0), to(a1) - from(a1)];
      if (Math.max(w0, w1) < 0.004) continue;
      const c = tone(b, hue, 0.015);
      skin(b, [polar(a0, from(a0), y), polar(a0, from(a0) + Math.max(0, w0), y), polar(a1, from(a1) + Math.max(0, w1), y), polar(a1, from(a1), y)].map((p): Dot => ({ p, n: [0, 1, 0], c })), [[0, 1, 2, 3]], false);
    }
  };
  const torn = (a: number, k: number): number => 0.5 + 0.28 * Math.sin(a * 7 + k) + 0.22 * Math.sin(a * 13 + k * 2.3);
  foam((a) => shore(a) * 0.86, (a) => shore(a) * 1.02 + 0.004 + 0.045 * torn(a, v), 0.012, '#f4fbff');
  foam((a) => shore(a) + 0.1, (a) => shore(a) + 0.082 + 0.042 * torn(a, v + 2), 0.009, '#e6f5fa');
  // Sur le plus haut, un coussin d'armérie que les embruns nourrissent.
  const [x, z, rad, h] = blocks[v];
  const seat: Vec3 = [x + rad * 0.12, h * 0.955, z + rad * 0.1];
  b.use('#5d8a3e', { vary: 0.06, snow: 0.9 }).move(...seat, () => b.ball(0.085, 0.05, 0.075, { detail: lite ? 0 : 1, rough: 0.1, under: 0.7 }));
  for (let k = 0; k < (lite ? 3 : 5); k++) {
    const p = along(seat, polar(k * 2.4, 1), 0.02 + k * 0.011);
    const top: Vec3 = [p[0], p[1] + 0.085 - k * 0.006, p[2]];
    b.use('#8f9f58', { sway: 0.05 }).tube([p, top], 0.005, 3);
    b.use(k % 2 ? '#ff8fc0' : '#f06fae', { sway: 0.05, snow: 0.5 }).move(...top, () => b.ball(0.023, 0.018, 0.023, { detail: 0, under: 0.75 }));
  }
  return b.build(0.6);
};

export const SHORE_FLORA: Record<string, () => MeshData> = {
  reeds,
  lilypads,
  duckweed,
  iris,
  cottongrass,
  marigold,
  bogflower,
  horsetail,
  ...many('willow', 3, willow),
  ...many('willowTrunk', 3, willowTrunk),
  ...many('sunken', 2, sunken),
  ...many('parasol', 3, parasol),
  ...many('parasolTrunk', 3, parasolTrunk),
  speckParasol,
  ...many('dunegrass', 2, dunegrass),
  seaholly,
  seapink,
  ...many('driftwood', 2, driftwood),
  seaweed,
  tamarisk,
  shells,
  ...many('seaRock', 2, seaRock),
};
