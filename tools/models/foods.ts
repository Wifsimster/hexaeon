import { WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { cross, lerp, sub, unit, type Affine, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type MeshData } from './lib/engine/mesh.ts';
import {
  along, away, axe, basket, bones, CLAY, cloth, cover, CREAM, cream, crown, heap, jar, knot, pan, pegs, pennon, pile, pole, rafters,
  ROPE, rock, scaffold, sheaf, TAU, team, tuft, WHITE, type Plan, type Spot, type Stage,
} from './buildings.ts';

/**
 * Ce qui nourrit le village change avec le terrain : le champ de la prairie est dans `buildings.ts`, voici les ruches de la forêt,
 * les nasses du marais, les chèvres de la montagne, le jardin de cendre du volcan et la pêcherie de la côte.
 * Même disque que le champ, trois états par la même fonction. Les gens marchent sur un cercle de 0,40 : rien de gros n'y est posé.
 */

/** Les bois et les pierres de `docs/terrains.md`. */
const WET = ['#5d4d3b', '#75624a', '#8d7859'] as const;
const DRIFT = ['#d8cfbe', '#c9bfae', '#e6dfd0'] as const;
const REED = { low: '#8f9a5e', high: '#c3c489' } as const;
const TIMBER = ['#6f4a2c', '#825836', '#94683f'] as const;
const CLIFF = ['#a9a39a', '#bcb5a9', '#cfc8bb'] as const;
const BASALT = ['#3a363e', '#46424a', '#544f59'] as const;

type Reach = (a: number) => number;
type Shade = string | ((a: number) => string);
interface Row { r: Reach; y: number | Reach; c: Shade; vary?: number; water?: boolean }

const flat = (r: number): Reach => () => r;
/** Le bord du disque, jamais tout à fait rond. */
const rim = (r: number, p: number): Reach => (a) => r + 0.026 * Math.sin(a * 2 + p) + 0.018 * Math.sin(a * 3 + p * 2.3);
/** Une part de ce bord ; plus on s'en approche, moins l'anneau ondule, pour ne jamais le croiser. */
const share = (edge: Reach, f: number, p = f * 9): Reach => (a) => edge(a) * f * (1 + Math.min(1, (1 - f) * 7) * (0.05 * Math.sin(a * 3 + p) + 0.03 * Math.sin(a * 7 + p * 0.6)));
/** Un point du disque : `u` en tours (0 devant, un quart à droite), `r` depuis le milieu. */
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
const arc = (r: number): Plan => (u) => [Math.sin(u * TAU) * r, Math.cos(u * TAU) * r];
/** Pose quelque chose au bord, la face tournée vers le milieu. */
const inward = (b: Builder, u: number, r: number, draw: () => void, y = 0, spin = 0): void => void b.move(...polar(u, r, y), () => b.turn(u * TAU + Math.PI + spin, draw));

/** Un sol fait d'anneaux, du milieu vers le bord : rayon, hauteur et couleur de chacun. */
function land(b: Builder, rows: readonly Row[], n = 34): void {
  const at = ({ r, y }: Row, k: number): Vec3 => {
    const a = (k / n) * TAU;
    return [Math.sin(a) * r(a), typeof y === 'number' ? y : y(a), Math.cos(a) * r(a)];
  };
  rows.slice(1).forEach((row, i) => {
    for (let k = 0; k < n; k++) {
      b.use(typeof row.c === 'string' ? row.c : row.c(((k + 0.5) / n) * TAU), row.water ? { glow: 1, snow: 0, vary: 0.02 } : { vary: row.vary ?? 0.028, snow: 0.85 });
      const quad = [at(row, k), at(row, k + 1), at(rows[i], k + 1), at(rows[i], k)];
      b.face(i === 0 ? quad.slice(0, 3) : quad);
    }
  });
}
/** Une tache plate sur le sol : mousse, sable mouillé, terre remuée. */
const patch = (b: Builder, x: number, z: number, r: number, color: string, y = 0.034, thick = 0.007): void =>
  void b.use(color, { vary: 0.04, snow: 0.8 }).move(x, y, z, () => b.lathe([[r, -0.012], [r * 0.8, thick * 0.7], [0, thick]], 9, { smooth: false, rough: 0.16 }));

/** Un bois du pays, coupé aux deux bouts : `pole`, mais dans la teinte que l'on veut jusqu'à la tranche. */
function beam(b: Builder, from: Vec3, to: Vec3, r: number, hue: string, o: { around?: number; bend?: number; thin?: number } = {}): void {
  const { around = 6, bend = 0.5, thin = 0.88 } = o;
  const m = along(from, to, 0.5);
  const j = (): number => (b.random() - 0.5) * r * bend * 2;
  b.use(hue, { vary: 0.07, snow: 0.5 }).tube(bend < 0.25 ? [from, to] : [from, [m[0] + j(), m[1] + j() * 0.6, m[2] + j()], to], bend < 0.25 ? [r * 1.05, r * thin] : [r * 1.05, r, r * thin], around);
  for (const [end, start, k] of [[to, from, thin], [from, to, 1.05]] as ReadonlyArray<readonly [Vec3, Vec3, number]>) {
    b.use(mix(hue, '#fff0d2', 0.38), { vary: 0.04, snow: 0.5 }).within(aim(end, start), () => b.face(Array.from({ length: around }, (_, q): Vec3 => [Math.sin((q / around) * TAU) * r * k, 0.0005, Math.cos((q / around) * TAU) * r * k])));
  }
}
/** Le rondin `k` d'une pile couchée le long de x : quatre en bas, les autres par-dessus. */
const stack = (b: Builder, k: number, half: number, y: number, hue: string): void => {
  const [row, i] = k < 4 ? [0, k] : [1, k - 3.5];
  beam(b, [-half - b.random() * 0.02, y + row * 0.045, -0.08 + i * 0.055], [half + b.random() * 0.02, y + row * 0.045, -0.08 + i * 0.055], 0.026, hue);
};
/** Le repère d'une tranche : y sort du bois. */
function aim(end: Vec3, start: Vec3): Affine {
  const y = unit(sub(end, start));
  const x = unit(cross(y, Math.abs(y[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
  const z = cross(x, y);
  return [x[0], y[0], z[0], end[0], x[1], y[1], z[1], end[1], x[2], y[2], z[2], end[2]];
}
/** Un coussin de mousse. */
const moss = (b: Builder, x: number, y: number, z: number, r: number, color = b.random() < 0.5 ? '#6d8a3a' : '#809c43'): void =>
  void b.use(color, { vary: 0.07, snow: 0.9 }).move(x, y, z, () => b.turn(b.random() * 6, () => b.size(1, 1, 0.8, () => b.lathe([[r, -0.01], [r * 0.8, r * 0.2], [r * 0.3, r * 0.3], [0, r * 0.31]], 8, { smooth: false, rough: 0.14 }))));
/** Une aiguille de roche à facettes. */
const crag = (b: Builder, x: number, y: number, z: number, r: number, h: number, hue: string): void =>
  void b.use(hue, { vary: 0.07, snow: 1 }).move(x, y, z, () => b.turn(b.random() * 6, () => b.pitch((b.random() - 0.5) * 0.2, () => b.lathe([[r * 1.12, -0.12], [r, h * 0.38], [r * 0.66, h * 0.74], [r * 0.2, h * 0.97], [0, h]], 7, { smooth: false, rough: 0.13 }))));

// ------------------------------------------------------------- bêtes, poissons, plantes

/** Un poisson pendu par la queue, la tête en bas, à plat dans le plan xy. */
function fish(b: Builder, x: number, y: number, z: number, s: number, hue: string, yaw = 0): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s * 0.5, () => {
    b.use(hue, { vary: 0.06, snow: 0.2, sway: 0.012 }).lathe([[0, -0.2], [0.03, -0.165], [0.04, -0.12], [0.022, -0.05], [0.009, -0.022]], 6);
    b.use(mix(hue, '#5b4a44', 0.3), { snow: 0.2, sway: 0.012 }).slab([[-0.008, -0.03], [0.008, -0.03], [0.036, 0.012], [0, 0], [-0.036, 0.012]], 0.012);
  })));
}
const FISH = ['#9dc3d3', '#cfdcdc', '#e39a72', '#86a9bd', '#e6bf74'] as const;
/** Une perche chargée de poissons. */
function fishes(b: Builder, a: Vec3, c: Vec3, n: number, s: number, seed = 0): void {
  const yaw = -Math.atan2(c[2] - a[2], c[0] - a[0]);
  for (let k = 0; k < n; k++) {
    const p = along(a, c, (k + 0.5) / n);
    fish(b, p[0], p[1] - 0.012, p[2], s * (0.88 + b.random() * 0.24), FISH[(k * 2 + seed) % FISH.length], yaw + (b.random() - 0.5) * 0.7);
  }
}
/** Un filet à mailles en losange, tendu sur une surface. */
function net(b: Builder, web: Spot, nu: number, nv: number, r = 0.0055, color = '#efe2bd'): void {
  b.use(color, { vary: 0.05, snow: 0.3, sway: 0.015 });
  for (const s of [-1, 1]) for (let k = -nv; k < nu; k++) {
    const path: Vec3[] = [];
    for (let j = 0; j <= nv; j++) if (k + j >= 0 && k + j <= nu) path.push(web(s > 0 ? (k + j) / nu : 1 - (k + j) / nu, j / nv));
    if (path.length > 1) b.tube(path, r, 3);
  }
}
/** Une nasse d'osier, couchée le long de z, la gueule vers +z. */
function trap(b: Builder, s = 1): void {
  b.size(s, s, s, () => b.pitch(Math.PI / 2, () => {
    const line: ReadonlyArray<readonly [number, number]> = [[0.03, -0.19], [0.07, -0.12], [0.085, 0], [0.07, 0.11], [0.1, 0.17]];
    b.use('#6d4c2c', { vary: 0.03, snow: 0.3 }).lathe([[0, -0.19], ...line.map(([r, y]) => [r * 0.88, y] as const), [0.03, 0.08], [0, 0.08]], 8);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU;
      b.use(k % 2 ? '#d9b173' : '#c2935a', { vary: 0.08, snow: 0.5 }).tube(line.map(([r, y]): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r]), 0.0095, 3);
    }
    b.use('#e6c286', { vary: 0.05, snow: 0.5 });
    for (const [r, y] of [[0.05, -0.16], [0.08, -0.06], [0.083, 0.04], [0.1, 0.165]]) b.move(0, y, 0, () => b.lathe([[r - 0.002, -0.009], [r + 0.012, 0], [r - 0.002, 0.009]], 9));
  }));
}
/** Une chèvre, face à +z ; `graze` baisse la tête vers l'herbe. */
function goat(b: Builder, coat: string, patchy: string, horn: string, o: { s?: number; graze?: number; drape?: boolean } = {}): void {
  const { s = 1, graze = 0, drape = false } = o;
  b.size(s, s, s, () => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const [hx, step] = [x * 0.045, (x * z > 0 ? 0.012 : -0.008)];
      b.use(z > 0 ? coat : patchy, { vary: 0.03, snow: 0.1 }).tube([[hx, 0.15, z * 0.09], [hx * 1.05, 0.075, z * 0.095 + step - (z < 0 ? 0.012 : 0)], [hx * 1.05, 0.02, z * 0.09 + step]], [0.032, 0.017, 0.014], 6);
      b.use('#3c2f28', { snow: 0 }).move(hx * 1.05, 0, z * 0.09 + step + 0.003, () => b.lathe([[0.018, 0], [0.014, 0.026]], 5));
    }
    b.use(coat, { vary: 0.02, snow: 0.3 }).move(0, 0.195, 0, () => b.ball(0.072, 0.076, 0.145, { detail: 2, under: 0.82, shape: (v) => (v[2] > 0.5 ? 1.04 : 1) }));
    b.use(patchy, { vary: 0.03, snow: 0.3 }).move(0, 0.203, -0.075, () => b.ball(0.0735, 0.073, 0.076, { detail: 1 }));
    // Le poil long des flancs.
    for (const q of [-1, 1]) for (let k = 0; k < 5; k++) b.use(k < 1 ? patchy : coat, { vary: 0.05, snow: 0.2 }).blade([q * 0.072, 0.2, -0.05 + k * 0.032], [q * -0.14, -1, 0], 0.062, 0.046, [q, 0.25, 0], 0.95);
    b.use(patchy, { snow: 0.2 }).tube([[0, 0.225, -0.13], [0, 0.262, -0.16], [0, 0.285, -0.15]], [0.018, 0.017, 0.006], 5);
    if (drape) {
      const quilt: Spot = (u, v) => [Math.sin((u - 0.5) * 2.9) * 0.082, 0.198 + Math.cos((u - 0.5) * 2.9) * 0.084, -0.062 + v * 0.1];
      cloth(b, quilt, 6, 3, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)), 0.004);
    }
    const nape: Vec3 = [0, lerp(0.33, 0.185, graze), lerp(0.165, 0.25, graze)];
    b.use(coat, { vary: 0.02, snow: 0.2 }).tube([[0, 0.205, 0.09], [0, lerp(0.27, 0.215, graze), lerp(0.14, 0.18, graze)], nape], [0.058, 0.043, 0.034], 8);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0 }).tube([along([0, 0.205, 0.09], nape, 0.52), along([0, 0.205, 0.09], nape, 0.72)], [0.049, 0.045], 8);
    b.move(...nape, () => b.pitch(0.45 + graze * 0.75, () => {
      b.use(coat, { vary: 0.02, snow: 0.1 }).move(0, 0.012, 0.03, () => b.ball(0.036, 0.038, 0.056, { detail: 1 }));
      b.use(patchy, { vary: 0.02, snow: 0 }).move(0, -0.004, 0.078, () => b.ball(0.024, 0.024, 0.034, { detail: 1 }));
      b.use('#4a3530', { snow: 0 }).move(0, 0.006, 0.108, () => b.ball(0.012, 0.008, 0.007, { detail: 0 }));
      for (const q of [-1, 1]) {
        b.use(patchy, { snow: 0.1 }).move(q * 0.052, 0.018, 0.0, () => b.roll(-q * 0.35, () => b.ball(0.03, 0.009, 0.015, { detail: 0 })));
        b.use('#1c1512', { snow: 0 }).move(q * 0.032, 0.022, 0.05, () => b.ball(0.007, 0.009, 0.008, { detail: 0 }));
        b.use(horn, { vary: 0.04, snow: 0.1 }).tube([[q * 0.016, 0.04, 0.016], [q * 0.026, 0.092, 0.0], [q * 0.04, 0.122, -0.045], [q * 0.054, 0.118, -0.095], [q * 0.062, 0.088, -0.125]], [0.0155, 0.014, 0.012, 0.009, 0.003], 5);
      }
      for (let k = -1; k < 2; k++) b.use(CREAM, { vary: 0.05, sway: 0.02, snow: 0 }).blade([k * 0.008, -0.02, 0.07 - Math.abs(k) * 0.008], [k * 0.12, -1, -0.35], 0.07, 0.022, [k * 0.6, 0.1, 1], 1);
    }));
  });
}
/** Une ruche en paille tressée, boudin sur boudin, l'entrée vers +z ; `rows` en dessous de 7 la laisse inachevée. */
function skep(b: Builder, x: number, y: number, z: number, s: number, yaw: number, o: { band?: boolean; rows?: number } = {}): void {
  const { band = false, rows = 7 } = o;
  const wide = (q: number): number => 0.125 * Math.cos((q / 7) ** 1.7 * 1.22);
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    for (let q = 0; q < rows; q++) {
      const own = band && (q === 2 || q === 4);
      const [r, t] = [wide(q), wide(q + 0.8)];
      b.use(own ? WHITE : band && q === 3 ? CREAM : q % 2 ? '#edc268' : '#d9a548', { tint: own ? 1 : 0, vary: 0.04, snow: 0.8 }).move(0, q * 0.034, 0, () => b.lathe([[r * 0.975, 0], [r + 0.005, 0.016], [lerp(r, t, 0.9) * 0.98, 0.035]], 11));
    }
    if (rows < 7) return void b.use('#5a3d22', { snow: 0.3 }).move(0, rows * 0.034 - 0.008, 0, () => b.lathe([[wide(rows) * 0.97, 0], [0, -0.01]], 11));
    b.use('#c9923c', { vary: 0.05, snow: 0.9 }).move(0, 0.232, 0, () => b.lathe([[0.052, 0], [0.034, 0.016], [0.02, 0.022], [0.028, 0.04], [0, 0.052]], 8));
    b.use('#3b2616', { snow: 0, vary: 0 }).move(0, 0.032, 0.121, () => b.ball(0.03, 0.023, 0.014, { detail: 0 }));
    b.use(WOOD_PALE, { vary: 0.05, snow: 0.6 }).move(0, -0.004, 0.145, () => b.box(0.085, 0.012, 0.055, { bevel: 0 }));
  })));
}
/** Une ruche dans un tronc creux, coiffée d'écorce. */
function log(b: Builder, x: number, y: number, z: number, s: number, yaw: number, roofed = true): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#8a6040', { vary: 0.05, snow: 0.4 }).lathe([[0.108, -0.02], [0.094, 0.05], [0.089, 0.22], [0.095, 0.34], [0.066, 0.34], [0.06, 0.3], [0, 0.3]], 10, { smooth: false, rough: 0.05 });
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.4; b.use('#6d4930', { vary: 0.1, snow: 0.2 }).tube([[Math.sin(a) * 0.1, 0.0, Math.cos(a) * 0.1], [Math.sin(a + 0.08) * 0.09, 0.32, Math.cos(a + 0.08) * 0.09]], 0.009, 3); }
    for (const y1 of [0.12, 0.19]) b.use('#2d1c12', { snow: 0, vary: 0 }).move(0, y1, 0.086, () => b.ball(0.018, 0.022, 0.01, { detail: 0 }));
    b.use(ROPE, { vary: 0.05, snow: 0.3 }).move(0, 0.05, 0, () => b.lathe([[0.094, 0], [0.105, 0.011], [0.092, 0.022]], 10));
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.3 }).move(0, 0.245, 0, () => b.lathe([[0.09, 0], [0.1, 0.006], [0.102, 0.05], [0.093, 0.056]], 10));
    if (!roofed) return;
    b.use('#5a3d28', { vary: 0.06, snow: 1 }).move(0, 0.33, 0, () => b.lathe([[0.02, 0.0], [0.158, -0.012], [0.15, 0.012], [0.075, 0.105], [0, 0.135]], 9, { smooth: false, rough: 0.07 }));
    moss(b, -0.045, 0.412, 0.03, 0.062);
    moss(b, 0.05, 0.395, -0.03, 0.05);
  })));
}
/** Un champignon ; `spots` pour les rouges à pois. */
function mushroom(b: Builder, x: number, y: number, z: number, s: number, hue: string, spots = false): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#f3e8d4', { snow: 0.2 }).lathe([[0.024, -0.02], [0.017, 0.05], [0.02, 0.085]], 6);
    b.use(hue, { vary: 0.05, snow: 0.7 }).lathe([[0.02, 0.074], [0.066, 0.08], [0.056, 0.112], [0.028, 0.134], [0, 0.14]], 9);
    if (spots) for (let k = 0; k < 4; k++) b.use('#fff3e2', { snow: 0.5 }).move(Math.cos(k * 1.9) * 0.036, 0.129 - (k % 2) * 0.005, Math.sin(k * 1.9) * 0.036, () => b.ball(0.01, 0.006, 0.01, { detail: 0 }));
  }));
}
function fern(b: Builder, x: number, z: number, s = 1, y = 0.02): void {
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4 + x * 9;
    b.use(k % 3 ? '#5f9a3e' : '#7fb84c', { vary: 0.1, sway: 0.08, snow: 0.8 }).blade([x, y, z], [Math.cos(a), 0.85 - (k % 3) * 0.24, Math.sin(a)], (0.19 + b.random() * 0.05) * s, 0.06 * s, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.08, 0.06 * s);
  }
}
/** Un buisson rond, ses feuilles une à une, ses fruits par-dessus. */
function bush(b: Builder, x: number, y: number, z: number, r: number, o: { leaf: string; heart: string; fruit?: string; n?: number; fruits?: number; big?: number; tall?: number }): void {
  const { leaf, heart, fruit, n = 34, fruits = 9, big = 0.024, tall = 0.85 } = o;
  b.use(heart, { sway: 0.01, vary: 0.04, snow: 0.6 }).move(x, y + r * tall * 0.75, z, () => b.ball(r * 0.86, r * tall * 0.86, r * 0.86, { detail: 1, rough: 0.1, under: 0.7 }));
  const on = (k: number, m: number, low: number): Vec3 => {
    const up = 1 - ((k + 0.5) / m) * low;
    const s = Math.sqrt(Math.max(0, 1 - up * up));
    return [Math.cos(k * 2.4) * s, up, Math.sin(k * 2.4) * s];
  };
  for (let k = 0; k < n; k++) {
    const d = on(k, n, 1.35);
    b.use(leaf, { sway: 0.02, vary: 0.13, snow: 0.8 }).leaf([x + d[0] * r * 0.84, y + r * tall * (0.75 + d[1] * 0.84), z + d[2] * r * 0.84], d, r * 0.62, 0.85 + d[1] * 0.18, 0.02);
  }
  if (fruit) for (let k = 0; k < fruits; k++) {
    const d = on(k + 0.6, fruits + 1, 1.15);
    b.use(fruit, { vary: 0.09, sway: 0.01, snow: 0.4 }).move(x + d[0] * r * 1.06, y + r * tall * (0.75 + d[1]) + 0.004, z + d[2] * r * 1.06, () => b.ball(big, big * 0.96, big, { detail: big > 0.026 ? 1 : 0 }));
  }
}
/** Des roseaux et leurs massettes. */
function reeds(b: Builder, x: number, z: number, n: number, wide = 0.09, s = 1): void {
  for (let k = 0; k < n; k++) {
    const [px, pz, h] = [x + (b.random() - 0.5) * wide * 2, z + (b.random() - 0.5) * wide * 2, (0.26 + b.random() * 0.2) * s];
    const lean: Vec3 = [(b.random() - 0.5) * 0.3, 1, (b.random() - 0.5) * 0.3];
    b.use(k % 2 ? '#8dab4e' : '#adc05f', { vary: 0.1, snow: 0.3 }).blade([px, 0, pz], lean, h, 0.032, [0.3, 0.8, 0.3], 0.95, 0.14, 0);
    if (k % 3) continue;
    b.use('#a8b05c', { sway: 0.12, snow: 0.2 }).tube([[px, 0, pz], [px + 0.01, h * 1.02, pz]], 0.006, 3);
    b.use('#8a5230', { sway: 0.12, vary: 0.06, snow: 0.4 }).move(px + 0.01, h * 0.95, pz, () => b.lathe([[0, 0], [0.018, 0.012], [0.018, 0.075], [0, 0.088]], 6));
  }
}
/** Une botte de roseaux coupés, couchée le long de z. */
function reedsheaf(b: Builder, x: number, y: number, z: number, yaw: number): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.pitch(Math.PI / 2, () => {
    b.use(mix(REED.low, REED.high, 0.5 + b.random() * 0.3), { vary: 0.06, snow: 0.7 }).lathe([[0, -0.14], [0.04, -0.14], [0.03, 0], [0.045, 0.13], [0, 0.15]], 7, { smooth: false, rough: 0.08 });
    b.use(ROPE).move(0, -0.012, 0, () => b.lathe([[0.03, 0], [0.038, 0.01], [0.03, 0.02]], 7));
  })));
}
/** Un flotteur rond, à la couleur du joueur ou crème. */
const float = (b: Builder, [x, y, z]: Vec3, r: number, own: boolean): void => void b.use(own ? WHITE : CREAM, { tint: own ? 1 : 0, vary: 0.02, snow: 0.4 }).move(x, y, z, () => b.lathe([[0, -r], [r * 0.8, -r * 0.55], [r, 0.02 * r], [r * 0.75, r * 0.62], [0, r]], 8));

// ------------------------------------------------------------- forêt

const forest = (stage: Stage): MeshData => {
  const b = new Builder(2301);
  const r = b.random;
  const edge = rim(0.735, 0.4);
  const litter = stage === 0 ? '#93714a' : '#7e6a3f';
  land(b, [
    { r: flat(0), y: 0.04, c: litter },
    { r: share(edge, 0.22), y: 0.04, c: mix(litter, '#a88a56', 0.35) },
    { r: share(edge, 0.42), y: 0.036, c: mix(litter, '#a88a56', 0.25) },
    { r: share(edge, 0.62), y: 0.034, c: litter },
    { r: share(edge, 0.8), y: 0.032, c: mix(litter, '#6d8a3a', 0.45) },
    { r: share(edge, 0.94, 2), y: 0.024, c: '#6f8c3b' },
    { r: edge, y: -0.03, c: '#5f7434' },
    { r: share(edge, 0.98, 2), y: -0.3, c: '#6a5236' },
  ]);
  for (const [u, q, s] of [[0.06, 0.2, 0.09], [0.3, 0.32, 0.11], [0.62, 0.26, 0.1], [0.86, 0.38, 0.12]] as const) patch(b, polar(u, q)[0], polar(u, q)[2], s, r() < 0.5 ? '#7f9a42' : '#8ea64b');
  // Les feuilles mortes.
  for (let k = 0; k < (stage === 2 ? 44 : 20); k++) {
    const [x, , z] = polar(r(), 0.16 + r() * 0.5);
    const a = r() * TAU;
    b.use(['#d98a3a', '#c9a13f', '#b5623a', '#9fae4a'][k % 4], { vary: 0.1, snow: 0.7 }).blade([x, 0.046, z], [Math.cos(a), 0.1, Math.sin(a)], 0.055, 0.034, [0, 1, 0], 1, 0);
  }
  /** Le banc des ruches : une planche épaisse sur deux billots. */
  const bench = (u: number, l: number): void => inward(b, u, 0.585, () => {
    for (const s of [-1, 1]) b.use(TIMBER[0], { vary: 0.06, snow: 0.4 }).move(s * l * 0.34, -0.1, 0, () => b.lathe([[0.075, 0], [0.066, 0.21], [0, 0.21]], 8, { smooth: false, rough: 0.06 }));
    b.use('#a5764a', { vary: 0.05, snow: 0.8 }).move(0, 0.11, 0, () => b.box(l, 0.034, 0.24, { bevel: 0.01 }));
    moss(b, -l * 0.44, 0.13, 0.07, 0.05);
  });
  const stump = (): void => {
    b.use('#80583a', { vary: 0.04, snow: 0.4 }).lathe([[0.25, -0.05], [0.185, 0.035], [0.165, 0.12]], 12, { smooth: false, rough: 0.09 });
    b.use('#dcb27a', { vary: 0.02, snow: 0.9 }).lathe([[0.166, 0.12], [0.12, 0.124], [0, 0.126]], 12, { rough: 0.05 });
    for (const q of [0.05, 0.095, 0.135]) b.use('#bd8b52', { vary: 0.03, snow: 0.9 }).lathe([[q, 0.1255], [q + 0.007, 0.128], [q + 0.012, 0.125]], 12);
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.2; b.use('#74502f', { vary: 0.08, snow: 0.4 }).tube([[Math.sin(a) * 0.16, 0.05, Math.cos(a) * 0.16], [Math.sin(a + 0.1) * 0.235, 0.03, Math.cos(a + 0.1) * 0.235], [Math.sin(a + 0.2) * 0.3, 0.005, Math.cos(a + 0.2) * 0.3]], [0.04, 0.026, 0.008], 5); }
  };
  stump();
  const legs = [[-0.19, 0.11, 0.46], [0.19, 0.11, 0.46], [-0.19, -0.13, 0.24], [0.19, -0.13, 0.24]] as const;
  const lean = pan([0.25, 0.2, -0.19], [-0.25, 0.2, -0.19], [-0.25, 0.5, 0.17], [0.25, 0.5, 0.17], 0.02);
  if (stage === 0) {
    pegs(b, (u) => { const [x, , z] = polar(u, edge(u * TAU) * 0.9); return [x, z]; }, 9, 0.07);
    for (const [u, k] of [[0.4, 1], [0.47, 0], [0.55, 1], [0.62, 0]]) rock(b, ...polar(u, 0.56 + k * 0.03, 0.04), 0.055);
    inward(b, 0.31, 0.5, () => pile(b, 0, 0, 0.3, 7, 1.05));
    for (const [x, z, a] of [[-0.42, 0.24, 0.3], [-0.5, 0.12, 1.1]] as const) sheaf(b, x, 0.08, z, 0.95, a, true);
    b.move(0.05, 0.1, 0.02, () => b.roll(-0.42, () => axe(b, 0.32, 0.95)));
    for (const u of [0.7, 0.18]) fern(b, polar(u, 0.63)[0], polar(u, 0.63)[2], 0.8);
    return b.build(0.65);
  }
  bench(0.44, 0.62);
  bench(0.7, 0.42);
  const shelter = (draw: () => void): void => inward(b, 0.27, 0.55, () => {
    for (const [x, z, h] of legs) pole(b, [x, -0.2, z], [x, h, z], 0.02, WOOD_DARK);
    pole(b, [-0.25, 0.47, 0.12], [0.25, 0.47, 0.12], 0.017, WOOD, { both: true });
    pole(b, [-0.25, 0.235, -0.135], [0.25, 0.235, -0.135], 0.016, WOOD, { both: true });
    for (const s of [-1, 1]) knot(b, s * 0.19, 0.465, 0.12, 0.03);
    draw();
  });
  if (stage === 1) {
    shelter(() => {
      for (let k = 0; k < 5; k++) pole(b, along(lean(0, 0), lean(1, 0), (k + 0.5) / 5), along(lean(0, 1), lean(1, 1), (k + 0.5) / 5), 0.012, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true });
      cover(b, lean, { rows: 3, width: 0.12, thick: 0.022, low: '#5a3d28', high: '#94683f', plank: true, from: 0, to: 0.62, u0: 0.5, u1: 1 });
      cloth(b, pan([0.23, 0.33, 0.14], [0.36, 0.32, 0.15], [0.35, 0.42, 0.15], [0.23, 0.43, 0.14]), 2, 1, () => team(b, 0.04));
    });
    inward(b, 0.44, 0.585, () => { skep(b, 0.18, 0.146, 0, 0.95, 0.1, { rows: 4 }); skep(b, -0.1, 0.146, 0, 0.95, 0, { rows: 2 }); });
    log(b, ...polar(0.7, 0.57, 0.145), 0.85, 0.7 * TAU + Math.PI, false);
    for (const [x, z, a] of [[-0.42, 0.34, 0.3], [-0.5, 0.22, 1.1]] as const) sheaf(b, x, 0.08, z, 0.95, a, true);
    pile(b, 0.18, 0.55, 0.5, 5);
    b.move(0.05, 0.1, 0.02, () => b.roll(-0.42, () => axe(b, 0.32, 0.95)));
    for (const u of [0.8, 0.12, 0.35]) fern(b, polar(u, 0.65)[0], polar(u, 0.65)[2], 0.9);
    return b.build(0.65);
  }
  // La grande ruche trône sur la souche, les autres sont sur leurs bancs.
  skep(b, 0, 0.126, 0, 1.28, 0.15, { band: true });
  inward(b, 0.44, 0.585, () => { skep(b, 0.2, 0.144, 0, 0.98, 0.12); skep(b, -0.02, 0.144, -0.01, 1.08, -0.05, { band: true }); skep(b, -0.23, 0.144, 0.005, 0.9, -0.15); });
  inward(b, 0.7, 0.585, () => { log(b, 0.1, 0.14, 0, 0.88, 0.1); log(b, -0.11, 0.14, 0, 0.76, -0.1); });
  // L'abri d'écorce, ses pots de miel.
  shelter(() => {
    cover(b, lean, { rows: 4, width: 0.115, thick: 0.024, low: '#5a3d28', high: '#94683f', plank: true });
    beam(b, [0.28, 0.32, -0.08], [-0.28, 0.32, -0.08], 0.012, TIMBER[2], { around: 5 });
    for (const [x, v, q] of [[-0.185, 0.6, 0.075], [-0.1, 0.3, 0.07], [0.17, 0.34, 0.08], [0.2, 0.8, 0.05]] as const) b.move(x, lerp(0.2, 0.5, v) + 0.034, lerp(-0.19, 0.17, v), () => b.pitch(-0.69, () => moss(b, 0, 0, 0, q)));
    b.use('#c79a66', { vary: 0.05, snow: 0.2 }).move(0, 0.1, -0.03, () => b.box(0.36, 0.022, 0.14, { bevel: 0.004 }));
    for (const s of [-1, 1]) b.use(WOOD_DARK, { snow: 0 }).move(s * 0.13, 0, -0.03, () => b.box(0.035, 0.1, 0.11, { bevel: 0 }));
    for (const [x, s, c] of [[-0.12, 0.72, '#e8a83a'], [0, 0.8, CLAY], [0.12, 0.7, '#e8a83a']] as const) jar(b, x, -0.03, s, c, 0.122);
    // Sur l'écorce sombre, la toile du joueur se voit de haut quelle que soit sa couleur.
    cloth(b, (u, v) => { const [x, y, z] = lean(0.3 + u * 0.44, 1.06 - (1 - v) * 0.74); return [x, y + 0.05 + Math.sin(u * 9) * 0.004, z - 0.022]; }, 5, 3, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
  });
  // Les claies : champignons en haut, baies en bas.
  inward(b, 0.1, 0.585, () => {
    for (const x of [-0.18, 0.18]) for (const z of [-0.085, 0.085]) pole(b, [x, -0.12, z], [x, 0.24 + (z < 0 ? 0.05 : 0), z], 0.013, WOOD_DARK, { around: 5 });
    for (const [y, tilt] of [[0.1, 0.05], [0.235, 0.24]] as const) b.move(0, y, 0, () => b.pitch(tilt, () => {
      b.use('#d2ab74', { vary: 0.05, snow: 0.5 }).box(0.42, 0.012, 0.21, { bevel: 0 });
      for (const z of [-0.105, 0.105]) pole(b, [-0.23, 0.014, z], [0.23, 0.014, z], 0.012, WOOD, { around: 5, both: true });
      for (const x of [-0.2, 0.2]) pole(b, [x, 0.014, -0.12], [x, 0.014, 0.12], 0.011, WOOD, { around: 5 });
      for (let k = 0; k < 18; k++) {
        const [x, z] = [-0.165 + (k % 6) * 0.066 + (r() - 0.5) * 0.014, -0.066 + Math.floor(k / 6) * 0.064 + (r() - 0.5) * 0.012];
        if (y > 0.2) b.use(['#d9793a', '#f0dcb4', '#b9683c'][(k * 2 + Math.floor(k / 6)) % 3], { vary: 0.07, snow: 0.5 }).move(x, 0.012, z, () => b.lathe([[0.031, 0], [0.027, 0.017], [0, 0.028]], 6));
        else b.use(k % 6 < 3 ? '#d8344a' : '#4b4f9e', { vary: 0.12, snow: 0.2 }).move(x, 0.024, z, () => b.ball(0.02, 0.018, 0.02, { detail: 0 }));
      }
    }));
  });
  // Ce qui pousse au bord.
  for (const [u, s] of [[0, 0.8], [0.185, 0.95], [0.355, 1], [0.57, 0.85], [0.61, 0.8], [0.82, 0.95], [0.95, 0.75]] as const) fern(b, polar(u, 0.64)[0], polar(u, 0.64)[2], s * 0.95);
  bush(b, ...polar(0.875, 0.6, 0.03), 0.105, { leaf: '#6aa045', heart: '#47742f', fruit: '#d8344a', n: 30, fruits: 11, big: 0.021 });
  bush(b, ...polar(0.925, 0.54, 0.03), 0.075, { leaf: '#7db04e', heart: '#4f7f33', fruit: '#5257a8', n: 22, fruits: 8, big: 0.018 });
  mushroom(b, ...polar(0.985, 0.6, 0.035), 1.15, '#d8452f', true);
  mushroom(b, ...polar(0.965, 0.63, 0.035), 0.75, '#d8452f', true);
  mushroom(b, ...polar(0.2, 0.5, 0.035), 0.8, '#d9793a');
  basket(b, polar(0.02, 0.5)[0] - 0.02, polar(0.02, 0.5)[2], 0.85, '#d9793a', 0.036);
  // Quelques abeilles autour de la grande ruche.
  for (let k = 0; k < 9; k++) {
    const [x, y, z] = [Math.sin(k * 2.4) * (0.19 + (k % 3) * 0.03), 0.3 + ((k * 0.37) % 1) * 0.24, Math.cos(k * 2.4) * (0.19 + (k % 3) * 0.03)];
    b.use(k % 2 ? '#ffc62e' : '#4a3320', { sway: 0.35, snow: 0, vary: 0.02 }).move(x, y, z, () => b.ball(0.011, 0.01, 0.015, { detail: 0 }));
    for (const s of [-1, 1]) b.use('#fffdf4', { sway: 0.35, snow: 0 }).blade([x, y + 0.008, z], [s, 0.7, -0.3], 0.024, 0.014, [0, 1, 0], 1);
  }
  return b.build(0.65);
};

// ------------------------------------------------------------- marais

const marsh = (stage: Stage): MeshData => {
  const b = new Builder(2311);
  const r = b.random;
  const edge = rim(0.74, 2.1);
  const pool: Reach = (a) => 0.515 + 0.03 * Math.sin(a * 2 + 1.1) + 0.028 * Math.sin(a * 3 + 0.3) + 0.012 * Math.sin(a * 5);
  const near = (f: number): Reach => (a) => pool(a) * f;
  const mud = '#4b4032';
  land(b, [
    { r: flat(0), y: 0.034, c: '#123a42', water: true },
    { r: near(0.4), y: 0.034, c: '#123a42', water: true },
    { r: near(0.72), y: 0.034, c: '#184a4e', water: true },
    { r: near(0.9), y: 0.034, c: '#245f5b', water: true },
    { r: near(1.01), y: 0.034, c: '#4a7d66', water: true },
    { r: near(1.08), y: 0.064, c: mud },
    { r: near(1.19), y: 0.068, c: stage === 0 ? '#6a5840' : '#5f5a36' },
    { r: share(edge, 0.95, 2), y: 0.045, c: stage === 0 ? '#75664a' : '#7f8a45' },
    { r: edge, y: -0.03, c: '#666b3c' },
    { r: share(edge, 0.98, 2), y: -0.3, c: mud },
  ]);
  const stilt = (p: Vec3, h: number, q = 0.02): void => beam(b, [p[0], -0.12, p[2]], [p[0], h, p[2]], q, WET[0]);
  /** Un ponton : des rondins en travers sur deux longerons, des pieux noués qui dépassent. */
  const deck = (from: Vec3, to: Vec3, w: number, done = 1): void => {
    const l = Math.hypot(to[0] - from[0], to[2] - from[2]);
    b.move(...from, () => b.turn(Math.atan2(to[0] - from[0], to[2] - from[2]), () => {
      for (const s of [-1, 1]) {
        beam(b, [s * w * 0.32, 0, -0.02], [s * w * 0.32, 0, l + 0.02], 0.016, WET[0], { around: 5 });
        const n = Math.max(1, Math.round(l / 0.26));
        for (let k = 0; k <= n; k++) {
          const [x, z] = [s * (w * 0.5 + 0.014), 0.02 + (k / n) * (l - 0.04)];
          beam(b, [x, -0.12, z], [x, 0.08 + r() * 0.06, z], 0.021, WET[0]);
          if (k % 2 === 0) knot(b, x, 0.026, z, 0.031);
        }
      }
      const n = Math.round(l / 0.06);
      for (let k = 0; k < n * done; k++) {
        const z = ((k + 0.5) / n) * l;
        beam(b, [-w * 0.5 - r() * 0.02, 0.028, z + (r() - 0.5) * 0.01], [w * 0.5 + r() * 0.02, 0.028, z + (r() - 0.5) * 0.01], 0.027, [WET[2], '#a08a66', WET[1]][k % 3], { around: 5, bend: 0.2 });
      }
    }));
  };
  const [front, cross, far, tip]: Vec3[] = [[0.12, 0.075, 0.72], [-0.03, 0.075, -0.06], [0.44, 0.075, -0.24], [-0.36, 0.075, 0]];
  /** Le séchoir : deux chevalets et leur perche. */
  const [ra, rc]: Vec3[] = [polar(0.285, 0.63, 0.43), polar(0.405, 0.63, 0.43)];
  const rack = (): void => {
    for (const [p, q] of [[ra, rc], [rc, ra]] as const) {
      const [dx, dz] = [(q[2] - p[2]) * 0.2, (q[0] - p[0]) * -0.2];
      for (const s of [-1, 1]) beam(b, [p[0] + dx * s * 1.05, -0.1, p[2] + dz * s * 1.05], [p[0] - dx * s * 0.2, 0.49, p[2] - dz * s * 0.2], 0.017, WET[0], { around: 5 });
      knot(b, p[0], p[1], p[2], 0.032);
    }
    beam(b, along(rc, ra, -0.08), along(rc, ra, 1.08), 0.015, WET[1], { around: 5 });
  };
  const [na, nc]: Vec3[] = [polar(0.625, 0.63), polar(0.775, 0.62)];
  const web: Spot = (u, v) => { const p = along(na, nc, u); const w = Math.sin(u * Math.PI); return [p[0] + w * 0.07 * (1 - v), 0.08 + v * 0.4 - w * 0.07 * v, p[2] + w * 0.05 * (1 - v)]; };
  const poles = (): void => { for (const p of [na, nc]) { stilt(p, 0.55); knot(b, p[0], 0.48, p[2], 0.032); } };
  // La hutte du pêcheur : une voûte de roseau sur ses pattes, ouverte vers l'eau.
  const [wide, deep, low, high] = [0.165, 0.27, 0.27, 0.22];
  const arch = (z: number, out: number, n: number): Vec3[] => Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = (k / n) * Math.PI; return [Math.cos(a) * (wide + out), low - 0.02 + Math.sin(a) * (high + out), z]; });
  const hut = (done: boolean): void => inward(b, 0.515, 0.55, () => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) beam(b, [x * wide * 0.96, -0.12, z * deep * 0.4], [x * wide * 0.96, low + 0.03, z * deep * 0.4], 0.02, WET[0]);
    for (let k = 0; k < 6; k++) beam(b, [-0.19, 0.12, -0.12 + k * 0.05], [0.19, 0.12, -0.12 + k * 0.05], 0.025, WET[2 - (k % 2)], { around: 5, bend: 0.2 });
    if (!done) return void [-0.42, 0, 0.42].forEach((z) => b.use('#7c7a4a', { vary: 0.05, snow: 0.3 }).tube(arch(z * deep, -0.005, 8), 0.014, 4));
    for (let k = 0; k < 9; k++) b.use(mix(REED.low, REED.high, [0.35, 0.8, 0.55][k % 3]), { vary: 0.05, snow: 1 }).tube(arch((k - 4) * 0.036, (k % 2) * 0.005, 8), 0.026, 5);
    b.use('#6d6a40', { vary: 0.05, snow: 0.6 });
    for (const a of [0.8, Math.PI / 2, 2.34]) b.tube([-0.172, 0.172].map((z): Vec3 => [Math.cos(a) * (wide + 0.03), low - 0.02 + Math.sin(a) * (high + 0.03), z]), 0.012, 4);
    // Deux toiles rayées nouées par-dessus.
    for (const z of [-0.075, 0.075]) for (const [d, own] of [[-0.026, true], [0, false], [0.026, true]] as const) {
      const band: Spot = (u, v) => { const a = (0.04 + v * 0.92) * Math.PI; return [Math.cos(a) * (wide + 0.046), low - 0.02 + Math.sin(a) * (high + 0.05), z + d + (0.5 - u) * 0.026]; };
      cloth(b, band, 1, 9, () => (own ? team(b, 0) : cream(b, 0)), 0.012);
    }
  });
  if (stage === 0) {
    pegs(b, (u) => { const [x, , z] = polar(u, edge(u * TAU) * 0.9); return [x, z]; }, 9, 0.07);
    for (const p of [front, along(front, cross, 0.5), cross, far]) for (const s of [-1, 1]) stilt([p[0] + s * 0.11, 0, p[2] - 0.03], 0.16);
    for (const x of [-1, 1]) for (const z of [-1, 1]) stilt([x * 0.16, 0, -0.55 + z * 0.1], 0.24);
    inward(b, 0.71, 0.63, () => { for (let k = 0; k < 7; k++) stack(b, k, 0.17, 0.085, WET[k % 3]); });
    reeds(b, polar(0.36, 0.65)[0], polar(0.36, 0.65)[2], 9);
    reeds(b, polar(0.2, 0.65)[0], polar(0.2, 0.65)[2], 7);
    return b.build(0.6);
  }
  if (stage === 1) {
    deck(front, cross, 0.2, 0.62);
    deck(cross, far, 0.18, 0);
    rack();
    poles();
    hut(false);
    // Les bottes de roseau qui couvriront la hutte.
    inward(b, 0.9, 0.62, () => { for (let k = 0; k < 4; k++) reedsheaf(b, -0.12 + k * 0.075, 0.1 + (k === 3 ? 0.06 : 0), 0.02 - (k === 3 ? 0.02 : 0), k * 0.08); });
    b.move(...polar(0.8, 0.6, 0.13), () => b.turn(0.9, () => trap(b, 0.9)));
    cloth(b, pan([nc[0], 0.37, nc[2]], [nc[0] + 0.14, 0.35, nc[2]], [nc[0] + 0.13, 0.45, nc[2]], [nc[0], 0.47, nc[2]]), 2, 1, () => team(b, 0.04));
    for (const [u, n] of [[0.36, 7], [0.2, 7], [0.67, 8]] as const) reeds(b, polar(u, 0.67)[0], polar(u, 0.67)[2], n);
    return b.build(0.6);
  }
  deck(front, cross, 0.2);
  deck(cross, far, 0.18);
  deck([-0.11, 0.075, -0.05], tip, 0.17);
  rack();
  fishes(b, along(ra, rc, 0.03), along(ra, rc, 0.97), 7, 1.2);
  poles();
  hut(true);
  net(b, web, 8, 4);
  b.use(ROPE, { vary: 0.03, snow: 0.3 }).tube(Array.from({ length: 7 }, (_, k) => web(k / 6, 1)), 0.011, 4);
  for (let k = 0; k < 6; k++) float(b, web((k + 0.5) / 6, 1.02), 0.036, k % 2 === 0);
  // Les nasses : sur le ponton, à demi dans l'eau, au sec.
  b.move(-0.29, 0.185, -0.01, () => b.turn(-0.4, () => trap(b, 0.92)));
  b.move(-0.21, 0.05, 0.29, () => b.turn(0.7, () => b.pitch(0.28, () => trap(b, 1))));
  b.move(...polar(0.18, 0.62, 0.135), () => b.turn(-0.7, () => trap(b, 0.95)));
  b.move(...polar(0.2, 0.63, 0.265), () => b.turn(-0.45, () => trap(b, 0.78)));
  // Une corde et son flotteur marquent la nasse coulée.
  b.use(ROPE, { snow: 0.2 }).tube([[-0.13, 0.11, 0.2], [-0.02, 0.05, 0.2], [0.03, 0.1, 0.22]], 0.007, 3);
  float(b, [-0.36, 0.05, 0.17], 0.038, true);
  float(b, [0.33, 0.05, 0.08], 0.038, true);
  // Nénuphars, rides sur l'eau.
  for (const [x, z, s] of [[0.31, 0.28, 0.085], [0.42, 0.14, 0.065], [0.22, 0.4, 0.055], [-0.36, 0.33, 0.065], [0.13, -0.33, 0.075], [-0.22, -0.27, 0.07], [-0.31, -0.22, 0.05]] as const) {
    b.use('#7cbd58', { vary: 0.1, snow: 0.2 }).move(x, 0.038, z, () => b.lathe([[s, 0], [s * 0.93, 0.011], [0, 0.005]], 9, { rough: 0.05 }));
  }
  for (const [x, z] of [[0.31, 0.28], [0.13, -0.33], [-0.22, -0.27]]) {
    for (let p = 0; p < 8; p++) b.use(p % 2 ? '#ff9ec4' : '#ffc4da', { snow: 0 }).blade([x, 0.05, z], [Math.cos(p * 0.785), 0.8 + (p % 2) * 0.4, Math.sin(p * 0.785)], 0.055, 0.032, [0, 1, 0], 1, 0);
    b.use('#ffd34a', { snow: 0 }).move(x, 0.062, z, () => b.ball(0.011, 0.01, 0.011, { detail: 0 }));
  }
  for (const [x, z, s] of [[-0.36, 0.17, 0.075], [0.33, 0.08, 0.07], [-0.23, 0.35, 0.11]]) b.use('#6aa79a', { glow: 1, snow: 0, vary: 0 }).move(x, 0.0365, z, () => b.lathe([[s, 0], [s - 0.006, 0.001], [s - 0.012, 0]], 12));
  for (const [u, n, w] of [[0.245, 9, 0.06], [0.43, 9, 0.05], [0.59, 9, 0.05], [0.8, 10, 0.06], [0.91, 7, 0.05]] as const) reeds(b, polar(u, 0.675)[0], polar(u, 0.675)[2], n, w);
  for (const u of [0.02, 0.12, 0.33, 0.7, 0.86]) tuft(b, polar(u, 0.7, 0.01), 1.1);
  basket(b, polar(0.075, 0.64)[0], polar(0.075, 0.64)[2], 0.95, '#a9c6d3', 0.055);
  jar(b, polar(0.965, 0.65)[0], polar(0.965, 0.65)[2], 0.75, CLAY, 0.055);
  return b.build(0.6);
};

// ------------------------------------------------------------- montagne

const mountain = (stage: Stage): MeshData => {
  const b = new Builder(2321);
  const r = b.random;
  const edge = rim(0.74, 1.3);
  // Deux gradins en croissant au fond ; devant, la cour reste au ras du sol.
  const up = (a: number): number => Math.max(0, Math.min(1, (0.235 - away(a / TAU, 0.5)) / 0.05));
  const [one, two] = stage === 0 ? [0, 0] : [0.13, 0.24];
  const yard = '#aaa28c';
  const grass = stage === 0 ? '#8f8a5a' : '#859a4a';
  land(b, [
    { r: flat(0), y: 0.034, c: yard },
    { r: share(edge, 0.3), y: 0.034, c: mix(yard, CLIFF[2], 0.5) },
    { r: share(edge, 0.52), y: 0.032, c: mix(yard, CLIFF[2], 0.25) },
    { r: flat(0.525), y: 0.03, c: mix(yard, grass, 0.4) },
    { r: flat(0.54), y: (a) => 0.03 + up(a) * one, c: (a) => (up(a) > 0.1 ? '#857d71' : mix(yard, grass, 0.45)) },
    { r: flat(0.655), y: (a) => 0.028 + up(a) * one, c: (a) => mix(yard, grass, 0.55 + up(a) * 0.45) },
    { r: flat(0.668), y: (a) => 0.026 + up(a) * two * 0.9, c: (a) => (up(a) > 0.5 ? '#857d71' : grass) },
    { r: share(edge, 0.965, 2), y: (a) => 0.016 + up(a) * two * 0.9, c: grass },
    { r: edge, y: (a) => -0.03 + up(a) * 0.1, c: '#8b8577' },
    { r: share(edge, 0.99, 2), y: -0.3, c: '#7d766a' },
  ], 38);
  const stone = (x: number, y: number, z: number, q: number): void => rock(b, x, y, z, q, CLIFF[Math.floor(r() * 3)]);
  /** Un muret de pierre sèche, un peu penché vers la pente. */
  const wall = (q: number, u0: number, u1: number, y: number, h: number, s: number): void => {
    const n = Math.max(2, Math.round(((u1 - u0) * TAU * q) / (s * 1.7)));
    const rows = Math.max(1, Math.round(h / (s * 1.2)));
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) stone(...polar(u0 + ((k + 0.5 + (j % 2 ? 0.25 : -0.25)) / n) * (u1 - u0), q + j * 0.006, y + h * ((j + 0.45) / rows)), s * (0.98 + r() * 0.2));
  };
  /** Le piton contre lequel tout s'appuie, puis un second, plus bas, et des blocs entre les deux. */
  const outcrop = (n: number): void => {
    for (const [u, q, w, h, c] of ([[0.628, 0.65, 0.13, 0.68, 0], [0.575, 0.665, 0.11, 0.47, 1], [0.683, 0.665, 0.1, 0.4, 2], [0.405, 0.67, 0.1, 0.42, 2], [0.445, 0.69, 0.08, 0.32, 0]] as const).slice(0, n)) crag(b, ...polar(u, q), w, h, CLIFF[c]);
    if (n > 3) for (const [u, w, y] of [[0.3, 0.075, 0.1], [0.325, 0.09, 0.06], [0.36, 0.08, 0.16], [0.475, 0.085, 0.17], [0.5, 0.1, 0.09], [0.535, 0.085, 0.19], [0.545, 0.09, 0.02], [0.43, 0.09, 0.05], [0.715, 0.08, 0.05]] as const) stone(...polar(u, 0.685, y), w);
  };
  const hutAt = (draw: () => void): void => inward(b, 0.61, 0.575, draw, stage === 0 ? 0 : one);
  const roof = crown({ rx: 0.205, low: 0.215, high: 0.36, belly: 0.12 });
  const mast: Vec3 = polar(0.345, 0.68);
  if (stage === 0) {
    pegs(b, (u) => { const [x, , z] = polar(u, edge(u * TAU) * 0.92); return [x, z]; }, 9, 0.07);
    outcrop(2);
    wall(0.53, 0.3, 0.46, 0.02, 0.05, 0.048);
    hutAt(() => { for (let k = 0; k < 9; k++) stone(...polar(0.1 + k * 0.1, 0.16, 0.035), 0.052); });
    heap(b, 0.34, 0.33, 0.14, 11, 0.052, CLIFF);
    pile(b, -0.38, 0.32, 0.5, 5);
    for (let k = 0; k < 6; k++) stone((r() - 0.5) * 0.4, 0.045, (r() - 0.5) * 0.4, 0.034);
    b.move(0.12, 0, 0.1, () => b.turn(0.6, () => b.pitch(1.38, () => axe(b, 0.36, 0.95))));
    return b.build(0.65);
  }
  wall(0.532, 0.28, stage === 2 ? 0.72 : 0.6, 0, one + 0.02, 0.06);
  /** Les murs de l'abri, ouverts vers la cour. */
  const cote = (): void => {
    for (let j = 0; j < 3; j++) for (let k = 0; k < 9; k++) stone(...polar(0.1 + ((k + (j % 2 ? 0.7 : 0.3)) / 9) * 0.8, 0.145, 0.03 + j * 0.075), 0.055);
    b.use('#2e241f', { snow: 0, vary: 0 }).lathe([[0.13, 0], [0.13, 0.22]], 9);
    for (const s of [-1, 1]) for (const y of [0.04, 0.12]) stone(s * 0.095, y, 0.135, 0.05);
  };
  if (stage === 1) {
    outcrop(5);
    hutAt(() => { cote(); rafters(b, roof, 8, [0.4]); });
    b.move(...polar(0.44, 0.6, one - 0.02), () => b.turn(0.4, () => scaffold(b, 0, 0, 0, 0.3, 0.26)));
    heap(b, 0.36, 0.34, 0.13, 9, 0.052, CLIFF);
    pile(b, -0.44, 0.34, 0.5, 5);
    for (let k = 0; k < 8; k++) stone(...polar(k / 8, 0.2, 0.05), 0.055);
    pennon(b, [mast[0], 0.1, mast[2]], 0.5, 0.015, 0.16);
    return b.build(0.65);
  }
  outcrop(5);
  wall(0.715, 0.725, 0.895, 0, 0.12, 0.052);
  wall(0.715, 0.105, 0.235, 0, 0.12, 0.052);
  // Le rocher du milieu, où la meneuse prend la pose.
  for (const [x, z, q, c] of [[0, 0, 0.17, 0], [0.12, 0.05, 0.1, 2], [-0.13, 0.03, 0.1, 1], [0.02, 0.13, 0.09, 2], [-0.04, -0.12, 0.11, 0]] as const) b.use(CLIFF[c], { vary: 0.06, snow: 1 }).move(x, 0.03, z, () => b.turn(x * 20, () => b.ball(q, q * 0.75, q * 0.92, { detail: 1, flat: true, rough: 0.12, under: 0.8 })));
  patch(b, 0, 0, 0.1, '#8fa64e', 0.142, 0.014);
  b.move(0, 0.145, 0, () => b.turn(0.5, () => goat(b, '#fffaf0', '#e9dcc6', '#6a5444', { s: 1.12, drape: true })));
  b.move(...polar(0.45, 0.6, one + 0.02), () => b.turn(-1.25, () => goat(b, '#c07a44', '#fbeedb', '#e0cfa8', { s: 1.02 })));
  b.move(...polar(0.93, 0.52, 0.03), () => b.turn(1.75, () => goat(b, '#54453f', '#f3e8d6', '#d9c8a0', { s: 0.98, graze: 1 })));
  // L'abri adossé au rocher : lauzes en bas, tourbe et herbe en haut.
  hutAt(() => {
    cote();
    cover(b, roof, { rows: 2, width: 0.13, thick: 0.028, low: '#7c7f86', high: '#a5aab0', plank: true, to: 0.66 });
    b.use('#7f9148', { vary: 0.05, snow: 1 }).move(0, 0.29, 0, () => b.lathe([[0.138, 0.015], [0.122, 0.055], [0.07, 0.1], [0, 0.115]], 11, { smooth: false, rough: 0.08 }));
    for (let k = 0; k < 4; k++) tuft(b, [Math.cos(k * 2.4) * 0.03 * Math.sqrt(k + 1), 0.385 - k * 0.009, Math.sin(k * 2.4) * 0.03 * Math.sqrt(k + 1)], 0.75);
    b.use(CLIFF[2], { vary: 0.05, snow: 0.8 }).move(0, 0.195, 0.165, () => b.box(0.25, 0.042, 0.08, { bevel: 0.01 }));
    cloth(b, (u, v) => [-0.075 + u * 0.15, 0.03 + v * 0.17, 0.19 + Math.sin(u * 7) * 0.01 * (1 - v) + (1 - v) * 0.03], 4, 3, (i) => (i % 2 ? cream(b) : team(b)));
  });
  // Les fanions tendus du rocher à la perche.
  pole(b, [mast[0], 0, mast[2]], [mast[0], 0.72, mast[2]], 0.018, WOOD_DARK);
  for (let k = 0; k < 4; k++) stone(mast[0] + Math.sin(k * 1.57) * 0.05, two + 0.01, mast[2] + Math.cos(k * 1.57) * 0.05, 0.04);
  const peak = polar(0.628, 0.64, 0.64);
  const line = (f: number): Vec3 => { const p = along(peak, [mast[0], 0.7, mast[2]], f); return [p[0], p[1] - Math.sin(f * Math.PI) * 0.1, p[2]]; };
  b.use(ROPE, { snow: 0.2, sway: 0.01 }).tube(Array.from({ length: 9 }, (_, k) => line(k / 8)), 0.007, 3);
  for (let k = 0; k < 9; k++) {
    const [p, q] = [line((k + 0.12) / 9), line((k + 0.88) / 9)];
    const m = along(p, q, 0.5);
    for (const s of [0, 1]) {
      b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02, sway: 0.03, snow: 0.2 });
      const flag: Vec3[] = [[p[0], p[1], p[2] - s * 0.006], [m[0], m[1] - 0.13, m[2] + 0.02 - s * 0.006], [q[0], q[1], q[2] - s * 0.006]];
      b.face(s ? flag.reverse() : flag);
    }
  }
  // Le râtelier et son foin.
  inward(b, 0.27, 0.6, () => {
    for (const x of [-0.17, 0.17]) for (const s of [-1, 1]) pole(b, [x, -0.1, s * -0.07], [x, 0.27, s * 0.09], 0.015, WOOD_DARK, { around: 5 });
    for (const s of [-1, 1]) {
      pole(b, [-0.21, 0.25, s * 0.085], [0.21, 0.25, s * 0.085], 0.013, WOOD, { around: 5, both: true });
      for (let k = 0; k < 5; k++) pole(b, [-0.13 + k * 0.065, 0.09, s * 0.012], [-0.13 + k * 0.065, 0.25, s * 0.085], 0.0085, WOOD_PALE, { around: 4, tip: 'none' });
    }
    b.use('#e2bd5e', { vary: 0.04, snow: 0.8 }).move(0, 0.2, 0, () => b.ball(0.17, 0.085, 0.075, { detail: 1, rough: 0.12, flat: true }));
    for (let k = 0; k < 20; k++) { const a = r() * TAU; b.use(k % 2 ? '#f0d078' : '#cfa648', { vary: 0.1, sway: 0.03, snow: 0.6 }).blade([Math.cos(a) * 0.13, 0.22 + r() * 0.05, Math.sin(a) * 0.05], [Math.cos(a) * 0.8, 0.5 - r(), Math.sin(a)], 0.09, 0.02, [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], 1); }
  });
  // Laiterie : une dalle de fromages, les jarres de lait.
  inward(b, 0.135, 0.56, () => {
    for (const s of [-1, 1]) stone(s * 0.12, 0.05, 0, 0.055);
    b.use('#9aa0a6', { vary: 0.05, snow: 0.7 }).move(0, 0.082, 0, () => b.box(0.36, 0.03, 0.16, { bevel: 0.008 }));
    for (const [x, y, z, s, c] of [[-0.11, 0.112, 0, 1, '#f6dd8c'], [0, 0.112, 0.01, 1.05, '#fbeec4'], [-0.055, 0.16, 0, 0.95, '#f3d477'], [0.115, 0.112, -0.005, 0.9, '#f6dd8c']] as const) {
      b.use(c, { vary: 0.04, snow: 0.6 }).move(x, y, z, () => b.lathe([[0.05 * s, 0], [0.057 * s, 0.01], [0.057 * s, 0.038], [0.049 * s, 0.047], [0, 0.047]], 10));
    }
  });
  for (const [u, q, s] of [[0.035, 0.62, 1.05], [0.065, 0.55, 0.9], [0.01, 0.55, 0.85]] as const) {
    const [x, , z] = polar(u, q);
    jar(b, x, z, s, '#efe3cd', 0.022);
    b.use('#fffdf6', { snow: 0.3, vary: 0 }).move(x, 0.022 + 0.158 * s, z, () => b.lathe([[0.031 * s, 0], [0, 0.004]], 8));
  }
  for (const [u, q] of [[0.33, 0.6], [0.4, 0.62], [0.5, 0.6], [0.53, 0.62], [0.7, 0.62]]) tuft(b, polar(u, q, one + 0.01), 1.1);
  for (const u of [0.02, 0.1, 0.96]) tuft(b, polar(u, 0.7), 1.05);
  return b.build(0.65);
};

// ------------------------------------------------------------- volcan

const volcano = (stage: Stage): MeshData => {
  const b = new Builder(2331);
  const r = b.random;
  const edge = rim(0.74, 3.6);
  const [ash, crust] = ['#3f393d', '#524749'];
  land(b, [
    { r: flat(0), y: 0.034, c: ash },
    { r: share(edge, 0.28), y: 0.034, c: ash },
    { r: share(edge, 0.5), y: 0.034, c: mix(ash, crust, 0.7) },
    { r: share(edge, 0.7), y: 0.032, c: ash },
    { r: share(edge, 0.94, 2), y: 0.026, c: mix(ash, '#8e4a32', 0.22) },
    { r: edge, y: -0.03, c: '#332d30' },
    { r: share(edge, 0.98, 2), y: -0.3, c: '#2f2a2c' },
  ]);
  const lava = (x: number, y: number, z: number, q: number): void => rock(b, x, y, z, q, BASALT[Math.floor(r() * 3)]);
  /** Un mur de basalte en croissant, plus haut au milieu. */
  const moon = (cx: number, cz: number, q: number, mid: number, wide: number, h: number, s: number): void => {
    const n = Math.max(5, Math.round((wide * TAU * q) / (s * 1.7)));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const [x, , z] = polar(mid + (f - 0.5) * wide, q);
      const high = h * Math.sin(Math.PI * (0.12 + f * 0.76)) ** 0.8;
      for (let y = s * 0.3; y < high; y += s * 1.2) lava(cx + x + (r() - 0.5) * s * 0.25, y + 0.02, cz + z + (r() - 0.5) * s * 0.25, s * (1.04 + r() * 0.2));
    }
  };
  /** Une colonne de basalte, fendue net en haut. */
  const column = (x: number, z: number, q: number, h: number): void => {
    const [sides, spin, hue] = [5 + Math.floor(r() * 2), r() * 6, BASALT[Math.floor(r() * 3)]];
    b.move(x, 0, z, () => b.pitch((r() - 0.5) * 0.08, () => b.turn(spin, () => {
      b.use(hue, { vary: 0.09, snow: 0.6 }).lathe([[q * 1.08, -0.15], [q, h * 0.5], [q * 0.98, h]], sides, { smooth: false });
      b.use(mix(hue, '#a79f9c', 0.32), { vary: 0.04, snow: 1 }).lathe([[q * 0.98, h], [q * 0.8, h + 0.012], [0, h + 0.008]], sides, { smooth: false });
    })));
  };
  /** Un billon de terre rouge et de cendre le long d'un arc ; rend les points où planter. */
  const bed = (q: number, u0: number, u1: number): Vec3[] => {
    const n = Math.round(((u1 - u0) * TAU * q) / 0.085);
    const line = (k: number, d: number, y: number): Vec3 => polar(u0 + (k / n) * (u1 - u0), q + d + 0.006 * Math.sin(k * 2.1), y);
    const tall = (k: number): number => (k === 0 || k === n ? 0.036 : 0.062 + 0.008 * Math.sin(k * 3.7));
    for (let k = 0; k < n; k++) for (const [d, e, f, g, c] of [[0.054, 0.03, 0.02, 1, '#4a2f2a'], [0.02, 1, -0.02, 1, '#7a4433'], [-0.02, 1, -0.054, 0.03, '#553430']] as const) {
      const y = (j: number, v: number): number => (v === 1 ? tall(j) : v);
      b.use(c, { vary: 0.09, snow: 1 }).face([line(k, d, y(k, e)), line(k + 1, d, y(k + 1, e)), line(k + 1, f, y(k + 1, g)), line(k, f, y(k, g))]);
    }
    return Array.from({ length: n }, (_, k) => line(k + 0.5, 0, 0.055));
  };
  // La source chaude : un bassin de guingois, bordé de dépôts ocre.
  const spring = (full: boolean): void => {
    const lip = (q: number): Reach => (a) => q * (1 + 0.13 * Math.sin(a * 2 + 0.5) + 0.09 * Math.sin(a * 3 + 2));
    const gulf: Reach = (a) => 0.075 + 0.028 * Math.sin(a + 0.9) + 0.012 * Math.sin(a * 3);
    const dry = ['#4a4144', '#554a4a', '#554a4a'];
    const [deep, mid, shoal] = full ? ['#0f7f96', '#27b3b8', '#5fd9c6'] : dry;
    land(b, [
      { r: flat(0), y: 0.058, c: deep, water: full },
      { r: gulf, y: 0.058, c: deep, water: full },
      { r: lip(0.118), y: 0.058, c: mid, water: full },
      { r: lip(0.15), y: 0.058, c: shoal, water: full },
      { r: lip(0.166), y: 0.07, c: '#e08a3a' },
      { r: lip(0.19), y: 0.074, c: '#c9b48c' },
      { r: lip(0.225), y: 0.026, c: '#8d8177' },
    ], 17);
    for (let k = 0; k < 11; k++) if (k % 5 !== 1) lava(...polar(k / 11 + 0.03, 0.215 + r() * 0.03, 0.045), 0.034 + r() * 0.03);
  };
  /** Un bouquet de colonnes au bout du mur. */
  const corner = (u: number, n: number, h: number): void => {
    for (let k = 0; k < n; k++) {
      const off = k - (n - 1) / 2;
      const [x, , z] = polar(u + off * 0.021, 0.655 + (k % 2) * 0.035);
      column(x, z, 0.047, h * (1 - Math.abs(off) * 0.17) - (k % 2) * 0.05);
    }
  };
  if (stage === 0) {
    pegs(b, (u) => { const [x, , z] = polar(u, edge(u * TAU) * 0.9); return [x, z]; }, 9, 0.07);
    moon(0, 0, 0.66, 0.5, 0.2, 0.06, 0.054);
    corner(0.33, 2, 0.14);
    bed(0.58, 0.68, 0.86);
    spring(false);
    heap(b, 0.4, 0.32, 0.13, 10, 0.052, BASALT);
    // Trois colonnes couchées, prêtes à être dressées.
    for (let k = 0; k < 3; k++) b.move(0.42, 0.06 + (k === 2 ? 0.075 : 0), -0.2 + (k % 2) * 0.095 + (k === 2 ? 0.045 : 0), () => b.roll(Math.PI / 2, () => void b.use(BASALT[k], { vary: 0.05, snow: 0.7 }).lathe([[0, -0.13], [0.045, -0.13], [0.045, 0.13], [0, 0.13]], 6, { smooth: false })));
    b.move(-0.3, 0, 0.34, () => b.turn(0.6, () => b.pitch(1.38, () => axe(b, 0.36, 0.95, '#241f2a'))));
    return b.build(0.6);
  }
  moon(0, 0, 0.665, 0.53, stage === 2 ? 0.32 : 0.24, stage === 2 ? 0.25 : 0.14, 0.055);
  corner(0.335, stage === 2 ? 5 : 3, stage === 2 ? 0.46 : 0.3);
  if (stage === 2) corner(0.715, 3, 0.36);
  const beds = [[0.64, 0.745, 0.9], [0.52, 0.74, 0.89], [0.3, 0.7, 0.92], [0.64, 0.1, 0.27], [0.52, 0.11, 0.26], [0.3, 0.08, 0.3]] as const;
  const plots = beds.slice(0, stage === 2 ? 6 : 3).map(([q, u0, u1]) => bed(q, u0, u1));
  spring(stage === 2);
  if (stage === 1) {
    for (const p of plots[0]) for (let j = 0; j < 4; j++) b.use('#8fdc52', { vary: 0.08, sway: 0.02 }).blade([p[0], 0.05, p[2]], [Math.cos(j * 1.6), 0.9, Math.sin(j * 1.6)], 0.05, 0.03, [0, 1, 0], 1, 0.02, 0.008);
    column(...([polar(0.435, 0.655)[0], polar(0.435, 0.655)[2]] as const), 0.045, 0.3);
    heap(b, 0.42, 0.3, 0.13, 10, 0.052, BASALT);
    basket(b, 0.2, 0.52, 1, '#a3cc58', 0.03);
    pennon(b, polar(0.7, 0.64), 0.42, 0.013, 0.2);
    return b.build(0.6);
  }
  // À gauche les tomates, à droite les courges, autour de la source les jeunes salades.
  for (const row of plots.slice(0, 2)) row.forEach((p, k) => {
    for (let j = 0; j < 12; j++) { const a = j * 2.4 + k; const y = 0.04 + (j / 12) * 0.15; b.use(j % 2 ? '#4fae3c' : '#74cc4c', { vary: 0.1, sway: 0.03, snow: 0.7 }).blade([p[0], y, p[2]], [Math.cos(a), 0.45 + j * 0.05, Math.sin(a)], 0.09 - j * 0.002, 0.052, [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], 1, 0.03, 0.015); }
    for (let j = 0; j < 4; j++) { const a = j * 1.7 + k * 1.1; b.use(j === 3 ? '#ff8a2a' : '#f0342a', { vary: 0.07, snow: 0.3, sway: 0.01 }).move(p[0] + Math.cos(a) * 0.045, 0.085 + j * 0.036, p[2] + Math.sin(a) * 0.045, () => b.ball(0.024, 0.022, 0.024, { detail: 0 })); }
  });
  for (const row of plots.slice(3, 5)) row.forEach((p, k) => {
    for (let j = 0; j < 7; j++) { const a = j * 0.9 + k; b.use(j % 2 ? '#3f9a38' : '#5fbb45', { vary: 0.1, sway: 0.02, snow: 0.8 }).blade([p[0], 0.05, p[2]], [Math.cos(a), 0.65, Math.sin(a)], 0.095, 0.08, [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], 1, 0.02, 0.035); }
    if (k % 2 === 0) b.use('#ff8f2e', { vary: 0.08, snow: 0.7 }).move(p[0] + 0.03, 0.095, p[2] + 0.02, () => b.ball(0.046, 0.036, 0.046, { detail: 1 }));
  });
  for (const row of [plots[2], plots[5]]) for (const p of row) for (let j = 0; j < 7; j++) { const a = j * 0.9 + p[0] * 9; b.use(j % 2 ? '#8fdc52' : '#b4ee6c', { vary: 0.08, sway: 0.02, snow: 0.7 }).blade([p[0], 0.055, p[2]], [Math.cos(a), 0.7, Math.sin(a)], 0.062, 0.044, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 1, 0.02, 0.008); }
  // Au creux du croissant, des buissons chargés de fruits.
  bush(b, ...polar(0.525, 0.53, 0.04), 0.13, { leaf: '#5cbf3f', heart: '#2f7d2c', fruit: '#ff7a1f', n: 40, fruits: 12, big: 0.031 });
  bush(b, ...polar(0.625, 0.54, 0.04), 0.105, { leaf: '#6fce49', heart: '#388a31', fruit: '#f0342a', n: 34, fruits: 11, big: 0.026 });
  // Une toile en triangle, nouée aux colonnes et à une côte plantée, abrite les jarres.
  const [ta, tb, tc]: Vec3[] = [polar(0.295, 0.65, 0.4), polar(0.435, 0.63, 0.46), polar(0.37, 0.37, 0.33)];
  column(polar(0.435, 0.655)[0], polar(0.435, 0.655)[2], 0.045, 0.45);
  column(polar(0.29, 0.67)[0], polar(0.29, 0.67)[2], 0.045, 0.39);
  bones(b, [[tc[0] * 1.36, -0.05, tc[2] * 1.36], [tc[0] * 1.34, 0.18, tc[2] * 1.34], [tc[0] * 0.99, 0.35, tc[2] * 0.99]], [0.02, 0.016, 0.009], 6);
  const shade: Spot = (u, v) => { const p = along(along(ta, tb, u), tc, v * 0.98); return [p[0], p[1] - Math.sin(u * Math.PI) * 0.03 * (1 - v), p[2]]; };
  cloth(b, shade, 6, 5, (_, j) => (j % 2 ? cream(b, 0.01) : team(b, 0.01)), 0.008);
  // Deux petits croissants devant, chacun autour de sa plante.
  for (const [u, q, m] of [[0.035, 0.6, 0], [0.965, 0.6, 0.02]] as const) {
    const [x, , z] = polar(u, q);
    moon(x, z, 0.1, m, 0.5, 0.09, 0.036);
    bush(b, x, 0.03, z, 0.066, { leaf: '#7ada4e', heart: '#3c9434', fruit: '#ff5a2a', n: 20, fruits: 7, big: 0.021 });
  }
  jar(b, polar(0.315, 0.54)[0], polar(0.315, 0.54)[2], 0.95, CLAY, 0.03);
  jar(b, polar(0.35, 0.54)[0], polar(0.35, 0.54)[2], 0.75, '#d08a52', 0.03);
  // Des éclats d'obsidienne au bord.
  for (const [u, h] of [[0.082, 0.13], [0.092, 0.09], [0.925, 0.12], [0.665, 0.16]] as const) b.move(...polar(u, 0.69, -0.02), () => b.roll((r() - 0.5) * 0.5, () => void b.use('#1d1826', { glow: 1, snow: 0.3, vary: 0.05 }).lathe([[0.032, 0], [0.024, h * 0.6], [0, h]], 4, { smooth: false, rough: 0.2 })));
  pennon(b, polar(0.715, 0.65, 0.2), 0.44, 0.014, 0.27);
  return b.build(0.6);
};

// ------------------------------------------------------------- côte

/** La barque, l'étrave vers +z, la quille en y = 0 ; `done` dit combien de bordés sont posés. */
function skiff(b: Builder, done = 1): void {
  const n = 11;
  const half = (f: number): number => Math.sin(Math.min(1, f * 1.08 + 0.13) * Math.PI) ** 0.6 * 0.15;
  const at = (k: number, s: number, v: number, inn = 0): Vec3 => {
    const f = k / (n - 1);
    return [s * (half(f) * (0.34 + 0.66 * v ** 0.7) - inn), 0.02 + v * (0.15 + Math.abs(f - 0.45) ** 2 * 0.36) + inn * (1 - v), -0.36 + f * 0.72 + v * (f > 0.85 ? 0.05 : 0)];
  };
  const hues = [DRIFT[1], DRIFT[2], WHITE];
  for (let k = 1; k < n; k++) {
    for (const s of [-1, 1]) for (let q = 0; q < 3 * done; q++) {
      const quad = [at(k - 1, s, q / 3), at(k, s, q / 3), at(k, s, (q + 1) / 3), at(k - 1, s, (q + 1) / 3)];
      b.use(hues[q], { tint: q === 2 ? 1 : 0, vary: 0.03, snow: 0.2 }).face(s > 0 ? quad.reverse() : quad);
      const inside = [at(k - 1, s, q / 3, 0.014), at(k, s, q / 3, 0.014), at(k, s, (q + 1) / 3, 0.014), at(k - 1, s, (q + 1) / 3, 0.014)];
      b.use('#a8977c', { vary: 0.04, snow: 0.5 }).face(s > 0 ? inside : inside.reverse());
    }
    b.use('#b5a58a', { vary: 0.05, snow: 0.6 }).face([at(k - 1, -1, 0.12, 0.012), at(k, -1, 0.12, 0.012), at(k, 1, 0.12, 0.012), at(k - 1, 1, 0.12, 0.012)]);
    b.use('#7d5a3a', { snow: 0 }).face([at(k - 1, 1, 0), at(k, 1, 0), at(k, -1, 0), at(k - 1, -1, 0)]);
  }
  b.use('#a3937a', { vary: 0.04, snow: 0.6 });
  if (done >= 1) for (const s of [-1, 1]) b.tube(Array.from({ length: n }, (_, k) => at(k, s, 1)), 0.014, 5);
  else for (let k = 1; k < n - 2; k += 2) for (const s of [-1, 1]) b.tube([0, 0.35, 0.7, 1.05].map((v) => at(k, s, v)), 0.011, 4);
  b.tube([at(0, 0, 0), at(0, 0, 1.1)], 0.018, 5);
  b.tube([at(n - 1, 0, 0), at(n - 1, 0, 0.6), at(n - 1, 0, 1.35)], [0.018, 0.018, 0.013], 5);
}

const coast = (stage: Stage): MeshData => {
  const b = new Builder(2341);
  const r = b.random;
  const edge = rim(0.74, 5.0);
  const sand = '#f0dcab';
  land(b, [
    { r: flat(0), y: 0.034, c: sand },
    { r: share(edge, 0.22), y: 0.036, c: mix(sand, '#d9bd84', 0.5) },
    { r: share(edge, 0.45), y: 0.038, c: sand },
    { r: share(edge, 0.64), y: 0.036, c: mix(sand, '#fff0cc', 0.5) },
    { r: share(edge, 0.82), y: 0.034, c: sand },
    { r: share(edge, 0.95, 2), y: 0.022, c: mix(sand, '#d9bd84', 0.35) },
    { r: edge, y: -0.03, c: '#dcc188' },
    { r: share(edge, 0.98, 2), y: -0.3, c: '#c9ab74' },
  ]);
  // Les rides du vent dans le sable.
  for (const [q, u0, u1] of [[0.44, 0.9, 1.06], [0.5, 0.86, 0.99], [0.56, 0.02, 0.1], [0.42, 0.2, 0.32], [0.46, 0.62, 0.74]] as const) b.use('#dfc58e', { vary: 0.02, snow: 0.9 }).tube(Array.from({ length: 6 }, (_, k) => polar(u0 + (k / 5) * (u1 - u0), q + Math.sin(k * 1.8) * 0.008, 0.033)), [0.002, 0.01, 0.012, 0.012, 0.01, 0.002], 4);
  const wood = (from: Vec3, to: Vec3, q: number, o: { around?: number; bend?: number } = {}): void => beam(b, from, to, q, DRIFT[Math.floor(r() * 3)], { around: 5, bend: 1.1, thin: 0.8, ...o });
  const rollers = (): void => { for (const z of [-0.21, 0.03, 0.26]) wood([-0.2, 0.062, z], [0.2, 0.062, z + 0.02], 0.031, { around: 7, bend: 0.2 }); };
  const berth = (draw: () => void): void => void b.turn(0.62, draw);
  const planks = (n: number): void => { for (let k = 0; k < n; k++) b.move(-0.46, 0.035 + k * 0.021, 0.2, () => b.turn(1 + k * 0.09, () => void b.use(DRIFT[k % 3], { vary: 0.06, snow: 0.8 }).box(0.4, 0.019, 0.065, { bevel: 0 }))); };
  /** Un séchoir de bois flotté : deux chevalets, deux perches l'une devant l'autre. */
  const rack = (u: number, w: number, load: number, seed: number): void => inward(b, u, 0.61, () => {
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) wood([s * w * 0.5, -0.12, q * 0.105], [s * w * 0.5, 0.51, q * -0.03], 0.017);
      wood([s * w * 0.5, 0.25, -0.075], [s * w * 0.5, 0.25, 0.085], 0.012, { bend: 0.2 });
      knot(b, s * w * 0.5, 0.45, 0, 0.032);
    }
    for (const [y, z] of [[0.45, 0], [0.265, 0.085]] as const) {
      wood([-w * 0.62, y, z], [w * 0.62, y, z], 0.014, { bend: 0.3 });
      if (load) fishes(b, [-w * 0.46, y, z], [w * 0.46, y, z], load, y > 0.3 ? 1.12 : 1, seed + (y > 0.3 ? 0 : 1));
    }
  });
  // Deux côtes de baleine portent le filet.
  const [na, nc]: Vec3[] = [polar(0.69, 0.67), polar(0.835, 0.67)];
  const ribs = (): void => { for (const p of [na, nc]) bones(b, [[p[0], -0.12, p[2]], [p[0] * 1.03, 0.16, p[2] * 1.03], [p[0] * 0.98, 0.34, p[2] * 0.98], [p[0] * 0.82, 0.5, p[2] * 0.82]], [0.028, 0.026, 0.02, 0.008], 6); };
  if (stage === 0) {
    pegs(b, (u) => { const [x, , z] = polar(u, edge(u * TAU) * 0.9); return [x, z]; }, 9, 0.07);
    berth(() => { rollers(); wood([0, 0.115, -0.36], [0, 0.115, 0.36], 0.026, { bend: 0.1 }); });
    inward(b, 0.34, 0.56, () => { for (let k = 0; k < 7; k++) stack(b, k, 0.18, 0.06, DRIFT[k % 3]); });
    for (const u of [0.47, 0.6]) wood(polar(u, 0.6, -0.1), polar(u, 0.6, 0.3), 0.018);
    planks(4);
    return b.build(0.55);
  }
  if (stage === 1) {
    berth(() => { rollers(); b.move(0, 0.09, 0, () => skiff(b, 0.6)); });
    rack(0.41, 0.46, 0, 0);
    inward(b, 0.575, 0.61, () => { for (const s of [-1, 1]) for (const q of [-1, 1]) wood([s * 0.23, -0.12, q * 0.105], [s * 0.23, 0.51, q * -0.03], 0.017); });
    ribs();
    planks(5);
    inward(b, 0.2, 0.6, () => { for (let k = 0; k < 4; k++) stack(b, k, 0.15, 0.06, DRIFT[k % 3]); });
    pennon(b, polar(0.3, 0.62), 0.42, 0.013, 0.2);
    return b.build(0.55);
  }
  // La barque sur ses rondins, un peu couchée, la voile hissée à sécher.
  berth(() => {
    rollers();
    b.move(0, 0.088, 0, () => b.roll(0.1, () => {
      skiff(b);
      for (const z of [-0.2, 0.17]) b.use(DRIFT[2], { vary: 0.04, snow: 0.7 }).move(0, 0.128, z, () => b.box(0.25, 0.018, 0.07, { bevel: 0.004 }));
      beam(b, [0, 0.03, 0.02], [0, 0.78, 0.02], 0.019, DRIFT[1], { thin: 0.7, bend: 0.2 });
      beam(b, [-0.24, 0.7, 0.045], [0.24, 0.7, 0.045], 0.013, DRIFT[0], { around: 5, bend: 0.2 });
      const sail: Spot = (u, v) => [(u - 0.5) * (0.44 - (1 - v) * 0.06), 0.31 + v * 0.38 + Math.sin(u * Math.PI) * 0.03 * (1 - v), 0.05 + Math.sin(v * Math.PI * 0.9) * (0.03 + 0.075 * Math.sin(u * Math.PI))];
      cloth(b, sail, 7, 5, (i) => (i % 2 ? cream(b, 0.01) : team(b, 0.01)), 0.008);
      b.use(ROPE, { snow: 0.2 });
      for (const z of [0.4, -0.36]) b.tube([[0, 0.74, 0.02], [0, 0.24, z]], 0.005, 3);
    }));
  });
  rack(0.41, 0.46, 8, 0);
  rack(0.575, 0.46, 8, 2);
  // Le filet sèche entre les os, ses flotteurs en guirlande.
  ribs();
  const web: Spot = (u, v) => { const p = along(na, nc, u); const w = Math.sin(u * Math.PI); const k = 0.98 - v ** 2 * 0.16; return [p[0] * k, 0.06 + v * 0.42 - w * 0.07 * v, p[2] * k]; };
  net(b, web, 9, 5);
  b.use(ROPE, { vary: 0.03, snow: 0.3 }).tube(Array.from({ length: 8 }, (_, k) => web(k / 7, 1)), 0.011, 4);
  for (let k = 0; k < 6; k++) float(b, web((k + 0.5) / 6, 1.03), 0.037, k % 2 === 0);
  // Paniers de coquillages, jarre.
  for (const [u, q, s, c] of [[0.115, 0.58, 1.15, '#39456b'], [0.17, 0.61, 1, '#f6dcc8'], [0.142, 0.69, 0.8, '#ef7d5c']] as const) basket(b, polar(u, q)[0], polar(u, q)[2], s, c, 0.028);
  jar(b, polar(0.222, 0.61)[0], polar(0.222, 0.61)[2], 1.05, CLAY, 0.028);
  // Un os planté et sa grappe de flotteurs.
  const [fx, , fz] = polar(0.275, 0.64);
  bones(b, [[fx, -0.12, fz], [fx * 1.03, 0.2, fz], [fx * 0.98, 0.42, fz]], [0.024, 0.02, 0.01], 6);
  for (let k = 0; k < 7; k++) float(b, [fx + Math.sin(k * 2.4) * 0.047, 0.36 - k * 0.032, fz + Math.cos(k * 2.4) * 0.047], 0.041, k % 3 !== 1);
  // Les rames, posées sur le sable.
  for (const [x, z, a] of [[-0.24, 0.5, 1.15], [-0.16, 0.54, 1.3]] as const) b.move(x, 0.05, z, () => b.turn(a, () => {
    wood([0, 0, -0.24], [0, 0.01, 0.16], 0.011, { bend: 0.1 });
    b.use(DRIFT[2], { vary: 0.04, snow: 0.7 }).move(0, 0.01, 0.22, () => b.box(0.062, 0.013, 0.15, { bevel: 0.004, middle: true }));
  }));
  // Étoiles de mer, coquilles et galets.
  for (const [u, q, s, c] of [[0.93, 0.66, 1, '#f0683f'], [0.32, 0.5, 0.9, '#f39a4a']] as const) {
    const [x, , z] = polar(u, q);
    for (let k = 0; k < 5; k++) b.use(c, { vary: 0.04, snow: 0.5 }).blade([x, 0.05, z], [Math.cos(k * 1.257), 0.02, Math.sin(k * 1.257)], 0.07 * s, 0.045 * s, [0, 1, 0], 1, 0);
  }
  for (let k = 0; k < 10; k++) b.use(['#ffffff', '#f0c9b4', '#c9c2b6'][k % 3], { vary: 0.05, snow: 0.7 }).move(...polar(r(), 0.45 + r() * 0.22, 0.042), () => b.ball(0.018 + r() * 0.01, 0.011, 0.016, { detail: 0 }));
  // Les oyats du bord.
  for (const [u, s] of [[0.03, 1], [0.32, 1.3], [0.5, 1.5], [0.645, 1.3], [0.9, 1.1]] as const) for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    const [x, , z] = polar(u, 0.69);
    b.use(k % 2 ? '#b9bf62' : '#d3cf83', { vary: 0.08, sway: 0.1, snow: 0.5 }).blade([x + Math.cos(a) * 0.02, 0.01, z + Math.sin(a) * 0.02], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], (0.12 + r() * 0.06) * s, 0.02, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 1, 0.1, 0.02);
  }
  return b.build(0.55);
};

const FORMS = { forest, marsh, mountain, volcano, coast } as const;

/** `make:field.forest0` fini, `site:field.forest0` fondations, `site:field.forest1` charpente ; de même pour les autres terrains. */
export const FOODS: Record<string, () => MeshData> = Object.fromEntries(
  Object.entries(FORMS).flatMap(([name, make]) => [[`make:field.${name}0`, () => make(2)], [`site:field.${name}0`, () => make(0)], [`site:field.${name}1`, () => make(1)]]),
);
