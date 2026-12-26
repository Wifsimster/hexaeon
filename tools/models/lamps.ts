import { knot, pole, ROPE, TAU } from './buildings.ts';
import { bar, BRONZE, CHROME, GLASS, MINT, oblong, loft, SHELLAC } from './epochs.ts';
import { far } from './folk.ts';
import { WOOD, WOOD_DARK } from './lib/assets/homes.ts';
import type { Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type MeshData } from './lib/engine/mesh.ts';

/**
 * Ce qui éclaire les rues la nuit, un modèle par époque : torche, brasero, lanterne à sa potence, bec de gaz, lampadaire des
 * années cinquante, balise qui flotte. Leur fichier est à part, `lamps.bin`. L'avant, vers +z, regarde la chaussée.
 *
 * De jour, tout est éteint. La nuit, le shader allume ce qui est de verre bleuté (`glow: 1`) ; aux deux premières époques, le
 * jeu pose une flamme, `lamp:flame`, là où il est écrit dans `look/lamps.rs`.
 */

const IRON = '#34383f';
const CHAR = '#2b2320';
const STONES = ['#a8a49c', '#8f8b84', '#bdb7ab'] as const;
const pane = (b: Builder): Builder => b.use(GLASS, { glow: 1, vary: 0, snow: 0 });
const polar = (a: number, r: number, y = 0): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];

/** Quelques pierres pour caler un pied. */
function wedge(b: Builder, r: number, size: number, n = 5): void {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + b.random() * 0.5;
    b.use(STONES[k % 3], { vary: 0.06, snow: 0.8 }).move(...polar(a, r, size * 0.3), () => b.ball(size, size * 0.7, size * 0.86, { detail: 1, rough: 0.12, flat: true }));
  }
}

/** Âge de pierre : un pieu de travers, sa tête d'étoupe nouée et noircie. */
const torch = (): MeshData => {
  const b = new Builder(6401);
  const top: Vec3 = [0.012, 0.4, 0.03];
  pole(b, [-0.01, -0.08, -0.012], top, 0.017, WOOD_DARK, { around: 6, tip: 'none' });
  wedge(b, 0.05, 0.03);
  b.move(...top, () => b.pitch(0.08, () => {
    b.use(CHAR, { vary: 0.08, snow: 0.2 }).lathe([[0.018, -0.035], [0.034, -0.01], [0.038, 0.03], [0.026, 0.058], [0, 0.066]], 8, { rough: 0.08 });
    b.use(ROPE, { vary: 0.08, snow: 0.2 });
    for (const y of [-0.026, -0.006, 0.014]) b.move(0, y, 0, () => b.roll(0.12, () => b.lathe([[0.026, -0.007], [0.036 + y * 0.1, 0], [0.026, 0.007]], 8)));
  }));
  if (!far()) for (const s of [-1, 1]) b.use(ROPE, { sway: 0.02, snow: 0.2 }).tube([[top[0], 0.372, top[2]], [s * 0.034, 0.345, 0.044], [s * 0.046, 0.3, 0.046]], [0.006, 0.005, 0.003], 4);
  return b.build(0.5);
};

/** Bronze : un trépied de bois noué, une vasque de bronze et ses braises. */
const brazier = (): MeshData => {
  const b = new Builder(6402);
  const high = 0.33;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.5;
    pole(b, polar(a, 0.12, -0.05), polar(a + Math.PI, 0.045, high + 0.045), 0.013, k ? WOOD : WOOD_DARK, { around: 6 });
  }
  knot(b, 0, high * 0.73, 0, 0.03);
  b.move(0, high, 0, () => {
    b.use(BRONZE, { glow: 1, vary: 0.03, snow: 0.2 }).lathe([[0, -0.035], [0.05, -0.024], [0.088, 0.012], [0.098, 0.042], [0.108, 0.046], [0.106, 0.056], [0.09, 0.052], [0.07, 0.034]], 14);
    b.use(CHAR, { vary: 0, snow: 0 }).lathe([[0.086, 0.036], [0, 0.044]], 10);
    // Trois disques martelés sur le pourtour.
    if (!far()) for (let k = 0; k < 6; k++) b.use(mix(BRONZE, '#ffe2a8', 0.35), { glow: 1, vary: 0, snow: 0 }).move(...polar(k * TAU / 6, 0.092, 0.018), () => b.ball(0.012, 0.012, 0.012, { detail: 0 }));
    for (let k = 0; k < (far() ? 4 : 9); k++) {
      const a = k * 2.4;
      b.use(k % 3 ? CHAR : '#5d4230', { vary: 0.1, snow: 0 }).move(...polar(a, 0.022 + (k % 3) * 0.018, 0.052), () => b.turn(a, () => b.pitch(0.3, () => b.box(0.02, 0.022, 0.044, { middle: true, bevel: 0.004 }))));
    }
  });
  return b.build(0.5);
};

/** Médiéval : une potence de charpente, une lanterne de fer et de corne au bout d'une chaîne. */
const gibbet = (): MeshData => {
  const b = new Builder(6403);
  const [high, reach] = [0.66, 0.17];
  b.use(WOOD, { vary: 0.04, snow: 0.5 });
  loft(b, oblong(0.05, 0.05, 0.008), [[0.012, -0.1], [0.012, 0.05], [0, 0.066], [0, high]]);
  // Un chapeau de planches, contre la pluie.
  b.use(WOOD_DARK, { vary: 0.05, snow: 0.9 });
  loft(b, oblong(0.05, 0.05, 0.008), [[0.012, high], [0.016, high + 0.012], [-0.018, high + 0.036]]);
  b.use(WOOD, { vary: 0.04, snow: 0.6 });
  bar(b, [0, high - 0.055, 0.015], [0, high - 0.055, reach + 0.035], 0.032, 0.034, [1, 0, 0], 0.005);
  bar(b, [0, high - 0.2, 0.018], [0, high - 0.066, reach * 0.72], 0.022, 0.024, [1, 0, 0], 0.004);
  b.use(IRON, { vary: 0.02, snow: 0.2 });
  if (!far()) for (const [y, z] of [[high - 0.055, 0.028], [high - 0.2, 0.028]]) b.move(0, y, z, () => b.box(0.038, 0.012, 0.006, { middle: true, bevel: 0 }));
  wedge(b, 0.058, 0.026, 6);
  b.move(0, high - 0.072, reach, () => b.size(1.2, 1.15, 1.2, () => {
    b.use(IRON, { vary: 0.02, snow: 0.2 });
    b.tube([[0, 0.004, 0], [0, -0.034, 0]], 0.005, 4);
    b.move(0, -0.044, 0, () => b.pitch(Math.PI / 2, () => b.lathe([[0.008, 0], [0.012, -0.004], [0.016, 0], [0.012, 0.004], [0.008, 0]], 8)));
    b.move(0, -0.092, 0, () => b.lathe([[0.056, 0], [0.036, 0.022], [0.014, 0.034], [0.01, 0.046], [0, 0.05]], 6, { smooth: false }));
    b.move(0, -0.182, 0, () => b.lathe([[0, -0.004], [0.03, -0.004], [0.046, 0.004], [0.046, 0.014], [0, 0.014]], 6, { smooth: false }));
    pane(b).move(0, -0.168, 0, () => b.lathe([[0.037, 0], [0.043, 0.076]], 6, { smooth: false }));
    b.use(IRON, { vary: 0.02, snow: 0 });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.tube([polar(a, 0.039, -0.17), polar(a, 0.045, -0.09)], 0.004, 3); }
    if (!far()) b.move(0, -0.13, 0, () => b.lathe([[0.041, -0.003], [0.0455, 0], [0.041, 0.003]], 6, { smooth: false }));
  }));
  return b.build(0.5);
};

/** Industriel : un bec de gaz, fonte cannelée, barre pour l'échelle, lanterne à quatre pans. */
const gaslamp = (): MeshData => {
  const b = new Builder(6404);
  const high = 0.6;
  b.use('#6d6a66', { vary: 0.03, snow: 0.7 });
  loft(b, oblong(0.13, 0.13, 0.03, 2), [[0, -0.1], [0, 0.02], [-0.012, 0.03]]);
  b.use(IRON, { vary: 0.02, snow: 0.35 });
  b.lathe([[0.046, 0.03], [0.046, 0.05], [0.034, 0.062], [0.032, 0.12], [0.038, 0.128], [0.038, 0.14], [0.022, 0.154], [0.016, 0.3], [0.013, high - 0.06], [0.022, high - 0.05], [0.022, high - 0.036], [0.013, high - 0.026], [0.012, high - 0.01], [0.03, high]], 10);
  if (!far()) for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; b.tube([polar(a, 0.021, 0.156), polar(a, 0.0135, high - 0.064)], 0.0035, 3); }
  // La barre où l'allumeur pose son échelle.
  b.tube([[-0.075, high - 0.043, 0], [0.075, high - 0.043, 0]], 0.006, 5);
  for (const s of [-1, 1]) b.move(s * 0.078, high - 0.043, 0, () => b.ball(0.011, 0.011, 0.011, { detail: 0 }));
  const [low, wide, tall] = [0.028, 0.05, 0.105];
  const corner = (k: number, r: number, y: number): Vec3 => polar((k / 4) * TAU + TAU / 8, r * Math.SQRT2, high + y);
  for (let k = 0; k < 4; k++) pane(b).face([corner(k, low, 0.006), corner(k + 1, low, 0.006), corner(k + 1, wide, tall), corner(k, wide, tall)]);
  b.use(IRON, { vary: 0.02, snow: 0.35 });
  for (let k = 0; k < 4; k++) {
    b.tube([corner(k, low, 0), corner(k, wide, tall)], 0.0055, 4);
    b.tube([corner(k, wide + 0.004, tall), corner(k + 1, wide + 0.004, tall)], 0.007, 4);
  }
  // Son toit est vitré aussi : on le voit d'en haut.
  const [ridge, top] = [wide * 0.5, tall + 0.042];
  for (let k = 0; k < 4; k++) {
    pane(b).face([corner(k, wide, tall + 0.004), corner(k + 1, wide, tall + 0.004), corner(k + 1, ridge, top), corner(k, ridge, top)]);
    b.use(IRON, { vary: 0.02, snow: 0.35 }).tube([corner(k, wide, tall + 0.004), corner(k, ridge, top)], 0.0055, 4);
  }
  b.move(0, high, 0, () => {
    b.turn(TAU / 8, () => b.lathe([[wide * 0.78, tall + 0.036], [wide * 0.8, tall + 0.042], [wide * 0.62, tall + 0.052], [wide * 0.3, tall + 0.064], [0.006, tall + 0.068], [0.009, tall + 0.08], [0, tall + 0.1]], 4, { smooth: false }));
  });
  b.use(BRONZE, { glow: 1, vary: 0, snow: 0 }).move(0, 0.095, 0, () => b.lathe([[0.033, -0.004], [0.036, 0], [0.033, 0.004]], 10));
  return b.build(0.5);
};

/** Atomique : un mât fuselé couleur menthe, sa crosse, et une tête en soucoupe tournée vers la chaussée. */
const streetlight = (): MeshData => {
  const b = new Builder(6405);
  const high = 0.8;
  b.use('#d9d2c2', { vary: 0.02, snow: 0.7 }).lathe([[0.06, -0.1], [0.06, 0.018], [0.05, 0.03], [0, 0.03]], 12);
  b.use(MINT, { vary: 0, snow: 0.3 });
  b.lathe([[0.032, 0.03], [0.03, 0.12], [0.02, 0.135], [0.017, 0.16]], 10);
  const turn = Array.from({ length: far() ? 4 : 9 }, (_, k, all = far() ? 3 : 8): Vec3 => { const a = (k / all) * Math.PI * 0.56; return [0, high - 0.1 + Math.sin(a) * 0.1, (1 - Math.cos(a)) * 0.15]; });
  b.tube([[0, 0.14, 0], ...turn], [0.017, ...turn.map((_, k) => 0.012 - k * 0.0004)], 8);
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
  for (const y of [0.128, high - 0.13]) b.move(0, y, 0, () => b.lathe([[0.015, -0.01], [0.021, -0.006], [0.021, 0.006], [0.015, 0.01]], 10));
  const tip = turn[turn.length - 1];
  b.move(0, tip[1] - 0.004, tip[2] + 0.045, () => b.pitch(0.1, () => {
    b.size(0.82, 1, 1.25, () => {
      b.use(SHELLAC, { vary: 0, snow: 0.5 }).lathe([[0.06, 0.006], [0.062, 0.012], [0.052, 0.02], [0.034, 0.028], [0.014, 0.033], [0, 0.034]], 18);
      b.use(CHROME, { glow: 1, vary: 0, snow: 0 }).lathe([[0.061, 0.004], [0.066, 0.008], [0.061, 0.013]], 18);
      // Le globe déborde de l'abat-jour : d'en haut, on voit son anneau de lumière.
      pane(b).lathe([[0, -0.046], [0.032, -0.042], [0.062, -0.03], [0.082, -0.012], [0.085, -0.002], [0.078, 0.006], [0.06, 0.01]], far() ? 10 : 18);
    });
    b.use(MINT, { vary: 0, snow: 0.4 }).move(0, 0.03, -0.03, () => b.size(0.5, 1, 1.8, () => b.lathe([[0.03, -0.008], [0.022, 0.008], [0, 0.013]], 10)));
  }));
  return b.build(0.4);
};

/** Stellaire, ce qui reste au sol : un socle de céramique, son œil. */
const socket = (): MeshData => {
  const b = new Builder(6406);
  b.use('#f4f1ea', { vary: 0, snow: 0.7 }).lathe([[0.082, -0.1], [0.082, 0.012], [0.07, 0.028], [0.046, 0.034], [0.04, 0.028]], 20);
  b.use('#d8b25a', { glow: 1, vary: 0, snow: 0 }).lathe([[0.0835, 0.004], [0.086, 0.009], [0.081, 0.015]], 20);
  pane(b).lathe([[0.041, 0.027], [0.02, 0.034], [0, 0.036]], 14);
  return b.build(0.4);
};
/** Et ce qui flotte au-dessus : une goutte de lumière entre deux coques, dans son anneau. */
const beacon = (): MeshData => {
  const b = new Builder(6407);
  const n = far() ? 10 : 18;
  b.use('#f4f1ea', { vary: 0, snow: 0.5 }).lathe([[0.05, 0.03], [0.047, 0.046], [0.032, 0.066], [0.01, 0.084], [0, 0.112]], n);
  b.lathe([[0, -0.1], [0.012, -0.062], [0.032, -0.044], [0.046, -0.03], [0.049, -0.02]], n);
  pane(b).lathe([[0.043, -0.024], [0.054, -0.008], [0.055, 0.014], [0.045, 0.034]], n);
  b.use('#d8b25a', { glow: 1, vary: 0, snow: 0 });
  b.roll(0.2, () => b.lathe([[0.086, 0.002], [0.091, -0.003], [0.098, 0.002], [0.091, 0.008], [0.086, 0.002]], n + 6));
  return b.build(0.2);
};

/** La flamme d'une torche ou d'un brasero : quelques langues qui penchent dans le vent. Elle se pose sur sa braise. */
const flame = (): MeshData => {
  const b = new Builder(6408);
  const tongue = (color: string, x: number, z: number, r: number, h: number): void => {
    b.move(x, 0, z, () => {
      const rows = [[0.55, 0], [1, 0.16], [0.86, 0.36], [0.52, 0.62], [0.2, 0.84], [0, 1]] as const;
      const n = far() ? 5 : 8;
      const at = (k: number, s: number): Vec3 => polar((s / n) * TAU, rows[k][0] * r, rows[k][1] * h);
      for (let k = 1; k < rows.length; k++) for (let s = 0; s < n; s++) {
        // Seule la pointe danse.
        b.use(color, { glow: 2, vary: 0, snow: 0, sway: 0.5 * rows[k][1] ** 1.5 });
        b.face(k === rows.length - 1 ? [at(k - 1, s), at(k - 1, s + 1), at(k, s)] : [at(k - 1, s), at(k - 1, s + 1), at(k, s + 1), at(k, s)]);
      }
    });
  };
  tongue('#ff7a1c', -0.016, -0.02, 0.034, 0.13);
  tongue('#f4581a', 0.024, -0.012, 0.028, 0.1);
  tongue('#ffa42c', 0.002, 0.008, 0.04, 0.165);
  tongue('#ffd257', 0.004, 0.03, 0.026, 0.085);
  return b.build(0);
};

export const LAMPS: Record<string, () => MeshData> = {
  'lamp:1': torch,
  'lamp:2': brazier,
  'lamp:3': gibbet,
  'lamp:4': gaslamp,
  'lamp:5': streetlight,
  'lamp:6': socket,
  'lamp:beacon': beacon,
  'lamp:flame': flame,
};
