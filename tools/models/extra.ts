import { Builder, type MeshData } from './lib/engine/mesh.ts';
import { WOOD, WOOD_DARK } from './lib/assets/homes.ts';

/** Ce que Hexaeon ajoute aux modèles de Petit Peuple, bâti avec les mêmes outils. */

const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));
const GREY = ['#a3a9ad', '#949b9f'] as const;

/** Des blocs à facettes, en couronne autour d'un plus gros. */
function boulders(b: Builder, colors: readonly string[], size = 1): Array<readonly [number, number, number, number]> {
  const spots: Array<readonly [number, number, number, number]> = [];
  const turn = b.random() * 6;
  for (let k = 0; k < 6; k++) {
    const a = turn + k * 1.26;
    const far = k === 0 ? 0 : 0.3 + b.random() * 0.12;
    const r = (k === 0 ? 0.29 : 0.13 + b.random() * 0.09) * size;
    const h = r * (0.85 + b.random() * 0.35);
    const x = Math.sin(a) * far;
    const z = Math.cos(a) * far;
    b.use(colors[k % colors.length], { vary: 0.1 });
    b.move(x, h * 0.35, z, () => b.turn(b.random() * 6, () => b.ball(r, h, r * 0.9, { detail: 1, rough: 0.16, flat: true, under: 0.72 })));
    spots.push([x, z, r, h]);
  }
  return spots;
}

/** Des pépites serties dans la pierre, sur le dessus et les flancs. */
function nuggets(b: Builder, spots: ReadonlyArray<readonly [number, number, number, number]>, color: string, pale: string): void {
  for (const [x, z, r, h] of spots) {
    for (let k = 0; k < (r > 0.2 ? 11 : 5); k++) {
      const a = b.random() * 6.28;
      const up = 0.15 + b.random() * 1.1;
      const s = r * (0.13 + b.random() * 0.12);
      b.use(k % 3 ? color : pale, { vary: 0.1 });
      b.move(x + Math.sin(a) * Math.cos(up) * r * 0.98, h * 0.35 + Math.sin(up) * h * 0.98, z + Math.cos(a) * Math.cos(up) * r * 0.9, () => b.turn(a, () => b.ball(s, s * 0.9, s, { detail: 0, flat: true, rough: 0.1 })));
    }
  }
}

const moss = (b: Builder, [x, z, r, h]: readonly [number, number, number, number]): void => {
  b.use('#87a04c', { vary: 0.12 });
  for (let k = 0; k < 3; k++) b.move(x + (b.random() - 0.5) * r, h * 1.22, z + (b.random() - 0.5) * r, () => b.ball(0.075, 0.032, 0.065, { detail: 1, rough: 0.15 }));
};

const stone = (v: number): MeshData => {
  const b = new Builder(1101 + v);
  const spots = boulders(b, GREY, 1.12);
  moss(b, spots[0]);
  moss(b, spots[2]);
  return b.build(0.7);
};
const ore = (v: number): MeshData => {
  const b = new Builder(1111 + v);
  nuggets(b, boulders(b, ['#8d8078', '#9a8c80'], 1.05), '#d8763a', '#f0a45c');
  return b.build(0.7);
};
const coal = (v: number): MeshData => {
  const b = new Builder(1121 + v);
  const spots = boulders(b, ['#3d3c44', '#33323a', '#47464f']);
  nuggets(b, spots, '#25242b', '#5d5c68');
  return b.build(0.7);
};
/** Une mare noire qui suinte entre des pierres. */
const oil = (v: number): MeshData => {
  const b = new Builder(1131 + v);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * 6.28 + b.random() * 0.25;
    const r = 0.07 + b.random() * 0.06;
    b.use(GREY[k % 2], { vary: 0.1 }).move(Math.sin(a) * 0.5, 0.01, Math.cos(a) * 0.46, () => b.turn(a, () => b.ball(r, r * 0.8, r, { detail: 1, rough: 0.16, flat: true, under: 0.72 })));
  }
  b.use('#1b1922', { vary: 0 }).lathe([[0.5, -0.03], [0.47, 0.03], [0, 0.036]], 18);
  b.use('#3a3650', { vary: 0 });
  for (let k = 0; k < 4; k++) b.move((b.random() - 0.5) * 0.5, 0.032, (b.random() - 0.5) * 0.5, () => b.ball(0.05 + b.random() * 0.04, 0.03, 0.06, { detail: 2 }));
  return b.build(0.4);
};
/** Des aiguilles dressées sur un socle de pierre. */
const shards = (b: Builder, tall: number, colors: readonly string[], count: number): void => {
  for (let k = 0; k < count; k++) {
    const a = k * 2.4 + b.random() * 0.5;
    const far = k === 0 ? 0 : 0.1 + (k / count) * 0.32;
    const h = tall * (1 - (k / count) * 0.6) * (0.85 + b.random() * 0.3);
    const r = 0.05 + h * 0.075;
    b.move(Math.sin(a) * far, 0, Math.cos(a) * far, () => b.turn(a, () => b.pitch(k === 0 ? 0.08 : 0.2 + b.random() * 0.35, () => {
      b.use(colors[k % colors.length], { vary: 0.05, glow: 4 }).lathe([[r * 0.8, -0.05], [r, h * 0.66], [0, h]], 6, { smooth: false });
    })));
  }
};
const crystal = (v: number): MeshData => {
  const b = new Builder(1141 + v);
  boulders(b, ['#7d8496', '#8b93a6'], 0.72);
  shards(b, 0.95, ['#6fdcff', '#a4ecff', '#58b8f4'], 9);
  return b.build(0.5);
};
const uranium = (v: number): MeshData => {
  const b = new Builder(1151 + v);
  nuggets(b, boulders(b, ['#5d6656', '#6d7664'], 0.95), '#8fe03a', '#c4ff6a');
  shards(b, 0.36, ['#9df23c', '#7fd02c'], 6);
  return b.build(0.6);
};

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
  ...many('stone', 3, stone),
  ...many('ore', 3, ore),
  ...many('coal', 3, coal),
  ...many('oil', 3, oil),
  ...many('uranium', 3, uranium),
  ...many('crystal', 3, crystal),
  ...many('crag', 3, crag),
  ...many('speckOak', 2, speckOak),
  speckPine,
  spear,
  flame,
  banner,
};
