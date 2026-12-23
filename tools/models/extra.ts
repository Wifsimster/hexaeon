import { Builder, type MeshData } from './lib/engine/mesh.ts';
import { WOOD, WOOD_DARK } from './lib/assets/homes.ts';

/** Ce que Hexaeon ajoute aux modèles de Petit Peuple, bâti avec les mêmes outils. Les gisements sont dans `resources.ts`. */

const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));

/** Une épée de roche, pour hérisser les sommets. */
const crag = (v: number): MeshData => {
  const b = new Builder(1161 + v);
  const colors = ['#a39a90', '#8f867e', '#b3aaa0'];
  for (let k = 0; k < 5; k++) {
    const a = k * 1.4 + v;
    const far = k === 0 ? 0 : 0.34 + b.random() * 0.14;
    const h = (k === 0 ? 1.15 + v * 0.12 : 0.4 + b.random() * 0.4);
    const r = k === 0 ? 0.42 : 0.2 + b.random() * 0.1;
    b.use(colors[k % 3], { vary: 0.08, snow: 1 });
    b.move(Math.sin(a) * far, -0.15, Math.cos(a) * far, () => b.turn(b.random() * 6, () => b.pitch((b.random() - 0.5) * 0.24, () => b.lathe([[r * 1.15, 0], [r, h * 0.36], [r * 0.62, h * 0.72], [0, h]], 7, { smooth: false, rough: 0.16 }))));
  }
  return b.build(0.8);
};

const spear = (): MeshData => {
  const b = new Builder(1171);
  b.use(WOOD, { snow: 0 }).tube([[0, -0.3, 0], [0, 0.3, 0]], 0.013, 6);
  b.use(WOOD_DARK, { snow: 0 }).tube([[0, 0.25, 0], [0, 0.31, 0]], 0.019, 6);
  b.use('#c9d0d6', { snow: 0 }).move(0, 0.3, 0, () => b.size(1, 1, 0.45, () => b.lathe([[0.018, 0], [0.036, 0.035], [0, 0.13]], 6, { smooth: false })));
  return b.build(0);
};

/** Le fanion d'un joueur : une hampe et une toile à sa couleur. */
const banner = (): MeshData => {
  const b = new Builder(1173);
  b.use(WOOD_DARK).tube([[0, -0.05, 0], [0.01, 0.6, 0], [0, 1.2, 0]], [0.024, 0.02, 0.016], 7);
  b.use('#e8c15a', { snow: 0 }).move(0, 1.22, 0, () => b.ball(0.034));
  // Le même balancement partout : sinon le vent ouvre des fentes entre les bandes.
  const cloth = (x: number): number => Math.sin(x * 9) * 0.03;
  for (let k = 0; k < 6; k++) {
    const [x0, x1] = [k * 0.075, (k + 1) * 0.075];
    const low = (x: number): number => 0.8 + x * 0.06;
    b.use('#ffffff', { tint: 1, vary: 0, snow: 0, sway: 0.1 });
    const quad: Array<[number, number, number]> = [[x0, low(x0), cloth(x0)], [x1, low(x1), cloth(x1)], [x1, 1.14 - x1 * 0.06, cloth(x1)], [x0, 1.14 - x0 * 0.06, cloth(x0)]];
    b.face(quad);
    // L'envers un rien derrière l'endroit : confondus, ils se disputeraient chaque point de l'image.
    b.face(quad.map(([x, y, z]): [number, number, number] => [x, y, z - 0.012]).reverse(), 0.85);
  }
  return b.build(0.2);
};

/** Une flamme : le jeu la fait danser. */
const flame = (): MeshData => {
  const b = new Builder(1172);
  b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).lathe([[0, 0], [0.09, 0.05], [0.075, 0.14], [0.03, 0.27], [0, 0.34]], 9);
  b.use('#ff9a34', { glow: 2, snow: 0, vary: 0 });
  for (const [x, z, k] of [[0.07, 0.03, 0.6], [-0.06, 0.05, 0.5], [0.0, -0.07, 0.55]]) b.move(x, 0, z, () => b.lathe([[0, 0], [0.07 * k, 0.05 * k], [0.06 * k, 0.14 * k], [0, 0.36 * k]], 7));
  return b.build(0);
};

/** Un arbre vu de très loin : une boule ou un cône à la même place que son feuillage. */
const speckOak = (v: number): MeshData => {
  const b = new Builder(1181 + v);
  b.use('#7a5a3e').cylinder(0.06, 0.05, 0.4, 5);
  b.use('#ffffff', { tint: 1, vary: 0.05, sway: 0.03 });
  b.move(0, 0.68, 0, () => b.ball(0.38, 0.33, 0.38, { detail: 1, rough: 0.14, under: 0.6 }));
  b.move(0.14, 0.92, 0.05, () => b.ball(0.24, 0.2, 0.24, { detail: 1, rough: 0.12, under: 0.75 }));
  return b.build(0.5);
};
const speckPine = (): MeshData => {
  const b = new Builder(1191);
  b.use('#7a5a3e').cylinder(0.05, 0.05, 0.3, 5);
  b.use('#ffffff', { tint: 1, vary: 0.05, sway: 0.03 });
  for (const [y, r, h] of [[0.2, 0.36, 0.5], [0.52, 0.28, 0.46], [0.84, 0.19, 0.5]]) b.move(0, y, 0, () => b.lathe([[r, 0], [0, h]], 7, { smooth: false, rough: 0.08 }));
  return b.build(0.5);
};

export const EXTRA: Record<string, () => MeshData> = {
  ...many('crag', 3, crag),
  ...many('speckOak', 2, speckOak),
  speckPine,
  spear,
  flame,
  banner,
};
