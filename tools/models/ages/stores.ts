import { WOOD, WOOD_DARK } from '../lib/assets/homes.ts';
import { clamp, lerp, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';
import { along, basket, CLAY, cloth, cover, CREAM, cream, ground, heap, jar, over, pan, pennon, pole, ROPE, rock, sheaf, TAU, team, tuft, wattle, WHITE, type Plan, type Spot } from '../buildings.ts';
import {
  agave, AMBER, AQUA, arch, ASHLAR, awning, bar, blocks, blooms, box, BRICK, bricks, BRONZE, bronzeShield, ceramic, CERAMIC, CHROME, CLAYTILE, coping, COPPER, DARK, disc, DRESSED, framed, frieze, gaslight, GLASS, glazed, GOLD,
  halo, honey, HONEY, IRON, KILN, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, painted, PATINA, PLASTER, plate, plaza, prow, quoins, ringed, sash, SEA, sheer, SHELLAC, shell, shrub, SLATE, slopes, starburst, TEAK, TERRAZZO, TILE, tiles, timber, walls, type Flat,
} from '../epochs.ts';

/**
 * Les vivres, d'âge en âge : le dépôt et le champ, du bronze (2) au stellaire (6), dans la prairie.
 * Ce qui ne change jamais au dépôt : le devant grand ouvert, le bois à gauche, les pierres devant à droite, l'auvent rayé au-dessus
 * de ce qui se garde au frais, et le collier en dents de scie. Au champ : la terre et ses rangs, l'épouvantail au milieu vêtu aux
 * couleurs du joueur (et le corbeau qu'il n'effraie pas), et une couronne libre à mi-rayon, où marchent trois personnes.
 */

// ------------------------------------------------------------- charpente

export type Part = (b: Builder) => void;
/** Un bâtiment en morceaux, posés dans cet ordre. Une version de terrain en remplace un ou deux, et garde les autres. */
export interface Parts { seed: number; ao?: number; base: Part; walls: Part; roof: Part; craft: Part; decor: Part }
export const raise = (p: Parts) => (): MeshData => {
  const b = new Builder(p.seed);
  for (const part of [p.base, p.walls, p.roof, p.craft, p.decor]) part(b);
  return b.build(p.ao);
};

// ---------------------------------------------------------------- réserves

/** Le pied du dépôt, le même contour depuis l'âge de pierre. */
const YARD = (a: number): number => 0.595 + 0.025 * Math.sin(a * 2 + 0.8);
const square = (w: number, d: number): Flat[] => [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2]];
/** Trois murs vus de dessus, le devant grand ouvert. */
const stall = (w: number, d: number, t: number): Flat[] => [[w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2], [-w / 2, d / 2], [t - w / 2, d / 2], [t - w / 2, t - d / 2], [w / 2 - t, t - d / 2], [w / 2 - t, d / 2]];
const circle = (x: number, y: number, z: number, r: number, n: number, way = 1): Vec3[] => Array.from({ length: n }, (_, i): Vec3 => [x + Math.cos((i / n) * TAU * way) * r, y + Math.sin((i / n) * TAU * way) * r, z]);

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
/** Deux perches et l'auvent rayé, le même depuis la hutte. */
function porch(b: Builder, x: number, w: number, back: Flat, front: Flat, n: number, post: (x: number, z: number) => void): void {
  for (const s of [-1, 1]) post(x + s * w * 0.51, front[1] - 0.025);
  b.move(x, 0, 0, () => awning(b, w, back, front, n, 1.08, 0.018));
}

// ---------------------------------------------------- dépôt, bronze et fer (2)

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
/** Un lingot de cuivre en peau de bœuf, tel qu'on le chargeait sur les bateaux. */
const ingot = (b: Builder, x: number, y: number, z: number, yaw: number): void =>
  void b.use('#b8622c', { vary: 0.07, snow: 0.3 }).move(x, y, z, () => b.turn(yaw, () => b.pitch(Math.PI / 2, () => b.slab([[-0.1, -0.07], [-0.045, -0.045], [0.045, -0.045], [0.1, -0.07], [0.085, 0], [0.1, 0.07], [0.045, 0.045], [-0.045, 0.045], [-0.1, 0.07], [-0.085, 0]], 0.028))));

/** Le grenier aux grandes jarres : trois murs chaulés, des colonnes peintes, un fronton de bronze. */
const granary: Parts = (() => {
  const [w, d, z0, floor, eave, peak] = [0.83, 0.3, -0.19, 0.06, 0.52, 0.86];
  const front = z0 + d / 2;
  const roof = slopes(0.92, 0.47, eave - 0.03, peak, 0.02, 0.035);
  return {
    seed: 3032,
    base: (b) => {
      ground(b, YARD, 6);
      b.move(0, 0, -0.045, () => {
        b.use('#8d8477', { vary: 0.02, snow: 0.6 });
        loft(b, oblong(0.9, 0.6, 0.06), [[0, -0.3], [0, 0.044]], false);
        b.use('#c3b7a4', { vary: 0.02, snow: 0.7 });
        loft(b, oblong(0.9, 0.6, 0.06), [[0.006, 0.042], [0.006, 0.054], [-0.008, floor]]);
        walls(b, 0.9, 0.6, (len) => blocks(b, sheer(len - 0.11, -0.06, 0.042), 1, 0.12, (_, k) => b.use(k % 3 ? '#b9b0a2' : '#a39a8c', { vary: 0.08, snow: 0.6 }), { depth: 0.014 }), [0, 1, 3]);
      });
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.use(LIME, { vary: 0.012, snow: 0.2 });
        loft(b, stall(w, d, 0.05), [[0, floor - 0.02], [0, eave + 0.01]], false);
        walls(b, w, d, (len, side) => {
          b.use(PATINA, { vary: 0.02, snow: 0.1 });
          plate(b, box(len, 0.06, 0, floor), 0.007);
          for (let k = 0; k < Math.round(len / 0.085); k++) { const x = (k + 0.5) * 0.085 - (Math.round(len / 0.085) * 0.085) / 2; b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 }).face([[x - 0.036, floor + 0.064, 0.003], [x + 0.036, floor + 0.064, 0.003], [x, floor + 0.15, 0.003]]); }
          const n = side % 2 ? 2 : 6;
          for (let k = 0; k <= n; k++) pole(b, [(k / n - 0.5) * (len - 0.02), floor, 0.003], [(k / n - 0.5) * (len - 0.02), eave + 0.01, 0.003], 0.017, WOOD_DARK, { tip: 'none', around: 5, bend: 0.1 });
          if (side % 2) {
            b.use(LIME, { vary: 0.012, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave - 0.01], [len / 2, eave - 0.01], [0, peak - 0.07]], 0.03));
            b.move(0, eave + 0.1, 0.006, () => bronzeShield(b, 0.062, 9));
          }
        }, [1, 2, 3]);
      });
      // Les colonnes peintes, leur poutre plaquée de bronze.
      for (const x of [-0.385, -0.135, 0.135, 0.385]) b.move(x, floor, front + 0.005, () => painted(b, eave - floor - 0.05, 0.03));
      b.use(WOOD, { vary: 0.03, snow: 0.3 }).move(0, eave - 0.052, front + 0.005, () => b.box(0.87, 0.055, 0.06, { bevel: 0 }));
      for (let k = 0; k < 14; k++) b.use(k % 2 ? '#e0a24c' : WHITE, { tint: k % 2 ? 0 : 1, glow: k % 2 ? 1 : 0, vary: 0.02, snow: 0.1 }).move(-0.39 + k * 0.06, eave - 0.046, front + 0.035, () => plate(b, box(0.05, 0.042), 0.006));
    },
    roof: (b) => {
      b.move(0, 0, z0 + 0.03, () => {
        for (const s of roof) {
          cover(b, s, { rows: 4, width: 0.115, u1: 0.998, thick: 0.034 });
          frieze(b, s, 0.38, 0.78, 11, 0.078, 0.13);
          b.use('#a9773a', { vary: 0.03, snow: 0.4 }).tube(Array.from({ length: 7 }, (_, k) => over(s, k / 6, 0.79, 0.068)), 0.01, 4);
        }
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.022, p[2]]; }, 12, 0.04, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
        for (const q of [-1, 1]) {
          for (const s of roof) { const u = s === roof[0] ? (q + 1) / 2 : (1 - q) / 2; b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.04, 0.5, 1.03].map((v) => { const p = s(u, v); return [p[0] + q * 0.012, p[1] + 0.012, p[2]] as Vec3; }), 0.02, 4); }
          b.move(q * 0.46, peak + 0.08, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => prow(b, 0.72)));
        }
      });
      // Le fronton : une feuille de bronze repoussé au milieu du rang de colonnes.
      b.move(-0.135, eave - 0.005, 0.085, () => {
        b.use(mix(BRONZE, '#e0a24c', 0.4), { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-0.19, 0], [0.19, 0], [0, 0.21]], 0.03));
        b.move(0, 0.072, 0.002, () => bronzeShield(b, 0.058, 11));
        for (const s of [-1, 1]) b.use('#f0bd68', { glow: 1, vary: 0, snow: 0.2 }).move(s * 0.1, 0.034, 0, () => b.ball(0.017, 0.017, 0.012, { detail: 0 }));
      });
      b.move(-0.135, 0, 0, () => b.turn(Math.PI / 2, () => {
        const small = slopes(0.24, 0.46, eave - 0.03, eave + 0.225, 0.006);
        for (const s of small) cover(b, s, { rows: 2, width: 0.115, u1: 0.998, thick: 0.03 });
        coping(b, (f) => [-0.12 + f * 0.22, eave + 0.245, 0], 3, 0.032, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
        for (const s of small) b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.05, 0.5, 1.03].map((v) => { const p = s(s === small[0] ? 0 : 1, v); return [p[0] - 0.01, p[1] + 0.012, p[2]] as Vec3; }), 0.017, 4);
      }));
      porch(b, 0.285, 0.46, [0.575, 0.0], [0.425, 0.38], 7, (x, z) => {
        b.use(PATINA, { vary: 0.02, snow: 0.2 }).move(x, 0, z, () => b.lathe([[0.02, -0.2], [0.017, 0.43]], 7));
        b.use(BRONZE, { glow: 1, vary: 0, snow: 0.2 }).move(x, 0.45, z, () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
      });
    },
    craft: (b) => {
      for (const [x, s, c, lid] of [[-0.26, 1.04, '#c8703f', 0], [-0.01, 1.1, '#b5602f', 1], [0.22, 1.0, '#d08a52', 0]] as const) pithos(b, x, floor, z0 + 0.04, s, c, !!lid);
      pithos(b, -0.055, floor, 0.13, 1.16, '#cf7a45', true);
      trunks(b, -0.42, floor - 0.02, 0.05, { n: 4, rows: 3, r: 0.036, len: 0.28 });
      for (let k = 0; k < 4; k++) ingot(b, -0.14, 0.034 + k * 0.03, 0.4, 0.2 + [0, 0.22, -0.12, 0.1][k]);
      jar(b, 0.17, 0.19, 1.0, CLAY, floor);
      jar(b, 0.3, 0.14, 1.15, '#d9b27a', floor);
      jar(b, 0.42, 0.19, 0.9, '#b5602f', floor);
      basket(b, 0.05, 0.36, 1.05, '#d8344a');
      basket(b, 0.12, 0.5, 0.9, '#8c4f8f');
      heap(b, 0.32, 0.4, 0.115, 11, 0.05, ['#b7b1a6', '#a09a8f', '#c4beb2']);
    },
    decor: (b) => {
      b.move(-0.4, floor + 0.3, front + 0.045, () => bronzeShield(b, 0.05, 9));
      for (const [x, z] of [[-0.52, 0.12], [-0.3, 0.48]]) tuft(b, [x, 0.01, z], 0.9);
    },
  };
})();

// ------------------------------------------------------- dépôt, médiéval (3)

/** La grange : le rez-de-chaussée ouvert entre ses poteaux, le foin sous les tuiles, et le palan qui hisse les tonneaux. */
const barn: Parts = (() => {
  const [w, d, z0, floor, eave, peak] = [0.82, 0.34, -0.165, 0.055, 0.5, 1.06];
  const front = z0 + d / 2;
  const hoist = -0.14;
  return {
    seed: 3033,
    base: (b) => {
      ground(b, YARD, 6, '#b59a70');
      b.use('#a2967f', { vary: 0.02, snow: 0.4 }).move(0, 0, z0 + 0.02, () => loft(b, oblong(w + 0.05, d + 0.06, 0.02), [[0, -0.3], [0, floor - 0.008], [-0.01, floor]]));
      b.move(0, 0, z0 + 0.02, () => walls(b, w + 0.05, d + 0.06, (len) => blocks(b, sheer(len - 0.02, -0.05, floor - 0.01), 1, 0.13, (_, k) => b.use(ASHLAR[k % 3], { vary: 0.07, snow: 0.5 }), { depth: 0.012 }), [0, 1, 3]));
      // Quelques dalles devant la porte.
      for (const [k, [x, z, w1, d1, a]] of [[-0.1, 0.33, 0.15, 0.1, 0.1], [0.0, 0.44, 0.13, 0.1, -0.25], [-0.15, 0.46, 0.12, 0.09, 0.3]].entries()) b.use(ASHLAR[k], { vary: 0.05, snow: 0.8 }).move(x, 0.012, z, () => b.turn(a, () => loft(b, oblong(w1, d1, 0.02), [[0, 0], [0, 0.018], [-0.008, 0.024]])));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.use(PLASTER, { vary: 0.012, snow: 0.2 });
        loft(b, stall(w, d, 0.045), [[0, floor - 0.02], [0, eave + 0.01]], false);
        walls(b, w, d, (len, side) => {
          b.use('#a2967f', { vary: 0.02, snow: 0.3 });
          plate(b, box(len + 0.02, 0.15, 0, floor), 0.01);
          b.move(0, 0, 0.01, () => blocks(b, sheer(len, floor, floor + 0.15), 2, 0.115, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.009, share: 0.8 }));
          framed(b, len, floor + 0.15, eave, side % 2 ? 2 : 5, { brace: side % 2 ? 'cross' : 'ends' });
          if (side === 2) b.move(0, floor + 0.21, 0.004, () => sash(b, 0.09, 0.12, { frame: OAK, lit: true, bars: [1, 1] }));
          if (side % 2 === 0) return;
          b.use(PLASTER, { vary: 0.012, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave], [len / 2, eave], [0, peak - 0.06]], 0.03));
          b.use(OAK, { vary: 0.07, snow: 0.2 });
          timber(b, 0, eave, 0, peak - 0.1, 0.028, 0.016);
          timber(b, -len * 0.27, eave + 0.2, len * 0.27, eave + 0.2, 0.026, 0.014);
          for (const s of [-1, 1]) timber(b, s * len * 0.42, eave + 0.01, 0, eave + 0.19, 0.022, 0.012);
        }, [1, 2, 3]);
      });
      // Les poteaux de chêne, leurs aisseliers, la sablière.
      const posts = [-0.388, -0.135, 0.125, 0.388];
      b.use(OAK, { vary: 0.06, snow: 0.2 });
      for (const [k, x] of posts.entries()) {
        b.move(x, floor, front - 0.02, () => b.box(0.042, eave - floor, 0.042, { bevel: 0 }));
        for (const s of [-1, 1]) if (posts[k + s] !== undefined) bar(b, [x + s * 0.01, eave - 0.14, front - 0.02], [x + s * 0.095, eave - 0.03, front - 0.02], 0.026, 0.026, [0, 0, 1]);
      }
      b.move(0, eave - 0.035, front - 0.02, () => b.box(w + 0.02, 0.042, 0.05, { bevel: 0 }));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = slopes(0.91, 0.5, eave - 0.03, peak, 0.03, 0.02);
        for (const s of roof) {
          tiles(b, s, { rows: 8, wide: 0.071, tip: 0.1, paint: glazed(b, TILE, 5) });
          b.use(OAK, { vary: 0.03, snow: 0.3 }).tube(Array.from({ length: 5 }, (_, k): Vec3 => { const p = s(k / 4, 0); return [p[0], p[1] - 0.006, p[2] - Math.sign(p[2]) * 0.004]; }), 0.012, 4);
          for (const u of [0, 1]) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 0.35, 0.7, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.018, 4);
        }
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 11, 0.03, () => b.use(TILE[2], { vary: 0.07 }));
      });
      // La lucarne du palan, coiffée à la couleur du joueur.
      b.use(PLASTER, { vary: 0.012, snow: 0.2 }).move(hoist, 0, -0.19, () => plate(b, [[-0.115, eave - 0.02], [0.115, eave - 0.02], [0.115, eave + 0.3], [0, eave + 0.43], [-0.115, eave + 0.3]], 0.22));
      b.move(hoist, 0, -0.045, () => b.turn(Math.PI / 2, () => {
        const small = slopes(0.31, 0.33, eave + 0.25, eave + 0.475, 0.012);
        for (const s of small) tiles(b, s, { rows: 4, wide: 0.068, tip: 0.1, paint: ringed(b, TILE, [0, 2, 3], [1]) });
        coping(b, (f) => [-0.155 + f * 0.28, eave + 0.487, 0], 4, 0.024, () => b.use(TILE[2], { vary: 0.07 }));
        for (const s of small) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 1].map((v) => { const p = s(s === small[0] ? 0 : 1, v); return [p[0] - 0.004, p[1] + 0.002, p[2]] as Vec3; }), 0.016, 4);
      }));
      porch(b, 0.285, 0.44, [0.5, 0.0], [0.385, 0.35], 7, (x, z) => pole(b, [x, -0.2, z + 0.01], [x, 0.395, z], 0.014, OAK, { around: 5 }));
    },
    craft: (b) => {
      // Le palan : la poutre, la poulie, un tonneau à mi-course.
      b.move(hoist, eave, 0.03, () => {
        b.use(OAK, { vary: 0.07, snow: 0.2 });
        for (const s of [-1, 1]) timber(b, s * 0.1, 0.02, s * 0.1, 0.3, 0.026, 0.012);
        timber(b, -0.115, 0.285, 0.115, 0.285, 0.026, 0.014);
        b.use(DARK, { vary: 0, snow: 0 }).move(0, 0.07, 0.002, () => b.face(box(0.13, 0.19).map(([x, y]): Vec3 => [x, y, 0])));
        for (const s of [-1, 1]) timber(b.use(OAK, { vary: 0.07, snow: 0.2 }), s * 0.066, 0.06, s * 0.066, 0.27, 0.02, 0.014);
        for (let k = 0; k < 12; k++) b.use(k % 2 ? '#e8c25c' : '#d9ac48', { vary: 0.1, snow: 0.3, sway: 0.01 }).blade([-0.05 + (k % 6) * 0.02, 0.08 + (k % 3) * 0.02, 0.015], [(k % 5) * 0.3 - 0.6, 0.5 - (k % 4) * 0.35, 1], 0.075, 0.022, [0, 1, 0.4], 1);
        b.use(OAK, { vary: 0.05, snow: 0.5 }).move(0, 0.325, 0.1, () => b.box(0.034, 0.034, 0.3, { bevel: 0 }));
        b.use('#4a4542', { snow: 0.2 }).move(0, 0.29, 0.2, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.009], [0.03, -0.009], [0.024, 0], [0.03, 0.009], [0, 0.009]], 10)));
        b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube([[0, 0.29, 0.229], [0, 0.03, 0.225]], 0.0065, 4).tube([[0, 0.29, 0.171], [0.03, -0.15, 0.06], [0.045, -0.42, 0.01]], 0.006, 4);
        for (const s of [-1, 1]) b.tube([[0, 0.03, 0.225], [s * 0.07, -0.05, 0.225], [s * 0.074, -0.15, 0.225]], 0.0055, 3);
        b.move(0, -0.2, 0.225, () => cask(b, 0.88));
      });
      trunks(b, -0.46, 0.02, 0.05, { n: 4, rows: 3, r: 0.035, len: 0.27 });
      // Sous la grange : deux foudres et des sacs ; devant : tonneaux, blé, fromages, pierre de taille.
      b.move(-0.005, floor + 0.12, z0 + 0.03, () => tun(b, 0.118, 0.22));
      b.move(0.25, floor + 0.12, z0 + 0.03, () => tun(b, 0.118, 0.22));
      for (const [x, z, s] of [[-0.31, -0.23, 1.15], [-0.22, -0.16, 1.05]]) sack(b, x, floor, z, s);
      b.move(0.1, 0.02, 0.17, () => cask(b, 1));
      sack(b, 0.25, 0.02, 0.13, 1.05, '#e0c79c', '#e8c04e');
      sack(b, 0.4, 0.02, 0.12, 0.95, '#d3b688');
      b.use(WOOD, { vary: 0.05, snow: 0.3 }).move(0.31, 0.1, 0.27, () => b.box(0.32, 0.018, 0.1, { bevel: 0 }));
      for (const s of [-1, 1]) b.use(OAK, { snow: 0.2 }).move(0.31 + s * 0.12, 0, 0.27, () => b.box(0.022, 0.1, 0.08, { bevel: 0 }));
      for (const [x, y, r] of [[0.21, 0.118, 0.045], [0.21, 0.146, 0.04], [0.31, 0.118, 0.042]]) b.use(y > 0.12 ? '#f0c65a' : '#e5a93c', { vary: 0.03, snow: 0.4 }).move(x, y, 0.27, () => b.lathe([[r * 0.95, 0], [r, 0.014], [r * 0.95, 0.027], [0, 0.028]], 11));
      for (let k = 0; k < 4; k++) b.use(['#d8344a', '#f0a53a'][k % 2], { vary: 0.08, snow: 0.3 }).move(0.38 + (k % 2) * 0.04, 0.138 + (k > 1 ? 0.02 : 0), 0.255 + (k % 3) * 0.018, () => b.ball(0.022, 0.021, 0.022, { detail: 0 }));
      squared(b, 0.31, 0.018, 0.41, -0.35, ASHLAR, 6, 0.85);
      basket(b, 0.09, 0.47, 0.95, '#8fbf45');
    },
    decor: (b) => {
      // Une girouette dorée au bout du faîte.
      b.move(0.38, peak + 0.03, z0, () => {
        b.use('#4a4542', { snow: 0.3 }).tube([[0, -0.03, 0], [0, 0.17, 0]], 0.006, 4);
        b.use('#e0ab46', { glow: 1, vary: 0.02, snow: 0.3 }).move(0, 0.17, 0, () => b.slab([[-0.075, 0.03], [-0.03, 0.0], [0.03, 0.0], [0.05, 0.05], [0.075, 0.055], [0.05, 0.085], [0.03, 0.08], [0.01, 0.045], [-0.025, 0.045], [-0.05, 0.085], [-0.08, 0.075]], 0.012));
        b.use(WHITE, { tint: 1, vary: 0 }).move(0.042, 0.258, 0, () => b.ball(0.014, 0.011, 0.007, { detail: 0 }));
      });
      shrub(b, -0.47, 0.05, -0.12, 0.055, 9);
      blooms(b, 4, (k) => [-0.5 + k * 0.022, 0.09 + (k % 2) * 0.012, -0.09 + (k % 2) * 0.02], 0.013, ['#ffffff', '#ff8fb0']);
    },
  };
})();

// ----------------------------------------------------- dépôt, industriel (4)

/** L'entrepôt : le collier est devenu un toit en dents de scie, au bord d'un quai, d'une voie et d'une grue. */
const warehouse: Parts = (() => {
  const [w, d, z0, dock, eave, tooth] = [0.84, 0.32, -0.185, 0.1, 0.54, 0.21];
  const front = z0 + d / 2;
  const bay = w / 3;
  return {
    seed: 3034,
    base: (b) => {
      ground(b, YARD, 4, '#b9a68c');
      // Le quai : pierre claire, nez de bois.
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).move(0, 0, -0.107, () => loft(b, square(w + 0.05, 0.495), [[0, -0.3], [0, dock - 0.02], [-0.004, dock]]));
      b.move(0, 0, -0.107, () => walls(b, w + 0.05, 0.495, (len) => bricks(b, len - 0.03, 0.005, dock - 0.03, KILN, 0.75, 0.075, 0.03), [0, 1, 3]));
      b.use('#8a5f3a', { vary: 0.05, snow: 0.5 }).move(0, dock - 0.03, 0.142, () => b.box(w + 0.05, 0.034, 0.02, { bevel: 0 }));
      // La voie, ses traverses.
      for (let k = 0; k < 9; k++) b.use(k % 2 ? '#8a5f3a' : '#99693f', { vary: 0.08, snow: 0.7 }).move(-0.44 + k * 0.074, 0.018, 0.33, () => b.box(0.032, 0.016, 0.17, { bevel: 0 }));
      for (const z of [0.285, 0.375]) b.use('#7d8a8c', { glow: 1, vary: 0.02, snow: 0.4 }).move(-0.145, 0.034, z, () => b.box(0.66, 0.014, 0.014, { bevel: 0 }));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, stall(w, d, 0.05), [[0, dock - 0.02], [0, eave]], false);
        walls(b, w, d, (len, side) => {
          bricks(b, len - 0.13, dock + 0.02, eave - dock - 0.06, KILN, 0.26, 0.064, 0.031);
          b.use(DRESSED, { vary: 0.02, snow: 0.4 });
          plate(b, box(len + 0.01, 0.03, 0, dock), 0.012);
          for (const x of side === 2 ? [-0.27, 0, 0.27] : [0]) b.move(x, dock + 0.13, 0.004, () => sash(b, 0.1, 0.2, { frame: DRESSED, lit: x > 0 || side === 1, round: true, bars: [1, 2], edge: 0.018 }));
        }, [1, 2, 3]);
        quoins(b, w, d, dock, eave - 0.01, 0.062, 0.044);
      });
      // La façade en dents de scie, sur quatre piles de brique.
      for (const x of [-bay / 2, bay / 2]) b.use(BRICK, { vary: 0.015, snow: 0.2 }).move(x, 0, front - 0.03, () => { loft(b, square(0.05, 0.05), [[0, dock], [0, eave - 0.1]], false); b.use(DRESSED, { vary: 0, snow: 0.3 }); loft(b, square(0.05, 0.05), [[0.012, dock], [0.012, dock + 0.03], [0.002, dock + 0.036]], false); loft(b, square(0.05, 0.05), [[0.001, eave - 0.13], [0.014, eave - 0.115], [0.014, eave - 0.095]], false); });
      for (const back of [0, 1]) b.move(0, 0, z0, () => b.turn(back * Math.PI, () => b.move(0, 0, d / 2 - 0.045, () => {
        const [way, low] = back ? [-1, eave - 0.01] : [1, eave - 0.1];
        for (let k = 0; k < 3; k++) {
          const [high, foot] = [way * (-w / 2 + k * bay), way * (-w / 2 + (k + 1) * bay)];
          const line: Flat[] = [[high, low], [foot, low], [foot, eave], [high, eave + tooth]];
          const gable = back ? [...line].reverse() : line;
          b.use(BRICK, { vary: 0.012, snow: 0.2 });
          plate(b, gable, 0.045);
          b.face([...gable].reverse().map(([x, y]): Vec3 => [x, y, 0]));
          b.use(DRESSED, { vary: 0.02, snow: 0.7 });
          bar(b, [foot, eave + 0.012, 0.024], [high, eave + tooth + 0.012, 0.024], 0.062, 0.026, [0, 0, 1]);
          b.move(way * (-w / 2 + (k + 0.3) * bay), eave + 0.005, 0.045, () => {
            plate(b, disc(0.052, 0, 14), 0.01);
            b.use(k === 1 ? LAMP : GLASS, { glow: k === 1 ? 2 : 1, snow: 0, vary: 0 }).face(disc(0.038, 0, 14).map(([x, y]): Vec3 => [x, y + 0.014, 0.012]));
          });
        }
      })));
      b.use(DRESSED, { vary: 0.02, snow: 0.4 }).move(0, eave - 0.115, front - 0.022, () => b.box(w + 0.02, 0.028, 0.062, { bevel: 0 }));
    },
    roof: (b) => {
      for (let k = 0; k < 3; k++) {
        const [x0, x1] = [-w / 2 + k * bay, -w / 2 + (k + 1) * bay];
        const [a, c] = [z0 + d / 2 - 0.045, z0 - d / 2 + 0.045];
        tiles(b, pan([x1, eave, a], [x1, eave, c], [x0, eave + tooth, c], [x0, eave + tooth, a]), { rows: 6, wide: 0.064, thick: 0.013, under: '#35424f', paint: (row, i) => { const on = row === 5 ? 2 : row > 1 || (row === 1 && i % 2) ? 1 : 0; b.use(on === 1 ? WHITE : on ? CREAM : SLATE[Math.floor(b.random() * 3)], { tint: on === 1 ? 1 : 0, vary: on ? 0.03 : 0.07, snow: 1 }); } });
        // Le côté droit de chaque dent est une verrière.
        for (let q = 0; q < 4; q++) { const [z1, z2] = [lerp(c, a, q / 4), lerp(c, a, (q + 1) / 4)]; const lit = (q + k) % 3 === 1; b.use(lit ? LAMP : GLASS, { glow: lit ? 2 : 1, snow: 0, vary: 0.04 }).face([[x0, eave, z1], [x0, eave, z2], [x0, eave + tooth, z2], [x0, eave + tooth, z1]]); }
        b.use(IRON, { vary: 0.02, snow: 0.4 });
        for (let q = 0; q <= 4; q++) bar(b, [x0 - 0.003, eave, lerp(c, a, q / 4)], [x0 - 0.003, eave + tooth, lerp(c, a, q / 4)], 0.012, 0.012, [0, 0, 1]);
        for (const y of [eave + 0.012, eave + tooth * 0.5]) bar(b, [x0 - 0.003, y, c], [x0 - 0.003, y, a], 0.01, 0.012, [0, 1, 0]);
        b.use(COPPER, { vary: 0.03, snow: 0.8 }).tube([[x0, eave + tooth + 0.01, c - 0.02], [x0, eave + tooth + 0.01, a + 0.02]], 0.016, 5);
      }
      porch(b, 0.255, 0.46, [0.44, front + 0.01], [0.375, 0.215], 7, (x, z) => { b.use(IRON, { vary: 0.02, snow: 0.3 }).move(x, dock, z - 0.045, () => b.lathe([[0.02, 0], [0.018, 0.03], [0.009, 0.045], [0.009, 0.25], [0.018, 0.265]], 6)); });
    },
    craft: (b) => {
      // Le bois sur le quai, à gauche ; les caisses et les tonneaux au fond et sous l'auvent.
      trunks(b, -0.375, dock, -0.21, { n: 3, rows: 3, r: 0.036, len: 0.32 });
      b.move(-0.03, dock, z0 - 0.02, () => { crate(b, 0.15, 0.13, 0.14); b.move(0.005, 0.134, 0, () => b.turn(0.2, () => crate(b, 0.12, 0.1, 0.12, '#d8ae78'))); });
      b.move(0.24, dock, z0 - 0.02, () => crate(b, 0.17, 0.16, 0.14, '#d8ae78'));
      for (const [x, z, s] of [[0.12, 0.05, 1], [0.24, 0.02, 1.05]]) b.move(x, dock, z, () => cask(b, s, '#a87c50', COPPER));
      sack(b, 0.37, dock, 0.05, 1, '#e6d3ae');
      sack(b, 0.35, dock, -0.09, 1.05, '#dcc39a');
      // Le wagonnet, plein de pierre blanche.
      b.move(-0.27, 0.041, 0.33, () => {
        for (const x of [-0.075, 0.075]) for (const s of [-1, 1]) b.move(x, 0.027, s * 0.045, () => b.pitch(s * (Math.PI / 2), () => { b.use(IRON, { vary: 0.02, snow: 0.2 }).lathe([[0.03, -0.006], [0.03, 0.008], [0.01, 0.012], [0, 0.014]], 10); b.use(MUSTARD, { vary: 0, snow: 0.2 }).lathe([[0.012, 0.012], [0, 0.018]], 6); }));
        b.use(COPPER, { vary: 0.02, snow: 0.4 });
        loft(b, oblong(0.17, 0.09, 0.012), [[0, 0.03], [0.004, 0.045], [0.034, 0.13], [0.042, 0.13], [0.042, 0.142], [0.03, 0.142], [0.02, 0.11]]);
        b.use(IRON, { vary: 0.02, snow: 0.4 }).move(0, 0.022, 0, () => b.box(0.24, 0.018, 0.05, { bevel: 0 }));
        for (let k = 0; k < 11; k++) rock(b, Math.sin(k * 2.4) * 0.075 * Math.sqrt((k + 0.5) / 11), 0.135 + (k < 4 ? 0.035 : 0.01), Math.cos(k * 2.4) * 0.04, 0.036, ['#d9d2c4', '#bdb6aa', '#eae3d6'][k % 3]);
      });
      // Le heurtoir, à la couleur du joueur.
      b.move(0.175, 0, 0.33, () => { b.use('#8a5f3a', { vary: 0.05, snow: 0.5 }); for (const z of [-0.06, 0.06]) b.move(0, 0, z, () => b.box(0.03, 0.11, 0.03, { bevel: 0 })); for (let k = 0; k < 5; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.4 }).move(-0.008, 0.065, -0.08 + k * 0.04, () => b.box(0.04, 0.044, 0.04, { bevel: 0 })); });
      // La grue : fût de fonte, flèche, chaîne, une caisse au bout.
      b.move(-0.1, dock, 0.09, () => {
        b.use(COPPER, { vary: 0.02, snow: 0.4 }).lathe([[0.05, 0], [0.048, 0.03], [0.024, 0.05], [0.018, 0.42], [0.03, 0.44], [0.03, 0.47], [0.012, 0.49], [0, 0.53]], 9);
        b.turn(-0.95, () => {
          const [head, tip]: Vec3[] = [[0, 0.45, 0], [0, 0.66, 0.3]];
          b.use(IRON, { vary: 0.02, snow: 0.4 });
          bar(b, [0, 0.2, 0.01], tip, 0.024, 0.024, [1, 0, 0]);
          b.tube([head, tip], 0.007, 4).tube([[0, 0.32, 0.12], [0, 0.5, 0.075]], 0.006, 3).tube([[0, 0.46, 0.215], [0, 0.6, 0.21]], 0.006, 3);
          b.move(0, 0.66, 0.3, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.012], [0.028, -0.012], [0.022, 0], [0.028, 0.012], [0, 0.012]], 9)));
          b.use('#9aa3a5', { vary: 0, snow: 0.2 }).tube([[0, 0.66, 0.327], [0, 0.33, 0.327]], 0.005, 3);
          for (const s of [-1, 1]) b.tube([[0, 0.35, 0.327], [s * 0.055, 0.265, 0.327]], 0.0045, 3);
          b.move(0, 0.14, 0.327, () => b.turn(0.5, () => { crate(b, 0.13, 0.115, 0.11, '#d8ae78'); }));
          b.use(MUSTARD, { vary: 0.02, snow: 0.3 }).move(0.032, 0.22, 0, () => b.roll(-Math.PI / 2, () => b.lathe([[0, 0], [0.05, 0], [0.05, 0.012], [0.036, 0.012], [0.034, 0.004], [0, 0.004]], 10)));
        });
      });
      squared(b, 0.33, 0.018, 0.4, -0.3, ['#ded3bd', '#c9bfae', '#eae0cc'], 7, 0.85);
    },
    decor: (b) => {
      gaslight(b, -0.5, 0.17, 0.34);
      shrub(b, 0.49, 0.05, 0.22, 0.045, 8);
    },
  };
})();

// ------------------------------------------------------ dépôt, atomique (5)

const CORAL = '#ec8a6b';

/** Un petit chariot élévateur, ses fourches vers +z. */
function forklift(b: Builder): void {
  for (const x of [-1, 1]) for (const [z, r] of [[0.06, 0.036], [-0.07, 0.03]]) b.move(x * 0.058, r, z, () => b.roll(-x * (Math.PI / 2), () => { b.use('#33302e', { snow: 0.1 }).lathe([[r, -0.012], [r, 0.014], [r * 0.6, 0.018]], 10); b.use(SHELLAC, { snow: 0.1, vary: 0 }).lathe([[r * 0.62, 0.017], [0, 0.021]], 8); }));
  b.use(MUSTARD, { vary: 0.01, snow: 0.6 }).move(0, 0.028, -0.01, () => b.box(0.1, 0.05, 0.19, { bevel: 0.014 }));
  b.move(0, 0.065, -0.065, () => b.box(0.096, 0.055, 0.075, { bevel: 0.018 }));
  b.use('#7a4a34', { snow: 0.2 }).move(0, 0.078, -0.005, () => b.box(0.06, 0.02, 0.05, { bevel: 0.006 })).move(0, 0.095, -0.032, () => b.box(0.06, 0.05, 0.014, { bevel: 0.004 }));
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
  for (const x of [-1, 1]) { b.tube([[x * 0.032, 0.03, 0.098], [x * 0.032, 0.3, 0.09]], 0.008, 4).tube([[x * 0.043, 0.1, -0.08], [x * 0.04, 0.205, -0.07], [x * 0.036, 0.21, 0.09]], 0.005, 3); b.move(x * 0.03, 0.118, 0.15, () => b.box(0.018, 0.008, 0.12, { bevel: 0 })); }
  for (const y of [0.14, 0.29]) b.move(0, y, 0.095, () => b.box(0.076, 0.014, 0.014, { bevel: 0 }));
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.8 }).move(0, 0.208, 0.0, () => b.box(0.092, 0.01, 0.15, { bevel: 0 }));
  b.use(TEAK, { vary: 0.04, snow: 0.3 }).move(0, 0.127, 0.158, () => b.box(0.13, 0.014, 0.115, { bevel: 0 }));
  b.move(0, 0.142, 0.158, () => crate(b, 0.11, 0.09, 0.1, SHELLAC, MINT, MINT));
}

/** Le hangar en voûte : une coque mince rayée, un auvent plié en accordéon, une flèche qui dit « ici ». */
const hangar: Parts = (() => {
  const [half, high, z0, z1, floor] = [0.38, 0.66, -0.37, -0.01, 0.06];
  // L'arc : raide au pied, rond au faîte.
  const bow = (u: number): Flat => { const a = (1 - u) * Math.PI; return [-0.045 + Math.cos(a) * half * (1 + 0.04 * Math.sin(a)), 0.03 + Math.sin(a) ** 0.82 * high]; };
  const vaulted: Spot = (u, v) => { const [x, y] = bow(clamp(u, 0, 1)); return [x, y, lerp(z1, z0, v) + (1 - v) * 0.07 * Math.sin(clamp(u, 0, 1) * Math.PI)]; };
  const folds = 5;
  const folded: Spot = (u, v) => { const k = clamp(u, 0, 1) * folds * 2; const up = 1 - Math.abs((k % 2) - 1); return [lerp(0.05, 0.57, clamp(u, 0, 1)), lerp(0.5, 0.415, v) + up * 0.055, lerp(0.345, -0.06, v)]; };
  return {
    seed: 3035,
    base: (b) => {
      plaza(b, (a) => 0.6 + 0.015 * Math.sin(a * 2 + 0.8), TERRAZZO, '#93b24d', 6, 0.88);
      b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(-0.045, 0, (z0 + z1) / 2 + 0.02, () => loft(b, oblong(0.84, 0.43, 0.05, 2), [[0, -0.2], [0, floor - 0.01], [-0.01, floor]]));
      b.use(mix(TERRAZZO, MINT, 0.55), { vary: 0.02, snow: 0.6 }).move(-0.045, floor + 0.002, (z0 + z1) / 2 + 0.03, () => b.face([[-0.35, 0, 0.16], [0.35, 0, 0.16], [0.35, 0, -0.16], [-0.35, 0, -0.16]]));
    },
    walls: (b) => {
      // Le fond : verre, teck et menthe, dehors comme dedans.
      const n = 10;
      for (const out of [0, 1]) for (let k = 0; k < n; k++) {
        const [p, q] = [bow(lerp(0.03, 0.97, k / n)), bow(lerp(0.03, 0.97, (k + 1) / n))];
        const kind = [TEAK, SEA, MINT, SEA, LAMP][(k * 3) % 5];
        const z = z0 + (out ? 0.03 : 0.045);
        const quad: Vec3[] = [[p[0], floor, z], [q[0], floor, z], [q[0], q[1] - 0.02, z], [p[0], p[1] - 0.02, z]];
        b.use(kind, { vary: 0.03, snow: 0, glow: kind === LAMP ? 2 : kind === SEA ? 1 : 0 }).face(out ? [...quad].reverse() : quad);
        if (!k) continue;
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        bar(b, [p[0], floor, z0 + 0.0375], [p[0], p[1] - 0.02, z0 + 0.0375], 0.014, 0.034, [1, 0, 0]);
      }
      // Les rayonnages.
      b.use(SHELLAC, { vary: 0, snow: 0.2 });
      for (const y of [0.2, 0.36]) b.move(-0.045, y, z0 + 0.12, () => b.box(0.6, 0.014, 0.12, { bevel: 0 }));
      for (const x of [-0.335, -0.045, 0.245]) b.tube([[x, floor, z0 + 0.175], [x, 0.44, z0 + 0.175]], 0.008, 4);
    },
    roof: (b) => {
      shell(b, vaulted, 15, 2, 0.03, () => b.use(SHELLAC, { vary: 0, snow: 0.9 }), () => b.use(mix(SHELLAC, '#c9b48c', 0.35), { vary: 0, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.8 }));
      // Le collier, tendu sur la voûte : les dents pointent vers l'arrière.
      frieze(b, (u, v) => vaulted(1 - u, 1 - v), 0.42, 0.985, 15, 0.006, 0.2);
      b.use(MINT, { vary: 0, snow: 0.5 }).tube(Array.from({ length: 16 }, (_, k) => { const p = vaulted(k / 15, 0); return [p[0], p[1] - 0.012, p[2] + 0.004] as Vec3; }), 0.017, 5);
      // L'auvent plié : une dent de scie de plus.
      shell(b, folded, folds * 2, 1, 0.014, (i) => (Math.floor(i / 2) % 2 ? cream(b, 0) : team(b, 0)), () => b.use(SHELLAC, { vary: 0, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.8 }));
      b.use(SHELLAC, { vary: 0, snow: 0.2 });
      for (const x of [0.13, 0.49]) for (const s of [-1, 1]) b.tube([[x, 0.02, 0.27], [x + s * 0.045, 0.488, 0.27]], [0.007, 0.011], 5);
    },
    craft: (b) => {
      const goods = [MUSTARD, CORAL, MINT, SHELLAC];
      for (const [row, y] of [[0, 0.214], [1, 0.374], [2, floor]]) for (let k = 0; k < 5; k++) if ((row !== 1 || (k > 0 && k < 4)) && (k * 2 + row) % 5 !== 4) b.move(-0.285 + k * 0.12 + (b.random() - 0.5) * 0.02, y, z0 + 0.12, () => crate(b, 0.09, 0.075 + b.random() * 0.035, 0.09, goods[(k + row * 2) % 4], (k + row) % 2 ? TEAK : SHELLAC));
      b.move(-0.03, 0.034, 0.2, () => b.turn(-2.5, () => b.size(1.12, 1.12, 1.12, () => forklift(b))));
      // Les troncs, cerclés d'acier, sur leur berceau.
      trunks(b, -0.43, 0.05, 0.1, { n: 4, rows: 3, r: 0.033, len: 0.25, bark: ['#b0753f', '#c08650'], cut: '#efcf9c', jag: 0.01 });
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
      for (const z of [0.15, 0.3]) for (const path of [[[-0.475, 0.04], [-0.468, 0.125]], [[-0.47, 0.12], [-0.38, 0.238], [-0.28, 0.238], [-0.183, 0.12]], [[-0.185, 0.125], [-0.178, 0.04]]]) b.tube(path.map(([x, y]): Vec3 => [x, y, z]), 0.0065, 4);
      // Sous l'auvent, des fûts de couleur ; devant, la pierre sur sa palette.
      for (const [x, z, c] of [[0.24, 0.12, MINT], [0.36, 0.08, ''], [0.46, 0.14, SEA], [0.34, 0.2, MUSTARD]] as const) b.move(x, 0.033, z, () => {
        b.use(c || WHITE, { tint: c ? 0 : 1, vary: 0.01, snow: 0.6 }).lathe([[0.056, 0], [0.056, 0.05], [0.06, 0.054], [0.056, 0.058], [0.056, 0.1], [0.06, 0.104], [0.056, 0.108], [0.056, 0.15], [0.05, 0.154], [0, 0.152]], 12);
      });
      b.use(TEAK, { vary: 0.05, snow: 0.4 }).move(0.31, 0.034, 0.395, () => b.turn(-0.35, () => b.box(0.27, 0.02, 0.19, { bevel: 0 })));
      squared(b, 0.31, 0.054, 0.395, -0.35, ['#efe5d0', '#dccfb6', '#c9d8cc'], 7, 0.8);
    },
    decor: (b) => {
      // L'enseigne : une flèche qui plonge vers l'entrée, bordée d'ampoules, une étoile au bout.
      b.move(-0.5, 0, -0.02, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.4 });
        for (const x of [0, 0.075]) b.tube([[x, -0.1, 0], [x, 1.02 - x, 0]], 0.012, 6);
        const outline: Flat[] = [[-0.06, 0.92], [-0.02, 1.02], [0.1, 1.06], [0.24, 1.0], [0.3, 0.87], [0.355, 0.88], [0.27, 0.73], [0.15, 0.84], [0.205, 0.85], [0.17, 0.92], [0.09, 0.945], [0.03, 0.9]];
        const line = [...outline].reverse();
        for (const side of [1, -1]) b.turn(side > 0 ? 0 : Math.PI, () => {
          const face = turned(line, side);
          b.use(SHELLAC, { vary: 0, snow: 0.5 });
          strip(b, face, 0.03);
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
          strip(b, turned(line.map((_, k) => inset(line, k, 0.014)), side), 0.036);
        });
        outline.forEach(([x, y], k) => { if (k % 2 === 0 || k > 5) b.use('#ffd98a', { glow: 2, snow: 0, vary: 0 }).move(x, y, 0, () => b.ball(0.014, 0.014, 0.042, { detail: 0 })); });
        b.move(0.0, 1.15, 0, () => starburst(b, 0.1, 12));
      });
      agave(b, 0.52, 0.03, 0.2, 0.08, 8);
      agave(b, -0.12, 0.03, 0.5, 0.07, 8);
    },
  };
})();
/** Le même contour, vu de face (1) ou de dos (-1). */
const turned = (line: readonly Flat[], side: number): Flat[] => { const at = line.map(([x, y]): Flat => [x * side, y]); return side > 0 ? at : at.reverse(); };
/** Un point du contour, rentré de `t`. */
function inset(line: readonly Flat[], k: number, t: number): Flat {
  const n = line.length;
  const [a, p, c] = [line[(k + n - 1) % n], line[k], line[(k + 1) % n]];
  const [l, m] = [Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(c[0] - p[0], c[1] - p[1])];
  const [n1, n2]: Flat[] = [[-(p[1] - a[1]) / l, (p[0] - a[0]) / l], [-(c[1] - p[1]) / m, (c[0] - p[0]) / m]];
  const k2 = Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
  return [p[0] + ((n1[0] + n2[0]) / k2) * t, p[1] + ((n1[1] + n2[1]) / k2) * t];
}
/** Une plaque au contour creux : le devant est découpé en oreilles, puis la tranche. */
function strip(b: Builder, line: readonly Flat[], depth: number): void {
  const left = line.map((_, k) => k);
  const turn = (a: Flat, c: Flat, d: Flat): number => (c[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (c[1] - a[1]);
  for (let guard = 0; left.length > 3 && guard < 200; guard++) {
    const k = guard % left.length;
    const [i, j, l] = [left[(k + left.length - 1) % left.length], left[k], left[(k + 1) % left.length]];
    const [p, q, r] = [line[i], line[j], line[l]];
    if (turn(p, q, r) <= 0 || left.some((o) => o !== i && o !== j && o !== l && turn(p, q, line[o]) >= 0 && turn(q, r, line[o]) >= 0 && turn(r, p, line[o]) >= 0)) continue;
    b.face([[p[0], p[1], depth], [q[0], q[1], depth], [r[0], r[1], depth]]);
    left.splice(k, 1);
  }
  b.face(left.map((k): Vec3 => [line[k][0], line[k][1], depth]));
  line.forEach(([x, y], k) => { const [u, v] = line[(k + 1) % line.length]; b.face([[x, y, depth], [x, y, 0], [u, v, 0], [u, v, depth]], 0.93); });
}

// ------------------------------------------------------ dépôt, stellaire (6)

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
/** Un petit drone : un galet de céramique, quatre anneaux. */
function drone(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    ceramic(b);
    b.ball(0.052, 0.03, 0.062, { detail: 1 });
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.5 }).move(0, 0.018, 0, () => b.lathe([[0.034, 0], [0.022, 0.014], [0, 0.018]], 10));
    b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0, 0.004, 0.054, () => b.ball(0.016, 0.012, 0.012, { detail: 0 }));
    for (let k = 0; k < 4; k++) b.turn((k + 0.5) * (TAU / 4), () => {
      honey(b);
      b.tube([[0, 0.004, 0.035], [0, 0.018, 0.085]], 0.007, 4);
      b.move(0, 0.018, 0.115, () => {
        b.use(CERAMIC, { vary: 0, snow: 0.4 }).lathe([[0.034, -0.006], [0.043, 0], [0.034, 0.006], [0.034, -0.006]], 11);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.01, -0.006], [0.01, 0.006], [0, 0.009]], 6);
        for (const a of [0, 1]) b.turn(a * (Math.PI / 2) + 0.4, () => b.box(0.066, 0.003, 0.008, { bevel: 0 }));
      });
    });
  });
}

/** Les coques : trois coquilles de céramique posées l'une sur l'autre, pleines de caisses rondes, un nid de drones au sommet. */
const pods: Parts = (() => {
  const lobes: ReadonlyArray<readonly [number, number, number, number, number]> = [[-0.235, 0.275, -0.14, 0.225, -0.18], [0.215, 0.275, -0.15, 0.225, 0.2], [-0.02, 0.655, -0.17, 0.215, 0]];
  const skin = (r: number): Spot => (u, v) => { const f = lerp(1.0, Math.PI, clamp(v, 0, 1)); const q = r * Math.sin(f) * (1 + 0.06 * Math.cos(u * TAU)); return [Math.sin(u * TAU) * q, Math.cos(u * TAU) * q, r * 1.12 * Math.cos(f)]; };
  const inPod = (b: Builder, k: number, draw: (r: number) => void): void => { const [x, y, z, r, yaw] = lobes[k]; b.move(x, y, z, () => b.turn(yaw, () => b.pitch(-0.24, () => draw(r)))); };
  return {
    seed: 3036,
    base: (b) => {
      plaza(b, (a) => 0.6 + 0.015 * Math.sin(a * 2 + 0.8), '#ede3d3', '#8fb552', 6, 0.86);
      b.move(0, 0, -0.13, () => b.size(1, 1, 0.68, () => { ceramic(b); b.lathe([[0.5, -0.2], [0.5, 0.045], [0.482, 0.062], [0.3, 0.064]], 28); honey(b); b.lathe([[0.44, 0.0655], [0, 0.066]], 24); }));
    },
    walls: (b) => {
      for (let k = 0; k < 3; k++) inPod(b, k, (r) => {
        shell(b, skin(r), 16, 6, 0.018, (i, j) => (j > 1 ? ceramic(b) : i % 2 ? cream(b, 0) : team(b, 0)), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
        // La tablette, et une lueur au fond.
        b.pitch(0.24, () => { b.use('#d8a76c', { vary: 0.03, snow: 0.2 }).move(0, -r * 0.42, 0.01, () => b.lathe([[r * 0.84, -0.012], [r * 0.84, 0.002], [0, 0.003]], 16)); });
        b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).tube(Array.from({ length: 9 }, (_, i): Vec3 => { const a = ((i - 4) / 4) * 1.0; return [Math.sin(a) * r * 0.86, Math.cos(a) * r * 0.86, r * 0.32]; }), 0.009, 4);
      });
      // Trois pieds de bois sous les coques, une tige qui les relie.
      honey(b);
      for (const [x, z] of [[-0.24, -0.02], [0.215, -0.02], [-0.24, -0.27], [0.215, -0.27]]) b.tube([[x, 0.05, z], [x * 1.02, 0.12, z * 0.96]], [0.03, 0.02], 6);
    },
    roof: (b) => {
      // Les dents du collier peint au bord de chaque coque : elles pointent vers l'arrière.
      for (let k = 0; k < 3; k++) inPod(b, k, (r) => {
        const on = (i: number, j: number): Vec3 => over(skin(r), i / 16, j / 6, 0.004);
        for (let i = 0; i < 16; i += 2) { team(b, 0); b.face([on(i, 2), on(i + 1, 2), along(on(i, 3), on(i + 1, 3), 0.5)]); }
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(Array.from({ length: 17 }, (_, i) => on(i, 5)), 0.007, 4);
      });
      // La piste des drones.
      b.move(-0.02, 0.88, -0.17, () => {
        ceramic(b);
        b.lathe([[0.05, -0.06], [0.08, -0.01], [0.172, 0.01], [0.177, 0.022], [0.162, 0.026]], 20);
        b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.6 }).lathe([[0.163, 0.0255], [0.075, 0.0265]], 20);
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.076, 0.0262], [0.062, 0.0275]], 18);
        ceramic(b);
        b.lathe([[0.063, 0.027], [0, 0.028]], 14);
        b.move(0, 0.035, 0, () => b.roll(0.05, () => halo(b, 0.232, 0.036, 16)));
        for (let k = 0; k < 3; k++) b.turn((k * TAU) / 3 + 0.5, () => { honey(b); b.tube([[0, 0.0, 0.12], [0, 0.022, 0.18], [0, 0.045, 0.216]], [0.012, 0.01, 0.008], 5); });
      });
      porch(b, 0.3, 0.45, [0.47, -0.02], [0.37, 0.345], 7, (x, z) => { honey(b); b.tube([[x, 0.0, z - 0.04], [x, 0.22, z - 0.01], [x, 0.385, z + 0.02]], [0.015, 0.012, 0.009], 6); });
    },
    craft: (b) => {
      for (const [k, x, z, s, own] of [[0, -0.075, 0.03, 0.95, 0], [0, 0.055, 0.05, 1.05, 1], [0, 0.0, -0.08, 1.1, 0], [1, -0.06, 0.05, 1.05, 0], [1, 0.07, 0.03, 0.95, 1], [1, 0.01, -0.08, 1.1, 0], [2, -0.05, 0.04, 1, 1], [2, 0.065, 0.04, 0.95, 0], [2, 0.0, -0.07, 1.05, 0]] as const) {
        const [px, py, pz, r, yaw] = lobes[k];
        b.move(px, py - r * 0.42 + 0.003, pz, () => b.turn(yaw, () => b.move(x, 0, z, () => drumlet(b, s, !!own))));
      }
      b.move(-0.02, 0.945, -0.17, () => b.turn(0.5, () => drone(b, 0.95)));
      // Un autre arrive, une caisse au bout de son fil.
      b.move(0.33, 0.79, 0.08, () => b.turn(-0.6, () => b.roll(0.08, () => { drone(b, 1); b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube([[0, -0.02, 0], [0.004, -0.09, 0]], 0.004, 3); b.move(0.004, -0.175, 0, () => drumlet(b, 0.95, true)); })));
      // Le bois, lisse, dans son berceau de céramique ; les pierres dans une vasque.
      trunks(b, -0.42, 0.055, 0.17, { n: 4, rows: 3, r: 0.034, len: 0.22, bark: ['#c08a55', '#cf9a5f'], cut: '#f3dcb2', jag: 0.008 });
      ceramic(b);
      for (const z of [0.2, 0.35]) b.tube([[-0.5, 0.115, z], [-0.462, 0.05, z], [-0.32, 0.034, z], [-0.178, 0.05, z], [-0.14, 0.115, z]], [0.004, 0.014, 0.014, 0.014, 0.004], 6);
      b.move(0.33, 0.03, 0.42, () => {
        ceramic(b);
        b.lathe([[0.08, 0], [0.125, 0.045], [0.132, 0.062], [0.118, 0.062], [0.1, 0.04], [0, 0.036]], 16);
        for (let k = 0; k < 11; k++) { const f = Math.sqrt((k + 0.5) / 11); rock(b, Math.sin(k * 2.4) * f * 0.085, 0.072 + (1 - f) * 0.07, Math.cos(k * 2.4) * f * 0.085, 0.046, ['#a9b4b6', '#c9bfb0', '#8fa0a6'][k % 3]); }
      });
      b.move(0.24, 0.032, 0.17, () => drumlet(b, 1.3));
      b.move(0.39, 0.032, 0.18, () => drumlet(b, 1.2, true));
      b.move(0.24, 0.162, 0.17, () => drumlet(b, 1.05, true));
    },
    decor: (b) => {
      for (const [x, y, z, s] of [[0.0, 0.09, 0.07, 0.05], [-0.49, 0.05, -0.12, 0.055], [0.5, 0.05, -0.05, 0.055], [-0.02, 0.5, -0.02, 0.05], [0.09, 0.05, 0.48, 0.045]]) shrub(b, x, y, z, s, 13, '#6b9f49', '#c6de84');
      for (let k = 0; k < 7; k++) b.use(k % 2 ? '#a9cf68' : '#7fb04f', { vary: 0.1, sway: 0.03, snow: 0.6 }).blade([-0.07 + k * 0.018, 0.5, 0.01], [(k - 3) * 0.14, -1, 0.5], 0.14 - (k % 3) * 0.025, 0.03, [0, 0.4, 1], 1, 0.03, 0.03);
    },
  };
})();

// ------------------------------------------------------------- champ : la terre

/** Le bord du champ, le même depuis l'âge de pierre. */
const FIELD = (a: number): number => 0.735 + 0.045 * Math.sin(a * 2 + 0.7) + 0.03 * Math.sin(a * 3 + 2.2);
const SOIL = '#7d5b3b';
/** Ce bord, rétréci de `f` : `u` en tours, 0 devant, un quart à droite. */
const verge = (f: number): Plan => (u) => [Math.sin(u * TAU) * FIELD(u * TAU) * f, Math.cos(u * TAU) * FIELD(u * TAU) * f];
const inside = ([x, z]: Flat, margin: number): boolean => Math.hypot(x, z) < FIELD(Math.atan2(x, z)) - margin;
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
type Sow = (p: Vec3, k: number, way: number) => void;

/** Un profil tiré le long d'un tracé au sol : billon, rigole, bordure. Le profil se lit de gauche à droite ; `ends` écrase les bouts. */
function ribbon(b: Builder, line: readonly Flat[], profile: readonly Flat[], paint: (k: number) => void, ends = 1, y0 = 0.03): void {
  const n = line.length;
  if (n < 2) return;
  const loop = Math.hypot(line[0][0] - line[n - 1][0], line[0][1] - line[n - 1][1]) < 1e-6;
  const cut = line.map(([x, z], k) => {
    const [p, q] = [line[k ? k - 1 : loop ? n - 2 : 0], line[k < n - 1 ? k + 1 : loop ? 1 : n - 1]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const low = !loop && (k === 0 || k === n - 1) ? ends : 1;
    return profile.map(([w, y]): Vec3 => [x + ((q[1] - p[1]) / l) * w, y0 + (y - y0) * low, z - ((q[0] - p[0]) / l) * w]);
  });
  for (let k = 1; k < n; k++) for (let j = 1; j < profile.length; j++) { paint(j - 1); b.face([cut[k - 1][j - 1], cut[k][j - 1], cut[k][j], cut[k - 1][j]]); }
}
/** Un billon de terre et ce qu'on y sème : un plant tous les `gap`. */
function furrow(b: Builder, line: readonly Flat[], gap: number, sow?: Sow, wide = 0.05, high = 0.066): void {
  ribbon(b, line, [[-wide, 0.03], [-wide * 0.45, high], [wide * 0.45, high], [wide, 0.03]], (j) => b.use(j === 1 ? '#8d6843' : '#6b4c31', { vary: 0.09, snow: 1 }), 0.25);
  if (!sow) return;
  let left = gap * 0.6;
  for (let k = 1, i = 0; k < line.length; k++) {
    const [[x0, z0], [x1, z1]] = [line[k - 1], line[k]];
    const l = Math.hypot(x1 - x0, z1 - z0);
    for (; left < l; left += gap) sow([lerp(x0, x1, left / l) + (b.random() - 0.5) * 0.014, high - 0.012, lerp(z0, z1, left / l) + (b.random() - 0.5) * 0.014], i++, Math.atan2(x1 - x0, z1 - z0));
    left -= l;
  }
}
/** La part d'un tracé qui tient dans le champ ; `free` peut en retirer un morceau. */
function clip(line: readonly Flat[], margin: number, free: (p: Flat) => boolean = () => true): Flat[][] {
  const runs: Flat[][] = [];
  let run: Flat[] = [];
  for (const p of line) { if (inside(p, margin) && free(p)) run.push(p); else { if (run.length > 2) runs.push(run); run = []; } }
  if (run.length > 2) runs.push(run);
  return runs;
}

// ------------------------------------------------------- champ : ce qui pousse

/** Une rosette de feuilles : `rise` les dresse, `droop` les fait retomber. */
function rosette(b: Builder, [x, y, z]: Vec3, n: number, long: number, wide: number, rise: number, tones: readonly string[], droop = 0.02, sway = 0.03): void {
  const spin = b.random() * TAU;
  for (let k = 0; k < n; k++) {
    const a = spin + (k / n) * TAU;
    b.use(tones[k % tones.length], { sway, vary: 0.09, snow: 0.8 }).blade([x, y, z], [Math.cos(a), rise, Math.sin(a)], long * (0.9 + b.random() * 0.25), wide, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.95, sway, droop);
  }
}
/** Une petite boule à cinq pans, sans dessous : un fruit, une fleur, un cœur de chou. */
function bead(b: Builder, x: number, y: number, z: number, r: number, h = r): void {
  const at = (k: number, f: number, up: number): Vec3 => [x + Math.sin((k * TAU) / 5) * r * f, y + up * h, z + Math.cos((k * TAU) / 5) * r * f];
  for (let k = 0; k < 5; k++) b.face([at(k, 1, -0.35), at(k + 1, 1, -0.35), at(k + 1, 0.68, 0.75), at(k, 0.68, 0.75)], 0.94);
  b.face([0, 1, 2, 3, 4].map((k) => at(k, 0.68, 0.75)));
}
/** Le blé, déjà blond : trois tiges, trois épis. */
const wheat = (b: Builder, h = 0.13, ear = '#f0cd62'): Sow => ([x, y, z]) => {
  for (let k = 0; k < 3; k++) {
    const a = b.random() * TAU;
    const tall = h * (0.85 + b.random() * 0.35);
    b.use('#c3b04c', { sway: 0.07, vary: 0.08, snow: 0.5 }).blade([x, y, z], [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], tall, 0.02, [Math.cos(a), 0.8, Math.sin(a)], 0.95);
    b.use(ear, { sway: 0.08, vary: 0.07, snow: 0.6 }).blade([x + Math.cos(a) * 0.28 * tall, y + tall * 0.88, z + Math.sin(a) * 0.28 * tall], [Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6], 0.1, 0.03, [Math.cos(a), 0.7, Math.sin(a)], 1, 0.09, 0.015);
  }
};
/** Le chou : de larges feuilles autour d'un cœur rond. */
const cabbage = (b: Builder, s = 1, leaves: readonly string[] = ['#6fa552', '#86b962'], heart = '#c4de8c'): Sow => (p) => {
  rosette(b, p, 5, 0.075 * s, 0.07 * s, 0.6, leaves, 0.02, 0.015);
  b.use(heart, { vary: 0.05, snow: 0.8 });
  bead(b, p[0], p[1] + 0.02 * s, p[2], 0.036 * s, 0.034 * s);
};
/** Des feuilles seules : salades, fanes, jeunes pousses. */
const greens = (b: Builder, tones: readonly string[], n = 5, long = 0.075, wide = 0.05, rise = 0.9): Sow => (p) => rosette(b, p, n, long, wide, rise, tones);
/** Une plante basse et ses fruits, ou ses fleurs. */
const berries = (b: Builder, tones: readonly string[], fruit: readonly string[], n = 2, r = 0.017, lift = 0.03, glow: 0 | 1 | 2 = 0): Sow => (p, k) => {
  rosette(b, p, 4, 0.065, 0.05, 0.7, tones);
  for (let q = 0; q < n; q++) { const a = k * 1.9 + q * 2.6; b.use(fruit[(k + q) % fruit.length], { vary: 0.05, snow: 0.6, glow }); bead(b, p[0] + Math.sin(a) * 0.03, p[1] + lift, p[2] + Math.cos(a) * 0.03, r); }
};

// ------------------------------------------------------- champ : l'épouvantail

interface Costume { x?: number; y?: number; z?: number; yaw?: number; s?: number; stick?: string; coat?: () => void; hem?: () => void; face?: string; hands?: () => void; eyes?: () => void; hat: () => void; extra?: () => void }
/** L'épouvantail : le même pantin aux bras ouverts depuis le premier champ, habillé à la mode de son âge. */
function scarecrow(b: Builder, o: Costume): void {
  const { x = 0.02, y = 0, z = -0.05, yaw = 0.2, s = 1, stick = WOOD_DARK, coat = () => team(b, 0.01), hem = () => cream(b, 0.01), face = '#e6cd98', eyes = () => b.use('#3a2a22', { snow: 0 }) } = o;
  const hands = o.hands ?? ((): void => { for (const q of [-1, 1]) for (let k = 0; k < 5; k++) b.use('#e8c06a', { vary: 0.12, sway: 0.03 }).blade([q * 0.18, 0.41, 0], [q, (k - 2.4) * 0.35, Math.sin(k * 2) * 0.5], 0.1, 0.02, [0, 1, 0.3]); });
  b.move(x, y, z, () => b.turn(yaw, () => b.size(0.84 * s, 0.9 * s, 0.84 * s, () => {
    pole(b, [0, -0.2, 0], [0, 0.5, 0], 0.018, stick, { around: 5, tip: 'none', bend: 0 });
    pole(b, [-0.24, 0.4, 0], [0.24, 0.42, 0], 0.014, stick, { around: 5, both: true });
    coat();
    b.move(0, 0.17, 0, () => b.lathe([[0, 0.02], [0.125, 0], [0.09, 0.15], [0.055, 0.26], [0, 0.27]], 10));
    for (const q of [-1, 1]) { coat(); b.tube([[q * 0.02, 0.415, 0], [q * 0.19, 0.41, 0]], [0.055, 0.045], 7); }
    hands();
    hem();
    b.move(0, 0.25, 0, () => b.lathe([[0.108, 0], [0.113, 0.006], [0.1, 0.045], [0.093, 0.05]], 10));
    b.use(face, { vary: 0.02 }).move(0, 0.52, 0, () => b.ball(0.08, 0.082, 0.078, { detail: 1 }));
    for (const q of [-1, 1]) { eyes(); b.move(q * 0.03, 0.53, 0.07, () => b.ball(0.012, 0.015, 0.009, { detail: 0 })); }
    o.hat();
    o.extra?.();
    // Le corbeau, qui n'a jamais eu peur de lui.
    b.move(0.2, 0.455, 0, () => b.turn(-0.5, () => {
      b.use('#3d4a63', { vary: 0.03, snow: 0.6 }).move(0, 0.035, 0, () => b.pitch(-0.35, () => b.ball(0.028, 0.028, 0.05, { detail: 1 }))).move(0, 0.078, 0.032, () => b.ball(0.022, 0.022, 0.022, { detail: 0 }));
      b.use('#2f3a50', { vary: 0.03 }).blade([0, 0.03, -0.03], [0, -0.35, -1], 0.075, 0.035, [0, 1, 0]);
      b.use('#f0a53a', { vary: 0, snow: 0.2 }).move(0, 0.076, 0.05, () => b.pitch(Math.PI / 2, () => b.lathe([[0.01, 0], [0, 0.03]], 4)));
    }));
  })));
}

// ----------------------------------------------------- champ, bronze et fer (2)

const WATER = ['#58b9cf', '#6cc7d6'] as const;

/** Le jardin irrigué : le balancier puise au bassin, l'eau court entre les planches. */
const irrigated: Parts = (() => {
  const bow = (x0: number, t: number): Flat => [x0 + 0.055 * Math.sin(t * 2.6 + 0.6) + t * 0.05, t];
  const bed = (x0: number, from = -0.4): Flat[] => Array.from({ length: 15 }, (_, k): Flat => bow(x0, lerp(from, 0.72, k / 14)));
  const ditch = (b: Builder, line: readonly Flat[]): void => ribbon(b, line, [[-0.047, 0.03], [-0.036, 0.066], [-0.027, 0.051], [0.027, 0.051], [0.036, 0.066], [0.047, 0.03]], (j) => (j === 2 ? b.use(WATER[0], { glow: 1, vary: 0.03, snow: 0 }) : b.use(j % 2 ? '#b98a5c' : '#c99c6a', { vary: 0.05, snow: 0.6 })), 0.9);
  const [px, pz] = [-0.2, -0.575];
  return {
    seed: 3132,
    ao: 0.65,
    base: (b) => ground(b, FIELD, 8, SOIL, 0.034),
    walls: (b) => {
      for (const [k, u0, u1] of [[7, 0.6, 0.84], [6, 0.15, 0.35]]) wattle(b, verge(0.97), u0, u1, 0.13, k, 3);
    },
    roof: () => {},
    craft: (b) => {
      const flax: Sow = (p, k) => {
        rosette(b, p, 3, 0.11, 0.022, 2.4, ['#7ba86a', '#93bb7c'], 0, 0.05);
        for (let q = 0; q < 2; q++) { const a = k * 1.7 + q * 2.8; b.use(q ? '#6f8fe6' : '#8aa6f2', { sway: 0.05, vary: 0.05, snow: 0.5 }); bead(b, p[0] + Math.sin(a) * 0.03, p[1] + 0.1 + q * 0.012, p[2] + Math.cos(a) * 0.03, 0.02, 0.012); }
      };
      const beds: ReadonlyArray<readonly [number, number, Sow]> = [
        [-0.625, 0.066, wheat(b)], [-0.51, 0.066, wheat(b)], [-0.33, 0.07, flax], [-0.22, 0.07, flax], [-0.035, 0.098, cabbage(b)], [0.075, 0.098, cabbage(b)],
        [0.265, 0.085, greens(b, ['#a04a78', '#5f9a4a', '#c25a86'], 5, 0.08, 0.036, 1.2)], [0.375, 0.085, greens(b, ['#a04a78', '#5f9a4a', '#c25a86'], 5, 0.08, 0.036, 1.2)], [0.56, 0.07, greens(b, ['#6fae5a', '#94c96e'], 4, 0.13, 0.024, 2.6)],
      ];
      for (const [x0, gap, sow] of beds) for (const run of clip(bed(x0), 0.085, ([x, z]) => Math.hypot(x - 0.02, z + 0.05) > 0.09)) furrow(b, run, gap, sow);
      // Les rigoles, et celle qui les nourrit.
      for (const x0 of [-0.42, -0.128, 0.17, 0.467]) for (const run of clip(bed(x0, -0.44), 0.07)) ditch(b, run);
      ditch(b, clip(Array.from({ length: 15 }, (_, k): Flat => { const x = lerp(-0.56, 0.56, k / 14); return [x, -0.47 - 0.025 * Math.cos(x * 4)]; }), 0.05)[0]);
      // Le bassin de pierre.
      b.move(px, 0, pz, () => {
        b.use('#a99f90', { vary: 0.05, snow: 0.6 });
        b.lathe([[0.12, 0], [0.118, 0.075], [0.104, 0.09], [0.088, 0.085], [0.086, 0.05]], 12, { smooth: false, rough: 0.03 });
        b.use(WATER[1], { glow: 1, vary: 0, snow: 0 }).lathe([[0.087, 0.068], [0, 0.069]], 12);
      });
      // Le balancier : deux montants de bronze verdi, une longue perche, son contrepoids d'argile, son seau.
      const [head, tip, tail]: Vec3[] = [[0.13, 0.47, pz], [px, 0.68, pz + 0.01], [0.27, 0.385, pz]];
      for (const s of [-1, 1]) pole(b, [0.13, -0.15, pz + s * 0.06], [0.13, 0.51, pz + s * 0.05], 0.019, PATINA, { around: 6, bend: 0, tip: 'none' });
      for (const s of [-1, 1]) b.use(BRONZE, { glow: 1, vary: 0, snow: 0.3 }).move(0.13, 0.52, pz + s * 0.05, () => b.ball(0.024, 0.022, 0.024, { detail: 0 }));
      pole(b, [0.13, 0.46, pz - 0.075], [0.13, 0.46, pz + 0.075], 0.014, WOOD_DARK, { around: 5, both: true, bend: 0 });
      pole(b, tail, tip, 0.016, WOOD, { around: 6, both: true, bend: 0.4 });
      b.use('#b5602f', { vary: 0.05, snow: 0.4 }).move(tail[0], tail[1], tail[2], () => b.ball(0.062, 0.055, 0.058, { detail: 1, rough: 0.05 }));
      b.use(ROPE, { vary: 0.03 }).tube([[head[0], head[1] - 0.02, head[2]], [head[0], head[1] + 0.035, head[2]]], 0.026, 6).tube([tip, [tip[0], 0.3, tip[2]]], 0.0065, 4);
      b.move(tip[0], 0.2, tip[2], () => {
        b.use('#d98a4c', { glow: 1, vary: 0.02, snow: 0.2 }).lathe([[0.03, 0], [0.05, 0.05], [0.055, 0.09], [0.046, 0.086]], 10);
        b.use(WATER[1], { glow: 1, vary: 0, snow: 0 }).lathe([[0.049, 0.08], [0, 0.081]], 10);
        b.use('#d98a4c', { glow: 1, vary: 0.02, snow: 0.2 }).tube([[-0.05, 0.086, 0], [-0.03, 0.125, 0], [0.03, 0.125, 0], [0.05, 0.086, 0]], 0.006, 4);
      });
      for (let k = 0; k < 3; k++) b.use('#a9dfe6', { glow: 1, vary: 0, snow: 0 }).move(tip[0] + 0.02 * (k - 1), 0.17 - k * 0.026, tip[2] + 0.02, () => b.ball(0.008, 0.013, 0.008, { detail: 0 }));
    },
    decor: (b) => {
      // Casque à cimier, plastron, petit bouclier : un veilleur de bronze.
      scarecrow(b, {
        hat: () => {
          b.use(PATINA, { vary: 0.02, snow: 0.3 }).move(0, 0.535, -0.004, () => b.lathe([[0.092, 0.0], [0.088, 0.03], [0.055, 0.075], [0, 0.09]], 11));
          for (const s of [-1, 1]) b.move(s * 0.076, 0.5, 0.028, () => b.box(0.016, 0.085, 0.056, { bevel: 0, middle: true }));
          b.move(0, 0.497, -0.045, () => b.box(0.13, 0.09, 0.07, { bevel: 0, middle: true }));
          b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.3 }).move(0, 0.535, -0.004, () => b.lathe([[0.094, -0.014], [0.102, -0.006], [0.094, 0.006]], 11)).move(0, 0.52, 0.086, () => b.box(0.014, 0.05, 0.012, { bevel: 0, middle: true }));
          b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.6, sway: 0.01 }).move(0, 0.6, 0, () => b.turn(Math.PI / 2, () => b.slab([[-0.09, -0.02], [-0.05, 0.02], [0, 0.028], [0.05, 0.02], [0.1, -0.03], [0.125, -0.01], [0.1, 0.075], [0.03, 0.118], [-0.05, 0.105], [-0.1, 0.05]], 0.032)));
        },
        extra: () => { b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.4, 0, () => b.lathe([[0.086, 0], [0.09, 0.008], [0.05, 0.055]], 11)); b.move(-0.225, 0.37, 0.03, () => bronzeShield(b, 0.095, 11)); },
      });
      jar(b, 0.44, 0.44, 1.05, CLAY, 0.02);
      jar(b, 0.53, 0.33, 0.85, '#d9b27a', 0.02);
      jar(b, -0.02, -0.63, 0.95, '#b5602f', 0.02);
      basket(b, -0.45, 0.45, 1, '#e8c04e', 0.02);
      pennon(b, [0.36, 0, -0.55], 0.62, 0.014, 0.24);
      for (const [x, z, s] of [[-0.36, -0.55, 1.3], [-0.31, -0.62, 1.1], [0.02, -0.55, 1]]) rosette(b, [x, 0.02, z], 5, 0.16 * s, 0.02, 2.6, ['#7faa58', '#a2c46c'], 0, 0.06);
    },
  };
})();

// --------------------------------------------------------- champ, médiéval (3)

/** Les ailes du moulin : quatre longerons, leur voile rayée. */
function sails(b: Builder, long: number, wide: number): void {
  for (let k = 0; k < 4; k++) b.roll((k * Math.PI) / 2 + 0.55, () => {
    b.use(OAK, { vary: 0.05, snow: 0.3 });
    bar(b, [0, 0, 0], [0, long, 0], 0.02, 0.016, [1, 0, 0]);
    const cloths: Spot = (u, v) => [lerp(-0.012, -wide, u), lerp(long * 0.26, long, v), 0.012 + u * 0.028];
    cloth(b, (u, v) => cloths(1 - u, v), 1, 4, (_, j) => (j % 2 ? cream(b, 0) : team(b, 0)));
    b.use(OAK, { vary: 0.05, snow: 0.3 });
    bar(b, cloths(1, 0), cloths(1, 1), 0.01, 0.012, [1, 0, 0]);
    for (const v of [0, 1]) bar(b, cloths(0, v), cloths(1, v), 0.01, 0.012, [0, 1, 0]);
  });
}
/** Le moulin sur pivot : une petite maison à colombage qui tourne avec le vent. */
function postmill(b: Builder): void {
  const [w, d, y0, y1, peak] = [0.225, 0.17, 0.2, 0.6, 0.83];
  b.use(OAK, { vary: 0.06, snow: 0.3 });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { bar(b, [x * 0.11, -0.05, z * 0.075], [x * 0.02, 0.17, z * 0.02], 0.03); b.use('#a2967f', { vary: 0.05, snow: 0.5 }).move(x * 0.11, 0, z * 0.075, () => b.box(0.046, 0.08, 0.046, { bevel: 0 })).use(OAK, { vary: 0.06, snow: 0.3 }); }
  b.lathe([[0.034, 0], [0.034, 0.21]], 7);
  b.use(PLASTER, { vary: 0.012, snow: 0.2 });
  loft(b, square(w, d), [[-0.02, y0 - 0.02], [0, y0], [0, y1]], false);
  b.face([[-w / 2, y0 - 0.02, -d / 2], [w / 2, y0 - 0.02, -d / 2], [w / 2, y0 - 0.02, d / 2], [-w / 2, y0 - 0.02, d / 2]]);
  walls(b, w, d, (len, side) => {
    framed(b, len, y0, y1, 2, { brace: side === 0 ? 'none' : 'cross', t: 0.024 });
    if (side % 2) return;
    b.use(PLASTER, { vary: 0.012, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, side ? [[-len / 2, y1], [len / 2, y1], [0, peak - 0.03]] : [[-len / 2, y1], [len / 2, y1], [0, peak - 0.03]], 0.03));
    if (side) b.move(0, y0 + 0.02, 0.004, () => sash(b, 0.08, 0.17, { frame: OAK, pane: '#8a5f3a', bars: [1, 0], edge: 0.014 }));
    else for (const s of [-1, 1]) b.move(s * 0.055, y0 + 0.11, 0.004, () => sash(b, 0.05, 0.08, { frame: OAK, lit: true, bars: [1, 1], edge: 0.01 }));
  });
  b.turn(Math.PI / 2, () => {
    const roof = slopes(0.24, 0.31, y1 - 0.03, peak, 0.02);
    for (const s of roof) {
      tiles(b, s, { rows: 5, wide: 0.062, tip: 0.12, paint: ringed(b, TILE, [1, 2], [3]) });
      b.use(OAK, { vary: 0.03, snow: 0.6 });
      for (const u of [0, 1]) b.tube([0, 0.5, 1].map((v) => { const p = s(u, v); return [p[0] * 1.01, p[1], p[2]] as Vec3; }), 0.014, 4);
    }
    coping(b, (f) => [-0.125 + f * 0.22, peak + 0.012, 0], 4, 0.024, () => b.use(TILE[2], { vary: 0.07 }));
  });
  // La queue, qui sert à tourner le moulin.
  b.use(OAK, { vary: 0.06, snow: 0.3 });
  b.move(0, y1 + 0.02, d / 2, () => {
    b.pitch(Math.PI / 2, () => b.lathe([[0.02, 0], [0.02, 0.05], [0.03, 0.052], [0.03, 0.078], [0, 0.088]], 7));
    b.move(0, 0, 0.055, () => sails(b, 0.34, 0.095));
  });
}
/** Une barrière de perches fendues. */
function rails(b: Builder, u0: number, u1: number, n: number): void {
  const at = (k: number, y: number): Vec3 => { const [x, z] = verge(0.965)(lerp(u0, u1, k / n)); return [x, y, z]; };
  for (let k = 0; k <= n; k++) pole(b, at(k, -0.12), at(k, 0.15 + b.random() * 0.02), 0.016, WOOD, { around: 5 });
  for (let k = 0; k < n; k++) for (const y of [0.065, 0.122]) { const [p, q] = [at(k, y + (b.random() - 0.5) * 0.014), at(k + 1, y + (b.random() - 0.5) * 0.014)]; b.use(k % 2 ? '#b98f58' : '#a87c50', { vary: 0.08, snow: 0.6 }).tube([along(q, p, 1.08), along(p, q, 1.08)], 0.011, 4); }
}

/** Les trois soles : le blé, les choux, la jachère en fleur, sous les ailes du moulin. */
const strips: Parts = (() => {
  const bow = (x0: number, t: number): Flat => [x0 + 0.05 * Math.sin(t * 2.4 + 0.4), t];
  const line = (x0: number, from = -0.62): Flat[] => Array.from({ length: 16 }, (_, k): Flat => bow(x0, lerp(from, 0.72, k / 15)));
  return {
    seed: 3133,
    ao: 0.65,
    base: (b) => {
      ground(b, FIELD, 8, SOIL, 0.034);
      // Les chemins d'herbe entre les soles, et le pré du moulin.
      for (const [x0, w] of [[-0.205, 0.035], [0.285, 0.035]]) for (const run of clip(line(x0), 0.05)) ribbon(b, run, [[-w - 0.012, 0.028], [-w, 0.053], [w, 0.053], [w + 0.012, 0.028]], (j) => b.use(j === 1 ? '#8aa84a' : '#6f8a3c', { vary: 0.07, snow: 0.8 }), 0.3);
      b.use('#8aa84a', { vary: 0.05, snow: 0.8 }).move(0.14, 0, -0.57, () => b.size(1.5, 1, 0.8, () => b.lathe([[0.2, 0.03], [0.18, 0.054], [0, 0.058]], 13, { rough: 0.05 })));
    },
    walls: (b) => { rails(b, 0.63, 0.86, 6); rails(b, 0.13, 0.32, 5); },
    roof: () => {},
    craft: (b) => {
      const off = ([x, z]: Flat): boolean => Math.hypot(x - 0.02, z + 0.05) > 0.085 && Math.hypot((x - 0.14) / 1.5, (z + 0.57) / 0.8) > 0.21 && Math.hypot(x + 0.47, z + 0.42) > 0.15;
      for (const x0 of [-0.625, -0.53, -0.435, -0.34]) for (const run of clip(line(x0), 0.08, off)) furrow(b, run, 0.062, wheat(b, 0.14), 0.045);
      for (const [k, x0] of [-0.1, 0.02, 0.14].entries()) for (const run of clip(line(x0), 0.08, off)) furrow(b, run, 0.102, k === 1 ? cabbage(b, 1.05, ['#7a5590', '#6a8a5c', '#8e66a2'], '#b07fc0') : cabbage(b, 1.05));
      // La jachère : trèfle et coquelicots.
      const clover = berries(b, ['#7fae4a', '#94c05a'], ['#ea4a3c', '#f6f0dc', '#f08a9a'], 1, 0.017, 0.062);
      for (const x0 of [0.4, 0.5, 0.6]) for (const run of clip(line(x0), 0.08, off)) furrow(b, run, 0.075, (p, k, way) => { clover(p, k, way); if (k % 2) rosette(b, p, 3, 0.06, 0.04, 0.8, ['#8dba52']); }, 0.052, 0.058);
      b.move(0.147, 0, -0.603, () => b.turn(-0.24, () => postmill(b)));
      // La meule, son capuchon de toile.
      b.move(-0.47, 0, -0.42, () => {
        b.use('#dcae56', { vary: 0.05, snow: 0.6 }).lathe([[0.128, 0.02], [0.138, 0.07], [0.118, 0.15], [0.07, 0.225], [0.02, 0.265]], 11, { rough: 0.06 });
        for (let k = 0; k < 14; k++) { const a = k * 2.4; const y = 0.06 + (k / 14) * 0.17; b.use(k % 2 ? '#f0cd62' : '#c99a44', { vary: 0.08, sway: 0.01, snow: 0.6 }).blade([Math.cos(a) * (0.148 - y * 0.2), y, Math.sin(a) * (0.148 - y * 0.2)], [Math.cos(a) * 0.5, -1, Math.sin(a) * 0.5], 0.075, 0.03, [Math.cos(a), 0.4, Math.sin(a)]); }
        for (let k = 0; k < 8; k++) { const [a, c] = [(k / 8) * TAU, ((k + 1) / 8) * TAU]; const p = (t: number, r: number, y: number): Vec3 => [Math.sin(t) * r, y, Math.cos(t) * r]; (k % 2 ? cream : team)(b, 0); b.face([p(a, 0.105, 0.19), p(c, 0.105, 0.19), p(c, 0.02, 0.285), p(a, 0.02, 0.285)]).face([p(a, 0.105, 0.19), p((a + c) / 2, 0.13, 0.142), p(c, 0.105, 0.19)]); }
        b.use(OAK, { snow: 0.3 }).lathe([[0.022, 0.283], [0.012, 0.34], [0, 0.345]], 5);
      });
      // Les gerbes de la moisson, en faisceaux au bord.
      for (const [x, z, s] of [[-0.54, 0.38, 0.85], [-0.46, 0.45, 0.75], [0.51, 0.41, 0.8]]) sheaf(b, x, 0.03, z, s, x * 3);
    },
    decor: (b) => {
      // Le capuchon à longue pointe, la pèlerine à dents.
      scarecrow(b, {
        hat: () => {
          b.use('#dc9c3c', { vary: 0.02, snow: 0.6 });
          b.move(0, 0.52, -0.012, () => b.lathe([[0.086, -0.04], [0.098, 0.015], [0.085, 0.07], [0.045, 0.105], [0, 0.115]], 10));
          b.tube([[0, 0.6, -0.03], [0, 0.625, -0.085], [0.01, 0.57, -0.135], [0.015, 0.5, -0.14]], [0.055, 0.036, 0.022, 0.004], 6);
          b.use('#e6cd98', { vary: 0.02 }).move(0, 0.515, 0.03, () => b.ball(0.058, 0.064, 0.062, { detail: 1 }));
          for (const s of [-1, 1]) b.use('#3a2a22', { snow: 0 }).move(s * 0.026, 0.525, 0.088, () => b.ball(0.011, 0.014, 0.008, { detail: 0 }));
        },
        extra: () => {
          for (let k = 0; k < 9; k++) { const [a, c] = [(k / 9) * TAU, ((k + 1) / 9) * TAU]; const p = (t: number, r: number, y: number): Vec3 => [Math.sin(t) * r, y, Math.cos(t) * r]; b.use(k % 2 ? '#dc9c3c' : '#e8b458', { vary: 0.02, snow: 0.5, sway: 0.005 }); b.face([p(a, 0.1, 0.42), p(c, 0.1, 0.42), p(c, 0.05, 0.475), p(a, 0.05, 0.475)]).face([p(a, 0.1, 0.42), p((a + c) / 2, 0.112, 0.37), p(c, 0.1, 0.42)]); }
          for (const [x, y, z] of [[0.045, 0.31, 0.082], [-0.05, 0.225, 0.108]]) b.use('#e0ab46', { vary: 0.04, sway: 0.01 }).move(x, y, z, () => b.pitch(-0.22, () => b.turn(x * 6, () => b.box(0.045, 0.045, 0.008, { bevel: 0, middle: true }))));
        },
      });
      basket(b, 0.41, 0.52, 1, '#8fbf45', 0.02);
      shrub(b, 0.44, 0.06, -0.52, 0.07, 12);
      shrub(b, -0.24, 0.06, -0.63, 0.06, 10);
      blooms(b, 5, (k) => [0.42 + (k % 3) * 0.03, 0.11 + (k % 2) * 0.02, -0.5 + (k % 2) * 0.03], 0.015, ['#ffffff', '#ff8fb0']);
    },
  };
})();

// ------------------------------------------------------- champ, industriel (4)

/** Une serre en berceau qui suit le bord du champ : soubassement de brique, vitres, fers blancs, stores rayés. */
function conservatory(b: Builder, spread: number, n: number, free: (a: number) => boolean): void {
  const cut: readonly Flat[] = [[0.7, 0.085], [0.695, 0.17], [0.665, 0.235], [0.605, 0.262], [0.545, 0.235], [0.515, 0.17], [0.51, 0.085]];
  const at = (i: number, [r, y]: Flat, out = 0): Vec3 => { const a = Math.PI + lerp(-spread, spread, i / n); const f = r + (r - 0.605) * out; return [Math.sin(a) * f, y + (y > 0.2 ? out * 0.06 : 0), Math.cos(a) * f]; };
  const open = (i: number): boolean => i >= 0 && i < n && free(lerp(-spread, spread, (i + 0.5) / n));
  for (let i = 0; i < n; i++) if (open(i)) {
    // Le soubassement : dehors, dedans, et son appui de pierre.
    for (const [r, far] of [[0.708, 0.69], [0.502, 0.52]]) {
      const quads = [[at(i, [r, 0]), at(i + 1, [r, 0]), at(i + 1, [r, 0.09]), at(i, [r, 0.09])], [at(i, [r, 0.09]), at(i + 1, [r, 0.09]), at(i + 1, [far, 0.09]), at(i, [far, 0.09])]];
      quads.forEach((q, k) => (k ? b.use(DRESSED, { vary: 0.02, snow: 0.6 }) : b.use(BRICK, { vary: 0.03, snow: 0.2 })).face(r > far ? q : [...q].reverse()));
    }
    // Les vitres : on devine les plantes derrière celles du bas.
    for (let j = 1; j < cut.length; j++) {
      const low = j === 1 || j === cut.length - 1;
      const lit = !low && (i * 3 + j) % 7 === 0;
      b.use(low ? mix(GLASS, '#5fa04a', 0.35 + b.random() * 0.4) : lit ? LAMP : mix(GLASS, '#dff2ee', b.random() * 0.35), { glow: lit ? 2 : 1, vary: 0.03, snow: low ? 0 : 0.3 }).face([at(i, cut[j - 1]), at(i + 1, cut[j - 1]), at(i + 1, cut[j]), at(i, cut[j])]);
    }
    // Le store rayé, côté cour, le bas en pointe.
    (i % 2 ? cream : team)(b, 0);
    const [p, q, s, t] = [at(i, cut[4], 0.12), at(i + 1, cut[4], 0.12), at(i + 1, cut[5], 0.14), at(i, cut[5], 0.14)];
    const point = along(along(t, s, 0.5), [(t[0] + s[0]) / 2, 0.1, (t[2] + s[2]) / 2], 0.8);
    b.face([q, s, t, p]).face([s, point, t]);
    (i % 2 ? cream : team)(b, 0);
    b.face([p, t, s, q], 0.86);
  }
  b.use(CERAMIC, { vary: 0, snow: 0.4 });
  // Un arceau se coupe là où il quitte la verticale : d'une pièce, le tube se vrillerait.
  for (let i = 0; i <= n; i++) if (open(i) || open(i - 1)) for (const [k, l] of [[0, 2], [1, 6], [5, 7]]) b.tube(cut.slice(k, l).map((p) => at(i, p, 0.06)), 0.0095, 3);
  for (const j of [1, 3, 5]) for (let i = 0; i < n; i++) if (open(i)) b.tube([at(i, cut[j], 0.07), at(i + 1, cut[j], 0.07)], j === 3 ? 0.012 : 0.0075, 4);
  // Les deux pignons vitrés.
  for (const i of [0, n]) {
    const glass = cut.map((p) => at(i, p));
    const foot = [at(i, [0.708, 0]), at(i, [0.708, 0.085]), at(i, [0.502, 0.085]), at(i, [0.502, 0])];
    b.use(GLASS, { glow: 1, vary: 0, snow: 0 }).face(i ? [...glass].reverse() : glass);
    b.use(BRICK, { vary: 0.02, snow: 0.2 }).face(i ? [...foot].reverse() : foot);
  }
}
/** Le pavillon rond de la serre : tambour vitré, collier rayé, dôme de fer et de verre, lanterne de cuivre. */
function rotunda(b: Builder, r: number): void {
  const n = 12;
  const p = (k: number, f: number, y: number): Vec3 => [Math.sin((k / n) * TAU) * f, y, Math.cos((k / n) * TAU) * f];
  const dome = (v: number): Flat => [r * 1.02 * Math.cos(v * 1.3), 0.33 + r * 1.15 * Math.sin(v * 1.3)];
  b.use(DRESSED, { vary: 0.02, snow: 0.5 }).lathe([[r + 0.016, -0.1], [r + 0.016, 0.05], [r - 0.004, 0.056]], 16);
  for (let k = 0; k < n; k++) {
    b.use(mix(GLASS, '#5fa04a', 0.25 + b.random() * 0.4), { glow: 1, vary: 0.02, snow: 0 }).face([p(k, r, 0.05), p(k + 1, r, 0.05), p(k + 1, r, 0.33), p(k, r, 0.33)]);
    for (let j = 0; j < 4; j++) {
      const [[r0, y0], [r1, y1]] = [dome(j / 4), dome((j + 1) / 4)];
      const lit = (k * 5 + j * 3) % 11 === 0;
      b.use(lit ? LAMP : mix(GLASS, '#e2f3ef', b.random() * 0.4), { glow: lit ? 2 : 1, vary: 0.02, snow: 0.4 }).face([p(k, r0, y0), p(k + 1, r0, y0), p(k + 1, r1, y1), p(k, r1, y1)]);
    }
    (k % 2 ? cream : team)(b, 0);
    b.face([p(k, r * 1.14, 0.3), p(k + 1, r * 1.14, 0.3), p(k + 1, r * 1.03, 0.352), p(k, r * 1.03, 0.352)]).face([p(k, r * 1.14, 0.3), p(k + 0.5, r * 1.16, 0.245), p(k + 1, r * 1.14, 0.3)]).face([p(k + 1, r * 1.13, 0.3), p(k + 0.5, r * 1.15, 0.245), p(k, r * 1.13, 0.3)]);
    b.use(CERAMIC, { vary: 0, snow: 0.4 }).tube([p(k, r * 1.01, 0.05), p(k, r * 1.01, 0.3)], 0.008, 4);
    for (const part of [[0, 0.35], [0.35, 0.7, 1]]) b.tube(part.map((v) => { const [f, y] = dome(v); return p(k, f * 1.02, y + 0.004); }), 0.0075, 4);
  }
  b.use(COPPER, { vary: 0.02, snow: 0.5 }).move(0, 0.33 + r * 1.1, 0, () => b.lathe([[0.045, -0.012], [0.05, 0.008], [0.034, 0.016], [0.034, 0.05], [0.054, 0.055], [0.02, 0.09], [0.008, 0.13], [0, 0.15]], 9));
  b.move(0, 0.05, r - 0.008, () => {
    b.use(DRESSED, { vary: 0.02, snow: 0.3 });
    plate(b, arch(0.13, 0.2), 0.022);
    b.use('#2f8f86', { vary: 0.03, snow: 0.2 }).face(arch(0.1, 0.178).map(([x, y]): Vec3 => [x, y, 0.024]));
    b.use(CREAM, { vary: 0, snow: 0 });
    plate(b, box(0.006, 0.17, 0, 0.002), 0.027);
    b.use(GOLD, { glow: 1, vary: 0 }).move(0.014, 0.085, 0.03, () => b.ball(0.007, 0.007, 0.007, { detail: 0 }));
  });
}
/** Le tracteur à vapeur, son museau vers +z : chaudière, volant, dais rayé, et un petit nuage tout blanc. */
function engine(b: Builder): void {
  const wheel = (x: number, r: number, z: number, n: number): void => void b.move(x, r, z, () => b.roll(-Math.sign(x) * (Math.PI / 2), () => {
    b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[r - 0.012, -0.012], [r, -0.012], [r, 0.016], [r - 0.012, 0.016], [r - 0.012, -0.012]], 12);
    b.use(MUSTARD, { vary: 0.02, snow: 0.2 }).lathe([[0.016, 0], [0.016, 0.02], [0, 0.024]], 7);
    for (let k = 0; k < n; k++) b.turn((k / n) * Math.PI, () => b.move(0, 0.006, 0, () => b.box(0.009, 0.007, r * 1.9, { bevel: 0, middle: true })));
  }));
  for (const s of [-1, 1]) { wheel(s * 0.068, 0.078, -0.06, 4); wheel(s * 0.05, 0.042, 0.1, 3); }
  const hull = '#2f8f86';
  b.move(0, 0.105, 0, () => b.pitch(Math.PI / 2, () => {
    b.use(hull, { vary: 0.015, snow: 0.4 }).lathe([[0.044, -0.07], [0.044, 0.1]], 11);
    b.use('#4a4f55', { vary: 0.01, snow: 0.3 }).lathe([[0.049, 0.1], [0.049, 0.15], [0.04, 0.156], [0, 0.158]], 11);
    b.use('#dc9a4e', { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.0465, -0.03], [0.0465, -0.018]], 11).lathe([[0.0465, 0.05], [0.0465, 0.062]], 11).lathe([[0.022, 0.158], [0.018, 0.166], [0, 0.168]], 8);
  }));
  b.use(hull, { vary: 0.015, snow: 0.4 }).move(0, 0.05, -0.1, () => b.box(0.088, 0.1, 0.09, { bevel: 0 }));
  b.use('#4a4f55', { vary: 0.01, snow: 0.3 }).move(0, 0.14, 0.125, () => b.lathe([[0.017, 0], [0.014, 0.13], [0.026, 0.15], [0.026, 0.158], [0, 0.158]], 8));
  b.use('#dc9a4e', { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.284, 0.125, () => b.lathe([[0.02, 0], [0.028, 0.012], [0.026, 0.02], [0.017, 0.02]], 8)).move(0, 0.148, 0.04, () => b.lathe([[0.018, 0], [0.02, 0.016], [0, 0.034]], 8));
  // Le volant et le dais.
  b.move(0.056, 0.165, 0, () => b.roll(-Math.PI / 2, () => { b.use(MUSTARD, { vary: 0.02, snow: 0.2 }).lathe([[0.03, -0.004], [0.042, -0.004], [0.042, 0.008], [0.03, 0.008], [0.03, -0.004]], 11); b.turn(0.5, () => b.box(0.066, 0.006, 0.008, { bevel: 0 })); }));
  b.use('#dc9a4e', { glow: 1, vary: 0, snow: 0.2 });
  for (const x of [-1, 1]) for (const z of [-0.14, 0.05]) b.tube([[x * 0.044, 0.1, z], [x * 0.05, 0.292, z]], 0.005, 4);
  const top: Spot = (u, v) => [lerp(-0.068, 0.068, u), 0.29 + 0.022 * Math.sin(u * Math.PI), lerp(0.075, -0.165, v)];
  for (let k = 0; k < 6; k++) {
    const paint = (): void => (k % 2 ? cream : team)(b, 0);
    cloth(b, (u, v) => top(u, (k + v) / 6), 2, 1, paint, 0.008);
    for (const s of [0, 1]) { const [p, q, m] = [top(s, k / 6), top(s, (k + 1) / 6), top(s, (k + 0.5) / 6)]; const t: Vec3[] = [p, [m[0], m[1] - 0.026, m[2]], q]; paint(); b.face(t).face([...t].reverse()); }
  }
  for (const [x, y, z, r] of [[0, 0.345, 0.12, 0.028], [-0.018, 0.4, 0.105, 0.038], [0.004, 0.455, 0.075, 0.03]]) b.use('#ffffff', { vary: 0.01, snow: 0.5 }).move(x, y, z, () => b.ball(r, r * 0.85, r, { detail: 1 }));
}
/** Une cagette pleine à ras bord. */
function tray(b: Builder, x: number, z: number, yaw: number, fill: string): void {
  b.move(x, 0.02, z, () => b.turn(yaw, () => {
    crate(b, 0.15, 0.07, 0.11, '#d8ae78');
    for (let k = 0; k < 8; k++) b.use(fill, { vary: 0.08, snow: 0.6 }).move(-0.05 + (k % 4) * 0.034, 0.083, -0.025 + Math.floor(k / 4) * 0.046, () => b.ball(0.024, 0.021, 0.024, { detail: 0 }));
  }));
}

/** Le potager de la grande serre : un croissant de fer et de verre, des rangs en amphithéâtre, un tracteur à vapeur. */
const glasshouse: Parts = (() => {
  const arc = (r: number): Flat[] => Array.from({ length: 34 }, (_, k): Flat => { const a = lerp(-1.65, 1.65, k / 33); return [Math.sin(a) * r, Math.cos(a) * r - 0.62]; });
  const bed = 0.13;
  return {
    seed: 3134,
    ao: 0.7,
    base: (b) => {
      ground(b, FIELD, 6, SOIL, 0.034);
      // L'allée de gravier, et son rond-point.
      const path: Flat[] = Array.from({ length: 12 }, (_, k): Flat => [0, lerp(-0.48, 0.74, k / 11)]);
      ribbon(b, path, [[-0.058, 0.03], [-0.052, 0.062], [-0.04, 0.053], [0.04, 0.053], [0.052, 0.062], [0.058, 0.03]], (j) => b.use(j === 2 ? '#dcc9a4' : '#c08a62', { vary: 0.05, snow: 0.8 }), 0.4);
      b.move(0, 0, -0.03, () => {
        b.use('#dcc9a4', { vary: 0.03, snow: 0.8 }).lathe([[0.21, 0.03], [0.205, 0.064], [0, 0.065]], 20);
        b.use('#b9654a', { vary: 0.05, snow: 0.6 }).lathe([[bed + 0.012, 0.05], [bed + 0.008, 0.082], [bed - 0.008, 0.082]], 18);
        b.use('#6b4c31', { vary: 0.05, snow: 0.8 }).lathe([[bed - 0.004, 0.076], [0, 0.088]], 16);
      });
    },
    walls: (b) => conservatory(b, 1.12, 16, (a) => Math.abs(a) > 0.19),
    roof: (b) => void b.move(0, 0, -0.592, () => rotunda(b, 0.122)),
    craft: (b) => {
      const salad = greens(b, ['#8fc255', '#b2d977'], 5, 0.07, 0.055, 0.8);
      const purple = cabbage(b, 0.9, ['#7a5590', '#6a8a5c', '#8e66a2'], '#b07fc0');
      const straw = berries(b, ['#5f9a4a', '#77b058'], ['#e8433a'], 2, 0.019);
      const rows: ReadonlyArray<readonly [number, number, Sow]> = [
        [0.26, 0.09, salad], [0.35, 0.1, purple], [0.44, 0.092, straw], [0.55, 0.095, greens(b, ['#a8d468', '#c8e88c'], 6, 0.075, 0.055, 0.8)], [0.65, 0.09, greens(b, ['#e88a3a', '#6fae4a', '#7fbc56'], 4, 0.1, 0.03, 1.9)],
        [0.75, 0.102, cabbage(b, 1)], [0.85, 0.095, berries(b, ['#5f9a4a', '#77b058'], ['#f6b93c', '#ee8b34'], 2, 0.022)], [0.95, 0.1, purple], [1.05, 0.082, salad], [1.15, 0.086, straw], [1.25, 0.1, cabbage(b, 1)],
      ];
      const clear = ([x, z]: Flat): boolean => Math.abs(x) > 0.075 && Math.hypot(x, z + 0.03) > 0.225 && (z > -0.08 || Math.hypot(x, z) < 0.47) && Math.hypot(x - 0.55, z - 0.27) > 0.17;
      for (const [r, gap, sow] of rows) for (const run of clip(arc(r), 0.08, clear)) furrow(b, run, gap, sow, 0.044);
      b.move(0.55, 0.012, 0.27, () => b.turn(-2.65, () => b.size(1.12, 1.12, 1.12, () => engine(b))));
    },
    decor: (b) => {
      // Le rond-point fleuri, et son gardien en haut-de-forme.
      for (let k = 0; k < 13; k++) { const [x, z] = [Math.sin((k / 13) * TAU) * 0.1, -0.03 + Math.cos((k / 13) * TAU) * 0.1]; rosette(b, [x, 0.079, z], 3, 0.045, 0.035, 0.9, ['#6fae4a', '#8cc45c']); b.use(['#fff4dc', '#f6b93c', '#f08a9a'][k % 3], { vary: 0.04, sway: 0.02, snow: 0.5 }); bead(b, x, 0.114, z, 0.019, 0.013); }
      scarecrow(b, {
        x: 0, z: -0.03, y: 0.05, yaw: 0.15,
        hat: () => {
          b.use('#3f4754', { vary: 0.02, snow: 0.6 }).move(0, 0.575, 0, () => b.lathe([[0.12, -0.004], [0.124, 0.006], [0.072, 0.012], [0.068, 0.12], [0.078, 0.13], [0, 0.132]], 12));
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, 0.588, 0, () => b.lathe([[0.075, 0], [0.074, 0.032]], 12));
        },
        extra: () => {
          b.use(CREAM, { vary: 0, snow: 0.2 });
          for (const s of [-1, 1]) b.move(s * 0.026, 0.435, 0.062, () => b.ball(0.026, 0.019, 0.013, { detail: 0 }));
          for (const y of [0.33, 0.38]) b.use('#f0bd68', { glow: 1, vary: 0 }).move(0, y, 0.215 * (0.68 - y) + 0.014, () => b.ball(0.01, 0.01, 0.007, { detail: 0 }));
        },
      });
      // La clôture blanche, à claire-voie.
      for (const [u0, u1, n] of [[0.09, 0.175, 6], [0.68, 0.9, 15]]) {
        const at = (k: number, y: number, f = 0.965): Vec3 => { const [x, z] = verge(f)(lerp(u0, u1, k / n)); return [x, y, z]; };
        for (let k = 0; k <= n; k++) b.use(CERAMIC, { vary: 0.03, snow: 0.6 }).tube([at(k, -0.03), at(k, 0.125), at(k, 0.15)], [0.014, 0.014, 0.001], 4);
        b.use(CERAMIC, { vary: 0.02, snow: 0.5 }).tube(Array.from({ length: n + 1 }, (_, k) => at(k, 0.075, 0.955)), 0.01, 4);
      }
      basket(b, -0.39, 0.45, 1.0, '#e8433a', 0.02);
      tray(b, -0.24, 0.6, 0.25, '#ee8b34');
    },
  };
})();

// -------------------------------------------------------- champ, atomique (5)

/** Un silo à damier et son dôme menthe. */
function silo(b: Builder, r: number, h: number, rows: number, n: number): void {
  const p = (k: number, y: number): Vec3 => [Math.sin((k / n) * TAU) * r, y, Math.cos((k / n) * TAU) * r];
  b.use(TERRAZZO, { vary: 0.02, snow: 0.5 }).lathe([[r + 0.02, -0.1], [r + 0.016, 0.055], [r - 0.004, 0.06]], n);
  for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) {
    const [y0, y1] = [lerp(0.055, h, j / rows), lerp(0.055, h, (j + 1) / rows)];
    ((j + k) % 2 ? cream : team)(b, 0);
    b.face([p(k, y0), p(k + 1, y0), p(k + 1, y1), p(k, y1)]);
  }
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r - 0.002, h - 0.014], [r + 0.012, h - 0.01], [r + 0.012, h + 0.01], [r * 0.94, h + 0.014]], n);
  b.use(MINT, { vary: 0.01, snow: 0.8 }).lathe([...Array.from({ length: 6 }, (_, k): Flat => [r * Math.cos((k / 5) * 1.45), h + 0.012 + r * 0.72 * Math.sin((k / 5) * 1.45)]), [0, h + 0.012 + r * 0.73]], n);
}
/** Les légumes géants : une promesse de foire agricole. */
const giants = {
  pumpkin: (b: Builder, r: number): void => {
    for (let k = 0; k < 9; k++) b.turn((k / 9) * TAU, () => b.use(k % 2 ? '#ee8b34' : '#f59a3e', { vary: 0.03, snow: 0.7 }).move(0, r * 0.62, r * 0.5, () => b.ball(r * 0.4, r * 0.64, r * 0.52, { detail: 1 })));
    b.use('#5f9a4a', { vary: 0.05, snow: 0.5 }).tube([[0, r * 1.05, 0], [0.004, r * 1.32, 0], [r * 0.22, r * 1.48, 0.01]], [r * 0.16, r * 0.1, r * 0.03], 6);
    rosette(b, [0, r * 1.14, 0], 4, r * 0.75, r * 0.6, 0.25, ['#6fae4a', '#8cc45c'], 0.02, 0.01);
  },
  tomato: (b: Builder, r: number): void => {
    b.use('#e2403a', { vary: 0.02, snow: 0.7 }).move(0, r * 0.8, 0, () => b.ball(r, r * 0.84, r, { detail: 2 }));
    rosette(b, [0, r * 1.62, 0], 6, r * 0.75, r * 0.3, 0.15, ['#5f9a4a', '#77b058'], 0.015, 0.01);
    b.use('#5f9a4a', { vary: 0.03 }).tube([[0, r * 1.55, 0], [r * 0.1, r * 1.95, 0]], [0.012, 0.004], 5);
  },
  carrot: (b: Builder, r: number): void => {
    b.use('#f08a34', { vary: 0.03, snow: 0.6 }).lathe([[r * 0.8, -0.06], [r, r * 0.9], [r * 0.95, r * 1.7], [r * 0.6, r * 2.1], [0, r * 2.15]], 11, { rough: 0.02 });
    rosette(b, [0, r * 2.05, 0], 7, r * 2.6, r * 0.5, 2.0, ['#6fae4a', '#8cc45c', '#5f9a4a'], 0.02, 0.05);
  },
};

/** Le champ rond : l'épouvantail est devenu le pivot, et ses bras arrosent en tournant. */
const pivot: Parts = (() => {
  const lift = 0.265;
  const y = lift + 0.41 * 0.9;
  const spin = 0.42;
  const circleOf = (r: number, n: number): Flat[] => Array.from({ length: n + 1 }, (_, k): Flat => (k === n ? [0, r] : [Math.sin((k / n) * TAU) * r, Math.cos((k / n) * TAU) * r]));
  return {
    seed: 3135,
    ao: 0.7,
    base: (b) => {
      ground(b, FIELD, 9, '#93b24d', 0.026);
      b.use(SOIL, { vary: 0.03, snow: 0.9 }).lathe([[0.605, 0.02], [0.6, 0.05], [0, 0.052]], 32);
      ribbon(b, circleOf(0.632, 32), [[-0.03, 0.02], [-0.026, 0.062], [0.026, 0.062], [0.03, 0.02]], (j) => b.use(j === 1 ? TERRAZZO : mix(TERRAZZO, '#8a7a60', 0.3), { vary: 0.02, snow: 0.8 }));
      b.use(TERRAZZO, { vary: 0.02, snow: 0.8 }).lathe([[0.135, 0.04], [0.13, 0.066], [0, 0.067]], 20);
      b.use(MINT, { vary: 0.01, snow: 0.6 }).lathe([[0.075, 0.06], [0.07, 0.1], [0.045, 0.115], [0.04, 0.2], [0.055, 0.215], [0, 0.22]], 12);
    },
    walls: (b) => {
      b.move(-0.22, 0, -0.61, () => silo(b, 0.092, 0.5, 6, 12));
      b.move(0.01, 0, -0.64, () => silo(b, 0.064, 0.3, 4, 10));
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[-0.2, 0.56, -0.61], [-0.09, 0.53, -0.63], [0.01, 0.345, -0.64]], 0.013, 5);
      b.move(-0.22, 0.65, -0.61, () => starburst(b, 0.075, 10));
    },
    roof: () => {},
    craft: (b) => {
      // Les cultures en parts de tarte, comme vues d'avion.
      const plots: ReadonlyArray<readonly [number, Sow]> = [
        [0.108, cabbage(b, 0.95)], [0.075, wheat(b, 0.1)], [0.098, greens(b, ['#a8d468', '#c8e88c'], 5, 0.075, 0.055, 0.9)],
        [0.095, berries(b, ['#5f9a4a', '#77b058'], ['#e8433a'], 2, 0.019)], [0.09, greens(b, ['#b06ab8', '#7fae6a', '#c98ad0'], 4, 0.1, 0.03, 2)], [0.075, wheat(b, 0.1)],
      ];
      for (const [q, [gap, sow]] of plots.entries()) for (const r of [0.19, 0.275, 0.36, 0.445, 0.53]) {
        const n = Math.max(3, Math.round(r * 9));
        const pad = 0.03 / r;
        furrow(b, Array.from({ length: n + 1 }, (_, i): Flat => { const a = (q / 6) * TAU + lerp(pad, TAU / 6 - pad, i / n) + 0.2; return [Math.sin(a) * r, Math.cos(a) * r]; }), gap, sow, 0.04, 0.074);
      }
      // La rampe : deux longs bras à tirants, portés au bout par des roues.
      b.turn(spin, () => {
        for (const s of [-1, 1]) {
          b.use(SHELLAC, { vary: 0, snow: 0.5 }).tube([[s * 0.17, y, 0], [s * 0.64, y - 0.01, 0]], 0.011, 5);
          b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 });
          b.tube([[s * 0.17, y + 0.02, 0], [s * 0.32, y + 0.075, 0], [s * 0.5, y + 0.07, 0], [s * 0.63, y, 0]], 0.0065, 4);
          for (const [x0, x1] of [[0.32, 0.32], [0.41, 0.41], [0.5, 0.5], [0.2, 0.32], [0.41, 0.32], [0.41, 0.5]]) b.tube([[s * x0, y, 0], [s * x1, y + 0.074, 0]], 0.0048, 3);
          for (const z of [-1, 1]) {
            b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[s * 0.64, y - 0.005, 0], [s * 0.645, 0.1, z * 0.085]], [0.01, 0.009], 5);
            b.move(s * 0.645, 0.104, z * 0.085, () => b.roll(-s * (Math.PI / 2), () => { b.use('#33302e', { snow: 0.2 }).lathe([[0.024, -0.014], [0.046, -0.014], [0.046, 0.014], [0.024, 0.018]], 11); b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.027, 0.012], [0, 0.024]], 8).lathe([[0, -0.018], [0.027, -0.012]], 8); }));
          }
          // Les pommes d'arrosage et leur pluie.
          for (const x of [0.235, 0.325, 0.415, 0.505, 0.59]) {
            b.use(MUSTARD, { vary: 0, snow: 0.2 }).move(s * x, y - 0.045, 0, () => b.lathe([[0, 0], [0.016, 0], [0.006, 0.014], [0.005, 0.04]], 6));
            for (let k = 0; k < 5; k++) { const a = k * 1.256 + x * 9; b.use(k % 2 ? '#a9e2ea' : '#d5f2f2', { glow: 1, vary: 0.02, snow: 0, sway: 0.01 }).blade([s * x + Math.cos(a) * 0.006, y - 0.05, Math.sin(a) * 0.006], [Math.cos(a) * 0.34, -1, Math.sin(a) * 0.34], 0.15 + (k % 3) * 0.05, 0.011, [Math.cos(a), 0.3, Math.sin(a)], 1, 0.01); }
          }
        }
      });
    },
    decor: (b) => {
      // Le robot-épouvantail : même tunique, même ceinture, un casque menthe et une antenne.
      scarecrow(b, {
        x: 0, y: lift, z: 0, yaw: spin, stick: '#b9c2c4', face: SHELLAC, coat: () => team(b, 0), hem: () => cream(b, 0),
        hands: () => { for (const q of [-1, 1]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).move(q * 0.195, 0.41, 0, () => b.ball(0.034, 0.034, 0.034, { detail: 1 })); },
        eyes: () => b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }),
        hat: () => {
          b.use(MINT, { vary: 0, snow: 0.7 }).move(0, 0.55, -0.002, () => b.lathe([[0.096, -0.006], [0.098, 0.006], [0.08, 0.04], [0.045, 0.066], [0, 0.074]], 12));
          b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[0, 0.61, 0], [0, 0.7, 0]], 0.007, 4);
          for (const s of [-1, 1]) b.move(s * 0.082, 0.525, 0, () => b.roll(-s * (Math.PI / 2), () => b.lathe([[0.024, -0.01], [0.022, 0.012], [0, 0.02]], 8)));
          b.use('#ffd98a', { glow: 3, vary: 0, snow: 0 }).move(0, 0.715, 0, () => b.ball(0.02, 0.02, 0.02, { detail: 1 }));
        },
        extra: () => {
          b.use(DARK, { vary: 0, snow: 0 }).move(0, 0.492, 0.069, () => b.pitch(0.35, () => b.box(0.045, 0.012, 0.012, { bevel: 0, middle: true })));
          for (const [k, c] of [MUSTARD, MINT, CORAL].entries()) b.use(c, { glow: 1, vary: 0 }).move(-0.03 + k * 0.03, 0.375, 0.076, () => b.ball(0.011, 0.011, 0.008, { detail: 0 }));
        },
      });
      b.move(0.47, 0.02, -0.47, () => giants.pumpkin(b, 0.095));
      b.move(-0.655, 0.02, -0.18, () => giants.tomato(b, 0.078));
      b.move(0.3, 0, -0.62, () => b.roll(-0.12, () => giants.carrot(b, 0.062)));
      agave(b, -0.45, 0.03, -0.53, 0.09, 8);
    },
  };
})();

// ------------------------------------------------------- champ, stellaire (6)

/** Un anneau suspendu : le collier du premier foyer, plein de terre et de verdure. */
function planter(b: Builder, r: number, n: number, plants: number, sow: Sow): void {
  const [h, inner] = [0.05, r * 0.9 - 0.062];
  halo(b, r, h, n);
  b.use('#6b4c31', { vary: 0.06, snow: 0.8 }).lathe([[r * 0.91, h * 0.84], [inner, h * 0.84]], n);
  ceramic(b);
  b.lathe([[inner + 0.012, h * 0.8], [inner + 0.012, h], [inner, h], [inner, 0], [r * 0.905, 0]], n);
  for (let k = 0; k < plants; k++) {
    const a = ((k + 0.5) / plants) * TAU;
    const f = (r * 0.9 + inner) / 2;
    sow([Math.sin(a) * f, h * 0.8, Math.cos(a) * f], k, a);
    // Le feuillage qui retombe.
    if (k % 3 !== 1) for (const q of [0, 1]) { const t = a + (q - 0.5) * 0.18; b.use(q ? '#a9cf68' : '#7fb04f', { vary: 0.1, sway: 0.04, snow: 0.6 }).blade([Math.sin(t) * r * 0.97, h, Math.cos(t) * r * 0.97], [Math.sin(t) * 0.45, -0.75, Math.cos(t) * 0.45], 0.1 + (k % 3) * 0.035, 0.036, [Math.sin(t), 0.6, Math.cos(t)], 1, 0.04, 0.02); }
  }
}

/** Le jardin en spirale : la terre s'enroule autour du gardien, deux anneaux plantés flottent derrière, dans une brume tiède. */
const spiral: Parts = (() => {
  const turns = 2.62;
  const [r0, step] = [0.175, 0.172];
  const line = (from: number, to: number, off = 0): Flat[] => { const n = Math.max(3, Math.round((to - from) * 21)); return Array.from({ length: n + 1 }, (_, k): Flat => { const t = lerp(from, to, k / n); const r = r0 + t * step + off; return [Math.sin(t * TAU + 0.5) * r, Math.cos(t * TAU + 0.5) * r]; }); };
  return {
    seed: 3136,
    ao: 0.7,
    base: (b) => {
      ground(b, FIELD, 8, '#8fb552', 0.026);
      b.use('#6b4c31', { vary: 0.03, snow: 0.9 }).lathe([[0.655, 0.02], [0.65, 0.046], [0, 0.048]], 32);
    },
    walls: (b) => {
      // La bordure de céramique, et son fil de lumière.
      const kerb = line(0, turns);
      ribbon(b, kerb, [[-0.021, 0.03], [-0.017, 0.082], [0.017, 0.082], [0.021, 0.03]], () => ceramic(b), 0.6);
      ribbon(b, kerb, [[-0.006, 0.084], [0.006, 0.084]], () => b.use(AQUA, { glow: 3, vary: 0, snow: 0 }));
    },
    roof: (b) => {
      // Une branche de bois miel à deux crosses ; un anneau planté pend à chacune, l'un bas et large, l'autre haut et petit.
      const root: Vec3 = [0.05, -0.1, -0.645];
      const fork: Vec3 = [0.045, 0.62, -0.665];
      const [left, right]: Vec3[] = [[-0.2, 1.05, -0.4], [0.27, 1.22, -0.42]];
      honey(b);
      b.tube([root, [0.075, 0.3, -0.68], fork], [0.044, 0.034, 0.03], 7);
      b.tube([fork, [-0.035, 0.86, -0.635], [-0.105, 1.05, -0.56], [-0.17, 1.115, -0.46], left], [0.028, 0.024, 0.02, 0.016, 0.01], 6);
      b.tube([fork, [0.13, 0.86, -0.685], [0.195, 1.1, -0.63], [0.25, 1.255, -0.53], right], [0.028, 0.023, 0.019, 0.015, 0.01], 6);
      ceramic(b);
      b.move(root[0], 0, root[2], () => b.lathe([[0.08, -0.1], [0.075, 0.045], [0.048, 0.08], [0.034, 0.095]], 14));
      b.move(...fork, () => b.lathe([[0.038, -0.03], [0.043, 0], [0.036, 0.035]], 10));
      const [salad, fruit] = [cabbage(b, 0.75, ['#7ec07a', '#a5dc94'], '#e2f2b0'), berries(b, ['#6fae58', '#9fd070'], ['#ff9f8a', '#ffd98a'], 2, 0.019, 0.045, 1)];
      const mixed: Sow = (p, k, way) => (k % 2 ? salad : fruit)(p, k, way);
      for (const [top, y, r, n, plants, tilt] of [[left, 0.77, 0.245, 18, 11, 0.07], [right, 1.0, 0.155, 14, 7, -0.09]] as ReadonlyArray<readonly [Vec3, number, number, number, number, number]>) b.move(top[0], y, top[2], () => b.roll(tilt, () => {
        planter(b, r, n, plants, mixed);
        const up: Vec3 = [Math.sin(tilt) * (top[1] - y), Math.cos(tilt) * (top[1] - y), 0];
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 });
        for (let q = 0; q < 3; q++) { const a = (q / 3) * TAU + 0.5; b.tube([[Math.sin(a) * r * 0.97, 0.05, Math.cos(a) * r * 0.97], up], 0.0045, 3); }
        b.move(...up, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
      }));
    },
    craft: (b) => {
      // Les cultures changent de couleur en suivant la spirale.
      const kinds: ReadonlyArray<readonly [number, Sow]> = [
        [0.08, greens(b, ['#e8f0a0', '#c8e07a'], 5, 0.065, 0.045, 1)], [0.1, berries(b, ['#8fc86a', '#b2dc84'], ['#ffd27a'], 2, 0.019, 0.035, 2)], [0.098, cabbage(b, 0.9, ['#6fbf9a', '#93d8b4'], '#d6f4dc')], [0.08, greens(b, ['#58b0a8', '#7fcfc2'], 5, 0.1, 0.028, 2)],
        [0.1, cabbage(b, 0.95, ['#8a78c8', '#a898dc'], '#d6c8f4')], [0.1, berries(b, ['#6aa87a', '#8cc896'], ['#ff9f8a', '#ff7f94'], 2, 0.02, 0.035, 1)], [0.09, greens(b, ['#f6e08a', '#dfe68a'], 5, 0.085, 0.036, 1.5)],
      ];
      const part = (turns - 0.06) / kinds.length;
      for (const [k, [gap, sow]] of kinds.entries()) for (const off of [0.052, 0.12]) for (const run of clip(line(0.06 + k * part, 0.06 + (k + 0.94) * part, off), 0.075, ([x, z]) => Math.hypot(x, z) < 0.655 && Math.hypot(x - 0.05, z + 0.645) > 0.12)) furrow(b, run, gap, sow, 0.03, 0.068);
    },
    decor: (b) => {
      // Le gardien de porcelaine, sous un chapeau de bois miel ; ses mains éclairent.
      ceramic(b);
      b.move(0, 0, -0.01, () => b.lathe([[0.115, 0.03], [0.11, 0.07], [0.1, 0.076], [0, 0.077]], 18));
      scarecrow(b, {
        x: 0, z: -0.01, y: 0.04, yaw: 0.1, stick: HONEY, face: CERAMIC, coat: () => team(b, 0.006), hem: () => ceramic(b),
        hands: () => { for (const q of [-1, 1]) b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).move(q * 0.205, 0.41, 0, () => b.ball(0.028, 0.028, 0.028, { detail: 1 })); },
        eyes: () => b.use(AQUA, { glow: 3, vary: 0, snow: 0 }),
        hat: () => {
          honey(b);
          b.move(0, 0.575, 0, () => b.lathe([[0.134, -0.006], [0.136, 0.006], [0.07, 0.03], [0.045, 0.07], [0, 0.08]], 14));
          b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(0, 0.575, 0, () => b.lathe([[0.078, 0.026], [0.07, 0.046]], 14));
          b.move(0, 0.66, 0, () => shrub(b, 0, 0.012, 0, 0.035, 7, '#6b9f49', '#c6de84'));
        },
      });
      // Deux petits nuages, qui arrosent sous les anneaux.
      for (const [x, y, z, r] of [[-0.31, 0.12, -0.56, 0.062], [-0.235, 0.105, -0.585, 0.046], [-0.385, 0.1, -0.52, 0.042], [0.3, 0.12, -0.56, 0.055], [0.37, 0.105, -0.525, 0.042]]) b.use('#ffffff', { glow: 1, vary: 0.01, snow: 0, sway: 0.012 }).move(x, y, z, () => b.ball(r, r * 0.72, r * 0.85, { detail: 1 }));
      shrub(b, 0.56, 0.06, 0.36, 0.07, 14, '#6b9f49', '#c6de84');
      shrub(b, -0.6, 0.06, 0.26, 0.06, 12, '#6b9f49', '#c6de84');
      b.move(0.47, 0.018, 0.5, () => drumlet(b, 1.25, true));
      b.move(0.36, 0.018, 0.58, () => drumlet(b, 1.15));
      for (const [x, z] of [[-0.66, 0.05], [0.68, 0.02], [-0.36, 0.6]]) b.move(x, 0, z, () => { honey(b); b.lathe([[0.014, -0.05], [0.01, 0.12]], 6); b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).move(0, 0.145, 0, () => b.ball(0.026, 0.03, 0.026, { detail: 1 })); });
    },
  };
})();

// ------------------------------------------------------------- export

/** Les morceaux de chaque bâtiment, pour les versions de terrain à venir. */
export const PARTS: Record<string, Parts> = {
  'make:field@2': irrigated,
  'make:field@3': strips,
  'make:field@4': glasshouse,
  'make:field@5': pivot,
  'make:field@6': spiral,
  'make:store@2': granary,
  'make:store@3': barn,
  'make:store@4': warehouse,
  'make:store@5': hangar,
  'make:store@6': pods,
};

export const STORES: Record<string, () => MeshData> = Object.fromEntries(Object.entries(PARTS).map(([name, parts]) => [name, raise(parts)]));
