import { along, basket, cloth, CREAM, cream, crown, facing, firepit, hanging, heap, jar, normal, over, pan, pennon, TAU, team, upright, WHITE, type Spot } from '../buildings.ts';
import { AQUA, arch, ASHLAR, awning, bar, box, BRICK, bricks, bricksOn, BRONZE, CHROME, clock, COPPER, DARK, disc, DRESSED, frieze, gaslight, GLASS, glazed, GOLD, IRON, KILN, LAMP, LIME, loft, MINT, MUSTARD, oblong, pans, PATINA, plate, recast, ringed, round, roundDoor, roundShield, sash, SEA, shell, SHELLAC, starburst, TEAK, tiles, walls, type Craft, type Flat } from '../epochs.ts';
import { clamp, cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix } from '../lib/engine/mesh.ts';
import { arc, bullseye, curtain, teeth } from './arms.ts';
import { landed } from './plans.ts';

/**
 * Le rivage, du bronze (2) aux étoiles (6). Le vent sale tout et rien ne pousse droit : on bâtit comme on fait un bateau.
 * Sable et galets dessous ; bordages à clins, toits en carène, ponts, mâts et voiles dessus ; du bois blanchi, de la chaux, puis
 * la tôle peinte des paquebots, puis la nacre. Le même sol et les mêmes objets reviennent d'un bâtiment à l'autre.
 */

// ------------------------------------------------------- la trousse

export const SAND = '#ecd7a6';
const TAR = '#574a40';
export const HEMP = '#b48d55';
export const NET = '#7a6b52';
export const SHELLS = ['#f0c9b4', '#fbeadb', '#e79f86', '#f6d9c4'] as const;
export const PEBBLES = ['#a3a5a2', '#c9c5bd', '#8f918f', '#e6e0d5', '#b9a59a', '#b6b6b0'] as const;
const CATCH = ['#a9c6d3', '#e39a78', '#8fb3c4', '#d8dde0'] as const;
/** Le bois salé, du gris argent au blanc d'os. */
export const salted = (f: number): string => mix('#a69b89', '#efe8da', f);
/** La peinture des volets et des bouées, du vert d'eau. */
const FOAM = '#6fae9f';
const NAVY = '#34566b';

const add = (a: Vec3, c: Vec3, k = 1): Vec3 => [a[0] + c[0] * k, a[1] + c[1] * k, a[2] + c[2] * k];
const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
/** Un morceau d'une surface. */
const part = (s: Spot, u0: number, u1: number, v0 = 0, v1 = 1): Spot => (u, v) => s(lerp(u0, u1, u), lerp(v0, v1, v));
/** Un repère posé sur une surface : z sort, x suit `u`. */
function onto(b: Builder, skin: Spot, u: number, v: number, draw: () => void, lift = 0): void {
  const z = normal(skin, u, v);
  const run = sub(skin(u + 0.01, v), skin(u - 0.01, v));
  const x = unit(add(run, z, -dot(run, z)));
  const y = cross(z, x);
  const p = add(skin(u, v), z, lift);
  b.within([x[0], y[0], z[0], p[0], x[1], y[1], z[1], p[1], x[2], y[2], z[2], p[2]], draw);
}
/** Un tube dont le tracé tient dans le plan de normale `n` : sa section ne se tord jamais. */
export function limb(b: Builder, pts: readonly Vec3[], r: number | readonly number[], around: number, n: Vec3): void {
  const y = unit(n);
  const z = unit(cross(Math.abs(y[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], y));
  const x = cross(y, z);
  b.within([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0], () => void b.tube(pts.map((p): Vec3 => [dot(p, x), dot(p, y), dot(p, z)]), r, around));
}
/** Une branche : comme `b.tube`, mais son repère ne vrille pas quand elle passe près de la verticale. */
export function branch(b: Builder, pts: readonly Vec3[], r: number | readonly number[], around: number): void {
  const d = unit(sub(pts[pts.length - 1], pts[0]));
  limb(b, pts, r, around, cross(d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]));
}
/** Une face dont les points confondus sautent : à la pointe d'une coque, quatre coins n'en font que trois, et la face y perdrait sa lumière. */
function patch(b: Builder, corners: readonly Vec3[], light = 1): void {
  const pts = corners.filter((p, k) => { const q = corners[(k + 1) % corners.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-4; });
  if (pts.length > 2) b.face(pts, light);
}
/** Un espar : droit, un peu aminci, le bout clair. */
export function spar(b: Builder, from: Vec3, to: Vec3, r: number, tone = 0.3 + b.random() * 0.5, around = 6): void {
  b.use(salted(tone), { vary: 0.03, snow: 0.5 }).tube([from, to], [r * 1.05, r * 0.88], around);
  b.use(salted(Math.min(1, tone + 0.35)), { vary: 0.03, snow: 0.6 });
  upright(b, to, add(to, sub(to, from)), () => b.lathe([[r * 0.88, -0.001], [0, r * 0.25]], around));
}

// Ce que la grève rend.

export const pebble = (b: Builder, x: number, y: number, z: number, r: number, color: string = PEBBLES[Math.floor(b.random() * 6)]): void =>
  void b.use(color, { vary: 0.05, snow: 0.7 }).move(x, y, z, () => b.turn(b.random() * 6, () => b.ball(r * 1.12, r * 0.74, r * 0.92, { detail: 0, under: 0.75 })));
/** Une coquille Saint-Jacques, la charnière vers -z, bombée vers le haut. */
export function scallop(b: Builder, x: number, y: number, z: number, s: number, yaw = 0, color: string = SHELLS[0], ribs = 4): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    const p = (k: number, f: number, h: number): Vec3 => { const a = lerp(-1.25, 1.25, k / ribs); return [Math.sin(a) * s * f, h * s, (Math.cos(a) * 1.15 * f - 0.55) * s]; };
    for (let k = 0; k < ribs; k++) {
      b.use(k % 2 ? color : mix(color, '#ffffff', 0.35), { vary: 0.03, snow: 0.5 });
      b.face([p(k, 0.1, 0.12), p(k, 0.62, 0.4), p(k + 1, 0.62, 0.4), p(k + 1, 0.1, 0.12)]).face([p(k, 0.62, 0.4), p(k, 1, 0), p(k + 1, 1, 0), p(k + 1, 0.62, 0.4)], 0.95);
    }
  }));
}
export const starfish = (b: Builder, x: number, y: number, z: number, r: number, color = '#ea8a4e'): void =>
  void b.use(color, { vary: 0.04, snow: 0.5 }).move(x, y, z, () => { for (let k = 0; k < 5; k++) { const a = (q: number): Vec3 => [Math.sin(((k + q) / 5) * TAU) * r * (q ? 0.42 : 1), 0, Math.cos(((k + q) / 5) * TAU) * r * (q ? 0.42 : 1)]; b.face([[0, r * 0.3, 0], a(-0.5), a(0)]).face([[0, r * 0.3, 0], a(0), a(0.5)], 0.93); } });
/** Une touffe d'oyat, l'herbe des dunes. */
export function oyat(b: Builder, p: Vec3, s = 1): void {
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + b.random();
    b.use(k % 2 ? '#a3ab62' : '#cdc682', { vary: 0.09, sway: 0.06, snow: 0.7 }).blade([p[0] + Math.cos(a) * 0.012, p[1], p[2] + Math.sin(a) * 0.012], [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], (0.1 + b.random() * 0.06) * s, 0.02 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.97, 0.06, 0.015);
  }
}
/** La plage sous un bâtiment : rides de vent, bord mouillé, oyats, coquilles et galets ; `slab` y pose une dalle. */
function beach(b: Builder, reach: (a: number) => number, o: { tufts?: number; bits?: number; slab?: string; lawn?: number; clear?: (a: number) => boolean } = {}): void {
  const { tufts = 6, bits = 9, slab, lawn = 0.78, clear = () => false } = o;
  const n = 27;
  const at = (a: number, f: number, y: number): Vec3 => { const r = reach(a) * f * (f < 0.9 && !slab ? 1 + 0.05 * Math.sin(a * 3 + f * 9) + 0.03 * Math.sin(a * 7 + f * 5) : 1); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const pale = (f: number): string => mix(SAND, '#fff6da', f);
  const edge: ReadonlyArray<readonly [number, number, string]> = [[0.93, 0.016, mix(SAND, '#a98a5a', 0.2)], [1, -0.03, mix(SAND, '#8f7348', 0.45)], [0.985, -0.3, '#a98d5e']];
  const rows: ReadonlyArray<readonly [number, number, string]> = slab
    ? [[0, 0.036, slab], [0.4, 0.036, slab], [lawn, 0.034, mix(slab, '#ffffff', 0.15)], [lawn + 0.012, 0.018, mix(slab, '#8a7a60', 0.35)], [0.88, 0.02, SAND], ...edge]
    : [[0, 0.034, SAND], [0.3, 0.033, pale(0.35)], [0.55, 0.029, pale(0.2)], [0.78, 0.024, SAND], ...edge];
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) {
    const [a, c] = [(k / n) * TAU, ((k + 1) / n) * TAU];
    const quad = [at(a, rows[r][0], rows[r][1]), at(c, rows[r][0], rows[r][1]), at(c, rows[r - 1][0], rows[r - 1][1]), at(a, rows[r - 1][0], rows[r - 1][1])];
    b.use(rows[r][2], { vary: 0.018, snow: 0.8 }).face(r === 1 ? quad.slice(0, 3) : quad);
  }
  if (!slab) for (let k = 0; k < 5; k++) {
    const [a, f] = [k * 1.31 + 0.5, 0.66 + (k % 3) * 0.09];
    b.use(mix(SAND, '#c79f62', 0.35), { vary: 0.02, snow: 0.9 }).tube([-0.2, -0.1, 0, 0.1, 0.2].map((q) => at(a + q, f + Math.sin(q * 16 + k) * 0.02, 0.0235)), [0.002, 0.009, 0.01, 0.009, 0.002], 4);
  }
  for (let k = 0; k < tufts; k++) { const a = ((k + 0.2 + b.random() * 0.6) / tufts) * TAU; if (!clear(a)) oyat(b, at(a, 0.89, 0.01)); }
  for (let k = 0; k < bits; k++) {
    const a = ((k + 0.3 + b.random() * 0.5) / bits) * TAU;
    const p = at(a, 0.87 + b.random() * 0.06, 0.022);
    if (clear(a)) continue;
    if (k % 3 === 0) scallop(b, p[0], p[1], p[2], 0.032 + b.random() * 0.012, b.random() * TAU, SHELLS[k % 4]);
    else pebble(b, p[0], p[1], p[2], 0.016 + b.random() * 0.016);
  }
}

// Le bordage : des planches qui se recouvrent, sur n'importe quelle surface.

/** Des virures à clins posées de bas en haut ; `paint` peint une planche entière, `under` ferme le dedans. */
export function clinker(b: Builder, skin: Spot, o: { rows: number; cols?: number; lap?: number; from?: number; to?: number; under?: string | null; run?: number; paint?: (row: number, k: number) => void }): void {
  const { rows, cols = 10, lap = 0.013, from = 0, to = 1, under = '#8f8371', run = 3, paint = () => void b.use(salted(b.random()), { vary: 0.012, snow: 0.8 }) } = o;
  if (under) {
    const half = Math.ceil(cols / 2);
    for (let i = 0; i < half; i++) for (let j = 0; j < 3; j++) {
      const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
      b.use(TAR, { vary: 0, snow: 0 });
      patch(b, quad.map(([p, q]) => over(skin, p / half, lerp(from, to, q / 3), -0.004)));
      b.use(under, { vary: 0.03, snow: 0 });
      patch(b, quad.map(([p, q]) => over(skin, p / half, lerp(from, to, q / 3), -0.012)).reverse(), 0.85);
    }
  }
  const step = (to - from) / rows;
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to, v + step * 1.14);
    let left = 0;
    for (let i = 0; i < cols; i++) {
      if (left === 0) { left = 1 + Math.floor(b.random() * run); paint(k, i); }
      const end = --left === 0 || i === cols - 1;
      const [p, q] = [i / cols, (end ? i + 0.97 : i + 1) / cols];
      const [l0, l1] = [over(skin, p, v, lap), over(skin, q, v, lap)];
      patch(b, [l0, l1, over(skin, q, top, lap * 0.1), over(skin, p, top, lap * 0.1)]);
      patch(b, [over(skin, p, v, -0.003), over(skin, q, v, -0.003), l1, l0], 0.72);
    }
  }
}
/** Le même bardage sur un mur droit en z = 0, de `y0` à `y1` : `half` donne la demi-largeur à chaque hauteur. */
export function siding(b: Builder, half: (y: number) => number, y0: number, y1: number, rows: number, paint: (row: number) => void, lap = 0.011): void {
  const step = (y1 - y0) / rows;
  for (let k = 0; k < rows; k++) {
    const [y, t] = [y0 + k * step, y0 + (k + 1) * step];
    const [p, q] = [half(y), half(t)];
    paint(k);
    b.face([[-p, y, lap], [p, y, lap], [q, t, 0.001], [-q, t, 0.001]]).face([[-p, y, 0], [p, y, 0], [p, y, lap], [-p, y, lap]], 0.7);
  }
}

// Les coques.

type Hull = (f: number, s: number) => Vec3;
interface Lines { long: number; beam: number; deep: number; sheer?: number; at?: Vec3; lean?: number; yaw?: number; afloat?: boolean }
/** `f` va de la poupe (0) à la proue (1), `s` d'un plat-bord (-1) à l'autre (1), la quille en 0. Retournée, la quille au ciel ; `afloat` la remet à l'endroit. */
export const hull = ({ long, beam, deep, sheer = 0.06, at = [0, 0, 0], lean = 0, yaw = 0, afloat = false }: Lines): Hull => {
  const [cl, sl, cy, sy] = [Math.cos(lean), Math.sin(lean), Math.cos(yaw), Math.sin(yaw)];
  return (f, s) => {
    const e = clamp(2 * f - 1, -1, 1);
    const x = (e * long) / 2;
    let y = -sheer * e * e + deep * (1 - Math.abs(e) ** 4) * (1 - Math.abs(s) ** lerp(2, 1.2, e * e));
    let z = (beam / 2) * (1 - Math.abs(e) ** 2.3) * Math.sign(s) * Math.abs(s) ** 0.84;
    if (afloat) [y, z] = [-y, -z];
    [y, z] = [y * cl + z * sl, z * cl - y * sl];
    return [at[0] + x * cy + z * sy, at[1] + y, at[2] + z * cy - x * sy];
  };
};
/** Un flanc de coque en surface, `v` toujours vers le haut : du plat-bord à la quille retournée, ou de la quille au plat-bord à flot. */
const flank = (h: Hull, s: number, afloat = false): Spot => (u, v) => { const f = s > 0 === !afloat ? u : 1 - u; return h(f, s * (afloat ? v : 1 - v)); };
/** Le dedans d'une coque ouverte : le vaigrage, posé sur les mêmes couples que les bordages. */
function lining(b: Builder, skin: Spot, cols: number, from = 0, rows = 4, color = '#d6c3a0'): void {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    b.use(mix(color, salted(1), (j % 2) * 0.4), { vary: 0.03, snow: 0.3 });
    patch(b, [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([p, q]) => over(skin, p / cols, lerp(from, 1, q / rows), -0.006)), 0.9);
  }
}
/** Une barque à flot, l'étrave vers +z, le fond en y = 0 : le bordé, les plats-bords, la quille, les bancs. */
export function boat(b: Builder, o: { long: number; beam: number; deep: number; sheer?: number; rows?: number; cols?: number; paint?: (row: number) => void; trim?: string; under?: string; seats?: readonly number[] }): Hull {
  const { long, beam, deep, sheer = 0.05, rows = 4, cols = 8, trim = salted(0.2), under = '#a08f78', seats = [0.3, 0.55] } = o;
  const h = hull({ long, beam, deep, sheer, at: [0, deep, 0], yaw: -Math.PI / 2, afloat: true });
  const paint = o.paint ?? ((k: number): void => void (k === rows - 1 ? b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.6 }) : b.use(salted(0.3 + b.random() * 0.6), { vary: 0.02, snow: 0.7 })));
  for (const s of [-1, 1]) {
    clinker(b, flank(h, s, true), { rows, cols, lap: 0.008, under, paint, run: 9 });
    b.use(trim, { vary: 0.03, snow: 0.6 }).tube(seq(8).map((f) => h(f, s)), 0.009, 4);
  }
  limb(b.use(trim, { vary: 0.02, snow: 0.6 }), [add(h(0, 0), [0, 0.035, -0.012]), ...seq(6).map((f) => add(h(f, 0), [0, -0.004, 0])), add(h(1, 0), [0, 0.045, 0.014])], 0.011, 5, [1, 0, 0]);
  for (const f of seats) { const [p, q] = [h(f, 1), h(f, 0)]; b.use(salted(0.7), { vary: 0.03, snow: 0.6 }).move(0, p[1] - 0.022, q[2], () => b.box(Math.abs(p[0]) * 1.94, 0.012, 0.045, { bevel: 0 })); }
  return h;
}
/** Une rame : hampe et pale. */
function oar(b: Builder, foot: Vec3, head: Vec3, r = 0.011, color = salted(0.8)): void {
  spar(b, foot, head, r, 0.6, 5);
  upright(b, head, along(foot, head, 2), () => b.use(color, { vary: 0.03, snow: 0.4 }).slab([[-0.012, -0.03], [0.012, -0.03], [0.034, 0.04], [0.03, 0.13], [0, 0.15], [-0.03, 0.13], [-0.034, 0.04]], 0.011));
}

// Cordes, filets, oiseaux.

export const rope = (b: Builder, pts: readonly Vec3[], r = 0.007, color = HEMP): void => void b.use(color, { vary: 0.03, snow: 0.2 }).tube(pts, r, r < 0.0076 ? 3 : 4);
export const slack = (a: Vec3, c: Vec3, sag: number, n = 5): Vec3[] => seq(n).map((f) => { const p = along(a, c, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; });
/** Un filet à larges mailles sur une surface, ses flotteurs le long du haut. */
export function net(b: Builder, at: Spot, nu: number, nv: number, floats = 0, color = NET, cork = '#e0a24c'): void {
  b.use(color, { vary: 0.05, snow: 0.2 });
  for (const s of [0, 1]) for (let k = -nv + 1; k < nu; k++) {
    const pts: Vec3[] = [];
    for (let j = 0; j <= nv; j++) if (k + j >= 0 && k + j <= nu) pts.push(at(s ? 1 - (k + j) / nu : (k + j) / nu, j / nv));
    if (pts.length > 1) b.tube(pts, 0.0046, 3);
  }
  rope(b, seq(nu).map((u) => at(u, 1)), 0.008);
  for (let k = 0; k < floats; k++) b.use(k % 2 ? cork : CREAM, { vary: 0.05, snow: 0.5 }).move(...at((k + 0.5) / floats, 1), () => b.ball(0.024, 0.02, 0.02, { detail: 0 }));
}
/** Une glène de cordage posée à plat. */
export function coil(b: Builder, x: number, y: number, z: number, r: number, turns = 3): void {
  for (let k = 0; k < turns; k++) b.use(k % 2 ? HEMP : '#c9a56c', { vary: 0.05, snow: 0.5 }).move(x + Math.sin(k * 2) * 0.004, y + k * 0.016, z, () => b.lathe([[r * 0.66, 0.002], [r, 0.004], [r * 0.98, 0.016], [r * 0.64, 0.012]], 10));
}
/** Une mouette posée, face à +z. */
export function gull(b: Builder, p: Vec3, yaw: number, s = 1): void {
  b.move(p[0], p[1], p[2], () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#e8a23a', { snow: 0 });
    for (const q of [-1, 1]) b.tube([[q * 0.014, 0, 0.004], [q * 0.014, 0.034, 0]], 0.005, 3);
    b.use('#ffffff', { vary: 0.01, snow: 0 }).move(0, 0.058, -0.004, () => b.pitch(-0.18, () => b.ball(0.034, 0.031, 0.062, { detail: 1 })));
    b.move(0, 0.1, 0.046, () => b.ball(0.025, 0.025, 0.027, { detail: 0 }));
    b.use('#33383e', { snow: 0 }).move(0, 0.066, -0.05, () => b.pitch(-1.75, () => b.slab([[-0.02, 0], [0.02, 0], [0.013, 0.062], [-0.013, 0.062]], 0.01)));
    b.use('#f2ac32', { snow: 0 }).move(0, 0.097, 0.068, () => b.pitch(Math.PI / 2, () => b.lathe([[0.009, 0], [0, 0.032]], 4)));
    for (const q of [-1, 1]) b.use('#a9b6c2', { vary: 0.02, snow: 0 }).move(q * 0.03, 0.064, -0.018, () => b.pitch(-0.12, () => b.ball(0.011, 0.024, 0.058, { detail: 0 })));
  })));
}
/** Un poisson couché, la tête vers +z. */
function fish(b: Builder, x: number, y: number, z: number, yaw: number, s = 1, color: string = CATCH[0]): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.06, snow: 0.2 }).ball(0.022, 0.015, 0.06, { detail: 0, under: 1.15 });
    b.face([[0, 0.002, -0.045], [0.022, 0.002, -0.085], [-0.022, 0.002, -0.085]]).face([[-0.022, 0.001, -0.085], [0.022, 0.001, -0.085], [0, 0.001, -0.045]]);
  })));
}

// Ce qui porte : quais, pieux, ponts.

/** Des pieux, le pied sombre là où la mer monte. */
export function piles(b: Builder, spots: readonly Flat[], y: number, r = 0.026, tone = 0.35): void {
  for (const [x, z] of spots) {
    b.use(mix(salted(tone), TAR, 0.55), { vary: 0.04, snow: 0.2 }).tube([[x, -0.3, z], [x, y * 0.35, z]], r * 1.1, 7);
    b.use(salted(tone), { vary: 0.05, snow: 0.5 }).move(x, 0, z, () => b.lathe([[r, y * 0.35], [r * 0.96, y], [0, y + 0.008]], 7));
  }
}
/** Un platelage : des lames en travers de z, de `z0` à `z1`, sur deux longerons. */
export function deck(b: Builder, x: number, w: number, z0: number, z1: number, y: number, n: number, paint: () => void = () => void b.use(salted(0.35 + b.random() * 0.55), { vary: 0.02, snow: 0.8 })): void {
  const step = (z1 - z0) / n;
  b.use(salted(0.05), { vary: 0.02, snow: 0.2 });
  for (const s of [-1, 1]) b.move(x + s * (w / 2 - 0.03), y - 0.05, (z0 + z1) / 2, () => b.box(0.03, 0.034, z1 - z0 - 0.01, { bevel: 0 }));
  for (let k = 0; k < n; k++) { paint(); b.move(x + (b.random() - 0.5) * 0.008, y - 0.018, z0 + (k + 0.5) * step, () => b.box(w, 0.018, step * 0.9, { bevel: 0 })); }
}
/** Le tour d'un contour, compté en longueur depuis le milieu de la façade ; `y0`, `y1` : ce que `v` parcourt. */
const skirt = (plan: readonly Flat[], y0: number, y1: number): Spot => {
  const n = plan.length;
  const far = [0];
  plan.forEach((p, k) => { const q = plan[(k + 1) % n]; far.push(far[k] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const total = far[n];
  // Le milieu de la façade : au centre du dernier bord s'il est droit, sinon au premier point.
  const [a, c] = [plan[n - 1], plan[0]];
  const start = Math.abs(a[1] - c[1]) < 1e-6 && a[0] < 0 ? total - (far[n] - far[n - 1]) / 2 : 0;
  return (u, v) => {
    const at = ((((u * total + start) % total) + total) % total);
    let k = 0;
    while (k < n - 1 && far[k + 1] < at) k++;
    const [p, q] = [plan[k], plan[(k + 1) % n]];
    const f = (at - far[k]) / (far[k + 1] - far[k] || 1);
    return [lerp(p[0], q[0], f), lerp(y0, y1, v), lerp(p[1], q[1], f)];
  };
};
/** Un bastingage le long d'une surface : montants, lisses, main courante. */
export function railing(b: Builder, path: Spot, u0: number, u1: number, n: number, y: number, h: number, o: { paint: () => void; rails?: number; r?: number; inset?: number; fine?: number } ): void {
  const { paint, rails = 2, r = 0.007, inset = -0.012, fine = 2 } = o;
  const at = (u: number, q: number): Vec3 => { const p = over(path, u, 0.5, inset); return [p[0], y + q, p[2]]; };
  paint();
  for (let k = 0; k <= n; k++) { const u = lerp(u0, u1, k / n); b.tube([at(u, -0.01), at(u, h)], r, 3); }
  for (let q = 1; q <= rails; q++) b.tube(seq(n * fine).map((f) => at(lerp(u0, u1, f), (h * q) / rails)), q === rails ? r * 1.35 : r * 0.8, q === rails ? 4 : 3);
}
/** Un hublot dans un mur en z = 0 : l'anneau et le verre. */
export function porthole(b: Builder, r: number, lit = false, rim: string = CHROME, pane: string = lit ? LAMP : SEA, n = 12): void {
  b.pitch(Math.PI / 2, () => {
    b.use(rim, { glow: 1, vary: 0.02, snow: 0.2 }).lathe([[r * 1.28, -0.004], [r * 1.28, r * 0.22], [r * 0.98, r * 0.28], [r * 0.96, 0.004]], n);
    b.use(pane, { glow: lit ? 2 : 1, vary: 0, snow: 0 }).lathe([[r, 0.005], [0, 0.007]], n);
  });
}
/** Une bouée de sauvetage à plat contre un mur en z = 0, un quart sur deux à la couleur du joueur. */
export function lifebuoy(b: Builder, r: number): void {
  for (let k = 0; k < 8; k++) {
    if (k % 2) b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.3 }); else b.use(CREAM, { vary: 0.01, snow: 0.4 });
    b.tube([0, 0.5, 1].map((f): Vec3 => { const a = ((k + f) / 8) * TAU; return [Math.sin(a) * r, Math.cos(a) * r, r * 0.3]; }), r * 0.3, 5);
  }
}
/** Une bouée de mer : le flotteur, la cage, le feu. */
export function buoy(b: Builder, x: number, y: number, z: number, s = 1, lean = 0.12, lamp = '#ffe3a0'): void {
  b.move(x, y, z, () => b.roll(lean, () => b.size(s, s, s, () => {
    b.use('#e0903c', { vary: 0.02, snow: 0.6 }).lathe([[0.03, 0], [0.085, 0.03], [0.09, 0.085], [0.06, 0.12], [0.045, 0.125]], 12);
    b.use(CREAM, { vary: 0, snow: 0.6 }).lathe([[0.089, 0.045], [0.0935, 0.05], [0.0935, 0.074], [0.089, 0.079]], 12);
    b.use(NAVY, { vary: 0.03, snow: 0.4 });
    for (let k = 0; k < 3; k++) b.tube([[Math.sin(k * 2.094) * 0.045, 0.12, Math.cos(k * 2.094) * 0.045], [Math.sin(k * 2.094) * 0.018, 0.23, Math.cos(k * 2.094) * 0.018]], 0.006, 3);
    b.lathe([[0.034, 0.172], [0.038, 0.178], [0.034, 0.184]], 8);
    b.use(lamp, { glow: 3, vary: 0, snow: 0 }).move(0, 0.245, 0, () => b.ball(0.022, 0.026, 0.022, { detail: 0 }));
  })));
}

// ----------------------------------------------------- la hutte

/** Le bouclier de proue du bronze : un éperon à trois dents, le long de +x. */
function ram(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).roll(-Math.PI / 2, () => b.lathe([[0.05, -0.1], [0.056, 0], [0.04, 0.06], [0.05, 0.075], [0.046, 0.1], [0.02, 0.17], [0, 0.18]], 8));
    b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 });
    for (const y of [-0.042, 0, 0.042]) b.move(0.1, y, 0, () => b.box(0.15, 0.014, 0.12 - Math.abs(y) * 0.6, { bevel: 0.004, middle: true, taper: 1 }));
  });
}
/** L'étambot en col de cygne, la tête vers -x. */
function swan(b: Builder, stern: Vec3, s = 1, root: Vec3 = [0.16, 0.2, 0]): void {
  const neck: readonly Vec3[] = [root, [0.05, 0.06, 0], [-0.02, 0.09, 0], [-0.04, 0.19, 0], [-0.005, 0.3, 0], [0.01, 0.39, 0], [-0.03, 0.45, 0], [-0.085, 0.44, 0], [-0.125, 0.41, 0]].map(([x, y, z]) => add(stern, [x, y, z], s));
  limb(b.use(PATINA, { vary: 0.02, snow: 0.6 }), neck, [0.04, 0.05, 0.052, 0.046, 0.038, 0.034, 0.042, 0.034, 0.014].map((r) => r * s), 8, [0, 0, 1]);
  b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).tube([neck[7], add(neck[8], [-0.035, -0.02, 0], s)], [0.026 * s, 0.003], 6);
  for (const q of [-1, 1]) b.use(CREAM, { vary: 0, snow: 0 }).move(neck[6][0] - 0.03 * s, neck[6][1] + 0.012 * s, neck[6][2] + q * 0.036 * s, () => b.ball(0.012 * s, 0.012 * s, 0.008 * s, { detail: 0 }));
}
/** L'œil peint des navires, face à +z. */
function eye(b: Builder, r: number): void {
  b.pitch(Math.PI / 2, () => {
    b.use(CREAM, { vary: 0, snow: 0.1 }).lathe([[r, -0.004], [r, 0.006], [0, 0.012]], 10);
    b.use(NAVY, { vary: 0, snow: 0 }).lathe([[r * 0.6, 0.009], [0, 0.016]], 9);
    b.use('#1f2f3a', { vary: 0, snow: 0 }).lathe([[r * 0.28, 0.0135], [0, 0.021]], 7);
  });
}
/** Un mur rond de chaux sur ses galets. */
export function limed(b: Builder, cx: number, cz: number, rx: number, rz: number, h: number, stones = 30): void {
  b.move(cx, 0, cz, () => {
    b.size(rx, 1, rz, () => {
      b.use('#b7b0a2', { vary: 0.02, snow: 0.5 }).lathe([[1.08, -0.3], [1.08, 0.055], [1.01, 0.085]], 22);
      b.use(LIME, { vary: 0.01, snow: 0.2 }).lathe([[1, 0.07], [0.985, h * 0.5], [1, h]], 22);
    });
    for (let k = 0; k < stones; k++) { const a = ((k + 0.5) / stones) * TAU; pebble(b, Math.sin(a) * rx * 1.08, 0.022 + (k % 2) * 0.028, Math.cos(a) * rz * 1.08, 0.037 + b.random() * 0.012); }
  });
}
/** Une portée de poissons pendus par la queue à une perche. */
export function strung(b: Builder, a: Vec3, c: Vec3, n: number, s = 1): void {
  for (let k = 0; k < n; k++) { const p = along(a, c, (k + 0.5) / n); b.move(p[0], p[1] - 0.075 * s, p[2], () => b.pitch(Math.PI / 2, () => fish(b, 0, 0, 0, 0, s, CATCH[k % 4]))); }
}

const hut2 = (() => {
  const [cx, cz] = [-0.03, -0.12];
  const h = hull({ long: 1.12, beam: 0.88, deep: 0.48, sheer: 0.13, at: [cx, 0.475, cz] });
  return {
    base: (b: Builder): void => beach(b, (a) => 0.63 + 0.025 * Math.cos(a * 2 + 2.6)),
    walls: (b: Builder): void => {
      limed(b, cx, cz, 0.415, 0.285, 0.52);
      // Les tins et les épontilles qui portent la coque.
      for (const s of [-1, 1]) for (const f of [0.16, 0.34, 0.66, 0.84]) { const p = h(f, s); if (s > 0 && Math.abs(f - 0.5) < 0.2) continue; spar(b, [p[0] * 1.02, -0.25, p[2] - s * 0.02], [p[0], p[1] + 0.02, p[2] - s * 0.03], 0.022); }
      b.move(cx, 0.055, cz + 0.285, () => roundDoor(b, 0.135, { frame: PATINA, sill: '#cdc5b6' }));
      for (const s of [-1, 1]) b.move(cx + s * 0.215, 0, 0.42, () => {
        b.use(salted(0.75), { vary: 0.02, snow: 0.3 }).lathe([[0.02, -0.2], [0.017, 0.375]], 7);
        b.use(PATINA, { vary: 0, snow: 0.2 }).lathe([[0.019, 0.25], [0.025, 0.255], [0.025, 0.29], [0.019, 0.295]], 7);
        b.use(BRONZE, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.395, 0, () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
      });
    },
    roof: (b: Builder): void => {
      for (const s of [1, -1]) {
        const side = flank(h, s);
        clinker(b, side, { rows: 6, cols: 12, paint: (k) => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.7 }) : b.use(salted((k % 2 ? 0.05 : 0.45) + b.random() * 0.5), { vary: 0.012, snow: 0.9 })) });
        frieze(b, part(side, 0.15, 0.85), 0.56, 0.82, 9, 0.03, 0.09);
        b.use(HEMP, { vary: 0.03, snow: 0.4 }).tube(seq(10).map((u) => over(side, lerp(0.14, 0.86, u), 0.83, 0.028)), 0.01, 4);
        b.use(salted(0.1), { vary: 0.03, snow: 0.6 }).tube(seq(10).map((f) => h(f, s)), 0.018, 5);
      }
      // La quille, l'éperon et ses yeux d'un côté, l'étambot en col de cygne de l'autre.
      const keel = seq(10).map((f) => add(h(f, 0), [0, 0.022, 0]));
      limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.9 }), keel, 0.03, 6, [0, 0, 1]);
      const [stern, bow] = [h(0, 0), h(1, 0)];
      b.move(bow[0] - 0.02, bow[1] + 0.05, bow[2], () => b.roll(-0.12, () => ram(b, 0.9)));
      for (const s of [1, -1]) onto(b, flank(h, s), s > 0 ? 0.83 : 0.17, 0.3, () => eye(b, 0.06), 0.014);
      swan(b, stern);
      pennon(b, add(h(0.5, 0), [0, 0.02, 0]), 0.3, 0.012, 0.26);
    },
    trade: (b: Builder): void => awning(b, 0.42, [0.465, 0.27], [0.375, 0.46]),
    decor: (b: Builder): void => {
      // Le filet qui sèche, sa jarre à saumure, une rame.
      const [p, q]: Vec3[] = [[0.28, 0, 0.42], [0.53, 0, 0.18]];
      for (const e of [p, q]) spar(b, [e[0], -0.2, e[2]], [e[0], 0.34, e[2]], 0.016);
      net(b, (u, v) => { const m = along(p, q, u); return [m[0] + (1 - v) * 0.03, 0.05 + v * 0.26 - Math.sin(u * Math.PI) * 0.05 * v, m[2] + (1 - v) * 0.03]; }, 6, 5, 5);
      jar(b, -0.33, 0.39, 1.05, '#c98a5c', 0.025);
      jar(b, -0.43, 0.32, 0.8, '#e0bd8d', 0.025);
      oar(b, [-0.5, 0.02, 0.24], [-0.47, 0.52, 0.02], 0.012, PATINA);
      coil(b, 0.33, 0.03, 0.48, 0.055);
      starfish(b, 0.03, 0.03, 0.53, 0.05);
    },
  };
})();

/** L'ogive d'une carène : la demi-largeur d'un toit à la hauteur `v`, et son pignon. */
const ogive = (d: number, v: number, p = 2): number => (d / 2) * (1 - clamp(v, 0, 1) ** p);
/** Un toit en carène : une coque retournée, le faîte le long de x, le bas relevé en larmier. */
export const carene = (len: number, d: number, low: number, high: number, kick = 0.05, dip = 0.03, p = 2): Spot[] =>
  [1, -1].map((s): Spot => (u, v) => { const q = u * 2 - 1; const w = Math.min(1, v); return [(s * q * len) / 2, lerp(low, high, v) + dip * q * q * v, s * (ogive(d, w, p) + kick * Math.max(0, 1 - w) ** 5)]; });
/** Les bardeaux que le sel a blanchis. */
export const SHAKES = ['#c3bdb0', '#d8d2c5', '#b3ac9f', '#e4dfd3'] as const;
export const WASHED = '#f4eddd';
/** Le mur-pignon sous une carène, en bardage. */
export const cheek = (b: Builder, d: number, low: number, high: number, rows: number, paint: (row: number) => void): void => siding(b, (y) => ogive(d, (y - low) / (high - low)), low, high - 0.005, rows, paint);

const hut3 = (() => {
  const [cx, cz, w, d] = [-0.03, -0.1, 0.56, 0.5];
  const [low, eave, peak] = [0.35, 0.5, 1.08];
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.3 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  const beam = salted(0.02);
  return {
    base: (b: Builder): void => beach(b, (a) => 0.62 + 0.03 * Math.sin(a * 2 + 2)),
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        // En bas les galets pris dans la chaux ; à l'étage le bardage blanchi, en encorbellement.
        b.use(LIME, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.03), [[0.025, -0.3], [0.025, 0.05], [0, 0.07], [0, low]], false);
        walls(b, w, d, (len, side) => {
          for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) {
            const [x, y] = [((k + 0.3 + (r % 2) * 0.4) / 6 - 0.5) * (len - 0.04), 0.05 + r * 0.075];
            if (side === 0 && r > 0 && (x < 0.03 || (r > 1 && x < 0.26))) continue;
            if (side && Math.abs(x - (side === 2 ? 0.1 : 0)) < 0.09 && r > 0) continue;
            if (b.random() > 0.72) continue;
            b.use(PEBBLES[Math.floor(b.random() * 6)], { vary: 0.05, snow: 0.4 }).move(x, y, 0.002, () => b.ball(0.04, 0.03, 0.017, { detail: 0 }));
          }
          if (side) b.move(side === 2 ? 0.1 : 0, 0.14, 0.008, () => sash(b, 0.09, 0.13, { frame: FOAM, bars: [1, 1], lit: side === 3 }));
        });
        const [w2, d2] = [w + 0.08, d + 0.08];
        b.use(WASHED, { vary: 0.01, snow: 0.2 });
        loft(b, oblong(w2, d2, 0.012), [[-0.045, low - 0.012], [0, low], [0, eave + 0.02]], false);
        walls(b, w2, d2, (len, side) => {
          b.use(beam, { vary: 0.05, snow: 0.3 });
          for (let k = 0; k < 6; k++) b.move(((k + 0.5) / 6 - 0.5) * len, low - 0.05, -0.04, () => plate(b, box(0.03, 0.05), 0.055));
          if (side % 2) return siding(b, () => len / 2, low, eave + 0.02, 3, board(b));
          siding(b, () => len / 2, low, eave, 3, board(b));
          cheek(b, len, eave, peak - 0.02, 8, board(b));
          b.use(beam, { vary: 0.05, snow: 0.3 });
          plate(b, box(len, 0.03, 0, eave - 0.015), 0.018);
          if (side) return;
          for (const x of [-0.08, 0.08]) b.move(x, eave + 0.05, 0.01, () => sash(b, 0.1, 0.14, { frame: FOAM, lit: x > 0, bars: [1, 1] }));
          b.move(0, eave + 0.3, 0.01, () => porthole(b, 0.042, true, beam));
        });
      });
      // La cheminée de galets, trapue contre le vent.
      b.move(cx + 0.335, 0, cz - 0.1, () => {
        b.use(LIME, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(0.14, 0.17, 0.03), [[0.03, -0.3], [0.03, 0.4], [0, 0.5], [0, 1.08]], false);
        for (let k = 0; k < 26; k++) { const a = k * 2.4; const y = 0.56 + (k / 26) * 0.5; b.turn(a, () => b.use(PEBBLES[k % 6], { vary: 0.05, snow: 0.4 }).move(0, y, 0.075, () => b.ball(0.034, 0.027, 0.018, { detail: 0 }))); }
        b.use(ASHLAR[2], { vary: 0.03, snow: 0.8 });
        loft(b, oblong(0.14, 0.17, 0.03), [[0, 1.07], [0.02, 1.085], [0.02, 1.115], [-0.01, 1.12]]);
        b.use('#c98a5c', { vary: 0.05, snow: 0.5 }).move(0, 1.115, 0, () => b.lathe([[0.036, 0], [0.028, 0.07], [0.036, 0.075], [0.02, 0.075], [0.018, 0.03]], 8));
      });
      b.move(cx - 0.12, 0.05, cz + d / 2 + 0.012, () => roundDoor(b, 0.125, { frame: beam, sill: '#cfc7b6', metal: '#4a4542' }));
      b.move(cx + 0.155, 0.15, cz + d / 2 + 0.008, () => sash(b, 0.17, 0.12, { frame: FOAM, lit: true, bars: [2, 1] }));
    },
    roof: (b: Builder): void => {
      b.move(cx, 0, cz, () => b.turn(Math.PI / 2, () => {
        const roof = carene(0.78, 0.6, eave - 0.03, peak);
        for (const s of roof) tiles(b, s, { rows: 8, wide: 0.066, tip: 0.08, under: '#8f8371', paint: glazed(b, SHAKES, 5) });
        // Le faîte relevé comme une étrave, une planche de rive de chaque côté.
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.2, -1.04, -0.6, 0, 0.6, 1.04, 1.2].map((q): Vec3 => [q * 0.39, peak + 0.012 + 0.03 * q * q + (Math.abs(q) > 1.1 ? 0.05 : 0), 0]), [0.012, 0.024, 0.028, 0.028, 0.028, 0.024, 0.012], 6, [0, 0, 1]);
        for (const s of roof) for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.018, 4, [1, 0, 0]);
      }));
    },
    trade: (b: Builder): void => {
      // L'étal de l'écaillère, sous l'auvent rayé, et la poulie du pignon.
      b.use(salted(0.6), { vary: 0.05, snow: 0.3 }).move(cx + 0.155, 0.115, cz + d / 2 + 0.05, () => b.box(0.23, 0.022, 0.1, { bevel: 0 }));
      for (let k = 0; k < 4; k++) fish(b, cx + 0.085 + k * 0.047, 0.15, cz + d / 2 + 0.055, 0.3, 0.75, CATCH[k]);
      for (const s of [-1, 1]) spar(b, [cx + 0.16 + s * 0.13, -0.2, 0.36], [cx + 0.16 + s * 0.125, 0.325, 0.35], 0.012, 0.4, 5);
      b.move(cx + 0.16, 0, 0, () => awning(b, 0.26, [0.4, 0.17], [0.315, 0.375], 5, 1.08, 0.012));
      const top: Vec3 = [cx, eave + 0.46, cz + d / 2 + 0.03];
      bar(b.use(beam, { vary: 0.03, snow: 0.6 }), add(top, [0, 0, -0.08]), add(top, [0, 0.015, 0.2]), 0.03, 0.034, [1, 0, 0]);
      b.use('#4a4542', { snow: 0.2 }).move(top[0], top[1] - 0.03, top[2] + 0.17, () => b.roll(Math.PI / 2, () => b.move(0, -0.01, 0, () => b.lathe([[0.012, 0], [0.028, 0.002], [0.022, 0.01], [0.028, 0.018], [0.012, 0.02]], 9))));
      rope(b, [add(top, [0, -0.04, 0.17]), add(top, [0, -0.24, 0.17])], 0.006);
      b.move(top[0], top[1] - 0.33, top[2] + 0.17, () => {
        b.use('#c69753', { vary: 0.04, snow: 0.3 }).lathe([[0.034, 0], [0.052, 0.03], [0.05, 0.05], [0, 0.04]], 9, { smooth: false });
        for (const s of [-1, 1]) rope(b, [[s * 0.045, 0.045, 0], [0, 0.1, 0]], 0.005);
        for (let k = 0; k < 3; k++) fish(b, (k - 1) * 0.022, 0.052, 0, k * 0.5 - 0.4, 0.62, CATCH[k]);
      });
    },
    decor: (b: Builder): void => {
      // À gauche, une barque tirée au sec, debout contre le mur ; à droite le séchoir à morues.
      b.move(-0.485, 0.02, 0.04, () => b.turn(0.1, () => { boat(b, { long: 0.56, beam: 0.21, deep: 0.1, rows: 3, cols: 6 }); oar(b, [0.02, 0.1, -0.2], [-0.02, 0.12, 0.12], 0.009); }));
      const [p, q]: Vec3[] = [[0.42, 0, 0.36], [0.5, 0, 0.06]];
      for (const e of [p, q]) spar(b, [e[0], -0.2, e[2]], [e[0], 0.36, e[2]], 0.016);
      spar(b, [p[0] - 0.01, 0.33, p[2] + 0.05], [q[0] + 0.01, 0.33, q[2] - 0.05], 0.012, 0.7, 5);
      strung(b, [p[0], 0.325, p[2]], [q[0], 0.325, q[2]], 6, 1);
      coil(b, -0.33, 0.028, 0.36, 0.055);
      starfish(b, 0.02, 0.032, 0.5, 0.045);
    },
  };
})();

const PAINT = '#fbf5e8';
const hut4 = (() => {
  const [cx, cz, w, d] = [-0.03, -0.15, 0.62, 0.44];
  const [floor, eave, top] = [0.1, 0.54, 0.85];
  const front = cz + d / 2;
  const white = (b: Builder) => (k: number): void => void b.use(k % 2 ? PAINT : mix(PAINT, '#d9e4df', 0.35), { vary: 0.012, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.625 + 0.02 * Math.sin(a * 2 + 2));
      // Un quai de brique et de pierre sous la maison, le ponton de bois devant.
      b.move(cx, 0, cz - 0.01, () => {
        b.use(BRICK, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w + 0.1, d + 0.08, 0.02), [[0.01, -0.3], [0, 0.06]], false);
        walls(b, w + 0.1, d + 0.08, (len) => bricks(b, len - 0.02, -0.04, 0.1, KILN, 0.45, 0.06, 0.03));
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w + 0.1, d + 0.08, 0.02), [[0, 0.058], [0.014, 0.064], [0.014, floor - 0.006], [0, floor]]);
      });
      deck(b, cx, 0.74, 0.1, 0.4, floor, 7);
      piles(b, [[cx - 0.34, 0.37], [cx - 0.115, 0.38], [cx + 0.115, 0.38], [cx + 0.34, 0.37]], floor + 0.05, 0.024);
      for (const k of [0, 1]) b.use(salted(0.6 - k * 0.2), { vary: 0.03, snow: 0.7 }).move(cx - 0.13, -0.1, 0.425 + k * 0.045, () => b.box(0.24, 0.166 - k * 0.034, 0.045, { bevel: 0 }));
    },
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        b.use(PAINT, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.01), [[0, floor - 0.01], [0, eave + 0.02]], false);
        walls(b, w, d, (len, side) => {
          siding(b, () => len / 2 - 0.004, floor, eave, 9, white(b), 0.009);
          b.use(FOAM, { vary: 0.02, snow: 0.2 });
          for (const s of [-1, 1]) plate(b, box(0.03, eave - floor, s * (len / 2 - 0.01), floor), 0.013);
          for (const x of side % 2 ? [-0.1, 0.1] : side === 2 ? [-0.18, 0.18] : [0.16]) b.move(x, floor + 0.1, 0.008, () => {
            sash(b, side ? 0.085 : 0.15, 0.17, { frame: FOAM, bars: [side ? 1 : 2, 1], lit: side === 3 || (!side && true), edge: 0.016 });
          });
        });
        // La corniche et sa dentelle de bois.
        b.use(PAINT, { vary: 0, snow: 0.4 });
        loft(b, oblong(w, d, 0.01), [[0, eave - 0.03], [0.03, eave - 0.012], [0.03, eave + 0.012], [0, eave + 0.02]], false);
        walls(b, w + 0.13, d + 0.13, (len) => { b.use(PAINT, { vary: 0.01, snow: 0.3 }); const n = Math.round(len / 0.055); for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * len; const line: Flat[] = [[x - 0.024, eave - 0.005], [x - 0.012, eave - 0.042], [x + 0.012, eave - 0.042], [x + 0.024, eave - 0.005]]; b.face(line.map(([p, q]): Vec3 => [p, q, 0])).face([...line].reverse().map(([p, q]): Vec3 => [p, q, -0.004])); } });
      });
      b.move(cx - 0.13, floor, front + 0.006, () => roundDoor(b, 0.12, { frame: FOAM, sill: DRESSED, metal: '#d9a441', step: 0.1 }));
    },
    roof: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        const [t, td] = [0.32, 0.17];
        const roof = pans(w + 0.13, t, eave - 0.005, top, 0.035, d + 0.13, td);
        for (const s of roof) {
          tiles(b, s, { rows: 6, wide: 0.06, tip: 0.08, thick: 0.012, under: '#7d8c92', paint: glazed(b, ['#a9bcc2', '#b9cacd', '#9db0b8'], 4) });
          b.use(PAINT, { vary: 0.01, snow: 0.7 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.012)), 0.012, 4);
        }
        // Le belvédère d'où l'on guette les bateaux : balustrade, lanterne allumée.
        b.use(salted(0.7), { vary: 0.02, snow: 0.9 });
        loft(b, oblong(t, td, 0.01), [[0, top - 0.02], [0.03, top - 0.01], [0.03, top + 0.012], [0, top + 0.014]]);
        const path = skirt(oblong(t + 0.05, td + 0.05, 0.02), 0, 1);
        railing(b, path, 0, 1, 16, top + 0.012, 0.085, { paint: () => void b.use(PAINT, { vary: 0, snow: 0.5 }), rails: 2, r: 0.006, inset: 0, fine: 1 });
        b.move(0, top + 0.012, 0, () => {
          b.use(PAINT, { vary: 0.01, snow: 0.4 }).lathe([[0.062, 0], [0.062, 0.045], [0.07, 0.05], [0.07, 0.06]], 8, { smooth: false });
          b.use('#ffd083', { glow: 2, vary: 0, snow: 0 }).lathe([[0.052, 0.058], [0.052, 0.14]], 8, { smooth: false });
          b.use(PAINT, { vary: 0, snow: 0.3 });
          for (let k = 0; k < 8; k++) b.turn(((k + 0.5) / 8) * TAU, () => b.tube([[0, 0.055, 0.057], [0, 0.145, 0.057]], 0.006, 3));
          b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.8 }).lathe([[0.045, 0.134], [0.085, 0.138], [0.075, 0.158], [0.03, 0.2], [0, 0.215]], 10);
          b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.008, 0.205], [0.008, 0.27]], 5);
          // La girouette : un petit bateau.
          b.move(0, 0.285, 0, () => b.turn(0.5, () => { b.slab([[-0.05, 0.012], [-0.035, -0.012], [0.03, -0.012], [0.055, 0.016]], 0.01); b.slab([[-0.025, 0.016], [0.03, 0.02], [0, 0.085]], 0.006); }));
        });
        // La souche de brique.
        b.move(-(w / 2) + 0.07, 0, -0.06, () => {
          b.use(BRICK, { vary: 0.02, snow: 0.3 });
          loft(b, oblong(0.11, 0.13, 0.008), [[0, eave], [0, 0.98], [0.014, 0.995], [0.014, 1.02]], false);
          walls(b, 0.11, 0.13, (len) => bricks(b, len, 0.62, 0.34, KILN, 0.35, 0.05, 0.03));
          b.use(DRESSED, { vary: 0.02, snow: 0.8 });
          loft(b, oblong(0.11, 0.13, 0.008), [[0.02, 1.018], [0.02, 1.036], [-0.01, 1.04]]);
          b.use('#c98a5c', { vary: 0.04, snow: 0.4 }).move(0, 1.035, 0, () => b.lathe([[0.034, 0], [0.026, 0.07], [0.034, 0.078], [0.02, 0.078]], 8));
        });
      });
    },
    trade: (b: Builder): void => {
      b.move(cx - 0.13, 0, 0, () => {
        for (const s of [-1, 1]) b.use(PAINT, { vary: 0, snow: 0.3 }).tube([[s * 0.17, floor, 0.31], [s * 0.17, 0.405, 0.3]], 0.011, 5);
        awning(b, 0.34, [0.485, front + 0.03], [0.405, 0.32], 5, 1.06, 0.008);
      });
      b.move(cx + 0.33, floor + 0.2, front - 0.13, () => b.turn(Math.PI / 2, () => b.move(-0.005, 0, -0.012, () => lifebuoy(b, 0.05))));
      // La cabine de bain, rayée comme toutes ses sœurs.
      b.move(0.45, 0, 0.17, () => b.turn(-0.5, () => {
        piles(b, [[-0.07, -0.06], [0.07, -0.06], [-0.07, 0.06], [0.07, 0.06]], 0.06, 0.014);
        const [cw, cd, ch] = [0.18, 0.17, 0.3];
        b.use(CREAM, { vary: 0, snow: 0.3 });
        loft(b, oblong(cw, cd, 0.004), [[0, 0.05], [0, ch]], false);
        walls(b, cw, cd, (len, side) => {
          for (let k = 0; k < 5; k++) { if (k % 2) cream(b, 0); else team(b, 0); const x = (k / 5 - 0.4) * len; b.move(0, 0, 0.003, () => b.face([[x - len / 10, 0.05, 0], [x + len / 10, 0.05, 0], [x + len / 10, ch + (side % 2 ? 0 : 0.085 * (1 - Math.abs(x + len / 10) / (len / 2))), 0], ...(k === 2 && side % 2 === 0 ? [[0, ch + 0.085, 0] as Vec3] : []), [x - len / 10, ch + (side % 2 ? 0 : 0.085 * (1 - Math.abs(x - len / 10) / (len / 2))), 0]])); }
        });
        b.move(0, 0.055, cd / 2 + 0.004, () => { b.use(PAINT, { vary: 0, snow: 0.2 }); plate(b, box(0.1, 0.21), 0.006); b.use(FOAM, { vary: 0, snow: 0.1 }).move(0, 0, 0.006, () => plate(b, box(0.082, 0.195), 0.004)); b.move(0, 0.14, 0.01, () => porthole(b, 0.016, false, PAINT, GLASS, 8)); });
        b.turn(Math.PI / 2, () => { for (const s of [1, -1]) { const roof = pan([-0.115 * s, ch - 0.012, 0.115 * s], [0.115 * s, ch - 0.012, 0.115 * s], [0.115 * s, ch + 0.1, 0], [-0.115 * s, ch + 0.1, 0]); shell(b, roof, 1, 1, 0.014, () => b.use('#b9cacd', { vary: 0.02, snow: 1 }), () => b.use(PAINT, { vary: 0, snow: 0 })); } });
        b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(0, ch + 0.115, cd / 2 + 0.02, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
      }));
    },
    decor: (b: Builder): void => {
      buoy(b, 0.17, 0.015, 0.5, 0.85, -0.22);
      gull(b, [cx - 0.34, floor + 0.055, 0.37], 0.7, 0.9);
      coil(b, cx + 0.24, floor + 0.002, 0.33, 0.045, 2);
      oar(b, [-0.43, 0.02, 0.2], [-0.375, 0.5, 0.0], 0.01, FOAM);
      oar(b, [-0.46, 0.02, 0.15], [-0.38, 0.47, -0.08], 0.01, FOAM);
      starfish(b, -0.38, 0.03, 0.42, 0.045);
    },
  };
})();

/** Une cheminée de paquebot, couchée par le vent, son anneau à la couleur du joueur. */
export function funnel(b: Builder, r: number, h: number, lean = -0.16, flat = 1.35): void {
  b.pitch(lean, () => b.size(1, 1, flat, () => {
    b.use(SHELLAC, { vary: 0.01, snow: 0.4 }).lathe([[r * 1.08, -0.05], [r, h * 0.42]], 16);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[r * 1.015, h * 0.42], [r * 1.005, h * 0.78]], 16);
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[r * 1.03, h * 0.55], [r * 1.03, h * 0.63]], 16);
    b.use(NAVY, { vary: 0.02, snow: 0.6 }).lathe([[r, h * 0.78], [r, h * 0.97], [r * 1.06, h * 0.975], [r * 1.06, h], [r * 0.86, h], [r * 0.82, h * 0.86]], 16);
    b.use('#22262a', { vary: 0, snow: 0 }).lathe([[r * 0.84, h * 0.88], [0, h * 0.88]], 12);
  }));
}
/** Un palmier, le seul arbre que le sel laisse droit. */
function palm(b: Builder, x: number, z: number, h: number, lean = 0.08, s = 1): void {
  const at = (f: number): Vec3 => [x + lean * f * f, h * f, z + lean * 0.3 * Math.sin(f * 3)];
  for (let k = 0; k < 6; k++) b.use(k % 2 ? '#b99a70' : '#a58560', { vary: 0.05, snow: 0.3 }).tube([at(k / 6), at((k + 1.1) / 6)], [0.024 * s, 0.018 * s], 6);
  const top = at(1);
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    const [dx, dz, l] = [Math.cos(a), Math.sin(a), (0.2 + (k % 3) * 0.02) * s];
    b.use(k % 2 ? '#6fa757' : '#8fc168', { vary: 0.07, snow: 0.8, sway: 0.03 });
    const m: Vec3 = [top[0] + dx * l * 0.55, top[1] + (0.06 + (k % 3) * 0.02) * s, top[2] + dz * l * 0.55];
    const e: Vec3 = [top[0] + dx * l, top[1] - (0.05 - (k % 3) * 0.02) * s, top[2] + dz * l];
    const [px, pz] = [-dz * 0.034 * s, dx * 0.034 * s];
    const [p, q]: Vec3[] = [[m[0] + px, m[1] - 0.018, m[2] + pz], [m[0] - px, m[1] - 0.018, m[2] - pz]];
    for (const tri of [[top, p, m], [m, p, e], [top, m, q], [m, e, q]] as Vec3[][]) b.face(tri).face([...tri].reverse(), 0.8);
  }
  for (const a of [0.4, 2.5, 4.4]) b.use('#c98a4a', { vary: 0.05, snow: 0.3 }).move(top[0] + Math.cos(a) * 0.022, top[1] - 0.018, top[2] + Math.sin(a) * 0.022, () => b.ball(0.018 * s, 0.018 * s, 0.018 * s, { detail: 0 }));
}
/** Un parasol, `n` lés. */
export function parasol(b: Builder, r: number, h: number, paint: (k: number) => void, n = 10): void {
  b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0, -0.05, 0], [0, h, 0]], 0.007, 4);
  const rim = (k: number, f: number, y: number): Vec3 => [Math.sin((k * TAU) / n) * r * f, y, Math.cos((k * TAU) / n) * r * f];
  for (let k = 0; k < n; k++) {
    paint(k);
    b.face([rim(k, 1, h - r * 0.5), rim(k + 1, 1, h - r * 0.5), rim(k + 1, 0.55, h - r * 0.14), rim(k, 0.55, h - r * 0.14)]).face([rim(k, 0.55, h - r * 0.14), rim(k + 1, 0.55, h - r * 0.14), [0, h, 0]]);
    b.face([rim(k + 1, 1, h - r * 0.55), rim(k, 1, h - r * 0.55), [0, h - 0.012, 0]], 0.75);
    b.face([rim(k + 0.5, 1.02, h - r * 0.74), rim(k + 1, 1, h - r * 0.5), rim(k, 1, h - r * 0.5)]).face([rim(k, 1, h - r * 0.5), rim(k + 1, 1, h - r * 0.5), rim(k + 0.5, 1.02, h - r * 0.74)]);
  }
}

const hut5 = (() => {
  const [cx, cz, floor] = [-0.05, -0.15, 0.06];
  const low = oblong(0.9, 0.47, 0.232, 7);
  const high = oblong(0.5, 0.33, 0.162, 6);
  const [y1, y2, y3] = [0.37, 0.41, 0.66];
  const bright = (b: Builder): void => void b.use(PAINT, { vary: 0.006, snow: 0.3 });
  const rail = (b: Builder) => (): void => void b.use('#ffffff', { vary: 0, snow: 0.3 });
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.635 + 0.015 * Math.sin(a * 2 + 2), { slab: '#f2ead9', lawn: 0.74, tufts: 7, bits: 8 });
      b.use('#dfe8e4', { vary: 0.01, snow: 0.6 }).move(cx, 0, cz, () => loft(b, low, [[0.045, -0.25], [0.045, floor - 0.01], [0.035, floor]]));
    },
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        bright(b);
        loft(b, low, [[0, floor - 0.01], [0, y1]], false);
        const wall = skirt(low, 0, 1);
        const line = (y0: number, y: number, lift: number): Spot => skirt(low.map(([x, z]): Flat => [x * (1 + lift), z * (1 + lift * 1.6)]), y0, y);
        // La ligne de flottaison, puis deux filets fins : tout file à l'horizontale.
        const stripe = (y0: number, y: number, paint: () => void): void => { const s = line(y0, y, 0.006); for (let k = 0; k < 34; k++) { paint(); b.face([s(k / 34, 0), s((k + 1) / 34, 0), s((k + 1) / 34, 1), s(k / 34, 1)]); } };
        stripe(floor, floor + 0.045, () => b.use(NAVY, { vary: 0, snow: 0.1 }));
        stripe(y1 - 0.05, y1 - 0.024, () => team(b, 0));
        // Hublots à bâbord, une grande baie courbe à tribord.
        for (const u of [0.585, 0.66, 0.735, 0.81, 0.885]) onto(b, wall, u, 0, () => b.move(0, 0.215, 0, () => porthole(b, 0.042, u === 0.66 || u === 0.885)), 0.003);
        for (const u of [0.42, 0.52]) onto(b, wall, u, 0, () => b.move(0, 0.215, 0, () => porthole(b, 0.042, u > 0.5)), 0.003);
        const pane = line(0.135, 0.3, 0.012);
        for (let k = 0; k < 9; k++) {
          const [p, q] = [lerp(0.105, 0.36, k / 9), lerp(0.105, 0.36, (k + 1) / 9)];
          b.use(k === 3 || k === 4 ? LAMP : SEA, { glow: k === 3 || k === 4 ? 2 : 1, vary: 0.02, snow: 0 }).face([pane(p, 0), pane(q, 0), pane(q, 1), pane(p, 1)]);
          b.use('#ffffff', { vary: 0, snow: 0.1 }).tube([over(pane, p, 0, 0.002), over(pane, p, 1, 0.002)], 0.006, 3);
        }
        for (const v of [0, 0.5, 1]) b.use('#ffffff', { vary: 0, snow: 0.2 }).tube(seq(9).map((f) => over(pane, lerp(0.105, 0.36, f), v, 0.003)), v === 0.5 ? 0.005 : 0.009, 3);
        // Le pont, son bastingage, la passerelle au-dessus.
        b.use('#ffffff', { vary: 0, snow: 0.6 });
        loft(b, low, [[0, y1 - 0.012], [0.045, y1], [0.045, y2 - 0.012], [0.035, y2]], false);
        b.use('#d9b98a', { vary: 0.02, snow: 0.9 }).face(low.map(([x, z]): Vec3 => [x * 1.07, y2, z * 1.13]));
        railing(b, wall, 0, 1, 26, y2, 0.085, { paint: rail(b), rails: 3, r: 0.0055, inset: 0.024, fine: 1 });
        b.move(-0.05, 0, -0.01, () => {
          bright(b);
          loft(b, high, [[0, y2 - 0.01], [0, y3]], false);
          const upper = skirt(high.map(([x, z]): Flat => [x * 1.015, z * 1.022]), y2 + 0.09, y3 - 0.035);
          for (let k = 0; k < 24; k++) { const lit = k % 7 === 2; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.02, snow: 0 }).face([upper(k / 24, 0), upper((k + 0.86) / 24, 0), upper((k + 0.86) / 24, 1), upper(k / 24, 1)]); }
          b.use('#ffffff', { vary: 0, snow: 0.7 });
          loft(b, high, [[0, y3 - 0.02], [0.05, y3 - 0.006], [0.05, y3 + 0.014], [0.03, y3 + 0.024]]);
        });
      });
      b.move(cx + 0.02, floor, cz + 0.239, () => roundDoor(b, 0.115, { frame: '#ffffff', sill: '#f2ead9', step: 0.13, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.106, 0.14), 0.008);
        b.move(0, 0.115, 0.009, () => porthole(b, 0.036, true));
      } }));
    },
    roof: (b: Builder): void => {
      b.move(cx - 0.05, y3 + 0.02, cz - 0.02, () => {
        b.move(-0.07, 0, -0.02, () => funnel(b, 0.082, 0.36));
        // La timonerie ouverte, le mât, le radar et les pavillons.
        b.move(0.13, 0, 0, () => {
          b.use('#ffffff', { vary: 0, snow: 0.4 }).tube([[0, -0.02, 0], [0, 0.5, -0.03]], [0.011, 0.007], 5);
          b.tube([[-0.09, 0.33, -0.02], [0.09, 0.33, -0.02]], 0.006, 4);
          b.move(0, 0.38, 0.0, () => b.pitch(0.2, () => b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).box(0.13, 0.022, 0.018, { bevel: 0.004, middle: true })));
          b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0, 0.51, -0.03, () => b.ball(0.015, 0.015, 0.015, { detail: 0 }));
          const [p, q]: Vec3[] = [[0, 0.47, -0.03], [0.2, 0.02, 0.12]];
          rope(b, [p, q], 0.004, '#d9d2c2');
          for (let k = 0; k < 5; k++) { const m = along(p, q, 0.14 + k * 0.17); if (k % 2) b.use(MUSTARD, { vary: 0, sway: 0.02, snow: 0.3 }); else team(b, 0.02); const tri: Vec3[] = [m, add(m, [0.028, -0.05, 0.015]), add(m, [0.045, -0.015, 0.02])]; b.face(tri).face([...tri].reverse()); }
        });
      });
    },
    trade: (b: Builder): void => {
      awning(b, 0.3, [0.36, cz + 0.27], [0.315, cz + 0.45], 5, 1.06, 0.004);
      for (const s of [-1, 1]) b.use('#ffffff', { vary: 0, snow: 0.3 }).tube([[cx + 0.02 + s * 0.15, 0.02, 0.29], [cx + 0.02 + s * 0.15, 0.32, 0.29]], 0.0075, 5);
      // Le canot, pendu à ses bossoirs sur le flanc.
      b.move(cx - 0.345, y2 + 0.005, cz + 0.15, () => b.turn(-0.95, () => b.move(-0.01, 0.075, 0.02, () => {
        boat(b, { long: 0.32, beam: 0.12, deep: 0.055, sheer: 0.022, rows: 2, cols: 6, trim: TEAK, seats: [0.5], paint: (k) => void (k ? team(b, 0) : b.use('#ffffff', { vary: 0, snow: 0.5 })) });
        for (const z of [-0.1, 0.1]) b.use('#ffffff', { vary: 0, snow: 0.3 }).tube([[0, -0.08, z], [-0.085, 0.0, z], [-0.075, 0.1, z], [-0.01, 0.125, z], [0, 0.05, z]], 0.007, 4);
      })));
    },
    decor: (b: Builder): void => {
      // Le bassin rond, ses transats, un parasol, un palmier.
      b.move(-0.27, 0, 0.32, () => {
        b.use('#ffffff', { vary: 0, snow: 0.8 }).lathe([[0.135, -0.05], [0.135, 0.046], [0.128, 0.054], [0.11, 0.054], [0.108, 0.044]], 18);
        b.use('#4fb9c9', { glow: 1, vary: 0, snow: 0 }).lathe([[0.11, 0.046], [0, 0.047]], 14);
        for (const x of [-0.02, 0.02]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[x, 0.03, -0.09], [x, 0.1, -0.1], [x, 0.1, -0.13], [x, 0.03, -0.14]], 0.005, 4);
      });
      b.move(-0.47, 0.02, 0.2, () => b.roll(0.08, () => parasol(b, 0.105, 0.31, (k) => void b.use(k % 2 ? SHELLAC : MUSTARD, { vary: 0, snow: 0.8, sway: 0.004 }))));
      for (const [x, z, a] of [[-0.09, 0.45, -0.35], [0.02, 0.45, -0.1]]) b.move(x, 0.036, z, () => b.turn(a, () => {
        const seat: Spot = (u, v) => [(u - 0.5) * 0.07, 0.03 + 0.085 * Math.max(0, v) ** 2.4, 0.075 - v * 0.15];
        shell(b, seat, 2, 4, 0.006, (i) => (i ? cream(b, 0) : team(b, 0)), () => b.use(SHELLAC, { vary: 0, snow: 0 }));
        b.use(TEAK, { vary: 0.04, snow: 0.3 });
        for (const s of [-1, 1]) bar(b, [s * 0.04, 0, 0.045], [s * 0.04, 0.125, -0.085], 0.008, 0.01, [1, 0, 0]);
      }));
      palm(b, 0.36, 0.28, 0.52, 0.05, 0.85);
      pebble(b, 0.36, 0.03, 0.33, 0.03);
      pebble(b, 0.43, 0.03, 0.34, 0.025);
      starfish(b, 0.24, 0.038, 0.44, 0.045);
    },
  };
})();

// Les étoiles : nacre, corail, perles, voiles qui boivent le soleil.

export const NACRE = '#fbf3ee';
export const BLUSHED = '#f3cdbf';
const LILAC = '#d8c9e6';
export const CORAL = '#f2a893';
export const PEARLY = ['#fbf3ee', '#f8e3da', '#efe3f2', '#e3eef0'] as const;
const nacre = (b: Builder, color: string = NACRE): void => void b.use(color, { vary: 0.012, snow: 0.8 });
/** Une branche de corail, qui se divise ; `n` : le nombre de fourches. */
export function coral(b: Builder, foot: Vec3, dir: Vec3, l: number, r: number, n: number, color: string = CORAL): void {
  const mid = add(foot, unit(dir), l);
  b.use(mix(color, '#ffffff', 0.22 * (3 - n) * 0.6), { vary: 0.03, snow: 0.6 });
  branch(b, [foot, add(along(foot, mid, 0.5), [(b.random() - 0.5) * l * 0.2, 0, (b.random() - 0.5) * l * 0.2]), mid], [r, r * 0.8, r * 0.72], 5);
  if (n === 0) return void b.use('#fff3ea', { vary: 0, snow: 0.7 }).move(...mid, () => b.ball(r * 0.85, r * 0.85, r * 0.85, { detail: 0 }));
  const spin = b.random() * TAU;
  for (const q of [0, 1]) coral(b, mid, add(unit(dir), [Math.sin(spin + q * Math.PI) * 0.75, 0.25, Math.cos(spin + q * Math.PI) * 0.75]), l * 0.72, r * 0.72, n - 1, color);
}
/** Une perle qui éclaire la nuit. */
export const pearl = (b: Builder, x: number, y: number, z: number, r: number, lit = true): void => void b.use(lit ? '#fff0d8' : NACRE, { glow: lit ? 3 : 1, vary: 0, snow: lit ? 0 : 0.5 }).move(x, y, z, () => b.ball(r, r, r, { detail: 1 }));
/** Une voile solaire entre trois points : `foot` et `out` tiennent le bas, `head` la pointe. Des panneaux bleus, un lé à la couleur du joueur. */
export function sunsail(b: Builder, foot: Vec3, out: Vec3, head: Vec3, belly: Vec3, n = 5, stripe = 1): void {
  const skin: Spot = (u, v) => { const w = clamp(v, 0, 1); const p = along(along(foot, out, u), head, w * 0.985); return add(p, belly, Math.sin(clamp(u, 0, 1) * Math.PI) * Math.sin(w * Math.PI * 0.85 + 0.25)); };
  shell(b, skin, 4, n, 0.008, (_, j) => (j === stripe ? team(b, 0) : b.use(j % 2 ? '#4d8fa3' : '#5a9fb0', { glow: 1, vary: 0.03, snow: 0.3 })), (_, j) => (j === stripe ? team(b, 0) : nacre(b, LILAC)), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }));
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube(seq(6).map((v) => skin(1, v)), 0.006, 3);
}

/** Un coquillage enroulé : le tour de spire suit une hélice qui se resserre. `u` court de la bouche (0) à la pointe (1), `v` fait le tour du tube. */
export const whorl = (o: { turns: number; r: number; tube: number; high: number; start?: number; p?: number }): Spot => {
  const { turns, r, tube, high, start = Math.PI / 2, p = 1.25 } = o;
  return (u, v) => {
    const w = clamp(u, 0, 1);
    const k = (1 - w) ** p;
    const a = start + w * turns * TAU;
    const t = tube * (k * 0.985 + 0.015);
    const q = v * TAU;
    const out = r * k + Math.cos(q) * t;
    return [Math.sin(a) * out, tube * 0.93 + (high - tube * 0.93) * (1 - k) ** 1.08 + Math.sin(q) * t * 0.98, Math.cos(a) * out];
  };
};
/** Une valve de Saint-Jacques à plat, grande comme une place : la charnière derrière, les côtes en éventail jusqu'au bord. */
export function fan(b: Builder, r: number, y: number, ribs: number, squash = 0.92, tones: readonly [string, string] = [NACRE, BLUSHED]): void {
  const hinge: Vec3 = [0, y + 0.004, -r * squash];
  const rim = (k: number, f: number): Vec3 => {
    const a = lerp(-2.72, 2.72, k / (ribs * 2));
    const q = r * (k % 2 ? 1.03 : 0.985);
    const p: Vec3 = [Math.sin(a) * q, 0, Math.cos(a) * q * squash];
    return [lerp(hinge[0], p[0], f), y + (k % 2 ? 0.012 : -0.004) * f, lerp(hinge[2], p[2], f)];
  };
  for (let k = 0; k < ribs * 2; k++) {
    const tone = mix(tones[0], tones[1], (k >> 1) % 2 ? 0.5 : 0.08);
    b.use(tone, { vary: 0.012, snow: 0.8 }).face([hinge, rim(k, 0.55), rim(k + 1, 0.55)]);
    b.use(mix(tone, tones[1], 0.35), { vary: 0.012, snow: 0.8 }).face([rim(k, 0.55), rim(k, 1), rim(k + 1, 1), rim(k + 1, 0.55)]);
    const drop = (q: number): Vec3 => { const p = rim(q, 1); return [p[0] * 0.93, y - 0.045, p[2] * 0.93]; };
    b.use(tones[1], { vary: 0.02, snow: 0.4 }).face([drop(k), drop(k + 1), rim(k + 1, 1), rim(k, 1)], 0.9);
  }
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(Array.from({ length: ribs * 2 + 1 }, (_, k) => rim(k, 1)), 0.007, 4);
  b.use(tones[0], { vary: 0.01, snow: 0.6 }).move(0, y - 0.05, -r * squash, () => b.box(r * 0.62, 0.062, 0.075, { bevel: 0.014 }));
}
const hut6 = (() => {
  const [cx, cz, lift] = [-0.17, -0.13, 0.09];
  const spire = whorl({ turns: 4, r: 0.175, tube: 0.262, high: 1.0, p: 1.02 });
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.63 + 0.015 * Math.sin(a * 3 + 1), { tufts: 5, bits: 8 });
      // Le ponton de nacre, porté par des branches de corail.
      for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + 0.3; const p: Vec3 = [Math.sin(a) * 0.44 - 0.03, -0.06, Math.cos(a) * 0.4 - 0.08]; coral(b, p, [Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35], 0.075, 0.024, 1); }
      b.move(-0.03, 0, -0.08, () => fan(b, 0.49, lift, 12));
      // Des pas japonais en coquilles.
      for (const [x, z, s, y] of [[0, 0.44, 0.1, 0.055], [0.03, 0.55, 0.075, 0.026]]) { nacre(b, SHELLS[3]); b.move(x, y, z, () => b.size(1.3, 1, 0.75, () => b.lathe([[s * 0.8, -0.05], [s, -0.004], [s * 0.94, 0.006], [0, 0.008]], 12))); }
    },
    walls: (b: Builder): void => {
      b.move(cx, lift - 0.012, cz, () => {
        // La coquille : un dégradé qui monte en spirale, le collier du joueur au deuxième tour.
        const [nu, nv] = [74, 12];
        for (let i = 0; i < nu * 0.92; i++) for (let j = 0; j < nv; j++) {
          const [u0, u1] = [i / nu, (i + 1) / nu];
          // Le dedans du tour, contre l'axe, ne se voit jamais.
          if (i > 3 && j > 3 && j < 8) continue;
          if (u0 > 0.27 && j === 8) continue;
          const band = u0 > 0.3 && u0 < 0.57;
          const tone = [0, 1, 2, 3].includes(j) ? mix(NACRE, BLUSHED, j === 1 || j === 2 ? 0.62 : 0.22) : j > 9 ? mix(NACRE, LILAC, 0.25) : mix(NACRE, LILAC, 0.6);
          if (band && Math.floor(i / 2) % 2) team(b, 0); else if (band) cream(b, 0); else b.use(mix(tone, '#ffffff', i % 2 ? 0.18 : 0), { vary: 0.012, snow: 0.8 });
          b.face([spire(u0, j / nv), spire(u0, (j + 1) / nv), spire(u1, (j + 1) / nv), spire(u1, j / nv)].reverse());
        }
        // Les perles serties sur l'épaule.
        for (let k = 0; k < 15; k++) { const p = over(spire, 0.02 + k * 0.017, 0.155, 0); b.use(k % 3 ? NACRE : GOLD, { glow: 1, vary: 0, snow: 0.6 }).move(p[0], p[1], p[2], () => b.ball(0.022 - k * 0.0006, 0.022, 0.022, { detail: 0 })); }
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(0, 0.95, 0, () => b.lathe([[0.034, -0.05], [0.036, -0.01], [0.018, 0.015], [0.026, 0.035], [0, 0.13]], 9));
        // La lèvre de la bouche, évasée, et la porte ronde dedans.
        const lip: Spot = (u, v) => { const q = -u * TAU; const f = lerp(1, 1.16, clamp(v, 0, 1) ** 2); return [0.175 + Math.cos(q) * 0.262 * f, 0.244 + Math.sin(q) * 0.257 * f, v * 0.25]; };
        shell(b, (u, v) => lip(1 - u, v), 20, 3, 0.02, () => nacre(b, BLUSHED), () => nacre(b, CORAL), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
        nacre(b, mix(BLUSHED, '#c98f86', 0.45));
        b.move(0.175, 0.244, 0.15, () => b.face(round(0.264, 20).map(([x, z]): Vec3 => [-x, z * 0.98, 0])));
      });
      b.move(cx + 0.175, lift + 0.012, cz + 0.152, () => roundDoor(b, 0.135, { frame: NACRE, sill: SHELLS[3], deep: 0.03, step: 0.12, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.124, 0.14), 0.008);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).move(0, 0.055, 0.008, () => plate(b, disc(0.056, 0, 14), 0.006));
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0, 0.065, 0.0155, () => b.face(disc(0.046, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
      } }));
    },
    roof: (b: Builder): void => {
      // Des hublots de verre d'eau sur le grand tour.
      b.move(cx, lift - 0.012, cz, () => { for (const [u, v] of [[0.215, 0.03], [0.16, 0.03], [0.11, 0.03], [0.06, 0.03], [0.265, 0.03]]) { const p = spire(u, v); const c = spire(u, v + 0.5); facing(b, along(c, p, 0.985), [Math.cos(Math.PI / 2 + u * 4 * TAU), 0, -Math.sin(Math.PI / 2 + u * 4 * TAU)], [0, -1, 0], () => { const s = 1 - u; b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.062 * s, -0.02], [0.062 * s, 0.012], [0.046 * s, 0.014]], 14); const lit = u === 0.16 || u === 0.265; b.use(lit ? LAMP : AQUA, { glow: lit ? 2 : 1, vary: 0, snow: 0 }).lathe([[0.048 * s, 0.01], [0, 0.016]], 12); }); } });
    },
    trade: (b: Builder): void => {
      // La voile solaire, hissée à tribord.
      const [m, y]: [Vec3, number] = [[0.23, 0, -0.33], lift];
      b.use('#e8d6c4', { vary: 0.02, snow: 0.5 }).tube([[m[0], y - 0.03, m[2]], [m[0] + 0.02, 0.55, m[2]], [m[0], 1.12, m[2] + 0.02]], [0.024, 0.017, 0.009], 7);
      sunsail(b, [m[0] + 0.012, 0.36, m[2] + 0.02], [0.54, 0.3, -0.1], [m[0] + 0.01, 1.1, m[2] + 0.03], [0.03, 0, 0.08], 6, 1);
      pearl(b, m[0], 1.14, m[2] + 0.02, 0.026);
      b.use('#e8d6c4', { vary: 0.02, snow: 0.5 }).tube([[m[0] + 0.01, 0.35, m[2]], [0.55, 0.29, -0.09]], 0.01, 5);
    },
    decor: (b: Builder): void => {
      // Le jardin de corail, des perles pour le soir.
      coral(b, [0.33, lift - 0.01, 0.1], [0.1, 1, 0.1], 0.08, 0.022, 2);
      coral(b, [-0.42, lift - 0.01, 0.12], [-0.1, 1, 0.1], 0.06, 0.018, 2, '#e8b4c8');
      for (const [x, z, r] of [[0.24, 0.24, 0.034], [0.31, 0.19, 0.022], [-0.4, 0.22, 0.028]]) pearl(b, x, lift + r * 0.8, z, r);
      scallop(b, 0.21, lift + 0.008, 0.05, 0.06, 0.6, PEARLY[1], 6);
      starfish(b, -0.33, 0.034, 0.42, 0.05, '#f0b06a');
    },
  };
})();

// ------------------------------------------------------- ce qu'on range

const ring = (a: number, r: number, y = 0): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
/** Se placer à l'angle `a`, à `r` du centre : z tourne le dos au centre, x suit le cercle. */
const about = (b: Builder, a: number, r: number, draw: () => void): void => void b.turn(a, () => b.move(0, 0, r, draw));
/** Un secteur d'anneau plein, du sol profond jusqu'à `y`. */
function sector(b: Builder, r0: number, r1: number, a0: number, a1: number, y: number, n: number, foot = -0.3): void {
  for (let k = 0; k < n; k++) {
    const [p, q] = [lerp(a0, a1, k / n), lerp(a0, a1, (k + 1) / n)];
    b.face([ring(p, r1, y), ring(q, r1, y), ring(q, r0, y), ring(p, r0, y)]);
    b.face([ring(p, r1, foot), ring(q, r1, foot), ring(q, r1, y), ring(p, r1, y)], 0.92).face([ring(q, r0, foot), ring(p, r0, foot), ring(p, r0, y), ring(q, r0, y)], 0.92);
  }
  b.face([ring(a0, r0, foot), ring(a0, r1, foot), ring(a0, r1, y), ring(a0, r0, y)], 0.9).face([ring(a1, r1, foot), ring(a1, r0, foot), ring(a1, r0, y), ring(a1, r1, y)], 0.9);
}
/** Une nappe d'eau, ou de sel, en secteur. */
function pool(b: Builder, r0: number, r1: number, a0: number, a1: number, y: number, n: number, color: string, glow: 0 | 1 = 1): void {
  b.use(color, { glow, vary: 0.03, snow: glow ? 0 : 0.8 });
  for (let k = 0; k < n; k++) { const [p, q] = [lerp(a0, a1, k / n), lerp(a0, a1, (k + 1) / n)]; b.face([ring(p, r1, y), ring(q, r1, y), ring(q, r0, y), ring(p, r0, y)]); }
}
/** Du bois en pile, les bouts vers l'avant. */
function logs(b: Builder, x: number, y: number, z: number, n: number, rows: number, r = 0.035, len = 0.28, bark: readonly string[] = ['#a58a69', '#b99d7a'], cut = '#efd9b0'): void {
  for (let row = 0; row < rows; row++) for (let k = 0; k < n - row; k++) {
    const [px, py] = [x + (k + row / 2) * r * 2.04, y + r + row * r * 1.77];
    const [z0, z1] = [z - b.random() * 0.025, z + len + b.random() * 0.025];
    const end = (q: number, f: number, way: number): Vec3[] => Array.from({ length: 8 }, (_, i): Vec3 => { const a = (i / 8) * TAU * way; return [px + Math.cos(a) * r * f, py + Math.sin(a) * r * f, q]; });
    b.use(bark[(k + row) % bark.length], { vary: 0.07, snow: 0.6 }).tube([[px, py, z0], [px, py, z1]], r, 8);
    b.use(cut, { vary: 0.05, snow: 0.3 }).face(end(z1, 1, 1)).face(end(z0, 1, -1));
    b.use(mix(cut, '#9a6a3a', 0.35), { vary: 0.03, snow: 0.3 }).face(end(z1 + 0.002, 0.5, 1));
  }
}
/** Un tonneau : douves, fond, deux cercles. */
function cask(b: Builder, s = 1, wood = '#b98d5c', iron = '#6b7075', tint: 0 | 1 = 0): void {
  b.size(s, s, s, () => {
    b.use(wood, { vary: 0.05, snow: 0.4, tint }).lathe([[0.066, 0], [0.083, 0.06], [0.083, 0.12], [0.066, 0.18]], 9);
    b.use(mix(wood, '#f0d2a0', 0.4), { vary: 0.03, snow: 0.7 }).lathe([[0.067, 0.179], [0.055, 0.17], [0, 0.17]], 9);
    b.use(iron, { vary: 0.02, snow: 0.3 }).lathe([[0.0785, 0.036], [0.0835, 0.054]], 9).lathe([[0.0835, 0.126], [0.0785, 0.144]], 9);
  });
}
/** Une caisse à claire-voie ; `load` la laisse ouverte et la remplit. */
function crate(b: Builder, w: number, h: number, d: number, wood = '#d2ab74', frame = '#a5764a', load?: () => void): void {
  b.use(wood, { vary: 0.05, snow: 0.5 });
  loft(b, oblong(w, d, 0.002), [[0, 0], [0, h]], !load);
  walls(b, w, d, (len) => {
    b.use(frame, { vary: 0.04, snow: 0.4 });
    const t = Math.min(w, h, d) * 0.16;
    for (const [x0, y0, x1, y1] of [[-len / 2, 0, len / 2, t], [-len / 2, h - t, len / 2, h], [-len / 2, t, t - len / 2, h - t], [len / 2 - t, t, len / 2, h - t]]) b.face([[x0, y0, 0.004], [x1, y0, 0.004], [x1, y1, 0.004], [x0, y1, 0.004]]);
  });
  if (load) b.move(0, h, 0, load);
}
/** De la glace pilée, trois poissons dessus. */
function iced(b: Builder, w: number, d: number, n = 3, s = 0.75): void {
  b.use('#dff0f3', { vary: 0.04, snow: 0.6 }).move(0, -0.012, 0, () => loft(b, oblong(w * 0.97, d * 0.97, Math.min(w, d) * 0.13), [[0, 0], [-Math.min(w, d) * 0.12, 0.024]]));
  for (let k = 0; k < 4; k++) b.use('#f4fbfb', { vary: 0.03, snow: 0.6 }).move((((k * 0.37) % 1) - 0.45) * w * 0.8, 0.012, (((k * 0.61) % 1) - 0.45) * d * 0.7, () => b.turn(k, () => b.box(0.024, 0.016, 0.02, { bevel: 0 })));
  for (let k = 0; k < n; k++) fish(b, ((k + 0.5) / n - 0.5) * w * 0.82, 0.024, 0.008, 0.25 - k * 0.12, s, CATCH[k % 4]);
}
/** Des pierres taillées, à joints croisés. */
function squared(b: Builder, x: number, y: number, z: number, yaw: number, n = 6, s = 0.85, tones: readonly string[] = ['#d9d2c4', '#c6beaf', '#e9e2d4']): void {
  const spots: ReadonlyArray<readonly [number, number, number, number]> = [[-0.078, 0, -0.054, 0], [0.078, 0, -0.054, 0.05], [-0.078, 0, 0.056, 0.03], [0.08, 0, 0.056, -0.04], [-0.02, 1, 0.0, 1.62], [0.095, 1, 0.01, 1.52], [0.03, 2, 0.0, 0.25]];
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => spots.slice(0, n).forEach(([p, row, q, a], k) => { b.use(tones[k % tones.length], { vary: 0.05, snow: 0.7 }).move(p, row * 0.079, q, () => b.turn(a, () => loft(b, oblong(0.146, 0.1, 0.01), [[0, 0], [0, 0.066], [-0.01, 0.077]]))); }))));
}
/** Un sac de toile ficelé. */
function sack(b: Builder, x: number, y: number, z: number, s: number, color = '#e0cfae'): void {
  b.move(x, y, z, () => b.size(s, s, s, () => { b.use(color, { vary: 0.04, snow: 0.6 }).lathe([[0.07, 0], [0.093, 0.05], [0.082, 0.125], [0.03, 0.172], [0.052, 0.21], [0, 0.2]], 8, { rough: 0.04 }); b.use(HEMP, { vary: 0.03 }).lathe([[0.034, 0.164], [0.038, 0.18]], 8); }));
}
/** Une ancre, l'organeau en haut, face à +z. */
function anchor(b: Builder, s: number, paint: () => void): void {
  b.size(s, s, s, () => {
    paint();
    b.tube([[0, 0.03, 0], [0, 0.42, 0]], [0.026, 0.02], 6).tube([[-0.11, 0.37, 0], [0.11, 0.37, 0]], 0.017, 5);
    limb(b, seq(12).map((f): Vec3 => { const a = f * TAU; return [Math.sin(a) * 0.045, 0.462 + Math.cos(a) * 0.045, 0]; }), 0.013, 5, [0, 0, 1]);
    limb(b, seq(10).map((f): Vec3 => { const a = lerp(-1.25, 1.25, f); return [Math.sin(a) * 0.19, 0.2 - Math.cos(a) * 0.19, 0]; }), [0.006, 0.016, 0.02, 0.023, 0.025, 0.026, 0.025, 0.023, 0.02, 0.016, 0.006], 6, [0, 0, 1]);
    for (const q of [-1, 1]) b.move(q * 0.178, 0.135, 0, () => b.roll(-q * 0.3, () => b.slab([[-0.045, -0.02], [0.045, -0.02], [0, 0.07]], 0.022)));
  });
}
/** Un séchoir : deux chevalets, deux perches, les poissons pendus par la queue ; le long de x. */
function rack(b: Builder, w: number, h: number, n: number, s = 1): void {
  for (const q of [-1, 1]) for (const e of [-1, 1]) spar(b, [(q * w) / 2, -0.2, e * 0.12], [(q * w) / 2, h + 0.03, e * -0.02], 0.014, 0.4, 5);
  for (const [y, z] of [[h - 0.01, 0], [h * 0.56, 0.07]]) { spar(b, [-w * 0.58, y, z], [w * 0.58, y, z], 0.011, 0.7, 5); strung(b, [-w * 0.45, y, z], [w * 0.45, y, z], n, s); }
}
/** Un ruban d'algue qui ondule de `foot` à `head`. */
function kelp(b: Builder, foot: Vec3, head: Vec3, w: number, color: string, wave = 0.03, n = 6, yaw = 0): void {
  const at = (v: number, q: number): Vec3 => { const p = along(foot, head, v); const k = Math.sin(v * 7 + yaw) * wave; const l = w * Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.84)) ** 0.6 * q; return [p[0] + Math.cos(yaw) * l - Math.sin(yaw) * k, p[1], p[2] + Math.sin(yaw) * l + Math.cos(yaw) * k]; };
  for (let k = 0; k < n; k++) { const quad = [at(k / n, -1), at(k / n, 1), at((k + 1) / n, 1), at((k + 1) / n, -1)]; b.use(mix(color, '#f4f0b8', (k / n) * 0.35), { vary: 0.05, snow: 0.4, sway: 0.02 * (k / n) }).face(quad).face([...quad].reverse(), 0.86); }
}
/** Une valve de bénitier, la charnière en 0, la lèvre ondulée vers +z ; `up` : la valve du dessus. */
const valve = (r: number, deep: number, ribs: number, wave: number, up = false): Spot => (u, v) => {
  const a = lerp(-2.7, 2.7, up ? 1 - u : u);
  const w = 0.045 + 0.955 * clamp(v, 0, 1.02);
  const [x, z] = [Math.sin(a) * r * w, (r + Math.cos(a) * r) * w * 0.94];
  const q = Math.min(1, Math.hypot(x, z / 0.94 - r) / r);
  const y = -deep * (1 - q ** 2.2) + Math.cos(a * ribs) * wave * w ** 3 * (0.3 + 0.7 * clamp(Math.cos(a) + 0.9, 0, 1));
  return [x, up ? -y : y, z];
};
/** Un bénitier entrouvert, de `open` radians. */
function clam(b: Builder, o: { r: number; deep: number; open: number; ribs?: number; wave?: number; nu?: number; nv?: number; thick?: number; out?: (i: number, j: number) => void; inside?: (i: number, j: number) => void; rim?: () => void }): void {
  const { r, deep, open, ribs = 3, wave = r * 0.12, nu = 24, nv = 4, thick = r * 0.05 } = o;
  const out = o.out ?? ((i: number, j: number): void => nacre(b, mix(j % 2 ? BLUSHED : '#f7dccf', NACRE, (i >> 1) % 2 ? 0.55 : 0)));
  const inside = o.inside ?? ((_: number, j: number): void => nacre(b, j > 2 ? LILAC : NACRE));
  const rim = o.rim ?? ((): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
  shell(b, valve(r, deep, ribs, wave), nu, nv, thick, out, inside, rim);
  b.pitch(-open, () => shell(b, valve(r, deep, ribs, wave, true), nu, nv, thick, out, inside, rim));
}
/** Un cône de sel, ou de glace. */
const saltHeap = (b: Builder, x: number, y: number, z: number, r: number): void => void b.use('#ffffff', { vary: 0.02, snow: 0.9 }).move(x, y, z, () => b.lathe([[r, 0], [r * 0.62, r * 0.55], [0, r * 1.05]], 8, { rough: 0.05 }));

// ---------------------------------------------------------- la pêcherie

/** Un petit chalutier à vapeur, l'étrave vers +z, le fond en y = 0. */
function trawler(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    const h = boat(b, { long: 0.7, beam: 0.25, deep: 0.16, sheer: 0.05, rows: 4, cols: 7, trim: PAINT, under: '#8a7a66', seats: [], paint: (k) => void (k === 0 ? b.use('#a5503f', { vary: 0.02, snow: 0.2 }) : k === 3 ? team(b, 0) : b.use(NAVY, { vary: 0.02, snow: 0.3 })) });
    // Le pont, un peu sous le plat-bord.
    for (const side of [1, -1]) for (const k of seq(7).slice(0, 7)) {
      const [p, q] = [h(0.04 + k * 0.92, side), h(0.04 + (k + 1 / 7) * 0.92, side)];
      const quad: Vec3[] = [[0, 0.125, p[2]], [p[0] * 0.95, 0.125, p[2]], [q[0] * 0.95, 0.125, q[2]], [0, 0.125, q[2]]];
      b.use(salted(0.7), { vary: 0.03, snow: 0.8 }).face(p[0] > 0 ? quad.reverse() : quad);
    }
    b.move(0, 0.12, -0.05, () => {
      b.use(PAINT, { vary: 0.01, snow: 0.3 });
      loft(b, oblong(0.13, 0.14, 0.02), [[0, 0], [0, 0.16], [0.016, 0.165], [0.016, 0.18], [0, 0.186]]);
      walls(b, 0.13, 0.14, (_, side) => { for (const x of side % 2 ? [0] : [-0.028, 0.028]) b.move(x, 0.075, 0.003, () => sash(b, side % 2 ? 0.07 : 0.042, 0.055, { frame: TEAK, lit: side === 0, bars: [0, 0], edge: 0.008 })); });
    });
    b.move(0, 0.12, -0.18, () => stack(b, 0.036, 0.3));
    b.use(TEAK, { vary: 0.03, snow: 0.4 }).tube([[0, 0.1, 0.16], [0, 0.5, 0.14]], [0.014, 0.009], 6).tube([[0, 0.2, 0.16], [0, 0.4, 0.33]], 0.008, 5);
    for (const [p, q] of [[[0, 0.49, 0.14], [0, 0.4, 0.33]], [[0, 0.49, 0.14], [0, 0.2, 0.33]], [[0, 0.49, 0.14], [0, 0.42, -0.18]]] as [Vec3, Vec3][]) rope(b, [p, q], 0.004, TAR);
  });
}
/** Une cheminée de vapeur : tôle sombre, son anneau à la couleur du joueur, un souffle blanc. */
function stack(b: Builder, r: number, h: number, puffs = 3, tone = '#33434b'): void {
  b.use(tone, { vary: 0.02, snow: 0.3 }).lathe([[r * 1.25, -0.02], [r * 1.2, h * 0.08], [r, h * 0.1], [r, h * 0.55]], 10);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[r * 1.03, h * 0.55], [r * 1.03, h * 0.78]], 10);
  b.use(tone, { vary: 0.02, snow: 0.5 }).lathe([[r, h * 0.78], [r, h * 0.94], [r * 1.18, h * 0.96], [r * 1.18, h], [r * 0.8, h], [r * 0.76, h * 0.9], [0, h * 0.9]], 10);
  for (let k = 0; k < puffs; k++) b.use('#fbfaf6', { vary: 0.01, snow: 0.5, sway: 0.01 }).move(-0.02 - k * r * 1.1, h + r * (0.9 + k * 1.35), -k * r * 0.4, () => b.ball(r * (0.95 + k * 0.3), r * (0.8 + k * 0.25), r * (0.9 + k * 0.28), { detail: 1 }));
}
/** Une clôture d'osier basse, en arc. */
function withies(b: Builder, r: number, a0: number, a1: number, n: number, h: number): void {
  for (let k = 0; k <= n; k++) { const p = ring(lerp(a0, a1, k / n), r); b.use(salted(0.1 + (k % 3) * 0.15), { vary: 0.05, snow: 0.4 }).tube([[p[0], -0.2, p[2]], [p[0], h * (1 + (k % 2) * 0.25), p[2]]], 0.009, 4); }
  for (let j = 0; j < 3; j++) b.use(j % 2 ? '#a68c66' : '#8f7855', { vary: 0.05, snow: 0.4 }).tube(seq(n).map((f) => ring(lerp(a0, a1, f), r + ((Math.round(f * n) + j) % 2 ? 0.008 : -0.008), h * (0.35 + j * 0.27))), 0.009, 4);
}
/** Un bouchot : un pieu, sa manche de moules. */
function musselPost(b: Builder, x: number, z: number, h: number): void {
  b.use(salted(0.5), { vary: 0.05, snow: 0.7 }).tube([[x, -0.2, z], [x, h, z]], 0.016, 6);
  b.move(x, h + 0.001, z, () => b.use(salted(0.9), { vary: 0.03, snow: 0.7 }).lathe([[0.016, -0.001], [0, 0.002]], 6));
  b.use('#3a4163', { vary: 0.1, snow: 0.2 }).move(x, 0, z, () => b.turn(b.random() * 6, () => b.lathe([[0.024, 0.02], [0.036, h * 0.3], [0.033, h * 0.55], [0.017, h * 0.72]], 7, { rough: 0.16, smooth: false })));
}

const field2 = {
  ao: 0.6,
  base: (b: Builder): void => {
    beach(b, (a) => 0.76 + 0.025 * Math.sin(a * 2 + 0.7), { tufts: 8, bits: 13, clear: (a) => Math.abs(a - Math.PI) < 0.95 });
    // Les salines, chaulées de frais : la mer, la saumure rose, puis le sel.
    for (let k = 0; k < 4; k++) {
      const [a0, a1] = [lerp(2.28, 4.0, k / 4) + 0.012, lerp(2.28, 4.0, (k + 1) / 4) - 0.012];
      const y = 0.095 - (k % 2) * 0.012;
      b.use(LIME, { vary: 0.015, snow: 0.6 });
      sector(b, 0.515, 0.735, a0, a1, y, 4);
      pool(b, 0.54, 0.71, a0 + 0.04, a1 - 0.04, y + 0.003, 4, ['#8ccfd2', '#eaaeb0', '#f6cfc9', '#8ccfd2'][k], 1);
      if (k === 1 || k === 2) for (const [f, q, r] of [[0.3, 0.63, 0.052], [0.72, 0.59, 0.04]]) { const p = ring(lerp(a0, a1, f), q); saltHeap(b, p[0], y, p[2], r); }
    }
  },
  walls: (b: Builder): void => {
    // Les séchoirs, à gauche et à droite.
    for (const a of [-1.62, 1.55]) about(b, a, 0.62, () => rack(b, 0.36, 0.38, 6, 1.05));
  },
  roof: (): void => {},
  trade: (b: Builder): void => {
    // La barque de bronze sur ses rondins, la voile à sécher.
    b.turn(0.6, () => {
      for (const z of [-0.14, 0.02, 0.17]) spar(b, [-0.15, 0.06, z], [0.15, 0.06, z], 0.026, 0.3, 6);
      b.move(0, 0.082, -0.02, () => {
        const h = boat(b, { long: 0.52, beam: 0.24, deep: 0.13, sheer: 0.06, rows: 4, cols: 7, paint: (k) => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.3 }) : k === 3 ? team(b, 0) : b.use(salted(k % 2 ? 0.25 : 0.75), { vary: 0.02, snow: 0.5 })) });
        const bow = h(1, 0);
        b.move(0, bow[1] - 0.045, bow[2] - 0.005, () => b.turn(-Math.PI / 2, () => ram(b, 0.45)));
        for (const s of [-1, 1]) onto(b, flank(h, s, true), s > 0 ? 0.17 : 0.83, 0.55, () => eye(b, 0.028), 0.012);
        spar(b, [0, 0.02, 0.02], [0, 0.6, 0.02], 0.016, 0.5);
        spar(b, [-0.21, 0.555, 0.045], [0.21, 0.555, 0.045], 0.011, 0.7, 5);
        cloth(b, (u, v) => [(u - 0.5) * (0.4 - (1 - v) * 0.05), 0.27 + v * 0.28 + Math.sin(u * Math.PI) * 0.035 * (1 - v), 0.055 + Math.sin(v * Math.PI * 0.9) * (0.02 + 0.07 * Math.sin(u * Math.PI))], 7, 4, (i) => (i % 2 ? cream(b, 0.01) : team(b, 0.01)), 0.008);
        for (const z of [0.24, -0.24]) rope(b, [[0, 0.59, 0.02], [0, 0.17, z]], 0.004);
      });
    });
    // Les jarres à garum, debout dans leur lit de sable.
    for (const [a, r, s, c] of [[0.62, 0.61, 1.35, '#c8703f'], [0.8, 0.63, 1.2, '#d9945c'], [0.96, 0.6, 1.3, '#b5602f'], [0.72, 0.7, 1.05, '#e0bd8d'], [0.9, 0.7, 1.1, '#c8703f']] as const) { const p = ring(a, r); jar(b, p[0], p[2], s, c, 0.02); }
  },
  decor: (b: Builder): void => {
    // Le filet entre deux perches, les paniers de coquillages, les rames.
    const [p, q] = [ring(-1.02, 0.62), ring(-0.5, 0.64)];
    for (const e of [p, q]) spar(b, [e[0], -0.2, e[2]], [e[0], 0.36, e[2]], 0.015);
    net(b, (u, v) => { const m = along(p, q, u); return [m[0] * (1.05 - v * 0.05), 0.06 + v * 0.27 - Math.sin(u * Math.PI) * 0.06 * v, m[2] * (1.05 - v * 0.05)]; }, 7, 5, 6);
    for (const [a, r, s, c] of [[0.33, 0.62, 1.05, '#39456b'], [0.2, 0.66, 0.9, '#f6dcc8']] as const) { const m = ring(a, r); basket(b, m[0], m[2], s, c, 0.022); }
    coil(b, ...ring(-0.24, 0.62, 0.025), 0.055);
    starfish(b, ...ring(0.02, 0.6, 0.026), 0.045);
    gull(b, add(p, [0, 0.36, 0]), 0.9, 0.85);
  },
};

const field3 = {
  ao: 0.6,
  base: (b: Builder): void => {
    beach(b, (a) => 0.76 + 0.025 * Math.sin(a * 2 + 0.7), { tufts: 7, bits: 11, clear: (a) => (a > 0.95 && a < 2.5) || (a > 3.75 && a < 5.35) });
    // Deux parcs où la marée laisse son eau.
    for (const [a0, a1] of [[1.0, 2.42], [-2.42, -1.0]]) {
      pool(b, 0.51, 0.735, a0, a1, 0.044, 8, '#7fc6cb', 1);
      withies(b, 0.51, a0, a1, 9, 0.075);
      withies(b, 0.735, a0, a1, 12, 0.09);
    }
  },
  walls: (b: Builder): void => {
    // Les bouchots, à droite, en deux files.
    for (let k = 0; k < 6; k++) for (const r of [0.575, 0.675]) { const p = ring(1.13 + k * 0.225 + (r > 0.6 ? 0.04 : 0), r); musselPost(b, p[0], p[2], 0.24 + ((k * 7) % 3) * 0.03); }
    // Les tables à huîtres, à gauche, leurs poches pleines.
    for (const a of [-1.22, -1.7, -2.18]) about(b, a, 0.622, () => {
      for (const s of [-1, 1]) for (const e of [-1, 1]) spar(b, [s * 0.1, -0.2, e * 0.05], [s * 0.1, 0.105, e * 0.05], 0.011, 0.3, 4);
      for (const e of [-1, 1]) spar(b, [-0.125, 0.105, e * 0.05], [0.125, 0.105, e * 0.05], 0.01, 0.6, 4);
      for (const s of [-1, 1]) { b.use('#8b8f86', { vary: 0.04, snow: 0.5 }).move(s * 0.06, 0.112, 0, () => loft(b, oblong(0.105, 0.15, 0.02), [[-0.012, 0], [0, 0.012], [0, 0.03], [-0.016, 0.042]])); for (let k = 0; k < 4; k++) scallop(b, s * 0.06 + (k % 2 ? 0.024 : -0.024), 0.15, k > 1 ? 0.038 : -0.036, 0.032, k * 2.1 + s, ['#d9d6c9', '#c3c6bd', '#eee9db'][k % 3], 2); }
    });
  },
  roof: (b: Builder): void => {
    // Le carrelet : une cabane sur ses échasses, le grand filet pendu au bout du mât.
    b.move(0, 0, -0.62, () => {
      const [w, d, y0, y1, top] = [0.24, 0.19, 0.3, 0.46, 0.68];
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) spar(b, [x * 0.125, -0.28, z * 0.1], [x * 0.095, y0, z * 0.07], 0.017, 0.35);
      for (const s of [-1, 1]) spar(b, [s * 0.12, 0.05, 0.095], [-s * 0.1, 0.27, 0.075], 0.009, 0.5, 4);
      b.use(salted(0.6), { vary: 0.03, snow: 0.8 }).move(0, y0 - 0.018, 0.02, () => b.box(0.36, 0.02, 0.3, { bevel: 0 }));
      b.use(WASHED, { vary: 0.01, snow: 0.2 });
      loft(b, oblong(w, d, 0.006), [[0, y0], [0, y1]], false);
      walls(b, w, d, (len, side) => {
        const board = (k: number): void => void b.use(k % 2 ? WASHED : mix(WASHED, FOAM, 0.35), { vary: 0.03, snow: 0.2 });
        siding(b, () => len / 2, y0, y1, 4, board, 0.008);
        if (side % 2) cheek(b, len, y1, top - 0.01, 5, board);
        if (side === 0) { b.move(-0.045, y0 + 0.002, 0.008, () => { b.use(FOAM, { vary: 0.02, snow: 0.1 }); plate(b, arch(0.07, 0.125, 4), 0.008); }); b.move(0.055, y0 + 0.055, 0.008, () => sash(b, 0.06, 0.06, { frame: FOAM, lit: true, bars: [1, 1], edge: 0.01 })); }
      });
      for (const s of carene(0.32, 0.26, y1 - 0.015, top, 0.03, 0.02)) tiles(b, s, { rows: 5, wide: 0.05, tip: 0.08, under: '#8f8371', paint: ringed(b, SHAKES, [1], [2]) });
      limb(b.use(salted(0.05), { vary: 0.03, snow: 0.8 }), [-0.2, -0.16, 0, 0.16, 0.2].map((x): Vec3 => [x, top + 0.01 + x * x * 1.2, 0]), [0.008, 0.017, 0.018, 0.017, 0.008], 5, [0, 0, 1]);
      // Le mât penché, quatre bras d'osier, la poche du filet au-dessus de l'eau.
      const [foot, tip]: Vec3[] = [[0.17, y0 - 0.01, 0.12], [0.46, 0.88, 0.2]];
      spar(b, foot, tip, 0.014, 0.6);
      rope(b, [[0.03, top + 0.02, 0], tip], 0.005);
      const c: Vec3 = [tip[0], tip[1] - 0.22, tip[2]];
      const corner = (i: number, j: number): Vec3 => [c[0] + (i - 0.5) * 0.34, c[1] - 0.1, c[2] + (j - 0.5) * 0.34];
      rope(b, [tip, [c[0], c[1] + 0.1, c[2]]], 0.006);
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) b.use(salted(0.7), { vary: 0.03, snow: 0.5 }).tube([0, 0.4, 0.75, 1].map((f): Vec3 => { const e = corner(i, j); return [lerp(c[0], e[0], f), c[1] + 0.1 - 0.2 * f * f, lerp(c[2], e[2], f)]; }), [0.01, 0.009, 0.007, 0.005], 4);
      const bag: Spot = (u, v) => { const p = corner(u, v); return [p[0], p[1] - 0.11 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), p[2]]; };
      net(b, bag, 6, 6);
      for (const u of [0, 1]) rope(b, seq(5).map((f) => bag(u, f)), 0.007);
      rope(b, seq(5).map((f) => bag(f, 0)), 0.007);
      fish(b, c[0] + 0.02, c[1] - 0.19, c[2] + 0.02, 0.9, 1.15, '#e39a78');
      fish(b, c[0] - 0.04, c[1] - 0.18, c[2] - 0.03, 2.4, 1, '#8fb3c4');
    });
  },
  trade: (b: Builder): void => {
    // Les filets sèchent au mât, en ronde, sous leur chapeau rayé.
    parasol(b, 0.14, 0.6, (k) => (k % 2 ? cream(b, 0.004) : team(b, 0.004)), 10);
    spar(b, [0, -0.2, 0], [0, 0.57, 0], 0.019, 0.4);
    b.use(HEMP, { vary: 0.04, snow: 0.4 }).tube(seq(16).map((f) => ring(f * TAU, 0.245, 0.043)), 0.012, 5);
    net(b, (u, v) => ring(Math.PI + u * TAU, lerp(0.245, 0.08, v ** 0.8), lerp(0.048, 0.47, v)), 13, 4);
    for (let k = 0; k < 10; k++) b.use(k % 2 ? '#e0a24c' : CREAM, { vary: 0.05, snow: 0.5 }).move(...ring((k / 10) * TAU, 0.25, 0.058), () => b.ball(0.028, 0.024, 0.024, { detail: 0 }));
  },
  decor: (b: Builder): void => {
    // La plate qui rentre les moules, les paniers.
    about(b, 0.62, 0.635, () => b.turn(Math.PI / 2 + 0.1, () => b.move(0, 0.012, 0, () => {
      const h = boat(b, { long: 0.44, beam: 0.2, deep: 0.085, sheer: 0.03, rows: 3, cols: 6, seats: [0.18] });
      for (let k = 0; k < 13; k++) { const p = h(0.35 + (k % 5) * 0.1, 0); b.use(k % 3 ? '#3a4163' : '#56628c', { vary: 0.08, snow: 0.3 }).move(((k % 3) - 1) * 0.034, 0.055 + (k > 7 ? 0.018 : 0), p[2], () => b.turn(k * 1.3, () => b.ball(0.03, 0.02, 0.022, { detail: 0 }))); }
    })));
    for (const [a, r, s, c] of [[-0.42, 0.6, 1.1, '#d9d6c9'], [-0.6, 0.64, 1, '#39456b'], [-0.3, 0.68, 0.9, '#d9d6c9']] as const) { const m = ring(a, r); basket(b, m[0], m[2], s, c, 0.022); }
    oar(b, add(ring(-0.85, 0.62), [0, 0.02, 0]), add(ring(-0.88, 0.69), [0, 0.4, -0.04]), 0.01, FOAM);
    starfish(b, ...ring(0.05, 0.62, 0.026), 0.045);
    gull(b, ring(1.355, 0.575, 0.27), -0.6, 0.8);
  },
};

const field4 = {
  ao: 0.6,
  base: (b: Builder): void => {
    beach(b, (a) => 0.755 + 0.02 * Math.sin(a * 2 + 0.7), { slab: '#d8ccb6', lawn: 0.9, tufts: 4, bits: 8, clear: (a) => Math.abs(a - Math.PI) < 1 });
    // Le carreau de la criée : deux rangs de briques en rond.
    for (let r = 0; r < 2; r++) for (let k = 0; k < 26 + r * 4; k++) { const n = 26 + r * 4; const [r0, r1] = [0.3 + r * 0.09, 0.382 + r * 0.09]; const [p, q] = [((k + 0.06) / n) * TAU, ((k + 0.94) / n) * TAU]; b.use(KILN[(k * 3 + r) % 3], { vary: 0.06, snow: 0.8 }).face([ring(p, r1, 0.0385), ring(q, r1, 0.0385), ring(q, r0, 0.0385), ring(p, r0, 0.0385)]); }
    // Le bassin au fond, son bajoyer de pierre.
    b.use(DRESSED, { vary: 0.02, snow: 0.6 });
    sector(b, 0.5, 0.535, 2.2, 4.08, 0.075, 9);
    sector(b, 0.76, 0.79, 2.2, 4.08, 0.05, 9);
    pool(b, 0.535, 0.76, 2.2, 4.08, 0.036, 9, '#5fb0bd', 1);
  },
  walls: (b: Builder): void => {
    // Le chalutier à quai.
    b.move(-0.04, 0.012, -0.65, () => b.turn(Math.PI / 2, () => trawler(b, 1)));
    for (const a of [2.42, 3.86]) b.use('#33434b', { vary: 0.02, snow: 0.5 }).move(...ring(a, 0.517, 0.07), () => b.lathe([[0.026, 0], [0.02, 0.03], [0.032, 0.045], [0.026, 0.06], [0, 0.064]], 8));
  },
  roof: (b: Builder): void => {
    // Le pavillon de fonte, au-dessus du marbre.
    parasol(b, 0.25, 0.56, (k) => (k % 2 ? cream(b, 0) : team(b, 0)), 14);
    b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0.05, 0.1], [0.045, 0.17], [0.02, 0.2], [0.017, 0.42], [0.03, 0.46]], 8);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; b.tube([ring(a, 0.018, 0.35), ring(a, 0.1, 0.425), ring(a, 0.235, 0.425)], 0.006, 3); }
    b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.555, 0, () => b.lathe([[0.02, 0], [0.034, 0.012], [0.014, 0.03], [0.02, 0.05], [0, 0.085]], 8));
  },
  trade: (b: Builder): void => {
    // Le banc de marbre rond, la glace, la pêche du matin.
    b.use('#e9e4da', { vary: 0.02, snow: 0.3 }).lathe([[0.17, 0.03], [0.16, 0.1], [0.225, 0.115], [0.225, 0.14], [0.2, 0.146]], 18);
    b.use('#dff0f3', { vary: 0.02, snow: 0.5 }).lathe([[0.205, 0.142], [0.15, 0.172], [0.04, 0.185]], 16);
    for (let k = 0; k < 13; k++) b.turn((k / 13) * TAU, () => fish(b, 0, 0.18, 0.14, k % 2 ? 0.12 : -0.1, 1.05, [...CATCH, '#d9694f'][k % 5]));
    for (let k = 0; k < 9; k++) b.use('#f6fcfc', { vary: 0.02, snow: 0.6 }).move(...ring(k * 2.4, 0.06 + (k % 3) * 0.05, 0.178), () => b.turn(k, () => b.box(0.024, 0.018, 0.02, { bevel: 0 })));
    // Les caisses de glace, à gauche, en gradins.
    about(b, -1.42, 0.615, () => b.turn(-0.15, () => {
      for (const [x, y, z, yaw] of [[-0.17, 0.03, 0, 0.06], [0.0, 0.03, 0.01, -0.05], [0.17, 0.03, 0, 0.04], [-0.09, 0.115, 0.03, 0], [0.085, 0.115, 0.03, 0.08]]) b.move(x, y, z, () => b.turn(Math.PI + yaw, () => crate(b, 0.155, 0.08, 0.13, '#d8b27c', '#9fc4c6', () => iced(b, 0.155, 0.13))));
    }));
    // La balance et les tonneaux de harengs, à droite.
    for (const [a, r, s] of [[1.12, 0.6, 1], [1.38, 0.63, 1.08]]) b.move(...ring(a, r, 0.03), () => { cask(b, s, '#b98d5c', '#4a5a5e'); for (let k = 0; k < 4; k++) fish(b, 0, 0.183 * s, 0, k * 1.57, 0.6, CATCH[k]); });
    about(b, 1.78, 0.6, () => b.turn(-Math.PI / 2 - 0.2, () => {
      b.use(IRON, { vary: 0.02, snow: 0.4 }).lathe([[0.05, 0.03], [0.045, 0.06], [0.014, 0.08], [0.012, 0.3], [0, 0.32]], 8).tube([[-0.12, 0.29, 0], [0, 0.31, 0], [0.12, 0.27, 0]], 0.009, 4);
      b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 });
      for (const [x, y] of [[-0.12, 0.29], [0.12, 0.27]]) { b.move(x, y - 0.13, 0, () => b.lathe([[0.03, 0], [0.056, 0.02], [0.05, 0.022], [0, 0.008]], 10)); for (const q of [-1, 1]) b.tube([[x + q * 0.05, y - 0.11, 0], [x, y, 0]], 0.003, 3); }
      fish(b, 0.12, 0.165, 0, 0.4, 0.7, '#d9694f');
      b.use(IRON, { vary: 0.02, snow: 0.3 }).move(-0.12, 0.17, 0, () => b.lathe([[0.022, 0], [0.018, 0.04], [0, 0.045]], 7));
    }));
  },
  decor: (b: Builder): void => {
    for (const a of [-0.78, 0.8]) { const p = ring(a, 0.655); gaslight(b, p[0], p[2], 0.36); }
    // Les bouées repeintes, le cordage, une caisse de plus.
    const [p, q] = [ring(0.42, 0.63), ring(-0.42, 0.62)];
    buoy(b, p[0], 0.03, p[2], 0.8, 0.12);
    b.move(q[0], 0.035, q[2], () => b.turn(0.4, () => crate(b, 0.17, 0.09, 0.13, '#d8b27c', FOAM, () => iced(b, 0.17, 0.13))));
    coil(b, ...ring(-0.16, 0.65, 0.036), 0.05);
    gull(b, ring(-0.62, 0.58, 0.036), 1.4, 0.9);
    gull(b, ring(2.42, 0.517, 0.133), -0.4, 0.75);
  },
};

/** Un vivier rond : la tôle blanche, son bandeau, ses hublots où passe un poisson. */
function tank(b: Builder, r: number, h: number, face: readonly number[], own = true): void {
  b.use(PAINT, { vary: 0.006, snow: 0.4 }).lathe([[r * 1.04, -0.3], [r * 1.04, 0.05], [r, 0.056], [r, h - 0.035], [r * 1.06, h - 0.03], [r * 1.06, h], [r * 0.9, h + 0.004], [r * 0.88, h - 0.02]], 18);
  if (own) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }); else b.use(NAVY, { vary: 0, snow: 0.3 });
  b.lathe([[r * 1.006, h - 0.075], [r * 1.006, h - 0.045]], 18);
  b.use('#4fbccb', { glow: 1, vary: 0, snow: 0 }).lathe([[r * 0.89, h - 0.016], [0, h - 0.014]], 14);
  for (const [k, a] of face.entries()) b.turn(a, () => b.move(0, (h - 0.03) * 0.5, r - 0.004, () => {
    porthole(b, 0.044, true, k % 2 ? '#c9a24e' : CHROME, '#a6ecea');
    b.use(['#ef8a5c', '#f2b440', '#4d7fa8'][(k + (own ? 0 : 1)) % 3], { vary: 0, snow: 0 }).move(0, 0, 0.012, () => { b.face([[0.024, 0, 0], [0.002, 0.014, 0], [-0.016, 0, 0], [0.002, -0.014, 0]]).face([[-0.012, 0, 0], [-0.03, 0.013, 0], [-0.03, -0.013, 0]]); });
  }));
}
const field5 = {
  ao: 0.6,
  base: (b: Builder): void => {
    beach(b, (a) => 0.755 + 0.015 * Math.sin(a * 2 + 0.7), { slab: '#efe6d4', lawn: 0.92, tufts: 6, bits: 9, clear: (a) => a > 0.75 && a < 5.5 });
    // Une vague de carreaux bleus sous les pas.
    const wave = (q: number, e: number): Vec3 => ring(q, 0.39 + Math.sin(q * 10) * 0.035 + e, 0.0385);
    for (let k = 0; k < 70; k++) { const [p, q] = [(k / 70) * TAU, ((k + 1) / 70) * TAU]; b.use('#7cc3c6', { vary: 0.03, snow: 0.8 }).face([wave(p, 0.016), wave(q, 0.016), wave(q, -0.016), wave(p, -0.016)]); }
  },
  walls: (b: Builder): void => {
    // Cinq viviers en couronne, une conduite de l'un à l'autre.
    b.use(MINT, { vary: 0.01, snow: 0.5 }).tube(seq(22).map((f) => ring(lerp(1.0, TAU - 1.0, f), 0.64, 0.105)), 0.02, 6);
    for (const [a, r, h, own, face] of [[1.02, 0.145, 0.2, 1, [-0.9, 0.0, 3.9]], [1.92, 0.155, 0.27, 0, [-1.5, 3.7, 2.9]], [Math.PI, 0.18, 0.36, 1, [Math.PI - 0.62, Math.PI, Math.PI + 0.62]], [-1.92, 0.155, 0.27, 0, [1.5, 2.5, -2.9]], [-1.02, 0.145, 0.2, 1, [0.9, 0.0, 2.4]]] as const) about(b, a, 0.625, () => { tank(b, r, h, face, !!own); fish(b, 0.02, h - 0.008, 0.03, a * 2, 1, '#ef8a5c'); fish(b, -0.05, h - 0.008, -0.03, a * 3 + 1, 0.85, '#f2b440'); });
  },
  roof: (b: Builder): void => {
    // La colonne de verre au milieu : un banc entier y tourne.
    b.use(PAINT, { vary: 0.006, snow: 0.5 }).lathe([[0.235, 0.03], [0.235, 0.07], [0.2, 0.085], [0.155, 0.09], [0.15, 0.125]], 20);
    b.use('#7fdadd', { glow: 1, vary: 0.01, snow: 0 }).lathe([[0.14, 0.12], [0.14, 0.3], [0.14, 0.56]], 18);
    for (const y of [0.3, 0.42]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.141, y], [0.147, y + 0.006], [0.141, y + 0.012]], 18);
    for (let k = 0; k < 11; k++) b.turn(k * 2.4, () => b.move(0, 0.16 + (k / 11) * 0.36, 0.143, () => b.turn(Math.PI / 2, () => b.roll(0.12, () => b.size(1, 1.5, 1.05, () => fish(b, 0, 0, 0, 0, 1, ['#ef8a5c', '#f2b440', '#3f6f9a', '#f6efe0'][k % 4]))))));
    for (let k = 0; k < 6; k++) b.turn(k * 1.05 + 0.3, () => kelp(b, [0, 0.12, 0.147], [0.02, 0.26 + (k % 3) * 0.05, 0.15], 0.012, '#3f9a78', 0.006, 4));
    b.use(PAINT, { vary: 0, snow: 0.6 }).lathe([[0.15, 0.55], [0.165, 0.56], [0.165, 0.6], [0.1, 0.63]], 18);
    // Le disque rayé, une étoile de lumière.
    for (let k = 0; k < 16; k++) {
      const [p, q] = [(k / 16) * TAU, ((k + 1) / 16) * TAU];
      if (k % 2) cream(b, 0); else team(b, 0);
      b.face([ring(p, 0.28, 0.63), ring(q, 0.28, 0.63), ring(q, 0.06, 0.685), ring(p, 0.06, 0.685)]);
      b.use(SHELLAC, { vary: 0, snow: 0 }).face([ring(q, 0.28, 0.622), ring(p, 0.28, 0.622), ring(p, 0.06, 0.61), ring(q, 0.06, 0.61)], 0.85).face([ring(p, 0.28, 0.622), ring(q, 0.28, 0.622), ring(q, 0.28, 0.63), ring(p, 0.28, 0.63)]);
    }
    b.use(PAINT, { vary: 0, snow: 0.6 }).lathe([[0.065, 0.68], [0.05, 0.71], [0.012, 0.73], [0.01, 0.86]], 10);
    b.move(0, 0.89, 0, () => starburst(b, 0.085, 12));
  },
  trade: (b: Builder): void => {
    // Les échelles des grands viviers ; le chariot de seaux.
    for (const [a, r, h] of [[1.92, 0.155, 0.27], [-1.92, 0.155, 0.27], [Math.PI, 0.18, 0.36]]) about(b, a, 0.625, () => b.turn(Math.PI + (a > 0 ? 0.75 : -0.75), () => {
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
      for (const x of [-0.028, 0.028]) b.tube([[x, 0.03, r + 0.03], [x, h + 0.07, r + 0.022], [x, h + 0.07, r - 0.03], [x, h, r - 0.03]], 0.0055, 4);
      for (let k = 1; k < 5; k++) b.tube([[-0.028, 0.03 + k * 0.055, r + 0.028], [0.028, 0.03 + k * 0.055, r + 0.028]], 0.005, 3);
    }));
    about(b, 0.5, 0.63, () => b.turn(0.25, () => {
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[-0.13, 0.08, 0.06], [-0.18, 0.24, 0.06], [-0.18, 0.24, -0.06], [-0.13, 0.08, -0.06]], 0.007, 4);
      b.use(MUSTARD, { vary: 0.01, snow: 0.5 }).move(0, 0.065, 0, () => b.box(0.28, 0.022, 0.15, { bevel: 0.005 }));
      for (const x of [-0.09, 0.09]) for (const z of [-1, 1]) b.move(x, 0.055, z * 0.075, () => b.pitch((z * Math.PI) / 2, () => { b.use('#33302e', { snow: 0.1 }).lathe([[0.03, -0.008], [0.03, 0.008], [0, 0.01]], 9); }));
      for (const [x, c] of [[-0.07, MINT], [0.04, '#ec8a6b']] as const) b.move(x, 0.087, 0, () => { b.use(c, { vary: 0.01, snow: 0.4 }).lathe([[0.038, 0], [0.05, 0.07], [0.044, 0.07], [0.04, 0.055], [0, 0.055]], 11); for (let k = 0; k < 3; k++) fish(b, (k - 1) * 0.02, 0.062, 0, k, 0.6, CATCH[k]); });
    }));
  },
  decor: (b: Builder): void => {
    // Un parasol et son pliant, pour qui compte les poissons.
    const p = ring(-0.52, 0.63);
    b.move(p[0], 0.03, p[2], () => {
      b.roll(-0.1, () => parasol(b, 0.13, 0.36, (k) => void b.use(k % 2 ? SHELLAC : MUSTARD, { vary: 0, snow: 0.8, sway: 0.004 })));
      b.use(TEAK, { vary: 0.03, snow: 0.4 }).move(0.1, 0, 0.03, () => { b.move(0, 0.07, 0, () => b.box(0.07, 0.01, 0.07, { bevel: 0 })); for (const s of [-1, 1]) bar(b, [s * 0.03, 0, -0.03], [s * 0.03, 0.07, 0.03], 0.008, 0.008, [1, 0, 0]); });
    });
    gull(b, add(ring(-1.92, 0.625), [0.09, 0.274, 0.09]), 0.6, 0.85);
    starfish(b, ...ring(0.03, 0.66, 0.038), 0.042);
  },
};

const GARDENS = [[0.92, 1.72], [1.86, 2.72], [-2.72, -1.86], [-1.72, -0.92]] as const;
const field6 = {
  ao: 0.6,
  base: (b: Builder): void => {
    beach(b, (a) => 0.76 + 0.015 * Math.sin(a * 3 + 1), { tufts: 5, bits: 9, clear: (a) => a > 0.85 && a < 5.4 });
    for (const r of [0.292, 0.492]) b.use(GOLD, { glow: 1, vary: 0, snow: 0.7 }).lathe([[r + 0.006, 0.034], [r + 0.004, 0.0405], [r - 0.004, 0.0405], [r - 0.006, 0.034]], 32);
    // Les jardins d'algues : des bassins de nacre en croissant.
    for (const [a0, a1] of GARDENS) {
      nacre(b, mix(NACRE, BLUSHED, 0.25));
      sector(b, 0.52, 0.735, a0, a1, 0.085, 6);
      pool(b, 0.543, 0.712, a0 + 0.035, a1 - 0.035, 0.0885, 6, '#63c3bf', 1);
    }
  },
  walls: (b: Builder): void => {
    // Les algues, un bassin par couleur : jade, pourpre, ambre.
    for (const [g, [a0, a1]] of GARDENS.entries()) for (let k = 0; k < 9; k++) {
      const p = ring(lerp(a0 + 0.08, a1 - 0.08, (k + 0.5) / 9), 0.59 + (k % 3) * 0.04, 0.086);
      const h = 0.17 + ((k * 5) % 4) * 0.035 + (g === 1 || g === 2 ? 0.09 : 0);
      const tone = [['#3fae8c', '#6cc7a0'], ['#b06aa8', '#cf92bf'], ['#e0a04c', '#efc06a'], ['#3fae8c', '#6cc7a0']][g][k % 2];
      kelp(b, p, [p[0] + Math.sin(k * 2.2) * 0.03, h + 0.086, p[2] + Math.cos(k * 1.7) * 0.03], 0.024, tone, 0.02, 5, k * 1.1);
      if (k % 3 === 1) b.use(mix(tone, '#ffffff', 0.4), { glow: 1, vary: 0, snow: 0.3 }).move(p[0] + 0.01, h * 0.75 + 0.086, p[2] + 0.02, () => b.ball(0.016, 0.018, 0.016, { detail: 0 }));
    }
  },
  roof: (b: Builder): void => {
    // Le grand mât de corail blanc, l'anneau rayé d'où tombent les guirlandes.
    limb(b.use('#f0dfd0', { vary: 0.02, snow: 0.5 }), [[0, 0, 0], [0.02, 0.3, 0], [-0.015, 0.62, 0], [0.01, 0.95, 0], [0, 1.18, 0]], [0.04, 0.03, 0.026, 0.02, 0.012], 7, [0, 0, 1]);
    pearl(b, 0, 1.215, 0, 0.045);
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).lathe([[0.012, 1.13], [0.04, 1.155], [0.046, 1.185]], 9);
    const rim = (q: number, r: number, y: number): Vec3 => ring(q * TAU, r, y + Math.sin(q * TAU + 0.6) * 0.03);
    for (let k = 0; k < 20; k++) {
      const [p, q] = [k / 20, (k + 1) / 20];
      const quad = [rim(p, 0.25, 0.83), rim(q, 0.25, 0.83), rim(q, 0.235, 0.895), rim(p, 0.235, 0.895)];
      if (k % 2) cream(b, 0); else team(b, 0);
      b.face(quad).face([...quad].reverse(), 0.8);
    }
    for (const [r, y] of [[0.252, 0.828], [0.236, 0.898]]) b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(seq(20).map((f) => rim(f, r, y)), 0.0065, 4);
    for (let k = 0; k < 5; k++) rope(b, [rim((k + 0.3) / 5, 0.236, 0.898), [0, 1.13, 0]], 0.0045, GOLD);
    for (let k = 0; k < 10; k++) { const e = rim((k + 0.5) / 10, 0.243, 0.835); kelp(b, [e[0] * 0.5, 0.092, e[2] * 0.5], e, 0.026, ['#3fae8c', '#cf92bf', '#6cc7a0', '#efc06a', '#3f9aa0'][k % 5], 0.028, 7, -Math.atan2(e[0], e[2])); }
  },
  trade: (b: Builder): void => {
    // La vasque au pied du mât, et les bénitiers où mûrissent les perles.
    nacre(b);
    b.lathe([[0.17, 0.02], [0.25, 0.09], [0.258, 0.11], [0.236, 0.11], [0.22, 0.095]], 22);
    b.use('#8fe0d8', { glow: 1, vary: 0, snow: 0 }).lathe([[0.225, 0.1], [0, 0.102]], 16);
    for (const [a, r, s, open] of [[Math.PI, 0.62, 0.135, 1.0], [0.56, 0.6, 0.105, 0.95], [-0.56, 0.6, 0.105, 0.95]]) about(b, a, r, () => b.turn(a === Math.PI ? Math.PI : -a * 0.8, () => b.move(0, 0.08, -s, () => { clam(b, { r: s, deep: s * 0.42, open, nu: 18, nv: 3 }); pearl(b, 0, s * 0.02, s * 0.95, s * 0.36); })));
  },
  decor: (b: Builder): void => {
    for (const [a, r, h, c] of [[2.79, 0.65, 0.09, CORAL], [-2.79, 0.65, 0.09, '#e8b4c8'], [1.79, 0.64, 0.055, '#e8b4c8'], [-1.79, 0.64, 0.055, CORAL]] as const) coral(b, ring(a, r, 0.02), [Math.sin(a) * 0.2, 1, Math.cos(a) * 0.2], h, 0.02, 2, c);
    for (const [a, r, s] of [[0.24, 0.62, 0.028], [0.31, 0.67, 0.02], [-0.22, 0.65, 0.025]]) pearl(b, ...ring(a, r, 0.03 + s * 0.6), s, a > 0.3);
    starfish(b, ...ring(0.02, 0.6, 0.03), 0.05, '#f0b06a');
    scallop(b, ...ring(-0.36, 0.68, 0.028), 0.05, 0.4, PEARLY[1], 5);
  },
};

// ----------------------------------------------------------- le dépôt

/** Le pied d'un dépôt, celui de la prairie. */
const YARD = (a: number): number => 0.6 + 0.02 * Math.sin(a * 2 + 0.8);
/** L'auvent rayé et ses deux perches, à droite de tous les dépôts. */
function porch(b: Builder, x: number, w: number, back: Flat, front: Flat, n: number, post: (x: number, z: number) => void): void {
  for (const s of [-1, 1]) post(x + s * w * 0.51, front[1] - 0.025);
  b.move(x, 0, 0, () => awning(b, w, back, front, n, 1.08, 0.018));
}
/** Une plateforme de galets et de chaux, `w` par `d`, son dessus à `y`. */
function cobbled(b: Builder, w: number, d: number, y: number, top = '#e6dcc8'): void {
  b.use('#b7b0a2', { vary: 0.02, snow: 0.6 });
  loft(b, oblong(w, d, 0.05), [[0, -0.3], [0, y - 0.012]], false);
  b.use(top, { vary: 0.015, snow: 0.7 });
  loft(b, oblong(w, d, 0.05), [[0.004, y - 0.014], [-0.012, y]]);
  walls(b, w, d, (len) => { const n = Math.round(len / 0.11); for (let k = 0; k < n; k++) b.use(PEBBLES[Math.floor(b.random() * 6)], { vary: 0.05, snow: 0.6 }).move(((k + 0.5) / n - 0.5) * (len - 0.05), y * 0.45, 0.002, () => b.ball(0.057, y * 0.5, 0.024, { detail: 0 })); });
}

/** Bronze : un navire rond hissé sur des piles de chaux, la cale au-dessus de la marée. */
const store2 = (plain: Craft) => {
  const [cz, floor, rail] = [-0.13, 0.06, 0.79];
  const h = hull({ long: 1.12, beam: 0.52, deep: 0.31, sheer: 0.11, at: [0, rail, cz], afloat: true });
  return {
    base: (b: Builder): void => { beach(b, YARD, { tufts: 6, bits: 8 }); b.move(0, 0, -0.045, () => cobbled(b, 0.92, 0.6, floor)); },
    walls: (b: Builder): void => {
      for (const x of [-0.36, -0.12, 0.12, 0.36]) for (const z of [cz - 0.16, cz + 0.16]) {
        const y = h(0.5 + x / 1.12, z > cz ? -0.75 : 0.75)[1];
        b.use(LIME, { vary: 0.012, snow: 0.2 }).move(x, floor, z, () => b.lathe([[0.05, -0.02], [0.05, 0.03], [0.036, 0.04], [0.033, y - floor - 0.045], [0.052, y - floor - 0.03], [0.052, y - floor + 0.03]], 8));
        b.use(PATINA, { vary: 0.02, snow: 0.2 }).move(x, floor, z, () => b.lathe([[0.0385, 0.1], [0.0385, 0.15]], 8));
      }
      // Le berceau : un madrier en travers de chaque paire de piles.
      for (const x of [-0.36, -0.12, 0.12, 0.36]) b.use(salted(0.15), { vary: 0.04, snow: 0.3 }).move(x, h(0.5 + x / 1.12, 0)[1] - 0.05, cz, () => b.box(0.055, 0.045, 0.42, { bevel: 0 }));
      b.use(LIME, { vary: 0.012, snow: 0.2 }).move(0, floor - 0.02, cz - 0.17, () => b.box(0.8, 0.36, 0.035, { bevel: 0.006 }));
      for (const s of [1, -1]) {
        const side = flank(h, s, true);
        clinker(b, side, { rows: 5, cols: 9, paint: (k) => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.2 }) : b.use(salted((k % 2 ? 0.1 : 0.5) + b.random() * 0.45), { vary: 0.012, snow: 0.3 })) });
        frieze(b, part(side, 0.14, 0.86), 0.58, 0.86, 11, 0.03, 0.09);
        b.use(HEMP, { vary: 0.03, snow: 0.4 }).tube(seq(10).map((u) => over(side, lerp(0.13, 0.87, u), 0.87, 0.028)), 0.01, 4);
        b.use(salted(0.1), { vary: 0.03, snow: 0.7 }).tube(seq(10).map((f) => h(f, s)), 0.018, 5);
        onto(b, side, s > 0 ? 0.17 : 0.83, 0.66, () => eye(b, 0.058), 0.014);
      }
      limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.3 }), seq(10).map((f) => add(h(f, 0), [0, -0.018, 0])), 0.03, 6, [0, 0, 1]);
      const bow = h(1, 0);
      b.move(bow[0] - 0.03, bow[1] - 0.09, bow[2], () => b.roll(0.12, () => ram(b, 0.72)));
      limb(b.use(salted(0.2), { vary: 0.02, snow: 0.7 }), [add(bow, [-0.03, -0.05, 0]), add(bow, [0.02, 0.06, 0]), add(bow, [0.0, 0.15, 0])], [0.03, 0.026, 0.014], 6, [0, 0, 1]);
      swan(b, add(h(0, 0), [0, -0.1, 0]), 0.78, [0.12, -0.1, 0]);
    },
    roof: (b: Builder): void => {
      // Le pont, puis la tonnelle de paille tressée sur ses cerceaux.
      const plank = (f: number): readonly [number, number] => { const p = h(f, 1); return [p[0], Math.abs(p[2] - cz) * 0.93]; };
      for (let k = 0; k < 10; k++) { const [[x0, w0], [x1, w1], y] = [plank(0.08 + k * 0.084), plank(0.164 + k * 0.084), rail - 0.055]; b.use(salted(0.4 + b.random() * 0.4), { vary: 0.02, snow: 0.8 }).face([[x0, y, cz + w0], [x1, y, cz + w1], [x1, y, cz - w1], [x0, y, cz - w0]]); }
      const tilt: Spot = (u, v) => { const a = v * Math.PI; return [lerp(-0.2, 0.2, u), rail - 0.05 + Math.max(0, Math.sin(a)) ** 0.8 * 0.23, cz + Math.cos(a) * 0.17]; };
      shell(b, tilt, 5, 7, 0.016, (i, j) => void b.use((i + j) % 2 ? '#e2c987' : '#efdcab', { vary: 0.04, snow: 1 }), () => b.use('#a98d5c', { vary: 0.02, snow: 0 }));
      for (const u of [0, 0.5, 1]) b.use(salted(0.2), { vary: 0.03, snow: 0.6 }).tube(seq(9).map((v) => over(tilt, u, v, 0.012)), 0.013, 5);
      porch(b, 0.285, 0.46, [0.6, 0.02], [0.43, 0.38], 7, (x, z) => { spar(b, [x, -0.2, z], [x, 0.435, z], 0.017, 0.7); b.use(BRONZE, { glow: 1, vary: 0, snow: 0.2 }).move(x, 0.455, z, () => b.ball(0.022, 0.022, 0.022, { detail: 0 })); });
    },
    trade: (b: Builder): void => {
      plain.trade(b);
      // Des jarres jusque sur le pont, à la proue et à la poupe.
      for (const [x, z, s, c] of [[0.3, cz + 0.05, 1, '#c8703f'], [-0.3, cz + 0.05, 1, '#b5602f']] as const) jar(b, x, z, s, c, rail - 0.055);
    },
    decor: (b: Builder): void => { coil(b, -0.05, 0.03, 0.51, 0.05); starfish(b, -0.5, 0.03, 0.22, 0.045); gull(b, [0.02, rail + 0.19, cz], 0.5, 0.95); },
  };
};

/** Moyen Âge : la halle du port, son toit en carène, la grue en encorbellement et sa roue à écureuil. */
const store3 = (() => {
  const [w, d, z0, floor, eave, peak] = [0.84, 0.34, -0.165, 0.055, 0.5, 1.03];
  const front = z0 + d / 2;
  const [hx, y0, y1, y2] = [-0.15, 0.52, 0.9, 1.13];
  const beam = salted(0.02);
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.3 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, YARD, { tufts: 6, bits: 8 });
      b.move(0, 0, z0 + 0.02, () => cobbled(b, w + 0.06, d + 0.08, floor));
      // L'appontement de bois devant la halle.
      deck(b, -0.08, 0.36, 0.05, 0.45, 0.045, 8);
      for (const x of [-0.24, 0.08]) piles(b, [[x, 0.43]], 0.12, 0.026);
    },
    walls: (b: Builder): void => {
      b.move(0, 0, z0, () => walls(b, w, d, (len, side) => {
        if (side === 0) return;
        b.use(WASHED, { vary: 0.01, snow: 0.2 });
        plate(b, box(len, eave - floor, 0, floor), 0.004);
        b.face(box(len - 0.05, eave - floor, 0, floor).reverse().map(([x, y]): Vec3 => [x, y, -0.03]), 0.7);
        b.move(0, 0, 0.004, () => {
          for (let k = 0; k < 14; k++) b.use(PEBBLES[Math.floor(b.random() * 6)], { vary: 0.05, snow: 0.4 }).move(((k + 0.5) / 14 - 0.5) * len, floor + 0.03 + (k % 2) * 0.03, 0, () => b.ball(0.036, 0.03, 0.017, { detail: 0 }));
          siding(b, () => len / 2, floor + 0.1, eave, 5, board(b));
          if (side === 2) for (const x of [-0.22, 0.22]) b.move(x, floor + 0.2, 0.01, () => sash(b, 0.11, 0.13, { frame: FOAM, lit: x > 0, bars: [1, 1] }));
        });
        if (side % 2) { b.move(0, 0, 0.02, () => cheek(b, len + 0.05, eave, peak - 0.02, 7, board(b))); b.move(0, eave + 0.2, 0.03, () => porthole(b, 0.05, side === 1, beam)); }
      }));
      // Les poteaux et leurs courbes, taillées comme des membrures.
      const posts = [-0.39, -0.3, 0.02, 0.39];
      for (const [k, x] of posts.entries()) {
        spar(b, [x, 0, front - 0.01], [x, eave, front - 0.01], 0.024, 0.3, 7);
        for (const s of [-1, 1]) if (posts[k + s] !== undefined && Math.abs(posts[k + s] - x) > 0.2) limb(b.use(salted(0.15), { vary: 0.04, snow: 0.3 }), [[x + s * 0.01, eave - 0.2, front], [x + s * 0.04, eave - 0.1, front], [x + s * 0.13, eave - 0.03, front]], [0.012, 0.018, 0.014], 5, [0, 0, 1]);
      }
      b.use(beam, { vary: 0.04, snow: 0.3 }).move(0, eave - 0.035, front - 0.01, () => b.box(w + 0.04, 0.045, 0.055, { bevel: 0 }));
    },
    roof: (b: Builder): void => {
      b.move(0, 0, z0, () => {
        const roof = carene(0.95, 0.47, eave - 0.03, peak, 0.05, 0.04);
        for (const s of roof) {
          tiles(b, s, { rows: 7, wide: 0.088, tip: 0.08, under: '#8f8371', paint: glazed(b, SHAKES, 4) });
          for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.018, 4, [1, 0, 0]);
        }
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.16, -1.03, -0.6, 0, 0.6, 1.03, 1.16].map((q): Vec3 => [q * 0.475, peak + 0.012 + 0.04 * q * q + (Math.abs(q) > 1.1 ? 0.06 : 0), 0]), [0.012, 0.024, 0.028, 0.028, 0.028, 0.024, 0.012], 6, [0, 0, 1]);
      });
      // La maison de la grue : trois murs de planches qui avancent au-dessus du quai.
      b.move(hx, 0, 0, () => {
        const [cw, cd] = [0.25, 0.3];
        b.move(0, 0, 0.0, () => {
          b.use(WASHED, { vary: 0.01, snow: 0.2 });
          loft(b, oblong(cw, cd, 0.004), [[-0.02, y0 - 0.02], [0, y0], [0, y1]], false);
          walls(b, cw, cd, (len, side) => { if (side !== 2) siding(b, () => len / 2, y0, y1, 7, board(b), 0.009); if (side === 0) cheek(b, len, y1, y2, 4, board(b)); }, [0, 1, 3]);
          for (const s of [-1, 1]) for (const z of [-0.05, 0.12]) limb(b.use(beam, { vary: 0.04, snow: 0.3 }), [[s * 0.1, eave - 0.12, 0], [s * 0.1, eave - 0.04, z * 0.4 + 0.04], [s * 0.1, y0, z + 0.02]], 0.016, 4, [1, 0, 0]);
          // La baie du treuil, un fanal au-dessus.
          b.move(0, y0 + 0.06, cd / 2 + 0.01, () => { b.use(DARK, { vary: 0, snow: 0 }); plate(b, box(0.13, 0.2), 0.002); b.use(beam, { vary: 0.04, snow: 0.2 }); for (const s of [-1, 1]) b.move(s * 0.072, -0.01, 0, () => plate(b, box(0.02, 0.22), 0.014)); b.move(0, 0.2, 0, () => plate(b, box(0.17, 0.022), 0.018)); });
        });
        b.turn(Math.PI / 2, () => {
          const roof = carene(0.42, 0.34, y1 - 0.02, y2 + 0.02, 0.03, 0.02);
          for (const s of roof) { tiles(b, s, { rows: 4, wide: 0.075, tip: 0.08, under: '#8f8371', paint: ringed(b, SHAKES, [1, 2], [0]) }); for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.3, 0.6, 1].map((v) => over(s, u, v, 0.008)), 0.015, 4, [1, 0, 0]); }
          limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-0.24, -0.1, 0.1, 0.24].map((x): Vec3 => [x, y2 + 0.034 + x * x * 0.5, 0]), [0.018, 0.022, 0.022, 0.012], 6, [0, 0, 1]);
        });
      });
      porch(b, 0.285, 0.44, [0.5, 0.02], [0.39, 0.37], 7, (x, z) => spar(b, [x, -0.2, z + 0.01], [x, 0.4, z], 0.015, 0.4, 5));
    },
    trade: (b: Builder): void => {
      // La roue à écureuil, contre le flanc de la grue.
      b.move(hx + 0.215, 0.73, 0.05, () => {
        const [r, wide] = [0.165, 0.07];
        for (const z of [-1, 1]) { limb(b.use(salted(0.3), { vary: 0.04, snow: 0.5 }), seq(16).map((f): Vec3 => [Math.sin(f * TAU) * r, Math.cos(f * TAU) * r, (z * wide) / 2]), 0.013, 5, [0, 0, 1]); for (let k = 0; k < 4; k++) b.use(salted(0.5), { vary: 0.04, snow: 0.3 }).tube([[Math.sin(k * 0.785) * r, Math.cos(k * 0.785) * r, (z * wide) / 2], [-Math.sin(k * 0.785) * r, -Math.cos(k * 0.785) * r, (z * wide) / 2]], 0.008, 4); }
        for (let k = 0; k < 16; k++) { b.use(salted((k % 3) * 0.3 + 0.2), { vary: 0.03, snow: 0.5 }); b.roll((k / 16) * TAU, () => b.move(0, r, 0, () => b.box(0.052, 0.008, wide, { bevel: 0, middle: true }))); }
        b.use('#4a4542', { vary: 0, snow: 0.2 }).tube([[0, 0, -0.06], [0, 0, 0.06]], 0.02, 7);
      });
      // La volée, la poulie, un filet plein au bout de la corde.
      const tip: Vec3 = [hx, 0.96, 0.34];
      bar(b.use(beam, { vary: 0.03, snow: 0.6 }), [hx, 0.86, 0.1], tip, 0.036, 0.036, [1, 0, 0]);
      bar(b, [hx, 0.6, 0.16], [hx, 0.89, 0.27], 0.022, 0.022, [1, 0, 0]);
      b.use('#4a4542', { snow: 0.2 }).move(hx, tip[1] - 0.025, tip[2] - 0.01, () => b.roll(Math.PI / 2, () => b.move(0, -0.01, 0, () => b.lathe([[0.012, 0], [0.032, 0.002], [0.025, 0.01], [0.032, 0.018], [0.012, 0.02]], 10))));
      rope(b, [[hx, 0.94, 0.358], [hx, 0.47, 0.358]], 0.007);
      b.move(hx, 0.3, 0.355, () => { cask(b, 0.72); for (const s of [-1, 1]) { rope(b, [[s * 0.058, 0.09, 0], [0, 0.17, 0]], 0.006); rope(b, [[0, 0.09, s * 0.058], [0, 0.17, 0]], 0.006); } });
      logs(b, -0.5, 0.02, 0.08, 4, 3, 0.034, 0.26);
      // Sous la halle, les tonnes de harengs ; sous l'auvent, la marée du jour.
      for (const [x, z, s] of [[-0.3, -0.2, 1.1], [-0.13, -0.22, 1.2], [0.05, -0.2, 1.1], [0.24, -0.22, 1.2], [0.14, 0.0, 1]]) b.move(x, floor, z, () => cask(b, s));
      sack(b, 0.37, floor, -0.18, 1.1);
      sack(b, -0.03, floor, -0.06, 1);
      b.move(0.25, 0.03, 0.17, () => crate(b, 0.17, 0.1, 0.13, '#cdb48c', beam, () => iced(b, 0.17, 0.13)));
      b.move(0.42, 0.03, 0.18, () => b.turn(0.15, () => crate(b, 0.14, 0.1, 0.13, '#cdb48c', beam, () => iced(b, 0.14, 0.13, 2))));
      squared(b, 0.34, 0.022, 0.42, -0.35);
      basket(b, 0.16, 0.46, 0.95, '#39456b', 0.022);
    },
    decor: (b: Builder): void => { gull(b, [hx - 0.02, y2 + 0.03, 0.02], 0.7, 0.9); starfish(b, -0.49, 0.03, 0.02, 0.045); coil(b, 0.05, 0.047, 0.36, 0.045, 2); },
  };
})();

/** Industrie : trois hangars à bateaux peints de couleurs vives, serrés sur leur quai de brique. */
const store4 = (plain: Craft) => {
  const [w, d, z0, dock, eave, peak] = [0.86, 0.33, -0.185, 0.1, 0.47, 0.74];
  const front = z0 + d / 2;
  const bay = w / 3;
  const coats = ['#8fbfae', '#f0d58e', '#e2a08a'] as const;
  return {
    base: (b: Builder): void => {
      beach(b, YARD, { slab: '#d6cab4', lawn: 0.88, tufts: 5, bits: 7 });
      b.move(0, 0, -0.107, () => {
        b.use(BRICK, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w + 0.04, 0.495, 0.01), [[0, -0.3], [0, dock - 0.03]], false);
        walls(b, w + 0.04, 0.495, (len) => bricks(b, len - 0.03, 0.005, dock - 0.035, KILN, 0.75, 0.07, 0.03), [0, 1, 3]);
      });
      deck(b, 0, w + 0.06, -0.36, 0.145, dock, 10);
      piles(b, [[-0.44, 0.15], [-0.15, 0.16], [0.15, 0.16], [0.44, 0.15]], dock + 0.02, 0.024);
      for (let k = 0; k < 9; k++) b.use(salted(0.2 + (k % 3) * 0.2), { vary: 0.08, snow: 0.7 }).move(-0.44 + k * 0.074, 0.03, 0.33, () => b.box(0.032, 0.014, 0.17, { bevel: 0 }));
      for (const z of [0.285, 0.375]) b.use('#7d8a8c', { glow: 1, vary: 0.02, snow: 0.4 }).move(-0.145, 0.044, z, () => b.box(0.66, 0.012, 0.014, { bevel: 0 }));
    },
    walls: (b: Builder): void => {
      const coat = (c: string) => (k: number): void => void b.use(k % 2 ? c : mix(c, '#ffffff', 0.16), { vary: 0.012, snow: 0.2 });
      for (let k = 0; k < 3; k++) b.move((k - 1) * bay, 0, z0, () => {
        const c = coats[k];
        const half = (y: number): number => (y < eave ? bay / 2 : (bay / 2) * (1 - (y - eave) / (peak - eave)));
        // Le fond, puis le pignon au-dessus de la grande baie.
        for (const way of [1, -1]) b.turn(way > 0 ? 0 : Math.PI, () => b.move(0, 0, d / 2, () => {
          const y = way > 0 ? 0.42 : dock;
          b.use(c, { vary: 0.012, snow: 0.2 });
          const line: Flat[] = [[-bay / 2, y], [bay / 2, y], [bay / 2, eave], [0, peak], [-bay / 2, eave]];
          b.face(line.map(([p, q]): Vec3 => [p, q, 0])).face([...line].reverse().map(([p, q]): Vec3 => [p, q, -0.02]), 0.75);
          siding(b, half, y, eave, way > 0 ? 1 : 5, coat(c), 0.01);
          siding(b, half, eave, peak - 0.01, 5, coat(c), 0.01);
          if (way < 0) b.move(0, dock + 0.14, 0.01, () => sash(b, 0.1, 0.15, { frame: PAINT, lit: k === 1, bars: [1, 1] }));
        }));
        for (const s of [-1, 1]) b.use(PAINT, { vary: 0.01, snow: 0.2 }).move(s * (bay / 2 - 0.014), dock, d / 2 - 0.012, () => b.box(0.034, eave - dock, 0.034, { bevel: 0 }));
        b.use(PAINT, { vary: 0.01, snow: 0.2 }).move(0, 0.405, d / 2 + 0.008, () => b.box(bay - 0.02, 0.026, 0.026, { bevel: 0 }));
        // Une bouée, un œil-de-bœuf, une bouée.
        b.move(0, eave + 0.085, d / 2 + 0.014, () => (k === 1 ? porthole(b, 0.042, true, PAINT) : lifebuoy(b, 0.045)));
      });
      b.move(0, 0, z0, () => walls(b, w, d, (len) => { b.use(coats[0], { vary: 0.01, snow: 0.2 }); plate(b, box(len, eave - dock, 0, dock), 0.002); siding(b, () => len / 2, dock, eave, 7, coat(coats[0]), 0.011); b.face(box(len, eave - dock, 0, dock).reverse().map(([x, y]): Vec3 => [x, y, -0.02]), 0.7); b.move(0, dock + 0.15, 0.01, () => sash(b, 0.11, 0.16, { frame: PAINT, lit: true, bars: [1, 1] })); }, [1, 3]));
    },
    roof: (b: Builder): void => {
      for (let k = 0; k < 3; k++) {
        const x = (k - 1) * bay;
        const [a, c] = [front + 0.05, z0 - d / 2 - 0.03];
        for (const s of [1, -1]) {
          const [e, z1, z2] = [x + s * (bay / 2 + 0.004), s > 0 ? a : c, s > 0 ? c : a];
          const roof = pan([e, eave - 0.012, z1], [e, eave - 0.012, z2], [x, peak + 0.01, z2], [x, peak + 0.01, z1]);
          tiles(b, roof, { rows: 5, wide: 0.066, tip: 0.08, thick: 0.012, under: '#7d8c92', paint: ringed(b, ['#a9bcc2', '#b9cacd', '#9db0b8'], [2, 3], [1, 4]) });
          b.use(PAINT, { vary: 0.01, snow: 0.6 });
          bar(b, [e, eave - 0.004, a - 0.004], [x, peak + 0.022, a - 0.004], 0.014, 0.034, [0, 0, 1]);
        }
        b.use(PAINT, { vary: 0.01, snow: 0.8 }).tube([[x, peak + 0.022, c], [x, peak + 0.022, a + 0.006]], 0.013, 5);
        b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(x, peak + 0.03, a, () => b.lathe([[0.014, 0], [0.008, 0.025], [0.016, 0.045], [0, 0.07]], 6));
      }
      porch(b, 0.255, 0.46, [0.43, front + 0.015], [0.375, 0.225], 7, (x, z) => { b.use(IRON, { vary: 0.02, snow: 0.3 }).move(x, dock, z - 0.06, () => b.lathe([[0.02, 0], [0.018, 0.03], [0.009, 0.045], [0.009, 0.25], [0.018, 0.265]], 6)); });
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // L'ancre au mouillage, les bouées à repeindre, la mouette du faîte.
      b.move(-0.52, 0.015, 0.16, () => b.turn(0.7, () => b.pitch(-0.28, () => anchor(b, 0.52, () => b.use(NAVY, { vary: 0.03, snow: 0.4 })))));
      buoy(b, 0.5, 0.02, 0.24, 0.72, 0.2);
      gull(b, [0.287, peak + 0.036, -0.2], -0.5, 0.85);
    },
  };
};

/** Atome : un hangar à canots au profil de paquebot, deux cheminées, deux canots sous leurs bossoirs, l'ancre en enseigne. */
const store5 = (plain: Craft) => {
  const [cx, cz, floor, y1, y2] = [-0.045, -0.2, 0.06, 0.53, 0.58];
  const plan = oblong(0.86, 0.36, 0.178, 6);
  const uo = 0.168;
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.61 + 0.015 * Math.sin(a * 2 + 0.8), { slab: '#efe6d4', lawn: 0.88, tufts: 6, bits: 7 });
      b.use('#dfe8e4', { vary: 0.01, snow: 0.6 }).move(cx, 0, cz + 0.01, () => loft(b, plan, [[0.035, -0.25], [0.035, floor - 0.01], [0.025, floor]]));
    },
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        const wall = skirt(plan, floor, y1);
        shell(b, (u, v) => wall(lerp(uo, 1 - uo, u), clamp(v, 0, 1)), 24, 1, 0.022, () => b.use(PAINT, { vary: 0.006, snow: 0.2 }), () => b.use(mix(SEA, SHELLAC, 0.5), { vary: 0.01, snow: 0 }));
        const line = skirt(plan.map(([x, z]): Flat => [x * 1.012, z * 1.028]), 0, 1);
        const stripe = (lo: number, hi: number, paint: () => void): void => { paint(); for (let k = 0; k < 26; k++) { const [p, q] = [lerp(uo, 1 - uo, k / 26), lerp(uo, 1 - uo, (k + 1) / 26)]; const at = (u: number, y: number): Vec3 => { const e = line(u, 0); return [e[0], y, e[2]]; }; b.face([at(p, lo), at(q, lo), at(q, hi), at(p, hi)]); } };
        stripe(floor, floor + 0.05, () => b.use(NAVY, { vary: 0, snow: 0.1 }));
        stripe(y1 - 0.055, y1 - 0.03, () => team(b, 0));
        for (const u of [0.24, 0.31, 0.42, 0.5, 0.58, 0.69, 0.76]) onto(b, line, u, 0, () => b.move(0, 0.29, 0, () => porthole(b, 0.045, u === 0.31 || u === 0.58)), 0.002);
        // Les jambages arrondis de la grande porte, et les rayonnages.
        for (const u of [uo, 1 - uo]) { const p = wall(u, 0); b.use('#ffffff', { vary: 0, snow: 0.2 }).tube([[p[0], floor, p[2]], [p[0], y1, p[2]]], 0.019, 7); }
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        for (const y of [0.2, 0.36]) b.move(0, y, -0.05, () => b.box(0.6, 0.014, 0.12, { bevel: 0 }));
        for (const x of [-0.29, 0, 0.29]) b.tube([[x, floor, 0.005], [x, 0.44, 0.005]], 0.008, 4);
      });
    },
    roof: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        b.use('#ffffff', { vary: 0, snow: 0.6 });
        loft(b, plan, [[-0.01, y1 - 0.03], [0.012, y1 - 0.02], [0.06, y1], [0.06, y2 - 0.012], [0.05, y2]], false);
        b.face([...plan].reverse().map(([x, z]): Vec3 => [x * 0.97, y1 - 0.028, z * 0.94]), 0.7);
        b.use('#d9b98a', { vary: 0.02, snow: 0.9 }).face(plan.map(([x, z]): Vec3 => [x * 1.12, y2, z * 1.27]));
        const wall = skirt(plan, 0, 1);
        railing(b, wall, 0, 1, 24, y2, 0.08, { paint: () => void b.use('#ffffff', { vary: 0, snow: 0.3 }), rails: 2, r: 0.0055, inset: 0.038, fine: 1 });
        // La passerelle, puis les deux cheminées.
        const bridge = oblong(0.22, 0.2, 0.09, 5);
        b.move(0.2, 0, -0.02, () => {
          b.use(PAINT, { vary: 0.006, snow: 0.3 });
          loft(b, bridge, [[0, y2 - 0.01], [0, y2 + 0.15], [0.03, y2 + 0.155], [0.03, y2 + 0.172], [0.015, y2 + 0.18]]);
          const glass = skirt(bridge.map(([x, z]): Flat => [x * 1.02, z * 1.02]), y2 + 0.07, y2 + 0.135);
          for (let k = 0; k < 16; k++) { const lit = k % 5 === 1; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.02, snow: 0 }).face([glass(k / 16, 0), glass((k + 0.84) / 16, 0), glass((k + 0.84) / 16, 1), glass(k / 16, 1)]); }
          b.use('#ffffff', { vary: 0, snow: 0.4 }).tube([[0.02, y2 + 0.17, -0.02], [0.01, y2 + 0.56, -0.04]], [0.01, 0.006], 5).tube([[-0.06, y2 + 0.42, -0.03], [0.09, y2 + 0.42, -0.03]], 0.006, 4);
          b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0.01, y2 + 0.575, -0.04, () => b.ball(0.015, 0.015, 0.015, { detail: 0 }));
        });
        for (const x of [-0.24, -0.02]) b.move(x, y2, -0.04, () => b.roll(0.16, () => funnel(b, 0.072, 0.36, 0, 1.2)));
      });
      // L'auvent rayé, tendu sur deux portiques chromés.
      porch(b, 0.31, 0.5, [0.5, -0.02], [0.41, 0.33], 7, (x, z) => { b.use('#ffffff', { vary: 0, snow: 0.2 }); for (const s of [-1, 1]) b.tube([[x, 0.02, z], [x + s * 0.035, 0.405, z]], [0.007, 0.01], 5); });
    },
    trade: (b: Builder): void => {
      plain.trade(b);
      // Un canot pendu à ses bossoirs, au-dessus de la porte.
      b.move(-0.2, y2 + 0.03, cz + 0.27, () => b.turn(Math.PI / 2, () => {
        boat(b, { long: 0.34, beam: 0.12, deep: 0.06, sheer: 0.024, rows: 3, cols: 6, trim: TEAK, seats: [0.35, 0.6], paint: (k) => void (k === 2 ? team(b, 0) : b.use('#ffffff', { vary: 0, snow: 0.5 })) });
        for (const z of [-0.11, 0.11]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[-0.1, -0.04, z], [-0.1, 0.1, z], [-0.075, 0.16, z], [-0.01, 0.17, z], [0, 0.06, z]].map((p): Vec3 => [-p[0] - (p[0] === 0 ? 0 : 0.0), p[1], p[2]]), 0.008, 5);
      }));
    },
    decor: (b: Builder): void => {
      // L'enseigne : une ancre grande comme une porte, bordée d'ampoules.
      b.move(-0.47, 0, -0.03, () => {
        b.use('#ffffff', { vary: 0, snow: 0.4 });
        for (const x of [-0.04, 0.04]) b.tube([[x, -0.1, 0], [x * 0.5, 0.78, 0]], 0.012, 6);
        b.move(0, 0.72, 0.02, () => { anchor(b, 1.0, () => team(b, 0)); for (let k = 0; k < 9; k++) { const a = lerp(-1.1, 1.1, k / 8); b.use('#ffd98a', { glow: 2, snow: 0, vary: 0 }).move(Math.sin(a) * 0.19, 0.2 - Math.cos(a) * 0.19, 0.026, () => b.ball(0.011, 0.011, 0.011, { detail: 0 })); } });
      });
      gull(b, [0.42, y2 + 0.057, cz + 0.14], 0.4, 0.85);
      starfish(b, -0.12, 0.04, 0.5, 0.045);
    },
  };
};

/** Une caisse ronde de nacre, son cercle d'or ou du joueur. */
function drumlet(b: Builder, x: number, y: number, z: number, s = 1, own = false): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#e6cdb9', { vary: 0.03, snow: 0.1 }).lathe([[0.05, 0], [0.056, 0.04], [0.052, 0.078]], 10);
    b.use(own ? WHITE : NACRE, { tint: own ? 1 : 0, vary: 0, snow: 0.5 }).lathe([[0.0565, 0.026], [0.0565, 0.052]], 10);
    nacre(b);
    b.lathe([[0.059, 0.074], [0.059, 0.09], [0.031, 0.1]], 10);
    b.use(own ? WHITE : GOLD, { tint: own ? 1 : 0, glow: own ? 0 : 1, vary: 0, snow: 0.4 }).lathe([[0.031, 0.099], [0, 0.107]], 8);
  }));
}
/** Un drone en étoile de mer : cinq bras, une perle au milieu, qui descend sa caisse. */
function starDrone(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    for (let k = 0; k < 5; k++) b.turn((k / 5) * TAU, () => {
      nacre(b, k % 2 ? CORAL : '#f7c4ae');
      b.face([[-0.034, 0.012, 0.034], [0, 0.004, 0.13], [0, 0.034, 0.03]]).face([[0, 0.034, 0.03], [0, 0.004, 0.13], [0.034, 0.012, 0.034]]).face([[0.034, 0.012, 0.034], [0, 0.004, 0.13], [-0.034, 0.012, 0.034]], 0.8);
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0, 0.006, 0.13, () => b.ball(0.012, 0.012, 0.012, { detail: 0 }));
    });
    nacre(b);
    b.ball(0.05, 0.03, 0.05, { detail: 1 });
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.5 }).move(0, 0.024, 0, () => b.lathe([[0.034, 0], [0.022, 0.014], [0, 0.018]], 10));
  });
}
/** Étoiles : deux bénitiers géants, entrouverts sur leurs caisses rondes. */
const store6 = (() => {
  const lift = 0.13;
  const bands = (b: Builder) => (i: number, j: number): void => { if (j === 4) { if ((i >> 1) % 2) cream(b, 0); else team(b, 0); } else nacre(b, mix(j % 2 ? BLUSHED : '#f7dccf', NACRE, (i >> 1) % 2 ? 0.5 : 0)); };
  return {
    base: (b: Builder): void => {
      beach(b, YARD, { tufts: 5, bits: 7 });
      for (const [x, z] of [[-0.36, -0.02], [-0.42, -0.26], [-0.14, 0.04], [0.14, 0.03], [0.4, -0.05], [0.42, -0.3], [0.0, -0.42], [-0.22, -0.4]]) coral(b, [x, -0.12, z], [x * 0.5, 1, 0.1], 0.1, 0.03, 1);
      // Le parvis de nacre.
      b.move(0.0, 0, 0.12, () => b.size(1, 1, 0.8, () => { nacre(b, '#f4e7dc'); b.lathe([[0.44, -0.2], [0.44, 0.03], [0.42, 0.042], [0, 0.044]], 30); }));
    },
    walls: (b: Builder): void => {
      // Le grand, à gauche ; le petit, à droite, plus haut perché.
      b.move(-0.13, lift + 0.1, -0.49, () => b.turn(-0.1, () => clam(b, { r: 0.315, deep: 0.155, open: 1.05, ribs: 4, nu: 30, nv: 5, out: bands(b), inside: (_, j) => nacre(b, j > 3 ? '#c9b4de' : j > 1 ? LILAC : NACRE) })));
      b.move(0.31, lift + 0.18, -0.44, () => b.turn(0.42, () => clam(b, { r: 0.2, deep: 0.1, open: 0.85, ribs: 3, nu: 22, nv: 5, out: bands(b), inside: (_, j) => nacre(b, j > 3 ? '#c9b4de' : j > 1 ? LILAC : NACRE) })));
      for (const [x, z] of [[-0.24, -0.24], [-0.02, -0.24], [-0.13, -0.07]]) b.use('#f0dfd0', { vary: 0.02, snow: 0.4 }).tube([[x, -0.1, z], [x * 1.02, 0.05, z], [x, 0.125, z]], [0.04, 0.03, 0.042], 6);
      for (const [x, z] of [[0.3, -0.35], [0.38, -0.22], [0.24, -0.2]]) b.use('#f0dfd0', { vary: 0.02, snow: 0.4 }).tube([[x, -0.1, z], [x * 1.02, 0.12, z], [x, 0.24, z]], [0.03, 0.022, 0.03], 6);
    },
    roof: (b: Builder): void => {
      // Une perle qui éclaire chaque coquille, l'auvent rayé sur ses mâts de corail.
      pearl(b, -0.13, lift + 0.17, -0.44, 0.045);
      pearl(b, 0.29, lift + 0.24, -0.4, 0.032);
      porch(b, 0.31, 0.45, [0.5, 0.0], [0.38, 0.35], 7, (x, z) => { b.use('#f0dfd0', { vary: 0.02, snow: 0.4 }).tube([[x, -0.1, z - 0.02], [x + 0.012, 0.2, z - 0.01], [x, 0.39, z + 0.02]], [0.018, 0.014, 0.01], 6); });
    },
    trade: (b: Builder): void => {
      for (const [x, y, z, s, own] of [[-0.28, 0.115, -0.2, 1.15, 0], [-0.13, 0.095, -0.13, 1.2, 1], [0.02, 0.115, -0.2, 1.1, 0], [-0.2, 0.1, -0.3, 1.2, 0], [-0.05, 0.1, -0.31, 1.2, 1], [-0.13, 0.225, -0.22, 1.1, 0], [0.27, 0.23, -0.25, 1, 1], [0.38, 0.235, -0.28, 0.95, 0], [0.34, 0.325, -0.27, 0.8, 0]] as const) drumlet(b, x, y, z, s, !!own);
      b.move(0.26, 0.8, 0.02, () => b.roll(0.08, () => { starDrone(b, 1.15); b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube([[0, -0.01, 0], [0.004, -0.09, 0]], 0.004, 3); drumlet(b, 0.004, -0.18, 0, 0.9, true); }));
      // Le bois flotté dans son berceau de nacre, les pierres dans une coquille.
      logs(b, -0.46, 0.055, 0.12, 4, 3, 0.034, 0.24, ['#cbb394', '#dcc7a8'], '#f6e6c8');
      nacre(b, BLUSHED);
      for (const z of [0.16, 0.31]) b.tube([[-0.54, 0.115, z], [-0.502, 0.05, z], [-0.36, 0.034, z], [-0.218, 0.05, z], [-0.18, 0.115, z]], [0.004, 0.014, 0.014, 0.014, 0.004], 6);
      b.move(0.33, 0.05, 0.28, () => shell(b, valve(0.13, 0.05, 4, 0.012), 20, 3, 0.01, () => nacre(b, BLUSHED), (i) => nacre(b, i % 2 ? NACRE : '#f8e3da'), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 })));
      heap(b, 0.33, 0.4, 0.08, 10, 0.045, ['#cfd6d6', '#e7ded4', '#b7c3c8'], 0.03);
      drumlet(b, 0.22, 0.046, 0.15, 1.3);
      drumlet(b, 0.38, 0.04, 0.16, 1.2, true);
      drumlet(b, 0.22, 0.185, 0.15, 1.05, true);
    },
    decor: (b: Builder): void => {
      coral(b, [-0.5, 0.01, -0.18], [-0.2, 1, 0.1], 0.08, 0.022, 2, '#e8b4c8');
      for (const [x, z, r] of [[-0.02, 0.5, 0.026], [0.05, 0.53, 0.018]]) pearl(b, x, 0.03 + r * 0.6, z, r, x < 0);
      starfish(b, -0.14, 0.05, 0.36, 0.05, '#f0b06a');
    },
  };
})();

// ---------------------------------------------------------- l'atelier

/** Un établi : un plateau épais, quatre pieds. */
function bench(b: Builder, w: number, d: number, h: number, top: string, leg: string): void {
  b.use(leg, { vary: 0.05, snow: 0.2 });
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.move(s * (w / 2 - 0.03), -0.05, q * (d / 2 - 0.025), () => b.box(0.028, h + 0.03, 0.028, { bevel: 0 }));
  b.move(0, h * 0.35, 0, () => b.box(w - 0.06, 0.012, d - 0.05, { bevel: 0 }));
  b.use(top, { vary: 0.03, snow: 0.3 }).move(0, h - 0.03, 0, () => b.box(w, 0.032, d, { bevel: 0.004 }));
}
/** Un maillet de calfat, le manche le long de y, la tête cerclée en travers. */
function mallet(b: Builder, long: number, s: number, head = '#c79a66', ringTone = '#6b7075', own = false): void {
  b.use(salted(0.7), { vary: 0.03, snow: 0.4 }).tube([[0, -0.06 * s, 0], [0, long + 0.05 * s, 0]], [0.014 * s, 0.012 * s], 7);
  if (own) for (const y of [0.3, 0.52]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, long * y, 0, () => b.lathe([[0.013 * s, 0], [0.0175 * s, 0.002], [0.0175 * s, 0.028 * s], [0.013 * s, 0.03 * s]], 8));
  b.move(0, long, 0, () => b.roll(Math.PI / 2, () => b.move(0, -0.1 * s, 0, () => {
    b.use(head, { vary: 0.03, snow: 0.6 }).lathe([[0, 0], [0.04 * s, 0], [0.045 * s, 0.05 * s], [0.036 * s, 0.1 * s], [0.045 * s, 0.15 * s], [0.04 * s, 0.2 * s], [0, 0.2 * s]], 10);
    b.use(ringTone, { glow: 1, vary: 0.02, snow: 0.4 });
    for (const y of [0.012, 0.162]) b.lathe([[0.041 * s, y * s], [0.048 * s, (y + 0.003) * s], [0.048 * s, (y + 0.023) * s], [0.041 * s, (y + 0.026) * s]], 10);
  })));
}
/** Une hélice de navire, face à +z. */
function propeller(b: Builder, r: number, n = 4, tone = '#dca650'): void {
  b.use(tone, { glow: 1, vary: 0.03, snow: 0.4 });
  for (let k = 0; k < n; k++) b.roll((k / n) * TAU + 0.3, () => b.move(0, r * 0.12, 0, () => b.turn(0.55, () => b.slab([[-0.09 * r, 0], [0.09 * r, 0], [0.3 * r, 0.3 * r], [0.36 * r, 0.58 * r], [0.22 * r, 0.82 * r], [-0.02 * r, 0.88 * r], [-0.24 * r, 0.72 * r], [-0.28 * r, 0.42 * r]], 0.03 * r + 0.008))));
  b.pitch(Math.PI / 2, () => b.lathe([[0, -0.1 * r], [0.17 * r, -0.1 * r], [0.2 * r, 0.02 * r], [0.15 * r, 0.16 * r], [0, 0.3 * r]], 10));
}
/** La plage d'un métier. */
const workshopBeach = (a: number): number => 0.705 + 0.02 * Math.sin(a * 3 + 0.4);

/** Bronze : le charpentier de marine habite l'ouvrage, une coque retournée dont la moitié attend encore ses planches. */
const workshop2 = (() => {
  const h = hull({ long: 1.22, beam: 0.84, deep: 0.55, sheer: 0.1, at: [0, 0.46, -0.14] });
  return {
    base: (b: Builder): void => { beach(b, workshopBeach, { tufts: 7, bits: 9 }); b.move(-0.27, 0, -0.17, () => cobbled(b, 0.62, 0.56, 0.05)); },
    walls: (b: Builder): void => {
      b.move(-0.27, 0, -0.2, () => { b.use(LIME, { vary: 0.012, snow: 0.2 }).size(0.27, 1, 0.26, () => b.lathe([[1, 0.02], [0.985, 0.25], [1, 0.56]], 20)); b.use(PATINA, { vary: 0.02, snow: 0.1 }).size(0.27, 1, 0.26, () => b.lathe([[1.012, 0.06], [1.012, 0.1]], 20)); });
      for (const s of [-1, 1]) for (const f of [0.1, 0.24, 0.5, 0.7, 0.9]) { if (s > 0 && f < 0.3 && f > 0.2) continue; const p = h(f, s); spar(b, [p[0] * 1.02, -0.25, p[2] - s * 0.01], [p[0], p[1] + 0.03, p[2] - s * 0.02], 0.024); }
      // Un mur de fond bas derrière l'établi, en planches.
      b.move(0.24, 0, -0.44, () => b.turn(Math.PI, () => { b.use(salted(0.4), { vary: 0.03, snow: 0.2 }); plate(b, box(0.5, 0.38), 0.012); siding(b, () => 0.25, 0.02, 0.38, 4, () => void b.use(salted(b.random()), { vary: 0.02, snow: 0.2 })); b.face(box(0.5, 0.38).reverse().map(([x, y]): Vec3 => [x, y, 0])); }));
    },
    roof: (b: Builder): void => {
      const cut = 0.53;
      for (const s of [1, -1]) {
        const side = flank(h, s);
        const half = (f0: number, f1: number): Spot => (s > 0 ? part(side, f0, f1) : part(side, 1 - f1, 1 - f0));
        const coat = (k: number): void => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.7 }) : b.use(salted((k % 2 ? 0.05 : 0.5) + b.random() * 0.45), { vary: 0.012, snow: 0.9 }));
        clinker(b, half(0, cut), { rows: 7, cols: 7, paint: coat });
        // Des planches déjà clouées plus loin que les autres.
        clinker(b, half(cut, 0.7), { rows: 1, cols: 2, from: 0, to: 0.142, under: null, paint: () => coat(0) });
        clinker(b, half(cut, 0.8), { rows: 1, cols: 3, from: 0.142, to: 0.285, under: null, paint: () => coat(2) });
        clinker(b, half(cut, 0.64), { rows: 1, cols: 2, from: 0.572, to: 0.715, under: null, paint: () => coat(1) });
        frieze(b, half(0.12, cut), 0.45, 0.78, 6, 0.03, 0.09);
        b.use(salted(0.1), { vary: 0.03, snow: 0.6 }).tube(seq(10).map((f) => h(f, s)), 0.02, 5);
        for (const v of [0.4, 0.7]) b.use(salted(0.9), { vary: 0.03, snow: 0.6 }).tube(seq(6).map((f) => { const g = lerp(cut - 0.02, 0.97, f); return over(side, s > 0 ? g : 1 - g, v, 0.004); }), 0.011, 4);
      }
      // Les membrures nues, claires comme du bois frais.
      for (const f of [0.56, 0.645, 0.73, 0.815, 0.9]) limb(b.use(mix('#e6c48e', salted(0.9), b.random() * 0.5), { vary: 0.03, snow: 0.6 }), [-1, -0.9, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.9, 1].map((s) => add(h(f, s), [0, -0.012, 0])), 0.02, 5, [1, 0, 0]);
      limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.9 }), seq(10).map((f) => add(h(f, 0), [0, 0.022, 0])), 0.032, 6, [0, 0, 1]);
      // La grande doloire de bronze, plantée dans la quille.
      b.move(0.06, 1.02, -0.14, () => b.roll(-0.3, () => {
        spar(b, [0, -0.06, 0], [0, 0.5, 0], 0.024, 0.8, 7);
        for (const y of [0.13, 0.24]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, y, 0, () => b.lathe([[0.025, 0], [0.033, 0.004], [0.033, 0.04], [0.025, 0.044]], 8));
        b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.5 }).move(0.01, 0.41, 0, () => { b.box(0.13, 0.1, 0.07, { bevel: 0.01, middle: true }); b.slab([[0.03, -0.045], [0.15, -0.13], [0.185, -0.07], [0.196, 0], [0.185, 0.07], [0.15, 0.13], [0.03, 0.045]], 0.03); });
      }));
    },
    trade: (b: Builder): void => {
      b.move(-0.29, 0.05, 0.062, () => roundDoor(b, 0.118, { frame: PATINA, sill: '#cdc5b6', step: 0.1 }));
      // L'auvent et l'établi, sous les membrures.
      b.move(0.31, 0, 0, () => {
        for (const s of [-1, 1]) { spar(b, [s * 0.225, -0.2, 0.42], [s * 0.225, 0.49, 0.42], 0.017, 0.7); b.use(BRONZE, { glow: 1, vary: 0, snow: 0.2 }).move(s * 0.225, 0.51, 0.42, () => b.ball(0.022, 0.022, 0.022, { detail: 0 })); }
        awning(b, 0.44, [0.62, 0.2], [0.485, 0.42], 5, 1.06, 0.015);
        b.move(0, 0.02, 0.29, () => {
          bench(b, 0.42, 0.17, 0.2, '#e0bd86', salted(0.1));
          b.move(-0.15, 0.225, 0.03, () => b.turn(0.25, () => b.roll(-Math.PI / 2, () => mallet(b, 0.16, 0.62, '#c79a66', BRONZE))));
          for (let k = 0; k < 3; k++) b.use('#e0a24c', { glow: 1, vary: 0.05, snow: 0.2 }).move(0.09 + k * 0.038, 0.2145 + k * 0.0045, -0.03 + k * 0.022, () => b.turn(0.5, () => b.pitch(-Math.PI / 2, () => b.slab([[-0.013, -0.03], [0.013, -0.03], [0.03, 0.035], [-0.03, 0.035]], 0.014))));
        });
      });
      // Le bordé que l'on dégauchit sur ses tréteaux.
      b.move(-0.16, 0, 0.45, () => b.turn(-0.12, () => {
        for (const x of [-0.15, 0.15]) for (const q of [-1, 1]) spar(b, [x + q * 0.01, -0.06, q * 0.08], [x, 0.17, q * -0.015], 0.013, 0.2, 5);
        b.use('#ecc795', { vary: 0.03, snow: 0.4 }).move(0, 0.165, 0, () => b.box(0.56, 0.022, 0.07, { bevel: 0 }));
        b.move(0.1, 0.19, 0, () => b.roll(-0.5, () => mallet(b, 0.12, 0.5, '#a9794a', BRONZE)));
        for (let k = 0; k < 9; k++) b.use('#f2d6a6', { vary: 0.06, snow: 0.5 }).move(Math.sin(k * 2.4) * 0.17, 0.034, Math.cos(k * 2.4) * 0.07, () => b.turn(k, () => b.box(0.03, 0.006, 0.012, { bevel: 0 })));
      }));
      // La meule dans son bac.
      b.move(-0.54, 0, 0.27, () => b.turn(0.25, () => {
        for (const q of [-1, 1]) for (const s of [-1, 1]) spar(b, [s * 0.09, -0.06, q * 0.05], [s * 0.012, 0.18, q * 0.042], 0.012, 0.2, 4);
        b.move(0, 0.19, -0.03, () => b.pitch(Math.PI / 2, () => { b.use('#cfc6b6', { vary: 0.02, snow: 0.3 }).lathe([[0, 0], [0.112, 0], [0.112, 0.058], [0, 0.058]], 16); b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).lathe([[0.05, 0.058], [0.05, 0.064], [0, 0.065]], 10); }));
      }));
    },
    decor: (b: Builder): void => {
      // Des bordages neufs sous les membrures, une glène d'étoupe, la chèvre qui tient la proue.
      for (let k = 0; k < 6; k++) b.use(['#e6c48e', '#d8b27c'][k % 2], { vary: 0.05, snow: 0.6 }).move(0.33 + (k % 2) * 0.075, 0.03 + (k >> 1) * 0.022, -0.2, () => b.turn(0.05 * (k % 3), () => b.box(0.066, 0.018, 0.4, { bevel: 0 })));
      coil(b, 0.5, 0.03, 0.44, 0.055);
      jar(b, -0.6, 0.0, 1.0, TAR, 0.02);
      starfish(b, 0.12, 0.034, 0.56, 0.045);
      gull(b, add(h(0.92, 0), [0, 0.05, 0]), 0.8, 0.95);
    },
  };
})();

/** Moyen Âge : la guilde des voiliers, sa carène de bardeaux, une grande voile qui sèche. */
const workshop3 = (plain: Craft) => {
  const [cx, cz, w, d] = [0.07, -0.19, 0.7, 0.4];
  const [w2, d2, z2] = [0.78, 0.5, -0.16];
  const [low, eave, peak] = [0.36, 0.66, 1.17];
  const beam = salted(0.02);
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.3 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  return {
    base: (b: Builder): void => { beach(b, workshopBeach, { tufts: 7, bits: 9 }); b.move(cx, 0, cz + 0.02, () => cobbled(b, w + 0.1, d + 0.12, 0.045)); },
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        b.use(LIME, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0, 0.03], [0, low]], false);
        walls(b, w, d, (len, side) => { for (let k = 0; k < 13; k++) { const [x, y] = [((k + 0.5) / 13 - 0.5) * (len - 0.04), 0.07 + (k % 3) * 0.05]; if (side === 0 && Math.abs(x + 0.065) < 0.17) continue; b.use(PEBBLES[k % 6], { vary: 0.05, snow: 0.4 }).move(x, y, 0.002, () => b.ball(0.04, 0.03, 0.017, { detail: 0 })); } if (side === 2) for (const x of [-0.2, 0.2]) b.move(x, 0.15, 0.006, () => sash(b, 0.1, 0.13, { frame: FOAM, lit: x > 0, bars: [1, 1] })); });
      });
      b.move(cx, 0, z2, () => {
        b.use(WASHED, { vary: 0.01, snow: 0.2 });
        loft(b, oblong(w2, d2, 0.008), [[-0.04, low - 0.012], [0, low], [0, eave + 0.02]], false);
        walls(b, w2, d2, (len, side) => {
          b.use(beam, { vary: 0.05, snow: 0.3 });
          if (side !== 2) for (let k = 0; k < 7; k++) b.move(((k + 0.5) / 7 - 0.5) * len, low - 0.05, -0.04, () => plate(b, box(0.03, 0.05), 0.055));
          siding(b, () => len / 2, low, eave, 5, board(b));
          if (side % 2) { cheek(b, len, eave, peak - 0.03, 7, board(b)); b.move(0, eave + 0.16, 0.012, () => porthole(b, 0.05, side === 1, beam)); }
          for (const x of side === 0 ? [-0.24, -0.1, 0.24] : side === 2 ? [-0.2, 0.2] : []) b.move(x, low + 0.09, 0.012, () => sash(b, 0.1, 0.14, { frame: FOAM, lit: x < -0.2 || x > 0.2, bars: [1, 1] }));
        });
      });
    },
    roof: (b: Builder) => b.move(cx, 0, z2, () => {
      const roof = carene(0.93, 0.6, eave - 0.03, peak, 0.05, 0.045);
      for (const s of roof) {
        tiles(b, s, { rows: 7, wide: 0.088, tip: 0.08, under: '#8f8371', paint: glazed(b, SHAKES, 4) });
        limb(b.use(beam, { vary: 0.03, snow: 0.2 }), [over(s, 0.01, 0.5, -0.036), over(s, 0.99, 0.5, -0.036)], 0.028, 4, [0, 1, 0]);
        for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.018, 4, [1, 0, 0]);
      }
      limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.16, -1.03, -0.6, 0, 0.6, 1.03, 1.16].map((q): Vec3 => [q * 0.465, peak + 0.012 + 0.045 * q * q + (Math.abs(q) > 1.1 ? 0.06 : 0), 0]), [0.012, 0.024, 0.028, 0.028, 0.028, 0.024, 0.012], 6, [0, 0, 1]);
      b.move(0.2, peak + 0.01, 0, () => b.turn(0.1, () => b.roll(-0.3, () => mallet(b, 0.36, 1.95, '#c99a62', '#d9a441', true))));
    }),
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // La voile neuve, hissée à sécher contre le pignon.
      const [foot, head]: Vec3[] = [[-0.47, 0, -0.32], [-0.47, 1.3, -0.32]];
      spar(b, add(foot, [0, -0.25, 0]), head, 0.02, 0.5, 7);
      const [p, q]: Vec3[] = [[-0.7, 0.98, -0.12], [-0.425, 1.2, -0.38]];
      const sail: Spot = (u, v) => { const t = along(p, q, u); const f = along([-0.71, 0.5, -0.06], [-0.44, 0.56, -0.3], u); const m = along(f, t, v); const k = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9 + 0.2) * 0.07; return [m[0] - k * 0.4, m[1], m[2] + k]; };
      cloth(b, sail, 5, 5, (_, j) => (j === 3 ? team(b, 0.008) : cream(b, 0.008)), 0.008);
      spar(b, p, q, 0.012, 0.7, 5);
      rope(b, [head, add(q, [0, 0, 0])], 0.004);
      rope(b, [sail(0, 0), [-0.66, 0.05, 0.02]], 0.004);
      // Une barque retournée contre le flanc, les avirons, la glène.
      b.move(0.57, 0.02, -0.14, () => b.roll(0.22, () => { const h = hull({ long: 0.46, beam: 0.17, deep: 0.1, sheer: 0.03, at: [0, 0.05, 0], yaw: Math.PI / 2 }); for (const s of [1, -1]) clinker(b, flank(h, s), { rows: 3, cols: 5, lap: 0.008, run: 9 }); }));
      coil(b, 0.06, 0.03, 0.53, 0.05);
      starfish(b, -0.12, 0.034, 0.58, 0.045);
    },
  };
};

/** Industrie : le chantier naval, sa halle en berceau, le portique qui lève l'hélice de bronze. */
const workshop4 = (plain: Craft) => {
  const [w, d, cz, top] = [1.0, 0.48, -0.2, 0.52];
  const vaulted: Spot = (u, v) => { const a = clamp(v, -0.02, 1.02) * Math.PI; return [lerp(-0.53, 0.53, u), top - 0.01 + Math.sin(a) * 0.25, cz + Math.cos(a) * 0.275]; };
  const white = (b: Builder) => (k: number): void => void b.use(k % 2 ? PAINT : mix(PAINT, '#d9e4df', 0.35), { vary: 0.012, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, workshopBeach, { slab: '#d6cab4', lawn: 0.9, tufts: 6, bits: 7 });
      b.use(DRESSED, { vary: 0.02, snow: 0.5 }).move(0, 0, cz, () => loft(b, oblong(w + 0.06, d + 0.06, 0.01), [[0, -0.3], [0, 0.05], [-0.01, 0.06]]));
    },
    walls: (b: Builder): void => {
      b.move(0, 0, cz, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.006), [[0, 0.03], [0, 0.22]], false);
        b.use(PAINT, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.006), [[0, 0.22], [0, top + 0.01]], false);
        walls(b, w, d, (len, side) => {
          bricks(b, len - 0.03, 0.06, 0.13, KILN, 0.45, 0.062, 0.03);
          b.use(DRESSED, { vary: 0.02, snow: 0.4 });
          plate(b, box(len + 0.012, 0.022, 0, 0.21), 0.013);
          siding(b, () => len / 2 - 0.004, 0.232, top, 6, white(b), 0.009);
          b.use(FOAM, { vary: 0.02, snow: 0.2 });
          for (const s of [-1, 1]) plate(b, box(0.034, top - 0.232, s * (len / 2 - 0.012), 0.232), 0.014);
          for (const x of side === 0 ? [-0.4, -0.27, 0.16] : side === 2 ? [-0.33, -0.11, 0.11, 0.33] : [-0.11, 0.11]) b.move(x, 0.27, 0.01, () => sash(b, 0.1, 0.19, { frame: FOAM, lit: (Math.round(x * 100) + side) % 3 === 0, round: true, bars: [1, 2], edge: 0.014 }));
          // Les pignons : un éventail de verre sous le berceau.
          if (side % 2) {
            const n = 10;
            const at = (k: number, f: number): Vec3 => { const a = (k / n) * Math.PI; return [Math.cos(a) * 0.262 * f, top + Math.sin(a) * 0.236 * f, 0.004]; };
            for (let k = 0; k < n; k++) b.use((k + side) % 4 === 1 ? LAMP : GLASS, { glow: (k + side) % 4 === 1 ? 2 : 1, vary: 0.03, snow: 0 }).face([at(k, 0.12), at(k, 1), at(k + 1, 1), at(k + 1, 0.12)]);
            b.use(PAINT, { vary: 0, snow: 0.3 });
            for (let k = 0; k <= n; k++) b.tube([at(k, 0.1), at(k, 1)], 0.007, 3);
            plate(b, box(len + 0.03, 0.026, 0, top - 0.012), 0.02);
          }
        });
      });
    },
    roof: (b: Builder): void => {
      // Le berceau de tôle ondulée, un lanterneau le long du faîte.
      shell(b, vaulted, 16, 9, 0.018, (i, j) => (j === 1 || j === 7 ? (i % 2 ? b.use(CREAM, { vary: 0.02, snow: 0.9 }) : team(b, 0)) : b.use(i % 2 ? '#9fbcb8' : '#b4cdc8', { vary: 0.02, snow: 0.9 })), () => b.use('#7d8c92', { vary: 0, snow: 0 }), () => b.use(PAINT, { vary: 0, snow: 0.7 }));
      for (const u of [0, 0.5, 1]) b.use(PAINT, { vary: 0, snow: 0.7 }).tube(seq(9).map((v) => over(vaulted, u, v, 0.008)), 0.014, 4);
      b.move(0, top + 0.225, cz, () => { b.use(PAINT, { vary: 0, snow: 0.3 }).box(0.62, 0.05, 0.12, { bevel: 0 }); walls(b, 0.62, 0.12, (len, side) => { if (side % 2) return; for (let k = 0; k < 6; k++) b.use(k % 3 === 1 ? LAMP : GLASS, { glow: k % 3 === 1 ? 2 : 1, vary: 0.02, snow: 0 }).face(box(0.08, 0.028, ((k + 0.5) / 6 - 0.5) * len, 0.016).map(([x, y]): Vec3 => [x, y, 0.003])); }); b.use('#9fbcb8', { vary: 0.02, snow: 1 }).move(0, 0.05, 0, () => b.box(0.66, 0.016, 0.16, { bevel: 0.004 })); });
      // Le portique roulant, l'hélice au bout du palan.
      const [gx, gy, gz] = [0.585, 1.2, -0.12];
      b.use(IRON, { vary: 0.02, snow: 0.4 });
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) bar(b, [s * (gx + 0.03), -0.1, gz + q * 0.2], [s * gx, gy, gz + q * 0.025], 0.03, 0.026, [1, 0, 0]);
        for (const f of [0.3, 0.58, 0.8]) bar(b, [s * (gx + 0.03 * (1 - f)), gy * f, gz - 0.2 + 0.175 * f], [s * (gx + 0.03 * (1 - f)), gy * f, gz + 0.2 - 0.175 * f], 0.018, 0.018, [1, 0, 0]);
      }
      for (let k = 0; k < 14; k++) { if (k % 2) b.use(CREAM, { vary: 0, snow: 0.6 }); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 }); b.move(((k + 0.5) / 14 - 0.5) * (gx * 2 + 0.06), gy, gz, () => b.box((gx * 2 + 0.06) / 14, 0.062, 0.062, { bevel: 0, middle: true })); }
      b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(-0.04, gy + 0.045, gz, () => b.box(0.11, 0.05, 0.1, { bevel: 0.008, middle: true }));
      b.use('#5b6468', { vary: 0, snow: 0.2 }).tube([[-0.04, gy, gz + 0.05], [-0.04, 1.02, gz + 0.05]], 0.008, 4);
      b.move(-0.04, 0.965, gz + 0.07, () => b.pitch(-0.12, () => propeller(b, 0.21)));
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      gaslight(b, 0.12, 0.56, 0.32);
      buoy(b, -0.6, 0.02, 0.04, 0.72, 0.14);
      b.move(-0.2, 0.03, 0.53, () => b.turn(0.25, () => crate(b, 0.13, 0.09, 0.1)));
      b.move(-0.06, 0.03, 0.55, () => b.pitch(-Math.PI / 2, () => propeller(b, 0.075, 3)));
      b.move(0.63, 0.02, 0.06, () => b.turn(-0.6, () => b.pitch(-0.3, () => anchor(b, 0.5, () => b.use(NAVY, { vary: 0.03, snow: 0.4 })))));
    },
  };
};

/** Atome : le garage à canots, un toit de vagues, un canot d'acajou qui sort de révision. */
const workshop5 = (plain: Craft) => {
  const [zb, zf, floor, h] = [-0.47, -0.045, 0.05, 0.5];
  const plan = oblong(0.94, zf - zb, 0.14, 5);
  const mid = (zb + zf) / 2;
  // Une houle qui déferle vers la droite : raide devant la crête, longue derrière.
  const surf = (x: number): number => { const q = ((x % 1) + 1) % 1; return q < 0.72 ? (1 - Math.cos((q / 0.72) * Math.PI)) / 2 : (1 + Math.cos(((q - 0.72) / 0.28) * Math.PI)) / 2; };
  const swell: Spot = (u, v) => [lerp(-0.55, 0.55, u), h + 0.035 + surf(u * 4 + 0.18 * v) * 0.14 * (1 - 0.35 * v) + (1 - v) * 0.075, lerp(0.17, zb - 0.05, v)];
  const tones = ['#2f8c9c', '#3f9fae', '#55b3be', '#7accd2', '#ffffff', '#e6f5f4'];
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.705 + 0.01 * Math.sin(a * 3), { slab: '#efe6d4', lawn: 0.9, tufts: 7, bits: 8 });
      b.use('#dfe8e4', { vary: 0.01, snow: 0.6 }).move(0, 0, mid, () => loft(b, plan, [[0.03, -0.2], [0.03, floor - 0.008], [0.02, floor]]));
    },
    walls: (b: Builder): void => {
      b.move(0, 0, mid, () => {
        b.use(PAINT, { vary: 0.006, snow: 0.2 });
        loft(b, plan, [[0, floor - 0.01], [0, h + 0.05]]);
        const ringed2 = (y0: number, y1: number, paint: () => void): void => { const s = skirt(plan.map(([x, z]): Flat => [x * 1.008, z * 1.018]), y0, y1); for (let k = 0; k < 36; k++) { paint(); b.face([s(k / 36, 0), s((k + 1) / 36, 0), s((k + 1) / 36, 1), s(k / 36, 1)]); } };
        ringed2(floor, floor + 0.045, () => b.use(NAVY, { vary: 0, snow: 0.1 }));
        const wall = skirt(plan, 0, 1);
        for (const u of [0.2, 0.27, 0.4, 0.47, 0.54, 0.61, 0.74, 0.81]) onto(b, wall, u, 0, () => b.move(0, 0.3, 0, () => porthole(b, 0.046, u === 0.27 || u === 0.54 || u === 0.81)), 0.002);
        // De part et d'autre de la porte, de hauts panneaux de verre et de couleur.
        for (const [x, c] of [[-0.31, SEA], [-0.225, LAMP], [0.075, MINT], [0.16, SEA], [0.245, LAMP], [0.33, SEA]] as const) { b.move(x, 0, (zf - zb) / 2 + 0.004, () => { b.use(c, { glow: c === LAMP ? 2 : c === SEA ? 1 : 0, vary: 0.02, snow: 0 }); b.face(box(0.078, 0.36, 0, floor + 0.05).map(([p, q]): Vec3 => [p, q, 0])); b.use('#ffffff', { vary: 0, snow: 0.2 }); for (const s of [-1, 1]) bar(b, [s * 0.042, floor + 0.045, 0.003], [s * 0.042, floor + 0.415, 0.003], 0.01, 0.014); }); }
      });
      // Les mâts obliques qui portent la vague.
      b.use('#ffffff', { vary: 0, snow: 0.2 });
      for (const x of [-0.5, -0.17, 0.52]) b.tube([[x, 0, 0.11], [x + 0.02, h + 0.1, 0.13]], [0.009, 0.013], 5);
    },
    roof: (b: Builder): void => {
      shell(b, swell, 32, 4, 0.02, (i, j) => { const q = ((i + 0.5) / 32) * 4 + 0.03 * j; const k = Math.floor(((q % 1) + 1) % 1 * 8); if (j === 0) return (i >> 1) % 2 ? cream(b, 0) : team(b, 0); b.use(tones[[0, 0, 1, 2, 3, 4, 5, 1][k]], { vary: 0.015, snow: 0.8 }); }, () => b.use('#dff0ee', { vary: 0, snow: 0 }), () => b.use('#ffffff', { vary: 0, snow: 0.8 }));
      // Le mât des signaux : une antenne tournante, trois pavillons.
      b.move(0.36, 0, -0.38, () => {
        b.use('#ffffff', { vary: 0, snow: 0.4 }).tube([[0, 0.5, 0], [0, 1.24, 0]], [0.015, 0.008], 6).tube([[-0.1, 1.06, 0], [0.1, 1.06, 0]], 0.006, 4);
        b.move(0, 1.16, 0, () => b.turn(0.4, () => b.pitch(-0.2, () => { b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).box(0.17, 0.03, 0.02, { bevel: 0.005, middle: true }); })));
        for (const [k, c] of ['', MUSTARD, NAVY].entries()) for (const s of k ? [1] : [-1]) { const y = 1.03 - (k ? (k - 1) * 0.1 : 0); if (c) b.use(c, { vary: 0, snow: 0.3, sway: 0.02 }); else team(b, 0.02); const quad: Vec3[] = [[s * 0.085, y, 0], [s * 0.085, y - 0.08, 0], [s * 0.19, y - 0.085, 0.01], [s * 0.19, y - 0.005, 0.01]]; b.face(quad).face([...quad].reverse()); }
        // Les drisses, de la vergue au pied des pavillons.
        for (const [q, y] of [[-1, 0.945], [1, 0.845]]) b.use(HEMP, { vary: 0, snow: 0.2 }).tube([[q * 0.095, 1.06, 0], [q * 0.086, 1.03, 0], [q * 0.085, y, 0]], 0.004, 3);
        b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0, 1.26, 0, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
      });
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Le canot d'acajou sur son ber.
      b.move(-0.09, 0.075, 0.545, () => b.turn(Math.PI / 2 + 0.06, () => {
        for (const z of [-0.1, 0.1]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).move(0, -0.05, z, () => b.box(0.12, 0.05, 0.02, { bevel: 0 }));
        const h2 = boat(b, { long: 0.42, beam: 0.15, deep: 0.07, sheer: 0.018, rows: 3, cols: 6, trim: '#ffffff', seats: [], paint: (k) => void (k === 0 ? b.use('#ffffff', { vary: 0, snow: 0.3 }) : b.use(k % 2 ? '#a5562f' : '#b9683c', { vary: 0.03, snow: 0.4 })) });
        for (const s of [1, -1]) for (let k = 0; k < 6; k++) { if (k === 2 || k === 3) continue; const [p, q] = [h2(0.04 + k * 0.155, s), h2(0.04 + (k + 1) * 0.155, s)]; const quad: Vec3[] = [[0, 0.068, p[2]], [p[0], 0.063, p[2]], [q[0], 0.063, q[2]], [0, 0.068, q[2]]]; b.use('#c4754a', { vary: 0.03, snow: 0.6 }).face(p[0] > 0 || q[0] > 0 ? quad.reverse() : quad); }
        b.use(GLASS, { glow: 1, vary: 0, snow: 0 }).move(0, 0.066, 0.045, () => b.pitch(-0.5, () => b.box(0.11, 0.04, 0.006, { bevel: 0 })));
        b.use(SHELLAC, { vary: 0, snow: 0.3 }).move(0, 0.045, -0.05, () => b.box(0.1, 0.04, 0.03, { bevel: 0.006 }));
      }));
      b.move(-0.62, 0.03, -0.02, () => b.roll(0.1, () => parasol(b, 0.11, 0.34, (k) => void b.use(k % 2 ? SHELLAC : MUSTARD, { vary: 0, snow: 0.8, sway: 0.004 }))));
      b.move(0.53, 0.3, -0.17, () => b.turn(Math.PI / 2, () => b.move(0, 0, -0.045, () => lifebuoy(b, 0.055))));
      gull(b, [0.62, 0.03, 0.12], -0.5, 0.95);
    },
  };
};

/** Un nautile coupé en deux, la tranche vers +z : ses loges, ses cloisons, sa coquille zébrée. Le centre de la spire est à l'origine. */
function nautilus(b: Builder, R: number, wide: number, start: number, lit: (k: number) => boolean): void {
  const [k, n, turns] = [Math.log(2.8) / TAU, 26, 1.9];
  const rho = (t: number): number => R * Math.exp(-k * t);
  const at = (t: number, r: number, z: number): Vec3 => [Math.cos(start - t) * r, Math.sin(start - t) * r, z];
  const skin = (t: number, s: number): Vec3 => { const [o, i] = [rho(t), rho(t + TAU)]; return at(t, (o + i) / 2 + ((o - i) / 2) * Math.cos(Math.PI * s), -wide * (o / R) * Math.sin(Math.PI * s) - 0.002); };
  const steps = Math.round(n * turns);
  for (let q = 0; q < steps; q++) {
    const [t0, t1] = [(q / n) * TAU, ((q + 1) / n) * TAU];
    const [o0, o1, i0, i1] = [rho(t0), rho(t1), rho(t0 + TAU), rho(t1 + TAU)];
    const deep = (t: number): number => -0.2 * rho(t);
    for (let s = 0; s < 5; s++) {
      if (q > n && s > 2) continue;
      if (s < 2 && q > 5) { if ((q >> 1) % 2) team(b, 0); else cream(b, 0); } else nacre(b, mix(BLUSHED, NACRE, s % 2 ? 0.7 : 0.35));
      b.face([skin(t0, s / 5), skin(t1, s / 5), skin(t1, (s + 1) / 5), skin(t0, (s + 1) / 5)]);
    }
    // La tranche : la coquille épaisse, puis la loge en creux.
    if ((q >> 1) % 2 && q > 5) team(b, 0); else nacre(b, q > 5 ? CREAM : NACRE);
    b.face([at(t0, o0 * 0.9, 0), at(t1, o1 * 0.9, 0), at(t1, o1, 0), at(t0, o0, 0)]);
    nacre(b, '#fff8f0');
    b.face([at(t0, o0 * 0.9, deep(t0)), at(t1, o1 * 0.9, deep(t1)), at(t1, o1 * 0.9, 0), at(t0, o0 * 0.9, 0)].reverse(), 0.9);
    b.face([at(t0, i0, deep(t0)), at(t1, i1, deep(t1)), at(t1, i1, 0), at(t0, i0, 0)], 0.9);
    const cell = Math.floor((q - 6) / 2);
    if (q > 5 && lit(cell)) b.use('#ffdca0', { glow: 2, vary: 0, snow: 0 }); else nacre(b, q > 5 ? '#fff1e6' : mix(NACRE, BLUSHED, 0.5));
    b.face([at(t0, i0, deep(t0)), at(t1, i1, deep(t1)), at(t1, o1 * 0.9, deep(t1)), at(t0, o0 * 0.9, deep(t0))]);
    if (q > 5 && q % 2 === 0) {
      const wall = [at(t0, i0, deep(t0)), at(t0, o0 * 0.9, deep(t0)), at(t0, o0 * 0.9, 0), at(t0, i0, 0)];
      nacre(b);
      b.face(wall).face([...wall].reverse());
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).tube([at(t0, i0, 0), at(t0, o0 * 0.92, 0)], 0.006 + 0.012 * (o0 / R), 4);
    }
  }
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(seq(steps).map((f) => { const t = f * turns * TAU; return at(t, rho(t) * 0.9, 0.002); }), 0.008, 4);
  // La lèvre de la bouche.
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(seq(8).map((s) => skin(0, s)), 0.014, 5);
}
/** Étoiles : l'atelier loge dans un nautile ouvert, une loge par outil. */
const workshop6 = (plain: Craft) => ({
  base: (b: Builder): void => {
    beach(b, (a) => 0.705 + 0.012 * Math.sin(a * 4 + 1), { tufts: 6, bits: 8 });
    nacre(b, '#f4e7dc');
    b.move(0, 0, -0.08, () => b.lathe([[0.53, -0.2], [0.53, 0.04], [0.515, 0.056], [0.47, 0.058]], 30));
    b.use('#e9d3bd', { vary: 0.02, snow: 0.3 }).move(0, 0, -0.08, () => b.lathe([[0.48, 0.0575], [0, 0.06]], 26));
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(0, 0, -0.08, () => b.lathe([[0.485, 0.0565], [0.478, 0.0625], [0.468, 0.0625], [0.462, 0.058]], 30));
    for (let k = 0; k < 9; k++) { const a = 0.35 + k * 0.7; if (Math.cos(a) < 0.75) coral(b, add(ring(a, 0.55, -0.02), [0, 0, -0.08]), [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.3], 0.06, 0.022, 1, k % 2 ? CORAL : '#e8b4c8'); }
  },
  walls: (b: Builder) => b.move(-0.14, 0.58, -0.13, () => nautilus(b, 0.7, 0.32, 0.2, (k) => k % 2 === 1)),
  roof: (b: Builder): void => {
    pearl(b, -0.14, 0.58, -0.1, 0.05);
    // Deux bras de corail tiennent l'anneau.
    for (const s of [-1, 1]) {
      const arm = Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8) * 1.42; return [s * (0.345 + 0.18 * Math.cos(a) ** 0.6 - 0.02 * (1 - k / 8)), 0.02 + Math.sin(a) * 0.99, k * 0.0075]; });
      limb(b.use(CORAL, { vary: 0.02, snow: 0.4 }), arm, arm.map((_, k) => 0.034 - k * 0.0024), 7, [0, 0, 1]);
      for (const k of [2, 4, 6]) coral(b, arm[k], [s, 0.7, k % 4 ? 0.5 : -0.4], 0.06, 0.016, 1);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube([[s * 0.42, 1.0, 0.06], [s * 0.285, 1.0, 0.06]], 0.013, 6);
      pearl(b, s * 0.405, 1.0, 0.06, 0.036, false);
    }
  },
  trade: (b: Builder): void => plain.trade(b),
  decor: (b: Builder): void => {
    for (const [x, z, r] of [[-0.56, 0.3, 0.03], [-0.5, 0.36, 0.02], [0.57, 0.28, 0.028]]) pearl(b, x, 0.03 + r * 0.6, z, r, x > -0.52);
    for (let k = 0; k < 3; k++) { nacre(b, SHELLS[3]); b.move(0, 0.045 - k * 0.012, 0.47 + k * 0.06, () => b.size(1.5, 1, 0.55, () => b.lathe([[0.075, -0.04], [0.09 - k * 0.008, -0.002], [0.084 - k * 0.008, 0.005], [0, 0.007]], 12))); }
    starfish(b, -0.3, 0.034, 0.54, 0.05, '#f0b06a');
    scallop(b, 0.36, 0.034, 0.5, 0.05, -0.4, PEARLY[1], 5);
  },
});

// --------------------------------------------------------- la fonderie

const forgeBeach = (a: number): number => 0.67 + 0.02 * Math.sin(a * 3 + 2);
/** Le haut d'une cheminée : le noir, la braise que l'on voit d'en haut. */
function throat(b: Builder, r: number, y: number): void {
  b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, y, 0, () => b.lathe([[r, 0], [0, 0.012]], 12));
  for (let k = 0; k < 5; k++) b.use(k % 2 ? '#2b2422' : '#ffb347', { glow: k % 2 ? 0 : 2, snow: 0, vary: 0 }).move(Math.cos(k * 1.26) * r * 0.5, y + 0.012, Math.sin(k * 1.26) * r * 0.5, () => b.turn(k * 1.9, () => b.pitch(0.4, () => b.box(r * 0.42, r * 0.3, r * 0.34, { bevel: 0, middle: true, taper: 0.6 }))));
}
/** Des galets pris dans la chaux, tout autour d'un fût de rayon `r(y)`. */
function studded(b: Builder, r: (y: number) => number, y0: number, y1: number, n: number, s = 0.04): void {
  for (let k = 0; k < n; k++) { const [a, y] = [k * 2.4, lerp(y0, y1, (k + 0.5) / n)]; b.use(PEBBLES[(k * 5) % 6], { vary: 0.05, snow: 0.4 }).turn(a, () => b.move(0, y, r(y), () => b.ball(s, s * 0.78, s * 0.5, { detail: 0 }))); }
}

/** Bronze : le four à galets et à chaux, à l'abri du vent dans une barque plantée debout. */
const smelter2 = (plain: Craft) => {
  const [cx, cz] = [-0.11, -0.14];
  const body = (y: number): number => (y < 0.3 ? 0.325 - y * 0.12 : lerp(0.289, 0.17, clamp((y - 0.3) / 0.55, 0, 1) ** 0.8));
  const h = hull({ long: 1.62, beam: 0.8, deep: 0.3, sheer: 0.08, afloat: true });
  /** x devient la hauteur, le pont regarde +z. */
  const stand = (b: Builder, draw: () => void): void => void b.within([0, 0, 1, cx, 1, 0, 0, 0.63, 0, 1, 0, -0.16], draw);
  return {
    base: (b: Builder): void => { beach(b, forgeBeach, { tufts: 7, bits: 9 }); },
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        b.use('#a59d8f', { vary: 0.02, snow: 0.4 }).lathe([[0.335, -0.3], [0.325, 0], [0.289, 0.3]], 20);
        for (let r = 0; r < 4; r++) for (let k = 0; k < 17; k++) { const y = 0.03 + r * 0.076; b.use(PEBBLES[(k * 5 + r) % 6], { vary: 0.05, snow: 0.4 }).turn(((k + (r % 2) / 2) / 17) * TAU, () => b.move(0, y, body(y) - 0.012, () => b.ball(0.056, 0.042, 0.032, { detail: 0 }))); }
        b.use(LIME, { vary: 0.012, snow: 0.3 }).lathe([[0.29, 0.3], [0.283, 0.36], [0.235, 0.58], [0.19, 0.78], [0.17, 0.87]], 20, { rough: 0.012 });
        // La bande du joueur, ses dents de crème, entre deux cercles de bronze.
        b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[0.248, 0.545], [0.251, 0.547], [0.215, 0.7], [0.207, 0.702]], 20);
        for (let k = 0; k < 10; k++) b.use(CREAM, { vary: 0.02, snow: 0.2 }).turn(((k + 0.5) / 10) * TAU, () => b.face([[-0.042, 0.575, 0.2475], [0.042, 0.575, 0.2475], [0, 0.67, 0.2265]]));
        b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 });
        for (const [y, r] of [[0.525, 0.248], [0.705, 0.206]]) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.018, 0.006], [r + 0.016, 0.022], [r - 0.006, 0.028]], 20));
        // La gueule du haut, noire de suie.
        b.use('#6a5a50', { vary: 0.03, snow: 0.1 }).lathe([[0.172, 0.86], [0.16, 0.95], [0.175, 0.965], [0.172, 1.0], [0.135, 1.005], [0.115, 0.9]], 16, { rough: 0.02 });
        throat(b, 0.118, 0.93);
      });
    },
    roof: (b: Builder): void => stand(b, () => {
      // La barque debout, son creux tourné vers le four, l'éperon au ciel.
      for (const s of [1, -1]) {
        const side = flank(h, s, true);
        clinker(b, side, { rows: 5, cols: 12, under: '#a8967c', paint: (k) => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.2 }) : k === 4 ? team(b, 0) : b.use(salted((k % 2 ? 0.1 : 0.55) + b.random() * 0.4), { vary: 0.012, snow: 0.3 })) });
        b.use(salted(0.15), { vary: 0.03, snow: 0.4 }).tube(seq(12).map((f) => h(f, s)), 0.022, 5);
        onto(b, side, s > 0 ? 0.14 : 0.86, 0.6, () => eye(b, 0.05), 0.014);
      }
      limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.3 }), seq(12).map((f) => add(h(f, 0), [0, -0.02, 0])), 0.032, 6, [0, 0, 1]);
      // Les bancs, en travers, au-dessus de la fumée.
      for (const f of [0.74, 0.86]) { const p = h(f, 1); b.use(salted(0.75), { vary: 0.03, snow: 0.6 }).move(p[0], p[1] - 0.03, 0, () => b.box(0.05, 0.016, Math.abs(p[2]) * 1.9, { bevel: 0 })); }
      const bow = h(1, 0);
      b.move(bow[0] - 0.05, bow[1] - 0.045, 0, () => ram(b, 0.62));
    }),
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      jar(b, 0.46, 0.42, 1, '#c8703f', 0.025);
      oar(b, [0.33, 0.02, -0.36], [0.27, 0.62, -0.33], 0.012, PATINA);
      coil(b, -0.55, 0.03, 0.0, 0.055);
      starfish(b, 0.12, 0.034, 0.57, 0.042);
      gull(b, [-0.6, 0.03, 0.06], 0.9, 0.95);
    },
  };
};

/** Moyen Âge : la forge du moulin à marée, sa haute cheminée ronde de galets, l'étang retenu derrière ses planches. */
const smelter3 = (plain: Craft) => {
  const [cx, hz, w, d, eave, peak] = [0.08, -0.22, 0.72, 0.36, 0.4, 0.84];
  const beam = salted(0.02);
  const flue = (y: number): number => (y < 0.95 ? lerp(0.275, 0.135, clamp((y - 0.36) / 0.59, 0, 1) ** 0.75) : lerp(0.135, 0.115, (y - 0.95) / 0.55));
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.3 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, forgeBeach, { tufts: 6, bits: 8, clear: (a) => a > 3.6 && a < 4.6 });
      b.use('#e0d6c2', { vary: 0.02, snow: 0.6 }).move(cx, 0, 0.06, () => loft(b, oblong(0.6, 0.42, 0.03), [[0, -0.2], [0, 0.028], [-0.012, 0.038]]));
      // L'étang de marée, retenu par ses planches ; il passe sous la roue.
      pool(b, 0.32, 0.6, 3.72, 4.75, 0.05, 6, '#7fc6cb', 1);
      for (const [a0, a1, n] of [[3.68, 4.45, 9], [4.62, 4.8, 3]] as const) for (let k = 0; k <= n; k++) { const p = ring(lerp(a0, a1, k / n), 0.61); b.use(salted((k % 3) * 0.3 + 0.1), { vary: 0.04, snow: 0.5 }).move(p[0], -0.2, p[2], () => b.turn(lerp(a0, a1, k / n), () => b.box(0.056, 0.3 + (k % 2) * 0.025, 0.024, { bevel: 0 }))); }
    },
    walls: (b: Builder): void => {
      b.move(cx, 0, hz, () => {
        b.use(LIME, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0.025, -0.3], [0.025, 0.05], [0, 0.07], [0, eave]], false);
        walls(b, w, d, (len, side) => {
          for (let k = 0; k < 11; k++) b.use(PEBBLES[k % 6], { vary: 0.05, snow: 0.4 }).move(((k + 0.5) / 11 - 0.5) * (len - 0.04), 0.07 + (k % 2) * 0.05, 0.002, () => b.ball(0.044, 0.032, 0.018, { detail: 0 }));
          siding(b, () => len / 2, 0.19, eave, 4, board(b));
          if (side === 2) for (const x of [-0.2, 0.2]) b.move(x, 0.2, 0.01, () => sash(b, 0.1, 0.13, { frame: FOAM, lit: true, bars: [1, 1] }));
          if (side % 2) { cheek(b, len + 0.04, eave, peak - 0.02, 6, board(b)); b.move(0, eave + 0.13, 0.012, () => porthole(b, 0.045, true, beam)); }
        });
      });
      // La hotte : un massif de chaux, puis un fût rond qui monte comme un amer.
      b.move(cx, 0, 0, () => {
        b.use(LIME, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(0.52, 0.36, 0.05, 3), [[0.012, -0.2], [0.012, 0.05], [0, 0.06], [0, 0.36], [-0.03, 0.4]]);
        walls(b, 0.52, 0.36, (len, side) => { if (side === 2) return; for (let k = 0; k < 9; k++) { const [x, y] = [((k + 0.5) / 9 - 0.5) * (len - 0.08), 0.07 + ((k * 5) % 4) * 0.075]; if (side === 0 && Math.abs(x) < 0.2 && y < 0.32) continue; b.use(PEBBLES[(k * 5) % 6], { vary: 0.05, snow: 0.3 }).move(x, y, 0.002, () => b.ball(0.036, 0.028, 0.016, { detail: 0 })); } });
        b.move(0, 0, -0.06, () => {
          b.use(LIME, { vary: 0.015, snow: 0.3 }).lathe([0.36, 0.45, 0.56, 0.7, 0.95, 1.2, 1.46].map((y) => [flue(y), y] as const), 18, { rough: 0.008 });
          studded(b, (y) => flue(y) - 0.006, 0.42, 1.42, 30, 0.042);
          b.use('#d8cfbd', { vary: 0.02, snow: 0.8 }).lathe([[0.114, 1.44], [0.15, 1.46], [0.15, 1.51], [0.13, 1.515], [0.1, 1.51], [0.088, 1.38]], 16);
          throat(b, 0.09, 1.43);
        });
      });
    },
    roof: (b: Builder): void => {
      b.move(cx, 0, hz, () => {
        const roof = carene(0.86, 0.5, eave - 0.03, peak, 0.05, 0.035);
        for (const s of roof) {
          tiles(b, s, { rows: 6, wide: 0.09, tip: 0.08, under: '#8f8371', paint: glazed(b, SHAKES, 3) });
          for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.017, 4, [1, 0, 0]);
        }
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.16, -1.03, -0.6, 0, 0.6, 1.03, 1.16].map((q): Vec3 => [q * 0.43, peak + 0.012 + 0.035 * q * q + (Math.abs(q) > 1.1 ? 0.05 : 0), 0]), [0.012, 0.022, 0.026, 0.026, 0.026, 0.022, 0.012], 6, [0, 0, 1]);
      });
      // La collerette de bardeaux, à la couleur du joueur, qui chasse l'eau du fût.
      const cone: Spot = (u, v) => { const r = lerp(0.245, 0.12, v); return [cx + Math.sin(u * TAU) * r, lerp(0.86, 1.07, v), -0.06 + Math.cos(u * TAU) * r]; };
      tiles(b, cone, { rows: 3, wide: 0.075, tip: 0.08, closed: true, under: '#8f8371', paint: ringed(b, SHAKES, [0, 1], [2]) });
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      b.move(-0.06, 0.02, 0.53, () => cask(b, 0.7));
      coil(b, 0.5, 0.03, 0.34, 0.05);
      starfish(b, 0.12, 0.034, 0.58, 0.042);
      gull(b, [cx + 0.385, peak + 0.063, hz], -0.5, 0.95);
    },
  };
};

/** Industrie : le haut fourneau du port, cuve de tôle rivetée, deux cheminées de vapeur, le minerai dans son chaland. */
const smelter4 = (plain: Craft) => {
  const [cx, cz, sw, sd, sh, top] = [-0.04, -0.13, 0.5, 0.44, 0.33, 1.22];
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.67 + 0.015 * Math.sin(a * 4 + 1), { slab: '#d6cab4', lawn: 0.88, tufts: 3, bits: 4 });
      deck(b, -0.02, 0.6, 0.08, 0.56, 0.046, 8, () => void b.use(salted(0.1 + b.random() * 0.4), { vary: 0.02, snow: 0.6 }));
      piles(b, [[-0.33, 0.52], [0.29, 0.54]], 0.13, 0.026);
    },
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(sw, sd, 0.015), [[0.02, -0.3], [0.02, 0.05], [0, 0.06], [0, sh]], false);
        walls(b, sw, sd, (len, side) => { bricks(b, len - 0.05, 0.07, sh - 0.09, KILN, 0.35, 0.062, 0.031); if (side) b.move(0, 0.17, 0.006, () => porthole(b, 0.06, false, '#d9a441', DARK)); });
        b.use(PAINT, { vary: 0.01, snow: 0.6 });
        loft(b, oblong(sw, sd, 0.015), [[0, sh - 0.03], [0.03, sh - 0.012], [0.03, sh + 0.012], [-0.01, sh + 0.02]]);
        const edge = skirt(oblong(sw + 0.04, sd + 0.04, 0.02), 0, 1);
        railing(b, edge, 0, 1, 12, sh + 0.012, 0.075, { paint: () => void b.use(PAINT, { vary: 0, snow: 0.4 }), rails: 2, r: 0.005, inset: 0, fine: 1 });
        // La cuve : une coque de tôle, viroles rivetées, la ligne de flottaison en bas.
        const shaft = (y: number): number => (y < 0.5 ? lerp(0.205, 0.228, (y - sh) / 0.17) : lerp(0.228, 0.146, clamp((y - 0.5) / 0.6, 0, 1)));
        b.use('#a5503f', { vary: 0.01, snow: 0.2 }).lathe([[shaft(sh), sh], [shaft(0.5), 0.5]], 20);
        b.use(NAVY, { vary: 0.01, snow: 0.2 }).lathe([[shaft(0.5), 0.5], [shaft(0.72), 0.72]], 20);
        b.use(PAINT, { vary: 0.01, snow: 0.2 }).lathe([[shaft(0.72), 0.72], [shaft(0.78), 0.78]], 20);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[shaft(0.78), 0.78], [shaft(1.0), 1.0]], 20);
        b.use(PAINT, { vary: 0.01, snow: 0.2 }).lathe([[shaft(1.0), 1.0], [shaft(1.1), 1.1], [0.145, top]], 20);
        for (const y of [0.5, 0.61, 0.72, 0.78, 1.0]) { b.use(y === 0.5 ? '#d9a441' : IRON, { glow: y === 0.5 ? 1 : 0, vary: 0, snow: 0.3 }).move(0, y, 0, () => b.lathe([[shaft(y) - 0.002, -0.008], [shaft(y) + 0.008, -0.005], [shaft(y) + 0.008, 0.005], [shaft(y) - 0.002, 0.008]], 20)); }
        for (const y of [0.56, 0.665]) for (let k = 0; k < 13; k++) b.use('#7d9cae', { vary: 0, snow: 0.2 }).turn((k / 13) * TAU, () => b.move(0, y, shaft(y) + 0.001, () => plate(b, box(0.014, 0.014), 0.004)));
        for (let k = 0; k < 9; k++) b.use(CREAM, { vary: 0, snow: 0.3 }).turn(((k + 0.5) / 9) * TAU, () => b.face([[-0.055, 0.795, shaft(0.795) + 0.006], [0.055, 0.795, shaft(0.795) + 0.006], [0, 0.93, shaft(0.93) + 0.004]]));
      });
      // Les fours à vent sont deux cheminées de vapeur, un peu couchées.
      for (const [x, z, h] of [[0.29, -0.38, 0.98], [0.46, -0.22, 0.84]]) b.move(x, 0, z, () => {
        b.use(BRICK, { vary: 0.02, snow: 0.3 }).lathe([[0.125, -0.3], [0.125, 0.09], [0.11, 0.1]], 16);
        b.pitch(-0.07, () => stack(b, 0.086, h, 3, '#3a4d57'));
      });
      b.use(COPPER, { vary: 0.02, snow: 0.5 }).tube([[0.36, 0.3, -0.2], [0.24, 0.42, -0.16], [cx + 0.2, 0.47, cz]], 0.026, 7);
    },
    roof: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        // Le gueulard, cerclé comme un nid-de-pie.
        b.use(TEAK, { vary: 0.02, snow: 0.6 }).lathe([[0.14, top - 0.07], [0.222, top - 0.012], [0.235, top], [0.225, top + 0.012], [0, top + 0.013]], 20);
        const path: Spot = (u) => [Math.sin(u * TAU) * 0.217, 0, Math.cos(u * TAU) * 0.217];
        railing(b, path, 0, 1, 12, top + 0.01, 0.1, { paint: () => void b.use(PAINT, { vary: 0, snow: 0.4 }), rails: 2, r: 0.0055, inset: 0, fine: 1 });
        b.use(PAINT, { vary: 0.02, snow: 0.3 }).lathe([[0.125, top + 0.01], [0.115, top + 0.05], [0.115, top + 0.165]], 18);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.113, top + 0.155], [0.14, top + 0.17], [0.14, top + 0.205], [0.106, top + 0.212], [0.1, top + 0.12]], 18);
        throat(b, 0.104, top + 0.165);
      });
      // La maison du souffle : une timonerie de bois peint.
      b.move(-0.37, 0, -0.28, () => {
        const [w, d, eave, ridge] = [0.27, 0.27, 0.38, 0.56];
        b.use(PAINT, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.008), [[0.015, -0.3], [0.015, 0.05], [0, 0.06], [0, eave + 0.01]], false);
        walls(b, w, d, (len, side) => { siding(b, () => len / 2 - 0.003, 0.06, eave, 7, (k) => void b.use(k % 2 ? PAINT : mix(PAINT, '#d9e4df', 0.4), { vary: 0.012, snow: 0.2 }), 0.009); b.move(0, 0.15, 0.01, () => sash(b, 0.12, 0.14, { frame: FOAM, lit: side !== 1, bars: [1, 1], edge: 0.014 })); });
        for (const s of pans(w + 0.09, 0.02, eave - 0.012, ridge, 0.02)) tiles(b, s, { rows: 4, wide: 0.06, tip: 0.08, thick: 0.012, under: '#7d8c92', paint: ringed(b, ['#a9bcc2', '#b9cacd', '#9db0b8'], [1, 2], [0]) });
        b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(0, ridge, 0, () => b.lathe([[0.022, -0.01], [0.012, 0.03], [0.02, 0.05], [0, 0.09]], 7));
      });
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Le chaland qui apporte le minerai.
      b.move(-0.49, 0.0, 0.24, () => b.turn(-0.35, () => boat(b, { long: 0.42, beam: 0.27, deep: 0.1, sheer: 0.03, rows: 3, cols: 4, seats: [], trim: PAINT, paint: (k) => void (k === 0 ? b.use('#a5503f', { vary: 0.02, snow: 0.2 }) : b.use(NAVY, { vary: 0.02, snow: 0.3 })) })));
      buoy(b, 0.58, 0.02, 0.02, 0.7, -0.14);
      gaslight(b, -0.27, 0.56, 0.3);
      gull(b, [0.29, 0.14, 0.54], 0.5, 0.85);
    },
  };
};

/** Atome : la fonderie s'est embarquée ; sa cheminée est celle d'un paquebot, sa salle des commandes une passerelle. */
const smelter5 = (plain: Craft) => {
  const [tx, tz] = [-0.24, -0.2];
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.67 + 0.01 * Math.sin(a * 3), { slab: '#efe6d4', lawn: 0.9, tufts: 6, bits: 7 });
      b.use('#dfe8e4', { vary: 0.01, snow: 0.6 }).move(0, 0, -0.16, () => loft(b, oblong(1.12, 0.62, 0.28, 6), [[0, -0.25], [0, 0.04], [-0.01, 0.05]]));
      b.use(NAVY, { vary: 0, snow: 0.2 }).move(0, 0, -0.16, () => loft(b, oblong(1.125, 0.625, 0.28, 6), [[0, 0.0], [0, 0.034]], false));
    },
    walls: (b: Builder): void => {
      // Le roof qui porte la cheminée, blanc, percé de hublots.
      const plan = oblong(0.6, 0.46, 0.2, 6);
      b.move(tx, 0, tz, () => {
        b.use(PAINT, { vary: 0.006, snow: 0.3 });
        loft(b, plan, [[0, 0.04], [0, 0.26], [0.03, 0.27], [0.03, 0.29], [0.02, 0.3]], false);
        b.use('#d9b98a', { vary: 0.02, snow: 0.9 }).face(plan.map(([x, z]): Vec3 => [x * 1.06, 0.3, z * 1.08]));
        const wall = skirt(plan, 0, 1);
        for (const u of [0.02, 0.92, 0.8, 0.68, 0.56, 0.44, 0.32]) onto(b, wall, u, 0, () => b.move(0, 0.16, 0, () => porthole(b, 0.042, u === 0.92 || u === 0.44)), 0.002);
        railing(b, wall, 0, 1, 18, 0.3, 0.075, { paint: () => void b.use('#ffffff', { vary: 0, snow: 0.3 }), rails: 2, r: 0.0055, inset: 0.012, fine: 1 });
        // La grande cheminée couchée par la vitesse.
        b.move(0, 0.29, 0, () => b.roll(0.09, () => {
          funnel(b, 0.195, 1.12, 0, 1.0);
          b.use('#f4f1e8', { vary: 0.01, snow: 0.4 }).move(0.21, 0.02, 0, () => b.lathe([[0.02, 0], [0.018, 0.92], [0.026, 0.94], [0.02, 0.96]], 7));
          for (const y of [0.2, 0.42]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).move(0, y, 0, () => b.lathe([[0.2, 0], [0.207, 0.006], [0.2, 0.012]], 18));
        }));
        // Une manche à air de chaque côté.
        for (const s of [-1, 1]) b.move(s * 0.2 + 0.05, 0.29, 0.13, () => { limb(b.use(PAINT, { vary: 0, snow: 0.4 }), [[0, 0, 0], [0, 0.1, 0], [0, 0.15, 0.015], [0, 0.17, 0.05]], [0.022, 0.024, 0.034, 0.052], 8, [1, 0, 0]); b.use('#c0563c', { vary: 0, snow: 0 }).move(0, 0.171, 0.052, () => b.pitch(Math.PI / 2 - 0.3, () => b.lathe([[0.05, 0], [0, -0.012]], 10))); });
      });
    },
    roof: (b: Builder): void => {
      // La passerelle : une baie en demi-lune, son toit rayé en casquette.
      b.move(0.36, 0, -0.26, () => {
        const plan = oblong(0.42, 0.3, 0.148, 6);
        b.use(PAINT, { vary: 0.006, snow: 0.3 });
        loft(b, plan, [[0, 0.04], [0, 0.3]], false);
        const wall = skirt(plan, 0.3, 0.46);
        for (let k = 0; k < 22; k++) { const lit = k % 6 === 1; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.02, snow: 0 }).face([wall(k / 22, 0), wall((k + 1) / 22, 0), wall((k + 1) / 22, 1), wall(k / 22, 1)]); b.use('#ffffff', { vary: 0, snow: 0.2 }).tube([over(wall, k / 22, 0, 0.002), over(wall, k / 22, 1, 0.002)], 0.006, 3); }
        for (const u of [0.1, 0.22, 0.78, 0.9]) onto(b, skirt(plan, 0, 1), u, 0, () => b.move(0, 0.17, 0, () => porthole(b, 0.036, u === 0.22)), 0.002);
        const rim = (k: number, f: number, y: number): Vec3 => { const p = plan[((k % plan.length) + plan.length) % plan.length]; return [p[0] * f, y, p[1] * f * 1.06 + 0.02]; };
        for (let k = 0; k < plan.length; k++) { if ((k >> 1) % 2) cream(b, 0); else team(b, 0); b.face([rim(k, 1.28, 0.475), rim(k + 1, 1.28, 0.475), rim(k + 1, 0.4, 0.545), rim(k, 0.4, 0.545)]); b.use('#ffffff', { vary: 0, snow: 0.5 }).face([rim(k, 1.28, 0.455), rim(k + 1, 1.28, 0.455), rim(k + 1, 1.28, 0.475), rim(k, 1.28, 0.475)]).face([rim(k + 1, 1.28, 0.455), rim(k, 1.28, 0.455), rim(k, 0.9, 0.46), rim(k + 1, 0.9, 0.46)], 0.8); }
        b.use(PAINT, { vary: 0, snow: 0.7 }).face(plan.map((_, k) => rim(k, 0.4, 0.546)));
        b.use('#ffffff', { vary: 0, snow: 0.4 }).tube([[0, 0.53, 0], [0, 0.98, -0.02]], [0.012, 0.007], 5).tube([[-0.09, 0.84, -0.015], [0.09, 0.84, -0.015]], 0.006, 4);
        b.move(0, 0.9, -0.02, () => b.turn(0.5, () => b.pitch(-0.2, () => b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).box(0.15, 0.026, 0.018, { bevel: 0.004, middle: true }))));
        b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0, 1.0, -0.02, () => b.ball(0.016, 0.016, 0.016, { detail: 0 }));
      });
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      palm(b, -0.55, 0.05, 0.42, -0.02, 0.6);
      starfish(b, -0.2, 0.04, 0.5, 0.042);
      b.move(0.6, 0.24, -0.16, () => b.turn(1.35, () => b.move(0, 0, -0.03, () => lifebuoy(b, 0.055))));
      gull(b, [-0.14, 0.04, 0.42], 0.6, 0.9);
    },
  };
};

/** Étoiles : un oursin de nacre porte un bénitier, et dans le bénitier le petit soleil mûrit comme une perle. */
const smelter6 = (plain: Craft) => {
  const [cx, cz] = [-0.05, -0.13];
  const line: Flat[] = [[0.315, 0.05], [0.318, 0.14], [0.295, 0.28], [0.235, 0.46], [0.175, 0.62], [0.145, 0.76], [0.148, 0.88]];
  const radius = (y: number): number => { const k = Math.max(1, line.findIndex((p) => p[1] >= y)); const [p, q] = [line[k - 1], line[k]]; return lerp(p[0], q[0], clamp((y - p[1]) / (q[1] - p[1]), 0, 1)); };
  return {
    base: (b: Builder): void => {
      beach(b, (a) => 0.67 + 0.012 * Math.sin(a * 4 + 1), { tufts: 6, bits: 8 });
      b.move(cx, 0, cz, () => { nacre(b, '#f4e7dc'); b.lathe([[0.445, -0.2], [0.445, 0.04], [0.43, 0.056], [0, 0.06]], 30); });
      for (let k = 0; k < 11; k++) { const a = 0.75 + k * 0.48; coral(b, add(ring(a, 0.45, -0.04), [cx, 0, cz]), [Math.sin(a) * 0.6, 1, Math.cos(a) * 0.5], 0.075, 0.024, 1, k % 2 ? CORAL : '#e8b4c8'); }
    },
    walls: (b: Builder) => b.move(cx, 0, cz, () => {
      // Le test de l'oursin : vingt côtes, une perle à chaque croisement.
      const [n, m] = [20, 9];
      const at = (i: number, j: number): Vec3 => { const y = lerp(0.05, 0.88, j / m); const r = radius(y) * (i % 2 ? 1 : 0.955); const a = (i / n / 2) * TAU * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        if (j === 5 || j === 6) { if ((i >> 1) % 2) cream(b, 0); else team(b, 0); } else nacre(b, mix((i >> 1) % 2 ? LILAC : BLUSHED, NACRE, 0.35 + (j % 2) * 0.25));
        b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      }
      for (let i = 1; i < n; i += 2) for (const j of [1, 2, 3, 4, 8]) { if (j < 3 && Math.cos((i / n) * TAU) > 0.8) continue; const p = at(i, j); b.use(j === 4 ? GOLD : NACRE, { glow: 1, vary: 0, snow: 0.4 }).move(p[0], p[1], p[2], () => b.ball(0.019 - j * 0.001, 0.019 - j * 0.001, 0.019 - j * 0.001, { detail: 0 })); }
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
      for (const y of [0.075, 0.8]) b.move(0, y, 0, () => b.lathe([[radius(y) - 0.002, 0], [radius(y) + 0.01, 0.004], [radius(y) + 0.01, 0.016], [radius(y) - 0.002, 0.02]], 26));
      b.use('#c98f86', { vary: 0, snow: 0 }).lathe([[0.148, 0.88], [0.09, 0.885], [0, 0.9]], 16);
    }),
    roof: (b: Builder) => b.move(cx, 0, cz, () => {
      // Le bénitier grand ouvert, la charnière derrière, quatre branches de corail dessous.
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.3; limb(b.use(CORAL, { vary: 0.02, snow: 0.4 }), [ring(a, 0.12, 0.84), ring(a, 0.17, 0.92), ring(a, 0.21, 1.02)], [0.03, 0.022, 0.018], 6, [Math.cos(a), 0, -Math.sin(a)]); }
      b.move(0, 1.075, -0.285, () => clam(b, { r: 0.285, deep: 0.13, open: 1.08, ribs: 4, nu: 28, nv: 5, out: (i, j) => { if (j === 4) { if ((i >> 1) % 2) cream(b, 0); else team(b, 0); } else nacre(b, mix(j % 2 ? BLUSHED : '#f7dccf', NACRE, (i >> 1) % 2 ? 0.5 : 0)); }, inside: (_, j) => nacre(b, j > 3 ? '#c9b4de' : j > 1 ? LILAC : NACRE) }));
    }),
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      for (const [x, z, r] of [[-0.3, 0.5, 0.028], [-0.24, 0.55, 0.02], [0.22, 0.54, 0.024]]) pearl(b, x, 0.03 + r * 0.6, z, r, x < 0);
      starfish(b, 0.12, 0.034, 0.58, 0.046, '#f0b06a');
      scallop(b, -0.6, 0.03, 0.06, 0.055, 1.2, PEARLY[1], 5);
    },
  };
};

// ------------------------------------------------------------ la tour

const vigil = (a: number): number => 0.4 + 0.01 * Math.sin(a * 3);
/** Une échelle de bois blanchi. */
function rungs(b: Builder, foot: Vec3, head: Vec3, w: number, n: number): void {
  const side = unit(cross([0, 1, 0], sub(head, foot)));
  const at = (f: number, s: number): Vec3 => add(along(foot, head, f), side, s * w);
  b.use(salted(0.6), { vary: 0.03, snow: 0.4 });
  for (const s of [-1, 1]) b.tube([at(0, s), at(1, s)], 0.013, 5);
  b.use(salted(0.95), { vary: 0.05, snow: 0.5 });
  for (let k = 1; k < n; k++) b.tube([at(k / n, -1.25), at(k / n, 1.25)], 0.0095, 4);
}
/** Une surface tournée, un ton par fuseau, un ton par rang. */
function gored(b: Builder, line: readonly Flat[], n: number, paint: (i: number, j: number) => void): void {
  for (let i = 0; i < n; i++) for (let j = 1; j < line.length; j++) {
    const quad = [ring((i / n) * TAU, ...line[j - 1]), ring(((i + 1) / n) * TAU, ...line[j - 1]), ring(((i + 1) / n) * TAU, ...line[j]), ring((i / n) * TAU, ...line[j])];
    if (line[j - 1][0] < 1e-4) quad.splice(0, 1); else if (line[j][0] < 1e-4) quad.splice(2, 1);
    paint(i, j - 1);
    b.face(quad);
  }
}

/** Bronze : une vigie de chaux ; une galère hissée dessus, sa voile au vent, la baliste sur le pont. */
const tower2 = (plain: Craft) => {
  const [lime, floor] = [0.88, 1.445];
  const r = (y: number): number => lerp(0.268, 0.2, y / lime);
  const h = hull({ long: 0.8, beam: 0.56, deep: 0.29, sheer: 0.1, at: [0, 1.485, -0.02], yaw: -Math.PI / 2, afloat: true });
  return {
    base: (b: Builder): void => beach(b, vigil, { tufts: 5, bits: 6 }),
    walls: (b: Builder): void => {
      b.use('#b7b0a2', { vary: 0.02, snow: 0.5 }).lathe([[0.3, -0.3], [0.295, 0.06], [r(0.1), 0.1]], 18);
      for (let k = 0; k < 22; k++) { const a = ((k + 0.5) / 22) * TAU; if (Math.cos(a) > 0.92) continue; const p = ring(a, 0.29, 0.03 + (k % 2) * 0.04); pebble(b, p[0], p[1], p[2], 0.042); }
      b.use(LIME, { vary: 0.012, snow: 0.2 }).lathe([[r(0.08), 0.08], [r(lime), lime], [0.245, lime + 0.05], [0.245, lime + 0.085], [0.1, lime + 0.095]], 20);
      b.use(PATINA, { vary: 0.02, snow: 0.1 });
      for (const [y0, y1] of [[0.55, 0.585], [0.76, 0.795]]) b.lathe([[r(y0), y0 - 0.004], [r(y0) + 0.006, y0], [r(y1) + 0.006, y1], [r(y1), y1 + 0.004]], 20);
      for (let k = 0; k < 14; k++) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 }).turn(((k + 0.5) / 14) * TAU, () => b.face([[-0.044, 0.592, r(0.592) + 0.004], [0.044, 0.592, r(0.592) + 0.004], [0, 0.745, r(0.745) + 0.004]]));
      b.move(0, 0.045, r(0.12) + 0.004, () => roundDoor(b, 0.115, { frame: PATINA, sill: '#cdc5b6', step: 0.1 }));
      for (const [a, y] of [[1.7, 0.36], [-2.2, 0.4]]) b.turn(a, () => b.move(0, y, r(y) + 0.004, () => sash(b, 0.05, 0.1, { frame: PATINA, lit: true, round: true, bars: [0, 0] })));
      // Le berceau : des accores courbes, comme au chantier.
      b.use(salted(0.2), { vary: 0.03, snow: 0.2 }).lathe([[0.075, lime + 0.08], [0.06, 1.24]], 8);
      for (const f of [0.22, 0.5, 0.78]) for (const s of [-1, 1]) { const p = h(f, s * 0.62); const foot: Vec3 = [s * 0.17, lime + 0.08, p[2] * 0.62]; limb(b.use(salted(0.35 + f * 0.3), { vary: 0.03, snow: 0.3 }), [foot, [s * 0.19, lerp(foot[1], p[1], 0.5), p[2] * 0.75], add(p, [0, 0.02, 0])], [0.026, 0.022, 0.022], 6, [0, 0, 1]); }
      // La galère.
      for (const s of [1, -1]) {
        const side = flank(h, s, true);
        clinker(b, side, { rows: 5, cols: 7, paint: (k) => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.2 }) : b.use(salted((k % 2 ? 0.1 : 0.5) + b.random() * 0.45), { vary: 0.012, snow: 0.3 })) });
        b.use(salted(0.1), { vary: 0.03, snow: 0.7 }).tube(seq(10).map((f) => h(f, s)), 0.018, 5);
        for (const u of [0.3, 0.5, 0.7]) onto(b, side, u, 0.84, () => roundShield(b, 0.074), 0.012);
        onto(b, side, s > 0 ? 0.88 : 0.12, 0.66, () => eye(b, 0.036), 0.014);
      }
      limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.3 }), seq(10).map((f) => add(h(f, 0), [0, -0.012, 0])), 0.026, 6, [1, 0, 0]);
      for (let k = 0; k < 8; k++) {
        const [p, q] = [h(0.1 + k * 0.1, 1), h(0.2 + k * 0.1, 1)];
        const [w0, w1] = [Math.abs(p[0]) * 0.93, Math.abs(q[0]) * 0.93];
        b.use(salted(0.4 + b.random() * 0.4), { vary: 0.02, snow: 0.8 }).face([[-w1, floor, q[2]], [w1, floor, q[2]], [w0, floor, p[2]], [-w0, floor, p[2]]]);
      }
      b.move(0, 1.41, 0.31, () => b.turn(-Math.PI / 2, () => ram(b, 0.72)));
      b.turn(-Math.PI / 2, () => swan(b, [-0.385, 1.485, 0], 0.62, [0.12, -0.1, 0]));
    },
    roof: (b: Builder): void => {
      const [mz, yard] = [-0.17, 2.38];
      spar(b, [0, 1.3, mz], [0, 2.68, mz], 0.021, 0.5, 7);
      spar(b, [-0.3, yard, mz + 0.035], [0.3, yard, mz + 0.035], 0.014, 0.8);
      const sail: Spot = (u, v) => { const q = u * 2 - 1; return [q * lerp(0.25, 0.275, v), lerp(1.86, yard - 0.012, v) + 0.03 * q * q * (1 - v), mz + 0.05 + 0.1 * Math.sin(Math.min(1, v) * Math.PI * 0.9 + 0.15) * (1 - 0.35 * q * q)]; };
      cloth(b, sail, 7, 5, (i, j) => (i % 2 && j < 4 ? team(b, 0.01) : cream(b, 0.01)), 0.008);
      for (const s of [-1, 1]) {
        rope(b, [sail(s > 0 ? 1 : 0, 0), h(0.4, s)], 0.005);
        rope(b, [[0, 2.62, mz], [s * 0.3, yard, mz + 0.035]], 0.004);
        // Un feu de bronze pend à chaque bout de vergue.
        rope(b, [[s * 0.285, yard, mz + 0.035], [s * 0.285, yard - 0.12, mz + 0.035]], 0.004);
        b.move(s * 0.285, yard - 0.19, mz + 0.035, () => { b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.3 }).lathe([[0, 0], [0.026, 0.012], [0.036, 0.034]], 8); b.use('#ffb052', { glow: 3, vary: 0, snow: 0 }).lathe([[0.03, 0.03], [0.02, 0.055], [0, 0.085]], 6); });
      }
      rope(b, [[0, 2.62, mz], h(0.98, 0)], 0.005);
      // Le nid-de-pie d'osier.
      b.move(0, 2.56, mz, () => {
        b.use('#c39a62', { vary: 0.05, snow: 0.4 }).lathe([[0.03, -0.03], [0.07, 0], [0.09, 0.11], [0.078, 0.11], [0.06, 0.02], [0, 0.015]], 12, { smooth: false });
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.078, 0.038], [0.0835, 0.042], [0.0875, 0.068], [0.083, 0.072]], 12);
      });
      pennon(b, [0, 2.6, mz], 0.42, 0.011, 0.32);
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      rungs(b, [-0.36, -0.02, 0.08], [-0.235, 1.47, 0.05], 0.045, 13);
      coil(b, 0.3, 0.03, 0.2, 0.045);
      jar(b, 0.34, 0.0, 0.95, '#c8703f', 0.02);
      starfish(b, -0.18, 0.034, 0.35, 0.034);
    },
  };
};

/** Moyen Âge : la tour du guet, galets et bardeaux, sa chambre en encorbellement sous une carène, le palan au pignon. */
const tower3 = (() => {
  const [y0, y1] = [0.6, 1.66];
  const [w0, w1] = [0.42, 0.35];
  const [w2, d2, low, eave, peak] = [0.55, 0.48, 1.7, 2.1, 2.66];
  const beam = salted(0.02);
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.28 + (k % 2) * 0.14), { vary: 0.03, snow: 0.2 });
  const cresset = (b: Builder, x: number, y: number, z: number) => b.move(x, y, z, () => { b.use('#4a4542', { snow: 0.2 }).lathe([[0.012, -0.03], [0.02, 0], [0.042, 0.05], [0.048, 0.085], [0.04, 0.085], [0, 0.06]], 8, { smooth: false }); b.use('#ff9a3c', { glow: 2, snow: 0, vary: 0 }).lathe([[0.04, 0.08], [0.024, 0.135], [0, 0.18]], 6, { smooth: false }); });
  return {
    base: (b: Builder): void => beach(b, vigil, { tufts: 5, bits: 6 }),
    walls: (b: Builder): void => {
      b.use(LIME, { vary: 0.02, snow: 0.3 });
      loft(b, oblong(0.46, 0.46, 0.034), [[0.03, -0.3], [0.03, 0.03], [0, 0.09], [-0.014, y0 - 0.03], [0.008, y0 - 0.012], [0.008, y0 + 0.012], [-0.03, y0 + 0.02]]);
      walls(b, 0.46, 0.46, (len, side) => { for (let k = 0; k < 16; k++) { const [x, y] = [(((k * 0.618) % 1) - 0.5) * (len - 0.08), 0.06 + ((k + 0.5) / 16) ** 1.25 * 0.46]; if (side === 0 && Math.abs(x) < 0.17 && y < 0.34) continue; b.use(PEBBLES[(k * 5 + side) % 6], { vary: 0.05, snow: 0.4 }).move(x, y, 0.012 - y * 0.03, () => b.ball(0.042, 0.032, 0.018, { detail: 0 })); } });
      // Le fût de bardeaux, en fruit.
      b.use(WASHED, { vary: 0.01, snow: 0.2 });
      loft(b, oblong(w0, w0, 0.04), [[0, y0], [(w1 - w0) / 2, y1 + 0.04]], false);
      walls(b, w0, w0, (_, side) => b.move(0, y0 + 0.012, 0, () => b.pitch(-(w0 - w1) / 2 / (y1 - y0), () => {
        const tall = y1 - y0;
        const half = (y: number): number => lerp(w0, w1, y / tall) / 2;
        siding(b, half, 0, tall, 11, board(b));
        b.use(FOAM, { vary: 0.03, snow: 0.3 });
        for (const s of [-1, 1]) bar(b, [s * (half(0) - 0.008), 0, 0.008], [s * (half(tall) - 0.008), tall, 0.008], 0.026, 0.022, [1, 0, 0]);
        for (const [x, y, lit] of side === 0 ? [[0, 0.33, 1]] : side === 2 ? [[0, 0.24, 0], [0, 0.72, 1]] : side === 1 ? [[0, 0.12, 0], [0.05, 0.62, 1]] : [[0, 0.5, 0]]) b.move(x, y, 0.012, () => sash(b, 0.08, 0.13, { frame: FOAM, lit: !!lit, bars: [1, 1] }));
      })));
      b.move(0, 0.05, 0.236, () => roundDoor(b, 0.115, { frame: FOAM, sill: '#d6ccb8', metal: '#4a4542', step: 0.09 }));
      // La chambre du guet, en encorbellement sur ses liens.
      b.use(salted(0.2), { vary: 0.03, snow: 0.1 });
      loft(b, oblong(w2, d2, 0.008), [[-0.07, low - 0.03], [0, low], [0, low + 0.03]], false);
      b.use(WASHED, { vary: 0.01, snow: 0.2 });
      loft(b, oblong(w2, d2, 0.008), [[0, low + 0.03], [0, eave + 0.02]], false);
      walls(b, w2, d2, (len, side) => {
        b.use(beam, { vary: 0.05, snow: 0.2 });
        for (const x of [-0.13, 0.13]) bar(b, [x, low - 0.22, side % 2 ? -0.1 : -0.065], [x, low - 0.005, -0.012], 0.028, 0.03, [1, 0, 0]);
        siding(b, () => len / 2, low, low + 0.16, 2, board(b));
        siding(b, () => len / 2, eave - 0.06, eave, 1, board(b));
        const n = side % 2 ? 3 : 4;
        for (let k = 0; k < n; k++) b.move(((k + 0.5) / n - 0.5) * (len - 0.05), low + 0.17, 0.005, () => sash(b, 0.082, 0.16, { frame: FOAM, lit: (k + side) % 2 === 0, bars: [1, 1], edge: 0.014 }));
        if (side % 2) { cheek(b, len, eave, peak - 0.03, 6, board(b)); b.move(0, eave + 0.17, 0.012, () => porthole(b, 0.045, side === 1, beam)); }
        if (side === 0) for (const x of [-0.18, 0, 0.18]) b.move(x, low + 0.075, 0.014, () => roundShield(b, 0.07));
      });
      for (const s of [-1, 1]) b.move(s * 0.115, y1 - 0.06, w1 / 2 + 0.036, () => hanging(b, 0.115, 0.42));
    },
    roof: (b: Builder): void => {
      const roof = carene(0.68, 0.58, eave - 0.03, peak, 0.035, 0.04);
      for (const s of roof) {
        tiles(b, s, { rows: 7, wide: 0.08, tip: 0.08, under: '#8f8371', paint: ringed(b, SHAKES, [2, 3], [4]) });
        // La panne sort du pignon et porte la rive.
        limb(b.use(beam, { vary: 0.03, snow: 0.2 }), [over(s, 0.01, 0.5, -0.022), over(s, 0.99, 0.5, -0.022)], 0.026, 4, [0, 1, 0]);
        for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.017, 4, [1, 0, 0]);
      }
      limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.16, -1.03, -0.6, 0, 0.6, 1.03, 1.16].map((q): Vec3 => [q * 0.34, peak + 0.012 + 0.04 * q * q + (Math.abs(q) > 1.1 ? 0.05 : 0), 0]), [0.012, 0.022, 0.026, 0.026, 0.026, 0.022, 0.012], 6, [0, 0, 1]);
      pennon(b, [0, peak - 0.02, 0], 0.42, 0.012, 0.32);
    },
    trade: (b: Builder): void => {
      // Les feux du port, un à chaque angle de la chambre.
      for (const s of [-1, 1]) { b.use('#4a4542', { vary: 0, snow: 0.3 }).tube([[s * 0.25, low + 0.04, 0.22], [s * 0.325, low - 0.02, 0.28]], 0.01, 4).tube([[s * 0.26, low - 0.1, 0.2], [s * 0.315, low - 0.025, 0.27]], 0.007, 3); cresset(b, s * 0.33, low + 0.005, 0.285); }
    },
    decor: (b: Builder): void => {
      // Le palan du pignon monte un tonneau.
      spar(b, [0.24, eave + 0.27, 0], [0.4, eave + 0.27, 0], 0.02, 0.1);
      rope(b, [[0.38, eave + 0.26, 0], [0.38, 1.0, 0]], 0.006);
      b.move(0.38, 0.82, 0, () => cask(b, 0.62));
      for (const s of [-1, 1]) rope(b, [[0.38, 1.02, 0], [0.38 + s * 0.045, 0.91, 0], [0.38 + s * 0.03, 0.83, 0]], 0.005);
      // Un chapelet de lièges, deux avirons.
      const line = slack([-0.21, 1.5, 0.2], [-0.27, 0.55, 0.2], -0.05, 6);
      rope(b, line, 0.005);
      for (const [k, p] of line.entries()) if (k) b.use(k % 2 ? '#e0a24c' : CREAM, { vary: 0.05, snow: 0.4 }).move(...p, () => b.ball(0.03, 0.03, 0.03, { detail: 0 }));
      oar(b, [0.3, 0.02, 0.2], [0.235, 0.72, 0.2], 0.012, FOAM);
      oar(b, [0.34, 0.02, 0.12], [0.245, 0.66, 0.13], 0.012);
      coil(b, -0.3, 0.03, 0.2, 0.05);
      gull(b, [-0.3, peak + 0.045, 0], -0.7, 0.95);
    },
  };
})();

/** Industrie : le phare rayé sur son roc, la corne de brume, la grande lanterne. */
const tower4 = (plain: Craft) => {
  const [y1, floor, eave] = [1.62, 1.72, 2.18];
  const r = (y: number): number => lerp(0.292, 0.2, clamp(y / y1, 0, 1) ** 0.8);
  const helix: Spot = (u, v) => { const y = lerp(0.36, y1 - 0.03, v); return ring((u + v * 0.8) * TAU, r(y), y); };
  const [n, m] = [24, 10];
  return {
    base: (b: Builder): void => {
      beach(b, vigil, { slab: '#d6cab4', lawn: 0.86, tufts: 3, bits: 4 });
      // Le roc : des blocs entassés autour du pied.
      for (let k = 0; k < 13; k++) { const a = 0.75 + k * 0.4; const p = ring(a, 0.335 + (k % 3) * 0.02, 0.01); b.use(['#8f918f', '#a3a5a2', '#7f8586'][k % 3], { vary: 0.05, snow: 0.8 }).move(p[0], p[1], p[2], () => b.turn(k * 2.1, () => b.ball(0.075 + (k % 4) * 0.012, 0.06 + (k % 3) * 0.022, 0.07, { detail: 0, rough: 0.15 }))); }
    },
    walls: (b: Builder): void => {
      b.use(DRESSED, { vary: 0.02, snow: 0.5 }).lathe([[0.34, -0.3], [0.34, 0.05], [0.305, 0.07]], 20);
      b.use(BRICK, { vary: 0.012, snow: 0.2 }).lathe([[r(0.06), 0.06], [r(0.34), 0.34]], 20);
      bricksOn(b, (u, v) => ring(u * TAU, r(lerp(0.075, 0.33, v)), lerp(0.075, 0.33, v)), 7, 22, KILN, 0.4);
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[r(0.33), 0.33], [r(0.33) + 0.022, 0.34], [r(0.33) + 0.022, 0.365], [r(0.38), 0.38]], 20);
      // Deux rubans de couleur montent en vis.
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        if (i % 12 < 4) team(b, 0); else b.use(PAINT, { vary: 0.004, snow: 0.2 });
        b.face([helix(i / n, j / m), helix((i + 1) / n, j / m), helix((i + 1) / n, (j + 1) / m), helix(i / n, (j + 1) / m)]);
      }
      for (const [a, y, lit] of [[0, 0.62, 1], [0.35, 1.2, 0], [1.9, 0.85, 1], [-1.5, 0.7, 0], [3.2, 1.05, 1], [-2.3, 1.3, 0]]) b.turn(a, () => b.move(0, y, r(y + 0.06) + 0.008, () => b.pitch(-0.05, () => sash(b, 0.066, 0.14, { frame: DRESSED, round: true, lit: !!lit, bars: [1, 1], edge: 0.018 }))));
      b.move(0, 0.05, r(0.1) + 0.008, () => roundDoor(b, 0.108, { frame: DRESSED, sill: DRESSED, metal: '#d9a441', step: 0.1 }));
      // La galerie, blanche sur ses consoles de fonte.
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (let k = 0; k < 10; k++) b.turn((k / 10) * TAU, () => bar(b, [0, y1 - 0.12, 0.2], [0, floor - 0.022, 0.335], 0.018, 0.03, [1, 0, 0]));
      b.use(PAINT, { vary: 0.01, snow: 0.5 }).lathe([[r(y1), y1 - 0.035], [0.222, y1 - 0.02], [0.225, floor - 0.04], [0.37, floor - 0.02], [0.38, floor], [0.365, floor + 0.012], [0, floor + 0.014]], 20);
      railing(b, (u) => ring(u * TAU, 0.356), 0, 1, 16, floor + 0.01, 0.15, { paint: () => void b.use(PAINT, { vary: 0, snow: 0.4 }), rails: 3, r: 0.0065, inset: 0, fine: 1 });
      // Les cornes de brume.
      for (const s of [-1, 1]) b.turn(s * 0.95, () => b.move(0, floor + 0.09, 0.27, () => { b.use(IRON, { vary: 0, snow: 0.2 }).tube([[0, -0.08, 0], [0, 0, 0]], 0.012, 5); b.pitch(Math.PI / 2 - 0.12, () => { b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }).lathe([[0, -0.08], [0.018, -0.07], [0.014, 0.03], [0.03, 0.1], [0.066, 0.15], [0.058, 0.15], [0.02, 0.07]], 12); }); }));
    },
    roof: (b: Builder): void => {
      b.use(PAINT, { vary: 0.01, snow: 0.3 });
      for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.tube([[0, floor, 0.255], [0, eave, 0.255]], 0.013, 5));
      b.lathe([[0.255, floor + 0.01], [0.268, floor + 0.02], [0.268, floor + 0.05], [0.245, floor + 0.055]], 16);
      b.use(DRESSED, { vary: 0.01, snow: 0.3 }).lathe([[0.235, eave - 0.03], [0.3, eave - 0.012], [0.32, eave + 0.012], [0.3, eave + 0.03]], 18);
      // Le dôme de cuivre et sa boule.
      const dome: Flat[] = [[0.3, eave + 0.028], [0.293, eave + 0.1], [0.262, eave + 0.18], [0.205, eave + 0.26], [0.12, eave + 0.325], [0.06, eave + 0.345]];
      gored(b, dome, 16, (i, j) => (j === 1 || j === 2 ? (i % 2 ? cream(b, 0) : team(b, 0)) : b.use('#6f9fa0', { vary: 0.03, snow: 0.8 })));
      b.use('#5c8b8e', { vary: 0.02, snow: 0.6 });
      for (let k = 0; k < 16; k += 2) b.tube(dome.map(([q, y]) => ring((k / 16) * TAU, q + 0.004, y)), 0.007, 3);
      b.lathe([[0.062, eave + 0.34], [0.065, eave + 0.4], [0.09, eave + 0.41], [0.05, eave + 0.45], [0.014, eave + 0.47], [0.03, eave + 0.5], [0, eave + 0.53]], 12);
      pennon(b, [0, 2.66, 0], 0.38, 0.011, 0.32);
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      gaslight(b, 0.27, 0.27, 0.28);
      buoy(b, -0.29, 0.03, 0.24, 0.62, 0.2);
      for (const [x, z] of [[-0.12, 0.37], [0.13, 0.37]]) b.use(NAVY, { vary: 0.02, snow: 0.5 }).move(x, 0.02, z, () => b.lathe([[0.022, 0], [0.018, 0.05], [0.028, 0.065], [0.02, 0.08], [0, 0.084]], 9));
      gull(b, [...ring(1.75, 0.356, floor + 0.162)] as unknown as Vec3, 1.2, 0.95);
    },
  };
};

/** Atome : la passerelle d'un paquebot en haut de son fût, le canot sous ses bossoirs, la grande parabole. */
const tower5 = (plain: Craft) => {
  const shaft = oblong(0.34, 0.4, 0.168, 6);
  const wing = oblong(0.68, 0.46, 0.21, 6);
  const cabin = oblong(0.5, 0.36, 0.172, 6);
  const cz = -0.02;
  const bright = (b: Builder): void => void b.use(PAINT, { vary: 0.005, snow: 0.3 });
  return {
    base: (b: Builder): void => beach(b, (a) => 0.4 + 0.006 * Math.sin(a * 3), { slab: '#efe6d4', lawn: 0.88, tufts: 4, bits: 6 }),
    walls: (b: Builder): void => {
      const band = (y0: number, y1: number, out0: number, out1: number, paint: () => void): void => { paint(); loft(b, shaft, [[out0, y0], [out1, y1]], false); };
      const flare = (y: number): number => 0.05 * clamp(1 - y / 0.35, 0, 1) ** 2 + 0.03 * clamp((y - 1.25) / 0.2, 0, 1) ** 2;
      band(-0.2, 0.03, 0.05, 0.05, () => bright(b));
      band(0.03, 0.12, 0.05, flare(0.12), () => b.use(NAVY, { vary: 0, snow: 0.1 }));
      for (const [p, q] of [[0.12, 0.22], [0.22, 0.35], [0.35, 0.8], [1.2, 1.32], [1.32, 1.46]]) band(p, q, flare(p), flare(q), () => bright(b));
      band(0.8, 0.96, 0.002, 0.002, () => team(b, 0));
      band(0.96, 1.04, 0.002, 0.002, () => bright(b));
      band(1.04, 1.2, 0.002, 0.002, () => team(b, 0));
      const wall = skirt(shaft, 0, 1);
      for (const [u, y] of [[0, 0.46], [0, 0.64], [0.16, 0.46], [0.84, 0.46], [0.16, 0.64], [0.5, 0.46], [0.5, 0.64], [0.36, 0.55], [0, 1.31]]) onto(b, wall, u, 0, () => b.move(0, y, 0, () => porthole(b, 0.036, y > 0.6 && y < 1)), 0.002);
      b.move(0, 0.045, 0.206, () => roundDoor(b, 0.105, { frame: '#ffffff', sill: SHELLAC, step: 0.1, leaf: () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0 }); plate(b, disc(0.097, 0.14), 0.008); b.move(0, 0.095, 0.008, () => porthole(b, 0.034, true)); } }));
      // L'escalier de coupée, en vis autour du fût.
      const [a0, a1, steps] = [1.0, 5.2, 17];
      const tread = (f: number, q: number, y = 0): Vec3 => ring(lerp(a0, a1, f), q, lerp(0.06, 1.42, f) + y);
      for (let k = 0; k < steps; k++) { const f = (k + 0.5) / steps; const p = tread(f, 0.255); b.use(k % 2 ? '#d9b98a' : '#cda873', { vary: 0.03, snow: 0.7 }).move(p[0], p[1], p[2], () => b.turn(lerp(a0, a1, f), () => b.box(0.07, 0.014, 0.13, { bevel: 0 }))); }
      b.use('#ffffff', { vary: 0, snow: 0.3 }).tube(seq(20).map((f) => tread(f, 0.318, -0.012)), 0.009, 4).tube(seq(20).map((f) => tread(f, 0.318, 0.1)), 0.008, 4);
      for (let k = 0; k <= 10; k++) b.tube([tread(k / 10, 0.318), tread(k / 10, 0.318, 0.1)], 0.005, 3);
      // La passerelle.
      b.move(0, 0, cz, () => {
        bright(b);
        loft(b, wing, [[-0.13, 1.42], [-0.02, 1.5], [0, 1.515], [0, 1.545], [-0.02, 1.55]]);
        b.use('#d9b98a', { vary: 0.02, snow: 0.8 }).face(wing.map(([x, z]): Vec3 => [x * 0.95, 1.553, z * 0.94]));
        railing(b, skirt(wing, 0, 1), 0, 1, 18, 1.545, 0.09, { paint: () => void b.use('#ffffff', { vary: 0, snow: 0.3 }), rails: 2, r: 0.0055, inset: -0.012, fine: 1 });
        const glass: Spot = (u, v) => { const p = skirt(cabin, 0, 1)(u, 0); return [p[0] * lerp(1, 1.07, v), lerp(1.62, 1.8, v), p[2] * lerp(1, 1.09, v)]; };
        bright(b);
        loft(b, cabin, [[0, 1.55], [0, 1.622]], false);
        for (let k = 0; k < 20; k++) { const lit = k % 6 === 2; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.03, snow: 0 }).face([glass(k / 20, 0), glass((k + 1) / 20, 0), glass((k + 1) / 20, 1), glass(k / 20, 1)]); b.use('#ffffff', { vary: 0, snow: 0.2 }).tube([glass(k / 20, 0), glass(k / 20, 1)], 0.007, 3); }
        // La casquette rayée, le pont de teck au-dessus.
        const rim = (k: number, f: number, y: number): Vec3 => { const p = cabin[((k % cabin.length) + cabin.length) % cabin.length]; return [p[0] * f, y, p[1] * f * 1.03]; };
        for (let k = 0; k < cabin.length; k++) {
          if ((k >> 1) % 2) cream(b, 0); else team(b, 0);
          b.face([rim(k, 1.26, 1.82), rim(k + 1, 1.26, 1.82), rim(k + 1, 0.82, 1.872), rim(k, 0.82, 1.872)]);
          b.use('#ffffff', { vary: 0, snow: 0.5 }).face([rim(k, 1.26, 1.795), rim(k + 1, 1.26, 1.795), rim(k + 1, 1.26, 1.82), rim(k, 1.26, 1.82)]).face([rim(k + 1, 1.26, 1.795), rim(k, 1.26, 1.795), rim(k, 0.95, 1.8), rim(k + 1, 0.95, 1.8)], 0.8);
        }
        b.use('#d9b98a', { vary: 0.02, snow: 0.9 }).face(cabin.map((_, k) => rim(k, 0.82, 1.873)));
        // Les feux de route, les bouées.
        for (const [s, c] of [[-1, '#ff6a4d'], [1, '#6fe0a0']] as const) b.use(c, { glow: 3, vary: 0, snow: 0 }).move(s * 0.352, 1.6, 0, () => b.ball(0.018, 0.022, 0.018, { detail: 0 }));
        for (const s of [-1, 1]) b.move(s * 0.12, 1.59, 0.222, () => lifebuoy(b, 0.042));
      });
    },
    roof: (b: Builder): void => {
      plain.roof(b);
      // Le socle de la parabole et le pied du mât, posés sur la casquette.
      b.use(SHELLAC, { vary: 0, snow: 0.6 }).lathe([[0.15, 1.868], [0.145, 1.892], [0.1, 1.893]], 14);
      b.tube([[-0.16, 1.8, -0.24], [-0.16, 1.88, -0.24]], 0.016, 5);
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Le canot sous ses bossoirs.
      const [x, y, z] = [-0.295, 1.02, 0.06];
      for (const q of [-0.1, 0.1]) { limb(b.use('#ffffff', { vary: 0, snow: 0.4 }), [[-0.13, 1.1, z + q], [-0.2, 1.27, z + q], [-0.27, 1.33, z + q], [x, 1.3, z + q]], 0.01, 5, [0, 0, 1]); rope(b, [[x, 1.3, z + q], [x, y + 0.06, z + q]], 0.004); }
      b.move(x, y - 0.03, z, () => boat(b, { long: 0.34, beam: 0.14, deep: 0.08, sheer: 0.02, rows: 3, cols: 5, seats: [0.35, 0.65], trim: '#ffffff', under: '#c99a62', paint: (k) => void (k === 1 ? b.use('#ffffff', { vary: 0, snow: 0.3 }) : b.use('#e98a4a', { vary: 0.02, snow: 0.3 })) }));
      palm(b, 0.27, 0.22, 0.4, 0.01, 0.45);
      starfish(b, -0.2, 0.04, 0.32, 0.034);
      gull(b, [...ring(0.9, 0.3, 1.648)] as unknown as Vec3, 0.8, 0.9);
    },
  };
};

/** Une turritelle : des tours de spire tous semblables, chacun plus petit que celui qu'il porte. `u` monte, `v` ne fait que le dehors. */
const turret = (o: { turns: number; r: number; tube: number; tall: number; high: number; shrink?: number; start?: number }): Spot => {
  const { turns, r, tube, tall, high, shrink = 0.76, start = Math.PI } = o;
  const last = shrink ** turns;
  return (u, v) => {
    const w = clamp(u, 0, 1);
    const k = shrink ** (w * turns);
    const q = lerp(-0.62, 0.62, v) * Math.PI;
    const out = r * k + Math.cos(q) * tube * k;
    const a = start + w * turns * TAU;
    return [Math.sin(a) * out, tall * 0.96 + ((high - tall * 0.96) * (1 - k)) / (1 - last) + Math.sin(q) * tall * k, Math.cos(a) * out];
  };
};
/** Étoiles : une turritelle de nacre, la perle tenue au ciel par du corail, les boucliers doux qui tournent autour. */
const tower6 = (plain: Craft) => {
  const o = { turns: 6.5, r: 0.15, tube: 0.2, tall: 0.31, high: 2.16, shrink: 0.725 };
  const spire = turret(o);
  const [nu, nv] = [104, 5];
  return {
    base: (b: Builder): void => {
      beach(b, vigil, { tufts: 4, bits: 6 });
      nacre(b, '#f4e7dc');
      b.lathe([[0.37, -0.2], [0.37, 0.035], [0.355, 0.05], [0, 0.054]], 24);
      for (const a of [0.8, 1.7, 2.5, 3.6, 4.5, 5.4]) coral(b, ring(a, 0.36, -0.03), [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.4], 0.07, 0.022, 1, a > 2 && a < 4 ? '#e8b4c8' : CORAL);
    },
    walls: (b: Builder): void => {
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const turn = (i / nu) * o.turns;
        if (turn > 2.95 && turn < 3.95 && j > 0 && j < 4) { if ((i >> 1) % 2) cream(b, 0); else team(b, 0); }
        else nacre(b, j === 3 ? mix(CORAL, BLUSHED, (i >> 1) % 2 ? 0.75 : 0.25) : mix((i >> 1) % 2 ? NACRE : LILAC, NACRE, j === 1 || j === 2 ? 0.45 : 0.1));
        b.face([spire(i / nu, j / nv), spire((i + 1) / nu, j / nv), spire((i + 1) / nu, (j + 1) / nv), spire(i / nu, (j + 1) / nv)]);
      }
      // La suture dorée, d'un tour à l'autre.
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(seq(84).map((u) => over(spire, u, 0.79, 0.002)), seq(84).map((u) => 0.013 * (1 - u * 0.6)), 4).tube(seq(84).map((u) => over(spire, u, 0.6, 0.001)), seq(84).map((u) => 0.008 * (1 - u * 0.6)), 3);
      // La bouche, derrière, et sa lèvre.
      const lip = seq(10).map((v) => { const q = v * TAU; return [0, 0.31 * 0.96 + Math.sin(q) * 0.31, -(0.15 + Math.cos(q) * 0.2)] as Vec3; });
      b.use('#ffdca0', { glow: 2, vary: 0, snow: 0 }).face(lip.slice(0, -1).map(([x, y, z]): Vec3 => [x + 0.02, y, z])).face(lip.slice(0, -1).map(([x, y, z]): Vec3 => [x + 0.02, y, z]).reverse());
      limb(b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }), lip, 0.016, 5, [1, 0, 0]);
      // Des lucarnes de lumière, une par demi-tour.
      for (let k = 1; k < 9; k++) { const u = (k * 0.62 - 0.06) / o.turns; const s = o.shrink ** (u * o.turns); if (k === 5 || k === 6) continue; onto(b, spire, u, 0.4, () => b.size(s, s, s, () => b.pitch(Math.PI / 2, () => { b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.066, -0.01], [0.066, 0.012], [0.05, 0.014]], 14); b.use(k % 2 ? AQUA : LAMP, { glow: k % 2 ? 1 : 2, vary: 0, snow: 0 }).lathe([[0.051, 0.01], [0, 0.018]], 14); })), 0.002); }
      // Le porche : une coquille levée sur la porte.
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.04; const q = lerp(0.185, 0.155, v); return [-Math.sin(a) * q, 0.05 + Math.cos(a) * (q + 0.09) + (Math.round(u * 12) % 2 ? 0.008 : 0) * (1 - v), lerp(0.42, 0.24, v) - Math.cos(a) * 0.03 * (1 - v)]; };
      shell(b, hood, 12, 2, 0.02, (i) => nacre(b, i % 2 ? BLUSHED : NACRE), () => nacre(b, LILAC), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
      b.move(0, 0.05, 0.335, () => roundDoor(b, 0.105, { frame: GOLD, sill: NACRE, deep: 0.05, leaf: () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0 }); plate(b, disc(0.097, 0.14), 0.008); b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(0, 0.055, 0.0085, () => b.face(disc(0.034, 0, 12).map(([x, y]): Vec3 => [x, y, 0]))); } }));
    },
    roof: (b: Builder): void => {
      // Le corail tient la perle ; dessous, un collier de coquilles.
      for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4; limb(b.use(CORAL, { vary: 0.02, snow: 0.4 }), [ring(a, 0.02, 2.02), ring(a, 0.09, 2.12), ring(a, 0.14, 2.22), ring(a, 0.122, 2.34)], [0.026, 0.022, 0.018, 0.008], 6, [Math.cos(a), 0, -Math.sin(a)]); }
      b.use('#fff0d8', { glow: 3, vary: 0, snow: 0 }).move(0, 2.3, 0, () => b.ball(0.118, 0.118, 0.118, { detail: 2 }));
      for (let k = 0; k < 10; k++) b.turn((k / 10) * TAU, () => {
        const petal = (x: number, f: number): Vec3 => [x * lerp(0.03, 0.088, f), 2.0 + f * 0.1 + (x ? 0 : 0.012), 0.08 + f * 0.2];
        for (const s of [-1, 0]) { const quad = [petal(s, 1), petal(s + 1, 1), petal(s + 1, 0), petal(s, 0)]; for (const back of [0, 1]) { if (k % 2) nacre(b, CREAM); else team(b, 0); b.face(back ? [...quad].reverse() : quad, back ? 0.85 : 1); } }
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube([petal(-1, 1), petal(0, 1), petal(1, 1)], 0.007, 3);
      });
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 2.415, 0, () => b.lathe([[0.04, -0.012], [0.024, 0.02], [0.008, 0.06]], 8));
      pennon(b, [0, 2.44, 0], 0.5, 0.009, 0.3);
    },
    trade: (b: Builder): void => {
      plain.trade(b);
      // Ailleurs les boucliers flottent ; ici le corail du fût les porte, et leur dos est de nacre.
      for (let q = 0; q < 3; q++) b.turn((q / 3 + 0.02) * TAU, () => {
        const y = 1.17 + q * 0.07;
        limb(b.use(CORAL, { vary: 0.02, snow: 0.4 }), [[0, y - 0.21, 0.09], [0, y - 0.16, 0.235], [0, y - 0.06, 0.3], [0, y - 0.01, 0.352]], [0.034, 0.027, 0.021, 0.026], 6, [1, 0, 0]);
        for (const x of [-1, 1]) branch(b, [[0, y - 0.15, 0.245], [x * 0.05, y - 0.07, 0.29], [x * 0.085, y + 0.05, 0.345]], [0.018, 0.015, 0.012], 5);
        b.use('#fff1e2', { glow: 1, vary: 0.02, snow: 0.2 });
        b.move(0, y, 0.349, () => b.pitch(Math.PI / 2, () => b.size(1, 1, 1.28, () => b.lathe([[0, 0.012], [0.08, 0.006], [0.147, -0.012]], 18))));
      });
    },
    decor: (b: Builder): void => {
      for (const [x, z, r] of [[-0.24, 0.31, 0.024], [0.25, 0.3, 0.028], [0.3, 0.25, 0.018]]) pearl(b, x, 0.03 + r * 0.6, z, r, x < 0.27);
      starfish(b, 0.17, 0.034, 0.36, 0.034, '#f0b06a');
    },
  };
};

// ------------------------------------------------------------ le camp

const bivouac = (a: number): number => 0.71 + 0.028 * Math.sin(a * 2 + 1.4);
/** La place de l'abri et celle de la cible, les mêmes sur tous les terrains. */
const [TX, TZ] = [-0.15, -0.19];
const MARK: Vec3 = [0.45, 0, 0.16];

/** Un harpon : la hampe, sa ligature, une pointe à barbelures. */
function harpoon(b: Builder, foot: Vec3, head: Vec3, metal = '#e0a24c', wood = salted(0.75)): void {
  b.use(wood, { vary: 0.03, snow: 0.3 }).tube([foot, head], [0.011, 0.01], 5);
  upright(b, head, along(foot, head, 2), () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.011, -0.07], [0.0155, -0.06], [0.0155, -0.025], [0.011, -0.015]], 6);
    b.use(metal, { glow: 1, vary: 0.02, snow: 0.2 }).size(1, 1, 0.45, () => { b.lathe([[0.012, -0.005], [0.01, 0.045], [0.034, 0.05], [0, 0.135]], 6, { smooth: false }); });
  });
}
/** Des harpons plantés dans la cible, dans son repère à plat ; un bout de ligne traîne. */
function struck(b: Builder, spots: readonly Flat[], wood = salted(0.75)): void {
  b.pitch(Math.PI / 2, () => {
    for (const [k, [x, z]] of spots.entries()) {
      const tail: Vec3 = [x * 1.4, 0.3, z * 1.3 + 0.07];
      b.use(wood, { vary: 0.04, snow: 0.2 }).tube([[x, 0.012, z], tail], 0.0095, 5);
      const p = along([x, 0.012, z], tail, 0.72);
      b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.2 });
      upright(b, p, tail, () => b.lathe([[0.0095, 0], [0.0145, 0.004], [0.0145, 0.036], [0.0095, 0.04]], 6));
      if (!k) rope(b, [tail, add(tail, [0.05, -0.02, 0.1]), add(tail, [0.02, -0.12, 0.19])], 0.0045);
    }
  });
}
/** Un cormoran dressé, le collier du maître au cou ; \`open\` : il fait sécher ses ailes. */
function cormorant(b: Builder, s = 1, open = false): void {
  const [ink, sheen] = ['#4a606b', '#6d8a95'];
  b.size(s, s, s, () => {
    b.use(ink, { vary: 0.03, snow: 0.3 }).move(0, 0.07, 0, () => b.pitch(-0.35, () => b.ball(0.037, 0.07, 0.035)));
    b.use('#e9dfcb', { vary: 0.02, snow: 0 }).move(0, 0.082, 0.021, () => b.pitch(-0.3, () => b.ball(0.022, 0.044, 0.018, { detail: 0 })));
    b.use(ink, { vary: 0.03, snow: 0.2 }).tube([[0, 0.12, 0.01], [0, 0.165, 0.028], [0, 0.2, 0.012], [0, 0.222, 0.026]], [0.022, 0.016, 0.014, 0.018], 6);
    b.use(WHITE, { tint: 1, vary: 0 }).tube([[0, 0.142, 0.018], [0, 0.156, 0.025]], 0.022, 6);
    b.use(ink, { vary: 0.03 }).move(0, 0.226, 0.032, () => b.ball(0.02, 0.018, 0.024, { detail: 0 }));
    b.use('#f0b13c', { snow: 0, vary: 0 }).tube([[0, 0.224, 0.05], [0, 0.224, 0.085], [0, 0.212, 0.094]], [0.008, 0.006, 0.002], 4);
    b.use(sheen, { vary: 0.03, snow: 0.4 }).blade([0, 0.03, -0.03], [0, -0.6, -0.6], 0.11, 0.05, [0, 0.7, -0.7]);
    for (const q of [-1, 1]) {
      if (!open) { b.use(sheen, { vary: 0.03, snow: 0.4 }).move(q * 0.031, 0.072, -0.012, () => b.pitch(-0.4, () => b.ball(0.014, 0.058, 0.03, { detail: 0 }))); continue; }
      for (let k = 0; k < 5; k++) { const a = 0.75 - k * 0.42; b.use(k % 2 ? sheen : ink, { vary: 0.04, snow: 0.4 }).blade([q * (0.02 + k * 0.012), 0.118 - k * 0.006, -0.008], [q * Math.cos(a), Math.sin(a) * 0.9, -0.12], 0.13 - Math.abs(k - 1) * 0.014, 0.046, [0, 0.2, 1]); }
    }
  });
}
/** Une roue à rayons, l'essieu le long de x. */
function cartwheel(b: Builder, r: number, n: number, rim: string, hub: string): void {
  b.roll(Math.PI / 2, () => {
    b.use(rim, { vary: 0.03, snow: 0.3 }).lathe([[r * 0.8, -0.01], [r, -0.01], [r, 0.01], [r * 0.8, 0.01], [r * 0.8, -0.01]], 12);
    b.use(hub, { vary: 0.02, snow: 0.3 });
    for (let k = 0; k < n; k++) b.turn((k * TAU) / n, () => b.tube([[0, 0, 0], [0, 0, r * 0.84]], r * 0.07, 3));
    b.lathe([[0, -0.018], [r * 0.24, -0.016], [r * 0.24, 0.016], [0, 0.018]], 7);
  });
}

/** Bronze : les harponneurs ont couché leur navire sur le flanc et tendu la voile devant. */
const camp2 = (() => {
  const h = hull({ long: 1.06, beam: 0.88, deep: 0.34, sheer: 0.09, at: [-0.09, 0.42, -0.29], yaw: Math.PI, lean: 1.25, afloat: true });
  const [ax, az, high] = [-0.15, 0.02, 1.02];
  /** La voile : un bas qui se lève devant et derrière, une pointe. */
  const tent: Spot = (u, v) => {
    const a = u * TAU;
    const w = Math.max(0, 1 - v);
    const front = Math.max(0, Math.cos(a)) ** 3;
    const back = Math.max(0, -Math.cos(a));
    const low = 0.47 + 0.15 * front + 0.27 * back;
    const r = (0.4 - 0.1 * back) * w * (1 - 0.22 * Math.sin(clamp(v, 0, 1) * Math.PI)) * (1 - 0.05 * w * Math.abs(Math.sin(u * 7 * Math.PI)));
    return [ax + Math.sin(a) * r, lerp(low, high, v), az + Math.cos(a) * r];
  };
  return {
    base: (b: Builder): void => beach(b, bivouac, { tufts: 7, bits: 9 }),
    walls: (b: Builder): void => {
      for (const s of [1, -1]) {
        lining(b, flank(h, s, true), 9, 0, 3);
          clinker(b, flank(h, s, true), { rows: 6, cols: 9, under: null, paint: (k) => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.7 }) : b.use(salted((k % 2 ? 0.05 : 0.5) + b.random() * 0.45), { vary: 0.012, snow: 0.8 })) });
        b.use(salted(0.1), { vary: 0.03, snow: 0.6 }).tube(seq(12).map((f) => h(f, s)), 0.022, 5);
      }
      limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.6 }), seq(12).map((f) => add(h(f, 0), [0, -0.006, -0.02])), 0.03, 6, [0, 1, 0]);
      // Les membrures du dedans, trois bancs.
      for (const f of [0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86]) b.use(salted(0.85), { vary: 0.03, snow: 0.1 }).tube([-0.92, -0.6, -0.25, 0.1, 0.45, 0.8].map((s) => { const p = h(f, s); return add(p, [0, 0.006, 0.03]); }), 0.013, 4);
      const bow = h(0.965, 0);
      b.move(bow[0] - 0.02, bow[1], bow[2] - 0.03, () => b.turn(Math.PI, () => ram(b, 0.66)));
      for (const u of [0.26, 0.42, 0.58, 0.74]) onto(b, flank(h, 1, true), u, 0.82, () => roundShield(b, 0.075), 0.012);
      // Des cales de galets tiennent la coque.
      for (const [x, z] of [[-0.55, 0.02], [-0.42, 0.06], [0.15, 0.05], [0.27, 0.0]]) pebble(b, x, 0.03, z - 0.02, 0.055);
    },
    roof: (b: Builder): void => {
      cloth(b, tent, 28, 5, (i, j) => (j === 4 || (i >> 1) % 7 === 1 || (i >> 1) % 7 === 5 || (i >> 1) % 7 === 3 ? team(b, 0.004) : b.use((i >> 1) % 2 ? '#fbf1d8' : '#efdfb9', { vary: 0.02, snow: 0.6 })));
      teeth(b, tent, 28, 0.06, (i) => (i % 2 ? cream(b, 0.004) : team(b, 0.004)));
      b.use(HEMP, { vary: 0.03 }).tube(seq(28).map((u) => over(tent, u, 0.8, 0.01)), 0.009, 4);
      // Le mât, les avirons qui lèvent le bord, les haubans.
      spar(b, [ax, 0.4, az], [ax, 1.42, az], 0.018, 0.4, 7);
      spar(b, [ax - 0.3, 1.19, az + 0.025], [ax + 0.3, 1.19, az + 0.025], 0.013, 0.8);
      b.use('#f6e8c8', { vary: 0.02, snow: 0.7 }).tube([-0.27, -0.14, 0, 0.14, 0.27].map((x, k): Vec3 => [ax + x, 1.165 - (k % 2) * 0.012, az + 0.03]), [0.014, 0.034, 0.036, 0.034, 0.014], 7);
      for (const x of [-0.2, -0.07, 0.07, 0.2]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).tube([[ax + x - 0.012, 1.16, az + 0.03], [ax + x + 0.012, 1.16, az + 0.03]], 0.039, 7);
      for (const s of [-1, 1]) rope(b, [[ax, 1.38, az], [ax + s * 0.3, 1.19, az + 0.025]], 0.004);
      for (const u of [0.115, 0.885]) { const p = tent(u, 0); oar(b, add(p, [0, 0.1, 0]), [p[0] * 1.04, -0.12, p[2] + 0.02], 0.013, PATINA); rope(b, [p, [p[0] + (u < 0.5 ? 0.14 : -0.14), 0.03, p[2] + 0.14]], 0.005); }
      // Deux mâchoires de baleine font la porte.
      for (const s of [-1, 1]) limb(b.use('#f3ead8', { vary: 0.02, snow: 0.6 }), [[ax + s * 0.19, -0.12, 0.38], [ax + s * 0.215, 0.18, 0.4], [ax + s * 0.185, 0.4, 0.42], [ax + s * 0.095, 0.59, 0.43], [ax - s * 0.03, 0.68, 0.43]], [0.036, 0.034, 0.028, 0.02, 0.009], 7, [0, 0, 1]);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(ax, 0.645, 0.43, () => b.pitch(Math.PI / 2, () => b.lathe([[0, -0.03], [0.04, -0.028], [0.04, 0.028], [0, 0.03]], 9)));
      pennon(b, [ax, 1.24, az], 0.42, 0.012, 0.32);
    },
    trade: (b: Builder): void => {
      b.move(...MARK, () => b.turn(-0.16, () => {
        for (const s of [-1, 1]) spar(b, [s * 0.19, -0.15, 0.07], [s * 0.035, 0.58, -0.05], 0.018, 0.5);
        spar(b, [0, -0.15, -0.2], [0, 0.56, -0.055], 0.017, 0.3);
        b.move(0, 0.31, 0.05, () => b.pitch(-0.2, () => { bullseye(b, 0.2, { rim: () => b.use(HEMP, { vary: 0.03, snow: 0.3 }), heart: () => b.use('#f0bd68', { glow: 1, vary: 0.02, snow: 0.2 }) }); struck(b, [[0.03, 0.02], [-0.1, 0.05], [0.09, -0.08]]); }));
      }));
      // La barque légère sur ses rouleaux, les harpons dedans.
      b.move(-0.42, 0.045, 0.32, () => b.turn(0.7, () => {
        for (const z of [-0.11, 0.1]) b.use(salted(0.1), { vary: 0.04, snow: 0.3 }).tube([[-0.13, -0.015, z], [0.13, -0.015, z]], 0.024, 7);
        const s = boat(b, { long: 0.44, beam: 0.19, deep: 0.095, sheer: 0.045, rows: 4, cols: 7, seats: [0.35], under: '#b39a78' });
        b.move(0, 0.03, 0.18, () => b.turn(-Math.PI / 2, () => ram(b, 0.45)));
        for (const q of [-1, 1]) onto(b, flank(s, q, true), q > 0 ? 0.8 : 0.2, 0.62, () => eye(b, 0.026), 0.009);
        harpoon(b, [-0.02, 0.085, -0.16], [0.04, 0.17, 0.2]);
        harpoon(b, [0.03, 0.085, -0.15], [-0.03, 0.15, 0.18]);
      }));
      // Le râtelier, au pied de la poupe.
      b.move(0.53, 0, -0.14, () => b.turn(-1.0, () => {
        for (const s of [-1, 1]) spar(b, [s * 0.13, -0.2, 0], [s * 0.13, 0.36, 0], 0.015, 0.3, 5);
        spar(b, [-0.18, 0.33, 0], [0.18, 0.33, 0], 0.012, 0.8, 5);
        for (let k = 0; k < 4; k++) harpoon(b, [-0.1 + k * 0.066, 0, 0.12], [-0.1 + k * 0.068, 0.56 + (k % 2) * 0.05, -0.05]);
      }));
    },
    decor: (b: Builder): void => {
      firepit(b, 0.13, 0.5, 0.08);
      basket(b, 0.2, 0.0, 0.85, CATCH[1], 0.02);
      coil(b, -0.16, 0.03, 0.56, 0.05);
      jar(b, -0.36, -0.02, 0.95, '#c8703f', 0.02);
      starfish(b, 0.32, 0.034, 0.52, 0.045);
      gull(b, add(h(0.2, 1), [0, 0.02, 0]), 0.7, 0.95);
    },
  };
})();

/** Moyen Âge : deux loges à filets, hautes et étroites comme on les serre sur la grève ; les cormorans au perchoir. */
const camp3 = (() => {
  const beam = salted(0.02);
  /** Une loge, le pignon vers +z : bardage, portes de grenier, poutre de levage, carène. */
  const loft3 = (b: Builder, x: number, z: number, w: number, d: number, eave: number, peak: number, tone: string, own: readonly number[]) => b.move(x, 0, z, () => {
    b.use(LIME, { vary: 0.02, snow: 0.3 });
    loft(b, oblong(w, d, 0.015), [[0.02, -0.3], [0.02, 0.05], [0, 0.06], [0, 0.11]], false);
    const paint = (k: number): void => void b.use(mix(tone, salted(b.random()), 0.2 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
    b.use(tone, { vary: 0.01, snow: 0.2 });
    loft(b, oblong(w, d, 0.006), [[0, 0.11], [0, eave + 0.02]], false);
    walls(b, w, d, (len, side) => {
      for (let k = 0; k < 6; k++) { const px = ((k + 0.5) / 6 - 0.5) * (len - 0.04); if (side === 0 && Math.abs(px) < 0.14) continue; b.use(PEBBLES[(k * 5 + side) % 6], { vary: 0.05, snow: 0.4 }).move(px, 0.06, 0.004, () => b.ball(0.036, 0.03, 0.016, { detail: 0 })); }
      siding(b, () => len / 2, 0.11, eave, Math.round((eave - 0.11) / 0.085), paint);
      b.use(FOAM, { vary: 0.03, snow: 0.3 });
      for (const s of [-1, 1]) plate(b, box(0.026, eave - 0.11, s * (len / 2 - 0.01), 0.11), 0.016);
      if (side % 2) for (let y = 0.42; y < eave - 0.2; y += 0.36) b.move(0.02, y, 0.012, () => sash(b, 0.09, 0.13, { frame: FOAM, lit: side === 1, bars: [1, 1] }));
      if (side % 2 === 0) cheek(b, len, eave, peak - 0.02, 5, paint);
    });
    b.turn(-Math.PI / 2, () => {
      const roof = carene(d + 0.12, w + 0.1, eave - 0.03, peak, 0.04, 0.03);
      for (const s of roof) {
        tiles(b, s, { rows: 6, wide: 0.085, tip: 0.08, under: '#8f8371', paint: ringed(b, SHAKES, own, []) });
        for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.25, 0.5, 0.75, 1].map((v) => over(s, u, v, 0.008)), 0.015, 4, [1, 0, 0]);
      }
      limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.12, -0.6, 0, 0.6, 1.12].map((q): Vec3 => [q * (d / 2 + 0.06), peak + 0.012 + 0.03 * q * q, 0]), [0.012, 0.022, 0.022, 0.022, 0.012], 6, [0, 0, 1]);
    });
  });
  /** Une porte de grenier peinte, sa croix de planches. */
  const hatch = (b: Builder, w: number, h: number): void => { b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }); plate(b, box(w, h), 0.012); b.use(CREAM, { vary: 0.02, snow: 0.3 }); for (const y of [0.012, h - 0.034]) b.move(0, 0, 0.012, () => plate(b, box(w, 0.022, 0, y), 0.006)); for (const s of [-1, 1]) bar(b, [(-s * w) / 2 + s * 0.01, 0.03, 0.016], [(s * w) / 2 - s * 0.01, h - 0.03, 0.016 + s * 0.001], 0.018, 0.006, [1, 0, 0]); };
  return {
    base: (b: Builder): void => { beach(b, bivouac, { tufts: 6, bits: 9 }); deck(b, -0.15, 0.3, 0.02, 0.32, 0.05, 6); },
    walls: (b: Builder): void => {
      loft3(b, -0.17, -0.2, 0.37, 0.42, 1.12, 1.66, WASHED, [3, 4]);
      loft3(b, 0.21, -0.31, 0.33, 0.38, 0.74, 1.22, '#bcd3ca', [4]);
      b.move(-0.15, 0.05, 0.022, () => roundDoor(b, 0.12, { frame: FOAM, sill: '#d6ccb8', metal: '#4a4542' }));
      b.move(-0.17, 0.5, 0.022, () => hatch(b, 0.16, 0.2));
      b.move(-0.17, 0.92, 0.022, () => sash(b, 0.11, 0.15, { frame: FOAM, lit: true, round: true, bars: [1, 1] }));
      b.move(0.21, 0.12, -0.108, () => hatch(b, 0.17, 0.24));
      b.move(0.21, 0.52, -0.108, () => sash(b, 0.1, 0.13, { frame: FOAM, lit: true, bars: [1, 1] }));
      // L'appentis de gauche : une demi-barque debout.
      b.move(-0.46, 0.0, -0.24, () => {
        const h = hull({ long: 1.16, beam: 0.34, deep: 0.16, sheer: 0.04, afloat: true });
        b.within([0, 0, 1, 0, 1, 0, 0, 0.1, 0, 1, 0, 0], () => { for (const s of [1, -1]) { clinker(b, part(flank(h, s, true), s > 0 ? 0.42 : 0, s > 0 ? 1 : 0.58), { rows: 4, cols: 6, under: '#a08f78', paint: (k) => void (k === 0 ? b.use(FOAM, { vary: 0.03, snow: 0.2 }) : b.use(salted(0.2 + b.random() * 0.6), { vary: 0.02, snow: 0.3 })) }); b.use(salted(0.1), { vary: 0.03, snow: 0.4 }).tube(seq(8).map((f) => h(lerp(0.42, 1, f), s)), 0.014, 5); } });
        for (const y of [0.26, 0.42]) b.use(salted(0.8), { vary: 0.03, snow: 0.6 }).move(0, y, 0.0, () => b.box(0.25 - y * 0.16, 0.014, 0.12, { bevel: 0 }));
      });
    },
    roof: (b: Builder): void => {
      // La poutre de levage, son filet plein de prises.
      spar(b, [-0.17, 1.34, -0.02], [-0.17, 1.34, 0.26], 0.02, 0.1);
      rope(b, [[-0.17, 1.33, 0.22], [-0.17, 0.98, 0.22]], 0.006);
      b.move(-0.17, 0.78, 0.22, () => { b.use(NET, { vary: 0.05, snow: 0.2 }).lathe([[0, 0], [0.06, 0.03], [0.075, 0.09], [0.04, 0.17], [0.01, 0.21]], 8, { smooth: false }); for (let k = 0; k < 6; k++) fish(b, Math.sin(k * 1.05) * 0.05, 0.05 + (k % 3) * 0.035, Math.cos(k * 1.05) * 0.055, k * 1.05 + 1.2, 0.7, CATCH[k % 4]); });
      pennon(b, [-0.17, 1.64, -0.16], 0.42, 0.012, 0.34);
      // La voile qui protège l'entrée, au droit de la grande loge.
      const [back, front] = [0.03, 0.34];
      for (const s of [-1, 1]) spar(b, [-0.15 + s * 0.2, -0.15, front - 0.015], [-0.15 + s * 0.2, 0.385, front - 0.015], 0.013, 0.4, 5);
      b.move(-0.15, 0, 0, () => awning(b, 0.36, [0.47, back], [0.38, front], 5, 1.06, 0.012));
    },
    trade: (b: Builder): void => {
      b.move(...MARK, () => b.turn(-0.16, () => {
        for (const s of [-1, 1]) spar(b, [s * 0.18, -0.15, 0.09], [s * 0.05, 0.56, -0.03], 0.018, 0.3);
        spar(b, [0, -0.15, -0.2], [0, 0.54, -0.05], 0.016, 0.2);
        b.move(0, 0.31, 0.055, () => b.pitch(-0.2, () => { bullseye(b, 0.205, { rim: () => b.use('#cda566', { vary: 0.03, snow: 0.3 }), heart: () => b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }) }); struck(b, [[0.02, -0.015], [-0.09, -0.06], [0.08, 0.07]]); }));
      }));
      // Le perchoir des cormorans.
      b.move(-0.44, 0, 0.32, () => b.turn(0.3, () => {
        spar(b, [0, -0.2, 0], [0, 0.34, 0], 0.017, 0.2);
        spar(b, [-0.15, 0.345, 0], [0.15, 0.345, 0], 0.014, 0.6);
        b.use(WHITE, { tint: 1, vary: 0.02 }).tube([[-0.11, 0.345, 0], [0.11, 0.345, 0]], 0.019, 6);
        for (const [x, a, on] of [[-0.075, 0.2, 1], [0.09, -0.35, 0]] as const) b.move(x, 0.358, 0, () => b.turn(a, () => cormorant(b, 1.15, !!on)));
      }));
      // Un tonneau de harpons.
      b.move(0.1, 0.02, 0.24, () => { cask(b, 0.75); for (let k = 0; k < 5; k++) { const a = k * 1.26; harpoon(b, [Math.sin(a) * 0.012, 0.03, Math.cos(a) * 0.012], [Math.sin(a) * 0.05, 0.36 + (k % 2) * 0.05, Math.cos(a) * 0.05], '#8d949a'); } });
    },
    decor: (b: Builder): void => {
      // Le filet sèche entre deux perches, au flanc gauche.
      const [p, q]: Vec3[] = [[-0.62, 0.46, 0.12], [-0.58, 0.5, -0.32]];
      for (const e of [p, q]) spar(b, [e[0], -0.2, e[2]], add(e, [0, 0.04, 0]), 0.015, 0.4, 5);
      net(b, (u, v) => { const m = along(q, p, u); return [m[0] - 0.05 * Math.sin(v * 3) * (1 - v), lerp(0.06, m[1] - 0.05 * Math.sin(u * Math.PI), v), m[2]]; }, 6, 5, 5);
      coil(b, 0.42, 0.03, 0.47, 0.05);
      basket(b, 0.26, 0.46, 0.9, CATCH[0], 0.02);
      starfish(b, -0.1, 0.034, 0.58, 0.045);
      gull(b, [0.21, 1.245, -0.18], 0.5, 0.95);
    },
  };
})();

/** Industrie : le pavillon de la jetée sur ses pieux, son bulbe, une cabine de bain sur roues ; le tir et le ballon. */
const camp4 = (plain: Craft) => {
  const floor = 0.085;
  const [r, wall] = [0.355, 0.5];
  const n = 12;
  const bulb: Flat[] = [[0.2, 0.7], [0.262, 0.76], [0.282, 0.85], [0.262, 0.94], [0.2, 1.04], [0.12, 1.13], [0.055, 1.22], [0.02, 1.32], [0, 1.4]];
  return {
    base: (b: Builder): void => {
      beach(b, bivouac, { slab: '#d9cdb6', lawn: 0.92, tufts: 5, bits: 8 });
      // La mer passe sous le plancher.
      b.move(TX, 0, TZ, () => {
        b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.525, 0.03], [0.52, 0.055], [0.49, 0.055], [0.485, 0.03]], 28);
        pool(b, 0, 0.49, 0, TAU, 0.044, 24, '#5db8c4');
        for (const q of [0.4, 2.0, 3.4, 5.1]) b.use('#d3f0ee', { glow: 1, snow: 0, vary: 0 }).turn(q, () => b.face([[-0.05, 0.0455, 0.466], [0.05, 0.0455, 0.466], [0.04, 0.0455, 0.456], [-0.04, 0.0455, 0.456]]));
        b.use(IRON, { vary: 0.02, snow: 0.2 });
        for (let k = 0; k < 10; k++) { const p = ring(((k + 0.5) / 10) * TAU, 0.405); b.tube([[p[0], -0.2, p[2]], [p[0], floor, p[2]]], 0.018, 6); }
        b.use(TEAK, { vary: 0.02, snow: 0.5 }).lathe([[0.4, floor - 0.018], [0.435, floor - 0.016], [0.435, floor + 0.004], [0, floor + 0.005]], 24);
        b.move(0, 0, 0.5, () => deck(b, 0, 0.34, -0.1, 0.09, floor + 0.006, 5, () => void b.use(salted(0.3 + b.random() * 0.5), { vary: 0.02, snow: 0.7 })));
      });
    },
    walls: (b: Builder) => b.move(TX, 0, TZ, () => {
      // Douze travées de bois peint et de verre, des colonnettes blanches.
      for (let k = 0; k < n; k++) {
        const wide = 2 * r * Math.sin(Math.PI / n);
        b.turn((k / n) * TAU, () => b.move(0, floor, r * Math.cos(Math.PI / n), () => {
          b.use(k % 2 ? PAINT : '#bcd6cd', { vary: 0.01, snow: 0.2 }).face(box(wide, 0.13).map(([x, y]): Vec3 => [x, y, 0]));
          if (k) { b.use(k % 2 ? WHITE : CREAM, { tint: k % 2 ? 1 : 0, vary: 0, snow: 0.2 }); plate(b, [[0, 0.02], [0.045, 0.065], [0, 0.11], [-0.045, 0.065]], 0.005); }
          const on = k % 4 === 1;
          b.use(on ? LAMP : GLASS, { glow: on ? 2 : 1, vary: 0.02, snow: 0 }).face(box(wide, 0.24, 0, 0.13).map(([x, y]): Vec3 => [x, y, 0]));
          b.use(PAINT, { vary: 0, snow: 0.2 }).face(box(wide, 0.014, 0, 0.125).map(([x, y]): Vec3 => [x, y, 0.005])).face(box(wide, 0.01, 0, 0.29).map(([x, y]): Vec3 => [x, y, 0.004])).face(box(0.012, 0.24, 0, 0.13).map(([x, y]): Vec3 => [x, y, 0.005]));
        }));
        b.turn(((k + 0.5) / n) * TAU, () => b.move(0, floor, r + 0.004, () => b.use(PAINT, { vary: 0.01, snow: 0.2 }).lathe([[0.02, 0], [0.013, 0.03], [0.011, 0.36], [0.024, 0.4], [0.024, 0.42]], 7)));
      }
      b.use(PAINT, { vary: 0.01, snow: 0.3 }).move(0, floor - 0.005, r - 0.05, () => plate(b, box(0.31, 0.4), 0.062));
      b.move(0, floor, r + 0.014, () => roundDoor(b, 0.125, { frame: FOAM, sill: DRESSED, metal: '#d9a441' }));
    }),
    roof: (b: Builder): void => {
      b.move(TX, 0, TZ, () => {
        // La marquise de tôle, son lambrequin de bois découpé.
        const skirtRoof: Flat[] = [[0.485, wall - 0.03], [0.4, wall + 0.045], [0.3, wall + 0.085], [0.225, wall + 0.1]];
        gored(b, skirtRoof, 24, (i, j) => b.use((i >> 1) % 2 ? '#a9c6c1' : j ? '#c4d8d2' : '#bcd3cd', { vary: 0.015, snow: 0.9 }));
        for (let k = 0; k < 24; k++) { const [p, m, q] = [0, 0.5, 1].map((f) => ring(((k + f) / 24) * TAU, 0.485, wall - 0.03 - (f === 0.5 ? 0.06 : 0))); const e = [p, q].map((s): Vec3 => add(s, [0, -0.022, 0])); const line = [e[0], m, e[1], q, p]; for (const back of [0, 1]) { if (k % 2) b.use(PAINT, { vary: 0, snow: 0.3 }); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }); b.face(back ? [...line].reverse() : line, back ? 0.85 : 1); } }
        b.use('#7d8c92', { vary: 0, snow: 0 }).lathe([[0.2, wall - 0.02], [0.48, wall - 0.034]], 20);
        // Le tambour à hublots, le bulbe à côtes.
        b.use(PAINT, { vary: 0.01, snow: 0.2 }).lathe([[0.23, wall + 0.09], [0.23, 0.68], [0.255, 0.695], [0.255, 0.712], [0.19, 0.716]], 20);
        for (let k = 0; k < 8; k++) b.turn(((k + 0.5) / 8) * TAU, () => b.move(0, 0.64, 0.228, () => porthole(b, 0.026, k % 2 === 0, '#d9a441', undefined, 9)));
        gored(b, bulb, 16, (i, j) => (i % 2 === 0 && j < 5 ? team(b, 0) : b.use(j >= 6 ? '#d9a441' : i % 2 ? '#f7efdd' : '#9fc0ba', { glow: j >= 6 ? 1 : 0, vary: 0.01, snow: 0.8 })));
        b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(0, 1.37, 0, () => b.lathe([[0.014, 0], [0.03, 0.022], [0.012, 0.045], [0, 0.09]], 8));
        pennon(b, [0, 1.38, 0], 0.4, 0.011, 0.34);
      });
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // La cabine de bain, à rayures, qu'un cheval roulait jusqu'à l'eau.
      b.move(-0.45, 0, 0.35, () => b.turn(0.5, () => {
        for (const s of [-1, 1]) for (const z of [-0.075, 0.075]) b.move(s * 0.108, 0.065, z, () => cartwheel(b, 0.065, 6, TEAK, '#d9a441'));
        b.use(TEAK, { vary: 0.03, snow: 0.3 }).move(0, 0.08, 0, () => b.box(0.21, 0.02, 0.24, { bevel: 0 }));
        b.move(0, 0.1, 0, () => walls(b, 0.18, 0.2, (len, side) => {
          const m = side % 2 ? 6 : 6;
          for (let k = 0; k < m; k++) { if (k % 2) b.use(PAINT, { vary: 0.01, snow: 0.2 }); else b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }); const [x0, x1] = [(k / m - 0.5) * len, ((k + 1) / m - 0.5) * len]; const peak = (x: number): number => (side % 2 ? 0.2 : 0.2 + (0.09 - Math.abs(x)) * 1.05); b.face([[x0, 0, 0], [x1, 0, 0], [x1, peak(x1), 0], [x0, peak(x0), 0]]); }
          if (side === 0) { b.use(TEAK, { vary: 0.03, snow: 0.1 }); plate(b, box(0.075, 0.15), 0.006); b.move(0, 0.115, 0.006, () => porthole(b, 0.017, true, '#d9a441', LAMP, 8)); }
        }));
        for (const s of [-1, 1]) { const quad: Vec3[] = [[s * 0.115, 0.29, 0.125], [s * 0.115, 0.29, -0.125], [0, 0.405, -0.125], [0, 0.405, 0.125]]; b.use('#9fc0ba', { vary: 0.02, snow: 0.9 }).face(s > 0 ? quad : [...quad].reverse()).face((s > 0 ? [...quad].reverse() : quad).map((p) => add(p, [0, -0.006, 0])), 0.7); }
        for (let k = 0; k < 3; k++) b.use(salted(0.7), { vary: 0.03, snow: 0.5 }).move(0, 0.07 - k * 0.028, 0.14 + k * 0.03, () => b.box(0.09, 0.012, 0.028, { bevel: 0 }));
      }));
      gaslight(b, 0.16, 0.34, 0.3);
      starfish(b, -0.1, 0.04, 0.55, 0.045);
      gull(b, [0.02, 0.105, 0.24], 0.4, 0.9);
    },
  };
};

/** Atome : le poste de secours sur ses jambes, les planches plantées dans le sable. */
const camp5 = (plain: Craft) => {
  const [floor, w, d] = [0.36, 0.46, 0.32];
  const [cx, cz] = [-0.15, -0.27];
  const wing: Spot = (u, v) => { const q = u * 2 - 1; return [q * 0.38, floor + 0.46 + 0.13 * Math.abs(q) ** 1.6 + (1 - v) * 0.06, lerp(0.33, -0.25, v) + 0.05 * q * q * (1 - v * 2)]; };
  return {
    base: (b: Builder): void => beach(b, bivouac, { tufts: 7, bits: 10 }),
    walls: (b: Builder) => b.move(cx, 0, cz, () => {
      // Quatre jambes ouvertes, le plancher, la rampe.
      b.use('#ffffff', { vary: 0, snow: 0.2 });
      for (const s of [-1, 1]) for (const z of [-0.17, 0.2]) { b.tube([[s * 0.36, -0.2, z * 1.15], [s * 0.25, floor - 0.02, z]], [0.022, 0.017], 6); }
      for (const z of [-0.18, 0.215]) for (const s of [-1, 1]) b.tube([[s * 0.32, 0.1, z * 1.04], [-s * 0.26, floor - 0.05, z]], 0.009, 4);
      b.move(0, 0, -0.26, () => deck(b, 0, 0.66, 0, 0.58, floor, 11, () => void b.use(b.random() < 0.5 ? '#d9b98a' : '#cda873', { vary: 0.03, snow: 0.7 })));
      const edge = oblong(0.65, 0.57, 0.01);
      railing(b, skirt(edge.map(([x, z]): Flat => [x, z + 0.03]), 0, 1), 0.075, 0.925, 16, floor, 0.12, { paint: () => void b.use('#ffffff', { vary: 0, snow: 0.3 }), rails: 2, r: 0.007, inset: -0.01, fine: 1 });
      // La cabine blanche, sa ceinture de couleur, ses hublots.
      const plan = oblong(w, d, 0.07, 4);
      const band = (y0: number, y1: number, out: number, paint: () => void): void => { paint(); loft(b, plan, [[out, y0], [out, y1]], false); };
      b.move(0, floor, -0.06, () => {
        band(0, 0.1, 0, () => b.use(PAINT, { vary: 0.005, snow: 0.2 }));
        band(0.1, 0.17, 0.003, () => team(b, 0));
        band(0.17, 0.5, 0, () => b.use(PAINT, { vary: 0.005, snow: 0.2 }));
        for (const x of [-0.16, 0.16]) b.move(x, 0.285, d / 2 + 0.002, () => porthole(b, 0.046, x > 0));
        for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, 0.285, w / 2 + 0.002, () => porthole(b, 0.05, s < 0)));
        b.turn(Math.PI, () => { for (const x of [-0.12, 0.12]) b.move(x, 0.285, d / 2 + 0.002, () => porthole(b, 0.046, x < 0)); });
        b.move(0, 0.005, d / 2 + 0.002, () => roundDoor(b, 0.115, { frame: MINT, sill: '#ffffff', step: 0.05, leaf: () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0 }); plate(b, disc(0.106, 0.14), 0.008); b.move(0, 0.105, 0.008, () => porthole(b, 0.038, true)); } }));
      });
      // La rampe descend devant la porte.
      for (let k = 0; k < 9; k++) { const f = (k + 0.5) / 9; b.use(k % 2 ? '#d9b98a' : '#cda873', { vary: 0.03, snow: 0.7 }).move(0, lerp(floor - 0.02, 0.035, f), lerp(0.33, 0.7, f), () => b.pitch(0.74, () => b.box(0.21, 0.014, 0.05, { bevel: 0, middle: true }))); }
      for (const s of [-1, 1]) { b.use('#ffffff', { vary: 0, snow: 0.3 }).tube([[s * 0.11, floor + 0.12, 0.31], [s * 0.11, 0.14, 0.7]], 0.009, 5).tube([[s * 0.11, floor - 0.02, 0.32], [s * 0.11, 0.02, 0.7]], 0.011, 4); for (const f of [0.35, 0.98]) { const y = lerp(floor, 0.02, f); const z = lerp(0.31, 0.7, f); b.tube([[s * 0.11, y, z], [s * 0.11, y + 0.12, z]], 0.007, 3); } }
    }),
    roof: (b: Builder) => b.move(cx, 0, cz, () => {
      // Le toit en aile de mouette, rayé.
      shell(b, wing, 18, 3, 0.02, (i, j) => (j === 0 ? b.use('#ffffff', { vary: 0, snow: 0.8 }) : Math.floor(i / 1.5) % 3 === 1 ? team(b, 0) : b.use(Math.floor(i / 1.5) % 3 ? SHELLAC : MINT, { vary: 0, snow: 0.8 })), () => b.use('#e8efe9', { vary: 0, snow: 0 }), () => b.use('#ffffff', { vary: 0, snow: 0.7 }));
      // Le mât du drapeau, le porte-voix, le feu.
      b.use('#ffffff', { vary: 0, snow: 0.3 }).tube([[-0.29, floor, -0.22], [-0.29, 1.62, -0.22]], [0.014, 0.009], 6);
      pennon(b, [-0.29, 1.5, -0.22], 0.4, 0.009, 0.34);
      b.move(-0.29, 1.94, -0.22, () => starburst(b, 0.06, 10));
      b.move(0.05, floor + 0.49, -0.02, () => { b.use(SHELLAC, { vary: 0, snow: 0.4 }).lathe([[0.05, -0.03], [0.045, 0.015], [0.03, 0.03]], 10); b.use('#ffb34d', { glow: 3, vary: 0, snow: 0 }).move(0, 0.05, 0, () => b.ball(0.03, 0.034, 0.03)); });
      for (const s of [-1, 1]) b.move(s * 0.2, floor + 0.5, 0.18, () => b.turn(s * 0.5, () => b.pitch(Math.PI / 2 - 0.1, () => b.use(MUSTARD, { vary: 0, snow: 0.3 }).lathe([[0, -0.05], [0.014, -0.045], [0.014, 0], [0.05, 0.075], [0.042, 0.072], [0.01, 0.02]], 10))));
      b.move(-0.2, floor + 0.065, 0.305, () => lifebuoy(b, 0.05));
      b.move(0.2, floor + 0.065, 0.305, () => lifebuoy(b, 0.05));
    }),
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Les planches, debout dans le sable.
      const board = (tone: string, line: string, own = false): void => {
        const shape = (f: number): Flat[] => Array.from({ length: 14 }, (_, k): Flat => { const a = (k / 14) * TAU; return [Math.cos(a) * 0.052 * f * (1 - 0.18 * Math.sin(a)), 0.25 + Math.sin(a) * 0.27 * f]; });
        if (own) team(b, 0); else b.use(tone, { vary: 0.01, snow: 0.3 });
        b.slab(shape(1), 0.018);
        for (const back of [0, 1]) b.turn(back ? Math.PI : 0, () => { b.use(line, { vary: 0, snow: 0.2 }).face(box(0.014, 0.46, 0, 0.02).map(([x, y]): Vec3 => [x, y, 0.0105])); b.face(box(0.08, 0.02, 0, 0.33).map(([x, y]): Vec3 => [x, y, 0.011])); });
      };
      for (const [k, [x, z, a]] of ([[-0.64, 0.05, 0.35], [-0.56, 0.13, 0.25], [-0.47, 0.19, 0.15]] as const).entries()) b.move(x, 0, z, () => b.turn(a, () => b.roll(0.1 - k * 0.08, () => board([MINT, '', MUSTARD][k], k === 1 ? CREAM : NAVY, k === 1))));
      // Le canot de sauvetage, prêt à glisser.
      b.move(-0.41, 0.045, 0.42, () => b.turn(0.9, () => { for (const z of [-0.1, 0.1]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[-0.1, -0.015, z], [0.1, -0.015, z]], 0.018, 6); boat(b, { long: 0.44, beam: 0.18, deep: 0.085, sheer: 0.03, rows: 3, cols: 6, seats: [0.3, 0.6], trim: '#ffffff', under: '#d9b98a', paint: (k) => void (k === 1 ? b.use('#ffffff', { vary: 0, snow: 0.3 }) : b.use('#e98a4a', { vary: 0.02, snow: 0.3 })) }); }));
      // Un parasol, une serviette, un ballon.
      b.move(0.16, 0.03, 0.5, () => b.roll(-0.14, () => parasol(b, 0.15, 0.34, (k) => void (k % 2 ? cream(b, 0.004) : b.use(SEA, { vary: 0, snow: 0.6, sway: 0.004 })))));
      for (let k = 0; k < 4; k++) b.use(k % 2 ? CREAM : MUSTARD, { vary: 0.01, snow: 0.6 }).move(0.27, 0.034, 0.41 + k * 0.045, () => b.turn(0, () => b.box(0.1, 0.006, 0.045, { bevel: 0 })));
      b.move(0.06, 0.035, 0.36, () => gored(b, [[0, 0], [0.036, 0.012], [0.05, 0.05], [0.036, 0.088], [0, 0.1]], 8, (i) => (i % 2 ? b.use(CREAM, { vary: 0, snow: 0.2 }) : i % 4 ? b.use(SEA, { vary: 0, snow: 0.2 }) : team(b, 0))));
      gull(b, [cx + 0.31, floor + 0.13, cz + 0.2], 0.7, 0.95);
    },
  };
};

/** Une étoile de mer debout sur ses cinq pointes ; `v` va des pointes (0) au cœur (1), un creux à chaque aisselle. */
const seastar = (r: number, high: number, spin: number): Spot => (u, v) => {
  const a = u * TAU;
  const reach = lerp(0.36, 1, Math.abs(Math.cos(2.5 * (a - spin))) ** 3.4);
  const s = (1 - clamp(v, 0, 0.985)) * reach;
  return [Math.sin(a) * r * Math.sin((s * Math.PI) / 2) ** 0.92, high * (1 - s ** 2.3) + 0.015, Math.cos(a) * r * Math.sin((s * Math.PI) / 2) ** 0.92];
};
/** Étoiles : une étoile de mer fait la tente, un oursin de nacre dessous. */
const camp6 = (plain: Craft) => {
  const spin = Math.PI / 5;
  const star = seastar(0.56, 1.04, spin);
  const [nu, nv] = [40, 6];
  return {
    base: (b: Builder): void => {
      beach(b, bivouac, { tufts: 4, bits: 5 });
      b.move(TX, 0, TZ, () => { nacre(b, '#f4e7dc'); b.lathe([[0.46, -0.2], [0.46, 0.045], [0.445, 0.06], [0, 0.064]], 24); b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).lathe([[0.405, 0.06], [0.4, 0.068], [0.388, 0.068], [0.384, 0.06]], 24); });
    },
    walls: (b: Builder) => b.move(TX, 0, TZ, () => {
      // La loge : un oursin, ses côtes, ses perles.
      const line: Flat[] = [[0.31, 0.06], [0.33, 0.16], [0.325, 0.28], [0.285, 0.42], [0.2, 0.53], [0.09, 0.59], [0, 0.6]];
      gored(b, line, 20, (i, j) => nacre(b, mix((i >> 1) % 2 ? LILAC : BLUSHED, NACRE, 0.25 + (j % 2) * 0.3)));
      for (let k = 0; k < 10; k++) for (const [q, y] of [[0.334, 0.16]]) { const a = (k / 10) * TAU; if (Math.cos(a) > 0.75) continue; b.use(NACRE, { glow: 1, vary: 0, snow: 0.3 }).move(...ring(a, q, y), () => b.ball(0.02, 0.02, 0.02, { detail: 0 })); }
      for (const a of [1.26, -1.26]) b.turn(a, () => b.move(0, 0.28, 0.326, () => porthole(b, 0.046, Math.abs(a) < 2, GOLD, Math.abs(a) < 2 ? '#ffdca0' : AQUA)));
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.04; const q = lerp(0.2, 0.17, v); return [-Math.sin(a) * q, 0.06 + Math.cos(a) * (q + 0.085), lerp(0.45, 0.26, v) - Math.cos(a) * 0.03 * (1 - v)]; };
      shell(b, hood, 10, 2, 0.02, (i) => nacre(b, i % 2 ? BLUSHED : NACRE), () => nacre(b, LILAC), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
      b.move(0, 0.065, 0.36, () => roundDoor(b, 0.12, { frame: GOLD, sill: NACRE, deep: 0.03, step: 0.08, leaf: () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0 }); plate(b, disc(0.111, 0.14), 0.008); b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(0, 0.066, 0.0085, () => b.face(disc(0.04, 0, 12).map(([x, y]): Vec3 => [x, y, 0]))); } }));
    }),
    roof: (b: Builder) => b.move(TX, 0, TZ, () => {
      shell(b, star, nu, nv, 0.028, (i, j) => (j === 3 ? team(b, 0) : j === 2 || j === 4 ? nacre(b, CREAM) : b.use(mix(CORAL, '#ffffff', ((i * 3 + j) % 4) * 0.06), { vary: 0.015, snow: 0.7 })), () => nacre(b, '#fbe3d6'), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
      // Une rangée de perles sur chaque bras.
      for (let k = 0; k < 5; k++) for (const [v, r] of [[0.24, 0.019], [0.58, 0.027], [0.76, 0.027]]) { const p = over(star, ((spin + (k / 5) * TAU) / TAU) % 1, v, 0.006); b.use(v === 0.58 ? GOLD : NACRE, { glow: 1, vary: 0, snow: 0.4 }).move(...p, () => b.ball(r, r, r, { detail: 0 })); }
      // Au cœur, une petite turritelle porte le fanion.
      b.move(0, 0.99, 0, () => {
        const o = { turns: 4, r: 0.045, tube: 0.062, tall: 0.1, high: 0.46, shrink: 0.68 };
        const tip = turret(o);
        for (let i = 0; i < 36; i++) for (let j = 0; j < 3; j++) { nacre(b, j === 1 ? mix(LILAC, NACRE, (i >> 1) % 2 ? 0.6 : 0.1) : (i >> 1) % 2 ? NACRE : BLUSHED); b.face([tip(i / 36, j / 3), tip((i + 1) / 36, j / 3), tip((i + 1) / 36, (j + 1) / 3), tip(i / 36, (j + 1) / 3)]); }
        pearl(b, 0, 0.47, 0, 0.036);
        pennon(b, [0, 0.47, 0], 0.4, 0.01, 0.34);
      });
    }),
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      for (const [a, r] of [[2.2, 0.66], [2.9, 0.67], [3.9, 0.66]]) coral(b, ring(a, r, -0.02), [Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3], 0.08, 0.024, 1, a > 3 ? '#e8b4c8' : CORAL);
      for (const [x, z, r] of [[-0.5, 0.33, 0.03], [-0.43, 0.38, 0.02], [0.13, 0.36, 0.026]]) pearl(b, x, 0.03 + r * 0.6, z, r, x < 0.1);
      scallop(b, 0.1, 0.034, 0.53, 0.05, -0.3, PEARLY[1], 5);
      starfish(b, -0.32, 0.034, 0.5, 0.045, '#f0b06a');
    },
  };
};

// --------------------------------------------------------- la caserne

/** La plage d'une enceinte, l'ouverture de sa porte : les mêmes sur tous les terrains. */
const rampart = (a: number): number => 0.885 + 0.02 * Math.sin(a * 3 + 1);
const GAP = 0.045;
/** Le pont d'une coque à flot, de `f0` à `f1`, à plat à la hauteur `y`. */
function planked(b: Builder, h: Hull, f0: number, f1: number, y: number, n = 5, paint: () => void = () => void b.use(salted(0.6 + b.random() * 0.3), { vary: 0.02, snow: 0.8 })): void {
  const at = (f: number, s: number): Vec3 => { const p = h(f, s * 0.94); return [p[0], y, p[2]]; };
  for (let k = 0; k < n; k++) {
    const [p, q] = [lerp(f0, f1, k / n), lerp(f0, f1, (k + 1) / n)];
    const quad = [at(p, 1), at(q, 1), at(q, -1), at(p, -1)];
    const [e, g] = [sub(quad[1], quad[0]), sub(quad[3], quad[0])];
    paint();
    b.face(e[2] * g[0] - e[0] * g[2] > 0 ? quad : quad.reverse());
  }
}
/** Un pignon sous une carène, d'un seul morceau, face à +z. */
const gable = (w: number, foot: number, eave: number, ridge: number, p: number): Flat[] => {
  const up = [0, 0.3, 0.6, 0.85].map((v): Flat => [ogive(w, v, p), lerp(eave, ridge, v)]);
  return [[-w / 2, foot], [w / 2, foot], ...up, [0, ridge], ...[...up].reverse().map(([x, y]): Flat => [-x, y])];
};

/** Bronze : un port de guerre tout rond ; cinq galères sous leurs hangars, l'éperon vers la cour. */
const barracks2 = (plain: Craft) => {
  const sheds = [0.25, 0.375, 0.5, 0.625, 0.75].map((u) => (u === 0.5
    ? { a: u * TAU, w: 0.42, eave: 0.44, ridge: 0.84, r0: 0.42, r1: 0.9, bow: 0.3, beam: 0.26, main: true }
    : { a: u * TAU, w: 0.32, eave: 0.32, ridge: 0.6, r0: 0.47, r1: 0.89, bow: 0.36, beam: 0.2, main: false }));
  const p = 1.35;
  return {
    base: (b: Builder): void => {
      beach(b, rampart, { tufts: 5, bits: 8, clear: (a) => Math.cos(a) < 0.2 });
      // Les cales de halage, dallées ; la cour de sable cerclée d'émail.
      b.use('#c9c0b0', { vary: 0.03, snow: 0.7 });
      sector(b, 0.45, 0.86, 0.215 * TAU, 0.785 * TAU, 0.042, 14);
      b.move(0, 0, 0.12, () => {
        team(b, 0);
        b.lathe([[0.43, 0.026], [0.42, 0.044], [0.4, 0.045]], 28);
        b.use('#f3e2b6', { vary: 0.015, snow: 0.8 }).lathe([[0.4, 0.045], [0, 0.047]], 28);
      });
    },
    walls: (b: Builder): void => {
      // Devant, un mur bas de chaux sur ses galets, une lisse de bois, les boucliers de l'équipage.
      for (const [u0, u1] of [[GAP, 0.213], [0.787, 1 - GAP]]) {
        b.use(LIME, { vary: 0.012, snow: 0.2 });
        curtain(b, 0.82, 0.06, -0.3, 0.19, u0, u1, 6);
        b.use(PATINA, { vary: 0.02, snow: 0.6 });
        curtain(b, 0.83, 0.08, 0.186, 0.212, u0, u1, 6);
        for (const f of [0.26, 0.7]) about(b, lerp(u0, u1, f) * TAU, 0.826, () => b.move(0, 0.115, 0, () => roundShield(b, 0.07)));
        for (const f of [0.48, 0.93]) pebble(b, ...ring(lerp(u0, u1, f) * TAU, 0.835, 0.035), 0.048);
      }
      b.use(LIME, { vary: 0.012, snow: 0.2 });
      for (const [u0, u1] of [[0.283, 0.342], [0.408, 0.462], [0.538, 0.592], [0.658, 0.717]]) curtain(b, 0.82, 0.05, -0.3, 0.28, u0, u1, 3);
      for (const { a, w, eave, ridge, r0, r1, bow, beam, main } of sheds) b.turn(a, () => {
        // Deux murs de chaux, le pignon du dehors, son bandeau et son bouclier.
        b.use(LIME, { vary: 0.012, snow: 0.2 });
        for (const s of [-1, 1]) b.move(s * (w / 2 - 0.018), -0.3, (r0 + r1) / 2, () => b.box(0.036, eave + 0.3, r1 - r0 - 0.05, { bevel: 0 }));
        b.move(0, 0, r1 - 0.045, () => {
          b.use(LIME, { vary: 0.012, snow: 0.2 });
          plate(b, box(w, eave + 0.3, 0, -0.3), 0.02);
          plate(b, gable(w + 0.075, eave - 0.02, eave - 0.01, ridge - 0.004, p), 0.02);
          b.use(PATINA, { vary: 0.02, snow: 0.2 }).move(0, 0, 0.018, () => plate(b, box(w + 0.006, 0.036, 0, eave - 0.05), 0.008));
          if (Math.cos(a) < -0.5) b.move(0, main ? 0.6 : 0.4, 0.024, () => roundShield(b, main ? 0.1 : 0.066));
          b.use('#8d8170', { vary: 0.02, snow: 0 }).face([[w / 2, 0, -0.002], [-w / 2, 0, -0.002], [-w / 2, eave, -0.002], [w / 2, eave, -0.002]]);
        });
        // Côté cour : deux colonnes peintes, un linteau, un fronton où brille un soleil de bronze.
        for (const s of [-1, 1]) {
          b.use(salted(0.85), { vary: 0.02, snow: 0.2 }).move(s * (w / 2 - 0.02), 0, r0 + 0.012, () => b.lathe([[0.026, 0.03], [0.02, eave * 0.62]], 6));
          b.use(PATINA, { vary: 0.02, snow: 0.2 }).move(s * (w / 2 - 0.02), 0, r0 + 0.012, () => b.lathe([[0.021, eave * 0.62], [0.028, eave - 0.02]], 6));
        }
        b.turn(Math.PI, () => {
          b.move(0, 0, -r0 - 0.03, () => {
            b.use(CREAM, { vary: 0.02, snow: 0.2 });
            plate(b, gable(w + 0.075, eave - 0.02, eave - 0.01, ridge - 0.004, p), 0.016);
            b.use(PATINA, { vary: 0.02, snow: 0.4 }).move(0, 0, 0.004, () => plate(b, box(w + 0.03, 0.042, 0, eave - 0.03), 0.022));
            b.move(0, lerp(eave, ridge, 0.36), 0.018, () => b.pitch(Math.PI / 2, () => b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 }).lathe([[main ? 0.066 : 0.042, 0], [main ? 0.04 : 0.026, 0.014], [0, 0.02]], 12)));
          });
          // La galère : l'avant seul sort de l'ombre, l'œil peint, l'étrave, l'éperon.
          const long = 0.7;
          const deep = main ? 0.19 : 0.15;
          const h = hull({ long, beam, deep, sheer: 0.05, at: [0, deep + 0.045, -bow - long / 2], yaw: -Math.PI / 2, afloat: true });
          for (const s of [1, -1]) {
            const side = part(flank(h, s, true), s > 0 ? 0 : 0.38, s > 0 ? 0.62 : 1);
            clinker(b, side, { rows: 3, cols: 4, lap: 0.007, under: null, run: 9, paint: (k) => void (k === 2 ? team(b, 0) : b.use(k ? salted(1) : salted(0.35), { vary: 0.02, snow: 0.4 })) });
            onto(b, flank(h, s, true), s > 0 ? 0.13 : 0.87, 0.6, () => b.pitch(Math.PI / 2, () => {
              const q = main ? 0.036 : 0.028;
              b.use(CREAM, { vary: 0, snow: 0.1 }).lathe([[q, 0], [0, 0.01]], 8);
              b.use(NAVY, { vary: 0, snow: 0 }).lathe([[q * 0.56, 0.0065], [0, 0.015]], 7);
            }), 0.009);
            b.use(PATINA, { vary: 0.02, snow: 0.6 }).tube(seq(3).map((f) => h(lerp(0.4, 1, f), s)), 0.011, 3);
          }
          planked(b, h, 0.4, 0.97, deep + 0.035, 4);
          const nose = h(1, 0);
          limb(b.use(PATINA, { vary: 0.02, snow: 0.5 }), [h(0.86, 0), h(0.94, 0), nose, add(nose, [0, 0.06, 0.012]), add(nose, [0, 0.11, -0.015])], [0.012, 0.018, 0.018, 0.014, 0.018], 4, [1, 0, 0]);
          const low = h(0.93, 0);
          b.move(0, low[1] - 0.01, low[2] + 0.02, () => {
            if (main) return b.turn(-Math.PI / 2, () => ram(b, 0.75));
            b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).pitch(Math.PI / 2, () => b.lathe([[0.032, -0.04], [0.027, 0.04], [0, 0.11]], 6));
            b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 }).move(0, -0.004, 0.06, () => b.box(0.07, 0.009, 0.085, { bevel: 0 }));
          });
        });
      });
    },
    roof: (b: Builder): void => {
      for (const { a, w, eave, ridge, r0, r1, main } of sheds) b.turn(a, () => b.move(0, 0, (r0 + r1) / 2, () => b.turn(-Math.PI / 2, () => {
        const len = r1 - r0 + 0.06;
        const roof = carene(len, w + 0.09, eave - 0.02, ridge, 0.03, 0.02, p);
        for (const s of roof) clinker(b, s, { rows: main ? 6 : 5, cols: main ? 4 : 3, run: 4, lap: 0.012, paint: (k) => void (k === 0 ? b.use(PATINA, { vary: 0.03, snow: 0.7 }) : k === (main ? 3 : 2) || (main && k === 4) ? team(b, 0) : b.use(salted((k % 2 ? 0.1 : 0.5) + b.random() * 0.45), { vary: 0.012, snow: 0.9 })) });
        limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.9 }), [-1, 0, 1].map((q): Vec3 => [q * len * 0.51, ridge + 0.012 + 0.02 * q * q, 0]), 0.022, 6, [0, 0, 1]);
        if (!main) return;
        swan(b, [-len / 2 + 0.02, ridge + 0.02, 0], 0.72, [0.14, -0.01, 0]);
        pennon(b, [0.04, ridge, 0], 0.42, 0.012, 0.3);
      })));
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Le râtelier des avirons ; de l'autre côté, l'ancre de pierre et les jarres.
      b.move(0.45, 0.02, 0.44, () => b.turn(-0.8, () => {
        for (const s of [-1, 1]) spar(b, [s * 0.14, -0.15, 0], [s * 0.14, 0.34, 0], 0.015, 0.3, 5);
        spar(b, [-0.19, 0.31, 0], [0.19, 0.31, 0], 0.012, 0.8, 5);
        for (let k = 0; k < 3; k++) oar(b, [-0.09 + k * 0.09, 0, 0.11], [-0.095 + k * 0.095, 0.42 + (k % 2) * 0.05, -0.04], 0.01, k % 2 ? PATINA : CREAM);
      }));
      jar(b, -0.4, 0.48, 0.95, '#c98a5c', 0.03);
      coil(b, -0.28, 0.035, 0.57, 0.05, 2);
      gull(b, ring(0.21 * TAU - 0.12, 0.79, 0.212), -2.2, 0.95);
    },
  };
};

/** Moyen Âge : le châtelet garde une darse ; des coques retournées couvrent le chemin de ronde, le donjon porte un feu. */
const barracks3 = (plain: Craft) => {
  const [cz, R] = [-0.055, 0.745];
  const [lx, lz, w, d, floor, eave, peak] = [-0.13, -0.45, 0.52, 0.27, 0.31, 0.52, 0.97];
  const beam = salted(0.02);
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.3 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  // La pierre du châtelet, passée à la chaux et piquée de galets.
  const pale: Record<string, string> = { '#a2967f': '#e6dcc8', [ASHLAR[0]]: '#cfc8bb', [ASHLAR[1]]: '#f2ebdd', [ASHLAR[2]]: '#b9b4aa' };
  return {
    base: (b: Builder): void => {
      beach(b, rampart, { tufts: 5, bits: 6, clear: (a) => Math.cos(a) > 0.3 });
      b.use('#ddd1ba', { vary: 0.02, snow: 0.7 }).move(0, 0, 0.0, () => b.lathe([[0.55, 0.02], [0.54, 0.04], [0, 0.042]], 26));
      // La darse, devant : le quai, l'eau, une écume.
      b.use('#d6ccb9', { vary: 0.03, snow: 0.5 });
      curtain(b, 0.9, 0.05, -0.3, 0.06, -0.17, 0.17, 14);
      for (let k = 0; k < 6; k++) pebble(b, ...ring(lerp(-0.165, 0.165, k / 5) * TAU, 0.9, 0.012), 0.056);
      pool(b, 0.62, 0.856, -0.17 * TAU, 0.17 * TAU, 0.043, 14, '#58b4bd');
      for (const [u, r] of [[0.08, 0.72], [-0.1, 0.82], [0.15, 0.7], [-0.15, 0.72]]) pool(b, r - 0.004, r + 0.004, (u - 0.014) * TAU, (u + 0.014) * TAU, 0.0445, 3, '#dff5f2');
    },
    walls: (b: Builder): void => {
      b.move(0, 0, cz, () => {
        // L'enceinte : la chaux et les galets dessous, un bardage blanchi dessus, une lisse sombre.
        b.use('#e6dcc8', { vary: 0.015, snow: 0.3 });
        curtain(b, R, 0.07, -0.3, 0.35, 0.07, 0.93, 24);
        clinker(b, arc(R + 0.004, 0.17, R + 0.004, 0.35, 0.071, 0.929), { rows: 3, cols: 16, under: null, run: 2, paint: board(b) });
        b.use(beam, { vary: 0.04, snow: 0.6 });
        curtain(b, R + 0.022, 0.11, 0.346, 0.37, 0.068, 0.932, 24);
        for (let k = 0; k < 14; k++) about(b, lerp(0.09, 0.91, (k + 0.5) / 14) * TAU, R + 0.002, () => b.use(PEBBLES[k % 6], { vary: 0.05, snow: 0.4 }).move(0, 0.06 + (k % 2) * 0.055, 0, () => b.ball(0.046, 0.034, 0.016, { detail: 0 })));
        // Les poteaux des deux galeries.
        for (const s of [-1, 1]) about(b, s * 1.7, R - 0.03, () => {
          for (const x of [-0.27, 0, 0.27]) { const z = -0.06 * (x / 0.27) ** 2; b.use(beam, { vary: 0.04, snow: 0.3 }).tube([[x, 0.36, 0.07 + z * 1.4], [x, 0.5, 0.075 + z * 0.4]], 0.014, 5).tube([[x, 0, -0.115 + z], [x, 0.5, -0.1]], 0.016, 5); }
        });
      });
      // Le logis : la chaux en bas, l'étage de planches en encorbellement.
      b.move(lx, 0, lz, () => {
        b.use('#e6dcc8', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0.02, -0.2], [0.02, 0.05], [0, 0.07], [0, floor]], false);
        const [w2, d2] = [w + 0.07, d + 0.07];
        b.use(WASHED, { vary: 0.015, snow: 0.2 });
        loft(b, oblong(w2, d2, 0.012), [[-0.04, floor - 0.012], [0, floor], [0, eave + 0.02]], false);
        walls(b, w, d, (len, side) => {
          if (side === 2) return;
          for (let k = 0; k < 5; k++) { const x = ((k + 0.5) / 5 - 0.5) * (len - 0.06); if (!side && Math.abs(Math.abs(x) - 0.17) > 0.09) b.use(PEBBLES[(k * 2 + side) % 6], { vary: 0.05, snow: 0.4 }).move(x, 0.09 + (k % 3) * 0.07, 0.002, () => b.ball(0.034, 0.026, 0.015, { detail: 0 })); }
          if (!side) for (const x of [-0.17, 0.17]) b.move(x, 0.12, 0.008, () => sash(b, 0.075, 0.12, { frame: FOAM, round: true, lit: x > 0, bars: [1, 0] }));
        });
        b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.05, d / 2 + 0.004, () => plate(b, arch(0.12, 0.2), 0.006));
        b.use(beam, { vary: 0.03, snow: 0.2 });
        limb(b, seq(8).map((f): Vec3 => { const a = f * Math.PI; return [Math.cos(a) * 0.066, 0.19 + Math.sin(a) * 0.062, d / 2 + 0.01]; }), 0.013, 4, [0, 0, 1]);
        walls(b, w2, d2, (len, side) => {
          siding(b, () => len / 2, floor, eave, 4, board(b));
          if (side % 2) cheek(b, len, eave, peak - 0.02, 6, board(b));
          else for (const x of side ? [-0.15, 0.15] : [-0.19, 0, 0.19]) b.move(x, floor + 0.055, 0.01, () => sash(b, 0.08, 0.115, { frame: FOAM, lit: !x, bars: [1, 1] }));
          b.use(beam, { vary: 0.05, snow: 0.3 });
          for (const x of [-0.5, -0.17, 0.17, 0.5]) b.move(x * (len - 0.03), floor - 0.045, -0.03, () => plate(b, box(0.026, 0.045), 0.042));
        });
      });
      // Le donjon : la tour du port, chaux, galets, puis planches ; en haut, la chambre du feu.
      b.move(0.33, 0, -0.42, () => {
        const k = 0.25;
        b.use('#efe7d8', { vary: 0.015, snow: 0.2 });
        loft(b, oblong(k, k, 0.02), [[0.035, -0.3], [0.035, 0.05], [0, 0.12], [0, 0.64]], false);
        b.use(WASHED, { vary: 0.015, snow: 0.2 });
        loft(b, oblong(k, k, 0.014), [[0, 0.62], [0.018, 0.64], [0.018, 1.04]], false);
        b.use(beam, { vary: 0.03, snow: 0.6 });
        loft(b, oblong(k, k, 0.014), [[0.018, 1.03], [0.05, 1.05], [0.05, 1.085], [0.03, 1.09]]);
        walls(b, k, k, (len, side) => {
          for (let q = side === 2 ? 5 : side; q < 5; q++) b.use(PEBBLES[(q + side * 2) % 6], { vary: 0.05, snow: 0.4 }).move(((q * 0.37) % 1 - 0.5) * (len - 0.07), 0.15 + q * 0.09, 0.002, () => b.ball(0.036, 0.028, 0.015, { detail: 0 }));
          b.move(0, 0, 0.018, () => { siding(b, () => len / 2 + 0.017, 0.65, 1.035, 6, board(b)); if (side) b.move(0, 0.76, 0.01, () => sash(b, 0.07, 0.14, { frame: FOAM, round: true, lit: side === 1, bars: [1, 1] })); });
          if (!side) b.move(0, 0.4, 0.008, () => sash(b, 0.066, 0.14, { frame: beam, round: true, lit: true, bars: [1, 1] }));
          for (const x of [-0.115, 0, 0.115]) b.use(beam, { vary: 0.03, snow: 0.2 }).move(x, 1.085, 0.01, () => b.box(0.018, 0.17, 0.018, { bevel: 0 }));
          b.use(beam, { vary: 0.03, snow: 0.2 }).move(0, 1.135, 0.01, () => b.box(0.26, 0.016, 0.016, { bevel: 0 }));
        });
        b.use('#ffc46a', { glow: 3, vary: 0, snow: 0 }).lathe([[0.055, 1.09], [0.07, 1.14], [0.05, 1.2], [0, 1.24]], 8, { smooth: false });
      });
    },
    roof: (b: Builder): void => {
      // Une coque retournée sur chaque flanc : l'abri des guetteurs.
      b.move(0, 0, cz, () => {
        for (const s of [-1, 1]) about(b, s * 1.7, R - 0.045, () => {
          const h = hull({ long: 0.8, beam: 0.34, deep: 0.21, sheer: 0.08, at: [0, 0.485, 0] });
          for (const q of [1, -1]) {
            clinker(b, flank(h, q), { rows: 5, cols: 6, run: 3, paint: (k) => void (k === 0 ? b.use(FOAM, { vary: 0.03, snow: 0.7 }) : k === 1 ? team(b, 0) : b.use(salted((k % 2 ? 0.15 : 0.6) + b.random() * 0.4), { vary: 0.02, snow: 0.9 })) });
            b.use(beam, { vary: 0.03, snow: 0.6 }).tube(seq(5).map((f) => h(f, q)), 0.013, 3);
          }
          limb(b.use(beam, { vary: 0.02, snow: 0.9 }), [add(h(0, 0), [-0.02, -0.03, 0]), ...seq(6).map((f) => add(h(f, 0), [0, 0.012, 0])), add(h(1, 0), [0.02, -0.03, 0])], 0.02, 4, [0, 0, 1]);
        });
      });
      b.move(lx, 0, lz, () => {
        const roof = carene(0.74, 0.52, eave - 0.03, peak);
        for (const s of roof) { tiles(b, s, { rows: 6, wide: 0.1, under: '#8f8371', paint: glazed(b, SHAKES, 5) }); for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.33, 0.67, 1].map((v) => over(s, u, v, 0.008)), 0.016, 4, [1, 0, 0]); }
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.16, -1.03, -0.5, 0, 0.5, 1.03, 1.16].map((q): Vec3 => [q * 0.37, peak + 0.012 + 0.03 * q * q + (Math.abs(q) > 1.1 ? 0.045 : 0), 0]), [0.012, 0.022, 0.025, 0.025, 0.025, 0.022, 0.012], 6, [0, 0, 1]);
      });
      b.move(0.33, 0, -0.42, () => {
        b.use(beam, { vary: 0.03, snow: 0 }).move(0, 1.205, 0, () => b.box(0.3, 0.06, 0.3, { bevel: 0 }));
        for (const s of pans(0.34, 0.012, 1.24, 1.62, 0.04)) { tiles(b, s, { rows: 4, wide: 0.08, under: '#8f8371', paint: ringed(b, SHAKES, [0, 1], [2]) }); b.use(beam, { vary: 0.04, snow: 0.8 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.01)), [0.013, 0.011, 0.007], 4); }
        pennon(b, [0, 1.6, 0], 0.32, 0.01, 0.28);
      });
      for (const s of [-1, 1]) b.move(s * 0.26, 0, 0.6, () => {
        tiles(b, crown({ rx: 0.18, low: 0.5, high: 0.86, belly: -0.06 }), { rows: 4, wide: 0.085, under: '#8f8371', closed: true, paint: ringed(b, SHAKES, [0], [1]) });
        // La girouette : un poisson de cuivre.
        b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }).tube([[0, 0.83, 0], [0, 0.95, 0]], 0.006, 4);
        fish(b, 0, 0.955, 0, s * 1.2, 0.9, '#d9a441');
      });
    },
    trade: (b: Builder): void => recast(b, (color, stuff) => [pale[color] ?? color, stuff], () => plain.trade(b)),
    decor: (b: Builder): void => {
      // La barque du guet, sa bouée en face, l'ancre contre le mur, un filet et des gaffes.
      b.move(...ring(0.82, 0.752, 0.012), () => b.turn(0.82 + Math.PI / 2, () => { boat(b, { long: 0.33, beam: 0.115, deep: 0.075, sheer: 0.03, rows: 3, cols: 5, seats: [0.3, 0.6] }); oar(b, [0.0, 0.07, -0.1], [0.05, 0.1, 0.08], 0.008); }));
      buoy(b, ...ring(-0.86, 0.75, 0.02), 0.6, 0.14);
      b.move(0.5, 0.03, 0.2, () => b.turn(-1.0, () => {
        for (const s of [-1, 1]) spar(b, [s * 0.13, -0.1, 0], [s * 0.13, 0.27, 0], 0.013, 0.3, 4);
        spar(b, [-0.17, 0.25, 0], [0.17, 0.25, 0], 0.011, 0.7, 4);
        for (let k = 0; k < 3; k++) harpoon(b, [-0.08 + k * 0.08, 0, 0.09], [-0.085 + k * 0.085, 0.38 + (k % 2) * 0.05, -0.035], '#8d949a');
      }));
    },
  };
};

/** Industrie : la caserne des canonnières ; un bassin, ses quais, l'horloge du port et son sémaphore. */
const barracks4 = (plain: Craft) => {
  const [bz, bw, bd, floor, top] = [-0.52, 1.06, 0.29, 0.28, 0.53];
  const slate = ['#93a7b1', '#a3b5bd', '#869aa5'];
  const painted = (b: Builder) => (k: number): void => void b.use(k % 2 ? PAINT : mix(PAINT, '#d9e4df', 0.45), { vary: 0.012, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, rampart, { slab: '#d8ccb5', lawn: 0.86, tufts: 4, bits: 4 });
      b.move(0, 0, 0.11, () => {
        // Le bassin rond : son quai de pierre, son liseré d'émail, l'eau.
        b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.45, 0.02], [0.445, 0.06], [0.435, 0.068], [0.355, 0.068], [0.352, 0.03]], 30);
        team(b, 0);
        b.lathe([[0.42, 0.0695], [0.38, 0.0695]], 30);
        b.use('#4aa5b4', { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.354, 0.05], [0, 0.05]], 26);
        for (const [a, r] of [[0.5, 0.24], [2.6, 0.28], [4.1, 0.22], [5.4, 0.29]]) pool(b, r - 0.004, r + 0.004, a - 0.2, a + 0.2, 0.0515, 3, '#d9f2f0');
      });
      b.move(0, 0, bz, () => { b.use(DRESSED, { vary: 0.02, snow: 0.5 }); loft(b, oblong(bw, bd, 0.02), [[0.025, -0.3], [0.025, 0.06], [0.008, 0.08]], false); });
    },
    walls: (b: Builder): void => {
      b.move(0, 0, bz, () => {
        // La brique porte ; le bardage peint monte dessus.
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(bw, bd, 0.012), [[0, 0.07], [0, floor]], false);
        b.use(PAINT, { vary: 0.01, snow: 0.2 });
        loft(b, oblong(bw, bd, 0.012), [[0.012, floor], [0.012, top + 0.02]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(bw, bd, 0.012), [[0, floor - 0.02], [0.026, floor - 0.012], [0.026, floor + 0.006], [0.01, floor + 0.012]], false);
        walls(b, bw, bd, (len, side) => {
          if (side !== 2) bricks(b, len - 0.05, 0.09, floor - 0.12, KILN, 0.13, 0.066, 0.031);
          b.move(0, 0, 0.012, () => siding(b, () => len / 2 + 0.011, floor + 0.01, top, 5, painted(b), 0.009));
          const xs = side % 2 ? [-0.07, 0.07] : side ? [-0.42, -0.25, -0.08, 0.08, 0.25, 0.42] : [-0.45, -0.33, -0.21, 0.21, 0.33, 0.45];
          for (const [k, x] of xs.entries()) b.move(x, floor + 0.06, 0.022, () => sash(b, 0.062, 0.125, { frame: FOAM, lit: (k + side) % 3 === 0, bars: [1, 1], edge: 0.013 }));
          if (side) for (const x of side % 2 ? [0] : [-0.33, 0, 0.33]) b.move(x, 0.12, 0.004, () => sash(b, 0.09, 0.1, { frame: DRESSED, bars: [1, 1] }));
        });
        // Deux remises à canots, la porte à demi levée, l'étrave qui dépasse.
        for (const s of [-1, 1]) b.move(s * 0.33, 0.05, bd / 2, () => {
          b.use(DRESSED, { vary: 0.02, snow: 0.3 });
          plate(b, arch(0.27, 0.21), 0.014);
          b.use(DARK, { snow: 0, vary: 0 }).move(0, 0, 0.0145, () => b.face(arch(0.22, 0.18).map(([x, y]): Vec3 => [x, y, 0])));
          for (let k = 0; k < 4; k++) { if (k % 2) cream(b, 0); else team(b, 0); b.move(0, 0.105 + k * 0.018, 0.016, () => plate(b, box(0.2 - (k > 1 ? (k - 1) * 0.026 : 0), 0.017), 0.005)); }
          const h = hull({ long: 0.32, beam: 0.13, deep: 0.075, sheer: 0.025, at: [0, 0.075, -0.02], yaw: -Math.PI / 2, afloat: true });
          for (const q of [1, -1]) {
            clinker(b, part(flank(h, q, true), q > 0 ? 0 : 0.5, q > 0 ? 0.5 : 1), { rows: 2, cols: 3, lap: 0.005, under: null, run: 9, paint: (k) => void b.use(k ? PAINT : NAVY, { vary: 0.02, snow: 0.3 }) });
            b.use(TEAK, { vary: 0.02, snow: 0.4 }).tube(seq(3).map((f) => h(lerp(0.5, 1, f), q)), 0.008, 3);
          }
          planked(b, h, 0.5, 0.96, 0.066, 3);
        });
        // La tour de l'horloge, au milieu.
        b.move(0, 0, bd / 2, () => {
          const [tw, td, high] = [0.25, 0.14, 0.82];
          b.use(BRICK, { vary: 0.012, snow: 0.2 });
          loft(b, oblong(tw, td, 0.01), [[0, -0.1], [0, floor]], false);
          b.use(DRESSED, { vary: 0.02, snow: 0.4 });
          loft(b, oblong(tw, td, 0.01), [[0, floor - 0.02], [0.022, floor - 0.01], [0.022, floor + 0.008], [0.008, floor + 0.014]], false);
          b.use(PAINT, { vary: 0.01, snow: 0.2 });
          loft(b, oblong(tw, td, 0.01), [[0.006, floor], [0.006, high]], false);
          b.use(DRESSED, { vary: 0.02, snow: 0.6 });
          loft(b, oblong(tw, td, 0.01), [[0.006, high - 0.03], [0.03, high - 0.015], [0.03, high + 0.01], [0, high + 0.014]]);
          walls(b, tw, td, (len, side) => {
            b.move(0, 0, 0.006, () => siding(b, () => len / 2 + 0.005, floor + 0.012, high - 0.03, 8, painted(b), 0.008));
            if (side === 2) return;
            b.use(FOAM, { vary: 0.02, snow: 0.2 });
            for (const q of [-1, 1]) b.move(q * (len / 2 - 0.008), floor + 0.012, 0.012, () => plate(b, box(0.024, high - floor - 0.042), 0.006));
            if (side) return;
            for (const x of [-0.05, 0.05]) b.move(x, 0.35, 0.014, () => sash(b, 0.058, 0.13, { frame: FOAM, round: true, lit: x < 0, bars: [1, 1], edge: 0.013 }));
            b.move(0, 0.655, 0.014, () => clock(b, 0.088));
            b.move(0, 0.05, 0.002, () => { b.use(DRESSED, { vary: 0.02, snow: 0.3 }); plate(b, arch(0.15, 0.205), 0.01); b.use(FOAM, { vary: 0.02, snow: 0.1 }).move(0, 0, 0.01, () => plate(b, arch(0.115, 0.18), 0.005)); b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.105, 0.0165, () => b.face(arch(0.085, 0.058).map(([x, y]): Vec3 => [x, y, 0]))); });
          });
        });
      });
      // L'enceinte : une digue de brique, des bittes de fonte, la chaîne d'ancre de l'une à l'autre.
      for (const [u0, u1] of [[0.06, 0.375], [0.625, 0.94]]) {
        b.use(BRICK, { vary: 0.015, snow: 0.3 });
        curtain(b, 0.84, 0.06, -0.3, 0.12, u0, u1, 12);
        bricksOn(b, arc(0.84, 0.01, 0.84, 0.115, u0, u1), 3, 24, KILN, 0.08);
        b.use(DRESSED, { vary: 0.02, snow: 0.7 });
        curtain(b, 0.855, 0.09, 0.116, 0.14, u0, u1, 12);
        const at = (k: number, y: number): Vec3 => ring(lerp(u0 + 0.008, u1 - 0.008, k / 4) * TAU, 0.81, y);
        for (let k = 0; k <= 4; k++) {
          b.use(k % 2 ? IRON : NAVY, { vary: 0.03, snow: 0.4 }).move(...at(k, 0.138), () => b.lathe([[0.034, 0], [0.022, 0.02], [0.022, 0.07], [0.042, 0.09], [0.032, 0.122], [0, 0.128]], 7));
          if (k < 4) b.use(IRON, { vary: 0.03, snow: 0.3 }).tube(slack(at(k, 0.2), at(k + 1, 0.2), 0.05, 4), 0.01, 3);
        }
      }
    },
    roof: (b: Builder): void => {
      b.move(0, 0, bz, () => {
        for (const s of pans(bw + 0.07, bw - 0.24, top - 0.005, 0.76, 0.012, bd + 0.07, 0.03)) { tiles(b, s, { rows: 4, wide: 0.1, thick: 0.013, under: '#5d6f79', paint: ringed(b, slate, [1], [0]) }); b.use(PAINT, { vary: 0.02, snow: 0.6 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.008)), 0.013, 5); }
        b.use(PAINT, { vary: 0.02, snow: 0.8 }).tube([[-bw / 2 + 0.11, 0.768, 0], [bw / 2 - 0.11, 0.768, 0]], 0.018, 6);
        b.move(0.37, 0.62, -0.04, () => stack(b, 0.042, 0.4, 1));
        // Le chapeau de la tour ; dessus, le mât du sémaphore, ses bras et ses boules.
        b.move(0, 0, bd / 2, () => {
          for (const s of pans(0.33, 0.06, 0.83, 0.99, 0.02, 0.22, 0.03)) tiles(b, s, { rows: 3, wide: 0.08, thick: 0.012, under: '#5d6f79', paint: () => team(b, 0) });
          b.use(PAINT, { vary: 0, snow: 0.4 }).tube([[0, 0.97, 0], [0, 1.25, 0]], [0.014, 0.01], 6);
          for (const [y, a, own] of [[1.2, 0.5, 1], [1.12, -0.35, 0]] as const) b.move(0, y, 0.012, () => b.roll(a, () => { if (own) team(b, 0); else b.use(CREAM, { vary: 0, snow: 0.3 }); b.move(0.075, -0.016, 0, () => b.box(0.15, 0.032, 0.01, { bevel: 0 })); b.use(IRON, { vary: 0, snow: 0.3 }).move(-0.03, -0.009, 0, () => b.box(0.05, 0.018, 0.01, { bevel: 0 })); }));
          b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0, 1.265, 0, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
        });
      });
      // La canonnière à quai.
      b.move(0, 0.012, 0.11, () => b.turn(Math.PI / 2 - 0.12, () => {
        const h = boat(b, { long: 0.62, beam: 0.21, deep: 0.13, sheer: 0.04, rows: 4, cols: 6, trim: PAINT, seats: [], under: '#8a7a66', paint: (k) => void (k < 2 ? b.use('#a5503f', { vary: 0.02, snow: 0.2 }) : k === 3 ? b.use(PAINT, { vary: 0.01, snow: 0.3 }) : b.use(NAVY, { vary: 0.02, snow: 0.3 })) });
        planked(b, h, 0.05, 0.95, 0.112, 5);
        b.move(0, 0.112, -0.03, () => {
          b.use(PAINT, { vary: 0.01, snow: 0.3 });
          loft(b, oblong(0.115, 0.13, 0.02), [[0, 0], [0, 0.12], [0.014, 0.125], [0.014, 0.138], [0, 0.144]]);
          walls(b, 0.115, 0.13, (_, side) => { for (const x of side % 2 ? [-0.028, 0.028] : [0]) b.move(x, 0.055, 0.003, () => sash(b, 0.036, 0.045, { frame: TEAK, lit: side === 1, bars: [0, 0], edge: 0.008 })); });
        });
        b.move(0, 0.112, -0.16, () => stack(b, 0.034, 0.32, 1));
        // La tourelle et sa pièce de laiton.
        b.move(0, 0.112, 0.13, () => { b.use(NAVY, { vary: 0.02, snow: 0.4 }).lathe([[0.05, 0], [0.05, 0.035], [0.04, 0.05], [0, 0.052]], 12); b.move(0, 0.036, 0.03, () => b.pitch(Math.PI / 2 - 0.2, () => b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }).lathe([[0.018, 0], [0.013, 0.07], [0.019, 0.075], [0.017, 0.095], [0, 0.094]], 8))); });
        b.use(TEAK, { vary: 0.03, snow: 0.4 }).tube([[0, 0.25, 0.0], [0, 0.46, 0.0]], [0.009, 0.006], 5);
        for (const z of [0.28, -0.27]) rope(b, [[0, 0.45, 0], [0, 0.16, z]], 0.004, TAR);
      }));
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      b.move(0.6, 0.03, -0.02, () => b.turn(-1.1, () => b.pitch(-0.2, () => anchor(b, 0.66, () => void b.use(IRON, { vary: 0.03, snow: 0.4 })))));
      gull(b, ring(0.217 * TAU, 0.81, 0.268), -0.6, 0.9);
    },
  };
};

/** Un canot bâché, l'étrave vers +z, le fond en y = 0 : deux tons de coque, la lisse, la toile. */
function dinghy(b: Builder, long: number, beam: number, deep: number, low: () => void, top: () => void, sheet: () => void): void {
  const h = hull({ long, beam, deep, sheer: deep * 0.3, at: [0, deep, 0], yaw: -Math.PI / 2, afloat: true });
  for (const s of [1, -1]) {
    const side = flank(h, s, true);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { (j < 2 ? low : top)(); patch(b, [side(i / 6, j / 3), side((i + 1) / 6, j / 3), side((i + 1) / 6, (j + 1) / 3), side(i / 6, (j + 1) / 3)]); }
    b.use('#ffffff', { vary: 0, snow: 0.5 }).tube(seq(5).map((f) => h(f, s)), deep * 0.09, 3);
  }
  planked(b, h, 0.02, 0.98, deep * 1.06, 6, sheet);
}

/** Atome : la caserne est un paquebot à quai ; sa muraille fait l'enceinte, sa piscine le terrain d'exercice. */
const barracks5 = (plain: Craft) => {
  const bz = -0.34;
  const [main, upper, bridge] = [oblong(1.2, 0.54, 0.265, 6), oblong(0.96, 0.4, 0.195, 5), oblong(0.42, 0.3, 0.145, 5)];
  const white = (b: Builder): void => void b.use(PAINT, { vary: 0.005, snow: 0.3 });
  const teak = (b: Builder, plan: readonly Flat[], y: number): void => void b.use('#d9b98a', { vary: 0.02, snow: 0.8 }).face(plan.map(([x, z]): Vec3 => [x * 0.985, y, z * 0.975]));
  const rail = (b: Builder) => (): void => void b.use('#ffffff', { vary: 0, snow: 0.3 });
  return {
    base: (b: Builder): void => {
      beach(b, rampart, { slab: '#efe6d4', lawn: 0.86, tufts: 5, bits: 5 });
      // La piscine : la margelle d'émail, un liseré de carreaux, l'eau.
      b.move(0, 0, 0.3, () => {
        b.use(MINT, { vary: 0, snow: 0.5 }).lathe([[0.255, 0.02], [0.255, 0.055], [0.245, 0.062], [0.2, 0.062], [0.198, 0.04]], 26);
        for (let k = 0; k < 26; k++) { if (k % 2) cream(b, 0); else team(b, 0); const [p, q] = [(k / 26) * TAU, ((k + 1) / 26) * TAU]; b.face([ring(p, 0.236, 0.0635), ring(q, 0.236, 0.0635), ring(q, 0.208, 0.0635), ring(p, 0.208, 0.0635)]); }
        b.use('#5cc6d2', { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.199, 0.05], [0, 0.05]], 22);
        for (const [a, r] of [[0.7, 0.12], [2.9, 0.15], [4.6, 0.1]]) pool(b, r - 0.004, r + 0.004, a - 0.3, a + 0.3, 0.0515, 3, '#e2f7f5');
      });
    },
    walls: (b: Builder): void => {
      // La muraille du navire : blanche, la ligne de flottaison, ses hublots, sa lisse.
      const [u0, u1] = [0.055, 0.945];
      white(b);
      curtain(b, 0.845, 0.045, -0.2, 0.2, u0, u1, 34);
      b.use(NAVY, { vary: 0, snow: 0.1 });
      const low = arc(0.8475, 0, 0.8475, 0.075, u0, u1);
      for (let k = 0; k < 34; k++) b.face([low(k / 34, 0), low((k + 1) / 34, 0), low((k + 1) / 34, 1), low(k / 34, 1)]);
      b.use('#ffffff', { vary: 0, snow: 0.8 });
      curtain(b, 0.856, 0.066, 0.196, 0.214, u0, u1, 34);
      for (const u of [0.16, 0.25, 0.4, 0.6, 0.75, 0.84]) about(b, u * TAU, 0.846, () => b.move(0, 0.135, 0, () => porthole(b, 0.032, Math.round(u * 100) % 3 === 0, CHROME, Math.round(u * 100) % 3 === 0 ? LAMP : SEA, 9)));
      railing(b, arc(0.823, 0, 0.823, 1, u0 + 0.004, u1 - 0.004), 0, 1, 20, 0.212, 0.085, { paint: rail(b), rails: 1, r: 0.0065, inset: 0, fine: 1 });
      b.move(0, 0, bz, () => {
        // Le premier pont.
        b.use(NAVY, { vary: 0, snow: 0.1 });
        loft(b, main, [[-0.004, -0.1], [0, 0.11]], false);
        white(b);
        loft(b, main, [[0, 0.11], [0.008, 0.29], [0.03, 0.305], [0.03, 0.325], [0.004, 0.33]]);
        teak(b, main, 0.332);
        const skin = skirt(main, 0, 1);
        for (const u of [0.11, 0.17, 0.235, 0.765, 0.83, 0.89, 0.4, 0.5, 0.6]) onto(b, skin, u, 0, () => b.move(0, 0.2, 0, () => porthole(b, 0.04, u === 0.17 || u === 0.89 || u === 0.5, CHROME, u === 0.17 || u === 0.89 || u === 0.5 ? LAMP : SEA, 10)), 0.005);
        railing(b, skin, 0, 1, 18, 0.328, 0.085, { paint: rail(b), rails: 2, r: 0.0055, inset: 0.008, fine: 1 });
        // Le deuxième, son bandeau de vitres et sa bande de couleur.
        white(b);
        loft(b, upper, [[0, 0.33], [0, 0.39]], false);
        const glass = skirt(upper, 0.39, 0.47);
        for (let k = 0; k < 26; k++) { const lit = k % 7 === 3; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.03, snow: 0 }).face([glass(k / 26, 0), glass((k + 0.84) / 26, 0), glass((k + 0.84) / 26, 1), glass(k / 26, 1)]); white(b); b.face([glass((k + 0.84) / 26, 0), glass((k + 1) / 26, 0), glass((k + 1) / 26, 1), glass((k + 0.84) / 26, 1)]); }
        team(b, 0);
        loft(b, upper, [[0, 0.47], [0.002, 0.52]], false);
        white(b);
        loft(b, upper, [[0.002, 0.52], [0.028, 0.53], [0.028, 0.55], [0.004, 0.555]]);
        teak(b, upper, 0.557);
        railing(b, skirt(upper, 0, 1), 0, 1, 16, 0.553, 0.08, { paint: rail(b), rails: 1, r: 0.0055, inset: 0.008, fine: 1 });
        // La passerelle, vitrée tout autour.
        const cabin: Spot = (u, v) => { const p = skirt(bridge, 0, 1)(u, 0); return [p[0] * lerp(1, 1.06, v), lerp(0.62, 0.725, v), p[2] * lerp(1, 1.08, v) + 0.02]; };
        b.move(0, 0, 0.02, () => { white(b); loft(b, bridge, [[0, 0.55], [0, 0.622]], false); });
        for (let k = 0; k < 18; k++) { const lit = k === 0 || k === 7 || k === 12; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.03, snow: 0 }).face([cabin(k / 18, 0), cabin((k + 1) / 18, 0), cabin((k + 1) / 18, 1), cabin(k / 18, 1)]); b.use('#ffffff', { vary: 0, snow: 0.2 }).tube([cabin(k / 18, 0), cabin(k / 18, 1)], 0.006, 3); }
        // Le hangar des vedettes, sa porte à deux battants.
        white(b);
        b.move(0, 0.04, 0.2, () => b.slab(arch(0.46, 0.33, 12), 0.19));
        b.move(0, 0.045, 0.296, () => {
          b.use(DARK, { snow: 0, vary: 0 }).face(arch(0.36, 0.27, 12).map(([x, y]): Vec3 => [x, y, 0.002]));
          b.use(LAMP, { glow: 2, vary: 0, snow: 0 });
          for (const x of [-0.09, 0.09]) b.face(box(0.05, 0.05, x, 0.15).map(([p, q]): Vec3 => [p, q, 0.004]));
          for (const s of [-1, 1]) {
            const line: Flat[] = [[s * 0.075, 0], [s * 0.21, 0], [s * 0.21, 0.1], [s * 0.19, 0.185], [s * 0.14, 0.24], [s * 0.075, 0.262]];
            team(b, 0);
            b.move(0, 0, 0.012, () => b.slab(s > 0 ? line : [...line].reverse(), 0.014));
            b.use('#ffffff', { vary: 0, snow: 0.1 });
            for (const y of [0.05, 0.15]) b.face(box(0.11, 0.018, s * 0.14, y).map(([p, q]): Vec3 => [p, q, 0.0205]));
          }
          b.move(0, 0.012, 0.0, () => dinghy(b, 0.3, 0.12, 0.07, () => void b.use(NAVY, { vary: 0, snow: 0.3 }), () => white(b), () => void b.use('#c4754a', { vary: 0.03, snow: 0.5 })));
        });
      });
    },
    roof: (b: Builder) => b.move(0, 0, bz, () => {
      // La casquette rayée de la passerelle.
      const rim = (k: number, f: number, y: number): Vec3 => { const p = bridge[((k % bridge.length) + bridge.length) % bridge.length]; return [p[0] * f, y, p[1] * f * 1.04 + 0.02]; };
      for (let k = 0; k < bridge.length; k++) {
        if ((k >> 1) % 2) cream(b, 0); else team(b, 0);
        b.face([rim(k, 1.24, 0.735), rim(k + 1, 1.24, 0.735), rim(k + 1, 0.8, 0.785), rim(k, 0.8, 0.785)]);
        b.use('#ffffff', { vary: 0, snow: 0.5 }).face([rim(k, 1.24, 0.715), rim(k + 1, 1.24, 0.715), rim(k + 1, 1.24, 0.735), rim(k, 1.24, 0.735)]).face([rim(k + 1, 1.24, 0.715), rim(k, 1.24, 0.715), rim(k, 0.95, 0.72), rim(k + 1, 0.95, 0.72)], 0.8);
      }
      b.use('#d9b98a', { vary: 0.02, snow: 0.9 }).face(bridge.map((_, k) => rim(k, 0.8, 0.786)));
      // Le mât des signaux, son radar ; les deux cheminées.
      b.use('#ffffff', { vary: 0, snow: 0.3 }).tube([[0, 0.78, 0.0], [0, 1.2, -0.04]], [0.016, 0.008], 6).tube([[-0.12, 1.04, -0.02], [0.12, 1.04, -0.02]], 0.007, 4);
      b.move(0, 1.12, -0.03, () => b.turn(0.5, () => b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).box(0.17, 0.035, 0.02, { bevel: 0.005, middle: true })));
      b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0, 1.22, -0.04, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
      for (const [x, y, z] of [[-0.46, 0.63, 0], [0.46, 0.63, 0]]) rope(b, [[x * 0.26, 1.04, -0.02], [x, y, z]], 0.004, '#ffffff');
      for (const s of [-1, 1]) b.move(s * 0.32, 0.55, -0.02, () => funnel(b, 0.085, 0.5, -0.14));
      // Les canots sous leurs bossoirs.
      for (const s of [-1, 1]) b.move(s * 0.4, 0.4, 0.235, () => {
        for (const q of [-0.09, 0.09]) limb(b.use('#ffffff', { vary: 0, snow: 0.4 }), [[q, -0.07, -0.02], [q, 0.1, -0.035], [q, 0.16, 0.0], [q, 0.15, 0.035]], 0.008, 4, [1, 0, 0]);
        b.move(0, 0, 0.03, () => b.turn(Math.PI / 2, () => dinghy(b, 0.27, 0.1, 0.065, () => white(b), () => void b.use('#e98a4a', { vary: 0.02, snow: 0.3 }), () => void b.use(CREAM, { vary: 0.02, snow: 0.8 }))));
      });
    }),
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      b.move(0.25, 0.03, 0.56, () => b.roll(-0.1, () => parasol(b, 0.12, 0.33, (k) => void b.use(k % 2 ? SHELLAC : MUSTARD, { vary: 0, snow: 0.8, sway: 0.004 }), 8)));
      b.move(-0.07, 0.052, 0.25, () => b.pitch(-Math.PI / 2, () => lifebuoy(b, 0.055)));
      for (const [x, z, a] of [[-0.62, -0.14, 0.4], [0.67, -0.06, -0.6]]) b.move(x, 0.03, z, () => b.turn(a, () => { b.use(TEAK, { vary: 0.03, snow: 0.4 }).tube([[0, 0, 0], [0, 0.24, 0]], 0.012, 5); b.move(0, 0.17, 0.008, () => lifebuoy(b, 0.052)); }));
      gull(b, ring(0.3 * TAU, 0.823, 0.3), -1.2, 0.95);
    },
  };
};

/** Étoiles : un atoll ; un anneau de coquilles porté par du corail, le lagon, l'îlot d'exercice où veille une perle. */
const barracks6 = (plain: Craft) => {
  /** Une Saint-Jacques du toit : la charnière sur le mur, l'éventail vers la cour. */
  const eaves = (half: number): Spot => (u, v) => {
    const q = u * 2 - 1;
    const w = 1 - Math.max(0, 1 - v) ** 1.6;
    const far = 0.36 * w;
    return [(Math.sin(q * 1.15) * far * half) / 0.33 + q * 0.06 * (1 - w), 0.385 + 0.09 * Math.sin(Math.PI * 0.72 * clamp(w, 0, 1)) - 0.03 * q * q * w + (Math.round(u * 6) % 2 ? 0.016 : -0.006) * w, 0.872 - Math.cos(q * 1.15) * far];
  };
  return {
    base: (b: Builder): void => {
      beach(b, rampart, { tufts: 4, bits: 7, clear: (a) => Math.cos(a) > 0.93 });
      nacre(b, '#f6e9de');
      b.lathe([[0.855, -0.2], [0.855, 0.04], [0.84, 0.056], [0.51, 0.06], [0.5, 0.045]], 34);
      // Le lagon, du vert clair au bleu ; l'îlot, son cercle d'émail.
      b.use('#7fd8d2', { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.503, 0.05], [0.4, 0.05]], 28);
      b.use('#a9e8dc', { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.4, 0.05], [0.28, 0.05]], 28);
      b.use('#f6e6bd', { vary: 0.015, snow: 0.8 }).lathe([[0.315, 0.046], [0.28, 0.066], [0, 0.074]], 24);
      team(b, 0);
      b.lathe([[0.262, 0.0695], [0.215, 0.0705]], 24);
    },
    walls: (b: Builder): void => {
      const [u0, u1] = [0.055, 0.945];
      nacre(b);
      curtain(b, 0.82, 0.04, 0.05, 0.4, u0, u1, 32);
      b.use(mix(CORAL, '#ffffff', 0.15), { vary: 0.02, snow: 0.4 });
      const foot = arc(0.832, 0.05, 0.824, 0.1, u0, u1);
      for (let k = 0; k < 32; k++) b.face([foot(k / 32, 0), foot((k + 1) / 32, 0), foot((k + 1) / 32, 1), foot(k / 32, 1)]);
      for (let k = 0; k < 7; k++) about(b, lerp(1.5, 7.5, k / 6) / 9 * TAU, 0.821, () => b.move(0, 0.24, 0, () => porthole(b, 0.05, k % 3 === 1, GOLD, k % 3 === 1 ? '#ffdca0' : AQUA, 12)));
      // Le corail : des contreforts dehors, des piliers fourchus dedans.
      for (const k of [1, 2, 3.5, 5.5, 7, 8]) { const a = (k / 9) * TAU; coral(b, ring(a, 0.838, -0.04), [Math.sin(a) * 0.12, 1, Math.cos(a) * 0.12], 0.17, 0.036, 1, k % 1 ? '#e8b4c8' : CORAL); }
      for (let k = 0; k < 9; k++) about(b, ((k + 0.5) / 9) * TAU, 0.59, () => {
        b.use(k % 2 ? CORAL : '#f7c0ae', { vary: 0.03, snow: 0.3 }).tube([[0, 0.03, 0], [0, 0.2, 0.01]], [0.034, 0.024], 6);
        for (const s of [-1, 1]) b.tube([[0, 0.18, 0.008], [s * 0.05, 0.28, 0], [s * 0.1, 0.4, 0.02]], [0.024, 0.02, 0.014], 5);
      });
    },
    roof: (b: Builder): void => {
      for (let k = 0; k < 9; k++) {
        const end = k === 0 || k === 8;
        const u = k === 0 ? 0.071 : k === 8 ? 0.929 : (k + 0.5) / 9;
        const tone = k % 2 ? mix(CORAL, BLUSHED, 0.45) : LILAC;
        b.turn(u * TAU, () => b.move(0, (k % 2) * 0.008, 0, () => shell(b, eaves(end ? 0.165 : 0.205), 6, 4, 0.016, (i, j) => (j === 3 ? team(b, 0) : nacre(b, mix(tone, NACRE, (i % 2 ? 0.85 : 0) + j * 0.05))), () => nacre(b, '#f7ddd2'), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }))));
        // La charnière et ses oreilles.
        about(b, u * TAU, 0.868, () => { nacre(b, tone); b.move(0, 0.37, 0, () => b.box(0.19, 0.034, 0.05, { bevel: 0 })); });
      }
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(seq(32).map((f) => ring(lerp(0.055, 0.945, f) * TAU, 0.846, 0.376)), 0.01, 4);
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Sur l'îlot, un bénitier ouvre sa perle ; des coraux et des étoiles autour.
      b.move(0, 0.115, -0.11, () => { clam(b, { r: 0.12, deep: 0.05, open: 1.3, nu: 12, nv: 3 }); pearl(b, 0, 0.01, 0.13, 0.055); });
      coral(b, ring(2.3, 0.4, 0.03), [0.1, 1, 0.1], 0.08, 0.024, 1, CORAL);
      for (const [z, s] of [[0.47, 0.06], [0.37, 0.05]]) scallop(b, 0, 0.048, z, s, Math.PI, PEARLY[1], 5);
      starfish(b, 0.14, 0.075, 0.09, 0.045, '#f0b06a');
      for (const [x, z, r] of [[-0.13, 0.1, 0.02], [-0.17, 0.06, 0.014]]) pearl(b, x, 0.075 + r * 0.5, z, r, false);
    },
  };
};

// ---------------------------------------------------------- le marché

/** Le pied du marché, et la place des deux étals tournés vers le milieu : les mêmes sur tous les terrains. */
const quay = (a: number): number => 0.775 + 0.02 * Math.sin(a * 3 + 0.6);
const stalls = (b: Builder, draw: (s: number) => void): void => {
  b.move(-0.47, 0, 0.115, () => b.turn(1.02, () => draw(-1)));
  b.move(0.475, 0, 0.1, () => b.turn(-1.02, () => draw(1)));
};
/** Un étal : quatre montants, l'auvent rayé, son comptoir. */
function booth(b: Builder, post: (x: number, z: number, y: number) => void, top: () => void, low = 0.42, high = 0.6): void {
  for (const s of [-1, 1]) { post(s * 0.235, 0.16, low + 0.012); post(s * 0.225, -0.125, high); }
  awning(b, 0.46, [high + 0.012, -0.15], [low + 0.012, 0.19], 5, 1.1, 0.02);
  top();
}
/** Un montant d'étal : la perche, et au bout un flotteur. */
const perch = (b: Builder, color: string, knob: string, r = 0.016) => (x: number, z: number, y: number): void => {
  b.use(color, { vary: 0.03, snow: 0.2 }).move(x, 0, z, () => b.lathe([[r * 1.25, -0.25], [r, y]], 6));
  b.use(knob, { vary: 0.02, snow: 0.4 }).move(x, y + 0.012, z, () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
};
/** Un comptoir de planches sur deux tréteaux, son dessus à 0,182. */
function counter(b: Builder, plank: () => void, leg: () => void, w = 0.43, d = 0.2): void {
  leg();
  for (const s of [-1, 1]) b.move(s * w * 0.38, -0.1, 0, () => b.box(0.03, 0.26, d * 0.8, { bevel: 0 }));
  for (let k = 0; k < 3; k++) { plank(); b.move((k - 1) * 0.006, 0.16, ((k - 1) * d) / 3, () => b.box(w, 0.022, d / 3 - 0.004, { bevel: 0 })); }
}
interface Scales { lean?: number; t?: number; drop?: number; dish?: number; beam: () => void; line: () => void; plate: () => void; load: (s: number) => void }
/** La balance : un fléau de demi-longueur `w`, deux plateaux, le pivot en 0. */
function scales(b: Builder, w: number, o: Scales): void {
  const { lean = 0.03, t = 0.019, drop = 0.2, dish: r = 0.09, beam, line, plate: metal, load } = o;
  beam();
  limb(b, [[-w, lean, 0], [-w * 0.45, lean * 0.45 + t * 1.1, 0], [0, t * 0.8, 0], [w * 0.45, t * 1.1 - lean * 0.45, 0], [w, -lean, 0]], [t * 0.55, t * 0.95, t * 1.35, t * 0.95, t * 0.55], 6, [0, 0, 1]);
  for (const s of [-1, 1]) {
    const [x, y] = [s * w, -s * lean];
    line();
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; b.tube([[x, y, 0], [x + Math.cos(a) * r * 0.93, y - drop + r * 0.12, Math.sin(a) * r * 0.93]], t * 0.32, 3); }
    b.move(x, y - drop, 0, () => { metal(); b.lathe([[0, -r * 0.3], [r * 0.5, -r * 0.24], [r, r * 0.1], [r * 0.93, r * 0.13], [r * 0.5, -r * 0.08], [0, -r * 0.1]], 10); load(s); });
  }
}
/** Une pièce dressée, gravée des deux côtés ; `mark` dessine son motif, qui sort de z = 0. */
function medal(b: Builder, r: number, color: string, mark: () => void): void {
  const thick = r * 0.24;
  for (const side of [0, Math.PI]) b.turn(side, () => {
    b.pitch(Math.PI / 2, () => {
      b.use(mix(color, '#fff3c4', 0.35), { glow: 1, vary: 0, snow: 0.2 }).lathe([[r, 0], [r, thick * 0.5], [r * 0.82, thick / 2], [r * 0.79, thick * 0.22]], 16);
      b.use(mix(color, '#7a3f12', 0.24), { glow: 1, vary: 0, snow: 0.2 }).lathe([[r * 0.79, thick * 0.22], [0, thick * 0.22]], 16);
    });
    b.use(mix(color, '#fff6d8', 0.5), { glow: 1, vary: 0, snow: 0.2 }).move(0, 0, thick * 0.22 + 0.004, mark);
  });
}
/** Les motifs des pièces du rivage : le poisson, la coquille. */
const fishMark = (b: Builder, r: number) => (): void => void b.face(Array.from({ length: 10 }, (_, k): Vec3 => { const a = (k / 10) * TAU; return [r * (0.1 + Math.cos(a) * 0.48), Math.sin(a) * r * 0.27, 0]; })).face([[-r * 0.3, 0, 0], [-r * 0.66, r * 0.3, 0], [-r * 0.66, -r * 0.3, 0]]);
const shellMark = (b: Builder, r: number) => (): void => { for (let k = 0; k < 5; k++) b.roll((k - 2) * 0.4, () => b.face([[0, -r * 0.42, 0], [r * 0.15, r * 0.4, 0], [0, r * 0.5, 0], [-r * 0.15, r * 0.4, 0]])); };
/** Les fanions tendus du mât aux étals. */
function garland(b: Builder, from: Vec3, to: Vec3, sag: number, n: number, line = HEMP): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; };
  rope(b, seq(5).map(at), 0.005, line);
  for (let k = 0; k < n; k++) {
    const [p, q] = [at((k + 0.14) / n), at((k + 0.86) / n)];
    const m: Vec3 = [(p[0] + q[0]) / 2, Math.min(p[1], q[1]) - 0.07, (p[2] + q[2]) / 2];
    for (const t of [[p, m, q], [q, m, p]]) { if (k % 2) cream(b, 0.03); else team(b, 0.03); b.face(t); }
  }
}
/** Une amphore, son col, sa ceinture claire. */
function amphora(b: Builder, x: number, y: number, z: number, s: number, color: string, lean = 0): void {
  b.move(x, y, z, () => b.roll(lean, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.03, snow: 0.3 }).lathe([[0.02, 0], [0.066, 0.13], [0.052, 0.2], [0.021, 0.235], [0.034, 0.288], [0, 0.285]], 7);
    b.use(CREAM, { vary: 0.02, snow: 0.2 }).lathe([[0.065, 0.12], [0.069, 0.134], [0.064, 0.15]], 7);
  })));
}
/** Un coupon d'étoffe roulé, couché le long de z. */
function bolt(b: Builder, x: number, y: number, z: number, long: number, r: number, color: string, band: string): void {
  b.move(x, y + r, z, () => b.pitch(Math.PI / 2, () => { b.use(color, { vary: 0.03, snow: 0.5 }).lathe([[0, -long / 2], [r, -long / 2], [r, long / 2], [0, long / 2]], 8); b.use(band, { vary: 0.03, snow: 0.4 }).lathe([[r * 1.07, long * 0.22], [r * 1.07, long * 0.34]], 8); }));
}
/** Une nasse d'osier, couchée le long de z. */
function creel(b: Builder, x: number, y: number, z: number, yaw: number, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use(salted(0.55), { vary: 0.03, snow: 0.4 }).box(0.13, 0.014, 0.2, { bevel: 0 });
    const hoop = (q: number, f: number): Vec3 => { const a = f * Math.PI; return [Math.cos(a) * 0.062, 0.012 + Math.sin(a) * 0.1, q]; };
    b.use('#a8834f', { vary: 0.05, snow: 0.4 });
    for (const q of [-0.09, 0, 0.09]) b.tube(seq(5).map((f) => hoop(q, f)), 0.008, 4);
    for (const f of [0.14, 0.32, 0.5, 0.68, 0.86]) b.tube([hoop(-0.09, f), hoop(0.09, f)], 0.005, 3);
    b.use('#e98a4a', { vary: 0.03, snow: 0.2 }).move(0, 0.04, 0.01, () => b.ball(0.036, 0.022, 0.03, { detail: 0 }));
  })));
}
/** Une corbeille d'huîtres et de coquilles. */
function oysters(b: Builder, x: number, y: number, z: number, s = 1): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#b98b55', { vary: 0.05, snow: 0.3 }).lathe([[0.056, 0], [0.084, 0.046], [0.074, 0.046], [0, 0.03]], 9);
    for (let k = 0; k < 6; k++) scallop(b, Math.sin(k * 1.05) * 0.04 * (k ? 1 : 0), 0.04 + (k ? 0 : 0.014), Math.cos(k * 1.05) * 0.04 * (k ? 1 : 0), 0.03, k * 1.3, SHELLS[k % 4], 2);
  }));
}

/** Bronze : on vend à bord ; une galère à sec fait la halle, sa voile l'abri, son mât la grande balance. */
const market2 = (() => {
  const h = hull({ long: 1.16, beam: 0.44, deep: 0.28, sheer: 0.11, at: [0, 0.37, -0.39], afloat: true });
  const sail: Spot = (u, v) => { const q = u * 2 - 1; return [q * lerp(0.4, 0.37, v), lerp(0.7, 0.86, v) + 0.05 * Math.sin(Math.PI * clamp(v, 0, 1)) - 0.045 * Math.abs(Math.sin(u * TAU)) * (1 - v * 0.6), lerp(-0.2, -0.62, v)]; };
  return {
    base: (b: Builder): void => {
      beach(b, quay, { tufts: 7, bits: 9, clear: (a) => Math.cos(a) > 0.93 });
      // La cale de chaux et de galets où l'on a hissé le navire.
      b.move(0, 0, -0.39, () => {
        b.use('#c9c0b0', { vary: 0.02, snow: 0.6 });
        loft(b, oblong(0.94, 0.38, 0.06), [[0, -0.3], [0, 0.06], [-0.012, 0.075]]);
        for (const [x, z] of [[-0.42, 0.17], [-0.3, 0.19], [-0.16, 0.185], [0.17, 0.19], [0.3, 0.185], [0.43, 0.16]]) pebble(b, x, 0.05, z, 0.05);
      });
    },
    walls: (b: Builder): void => {
      for (const s of [1, -1]) {
        lining(b, flank(h, s, true), 9, 0.6, 2);
        clinker(b, flank(h, s, true), { rows: 6, cols: 9, under: null, paint: (k) => void (k === 5 ? b.use(PATINA, { vary: 0.03, snow: 0.7 }) : k === 4 ? b.use(CREAM, { vary: 0.03, snow: 0.6 }) : b.use(salted((k % 2 ? 0.05 : 0.5) + b.random() * 0.45), { vary: 0.012, snow: 0.8 })) });
        b.use(salted(0.1), { vary: 0.03, snow: 0.6 }).tube(seq(10).map((f) => h(f, s)), 0.017, 5);
      }
      planked(b, h, 0.05, 0.95, 0.345, 8);
      limb(b.use(mix(salted(0.2), TAR, 0.25), { vary: 0.02, snow: 0.6 }), seq(9).map((f) => add(h(f, 0), [0, -0.01, 0])), 0.026, 5, [0, 0, 1]);
      // L'éperon et l'œil à la proue, le cygne à la poupe, les boucliers le long du bord.
      const [stern, bow] = [h(0, 0), h(0.95, 0)];
      b.move(bow[0] + 0.02, bow[1] + 0.02, bow[2], () => ram(b, 0.7));
      swan(b, add(stern, [0.03, -0.02, 0]), 0.72, [0.1, -0.03, 0]);
      onto(b, flank(h, 1, true), 0.14, 0.66, () => eye(b, 0.05), 0.012);
      for (const u of [0.32, 0.68]) onto(b, flank(h, 1, true), u, 0.72, () => roundShield(b, 0.07), 0.012);
      // La planche où l'on monte.
      for (let k = 0; k < 6; k++) { const f = (k + 0.5) / 6; b.use(salted(0.4 + (k % 2) * 0.4), { vary: 0.03, snow: 0.7 }).move(0, lerp(0.385, 0.045, f), lerp(-0.19, 0.08, f), () => b.pitch(0.9, () => b.box(0.19, 0.016, 0.062, { bevel: 0, middle: true }))); }
      for (const s of [-1, 1]) spar(b, [s * 0.075, 0.39, -0.215], [s * 0.075, 0.025, 0.075], 0.012, 0.2, 4);
      for (const s of [-1, 1]) for (const [x, z, y] of [[0.39, -0.21, 0.7], [0.365, -0.6, 0.85]]) spar(b, [s * x * 0.96, 0.32, lerp(-0.39, z, 0.6)], [s * x, y + 0.03, z], 0.014, 0.5, 5);
    },
    roof: (b: Builder): void => {
      cloth(b, sail, 16, 4, (i) => ((i >> 1) % 2 ? cream(b, 0.004) : team(b, 0.004)));
      teeth(b, sail, 16, 0.055, (i) => ((i >> 1) % 2 ? team(b, 0.004) : cream(b, 0.004)));
      spar(b, [-0.43, 0.715, -0.195], [0.43, 0.715, -0.195], 0.013, 0.7, 5);
      stalls(b, () => booth(b, perch(b, PATINA, '#e0a24c'), () => counter(b, () => b.use(salted(0.3 + b.random() * 0.6), { vary: 0.03, snow: 0.5 }), () => b.use(PATINA, { vary: 0.03, snow: 0.2 }))));
    },
    trade: (b: Builder): void => {
      const bronze = (): void => void b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 });
      // Le mât porte la balance : du cuivre d'un côté, des perles de l'autre ; la pièce au poisson tout en haut.
      b.move(0, 0, -0.39, () => {
        spar(b, [0, 0.3, 0], [0, 1.24, 0], 0.024, 0.3, 7);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.028, 0.95], [0.034, 0.955], [0.034, 1.0], [0.028, 1.005]], 8);
        b.move(0, 1.17, 0, () => scales(b, 0.29, { lean: 0.035, t: 0.021, drop: 0.2, dish: 0.1, beam: bronze, line: () => b.use('#8a5a2c', { vary: 0, snow: 0.2 }), plate: () => b.use('#d9963f', { glow: 1, vary: 0.02, snow: 0.2 }), load: (s) => {
          if (s < 0) for (const [x, y, a] of [[0, 0, 0.3], [0.004, 0.026, 0.8]]) b.use('#c25a24', { glow: 1, vary: 0.05, snow: 0.3 }).move(x, y - 0.006, 0, () => b.turn(a, () => b.box(0.1, 0.024, 0.06, { bevel: 0 })));
          else for (let k = 0; k < 5; k++) b.use('#fbeadb', { glow: 1, vary: 0.02, snow: 0.3 }).move(Math.cos(k * 1.57) * 0.036 * (k < 4 ? 1 : 0), k < 4 ? 0.012 : 0.05, Math.sin(k * 1.57) * 0.036 * (k < 4 ? 1 : 0), () => b.ball(0.029, 0.029, 0.029, { detail: 0 }));
        } }));
        b.move(0, 1.32, 0, () => medal(b, 0.095, '#d39a4a', fishMark(b, 0.095)));
      });
      // Sur le pont, les amphores ; sur les étals, la pêche à gauche, la pourpre et le bronze à droite.
      for (const [x, z, s, c, l] of [[-0.36, -0.36, 0.95, '#d9804a', 0], [-0.24, -0.4, 1.05, '#efc98c', 0.05], [-0.13, -0.35, 0.95, '#d9804a', 0], [0.17, -0.36, 1.05, '#efc98c', 0], [0.29, -0.4, 0.95, '#d9804a', -0.06], [0.39, -0.37, 0.85, '#efc98c', 0]] as const) amphora(b, x, 0.335, z, s, c, l);
      stalls(b, (s) => {
        if (s < 0) {
          b.use('#7f9a55', { vary: 0.05, snow: 0.3 }).move(-0.075, 0.182, 0.01, () => b.box(0.25, 0.006, 0.15, { bevel: 0 }));
          for (let k = 0; k < 5; k++) fish(b, -0.17 + k * 0.048, 0.2, 0.015, 0.2, 1, CATCH[k % 4]);
          oysters(b, 0.135, 0.182, 0.015, 0.95);
          return;
        }
        ['#8e3b7a', '#a8508f', '#3f6fa0', '#8e3b7a'].forEach((c, k) => bolt(b, -0.165 + k * 0.066, 0.182 + (k % 2) * 0.003, 0, 0.18, 0.031, c, CREAM));
        bronze();
        b.move(0.145, 0.182, 0.01, () => b.lathe([[0.03, 0], [0.066, 0.045], [0.052, 0.085], [0.064, 0.1], [0.05, 0.1], [0, 0.03]], 10));
        for (const [x, r] of [[-0.12, 0.034], [0, 0.043], [0.12, 0.034]]) { rope(b, [[x, 0.43, 0.16], [x, 0.4 - r, 0.162]], 0.004); bronze(); b.move(x, 0.38 - r, 0.166, () => b.pitch(Math.PI / 2, () => b.lathe([[r, -0.006], [r * 0.9, 0.006], [0, 0.012]], 10))); }
      });
      // Devant : les lingots et une amphore à droite, le sel et les nasses à gauche.
      for (let k = 0; k < 4; k++) b.use('#c25a24', { glow: 1, vary: 0.06, snow: 0.3 }).move(0.43, 0.03 + k * 0.026, 0.49, () => b.turn(0.35 + (k % 2) * 0.4, () => b.box(0.17, 0.024, 0.1, { bevel: 0, taper: 0.9 })));
      amphora(b, 0.29, 0.02, 0.6, 0.95, '#c8703f');
      amphora(b, 0.58, 0.02, 0.38, 1.05, '#efc98c', -0.08);
      saltHeap(b, -0.36, 0.03, 0.54, 0.085);
      creel(b, -0.55, 0.03, 0.4, 0.9, 1.05);
    },
    decor: (b: Builder): void => {
      garland(b, [0, 1.08, -0.37], [-0.62, 0.46, 0.36], 0.07, 8);
      garland(b, [0, 1.08, -0.37], [0.625, 0.46, 0.345], 0.07, 8);
      coil(b, -0.25, 0.03, 0.62, 0.05, 2);
      starfish(b, 0.13, 0.03, 0.3, 0.045);
      gull(b, add(h(0.86, 1), [0, 0.015, 0]), 0.9, 0.9);
    },
  };
})();

/** Moyen Âge : la halle au poisson, un plancher sur pieux sous une carène de bardeaux ; la balance pend au pignon du porche. */
const market3 = (() => {
  const [z0, floor, eave, peak] = [-0.37, 0.1, 0.46, 1.05];
  const beam = salted(0.02);
  const oak = (b: Builder): void => void b.use(beam, { vary: 0.05, snow: 0.2 });
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.3 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  const roof = carene(1.02, 0.62, eave - 0.03, peak, 0.05, 0.05);
  const porch3 = carene(0.36, 0.34, 0.43, 0.7, 0.03, 0.01);
  return {
    base: (b: Builder): void => {
      beach(b, quay, { tufts: 6, bits: 8, clear: (a) => Math.cos(a) > 0.93 });
      deck(b, 0, 0.92, z0 - 0.23, z0 + 0.24, floor, 7);
      piles(b, [[-0.44, -0.14], [-0.22, -0.14], [0.22, -0.14], [0.44, -0.14], [-0.44, -0.59], [0.44, -0.59]], floor + 0.02, 0.028);
      // Deux marches, et la planche des charrettes à fleur de sable.
      b.use(salted(0.45), { vary: 0.03, snow: 0.6 }).move(0, 0, -0.095, () => b.box(0.34, 0.055, 0.07, { bevel: 0 }));
      for (let k = 0; k < 6; k++) b.use(salted(0.3 + (k % 3) * 0.25), { vary: 0.03, snow: 0.7 }).move((k % 2) * 0.01, 0.022, 0.02 + k * 0.062, () => b.box(0.3, 0.014, 0.05, { bevel: 0 }));
    },
    walls: (b: Builder) => b.move(0, 0, z0, () => {
      for (const x of [-0.4, -0.145, 0.145, 0.4]) for (const s of [-1, 1]) { oak(b); b.move(x, floor - 0.02, s * 0.19, () => b.box(0.044, eave - floor + 0.01, 0.044, { bevel: 0 })); }
      oak(b);
      for (const s of [-1, 1]) {
        b.move(0, eave - 0.035, s * 0.19, () => b.box(0.9, 0.046, 0.05, { bevel: 0 }));
        b.move(s * 0.4, eave - 0.03, 0, () => b.box(0.05, 0.042, 0.4, { bevel: 0 }));
        for (const [p, q] of [[0.4, 0.31], [0.145, 0.24]]) limb(b, [[s * p, eave - 0.14, 0.19], [s * lerp(p, q, 0.3), eave - 0.06, 0.19], [s * q, eave - 0.02, 0.19]], 0.013, 4, [0, 0, 1]);
      }
      // Derrière, un bardage à mi-hauteur, une fenêtre de chaque côté.
      b.move(0, 0, -0.2, () => {
        b.use(WASHED, { vary: 0.02, snow: 0.2 }).move(0, floor - 0.02, 0, () => b.box(0.84, 0.25, 0.02, { bevel: 0 }));
        b.turn(Math.PI, () => b.move(0, 0, 0.011, () => { siding(b, () => 0.42, floor - 0.01, 0.33, 5, board(b)); for (const x of [-0.25, 0.25]) b.move(x, 0.16, 0.01, () => sash(b, 0.12, 0.12, { frame: FOAM, bars: [1, 1] })); }));
      });
      // Les deux pignons : l'ogive bardée, un œil-de-bœuf.
      for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, 0.44, () => {
        cheek(b, 0.56, eave + 0.02, peak - 0.02, 7, board(b));
        b.turn(Math.PI, () => b.use('#cbbfa9', { vary: 0.02, snow: 0 }).face(gable(0.56, eave + 0.02, eave + 0.03, peak - 0.03, 2).map(([x, y]): Vec3 => [x, y, 0.004])));
        b.move(0, 0.68, 0.012, () => porthole(b, 0.055, true, beam, LAMP, 10));
        oak(b);
        plate(b, box(0.58, 0.034, 0, eave), 0.022);
      }));
    }),
    roof: (b: Builder): void => {
      b.move(0, 0, z0, () => {
        for (const s of roof) {
          tiles(b, s, { rows: 7, wide: 0.1, under: '#8f8371', paint: glazed(b, SHAKES, 3) });
          for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.018, 4, [1, 0, 0]);
        }
        // Un filet sèche en travers du pan de devant, un bout de toile à la couleur du joueur sur l'autre.
        net(b, (u, v) => over(roof[0], lerp(0.56, 0.95, u), lerp(0.4, 0.93, v), 0.022), 6, 5, 5);
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.18, -1.04, -0.6, 0, 0.6, 1.04, 1.18].map((q): Vec3 => [q * 0.51, peak + 0.012 + 0.05 * q * q + (Math.abs(q) > 1.1 ? 0.06 : 0), 0]), [0.012, 0.024, 0.028, 0.028, 0.028, 0.024, 0.012], 6, [0, 0, 1]);
      });
      b.move(0, 0, -0.1, () => b.turn(Math.PI / 2, () => {
        for (const s of porch3) tiles(b, s, { rows: 4, wide: 0.1, under: '#8f8371', paint: (row) => (row === 1 ? team(b, 0) : void b.use(SHAKES[Math.floor(b.random() * 4)], { vary: 0.05, snow: 1 })) });
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [[-0.24, 0.735, 0], [-0.17, 0.712, 0], [0.18, 0.712, 0]], [0.01, 0.02, 0.02], 5, [0, 0, 1]);
      }));
      stalls(b, () => booth(b, perch(b, salted(0.35), '#e0a24c', 0.018), () => counter(b, () => b.use(salted(0.3 + b.random() * 0.6), { vary: 0.03, snow: 0.5 }), () => oak(b))));
    },
    trade: (b: Builder): void => {
      // Le pignon du porche et la balance publique.
      b.move(0, 0, 0.045, () => {
        cheek(b, 0.32, 0.45, 0.69, 4, board(b));
        oak(b);
        b.move(0, 0.42, 0, () => b.box(0.44, 0.036, 0.04, { bevel: 0 }));
        for (const s of [-1, 1]) { b.move(s * 0.16, 0.0, 0, () => b.box(0.034, 0.43, 0.034, { bevel: 0 })); b.move(s * 0.16, 0.425, -0.11, () => b.box(0.03, 0.03, 0.2, { bevel: 0 })); }
      });
      b.move(0, 0.36, 0.09, () => {
        b.use('#4a4542', { glow: 1, vary: 0, snow: 0 }).tube([[0, 0.075, -0.03], [0, 0, 0]], 0.007, 4);
        scales(b, 0.18, { lean: 0.022, t: 0.014, drop: 0.15, dish: 0.072, beam: () => b.use('#5b5f6a', { glow: 1, vary: 0.02, snow: 0.2 }), line: () => b.use('#4a4542', { vary: 0, snow: 0 }), plate: () => b.use('#f0b03a', { glow: 1, vary: 0.02, snow: 0.2 }), load: (s) => { if (s < 0) for (let k = 0; k < 3; k++) fish(b, (k - 1) * 0.032, 0.012, 0, 0.2 * k, 0.8, CATCH[k]); else for (const [x, l, r] of [[-0.018, 0.05, 0.02], [0.024, 0.034, 0.016]]) b.use('#5b5f6a', { glow: 1, vary: 0, snow: 0.2 }).move(x, 0, 0, () => b.lathe([[r, -0.005], [r * 0.9, l], [0, l + 0.01]], 7)); } });
      });
      // La pièce à la coquille, au faîte.
      b.move(0, 0, z0, () => {
        b.use('#4a4542', { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.036, peak], [0.022, peak + 0.06], [0.01, peak + 0.12]], 7);
        b.move(0, peak + 0.215, 0, () => medal(b, 0.12, '#f2b632', shellMark(b, 0.12)));
        // Sous la halle : les thons pendus, le sel, les caques de harengs.
        spar(b, [-0.41, eave - 0.012, 0.12], [0.41, eave - 0.012, 0.12], 0.012, 0.3, 4);
        strung(b, [-0.36, eave - 0.012, 0.12], [0.36, eave - 0.012, 0.12], 7, 1.15);
      });
      b.move(-0.28, floor, -0.36, () => { cask(b, 1); b.move(0, 0.175, 0, () => { for (let k = 0; k < 4; k++) fish(b, Math.sin(k * 1.6) * 0.025, 0.012, Math.cos(k * 1.6) * 0.02, k * 1.6, 0.8, CATCH[(k + 2) % 4]); }); });
      saltHeap(b, 0.27, floor, -0.36, 0.1);
      sack(b, 0.06, floor, -0.42, 0.8);
      stalls(b, (s) => {
        if (s < 0) { for (const x of [-0.115, 0.075]) b.move(x, 0.182, 0.005, () => crate(b, 0.17, 0.045, 0.16, '#d2ab74', '#a5764a', () => iced(b, 0.17, 0.16, 3, 0.95))); return; }
        // La morue sèche en pile, les huîtres.
        for (let k = 0; k < 4; k++) b.use(k % 2 ? '#efe2c0' : '#dcc896', { vary: 0.04, snow: 0.3 }).move(-0.11 + (k % 2) * 0.01, 0.183 + k * 0.014, 0, () => b.turn(k * 0.2 - 0.3, () => b.slab([[-0.08, 0], [-0.03, -0.045], [0.05, -0.035], [0.09, 0], [0.05, 0.035], [-0.03, 0.045]].map(([x, z]): Flat => [x, z]), 0.011)));
        oysters(b, 0.055, 0.182, 0.02);
        jar(b, 0.17, 0, 0.62, '#6fae9f', 0.182);
      });
      b.move(0.43, 0.02, 0.5, () => cask(b, 1));
      b.move(0.585, 0.02, 0.37, () => b.turn(-0.4, () => crate(b, 0.17, 0.09, 0.14, '#d2ab74', '#a5764a', () => { for (let k = 0; k < 4; k++) fish(b, -0.05 + k * 0.034, 0.004, 0, 0.3 - k * 0.15, 0.9, CATCH[k]); })));
      creel(b, -0.41, 0.03, 0.53, 0.7, 1.05);
    },
    decor: (b: Builder): void => {
      garland(b, [-0.1, 1.06, z0 + 0.06], [-0.61, 0.46, 0.36], 0.07, 8);
      garland(b, [0.1, 1.06, z0 + 0.06], [0.61, 0.46, 0.345], 0.07, 8);
      coil(b, -0.27, 0.03, 0.62, 0.05, 2);
      gull(b, [0.42, peak + 0.045, z0], 0.7, 0.95);
    },
  };
})();

/** Industrie : la criée ; un quai de brique, une nef de tôle peinte, un petit phare qui porte la balance. */
const market4 = (() => {
  const [z0, w, d, floor, spring] = [-0.35, 0.92, 0.5, 0.09, 0.43];
  const [zf, zb] = [z0 + d / 2 - 0.02, z0 - d / 2 + 0.01];
  const tin = ['#c3d6da', '#d6e4e6'];
  /** La nef : un berceau aplati, le faîte le long de x. */
  const nave: Spot = (u, v) => { const a = (v - 0.5) * Math.PI * 0.98; return [lerp(-0.5, 0.5, u), spring + Math.cos(a) * 0.3, z0 - Math.sin(a) * 0.29]; };
  const painted = (b: Builder) => (k: number): void => void b.use(k % 2 ? PAINT : mix(PAINT, '#d9e4df', 0.45), { vary: 0.012, snow: 0.2 });
  const iron = (b: Builder): void => void b.use(IRON, { vary: 0.02, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, quay, { slab: '#d8ccb5', lawn: 0.87, tufts: 5, bits: 6 });
      b.move(0, 0, z0, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0, -0.3], [0, 0.062]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.7 });
        loft(b, oblong(w, d, 0.02), [[0, 0.058], [0.014, 0.062], [0.014, 0.082], [0.004, floor]]);
      });
      // Le nez du quai rayé, les défenses de corde, deux marches.
      for (let k = 0; k < 12; k++) if (Math.abs(k - 5.5) > 2) { if (k % 2) cream(b, 0); else team(b, 0); b.move((k - 5.5) * 0.076, 0.034, z0 + d / 2 + 0.018, () => b.box(0.076, 0.04, 0.02, { bevel: 0 })); }
      b.use(DRESSED, { vary: 0.03, snow: 0.6 });
      b.move(0, -0.1, z0 + d / 2 + 0.03, () => b.box(0.3, 0.162, 0.06, { bevel: 0 }));
      b.move(0, -0.1, z0 + d / 2 + 0.085, () => b.box(0.34, 0.135, 0.07, { bevel: 0 }));
    },
    walls: (b: Builder): void => {
      // Le mur du fond et les deux joues : la brique, puis le bardage peint.
      b.move(0, 0, zb, () => b.turn(Math.PI, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, floor, -0.012, () => b.box(0.88, 0.13, 0.034, { bevel: 0, middle: false }));
        b.use(PAINT, { vary: 0.012, snow: 0.2 }).move(0, floor + 0.13, -0.03, () => b.box(0.88, spring - floor - 0.12, 0.026, { bevel: 0 }));
        siding(b, () => 0.44, floor + 0.13, spring + 0.01, 5, painted(b), 0.009);
        bricks(b, 0.84, floor + 0.01, 0.11, KILN, 0.2, 0.066, 0.031);
        for (const x of [-0.3, 0, 0.3]) b.move(x, 0.245, 0.01, () => sash(b, 0.14, 0.13, { frame: FOAM, lit: !x, bars: [2, 1] }));
      }));
      for (const s of [-1, 1]) b.move(s * 0.44, 0, z0, () => b.turn((s * Math.PI) / 2, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, floor, -0.014, () => b.box(0.44, 0.13, 0.03, { bevel: 0 }));
        siding(b, () => 0.22, floor + 0.13, spring, 5, painted(b), 0.009);
        siding(b, (y) => 0.29 * Math.sqrt(Math.max(0, 1 - ((y - spring) / 0.3) ** 2)), spring, spring + 0.285, 6, painted(b), 0.009);
        b.turn(Math.PI, () => { b.use('#dfe6e0', { vary: 0.02, snow: 0 }).face(box(0.44, spring - floor, 0, floor).map(([x, y]): Vec3 => [x, y, 0.001])).face(seq(8).map((f): Vec3 => [Math.cos(f * Math.PI) * 0.28, spring + Math.sin(f * Math.PI) * 0.285, 0.001])); });
        b.move(0, 0.25, 0.01, () => sash(b, 0.18, 0.13, { frame: FOAM, lit: s > 0, bars: [2, 1] }));
        b.move(0, spring + 0.13, 0.012, () => porthole(b, 0.07, s < 0, '#d9a441', s < 0 ? LAMP : SEA, 12));
      }));
      // La fonte : quatre colonnes, la poutre, les écoinçons.
      for (const x of [-0.42, -0.17, 0.17, 0.42]) { iron(b); b.move(x, floor, zf, () => b.lathe([[0.026, 0], [0.014, 0.04], [0.012, 0.29], [0.028, 0.33]], 7)); b.use('#d9a441', { glow: 1, vary: 0, snow: 0.2 }).move(x, floor + 0.26, zf, () => b.lathe([[0.013, 0], [0.02, 0.006], [0.013, 0.018]], 7)); }
      b.use(NAVY, { vary: 0.02, snow: 0.2 }).move(0, spring - 0.018, zf, () => b.box(0.96, 0.036, 0.04, { bevel: 0 }));
      iron(b);
      for (const [x, s] of [[-0.42, 1], [-0.17, -1], [-0.17, 1], [0.17, -1], [0.17, 1], [0.42, -1]]) limb(b, [[x, spring - 0.1, zf], [x + s * 0.03, spring - 0.045, zf], [x + s * 0.085, spring - 0.018, zf]], 0.008, 4, [0, 0, 1]);
    },
    roof: (b: Builder): void => {
      shell(b, nave, 14, 8, 0.014, (i, j) => (j === 0 || j === 7 ? (i % 2 ? cream(b, 0) : team(b, 0)) : j === 2 && i > 1 && i < 12 && (i < 5 || i > 8) ? b.use(i % 5 === 0 ? LAMP : GLASS, { glow: i % 5 === 0 ? 2 : 1, vary: 0.04, snow: 0.2 }) : b.use(tin[i % 2], { vary: 0.012, snow: 0.7 })), () => b.use('#e8efe9', { vary: 0, snow: 0 }), () => b.use(PAINT, { vary: 0, snow: 0.6 }));
      // Le fronton de l'horloge, au milieu de la façade.
      b.move(0, 0, zf + 0.015, () => {
        b.use(PAINT, { vary: 0.01, snow: 0.3 }).move(0, spring - 0.01, -0.06, () => b.slab(arch(0.34, 0.34, 10), 0.13));
        b.use(NAVY, { vary: 0.02, snow: 0.5 }).move(0, spring - 0.01, -0.06, () => limb(b, [[-0.178, 0, 0], ...seq(8).map((f): Vec3 => [-Math.cos(f * Math.PI) * 0.178, 0.17 + Math.sin(f * Math.PI) * 0.178, 0]), [0.178, 0, 0]], 0.014, 4, [0, 0, 1]));
        b.move(0, spring + 0.175, 0.006, () => clock(b, 0.115, 0.42));
        for (let k = 0; k < 6; k++) { const x = (k - 2.5) * 0.054; if (k % 2) cream(b, 0.004); else team(b, 0.004); const t: Vec3[] = [[x - 0.027, spring - 0.012, 0.012], [x, spring - 0.065, 0.012], [x + 0.027, spring - 0.012, 0.012]]; b.face(t).face([...t].reverse()); }
      });
      stalls(b, () => booth(b, perch(b, IRON, '#d98a52', 0.013), () => counter(b, () => b.use('#fbf3e2', { vary: 0.01, snow: 0.6 }), () => iron(b))));
    },
    trade: (b: Builder): void => {
      // Le petit phare du faîte ; son feu, et le fléau posé sur sa coiffe.
      b.move(0, 0, z0, () => {
        const y = spring + 0.29;
        for (let k = 0; k < 4; k++) { if (k % 2) cream(b, 0); else team(b, 0); b.lathe([[0.074 - k * 0.004, y - 0.03 + k * 0.05], [0.07 - k * 0.004, y + 0.02 + k * 0.05]], 14); }
        iron(b);
        b.lathe([[0.058, y + 0.166], [0.088, y + 0.176], [0.088, y + 0.188], [0, y + 0.19]], 14);
        b.use('#ffdf9a', { glow: 3, vary: 0, snow: 0 }).lathe([[0.046, y + 0.188], [0.046, y + 0.255]], 10);
        iron(b);
        for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; b.tube([ring(a, 0.05, y + 0.185), ring(a, 0.05, y + 0.26)], 0.006, 3); }
        b.use(COPPER, { vary: 0.03, snow: 0.6 }).lathe([[0.068, y + 0.252], [0.04, y + 0.3], [0.018, y + 0.318], [0.014, y + 0.37]], 12);
        b.move(0, y + 0.385, 0, () => {
          scales(b, 0.27, { lean: 0.028, t: 0.019, drop: 0.2, dish: 0.09, beam: () => b.use('#e0a840', { glow: 1, vary: 0.02, snow: 0.2 }), line: () => b.use('#6a4a2c', { vary: 0, snow: 0 }), plate: () => b.use('#e8b24c', { glow: 1, vary: 0.02, snow: 0.2 }), load: (s) => { if (s < 0) for (let k = 0; k < 3; k++) fish(b, (k - 1) * 0.036, 0.012, 0, 0.25 * k, 0.95, CATCH[k]); else for (const [x, n] of [[-0.03, 4], [0.028, 3]]) b.use('#dfe6ec', { glow: 1, vary: 0.02, snow: 0.3 }).move(x, -0.01, 0, () => b.lathe([[0.026, 0], [0.026, n * 0.014], [0, n * 0.014]], 8)); } });
          b.use('#e0a840', { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.028, -0.02], [0.028, 0.022], [0.012, 0.035], [0.02, 0.055], [0, 0.085]], 8);
        });
      });
      // Sous la nef : les tonneaux et les caisses de marée, la glace.
      b.move(-0.3, floor, -0.36, () => cask(b, 1, '#b9794a', '#3d4a4c'));
      b.move(-0.02, floor, -0.38, () => crate(b, 0.24, 0.1, 0.17, '#e2bd88', '#a5764a', () => iced(b, 0.24, 0.17, 4, 1)));
      b.move(0.28, floor, -0.38, () => crate(b, 0.19, 0.15, 0.17));
      stalls(b, (s) => {
        if (s < 0) { for (const x of [-0.12, 0.08]) b.move(x, 0.182, 0.0, () => crate(b, 0.18, 0.04, 0.16, '#dfe6ec', '#9fb0b8', () => iced(b, 0.18, 0.16, 3, 0.95))); return; }
        // Les sardines en boîte, l'huile et le citron.
        for (const [x, y, c] of [[-0.15, 0, NAVY], [-0.045, 0, ''], [-0.1, 0.032, '#f2c14a'], [0.005, 0.032, NAVY], [-0.045, 0.064, '']] as const) b.move(x, 0.182 + y, 0.01, () => { b.use('#c4ccd4', { glow: 1, vary: 0.02, snow: 0.2 }); loft(b, oblong(0.094, 0.066, 0.018, 2), [[0, 0], [0, 0.03]]); if (c) b.use(c, { vary: 0.02, snow: 0.2 }); else team(b, 0); b.move(0, 0.03, 0, () => b.box(0.07, 0.002, 0.044, { bevel: 0 })); });
        ['#d9a03a', '#4f8f5a', '#d9a03a'].forEach((c, k) => b.use(c, { glow: 1, vary: 0.05, snow: 0.1 }).move(0.085 + k * 0.045, 0.182, (k % 2) * 0.05 - 0.02, () => b.lathe([[0.019, 0], [0.019, 0.052], [0.007, 0.072], [0.007, 0.096], [0, 0.096]], 7)));
      });
      // Devant : à gauche les nasses, à droite les caisses du départ.
      creel(b, -0.42, 0.036, 0.5, 0.75, 1.1);
      creel(b, -0.58, 0.036, 0.36, 1.1, 0.95);
      b.move(0.56, 0.036, 0.37, () => b.turn(-0.3, () => { crate(b, 0.18, 0.12, 0.15); b.move(0.01, 0.12, 0, () => crate(b, 0.13, 0.07, 0.12, '#e2bd88', '#a5764a', () => iced(b, 0.13, 0.12, 2, 0.8))); }));
      b.move(0.43, 0.036, 0.5, () => cask(b, 0.85, '#b9794a', '#3d4a4c'));
    },
    decor: (b: Builder): void => {
      gaslight(b, -0.31, 0.62, 0.36);
      gaslight(b, 0.31, 0.62, 0.36);
      garland(b, [-0.07, 0.94, z0 + 0.06], [-0.61, 0.46, 0.36], 0.05, 8, IRON);
      garland(b, [0.07, 0.94, z0 + 0.06], [0.61, 0.46, 0.345], 0.05, 8, IRON);
      gull(b, [0.36, spring + 0.31, z0], 0.7, 0.95);
    },
  };
})();

/** Atome : la criée du front de mer, un pont de paquebot posé sur la plage, ses parasols pour étals. */
const market5 = (plain: Craft) => {
  const [z0, floor, eave] = [-0.4, 0.078, 0.5];
  const [house, sun, cabin] = [oblong(0.86, 0.4, 0.195, 6), oblong(0.96, 0.5, 0.245, 6), oblong(0.36, 0.2, 0.095, 5)];
  const white = (b: Builder): void => void b.use(PAINT, { vary: 0.005, snow: 0.3 });
  const chrome = (b: Builder): void => void b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, quay, { slab: '#efe6d4', lawn: 0.87, tufts: 5, bits: 6 });
      b.move(0, 0, z0, () => {
        b.use(NAVY, { vary: 0, snow: 0.2 });
        loft(b, house, [[0.014, -0.3], [0.014, 0.034]], false);
        white(b);
        loft(b, house, [[0.018, 0.034], [0.018, 0.062], [0.006, 0.07]], false);
        b.use('#d9b98a', { vary: 0.02, snow: 0.6 }).face(house.map(([x, z]): Vec3 => [x * 1.02, floor, z * 1.04]));
      });
      // Le nez du quai rayé, la marche ; des lames de teck jusqu'à la place des porteurs.
      for (let k = 0; k < 7; k++) { if (k % 2) cream(b, 0); else team(b, 0); b.move((k - 3) * 0.074, 0.026, z0 + 0.222, () => b.box(0.074, 0.044, 0.03, { bevel: 0 })); }
      for (let k = 0; k < 7; k++) b.use(k % 2 ? '#e2c79c' : '#d4b283', { vary: 0.02, snow: 0.7 }).move(0, 0.024, -0.115 + k * 0.066, () => b.box(0.32, 0.016, 0.056, { bevel: 0 }));
    },
    walls: (b: Builder) => b.move(0, 0, z0, () => {
      // La muraille ronde ferme le fond et les deux bouts : hublots, lisse marine, bande de couleur.
      const [u0, u1, n] = [0.17, 0.83, 24];
      const skin = skirt(house, 0, 1);
      const at = (k: number, y: number, inset = 0): Vec3 => { const p = over(skin, lerp(u0, u1, k / n), 0.5, inset); return [p[0], y, p[2]]; };
      for (let k = 0; k < n; k++) {
        for (const [y0, y1, paint] of [[floor - 0.01, 0.13, () => b.use(NAVY, { vary: 0, snow: 0.1 })], [0.13, 0.4, () => white(b)], [0.4, 0.43, () => team(b, 0)], [0.43, eave, () => white(b)]] as const) { paint(); b.face([at(k, y0), at(k + 1, y0), at(k + 1, y1), at(k, y1)]); }
        b.use(k % 4 < 2 ? '#a5e0d6' : '#c4ece4', { vary: 0.01, snow: 0 }).face([at(k + 1, floor, -0.02), at(k, floor, -0.02), at(k, eave, -0.02), at(k + 1, eave, -0.02)]);
      }
      for (const k of [0, n]) { chrome(b); b.tube([at(k, floor, -0.01), at(k, eave, -0.01)], 0.016, 6); }
      for (const [u, lit] of [[0.215, true], [0.275, false], [0.4, true], [0.5, false], [0.6, true], [0.725, false], [0.785, true]] as const) onto(b, skin, u, 0, () => b.move(0, 0.265, 0, () => porthole(b, 0.05, lit, CHROME, lit ? LAMP : SEA, 11)), 0.004);
      for (const x of [-0.16, 0.16]) { chrome(b); b.move(x, floor, 0.185, () => b.lathe([[0.024, 0], [0.013, 0.02], [0.013, 0.4], [0.03, 0.425]], 8)); }
      // Le bar à coquillages, rond lui aussi : l'émail, deux joncs, la glace et la pêche.
      const bar5 = oblong(0.44, 0.13, 0.062, 4);
      b.move(-0.05, floor, 0.04, () => {
        b.use(SEA, { vary: 0.01, snow: 0.1 });
        loft(b, bar5, [[-0.01, 0], [0, 0.012], [0, 0.12]], false);
        chrome(b);
        loft(b, bar5, [[0, 0.045], [0.006, 0.05], [0.006, 0.062], [0, 0.067]], false);
        loft(b, bar5, [[0, 0.118], [0.01, 0.122], [0.01, 0.136], [-0.008, 0.138]], false);
        b.move(0, 0.14, 0, () => iced(b, 0.36, 0.11, 6, 0.75));
      });
      // Au fond, deux rayons de conserves.
      const goods = ['#ffb93a', '#4fb3bf', '#f6ead0', '#f07a3a', '#5a8fd0'];
      for (let j = 0; j < 2; j++) {
        white(b);
        b.move(0, 0.24 + j * 0.115, -0.155, () => b.box(0.52, 0.012, 0.05, { bevel: 0 }));
        for (let k = 0; k < 8; k++) b.use(goods[(k * 3 + j * 2) % 5], { glow: 1, vary: 0.03, snow: 0 }).move((k - 3.5) * 0.062, 0.252 + j * 0.115, -0.15, () => b.box(0.044, 0.045 + (k % 3) * 0.012, 0.03, { bevel: 0 }));
      }
    }),
    roof: (b: Builder): void => {
      b.move(0, 0, z0, () => {
        // Le pont soleil : la dalle blanche au bord rond, le teck, le bastingage.
        white(b);
        loft(b, sun, [[-0.03, eave - 0.012], [0, eave - 0.002], [0.008, eave + 0.014], [0.008, eave + 0.03], [0, eave + 0.044]]);
        b.use('#fbf4e4', { vary: 0, snow: 0 }).face([...sun].reverse().map(([x, z]): Vec3 => [x * 0.96, eave - 0.012, z * 0.93]));
        b.use('#d9b98a', { vary: 0.02, snow: 0.9 }).face(sun.map(([x, z]): Vec3 => [x * 0.95, eave + 0.046, z * 0.93]));
        railing(b, skirt(sun, 0, 1), 0, 1, 18, eave + 0.042, 0.095, { paint: () => void b.use('#ffffff', { vary: 0, snow: 0.3 }), rails: 2, r: 0.006, inset: -0.006, fine: 1 });
        b.move(0.3, eave + 0.09, 0.247, () => lifebuoy(b, 0.045));
        b.move(-0.3, eave + 0.09, 0.247, () => lifebuoy(b, 0.045));
        // La passerelle, son bandeau de vitres, sa casquette ; la cheminée derrière.
        b.move(0.0, eave + 0.04, -0.02, () => {
          white(b);
          loft(b, cabin, [[0, 0], [0, 0.07]], false);
          const glass = skirt(cabin, 0.07, 0.15);
          for (let k = 0; k < 16; k++) { const lit = k === 0 || k === 6 || k === 11; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.03, snow: 0 }).face([glass(k / 16, 0), glass((k + 1) / 16, 0), glass((k + 1) / 16, 1), glass(k / 16, 1)]); if (k % 2) { b.use('#ffffff', { vary: 0, snow: 0.2 }).tube([glass(k / 16, 0), glass(k / 16, 1)], 0.006, 3); } }
          white(b);
          loft(b, cabin, [[0.005, 0.148], [0.034, 0.155], [0.034, 0.176], [0, 0.186]]);
        });
        b.move(-0.24, eave + 0.03, -0.06, () => funnel(b, 0.072, 0.44, -0.14));
        // Le mât, ses haubans, son pavois.
        b.use('#ffffff', { vary: 0, snow: 0.3 }).tube([[0.02, eave + 0.2, -0.02], [0.02, 1.12, -0.05]], [0.013, 0.007], 6).tube([[-0.07, 0.99, -0.045], [0.11, 0.99, -0.045]], 0.006, 4);
        b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0.02, 1.135, -0.05, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
      });
      // L'auvent rayé, entre les deux colonnes.
      awning(b, 0.44, [0.478, -0.175], [0.418, -0.02], 6, 1, 0.012);
      // Deux grands parasols rayés, leurs comptoirs d'émail.
      stalls(b, (s) => {
        b.move(0, 0, -0.13, () => b.pitch(0.13, () => parasol(b, 0.29, 0.6, (k) => (k % 2 ? cream(b, 0.004) : team(b, 0.004)), 12)));
        const top = oblong(0.44, 0.21, 0.1, 4);
        b.use(s < 0 ? SEA : MUSTARD, { vary: 0.01, snow: 0.2 });
        loft(b, top, [[-0.02, -0.12], [-0.012, 0.06]], false);
        white(b);
        loft(b, top, [[-0.012, 0.06], [-0.004, 0.15]], false);
        chrome(b);
        loft(b, top, [[-0.004, 0.148], [0.006, 0.154], [0.006, 0.174], [-0.004, 0.18]], false);
        white(b);
        loft(b, top, [[-0.004, 0.18], [-0.008, 0.182]]);
        b.move(0, 0.095, 0.1, () => lifebuoy(b, 0.034));
      });
    },
    trade: (b: Builder): void => {
      plain.trade(b);
      // La barque-étal : de la glace, la pêche du matin.
      b.move(-0.63, 0.03, 0.34, () => b.turn(0.95, () => b.size(0.82, 1, 0.82, () => {
        const h = hull({ long: 0.38, beam: 0.17, deep: 0.1, sheer: 0.03, at: [0, 0.1, 0], yaw: -Math.PI / 2, afloat: true });
        for (const s of [1, -1]) { const side = flank(h, s, true); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { if (j < 1) b.use(NAVY, { vary: 0, snow: 0.3 }); else white(b); patch(b, [side(i / 6, j / 3), side((i + 1) / 6, j / 3), side((i + 1) / 6, (j + 1) / 3), side(i / 6, (j + 1) / 3)]); } b.use(TEAK, { vary: 0.02, snow: 0.4 }).tube(seq(6).map((f) => h(f, s)), 0.009, 4); }
        planked(b, h, 0.02, 0.98, 0.1, 5, () => void b.use('#dff0f3', { vary: 0.04, snow: 0.6 }));
        for (let k = 0; k < 4; k++) fish(b, (k % 2) * 0.05 - 0.025, 0.112, -0.09 + k * 0.055, 1.3 - k * 0.25, 0.95, CATCH[k]);
      })));
    },
    decor: (b: Builder): void => {
      for (const s of [-1, 1]) garland(b, [s * 0.03 + 0.02, 1.1, z0 - 0.04], [s * 0.46, 0.63, z0 + 0.16], 0.03, 6, '#ffffff');
      gull(b, [0.44, eave + 0.145, z0 + 0.1], 0.8, 0.95);
      starfish(b, 0.25, 0.03, 0.62, 0.045, '#f0b06a');
    },
  };
};

/** Une Saint-Jacques en auvent : la charnière en 0, l'éventail vers +z, `far` de long, `half` de large de chaque côté ; elle se cambre et retombe. */
const hood = (far: number, half: number, rise: number, ribs = 6): Spot => (u, v) => {
  const q = 1 - u * 2;
  const w = 0.05 + 0.95 * clamp(v, 0, 1.02);
  const a = q * 1.25;
  return [(Math.sin(a) / Math.sin(1.25)) * half * w ** 0.9, rise * Math.sin(Math.PI * 0.74 * w) + Math.cos(q * ribs * Math.PI) * 0.011 * w - 0.03 * q * q * w, far * w * (0.3 + 0.7 * Math.cos(a)) + 0.02 * w];
};
/** Un bocal, un coffret, une coupe de nacre : des ronds bon marché. */
const pot = (b: Builder, line: ReadonlyArray<Flat>, color: string, n = 9): void => { nacre(b, color); b.lathe(line, n); };

/** Étoiles : la halle est une Saint-Jacques géante, ouverte ; on y paie en perles. */
const market6 = (() => {
  const [hinge, crest] = [-0.655, 0.8];
  const gold = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
  const tones = [mix(CORAL, BLUSHED, 0.25), '#fdf5ef'];
  const big = valve(0.415, 0.11, 12 / 2.7 * Math.PI / 1.0, 0.014, true);
  return {
    base: (b: Builder): void => {
      beach(b, quay, { tufts: 5, bits: 8, clear: (a) => Math.cos(a) > 0.9 });
      // La valve du bas sert de ponton, sur ses coraux.
      nacre(b, '#f3dcd0');
      b.move(0, 0, -0.3, () => b.lathe([[0.3, -0.3], [0.32, 0.0], [0.37, 0.045]], 18));
      for (const a of [1.45, 2.35, 3.95, 4.85]) coral(b, add(ring(a, 0.37, -0.06), [0, 0, -0.32]), [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4], 0.07, 0.027, 1, a > 3 ? '#e8b4c8' : CORAL);
      b.move(0, 0, -0.3, () => fan(b, 0.385, 0.066, 11, 0.92, ['#fdf5ef', mix(BLUSHED, CORAL, 0.2)]));
      // La piste des porteurs, au ras du sable : une coquille d'émail, son anneau de lumière.
      b.move(0, 0, 0.4, () => {
        nacre(b);
        b.lathe([[0.246, 0.01], [0.242, 0.04], [0.23, 0.044]], 24);
        for (let k = 0; k < 24; k++) { if (k % 2) nacre(b); else team(b, 0); const [p, q] = [(k / 24) * TAU, ((k + 1) / 24) * TAU]; b.face([ring(p, 0.23, 0.044), ring(q, 0.23, 0.044), ring(q, 0.175, 0.045), ring(p, 0.175, 0.045)]); }
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.175, 0.045], [0.16, 0.045]], 24);
        for (let k = 0; k < 12; k++) { nacre(b, k % 2 ? '#f7dccf' : NACRE); const [p, q] = [(k / 12) * TAU, ((k + 1) / 12) * TAU]; b.face([[0, 0.046, 0], ring(p, 0.16, 0.045), ring(q, 0.16, 0.045)]); }
      });
    },
    walls: (b: Builder): void => {
      // La valve du haut, dressée : le dehors rayé de corail, le dedans de nacre, la lèvre à la couleur du joueur.
      const rib = (i: number): number => Math.floor((i + 1) / 2) % 2;
      b.move(0, 0.075, hinge, () => b.pitch(-1.42, () => shell(b, (u, v) => big(u, lerp(0.07, 1, v)), 44, 6, 0.018,
        (i, j) => (j > 4 && rib(i) ? team(b, 0) : nacre(b, mix(tones[rib(i)], NACRE, j * 0.08))),
        (i, j) => (j > 4 && rib(i) ? team(b, 0) : nacre(b, j > 4 ? '#fdf5ef' : mix(mix(LILAC, NACRE, j * 0.24), tones[0], rib(i) ? 0.62 : 0.05))),
        () => gold(b))));
      nacre(b, tones[0]);
      b.move(0, 0.03, hinge - 0.005, () => b.box(0.36, 0.1, 0.075, { bevel: 0.016 }));
      // Le comptoir des changeurs, un galet de nacre et son filet de lumière.
      b.move(0, 0.066, -0.23, () => {
        const plan = oblong(0.42, 0.14, 0.067, 3);
        nacre(b, '#f3cdbf');
        loft(b, plan, [[-0.055, -0.02], [-0.008, 0.095]], false);
        b.use('#ffdca0', { glow: 2, vary: 0, snow: 0 });
        loft(b, plan, [[-0.006, 0.094], [-0.004, 0.11]], false);
        nacre(b);
        loft(b, plan, [[0.004, 0.11], [0.004, 0.13]]);
      });
      // Deux lampes de corail, une perle au bout.
      for (const s of [-1, 1]) {
        b.use(s < 0 ? CORAL : '#e8b4c8', { vary: 0.03, snow: 0.4 });
        branch(b, [[s * 0.29, 0.03, -0.38], [s * 0.33, 0.2, -0.38], [s * 0.3, 0.36, -0.36]], [0.03, 0.02, 0.013], 6);
        b.tube([[s * 0.32, 0.17, -0.38], [s * 0.38, 0.27, -0.37]], [0.017, 0.008], 5);
        pearl(b, s * 0.295, 0.39, -0.355, 0.034);
      }
    },
    roof: (b: Builder): void => stalls(b, (s) => {
      // Un étal : une Saint-Jacques en auvent sur sa tige de corail, un comptoir de galet.
      const c = s < 0 ? mix(CORAL, BLUSHED, 0.25) : mix('#d9a8cf', BLUSHED, 0.2);
      b.move(0, 0.5, -0.2, () => {
        shell(b, hood(0.4, 0.275, 0.085), 24, 5, 0.013, (i, j) => (j === 3 ? team(b, 0) : nacre(b, Math.floor((i + 1) / 2) % 2 ? '#fdf5ef' : c)), (_, j) => nacre(b, j > 2 ? '#fbeee6' : LILAC), () => gold(b));
        nacre(b, c);
        b.move(0, -0.012, -0.008, () => b.box(0.19, 0.04, 0.05, { bevel: 0.01 }));
      });
      b.use(s < 0 ? CORAL : '#d9a8cf', { vary: 0.03, snow: 0.4 });
      branch(b, [[0, -0.1, -0.17], [0.02, 0.2, -0.2], [0, 0.5, -0.2]], [0.032, 0.022, 0.018], 6);
      for (const q of [-1, 1]) branch(b, [[0.01, 0.3, -0.2], [q * 0.08, 0.44, -0.14], [q * 0.12, 0.555, -0.07]], [0.016, 0.012, 0.007], 5);
      const plan = oblong(0.42, 0.19, 0.092, 3);
      nacre(b, '#f7dccf');
      loft(b, plan, [[-0.07, -0.12], [-0.055, 0.04], [-0.01, 0.145]], false);
      b.use('#ffdca0', { glow: 2, vary: 0, snow: 0 });
      loft(b, plan, [[-0.008, 0.144], [-0.005, 0.16]], false);
      nacre(b);
      loft(b, plan, [[0.005, 0.16], [0.002, 0.182]]);
    }),
    trade: (b: Builder): void => {
      // Au milieu, le fléau d'or sur son corail ; la monnaie du large, une perle dans son anneau.
      b.move(0, 0, -0.42, () => {
        b.use(CORAL, { vary: 0.03, snow: 0.4 });
        branch(b, [[0, 0.05, 0], [0.012, 0.4, 0.0], [-0.006, 0.7, 0], [0, crest + 0.13, 0]], [0.042, 0.03, 0.024, 0.022], 7);
        for (const s of [-1, 1]) branch(b, [[0, 0.5, 0], [s * 0.05, 0.6, 0.02], [s * 0.06, 0.68, 0.03]], [0.018, 0.013, 0.008], 5);
        b.move(0, crest + 0.125, 0, () => scales(b, 0.28, {
          lean: 0.026, t: 0.02, drop: 0.165, dish: 0.09, beam: () => gold(b), line: () => b.use('#c79a5a', { vary: 0, snow: 0 }), plate: () => gold(b),
          load: (s) => { if (s < 0) for (const [x, z, r] of [[-0.03, 0.01, 0.03], [0.03, 0.016, 0.026], [0.0, -0.034, 0.026]]) b.use('#fff0d8', { glow: 2, vary: 0, snow: 0 }).move(x, 0.018, z, () => b.ball(r, r, r, { detail: 0 })); else for (let k = 0; k < 3; k++) fish(b, (k - 1) * 0.032, 0.014, 0, 0.25 * k, 0.85, CATCH[k]); },
        }));
        const [r, y] = [0.145, crest + 0.125 + 0.175];
        gold(b);
        limb(b, seq(18).map((f): Vec3 => [Math.sin(f * TAU) * r, y + Math.cos(f * TAU) * r, 0]), 0.0155, 5, [0, 0, 1]);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        for (const a of [0, 0.25, 0.75]) b.move(Math.sin(a * TAU) * r, y + Math.cos(a * TAU) * r, 0, () => b.ball(0.031, 0.031, 0.031, { detail: 1 }));
        pearl(b, 0, y, 0, 0.082);
        nacre(b, BLUSHED);
        b.move(0, y - 0.085, 0, () => b.lathe([[0.02, -0.05], [0.075, 0.0], [0.092, 0.036], [0.08, 0.034], [0, 0.0]], 11));
      });
      // Les coupes de perles du comptoir, triées par couleur.
      for (let k = 0; k < 3; k++) b.move((k - 1) * 0.125, 0.197, -0.23, () => { pot(b, [[0.02, 0], [0.042, 0.018], [0.048, 0.036], [0.04, 0.036], [0, 0.016]], PEARLY[k + 1]); for (let j = 0; j < 4; j++) b.use(['#fff0d8', '#9fe6f2', '#f7a8c4'][k], { glow: 2, vary: 0.03, snow: 0 }).move(Math.sin(j * 1.57) * 0.02, 0.036, Math.cos(j * 1.57) * 0.02, () => b.ball(0.017, 0.017, 0.017, { detail: 0 })); });
      stalls(b, (s) => {
        if (s < 0) {
          // La pêche du lagon, sur un lit d'algues ; une coupe de coquilles.
          b.use('#6fb98f', { vary: 0.05, snow: 0.2 }).move(-0.075, 0.183, 0.02, () => b.slab(oblong(0.22, 0.13, 0.05, 2), 0.006));
          for (let k = 0; k < 4; k++) fish(b, -0.14 + k * 0.046, 0.2, 0.03, 0.2, 1, ['#6fc6d0', '#f2a893', '#8fb8e8', '#f6cf7a'][k]);
          b.move(0.115, 0.182, 0.02, () => { pot(b, [[0.03, 0], [0.06, 0.03], [0.066, 0.055], [0.056, 0.055], [0, 0.03]], '#bfe3d6'); for (let k = 0; k < 3; k++) scallop(b, Math.sin(k * 2.1) * 0.024, 0.055, Math.cos(k * 2.1) * 0.024, 0.032, k * 2.1, PEARLY[k], 3); });
          return;
        }
        // Les étoffes d'algue, un bocal de lumière, une perle de prix.
        ['#5fc4ba', '#f29a80', '#b092dc'].forEach((c, k) => bolt(b, -0.155 + k * 0.064, 0.182, 0.02, 0.15, 0.03, c, '#fff4df'));
        b.use(AQUA, { glow: 2, vary: 0, snow: 0 }).move(0.045, 0.182, 0.02, () => b.lathe([[0.022, 0], [0.034, 0.03], [0.018, 0.07], [0.024, 0.086], [0, 0.084]], 8));
        b.move(0.13, 0.19, 0.02, () => { pot(b, [[0.02, 0], [0.044, 0.012], [0.05, 0.03], [0, 0.012]], BLUSHED, 10); pearl(b, 0, 0.034, 0, 0.026); });
      });
      // Devant : des coffrets de nacre, un bénitier et sa perle.
      for (const [x, y, z, s] of [[0.56, 0.03, 0.37, 1.05], [0.44, 0.03, 0.52, 0.95], [0.555, 0.15, 0.37, 0.8]]) b.move(x, y, z, () => b.size(s, s, s, () => {
        pot(b, [[0.06, -0.02], [0.078, 0.02], [0.078, 0.076]], s > 1 ? '#9fd8cc' : s > 0.9 ? '#f2b8a4' : '#d3bfe6', 12);
        gold(b);
        b.lathe([[0.078, 0.074], [0.084, 0.08], [0.08, 0.09]], 12);
        team(b, 0);
        b.lathe([[0.079, 0.089], [0.062, 0.112], [0, 0.122]], 12);
        pearl(b, 0, 0.128, 0, 0.014, false);
      }));
      b.move(-0.53, 0.07, 0.4, () => b.turn(0.9, () => b.move(0, 0, -0.09, () => { clam(b, { r: 0.095, deep: 0.04, open: 1.35, nu: 12, nv: 3 }); pearl(b, 0, 0.0, 0.1, 0.042); })));
    },
    decor: (b: Builder): void => {
      // Des perles en guirlande, de la valve aux étals.
      for (const s of [-1, 1]) {
        const at = (f: number): Vec3 => { const p = along([s * 0.36, 0.62, -0.55], [s * 0.6, 0.56, -0.02], f); return [p[0], p[1] - 0.06 * Math.sin(f * Math.PI), p[2]]; };
        gold(b);
        b.tube(seq(5).map(at), 0.004, 3);
        for (let k = 0; k < 4; k++) { const p = at((k + 0.5) / 4); b.use(k % 2 ? '#fff0d8' : AQUA, { glow: 2, vary: 0, snow: 0 }).move(p[0], p[1] - 0.018, p[2], () => b.ball(0.017, 0.017, 0.017, { detail: 0 })); }
      }
      coral(b, [-0.36, 0.0, 0.58], [0.1, 1, 0.1], 0.07, 0.022, 1, '#e8b4c8');
      for (const [x, z, h] of [[-0.5, -0.46, 0.36], [0.5, -0.46, 0.32], [-0.58, -0.34, 0.24]]) kelp(b, [x, 0, z], [x * 1.06, h, z], 0.032, '#5fa88a', 0.025, 5, x * 3);
      starfish(b, 0.33, 0.03, 0.62, 0.04, '#f0b06a');
    },
  };
})();

// ---------------------------------------------------- la maison du savoir

/** Le pied de la maison du savoir : le même sur tous les terrains. */
const school = (a: number): number => 0.72 + 0.016 * Math.sin(a * 3 + 0.9);
/** Un mur ou une pente en croissant, ouvert devant : `line` donne le rayon et la hauteur, `swell` relève le fond, `inward` regarde la cour. En tours. */
const dune = (line: (v: number) => Flat, u0: number, u1: number, swell = 0, inward = false): Spot => (u, v) => {
  const a = (inward ? lerp(u1, u0, u) : lerp(u0, u1, u)) * TAU;
  const [r, y] = line(clamp(v, 0, 1.04));
  return ring(a, r, y * (1 - swell * Math.cos(a)));
};
/** Se placer au bout d'un croissant, face au dehors : `s` vaut -1 au bout de droite, 1 à celui de gauche. */
const endwise = (b: Builder, u: number, s: number, r: number, draw: () => void): void => {
  const [p, a] = [ring(u * TAU, r), u * TAU];
  b.move(p[0], 0, p[2], () => b.turn(Math.atan2(s * Math.cos(a), -s * Math.sin(a)), draw));
};
/** Le pignon d'un bout : une ligne de rayons et de hauteurs, à fleur. */
const butt = (s: number, line: readonly Flat[], r: number): Flat[] => { const pts = line.map(([q, y]): Flat => [-s * (q - r), y]); return s > 0 ? pts.reverse() : pts; };
/** La table d'orientation, au cœur du cercle : la rose des vents, et l'aiguille. */
function compass(b: Builder, r: number, h: number, o: { n?: number; foot?: number; side: () => void; top: () => void; ink: () => void; pale: () => void; needle?: () => void }): void {
  const { n = 16, foot = -0.2, side, top, ink, pale, needle } = o;
  side();
  b.lathe([[r * 1.04, foot], [r * 1.04, h * 0.3], [r, h - 0.014], [r * 0.94, h]], n);
  top();
  b.lathe([[r * 0.95, h], [0, h + 0.002]], n);
  const y = h + 0.005;
  ink();
  b.lathe([[r * 0.86, y], [r * 0.77, y]], 20);
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    const tip = ring(a, r * (k % 2 ? 0.48 : 0.74), y + (k % 2 ? 0 : 0.001));
    ink();
    b.face([tip, ring(a + 0.39, r * 0.2, y), [0, y + 0.001, 0]]);
    pale();
    b.face([ring(a - 0.39, r * 0.2, y), tip, [0, y + 0.001, 0]]);
  }
  if (needle) { needle(); b.tube([[0, h - 0.01, 0], [0, h + r * 0.62, -r * 0.12]], [r * 0.055, r * 0.012], 5); }
}
/** Une carte roulée, de `from` vers `to`, son ruban. */
const chart = (b: Builder, from: Vec3, to: Vec3, l: number, r: number, ribbon: boolean): void => upright(b, from, to, () => {
  b.use('#f6ead0', { vary: 0.04, snow: 0.3 }).lathe([[0, 0], [r, 0], [r, l], [0, l]], 7);
  if (ribbon) team(b, 0); else b.use('#5d8fb0', { vary: 0.02, snow: 0.2 });
  b.lathe([[r * 1.1, l * 0.4], [r * 1.1, l * 0.55]], 7);
});
/** Un livre fermé, à plat. */
function book(b: Builder, x: number, y: number, z: number, yaw: number, w: number, color: string): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use('#f6e7c6', { vary: 0.03, snow: 0.2 }).move(0.004, 0.006, 0, () => b.box(w * 0.95, 0.036, w * 0.68, { bevel: 0 }));
    b.use(color, { vary: 0.03, snow: 0.5 });
    for (const q of [0, 0.04]) b.move(0, q, 0, () => b.box(w, 0.009, w * 0.74, { bevel: 0 }));
    b.move(-w * 0.49, 0.004, 0, () => b.box(0.01, 0.04, w * 0.74, { bevel: 0 }));
  }));
}

/** Bronze : l'école des pilotes ; une coque courbée en fer à cheval, une voile tendue dessus, les cartes au sec dessous. */
const lore2 = (plain: Craft) => {
  const [u0, u1, up] = [0.15, 0.85, 0.1];
  const hullside = dune((v) => [0.605 + 0.085 * v ** 0.8, 0.06 + 0.43 * v], u0, u1, up);
  const outer = dune((v) => [lerp(0.7, 0.535, v), lerp(0.555, 0.735, v) + 0.02 * Math.sin(Math.PI * v)], u0 - 0.004, u1 + 0.004, up);
  const inner = dune((v) => [lerp(0.355, 0.535, v), lerp(0.505, 0.735, v) + 0.02 * Math.sin(Math.PI * v)], u0 - 0.004, u1 + 0.004, up, true);
  const sag = (s: Spot, bays: number): Spot => (u, v) => { const p = s(u, v); return [p[0], p[1] - 0.026 * Math.abs(Math.sin(u * bays * Math.PI)) * (1 - v), p[2]]; };
  const rise = (u: number): number => 1 - up * Math.cos(u * TAU);
  const [bays, wide] = [8, 24];
  return {
    base: (b: Builder): void => {
      beach(b, school, { tufts: 6, bits: 7, clear: (a) => Math.cos(a) < 0.55 });
      b.use('#cbc2b2', { vary: 0.02, snow: 0.6 });
      sector(b, 0.36, 0.665, u0 * TAU, u1 * TAU, 0.066, 22);
      for (let k = 0; k < 13; k++) pebble(b, ...ring(lerp(u0 + 0.02, u1 - 0.02, k / 12) * TAU, 0.672, 0.03), 0.045);
      compass(b, 0.165, 0.11, { side: () => b.use('#cbc2b2', { vary: 0.04, snow: 0.6 }), top: () => b.use('#f1ead9', { vary: 0.01, snow: 0.7 }), ink: () => b.use('#2f6f8c', { vary: 0.02, snow: 0.1 }), pale: () => b.use('#c9793a', { glow: 1, vary: 0.02, snow: 0.1 }), needle: () => b.use('#e0a24c', { glow: 1, snow: 0.1 }) });
    },
    walls: (b: Builder): void => {
      // Le bordé, courbé d'un seul tenant ; la préceinte claire, le bord de bronze vert, les boucliers.
      clinker(b, hullside, { rows: 5, cols: 24, under: null, paint: (k) => void (k === 4 ? b.use(PATINA, { vary: 0.03, snow: 0.5 }) : k === 3 ? b.use(CREAM, { vary: 0.03, snow: 0.5 }) : b.use(salted((k % 2 ? 0.05 : 0.5) + b.random() * 0.45), { vary: 0.012, snow: 0.6 })) });
      lining(b, hullside, 24, 0, 2, '#efe4cd');
      limb(b.use(salted(0.1), { vary: 0.03, snow: 0.6 }), seq(20).map((u) => add(hullside(u, 1), [0, 0.008, 0])), 0.021, 5, [0, 1, 0]);
      for (const u of [0.05, 0.17, 0.83, 0.95]) onto(b, hullside, u, 0.76, () => roundShield(b, 0.066), 0.016);
      // Les deux bouts : un pignon de chaux, sa porte, un disque de bronze ; un cygne garde le faîte.
      for (const s of [-1, 1]) {
        const u = s < 0 ? u0 : u1;
        const k = rise(u);
        endwise(b, u, s, 0.5, () => {
          b.use(LIME, { vary: 0.012, snow: 0.2 });
          plate(b, butt(s, [[0.372, 0.06], [0.602, 0.06], [0.688, 0.54 * k], [0.535, 0.745 * k], [0.365, 0.495 * k]], 0.5), 0.014);
          b.use(PATINA, { vary: 0.02, snow: 0.2 }).move(0, 0.066, 0.012, () => plate(b, arch(0.17, 0.285), 0.014));
          b.use(DARK, { vary: 0, snow: 0 }).face(arch(0.13, 0.262).map(([x, y]): Vec3 => [x, y + 0.066, 0.029]));
          b.move(-s * 0.035, 0.44, 0.014, () => b.pitch(Math.PI / 2, () => { b.use('#e0a24c', { glow: 1, snow: 0.1 }).lathe([[0.054, 0], [0.047, 0.016], [0.029, 0.02]], 12); team(b, 0); b.lathe([[0.031, 0.02], [0, 0.032]], 9); }));
          for (const q of [[0.7, 0.55], [0.365, 0.5]]) limb(b.use(PATINA, { vary: 0.03, snow: 0.4 }), [[-s * (q[0] - 0.5), q[1] * k, 0.012], [-s * (0.62 - 0.5) * (q[0] > 0.5 ? 1 : -0.35), (q[0] > 0.5 ? 0.665 : 0.625) * k, 0.012], [-s * 0.035, 0.75 * k, 0.012]], 0.019, 5, [0, 0, 1]);
          b.move(-s * 0.035, 0.715 * k, 0, () => b.turn(Math.PI / 2, () => swan(b, [0.0, 0.0, 0], 0.62, [0.14, -0.02, 0])));
        });
      }
      // Les mâts qui portent la voile côté cour, leur anneau ; la sablière.
      for (let k = 0; k <= bays; k++) {
        const u = lerp(u0 + 0.02, u1 - 0.02, k / bays);
        const h = 0.485 * rise(u);
        about(b, u * TAU, 0.405, () => { b.use(salted(0.35 + (k % 2) * 0.4), { vary: 0.03, snow: 0.2 }).lathe([[0.03, 0.06], [0.026, 0.09], [0.021, h]], 6); if (k % 2) team(b, 0); else b.use(PATINA, { vary: 0.02, snow: 0.2 }); b.lathe([[0.029, h * 0.72], [0.029, h * 0.86]], 6); });
      }
      limb(b.use(salted(0.1), { vary: 0.03, snow: 0.2 }), seq(18).map((f) => { const u = lerp(u0 + 0.01, u1 - 0.01, f); return ring(u * TAU, 0.405, 0.488 * rise(u)); }), 0.016, 4, [0, 1, 0]);
      // Au fond, les cartes roulées dans leurs casiers.
      for (const y of [0.13, 0.245]) { b.use(salted(0.2), { vary: 0.03, snow: 0 }); curtain(b, 0.59, 0.09, y - 0.014, y, 0.3, 0.7, 10); }
      for (const u of [0.305, 0.435, 0.565, 0.695]) about(b, u * TAU, 0.545, () => { b.use(salted(0.1), { vary: 0.03, snow: 0 }); b.move(0, 0.05, 0, () => b.box(0.018, 0.19, 0.075, { bevel: 0 })); });
      for (let k = 0; k < 13; k++) { const [a, y] = [lerp(0.31, 0.69, k / 12) * TAU, k % 2 ? 0.13 : 0.245]; const [p, q] = [ring(a, 0.585, y + 0.03), ring(a, 0.45, y + 0.034)]; chart(b, p, q, 0.115, 0.029, k % 3 === 0); }
    },
    roof: (b: Builder): void => {
      const hue = (i: number): void => { const k = (i >> 1) % 4; if (k === 1 || k === 3) team(b, 0.003); else b.use(k ? '#f0dfb8' : CREAM, { vary: 0.02, snow: 0.9, sway: 0.003 }); };
      for (const [s, n] of [[sag(outer, bays), wide], [sag(inner, bays), wide]] as const) { cloth(b, s, n, 3, hue); teeth(b, s, n, 0.05, (i) => hue(i + 2)); }
      // Le faîtage : une vergue courbe, ses garcettes.
      limb(b.use(salted(0.5), { vary: 0.03, snow: 0.8 }), seq(20).map((u) => add(outer(u, 1), [0, 0.014, 0])), 0.019, 5, [0, 1, 0]);
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // La carte des houles : des baguettes nouées pour les vagues, des coquillages pour les îles.
      b.move(-0.42, 0, 0.44, () => b.turn(0.45, () => {
        for (const s of [-1, 1]) spar(b, [s * 0.14, -0.2, 0.02], [s * 0.13, 0.4, -0.03], 0.013, 0.3, 5);
        b.move(0, 0.07, 0, () => b.pitch(-0.1, () => {
          b.use('#8a6236', { vary: 0.06, snow: 0.3 });
          for (const y of [0, 0.1, 0.2, 0.3]) b.tube([[-0.16, y, 0.012], [0, y + 0.012, 0.018], [0.16, y, 0.012]], 0.0075, 4);
          for (const s of [-1, 1]) for (const d of [-1, 1]) b.tube([[s * 0.13, 0.15 + d * 0.15, 0.022], [s * 0.012, 0.15 + d * 0.012, 0.028]], 0.0065, 3);
          for (const [x, y, c] of [[-0.07, 0.06, CREAM], [0.08, 0.22, CREAM], [0, 0.15, '#f0a03c'], [0.1, 0.07, '#e79f86'], [-0.1, 0.25, CREAM]] as const) b.use(c, { vary: 0.02 }).move(x, y, 0.036, () => b.ball(0.021, 0.018, 0.013, { detail: 0 }));
        }));
      }));
      // Les rouleaux du jour, dans leur panier ; une amphore d'huile pour la lampe.
      b.move(0.44, 0.02, 0.44, () => {
        b.use('#b98b55', { vary: 0.05, snow: 0.3 }).lathe([[0.066, 0], [0.09, 0.05], [0.082, 0.1], [0.07, 0.1], [0, 0.06]], 9);
        for (let k = 0; k < 5; k++) { const p = ring(k * 1.26, 0.03, 0.06); chart(b, p, [p[0] * 2.6, 0.24, p[2] * 2.6], 0.17 + (k % 2) * 0.03, 0.022, k % 2 === 0); }
      });
      amphora(b, 0.32, 0.02, 0.56, 0.8, '#d9804a');
      coil(b, -0.24, 0.03, 0.62, 0.05, 2);
      gull(b, add(outer(0.72, 1), [0, 0.03, 0]), -2.2, 0.95);
    },
  };
};

/** Moyen Âge : l'école de navigation ; une nef couverte d'une coque renversée, deux galeries de bardeaux autour de la rose des vents. */
const lore3 = (plain: Craft) => {
  const [z0, w, d, eave, peak] = [-0.3, 0.42, 0.56, 0.56, 1.03];
  const beam = salted(0.02);
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.28 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  const glass = ['#4f9fd0', '#f0b04c'] as const;
  const wings = [{ s: 1, u0: 0.155, u1: 0.385 }, { s: -1, u0: 0.615, u1: 0.845 }];
  return {
    base: (b: Builder): void => {
      beach(b, school, { tufts: 6, bits: 8, clear: (a) => Math.cos(a) > 0.95 });
      for (const { u0, u1 } of wings) {
        b.use(salted(0.45), { vary: 0.03, snow: 0.6 });
        for (let k = 0; k < 12; k++) { b.use(salted(0.2 + (k % 3) * 0.25), { vary: 0.03, snow: 0.6 }); sector(b, 0.43, 0.67, lerp(u0, u1, k / 12) * TAU + 0.006, lerp(u0, u1, (k + 1) / 12) * TAU - 0.006, 0.05, 1, 0.02); }
        piles(b, [0, 0.33, 0.67, 1].map((f): Flat => { const p = ring(lerp(u0 + 0.01, u1 - 0.01, f) * TAU, 0.655); return [p[0], p[2]]; }), 0.075, 0.022);
      }
      b.move(0, 0, 0.38, () => compass(b, 0.145, 0.12, { side: () => b.use('#c9bfac', { vary: 0.03, snow: 0.6 }), top: () => b.use('#f6eedb', { vary: 0.01, snow: 0.7 }), ink: () => b.use('#2f6f9a', { vary: 0.02, snow: 0.1 }), pale: () => b.use('#d9973a', { vary: 0.02, snow: 0.1 }), needle: () => b.use('#d9a441', { glow: 1, vary: 0, snow: 0.2 }) }));
      // Une pierre plate sous chaque tabouret.
      for (const [x, z] of [[0.24, 0.38], [0.17, 0.21], [0.17, 0.56]]) for (const q of [-1, 1]) b.use('#c9bfac', { vary: 0.04, snow: 0.6 }).move(q * x, 0.01, z, () => b.turn(q * x * 3, () => b.box(0.105, 0.064, 0.105, { bevel: 0, taper: 0.92 })));
      for (let k = 0; k < 4; k++) b.use(salted(0.3 + (k % 2) * 0.35), { vary: 0.03, snow: 0.7 }).move((k % 2) * 0.01, 0.024, 0.09 + k * 0.036, () => b.box(0.26, 0.014, 0.03, { bevel: 0 }));
    },
    walls: (b: Builder): void => {
      b.move(0, 0, z0, () => {
        // Un soubassement de chaux et de galets, puis le bardage.
        b.use(LIME, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.04), [[0.035, -0.3], [0.035, 0.06], [0.012, 0.16], [0, 0.17]]);
        b.use(WASHED, { vary: 0.01, snow: 0.2 });
        loft(b, oblong(w, d, 0.006), [[0, 0.16], [0, eave + 0.02]], false);
        walls(b, w, d, (len, side) => {
          for (let k = 0; k < 6; k++) { const x = ((k + 0.5) / 6 - 0.5) * (len - 0.03); if (side || Math.abs(x) > 0.15) b.use(PEBBLES[(k * 5 + side) % 6], { vary: 0.05, snow: 0.4 }).move(x, 0.07 + (k % 2) * 0.05, 0.024, () => b.ball(0.034, 0.026, 0.016, { detail: 0 })); }
          siding(b, () => len / 2, 0.17, eave, 6, board(b));
          b.use(FOAM, { vary: 0.03, snow: 0.3 });
          for (const s of [-1, 1]) b.move(s * (len / 2 - 0.012), 0.16, 0.004, () => b.box(0.03, eave - 0.15, 0.03, { bevel: 0 }));
          if (side % 2) { for (const x of [-0.16, 0.0, 0.16]) b.move(x, 0.24, 0.012, () => sash(b, 0.085, 0.22, { frame: FOAM, round: true, lit: x === 0, bars: [1, 2], pane: x ? glass[0] : LAMP })); return; }
          cheek(b, w, eave, peak - 0.03, 6, board(b));
          if (side) return b.move(0, 0.3, 0.012, () => sash(b, 0.12, 0.3, { frame: FOAM, round: true, bars: [1, 3], pane: glass[0] }));
          // La rosace : une rose des vents de verre, dans un cercle de bois.
          b.move(0, 0.65, 0.012, () => {
            b.pitch(Math.PI / 2, () => { b.use(beam, { vary: 0.03, snow: 0.3 }).lathe([[0.138, -0.01], [0.138, 0.022], [0.112, 0.026]], 16); b.use(DARK, { vary: 0, snow: 0 }).lathe([[0.113, 0.02], [0, 0.021]], 16); });
            const at = (a: number, r: number): Vec3 => [Math.sin(a) * r, Math.cos(a) * r, 0.025];
            for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8; b.use(glass[k % 2], { glow: k % 2 ? 2 : 1, vary: 0.02, snow: 0 }).face([at(a + 0.34, 0.05), at(a + 0.31, 0.09), at(a, 0.107), at(a - 0.31, 0.09), at(a - 0.34, 0.05)]); }
            team(b, 0);
            b.face(seq(9).slice(0, 9).map((f) => { const p = at(-f * TAU, 0.036); return [p[0], p[1], 0.028]; }));
          });
          b.move(0, 0.05, 0.02, () => roundDoor(b, 0.13, { frame: FOAM, sill: '#d6ccb8', metal: '#4a4542', step: 0.1 }));
        });
      });
      for (const { s, u0, u1 } of wings) {
        // La galerie : le bordé à clins dehors, des poteaux sur la cour, un rayon de livres.
        const skin = dune((v) => [0.64, 0.045 + 0.26 * v], u0, u1);
        clinker(b, skin, { rows: 4, cols: 9, under: null, paint: (k) => (k === 3 ? void b.use(FOAM, { vary: 0.03, snow: 0.2 }) : board(b)(k)) });
        lining(b, skin, 9, 0, 1, '#efe4cd');
        for (let k = 0; k <= 5; k++) about(b, lerp(u0 + 0.008, u1 - 0.008, k / 5) * TAU, 0.462, () => { b.use(beam, { vary: 0.05, snow: 0.2 }).box(0.03, 0.31, 0.03, { bevel: 0 }); if (k && k < 5) for (const q of [-1, 1]) limb(b, [[0, 0.21, 0], [q * 0.03, 0.265, 0], [q * 0.075, 0.29, 0]], 0.01, 4, [0, 0, 1]); });
        limb(b.use(beam, { vary: 0.03, snow: 0.2 }), seq(8).map((f) => ring(lerp(u0, u1, f) * TAU, 0.462, 0.3)), 0.018, 4, [0, 1, 0]);
        about(b, s * 0.27 * TAU, 0.6, () => {
          b.use(salted(0.2), { vary: 0.03, snow: 0 }).move(0, 0.14, 0, () => b.box(0.3, 0.016, 0.06, { bevel: 0 }));
          for (let k = 0; k < 6; k++) b.use(['#4f9fd0', '#c25a40', '#e0b45c', '#5fa08a'][k % 4], { vary: 0.06, snow: 0 }).move((k - 2.5) * 0.045, 0.156, 0, () => b.box(0.036, 0.09 - (k % 3) * 0.013, 0.044, { bevel: 0 }));
        });
      }
    },
    roof: (b: Builder): void => {
      b.move(0, 0, z0, () => b.turn(Math.PI / 2, () => {
        const roof = carene(d + 0.1, w + 0.1, eave - 0.03, peak, 0.04, 0.045);
        for (const s of roof) {
          tiles(b, s, { rows: 7, wide: 0.095, under: '#8f8371', paint: glazed(b, SHAKES, 3) });
          // La panne sort du pignon et porte la rive.
          limb(b.use(beam, { vary: 0.03, snow: 0.2 }), [over(s, 0.01, 0.5, -0.022), over(s, 0.99, 0.5, -0.022)], 0.028, 3, [0, 1, 0]);
          for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.018, 4, [1, 0, 0]);
        }
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.2, -1.05, -0.6, 0, 0.6, 1.05, 1.2].map((q): Vec3 => [q * 0.33, peak + 0.012 + 0.045 * q * q + (Math.abs(q) > 1.1 ? 0.06 : 0), 0]), [0.012, 0.022, 0.026, 0.026, 0.026, 0.022, 0.012], 6, [0, 0, 1]);
      }));
      for (const { s, u0, u1 } of wings) {
        const pair = [[0.695, false], [0.41, true]].map(([r, inward]) => dune((v) => [lerp(r as number, 0.552, v), lerp(0.285, 0.47, v) + 0.03 * Math.sin(Math.PI * v)], u0 - 0.004, u1 + 0.004, 0, inward as boolean));
        for (const p of pair) tiles(b, p, { rows: 4, wide: 0.095, under: '#8f8371', paint: ringed(b, SHAKES, [1], []) });
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), seq(9).map((u) => add(pair[0](u, 1), [0, 0.01, 0])), 0.021, 5, [0, 1, 0]);
        for (const [u, e] of [[u0, -1], [u1, 1]]) endwise(b, u, e, 0.55, () => {
          board(b)(0);
          plate(b, butt(e, [[0.45, 0.045], [0.648, 0.045], [0.672, 0.3], [0.552, 0.478], [0.43, 0.3]], 0.55), 0.012);
          if (e === (s > 0 ? 1 : -1)) return;
          b.use(FOAM, { vary: 0.02, snow: 0.3 }).move(0, 0.05, 0.01, () => plate(b, arch(0.135, 0.235), 0.012));
          b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face(arch(0.095, 0.212).map(([x, y]): Vec3 => [x, y + 0.05, 0.024]));
        });
        // Un filet sèche sur la galerie de gauche.
        if (s < 0) net(b, (u, v) => over(pair[0], lerp(0.3, 0.85, u), lerp(0.05, 1, v), 0.022), 6, 3, 4);
      }
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Une pile de livres de bord, et le cormoran qui les a tous lus.
      b.move(0.41, 0, 0.46, () => b.turn(-0.4, () => {
        book(b, 0, 0.03, 0, 0.1, 0.18, '#3f6f9a');
        book(b, 0.004, 0.081, 0, -0.2, 0.165, '#b5563c');
        book(b, 0, 0.132, 0, 0.25, 0.145, '#5fa08a');
        b.move(0, 0.18, 0, () => b.turn(0.2, () => cormorant(b, 0.85)));
      }));
      // Deux pieux d'amarrage, leur cordage, un falot.
      const posts: Vec3[] = [[-0.2, 0.17, 0.64], [0.2, 0.17, 0.64]];
      for (const p of posts) { piles(b, [[p[0], p[2]]], 0.17, 0.022); b.use('#4a4542', { vary: 0, snow: 0.3 }).move(p[0], 0.178, p[2], () => b.lathe([[0.024, 0], [0.024, 0.008], [0.016, 0.01]], 6)); b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(p[0], 0.187, p[2], () => b.lathe([[0.017, 0], [0.017, 0.036]], 6)); b.use('#4a4542', { vary: 0, snow: 0.5 }).move(p[0], 0.22, p[2], () => b.lathe([[0.026, 0], [0, 0.026]], 6)); }
      coil(b, 0.27, 0.03, 0.58, 0.045, 2);
      gull(b, [0, peak + 0.045, z0 + 0.24], 0.7, 0.95);
    },
  };
};

/** Une lunette pointée le long de y, le pied à l'origine, longue de `l`. */
function spyglass(b: Builder, l: number, r: number, metal: () => void): void {
  metal();
  b.lathe([[r * 0.7, -l * 0.1], [r * 0.7, l * 0.34]], 10);
  team(b, 0);
  b.lathe([[r * 0.84, l * 0.32], [r * 0.84, l * 0.62]], 10);
  metal();
  b.lathe([[r * 0.84, l * 0.62], [r, l * 0.64], [r, l * 0.9], [r * 1.24, l * 0.92], [r * 1.24, l], [r * 0.98, l]], 10);
  b.use('#bfe6f2', { glow: 1, vary: 0, snow: 0 }).lathe([[r, l * 0.965], [0, l * 0.985]], 10);
}
/** Un poisson qui nage contre une vitre en z = 0, tourné vers +x. */
const swimmer = (b: Builder, x: number, y: number, s: number, color: string): void => void b.use(color, { glow: 1, vary: 0.04, snow: 0 }).move(x, y, 0.005, fishMark(b, s));

/** Industrie : l'institut de la mer ; un phare de bois peint dont la lanterne est une coupole, deux aquariums sous leurs toits de tôle. */
const lore4 = (plain: Craft) => {
  const [z0, R] = [-0.27, 0.33];
  const wings = [{ s: 1, u0: 0.165, u1: 0.395 }, { s: -1, u0: 0.605, u1: 0.835 }];
  const iron = (b: Builder): void => void b.use(IRON, { vary: 0.02, snow: 0.2 });
  const dressed = (b: Builder): void => void b.use(DRESSED, { vary: 0.02, snow: 0.6 });
  const brassy = (b: Builder): void => void b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 });
  const tin = ['#c3d6da', '#d6e4e6'];
  return {
    base: (b: Builder): void => {
      beach(b, school, { slab: '#d8ccb5', lawn: 0.86, tufts: 5, bits: 5 });
      dressed(b);
      b.move(0, 0, z0, () => b.lathe([[R + 0.03, -0.3], [R + 0.03, 0.06], [R + 0.012, 0.08], [R, 0.08]], 26));
      for (let k = 0; k < 2; k++) b.move(0, -0.2, 0.09 + k * 0.05, () => loft(b, oblong(0.4 + k * 0.05, 0.3, 0.02), [[0, 0], [0, 0.272 - k * 0.034], [-0.008, 0.278 - k * 0.034]]));
      b.move(0, 0, 0.475, () => compass(b, 0.13, 0.11, { n: 18, side: () => dressed(b), top: () => b.use('#fff6e2', { vary: 0.01, snow: 0.7 }), ink: () => b.use('#2f6f69', { vary: 0.01, snow: 0.1 }), pale: () => b.use('#d98a52', { vary: 0.01, snow: 0.1 }), needle: () => brassy(b) }));
    },
    walls: (b: Builder): void => {
      b.move(0, 0, z0, () => {
        // Le pied de brique, puis le phare : du bois peint, deux bandes marine.
        b.use(BRICK, { vary: 0.012, snow: 0.2 }).lathe([[R, 0.07], [R, 0.25]], 26);
        bricksOn(b, arc(R, 0.09, R, 0.24, 0.12, 0.88), 5, 22, KILN, 0.22);
        dressed(b);
        b.lathe([[R, 0.24], [R + 0.018, 0.25], [R + 0.018, 0.27], [R, 0.28]], 26);
        for (let k = 0; k < 6; k++) { b.use(k === 1 || k === 4 ? NAVY : PAINT, { vary: 0.01, snow: 0.2 }).lathe([[R + 0.002, 0.275 + k * 0.057], [R + 0.01, 0.279 + k * 0.057], [R, 0.336 + k * 0.057]], 24); }
        for (const u of [0.17, 0.26, 0.35, 0.65, 0.74, 0.83]) about(b, u * TAU, R + 0.008, () => b.move(0, 0.42, 0, () => porthole(b, 0.05, u === 0.26 || u === 0.83, '#d9a441', u === 0.26 || u === 0.83 ? LAMP : SEA, 10)));
        // La galerie du phare et son garde-corps.
        dressed(b);
        b.lathe([[R, 0.605], [R + 0.05, 0.63], [R + 0.05, 0.655], [0.29, 0.662]], 26);
        railing(b, arc(R + 0.04, 0, R + 0.04, 1), 0, 1, 20, 0.655, 0.075, { paint: () => iron(b), rails: 2, r: 0.006, inset: 0, fine: 1 });
        // La lanterne : une couronne de vitres, une sur trois éclairée.
        const pane = arc(0.3, 0.66, 0.3, 0.79);
        for (let k = 0; k < 18; k++) { const lit = k % 3 === 0; b.use(lit ? LAMP : GLASS, { glow: lit ? 2 : 1, vary: 0.03, snow: 0 }).face([pane(k / 18, 0), pane((k + 1) / 18, 0), pane((k + 1) / 18, 1), pane(k / 18, 1)]); iron(b); b.tube([pane(k / 18, 0), pane(k / 18, 1)], 0.008, 3); }
      });
      // Le porche : deux colonnes de fonte, un fronton rond, une ancre de laiton.
      b.use(PAINT, { vary: 0.012, snow: 0.2 }).move(0, 0.07, 0.03, () => b.box(0.36, 0.36, 0.1, { bevel: 0 }));
      b.move(0, 0.07, 0.08, () => roundDoor(b, 0.135, { frame: DRESSED, sill: DRESSED, metal: '#d9a441', step: 0.04 }));
      for (const x of [-0.17, 0.17]) { b.use(NAVY, { vary: 0.02, snow: 0.2 }).move(x, 0.075, 0.18, () => b.lathe([[0.028, 0], [0.028, 0.02], [0.015, 0.04], [0.013, 0.28], [0.03, 0.31]], 7)); }
      b.use(PAINT, { vary: 0.01, snow: 0.4 }).move(0, 0.4, 0.12, () => b.slab(arch(0.4, 0.2, 10).slice(2), 0.13));
      b.use(NAVY, { vary: 0.02, snow: 0.5 });
      limb(b, [[-0.205, 0.4, 0.12], ...seq(8).map((f): Vec3 => [-Math.cos(f * Math.PI) * 0.205, 0.4 + Math.sin(f * Math.PI) * 0.205, 0.12]), [0.205, 0.4, 0.12]], 0.02, 5, [0, 0, 1]);
      b.move(0, 0.42, 0.19, () => {
        brassy(b);
        b.tube([[0, 0.012, 0], [0, 0.125, 0]], 0.0095, 5).tube([[-0.036, 0.108, 0], [0.036, 0.108, 0]], 0.007, 4);
        limb(b, seq(6).map((f): Vec3 => { const a = lerp(-1.3, 1.3, f); return [Math.sin(a) * 0.062, 0.072 - Math.cos(a) * 0.062, 0]; }), [0.004, 0.009, 0.01, 0.01, 0.01, 0.009, 0.004], 5, [0, 0, 1]);
        limb(b, seq(6).map((f): Vec3 => [Math.sin(f * TAU) * 0.016, 0.142 + Math.cos(f * TAU) * 0.016, 0]), 0.005, 4, [0, 0, 1]);
      });
      // Les aquariums : la brique, l'eau derrière ses vitres, les poissons, l'algue.
      for (const { s, u0, u1 } of wings) {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        sector(b, 0.462, 0.645, u0 * TAU, u1 * TAU, 0.13, 8);
        bricksOn(b, arc(0.645, 0.03, 0.645, 0.12, u0, u1), 3, 12, KILN, 0.25);
        dressed(b);
        curtain(b, 0.655, 0.203, 0.12, 0.142, u0 - 0.001, u1 + 0.001, 8);
        for (const [r, inward] of [[0.64, false], [0.467, true]] as const) {
          const water = dune((v) => [r, lerp(0.14, 0.335, v)], u0, u1, 0, inward);
          for (let k = 0; k < 8; k++) for (let j = 0; j < 2; j++) b.use(j ? '#9fe0e2' : '#5bb7c8', { glow: 1, vary: 0.025, snow: 0 }).face([water(k / 8, j / 2), water((k + 1) / 8, j / 2), water((k + 1) / 8, (j + 1) / 2), water(k / 8, (j + 1) / 2)]);
          iron(b);
          for (let k = 0; k <= 4; k++) b.tube([water(k / 4, 0), water(k / 4, 1)], 0.0095, 4);
          const tones = ['#f08a3c', '#f6c945', '#ef7f6d', '#fbf4e4'];
          for (let k = 0; k < 4; k++) onto(b, water, (k + 0.5) / 4, 0.36 + ((k * 3 + (s > 0 ? 1 : 0)) % 4) * 0.13, () => b.roll(((k % 3) - 1) * 0.2, () => swimmer(b, 0, 0, 0.05 + (k % 2) * 0.012, tones[(k + (inward ? 1 : 3)) % 4])));
          for (const f of [0.08, 0.31, 0.57, 0.93]) { const [p, m, q] = [over(water, f, 0, 0.004), over(water, f + 0.012, 0.3, 0.004), over(water, f - 0.008, 0.62, 0.004)]; b.use('#3f9a6a', { vary: 0.05, snow: 0 }).face([p, over(water, f + 0.03, 0, 0.004), m]).face([p, m, q]); }
        }
      }
    },
    roof: (b: Builder): void => {
      for (const { s, u0, u1 } of wings) {
        // Un berceau de tôle, ses rives à la couleur du joueur ; le pignon, sa porte éclairée.
        const vaulted = dune((v) => [0.5535 + Math.cos(v * Math.PI) * 0.12, 0.335 + Math.sin(v * Math.PI) * 0.115], u0 - 0.003, u1 + 0.003);
        shell(b, vaulted, 10, 6, 0.012, (i, j) => (j === 0 || j === 5 ? (i % 2 ? cream(b, 0) : team(b, 0)) : void b.use(tin[i % 2], { vary: 0.012, snow: 0.7 })), () => b.use('#e8efe9', { vary: 0, snow: 0 }), () => b.use(PAINT, { vary: 0, snow: 0.6 }));
        for (const [u, e] of [[u0, -1], [u1, 1]]) endwise(b, u, e, 0.5535, () => {
          dressed(b);
          plate(b, butt(e, [[0.458, 0.05], [0.649, 0.05], [0.662, 0.335], ...[0.17, 0.33, 0.5, 0.67, 0.83].map((v): Flat => [0.5535 + Math.cos(v * Math.PI) * 0.112, 0.335 + Math.sin(v * Math.PI) * 0.107]), [0.445, 0.335]], 0.5535), 0.014);
          if (e === (s > 0 ? 1 : -1)) return;
          b.use(NAVY, { vary: 0.02, snow: 0.3 }).move(0, 0.05, 0.012, () => plate(b, arch(0.125, 0.225), 0.012));
          b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face(arch(0.088, 0.205).map(([x, y]): Vec3 => [x, y + 0.05, 0.026]));
          b.move(0, 0.35, 0.013, () => porthole(b, 0.034, false, '#d9a441', SEA, 9));
        });
      }
      // La coupole : des fuseaux de cuivre, un sur deux au joueur ; l'un d'eux s'ouvre pour la lunette.
      b.move(0, 0, z0, () => {
        const dome: Spot = (u, v) => ring(u * TAU, 0.325 * Math.cos(v * 1.4), 0.785 + 0.268 * Math.sin(v * 1.4));
        const n = 16;
        iron(b);
        b.lathe([[0.3, 0.778], [0.338, 0.778], [0.338, 0.796], [0.32, 0.8]], 20);
        for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
          const open = i === 1 && j < 3;
          if (open) b.use('#23303a', { vary: 0, snow: 0 }); else if (i % 2 === 0 && i % 4) team(b, 0); else b.use(i % 4 ? COPPER : CREAM, { vary: 0.03, snow: 0.8 });
          b.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => over(dome, p / n, q / 4, open ? -0.02 : 0)));
        }
        b.use('#8cc9b3', { vary: 0.02, snow: 0.7 });
        for (let i = 0; i < n; i++) b.tube([0, 0.33, 0.66, 1].map((v) => over(dome, i / n, v, 0.003)), 0.0075, 3);
        const aim = ring((1.5 / n) * TAU, 0.78, 0.6);
        upright(b, [aim[0] * 0.13, 0.76, aim[2] * 0.13], [aim[0], 0.76 + aim[1] * 0.85, aim[2]], () => spyglass(b, 0.47, 0.052, () => brassy(b)));
        dressed(b);
        b.move(0, 1.04, 0, () => b.lathe([[0.075, 0], [0.075, 0.05], [0.09, 0.056], [0.09, 0.074], [0.03, 0.09]], 12));
      });
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Une bouée de repère, sortie de l'eau pour qu'on la peigne ; son ancre, sa glène.
      buoy(b, 0.42, 0.03, 0.44, 1.15, -0.12);
      coil(b, 0.31, 0.036, 0.6, 0.05, 2);
      for (const x of [-0.24, 0.24]) gaslight(b, x, 0.64, 0.3);
      starfish(b, -0.17, 0.036, 0.3, 0.04);
      gull(b, add(ring(0.24 * TAU, 0.5535, 0.45), [0, 0.012, 0]), 0.5, 0.95);
    },
  };
};

/** Atome : le laboratoire océanographique ; un pont de paquebot tout rond, deux bassins en croissant, un sous-marin jaune en cale. */
const lore5 = (plain: Craft) => {
  const [z0, R, R2] = [-0.18, 0.385, 0.29];
  const tanks = [{ s: 1, u0: 0.172, u1: 0.3 }, { s: -1, u0: 0.7, u1: 0.828 }];
  const white = (b: Builder): void => void b.use(PAINT, { vary: 0.005, snow: 0.3 });
  const rail = (b: Builder) => (): void => void b.use('#ffffff', { vary: 0, snow: 0.3 });
  const chrome = (b: Builder): void => void b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
  return {
    base: (b: Builder): void => {
      beach(b, school, { slab: '#efe6d4', lawn: 0.88, tufts: 5, bits: 5 });
      b.move(0, 0, z0, () => { b.use('#dfe8e4', { vary: 0.01, snow: 0.6 }).lathe([[R + 0.045, -0.2], [R + 0.045, 0.06], [R + 0.03, 0.072], [R - 0.01, 0.074]], 28); });
      b.move(0, 0.02, 0.41, () => compass(b, 0.14, 0.09, { n: 20, side: () => b.use(MINT, { vary: 0.01, snow: 0.5 }), top: () => b.use(SHELLAC, { vary: 0.01, snow: 0.7 }), ink: () => b.use('#2f7f80', { vary: 0, snow: 0 }), pale: () => b.use(MUSTARD, { vary: 0, snow: 0 }), needle: () => chrome(b) }));
    },
    walls: (b: Builder): void => {
      b.move(0, 0, z0, () => {
        // Le premier pont : la ligne de flottaison, la muraille blanche, ses hublots, sa lisse.
        b.use(NAVY, { vary: 0, snow: 0.1 }).lathe([[R, 0.07], [R, 0.115]], 24);
        white(b);
        b.lathe([[R, 0.115], [R, 0.325], [R + 0.052, 0.337], [R + 0.05, 0.37]], 24);
        b.use('#d9b98a', { vary: 0.02, snow: 0.7 }).lathe([[R + 0.046, 0.37], [R2, 0.371]], 24);
        for (const u of [0.135, 0.215, 0.3, 0.7, 0.785, 0.865]) about(b, u * TAU, R + 0.001, () => b.move(0, 0.225, 0, () => porthole(b, 0.048, u === 0.215 || u === 0.865, CHROME, u === 0.215 || u === 0.865 ? LAMP : SEA, 10)));
        railing(b, arc(R + 0.04, 0, R + 0.04, 1), 0, 1, 18, 0.366, 0.085, { paint: rail(b), rails: 2, r: 0.0058, inset: 0, fine: 1 });
        for (const u of [0.09]) about(b, u * TAU, R + 0.048, () => b.move(0, 0.41, 0, () => lifebuoy(b, 0.038)));
        b.move(0, 0.074, R + 0.004, () => roundDoor(b, 0.125, { frame: SHELLAC, sill: SHELLAC, step: 0.09, leaf: () => {
          team(b, 0);
          plate(b, disc(0.115, 0.134), 0.008);
          b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, 0.055, 0.008, () => plate(b, disc(0.052, 0, 12), 0.006));
          b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.066, 0.016, () => b.face(disc(0.041, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
        } }));
        // Le deuxième : une passerelle vitrée tout autour.
        white(b);
        b.lathe([[R2, 0.37], [R2, 0.42]], 20).lathe([[R2, 0.545], [R2, 0.6]], 20);
        const glass = arc(R2, 0.42, R2 + 0.012, 0.545);
        for (let k = 0; k < 20; k++) { const lit = k % 5 === 1; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.03, snow: 0 }).face([glass(k / 20, 0), glass((k + 1) / 20, 0), glass((k + 1) / 20, 1), glass(k / 20, 1)]); if (k % 2) { rail(b)(); b.tube([glass(k / 20, 0), glass(k / 20, 1)], 0.007, 3); } }
      });
      // Les bassins : la margelle blanche, l'eau, ce qui y nage.
      for (const { s, u0, u1 } of tanks) {
        b.use('#5cc6d2', { glow: 1, vary: 0.02, snow: 0 });
        sector(b, 0.53, 0.68, u0 * TAU, u1 * TAU, 0.13, 8, 0);
        pool(b, 0.6, 0.66, u0 * TAU + 0.05, u1 * TAU - 0.05, 0.132, 8, '#8fdfe2');
        white(b);
        curtain(b, 0.692, 0.024, -0.1, 0.17, u0 - 0.004, u1 + 0.004, 8);
        curtain(b, 0.54, 0.024, -0.1, 0.17, u0 - 0.004, u1 + 0.004, 8);
        for (const u of [u0, u1]) about(b, u * TAU, 0.604, () => b.move(0, -0.1, 0, () => b.box(0.024, 0.27, 0.176, { bevel: 0 })));
        b.use(s > 0 ? MUSTARD : SEA, { vary: 0.01, snow: 0.2 });
        for (let k = 0; k < 8; k++) { const f = arc(0.694, 0.02, 0.694, 0.09, u0, u1); b.face([f(k / 8, 0), f((k + 1) / 8, 0), f((k + 1) / 8, 1), f(k / 8, 1)]); }
        for (let k = 0; k < 4; k++) if (s < 0 || k !== 2) { const p = ring(lerp(u0, u1, (k + 0.6) / 4.4) * TAU, 0.585 + (k % 2) * 0.045, 0.136); fish(b, ...p, s * (1.2 + k * 0.9), 0.9, ['#f08a3c', '#f6c945', '#ef7f6d', '#fbf4e4'][k]); }
        railing(b, arc(0.68, 0, 0.68, 1, u0 + 0.003, u1 - 0.003), 0, 1, 6, 0.168, 0.09, { paint: rail(b), rails: 2, r: 0.0055, inset: 0, fine: 1 });
      }
      // Un dauphin saute du bassin de droite.
      b.move(...ring(0.235 * TAU, 0.607, 0.12), () => b.turn(-0.95, () => {
        limb(b.use('#4f6f8c', { glow: 1, vary: 0.02, snow: 0.2 }), [[0, 0.0, 0.1], [0, 0.11, 0.085], [0, 0.19, 0.03], [0, 0.205, -0.04], [0, 0.165, -0.1], [0, 0.13, -0.135]], [0.008, 0.026, 0.042, 0.042, 0.026, 0.008], 7, [1, 0, 0]);
        for (const [p, q, r] of [[[0, 0.225, 0.03], [0, 0.29, 0.055], [0, 0.235, -0.03]], [[0.02, 0.16, -0.05], [0.075, 0.115, -0.03], [0.02, 0.165, 0.0]], [[-0.02, 0.16, -0.05], [-0.075, 0.115, -0.03], [-0.02, 0.165, 0.0]], [[0, 0.01, 0.1], [0.05, -0.0, 0.135], [-0.05, 0.0, 0.135]]] as Vec3[][]) b.face([p, q, r]).face([r, q, p]);
      }));
    },
    roof: (b: Builder) => b.move(0, 0, z0, () => {
      // L'auvent rayé de la passerelle, sa frange.
      const n = 26;
      const skirted = (f: number, y: number) => (k: number): Vec3 => ring((k / n) * TAU, f, y);
      const [rim, top, hem] = [skirted(0.415, 0.52), skirted(0.27, 0.605), skirted(0.42, 0.485)];
      for (let k = 0; k < n; k++) {
        const hue = (): void => { if (k % 2) cream(b, 0.003); else team(b, 0.003); };
        hue();
        b.face([rim(k), rim(k + 1), top(k + 1), top(k)]);
        b.use('#fdf6e4', { vary: 0, snow: 0 }).face([top(k), top(k + 1), rim(k + 1), rim(k)].map(([x, y, z]): Vec3 => [x, y - 0.012, z]));
        hue();
        b.face([hem(k + 0.5), rim(k + 1), rim(k)]).face([rim(k), rim(k + 1), hem(k + 0.5)]);
      }
      // Le pont soleil, la coupole du radar et ses hublots ; deux cheminées couchées par le vent.
      white(b);
      b.lathe([[0.27, 0.6], [0.285, 0.612], [0.275, 0.64]], 22);
      b.use('#d9b98a', { vary: 0.02, snow: 0.9 }).lathe([[0.276, 0.64], [0.1, 0.642]], 22);
      white(b);
      b.lathe([[0.155, 0.64], [0.155, 0.79], [0.165, 0.795], [0.165, 0.812], [0.145, 0.82]], 18);
      b.use(MINT, { vary: 0.01, snow: 0.9 }).lathe([[0.146, 0.816], [0.13, 0.866], [0.085, 0.908], [0.03, 0.926], [0, 0.928]], 18);
      for (let k = 0; k < 5; k++) about(b, ((k - 2) / 7) * TAU, 0.155, () => b.move(0, 0.72, 0, () => porthole(b, 0.026, k % 2 === 0, CHROME, k % 2 === 0 ? LAMP : SEA, 8)));
      for (const s of [-1, 1]) b.move(s * 0.205, 0.62, -0.06, () => b.pitch(-0.16, () => {
        white(b);
        b.lathe([[0.053, -0.05], [0.05, 0.15]], 11);
        team(b, 0);
        b.lathe([[0.051, 0.15], [0.0505, 0.255]], 11);
        b.use(NAVY, { vary: 0.02, snow: 0.6 }).lathe([[0.05, 0.255], [0.053, 0.33], [0.042, 0.33], [0.04, 0.29], [0, 0.29]], 11);
      }));
    }),
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Le petit sous-marin jaune, sur son ber.
      b.move(0.455, 0.036, 0.43, () => b.turn(-0.75, () => {
        for (const z of [-0.06, 0.06]) b.use(TEAK, { vary: 0.03, snow: 0.4 }).move(0, -0.03, z, () => b.box(0.13, 0.055, 0.022, { bevel: 0 }));
        b.move(0, 0.092, 0, () => {
          b.use('#f4c02e', { vary: 0.01, snow: 0.4 }).pitch(Math.PI / 2, () => b.lathe([[0, -0.15], [0.034, -0.135], [0.066, -0.08], [0.074, 0], [0.068, 0.07], [0.044, 0.12]], 12));
          b.move(0, 0, 0.116, () => porthole(b, 0.036, true, CHROME, LAMP, 10));
          team(b, 0);
          b.pitch(Math.PI / 2, () => b.lathe([[0.0755, -0.022], [0.0765, 0], [0.075, 0.02]], 12));
          for (const s of [-1, 1]) b.move(s * 0.07, 0.008, 0.052, () => b.turn((s * Math.PI) / 2, () => porthole(b, 0.018, false, CHROME, SEA, 8)));
          b.use('#f4c02e', { vary: 0.01, snow: 0.5 });
          b.move(0, 0.06, -0.01, () => loft(b, oblong(0.052, 0.09, 0.024, 2), [[0, 0], [0, 0.05], [0.006, 0.054], [0.004, 0.064]]));
          chrome(b);
          b.tube([[0, 0.11, -0.01], [0, 0.18, -0.01], [0, 0.185, 0.03]], 0.007, 5);
          b.use(NAVY, { vary: 0, snow: 0.3 });
          for (let k = 0; k < 4; k++) b.move(0, 0, -0.152, () => b.roll((k * Math.PI) / 2, () => b.face([[0, 0, 0], [0.018, 0.045, 0.004], [-0.018, 0.045, -0.004]]).face([[0, 0, 0], [-0.018, 0.045, -0.004], [0.018, 0.045, 0.004]])));
          for (const s of [-1, 1]) { const f: Vec3[] = [[s * 0.03, 0, -0.11], [s * 0.095, 0, -0.135], [s * 0.095, 0, -0.095], [s * 0.05, 0, -0.07]]; b.face(f).face([...f].reverse()); }
        });
      }));
      gull(b, ring(0.93 * TAU, R + 0.04, 0.455).map((q, k) => q + (k === 2 ? z0 : 0)) as unknown as Vec3, 0.2, 0.9);
      starfish(b, -0.2, 0.036, 0.62, 0.042, '#f0b06a');
    },
  };
};

/** Étoiles : l'école des abysses ; un oursin géant ouvert sur le ciel, ses piquants dehors, le cercle des sièges dedans, une perle au-dessus. */
const lore6 = (plain: Craft) => {
  const [u0, u1] = [0.135, 0.865];
  const height = (u: number): number => 0.52 - 0.25 * Math.cos(u * TAU);
  const cups = 14;
  const test: Spot = (u, v) => {
    const q = lerp(u0, u1, u);
    const w = clamp(v, 0, 1.03);
    const rib = Math.abs(Math.sin(u * cups * Math.PI));
    return ring(q * TAU, 0.47 + 0.155 * Math.sin(w * 2.4) + rib * 0.012, 0.055 + height(q) * w * (1 + (rib - 0.5) * 0.09 * w));
  };
  const gold = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 });
  /** Un piquant : du corail pâle, la pointe claire. */
  const quill = (b: Builder, p: Vec3, dir: Vec3, l: number, r: number, color: string): void => upright(b, p, add(p, dir), () => {
    b.use(color, { vary: 0.04, snow: 0.5 }).lathe([[r, -0.01], [r * 0.62, l * 0.6]], 5);
    b.use('#fff3ea', { vary: 0.01, snow: 0.6 }).lathe([[r * 0.62, l * 0.6], [0, l]], 5);
  });
  const urchin = (b: Builder, r: number, color: string, pale: string): void => {
    gored(b, [[r * 0.8, 0], [r, r * 0.45], [r * 0.93, r * 0.95], [r * 0.55, r * 1.35], [0, r * 1.45]], 10, (i, j) => nacre(b, mix(i % 2 ? color : pale, '#ffffff', j * 0.08)));
    for (let k = 0; k < 10; k++) { const [a, t] = [k * 2.4, 0.35 + (k % 4) * 0.28]; const d: Vec3 = [Math.sin(a) * Math.cos(t), Math.sin(t), Math.cos(a) * Math.cos(t)]; quill(b, [d[0] * r * 0.9, r * 0.45 + d[1] * r * 0.85, d[2] * r * 0.9], d, r * 0.75, r * 0.1, CORAL); }
  };
  return {
    base: (b: Builder): void => {
      beach(b, school, { tufts: 5, bits: 7, clear: (a) => Math.cos(a) > 0.9 });
      nacre(b, '#f6e9de');
      b.lathe([[0.52, -0.2], [0.52, 0.045], [0.5, 0.062], [0.4, 0.064]], 28);
      for (let k = 0; k < 24; k++) { const [p, q] = [(k / 24) * TAU, ((k + 1) / 24) * TAU]; nacre(b, k % 2 ? '#f7dccf' : '#d9eef0'); b.face([ring(p, 0.4, 0.064), ring(q, 0.4, 0.064), ring(q, 0.15, 0.066), ring(p, 0.15, 0.066)]); }
      gold(b);
      b.lathe([[0.408, 0.063], [0.404, 0.071], [0.394, 0.071], [0.39, 0.063]], 26);
      for (const [z, s] of [[0.555, 0.105], [0.655, 0.085]]) { nacre(b, SHELLS[3]); b.move(0, 0.042 - (z - 0.555) * 0.1, z, () => b.size(1.35, 1, 0.55, () => b.lathe([[s * 0.8, -0.05], [s, -0.004], [s * 0.94, 0.006], [0, 0.008]], 12))); }
      b.move(0, 0.06, 0, () => compass(b, 0.155, 0.1, { n: 22, foot: -0.02, side: () => nacre(b), top: () => nacre(b, '#fffaf4'), ink: () => b.use('#4fc3b4', { glow: 3, vary: 0, snow: 0 }), pale: () => b.use('#f2a893', { glow: 1, vary: 0, snow: 0 }) }));
    },
    walls: (b: Builder): void => {
      // Le test de l'oursin : quatorze côtes, le bord à la couleur du joueur une côte sur deux ; la nacre dedans.
      const odd = (i: number): number => (i >> 1) % 2;
      shell(b, test, cups * 2, 6, 0.024,
        (i, j) => (j === 5 && odd(i) ? team(b, 0) : nacre(b, odd(i) ? mix('#cdb3e2', '#f3e6f6', j * 0.13) : mix(CORAL, BLUSHED, 0.2 + j * 0.13))),
        (i, j) => (j === 5 ? (odd(i) ? team(b, 0) : nacre(b, '#fdf5ef')) : nacre(b, mix(odd(i) ? LILAC : '#f9e4da', '#ffffff', j * 0.08))),
        () => gold(b));
      // Les piquants, trois rangs ; ceux du bord montent au ciel.
      for (let k = 0; k < cups; k++) {
        const u = (k + 0.5) / cups;
        for (const [v, l, up] of [[0.3, 0.13, 0.12], [0.6, 0.125, 0.45], [0.88, 0.15, 1.25]]) {
          const n = normal(test, u, v);
          quill(b, over(test, u, v, -0.004), unit([n[0], n[1] + up, n[2]]), l * (1 + ((k + 1) % 3) * 0.08), 0.021, k % 2 ? '#e58f86' : '#b48fd2');
        }
        // Des perles le long des creux.
        for (const v of [0.22, 0.46, 0.7]) if (k) b.use(NACRE, { glow: 1, vary: 0, snow: 0.4 }).move(...over(test, k / cups, v, 0.006), () => b.ball(0.016, 0.016, 0.016, { detail: 0 }));
      }
      // Dedans, un rayon de nacre et ses savoirs : des perles de mémoire, triées par couleur.
      const [a0, a1] = [0.27, 0.73];
      nacre(b, '#fdf5ef');
      curtain(b, 0.565, 0.075, 0.25, 0.264, a0, a1, 14);
      for (let k = 0; k < 10; k++) { const p = ring(lerp(a0 + 0.015, a1 - 0.015, k / 9) * TAU, 0.525, 0.264); if (k % 3 === 2) { nacre(b, PEARLY[k % 4]); b.move(...p, () => b.lathe([[0.018, 0], [0.03, 0.025], [0.014, 0.055], [0.02, 0.07], [0, 0.066]], 7)); } else b.use([AQUA, '#ffdca0', '#e2a6e8'][k % 3 ? (k >> 1) % 3 : 0], { glow: 3, vary: 0, snow: 0 }).move(p[0], p[1] + 0.024, p[2], () => b.ball(0.027, 0.027, 0.027, { detail: 1 })); }
    },
    roof: (b: Builder): void => {
      // Un oursin garde chaque bout du croissant.
      for (const u of [u0 - 0.012, u1 + 0.012]) about(b, u * TAU, 0.52, () => b.move(0, 0.045, 0, () => urchin(b, 0.1, u < 0.5 ? '#b48fd2' : '#e58f86', '#fbeee6')));
      // La perle du ciel, ses deux anneaux ; des bulles de lumière montent de la table.
      b.move(0, 1.2, -0.03, () => {
        const hoop = (r: number, w: number, t: number, n: number, paint: (i: number) => void): void => { const line = [[r, -w], [r, w], [r - t, w], [r - t, -w], [r, -w]] as const; for (let i = 0; i < n; i++) { paint(i); for (let k = 0; k < 4; k++) b.face([ring((i / n) * TAU, ...line[k]), ring(((i + 1) / n) * TAU, ...line[k]), ring(((i + 1) / n) * TAU, ...line[k + 1]), ring((i / n) * TAU, ...line[k + 1])]); } };
        b.pitch(1.02, () => {
          hoop(0.3, 0.027, 0.03, 28, (i) => (i % 7 === 0 ? gold(b) : i % 7 < 4 ? team(b, 0) : nacre(b)));
          b.use('#eef0ea', { vary: 0.02, snow: 0.3 }).move(...ring(0.62 * TAU, 0.3, 0.012), () => b.ball(0.044, 0.044, 0.044, { detail: 1 }));
          b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(...ring(0.17 * TAU, 0.3, 0.02), () => b.ball(0.03, 0.03, 0.03, { detail: 1 }));
        });
        b.turn(0.5, () => b.pitch(0.35, () => hoop(0.225, 0.011, 0.018, 26, () => gold(b))));
        b.use('#fff0d8', { glow: 3, vary: 0, snow: 0 }).ball(0.118, 0.118, 0.118, { detail: 2 });
      });
      for (const [x, y, z, r] of [[0.01, 0.32, 0, 0.024], [-0.025, 0.47, -0.02, 0.02], [0.02, 0.62, -0.01, 0.017], [-0.008, 0.76, -0.03, 0.014]]) b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(x, y, z, () => b.ball(r, r, r, { detail: 1 }));
    },
    trade: (b: Builder): void => plain.trade(b),
    decor: (b: Builder): void => {
      // Des algues et du corail au pied, un bénitier à la place de l'arbre.
      b.move(-0.43, 0.07, 0.46, () => b.turn(0.7, () => b.move(0, 0, -0.09, () => { clam(b, { r: 0.1, deep: 0.042, open: 1.25, nu: 12, nv: 3 }); pearl(b, 0, 0.0, 0.105, 0.044); })));
      coral(b, [0.55, 0, 0.27], [0.15, 1, 0.1], 0.075, 0.024, 1, '#e8b4c8');
      coral(b, [-0.58, 0, 0.24], [-0.1, 1, 0.1], 0.07, 0.022, 1, CORAL);
      for (const [x, z, h] of [[0.6, 0.14, 0.24], [-0.63, 0.1, 0.27]]) kelp(b, [x, 0, z], [x * 1.05, h, z], 0.03, '#5fa88a', 0.025, 5, x * 3);
      starfish(b, 0.24, 0.03, 0.6, 0.045, '#f0b06a');
    },
  };
};

// ------------------------------------------------------- la manufacture

/** Le sable et la chaux de coquillages donnent des briques presque blanches. */
const PALE_BRICK = ['#fdf8ec', '#f0e4cf', '#ffffff', '#e6d3bb', '#f6ddcd'] as const;
/** Une brique, un moellon, une poutrelle : cinq faces, jamais le dessous ; `y` est son pied. */
function block(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number): void {
  const c = (sx: number, sy: number, sz: number): Vec3 => [x + (sx * w) / 2, y + sy * h, z + (sz * d) / 2];
  b.face([c(-1, 0, 1), c(1, 0, 1), c(1, 1, 1), c(-1, 1, 1)]).face([c(1, 0, 1), c(1, 0, -1), c(1, 1, -1), c(1, 1, 1)], 0.95).face([c(1, 0, -1), c(-1, 0, -1), c(-1, 1, -1), c(1, 1, -1)]).face([c(-1, 0, -1), c(-1, 0, 1), c(-1, 1, 1), c(-1, 1, -1)], 0.95).face([c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1), c(-1, 1, -1)], 1.03);
}
const pale = (b: Builder, k: number, wet = 0): void => void b.use(mix(PALE_BRICK[k % 5], '#b9a184', wet), { vary: 0.03, snow: 0.6 });
/** Des briques en pile, un rang en long, un rang en travers ; la pile s'arrête en escalier à droite. */
function stackOf(b: Builder, nx: number, nz: number, rows: number, steps = 0): void {
  const [l, h, w] = [0.104, 0.05, 0.052];
  for (let r = 0; r < rows; r++) {
    const wide = nx - Math.floor((r * steps) / rows);
    const across = r % 2 === 1;
    const [n, m] = across ? [wide * 2, nz] : [wide, nz * 2];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      // Le cœur de la pile ne se voit pas.
      if (r < rows - 2 && i > 0 && i < n - 1 && j > 0 && j < m - 1) continue;
      pale(b, i * 3 + j * 2 + r);
      block(b, (i + 0.5) * (across ? l / 2 : l) - (nx * l) / 2 + (b.random() - 0.5) * 0.006, r * h, (j + 0.5) * (across ? l : l / 2) - (nz * l) / 2, (across ? w : l) * 0.93, h * 0.93, (across ? l : w) * 0.93);
    }
  }
}

/** Bronze : la briqueterie ; un four en ruche, les briques blanches qui sèchent en gradins sous des côtes de baleine tendues de toile. */
const factory2 = (() => {
  const [kx, kz] = [-0.255, -0.235];
  const oven = (y: number): number => (y < 0.3 ? 0.35 - y * 0.05 : 0.115 + 0.22 * Math.sqrt(Math.max(0, 1 - ((y - 0.3) / 0.47) ** 2)));
  const [rx, rw] = [0.365, 0.47];
  /** La toile, de la pointe des côtes (0) à leur pied (1) : une vague qui retombe sur les claies. */
  const rib = (v: number): Flat => { const a = lerp(-1.05, 1.7, v); return [-0.17 - Math.sin(a) * (a < 0 ? 0.33 : 0.24), 0.68 + Math.cos(a) * (a < 0 ? 0.62 : 0.6) - (a < 0 ? 0 : 0.06 * a)]; };
  const sail: Spot = (u, v) => { const [z, y] = rib(v); return [rx + (u - 0.5) * (rw + 0.08), y - 0.03 * Math.abs(Math.sin(u * 3 * Math.PI)), z]; };
  const step = (k: number): Flat => [0.1 + k * 0.155, 0.2 - k * 0.14];
  return {
    seed: 5112,
    base: (b: Builder): void => {
      beach(b, workshopBeach, { tufts: 6, bits: 7, clear: (a) => Math.abs(a - 0.3) < 0.5 });
      b.move(kx, 0, kz, () => { b.use('#b7b0a2', { vary: 0.02, snow: 0.6 }).lathe([[0.39, -0.3], [0.39, 0.028], [0.375, 0.045], [0, 0.047]], 20); });
    },
    walls: (b: Builder) => b.move(kx, 0, kz, () => {
      // Le pied de galets ; au-dessus, la ruche de briques, rang sur rang.
      b.use('#a59d8f', { vary: 0.02, snow: 0.3 }).lathe([[oven(0), 0.02], [oven(0.3), 0.3]], 20);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 18; k++) { const y = 0.07 + r * 0.07; b.use(PEBBLES[(k * 5 + r) % 6], { vary: 0.05, snow: 0.4 }).turn(((k + (r % 2) / 2) / 18) * TAU, () => b.move(0, y, oven(y) - 0.012, () => b.ball(0.058, 0.04, 0.03, { detail: 0 }))); }
      const dome: Spot = (u, v) => { const y = lerp(0.3, 0.755, clamp(v, 0, 1.1) ** 0.85); return ring(u * TAU, oven(y), y); };
      b.use('#c9b596', { vary: 0.01, snow: 0.4 }).lathe(seq(9).map((v): Flat => [oven(0.3 + v * 0.46), 0.3 + v * 0.46]), 20);
      for (let r = 0; r < 9; r++) {
        const n = Math.round(lerp(20, 9, r / 8));
        for (let k = 0; k < n; k++) {
          const [u0, u1] = [(k + (r % 2) / 2 + 0.05) / n, (k + (r % 2) / 2 + 0.95) / n];
          const at = (u: number, v: number, lift: number): Vec3 => over(dome, u, v, lift);
          const [v0, v1] = [(r + 0.06) / 9, (r + 0.92) / 9];
          if (r === 2 || r === 3) { if (k % 2) cream(b, 0); else team(b, 0); } else pale(b, k * 3 + r, r > 6 ? 0.35 : 0);
          b.face([at(u0, v0, 0.014), at(u1, v0, 0.014), at(u1, v1, 0.012), at(u0, v1, 0.012)]).face([at(u0, v1, 0.012), at(u1, v1, 0.012), at(u1, v1, 0), at(u0, v1, 0)]);
        }
      }
      // La cheminée courte, sa lèvre de bronze, la braise.
      b.use('#e9dcc4', { vary: 0.02, snow: 0.3 }).lathe([[0.2, 0.735], [0.136, 0.79], [0.116, 0.83], [0.106, 0.98]], 14, { rough: 0.02 });
      b.use('#6a5a50', { vary: 0.03, snow: 0.1 }).lathe([[0.108, 0.975], [0.104, 1.06], [0.082, 1.062], [0.076, 0.98]], 14, { rough: 0.02 });
      b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.3 }).lathe([[0.108, 0.965], [0.126, 0.972], [0.126, 0.99], [0.108, 0.998]], 14);
      throat(b, 0.078, 1.015);
      // Les bouches à feu, tout autour du pied.
      for (const a of [-1.75, -0.95, 0.98, 1.9, 2.9]) about(b, a, oven(0.12) - 0.035, () => b.move(0, 0.04, 0, () => {
        b.use('#e6d3bb', { vary: 0.03, snow: 0.3 });
        plate(b, arch(0.17, 0.2, 5), 0.07);
        b.use(DARK, { vary: 0, snow: 0 });
        b.face(arch(0.118, 0.155, 5, 0, 0.012).map(([x, y]): Vec3 => [x, y, 0.072]));
        b.use('#ff8a2e', { glow: 2, vary: 0, snow: 0 }).face(arch(0.09, 0.105, 5, 0, 0.014).map(([x, y]): Vec3 => [x, y, 0.074]));
        b.use('#ffd070', { glow: 2, vary: 0, snow: 0 }).face([[-0.03, 0.016, 0.076], [0.032, 0.016, 0.076], [0.005, 0.082, 0.076]]);
      }));
      b.move(-0.02, 0.045, 0.3, () => roundDoor(b, 0.118, { frame: PATINA, sill: '#cdc5b6', step: 0.13, deep: 0.056 }));
    }),
    roof: (b: Builder): void => {
      // Quatre côtes de baleine, courbées comme une vague ; la toile rayée dessus.
      for (let k = 0; k < 4; k++) {
        const x = rx + (k / 3 - 0.5) * (rw + 0.08);
        const pts = seq(9).map((f): Vec3 => { const [z, y] = rib(lerp(-0.1, 1, f)); return [x, y, z]; });
        limb(b.use('#f6ecd9', { vary: 0.02, snow: 0.6 }), [...pts, [x, -0.25, pts[9][2] + 0.03]], [0.008, 0.017, 0.022, 0.026, 0.029, 0.031, 0.033, 0.034, 0.035, 0.036, 0.04], 7, [1, 0, 0]);
      }
      cloth(b, (u, v) => { const p = sail(u, lerp(0.02, 0.78, v)); return [p[0], p[1] + 0.024, p[2] - 0.012 * v]; }, 6, 6, (i) => (i % 2 ? cream(b, 0.004) : team(b, 0.004)));
      for (let k = 0; k < 6; k++) { const [p, q] = [sail(k / 6, 0.02), sail((k + 1) / 6, 0.02)]; if (k % 2) cream(b, 0.004); else team(b, 0.004); const tri: Vec3[] = [add(p, [0, 0.024, 0]), [(p[0] + q[0]) / 2, p[1] - 0.05, p[2] + 0.02], add(q, [0, 0.024, 0])]; b.face(tri).face([...tri].reverse(), 0.85); }
    },
    trade: (b: Builder): void => {
      // Les claies en gradins : chaque marche porte ses briques, posées sur le chant pour que le vent passe.
      for (const s of [-1, 0, 1]) {
        const x = rx + s * (rw / 2 - 0.012);
        for (let k = 0; k < 4; k++) { const [y, z] = step(k); spar(b, [x, -0.25, z - 0.03], [x, y - 0.012, z - 0.03], 0.015, 0.1, 5); }
        bar(b.use(salted(0.05), { vary: 0.04, snow: 0.3 }), [x, step(0)[0] - 0.03, 0.27], [x, step(3)[0] - 0.03, -0.29], 0.022, 0.03, [1, 0, 0]);
      }
      for (let k = 0; k < 4; k++) {
        const [y, z] = step(k);
        for (const q of [-0.034, 0.034]) b.use(salted(0.15 + b.random() * 0.4), { vary: 0.03, snow: 0.5 }).move(rx, y - 0.018, z + q, () => b.box(rw + 0.05, 0.018, 0.06, { bevel: 0 }));
        for (let i = 0; i < 8; i++) { if (k === 1 && i === 5) continue; pale(b, i * 2 + k, (3 - k) * 0.17); block(b, rx + ((i + 0.5) / 8 - 0.5) * rw, y, z, 0.042, 0.076, 0.112); }
        if (k > 1) for (let i = 0; i < 4; i++) { pale(b, i + k * 2); block(b, rx + ((i + 0.5) / 4 - 0.5) * rw, y + 0.077, z, 0.106, 0.042, 0.052); }
      }
      // La pile cuite, prête à partir.
      b.move(0.31, 0.03, 0.43, () => b.turn(-0.12, () => stackOf(b, 3, 2, 5, 2)));
      // La table à mouler : le moule à trois cases, le tas de sable et de chaux.
      b.move(-0.535, 0.02, 0.245, () => b.turn(1.28, () => {
        bench(b, 0.31, 0.17, 0.19, '#d9b98a', salted(0.1));
        b.move(0.06, 0.192, 0, () => {
          b.use('#a97848', { vary: 0.03, snow: 0.2 });
          for (const z of [-0.062, 0.062]) block(b, 0, 0, z, 0.2, 0.042, 0.012);
          for (let k = 0; k < 4; k++) block(b, (k / 3 - 0.5) * 0.19, 0, 0, 0.011, 0.042, 0.118);
          for (let k = 0; k < 3; k++) { if (k === 2) continue; pale(b, k, 0.55); block(b, (k - 1) * 0.0633, 0, 0, 0.05, 0.034, 0.11); }
        });
        b.use('#cdb48c', { vary: 0.03, snow: 0.5 }).move(-0.1, 0.19, 0, () => b.lathe([[0.06, 0], [0.04, 0.036], [0, 0.055]], 8, { rough: 0.08 }));
      }));
    },
    decor: (b: Builder): void => {
      // Les briques fraîches, démoulées sur le sable en rangs.
      for (let k = 0; k < 9; k++) { pale(b, k, 0.5 - (k % 3) * 0.13); b.move(-0.19 + (k % 3) * 0.085, 0.024, 0.42 + Math.floor(k / 3) * 0.075, () => b.turn(0.16, () => block(b, 0, 0, 0, 0.058, 0.034, 0.05))); }
      // Les coquilles que l'on brûle pour la chaux.
      heap(b, -0.6, 0.0, 0.09, 10, 0.03, SHELLS, 0.02);
      for (const [x, y, z, a] of [[-0.6, 0.1, 0.04, 0.3], [-0.55, 0.06, 0.08, 1.6], [-0.65, 0.075, 0.02, -1.2], [-0.585, 0.105, -0.03, 2.4]]) scallop(b, x, y, z, 0.042, a, SHELLS[Math.abs(Math.round(a * 3)) % 4]);
      jar(b, 0.14, 0.27, 0.85, '#c98a5c', 0.025);
      starfish(b, 0.13, 0.034, 0.58, 0.042);
      gull(b, [0.24, 0.282, 0.42], 0.5, 0.95);
      // Un bernard-l'ermite a pris une brique creuse pour coquille.
      b.move(0.06, 0.03, 0.5, () => b.turn(0.5, () => {
        pale(b, 1);
        block(b, 0, 0.012, 0, 0.06, 0.05, 0.075);
        b.use(DARK, { vary: 0, snow: 0 }).face(arch(0.036, 0.036, 4, 0, 0.018).map(([x, y]): Vec3 => [x, y, 0.039]));
        b.use('#e2683e', { vary: 0.03, snow: 0 }).move(0, 0.028, 0.044, () => b.ball(0.014, 0.012, 0.014, { detail: 0 }));
        for (const s of [-1, 1]) { b.tube([[s * 0.008, 0.026, 0.046], [s * 0.028, 0.016, 0.062], [s * 0.034, 0.002, 0.07]], 0.0045, 3).move(s * 0.018, 0.02, 0.068, () => b.ball(0.011, 0.008, 0.013, { detail: 0 })); }
      }));
    },
  };
})();

/** Les teintures du rivage : la pourpre du murex, le safran, le pastel. */
const DYES = ['#5b93c4', '#f0b63e', '#8d4a86'] as const;
/** Ce que l'on tisse : une barque et sa voile, lue de haut en bas. */
const TAPESTRY = ['.............', '......s......', '......ss.....', '......sss....', '...s..ssss...', '..ss..sssss..', '.sss..ssssss.', '..ppppppppp..', '...ppppppp...', 'bbwbbbwbbbwbb'] as const;
/** Un murex à terre, le coquillage de la pourpre. */
function murex(b: Builder, x: number, y: number, z: number, yaw: number, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => b.pitch(1.2, () => {
    b.use('#e3cfd2', { vary: 0.04, snow: 0.5 }).lathe([[0, -0.052], [0.008, -0.03], [0.026, -0.006], [0.022, 0.012], [0.015, 0.02], [0.012, 0.034], [0, 0.05]], 6, { smooth: false });
    b.use('#b98aa6', { vary: 0.03, snow: 0.3 });
    for (let k = 0; k < 5; k++) b.turn((k / 5) * TAU, () => b.face([[-0.007, -0.006, 0.022], [0.007, -0.006, 0.022], [0, 0.004, 0.044]]).face([[0.007, -0.006, 0.022], [-0.007, -0.006, 0.022], [0, 0.004, 0.044]]));
  }))));
}
/** Une cuve de teinture : un tonneau scié, son bain. */
function vat(b: Builder, x: number, z: number, r: number, h: number, dye: string): void {
  b.move(x, 0.02, z, () => {
    b.use('#a98760', { vary: 0.04, snow: 0.3 }).lathe([[r * 0.86, -0.04], [r, h], [r * 0.88, h], [r * 0.86, h - 0.03]], 12);
    b.use('#6b7075', { vary: 0.02, snow: 0.3 }).lathe([[r * 0.91, h * 0.2], [r * 0.955, h * 0.4]], 12).lathe([[r * 0.98, h * 0.72], [r * 1.01, h * 0.9]], 12);
    b.use(dye, { glow: 1, vary: 0, snow: 0 }).lathe([[r * 0.88, h - 0.02], [0, h - 0.016]], 12);
  });
}

/** Moyen Âge : la voilerie ; les longues étoffes descendent de la vergue, le grand métier tend ses fils sous des galets percés. */
const factory3 = (() => {
  const [cx, cz, w, d] = [0.13, -0.27, 0.78, 0.4];
  const [eave, peak] = [0.42, 0.86];
  const beam = salted(0.02);
  const board = (b: Builder) => (k: number): void => void b.use(mix(WASHED, salted(b.random()), 0.3 + (k % 2) * 0.12), { vary: 0.03, snow: 0.2 });
  const [mx, mz, yard] = [-0.43, -0.3, 1.46];
  const [p0, p1]: Vec3[] = [[-0.68, 0.24, 0.27], [-0.13, 0.24, 0.42]];
  /** Le lé `k` : de la vergue à la perche basse, creusé par son poids, puis il retombe. */
  const strip = (k: number): Spot => {
    const [a, c] = [0.02 + k * 0.335, 0.31 + k * 0.335];
    return (u, v) => {
      const f = lerp(a, c, u);
      const top: Vec3 = [mx - 0.29 + f * 0.58, yard - 0.012, mz + 0.045];
      const low = add(along(p0, p1, f), [0, 0.018, 0]);
      const t = clamp(1 - v, 0, 1) / 0.9;
      if (t > 1) return [low[0], low[1] - (t - 1) * [0.9, 1.2, 1.15][k], low[2] + 0.028 + (t - 1) * 0.12];
      const p = along(top, low, t);
      const sag = Math.sin(t * Math.PI) * (0.15 + k * 0.035);
      return [p[0] + Math.sin(t * 5 + k) * 0.012, p[1] - sag, p[2] - sag * 0.25 + Math.sin(u * Math.PI) * 0.02];
    };
  };
  return {
    seed: 5113,
    base: (b: Builder): void => { beach(b, workshopBeach, { tufts: 6, bits: 7, clear: (a) => Math.abs(a - 0.55) < 0.35 }); b.move(cx, 0, cz + 0.02, () => cobbled(b, w + 0.08, d + 0.12, 0.045)); },
    walls: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        b.use(LIME, { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0, 0.03], [0, eave]], false);
        walls(b, w, d, (len, side) => {
          for (let k = 0; k < 10; k++) { const x = ((k + 0.5) / 10 - 0.5) * (len - 0.04); if (side === 0 && Math.abs(x + 0.13) < 0.16) continue; b.use(PEBBLES[(k * 5) % 6], { vary: 0.05, snow: 0.4 }).move(x, 0.08 + (k % 2) * 0.05, 0.002, () => b.ball(0.044, 0.032, 0.018, { detail: 0 })); }
          siding(b, () => len / 2, 0.19, eave, 4, board(b));
          b.use(beam, { vary: 0.05, snow: 0.3 });
          for (const s of [-1, 1]) plate(b, box(0.032, eave - 0.05, s * (len / 2 - 0.012), 0.05), 0.014);
          if (side === 2) for (const x of [-0.2, 0, 0.2]) b.move(x, 0.2, 0.01, () => sash(b, 0.1, 0.13, { frame: FOAM, lit: x !== 0, bars: [1, 1] }));
          if (side === 0) for (const x of [0.12, 0.28]) b.move(x, 0.2, 0.01, () => sash(b, 0.11, 0.13, { frame: FOAM, lit: x > 0.2, bars: [1, 1] }));
          if (side % 2) { cheek(b, len + 0.04, eave, peak - 0.02, 6, board(b)); b.move(0, eave + 0.13, 0.012, () => porthole(b, 0.045, true, beam)); }
        });
      });
      b.move(cx - 0.13, 0.05, cz + d / 2 + 0.012, () => roundDoor(b, 0.115, { frame: beam, sill: '#cfc7b6', metal: '#4a4542', step: 0.12 }));
    },
    roof: (b: Builder): void => {
      b.move(cx, 0, cz, () => {
        const roof = carene(0.92, 0.5, eave - 0.03, peak, 0.05, 0.035);
        for (const s of roof) {
          tiles(b, s, { rows: 6, wide: 0.09, tip: 0.08, under: '#8f8371', paint: ringed(b, SHAKES, [1, 2], []) });
          for (const u of [0, 1]) limb(b.use(beam, { vary: 0.03, snow: 0.6 }), [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => over(s, u, v, 0.008)), 0.017, 4, [1, 0, 0]);
        }
        limb(b.use(beam, { vary: 0.03, snow: 0.8 }), [-1.16, -1.03, -0.6, 0, 0.6, 1.03, 1.16].map((q): Vec3 => [q * 0.46, peak + 0.012 + 0.035 * q * q + (Math.abs(q) > 1.1 ? 0.05 : 0), 0]), [0.012, 0.022, 0.026, 0.026, 0.026, 0.022, 0.012], 6, [0, 0, 1]);
      });
      // Le mât, la vergue, les haubans.
      spar(b, [mx, -0.3, mz], [mx, 1.52, mz], 0.026, 0.45, 8);
      spar(b, [mx - 0.33, yard, mz + 0.035], [mx + 0.33, yard, mz + 0.035], 0.017, 0.75);
      b.use('#4a4542', { vary: 0.02, snow: 0.2 }).move(mx, yard - 0.022, mz + 0.01, () => b.box(0.05, 0.044, 0.07, { bevel: 0 }));
      for (const s of [-1, 1]) { rope(b, [[mx, 1.5, mz], [mx + s * 0.31, yard + 0.015, mz + 0.03]], 0.005); }
      rope(b, [[mx, 1.4, mz - 0.02], [mx - 0.08, 0.0, mz - 0.18]], 0.005);
      rope(b, [[mx, 1.4, mz - 0.02], [mx + 0.22, 0.0, mz - 0.29]], 0.005);
      pennon(b, [mx, 1.5, mz], 0.16, 0.01, 0.26);
    },
    trade: (b: Builder): void => {
      // Les longues étoffes, de la vergue à la perche, leurs lisières claires.
      for (const e of [p0, p1]) for (const q of [-1, 1]) spar(b, [e[0] + q * 0.02, -0.2, e[2] + q * 0.07], [e[0] - q * 0.008, 0.265, e[2] - q * 0.012], 0.012, 0.3, 5);
      spar(b, add(p0, [-0.045, 0, -0.012]), add(p1, [0.045, 0, 0.012]), 0.014, 0.7);
      for (let k = 0; k < 3; k++) {
        const s = strip(k);
        const hem = [0, 0.09, 0.5, 0.91, 1];
        cloth(b, (u, v) => { const q = clamp(u, 0, 1) * 4; const i = Math.min(3, Math.floor(q)); return s(lerp(hem[i], hem[i + 1], q - i) + u - clamp(u, 0, 1), v); }, 4, 14, (i, j) => void b.use(i % 3 === 0 || j === 3 ? CREAM : mix(DYES[k], '#ffffff', j === 2 || j === 4 ? 0.3 : 0.02 + (i % 2) * 0.05), { vary: 0.02, snow: 0.3 }), 0.006);
      }
      vat(b, -0.2, 0.52, 0.09, 0.12, '#6d2f68');
      vat(b, -0.39, 0.485, 0.072, 0.1, '#f0a92c');
      // Le grand métier, un peu couché en arrière.
      b.move(0.385, 0, 0.32, () => b.turn(-0.1, () => b.pitch(-0.24, () => {
        for (const s of [-1, 1]) {
          spar(b, [s * 0.262, -0.1, 0], [s * 0.262, 0.79, 0], 0.02, 0.5, 7);
          b.use('#a97848', { vary: 0.03, snow: 0.2 }).move(s * 0.262, 0.3, 0.035, () => b.box(0.022, 0.022, 0.09, { bevel: 0 }));
          bar(b.use(salted(0.15), { vary: 0.03, snow: 0.2 }), [s * 0.262, 0.62, -0.01], [s * 0.262, -0.02, -0.3], 0.02, 0.024, [1, 0, 0]);
        }
        spar(b, [-0.31, 0.75, 0.012], [0.31, 0.75, 0.012], 0.017, 0.8);
        // Ce qui est tissé s'enroule en haut.
        b.use(CREAM, { vary: 0.02, snow: 0.5 }).tube([[-0.225, 0.75, 0.012], [0.225, 0.75, 0.012]], 0.034, 9);
        const [cw, ch, x0, y0] = [0.44 / 13, 0.037, -0.22, 0.745];
        TAPESTRY.forEach((row, j) => {
          for (let i = 0; i < 13;) {
            let n = 1;
            while (i + n < 13 && row[i + n] === row[i]) n++;
            const [x, q, y, t] = [x0 + i * cw, x0 + (i + n) * cw, y0 - (j + 1) * ch, y0 - j * ch];
            b.use(row[i] === 's' ? DYES[1] : row[i] === 'p' ? DYES[2] : row[i] === 'b' ? DYES[0] : CREAM, { vary: 0.015, snow: 0.2 }).face([[x, y, 0.03], [q, y, 0.03], [q, t, 0.03], [x, t, 0.03]]);
            i += n;
          }
        });
        b.use('#d9c7a4', { vary: 0.02, snow: 0 }).face([[-x0, y0 - 0.37, 0.022], [x0, y0 - 0.37, 0.022], [x0, y0, 0.022], [-x0, y0, 0.022]]);
        // Les fils, la lisse, les pesons : des galets percés.
        for (let k = 0; k < 15; k++) { const x = x0 + 0.01 + (k / 14) * 0.42; b.use(k % 2 ? '#fff6e0' : '#eadcbd', { vary: 0.02, snow: 0.1 }).tube([[x, y0 - 0.365, 0.03], [x, 0.3, 0.07 - (k % 2) * 0.05], [x, 0.11, 0.035]], 0.0042, 3); }
        for (let k = 0; k < 8; k++) pebble(b, x0 + 0.025 + (k / 7) * 0.39, 0.09, 0.035, 0.026, PEBBLES[(k * 5) % 6]);
        spar(b, [-0.29, 0.31, 0.075], [0.29, 0.31, 0.075], 0.011, 0.9);
        // La navette, une petite barque passée dans la chaîne.
        b.use('#c98a4a', { vary: 0.02, snow: 0.2 }).move(0.2, 0.345, 0.055, () => b.roll(0.08, () => b.ball(0.07, 0.014, 0.02, { detail: 1 })));
      })));
      // Les coupons roulés, prêts pour la halle ; un seul à la couleur du joueur.
      for (const [x, y, k] of [[0.31, 0.03, 0], [0.385, 0.03, 1], [0.46, 0.03, 2], [0.348, 0.092, 2], [0.423, 0.092, 3]] as const) {
        if (k < 3) bolt(b, x, y, 0.51, 0.19, 0.036, DYES[k % 3], CREAM);
        else b.move(x, y + 0.036, 0.51, () => b.pitch(Math.PI / 2, () => { b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.5 }).lathe([[0, -0.095], [0.036, -0.095], [0.036, 0.095], [0, 0.095]], 8); b.use(CREAM, { vary: 0.02, snow: 0.4 }).lathe([[0.0385, 0.042], [0.0385, 0.065]], 8); }));
      }
    },
    decor: (b: Builder): void => {
      // Un filet neuf sèche entre le pignon et sa perche.
      const [p, q]: Vec3[] = [[0.6, 0, 0.02], [0.63, 0, -0.33]];
      for (const e of [p, q]) spar(b, [e[0], -0.2, e[2]], [e[0], 0.5, e[2]], 0.015);
      net(b, (u, v) => { const m = along(p, q, u); return [m[0] + (1 - v) * 0.04, 0.08 + v * 0.38 - Math.sin(u * Math.PI) * 0.06 * v, m[2]]; }, 6, 6, 5);
      for (const [x, z, a, s] of [[-0.52, 0.45, 0.4, 1], [-0.565, 0.4, 2.1, 0.9], [-0.49, 0.53, 4, 0.85], [-0.07, 0.6, 1.2, 1]]) murex(b, x, 0.045, z, a, s);
      gull(b, [mx + 0.3, yard + 0.014, mz + 0.035], 0.6, 0.95);
      coil(b, 0.12, 0.03, 0.56, 0.05);
      starfish(b, 0.02, 0.034, 0.44, 0.04);
    },
  };
})();

const STEEL = '#93a8b2';
/** Une poutrelle, son âme et ses deux ailes, couchée le long de z. */
const girder = (b: Builder, long: number, s = 1): void => void b.slab([[-0.036, 0], [0.036, 0], [0.036, 0.014], [0.008, 0.02], [0.008, 0.066], [0.036, 0.072], [0.036, 0.086], [-0.036, 0.086], [-0.036, 0.072], [-0.008, 0.066], [-0.008, 0.02], [-0.036, 0.014]].map(([x, y]): Flat => [x * s, y * s]), long);
/** Une roue dentée, face à +x. */
function cog(b: Builder, r: number, n: number, deep: number, paint: () => void): void {
  b.roll(-Math.PI / 2, () => {
    paint();
    b.lathe([[r * 0.2, 0], [r, 0], [r, deep], [r * 0.76, deep], [r * 0.72, deep * 0.5], [r * 0.3, deep * 0.5], [r * 0.24, deep * 1.3], [0, deep * 1.3]], 18);
    for (let k = 0; k < n; k++) b.turn((k / n) * TAU, () => block(b, 0, 0, r, r * 0.2, deep, r * 0.26));
  });
}

/** Industrie : l'aciérie du port ; la poire bascule et verse sa coulée blanche, les poutrelles refroidissent au bord des rails. */
const factory4 = (() => {
  const [cz, w, d, floor, eave, peak] = [-0.33, 0.92, 0.36, 0.06, 0.44, 0.66];
  const zf = cz + d / 2;
  const [px, py, pz, yaw, tip] = [0.27, 0.74, 0.06, 0.5, 1.48];
  /** Un point du convertisseur, `q` le long de son axe, `r` vers le bas de sa bouche. */
  const poured = (q: number, r: number): Vec3 => { const [y, z] = [Math.cos(tip) * q - Math.sin(tip) * r, Math.sin(tip) * q + Math.cos(tip) * r]; return [px + Math.sin(yaw) * z, py + y, pz + Math.cos(yaw) * z]; };
  const lip = poured(0.37, 0.085);
  const [lx, lz] = [lip[0] + Math.sin(yaw) * 0.045, lip[2] + Math.cos(yaw) * 0.045];
  const white = (b: Builder) => (k: number): void => void b.use(k % 2 ? PAINT : mix(PAINT, '#d9e4df', 0.35), { vary: 0.012, snow: 0.2 });
  const iron = (b: Builder): void => void b.use(IRON, { vary: 0.02, snow: 0.4 });
  // La voie : de la poche de coulée jusqu'au bord gauche du quai.
  const track = (f: number, s = 0): Vec3 => { const [ax, az, bx, bz] = [lx + 0.12, lz - 0.02, -0.33, 0.585]; const l = Math.hypot(bx - ax, bz - az); return [lerp(ax, bx, f) - ((bz - az) / l) * s, 0.04, lerp(az, bz, f) + ((bx - ax) / l) * s]; };
  const along4 = Math.atan2(track(0)[0] - track(1)[0], track(0)[2] - track(1)[2]);
  return {
    seed: 5114,
    base: (b: Builder): void => {
      beach(b, workshopBeach, { slab: '#d6cab4', lawn: 0.93, tufts: 5, bits: 6 });
      b.use(DRESSED, { vary: 0.02, snow: 0.5 }).move(0, 0, cz, () => loft(b, oblong(w + 0.05, d + 0.05, 0.01), [[0, -0.3], [0, 0.05], [-0.01, floor]]));
      for (let k = 0; k < 10; k++) { const p = track((k + 0.5) / 10); b.use(salted((k % 3) * 0.2), { vary: 0.04, snow: 0.5 }).move(p[0], 0.028, p[2], () => b.turn(along4, () => b.box(0.17, 0.018, 0.036, { bevel: 0 }))); }
      for (const s of [-0.05, 0.05]) bar(b.use('#77878d', { vary: 0.02, snow: 0.2 }), add(track(0.0, s), [0, 0.014, 0]), add(track(1, s), [0, 0.014, 0]), 0.012, 0.02);
    },
    walls: (b: Builder): void => {
      b.move(0, 0, cz, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.006), [[0, 0.03], [0, 0.2]], false);
        b.use(PAINT, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.006), [[0, 0.2], [0, eave + 0.01]], false);
        walls(b, w, d, (len, side) => {
          bricks(b, len - 0.03, 0.065, 0.12, KILN, 0.45, 0.062, 0.03);
          b.use(DRESSED, { vary: 0.02, snow: 0.4 });
          plate(b, box(len + 0.012, 0.022, 0, 0.19), 0.013);
          siding(b, () => len / 2 - 0.004, 0.212, eave, 5, white(b), 0.009);
          b.use(FOAM, { vary: 0.02, snow: 0.2 });
          for (const s of [-1, 1]) plate(b, box(0.032, eave - 0.212, s * (len / 2 - 0.012), 0.212), 0.014);
          for (const x of side === 0 ? [-0.36, -0.23, 0.17, 0.33] : side === 2 ? [-0.3, -0.1, 0.1, 0.3] : [0]) b.move(x, 0.235, 0.01, () => sash(b, 0.1, 0.15, { frame: FOAM, lit: Math.round(x * 100 + side) % 3 === 0, round: true, bars: [1, 1], edge: 0.013 }));
        });
      });
      b.move(-0.055, floor, zf + 0.006, () => roundDoor(b, 0.115, { frame: FOAM, sill: DRESSED, metal: '#d9a441', step: 0.1 }));
    },
    roof: (b: Builder): void => {
      // La halle en dents de scie, le verre tourné vers la mer.
      const n = 3;
      const [z0, z1, step] = [cz - d / 2 - 0.035, zf + 0.035, (w + 0.02) / n];
      for (let k = 0; k < n; k++) {
        const [x0, x1] = [-w / 2 - 0.01 + k * step, -w / 2 - 0.01 + (k + 1) * step];
        const slope: Spot = (u, v) => [lerp(x0 - 0.015, x1 + 0.012, v), lerp(eave, peak, v), lerp(z0, z1, u)];
        shell(b, slope, 8, 4, 0.016, (i, j) => (i === 6 || i === 7 ? (j % 2 ? cream(b, 0) : team(b, 0)) : void b.use(i % 2 ? '#9fbcb8' : '#b4cdc8', { vary: 0.02, snow: 0.9 })), () => b.use('#7d8c92', { vary: 0, snow: 0 }), () => b.use(PAINT, { vary: 0, snow: 0.7 }));
        for (const [z, way] of [[zf, 1], [cz - d / 2, -1]]) { const tri: Vec3[] = [[x0, eave - 0.005, z], [x1, eave - 0.005, z], [x1, peak - 0.01, z]]; b.use(PAINT, { vary: 0.01, snow: 0.2 }).face(way > 0 ? tri : tri.reverse()); }
        b.move(lerp(x0, x1, 0.7), eave + 0.055, zf, () => porthole(b, 0.03, k === 1, FOAM));
        b.use(PAINT, { vary: 0, snow: 0.3 }).face([[x1, eave, z1 - 0.03], [x1, eave, z0 + 0.03], [x1, peak, z0 + 0.03], [x1, peak, z1 - 0.03]]);
        for (let i = 0; i < 4; i++) { const [p, q] = [lerp(z1 - 0.045, z0 + 0.045, i / 4) - 0.006, lerp(z1 - 0.045, z0 + 0.045, (i + 1) / 4) + 0.006]; b.use(i === 1 ? LAMP : GLASS, { glow: i === 1 ? 2 : 1, vary: 0.02, snow: 0 }).face([[x1 + 0.004, eave + 0.03, p], [x1 + 0.004, eave + 0.03, q], [x1 + 0.004, peak - 0.03, q], [x1 + 0.004, peak - 0.03, p]]); }
      }
      b.move(0.33, 0, cz - 0.06, () => { b.use(BRICK, { vary: 0.02, snow: 0.3 }).lathe([[0.09, eave - 0.05], [0.09, peak + 0.04], [0.08, peak + 0.05]], 14); b.move(0, peak + 0.04, 0, () => stack(b, 0.062, 0.41, 3, '#3a4d57')); });
    },
    trade: (b: Builder): void => {
      b.move(-0.055, 0, 0, () => awning(b, 0.29, [0.45, zf + 0.03], [0.385, zf + 0.16], 5, 1.06, 0.006));
      b.move(px, 0, pz, () => b.turn(yaw, () => {
        // Les deux chevalets de fonte, leurs paliers de laiton, la roue qui fait basculer.
        for (const s of [-1, 1]) {
          b.use(DRESSED, { vary: 0.02, snow: 0.6 });
          block(b, s * 0.275, -0.25, 0, 0.1, 0.31, 0.42);
          iron(b);
          for (const q of [-1, 1]) bar(b, [s * 0.275, 0.05, q * 0.165], [s * 0.265, py, q * 0.02], 0.036, 0.034, [1, 0, 0]);
          for (const f of [0.35, 0.65]) bar(b, [s * 0.272, lerp(0.05, py, f), -0.165 * (1 - f)], [s * 0.272, lerp(0.05, py, f), 0.165 * (1 - f)], 0.022, 0.024, [1, 0, 0]);
          b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(s * 0.265, py, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.034], [0.056, -0.034], [0.056, 0.034], [0, 0.034]], 12)));
        }
        b.move(0.3, py, 0, () => cog(b, 0.115, 12, 0.026, () => b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.3 })));
        // La poire : tôle rivetée, le ventre large, le col noirci.
        b.move(0, py, 0, () => b.pitch(tip, () => {
          b.use('#3a4d57', { vary: 0.01, snow: 0.3 }).lathe([[0, -0.25], [0.12, -0.25], [0.165, -0.215], [0.197, -0.13], [0.205, -0.055]], 20);
          b.use(NAVY, { vary: 0.01, snow: 0.3 }).lathe([[0.206, 0.05], [0.196, 0.115], [0.17, 0.185]], 20);
          b.use('#5a4a44', { vary: 0.02, snow: 0.1 }).lathe([[0.17, 0.185], [0.125, 0.285], [0.106, 0.35]], 20);
          b.use('#ff9a3c', { glow: 2, vary: 0, snow: 0 }).lathe([[0.106, 0.345], [0.114, 0.36], [0.108, 0.374], [0.086, 0.374], [0.08, 0.31]], 20);
          b.use('#fff0b8', { glow: 2, vary: 0, snow: 0 }).lathe([[0.082, 0.325], [0, 0.33]], 14);
          b.use(IRON, { vary: 0.01, snow: 0.3 }).lathe([[0.203, -0.058], [0.226, -0.054], [0.226, 0.052], [0.203, 0.056]], 20);
          b.use(CREAM, { vary: 0, snow: 0.3 }).lathe([[0.205, 0.075], [0.21, 0.078], [0.202, 0.106], [0.196, 0.106]], 20);
          b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.17, 0.176], [0.179, 0.18], [0.173, 0.198], [0.164, 0.198]], 20);
          for (let k = 0; k < 12; k++) b.turn(((k + 0.5) / 12) * TAU, () => { b.use('#c3ccd0', { glow: 1, vary: 0, snow: 0.3 }); b.move(0, 0, 0.227, () => plate(b, box(0.02, 0.02, 0, -0.01), 0.005)); });
          const belly: Spot = (u, v) => { const y = lerp(-0.2, -0.066, v); return ring(u * TAU, (y < -0.13 ? lerp(0.165, 0.197, (y + 0.215) / 0.085) : lerp(0.197, 0.205, (y + 0.13) / 0.075)) + 0.004, y); };
          for (let k = 0; k < 24; k++) for (const j of [0, 1]) { if ((k >> 1) % 2) b.use(CREAM, { vary: 0, snow: 0.3 }); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }); b.face([belly(k / 24, j / 2), belly((k + 1) / 24, j / 2), belly((k + 1) / 24, (j + 1) / 2), belly(k / 24, (j + 1) / 2)]); }
          // La boîte à vent, dessous.
          b.use('#22323a', { vary: 0, snow: 0.3 }).lathe([[0.09, -0.29], [0.12, -0.285], [0.12, -0.248]], 16).lathe([[0, -0.29], [0.09, -0.29]], 12);
        }));
      }));
      // La coulée, blanche, et la poche sur son wagon.
      const fall = (f: number): Vec3 => [lerp(lip[0], lx, Math.min(1, f * 1.7)), lerp(lip[1], 0.27, f ** 1.5), lerp(lip[2], lz, Math.min(1, f * 1.7))];
      branch(b.use('#fff6d2', { glow: 2, vary: 0, snow: 0 }), [poured(0.3, 0.07), lip, ...seq(5).slice(1).map(fall)], [0.03, 0.034, 0.028, 0.024, 0.022, 0.022, 0.026], 7);
      b.move(lx, 0, lz, () => b.turn(along4, () => {
        iron(b);
        for (const s of [-1, 1]) for (const q of [-1, 1]) b.move(s * 0.05, 0.085, q * 0.055, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.012], [0.032, -0.012], [0.032, 0.012], [0, 0.012]], 9)));
        b.move(0, 0.095, 0, () => b.box(0.13, 0.026, 0.2, { bevel: 0 }));
        b.use('#6b5048', { vary: 0.02, snow: 0.1 }).lathe([[0.056, 0.12], [0.078, 0.15], [0.092, 0.262], [0.099, 0.268], [0.099, 0.282], [0.082, 0.282], [0.078, 0.24]], 14);
        b.use(CREAM, { vary: 0, snow: 0.2 }).lathe([[0.083, 0.175], [0.0875, 0.178], [0.0905, 0.2], [0.086, 0.202]], 14);
        b.use('#ffd873', { glow: 2, vary: 0, snow: 0 }).lathe([[0.08, 0.262], [0.04, 0.268], [0, 0.27]], 12);
      }));
      for (let k = 0; k < 9; k++) { const a = k * 2.4; const r = 0.09 + (k % 3) * 0.03; b.use(k % 2 ? '#ffe9a0' : '#ffae42', { glow: 2, vary: 0, snow: 0 }).move(lx + Math.sin(a) * r, 0.33 + ((k * 5) % 4) * 0.045, lz + Math.cos(a) * r, () => b.turn(a, () => b.pitch(0.8, () => b.box(0.012, 0.012, 0.018, { bevel: 0, middle: true })))); }
      // Les poutrelles, en pile ; celle du dessus sort du laminoir, encore rouge.
      b.move(-0.42, 0.035, 0.24, () => b.turn(0.42, () => {
        for (const z of [-0.13, 0.13]) b.use(salted(0.2), { vary: 0.03, snow: 0.4 }).move(0, 0, z, () => b.box(0.33, 0.022, 0.04, { bevel: 0 }));
        for (const [x, r] of [[-0.12, 0], [-0.04, 0], [0.04, 0], [0.12, 0], [-0.08, 1], [0, 1], [0.08, 1]]) b.use(mix(STEEL, '#c7d3d8', ((x * 25 + 9) % 3) * 0.25), { glow: 1, vary: 0.02, snow: 0.5 }).move(x, 0.022 + r * 0.087, (r ? 0.01 : 0) + x * 0.06, () => girder(b, 0.4));
        ['#d9482a', '#f56a30', '#ff9340', '#ffbf62'].forEach((c, k) => b.use(c, { glow: 2, vary: 0, snow: 0 }).move(-0.035, 0.196, 0.02, () => b.turn(0.06, () => b.move(0, 0, -0.15 + k * 0.1, () => girder(b, 0.1)))));
      }));
    },
    decor: (b: Builder): void => {
      // La grue du quai : une volée rayée, une ancre neuve au bout de la chaîne.
      const [gx, gz] = [-0.53, -0.06];
      const head: Vec3 = [-0.36, 1.24, 0.2];
      b.use(DRESSED, { vary: 0.02, snow: 0.5 }).move(gx, 0, gz, () => b.lathe([[0.1, -0.25], [0.1, 0.07], [0.085, 0.085], [0, 0.09]], 12));
      iron(b);
      b.move(gx, 0, gz, () => b.lathe([[0.06, 0.08], [0.034, 0.13], [0.028, 0.95], [0.045, 0.97], [0.045, 1.0], [0, 1.03]], 10));
      const foot: Vec3 = [gx, 0.62, gz];
      for (let k = 0; k < 8; k++) { if (k % 2) b.use(CREAM, { vary: 0, snow: 0.5 }); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.5 }); bar(b, along(foot, head, k / 8), along(foot, head, (k + 1) / 8), 0.036, 0.04, [0, 1, 0]); }
      rope(b, [[gx, 1.0, gz], head], 0.007, '#4a5558');
      b.use('#d9a441', { glow: 1, vary: 0, snow: 0.3 }).move(head[0] + 0.012, head[1], head[2] + 0.006, () => b.turn(-0.5, () => b.pitch(Math.PI / 2, () => b.lathe([[0, -0.028], [0.036, -0.028], [0.028, 0], [0.036, 0.028], [0, 0.028]], 10))));
      rope(b, [add(head, [0.012, -0.02, 0.03]), add(head, [0.012, -0.12, 0.03])], 0.007, '#4a5558');
      b.move(head[0] + 0.012, head[1] - 0.6, head[2] + 0.03, () => b.turn(0.15, () => anchor(b, 0.95, () => b.use('#5f7f90', { glow: 1, vary: 0.02, snow: 0.4 }))));
      // Le chaland de charbon.
      b.move(0.6, 0.0, -0.17, () => b.turn(0.12, () => { boat(b, { long: 0.44, beam: 0.2, deep: 0.1, sheer: 0.03, rows: 3, cols: 4, seats: [], trim: PAINT, paint: (k) => void (k === 0 ? b.use('#a5503f', { vary: 0.02, snow: 0.2 }) : b.use(NAVY, { vary: 0.02, snow: 0.3 })) }); b.size(0.75, 1, 1.4, () => heap(b, 0, 0, 0.085, 12, 0.03, ['#33343a', '#26272c', '#44454d'], 0.06)); }));
      gull(b, [-0.41, 0.695, cz + 0.02], 0.7, 0.9);
      // Les bittes du quai, leur amarre, la bouée.
      const posts: Flat[] = [[-0.62, 0.22], [-0.47, 0.5]];
      piles(b, posts, 0.13, 0.026);
      rope(b, slack([-0.62, 0.115, 0.22], [-0.47, 0.115, 0.5], 0.05), 0.009);
      buoy(b, 0.36, 0.03, 0.6, 0.72, 0.16);
      starfish(b, 0.12, 0.034, 0.64, 0.042);
    },
  };
})();

/** Les pastels de l'atome : menthe, corail, beurre, ciel. */
const PASTEL = ['#8fd3c0', '#f3a79c', '#f7d583', '#a6cfe6'] as const;
/** Une colonne de raffinage : viroles pastel, joints blancs, une galerie, le chapeau à la couleur du joueur. */
function column(b: Builder, r: number, h: number, tone: string, deck = 0.62): void {
  b.use('#ffffff', { vary: 0, snow: 0.3 }).lathe([[r * 1.35, 0], [r * 1.35, 0.02], [r * 1.05, 0.05]], 14);
  b.use(tone, { vary: 0.01, snow: 0.3 }).lathe([[r, 0.03], [r, h * 0.86]], 16);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 }).lathe([[r * 1.02, h * 0.86], [r * 1.02, h * 0.93], [r * 0.7, h * 0.985], [0, h]], 16);
  b.use('#ffffff', { vary: 0, snow: 0.5 });
  for (const f of [0.3, 0.86]) b.move(0, h * f, 0, () => b.lathe([[r, -0.01], [r * 1.1, 0], [r, 0.01]], 14));
  b.move(0, h * deck, 0, () => {
    b.use('#ffffff', { vary: 0, snow: 0.6 }).lathe([[r, -0.012], [r * 1.62, 0], [r * 1.62, 0.01], [r, 0.012]], 14);
    railing(b, (u) => ring(u * TAU, r * 1.56), 0, 1, 9, 0.01, 0.05, { paint: () => void b.use('#ffffff', { vary: 0, snow: 0.3 }), rails: 1, r: 0.004, inset: 0, fine: 1 });
  });
  b.move(0, h * 0.75, r - 0.002, () => porthole(b, r * 0.32, true, CHROME, LAMP, 8));
}
/** Un granulé de plastique, un petit dé jeté au hasard. */
const pellet = (b: Builder, x: number, y: number, z: number, s: number): void => void b.move(x, y, z, () => b.turn(b.random() * 3, () => b.pitch((b.random() - 0.5) * 0.8, () => block(b, 0, -s * 0.4, 0, s, s * 0.8, s))));
/** Une conduite, d'un point à l'autre par des coudes ; tout tient dans le plan de normale `n`. */
const pipe = (b: Builder, pts: readonly Vec3[], r: number, color: string, n: Vec3): void => limb(b.use(color, { vary: 0.01, snow: 0.4 }), pts, r, 7, n);
/** Un canard de bain, le bec vers +z. */
function duck(b: Builder, s: number): void {
  b.size(s, s, s, () => {
    b.use('#ffcf3a', { vary: 0.01, snow: 0.3 }).move(0, 0.045, 0, () => b.ball(0.085, 0.058, 0.105, { detail: 1 }));
    b.move(0, 0.075, -0.095, () => b.pitch(-0.7, () => b.ball(0.04, 0.02, 0.05, { detail: 0 })));
    b.move(0, 0.135, 0.055, () => b.ball(0.054, 0.052, 0.054, { detail: 1 }));
    for (const q of [-1, 1]) { b.use('#f5bb25', { vary: 0, snow: 0.3 }).move(q * 0.078, 0.062, -0.01, () => b.pitch(-0.2, () => b.ball(0.016, 0.03, 0.055, { detail: 0 }))); b.use('#2b2f36', { vary: 0, snow: 0 }).move(q * 0.035, 0.152, 0.093, () => b.ball(0.0095, 0.012, 0.008, { detail: 0 })); }
    b.use('#f0803c', { vary: 0, snow: 0 }).move(0, 0.126, 0.112, () => b.ball(0.026, 0.01, 0.024, { detail: 0 }));
  });
}
/** Un seau de plage plein, sa pelle à côté. */
function pail(b: Builder, color: string, fill: string): void {
  b.use(color, { vary: 0.01, snow: 0.2 }).lathe([[0.042, 0], [0.062, 0.085], [0.068, 0.087], [0.068, 0.097], [0.058, 0.097]], 11);
  b.use(fill, { vary: 0.03, snow: 0.4 }).lathe([[0.06, 0.09], [0.035, 0.112], [0, 0.12]], 9);
  limb(b.use('#ffffff', { vary: 0, snow: 0.2 }), seq(6).map((f): Vec3 => { const a = f * Math.PI; return [Math.cos(a) * 0.066, 0.09 + Math.sin(a) * 0.055, 0]; }), 0.005, 4, [0, 0, 1]);
}

/** Atome : la raffinerie s'avance sur l'eau, une petite plate-forme pastel, sa torchère ; la mer lui prend ses jouets. */
const factory5 = (() => {
  const [cz, deckY, w, d] = [-0.15, 0.2, 0.94, 0.54];
  const plan = oblong(w, d, 0.12, 4);
  const [sx, sz, sr, sy] = [-0.29, -0.24, 0.165, 0.53];
  const bin = [['#f28b82', 0.2, 0.5], ['#6cc7b4', 0.36, 0.47], ['#f7c948', 0.49, 0.37]] as const;
  return {
    seed: 5115,
    base: (b: Builder): void => {
      beach(b, workshopBeach, { tufts: 7, bits: 8, clear: (a) => Math.abs(a - 0.6) < 0.5 || Math.abs(a + 0.15) < 0.25 });
      // L'anse : l'écume au bord, l'eau claire, le fond plus sombre.
      b.move(0, 0, -0.13, () => b.size(1, 1, 0.9, () => {
        b.use('#ffffff', { vary: 0.01, snow: 0.3 }).lathe([[0.578, 0.02], [0.572, 0.047], [0.545, 0.05]], 26, { rough: 0.018 });
        b.use('#6fd0d6', { glow: 1, vary: 0, snow: 0 }).lathe([[0.562, 0.046], [0.46, 0.048]], 26);
        b.use('#43b3c4', { glow: 1, vary: 0, snow: 0 }).lathe([[0.46, 0.048], [0, 0.049]], 26);
      }));
      // Les jambes, peintes comme des balises.
      for (const [x, z] of [[-0.38, 0.05], [0, 0.07], [0.38, 0.05], [-0.38, -0.35], [0.38, -0.35]] as const) {
        b.use(MUSTARD, { vary: 0.01, snow: 0.2 }).tube([[x, -0.3, z], [x, deckY, z]], 0.034, 9);
        b.use('#ffffff', { vary: 0, snow: 0.2 }).move(x, 0.1, z, () => b.lathe([[0.034, -0.028], [0.037, -0.026], [0.037, 0.026], [0.034, 0.028]], 9));
        b.use('#ffffff', { vary: 0, snow: 0 }).move(x, 0.05, z, () => b.lathe([[0.052, -0.004], [0.036, 0.004]], 9));
      }
      for (const [x0, x1] of [[-0.38, 0], [0, 0.38]]) b.use(MUSTARD, { vary: 0.01, snow: 0.2 }).tube([[x0, 0.17, 0.055], [(x0 + x1) / 2, 0.07, 0.06], [x1, 0.17, 0.055]], 0.012, 5);
    },
    walls: (b: Builder): void => {
      b.move(0, 0, cz, () => {
        b.use('#ffffff', { vary: 0, snow: 0.5 });
        loft(b, plan, [[-0.03, deckY - 0.045], [0, deckY - 0.04], [0, deckY - 0.004], [-0.012, deckY]], false);
        b.use('#dfe5dc', { vary: 0.01, snow: 0.8 }).face(plan.map(([x, z]): Vec3 => [x * 0.985, deckY, z * 0.97]));
        b.use('#c9d6d2', { vary: 0, snow: 0 }).face([...plan].reverse().map(([x, z]): Vec3 => [x * 0.94, deckY - 0.045, z * 0.9]));
        // Le bandeau du joueur fait le tour du pont.
        const band = skirt(plan.map(([x, z]): Flat => [x * 1.006, z * 1.01]), deckY - 0.036, deckY - 0.008);
        for (let k = 0; k < 40; k++) { if (k % 2) cream(b, 0); else team(b, 0); b.face([band(k / 40, 0), band((k + 1) / 40, 0), band((k + 1) / 40, 1), band(k / 40, 1)]); }
        const edge = skirt(plan, 0, 1);
        railing(b, edge, 0.035, 0.94, 24, deckY, 0.085, { paint: () => void b.use('#ffffff', { vary: 0, snow: 0.3 }), rails: 2, r: 0.0055, inset: -0.016, fine: 1 });
      });
      // La cabine des commandes, une dunette à hublots, sa casquette rayée.
      b.move(-0.06, 0, -0.13, () => {
        const cab = oblong(0.34, 0.24, 0.1, 5);
        b.use(PAINT, { vary: 0.006, snow: 0.2 });
        loft(b, cab, [[0, deckY - 0.01], [0, deckY + 0.29]], false);
        const wall = skirt(cab, 0, 1);
        const glass = skirt(cab.map(([x, z]): Flat => [x * 1.015, z * 1.02]), deckY + 0.205, deckY + 0.265);
        for (let k = 0; k < 20; k++) { const lit = k % 5 === 1; b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.02, snow: 0 }).face([glass(k / 20, 0), glass((k + 0.86) / 20, 0), glass((k + 0.86) / 20, 1), glass(k / 20, 1)]); }
        for (const u of [0.17, 0.83, 0.36, 0.64]) onto(b, wall, u, 0, () => b.move(0, deckY + 0.12, 0, () => porthole(b, 0.032, u < 0.2, CHROME, u < 0.2 ? LAMP : SEA, 9)), 0.002);
        for (let k = 0; k < cab.length; k++) {
          const p = (q: number, f: number, y: number): Vec3 => { const c = cab[q % cab.length]; return [c[0] * f, y, c[1] * f * 1.06]; };
          if ((k >> 1) % 2) cream(b, 0); else team(b, 0);
          b.face([p(k, 1.24, deckY + 0.285), p(k + 1, 1.24, deckY + 0.285), p(k + 1, 0.4, deckY + 0.345), p(k, 0.4, deckY + 0.345)]);
          b.use('#ffffff', { vary: 0, snow: 0.4 }).face([p(k, 1.24, deckY + 0.268), p(k + 1, 1.24, deckY + 0.268), p(k + 1, 1.24, deckY + 0.285), p(k, 1.24, deckY + 0.285)]).face([p(k + 1, 1.24, deckY + 0.268), p(k, 1.24, deckY + 0.268), p(k, 0.9, deckY + 0.272), p(k + 1, 0.9, deckY + 0.272)], 0.85);
        }
        b.use('#ffffff', { vary: 0, snow: 0.7 }).face(cab.map(([x, z]): Vec3 => [x * 0.4, deckY + 0.345, z * 0.424]));
        b.move(0, deckY + 0.002, 0.121, () => roundDoor(b, 0.092, { frame: '#ffffff', sill: '#f2ead9', step: 0.06, leaf: () => { b.use(WHITE, { tint: 1, vary: 0, snow: 0 }); plate(b, disc(0.085, 0.14), 0.007); b.move(0, 0.092, 0.008, () => porthole(b, 0.03, true)); } }));
      });
      // La passerelle descend au sable.
      for (let k = 0; k < 6; k++) b.use(TEAK, { vary: 0.03, snow: 0.6 }).move(-0.06, lerp(deckY - 0.012, 0.045, k / 5) - 0.012, lerp(0.145, 0.4, k / 5), () => b.box(0.19, 0.016, 0.052, { bevel: 0 }));
      for (const s of [-1, 1]) {
        bar(b.use('#ffffff', { vary: 0, snow: 0.3 }), [-0.06 + s * 0.1, deckY - 0.03, 0.115], [-0.06 + s * 0.1, 0.01, 0.42], 0.012, 0.034, [1, 0, 0]);
        b.tube([[-0.06 + s * 0.1, deckY - 0.02, 0.13], [-0.06 + s * 0.1, deckY + 0.085, 0.13], [-0.06 + s * 0.1, 0.125, 0.41], [-0.06 + s * 0.1, 0.02, 0.415]], 0.006, 4);
      }
    },
    roof: (b: Builder): void => {
      // Trois colonnes, la grande sphère, les conduites de couleur.
      b.move(0.3, deckY, -0.27, () => column(b, 0.088, 0.98, PASTEL[0]));
      b.move(0.115, deckY, -0.335, () => column(b, 0.062, 0.74, PASTEL[1], 0.58));
      b.move(0.41, deckY, -0.09, () => column(b, 0.048, 0.52, PASTEL[2], 0.6));
      b.move(sx, 0, sz, () => {
        b.use('#ffffff', { vary: 0, snow: 0.3 });
        for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.3; b.tube([ring(a, sr * 1.02, deckY), ring(a, sr * 0.93, sy - 0.03)], 0.011, 5); }
        const ball: Flat[] = [-1, -0.8, -0.55, -0.24, 0.0, 0.24, 0.55, 0.8, 1].map((q): Flat => [sr * Math.cos(Math.asin(q)), sy + q * sr]);
        gored(b, ball, 20, (i, j) => (j === 3 || j === 4 ? ((i >> 1) % 2 ? cream(b, 0) : team(b, 0)) : void b.use(j > 4 ? '#fdf3ea' : PASTEL[3], { vary: 0.008, snow: j > 4 ? 0.8 : 0.1 })));
        b.use('#ffffff', { vary: 0, snow: 0.5 }).lathe([[0.028, sy + sr * 0.97], [0.028, sy + sr + 0.03], [0.036, sy + sr + 0.034], [0, sy + sr + 0.05]], 9);
      });
      pipe(b, [[0.3, deckY + 0.95, -0.27], [0.3, deckY + 1.05, -0.27], [0.29, deckY + 1.085, -0.273], [0.255, deckY + 1.1, -0.285], [0.17, deckY + 1.1, -0.316], [0.13, deckY + 1.085, -0.33], [0.115, deckY + 1.04, -0.335], [0.115, deckY + 0.72, -0.335]], 0.02, PASTEL[2], [0.33, 0, 0.94]);
      pipe(b, [[0.05, deckY + 0.4, -0.33], [-0.02, deckY + 0.42, -0.31], [-0.1, deckY + 0.42, -0.285], [-0.16, deckY + 0.36, -0.27]], 0.02, '#ef8d80', [0.24, 0, 0.97]);
      pipe(b, [[0.41, deckY + 0.5, -0.09], [0.41, deckY + 0.58, -0.09], [0.4, deckY + 0.605, -0.105], [0.37, deckY + 0.61, -0.155], [0.34, deckY + 0.6, -0.2]], 0.015, '#5fb8a6', [0.85, 0, -0.52]);
      // La torchère : une flèche en treillis au-dessus de l'eau, la flamme au bout.
      const [f0, f1]: Vec3[] = [[-0.38, deckY, -0.34], [-0.55, 1.18, -0.42]];
      const leg = (k: number, f: number): Vec3 => { const a = (k / 3) * TAU + 0.5; const r = lerp(0.055, 0.016, f); return add(along(f0, f1, f), [Math.sin(a) * r, 0, Math.cos(a) * r]); };
      for (let k = 0; k < 3; k++) {
        b.use(k ? '#ffffff' : MUSTARD, { vary: 0, snow: 0.3 }).tube([leg(k, 0), leg(k, 1)], 0.0085, 4);
        for (let j = 0; j < 7; j++) b.use('#ffffff', { vary: 0, snow: 0.3 }).tube([leg(k, j / 7), leg(k + (j % 2 ? 2 : 1), (j + 1) / 7)], 0.005, 3);
      }
      upright(b, f1, add(f1, sub(f1, f0)), () => {
        b.use('#5b6468', { vary: 0, snow: 0.2 }).lathe([[0.018, -0.02], [0.024, 0.03], [0.036, 0.05], [0.03, 0.056], [0, 0.05]], 9);
        b.use('#ff8a2e', { glow: 2, vary: 0, snow: 0, sway: 0.03 }).lathe([[0.022, 0.05], [0.048, 0.095], [0.036, 0.15], [0, 0.235]], 8, { rough: 0.06 });
        b.use('#ffe08a', { glow: 2, vary: 0, snow: 0, sway: 0.03 }).move(0.012, 0, 0.026, () => b.lathe([[0.014, 0.055], [0.03, 0.09], [0.018, 0.135], [0, 0.17]], 7));
      });
    },
    trade: (b: Builder): void => {
      // La trémie : elle trie les granulés et les verse dans trois bacs, sur le sable.
      b.move(0.3, deckY, 0.06, () => {
        b.use('#ffffff', { vary: 0, snow: 0.3 });
        for (const [x, z] of [[-0.055, -0.045], [0.055, -0.045], [-0.055, 0.045], [0.055, 0.045]]) b.tube([[x, -0.01, z], [x, 0.16, z]], 0.007, 4);
        b.use(PASTEL[3], { vary: 0.01, snow: 0.3 }).lathe([[0.026, 0.06], [0.034, 0.1], [0.095, 0.2], [0.095, 0.255], [0.102, 0.258], [0.102, 0.268], [0.086, 0.268], [0.084, 0.25]], 14);
        b.use('#e9eef0', { vary: 0, snow: 0.1 }).lathe([[0.085, 0.252], [0, 0.258]], 12);
        for (let k = 0; k < 15; k++) { const a = k * 2.4; const r = Math.sqrt(k / 15) * 0.074; b.use(bin[k % 3][0], { vary: 0.03, snow: 0.1 }); pellet(b, Math.sin(a) * r, 0.262 + (0.074 - r) * 0.3, Math.cos(a) * r, 0.034); }
      });
      for (const [color, x, z] of bin) {
        // Une goulotte par couleur, le bac, les granulés en tas.
        const [a, c]: Vec3[] = [[0.3 + (x - 0.35) * 0.1, deckY + 0.07, 0.085], [x, 0.17, z - 0.015]];
        const run = unit([c[0] - a[0], 0, c[2] - a[2]]);
        limb(b.use(mix(color, '#ffffff', 0.25), { vary: 0, snow: 0.4 }), [a, along(a, c, 0.3), add(along(a, c, 0.85), [0, 0.02, 0]), c], [0.014, 0.017, 0.019, 0.024], 6, [run[2], 0, -run[0]]);
        b.move(x, 0.022, z, () => {
          b.use(PAINT, { vary: 0, snow: 0.3 }).lathe([[0.062, -0.01], [0.08, 0.075], [0.087, 0.078], [0.087, 0.09], [0.072, 0.09], [0.07, 0.06]], 12);
          b.use(color, { vary: 0, snow: 0.2 }).lathe([[0.0705, 0.03], [0.0765, 0.055]], 12).lathe([[0.072, 0.076], [0.05, 0.1], [0, 0.118]], 10);
          for (let k = 0; k < 11; k++) { const t = k * 2.4; const r = Math.sqrt((k + 0.3) / 11) * 0.062; b.use(k % 4 === 3 ? mix(color, '#ffffff', 0.4) : color, { vary: 0.04, snow: 0.1 }); pellet(b, Math.sin(t) * r, 0.094 + (0.062 - r) * 0.4, Math.cos(t) * r, 0.027); }
        });
        for (let k = 0; k < 3; k++) { b.use(color, { vary: 0.05, snow: 0.2 }); pellet(b, x + Math.sin(k * 2.2 + x * 9) * 0.105, 0.043, z + Math.cos(k * 2.2 + x * 9) * 0.09, 0.022); }
      }
    },
    decor: (b: Builder): void => {
      // Ce que l'on moule : le canard sur l'eau, le ballon, le seau et sa pelle, un cerceau.
      b.move(-0.41, 0.04, 0.195, () => b.turn(0.55, () => duck(b, 1.15)));
      b.move(-0.27, 0.115, 0.5, () => b.roll(0.4, () => b.pitch(0.3, () => {
        const ball: Flat[] = [-1, -0.75, -0.3, 0.3, 0.75, 1].map((q): Flat => [0.09 * Math.cos(Math.asin(q)), q * 0.09]);
        gored(b, ball, 12, (i) => ((i >> 1) % 3 === 1 ? team(b, 0) : void b.use((i >> 1) % 3 ? '#4fa8d8' : '#ffffff', { vary: 0, snow: 0.3 })));
      })));
      b.move(-0.44, 0.024, 0.46, () => pail(b, '#4fb8a4', SAND));
      b.move(-0.52, 0.03, 0.36, () => b.turn(0.5, () => b.pitch(-0.5, () => { b.use('#f2705e', { vary: 0, snow: 0.2 }).tube([[0, 0, 0], [0, 0.13, 0]], 0.0075, 5); b.slab([[-0.026, -0.055], [0.026, -0.055], [0.031, 0.01], [-0.031, 0.01]], 0.007); b.tube([[-0.024, 0.13, 0], [0.024, 0.13, 0]], 0.0075, 4); })));
      buoy(b, 0.52, 0.035, 0.12, 0.72, -0.14);
      gull(b, [0.42, deckY + 0.088, 0.075], 0.7, 0.8);
      starfish(b, 0.03, 0.034, 0.62, 0.042);
    },
  };
})();

/** Le verre de mer, du fond de l'eau à l'écume : aigue-marine, algue, ciel, lilas. */
const SEAGLASS = [['#2fa79f', '#c9f7ee'], ['#4fae86', '#d8f7dc'], ['#4d9ccf', '#d9f0fd'], ['#8f7fd0', '#ece2fc']] as const;
/** Un prisme taillé, debout sur son pied : `n` pans, plus clair en montant, une arête de lumière un pan sur deux. */
function prism(b: Builder, r: number, h: number, n: 4 | 5 | 8, tone: number, spin = 0): void {
  const [deep, clear] = SEAGLASS[tone % 4];
  const rows: ReadonlyArray<readonly [number, number, number]> = n === 8 ? [[0.86, 0, 0], [1, 0.3, 0.25], [1, 0.55, 0.5], [0.94, 0.78, 0.78], [0.52, 0.92, 1], [0, 1, 1]] : [[0.88, 0, 0.05], [1, 0.36, 0.35], [0.96, 0.72, 0.7], [0, 1, 1]];
  const at = (k: number, j: number): Vec3 => { const a = spin + (k / n) * TAU; const [f, y] = rows[j]; return [Math.sin(a) * r * f + r * 0.16 * y, y * h, Math.cos(a) * r * f]; };
  b.use(deep, { glow: 2, vary: 0, snow: 0 }).face([...Array(n)].map((_, k) => at(n - 1 - k, 0)));
  for (let j = 1; j < rows.length; j++) for (let k = 0; k < n; k++) {
    const f = clamp((rows[j - 1][2] + rows[j][2]) / 2 + [0.16, -0.14, 0.05, -0.05][k % 4], 0, 1);
    b.use(mix(deep, clear, f), { glow: j === 1 ? 2 : 3, vary: 0.015, snow: j < 3 ? 0 : 0.2 });
    const quad = [at(k, j - 1), at(k + 1, j - 1), at(k + 1, j), at(k, j)];
    b.face(rows[j][0] ? quad : quad.slice(0, 3));
    // L'éclat : une facette plus étroite, presque blanche, au milieu du pan.
    if (k % 2 === 0 && rows[j][0] && j > 1 && r > 0.04) { const m = (u: number, q: number): Vec3 => { const p = along(at(k, q), at(k + 1, q), u); const l = 0.002 / r; return [p[0] * (1 + l) , p[1], p[2] * (1 + l)]; }; b.use(mix(clear, '#ffffff', 0.7), { glow: 3, vary: 0, snow: 0 }).face([m(0.16, j - 1), m(0.34, j - 1), m(0.34, j), m(0.16, j)]); }
  }
}

/** Étoiles : la cristallerie ; la lanterne d'Aristote d'un oursin, cinq mâchoires de nacre, et ses piquants sont les prismes qui poussent. */
const factory6 = (() => {
  const [cz, half] = [-0.15, 0.37];
  const line: Flat[] = [[0.405, 0.05], [0.432, 0.2], [0.425, 0.36], [0.385, 0.52], [0.315, 0.66], [0.235, 0.77], [0.19, 0.84]];
  const side = (v: number): Flat => { const q = clamp(v, 0, 1) * (line.length - 1); const k = Math.min(line.length - 2, Math.floor(q)); return [lerp(line[k][0], line[k + 1][0], q - k), lerp(line[k][1], line[k + 1][1], q - k)]; };
  /** Une mâchoire : une côte de l'oursin, bombée, plus étroite en haut. */
  const jaw = (k: number): Spot => (u, v) => { const [r, y] = side(v); const q = u * 2 - 1; const w = half * (k === 0 ? 1.08 : 0.92) * (1 - 0.18 * clamp(v, 0, 1) ** 2); return ring((k / 5) * TAU + q * w, r * (1 + 0.05 * (1 - q * q)), y); };
  const gold = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 });
  return {
    seed: 3046,
    base: (b: Builder): void => {
      beach(b, (a) => 0.705 + 0.012 * Math.sin(a * 4 + 1), { tufts: 6, bits: 6, clear: (a) => Math.cos(a) > 0.93 });
      b.move(0, 0, cz, () => {
        nacre(b, '#f4e7dc');
        b.lathe([[0.505, -0.2], [0.505, 0.038], [0.49, 0.054], [0.4, 0.056]], 30);
        gold(b);
        b.lathe([[0.482, 0.054], [0.476, 0.061], [0.464, 0.061], [0.458, 0.055]], 28);
        // Le bain où naissent les prismes : il éclaire le dedans.
        b.use('#8ff0e2', { glow: 2, vary: 0, snow: 0 }).lathe([[0.4, 0.056], [0.3, 0.06]], 25);
        b.use('#5fd8cc', { glow: 2, vary: 0, snow: 0 }).lathe([[0.3, 0.06], [0, 0.062]], 25);
        for (let k = 0; k < 8; k++) { const a = 0.95 + k * 0.62; coral(b, ring(a, 0.5, -0.03), [Math.sin(a) * 0.7, 1, Math.cos(a) * 0.6], 0.05, 0.02, 1, k % 2 ? CORAL : '#e8b4c8'); }
      });
      // Deux marches de nacre devant la porte.
      for (let k = 0; k < 2; k++) { nacre(b, SHELLS[3]); b.move(0, 0.045 - k * 0.014, 0.4 + k * 0.075, () => b.size(1.4, 1, 0.55, () => b.lathe([[0.08, -0.05], [0.098 - k * 0.008, -0.004], [0.09 - k * 0.008, 0.005], [0, 0.007]], 13))); }
    },
    walls: (b: Builder) => b.move(0, 0, cz, () => {
      for (let k = 0; k < 5; k++) {
        const s = jaw(k);
        shell(b, s, 6, 9, 0.026, (i, j) => (j === 5 || j === 6 ? (i % 2 ? cream(b, 0) : team(b, 0)) : nacre(b, mix(i % 2 ? '#dcc6ec' : BLUSHED, NACRE, 0.15 + j * 0.07))), (i, j) => nacre(b, mix('#bfeee6', NACRE, j * 0.1 + (i % 2) * 0.1)), () => gold(b));
        // Les tubercules, en deux rangs de perles.
        for (const v of [0.12, 0.28, 0.44, 0.9]) for (const u of [0.17, 0.83]) { if (k === 0 && v < 0.4) continue; b.use(NACRE, { glow: 1, vary: 0, snow: 0.4 }).move(...over(s, u, v, 0.006), () => b.ball(0.02 - v * 0.006, 0.02 - v * 0.006, 0.02 - v * 0.006, { detail: 0 })); }
        // La dent d'or, au bout, qui taille le grand prisme.
        about(b, (k / 5) * TAU, 0.2, () => b.move(0, 0.835, 0, () => { gold(b); b.face([[-0.045, 0, 0.012], [0.045, 0, 0.012], [0, 0.115, -0.066]]).face([[0.045, 0, 0.012], [0, -0.01, -0.03], [0, 0.115, -0.066]]).face([[0, -0.01, -0.03], [-0.045, 0, 0.012], [0, 0.115, -0.066]]); }));
      }
      b.move(0, 0.056, 0.408, () => roundDoor(b, 0.105, { frame: NACRE, sill: SHELLS[3], step: 0.09, deep: 0.05, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.097, 0.14), 0.008);
        b.move(0, 0.105, 0.009, () => b.pitch(Math.PI / 2, () => { gold(b); b.lathe([[0.04, 0], [0.04, 0.008], [0.03, 0.01]], 12); b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.031, 0.006], [0, 0.018]], 8); }));
      } }));
    }),
    roof: (b: Builder) => b.move(0, 0, cz, () => {
      // Le grand prisme à huit pans, par l'ouverture du sommet ; deux jumeaux l'accompagnent.
      prism(b, 0.128, 1.29, 8, 0, 0.2);
      upright(b, [-0.09, 0.06, 0.02], [-0.19, 1.08, 0.05], () => prism(b, 0.062, 1.05, 5, 2));
      upright(b, [0.08, 0.06, -0.07], [0.17, 1.0, -0.17], () => prism(b, 0.056, 0.98, 4, 3));
      // Les piquants : entre deux mâchoires, un prisme jaillit, ses petits au pied.
      for (let k = 0; k < 5; k++) {
        const a = ((k + 0.5) / 5) * TAU;
        const out = ring(a, 0.6 + (k % 2) * 0.05, 0.98 - (k % 3) * 0.06);
        upright(b, ring(a, 0.12, 0.06), out, () => prism(b, 0.08 - (k % 3) * 0.006, 0.86 - (k % 3) * 0.05, k % 2 ? 4 : 5, [0, 1, 2, 0, 3][k], k));
        for (const [da, r, h, t] of [[-0.19, 0.34, 0.25, 1], [0.2, 0.36, 0.2, 2], [0.03, 0.42, 0.13, 0]] as const) upright(b, ring(a + da, r, 0.035), ring(a + da * 1.5, r + h * 0.45, 0.05 + h), () => prism(b, h * 0.17, h * 1.1, da > 0.1 ? 4 : 5, t + k, k + r));
      }
    }),
    trade: (b: Builder): void => {
      // La pouponnière : trois coquilles pleines d'eau, le même prisme de plus en plus grand.
      for (const [x, z, s, h, yaw] of [[0.24, 0.53, 0.075, 0.07, 0.4], [0.41, 0.42, 0.088, 0.15, 0.75], [0.545, 0.25, 0.1, 0.26, 1.1]] as const) b.move(x, 0.05, z, () => b.turn(yaw, () => {
        shell(b, (u, v) => { const [p, q] = [u * TAU, 0.25 + 0.75 * clamp(v, 0, 1.02)]; const w = 1 + 0.05 * Math.cos(p * 9) * q; return [Math.sin(p) * s * q * w, -0.03 + 0.055 * q * q, Math.cos(p) * s * q * w]; }, 18, 2, 0.007, () => nacre(b, BLUSHED), (i) => nacre(b, i % 2 ? NACRE : '#f8e3da'), () => gold(b));
        b.use('#7fe3d8', { glow: 2, vary: 0, snow: 0 }).lathe([[s * 0.86, 0.008], [0, 0.011]], 14);
        prism(b, h * 0.2 + 0.006, h, 5, 0, 0.3);
        for (const q of [-1, 1]) if (h > 0.1) upright(b, [q * s * 0.36, 0, 0.01], [q * s * 0.75, h * 0.4, 0.02], () => prism(b, h * 0.09 + 0.004, h * 0.42, 4, q > 0 ? 1 : 2));
      }));
      // Le prisme fini, à trois faces, couché dans ses berceaux de nacre ; une sangle au joueur.
      b.move(-0.395, 0.03, 0.34, () => b.turn(1.2, () => {
        const [half, deep] = [0.188, 0.087];
        for (const z of [-0.12, 0.12]) { nacre(b, BLUSHED); b.move(0, 0.02, z, () => b.box(0.216, 0.05, 0.05)); for (const q of [-1, 1]) b.move(q * 0.098, 0.052, z, () => b.box(0.02, 0.05, 0.05)); }
        const tri = (f: number, z: number): Vec3[] => [[deep, 0], [0, 0.166], [-deep, 0]].map(([x, y]): Vec3 => [x * f, 0.047 + 0.055 * (1 - f) + y * f, z]);
        const [a, c] = [tri(1, half), tri(1, -half)];
        const glass = (f: number): void => void b.use(mix('#7fd6e2', '#f1fffd', f), { glow: 3, vary: 0, snow: 0.2 });
        // Chaque face longue : trois bandes, de plus en plus claires, et un reflet qui la traverse.
        for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) {
          const m = (k + 1) % 3;
          const at = (z: number, u: number): Vec3 => along(along(c[k], a[k], z), along(c[m], a[m], z), u);
          glass([0.55, 0.12, 0][k] + j * 0.17);
          b.face([at(1, j / 3), at(0, j / 3), at(0, (j + 1) / 3), at(1, (j + 1) / 3)]);
        }
        // Les deux bouts, taillés en pointe basse.
        for (const q of [1, -1]) { const e = q > 0 ? a : c; const tip: Vec3 = [0, 0.102, q * (half + 0.035)]; for (let k = 0; k < 3; k++) { glass([0.95, 0.35, 0.65][k]); const f = [e[k], e[(k + 1) % 3], tip]; b.face(q > 0 ? f : f.reverse()); } }
        const [s, t] = [tri(1.05, 0.02), tri(1.05, -0.02)];
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        for (let k = 0; k < 2; k++) b.face([s[k], t[k], t[k + 1], s[k + 1]]);
      }));
      // Il rend la lumière en couleurs, sur le sable.
      const [from, hues] = [[-0.36, 0.45] as Flat, ['#f2897f', '#f7b267', '#f7e07a', '#93dba0', '#7fc4ee', '#b79be6']];
      hues.forEach((c, k) => { const ray = (q: number, l: number): Vec3 => { const w = lerp(0.35, 1.3, q / 6); const reach = l * lerp(0.17, 0.29, q / 6); return [from[0] + Math.sin(w) * reach, 0.0385 - l * 0.005, from[1] + Math.cos(w) * reach]; }; b.use(c, { glow: 1, vary: 0, snow: 0.2 }).face([ray(k, 0.12), ray(k, 1), ray(k + 1, 1), ray(k + 1, 0.12)]); });
    },
    decor: (b: Builder): void => {
      // Le verre que la mer a poli, semé sur la grève.
      for (let k = 0; k < 16; k++) { const a = -2.6 + k * 0.345; if (Math.abs(a) < 0.5) continue; const p = ring(a, 0.61 + (k % 3) * 0.022, 0.03); b.use(mix(SEAGLASS[k % 4][0], SEAGLASS[k % 4][1], 0.45), { glow: 3, vary: 0.05, snow: 0.2 }); b.move(p[0], p[1], p[2], () => b.turn(k * 1.7, () => b.lathe([[0.022, -0.006], [0.019, 0.013], [0, 0.017]], k % 2 ? 5 : 4, { smooth: false, rough: 0.14 }))); }
      drumlet(b, -0.6, 0.026, 0.04, 1.05, true);
      drumlet(b, -0.57, 0.12, 0.05, 0.8);
      for (const [x, z, r] of [[0.02, 0.645, 0.024], [0.1, 0.635, 0.018]]) pearl(b, x, 0.03 + r * 0.6, z, r, x > 0);
      starfish(b, 0.37, 0.034, 0.56, 0.045, '#f0b06a');
    },
  };
})();

// ------------------------------------------------------------ noms

export const COAST_AGES = landed('coast', {
  'make:hut@2': hut2,
  'make:hut@3': hut3,
  'make:hut@4': hut4,
  'make:hut@5': hut5,
  'make:hut@6': hut6,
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
});
