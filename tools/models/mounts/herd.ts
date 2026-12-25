import { type Draw, far, type Finish, flip, type Form, type Hoop, limb, part, place, round, SIDES, type Spot, stalk, stem, TAU } from '../fauna/craft.ts';
import { AQUA, BLUSH, CERAMIC, GOLD, HONEY } from '../epochs.ts';
import { BONE, BRONZE, CORD, CREAM, DARK, LEATHER, SHINE, TEAM } from '../folk.ts';
import { cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { type Builder, type MeshData, mix } from '../lib/engine/mesh.ts';

/**
 * Les harnais de l'aurochs, du cerf et de l'élan, aux six époques. Une pièce de harnais se dessine dans le repère de la
 * pièce de la bête qu'elle habille (`fauna/big.ts`, allure 0) et se pose à la même place : `tack:aurochs:trunk@3`.
 * Le tronc plie à la taille : rien de rigide ne passe la jointure, le tapis du tronc y recouvre celui de la croupe.
 */

// ------------------------------------------------------- les bêtes

/** Une place sur la bête : où le long du corps, à quel angle depuis le dos (depuis la gorge pour le cou). */
type Place = readonly [at: number, a: number];
type Way = readonly Place[];
/** Un anneau à passer à une corne ou à un bois : son milieu, vers où il file, sa grosseur. */
interface Ring { p: Vec3; way: Vec3; r: number }
interface Mount {
  /** Les formes de `fauna/big.ts`, à peine gonflées là où le poil dépasse. */
  chest: Form; rump: Form; neck: Form; skull: Form;
  /** L'assise, la même aux six époques. */
  seat: Vec3;
  /** La taille des pièces, et la demi-largeur qui laisse passer les pattes. */
  k: number;
  wide: number;
  /** Le tapis : son bord avant sur le tronc, son bord arrière sur la croupe. */
  front: number;
  back: number;
  /** Jusqu'où le caparaçon habille le poitrail. */
  bib: number;
  /** Le dessin du caparaçon. */
  cut: 'bands' | 'halves' | 'checks';
  /** Le collier de poitrail, du flanc gauche au milieu. */
  breast: Way;
  /** Le collier du cou, et de combien le cou penche au repos : ce qui y pend tombe droit. */
  collar: number;
  bow: number;
  /** La tête : la muserolle, le montant, le frontal, l'œil. */
  nose: number;
  cheek: Way;
  brow: Way;
  eye: Vec3;
  rings: readonly Ring[];
  /** D'où l'on pend quelque chose, sous un bois ou une corne. */
  hooks: readonly Vec3[];
  /** Les bouts à coiffer : d'où, vers où. */
  tips: ReadonlyArray<readonly [Vec3, Vec3, number]>;
}

const AUROCHS: Mount = {
  chest: round(
    [[-0.17, 0, 0.1995, 0.2, 0.19], [-0.07, 0, 0.2457, 0.236, 0.242], [0.03, 0, 0.253, 0.243, 0.256], [0.16, 0, 0.2751, 0.317, 0.296], [0.3, 0, 0.2562, 0.3427, 0.305], [0.42, 0.02, 0.1806, 0.2598, 0.252], [0.487, 0.03, 0, 0]],
    [[0.26, 0.95, 0.12, 0.45, 0.028], [0.3, 1.75, 0.1, 0.55, 0.026], [0.1, 1.7, 0.05, 0.6, -0.008]],
  ),
  rump: round(
    [[0.16, 0, 0.1995, 0.205, 0.19], [0.07, 0, 0.2447, 0.236, 0.242], [-0.03, 0, 0.2468, 0.24, 0.236], [-0.18, 0, 0.252, 0.242, 0.222], [-0.34, -0.004, 0.231, 0.236, 0.215], [-0.44, -0.015, 0.1491, 0.17, 0.168], [-0.482, -0.02, 0, 0]],
    [[-0.12, 1.75, 0.07, 0.6, -0.014], [-0.31, 0.85, 0.1, 0.4, 0.024], [-0.3, 1.75, 0.11, 0.6, 0.02]],
  ),
  neck: stalk([[-0.17, 0.04, 0, 0], [-0.11, 0.03, 0.1302, 0.136], [-0.01, 0.005, 0.1733, 0.2], [0.07, 0, 0.1638, 0.196], [0.15, 0, 0.1428, 0.16], [0.235, 0, 0.112, 0.122]], [[0.02, 1.3, 0.1, 0.5, 0.012], [0.05, 0, 0.12, 0.35, 0.05]]),
  skull: round(
    [[-0.078, 0.02, 0, 0], [-0.05, 0.02, 0.09, 0.082, 0.082], [0.04, 0.025, 0.124, 0.104, 0.102], [0.13, 0, 0.102, 0.084, 0.096], [0.215, -0.028, 0.08, 0.062, 0.07], [0.285, -0.042, 0.083, 0.056, 0.064], [0.322, -0.046, 0.06, 0.038, 0.046], [0.336, -0.046, 0, 0]],
    [[0.085, 0.95, 0.04, 0.4, 0.012], [0.07, 2, 0.06, 0.5, 0.012], [0.17, 1.2, 0.04, 0.5, -0.008], [0.29, 1.5, 0.03, 0.5, 0.008], [0.1, 0, 0.1, 0.85, 0.054]],
  ),
  seat: [0, 0.34, 0.08], k: 1, wide: 0.285, front: 0.3, back: -0.33, bib: 0.4, cut: 'bands',
  breast: [[0.1, 1.3], [0.25, 1.6], [0.36, 2], [0.425, 2.5], [0.44, Math.PI]],
  collar: 0.085, bow: 1.15, nose: 0.205, cheek: [[0.205, 1.7], [0.125, 2.05], [0.04, 1.95], [-0.025, 1.65]], brow: [[0.085, 0], [0.075, 0.45], [0.055, 0.8]], eye: [0.107, 0.042, 0.092],
  rings: [{ p: [0.185, 0.14, -0.005], way: [0.2, 0.095, 0.05], r: 0.038 }, { p: [0.275, 0.19, 0.05], way: [0.12, 0.135, 0.145], r: 0.032 }],
  hooks: [[0.15, 0.09, 0], [0.235, 0.125, 0.02]],
  tips: [[[0.3, 0.3, 0.158], [0.262, 0.392, 0.19], 0.026]],
};

const DEER: Mount = {
  chest: round(
    [[-0.12, 0, 0.1187, 0.122, 0.116], [-0.05, 0, 0.1473, 0.14, 0.142], [0.02, 0, 0.1505, 0.141, 0.149], [0.12, 0, 0.1654, 0.154, 0.182], [0.22, 0.012, 0.1548, 0.158, 0.186], [0.305, 0.03, 0.1102, 0.118, 0.142], [0.348, 0.036, 0, 0]],
    [[0.17, 0.62, 0.09, 0.45, 0.014], [0.2, 1.75, 0.08, 0.6, 0.016]],
  ),
  rump: round(
    [[0.12, 0, 0.1187, 0.122, 0.112], [0.05, 0, 0.1452, 0.139, 0.142], [-0.02, 0, 0.1452, 0.14, 0.139], [-0.12, 0.004, 0.1569, 0.15, 0.136], [-0.225, 0, 0.1505, 0.15, 0.15], [-0.295, -0.005, 0.1018, 0.112, 0.118], [-0.326, -0.01, 0, 0]],
    [[-0.08, 1.75, 0.05, 0.6, -0.01], [-0.2, 0.75, 0.09, 0.45, 0.014], [-0.2, 1.7, 0.08, 0.6, 0.012]],
  ),
  neck: stalk([[-0.115, 0.02, 0, 0], [-0.07, 0.012, 0.0766, 0.0858], [0, 0, 0.0974, 0.116], [0.08, 0.002, 0.0858, 0.1044], [0.17, 0.004, 0.0696, 0.0835], [0.265, 0, 0.055, 0.06]], [[0.01, 1.1, 0.08, 0.7, 0.02], [0.09, 0, 0.09, 1.2, 0.022]]),
  skull: round(
    [[-0.054, 0.03, 0, 0], [-0.03, 0.032, 0.056, 0.054, 0.052], [0.03, 0.034, 0.078, 0.071, 0.068], [0.09, 0.02, 0.064, 0.058, 0.062], [0.145, 0, 0.043, 0.039, 0.045], [0.196, -0.008, 0.04, 0.031, 0.037], [0.222, -0.01, 0.024, 0.019, 0.022], [0.23, -0.012, 0, 0]],
    [[0.075, 0.95, 0.03, 0.4, 0.007], [0.05, 1.95, 0.04, 0.5, 0.006], [0.115, 1.25, 0.03, 0.5, -0.005], [0.2, 2.1, 0.02, 0.6, 0.004], [0.08, 0, 0.045, 0.6, 0.028]],
  ),
  seat: [0, 0.2, 0.05], k: 0.64, wide: 0.175, front: 0.2, back: -0.215, bib: 0.29, cut: 'halves',
  breast: [[0.08, 1.3], [0.16, 1.6], [0.24, 2.05], [0.292, 2.5], [0.302, Math.PI]],
  collar: 0.11, bow: 0.6, nose: 0.148, cheek: [[0.148, 1.7], [0.1, 2.05], [0.035, 1.95], [-0.01, 1.6]], brow: [[0.06, 0], [0.05, 0.5], [0.03, 0.95]], eye: [0.066, 0.046, 0.078],
  rings: [{ p: [0.072, 0.165, -0.045], way: [0.108, 0.17, -0.075], r: 0.0195 }, { p: [0.14, 0.255, -0.07], way: [0.1, 0.18, 0], r: 0.0165 }],
  hooks: [[0.1, 0.17, 0.02], [0.15, 0.25, -0.01], [0.212, 0.36, -0.08]],
  tips: [[[0.158, 0.41, -0.01], [0.149, 0.442, 0.008], 0.013], [[0.224, 0.405, -0.076], [0.229, 0.432, -0.075], 0.012]],
};

const MOOSE: Mount = {
  chest: round(
    [[-0.14, 0, 0.1733, 0.18, 0.17], [-0.05, 0, 0.21, 0.212, 0.216], [0.03, 0, 0.2163, 0.224, 0.228], [0.13, 0, 0.2331, 0.262, 0.248], [0.245, 0, 0.2226, 0.302, 0.25], [0.35, 0.03, 0.1554, 0.22, 0.212], [0.406, 0.04, 0, 0]],
    [[0.22, 1.1, 0.1, 0.5, 0.02], [0.25, 1.8, 0.08, 0.5, 0.018], [0.175, 0, 0.075, 0.42, 0.05]],
  ),
  rump: round(
    [[0.13, 0, 0.1733, 0.18, 0.17], [0.05, 0, 0.209, 0.212, 0.216], [-0.03, 0, 0.2121, 0.212, 0.212], [-0.14, 0, 0.2153, 0.2, 0.198], [-0.27, -0.01, 0.1943, 0.194, 0.19], [-0.352, -0.02, 0.126, 0.138, 0.146], [-0.39, -0.025, 0, 0]],
    [[-0.1, 1.75, 0.06, 0.6, -0.012], [-0.24, 0.8, 0.09, 0.4, 0.018], [-0.24, 1.7, 0.09, 0.6, 0.018]],
  ),
  neck: stalk([[-0.15, 0.04, 0, 0], [-0.095, 0.03, 0.105, 0.112], [-0.01, 0.005, 0.1344, 0.16], [0.07, 0, 0.1239, 0.15], [0.15, 0, 0.1, 0.122], [0.235, 0, 0.084, 0.094]], [[0, 1.3, 0.08, 0.5, 0.01], [0.05, Math.PI, 0.1, 0.7, 0.034]]),
  skull: round(
    [[-0.062, 0.02, 0, 0], [-0.04, 0.02, 0.078, 0.074, 0.072], [0.035, 0.022, 0.099, 0.085, 0.082], [0.125, 0.002, 0.077, 0.066, 0.074], [0.215, -0.014, 0.066, 0.061, 0.062], [0.295, -0.03, 0.079, 0.073, 0.07], [0.358, -0.05, 0.073, 0.06, 0.066], [0.39, -0.062, 0.042, 0.032, 0.04], [0.401, -0.066, 0, 0]],
    [[0.08, 0.95, 0.035, 0.4, 0.01], [0.05, 1.95, 0.05, 0.5, 0.01], [0.33, 1.15, 0.03, 0.4, 0.01], [0.085, 0, 0.05, 0.65, 0.036]],
  ),
  seat: [0, 0.325, 0.06], k: 0.88, wide: 0.24, front: 0.26, back: -0.265, bib: 0.33, cut: 'checks',
  breast: [[0.09, 1.3], [0.2, 1.6], [0.29, 2], [0.35, 2.5], [0.362, Math.PI]],
  collar: 0.1, bow: 0.95, nose: 0.205, cheek: [[0.205, 1.7], [0.125, 2.05], [0.04, 1.95], [-0.015, 1.65]], brow: [[0.075, 0], [0.065, 0.5], [0.04, 0.9]], eye: [0.085, 0.048, 0.078],
  rings: [{ p: [0.162, 0.14, -0.043], way: [0.112, 0.078, -0.02], r: 0.033 }],
  hooks: [[0.236, 0.088, 0.012], [0.32, 0.103, 0.012], [0.386, 0.165, -0.015]],
  tips: [],
};

// ------------------------------------------------------- les façons

/** Une matière. */
type Dip = (b: Builder) => void;
const MATT: Finish = { vary: 0.03, snow: 0.25 };
const HARD: Finish = { vary: 0.02, snow: 0 };
const GLAZE: Finish = { vary: 0, snow: 0 };
const of = (color: string, finish: Finish = MATT): Dip => (b) => void b.use(color, finish);
/** À la couleur du joueur : un blanc cassé la garde franche au soleil, un ton plus sourd fait les motifs. */
const DYED: Finish = { ...TEAM, snow: 0.25 };
const DYE = '#e6ddd6';
const team = of(DYE, DYED);
const fold = of('#bfb3aa', DYED);
const cream = of(CREAM);

/** Une surface à habiller. */
type Site = (at: number, a: number) => Spot;
const over = (form: Form): Site => (at, a) => place(form, at, a);
/** Une étoffe qui suit le dos jusqu'à l'angle `edge`, puis tombe droit, assez au large pour laisser passer les pattes. */
const falling = (form: Form, edge: number, wide: number): Site => (at, a) => {
  if (Math.abs(a) <= edge) return place(form, at, a);
  const s = Math.sign(a);
  const { p } = place(form, at, s * edge);
  const drop = (Math.abs(a) - edge) * wide;
  const x = Math.abs(p[0]);
  return { p: [s * (lerp(x, Math.max(x, wide), Math.min(1, drop * 9)) + drop * 0.07), p[1] - drop, at], n: unit([s, 0.12, 0]) };
};
const up = ({ p, n }: Spot, h: number): Vec3 => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
const raised = (s: Spot, h: number): Spot => ({ p: up(s, h), n: s.n });
const middle = (all: readonly Vec3[]): Vec3 => [0, 1, 2].map((c) => all.reduce((s, p) => s + p[c], 0) / all.length) as unknown as Vec3;

/** Une face tournée vers `to`, sans ses coins confondus. */
function toward(b: Builder, corners: readonly Vec3[], to: Vec3): void {
  const f = corners.filter((p, k) => Math.hypot(...sub(p, corners[(k + 1) % corners.length])) > 1e-5);
  if (f.length > 2) b.face(dot(cross(sub(f[1], f[0]), sub(f[2], f[0])), to) < 0 ? f.reverse() : f);
}

interface Weave {
  /** Combien de lés en travers, de rangs le long. */
  nu: number;
  nv: number;
  /** Du carré (`u` de -1 à 1, `v` de 0 à 1) à la surface. */
  map: (u: number, v: number) => Place;
  dip: (u: number, v: number) => Dip;
  lift?: number | ((u: number, v: number) => number);
  /** L'épaisseur du bord, et sa matière. */
  hem?: number;
  edge?: Dip;
  /** Chaque carreau se gonfle d'autant. */
  puff?: number;
  /** Où l'envers se voit. */
  lined?: (u: number, v: number) => boolean;
}
/** Où couper une étoffe de `n` carreaux. De loin on en garde peu : le bord reste étroit, le milieu s'élargit. */
const cuts = (n: number, across: boolean): number[] => {
  if (!far()) return Array.from({ length: n + 1 }, (_, k) => k / n);
  if (n < 4) return across ? [0, 0.5, 1] : [0, 1];
  if (!across) return [0, 1 / n, 1 - 1 / n, 1];
  return n < 5 ? [0, 0.5, 1] : [0, 1 / n, ...(n > 6 ? [0.3, 0.5, 0.7] : [0.5]), 1 - 1 / n, 1];
};
/** Une étoffe, ou une plaque, tendue sur une surface, son bord replié. */
function cloth(b: Builder, site: Site, { nu, nv, map, dip, lift = 0.01, hem = 0.014, edge, puff = 0, lined }: Weave): void {
  const light = far();
  const [us, vs] = [cuts(nu, true).map((t) => t * 2 - 1), cuts(nv, false)];
  // De loin, moins de facettes coupent plus court : on se décolle un peu plus.
  const spots = vs.map((v) => us.map((u): Spot => raised(site(...map(u, v)), (typeof lift === 'number' ? lift : lift(u, v)) + (light ? 0.01 : 0))));
  for (let j = 1; j < vs.length; j++) for (let i = 1; i < us.length; i++) {
    const cell = [spots[j - 1][i - 1], spots[j - 1][i], spots[j][i], spots[j][i - 1]];
    const [quad, n] = [cell.map((s) => s.p), middle(cell.map((s) => s.n))];
    const [u, v] = [(us[i - 1] + us[i]) / 2, (vs[j - 1] + vs[j]) / 2];
    dip(u, v)(b);
    if (puff && !light) {
      const top = up({ p: middle(quad), n: unit(n) }, puff);
      for (const k of [0, 1, 2, 3]) toward(b, [quad[k], quad[(k + 1) % 4], top], n);
    } else toward(b, quad, n);
    if (lined?.(u, v)) toward(b, quad.map((p) => up({ p, n }, -0.004)), [-n[0], -n[1], -n[2]]);
  }
  if (light || !hem) return;
  const heart = middle(spots.flat().map((s) => s.p));
  const rim: Array<readonly [i: number, j: number]> = [];
  for (let i = 0; i < nu; i++) rim.push([i, 0]);
  for (let j = 0; j < nv; j++) rim.push([nu, j]);
  for (let i = nu; i > 0; i--) rim.push([i, nv]);
  for (let j = nv; j > 0; j--) rim.push([0, j]);
  rim.forEach(([i, j], k) => {
    const [ti, tj] = rim[(k + 1) % rim.length];
    const [s, t] = [spots[j][i], spots[tj][ti]];
    const side = cross(sub(t.p, s.p), s.n);
    const inner = (x: number, n: number): number => Math.min(1 - 0.5 / n, Math.max(0.5 / n, x / n));
    (edge ?? dip(inner((i + ti) / 2, nu) * 2 - 1, inner((j + tj) / 2, nv)))(b);
    toward(b, [s.p, t.p, up(t, -hem), up(s, -hem)], dot(side, sub(s.p, heart)) < 0 ? [-side[0], -side[1], -side[2]] : side);
  });
}

/** Un chemin assez fin pour épouser la surface. */
function walk(site: Site, way: Way, lift: number, step = 0.3): Spot[] {
  const fine = far() ? step * 2 : step;
  const all = way.slice(1).flatMap(([at, a], k) => {
    const [was, from] = way[k];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(a - from) / fine, Math.abs(at - was) / (fine * 0.45)) - 0.01));
    return Array.from({ length: n }, (_, i) => [lerp(was, at, (i + 1) / n), lerp(from, a, (i + 1) / n)] as const);
  });
  return [way[0], ...all].map(([at, a]) => raised(site(at, a), lift + (far() ? 0.01 : 0)));
}
/** De quel côté penche le bord d'un chemin en chaque point, et vers où il file ; une boucle se referme sans encoche. */
const trend = (line: readonly Spot[]): Array<{ along: Vec3; side: Vec3 }> => {
  const last = line.length - 1;
  const shut = Math.hypot(...sub(line[0].p, line[last].p)) < 1e-4;
  return line.map((s, k) => {
    const [from, to] = [k ? k - 1 : shut ? last - 1 : 0, k < last ? k + 1 : shut ? 1 : last];
    const along = unit(sub(line[to].p, line[from].p));
    return { along, side: unit(cross(s.n, along)) };
  });
};
/** Une sangle couchée sur une surface ; `flat` : un galon sans épaisseur. */
function strap(b: Builder, site: Site, way: Way, wide: number, dip: Dip, { lift = 0.013, step, flat = false }: { lift?: number; step?: number; flat?: boolean } = {}): void {
  const line = walk(site, way, lift, step);
  const edges = trend(line).map(({ side }, k) => [-1, 1].map((q) => up({ p: line[k].p, n: side }, q * wide * 0.5)));
  dip(b);
  for (let k = 1; k < line.length; k++) {
    const [p, q, n] = [edges[k - 1], edges[k], line[k].n];
    toward(b, [p[0], p[1], q[1], q[0]], n);
    if (!flat && !far()) for (const i of [0, 1]) toward(b, [p[i], q[i], up({ p: q[i], n }, -lift - 0.004), up({ p: p[i], n: line[k - 1].n }, -lift - 0.004)], sub(p[i], p[1 - i]));
  }
}
/** Une corde à deux brins : ses trois faces visibles, coupées en biais pour qu'on la voie tourner. */
function cord(b: Builder, site: Site, way: Way, r: number, { lift = 0.004, step = 0.2 } = {}): void {
  if (far()) return strap(b, site, way, r * 2.2, of('#dcc08a'), { lift: lift + r * 0.8, step, flat: true });
  const line = walk(site, way, lift, step);
  const rings = trend(line).map(({ along, side }, k) => [[-1, -0.4], [-0.6, 1.3], [0.6, 1.3], [1, -0.4]].map(([x, y]) => up({ p: up({ p: up(line[k], y * r), n: side }, x * r), n: along }, x * r * 1.1)));
  for (let k = 1; k < rings.length; k++) {
    b.use(k % 2 ? '#dcc08a' : '#bf9553', MATT);
    for (const i of [0, 1, 2]) {
      const quad = [rings[k - 1][i], rings[k - 1][i + 1], rings[k][i + 1], rings[k][i]];
      toward(b, quad, sub(middle(quad), up(line[k], -r)));
    }
  }
}
/** Le même chemin des deux côtés, d'un seul tenant : il part d'un flanc et finit sur l'autre. */
const loop = (way: Way, about = Math.PI): Way => [...way, ...[...way].reverse().slice(way[way.length - 1][1] === about ? 1 : 0).map(([at, a]) => [at, 2 * about - a] as const)];
/** Un tour, ou ce qu'il en reste quand on part de l'angle `from` : une sangle qui passe sous le ventre. */
const belt = (at: number, from = 0): Way => [[at, from], [at, TAU - from]];

/** Pose un dessin sur une surface : y vers le dehors, z le long de `way`. */
function pin(b: Builder, { p, n }: Spot, draw: () => void, way: Vec3 = [0, -1, 0]): void {
  const x = unit(cross(n, Math.abs(dot(n, unit(way))) > 0.97 ? [0, 0, 1] : way));
  const z = cross(x, n);
  b.within([x[0], n[0], z[0], p[0], x[1], n[1], z[1], p[1], x[2], n[2], z[2], p[2]], draw);
}
/** Une phalère : un disque bombé et son bouton. */
const boss = (b: Builder, r: number, rim: Dip, heart: Dip, sides = 7): void => {
  rim(b);
  b.lathe(far() ? [[r, -0.004], [r * 0.5, r * 0.36]] : [[r, -0.012], [r * 0.96, r * 0.14], [r * 0.55, r * 0.26]], sides);
  heart(b);
  const n = far() ? 5 : sides;
  for (let k = 0; k < n; k++) {
    const [p, q] = [k, k + 1].map((i): Vec3 => [Math.sin((i * TAU) / n) * r * 0.6, r * 0.24, Math.cos((i * TAU) / n) * r * 0.6]);
    b.face([p, q, [0, r * 0.6, 0]]);
  }
};
/** Un clou : cinq petites faces. */
const stud = (b: Builder, r: number): void => {
  for (let k = 0; k < 5; k++) b.face([[Math.sin((k * TAU) / 5) * r, 0, Math.cos((k * TAU) / 5) * r], [Math.sin(((k + 1) * TAU) / 5) * r, 0, Math.cos(((k + 1) * TAU) / 5) * r], [0, r * 0.75, 0]]);
};
/** Des clous le long d'un chemin ; de loin, il n'y en a pas. */
const studs = (b: Builder, site: Site, where: Way, r: number, dip: Dip, lift = 0.013): void => {
  if (far()) return;
  dip(b);
  for (const [at, a] of where) pin(b, raised(site(at, a), lift), () => stud(b, r));
};
/** Une boule : un pompon, une perle, un grelot. */
const globe = (b: Builder, p: Vec3, r: number, hue: string, finish: Finish = MATT, tall = 1): void =>
  void b.move(...(p as [number, number, number]), () => limb(b, [[r * tall, 0, 0, 0], [r * 0.45 * tall, 0, r * 0.9, r * 0.9], [-r * 0.5 * tall, 0, r * 0.86, r * 0.86], [-r * tall, 0, 0, 0]], 6, hue, finish));
/** Un grelot, l'ouverture sombre dessous. */
const jingle = (b: Builder, p: Vec3, r: number, hue: string): void =>
  void b.move(...(p as [number, number, number]), () => limb(b, [[r, 0, 0, 0], [r * 0.45, 0, r * 0.9, r * 0.9], [-r * 0.35, 0, r * 0.94, r * 0.94], [-r * 0.6, 0, r * 0.7, r * 0.7], [-r, 0, 0, 0]], 6, (k) => (k > 2 && k < 3 ? DARK : hue), HARD));
/** Une plume qui pend, sa pointe d'une autre teinte. */
const plume = (b: Builder, at: Vec3, way: Vec3, long: number, dip: Dip, tip = BONE): void => {
  const [d, out]: Vec3[] = [unit(way), unit([at[0], 0.35, 0.2])];
  dip(b);
  b.blade(at, d, long, long * 0.34, out);
  if (!far()) b.use(tip, MATT).blade(up({ p: at, n: d }, long * 0.62), d, long * 0.46, long * 0.2, out);
};
/** Une dent, une cloche, un pendant : des anneaux qui descendent, tournés vers l'avant ou l'arrière. */
const bead = (b: Builder, p: Vec3, bands: ReadonlyArray<readonly [number, number, number, number]>, ahead: number, hue: string, k = 1, finish = HARD): void =>
  void b.move(...(p as [number, number, number]), () => limb(b, bands.map(([y, z, w, d]) => [y * k, z * k * Math.sign(ahead || 1), w * k, d * k] as const), 5, hue, finish));
/** Un gland de laine à la couleur du joueur. */
const tassel = (b: Builder, p: Vec3, k: number): void => bead(b, p, [[0.012, 0, 0.005, 0.005], [-0.012, 0, 0.017, 0.017], [-0.066, 0, 0.023, 0.021], [-0.066, 0, 0, 0]], 1, DYE, k, DYED);
/** Une bague sur chaque corne ou chaque bois. */
const band = (b: Builder, { p, way, r }: Ring, high: number, dip: Dip, thick = 1.2): void => {
  dip(b);
  for (const s of SIDES) pin(b, { p: [p[0] * s, p[1], p[2]], n: unit([way[0] * s, way[1], way[2]]) }, () => b.lathe([[r * 0.85, -high], [r * thick, 0], [r * 0.85, high]], 8), [0, 0, 1]);
};
/** Un embout sur chaque pointe. */
const caps = (b: Builder, m: Mount, hue: string, finish: Finish = HARD): void => {
  for (const [from, to, r] of m.tips) for (const s of SIDES) stem(b, flip([from, middle([from, to]), to], s), (u) => (u > 0.99 ? 0 : r * (1.15 - u * 0.3)), hue, { around: 6, steps: 1, finish });
};
/**
 * Des dents au bord d'une étoffe, couchées sur la même surface : `edge` suit le bord de 0 à 1, `reach` dit vers où elles
 * dépassent. `plump` les arrondit, `both` les montre des deux côtés.
 */
function teeth(b: Builder, site: Site, edge: (t: number) => Place, reach: readonly [number, number], n: number, lift: number, dip: (k: number) => Dip, { plump = false, both = false } = {}): void {
  const count = far() ? Math.ceil(n / 2) : n;
  const on = (t: number, f: number): Vec3 => {
    const [at, a] = edge(t);
    return up(site(at + reach[0] * f, a + reach[1] * f), lift + (far() ? 0.008 : 0));
  };
  for (let k = 0; k < count; k++) {
    const t = (x: number): number => (k + x) / count;
    const long = plump ? 1 : 0.75 + b.random() * 0.5;
    const f = plump ? [on(t(0), 0), on(t(1), 0), on(t(0.88), 0.6), on(t(0.5), 1), on(t(0.12), 0.6)] : [on(t(0), 0), on(t(1), 0), on(t(0.5), long)];
    const { n: out } = site(...edge(t(0.5)));
    dip(k)(b);
    toward(b, f, out);
    if (both) toward(b, f, [-out[0], -out[1], -out[2]]);
  }
}

/** Un bâti de selle : à chaque pas, l'écart avec l'assise, la demi-largeur, et de combien le dessus la dépasse. */
function tree(b: Builder, m: Mount, rows: ReadonlyArray<readonly [dz: number, wide: number, rise: number]>, dip: (a: number, k: number) => Dip): void {
  const hoops = rows.map(([dz, wide, rise]): Hoop => {
    const z = m.seat[2] + dz;
    const y = place(m.chest, z, 0).p[1] - 0.035;
    return [z, y, wide * lerp(m.k, 1, 0.35), m.seat[1] + rise - y, 0.02];
  });
  const shut = ([z, y]: Hoop): Hoop => [z, y, 0, 0];
  const all = [shut(hoops[0]), ...hoops, shut(hoops[hoops.length - 1])];
  const n = far() ? 6 : 10;
  const ring = ([z, y, wide, up, down = up]: Hoop): Vec3[] => Array.from({ length: n }, (_, s) => {
    const a = (s / n) * TAU;
    return [Math.sin(a) * wide, y + Math.cos(a) * (Math.cos(a) > 0 ? up : down), z];
  });
  for (let k = 1; k < all.length; k++) {
    const [p, q] = [ring(all[k - 1]), ring(all[k])];
    const heart: Vec3 = [0, (all[k - 1][1] + all[k][1]) / 2, (all[k - 1][0] + all[k][0]) / 2];
    for (let s = 0; s < n; s++) {
      const a = ((s + 0.5) / n) * TAU;
      // Le dessous repose sur le tapis : personne ne le voit.
      if (Math.cos(a) < -0.1) continue;
      dip(a, k - 1.5)(b);
      const quad = [p[s], p[(s + 1) % n], q[(s + 1) % n], q[s]];
      const ends: Vec3 = k === 1 ? [0, 0, -1] : k === all.length - 1 ? [0, 0, 1] : sub(middle(quad), heart);
      toward(b, quad, ends);
    }
  }
}
/** Le tapis du tronc et celui de la croupe : le premier recouvre le second à la taille. */
const RIM = -0.03;
const LAP = 0.056;
const fore = (m: Mount, reach: (v: number) => number, front = m.front) => (u: number, v: number): Place => [lerp(front, RIM, v), u * reach(v)];
const aft = (m: Mount, reach: (v: number) => number, back = m.back) => (u: number, v: number): Place => [lerp(LAP, back, v), u * reach(v)];
const ON = 0.02;
const UNDER = 0.01;
/** Des points le long d'un bord du tapis, d'un flanc à l'autre. */
const row = (n: number, reach: number): number[] => Array.from({ length: n }, (_, k) => lerp(-reach, reach, k / (n - 1)));
/** Un dessin sur une surface, posé coin par coin pour en suivre le rebond : ses coins, autour d'une place. */
const paint = (b: Builder, site: Site, [at, a]: Place, lift: number, shape: ReadonlyArray<readonly [x: number, z: number]>, dip: Dip, way: Vec3 = [0, -1, 0]): void => {
  const e = 0.02;
  const { p, n } = site(at, a);
  const [s, t] = [sub(site(at + e, a).p, p), sub(site(at, a + e).p, p)];
  const [ss, st, tt] = [dot(s, s), dot(s, t), dot(t, t)];
  const x = unit(cross(n, way));
  const z = cross(x, n);
  const on = ([i, j]: readonly [number, number]): Vec3 => {
    const d: Vec3 = [x[0] * i + z[0] * j, x[1] * i + z[1] * j, x[2] * i + z[2] * j];
    const [ds, dt, k] = [dot(d, s), dot(d, t), e / (ss * tt - st * st)];
    return up(site(at + (ds * tt - dt * st) * k, a + (dt * ss - ds * st) * k), lift);
  };
  const heart = on([0, 1].map((c) => shape.reduce((sum, q) => sum + q[c], 0) / shape.length) as unknown as [number, number]);
  dip(b);
  shape.forEach((q, k) => toward(b, [on(q), on(shape[(k + 1) % shape.length]), heart], n));
};
/** Un polygone à plat ; avec `inner`, une étoile. */
const ngon = (n: number, r: number, inner = r): Array<readonly [number, number]> => Array.from({ length: n }, (_, k) => {
  const [a, f] = [(k * TAU) / n, k % 2 ? inner : r];
  return [Math.sin(a) * f, Math.cos(a) * f] as const;
});
/** Un rond, un rectangle, à plat et tournés vers y. */
const slab = (b: Builder, n: number, r: number, dip: Dip): void => {
  dip(b);
  toward(b, ngon(n, r).map(([x, z]): Vec3 => [x, 0, z]), [0, 1, 0]);
};
const slip = (b: Builder, x: number, y: number, z: number, wide: number, long: number, dip: Dip): void => {
  dip(b);
  toward(b, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): Vec3 => [x + (i * wide) / 2, y, z + (j * long) / 2]), [0, 1, 0]);
};
/** Un chemin et son reflet, par-dessus le dos. */
const across = (way: Way): Way => [...[...way].reverse().map(([at, a]) => [at, -a] as const), ...way.slice(1)];
/** Une bride : la muserolle, les montants, le frontal. */
function bridle(b: Builder, m: Mount, wide: number, dip: Dip, brow = true): void {
  const site = over(m.skull);
  strap(b, site, belt(m.nose), wide, dip, { lift: 0.009, step: 0.42 });
  for (const s of SIDES) strap(b, site, m.cheek.map(([at, a]) => [at, a * s] as const), wide, dip, { lift: 0.008, flat: true });
  if (brow) strap(b, site, across(m.brow), wide, dip, { lift: 0.008, flat: true });
}

/** Un harnais : ses quatre pièces, pour une bête. */
type Suit = (m: Mount) => { trunk: Draw; rump: Draw; neck: Draw; head: Draw };

// ------------------------------------------------------- 1. la pierre

const FUR = '#f1e3c6';
/** Une main posée dans la peinture. */
const hand = (b: Builder, site: Site, where: Place, r: number, lift: number): void => {
  const way: Vec3 = [0, 1, 0.35];
  const mark = (shape: ReadonlyArray<readonly [number, number]>): void => paint(b, site, where, lift, shape.map(([x, z]) => [x * r, z * r] as const), cream, way);
  if (far()) return mark([[-0.7, -0.6], [0.7, -0.6], [0.8, 0.9], [-0.8, 0.9]]);
  mark([[-0.5, -0.6], [0.5, -0.6], [0.62, 0.05], [0.42, 0.3], [-0.42, 0.3], [-0.6, 0]]);
  for (const [x, lean, long] of [[-0.42, -0.2, 0.62], [-0.14, -0.06, 0.8], [0.14, 0.06, 0.78], [0.42, 0.2, 0.6]]) mark([[x - 0.11, 0.24], [x + 0.11, 0.24], [x + lean + 0.1, 0.3 + long], [x + lean - 0.1, 0.3 + long]]);
  mark([[-0.52, -0.35], [-0.58, 0], [-1.02, 0.22], [-1.06, 0.04]]);
};
const stone: Suit = (m) => {
  const w = lerp(m.k, 1, 0.3);
  // Une peau teinte, encore frangée de son poil, le bord comme il vient.
  const rag = (v: number): number => 1.42 + 0.1 * Math.sin(v * 7 + 1) + 0.05 * Math.sin(v * 15);
  const tuck = (v: number): number => rag(0.4 + v) * (1 - 0.3 * v ** 3);
  const hide = (u: number, open: boolean): Dip => (Math.abs(u) > 0.82 || open ? of(FUR) : team);
  const fur = (k: number): Dip => of(k % 2 ? FUR : mix(FUR, '#c9a878', 0.35));
  return {
    trunk: (b) => {
      const site = over(m.chest);
      cloth(b, site, { nu: 12, nv: 4, map: fore(m, rag), lift: ON, dip: (u, v) => hide(u, v < 0.2) });
      for (const s of SIDES) teeth(b, site, (t) => [lerp(m.front, RIM, t), s * rag(t)], [0, s * 0.24], 6, ON - 0.006, fur);
      teeth(b, site, (t) => [m.front, lerp(-1.42, 1.42, t)], [0.045 * w, 0], 9, ON - 0.006, fur);
      // Une toison roulée fait l'assise, une corde la tient sous le ventre.
      tree(b, m, [[-0.13, 0.07, 0.012], [-0.115, 0.12, 0.03], [-0.065, 0.145, 0.01], [0.03, 0.145, 0], [0.095, 0.125, 0.018], [0.12, 0.08, 0.008]], (a, k) => of(Math.round(k * 1.5 + a * 1.6) % 3 ? '#fbf0d8' : '#e8d7b4', { vary: 0.04, snow: 0.25 }));
      cord(b, site, belt(m.seat[2] - 0.045, 0.6), 0.015 * w, { lift: ON + 0.004 });
      cord(b, site, loop(m.breast), 0.015 * w, { lift: 0.006 });
      // Un nœud à chaque épaule, une plume dessous.
      for (const s of SIDES) {
        const { p } = raised(site(m.breast[2][0], s * m.breast[2][1]), 0.022);
        globe(b, p, 0.026 * m.k, '#dcc08a');
        plume(b, p, [s * 0.3, -1, -0.1], 0.14 * m.k, team, FUR);
      }
      // Des dents au poitrail.
      const [at, turn] = m.breast[3];
      for (const [k, a] of (far() ? [Math.PI] : [turn - 0.2, turn + 0.2, Math.PI, TAU - turn - 0.2, TAU - turn + 0.2]).entries()) {
        const { p, n } = raised(site(at + (a === Math.PI ? 0.012 : 0), a), 0.03);
        bead(b, p, [[0.006, 0, 0.01, 0.01], [-0.03, 0.004, 0.016, 0.013], [-0.085 - (k % 2) * 0.02, 0.012, 0, 0]], n[2], BONE, m.k);
      }
    },
    rump: (b) => {
      const site = over(m.rump);
      const map = aft(m, tuck);
      cloth(b, site, { nu: 12, nv: 5, map, lift: UNDER, dip: (u, v) => hide(u, v > 0.82) });
      for (const s of SIDES) {
        teeth(b, site, (t) => map(s, lerp(0.25, 1, t)), [-0.012, s * 0.24], 6, UNDER - 0.004, fur);
        hand(b, site, [lerp(LAP, m.back, 0.56), s * 0.72], 0.068 * m.k, UNDER + 0.004);
      }
      teeth(b, site, (t) => map(lerp(-1, 1, t), 1), [-0.055 * w, 0], 7, UNDER - 0.004, fur);
      // Des points clairs le long de l'échine.
      if (!far()) for (const v of [0.4, 0.56, 0.72]) paint(b, site, [lerp(LAP, m.back, v), 0], UNDER + 0.004, ngon(6, 0.02 * m.k), cream);
    },
    neck: (b) => {
      const site = over(m.neck);
      cord(b, site, belt(m.collar), 0.014 * w, { step: 0.28 });
      // Un collier de plumes.
      for (const s of SIDES) for (const [k, [a, long]] of ([[0.5, 0.13], [0.95, 0.15], [1.4, 0.12]] as const).entries()) if (!far() || k === 1) {
        const { p, n } = raised(site(m.collar, a * s), 0.018);
        plume(b, p, [n[0] * 0.45, n[1] - Math.cos(m.bow), n[2] * 0.45 + Math.sin(m.bow)], long * w, k % 2 ? team : of(FUR), k % 2 ? FUR : DARK);
      }
    },
    head: (b) => {
      // Un licol tressé.
      const site = over(m.skull);
      const r = 0.012 * lerp(m.k, 1, 0.25);
      cord(b, site, belt(m.nose), r, { step: 0.4 });
      for (const s of SIDES) {
        cord(b, site, m.cheek.map(([at, a]) => [at, a * s] as const), r, { step: 0.3 });
        if (!far()) globe(b, up(site(m.nose, s * 1.7), r), r * 1.8, BONE, HARD);
      }
      cord(b, site, across(m.brow), r, { step: 0.3 });
      // Aux cornes et aux bois, un lien et des plumes.
      for (const ring of m.rings.slice(0, 1)) band(b, ring, 0.018 * m.k, of(CORD), 1.25);
      for (const [k, [x, y, z]] of m.hooks.slice(0, 2).entries()) for (const s of SIDES) plume(b, [x * s, y, z], [s * 0.15, -1, -0.12], 0.12 * lerp(m.k, 1, 0.4) * (k ? 0.85 : 1), k ? of(FUR) : team, k ? DARK : FUR);
    },
  };
};

// ------------------------------------------------------- 2. le bronze

const INK = '#4a2f26';
const bronze = of(BRONZE, HARD);
const shine = of(SHINE, HARD);
const antique: Suit = (m) => {
  const w = lerp(m.k, 1, 0.3);
  /** Le tapis tissé : une lisière sombre, une frise de carreaux clairs, la couleur du joueur. */
  const weave = (u: number, open: number): Dip => {
    const edge = Math.max(Math.abs(u), open);
    const odd = (Math.round(u * 6 + 5.5) + Math.round(open * 5.5)) % 2;
    return edge > 0.86 ? of(INK) : edge > 0.7 && odd ? cream : team;
  };
  const wool = (k: number): Dip => (k % 2 ? cream : team);
  const reach = 1.45;
  const taper = (v: number): number => reach - 0.22 * v * v;
  return {
    trunk: (b) => {
      const site = over(m.chest);
      cloth(b, site, { nu: 12, nv: 5, map: fore(m, () => reach), lift: ON, dip: (u, v) => weave(u, 1 - v) });
      for (const s of SIDES) teeth(b, site, (t) => [lerp(m.front, RIM, t), s * reach], [0, s * 0.2], 9, ON - 0.002, wool);
      // Une selle de feutre à deux boudins.
      tree(b, m, [[-0.14, 0.11, 0.03], [-0.12, 0.145, 0.052], [-0.095, 0.145, 0.036], [-0.08, 0.14, 0.004], [0, 0.14, 0], [0.085, 0.13, 0.008], [0.1, 0.13, 0.042], [0.122, 0.12, 0.05], [0.14, 0.09, 0.024]], (a, k) => (k > 2.9 && k < 5.1 ? cream : Math.cos(a) > 0.86 ? shine : of(INK)));
      strap(b, site, belt(m.seat[2] - 0.01, 0.95), 0.036 * m.k, of(LEATHER), { lift: ON + 0.009 });
      // Le collier de poitrail, ses phalères et ses pompons.
      strap(b, site, loop(m.breast), 0.034 * m.k, of(LEATHER));
      const [side, low, mid] = m.breast.slice(2);
      for (const [k, [at, a]] of [side, low, mid, [low[0], TAU - low[1]] as const, [side[0], TAU - side[1]] as const].entries()) {
        const s = raised(site(at, a), 0.014);
        pin(b, s, () => boss(b, (k === 2 ? 0.054 : 0.044) * m.k, bronze, shine));
        if (k % 2 === 0) tassel(b, [s.p[0] + s.n[0] * 0.012, s.p[1] - 0.036 * m.k, s.p[2] + s.n[2] * 0.012], m.k);
      }
    },
    rump: (b) => {
      const site = over(m.rump);
      const map = aft(m, taper);
      cloth(b, site, { nu: 12, nv: 6, map, lift: UNDER, dip: weave });
      const mid = lerp(LAP, m.back, 0.5);
      for (const s of SIDES) {
        teeth(b, site, (t) => map(s, lerp(0.2, 1, t)), [0, s * 0.2], 9, UNDER - 0.001, wool);
        // Un soleil brodé sur chaque hanche.
        paint(b, site, [mid, s * 0.62], UNDER + 0.006, ngon(16, 0.07 * m.k, 0.042 * m.k), cream);
        pin(b, raised(site(mid, s * 0.62), UNDER + 0.01), () => boss(b, 0.026 * m.k, bronze, shine));
      }
      teeth(b, site, (t) => map(lerp(-1, 1, t), 1), [-0.045 * w, 0], 11, UNDER - 0.001, wool);
      // La croupière, trois disques le long de l'échine.
      strap(b, site, [[RIM - 0.02, 0], [m.back, 0]], 0.026 * m.k, of(LEATHER), { lift: UNDER + 0.01, flat: true });
      for (const v of far() ? [0.6] : [0.36, 0.6, 0.84]) pin(b, raised(site(lerp(LAP, m.back, v), 0), UNDER + 0.012), () => boss(b, 0.034 * m.k, bronze, shine));
    },
    neck: (b) => {
      const site = over(m.neck);
      strap(b, site, belt(m.collar), 0.05 * m.k, of(INK), { lift: 0.014, step: 0.42 });
      strap(b, site, belt(m.collar), 0.024 * m.k, team, { lift: 0.018, flat: true, step: 0.42 });
      for (const a of far() ? [0] : [-1.4, -0.7, 0, 0.7, 1.4]) pin(b, raised(site(m.collar, a), 0.016), () => boss(b, (a ? 0.03 : 0.042) * m.k, bronze, shine));
    },
    head: (b) => {
      const site = over(m.skull);
      bridle(b, m, 0.022 * w, of(LEATHER));
      // Le frontal : une goutte de bronze repoussé, du front au nez.
      const [top, low] = [m.brow[0][0] - 0.012, m.nose - 0.015];
      const leaf = (v: number): number => 0.52 * Math.sin(Math.PI * Math.min(1, 0.2 + v * 0.8)) ** 0.8 + 0.06;
      cloth(b, site, { nu: 6, nv: 5, map: (u, v) => [lerp(top, low, v), u * leaf(v)], lift: (u, v) => 0.012 + 0.01 * (1 - u * u) * Math.sin(Math.PI * v), dip: (u) => (Math.abs(u) > 0.6 ? shine : bronze), edge: of('#a4622b', HARD) });
      pin(b, raised(site(lerp(top, low, 0.38), 0), 0.02), () => boss(b, 0.026 * w, shine, team, 8));
      for (const s of SIDES) {
        if (!far()) pin(b, raised(site(m.nose, s * 1.7), 0.01), () => boss(b, 0.02 * w, bronze, shine));
        tassel(b, up(site(m.cheek[2][0], s * m.cheek[2][1]), 0.02), w);
      }
      for (const ring of m.rings) band(b, ring, 0.02 * lerp(m.k, 1, 0.2), shine);
      caps(b, m, BRONZE);
      // Des sonnailles sous les bois ; aux cornes, elles pendent de l'anneau.
      for (const [k, [x, y, z]] of m.hooks.slice(0, far() ? 1 : 2).entries()) for (const s of SIDES) {
        if (k % 2) globe(b, [x * s, y - 0.024, z], 0.017 * lerp(m.k, 1, 0.4), CREAM);
        else bead(b, [x * s, y - 0.002, z], [[0.012, 0, 0.004, 0.004], [-0.012, 0, 0.018, 0.018], [-0.046, 0, 0.027, 0.027], [-0.046, 0, 0, 0]], 1, SHINE, lerp(m.k, 1, 0.4));
      }
    },
  };
};

// ------------------------------------------------------- 3. le Moyen Âge

const STEEL = '#93a1b0';
const BRIGHT = '#c0cbd5';
const BRASS = '#e6b04a';
const brass = of(BRASS, HARD);
const chivalry: Suit = (m) => {
  const w = lerp(m.k, 1, 0.3);
  const thong = of('#7a4a2c');
  const edge = 1.45;
  const deep = 0.3 * lerp(m.k, 1, 0.1);
  /** Où finit l'étoffe, en angle : plus bas aux épaules et aux cuisses, relevée à la taille pour le cavalier. */
  const drop = (low: number, v: number): number => edge + (low / m.wide) * (0.72 + 0.28 * Math.cos((1 - v) * 2.2));
  /** Le dessin de l'étoffe, à chacun le sien : des bandes, un ton par côté, un damier. */
  const cut = (u: number, v: number): Dip => {
    const a = Math.abs(u);
    if (a > 0.9) return cream;
    if (a > 0.8) return brass;
    const odd = m.cut === 'bands' ? Math.floor(v * 5) % 2 : m.cut === 'halves' ? Number(u > 0) : (Math.floor(v * 5) + Math.floor(a * 7)) % 2;
    return odd ? team : fold;
  };
  /** Les languettes du bas, vues des deux côtés. */
  const dags = (b: Builder, site: Site, map: (u: number, v: number) => Place, n: number, lift: number): void => {
    for (const s of SIDES) teeth(b, site, (t) => map(s, t), [0, (s * 0.055 * m.k) / m.wide], n, lift, (k) => (k % 2 ? cream : team), { plump: true, both: true });
  };
  /** Un losange dans un rond, qui n'est le blason de personne. */
  const badge = (b: Builder, site: Site, where: Place, r: number, lift: number): void => {
    paint(b, site, where, lift, ngon(far() ? 6 : 10, r), cream);
    if (far()) return;
    paint(b, site, where, lift + 0.003, ngon(4, r * 0.78), team);
    paint(b, site, where, lift + 0.006, ngon(4, r * 0.34), brass);
  };
  const bells = (b: Builder, site: Site, where: Way, r: number, lift: number): void => {
    for (const [at, a] of where) {
      const [x, y, z] = raised(site(at, a), lift + r * 0.6).p;
      jingle(b, [x, y - r * 0.6, z], r, BRASS);
    }
  };
  return {
    trunk: (b) => {
      const site = falling(m.chest, edge, m.wide);
      const map = fore(m, (v) => drop(deep, v), m.bib);
      cloth(b, site, { nu: 14, nv: 5, map, lift: ON, dip: cut, lined: (u) => Math.abs(u) > 0.6 });
      dags(b, site, map, 7, ON);
      for (const s of SIDES) badge(b, site, map(s * 0.52, 0.32), 0.066 * m.k, ON + 0.008);
      // Une selle à hauts arçons : cuir dedans, couleur dehors, un chant de laiton.
      tree(b, m, [[-0.155, 0.12, 0.095], [-0.128, 0.145, 0.125], [-0.115, 0.14, 0.02], [-0.05, 0.13, 0.002], [0.05, 0.125, 0], [0.112, 0.125, 0.028], [0.128, 0.13, 0.105], [0.15, 0.11, 0.085]], (_, k) => (k === 0.5 || k === 6.5 ? brass : k < 0 || k > 7 ? team : k < 2 || k > 5 ? of('#8a5230', HARD) : of('#c9925c')));
      const low = m.breast.slice(2);
      strap(b, over(m.chest), loop(low), 0.032 * m.k, thong);
      bells(b, over(m.chest), [low[1], low[2], [low[1][0], TAU - low[1][1]]], 0.027 * w, 0.012);
    },
    rump: (b) => {
      const site = falling(m.rump, edge, m.wide * 0.98);
      const map = aft(m, (v) => drop(deep * 1.1, 1 - v), m.back - 0.055 * m.k);
      cloth(b, site, { nu: 14, nv: 6, map, lift: UNDER, dip: (u, v) => (v > 0.84 ? cream : cut(u, v + 0.2)), lined: (u) => Math.abs(u) > 0.6 });
      dags(b, site, map, 7, UNDER);
      for (const s of SIDES) badge(b, site, map(s * 0.5, 0.52), 0.074 * m.k, UNDER + 0.008);
      const at = lerp(LAP, m.back, 0.62);
      strap(b, over(m.rump), [[at + 0.02, -0.8], [at, 0], [at + 0.02, 0.8]], 0.028 * m.k, thong, { lift: UNDER + 0.01 });
      if (!far()) bells(b, over(m.rump), [[at + 0.02, -0.72], [at, 0], [at + 0.02, 0.72]], 0.024 * w, UNDER + 0.012);
    },
    neck: (b) => {
      // L'étoffe habille le cou, ouverte à la gorge ; des lames d'acier en suivent la crête.
      const site = over(m.neck);
      const [low, high] = [-0.02, 0.185];
      cloth(b, site, { nu: 12, nv: 4, map: (u, v) => [lerp(high, low, v), Math.PI + u * (2.3 + 0.3 * v)], lift: 0.014, dip: (u, v) => (v < 0.25 || Math.abs(u) > 0.84 ? cream : cut(u * 0.7, v)) });
      const count = far() ? 2 : 3;
      for (let k = 0; k < count; k++) {
        const y = lerp(high - 0.015, m.collar, k / (count - 1));
        cloth(b, site, { nu: 6, nv: 1, map: (u, v) => [y + lerp(0.032, -0.036, v) * w, Math.PI + u * 0.85 * (1 - 0.12 * v)], lift: (_, v) => 0.026 + v * 0.012, dip: () => of(k % 2 ? STEEL : BRIGHT, HARD), hem: 0.012, edge: brass });
      }
    },
    head: (b) => {
      const site = over(m.skull);
      bridle(b, m, 0.02 * w, thong);
      // Le chanfrein : une lame du front au nez, une arête au milieu, relevée au-dessus des yeux.
      const [top, low] = [m.brow[0][0] - 0.055 * w, m.nose + 0.03];
      const near = (v: number, at: number): number => Math.exp(-(((v - at) / 0.2) ** 2));
      const leaf = (v: number): number => 0.6 + 0.2 * near(v, 0.22) - 0.12 * v;
      cloth(b, site, { nu: 6, nv: 6, map: (u, v) => [lerp(top, low, v), u * leaf(v)], lift: (u, v) => 0.014 + 0.012 * Math.max(0, 1 - Math.abs(u) * 2.4) + 0.014 * u * u * near(v, 0.32), dip: (u) => of(Math.abs(u) > 0.6 ? BRASS : u < 0 ? BRIGHT : STEEL, HARD), hem: 0.016, edge: of('#6d7986', HARD) });
      studs(b, site, [0.12, 0.6, 0.92].flatMap((v) => SIDES.map((s) => [lerp(top, low, v), s * leaf(v) * 0.45] as const)), 0.009 * w, brass, 0.018);
      // Un panache à la nuque, entre les cornes ou les bois.
      const poll = raised(site(top + 0.014, 0), 0.016);
      pin(b, poll, () => boss(b, 0.026 * w, brass, of(BRIGHT, HARD)));
      for (const [x, long, hue] of far() ? [[0, 1, '#ffffff'] as const] : [[0.4, 0.75, CREAM], [-0.4, 0.75, CREAM], [0, 1, '#ffffff']] as const) {
        const line = [[0, 0, 0], [0.12, 0.1, 0.02], [0.3, 0.19, -0.03], [0.42, 0.2, -0.12]].map(([f, y, z]): Vec3 => [x * f * w * 0.5, poll.p[1] + y * w * long, poll.p[2] + z * w * long]);
        stem(b, line, (u) => (u > 0.99 ? 0 : 0.036 * w * Math.sin(Math.PI * (0.12 + u * 0.75))), hue, { around: 5, steps: 1, finish: x ? MATT : TEAM });
      }
      for (const ring of m.rings.slice(0, 1)) band(b, ring, 0.02 * lerp(m.k, 1, 0.2), of(STEEL, HARD));
      caps(b, m, BRIGHT);
      if (m.hooks.length > 2) for (const [x, y, z] of m.hooks.slice(0, far() ? 1 : 2)) for (const s of SIDES) jingle(b, [x * s, y - 0.014, z], 0.019 * lerp(m.k, 1, 0.4), BRASS);
    },
  };
};

// ------------------------------------------------------- 4. l'industrie

const HIDE = '#7a4b2d';
const TAN = '#a9683a';
const COPPER = '#c96f3d';
const LAMP: Finish = { glow: 3, vary: 0, snow: 0 };
const tanned = of(HIDE, HARD);
const tan = of(TAN, HARD);
const gilt = of('#f4cb66', HARD);
/** Une lanterne de laiton, posée ou pendue ; elle s'allume le soir. */
const lantern = (b: Builder, p: Vec3, s: number): void => void b.move(...(p as [number, number, number]), () => b.size(s, s, s, () => {
  brass(b);
  b.lathe([[0.03, -0.012], [0.029, 0.01], [0.02, 0.013]], 7);
  b.use('#ffe3a1', LAMP).lathe([[0.019, 0.012], [0.024, 0.03], [0.018, 0.056]], 7);
  brass(b);
  b.lathe([[0.029, 0.054], [0.012, 0.074], [0.008, 0.086]], 7);
  if (!far()) b.tube([[-0.014, 0.066, 0], [-0.015, 0.09, 0], [0, 0.102, 0], [0.015, 0.09, 0], [0.014, 0.066, 0]], 0.0035, 3);
}));
/** Une sacoche couchée contre le flanc : y sort, z descend. */
const pouch = (b: Builder, s: Spot, [wide, high, deep]: Vec3, sack: Dip, flap: Dip, buckle: Dip): void => pin(b, s, () => {
  sack(b);
  b.move(0, deep * 0.45, high * 0.06, () => b.box(wide, deep, high, { bevel: 0.13 * wide, middle: true, taper: 0.88 }));
  flap(b);
  b.move(0, deep * 0.52, -high * 0.24, () => b.box(wide * 1.07, deep * 1.06, high * 0.54, { bevel: 0, middle: true, taper: 0.9 }));
  if (far()) return;
  for (const x of [-0.25, 0.25]) {
    slip(b, x * wide, deep * 1.07, -high * 0.06, wide * 0.13, high * 0.62, of(DARK, HARD));
    slip(b, x * wide, deep * 1.07 + 0.003, high * 0.12, wide * 0.2, high * 0.13, buckle);
  }
});
const foundry: Suit = (m) => {
  const w = lerp(m.k, 1, 0.3);
  const housing = (u: number, open: number): Dip => (Math.max(Math.abs(u), open) > 0.84 ? of(BRASS) : team);
  /** Une lame de tôle à clin, son chant de laiton et ses rivets. */
  const lame = (b: Builder, site: Site, [at, a]: Place, [long, turn]: readonly [number, number], hue: string, lift: number): void => {
    const map = (u: number, v: number): Place => [at + (v - 0.5) * long * (1 - 0.18 * u * u), a + u * turn * (1 - 0.12 * v)];
    cloth(b, site, { nu: 4, nv: 2, map, lift: (u, v) => lift + 0.008 * (1 - u * u) * Math.sin(Math.PI * v), dip: () => of(hue, HARD), hem: 0.018, edge: brass });
    studs(b, site, [[-0.72, 0.22], [0.72, 0.22], [-0.72, 0.8], [0.72, 0.8]].map(([u, v]) => map(u, v)), 0.0095 * w, gilt, lift + 0.003);
  };
  return {
    trunk: (b) => {
      const site = over(m.chest);
      cloth(b, site, { nu: 12, nv: 5, map: fore(m, () => 1.5), lift: ON, dip: (u, v) => housing(u, 1 - v) });
      // La selle de cuir : un pommeau, un troussequin, un quartier cousu de chaque côté.
      for (const s of SIDES) cloth(b, site, { nu: 2, nv: 3, map: (u, v) => [m.seat[2] + 0.02 + u * lerp(0.08, 0.05, v) * m.k ** 0.5, s * lerp(0.5, 1.12, v)], lift: 0.03, dip: () => tan, edge: tanned });
      tree(b, m, [[-0.145, 0.11, 0.045], [-0.124, 0.14, 0.062], [-0.1, 0.145, 0.03], [-0.04, 0.132, 0.002], [0.05, 0.115, 0], [0.105, 0.105, 0.022], [0.128, 0.085, 0.056], [0.146, 0.06, 0.045]], (a, k) => (k === 0.5 ? gilt : k > 6 ? brass : Math.abs(Math.sin(a)) < 0.42 ? tan : tanned));
      strap(b, site, belt(m.seat[2] + 0.01, 1.2), 0.036 * m.k, tanned, { lift: ON + 0.009 });
      // Le plastron : des lames à clin sur une sangle, un médaillon au milieu.
      strap(b, site, loop(m.breast), 0.034 * m.k, tanned, { flat: true });
      const hues = ['#66747f', '#7d8b97', '#96a4af'];
      const [p, q, t] = m.breast.slice(1);
      for (const s of SIDES) for (const [k, [f, long, turn]] of (far() ? [[0.7, 0.16, 0.4]] : [[0.58, 0.115, 0.42], [1.05, 0.095, 0.36]]).entries()) {
        lame(b, site, [lerp(p[0], q[0], f), s * lerp(p[1], q[1], f)], [long * m.k, turn], hues[k], 0.016 + 0.009 * k);
      }
      lame(b, site, [t[0] - 0.01 * m.k, Math.PI], [0.075 * m.k, 0.62], hues[2], 0.026);
      pin(b, raised(site(t[0], Math.PI), 0.032), () => boss(b, 0.036 * m.k, brass, of(COPPER, HARD)));
    },
    rump: (b) => {
      const site = over(m.rump);
      // Une housse à pointes, galonnée, sous la couverture roulée.
      cloth(b, site, { nu: 12, nv: 6, map: (u, v) => [lerp(LAP, m.back, v * (0.84 + 0.16 * Math.abs(u) ** 1.5)), u * (1.5 + 0.26 * v ** 2)], lift: UNDER, dip: housing });
      strap(b, site, [[RIM - 0.05, 0], [m.back - 0.045 * m.k, 0]], 0.028 * m.k, tanned, { lift: UNDER + 0.008, flat: true });
      strap(b, site, [[-0.12 * w, -1.5], [-0.12 * w, 1.5]], 0.03 * m.k, tanned, { lift: UNDER + 0.008, step: 0.4 });
      const roll = walk(site, [[-0.125 * w, -0.8], [-0.125 * w, 0.8]], 0.045 * w, 0.27).map((s) => s.p);
      const r = 0.036 * w;
      for (let k = 1; k < roll.length; k++) {
        (k === 2 || k === roll.length - 2 ? cream : team)(b);
        b.tube([roll[k - 1], roll[k]], r, 7);
      }
      for (const [end, next] of [[roll[0], roll[1]], [roll[roll.length - 1], roll[roll.length - 2]]]) pin(b, { p: end, n: unit(sub(end, next)) }, () => slab(b, 7, r, cream));
      const z = lerp(-0.12 * w, m.back, 0.42);
      for (const s of SIDES) pouch(b, raised(site(z, s * 1.32), UNDER + 0.006), [0.13 * m.k, 0.15 * m.k, 0.066 * w], tan, tanned, gilt);
      lantern(b, raised(site(m.back - 0.02 * m.k, 0), 0.016).p, w);
    },
    neck: (b) => {
      const site = over(m.neck);
      strap(b, site, belt(m.collar), 0.05 * m.k, tanned, { lift: 0.016, step: 0.42 });
      strap(b, site, belt(m.collar), 0.02 * m.k, team, { lift: 0.02, flat: true, step: 0.42 });
      studs(b, site, [-2.5, -1.9, -1.3, -0.7, 0.7, 1.3, 1.9, 2.5].map((a) => [m.collar, a] as const), 0.012 * w, gilt, 0.02);
      pin(b, raised(site(m.collar, 0), 0.02), () => boss(b, 0.036 * m.k, brass, of(COPPER, HARD)));
    },
    head: (b) => {
      const site = over(m.skull);
      bridle(b, m, 0.023 * w, tanned);
      studs(b, site, [...m.brow.slice(1).flatMap(([at, a]) => SIDES.map((s) => [at, a * s] as const)), [m.nose, 0.6], [m.nose, -0.6]], 0.009 * w, gilt, 0.01);
      // Une plaque de laiton rivetée au front, une bande de cuir jusqu'au nez.
      const top = m.brow[0][0];
      strap(b, site, [[top, 0], [m.nose, 0]], 0.024 * w, tanned, { lift: 0.012, flat: true });
      cloth(b, site, { nu: 4, nv: 3, map: (u, v) => [lerp(top - 0.012, lerp(top, m.nose, 0.56), v), u * 0.46 * (1 - 0.6 * v * v)], lift: (u) => 0.012 + 0.01 * (1 - u * u), dip: () => brass, edge: of('#a87520', HARD) });
      studs(b, site, [[top, 0.27], [top, -0.27], [lerp(top, m.nose, 0.44), 0]], 0.0095 * w, of(COPPER, HARD), 0.022);
      for (const s of SIDES) {
        pin(b, raised(site(m.nose, s * 1.7), 0.01), () => boss(b, 0.022 * w, gilt, tanned));
        // Une œillère derrière chaque œil, ouverte vers l'avant.
        const [ex, ey, ez] = m.eye;
        b.move(s * (ex + 0.006), ey, ez - 0.052 * w, () => b.turn(s * 0.5, () => {
          const shell = [-1, -0.33, 0.33, 1].map((t) => [0, 1].map((k): Vec3 => [s * (0.006 + k * 0.034) * w, t * 0.044 * w * (1 - k * 0.16), (k * 0.028 - Math.abs(t) * 0.006) * w]));
          for (let k = 1; k < 4; k++) {
            const quad = [shell[k - 1][0], shell[k][0], shell[k][1], shell[k - 1][1]];
            tanned(b);
            toward(b, quad, [s * 0.4, 0, -1]);
            tan(b);
            toward(b, quad.map(([x, y, z]): Vec3 => [x, y, z + 0.004]), [-s * 0.4, 0, 1]);
          }
        }));
      }
      for (const ring of m.rings) band(b, ring, 0.022 * lerp(m.k, 1, 0.2), brass);
      caps(b, m, BRASS);
      // Sous les palmes de l'élan, une paire de fanaux.
      if (!m.tips.length) for (const s of SIDES) lantern(b, [m.hooks[1][0] * s, m.hooks[1][1] - 0.085, m.hooks[1][2]], 0.82);
    },
  };
};

// ------------------------------------------------------- 5. l'atome

const SHELLAC = '#fbf1dd';
const MUSTARD = '#dba63a';
const SLATE = '#5e6b76';
const mint = of('#8fd3c0', HARD);
const chrome = of('#c7d3db', HARD);
const rubber = of('#454c57', HARD);
const atomic: Suit = (m) => {
  const w = lerp(m.k, 1, 0.3);
  const pale = of('#ffffff', DYED);
  /** Une couverture piquée : chaque carreau se gonfle. */
  const quilt = (b: Builder, site: Site, map: (u: number, v: number) => Place, nv: number, lift: number, open: (v: number) => number): void =>
    cloth(b, site, { nu: 12, nv, map, lift, puff: 0.012 * w, hem: 0.02, edge: of(SHELLAC), dip: (u, v) => (Math.max(Math.abs(u), open(v)) > 0.85 ? of(SHELLAC) : (Math.floor((u + 1) * 6) + Math.floor(v * nv)) % 2 ? team : pale) });
  /** Une boucle de plastique. */
  const clip = (b: Builder, s: Spot, r: number, way?: Vec3): void => pin(b, s, () => {
    rubber(b);
    b.box(r * 1.7, r * 0.5, r * 2, { bevel: 0, middle: true });
    if (!far()) slip(b, 0, r * 0.25 + 0.002, 0, r * 0.9, r * 1.1, chrome);
  }, way);
  return {
    trunk: (b) => {
      const site = over(m.chest);
      quilt(b, site, fore(m, () => 1.5), 4, ON, (v) => 1 - v);
      // Une selle moulée d'une pièce, menthe et crème, et sa poignée chromée.
      tree(b, m, [[-0.145, 0.1, 0.045], [-0.13, 0.14, 0.064], [-0.105, 0.15, 0.04], [-0.05, 0.142, 0.004], [0.05, 0.128, 0], [0.1, 0.12, 0.026], [0.13, 0.095, 0.044], [0.145, 0.06, 0.024]], (a, k) => (Math.abs(Math.sin(a)) < 0.7 && k > 0.9 && k < 6 ? of(SHELLAC, HARD) : mint));
      const [, y, z] = m.seat;
      chrome(b);
      b.tube([[-0.055, y + 0.005, z + 0.122], [-0.05, y + 0.06, z + 0.142], [0.05, y + 0.06, z + 0.142], [0.055, y + 0.005, z + 0.122]], 0.009, 6);
      // De larges sangles sous le ventre, une au poitrail.
      for (const [dz, hue] of [[-0.04, MUSTARD], [0.05, SLATE]] as const) strap(b, site, belt(m.seat[2] + dz, 1.42), 0.05 * m.k, of(hue), { step: 0.4 });
      strap(b, site, loop(m.breast), 0.058 * m.k, of(MUSTARD));
      strap(b, site, loop(m.breast), 0.02 * m.k, of(SHELLAC), { lift: 0.017, flat: true });
      for (const s of SIDES) clip(b, raised(site(m.breast[2][0], s * m.breast[2][1]), 0.018), 0.028 * w);
      // Un catadioptre au milieu du poitrail.
      pin(b, raised(site(m.breast[4][0], Math.PI), 0.016), () => boss(b, 0.042 * w, chrome, of('#ff8a4a', LAMP), 8));
    },
    rump: (b) => {
      const site = over(m.rump);
      quilt(b, site, aft(m, (v) => 1.5 - 0.2 * v * v), 5, UNDER, (v) => v);
      const z = lerp(-0.08, m.back, 0.45);
      strap(b, site, [[z, -1.4], [z, 1.4]], 0.052 * m.k, of(MUSTARD), { lift: UNDER + 0.018 });
      const [wide, high, deep]: Vec3 = [0.14 * m.k, 0.14 * m.k, 0.075 * w];
      // D'un côté, une sacoche de toile ; de l'autre, la petite radio et son antenne.
      pouch(b, raised(site(z, -1.32), UNDER + 0.01), [wide, high, deep], of('#c9b083'), of('#a98f62'), rubber);
      pin(b, raised(site(z, 1.32), UNDER + 0.01), () => {
        mint(b);
        b.move(0, deep * 0.5, 0, () => b.box(wide, deep, high, { bevel: 0.022 * w, middle: true }));
        slip(b, 0, deep + 0.002, 0, wide * 0.8, high * 0.78, of(SHELLAC, HARD));
        if (far()) return;
        for (const k of [0, 1, 2]) slip(b, -wide * 0.16, deep + 0.004, high * (0.04 + k * 0.12), wide * 0.38, high * 0.05, rubber);
        slip(b, 0, deep + 0.004, -high * 0.22, wide * 0.62, high * 0.16, of('#a4ec72', LAMP));
        b.move(wide * 0.22, deep + 0.002, high * 0.15, () => boss(b, wide * 0.13, chrome, mint));
      });
      // Une antenne souple, un fanion à la couleur du joueur au bout.
      const foot = raised(site(z - 0.02, 0.86), UNDER + 0.02).p;
      const mast = [0, 0.35, 0.7, 1].map((t): Vec3 => [foot[0] + 0.03 * t, foot[1] + 0.42 * w * t, foot[2] - 0.09 * t * t]);
      rubber(b);
      b.move(...(foot as [number, number, number]), () => b.lathe([[0.022 * w, -0.02], [0.018 * w, 0.03], [0.006, 0.055]], 6));
      chrome(b);
      b.tube(mast, [0.0065, 0.0055, 0.0045, 0.0035], 4);
      globe(b, mast[3], 0.014, '#ff6a4a', HARD);
      const flag: Vec3[] = [mast[3], [mast[2][0], mast[2][1] + 0.02, mast[2][2]], [mast[3][0] + 0.012, mast[3][1] - 0.05, mast[3][2] - 0.19 * w]];
      team(b);
      for (const s of SIDES) toward(b, flag, [s, 0, 0]);
    },
    neck: (b) => {
      const site = over(m.neck);
      strap(b, site, belt(m.collar), 0.058 * m.k, of(MUSTARD), { lift: 0.015, step: 0.42 });
      strap(b, site, belt(m.collar), 0.02 * m.k, of(SHELLAC), { lift: 0.019, flat: true, step: 0.42 });
      for (const s of SIDES) clip(b, raised(site(m.collar, s * 1.5), 0.019), 0.024 * w, [0, 0, 1]);
    },
    head: (b) => {
      const site = over(m.skull);
      bridle(b, m, 0.028 * w, of(SLATE), false);
      for (const s of SIDES) if (!far()) clip(b, raised(site(m.nose, s * 1.7), 0.01), 0.016 * w);
      // Les lunettes : deux gros verres d'ambre, un pont sur le nez, un élastique vers la nuque.
      const [ex, ey, ez] = m.eye;
      const r = 0.041 * lerp(m.k, 1, 0.45);
      const turn = Math.atan2(ex, ey - 0.012);
      strap(b, site, [[ez + 0.03, -0.75], [ez + 0.034, 0], [ez + 0.03, 0.75]], 0.022 * w, rubber, { lift: 0.014 });
      for (const s of SIDES) {
        const n = unit([s, 0.24, 0.62]);
        strap(b, site, [[ez - 0.02, s * turn], [ez - 0.1, s * (turn + 0.12)]], 0.034 * w, team, { lift: 0.016 });
        pin(b, { p: [s * ex + n[0] * 0.014, ey + n[1] * 0.014, ez + n[2] * 0.014], n }, () => {
          rubber(b);
          b.lathe([[r * 1.12, -0.016], [r * 1.22, 0.006], [r, 0.01]], 10);
          b.use('#f2a93c', GLAZE).lathe([[r * 1.02, 0.008], [r * 0.62, 0.016]], 10);
          b.move(0, 0.016, 0, () => slab(b, 10, r * 0.62, of('#f7b84e', GLAZE)));
          if (!far()) slip(b, -r * 0.24, 0.0175, -r * 0.3, r * 0.42, r * 0.3, of('#fff4d6', GLAZE));
        });
      }
      for (const ring of m.rings.slice(0, 1)) band(b, ring, 0.02 * lerp(m.k, 1, 0.2), of(MUSTARD, HARD));
      caps(b, m, '#ff8a4a');
    },
  };
};

// ------------------------------------------------------- 6. les étoiles

const GLOW: Finish = { ...GLAZE, glow: 3 };
const clay = of(CERAMIC, GLAZE);
const blush = of(BLUSH, GLAZE);
const lit = of(AQUA, GLOW);
const gold = of(GOLD, { ...GLAZE, glow: 1 });
const honey = of(HONEY, GLAZE);
/** Un cabochon de lumière serti d'or. */
const gem = (b: Builder, r: number): void => boss(b, r, gold, lit, 8);
const starry: Suit = (m) => {
  const w = lerp(m.k, 1, 0.3);
  /** Une coque ronde et bombée, un filet de lumière aux deux tiers. */
  const dish = (b: Builder, site: Site, [at, a]: Place, [long, turn]: readonly [number, number], heart: Dip, lift: number): void => {
    const n = far() ? 7 : 12;
    const on = (k: number, f: number): Vec3 => {
      const t = (k / n) * TAU;
      return up(site(at + Math.cos(t) * long * f, a + Math.sin(t) * turn * f), lift + 0.026 * w * (1 - f * f));
    };
    const out = site(at, a).n;
    const rings: ReadonlyArray<readonly [number, number, Dip]> = far() ? [[0, 0.6, heart], [0.6, 1, clay]] : [[0, 0.56, heart], [0.56, 0.68, lit], [0.68, 1, clay]];
    for (let k = 0; k < n; k++) {
      for (const [f, g, dip] of rings) {
        dip(b);
        toward(b, [on(k, f), on(k, g), on(k + 1, g), on(k + 1, f)], out);
      }
      if (far()) continue;
      const [p, q] = [on(k, 1), on(k + 1, 1)];
      blush(b);
      toward(b, [p, q, up({ p: q, n: out }, -lift), up({ p, n: out }, -lift)], sub(p, on(k, 0)));
    }
  };
  return {
    trunk: (b) => {
      const site = over(m.chest);
      // Une coque à la couleur du joueur, un joint de lumière, un bord de céramique.
      cloth(b, site, { nu: 12, nv: 5, map: fore(m, (v) => 1.34 + 0.12 * v), lift: ON, dip: (u, v) => (Math.abs(u) > 0.84 || v < 0.2 ? clay : team), edge: blush });
      if (!far()) strap(b, site, row(9, 1.12).map((a) => [lerp(m.front, RIM, 0.2), a] as const), 0.014 * w, lit, { lift: ON + 0.005, flat: true, step: 0.6 });
      const [p, , t, low] = m.breast.slice(1);
      for (const s of SIDES) dish(b, site, [p[0] + 0.02 * m.k, s * (p[1] + 0.2)], [0.11 * m.k, 0.46], clay, 0.024);
      strap(b, site, loop([[p[0] + 0.1 * m.k, p[1] + 0.35], t, low]), 0.03 * w, clay, { lift: 0.014 });
      pin(b, raised(site(low[0], Math.PI), 0.014), () => gem(b, 0.046 * w));
      // La selle flotte : une seule courbe, du pommeau au dossier, au-dessus d'un halo.
      const [, y, z] = m.seat;
      const curve = [[-0.18, 0.125, 0.03], [-0.145, 0.06, 0.075], [-0.085, 0.012, 0.1], [0, 0, 0.105], [0.08, 0.008, 0.09], [0.13, 0.045, 0.06], [0.155, 0.095, 0.018]] as const;
      const n = far() ? 2 : 6;
      const at = (k: number, i: number, thick: number): Vec3 => {
        const [u, [dz, rise, wide]] = [(i / n) * 2 - 1, curve[k]];
        return [u * wide * lerp(m.k, 1, 0.45), y + rise - thick * (1 - u * u * 0.8), z + dz];
      };
      for (let k = 1; k < curve.length; k++) for (let i = 0; i < n; i++) {
        const quad = (thick: number): Vec3[] => [at(k - 1, i, thick), at(k - 1, i + 1, thick), at(k, i + 1, thick), at(k, i, thick)];
        const rim = !far() && (i === 0 || i === n - 1);
        const lean = k < 3 ? 0.6 : k > 4 ? -0.6 : 0;
        (rim ? gold : k > 1 && k < 6 ? honey : clay)(b);
        toward(b, quad(0), [0, 1, lean]);
        (rim ? gold : clay)(b);
        toward(b, quad(0.02), [0, -1, -lean]);
      }
      const around = far() ? 8 : 14;
      const halo = Array.from({ length: around }, (_, k) => [1, 0.72].map((f) => {
        const a = (k / around) * TAU;
        return raised(site(z - 0.012 + Math.cos(a) * 0.088 * f, (Math.sin(a) * 0.118 * lerp(m.k, 1, 0.3) * f) / m.wide), ON + 0.006);
      }));
      lit(b);
      for (const [k, q] of halo.entries()) {
        const r = halo[(k + 1) % around];
        toward(b, [q[0].p, r[0].p, r[1].p, q[1].p], q[0].n);
      }
    },
    rump: (b) => {
      const site = over(m.rump);
      // Trois coques à clin, de la taille à la queue ; un joint de lumière au bord de chacune.
      const count = 3;
      const span = (m.back - LAP) / count;
      for (let k = 0; k < count; k++) {
        const [z, reach, lift] = [LAP + span * k, 1.46 - k * 0.12, UNDER + 0.005 * (count - k)];
        const bow = (a: number): number => 0.024 * m.k * Math.cos((a / reach) * 1.5);
        cloth(b, site, { nu: 12, nv: 2, map: (u, v) => [z + v * 1.1 * span - bow(u * reach) * v, u * reach], lift: (_, v) => lift + 0.014 * v, dip: (u) => (Math.abs(u) > 0.82 ? clay : team), edge: clay, hem: 0.016 });
        if (!far()) strap(b, site, row(9, reach * 0.82).map((a) => [z + 1.02 * span - bow(a), a] as const), 0.014 * w, lit, { lift: lift + 0.022, flat: true, step: 0.6 });
      }
      for (const s of SIDES) dish(b, site, [lerp(LAP, m.back, 0.72), s * 1.62], [0.105 * m.k, 0.46], clay, 0.032);
    },
    neck: (b) => {
      // Des anneaux ouverts à la gorge, un joint de lumière entre deux.
      const site = over(m.neck);
      const count = far() ? 2 : 3;
      for (let k = 0; k < count; k++) {
        const y = lerp(0.18, m.collar + 0.005, k / (count - 1));
        cloth(b, site, { nu: 10, nv: 2, map: (u, v) => [y + lerp(0.018, -0.02, v) * w + 0.012 * (1 - u * u), Math.PI + u * (1.9 - k * 0.1)], lift: (_, v) => 0.014 + 0.01 * Math.sin(Math.PI * v), dip: (u) => (k === 1 ? team : Math.abs(u) > 0.8 ? honey : clay), edge: blush });
        if (k && !far()) strap(b, site, row(8, 1.7).map((a) => [y + 0.026 * w + 0.012, Math.PI + a] as const), 0.012 * w, lit, { lift: 0.012, flat: true, step: 0.6 });
      }
    },
    head: (b) => {
      const site = over(m.skull);
      // Un masque d'une seule pièce, fendu d'un trait de lumière.
      const [top, low] = [m.brow[0][0] - 0.05 * w, m.nose + 0.025];
      const leaf = (v: number): number => 0.74 * Math.sin(Math.PI * (0.24 + 0.66 * v)) ** 0.7;
      cloth(b, site, { nu: 8, nv: 5, map: (u, v) => [lerp(top, low, v), u * leaf(v)], lift: (u, v) => 0.014 + 0.008 * (1 - u * u) * Math.sin(Math.PI * v), dip: (u) => (Math.abs(u) > 0.7 ? honey : clay), edge: blush });
      strap(b, site, [[lerp(top, low, 0.16), 0], [lerp(top, low, 0.9), 0]], 0.014 * w, lit, { lift: 0.024, flat: true });
      pin(b, raised(site(lerp(top, low, 0.3), 0), 0.022), () => gem(b, 0.026 * w));
      strap(b, site, belt(m.nose, 0.5), 0.022 * w, clay, { lift: 0.01, step: 0.42, flat: true });
      for (const s of SIDES) {
        strap(b, site, m.cheek.map(([at, a]) => [at, a * s] as const), 0.022 * w, clay, { lift: 0.01, flat: true });
        if (!far()) pin(b, raised(site(m.nose, s * 1.7), 0.01), () => gem(b, 0.022 * w));
      }
      for (const [k, ring] of m.rings.entries()) band(b, ring, (k ? 0.012 : 0.022) * lerp(m.k, 1, 0.2), k ? lit : clay);
      caps(b, m, AQUA, GLOW);
      // Un fil de lumière tendu d'un bois à l'autre, ou sous chaque palme.
      if (m.hooks.length < 3 || far()) return;
      const pearl = (p: Vec3, r: number): void => globe(b, p, r, '#cffff6', { ...GLAZE, glow: 2 }, 1.4);
      const thread = (line: readonly Vec3[]): void => {
        lit(b);
        b.tube(line, 0.0045, 4);
      };
      if (m.tips.length) {
        const [x, y, z] = m.rings[1].p;
        thread([-1, -0.6, -0.2, 0.2, 0.6, 1].map((t): Vec3 => [t * x, y - 0.075 * (1 - t * t), z + 0.05 * (1 - t * t)]));
        pearl([0, y - 0.09, z + 0.05], 0.016);
      } else for (const s of SIDES) {
        thread(m.hooks.map(([x, y, z]): Vec3 => [x * s, y - 0.012, z + 0.004]));
        for (const [x, y, z] of m.hooks) pearl([x * s, y - 0.024, z], 0.012);
      }
    },
  };
};

// ------------------------------------------------------- la sellerie

const MOUNTS: Record<string, Mount> = { aurochs: AUROCHS, deer: DEER, moose: MOOSE };
const SUITS: readonly Suit[] = [stone, antique, chivalry, foundry, atomic, starry];

export const HERD_TACK: Record<string, () => MeshData> = Object.fromEntries(
  Object.entries(MOUNTS).flatMap(([beast, m], i) => SUITS.flatMap((suit, age) => Object.entries(suit(m)).map(([piece, draw], k) => [`tack:${beast}:${piece}@${age + 1}`, part(6100 + i * 100 + age * 10 + k, draw)]))),
);
