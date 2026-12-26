import {
  agave, AMBER, AQUA, arch, ASHLAR, awning, bar, blocks, blooms, box, BRICK, bricks, BRONZE, bronzeShield, ceramic, CERAMIC, CHROME, CLAYTILE, clock, COPPER, DARK, disc, DRESSED, drum, framed,
  frieze, gaslight, GLASS, GOLD, hall, halo, hearthstone, honey, HONEY, IRON, KILN, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, pans, PATINA, petal, plate, quoins, round, roundDoor,
  roundShield, sash, SEA, sheer, shell, SHELLAC, slopes, starburst, TEAK, TERRAZZO, tiles, timber, vault, walls, type Craft, type Flat, type Skin,
} from '../epochs.ts';
import {
  along, away, axe, basket, BONE, CLAY, cloth, collar, cream, CREAM, crown, drape, firepit, hanging, heap, HEARTH_FIRE, hoop, jar, ladder, normal, over, pennon, pile, pole, ring, ROPE, size,
  TAU, team, upright, wattle, WHITE, type Spot,
} from '../buildings.ts';
import { barrel, WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { clamp, cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix } from '../lib/engine/mesh.ts';
import { landed } from './plans.ts';
import { arc, bullseye, teeth } from './arms.ts';

/**
 * Le marais, du bronze (2) aux étoiles (6). L'eau est sous chaque bâtiment ; ce qui change, c'est la façon de tenir au-dessus :
 * pieux de chêne cerclés de bronze, charpentes sur pilotis et ponts bossus, coques rivetées sur pieux de fonte, flotteurs pastel,
 * nénuphars de céramique. Façade vers +z, mêmes mesures que la prairie.
 */

// ------------------------------------------------------------ outils

type Reach = (a: number) => number;
const LEVEL = 0.034;
const both = (draw: (s: number) => void): void => { for (const s of [-1, 1]) draw(s); };
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
/** Au bord d'un cercle, tourné vers dehors. */
const around = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
const shore = (r: number, spin = 1): Reach => (a) => r + 0.015 * Math.sin(a * 3 + spin) + 0.007 * Math.sin(a * 5 + spin * 2);
const metal = (b: Builder, color: string): void => void b.use(color, { glow: 1, vary: 0.02, snow: 0.2 });
const lit = (b: Builder, color: string, glow: 1 | 2 | 3 = 2): void => void b.use(color, { glow, vary: 0, snow: 0 });
const striped = (b: Builder, sway = 0) => (i: number): void => (i % 2 ? cream(b, sway) : team(b, sway));

// ------------------------------------------------- l'eau et ses bords

/** L'eau de chaque âge : le fond, le bord, puis la rive, du dedans vers dehors (part du rayon, hauteur, couleur). */
const WATERS: Record<number, { deep: string; pale: string; ride: string; bank: ReadonlyArray<readonly [number, number, string]> }> = {
  2: { deep: '#2c4a2a', pale: '#54783a', ride: '#c3dcc0', bank: [[0.93, 0.05, '#5a4a35'], [1, -0.03, '#6f713e']] },
  3: { deep: '#25514c', pale: '#4b8468', ride: '#cfe6d2', bank: [[0.935, 0.052, '#665c3c'], [1, -0.03, '#7f8a45']] },
  4: { deep: '#27474c', pale: '#456f6a', ride: '#c4d8d6', bank: [[0.93, 0.056, '#4d585c'], [0.968, 0.056, '#a89c88'], [0.985, 0.0, '#8d8272']] },
  5: { deep: '#2f97a6', pale: '#62c8c4', ride: '#effffb', bank: [[0.925, 0.056, '#d5c7a8'], [0.972, 0.056, '#fbf1dd'], [0.988, 0.0, '#e2d6bd']] },
  6: { deep: '#3faeb0', pale: '#8fe4d6', ride: '#f4fffb', bank: [[0.92, 0.05, '#cfe0c6'], [0.965, 0.062, '#f8f1e6'], [0.99, 0.0, '#ecd9c6']] },
};
/** Une nappe d'eau dans sa rive : sous chaque bâtiment, et presque jusqu'au bord. */
function basin(b: Builder, age: number, reach: Reach, ripples = 7): void {
  const { deep, pale, ride, bank } = WATERS[age];
  const n = 28;
  const at = (k: number, f: number, y: number): Vec3 => { const a = ((k % n) / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const wave = (k: number): number => 0.6 + 0.07 * Math.sin(((k % n) / n) * TAU * 3 + age);
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0.905, LEVEL - 0.012, bank[0][2]], ...bank, [0.985, -0.3, mix(bank[bank.length - 1][2], '#3d3429', 0.45)]];
  for (let k = 0; k < n; k++) {
    b.use(deep, { glow: 1, vary: 0.02, snow: 0 }).face([at(k, wave(k), LEVEL), at(k + 1, wave(k + 1), LEVEL), [0, LEVEL, 0]]);
    b.use(pale, { glow: 1, vary: 0.03, snow: 0 }).face([at(k, 0.915, LEVEL), at(k + 1, 0.915, LEVEL), at(k + 1, wave(k + 1), LEVEL), at(k, wave(k), LEVEL)]);
    for (let r = 1; r < rows.length; r++) b.use(rows[r][2], { vary: 0.035, snow: 0.8 }).face([at(k, rows[r][0], rows[r][1]), at(k + 1, rows[r][0], rows[r][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k, rows[r - 1][0], rows[r - 1][1])]);
  }
  for (let k = 0; k < ripples; k++) {
    const [a, l, w] = [((k + b.random() * 0.6) / ripples) * TAU, 0.04 + b.random() * 0.05, 0.005 + b.random() * 0.003];
    const r = reach(a) * (0.72 + b.random() * 0.14);
    b.use(ride, { glow: 1, vary: 0.04, snow: 0 }).move(Math.sin(a) * r, LEVEL + 0.003, Math.cos(a) * r, () => b.turn(a, () => b.face([[-l, 0, 0], [0, 0, w], [l, 0, 0], [0, 0, -w]])));
  }
}
/** Une touffe de joncs, ses massettes brunes. */
export function rush(b: Builder, x: number, z: number, s = 1, heads = 1): void {
  const r = b.random;
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + r();
    b.use(k % 3 ? '#7f9448' : '#a9b35e', { vary: 0.1, sway: 0.1, snow: 0.4 }).blade([x + Math.cos(a) * 0.02, 0, z + Math.sin(a) * 0.02], [Math.cos(a) * 0.28, 1, Math.sin(a) * 0.28], (0.17 + r() * 0.12) * s, 0.027 * s, [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]);
  }
  for (let k = 0; k < heads; k++) {
    const [dx, dz, h] = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06, (0.24 + r() * 0.07) * s];
    b.use('#a3ad5c', { sway: 0.1, snow: 0.3 }).tube([[x + dx, 0, z + dz], [x + dx * 1.6, h, z + dz * 1.6]], 0.005, 3);
    b.use('#7c4a2a', { sway: 0.1, snow: 0.4 }).tube([[x + dx * 1.5, h * 0.86, z + dz * 1.5], [x + dx * 1.62, h * 1.1, z + dz * 1.62]], [0.014, 0.011], 5);
  }
}
/** Des feuilles de nénuphar, une fleur. */
export function pads(b: Builder, x: number, z: number, n = 3, flower = '', y = LEVEL): void {
  for (let k = 0; k < n; k++) {
    const [a, s] = [k * 2.3 + x * 9, 0.034 + b.random() * 0.014];
    b.use(k % 2 ? '#6f9c4c' : '#87b058', { vary: 0.08, snow: 0.3 }).move(x + Math.cos(a) * 0.05, y + 0.005 + k * 0.0015, z + Math.sin(a) * 0.05, () => b.lathe([[s, 0], [0, 0.005]], 7, { smooth: false }));
  }
  if (flower) for (let k = 0; k < 6; k++) b.use(flower, { snow: 0 }).blade([x, y + 0.01, z], [Math.cos(k * 1.05), 0.9, Math.sin(k * 1.05)], 0.038, 0.022, [0, 1, 0], 1, 0);
}
/** Un poisson, le long de x, la tête vers +x. */
export function fish(b: Builder, s = 1, color = '#a9c6d3', glow: 0 | 1 | 3 = 0): void {
  b.use(color, { vary: 0.06, snow: 0.1, glow }).ball(0.055 * s, 0.026 * s, 0.018 * s, { detail: 0 });
  b.move(-0.058 * s, 0, 0, () => b.face([[0.012 * s, 0, 0], [-0.026 * s, 0.024 * s, 0], [-0.026 * s, -0.024 * s, 0]]).face([[-0.026 * s, -0.024 * s, 0], [-0.026 * s, 0.024 * s, 0], [0.012 * s, 0, 0]]));
}
/** Un poisson vu dans l'eau : une ombre claire à la surface. */
const carp = (b: Builder, x: number, z: number, yaw: number, s = 1, color = '#e8823a', y = LEVEL + 0.004): void => void b.move(x, y, z, () => b.turn(yaw, () => b.size(1, 0.25, 1, () => b.pitch(Math.PI / 2, () => fish(b, s, color)))));
/** Un canard sur l'eau, le bec vers +x. */
function duck(b: Builder, x: number, z: number, yaw: number, drake = true, s = 1, y = LEVEL): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use(drake ? '#d8cdb8' : '#b08a5c', { vary: 0.05, snow: 0.3 }).move(0, 0.022, 0, () => b.ball(0.07, 0.038, 0.042, { detail: 0 }));
    b.use(drake ? '#3a3a40' : '#7a5836', { snow: 0.3 }).tube([[-0.05, 0.035, 0], [-0.095, 0.062, 0]], [0.02, 0.004], 4);
    b.use(drake ? '#2f7d53' : '#a07846', { vary: 0.03, snow: 0.3 }).move(0.062, 0.085, 0, () => b.ball(0.027, 0.027, 0.025, { detail: 0 }));
    b.use(CREAM, { snow: 0 }).tube([[0.05, 0.045, 0], [0.06, 0.066, 0.002]], 0.02, 5);
    b.use('#eeb03c', { snow: 0 }).move(0.094, 0.08, 0, () => b.box(0.032, 0.011, 0.022, { bevel: 0, middle: true }));
  })));
}

// ------------------------------------------------- planchers et ponts

export const OAKEN = ['#5d4d3b', '#6b5742', '#4d3f31'] as const;
const DECKS: Record<number, readonly string[]> = {
  2: ['#a5865a', '#8f7248', '#b79869'],
  3: ['#8d7250', '#7a6144', '#a0845e'],
  4: ['#8b8378', '#7b746b', '#9a9285'],
  5: ['#c98f58', '#bb8149', '#d59d68'],
  6: ['#e6c9a0', '#d9b88b', '#efd7b3'],
};
/** Des planches couchées le long de x, de `z0` à `z1` ; `span` donne le début et la fin de chacune. */
export function boards(b: Builder, y: number, z0: number, z1: number, span: (z: number) => Flat, tones: readonly string[], step = 0.085, thick = 0.028): void {
  const n = Math.max(1, Math.round((z1 - z0) / step));
  const w = (z1 - z0) / n;
  for (let k = 0; k < n; k++) {
    const z = z0 + (k + 0.5) * w;
    const [x0, x1] = span(z);
    b.use(tones[(k * 2) % 3], { vary: 0.07, snow: 0.9 }).move((x0 + x1) / 2, y - thick + b.random() * 0.004, z, () => b.box(x1 - x0 + (b.random() - 0.5) * 0.02, thick, w * 0.9, { bevel: 0 }));
  }
}
const disk = (r: number, x = 0, z0 = 0, rz = r) => (z: number): Flat => { const w = Math.sqrt(Math.max(0.02, 1 - ((z - z0) / rz) ** 2)) * r; return [x - w, x + w]; };
/** Un plancher en couronne, pour le champ : on y travaille à trois. */
function ringway(b: Builder, r0: number, r1: number, y: number, n: number, tones: readonly string[], u0 = 0, u1 = 1): void {
  for (let k = 0; k < n; k++) {
    const [p, q] = [lerp(u0, u1, (k + 0.05) / n), lerp(u0, u1, (k + 0.95) / n)];
    const [j, h] = [(b.random() - 0.5) * 0.02, y + b.random() * 0.005];
    const c = [polar(p, r1 + j, h), polar(q, r1 + j, h), polar(q, r0 + j, h), polar(p, r0 + j, h)];
    const low = c.map(([x, , z]): Vec3 => [x, h - 0.03, z]);
    b.use(tones[(k * 2) % 3], { vary: 0.07, snow: 0.9 }).face(c);
    for (let e = 0; e < 4; e++) b.face([low[e], low[(e + 1) % 4], c[(e + 1) % 4], c[e]], 0.85);
  }
}
/** Une passerelle, droite ou bossue (`rise`), ses deux longerons et sa main courante. */
function bridge(b: Builder, from: Vec3, to: Vec3, w: number, o: { tones: readonly string[]; beam: () => void; rise?: number; rail?: number; post?: () => void; hand?: () => void; step?: number }): void {
  const { tones, beam, rise = 0, rail = 0, post = beam, hand = post, step = 0.06 } = o;
  const dir = unit(sub(to, from));
  const side = unit(cross([0, 1, 0], dir));
  const far = size(sub(to, from));
  const at = (f: number, s: number, y = 0): Vec3 => { const p = along(from, to, f); return [p[0] + side[0] * s, p[1] + y + Math.sin(clamp(f, 0, 1) * Math.PI) * rise, p[2] + side[2] * s]; };
  const m = rise ? 6 : 1;
  both((s) => { beam(); b.tube(seq(m).map((f) => at(f, s * w * 0.42, -0.03)), 0.017, 4); });
  const n = Math.round(far / step);
  for (let k = 0; k < n; k++) {
    const [p, q] = [at((k + 0.06) / n, 0), at((k + 0.94) / n, 0)];
    b.use(tones[(k * 2) % 3], { vary: 0.08, snow: 0.9 });
    bar(b, p, q, w * (0.97 + b.random() * 0.06), 0.02, side);
  }
  if (rail) both((s) => {
    const fs = rise ? [0.04, 0.35, 0.65, 0.96] : [0.05, 0.5, 0.95];
    for (const f of fs) { post(); b.tube([at(f, s * w * 0.52, -0.08), at(f, s * w * 0.52, rail)], 0.013, 5); }
    hand();
    b.tube(seq(m * 2).map((f) => at(lerp(0.04, 0.96, f), s * w * 0.52, rail - 0.012)), 0.011, 4);
  });
}
/** Une pirogue, la proue vers +x, le fond en y = 0 ; `blunt` lui coupe l'arrière. */
function canoe(b: Builder, long: number, wide: number, high: number, o: { out?: string; inside?: string; rim?: string; band?: boolean; blunt?: boolean; sheer?: number; glow?: 0 | 1 } = {}): void {
  const { out = '#6f5334', inside = '#9a7648', rim = '#a9855a', band = false, blunt = false, sheer = 0.5, glow = 0 } = o;
  const n = 8;
  const qs = [-1, -0.6, 0.6, 1];
  const spot = (i: number, q: number, k: number): Vec3 => {
    const f = i / n;
    const e = 2 * f - 1;
    const w = wide * 0.5 * (blunt && e < 0 ? 0.86 + 0.14 * (1 + e) : Math.sin(Math.PI * (0.05 + 0.9 * f)) ** 0.6) * k;
    const keel = blunt && e < 0 ? 0 : Math.abs(e) ** 5 * high * 0.5;
    const top = high * (1 + sheer * (blunt && e < 0 ? 0.2 : 1) * e ** 4);
    const y = Math.abs(q) === 1 ? top : keel + (k < 1 ? high * 0.22 : 0);
    return [(f - 0.5) * long * (k < 1 ? 0.95 : 1), y, w * (Math.abs(q) === 1 ? 1 : 0.72) * Math.sign(q)];
  };
  const [skin, well] = [1, 0.8].map((k) => seq(n).map((f) => qs.map((q) => spot(f * n, q, k))));
  for (let i = 1; i <= n; i++) for (let j = 1; j < 4; j++) {
    if (band && j !== 2 && i % 2) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }); else b.use(out, { vary: 0.05, snow: 0.2, glow });
    b.face([skin[i - 1][j - 1], skin[i][j - 1], skin[i][j], skin[i - 1][j]]);
    b.use(inside, { vary: 0.06, snow: 0.6 }).face([well[i - 1][j], well[i][j], well[i][j - 1], well[i - 1][j - 1]]);
    if (j !== 2) { const lip = [skin[i - 1][j === 1 ? 0 : 3], well[i - 1][j === 1 ? 0 : 3], well[i][j === 1 ? 0 : 3], skin[i][j === 1 ? 0 : 3]]; b.use(rim, { vary: 0.04, snow: 0.7 }).face(j === 1 ? lip.reverse() : lip); }
  }
  b.use(out, { vary: 0.03, snow: 0.3, glow }).face([...skin[0]]).face([...skin[n]].reverse());
  b.use(rim, { vary: 0.04, snow: 0.7 }).face([skin[0][0], skin[0][3], well[0][3], well[0][0]]).face([skin[n][3], skin[n][0], well[n][0], well[n][3]]);
}
/** Une pagaie ou une perche posée en travers. */
const paddle = (b: Builder, from: Vec3, to: Vec3, color = '#c79a66'): void => {
  b.use(color, { vary: 0.05, snow: 0.3 }).tube([from, to], 0.008, 4);
  upright(b, to, along(from, to, 2), () => b.slab([[-0.012, -0.02], [0.012, -0.02], [0.028, 0.03], [0.02, 0.1], [-0.02, 0.1], [-0.028, 0.03]], 0.01));
};
/** Le héron du marais, dressé sur un brochet : le même totem à tous les âges, face à +z. */
function wader(b: Builder): void {
  b.use('#75824a', { vary: 0.03, snow: 0.3 }).lathe([[0.05, -0.2], [0.06, 0.02], [0.084, 0.18], [0.086, 0.34], [0.064, 0.48]], 9);
  b.use('#e6dfae', { vary: 0.03, snow: 0.2 }).move(0, 0, 0.022, () => b.lathe([[0.046, 0.04], [0.074, 0.18], [0.077, 0.33], [0.055, 0.46]], 7));
  b.use(WHITE, { tint: 1, vary: 0.02 }).lathe([[0.066, 0.06], [0.088, 0.068], [0.092, 0.108], [0.08, 0.116]], 9);
  both((s) => {
    b.use('#b5713e', { vary: 0.05, snow: 0.3 }).move(s * 0.08, 0.24, 0.01, () => b.roll(s * 0.5, () => b.box(0.075, 0.07, 0.014, { bevel: 0, middle: true, taper: 0.6 })));
    b.use('#75824a', { vary: 0.03, snow: 0.3 }).tube([[0, 0.46, s * 0.026], [0, 0.56, s * 0.05], [0, 0.65, s * 0.06]], [0.053, 0.04, 0.014], 6);
    b.use(BONE, { snow: 0 }).move(s * 0.054, 0.5, 0.045, () => b.ball(0.021, 0.023, 0.017, { detail: 0 }));
    b.use('#2a1c16', { snow: 0 }).move(s * 0.06, 0.502, 0.058, () => b.ball(0.009, 0.011, 0.008, { detail: 0 }));
    b.use('#d9a441', { snow: 0 }).tube([[s * 0.02, 0.6, 0], [s * 0.022, 0.8, -0.01], [s * 0.018, 0.87, 0]], 0.0085, 4);
  });
  b.use('#463a2d', { snow: 0.2 }).tube([[0, 0.45, 0], [0, 0.7, 0]], 0.018, 5);
  b.move(0, 0.91, -0.02, () => b.pitch(0.5, () => { b.use('#dfe5e6', { vary: 0.02, snow: 0.5 }).ball(0.062, 0.065, 0.115, { detail: 1 }); }));
  b.use('#eef1ee', { vary: 0.02, snow: 0.4 }).tube([[0, 0.93, 0.06], [0, 0.985, 0.105], [0, 1.05, 0.085], [0, 1.11, 0.07]], [0.036, 0.026, 0.021, 0.024], 6);
  b.move(0, 1.13, 0.085, () => b.ball(0.034, 0.032, 0.046, { detail: 0 }));
  b.use('#eeb03c', { snow: 0.1 }).tube([[0, 1.13, 0.11], [0, 1.105, 0.25]], [0.018, 0.003], 5);
  both((s) => {
    b.use('#2a1c16', { snow: 0 }).move(s * 0.029, 1.138, 0.1, () => b.ball(0.008, 0.009, 0.008, { detail: 0 }));
    for (let k = 0; k < 5; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.03, snow: 0.6 }).move(s * (0.075 + k * 0.038), 0.945 + k * 0.02, -0.03 - k * 0.012, () => b.roll(s * (0.2 + k * 0.13), () => b.slab([[-0.027, 0.045], [-0.025, -0.1 - k * 0.008], [0, -0.135 - k * 0.008], [0.025, -0.1 - k * 0.008], [0.027, 0.045]], 0.015)));
    b.use('#8b98a5', { vary: 0.03, snow: 0.5 }).tube([[s * 0.04, 0.94, -0.02], [s * 0.13, 1.0, -0.035], [s * 0.26, 1.03, -0.07]], [0.028, 0.024, 0.011], 5);
    b.use('#39434d', { snow: 0.2, sway: 0.02 }).blade([s * 0.012, 1.15, 0.05], [s * 0.2, 0.15, -1], 0.13, 0.026, [0, 1, 0.2]);
  });
}

// ----------------------------- bronze (2) : chêne cerclé, roseau lié

export const REED = { low: '#a39a52', high: '#e2d78c' } as const;
export const DRY = '#e0cc84';
export const RING = '#d9954a';

/** Des pieux de chêne, un cercle de bronze sous la tête, l'algue au ras de l'eau. */
function oaks(b: Builder, spots: readonly Flat[], top: number | ((k: number) => number), r = 0.034): void {
  spots.forEach(([x, z], k) => {
    const y = typeof top === 'number' ? top : top(k);
    b.use(OAKEN[k % 2], { vary: 0.07, snow: 0.4 }).move(x, 0, z, () => { b.lathe([[r * 1.1, -0.3], [r, y]], 7); b.use('#cba272', { vary: 0.05, snow: 0.6 }).lathe([[r, y], [0, y + r * 0.35]], 7); });
    metal(b, RING);
    b.move(x, y - 0.062, z, () => b.lathe([[r, -0.004], [r * 1.26, 0.002], [r * 1.26, 0.03], [r, 0.036]], 7));
    b.use('#5f6b3c', { vary: 0.1, snow: 0 }).move(x, 0, z, () => b.lathe([[r * 1.2, 0.02], [r * 1.1, 0.075]], 7));
  });
}
/** Une île de douves serrées, comme un grand baquet, sous ses cercles de bronze. */
function vat(b: Builder, x: number, z: number, rx: number, rz: number, top: number, o: { n?: number; hoops?: readonly number[]; fill?: string } = {}): void {
  const { n = 26, hoops = [top - 0.035], fill = '#8a6f4c' } = o;
  b.move(x, 0, z, () => b.size(rx, 1, rz, () => {
    b.use(OAKEN[1], { vary: 0.14, snow: 0.4 }).lathe([[1.0, -0.3], [0.985, top], [0.93, top]], n, { smooth: false, rough: 0.012 });
    b.use(fill, { vary: 0.03, snow: 0.8 }).lathe([[0.94, top - 0.006], [0, top - 0.004]], 16);
    metal(b, RING);
    for (const y of hoops) b.lathe([[1.0, y - 0.004], [1.018, y], [1.018, y + 0.024], [1.0, y + 0.028]], 24);
  }));
}
/** Une gerbe serrée qui suit un chemin dans un plan ; `axis` est perpendiculaire à ce plan. */
export function bundle(b: Builder, path: readonly Vec3[], r: number | readonly number[], axis: Vec3, n = 6, color: string = DRY, caps = true): void {
  const rows = path.map((p, k): Vec3[] => {
    const up = unit(cross(unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)])), axis));
    const q = typeof r === 'number' ? r : r[k];
    return Array.from({ length: n }, (_, s) => { const [c, d] = [Math.cos((s / n) * TAU) * q, Math.sin((s / n) * TAU) * q]; return [p[0] + axis[0] * c + up[0] * d, p[1] + axis[1] * c + up[1] * d, p[2] + axis[2] * c + up[2] * d] as Vec3; });
  });
  for (let k = 1; k < rows.length; k++) for (let s = 0; s < n; s++) b.use(color, { vary: 0.09, snow: 0.7 }).face([rows[k - 1][s], rows[k - 1][(s + 1) % n], rows[k][(s + 1) % n], rows[k][s]]);
  if (caps) { b.use(mix(color, '#fff3c4', 0.45), { snow: 0.5 }).face([...rows[0]].reverse()); b.face(rows[rows.length - 1]); }
}
/** Un cercle de bronze autour d'une gerbe, en `p`, le long de `dir`. */
export function cuff(b: Builder, p: Vec3, dir: Vec3, r: number, axis: Vec3, n = 6): void {
  const d = unit(dir);
  const up = unit(cross(d, axis));
  const at = (q: number, s: number): Vec3 => { const [c, e] = [Math.cos((s / n) * TAU) * r, Math.sin((s / n) * TAU) * r]; return [0, 1, 2].map((i) => p[i] + d[i] * q + axis[i] * c + up[i] * e) as unknown as Vec3; };
  metal(b, RING);
  for (let s = 0; s < n; s++) b.face([at(-0.015, s), at(-0.015, s + 1), at(0.015, s + 1), at(0.015, s)]);
}
/** Des bottes de roseau rang sur rang, trois poignées de tiges par botte. */
function thatch(b: Builder, roof: Spot, o: { rows: number; width?: number; thick?: number; low?: string; high?: string; u0?: number; u1?: number }): void {
  const { rows, width = 0.1, thick = 0.032, low = REED.low, high = REED.high, u0 = 0, u1 = 1 } = o;
  const r = b.random;
  const wide = (v: number): number => { let l = 0; for (let i = 0; i < 12; i++) l += size(sub(roof(lerp(u0, u1, (i + 1) / 12), v), roof(lerp(u0, u1, i / 12), v))); return l; };
  const cols = u1 - u0 > 0.999 && size(sub(roof(u0, 0), roof(u1, 0))) < 0.01 ? 10 : 4;
  for (let i = 0; i < cols; i++) for (let k = 0; k < 4; k++) {
    const quad = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([p, q]) => roof(lerp(u0, u1, p / cols), q / 4));
    b.use('#57502f', { vary: 0, snow: 0 }).face(quad);
    b.use('#6b5f3a', { vary: 0.03, snow: 0 }).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse());
  }
  for (let k = 0; k < rows; k++) {
    const v = k / rows;
    const top = Math.min(1.02, v + 1.45 / rows);
    const n = Math.max(2, Math.round(wide(v + 0.3 / rows) / width));
    for (let i = 0; i < n + (k % 2); i++) {
      const [a, c] = [Math.max(0, (i - (k % 2) * 0.5) / n), Math.min(1, (i + 1 - (k % 2) * 0.5) / n)].map((f) => lerp(u0, u1, f));
      const t = thick * (0.8 + r() * 0.4);
      const tone = mix(low, high, Math.min(1, (0.2 + v * 0.7) * (0.7 + r() * 0.6)));
      const at = (q: number, w: number, lift: number): Vec3 => over(roof, lerp(a, c, 0.02 + q * 0.96), w, lift);
      const foot = [1.35, 1.9, 1.8, 1.25].map((g, q) => at(q / 3, v - ((r() - 0.25) * 0.2) / rows, t * g));
      const head = [0.3, 0.55, 0.55, 0.3].map((g, q) => at(q / 3, top, t * g));
      const [bl, br] = [at(0, v, 0), at(1, v, 0)];
      b.use(tone, { vary: 0.06, snow: 1 });
      for (let q = 0; q < 3; q++) b.face([foot[q], foot[q + 1], head[q + 1], head[q]]);
      b.use(mix(tone, '#5f5228', 0.45), { vary: 0.05, snow: 0.3 }).face([bl, br, foot[3], foot[2], foot[1], foot[0]]);
    }
  }
}
/** Un berceau de roseau, la faîtière le long de z ; les deux bouts se relèvent (`sweep`), le faîte avance (`over`). */
interface Hull { half: number; long: number; low: number; high: number; sweep?: number; over?: number; round?: number }
const flank = (h: Hull, s: number): Spot => (u, v) => {
  const { sweep = 0.1, over: reach = 0.08, round: soft = 0.9 } = h;
  const t = s > 0 ? 1 - 2 * u : 2 * u - 1;
  const a = Math.min(v, 1.05) * Math.PI * 0.5;
  const c = Math.cos(a);
  return [s * h.half * Math.sign(c) * Math.abs(c) ** soft, h.low + (h.high - h.low) * Math.sin(a) + sweep * t * t * Math.max(0, v) ** 1.5, t * (h.long + reach * v * v)];
};
const onHull = (h: Hull, s: number, t: number, v: number, lift: number): Vec3 => over(flank(h, s), s > 0 ? (1 - t) / 2 : (t + 1) / 2, v, lift);
/** L'arche de gerbes liées qui serre le berceau, cerclée de bronze. */
function rib(b: Builder, h: Hull, t: number, lift: number, r: number, foot: number, color: string = DRY): void {
  const vs = [0.02, 0.25, 0.5, 0.75];
  const top = onHull(h, 1, t, 0.98, lift);
  const path: Vec3[] = [...vs.map((v) => onHull(h, 1, t, v, lift)), [0, top[1], top[2]], ...[...vs].reverse().map((v) => onHull(h, -1, t, v, lift))];
  path.unshift([path[0][0], foot, path[0][2]]);
  path.push([path[path.length - 1][0], foot, path[path.length - 1][2]]);
  bundle(b, path, path.map((_, k) => r * (1.15 - 0.3 * Math.sin((k / (path.length - 1)) * Math.PI))), [0, 0, 1], 5, color, false);
  for (const k of [2, 4, 6, 8]) cuff(b, path[k], sub(path[k + 1], path[k - 1]), r * 1.3, [0, 0, 1], 5);
}
/** Le boudin de roseau du faîte, cerclé, les deux bouts dressés comme des proues. */
function keel(b: Builder, h: Hull, r: number, horn = 0.12): Vec3 {
  const top = (t: number): Vec3 => { const p = flank(h, 1)((1 - t) / 2, 1); return [0, p[1] + 0.055, p[2]]; };
  const path: Vec3[] = [-1, -0.5, 0, 0.5, 1].map(top);
  both((s) => { const e = top(s); const tips: Vec3[] = [[0, e[1] + horn * 0.35, e[2] + s * horn * 0.6], [0, e[1] + horn, e[2] + s * horn * 0.85]]; if (s < 0) path.unshift(...tips.reverse()); else path.push(...tips); });
  bundle(b, path, path.map((_, k) => (k === 0 || k === path.length - 1 ? r * 0.5 : r)), [1, 0, 0], 7, '#e3cf85');
  for (let k = 1; k < path.length - 1; k++) cuff(b, path[k], sub(path[k + 1], path[k - 1]), r * 1.16, [1, 0, 0], 7);
  return path[path.length - 1];
}
/** Le berceau entier : roseau, arches, boudin de faîte. */
function reeded(b: Builder, h: Hull, o: { rows?: number; ribs?: readonly number[]; foot?: number; keel?: number; horn?: number; width?: number } = {}): Vec3 {
  const { rows = 5, ribs = [-0.94, 0, 0.94], foot = h.low - 0.05, keel: roll = 0.045, horn = 0.12, width = 0.1 } = o;
  both((s) => thatch(b, flank(h, s), { rows, width }));
  for (const t of ribs) rib(b, h, t, 0.062, 0.026, foot);
  return keel(b, h, roll, horn);
}
/** Le fond d'un berceau, fermé en `z` : des gerbes debout, deux lisses en travers. */
function reedwall(b: Builder, h: Hull, z: number, foot: number, n: number): void {
  const s = Math.sign(z);
  const web = (v: number): Vec3 => { const p = flank(h, 1)((1 - Math.abs(z) / (h.long + (h.over ?? 0.08) * v * v)) / 2, v); return [p[0] * 0.98, p[1] - 0.012, z]; };
  const head = (x: number): number => web((2 / Math.PI) * Math.acos(Math.min(1, (Math.abs(x) / (h.half * 0.98)) ** (1 / (h.round ?? 0.9)))))[1];
  for (let k = 0; k < n; k++) {
    const [x, w] = [((k + 0.5) / n - 0.5) * h.half * 1.94, (h.half * 0.97) / n];
    const [p, q] = [head(x - w), head(x + w)].map((y) => Math.max(foot + 0.03, y));
    const at = (dx: number, y: number, out: number): Vec3 => [x + dx * w * s, y, z + out * s];
    const [l, m] = s > 0 ? [p, q] : [q, p];
    b.use(k % 2 ? '#c2ab62' : '#d8c67f', { vary: 0.07, snow: 0.3 }).face([at(-1, foot, 0), at(0, foot, 0.024), at(0, (l + m) / 2 + 0.01, 0.024), at(-1, l, 0)]).face([at(0, foot, 0.024), at(1, foot, 0), at(1, m, 0), at(0, (l + m) / 2 + 0.01, 0.024)]);
  }
  for (const v of [0.3, 0.62]) { const p = web(v); b.use('#8a6236', { vary: 0.03, snow: 0.2 }).tube([[-p[0], p[1], z + s * 0.03], [p[0], p[1], z + s * 0.03]], 0.013, 4); }
}
/** Une colonne de roseaux liés, cerclée de bronze, son panache au sommet. */
function mast(b: Builder, x: number, z: number, foot: number, top: number, r = 0.036): void {
  bundle(b, [[x, foot, z], [x, lerp(foot, top, 0.5), z], [x, top - 0.05, z], [x, top, z]], [r * 1.15, r, r * 0.72, r * 1.1], [0, 0, 1], 7);
  for (const f of [0.18, 0.5, 0.8]) cuff(b, [x, lerp(foot, top, f), z], [0, 1, 0], r * (1.32 - f * 0.4), [0, 0, 1], 7);
  for (let k = 0; k < 7; k++) b.use(k % 2 ? '#efe0a0' : REED.high, { vary: 0.1, sway: 0.015, snow: 0.6 }).blade([x, top - 0.02, z], [Math.cos(k * 0.9) * 0.6, 1, Math.sin(k * 0.9) * 0.6], 0.13, 0.036, [Math.cos(k * 0.9), 0.8, Math.sin(k * 0.9)]);
}
/** Une tête de héron de bois peint au bout d'un faîte, tournée vers +x. */
export function beak(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([[-0.06, -0.05, 0], [0.01, 0.0, 0], [0.0, 0.08, 0], [0.03, 0.14, 0]], [0.042, 0.036, 0.024, 0.03], 6);
    b.move(0.04, 0.155, 0, () => b.ball(0.042, 0.034, 0.03, { detail: 0 }));
    metal(b, '#e8ad55');
    b.tube([[0.065, 0.152, 0], [0.21, 0.12, 0]], [0.02, 0.003], 5);
    b.use(CREAM, { vary: 0.03, snow: 0.5, sway: 0.01 }).blade([0.01, 0.17, 0], [-1, 0.25, 0.1], 0.12, 0.03, [0, 1, 0.3]).blade([0.01, 0.17, 0], [-1, 0.0, -0.1], 0.1, 0.03, [0, 1, -0.3]);
    both((q) => b.use(BONE, { snow: 0 }).move(0.052, 0.166, q * 0.026, () => b.ball(0.012, 0.012, 0.007, { detail: 0 })));
  });
}
/** De l'osier tressé sur une surface. */
export function weave(b: Builder, wall: Spot, nu: number, nv: number, colors: readonly string[] = ['#a87c4a', '#c79d63'], bulge = 0.012, paint?: (i: number, j: number) => boolean): void {
  const p = (i: number, j: number, lift: number): Vec3 => over(wall, i / nu, j / nv, lift);
  for (let i = 0; i < nu; i += 2) b.use('#4d3a26', { vary: 0, snow: 0 }).face([p(i, 0, -0.01), p(Math.min(nu, i + 2), 0, -0.01), p(Math.min(nu, i + 2), nv, -0.01), p(i, nv, -0.01)]);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const out = (i + j) % 2 ? bulge : -bulge * 0.3;
    if (!paint?.(i, j)) b.use(colors[(i + j) % 2], { vary: 0.07, snow: 0.25 });
    b.face([p(i, j, 0), p(i + 0.5, j, out), p(i + 0.5, j + 0.9, out), p(i, j + 0.9, 0)]).face([p(i + 0.5, j, out), p(i + 1, j, 0), p(i + 1, j + 0.9, 0), p(i + 0.5, j + 0.9, out)]);
  }
}

// ----------------- Moyen Âge (3) : charpentes sur pilotis, chaume rond

const STRAW3 = { low: '#a8945a', high: '#dccb8c' } as const;
const LIMED = '#efe3c4';
/** Des poteaux équarris sur leur dé de pierre, des croix entre voisins. */
export function trestles(b: Builder, spots: readonly Flat[], top: number, braces: ReadonlyArray<readonly [number, number]> = [], t = 0.06): void {
  for (const [x, z] of spots) {
    b.use(ASHLAR[1], { vary: 0.07, snow: 0.4 }).move(x, 0, z, () => b.lathe([[t * 1.15, -0.3], [t * 1.05, 0.05], [t * 0.7, 0.065]], 6, { smooth: false, spin: 0.3 }));
    b.use(OAK, { vary: 0.07, snow: 0.3 }).move(x, 0.04, z, () => b.box(t, top - 0.04, t, { bevel: 0 }));
  }
  b.use(OAK, { vary: 0.08, snow: 0.3 });
  for (const [i, k] of braces) {
    const [p, q] = [spots[i], spots[k]];
    bar(b, [p[0], 0.05, p[1]], [q[0], top - 0.03, q[1]], 0.026, 0.026);
    bar(b, [q[0], 0.05, q[1]], [p[0], top - 0.03, p[1]], 0.026, 0.026);
  }
}
/** Où l'on est sur un rectangle aux coins ronds : la part de chaque demi-côté, puis la normale. */
const lap = (w: number, d: number, r: number): ((u: number) => Vec3) => {
  const [lx, lz, q] = [Math.max(1e-4, w - 2 * r), Math.max(1e-4, d - 2 * r), (Math.PI * r) / 2];
  const sides: ReadonlyArray<readonly [number, (f: number) => Vec3]> = [
    [lx / 2, (f) => [f, 1, 0]], [q, (f) => [1, 1, f]], [lz, (f) => [1, 1 - 2 * f, 1]], [q, (f) => [1, -1, 1 + f]],
    [lx, (f) => [1 - 2 * f, -1, 2]], [q, (f) => [-1, -1, 2 + f]], [lz, (f) => [-1, 2 * f - 1, 3]], [q, (f) => [-1, 1, 3 + f]], [lx / 2, (f) => [f - 1, 1, 4]],
  ];
  const all = 2 * (lx + lz) + 4 * q;
  return (u) => { let s = (u - Math.floor(u)) * all; for (const [l, at] of sides) { if (s <= l) return at(s / l); s -= l; } return [0, 1, 0]; };
};
/** Un toit de chaume aux coins ronds, la faîtière le long de x ; `brows` le soulève comme un sourcil : [tour, largeur, hauteur]. */
interface Bonnet { x?: number; z?: number; w: number; d: number; round?: number; low: number; high: number; ridge?: number; brows?: ReadonlyArray<Vec3>; belly?: number; dip?: number }
export const bonnet = (o: Bonnet): Spot => {
  const { x = 0, z = 0, w, d, round: soft = Math.min(w, d) * 0.3, low, high, ridge = 0.1, brows = [], belly = 0.02, dip = 0 } = o;
  const on = lap(w, d, soft);
  return (u, v) => {
    const [tx, tz, q] = on(u);
    const a = (q * Math.PI) / 2;
    const k = Math.min(1, v);
    const open = 1 - k;
    const [hx, hz, r] = [lerp(ridge, w / 2, open), lerp(0.014, d / 2, open), lerp(0.012, soft, open)];
    const out = belly * Math.sin(Math.max(0, k) * Math.PI);
    const lift = brows.reduce((s, [c, wide, h]) => s + h * Math.exp(-((away(u, c) / wide) ** 2)) * Math.max(0, open) ** 1.5, 0);
    return [x + tx * (hx - r) + Math.sin(a) * (r + out), low + (high - low) * (k + 0.05 * Math.sin(Math.max(0, k) * Math.PI)) + lift + dip * tx * tx * k, z + tz * (hz - r) + Math.cos(a) * (r + out)];
  };
};
/** Le chaume épais, bien peigné, en `rows` marches ; la tranche du bord se voit de loin. */
export function combed(b: Builder, roof: Spot, o: { n?: number; rows?: number; thick?: number; low?: string; high?: string } = {}): void {
  const { n = 34, rows = 5, thick = 0.07, low = STRAW3.low, high = STRAW3.high } = o;
  for (let i = 0; i < n; i++) {
    const [p, q] = [i / n, (i + 1) / n];
    const [a, c, d, e] = [roof(p, 0), roof(q, 0), over(roof, q, 0.0, thick), over(roof, p, 0.0, thick)];
    b.use(mix(low, '#5e4c2a', 0.42), { vary: 0.08, snow: 0.2 }).face([a, c, d, e]);
    const [f, g] = [roof(q, 0.4), roof(p, 0.4)].map(([x, , z]): Vec3 => [x, a[1] + 0.01, z]);
    b.use('#4b3d26', { vary: 0.03, snow: 0 }).face([g, f, c, a]);
    for (let k = 0; k < rows; k++) {
      const [v0, v1] = [(k + (k ? (b.random() - 0.5) * 0.22 : 0)) / rows, (k + 1.12) / rows];
      const tone = mix(low, high, clamp(0.2 + (k / rows) * 0.5 + b.random() * 0.42, 0, 1));
      const [l, r] = [over(roof, p, v0, thick), over(roof, q, v0, thick)];
      const [l1, r1] = [over(roof, p, Math.min(1, v1), thick * 0.66), over(roof, q, Math.min(1, v1), thick * 0.66)];
      b.use(tone, { vary: 0.03, snow: 1 }).face([l, r, r1, l1]);
      if (k) b.use(mix(tone, '#5e4c2a', 0.5), { vary: 0.03, snow: 0.3 }).face([over(roof, p, v0, thick * 0.6), over(roof, q, v0, thick * 0.6), r, l]);
    }
  }
}
/** Le faîte de chaume : une selle festonnée à la couleur du joueur, ses baguettes de saule. */
function crest(b: Builder, roof: Spot, n: number, o: { v0?: number; v1?: number; thick?: number; point?: number } = {}): void {
  const { v0 = 0.56, v1 = 0.84, thick = 0.07, point = 0.11 } = o;
  const lift = thick + 0.032;
  for (let i = 0; i < n; i++) {
    const [a, m, c] = [i / n, (i + 0.5) / n, (i + 1) / n];
    const own = i % 2 === 0;
    const paint = (): void => void b.use(own ? WHITE : CREAM, { tint: own ? 1 : 0, vary: 0.03, snow: 0.8 });
    const [p, q, r, s] = [over(roof, a, v0, lift), over(roof, c, v0, lift), over(roof, c, v1, lift * 0.8), over(roof, a, v1, lift * 0.8)];
    paint();
    b.face([p, over(roof, m, v0 - point, lift), q]);
    paint();
    b.face([p, q, r, s]);
  }
  b.use('#7a5c34', { vary: 0.05, snow: 0.3 });
  hoop(b, roof, v1, 0.011, lift * 0.8 + 0.002, 0, 1, 30);
  // Le boudin de paille du faîte.
  const [p, q] = [roof(0.75, 1), roof(0.25, 1)].map(([x, y, z]): Vec3 => [x, y + thick * 0.42, z]);
  bundle(b, [[p[0] - 0.03, p[1] - 0.012, p[2]], along(p, q, 0.5), [q[0] + 0.03, q[1] - 0.012, q[2]]], 0.046, [0, 0, 1], 7, '#e6d594');
}
/** Des lattes croisées au faîte, comme des ailes de cygne. */
const swans = (b: Builder, x: number, y: number, z: number, s = 1): void => both((q) => {
  b.use(OAK, { vary: 0.05, snow: 0.6 });
  bar(b, [x - q * 0.06 * s, y - 0.07 * s, z + q * 0.012], [x + q * 0.1 * s, y + 0.13 * s, z + q * 0.012], 0.03 * s, 0.024 * s, [0, 0, 1]);
  b.use(CREAM, { vary: 0.03, snow: 0.6 }).tube([[x + q * 0.095 * s, y + 0.12 * s, z + q * 0.012], [x + q * 0.09 * s, y + 0.19 * s, z + q * 0.012], [x + q * 0.15 * s, y + 0.2 * s, z + q * 0.012]], [0.017 * s, 0.014 * s, 0.005 * s], 4);
});
/** Une grande roue sur son axe (le long de z), ses pales, ses rayons. */
export function wheel(b: Builder, r: number, d: number, o: { rim: () => void; spoke: () => void; slat: (k: number) => void; slats?: number; spokes?: number; n?: number; deep?: number }): void {
  const { rim, spoke, slat, slats = 12, spokes = 6, n = 16, deep = 0.26 } = o;
  both((s) => {
    rim();
    b.move(0, 0, (s * d) / 2, () => b.pitch(Math.PI / 2, () => b.lathe([[r * 0.8, -0.01], [r * 0.93, -0.01], [r * 0.93, 0.01], [r * 0.8, 0.01], [r * 0.8, -0.01]], n)));
    spoke();
    for (let k = 0; k < spokes; k++) b.roll((k * Math.PI) / spokes, () => b.move(0, 0, (s * d) / 2, () => b.box(0.024, r * 1.66, 0.014, { bevel: 0, middle: true })));
  });
  for (let k = 0; k < slats; k++) { slat(k); b.roll((k * TAU) / slats, () => b.move(0, r * (1 - deep / 2), 0, () => b.box(0.014, r * deep, d * 0.96, { bevel: 0, middle: true }))); }
  spoke();
  b.pitch(Math.PI / 2, () => b.lathe([[0, -d * 0.62], [0.03, -d * 0.62], [0.03, d * 0.62], [0, d * 0.62]], 8));
}
/** Quatre ailes de moulin de drainage, face à +z ; `cloths` : la toile, un lé sur deux au joueur. */
export function sails(b: Builder, r: number, wide: number, spin = 0.35): void {
  for (let k = 0; k < 4; k++) b.roll(spin + (k * TAU) / 4, () => {
    b.use(OAK, { vary: 0.05, snow: 0.4 }).move(0, 0, 0.004, () => b.box(0.022, r, 0.018, { bevel: 0 }));
    for (let j = 0; j < 4; j++) {
      const [y0, y1] = [r * lerp(0.26, 0.98, j / 4), r * lerp(0.26, 0.98, (j + 1) / 4)];
      const quad: Vec3[] = [[0.012, y0, 0.014], [wide, y0, 0.026], [wide, y1 - 0.006, 0.026], [0.012, y1 - 0.006, 0.014]];
      const paint = (): void => void (j % 2 ? cream(b, 0) : team(b, 0));
      paint();
      b.face(quad);
      paint();
      b.face([...quad].reverse(), 0.86);
    }
    b.use(OAK, { vary: 0.05, snow: 0.4 }).move(wide, r * 0.26, 0.026, () => b.box(0.01, r * 0.72, 0.012, { bevel: 0 }));
  });
  b.use('#4a4542', { snow: 0.2 }).move(0, 0, 0.02, () => b.ball(0.03, 0.03, 0.024, { detail: 0 }));
}

// ----------------- industrie (4) : pieux à vis, tôle rivetée, zinc

export const ZINC = ['#a7b6bb', '#97a8af', '#b6c3c6'] as const;
export const PLATE = '#3c5557';
const BRASS = '#d9a441';
export const RUST = '#8d5238';
/** Des pieux à vis en fonte : l'hélice au ras de l'eau, un collier, un chapiteau. */
export function screws(b: Builder, spots: readonly Flat[], top: number, r = 0.026): void {
  for (const [x, z] of spots) b.move(x, 0, z, () => {
    b.use(IRON, { vary: 0.04, snow: 0.3 }).lathe([[r, -0.3], [r, top - 0.05], [r * 1.9, top - 0.01], [r * 1.9, top]], 7);
    b.use(RUST, { vary: 0.06, snow: 0.1 }).lathe([[r, 0.03], [r * 2.7, 0.052], [r * 2.7, 0.06], [r, 0.08]], 8);
  });
}
/** Une ligne de rivets en relief, de `p` à `q`, tournés vers `out`. */
export function rivets(b: Builder, p: Vec3, q: Vec3, n: number, out: Vec3, r = 0.008): void {
  const side = unit(sub(q, p));
  const up = cross(out, side);
  for (let k = 0; k < n; k++) {
    const c = along(p, q, n > 1 ? k / (n - 1) : 0.5);
    const at = (x: number, y: number, z = 0): Vec3 => [0, 1, 2].map((i) => c[i] + side[i] * x * r + up[i] * y * r + out[i] * z * r) as unknown as Vec3;
    const tip = at(0, 0, 0.9);
    const rim = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
    for (let e = 0; e < 4; e++) b.face([rim[e], rim[(e + 1) % 4], tip]);
  }
}
/** Un ponton de tôle rivetée, en y de -0.05 à `top` : la ligne rouille de l'eau, le liston clair. */
function pontoon(b: Builder, w: number, d: number, top: number, o: { color?: string; r?: number; stud?: number } = {}): void {
  const { color = PLATE, r = 0.05, stud = 0.075 } = o;
  const plan = oblong(w, d, r, 2);
  b.use(RUST, { vary: 0.03, snow: 0.1 });
  loft(b, plan, [[-0.035, -0.12], [-0.006, 0.045], [0, 0.062]], false);
  b.use(color, { vary: 0.03, snow: 0.3 });
  loft(b, plan, [[0, 0.062], [0.004, top - 0.03]], false);
  b.use(DRESSED, { vary: 0.02, snow: 0.7 });
  loft(b, plan, [[0.004, top - 0.03], [0.018, top - 0.026], [0.018, top - 0.004], [0, top]]);
  walls(b, w, d, (len) => { const n = Math.floor((len - 2 * r) / stud); metal(b, '#6d8583'); for (const y of [0.075, top - 0.042]) rivets(b, [-len / 2 + r, y, 0.004], [len / 2 - r, y, 0.004], n, [0, 0, 1]); });
}
/** Un garde-corps de fonte le long d'un tracé, ses losanges. */
export function railing(b: Builder, path: readonly Vec3[], h = 0.12, paint: () => void = () => b.use(IRON, { vary: 0.02, snow: 0.4 }), lattice = true): void {
  paint();
  path.forEach((p) => b.tube([p, [p[0], p[1] + h, p[2]]], 0.008, 4));
  b.tube(path.map(([x, y, z]): Vec3 => [x, y + h, z]), 0.0085, 4);
  if (lattice) for (let k = 1; k < path.length; k++) { const [p, q] = [path[k - 1], path[k]]; b.tube([[p[0], p[1] + 0.02, p[2]], [q[0], q[1] + h - 0.01, q[2]]], 0.005, 3); b.tube([[q[0], q[1] + 0.02, q[2]], [p[0], p[1] + h - 0.01, p[2]]], 0.005, 3); }
}
/** Un berceau de zinc, l'axe le long de x ; `v` va du bord avant au bord arrière. */
export const tunnel = (w: number, d: number, low: number, high: number, soft = 1): Spot => (u, v) => { const c = Math.cos(v * Math.PI); return [(u - 0.5) * w, low + (high - low) * Math.sin(clamp(v, 0, 1) * Math.PI) ** soft, (Math.sign(c) * Math.abs(c) ** soft * d) / 2]; };
/** Des feuilles de zinc à joint debout ; `paint` choisit chaque feuille. */
export function seamed(b: Builder, roof: Spot, nu: number, nv: number, o: { paint?: (i: number, j: number) => void; seam?: string; thin?: number; closed?: boolean } = {}): void {
  const { paint = () => b.use(ZINC[Math.floor(b.random() * 3)], { vary: 0.03, snow: 0.9 }), seam = '#7f9097', thin = 0.016, closed = false } = o;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => over(roof, p / nu, q / nv, thin));
    paint(i, j);
    b.face(quad);
    b.use('#5d6c72', { vary: 0, snow: 0 }).face([[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]].map(([p, q]) => roof(p / nu, q / nv)));
  }
  b.use(seam, { vary: 0.03, snow: 0.6 });
  for (let i = 0; i < nu + (closed ? 0 : 1); i++) b.tube(seq(nv).map((v) => over(roof, i / nu, v, thin + 0.004)), 0.009, 3);
  for (const v of [0, 1]) b.tube(seq(nu).map((u) => over(roof, u, v, thin * 0.5)), 0.012, 4);
}
/** Les feuilles d'un collier : une bande au joueur, ses dents, le reste en zinc. */
export const banded = (b: Builder, from: number, to: number) => (i: number, j: number): void => {
  if (j < from || j > to) b.use(ZINC[(i * 2 + j) % 3], { vary: 0.03, snow: 0.9 });
  else if (i % 2) cream(b, 0);
  else team(b, 0);
};
/** Une cheminée de vapeur : le fût, la bague au joueur, la couronne en corolle. */
export function funnel(b: Builder, h: number, r: number, o: { color?: string; crown?: boolean } = {}): void {
  const { color = '#39484c', crown: flower = true } = o;
  b.use(color, { vary: 0.02, snow: 0.2 }).lathe([[r * 1.25, 0], [r * 1.05, 0.04], [r, h * 0.62]], 10);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[r, h * 0.62], [r * 1.1, h * 0.625], [r * 1.1, h * 0.78], [r, h * 0.785]], 10);
  b.use(color, { vary: 0.02, snow: 0.2 }).lathe([[r, h * 0.785], [r, h * 0.93], ...(flower ? [[r * 1.6, h] as const, [r * 1.45, h + 0.008] as const] : [[r * 1.2, h * 0.95] as const, [r * 1.2, h] as const]), [r * 0.8, h * 0.95]], 10);
  b.use('#221d1b', { snow: 0 }).move(0, h * 0.95, 0, () => b.lathe([[r * 0.85, 0], [0, 0.002]], 8));
}

// ------------------------- atome (5) : flotteurs pastel, garde-corps

export const PINK = '#f3b6b0';
export const LEMON = '#f6dc8f';
export const POOL = '#9adfd6';
/** Une bouée géante : un tore de rayon `r` et de section `t`, peint par secteurs. */
export function donut(b: Builder, r: number, t: number, y: number, n: number, m: number, paint: (i: number) => void, squash = 1): void {
  const at = (i: number, j: number): Vec3 => { const [a, c] = [(i / n) * TAU, (j / m) * TAU]; const q = r + Math.cos(c) * t; return [Math.sin(a) * q, y + Math.sin(c) * t * squash, Math.cos(a) * q]; };
  for (let i = 0; i < n; i++) { paint(i); for (let j = 0; j < m; j++) b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); }
}
/** Un flotteur moulé aux coins ronds, son bourrelet blanc et sa ligne d'eau ; le pont en `top`. */
export function floatbox(b: Builder, w: number, d: number, top: number, color: string, o: { r?: number; deck?: string; stripe?: () => void } = {}): void {
  const { r = 0.12, deck = SHELLAC, stripe = () => b.use(SHELLAC, { vary: 0, snow: 0.6 }) } = o;
  const plan = oblong(w, d, r, 3);
  b.use(color, { vary: 0.01, snow: 0.4 });
  loft(b, plan, [[-0.05, -0.1], [-0.008, 0.03], [0, 0.055], [0, top - 0.05]], false);
  stripe();
  loft(b, plan, [[0, top - 0.05], [0.02, top - 0.042], [0.024, top - 0.022], [0.016, top - 0.004], [0, top]], false);
  b.use(deck, { vary: 0.01, snow: 0.8 });
  loft(b, plan, [[0.001, top - 0.002], [-0.02, top]]);
}
/** Deux boudins de flottaison le long de x, leurs bouts ronds. */
const tubes = (b: Builder, long: number, r: number, z: number, y: number, color: string): void => both((s) => {
  const line: ReadonlyArray<readonly [number, number]> = [[-0.5, 0.02], [-0.485, 0.6], [-0.44, 0.92], [-0.38, 1], [0.38, 1], [0.44, 0.92], [0.485, 0.6], [0.5, 0.02]];
  b.move(0, y, s * z, () => b.roll(-Math.PI / 2, () => {
    b.use(color, { vary: 0.01, snow: 0.5 }).lathe(line.map(([x, k]): Flat => [r * k, x * long]), 10);
    b.use(SHELLAC, { vary: 0, snow: 0.5 });
    for (const x of [-0.25, 0.25]) b.lathe([[r, x * long - 0.03], [r * 1.05, x * long - 0.026], [r * 1.05, x * long + 0.026], [r, x * long + 0.03]], 10);
  }));
});
/** Une main courante de chrome, blanche ou pastel, à deux lisses. */
export function handrail(b: Builder, path: readonly Vec3[], h = 0.12): void {
  b.use(SHELLAC, { vary: 0, snow: 0.4 });
  path.forEach((p) => b.tube([p, [p[0], p[1] + h, p[2]]], 0.007, 4));
  metal(b, CHROME);
  for (const f of [0.55, 1]) b.tube(path.map(([x, y, z]): Vec3 => [x, y + h * f, z]), 0.006, 3);
}
/** Une bouée de sauvetage accrochée, face à +z. */
export const lifebuoy = (b: Builder, r = 0.05): void => void b.pitch(Math.PI / 2, () => donut(b, r, r * 0.32, 0, 8, 5, (i) => (i % 2 ? cream(b, 0) : team(b, 0))));
/** Un hydroglisseur : sa coque plate, sa cage et son hélice, l'avant vers +x. */
function airboat(b: Builder, color: string, s = 1): void {
  b.size(s, s, s, () => {
    b.use(color, { vary: 0.01, snow: 0.5, glow: 1 });
    const plan: Flat[] = [[0.2, 0], [0.15, -0.075], [-0.17, -0.085], [-0.17, 0.085], [0.15, 0.075]];
    loft(b, plan, [[-0.03, 0], [0, 0.03], [0, 0.055], [-0.012, 0.062]], false);
    b.use(SHELLAC, { vary: 0, snow: 0.7 });
    loft(b, plan, [[-0.012, 0.06], [-0.02, 0.045]]);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(0.02, 0.045, 0, () => b.box(0.06, 0.035, 0.09, { bevel: 0.01 }));
    b.move(-0.012, 0.075, 0, () => b.box(0.014, 0.06, 0.09, { bevel: 0.004 }));
    metal(b, CHROME);
    b.move(-0.13, 0.15, 0, () => b.turn(Math.PI / 2, () => {
      b.pitch(Math.PI / 2, () => b.lathe([[0.1, -0.02], [0.112, -0.02], [0.112, 0.02], [0.1, 0.02], [0.1, -0.02]], 14));
      for (let k = 0; k < 4; k++) b.roll((k * Math.PI) / 4, () => b.box(0.006, 0.21, 0.006, { bevel: 0, middle: true }));
      b.use(LEMON, { vary: 0, snow: 0.2 });
      for (const a of [0.4, 0.4 + Math.PI / 2]) b.roll(a, () => b.box(0.028, 0.18, 0.008, { bevel: 0, middle: true }));
    }));
    both((q) => b.use(color, { vary: 0.01, snow: 0.4 }).move(-0.165, 0.06, q * 0.045, () => b.box(0.05, 0.11, 0.008, { bevel: 0 })));
  });
}

// ---------------------- étoiles (6) : nénuphars, pétales, eau vive

export const CELADON = ['#a9d6b4', '#bfe2c2', '#97c9a8'] as const;
const BLUSHED = '#f4c3cd';
/** Un nénuphar de céramique : le bord relevé, une encoche en `notch` (en tours), les nervures d'or. */
export function lily(b: Builder, r: number, y: number, o: { notch?: number; gap?: number; n?: number; rim?: number; veins?: number; tone?: string } = {}): void {
  const { notch = 0.62, gap = 0.035, n = 24, rim = 0.045, veins = 8, tone = CELADON[0] } = o;
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0.0, 0, mix(tone, CERAMIC, 0.4)], [0.55, 0.0, mix(tone, CERAMIC, 0.25)], [0.88, 0.004, tone], [0.985, rim, tone], [1.0, rim + 0.004, CERAMIC], [0.97, rim * 0.2, BLUSHED], [0.8, -0.03, '#e6b9a8'], [0.35, -0.045, '#d9a58f']];
  const at = (i: number, k: number): Vec3 => { const f = i / n; const u = notch + gap * 0.5 + f * (1 - gap); const w = 1 - 0.1 * Math.exp(-((Math.min(f, 1 - f) / 0.03) ** 2)); return polar(u, r * rows[k][0] * w, y + rows[k][1]); };
  for (let i = 0; i < n; i++) for (let k = 1; k < rows.length; k++) {
    const quad = [at(i, k), at(i + 1, k), at(i + 1, k - 1), at(i, k - 1)];
    b.use(rows[k][2], { vary: 0.018, snow: k < 5 ? 0.8 : 0.1 }).face(k === 1 ? quad.slice(0, 3) : quad);
  }
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
  for (let k = 0; k < veins; k++) { const u = notch + 0.5 + ((k - (veins - 1) / 2) / veins) * 0.9; b.tube([polar(u, r * 0.3, y + 0.002), polar(u, r * 0.86, y + 0.006), polar(u, r * 0.98, y + rim)], [0.006, 0.005, 0.003], 3); }
  b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0, y - 0.03, 0, () => b.lathe([[r * 0.76, 0], [r * 0.8, 0.008]], n));
}
/** Une nappe d'eau qui tombe d'un bord, de `r0`,`y0` à `r1`,`y1`, au tour `u`. */
function fall(b: Builder, u: number, wide: number, [r0, y0]: Flat, [r1, y1]: Flat, n = 3): void {
  const at = (q: number, v: number): Vec3 => polar(u + ((q - 0.5) * wide * (1 + v * 0.25)), lerp(r0, r1, v ** 0.55), lerp(y0, y1, v ** 1.35));
  for (let i = 0; i < 2; i++) for (let j = 0; j < n; j++) {
    const quad = [at(i / 2, (j + 1) / n), at((i + 1) / 2, (j + 1) / n), at((i + 1) / 2, j / n), at(i / 2, j / n)];
    b.use(i ? '#c9f5ee' : '#9fe9df', { glow: 3, vary: 0.03, snow: 0 }).face(quad).face([...quad].reverse());
  }
  const [x, , z] = polar(u, r1, 0);
  b.use('#f2fffc', { glow: 1, vary: 0, snow: 0 }).move(x, y1 + 0.004, z, () => b.lathe([[0.05, 0], [0.036, 0.007], [0.018, 0.002]], 8));
}
/** Une corolle : `n` pétales de céramique, roses à la pointe, doublés de miel ; à partir du rang `dipped`, trempés dans la couleur du joueur. */
export function corolla(b: Builder, n: number, span: number, line: (v: number) => Flat, o: { spin?: number; nu?: number; nv?: number; tip?: string; skin?: string; thick?: number; slim?: (v: number) => number; skip?: readonly number[]; under?: string; dipped?: number } = {}): void {
  const { spin = 0, nu = 4, nv = 6, tip = BLUSHED, skin = CERAMIC, thick = 0.018, slim = (v) => Math.max(0.03, Math.sin(Math.min(1, 0.3 + v * 0.72) * Math.PI) ** 0.75), skip = [], under = '#f7dcd3', dipped = 99 } = o;
  for (let k = 0; k < n; k++) if (!skip.includes(k)) shell(b, petal(k / n + spin, span, line, slim), nu, nv, thick, (_, j) => (j >= dipped ? team(b, 0) : b.use(mix(skin, tip, clamp((j / nv - 0.35) * 1.5, 0, 1)), { vary: 0.01, snow: 0.8 })), () => b.use(under, { vary: 0.02, snow: 0.1 }), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
}
/** Une perle d'eau lumineuse dans son anneau d'or. */
export const pearl = (b: Builder, r: number, color: string = AQUA): void => { lit(b, color, 3); b.ball(r, r * 1.05, r, { detail: 1 }); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r * 1.02, -r * 0.1], [r * 1.12, 0], [r * 1.02, r * 0.1]], 14); };

// ------------------------------------------------- communs aux âges

/** Une courbe douce qui passe par des points. */
const bend = (pts: readonly Flat[]) => (v: number): Flat => {
  const t = clamp(v, 0, 1) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(t));
  const f = t - i;
  const p = (k: number): Flat => pts[clamp(k, 0, pts.length - 1)];
  const mid = (q: 0 | 1): number => { const [a, c, d, e] = [p(i - 1)[q], p(i)[q], p(i + 1)[q], p(i + 2)[q]]; return 0.5 * (2 * c + (d - a) * f + (2 * a - 5 * c + 4 * d - e) * f * f + (3 * c - a - 3 * d + e) * f ** 3); };
  return [mid(0), mid(1)];
};
const oaken = (b: Builder): void => void b.use(OAKEN[1], { vary: 0.06, snow: 0.3 });
const iron = (b: Builder): void => void b.use(IRON, { vary: 0.03, snow: 0.3 });
const white = (b: Builder): void => void b.use(SHELLAC, { vary: 0.01, snow: 0.5 });
const oak = (b: Builder): void => void b.use(OAK, { vary: 0.06, snow: 0.3 });
const tinted = (b: Builder, snow = 0.3): void => void b.use(WHITE, { tint: 1, vary: 0.02, snow });

/** Le perron du héron : chaque âge a son socle, planté dans l'eau. */
function herald(b: Builder, age: number, x = -0.47, z = 0.31): void {
  if (age === 2) vat(b, x, z, 0.125, 0.125, 0.12, { n: 14 });
  if (age === 3) b.move(x, 0, z, () => { b.use(ASHLAR[0], { vary: 0.05, snow: 0.6 }).lathe([[0.15, -0.3], [0.14, 0.04], [0.125, 0.05], [0.12, 0.11], [0, 0.112]], 10, { smooth: false, rough: 0.03 }); });
  if (age === 4) b.move(x, 0, z, () => { screws(b, [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]], 0.07, 0.016); pontoon(b, 0.26, 0.26, 0.12, { r: 0.04, stud: 0.05 }); });
  if (age === 5) b.move(x, 0, z, () => { donut(b, 0.1, 0.045, 0.05, 12, 6, (i) => (i % 3 ? white(b) : b.use(PINK, { vary: 0, snow: 0.5 }))); b.use(MINT, { vary: 0.01, snow: 0.6 }).lathe([[0.1, 0.06], [0.09, 0.115], [0, 0.118]], 12); });
  if (age === 6) b.move(x, 0, z, () => { lily(b, 0.15, 0.05, { n: 14, rim: 0.03, veins: 5, notch: 0.4 }); ceramic(b); b.lathe([[0.09, 0.05], [0.07, 0.1], [0, 0.104]], 12); });
  b.move(x, 0.115, z, () => b.turn(-0.35, () => b.size(0.74, 0.74, 0.74, () => wader(b))));
}
/** Le feu du village, au ras de l'eau sur son propre îlot. */
function beacon(b: Builder, age: number): void {
  const [x, , z] = HEARTH_FIRE;
  if (age === 2) { vat(b, x, z, 0.185, 0.185, 0.045, { n: 16, hoops: [0.02], fill: '#a2764c' }); hearthstone(b, { wall: '#b98a5c', lip: RING, skin: { glow: 0 } }); }
  if (age === 3) { b.use(ASHLAR[1], { vary: 0.06, snow: 0.5 }).move(x, 0, z, () => b.lathe([[0.2, -0.3], [0.185, 0.05], [0, 0.052]], 11, { smooth: false, rough: 0.05 })); hearthstone(b, { wall: ASHLAR[1], lip: ASHLAR[2] }); }
  if (age === 4) { b.move(x, 0, z, () => { b.use(RUST, { vary: 0.03, snow: 0.1 }).lathe([[0.17, -0.3], [0.18, 0.03]], 14); b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[0.18, 0.03], [0.18, 0.055], [0, 0.056]], 14); }); hearthstone(b, { wall: IRON, lip: BRASS, skin: { glow: 1 } }); }
  if (age === 5) { b.move(x, 0, z, () => donut(b, 0.16, 0.035, 0.035, 14, 6, (i) => (i % 2 ? white(b) : tinted(b)))); hearthstone(b, { wall: MINT, lip: SHELLAC }); }
  if (age === 6) { b.move(x, 0, z, () => lily(b, 0.2, 0.03, { n: 16, rim: 0.03, veins: 6, notch: 0.15 })); hearthstone(b, { wall: CERAMIC, lip: GOLD, wood: '#8b5d3f' }); }
}
/** Des poissons à sécher sur une perche, entre deux montants, le long de x. */
function rack(b: Builder, wide: number, h: number, n: number, post: () => void, colors: readonly string[] = ['#a9c6d3', '#d3916c', '#c9d6c0']): void {
  post();
  both((s) => { b.tube([[s * wide * 0.5, -0.04, 0.05], [s * wide * 0.5, h + 0.03, -0.012]], 0.011, 4); b.tube([[s * wide * 0.5, -0.04, -0.05], [s * wide * 0.5, h + 0.03, 0.012]], 0.011, 4); });
  b.tube([[-wide * 0.58, h, 0], [wide * 0.58, h, 0]], 0.01, 4);
  for (let k = 0; k < n; k++) b.move(((k + 0.5) / n - 0.5) * wide, h - 0.075, 0.004, () => b.roll(-Math.PI / 2, () => fish(b, 1.05, colors[k % colors.length])));
}
/** Un hublot : bague, vitre ronde ; le mur est en z = 0. */
function porthole(b: Builder, r: number, o: { ring?: () => void; pane?: string; glow?: 1 | 2 } = {}): void {
  const { ring: rim = () => metal(b, CHROME), pane = GLASS, glow = 1 } = o;
  b.pitch(Math.PI / 2, () => {
    rim();
    b.lathe([[r * 1.3, 0], [r * 1.25, 0.018], [r, 0.02], [r * 0.95, 0.008]], 12);
    b.use(pane, { glow, vary: 0.02, snow: 0 }).lathe([[r, 0.01], [0, 0.016]], 12);
  });
}
/** Une grande fleur-lampe au bout d'une tige courbe. */
function bellflower(b: Builder, x: number, z: number, h: number, lean: Flat, s = 1): void {
  const top: Vec3 = [x + lean[0], h, z + lean[1]];
  b.use('#7fb98f', { vary: 0.03, snow: 0.3 }).tube([[x, -0.2, z], [x, h * 0.55, z], [x + lean[0] * 0.35, h * 0.95, z + lean[1] * 0.35], [x + lean[0] * 0.8, h * 1.03, z + lean[1] * 0.8], top], [0.018 * s, 0.014 * s, 0.012 * s, 0.01 * s, 0.009 * s], 6);
  b.move(...top, () => {
    b.use(BLUSHED, { vary: 0.02, snow: 0.6 }).lathe([[0.075 * s, -0.09 * s], [0.055 * s, -0.045 * s], [0.03 * s, -0.012 * s], [0, 0]], 9);
    b.use('#fbe3d4', { vary: 0, snow: 0 }).lathe([[0, -0.02 * s], [0.05 * s, -0.05 * s], [0.074 * s, -0.09 * s]], 9);
    lit(b, AMBER, 2);
    b.move(0, -0.06 * s, 0, () => b.ball(0.026 * s, 0.032 * s, 0.026 * s, { detail: 0 }));
  });
}
/** Des croisillons entre deux pieux voisins, au ras de l'eau. */
const cross2 = (b: Builder, [x0, z0]: Flat, [x1, z1]: Flat, low: number, high: number, t = 0.022): void => {
  bar(b, [x0, low, z0], [x1, high, z1], t);
  bar(b, [x1, low, z1], [x0, high, z0], t);
};

// ================================================================ huttes

/** Bronze : la case de roseau sur ses pieux cerclés, deux proues à tête de héron, le poisson qui sèche. */
const reedHut: Craft = (() => {
  const [cx, cz, w, d, y0, y1] = [-0.02, -0.04, 0.64, 0.42, 0.2, 0.5];
  const h: Hull = { half: 0.29, long: 0.345, low: 0.47, high: 0.93, sweep: 0.09, over: 0.06 };
  const along2 = (b: Builder, draw: () => void): void => void b.move(cx, 0, cz, () => b.turn(Math.PI / 2, draw));
  return {
    seed: 4101,
    base: (b) => {
      basin(b, 2, shore(0.67));
      oaks(b, [[-0.43, 0.3], [0.4, 0.3], [-0.43, -0.34], [0.4, -0.34], [-0.43, -0.02], [0.4, -0.02], [-0.16, 0.31], [0.13, 0.31], [-0.02, -0.35]], (k) => (k < 2 ? 0.34 : 0.175), 0.032);
      oaken(b);
      for (const z of [-0.33, 0, 0.29]) bar(b, [-0.48, 0.152, z], [0.45, 0.152, z], 0.04, 0.036);
      cross2(b, [-0.43, 0.3], [-0.16, 0.31], 0.05, 0.14);
      cross2(b, [0.13, 0.31], [0.4, 0.3], 0.05, 0.14);
      boards(b, y0, -0.38, 0.35, () => [-0.48, 0.45], DECKS[2]);
      bridge(b, [-0.03, 0.195, 0.34], [-0.03, 0.05, 0.64], 0.2, { tones: DECKS[2], beam: () => oaken(b) });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      b.use(LIME, { vary: 0.02, snow: 0.2 });
      loft(b, oblong(w, d, 0.03), [[0, y0], [0, y1]], false);
      walls(b, w, d, (len, side) => {
        if (side) weave(b, sheer(len - 0.05, y0, y0 + 0.15), Math.round(len * 14), 4, ['#b39a55', '#d9c67e'], 0.01);
        else for (const [l, x] of [[0.14, -0.22], [0.26, 0.17]]) b.move(x, 0, 0, () => weave(b, sheer(l, y0, y0 + 0.15), Math.round(l * 14), 4, ['#b39a55', '#d9c67e'], 0.01));
        b.use(PATINA, { vary: 0.02, snow: 0.1 });
        timber(b, -len / 2, y0 + 0.162, len / 2, y0 + 0.162, 0.026, 0.02);
        b.use('#7b5b38', { vary: 0.04, snow: 0.2 });
        timber(b, -len / 2, y1 - 0.02, len / 2, y1 - 0.02, 0.04, 0.02);
      });
      for (const x of [-1, 1]) for (const z of [-1, 1]) { bundle(b, [[x * w * 0.5, y0, z * d * 0.5], [x * w * 0.5, y1, z * d * 0.5]], 0.034, [0, 0, 1], 6, DRY, false); for (const y of [0.27, 0.42]) cuff(b, [x * w * 0.5, y, z * d * 0.5], [0, 1, 0], 0.041, [0, 0, 1]); }
      b.move(-0.01, y0 + 0.015, d / 2, () => roundDoor(b, 0.112, { frame: '#7b5b38', sill: DECKS[2][1] }));
      b.move(0.2, y0 + 0.185, d / 2, () => sash(b, 0.08, 0.075, { frame: '#7b5b38', lit: true, bars: [1, 0] }));
      b.turn(Math.PI / 2, () => both((s) => reedwall(b, h, s * 0.31, 0.47, 8)));
    }),
    roof: (b) => {
      along2(b, () => {
        const tip = reeded(b, h, { rows: 5, ribs: [-0.95, -0.02, 0.95], keel: 0.042, horn: 0.1, foot: 0.44 });
        both((s) => frieze(b, flank(h, s), 0.6, 0.84, 9, 0.066, 0.07));
        both((s) => b.move(0, tip[1] - 0.015, s * tip[2], () => b.turn(s > 0 ? -Math.PI / 2 : Math.PI / 2, () => beak(b, 0.75))));
      });
      b.move(-0.03, 0, 0, () => {
        b.use('#7b5b38', { vary: 0.05, snow: 0.3 });
        both((s) => b.tube([[s * 0.15, 0.19, 0.32], [s * 0.155, 0.455, 0.325]], 0.013, 5));
        awning(b, 0.32, [0.535, 0.17], [0.455, 0.36], 5, 1.06, 0.015);
      });
    },
    trade: (b) => {
      b.move(0.29, y0, 0.27, () => rack(b, 0.24, 0.24, 4, () => oaken(b)));
      paddle(b, [-0.24, 0.2, 0.2], [-0.27, 0.44, 0.185]);
      jar(b, -0.34, 0.24, 0.75, CLAY, y0);
      basket(b, -0.4, 0.13, 0.6, '#9fb8bf', y0, 7);
    },
    decor: (b) => {
      b.move(-0.335, 0.02, 0.462, () => b.turn(0.35, () => canoe(b, 0.42, 0.13, 0.065, { band: true })));
      b.use(ROPE, { snow: 0.2 }).tube([[-0.43, 0.3, 0.3], [-0.4, 0.16, 0.38], [-0.3, 0.09, 0.44]], 0.007, 4);
      rush(b, 0.5, 0.28, 1); rush(b, 0.53, -0.3, 1.15, 2); rush(b, -0.55, -0.22, 1.1, 2); rush(b, 0.26, 0.53, 0.75);
      pads(b, 0.38, 0.45, 3, '#f1a9bd'); pads(b, 0.15, 0.5, 2);
    },
  };
})();

/** Moyen Âge : la chaumière à colombages sur pilotis, son sourcil de chaume, son pont bossu. */
const stiltCottage: Craft = (() => {
  const [cx, cz, w, d, y0, y1] = [-0.01, -0.07, 0.68, 0.44, 0.23, 0.58];
  const roof = bonnet({ x: cx, z: cz, w: 0.94, d: 0.7, round: 0.17, low: 0.52, high: 1.05, ridge: 0.2, brows: [[0.055, 0.05, 0.12]], belly: 0.035 });
  return {
    seed: 4103,
    base: (b) => {
      basin(b, 3, shore(0.66, 2));
      const legs: Flat[] = [[-0.33, 0.17], [0.32, 0.17], [-0.33, -0.31], [0.32, -0.31], [0, 0.17], [0, -0.31]];
      trestles(b, legs, 0.2, [[0, 4], [4, 1], [0, 2], [1, 3], [2, 5]]);
      oak(b);
      for (const z of [0.17, -0.31]) bar(b, [-0.39, 0.195, z], [0.38, 0.195, z], 0.05, 0.045);
      boards(b, y0, -0.33, 0.24, () => [-0.39, 0.37], DECKS[3]);
      bridge(b, [-0.15, 0.225, 0.22], [-0.15, 0.045, 0.64], 0.2, { tones: DECKS[3], beam: () => oak(b), rise: 0.09, rail: 0.13 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        b.use(LIMED, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(w, d), [[0, y0], [0, y1]], false);
        walls(b, w, d, (len, side) => framed(b, len, y0, y1, side % 2 ? 3 : 5, { t: 0.034, brace: side === 0 ? 'none' : 'ends', skip: side === 0 ? [1, 2] : [] }));
        b.move(-0.14, y0 + 0.012, d / 2, () => roundDoor(b, 0.118, { frame: OAK, sill: DECKS[3][1], metal: '#4a4542' }));
        b.move(0.16, y0 + 0.1, d / 2 + 0.004, () => { sash(b, 0.15, 0.13, { frame: OAK, lit: true, bars: [2, 1] }); both((s) => { tinted(b); b.move(s * 0.118, -0.005, 0, () => plate(b, box(0.05, 0.14), 0.014)); }); });
        b.move(0.16, y0 + 0.055, d / 2, () => { oak(b); b.move(0, 0, 0.03, () => b.box(0.2, 0.034, 0.05, { bevel: 0 })); blooms(b, 7, (k) => [(k / 6 - 0.5) * 0.18, 0.045, 0.034 + (k % 2) * 0.012], 0.018, ['#f3c94e', '#f1a9bd', '#8fb85a']); });
      });
      // La cheminée sort de l'eau et monte le long du pignon.
      const flue = (y: number): number => (y < 0.55 ? 0.085 : 0.062);
      b.move(0.42, 0, -0.1, () => {
        b.use(ASHLAR[1], { vary: 0.04, snow: 0.3 }).lathe([[0.1, -0.3], [0.088, 0.5], [0.062, 0.6], [0.06, 1.12]], 9);
        blocks(b, drum(flue, 0.05, 0.52), 6, 0.09, (r, k) => b.use(ASHLAR[(r + k * 2) % 3], { vary: 0.07, snow: 0.4 }), { closed: true, share: 0.6 });
        b.use(ASHLAR[2], { vary: 0.04, snow: 0.8 }).lathe([[0.06, 1.1], [0.082, 1.12], [0.082, 1.16], [0.05, 1.165]], 9);
        b.use(CLAYTILE[0], { vary: 0.04, snow: 0.4 }).lathe([[0.042, 1.16], [0.034, 1.25], [0.02, 1.25]], 8);
      });
    },
    roof: (b) => {
      combed(b, roof, { n: 34, rows: 5, thick: 0.075 });
      crest(b, roof, 20, { thick: 0.075, point: 0.12 });
      both((s) => swans(b, cx + s * 0.17, 1.09, cz, 0.62));
      b.move(-0.15, 0, 0, () => { oak(b); both((s) => bar(b, [s * 0.14, 0.42, 0.16], [s * 0.14, 0.505, 0.31], 0.018)); awning(b, 0.3, [0.565, 0.17], [0.495, 0.33], 5, 1.04, 0.012); });
    },
    trade: (b) => {
      b.move(-0.42, 0.03, 0.02, () => b.turn(Math.PI / 2 + 0.1, () => canoe(b, 0.5, 0.15, 0.07, { out: '#5e4430', inside: '#97754d', blunt: true, sheer: 0.6 })));
      paddle(b, [-0.46, 0.09, -0.16], [-0.4, 0.17, 0.16]);
      b.use('#4a4542', { snow: 0.2 }).tube([[0.1, 0.45, 0.17], [0.1, 0.47, 0.24]], 0.007, 4);
      lit(b, '#ffd083');
      b.move(0.1, 0.4, 0.24, () => b.lathe([[0.02, 0], [0.026, 0.05], [0, 0.07]], 6));
    },
    decor: (b) => {
      duck(b, 0.3, 0.42, 0.5); duck(b, 0.42, 0.33, 0.9, false, 0.85); duck(b, 0.19, 0.48, 0.2, false, 0.55);
      rush(b, 0.55, 0.12, 1.05, 2); rush(b, -0.52, 0.3, 0.9); rush(b, -0.4, -0.46, 1.1, 2); rush(b, 0.46, -0.4, 1);
      pads(b, 0.05, 0.53, 2); pads(b, -0.36, 0.44, 3, '#fff0d8');
    },
  };
})();

/** Industrie : le pavillon de l'éclusier, sa caisse rivetée sur pieux à vis, sa roue à aubes qui pompe. */
const pumpHouse: Craft = (() => {
  const [cx, cz, w, d, y0, y1] = [-0.06, -0.1, 0.56, 0.42, 0.18, 0.54];
  const roof = tunnel(0.54, 0.68, 0.52, 0.86, 0.82);
  const turned = (b: Builder, draw: () => void): void => void b.move(cx, 0, cz, () => b.turn(-Math.PI / 2, draw));
  return {
    seed: 4105,
    base: (b) => {
      basin(b, 4, shore(0.66, 3), 6);
      screws(b, [[-0.41, 0.24], [0.27, 0.24], [-0.41, -0.35], [0.27, -0.35]], 0.1);
      b.move(-0.07, 0, -0.06, () => pontoon(b, 0.74, 0.66, 0.18, { stud: 0.07 }));
      railing(b, [[-0.42, 0.18, 0.25], [-0.42, 0.18, 0.02], [-0.42, 0.18, -0.2]], 0.11);
      railing(b, [[0.02, 0.18, 0.255], [0.16, 0.18, 0.255], [0.28, 0.18, 0.255]], 0.11);
      bridge(b, [-0.18, 0.175, 0.27], [-0.18, 0.055, 0.63], 0.19, { tones: DECKS[4], beam: () => iron(b), rail: 0.12, step: 0.05 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        b.use(BRICK, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(w, d), [[0, y0], [0, y1]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.4 });
        loft(b, oblong(w, d), [[0.016, y0], [0.016, y0 + 0.045], [0.002, y0 + 0.055]], false);
        loft(b, oblong(w, d), [[0, y1 - 0.03], [0.022, y1 - 0.02], [0.022, y1]], false);
        walls(b, w, d, (len, side) => {
          bricks(b, len, y0 + 0.06, 0.26, KILN, 0.4);
          if (side === 1 || side === 3) b.move(0, y0 + 0.12, 0, () => sash(b, 0.11, 0.17, { frame: SHELLAC, round: true, bars: [1, 2] }));
        });
        quoins(b, w, d, y0 + 0.05, y1 - 0.03, 0.055, 0.04);
        // Le fronton en plein cintre, son oculus.
        both((s) => b.turn(s > 0 ? 0 : Math.PI, () => b.move(0, 0, d / 2 - 0.004, () => {
          const at = (v: number, k: number): Vec3 => { const p = roof(0, v); return [p[2] * k * 0.93, lerp(y1 - 0.02, p[1], k), 0]; };
          b.use(BRICK, { vary: 0.02, snow: 0.2 }).face([...seq(10).map((v) => at(v, 1))]);
          if (s < 0) return;
          b.move(0, 0.63, 0, () => porthole(b, 0.065, { ring: () => b.use(DRESSED, { vary: 0.02, snow: 0.4 }), pane: LAMP, glow: 2 }));
        })));
        b.move(-0.11, y0 + 0.012, d / 2, () => roundDoor(b, 0.112, { frame: DRESSED, sill: DRESSED, metal: BRASS }));
        b.move(0.13, y0 + 0.11, d / 2, () => sash(b, 0.12, 0.16, { frame: SHELLAC, lit: true, round: true, bars: [1, 2] }));
      });
    },
    roof: (b) => {
      turned(b, () => seamed(b, roof, 6, 10, { paint: banded(b, 3, 6) }));
      b.move(-0.18, 0, 0, () => { iron(b); both((s) => b.tube([[s * 0.13, 0.41, 0.115], [s * 0.13, 0.475, 0.28]], 0.008, 4)); awning(b, 0.28, [0.535, 0.12], [0.465, 0.29], 5, 1.04, 0.01); });
      // La souche de brique, son mitron de zinc.
      b.move(-0.24, 0, -0.2, () => {
        b.use(BRICK, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(0.12, 0.12), [[0, 0.6], [0, 1.0]], false);
        walls(b, 0.12, 0.12, (len) => bricks(b, len, 0.7, 0.29, KILN, 0.5));
        b.use(DRESSED, { vary: 0.02, snow: 0.7 });
        loft(b, oblong(0.12, 0.12), [[0, 0.98], [0.022, 1.0], [0.022, 1.03], [0, 1.04]]);
        b.use(ZINC[1], { vary: 0.02, snow: 0.5 }).lathe([[0.034, 1.04], [0.03, 1.13], [0.06, 1.15], [0, 1.2]], 8);
      });
    },
    trade: (b) => {
      // La roue à aubes, tenue par deux paliers, et le tuyau qui remplit la maison.
      b.move(0.47, 0.13, -0.08, () => wheel(b, 0.18, 0.17, { rim: () => iron(b), spoke: () => metal(b, BRASS), slat: (k) => (k % 2 ? b.use('#a8794c', { vary: 0.07, snow: 0.3 }) : tinted(b)), slats: 10, spokes: 4, n: 14 }));
      iron(b);
      for (const z of [-0.2, 0.04]) { bar(b, [0.3, 0.2, z], [0.47, 0.13, z], 0.026); b.tube([[0.47, -0.3, z], [0.47, 0.13, z]], 0.02, 6); }
      metal(b, '#c9803f');
      b.tube([[0.35, 0.02, 0.1], [0.35, 0.25, 0.1], [0.33, 0.3, 0.09], [0.22, 0.31, 0.06]], 0.022, 7);
      b.use(BRASS, { glow: 1, vary: 0.02, snow: 0.2 });
      for (const y of [0.09, 0.22]) b.move(0.35, y, 0.1, () => b.lathe([[0.022, 0], [0.034, 0.002], [0.034, 0.018], [0.022, 0.02]], 8));
      gaslight(b, -0.36, 0.57, 0.33);
    },
    decor: (b) => {
      b.move(0.2, 0.02, 0.45, () => b.turn(-0.2, () => canoe(b, 0.4, 0.15, 0.075, { out: '#3f6a6c', inside: '#a98a5e', rim: DRESSED, blunt: true })));
      rush(b, 0.5, 0.3, 0.85); rush(b, -0.54, 0.2, 0.9); rush(b, 0.38, -0.47, 1, 2); rush(b, -0.45, -0.43, 1);
      pads(b, 0.44, 0.42, 3); pads(b, -0.42, 0.42, 2, '#f7d774');
    },
  };
})();

/** Atome : la maison flottante, ses boudins pastel, son toit-soleil, l'hydroglisseur amarré. */
const houseboat: Craft = (() => {
  const [cx, cz, w, d, y0, y1] = [0.0, -0.12, 0.66, 0.38, 0.2, 0.54];
  const roof: Spot = (u, v) => { const [x, z] = [u * 2 - 1, 1 - v * 2]; return [cx + x * 0.45, 0.545 + 0.09 * (1 - x * x) + 0.03 * z, cz + 0.02 + z * 0.33 * (1 - 0.12 * x ** 4)]; };
  return {
    seed: 4107,
    base: (b) => {
      basin(b, 5, shore(0.66, 1), 8);
      b.move(0, 0, -0.06, () => {
        tubes(b, 1.04, 0.09, 0.23, 0.075, PINK);
        b.use(SHELLAC, { vary: 0.01, snow: 0.6 });
        loft(b, oblong(0.92, 0.72, 0.1, 3), [[-0.02, 0.15], [0.01, 0.165], [0.01, 0.19]], false);
      });
      boards(b, y0, -0.41, 0.29, (z) => { const e = Math.max(0, Math.abs(z + 0.06) - 0.27) * 0.8; return [-0.455 + e, 0.455 - e]; }, DECKS[5], 0.07, 0.02);
      handrail(b, [[-0.45, y0, 0.05], [-0.45, y0, 0.2], [-0.38, y0, 0.285], [-0.2, y0, 0.29]], 0.13);
      handrail(b, [[0.45, y0, 0.05], [0.45, y0, 0.2], [0.38, y0, 0.285], [0.12, y0, 0.29]], 0.13);
      bridge(b, [-0.045, 0.195, 0.29], [-0.045, 0.06, 0.63], 0.19, { tones: DECKS[5], beam: () => white(b), step: 0.05 });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      const plan = oblong(w, d, 0.13, 4);
      b.use(MINT, { vary: 0.01, snow: 0.2 });
      loft(b, plan, [[0, y0], [0, 0.31]], false);
      white(b);
      loft(b, plan, [[0.008, 0.31], [0.008, 0.33], [0, 0.332], [0, y1]], false);
      b.move(-0.045, y0 + 0.01, d / 2, () => roundDoor(b, 0.112, { frame: SHELLAC, sill: TEAK, metal: CHROME }));
      for (const [x, on] of [[0.13, 2], [0.245, 1], [-0.22, 1]] as const) b.move(x, 0.415, d / 2 - (x > 0.2 ? 0.012 : 0), () => porthole(b, 0.044, { pane: on === 2 ? LAMP : GLASS, glow: on }));
      both((s) => b.turn((s * Math.PI) / 2, () => b.move(0, 0.42, w / 2, () => porthole(b, 0.055, {}))));
      b.turn(Math.PI, () => { for (const x of [-0.16, 0, 0.16]) b.move(x, 0.42, d / 2, () => porthole(b, 0.044, {})); });
      b.move(0.19, 0.26, d / 2 + 0.03, () => lifebuoy(b, 0.045));
    }),
    roof: (b) => {
      shell(b, roof, 9, 6, 0.03, (i) => (i === 1 || i === 3 || i === 5 || i === 7 ? tinted(b, 0.8) : b.use(SHELLAC, { vary: 0.01, snow: 1 })), () => b.use('#e6d9c0', { vary: 0.01, snow: 0 }), () => b.use(MUSTARD, { vary: 0.01, snow: 0.4 }));
      both((s) => { metal(b, CHROME); b.tube([[cx + s * 0.38, y0, 0.12], [cx + s * 0.4, 0.57, 0.17]], 0.009, 5); });
      // Le toit-terrasse : un parasol, une chaise longue.
      b.move(0.17, 0.62, -0.14, () => {
        white(b);
        b.tube([[0, 0, 0], [0.02, 0.39, 0]], 0.009, 5);
        const top = crown({ x: 0.02, rx: 0.25, low: 0.27, high: 0.4, belly: 0.15 });
        for (let k = 0; k < 10; k++) { const paint = (): void => void (k % 2 ? cream(b, 0.004) : team(b, 0.004)); for (const [v0, v1] of [[0, 0.5], [0.5, 1]]) { const quad = [top(k / 10, v0), top((k + 1) / 10, v0), top((k + 1) / 10, v1), top(k / 10, v1)]; paint(); b.face(quad); paint(); b.face([...quad].reverse(), 0.85); } }
        b.use(MUSTARD, { vary: 0, snow: 0.3 }).move(0.02, 0.4, 0, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
        b.use(PINK, { vary: 0.02, snow: 0.5 });
        bar(b, [-0.12, 0.05, 0.08], [0.03, 0.05, 0.08], 0.085, 0.016, [0, 0, 1]);
        bar(b, [0.03, 0.05, 0.08], [0.1, 0.12, 0.08], 0.085, 0.016, [0, 0, 1]);
      });
      b.move(-0.24, 0.6, -0.2, () => { metal(b, CHROME); b.tube([[0, 0, 0], [0, 0.6, 0]], [0.012, 0.006], 5); for (const y of [0.36, 0.46]) b.tube([[-0.07, y, 0], [0.07, y, 0]], 0.005, 3); b.move(0, 0.63, 0, () => starburst(b, 0.1, 10)); });
    },
    trade: (b) => {
      b.move(-0.33, LEVEL, 0.43, () => b.turn(0.2, () => airboat(b, LEMON, 0.8)));
      b.use(ROPE, { snow: 0.2 }).tube([[-0.38, 0.25, 0.29], [-0.36, 0.13, 0.36], [-0.3, 0.09, 0.42]], 0.006, 4);
    },
    decor: (b) => {
      agave(b, 0.34, y0 + 0.06, 0.2, 0.11, 9);
      b.use(PINK, { vary: 0.02, snow: 0.4 }).move(0.34, y0, 0.2, () => b.lathe([[0.03, 0], [0.05, 0.06], [0.04, 0.062], [0, 0.05]], 9));
      for (const [x, z, c] of [[0.42, 0.44, '#f0725c'], [0.26, 0.54, '#f3c94e'], [0.54, 0.26, '#8fd3c0']] as const) b.move(x, LEVEL, z, () => { b.use(c, { vary: 0, snow: 0.3 }).ball(0.034, 0.03, 0.034, { detail: 1 }); white(b); b.lathe([[0.034, -0.004], [0.038, 0.004], [0.034, 0.012]], 9); });
      pads(b, 0.36, 0.52, 2, '#f7a8b8'); rush(b, -0.55, -0.1, 0.8); rush(b, 0.5, -0.36, 0.9, 2); rush(b, -0.4, -0.5, 0.85);
    },
  };
})();

/** Étoiles : un bouton de lotus de céramique sur son nénuphar ; on habite entre les pétales. */
const lotusBud: Craft = (() => {
  const [cx, cz] = [-0.05, -0.08];
  const outer = bend([[0.17, 0.1], [0.33, 0.22], [0.37, 0.46], [0.24, 0.76]]);
  const inner = bend([[0.15, 0.12], [0.29, 0.34], [0.29, 0.62], [0.16, 0.92], [0.03, 1.1]]);
  return {
    seed: 4109,
    base: (b) => {
      basin(b, 6, shore(0.65, 2), 8);
      b.move(cx, 0, cz, () => lily(b, 0.52, 0.09, { notch: 0.66, veins: 9 }));
      ceramic(b);
      for (const [z, y, r] of [[0.46, 0.085, 0.11], [0.585, 0.055, 0.075]]) b.move(cx - 0.02, y, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[r * 0.7, -0.05], [r, -0.01], [r, 0], [0, 0.002]], 14); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r, -0.008], [r * 1.05, 0], [r * 0.97, 0.006]], 14); });
      // L'eau du nénuphar déborde par son échancrure.
      b.move(cx, 0, cz, () => fall(b, 0.66, 0.05, [0.5, 0.12], [0.575, LEVEL], 3));
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      honey(b);
      b.lathe([[0.2, 0.1], [0.255, 0.2], [0.27, 0.42], [0.25, 0.62]], 16);
      b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).lathe([[0.245, 0.62], [0.14, 0.9], [0.03, 1.04]], 12);
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.262, 0.44], [0.272, 0.45], [0.264, 0.47]], 16);
      corolla(b, 5, 0.31, inner, { spin: 0.1, nu: 4, nv: 7 });
      b.move(-0.02, 0.1, 0.27, () => roundDoor(b, 0.118, { frame: CERAMIC, sill: CELADON[1], metal: GOLD, deep: 0.06 }));
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      corolla(b, 5, 0.23, outer, { nu: 4, nv: 7, skip: [0], tip: '#f0a9b8', dipped: 4 });
      b.move(0, 1.08, 0, () => { b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.045, -0.03], [0.03, 0.03], [0.012, 0.07], [0.008, 0.11]], 8); b.move(0, 0.135, 0, () => pearl(b, 0.032, AMBER)); });
    }),
    trade: (b) => {
      // Un potager d'eau sur un petit nénuphar, deux fleurs-lampes.
      b.move(0.45, 0, 0.32, () => { lily(b, 0.15, 0.05, { n: 14, rim: 0.03, veins: 5, notch: 0.1, tone: CELADON[2] }); blooms(b, 6, (k) => polar(k / 6, 0.075, 0.085), 0.024, ['#f4c3cd', '#fff4d8']); b.use('#6fb27c', { vary: 0.06, snow: 0.4 }); for (let k = 0; k < 6; k++) b.blade(polar(k / 6, 0.05, 0.05), [Math.sin(k), 1.4, Math.cos(k)], 0.1, 0.03, [0, 1, 0]); });
      bellflower(b, 0.42, 0.08, 0.66, [0.09, 0.05]);
      bellflower(b, -0.45, 0.32, 0.46, [0.06, 0.05], 0.85);
    },
    decor: (b) => {
      for (const [x, z, a] of [[0.18, 0.5, 0.6], [-0.27, 0.53, 2.6], [0.55, -0.12, 1.9]]) carp(b, x, z, a, 1, '#ffb27a');
      pads(b, -0.45, 0.2, 2, BLUSHED); pads(b, 0.3, 0.52, 2, '#fff4d8');
      rush(b, -0.5, -0.3, 0.85, 2); rush(b, 0.45, -0.38, 0.95, 2);
    },
  };
})();

// ================================================================ foyers

/** Bronze : la grande halle de roseau, son porche en berceau entre deux colonnes liées, ses proues de héron. */
const reedHall: Craft = (() => {
  const [cz, w, d, y0, y1] = [-0.17, 0.84, 0.46, 0.22, 0.56];
  const nave: Hull = { half: 0.315, long: 0.45, low: 0.52, high: 1.14, sweep: 0.17, over: 0.07 };
  const porch: Hull = { half: 0.2, long: 0.16, low: 0.53, high: 0.86, sweep: 0.04, over: 0.05 };
  const lantern: Hull = { half: 0.12, long: 0.14, low: 1.3, high: 1.46, sweep: 0.05, over: 0.04 };
  const nz = 0.13;
  return {
    seed: 4111,
    base: (b) => {
      basin(b, 2, shore(0.73), 8);
      const spots: Flat[] = [[-0.5, 0.1], [0.5, 0.1], [-0.5, -0.17], [0.5, -0.17], [-0.46, -0.44], [0.46, -0.44], [-0.16, -0.48], [0.16, -0.48], [-0.25, 0.3], [0.25, 0.3]];
      oaks(b, spots, (k) => (k < 6 ? 0.36 : 0.2), 0.038);
      oaken(b);
      for (const z of [-0.43, -0.16, 0.09]) bar(b, [-0.53, 0.168, z], [0.53, 0.168, z], 0.045, 0.04);
      bar(b, [-0.29, 0.168, 0.29], [0.29, 0.168, 0.29], 0.045, 0.04);
      cross2(b, [-0.5, 0.1], [-0.25, 0.3], 0.05, 0.16, 0.026);
      cross2(b, [0.5, 0.1], [0.25, 0.3], 0.05, 0.16, 0.026);
      boards(b, y0, -0.47, 0.13, () => [-0.52, 0.52], DECKS[2], 0.086);
      boards(b, y0, 0.13, 0.33, () => [-0.3, 0.3], DECKS[2], 0.07);
      bridge(b, [0, 0.215, 0.32], [0, 0.05, 0.7], 0.25, { tones: DECKS[2], beam: () => oaken(b) });
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        b.use(LIME, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(w, d, 0.03), [[0, y0], [0, y1]], false);
        walls(b, w, d, (len, side) => {
          if (side % 2 === 0) both((s) => b.move(s * 0.3, 0, 0, () => weave(b, sheer(0.22, y0, y0 + 0.17), 4, 4, ['#b39a55', '#d9c67e'], 0.01)));
          else weave(b, sheer(len - 0.05, y0, y0 + 0.17), 6, 4, ['#b39a55', '#d9c67e'], 0.01);
          b.use(PATINA, { vary: 0.02, snow: 0.1 });
          timber(b, -len / 2, y0 + 0.184, len / 2, y0 + 0.184, 0.028, 0.02);
        });
        for (const x of [-1, 1]) for (const z of [-1, 1]) { bundle(b, [[x * w * 0.5, y0, z * d * 0.5], [x * w * 0.5, y1, z * d * 0.5]], 0.04, [0, 0, 1], 6, DRY, false); cuff(b, [x * w * 0.5, 0.4, z * d * 0.5], [0, 1, 0], 0.05, [0, 0, 1]); }
        b.move(0, y0 + 0.015, d / 2, () => roundDoor(b, 0.13, { frame: '#7b5b38', sill: DECKS[2][1] }));
        b.turn(Math.PI / 2, () => both((s) => reedwall(b, nave, s * 0.42, 0.52, 9)));
      });
      // Le porche : deux colonnes de roseau hautes comme la halle, un bouclier au cintre.
      b.move(0, 0, nz, () => reedwall(b, porch, 0.13, 0.55, 6));
      both((s) => mast(b, s * 0.225, nz + 0.17, y0, 1.12, 0.042));
      b.move(0, 0.7, nz + 0.165, () => bronzeShield(b, 0.085));
    },
    roof: (b) => {
      b.move(0, 0, cz, () => b.turn(Math.PI / 2, () => {
        const tip = reeded(b, nave, { rows: 5, ribs: [-0.95, -0.42, 0.42, 0.95], keel: 0.05, horn: 0.13, foot: 0.5, width: 0.13 });
        both((s) => frieze(b, flank(nave, s), 0.58, 0.82, 11, 0.068, 0.075));
        both((s) => b.move(0, tip[1] - 0.015, s * tip[2], () => b.turn(s > 0 ? -Math.PI / 2 : Math.PI / 2, () => beak(b, 0.95))));
      }));
      b.move(0, 0, nz, () => { both((s) => thatch(b, flank(porch, s), { rows: 3, width: 0.12 })); rib(b, porch, 0.92, 0.058, 0.026, 0.5); keel(b, porch, 0.032, 0.03); });
      // La lanterne à fumée, un petit berceau perché.
      b.move(0, 0, cz, () => b.turn(Math.PI / 2, () => {
        oaken(b);
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * 0.085, 1.1, z * 0.1], [x * 0.09, 1.31, z * 0.1]], 0.014, 5);
        both((s) => thatch(b, flank(lantern, s), { rows: 2, width: 0.1, thick: 0.026 }));
        keel(b, lantern, 0.026, 0.04);
      }));
      pennon(b, [0, 1.5, cz], 0.3, 0.012, 0.28);
    },
    trade: (b) => { herald(b, 2); beacon(b, 2); },
    decor: (b) => {
      jar(b, 0.4, 0.075, 0.85, CLAY, y0); jar(b, 0.31, 0.09, 0.62, '#b8613a', y0); basket(b, -0.38, 0.08, 0.75, '#9fb8bf', y0, 7);
      b.move(-0.3, 0.02, 0.56, () => b.turn(0.15, () => canoe(b, 0.34, 0.115, 0.06, { band: true })));
      rush(b, 0.63, 0.12, 1, 2); rush(b, -0.63, -0.05, 1.1, 2); rush(b, -0.56, -0.38, 1.1); rush(b, 0.58, -0.36, 1.2, 2);
      pads(b, 0.24, 0.55, 3, '#f1a9bd'); pads(b, 0.62, 0.24, 2);
    },
  };
})();

/** Moyen Âge : la halle sous son grand chaume, et le beffroi qui enjambe le pont, les pieds dans l'eau. */
const mereHall: Craft = (() => {
  const [cz, w, d, y0, y1] = [-0.2, 0.86, 0.5, 0.25, 0.64];
  const roof = bonnet({ z: cz, w: 1.12, d: 0.82, round: 0.2, low: 0.57, high: 1.26, ridge: 0.3, belly: 0.04 });
  const cap = bonnet({ z: 0.19, w: 0.46, d: 0.46, round: 0.15, low: 1.62, high: 2.02, ridge: 0.02, belly: 0.02 });
  const tz = 0.19;
  return {
    seed: 4113,
    base: (b) => {
      basin(b, 3, shore(0.73, 2), 8);
      const legs: Flat[] = [[-0.42, 0.04], [0.42, 0.04], [-0.42, -0.44], [0.42, -0.44], [-0.42, -0.2], [0.42, -0.2], [-0.14, -0.44], [0.14, -0.44]];
      trestles(b, legs, 0.22, [[0, 4], [4, 2], [1, 5], [5, 3], [2, 6], [7, 3]], 0.066);
      oak(b);
      for (const z of [0.05, -0.44]) bar(b, [-0.47, 0.21, z], [0.47, 0.21, z], 0.055, 0.05);
      boards(b, y0, -0.47, 0.1, () => [-0.46, 0.46], DECKS[3], 0.095);
      boards(b, y0, 0.1, 0.36, () => [-0.17, 0.17], DECKS[3], 0.07);
      bridge(b, [0, 0.24, 0.35], [0, 0.05, 0.71], 0.24, { tones: DECKS[3], beam: () => oak(b), rise: 0.06, rail: 0.13 });
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        b.use(LIMED, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(w, d), [[0, y0], [0, y1]], false);
        walls(b, w, d, (len, side) => framed(b, len, y0, y1, side % 2 ? 4 : 6, { t: 0.036, brace: side === 2 ? 'none' : 'ends', skip: side ? [] : [3] }));
        b.move(0, y0 + 0.012, d / 2, () => roundDoor(b, 0.13, { frame: OAK, sill: DECKS[3][1], metal: '#4a4542' }));
        both((s) => b.move(s * 0.285, y0 + 0.12, d / 2 + 0.004, () => sash(b, 0.11, 0.15, { frame: OAK, lit: true, round: true, bars: [1, 2] })));
        both((s) => b.turn((s * Math.PI) / 2, () => b.move(0, y0 + 0.13, w / 2 + 0.004, () => sash(b, 0.1, 0.13, { frame: OAK, round: true, bars: [1, 1] }))));
      });
      // Le beffroi : quatre pieds dans l'eau, une chambre en encorbellement, la cloche à l'air.
      b.move(0, 0, tz, () => {
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          b.use(ASHLAR[1], { vary: 0.07, snow: 0.4 }).move(x * 0.17, 0, z * 0.15, () => b.lathe([[0.066, -0.3], [0.06, 0.06], [0.04, 0.075]], 7, { smooth: false }));
          oak(b);
          bar(b, [x * 0.17, 0.05, z * 0.15], [x * 0.145, 0.82, z * 0.135], 0.056);
        }
        both((s) => { b.use(OAK, { vary: 0.06, snow: 0.3 }); b.move(s * 0.155, 0, 0, () => { bar(b, [0, 0.07, -0.14], [0, 0.24, 0.14], 0.026); bar(b, [0, 0.07, 0.14], [0, 0.24, -0.14], 0.026); }); });
        // Deux écharpes en ogive au-dessus du passage.
        oak(b);
        for (const z of [-1, 1]) both((s) => b.tube([[s * 0.15, 0.6, z * 0.145], [s * 0.1, 0.72, z * 0.145], [0, 0.8, z * 0.145]], 0.02, 5));
        b.use(LIMED, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(0.34, 0.33), [[-0.02, 0.8], [0, 0.82], [0, 1.24]], false);
        b.use(OAK, { vary: 0.05, snow: 0.3 }).face([[-0.17, 0.8, -0.16], [0.17, 0.8, -0.16], [0.17, 0.8, 0.16], [-0.17, 0.8, 0.16]]);
        walls(b, 0.34, 0.33, (len, side) => { framed(b, len, 0.82, 1.24, 2, { t: 0.032, brace: side ? 'cross' : 'none', skip: side ? [] : [1] }); if (!side) b.move(0, 1.035, 0.012, () => clock(b, 0.105)); });
        // La chambre de la cloche.
        b.use(OAK, { vary: 0.05, snow: 0.6 });
        loft(b, oblong(0.38, 0.37), [[0, 1.24], [0.015, 1.25], [0.015, 1.275], [0, 1.28]]);
        for (const x of [-1, 1]) for (const z of [-1, 1]) bar(b, [x * 0.145, 1.27, z * 0.14], [x * 0.145, 1.66, z * 0.14], 0.036);
        walls(b, 0.32, 0.31, (len) => { oak(b); timber(b, -len / 2, 1.33, len / 2, 1.33, 0.024, 0.014); for (const s of [-1, 1]) b.tube([[s * 0.13, 1.5, 0], [s * 0.08, 1.58, 0], [0, 1.61, 0]], 0.013, 4); });
        b.use('#d8963a', { vary: 0.02, snow: 0.1 });
        b.move(0, 1.36, 0, () => b.lathe([[0.09, 0], [0.092, 0.016], [0.066, 0.06], [0.054, 0.13], [0.02, 0.165], [0, 0.17]], 11));
        b.use('#4a4542', { snow: 0.1 }).tube([[0, 1.32, 0], [0, 1.4, 0]], [0.018, 0.01], 5);
      });
    },
    roof: (b) => {
      combed(b, roof, { n: 32, rows: 5, thick: 0.085 });
      crest(b, roof, 22, { thick: 0.085, point: 0.11 });
      both((s) => swans(b, s * 0.29, 1.31, cz, 0.75));
      combed(b, cap, { n: 18, rows: 3, thick: 0.05 });
      crest(b, cap, 14, { v0: 0.42, v1: 0.72, thick: 0.05, point: 0.16 });
      metal(b, '#d9a441');
      b.move(0, 2.02, tz, () => { b.lathe([[0.03, 0], [0.012, 0.05], [0.024, 0.075], [0.008, 0.1], [0, 0.2]], 7); });
      // La cheminée de pierre, du côté opposé au feu.
      b.move(-0.36, 0, -0.38, () => { b.use(ASHLAR[1], { vary: 0.05, snow: 0.4 }).lathe([[0.066, 0.7], [0.06, 1.34]], 8, { smooth: false }); b.use(ASHLAR[2], { vary: 0.04, snow: 0.8 }).lathe([[0.06, 1.32], [0.08, 1.34], [0.08, 1.38], [0.045, 1.385]], 8); });
    },
    trade: (b) => { herald(b, 3); beacon(b, 3); },
    decor: (b) => {
      duck(b, 0.2, 0.6, 0.4); duck(b, -0.24, 0.6, 2.4, false, 0.85);
      b.move(0.58, 0.025, 0.1, () => b.turn(Math.PI / 2 - 0.1, () => canoe(b, 0.36, 0.13, 0.065, { out: '#5e4430', blunt: true })));
      rush(b, -0.62, 0.05, 1, 2); rush(b, -0.58, -0.36, 1.1, 2); rush(b, 0.6, -0.34, 1.15, 2); rush(b, 0.62, 0.36, 0.8);
      pads(b, -0.6, 0.18, 3, '#fff0d8'); pads(b, 0.27, 0.5, 2);
    },
  };
})();

/** Industrie : un vapeur à aubes amarré pour toujours, devenu mairie. L'horloge à la timonerie, deux cheminées couronnées. */
const steamerHall: Craft = (() => {
  const cz = -0.17;
  const plan: Flat[] = [[-0.36, 0.27], [0.4, 0.27], [0.44, 0.22], [0.44, -0.22], [0.4, -0.27], [-0.36, -0.27], [-0.52, -0.17], [-0.62, -0.06], [-0.64, 0], [-0.62, 0.06], [-0.52, 0.17]];
  /** Un pont, son liston blanc, ses poteaux tournés et sa dentelle. */
  const gallery = (b: Builder, w: number, d: number, y0: number, y1: number, n: number): void => {
    walls(b, w, d, (len, side) => {
      if (side === 2) return;
      const m = side % 2 ? 2 : n;
      for (let k = 0; k <= m; k++) {
        const x = (k / m - 0.5) * len;
        if (side % 2 === 0 || k < m) { white(b); b.tube([[x, y0, 0], [x, y1, 0]], 0.0105, 5); }
        if (k < m) { const l = len / m; for (const q of [0, 1]) { white(b); const e = x + q * l; const t = q ? -1 : 1; b.face([[e, y1 - 0.075, 0.004], [e + t * l * 0.5, y1 - 0.012, 0.004], [e, y1 - 0.012, 0.004]]); b.face([[e, y1 - 0.012, 0.004], [e + t * l * 0.5, y1 - 0.012, 0.004], [e, y1 - 0.075, 0.004]]); } }
      }
      if (side) railing(b, seq(m).map((f): Vec3 => [(f - 0.5) * len, y0, 0]), 0.095, () => white(b));
      else both((s) => railing(b, seq(2).map((f): Vec3 => [s * lerp(0.14, len / 2, f), y0, 0]).sort((p, q) => p[0] - q[0]), 0.095, () => white(b)));
    });
  };
  return {
    seed: 4115,
    base: (b) => {
      basin(b, 4, shore(0.72, 3), 8);
      b.move(0, 0, cz, () => {
        b.use(RUST, { vary: 0.03, snow: 0.1 });
        loft(b, plan, [[-0.05, -0.15], [-0.01, 0.045], [0, 0.065]], false);
        b.use(PLATE, { vary: 0.02, snow: 0.3 });
        loft(b, plan, [[0, 0.065], [0.012, 0.19]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.7 });
        loft(b, plan, [[0.012, 0.185], [0.032, 0.19], [0.032, 0.215], [0.01, 0.22]], false);
        b.use(DECKS[4][0], { vary: 0.02, snow: 0.8 });
        loft(b, plan, [[0.012, 0.217], [-0.02, 0.22]]);
        metal(b, '#7d9391');
        rivets(b, [-0.34, 0.09, 0.276], [0.38, 0.09, 0.276], 16, [0, 0, 1]);
        rivets(b, [-0.34, 0.165, 0.284], [0.38, 0.165, 0.284], 16, [0, 0, 1]);
        for (const x of [-0.28, 0.28]) b.move(x, 0.127, 0.272, () => porthole(b, 0.026, { ring: () => metal(b, BRASS), pane: LAMP, glow: 2 }));
      });
      // Les ducs-d'Albe où il est amarré, et la passerelle.
      screws(b, [[-0.2, 0.2], [0.2, 0.2]], 0.17);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }).move(0, 0.16, 0.18, () => loft(b, oblong(0.46, 0.22, 0.03), [[0, 0], [0.012, 0.01], [0.012, 0.05], [0, 0.06]]));
      bridge(b, [0, 0.215, 0.29], [0, 0.06, 0.69], 0.24, { tones: DECKS[4], beam: () => iron(b), rail: 0.13, step: 0.05 });
    },
    walls: (b) => {
      b.move(-0.02, 0, cz, () => {
        // Le pont des bureaux, en brique ; au-dessus, le salon blanc.
        b.use(BRICK, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(0.72, 0.36), [[0, 0.22], [0, 0.52]], false);
        walls(b, 0.72, 0.36, (len, side) => {
          bricks(b, len, 0.25, 0.24, KILN, 0.35);
          const at = side % 2 ? [0] : side ? [-0.24, 0, 0.24] : [-0.25, 0.25];
          for (const x of at) b.move(x, 0.29, 0, () => sash(b, 0.11, 0.17, { frame: SHELLAC, lit: side === 0, round: true, bars: [1, 2] }));
        }, [0, 1, 2, 3]);
        b.use(SHELLAC, { vary: 0.01, snow: 0.2 });
        loft(b, oblong(0.6, 0.28), [[0, 0.55], [0, 0.82]], false);
        walls(b, 0.6, 0.28, (len, side) => { const n = side % 2 ? 2 : 6; for (let k = 0; k < n; k++) if (side || Math.abs(k - 2.5) > 1) b.move(((k + 0.5) / n - 0.5) * len, 0.62, 0, () => sash(b, 0.055, 0.13, { frame: '#5f8886', lit: k % 2 === 0, round: true, bars: [0, 1], edge: 0.012 })); });
      });
      // La timonerie-beffroi, à l'aplomb de la porte.
      b.move(0, 0, 0.09, () => {
        b.use(BRICK, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(0.26, 0.24), [[0, 0.22], [0, 1.02]], false);
        walls(b, 0.26, 0.24, (len, side) => { if (side !== 2) bricks(b, len, 0.5, 0.5, KILN, 0.35); });
        quoins(b, 0.26, 0.24, 0.22, 1.02, 0.06, 0.036);
        b.move(0, 0.23, 0.12, () => roundDoor(b, 0.125, { frame: DRESSED, sill: DRESSED, metal: BRASS }));
        b.move(0, 0.66, 0.12, () => sash(b, 0.1, 0.16, { frame: SHELLAC, lit: true, round: true, bars: [1, 2] }));
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(0.26, 0.24), [[0, 1.0], [0.03, 1.03], [0.03, 1.06], [0, 1.07]]);
        b.use(SHELLAC, { vary: 0.01, snow: 0.2 });
        loft(b, oblong(0.25, 0.23), [[0, 1.06], [0, 1.34]], false);
        walls(b, 0.25, 0.23, (len, side) => { if (side === 2) return; b.move(0, 1.2, 0.002, () => clock(b, side ? 0.085 : 0.1)); });
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(0.25, 0.23), [[0, 1.33], [0.035, 1.35], [0.035, 1.375], [0, 1.385]]);
      });
    },
    roof: (b) => {
      b.move(-0.02, 0, cz, () => {
        for (const [w, d, y] of [[0.86, 0.52, 0.52], [0.72, 0.42, 0.82]]) { b.use(SHELLAC, { vary: 0.01, snow: 0.4 }); loft(b, oblong(w, d, 0.05, 2), [[-0.02, y - 0.012], [0.01, y], [0.01, y + 0.022]], false); b.use(ZINC[1], { vary: 0.02, snow: 1 }); loft(b, oblong(w, d, 0.05, 2), [[0.01, y + 0.02], [-0.02, y + 0.034]]); }
        gallery(b, 0.82, 0.48, 0.22, 0.51, 6);
        b.move(0, 0, 0, () => gallery(b, 0.7, 0.42, 0.55, 0.81, 6));
        // Le bandeau du joueur au bord des deux toits.
        walls(b, 0.89, 0.55, (len, side) => { if (side === 2) return; const n = side % 2 ? 6 : 10; for (let k = 0; k < n; k++) { const [x0, x1] = [k / n - 0.5, (k + 1) / n - 0.5].map((f) => f * len * 0.96); striped(b)(k); b.face([[x0, 0.505, 0.002], [(x0 + x1) / 2, 0.462, 0.002], [x1, 0.505, 0.002], [x1, 0.545, -0.002], [x0, 0.545, -0.002]]); } });
      });
      // Le dôme de zinc de la timonerie, sa flèche.
      b.move(0, 0, 0.09, () => {
        const dome = pans(0.33, 0.07, 1.38, 1.72, 0.05, 0.31, 0.07);
        dome.forEach((p) => seamed(b, p, 3, 4, { paint: (i, j) => (j === 1 ? striped(b)(i) : b.use(ZINC[(i + j) % 3], { vary: 0.03, snow: 0.9 })) }));
        metal(b, BRASS);
        b.move(0, 1.7, 0, () => b.lathe([[0.05, 0], [0.05, 0.02], [0.022, 0.04], [0.03, 0.08], [0.01, 0.11], [0.008, 0.2]], 8));
      });
      pennon(b, [0, 1.86, 0.09], 0.24, 0.009, 0.24);
      both((s) => b.move(s * 0.24 - 0.02, 0.85, cz - 0.03, () => funnel(b, 0.86, 0.05)));
      iron(b);
      b.tube([[-0.26, 1.42, cz - 0.03], [0.22, 1.42, cz - 0.03]], 0.008, 4);
      metal(b, BRASS);
      b.move(-0.02, 1.42, cz - 0.03, () => b.ball(0.035, 0.035, 0.035, { detail: 1 }));
    },
    trade: (b) => {
      // La roue de poupe, à l'arrière.
      b.move(0.52, 0.2, cz, () => wheel(b, 0.21, 0.4, { rim: () => b.use('#b2503d', { vary: 0.02, snow: 0.3 }), spoke: () => white(b), slat: () => b.use('#b2503d', { vary: 0.04, snow: 0.3 }), slats: 10, spokes: 4, n: 14 }));
      iron(b);
      both((s) => bar(b, [0.4, 0.235, cz + s * 0.225], [0.55, 0.2, cz + s * 0.225], 0.03));
      herald(b, 4); beacon(b, 4);
    },
    decor: (b) => {
      b.use('#4a4542', { snow: 0.2 }).tube([[-0.6, 0.2, cz], [-0.63, 0.1, cz + 0.06], [-0.62, 0, cz + 0.1]], 0.008, 4);
      gaslight(b, 0.2, 0.62, 0.36);
      rush(b, -0.62, 0.12, 0.9); rush(b, -0.55, -0.44, 1.05, 2); rush(b, 0.5, -0.5, 1.05, 2); rush(b, 0.63, 0.22, 0.8);
      pads(b, -0.25, 0.55, 3, '#f7d774'); pads(b, 0.62, 0.1, 2);
    },
  };
})();

/** Atome : la bouée-mairie, son toit plissé, et l'aquarium en coupole. */
const buoyHall: Craft = (() => {
  const cz = -0.14;
  const [r0, r1] = [0.31, 0.47];
  return {
    seed: 4117,
    base: (b) => {
      basin(b, 5, shore(0.72, 1), 9);
      b.move(0, 0, cz, () => {
        donut(b, 0.42, 0.115, 0.085, 32, 8, (i) => (Math.floor(((i + 2) % 32) / 4) % 2 ? b.use(SHELLAC, { vary: 0.005, snow: 0.6 }) : b.use(WHITE, { tint: 1, vary: 0.005, snow: 0.6 })));
        // La filière tout autour, comme sur une vraie bouée.
        for (let k = 0; k < 8; k++) { b.use('#e8c98a', { vary: 0.03, snow: 0.3 }).tube([0, 0.25, 0.5, 0.75, 1].map((f): Vec3 => polar((k + f) / 8, 0.545 + 0.012 * Math.sin(f * Math.PI), 0.11 - 0.045 * Math.sin(f * Math.PI))), 0.009, 4); }
        b.use(TERRAZZO, { vary: 0.01, snow: 0.6 }).lathe([[0.36, 0.1], [0.36, 0.19], [0, 0.192]], 24);
      });
      b.use(TERRAZZO, { vary: 0.02, snow: 0.8 });
      for (const [y, z] of [[0.19, 0.27], [0.145, 0.35], [0.1, 0.43]]) b.move(0, y - 0.05, z, () => b.box(0.28, 0.05, 0.1, { bevel: 0.008 }));
      bridge(b, [0, 0.085, 0.47], [0, 0.06, 0.7], 0.26, { tones: DECKS[5], beam: () => white(b), step: 0.05 });
      for (const s of [-1, 1]) handrail(b, [[s * 0.15, 0.19, 0.27], [s * 0.15, 0.1, 0.43]], 0.13);
    },
    walls: (b) => b.move(0, 0, cz, () => {
      b.use(SEA, { glow: 1, vary: 0.01, snow: 0.1 }).lathe([[r0, 0.19], [r0, 0.6]], 24);
      for (let k = 0; k < 16; k++) around(b, k / 16, r0, 0, () => { if (k !== 0) { white(b); timber(b, 0, 0.19, 0, 0.6, 0.02, 0.016); } if (k % 3 === 2) b.use(LAMP, { glow: 2, vary: 0.02, snow: 0 }).face(box(0.09, 0.2, 0.06, 0.34).map(([x, y]): Vec3 => [x, y, 0.006])); });
      b.use(PINK, { vary: 0.01, snow: 0.3 }).lathe([[r0 + 0.012, 0.19], [r0 + 0.012, 0.27], [r0, 0.275]], 24);
      b.move(0, 0.2, r0, () => roundDoor(b, 0.13, { frame: SHELLAC, sill: TERRAZZO, metal: CHROME, deep: 0.05 }));
    }),
    roof: (b) => {
      b.move(0, 0, cz, () => {
        // Le toit plissé : seize plis, un creux entre deux.
        const n = 16;
        const at = (k: number, f: number): Vec3 => { const up = k % 2 ? 0 : 1; return polar(k / (n * 2), lerp(r1 + (up ? 0.03 : 0), 0.13, f), lerp(up ? 0.68 : 0.57, up ? 0.84 : 0.8, f)); };
        for (let k = 0; k < n * 2; k++) {
          const paint = (): void => void (Math.floor(((k + 1) % (n * 2)) / 2) % 2 ? b.use(SHELLAC, { vary: 0.01, snow: 1 }) : b.use(WHITE, { tint: 1, vary: 0.01, snow: 1 }));
          paint(); b.face([at(k, 0), at(k + 1, 0), at(k + 1, 1), at(k, 1)]);
          b.use('#d9cbb0', { vary: 0.01, snow: 0 }).face([at(k, 1), at(k + 1, 1), at(k + 1, 0), at(k, 0)].map(([x, y, z]): Vec3 => [x, y - 0.018, z]));
          b.use(MUSTARD, { vary: 0, snow: 0.4 }).tube([at(k, 0), at(k + 1, 0)], 0.011, 4);
        }
        for (let k = 0; k < 8; k++) { metal(b, CHROME); const [p, q] = [polar((k + 0.5) / 8, 0.36, 0.17), polar((k + 0.5) / 8, 0.44, 0.6)]; b.tube([p, q], 0.008, 4); }
        // L'aquarium : l'eau du marais sous globe, ses poissons rouges contre la vitre.
        white(b);
        b.lathe([[0.15, 0.78], [0.17, 0.83], [0.16, 0.86], [0.13, 0.87]], 16);
        b.use('#7fd3d8', { glow: 1, vary: 0, snow: 0.2 }).move(0, 1.04, 0, () => b.ball(0.225, 0.215, 0.225, { detail: 2 }));
        metal(b, CHROME);
        for (const [y, r] of [[1.04, 0.229], [1.17, 0.18]]) b.tube(seq(20).map((u) => polar(u, r, y)), 0.007, 4);
        for (let k = 0; k < 7; k++) { const u = k / 7 + 0.03; const y = 1.0 + 0.1 * Math.sin(k * 2.2); const r = 0.225 * Math.sqrt(Math.max(0, 1 - ((y - 1.04) / 0.215) ** 2)); around(b, u, r + 0.002, y, () => b.roll(0.25 * Math.sin(k * 3), () => b.size(k % 2 ? 1 : -1, 1, 1, () => fish(b, 0.95, k % 3 ? '#f28a3c' : '#f6c443')))); }
        b.use('#5fae7a', { vary: 0.06, snow: 0 });
        for (let k = 0; k < 9; k++) around(b, k / 9, 0.17, 0.89, () => b.blade([0, 0, 0], [0.2 * Math.sin(k), 1, 0.38], 0.13, 0.03, [0, 0.3, 1]));
        white(b);
        b.lathe([[0.075, 1.235], [0.07, 1.27], [0.03, 1.29], [0.018, 1.31]], 14);
        metal(b, CHROME);
        b.tube([[0, 1.28, 0], [0, 1.72, 0]], [0.016, 0.008], 6);
        b.move(0, 1.74, 0, () => starburst(b, 0.15, 14));
        for (const y of [1.42, 1.52]) { b.use(y > 1.5 ? MUSTARD : PINK, { vary: 0, snow: 0.5 }).move(0, y, 0, () => b.lathe([[0.01, -0.012], [0.055, 0], [0.01, 0.012]], 12)); }
      });
    },
    trade: (b) => { herald(b, 5); beacon(b, 5); },
    decor: (b) => {
      b.move(-0.3, LEVEL, 0.58, () => b.turn(0.1, () => airboat(b, LEMON, 0.66)));
      for (const [x, z, c] of [[0.2, 0.6, '#f0725c'], [0.63, 0.16, MUSTARD], [-0.64, 0.02, MINT]] as const) b.move(x, LEVEL, z, () => { b.use(c, { vary: 0, snow: 0.3 }).ball(0.036, 0.03, 0.036, { detail: 1 }); white(b); b.lathe([[0.036, -0.004], [0.04, 0.004], [0.036, 0.012]], 9); });
      rush(b, -0.6, -0.3, 0.9, 2); rush(b, 0.6, -0.32, 0.95, 2); rush(b, 0.1, -0.68, 0.8);
      pads(b, 0.6, 0.02, 3, '#f7a8b8'); pads(b, -0.58, 0.14, 2);
    },
  };
})();

/** Étoiles : le grand lotus. La maison commune est son cœur à graines, l'eau tombe de pétale en pétale. */
const lotusHall: Craft = (() => {
  const cz = -0.08;
  const wide = bend([[0.22, 0.1], [0.46, 0.15], [0.6, 0.3], [0.65, 0.52]]);
  const high = bend([[0.2, 0.12], [0.36, 0.3], [0.42, 0.62], [0.46, 0.9], [0.56, 1.14]]);
  const small = bend([[0.27, 0.1], [0.38, 0.14], [0.43, 0.26], [0.42, 0.4]]);
  return {
    seed: 4119,
    base: (b) => {
      basin(b, 6, shore(0.71, 2), 9);
      b.move(0, 0, cz, () => lily(b, 0.57, 0.085, { notch: 0.5, veins: 10, n: 28 }));
      for (const [z, r, y] of [[0.52, 0.12, 0.085], [0.65, 0.085, 0.055]]) b.move(0, y, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[r * 0.7, -0.05], [r, -0.01], [r, 0], [0, 0.002]], 14); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r, -0.008], [r * 1.05, 0], [r * 0.97, 0.006]], 14); });
    },
    walls: (b) => b.move(0, 0, cz, () => {
      // Le cœur : une cosse de lotus, évasée, dont les graines luisent.
      ceramic(b);
      b.lathe([[0.24, 0.1], [0.262, 0.2], [0.25, 0.5], [0.19, 0.78]], 18);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.2, 0.76], [0.212, 0.78], [0.19, 0.8]], 18);
      b.use('#c6d58a', { vary: 0.03, snow: 0.3 });
      b.lathe([[0.185, 0.78], [0.17, 0.86], [0.19, 1.0], [0.25, 1.15], [0.255, 1.19], [0.24, 1.2]], 18, { smooth: false });
      b.use(CELADON[1], { vary: 0.02, snow: 0.7 }).lathe([[0.242, 1.197], [0.2, 1.207], [0, 1.212]], 18);
      for (let k = 0; k < 11; k++) { const [u, r] = k < 7 ? [k / 7, 0.18] : [(k - 7) / 4 + 0.1, 0.08]; const p = polar(u, r, 1.207); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(...p, () => b.lathe([[0.034, -0.002], [0.034, 0.01], [0.024, 0.012]], 9)); lit(b, k % 3 ? AMBER : AQUA, 2); b.move(...p, () => b.ball(0.024, 0.022, 0.024, { detail: 0 })); }
      for (const u of [-0.07, 0, 0.07]) around(b, u, 0.238, 0.52, () => { lit(b, AMBER, 2); b.pitch(-0.2, () => b.ball(0.026, 0.055, 0.012, { detail: 0 })); });
      b.move(0, 0.105, 0.25, () => roundDoor(b, 0.135, { frame: CERAMIC, sill: CELADON[1], metal: GOLD, deep: 0.05 }));

    }),
    roof: (b) => b.move(0, 0, cz, () => {
      // Grand ouvert devant : les pétales hauts derrière et aux côtés, deux petits au pied de la porte.
      corolla(b, 7, 0.15, high, { spin: 1 / 14, nu: 5, nv: 8, skip: [0, 6], tip: '#ee94aa', under: '#ffb9c6' });
      corolla(b, 7, 0.16, wide, { spin: 0, nu: 5, nv: 5, skip: [0, 1, 6], tip: '#f2a5b6', under: '#ffc8d0' });
      corolla(b, 2, 0.11, small, { spin: 0.14, nu: 3, nv: 4, skip: [1], tip: '#f2a5b6' });
      corolla(b, 2, 0.11, small, { spin: -0.14, nu: 3, nv: 4, skip: [1], tip: '#f2a5b6' });
      b.move(0, 1.4, 0, () => halo(b, 0.33, 0.08, 24));
      // Les étamines d'or, une perle d'eau au bout.
      for (let k = 0; k < 10; k++) { const p = polar(k / 10 + 0.05, 0.14, 1.46 + (k % 2) * 0.06); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube([polar(k / 10 + 0.05, 0.05, 1.2), polar(k / 10 + 0.05, 0.08, 1.35), p], [0.007, 0.006, 0.004], 4); lit(b, AMBER, 2); b.move(...p, () => b.ball(0.018, 0.022, 0.018, { detail: 0 })); }
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube([[0, 1.2, 0], [0, 1.78, 0]], [0.014, 0.006], 6);
      b.move(0, 1.82, 0, () => pearl(b, 0.055));
    }),
    trade: (b) => {
      b.move(0, 0, cz, () => { for (const u of [0.115, 0.885]) { fall(b, u, 0.05, [0.25, 1.17], [0.3, 0.1], 5); fall(b, u, 0.05, [0.55, 0.12], [0.61, LEVEL], 2); } });
      herald(b, 6); beacon(b, 6);
    },
    decor: (b) => {
      bellflower(b, 0.57, 0.12, 0.62, [0.06, 0.06]); bellflower(b, -0.6, 0.06, 0.5, [-0.05, 0.05], 0.85);
      for (const [x, z, a] of [[0.24, 0.56, 0.6], [-0.26, 0.58, 2.6], [0.64, -0.12, 1.9]]) carp(b, x, z, a, 1, '#ffb27a');
      pads(b, -0.22, 0.6, 2, BLUSHED); rush(b, -0.56, -0.4, 0.9, 2); rush(b, 0.56, -0.42, 0.95, 2);
    },
  };
})();

// -------------------- les réserves, comme dans la prairie

/** Des troncs couchés vers l'avant, rang sur rang. */
function trunks(b: Builder, x: number, y: number, z: number, o: { n: number; rows: number; r?: number; len?: number; bark?: readonly string[]; cut?: string; jag?: number }): void {
  const { n, rows, r = 0.04, len = 0.32, bark = ['#8f6745', '#9d7550'], cut = '#e2bd8a', jag = 0.03 } = o;
  for (let row = 0; row < rows; row++) for (let k = 0; k < n - row; k++) {
    const [px, py] = [x + (k + row / 2) * r * 2.04, y + r + row * r * 1.77];
    const [z0, z1] = [z - b.random() * jag, z + len + b.random() * jag];
    b.use(bark[(k + row) % bark.length], { vary: 0.07, snow: 0.6 }).tube([[px, py, z0], [px, py, z1]], r, 8);
    b.use(cut, { vary: 0.05, snow: 0.3 }).face(circle(px, py, z1, r, 8)).face(circle(px, py, z0, r, 8, -1));
    b.use(mix(cut, '#9a6a3a', 0.35), { vary: 0.03, snow: 0.3 }).face(circle(px, py, z1 + 0.002, r * 0.52, 8));
  }
}
/** Un tonneau : douves, fond, deux cercles. */
function cask(b: Builder, s = 1, wood: string = WOOD, iron = '#6b7075', skin: { tint?: 0 | 1; glow?: 0 | 1 } = {}): void {
  b.size(s, s, s, () => {
    b.use(wood, { vary: 0.05, snow: 0.4, ...skin }).lathe([[0.066, 0], [0.083, 0.06], [0.083, 0.12], [0.066, 0.18]], 10);
    b.use(mix(wood, '#f0d2a0', 0.4), { vary: 0.03, snow: 0.7 }).lathe([[0.067, 0.179], [0.057, 0.181], [0.055, 0.17], [0, 0.17]], 10);
    b.use(iron, { vary: 0.02, snow: 0.3 });
    b.lathe([[0.0785, 0.036], [0.0835, 0.054]], 10).lathe([[0.0835, 0.126], [0.0785, 0.144]], 10);
  });
}
/** Un grand foudre couché, son fond vers +z. */
function tun(b: Builder, r: number, len: number): void {
  b.pitch(Math.PI / 2, () => {
    b.use(WOOD, { vary: 0.04, snow: 0.3 }).lathe([[r * 0.86, -len / 2], [r, 0], [r * 0.86, len / 2], [r * 0.78, len / 2], [r * 0.76, len / 2 - 0.012]], 14);
    b.use('#c99a62', { vary: 0.03, snow: 0.1 }).lathe([[r * 0.78, len / 2 - 0.011], [0, len / 2 - 0.01]], 14);
    b.use('#4a4542', { vary: 0.02, snow: 0.2 });
    for (const [a, c] of [[0.24, 0.38], [-0.38, -0.24]]) { const q = (f: number): number => r * (1 - 0.14 * Math.abs(f) * 2) + 0.004; b.lathe([[q(a), len * a], [q(c), len * c]], 14); }
  });
  b.use('#7a4f2e', { vary: 0.03, snow: 0.1 }).move(0, 0, len / 2 - 0.009, () => { plate(b, box(r * 1.5, r * 0.16, 0, r * 0.12), 0.008); plate(b, box(r * 0.2, r * 0.2, 0, -r * 0.62), 0.022); });
}
/** Une caisse : ses planches, son cadre, une écharpe. */
function crate(b: Builder, w: number, h: number, d: number, wood = '#c99a62', frame = '#a5764a', lid = frame): void {
  b.use(wood, { vary: 0.05, snow: 0.6 });
  loft(b, square(w, d), [[0, 0], [0, h]]);
  const t = Math.min(w, h, d) * 0.15;
  walls(b, w, d, (len) => {
    b.use(frame, { vary: 0.04, snow: 0.4 });
    const strip = (x0: number, y0: number, x1: number, y1: number): void => void b.face([[x0, y0, 0.004], [x1, y0, 0.004], [x1, y1, 0.004], [x0, y1, 0.004]]);
    strip(-len / 2, 0, len / 2, t);
    strip(-len / 2, h - t, len / 2, h);
    strip(-len / 2, t, t - len / 2, h - t);
    strip(len / 2 - t, t, len / 2, h - t);
    b.face([[t - len / 2, t, 0.003], [t * 2 - len / 2, t, 0.003], [len / 2 - t, h - t, 0.003], [len / 2 - t * 2, h - t, 0.003]]);
  });
  b.use(lid, { vary: 0.04, snow: 0.7 });
  for (const s of [-1, 1]) b.face([[s * (w / 2 - t) - t / 2, h + 0.004, d / 2], [s * (w / 2 - t) + t / 2, h + 0.004, d / 2], [s * (w / 2 - t) + t / 2, h + 0.004, -d / 2], [s * (w / 2 - t) - t / 2, h + 0.004, -d / 2]]);
}
/** Un sac de toile ; `grain` le laisse ouvert, plein à ras bord. */
function sack(b: Builder, x: number, y: number, z: number, s: number, color = '#dcc39a', grain = ''): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.04, snow: 0.6 });
    if (!grain) {
      b.lathe([[0.07, 0], [0.093, 0.05], [0.082, 0.125], [0.03, 0.172], [0.052, 0.21], [0, 0.2]], 8, { rough: 0.04 });
      return void b.use(ROPE, { vary: 0.03 }).lathe([[0.034, 0.164], [0.038, 0.18]], 8);
    }
    b.lathe([[0.07, 0], [0.092, 0.05], [0.082, 0.13], [0.097, 0.137], [0.093, 0.155], [0.074, 0.145]], 9, { rough: 0.03 });
    b.use(grain, { vary: 0.04, snow: 0.4 }).lathe([[0.079, 0.14], [0.045, 0.165], [0, 0.175]], 9, { rough: 0.05 });
  }));
}
/** Des pierres taillées, empilées à joints croisés. */
function squared(b: Builder, x: number, y: number, z: number, yaw: number, tones: readonly string[], n = 6, s = 1): void {
  const spots: ReadonlyArray<readonly [number, number, number, number]> = [[-0.078, 0, -0.054, 0], [0.078, 0, -0.054, 0.05], [-0.078, 0, 0.056, 0.03], [0.08, 0, 0.056, -0.04], [-0.02, 1, 0.0, 1.62], [0.095, 1, 0.01, 1.52], [0.03, 2, 0.0, 0.25]];
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => spots.slice(0, n).forEach(([p, row, q, a], k) => {
    b.use(tones[k % tones.length], { vary: 0.05, snow: 0.7 }).move(p, row * 0.079, q, () => b.turn(a, () => loft(b, oblong(0.146, 0.1, 0.01), [[0, 0], [0, 0.066], [-0.01, 0.077]])));
  }))));
}
/** Une grande jarre de réserve, haute comme un enfant, ses cordons et sa frise peinte. */
function pithos(b: Builder, x: number, y: number, z: number, s: number, color: string, lid = false): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.03, snow: 0.3 }).lathe([[0.05, 0], [0.098, 0.1], [0.112, 0.18], [0.092, 0.26], [0.055, 0.3], [0.07, 0.325], [0.07, 0.34], [0.05, 0.34], [0.045, 0.31]], 12);
    b.use(CREAM, { vary: 0.02, snow: 0.2 }).lathe([[0.1105, 0.158], [0.1145, 0.18], [0.1085, 0.206]], 12);
    b.use(mix(color, '#6b3018', 0.45), { vary: 0.02, snow: 0.2 }).lathe([[0.096, 0.086], [0.104, 0.096], [0.1025, 0.106]], 12).lathe([[0.094, 0.248], [0.099, 0.256], [0.088, 0.266]], 12);
    if (lid) b.use(WOOD, { vary: 0.04, snow: 0.6 }).lathe([[0.074, 0.341], [0.074, 0.355], [0.02, 0.36], [0.022, 0.38], [0, 0.382]], 9);
    else b.use('#3b2418', { snow: 0, vary: 0 }).lathe([[0.05, 0.326], [0, 0.327]], 9);
  }));
}
/** Une caisse ronde : un tambour de bois miel, son cercle, son couvercle de céramique. */
function drumlet(b: Builder, s = 1, own = false): void {
  b.size(s, s, s, () => {
    honey(b);
    b.lathe([[0.05, 0], [0.054, 0.078]], 11);
    b.use(own ? WHITE : CERAMIC, { tint: own ? 1 : 0, vary: 0, snow: 0.6 }).lathe([[0.053, 0.024], [0.0545, 0.05]], 11);
    ceramic(b);
    b.lathe([[0.059, 0.074], [0.059, 0.09], [0.031, 0.098]], 11);
    b.use(own ? WHITE : GOLD, { tint: own ? 1 : 0, glow: own ? 0 : 1, vary: 0, snow: 0.4 }).lathe([[0.031, 0.097], [0.026, 0.104], [0, 0.105]], 9);
  });
}
const circle = (x: number, y: number, z: number, r: number, n: number, way = 1): Vec3[] => Array.from({ length: n }, (_, i): Vec3 => [x + Math.cos((i / n) * TAU * way) * r, y + Math.sin((i / n) * TAU * way) * r, z]);
const square = (w: number, d: number): Flat[] => [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]];

// ================================================================= champs

/** Les pieux de la couronne, et la passerelle qui mène à la rive. */
const FIELD6 = 0.77;
/** Un bac en arc de cercle, de `u0` à `u1`, son eau, sa margelle. */
function trough(b: Builder, u0: number, u1: number, r0: number, r1: number, y: number, o: { wall: () => void; lip: () => void; water: string; n?: number; t?: number; foot?: number; glow?: 1 | 3 }): void {
  const { wall, lip, water, n = 6, t = 0.018, foot = -0.15, glow = 1 } = o;
  const at = (k: number, r: number, h: number): Vec3 => polar(lerp(u0, u1, k / n), r, h);
  for (let k = 0; k < n; k++) {
    wall();
    b.face([at(k, r1, foot), at(k + 1, r1, foot), at(k + 1, r1, y), at(k, r1, y)]);
    b.face([at(k + 1, r0, foot), at(k, r0, foot), at(k, r0, y), at(k + 1, r0, y)]);
    lip();
    b.face([at(k, r1, y), at(k + 1, r1, y), at(k + 1, r1 - t, y), at(k, r1 - t, y)]);
    b.face([at(k, r0 + t, y), at(k + 1, r0 + t, y), at(k + 1, r0, y), at(k, r0, y)]);
    b.use(water, { glow, vary: 0.03, snow: 0 }).face([at(k, r1 - t, y - 0.014), at(k + 1, r1 - t, y - 0.014), at(k + 1, r0 + t, y - 0.014), at(k, r0 + t, y - 0.014)]);
  }
  for (const [k, s] of [[0, 1], [n, -1]] as const) {
    wall();
    const side = [at(k, r0, foot), at(k, r1, foot), at(k, r1, y), at(k, r0, y)];
    b.face(s > 0 ? side : side.reverse());
    lip();
    const e = polar(lerp(u0, u1, k / n) + (s * t) / (TAU * r1), r1, y);
    const f = polar(lerp(u0, u1, k / n) + (s * t) / (TAU * r0), r0, y);
    const top = [at(k, r0, y + 0.001), at(k, r1, y + 0.001), [e[0], y + 0.001, e[2]] as Vec3, [f[0], y + 0.001, f[2]] as Vec3];
    b.face(s > 0 ? top : top.reverse());
  }
}
/** Une nasse d'osier couchée, la gueule vers +x. */
function creel(b: Builder, x: number, y: number, z: number, yaw: number, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.roll(-Math.PI / 2, () => b.size(s, s, s, () => {
    b.use('#c69753', { vary: 0.1, snow: 0.3 }).lathe([[0.012, -0.13], [0.045, -0.06], [0.056, 0.02], [0.05, 0.08], [0.066, 0.1], [0.05, 0.1], [0.012, 0.03]], 9, { smooth: false });
    b.use('#8a5f34', { vary: 0.04, snow: 0.2 });
    for (const [y0, r] of [[-0.06, 0.047], [0.02, 0.058]]) b.lathe([[r, -0.006], [r + 0.006, 0], [r, 0.006]], 9);
  }))));
}
/** Un barrage de clayonnage en V, une nasse à la pointe. */
function weir(b: Builder, u: number, r: number, spread = 0.17, deep = 0.17): void {
  around(b, u, r, 0, () => {
    both((s) => wattle(b, (f) => [s * lerp(0.03, spread, f), lerp(-0.02, deep, f)], 0, 1, 0.13, 4, 3, 0.25));
    creel(b, 0, 0.055, -0.03, Math.PI / 2, 0.8);
  });
}
/** Des rosettes de cresson, en rang. */
function cress(b: Builder, spots: readonly Vec3[], tones: readonly string[] = ['#5f9a45', '#8cc05a'], long = 0.05): void {
  for (const [i, p] of spots.entries()) for (let k = 0; k < 6; k++) { const a = k * 1.05 + i; b.use(tones[k % 2], { vary: 0.08, snow: 0.5, sway: 0.02 }).blade(p, [Math.cos(a), 0.7, Math.sin(a)], long, long * 0.75, [0, 1, 0], 1, 0.02, long * 0.2); }
}
/** Une fleur de lotus posée sur sa tige. */
function lotus(b: Builder, x: number, y: number, z: number, s = 1, color = '#f1a0b6', stem = true): void {
  if (stem) b.use('#6f9c4c', { vary: 0.05, sway: 0.02, snow: 0.2 }).tube([[x, LEVEL - 0.02, z], [x, y, z]], 0.006, 4);
  for (let k = 0; k < 8; k++) b.use(k % 2 ? color : mix(color, '#ffffff', 0.4), { vary: 0.03, sway: 0.02, snow: 0.3 }).blade([x, y, z], [Math.cos(k * 0.785), k % 2 ? 0.6 : 1.4, Math.sin(k * 0.785)], 0.065 * s, 0.042 * s, [Math.cos(k * 0.785) * -0.6, 1, Math.sin(k * 0.785) * -0.6]);
  b.use('#f3c94e', { snow: 0.2 }).move(x, y + 0.015 * s, z, () => b.ball(0.014 * s, 0.012 * s, 0.014 * s, { detail: 0 }));
}
/** Une grande feuille de lotus sur sa tige, un peu creusée. */
function lotusLeaf(b: Builder, x: number, y: number, z: number, r: number, lean = 0.2): void {
  b.use('#6f9c4c', { vary: 0.05, sway: 0.02, snow: 0.2 }).tube([[x, LEVEL - 0.02, z], [x, y, z]], 0.007, 4);
  b.move(x, y, z, () => b.turn(x * 9, () => b.pitch(lean, () => { b.use('#86b45a', { vary: 0.05, sway: 0.02, snow: 0.6 }).lathe([[r, 0.02], [r * 0.6, 0.012], [0, -0.004]], 10, { smooth: false }); b.use('#5c8743', { vary: 0.04, sway: 0.02, snow: 0 }).lathe([[0, -0.01], [r * 0.6, 0.004], [r, 0.018]], 10, { smooth: false }); })));
}
/** Un épervier suspendu à sécher : un cône de mailles, ses flotteurs. */
function castnet(b: Builder, r: number, low: number, high: number, n = 14): void {
  const cone = (u: number, v: number): Vec3 => { const q = r * (1 - v) ** 1.35 + 0.012; return polar(u, q, lerp(low, high, v)); };
  b.use('#efe6cc', { vary: 0.04, snow: 0.3, sway: 0.01 });
  for (let k = 0; k < n; k++) b.tube(seq(4).map((v) => cone(k / n + v * 0.1, v)), 0.0048, 3).tube(seq(4).map((v) => cone(k / n - v * 0.1, v)), 0.0048, 3);
  for (const v of [0, 0.22, 0.45]) b.tube(seq(n).map((u) => cone(u, v)), v ? 0.005 : 0.009, 3);
  for (let k = 0; k < n; k++) { striped(b)(k); b.move(...cone(k / n, 0), () => b.ball(0.021, 0.018, 0.021, { detail: 0 })); }
}

/** Bronze : les pêcheries. Des barrages de clayonnage en V, leurs nasses, l'épervier qui sèche au mât, le fumoir. */
const fishery: Craft = {
  seed: 4121,
  base: (b) => {
    basin(b, 2, shore(FIELD6), 6);
    for (let k = 0; k < 9; k++) oaks(b, [[polar((k + 0.5) / 9, 0.505)[0], polar((k + 0.5) / 9, 0.505)[2]]], 0.1, 0.026);
    oaken(b);
    for (const r of [0.33, 0.46]) b.tube(seq(18).map((u) => polar(u, r, 0.032)), 0.016, 4);
    ringway(b, 0.285, 0.495, 0.074, 34, DECKS[2]);
    bridge(b, [0, 0.07, 0.49], [0, 0.05, 0.75], 0.19, { tones: DECKS[2], beam: () => oaken(b) });
  },
  walls: (b) => {
    // Le vivier du milieu, dans son clayonnage.
    wattle(b, ring(0, 0, 0.225), 0, 1, 0.12, 12, 3, 0.2);
    for (let k = 0; k < 5; k++) carp(b, ...([Math.sin(k * 1.3 + 0.4) * 0.12, Math.cos(k * 1.3 + 0.4) * 0.12] as const), k * 1.3, 1, k % 2 ? '#b9cfd4' : '#d3916c');
    weir(b, 0.17, 0.565); weir(b, 0.42, 0.565); weir(b, 0.83, 0.565);
  },
  roof: (b) => {
    pole(b, [0, -0.3, 0], [0, 0.6, 0], 0.02, OAKEN[1], { around: 6, tip: 'none' });
    metal(b, RING);
    for (const y of [0.24, 0.52]) b.move(0, y, 0, () => b.lathe([[0.02, 0], [0.028, 0.004], [0.028, 0.024], [0.02, 0.028]], 7));
    castnet(b, 0.2, 0.17, 0.53, 12);
    b.move(0, 0.6, 0, () => b.turn(-Math.PI / 2, () => beak(b, 0.68)));
  },
  trade: (b) => {
    // Le fumoir à l'arrière : un clayonnage sur pieux, son auvent, les filets pendus.
    around(b, 0.62, 0.625, 0, () => b.turn(Math.PI, () => {
      oaks(b, [[-0.13, -0.07], [0.13, -0.07], [-0.13, 0.07], [0.13, 0.07]], 0.1, 0.022);
      boards(b, 0.12, -0.09, 0.09, () => [-0.16, 0.16], DECKS[2], 0.06);
      b.move(0, 0.12, 0, () => rack(b, 0.24, 0.26, 5, () => oaken(b), ['#c9743f', '#b8613a', '#d3916c']));
      oaken(b);
      both((s) => b.tube([[s * 0.15, 0.1, -0.08], [s * 0.15, 0.47, -0.06]], 0.011, 4));
      both((s) => b.tube([[s * 0.15, 0.1, 0.08], [s * 0.15, 0.42, 0.08]], 0.011, 4));
      awning(b, 0.3, [0.47, -0.08], [0.41, 0.11], 5, 1.08, 0.012);
    }));
    around(b, 0.3, 0.62, 0, () => b.move(0, 0.02, 0, () => { canoe(b, 0.42, 0.13, 0.06, { band: true }); for (let k = 0; k < 6; k++) b.move(-0.08 + k * 0.03, 0.045, (k % 3) * 0.02 - 0.02, () => b.turn(k, () => fish(b, 0.8, k % 2 ? '#a9c6d3' : '#c9d6c0'))); }));
    basket(b, 0.33, 0.27, 0.6, '#a9c6d3', 0.075, 7);
    creel(b, -0.27, 0.115, 0.37, 0.7, 0.75);
  },
  decor: (b) => {
    for (const [u, r, h] of [[0.085, 0.63, 0.17], [0.94, 0.62, 0.15], [0.9, 0.7, 0.12], [0.52, 0.62, 0.18], [0.72, 0.6, 0.15], [0.745, 0.69, 0.11]]) { const [x, , z] = polar(u, r); lotusLeaf(b, x, h, z, 0.075); }
    for (const [u, r, h] of [[0.11, 0.68, 0.2], [0.965, 0.67, 0.19], [0.55, 0.68, 0.21], [0.765, 0.63, 0.2]]) { const [x, , z] = polar(u, r); lotus(b, x, h, z, 1.05); }
    for (const [u, r] of [[0.23, 0.73], [0.36, 0.72], [0.48, 0.73], [0.68, 0.73], [0.79, 0.73]]) { const [x, , z] = polar(u, r); rush(b, x, z, 0.85); }
  },
};

/** Moyen Âge : l'étang aux carpes des moines, ses digues, ses bondes, et le petit moulin qui le vide. */
const carpPonds: Craft = {
  seed: 4123,
  base: (b) => {
    basin(b, 3, shore(FIELD6, 2), 6);
    // La digue : un talus d'herbe sous le chemin de planches.
    b.use('#6e7d3d', { vary: 0.03, snow: 0.9 }).lathe([[0.55, 0.0], [0.525, 0.055], [0.49, 0.064]], 28);
    b.use('#5c5136', { vary: 0.03, snow: 0.5 }).lathe([[0.285, 0.064], [0.255, 0.0]], 24);
    ringway(b, 0.28, 0.5, 0.078, 36, DECKS[3]);
    bridge(b, [0, 0.076, 0.49], [0, 0.05, 0.76], 0.19, { tones: DECKS[3], beam: () => oak(b), rise: 0.035 });
  },
  walls: (b) => {
    // Cinq digues en rayon, une bonde de bois sur trois d'entre elles.
    for (const [u, gate] of [[0.12, 1], [0.3, 0], [0.47, 1], [0.66, 0], [0.86, 1]] as const) around(b, u, 0.63, 0, () => {
      b.use('#75843f', { vary: 0.04, snow: 0.9 });
      loft(b, oblong(0.09, 0.27, 0.02), [[0.02, -0.05], [0, 0.05], [-0.012, 0.062]]);
      if (!gate) { rush(b, 0.02, 0.05, 0.75); return; }
      oak(b);
      both((s) => b.move(s * 0.055, 0, 0, () => b.box(0.026, 0.23, 0.03, { bevel: 0 })));
      b.move(0, 0.205, 0, () => b.box(0.17, 0.026, 0.036, { bevel: 0 }));
      tinted(b); b.move(0, 0.055, 0, () => b.box(0.085, 0.085, 0.014, { bevel: 0 }));
      b.use('#4a4542', { snow: 0.2 }).tube([[0, 0.13, 0], [0, 0.27, 0]], 0.008, 5);
      b.tube([[-0.035, 0.265, 0], [0.035, 0.265, 0]], 0.006, 4);
    });
  },
  roof: (b) => {
    // Le moulin de drainage : bardeaux de chêne, bonnet de chaume, quatre ailes.
    b.use(ASHLAR[1], { vary: 0.06, snow: 0.4 }).lathe([[0.2, -0.3], [0.185, 0.09], [0.165, 0.1], [0, 0.102]], 12, { smooth: false, rough: 0.03 });
    for (const p of pans(0.27, 0.17, 0.1, 0.52)) tiles(b, p, { rows: 5, wide: 0.05, tip: 0.3, paint: () => b.use(b.random() < 0.5 ? '#8a6a48' : '#7a5b3c', { vary: 0.09, snow: 0.4 }) });
    b.move(0, 0.105, 0.133, () => roundDoor(b, 0.055, { frame: OAK, sill: ASHLAR[0], metal: '#4a4542', step: 0.05 }));
    b.move(0, 0.29, 0.112, () => b.pitch(-0.12, () => sash(b, 0.05, 0.06, { frame: OAK, lit: true, bars: [1, 1], edge: 0.01 })));
    const cap = bonnet({ w: 0.27, d: 0.3, round: 0.09, low: 0.5, high: 0.7, ridge: 0.015, belly: 0.015 });
    combed(b, cap, { n: 16, rows: 3, thick: 0.035 });
    oak(b);
    b.tube([[0, 0.565, 0.08], [0, 0.575, 0.2]], 0.018, 6);
    b.move(0, 0.575, 0.2, () => b.pitch(-0.06, () => sails(b, 0.3, 0.085, 0.5)));
    // La vis qui remonte l'eau.
    oak(b);
    bar(b, [0.12, 0.16, -0.08], [0.2, 0.03, -0.17], 0.05, 0.03);
  },
  trade: (b) => {
    let k = 0;
    for (const [u, r, a] of [[0.17, 0.6, 0.4], [0.21, 0.68, 2.2], [0.25, 0.61, 1.2], [0.34, 0.63, 3], [0.38, 0.69, 0.2], [0.42, 0.6, 2], [0.7, 0.62, 1.2], [0.745, 0.68, 0.4], [0.79, 0.6, 2.9], [0.82, 0.69, 1.8], [0.925, 0.62, 0.8], [0.06, 0.66, 2.4]]) { const [x, , z] = polar(u, r); carp(b, x, z, a, 1.45, ['#ec8a3a', '#f0a24a', '#f4ead4', '#d9622f'][k++ % 4], LEVEL + 0.007); }
    // Le cresson en rangs, dans l'étang du fond ; une bourriche sur la digue.
    cress(b, [0.5, 0.53, 0.56, 0.59, 0.62].flatMap((u) => [0.585, 0.645, 0.7].map((r) => polar(u, r, LEVEL + 0.004))), undefined, 0.055);
    basket(b, -0.36, 0.2, 0.62, '#ec8a3a', 0.08, 7);
    b.move(0.36, 0.08, -0.17, () => b.size(0.62, 0.62, 0.62, () => cask(b, 1)));
    b.use('#8a6236', { snow: 0.2 }).tube([[-0.2, 0.08, -0.35], [-0.31, 0.26, -0.62]], 0.008, 4);
    b.use('#efe6cc', { snow: 0.3 }).move(-0.32, 0.235, -0.65, () => b.lathe([[0.012, -0.11], [0.05, -0.05], [0.065, 0]], 8, { smooth: false }));
  },
  decor: (b) => {
    const [x0, , z0] = polar(0.9, 0.67); duck(b, x0, z0, 0.6, true, 0.85);
    const [x1, , z1] = polar(0.955, 0.7); duck(b, x1, z1, 0.3, false, 0.7);
    for (const [u, r] of [[0.23, 0.71], [0.4, 0.72], [0.77, 0.73], [0.08, 0.73], [0.55, 0.75]]) { const [x, , z] = polar(u, r); rush(b, x, z, 0.8); }
    pads(b, ...([polar(0.36, 0.58)[0], polar(0.36, 0.58)[2]] as const), 3, '#fff0d8'); pads(b, ...([polar(0.76, 0.6)[0], polar(0.76, 0.6)[2]] as const), 3, '#f1a9bd');
  },
};

/** Industrie : l'alevinage à vapeur. Des cuves rivetées, une échelle à poissons, la roue qui bat l'eau. */
const hatchery: Craft = (() => {
  const steel = (b: Builder) => ({ wall: () => void b.use(PLATE, { vary: 0.03, snow: 0.3 }), lip: () => void b.use(DRESSED, { vary: 0.02, snow: 0.7 }) });
  return {
    seed: 4125,
    base: (b) => {
      basin(b, 4, shore(FIELD6, 3), 5);
      iron(b);
      for (let k = 0; k < 8; k++) { const [x, , z] = polar((k + 0.5) / 8, 0.42); b.move(x, 0, z, () => b.lathe([[0.022, -0.3], [0.022, 0.05]], 6)); }
      // Un trottoir de tôle larmée, sa bordure claire.
      ringway(b, 0.3, 0.485, 0.082, 28, ['#9aa3a3', '#8b9596', '#a6aeac']);
      b.use(DRESSED, { vary: 0.02, snow: 0.8 });
      for (const r of [0.292, 0.494]) b.tube(seq(32).map((u) => polar(u, r, 0.076)), 0.013, 5);
      bridge(b, [0, 0.08, 0.49], [0, 0.06, 0.76], 0.19, { tones: DECKS[4], beam: () => iron(b), step: 0.05 });
    },
    walls: (b) => {
      const s = steel(b);
      for (const [u0, u1, y] of [[0.075, 0.2, 0.13], [0.215, 0.34, 0.13], [0.67, 0.79, 0.13], [0.805, 0.925, 0.13]]) {
        trough(b, u0, u1, 0.535, 0.735, y, { ...s, water: '#4f8a86' });
        metal(b, '#7d9391');
        for (let k = 0; k < 9; k++) around(b, lerp(u0, u1, (k + 0.5) / 9), 0.735, 0.1, () => rivets(b, [0, 0, 0], [0.001, 0, 0], 1, [0, 0, 1], 0.011));
      }
      // L'échelle à poissons : cinq marches d'eau, au fond.
      [0.13, 0.17, 0.21, 0.25, 0.29].forEach((y, k) => {
        const [u0, u1] = [0.36 + k * 0.057, 0.36 + (k + 1) * 0.057];
        trough(b, u0, u1, 0.545, 0.72, y, { ...s, water: k % 2 ? '#5b9994' : '#6aa8a0', n: 2, t: 0.015 });
        if (k) { const [p, q] = [polar(u0, 0.58, y - 0.012), polar(u0, 0.68, y - 0.012)]; const [e, f] = [polar(u0 - 0.007, 0.68, y - 0.056), polar(u0 - 0.007, 0.58, y - 0.056)]; b.use('#d7ece8', { glow: 1, vary: 0.02, snow: 0 }).face([p, q, e, f]).face([f, e, q, p]); }
      });
    },
    roof: (b) => {
      // La cuve du milieu, sa pompe, sa cheminée et la roue qui brasse.
      b.use(PLATE, { vary: 0.02, snow: 0.3 }).lathe([[0.25, -0.2], [0.25, 0.16]], 22);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }).lathe([[0.25, 0.155], [0.262, 0.16], [0.262, 0.178], [0.235, 0.18], [0.235, 0.15]], 22);
      b.use('#4f8a86', { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.236, 0.158], [0, 0.159]], 22);
      metal(b, '#7d9391');
      for (let k = 0; k < 16; k++) around(b, k / 16, 0.25, 0.1, () => rivets(b, [0, 0, 0], [0.001, 0, 0], 1, [0, 0, 1], 0.011));
      b.move(0.045, 0.2, 0.1, () => wheel(b, 0.13, 0.12, { rim: () => iron(b), spoke: () => metal(b, BRASS), slat: (k) => (k % 2 ? b.use('#a8794c', { vary: 0.07, snow: 0.3 }) : tinted(b)), slats: 8, spokes: 3, n: 12 }));
      b.use(BRICK, { vary: 0.02, snow: 0.2 }).move(-0.05, 0.15, -0.1, () => loft(b, oblong(0.24, 0.15), [[0, 0], [0, 0.13]], false));
      b.move(-0.05, 0.15, -0.1, () => walls(b, 0.24, 0.15, (len) => bricks(b, len, 0, 0.13, KILN, 0.5)));
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }).move(-0.05, 0.28, -0.1, () => loft(b, oblong(0.24, 0.15), [[0, 0], [0.012, 0.004], [0.012, 0.022], [0, 0.026]]));
      metal(b, '#c9803f');
      b.move(-0.03, 0.375, -0.1, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.1], [0.05, -0.095], [0.066, -0.07], [0.066, 0.07], [0.05, 0.095], [0, 0.1]], 12)));
      b.use(BRASS, { glow: 1, vary: 0.02, snow: 0.2 });
      for (const x of [-0.08, 0.02]) b.move(x, 0.375, -0.1, () => b.roll(Math.PI / 2, () => b.lathe([[0.067, -0.008], [0.071, 0], [0.067, 0.008]], 12)));
      b.move(-0.12, 0.3, -0.1, () => funnel(b, 0.46, 0.036));
      // Le tuyau de cuivre qui part vers l'échelle.
      metal(b, '#c9803f');
      b.tube([[0.06, 0.375, -0.1], [0.12, 0.42, -0.17], [0.11, 0.46, -0.32], [0.08, 0.44, -0.55], [0.07, 0.34, -0.62]], 0.017, 6);
    },
    trade: (b) => {
      let k = 0;
      for (const [u, r] of [[0.1, 0.6], [0.14, 0.67], [0.17, 0.6], [0.235, 0.66], [0.28, 0.6], [0.32, 0.67], [0.7, 0.6], [0.74, 0.67], [0.77, 0.61]]) { const [x, , z] = polar(u, r); carp(b, x, z, k * 1.9, 1.25, ['#c9d6d8', '#e8a08a', '#b9cfd4'][k++ % 3], 0.122); }
      // Une cloche de verre sur les alevins, le cresson dans la cuve voisine.
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
        const at = (p: number, q: number): Vec3 => { const a = (q / 4) * Math.PI; const u = lerp(0.815, 0.915, p / 5); return polar(u, 0.635 - Math.cos(a) * 0.09, 0.13 + Math.sin(a) * 0.1); };
        b.use(GLASS, { glow: 1, vary: 0.05, snow: 0.3 }).face([at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)].reverse()).face([at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)]);
        if (j === 0) { iron(b); b.tube(seq(4).map((q) => at(i, q * 4)), 0.007, 3); }
      }
      cress(b, [0.09, 0.115, 0.14].flatMap((u) => [polar(u, 0.7, 0.125)]), undefined, 0.05);
      cress(b, [0.23, 0.26, 0.29, 0.32].flatMap((u) => [polar(u, 0.7, 0.125)]), undefined, 0.05);
      b.move(-0.36, 0.083, 0.16, () => b.size(0.6, 0.6, 0.6, () => cask(b, 1, '#a87c50', COPPER)));
      basket(b, 0.31, 0.24, 0.6, '#c9d6d8', 0.083, 7);
    },
    decor: (b) => {
      for (const u of [0.06, 0.94]) { const [x, , z] = polar(u, 0.7); gaslight(b, x, z, 0.3); }
      for (const [u, r] of [[0.208, 0.71], [0.35, 0.73], [0.66, 0.73], [0.797, 0.71]]) { const [x, , z] = polar(u, r); rush(b, x, z, 0.8); }
    },
  };
})();

/** Atome : les bassins de plage. Un grand aquarium-totem, des piscines pastel, des tubes d'algues. */
const aquafarm: Craft = {
  seed: 4127,
  base: (b) => {
    basin(b, 5, shore(FIELD6, 1), 7);
    // La couronne flotte : des pontons moulés, un sur deux blanc.
    for (let k = 0; k < 16; k++) {
      const [p, q] = [(k + 0.03) / 16, (k + 0.97) / 16];
      const ringOf = (r: number, y: number): Vec3[] => seq(3).map((f) => polar(lerp(p, q, f), r, y));
      const c = k % 2 ? SHELLAC : ['#f7cfca', '#cfeadf'][(k / 2) % 2];
      const [o0, o1, i0, i1] = [ringOf(0.5, 0.03), ringOf(0.495, 0.08), ringOf(0.28, 0.03), ringOf(0.285, 0.08)];
      for (let f = 0; f < 3; f++) { b.use(c, { vary: 0.008, snow: 0.9 }).face([o1[f], o1[f + 1], i1[f + 1], i1[f]]); b.face([o0[f], o0[f + 1], o1[f + 1], o1[f]], 0.93); b.face([i0[f + 1], i0[f], i1[f], i1[f + 1]], 0.93); }
    }
    bridge(b, [0, 0.076, 0.49], [0, 0.06, 0.76], 0.19, { tones: DECKS[5], beam: () => white(b), step: 0.05 });
  },
  walls: (b) => {
    // Le bassin rond du milieu et la colonne-aquarium.
    donut(b, 0.215, 0.045, 0.07, 20, 7, (i) => (Math.floor(i / 2) % 2 ? white(b) : b.use(LEMON, { vary: 0, snow: 0.5 })));
    b.use(POOL, { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.2, 0.08], [0, 0.081]], 18);
    white(b);
    b.lathe([[0.15, 0.05], [0.14, 0.13], [0.12, 0.14]], 18);
    b.use('#6fcfd6', { glow: 1, vary: 0, snow: 0.1 }).lathe([[0.118, 0.135], [0.118, 0.56]], 20);
    b.use(LAMP, { glow: 3, vary: 0, snow: 0 }).lathe([[0.121, 0.14], [0.121, 0.155]], 20);
    for (let k = 0; k < 9; k++) around(b, k / 9 + 0.02, 0.121, 0.22 + ((k * 5) % 9) * 0.034, () => b.size(k % 2 ? 1 : -1, 1, 1, () => fish(b, 0.85, ['#f28a3c', '#f6c443', '#ef6f8a'][k % 3])));
    b.use('#5fae7a', { vary: 0.06, snow: 0 });
    for (let k = 0; k < 8; k++) around(b, k / 8, 0.12, 0.15, () => b.blade([0, 0, 0], [0.25 * Math.sin(k * 2), 1, 0.03], 0.13 + (k % 3) * 0.03, 0.03, [0, 0, 1]));
    // Quatre piscines pastel, chacune sa récolte.
    for (const [u, c] of [[0.155, PINK], [0.36, MINT], [0.64, LEMON], [0.845, '#c9b8e4']] as const) {
      const [x, , z] = polar(u, 0.635);
      b.move(x, 0, z, () => { donut(b, 0.1, 0.034, 0.055, 14, 6, (i) => (i % 7 < 2 ? white(b) : b.use(c, { vary: 0, snow: 0.5 }))); b.use(POOL, { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.095, 0.066], [0, 0.067]], 14); });
    }
  },
  roof: (b) => {
    // La soucoupe à franges, parasol des poissons.
    const top = crown({ rx: 0.265, low: 0.6, high: 0.75, belly: 0.25 });
    const n = 16;
    for (let k = 0; k < n; k++) {
      const paint = (): void => void (k % 2 ? b.use(SHELLAC, { vary: 0.01, snow: 1 }) : tinted(b, 1));
      for (const [v0, v1] of [[0, 0.45], [0.45, 1]]) { paint(); b.face([top(k / n, v0), top((k + 1) / n, v0), top((k + 1) / n, v1), top(k / n, v1)]); }
      const [p, q] = [top(k / n, 0), top((k + 1) / n, 0)];
      paint(); b.face([p, [(p[0] + q[0]) / 2, p[1] - 0.05, (p[2] + q[2]) / 2], q]); b.face([q, [(p[0] + q[0]) / 2, p[1] - 0.05, (p[2] + q[2]) / 2], p]);
      b.use('#d9cbb0', { vary: 0.01, snow: 0 }).face([[0, 0.57, 0], q, p]);
    }
    metal(b, CHROME);
    b.tube([[0, 0.74, 0], [0, 0.86, 0]], [0.014, 0.008], 6);
    b.move(0, 0.87, 0, () => starburst(b, 0.075, 12));
  },
  trade: (b) => {
    const at = (u: number): Vec3 => polar(u, 0.635, 0.07);
    cress(b, seq(5).map((k) => { const [x, y, z] = at(0.36); return [x + Math.cos(k * 5.03) * 0.05, y, z + Math.sin(k * 5.03) * 0.05] as Vec3; }), ['#7cc46a', '#a9dd86'], 0.05);
    { const [x, , z] = at(0.155); for (let k = 0; k < 3; k++) carp(b, x + Math.cos(k * 2.1) * 0.045, z + Math.sin(k * 2.1) * 0.045, -k * 2.1, 0.95, '#f28a3c', 0.072); }
    { const [x, , z] = at(0.64); lotus(b, x, 0.085, z, 1.1, '#ef9ab4', false); pads(b, x + 0.02, z + 0.03, 3, '', 0.068); }
    { const [x, , z] = at(0.845); for (let k = 0; k < 3; k++) carp(b, x + Math.cos(k * 2.1) * 0.045, z + Math.sin(k * 2.1) * 0.045, k * 2.1 + 1, 0.85, '#ef6f8a', 0.072); }
    // Les tubes d'algues, en serpentin, au fond et sur les côtés.
    for (const [u0, u1] of [[0.43, 0.57], [0.225, 0.285], [0.715, 0.775]]) {
      const n = Math.round((u1 - u0) / 0.02);
      for (let k = 0; k <= n; k++) {
        const u = lerp(u0, u1, k / n);
        b.use(k % 2 ? '#8fdc7a' : '#6cc46a', { glow: 3, vary: 0.03, snow: 0 }).tube([polar(u, 0.565, 0.05), polar(u, 0.565, 0.2), polar(u, 0.6, 0.25), polar(u, 0.67, 0.25), polar(u, 0.705, 0.2), polar(u, 0.705, 0.05)], 0.017, 6);
      }
      metal(b, CHROME);
      for (const r of [0.565, 0.705]) b.tube(seq(4).map((f) => polar(lerp(u0 - 0.008, u1 + 0.008, f), r, 0.13)), 0.008, 4);
    }
  },
  decor: (b) => {
    for (const [u, c] of [[0.06, '#f0725c'], [0.94, '#f0725c'], [0.3, MUSTARD], [0.7, MUSTARD]] as const) { const [x, , z] = polar(u, 0.64); b.move(x, LEVEL, z, () => { b.use(c, { vary: 0, snow: 0.3 }).ball(0.032, 0.028, 0.032, { detail: 1 }); white(b); b.lathe([[0.032, -0.004], [0.036, 0.004], [0.032, 0.012]], 9); }); }
    for (const [u, r] of [[0.1, 0.72], [0.42, 0.74], [0.585, 0.74], [0.9, 0.72]]) { const [x, , z] = polar(u, r); rush(b, x, z, 0.75); }
  },
};

/** Étoiles : les jardins suspendus du lotus. L'eau descend de vasque en vasque, les poissons luisent. */
const lotusTerraces: Craft = {
  seed: 4129,
  base: (b) => {
    basin(b, 6, shore(FIELD6, 2), 7);
    // La couronne : seize pétales de bois miel sertis d'or.
    for (let k = 0; k < 16; k++) {
      const [p, q, m] = [(k + 0.04) / 16, (k + 0.96) / 16, (k + 0.5) / 16];
      const line = [polar(p, 0.285, 0.076), polar(q, 0.285, 0.076), polar(q, 0.47, 0.076), polar(m, 0.505, 0.076), polar(p, 0.47, 0.076)].reverse();
      b.use(DECKS[6][k % 3], { vary: 0.03, snow: 0.9 }).face(line);
      ceramic(b, k % 2 ? CELADON[1] : CERAMIC);
      line.forEach((v, e) => { const w = line[(e + 1) % line.length]; b.face([[v[0], 0.02, v[2]], [w[0], 0.02, w[2]], w, v]); });
    }
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(seq(32).map((u) => polar(u, 0.282, 0.078)), 0.008, 4);
    for (const [z, r] of [[0.575, 0.08], [0.7, 0.065]]) b.move(0, 0.06, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[r * 0.7, -0.05], [r, -0.01], [r, 0], [0, 0.002]], 14); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r, -0.008], [r * 1.05, 0], [r * 0.97, 0.006]], 14); });
  },
  walls: (b) => {
    // La tige et ses trois vasques, chacune un jardin.
    b.use('#8fcaa0', { vary: 0.02, snow: 0.3 }).tube([[0, -0.2, 0], [0.012, 0.3, 0.01], [-0.012, 0.62, -0.01], [0, 1.0, 0]], [0.06, 0.042, 0.032, 0.024], 9);
    for (const [y, r, u] of [[0.3, 0.255, 0.1], [0.62, 0.2, 0.45], [0.92, 0.145, 0.8]]) {
      b.use(CELADON[2], { vary: 0.015, snow: 0.2 }).lathe([[0.03, y - 0.09], [r * 0.7, y - 0.045], [r, y + 0.02]], 20);
      ceramic(b);
      b.lathe([[r, y + 0.018], [r * 1.04, y + 0.03], [r * 0.94, y + 0.032], [r * 0.9, y + 0.014]], 20);
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[r * 0.92, y + 0.016], [0, y + 0.017]], 20);
      const n = Math.round(r * 34);
      for (let k = 0; k < n; k++) if (away(k / n, u) > 0.07) { const p = polar(k / n, r * 0.8, y + 0.03); if (k % 2) cress(b, [p], ['#7cc48a', '#b4e2a4'], 0.055); else lotus(b, ...p, 0.7, BLUSHED, false); }
      fall(b, u, 0.09, [r * 1.03, y + 0.03], [r * 1.12, y > 0.5 ? y - 0.3 : 0.05], 4);
    }
  },
  roof: (b) => {
    b.move(0, 1.0, 0, () => { corolla(b, 6, 0.17, bend([[0.02, -0.02], [0.075, 0.03], [0.1, 0.13]]), { nu: 3, nv: 4, thick: 0.012, tip: '#ee94aa', under: '#ffc8d0' }); });
    b.move(0, 1.12, 0, () => pearl(b, 0.05, AMBER));
    b.move(0, 0.78, 0, () => halo(b, 0.235, 0.055, 20));
  },
  trade: (b) => {
    // Cinq nénuphars-potagers amarrés autour, chacun sa plante ; les poissons luisent entre eux.
    for (const [k, [u, r]] of ([[0.14, 0.13], [0.31, 0.135], [0.5, 0.14], [0.69, 0.135], [0.86, 0.13]] as const).entries()) {
      const [x, , z] = polar(u, 0.645);
      b.move(x, 0, z, () => {
        lily(b, r, 0.06, { n: 14, rim: 0.03, veins: 5, notch: u, tone: CELADON[k % 3] });
        if (k % 2) cress(b, seq(6).map((f) => polar(f, 0.07, 0.066)), ['#7cc48a', '#b4e2a4'], 0.06);
        else { lotus(b, 0, 0.08, 0, 1.5, '#f2a5b6', false); }
        blooms(b, 5, (q) => polar(q / 5 + 0.1, 0.095, 0.08), 0.016, [['#fff4d8', AMBER], ['#f2a5b6', '#fff4d8']][k % 2]);
      });
    }
    let k = 0;
    for (const [u, r] of [[0.05, 0.62], [0.225, 0.6], [0.24, 0.7], [0.4, 0.59], [0.41, 0.7], [0.595, 0.6], [0.6, 0.7], [0.775, 0.62], [0.95, 0.62], [0.92, 0.71]]) { const [x, , z] = polar(u, r); b.move(x, LEVEL + 0.008, z, () => b.turn(k * 1.7, () => b.size(1, 0.3, 1, () => b.pitch(Math.PI / 2, () => fish(b, 1.15, k++ % 2 ? '#ffd27a' : '#ff9f7a', 3))))); }
  },
  decor: (b) => {
    for (const [u, h] of [[0.225, 0.46], [0.775, 0.46], [0.405, 0.4], [0.595, 0.4]]) { const [x, , z] = polar(u, 0.72); const [p, , q] = polar(u + 0.02, 0.06); bellflower(b, x, z, h, [-p, -q], 0.75); }
  },
};

// ================================================================= dépôts

/** Une barge à fond plat, amarrée devant, la pierre dessus. */
function barge(b: Builder, age: number, x: number, z: number, yaw: number, long = 0.44, wide = 0.24): void {
  const tones = age === 2 ? ['#b7b1a6', '#a09a8f', '#c4beb2'] : age === 3 ? ASHLAR : age === 4 ? ['#ded3bd', '#c9bfae', '#eae0cc'] : ['#efe5d0', '#dccfb6', '#c9d8cc'];
  b.move(x, 0, z, () => b.turn(yaw, () => {
    if (age === 2) { for (let k = 0; k < 5; k++) { const q = (k - 2) * wide * 0.2; b.use(k % 2 ? '#8f6745' : '#9d7550', { vary: 0.07, snow: 0.5 }).tube([[-long / 2 - b.random() * 0.03, 0.045, q], [long / 2 + b.random() * 0.03, 0.045, q]], wide * 0.1, 7); both((s) => { b.use('#e2bd8a', { vary: 0.05, snow: 0.3 }); b.move(s * (long / 2 + 0.012), 0.045, q, () => b.turn((s * Math.PI) / 2, () => b.face(round(wide * 0.09, 7).map(([p, r]): Vec3 => [-p, r, 0.02])))); }); } b.use(ROPE, { snow: 0.3 }); both((s) => b.tube([[s * long * 0.33, 0.076, -wide * 0.5], [s * long * 0.33, 0.076, wide * 0.5]], 0.01, 4)); }
    else {
      const plan = oblong(long, wide, age === 5 ? 0.08 : 0.03, 2);
      const [skin, lip, deck] = age === 3 ? ['#5e4430', '#8a6a48', DECKS[3][2]] : age === 4 ? [PLATE, DRESSED, '#7b746b'] : [LEMON, SHELLAC, TEAK];
      b.use(age === 4 ? RUST : skin, { vary: 0.02, snow: 0.2 });
      loft(b, plan, [[-0.05, -0.05], [-0.012, 0.045]], false);
      b.use(skin, { vary: 0.03, snow: 0.2 });
      loft(b, plan, [[-0.012, 0.045], [0, 0.1]], false);
      b.use(lip, { vary: 0.03, snow: 0.6 });
      loft(b, plan, [[0, 0.098], [0.014, 0.102], [0.014, 0.118], [-0.018, 0.12], [-0.02, 0.1]], false);
      b.use(deck, { vary: 0.03, snow: 0.7 });
      loft(b, plan, [[-0.02, 0.098], [-0.03, 0.1]]);
    }
    squared(b, 0, age === 2 ? 0.075 : 0.1, 0, 0.1, tones, 7, 0.76);
  }));
}

/** Bronze : trois berceaux de roseau ouverts sur le quai, les jarres dedans. */
const reedStores: Craft = (() => {
  const y0 = 0.17;
  const sheds = [{ x: -0.35, h: { half: 0.165, long: 0.19, low: 0.4, high: 0.7, sweep: 0.05, over: 0.05 } }, { x: 0, h: { half: 0.185, long: 0.21, low: 0.46, high: 0.87, sweep: 0.07, over: 0.06 } }, { x: 0.35, h: { half: 0.165, long: 0.19, low: 0.4, high: 0.7, sweep: 0.05, over: 0.05 } }] as const;
  const cz = -0.18;
  return {
    seed: 4131,
    base: (b) => {
      basin(b, 2, shore(0.65), 6);
      oaks(b, [[-0.52, 0.1], [0.5, 0.1], [-0.52, -0.38], [0.52, -0.38], [-0.52, 0.36], [-0.21, 0.36], [0.16, 0.12], [-0.17, -0.42], [0.18, -0.42]], (k) => (k < 6 && k !== 2 && k !== 3 ? 0.27 : 0.15), 0.03);
      oaken(b);
      for (const z of [0.09, -0.39]) bar(b, [-0.54, 0.125, z], [0.54, 0.125, z], 0.04, 0.036);
      boards(b, y0, -0.43, 0.13, () => [-0.55, 0.55], DECKS[2], 0.08);
      boards(b, y0, 0.13, 0.39, () => [-0.55, -0.18], DECKS[2], 0.08);
      bridge(b, [0.0, 0.165, 0.13], [0.02, 0.05, 0.62], 0.2, { tones: DECKS[2], beam: () => oaken(b) });
    },
    walls: (b) => {
      for (const { x, h } of sheds) b.move(x, 0, cz, () => {
        // Des flancs de natte entre des gerbes, le fond de roseau.
        b.use('#4d3a26', { vary: 0.02, snow: 0 }).face([[-h.half, y0, -h.long + 0.01], [h.half, y0, -h.long + 0.01], [h.half, h.low + 0.1, -h.long + 0.01], [-h.half, h.low + 0.1, -h.long + 0.01]]);
        both((s) => b.turn((s * Math.PI) / 2, () => b.move(0, 0, h.half - 0.012, () => weave(b, sheer(h.long * 1.9, y0, h.low + 0.02), 6, 4, ['#b39a55', '#d9c67e'], 0.012))));
        reedwall(b, h, -h.long + 0.015, y0, 5);
        for (const z of [-1, 1]) both((s) => bundle(b, [[s * h.half, y0, z * h.long * 0.93], [s * h.half, h.low + 0.02, z * h.long * 0.93]], 0.03, [0, 0, 1], 6, DRY, false));
      });
    },
    roof: (b) => {
      sheds.forEach(({ x, h }, k) => b.move(x, 0, cz, () => {
        both((s) => { thatch(b, flank(h, s), { rows: 4, width: 0.145 }); frieze(b, flank(h, s), 0.42, 0.7, 5, 0.062, 0.09); });
        rib(b, h, 0.95, 0.055, 0.032, y0);
        const tip = keel(b, h, 0.036, 0.07);
        if (k === 1) b.move(0, tip[1] - 0.01, tip[2], () => b.turn(-Math.PI / 2, () => beak(b, 0.72)));
      }));
      b.use('#7b5b38', { vary: 0.05, snow: 0.3 });
      for (const x of [0.2, 0.5]) b.tube([[x, 0.1, 0.31], [x, 0.38, 0.31]], 0.012, 5);
      b.move(0.35, 0, 0, () => awning(b, 0.32, [0.46, 0.03], [0.385, 0.33], 5, 1.0, 0.012));
    },
    trade: (b) => {
      for (const [x, z, s, c, lid] of [[-0.41, -0.2, 0.86, '#c8703f', 0], [-0.3, -0.13, 0.78, '#d08a52', 1], [-0.07, -0.2, 1.05, '#b5602f', 1], [0.07, -0.13, 0.9, '#cf7a45', 0], [0.29, -0.2, 0.84, '#d9b27a', 1], [0.41, -0.14, 0.76, '#c8703f', 0]] as const) pithos(b, x, y0, z, s, c, !!lid);
      trunks(b, -0.5, y0, 0.09, { n: 4, rows: 3, r: 0.036, len: 0.26 });
      for (const [x, z, c] of [[0.14, 0.08, '#a9c6d3'], [0.26, 0.07, '#d8344a']] as const) basket(b, x, z, 0.85, c, y0);
      jar(b, 0.4, 0.06, 0.9, CLAY, y0);
      b.move(-0.08, y0, 0.08, () => { for (let k = 0; k < 6; k++) b.use(k % 2 ? '#5b4330' : '#6a4f39', { vary: 0.08, snow: 0.5 }).move((k % 3) * 0.052 - 0.05, Math.floor(k / 3) * 0.036, 0, () => b.box(0.047, 0.034, 0.09, { bevel: 0 })); });
      barge(b, 2, 0.32, 0.38, 0.12);
    },
    decor: (b) => {
      rush(b, 0.6, 0.18, 0.95); rush(b, -0.6, -0.05, 0.9); rush(b, -0.1, 0.56, 0.8); rush(b, 0.58, -0.3, 1); rush(b, -0.43, -0.47, 1, 2);
      pads(b, -0.2, 0.5, 3, '#f1a9bd'); pads(b, 0.18, 0.55, 2);
    },
  };
})();

/** Moyen Âge : l'entrepôt sur pilotis ; le grenier s'ouvre sous un sourcil de chaume, le palan charge la barge. */
const stiltBarn: Craft = (() => {
  const [cz, y0, y1, y2, hoist] = [-0.17, 0.19, 0.54, 0.76, 0.22];
  const roof = bonnet({ z: cz, w: 1.1, d: 0.72, round: 0.19, low: 0.7, high: 1.24, ridge: 0.29, belly: 0.04, brows: [[0.083, 0.05, 0.2]] });
  return {
    seed: 4133,
    base: (b) => {
      basin(b, 3, shore(0.66, 2), 6);
      const legs: Flat[] = [[-0.43, 0.04], [-0.14, 0.04], [0.14, 0.04], [0.43, 0.04], [-0.43, -0.38], [0.43, -0.38], [0, -0.38], [-0.5, 0.33], [-0.22, 0.33]];
      trestles(b, legs, 0.16, [[0, 1], [2, 3], [0, 4], [3, 5], [7, 8]], 0.056);
      oak(b);
      for (const z of [0.05, -0.38]) bar(b, [-0.49, 0.155, z], [0.49, 0.155, z], 0.05, 0.045);
      boards(b, y0, -0.42, 0.1, () => [-0.5, 0.5], DECKS[3], 0.09);
      boards(b, y0, 0.1, 0.36, () => [-0.55, -0.17], DECKS[3], 0.085);
      bridge(b, [-0.02, 0.185, 0.1], [-0.02, 0.05, 0.62], 0.19, { tones: DECKS[3], beam: () => oak(b), rise: 0.07, rail: 0.12 });
    },
    walls: (b) => {
      // Le rez-de-chaussée ouvert, bardé au fond et sur les côtés.
      for (const [w, d] of [[0.9, 0.42]]) b.move(0, 0, cz, () => {
        walls(b, w, d, (len, side) => { const n = Math.round(len / 0.06); for (let k = 0; k < n; k++) b.use(['#8a6a48', '#7a5b3c', '#96764f'][(k * 2 + side) % 3], { vary: 0.07, snow: 0.2 }).move(((k + 0.5) / n - 0.5) * len, y0, -0.012, () => b.box((len / n) * 0.95, y1 - y0 + b.random() * 0.01, 0.024, { bevel: 0 })); }, [1, 2, 3]);
        oak(b);
        for (const x of [-0.43, -0.145, 0.145, 0.43]) { bar(b, [x, y0, 0.2], [x, y1, 0.2], 0.05); for (const s of [-1, 1]) if (Math.abs(x + s * 0.1) < 0.43) bar(b, [x, 0.42, 0.2], [x + s * 0.09, y1 - 0.01, 0.2], 0.026); }
        // Le grenier en encorbellement, à colombages.
        b.use(OAK, { vary: 0.05, snow: 0.3 }).move(0, y1, 0.02, () => loft(b, oblong(0.97, 0.52), [[0, 0], [0, 0.04]]));
        for (let k = 0; k < 7; k++) b.move((k / 6 - 0.5) * 0.88, y1 - 0.03, 0.27, () => b.box(0.036, 0.034, 0.05, { bevel: 0 }));
        b.use(LIMED, { vary: 0.02, snow: 0.2 }).move(0, 0, 0.02, () => loft(b, oblong(0.95, 0.5), [[0, y1 + 0.035], [0, y2 + 0.06]], false));
        b.move(0, 0, 0.02, () => walls(b, 0.95, 0.5, (len, side) => framed(b, len, y1 + 0.035, y2 + 0.03, side % 2 ? 3 : 7, { t: 0.032, brace: side % 2 ? 'cross' : 'ends' })));
      });
      // La porte haute du grenier, sous le sourcil.
      b.move(hoist, y1 + 0.05, cz + 0.27, () => {
        b.use(OAK, { vary: 0.04, snow: 0.3 }); plate(b, arch(0.2, 0.3, 8), 0.014);
        b.use(DARK, { vary: 0, snow: 0 }).face(arch(0.16, 0.27, 8).map(([x, y]): Vec3 => [x, y, 0.016]));
        for (let k = 0; k < 10; k++) b.use(k % 2 ? '#d8c67f' : '#c2ab62', { vary: 0.1, snow: 0.2 }).blade([-0.05 + (k % 5) * 0.025, 0.02 + (k % 3) * 0.02, 0.02], [(k % 5) * 0.3 - 0.6, 0.3 - (k % 4) * 0.3, 1], 0.075, 0.022, [0, 1, 0.4]);
      });
    },
    roof: (b) => {
      combed(b, roof, { n: 36, rows: 5, thick: 0.08 });
      crest(b, roof, 22, { thick: 0.08, point: 0.11 });
      both((s) => swans(b, s * 0.27, 1.29, cz, 0.7));
      oak(b);
      for (const x of [-0.52, -0.2]) b.tube([[x, 0.17, 0.33], [x, 0.47, 0.33]], 0.013, 5);
      b.move(-0.36, 0, 0, () => awning(b, 0.33, [0.55, 0.06], [0.47, 0.35], 5, 1.0, 0.012));
    },
    trade: (b) => {
      // Le palan, un tonneau au-dessus de la barge.
      oak(b);
      bar(b, [hoist, 0.88, 0.02], [hoist, 0.88, 0.42], 0.034, 0.036);
      bar(b, [hoist, 0.74, 0.12], [hoist, 0.87, 0.28], 0.022);
      b.use('#4a4542', { snow: 0.2 }).move(hoist, 0.84, 0.38, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.009], [0.03, -0.009], [0.024, 0], [0.03, 0.009], [0, 0.009]], 10)));
      b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube([[hoist, 0.84, 0.408], [hoist, 0.54, 0.4]], 0.0065, 4).tube([[hoist, 0.84, 0.352], [hoist + 0.02, 0.6, 0.12]], 0.006, 4);
      both((s) => b.tube([[hoist, 0.54, 0.4], [hoist + s * 0.06, 0.48, 0.4], [hoist + s * 0.063, 0.38, 0.4]], 0.0055, 3));
      b.move(hoist, 0.33, 0.4, () => cask(b, 0.78));
      for (const x of [-0.29, 0.29]) b.move(x, y0 + 0.115, cz + 0.02, () => tun(b, 0.112, 0.22));
      for (const [x, z, s] of [[-0.06, -0.26, 1.1], [0.05, -0.2, 1.0]]) sack(b, x, y0, z, s);
      b.move(0.13, y0, 0.03, () => cask(b, 0.9)); sack(b, 0.3, y0, 0.03, 0.9, '#e0c79c', '#a9c6d3');
      trunks(b, -0.5, y0, 0.08, { n: 4, rows: 3, r: 0.034, len: 0.25 });
      barge(b, 3, 0.312, 0.378, -0.12, 0.5, 0.24);
    },
    decor: (b) => {
      duck(b, -0.2, 0.52, 0.4); duck(b, -0.33, 0.47, 0.7, false, 0.8);
      rush(b, 0.6, 0.12, 0.95, 2); rush(b, -0.6, 0.12, 0.8); rush(b, 0.52, -0.42, 1.05, 2); rush(b, -0.55, -0.36, 1);
      pads(b, 0.17, 0.57, 2, '#fff0d8');
    },
  };
})();

/** Industrie : le ponton-entrepôt, bas sur l'eau, sa voûte de zinc à lanterneau, sa grue sur pieu. */
const pontoonShed: Craft = (() => {
  const [cz, y0] = [-0.18, 0.15];
  const roof = tunnel(1.02, 0.5, 0.42, 0.645, 0.8);
  return {
    seed: 4135,
    base: (b) => {
      basin(b, 4, shore(0.66, 3), 5);
      screws(b, [[-0.53, 0.08], [0.53, 0.08], [-0.53, -0.42], [0.53, -0.42]], 0.12);
      b.move(0, 0, cz + 0.01, () => pontoon(b, 1.06, 0.56, y0, { stud: 0.08 }));
      b.move(-0.36, 0, 0.25, () => pontoon(b, 0.36, 0.26, y0, { stud: 0.08, r: 0.03 }));
      bridge(b, [-0.02, 0.145, 0.11], [-0.02, 0.055, 0.61], 0.2, { tones: DECKS[4], beam: () => iron(b), rail: 0.11, step: 0.05 });
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        // Le fond et les côtés de brique, percés d'arcs ; devant, la fonte.
        b.use(BRICK, { vary: 0.02, snow: 0.2 });
        for (const [x, z, w, d] of [[0, -0.215, 0.98, 0.04], [-0.47, 0, 0.04, 0.42], [0.47, 0, 0.04, 0.42]]) b.move(x, 0, z, () => loft(b, oblong(w, d, 0.01), [[0, y0], [0, 0.43]]));
        walls(b, 0.98, 0.47, (len, side) => { bricks(b, len, y0, 0.27, KILN, 0.4); if (side === 2) for (const x of [-0.32, 0, 0.32]) b.move(x, 0.2, 0, () => sash(b, 0.13, 0.17, { frame: SHELLAC, round: true, lit: x === 0, bars: [1, 2] })); }, [1, 2, 3]);
        for (const x of [-0.47, -0.235, 0, 0.235, 0.47]) {
          iron(b);
          b.move(x, 0, 0.215, () => b.lathe([[0.026, y0], [0.016, y0 + 0.03], [0.013, 0.38], [0.028, 0.41], [0.028, 0.43]], 7));
          both((s) => { if (Math.abs(x + s * 0.1) < 0.47) b.tube([[x, 0.33, 0.215], [x + s * 0.03, 0.39, 0.215], [x + s * 0.085, 0.42, 0.215]], 0.007, 3); });
        }
        b.use(DRESSED, { vary: 0.02, snow: 0.4 }).move(0, 0.42, 0.215, () => b.box(1.0, 0.03, 0.04, { bevel: 0 }));
        // Les deux pignons en éventail de verre.
        both((s) => { const fan = seq(8).map((v) => { const p = roof(s > 0 ? 1 : 0, v); return [s * 0.49, p[1] - 0.004, p[2]] as Vec3; }); b.use(GLASS, { glow: 1, vary: 0.03, snow: 0.1 }).face(s > 0 ? fan : [...fan].reverse()); iron(b); for (const v of [0.25, 0.5, 0.75]) { const p = roof(s > 0 ? 1 : 0, v); b.tube([[s * 0.494, 0.43, 0], [s * 0.494, p[1], p[2]]], 0.007, 3); } });
      });
    },
    roof: (b) => {
      b.move(0, 0, cz, () => {
        seamed(b, roof, 9, 8, { paint: banded(b, 1, 2) });
        vault(b, -0.36, 0.36, 0.645, 0.075, 5, 2);
      });
      iron(b);
      for (const x of [0.2, 0.5]) b.tube([[x, 0.1, 0.27], [x, 0.36, 0.27]], 0.009, 5);
      b.move(0.35, 0, 0, () => awning(b, 0.32, [0.42, 0.06], [0.36, 0.29], 7, 1.0, 0.01));
    },
    trade: (b) => {
      b.move(-0.33, y0, cz - 0.05, () => { crate(b, 0.15, 0.12, 0.13); b.move(0.005, 0.124, 0, () => b.turn(0.2, () => crate(b, 0.11, 0.09, 0.11, '#d8ae78'))); });
      b.move(-0.12, y0, cz - 0.04, () => crate(b, 0.17, 0.15, 0.13, '#d8ae78'));
      for (const [x, z, s] of [[0.09, -0.2, 1], [0.22, -0.17, 1.05], [0.36, -0.2, 1]]) b.move(x, y0, z, () => cask(b, s, '#a87c50', COPPER));
      sack(b, 0.27, y0, 0.03, 0.9, '#e6d3ae'); sack(b, 0.4, y0, 0.03, 0.85, '#dcc39a', '#c9d6d8');
      trunks(b, -0.49, y0, 0.12, { n: 4, rows: 3, r: 0.034, len: 0.24 });
      barge(b, 4, 0.335, 0.4, 0.05, 0.46, 0.23);
      // La grue, sur son propre pieu dans l'eau.
      b.move(0.1, 0, 0.4, () => {
        b.use(RUST, { vary: 0.03, snow: 0.1 }).lathe([[0.075, -0.3], [0.075, 0.05]], 12);
        b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[0.08, 0.05], [0.08, 0.1], [0, 0.102]], 12);
        b.use(COPPER, { vary: 0.02, snow: 0.4 }).lathe([[0.036, 0.1], [0.022, 0.13], [0.016, 0.48], [0.028, 0.5], [0.012, 0.53], [0, 0.56]], 8);
        b.turn(1.45, () => {
          iron(b);
          bar(b, [0, 0.24, 0.01], [0, 0.66, 0.27], 0.022, 0.022, [1, 0, 0]);
          b.tube([[0, 0.52, 0], [0, 0.66, 0.27]], 0.007, 4).tube([[0, 0.36, 0.09], [0, 0.55, 0.07]], 0.006, 3).tube([[0, 0.5, 0.18], [0, 0.61, 0.17]], 0.006, 3);
          b.use('#9aa3a5', { vary: 0, snow: 0.2 }).tube([[0, 0.66, 0.28], [0, 0.46, 0.28]], 0.005, 3);
          both((s) => b.tube([[0, 0.47, 0.28], [s * 0.05, 0.4, 0.28]], 0.0045, 3));
          b.move(0, 0.3, 0.28, () => b.turn(0.5, () => crate(b, 0.12, 0.1, 0.1, '#d8ae78')));
        });
      });
      b.move(-0.44, 0.44, cz - 0.17, () => funnel(b, 0.4, 0.034));
    },
    decor: (b) => {
      gaslight(b, -0.2, 0.52, 0.32);
      rush(b, 0.61, 0.16, 0.85); rush(b, -0.6, 0.06, 0.85); rush(b, 0.56, -0.38, 0.95, 2); rush(b, -0.42, -0.52, 0.95, 2);
      pads(b, -0.4, 0.5, 3, '#f7d774');
    },
  };
})();

/** Atome : trois bouées géantes pleines à craquer, amarrées à leur flotteur, le feu au sommet. */
const buoyStores: Craft = (() => {
  const [cz, y0] = [-0.17, 0.15];
  const silos = [[-0.33, 0.155, 0.62, PINK], [0.02, 0.185, 0.88, MINT], [0.36, 0.145, 0.56, LEMON]] as const;
  return {
    seed: 4137,
    base: (b) => {
      basin(b, 5, shore(0.66, 1), 7);
      b.move(0, 0, cz + 0.02, () => floatbox(b, 1.1, 0.58, y0, '#bfe6e2', { r: 0.18, deck: TERRAZZO, stripe: () => b.use(MUSTARD, { vary: 0, snow: 0.5 }) }));
      b.move(-0.36, 0, 0.27, () => floatbox(b, 0.36, 0.3, y0, PINK, { r: 0.08, deck: TERRAZZO }));
      bridge(b, [0.0, 0.145, 0.13], [0.0, 0.06, 0.61], 0.2, { tones: DECKS[5], beam: () => white(b), step: 0.05 });
    },
    walls: (b) => {
      const goods = [MUSTARD, '#ec8a6b', MINT, SHELLAC, SEA];
      silos.forEach(([x, r, h, c], k) => b.move(x, 0, cz, () => {
        b.use(c, { vary: 0.005, snow: 0.3 }).lathe([[r * 1.12, y0], [r * 1.12, y0 + 0.05], [r, y0 + 0.07], [r, h - 0.1]], 20);
        white(b);
        b.lathe([[r * 1.0, h - 0.1], [r * 1.05, h - 0.095], [r * 1.05, h - 0.075], [r, h - 0.07]], 20);
        // Le ventre ouvert : des étagères pleines.
        b.move(0, y0 + 0.055, r * 0.9, () => {
          const [w, tall] = [r * 1.25, h - y0 - 0.2];
          white(b); plate(b, arch(w + 0.04, tall + 0.03, 8), r * 0.16);
          b.use('#4b5a5c', { vary: 0, snow: 0 }).face(arch(w, tall, 8).map(([p, q]): Vec3 => [p, q, r * 0.162]));
          const rows = Math.max(2, Math.round(tall / 0.13));
          for (let j = 0; j < rows; j++) {
            const y = 0.012 + (j * (tall - 0.02)) / rows;
            white(b); b.move(0, y - 0.008, r * 0.2, () => b.box(w * 0.96, 0.012, 0.06, { bevel: 0 }));
            const n = j === rows - 1 ? 1 : 2;
            for (let i = 0; i < n; i++) b.move(((i + 0.5) / n - 0.5) * w * 0.8 + (n < 2 ? 0 : 0), y + 0.004, r * 0.2, () => crate(b, 0.072, 0.062 + ((i + j + k) % 3) * 0.01, 0.06, goods[(i + j * 2 + k) % 5], SHELLAC));
          }
        });
        both((s) => b.move(s * r * 0.98, h * 0.62, 0.02, () => b.turn((s * Math.PI) / 2, () => porthole(b, 0.035, {}))));
      }));
      white(b);
      b.tube([[-0.2, 0.5, cz - 0.05], [-0.12, 0.5, cz - 0.05]], 0.03, 8).tube([[0.18, 0.42, cz - 0.05], [0.24, 0.42, cz - 0.05]], 0.03, 8);
    },
    roof: (b) => {
      silos.forEach(([x, r, h, c], k) => b.move(x, 0, cz, () => {
        // La calotte rayée, puis la cage et le feu de bouée.
        const dome: Spot = (u, v) => { const a = v * Math.PI * 0.46; return polar(u, r * 1.02 * Math.cos(a), h - 0.075 + r * 0.95 * Math.sin(a)); };
        const n = k === 1 ? 14 : 12;
        for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { if (i % 2) b.use(SHELLAC, { vary: 0.005, snow: 1 }); else tinted(b, 1); b.face([dome(i / n, j / 3), dome((i + 1) / n, j / 3), dome((i + 1) / n, (j + 1) / 3), dome(i / n, (j + 1) / 3)]); }
        const top = h - 0.075 + r * 0.95;
        b.use(MUSTARD, { vary: 0, snow: 0.5 }).lathe([[r * 0.3, top - 0.03], [r * 0.34, top], [r * 0.2, top + 0.014], [0, top + 0.016]], 12);
        metal(b, CHROME);
        for (let q = 0; q < 4; q++) b.tube([polar(q / 4 + 0.125, r * 0.28, top), polar(q / 4 + 0.125, r * 0.18, top + r * 0.75)], 0.007, 4);
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(0, top + r * 0.38, 0, () => b.ball(r * 0.17, r * 0.24, r * 0.17, { detail: 1 }));
        b.use(c === LEMON ? PINK : LEMON, { vary: 0, snow: 0.6 }).move(0, top + r * 0.74, 0, () => b.lathe([[r * 0.24, 0], [r * 0.2, 0.02], [0, 0.04]], 10));
      }));
      // Le parasol de la pierre et des fûts.
      white(b);
      for (const x of [0.2, 0.5]) b.tube([[x, 0.1, 0.32], [x, 0.4, 0.32]], 0.009, 5);
      b.move(0.35, 0, 0, () => awning(b, 0.32, [0.47, 0.0], [0.4, 0.34], 5, 1.0, 0.012));
    },
    trade: (b) => {
      trunks(b, -0.48, y0, 0.15, { n: 4, rows: 3, r: 0.032, len: 0.23, bark: ['#b0753f', '#c08650'], cut: '#efcf9c', jag: 0.01 });
      metal(b, CHROME);
      for (const z of [0.2, 0.32]) b.tube([[-0.522, y0, z], [-0.515, 0.26, z], [-0.43, 0.345, z], [-0.33, 0.345, z], [-0.245, 0.26, z], [-0.238, y0, z]], 0.0065, 4);
      for (const [x, z, c] of [[0.24, 0.07, MINT], [0.36, 0.09, ''], [0.46, 0.04, SEA]] as const) b.move(x, y0, z, () => b.use(c || WHITE, { tint: c ? 0 : 1, vary: 0.01, snow: 0.6 }).lathe([[0.05, 0], [0.05, 0.045], [0.054, 0.049], [0.05, 0.053], [0.05, 0.09], [0.054, 0.094], [0.05, 0.098], [0.05, 0.13], [0.045, 0.134], [0, 0.132]], 11));
      barge(b, 5, 0.33, 0.42, -0.08, 0.44, 0.25);
    },
    decor: (b) => {
      b.move(-0.22, LEVEL, 0.52, () => b.turn(0.1, () => airboat(b, PINK, 0.6)));
      rush(b, 0.6, 0.14, 0.85); rush(b, -0.6, 0.0, 0.85); rush(b, 0.52, -0.42, 0.95, 2); rush(b, -0.45, -0.5, 0.9);
      pads(b, -0.5, 0.46, 2, '#f7a8b8');
    },
  };
})();

/** Une feuille de lotus géante : le parapluie des étoiles, son bord aux couleurs du joueur. */
function parasolLeaf(b: Builder, r: number, wave = 0.03, n = 18): void {
  const at = (k: number, f: number, dip: number): Vec3 => polar(k / n, r * f, dip + (f > 0.9 ? wave * Math.sin((k / n) * TAU * 3) : 0));
  const rows: ReadonlyArray<Flat> = [[0, -0.045], [0.35, -0.005], [0.75, 0.012], [1, -0.02]];
  for (let k = 0; k < n; k++) for (let j = 1; j < rows.length; j++) {
    const quad = [at(k, rows[j][0], rows[j][1]), at(k + 1, rows[j][0], rows[j][1]), at(k + 1, rows[j - 1][0], rows[j - 1][1]), at(k, rows[j - 1][0], rows[j - 1][1])];
    if (j === 3) { if (k % 2) cream(b, 0); else team(b, 0); } else b.use(CELADON[(k + j) % 2 ? 0 : 1], { vary: 0.02, snow: 0.9 });
    b.face(j === 1 ? quad.slice(0, 3) : quad);
    b.use('#e3bda6', { vary: 0.02, snow: 0 }).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse());
  }
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 });
  b.tube(seq(n).map((u) => at(u * n, 1, -0.024)), 0.007, 4);
  for (let k = 0; k < n / 3; k++) b.tube([at(k * 3 + 1, 0.05, -0.036), at(k * 3 + 1, 0.4, 0), at(k * 3 + 1, 0.76, 0.017)], [0.006, 0.005, 0.003], 3);
}

/** Étoiles : trois fleurs ouvertes pleines de vivres, chacune sous sa feuille-parapluie. */
const lotusStores: Craft = (() => {
  const beds = [[-0.31, -0.2, 0.27, 0.66], [0.3, -0.21, 0.27, 0.78], [0.0, -0.06, 0.26, 0.93]] as const;
  return {
    seed: 4139,
    base: (b) => {
      basin(b, 6, shore(0.66, 2), 7);
      beds.forEach(([x, z, r], k) => b.move(x, 0, z, () => lily(b, r, 0.07 + k * 0.012, { n: 20, veins: 7, notch: [0.72, 0.28, 0.5][k], tone: CELADON[k] })));
      b.move(-0.33, 0, 0.3, () => lily(b, 0.21, 0.065, { n: 18, veins: 6, notch: 0.8, tone: CELADON[2] }));
      b.move(0.33, 0, 0.3, () => lily(b, 0.21, 0.065, { n: 18, veins: 6, notch: 0.2, tone: CELADON[1] }));
      for (const [z, r, y] of [[0.33, 0.1, 0.075], [0.48, 0.085, 0.06], [0.59, 0.06, 0.05]]) b.move(0, y, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[r * 0.7, -0.05], [r, -0.01], [r, 0], [0, 0.002]], 14); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r, -0.008], [r * 1.05, 0], [r * 0.97, 0.006]], 14); });
    },
    walls: (b) => {
      beds.forEach(([x, z, r], k) => b.move(x, 0.07 + k * 0.012, z, () => {
        corolla(b, 7, 0.15, bend([[r * 0.42, 0.0], [r * 0.72, 0.045], [r * 0.84, 0.13], [r * 0.95, 0.2 - k * 0.02]]), { spin: k * 0.05, nu: 3, nv: 4, tip: '#ee94aa', under: '#ffd9dc', thick: 0.014 });
        honey(b); b.lathe([[r * 0.5, 0.0], [r * 0.52, 0.035], [0, 0.036]], 14);
      }));
    },
    roof: (b) => {
      beds.forEach(([x, z, r, h], k) => {
        const s = k === 2 ? 0 : Math.sign(x);
        const back = z - r * 0.62;
        b.use('#8fcaa0', { vary: 0.02, snow: 0.3 }).tube([[x + s * 0.09, 0.02, back], [x + s * 0.12, h * 0.55, back - 0.03], [x + s * 0.05, h * 0.9, z - 0.06], [x, h - 0.03, z]], [0.026, 0.02, 0.016, 0.013], 7);
        b.move(x, h, z, () => b.pitch(0.12, () => b.roll(-s * 0.08, () => parasolLeaf(b, r * 1.04))));
      });
      // Une perle de rosée roule au creux de la plus haute.
      b.move(0.0, 0.935, -0.06, () => pearl(b, 0.034));
    },
    trade: (b) => {
      beds.forEach(([x, z], k) => { const y = 0.106 + k * 0.012; for (const [i, [dx, dz, s]] of [[-0.062, 0.035, 0.95], [0.06, 0.04, 1.05], [0, -0.06, 1.1]].entries()) b.move(x + dx, y, z + dz, () => drumlet(b, s, (i + k) % 3 === 0)); b.move(x, y + 0.108, z - 0.02, () => drumlet(b, 0.95, k === 1)); });
      trunks(b, -0.43, 0.085, 0.2, { n: 4, rows: 3, r: 0.032, len: 0.21, bark: ['#c08a55', '#cf9a5f'], cut: '#f3dcb2', jag: 0.008 });
      ceramic(b);
      for (const z of [0.23, 0.37]) b.tube([[-0.5, 0.14, z], [-0.47, 0.085, z], [-0.33, 0.07, z], [-0.19, 0.085, z], [-0.16, 0.14, z]], [0.004, 0.014, 0.014, 0.014, 0.004], 6);
      b.move(0.34, 0.07, 0.31, () => { ceramic(b); b.lathe([[0.08, 0], [0.12, 0.04], [0.127, 0.058], [0.112, 0.058], [0.096, 0.036], [0, 0.032]], 16); squared(b, -0.01, 0.036, 0, 0.3, ['#a9b4b6', '#c9bfb0', '#8fa0a6'], 7, 0.6); });
      for (const u of [0.72, 0.28]) { const [x, z] = u > 0.5 ? [-0.31, -0.2] : [0.3, -0.21]; b.move(x, 0, z, () => fall(b, u, 0.09, [0.26, 0.1], [0.32, LEVEL], 2)); }
    },
    decor: (b) => {
      bellflower(b, 0.56, 0.12, 0.44, [0.03, 0.06], 0.8); bellflower(b, -0.57, 0.1, 0.4, [-0.03, 0.06], 0.75);
      for (const [x, z, a] of [[0.14, 0.52, 0.6], [-0.15, 0.55, 2.6]]) carp(b, x, z, a, 1, '#ffb27a');
      rush(b, 0.0, -0.58, 0.9, 2); rush(b, 0.56, -0.32, 0.8); pads(b, -0.5, -0.44, 2, BLUSHED);
    },
  };
})();

// -------------------- les outils des métiers, comme en prairie

const STEEL = '#aeb9bf';
const BRONZED = '#e0a24c';
/** Une couronne plate, face à +z, percée d'un trou. */
const annulus = (b: Builder, r0: number, r1: number, d: number, n = 18): void => void b.pitch(Math.PI / 2, () => b.lathe([[r0, -d / 2], [r1, -d / 2], [r1, d / 2], [r0, d / 2], [r0, -d / 2]], n));
/** Un disque plein, face à +z. */
const puck = (b: Builder, r: number, d: number, n = 14): void => void b.pitch(Math.PI / 2, () => b.lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], n));
/** Une roue dentée, face à +z. */
function cog(b: Builder, r: number, teeth: number, d: number, o: { rim: () => void; spoke?: () => void; spokes?: number }): void {
  const { rim, spoke = rim, spokes = 5 } = o;
  rim();
  annulus(b, r * 0.62, r * 0.86, d, Math.max(14, teeth * 2));
  for (let k = 0; k < teeth; k++) b.roll((k * TAU) / teeth, () => b.move(0, r * 0.83, 0, () => b.box(((r * TAU) / teeth) * 0.52, r * 0.2, d * 0.96, { bevel: 0, taper: 0.7, taperZ: 1 })));
  spoke();
  for (let k = 0; k < spokes; k++) b.roll(((k + 0.5) * TAU) / spokes, () => b.move(0, r * 0.1, 0, () => b.box(r * 0.13, r * 0.56, d * 0.6, { bevel: 0 })));
  puck(b, r * 0.2, d * 1.35, 10);
}
/** Un tuyau qui tourne sans se pincer : `tube` vrille quand il passe de la verticale à l'horizontale. */
function pipe(b: Builder, path: readonly Vec3[], radius: number | readonly number[], n = 8): void {
  let side: Vec3 | undefined;
  const rows = path.map((p, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const s: Vec3 = side ?? cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d);
    const f = dot(s, d);
    const x = side = unit([s[0] - d[0] * f, s[1] - d[1] * f, s[2] - d[2] * f]);
    const y = cross(d, x);
    const r = typeof radius === 'number' ? radius : radius[k];
    return Array.from({ length: n + 1 }, (_, i): Vec3 => { const [u, v] = [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]; return [p[0] + x[0] * u + y[0] * v, p[1] + x[1] * u + y[1] * v, p[2] + x[2] * u + y[2] * v]; });
  });
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < n; i++) b.face([rows[k - 1][i], rows[k - 1][i + 1], rows[k][i + 1], rows[k][i]]);
}
/** Un marteau : le manche monte le long de y, la tête est en travers. */
function hammer(b: Builder, long: number, s = 1, head: string = STEEL, grip: string = WOOD_PALE, skin: Skin = { vary: 0.03, snow: 0.3 }): void {
  b.use(grip, { vary: 0.04, snow: 0.3 }).tube([[0, 0, 0], [0, long, 0]], [0.013 * s, 0.01 * s], 6);
  b.use(head, skin).move(0, long - 0.012 * s, 0, () => {
    b.box(0.06 * s, 0.044 * s, 0.044 * s, { bevel: 0.006 * s, middle: true });
    for (const q of [-1, 1]) b.move(q * 0.048 * s, 0, 0, () => b.box(0.038 * s, 0.056 * s, 0.056 * s, { bevel: 0.01 * s, middle: true }));
  });
}
/** Une scie à main pendue par sa poignée, la lame vers le bas. */
function handsaw(b: Builder, s: number, metal: string, grip: string = WOOD): void {
  b.use(metal, { vary: 0.03, snow: 0.2, glow: 1 }).slab([[-0.014 * s, -0.2 * s], [0.012 * s, -0.2 * s], [0.03 * s, -0.03 * s], [-0.03 * s, -0.03 * s]], 0.008 * s);
  b.use(grip, { vary: 0.04, snow: 0.2 }).move(0, -0.015 * s, 0, () => b.box(0.075 * s, 0.045 * s, 0.022 * s, { bevel: 0.008 * s, middle: true }));
}
/** Des outils pendus à une barre, de `x0` à `x1`. */
function toolrack(b: Builder, x0: number, x1: number, y: number, z: number, kinds: readonly ('axe' | 'hammer' | 'saw')[], metal: string, rail: string, s = 1): void {
  b.use(rail, { vary: 0.03, snow: 0.2 }).tube([[x0 - 0.04, y, z], [x1 + 0.04, y, z]], 0.009, 5);
  kinds.forEach((kind, k) => b.move(lerp(x0, x1, kinds.length > 1 ? k / (kinds.length - 1) : 0.5), y - 0.012, z + 0.014 + (k % 2) * 0.012, () => {
    if (kind === 'saw') return handsaw(b, s, metal);
    b.move(0, -0.2 * s, 0, () => (kind === 'axe' ? axe(b, 0.2 * s, 0.66 * s, metal) : hammer(b, 0.2 * s, 0.86 * s, metal)));
  }));
}
/** L'établi : un plateau épais, des pieds, une tablette. */
function bench(b: Builder, w: number, d: number, h: number, top: () => void, leg: () => void): void {
  leg();
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.move(x * (w / 2 - 0.035), -0.06, z * (d / 2 - 0.03), () => b.box(0.03, h + 0.03, 0.03, { bevel: 0 }));
  b.move(0, h * 0.35, 0, () => b.box(w - 0.07, 0.014, d - 0.05, { bevel: 0 }));
  top();
  b.move(0, h - 0.032, 0, () => b.box(w, 0.04, d, { bevel: 0.01 }));
}
/** Un étau, face à +z. */
function vise(b: Builder, s: number, body: string, jaw: string): void {
  b.use(body, { vary: 0.02, snow: 0.2 }).lathe([[0.03 * s, 0], [0.024 * s, 0.02 * s], [0.016 * s, 0.045 * s]], 8);
  b.move(0, 0.06 * s, 0, () => b.box(0.075 * s, 0.04 * s, 0.04 * s, { bevel: 0.006 * s, middle: true }));
  b.use(jaw, { vary: 0.02, snow: 0.2, glow: 1 }).move(0.05 * s, 0.066 * s, 0, () => b.box(0.018 * s, 0.056 * s, 0.056 * s, { bevel: 0, middle: true }));
  b.tube([[0.055 * s, 0.056 * s, 0], [0.105 * s, 0.056 * s, 0]], 0.007 * s, 5);
  b.tube([[0.1 * s, 0.03 * s, 0.018 * s], [0.1 * s, 0.082 * s, -0.018 * s]], 0.005 * s, 4);
}
/** La hache du premier atelier, coulée dans le bronze. */
function greatAxe(b: Builder, long: number): void {
  b.use(WOOD_PALE, { vary: 0.03, snow: 0.4 }).tube([[0, -0.06, 0], [0, long * 0.5, 0], [0, long + 0.05, 0]], [0.028, 0.024, 0.027], 8);
  for (const y of [0.3, 0.52]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, long * y, 0, () => b.lathe([[0.025, 0], [0.033, 0.004], [0.033, 0.046], [0.025, 0.05]], 8));
  b.move(0, long - 0.05, 0, () => {
    b.use(BRONZED, { glow: 1, vary: 0.02, snow: 0.3 }).slab([[-0.075, -0.05], [0.12, -0.062], [0.12, 0.062], [-0.075, 0.05]], 0.066);
    b.slab([[0.1, -0.06], [0.2, -0.155], [0.245, -0.08], [0.258, 0], [0.245, 0.08], [0.2, 0.155], [0.1, 0.06]], 0.044);
    b.use('#f6cf86', { glow: 1, vary: 0, snow: 0.3 }).slab([[0.196, -0.176], [0.262, -0.09], [0.278, 0], [0.262, 0.09], [0.196, 0.176]], 0.018);
    for (const x of [-0.05, 0.06]) b.use('#a8662c', { glow: 1, vary: 0, snow: 0.2 }).move(x, 0, 0, () => b.box(0.018, 0.128, 0.078, { bevel: 0, middle: true }));
  });
}
/** Un maillet de géant, cerclé de laiton. */
function greatHammer(b: Builder, long: number): void {
  b.use(WOOD_PALE, { vary: 0.03, snow: 0.4 }).tube([[0, -0.08, 0], [0, long * 0.5, 0], [0, long + 0.09, 0]], [0.026, 0.023, 0.025], 8);
  for (const y of [0.32, 0.54]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, long * y, 0, () => b.lathe([[0.024, 0], [0.032, 0.004], [0.032, 0.044], [0.024, 0.048]], 8));
  b.move(0, long, 0, () => {
    b.use('#8d979c', { vary: 0.02, snow: 0.6 }).box(0.17, 0.115, 0.115, { bevel: 0.014, middle: true });
    for (const s of [-1, 1]) {
      b.use(BRASS, { glow: 1, vary: 0, snow: 0.4 }).move(s * 0.09, 0, 0, () => b.box(0.026, 0.13, 0.13, { bevel: 0.008, middle: true }));
      b.use('#a9b4b9', { vary: 0.02, snow: 0.6 }).move(s * 0.13, 0, 0, () => b.box(0.066, 0.15, 0.15, { bevel: 0.024, middle: true }));
    }
  });
}
/** Le minerai, le charbon et le feu gardent les couleurs du premier four. */
const ORE = ['#9a6f58', '#d8763a', '#8d7468', '#f0a45c'] as const;
const COAL = ['#33313a', '#25242b', '#45434d'] as const;
const EMBER = '#ff5a14';
const FLAME = '#ff7a1f';
const SPARK = '#ffc04a';
const MOLTEN = '#ff9a2e';
const hot = (b: Builder, color: string): void => void b.use(color, { glow: 2, snow: 0, vary: 0 });
/** La gueule : le noir, la braise, les charbons. Le mur est en z = 0. */
function maw(b: Builder, w: number, h: number, deep = 0.02): void {
  b.use('#2b1712', { snow: 0, vary: 0 });
  plate(b, arch(w, h, 8), deep);
  const flat = (f: number, g: number, z: number): void => void b.face(arch(w * f, h * g, 8, 0, 0.006).map(([x, y]): Vec3 => [x, y, z]));
  hot(b, EMBER);
  flat(0.88, 0.9, deep + 0.003);
  hot(b, FLAME);
  flat(0.62, 0.6, deep + 0.006);
  const n = Math.max(4, Math.round(w / 0.036));
  for (let k = 0; k < n * 2 - 1; k++) {
    const up = k >= n;
    const x = up ? ((k - n + 1) / n - 0.5) * w * 0.86 : ((k + 0.5) / n - 0.5) * w * 0.9;
    if (k % 4 === 2) b.use('#3a2420', { snow: 0 }); else hot(b, k % 3 ? FLAME : SPARK);
    b.move(x, up ? 0.046 : 0.018, deep + (up ? 0.012 : 0.028), () => b.ball(0.023, 0.019, 0.022, { detail: 0 }));
  }
}
/** L'arc de pierres autour de la gueule, ses deux piédroits. */
function voussoirs(b: Builder, w: number, h: number, n: number, t: number, depth: number, paint: (k: number) => void): void {
  const [r, y0] = [w / 2 + t / 2, h - w / 2];
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI;
    paint(k);
    b.move(Math.cos(a) * r, y0 + Math.sin(a) * r, depth / 2, () => b.roll(a - Math.PI / 2, () => b.box(((Math.PI * r) / n) * 1.04, t, depth, { bevel: 0.008, middle: true })));
  }
  for (const s of [-1, 1]) { paint(s + 1); b.move(s * r, -0.05, depth / 2, () => b.box(t, y0 + 0.05, depth, { bevel: 0.008 })); }
}
/** Une rigole où coule le métal. */
function runnel(b: Builder, path: readonly Vec3[], w: number, lip: string, glow = MOLTEN): void {
  path.slice(1).forEach((q, k) => {
    const p = path[k];
    b.use(lip, { vary: 0.03, snow: 0.2 });
    bar(b, p, q, w + 0.036, 0.03);
    hot(b, glow);
    bar(b, [p[0], p[1] + 0.0168, p[2]], [q[0], q[1] + 0.0168, q[2]], w, 0.0032);
  });
}
/** Des lingots en pyramide : `rows` dit combien par rang. */
function ingots(b: Builder, x: number, y: number, z: number, yaw: number, rows: readonly number[], paint: (r: number, k: number) => void, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => rows.forEach((n, r) => { for (let k = 0; k < n; k++) { paint(r, k); b.move((k - (n - 1) / 2) * 0.062 * s, r * 0.032 * s, 0, () => b.box(0.054 * s, 0.031 * s, 0.115 * s, { bevel: 0.007 * s, taper: 0.74, taperZ: 0.86 })); } })));
}
/** Des lingots de cuivre en peau de bœuf, empilés. */
function oxhides(b: Builder, x: number, z: number, n: number): void {
  for (let k = 0; k < n; k++) b.move(x, 0.02 + k * 0.026, z, () => b.turn(0.3 + (k % 2 ? 0.16 : -0.05), () => {
    b.use('#d9824a', { vary: 0.07, snow: 0.2, glow: 1 }).box(0.12, 0.024, 0.075, { bevel: 0 });
    for (const p of [-1, 1]) for (const q of [-1, 1]) b.move(p * 0.062, 0.001, q * 0.042, () => b.turn(-p * q * 0.75, () => b.box(0.052, 0.022, 0.024, { bevel: 0 })));
  }));
}
/** Le haut de la cheminée : le noir du dedans et la braise, que l'on voit d'en haut. */
function throat(b: Builder, r: number, y: number): void {
  hot(b, '#ff7a24');
  b.move(0, y, 0, () => b.lathe([[r, 0], [0, 0.012]], 12));
  for (let k = 0; k < 5; k++) { if (k % 2) b.use('#2b2422', { snow: 0 }); else hot(b, '#ffb347'); b.move(Math.cos(k * 1.26) * r * 0.5, y + 0.015, Math.sin(k * 1.26) * r * 0.5, () => b.ball(r * 0.26, r * 0.2, r * 0.26, { detail: 0 })); }
}
/** Les pointes peintes du premier four, tout autour d'un fût. */
function points(b: Builder, n: number, y: number, r: number, s: number, lean: number, paint: () => void, spin = 0): void {
  for (let k = 0; k < n; k++) { paint(); b.turn((k / n) * TAU + spin, () => b.move(0, y, r, () => b.pitch(-lean, () => b.slab([[-0.03 * s, -0.028 * s], [0.03 * s, -0.028 * s], [0, 0.032 * s]], 0.01)))); }
}
/** Un moule de pierre, la forme d'une hache encore rouge dedans. */
function axeMould(b: Builder, x: number, z: number, yaw: number, color: string): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    b.use('#a39a8c', { vary: 0.06, snow: 0.3 }).box(0.125, 0.06, 0.17, { bevel: 0.01 });
    hot(b, color);
    b.move(0, 0.0615, 0, () => b.pitch(-Math.PI / 2, () => {
      b.face([[-0.014, -0.055, 0], [0.014, -0.055, 0], [0.02, 0.01, 0], [-0.02, 0.01, 0]]);
      b.face([[-0.02, 0.01, 0], [0.02, 0.01, 0], [0.047, 0.045, 0], [0.026, 0.062, 0], [-0.026, 0.062, 0], [-0.047, 0.045, 0]]);
    }));
  }));
}

// --------------------------------------------------------- l'atelier

/** Bronze : la cale des charpentiers de pirogues, sous un long berceau de roseau ; la hache de bronze au faîte. */
const canoeYard: Craft = (() => {
  const [cz, y0] = [-0.18, 0.15];
  const h: Hull = { half: 0.32, long: 0.46, low: 0.5, high: 0.93, sweep: 0.07, over: 0.07 };
  return {
    seed: 4142,
    base: (b) => {
      basin(b, 2, shore(0.71), 7);
      oaks(b, [[-0.52, 0.12], [0.1, 0.13], [-0.52, -0.45], [0.52, -0.45], [0.12, 0.44], [0.52, 0.44], [0.54, 0.1]], (k) => (k > 3 && k < 6 ? 0.5 : 0.13), 0.026);
      oaken(b);
      for (const z of [0.1, -0.44]) bar(b, [-0.55, 0.108, z], [0.55, 0.108, z], 0.04, 0.036);
      boards(b, y0, -0.5, 0.15, () => [-0.56, 0.56], DECKS[2], 0.092);
      boards(b, y0, 0.15, 0.46, () => [0.09, 0.56], DECKS[2], 0.078);
      bridge(b, [-0.02, 0.145, 0.15], [-0.02, 0.05, 0.67], 0.17, { tones: DECKS[2], beam: () => oaken(b) });
    },
    walls: (b) => {
      // La façade de natte sous le berceau, entre des gerbes.
      b.move(0, 0, 0.03, () => {
        weave(b, sheer(0.92, y0, 0.66), 12, 5, ['#b39a55', '#d9c67e'], 0.012);
        for (const x of [-0.46, -0.16, 0.1, 0.46]) bundle(b, [[x, y0, 0.014], [x, 0.68, 0.014]], 0.026, [0, 0, 1], 6, DRY, false);
      });
      b.move(0, 0, cz, () => b.turn(Math.PI / 2, () => both((s) => reedwall(b, h, s * (h.long - 0.03), y0, 7))));
      b.use('#4d3a26', { vary: 0.02, snow: 0 }).face([[0.46, y0, -0.46], [-0.46, y0, -0.46], [-0.46, 0.6, -0.46], [0.46, 0.6, -0.46]]);
    },
    roof: (b) => {
      b.move(0, 0, cz, () => b.turn(Math.PI / 2, () => {
        reeded(b, h, { rows: 5, width: 0.135, foot: y0, keel: 0.042, horn: 0.1 });
        both((s) => frieze(b, flank(h, s), 0.42, 0.68, 8, 0.09, 0.1));
        for (const s of [-1, 1]) b.move(0, h.high + 0.2, s * (h.long + 0.14), () => b.turn(s > 0 ? -Math.PI / 2 : Math.PI / 2, () => beak(b, 0.72)));
      }));
      b.move(0.06, 1.0, cz, () => b.turn(0.12, () => b.roll(-0.34, () => greatAxe(b, 0.5))));
      b.move(0.32, 0, 0, () => awning(b, 0.42, [0.61, 0.13], [0.5, 0.46], 5, 1.05, 0.02));
    },
    trade: (b) => {
      b.move(-0.31, y0, 0.05, () => roundDoor(b, 0.115, { frame: PATINA, sill: '#a5865a', step: 0.09 }));
      toolrack(b, -0.07, 0.04, 0.54, 0.075, ['axe', 'saw'], BRONZED, WOOD_DARK, 1.1);
      b.move(0.32, y0, 0.28, () => {
        bench(b, 0.4, 0.17, 0.19, () => b.use('#d9a86c', { vary: 0.03, snow: 0.3 }), () => b.use(WOOD_DARK, { vary: 0.05, snow: 0.2 }));
        b.move(-0.16, 0.21, 0.03, () => b.turn(0.25, () => b.roll(-Math.PI / 2, () => axe(b, 0.2, 0.85, BRONZED))));
        for (let k = 0; k < 3; k++) b.use(BRONZED, { glow: 1, vary: 0.05, snow: 0.2 }).move(0.09 + k * 0.038, 0.206 + k * 0.0045, -0.03 + k * 0.022, () => b.turn(0.5, () => b.pitch(-Math.PI / 2, () => b.slab([[-0.013, -0.03], [0.013, -0.03], [0.03, 0.035], [-0.03, 0.035]], 0.014))));
      });
      // La pirogue sur ses bers, les pieds dans l'eau : à moitié creusée, l'herminette dedans.
      for (const x of [-0.46, -0.24]) {
        oaken(b);
        both((s) => bar(b, [x, -0.1, 0.4 + s * 0.11], [x, 0.2, 0.4 + s * 0.055], 0.03, 0.03, [1, 0, 0]));
        bar(b, [x, 0.13, 0.31], [x, 0.13, 0.49], 0.036, 0.036);
      }
      b.move(-0.355, 0.148, 0.4, () => b.turn(0.1, () => {
        canoe(b, 0.55, 0.17, 0.1, { out: '#c08d57', inside: '#e8c48e', rim: '#edcf9d', band: true, sheer: 0.6 });
        b.move(0.05, 0.1, 0.0, () => b.roll(-0.75, () => axe(b, 0.18, 0.85, BRONZED)));
        for (let k = 0; k < 6; k++) b.use(k % 2 ? '#f0d3a2' : '#e2bd8a', { vary: 0.08, snow: 0.3 }).move(-0.14 + k * 0.035, 0.04, (k % 3) * 0.02 - 0.02, () => b.turn(k * 1.7, () => b.box(0.034, 0.012, 0.018, { bevel: 0, taper: 0.5 })));
      }));
      trunks(b, -0.655, 0.03, -0.32, { n: 2, rows: 1, r: 0.038, len: 0.34 });
    },
    decor: (b) => {
      for (let k = 0; k < 7; k++) b.use(k % 2 ? '#ecc795' : '#d8ae78', { vary: 0.08, snow: 0.2 }).move(-0.3 + Math.sin(k * 2.4) * 0.12, LEVEL + 0.003, 0.5 + Math.cos(k * 2.4) * 0.05, () => b.turn(k, () => b.box(0.034, 0.008, 0.018, { bevel: 0 })));
      jar(b, 0.49, 0.18, 0.8, CLAY, y0);
      rush(b, 0.66, 0.12, 0.9, 2); rush(b, -0.63, 0.12, 0.85); rush(b, 0.6, -0.36, 1.05, 2); rush(b, 0.12, 0.61, 0.75); rush(b, -0.4, -0.58, 1);
      pads(b, 0.32, 0.58, 3, '#f1a9bd'); pads(b, -0.17, 0.62, 2);
    },
  };
})();

/** Moyen Âge : le chantier naval sur pilotis. La roue à aubes mène la scie, une coque attend au sec, le maillet au faîte. */
const shipwright: Craft = (() => {
  const [cx, cz, y0, y1, y2] = [0.08, -0.17, 0.16, 0.46, 0.7];
  const roof = bonnet({ x: cx, z: cz, w: 1.0, d: 0.74, round: 0.19, low: 0.66, high: 1.2, ridge: 0.26, belly: 0.04, brows: [[0.945, 0.045, 0.17]] });
  const hoist = -0.09;
  return {
    seed: 4144,
    base: (b) => {
      basin(b, 3, shore(0.715, 2), 7);
      trestles(b, [[-0.27, 0.05], [0.08, 0.05], [0.43, 0.05], [-0.27, -0.4], [0.43, -0.4], [0.2, 0.44], [0.55, 0.44]], y0 - 0.03, [[0, 1], [1, 2], [0, 3], [2, 4], [5, 6]], 0.054);
      oak(b);
      for (const z of [0.06, -0.4]) bar(b, [-0.33, 0.125, z], [0.49, 0.125, z], 0.045, 0.04);
      boards(b, y0, -0.45, 0.13, () => [-0.35, 0.51], DECKS[3], 0.095);
      boards(b, y0, 0.13, 0.47, () => [0.15, 0.6], DECKS[3], 0.085);
      bridge(b, [0.02, 0.155, 0.13], [0.02, 0.05, 0.68], 0.18, { tones: DECKS[3], beam: () => oak(b), rise: 0.075, rail: 0.12 });
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // En bas des planches, en haut des colombages.
        walls(b, 0.72, 0.42, (len, side) => { const n = Math.round(len / 0.075); for (let k = 0; k < n; k++) b.use(['#8a6a48', '#7a5b3c', '#96764f'][(k * 2 + side) % 3], { vary: 0.07, snow: 0.2 }).move(((k + 0.5) / n - 0.5) * len, y0, -0.012, () => b.box((len / n) * 0.95, y1 - y0, 0.024, { bevel: 0 })); });
        b.use(OAK, { vary: 0.05, snow: 0.3 }).move(0, y1, 0, () => loft(b, oblong(0.84, 0.54), [[0, 0], [0, 0.04]]));
        for (let k = 0; k < 6; k++) b.move((k / 5 - 0.5) * 0.76, y1 - 0.03, 0.26, () => b.box(0.034, 0.034, 0.05, { bevel: 0 }));
        b.use(LIMED, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(0.82, 0.52), [[0, y1 + 0.035], [0, y2 + 0.05]], false);
        walls(b, 0.82, 0.52, (len, side) => {
          framed(b, len, y1 + 0.035, y2 + 0.02, side % 2 ? 3 : 6, { t: 0.032, brace: side % 2 ? 'cross' : 'ends' });
          if (side % 2 === 0) for (const x of side ? [-0.2, 0.2] : [0.07, 0.205]) b.move(x, y1 + 0.075, 0.004, () => sash(b, 0.085, 0.12, { frame: OAK, lit: x < 0.1, bars: [1, 1] }));
        });
      });
      // La porte haute, sous le sourcil de chaume.
      b.move(hoist, y1 + 0.05, cz + 0.27, () => {
        b.use(OAK, { vary: 0.04, snow: 0.3 }); plate(b, arch(0.19, 0.31, 8), 0.014);
        b.use(DARK, { vary: 0, snow: 0 }).face(arch(0.15, 0.28, 8).map(([x, y]): Vec3 => [x, y, 0.016]));
      });
    },
    roof: (b) => {
      combed(b, roof, { n: 34, rows: 5, thick: 0.078 });
      crest(b, roof, 20, { thick: 0.078, point: 0.11 });
      swans(b, cx - 0.24, 1.26, cz, 0.7);
      b.move(cx + 0.14, 1.22, cz, () => b.turn(0.1, () => b.roll(-0.3, () => greatHammer(b, 0.34))));
      oak(b);
      for (const x of [0.17, 0.57]) b.tube([[x, 0.12, 0.44], [x, 0.5, 0.43]], 0.014, 5);
      b.move(0.37, 0, 0, () => awning(b, 0.42, [0.585, 0.12], [0.485, 0.45], 5, 1.04, 0.012));
    },
    trade: (b) => {
      b.move(0.02, y0, cz + 0.222, () => roundDoor(b, 0.115, { frame: OAK, sill: '#8d7250', metal: '#4a4542', step: 0.1 }));
      b.move(0.37, y0, 0.29, () => {
        bench(b, 0.38, 0.17, 0.19, () => b.use('#c8935c', { vary: 0.03, snow: 0.3 }), () => b.use(OAK, { vary: 0.05, snow: 0.2 }));
        b.move(0.12, 0.196, 0.02, () => vise(b, 0.9, '#5b5450', STEEL));
        b.move(-0.15, 0.212, 0.035, () => b.turn(0.2, () => b.roll(-Math.PI / 2, () => hammer(b, 0.17, 0.9))));
      });
      toolrack(b, 0.28, 0.46, 0.5, cz + 0.24, ['saw', 'axe', 'hammer'], STEEL, OAK, 0.72);
      // La roue, les pales dans le courant.
      const [wx, wy, wz] = [-0.45, 0.27, 0.1];
      b.move(wx, wy, wz, () => {
        wheel(b, 0.255, 0.12, { rim: () => b.use('#8f6440', { vary: 0.03, snow: 0.5 }), spoke: () => oak(b), slats: 12, slat: (k) => (k % 3 ? b.use('#c79a66', { vary: 0.08, snow: 0.4 }) : tinted(b)) });
        b.use('#4a4542', { vary: 0.02, snow: 0.2 }).tube([[0, 0, 0.04], [0, 0, 0.3]], 0.016, 6);
      });
      oak(b);
      for (const q of [-1, 1]) for (const s of [-1, 1]) bar(b, [wx + s * 0.13, -0.1, wz + q * 0.095], [wx + s * 0.012, wy + 0.01, wz + q * 0.095], 0.026, 0.02, [1, 0, 0]);
      // Le châssis de la scie, la grume à moitié fendue, au-dessus de l'eau.
      b.move(-0.36, 0.03, 0.42, () => {
        for (const x of [-0.17, 0.17]) { oak(b); for (const q of [-1, 1]) bar(b, [x, -0.12, q * 0.085], [x, 0.115, q * 0.02], 0.026, 0.024); }
        b.use('#8f6440', { vary: 0.05, snow: 0.6 });
        upright(b, [-0.235, 0.165, 0], [0.235, 0.165, 0], () => b.lathe([[0.05, 0], [0.053, 0.47]], 10));
        b.use('#ecc795', { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) upright(b, [s * 0.234, 0.165, 0], [s * 0.3, 0.165, 0], () => b.lathe([[0.052, 0], [0.046, 0.004], [0, 0.005]], 10));
        b.move(0.125, 0.2175, 0, () => b.box(0.215, 0.004, 0.012, { bevel: 0 }));
        oak(b);
        for (const x of [-0.115, 0.115]) b.move(x, -0.1, 0.075, () => b.box(0.026, 0.55, 0.026, { bevel: 0 }));
        b.move(0, 0.4, 0.075, () => b.box(0.27, 0.03, 0.03, { bevel: 0 }));
        b.use('#c3ccd0', { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.1, 0.075, () => {
          b.box(0.036, 0.305, 0.008, { bevel: 0 });
          for (let k = 0; k < 9; k++) b.slab([[0.017, 0.012 + k * 0.032], [0.036, 0.028 + k * 0.032], [0.017, 0.044 + k * 0.032]], 0.0075);
        });
        tinted(b); b.move(0, 0.397, 0.075, () => b.box(0.075, 0.037, 0.038, { bevel: 0 }));
      });
      // Le palan descend une planche courbe : une membrure de barque.
      oak(b);
      bar(b, [hoist, 0.83, -0.02], [hoist, 0.83, 0.27], 0.03, 0.032);
      b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube([[hoist, 0.82, 0.25], [hoist, 0.62, 0.25]], 0.006, 4);
      b.use('#e2bd8a', { vary: 0.03, snow: 0.3 }).tube([[hoist - 0.1, 0.64, 0.25], [hoist - 0.07, 0.565, 0.25], [hoist, 0.535, 0.25], [hoist + 0.07, 0.565, 0.25], [hoist + 0.1, 0.64, 0.25]], [0.01, 0.017, 0.02, 0.017, 0.01], 5);
      b.use(ROPE, { snow: 0.2 }); both((s) => b.tube([[hoist, 0.64, 0.25], [hoist + s * 0.07, 0.575, 0.25]], 0.0045, 3));
    },
    decor: (b) => {
      duck(b, 0.2, 0.6, 2.7); duck(b, 0.33, 0.58, 2.9, false, 0.8);
      rush(b, 0.66, 0.18, 0.95, 2); rush(b, -0.64, 0.26, 0.85); rush(b, 0.6, -0.36, 1.1, 2); rush(b, -0.5, -0.4, 1.1, 2); rush(b, -0.15, -0.62, 0.95);
      pads(b, -0.17, 0.62, 3, '#fff0d8');
    },
  };
})();

/** Industrie : la cale sèche. Trois voûtes de zinc côte à côte sur un ponton riveté, la grande roue à aubes au flanc. */
const dryDock = (plain: Craft): Craft => {
  const [w, d, cz, y0, top] = [1.0, 0.48, -0.2, 0.15, 0.5];
  const step = w / 3;
  const barrel = tunnel(0.56, step + 0.012, top + 0.02, top + 0.21, 0.86);
  return {
    seed: 4146,
    base: (b) => {
      basin(b, 4, shore(0.72, 3), 6);
      screws(b, [[-0.52, 0.09], [0.54, 0.09], [-0.52, -0.46], [0.54, -0.46], [-0.6, 0.42], [-0.22, 0.42], [0.55, 0.45], [0.13, 0.45]], 0.12);
      b.move(0.01, 0, cz + 0.02, () => pontoon(b, 1.06, 0.6, y0, { stud: 0.09 }));
      b.move(-0.41, 0, 0.275, () => pontoon(b, 0.4, 0.31, y0, { stud: 0.09, r: 0.03 }));
      b.move(0.34, 0, 0.29, () => pontoon(b, 0.44, 0.34, y0, { stud: 0.09, r: 0.03 }));
      bridge(b, [-0.045, 0.145, 0.12], [-0.045, 0.055, 0.67], 0.2, { tones: DECKS[4], beam: () => iron(b), rail: 0.11, step: 0.055 });
    },
    walls: (b) => b.move(0, 0, cz, () => {
      // Une plinthe rivetée, puis du verre entre des poteaux de fonte.
      b.use('#4b6a6b', { vary: 0.02, snow: 0.2 });
      loft(b, oblong(w, d, 0.012), [[0, y0], [0, 0.265]], false);
      b.use(GLASS, { glow: 1, vary: 0.03, snow: 0.1 });
      loft(b, oblong(w - 0.02, d - 0.02, 0.012), [[0, 0.265], [0, top]], false);
      walls(b, w, d, (len, side) => {
        metal(b, '#6d8583'); rivets(b, [-len / 2 + 0.03, 0.245, 0.002], [len / 2 - 0.03, 0.245, 0.002], Math.round(len / 0.07), [0, 0, 1]);
        const n = side % 2 ? 4 : 9;
        for (let k = 0; k < n; k++) if ((k * 2 + side) % 5 === 1) b.use(LAMP, { glow: 2, vary: 0.03, snow: 0 }).face(box((len / n) * 0.96, top - 0.275, ((k + 0.5) / n - 0.5) * len, 0.27).map(([x, y]): Vec3 => [x, y, -0.005]));
        iron(b);
        for (let k = 0; k <= n; k++) { const x = (k / n - 0.5) * (len - 0.02); bar(b, [x, y0, 0.002], [x, top, 0.002], k % 3 && side % 2 === 0 ? 0.012 : 0.028, 0.02); }
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        for (const y of [0.268, top]) b.move(0, y, 0, () => b.box(len + 0.02, 0.022, 0.03, { bevel: 0 }));
        // L'éventail de verre sous chaque voûte.
        if (side % 2 === 0) for (const k of [-1, 0, 1]) b.move(k * step, 0, 0.002, () => {
          const fan = seq(8).map((v): Vec3 => { const p = barrel(0.5, v); return [p[2] * 0.95, p[1], 0]; });
          b.use(k ? GLASS : LAMP, { glow: k ? 1 : 2, vary: 0.02, snow: 0.1 }).face(fan);
          iron(b);
          for (const v of [0.25, 0.5, 0.75]) { const p = barrel(0.5, v); b.tube([[0, top + 0.02, 0.004], [p[2] * 0.93, p[1], 0.004]], 0.006, 3); }
        });
      });
    }),
    roof: (b) => {
      for (const k of [-1, 0, 1]) b.move(k * step, 0, cz, () => b.turn(Math.PI / 2, () => seamed(b, barrel, 5, 6, { paint: (i, j) => (i === 0 || i === 4 ? striped(b)(j) : b.use(ZINC[(i * 2 + j) % 3], { vary: 0.03, snow: 0.9 })) })));
      b.move(-0.4, top + 0.1, cz - 0.14, () => funnel(b, 0.56, 0.036));
      // L'enseigne : la roue dentée dorée, le marteau en travers.
      b.move(0.0, top + 0.2, cz + 0.2, () => {
        iron(b);
        both((s) => b.tube([[s * 0.09, -0.08, 0], [s * 0.075, 0.17, 0]], 0.011, 5));
        b.move(0, 0.29, 0, () => {
          cog(b, 0.2, 12, 0.04, { rim: () => b.use(BRASS, { glow: 1, vary: 0.02, snow: 0.4 }), spokes: 0 });
          b.use(DRESSED, { vary: 0, snow: 0.3 }); puck(b, 0.126, 0.02, 16);
          b.roll(-0.62, () => b.move(0, -0.215, 0, () => {
            iron(b); b.box(0.034, 0.4, 0.062, { bevel: 0 });
            tinted(b, 0.4); b.move(0, 0.37, 0, () => b.box(0.21, 0.1, 0.085, { bevel: 0.012, middle: true }));
          }));
        });
      });
    },
    trade: (b) => {
      b.move(0, y0 - 0.055, 0, () => plain.trade(b));
      // La roue à aubes, sur le flanc : le marais fait tourner l'atelier.
      b.move(-0.615, 0.27, cz, () => b.turn(Math.PI / 2, () => {
        wheel(b, 0.27, 0.13, { rim: () => iron(b), spoke: () => b.use(COPPER, { vary: 0.03, snow: 0.3 }), slats: 12, slat: (k) => (k % 2 ? cream(b, 0) : team(b, 0)), n: 14 });
      }));
      b.use('#dff0ee', { glow: 1, vary: 0.03, snow: 0 });
      for (const [z, r] of [[-0.05, 0.05], [-0.36, 0.045], [-0.2, 0.06]]) b.move(-0.63, LEVEL + 0.004, z, () => b.lathe([[r, 0], [r * 0.5, 0.014], [0, 0.004]], 7, { smooth: false }));
    },
    decor: (b) => {
      rush(b, 0.67, 0.08, 0.9); rush(b, 0.6, -0.4, 1, 2); rush(b, -0.4, -0.6, 1, 2); rush(b, 0.08, -0.65, 0.9);
      pads(b, -0.3, 0.55, 3, '#f7d774'); gaslight(b, 0.09, 0.6, 0.3);
    },
  };
};

/** Atome : la coque retournée. L'atelier flotte sous un bateau à l'envers, l'hélice en l'air ; le bras monte les hydroglisseurs. */
const upturnedHull = (plain: Craft): Craft => {
  const [cz, y0] = [-0.255, 0.15];
  const [x0, x1] = [-0.54, 0.62];
  const half = (u: number): number => 0.315 * (1 - Math.max(0, (u - 0.5) / 0.5) ** 2.4 * 0.97) * (0.93 + 0.07 * Math.min(1, u * 4));
  const hull: Spot = (u, v) => {
    const nose = Math.max(0, (u - 0.58) / 0.42);
    const c = Math.cos(clamp(v, 0, 1) * Math.PI);
    const low = 0.6 - 0.035 * nose ** 2;
    return [lerp(x0, x1, u), low + (0.4 - 0.27 * nose ** 2.2) * Math.sin(clamp(v, 0, 1) * Math.PI) ** 0.62, cz + 0.02 + Math.sign(c) * Math.abs(c) ** 0.72 * half(u)];
  };
  return {
    seed: 4148,
    base: (b) => {
      basin(b, 5, shore(0.72, 1), 8);
      b.move(0, 0, cz + 0.02, () => floatbox(b, 1.06, 0.56, y0, PINK, { r: 0.18, deck: TERRAZZO }));
      b.move(0.2, 0, 0.335, () => floatbox(b, 0.76, 0.3, y0 - 0.01, LEMON, { r: 0.1, deck: TERRAZZO }));
      b.move(-0.42, 0, 0.26, () => { donut(b, 0.115, 0.05, 0.05, 14, 6, (i) => (i % 2 ? white(b) : tinted(b))); b.use(MINT, { vary: 0.01, snow: 0.6 }).lathe([[0.13, 0.06], [0.12, 0.13], [0, 0.133]], 14); });
      bridge(b, [-0.235, 0.145, 0.05], [-0.235, 0.06, 0.66], 0.16, { tones: DECKS[5], beam: () => white(b), step: 0.055 });
    },
    walls: (b) => b.move(0, 0, cz, () => {
      const [w, d, top] = [0.94, 0.43, 0.6];
      b.use(POOL, { vary: 0.005, snow: 0.3 });
      loft(b, oblong(w, d, 0.13, 4), [[0.02, y0], [0.02, y0 + 0.03], [0, y0 + 0.04], [0, top]], false);
      white(b); loft(b, oblong(w, d, 0.13, 4), [[0, y0 + 0.05], [0.012, y0 + 0.055], [0.012, y0 + 0.075], [0, y0 + 0.08]], false);
      walls(b, w, d, (len, side) => {
        if (side % 2) return void b.move(0, 0.42, 0, () => porthole(b, 0.055, { pane: LAMP, glow: 2 }));
        // Le ruban de verre, ses montants.
        const [x, l] = side ? [0, 0.6] : [0.175, 0.36];
        white(b); plate(b, box(l + 0.03, 0.16, x, 0.385), 0.01);
        for (let k = 0; k < 4; k++) b.use(k === 1 ? LAMP : GLASS, { glow: k === 1 ? 2 : 1, vary: 0.03, snow: 0 }).face(box(l / 4 - 0.01, 0.13, x + ((k + 0.5) / 4 - 0.5) * l, 0.4).map(([p, q]): Vec3 => [p, q, 0.012]));
        if (!side) b.move(-0.27, 0.46, 0, () => porthole(b, 0.036, {}));
      });
    }),
    roof: (b) => {
      const nv = 8;
      shell(b, hull, 14, nv, 0.024, (_, j) => (j === 3 || j === 4 ? tinted(b, 0.9) : j === 1 || j === 6 ? b.use(SEA, { vary: 0.01, snow: 0.9 }) : white(b)), () => b.use(TEAK, { vary: 0.04, snow: 0 }), () => b.use(MUSTARD, { vary: 0, snow: 0.6 }));
      // Le tableau arrière, la quille, l'hélice et le safran, en l'air.
      const back = seq(8).map((v) => hull(0, v));
      white(b); b.face([...back].map(([x, y, z]): Vec3 => [x + 0.012, y, z]).reverse());
      b.use(MUSTARD, { vary: 0, snow: 0.6 });
      const ridge = seq(9).map((u): Vec3 => { const p = hull(u, 0.5); return [p[0], p[1] + 0.012, p[2]]; });
      b.tube(ridge, 0.017, 5);
      b.move(0, 0, cz + 0.02, () => b.slab([[x0 + 0.02, 0.98], [x0 + 0.34, 0.99], [x0 + 0.14, 1.1], [x0 + 0.02, 1.12]], 0.026));
      metal(b, '#e3ad4f');
      b.move(x0 - 0.035, 1.045, cz + 0.02, () => b.turn(Math.PI / 2, () => { b.pitch(Math.PI / 2, () => b.lathe([[0.03, -0.05], [0.032, 0.02], [0, 0.05]], 8)); for (let k = 0; k < 3; k++) b.roll((k * TAU) / 3, () => b.move(0, 0.02, 0, () => b.turn(0.5, () => b.slab([[-0.018, 0], [0.018, 0], [0.045, 0.075], [0.02, 0.125], [-0.03, 0.11], [-0.04, 0.05]], 0.012)))); }));
      // Quatre béquilles tiennent la coque.
      white(b);
      for (const x of [-0.43, 0.4]) both((s) => b.tube([[x, y0, cz + 0.02 + s * 0.27], [x, 0.615, cz + 0.02 + s * 0.26]], 0.012, 5));
    },
    trade: (b) => b.move(0, 0.095, 0, () => plain.trade(b)),
    decor: (b) => {
      b.move(0.6, 0, 0.09, () => b.turn(-1.2, () => airboat(b, MINT, 0.62)));
      rush(b, -0.62, 0.1, 0.9, 2); rush(b, 0.56, -0.48, 1, 2); rush(b, -0.5, -0.5, 0.95); rush(b, 0.05, -0.66, 0.9);
      pads(b, -0.38, 0.54, 3, '#f7a8b8'); pads(b, 0.35, 0.6, 2);
    },
  };
};

/** Étoiles : une feuille de lotus dressée derrière le métier, son bord perlé ; l'eau file de sa pointe et tisse les outils. */
const leafLoom = (plain: Craft): Craft => {
  const c: Vec3 = [0, 0.56, -0.37];
  const [r, tilt] = [0.52, 0.22];
  const [cs, sn] = [Math.cos(tilt), Math.sin(tilt)];
  // Une grande feuille ronde presque debout, creusée vers la rue.
  const leaf: Spot = (u, v) => {
    const q = Math.max(0.001, v) * r * (1 + (v > 0.95 ? 0.03 * Math.sin(u * TAU * 7) : 0));
    const [x, y, k] = [Math.sin(u * TAU) * q * 1.06, Math.cos(u * TAU) * q, 0.2 * (q / r) ** 2.2];
    return [c[0] + x, c[1] + y * cs - k * sn, c[2] + y * sn + k * cs];
  };
  const stem = (s: number): Vec3[] => [[s * 0.47, 0.03, -0.02], [s * 0.56, 0.35, 0], [s * 0.54, 0.7, 0.03], [s * 0.45, 0.95, 0.055], [s * 0.34, 1.0, 0.06]];
  return {
    seed: 4150,
    base: (b) => {
      basin(b, 6, shore(0.72, 2), 8);
      b.move(0, 0, -0.06, () => lily(b, 0.57, 0.075, { n: 28, veins: 0, notch: 0.62 }));
      honey(b); b.move(0, 0, -0.08, () => b.lathe([[0.44, 0.074], [0.43, 0.084], [0, 0.086]], 26));
      tinted(b, 0.5); b.move(0, 0, -0.08, () => b.lathe([[0.47, 0.079], [0.452, 0.084], [0.44, 0.082]], 26));
      for (const [z, q] of [[0.56, 0.075], [0.665, 0.055]]) b.move(0, 0.06, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[q * 0.7, -0.05], [q, -0.01], [q, 0], [0, 0.002]], 14); });
    },
    walls: (b) => {
      // Le cœur : une petite graine ronde, la porte dedans.
      b.move(0, 0.07, -0.37, () => { ceramic(b); b.lathe([[0.17, 0], [0.19, 0.08], [0.175, 0.18], [0.12, 0.26], [0.03, 0.295], [0, 0.297]], 16); });
    },
    roof: (b) => {
      const n = 22;
      shell(b, (u, v) => leaf(u, 0.02 + v * 0.98), n, 5, 0.022, (i, j) => (j === 4 ? striped(b)(i) : b.use(CELADON[(i + j) % 2 ? 0 : 1], { vary: 0.02, snow: 0.6 })), () => b.use('#d5a9a6', { vary: 0.02, snow: 0.3 }), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
      for (let k = 0; k < 11; k++) b.tube([0.06, 0.4, 0.8].map((v) => over(leaf, (k + 0.5) / 11, v, 0.004)), [0.009, 0.006, 0.003], 3);
      // La tige passe derrière et se perd dans l'eau.
      b.use('#8fcaa0', { vary: 0.02, snow: 0.3 }).tube([[0, 0.02, -0.58], [0, 0.3, -0.54], [0, 0.56, -0.39]], [0.04, 0.032, 0.022], 7);
      // Deux tiges tiennent l'anneau, un bouton à chaque coude.
      both((s) => {
        b.use('#7fb98f', { vary: 0.02, snow: 0.3 }); pipe(b, stem(s), [0.034, 0.03, 0.025, 0.02, 0.014], 7);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(s * 0.405, 1.0, 0.06, () => b.ball(0.03, 0.03, 0.03, { detail: 1 }));
        b.move(s * 0.53, 0.77, 0.03, () => b.roll(-s * 0.5, () => corolla(b, 5, 0.2, (v) => [0.012 + 0.05 * Math.sin(v * 2.4), 0.17 * v], { nu: 2, nv: 3, tip: '#ee94aa', thick: 0.008 })));
      });
    },
    trade: (b) => b.move(0, 0.026, 0, () => plain.trade(b)),
    decor: (b) => {
      // L'eau perle au bord de la feuille et retombe dans le bassin.
      both((s) => { b.move(0, 0, -0.06, () => fall(b, s > 0 ? 0.25 : 0.75, 0.06, [0.555, 0.1], [0.62, LEVEL], 2)); lit(b, AQUA, 3); for (let k = 0; k < 3; k++) { const p = leaf(0.5 + s * (0.22 - k * 0.05), 0.97); b.move(p[0], p[1] - 0.03, p[2], () => b.ball(0.015, 0.022, 0.015, { detail: 0 })); } });
      bellflower(b, 0.62, 0.22, 0.36, [0.0, 0.07], 0.7); bellflower(b, -0.62, 0.2, 0.42, [0.0, 0.07], 0.75);
      for (const [x, z, a] of [[0.24, 0.6, 0.6], [-0.26, 0.6, 2.6]]) carp(b, x, z, a, 1, '#ffb27a');
      rush(b, 0.45, -0.5, 1, 2); rush(b, -0.48, -0.48, 0.9); pads(b, -0.45, 0.48, 2, BLUSHED); pads(b, 0.46, 0.46, 2);
    },
  };
};

// -------------------------------------------------------- la fonderie

/** Une barque de minerai, amarrée le long de z. */
function oreboat(b: Builder, x: number, z: number, yaw: number, n = 14): void {
  b.move(x, 0.02, z, () => b.turn(yaw, () => canoe(b, 0.46, 0.21, 0.095, { band: true, sheer: 0.45 })));
  heap(b, x, z, 0.085, n, 0.036, ORE, 0.07);
}

/** Bronze : le fourneau de terre sur son îlot de douves, corseté de roseau, sa collerette de chaume ; le bronze trempe au ras de l'eau. */
const peatFurnace: Craft = (() => {
  const [cx, cz, y0] = [-0.11, -0.14, 0.12];
  const body: Flat[] = [[0.31, y0 - 0.02], [0.295, 0.28], [0.285, 0.38], [0.245, 0.62], [0.195, 0.87], [0.172, 1.04]];
  const skirt = crown({ x: cx, z: cz, rx: 0.41, low: 0.56, high: 1.08, belly: 0.02 });
  const collar: Spot = (u, v) => skirt(u, v * 0.62);
  const shed: Hull = { half: 0.17, long: 0.19, low: 0.46, high: 0.72, sweep: 0.05, over: 0.05 };
  return {
    seed: 4152,
    base: (b) => {
      basin(b, 2, shore(0.69, 2), 6);
      vat(b, -0.1, 0.0, 0.385, 0.5, y0, { n: 30, fill: '#a07a50' });
      oaks(b, [[0.32, 0.32], [0.62, 0.22], [0.31, -0.42], [0.61, -0.38], [0.62, -0.05]], y0 - 0.02, 0.027);
      oaken(b);
      for (const x of [0.33, 0.6]) bar(b, [x, 0.085, -0.44], [x, 0.085, 0.33], 0.036, 0.034);
      boards(b, y0, -0.46, 0.35, (z) => [0.27, z > 0.2 ? 0.6 : 0.65], DECKS[2], 0.09);
      bridge(b, [-0.1, 0.112, 0.48], [-0.1, 0.05, 0.67], 0.2, { tones: DECKS[2], beam: () => oaken(b) });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      b.use('#c98f60', { vary: 0.01, snow: 0.3 }).lathe(body, 20, { rough: 0.012 });
      // Le corset : des gerbes debout, cerclées de bronze.
      for (let k = 0; k < 11; k++) if (k) b.turn((k * TAU) / 11, () => bundle(b, [[0, y0, 0.335], [0, 0.36, 0.312], [0, 0.6, 0.275]], [0.034, 0.03, 0.024], [1, 0, 0], 5, k % 2 ? DRY : '#cdb86c', false));
      metal(b, RING);
      for (const [y, r] of [[0.23, 0.352], [0.45, 0.328]]) b.tube(seq(18).map((f) => polar(lerp(0.075, 0.925, f), r, y)), 0.014, 5);
      // La cheminée noircie et la bande peinte du premier four.
      b.use('#8a5a42', { snow: 0.2 }).lathe([[0.174, 1.03], [0.16, 1.13], [0.15, 1.25]], 18, { rough: 0.02 });
      b.use('#40302b', { snow: 0 }).lathe([[0.152, 1.24], [0.168, 1.255], [0.168, 1.31], [0.146, 1.33], [0.104, 1.32], [0.096, 1.19]], 16, { rough: 0.02 });
      throat(b, 0.104, 1.235);
      b.use(BRONZED, { glow: 1, vary: 0.02, snow: 0.2 });
      for (const [y, r] of [[1.08, 0.17], [1.19, 0.157]]) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.018, 0.006], [r + 0.017, 0.024], [r - 0.006, 0.03]], 18));
    }),
    roof: (b) => {
      thatch(b, collar, { rows: 4, width: 0.15 });
      frieze(b, collar, 0.5, 0.86, 14, 0.07, 0.17);
      metal(b, RING);
      b.move(cx, skirt(0, 0.66)[1] + 0.03, cz, () => b.lathe([[0.2, -0.02], [0.215, 0], [0.2, 0.03], [0.18, 0.03]], 18));
      // Le petit berceau de roseau qui garde la tourbe au sec.
      b.move(0.46, 0, -0.24, () => {
        for (const x of [-1, 1]) for (const z of [-1, 1]) bundle(b, [[x * 0.165, y0, z * 0.17], [x * 0.17, 0.48, z * 0.17]], 0.022, [0, 0, 1], 5, DRY, false);
        both((s) => { thatch(b, flank(shed, s), { rows: 3, width: 0.13 }); frieze(b, flank(shed, s), 0.4, 0.7, 4, 0.06, 0.1); });
        keel(b, shed, 0.034, 0.06);
      });
    },
    trade: (b) => {
      b.move(cx, y0 + 0.0, cz + 0.315, () => { maw(b, 0.25, 0.27, 0.03); voussoirs(b, 0.25, 0.27, 7, 0.062, 0.09, (k) => b.use(k % 2 ? '#c6beb0' : '#a39a8c', { vary: 0.07, snow: 0.3 })); });
      runnel(b, [[cx, y0 + 0.02, 0.24], [cx, y0 + 0.014, 0.3]], 0.03, '#7d5540');
      b.move(0, y0 - 0.01, 0, () => { for (const [x, z, a, c] of [[cx - 0.17, 0.33, -0.25, SPARK], [cx, 0.39, 0, SPARK], [cx + 0.17, 0.33, 0.25, FLAME]] as const) axeMould(b, x, z, a, c); });
      // Deux grands soufflets de peau, sur leur plancher.
      for (const [k, x, z] of [[0, 0.4, 0.2], [1, 0.53, 0.03]] as const) b.move(0, y0 - 0.02, 0, () => {
        const pump = k ? 1.1 : 0.72;
        b.use(PATINA, { vary: 0.02, snow: 0.3 }).move(x, 0, z, () => b.lathe([[0.1, 0], [0.112, 0.05], [0.106, 0.08]], 14));
        b.use(k ? '#ddb98a' : '#cf9f6c', { vary: 0.02, snow: 0.2 }).move(x, 0.075, z, () => b.lathe([[0.1, 0], [0.124, 0.05 * pump], [0.108, 0.12 * pump], [0.05, 0.165 * pump], [0, 0.18 * pump]], 13));
        tinted(b, 0.2); b.move(x, 0.075, z, () => b.lathe([[0.122, 0.058 * pump], [0.1265, 0.062 * pump], [0.118, 0.095 * pump], [0.113, 0.098 * pump]], 13));
        pole(b, [x, 0.07 + 0.17 * pump, z], [x + 0.03, 0.42 + k * 0.08, z - 0.03], 0.013, '#e2bd8a', { around: 5 });
        b.use('#b5653c').tube([[x - 0.08, 0.06, z - 0.03], [cx + 0.3, 0.09, cz + 0.17 - k * 0.09]], [0.032, 0.022], 7);
      });
      // La tourbe en briques, sous le berceau.
      for (let k = 0; k < 14; k++) b.use(k % 3 ? '#4a372a' : '#5b4533', { vary: 0.1, snow: 0.2 }).move(0.36 + (k % 5) * 0.052 + (Math.floor(k / 5) % 2) * 0.02, y0 + Math.floor(k / 5) * 0.045, -0.24, () => b.box(0.046, 0.043, 0.16, { bevel: 0 }));
      b.move(0.33, 0, -0.02, () => b.move(0, y0 - 0.02, 0, () => oxhides(b, 0, 0, 3)));
      oreboat(b, -0.565, 0.12, 1.42);
    },
    decor: (b) => {
      // La vapeur d'eau là où l'on trempe : trois ronds clairs, une lame encore rouge.
      b.use('#eef4e6', { glow: 1, vary: 0.02, snow: 0 });
      for (const [x, z, r] of [[0.2, 0.52, 0.05], [0.27, 0.49, 0.035]]) b.move(x, LEVEL + 0.004, z, () => b.lathe([[r, 0], [r * 0.5, 0.014], [0, 0.006]], 7, { smooth: false }));
      jar(b, 0.17, 0.32, 0.7, CLAY, y0);
      rush(b, 0.42, 0.51, 0.85, 2); rush(b, -0.38, 0.52, 0.9); rush(b, -0.55, -0.3, 1.05, 2); rush(b, 0.1, -0.6, 1); rush(b, -0.32, -0.55, 0.9);
      pads(b, 0.3, 0.55, 2, '#f1a9bd'); pads(b, -0.5, 0.42, 2);
    },
  };
})();

/** Moyen Âge : la forge du moulin d'eau. Une hotte à colombages haute comme une tour perce le chaume, la roue lève le marteau-pilon. */
const millForge: Craft = (() => {
  const [cx, y0] = [0.08, 0.12];
  const roof = bonnet({ x: cx, z: -0.24, w: 0.98, d: 0.6, round: 0.17, low: 0.45, high: 0.9, ridge: 0.3, belly: 0.03 });
  const [w0, d0, w1, d1] = [0.27, 0.19, 0.125, 0.125];
  const [low, high, top] = [0.42, 0.98, 1.46];
  // Les quatre pans de la hotte : `s` compte les côtés, face à la rue d'abord.
  const side = (s: number): Spot => {
    const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
    const at = (k: number, v: number): Vec3 => { const [p, q] = c[k % 4]; return [p * lerp(w0, w1, v), lerp(low, high, v), lerp(0, -0.08, v) + q * lerp(d0, d1, v)]; };
    return (u, v) => along(at(s, v), at(s + 1, v), u);
  };
  return {
    seed: 4154,
    base: (b) => {
      basin(b, 3, shore(0.7, 1), 7);
      // Le foyer porte sur un massif de pierre ; tout le reste, sur des pieux.
      b.use(ASHLAR[0], { vary: 0.05, snow: 0.4 }).move(cx, 0, -0.02, () => loft(b, oblong(0.66, 0.5, 0.06), [[0.03, -0.3], [0, 0.03], [0, y0 - 0.03]]));
      b.move(cx, 0, -0.02, () => walls(b, 0.66, 0.5, (len) => blocks(b, sheer(len - 0.08, 0.0, y0 - 0.03), 1, 0.12, (_, k) => b.use(ASHLAR[k % 3], { vary: 0.07, snow: 0.4 }), { depth: 0.014 })));
      trestles(b, [[-0.34, -0.42], [0.5, -0.42], [-0.22, 0.47], [0.12, 0.5], [0.52, 0.34], [0.53, -0.05]], y0 - 0.03, [[2, 3], [0, 1]], 0.052);
      oak(b);
      bar(b, [-0.26, 0.085, 0.46], [0.5, 0.085, 0.46], 0.042, 0.038); bar(b, [-0.38, 0.085, -0.43], [0.55, 0.085, -0.43], 0.042, 0.038);
      boards(b, y0, -0.47, 0.14, () => [-0.32, 0.56], DECKS[3], 0.1);
      boards(b, y0, 0.14, 0.5, (z) => [-0.27, z > 0.4 ? 0.44 : 0.54], DECKS[3], 0.09);
      bridge(b, [0.32, 0.112, 0.48], [0.36, 0.05, 0.66], 0.17, { tones: DECKS[3], beam: () => oak(b), rail: 0.1 });
    },
    walls: (b) => {
      b.move(cx, 0, -0.24, () => {
        // La halle : colombages et torchis, fenêtres rouges du feu.
        b.use(LIMED, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(0.8, 0.38), [[0, y0], [0, 0.56]], false);
        walls(b, 0.8, 0.38, (len, s) => { framed(b, len, y0, 0.52, s % 2 ? 3 : 6, { t: 0.034, brace: s % 2 ? 'cross' : 'ends' }); if (s === 2) for (const x of [-0.2, 0.2]) b.move(x, 0.24, 0.006, () => sash(b, 0.1, 0.15, { frame: OAK, lit: true, bars: [1, 1] })); if (s % 2) b.move(0, 0.25, 0.006, () => sash(b, 0.1, 0.13, { frame: OAK, lit: true, bars: [1, 1] })); });
      });
      b.move(cx, 0, 0, () => {
        // Le foyer de pierre, puis la hotte : des pans de bois, du torchis, une souche de brique.
        b.use('#a2967f', { vary: 0.02, snow: 0.3 }); loft(b, oblong(0.52, 0.36, 0.015), [[0.012, y0], [0.012, y0 + 0.04], [0, y0 + 0.05], [0, 0.44]], false);
        walls(b, 0.52, 0.36, (len, s) => blocks(b, sheer(len - 0.02, y0 + 0.04, 0.42), 3, 0.12, (_, k) => b.use(ASHLAR[(k + s) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.012, share: s ? 0.7 : 1 }), [0, 1, 3]);
        for (let s = 0; s < 4; s++) {
          const f = side(s);
          b.use(LIMED, { vary: 0.02, snow: 0.3 }).face([f(0, 0), f(1, 0), f(1, 1), f(0, 1)]);
          oak(b);
          const beam = (p: Flat, q: Flat, t = 0.026): void => bar(b, over(f, p[0], p[1], 0.004), over(f, q[0], q[1], 0.004), t, 0.02, normal(f, 0.5, 0.5));
          beam([0.03, 0], [0.03, 1], 0.036); beam([0.97, 0], [0.97, 1], 0.036);
          for (const v of [0.03, 0.36, 0.68, 0.97]) beam([0, v], [1, v]);
          if (s !== 2) { beam([0.06, 0.06], [0.48, 0.34], 0.022); beam([0.94, 0.06], [0.52, 0.34], 0.022); beam([0.5, 0.36], [0.5, 0.68], 0.022); beam([0.08, 0.7], [0.9, 0.95], 0.022); }
        }
        b.move(0, 0, -0.08, () => {
          b.use('#b5603f', { vary: 0.02, snow: 0.3 }); loft(b, oblong(0.22, 0.22, 0.015), [[0, high - 0.02], [-0.01, top]], false);
          walls(b, 0.215, 0.215, (len) => bricks(b, len, high + 0.02, top - high - 0.09, ['#c4704a', '#a85538', '#d08359'], 0.6, 0.06, 0.036));
          b.use(ASHLAR[2], { vary: 0.03, snow: 0.7 });
          loft(b, oblong(0.22, 0.22, 0.015), [[-0.012, top - 0.03], [0.024, top - 0.012], [0.024, top + 0.03], [-0.012, top + 0.035], [-0.036, top + 0.035], [-0.042, top - 0.06]], false);
          for (const [i, r] of [[-0.05, 0.05], [0.05, 0.05]]) { b.use('#c4704a', { vary: 0.04, snow: 0.3 }).move(i, top + 0.01, 0, () => b.lathe([[r * 0.9, 0], [r * 0.8, 0.08], [r, 0.11], [r * 0.8, 0.115], [r * 0.7, 0.05]], 10)); b.move(i, 0, 0, () => throat(b, r * 0.74, top + 0.07)); }
        });
      });
    },
    roof: (b) => {
      combed(b, roof, { n: 32, rows: 4, thick: 0.075 });
      crest(b, roof, 20, { v0: 0.5, v1: 0.82, thick: 0.075, point: 0.13 });
    },
    trade: (b) => {
      const front = 0.18;
      b.move(cx, y0 + 0.01, front, () => { maw(b, 0.29, 0.25, 0.016); voussoirs(b, 0.29, 0.25, 9, 0.05, 0.05, (k) => b.use(ASHLAR[k % 2 ? 2 : 1], { vary: 0.05, snow: 0.3 })); });
      oak(b); b.move(cx, 0.425, front - 0.02, () => b.box(0.6, 0.05, 0.13, { bevel: 0.006 }));
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02, snow: 0.2 }).move(cx + (k - 4) * 0.062, 0.455, front + 0.047, () => plate(b, [[-0.03, 0], [-0.03, -0.05], [0, -0.086], [0.03, -0.05], [0.03, 0]], 0.008));
      // La roue, les aubes dans le courant.
      const [wx, wy, wz, hz] = [-0.48, 0.27, 0.0, 0.33];
      b.move(wx, wy, wz, () => wheel(b, 0.26, 0.13, { rim: () => b.use('#8f6440', { vary: 0.03, snow: 0.5 }), spoke: () => oak(b), slats: 12, slat: (k) => (k % 3 ? b.use('#c79a66', { vary: 0.08, snow: 0.4 }) : tinted(b)) }));
      oak(b);
      for (const q of [-1, 1]) for (const s of [-1, 1]) bar(b, [wx + s * 0.13, -0.1, wz + q * 0.1], [wx + s * 0.012, wy + 0.01, wz + q * 0.1], 0.026, 0.02, [1, 0, 0]);
      b.use('#dff0e2', { glow: 1, vary: 0.03, snow: 0 });
      for (const [z, x] of [[0.05, -0.38], [-0.04, -0.58], [0.1, -0.52]]) b.move(x, LEVEL + 0.004, z, () => b.lathe([[0.05, 0], [0.025, 0.014], [0, 0.004]], 7, { smooth: false }));
      // Le marteau-pilon : l'arbre à cames soulève la poutre, la tête retombe sur l'enclume.
      oak(b); b.tube([[wx, wy, wz], [wx, wy, hz + 0.07]], 0.028, 8);
      b.use('#5b5450', { vary: 0.03, snow: 0.2 }).move(wx, wy, hz, () => { for (let k = 0; k < 4; k++) b.roll((k * TAU) / 4 + 0.25, () => b.move(0, 0.025, 0, () => b.box(0.026, 0.04, 0.044, { bevel: 0 }))); });
      const [tail, head]: Vec3[] = [[-0.62, 0.31, hz], [-0.17, 0.4, hz]];
      b.use('#a87a4c', { vary: 0.03, snow: 0.4 }); bar(b, tail, head, 0.05, 0.052);
      for (const f of [0.3, 0.62]) { tinted(b); bar(b, along(tail, head, f), along(tail, head, f + 0.11), 0.058, 0.06); }
      oak(b); for (const s of [-1, 1]) b.move(-0.605, -0.1, hz + s * 0.045, () => b.box(0.045, 0.47, 0.026, { bevel: 0 }));
      b.move(head[0], head[1] - 0.03, hz, () => b.roll(0.19, () => {
        b.use('#7d878c', { vary: 0.02, snow: 0.3 }).box(0.095, 0.17, 0.095, { bevel: 0.012, middle: true });
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 });
        for (const y of [-0.05, 0.05]) b.move(0, y, 0, () => b.box(0.104, 0.02, 0.104, { bevel: 0, middle: true }));
      }));
      b.use('#8f6440', { vary: 0.04, snow: 0.3 }).move(-0.155, y0, hz, () => b.lathe([[0.075, 0], [0.068, 0.04], [0, 0.042]], 10));
      b.use('#5b5450', { vary: 0.02, snow: 0.2 }).move(-0.155, y0 + 0.02, hz, () => { b.box(0.075, 0.055, 0.075, { bevel: 0.006 }); b.move(0, 0.045, 0, () => b.box(0.14, 0.03, 0.085, { bevel: 0.006 })); });
      hot(b, SPARK); b.move(-0.14, y0 + 0.096, hz, () => b.box(0.14, 0.02, 0.026, { bevel: 0 }));
      runnel(b, [[cx, y0 + 0.014, front + 0.03], [cx, y0 + 0.012, 0.4]], 0.03, '#7d6650');
      hot(b, SPARK); b.move(cx, y0 + 0.02, 0.41, () => b.box(0.11, 0.008, 0.06, { bevel: 0 }));
      ingots(b, 0.42, y0, 0.34, 0.25, [3, 2, 1], (r) => (r === 2 ? hot(b, MOLTEN) : b.use('#d9a06a', { vary: 0.05, snow: 0.2, glow: 1 })));
      oreboat(b, 0.655, 0.0, 1.5, 12);
    },
    decor: (b) => {
      heap(b, 0.44, 0.06, 0.08, 9, 0.034, COAL, y0);
      duck(b, 0.05, 0.6, 2.6, true, 0.9);
      rush(b, 0.6, 0.32, 0.9, 2); rush(b, -0.42, 0.5, 0.8); rush(b, -0.55, -0.32, 1.1, 2); rush(b, 0.6, -0.34, 0.95); rush(b, -0.05, -0.64, 1);
      pads(b, -0.2, 0.6, 3, '#fff0d8');
    },
  };
})();

/** Industrie : le haut fourneau sur sa pile de pont, coque rivetée ; le plan incliné monte tout droit d'une barge de minerai. */
const caissonFurnace = (plain: Craft): Craft => {
  const [cx, cz, up] = [-0.04, -0.13, 0.06];
  const [sw, sd, sh] = [0.5, 0.44, 0.39];
  const deck = 1.22 + up;
  return {
    seed: 4156,
    base: (b) => {
      basin(b, 4, shore(0.7, 1), 6);
      // La pile : un tambour de fonte rivetée, planté dans la vase.
      b.move(cx, 0, cz, () => {
        b.use(RUST, { vary: 0.04, snow: 0.1 }).lathe([[0.4, -0.3], [0.385, 0.055]], 20);
        b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[0.385, 0.055], [0.38, 0.1]], 20);
        b.use(DRESSED, { vary: 0.02, snow: 0.7 }).lathe([[0.38, 0.095], [0.4, 0.1], [0.4, 0.125], [0.38, 0.13], [0, 0.131]], 20);
      });
      screws(b, [[-0.16, 0.5], [0.58, 0.44], [0.56, 0.05], [0.2, 0.53]], 0.09);
      b.move(0.205, 0, 0.275, () => pontoon(b, 0.79, 0.46, 0.098, { stud: 0.09, r: 0.04 }));
      bridge(b, [0.05, 0.09, 0.5], [0.05, 0.05, 0.665], 0.18, { tones: DECKS[4], beam: () => iron(b) });
      // La barge, l'avant vers la rive.
      b.move(-0.52, 0, 0.22, () => b.turn(1.35, () => { const plan = oblong(0.42, 0.24, 0.05, 2); b.use(RUST, { vary: 0.02, snow: 0.1 }); loft(b, plan, [[-0.05, -0.05], [-0.012, 0.045]], false); b.use(PLATE, { vary: 0.03, snow: 0.2 }); loft(b, plan, [[-0.012, 0.045], [0, 0.088]], false); b.use(DRESSED, { vary: 0.02, snow: 0.6 }); loft(b, plan, [[0, 0.086], [0.014, 0.09], [0.014, 0.106], [-0.018, 0.108], [-0.02, 0.06]], false); b.use('#5f5a52', { vary: 0.03, snow: 0.4 }); loft(b, plan, [[-0.02, 0.062], [-0.03, 0.064]]); }));
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // Le socle de tôle, ses coutures de rivets.
        b.use('#4b6a6b', { vary: 0.02, snow: 0.2 }); loft(b, oblong(sw, sd, 0.03), [[0.02, 0.12], [0.02, 0.15], [0, 0.16], [0, sh]], false);
        walls(b, sw, sd, (len, side) => {
          metal(b, '#8ba3a0');
          for (const y of [0.19, sh - 0.025]) rivets(b, [-len / 2 + 0.03, y, 0.002], [len / 2 - 0.03, y, 0.002], 7, [0, 0, 1], 0.01);
          for (const s of [-1, 1]) rivets(b, [s * (len / 2 - 0.03), 0.22, 0.002], [s * (len / 2 - 0.03), sh - 0.05, 0.002], 4, [0, 0, 1], 0.01);
          if (side) b.move(0, 0.27, 0.0, () => porthole(b, 0.045, { ring: () => metal(b, BRASS), pane: LAMP, glow: 2 }));
        });
        b.use(DRESSED, { vary: 0.02, snow: 0.6 }); loft(b, oblong(sw, sd, 0.03), [[0, sh - 0.01], [0.026, sh + 0.004], [0.026, sh + 0.026], [-0.02, sh + 0.034]]);
        // La cuve de tôle : trois viroles, leurs cercles, leurs rivets.
        const belly: Flat[] = [[0.2, sh + 0.02], [0.23, 0.5], [0.23, 0.58], [0.207, 0.7], [0.15, 1.14], [0.145, deck]];
        const wide = (y: number): number => { const k = Math.max(1, belly.findIndex((p) => p[1] >= y)); return lerp(belly[k - 1][0], belly[k][0], (y - belly[k - 1][1]) / (belly[k][1] - belly[k - 1][1])); };
        b.use('#55706f', { vary: 0.02, snow: 0.2 }).lathe(belly, 18);
        for (const y of [0.6, 1.02, 1.14]) { const r = wide(y); iron(b); b.move(0, y, 0, () => b.lathe([[r - 0.004, 0], [r + 0.012, 0.003], [r + 0.011, 0.026], [r - 0.006, 0.029]], 18)); }
        tinted(b); b.lathe([[wide(0.72) - 0.002, 0.72], [wide(0.72) + 0.01, 0.723], [wide(1.0) + 0.01, 0.997], [wide(1.0) - 0.002, 1.0]], 18);
        points(b, 9, 0.8, wide(0.8) + 0.004, 1.6, 0.127, () => b.use(CREAM, { vary: 0, snow: 0.3 }), 0.35);
        for (let k = 0; k < 12; k++) { metal(b, '#8ba3a0'); b.turn(((k + 0.5) * TAU) / 12, () => rivets(b, [0, 0.63, wide(0.63)], [0, 0.7, wide(0.7) + 0.002], 2, [0, 0, 1], 0.011)); }
        b.use(COPPER, { vary: 0.02, snow: 0.5 }).tube(seq(18).map((u) => polar(u, 0.275, 0.56)), 0.024, 6);
        for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.tube([[0, 0.55, 0.277], [0, 0.47, 0.262], [0, 0.45, 0.205]], [0.014, 0.013, 0.012], 5));
      });
      // Le château d'eau qui refroidit la cuve : sa cuve de zinc sur pieux de fonte, sa cascade.
      b.move(0.44, 0, -0.33, () => {
        screws(b, [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]], 0.56, 0.018);
        cross2(b, [-0.08, 0.08], [0.08, 0.08], 0.14, 0.48, 0.012); cross2(b, [0.08, 0.08], [0.08, -0.08], 0.14, 0.48, 0.012);
        b.use(ZINC[0], { vary: 0.03, snow: 0.4 }).lathe([[0.1, 0.55], [0.145, 0.58], [0.15, 0.84]], 14);
        iron(b); for (const y of [0.6, 0.72, 0.82]) b.move(0, y, 0, () => b.lathe([[0.146, 0], [0.158, 0.003], [0.158, 0.016], [0.146, 0.019]], 14));
        for (let i = 0; i < 12; i++) { striped(b)(i); b.face([polar(i / 12, 0.175, 0.84), polar((i + 1) / 12, 0.175, 0.84), [0, 0.99, 0]]); }
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.98, 0, () => b.lathe([[0.02, 0], [0.026, 0.02], [0, 0.06]], 7));
        b.use('#a9dbe0', { glow: 1, vary: 0.03, snow: 0 }).tube([[0.02, 0.6, 0.13], [0.03, 0.57, 0.19], [0.035, 0.3, 0.215], [0.035, LEVEL, 0.22]], [0.018, 0.022, 0.024, 0.034], 6);
        b.use('#e6f3f1', { glow: 1, vary: 0, snow: 0 }).move(0.035, LEVEL + 0.004, 0.22, () => b.lathe([[0.065, 0], [0.035, 0.016], [0, 0.004]], 8));
      });
      b.use(COPPER, { vary: 0.02, snow: 0.5 }); pipe(b, [[0.36, 0.72, -0.24], [0.28, 0.72, -0.19], [0.235, 0.68, -0.17], [0.225, 0.56, -0.16]], 0.022, 7);
      // La roue à aubes derrière : c'est elle qui souffle dans le four.
      b.move(-0.44, 0.24, -0.33, () => b.turn(0.75, () => wheel(b, 0.24, 0.12, { rim: () => iron(b), spoke: () => b.use(COPPER, { vary: 0.03, snow: 0.3 }), slats: 10, slat: () => b.use(DRESSED, { vary: 0.03, snow: 0.4 }), n: 12, spokes: 4 })));
    },
    roof: (b) => b.move(cx, 0, cz, () => {
      // Le gueulard, sa galerie, sa braise à l'air libre.
      b.use(IRON, { vary: 0.02, snow: 0.4 }).lathe([[0.14, deck - 0.07], [0.225, deck - 0.012], [0.235, deck], [0.225, deck + 0.012], [0, deck + 0.013]], 18);
      for (let k = 0; k < 16; k++) { striped(b)(k); b.face([polar(k / 16, 0.218, deck + 0.0145), polar((k + 1) / 16, 0.218, deck + 0.0145), polar((k + 1) / 16, 0.12, deck + 0.0155), polar(k / 16, 0.12, deck + 0.0155)]); }
      iron(b);
      b.tube(seq(16).map((u) => polar(u, 0.215, deck + 0.105)), 0.008, 4);
      for (let k = 0; k < 8; k++) b.tube([polar(k / 8, 0.215, deck), polar(k / 8, 0.215, deck + 0.105)], 0.006, 4);
      b.use('#55706f', { vary: 0.02, snow: 0.3 }).lathe([[0.125, deck + 0.01], [0.115, deck + 0.05], [0.115, deck + 0.14]], 16);
      b.use(DRESSED, { vary: 0.02, snow: 0.4 }).lathe([[0.113, deck + 0.13], [0.15, deck + 0.18], [0.145, deck + 0.195], [0.106, deck + 0.16], [0.1, deck + 0.1]], 16);
      throat(b, 0.104, deck + 0.135);
    }),
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      gaslight(b, -0.17, 0.47, 0.32);
      rush(b, 0.64, -0.12, 0.9); rush(b, -0.62, -0.14, 0.95, 2); rush(b, 0.1, -0.63, 1, 2); rush(b, -0.33, 0.55, 0.8);
      pads(b, 0.27, 0.6, 3, '#f7d774');
    },
  };
};

/** Atome : la cheminée de bouées empilées, le four à électrodes sur son flotteur, un petit sous-marin pour salle des commandes. */
const buoyForge = (plain: Craft): Craft => {
  const [tx, tz, up] = [-0.24, -0.23, 0.07];
  const rings = [[0.235, 0.09], [0.205, 0.084], [0.178, 0.079], [0.158, 0.075], [0.146, 0.073], [0.144, 0.073], [0.156, 0.075], [0.18, 0.078]] as const;
  return {
    seed: 4158,
    base: (b) => {
      basin(b, 5, shore(0.7, 2), 8);
      b.move(tx, 0, tz, () => { donut(b, 0.27, 0.075, 0.06, 18, 7, () => b.use(MINT, { vary: 0, snow: 0.5 })); white(b); b.lathe([[0.29, 0.125], [0.27, 0.14], [0, 0.141]], 18); });
      b.move(0.19, 0, 0.21, () => floatbox(b, 0.84, 0.56, 0.1, PINK, { r: 0.14, deck: TERRAZZO }));
      b.move(-0.44, 0, 0.27, () => { donut(b, 0.13, 0.045, 0.05, 14, 6, (i) => (i % 2 ? white(b) : b.use(LEMON, { vary: 0, snow: 0.5 }))); b.use(TERRAZZO, { vary: 0.01, snow: 0.6 }).lathe([[0.14, 0.07], [0.13, 0.098], [0, 0.1]], 14); });
      bridge(b, [-0.13, 0.092, 0.42], [-0.17, 0.055, 0.66], 0.16, { tones: DECKS[5], beam: () => white(b), step: 0.055 });
    },
    walls: (b) => b.move(tx, 0, tz, () => {
      // Huit bouées l'une sur l'autre, serrées à la taille : la tour de refroidissement du marais.
      rings.forEach(([r, t], k) => donut(b, r, t, 0.21 + k * 0.151, 16, 7, (i) => ((k % 2) ? (i % 4 === 0 ? tinted(b) : white(b)) : (i % 4 === 2 ? white(b) : tinted(b)))));
      b.use('#eef7f2', { vary: 0, snow: 0, glow: 1 }).move(0, 1.27, 0, () => b.lathe([[0.15, 0], [0.09, 0.03], [0, 0.04]], 14));
      // L'éclair : ici, on fond à l'électricité.
      b.turn(0.5, () => b.move(0, 0.78, 0.232, () => b.pitch(-0.05, () => {
        white(b); puck(b, 0.105, 0.03, 18);
        b.use(MINT, { vary: 0, snow: 0.2 }); puck(b, 0.092, 0.036, 18);
        b.use('#ffd24a', { glow: 2, vary: 0, snow: 0 });
        for (const s of [1, -1]) b.roll(s > 0 ? 0 : Math.PI, () => b.face([[-0.034, -0.012, 0.0195], [0.012, -0.012, 0.0195], [0.036, 0.072, 0.0195], [-0.004, 0.072, 0.0195]]));
      })));
    }),
    roof: (b) => b.move(0.36, 0.23, -0.3, () => b.turn(-0.16, () => {
      // Le sous-marin de poche : ses hublots allumés, son kiosque, son périscope.
      const line: ReadonlyArray<readonly [number, number]> = [[-0.5, 0.05], [-0.47, 0.42], [-0.38, 0.78], [-0.24, 0.97], [0.2, 1], [0.36, 0.86], [0.46, 0.55], [0.5, 0.05]];
      b.roll(-Math.PI / 2, () => {
        for (let k = 1; k < line.length; k++) { const [p, q] = [line[k - 1], line[k]]; if (k === 4) tinted(b, 0.7); else b.use(MUSTARD, { vary: 0.01, snow: 0.6 }); b.lathe([[p[1] * 0.17, p[0] * 0.54], [q[1] * 0.17, q[0] * 0.54]], 14); }
        white(b); for (const x of [-0.13, 0.108]) b.lathe([[0.168, x - 0.014], [0.18, x - 0.012], [0.18, x + 0.012], [0.168, x + 0.014]], 14);
      });
      for (const x of [-0.07, 0.05]) b.move(x, 0.03, 0.168, () => porthole(b, 0.036, { pane: LAMP, glow: 2 }));
      b.use(MUSTARD, { vary: 0.01, snow: 0.6 }).move(0.0, 0.14, 0, () => loft(b, oblong(0.17, 0.12, 0.05, 2), [[0.01, 0], [0, 0.03], [-0.004, 0.13]], false));
      white(b); b.move(0.0, 0.26, 0, () => loft(b, oblong(0.17, 0.12, 0.05, 2), [[-0.004, 0], [0.012, 0.008], [0.012, 0.024], [-0.01, 0.03]]));
      metal(b, CHROME); pipe(b, [[0.03, 0.28, 0], [0.03, 0.44, 0], [0.035, 0.475, 0.01], [0.04, 0.485, 0.05]], 0.014, 6);
      b.use(MUSTARD, { vary: 0.01, snow: 0.6 });
      for (const a of [0, 1, 2, 3]) b.move(-0.235, 0, 0, () => b.pitch((a * Math.PI) / 2 + 0.785, () => b.slab([[-0.045, 0.03], [0.045, 0.05], [0.0, 0.15], [-0.05, 0.15]], 0.014)));
      metal(b, '#e3ad4f'); b.move(-0.29, 0, 0, () => b.turn(Math.PI / 2, () => { for (let k = 0; k < 3; k++) b.roll((k * TAU) / 3, () => b.slab([[-0.014, 0], [0.014, 0], [0.034, 0.07], [0, 0.1], [-0.03, 0.07]], 0.012)); }));
      b.move(-0.05, 0.28, 0, () => { white(b); b.tube([[0, 0, 0], [0, 0.4, 0]], 0.008, 5); b.move(0, 0.45, 0, () => starburst(b, 0.09, 12)); });
    })),
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      // L'eau tiède ressort du four par une goulotte pastel.
      b.use(POOL, { vary: 0, snow: 0.4 }); bar(b, [-0.02, 0.14, -0.02], [-0.17, 0.1, 0.08], 0.05, 0.02);
      b.use('#c9f5ee', { glow: 1, vary: 0.02, snow: 0 }); bar(b, [-0.02, 0.152, -0.02], [-0.17, 0.112, 0.08], 0.034, 0.008); b.tube([[-0.17, 0.115, 0.08], [-0.2, 0.09, 0.1], [-0.205, LEVEL, 0.105]], [0.014, 0.018, 0.026], 5);
      rush(b, 0.64, -0.12, 0.9); rush(b, 0.1, -0.62, 1, 2); rush(b, -0.6, -0.25, 1, 2); rush(b, -0.35, 0.54, 0.8);
      pads(b, 0.1, 0.59, 3, '#f7a8b8');
    },
  };
};

/** Étoiles : la bouteille de porcelaine devenue lotus ; un petit soleil au creux de la fleur, l'or coule, l'eau fume autour. */
const sunLotus = (plain: Craft): Craft => {
  const [cx, cz, up] = [-0.05, -0.13, 0.035];
  const line: Flat[] = [[0.315, 0.05], [0.318, 0.14], [0.295, 0.28], [0.235, 0.46], [0.175, 0.62], [0.145, 0.76], [0.148, 0.88]];
  const radius = (y: number): number => { const k = Math.max(1, line.findIndex((p) => p[1] >= y)); const [p, q] = [line[k - 1], line[k] ?? line[line.length - 1]]; return lerp(p[0], q[0], clamp((y - p[1]) / (q[1] - p[1]), 0, 1)); };
  const pad = (b: Builder, x: number, z: number, r: number, notch: number, tone: string): void => void b.move(x, 0, z, () => lily(b, r, 0.052, { n: 18, veins: 5, rim: 0.03, notch, tone }));
  return {
    seed: 4160,
    base: (b) => {
      basin(b, 6, shore(0.7, 1), 8);
      b.move(cx, 0, cz, () => lily(b, 0.47, 0.066, { n: 26, veins: 0, notch: 0.58 }));
      pad(b, cx, 0.42, 0.245, 0.0, CELADON[1]); pad(b, -0.47, 0.23, 0.18, 0.7, CELADON[2]); pad(b, 0.44, 0.27, 0.2, 0.25, CELADON[1]);
      tinted(b, 0.5); b.move(cx, 0, cz, () => b.lathe([[0.366, 0.0705], [0.3, 0.0725]], 24));
    },
    walls: (b) => b.move(cx, up, cz, () => {
      b.use(CERAMIC, { vary: 0, snow: 0.6 }).lathe(line, 26);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
      for (const y of [0.075, 0.78]) b.move(0, y, 0, () => b.lathe([[radius(y) - 0.002, 0], [radius(y) + 0.009, 0.004], [radius(y) + 0.009, 0.014], [radius(y) - 0.002, 0.018]], 24));
      // La fleur : deux rangs de pétales en coupe autour du soleil.
      corolla(b, 7, 0.19, bend([[0.135, 0.83], [0.24, 0.9], [0.345, 1.02], [0.39, 1.17], [0.4, 1.27]]), { spin: 0.5 / 7, nu: 4, nv: 5, tip: '#ee94aa', under: '#ffe1d2', thick: 0.014, dipped: 4 });
      corolla(b, 5, 0.17, bend([[0.12, 0.85], [0.19, 0.93], [0.25, 1.04], [0.265, 1.14]]), { spin: 0.1, nu: 3, nv: 4, tip: '#f7c3cd', under: '#ffe9b8', thick: 0.012 });
      b.use('#e5b25c', { glow: 1, vary: 0, snow: 0 }).move(0, 0.9, 0, () => b.lathe([[0.16, 0], [0.1, 0.05], [0, 0.07]], 16));
      hot(b, FLAME); for (let k = 0; k < 9; k++) b.turn((k * TAU) / 9, () => b.tube([[0, 0.93, 0.08], [0, 1.03, 0.17], [0, 1.1, 0.185]], [0.006, 0.005, 0.01], 3));
    }),
    roof: (b) => b.move(cx, up, cz, () => {
      // Les sépales retombent sur l'épaule, l'eau goutte de leurs pointes.
      const drape = bend([[0.158, 0.7], [0.225, 0.585], [0.33, 0.475], [0.41, 0.44], [0.45, 0.475]]);
      for (let k = 0; k < 9; k++) {
        const u = (k + 0.5) / 9;
        const sepal = petal(u, 0.115, drape, (v) => Math.max(0.03, Math.sin((0.34 + v * 0.66) * Math.PI) ** 0.7));
        shell(b, (p, v) => sepal(1 - p, v), 3, 5, 0.014, (_, j) => (j === 0 || j === 3 ? cream(b, 0) : j < 3 ? (k % 2 ? team(b, 0) : b.use(CELADON[1], { vary: 0.02, snow: 0.8 })) : b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 })), () => b.use(CELADON[2], { vary: 0.02, snow: 0.1 }), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
        if (k % 2 && k !== 0) fall(b, u, 0.02, [0.45, 0.46], [0.5, LEVEL - up], 3);
      }
    }),
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      bellflower(b, -0.62, 0.0, 0.42, [-0.02, 0.07], 0.75); bellflower(b, 0.62, 0.02, 0.36, [0.02, 0.06], 0.7);
      rush(b, 0.1, -0.64, 1, 2); rush(b, 0.52, -0.38, 0.9); rush(b, -0.52, -0.38, 0.95, 2);
      pads(b, -0.36, 0.5, 2, BLUSHED); pads(b, 0.25, 0.58, 2);
    },
  };
};

// -------------------- le matériel de tir

/** Des flèches plantées dans la cible, dans son repère à plat. */
const shafts = (b: Builder, spots: ReadonlyArray<Flat>, wood = WOOD_PALE, vane = CREAM): void =>
  void b.pitch(Math.PI / 2, () => {
    for (const [x, z] of spots) {
      const tail: Vec3 = [x * 1.5, 0.23, z * 1.45 + 0.05];
      b.use(wood, { vary: 0.05, snow: 0.2 }).tube([[x, 0.012, z], tail], 0.0085, 4);
      const back: Vec3 = [lerp(x, tail[0], 0.62), 0.15, lerp(z, tail[2], 0.62)];
      for (const q of [0.4, 2.5, 4.6]) b.use(vane, { vary: 0.02 }).blade([back[0] + Math.cos(q) * 0.008, back[1], back[2] + Math.sin(q) * 0.008], [Math.cos(q) * 0.42, 1, Math.sin(q) * 0.42], 0.085, 0.034, [Math.sin(q), 0, -Math.cos(q)]);
    }
  });
/** Des flèches debout dans un pot, un carquois, un tonneau. */
const sheafOf = (b: Builder, n: number, r: number, h: number, vane: (k: number) => void): void => {
  for (let k = 0; k < n; k++) {
    const [x, z] = [Math.sin(k * 2.4) * r * (0.4 + (k % 3) * 0.3), Math.cos(k * 2.4) * r * (0.4 + (k % 3) * 0.3)];
    b.use(WOOD_PALE, { vary: 0.05 }).tube([[x * 0.5, 0, z * 0.5], [x * 1.3, h, z * 1.3]], 0.006, 3);
    vane(k);
    for (const q of [0, 1.57]) b.blade([x * 1.2, h * 0.84, z * 1.2], [x * 0.3 + Math.cos(q + k) * 0.25, 1, z * 0.3 + Math.sin(q + k) * 0.25], 0.06, 0.03, [Math.sin(q + k), 0.1, -Math.cos(q + k)]);
  }
};
/** Un arc à double courbure, debout, corde vers -x. */
function bow(b: Builder, h: number, wood: string): void {
  b.use(wood, { vary: 0.04, snow: 0.2 }).tube([[-0.02, -h / 2, 0], [0.012, -h * 0.43, 0], [0.055, -h * 0.24, 0], [0.034, 0, 0], [0.055, h * 0.24, 0], [0.012, h * 0.43, 0], [-0.02, h / 2, 0]], [0.004, 0.009, 0.011, 0.012, 0.011, 0.009, 0.004], 5);
  b.use(WHITE, { tint: 1, vary: 0 }).tube([[0.036, -0.03, 0], [0.036, 0.03, 0]], 0.0155, 5);
  b.use(ROPE, { vary: 0 }).tube([[-0.02, -h / 2, 0], [-0.02, h / 2, 0]], 0.003, 3);
}

// ================================================================ tours

/** Des faces posées sur une surface, `nu` sur `nv`. */
const strip = (b: Builder, s: Spot, nu: number, nv = 1, paint?: (i: number, j: number) => void): void => {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    paint?.(i, j);
    b.face([s(i / nu, j / nv), s((i + 1) / nu, j / nv), s((i + 1) / nu, (j + 1) / nv), s(i / nu, (j + 1) / nv)]);
  }
};
/** Un profil tourné, peint par fuseaux. */
const slices = (b: Builder, line: readonly Flat[], n: number, paint: (i: number, j: number) => void): void => {
  for (let j = 1; j < line.length; j++) strip(b, arc(line[j - 1][0], line[j - 1][1], line[j][0], line[j][1]), n, 1, (i) => paint(i, j - 1));
};

/** Bronze : douze pieux croisés comme une gerbe serrée, un nid d'osier au sommet, la baliste sous sa ruche de roseau. */
const heronNest = (plain: Craft): Craft => {
  const [deck, eave] = [1.42, 1.95];
  const pile = (k: number, way: number, f: number): Vec3 => {
    const u = (k + 0.5) / 6;
    const [p, q] = [polar(u, 0.35, -0.3), polar(u + way * 0.24, 0.27, deck - 0.02)];
    return along(p, q, f);
  };
  const waist = (y: number): number => { const p = pile(0, 1, (y + 0.3) / (deck + 0.28)); return Math.hypot(p[0], p[2]); };
  const nest: Spot = (u, v) => polar(u, lerp(0.29, 0.355, v), lerp(deck - 0.03, deck + 0.16, v));
  const roof = crown({ rx: 0.43, low: eave, high: 2.58, belly: 0.15 });
  return {
    seed: 4171,
    base: (b) => {
      basin(b, 2, shore(0.47), 6);
      vat(b, 0, 0, 0.275, 0.275, 0.075, { n: 22, hoops: [0.035] });
      oaken(b); bar(b, [0, 0.06, 0.26], [0, 0.045, 0.45], 0.2, 0.024, [1, 0, 0]);
    },
    walls: (b) => {
      // La loge d'osier, entre les pieux.
      weave(b, arc(0.235, 0.07, 0.215, 0.42), 26, 6, ['#b39a55', '#d9c67e'], 0.011);
      thatch(b, crown({ rx: 0.26, low: 0.4, high: 0.66, belly: 0.05 }), { rows: 2, width: 0.12, thick: 0.026 });
      b.move(0, 0.085, 0.232, () => roundDoor(b, 0.115, { frame: PATINA, sill: DECKS[2][1], step: 0.07 }));
      for (let k = 0; k < 6; k++) both((s) => {
        b.use(OAKEN[(k + (s > 0 ? 1 : 0)) % 3], { vary: 0.08, snow: 0.3 }).tube([pile(k, s, 0), pile(k, s, 1)], [0.031, 0.025], 6);
      });
      metal(b, RING);
      for (const y of [0.52, 0.72, 0.92]) b.move(0, y, 0, () => b.lathe([[waist(y) + 0.02, -0.016], [waist(y) + 0.036, -0.012], [waist(y) + 0.036, 0.012], [waist(y) + 0.02, 0.016]], 18));
      b.use(ROPE, { vary: 0.05, snow: 0.3 });
      for (const y of [0.545, 0.745, 0.945]) b.move(0, y, 0, () => b.lathe([[waist(y) + 0.018, -0.008], [waist(y) + 0.032, 0.002], [waist(y) + 0.018, 0.012]], 14));
      // Le nid : plancher, osier dehors et dedans, boudin de roseau.
      b.use(OAKEN[1], { vary: 0.04, snow: 0.2 }).lathe([[0.2, deck - 0.075], [0.31, deck - 0.045], [0.31, deck - 0.02]], 16);
      b.use(DECKS[2][0], { vary: 0.04, snow: 0.5 }).lathe([[0.3, deck], [0, deck + 0.002]], 16);
      weave(b, nest, 34, 4, ['#a88b4c', '#d9c67e'], 0.014);
      b.use('#9c824a', { vary: 0.06, snow: 0.2 }); strip(b, (u, v) => { const p = nest(1 - u, v); return [p[0] * 0.97, p[1], p[2] * 0.97]; }, 20);
      for (let k = 0; k < 20; k++) b.use(k % 5 ? DRY : RING, { vary: 0.06, snow: 0.7, glow: k % 5 ? 0 : 1 }).tube([0, 0.5, 1].map((f) => polar((k + f) / 20, 0.352, deck + 0.17)), k % 5 ? 0.021 : 0.024, 5);
      for (const u of [0.13, 0.25, 0.42, 0.58, 0.75, 0.87]) around(b, u, 0.348, deck + 0.075, () => b.pitch(-0.32, () => roundShield(b, 0.072)));
      around(b, 0, 0.352, deck + 0.08, () => b.pitch(-0.32, () => bronzeShield(b, 0.095, 11)));
      // Quatre gerbes portent la ruche.
      for (const u of [0.2, 0.41, 0.59, 0.8]) { const [x, , z] = polar(u, 0.315); bundle(b, [[x, deck, z], [x * 0.98, eave + 0.1, z * 0.98]], 0.026, [0, 0, 1], 6, DRY, false); for (const y of [1.62, 1.8]) cuff(b, [x * 0.99, y, z * 0.99], [0, 1, 0], 0.032, [0, 0, 1]); }
    },
    roof: (b) => {
      thatch(b, roof, { rows: 6, width: 0.1 });
      frieze(b, roof, 0.44, 0.7, 14, 0.088, 0.1);
      b.use('#7b5b38', { vary: 0.03, snow: 0.5 }); hoop(b, roof, 0.71, 0.013, 0.075, 0, 1, 20);
      bundle(b, [[0, 2.5, 0], [0, 2.62, 0], [0, 2.7, 0]], [0.055, 0.034, 0.05], [0, 0, 1], 8);
      metal(b, RING); b.move(0, 2.615, 0, () => b.lathe([[0.036, -0.014], [0.045, -0.01], [0.045, 0.01], [0.036, 0.014]], 10));
      for (let k = 0; k < 8; k++) b.use(k % 2 ? '#efe0a0' : REED.high, { vary: 0.1, sway: 0.015, snow: 0.6 }).blade([0, 2.68, 0], [Math.cos(k * 0.785) * 0.8, 1, Math.sin(k * 0.785) * 0.8], 0.12, 0.036, [Math.cos(k * 0.785), 0.8, Math.sin(k * 0.785)]);
      pennon(b, [0, 2.66, 0], 0.38, 0.013, 0.32);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      ladder(b, [0.36, 0.02, 0.13], [0.3, deck + 0.02, 0.1], 0.042);
      b.move(-0.33, 0.02, 0.24, () => b.turn(-0.75, () => canoe(b, 0.28, 0.1, 0.05, { band: true })));
      rush(b, -0.4, -0.12, 0.9, 2); rush(b, 0.11, -0.385, 1); rush(b, 0.38, -0.2, 0.75);
      pads(b, 0.24, 0.325, 3, '#f1a9bd'); pads(b, -0.19, -0.34, 2);
    },
  };
};

/** Moyen Âge : le beffroi des marais, à colombages sur ses béquilles de chêne, coiffé d'un gros bonnet de chaume. */
const stiltBelfry: Craft = (() => {
  const [w, y0, top, room] = [0.36, 0.13, 1.38, 0.54];
  const roof = bonnet({ w: 0.765, d: 0.765, round: 0.27, low: 1.84, high: 2.62, ridge: 0.06, brows: [[0, 0.07, 0.07], [0.5, 0.07, 0.07]], belly: 0.05 });
  return {
    seed: 4173,
    base: (b) => {
      basin(b, 3, shore(0.47, 2), 6);
      trestles(b, [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]], 0.11, [], 0.055);
      oak(b); for (const z of [-0.2, 0.2]) bar(b, [-0.27, 0.098, z], [0.27, 0.098, z], 0.04, 0.036);
      boards(b, y0, -0.26, 0.27, () => [-0.27, 0.27], DECKS[3], 0.06);
      bridge(b, [0, 0.125, 0.26], [0, 0.045, 0.46], 0.2, { tones: DECKS[3], beam: () => oak(b), step: 0.05 });
      // Les béquilles : quatre grands bois penchés, les pieds dans l'eau.
      both((x) => both((z) => {
        b.use(ASHLAR[1], { vary: 0.06, snow: 0.4 }).move(x * 0.3, 0, z * 0.28, () => b.lathe([[0.062, -0.3], [0.056, 0.05], [0.036, 0.066]], 7, { smooth: false }));
        oak(b); bar(b, [x * 0.3, 0.03, z * 0.28], [x * 0.175, 0.94, z * 0.165], 0.044, 0.044, [0, 0, 1]);
        bar(b, [x * 0.262, 0.34, z * 0.246], [x * 0.17, 0.34, z * 0.16], 0.028, 0.028, [0, 1, 0]);
      }));
    },
    walls: (b) => {
      b.use(LIMED, { vary: 0.02, snow: 0.2 }); loft(b, oblong(w, w), [[0, y0], [0, top + 0.02]], false);
      walls(b, w, w, (len, side) => {
        [y0, 0.55, 0.96, top].forEach((y, k, all) => { if (k) framed(b, len, all[k - 1], y, 3, { t: 0.032, brace: k === 1 ? 'none' : k === 2 ? 'ends' : 'cross', skip: k === 1 && !side ? [1] : [] }); });
        if (side !== 2) b.move(0, 0.66, 0.004, () => sash(b, 0.08, 0.16, { frame: OAK, lit: side === 0, round: true, bars: [1, 1] }));
        // Les corbeaux qui portent la chambre haute, et ses bardages dentelés.
        oak(b); for (const x of [-0.15, 0.15]) bar(b, [x, 1.16, 0.0], [x, top + 0.02, (room - w) / 2 + 0.01], 0.036, 0.032, [1, 0, 0]);
      });
      b.move(0, y0 + 0.012, w / 2, () => roundDoor(b, 0.115, { frame: OAK, sill: DECKS[3][1], metal: '#4a4542', step: 0.06 }));
      b.move(0, 1.34, w / 2 + 0.03, () => hanging(b, 0.13, 0.3));
      // La chambre du guet, ouverte à tous les vents.
      b.use(OAK, { vary: 0.03, snow: 0.2 }); loft(b, oblong(room, room), [[-0.02, top], [0, top + 0.02], [0, top + 0.05]]);
      walls(b, room, room, (len, side) => {
        for (let k = 0; k < 7; k++) {
          const [x, l] = [((k + 0.5) / 7 - 0.5) * len, len / 7 - 0.004];
          b.use(k % 2 ? '#8d6a44' : '#a37d50', { vary: 0.08, snow: 0.2 });
          plate(b, [[x - l / 2, top - 0.02], [x, top - 0.07], [x + l / 2, top - 0.02], [x + l / 2, top + 0.2], [x - l / 2, top + 0.2]], 0.014);
        }
        b.turn(Math.PI, () => { b.use('#7c5c3a', { vary: 0.04, snow: 0.1 }); b.move(0, 0, 0.002, () => plate(b, box(len, 0.16, 0, top + 0.04), 0.01)); });
        oak(b); timber(b, -len / 2 - 0.01, top + 0.215, len / 2 + 0.01, top + 0.215, 0.04, 0.026);
        both((s) => { b.move(s * (len / 2 - 0.012), top + 0.2, -0.012, () => b.box(0.038, 0.32, 0.038, { bevel: 0 })); bar(b, [s * (len / 2 - 0.02), top + 0.34, -0.01], [s * (len / 2 - 0.12), top + 0.47, -0.01], 0.024, 0.024, [0, 0, 1]); });
        bar(b, [-len / 2, top + 0.49, -0.012], [len / 2, top + 0.49, -0.012], 0.036, 0.036);
        if (side !== 2) for (const x of [-0.14, 0.14]) b.move(x, top + 0.09, 0.016, () => roundShield(b, 0.07));
      });
    },
    roof: (b) => {
      combed(b, roof, { n: 32, rows: 6, thick: 0.075 });
      crest(b, roof, 16, { v0: 0.5, v1: 0.8, thick: 0.075, point: 0.12 });
      metal(b, BRASS); b.move(0, 2.7, 0, () => b.lathe([[0.03, -0.03], [0.012, 0.02], [0.026, 0.045], [0, 0.08]], 8));
      pennon(b, [0, 2.7, 0], 0.4, 0.012, 0.32);
    },
    trade: (b) => {
      // La cloche de brume et son battant, le grand cor de cuivre braqué sur l'eau.
      oak(b); bar(b, [-0.25, top + 0.44, 0], [0.25, top + 0.44, 0], 0.04, 0.04);
      metal(b, '#d49a4a'); b.move(0, top + 0.22, 0, () => b.lathe([[0.108, 0], [0.112, 0.01], [0.08, 0.06], [0.066, 0.14], [0.03, 0.185], [0, 0.19]], 14));
      b.use('#5b3a1e', { snow: 0 }).move(0, top + 0.226, 0, () => b.lathe([[0, 0], [0.104, 0]], 14));
      metal(b, '#b9803a'); b.move(0, top + 0.21, 0, () => b.ball(0.022, 0.024, 0.022, { detail: 0 }));
      // Une cage à feu au bout d'une potence, au-dessus de l'eau.
      b.use('#4a4542', { snow: 0.3 }); b.tube([[0.26, top + 0.02, 0.2], [0.385, top + 0.03, 0.22], [0.385, top - 0.03, 0.22]], 0.009, 4);
      b.move(0.385, top - 0.16, 0.22, () => { b.lathe([[0.012, 0], [0.04, 0.03], [0.046, 0.08], [0.036, 0.078]], 7, { smooth: false }); lit(b, '#ff9a3c'); b.lathe([[0.036, 0.06], [0.024, 0.1], [0, 0.14]], 6, { smooth: false }); });
    },
    decor: (b) => {
      b.move(-0.345, 0.022, 0.095, () => b.turn(Math.PI / 2 - 0.15, () => canoe(b, 0.32, 0.12, 0.06, { out: '#5e4430', inside: '#97754d', blunt: true, sheer: 0.6 })));
      b.use(ROPE, { snow: 0.2 }).tube([[-0.27, 0.12, 0.23], [-0.33, 0.07, 0.25]], 0.006, 4);
      duck(b, 0.33, 0.27, 0.4, true, 0.8); rush(b, 0.4, -0.06, 0.95, 2); rush(b, -0.21, -0.34, 1.05, 2); rush(b, 0.19, -0.375, 0.8);
      pads(b, -0.2, 0.34, 3, '#fff0d8'); pads(b, 0.4, 0.12, 2);
    },
  };
})();

/** Industrie : le phare sur pieux à vis ; six jambes de fonte, des tirants croisés, la lanterne au bout, un canot aux bossoirs. */
const screwPile = (plain: Craft): Craft => {
  const [deck, low] = [1.72, 1.34];
  const leg = (k: number, y: number): Vec3 => polar((k + 0.5) / 6, lerp(0.375, 0.225, y / low), y);
  const ringOf = (n: number, r: number, y: number, spin = 0): Vec3[] => seq(n).map((f) => polar(f + spin, r, y));
  const dome = crown({ rx: 0.32, low: 2.14, high: 2.52, belly: 0.16 });
  const cabin = round(0.255, 8, TAU / 16);
  return {
    seed: 4175,
    base: (b) => {
      basin(b, 4, shore(0.47, 3), 5);
      // Le caisson rond, sa ligne de rouille, ses rivets.
      b.use(RUST, { vary: 0.03, snow: 0.1 }).lathe([[0.235, -0.2], [0.25, 0.045], [0.253, 0.06]], 20);
      b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[0.253, 0.06], [0.253, 0.1]], 20);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }).lathe([[0.253, 0.1], [0.275, 0.104], [0.275, 0.128], [0.25, 0.134], [0, 0.135]], 20);
      bridge(b, [0, 0.125, 0.25], [0, 0.05, 0.46], 0.19, { tones: DECKS[4], beam: () => iron(b), step: 0.05 });
    },
    walls: (b) => {
      // La loge du bas, en tôle, et le fût rayé où monte l'escalier.
      b.use(PLATE, { vary: 0.02, snow: 0.2 }).lathe([[0.2, 0.13], [0.2, 0.52]], 18);
      metal(b, '#6d8583'); for (let k = 0; k < 18; k++) if (k % 3 === 0 && k) b.turn((k / 18) * TAU, () => rivets(b, [0, 0.17, 0.2], [0, 0.48, 0.2], 5, [0, 0, 1], 0.009));
      seamed(b, crown({ rx: 0.24, low: 0.51, high: 0.68, belly: 0.03 }), 10, 1, { closed: true });
      b.move(0, 0.14, 0.196, () => roundDoor(b, 0.11, { frame: DRESSED, sill: DRESSED, metal: BRASS, step: 0.06 }));
      both((s) => b.turn(s * 1.5, () => b.move(0, 0.34, 0.2, () => porthole(b, 0.05, { ring: () => metal(b, BRASS), pane: LAMP, glow: 2 }))));
      const fut = [0.6, 0.78, 0.96, 1.14, low];
      for (let k = 1; k < fut.length; k++) { if (k % 2) b.use(DRESSED, { vary: 0.01, snow: 0.2 }); else tinted(b); b.lathe([[0.086, fut[k - 1]], [0.086, fut[k]]], 12); }
      // Les jambes, les ceintures, les tirants.
      screws(b, seq(5).map((_, k): Flat => { const p = leg(k, 0); return [p[0], p[2]]; }), 0.1, 0.024);
      iron(b);
      for (let k = 0; k < 6; k++) b.tube([leg(k, 0.05), leg(k, low)], [0.023, 0.018], 6);
      const stage = [0.16, 0.56, 0.96, low - 0.02];
      stage.forEach((y, j) => { iron(b); for (let k = 0; k < 6; k++) if (j || k !== 5) b.tube([leg(k, y), leg(k + 1, y)], 0.012, 4); metal(b, BRASS); for (let k = 0; k < 6; k++) b.move(...leg(k, y), () => b.ball(0.027, 0.02, 0.027, { detail: 0 })); });
      b.use('#53626a', { vary: 0.02, snow: 0.3 });
      for (let j = 1; j < 4; j++) for (let k = 0; k < 6; k++) if (j > 1 || k !== 5) { b.tube([leg(k, stage[j - 1]), leg(k + 1, stage[j])], 0.007, 3); b.tube([leg(k + 1, stage[j - 1]), leg(k, stage[j])], 0.007, 3); }
      // La chambre du gardien, à huit pans, son balcon tout autour.
      b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0.09, low - 0.08], [0.2, low - 0.03], [0.37, low - 0.012], [0.38, low + 0.006], [0.37, low + 0.018]], 16);
      b.use('#8b8378', { vary: 0.03, snow: 0.7 }).lathe([[0.37, low + 0.018], [0.2, low + 0.02]], 16);
      b.use(SHELLAC, { vary: 0.012, snow: 0.2 }); loft(b, cabin, [[0, low + 0.01], [0, deck - 0.04]], false);
      tinted(b); loft(b, cabin, [[0.004, low + 0.015], [0.006, low + 0.075], [0, low + 0.08]], false);
      for (let k = 0; k < 8; k++) b.turn((k * TAU) / 8, () => b.move(0, 0, 0.255 * Math.cos(TAU / 16), () => {
        b.move(0, low + 0.12, 0.002, () => sash(b, 0.085, 0.165, { frame: PLATE, lit: k % 3 === 0, round: true, bars: [1, 1], edge: 0.013 }));
      }));
      b.use(IRON, { vary: 0.02, snow: 0.4 }); for (const q of [0.0, 0.1]) b.tube(ringOf(16, 0.36, low + 0.055 + q), 0.0075, 4);
      for (let k = 0; k < 16; k++) b.tube([polar(k / 16, 0.36, low), polar(k / 16, 0.36, low + 0.155)], 0.006, 3);
      // La galerie de la lanterne.
      b.use(DRESSED, { vary: 0.01, snow: 0.5 }).lathe([[0.25, deck - 0.05], [0.32, deck - 0.03], [0.325, deck - 0.004], [0.31, deck + 0.012], [0, deck + 0.014]], 16);
      b.use(IRON, { vary: 0.02, snow: 0.3 }); b.tube(ringOf(16, 0.3, deck + 0.13), 0.0085, 4);
      for (let k = 0; k < 16; k++) b.tube([polar(k / 16, 0.3, deck), polar(k / 16, 0.3, deck + 0.13)], 0.006, 3);
    },
    roof: (b) => {
      iron(b);
      for (let k = 0; k < 8; k++) { b.tube([polar((k + 0.5) / 8, 0.235, deck), polar((k + 0.5) / 8, 0.235, 2.15)], 0.011, 5); b.tube([polar((k + 0.5) / 8, 0.235, 2.04), polar((k + 0.5) / 8, 0.29, 2.13)], 0.007, 3); }
      b.use(DRESSED, { vary: 0.01, snow: 0.3 }).lathe([[0.22, 2.115], [0.31, 2.122], [0.32, 2.14]], 16);
      seamed(b, dome, 14, 5, { closed: true, paint: banded(b, 1, 2) });
      metal(b, '#c9803f'); b.move(0, 2.5, 0, () => b.lathe([[0.09, -0.03], [0.07, 0.02], [0.03, 0.05], [0.045, 0.085], [0.04, 0.115], [0.012, 0.15], [0, 0.17]], 10));
      pennon(b, [0, 2.62, 0], 0.42, 0.011, 0.32);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      // Le canot de secours, pendu à ses bossoirs.
      iron(b);
      for (const z of [-0.11, 0.09]) b.tube([[0.34, low + 0.01, z], [0.35, low + 0.22, z], [0.43, low + 0.25, z], [0.44, low + 0.09, z]], 0.009, 4);
      b.move(0.44, low, -0.01, () => b.turn(Math.PI / 2, () => canoe(b, 0.3, 0.105, 0.075, { out: '#3f6a6c', inside: '#a98a5e', rim: DRESSED, blunt: true, band: true })));
      rush(b, -0.42, 0.1, 0.8, 2); rush(b, 0.09, -0.395, 0.95, 2); rush(b, 0.41, 0.1, 0.75);
      pads(b, -0.275, 0.295, 3); pads(b, 0.3, 0.34, 2, '#f7d774');
    },
  };
};

/** Atome : une grande balise flottante, sa bouée, ses trois flotteurs, une cabine cernée d'un anneau de bain, la parabole. */
const buoyWatch = (plain: Craft): Craft => {
  const line: Flat[] = [[0.24, 0.13], [0.252, 0.2], [0.236, 0.32], [0.196, 0.5], [0.16, 0.72], [0.138, 0.94], [0.128, 1.14], [0.14, 1.3], [0.2, 1.4]];
  const radius = (y: number): number => { const k = clamp(line.findIndex((p) => p[1] >= y), 1, line.length - 1); return lerp(line[k - 1][0], line[k][0], clamp((y - line[k - 1][1]) / (line[k][1] - line[k - 1][1]), 0, 1)); };
  return {
    seed: 4177,
    base: (b) => {
      basin(b, 5, shore(0.475, 1), 7);
      donut(b, 0.262, 0.095, 0.06, 20, 7, (i) => (i % 5 ? b.use(PINK, { vary: 0.005, snow: 0.6 }) : white(b)));
      b.use(SHELLAC, { vary: 0.01, snow: 0.7 }).lathe([[0.29, 0.13], [0.24, 0.15]], 20);
      b.use(TEAK, { vary: 0.03, snow: 0.6 }); bar(b, [0, 0.135, 0.24], [0, 0.05, 0.46], 0.19, 0.02, [1, 0, 0]);
      // Trois flotteurs au bout de bras de chrome.
      for (const [u, c] of [[0.2, LEMON], [0.5, POOL], [0.8, MINT]] as const) {
        metal(b, CHROME); b.tube([polar(u, radius(0.62), 0.62), polar(u, 0.33, 0.46), polar(u, 0.395, 0.13)], 0.012, 5);
        b.move(...polar(u, 0.4, 0.075), () => { b.use(c, { vary: 0.005, snow: 0.6 }).ball(0.08, 0.075, 0.08, { detail: 2 }); white(b); b.lathe([[0.079, -0.012], [0.086, 0], [0.079, 0.012]], 14); });
      }
    },
    walls: (b) => {
      slices(b, line, 20, (_, j) => (j === 3 || j === 6 ? tinted(b) : j % 2 ? b.use(POOL, { vary: 0.005, snow: 0.2 }) : white(b)));
      b.use(MUSTARD, { vary: 0, snow: 0.3 }); for (const y of [0.5, 0.72, 1.14, 1.3]) b.move(0, y, 0, () => b.lathe([[radius(y), -0.01], [radius(y) + 0.012, 0], [radius(y), 0.01]], 20));
      b.move(0, 0.14, 0.235, () => b.pitch(0.0, () => roundDoor(b, 0.11, { frame: SHELLAC, sill: SHELLAC, step: 0.06, leaf: () => { tinted(b, 0); plate(b, disc(0.102, 0.14), 0.008); lit(b, LAMP); b.move(0, 0.055, 0.0085, () => b.face(disc(0.036, 0, 12).map(([x, y]): Vec3 => [x, y, 0]))); } })));
      // Des hublots qui montent en vis.
      for (const [u, y, on] of [[0.06, 0.61, 2], [-0.12, 0.83, 1], [0.12, 0.83, 1], [0.0, 1.04, 2], [0.36, 0.7, 1], [-0.36, 0.95, 1]] as const) around(b, u, radius(y) - 0.004, y, () => b.pitch(-0.12, () => porthole(b, 0.036, { pane: on === 2 ? LAMP : GLASS, glow: on })));
      // La cabine : l'anneau de bain, les vitres penchées.
      white(b); b.lathe([[0.19, 1.385], [0.3, 1.45], [0.3, 1.53], [0.24, 1.545]], 20);
      donut(b, 0.3, 0.062, 1.475, 24, 7, (i) => (i % 6 < 3 ? tinted(b, 0.5) : cream(b, 0)));
      const pane = arc(0.27, 1.54, 0.312, 1.79);
      strip(b, pane, 16, 1, (i) => lit(b, i % 5 === 1 ? LAMP : SEA, i % 5 === 1 ? 2 : 1));
      white(b); for (let k = 0; k < 16; k++) b.tube([pane(k / 16, 0), pane(k / 16, 1)], 0.008, 3);
    },
    roof: (b) => {
      // Le toit en marguerite : dix lobes ronds, un sur deux au joueur.
      const n = 10;
      const lobe = (u: number): number => 0.35 + 0.065 * Math.abs(Math.sin(u * n * Math.PI)) ** 0.6;
      const daisy: Spot = (u, v) => polar(u, lerp(lobe(u), 0.13, v), lerp(1.8, 1.895, Math.sin(Math.min(1, v) * Math.PI * 0.5)));
      shell(b, daisy, n * 4, 2, 0.02, (i) => (Math.floor(i / 4) % 2 ? tinted(b, 0.9) : cream(b, 0)), () => b.use('#e6d9c0', { vary: 0, snow: 0 }), () => b.use(MUSTARD, { vary: 0, snow: 0.5 }));
      plain.roof(b);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      metal(b, CHROME); ladderOf(b, polar(0.31, 0.3, 0.12), polar(0.31, 0.225, 1.4), 0.04);
      around(b, -0.13, radius(0.36) + 0.008, 0.36, () => b.pitch(-0.2, () => lifebuoy(b, 0.055)));
      for (const [x, z, c] of [[0.24, 0.36, '#f0725c'], [-0.22, 0.38, '#f3c94e']] as const) b.move(x, LEVEL, z, () => { b.use(c, { vary: 0, snow: 0.3 }).ball(0.028, 0.026, 0.028, { detail: 1 }); white(b); b.lathe([[0.028, -0.004], [0.032, 0.003], [0.028, 0.01]], 8); });
      rush(b, -0.185, -0.37, 0.85, 2); rush(b, 0.345, -0.225, 0.8); pads(b, 0.14, -0.4, 3, '#f7a8b8'); pads(b, -0.36, -0.19, 2);
    },
  };
};
/** Une échelle de métal, déjà peinte. */
function ladderOf(b: Builder, foot: Vec3, head: Vec3, w: number, n = 12): void {
  const side = unit(cross([0, 1, 0], sub(head, foot)));
  const at = (f: number, s: number): Vec3 => { const p = along(foot, head, f); return [p[0] + side[0] * s * w, p[1], p[2] + side[2] * s * w]; };
  both((s) => b.tube([at(0, s), at(1, s)], 0.008, 4));
  for (let k = 1; k < n; k++) b.tube([at(k / n, -1), at(k / n, 1)], 0.006, 3);
}

/** Étoiles : une tige de lotus haute comme un arbre, deux feuilles-balcons d'où l'eau ruisselle, la fleur ouverte sur sa perle. */
const lotusWatch = (plain: Craft): Craft => {
  const stem: Vec3[] = [[0, 0.3, 0], [-0.035, 0.62, 0.0], [-0.055, 0.92, 0.01], [-0.01, 1.22, 0.0], [0.05, 1.5, -0.01], [0.04, 1.76, 0], [0, 2.0, 0]];
  const leaf = (b: Builder, x: number, y: number, z: number, r: number, notch: number, from: Vec3): void => {
    b.use(CELADON[2], { vary: 0.02, snow: 0.2 }).tube([from, [lerp(from[0], x, 0.6), y - 0.07, lerp(from[2], z, 0.6)], [x, y - 0.012, z]], [0.03, 0.02, 0.03], 6);
    b.move(x, 0, z, () => { lily(b, r, y, { n: 20, rim: 0.04, veins: 6, notch, tone: CELADON[1] }); b.use(CELADON[2], { vary: 0.02, snow: 0 }).lathe([[0, y - 0.03], [r * 0.6, y - 0.018], [r * 0.99, y + 0.03]], 20); });
  };
  return {
    seed: 4179,
    base: (b) => {
      basin(b, 6, shore(0.47, 2), 6);
      lily(b, 0.41, 0.06, { n: 26, notch: 0.62, veins: 9 });
      b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).move(0, 0.055, 0.405, () => b.lathe([[0.06, -0.05], [0.085, -0.01], [0.085, 0], [0, 0.002]], 14));
    },
    walls: (b) => {
      // Le bulbe où l'on entre, serré dans ses sépales.
      ceramic(b); b.lathe([[0.19, 0.06], [0.222, 0.14], [0.215, 0.26], [0.16, 0.4], [0.09, 0.5], [0.066, 0.56]], 20);
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.214, 0.262], [0.216, 0.276], [0.205, 0.288]], 20);
      corolla(b, 6, 0.185, bend([[0.19, 0.055], [0.262, 0.14], [0.285, 0.29], [0.33, 0.42]]), { nu: 4, nv: 5, skip: [0], skin: CELADON[1], tip: '#f7ead0', under: CELADON[2], thick: 0.014 });
      b.move(0, 0.07, 0.212, () => roundDoor(b, 0.108, { frame: CERAMIC, sill: CELADON[1], deep: 0.06, step: 0.08, leaf: () => { tinted(b, 0); plate(b, disc(0.1, 0.14), 0.008); lit(b, AQUA, 3); b.move(0, 0.055, 0.0085, () => b.face(disc(0.034, 0, 12).map(([x, y]): Vec3 => [x, y, 0]))); } }));
      // La tige, sa sève qui luit en spirale, des bagues d'or.
      const path = seq(16).map((f): Vec3 => { const t = f * (stem.length - 1); const i = Math.min(stem.length - 2, Math.floor(t)); const s = t - i; const e = s * s * (3 - 2 * s); return [lerp(stem[i][0], stem[i + 1][0], e), lerp(stem[i][1], stem[i + 1][1], s), lerp(stem[i][2], stem[i + 1][2], e)]; });
      const girth = path.map((_, k) => lerp(0.082, 0.05, k / 16));
      b.use('#8fcaa0', { vary: 0.015, snow: 0.2 }).tube(path, girth, 10);
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).tube(path.slice(2).map((p, k): Vec3 => { const a = k * 0.62; const r = girth[k + 2] + 0.002; return [p[0] + Math.sin(a) * r, p[1], p[2] + Math.cos(a) * r]; }), 0.0085, 4);
      for (const k of [5, 9, 13]) b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(...path[k], () => b.lathe([[girth[k], -0.012], [girth[k] + 0.014, 0], [girth[k], 0.012]], 12));
      // Deux feuilles-balcons : l'eau passe de l'une à l'autre, puis au bassin.
      leaf(b, -0.225, 0.8, 0.07, 0.19, 0.78, [-0.04, 0.68, 0]);
      leaf(b, 0.235, 1.48, 0.04, 0.17, 0.2, [0.03, 1.36, 0]);
      b.move(-0.225, 0, 0.07, () => fall(b, 0.795, 0.07, [0.178, 0.815], [0.2, LEVEL], 5));
      b.move(0.235, 0, 0.04, () => fall(b, 0.215, 0.06, [0.16, 1.49], [0.17, LEVEL], 6));
      blooms(b, 5, (k) => [-0.25 + Math.sin(k * 1.3) * 0.09, 0.845, 0.1 + Math.cos(k * 1.3) * 0.07], 0.026, ['#f4c3cd', '#fff4d8']);
      blooms(b, 4, (k) => [0.26 + Math.sin(k * 1.7) * 0.075, 1.52, 0.06 + Math.cos(k * 1.7) * 0.06], 0.024, ['#ffffff', '#f4c3cd']);
    },
    roof: (b) => {
      // La fleur : deux rangs de pétales, la perle au creux.
      corolla(b, 8, 0.165, bend([[0.05, 1.96], [0.16, 1.98], [0.29, 2.05], [0.385, 2.17], [0.43, 2.25]]), { nu: 4, nv: 5, tip: '#ee94aa', under: '#ffe1d2', thick: 0.014, dipped: 4 });
      corolla(b, 6, 0.18, bend([[0.05, 1.98], [0.14, 2.03], [0.215, 2.15], [0.235, 2.3]]), { spin: 0.06, nu: 4, nv: 4, tip: '#f7c3cd', under: '#ffe9d8', thick: 0.012 });
      for (let k = 0; k < 9; k++) b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube([polar(k / 9, 0.05, 2.02), polar(k / 9, 0.125, 2.15)], [0.006, 0.011], 4);
      b.move(0, 2.24, 0, () => { lit(b, AQUA, 3); b.ball(0.108, 0.115, 0.108, { detail: 2 }); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.111, -0.01], [0.121, 0], [0.111, 0.01]], 20); b.move(0, 0.108, 0, () => b.lathe([[0.045, 0], [0.026, 0.02], [0.01, 0.06], [0.006, 0.1]], 8)); });
      pennon(b, [0, 2.38, 0], 0.56, 0.009, 0.3);
    },
    trade: (b) => plain.trade(b),
    decor: (b) => {
      for (const [x, z, a] of [[0.2, 0.36, 0.8], [-0.31, -0.28, 2.4]]) carp(b, x, z, a, 0.8, '#ffb27a');
      rush(b, -0.165, -0.37, 0.85, 2); rush(b, 0.33, -0.255, 0.8); pads(b, -0.16, 0.37, 2, BLUSHED);
    },
  };
};

// ================================================================ camps

/** La cible du camp a son propre radeau, à la même place que dans la prairie. */
const [BUTT_X, BUTT_Z] = [0.45, 0.16];
/** Une cigogne debout sur une patte, tournée vers +z. */
function stork(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    b.use('#e2793a', { snow: 0 }).tube([[0.01, 0, 0], [0.01, 0.14, 0]], 0.007, 4);
    b.use('#f3f0e6', { vary: 0.02, snow: 0.4 }).move(0, 0.18, -0.01, () => b.pitch(0.25, () => b.ball(0.05, 0.05, 0.09, { detail: 1 })));
    b.tube([[0, 0.2, 0.06], [0, 0.27, 0.085], [0, 0.34, 0.07]], [0.03, 0.018, 0.016], 6);
    b.move(0, 0.355, 0.08, () => b.ball(0.026, 0.025, 0.032, { detail: 0 }));
    b.use('#e2793a', { snow: 0 }).tube([[0, 0.353, 0.1], [0, 0.325, 0.2]], [0.012, 0.002], 4);
    both((q) => { b.use('#2b2b31', { snow: 0.3 }).blade([q * 0.03, 0.2, -0.05], [q * 0.12, -0.35, -1], 0.12, 0.05, [q, 0.6, 0]); b.move(q * 0.022, 0.362, 0.093, () => b.ball(0.006, 0.007, 0.006, { detail: 0 })); });
  });
}

/** Bronze : une île de roseau flottante, la tente faite d'une voile, ses planches croisées à têtes de héron. */
const reedIsland: Craft = (() => {
  const [cx, cz, y0, r] = [-0.15, -0.15, 0.14, 0.47];
  const turned = (b: Builder, draw: () => void): void => void b.move(cx, 0, -0.18, () => b.turn(Math.PI / 2, draw));
  const sheet = slopes(0.62, 0.8, y0 + 0.03, 1.14, 0.05);
  return {
    seed: 4181,
    base: (b) => {
      basin(b, 2, shore(0.71), 8);
      oaks(b, [[-0.58, 0.14], [-0.44, -0.52], [0.13, -0.55], [0.32, -0.1]], (k) => (k ? 0.27 : 0.34), 0.032);
      // L'île : des bottes couchées, puis un matelas de tiges en travers, un boudin tout autour.
      for (let k = 0; k < 8; k++) {
        const x = (k - 3.5) * 0.112;
        const l = Math.sqrt(Math.max(0.01, r * r - x * x));
        bundle(b, [[cx + x, 0.045, cz - l], [cx + x, 0.05, cz], [cx + x, 0.045, cz + l]], [0.05, 0.06, 0.05], [1, 0, 0], 7, k % 2 ? '#bba65c' : '#cdb96f');
        cuff(b, [cx + x, 0.046, cz + l - 0.045], [0, 0, 1], 0.06, [1, 0, 0], 7);
      }
      boards(b, y0, cz - r + 0.02, cz + r - 0.02, disk(r - 0.01, cx, cz), ['#cdb96f', '#b39f58', '#dccb84'], 0.056, 0.036);
      for (let k = 0; k < 18; k++) if (k !== 0 && k !== 17 && k !== 4) b.use(k % 4 === 2 ? RING : k % 2 ? '#d8c67f' : '#c9b56c', { vary: 0.05, snow: 0.7, glow: k % 4 === 2 ? 1 : 0 }).tube([0, 0.5, 1].map((f) => { const p = polar((k + f) / 18, r - 0.01, y0 + 0.018); return [p[0] + cx, p[1], p[2] + cz] as Vec3; }), 0.03, 6);
      bridge(b, [cx, y0 - 0.005, 0.29], [cx, 0.05, 0.68], 0.21, { tones: DECKS[2], beam: () => oaken(b) });
      // Le radeau de la cible.
      for (let k = 0; k < 5; k++) bundle(b, [[BUTT_X + (k - 2) * 0.082, 0.04, BUTT_Z - 0.19], [BUTT_X + (k - 2) * 0.082, 0.04, BUTT_Z + 0.17]], 0.045, [1, 0, 0], 7, k % 2 ? '#cdb96f' : '#b9a45a');
      oaken(b); for (const z of [-0.13, 0.11]) bar(b, [BUTT_X - 0.21, 0.088, BUTT_Z + z], [BUTT_X + 0.21, 0.088, BUTT_Z + z], 0.026, 0.02);
      bar(b, [0.24, 0.135, 0.02], [0.36, 0.1, 0.09], 0.1, 0.018);
    },
    walls: (b) => b.move(cx, 0, -0.18, () => {
      // Les deux pignons : toile écrue, l'entrée entre deux pans relevés.
      both((s) => b.turn(s > 0 ? 0 : Math.PI, () => b.move(0, 0, 0.27, () => {
        b.use('#8a7a55', { vary: 0, snow: 0 }).face([[-0.36, y0, -0.006], [0.36, y0, -0.006], [0, 1.08, -0.006]]);
        const half = (y: number): number => 0.375 * (1 - (y - y0) / 0.95);
        if (s < 0) { b.use('#efe0bd', { vary: 0.02, snow: 0.1 }); b.face([[-0.37, y0, 0], [0.37, y0, 0], [0, 1.1, 0]]); return; }
        b.use(DARK, { snow: 0, vary: 0 }).face([[-0.2, y0, 0], [0.2, y0, 0], [0.09, 0.62, 0], [-0.09, 0.62, 0]]);
        both((q) => {
          const flap: Spot = (u, v) => { const y = y0 + v * 0.62; const [i, o] = [lerp(0.19, 0.02, v ** 1.3), half(y)]; const x = q > 0 ? lerp(i, o, u) : lerp(-o, -i, u); return [x, y, 0.012 + 0.03 * Math.sin((q > 0 ? 1 - u : u) * 2.4) * (1 - v)]; };
          cloth(b, flap, 3, 4, (i) => b.use(i % 2 ? '#e2cf9f' : '#efe0bd', { vary: 0.02, snow: 0.1 }));
          tinted(b); b.move(q * 0.16, 0.42, 0.045, () => b.ball(0.022, 0.03, 0.02, { detail: 0 }));
        });
        b.use('#efe0bd', { vary: 0.02, snow: 0.1 }).face([[-half(0.76), 0.76, 0.012], [half(0.76), 0.76, 0.012], [0, 1.1, 0.012]]);
        b.move(0, 0.83, 0.02, () => bronzeShield(b, 0.062, 9));
      })));
      // Une natte de jonc tout au pied, de chaque côté.
      both((s) => b.turn((s * Math.PI) / 2, () => b.move(0, 0, 0.4, () => weave(b, sheer(0.6, y0, y0 + 0.12), 9, 3, ['#b39a55', '#d9c67e'], 0.01))));
    }),
    roof: (b) => {
      turned(b, () => {
        for (const s of sheet) { cloth(b, s, 9, 6, (i, j) => (i % 4 === 1 || i % 4 === 3 ? team(b, 0.003) : b.use(j % 2 ? '#efe0bd' : '#e8d6ab', { vary: 0.015, snow: 0.8, sway: 0.003 }))); }
        b.use(OAKEN[1], { vary: 0.04, snow: 0.4 }).tube([[-0.38, 1.13, 0], [0.38, 1.13, 0]], 0.024, 6);
      });
      // Les planches de rive se croisent au faîte et finissent en têtes de héron.
      for (const z of [0.12, -0.48]) both((s) => {
        oaken(b); bar(b, [cx + s * 0.4, y0 + 0.01, z + s * 0.012], [cx - s * 0.075, 1.25, z + s * 0.012], 0.044, 0.026, [0, 0, 1]);
        b.move(cx - s * 0.085, 1.255, z + s * 0.012, () => b.turn(s > 0 ? Math.PI : 0, () => beak(b, 0.72)));
      });
      // Le mât de la barque, sa vergue, le fanion.
      oaken(b); b.tube([[cx, 1.0, -0.18], [cx, 1.42, -0.18]], [0.022, 0.016], 6);
      metal(b, RING); for (const y of [1.17, 1.36]) b.move(cx, y, -0.18, () => b.lathe([[0.02, 0], [0.028, 0.004], [0.028, 0.024], [0.02, 0.028]], 8));
      pennon(b, [cx, 1.38, -0.18], 0.34, 0.013, 0.34);
    },
    trade: (b) => {
      b.move(BUTT_X, 0.09, BUTT_Z, () => b.turn(-0.16, () => {
        both((s) => pole(b, [s * 0.19, -0.02, 0.07], [s * 0.035, 0.55, -0.05], 0.017, OAKEN[0], { around: 6 }));
        pole(b, [0, -0.02, -0.17], [0, 0.53, -0.055], 0.016, OAKEN[0], { around: 5 });
        b.move(0, 0.29, 0.05, () => b.pitch(-0.2, () => { bullseye(b, 0.2, { rim: () => metal(b, BRONZE), heart: () => metal(b, '#f0bd68') }); shafts(b, [[0.03, 0.02], [-0.1, 0.05], [0.09, -0.08]]); }));
      }));
      // La pirogue des éclaireurs : boucliers au plat-bord, lances debout.
      b.move(-0.42, 0.022, 0.4, () => b.turn(0.75, () => {
        canoe(b, 0.46, 0.14, 0.08, { band: true, sheer: 0.9 });
        for (const x of [-0.08, 0.06]) b.move(x, 0.075, 0.076, () => roundShield(b, 0.05));
        both((s) => { b.use('#c79a66', { vary: 0.04, snow: 0.2 }).tube([[-0.14, 0.05, s * 0.02], [0.04 + s * 0.02, 0.4, s * 0.03]], 0.008, 4); metal(b, '#f0bd68'); b.move(0.04 + s * 0.02, 0.39, s * 0.03, () => b.lathe([[0.006, 0], [0.018, 0.02], [0, 0.075]], 5, { smooth: false })); });
      }));
      // La petite cible de bronze, pendue au-dessus de l'eau.
      b.move(0.43, 0, -0.33, () => b.turn(0.3, () => {
        both((s) => pole(b, [s * 0.13, -0.2, 0], [s * 0.12, 0.42, 0], 0.016, OAKEN[1], { around: 5 }));
        pole(b, [-0.17, 0.39, 0], [0.17, 0.39, 0], 0.012, OAKEN[0], { around: 5, both: true });
        b.use(ROPE).tube([[-0.05, 0.39, 0], [0, 0.31, 0.005], [0.05, 0.39, 0]], 0.004, 3);
        b.move(0, 0.225, 0.01, () => bronzeShield(b, 0.092, 11));
      }));
    },
    decor: (b) => {
      b.move(0, y0, 0, () => {
        b.use('#a2764c', { vary: 0.03, snow: 0.5 }).move(0.1, 0, 0.13, () => b.lathe([[0.1, -0.02], [0.095, 0.012], [0, 0.014]], 10));
        firepit(b, 0.1, 0.13, 0.07);
        basket(b, -0.5, 0.05, 0.6, '#9fb8bf', 0, 7);
      });
      b.move(-0.54, y0, -0.2, () => b.turn(-1.2, () => {
        both((s) => pole(b, [s * 0.11, -0.1, 0], [s * 0.11, 0.3, 0], 0.013, OAKEN[0], { around: 5 }));
        pole(b, [-0.14, 0.27, 0.01], [0.14, 0.27, 0.01], 0.01, OAKEN[1], { around: 5, both: true });
        for (const x of [-0.05, 0.04]) b.move(x, 0.18, 0.035, () => bow(b, 0.3, x < 0 ? '#8d4f2c' : WOOD_PALE));
      }));
      rush(b, 0.61, -0.1, 1, 2); rush(b, -0.2, -0.65, 1.1, 2); rush(b, 0.18, 0.6, 0.85); rush(b, -0.63, -0.28, 0.9);
      pads(b, 0.32, 0.52, 3, '#f1a9bd'); pads(b, 0.24, 0.42, 2);
    },
  };
})();

/** Moyen Âge : la loge des fauconniers, ronde sur ses pilotis, son grand bonnet de chaume où niche la cigogne. */
const fowlersLodge = (plain: Craft): Craft => {
  const [cx, cz, y0, y1, r] = [-0.15, -0.17, 0.2, 0.6, 0.33];
  const plan = round(r, 10, TAU / 20);
  const face = r * Math.cos(TAU / 20);
  const roof = bonnet({ x: cx, z: cz, w: 1.0, d: 0.98, round: 0.47, low: 0.55, high: 1.42, ridge: 0.05, brows: [[0, 0.075, 0.11], [0.28, 0.06, 0.05], [0.72, 0.06, 0.05]], belly: 0.02 });
  return {
    seed: 4183,
    base: (b) => {
      basin(b, 3, shore(0.71, 2), 8);
      const legs = seq(7).map((_, k): Flat => { const p = polar((k + 0.5) / 8, 0.38); return [p[0] + cx, p[2] + cz]; });
      trestles(b, legs, 0.17, [[0, 1], [2, 3], [4, 5], [6, 7]], 0.055);
      boards(b, y0, cz - 0.46, cz + 0.46, disk(0.47, cx, cz), DECKS[3], 0.075, 0.036);
      bridge(b, [cx, y0 - 0.005, 0.26], [cx, 0.045, 0.69], 0.21, { tones: DECKS[3], beam: () => oak(b), rise: 0.07, rail: 0.13 });
      // Le ponton de la cible, et la planche qui y mène.
      trestles(b, [[0.3, 0.02], [0.6, 0.02], [0.3, 0.3], [0.58, 0.3]], 0.06, [], 0.045);
      boards(b, 0.085, -0.03, 0.35, () => [0.25, 0.64], DECKS[3], 0.064, 0.026);
      oak(b); bar(b, [0.2, 0.19, 0.0], [0.33, 0.09, 0.06], 0.12, 0.02, [0.4, 0, -0.9]);
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      b.use(LIMED, { vary: 0.02, snow: 0.2 }); loft(b, plan, [[0, y0], [0, y1]], false);
      const len = 2 * r * Math.sin(TAU / 20);
      for (let k = 0; k < 10; k++) b.turn((k * TAU) / 10, () => b.move(0, 0, face, () => {
        oak(b);
        b.move(len / 2, y0, -0.008, () => b.box(0.04, y1 - y0, 0.036, { bevel: 0 }));
        if (k) timber(b, -len / 2, y0 + 0.02, len / 2, y0 + 0.02, 0.036, 0.016);
        timber(b, -len / 2, y1 - 0.03, len / 2, y1 - 0.03, 0.036, 0.016);
        if (!k) return;
        if (k === 1 || k === 9 || k === 5) b.move(0, y0 + 0.14, 0.004, () => sash(b, 0.085, 0.14, { frame: OAK, lit: k !== 5, bars: [1, 1] }));
        else { timber(b, -len / 2 + 0.01, y0 + 0.04, len / 2 - 0.01, y1 - 0.05, 0.026, 0.012); timber(b, len / 2 - 0.01, y0 + 0.04, -len / 2 + 0.01, y1 - 0.05, 0.026, 0.013); }
      }));
      b.move(0, y0 + 0.012, face, () => roundDoor(b, 0.118, { frame: OAK, sill: DECKS[3][1], metal: '#4a4542', step: 0.08 }));
    }),
    roof: (b) => {
      combed(b, roof, { n: 34, rows: 7, thick: 0.078 });
      crest(b, roof, 18, { v0: 0.5, v1: 0.78, thick: 0.078, point: 0.12 });
      // Le nid : une roue de charrette, des branches, la cigogne.
      b.move(cx, 1.5, cz, () => {
        oak(b); b.tube([[0, -0.06, 0], [0, 0.06, 0]], 0.022, 6);
        b.use(OAK, { vary: 0.05, snow: 0.5 }).lathe([[0, 0.045], [0.13, 0.045], [0.135, 0.06], [0, 0.062]], 12);
        for (let k = 0; k < 20; k++) { const u = k / 20 + b.random() * 0.03; b.use(k % 3 ? '#8a6a44' : '#a98a5c', { vary: 0.12, snow: 0.7 }).tube([polar(u, 0.125, 0.065 + (k % 3) * 0.022), polar(u + 0.13, 0.13, 0.078 + (k % 3) * 0.022)], 0.012, 3); }
        b.use('#c9b073', { vary: 0.05, snow: 0.8 }).lathe([[0.12, 0.09], [0, 0.075]], 10);
        b.move(-0.02, 0.08, 0, () => b.turn(-0.5, () => stork(b, 0.95)));
      });
      pennon(b, [cx + 0.27, 1.0, cz - 0.12], 1.1, 0.014, 0.34);
    },
    trade: (b) => b.move(0, 0.06, 0, () => plain.trade(b)),
    decor: (b) => {
      // L'affût : des gerbes de roseau liées au garde-corps, les appelants de bois sur l'eau.
      for (const u of [0.3, 0.38, 0.62, 0.7]) b.move(cx, 0, cz, () => around(b, u, 0.45, y0, () => {
        for (let k = 0; k < 7; k++) b.use(k % 2 ? '#a9b35e' : '#d8c67f', { vary: 0.1, sway: 0.03, snow: 0.5 }).blade([(k - 3) * 0.024, -0.03, 0], [(k - 3) * 0.06, 1, 0.1 * ((k % 3) - 1)], 0.3 + (k % 3) * 0.05, 0.045, [0, 0, 1]);
        tinted(b); b.move(0, 0.13, 0, () => b.box(0.18, 0.022, 0.03, { bevel: 0 }));
      }));
      b.move(0.12, y0, 0.12, () => { b.use('#8a6236', { vary: 0.04, snow: 0.3 }).lathe([[0.04, 0], [0.048, 0.06], [0.04, 0.13]], 8); b.move(0, 0.06, 0, () => sheafOf(b, 6, 0.03, 0.2, (k) => (k % 2 ? cream(b) : team(b)))); });
      duck(b, 0.14, 0.42, 0.5, true, 0.9); duck(b, 0.27, 0.5, 0.2, false, 0.85); duck(b, 0.06, 0.55, 0.7, true, 0.8);
      b.use(ROPE, { snow: 0 }).tube([[0.14, LEVEL + 0.004, 0.42], [0.27, LEVEL + 0.004, 0.5], [0.4, LEVEL + 0.004, 0.42]], 0.004, 3);
      rush(b, 0.6, -0.2, 1.05, 2); rush(b, 0.2, -0.58, 1.1, 2); rush(b, -0.55, -0.42, 1, 2); rush(b, -0.6, 0.12, 0.85);
      pads(b, -0.38, 0.56, 3, '#fff0d8'); pads(b, 0.42, -0.38, 3);
    },
  };
};

/** Industrie : le stand de tir flottant, deux toits de zinc à jour sur un caisson rond, son ballon amarré à l'eau. */
const shootingPontoon = (plain: Craft): Craft => {
  const [cx, cz, y0, up] = [-0.15, -0.17, 0.14, 0.07];
  const skirt: Spot = (u, v) => { const k = clamp(v, -0.2, 1.1); return polar(u, lerp(0.5, 0.235, k), 0.6 + 0.24 * Math.max(0, k) ** 1.7); };
  const cap: Spot = (u, v) => { const k = clamp(v, -0.2, 1); return polar(u, 0.315 * (0.05 + 0.95 * Math.max(0, 1 - k) ** 1.25), 0.985 + 0.29 * k); };
  const n = 12;
  return {
    seed: 4185,
    base: (b) => {
      basin(b, 4, shore(0.71, 3), 8);
      b.move(cx, 0, cz, () => {
        b.use(RUST, { vary: 0.03, snow: 0.1 }).lathe([[0.44, -0.2], [0.455, 0.045], [0.458, 0.06]], 28);
        b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[0.458, 0.06], [0.458, 0.105]], 28);
        b.use(DRESSED, { vary: 0.02, snow: 0.7 }).lathe([[0.458, 0.105], [0.48, 0.11], [0.48, 0.134], [0.455, 0.14], [0, 0.141]], 28);
        metal(b, '#6d8583'); for (let k = 0; k < 28; k++) b.turn(((k + 0.5) / 28) * TAU, () => rivets(b, [-0.025, 0.083, 0.456], [0.025, 0.083, 0.456], 2, [0, 0, 1], 0.009));
        const rail = (u0: number, u1: number, m: number): void => railing(b, seq(m).map((f) => polar(lerp(u0, u1, f), 0.45, y0)), 0.12);
        rail(0.055, 0.17, 3); rail(0.3, 0.945, 14);
      });
      bridge(b, [cx, y0 - 0.005, 0.28], [cx, 0.05, 0.69], 0.21, { tones: DECKS[4], beam: () => iron(b), rail: 0.12, step: 0.05 });
      // Le ponton de la cible.
      screws(b, [[0.3, 0.03], [0.6, 0.03], [0.3, 0.29], [0.6, 0.29]], 0.06, 0.018);
      boards(b, up + 0.004, 0.0, 0.33, () => [0.25, 0.65], DECKS[4], 0.055, 0.022);
      b.use('#8b8378', { vary: 0.05, snow: 0.8 }); bar(b, [0.27, 0.135, 0.04], [0.32, 0.08, 0.08], 0.11, 0.02, [0.4, 0, -0.9]);
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      const r = 0.365;
      // Une galerie de fonte et de verre : allège rivetée, grandes vitres, colonnettes.
      b.use(PLATE, { vary: 0.02, snow: 0.2 }).lathe([[r, y0], [r, 0.29]], n);
      b.use(DRESSED, { vary: 0.02, snow: 0.4 }).lathe([[r, 0.285], [r + 0.016, 0.292], [r + 0.016, 0.31], [r - 0.004, 0.314]], n);
      const glass = arc(r - 0.008, 0.31, r - 0.008, 0.6);
      strip(b, glass, n, 1, (i) => lit(b, i % 4 === 1 ? LAMP : GLASS, i % 4 === 1 ? 2 : 1));
      for (let k = 0; k < n; k++) {
        iron(b); b.tube([polar(k / n, r + 0.004, y0), polar(k / n, r + 0.004, 0.62)], 0.014, 5);
        b.tube([polar(k / n, r + 0.004, 0.5), polar(k / n, r + 0.075, 0.6)], 0.008, 3);
        b.use(SHELLAC, { vary: 0.01, snow: 0.2 });
        const m = (k + 0.5) / n;
        const q = r * Math.cos(TAU / 2 / n) + 0.002;
        b.tube([polar(m, q, 0.31), polar(m, q, 0.6)], 0.006, 3);
        b.tube([polar(k / n, r, 0.5), polar((k + 1) / n, r, 0.5)], 0.006, 3);
        if (k !== 0 && k !== n - 1) { metal(b, '#6d8583'); b.turn(m * TAU, () => rivets(b, [-0.06, 0.262, q], [0.06, 0.262, q], 4, [0, 0, 1], 0.008)); }
      }
      b.move(0, y0 + 0.01, r - 0.004, () => { b.use(PLATE, { vary: 0.02, snow: 0.2 }); plate(b, arch(0.32, 0.34, 8), 0.02); b.move(0, 0, 0.02, () => roundDoor(b, 0.118, { frame: DRESSED, sill: DRESSED, metal: BRASS, step: 0.07 })); });
      // Le lanterneau, entre les deux toits.
      b.use(DRESSED, { vary: 0.02, snow: 0.3 }).lathe([[0.232, 0.82], [0.232, 0.87]], n);
      strip(b, arc(0.226, 0.87, 0.226, 0.99), n, 1, (i) => lit(b, i % 3 ? GLASS : LAMP, i % 3 ? 1 : 2));
      iron(b); for (let k = 0; k < n; k++) b.tube([polar(k / n, 0.23, 0.84), polar(k / n, 0.23, 1.0)], 0.009, 4);
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      seamed(b, skirt, 18, 4, { closed: true, paint: banded(b, 1, 1) });
      seamed(b, cap, 12, 5, { closed: true, paint: (i, j) => (j < 2 ? (i % 2 ? cream(b, 0) : team(b, 0)) : void b.use(ZINC[(i + j) % 3], { vary: 0.03, snow: 0.9 })) });
      metal(b, '#c9803f'); b.move(0, 1.25, 0, () => b.lathe([[0.03, -0.02], [0.016, 0.03], [0.04, 0.07], [0.046, 0.1], [0.03, 0.13], [0.01, 0.16], [0, 0.2]], 10));
      pennon(b, [0, 1.38, 0], 0.44, 0.012, 0.34);
    }),
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      b.move(-0.45, 0.022, 0.37, () => b.turn(0.85, () => { canoe(b, 0.4, 0.16, 0.085, { out: '#3f6a6c', inside: '#a98a5e', rim: DRESSED, blunt: true, band: true }); both((s) => paddle(b, [-0.1, 0.09, s * 0.03], [0.05, 0.1, s * 0.14])); }));
      b.move(cx, 0, cz, () => around(b, -0.24, 0.465, y0 + 0.06, () => lifebuoy(b, 0.05)));
      gaslight(b, 0.18, 0.17, 0.33);
      rush(b, 0.62, -0.18, 0.9); rush(b, 0.06, -0.66, 1, 2); rush(b, -0.6, -0.35, 1, 2); rush(b, 0.12, 0.62, 0.75);
      pads(b, 0.62, 0.3, 2); pads(b, -0.62, 0.1, 3, '#f7d774');
    },
  };
};

/** Atome : la caravane amphibie sur ses deux boudins, son hélice dans le dos, un parasol géant et le canard gonflable. */
const amphibian = (plain: Craft): Craft => {
  const [x0, z0, yaw, up] = [-0.17, 0.105, 0.1, 0.12];
  const float = (b: Builder, draw: () => void): void => void b.move(x0, 0, z0, () => b.turn(yaw, draw));
  const [px, pz] = [-0.1, -0.33];
  const lobes = 9;
  const shade: Spot = (u, v) => { const k = clamp(v, 0, 1); const r = 0.47 * Math.cos(k * Math.PI * 0.5) ** 0.85; const dip = 0.05 * (1 - Math.abs(Math.sin(u * lobes * Math.PI))) * (1 - k); return [Math.sin(u * TAU) * r, 1.02 - dip + 0.4 * Math.sin(k * Math.PI * 0.5) ** 1.1, Math.cos(u * TAU) * r]; };
  return {
    seed: 4187,
    base: (b) => {
      basin(b, 5, shore(0.71, 1), 9);
      float(b, () => {
        tubes(b, 0.86, 0.088, 0.2, 0.062, PINK);
        b.use(SHELLAC, { vary: 0.01, snow: 0.7 }); loft(b, oblong(0.74, 0.5, 0.08, 3), [[-0.02, 0.115], [0.006, 0.125], [0.006, 0.15], [-0.01, 0.156]]);
        handrail(b, [[-0.35, 0.155, 0.06], [-0.35, 0.155, 0.22], [-0.12, 0.155, 0.235]], 0.12);
        handrail(b, [[0.16, 0.155, 0.235], [0.35, 0.155, 0.22], [0.35, 0.155, 0.02]], 0.12);
      });
      bridge(b, [-0.12, 0.145, 0.34], [-0.12, 0.055, 0.69], 0.2, { tones: DECKS[5], beam: () => white(b), step: 0.05 });
      // Les flotteurs de la cible, de l'antenne et du parasol.
      b.move(BUTT_X, 0, BUTT_Z, () => floatbox(b, 0.44, 0.38, 0.09, LEMON, { r: 0.12 }));
      for (const [x, z, r, c] of [[0.36, -0.37, 0.12, POOL], [px, pz, 0.15, MINT]] as const) b.move(x, 0, z, () => { donut(b, r, 0.052, 0.05, 16, 6, (i) => (i % 4 ? b.use(c, { vary: 0.005, snow: 0.6 }) : white(b))); b.use(SHELLAC, { vary: 0, snow: 0.7 }).lathe([[r, 0.07], [r * 0.9, 0.09], [0, 0.092]], 14); });
    },
    walls: (b) => {
      b.move(0, up, 0, () => plain.walls(b));
      // L'hélice en cage, ses deux dérives, à l'arrière.
      float(b, () => b.move(-0.46, 0.355, 0, () => {
        metal(b, CHROME);
        b.turn(Math.PI / 2, () => {
          b.pitch(Math.PI / 2, () => { for (const y of [-0.035, 0.035]) b.lathe([[0.168, y - 0.008], [0.182, y - 0.008], [0.182, y + 0.008], [0.168, y + 0.008], [0.168, y - 0.008]], 18); });
          for (let k = 0; k < 6; k++) b.roll((k * Math.PI) / 6, () => { for (const z of [-0.035, 0.035]) b.move(0, 0, z, () => b.box(0.006, 0.35, 0.006, { bevel: 0, middle: true })); });
          b.use(MUSTARD, { vary: 0, snow: 0.2 }); for (let k = 0; k < 3; k++) b.roll((k * TAU) / 3 + 0.4, () => b.slab([[-0.018, 0], [0.018, 0], [0.036, 0.12], [0.01, 0.155], [-0.02, 0.13]], 0.012));
          tinted(b); b.move(0, 0, 0.02, () => b.ball(0.036, 0.036, 0.036, { detail: 1 }));
        });
        metal(b, CHROME); both((s) => b.tube([[0.1, -0.2, s * 0.1], [0, -0.15, s * 0.1]], 0.01, 4));
        both((s) => { tinted(b); b.move(-0.075, -0.14, s * 0.075, () => b.box(0.075, 0.26, 0.01, { bevel: 0 })); });
        white(b); b.tube([[0.16, -0.05, 0], [0.02, 0, 0]], 0.03, 6);
      }));
    },
    roof: (b) => b.move(px, 0, pz, () => {
      white(b); b.tube([[0, 0.08, 0], [0, 1.46, 0]], 0.014, 6);
      for (let i = 0; i < lobes * 2; i++) for (let j = 0; j < 4; j++) {
        const at = (p: number, q: number, low = 0): Vec3 => { const [x, y, z] = shade(p / (lobes * 2), q / 4); return [x, y - low, z]; };
        const quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        const paint = (): void => void ((i >> 1) % 3 === 0 ? team(b, 0.003) : (i >> 1) % 3 === 1 ? cream(b, 0.003) : b.use(POOL, { vary: 0, snow: 0.8, sway: 0.003 }));
        paint(); b.face(quad);
        b.use('#f4e7cd', { vary: 0, snow: 0 }).face([at(i, j + 1, 0.012), at(i + 1, j + 1, 0.012), at(i + 1, j, 0.012), at(i, j, 0.012)]);
        // Le volant qui pend au bord.
        if (!j) { const m = at(i + 0.5, 0, 0.085); paint(); b.face([at(i, 0, 0.05), m, at(i + 1, 0, 0.05), at(i + 1, 0), at(i, 0)]); paint(); b.face([at(i, 0), at(i + 1, 0), at(i + 1, 0, 0.05), m, at(i, 0, 0.05)]); }
      }
      b.use(MUSTARD, { vary: 0, snow: 0.3 }).move(0, 1.43, 0, () => b.ball(0.036, 0.03, 0.036, { detail: 1 }));
      pennon(b, [0, 1.42, 0], 0.4, 0.01, 0.34);
      b.move(0, 1.88, 0, () => starburst(b, 0.075, 12));
    }),
    trade: (b) => b.move(0, 0.07, 0, () => plain.trade(b)),
    decor: (b) => {
      // Le canard gonflable.
      b.move(-0.44, 0.05, 0.42, () => b.turn(-0.5, () => {
        b.use('#ffd75a', { vary: 0.005, snow: 0.4 }); donut(b, 0.085, 0.05, 0.02, 14, 6, () => undefined);
        b.tube([[0.08, 0.03, 0], [0.1, 0.12, 0]], [0.045, 0.035], 7); b.move(0.105, 0.155, 0, () => b.ball(0.052, 0.05, 0.05, { detail: 1 }));
        b.tube([[-0.1, 0.03, 0], [-0.16, 0.09, 0]], [0.04, 0.008], 6);
        b.use('#f0803c', { vary: 0, snow: 0 }).move(0.162, 0.148, 0, () => b.box(0.05, 0.016, 0.05, { bevel: 0, middle: true }));
        both((s) => b.use('#2a1c16', { snow: 0 }).move(0.135, 0.17, s * 0.036, () => b.ball(0.009, 0.011, 0.007, { detail: 0 })));
      }));
      b.move(0.2, LEVEL, 0.52, () => b.turn(0.25, () => airboat(b, POOL, 0.8)));
      agave(b, 0.18, 0.16, 0.05, 0.075, 8);
      rush(b, 0.62, -0.13, 0.85); rush(b, 0.1, -0.64, 0.95, 2); rush(b, -0.55, -0.35, 1, 2);
      pads(b, 0.6, 0.38, 2, '#f7a8b8'); pads(b, -0.4, -0.5, 3);
    },
  };
};

/** Étoiles : une feuille de lotus géante roulée en cornet, la pointe recourbée d'où perle l'eau, ses drones sur leur arbre. */
const leafTent = (plain: Craft): Craft => {
  const [cx, cz, y0] = [-0.15, -0.17, 0.075];
  const leaf: Spot = (u, v) => {
    const k = clamp(v, 0, 1);
    const open = 0.112 * Math.max(0, 1 - k * 1.5) ** 0.9 + 0.003;
    const a = (open + u * (1 - 2 * open)) * TAU;
    const lip = Math.exp(-((Math.min(u, 1 - u) / 0.07) ** 2)) * (1 - k);
    const hem = Math.max(0, 1 - k * 3.4);
    const r = (0.385 * (1 - k) ** 0.82 + 0.014) * (1 + 0.24 * lip) + hem ** 2 * (0.05 + 0.028 * Math.sin(u * 7 * TAU));
    const curl = Math.max(0, k - 0.72) / 0.28;
    return [Math.sin(a) * r + 0.17 * curl ** 1.6, y0 + 1.24 * k - 0.06 * curl ** 3 * 2.2 + hem ** 2 * 0.03 * Math.cos(u * 7 * TAU), Math.cos(a) * r + 0.1 * curl ** 1.6];
  };
  return {
    seed: 4189,
    base: (b) => {
      basin(b, 6, shore(0.71, 2), 9);
      b.move(cx, 0, cz, () => lily(b, 0.485, 0.066, { n: 28, notch: 0.6, veins: 7 }));
      b.move(BUTT_X, 0, BUTT_Z, () => lily(b, 0.215, 0.052, { n: 18, rim: 0.03, veins: 0, notch: 0.4, tone: CELADON[1] }));
      b.move(0.34, 0, -0.33, () => lily(b, 0.19, 0.046, { n: 16, rim: 0.028, veins: 0, notch: 0.15, tone: CELADON[2] }));
      ceramic(b);
      for (const [z, y, q] of [[0.4, 0.075, 0.12], [0.55, 0.058, 0.095], [0.665, 0.05, 0.07]]) b.move(cx, y, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[q * 0.7, -0.05], [q, -0.01], [q, 0], [0, 0.002]], 14); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[q, -0.008], [q * 1.05, 0], [q * 0.97, 0.004]], 14); });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      // Dedans : un sol de miel, une lampe.
      honey(b); b.lathe([[0.36, y0 - 0.01], [0.355, y0 + 0.012], [0, y0 + 0.014]], 20);
      b.use('#f9d9a0', { glow: 2, vary: 0, snow: 0 }).lathe([[0.2, y0 + 0.02], [0.19, 0.42], [0.06, 0.62]], 12);
      b.move(0, y0 + 0.01, 0.245, () => { ceramic(b); b.move(0, 0, -0.05, () => b.slab(arch(0.34, 0.36, 10), 0.05)); b.move(0, 0.01, -0.02, () => roundDoor(b, 0.122, { frame: HONEY, sill: CELADON[1], metal: GOLD, deep: 0.03, step: 0.1 })); });
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      shell(b, leaf, 22, 10, 0.014, (i, j) => (j === 4 || j === 5 ? (i % 2 ? cream(b, 0) : team(b, 0)) : void b.use(mix('#8ecf9d', '#d6edc4', clamp(j / 10 + (i % 2) * 0.12, 0, 1)), { vary: 0.015, snow: 0.8 })), () => b.use(BLUSHED, { vary: 0.01, snow: 0 }), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
      b.use('#f0f7d8', { glow: 1, vary: 0, snow: 0.4 });
      for (let k = 1; k < 8; k++) b.tube([0.04, 0.2, 0.38, 0.56, 0.74, 0.9].map((v) => over(leaf, k / 8, v, 0.004)), [0.01, 0.009, 0.008, 0.007, 0.006, 0.003], 3);
      // La goutte au bout de la pointe.
      const tip = leaf(0.5, 1);
      b.move(tip[0] + 0.012, tip[1] - 0.05, tip[2] + 0.008, () => { b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube([[-0.005, 0.05, 0], [0, 0.03, 0]], 0.008, 5); pearl(b, 0.036); });
      b.move(0, 0.72, 0, () => halo(b, 0.31, 0.03, 18, false));
      pennon(b, [-0.02, 1.12, -0.03], 0.72, 0.01, 0.34);
    }),
    trade: (b) => b.move(0, 0.045, 0, () => plain.trade(b)),
    decor: (b) => {
      bellflower(b, -0.62, 0.02, 0.44, [0.02, 0.07], 0.75);
      carp(b, 0.2, 0.5, 0.6, 1, '#ffb27a'); carp(b, -0.5, 0.4, 2.2, 0.9, '#ffb27a');
      rush(b, -0.05, -0.65, 0.95, 2); rush(b, 0.6, -0.12, 0.8); pads(b, -0.42, 0.5, 2, BLUSHED);
    },
  };
};

// ================================================================ casernes

/** Un boudin gonflable en arc de cercle, ses coutures, ses bouts ronds. */
function boudin(b: Builder, r: number, t: number, y: number, u0: number, u1: number, n: number, paint: (i: number) => void, m = 7): void {
  const at = (i: number, j: number): Vec3 => { const c = (j / m) * TAU; return polar(lerp(u0, u1, i / n), r + Math.cos(c) * t, y + Math.sin(c) * t); };
  for (let i = 0; i < n; i++) { paint(i); for (let j = 0; j < m; j++) b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); }
  for (const [u, i] of [[u0, 0], [u1, n - 1]]) { paint(i); b.move(...polar(u, r, y), () => b.ball(t * 0.98, t * 0.98, t * 0.98, { detail: 1 })); }
}

/** Bronze : une palissade de pieux plantée dans l'eau, la halle de roseau au fond, une cour-ponton où l'on se bat au-dessus d'une mare. */
const reedFort = (plain: Craft): Craft => {
  const up = 0.045;
  const y0 = 0.085;
  const [hz, w, d, y1] = [-0.41, 0.84, 0.34, 0.5];
  const h: Hull = { half: 0.245, long: 0.45, low: 0.47, high: 1.0, sweep: 0.12, over: 0.05 };
  const tall = (u: number): number => { const a = Math.min(u, 1 - u); return a < 0.17 ? 0.25 : a < 0.21 ? lerp(0.25, 0.5, (a - 0.17) / 0.04) : 0.5 + 0.03 * Math.sin(u * 40); };
  return {
    seed: 4191,
    base: (b) => {
      basin(b, 2, shore(0.93), 11);
      ringway(b, 0.33, 0.7, y0, 32, DECKS[2]);
      oaks(b, seq(7).map((_, k): Flat => { const p = polar((k + 0.5) / 8, 0.335); return [p[0], p[2]]; }), 0.15, 0.028);
      b.use(ROPE, { vary: 0.04, snow: 0.3 }); for (let k = 0; k < 8; k++) if (k !== 7) b.tube([0, 0.5, 1].map((f) => polar((k + 0.5 + f) / 8, 0.335 - (f === 0.5 ? 0.025 : 0), 0.13 - (f === 0.5 ? 0.035 : 0))), 0.008, 3);
      boards(b, y0, 0.68, 0.86, () => [-0.2, 0.2], DECKS[2], 0.06);
      oaken(b); bar(b, [0, y0 - 0.012, 0.85], [0, 0.05, 0.95], 0.26, 0.022, [1, 0, 0]);
    },
    walls: (b) => {
      // La palissade, ses pointes fraîches, deux liens de bronze.
      const n = 42;
      for (let k = 0; k < n; k++) {
        const u = lerp(0.068, 0.932, (k + 0.5) / n);
        const top = tall(u) + b.random() * 0.03;
        b.move(...polar(u, 0.725), () => { b.use(OAKEN[k % 3], { vary: 0.1, snow: 0.3 }).lathe([[0.048, -0.3], [0.045, top - 0.075]], 6, { smooth: false, spin: k }); b.use('#cba272', { vary: 0.08, snow: 0.7 }).lathe([[0.045, top - 0.075], [0, top]], 6, { smooth: false, spin: k }); });
      }
      metal(b, RING);
      strip(b, arc(0.774, 0.36, 0.774, 0.392, 0.215, 0.785), 26); strip(b, arc(0.774, 0.12, 0.774, 0.15, 0.07, 0.93), 38);
      strip(b, arc(0.676, 0.36, 0.676, 0.392, 0.785, 0.215), 26);
      for (const u of [0.115, 0.165, 0.28, 0.42, 0.58, 0.72, 0.835, 0.885]) around(b, u, 0.782, u < 0.2 || u > 0.8 ? 0.155 : 0.27, () => roundShield(b, 0.075));
      // La halle : natte, piliers liés, la grande baie noire.
      b.move(0, 0, hz, () => {
        b.use(LIME, { vary: 0.02, snow: 0.2 }); loft(b, oblong(w, d, 0.03), [[0, y0], [0, y1]], false);
        walls(b, w, d, (len, side) => {
          if (side === 2) return;
          if (side) weave(b, sheer(len - 0.04, y0, y0 + 0.2), Math.round(len * 16), 4, ['#b39a55', '#d9c67e'], 0.01);
          else { both((s) => b.move(s * 0.28, 0, 0, () => weave(b, sheer(0.24, y0, y0 + 0.2), 5, 4, ['#b39a55', '#d9c67e'], 0.01))); b.use(DARK, { snow: 0, vary: 0 }); b.move(0, y0, 0.004, () => plate(b, box(0.26, 0.36), 0.004)); }
          b.use('#7b5b38', { vary: 0.04, snow: 0.2 }); timber(b, -len / 2, y1 - 0.02, len / 2, y1 - 0.02, 0.04, 0.02);
        });
        both((s) => mast(b, s * 0.17, d / 2 + 0.05, y0, 0.43, 0.034));
        b.turn(Math.PI / 2, () => both((s) => reedwall(b, h, s * 0.4, 0.46, 7)));
      });
    },
    roof: (b) => b.move(0, 0, hz, () => {
      b.turn(Math.PI / 2, () => {
        const tip = reeded(b, h, { rows: 3, ribs: [-0.95, 0.95], keel: 0.045, horn: 0.12, foot: 0.44, width: 0.13 });
        both((s) => frieze(b, flank(h, s), 0.6, 0.86, 11, 0.088, 0.08));
        both((s) => b.move(0, tip[1] - 0.015, s * tip[2], () => b.turn(s > 0 ? -Math.PI / 2 : Math.PI / 2, () => beak(b, 0.8))));
      });
      awning(b, 0.42, [0.62, 0.2], [0.53, 0.36], 7, 1.04, 0.015);
      oaken(b); both((s) => b.tube([[s * 0.2, y0, 0.33], [s * 0.205, 0.53, 0.35]], 0.015, 5));
      b.move(0, 0.72, 0.255, () => b.pitch(-0.35, () => bronzeShield(b, 0.105, 13)));
    }),
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      // Le râtelier de lances, deux torchères, une pirogue contre la palissade.
      b.move(0.45, y0, 0.34, () => b.turn(-0.95, () => {
        both((s) => pole(b, [s * 0.13, -0.05, 0], [s * 0.13, 0.3, 0], 0.015, OAKEN[0], { around: 5 }));
        pole(b, [-0.16, 0.28, 0], [0.16, 0.28, 0], 0.012, OAKEN[1], { both: true, around: 5 });
        for (let k = 0; k < 4; k++) { const x = -0.09 + k * 0.06; b.use(WOOD_PALE, { vary: 0.05, snow: 0.2 }).tube([[x, 0, 0.09], [x, 0.44 + (k % 2) * 0.04, -0.05]], 0.0085, 4); metal(b, '#f0bd68'); b.move(x, 0.43 + (k % 2) * 0.04, -0.047, () => b.pitch(-0.3, () => b.lathe([[0.007, 0], [0.02, 0.022], [0, 0.085]], 5, { smooth: false }))); }
      }));
      both((s) => b.move(s * 0.4, 0, 0.8, () => { oaken(b); b.lathe([[0.024, -0.2], [0.018, 0.2]], 6); metal(b, BRONZE); b.lathe([[0.014, 0.19], [0.045, 0.225], [0.05, 0.245], [0.036, 0.24]], 9); lit(b, '#ff9a3c'); b.lathe([[0.034, 0.235], [0.02, 0.28], [0, 0.32]], 6, { smooth: false }); }));
      rush(b, 0.82, 0.12, 0.9, 2); rush(b, -0.83, -0.1, 1, 2); rush(b, -0.5, -0.7, 1.1, 2); rush(b, 0.55, -0.66, 1); rush(b, -0.72, 0.42, 0.85);
      pads(b, 0.66, 0.54, 3, '#f1a9bd'); pads(b, -0.1, 0.2, 2); pads(b, 0.08, -0.1, 3, '#fff0d8'); carp(b, 0.05, 0.22, 0.6, 1);
    },
  };
};

/** Moyen Âge : le châtelet des eaux ; un chemin de ronde sous chaume, sur pilotis, le logis et la guette à colombages. */
const mereKeep = (plain: Craft): Craft => {
  const [cz, r, up, y0, u0, u1] = [-0.055, 0.69, 0.035, 0.09, 0.088, 0.912];
  const [ax, az, w, d, y1] = [-0.14, -0.385, 0.5, 0.25, 0.5];
  const [tx, tz, tw, top] = [0.32, -0.4, 0.23, 1.06];
  const hall = bonnet({ x: ax, z: az, w: 0.74, d: 0.5, round: 0.16, low: 0.47, high: 0.98, ridge: 0.16, brows: [[0, 0.05, 0.07]], belly: 0.035 });
  const hood = bonnet({ x: tx, z: tz, w: 0.5, d: 0.5, round: 0.17, low: 1.2, high: 1.68, ridge: 0.04, belly: 0.04 });
  return {
    seed: 4193,
    base: (b) => {
      basin(b, 3, shore(0.93, 2), 11);
      boards(b, y0, cz - 0.66, cz + 0.68, disk(0.68, 0, cz), DECKS[3], 0.095, 0.03);
      b.move(0, 0, cz, () => {
        // Les pilotis et leurs jambes de force, tout autour.
        for (let k = 0; k < 13; k++) { const u = lerp(u0 + 0.01, u1 - 0.01, k / 12); around(b, u, 0, 0, () => { oak(b); b.tube([[0, -0.3, r - 0.02], [0, 0.12, r - 0.02]], 0.03, 5); bar(b, [0, -0.02, r + 0.13], [0, 0.27, r + 0.004], 0.03, 0.03, [1, 0, 0]); b.use(ASHLAR[1], { vary: 0.06, snow: 0.4 }).move(0, 0, r + 0.12, () => b.lathe([[0.04, -0.2], [0.036, 0.05], [0, 0.056]], 6, { smooth: false })); }); }
      });
    },
    walls: (b) => {
      b.move(0, 0, cz, () => {
        // Dehors, des planches debout ; dedans, un torchis à colombages.
        const n = 36;
        strip(b, arc(r + 0.004, 0.075, r + 0.004, 0.4, u0, u1), n, 1, (i) => b.use(['#8d6a44', '#a37d50', '#7c5c3a'][(i * 2) % 3], { vary: 0.08, snow: 0.2 }));
        b.use(LIMED, { vary: 0.02, snow: 0.1 }); strip(b, arc(r - 0.045, y0, r - 0.045, 0.4, u1, u0), n);
        oak(b);
        for (let k = 0; k <= 16; k++) around(b, lerp(u0 + 0.002, u1 - 0.002, k / 16), r - 0.05, y0, () => b.box(0.028, 0.3, 0.02, { bevel: 0 }));
        for (const y of [0.13, 0.33]) b.tube(seq(18).map((f) => polar(lerp(u0, u1, f), r + 0.008, y)), 0.014, 3);
        for (const u of [0.15, 0.24, 0.76, 0.85]) around(b, u, r + 0.012, 0.235, () => roundShield(b, 0.07));
      });
      // Le logis.
      b.move(ax, 0, az, () => {
        b.use(LIMED, { vary: 0.02, snow: 0.2 }); loft(b, oblong(w, d), [[0, y0], [0, y1 + 0.04]], false);
        walls(b, w, d, (len, side) => { if (side !== 2) framed(b, len, y0, y1 + 0.03, side % 2 ? 2 : 5, { t: 0.03, brace: 'ends', skip: side ? [] : [2] }); });
        b.use(DARK, { snow: 0, vary: 0 }); b.move(0, y0, d / 2 + 0.004, () => plate(b, arch(0.12, 0.2), 0.006));
        for (const x of [-0.105, 0.105]) b.move(x, y0 + 0.17, d / 2 + 0.004, () => sash(b, 0.075, 0.11, { frame: OAK, lit: x < 0, bars: [1, 1] }));
      });
      // La guette : quatre poteaux d'angle, la chambre en encorbellement.
      b.move(tx, 0, tz, () => {
        b.use(LIMED, { vary: 0.02, snow: 0.2 }); loft(b, oblong(tw, tw), [[0, y0], [0, top]], false);
        walls(b, tw, tw, (len, side) => {
          if (side === 2) return;
          [y0, 0.42, 0.74, top].forEach((y, k, all) => { if (k) framed(b, len, all[k - 1], y, 1, { t: 0.03, brace: 'cross' }); });
        });
        b.use(OAK, { vary: 0.04, snow: 0.3 }); loft(b, oblong(0.3, 0.3), [[-0.03, top - 0.04], [0, top], [0, top + 0.03]]);
        walls(b, 0.3, 0.3, (len) => {
          for (let k = 0; k < 4; k++) { const [x, l] = [((k + 0.5) / 4 - 0.5) * len, len / 4 - 0.004]; b.use(k % 2 ? '#8d6a44' : '#a37d50', { vary: 0.08, snow: 0.2 }); plate(b, [[x - l / 2, top - 0.02], [x, top - 0.06], [x + l / 2, top - 0.02], [x + l / 2, top + 0.09], [x - l / 2, top + 0.09]], 0.012); }
          oak(b); both((s) => b.move(s * (len / 2 - 0.01), top + 0.02, -0.01, () => b.box(0.028, 0.2, 0.028, { bevel: 0 })));
        });
      });
    },
    roof: (b) => {
      b.move(0, 0, cz, () => {
        // Le chaume du chemin de ronde : un pan dehors, un pan dedans.
        const [out, inn] = [arc(r + 0.1, 0.355, r - 0.025, 0.505, u0, u1), arc(r - 0.15, 0.355, r - 0.025, 0.505, u1, u0)];
        combed(b, out, { n: 26, rows: 2, thick: 0.05 }); combed(b, inn, { n: 26, rows: 2, thick: 0.05 });
        b.use('#e6d594', { vary: 0.05, snow: 0.9 }).tube(seq(22).map((f) => polar(lerp(u0 - 0.002, u1 + 0.002, f), r - 0.025, 0.55)), 0.03, 5);
        for (const u of [u0, u1]) around(b, u, 0, 0, () => { oak(b); b.tube([[0, 0.37, r + 0.1], [0, 0.55, r - 0.025], [0, 0.37, r - 0.15]], 0.022, 4); });
      });
      combed(b, hall, { n: 26, rows: 4, thick: 0.065 }); crest(b, hall, 16, { thick: 0.065, point: 0.12 });
      both((s) => swans(b, ax + s * 0.14, 1.01, az, 0.6));
      combed(b, hood, { n: 20, rows: 3, thick: 0.055 }); crest(b, hood, 12, { v0: 0.5, v1: 0.8, thick: 0.055, point: 0.14 });
      pennon(b, [tx, 1.7, tz], 0.34, 0.01, 0.28);
      // Les deux tours de la porte ont leur bonnet.
      both((s) => b.move(s * 0.26, 0, 0.6, () => {
        const cap = crown({ rx: 0.19, low: 0.535, high: 0.86, belly: 0.09 });
        thatch(b, cap, { rows: 2, width: 0.13, thick: 0.03, low: STRAW3.low, high: STRAW3.high }); frieze(b, cap, 0.48, 0.74, 8, 0.088, 0.12);
        b.use('#e6d594', { vary: 0.04, snow: 0.8 }).move(0, 0.85, 0, () => b.lathe([[0.05, -0.02], [0.03, 0.03], [0.042, 0.055], [0, 0.075]], 7));
      }));
    },
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      duck(b, 0.36, 0.76, 0.4, true, 0.95); duck(b, 0.47, 0.71, 0.1, false, 0.8);
      rush(b, 0.8, 0.22, 1, 2); rush(b, -0.82, 0.05, 1, 2); rush(b, -0.6, -0.66, 1.1, 2); rush(b, 0.62, -0.62, 1.1, 2);
      pads(b, -0.45, 0.72, 3, '#fff0d8'); pads(b, 0.68, 0.5, 3);
      b.move(0.43, y0, 0.12, () => b.turn(-0.9, () => {
        oak(b); both((s) => b.tube([[s * 0.13, 0, 0], [s * 0.13, 0.17, 0]], 0.012, 5)); b.tube([[-0.16, 0.15, 0], [0.16, 0.15, 0]], 0.011, 5);
        for (let k = 0; k < 4; k++) b.move(-0.08 + k * 0.053, 0, 0.06, () => b.pitch(-0.32, () => { b.use('#dcb27c', { vary: 0.06 }).slab([[-0.011, 0.02], [0, 0], [0.011, 0.02], [0.011, 0.17], [-0.011, 0.17]], 0.008); b.use(OAK).slab([[-0.03, 0.17], [0.03, 0.17], [0.03, 0.184], [-0.03, 0.184]], 0.012); }));
      }));
    },
  };
};

/** Industrie : la caserne des joutes ; un ponton riveté en couronne, le quartier sous zinc, deux barques lancées dans le bassin. */
const joustingYard = (plain: Craft): Craft => {
  const [up, y0, hz, w, d, y1] = [0.075, 0.12, -0.5, 1.0, 0.3, 0.56];
  const roof = tunnel(w + 0.08, d + 0.1, y1 - 0.01, 0.84, 0.85);
  const boat = (b: Builder, x: number, z: number, yaw: number, own: boolean): void => void b.move(x, 0.015, z, () => b.turn(yaw, () => {
    canoe(b, 0.42, 0.13, 0.075, { out: own ? '#3f6a6c' : '#8a4e36', inside: '#a98a5e', rim: DRESSED, blunt: true });
    // L'échelle du jouteur, son plateau, son pavois et sa lance.
    b.use('#a8794c', { vary: 0.05, snow: 0.3 }); both((s) => { b.tube([[-0.06, 0.05, s * 0.035], [-0.23, 0.2, s * 0.035]], 0.009, 4); });
    b.move(-0.235, 0.2, 0, () => b.box(0.12, 0.014, 0.11, { bevel: 0 }));
    b.use(WOOD_PALE, { vary: 0.03, snow: 0.2 }).tube([[-0.24, 0.31, 0.03], [0.16, 0.24, 0.03]], 0.0085, 5);
    metal(b, BRASS); b.move(0.165, 0.239, 0.03, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
    iron(b); b.tube([[-0.22, 0.21, 0], [-0.2, 0.34, 0]], 0.008, 4);
    b.move(-0.19, 0.29, 0, () => b.turn(Math.PI / 2, () => { if (own) tinted(b); else cream(b, 0); plate(b, [[-0.045, -0.05], [0.045, -0.05], [0.05, 0.03], [0, 0.065], [-0.05, 0.03]], 0.014); if (own) cream(b, 0); else team(b, 0); b.move(0, 0, 0.0145, () => plate(b, box(0.022, 0.1, 0, -0.05), 0.004)); }));
    both((s) => { b.use('#c79a66', { vary: 0.05, snow: 0.3 }).tube([[-0.02, 0.085, s * 0.03], [0.09, 0.03, s * 0.19]], [0.008, 0.016], 4); });
  }));
  return {
    seed: 4195,
    base: (b) => {
      basin(b, 4, shore(0.93, 3), 10);
      b.use(RUST, { vary: 0.03, snow: 0.1 }).lathe([[0.7, -0.2], [0.715, 0.045], [0.718, 0.055]], 32);
      b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[0.718, 0.055], [0.718, 0.092]], 32);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }).lathe([[0.718, 0.092], [0.735, 0.096], [0.735, 0.114], [0.715, 0.119]], 32);
      metal(b, '#6d8583'); for (let k = 0; k < 40; k += 2) b.turn(((k + 0.5) / 40) * TAU, () => rivets(b, [-0.028, 0.074, 0.7165], [0.028, 0.074, 0.7165], 2, [0, 0, 1], 0.009));
      b.use(PLATE, { vary: 0.03, snow: 0.2 }).lathe([[0.42, 0.11], [0.42, -0.2]], 28);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }).lathe([[0.455, 0.119], [0.455, 0.128], [0.42, 0.128], [0.42, 0.108]], 28);
      for (let k = 0; k < 40; k++) b.use(DECKS[4][(k * 2) % 3], { vary: 0.05, snow: 0.9 }).face([polar(k / 40, 0.72, y0), polar((k + 0.94) / 40, 0.72, y0), polar((k + 0.94) / 40, 0.45, y0), polar(k / 40, 0.45, y0)]);
      b.move(0, 0, 0.77, () => pontoon(b, 0.74, 0.2, y0 + 0.002, { r: 0.03 }));
      b.use(DECKS[4][0], { vary: 0.03, snow: 0.8 }); bar(b, [0, y0 - 0.012, 0.87], [0, 0.055, 0.965], 0.27, 0.022, [1, 0, 0]);
    },
    walls: (b) => {
      // Le garde-corps de la couronne.
      for (const [a, c] of [[0.09, 0.37], [0.63, 0.91]]) railing(b, seq(8).map((f) => polar(lerp(a, c, f), 0.7, y0)), 0.15);
      // Le quartier : tôle rivetée en bas, plâtre et arcades au-dessus.
      b.move(0, 0, hz, () => {
        b.use(PLATE, { vary: 0.02, snow: 0.3 }); loft(b, oblong(w, d, 0.04, 2), [[-0.02, -0.2], [0, 0.03], [0, 0.31]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 }); loft(b, oblong(w, d, 0.04, 2), [[0, 0.3], [0.018, 0.306], [0.018, 0.326], [0, 0.332]], false);
        b.use(SHELLAC, { vary: 0.012, snow: 0.2 }); loft(b, oblong(w, d, 0.04, 2), [[0, 0.33], [0, y1 + 0.01]], false);
        walls(b, w, d, (len, side) => {
          metal(b, '#6d8583'); for (const y of [0.155, 0.285]) rivets(b, [-len / 2 + 0.05, y, 0.004], [len / 2 - 0.05, y, 0.004], Math.round(len * 14), [0, 0, 1]);
          const n = side === 2 ? 3 : side ? 1 : 8;
          for (let k = 0; k < n; k++) {
            const x = ((k + 0.5) / n - 0.5) * (len - 0.08);
            if (!side && (k === 3 || k === 4)) continue;
            b.move(x, 0.365, 0.002, () => sash(b, 0.07, 0.15, { frame: PLATE, round: true, lit: (k * 3 + side) % 4 === 0, bars: [1, 1], edge: 0.013 }));
            if (!side && k % 7 !== 1 && k !== 6) b.move(x, 0.22, 0.004, () => porthole(b, 0.03, { ring: () => metal(b, BRASS), pane: k % 3 ? GLASS : LAMP, glow: k % 3 ? 1 : 2 }));
          }
          if (side) return;
          b.use(BRICK, { vary: 0.012, snow: 0.2 }); b.move(0, 0.1, 0, () => plate(b, [[-0.13, 0], [0.13, 0], [0.13, 0.56], [0, 0.66], [-0.13, 0.56]], 0.11));
          b.move(0, 0, 0.11, () => {
            b.use(DRESSED, { vary: 0.02, snow: 0.4 }); b.move(0, y0, 0, () => plate(b, arch(0.18, 0.25), 0.012));
            b.use(IRON, { vary: 0.02, snow: 0.1 }); b.move(0, y0, 0.012, () => plate(b, arch(0.13, 0.22), 0.006));
            bricks(b, 0.24, 0.4, 0.2, KILN, 0.4);
            b.move(0, 0.51, 0, () => clock(b, 0.07));
            tinted(b); both((s) => bar(b, [s * 0.155, 0.65, -0.055], [0, 0.775, -0.055], 0.15, 0.036, [0, 0, 1]));
          });
        });
      });
    },
    roof: (b) => b.move(0, 0, hz, () => {
      seamed(b, roof, 11, 7, { paint: banded(b, 2, 2) });
      both((s) => b.turn((s * Math.PI) / 2, () => b.move(0, 0, w / 2 - 0.002, () => { b.use(SHELLAC, { vary: 0.02, snow: 0.2 }); b.face(seq(8).map((v): Vec3 => { const p = roof(0, v); return [-p[2] * s * 0.9 * s, p[1] - 0.012, 0]; })); b.move(0, 0.65, 0, () => porthole(b, 0.045, { pane: LAMP, glow: 2 })); })));
      both((s) => b.move(s * 0.33, 0.76, -0.02, () => funnel(b, 0.36, 0.052)));
      // Au milieu, le petit phare du quartier.
      b.move(0, 0.8, 0, () => { b.use(DRESSED, { vary: 0.02, snow: 0.5 }).lathe([[0.085, 0], [0.085, 0.07], [0.1, 0.08], [0, 0.082]], 10); lit(b, LAMP); b.lathe([[0.06, 0.08], [0.06, 0.18]], 8); iron(b); for (let k = 0; k < 8; k++) b.tube([polar(k / 8, 0.064, 0.08), polar(k / 8, 0.064, 0.18)], 0.006, 3); tinted(b, 0.8); b.lathe([[0.09, 0.175], [0.075, 0.215], [0.03, 0.25], [0, 0.29]], 10); });
    }),
    trade: (b) => {
      b.move(0, up, 0, () => plain.trade(b));
      boat(b, -0.17, 0.12, 0.12, true); boat(b, 0.17, -0.06, Math.PI + 0.12, false);
    },
    decor: (b) => {
      gaslight(b, -0.55, -0.24, 0.36); gaslight(b, 0.55, -0.24, 0.36);
      for (const u of [0.15, 0.85]) around(b, u, 0.722, y0 + 0.075, () => lifebuoy(b, 0.045));
      rush(b, 0.84, 0.05, 0.9, 2); rush(b, -0.83, 0.16, 0.95, 2); rush(b, 0.52, -0.72, 1, 2); rush(b, -0.6, -0.66, 1.05, 2);
      pads(b, -0.7, 0.52, 3, '#f7d774'); pads(b, 0.68, 0.55, 3);
    },
  };
};

/** Atome : le château gonflable ; des boudins pastel pour remparts, quatre tours à chapeau rayé, une piscine pour cour. */
const bouncyCastle = (plain: Craft): Craft => {
  const [up, y0, hz] = [0.05, 0.085, -0.3];
  const tones = [PINK, SHELLAC, POOL, SHELLAC, LEMON, SHELLAC] as const;
  const pastel = (b: Builder, i: number): void => void b.use(tones[((i % 6) + 6) % 6], { vary: 0.005, snow: 0.6 });
  const tower = (b: Builder, x: number, z: number, r: number, h: number, color: string): void => void b.move(x, 0, z, () => {
    const rings = Math.round(h / 0.14);
    const line: Flat[] = [];
    for (let k = 0; k < rings; k++) for (const [f, q] of [[0, 0.84], [0.5, 1.03]]) line.push([r * q, 0.02 + ((k + f) / rings) * h]);
    line.push([r * 0.86, h + 0.02]);
    b.use(color, { vary: 0.005, snow: 0.5 }).lathe(line, 12);
    white(b); b.lathe([[r * 0.86, h + 0.01], [r * 1.25, h + 0.04], [r * 1.2, h + 0.09], [r * 0.9, h + 0.1]], 12);
    slices(b, [[r * 1.12, h + 0.09], [r * 0.66, h + 0.09 + r * 0.9], [r * 0.2, h + 0.09 + r * 1.9], [0.008, h + 0.09 + r * 2.3]], 12, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
    b.use(MUSTARD, { vary: 0, snow: 0.3 }).move(0, h + 0.1 + r * 2.35, 0, () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
  });
  return {
    seed: 4197,
    base: (b) => {
      basin(b, 5, shore(0.93, 1), 11);
      b.use(PINK, { vary: 0.005, snow: 0.4 }).lathe([[0.62, -0.1], [0.69, 0.02], [0.7, 0.06]], 36);
      b.use(SHELLAC, { vary: 0.01, snow: 0.8 }).lathe([[0.7, 0.06], [0.69, y0 - 0.003], [0.36, y0], [0.33, y0 + 0.03], [0.3, y0 + 0.02], [0.3, 0.0]], 36);
      // La piscine de la cour.
      lit(b, '#7fdcd6', 1); b.lathe([[0.3, 0.07], [0, 0.071]], 24);
      b.use('#effffb', { glow: 1, vary: 0, snow: 0 }); for (const [x, z, a] of [[0.1, 0.1, 0.3], [-0.12, 0.05, 1.2], [0.02, 0.2, 2.0]]) b.move(x, 0.073, z, () => b.turn(a, () => b.face([[-0.06, 0, 0], [0, 0, 0.008], [0.06, 0, 0], [0, 0, -0.008]])));
      floatRamp(b, 0.86, y0);
    },
    walls: (b) => {
      // Les remparts : un boudin tout le tour, un second derrière.
      boudin(b, 0.735, 0.088, 0.115, 0.078, 0.922, 34, (i) => pastel(b, i));
      boudin(b, 0.735, 0.07, 0.262, 0.2, 0.8, 24, (i) => pastel(b, i + 3), 6);
      b.move(0, 0, hz, () => {
        // Le mur à gros plis et sa grande bouche d'entrée.
        for (const [z, yaw] of [[0.13, 0], [-0.17, Math.PI]] as const) b.move(0, 0, z, () => b.turn(yaw, () => {
          for (let k = 0; k < 7; k++) { if (!yaw && k > 1 && k < 5) continue; b.use(k % 2 ? SHELLAC : POOL, { vary: 0.005, snow: 0.5 }).move((k - 3) * 0.1, 0.06, 0, () => b.lathe([[0.03, 0], [0.056, 0.02], [0.058, 0.36], [0.04, 0.42], [0, 0.435]], 9)); }
        }));
        b.use(PINK, { vary: 0.005, snow: 0.5 }).move(0, 0.06, -0.02, () => loft(b, oblong(0.62, 0.26, 0.05, 2), [[0, 0], [0, 0.36], [-0.04, 0.39]]));
        // L'arche.
        b.move(0, 0, 0.13, () => {
          b.use(DARK, { snow: 0, vary: 0 }); b.move(0, y0, 0.0, () => plate(b, arch(0.25, 0.28, 8), 0.004));
          lit(b, LAMP); b.move(0, y0 + 0.02, 0.006, () => b.face(disc(0.06, 0.2, 12).map(([x, y]): Vec3 => [x, y, 0])));
          const bow2 = (f: number): Vec3 => { const a = (f - 0.5) * Math.PI; return f <= 0 || f >= 1 ? [Math.sign(f - 0.5) * 0.155, 0.07, 0.03] : [Math.sin(a) * 0.155, y0 + 0.14 + Math.cos(a) * 0.17, 0.03]; };
          for (let k = 0; k < 10; k++) { if (k % 2) cream(b, 0); else team(b, 0); b.tube([bow2(k / 10), bow2((k + 1) / 10)], 0.046, 8); }
        });
        tower(b, -0.36, 0.13, 0.1, 0.52, LEMON); tower(b, 0.36, 0.13, 0.1, 0.52, LEMON);
        tower(b, -0.32, -0.19, 0.09, 0.6, PINK); tower(b, 0.32, -0.19, 0.09, 0.6, PINK);
      });
    },
    roof: (b) => b.move(0, 0, hz - 0.03, () => {
      tower(b, 0, 0, 0.15, 0.62, POOL);
      metal(b, CHROME); b.tube([[0, 1.05, 0], [0, 1.16, 0]], 0.008, 5);
      b.move(0, 1.19, 0, () => starburst(b, 0.085, 12));
      for (let k = 0; k < 5; k++) { const x = (k - 2) * 0.145; if (Math.abs(x) > 0.1) { white(b); b.move(x, 0.46, 0.14, () => b.ball(0.05, 0.045, 0.045, { detail: 1 })); } }
    }),
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      for (const [x, z, c] of [[-0.12, 0.14, '#f0725c'], [0.13, 0.02, '#f3c94e']] as const) b.move(x, 0.1, z, () => { b.use(c, { vary: 0, snow: 0.3 }).ball(0.045, 0.045, 0.045, { detail: 1 }); white(b); b.lathe([[0.044, -0.008], [0.049, 0], [0.044, 0.008]], 10); });
      b.move(0.02, 0.085, 0.17, () => donut(b, 0.055, 0.024, 0, 12, 5, (i) => (i % 2 ? cream(b, 0) : team(b, 0))));
      for (const [u, c] of [[0.13, '#f3c94e'], [0.3, '#f0725c'], [0.7, '#8fd3c0'], [0.87, '#f3c94e']] as const) b.move(...polar(u, 0.865, LEVEL), () => { b.use(c, { vary: 0, snow: 0.3 }).ball(0.032, 0.03, 0.032, { detail: 1 }); });
      agave(b, 0.58, y0, -0.08, 0.09, 9);
      rush(b, 0.8, -0.3, 0.9, 2); rush(b, -0.82, -0.22, 0.95, 2); rush(b, 0.1, -0.86, 0.9, 2); pads(b, -0.6, 0.62, 3, '#f7a8b8'); pads(b, 0.6, 0.62, 2);
    },
  };
};
/** La planche de mousse qui mène à une porte flottante. */
const floatRamp = (b: Builder, z: number, y: number): void => {
  b.use(TEAK, { vary: 0.03, snow: 0.6 }); bar(b, [0, y - 0.012, z - 0.12], [0, 0.055, z + 0.1], 0.27, 0.022, [1, 0, 0]);
};

/** Étoiles : le cloître-lotus ; des pétales dressés pour enceinte, une douve de lumière, la joute sur une feuille au centre. */
const lotusCloister = (plain: Craft): Craft => {
  const up = 0.03;
  return {
    seed: 4199,
    base: (b) => {
      basin(b, 6, shore(0.93, 2), 10);
      ceramic(b); b.lathe([[0.73, -0.2], [0.745, 0.045], [0.735, 0.082], [0.71, 0.086]], 40);
      for (let k = 0; k < 48; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.03, snow: 0.4 }).face([polar(k / 48, 0.715, 0.086), polar((k + 1) / 48, 0.715, 0.086), polar((k + 1) / 48, 0.49, 0.088), polar(k / 48, 0.49, 0.088)]);
      ceramic(b); b.lathe([[0.495, 0.088], [0.48, 0.096], [0.465, 0.086], [0.465, -0.1]], 36);
      lily(b, 0.29, 0.056, { n: 26, notch: 0.62, veins: 9, rim: 0.032 });
      tinted(b, 0.5); b.lathe([[0.2, 0.0595], [0.15, 0.0605]], 24);
      // Trois feuilles pour franchir la douve, une marche devant la porte.
      for (const [u, q] of [[0, 0.07], [0.34, 0.07], [0.66, 0.07]]) b.move(...polar(u, 0.375, 0.07), () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[q * 0.7, -0.05], [q, -0.01], [q, 0], [0, 0.002]], 14); });
      b.move(0, 0.062, 0.88, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[0.08, -0.1], [0.115, -0.01], [0.115, 0], [0, 0.002]], 16); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.115, -0.008], [0.121, 0], [0.112, 0.004]], 16); });
    },
    walls: (b) => {
      // L'enceinte : neuf grands pétales, leurs sépales entre eux.
      corolla(b, 10, 0.112, bend([[0.7, 0.06], [0.775, 0.16], [0.82, 0.31], [0.8, 0.45], [0.745, 0.56]]), { nu: 4, nv: 5, skip: [0], tip: '#ee94aa', under: '#ffe9d8', thick: 0.016, dipped: 4 });
      corolla(b, 10, 0.07, bend([[0.72, 0.05], [0.815, 0.1], [0.86, 0.2], [0.87, 0.31]]), { spin: 0.05, nu: 2, nv: 3, skip: [0, 9], skin: CELADON[1], tip: '#f7ead0', under: CELADON[2], thick: 0.012 });
      for (const k of [2, 4, 5, 7]) fall(b, k / 10 + 0.05, 0.014, [0.872, 0.31], [0.885, LEVEL], 2);
    },
    roof: (b) => {
      // Le promenoir : des feuilles de lotus en ombrelles, sur leurs tiges.
      for (const [u, h, r] of [[0.22, 0.4, 0.16], [0.36, 0.46, 0.175], [0.5, 0.42, 0.165], [0.64, 0.46, 0.175], [0.78, 0.42, 0.16]]) {
        const p = polar(u, 0.59, 0);
        b.use('#7fb98f', { vary: 0.03, snow: 0.2 }).tube([[p[0], 0.08, p[2]], [p[0] * 0.98, h * 0.6, p[2] * 0.98], [p[0], h - 0.04, p[2]]], [0.018, 0.014, 0.018], 6);
        b.move(p[0], h, p[2], () => b.pitch(0.08 * Math.cos(u * TAU), () => parasolLeaf(b, r, 0.018, 12)));
      }
    },
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      // Les anneaux d'adresse, au-dessus de la douve.
      for (const [u, y, a] of [[0.17, 0.24, 0.4], [0.84, 0.2, -0.5]]) b.move(...polar(u, 0.38), () => { b.use('#7fb98f', { vary: 0.02, snow: 0.2 }).tube([[0, -0.1, 0], [0, y - 0.08, 0]], [0.014, 0.009], 5); b.move(0, y, 0, () => b.turn(a, () => b.pitch(Math.PI / 2, () => donut(b, 0.08, 0.013, 0, 14, 4, (i) => (i % 2 ? b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }) : tinted(b)))))); });
      carp(b, 0.26, 0.28, 2.3, 1, '#ffb27a'); carp(b, -0.38, -0.05, 1.4, 1, '#ffb27a'); carp(b, 0.3, -0.24, 0.6, 0.9, '#ffd0a0');
      blooms(b, 6, (k) => polar(k / 6 + 0.05, 0.22, 0.085), 0.024, ['#f4c3cd', '#fff4d8']);
      rush(b, 0.86, 0.05, 0.75); rush(b, -0.86, -0.02, 0.8); pads(b, -0.5, 0.74, 2, BLUSHED); pads(b, 0.5, 0.74, 2);
    },
  };
};

// -------------------- le marché, repris de la prairie

/** La place de chaque étal, tourné vers le milieu, comme au premier marché. */
const left = (b: Builder, draw: () => void): void => void b.move(-0.47, 0, 0.115, () => b.turn(1.02, draw));
const right = (b: Builder, draw: () => void): void => void b.move(0.475, 0, 0.1, () => b.turn(-1.02, draw));
/** Une pointe d'étoffe qui pend entre `p` et `q`, visible des deux côtés. */
function flap(b: Builder, p: Vec3, q: Vec3, drop: number, paint: () => void): void {
  const m: Vec3 = [(p[0] + q[0]) / 2, Math.min(p[1], q[1]) - drop, (p[2] + q[2]) / 2];
  for (const t of [[p, m, q], [q, m, p]]) { paint(); b.face(t); }
}
/** Une corde qui pend de `from` à `to`. */
const swag = (from: Vec3, to: Vec3, sag: number) => (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; };
/** Les fanions tendus du mât aux étals, les mêmes depuis le premier marché. */
function bunting(b: Builder, from: Vec3, to: Vec3, sag: number, n: number, rope: () => void = () => b.use(ROPE, { vary: 0, snow: 0.2 })): void {
  const at = swag(from, to, sag);
  rope();
  b.tube(seq(6).map(at), 0.005, 3);
  for (let k = 0; k < n; k++) flap(b, at((k + 0.14) / n), at((k + 0.86) / n), 0.07, () => (k % 2 ? cream(b, 0.03) : team(b, 0.03)));
}

// ================================================================ marchés

/**
 * Le marché flotte : la halle au fond, un bassin au milieu, une barque-étal de chaque côté, un quai bas devant.
 * Devant, au milieu, rien ne dépasse du quai : c'est là qu'un convoi vient mettre le nez.
 */
const RISE = 0.07;
const QUAY = 0.082;
/** Le contour du quai de devant : droit côté bassin, rond côté rive. */
const WHARF: readonly Flat[] = [[0.62, 0.375], [0.47, 0.31], [-0.47, 0.31], [-0.62, 0.375], [-0.5, 0.53], [-0.3, 0.665], [-0.1, 0.723], [0.1, 0.723], [0.3, 0.665], [0.5, 0.53]];
const wharf = (z: number): Flat => { const x = z < 0.36 ? 0.28 + 0.614 * z : Math.sqrt(Math.max(0.01, 0.533 - z * z)); return [-x, x]; };
/** La planche entre le quai et la rive. */
const gangplank = (b: Builder, paint: () => void): void => { paint(); bar(b, [0, QUAY - 0.012, 0.69], [0, 0.056, 0.84], 0.3, 0.022, [1, 0, 0]); };
/** Une place d'étal, à la hauteur des marchandises ; l'eau est en `y` = LEVEL - RISE. */
const stalls = (b: Builder, draw: (s: number) => void): Builder => b.move(0, RISE, 0, () => { left(b, () => draw(-1)); right(b, () => draw(1)); });
/** Le comptoir jeté en travers de la barque. */
const counter = (b: Builder, top: () => void, leg: () => void): void => {
  top(); b.move(0, 0.157, 0, () => b.box(0.45, 0.025, 0.2, { bevel: 0 }));
  leg(); both((s) => b.move(s * 0.19, -0.02, -0.01, () => b.box(0.022, 0.178, 0.15, { bevel: 0 })));
};
/** Le taud d'une barque, cintré sur deux cerceaux : rayé du côté de l'acheteur, à la matière de l'âge derrière. */
const TAUD = bend([[0.165, 0.442], [0.105, 0.55], [-0.03, 0.602], [-0.165, 0.5], [-0.215, 0.32]]);
function taud(b: Builder, n: number, hoops: () => void, back: (i: number) => void, foot = 0.03): void {
  const roof: Spot = (u, v) => { const [z, y] = TAUD(v); return [(u - 0.5) * 0.52, y - 0.012 * Math.sin(u * Math.PI), z]; };
  const paint = (i: number): void => (i % 2 ? cream(b, 0.004) : team(b, 0.004));
  cloth(b, roof, n, 4, (i, j) => (j < 2 ? paint(i) : back(i)));
  for (let i = 0; i < n; i++) flap(b, roof(i / n, 0), roof((i + 1) / n, 0), 0.045, () => paint(i));
  hoops();
  for (const u of [0.02, 0.98]) b.tube([[(u - 0.5) * 0.5, foot, 0.08], ...[0, 0.25, 0.5, 0.75, 1].map((v): Vec3 => { const p = roof(u, v); return [p[0], p[1] - 0.014, p[2] * 0.98]; }), [(u - 0.5) * 0.5, foot, -0.19]], 0.011, 4);
}
/** Les fanions, du haut de la halle aux deux tauds. */
const garland = (b: Builder, from: (s: number) => Vec3, rope?: () => void, n = 7): void => both((s) => bunting(b, from(s), [s * 0.6, 0.67, 0.325], 0.06, n, rope));

/** Bronze : le port aux roseaux. Un berceau sur ses gerbes, des nacelles de roseau pour étals, les fanions au fléau. */
const reedMarket = (plain: Craft): Craft => {
  const [y0, hz] = [0.132, -0.445];
  const h: Hull = { half: 0.235, long: 0.44, low: 0.5, high: 0.83, sweep: 0.09, over: 0.05 };
  return {
    seed: 4201,
    base: (b) => {
      basin(b, 2, shore(0.845), 7);
      boards(b, y0, -0.66, -0.15, (z) => { const w = Math.min(0.5, Math.sqrt(0.56 - z * z)); return [-w, w]; }, DECKS[2], 0.1);
      boards(b, QUAY, 0.3, 0.73, wharf, DECKS[2], 0.085);
      oaks(b, [[-0.46, -0.17], [0.46, -0.17], [-0.3, 0.29], [0.3, 0.29]], (k) => (k < 2 ? 0.11 : 0.2), 0.03);
      bridge(b, [0, y0, -0.17], [0, QUAY, 0.32], 0.15, { tones: DECKS[2], beam: () => oaken(b), step: 0.08 });
      gangplank(b, () => oaken(b));
    },
    walls: (b) => b.move(0, 0, hz, () => {
      for (const x of [-0.41, -0.155, 0.155, 0.41]) { bundle(b, [[x, y0, 0.215], [x, 0.32, 0.215], [x, 0.53, 0.215]], [0.037, 0.03, 0.026], [0, 0, 1], 6, DRY, false); cuff(b, [x, 0.21, 0.215], [0, 1, 0], 0.043, [0, 0, 1], 6); cuff(b, [x, 0.44, 0.215], [0, 1, 0], 0.036, [0, 0, 1], 6); }
      oaken(b); both((s) => b.move(0, 0.505, s * 0.215, () => b.box(0.92, 0.04, 0.05, { bevel: 0 })));
      b.use('#bfa65f', { vary: 0.03, snow: 0.2 }); b.move(0, 0, -0.2, () => loft(b, oblong(0.86, 0.03, 0.01), [[0, y0], [0, 0.52]], false));
      b.move(0, 0, -0.216, () => b.turn(Math.PI, () => weave(b, sheer(0.84, y0, 0.5), 9, 3, ['#b39a55', '#d9c67e'], 0.012)));
      b.turn(Math.PI / 2, () => both((s) => reedwall(b, h, s * 0.4, 0.47, 5)));
    }),
    roof: (b) => {
      b.move(0, 0, hz, () => {
        b.turn(Math.PI / 2, () => {
          both((s) => thatch(b, flank(h, s), { rows: 3, width: 0.15 }));
          for (const t of [-0.95, 0.95]) rib(b, h, t, 0.062, 0.026, 0.5);
          const tip = keel(b, h, 0.042, 0.1);
          both((s) => frieze(b, flank(h, s), 0.42, 0.82, 9, 0.102, 0.14));
          both((s) => b.move(0, tip[1] - 0.015, s * tip[2], () => b.turn(s > 0 ? -Math.PI / 2 : Math.PI / 2, () => beak(b, 0.75))));
        });
      });
      stalls(b, (s) => {
        // La nacelle de roseau, ses deux cornes liées.
        b.move(-0.03 * s, LEVEL - RISE - 0.015, -0.05, () => {
          canoe(b, 0.54, 0.3, 0.12, { out: '#cdb768', inside: '#a8924f', rim: DRY, sheer: 0.7 });
          both((q) => { bundle(b, [[q * 0.2, 0.05, 0], [q * 0.275, 0.13, 0], [q * 0.32, 0.26, 0], [q * 0.29, 0.35, 0]], [0.055, 0.05, 0.03, 0.012], [0, 0, 1], 5); cuff(b, [q * 0.282, 0.15, 0], [q * 0.3, 1, 0], 0.054, [0, 0, 1], 5); });
        });
        counter(b, () => b.use(DECKS[2][2], { vary: 0.05, snow: 0.5 }), () => oaken(b));
        taud(b, 5, () => b.use('#8a6236', { vary: 0.03, snow: 0.2 }), (i) => b.use(i % 2 ? '#d6c57c' : '#bfa95f', { vary: 0.06, snow: 0.7 }));
      });
    },
    trade: (b) => b.move(0, RISE, 0, () => plain.trade(b)),
    decor: (b) => {
      garland(b, () => [0, 1.14, hz + 0.02]);
      rush(b, 0.72, -0.24, 0.95, 2); rush(b, -0.73, -0.2, 1, 2); rush(b, -0.6, -0.5, 1.05, 2);
      pads(b, -0.14, 0.1, 3, '#f1a9bd'); pads(b, 0.15, 0.2, 2);
    },
  };
};

/** Moyen Âge : la halle sur pilotis, deux étages de chaume ; la balance pend au porche, au-dessus du pont bossu et des bachots. */
const stiltMarket = (plain: Craft): Craft => {
  const [y0, z0, eave] = [0.132, -0.36, 0.48];
  const skirt = bonnet({ z: z0, w: 1.04, d: 0.68, round: 0.2, low: eave - 0.02, high: 0.9, ridge: 0.2, belly: 0.02 });
  const low: Spot = (u, v) => skirt(u, v * 0.5);
  const cap = bonnet({ z: z0, w: 0.8, d: 0.5, round: 0.16, low: 0.885, high: 1.135, ridge: 0.2, belly: 0.03 });
  const porch = slopes(0.29, 0.44, 0.5, 0.72, 0.012);
  return {
    seed: 4203,
    base: (b) => {
      basin(b, 3, shore(0.845, 2), 7);
      boards(b, y0, -0.65, -0.13, (z) => { const w = Math.min(0.47, Math.sqrt(0.56 - z * z)); return [-w, w]; }, DECKS[3], 0.1);
      boards(b, QUAY, 0.3, 0.73, wharf, DECKS[3], 0.085);
      trestles(b, [[-0.43, -0.16], [0.43, -0.16], [-0.3, 0.32], [0.3, 0.32]], 0.09, [[0, 1]], 0.05);
      bridge(b, [0, y0 - 0.01, -0.17], [0, QUAY, 0.34], 0.16, { tones: DECKS[3], beam: () => oak(b), rise: 0.05, rail: 0.1, step: 0.085 });
      gangplank(b, () => oak(b));
    },
    walls: (b) => b.move(0, 0, z0, () => {
      oak(b);
      for (const x of [-0.385, -0.145, 0.145, 0.385]) both((s) => { b.move(x, y0, s * 0.185, () => b.box(0.044, eave - y0, 0.044, { bevel: 0 })); });
      both((s) => { b.move(0, eave - 0.025, s * 0.185, () => b.box(0.84, 0.046, 0.05, { bevel: 0 })); b.move(s * 0.385, eave - 0.02, 0, () => b.box(0.05, 0.042, 0.33, { bevel: 0 })); bar(b, [s * 0.373, eave - 0.115, 0.185], [s * 0.29, eave - 0.012, 0.185], 0.026, 0.026); });
      // Derrière, un mur bas de torchis ; à l'étage, le grenier et ses fenêtres.
      b.use(LIMED, { vary: 0.015, snow: 0.2 });
      b.move(0, 0, -0.185, () => loft(b, oblong(0.73, 0.03, 0.002), [[0, y0], [0, 0.34]], false));
      loft(b, oblong(0.6, 0.3, 0.004), [[0, 0.66], [0, 0.95]], false);
      b.move(0, 0, -0.2, () => b.turn(Math.PI, () => framed(b, 0.74, y0, 0.345, 5, { t: 0.03, brace: 'cross' })));
      walls(b, 0.6, 0.3, (len, side) => {
        framed(b, len + 0.02, 0.7, 0.9, side % 2 ? 2 : 6, { t: 0.026, brace: 'none' });
        if (side !== 2) for (const x of side ? [0.07, -0.07] : [-0.05, 0.05, -0.148, 0.148]) b.move(x, 0.765, 0.012, () => sash(b, 0.058, 0.09, { frame: OAK, lit: true, bars: [1, 1], edge: 0.01 }));
      });
    }),
    roof: (b) => {
      combed(b, low, { n: 26, rows: 3, thick: 0.055 });
      combed(b, cap, { n: 24, rows: 3, thick: 0.055 });
      crest(b, cap, 16, { v0: 0.4, v1: 0.78, thick: 0.055, point: 0.16 });
      // Le petit toit du porche.
      b.move(0, 0, -0.085, () => b.turn(Math.PI / 2, () => {
        for (const s of porch) thatch(b, s, { rows: 2, width: 0.1, thick: 0.026, low: STRAW3.low, high: STRAW3.high });
        bundle(b, [[-0.17, 0.745, 0], [0.12, 0.745, 0]], 0.032, [0, 0, 1], 6, '#e6d594');
      }));
      oak(b); both((s) => b.move(s * 0.17, 0, -0.02, () => b.box(0.034, 0.5, 0.034, { bevel: 0 })));
      stalls(b, (s) => {
        b.move(-0.03 * s, LEVEL - RISE - 0.015, -0.05, () => canoe(b, 0.6, 0.29, 0.13, { out: '#5e4430', inside: '#94724a', rim: '#b98f5c', sheer: 0.55 }));
        counter(b, () => b.use('#c08a56', { vary: 0.05, snow: 0.5 }), () => oak(b));
        taud(b, 5, () => oak(b), (i) => b.use(i % 2 ? '#dccb8c' : '#c4b06e', { vary: 0.06, snow: 0.8 }));
      });
    },
    trade: (b) => b.move(0, RISE, 0, () => plain.trade(b)),
    decor: (b) => {
      garland(b, (s) => [s * 0.1, 1.14, z0 + 0.04]);
      duck(b, 0.1, 0.25, 2.6, true, 0.7); duck(b, -0.13, 0.12, 0.9, false, 0.65);
      rush(b, 0.72, -0.26, 1, 2); rush(b, -0.73, -0.22, 1, 2); rush(b, 0.58, -0.52, 1.05, 2);
    },
  };
};

/** Industrie : le kiosque des bateliers ; une coupole de zinc et de verre sur un ponton rond, deux chaloupes à vapeur pour étals. */
const kioskMarket = (plain: Craft): Craft => {
  const [y0, z0] = [0.16, -0.37];
  return {
    seed: 4205,
    base: (b) => {
      basin(b, 4, shore(0.845, 3), 7);
      b.move(0, 0, z0, () => {
        b.use(RUST, { vary: 0.03, snow: 0.1 }).lathe([[0.4, -0.2], [0.425, 0.05], [0.43, 0.062]], 24);
        b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[0.43, 0.062], [0.43, y0 - 0.03]], 24);
        b.use(DRESSED, { vary: 0.02, snow: 0.7 }).lathe([[0.43, y0 - 0.03], [0.45, y0 - 0.026], [0.45, y0 - 0.006], [0.43, y0]], 24);
        b.use('#a59c8c', { vary: 0.03, snow: 0.7 }).lathe([[0.432, y0], [0, y0 + 0.001]], 24);
        metal(b, '#6d8583'); for (let k = 0; k < 24; k += 2) b.turn(((k + 0.5) / 24) * TAU, () => rivets(b, [-0.026, 0.096, 0.4265], [0.026, 0.096, 0.4265], 2, [0, 0, 1], 0.009));
      });
      // Le quai : une coque basse, son platelage.
      b.use(PLATE, { vary: 0.03, snow: 0.3 }); loft(b, WHARF, [[-0.03, -0.1], [0, 0.05]], false);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }); loft(b, WHARF, [[0, 0.05], [0.014, 0.054], [0.014, QUAY - 0.004], [-0.012, QUAY]]);
      boards(b, QUAY + 0.006, 0.34, 0.69, (z) => { const [, x] = wharf(z); return [-(x - 0.05), x - 0.05]; }, DECKS[4], 0.09, 0.012);
      bridge(b, [0, y0, 0.04], [0, QUAY, 0.34], 0.17, { tones: DECKS[4], beam: () => iron(b), step: 0.075 });
      gangplank(b, () => iron(b));
    },
    walls: (b) => b.move(0, 0, z0, () => {
      // Derrière, la tôle et le verre ; devant, huit colonnes de fonte et leurs arcs.
      b.use(PLATE, { vary: 0.02, snow: 0.2 }); strip(b, arc(0.385, y0, 0.385, 0.29, 0.2, 0.8), 14); strip(b, arc(0.37, y0, 0.37, 0.29, 0.8, 0.2), 14);
      strip(b, arc(0.385, 0.29, 0.385, 0.5, 0.2, 0.8), 14, 1, (i) => (i % 4 === 1 ? lit(b, LAMP) : b.use(GLASS, { glow: 1, vary: 0.04, snow: 0 })));
      strip(b, arc(0.37, 0.29, 0.37, 0.5, 0.8, 0.2), 14, 1, (i) => (i % 4 === 2 ? lit(b, LAMP) : b.use(GLASS, { glow: 1, vary: 0.04, snow: 0 })));
      iron(b);
      b.tube(seq(14).map((f) => polar(lerp(0.2, 0.8, f), 0.378, 0.292)), 0.012, 4);
      b.lathe([[0.4, 0.5], [0.41, 0.505], [0.41, 0.54], [0.38, 0.545], [0.36, 0.54], [0.36, 0.5], [0.4, 0.5]], 24);
      for (let k = 0; k < 8; k++) { const u = (k + 0.5) / 8; const [x, , z] = polar(u, 0.385); b.move(x, y0, z, () => b.lathe([[0.03, 0], [0.028, 0.03], [0.016, 0.042], [0.014, 0.29], [0.032, 0.34]], 6)); }
      for (let k = 0; k < 8; k++) if (k < 2 || k > 5) b.tube(seq(6).map((f) => polar((k + 0.5 + f) / 8, 0.385, 0.5 - 0.1 * Math.abs(f * 2 - 1) ** 2.4)), 0.009, 3);
      // Le tambour vitré entre les deux toits.
      strip(b, arc(0.27, 0.66, 0.27, 0.78, 0, 1), 20, 1, (i) => (i % 5 === 2 ? lit(b, LAMP) : b.use(GLASS, { glow: 1, vary: 0.04, snow: 0 })));
      iron(b); for (let k = 0; k < 10; k++) b.tube([polar(k / 10, 0.274, 0.66), polar(k / 10, 0.274, 0.78)], 0.009, 3);
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const skirt: Spot = (u, v) => { const c = polar(u, lerp(0.475, 0.265, v), lerp(0.53, 0.685, Math.max(0, v) ** 0.8)); return c; };
        const dome: Spot = (u, v) => polar(u, 0.325 * Math.max(0.02, Math.cos(v * 1.45)) ** 0.8, 0.775 + 0.235 * Math.sin(v * 1.45));
        seamed(b, skirt, 18, 2, { paint: (i, j) => (j ? b.use(ZINC[i % 3], { vary: 0.03, snow: 0.9 }) : i % 2 ? cream(b, 0) : team(b, 0)), closed: true });
        seamed(b, dome, 14, 3, { paint: (i, j) => b.use(ZINC[(i + j) % 3], { vary: 0.03, snow: 0.9 }), closed: true });
        for (let k = 0; k < 18; k++) flap(b, polar(k / 18, 0.478, 0.525), polar((k + 1) / 18, 0.478, 0.525), 0.05, () => (k % 2 ? cream(b, 0) : team(b, 0)));
        b.use(COPPER, { vary: 0.03, snow: 0.5 }).move(0, 1.0, 0, () => b.lathe([[0.075, -0.01], [0.05, 0.02], [0.03, 0.05], [0.036, 0.075], [0, 0.11]], 8));
      });
      // L'arche de l'horloge, qui avance du dôme.
      b.move(0, 0, -0.155, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }); b.move(0, 0.66, -0.12, () => plate(b, arch(0.26, 0.215, 8), 0.16));
        b.use(DRESSED, { vary: 0.02, snow: 0.4 }); b.move(0, 0.66, 0.04, () => plate(b, arch(0.23, 0.2, 8), 0.008));
        lit(b, LAMP); b.move(0, 0.672, 0.0485, () => b.face(arch(0.18, 0.165, 8).map(([x, y]): Vec3 => [x, y, 0])));
        iron(b); for (const a of [-0.9, 0, 0.9]) b.tube([[0, 0.675, 0.052], [Math.sin(a) * 0.085, 0.675 + Math.cos(a) * 0.15, 0.052]], 0.006, 3);
      });
      stalls(b, (s) => {
        // La chaloupe : sa coque rivetée, sa chaudière à l'arrière.
        b.move(-0.03 * s, LEVEL - RISE - 0.015, -0.05, () => {
          b.turn(s < 0 ? Math.PI : 0, () => {
            canoe(b, 0.62, 0.29, 0.13, { out: s < 0 ? '#3f6a6c' : '#8a4e36', inside: '#a98a5e', rim: DRESSED, blunt: true, sheer: 0.5 });
            b.move(-0.27, 0.06, 0, () => { metal(b, BRASS); b.lathe([[0.05, 0], [0.052, 0.09], [0.03, 0.12]], 9); funnel(b, 0.66, 0.032); });
          });
        });
        counter(b, () => b.use('#efe9dc', { vary: 0.02, snow: 0.5 }), () => iron(b));
        taud(b, 5, () => iron(b), (i) => b.use(ZINC[i % 3], { vary: 0.03, snow: 0.8 }));
      });
    },
    trade: (b) => b.move(0, RISE, 0, () => plain.trade(b)),
    decor: (b) => {
      garland(b, (s) => [s * 0.1, 0.99, -0.12], () => iron(b));
      gaslight(b, -0.33, 0.6, 0.4); gaslight(b, 0.33, 0.61, 0.4);
      rush(b, 0.73, -0.24, 0.95, 2); rush(b, -0.73, -0.2, 0.95, 2); pads(b, -0.16, 0.16, 3, '#f7d774'); pads(b, 0.17, 0.22, 2);
    },
  };
};

/** Un pédalo-cygne, la proue vers +x : le flotteur, le cou, le bec. */
function swanboat(b: Builder, color: string): void {
  floatbox(b, 0.56, 0.3, 0.13, color, { r: 0.11, deck: SHELLAC });
  white(b);
  b.move(0.245, 0.12, 0, () => {
    b.tube([[-0.06, -0.02, 0], [0.02, 0.05, 0], [0.055, 0.15, 0], [0.02, 0.24, 0], [0.03, 0.31, 0], [0.075, 0.325, 0]], [0.075, 0.062, 0.038, 0.028, 0.032, 0.036], 7);
    b.move(0.085, 0.322, 0, () => b.ball(0.044, 0.038, 0.036, { detail: 1 }));
    b.use('#f29a3f', { vary: 0, snow: 0.2 }).tube([[0.115, 0.318, 0], [0.185, 0.3, 0]], [0.022, 0.004], 5);
    b.use(DARK, { snow: 0, vary: 0 }); both((q) => b.move(0.105, 0.333, q * 0.03, () => b.ball(0.009, 0.01, 0.008, { detail: 0 })));
  });
}
/** Atome : la supérette-coquille ; un coquillage géant s'ouvre sur les rayons, sa perle au milieu ; deux pédalos-cygnes pour étals. */
const shellMarket = (plain: Craft): Craft => {
  const [y0, z0] = [0.148, -0.42];
  const ribs = 9;
  /** La coquille, couchée en arrière face au ciel : `u` d'un bord à l'autre, `v` de la charnière au bord. */
  const scallop: Spot = (u, v) => {
    const a = lerp(-1.42, 1.42, u);
    const k = Math.max(0, v);
    const crease = Math.abs(((u * ribs) % 1) * 2 - 1);
    const r = k * (1.0 - 0.05 * crease * k);
    const [up, out] = [Math.max(0, Math.cos(a)) * r * 0.86, 0.05 * crease * k - 0.1 * Math.sin(k * Math.PI * 0.85)];
    return [Math.sin(a) * r * 0.6, y0 - 0.02 + up * 0.94 + out * 0.33, -0.47 - up * 0.33 + out * 0.94];
  };
  return {
    seed: 4207,
    base: (b) => {
      basin(b, 5, shore(0.845, 1), 7);
      b.move(0, 0, z0, () => floatbox(b, 1.0, 0.5, y0, POOL, { r: 0.18 }));
      b.use(PINK, { vary: 0.01, snow: 0.4 }); loft(b, WHARF, [[-0.05, -0.1], [-0.008, 0.045], [0, 0.056]], false);
      white(b); loft(b, WHARF, [[0, 0.054], [0.016, 0.06], [0.014, QUAY - 0.004], [0, QUAY]], false);
      b.use('#f4e7cf', { vary: 0.01, snow: 0.8 }); loft(b, WHARF, [[0.001, QUAY - 0.001], [-0.02, QUAY]]);
      // La place du convoi, marquée au sol.
      b.use(MUSTARD, { vary: 0.03, snow: 0.7 }); both((s) => b.face([[s * 0.215 - 0.011, QUAY + 0.003, 0.65], [s * 0.215 + 0.011, QUAY + 0.003, 0.65], [s * 0.215 + 0.011, QUAY + 0.003, 0.35], [s * 0.215 - 0.011, QUAY + 0.003, 0.35]]));
      for (let k = 0; k < 7; k++) { if (k % 2) cream(b, 0); else tinted(b, 0.5); b.move((k - 3) * 0.062, QUAY - 0.02, 0.325, () => b.box(0.062, 0.03, 0.03, { bevel: 0 })); }
      // Deux bouées plates pour traverser le bassin.
      for (const [z, y, c] of [[0.2, 0.1, LEMON], [0.02, 0.125, PINK]] as const) b.move(0, 0, z, () => { b.use(c, { vary: 0, snow: 0.5 }).lathe([[0.07, -0.02], [0.095, 0.03], [0.095, y - 0.02], [0.08, y - 0.004]], 14); white(b); b.lathe([[0.08, y - 0.004], [0, y]], 14); });
      gangplank(b, () => b.use(TEAK, { vary: 0.03, snow: 0.6 }));
    },
    walls: (b) => {
      // Les rayons du libre-service, au fond de la coquille.
      b.move(0, y0, -0.5, () => {
        white(b); loft(b, oblong(0.66, 0.05, 0.02), [[0, -0.01], [0, 0.235], [-0.01, 0.245]]);
        const goods = ['#ffb93a', '#4fb3bf', '#f6ead0', '#f07a3a', '#8fce4a', '#c96fae', '#ffd84a', '#5a8fd0'];
        for (let j = 0; j < 2; j++) {
          white(b); b.move(0, 0.02 + j * 0.108, 0.045, () => b.box(0.66, 0.014, 0.06, { bevel: 0 }));
          for (let k = 0; k < 10; k++) {
            const [x, t, w] = [(k - 4.5) * 0.064, 0.05 + b.random() * 0.03, 0.044 + b.random() * 0.012];
            b.use(goods[(k * 3 + j * 5 + (k >> 2)) % goods.length], { glow: 1, vary: 0.03, snow: 0 }).move(x, 0.035 + j * 0.108, 0.066, () => b.face(box(w, t).map(([p, q]): Vec3 => [p, q, 0])).face([[-w / 2, t, 0], [w / 2, t, 0], [w / 2, t, -0.035], [-w / 2, t, -0.035]]));
          }
        }
      });
      // Le bac à glaces.
      b.move(-0.03, y0, -0.36, () => {
        b.use(MINT, { vary: 0.01, snow: 0.1 }); loft(b, oblong(0.4, 0.13, 0.05, 2), [[-0.01, 0], [0, 0.015], [0, 0.115]], false);
        metal(b, CHROME); loft(b, oblong(0.4, 0.13, 0.05, 2), [[0, 0.113], [0.007, 0.118], [0.004, 0.13], [-0.01, 0.13]], false);
        b.use('#c9f0f2', { glow: 1, vary: 0, snow: 0 }); loft(b, oblong(0.4, 0.13, 0.05, 2), [[-0.01, 0.12], [-0.014, 0.122]]);
        ['#ff9fb0', '#fff1c4', '#a8dca0', '#c98a5a', '#ffd84a'].forEach((c, k) => b.use(c, { vary: 0.02, snow: 0 }).move((k - 2) * 0.066, 0.125, 0, () => b.ball(0.027, 0.02, 0.035, { detail: 0 })));
      });
    },
    roof: (b) => {
      const nv = 6;
      const inside = (i: number, j: number): Builder | void => (j === nv - 1 ? ((i >> 1) % 2 ? cream(b, 0) : team(b, 0)) : b.use((i >> 1) % 2 ? '#fff3e2' : '#f8b3a6', { vary: 0.008, snow: 0.1 }));
      shell(b, scallop, ribs * 2, nv, 0.022, inside, (i, j) => (j === nv - 1 ? ((i >> 1) % 2 ? cream(b, 0) : team(b, 0)) : b.use((i >> 1) % 2 ? SHELLAC : POOL, { vary: 0.008, snow: 0.8 })), () => b.use(SHELLAC, { vary: 0, snow: 0.7 }));
      // Une ampoule au bout de chaque côte, la perle suspendue au milieu.
      lit(b, LAMP); for (let k = 0; k < ribs; k++) { const p = scallop((k + 0.5) / ribs, 1.0); b.move(p[0], p[1] + 0.01, p[2] + 0.004, () => b.ball(0.02, 0.02, 0.02, { detail: 0 })); }
      metal(b, CHROME); b.tube([[0, 0.38, -0.5], [0, 0.47, -0.47]], 0.012, 5);
      lit(b, '#fff3d6'); b.move(0, 0.55, -0.46, () => b.ball(0.075, 0.075, 0.075, { detail: 2 }));
      b.use(MUSTARD, { vary: 0, snow: 0.2 }).move(0, 0.462, -0.46, () => b.lathe([[0, -0.012], [0.05, 0.004], [0.06, 0.026], [0.05, 0.03]], 10));
      stalls(b, (s) => {
        b.move(-0.02 * s, LEVEL - RISE - 0.01, -0.05, () => b.turn(s < 0 ? Math.PI : 0, () => swanboat(b, s < 0 ? LEMON : POOL)));
        counter(b, () => white(b), () => metal(b, CHROME));
        taud(b, 5, () => white(b), (i) => (i % 2 ? white(b) : b.use(s < 0 ? LEMON : POOL, { vary: 0.01, snow: 0.6 })), 0.02);
      });
    },
    trade: (b) => b.move(0, RISE, 0, () => plain.trade(b)),
    decor: (b) => {
      for (const [u, c] of [[0.24, '#f0725c'], [0.33, '#f3c94e'], [0.67, '#f3c94e'], [0.76, '#f0725c']] as const) b.move(...polar(u, 0.72, LEVEL), () => { b.use(c, { vary: 0, snow: 0.3 }).ball(0.03, 0.028, 0.03, { detail: 1 }); });
      rush(b, 0.7, -0.36, 0.95, 2); rush(b, -0.68, -0.4, 1, 2); pads(b, -0.17, 0.2, 2, '#f7a8b8'); pads(b, 0.18, 0.08, 3);
      garland(b, (s) => [s * 0.26, 0.86, -0.66], () => white(b), 6);
    },
  };
};

/** Étoiles : la cloche de lotus ; une grande fleur penchée abrite l'étagère, l'eau goutte de ses pétales, deux barques-pétales pour étals. */
const blossomMarket = (plain: Craft): Craft => {
  const [y0, z0, crown0] = [0.14, -0.355, 0.75];
  const line = bend([[0.05, crown0 + 0.012], [0.2, crown0 - 0.005], [0.34, crown0 - 0.075], [0.42, crown0 - 0.19], [0.5, crown0 - 0.235]]);
  const slim = (v: number): number => (v < 0.72 ? 1 : 1 - ((v - 0.72) / 0.28) ** 1.7 * 0.82);
  return {
    seed: 4209,
    base: (b) => {
      basin(b, 6, shore(0.845, 2), 7);
      b.move(0, 0, z0, () => { ceramic(b); b.lathe([[0.36, -0.2], [0.41, 0.05], [0.425, y0 - 0.02], [0.41, y0 - 0.004], [0.39, y0 - 0.002]], 26); honey(b); b.lathe([[0.392, y0 - 0.003], [0, y0]], 26); lit(b, AQUA, 3); b.lathe([[0.418, 0.075], [0.4245, 0.09]], 26); });
      ceramic(b); loft(b, WHARF, [[-0.05, -0.1], [0, 0.05], [0.012, 0.066], [0, QUAY - 0.002], [-0.015, QUAY]]);
      // La place du porteur : tout est à plat, un anneau de lumière, une fleur au milieu.
      b.move(0, QUAY, 0.52, () => {
        for (let k = 0; k < 20; k++) { if (k % 2) ceramic(b); else tinted(b, 0.7); b.face([polar(k / 20, 0.125, 0.003), polar((k + 1) / 20, 0.125, 0.003), polar((k + 1) / 20, 0.17, 0.003), polar(k / 20, 0.17, 0.003)].reverse()); }
        lit(b, AQUA, 3); for (let k = 0; k < 20; k++) b.face([polar((k + 1) / 20, 0.11, 0.004), polar(k / 20, 0.11, 0.004), polar(k / 20, 0.125, 0.004), polar((k + 1) / 20, 0.125, 0.004)]);
        for (let k = 0; k < 6; k++) { b.use(k % 2 ? BLUSHED : '#fbe3d4', { vary: 0.01, snow: 0.6 }); b.face([[0, 0.004, 0], polar((k + 0.12) / 6, 0.06, 0.004), polar((k + 0.5) / 6, 0.098, 0.004), polar((k + 0.88) / 6, 0.06, 0.004)]); }
      });
      // Trois feuilles pour franchir le bassin.
      for (const [z, y, q] of [[0.215, 0.09, 0.075], [0.09, 0.115, 0.065]] as const) b.move(0, y, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[q * 0.6, -0.08], [q, -0.012], [q, 0], [0, 0.002]], 14); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[q, -0.008], [q * 1.05, 0], [q * 0.97, 0.004]], 14); });
      gangplank(b, () => ceramic(b, '#e8d5bd'));
    },
    walls: (b) => b.move(0, 0, z0, () => {
      // Des pétales dressés derrière l'étagère.
      corolla(b, 9, 0.125, bend([[0.33, 0.1], [0.395, 0.2], [0.41, 0.34], [0.37, 0.47]]), { nu: 2, nv: 4, skip: [0, 1, 2, 7, 8], spin: 0, tip: '#ee94aa', under: '#ffe9d8', thick: 0.014 });
      corolla(b, 9, 0.12, bend([[0.33, 0.1], [0.4, 0.17], [0.42, 0.25], [0.4, 0.33]]), { nu: 2, nv: 3, skip: [0, 1, 3, 4, 5, 6, 8], tip: '#ee94aa', under: '#ffe9d8', thick: 0.014 });
      const [u0, u1, n] = [0.27, 0.73, 14];
      ceramic(b); strip(b, arc(0.258, 0.292, 0.34, 0.292, u0, u1), n); strip(b, arc(0.34, 0.27, 0.258, 0.27, u0, u1), n);
      lit(b, AMBER); strip(b, arc(0.258, 0.292, 0.258, 0.27, u0, u1), n);
      honey(b); for (const u of [0.28, 0.42, 0.58, 0.72]) b.tube([polar(u, 0.3, y0), polar(u, 0.3, 0.28)], 0.014, 5);
      // La tige monte de l'eau et se courbe ; trois autres portent la fleur.
      b.use('#7fb98f', { vary: 0.02, snow: 0.3 });
      for (const [u, r0, r1] of [[0.12, 0.34, 0.07], [0.88, 0.34, 0.07], [0.37, 0.45, 0.06], [0.63, 0.45, 0.06]] as const) b.tube([polar(u, r0, u > 0.2 && u < 0.8 ? 0 : y0), polar(u, r0 + 0.03, 0.4), polar(u, r0 * 0.8, 0.62), polar(u, r1, crown0 - 0.02)], [0.024, 0.018, 0.016, 0.022], 6);
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => {
        // La cloche : neuf pétales retombants, la pointe retroussée et trempée dans la couleur du joueur.
        const n = 9;
        const nv = 5;
        for (let k = 0; k < n; k++) {
          const leaf = petal((k + 0.5) / n, 1.04 / n, line, slim);
          shell(b, (u, v) => { const p = leaf(1 - u, v); return [p[0], p[1] + 0.034 * Math.sin(u * Math.PI) * Math.min(1, v * 2 + 0.2) + (k % 2) * 0.012, p[2]]; }, 3, nv, 0.014, (_, j) => (j >= nv - 1 ? team(b, 0) : b.use(mix(CERAMIC, BLUSHED, clamp(j / (nv - 2), 0, 1) * 0.9 + (k % 2) * 0.1), { vary: 0.01, snow: 0.9 })), () => b.use('#fbe0da', { vary: 0.01, snow: 0 }), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
        }
        // Le calice.
        for (let k = 0; k < 6; k++) b.use('#7fb98f', { vary: 0.03, snow: 0.6 }).face([polar(k / 6 - 0.07, 0.07, crown0 + 0.03), polar(k / 6, 0.2, crown0 + 0.02), polar(k / 6 + 0.07, 0.07, crown0 + 0.03)].reverse());
        b.lathe([[0.14, crown0 + 0.012], [0.12, crown0 + 0.028], [0, crown0 + 0.03]], 12);
        for (const u of [0.5 / 9, 8.5 / 9, 2.5 / 9, 6.5 / 9]) fall(b, u, 0.02, [0.49, crown0 - 0.235], [0.505, LEVEL], 2);
      });
      stalls(b, (s) => {
        b.move(-0.03 * s, LEVEL - RISE - 0.012, -0.05, () => {
          canoe(b, 0.62, 0.3, 0.12, { out: '#f0a9b8', inside: '#fbe3d4', rim: GOLD, sheer: 1.5, glow: 0 });
          lit(b, AQUA, 3); both((q) => b.move(q * 0.31, 0.32, 0, () => b.ball(0.022, 0.026, 0.022, { detail: 0 })));
        });
        ceramic(b); b.move(0, 0, 0, () => loft(b, oblong(0.44, 0.2, 0.08, 2), [[-0.06, -0.03], [-0.04, 0.1], [0, 0.155], [0, 0.17], [-0.012, 0.18]]));
        taud(b, 5, () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }), (i) => b.use(i % 2 ? '#fbe3d4' : BLUSHED, { vary: 0.01, snow: 0.7 }), 0);
      });
    },
    trade: (b) => b.move(0, RISE, 0, () => plain.trade(b)),
    decor: (b) => {
      both((s) => {
        const at = swag([s * 0.17, crown0 - 0.02, z0 + 0.33], [s * 0.44, 0.66, 0.2], 0.05);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube(seq(5).map(at), 0.004, 3);
        for (let k = 0; k < 4; k++) { const p = at((k + 0.5) / 4); lit(b, k % 2 ? AMBER : AQUA); b.move(p[0], p[1] - 0.02, p[2], () => b.ball(0.016, 0.02, 0.016, { detail: 0 })); }
      });
      rush(b, 0.74, -0.2, 0.7); rush(b, -0.74, -0.18, 0.75); pads(b, -0.17, 0.16, 2, BLUSHED); pads(b, 0.18, 0.2, 2); carp(b, -0.15, 0.03, 1.0, 0.9, '#ffb27a');
    },
  };
};

// -------------------- le savoir, repris de la prairie

/** Une face tournée vers `out`, quel que soit l'ordre de ses coins. */
const toward = (b: Builder, p: readonly Vec3[], out: Vec3, light = 1): void => void b.face(dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), out) < 0 ? [...p].reverse() : p, light);
const STAINED = ['#4f9fd0', '#e2a248', '#5fb7a0', '#7f8fd8'] as const;
/** La rosace : des pétales de verre dans un cercle de pierre. */
function rose(b: Builder, r: number): void {
  b.use(ASHLAR[2], { vary: 0.03, snow: 0.3 });
  plate(b, round(r * 1.24, 18), 0.02);
  b.use(DARK, { snow: 0, vary: 0 }).face(round(r, 18).map(([x, y]): Vec3 => [x, y, 0.0215]).reverse());
  for (let k = 0; k < 8; k++) {
    const at = (a: number, q: number): Vec3 => [Math.sin(a) * q * r, Math.cos(a) * q * r, 0.024];
    const [a0, a1] = [((k + 0.07) * TAU) / 8, ((k + 0.93) * TAU) / 8];
    b.use(STAINED[k % 2], { glow: k % 2 ? 2 : 1, vary: 0.02, snow: 0 });
    toward(b, [at(a0 + 0.12, 0.38), at(a0, 0.72), at(a0 + 0.1, 0.92), at((a0 + a1) / 2, 0.97), at(a1 - 0.1, 0.92), at(a1, 0.72), at(a1 - 0.12, 0.38)], [0, 0, 1]);
  }
  team(b, 0);
  b.face(round(r * 0.3, 12).map(([x, y]): Vec3 => [x, y, 0.026]).reverse());
}
/** Une chouette perchée, face à +z. */
function owl(b: Builder): void {
  b.use('#9a6b45', { vary: 0.04, snow: 0.5 }).lathe([[0.03, 0], [0.056, 0.03], [0.058, 0.08], [0.046, 0.125], [0.05, 0.15], [0.036, 0.182], [0, 0.19]], 9);
  b.use('#efdcb8', { vary: 0.03, snow: 0.2 }).move(0, 0.062, 0.03, () => b.ball(0.038, 0.046, 0.032, { detail: 0 }));
  both((s) => {
    b.use('#fff6e2', { snow: 0 }).move(s * 0.022, 0.148, 0.037, () => b.ball(0.02, 0.02, 0.012, { detail: 1 }));
    b.use('#2a1c16', { snow: 0 }).move(s * 0.02, 0.148, 0.047, () => b.ball(0.009, 0.01, 0.006, { detail: 0 }));
    b.use('#7f5535', { vary: 0.04, snow: 0.4 }).move(s * 0.05, 0.075, -0.002, () => b.roll(s * 0.18, () => b.ball(0.016, 0.05, 0.034, { detail: 0 })));
    b.use('#7f5535', { snow: 0.3 }).move(s * 0.032, 0.172, 0.01, () => b.roll(-s * 0.4, () => b.lathe([[0.014, 0], [0, 0.034]], 4)));
  });
  b.use('#eeb03c', { snow: 0 }).move(0, 0.137, 0.045, () => b.pitch(1.9, () => b.lathe([[0.009, 0], [0, 0.024]], 4)));
}
/** Un volume fermé à plat, le dos vers -x : plats de cuir, tranche dorée, fermoir. */
function tome(b: Builder, w: number, h: number, d: number, leather: () => void, metal = BRASS): void {
  b.use('#f6e7c6', { vary: 0.03, snow: 0.2 }).move(w * 0.02, h * 0.12, 0, () => b.box(w * 0.94, h * 0.76, d * 0.93, { bevel: 0 }));
  leather();
  for (const y of [0, h * 0.86]) b.move(0, y, 0, () => b.box(w, h * 0.14, d, { bevel: 0 }));
  b.move(-w * 0.5, h * 0.5, 0, () => b.pitch(Math.PI / 2, () => b.size(0.45, 1, 1, () => b.lathe([[0, -d / 2], [h * 0.5, -d / 2], [h * 0.5, d / 2], [0, d / 2]], 8))));
  b.use(metal, { glow: 1, vary: 0, snow: 0.1 });
  for (const z of [-0.3, 0.3]) b.move(w * 0.42, h * 0.1, z * d, () => b.box(w * 0.2, h * 0.93, d * 0.09, { bevel: 0 }));
}
/** Un rouleau couché le long de x, son ruban à la couleur du joueur, ou à la sienne. */
function scroll(b: Builder, len: number, r: number, ribbon: boolean | string = true, n = 7): void {
  b.roll(Math.PI / 2, () => {
    b.use('#f3e3c0', { vary: 0.04, snow: 0.3 }).lathe([[0, -len / 2], [r, -len / 2], [r, len / 2], [0, len / 2]], n);
    if (ribbon) { if (ribbon === true) team(b, 0); else b.use(ribbon, { vary: 0, snow: 0.2 }); b.lathe([[r, -r * 0.7], [r * 1.12, -r * 0.6], [r * 1.12, r * 0.6], [r, r * 0.7]], n); }
  });
}
/** Une lunette de laiton pointée le long de y, le pied à l'origine, longue de `l`. */
function scope(b: Builder, l: number, r: number, metal: () => void): void {
  metal();
  b.lathe([[r * 0.6, -l * 0.12], [r * 0.6, l * 0.3], [r * 0.8, l * 0.32], [r * 0.8, l * 0.36]], 12);
  team(b, 0);
  b.lathe([[r * 0.78, l * 0.36], [r * 0.78, l * 0.62]], 12);
  metal();
  b.lathe([[r * 0.9, l * 0.62], [r, l * 0.64], [r, l * 0.9], [r * 1.22, l * 0.92], [r * 1.22, l], [r * 0.98, l]], 12);
  b.use('#bfe6f2', { glow: 1, vary: 0, snow: 0 }).lathe([[r, l * 0.965], [0, l * 0.985]], 12);
}

// ================================================================ savoirs

/** La vasque où l'on lit le ciel dans l'eau : la même idée depuis l'âge de pierre. */
function skybowl(b: Builder, r: number, h: number, side: () => void, lip: () => void, water = '#2f6a8c'): void {
  side(); b.lathe([[r * 0.6, -0.03], [r * 0.72, h * 0.12], [r * 0.93, h * 0.6], [r * 0.98, h * 0.86]], 16);
  lip(); b.lathe([[r * 0.97, h * 0.82], [r * 1.07, h * 0.92], [r * 1.03, h * 1.03], [r * 0.92, h * 1.03], [r * 0.88, h * 0.84]], 16);
  b.use(water, { glow: 1, vary: 0.01, snow: 0 }).lathe([[r * 0.92, h * 0.9], [0, h * 0.905]], 16);
  b.use('#ffd873', { glow: 1, vary: 0, snow: 0 }); b.lathe([[r * 0.7, h * 0.93], [r * 0.61, h * 0.93]], 18); b.move(r * 0.1, 0, r * 0.06, () => b.lathe([[r * 0.25, h * 0.93], [0, h * 0.935]], 9));
  b.use('#e8f7f3', { glow: 1, vary: 0, snow: 0 });
  for (const [x, z, q] of [[-0.4, 0.27, 0.075], [0.48, -0.2, 0.065], [-0.26, -0.38, 0.085], [0.36, 0.42, 0.06]]) b.face([[(x - q) * r, h * 0.94, z * r], [x * r, h * 0.94, (z + q) * r], [(x + q) * r, h * 0.94, z * r], [x * r, h * 0.94, (z - q) * r]]);
}
/** Le parvis rond d'une école flottante, droit du côté de la maison. */
const FORUM: readonly Flat[] = [[0.6, 0.27], [0.47, 0.13], [-0.47, 0.13], [-0.6, 0.27], [-0.53, 0.45], [-0.36, 0.6], [-0.12, 0.69], [0.12, 0.69], [0.36, 0.6], [0.53, 0.45]];

/** Bronze : l'école de roseau ; un berceau en croissant sur ses pieux, les rouleaux au sec, le ciel dans une vasque de bronze. */
const reedSchool = (plain: Craft): Craft => {
  const y0 = 0.1;
  const [a0, a1, mid, half] = [0.165, 0.835, 0.515, 0.145];
  const barrel = (inward: boolean, from = 0): Spot => (u, v) => {
    const [a, w] = [lerp(a0, a1, inward ? 1 - u : u), lerp(from, 1, v) * Math.PI * 0.5];
    return polar(a, mid + (inward ? -1 : 1) * half * Math.max(0, Math.cos(w)) ** 0.8, y0 + 0.08 + 0.43 * (1 - 0.14 * Math.cos(a * TAU)) * Math.sin(w));
  };
  const [outer, inner, low] = [barrel(false), barrel(true, 0.5), barrel(true)];
  return {
    seed: 4211,
    base: (b) => {
      basin(b, 2, shore(0.83, 2), 9);
      boards(b, y0, -0.65, 0.65, disk(0.66), DECKS[2], 0.093);
      oaks(b, [0.05, 0.13, 0.22, 0.35, 0.65, 0.78, 0.87, 0.95].map((u): Flat => { const p = polar(u, 0.64); return [p[0], p[2]]; }), (k) => (k === 0 || k === 7 ? 0.24 : 0.07), 0.03);
      oaken(b); bar(b, [0, y0 - 0.012, 0.61], [0, 0.05, 0.81], 0.26, 0.022, [1, 0, 0]);
      b.move(0, y0, 0, () => skybowl(b, 0.175, 0.115, () => metal(b, '#b9763a'), () => metal(b, RING)));
    },
    walls: (b) => {
      // Le fond de natte, une étagère, les rouleaux rangés.
      b.use('#b59b56', { vary: 0.03, snow: 0.1 }); strip(b, arc(0.56, y0, 0.56, 0.44, a1 - 0.01, a0 + 0.01), 18);
      b.use('#8a6236', { vary: 0.04, snow: 0.2 });
      for (const y of [0.17, 0.29]) { strip(b, arc(0.558, y, 0.45, y, 0.22, 0.78), 14); strip(b, arc(0.45, y - 0.018, 0.45, y, 0.78, 0.22), 14); }
      for (let k = 0; k < 11; k++) for (const [j, y] of [0.17, 0.29].entries()) if ((k * 5 + j * 3) % 7 > 1) around(b, 0.25 + k * 0.05, 0.505, y + 0.027, () => b.turn(Math.PI / 2, () => scroll(b, 0.1, 0.027, (k + j) % 2 === 0, 5)));
      // Les arches de gerbes, d'un bord à l'autre du croissant.
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        const a = lerp(a0, a1, f) * TAU;
        const path = [...[0, 0.25, 0.5, 0.75].map((v) => over(outer, f, v, 0.055)), over(outer, f, 0.99, 0.055), ...[0.75, 0.5, 0.25, 0].map((v) => over(low, 1 - f, v, 0.05))];
        const last = path[path.length - 1];
        bundle(b, [[path[0][0], y0 - 0.02, path[0][2]], ...path, [last[0], y0 - 0.02, last[2]]], 0.026, [Math.cos(a), 0, -Math.sin(a)], 5, DRY, false);
        for (const k of [1, 3, 6, 8]) cuff(b, path[k - 1], sub(path[k], path[k - 1]), 0.034, [Math.cos(a), 0, -Math.sin(a)], 5);
      }
    },
    roof: (b) => {
      for (const [u0, u1] of [[0, 0.33], [0.33, 0.67], [0.67, 1]]) { thatch(b, outer, { rows: 3, width: 0.14, u0, u1 }); thatch(b, inner, { rows: 2, width: 0.14, u0, u1 }); }
      frieze(b, outer, 0.5, 0.8, 19, 0.096, 0.14);
      const ridge = seq(14).map((f) => { const p = outer(f, 1); return [p[0], p[1] + 0.045, p[2]] as Vec3; });
      bundle(b, ridge, ridge.map((_, k) => (k % 14 ? 0.036 : 0.026)), [0, 1, 0], 6, '#e3cf85');
      for (const k of [0, 14]) { const p = ridge[k]; const q = ridge[k ? 13 : 1]; b.move(p[0], p[1], p[2], () => b.turn(Math.atan2(-(p[2] - q[2]), p[0] - q[0]), () => beak(b, 0.72))); }
    },
    trade: (b) => b.move(0, y0, 0, () => plain.trade(b)),
    decor: (b) => {
      b.move(0, y0, 0, () => plain.decor(b));
      rush(b, 0.74, 0.18, 0.9, 2); rush(b, -0.75, 0.06, 1, 2); rush(b, -0.485, -0.56, 1.1, 2); rush(b, 0.6, -0.46, 1, 2);
      pads(b, -0.38, 0.65, 3, '#f1a9bd'); pads(b, 0.36, 0.66, 2);
    },
  };
};

/** Moyen Âge : le scriptorium sur pilotis ; la rosace sous un sourcil de chaume, la barque aux livres, la cabane où l'on lit seul. */
const mereCollege = (plain: Craft): Craft => {
  const [y0, z0, w, d, y1] = [0.1, -0.32, 0.48, 0.44, 0.58];
  const roof = bonnet({ z: z0, w: 0.82, d: 0.78, round: 0.24, low: y1 - 0.05, high: 1.05, ridge: 0.11, brows: [[0, 0.075, 0.235]], belly: 0.035 });
  const [hx, hz] = [-0.51, -0.13];
  const cap = crown({ x: hx, z: hz, rx: 0.185, low: 0.41, high: 0.7, belly: 0.07 });
  const span = (z: number): Flat => { const x = z > 0.1 ? Math.min(0.56, Math.sqrt(Math.max(0.01, 0.5 - z * z))) : z > -0.06 ? 0.2 : 0.3; return [z < 0.1 && z > -0.22 ? -0.55 : -x, x]; };
  return {
    seed: 4213,
    base: (b) => {
      basin(b, 3, shore(0.83, 1), 9);
      boards(b, y0, -0.62, 0.7, span, DECKS[3], 0.095, 0.03);
      trestles(b, [[-0.26, -0.58], [0.26, -0.58], [0.26, -0.1], [-0.26, -0.1], [-0.48, 0.2], [0.48, 0.2], [0.33, 0.55], [-0.33, 0.55]], 0.075, [[0, 1], [1, 2], [4, 7], [5, 6]], 0.052);
      oak(b); bar(b, [0, y0 - 0.012, 0.64], [0, 0.05, 0.81], 0.26, 0.022, [1, 0, 0]);
      b.move(0, y0, 0.38, () => skybowl(b, 0.14, 0.12, () => b.use(ASHLAR[1], { vary: 0.04, snow: 0.5 }), () => b.use(ASHLAR[2], { vary: 0.03, snow: 0.6 })));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.use(LIMED, { vary: 0.02, snow: 0.2 }); loft(b, oblong(w, d), [[0, y0], [0, y1 + 0.05]], false);
        walls(b, w, d, (len, side) => {
          if (side) {
            framed(b, len, y0, y1 + 0.02, side === 2 ? 4 : 3, { t: 0.032, brace: 'ends' });
            if (side !== 2) for (const x of [-0.074, 0.074]) b.move(x, 0.24, 0.006, () => sash(b, 0.075, 0.24, { frame: OAK, round: true, lit: x > 0, bars: [1, 2], pane: x > 0 ? LAMP : STAINED[0] }));
            return;
          }
          // La façade monte jusque sous le sourcil : la porte, puis la rosace.
          b.use(LIMED, { vary: 0.02, snow: 0.2 }); plate(b, [[-0.17, y1 - 0.02], [0.17, y1 - 0.02], [0.15, 0.72], [0.08, 0.79], [-0.08, 0.79], [-0.15, 0.72]], 0.012);
          oak(b); both((s) => { b.move(s * (len / 2 - 0.016), y0, 0.005, () => b.box(0.034, y1 - y0, 0.026, { bevel: 0 })); timber(b, s * 0.165, y0, s * 0.165, y1 + 0.02, 0.03, 0.022); timber(b, s * 0.16, y1 + 0.0, s * 0.1, 0.77, 0.026, 0.024); });
          timber(b, -len / 2, 0.435, len / 2, 0.435, 0.032, 0.022);
          b.move(0, 0.61, 0.012, () => rose(b, 0.108));
          b.move(0, y0 - 0.02, 0.002, () => roundDoor(b, 0.135, { frame: OAK, sill: ASHLAR[1], metal: '#4a4a50', step: 0.07 }));
        });
      });
      // La cabane de lecture, ronde, sur quatre pieux, sa fenêtre allumée.
      b.move(hx, 0, hz, () => {
        oak(b); for (let k = 0; k < 4; k++) { const p = polar(k / 4 + 0.125, 0.12); b.tube([[p[0] * 1.2, -0.3, p[2] * 1.2], [p[0], 0.2, p[2]]], 0.02, 5); }
        b.use(LIMED, { vary: 0.03, snow: 0.2 }).lathe([[0.14, y0 + 0.06], [0.135, 0.46]], 10, { smooth: false });
        oak(b); b.lathe([[0.15, y0 + 0.04], [0.155, y0 + 0.05], [0.155, y0 + 0.075], [0.14, y0 + 0.08]], 10, { smooth: false }); for (let k = 0; k < 10; k++) if (k !== 1) b.tube([polar(k / 10, 0.14, y0 + 0.06), polar(k / 10, 0.136, 0.44)], 0.012, 4);
        around(b, 0.1, 0.132, 0.25, () => sash(b, 0.075, 0.12, { frame: OAK, round: true, lit: true, bars: [1, 1] }));
      });
    },
    roof: (b) => {
      combed(b, roof, { n: 32, rows: 4, thick: 0.065 });
      crest(b, roof, 16, { v0: 0.55, v1: 0.84, thick: 0.065, point: 0.12 });
      thatch(b, cap, { rows: 2, width: 0.13, thick: 0.03, low: STRAW3.low, high: STRAW3.high });
      tinted(b, 0.6); b.move(hx, 0.7, hz, () => b.lathe([[0.05, -0.045], [0.052, -0.02], [0.03, 0.02], [0.012, 0.05], [0, 0.1]], 8));
    },
    trade: (b) => b.move(0, y0, 0, () => plain.trade(b)),
    decor: (b) => {
      // La chouette sur ses livres ; à droite, la barque-bibliothèque sous son taud.
      b.move(0.41, y0, 0.42, () => b.turn(-0.4, () => {
        for (const [y, yaw, l, c] of [[0.0, 0.1, 0.16, '#3f6f9a'], [0.05, -0.2, 0.14, '#8f3f35']] as const) b.move(0, y + 0.002, 0, () => b.turn(yaw, () => tome(b, l, 0.047, l * 0.74, () => b.use(c, { vary: 0.03, snow: 0.4 }))));
        b.move(0, 0.1, 0, () => owl(b));
      }));
      b.move(0.545, 0.012, -0.13, () => b.turn(-Math.PI / 2 + 0.28, () => {
        canoe(b, 0.56, 0.23, 0.11, { out: '#5e4430', inside: '#94724a', rim: '#b98f5c', sheer: 0.7 });
        for (let k = 0; k < 7; k++) b.use(['#3f6f9a', '#b5482f', '#e0b45c', '#5fa08a', '#7d4f96'][k % 5], { vary: 0.05, snow: 0.2 }).move(-0.13 + k * 0.042, 0.05, 0.01, () => b.box(0.034, 0.12 - (k % 3) * 0.014, 0.1, { bevel: 0 }));
        const hood: Spot = (u, v) => { const a = (v - 0.5) * Math.PI; return [(u - 0.5) * 0.3 - 0.01, 0.13 + Math.cos(a) * 0.17, -Math.sin(a) * 0.115]; };
        cloth(b, hood, 4, 4, striped(b));
      }));
      rush(b, 0.6, -0.5, 1.1, 2); rush(b, -0.55, -0.5, 1.05, 2); rush(b, -0.75, 0.2, 0.9, 2); rush(b, 0.75, 0.24, 0.85, 1);
      pads(b, -0.6, 0.42, 3, '#fff0d8'); pads(b, 0.38, -0.02, 2); duck(b, 0.62, 0.4, 2.2, true, 0.8);
    },
  };
};

/** Industrie : la station hydrologique ; un caisson riveté sous coupole de zinc, deux serres à roseaux flottantes, la cloche à plongeur. */
const hydroAcademy = (plain: Craft): Craft => {
  const [y0, z0, r] = [0.11, -0.27, 0.325];
  const [e0, e1] = [0.69, 1.05];
  const dome: Spot = (u, v) => polar(u, (r + 0.03) * Math.max(0.02, Math.cos(v * 1.4)) ** 0.9, e0 + (e1 - e0) * Math.sin(v * 1.4) * 1.015);
  return {
    seed: 4215,
    base: (b) => {
      basin(b, 4, shore(0.83, 2), 9);
      b.use(PLATE, { vary: 0.03, snow: 0.3 }); loft(b, FORUM, [[-0.03, -0.1], [0, 0.05], [0, 0.078]], false);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 }); loft(b, FORUM, [[0, 0.076], [0.015, 0.08], [0.015, y0 - 0.005], [0, y0]]);
      boards(b, y0 + 0.006, 0.17, 0.66, (z) => { const x = Math.min(0.5, Math.sqrt(Math.max(0.01, 0.43 - z * z)) - 0.02); return [-x, x]; }, DECKS[4], 0.082, 0.012);
      metal(b, '#6d8583'); rivets(b, [-0.1, 0.06, 0.691], [0.1, 0.06, 0.691], 4, [0, 0, 1], 0.009);
      b.use(DECKS[4][0], { vary: 0.03, snow: 0.8 }); bar(b, [0, y0 - 0.012, 0.66], [0, 0.055, 0.82], 0.26, 0.022, [1, 0, 0]);
      b.move(0, y0, 0.475, () => skybowl(b, 0.125, 0.11, () => iron(b), () => metal(b, BRASS)));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        // Le caisson : la rouille au ras de l'eau, deux viroles de tôle, un bandeau de verre.
        b.use(RUST, { vary: 0.03, snow: 0.1 }).lathe([[r + 0.01, -0.2], [r + 0.02, 0.05], [r + 0.02, 0.07]], 24);
        b.use(PLATE, { vary: 0.03, snow: 0.3 }).lathe([[r + 0.02, 0.07], [r + 0.02, 0.35]], 24);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[r + 0.02, 0.35], [r + 0.035, 0.355], [r + 0.035, 0.378], [r, 0.385]], 24);
        b.use('#4a6a6c', { vary: 0.03, snow: 0.3 }).lathe([[r, 0.38], [r, 0.63]], 24);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[r, 0.625], [r + 0.03, 0.64], [r + 0.045, 0.66], [r + 0.045, 0.685], [r + 0.01, 0.695]], 24);
        metal(b, '#7f9896');
        for (let k = 0; k < 24; k += 2) b.turn(((k + 0.5) / 24) * TAU, () => { for (const [y, q] of [[0.1, 0.02], [0.33, 0.02], [0.405, 0]]) rivets(b, [-0.03, y, r + q - 0.0015], [0.03, y, r + q - 0.0015], 2, [0, 0, 1], 0.008); });
        for (let k = 0; k < 9; k++) around(b, 0.14 + k * 0.09, r - 0.002, 0.415, () => sash(b, 0.085, 0.185, { frame: DRESSED, round: true, lit: k % 3 === 1, bars: [1, 2], edge: 0.016 }));
        for (const [k, u] of [0.17, 0.27, 0.39, 0.61, 0.73, 0.83].entries()) around(b, u, r + 0.02, 0.215, () => porthole(b, 0.045, { ring: () => metal(b, BRASS), pane: k % 2 ? '#6fd3c8' : LAMP, glow: k % 2 ? 1 : 2 }));
      });
      // Le porche de fonte, la porte ronde.
      b.move(0, 0, z0 + r - 0.02, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 }); b.move(0, 0.05, 0.03, () => b.box(0.36, 0.41, 0.12, { bevel: 0 }));
        b.move(0, y0 - 0.02, 0.092, () => roundDoor(b, 0.135, { frame: DRESSED, sill: DRESSED, metal: BRASS, step: 0.05 }));
        both((s) => { iron(b); b.move(s * 0.16, y0, 0.2, () => b.lathe([[0.024, 0], [0.022, 0.03], [0.012, 0.04], [0.011, 0.27], [0.026, 0.31]], 7)); });
      });
      // Les deux serres flottantes, leurs roseaux au chaud.
      both((s) => b.move(s * 0.545, 0, -0.17, () => b.turn(s * 0.25, () => {
        b.turn(Math.PI / 2, () => pontoon(b, 0.42, 0.23, 0.115, { r: 0.03, stud: 0.1 }));
        b.use('#6b5a40', { vary: 0.04, snow: 0.2 }).move(0, 0.1, 0, () => b.box(0.18, 0.03, 0.36, { bevel: 0 }));
        for (let k = 0; k < 7; k++) b.use(k % 2 ? '#6fa04a' : '#9cc25c', { vary: 0.08, snow: 0.1 }).move(((k * 2) % 3 - 1) * 0.052, 0.125, (k - 3) * 0.05, () => b.lathe([[0.032, 0], [0.026, 0.07], [0, 0.13 + (k % 3) * 0.018]], 5, { smooth: false }));
        b.turn(Math.PI / 2, () => {
          const vault: Spot = (u, v) => { const a = (v - 0.5) * Math.PI; return [(u - 0.5) * 0.38, 0.2 + Math.cos(a) * 0.12 - (v < 0.02 || v > 0.98 ? 0.085 : 0), -Math.sin(a) * 0.1]; };
          iron(b);
          for (const u of [0, 0.33, 0.67, 1]) b.tube(seq(6).map((v) => vault(u, v)), 0.008, 4);
          for (const v of [0, 0.33, 0.5, 0.67, 1]) b.tube([vault(0, v), vault(1, v)], 0.006, 3);
          // La moitié des vitres au moins reste ouverte : on voit les roseaux.
          for (let i = 0; i < 3; i++) for (const j of [2, 3]) { if (i === 1 && j === 2) continue; b.use('#bfe6ea', { glow: 1, vary: 0.03, snow: 0.3 }).face([vault(i / 3, j / 6), vault((i + 1) / 3, j / 6), vault((i + 1) / 3, (j + 1) / 6), vault(i / 3, (j + 1) / 6)]); }
        });
      })));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        seamed(b, dome, 18, 4, { paint: (i, j) => (i === 2 && j < 3 ? b.use('#23303a', { vary: 0, snow: 0 }) : j === 1 ? (i % 2 ? cream(b, 0) : team(b, 0)) : b.use(ZINC[(i * 2 + j) % 3], { vary: 0.03, snow: 0.9 })), closed: true });
        const eye = polar(2.5 / 18, 0.78, 0.55);
        upright(b, [eye[0] * 0.15, 0.7 + eye[1] * 0.15, eye[2] * 0.15], [eye[0], 0.7 + eye[1], eye[2]], () => scope(b, 0.52, 0.054, () => metal(b, BRASS)));
        // La lanterne qui porte le planétaire.
        b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.1, 1.02], [0.1, 1.065], [0.08, 1.07]], 12);
        lit(b, LAMP); b.lathe([[0.07, 1.06], [0.07, 1.15]], 10);
        iron(b); for (let k = 0; k < 6; k++) b.tube([polar(k / 6, 0.075, 1.06), polar(k / 6, 0.075, 1.16)], 0.007, 3);
        b.use(COPPER, { vary: 0.03, snow: 0.6 }).lathe([[0.1, 1.145], [0.095, 1.165], [0.05, 1.2], [0.034, 1.235]], 12);
      });
      // La marquise du porche.
      awning(b, 0.42, [0.5, z0 + r + 0.05], [0.425, z0 + r + 0.225], 7, 1.04, 0.01);
    },
    trade: (b) => b.move(0, y0, 0, () => plain.trade(b)),
    decor: (b) => {
      // La cloche à plongeur, à demi dans l'eau, pendue à son bossoir.
      b.move(0.6, 0, 0.27, () => {
        iron(b); b.tube([[-0.12, y0, 0.03], [-0.12, 0.42, 0.03], [-0.08, 0.5, 0.025], [0.03, 0.52, 0.01]], [0.02, 0.015, 0.013, 0.01], 6);
        b.tube([[0.03, 0.52, 0.01], [0.03, 0.27, 0.01]], 0.006, 4);
        b.move(0.03, 0.02, 0.01, () => {
          metal(b, BRASS); b.lathe([[0.1, 0], [0.105, 0.02], [0.09, 0.03], [0.085, 0.13], [0.06, 0.19], [0.02, 0.22], [0.02, 0.25]], 12);
          tinted(b); b.lathe([[0.0885, 0.075], [0.092, 0.08], [0.09, 0.105], [0.087, 0.11]], 12);
          b.move(0, 0.13, 0.078, () => b.pitch(-0.25, () => porthole(b, 0.03, { ring: () => iron(b), pane: LAMP, glow: 2 })));
        });
      });
      gaslight(b, -0.25, 0.6, 0.4); gaslight(b, 0.25, 0.6, 0.4);
      rush(b, -0.72, 0.18, 0.9, 2); rush(b, -0.35, -0.7, 1, 2); rush(b, 0.42, -0.66, 1, 2);
      pads(b, 0.68, 0.06, 2); pads(b, -0.62, 0.42, 3, '#f7d774');
    },
  };
};

/** Un dôme de triangles (icosaèdre coupé en deux fois) ; `paint` choisit chaque panneau d'après son centre. */
function geodesic(b: Builder, r: number, high: number, paint: (k: number, c: Vec3) => boolean, strut: () => void, t = 0.009): void {
  const on = ([x, y, z]: Vec3): Vec3 => [x * r, y * high, z * r];
  const [q, h] = [0.8944, 0.4472];
  const [up, low] = [0, 0.5].map((s, i) => Array.from({ length: 6 }, (_, k): Vec3 => polar((k + s) / 5, q, i ? -h : h)));
  const faces: Vec3[][] = [];
  for (let k = 0; k < 5; k++) faces.push([[0, 1, 0], up[k], up[k + 1]], [up[k], low[k], up[k + 1]], [up[k + 1], low[k], low[k + 1]]);
  const half = (a: Vec3, c: Vec3): Vec3 => unit(along(a, c, 0.5));
  const seen = new Set<string>();
  let k = 0;
  for (const [a, c, d] of faces) {
    const [m, n, o] = [half(a, c), half(c, d), half(d, a)];
    for (const f of [[a, m, o], [m, c, n], [o, n, d], [m, n, o]]) {
      const mid: Vec3 = [0, 1, 2].map((i) => (f[0][i] + f[1][i] + f[2][i]) / 3) as unknown as Vec3;
      if (mid[1] < 0) continue;
      const flip = cross(sub(f[1], f[0]), sub(f[2], f[0])).reduce((s, v, i) => s + v * mid[i], 0) < 0;
      if (!paint(k++, mid)) continue;
      b.face((flip ? [...f].reverse() : f).map(on));
      f.forEach((p, i) => { const e = f[(i + 1) % 3]; const key = [p, e].map((v) => v.map((x) => (Math.round(x * 50) || 0)).join()).sort().join('|'); if (seen.has(key)) return; seen.add(key); strut(); b.tube([on(p), on(e)], t, 3); });
    }
  }
}
/** Un flamant rose sur une patte, le bec vers +x. */
function flamingo(b: Builder, x: number, z: number, yaw: number, s = 1): void {
  b.move(x, 0, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#f0808a', { vary: 0.02, snow: 0 }).tube([[0, 0, 0], [0, 0.2, 0]], 0.007, 4).tube([[0.005, 0.2, 0.015], [0.06, 0.13, 0.02], [0.0, 0.1, 0.01]], 0.007, 4);
    b.use('#f79aa6', { vary: 0.03, snow: 0.4 }).move(0, 0.235, 0, () => b.roll(0.2, () => b.ball(0.085, 0.05, 0.05, { detail: 1 })));
    b.tube([[0.06, 0.25, 0], [0.11, 0.3, 0], [0.075, 0.37, 0], [0.085, 0.43, 0], [0.12, 0.445, 0]], [0.026, 0.018, 0.015, 0.016, 0.022], 6);
    b.use('#fbe6dc', { vary: 0, snow: 0 }).tube([[0.13, 0.443, 0], [0.165, 0.425, 0]], [0.016, 0.012], 5);
    b.use(DARK, { vary: 0, snow: 0 }).tube([[0.165, 0.425, 0], [0.175, 0.39, 0]], [0.012, 0.003], 5);
    b.use('#e76d80', { vary: 0.04, snow: 0.3 }).blade([-0.05, 0.25, 0], [-1, 0.1, 0], 0.09, 0.05, [0, 1, 0.2]);
  })));
}
/** Atome : le laboratoire flottant ; un dôme de triangles sur son bourrelet pastel, trois bouées enfilées portent l'atome, les flamants écoutent. */
const marineLab = (plain: Craft): Craft => {
  const [y0, z0, up] = [0.1, -0.18, 0.07];
  return {
    seed: 4217,
    base: (b) => {
      basin(b, 5, shore(0.83, 3), 9);
      b.move(0, 0, z0, () => {
        donut(b, 0.455, 0.085, 0.06, 30, 8, (i) => (i % 6 < 3 ? b.use(LEMON, { vary: 0.005, snow: 0.5 }) : white(b)));
        white(b); b.lathe([[0.46, 0.13], [0, 0.135]], 26);
      });
      b.use(PINK, { vary: 0.01, snow: 0.4 }); loft(b, FORUM, [[-0.05, -0.1], [-0.008, 0.04], [0, 0.06]], false);
      white(b); loft(b, FORUM, [[0, 0.058], [0.018, 0.064], [0.016, y0 - 0.004], [0, y0]], false);
      b.use('#f4e7cf', { vary: 0.01, snow: 0.8 }); loft(b, FORUM, [[0.001, y0 - 0.001], [-0.02, y0]]);
      b.use(TEAK, { vary: 0.03, snow: 0.6 }); bar(b, [0, y0 - 0.012, 0.66], [0, 0.055, 0.82], 0.26, 0.022, [1, 0, 0]);
      b.move(0, y0, 0.41, () => { skybowl(b, 0.135, 0.09, () => b.use(MINT, { vary: 0.01, snow: 0.4 }), () => white(b), '#3a86b8'); });
    },
    walls: (b) => b.move(0, 0.125, z0, () => {
      geodesic(b, 0.4, 0.5, (k, c) => {
        if (c[2] > 0.72 && c[1] < 0.5 && Math.abs(c[0]) < 0.35) return false;
        const m = (k * 7) % 11;
        if (m === 3 || m === 8) lit(b, LAMP); else if (m === 1 || m === 6) tinted(b, 0.5); else if (m === 2 || m === 9) b.use(MINT, { vary: 0.02, snow: 0.6 }); else if (m === 5) b.use(LEMON, { vary: 0.02, snow: 0.6 }); else if (m === 0) white(b); else b.use(GLASS, { glow: 1, vary: 0.05, snow: 0.2 });
        return true;
      }, () => white(b), 0.011);
      // Le sas : un tunnel court, la porte ronde au bout.
      b.move(0, 0, 0.17, () => {
        white(b); plate(b, arch(0.36, 0.36, 10), 0.2);
        b.move(0, 0, 0.2, () => { tinted(b); plate(b, arch(0.36, 0.36, 10), 0.012); white(b); b.move(0, 0, 0.012, () => plate(b, arch(0.31, 0.335, 10), 0.004)); });
        b.move(0, 0, 0.218, () => roundDoor(b, 0.125, { frame: SHELLAC, sill: SHELLAC, step: 0.03, leaf: () => { b.use(MINT, { vary: 0.01, snow: 0.1 }); plate(b, disc(0.115, 0.135), 0.008); b.move(0, 0.135, 0.008, () => porthole(b, 0.05, { pane: LAMP, glow: 2 })); } }));
      });
    }),
    roof: (b) => b.move(0, 0, z0, () => {
      // Trois bouées enfilées sur le mât.
      metal(b, CHROME); b.lathe([[0.07, 0.6], [0.035, 0.66], [0.03, 0.97], [0.036, 1.0]], 9);
      for (const [r, t, y] of [[0.105, 0.06, 0.665], [0.078, 0.047, 0.768], [0.055, 0.037, 0.848]]) donut(b, r, t, y, 14, 7, (i) => (((i >> 1) + (r < 0.09 && r > 0.06 ? 1 : 0)) % 2 ? cream(b, 0) : team(b, 0)));
      b.use(MUSTARD, { vary: 0, snow: 0.4 }).lathe([[0.03, 0.88], [0.055, 0.9], [0.055, 0.925], [0.03, 0.945]], 10);
    }),
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      flamingo(b, 0.66, 0.16, 2.5, 1); flamingo(b, 0.7, -0.08, 3.4, 0.85);
      // Deux colonnes d'algues qui montent en bulles.
      for (const [x, z, h] of [[-0.6, -0.24, 0.36], [-0.65, -0.05, 0.28]]) b.move(x, 0, z, () => {
        b.use(MINT, { vary: 0, snow: 0.4 }).lathe([[0.07, -0.1], [0.075, 0.07], [0.06, 0.09]], 12);
        b.use('#7fd08a', { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.052, 0.09], [0.052, h]], 12);
        white(b); b.lathe([[0.062, h - 0.005], [0.062, h + 0.02], [0.03, h + 0.045], [0, h + 0.05]], 12);
        b.use('#e6fff0', { glow: 1, vary: 0, snow: 0 }); for (let k = 0; k < 4; k++) { const p = polar(k * 0.13 - 0.12, 0.052, lerp(0.13, h - 0.04, k / 3)); b.move(p[0], p[1], p[2], () => b.ball(0.012, 0.012, 0.012, { detail: 0 })); }
      });
      agave(b, 0.48, y0 - 0.005, 0.33, 0.1, 8);
      rush(b, -0.42, -0.64, 0.95, 2); rush(b, 0.45, -0.62, 0.95, 2); pads(b, 0.62, 0.42, 3, '#f7a8b8'); pads(b, -0.66, 0.38, 2);
    },
  };
};

/** Étoiles : l'amphithéâtre de pluie ; un rideau d'eau tendu entre des tiges de lotus, la constellation du héron s'y dessine. */
const rainCircle = (plain: Craft): Craft => {
  const [up, y0] = [0.05, 0.112];
  const us = seq(6).map((f) => lerp(0.17, 0.83, f));
  const tall = (u: number): number => 0.61 - 0.27 * Math.cos(u * TAU);
  const wall = (u: number, f: number, lift = 0): Vec3 => polar(u, 0.64 + 0.045 * Math.sin(f * Math.PI) - 0.02 * f + lift, lerp(LEVEL, tall(u), f));
  return {
    seed: 4219,
    base: (b) => {
      basin(b, 6, shore(0.83, 1), 8);
      lily(b, 0.55, y0, { n: 32, notch: 0.62, veins: 10, rim: 0.035 });
      ceramic(b); b.lathe([[0.5, y0 - 0.02], [0.44, -0.15]].map(([x, y]): Flat => [x, y]).reverse(), 24);
      b.move(0, y0, 0, () => { skybowl(b, 0.155, 0.1, () => ceramic(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }), '#2a5f8f'); lit(b, AQUA, 3); b.lathe([[0.146, 0.055], [0.15, 0.064]], 20); });
      // Une petite feuille pour la lunette, trois pour venir.
      for (const [x, z, q, y] of [[0.4, 0.43, 0.125, 0.075], [0, 0.625, 0.1, 0.09], [0, 0.77, 0.08, 0.07]]) b.move(x, y, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[q * 0.6, -0.08], [q, -0.012], [q, 0], [0, 0.002]], 16); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[q, -0.008], [q * 1.04, 0], [q * 0.97, 0.004]], 16); });
    },
    walls: (b) => {
      // Le rideau d'eau, d'une tige à l'autre, vu des deux côtés ; des filets plus clairs y courent.
      const n = 24;
      for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
        const [p, q] = [lerp(us[0], us[6], i / n), lerp(us[0], us[6], (i + 1) / n)];
        const quad = [wall(p, (j + 1) / 4), wall(q, (j + 1) / 4), wall(q, j / 4), wall(p, j / 4)];
        b.use(mix('#3a93b0', '#9be6e2', j * 0.17 + [0, 0.14, 0.06, 0.2, 0.1][(i * 2) % 5]), { glow: 1, vary: 0.02, snow: 0 }).face([...quad].reverse()).face(quad);
      }
      for (let i = 0; i < 14; i++) { const u = lerp(us[0] + 0.02, us[6] - 0.02, (i + 0.5) / 14); const [f0, f1] = [0.12 + (i % 3) * 0.14, 0.72 + (i % 4) * 0.07]; for (const s of [-1, 1]) { const quad = [wall(u - 0.0022, f0, s * 0.004), wall(u + 0.0022, f0, s * 0.004), wall(u + 0.0022, f1, s * 0.004), wall(u - 0.0022, f1, s * 0.004)]; lit(b, '#c9f5ee', 3); b.face(s > 0 ? quad : quad.reverse()); } }
      // La gouttière qui le verse, l'écume qui le reçoit.
      ceramic(b); b.tube(seq(n).map((f) => { const p = wall(lerp(us[0], us[6], f), 1); return [p[0], p[1] + 0.008, p[2]] as Vec3; }), 0.026, 6);
      b.use('#f2fffc', { glow: 1, vary: 0, snow: 0 }); for (const r of [0.618, 0.652]) strip(b, arc(r, LEVEL + 0.004, r + 0.022, LEVEL + 0.004, us[6], us[0]), 20);
      // Le héron d'étoiles, sur la face du dedans.
      const star = (x: number, y: number): Vec3 => wall(0.5 - x, y, -0.012);
      const bird: ReadonlyArray<Flat> = [[-0.115, 0.6], [-0.06, 0.66], [-0.075, 0.82], [-0.035, 0.7], [0.03, 0.6], [0.11, 0.52], [0.035, 0.42], [0.03, 0.22], [-0.005, 0.44], [-0.035, 0.7]];
      lit(b, '#ffe9b0', 2); for (let k = 1; k < bird.length; k++) b.tube([star(...bird[k - 1]), star(...bird[k])], 0.0045, 3);
      lit(b, '#fff3c8', 3); bird.slice(0, 9).forEach((p, k) => { b.move(...star(...p), () => b.ball(k === 2 ? 0.024 : 0.016, k === 2 ? 0.024 : 0.016, 0.01, { detail: 0 })); });
      for (const [x, y] of [[0.2, 0.7], [0.24, 0.45], [-0.2, 0.42], [-0.23, 0.72], [0.17, 0.3], [-0.16, 0.8]]) b.move(...star(x, y), () => b.ball(0.011, 0.011, 0.008, { detail: 0 }));
    },
    roof: (b) => {
      // Les tiges et leurs boutons, à la couleur du joueur.
      us.forEach((u, k) => {
        const h = tall(u);
        b.use('#7fb98f', { vary: 0.03, snow: 0.3 }).tube([polar(u, 0.66, -0.2), polar(u, 0.7, h * 0.4), polar(u, 0.675, h * 0.85), polar(u, 0.625, h + 0.05)], [0.026, 0.021, 0.018, 0.016], 6);
        b.move(...polar(u, 0.62, h + 0.045), () => b.turn(u * TAU, () => b.pitch(-0.12, () => {
          const s = 0.85 + 0.35 * Math.sin((k / 6) * Math.PI);
          b.use(CELADON[1], { vary: 0.03, snow: 0.6 }).lathe([[0, -0.005], [0.04 * s, 0.015 * s], [0.052 * s, 0.05 * s], [0.045 * s, 0.075 * s]], 8);
          for (let i = 0; i < 6; i++) { if (i % 2) ceramic(b, BLUSHED); else tinted(b, 0.5); shell(b, petal(i / 6, 0.2, bend([[0.03 * s, 0.03 * s], [0.058 * s, 0.075 * s], [0.045 * s, 0.13 * s], [0.012 * s, 0.185 * s]]), (v) => 1 - v ** 2.4 * 0.75), 1, 3, 0.006, () => (i % 2 ? ceramic(b, BLUSHED) : tinted(b, 0.5)), () => ceramic(b, '#fbe3d4')); }
        })));
      });
      b.move(0, up, 0, () => plain.roof(b));
    },
    trade: (b) => b.move(0, up, 0, () => plain.trade(b)),
    decor: (b) => {
      bellflower(b, -0.5, 0.42, 0.36, [0.1, 0.04], 0.9);
      lotus(b, -0.6, 0.02, 0.28, 0.9); lotus(b, 0.62, 0.02, 0.2, 0.8);
      pads(b, -0.36, 0.62, 3, BLUSHED); pads(b, 0.58, 0.32, 2); carp(b, -0.24, 0.66, 0.5, 1, '#ffb27a'); carp(b, 0.2, 0.67, 2.5, 0.9, '#ffd0a0');
      rush(b, 0.74, 0.14, 0.7); rush(b, -0.75, 0.1, 0.75);
    },
  };
};

// ------------------------------------------------------ la manufacture

/** La vase à peine moulée, la brique sèche, la brique cuite. */
const SLIP = ['#6f5a45', '#64503d', '#7a644d'] as const;
const DRIED = ['#cdb087', '#bd9f76', '#d9c199'] as const;
const BAKED = ['#c27a55', '#a9603f', '#d08f68', '#98563c'] as const;
/** Des briques en rang le long de x, un doigt d'air entre deux. */
function brickRow(b: Builder, x: number, y: number, z: number, n: number, step: number, [w, h, d]: Vec3, tone: (k: number) => string): void {
  for (let k = 0; k < n; k++) b.use(tone(k), { vary: 0.06, snow: 0.6 }).move(x + (k - (n - 1) / 2) * step, y, z, () => b.turn((b.random() - 0.5) * 0.14, () => b.box(w, h, d, { bevel: 0 })));
}
/** Une pile de briques à joints croisés : un rang en long, un rang en travers. */
function brickStack(b: Builder, x: number, y: number, z: number, yaw: number, rows: number, tones: readonly string[], s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    for (let r = 0; r < rows; r++) b.turn(r % 2 ? Math.PI / 2 : 0, () => {
      for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) b.use(tones[(r * 3 + i * 5 + k * 2) % tones.length], { vary: 0.05, snow: 0.5 }).move((k - 1.5) * 0.056, r * 0.046, (i - 0.5) * 0.112, () => b.box(0.05, 0.043, 0.106, { bevel: 0 }));
    });
  })));
}
/** Une petite bouche de four : le noir, la braise, son arc de briques. Le mur est en z = 0. */
function stokehole(b: Builder, w: number, h: number, paint: (k: number) => void, n = 5, t = 0.034): void {
  b.use('#2b1712', { snow: 0, vary: 0 }).face(arch(w, h, 6).map(([x, y]): Vec3 => [x, y, 0.014]));
  hot(b, EMBER); b.face(arch(w * 0.86, h * 0.84, 6).map(([x, y]): Vec3 => [x, y, 0.018]));
  hot(b, SPARK); b.face(arch(w * 0.5, h * 0.5, 5).map(([x, y]): Vec3 => [x, y, 0.021]));
  const [r, y0] = [w / 2 + t / 2, h - w / 2];
  for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * Math.PI; paint(k); b.move(Math.cos(a) * r, y0 + Math.sin(a) * r, 0.02, () => b.roll(a - Math.PI / 2, () => b.box(((Math.PI * r) / n) * 1.04, t, 0.05, { bevel: 0, middle: true }))); }
  both((s) => { paint(s + 1); b.move(s * r, -0.02, 0.02, () => b.box(t, y0 + 0.02, 0.05, { bevel: 0 })); });
}

/** Bronze : la briqueterie. La vase moulée sèche en gradins au-dessus de l'eau ; le four n'est rien d'autre qu'une montagne de briques. */
const reedKiln: Craft = (() => {
  const [hx, hz, y0] = [-0.32, -0.205, 0.15];
  const [kx, kz, k0] = [0.26, -0.2, 0.13];
  const h: Hull = { half: 0.24, long: 0.285, low: 0.48, high: 0.88, sweep: 0.08, over: 0.09 };
  // Les étages du four : demi-largeur en bas, en haut, puis les deux hauteurs.
  const tiers = [[0.27, 0.245, k0, 0.5], [0.205, 0.185, 0.5, 0.8], [0.14, 0.125, 0.8, 1.03]] as const;
  const racks = [[0.5, 0.15, 0.3, 6], [0.385, 0.245, 0.33, 7], [0.27, 0.34, 0.345, 8]] as const;
  return {
    seed: 4162,
    base: (b) => {
      basin(b, 2, shore(0.71, 1), 7);
      vat(b, kx, kz, 0.385, 0.37, k0, { n: 30, fill: '#a5714c' });
      oaks(b, [[-0.55, 0.06], [-0.09, 0.09], [-0.53, -0.48], [-0.12, -0.5]], y0 - 0.02, 0.027);
      oaken(b);
      for (const z of [0.05, -0.47]) bar(b, [-0.59, 0.108, z], [-0.06, 0.108, z], 0.04, 0.036);
      boards(b, y0, -0.52, 0.15, (z) => [z < -0.4 ? -0.54 : -0.6, z > -0.02 ? 0.03 : -0.09], DECKS[2], 0.09);
      bridge(b, [-0.05, 0.145, 0.15], [-0.05, 0.05, 0.67], 0.17, { tones: DECKS[2], beam: () => oaken(b) });
      // Les claies : trois gradins d'osier sur leurs pieux.
      [[0.09, 0.53], [0.51, 0.53], [0.07, 0.4], [0.57, 0.4], [0.05, 0.27], [0.62, 0.27]].forEach(([x, z], k) => b.use(OAKEN[k % 2], { vary: 0.07, snow: 0.4 }).tube([[x, -0.3, z], [x, 0.12 + Math.floor(k / 2) * 0.095, z]], 0.019, 6));
      for (const [z, y, x, n] of racks) {
        const half = n * 0.036 + 0.02;
        oaken(b);
        both((s) => bar(b, [x - half, y - 0.024, z + s * 0.045], [x + half, y - 0.024, z + s * 0.045], 0.018, 0.018));
        const mat: Spot = (u, v) => [x + (u - 0.5) * 2 * half, y - 0.006, z + (0.5 - v) * 0.125];
        weave(b, mat, n + 2, 2, ['#b98d55', '#d7b375'], 0.008);
        b.use('#8a6236', { vary: 0.04, snow: 0.3 }).tube([[x - half, y - 0.008, z + 0.064], [x + half, y - 0.008, z + 0.064]], 0.009, 4);
      }
    },
    walls: (b) => {
      b.move(hx, 0, hz, () => {
        both((s) => reedwall(b, h, s * (h.long - 0.03), y0, 6));
        walls(b, 0.44, 0.5, (len) => weave(b, sheer(len, y0, 0.52), 6, 4, ['#b39a55', '#d9c67e'], 0.01), [1, 3]);
      });
      b.move(kx, 0, kz, () => tiers.forEach(([r0, r1, low, high], t) => {
        const last = t === 2;
        // Le cœur : sombre en bas, encore en feu tout en haut, entre les briques.
        if (last) hot(b, EMBER); else b.use('#5a3022', { vary: 0.02, snow: 0 });
        const rect = (r: number, y: number): Vec3[] => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]];
        const [p, q] = [rect(r0, low), rect(r1, high)];
        for (let k = 0; k < 4; k++) b.face([p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]]);
        b.use(last ? DRIED[0] : '#a5573a', { vary: 0.02, snow: 0.8 }).face(q);
        for (let k = 0; k < 4; k++) {
          const wall: Spot = (u, v) => along(along(p[k], p[(k + 1) % 4], u), along(q[k], q[(k + 1) % 4], u), v);
          blocks(b, wall, [5, 4, 3][t], 0.12, (row, i) => b.use(last || (t === 1 && row > 1) ? DRIED[(row + i * 2 + k) % 3] : BAKED[(row * 3 + i * 2 + k) % 4], { vary: 0.06, snow: 0.3 }), { depth: 0.016, gap: last ? 0.06 : 0.045 });
        }
      }));
    },
    roof: (b) => {
      b.move(hx, 0, hz, () => {
        reeded(b, h, { rows: 4, width: 0.135, foot: y0, keel: 0.038, horn: 0.1 });
        both((s) => frieze(b, flank(h, s), 0.42, 0.7, 6, 0.09, 0.1));
        for (const s of [-1, 1]) b.move(0, h.high + 0.2, s * (h.long + 0.145), () => b.turn(s > 0 ? -Math.PI / 2 : Math.PI / 2, () => beak(b, 0.66)));
      });
      // Le haut du four : quatre merlons de briques crues autour de la braise.
      b.move(kx, 0, kz, () => {
        throat(b, 0.085, 1.035);
        for (let k = 0; k < 4; k++) b.turn((k * Math.PI) / 2, () => { brickRow(b, 0, 1.03, 0.1, 2, 0.13, [0.1, 0.05, 0.05], (i) => DRIED[(i + k) % 3]); brickRow(b, 0, 1.03, 0.1, 1, 0.13, [0.05, 0.028, 0.045], () => DRIED[2]); });
      });
      // Le mât de roseau et sa bannière.
      mast(b, -0.03, -0.47, 0.1, 1.42, 0.032);
      b.move(-0.03, 1.24, -0.43, () => hanging(b, 0.17, 0.42));
    },
    trade: (b) => {
      b.move(hx, y0, 0.055, () => roundDoor(b, 0.115, { frame: PATINA, sill: '#a5865a', step: 0.09 }));
      // Les deux bouches à tourbe, au pied du four.
      for (const x of [-0.11, 0.11]) b.move(kx + x, k0, kz + 0.268, () => stokehole(b, 0.1, 0.135, (k) => b.use(BAKED[(k * 2) % 4], { vary: 0.05, snow: 0.3 })));
      // Les briques crues sur les claies : la vase luisante devant, la terre pâle derrière.
      racks.forEach(([z, y, x, n], t) => brickRow(b, x, y, z, t ? n : n - 1, 0.072, [0.05, 0.05, 0.1], (k) => (t === 0 ? SLIP[k % 3] : t === 1 ? mix(SLIP[k % 3], DRIED[k % 3], 0.55) : DRIED[k % 3])));
      // Le cadre de bois qui les moule, encore plein.
      b.move(0.5, 0.15, 0.5, () => { b.use('#e2bd8a', { vary: 0.03, snow: 0.3 }); both((s) => { b.move(0, 0, s * 0.055, () => b.box(0.08, 0.055, 0.014, { bevel: 0 })); b.move(s * 0.036, 0, 0, () => b.box(0.012, 0.055, 0.11, { bevel: 0 })); }); b.use(SLIP[1], { vary: 0, snow: 0.2, glow: 1 }).box(0.062, 0.046, 0.1, { bevel: 0 }); });
      // Le radeau de briques cuites, prêt à partir.
      b.move(-0.34, 0.02, 0.405, () => b.turn(0.24, () => {
        for (let k = 0; k < 5; k++) { const q = (k - 2) * 0.056; b.use(k % 2 ? '#8f6745' : '#9d7550', { vary: 0.07, snow: 0.5 }).tube([[-0.19 - b.random() * 0.03, 0.02, q], [0.19 + b.random() * 0.03, 0.02, q]], 0.028, 6); both((s) => { b.use('#e2bd8a', { vary: 0.05, snow: 0.3 }).move(s * 0.187, 0.02, q, () => b.turn((s * Math.PI) / 2, () => b.face(round(0.024, 6).map(([p, r]): Vec3 => [-p, r, 0.032])))); }); }
        b.use(ROPE, { snow: 0.3 }); both((s) => b.tube([[s * 0.18, 0.05, -0.13], [s * 0.18, 0.05, 0.13]], 0.009, 4));
        brickStack(b, -0.06, 0.047, 0, 0.04, 5, BAKED, 0.96);
        brickStack(b, 0.1, 0.047, 0.0, -0.05, 3, BAKED, 0.74);
      }));
      // La pirogue ramène la vase du fond.
      b.move(-0.635, 0.015, 0.09, () => b.turn(1.48, () => {
        canoe(b, 0.44, 0.17, 0.09, { band: true, sheer: 0.5 });
        b.use('#57442f', { vary: 0.03, snow: 0.1, glow: 1 }).move(0, 0.055, 0, () => b.size(1, 0.5, 0.42, () => b.ball(0.15, 0.09, 0.15, { detail: 1, rough: 0.05 })));
        paddle(b, [0.02, 0.09, 0], [-0.1, 0.32, 0.05]);
      }));
      ladder(b, [0.02, y0, 0.02], [0.075, 0.55, -0.12], 0.04);
    },
    decor: (b) => {
      // Un canard traverse la vase fraîche : les briques d'ici ont des pattes imprimées.
      duck(b, 0.16, 0.49, 0.25, true, 0.72, 0.198);
      for (let k = 0; k < 4; k++) b.use(BAKED[k], { vary: 0.05, snow: 0.5 }).move(kx + [0.225, 0.2, -0.22, 0.17][k], [0.5, 0.546, 0.5, 0.8][k], kz + [0.2, 0.215, 0.215, 0.14][k], () => b.turn(k * 0.7, () => b.box(0.085, 0.042, 0.048, { bevel: 0 })));
            rush(b, 0.67, 0.12, 0.9, 2); rush(b, 0.6, -0.42, 1.05, 2); rush(b, -0.62, -0.3, 1, 2); rush(b, 0.1, -0.64, 0.95); rush(b, -0.6, 0.38, 0.8);
      pads(b, 0.3, 0.62, 3, '#f1a9bd'); pads(b, -0.16, 0.63, 2);
    },
  };
})();

/** Garance, pastel, safran, gaude : les teintures ne prennent jamais la couleur du joueur. */
const DYES = ['#e3a42f', '#4d7ea8', '#a94a5e', '#8fa548'] as const;
/** Moyen Âge : les tisserands. Le lin rouit dans l'eau, l'étoffe sort des cuves de teinture et monte sécher en plein ciel, le grand métier a les pieds au marais. */
const flaxLoom: Craft = (() => {
  const [cx, cz, y0, top] = [-0.16, -0.18, 0.16, 0.66];
  const roof = bonnet({ x: cx, z: cz - 0.01, w: 0.8, d: 0.68, round: 0.17, low: 0.6, high: 1.16, ridge: 0.17, belly: 0.04, brows: [[0.062, 0.05, 0.12]] });
  // Les trois cuves ; de chacune sort son lé, jusqu'à la grande perche.
  const lanes = [0.255, 0.4, 0.545] as const;
  const [vz, beamY, beamZ] = [0.485, 1.42, -0.36];
  const rise = bend([[vz, 0.27], [vz - 0.03, 0.4], [0.26, 0.55], [0.02, 0.78], [-0.2, 1.08], [beamZ + 0.035, beamY - 0.02], [beamZ, beamY + 0.032], [beamZ - 0.035, beamY - 0.02], [beamZ - 0.05, 1.12]]);
  const lane = (k: number): Spot => (u, v) => {
    const [z, y] = rise(v);
    const slack = Math.sin(v * Math.PI);
    return [lanes[k] + (u - 0.5) * lerp(0.075, 0.13, clamp(v * 5, 0, 1)) + 0.008 * Math.sin(v * 9 + k * 2) * slack, y + 0.014 * Math.sin(v * 9 + k * 1.7) * slack, z];
  };
  return {
    seed: 4164,
    base: (b) => {
      basin(b, 3, shore(0.715, 2), 7);
      trestles(b, [[-0.4, 0.04], [0.1, 0.04], [-0.4, -0.42], [0.12, -0.42], [0.2, 0.55], [0.58, 0.5], [0.6, 0.37], [0.18, 0.37]], y0 - 0.03, [[0, 1], [0, 2], [4, 5]], 0.052);
      oak(b);
      for (const z of [0.05, -0.41]) bar(b, [-0.48, 0.125, z], [0.17, 0.125, z], 0.045, 0.04);
      boards(b, y0, -0.46, 0.14, () => [-0.5, 0.2], DECKS[3], 0.1);
      boards(b, y0 - 0.01, 0.33, 0.57, (z) => [0.13, z > 0.45 ? 0.63 : 0.66], DECKS[3], 0.08);
      bridge(b, [-0.02, 0.155, 0.13], [-0.02, 0.05, 0.68], 0.18, { tones: DECKS[3], beam: () => oak(b), rise: 0.075, rail: 0.12 });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      const [w, d, mid] = [0.6, 0.42, 0.4];
      b.use(LIMED, { vary: 0.02, snow: 0.2 });
      loft(b, oblong(w, d), [[0, y0], [0, top]], false);
      walls(b, w, d, (len, side) => {
        framed(b, len, y0, mid, side % 2 ? 3 : 4, { t: 0.034, brace: 'none' });
        framed(b, len, mid - 0.012, top - 0.02, side % 2 ? 3 : 5, { t: 0.03, brace: side % 2 ? 'cross' : 'ends' });
        if (side === 2) for (const x of [-0.15, 0.15]) b.move(x, 0.22, 0.004, () => sash(b, 0.09, 0.13, { frame: OAK, lit: x > 0, bars: [1, 1] }));
        if (side === 1 || side === 3) b.move(0, 0.22, 0.004, () => sash(b, 0.09, 0.13, { frame: OAK, lit: true, bars: [1, 1] }));
        if (!side) b.move(-0.16, 0.24, 0.004, () => sash(b, 0.11, 0.12, { frame: OAK, lit: true, bars: [2, 1] }));
      });
    }),
    roof: (b) => {
      combed(b, roof, { n: 30, rows: 5, thick: 0.075 });
      crest(b, roof, 18, { thick: 0.075, point: 0.12 });
      swans(b, cx - 0.17, 1.22, cz, 0.7); swans(b, cx + 0.17, 1.22, cz, 0.7);
    },
    trade: (b) => {
      b.move(0.0, y0, cz + 0.222, () => roundDoor(b, 0.115, { frame: OAK, sill: '#8d7250', metal: '#4a4542', step: 0.1 }));
      // La grande perche et ses deux mâts.
      for (const x of [0.17, 0.635]) {
        oak(b); b.move(x, 0, beamZ, () => { b.box(0.05, beamY + 0.05, 0.05, { bevel: 0, taper: 0.8 }); });
        b.tube([[x, -0.3, beamZ], [x, 0.02, beamZ]], 0.034, 6);
        bar(b, [x, 0.06, beamZ - 0.14], [x, 0.62, beamZ - 0.01], 0.026, 0.026, [1, 0, 0]);
        tinted(b); for (const y of [0.98, 1.2]) b.move(x, y, beamZ, () => b.box(0.052, 0.05, 0.052, { bevel: 0 }));
        b.use(CREAM, { vary: 0.03, snow: 0.6 }).move(x, beamY + 0.05, beamZ, () => b.lathe([[0.026, 0], [0.034, 0.02], [0.018, 0.045], [0, 0.075]], 6));
      }
      b.use('#a87a4c', { vary: 0.03, snow: 0.4 }).tube([[0.1, beamY, beamZ], [0.7, beamY, beamZ]], 0.024, 7);
      // L'étoffe : elle sort de la cuve encore foncée, elle sèche en montant.
      lanes.forEach((x, k) => {
        const hue = DYES[k];
        cloth(b, lane(k), 1, 18, (_, j) => (j === 11 || j === 13 ? b.use(CREAM, { vary: 0.02, snow: 0.3 }) : b.use(j < 3 ? mix(hue, '#3a2f2a', 0.28) : mix(hue, '#fff4dc', 0.008 * j), { vary: 0.03, snow: 0.3, sway: j > 3 && j < 9 ? 0.004 : 0 })));
        b.move(x, y0 - 0.01, vz, () => {
          b.use('#9a7046', { vary: 0.12, snow: 0.4 }).lathe([[0.06, 0], [0.071, 0.13], [0.06, 0.13]], 11, { smooth: false });
          b.use(hue, { vary: 0, snow: 0, glow: 1 }).lathe([[0.063, 0.112], [0, 0.114]], 11);
          b.use('#4a4542', { vary: 0.02, snow: 0.3 }); for (const y of [0.028, 0.092]) b.lathe([[0.062 + y * 0.085, y], [0.068 + y * 0.085, y + 0.002], [0.069 + y * 0.085, y + 0.016], [0.063 + y * 0.085, y + 0.018]], 11);
          b.use(hue, { vary: 0.03, snow: 0.2 }).face([[-0.02, 0.128, 0.0735], [0.012, 0.128, 0.0735], [0.004, 0.06, 0.071], [-0.012, 0.075, 0.071]]);
        });
      });
      oak(b); b.tube([[0.13, 0.395, 0.4], [0.67, 0.395, 0.4]], 0.014, 5); for (const x of [0.16, 0.64]) b.tube([[x, 0.12, 0.4], [x, 0.42, 0.4]], 0.015, 5);
      b.tube([[0.27, 0.2, 0.5], [0.3, 0.5, 0.57]], 0.009, 5);
      // Le grand métier, penché sur ses pieux : la chaîne tendue par des poids de terre, l'étoffe qui descend.
      trestles(b, [[-0.61, 0.33], [-0.19, 0.33]], 0.12, [], 0.046);
      b.move(-0.4, 0.1, 0.33, () => b.pitch(-0.16, () => {
        const [half, high, fell] = [0.21, 0.82, 0.4];
        oak(b);
        both((s) => { b.move(s * half, 0, 0, () => b.box(0.044, high + 0.04, 0.05, { bevel: 0 })); bar(b, [s * half, 0.02, 0.0], [s * half, 0.02, 0.12], 0.03, 0.04, [1, 0, 0]); bar(b, [s * half, 0.05, 0.1], [s * half, 0.27, 0.02], 0.022, 0.022, [1, 0, 0]); });
        bar(b, [-half - 0.03, 0.03, 0], [half + 0.03, 0.03, 0], 0.04, 0.036);
        both((s) => { b.use('#a87a4c', { vary: 0.03, snow: 0.4 }).move(s * (half + 0.045), high, 0.02, () => { for (let k = 0; k < 3; k++) b.pitch((k * Math.PI) / 3, () => b.box(0.014, 0.15, 0.018, { bevel: 0, middle: true })); }); });
        tinted(b, 0.5); b.tube([[-half + 0.022, high, 0.02], [half - 0.022, high, 0.02]], 0.05, 9);
        oak(b); b.tube([[-half - 0.06, high, 0.02], [half + 0.06, high, 0.02]], 0.022, 6);
        // La pièce du joueur, ses chevrons clairs.
        const piece: Spot = (u, v) => [(u - 0.5) * 0.36, lerp(fell, high, v), 0.066 - 0.012 * Math.sin(v * Math.PI)];
        cloth(b, piece, 8, 8, (i, j) => (([0, 1, 2, 1][i % 4] + j) % 4 === 0 ? cream(b, 0) : team(b, 0)));
        b.use('#f3e6c8', { vary: 0.05, snow: 0.1 });
        for (let k = 0; k < 13; k++) { const x = (k / 12 - 0.5) * 0.35; const z = k % 2 ? 0.066 : 0.045; b.face([[x - 0.005, 0.1, z], [x + 0.005, 0.1, z], [x + 0.005, fell, 0.066], [x - 0.005, fell, 0.066]]); b.face([[x + 0.005, 0.1, z], [x - 0.005, 0.1, z], [x - 0.005, fell, 0.066], [x + 0.005, fell, 0.066]]); }
        for (let k = 0; k < 7; k++) b.use(k % 2 ? '#c98f60' : '#b97c50', { vary: 0.05, snow: 0.2 }).move((k / 6 - 0.5) * 0.35, 0.075, 0.056, () => b.ball(0.024, 0.028, 0.02, { detail: 0 }));
        b.use('#a87a4c', { vary: 0.03, snow: 0.3 });
        for (const [y, z] of [[0.2, 0.085], [0.29, 0.092]]) { b.tube([[-half - 0.03, y, z], [half + 0.03, y, z]], 0.01, 5); both((s) => bar(b, [s * half, y - 0.012, 0.0], [s * half, y - 0.012, z + 0.02], 0.016, 0.014, [1, 0, 0])); }
        // La navette, son fil de safran.
        b.use('#e2bd8a', { vary: 0.02, snow: 0.2 }).move(0.09, fell - 0.025, 0.085, () => b.slab([[-0.06, 0], [-0.03, -0.014], [0.03, -0.014], [0.06, 0], [0.03, 0.014], [-0.03, 0.014]], 0.018));
        b.use(DYES[0], { vary: 0, snow: 0 }).move(0.09, fell - 0.025, 0.096, () => b.box(0.044, 0.014, 0.01, { bevel: 0, middle: true }));
      }));
    },
    decor: (b) => {
      // On rince au ponton : un long lé de safran flotte dans le courant.
      const drift: Spot = (u, v) => [-0.13 - v * 0.33 - 0.035 * Math.sin(v * 7), v < 0.12 ? lerp(0.15, LEVEL + 0.008, v / 0.12) : LEVEL + 0.008 + 0.003 * Math.sin(v * 16), 0.54 + (0.5 - u) * 0.09 + 0.022 * Math.sin(v * 5.5) - v * 0.04];
      cloth(b, drift, 1, 12, (_, j) => b.use(j === 7 || j === 9 ? CREAM : DYES[0], { vary: 0.03, snow: 0.1 }), 0.004);
      // Le lin qui rouit, en bottes, une pierre dessus.
      for (let k = 0; k < 3; k++) bundle(b, [[-0.6 + k * 0.05, 0.035, 0.09 + k * 0.012], [-0.61 + k * 0.05, 0.04, -0.02], [-0.6 + k * 0.05, 0.036, -0.14 - k * 0.012]], [0.034, 0.022, 0.036], [1, 0, 0], 5, k % 2 ? '#a9ad62' : '#c3bd76');
      b.use(ASHLAR[2], { vary: 0.05, snow: 0.5 }).move(-0.55, 0.06, -0.02, () => b.ball(0.05, 0.026, 0.038, { detail: 0, flat: true, rough: 0.1 }));
      // Une pelote est tombée à l'eau : le canard tire le fil.
      basket(b, -0.33, 0.09, 0.62, DYES[3], y0, 6);
      b.use(DYES[2], { vary: 0.03, snow: 0.1 }).move(0.14, LEVEL + 0.012, 0.645, () => b.ball(0.03, 0.028, 0.03, { detail: 0 }));
      b.tube([[0.14, LEVEL + 0.02, 0.645], [0.2, LEVEL + 0.006, 0.665], [0.27, LEVEL + 0.008, 0.64], [0.31, 0.105, 0.635]], 0.005, 3);
      duck(b, 0.39, 0.615, 2.9, true, 0.8);
      rush(b, 0.68, 0.16, 0.95, 2); rush(b, 0.64, -0.28, 1.1, 2); rush(b, -0.5, -0.46, 1.1, 2); rush(b, -0.1, -0.64, 0.95); rush(b, -0.68, 0.12, 0.8);
      pads(b, -0.24, 0.63, 2, '#fff0d8');
    },
  };
})();

const STEELS = ['#8d9ca5', '#7d8d97', '#9fadb4'] as const;
/** Une poutrelle en I le long de z, ou un rail : semelle, âme, tête. */
function girder(b: Builder, x: number, y: number, z: number, len: number, paint: () => void, rail = false): void {
  const [foot, head, h] = rail ? [0.05, 0.026, 0.05] : [0.062, 0.062, 0.066];
  b.move(x, y, z, () => { paint(); b.box(foot, 0.014, len, { bevel: 0 }); b.move(0, 0.012, 0, () => b.box(0.015, h - 0.024, len, { bevel: 0 })); b.move(0, h - 0.016, 0, () => b.box(head, 0.016, len, { bevel: 0 })); });
}
/** Des étincelles qui partent d'un point : des lames minces, blanches puis orangées. */
function sparks(b: Builder, p: Vec3, n: number, far: number, lean: Vec3 = [0, 1, 0]): void {
  for (let k = 0; k < n; k++) {
    const [a, f] = [k * 2.4, 0.3 + 0.7 * ((k * 7) % n) / n];
    const d = unit([lean[0] + Math.cos(a) * 0.9 * f, lean[1] + 0.35 * f, lean[2] + Math.sin(a) * 0.9 * f]);
    const r = far * (0.35 + 0.65 * b.random());
    hot(b, k % 3 ? SPARK : '#fff2c4');
    b.blade([p[0] + d[0] * r, p[1] + d[1] * r - r * r * 0.6, p[2] + d[2] * r], [d[0], d[1] - r * 1.4, d[2]], 0.05 + 0.03 * b.random(), 0.014, [0, 0.6, 0.8]);
  }
}
/** Industrie : l'aciérie. La poire bascule sur ses tourillons et verse une coulée blanche ; la roue à aubes mène le laminoir, qui sort des poutrelles rouges. */
const pearConverter: Craft = (() => {
  const [hx, hz, w, d, y0, top] = [-0.22, -0.2, 0.62, 0.46, 0.15, 0.47];
  const roof = tunnel(0.7, 0.54, 0.46, 0.7, 0.84);
  // La poire : son centre, vers où elle penche, de combien.
  const [c, yaw, tilt] = [[0.33, 0.75, -0.07] as Vec3, -0.86, 1.2];
  const pear: Flat[] = [[0, -0.265], [0.1, -0.262], [0.15, -0.225], [0.187, -0.13], [0.2, -0.02], [0.196, 0.07], [0.168, 0.16], [0.128, 0.24], [0.104, 0.3], [0.1, 0.335]];
  const girth = (y: number): number => { const k = Math.max(1, pear.findIndex((p) => p[1] >= y)); const [p, q] = [pear[k - 1], pear[k]]; return lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); };
  const out = (l: number, drop: number): Vec3 => { const [sx, sy] = [Math.sin(tilt) * l + Math.cos(tilt) * drop, Math.cos(tilt) * l - Math.sin(tilt) * drop]; return [c[0] + Math.cos(yaw) * sx, c[1] + sy, c[2] - Math.sin(yaw) * sx]; };
  const lip = out(0.345, 0.07);
  const ladle: Vec3 = [lip[0] + 0.012, 0.225, lip[2] + 0.045];
  return {
    seed: 4166,
    base: (b) => {
      basin(b, 4, shore(0.72, 3), 6);
      screws(b, [[-0.52, 0.09], [0.54, 0.09], [-0.52, -0.46], [0.54, -0.46], [-0.6, 0.42], [-0.22, 0.42], [0.57, 0.45], [0.13, 0.45]], 0.12);
      b.move(0.01, 0, -0.18, () => pontoon(b, 1.06, 0.6, y0, { stud: 0.1 }));
      b.move(-0.41, 0, 0.275, () => pontoon(b, 0.4, 0.33, y0, { stud: 0.1, r: 0.03 }));
      b.move(0.375, 0, 0.29, () => pontoon(b, 0.5, 0.34, y0, { stud: 0.1, r: 0.03 }));
      bridge(b, [-0.045, 0.145, 0.12], [-0.045, 0.055, 0.67], 0.2, { tones: DECKS[4], beam: () => iron(b), rail: 0.11, step: 0.055 });
    },
    walls: (b) => b.move(hx, 0, hz, () => {
      b.use(BRICK, { vary: 0.02, snow: 0.2 });
      loft(b, oblong(w, d, 0.01), [[0.012, y0], [0.012, y0 + 0.04], [0, y0 + 0.045], [0, top]], false);
      walls(b, w, d, (len, side) => {
        bricks(b, len, y0 + 0.05, top - y0 - 0.06, KILN, 0.4, 0.07, 0.034);
        if (side === 0) b.move(-0.12, 0.24, 0, () => sash(b, 0.15, 0.19, { frame: DRESSED, round: true, lit: true, bars: [1, 2] }));
        else if (side === 2) for (const x of [-0.18, 0, 0.18]) b.move(x, 0.24, 0, () => sash(b, 0.11, 0.17, { frame: DRESSED, round: true, lit: x === 0, bars: [1, 1] }));
        else if (side === 1) b.move(-0.04, 0.24, 0, () => sash(b, 0.13, 0.17, { frame: DRESSED, round: true, lit: true, bars: [1, 1] }));
        b.use(DRESSED, { vary: 0.02, snow: 0.5 }).move(0, top - 0.03, 0.002, () => b.box(len + 0.02, 0.03, 0.022, { bevel: 0 }));
      });
      both((s) => { const fan = seq(8).map((v) => { const p = roof(s > 0 ? 1 : 0, v); return [s * 0.312, p[1] - 0.004, p[2]] as Vec3; }); b.use(LAMP, { glow: 2, vary: 0.03, snow: 0 }).face(s > 0 ? fan : [...fan].reverse()); iron(b); for (const v of [0.25, 0.5, 0.75]) { const p = roof(s > 0 ? 1 : 0, v); b.tube([[s * 0.318, top, 0], [s * 0.318, p[1], p[2]]], 0.008, 3); } });
    }),
    roof: (b) => {
      b.move(hx, 0, hz, () => { seamed(b, roof, 6, 8, { paint: banded(b, 1, 2) }); vault(b, -0.22, 0.22, 0.7, 0.065, 4, 2); });
      // La chaudière à tourbe et sa cheminée, qui souffle dans la poire.
      b.move(0.38, 0, -0.4, () => {
        b.use('#55706f', { vary: 0.02, snow: 0.3 }).lathe([[0.125, y0], [0.12, 0.5], [0.09, 0.56], [0, 0.575]], 14);
        metal(b, BRASS); for (const y of [0.24, 0.47]) b.lathe([[0.121, y], [0.13, y + 0.003], [0.13, y + 0.02], [0.12, y + 0.023]], 14);
        b.move(0, 0.55, 0, () => funnel(b, 0.72, 0.046));
        b.turn(1.1, () => b.move(0, 0.34, 0.122, () => porthole(b, 0.04, { ring: () => metal(b, BRASS), pane: EMBER, glow: 2 })));
      });
      b.use(COPPER, { vary: 0.02, snow: 0.4 }); pipe(b, [[0.42, 0.5, -0.33], [0.47, 0.56, -0.29], [0.525, 0.66, -0.26], [0.52, 0.75, -0.235]], 0.026, 7);
    },
    trade: (b) => {
      b.move(-0.055, y0, hz + d / 2 + 0.006, () => roundDoor(b, 0.115, { frame: DRESSED, sill: DRESSED, metal: BRASS, step: 0.09 }));
      b.move(...c, () => b.turn(yaw, () => {
        // Les deux bâtis de fonte, leurs paliers.
        for (const s of [-1, 1]) {
          for (const q of [-1, 1]) { iron(b); bar(b, [q * (s > 0 && q < 0 ? 0.08 : 0.13), y0 - c[1], s * 0.27], [q * 0.024, -0.01, s * 0.255], 0.044, 0.036, [1, 0, 0]); }
          iron(b); bar(b, [-0.085, -0.33, s * 0.265], [0.085, -0.33, s * 0.265], 0.03, 0.03); b.move(0, y0 - c[1], s * 0.27, () => b.box(0.3, 0.026, 0.08, { bevel: 0 }));
          b.move(0, 0, s * 0.255, () => { iron(b); puck(b, 0.062, 0.05, 14); metal(b, BRASS); puck(b, 0.034, 0.075, 10); });
        }
        // La roue dentée qui la fait basculer.
        b.move(0, 0, 0.305, () => cog(b, 0.115, 12, 0.026, { rim: () => b.use(COPPER, { vary: 0.02, snow: 0.3 }), spoke: () => iron(b), spokes: 4 }));
        b.move(0.0, -0.135, 0.305, () => { iron(b); puck(b, 0.036, 0.034, 8); });
        b.roll(-tilt, () => {
          b.use('#4b5d61', { vary: 0.01, snow: 0.3 }).lathe(pear.slice(0, 8), 20);
          b.use('#5b4238', { vary: 0.02, snow: 0.1 }).lathe(pear.slice(7, 9), 20);
          b.use('#8a4128', { glow: 1, vary: 0.02, snow: 0 }).lathe([[girth(0.3) + 0.004, 0.292], [0.112, 0.335], [0.1, 0.345], [0.082, 0.34]], 20);
          hot(b, MOLTEN); b.lathe([[0.083, 0.34], [0.074, 0.29]], 16); hot(b, '#fff0c0'); b.lathe([[0.076, 0.3], [0, 0.285]], 16);
          tinted(b); b.lathe([[girth(-0.05) + 0.002, -0.05], [girth(-0.05) + 0.014, -0.047], [girth(0.055) + 0.014, 0.052], [girth(0.055) + 0.002, 0.055]], 20);
          points(b, 11, 0.004, 0.211, 1.35, 0.0, () => b.use(CREAM, { vary: 0, snow: 0.3 }));
          for (const y of [-0.15, 0.115, 0.2]) for (let k = 0; k < 14; k++) { metal(b, '#8ba3a0'); b.turn((k * TAU) / 14, () => rivets(b, [-0.001, y, girth(y)], [0.001, y, girth(y)], 1, [0, 0, 1], 0.011)); }
          b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0, -0.3], [0.085, -0.297], [0.105, -0.262]], 14);
        });
      }));
      // La coulée blanche tombe dans la poche, les étincelles volent.
      const mid: Vec3 = [lerp(lip[0], ladle[0], 0.7), lip[1] - 0.055, lerp(lip[2], ladle[2], 0.7)];
      hot(b, '#fff3cf'); pipe(b, [out(0.31, 0.045), [lip[0], lip[1] + 0.012, lip[2]], mid, [ladle[0], lip[1] - 0.2, ladle[2]], [ladle[0], ladle[1] + 0.13, ladle[2]]], [0.03, 0.033, 0.03, 0.025, 0.028], 7);
      sparks(b, [ladle[0], ladle[1] + 0.13, ladle[2]], 13, 0.22); sparks(b, [out(0.36, -0.04)[0], out(0.36, -0.04)[1], out(0.36, -0.04)[2]], 9, 0.26, [0.6, 0.5, 0.6]);
      // La poche sur son chariot, ses rails, les lingotières pleines.
      for (const q of [-1, 1]) b.move(0, 0, ladle[2] + q * 0.05, () => { b.use(STEELS[2], { glow: 1, vary: 0.02, snow: 0.3 }).move(0.375, y0, 0, () => b.box(0.49, 0.018, 0.014, { bevel: 0 })); });
      b.move(ladle[0], 0, ladle[2], () => {
        iron(b); b.move(0, y0 + 0.036, 0, () => b.box(0.17, 0.026, 0.12, { bevel: 0 }));
        for (const x of [-0.06, 0.06]) for (const q of [-1, 1]) b.move(x, y0 + 0.036, q * 0.052, () => { metal(b, '#6d8583'); puck(b, 0.03, 0.014, 9); });
        b.use('#59483f', { vary: 0.02, snow: 0.1 }).lathe([[0.066, ladle[1] - 0.015], [0.092, ladle[1] + 0.12], [0.098, ladle[1] + 0.122], [0.098, ladle[1] + 0.136], [0.08, ladle[1] + 0.136], [0.078, ladle[1] + 0.11]], 14);
        hot(b, '#ffe39a'); b.lathe([[0.081, ladle[1] + 0.118], [0, ladle[1] + 0.124]], 14);
      });
      for (let k = 0; k < 4; k++) b.move(0.215 + k * 0.105, y0, 0.4, () => { b.use('#4a4542', { vary: 0.04, snow: 0.2 }).box(0.078, 0.07, 0.062, { bevel: 0, taper: 0.86 }); hot(b, ['#ffd98a', SPARK, MOLTEN, EMBER][k]); b.move(0, 0.0705, 0, () => b.box(0.046, 0.004, 0.034, { bevel: 0 })); });
      // La roue à aubes, au flanc : elle entraîne les cylindres du laminoir.
      b.move(-0.625, 0.27, -0.2, () => b.turn(Math.PI / 2, () => wheel(b, 0.26, 0.12, { rim: () => iron(b), spoke: () => b.use(COPPER, { vary: 0.03, snow: 0.3 }), slats: 10, slat: (k) => (k % 2 ? cream(b, 0) : team(b, 0)), n: 14, spokes: 4 })));
      const [mx, mz] = [-0.41, 0.13];
      for (const s of [-1, 1]) { iron(b); b.move(mx + s * 0.105, y0, mz, () => { b.box(0.036, 0.27, 0.1, { bevel: 0, taperZ: 0.7, taper: 1 }); b.move(0, 0.265, 0, () => b.box(0.05, 0.026, 0.085, { bevel: 0 })); metal(b, BRASS); b.move(0, 0.29, 0, () => b.lathe([[0.012, 0], [0.012, 0.04], [0.03, 0.042], [0.03, 0.052], [0, 0.054]], 7)); }); }
      for (const [y, r] of [[y0 + 0.062, 0.04], [y0 + 0.185, 0.04]]) b.move(mx, y, mz, () => b.turn(Math.PI / 2, () => { b.use(STEELS[2], { glow: 1, vary: 0.02, snow: 0.1 }); puck(b, r, 0.2, 12); }));
      b.use('#4a4542', { vary: 0.02, snow: 0.2 }).tube([[-0.6, y0 + 0.185, mz], [mx - 0.1, y0 + 0.185, mz]], 0.014, 6);
      girder(b, mx, y0 + 0.092, 0.265, 0.33, () => hot(b, FLAME));
      for (const z of [0.23, 0.32, 0.41]) { b.use(STEELS[1], { glow: 1, vary: 0.02, snow: 0.2 }); b.move(mx, y0 + 0.076, z, () => b.turn(Math.PI / 2, () => puck(b, 0.016, 0.11, 7))); iron(b); both((s) => b.move(mx + s * 0.05, y0, z, () => b.box(0.014, 0.08, 0.014, { bevel: 0 }))); }
      const cold = (k: number) => (): void => void b.use(STEELS[k % 3], { glow: 1, vary: 0.05, snow: 0.5 });
      [[-0.572, 0, 0], [-0.505, 0, 1], [-0.538, 1, 2]].forEach(([x, r, k]) => girder(b, x, y0 + r * 0.068, 0.3 + (k % 2) * 0.012, 0.27, cold(k)));
      [[-0.315, 0, 0], [-0.26, 0, 1], [-0.315, 1, 2], [-0.26, 1, 3], [-0.288, 2, 4]].forEach(([x, r, k]) => girder(b, x, y0 + r * 0.052, 0.3 - (k % 3) * 0.01, 0.28, cold(k + 1), true));
    },
    decor: (b) => {
      // Le café des lamineurs chauffe sur la dernière lingotière.
      b.move(0.53, y0 + 0.074, 0.4, () => { metal(b, '#7fb0c4'); b.lathe([[0.024, 0], [0.028, 0.012], [0.02, 0.04], [0.008, 0.046], [0, 0.055]], 8); b.tube([[0.02, 0.014, 0.006], [0.045, 0.04, 0.012]], [0.007, 0.004], 4); iron(b); b.tube([[-0.02, 0.036, 0], [-0.014, 0.066, 0], [0.014, 0.066, 0], [0.02, 0.036, 0]], 0.003, 3); });
      for (let k = 0; k < 9; k++) b.use(k % 3 ? '#4a372a' : '#5b4533', { vary: 0.1, snow: 0.3 }).move(0.49 + (k % 3) * 0.02 - 0.02, y0 + Math.floor(k / 3) * 0.04, -0.12 + (k % 3) * 0.05 - 0.05, () => b.box(0.1, 0.038, 0.045, { bevel: 0 }));
      gaslight(b, 0.09, 0.6, 0.3);
      rush(b, 0.68, 0.04, 0.9); rush(b, 0.6, -0.42, 1, 2); rush(b, -0.42, -0.58, 1, 2); rush(b, 0.08, -0.65, 0.9);
      pads(b, -0.24, 0.6, 3, '#f7d774');
    },
  };
})();

/** Les couleurs du plastique, et le vert des algues. */
const PLASTIC = ['#ffc93c', '#ff8a70', '#5fb9e6', '#8fd67a', '#fff4de'] as const;
const ALGAE = ['#79c43c', '#5aa832', '#a5e05a'] as const;
const pastel = (b: Builder, color: string, snow = 0.5): void => void b.use(color, { vary: 0.01, snow });
/** Le canard du marais, en plastique, le bec vers +x : le premier objet qui sort du moule. */
function toyduck(b: Builder, x: number, y: number, z: number, yaw: number, color = '', s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    const paint = (): void => void (color ? b.use(color, { glow: 1, vary: 0, snow: 0.2 }) : tinted(b, 0.2));
    paint(); b.move(0, 0.03, 0, () => b.ball(0.068, 0.044, 0.05, { detail: 1 }));
    paint(); b.tube([[-0.045, 0.045, 0], [-0.085, 0.085, 0]], [0.026, 0.005], 5);
    paint(); b.move(0.034, 0.092, 0, () => b.ball(0.04, 0.038, 0.037, { detail: 1 }));
    b.use('#ff7f3f', { snow: 0 }).move(0.078, 0.086, 0, () => b.box(0.034, 0.014, 0.034, { bevel: 0, middle: true }));
    b.use('#2a2a30', { snow: 0 }); both((q) => b.move(0.058, 0.104, q * 0.027, () => b.box(0.01, 0.014, 0.01, { bevel: 0, middle: true })));
  })));
}
/** Une colonne de raffinerie : ses viroles, ses galeries blanches, sa calotte. */
function column(b: Builder, r: number, y0: number, y1: number, color: string, decks: readonly number[]): void {
  const n = r > 0.08 ? 15 : 12;
  white(b); b.lathe([[r * 1.7, y0 - 0.01], [r * 1.6, y0 + 0.03], [r * 1.12, y0 + 0.05]], 12);
  pastel(b, color); b.lathe([[r * 1.1, y0 + 0.03], [r, y0 + 0.09], [r, y1 - r * 0.6], [r * 0.86, y1 - r * 0.2], [r * 0.5, y1 + r * 0.12], [0, y1 + r * 0.2]], n);
  for (const y of decks) {
    white(b); b.lathe([[r, y - 0.03], [r + 0.05, y - 0.008], [r + 0.055, y], [r, y + 0.002]], 12);
    metal(b, CHROME); b.tube(seq(10).map((u) => polar(u, r + 0.049, y + 0.07)), 0.006, 3);
    white(b); for (let k = 0; k < 5; k++) b.tube([polar(k / 5, r + 0.049, y), polar(k / 5, r + 0.049, y + 0.07)], 0.005, 3);
  }
}
/** Atome : la raffinerie d'algues. Le vert monte dans sa spirale de verre, les colonnes et la sphère flottent sur leurs bouées, des canards de plastique descendent à l'eau. */
const algaeRefinery: Craft = (() => {
  const [y0, zf] = [0.15, -0.035];
  const [ax, az] = [-0.42, -0.3];
  const [sx, sy, sz, sr] = [0.44, 0.52, -0.22, 0.205];
  const [px, pz] = [-0.43, 0.2];
  return {
    seed: 4168,
    base: (b) => {
      basin(b, 5, shore(0.72, 1), 8);
      b.move(-0.02, 0, -0.13, () => floatbox(b, 0.5, 0.56, y0, '#bfe6e2', { r: 0.12, deck: TERRAZZO, stripe: () => pastel(b, MUSTARD) }));
      b.move(0.37, 0, 0.315, () => floatbox(b, 0.47, 0.32, y0 - 0.02, PINK, { r: 0.1, deck: TERRAZZO }));
      // Chaque colonne a sa bouée.
      b.move(ax, 0, az, () => { donut(b, 0.15, 0.055, 0.05, 16, 5, (i) => (i % 4 < 2 ? white(b) : pastel(b, '#f39a8d')), 1); pastel(b, MINT); b.lathe([[0.17, 0.09], [0.15, 0.125], [0, 0.126]], 14); });
      for (const [x, z, c] of [[-0.13, -0.53, LEMON], [0.13, -0.53, PINK]] as const) b.move(x, 0, z, () => { donut(b, 0.095, 0.042, 0.045, 12, 5, () => pastel(b, c)); white(b); b.lathe([[0.1, 0.08], [0.09, 0.105], [0, 0.106]], 12); });
      b.move(sx, 0, sz, () => { donut(b, 0.17, 0.055, 0.05, 16, 5, (i) => (i % 4 < 2 ? white(b) : pastel(b, SEA))); pastel(b, LEMON); b.lathe([[0.19, 0.09], [0.17, 0.12], [0, 0.121]], 14); });
      bridge(b, [-0.11, 0.142, 0.13], [-0.11, 0.055, 0.67], 0.18, { tones: DECKS[5], beam: () => white(b), step: 0.055 });
    },
    walls: (b) => {
      // La salle des commandes : une boîte ronde, un ruban de verre.
      b.move(-0.03, 0, zf - 0.14, () => {
        const plan = oblong(0.42, 0.28, 0.09, 3);
        pastel(b, LEMON, 0.3); loft(b, plan, [[0.01, y0], [0.01, y0 + 0.03], [0, y0 + 0.035], [0, 0.43]], false);
        white(b); loft(b, plan, [[0.001, 0.34], [0.01, 0.345], [0.01, 0.42], [0, 0.43]], false);
        walls(b, 0.42, 0.28, (len, side) => {
          const n = side % 2 ? 1 : 3;
          for (let k = 0; k < n; k++) b.use(k === 1 ? LAMP : GLASS, { glow: k === 1 ? 2 : 1, vary: 0.03, snow: 0 }).face(box((len - 0.17) / n - 0.01, 0.055, ((k + 0.5) / n - 0.5) * (len - 0.17), 0.355).map(([p, q]): Vec3 => [p, q, 0.012]));
        });
      });
      b.move(ax, 0, az, () => { column(b, 0.088, 0.125, 1.42, SHELLAC, [0.62, 1.06]); for (const y of [0.3, 0.8]) { pastel(b, '#f39a8d'); b.lathe([[0.089, y], [0.093, y + 0.003], [0.093, y + 0.087], [0.089, y + 0.09]], 16); } });
      b.move(-0.13, 0, -0.53, () => column(b, 0.066, 0.105, 1.1, MINT, [0.72]));
      b.move(0.13, 0, -0.53, () => column(b, 0.056, 0.105, 0.84, '#f39a8d', [0.56]));
      // La grande sphère sur ses béquilles.
      b.move(sx, 0, sz, () => {
        white(b); for (let k = 0; k < 7; k++) { const u = (k + 0.5) / 7; b.tube([polar(u, 0.19, 0.11), polar(u, sr * 0.97, sy - 0.03)], 0.013, 5); }
        b.move(0, sy, 0, () => { pastel(b, PINK, 0.7); b.ball(sr, sr, sr, { detail: 2 }); });
      });
    },
    roof: (b) => {
      // Un chapeau rayé sur la salle, les colliers en dents de scie des colonnes, la ceinture de la sphère.
      b.move(-0.03, 0, zf - 0.14, () => {
        const lid = pans(0.52, 0.16, 0.45, 0.56, 0, 0.38, 0.1);
        lid.forEach((s, q) => { const n = q % 2 ? 4 : 5; for (let i = 0; i < n; i++) { striped(b)(i + q); b.face([s(i / n, 0), s((i + 1) / n, 0), s((i + 1) / n, 1), s(i / n, 1)]); } });
        white(b); loft(b, oblong(0.52, 0.38, 0.004), [[-0.02, 0.425], [0, 0.43], [0, 0.45], [-0.004, 0.452]], false);
        b.use(SHELLAC, { vary: 0, snow: 0.7 }).move(0, 0.545, 0, () => b.box(0.17, 0.03, 0.11, { bevel: 0.01 }));
        b.move(0.05, 0.575, 0, () => { white(b); b.tube([[0, 0, 0], [0, 0.17, 0]], 0.007, 5); b.move(0, 0.2, 0, () => starburst(b, 0.062, 6)); });
      });
      for (const [x, z, r, y, n] of [[ax, az, 0.093, 1.2, 9], [-0.13, -0.53, 0.071, 0.94, 7], [0.13, -0.53, 0.061, 0.7, 7]] as const) b.move(x, 0, z, () => { tinted(b, 0.2); b.lathe([[r - 0.004, y], [r + 0.004, y + 0.002], [r + 0.004, y + 0.075], [r - 0.004, y + 0.078]], 16); for (let k = 0; k < n; k++) { tinted(b, 0.2); b.face([polar(k / n, r + 0.004, y + 0.004), polar((k + 0.5) / n, r + 0.004, y - 0.055), polar((k + 1) / n, r + 0.004, y + 0.004)]); } });
      b.move(sx, sy, sz, () => {
        const f = (u: number, v: number): Vec3 => { const a = v * 0.62 - 0.34; return polar(u, (sr + 0.013) * Math.cos(a), (sr + 0.013) * Math.sin(a)); };
        for (let k = 0; k < 20; k++) for (let j = 0; j < 3; j++) { const [u0, u1, v0, v1] = [k / 20, (k + 1) / 20, j / 3, (j + 1) / 3]; striped(b)(k); b.face([f(u0, v0), f(u1, v0), f(u1, v1), f(u0, v1)]); if (!j) { striped(b)(k); b.face([f(u0, 0), f((k + 0.5) / 20, -0.32), f(u1, 0)]); } }
        white(b); b.lathe([[0.06, sr - 0.014], [0.064, sr + 0.012], [0, sr + 0.016]], 12);
        metal(b, CHROME); b.tube(seq(10).map((u) => polar(u, 0.075, sr + 0.05)), 0.006, 3); for (let k = 0; k < 5; k++) b.tube([polar(k / 5, 0.07, sr - 0.02), polar(k / 5, 0.075, sr + 0.05)], 0.005, 3);
      });
      // Le feu rouge du plus haut mât.
      b.move(ax, 1.435, az, () => { white(b); b.lathe([[0.03, 0], [0.024, 0.02], [0, 0.022]], 10); b.use('#ff6a4a', { glow: 2, vary: 0, snow: 0 }).move(0, 0.034, 0, () => b.ball(0.022, 0.026, 0.022, { detail: 0 })); });
    },
    trade: (b) => {
      b.move(-0.075, y0, zf + 0.004, () => roundDoor(b, 0.105, { frame: SHELLAC, sill: SHELLAC, metal: CHROME, step: 0.08 }));
      // La cuve d'algues, sa spirale de verre où le vert monte au soleil.
      b.move(px, 0, pz, () => {
        donut(b, 0.17, 0.045, 0.055, 18, 5, (i) => (i % 6 < 3 ? white(b) : pastel(b, LEMON)));
        b.use(ALGAE[1], { glow: 1, vary: 0.02, snow: 0 }).lathe([[0.15, 0.07], [0, 0.072]], 16);
        for (let k = 0; k < 7; k++) b.use(k % 2 ? ALGAE[2] : ALGAE[0], { glow: 1, vary: 0.04, snow: 0 }).move(Math.cos(k * 2.4) * 0.1, 0.074, Math.sin(k * 2.4) * 0.1, () => b.lathe([[0.034 - k * 0.002, 0], [0, 0.003]], 7, { smooth: false }));
        white(b); b.lathe([[0.03, 0.05], [0.022, 0.1], [0.022, 0.72], [0.05, 0.735], [0.05, 0.76], [0, 0.775]], 10);
        const turns = 3.5;
        const coil = seq(32).map((f): Vec3 => polar(f * turns, lerp(0.115, 0.085, f), lerp(0.13, 0.7, f)));
        b.use(ALGAE[0], { glow: 3, vary: 0.05, snow: 0.05 }); pipe(b, coil, 0.032, 5);
        metal(b, CHROME); for (let k = 0; k < 4; k++) b.tube([polar(k / 4 + 0.06, 0.15, 0.08), polar(k / 4 + 0.06, 0.118, 0.72)], 0.006, 3);
      });
      // Les tuyaux : au ciel d'une colonne à l'autre, sur l'eau de flotteur en flotteur.
      pastel(b, MUSTARD); pipe(b, [[ax, 1.3, az - 0.07], [ax, 1.32, az - 0.13], [ax + 0.05, 1.3, az - 0.19], [-0.2, 1.12, -0.52], [-0.16, 1.13, -0.53], [-0.13, 1.09, -0.53]], 0.022, 5);
      pastel(b, SEA); pipe(b, [[-0.13, 0.98, -0.47], [-0.06, 0.96, -0.43], [0.06, 0.92, -0.47], [0.13, 0.9, -0.52], [0.13, 0.83, -0.53]], 0.02, 5);
      pastel(b, MUSTARD); pipe(b, [[0.13, 0.6, -0.47], [0.17, 0.62, -0.4], [0.28, 0.76, -0.32], [0.38, 0.79, -0.25], [0.43, 0.77, -0.22], [0.44, 0.72, -0.22]], 0.02, 5);
      b.use('#f39a8d', { vary: 0.01, snow: 0.2 }); pipe(b, [[-0.27, 0.075, 0.26], [-0.18, 0.05, 0.33], [-0.05, 0.045, 0.36], [0.08, 0.05, 0.34], [0.16, 0.09, 0.33]], 0.021, 5);
      for (const [x, z] of [[-0.215, 0.305], [0.02, 0.355]]) b.move(x, LEVEL + 0.006, z, () => donut(b, 0.034, 0.014, 0.002, 9, 5, () => white(b)));
      pastel(b, SEA); pipe(b, [[sx + 0.02, 0.34, sz + 0.03], [sx + 0.03, 0.24, sz + 0.12], [0.5, 0.2, 0.0], [0.51, 0.2, 0.12], [0.51, 0.22, 0.2]], 0.022, 5);
      // Le mouleur : la trémie de granulés, la machine, la glissière à canards.
      const py = y0 - 0.02;
      b.move(0.5, py, 0.25, () => {
        pastel(b, MINT); loft(b, oblong(0.17, 0.15, 0.04, 2), [[0, 0], [0.004, 0.015], [0.004, 0.15], [-0.01, 0.165]]);
        white(b); loft(b, oblong(0.17, 0.15, 0.04, 2), [[0.004, 0.105], [0.011, 0.11], [0.011, 0.128], [0.004, 0.133]], false);
        metal(b, CHROME); b.lathe([[0.03, 0.16], [0.034, 0.185], [0.095, 0.265], [0.098, 0.275], [0.088, 0.275]], 14);
        for (let k = 0; k < 10; k++) b.use(PLASTIC[k % 5], { vary: 0.02, snow: 0.1, glow: 1 }).move(Math.cos(k * 2.4) * 0.02 * Math.sqrt(k), 0.285 - k * 0.0018, Math.sin(k * 2.4) * 0.02 * Math.sqrt(k), () => b.ball(0.021, 0.019, 0.021, { detail: 0 }));
        b.use(DARK, { vary: 0, snow: 0 }).move(-0.0895, 0.03, 0, () => b.turn(-Math.PI / 2, () => b.face(box(0.1, 0.065).map(([p, q]): Vec3 => [p, q, 0.001]))));
      });
      const slide = bend([[0.41, py + 0.035], [0.3, py + 0.028], [0.2, py + 0.02], [0.11, py - 0.01], [0.045, LEVEL + 0.012]]);
      const chute: Spot = (u, v) => { const [x, y] = slide(1 - v); return [x, y, 0.25 + (1 - v) ** 2 * 0.26 + (0.5 - u) * 0.1]; };
      cloth(b, (u, v) => chute(1 - u, v), 1, 8, () => pastel(b, POOL), 0.012);
      for (const u of [0, 1]) { white(b); b.tube(seq(8).map((v) => { const p = chute(u, v); return [p[0], p[1] + 0.012, p[2]] as Vec3; }), 0.011, 5); }
      for (const [v, c] of [[0.82, 0], [0.4, 1]] as const) { const p = chute(0.5, v); toyduck(b, p[0], p[1] + 0.004, p[2], Math.PI + 0.35, PLASTIC[c], 0.78); }
      // Trois bacs de granulés, une couleur chacun.
      for (let k = 0; k < 3; k++) b.move(0.3 + k * 0.115, py, 0.415, () => {
        white(b); loft(b, oblong(0.098, 0.09, 0.018), [[-0.008, 0], [0, 0.05], [-0.008, 0.05], [-0.012, 0.035]], false);
        b.use(PLASTIC[k], { vary: 0.02, snow: 0.2, glow: 1 }); loft(b, oblong(0.082, 0.074, 0.018), [[0, 0.036], [-0.02, 0.052]]);
        for (let j = 0; j < 3; j++) b.use(PLASTIC[k], { vary: 0.07, snow: 0.2, glow: 1 }).move(Math.cos(j * 2.4) * 0.011 * Math.sqrt(j + 1), 0.056, Math.sin(j * 2.4) * 0.011 * Math.sqrt(j + 1), () => b.ball(0.017, 0.015, 0.017, { detail: 0 }));
      });
    },
    decor: (b) => {
      // La flottille prend le large ; un canard du pays la regarde passer.
      toyduck(b, 0.075, LEVEL, 0.595, 2.8, PLASTIC[0], 0.95); toyduck(b, 0.21, LEVEL, 0.585, 3.05, '', 0.85); toyduck(b, 0.335, LEVEL, 0.55, 3.4, PLASTIC[2], 0.85);
      duck(b, -0.27, 0.53, 0.3, true, 0.85);
      for (const [k, r] of [0.04, 0.032, 0.024, 0.014].entries()) b.move(0.208, y0 - 0.008 + k * 0.021, 0.405, () => donut(b, r, 0.0125, 0, 9, 4, () => b.use(PLASTIC[[2, 0, 1, 3][k]], { glow: 1, vary: 0, snow: 0.3 })));
      rush(b, 0.67, 0.08, 0.9); rush(b, -0.66, -0.06, 0.9, 2); rush(b, 0.42, -0.55, 1, 2); rush(b, -0.42, -0.57, 0.95);
      pads(b, -0.4, 0.52, 2, '#f7a8b8');
    },
  };
})();

/** Les eaux du cristal : le cœur, le corps, la pointe. */
const DEW = ['#6fd3d6', '#a9ebe6', '#f2fffd'] as const;
const LILAC = ['#9d88e6', '#c7b8f6', '#f6f1ff'] as const;
const ROSE = ['#ef8db4', '#f9bfd5', '#fff2f6'] as const;
const HONEYED = ['#f0a848', '#f9d08a', '#fff4d8'] as const;
/** Un prisme taillé à `n` pans, le pied en y = 0 : le cœur luit en bas, la pointe est claire ; `cut` lui donne une table au lieu d'une pointe. */
function prism(b: Builder, n: number, r: number, h: number, [low, mid, high]: readonly [string, string, string], o: { spin?: number; tip?: number; skew?: number; cut?: boolean; edges?: boolean } = {}): void {
  const { spin = 0.3, tip = Math.min(0.42, (r * 1.7) / h), skew = 0.4, cut = false, edges = false } = o;
  const at = (k: number, q: number, y: number): Vec3 => { const a = spin + ((k % n) / n) * TAU; return [Math.sin(a) * q, y, Math.cos(a) * q]; };
  // Les pans ne s'arrêtent pas tous à la même hauteur : c'est ce qui fait le cristal.
  const crownAt = (k: number): number => h * (1 - tip * (cut ? 1 : 1 + 0.35 * Math.sin((k % n) * 2.1 + spin)));
  const apex: Vec3 = [skew * r * 0.6, h, -skew * r * 0.4];
  const waist = h * 0.36;
  for (let k = 0; k < n; k++) {
    const shine = [0.15, 0.75, 0.35, 1, 0.55, 0.05, 0.85, 0.45][(k * 3 + n) % 8];
    b.use(mix(low, mid, shine * 0.7), { glow: 3, vary: 0.03, snow: 0.05 }).face([at(k, r * 0.86, -0.05), at(k + 1, r * 0.86, -0.05), at(k + 1, r, waist), at(k, r, waist)]);
    b.use(mix(mid, high, shine), { glow: 1, vary: 0.02, snow: 0.15 }).face([at(k, r, waist), at(k + 1, r, waist), at(k + 1, r * 0.95, crownAt(k + 1)), at(k, r * 0.95, crownAt(k))]);
    b.use(mix(mid, high, 0.35 + 0.65 * (1 - shine)), { glow: 1, vary: 0.02, snow: 0.3 });
    if (cut) b.face([at(k, r * 0.95, crownAt(k)), at(k + 1, r * 0.95, crownAt(k + 1)), at(k + 1, r * 0.56, h), at(k, r * 0.56, h)]);
    else b.face([at(k, r * 0.95, crownAt(k)), at(k + 1, r * 0.95, crownAt(k + 1)), apex]);
    if (edges) { b.use('#ffffff', { glow: 1, vary: 0, snow: 0.1 }); b.tube([at(k, r, waist * 0.6), at(k, r * 0.95, crownAt(k)), cut ? at(k, r * 0.56, h) : apex], [0.002, 0.0055, 0.003], 3); }
  }
  if (cut) b.use(high, { glow: 1, vary: 0, snow: 0.3 }).face(Array.from({ length: n }, (_, k) => at(k, r * 0.56, h)));
}
/** Étoiles : la cristallerie. Les feuilles boivent la rosée et la versent au cœur du nénuphar, où poussent de grands prismes. */
const dewPrisms: Craft = (() => {
  const [cz, y0] = [-0.24, 0.07];
  type Shard = readonly [sides: number, r: number, h: number, x: number, z: number, roll: number, pitch: number, tones: typeof DEW | typeof LILAC | typeof ROSE | typeof HONEYED];
  const heart: readonly Shard[] = [
    [8, 0.125, 1.3, 0.0, -0.33, 0.03, -0.03, DEW], [5, 0.098, 1.02, -0.14, -0.31, 0.25, -0.02, DEW], [4, 0.095, 0.92, 0.15, -0.31, -0.28, -0.02, DEW],
    [5, 0.07, 0.72, -0.07, -0.24, 0.12, 0.16, LILAC], [8, 0.064, 0.6, 0.09, -0.23, -0.14, 0.2, ROSE],
    [4, 0.066, 0.66, -0.24, -0.36, 0.55, -0.12, LILAC], [5, 0.062, 0.58, 0.25, -0.37, -0.58, -0.14, DEW], [5, 0.075, 0.74, 0.05, -0.46, -0.08, -0.38, DEW], [4, 0.055, 0.5, -0.14, -0.47, 0.25, -0.55, ROSE],
  ];
  const beds: ReadonlyArray<readonly [number, number, readonly Shard[]]> = [
    [-0.47, 0.13, [[5, 0.062, 0.5, 0, 0, 0.05, -0.02, LILAC], [4, 0.05, 0.36, -0.06, 0.02, 0.38, 0.05, LILAC], [8, 0.043, 0.3, 0.06, 0.03, -0.35, 0.15, DEW], [5, 0.034, 0.2, 0.01, 0.07, 0.0, 0.5, LILAC]]],
    [0.47, 0.11, [[4, 0.062, 0.44, 0, 0, -0.06, -0.02, ROSE], [5, 0.048, 0.33, 0.06, 0.02, -0.38, 0.05, ROSE], [8, 0.042, 0.27, -0.06, 0.03, 0.36, 0.15, HONEYED], [4, 0.034, 0.19, 0, 0.07, 0.1, 0.5, ROSE]]],
  ];
  const grow = (b: Builder, list: readonly Shard[], y: number, edges: number): void => list.forEach(([n, r, h, x, z, roll, pitch, tones], k) => b.move(x, y, z, () => b.roll(roll, () => b.pitch(pitch, () => prism(b, n, r, h, tones, { spin: 0.3 + k * 0.7, skew: k % 2 ? 0.5 : -0.4, edges: k < edges })))));
  return {
    seed: 4170,
    base: (b) => {
      basin(b, 6, shore(0.72, 2), 8);
      b.move(0, 0, -0.17, () => lily(b, 0.49, y0, { n: 26, veins: 0, notch: 0.55 }));
      tinted(b, 0.5); b.move(0, 0, -0.17, () => b.lathe([[0.425, y0 + 0.004], [0.41, y0 + 0.01], [0.385, y0 + 0.008]], 26));
      beds.forEach(([x, z], k) => b.move(x, 0, z, () => lily(b, 0.2, 0.06, { n: 18, veins: 6, rim: 0.035, notch: k ? 0.3 : 0.7, tone: CELADON[1 + k] })));
      for (const s of [-1, 1]) b.move(s * 0.29, 0, 0.45, () => lily(b, 0.165, 0.055, { n: 16, veins: 5, rim: 0.028, notch: s > 0 ? 0.1 : 0.9, tone: CELADON[s > 0 ? 0 : 1] }));
      for (const [z, r, y] of [[0.4, 0.085, 0.076], [0.545, 0.075, 0.066], [0.665, 0.055, 0.052]]) b.move(0, y, z, () => { b.use(CELADON[1], { vary: 0.02, snow: 0.8 }).lathe([[r * 0.7, -0.05], [r, -0.01], [r, 0], [0, 0.002]], 14); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r, -0.008], [r * 1.05, 0], [r * 0.97, 0.006]], 14); });
    },
    walls: (b) => {
      // La graine de porcelaine, la porte dedans ; les prismes lui percent l'épaule.
      b.move(0, y0, cz, () => {
        ceramic(b); b.lathe([[0.2, 0], [0.215, 0.07], [0.205, 0.16], [0.16, 0.25], [0.09, 0.3], [0, 0.31]], 20);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.2, 0.006], [0.222, 0.012], [0.21, 0.026]], 20);
      });
      grow(b, heart, y0, 3);
      beds.forEach(([x, z, list]) => b.move(x, 0, z, () => grow(b, list, 0.06, 1)));
    },
    roof: (b) => {
      // Les pétales s'ouvrent autour, trempés dans la couleur du joueur.
      b.move(0, y0, -0.27, () => corolla(b, 8, 0.115, bend([[0.23, 0.0], [0.33, 0.035], [0.4, 0.13], [0.425, 0.25], [0.415, 0.34]]), { spin: 0.5 / 8, nu: 4, nv: 5, tip: '#ee94aa', under: '#ffe1d2', thick: 0.013, skip: [0, 7], dipped: 3 }));
      // Deux feuilles-coupes boivent la rosée, chacune au-dessus de son semis.
      for (const [s, h, r] of [[-1, 0.92, 0.175], [1, 0.78, 0.16]] as const) {
        const [x, z] = s < 0 ? [-0.47, 0.13] : [0.47, 0.11];
        b.use('#7fb98f', { vary: 0.03, snow: 0.3 }); pipe(b, [[s * 0.63, -0.25, -0.12], [s * 0.655, h * 0.4, -0.13], [s * 0.64, h * 0.75, -0.1], [s * 0.6, h * 0.96, -0.03], [s * 0.54, h, 0.04]], [0.026, 0.021, 0.018, 0.015, 0.012], 6);
        b.move(s * 0.53, h + 0.01, 0.045, () => b.pitch(0.34, () => b.roll(s * 0.16, () => { parasolLeaf(b, r, 0.018, 12); b.move(0, 0.012, 0.03, () => pearl(b, 0.026)); })));
        lit(b, AQUA, 3); b.tube([[x + s * 0.02, h - 0.085, z + 0.065], [x + s * 0.01, h - 0.2, z + 0.06], [x, 0.42, z + 0.03]], [0.006, 0.0085, 0.011], 5);
        for (const f of [0.35, 0.7]) b.move(x + s * 0.012, lerp(0.42, h - 0.1, f), z + 0.05, () => b.ball(0.016, 0.022, 0.016, { detail: 0 }));
      }
    },
    trade: (b) => {
      b.move(0, y0 + 0.002, cz + 0.205, () => roundDoor(b, 0.105, { frame: CERAMIC, sill: HONEY, step: 0.08, leaf: () => { b.use(GOLD, { glow: 1, vary: 0, snow: 0 }); plate(b, disc(0.1, 0.14), 0.006); lit(b, AQUA, 3); b.face(disc(0.084, 0.05).map(([x, y]): Vec3 => [x, y + 0.016, 0.009])); } }));
      // L'eau nourricière déborde du nénuphar.
      for (const u of [0.17, 0.83, 0.38, 0.64]) b.move(0, 0, -0.17, () => fall(b, u, 0.07, [0.48, y0 + 0.04], [0.54, LEVEL], 2));
      // À droite, la table du tailleur : des prismes à table, prêts à partir.
      b.move(0.29, 0.055, 0.45, () => {
        honey(b); b.lathe([[0.112, 0], [0.118, 0.028], [0, 0.03]], 16);
        for (const [x, z, n, r, h, tones] of [[-0.055, -0.03, 8, 0.036, 0.15, DEW], [0.03, -0.055, 5, 0.034, 0.18, ROSE], [0.07, 0.02, 4, 0.034, 0.12, HONEYED], [-0.01, 0.045, 8, 0.03, 0.09, LILAC]] as const) b.move(x, 0.03, z, () => prism(b, n, r, h, tones, { cut: true, tip: 0.2, skew: 0 }));
      });
      // À gauche, la caisse de miel où ils voyagent debout, comme des cierges.
      b.move(-0.29, 0.055, 0.45, () => b.turn(0.25, () => {
        honey(b); loft(b, oblong(0.2, 0.14, 0.02), [[0, 0], [0.004, 0.07], [-0.008, 0.07], [-0.01, 0.045]], false); b.use('#8b5d3f', { snow: 0 }); loft(b, oblong(0.2, 0.14, 0.02), [[-0.01, 0.045], [-0.012, 0.046]]);
        tinted(b, 0.3); loft(b, oblong(0.2, 0.14, 0.02), [[0.0022, 0.028], [0.007, 0.03], [0.008, 0.048], [0.0035, 0.05]], false);
        for (let k = 0; k < 8; k++) b.move(((k % 4) - 1.5) * 0.044, 0.05, k < 4 ? -0.028 : 0.028, () => prism(b, [8, 5, 4][k % 3], 0.02, 0.085 + (k % 3) * 0.018, [DEW, ROSE, LILAC, HONEYED][(k * 3) % 4], { spin: k }));
      }));
    },
    decor: (b) => {
      // Une libellule aux ailes de cristal s'est posée sur la caisse.
      b.move(-0.23, 0.225, 0.485, () => b.turn(-0.7, () => {
        b.use('#3f9fae', { glow: 1, vary: 0, snow: 0 }).tube([[0.035, 0.004, 0], [0, 0, 0], [-0.08, 0.02, 0]], [0.011, 0.009, 0.003], 5);
        both((q) => { for (const x of [0.012, -0.008]) b.use('#eafffb', { glow: 1, vary: 0.02, snow: 0 }).blade([x, 0.008, 0], [x * 8, 0.25, q], 0.075, 0.024, [0, 1, 0]); });
      }));
      for (const [x, z, a] of [[0.11, 0.6, 0.9], [-0.12, 0.64, 2.5]]) carp(b, x, z, a, 1, '#ffb27a');
      bellflower(b, 0.6, 0.34, 0.3, [-0.03, 0.05], 0.65);
      rush(b, 0.46, -0.52, 1, 2); rush(b, -0.5, -0.48, 0.9); rush(b, -0.68, 0.3, 0.75); pads(b, -0.5, 0.4, 2, BLUSHED); pads(b, 0.06, -0.67, 2);
    },
  };
})();

/** Le marais aux époques 2 à 6. */
export const MARSH_AGES = landed('marsh', {
  'make:hearth@2': reedHall,
  'make:hearth@3': mereHall,
  'make:hearth@4': steamerHall,
  'make:hearth@5': buoyHall,
  'make:hearth@6': lotusHall,
  'make:hut@2': reedHut,
  'make:hut@3': stiltCottage,
  'make:hut@4': pumpHouse,
  'make:hut@5': houseboat,
  'make:hut@6': lotusBud,
  'make:field@2': fishery,
  'make:field@3': carpPonds,
  'make:field@4': hatchery,
  'make:field@5': aquafarm,
  'make:field@6': lotusTerraces,
  'make:store@2': reedStores,
  'make:store@3': stiltBarn,
  'make:store@4': pontoonShed,
  'make:store@5': buoyStores,
  'make:store@6': lotusStores,
  'make:workshop@2': canoeYard,
  'make:workshop@3': shipwright,
  'make:workshop@4': dryDock,
  'make:workshop@5': upturnedHull,
  'make:workshop@6': leafLoom,
  'make:smelter@2': peatFurnace,
  'make:smelter@3': millForge,
  'make:smelter@4': caissonFurnace,
  'make:smelter@5': buoyForge,
  'make:smelter@6': sunLotus,
  'make:tower@2': heronNest,
  'make:tower@3': stiltBelfry,
  'make:tower@4': screwPile,
  'make:tower@5': buoyWatch,
  'make:tower@6': lotusWatch,
  'make:camp@2': reedIsland,
  'make:camp@3': fowlersLodge,
  'make:camp@4': shootingPontoon,
  'make:camp@5': amphibian,
  'make:camp@6': leafTent,
  'make:barracks@2': reedFort,
  'make:barracks@3': mereKeep,
  'make:barracks@4': joustingYard,
  'make:barracks@5': bouncyCastle,
  'make:barracks@6': lotusCloister,
  'make:market@2': reedMarket,
  'make:market@3': stiltMarket,
  'make:market@4': kioskMarket,
  'make:market@5': shellMarket,
  'make:market@6': blossomMarket,
  'make:lore@2': reedSchool,
  'make:lore@3': mereCollege,
  'make:lore@4': hydroAcademy,
  'make:lore@5': marineLab,
  'make:lore@6': rainCircle,
  'make:factory@2': reedKiln,
  'make:factory@3': flaxLoom,
  'make:factory@4': pearConverter,
  'make:factory@5': algaeRefinery,
  'make:factory@6': dewPrisms,
});
