import { along, cloth, collar, cover, CREAM, cream, crown, ground, jar, motif, over, pan, pennon, pole, ridgecap, rock, ROPE, sheaf, size, TAU, team, upright, WHITE, type Spot } from '../buildings.ts';
import { agave, arch, ASHLAR, bar, blocks, box, BRICK, bricksOn, BRONZE, bronzeShield, ceramic, CHROME, CLAYTILE, COPPER, coping, crownOf, DARK, disc, DRESSED, drum, framed, frieze, gaslight, GLASS, glazed, GOLD, graded, halo, IRON, KILN, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, painted, pans, PATINA, petal, PLASTER, plate, plaza, prow, raise, recast, ringed, roundDoor, sash, SEA, sheer, SHELLAC, shrub, slabs, SLATE, slopes, starburst, TERRAZZO, TILE, tiles, timber, walls, type Craft, type Draw, type Flat, type Skin } from '../epochs.ts';
import { barrel, WOOD, WOOD_DARK } from '../lib/assets/homes.ts';
import { cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder, type MeshData } from '../lib/engine/mesh.ts';

/**
 * L'arsenal, du bronze (2) aux étoiles (6) : il change de métier à chaque époque, et l'engin qui en sort se lit de loin.
 * 2 : les béliers, un tronc énorme pendu à son portique. 3 : les trébuchets, une grue et sa roue d'écureuil. 4 : les canons, une
 * rotonde autour d'une plaque tournante. 5 : le silo, une fusée ventrue qui sort d'une coupole. 6 : le berceau du colosse, quatre
 * bras penchés sur un marcheur. Façade vers +z. L'ouvrage est le même partout ; le sol, la charpente et le toit disent le terrain.
 */

// ------------------------------------------------------------- outils

const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
const pick = <T>(b: Builder, of: readonly T[]): T => of[Math.floor(b.random() * of.length)];
/** Un point du sol : `u` en tours, 0 devant, un quart à droite. */
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
const around = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
const metal = (b: Builder, color: string): void => void b.use(color, { glow: 1, vary: 0.02, snow: 0.2 });
const iron = (b: Builder): void => void b.use('#4f4c4b', { vary: 0.03, snow: 0.2 });
const lit = (b: Builder, color: string, glow: 1 | 2 | 3 = 2): void => void b.use(color, { glow, snow: 0, vary: 0 });
const together = (...draws: Draw[]): Draw => (b) => { for (const draw of draws) draw(b); };
const both = (draw: (s: number) => void): void => { for (const s of [-1, 1]) draw(s); };
/** Une pièce posée plus haut : sur un plancher, sur une terrasse. */
const raised = (y: number, draw: Draw): Draw => (b) => void b.move(0, y, 0, () => draw(b));
/** Tout un plan, sauf son sol, posé plus haut. */
const lifted = <P extends 'walls' | 'roof' | 'trade' | 'decor'>(y: number, plan: Record<P, Draw>): Record<P, Draw> => Object.fromEntries(Object.entries<Draw>(plan).map(([part, draw]) => [part, raised(y, draw)])) as Record<P, Draw>;
/** Un tube dont le tracé tient dans le plan de normale `n` : sa section ne se tord jamais. */
function limb(b: Builder, pts: readonly Vec3[], r: number | readonly number[], sides: number, n: Vec3): void {
  const y = unit(n);
  const z = unit(cross(Math.abs(y[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], y));
  const x = cross(y, z);
  b.within([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0], () => void b.tube(pts.map((p): Vec3 => [dot(p, x), dot(p, y), dot(p, z)]), r, sides));
}
/** Une plaque de neige ou de mousse, couchée sur une pente. */
const patch = (b: Builder, roof: Spot, u: number, v: number, r: number, h: number): void => upright(b, over(roof, u, v, 0.02), over(roof, u, v, 1.02), () => b.lathe([[r, -0.03], [r * 0.86, h * 0.5], [r * 0.45, h], [0, h * 1.1]], 8, { rough: 0.15 }));
const strip = (b: Builder, s: Spot, nu: number, nv = 1, paint?: (i: number, j: number) => void): void => {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    paint?.(i, j);
    b.face([s(i / nu, j / nv), s((i + 1) / nu, j / nv), s((i + 1) / nu, (j + 1) / nv), s(i / nu, (j + 1) / nv)]);
  }
};

// --------------------------------------------------------------- sols

/** L'emprise : celle de la caserne. */
const YARD = (a: number): number => 0.905 + 0.018 * Math.sin(a * 3 + 1);
const at2 = (u: number, r: number): [number, number] => [Math.sin(u * TAU) * r, Math.cos(u * TAU) * r];
const spot = (u: number, f: number, y = 0): Vec3 => polar(u, YARD(u * TAU) * f, y);
/** Un sol en anneaux, du milieu vers le bord : part du rayon, hauteur, couleur. */
type Band = readonly [f: number, y: number, color: string, skin?: Skin];
function rings(b: Builder, rows: readonly Band[], n = 28): void {
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) {
    const [[f0, y0], [f1, y1, color, skin]] = [rows[r - 1], rows[r]];
    const [p, q] = [k / n, (k + 1) / n];
    const quad = [spot(p, f1, y1), spot(q, f1, y1), spot(q, f0, y0), spot(p, f0, y0)];
    b.use(color, { vary: 0.025, snow: 0.8, ...skin }).face(r === 1 ? quad.slice(0, 3) : quad);
  }
}
/** Une touffe d'herbe fine, à la mode du lieu. */
function sprig(b: Builder, p: Vec3, h: number, w: number, hues: readonly string[]): void {
  hues.forEach((hue, k) => {
    const a = k * 1.35 + b.random();
    b.use(hue, { vary: 0.1, sway: 0.06, snow: 0.7 }).blade([p[0] + Math.cos(a) * 0.012, p[1], p[2] + Math.sin(a) * 0.012], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], h * (0.75 + b.random() * 0.5), w, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.97, 0.06, h * 0.1);
  });
}

// La forêt : humus, mousse, fougères, arbres que l'on n'abat pas.
const TRUNK = ['#76543a', '#8d6846', '#5a3d28'] as const;
const MOSS = ['#5f7236', '#6d8a3a', '#809c43'] as const;
const CUT = '#e2b981';
function fern(b: Builder, p: Vec3, s = 1): void {
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4 + p[0] * 9;
    b.use(k % 2 ? '#5f9440' : '#7fb04e', { vary: 0.08, sway: 0.05, snow: 0.8 }).blade(p, [Math.cos(a), 0.8 - (k % 3) * 0.2, Math.sin(a)], (0.15 + b.random() * 0.05) * s, 0.05 * s, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.06, 0.035 * s);
  }
}
/** Un champignon ; `glow` à 3 : son chapeau luit la nuit. */
function cap(b: Builder, p: Vec3, s = 1, hue = '#d8452f', glow: 0 | 3 = 0): void {
  b.move(...p, () => b.size(s, s, s, () => {
    b.use('#f3e8d4', { snow: 0.2 }).lathe([[0.014, -0.01], [0.012, 0.045]], 5);
    b.use(hue, { vary: 0.05, snow: 0.6, glow }).move(0, 0.036, 0, () => b.lathe([[0.012, 0], [0.042, 0.004], [0.034, 0.024], [0, 0.036]], 7));
  }));
}
function glade(b: Builder, soil: string, o: { ferns?: readonly number[]; caps?: readonly number[]; moss?: number; hue?: string; glow?: 0 | 3 } = {}): void {
  const { ferns = [], caps = [], moss = 9, hue, glow } = o;
  const worn = (f: number): string => mix(soil, '#c9a06a', f);
  rings(b, [[0, 0.034, soil], [0.3, 0.033, worn(0.3)], [0.6, 0.029, worn(0.15)], [0.8, 0.024, soil], [0.93, 0.016, mix(soil, MOSS[1], 0.55)], [1, -0.03, MOSS[0]], [0.985, -0.3, '#5c452e']]);
  for (let k = 0; k < moss; k++) b.use(pick(b, MOSS), { vary: 0.05, snow: 0.9 }).move(...spot(k * 0.618 + 0.31, 0.84 + 0.08 * b.random(), 0.01), () => b.lathe([[0.1, 0], [0.085, 0.022], [0, 0.032]], 7, { smooth: false, rough: 0.2, spin: k }));
  for (const u of ferns) fern(b, spot(u, 0.93), 0.9 + b.random() * 0.3);
  for (const u of caps) { const [x, , z] = spot(u, 0.92); cap(b, [x, 0.01, z], 1.3, hue, glow); cap(b, [x + 0.045, 0.008, z - 0.03], 0.85, hue, glow); }
}
/** Un sapin, de `y0` à `y1`, sur son tronc. */
function pine(b: Builder, x: number, z: number, y0: number, y1: number, rad: number, tiers = 5): void {
  b.move(x, 0, z, () => {
    b.use(TRUNK[0], { vary: 0.05, snow: 0.3 }).lathe([[rad * 0.34, -0.2], [rad * 0.24, 0.06], [rad * 0.04, y1 - 0.12]], 7, { smooth: false });
    const tall = Math.max(1, (y1 - 0.2 - y0) / Math.max(1, tiers - 1) / 0.2);
    for (let t = 0; t < tiers; t++) {
      const f = t / Math.max(1, tiers - 1);
      const [y, q] = [lerp(y0, y1 - 0.2, f), rad * (1 - f) ** 0.86 + 0.05];
      b.use('#2b5a3e', { sway: 0.02 + f * 0.05, vary: 0.03, snow: 0.5 }).move(0, y - 0.05, 0, () => b.lathe([[q * 0.72, 0], [q * 0.34, 0.13 * tall], [0, 0.25 * tall]], 7));
      const n = Math.round(6 + (1 - f) * 5);
      for (const row of [0, 1]) for (let k = 0; k < n; k++) {
        const a = ((k + row * 0.5) / n) * TAU + t * 0.7;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const [from, long] = [q * (row ? 0.12 : 0.34), q * (row ? 0.62 : 0.72) * (0.85 + b.random() * 0.3)];
        b.use(mix('#3f8358', '#6bb377', f * 0.6 + row * 0.35), { vary: 0.09, snow: 1 }).blade([c * from, y + (row ? 0.1 : 0.03), s * from], [c, row ? -0.16 : -0.42, s], long, 0.24 * (0.45 + q), [c * 0.62, 0.78, s * 0.62], 0.72 + f * 0.2 + row * 0.1, 0.02 + f * 0.05, long * 0.22);
      }
    }
  });
}

// Le marais : l'eau dans sa rive, joncs et nénuphars, un plancher au-dessus.
const DECK = 0.075;
const WATERS: Record<number, { deep: string; pale: string; ride: string; bank: readonly (readonly [number, number, string])[] }> = {
  2: { deep: '#2c4a2a', pale: '#54783a', ride: '#c3dcc0', bank: [[0.94, 0.05, '#5a4a35'], [1, -0.03, '#6f713e']] },
  3: { deep: '#25514c', pale: '#4b8468', ride: '#cfe6d2', bank: [[0.945, 0.052, '#665c3c'], [1, -0.03, '#7f8a45']] },
  4: { deep: '#27474c', pale: '#456f6a', ride: '#c4d8d6', bank: [[0.94, 0.056, '#4d585c'], [0.975, 0.056, '#a89c88'], [0.99, 0.0, '#8d8272']] },
  5: { deep: '#2f97a6', pale: '#62c8c4', ride: '#effffb', bank: [[0.935, 0.056, '#d5c7a8'], [0.976, 0.056, '#fbf1dd'], [0.99, 0.0, '#e2d6bd']] },
  6: { deep: '#3faeb0', pale: '#8fe4d6', ride: '#f4fffb', bank: [[0.93, 0.05, '#cfe0c6'], [0.97, 0.062, '#f8f1e6'], [0.99, 0.0, '#ecd9c6']] },
};
function basin(b: Builder, age: number): void {
  const { deep, pale, ride, bank } = WATERS[age];
  const wet: Skin = { glow: 1, snow: 0 };
  rings(b, [[0, 0.03, deep], [0.6, 0.03, deep, wet], [0.91, 0.03, pale, wet], ...bank, [0.985, -0.3, mix(bank[bank.length - 1][2], '#3d3429', 0.45)]]);
  for (let k = 0; k < 9; k++) {
    const u = (k + b.random() * 0.6) / 9;
    b.use(ride, { glow: 1, vary: 0.04, snow: 0 });
    around(b, u, YARD(u * TAU) * (0.85 + b.random() * 0.04), 0.033, () => b.face([[-0.06, 0, 0], [0, 0, 0.007], [0.06, 0, 0], [0, 0, -0.007]]));
  }
}
function rush(b: Builder, [x, , z]: Vec3, s = 1): void {
  sprig(b, [x, 0, z], 0.26 * s, 0.03 * s, ['#7f9448', '#a9b35e', '#7f9448', '#a9b35e', '#7f9448']);
  for (const d of [-0.02, 0.025]) {
    const h = (0.27 + b.random() * 0.08) * s;
    b.use('#a3ad5c', { sway: 0.1, snow: 0.3 }).tube([[x + d, 0, z], [x + d * 1.6, h, z + d]], 0.005, 3);
    b.use('#7c4a2a', { sway: 0.1, snow: 0.4 }).tube([[x + d * 1.5, h * 0.86, z + d * 0.9], [x + d * 1.62, h * 1.12, z + d]], [0.016, 0.013], 5);
  }
}
function pads(b: Builder, [x, , z]: Vec3, n = 3, flower = ''): void {
  for (let k = 0; k < n; k++) {
    const [a, s] = [k * 2.3 + x * 9, 0.036 + b.random() * 0.014];
    b.use(k % 2 ? '#6f9c4c' : '#87b058', { vary: 0.08, snow: 0.3 }).move(x + Math.cos(a) * 0.045, 0.036 + k * 0.0015, z + Math.sin(a) * 0.045, () => b.lathe([[s, 0], [0, 0.005]], 7, { smooth: false }));
  }
  if (flower) for (let k = 0; k < 6; k++) b.use(flower, { snow: 0 }).blade([x, 0.04, z], [Math.cos(k * 1.05), 0.9, Math.sin(k * 1.05)], 0.045, 0.026, [0, 1, 0], 1, 0);
}
const reeds = (b: Builder, rushes: readonly number[], lilies: readonly number[], flower: string): void => {
  for (const u of rushes) rush(b, spot(u, 0.9));
  for (const [k, u] of lilies.entries()) pads(b, spot(u, 0.875), 3, k % 2 ? '' : flower);
};
/** Un plancher rond de planches en long, sur ses pieux. */
function staging(b: Builder, r: number, tones: readonly string[], pile: string, n = 13): void {
  for (let k = 0; k < n; k++) {
    const x = ((k + 0.5) / n - 0.5) * r * 2;
    const h = Math.sqrt(Math.max(0.01, r * r - x * x)) - 0.01 - b.random() * 0.03;
    b.use(tones[(k * 2) % tones.length], { vary: 0.06, snow: 0.9 }).move(x, DECK - 0.03 + b.random() * 0.004, 0, () => b.box((r * 2 * 0.92) / n, 0.03, h * 2, { bevel: 0 }));
  }
  for (let k = 0; k < 10; k++) b.use(pile, { vary: 0.07, snow: 0.4 }).move(...polar((k + 0.5) / 10, r * 0.97), () => b.lathe([[0.034, -0.3], [0.03, DECK + 0.035], [0, DECK + 0.045]], 6));
}

// La montagne : une terrasse de pierre, des rochers, la neige aux creux.
const STONES = ['#d6cfc2', '#c6bfb2', '#b3aca1', '#cfc2b0', '#beb7ad'] as const;
const LAUZE = ['#7c7f86', '#8b8f96', '#9aa0a6', '#898685', '#a3a4a4'] as const;
const LARCH = ['#b87741', '#a76838', '#c98d55'] as const;
const SNOW = '#f7fbfd';
const LEDGE = 0.07;
/** Une plaque de neige qui ne fond pas. */
const drift = (b: Builder, p: Vec3, r: number, h = 0.03): void => void b.use(SNOW, { vary: 0.01, snow: 1 }).move(...p, () => b.turn(b.random() * 6, () => b.size(1, 1, 0.72, () => b.lathe([[r, -0.015], [r * 0.86, h * 0.55], [r * 0.45, h], [0, h * 1.08]], 8, { rough: 0.14 }))));
function ledge(b: Builder, floor: string, colors: readonly string[] = STONES, snows: readonly number[] = [0.36, 0.62, 0.8]): void {
  rings(b, [[0, LEDGE, floor], [0.35, LEDGE, mix(floor, '#ffffff', 0.12)], [0.7, LEDGE - 0.002, floor], [0.93, LEDGE - 0.004, mix(floor, '#8b8c63', 0.22)], [0.985, LEDGE - 0.02, colors[2]], [0.98, -0.3, mix(colors[2], '#5d564e', 0.4)]]);
  blocks(b, (u, v) => spot(u, 1 - v * 0.015, lerp(-0.08, LEDGE - 0.012, v)), 1, 0.26, () => b.use(pick(b, colors), { vary: 0.07, snow: 0.5 }), { depth: 0.02, closed: true });
  blocks(b, (u, v) => spot(u, 1.005 - v * 0.1, LEDGE - 0.012), 1, 0.26, () => b.use(pick(b, colors), { vary: 0.07, snow: 1 }), { depth: 0.022, closed: true });
  for (const u of snows) drift(b, spot(u, 0.83, LEDGE), 0.1 + b.random() * 0.05);
  for (let k = 0; k < 6; k++) sprig(b, spot((k + b.random() * 0.7) / 6, 0.87, LEDGE), 0.1, 0.028, ['#8b9d4a', '#a6b85e', '#c9b76c', '#a6b85e']);
}
/** Un rocher en trois bancs, la neige sur ses ressauts. */
function crag(b: Builder, x: number, z: number, r: number, h: number, colors: readonly string[] = ['#a7a198', '#979188', '#b6b0a6']): void {
  const n = 7;
  const plan = Array.from({ length: n }, (_, k): Flat => { const a = ((k + (b.random() - 0.5) * 0.6) / n) * TAU + x * 7 + z * 3; const q = r * (0.82 + b.random() * 0.3); return [Math.sin(a) * q, Math.cos(a) * q]; });
  let y0 = -0.3;
  for (const [k, [f, top]] of ([[1, 0.42], [0.8, 0.76], [0.56, 1]] as const).entries()) {
    const y1 = h * top;
    b.move(x + (b.random() - 0.5) * r * 0.2, 0, z - k * r * 0.09, () => b.roll((b.random() - 0.5) * 0.12, () => b.size(f, 1, f, () => {
      b.use(colors[k], { vary: 0.07, snow: 1 });
      loft(b, plan, [[0, y0], [-r * 0.05, y1 - 0.03], [-r * 0.17, y1]], false);
      b.use(k === 1 ? mix(colors[2], '#fff6e4', 0.2) : SNOW, { vary: 0.02, snow: 1 });
      loft(b, plan, [[-r * 0.17, y1], [-r * 0.5, y1 + (k === 2 ? r * 0.2 : 0.006)]]);
    })));
    y0 = y1 - 0.05;
  }
}

// Le volcan : terre rouge, cendre, colonnes de basalte, une faille où la lave passe.
const BASALT = ['#746a70', '#655c63', '#82777c', '#6d6369'] as const;
const SCORIA = ['#a4553d', '#8c4836', '#b8694f'] as const;
const EDGE = '#c0b3ae';
const LAVA = '#ff5f16';
const MOLTEN = '#ffbf4a';
const BRASS = '#e0a24c';
function cinders(b: Builder, soil = '#a85c42', ash = '#5d5051', stones = 12): void {
  rings(b, [[0, 0.034, soil], [0.35, 0.033, mix(soil, '#d08a68', 0.3)], [0.62, 0.031, mix(soil, '#d08a68', 0.12)], [0.8, 0.027, soil], [0.93, 0.02, mix(ash, soil, 0.35)], [1, -0.03, ash], [0.985, -0.32, '#463a3c']]);
  for (let k = 0; k < stones; k++) { const [x, , z] = spot((k + b.random() * 0.8) / stones, 0.94); rock(b, x, 0.012, z, 0.02 + b.random() * 0.022, k % 3 ? pick(b, SCORIA) : pick(b, BASALT)); }
}
/** Une colonne de basalte : cinq, sept ou huit pans inégaux, la tête plus claire. */
function column(b: Builder, x: number, z: number, h: number, r: number, from = -0.3): void {
  const [sides, spin, tone] = [[5, 7, 8][Math.floor(b.random() * 3)], b.random() * TAU, pick(b, BASALT)];
  const plan = Array.from({ length: sides }, (_, k): Flat => { const a = ((k + (b.random() - 0.5) * 0.5) / sides) * TAU + spin; const q = r * (0.86 + b.random() * 0.24); return [Math.sin(a) * q, Math.cos(a) * q]; });
  b.move(x, 0, z, () => {
    b.use(tone, { vary: 0.1 });
    loft(b, plan, [[r * 0.05, from], [-r * 0.03, h - r * 0.22]], false);
    b.use(mix(tone, EDGE, 0.5), { vary: 0.05 });
    loft(b, plan, [[-r * 0.03, h - r * 0.22], [-r * 0.2, h]]);
  });
}
/** Une faille au ras du sol : la croûte, la lave, l'or au milieu. */
function crack(b: Builder, path: readonly Flat[], w: number, y = 0.046, hues: readonly [string, string] = [LAVA, MOLTEN]): void {
  const dir = path.map((_, k): Flat => { const [p, q] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const lay = (half: number, up: number): void => { for (let k = 1; k < path.length; k++) { const at = (i: number, s: number): Vec3 => [path[i][0] + dir[i][0] * s * half, up, path[i][1] + dir[i][1] * s * half]; b.face([at(k - 1, 1), at(k - 1, -1), at(k, -1), at(k, 1)]); } };
  b.use('#33272b', { vary: 0.05, snow: 0 });
  lay(w / 2 + 0.022, y - 0.005);
  lit(b, hues[0]);
  lay(w / 2, y);
  lit(b, hues[1]);
  lay(w * 0.2, y + 0.003);
  path.forEach((p, k) => both((s) => rock(b, p[0] + dir[k][0] * s * (w / 2 + 0.024), y - 0.012, p[1] + dir[k][1] * s * (w / 2 + 0.024), 0.022 + b.random() * 0.016, k % 3 === 1 ? pick(b, SCORIA) : pick(b, BASALT))));
}
/** Un éclat d'obsidienne planté de biais. */
const shard = (b: Builder, foot: Vec3, tip: Vec3, r: number): void => upright(b, foot, tip, () => {
  const l = size(sub(tip, foot));
  for (const [k, [r0, y0, r1, y1]] of ([[0.78, 0, 1, 0.34], [1, 0.34, 0.5, 0.76], [0.5, 0.76, 0, 1]] as const).entries()) b.use(k === 1 ? '#5d5278' : '#372e43', { glow: k === 1 ? 1 : 0, vary: 0.2, snow: 0.2 }).lathe([[r * r0, y0 * l], [r * r1, y1 * l]], 5, { smooth: false });
});

// La côte : le sable et ses rides, l'oyat, ce que la mer laisse.
const SAND = '#ecd7a6';
const NAVY = '#34566b';
const HEMP = '#b48d55';
const PEBBLES = ['#a3a5a2', '#c9c5bd', '#8f918f', '#e6e0d5', '#b9a59a'] as const;
const SHELLS = ['#f0c9b4', '#fbeadb', '#e79f86'] as const;
/** Le bois salé, du gris argent au blanc d'os. */
const salted = (f: number): string => mix('#a69b89', '#efe8da', f);
function beach(b: Builder, slab?: string): void {
  const pale = (f: number): string => mix(SAND, '#fff6da', f);
  const edge: readonly Band[] = [[0.93, 0.016, mix(SAND, '#a98a5a', 0.2)], [1, -0.03, mix(SAND, '#8f7348', 0.45)], [0.985, -0.3, '#a98d5e']];
  rings(b, slab ? [[0, 0.036, slab], [0.4, 0.036, slab], [0.8, 0.034, mix(slab, '#ffffff', 0.15)], [0.812, 0.018, mix(slab, '#8a7a60', 0.35)], [0.88, 0.02, SAND], ...edge] : [[0, 0.034, SAND], [0.3, 0.033, pale(0.35)], [0.55, 0.029, pale(0.2)], [0.8, 0.024, SAND], ...edge]);
  for (let k = 0; k < 7; k++) sprig(b, spot((k + 0.2 + b.random() * 0.6) / 7, 0.91, 0.01), 0.15, 0.024, ['#a3ab62', '#cdc682', '#a3ab62', '#cdc682', '#a3ab62']);
  for (let k = 0; k < 13; k++) {
    const p = spot((k + 0.3 + b.random() * 0.5) / 13, 0.88 + b.random() * 0.06, 0.022);
    if (k % 3 === 0) scallop(b, p, 0.036 + b.random() * 0.012, b.random() * TAU, SHELLS[(k / 3) % 3]);
    else b.use(pick(b, PEBBLES), { vary: 0.05, snow: 0.7 }).move(...p, () => b.ball(0.022 + b.random() * 0.012, 0.016, 0.02, { detail: 0, under: 0.75 }));
  }
}
/** Une coquille Saint-Jacques, bombée vers le haut. */
function scallop(b: Builder, p: Vec3, s: number, yaw: number, color: string): void {
  b.move(...p, () => b.turn(yaw, () => {
    const at = (k: number, f: number, h: number): Vec3 => { const a = lerp(-1.25, 1.25, k / 4); return [Math.sin(a) * s * f, h * s, (Math.cos(a) * 1.15 * f - 0.55) * s]; };
    for (let k = 0; k < 4; k++) {
      b.use(k % 2 ? color : mix(color, '#ffffff', 0.35), { vary: 0.03, snow: 0.5 });
      b.face([at(k, 0.1, 0.12), at(k, 0.62, 0.4), at(k + 1, 0.62, 0.4), at(k + 1, 0.1, 0.12)]).face([at(k, 0.62, 0.4), at(k, 1, 0), at(k + 1, 1, 0), at(k + 1, 0.62, 0.4)], 0.95);
    }
  }));
}
/** Une glène de cordage posée à plat. */
const coil = (b: Builder, [x, y, z]: Vec3, r: number, turns = 3): void => { for (let k = 0; k < turns; k++) b.use(k % 2 ? HEMP : '#c9a56c', { vary: 0.05, snow: 0.5 }).move(x + Math.sin(k * 2) * 0.004, y + k * 0.016, z, () => b.lathe([[r * 0.66, 0.002], [r, 0.004], [r * 0.98, 0.016], [r * 0.64, 0.012]], 10)); };
/** Une mouette posée, face à +z. */
function gull(b: Builder, p: Vec3, yaw: number, s = 1): void {
  b.move(...p, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#e8a23a', { snow: 0 });
    both((q) => b.tube([[q * 0.014, 0, 0.004], [q * 0.014, 0.034, 0]], 0.005, 3));
    b.use('#ffffff', { vary: 0.01, snow: 0 }).move(0, 0.058, -0.004, () => b.pitch(-0.18, () => b.ball(0.034, 0.031, 0.062, { detail: 1 })));
    b.move(0, 0.1, 0.046, () => b.ball(0.025, 0.025, 0.027, { detail: 0 }));
    b.use('#f2ac32', { snow: 0 }).move(0, 0.097, 0.068, () => b.pitch(Math.PI / 2, () => b.lathe([[0.009, 0], [0, 0.032]], 4)));
    both((q) => b.use('#a9b6c2', { vary: 0.02, snow: 0 }).move(q * 0.03, 0.064, -0.018, () => b.pitch(-0.12, () => b.ball(0.011, 0.024, 0.075, { detail: 0 }))));
  })));
}
/** Des planches posées à clins sur un pan droit, rang sur rang. */
function strakes(b: Builder, roof: Spot, rows: number, paint: (row: number) => void, lap = 0.016, under = '#6b5f50'): void {
  strip(b.use(under, { vary: 0, snow: 0 }), roof, 5, 2);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) b.face([[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([p, q]) => over(roof, p / 5, q / 2, -0.012)), 0.85);
  for (let k = 0; k < rows; k++) {
    const [v, top] = [k / rows, Math.min(1, (k + 1.12) / rows)];
    const cuts = [0, ...[0.28, 0.62].map((c) => c + (((k * 0.37) % 1) - 0.5) * 0.24), 1];
    for (let i = 1; i < cuts.length; i++) {
      const [p, q] = [cuts[i - 1] + 0.003, cuts[i] - 0.003];
      const m = (p + q) / 2;
      const low = [p, m, q].map((u) => over(roof, u, v, lap));
      paint(k);
      b.face([low[0], low[1], over(roof, m, top, lap * 0.1), over(roof, p, top, lap * 0.1)]).face([low[1], low[2], over(roof, q, top, lap * 0.1), over(roof, m, top, lap * 0.1)]);
      b.face([over(roof, p, v, -0.003), over(roof, q, v, -0.003), low[2], low[1], low[0]], 0.72);
    }
  }
}

// ================================================= 2 : le chantier des béliers

/** La tête du bélier, comme sur l'engin fini : le museau vers +z, le cou à l'origine. */
function ramHead(b: Builder, s: number, fine = true): void {
  b.size(s, s, s, () => {
    metal(b, BRONZE);
    b.pitch(Math.PI / 2, () => b.lathe([[0.05, -0.1], [0.06, -0.09], [0.06, -0.066], [0.052, -0.055], [0.06, 0.01]], fine ? 10 : 6));
    b.move(0, 0.012, 0.045, () => b.ball(0.072, 0.077, 0.075, { detail: fine ? 2 : 1 }));
    b.tube([[0, 0.01, 0.07], [0, -0.012, 0.11], [0, -0.036, 0.138]], [0.066, 0.056, 0.049], fine ? 10 : 7);
    b.move(0, -0.039, 0.139, () => b.ball(0.0495, 0.045, 0.032, { detail: fine ? 1 : 0 }));
    metal(b, '#dfa056');
    b.tube([[0, 0.07, 0.075], [0, 0.05, 0.11], [0, 0.012, 0.142], [0, -0.018, 0.158]], [0.022, 0.026, 0.026, 0.018], fine ? 6 : 4);
    both((q) => {
      b.use(CREAM, { snow: 0 }).move(q * 0.052, 0.03, 0.092, () => b.ball(0.018, 0.021, 0.017, { detail: 0 }));
      b.use('#2a1a14', { snow: 0 }).move(q * 0.058, 0.029, 0.102, () => b.ball(0.011, 0.014, 0.01, { detail: 0 }));
      if (fine) b.use('#6b3a1a', { snow: 0 }).move(q * 0.019, -0.034, 0.166, () => b.ball(0.0095, 0.007, 0.006, { detail: 0 }));
      // La corne part du front, tourne derrière l'œil et revient devant.
      const n = fine ? 13 : 8;
      const turnOf = (f: number): Vec3 => { const [a, r] = [1.25 + f * (fine ? 7.6 : 6.4), lerp(0.095, 0.036, f)]; return [q * lerp(0.034, 0.14, f ** 0.75), Math.sin(a) * r - 0.006, 0.012 + Math.cos(a) * r]; };
      metal(b, '#f0bd68');
      limb(b, seq(n).map(turnOf), seq(n).map((f) => lerp(0.037, 0.006, f ** 1.3)), fine ? 6 : 4, [1, 0, 0]);
    });
  });
}
/** Une roue pleine de trois planches, cerclée, face à +z. */
function solidWheel(b: Builder, r: number, wood: readonly string[], t = 0.035): void {
  const edge = r * 0.9;
  const rib = (x0: number, x1: number): Flat[] => { const ys = [x0, (x0 + x1) / 2, x1].map((x): Flat => [x, Math.sqrt(Math.max(0, edge * edge - x * x))]); return [...ys.map(([x, y]): Flat => [x, -y]), ...ys.reverse()]; };
  const cuts = [-1, -0.36, 0.36, 1].map((x) => x * edge * 0.995);
  for (let k = 1; k < 4; k++) {
    const line = rib(cuts[k - 1] + 0.003, cuts[k] - 0.003);
    b.use(wood[k % wood.length], { vary: 0.05, snow: 0.3 }).face(line.map(([x, y]): Vec3 => [x, y, t / 2]));
    b.face(line.map(([x, y]): Vec3 => [x, y, -t / 2]).reverse());
  }
  b.use(WOOD_DARK, { snow: 0.3 });
  for (const y of [-0.42, 0.42]) b.move(0, y * r, 0, () => b.box(r * 1.35, r * 0.17, t * 1.5, { bevel: 0, middle: true }));
  b.pitch(Math.PI / 2, () => {
    metal(b, BRONZE);
    b.lathe([[r * 0.88, -t * 0.62], [r, -t * 0.62], [r, t * 0.62], [r * 0.88, t * 0.62]], 14);
    b.lathe([[r * 0.24, -t * 1.1], [r * 0.24, t * 1.1], [0, t * 1.3]], 8);
  });
}

type Rod = (b: Builder, from: Vec3, to: Vec3) => void;
const rod = (r: number, color: string, tip: 'cut' | 'none' = 'cut'): Rod => (b, from, to) => pole(b, from, to, r, color, { around: 6, tip });

/** La halle : le bas du toit devant, le haut derrière. */
const roof2 = pan([-0.7, 0.62, -0.06], [0.7, 0.62, -0.06], [0.58, 1.2, -0.68], [-0.58, 1.2, -0.68], 0.015);
const [TRUNK_Y, GANTRY_Z] = [0.5, 0.24];

/** Le portique : deux chevalets croisés haut, une poutre de faîte. */
function gantry(b: Builder, leg: Rod, beam: string, horn: Draw = (c) => prow(c, 0.9)): void {
  const top = 1.24;
  for (const x of [-0.5, 0.4]) {
    both((s) => leg(b, [x, -0.2, GANTRY_Z + s * 0.31], [x, top + 0.13, GANTRY_Z - s * 0.045]));
    leg(b, [x, 0.24, GANTRY_Z - 0.25], [x, 0.24, GANTRY_Z + 0.25]);
    b.use(ROPE, { vary: 0.04, snow: 0.2 }).move(x, top - 0.02, GANTRY_Z, () => b.ball(0.06, 0.05, 0.07, { detail: 0 }));
  }
  b.use(beam, { vary: 0.03, snow: 0.7 }).move(-0.055, top + 0.03, GANTRY_Z, () => b.roll(-Math.PI / 2, () => b.lathe([[0, -0.64], [0.045, -0.64], [0.05, 0], [0.045, 0.62], [0, 0.62]], 8, { smooth: false })));
  both((s) => b.move(-0.055 + s * 0.6, top + 0.06, GANTRY_Z, () => b.turn(s > 0 ? 0 : Math.PI, () => horn(b))));
}
/** Le bélier : un arbre entier, cerclé de bronze, la tête au bout, pendu à ses élingues. */
function ramTrunk(b: Builder, bark: string, wood: string): void {
  const r = 0.125;
  b.move(-0.05, TRUNK_Y, GANTRY_Z, () => {
    b.roll(-Math.PI / 2, () => {
      b.use(bark, { vary: 0.05, snow: 0.5 }).lathe([[r * 1.08, -0.71], [r * 1.02, -0.5], [r * 1.06, -0.28], [r * 0.98, 0], [r * 1.02, 0.24], [r * 0.96, 0.52]], 10, { smooth: false, rough: 0.05 });
      b.use(wood, { vary: 0.02, snow: 0.3 }).lathe([[0, -0.725], [r * 0.98, -0.72], [r * 1.08, -0.71]], 12);
      b.use(mix(wood, '#9a6a3a', 0.45), { vary: 0.02, snow: 0.2 });
      for (const f of [0.3, 0.62]) b.lathe([[r * f, -0.7285], [r * (f + 0.1), -0.7275]], 12);
      const band = (y: number, w: number, k: number): void => void b.lathe([[r * 1.04, y], [r * k, y + 0.006], [r * k, y + w - 0.006], [r * 1.04, y + w]], 10);
      metal(b, BRONZE);
      band(-0.62, 0.05, 1.16);
      band(0.44, 0.1, 1.16);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 });
      for (const y of [-0.42, 0.1]) band(y, 0.12, 1.12);
      b.use(CREAM, { vary: 0, snow: 0.4 });
      for (const y of [-0.445, -0.3, 0.075, 0.22]) band(y, 0.026, 1.11);
    });
    // Le moignon d'une branche : c'était un arbre.
    b.use(bark, { vary: 0.05, snow: 0.4 }).tube([[-0.16, 0.08, 0.05], [-0.19, 0.17, 0.1]], [0.04, 0.032], 6);
    b.use(wood, { vary: 0.03, snow: 0.3 }).move(-0.19, 0.17, 0.1, () => b.ball(0.031, 0.02, 0.031, { detail: 0 }));
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).roll(-Math.PI / 2, () => b.lathe([[r * 0.96, 0.52], [r * 1.12, 0.53], [r * 1.12, 0.575], [r * 0.9, 0.585]], 10));
    b.move(0.66, 0, 0, () => b.turn(Math.PI / 2, () => ramHead(b, 1.85)));
    b.use(ROPE, { vary: 0.05, snow: 0.2 });
    const g = r * 1.13;
    for (const x of [-0.24, 0.29]) for (const q of [-0.02, 0.02]) limb(b, [[x + q * 0.4, 0.78, -0.02], [x + q, 0.1, -g], [x + q, -0.05, -g], [x + q, -g, -0.04], [x + q, -g, 0.04], [x + q, -0.05, g], [x + q, 0.1, g], [x + q * 0.4, 0.78, 0.02]], 0.013, 3, [1, 0, 0]);
  });
}
/** Le râtelier : trois têtes finies au-dessus d'un bandeau de toile. */
function rack2(b: Builder, post: Rod): void {
  b.move(0.5, 0, 0.57, () => b.turn(0.42, () => {
    both((s) => { post(b, [s * 0.29, -0.2, -0.03], [s * 0.29, 0.4, -0.03]); post(b, [s * 0.29, -0.1, -0.17], [s * 0.29, 0.28, -0.05]); });
    for (const y of [0.16, 0.34]) post(b, [-0.34, y, 0], [0.34, y, 0]);
    for (const x of [-0.195, 0, 0.195]) b.move(x, 0.27, 0.05, () => ramHead(b, 0.62, false));
    cloth(b, (u, v) => [(u - 0.5) * 0.58, 0.045 + v * 0.1, 0.026], 6, 1, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
  }));
}
/** La fosse de coulée : le creuset penché à son trépied, le métal qui file dans le moule enterré. */
function pit2(b: Builder, post: Rod, stones: readonly string[] = ['#a39a8c', '#b9b0a2', '#958c7e']): void {
  b.move(-0.42, 0, 0.62, () => {
    for (let k = 0; k < 9; k++) b.turn((k / 9) * TAU, () => rock(b, 0, 0.03, 0.18, 0.054, stones[k % stones.length]));
    b.use('#6b4a34', { vary: 0.03, snow: 0.2 }).lathe([[0.17, 0.045], [0.14, 0.03], [0, 0.034]], 14);
    b.move(0.03, 0.03, 0.02, () => {
      b.use('#c08a5e', { vary: 0.03, snow: 0.3 }).lathe([[0.115, 0], [0.105, 0.075], [0.075, 0.08], [0.06, 0.055]], 9, { smooth: false, rough: 0.04 });
      lit(b, LAVA);
      b.lathe([[0.078, 0.058], [0, 0.06]], 9);
      lit(b, MOLTEN);
      b.lathe([[0.045, 0.061], [0, 0.063]], 8);
    });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; post(b, [Math.sin(a) * 0.23, -0.05, Math.cos(a) * 0.23], [Math.sin(a) * -0.025, 0.56, Math.cos(a) * -0.025]); }
    b.use(ROPE, { snow: 0.2 }).tube([[0, 0.5, 0], [-0.05, 0.36, 0]], 0.008, 4);
    b.move(-0.05, 0.3, 0, () => b.roll(-0.75, () => {
      b.use('#5b4a42', { vary: 0.03, snow: 0.2 }).lathe([[0, -0.07], [0.045, -0.06], [0.068, 0], [0.062, 0.07], [0.052, 0.07]], 10);
      lit(b, MOLTEN);
      b.lathe([[0.054, 0.058], [0, 0.06]], 10);
    }));
    limb(b, [[0.02, 0.325, 0], [0.045, 0.29, 0.005], [0.05, 0.2, 0.01], [0.045, 0.09, 0.015]], [0.014, 0.012, 0.009, 0.013], 5, [0, 0, 1]);
  });
}
/** Des roues pleines : contre les poteaux, et une à terre. */
function wheels2(b: Builder, wood: readonly string[]): void {
  b.move(-0.6, 0.19, -0.02, () => b.turn(-0.25, () => b.pitch(-0.22, () => solidWheel(b, 0.17, wood))));
  b.move(0.63, 0.19, 0, () => b.turn(0.35, () => b.pitch(-0.24, () => solidWheel(b, 0.17, wood))));
  b.move(0.06, 0.055, 0.7, () => b.pitch(-Math.PI / 2, () => solidWheel(b, 0.13, wood)));
}

interface Rams { leg: Rod; beam: string; horn?: Draw; bark: string; cut: string; post: Rod; stones?: readonly string[] }
const ramYard = (o: Rams): Draw => (b) => {
  gantry(b, o.leg, o.beam, o.horn);
  ramTrunk(b, o.bark, o.cut);
  pennon(b, [-0.055, 1.27, GANTRY_Z], 0.44, 0.015, 0.4);
  rack2(b, o.post);
  pit2(b, o.post, o.stones);
};
/** La halle ouverte : quatre poteaux devant, un mur plein derrière. */
const openHall = (post: Draw, back: Draw, wood: string, dark = WOOD_DARK): Draw => (b) => {
  for (const x of [-0.6, -0.2, 0.2, 0.6]) b.move(x, 0.03, -0.12, () => post(b));
  b.move(0, 0.03, -0.62, () => back(b));
  for (const x of [-0.52, 0, 0.52]) pole(b, [x, 0.03, -0.62], [x, 1.12, -0.62], 0.03, dark, { tip: 'none', around: 6, bend: 0.1 });
  b.use(wood, { vary: 0.04, snow: 0.3 });
  bar(b, [-0.66, 0.64, -0.12], [0.66, 0.64, -0.12], 0.05, 0.05);
  for (const x of [-0.56, 0, 0.56]) bar(b, [x, 0.62, -0.1], [x * 0.94, 1.13, -0.64], 0.035, 0.04);
};
/** Son toit : la peau, le faîte, les rives, une figure à chaque bout. */
const leanTo = (skin: Draw, ridge: (b: Builder, k: number) => void, rim: string, horn: Draw): Draw => (b) => {
  skin(b);
  coping(b, (f) => { const p = roof2(f, 1); return [p[0], p[1] + 0.02, p[2]]; }, 11, 0.045, (k) => ridge(b, k));
  for (const u of [0, 1]) b.use(rim, { vary: 0.03, snow: 0.5 }).tube([-0.04, 0.5, 1.03].map((v) => over(roof2, u, v, 0.02)), 0.026, 5);
  both((s) => b.move(s * 0.59, 1.24, -0.68, () => b.turn(s > 0 ? 0 : Math.PI, () => horn(b))));
};
/** Une bague autour d'un poteau debout. */
const collet = (b: Builder, y: number, r: number, h = 0.05): void => void b.lathe([[r * 0.9, y], [r * 1.2, y + 0.006], [r * 1.2, y + h - 0.006], [r * 0.9, y + h]], 6);
const teamCollet = (b: Builder, y: number, r: number, h = 0.07): void => { b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }); collet(b, y, r, h); };

const rams: Craft = {
  seed: 9012,
  base(b) {
    ground(b, YARD, 8);
    b.use('#8d8477', { vary: 0.02, snow: 0.6 }).move(0, 0, -0.38, () => loft(b, oblong(1.28, 0.62, 0.05), [[0, -0.3], [0, 0.03], [-0.015, 0.045]]));
  },
  walls: openHall((b) => painted(b, 0.62, 0.032), (b) => {
    b.use(LIME, { vary: 0.015, snow: 0.2 }).box(1.08, 0.74, 0.07, { bevel: 0.01 });
    b.turn(Math.PI, () => b.move(0, 0, 0.036, () => { motif(b, (u) => [(u - 0.5) * 1.02, 0.004], 0.1, 0.1, 11, 0, 1); b.move(0, 0.5, 0, () => bronzeShield(b, 0.13)); }));
  }, WOOD),
  roof: leanTo((b) => tiles(b, roof2, { rows: 6, wide: 0.115, thick: 0.03, paint: glazed(b, ['#a5593a', '#b8694a', '#c27a55'], 3) }), (b, k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }), PATINA, (b) => prow(b, 0.85)),
  trade: ramYard({ leg: rod(0.036, WOOD), beam: PATINA, bark: '#8a6038', cut: CUT, post: rod(0.014, WOOD_DARK) }),
  decor(b) {
    wheels2(b, ['#c08a52', '#b27c46', '#cc9860']);
    jar(b, 0.79, 0.2, 0.95);
    jar(b, 0.74, 0.3, 0.7, '#d9b27a');
  },
};

/** La forêt : poteaux équarris, bardeaux d'écorce moussus, le portique de troncs bruts, deux sapins que l'on garde. */
const forestRams: Craft = {
  ...rams,
  base: (b) => glade(b, '#8d6b44', { ferns: [0.3, 0.42, 0.72], caps: [0.2, 0.86], moss: 8 }),
  walls: openHall((b) => {
    b.use(MOSS[0], { vary: 0.05, snow: 0.6 }).lathe([[0.075, -0.05], [0.066, 0.02], [0.03, 0.05]], 7, { smooth: false });
    b.use('#a06f43', { vary: 0.05, snow: 0.2 }).lathe([[0.046, 0.02], [0.04, 0.6]], 6, { smooth: false });
    teamCollet(b, 0.38, 0.042);
  }, (b) => {
    for (let k = 0; k < 11; k++) {
      const [x, h] = [(k - 5) * 0.1, 0.7 + b.random() * 0.07];
      b.use(['#a06f43', '#8c5f38', '#b27f50'][k % 3], { vary: 0.04, snow: 0.3 }).move(x, 0, 0, () => b.lathe([[0.054, -0.1], [0.05, h]], 7, { smooth: false }));
    }
    for (const y of [0.16, 0.5]) for (const z of [-0.055, 0.055]) { b.use('#5f4028', { vary: 0.03, snow: 0.3 }); bar(b, [-0.55, y, z], [0.55, y, z], 0.04, 0.022, [0, 1, 0]); }
    b.move(0, 0.34, -0.07, () => b.turn(Math.PI, () => bronzeShield(b, 0.13)));
  }, '#8c5f38', '#5f4028'),
  roof: leanTo((b) => {
    tiles(b, roof2, { rows: 6, wide: 0.15, thick: 0.034, paint: (row) => (row === 3 ? team(b, 0) : row === 2 ? cream(b, 0) : b.use(b.random() < 0.3 ? pick(b, MOSS) : pick(b, ['#6b4a32', '#7b573b', '#5d402b']), { vary: 0.07, snow: 1 })) });
    for (const [u, v] of [[0.12, 0.93], [0.45, 0.9], [0.86, 0.95], [0.7, 0.1]]) { b.use(pick(b, MOSS), { vary: 0.05, snow: 1 }); patch(b, roof2, u, v, 0.09, 0.034); }
  }, (b, k) => b.use(k % 3 ? '#5d402b' : MOSS[1], { vary: 0.06, snow: 1 }), '#8c5f38', (b) => { fern(b, [0, 0, 0], 0.85); }),
  trade: ramYard({
    leg: (b, from, to) => {
      pole(b, from, to, 0.046, TRUNK[1], { around: 7 });
      if (from[1] < 0) b.use(MOSS[1], { vary: 0.06, snow: 0.8 }).move(from[0], 0.02, lerp(from[2], to[2], 0.14), () => b.lathe([[0.1, -0.02], [0.08, 0.03], [0, 0.06]], 7, { smooth: false, rough: 0.15 }));
    },
    beam: TRUNK[1],
    horn: (b) => { for (const [x, y, z, r] of [[-0.05, 0.0, 0.02, 0.1], [0.03, 0.05, -0.03, 0.08]]) shrub(b, x, y, z, r, 10, '#4f7f35', '#97c052'); },
    bark: '#7a5437', cut: CUT, post: rod(0.016, TRUNK[0]), stones: ['#8f8b7e', '#a7a294', MOSS[1]],
  }),
  decor(b) {
    wheels2(b, ['#b5834f', '#a5743f', '#c08f58']);
    pine(b, 0.3, -0.75, 1.0, 2.15, 0.165, 4);
    pine(b, -0.42, -0.69, 0.95, 1.8, 0.15, 3);
  },
};

/** Le marais : tout tient sur des pieux de chêne bagués de bronze, sous un toit de roseaux. */
const oakPile = (r: number): Rod => (b, from, to) => {
  pole(b, from, to, r, '#6b5742', { around: 6 });
  upright(b, from, to, () => { metal(b, '#d9954a'); for (const f of [0.34, 0.82]) collet(b, size(sub(to, from)) * f, r, 0.05); });
};
const marshRams: Craft = {
  ...rams,
  base(b) {
    basin(b, 2);
    staging(b, 0.8, ['#a5865a', '#8f7248', '#b79869'], '#5d4d3b');
    reeds(b, [0.09, 0.31, 0.45, 0.68, 0.8], [0.02, 0.2, 0.62, 0.88], '#f4d9e4');
  },
  walls: raised(DECK - 0.03, openHall((b) => { b.use('#6b5742', { vary: 0.05, snow: 0.2 }).lathe([[0.042, -0.02], [0.036, 0.62]], 6); metal(b, '#d9954a'); collet(b, 0.5, 0.038, 0.045); teamCollet(b, 0.3, 0.038); }, (b) => {
    // Un clayonnage de roseaux, entre des lisses.
    for (let k = 0; k < 14; k++) b.use(['#c9b878', '#b3a562', '#d8ca8e'][k % 3], { vary: 0.05, snow: 0.3 }).move((k - 6.5) * 0.08, 0.35, 0, () => b.box(0.076, 0.7, 0.03, { bevel: 0, middle: true }));
    for (const y of [0.1, 0.36, 0.62]) for (const z of [-0.032, 0.032]) { b.use('#5d4d3b', { vary: 0.04, snow: 0.3 }); bar(b, [-0.56, y, z], [0.56, y, z], 0.03, 0.022, [0, 1, 0]); }
    b.move(0, 0.36, -0.04, () => b.turn(Math.PI, () => bronzeShield(b, 0.13)));
  }, '#5d4d3b', '#4d3f31')),
  roof: raised(DECK - 0.03, leanTo((b) => { cover(b, roof2, { rows: 5, width: 0.16, thick: 0.05, low: '#a39a52', high: '#e2d78c' }); frieze(b, roof2, 0.44, 0.68, 9, 0.105, 0.09); }, (b, k) => b.use(k % 2 ? '#8a7f42' : '#c9bc70', { vary: 0.06, snow: 1 }), '#6b5742', (b) => { metal(b, '#d9954a'); limb(b, [[-0.02, -0.03, 0], [0.05, 0.03, 0], [0.09, 0.12, 0], [0.06, 0.19, 0], [0.12, 0.2, 0]], [0.026, 0.026, 0.022, 0.026, 0.006], 5, [0, 0, 1]); })),
  trade: raised(DECK - 0.03, ramYard({ leg: oakPile(0.036), beam: '#5d4d3b', horn: (b) => { metal(b, '#d9954a'); limb(b, [[-0.02, -0.03, 0], [0.05, 0.03, 0], [0.09, 0.12, 0], [0.06, 0.19, 0], [0.13, 0.2, 0]], [0.028, 0.028, 0.024, 0.028, 0.006], 6, [0, 0, 1]); }, bark: '#6f5a40', cut: '#cfae7c', post: rod(0.014, '#4d3f31'), stones: ['#b39a78', '#9c8564', '#c4ab86'] })),
  decor: raised(DECK - 0.03, (b) => {
    wheels2(b, ['#a5865a', '#8f7248', '#b79869']);
    jar(b, 0.72, 0.18, 0.9, '#7f9a80');
  }),
};

/** La montagne : murs de gros blocs, lauzes, les pieds du portique pris dans la pierre, un rocher derrière. */
const mountainRams: Craft = {
  ...rams,
  base(b) {
    ledge(b, '#b5ab9a', STONES, [0.36, 0.86]);
    crag(b, -0.71, -0.46, 0.17, 1.15);
    crag(b, 0.72, -0.44, 0.14, 0.6);
  },
  walls: raised(LEDGE - 0.03, openHall((b) => {
    for (const [k, w] of [0.15, 0.13, 0.125, 0.115].entries()) b.use(STONES[k], { vary: 0.05, snow: 0.3 }).move(0, k * 0.15 - 0.01, 0, () => b.turn(k * 0.24, () => b.box(w, 0.145, w, { bevel: 0.012 })));
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).move(0, 0.4, 0, () => b.box(0.13, 0.05, 0.13, { bevel: 0 }));
  }, (b) => {
    b.use(STONES[2], { vary: 0.02, snow: 0.3 }).box(1.08, 0.74, 0.11, { bevel: 0 });
    b.turn(Math.PI, () => b.move(0, 0, 0.055, () => blocks(b, (u, v) => [(u - 0.5) * 1.08, v * 0.74, 0], 3, 0.27, () => b.use(pick(b, STONES), { vary: 0.06, snow: 0.4 }), { depth: 0.018 })));
    b.move(0, 0.42, -0.075, () => b.turn(Math.PI, () => bronzeShield(b, 0.13)));
  }, LARCH[1], LARCH[1])),
  roof: raised(LEDGE - 0.03, leanTo((b) => {
    tiles(b, roof2, { rows: 5, wide: 0.19, thick: 0.045, paint: (row) => (row === 2 ? team(b, 0) : b.use(pick(b, LAUZE), { vary: 0.06, snow: 1 })) });
    for (const u of [0.1, 0.36, 0.6, 0.88]) { b.use(SNOW, { vary: 0.01, snow: 1 }); patch(b, roof2, u, 0.92, 0.12, 0.05); }
  }, (b, k) => b.use(k % 3 === 1 ? SNOW : LAUZE[k % 5], { vary: 0.05, snow: 1 }), LARCH[0], (b) => prow(b, 0.85))),
  trade: raised(LEDGE - 0.03, ramYard({
    leg: (b, from, to) => {
      pole(b, from, to, 0.04, LARCH[0], { around: 6 });
      if (from[1] < 0) b.use(pick(b, STONES), { vary: 0.05, snow: 0.7 }).move(from[0], -0.02, lerp(from[2], to[2], 0.17), () => { b.box(0.19, 0.12, 0.19, { bevel: 0.015 }); b.use(pick(b, STONES), { vary: 0.05, snow: 0.7 }).move(0, 0.12, 0, () => b.turn(0.3, () => b.box(0.14, 0.09, 0.14, { bevel: 0.012 }))); });
    },
    beam: LARCH[2], bark: '#96663c', cut: '#efca92', post: rod(0.014, LARCH[1]), stones: [...STONES],
  })),
  decor: raised(LEDGE - 0.03, (b) => wheels2(b, [...LARCH])),
};

/** Le volcan : colonnes de basalte, tuiles de scorie, obsidienne, et la lave qui coule jusqu'au moule. */
const volcanoRams: Craft = {
  ...rams,
  base(b) {
    cinders(b);
    crack(b, [[-0.42, 0.62], [-0.18, 0.5], [0.02, 0.56], [0.2, 0.43], [0.42, 0.36], [0.62, 0.2], [0.84, 0.16]], 0.06);
  },
  walls: openHall((b) => { column(b, 0, 0, 0.6, 0.066, -0.1); teamCollet(b, 0.36, 0.062); }, (b) => { for (let k = 0; k < 9; k++) column(b, (k - 4) * 0.124, 0, [0.7, 0.78, 0.64, 0.74, 0.82, 0.68, 0.78, 0.66, 0.74][k], 0.082, -0.1); }, '#5a4038', '#46322d'),
  roof: leanTo((b) => tiles(b, roof2, { rows: 6, wide: 0.13, thick: 0.036, paint: (row) => (row === 3 ? team(b, 0) : row === 2 ? cream(b, 0) : b.use(pick(b, row > 3 ? BASALT : SCORIA), { vary: 0.07, snow: 1 })) }), (b, k) => b.use(k % 2 ? '#5d5278' : '#443a50', { vary: 0.06, glow: 1 }), '#5a4038', (b) => { shard(b, [-0.04, -0.04, 0], [0.05, 0.27, 0], 0.05); shard(b, [-0.02, -0.04, 0.02], [0.13, 0.13, 0.04], 0.035); }),
  trade: ramYard({
    leg: (b, from, to) => { pole(b, from, to, 0.04, '#5a4038', { around: 6 }); upright(b, from, to, () => { metal(b, BRASS); collet(b, size(sub(to, from)) * 0.2, 0.042, 0.1); collet(b, size(sub(to, from)) * 0.8, 0.036, 0.05); }); },
    beam: '#46322d',
    horn: (b) => { shard(b, [-0.04, -0.06, 0], [0.13, 0.24, 0], 0.055); shard(b, [0, -0.05, 0.02], [0.22, 0.08, 0.02], 0.038); },
    bark: '#6a4a3c', cut: '#d9a878', post: rod(0.015, '#46322d'), stones: [...BASALT],
  }),
  decor(b) {
    wheels2(b, ['#8f5f46', '#7d503a', '#a06c50']);
    for (const [x, z, h, r] of [[-0.78, -0.42, 0.55, 0.09], [-0.68, -0.54, 0.9, 0.1], [-0.84, -0.24, 0.26, 0.08], [0.74, -0.52, 0.42, 0.09]]) column(b, x, z, h, r);
    shard(b, [0.8, 0.0, -0.3], [0.9, 0.34, -0.32], 0.06);
  },
};

/** La côte : des mâts et des clins salés, une corde à chaque nœud, le sable et ses coquillages. */
const coastRams: Craft = {
  ...rams,
  base: (b) => beach(b),
  walls: openHall((b) => {
    b.use(salted(0.55), { vary: 0.04, snow: 0.2 }).lathe([[0.04, -0.1], [0.036, 0.62]], 7);
    teamCollet(b, 0.4, 0.037);
    b.use(HEMP, { vary: 0.05, snow: 0.2 });
    collet(b, 0.06, 0.042, 0.07);
  }, (b) => {
    b.use(salted(0.35), { vary: 0.02, snow: 0.2 }).box(1.08, 0.72, 0.05, { bevel: 0 });
    b.turn(Math.PI, () => b.move(0, 0, 0.026, () => strakes(b, pan([-0.55, 0.01, 0.01], [0.55, 0.01, 0.01], [0.55, 0.72, 0], [-0.55, 0.72, 0]), 6, (row) => (row === 4 ? team(b, 0) : b.use(salted(0.3 + b.random() * 0.6), { vary: 0.03, snow: 0.3 })))));
    b.move(0, 0.34, -0.05, () => b.turn(Math.PI, () => bronzeShield(b, 0.13)));
  }, salted(0.35), '#8d8475'),
  roof: leanTo((b) => strakes(b, roof2, 8, (row) => (row === 4 || row === 5 ? team(b, 0) : row === 3 || row === 6 ? cream(b, 0) : b.use(salted(0.2 + b.random() * 0.7), { vary: 0.03, snow: 1 })), 0.03), (b, k) => b.use(k % 2 ? HEMP : '#c9a56c', { vary: 0.05, snow: 1 }), salted(0.7), (b) => prow(b, 0.85)),
  trade: ramYard({
    leg: (b, from, to) => { pole(b, from, to, 0.037, salted(0.7), { around: 7 }); upright(b, from, to, () => { b.use(HEMP, { vary: 0.05, snow: 0.2 }); collet(b, size(sub(to, from)) * 0.5, 0.036, 0.07); }); },
    beam: salted(0.9), bark: '#b7a68c', cut: '#f0dcb4', post: rod(0.014, salted(0.4)), stones: [...PEBBLES],
  }),
  decor(b) {
    wheels2(b, [salted(0.4), salted(0.65), salted(0.85)]);
    coil(b, [0.79, 0.02, 0.17], 0.1, 4);
    gull(b, [0.44, 1.41, GANTRY_Z], 0.5, 1.2);
    scallop(b, [-0.8, 0.09, 0.1], 0.13, -0.6, SHELLS[0]);
  },
};
// ================================================= 3 : la cour des trébuchets

/** Les bois et les pierres du chantier ; le mât de la grue change avec le terrain. */
interface Siege { oak: string; pale: string; rungs: readonly string[]; ball: string; mast: Draw }
const [WHEEL, WHEEL_R]: [Vec3, number] = [[0.42, 0.52, -0.28], 0.41];
/** La tête du mât, le bout de la flèche, et le milieu du bras qui y pend. */
const [HEAD, JIB, HUNG]: Vec3[] = [[0.42, 1.3, -0.6], [-0.26, 1.92, 0.2], [-0.26, 0.9, 0.2]];
const dyed = (b: Builder, snow = 0.3): Builder => b.use(WHITE, { tint: 1, vary: 0.01, snow });
/** Une poulie, son réa dans le plan de normale `n`. */
const pulley = (b: Builder, p: Vec3, n: Vec3, r = 0.05): void => upright(b, [p[0] - n[0], p[1] - n[1], p[2] - n[2]], p, () => b.move(0, 1, 0, () => { iron(b); b.lathe([[0, -0.03], [r, -0.026], [r * 0.8, 0], [r, 0.026], [0, 0.03]], 9); }));

/** La grande roue d'écureuil : on y marche, et la grue lève. */
function treadwheel(b: Builder, o: Siege): void {
  const [r, w] = [WHEEL_R, 0.17];
  b.move(...WHEEL, () => b.pitch(Math.PI / 2, () => {
    for (const q of [-1, 1]) {
      const y = (q * w) / 2;
      b.use(o.oak, { vary: 0.03, snow: 0.4 }).lathe([[r - 0.045, y - 0.012], [r, y - 0.012], [r, y + 0.012], [r - 0.045, y + 0.012], [r - 0.045, y - 0.012]], 22, { smooth: false });
      for (let k = 0; k < 8; k++) b.turn(((k + 0.5) / 8) * TAU, () => { if (k % 2) cream(b, 0); else team(b, 0); b.move(0, y, r * 0.5, () => b.box(0.04, 0.02, r * 0.86, { bevel: 0, middle: true })); });
      iron(b);
      b.move(0, y, 0, () => b.lathe([[0, -0.026], [0.07, -0.022], [0.07, 0.022], [0, 0.026]], 9));
    }
    for (let k = 0; k < 22; k++) b.turn((k / 22) * TAU, () => b.use(o.rungs[k % o.rungs.length], { vary: 0.05, snow: 0.5 }).move(0, 0, r - 0.022, () => b.box(0.078, w, 0.014, { bevel: 0, middle: true })));
    // L'essieu, et derrière la roue le tambour où la corde s'enroule.
    iron(b);
    b.lathe([[0, -0.3], [0.024, -0.3], [0.024, 0.15], [0, 0.15]], 7);
    b.use(ROPE, { vary: 0.05, snow: 0.2 }).lathe([[0.03, -0.26], [0.06, -0.24], [0.056, -0.21], [0.062, -0.18], [0.056, -0.15], [0.03, -0.13]], 9);
  }));
  for (const z of [WHEEL[2] + 0.125, WHEEL[2] - 0.31]) both((s) => { b.use(o.oak, { vary: 0.05, snow: 0.4 }); bar(b, [WHEEL[0] + s * 0.2, -0.1, z], [WHEEL[0] + s * 0.015, WHEEL[1] + 0.04, z], 0.05, 0.045, [0, 0, 1]); });
}
/** La flèche de la grue, son hauban de bois, sa corde du tambour jusqu'au bras. */
function jib(b: Builder, o: Siege): void {
  const at = (f: number, up = 0): Vec3 => { const p = along(HEAD, JIB, f); return [p[0], p[1] + up, p[2]]; };
  const flank = unit(cross(sub(JIB, HEAD), [0, 1, 0]));
  b.use(o.oak, { vary: 0.04, snow: 0.6 });
  bar(b, at(-0.2), at(1.03), 0.075, 0.075, flank, 0.01);
  bar(b, [HEAD[0], 0.88, HEAD[2]], at(0.42, -0.02), 0.05, 0.05, flank);
  for (const f of [0.18, 0.5, 0.82]) { if (f === 0.5) dyed(b); else iron(b); bar(b, at(f), at(f + 0.09), 0.088, 0.088, flank); }
  // Un sac de pierres, pour l'équilibre.
  b.use('#c9ab7a', { vary: 0.04, snow: 0.5 }).move(...at(-0.17, -0.16), () => b.ball(0.085, 0.1, 0.085, { detail: 1, rough: 0.05 }));
  pulley(b, at(1, -0.075), flank);
  pulley(b, at(0.03, 0.09), flank);
  b.use(ROPE, { vary: 0.04, snow: 0.2 });
  const n = unit(cross(sub(HEAD, [WHEEL[0], WHEEL[1], HEAD[2] + 0.1]), sub(JIB, HEAD)));
  limb(b, [[WHEEL[0] - 0.05, WHEEL[1], WHEEL[2] - 0.2], at(0.03, 0.14)], 0.011, 4, n);
  limb(b, [at(0.03, 0.14), at(0.96, 0.07)], 0.011, 4, flank);
  limb(b, [at(1.03, 0.0), at(1.03, -0.09), [HUNG[0] - 0.03, HUNG[1] + 0.12, HUNG[2]]], 0.012, 4, flank);
}
/** Le trébuchet que l'on monte : ses deux chevalets, et le bras qui descend au bout de la corde. */
function halfTrebuchet(b: Builder, o: Siege): void {
  const [cx, cz, top] = [HUNG[0] + 0.05, HUNG[2], 0.66];
  const oak = (): Builder => b.use(o.oak, { vary: 0.06, snow: 0.4 });
  both((s) => {
    const z = cz + s * 0.15;
    oak();
    bar(b, [cx - 0.42, 0.055, z], [cx + 0.42, 0.055, z], 0.06, 0.07, [0, 0, 1], 0.008);
    both((q) => bar(b, [cx + q * 0.3, 0.07, z], [cx + q * 0.02, top, z], 0.05, 0.05, [0, 0, 1]));
    b.use(o.pale, { vary: 0.05, snow: 0.4 });
    bar(b, [cx - 0.17, 0.35, z], [cx + 0.17, 0.35, z], 0.04, 0.036, [0, 0, 1]);
    bar(b, [cx, 0.08, z + s * 0.17], [cx, top - 0.14, z + s * 0.02], 0.036, 0.036, [1, 0, 0]);
    iron(b);
    b.move(cx, top + 0.01, z, () => b.box(0.1, 0.07, 0.07, { bevel: 0.01, middle: true }));
  });
  for (const x of [-0.36, 0.36]) { oak(); bar(b, [cx + x, 0.07, cz - 0.2], [cx + x, 0.07, cz + 0.2], 0.06, 0.06, [1, 0, 0]); }
  // Le bras, d'un seul fût ligaturé, qui se balance au-dessus de ses paliers.
  const tilt = 0.24;
  const on = (d: number): Vec3 => [HUNG[0] + Math.cos(tilt) * d, HUNG[1] + Math.sin(tilt) * d, HUNG[2]];
  b.use(o.pale, { vary: 0.03, snow: 0.4 });
  limb(b, [-0.62, -0.3, 0, 0.2, 0.36].map(on), [0.03, 0.045, 0.06, 0.066, 0.056], 8, [0, 0, 1]);
  const wrap = (d: number, r: number, w: number): void => upright(b, on(d), on(d + 0.1), () => b.lathe([[r * 0.85, -w], [r * 1.18, -w * 0.8], [r * 1.18, w * 0.8], [r * 0.85, w]], 9));
  iron(b);
  for (const [d, r] of [[0.33, 0.06], [0.16, 0.066], [-0.6, 0.033]]) wrap(d, r, 0.022);
  b.use(ROPE, { snow: 0.2 });
  for (const [d, r] of [[-0.02, 0.064], [-0.42, 0.041]]) wrap(d, r, 0.03);
  dyed(b);
  for (const [d, r] of [[0.245, 0.064], [-0.2, 0.052]]) wrap(d, r, 0.05);
  iron(b);
  limb(b, [on(-0.62), on(-0.68), [on(-0.7)[0], on(-0.7)[1] + 0.05, HUNG[2]]], [0.022, 0.014, 0.006], 5, [0, 0, 1]);
  b.tube([[on(0.06)[0], on(0.06)[1], HUNG[2] - 0.12], [on(0.06)[0], on(0.06)[1], HUNG[2] + 0.12]], 0.02, 6);
  b.use(ROPE, { vary: 0.04, snow: 0.2 });
  for (const d of [-0.11, 0.09]) limb(b, [[HUNG[0] - 0.03, HUNG[1] + 0.13, HUNG[2]], on(d)], 0.011, 4, [0, 0, 1]);
}
/** La huche du contrepoids, posée à terre, qui attend son bras. */
function bin3(b: Builder, x: number, z: number, yaw: number, stone: string): void {
  b.move(x, 0.05, z, () => b.turn(yaw, () => b.size(1.25, 1.25, 1.25, () => {
    b.use('#6d4a30', { snow: 0.1 });
    for (const q of [-0.06, 0.06]) b.move(0, -0.035, q, () => b.box(0.24, 0.035, 0.03, { bevel: 0 }));
    dyed(b);
    loft(b, oblong(0.2, 0.17, 0.012), [[-0.02, 0], [0, 0.02], [0.02, 0.185], [0.008, 0.19], [0, 0.165]], false);
    b.use('#6b5a48', { snow: 0.3 }).move(0, 0.165, 0, () => b.box(0.2, 0.004, 0.17, { bevel: 0 }));
    b.move(0, 0.02, 0.088, () => b.pitch(0.12, () => void b.use(CREAM, { vary: 0.01, snow: 0.2 }).slab([[-0.09, 0.055], [0, 0.02], [0.09, 0.055], [0.09, 0.1], [0, 0.065], [-0.09, 0.1]], 0.012)));
    iron(b);
    both((s) => both((q) => bar(b, [s * 0.083, 0, q * 0.068], [s * 0.122, 0.19, q * 0.105], 0.022, 0.022, [1, 0, 0])));
    for (const [k, [px, pz]] of [[-0.055, 0.04], [0.03, 0.045], [-0.03, -0.045], [0.06, -0.03]].entries()) b.use(mix(stone, '#8a8378', k % 2 ? 0.3 : 0), { vary: 0.07, snow: 0.6 }).move(px, 0.185, pz, () => b.ball(0.044, 0.036, 0.044, { detail: 0, flat: true }));
  })));
}
/** Un boulet taillé dans la pierre du lieu. */
type Shot = (b: Builder, r: number, k: number) => void;
const stoneShot = (color: string): Shot => (b, r, k) => void b.use(mix(color, '#8f887c', (k % 3) * 0.18), { vary: 0.04, snow: 0.5 }).ball(r, r, r, { detail: 1, flat: true, rough: 0.03 });
/** Un boulet encore chaud : vingt écailles noires sur un cœur de braise. */
const emberShot: Shot = (b, r, k) => {
  const g = (1 + Math.sqrt(5)) / 2;
  const at = ([[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]] as Vec3[]).map(unit);
  lit(b, k % 3 ? LAVA : MOLTEN);
  b.ball(r * 0.8, r * 0.8, r * 0.8, { detail: 0 });
  b.use('#5a4f54', { vary: 0.08, snow: 0.3 });
  for (const [i, j, l] of [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]) {
    const mid = along(along(at[i], at[j], 0.5), at[l], 1 / 3);
    b.face([i, j, l].map((q) => along(mid, at[q], 0.8).map((c) => c * r * 1.04) as unknown as Vec3));
  }
};
/** Des boulets empilés en pyramide. */
function shots3(b: Builder, x: number, z: number, r: number, shot: Shot, y = 0.03): void {
  let k = 0;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) for (let j = 0; j < 3 - row - i; j++) {
    const [u, v] = [i + j / 2 + row / 2 - 1, (j + row / 3) * 0.866 - 0.577];
    k++;
    b.move(x + u * r * 2, y + r * (0.96 + row * 1.6), z - v * r * 2, () => b.turn(k, () => shot(b, r, k)));
  }
}
/** Un boulet qui sort de son bloc, le maillet et le ciseau à côté. */
function halfCut(b: Builder, x: number, z: number, color: string): void {
  b.move(x, 0.02, z, () => b.turn(0.4, () => {
    b.use(color, { vary: 0.04, snow: 0.6 }).box(0.24, 0.13, 0.24, { bevel: 0.02 });
    b.move(0, 0.13, 0, () => b.ball(0.105, 0.105, 0.105, { detail: 1, flat: true, rough: 0.03 }));
    for (let k = 0; k < 4; k++) rock(b, 0.17 - k * 0.1, 0.01, 0.16 + (k % 2) * 0.03, 0.022, mix(color, '#ffffff', 0.25));
    pole(b, [0.09, 0.14, 0.09], [0.16, 0.27, 0.13], 0.01, WOOD, { around: 5 });
    b.use(WOOD_DARK, { snow: 0.3 }).move(0.09, 0.15, 0.09, () => b.pitch(1.2, () => b.lathe([[0, -0.05], [0.035, -0.05], [0.03, 0.05], [0, 0.05]], 7)));
  }));
}
/** Le chantier entier ; les boulets changent avec le terrain. */
const siegeYard = (o: Siege, shot: Shot = stoneShot(o.ball)): Draw => (b) => {
  o.mast(b);
  jib(b, o);
  treadwheel(b, o);
  halfTrebuchet(b, o);
  bin3(b, 0.29, 0.47, -0.35, o.ball);
  shots3(b, 0.64, 0.33, 0.068, shot);
};
/** L'atelier est planté de biais, au fond à gauche. */
const LODGE = { w: 0.6, d: 0.4, eave: 0.5, peak: 0.94 } as const;
const lodge = (draw: Draw): Draw => (b) => void b.move(-0.37, 0, -0.43, () => b.turn(0.42, () => draw(b)));
const lodgeSlopes = slopes(LODGE.w + 0.14, LODGE.d + 0.2, LODGE.eave - 0.03, LODGE.peak, 0.03, 0.03);
/** Ses murs : un pied, un corps, les deux pignons, la grande porte où brûle la forge. */
const lodgeWalls = (o: { foot: string; body: string; skin: (b: Builder, len: number, side: number) => void; frame: string }): Draw => lodge((b) => {
  const { w, d, eave, peak } = LODGE;
  b.use(o.foot, { vary: 0.03, snow: 0.3 });
  loft(b, oblong(w, d, 0.02), [[0.03, -0.3], [0.03, 0.06], [0.004, 0.1]], false);
  b.use(o.body, { vary: 0.015, snow: 0.2 });
  loft(b, oblong(w, d, 0.015), [[0, 0.08], [0, eave + 0.02]], false);
  both((s) => { const [x, z] = [(s * w) / 2, d / 2]; const tri: Vec3[] = [[x, eave, s * z], [x, eave, -s * z], [x, peak - 0.05, 0]]; b.face(tri); });
  walls(b, w, d, (len, side) => o.skin(b, len, side));
  b.move(-0.1, 0.05, d / 2 + 0.006, () => {
    b.use(o.frame, { vary: 0.04, snow: 0.2 });
    plate(b, arch(0.27, 0.36, 7), 0.02);
    lit(b, '#ff9a3c', 3);
    b.move(0, 0, 0.0215, () => b.face(arch(0.21, 0.325, 7).map(([x, y]): Vec3 => [x, y, 0])));
    b.use(DARK, { snow: 0, vary: 0 }).move(0, 0, 0.023, () => { b.box(0.12, 0.1, 0.004, { bevel: 0 }); b.move(0.03, 0.1, 0, () => b.box(0.06, 0.03, 0.004, { bevel: 0 })); });
  });
});
const lodgeRoof = (skin: (b: Builder, slope: Spot) => void, ridge: (b: Builder, k: number) => void, rim: string, end: Draw): Draw => lodge((b) => {
  for (const s of lodgeSlopes) skin(b, s);
  coping(b, (f) => { const p = lodgeSlopes[0](f, 1); return [p[0], p[1] + 0.014, p[2]]; }, 8, 0.034, (k) => ridge(b, k));
  for (const s of lodgeSlopes) for (const u of [0, 1]) b.use(rim, { vary: 0.03, snow: 0.6 }).tube([0, 0.5, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.004, p[2]] as Vec3; }), 0.022, 4);
  both((s) => b.move(s * (LODGE.w / 2 + 0.07), LODGE.peak + 0.03, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => end(b))));
});
/** Le petit chapeau pointu du mât, à la couleur du joueur, et le fanion. */
const mastHat = (paint: (b: Builder) => (row: number) => void, rim: string): Draw => (b) => b.move(HEAD[0], 0, HEAD[2], () => {
  for (const s of pans(0.34, 0.012, 1.4, 1.74, 0.03)) { tiles(b, s, { rows: 3, wide: 0.09, paint: paint(b) }); b.use(rim, { vary: 0.04, snow: 0.8 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.012)), [0.015, 0.012, 0.008], 4); }
  pennon(b, [0, 1.7, 0], 0.26, 0.012, 0.3);
});
const oakMast = (color: string): Draw => (b) => { b.use(color, { vary: 0.04, snow: 0.3 }); bar(b, [HEAD[0], -0.2, HEAD[2]], [HEAD[0], 1.44, HEAD[2]], 0.095, 0.095, [1, 0, 0], 0.012); both((s) => bar(b, [HEAD[0] + s * 0.26, -0.1, HEAD[2]], [HEAD[0], 0.5, HEAD[2]], 0.05, 0.05, [0, 0, 1])); };
const gilt = (b: Builder): void => { b.use('#d9a441', { glow: 1, snow: 0.3 }).lathe([[0.02, 0], [0.012, 0.04], [0.026, 0.06], [0, 0.13]], 6); };

const trebuchets: Craft = {
  seed: 9013,
  base(b) {
    ground(b, YARD, 6, '#b59a70');
    slabs(b, [[-0.1, 0.72, 0.1], [0.06, 0.76, 0.08], [-0.02, 0.6, 0.09], [0.14, 0.62, 0.07], [-0.24, 0.62, 0.075]], ASHLAR);
  },
  walls: lodgeWalls({ foot: '#a2967f', body: PLASTER, frame: OAK, skin: (b, len, side) => {
    blocks(b, sheer(len, 0, 0.1), 1, 0.13, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.06, snow: 0.3 }), { depth: 0.036 });
    framed(b, len, 0.1, LODGE.eave, side % 2 ? 3 : 5, { brace: side % 2 ? 'cross' : 'ends', skip: side ? [] : [1, 2] });
    if (side % 2) { b.use(OAK, { vary: 0.07, snow: 0.2 }); timber(b, 0, LODGE.eave, 0, LODGE.peak - 0.08, 0.028, 0.016); timber(b, -len * 0.26, LODGE.eave + 0.17, len * 0.26, LODGE.eave + 0.17, 0.026, 0.014); }
  } }),
  roof: together(lodgeRoof((b, s) => tiles(b, s, { rows: 5, wide: 0.1, thick: 0.022, paint: glazed(b, TILE, 3) }), (b) => b.use(TILE[2], { vary: 0.07 }), OAK, gilt), mastHat((b) => ringed(b, TILE, [0, 2], [1]), '#c9b48a')),
  trade: siegeYard({ oak: '#8d5f38', pale: '#cf9a5e', rungs: ['#d8b07a', '#c79a66'], ball: '#c4bbad', mast: oakMast('#7d5330') }),
  decor(b) {
    halfCut(b, -0.66, 0.5, '#c4bbad');
    b.move(-0.76, 0, 0.06, () => barrel(b));
  },
};

/** Une tête de dragon taillée au bout d'un faîte, tournée vers +x. */
const dragon = (color: string): Draw => (b) => {
  b.use(color, { vary: 0.03, snow: 0.5 }).slab([[-0.03, -0.05], [0.04, -0.05], [0.075, 0.06], [0.065, 0.13], [0.12, 0.15], [0.19, 0.125], [0.2, 0.155], [0.13, 0.215], [0.05, 0.225], [0, 0.16], [-0.012, 0.06]], 0.034);
  b.use('#d9a441', { glow: 1, snow: 0.3 }).slab([[-0.012, 0.06], [0, 0.16], [0.05, 0.225], [0.01, 0.25], [-0.02, 0.2], [-0.045, 0.19], [-0.035, 0.13], [-0.06, 0.1], [-0.045, 0.03], [-0.03, -0.05]], 0.02);
  both((q) => b.use('#ffe2a0', { snow: 0 }).move(0.085, 0.183, q * 0.018, () => b.ball(0.013, 0.013, 0.006, { detail: 0 })));
};
/** La forêt : la grue s'appuie sur un chêne vivant, l'atelier est de planches debout goudronnées, sous des bardeaux verts. */
const forestSiege: Craft = {
  ...trebuchets,
  base: (b) => glade(b, '#8d6b44', { ferns: [0.32, 0.47, 0.6, 0.88], caps: [0.1, 0.93], moss: 8 }),
  walls: lodgeWalls({ foot: '#8f8b7e', body: '#4e372a', frame: '#9d6b41', skin: (b, len, side) => {
    const n = side % 2 ? 5 : 8;
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n - 0.5) * len;
      const h = side % 2 ? LODGE.eave + (LODGE.peak - LODGE.eave - 0.08) * (1 - Math.abs(x) / (len / 2)) : LODGE.eave;
      b.use(['#6a4c38', '#5b4131', '#7a5840'][(k * 2 + side) % 3], { vary: 0.05, snow: 0.2 }).move(x, 0.09, 0.006, () => b.box((len / n) * 0.86, h - 0.09, 0.03, { bevel: 0 }));
    }
  } }),
  roof: lodgeRoof((b, s) => tiles(b, s, { rows: 5, wide: 0.105, thick: 0.026, paint: glazed(b, ['#4f7a4a', '#5f8b50', '#42693f', '#6d8a3a'], 3) }), (b, k) => b.use(k % 3 ? '#5b4131' : MOSS[1], { vary: 0.06, snow: 1 }), '#5b4131', dragon('#6a4c38')),
  trade: siegeYard({
    oak: '#8f5f38', pale: '#c99a62', rungs: ['#d8b07a', '#b98b5c'], ball: '#b3b0a2',
    mast(b) {
      const [x, , z] = HEAD;
      b.use(TRUNK[0], { vary: 0.05, snow: 0.3 }).move(x, 0, z, () => b.lathe([[0.2, -0.3], [0.15, 0.04], [0.105, 0.3], [0.095, 0.9], [0.12, 1.3], [0.08, 1.7]], 9, { smooth: false, rough: 0.06 }));
      for (let k = 0; k < 5; k++) { const a = k * 1.26 + 0.4; b.use(TRUNK[k % 2], { vary: 0.05, snow: 0.4 }).tube([[x + Math.sin(a) * 0.08, 0.16, z + Math.cos(a) * 0.08], [x + Math.sin(a) * 0.19, 0.05, z + Math.cos(a) * 0.19], [x + Math.sin(a) * 0.27, -0.04, z + Math.cos(a) * 0.27]], [0.055, 0.045, 0.02], 5); }
      b.use(ROPE, { vary: 0.05, snow: 0.2 }).move(x, HEAD[1] - 0.05, z, () => b.lathe([[0.1, -0.05], [0.14, -0.04], [0.14, 0.05], [0.1, 0.06]], 9));
      crownOf(b, [[x - 0.02, 1.83, z + 0.02, 0.27], [x - 0.24, 1.72, z - 0.04, 0.16], [x + 0.15, 1.66, z + 0.1, 0.16]], 150, 0.12);
      pennon(b, [x, 2.0, z], 0.36, 0.013, 0.3);
    },
  }),
  decor(b) {
    halfCut(b, -0.66, 0.5, '#b3b0a2');
    cap(b, [-0.8, 0.02, 0.2], 2.1);
    cap(b, [-0.75, 0.02, 0.28], 1.4);
  },
};

/** Un héron, le bec vers +x ; d'autres plumes en font un flamant. */
function heron(b: Builder, p: Vec3, s = 1, [body, wing, neck]: readonly string[] = ['#dfe6ea', '#8fa3b3', '#f2f5f4']): void {
  b.move(...p, () => b.size(s, s, s, () => {
    b.use('#d9903f', { snow: 0 });
    both((q) => b.tube([[0, 0, q * 0.014], [0.004, 0.1, q * 0.012]], 0.006, 3));
    b.use(body, { vary: 0.02, snow: 0.3 }).move(0, 0.135, 0, () => b.roll(0.35, () => b.ball(0.075, 0.042, 0.038, { detail: 1 })));
    b.use(wing, { vary: 0.03, snow: 0.3 });
    both((q) => b.move(-0.022, 0.14, q * 0.028, () => b.roll(0.42, () => b.ball(0.075, 0.028, 0.014, { detail: 0 }))));
    b.use(neck, { vary: 0.01, snow: 0.2 });
    limb(b, [[0.05, 0.155, 0], [0.085, 0.19, 0], [0.065, 0.24, 0], [0.09, 0.285, 0]], [0.026, 0.017, 0.014, 0.018], 6, [0, 0, 1]);
    b.move(0.098, 0.292, 0, () => b.ball(0.026, 0.02, 0.02, { detail: 0 }));
    b.use('#e8a23a', { snow: 0 }).move(0.115, 0.29, 0, () => b.roll(-Math.PI / 2 - 0.1, () => b.lathe([[0.01, 0], [0, 0.085]], 4)));
    b.use('#3c4d5c', { snow: 0 }).blade([0.085, 0.308, 0], [-1, -0.1, 0], 0.085, 0.016, [0, 1, 0], 0.95, 0.01);
  }));
}
/** Le marais : tout le chantier sur pilotis, du chaume rond, des roseaux liés au bout de la flèche. */
const marshSiege: Craft = {
  ...trebuchets,
  base(b) {
    basin(b, 3);
    staging(b, 0.81, ['#8d7250', '#7a6144', '#a0845e'], '#5e4c38');
    reeds(b, [0.06, 0.32, 0.55, 0.69, 0.9], [0.0, 0.19, 0.43, 0.8], '#f7e9ee');
  },
  walls: raised(DECK - 0.03, lodgeWalls({ foot: '#6f5a42', body: '#efe3c4', frame: '#5e4c38', skin: (b, len, side) => {
    b.use('#5e4c38', { vary: 0.05, snow: 0.2 });
    for (const x of side % 2 ? [-0.42, 0.42] : [-0.45, 0.16, 0.45]) timber(b, x * len, 0.1, x * len, LODGE.eave, 0.034, 0.022);
    timber(b, -len / 2, 0.13, len / 2, 0.13, 0.03, 0.02);
    if (side % 2) return;
    for (let k = 0; k < 3; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02, snow: 0.2 }).move(len * 0.305 + (k - 1) * 0.042, 0.24, 0.006, () => plate(b, [[-0.019, 0], [0.019, 0], [0.019, 0.17], [-0.019, 0.17]], 0.01));
  } })),
  roof: raised(DECK - 0.03, together(lodge((b) => {
    const thatch = crown({ rx: 0.42, rz: 0.35, ridge: 0.24, low: LODGE.eave - 0.05, high: LODGE.peak + 0.07, belly: 0.16 });
    cover(b, thatch, { rows: 4, width: 0.13, thick: 0.055, low: '#a8945a', high: '#dccb8c' });
    collar(b, thatch, 0.42, 0.66, 14, 0.1, 0.07);
    ridgecap(b, [-0.19, LODGE.peak + 0.05, 0], [0.19, LODGE.peak + 0.05, 0], '#8f7b48', '#c9b676');
    heron(b, [0.02, LODGE.peak + 0.09, 0], 1.15);
  }), (b) => {
    const hat = crown({ x: HEAD[0], z: HEAD[2], rx: 0.21, low: 1.38, high: 1.74, belly: 0.1 });
    cover(b, hat, { rows: 2, width: 0.12, thick: 0.04, low: '#a8945a', high: '#dccb8c' });
    collar(b, hat, 0.45, 0.72, 8, 0.07, 0.06);
    pennon(b, [HEAD[0], 1.68, HEAD[2]], 0.28, 0.012, 0.3);
  })),
  trade: raised(DECK - 0.03, siegeYard({
    oak: '#6f5a42', pale: '#c2a06c', rungs: ['#cdb27c', '#b39a68'], ball: '#b9b4a0',
    mast(b) {
      const [x, , z] = HEAD;
      for (const [dx, dz] of [[-0.2, 0.05], [0.16, 0.1], [0.02, -0.17]]) pole(b, [x + dx, -0.25, z + dz], [x - dx * 0.12, 1.44, z - dz * 0.12], 0.042, '#6f5a42', { around: 6, tip: 'none' });
      b.use(ROPE, { vary: 0.05, snow: 0.2 });
      for (const y of [0.92, 1.22]) b.move(x, y, z, () => b.lathe([[0.05, -0.04], [0.1, -0.03], [0.1, 0.03], [0.05, 0.04]], 8));
    },
  })),
  decor: raised(DECK - 0.03, (b) => {
    halfCut(b, -0.62, 0.44, '#b9b4a0');
    for (const [x, z, a] of [[-0.74, 0.1, 0.5], [-0.72, 0.19, -0.6]]) sheaf(b, x, 0.03, z, 0.7, a);
  }),
};

/** La montagne : la grue sort d'une pile de maçonnerie, lauzes et mélèze, la neige sur les épaules. */
const mountainSiege: Craft = {
  ...trebuchets,
  base(b) {
    ledge(b, '#b5ab9a', STONES, [0.6, 0.86]);
    crag(b, -0.76, -0.28, 0.15, 0.72);
  },
  walls: raised(LEDGE - 0.03, lodgeWalls({ foot: STONES[2], body: LARCH[1], frame: STONES[0], skin: (b, len, side) => {
    blocks(b, sheer(len + 0.02, 0, 0.3), 2, 0.17, () => b.use(pick(b, STONES), { vary: 0.06, snow: 0.4 }), { depth: 0.03 });
    for (let k = 0; k < 3; k++) b.use(LARCH[k % 3], { vary: 0.05, snow: 0.2 }).move(0, 0.335 + k * 0.068, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0.036, -len / 2 - 0.02], [0.036, len / 2 + 0.02], [0, len / 2 + 0.021]], 6, { smooth: false })));
    if (side % 2) for (let k = 0; k < 3; k++) { const w = len * (0.7 - k * 0.24); b.use(LARCH[(k + 1) % 3], { vary: 0.05, snow: 0.2 }).move(0, 0.545 + k * 0.1, 0, () => plate(b, box(w, 0.09), 0.02)); }
  } })),
  roof: raised(LEDGE - 0.03, together(lodgeRoof((b, s) => {
    tiles(b, s, { rows: 4, wide: 0.16, thick: 0.036, paint: (row) => (row === 1 ? team(b, 0) : b.use(pick(b, LAUZE), { vary: 0.06, snow: 1 })) });
    for (const u of [0.16, 0.48, 0.82]) { b.use(SNOW, { vary: 0.01, snow: 1 }); patch(b, s, u, 0.84, 0.1, 0.045); }
  }, (b) => b.use(SNOW, { vary: 0.02, snow: 1 }), LARCH[0], (b) => prow(b, 0.8)), (b) => {
    const s = pans(0.42, 0.012, 1.42, 1.74, 0.02);
    b.move(HEAD[0], 0, HEAD[2], () => {
      for (const p of s) tiles(b, p, { rows: 3, wide: 0.13, thick: 0.03, paint: (row) => (row === 1 ? team(b, 0) : b.use(pick(b, LAUZE), { vary: 0.06, snow: 1 })) });
      b.use(SNOW, { vary: 0.01, snow: 1 }).move(0, 1.66, 0, () => b.lathe([[0.1, -0.03], [0.07, 0.05], [0, 0.11]], 7, { rough: 0.12 }));
      pennon(b, [0, 1.7, 0], 0.26, 0.012, 0.3);
    });
  })),
  trade: raised(LEDGE - 0.03, siegeYard({
    oak: LARCH[1], pale: '#dba566', rungs: ['#e0b478', LARCH[2]], ball: '#cfd2d2',
    mast(b) {
      b.move(HEAD[0], 0, HEAD[2], () => {
        b.use(STONES[2], { vary: 0.02, snow: 0.4 });
        loft(b, oblong(0.3, 0.3, 0.01), [[0.02, -0.3], [-0.015, 1.12]]);
        for (let k = 0; k < 4; k++) b.turn((k * Math.PI) / 2, () => blocks(b, pan([-0.16, 0, 0.166], [0.16, 0, 0.166], [0.135, 1.12, 0.136], [-0.135, 1.12, 0.136]), 6, 0.19, () => b.use(pick(b, STONES), { vary: 0.06, snow: 0.4 }), { depth: 0.014, share: 0.9 }));
        b.use(STONES[0], { vary: 0.03, snow: 0.7 }).move(0, 1.1, 0, () => b.box(0.34, 0.05, 0.34, { bevel: 0.01 }));
        both((q) => both((r) => b.use(LARCH[1], { vary: 0.04, snow: 0.3 }).move(q * 0.12, 1.14, r * 0.12, () => b.box(0.045, 0.3, 0.045, { bevel: 0 }))));
      });
    },
  })),
  decor: raised(LEDGE - 0.03, (b) => halfCut(b, -0.64, 0.48, '#cfd2d2')),
};

/** Le volcan : moellons noirs et joints de braise, tuiles prune, une orgue de basalte pour mât, des boulets encore chauds. */
const PLUM = ['#6d4a5e', '#7d5568', '#5d4056', '#8a4a4c'] as const;
const volcanoSiege: Craft = {
  ...trebuchets,
  base(b) {
    cinders(b);
    crack(b, [[0.9, 0.12], [0.72, 0.26], [0.62, 0.42], [0.44, 0.58], [0.36, 0.76], [0.2, 0.88]], 0.07);
  },
  walls: lodgeWalls({ foot: '#2f262a', body: '#d4472a', frame: '#8c4836', skin: (b, len, side) => {
    blocks(b, sheer(len + 0.01, 0.02, LODGE.eave), 4, 0.15, () => b.use(pick(b, ['#4a4146', '#564b51', '#3f373c']), { vary: 0.06, snow: 0.3 }), { depth: 0.026, gap: 0.05 });
    if (side % 2) { b.use('#4a4146', { vary: 0.03, snow: 0.3 }); plate(b, [[-len * 0.46, LODGE.eave], [len * 0.46, LODGE.eave], [0, LODGE.peak - 0.07]], 0.02); lit(b, '#ff7a2a', 3); b.move(0, LODGE.eave + 0.13, 0.022, () => b.face(disc(0.05, 0, 9).map(([x, y]): Vec3 => [x, y, 0]))); }
  } }),
  roof: together(lodgeRoof((b, s) => tiles(b, s, { rows: 5, wide: 0.1, thick: 0.024, paint: glazed(b, PLUM, 3) }), (b) => b.use('#4c3850', { vary: 0.06, glow: 1 }), '#46322d', (b) => { shard(b, [-0.03, -0.04, 0], [0.04, 0.2, 0], 0.04); shard(b, [-0.02, -0.04, 0], [0.12, 0.09, 0.01], 0.028); }), mastHat((b) => ringed(b, PLUM, [0, 2], [1]), '#5d5278')),
  trade: siegeYard({
    oak: '#6a4a3c', pale: '#c08a5e', rungs: ['#b98058', '#9c6a4a'], ball: '#6a5f64',
    mast(b) { for (const [dx, dz, h, r] of [[0, 0, 1.42, 0.095], [0.15, -0.03, 0.95, 0.08], [-0.14, -0.05, 0.72, 0.085], [0.06, -0.15, 1.16, 0.075], [0.13, 0.12, 0.4, 0.07]]) column(b, HEAD[0] + dx, HEAD[2] + dz, h, r); },
  }, emberShot),
  decor(b) {
    halfCut(b, -0.66, 0.5, '#82777c');
    for (const [x, z, h, r] of [[-0.84, -0.06, 0.34, 0.085], [-0.86, 0.1, 0.18, 0.075]]) column(b, x, z, h, r);
  },
};

/** La côte : murs à la chaux, un toit en carène de bardeaux gris, et pour grue un mât de navire, sa vergue et ses fanions. */
const SHAKES = ['#c3bdb0', '#d8d2c5', '#b3ac9f', '#e4dfd3'] as const;
const coastSiege: Craft = {
  ...trebuchets,
  base: (b) => beach(b),
  walls: lodgeWalls({ foot: '#a3a5a2', body: '#fbf6ea', frame: salted(0.4), skin: (b, len, side) => {
    for (let k = 0; k < (side % 2 ? 4 : 6); k++) rock(b, ((k + 0.5) / (side % 2 ? 4 : 6) - 0.5) * len, 0.03, 0.02, 0.052, pick(b, PEBBLES));
    b.use(salted(0.3), { vary: 0.05, snow: 0.2 });
    timber(b, -len / 2, LODGE.eave - 0.03, len / 2, LODGE.eave - 0.03, 0.045, 0.02);
    if (side % 2) return;
    b.use(NAVY, { vary: 0.02, snow: 0.2 }).move(len * 0.3, 0.29, 0.004, () => b.pitch(Math.PI / 2, () => b.lathe([[0.066, 0], [0.066, 0.018], [0.045, 0.02]], 10)));
    lit(b, '#ffc46a', 3);
    b.move(len * 0.3, 0.29, 0.012, () => b.pitch(Math.PI / 2, () => b.lathe([[0.046, 0], [0, 0.002]], 10)));
  } }),
  roof: lodge((b) => {
    // Une coque retournée : la quille sert de faîte.
    for (const s of slopes(LODGE.w + 0.2, LODGE.d + 0.2, LODGE.eave - 0.03, LODGE.peak + 0.06, -0.07, 0.05)) {
      strakes(b, s, 7, (row) => (row === 3 || row === 4 ? team(b, 0) : b.use(pick(b, SHAKES), { vary: 0.04, snow: 1 })), 0.024);
      for (const u of [0, 1]) b.use(salted(0.3), { vary: 0.03, snow: 0.6 }).tube([0, 0.33, 0.66, 1].map((v) => over(s, u, v, 0.01)), 0.022, 4);
    }
    b.use(NAVY, { vary: 0.03, snow: 0.8 }).tube([-0.48, -0.24, 0, 0.24, 0.48].map((x): Vec3 => [x, LODGE.peak + 0.07 + 0.05 * (x / 0.4) ** 2, 0]), 0.028, 5);
  }),
  trade: siegeYard({
    oak: salted(0.35), pale: salted(0.75), rungs: [salted(0.9), salted(0.6)], ball: '#c9c5bd',
    mast(b) {
      const [x, , z] = HEAD;
      b.use(salted(0.55), { vary: 0.03, snow: 0.3 }).move(x, 0, z, () => b.lathe([[0.07, -0.3], [0.062, 0.9], [0.05, 1.6], [0.03, 2.12]], 8));
      b.use(HEMP, { vary: 0.05, snow: 0.3 });
      for (const y of [0.3, 0.78, 1.26]) b.move(x, y, z, () => collet(b, 0, 0.07, 0.08));
      // La vergue et sa voile serrée, un rouleau sur deux à la couleur du joueur.
      const yard = (f: number, dy = 0): Vec3 => [x + (f - 0.5) * 0.76, 1.74 + dy, z + 0.05 + (f - 0.5) * 0.3];
      b.use(salted(0.2), { vary: 0.03, snow: 0.6 }).tube([yard(-0.04), yard(0.5), yard(1.04)], [0.018, 0.028, 0.018], 6);
      for (let k = 0; k < 6; k++) { if (k % 2) cream(b, 0.004); else team(b, 0.004); const flap = [yard(k / 6 + 0.006, -0.015), yard((k + 0.5) / 6, -0.2), yard((k + 1) / 6 - 0.006, -0.015)]; b.face(flap).face([...flap].reverse(), 0.9); }
      b.use(HEMP, { vary: 0.03, snow: 0.2 });
      for (const [dx, dz] of [[0.3, 0.02], [0.18, -0.16], [-0.24, -0.12]]) b.tube([[x, 1.66, z], [x + dx, 0.02, z + dz]], 0.008, 3);
      pennon(b, [x, 2.02, z], 0.28, 0.013, 0.32);
    },
  }, (b, r) => void b.use(pick(b, PEBBLES), { vary: 0.05, snow: 0.5 }).ball(r, r, r, { detail: 1, flat: true })),
  decor(b) {
    halfCut(b, -0.66, 0.5, '#d9d5cb');
    coil(b, [-0.78, 0.02, 0.16], 0.09, 4);
    gull(b, [JIB[0] + 0.03, JIB[1] + 0.04, JIB[2] - 0.05], 0.6, 1.2);
    scallop(b, [0.86, 0.08, -0.06], 0.12, 0.9, SHELLS[2]);
  },
};

// ================================================= 4 : la rotonde des canons

/** Les matières de la rotonde. `skin` habille une travée de mur, longue de `long`. */
interface Works {
  skin: (b: Builder, wall: Spot, long: number) => void;
  front: string; trim: string; iron: string; frame: string; round?: boolean;
  slates: { rows: number; wide: number; paint: (b: Builder) => (row: number) => void };
  vault: (b: Builder, i: number, j: number) => void;
  pave: string; stack: Draw; pane?: string;
}
const [BRASSY, COPPERY, GUNGREEN] = ['#e0a83c', '#d9824a', '#2f6350'] as const;
const [OUTER, RIDGE, INNER] = [0.84, 0.68, 0.5];
const WINGS: ReadonlyArray<readonly [number, number]> = [[0.165, 0.415], [0.585, 0.835]];
/** Une bande qui tourne autour du centre, du rang (r0, y0) au rang (r1, y1). */
const bend = (r0: number, y0: number, r1: number, y1: number, u0: number, u1: number): Spot => (u, v) => polar(lerp(u0, u1, u), lerp(r0, r1, v), lerp(y0, y1, v));
/** Des planches à clins sur un mur, même courbe. */
const laps = (b: Builder, wall: Spot, rows: number, n: number, paint: (row: number) => void, lift = 0.014): void => {
  for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
    const low = [i / n, (i + 1) / n].map((u) => over(wall, u, k / rows, lift));
    paint(k);
    b.face([low[0], low[1], wall((i + 1) / n, (k + 1) / rows), wall(i / n, (k + 1) / rows)]);
    b.face([wall(i / n, k / rows), wall((i + 1) / n, k / rows), low[1], low[0]], 0.72);
  }
};
/** Les deux ailes en fer à cheval : la rue d'un côté, les baies ouvertes sur la cour de l'autre. */
const ringShed = (o: Works): Draw => (b) => {
  for (const [u0, u1] of WINGS) {
    const bays = 3;
    const at = (f: number): number => lerp(u0, u1, f);
    for (let k = 0; k < bays; k++) o.skin(b, bend(OUTER, 0, OUTER, 0.42, at(k / bays), at((k + 1) / bays)), 0.44);
    strip(b.use('#5a453b', { vary: 0.03, snow: 0 }), bend(OUTER - 0.03, 0.03, OUTER - 0.03, 0.44, u1, u0), 6);
    for (let k = 0; k <= bays; k++) around(b, at(k / bays), OUTER, 0, () => b.use(o.trim, { vary: 0.03, snow: 0.4 }).move(0, -0.05, 0.004, () => b.box(0.05, 0.48, 0.04, { bevel: 0 })));
    strip(b.use(o.trim, { vary: 0.02, snow: 0.4 }), bend(OUTER + 0.03, 0.38, OUTER + 0.03, 0.43, u0, u1), 6);
    for (let k = 0; k < bays; k++) around(b, at((k + 0.5) / bays), OUTER + 0.004, 0.13, () => sash(b, 0.13, 0.18, { frame: o.frame, round: o.round ?? true, lit: k === 1, bars: [1, 1] }));
    tiles(b, bend(OUTER + 0.06, 0.41, RIDGE, 0.66, u0, u1), { rows: o.slates.rows, wide: o.slates.wide, thick: 0.024, paint: o.slates.paint(b) });
    // Le pan de la cour est de verre, sur des fermes de fonte.
    const glass = bend(INNER - 0.04, 0.47, RIDGE, 0.66, u1, u0);
    strip(b, glass, 6, 2, (i, j) => b.use((i * 2 + j) % 5 === 1 ? LAMP : o.pane ?? GLASS, { glow: (i * 2 + j) % 5 === 1 ? 3 : 1, snow: 0.3, vary: 0.05 }));
    strip(b.use('#4a5a5c', { snow: 0, vary: 0 }), (u, v) => over(glass, 1 - u, v, -0.012), 6);
    b.use(o.iron, { vary: 0.03, snow: 0.4 });
    for (let k = 0; k <= 6; k++) bar(b, over(glass, k / 6, 0, 0.008), over(glass, k / 6, 1, 0.008), 0.018, 0.016);
    for (const v of [0, 0.5]) for (let k = 0; k < 6; k++) bar(b, over(glass, k / 6, v, 0.008), over(glass, (k + 1) / 6, v, 0.008), v ? 0.012 : 0.03, v ? 0.01 : 0.03);
    for (let k = 0; k <= bays; k++) b.move(...polar(at(k / bays), INNER - 0.02), () => b.lathe([[0.032, -0.05], [0.02, 0.07], [0.018, 0.4], [0.034, 0.47]], 5));
    // Dans chaque baie, la gueule d'un canon qui attend son tour.
    for (const k of u0 < 0.5 ? [1, 2] : [0, 1]) around(b, at((k + 0.5) / bays), 0.68, 0.2, () => b.turn(Math.PI, () => b.pitch(Math.PI / 2 - 0.14, () => muzzle(b))));
    coping(b, (f) => polar(at(f), RIDGE, 0.675), 6, 0.026, () => b.use(o.trim, { vary: 0.04, snow: 1 }));
    // Le bout de l'aile, sa petite porte et sa boule de laiton.
    const right = u0 < 0.5;
    const end = right ? u0 : u1;
    const cut = ([[INNER, 0], [OUTER, 0], [OUTER, 0.42], [RIDGE, 0.66], [INNER, 0.47]] as Flat[]).map(([r, y]) => polar(end, r, y));
    b.use(o.front, { vary: 0.03, snow: 0.3 }).face(right ? cut : cut.reverse());
    b.use(o.trim, { vary: 0.03, snow: 0.6 });
    for (const k of [0, 1, 2]) { const p = [[OUTER, 0], [OUTER + 0.03, 0.42], [RIDGE, 0.67], [INNER - 0.03, 0.47]].map(([r, y]) => polar(end + (right ? -0.003 : 0.003), r, y)); bar(b, p[k], p[k + 1], 0.045, 0.05); }
    b.move(...polar(end, 0.67, 0.02), () => b.turn(end * TAU + (right ? -Math.PI / 2 : Math.PI / 2), () => {
      b.use(o.frame, { vary: 0.03, snow: 0.2 });
      plate(b, arch(0.25, 0.37, 7), 0.02);
      team(b, 0);
      plate(b, arch(0.2, 0.34, 7), 0.028);
      for (const x of [-0.034, 0.034]) b.use(CREAM, { vary: 0, snow: 0.1 }).face(box(0.012, 0.3, x, 0.01).map(([p, q]): Vec3 => [p, q, 0.03]));
      metal(b, BRASSY);
      b.move(0.062, 0.16, 0.034, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
    }));
    metal(b, BRASSY);
    b.move(...polar(end, RIDGE, 0.68), () => b.lathe([[0.03, 0], [0.016, 0.03], [0.042, 0.06], [0.042, 0.085], [0, 0.12]], 8));
  }
};
/** La volée d'un canon, la gueule en haut. */
function muzzle(b: Builder): void {
  metal(b, BRASSY);
  b.lathe([[0.066, -0.05], [0.058, 0.14], [0.086, 0.19], [0.086, 0.215], [0.058, 0.215]], 9);
  b.use('#1d1c20', { snow: 0, vary: 0 }).lathe([[0.06, 0.216], [0, 0.216]], 9);
}
const [GATE_R, SPRING, GATE_Z] = [0.3, 0.46, [-0.36, -0.86]] as const;
/** Le pavillon du fond : un berceau de cuivre sur une grande arche, d'où sort le tube. */
const greatGate = (o: Works): Draw => (b) => {
  const [front, back] = GATE_Z;
  for (const [yaw, z, w] of [[Math.PI / 2, GATE_R, front - back], [-Math.PI / 2, GATE_R, front - back], [Math.PI, -back, GATE_R * 2]] as const) {
    b.turn(yaw, () => b.move(yaw === Math.PI ? 0 : (yaw > 0 ? 1 : -1) * (front + back) / -2, 0, z, () => o.skin(b, sheer(w, 0, SPRING), w)));
  }
  b.move(0, 0, back, () => b.turn(Math.PI, () => { b.use(o.trim, { vary: 0.03, snow: 0.2 }).face(arch(GATE_R * 2, SPRING + GATE_R, 10).slice(2).map(([x, y]): Vec3 => [x, y, 0])); b.move(0, SPRING - 0.02, 0.004, () => sash(b, 0.2, 0.2, { frame: o.frame, round: true, lit: true })); }));
  const shellOf = (r: number): Spot => (u, v) => [-Math.cos(u * Math.PI) * r, SPRING + Math.sin(u * Math.PI) * r, lerp(front + 0.05, back - 0.03, v)];
  const roof = shellOf(GATE_R + 0.045);
  strip(b, roof, 10, 5, (i, j) => o.vault(b, i, j));
  strip(b.use('#4b352a', { snow: 0, vary: 0 }), (u, v) => shellOf(GATE_R + 0.025)(1 - u, v), 10);
  for (const v of [0, 0.985]) b.use(o.trim, { vary: 0.02, snow: 0.7 }).tube(seq(12).map((u) => over(roof, u, v, 0)), 0.03, 5);
  // La façade, entre l'arche et le berceau, et ses claveaux.
  const inner = (t: number, r: number): Flat => (t < 0.25 ? [-r, (t / 0.25) * 0.4] : t > 0.75 ? [r, ((1 - t) / 0.25) * 0.4] : [-Math.cos((t - 0.25) * TAU) * r, 0.4 + Math.sin((t - 0.25) * TAU) * r]);
  const outer = (t: number): Flat => (t < 0.25 ? [-GATE_R - 0.01, (t / 0.25) * SPRING] : t > 0.75 ? [GATE_R + 0.01, ((1 - t) / 0.25) * SPRING] : [-Math.cos((t - 0.25) * TAU) * GATE_R, SPRING + Math.sin((t - 0.25) * TAU) * GATE_R]);
  o.skin(b, (u, v) => { const [p, q] = [inner(u, 0.22), outer(u)]; return [lerp(p[0], q[0], v), lerp(p[1], q[1], v), front]; }, 1.4);
  const stones = 15;
  for (let k = 0; k < stones; k++) {
    const [t0, t1] = [(k + 0.04) / stones, (k + 0.96) / stones];
    const [r0, r1, z0, z1] = [0.2, 0.272, front - 0.01, front + 0.035];
    const [a, c, d, e] = [inner(t0, r1), inner(t1, r1), inner(t1, r0), inner(t0, r0)];
    if (k % 2) cream(b, 0); else team(b, 0);
    b.face([[...e, z1], [...d, z1], [...c, z1], [...a, z1]] as Vec3[]);
    b.face([[...a, z1], [...c, z1], [...c, z0], [...a, z0]] as Vec3[], 0.95).face([[...d, z1], [...e, z1], [...e, z0 - 0.1], [...d, z0 - 0.1]] as Vec3[], 0.8);
  }
  // Au fond du passage, la lueur du four.
  b.use(DARK, { snow: 0, vary: 0 }).move(0, 0, front - 0.08, () => b.face(arch(0.42, 0.61, 9).map(([x, y]): Vec3 => [x, y, 0])));
  lit(b, '#ff9a3c');
  b.move(0, 0, front - 0.076, () => b.face(arch(0.34, 0.54, 9).map(([x, y]): Vec3 => [x, y, 0])));
  metal(b, BRASSY);
  b.move(0, SPRING + GATE_R + 0.06, front + 0.03, () => b.lathe([[0.036, 0], [0.018, 0.03], [0.05, 0.07], [0.05, 0.1], [0, 0.15]], 8));
  pennon(b, [0, SPRING + GATE_R + 0.05, back + 0.12], 0.42, 0.013, 0.34);
};
/** La plaque tournante : ses rails, sa couronne, ses galets. */
const turntable = (o: Works): Draw => (b) => {
  b.use(o.pave, { vary: 0.02, snow: 0.6 }).lathe([[0.41, 0.02], [0.4, 0.05], [0.36, 0.052]], 24);
  b.use('#5d6166', { vary: 0.02, snow: 0.4 }).lathe([[0.36, 0.036], [0, 0.038]], 20);
  for (let k = 0; k < 16; k++) { if (k % 2) cream(b, 0); else team(b, 0); strip(b, bend(0.345, 0.045, 0.3, 0.045, k / 16 + 0.004, (k + 1) / 16 - 0.004), 1); }
  b.use('#8d99a3', { glow: 1, vary: 0.02, snow: 0.2 });
  both((s) => bar(b, [s * 0.1, 0.055, -0.4], [s * 0.1, 0.055, 0.68], 0.022, 0.03));
  b.use('#6d4a35', { vary: 0.06, snow: 0.5 });
  for (const z of [0.44, 0.52, 0.6, 0.68]) b.move(0, 0.034, z, () => b.box(0.3, 0.02, 0.036, { bevel: 0 }));
};
/** Une roue de canon à rais, face à +z. */
function gunWheel(b: Builder, r: number, w = 0.05): void {
  b.pitch(Math.PI / 2, () => {
    iron(b);
    b.lathe([[r * 0.85, -w / 2], [r, -w / 2], [r, w / 2], [r * 0.85, w / 2], [r * 0.85, -w / 2]], 13);
    for (let k = 0; k < 7; k++) b.turn((k / 7) * TAU, () => { team(b, 0); b.move(0, 0, r * 0.5, () => b.box(0.03, w * 0.5, r * 0.8, { bevel: 0, middle: true })); });
    metal(b, BRASSY);
    b.lathe([[r * 0.2, -w * 0.7], [r * 0.2, w * 0.7], [0, w * 1.05]], 7);
  });
}
/** Le grand tube, sur son chariot, qui sort du pavillon la gueule haute. */
const greatGun: Draw = (b) => {
  b.use(GUNGREEN, { vary: 0.02, snow: 0.4 }).move(0, 0.11, -0.12, () => b.box(0.25, 0.05, 0.62, { bevel: 0.01 }));
  iron(b);
  for (const z of [-0.34, 0.1]) both((s) => b.move(s * 0.135, 0.105, z, () => b.roll(-s * Math.PI / 2, () => b.lathe([[0.056, -0.02], [0.056, 0.012], [0.02, 0.02], [0, 0.03]], 9))));
  both((s) => b.use(GUNGREEN, { vary: 0.02, snow: 0.4 }).move(s * 0.12, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[-0.3, 0.15], [0.12, 0.15], [0.1, 0.32], [0.04, 0.4], [-0.06, 0.4], [-0.2, 0.26]], 0.03))));
  both((s) => { metal(b, BRASSY); b.move(s * 0.136, 0.355, -0.01, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.022], [0.045, -0.02], [0.045, 0.02], [0, 0.022]], 9))); });
  b.move(0, 0.37, -0.02, () => b.pitch(Math.PI / 2 - 0.2, () => b.size(1.32, 1.32, 1.32, () => {
    iron(b);
    b.lathe([[0, -0.2], [0.024, -0.192], [0.026, -0.175], [0.06, -0.155], [0.094, -0.13], [0.1, -0.1], [0.1, 0.02]], 12);
    metal(b, BRASSY);
    b.lathe([[0.1, 0.015], [0.109, 0.022], [0.109, 0.05], [0.09, 0.058], [0.084, 0.18]], 12);
    team(b, 0);
    b.lathe([[0.084, 0.13], [0.093, 0.135], [0.093, 0.205], [0.08, 0.21]], 12);
    metal(b, BRASSY);
    b.lathe([[0.078, 0.21], [0.066, 0.4], [0.071, 0.43], [0.098, 0.468], [0.1, 0.495], [0.088, 0.505], [0.064, 0.5]], 12);
    b.use('#1d1c20', { snow: 0, vary: 0 }).lathe([[0.064, 0.5], [0.058, 0.4], [0, 0.39]], 12);
    iron(b);
    b.lathe([[0.097, -0.09], [0.108, -0.085], [0.108, -0.06], [0.097, -0.055]], 12);
  })));
};
/** Le pont roulant : deux portiques de fer, une poutre rayée, le chariot et ses chaînes. */
const bridge = (o: Works): Draw => (b) => {
  const [top, x0, z0] = [1.02, 0.44, 0.06];
  both((s) => {
    b.use(o.iron, { vary: 0.03, snow: 0.4 });
    both((q) => bar(b, [s * x0, 0, z0 + q * 0.15], [s * x0, top, z0 + q * 0.035], 0.036, 0.036));
    for (const [y, h] of [[0.3, 0.107], [0.62, 0.072]]) bar(b, [s * x0, y, z0 - h], [s * x0, y, z0 + h], 0.024, 0.024);
    bar(b, [s * x0, 0.32, z0 - 0.1], [s * x0, 0.61, z0 + 0.07], 0.018, 0.018);
    b.move(s * x0, 0.03, z0, () => b.box(0.075, 0.05, 0.4, { bevel: 0.008 }));
  });
  for (const z of [-0.045, 0.045]) for (let k = 0; k < 9; k++) { if (k % 2) cream(b, 0); else team(b, 0); b.move((k - 4) * 0.117, top, z0 + z, () => b.box(0.1175, 0.085, 0.03, { bevel: 0, middle: true })); }
  metal(b, BRASSY);
  both((s) => b.move(s * 0.53, top, z0, () => b.box(0.03, 0.11, 0.15, { bevel: 0.006, middle: true })));
  b.use(GUNGREEN, { vary: 0.02, snow: 0.5 }).move(0, top + 0.045, z0, () => b.box(0.2, 0.08, 0.17, { bevel: 0.012 }));
  metal(b, BRASSY);
  b.move(0, top + 0.15, z0, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.07], [0.05, -0.07], [0.036, -0.03], [0.036, 0.03], [0.05, 0.07], [0, 0.07]], 9)));
  iron(b);
  for (const [z, y] of [[-0.12, 0.45], [0.2, 0.52]]) b.tube([[0, top, z0], [0, 0.78, z0], [0, y + 0.02, z]], 0.011, 4);
  b.move(0, 0.78, z0, () => b.ball(0.034, 0.04, 0.034, { detail: 0 }));
};
/** Un obus debout, la pointe en l'air. */
function round4(b: Builder, r: number, long: number): void {
  metal(b, BRASSY);
  b.lathe([[r * 0.92, 0], [r, long * 0.04], [r, long * 0.5]], 9);
  metal(b, COPPERY);
  b.lathe([[r, long * 0.48], [r * 1.12, long * 0.5], [r * 1.12, long * 0.57], [r, long * 0.59]], 9);
  team(b, 0);
  b.lathe([[r, long * 0.56], [r * 0.96, long * 0.68], [r * 0.7, long * 0.86], [r * 0.3, long * 0.97], [0, long]], 9);
}
/** La petite chaudière du prochain canon, sa cheminée à pavillon. */
function boiler(b: Builder): void {
  iron(b);
  b.lathe([[0.125, 0], [0.132, 0.01], [0.128, 0.09], [0.118, 0.1]], 10);
  team(b, 0);
  b.lathe([[0.118, 0.095], [0.118, 0.31]], 10);
  metal(b, BRASSY);
  for (const y of [0.09, 0.2, 0.3]) b.lathe([[0.116, y], [0.128, y + 0.006], [0.128, y + 0.018], [0.116, y + 0.024]], 10);
  b.lathe([[0.118, 0.318], [0.106, 0.35], [0.07, 0.378], [0.04, 0.386]], 10);
  iron(b);
  b.lathe([[0.04, 0.38], [0.036, 0.55]], 8);
  metal(b, BRASSY);
  b.lathe([[0.036, 0.54], [0.064, 0.575], [0.064, 0.59], [0.04, 0.595]], 8);
  b.use('#1d1c20', { snow: 0 }).lathe([[0.042, 0.593], [0, 0.594]], 8);
}
const works = (o: Works): Pick<Craft, 'walls' | 'roof' | 'trade'> => ({ walls: ringShed(o), roof: together(greatGate(o), (b) => b.move(0.58, 0, -0.53, () => o.stack(b))), trade: together(turntable(o), greatGun, bridge(o)) });
const yard4 = (light: boolean): Draw => (b) => {
  b.move(-0.36, 0.03, 0.56, () => b.turn(0.3, () => boiler(b)));
  b.move(-0.66, 0.17, 0.43, () => b.turn(0.75, () => b.pitch(-0.3, () => gunWheel(b, 0.16))));
  b.move(-0.53, 0.05, 0.68, () => b.pitch(-Math.PI / 2, () => gunWheel(b, 0.11)));
  for (const [x, z] of [[0.36, 0.52], [0.47, 0.5], [0.42, 0.62], [0.53, 0.6]]) b.move(x, 0.03, z, () => round4(b, 0.044, 0.24));
  if (light) for (const x of [-0.2, 0.2]) gaslight(b, x, 0.8, 0.34);
};
/** Une cheminée d'usine : le soubassement, le fût qui s'affine, ses bagues, son chapeau. */
const stackOf = (o: { foot: string; body: string; skin?: (b: Builder, wall: Spot) => void; cap: string; band?: string; h?: number }): Draw => (b) => {
  const { foot, body, skin, cap: hat, band = CREAM, h = 1.72 } = o;
  const r = (y: number): number => lerp(0.125, 0.08, y / h);
  b.use(foot, { vary: 0.03, snow: 0.5 }).box(0.29, 0.5, 0.29, { bevel: 0.02 });
  b.use(body, { vary: 0.03, snow: 0.3 }).lathe([[r(0.45), 0.45], [r(h), h]], 10);
  skin?.(b, drum((y) => r(y) + 0.002, 0.52, h * 0.7));
  for (const [y, w, on] of [[h * 0.7, 0.05, 0], [h * 0.73, 0.16, 1], [h * 0.83, 0.05, 0]] as const) { if (on) team(b, 0); else b.use(band, { vary: 0.02, snow: 0.3 }); b.lathe([[r(y) * 0.98, y], [r(y) + 0.016, y + 0.006], [r(y) + 0.014, y + w - 0.006], [r(y) * 0.96, y + w]], 10); }
  metal(b, hat);
  b.lathe([[r(h) * 0.98, h - 0.08], [r(h) + 0.05, h - 0.02], [r(h) + 0.05, h + 0.03], [r(h) - 0.01, h + 0.03]], 10);
  b.use('#2a2422', { snow: 0 }).lathe([[r(h) - 0.008, h + 0.028], [0, h - 0.04]], 9);
};

const brickSkin = (color: string, tones: readonly string[]) => (b: Builder, wall: Spot, long: number): void => { strip(b.use(color, { vary: 0.02, snow: 0.3 }), wall, long > 1 ? 12 : 2); bricksOn(b, wall, long > 1 ? 3 : 7, long > 1 ? 18 : 6, tones, 0.36); };
const PRAIRIE4: Works = {
  skin: brickSkin(BRICK, KILN), front: BRICK, trim: DRESSED, iron: IRON, frame: DRESSED, pave: '#c9b89c',
  slates: { rows: 4, wide: 0.115, paint: (b) => ringed(b, SLATE, [1], [2]) },
  vault: (b, i, j) => (j === 1 || j === 3 ? team(b, 0) : b.use(i % 2 ? COPPER : '#5da28d', { vary: 0.03, snow: 0.9, glow: 1 })),
  stack: stackOf({ foot: DRESSED, body: BRICK, skin: (b, wall) => bricksOn(b, wall, 14, 9, KILN, 0.35), cap: '#c9793f' }),
};
const cannons: Craft = {
  seed: 9014,
  base: (b) => rings(b, [[0, 0.03, '#b79a80'], [0.5, 0.03, '#b79a80'], [0.8, 0.028, '#a98a70'], [0.93, 0.022, '#c9b89c'], [1, -0.03, '#8d9a55'], [0.985, -0.3, '#6d5a40']]),
  ...works(PRAIRIE4),
  decor: yard4(true),
};

/** Une dentelle de bois sous l'égout des deux ailes. */
const lace = (color: string): Draw => (b) => {
  b.use(color, { vary: 0.02, snow: 0.4 });
  for (const [u0, u1] of WINGS) for (let k = 0; k < 15; k++) {
    const at = (f: number, y: number): Vec3 => polar(lerp(u0, u1, (k + f) / 15), OUTER + 0.062, y);
    b.face([at(0, 0.41), at(0.2, 0.355), at(0.5, 0.335), at(0.8, 0.355), at(1, 0.41)]);
  }
};
/** Une clôture de lattes blanches, de part et d'autre des rails. */
const pickets = (color: string): Draw => (b) => {
  b.use(color, { vary: 0.03, snow: 0.6 });
  for (const [u0, u1] of [[0.045, 0.15], [0.85, 0.955]]) {
    for (let k = 0; k <= 7; k++) around(b, lerp(u0, u1, k / 7), 0.84, 0, () => { const lath: Flat[] = [[-0.024, 0], [0.024, 0], [0.024, 0.14], [0, 0.17], [-0.024, 0.14]]; b.face(lath.map(([x, y]): Vec3 => [x, y, 0])).face(lath.map(([x, y]): Vec3 => [x, y, -0.012]).reverse()); });
    strip(b, bend(0.825, 0.07, 0.825, 0.095, u0, u1), 4);
  }
};
const forestCannons: Craft = {
  ...cannons,
  base: (b) => glade(b, '#a5835c', { ferns: [0.33, 0.45, 0.7], caps: [0.17, 0.82], moss: 4 }),
  ...works({
    ...PRAIRIE4,
    skin: (b, wall, long) => laps(b, wall, long > 1 ? 3 : 6, long > 1 ? 14 : 2, (row) => b.use(['#d3a05c', '#dcae6c', '#c8944f'][row % 3], { vary: 0.03, snow: 0.3 })),
    front: '#d3a05c', trim: '#f8edd4', frame: '#f8edd4', iron: '#3f5e46', pave: '#c0a582',
    slates: { rows: 4, wide: 0.125, paint: (b) => ringed(b, ['#4a6b50', '#567a5b', '#3f5e46', MOSS[1]], [1], [2]) },
    vault: (b, i, j) => (j === 1 || j === 3 ? team(b, 0) : b.use(['#4a6b50', '#567a5b', '#3f5e46'][(i + j) % 3], { vary: 0.05, snow: 1 })),
    stack: stackOf({ foot: '#8f8b7e', body: '#9a5a44', skin: (b, wall) => bricksOn(b, wall, 12, 8, KILN, 0.3), cap: '#c9793f', band: '#f8edd4' }),
  }),
  decor: together(yard4(false), lace('#f8edd4'), pickets('#f8edd4'), (b) => { pine(b, ...at2(0.635, 0.73), 0.8, 1.9, 0.27, 4); }),
};

/** Le marais : une coque de tôles rivetées, tout de zinc, posée sur ses pieux. */
const ZINC = ['#a7b6bb', '#97a8af', '#b6c3c6'] as const;
const marshCannons: Craft = {
  ...cannons,
  base(b) {
    basin(b, 4);
    staging(b, 0.86, ['#8b8378', '#7b746b', '#9a9285'], '#4d585c', 11);
    reeds(b, [0.03, 0.2, 0.48, 0.79, 0.965], [0.1, 0.88], '#f4e3c4');
  },
  ...lifted(DECK - 0.03, {
    ...works({
      ...PRAIRIE4,
      skin(b, wall, long) {
        const n = long > 1 ? 10 : 2;
        strip(b, wall, n, 2, (i, j) => b.use(['#46636a', '#3c5557', '#52707a'][(i + j) % 3], { vary: 0.03, snow: 0.3, glow: 1 }));
        b.use('#8d5238', { vary: 0.05, snow: 0.3 });
        for (let i = 0; i < n; i++) { const p = [0.04, 0.96].map((f) => over(wall, (i + f) / n, 0.47, 0.006)); const q = [0.96, 0.04].map((f) => over(wall, (i + f) / n, 0.54, 0.006)); b.face([...p, ...q]); }
      },
      front: '#46636a', trim: '#b9c4c4', frame: '#e8c05a', iron: '#5b4238', pave: '#9a9285',
      slates: { rows: 3, wide: 0.2, paint: (b) => (row) => (row === 1 ? team(b, 0) : void b.use(pick(b, ZINC), { vary: 0.04, snow: 1, glow: 1 })) },
      vault: (b, i, j) => (j === 1 || j === 3 ? team(b, 0) : b.use(ZINC[(i + j) % 3], { vary: 0.04, snow: 1, glow: 1 })),
      stack(b) {
        b.use('#5b4238', { vary: 0.04, snow: 0.4 }).lathe([[0.15, -0.2], [0.15, 0.5], [0.1, 0.6]], 9);
        b.use(ZINC[1], { glow: 1, vary: 0.03, snow: 0.3 }).lathe([[0.09, 0.58], [0.085, 1.78]], 9);
        b.use('#8d5238', { vary: 0.05, snow: 0.3 });
        for (const y of [0.86, 1.18]) b.lathe([[0.086, y], [0.1, y + 0.006], [0.1, y + 0.034], [0.086, y + 0.04]], 9);
        team(b, 0);
        b.lathe([[0.086, 1.36], [0.1, 1.366], [0.1, 1.55], [0.086, 1.556]], 9);
        b.use('#5b4238', { vary: 0.04, snow: 1 }).lathe([[0.17, 1.86], [0.06, 1.95], [0, 2.0]], 9);
        b.use('#33272b', { snow: 0 }).lathe([[0, 1.88], [0.17, 1.86]], 9);
        for (let k = 0; k < 3; k++) { const a = k * 2.1; b.use('#5b4238', { snow: 0.2 }).tube([[Math.sin(a) * 0.075, 1.72, Math.cos(a) * 0.075], [Math.sin(a) * 0.1, 1.9, Math.cos(a) * 0.1]], 0.009, 3); }
      },
    }),
    decor: yard4(true),
  }),
};

/** La montagne : de gros granits, l'ardoise, la neige, et le pavillon pris entre deux rochers comme une bouche de tunnel. */
const GRANITE = ['#c8cbcd', '#b6bbbf', '#d8dad9'] as const;
const mountainCannons: Craft = {
  ...cannons,
  base(b) {
    ledge(b, '#aeb1b0', GRANITE, []);
    crag(b, -0.38, -0.7, 0.2, 1.12);
    crag(b, 0.32, -0.76, 0.16, 0.95);
  },
  ...lifted(LEDGE - 0.03, {
    ...works({
      ...PRAIRIE4,
      skin(b, wall, long) { strip(b.use('#8f959a', { vary: 0.02, snow: 0.3 }), wall, long > 1 ? 10 : 2); blocks(b, wall, long > 1 ? 1 : 3, long > 1 ? 0.18 : 0.24, () => b.use(pick(b, GRANITE), { vary: 0.05, snow: 0.5 }), { depth: 0.016 }); },
      front: GRANITE[1], trim: '#f2f4f3', frame: '#b87741', iron: '#3c4650', pave: '#d8dad9',
      slates: { rows: 3, wide: 0.15, paint: (b) => (row) => (row === 1 ? team(b, 0) : void b.use(row === 2 ? SNOW : pick(b, ['#626a74', '#727b85', '#565e69']), { vary: 0.04, snow: 1 })) },
      vault: (b, i, j) => (i > 2 && i < 7 && j > 1 ? b.use(SNOW, { vary: 0.02, snow: 1 }) : j === 1 ? team(b, 0) : b.use(['#626a74', '#727b85', '#565e69'][(i + j) % 3], { vary: 0.05, snow: 1 })),
      stack: stackOf({ foot: '#8f959a', body: GRANITE[1], skin: (b, wall) => blocks(b, wall, 5, 0.24, () => b.use(pick(b, GRANITE), { vary: 0.05, snow: 0.4 }), { depth: 0.01, closed: true }), cap: SNOW, band: '#e4e6e4' }),
    }),
    decor: yard4(false),
  }),
};

/** Le volcan : brique de lave, cuivre rouge, et le métal en fusion qui contourne la plaque. */
const REDCOPPER = ['#bd632a', '#a8552a', '#cf7a3c'] as const;
const volcanoCannons: Craft = {
  ...cannons,
  base(b) {
    cinders(b, '#8f5a48', '#5d5051', 10);
    for (const s of [-1, 1]) crack(b, [[s * 0.2, -0.38], [s * 0.36, -0.28], [s * 0.42, 0.0], [s * 0.4, 0.26], [s * 0.22, 0.46], [s * 0.2, 0.66]], 0.06, 0.056);
  },
  ...works({
    ...PRAIRIE4,
    skin: brickSkin('#8a4038', ['#9d4e40', '#74342f', '#ab5b48', '#672f2d']),
    front: '#8a4038', trim: '#5a4c50', frame: '#d99a5a', iron: '#443a40', pave: '#6d6369', pane: '#ffb45a',
    slates: { rows: 3, wide: 0.16, paint: (b) => (row) => (row === 1 ? team(b, 0) : void b.use(pick(b, REDCOPPER), { glow: 1, vary: 0.04, snow: 1 })) },
    vault: (b, i, j) => (j === 1 || j === 3 ? team(b, 0) : b.use(REDCOPPER[(i + j) % 3], { glow: 1, vary: 0.03, snow: 0.9 })),
    stack(b) {
      stackOf({ foot: '#5a4c50', body: '#74342f', skin: (c, wall) => bricksOn(c, wall, 12, 8, ['#9d4e40', '#8a4038', '#ab5b48'], 0.35), cap: '#cf7a3c' })(b);
      lit(b, MOLTEN);
      b.lathe([[0.075, 1.752], [0, 1.77]], 8);
      for (const [a, l] of [[0.3, 0.24], [1.4, 0.14], [-1.2, 0.18]]) { lit(b, LAVA); b.turn(a, () => b.move(0, 0, 0.134, () => b.face([[-0.018, 1.752, 0], [-0.012, 1.752 - l, -0.02], [0, 1.73 - l, -0.022], [0.012, 1.752 - l, -0.02], [0.018, 1.752, 0]]))); }
    },
  }),
  decor: yard4(false),
};

/** La côte : des clins blancs, du turquoise, des bittes et leur chaîne ; la cheminée est celle d'un vapeur. */
const FOAM = '#6fae9f';
const coastCannons: Craft = {
  ...cannons,
  base: (b) => beach(b, '#e6dcc6'),
  ...works({
    ...PRAIRIE4,
    skin: (b, wall, long) => laps(b, wall, long > 1 ? 3 : 6, long > 1 ? 14 : 2, (row) => b.use(row ? (row % 2 ? '#fdfaf2' : '#f1ede2') : NAVY, { vary: 0.015, snow: 0.3 })),
    front: '#fdfaf2', trim: FOAM, frame: NAVY, iron: NAVY, pave: '#f1ede2',
    slates: { rows: 4, wide: 0.12, paint: (b) => ringed(b, SHAKES, [1], [2]) },
    vault: (b, i, j) => (j === 1 || j === 3 ? team(b, 0) : b.use(i % 2 ? FOAM : '#83bfb0', { glow: 1, vary: 0.02, snow: 0.9 })),
    stack: (b) => b.pitch(-0.04, () => {
      b.use('#fdfaf2', { vary: 0.02, snow: 0.3 }).lathe([[0.17, -0.2], [0.17, 0.62], [0.15, 0.66], [0.15, 0.95]], 12);
      for (const [y, h, c] of [[0.95, 0.09, ''], [1.04, 0.26, 'team'], [1.3, 0.09, ''], [1.39, 0.2, NAVY]] as const) { if (c === 'team') team(b, 0); else b.use(c || CREAM, { vary: 0.02, snow: 0.3 }); b.lathe([[0.152, y], [0.152, y + h]], 12); }
      metal(b, BRASSY);
      b.lathe([[0.152, 1.57], [0.172, 1.575], [0.172, 1.61], [0.14, 1.61]], 12);
      b.use('#2a2422', { snow: 0 }).lathe([[0.142, 1.608], [0, 1.55]], 10);
    }),
  }),
  decor(b) {
    yard4(false)(b);
    // Trois bittes de chaque bord, une chaîne de l'une à l'autre.
    for (const side of [1, -1]) {
      const post = (k: number): Vec3 => polar(side * (0.05 + k * 0.05), 0.83, 0.02);
      for (let k = 0; k < 3; k++) { b.use(NAVY, { vary: 0.02, snow: 0.5 }).move(...post(k), () => b.lathe([[0.036, -0.1], [0.03, 0.09], [0.046, 0.1], [0.046, 0.13], [0, 0.145]], 8)); if (k) { const [p, q] = [post(k - 1), post(k)]; b.use('#4f4c4b', { snow: 0.2 }).tube(seq(4).map((f): Vec3 => { const m = along(p, q, f); return [m[0], 0.12 - Math.sin(f * Math.PI) * 0.06, m[2]]; }), 0.009, 4); } }
    }
    gull(b, [-0.3, 1.06, 0.06], -0.3, 1.2);
  },
};

// ================================================= 5 : le silo

/** Une coupole à demi enterrée : son centre, son rayon, sa hauteur, le rayon de son ouverture. */
interface Vault { x: number; z: number; r: number; h: number; neck: number }
const BIG: Vault = { x: 0.22, z: -0.27, r: 0.52, h: 0.42, neck: 0.25 };
const SMALL: Vault = { x: -0.47, z: -0.33, r: 0.33, h: 0.3, neck: 0.1 };
/** Sa peau, autour de son propre centre : `u` en tours depuis l'avant, `v` du sol à l'ouverture. */
const calotte = ({ r, h, neck }: Vault): Spot => (u, v) => { const a = Math.acos(neck / r) * v; return polar(u, r * Math.cos(a), h * Math.sin(a) - 0.01); };
const lipOf = ({ r, h, neck }: Vault): number => h * Math.sin(Math.acos(neck / r));
interface Silo {
  /** L'habillage de la grande coupole (vrai) ou de la petite. */
  hull: (b: Builder, dome: Spot, great: boolean) => void;
  /** Le tour de l'ouverture, la charpente de la tour, le dos du couvercle, le pied des coupoles. */
  lip: string; frame: string; lid: string; foot: string;
  /** De combien la baie vitrée sort de la peau. */
  bay?: number;
}
/** Le profil de la grosse fusée, du bas (0) au haut (1). */
const FAT = { y: 0.1, h: 1.62 } as const;
const fatR = (t: number): number => 0.192 * Math.sin(Math.PI * (0.12 + 0.8 * t)) ** 0.6;
/** La fusée ventrue, à bandes, comme sur l'engin fini mais grande comme une maison. */
const fatRocket: Draw = (b) => {
  const y = (t: number): number => FAT.y + FAT.h * t;
  const bands = [0.14, 0.28, 0.42, 0.56, 0.7, 0.8];
  for (let k = 1; k < bands.length; k++) {
    if (k % 2) dyed(b); else b.use(SHELLAC, { vary: 0, snow: 0.3 });
    b.lathe([0, 0.5, 1].map((f): Flat => { const t = lerp(bands[k - 1], bands[k], f); return [fatR(t), y(t)]; }), 18);
  }
  metal(b, MUSTARD);
  b.lathe([[fatR(0.8) + 0.008, y(0.795)], [fatR(0.8) + 0.008, y(0.815)], [fatR(0.88) * 0.98, y(0.88)], [0.07, y(0.96)], [0.026, y(1.01)], [0.016, y(1.06)], [0, y(1.065)]], 18);
  lit(b, '#ff6a4a', 3);
  b.move(0, y(1.075), 0, () => b.ball(0.028, 0.028, 0.028, { detail: 1 }));
  // Les ailerons, dont le haut dépasse de l'ouverture.
  for (let k = 0; k < 4; k++) b.turn(((k + 0.5) / 4) * TAU, () => b.use(MUSTARD, { vary: 0, snow: 0.3 }).turn(-Math.PI / 2, () => b.slab([[0.12, 0.3], [0.235, 0.3], [0.245, 0.52], [0.22, 0.6], [0.16, 0.86], [0.13, 0.86]], 0.024)));
  // Deux hublots, face à la cour.
  for (const [t, r] of [[0.63, 0.062], [0.5, 0.036]]) b.move(0, y(t), fatR(t) - 0.012, () => b.pitch(Math.PI / 2, () => {
    metal(b, CHROME);
    b.lathe([[r, 0], [r, 0.024], [r * 0.74, 0.03], [r * 0.72, 0.02]], 12);
    b.use(SEA, { glow: 1, snow: 0, vary: 0 }).lathe([[r * 0.74, 0.021], [0, 0.03]], 12);
  }));
};
const silos = (o: Silo): Pick<Craft, 'walls' | 'roof'> => ({
  walls(b) {
    for (const [place, great] of [[BIG, true], [SMALL, false]] as const) b.move(place.x, 0.03, place.z, () => {
      const [dome, top] = [calotte(place), lipOf(place)];
      b.use(o.foot, { vary: 0.03, snow: 0.6 }).lathe([[place.r + 0.05, -0.1], [place.r + 0.045, 0.02], [place.r - 0.03, 0.035]], 24);
      o.hull(b, dome, great);
      b.use(o.lip, { vary: 0.01, snow: 0.5 }).lathe([[place.neck + 0.03, top - 0.04], [place.neck + 0.045, top + 0.005], [place.neck + 0.035, top + 0.04], [place.neck, top + 0.045], [place.neck - 0.01, top - 0.05]], great ? 24 : 12);
      if (great) return;
      b.use(o.lip, { vary: 0.01, snow: 0.6 }).lathe([[place.neck, top + 0.03], [0, top + 0.05]], 12);
      b.turn(0.15, () => b.move(0, 0, place.r - 0.02, () => { b.use(o.lip, { vary: 0.01, snow: 0.6 }); plate(b, arch(0.26, 0.25, 8), 0.07); b.move(0, 0.01, 0.07, () => roundDoor(b, 0.095, { frame: o.frame, sill: o.foot })); }));
    });
    b.move(BIG.x, 0.03, BIG.z, () => {
      const [dome, top] = [calotte(BIG), lipOf(BIG)];
      // Le puits, et sa bague de feux.
      b.use('#3a3d42', { vary: 0, snow: 0 }).lathe([[BIG.neck - 0.005, top - 0.03], [BIG.neck - 0.03, top - 0.16], [0, top - 0.17]], 18);
      for (let k = 0; k < 10; k++) around(b, (k + 0.5) / 10, BIG.neck + 0.036, top + 0.028, () => { lit(b, k % 2 ? '#ffd98a' : '#ff8a5a'); b.ball(0.017, 0.014, 0.017, { detail: 0 }); });
      // La baie des guetteurs, un bandeau de verre devant.
      const visor = (p: number, q: number, lift: number): Spot => (u, v) => over(dome, lerp(-p, p, u), lerp(0.38 - q, 0.38 + q, v), lift);
      const out = o.bay ?? 0.016;
      strip(b.use(o.lip, { vary: 0, snow: 0.4 }), visor(0.12, 0.13, out), 6);
      for (const v of [0, 1]) strip(b, (u, f) => visor(0.12, 0.13, lerp(v ? out : 0, v ? 0 : out, f))(u, v), 6);
      for (const u of [0, 1]) strip(b, (f, v) => visor(0.12, 0.13, lerp(u ? out : 0, u ? 0 : out, f))(u, v), 1);
      strip(b, visor(0.108, 0.09, out + 0.004), 6, 1, (i) => b.use(i === 1 || i === 4 ? LAMP : SEA, { glow: i === 1 || i === 4 ? 2 : 1, snow: 0, vary: 0.03 }));
    });
  },
  roof(b) {
    b.move(BIG.x, 0.03, BIG.z, () => {
      fatRocket(b);
      // Le couvercle, rabattu derrière elle, son soleil peint au revers.
      const top = lipOf(BIG);
      b.turn(0.62, () => {
        metal(b, CHROME);
        both((s) => b.tube([[s * 0.09, top, -BIG.neck - 0.01], [s * 0.09, top + 0.05, -BIG.neck - 0.07], [s * 0.09, top + 0.16, -BIG.neck - 0.09]], 0.018, 5));
        b.move(0, top + 0.02, -BIG.neck - 0.06, () => b.pitch(-0.32, () => b.move(0, 0.31, 0, () => b.pitch(Math.PI / 2, () => {
          b.use(o.lid, { vary: 0.01, snow: 0.6 }).lathe([[0, -0.07], [0.16, -0.055], [0.27, -0.015], [0.31, 0.0], [0.31, 0.03], [0.285, 0.035]], 20);
          for (let k = 0; k < 20; k++) { if (k % 2) dyed(b); else b.use(CREAM, { vary: 0, snow: 0.2 }); b.face([[0, 0.03, 0], polar(k / 20, 0.288, 0.034), polar((k + 1) / 20, 0.288, 0.034)]); }
        }))));
      });
    });
  },
});
/** La tour de lancement : son treillis, ses deux passerelles, la cabine du haut et son étoile. */
const gantry5 = (o: Silo): Draw => (b) => b.move(BIG.x + 0.43, 0, BIG.z + 0.02, () => {
  const [a, top, floors] = [0.066, 1.36, 5];
  b.use(o.frame, { vary: 0.03, snow: 0.4 });
  both((p) => both((q) => bar(b, [p * a, -0.1, q * a], [p * a, top, q * a], 0.024, 0.024)));
  for (let k = 0; k <= floors; k++) {
    const [y0, y1] = [0.24 + (k * 1.1) / floors, 0.24 + ((k + 1) * 1.1) / floors];
    both((q) => { bar(b, [-a, y0, q * a], [a, y0, q * a], 0.018, 0.018); bar(b, [q * a, y0, -a], [q * a, y0, a], 0.018, 0.018); });
    if (k < floors) { bar(b, [k % 2 ? a : -a, y0, a], [k % 2 ? -a : a, y1, a], 0.014, 0.014); bar(b, [a, y0, k % 2 ? a : -a], [a, y1, k % 2 ? -a : a], 0.014, 0.014); }
  }
  for (const [y, to] of [[0.72, -0.24], [1.1, -0.265]]) {
    b.use(o.lip, { vary: 0.02, snow: 0.6 }).move((to - a) / 2, y, 0, () => b.box(-to - a + 0.02, 0.022, 0.13, { bevel: 0 }));
    metal(b, CHROME);
    both((q) => { b.tube([[-a, y + 0.09, q * 0.062], [to, y + 0.09, q * 0.062]], 0.007, 3); b.tube([[to, y, q * 0.062], [to, y + 0.095, q * 0.062]], 0.007, 3); });
  }
  b.move(0, top - 0.01, 0, () => {
    b.use(o.lip, { vary: 0, snow: 0.5 }).box(0.2, 0.15, 0.2, { bevel: 0.02 });
    b.move(0, 0.045, 0.101, () => sash(b, 0.12, 0.066, { frame: o.frame, lit: true, bars: [1, 0] }));
    dyed(b, 0.7);
    loft(b, oblong(0.27, 0.27, 0.03), [[-0.02, 0.14], [0, 0.155], [0, 0.175], [-0.05, 0.2]]);
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0, 0.19, 0], [0, 0.4, 0]], [0.011, 0.007], 5);
    b.move(0, 0.44, 0, () => starburst(b, 0.075, 10));
  });
});
/** Le radar, sur la petite coupole : sa fourche, son bol, ses trois tiges. */
const dish5 = (o: Silo): Draw => (b) => b.move(SMALL.x, lipOf(SMALL) + 0.06, SMALL.z, () => {
  b.use(o.lip, { vary: 0, snow: 0.5 }).lathe([[0.075, 0], [0.04, 0.05], [0.032, 0.16]], 9);
  metal(b, CHROME);
  both((s) => b.tube([[0, 0.14, 0], [s * 0.1, 0.18, 0], [s * 0.115, 0.29, -0.01]], 0.014, 5));
  b.move(0, 0.3, 0, () => b.turn(-0.35, () => b.pitch(0.85, () => {
    const bowl = (r: number): number => (r / 0.28) ** 2 * 0.1;
    const rows = [0, 0.09, 0.17, 0.235, 0.28];
    b.use(o.lid, { vary: 0, snow: 0.5 }).lathe([[0, -0.016], [0.09, bowl(0.09) - 0.016], [0.17, bowl(0.17) - 0.015], [0.28, 0.088]], 18);
    for (let k = 1; k < rows.length; k++) { if (k === 3) dyed(b, 0.6); else b.use(SHELLAC, { vary: 0, snow: 0.6 }); b.lathe([[rows[k], bowl(rows[k])], [rows[k - 1], bowl(rows[k - 1])]], 18); }
    metal(b, CHROME);
    b.lathe([[0.278, 0.086], [0.292, 0.094], [0.288, 0.108], [0.274, 0.1]], 18);
    for (let k = 0; k < 3; k++) b.turn(((k + 0.5) * TAU) / 3, () => b.tube([[0, bowl(0.2), 0.2], [0, 0.23, 0.01]], 0.0065, 3));
    lit(b, '#ff6a4a', 3);
    b.move(0, 0.245, 0, () => b.ball(0.026, 0.026, 0.026, { detail: 1 }));
  })));
});
/** Une fusée du lance-missiles, debout sur son anneau. */
function missile(b: Builder, s: number): void {
  b.size(s, s, s, () => {
    b.use('#4a4d55', { snow: 0.3 }).lathe([[0.085, -0.005], [0.085, 0.02], [0.05, 0.022]], 9);
    dyed(b).lathe([[0.028, 0.04], [0.044, 0.1], [0.0505, 0.15]], 10);
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[0.0505, 0.15], [0.052, 0.195]], 10);
    dyed(b).lathe([[0.052, 0.195], [0.0505, 0.245]], 10);
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[0.0505, 0.245], [0.045, 0.295]], 10);
    metal(b, MUSTARD);
    b.lathe([[0.045, 0.295], [0.034, 0.345], [0.018, 0.388], [0.006, 0.42], [0, 0.434]], 10);
    for (let k = 0; k < 4; k++) b.turn(((k + 0.5) / 4) * TAU, () => b.use(MUSTARD, { vary: 0, snow: 0.3 }).turn(-Math.PI / 2, () => b.slab([[0.026, 0.045], [0.07, 0.0], [0.082, 0.0], [0.082, 0.055], [0.046, 0.115]], 0.01)));
  });
}
/** Le lance-missiles que l'on finit : la caisse sur ses chenilles, la bulle, la rampe encore vide. */
function crawler(b: Builder): void {
  const paint = '#8fd0c0';
  both((s) => {
    b.move(s * 0.215, 0, 0, () => b.turn(-Math.PI / 2, () => b.use('#3b3c42', { vary: 0.02, snow: 0.2 }).slab([[-0.3, 0], [0.3, 0], [0.38, 0.05], [0.39, 0.11], [0.33, 0.175], [-0.33, 0.175], [-0.39, 0.11], [-0.38, 0.05]], 0.1)));
    for (const z of [-0.28, -0.095, 0.095, 0.28]) b.move(s * 0.262, 0.08, z, () => b.roll(-s * Math.PI / 2, () => { b.use(SHELLAC, { vary: 0, snow: 0.2 }).lathe([[0.062, 0], [0.058, 0.02], [0.036, 0.022]], 9); dyed(b).lathe([[0.038, 0.02], [0, 0.034]], 7); }));
    b.use(paint, { vary: 0, snow: 0.5 });
    b.move(s * 0.215, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[-0.36, 0.185], [0.36, 0.185], [0.43, 0.12], [0.46, 0.13], [0.38, 0.225], [-0.38, 0.225], [-0.46, 0.13], [-0.43, 0.12]], 0.14)));
  });
  b.use(paint, { vary: 0, snow: 0.5 });
  loft(b, oblong(0.33, 0.86, 0.12, 3), [[-0.05, 0.08], [0, 0.15], [0, 0.24], [-0.035, 0.3], [-0.08, 0.32]]);
  metal(b, CHROME);
  b.tube([[-0.16, 0.13, 0.41], [-0.08, 0.125, 0.455], [0.08, 0.125, 0.455], [0.16, 0.13, 0.41]], 0.018, 5);
  for (let k = 0; k < 3; k++) b.move(0, 0.17 + k * 0.026, 0.43 - k * 0.003, () => b.box(0.11, 0.012, 0.02, { bevel: 0, middle: true }));
  both((s) => b.move(s * 0.1, 0.235, 0.4, () => b.pitch(Math.PI / 2, () => { metal(b, CHROME); b.lathe([[0.026, -0.04], [0.046, 0], [0.044, 0.018]], 9); lit(b, '#fff2c0', 3); b.lathe([[0.042, 0.016], [0, 0.03]], 9); })));
  metal(b, CHROME);
  b.move(0, 0.3, 0.2, () => b.lathe([[0.115, 0], [0.118, 0.016], [0.1, 0.03]], 12));
  b.use('#4d8fae', { glow: 1, snow: 0.1, vary: 0 }).move(0, 0.31, 0.2, () => b.ball(0.102, 0.098, 0.102, { detail: 1 }));
  dyed(b).move(0, 0.31, -0.14, () => b.lathe([[0.16, 0], [0.155, 0.04], [0.12, 0.06], [0, 0.066]], 14));
  both((s) => b.use(SHELLAC, { vary: 0, snow: 0.4 }).move(s * 0.13, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[-0.27, 0.33], [-0.02, 0.33], [-0.1, 0.44], [-0.24, 0.48]], 0.028))));
  for (const x of [-0.07, 0.07]) b.use('#4a4d55', { snow: 0.2 }).move(x, 0.44, -0.12, () => b.pitch(-0.35, () => b.box(0.04, 0.03, 0.42, { bevel: 0, middle: true })));
}
/** Ce que l'on assemble devant : le lance-missiles, trois fusées qui attendent leur tour. */
const pad5: Draw = (b) => {
  b.move(-0.34, 0.03, 0.4, () => b.turn(0.72, () => b.size(0.72, 0.72, 0.72, () => crawler(b))));
  for (const [x, z, s] of [[0.34, 0.52, 0.92], [0.5, 0.42, 0.92], [0.49, 0.6, 0.92]]) b.move(x, 0.035, z, () => missile(b, s));
};
const silo = (o: Silo): Pick<Craft, 'walls' | 'roof' | 'trade'> => ({ ...silos(o), trade: together(gantry5(o), dish5(o), pad5) });
/** Des quartiers peints, deux tons tour à tour, le rang du haut à la couleur du joueur. */
const gores = (b: Builder, dome: Spot, n: number, tones: readonly string[], skin: Skin = {}): void => strip(b, dome, n * 2, 4, (i, j) => (j === 3 ? dyed(b, 0.7) : b.use(tones[Math.floor(i / 2) % tones.length], { vary: 0.012, snow: 0.8, ...skin })));

const missiles: Craft = {
  seed: 9015,
  base: (b) => plaza(b, YARD, TERRAZZO, '#93b24d', 6, 0.84),
  ...silo({ hull: (b, dome, great) => gores(b, dome, great ? 12 : 8, great ? [MINT, SHELLAC] : ['#f2a98a', SHELLAC]), lip: SHELLAC, frame: MUSTARD, lid: MINT, foot: '#cbbd9f' }),
  decor(b) {
    agave(b, 0.8, 0.02, 0.22, 0.14);
    agave(b, -0.83, 0.02, 0.06, 0.12, 9);
    shrub(b, 0.1, 0.05, 0.84, 0.05, 9, '#6b9f49', '#c6de84');
    shrub(b, -0.02, 0.04, 0.85, 0.036, 7, '#6b9f49', '#c6de84');
  },
};

/** La forêt : la grande coupole sous des bardeaux de cèdre, la petite sous l'herbe et les champignons, une tour de séquoia. */
const REDWOOD = '#a5583a';
const forestMissiles: Craft = {
  ...missiles,
  base(b) {
    glade(b, '#a58a62', { ferns: [0.06, 0.22, 0.78, 0.9], caps: [0.13, 0.98], moss: 7 });
    slabs(b, [[-0.06, 0.66, 0.09], [0.1, 0.72, 0.075], [0.02, 0.8, 0.06], [0.14, 0.58, 0.07]], ['#d9cbb0', '#cbbd9f'], 0.026);
  },
  ...silo({
    hull(b, dome, great) {
      if (great) return tiles(b, dome, { rows: 5, wide: 0.15, thick: 0.026, closed: true, paint: (row) => (row === 4 ? team(b, 0) : row === 3 ? cream(b, 0) : b.use(pick(b, ['#7a5a44', '#8a684f', '#6b4d3a', '#9a7558']), { vary: 0.06, snow: 1 })) });
      gores(b, dome, 8, ['#5f8f3c', '#6f9f45'], { vary: 0.06 });
      for (let k = 0; k < 16; k++) { const [u, v] = [k * 0.618, 0.2 + ((k * 0.37) % 1) * 0.5]; sprig(b, over(dome, u, v, -0.005), 0.08, 0.026, ['#7fae4b', '#a4c95a']); }
      for (const [u, v, s] of [[0.86, 0.45, 1.7], [0.93, 0.3, 1.1], [0.2, 0.5, 1.4]]) cap(b, over(dome, u, v, -0.01), s, '#e2674a');
    },
    lip: SHELLAC, frame: REDWOOD, lid: '#c98f58', foot: '#8f8b7e', bay: 0.044,
  }),
  decor(b) {
    pine(b, -0.755, -0.02, 0.24, 1.0, 0.165, 3);
    pine(b, -0.17, -0.75, 0.5, 1.7, 0.19, 4);
    cap(b, [0.73, 0.02, 0.29], 2.1, '#e2674a');
    cap(b, [0.82, 0.02, 0.17], 1.3, '#e2674a');
  },
};

/** Le marais : des boudins gonflés, rose, crème et citron, au milieu d'un bassin turquoise. */
const marshMissiles: Craft = {
  ...missiles,
  base(b) {
    basin(b, 5);
    staging(b, 0.8, ['#c98f58', '#bb8149', '#d59d68'], SHELLAC, 12);
    reeds(b, [0.32, 0.72], [0.02, 0.1, 0.24, 0.44, 0.62, 0.9], '#ffd0dc');
  },
  ...lifted(DECK - 0.03, {
    ...silo({
      hull(b, dome, great) {
        const n = 5;
        for (let k = 0; k < n; k++) {
          const at = (f: number, puff: number): Flat => { const p = over(dome, 0, (k + f) / n, puff); return [p[2], p[1]]; };
          if (k === n - 1) dyed(b, 0.7); else b.use((great ? ['#f3b6b0', SHELLAC, '#f3b6b0', SHELLAC] : ['#f6dc8f', SHELLAC, '#f6dc8f', SHELLAC])[k], { vary: 0.01, snow: 0.8 });
          b.lathe([at(0, 0), at(0.2, 0.024), at(0.5, 0.034), at(0.8, 0.024), at(1, 0)], great ? 20 : 14);
        }
      },
      lip: SHELLAC, frame: '#f3b6b0', lid: '#f6dc8f', foot: '#fbf1dd', bay: 0.044,
    }),
    decor(b) {
      heron(b, [0.74, 0.03, 0.2], 1.3, ['#ff9db4', '#f27d9b', '#ffb7c6']);
      heron(b, [0.7, 0.03, 0.34], 1.0, ['#ffb0c2', '#f48ca6', '#ffc4d0']);
      b.move(-0.02, 0.04, 0.74, () => { dyed(b); b.lathe([[0.05, 0.0], [0.09, 0.0], [0.105, 0.026], [0.09, 0.05], [0.05, 0.05], [0.036, 0.026], [0.05, 0]], 12); });
    },
  }),
};

/** La montagne : du béton brut nervuré, des éboulis au pied, la neige sur les épaules, deux aiguilles derrière. */
const CONCRETE = ['#e6e1d6', '#d6d0c3'] as const;
const mountainMissiles: Craft = {
  ...missiles,
  base(b) {
    ledge(b, '#c3bfb4', STONES, [0.3, 0.95]);
    crag(b, -0.16, -0.76, 0.2, 1.1);
    crag(b, -0.8, -0.06, 0.12, 0.42);
  },
  ...lifted(LEDGE - 0.03, {
    ...silo({
      hull(b, dome, great) {
        gores(b, dome, great ? 10 : 7, CONCRETE);
        for (let k = 0; k < (great ? 10 : 7); k++) { const u = k / (great ? 10 : 7) + 0.05; b.use('#c5beb0', { vary: 0.03, snow: 0.8 }); for (let j = 0; j < 3; j++) bar(b, over(dome, u, j / 4, 0.004), over(dome, u, (j + 1) / 4, 0.004), 0.034, 0.034); }
        b.use(SNOW, { vary: 0.01, snow: 1 });
        for (const [u, v, r] of great ? [[0.62, 0.62, 0.12], [0.8, 0.55, 0.1], [0.2, 0.6, 0.09]] : [[0.6, 0.5, 0.1], [0.86, 0.6, 0.075]]) patch(b, dome, u, v, r, 0.045);
        for (let k = 0; k < (great ? 9 : 5); k++) { const p = dome((k + 0.6) / (great ? 9 : 5), 0); rock(b, p[0] * 1.07, 0.02, p[2] * 1.07, 0.05 + b.random() * 0.03, pick(b, STONES)); }
      },
      lip: SHELLAC, frame: LARCH[0], lid: '#9fc4d6', foot: '#a7a198', bay: 0.028,
    }),
    decor(b) {
      drift(b, [0.74, 0.03, 0.2], 0.12, 0.05);
      drift(b, [0.02, 0.03, 0.8], 0.09, 0.03);
      pine(b, 0.8, 0.1, 0.2, 0.62, 0.11, 2);
    },
  }),
};

/** Le volcan : la fusée sort d'un vrai cratère, la lave coule sur ses flancs ; corail, pêche et lilas autour. */
const CRUST = ['#5c5058', '#685a62', '#51464e'] as const;
const volcanoMissiles: Craft = {
  ...missiles,
  base(b) {
    cinders(b, '#c98a76', '#6d5a60', 10);
    crack(b, [[0.3, 0.2], [0.2, 0.36], [0.24, 0.54], [0.1, 0.7], [0.12, 0.88]], 0.07, 0.05, ['#ff7a3a', '#ffd06a']);
  },
  ...silo({
    hull(b, dome, great) {
      if (!great) return gores(b, dome, 8, ['#ff9a7a', '#ffd0a8']);
      // Des coulées, entre des côtes de croûte noire.
      const n = 12;
      const rough = Array.from({ length: n * 4 }, () => b.random() * 0.03);
      const cone: Spot = (u, v) => over(dome, u, v, v > 0.98 ? 0 : 0.012 + rough[(Math.round(u * n) % n) * 4 + Math.min(3, Math.round(v * 3))]);
      strip(b, cone, n, 3, (i, j) => b.use(CRUST[(i * 2 + j) % 3], { vary: 0.08, snow: 0.6 }));
      for (const [u, end, w] of [[0.8, 0.1, 0.022], [0.9, 0.62, 0.016], [0.17, 0.3, 0.02], [0.3, 0.05, 0.022], [0.55, 0.3, 0.02]]) {
        const path = (v: number): number => u + Math.sin(v * 7) * 0.012;
        for (const [half, lift, hue] of [[w, 0.034, '#ff7a3a'], [w * 0.4, 0.037, '#ffd06a']] as const) { lit(b, hue); strip(b, (p, q) => { const v = lerp(end, 1, q); return over(dome, path(v) + (p - 0.5) * 2 * half * (0.6 + 0.4 * q), v, lift); }, 1, 4); }
      }
    },
    lip: '#ff9a7a', frame: '#c9b3e6', lid: '#c9b3e6', foot: '#5c5058', bay: 0.056,
  }),
  decor(b) {
    for (const [x, z, h, r] of [[-0.86, -0.02, 0.32, 0.08], [-0.82, 0.12, 0.16, 0.07], [0.78, 0.16, 0.24, 0.075]]) column(b, x, z, h, r);
    recast(b, graded('#8a3f4a', '#ffb08a'), () => { agave(b, 0.74, 0.02, 0.36, 0.13); agave(b, -0.12, 0.02, 0.8, 0.1, 9); });
  },
};

/** La côte : des coupoles blanches comme un paquebot, leur bande marine, leurs hublots et leur bastingage. */
const coastMissiles: Craft = {
  ...missiles,
  base: (b) => beach(b, '#efe4cc'),
  ...silo({
    hull(b, dome, great) {
      strip(b, dome, great ? 22 : 16, 4, (i, j) => (j === 3 ? dyed(b, 0.7) : b.use(j === 0 ? NAVY : great || i % 4 < 2 ? '#fdfaf2' : FOAM, { vary: 0.01, snow: 0.8 })));
      const n = great ? 14 : 8;
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        if (great && (u < 0.15 || u > 0.85)) continue;
        upright(b, over(dome, u, 0.42, 0), over(dome, u, 0.42, 1), () => { b.use('#e8c05a', { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.046, -0.01], [0.046, 0.012], [0.032, 0.016]], 9); b.use(k % 3 ? SEA : LAMP, { glow: k % 3 ? 1 : 3, snow: 0, vary: 0 }).lathe([[0.034, 0.0125], [0, 0.016]], 9); });
      }
      if (!great) return;
      metal(b, CHROME);
      const rail = (u: number, lift: number): Vec3 => { const p = over(dome, u, 0.72, 0.01); return [p[0], p[1] + lift, p[2]]; };
      b.tube(seq(24).map((u) => rail(u, 0.085)), 0.0075, 4);
      for (let k = 0; k < 12; k++) b.tube([rail(k / 12, 0), rail(k / 12, 0.085)], 0.006, 3);
    },
    lip: '#fdfaf2', frame: FOAM, lid: NAVY, foot: '#e0cfa6',
  }),
  decor(b) {
    // Le ballon de plage, oublié là.
    b.move(0.72, 0.12, 0.34, () => b.roll(0.5, () => { for (let k = 0; k < 8; k++) { if (k % 2) dyed(b); else b.use(SHELLAC, { vary: 0, snow: 0.3 }); strip(b, (u, v) => { const a = (v - 0.5) * Math.PI; return polar((k + u) / 8, Math.cos(a) * 0.095, Math.sin(a) * 0.095); }, 2, 5); } }));
    scallop(b, [-0.84, 0.08, 0.02], 0.13, -0.9, SHELLS[0]);
    gull(b, [SMALL.x + 0.02, 0.42, SMALL.z + 0.27], 0.3, 1.1);
    coil(b, [-0.1, 0.03, 0.78], 0.07, 3);
  },
};

// ================================================= 6 : le berceau du colosse

/** Le berceau change de matière avec le terrain ; le marcheur que l'on y monte reste le même partout. */
interface Cradle {
  /** Un os de bras, de `from` à `to`, plus gros au départ. */
  bone: (b: Builder, from: Vec3, to: Vec3, r: number) => void;
  /** Une articulation. */
  joint: (b: Builder, p: Vec3, r: number) => void;
  /** Les fils de lumière et le cercle au sol. */
  light: string;
  /** Le grand anneau et ce qui y pousse. */
  ring: Draw;
  prism?: Draw;
}
const GLEAM = '#6ff2ff';
const gold = (b: Builder): void => metal(b, GOLD);
/** Le marcheur : le milieu de son corps, ses demi-axes. */
const TORSO = { y: 0.74, rx: 0.3, ry: 0.25, rz: 0.32 } as const;
const hull6 = (grow = 1): Spot => (u, v) => { const [a, h] = [u * TAU, (v * Math.PI) / 2]; return [Math.sin(a) * Math.cos(h) * TORSO.rx * grow, TORSO.y + Math.sin(h) * TORSO.ry * grow, Math.cos(a) * Math.cos(h) * TORSO.rz * grow]; };
/** Une patte : habillée de céramique, ou réduite à ses os de laiton. */
function leg6(b: Builder, sx: number, sz: number, dressed: boolean): void {
  const hip: Vec3 = [sx * 0.23, TORSO.y - 0.1, sz * 0.2];
  const knee: Vec3 = [sx * 0.31, 0.39, sz * 0.25 + 0.015];
  const heel: Vec3 = [sx * 0.31, 0.06, sz * 0.25];
  gold(b);
  b.move(...hip, () => b.ball(0.084, 0.084, 0.084, { detail: dressed && sz < 0 ? 0 : 1 }));
  b.move(...knee, () => b.ball(0.052, 0.052, 0.058, { detail: dressed ? 0 : 1 }));
  b.move(heel[0], 0.05, heel[2], () => {
    ceramic(b);
    b.lathe([[0.106, 0], [0.122, 0.022], [0.11, 0.055], [0.073, 0.09], [0.042, 0.1]], 10);
    for (const a of [-0.6, 0, 0.6]) dyed(b).move(Math.sin(a) * 0.104, 0.027, Math.cos(a) * 0.104, () => b.ball(0.036, 0.032, 0.034, { detail: 0 }));
  });
  if (dressed) {
    ceramic(b);
    upright(b, knee, hip, () => void b.lathe([[0.04, 0.0], [0.073, 0.05], [0.1, 0.15], [0.094, 0.23], [0.044, 0.29]], 10));
    dyed(b).move(knee[0] + sx * 0.012, knee[1] + 0.014, knee[2] + 0.034, () => b.ball(0.054, 0.067, 0.038, { detail: 1 }));
    b.move(heel[0], 0.05, heel[2], () => {
      ceramic(b);
      b.lathe([[0.055, 0.11], [0.094, 0.14], [0.086, 0.205], [0.057, 0.3], [0.036, 0.35]], 10);
      lit(b, GLEAM);
      b.lathe([[0.0935, 0.148], [0.098, 0.158], [0.092, 0.168]], 10);
    });
    return;
  }
  gold(b);
  both((s) => b.tube([[hip[0] + s * 0.03, hip[1], hip[2]], [knee[0] + s * 0.024, knee[1], knee[2]]], [0.02, 0.016], 5));
  b.tube([[knee[0], knee[1], knee[2]], [heel[0], 0.13, heel[2]]], [0.03, 0.022], 6);
  lit(b, GLEAM);
  b.tube([along(hip, knee, 0.12), along(hip, knee, 0.9)], 0.011, 4);
  for (const f of [0.35, 0.65]) b.move(knee[0], lerp(knee[1], 0.13, f), knee[2], () => b.lathe([[0.03, -0.012], [0.042, 0], [0.03, 0.012]], 8));
}
/** Une écaille de carapace, à la couleur du joueur, son bas clair. */
const scale6 = (b: Builder, skin: Spot, u: number, low: number): void => cloth(b, (p, q) => skin(u + (p - 0.5) * 0.186 * (1 - q ** 5 * 0.2), lerp(low, 0.93, q ** 0.9)), 4, 4, (_, j) => (j === 0 ? ceramic(b) : dyed(b, 0.5)), 0.014);
/** Le marcheur à demi monté : un côté fini, l'autre ouvert sur ses côtes et son cœur. */
const walker: Draw = (b) => {
  leg6(b, -1, 1, true);
  leg6(b, -1, -1, true);
  leg6(b, 1, 1, false);
  leg6(b, 1, -1, false);
  const { y, rx, rz } = TORSO;
  ceramic(b);
  b.move(0, y, 0, () => b.size(1, 0.8, 1, () => b.lathe([[0, -0.27], [0.13, -0.25], [0.23, -0.17], [0.285, -0.06], [0.285, 0]], 16)));
  b.use('#26343f', { glow: 1, snow: 0, vary: 0 }).move(0, y, 0, () => b.lathe([[0.284, -0.002], [0, 0]], 16));
  const belt = (out: number): Vec3[] => seq(15).map((f): Vec3 => { const a = lerp(0.09, 0.91, f) * TAU; return [Math.sin(a) * (rx + out), y, Math.cos(a) * (rz + out)]; });
  gold(b);
  b.tube(belt(-0.012), 0.023, 5);
  lit(b, GLEAM);
  b.tube(belt(0.009), 0.0085, 3);
  // Les côtes, le cœur de lumière.
  const rib = hull6(0.94);
  gold(b);
  for (let k = 0; k < 9; k++) b.tube(seq(4).map((v) => rib((k + 0.5) / 9, v)), [0.016, 0.015, 0.014, 0.012, 0.01], 4);
  b.move(0, y + TORSO.ry - 0.03, 0, () => b.lathe([[0.07, 0], [0.082, 0.014], [0.082, 0.034], [0.05, 0.046], [0, 0.046]], 10));
  lit(b, GLEAM);
  b.move(0, y + 0.1, 0, () => b.ball(0.125, 0.115, 0.125, { detail: 1 }));
  for (const [u, low] of [[0, 0.56], [0.8, 0.13], [0.6, 0.13]]) scale6(b, hull6(), u, low);
  // L'œil au fond de son orbite, déjà allumé.
  b.move(0, y + 0.02, 0.215, () => b.pitch(Math.PI / 2 - 0.2, () => {
    ceramic(b);
    b.lathe([[0.137, -0.06], [0.16, 0.02], [0.152, 0.058], [0.127, 0.066]], 16);
    b.use('#26343f', { glow: 1, snow: 0, vary: 0 }).lathe([[0.129, 0.062], [0.098, 0.046], [0, 0.044]], 16);
    gold(b);
    b.lathe([[0.077, 0.046], [0.09, 0.058], [0.088, 0.072], [0.072, 0.078]], 14);
    lit(b, GLEAM);
    b.lathe([[0.076, 0.064], [0.062, 0.092], [0.036, 0.108], [0, 0.114]], 12);
    lit(b, '#ffffff');
    b.move(0.028, 0.104, -0.028, () => b.ball(0.02, 0.013, 0.02, { detail: 0 }));
  }));
};
/** Les quatre bras : leur angle, leur coude, leur poignet, et le point qu'ils soudent. */
const ARMS: ReadonlyArray<{ u: number; elbow: Flat; wrist: Flat; aim: Vec3 }> = [
  { u: 0.14, elbow: [0.93, 0.78], wrist: [0.62, 1.12], aim: [0.2, 0.84, 0.16] },
  { u: 0.37, elbow: [0.92, 1.12], wrist: [0.5, 1.42], aim: [0.17, 0.92, -0.14] },
  { u: 0.63, elbow: [0.92, 1.12], wrist: [0.5, 1.42], aim: [-0.17, 0.96, -0.12] },
  { u: 0.86, elbow: [0.93, 0.78], wrist: [0.62, 1.1], aim: [-0.21, 0.86, 0.17] },
];
const arms6 = (o: Cradle): Draw => (b) => {
  for (const [k, { u, elbow, wrist, aim }] of ARMS.entries()) {
    const [foot, bend6, hand] = [polar(u, 0.82, 0.18), polar(u, ...elbow), polar(u, ...wrist)];
    o.joint(b, foot, 0.1);
    o.bone(b, foot, bend6, 0.082);
    o.joint(b, bend6, 0.074);
    o.bone(b, bend6, hand, 0.062);
    o.joint(b, hand, 0.05);
    // Le collier du joueur, au milieu du bras.
    upright(b, along(foot, bend6, 0.52), bend6, () => { dyed(b).lathe([[0.066, -0.05], [0.083, -0.045], [0.081, 0.045], [0.062, 0.05]], 10); });
    // Trois griffes autour du fil, qui descend jusqu'à la carapace.
    const tip = along(hand, aim, 0.32);
    upright(b, hand, aim, () => {
      gold(b);
      const l = size(sub(tip, hand));
      for (let q = 0; q < 3; q++) b.turn((q / 3) * TAU, () => limb(b, [[0, 0.02, 0.02], [0, l * 0.5, 0.06], [0, l, 0.028]], [0.018, 0.015, 0.006], 4, [1, 0, 0]));
      lit(b, o.light);
      b.move(0, l * 0.62, 0, () => b.ball(0.026, 0.026, 0.026, { detail: 0 }));
    });
    lit(b, o.light);
    b.tube([along(hand, aim, 0.25), aim], 0.0095, 4);
    b.tube([along(hand, aim, 0.25), [aim[0] * 0.55, aim[1] + 0.05, aim[2] * 0.3]], 0.006, 3);
    // Le premier tient encore son écaille.
    if (k === 0) b.move(0.13, 0.1, 0.07, () => scale6(b, hull6(1.04), 0.2, 0.13));
  }
};
/** Un cristal allongé, à pans vifs. */
const crystal = (b: Builder, h: number, r: number, color: string, glow: 1 | 2 | 3): void => { b.use(color, { glow, vary: 0.12, snow: 0 }).lathe([[0, -h * 0.55], [r, -h * 0.08], [r * 0.9, h * 0.1], [0, h * 0.45]], 5, { smooth: false }); };
/** Le prisme suspendu, dans son anneau à la couleur du joueur. */
const prism6 = (o: Cradle): Draw => (b) => b.move(0, 1.62, 0, () => {
  (o.prism ?? ((c) => crystal(c, 0.5, 0.105, GLEAM, 2)))(b);
  gold(b);
  for (let k = 0; k < 3; k++) b.turn(((k + 0.5) / 3) * TAU, () => limb(b, [[0, 0.02, 0.29], [0, -0.04, 0.2], [0, -0.03, 0.115]], [0.012, 0.014, 0.008], 4, [1, 0, 0]));
  b.roll(0.08, () => halo(b, 0.32, 0.055, 20));
});
/** Le canon du marcheur, couché devant sur ses deux berceaux. */
const gun6: Draw = (b) => {
  const [y, z] = [0.21, 0.6];
  for (const x of [-0.26, 0.05]) { ceramic(b); b.move(x, 0.02, z, () => { b.box(0.08, 0.1, 0.16, { bevel: 0.015 }); gold(b); both((s) => bar(b, [0, 0.1, s * 0.03], [0, 0.19, s * 0.085], 0.05, 0.018, [1, 0, 0])); }); }
  b.move(-0.1, y, z, () => b.roll(-Math.PI / 2, () => {
    ceramic(b);
    b.lathe([[0, -0.29], [0.052, -0.285], [0.074, -0.24], [0.077, -0.18]], 12);
    lit(b, GLEAM);
    b.lathe([[0.064, -0.182], [0.064, -0.114]], 12);
    gold(b);
    for (const q of [-0.184, -0.154, -0.124]) b.lathe([[0.062, q], [0.08, q + 0.004], [0.08, q + 0.012], [0.062, q + 0.016]], 12);
    ceramic(b);
    b.lathe([[0.075, -0.114], [0.077, -0.02], [0.065, 0.1]], 12);
    dyed(b).lathe([[0.065, 0.1], [0.072, 0.106], [0.062, 0.186], [0.052, 0.19]], 12);
    ceramic(b);
    b.lathe([[0.052, 0.186], [0.04, 0.28], [0.036, 0.42], [0.055, 0.47], [0.046, 0.49], [0, 0.49]], 10);
  }));
};
/** Les cercles de lumière au sol, autour du marcheur. */
const glows = (b: Builder, light: string, inlay: string): void => {
  for (const [r, w, on] of [[0.52, 0.03, true], [0.62, 0.018, false], [0.2, 0.024, true]] as const) {
    if (on) lit(b, light, 3);
    else b.use(inlay, { glow: 1, vary: 0, snow: 0.3 });
    strip(b, bend(r + w, 0.048, r, 0.048, 0, 1), 28);
  }
};
/** L'anneau de céramique et de laiton, sa rigole garnie, ouvert sur un cercle de lumière. */
const socle = (o: { skin: (b: Builder) => void; trim: (b: Builder) => void; light: string; floor: string; inlay: string; fill?: (b: Builder) => void }): Draw => (b) => {
  o.skin(b);
  b.lathe([[0.93, -0.2], [0.93, 0.08], [0.905, 0.15], [0.875, 0.16]], 32);
  b.lathe([[0.77, 0.16], [0.745, 0.145], [0.735, 0.03]], 32);
  o.trim(b);
  b.lathe([[0.935, 0.05], [0.95, 0.06], [0.95, 0.085], [0.932, 0.095]], 32);
  (o.fill ?? ((c) => void c.use('#7a5a3d', { snow: 0.8 })))(b);
  b.lathe([[0.88, 0.14], [0.765, 0.145]], 28);
  rings(b, [[0, 0.04, o.floor], [0.42, 0.04, o.floor], [0.8, 0.036, mix(o.floor, '#ffffff', 0.2)]]);
  glows(b, o.light, o.inlay);
};
/** Des touffes entre les bras, là où l'anneau est planté. */
const planted = (n: number, plant: (p: Vec3, k: number) => void): void => { for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; if (ARMS.every((a) => Math.abs(a.u - u) > 0.035)) plant(polar(u, 0.822, 0.15), k); } };
const cradle = (o: Cradle): Pick<Craft, 'walls' | 'roof' | 'trade' | 'decor'> => ({ walls: o.ring, roof: together(arms6(o), prism6(o)), trade: walker, decor: gun6 });
/** Un os galbé, de la matière que l'on veut. */
const bone6 = (skin: (b: Builder) => void): Cradle['bone'] => (b, from, to, r) => upright(b, from, to, () => { const l = size(sub(to, from)); skin(b); b.lathe([[r * 0.5, 0.03], [r, l * 0.16], [r * 0.92, l * 0.5], [r * 0.6, l * 0.9], [r * 0.4, l]], 10); });
const joint6 = (skin: (b: Builder) => void): Cradle['joint'] => (b, p, r) => { skin(b); b.move(...p, () => b.ball(r, r, r, { detail: r > 0.06 ? 1 : 0 })); };

const PLAIN6: Cradle = {
  bone: bone6((b) => ceramic(b)), joint: joint6(gold), light: '#7ff0dc',
  ring: together(socle({ skin: (b) => ceramic(b), trim: gold, light: '#7ff0dc', floor: '#ede3d3', inlay: GOLD }), (b) => planted(20, ([x, y, z], k) => shrub(b, x, y + 0.02, z, 0.056 + b.random() * 0.012, 5, k % 3 ? '#6b9f49' : '#86a86a', k % 3 ? '#b7d866' : '#d9e8b0'))),
};
const colossi: Craft = {
  seed: 9016,
  base: (b) => rings(b, [[0, 0.02, '#ede3d3'], [0.9, 0.02, '#ede3d3'], [0.97, 0.012, '#8fb552'], [1.03, -0.03, '#74903f'], [1.015, -0.3, '#7c5f40']]),
  ...cradle(PLAIN6),
};

// La forêt : trois racines vivantes tressées en anneau, des branches pour bras, des chapeaux qui luisent.
const LIVING = ['#a27a52', '#916a45', '#b38a5f'] as const;
const LILAC = '#c9a6f5';
const forestColossi: Craft = {
  seed: 9026,
  base: (b) => glade(b, '#6b5a3c', { ferns: [0.27, 0.73], caps: [], moss: 7 }),
  ...cradle({
    light: '#8ff5cf',
    joint: (b, p, r) => { b.use(LIVING[1], { vary: 0.06, snow: 0.6 }).move(...p, () => b.ball(r, r * 0.92, r, { detail: r > 0.06 ? 1 : 0, rough: 0.12 })); if (r > 0.09) { gold(b); b.move(...p, () => b.lathe([[r * 0.9, 0.05], [r * 1.02, 0.062], [r * 0.86, 0.08]], 10)); } },
    bone: (b, from, to, r) => {
      const out = unit([from[0] + to[0], 0, from[2] + to[2]]);
      const at = (f: number, w: number): Vec3 => { const [p, q] = [along(from, to, f), w * (r > 0.07 ? 0.25 : 1)]; return [p[0] + out[0] * q, p[1], p[2] + out[2] * q]; };
      b.use(LIVING[r > 0.07 ? 0 : 2], { vary: 0.06, snow: 0.6 }).tube([at(0, 0), at(0.33, 0.035), at(0.68, 0.03), at(1, 0)], [r * 1.05, r * 0.82, r * 0.68, r * 0.55], 7);
      const twig = at(0.7, 0.03);
      b.tube([twig, [twig[0] + out[0] * 0.05, twig[1] + 0.1, twig[2] + out[2] * 0.05]], [r * 0.36, 0.008], 4);
      if (r > 0.07) for (const [q, h, s] of [[0.012, 0.1, 0.089], [-0.05, 0.2, 0.07]]) shrub(b, twig[0] + out[0] * q, twig[1] + h, twig[2] + out[2] * q, s, 13);
    },
    ring: (b) => {
      rings(b, [[0, 0.045, '#8a9a52'], [0.5, 0.045, '#7f9148'], [0.82, 0.04, '#6d7f3e']]);
      for (let k = 0; k < 3; k++) {
        const strand = (f: number): Vec3 => { const w = (f * 5 + k / 3) * TAU; return polar(f, 0.835 + Math.cos(w) * 0.052, 0.09 + Math.sin(w) * 0.055); };
        b.use(LIVING[k], { vary: 0.05, snow: 0.7 }).tube(seq(32).map(strand), 0.052, 5);
      }
      glows(b, '#8ff5cf', '#d9c58a');
      planted(13, (p, k) => { if (k % 3 !== 1) cap(b, [p[0], 0.15, p[2]], 1.6 + (k % 2) * 0.6, LILAC, 3); else sprig(b, [p[0], 0.12, p[2]], 0.13, 0.05, MOSS); });
    },
    prism: (b) => crystal(b, 0.5, 0.105, LILAC, 2),
  }),
};

// Le marais : le berceau s'ouvre comme un lotus, sur son eau claire.
const CELADON = ['#a9d6b4', '#bfe2c2', '#97c9a8'] as const;
const ROSE = '#f4c3cd';
const marshColossi: Craft = {
  seed: 9036,
  base: (b) => { basin(b, 6); reeds(b, [0.24, 0.5, 0.77], [0.045, 0.3, 0.56, 0.7, 0.95], '#ffd9e4'); },
  ...cradle({
    light: '#7ff0dc',
    joint: (b, p, r) => {
      const wide = r > 0.09;
      b.use(ROSE, { vary: 0.03, snow: 0.6 }).move(...p, () => { b.ball(r * 0.94, r * 0.94, r * 0.94, { detail: r > 0.06 ? 1 : 0 }); });
      if (r > 0.06) for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; b.use(k % 2 ? '#ffe3e4' : ROSE, { vary: 0.03, snow: 0.6 }).blade([p[0] + Math.cos(a) * r * 0.75, p[1] - r * 0.4, p[2] + Math.sin(a) * r * 0.75], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], r * (wide ? 1.7 : 1.4), r * 0.95, [Math.cos(a), 0.2, Math.sin(a)], 1, 0); }
      if (wide) b.use(CELADON[2], { vary: 0.03, snow: 0.4 }).move(p[0], 0, p[2], () => b.lathe([[0.085, -0.1], [0.06, 0.05], [0.09, p[1] - 0.02]], 8));
    },
    bone: (b, from, to, r) => upright(b, from, to, () => {
      // Une tige à nœuds, comme un roseau.
      const l = size(sub(to, from));
      for (let k = 0; k < 3; k++) {
        const [y0, y1, q] = [(l * k) / 3, (l * (k + 1)) / 3, r * (0.86 - k * 0.13)];
        ceramic(b, CELADON[k]);
        b.lathe([[q, y0], [q * 0.76, (y0 + y1) / 2], [q * 0.94, y1]], 8);
      }
    }),
    ring: (b) => {
      rings(b, [[0, 0.045, CELADON[1]], [0.45, 0.045, '#cfeccf'], [0.755, 0.043, CELADON[0]], [0.775, 0.02, CELADON[2]]]);
      glows(b, '#7ff0dc', ROSE);
      for (const [row, n] of [[0, 14], [1, 14]] as const) for (let k = 0; k < n; k++) {
        const turn = (k + row * 0.5) / n;
        const leaf = petal(turn, 0.082, (v) => [lerp(0.71, row ? 0.965 : 0.86, v ** 0.8), 0.045 + (row ? 0.075 : 0.17) * v ** 1.5]);
        cloth(b, leaf, 2, 3, (_, j) => void ceramic(b, j === 2 ? (row ? '#f58fae' : '#f9b3c8') : j ? (row ? '#fbb9c9' : '#fde0e2') : CELADON[1]), 0.012);
      }
    },
    prism: (b) => { b.use('#c8f7ee', { glow: 2, vary: 0, snow: 0 }).lathe([[0, -0.17], [0.08, -0.14], [0.12, -0.06], [0.105, 0.03], [0.05, 0.14], [0, 0.27]], 12); lit(b, '#ffffff'); b.move(0.05, -0.02, 0.095, () => b.ball(0.026, 0.036, 0.014, { detail: 0 })); },
  }),
};

// La montagne : un anneau de granit d'où sortent des cristaux de glace.
const GRANITES = ['#b9bcc4', '#a7abb5', '#cdd0d6'] as const;
const ICE = ['#a6dcf0', '#c9eefa', '#7cc6e4'] as const;
const icicle = (b: Builder, foot: Vec3, tip: Vec3, r: number, k: number): void => upright(b, foot, tip, () => { const l = size(sub(tip, foot)); b.use(ICE[k % 3], { glow: 2, vary: 0.14, snow: 0.3 }).lathe([[r * 0.8, 0], [r, l * 0.62], [0, l]], 5, { smooth: false }); });
const mountainColossi: Craft = {
  seed: 9046,
  base: (b) => ledge(b, '#c9cbd0', ['#c3c6cd', '#b1b5be', '#d6d8dd', '#bfc0c4', '#a6aab4'], [0.02, 0.3, 0.5, 0.72]),
  ...lifted(LEDGE - 0.036, cradle({
    light: '#9fe8ff',
    joint: (b, p, r) => { b.use(ICE[r > 0.06 ? 2 : 0], { glow: 2, vary: 0.1, snow: 0.3 }).move(...p, () => b.ball(r, r, r, { detail: r > 0.06 ? 1 : 0, flat: true })); },
    bone: (b, from, to, r) => upright(b, from, to, () => {
      const l = size(sub(to, from));
      b.use(GRANITES[r > 0.07 ? 0 : 2], { vary: 0.05, snow: 0.8 }).lathe([[r * 0.6, 0.03], [r * 1.04, l * 0.17], [r * 0.88, l * 0.62], [r * 0.5, l * 0.95]], 7, { smooth: false });
      gold(b);
      b.lathe([[r * 0.9, l * 0.2], [r * 1.12, l * 0.22], [r * 1.08, l * 0.29], [r * 0.86, l * 0.31]], 7, { smooth: false });
    }),
    ring: (b) => {
      b.use(GRANITES[1], { vary: 0.03, snow: 0.6 }).lathe([[0.88, -0.02], [0.875, 0.12], [0.76, 0.13], [0.75, 0.03]], 24, { smooth: false });
      blocks(b, (u, v) => polar(u, 0.885 - v * 0.012, lerp(0, 0.13, v)), 1, 0.3, () => b.use(pick(b, GRANITES), { vary: 0.05, snow: 0.6 }), { depth: 0.022, closed: true });
      blocks(b, (u, v) => polar(u, 0.895 - v * 0.15, 0.13), 1, 0.3, () => b.use(pick(b, GRANITES), { vary: 0.05, snow: 1 }), { depth: 0.022, closed: true });
      glows(b, '#9fe8ff', GOLD);
      planted(12, ([x, , z], k) => { if (k % 3 === 1) drift(b, [x, 0.145, z], 0.1, 0.035); else for (let q = 0; q < 4; q++) { const a = q * 1.7 + k; icicle(b, [x + Math.sin(a) * 0.02, 0.1, z + Math.cos(a) * 0.02], [x * (1 + 0.05 * (q % 2)) + Math.sin(a) * 0.08, 0.36 - q * 0.05 + (k % 2) * 0.05, z * (1 + 0.05 * (q % 2)) + Math.cos(a) * 0.08], 0.034 - q * 0.004, q); } });
    },
    prism: (b) => { crystal(b, 0.52, 0.095, ICE[1], 2); for (let k = 0; k < 4; k++) b.turn((k / 4) * TAU, () => b.move(0, -0.03 + (k % 2) * 0.05, 0.085, () => b.pitch(0.3, () => crystal(b, 0.25, 0.042, ICE[2], 2)))); },
  })),
};

// Le volcan : l'onyx veiné d'or, et la lave qui tourne dans l'anneau.
const ONYX = ['#5b5060', '#766a7c', '#4b4251'] as const;
const onyx = (b: Builder, k = 0): void => void b.use(ONYX[k], { glow: 1, vary: 0.04, snow: 0.3 });
const FIRE = '#ffb54a';
const volcanoColossi: Craft = {
  seed: 9056,
  base: (b) => { cinders(b, '#8f5548', '#54474d', 9); for (const [u, h] of [[0.245, 0.3], [0.265, 0.2], [0.49, 0.26], [0.515, 0.36], [0.74, 0.22], [0.76, 0.32]]) { const [x, z] = at2(u, 0.955); column(b, x, z, h, 0.045); } },
  ...cradle({
    light: FIRE,
    joint: joint6(gold),
    bone: (b, from, to, r) => {
      bone6((c) => onyx(c, r > 0.07 ? 0 : 1))(b, from, to, r);
      // Deux veines d'or qui montent en tournant.
      upright(b, from, to, () => { const l = size(sub(to, from)); gold(b); for (const s of [0, 0.5]) b.tube(seq(5).map((f) => polar(s + f * 0.55, r * [0.88, 0.99, 0.95, 0.85, 0.7, 0.55][Math.round(f * 5)], l * lerp(0.1, 0.92, f))), 0.0085, 3); });
    },
    ring: (b) => {
      socle({ skin: (c) => onyx(c), trim: gold, light: FIRE, floor: '#6b5a64', inlay: GOLD, fill: (c) => lit(c, LAVA) })(b);
      for (let k = 0; k < 14; k++) { const u = (k + 0.3) / 14; lit(b, MOLTEN); strip(b, bend(0.845, 0.1475, 0.812, 0.1475, u, u + 0.034), 2); if (k % 2) rock(b, ...polar(u + 0.05, 0.83, 0.146), 0.026, BASALT[k % 4]); }
      gold(b);
      for (let k = 0; k < 9; k++) { const u = (k + 0.4) / 9; b.tube([polar(u, 0.932, -0.02), polar(u + 0.012, 0.936, 0.035), polar(u + 0.004, 0.914, 0.125), polar(u + 0.01, 0.88, 0.161)], 0.008, 3); }
    },
    prism: (b) => { crystal(b, 0.5, 0.105, FIRE, 2); for (let k = 0; k < 3; k++) b.turn(((k + 0.5) / 3) * TAU, () => b.move(0, 0.02, 0.1, () => b.pitch(0.35, () => crystal(b, 0.2, 0.034, '#ff8a3a', 2)))); },
  }),
};

// La côte : un anneau de nacre bordé de coquilles, des bras de corail, une perle.
const NACRES = ['#fbeee8', '#f7d8d4', '#e6def2'] as const;
const CORAL = '#f0897a';
const nacre6 = (b: Builder, k = 0): void => void b.use(NACRES[k % 3], { glow: 1, vary: 0.02, snow: 0.6 });
const coastColossi: Craft = {
  seed: 9066,
  base: (b) => beach(b),
  ...cradle({
    light: '#7ff0ee',
    joint: (b, p, r) => { nacre6(b, r > 0.09 ? 0 : 1); b.move(...p, () => b.ball(r * 1.04, r * 1.04, r * 1.04, { detail: r > 0.06 ? 1 : 0 })); },
    bone: (b, from, to, r) => {
      bone6((c) => void c.use(r > 0.07 ? CORAL : mix(CORAL, '#ffffff', 0.22), { vary: 0.03, snow: 0.5 }))(b, from, to, r);
      // Le corail bourgeonne.
      const [p, out] = [along(from, to, 0.72), unit([from[0] + to[0], 0, from[2] + to[2]])];
      if (r > 0.07) for (const [s, h] of [[0.07, 0.05], [0.04, 0.13]]) { const tip: Vec3 = [p[0] + out[0] * s * 1.2, p[1] + h, p[2] + out[2] * s * 1.2]; b.tube([p, tip], [r * 0.34, r * 0.26], 5); b.move(...tip, () => b.ball(r * 0.32, r * 0.32, r * 0.32, { detail: 0 })); }
    },
    ring: (b) => {
      socle({ skin: (c) => nacre6(c), trim: gold, light: '#7ff0ee', floor: '#f3e3cf', inlay: '#f0a99a', fill: (c) => void c.use('#55c9cf', { glow: 1, vary: 0.03, snow: 0 }) })(b);
      // Les coquilles dressées tout autour, en éventail.
      for (let k = 0; k < 12; k++) {
        const fan: Spot = (u, v) => { const a = lerp(-1.15, 1.15, u); const q = lerp(0.03, 0.2, v) * (1 - 0.1 * a * a); return polar((k + 0.5) / 12 + (Math.sin(a) * q) / (TAU * 0.93), 0.925 + 0.03 * Math.sin(v * 2.6) + Math.cos(a) * q * 0.32, 0.02 + Math.cos(a) * q); };
        cloth(b, fan, 5, 2, (i, j) => { if (k % 3 === 1) { if (i % 2) dyed(b); else cream(b); } else b.use(i % 2 ? SHELLS[(k % 3) ? 2 : 0] : NACRES[0], { vary: 0.02, glow: j ? 1 : 0, snow: 0.6 }); }, 0.01);
      }
      planted(9, ([x, y, z], k) => { b.use(mix(CORAL, '#ffffff', (k % 3) * 0.2), { vary: 0.04, snow: 0.5 }); for (let q = 0; q < 3; q++) { const a = q * 2.1 + k; b.tube([[x, y - 0.02, z], [x + Math.sin(a) * 0.045, y + 0.07, z + Math.cos(a) * 0.045], [x + Math.sin(a + 0.4) * 0.06, y + 0.14 + q * 0.025, z + Math.cos(a + 0.4) * 0.06]], [0.026, 0.021, 0.017], 4); } });
    },
    prism: (b) => { b.use('#fff3ee', { glow: 2, vary: 0, snow: 0 }).ball(0.125, 0.125, 0.125, { detail: 1 }); lit(b, '#ffffff'); b.move(0.05, 0.06, 0.09, () => b.ball(0.026, 0.026, 0.02, { detail: 0 })); },
  }),
};

const PLANS: Record<string, Craft> = {
  'make:arsenal@2': rams,
  'make:arsenal@3': trebuchets,
  'make:arsenal@4': cannons,
  'make:arsenal@5': missiles,
  'make:arsenal@6': colossi,
  'make:arsenal.forest@2': forestRams,
  'make:arsenal.forest@3': forestSiege,
  'make:arsenal.forest@4': forestCannons,
  'make:arsenal.forest@5': forestMissiles,
  'make:arsenal.forest@6': forestColossi,
  'make:arsenal.marsh@2': marshRams,
  'make:arsenal.marsh@3': marshSiege,
  'make:arsenal.marsh@4': marshCannons,
  'make:arsenal.marsh@5': marshMissiles,
  'make:arsenal.marsh@6': marshColossi,
  'make:arsenal.mountain@2': mountainRams,
  'make:arsenal.mountain@3': mountainSiege,
  'make:arsenal.mountain@4': mountainCannons,
  'make:arsenal.mountain@5': mountainMissiles,
  'make:arsenal.mountain@6': mountainColossi,
  'make:arsenal.volcano@2': volcanoRams,
  'make:arsenal.volcano@3': volcanoSiege,
  'make:arsenal.volcano@4': volcanoCannons,
  'make:arsenal.volcano@5': volcanoMissiles,
  'make:arsenal.volcano@6': volcanoColossi,
  'make:arsenal.coast@2': coastRams,
  'make:arsenal.coast@3': coastSiege,
  'make:arsenal.coast@4': coastCannons,
  'make:arsenal.coast@5': coastMissiles,
  'make:arsenal.coast@6': coastColossi,
};
export const ARSENALS: Record<string, () => MeshData> = Object.fromEntries(Object.entries(PLANS).map(([name, craft]) => [name, raise(craft)]));
