import type { Vec3 } from './lib/engine/math.ts';
import { Builder, type MeshData } from './lib/engine/mesh.ts';
import { STRAW, WOOD, WOOD_PALE } from './lib/assets/homes.ts';

/**
 * Les tenues, coiffes, outils et armes de l'âge de pierre et du premier bronze. Ils se posent sur les têtes, les bras et
 * les jambes de Petit Peuple, dont ils gardent les articulations : chaque pièce a la sienne à l'origine.
 * Teinte 1 : la couleur du joueur (ou celle des cheveux) ; teinte 2 : la peau.
 */

export const TEAM = { tint: 1, vary: 0, snow: 0.1 } as const;
export const SKIN = { tint: 2, vary: 0, snow: 0 } as const;
const HAIR = { tint: 1, vary: 0.03, snow: 0 } as const;
export const STILL = { vary: 0.03, snow: 0 } as const;
export const BRONZE = '#d08a3a';
export const SHINE = '#f3c26a';
export const LEATHER = '#8f5d38';
export const DARK = '#5d3c27';
export const CREAM = '#fff0d2';
export const CORD = '#ead6a6';
const FLINT = '#7f8c98';
const ROCK = '#a4acb0';
export const BONE = '#f3e6c6';

/** Le milieu du crâne au-dessus du cou, et ses demi-tailles, comme dans Petit Peuple. */
const SKULL: Vec3 = [0, 0.205, 0.004];
const HEAD: Vec3 = [0.225, 0.208, 0.21];
/** Un point de la figure, un rien devant la peau. */
export const onFace = (x: number, y: number, lift = 0.004): Vec3 => {
  const u = x / HEAD[0];
  const v = (y - SKULL[1]) / HEAD[1];
  return [x, y, SKULL[2] + Math.sqrt(Math.max(0, 1 - u * u - v * v)) * HEAD[2] + lift];
};
export const round = (n: number, draw: (a: number, k: number) => void, from = 0, to = Math.PI * 2): void => {
  for (let k = 0; k < n; k++) draw(from + (k / n) * (to - from), k);
};

/** Vrai pendant que l'on fabrique la version vue de loin, qui se passe des clous et des liens. */
export const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length === 36;

// ------------------------------------------------------- les façons

/** Une lame taillée le long de y : à chaque hauteur sa demi-largeur et sa demi-épaisseur, le fil sur les bords. */
export function blade(b: Builder, rows: ReadonlyArray<readonly [number, number, number]>, faces: readonly number[] = [-1, 1]): void {
  for (let k = 1; k < rows.length; k++) {
    const [y0, w0, t0] = rows[k - 1];
    const [y1, w1, t1] = rows[k];
    for (const x of [-1, 1]) {
      for (const z of faces) {
        const all: Vec3[] = [[0, y0, z * t0], [x * w0, y0, 0], [x * w1, y1, 0], [0, y1, z * t1]];
        const pts = all.filter((p, i) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1], p[2] - all[i - 1][2]) > 1e-5);
        if (pts.length > 2) b.face(x * z < 0 ? pts.reverse() : pts, z > 0 ? 1.04 : 0.96);
      }
    }
  }
}
/** Ce que `draw` dresse le long de y part vers l'avant, le fil en haut et en bas : un fer de hache. */
export const ahead = (b: Builder, draw: () => void): Builder => b.within([0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0], draw);
/** Quelques tours de lien. */
export function lash(b: Builder, y: number, r: number, turns = 3, color = CORD): void {
  b.use(color, STILL);
  if (far()) return void b.move(0, y, 0, () => b.lathe([[r, 0], [r, turns * 0.013]], 6));
  for (let k = 0; k < turns; k++) b.move(0, y + k * 0.013, 0, () => b.lathe([[r - 0.004, 0], [r + 0.003, 0.0065], [r - 0.004, 0.013]], 7));
}
/** Un manche à peine tordu, comme une branche écorcée. */
export const handle = (b: Builder, low: number, high: number, r = 0.0155): Builder =>
  b.use(WOOD_PALE, STILL).tube([[0, low, 0.004], [0, low + (high - low) * 0.45, -0.005], [0, high, 0]], [r * 1.12, r * 0.92, r * 1.1], 7);
/** Une rangée de mèches de fourrure, pendues en rond. */
export function pelt(b: Builder, n: number, y: number, r: number, long: number, colors: readonly string[]): void {
  const count = far() ? Math.ceil(n * 0.55) : n;
  round(count, (a, k) => {
    b.use(colors[k % colors.length], { vary: 0.08, snow: 0.2 });
    b.blade([Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(a) * 0.55, -1, Math.cos(a) * 0.55], long * (0.85 + b.random() * 0.3), ((Math.PI * 2 * r) / count) * 1.9, [Math.sin(a), 0.5, Math.cos(a)]);
  });
}

// ------------------------------------------------------- les tenues

export type Ring = ReadonlyArray<readonly [number, number]>;
/** Une tunique teinte, son liseré clair au bas, et le cou. */
export function tunic(b: Builder, profile: Ring, hem = CREAM): void {
  b.use('#ffffff', TEAM).lathe([[0, profile[0][1] + 0.025], ...profile, [0, 0.255]], 16);
  const [r, y] = profile[0];
  if (far()) return void b.use(hem, STILL).move(0, y - 0.002, 0, () => b.lathe([[r + 0.007, 0], [r + 0.003, 0.02]], 16));
  b.use(hem, STILL).move(0, y - 0.002, 0, () => b.lathe([[r - 0.004, 0], [r + 0.007, 0.003], [r + 0.004, 0.018], [r - 0.006, 0.021]], 16));
  b.use('#ffffff', SKIN).move(0, 0.225, 0, () => b.lathe([[0.055, 0], [0.05, 0.06], [0, 0.065]], 9));
}
export const belt = (b: Builder, y: number, r: number, color = LEATHER, high = 0.034): void => {
  const ring: Ring = far() ? [[r + 0.006, 0], [r + 0.004, high]] : [[r - 0.004, 0], [r + 0.004, 0.004], [r + 0.002, high], [r - 0.006, high + 0.002]];
  b.use(color, STILL).move(0, y, 0, () => b.lathe(ring, 14));
};
/** Une sangle en travers de la poitrine et du dos, de l'épaule droite à la hanche gauche. */
export const strap = (b: Builder, r: number, color = LEATHER, side = 1): void => {
  const n = far() ? 8 : 14;
  if (far()) r += 0.008;
  const path = Array.from({ length: n + 1 }, (_, k): Vec3 => {
    const a = (k / n) * Math.PI * 2;
    const x = Math.sin(a) * r;
    return [x, 0.115 - side * x * 0.85, Math.cos(a) * r * (1 - 0.22 * Math.max(0, (-side * x) / r))];
  });
  b.use(color, STILL).tube(path, 0.0125, 5);
};
const LOOSE: Ring = [[0.16, -0.058], [0.124, 0.065], [0.125, 0.14], [0.112, 0.2], [0.07, 0.245]];

/** Tablier de cuir et poches : un artisan. */
const apron = (): MeshData => {
  const b = new Builder(801);
  tunic(b, LOOSE);
  const at = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
  b.use('#a8703f', { vary: 0.02, snow: 0 });
  for (let k = -3; k <= 3; k++) {
    const [a0, a1] = [(k - 0.5) * 0.24, (k + 0.5) * 0.24];
    b.face([at(a0, 0.173, -0.07), at(a1, 0.173, -0.07), at(a1, 0.134, 0.06), at(a0, 0.134, 0.06)]);
    if (Math.abs(k) < 3) b.face([at(a0, 0.134, 0.06), at(a1, 0.134, 0.06), at(a1 * 0.8, 0.131, 0.165), at(a0 * 0.8, 0.131, 0.165)]);
  }
  belt(b, 0.048, 0.134, DARK, 0.026);
  b.use(DARK, STILL).move(0.045, -0.012, 0.158, () => b.pitch(-0.28, () => b.turn(0.25, () => b.box(0.062, 0.05, 0.02, { bevel: 0.008, middle: true }))));
  for (const s of [-1, 1]) b.tube([[s * 0.085, 0.16, 0.1], [s * 0.07, 0.225, 0.05], [s * 0.03, 0.245, -0.05]], 0.009, 5);
  return b.build(0.4);
};
/** Une besace en travers, de la corde à la taille. */
const satchel = (): MeshData => {
  const b = new Builder(802);
  tunic(b, [[0.168, -0.085], [0.122, 0.065], [0.124, 0.14], [0.112, 0.2], [0.07, 0.245]]);
  belt(b, 0.05, 0.127, CORD, 0.018);
  b.use(CORD, STILL).tube([[0.03, 0.055, 0.13], [0.036, 0.0, 0.147], [0.03, -0.035, 0.155]], [0.008, 0.007, 0.011], 5);
  strap(b, 0.137, '#7a4d2f', -1);
  b.move(-0.158, 0.005, 0.035, () => b.turn(-1.2, () => {
    b.use('#b07b48', STILL).box(0.12, 0.1, 0.058, { bevel: 0.02, middle: true });
    b.use('#8a5a36', STILL).move(0, 0.022, 0.012, () => b.box(0.126, 0.062, 0.05, { bevel: 0.016, middle: true }));
    b.use(BONE, STILL).move(0, -0.006, 0.04, () => b.ball(0.012, 0.012, 0.008));
  }));
  return b.build(0.4);
};
/** Une tunique courte à l'ourlet déchiré, une sangle, une pèlerine teinte bordée de fourrure. */
const hunter = (v: number): MeshData => {
  const b = new Builder(803 + v);
  const furs = v === 0 ? ['#d9c3a0', '#c4a67c', '#e9d9bd'] : ['#b5673a', '#cf8450', '#8f4c2b'];
  tunic(b, [[0.14, -0.035], [0.113, 0.065], [0.118, 0.14], [0.11, 0.2], [0.07, 0.245]], '#e9dcc0');
  b.use('#ffffff', TEAM);
  round(13, (a) => b.blade([Math.sin(a) * 0.14, -0.025, Math.cos(a) * 0.14], [Math.sin(a) * 0.35, -1, Math.cos(a) * 0.35], 0.06, 0.085, [Math.sin(a), 0.3, Math.cos(a)]));
  belt(b, 0.045, 0.118, DARK, 0.03);
  b.use(LEATHER, STILL).move(0.1, 0.035, 0.075, () => b.turn(0.95, () => b.box(0.06, 0.065, 0.036, { bevel: 0.012, middle: true })));
  b.use(BONE, STILL).move(-0.075, 0.02, 0.105, () => b.roll(0.25, () => blade(b, [[-0.085, 0, 0], [-0.03, 0.013, 0.007], [0.035, 0.012, 0.009]])));
  strap(b, 0.13);
  pelt(b, 15, 0.135, 0.15, 0.075, furs);
  b.use('#ffffff', TEAM).lathe([[0.152, 0.105], [0.17, 0.112], [0.16, 0.16], [0.122, 0.215], [0.06, 0.25]], 15);
  return b.build(0.35);
};
/** Large d'épaules : cuir clouté, disque de bronze, lanières sur les cuisses, épaulières et col de fourrure. */
const warrior = (v: number): MeshData => {
  const b = new Builder(807 + v);
  b.size(1.1, 1, 0.98, () => {
    tunic(b, [[0.182, -0.07], [0.142, 0.045], [0.15, 0.13], [0.142, 0.195], [0.08, 0.245]]);
    // Les lanières laissent voir la tunique entre elles.
    round(9, (a) => b.turn(a, () => b.move(0, 0.045, 0.146, () => b.pitch(-0.335, () => {
      b.use(LEATHER, STILL);
      if (far()) b.face([[-0.028, -0.095, 0.012], [0.028, -0.095, 0.012], [0.028, 0, 0.012], [-0.028, 0, 0.012]]);
      else b.move(0, 0, 0.007, () => b.slab([[-0.027, 0.005], [-0.027, -0.075], [0, -0.095], [0.027, -0.075], [0.027, 0.005]], 0.012));
    }))));
    belt(b, 0.03, 0.15, DARK, 0.044);
    b.use(SHINE, STILL).move(0, 0.053, 0.152, () => b.box(0.066, 0.05, 0.02, { bevel: 0.008, middle: true }));
    strap(b, 0.162, LEATHER, 1);
    b.use(BRONZE, STILL).move(0, 0.138, 0.146, () => b.pitch(Math.PI / 2 - 0.1, () => b.lathe(far() ? [[0.052, 0.008], [0, 0.014]] : [[0.054, -0.01], [0.053, 0.008], [0.044, 0.01], [0.04, 0.005], [0.018, 0.006], [0.014, 0.014], [0, 0.015]], 12)));
  });
  const furs = v ? ['#8d8f98', '#a9abb3', '#72747e'] : ['#7b5638', '#93694a', '#5f412a'];
  b.use(furs[0], { vary: 0.04, snow: 0.2 }).lathe([[0.158, 0.178], [0.162, 0.198], [0.128, 0.238], [0.08, 0.252]], 13);
  pelt(b, 13, 0.196, 0.158, 0.08, furs);
  pelt(b, 9, 0.24, 0.12, 0.075, furs);
  for (const s of [-1, 1]) {
    b.move(s * 0.165, 0.196, 0, () => b.roll(-s * 0.55, () => {
      b.use('#ffffff', TEAM).lathe(far() ? [[0.074, -0.025], [0.058, 0.026], [0, 0.05]] : [[0.072, -0.03], [0.074, -0.02], [0.062, 0.022], [0.034, 0.044], [0, 0.05]], 11);
      b.use(SHINE, STILL).move(0, -0.034, 0, () => b.lathe(far() ? [[0.079, 0], [0.076, 0.02]] : [[0.071, 0], [0.079, 0.004], [0.078, 0.016], [0.071, 0.019]], 11));
      if (!far()) b.move(0, 0.05, 0, () => b.ball(0.014, 0.01, 0.014, { detail: 0 }));
    }));
  }
  return b.build(0.35);
};
/** Une cape courte à grands plis, accrochée aux épaules. */
const cape = (): MeshData => {
  const b = new Builder(811);
  const cols = 8;
  const at = (i: number, j: number): Vec3 => {
    const u = (i / cols) * 2 - 1;
    const v = j / 3;
    const wide = 0.125 + v * 0.075;
    return [u * wide, -v * 0.31 + (1 - u * u) * 0.012, (1 - u * u) * -0.035 - 0.075 * v ** 0.8 + (i % 2 ? -0.013 : 0.009) * v];
  };
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < cols; i++) {
      const quad = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      b.use(j === 2 ? '#e4dcd2' : '#ffffff', TEAM).face([...quad].reverse(), i % 2 ? 1 : 0.93);
      b.face(quad.map(([x, y, z]): Vec3 => [x, y, z + 0.008]), 0.7);
    }
  }
  for (const s of [-1, 1]) b.use(SHINE, STILL).move(s * 0.118, 0.004, 0.012, () => b.ball(0.024, 0.024, 0.016));
  return b.build(0.2);
};

/** Une manche courte, le bras nu, et au poignet du bronze ou des bandes de peau. */
const arm = (metal: boolean) => (): MeshData => {
  const b = new Builder(813);
  b.use('#ffffff', TEAM).tube([[0, 0.012, 0], [0.008, -0.05, 0], [0.01, -0.076, 0.002]], [0.045, 0.047, 0.052], 9);
  // Sous l'épaulière, l'arrondi de l'épaule ne se voit pas.
  if (!metal) b.move(0, 0.012, 0, () => b.ball(0.045));
  b.use('#ffffff', SKIN).tube([[0.01, -0.07, 0.002], [0.012, -0.145, 0.008]], [0.039, 0.036], 9);
  if (metal) {
    b.use(BRONZE, STILL).tube([[0.012, -0.098, 0.004], [0.012, -0.146, 0.008]], [0.047, 0.042], 9);
    b.use(SHINE, STILL).tube([[0.012, -0.096, 0.004], [0.012, -0.108, 0.005]], [0.051, 0.051], 9);
  } else {
    b.use(LEATHER, STILL).tube([[0.012, -0.112, 0.005], [0.012, -0.146, 0.008]], [0.043, 0.042], 9);
    b.use(CORD, STILL).tube([[0.012, -0.124, 0.006], [0.012, -0.133, 0.007]], [0.046, 0.046], 9);
  }
  b.use('#ffffff', SKIN).move(0.012, -0.172, 0.011, () => b.ball(0.038, 0.041, 0.04, { detail: 2 }));
  if (!far()) b.move(0.0, -0.163, 0.045, () => b.ball(0.014, 0.018, 0.014));
  return b.build(0.2);
};
/** La jambe nue, dans des bottes de fourrure ou des jambières de bronze. */
const leg = (metal: boolean) => (): MeshData => {
  const b = new Builder(815);
  b.use('#ffffff', SKIN).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.14, 0]], [0.06, 0.052, 0.047], 9);
  if (metal) {
    b.use(DARK, { vary: 0.02, snow: 0.2 }).tube([[0, -0.13, 0], [0, -0.215, 0]], [0.053, 0.053], 9);
    b.use(BRONZE, STILL).move(0, -0.2, 0.008, () => b.lathe([[0.058, 0], [0.058, 0.07], [0.066, 0.1], [0.052, 0.112]], 9));
    b.use(DARK, { vary: 0.02, snow: 0.2 });
  } else {
    b.use('#c9ae86', { vary: 0.03, snow: 0.2 }).tube([[0, -0.12, 0], [0, -0.215, 0]], [0.058, 0.055], 9);
    pelt(b, 9, -0.105, 0.05, 0.05, ['#e6d3b1', '#d2b88f']);
    b.use(LEATHER, STILL).tube([[0, -0.17, 0], [0, -0.182, 0]], [0.061, 0.061], 9);
    b.use('#a3805a', { vary: 0.03, snow: 0.2 });
  }
  b.move(0, -0.218, 0.02, () => b.ball(0.057, 0.034, 0.082, { detail: 2 }));
  return b.build(0.2);
};

// ------------------------------------------------------- les visages

/** Des mèches sur le front, pour qui cache le reste de ses cheveux. */
const fringe = (): MeshData => {
  const b = new Builder(821);
  b.use('#ffffff', HAIR);
  for (const [x0, x1, y] of [[-0.03, -0.16, 0.262], [-0.02, -0.095, 0.292], [0.0, -0.01, 0.302], [0.02, 0.085, 0.29], [0.04, 0.155, 0.258]] as const) {
    b.tube([onFace(x0, 0.395, -0.01), onFace((x0 + x1) * 0.55, 0.345, 0.004), onFace(x1, y, 0.002)], [0.05, 0.046, 0.006], 7);
  }
  return b.build(0);
};
/** Deux nattes qui sortent de la capuche ou du casque. */
const braids = (): MeshData => {
  const b = new Builder(822);
  for (const s of [-1, 1]) {
    b.use('#ffffff', HAIR);
    if (far()) b.tube([[s * 0.19, 0.1, 0.11], [s * 0.185, 0.0, 0.135], [s * 0.166, -0.13, 0.155]], [0.04, 0.038, 0.018], 7);
    else for (let k = 0; k < 4; k++) b.move(s * (0.19 - k * 0.008), 0.07 - k * 0.055, 0.115 + k * 0.012, () => b.ball(0.04 - k * 0.004, 0.036, 0.04 - k * 0.004));
    b.use(BONE, STILL).move(s * 0.166, -0.128, 0.155, () => b.ball(0.022, 0.018, 0.022, { detail: 0 }));
  }
  return b.build(0.1);
};
/** Ce qui dépasse d'un casque ou d'un bonnet : la nuque et les tempes. */
const mane = (): MeshData => {
  const b = new Builder(826);
  b.use('#ffffff', HAIR).move(0, 0.13, -0.118, () => b.ball(0.208, 0.14, 0.115, { detail: 2, shape: (n) => 1 + Math.sin(n[0] * 16) * 0.025 }));
  if (!far()) for (const s of [-1, 1]) b.move(s * 0.213, 0.155, -0.003, () => b.ball(0.047, 0.09, 0.077, { detail: 1 }));
  return b.build(0.1);
};
/** Les yeux, quand on ne voit plus qu'eux du visage. */
const dots = (): MeshData => {
  const b = new Builder(827);
  b.use('#2c1d18', { vary: 0, snow: 0 });
  for (const s of [-1, 1]) b.face(Array.from({ length: 6 }, (_, k) => onFace(s * 0.077 + Math.cos((k / 6) * 6.283) * 0.027, 0.199 + Math.sin((k / 6) * 6.283) * 0.036, 0.007)));
  return b.build(0);
};
const lashes = (): MeshData => {
  const b = new Builder(823);
  b.use('#2c1d18', STILL);
  for (const s of [-1, 1]) for (const [k, y] of [[0, 0.224], [1, 0.212]] as const) b.tube([onFace(s * (0.093 + k * 0.005), y), onFace(s * (0.112 + k * 0.006), y + 0.013 - k * 0.006, 0.01)], [0.006, 0.0025], 4);
  return b.build(0);
};
/** De gros sourcils froncés. */
const brows = (): MeshData => {
  const b = new Builder(824);
  b.use('#ffffff', { ...HAIR, tint: 1 });
  for (const s of [-1, 1]) b.tube([onFace(s * 0.036, 0.238, 0.01), onFace(s * 0.078, 0.257, 0.012), onFace(s * 0.118, 0.253, 0.008)], [0.012, 0.014, 0.005], 5);
  return b.build(0);
};
/** Deux traits de peinture sur chaque joue, à la couleur du joueur. */
const paint = (): MeshData => {
  const b = new Builder(825);
  b.use('#ffffff', { ...TEAM, snow: 0 });
  for (const s of [-1, 1]) for (const y of [0.148, 0.118]) b.tube([0.088, 0.12, 0.152].map((x) => onFace(s * x, y + (x - 0.1) * 0.16, 0.002)), [0.005, 0.0085, 0.004], 4);
  return b.build(0);
};

// ------------------------------------------------------- les coiffes

/** Un chapeau de paille tressée, au ruban et au bord teints. */
const sun = (): MeshData => {
  const b = new Builder(831);
  b.move(0, 0.325, -0.012, () => b.pitch(-0.1, () => {
    if (far()) b.use(STRAW, { vary: 0.02 }).lathe([[0.2, -0.01], [0.292, -0.03], [0.292, -0.012], [0.2, 0.004]], 18);
    else [0.2, 0.231, 0.262].forEach((r, k) => b.use(k % 2 ? '#e7c679' : STRAW, { vary: 0.02 }).lathe([[r, -0.01 - k * 0.006], [r + 0.034, -0.017 - k * 0.006], [r + 0.034, -0.005 - k * 0.006], [r + 0.017, 0.008 - k * 0.006], [r, 0.001 - k * 0.006]], 18));
    b.use('#ffffff', TEAM).move(0, -0.034, 0, () => b.lathe([[0.284, 0.004], [0.312, 0], [0.32, 0.013], [0.308, 0.026], [0.284, 0.022]], 20));
    const crown: Ring = [[0.226, 0.03], [0.216, 0.092], [0.182, 0.132], [0.128, 0.157], [0.064, 0.168], [0, 0.17]];
    if (far()) b.use(STRAW, { vary: 0.02 }).lathe(crown.filter((_, k) => k !== 1 && k !== 4), 18);
    // Chaque tour de tresse déborde un peu sur le suivant.
    else for (let k = 1; k < crown.length; k++) b.use(k % 2 ? STRAW : '#e7c679', { vary: 0.02 }).lathe([crown[k - 1], crown[k], [crown[k][0] * 0.96, crown[k][1] - 0.006]], 18);
    b.use('#ffffff', TEAM).lathe([[0.222, 0], [0.235, 0.004], [0.23, 0.062], [0.215, 0.066]], 18);
    for (const s of [-1, 1]) b.blade([0.02 * s, 0.035, -0.232], [s * 0.35, -0.35, -1], 0.17, 0.075, [0, 1, -0.2], 0.95);
  }));
  return b.build(0.3);
};
/** Un fichu à pois, noué sur la nuque. */
const kerchief = (): MeshData => {
  const b = new Builder(832);
  const [cx, cy, cz] = [0, 0.216, -0.012];
  b.use('#ffffff', TEAM).move(cx, cy, cz, () => b.ball(0.252, 0.236, 0.24, { detail: 3, shape: (n) => (n[2] > 0.4 && n[1] < 0.6 ? 0.82 : n[1] < -0.5 ? 0.86 : 1 + Math.sin(Math.atan2(n[0], -n[2]) * 7) * 0.012 * Math.max(0, 0.7 - n[1])) }));
  b.use(CREAM, STILL);
  if (!far()) for (const [a, up] of [[0, 0.95], [1.0, 1.05], [-1.0, 1.05], [2.1, 1.0], [-2.1, 1.0], [3.14, 0.85], [1.55, 0.55], [-1.55, 0.55], [2.6, 0.45], [-2.6, 0.45]] as const) {
    const n: Vec3 = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)];
    b.move(cx + n[0] * 0.25, cy + n[1] * 0.234, cz + n[2] * 0.238, () => b.turn(a, () => b.pitch(Math.PI / 2 - up, () => b.ball(0.022, 0.007, 0.022))));
  }
  b.use('#ffffff', TEAM).move(0, 0.1, -0.232, () => b.ball(0.04, 0.034, 0.034));
  for (const s of [-1, 1]) b.move(0, 0.095, -0.24, () => b.roll(s * 0.75, () => b.pitch(0.25, () => b.move(0, -0.15, 0, () => blade(b, [[0, 0.03, 0.006], [0.06, 0.042, 0.012], [0.14, 0.012, 0.016]])))));
  return b.build(0.2);
};
/** Un bonnet de laine dont la pointe retombe. */
const bonnet = (): MeshData => {
  const b = new Builder(833);
  b.move(0, 0.262, -0.012, () => b.pitch(-0.12, () => {
    // La laine en trop s'affaisse sur la nuque.
    b.use('#ffffff', TEAM).move(0.02, 0.085, -0.045, () => b.pitch(0.16, () => b.ball(0.262, 0.15, 0.27, { detail: 3, shape: (n) => 1 + Math.sin(Math.atan2(n[0], n[2]) * 9) * 0.02 * (1 - Math.abs(n[1])) })));
    b.use('#c8a273', { vary: 0.02 }).lathe([[0.24, -0.004], [0.258, 0.004], [0.264, 0.034], [0.252, 0.062], [0.236, 0.066]], 16);
  }));
  return b.build(0.25);
};

type Beast = 'plain' | 'russet' | 'wolf' | 'fox';
/** Une capuche teinte, bordée de fourrure : en pointe, ou avec les oreilles de la bête. */
const hood = (kind: Beast) => (): MeshData => {
  const b = new Builder(836);
  const fur = { plain: ['#efe0c2', '#dcc59c'], russet: ['#c4774a', '#a85c34'], wolf: ['#8b8e99', '#a7aab4'], fox: ['#d9793a', '#f0a562'] }[kind];
  const ears = kind === 'wolf' || kind === 'fox';
  b.use('#ffffff', TEAM).move(0, 0.21, -0.02, () => b.ball(0.268, 0.264, 0.256, { detail: 3, shape: (n) => (n[2] > 0.35 && n[1] < 0.6 ? 0.78 : 1 + Math.max(0, -n[2]) * Math.max(0, n[1]) * (ears ? 0.1 : 0.3)) }));
  const rim = (a: number, r: number, z: number): Vec3 => [Math.cos(a) * r, 0.206 + Math.sin(a) * r, z + Math.max(0, Math.sin(a)) * 0.018];
  const [n, m] = far() ? [8, 10] : [14, 18];
  b.use(fur[0], { vary: 0.04, snow: 0.2 }).tube(Array.from({ length: n + 1 }, (_, k) => rim(-0.72 + (k / n) * (Math.PI + 1.44), 0.23, 0.085)), 0.03, 6);
  for (let k = 0; k <= m; k++) {
    const a = -0.72 + (k / m) * (Math.PI + 1.44);
    b.use(fur[k % 2], { vary: 0.06, snow: 0.2 }).blade(rim(a, 0.222, 0.1), [Math.cos(a), Math.sin(a), 0.35 - (k % 3) * 0.3], 0.072 + b.random() * 0.02, 1.1 / m, [Math.cos(a) * 0.4, Math.sin(a) * 0.4 + 0.3, 1]);
  }
  if (ears) {
    for (const s of [-1, 1]) {
      b.move(s * 0.135, 0.405, -0.035, () => b.roll(-s * 0.42, () => b.turn(s * 0.25, () => {
        b.use(fur[0], { vary: 0.03, snow: 0.2 });
        blade(b, [[-0.02, 0.066, 0.034], [0.06, 0.062, 0.03], [0.165, 0, 0]]);
        b.use(kind === 'fox' ? '#3d2a22' : '#4c4d58', STILL).move(0, 0, 0.016, () => blade(b, [[0.01, 0.036, 0.018], [0.055, 0.036, 0.016], [0.122, 0, 0]]));
      })));
    }
    // Une crinière du front à la nuque.
    const back = (a: number, r: number): Vec3 => [0, 0.21 + Math.sin(a) * r * 1.02, -0.02 + Math.cos(a) * r * 0.97];
    b.use(fur[0], { vary: 0.04, snow: 0.2 }).tube(Array.from({ length: 8 }, (_, k) => back(1.0 + k * 0.33, 0.268)), [0.012, 0.026, 0.034, 0.038, 0.038, 0.034, 0.026, 0.008], 5);
    for (let k = 0; k < (far() ? 6 : 12); k++) {
      const a = 1.05 + (k / (far() ? 5 : 11)) * 2.1;
      b.use(fur[(k + 1) % 2], { vary: 0.06, snow: 0.2 }).blade([(k % 2 ? 1 : -1) * 0.012, ...back(a, 0.284).slice(1)] as unknown as Vec3, [(k % 2 ? 1 : -1) * 0.35, Math.sin(a) * 0.5 + Math.cos(a) * -0.2, Math.cos(a) * 0.5 - Math.sin(a) * 0.9], 0.1, 0.075, [0, Math.sin(a), Math.cos(a)]);
    }
  } else {
    b.use('#ffffff', TEAM).tube([[0, 0.36, -0.1], [0, 0.45, -0.21], [0, 0.47, -0.33], [0, 0.42, -0.42]], [0.15, 0.105, 0.055, 0.008], 10);
    if (!far()) b.use(CORD, STILL).tube([[0, 0.459, -0.27], [0, 0.468, -0.292]], [0.088, 0.079], 10);
  }
  return b.build(0.25);
};

/** Une brosse de crin teinte qui suit l'arrondi d'un casque, du front à la nuque ou d'une tempe à l'autre. */
function crest(b: Builder, across: boolean): void {
  const [from, to, n] = across ? [0.28, Math.PI - 0.28, 10] : [0.62, Math.PI + 0.55, 12];
  b.turn(across ? Math.PI / 2 : 0, () => {
    for (let k = 0; k < n; k++) {
      const a = from + ((k + 0.5) / n) * (to - from);
      const high = 0.105 + Math.sin((k + 0.5) / n * Math.PI) * 0.045;
      b.move(0, Math.sin(a) * 0.205, Math.cos(a) * 0.235, () => b.pitch(Math.PI / 2 - a, () => {
        b.use(k % 2 ? '#ffffff' : '#ece4da', TEAM).move(0, 0.012, 0, () => b.box(0.075, high, 0.066, { bevel: 0.008, taper: 1.05, taperZ: 1.42 }));
      }));
    }
    if (!far()) b.use(DARK, STILL).tube(Array.from({ length: 8 }, (_, k): Vec3 => {
      const a = from + (k / 7) * (to - from);
      return [0, Math.sin(a) * 0.208, Math.cos(a) * 0.24];
    }), 0.021, 5);
  });
}
export const cheeks = (b: Builder, color: string): void => {
  for (const s of [-1, 1]) {
    b.move(s * 0.217, 0.178, 0.05, () => b.turn(s * -0.3, () => b.roll(s * -0.3, () => {
      b.use(color, STILL).box(0.022, 0.15, 0.1, { bevel: 0.009, middle: true, taperZ: 1.3 });
      if (!far()) b.use(SHINE, STILL).move(s * 0.012, 0.045, 0.0, () => b.ball(0.009, 0.013, 0.013, { detail: 0 }));
    })));
  }
};
export const DOME: Ring = [[0.25, 0], [0.254, 0.02], [0.244, 0.075], [0.205, 0.14], [0.13, 0.186], [0.05, 0.203], [0, 0.205]];
/** Le casque : bronze à brosse, cuir à plumes, défenses de sanglier, bronze à brosse en travers. */
const helm = (v: number): MeshData => {
  const b = new Builder(841 + v);
  b.move(0, 0.272, -0.014, () => b.pitch(-0.2, () => b.size(0.955, 1, 0.955, () => {
    if (v === 0 || v === 3) {
      b.use(v ? '#b9793a' : BRONZE, { vary: 0.02, snow: 0.2 }).lathe(DOME, 16);
      b.use(SHINE, STILL).lathe([[0.25, -0.012], [0.268, -0.006], [0.268, 0.03], [0.252, 0.036]], 16);
      b.move(0, 0.012, 0, () => crest(b, v === 3));
    } else if (v === 1) {
      b.use('#9a6238', { vary: 0.02, snow: 0.2 }).lathe(DOME, 16);
      b.use(SHINE, STILL).lathe([[0.25, -0.012], [0.267, -0.006], [0.267, 0.026], [0.252, 0.032]], 16);
      for (const turn of [0, Math.PI / 2]) b.turn(turn, () => b.use(BRONZE, STILL).tube(Array.from({ length: 9 }, (_, k): Vec3 => { const a = 0.16 + (k / 8) * (Math.PI - 0.32); return [0, Math.sin(a) * 0.212 + 0.004, Math.cos(a) * 0.255]; }), 0.017, 5));
      b.use(BONE, STILL);
      if (!far()) round(9, (a) => b.move(Math.sin(a) * 0.262, 0.05, Math.cos(a) * 0.262, () => b.turn(a, () => b.pitch(Math.PI, () => b.lathe([[0.016, 0], [0, 0.045]], 5)))), -1.9, 1.9);
      for (const [roll, tall] of [[-0.95, 0.9], [-0.5, 1.1], [0, 1.22], [0.5, 1.1], [0.95, 0.9]]) {
        b.move(roll * -0.04, 0.15, -0.165, () => b.pitch(-0.16, () => b.roll(roll, () => b.size(tall, tall, tall, () => {
          b.use('#ffffff', TEAM);
          blade(b, [[0, 0.012, 0.01], [0.09, 0.045, 0.012], [0.19, 0.047, 0.01], [0.26, 0, 0]]);
          if (!far()) b.use(CREAM, STILL).tube([[0, -0.02, 0.004], [0, 0.17, 0.006]], [0.012, 0.004], 4);
        }))));
      }
    } else {
      // Des défenses cousues en rangs serrés sur une calotte de cuir.
      b.use(LEATHER, { vary: 0.02 }).lathe(DOME, 14);
      for (const [y, r0, r1, n] of [[0.012, 0.262, 0.252, 17], [0.078, 0.25, 0.213, 15], [0.137, 0.212, 0.142, 11]] as const) {
        if (far()) b.use(BONE, { vary: 0.07, snow: 0.1 }).lathe([[r0 + 0.012, y - 0.006], [r1 + 0.012, y + 0.056]], 14, { smooth: false });
        else round(n, (a) => b.turn(a, () => b.move(0, y, r0, () => b.pitch(-Math.atan2(r0 - r1, 0.058), () => {
          b.use(BONE, { vary: 0.07, snow: 0.1 });
          blade(b, [[-0.004, 0.034, 0.008], [0.03, 0.04, 0.013], [0.068, 0.026, 0.005]], [1]);
        }))));
      }
      b.use(SHINE, STILL).lathe([[0.25, -0.018], [0.27, -0.012], [0.27, 0.012], [0.252, 0.018]], 16);
      b.move(0, 0.19, 0, () => b.lathe([[0.05, 0], [0.045, 0.03], [0.03, 0.045], [0.036, 0.07]], 9));
      b.use('#ffffff', TEAM).tube([[0, 0.25, 0.01], [0, 0.34, -0.04], [0, 0.34, -0.17], [0, 0.22, -0.29], [0, 0.07, -0.32]], [0.034, 0.075, 0.09, 0.07, 0.008], 9);
    }
  })));
  cheeks(b, v === 0 || v === 3 ? BRONZE : LEATHER);
  return b.build(0.25);
};

// ------------------------------------------------------- les outils, tenus à l'origine : le manche le long de y, le coup vers +z

const axe = (): MeshData => {
  const b = new Builder(851);
  handle(b, -0.15, 0.38, 0.0165);
  b.use(ROCK, { vary: 0.05, snow: 0 }).move(0, 0.3, 0, () => ahead(b, () => blade(b, [[-0.085, 0.014, 0.014], [-0.06, 0.034, 0.03], [0.02, 0.046, 0.037], [0.1, 0.066, 0.024], [0.158, 0.08, 0.002], [0.17, 0.05, 0]])));
  lash(b, 0.238, 0.021, 2);
  lash(b, 0.348, 0.021, 2);
  b.use(CORD, STILL);
  if (!far()) for (const s of [-1, 1]) b.tube([[s * 0.024, 0.245, 0.02], [s * 0.042, 0.3, 0], [s * 0.024, 0.355, -0.02]], 0.0075, 4);
  return b.build(0);
};
const pick = (): MeshData => {
  const b = new Builder(852);
  handle(b, -0.15, 0.4, 0.0165);
  b.use(ROCK, { vary: 0.05, snow: 0 }).move(0, 0.35, 0, () => {
    b.pitch(Math.PI / 2 + 0.16, () => b.lathe([[0.04, 0], [0.036, 0.08], [0.022, 0.16], [0, 0.235]], 6, { smooth: false }));
    b.pitch(-Math.PI / 2 - 0.16, () => b.lathe([[0.04, 0], [0.036, 0.06], [0.024, 0.11], [0, 0.16]], 6, { smooth: false }));
  });
  b.use(LEATHER, STILL).move(0, 0.35, 0, () => b.box(0.082, 0.05, 0.05, { bevel: 0.014, middle: true }));
  lash(b, 0.29, 0.021, 2);
  lash(b, 0.378, 0.021, 1);
  return b.build(0);
};
const hoe = (): MeshData => {
  const b = new Builder(853);
  handle(b, -0.17, 0.47, 0.016);
  b.use(ROCK, { vary: 0.05, snow: 0 }).move(0, 0.43, 0.0, () => b.pitch(1.95, () => blade(b, [[-0.035, 0.026, 0.018], [0.03, 0.044, 0.026], [0.1, 0.078, 0.018], [0.165, 0.07, 0.003], [0.178, 0.03, 0]])));
  lash(b, 0.385, 0.021, 2);
  lash(b, 0.44, 0.021, 1);
  return b.build(0);
};
const hammer = (): MeshData => {
  const b = new Builder(854);
  handle(b, -0.12, 0.33, 0.0165);
  b.move(0, 0.27, 0, () => b.pitch(Math.PI / 2, () => {
    b.use(ROCK, { vary: 0.05, snow: 0 }).lathe([[0, -0.108], [0.046, -0.104], [0.062, -0.075], [0.052, -0.02], [0.052, 0.02], [0.062, 0.075], [0.046, 0.104], [0, 0.108]], 8, { smooth: false });
    b.use(LEATHER, STILL).lathe([[0.052, -0.024], [0.061, -0.02], [0.061, 0.02], [0.052, 0.024]], 8);
  }));
  lash(b, 0.19, 0.021, 2);
  return b.build(0);
};

// ------------------------------------------------------- les armes

/** Une lance à pointe de silex, deux plumes teintes au col. */
const spear = (): MeshData => {
  const b = new Builder(861);
  b.use(WOOD, STILL).tube([[0, -0.32, 0], [0, 0.1, 0.004], [0, 0.56, 0]], [0.013, 0.0165, 0.014], 6);
  b.use(DARK, STILL).tube([[0, -0.045, 0.003], [0, 0.05, 0.004]], 0.0205, 6);
  b.use(FLINT, { vary: 0.09, snow: 0 });
  blade(b, [[0.525, 0.014, 0.014], [0.575, 0.05, 0.02], [0.64, 0.042, 0.017], [0.755, 0, 0]]);
  lash(b, 0.515, 0.02, 3);
  b.use('#ffffff', TEAM);
  for (const s of [-1, 1]) b.move(0, 0.52, 0, () => b.roll(s * 2.55, () => blade(b, [[0, 0.01, 0.005], [0.05, 0.026, 0.007], [0.13, 0, 0]])));
  return b.build(0);
};
/** Des sagaies de rechange dans leur étui, en travers du dos. */
const javelins = (): MeshData => {
  const b = new Builder(862);
  b.roll(0.62, () => {
    b.use(LEATHER, STILL).move(0, -0.2, 0, () => b.lathe([[0, 0], [0.042, 0.004], [0.052, 0.2], [0.058, 0.25], [0.05, 0.25], [0, 0.2]], 9));
    b.use('#ffffff', TEAM).move(0, -0.07, 0, () => b.lathe([[0.046, 0], [0.054, 0.004], [0.056, 0.04], [0.049, 0.044]], 9));
    for (const [x, z, tall, lean] of [[-0.024, 0.01, 0.31, 0.1], [0.022, 0.012, 0.35, -0.03], [0, -0.024, 0.28, -0.14]]) {
      b.move(x, 0, z, () => b.roll(lean, () => {
        b.use(WOOD_PALE, STILL).tube([[0, -0.1, 0], [0, tall, 0]], 0.0105, 5);
        b.use(FLINT, { vary: 0.09, snow: 0 }).move(0, tall, 0, () => blade(b, [[-0.02, 0.012, 0.012], [0.02, 0.034, 0.014], [0.1, 0, 0]]));
        b.use(CORD, STILL).move(0, tall - 0.028, 0, () => b.lathe([[0.012, 0], [0.018, 0.012], [0.012, 0.024]], 5));
      }));
    }
  });
  return b.build(0.1);
};
/** L'arc et le carquois, croisés dans le dos. */
const bow = (): MeshData => {
  const b = new Builder(863);
  b.roll(-0.75, () => {
    const at = (a: number): Vec3 => [0.17 - Math.cos(a) * 0.25 + Math.max(0, Math.abs(a) - 1.0) * -0.12, Math.sin(a) * 0.36, -0.045];
    const n = far() ? 6 : 10;
    const curve = Array.from({ length: n + 1 }, (_, k) => at(-1.25 + (k / n) * 2.5));
    b.use('#a8693a', STILL).tube(curve, curve.map((_, k) => 0.006 + Math.sin((k / n) * Math.PI) * 0.015), 6);
    if (!far()) b.use(DARK, STILL).tube([at(-0.16), at(0), at(0.16)], 0.025, 6);
    b.use(CREAM, STILL).tube([curve[0], curve[n]], 0.0035, 3);
  });
  b.roll(0.62, () => {
    b.use(LEATHER, STILL).move(0, -0.18, 0, () => b.lathe([[0, 0], [0.04, 0.004], [0.052, 0.25], [0.044, 0.25], [0, 0.2]], 9));
    b.use('#ffffff', TEAM).move(0, 0.03, 0, () => b.lathe([[0.048, 0], [0.056, 0.004], [0.058, 0.04], [0.05, 0.044]], 9));
    for (const [x, z, tall] of [[-0.022, 0.012, 0.15], [0.02, 0.016, 0.18], [0.004, -0.022, 0.165]]) {
      b.move(x, 0, z, () => {
        b.use(WOOD_PALE, STILL).tube([[0, 0, 0], [0, tall, 0]], 0.007, 4);
        b.use(CREAM, STILL);
        for (const turn of far() ? [0.7] : [0, Math.PI / 2]) b.turn(turn, () => b.move(0, tall - 0.05, 0, () => blade(b, [[0, 0.006, 0.004], [0.02, 0.024, 0.004], [0.075, 0.018, 0.004], [0.08, 0, 0]])));
      });
    }
  });
  return b.build(0.1);
};
/** Une massue cloutée d'éclats de silex. */
const club = (): MeshData => {
  const b = new Builder(864);
  b.use(WOOD, STILL).lathe([[0, -0.09], [0.028, -0.088], [0.024, -0.066], [0.019, -0.04], [0.021, 0.06], [0.038, 0.17], [0.064, 0.27], [0.068, 0.335], [0.05, 0.385], [0, 0.398]], 9);
  b.use(DARK, STILL).lathe([[0.021, -0.045], [0.026, -0.04], [0.028, 0.045], [0.022, 0.05]], 7);
  b.use(SHINE, STILL).move(0, 0.175, 0, () => b.lathe([[0.038, 0], [0.047, 0.004], [0.053, 0.026], [0.045, 0.03]], 9));
  for (const [y, r, spin] of [[0.258, 0.058, 0], [0.322, 0.064, 0.63]]) {
    round(5, (a) => b.use('#c9d1d6', { vary: 0.06, snow: 0 }).move(0, y, 0, () => b.turn(a + spin, () => b.move(0, 0, r, () => b.pitch(Math.PI / 2 - 0.15, () => b.lathe([[0.026, -0.012], [0, 0.044]], 4, { smooth: false }))))));
  }
  return b.build(0);
};
/** L'épée courte, en feuille de laurier. */
const sword = (): MeshData => {
  const b = new Builder(865);
  b.turn(Math.PI / 2, () => {
    b.use(SHINE, { vary: 0.05, snow: 0 });
    blade(b, [[0.05, 0.03, 0.014], [0.13, 0.03, 0.015], [0.27, 0.052, 0.014], [0.34, 0.044, 0.012], [0.45, 0, 0]]);
    b.use(BRONZE, STILL).move(0, 0.045, 0, () => b.box(0.125, 0.03, 0.044, { bevel: 0.011, middle: true }));
    b.use(DARK, STILL).tube([[0, -0.05, 0], [0, 0.04, 0]], [0.019, 0.017], 7);
    b.use(SHINE, STILL).move(0, -0.062, 0, () => b.ball(0.03, 0.022, 0.026));
  });
  return b.build(0);
};
/** La hache de bronze, au tranchant en croissant. */
const broadaxe = (): MeshData => {
  const b = new Builder(866);
  handle(b, -0.13, 0.4, 0.0175);
  b.use(BRONZE, STILL).tube([[0, 0.255, 0], [0, 0.39, 0]], 0.026, 7);
  b.use(SHINE, { vary: 0.05, snow: 0 }).move(0, 0.325, 0, () => ahead(b, () => blade(b, [[-0.08, 0, 0], [-0.03, 0.026, 0.02], [0.03, 0.034, 0.024], [0.09, 0.062, 0.016], [0.13, 0.115, 0.004], [0.165, 0.06, 0], [0.17, 0, 0]])));
  b.use(DARK, STILL).tube([[0, -0.05, 0], [0, 0.05, 0]], 0.0215, 7);
  return b.build(0);
};

/** Hauteur du bouclier bombé, à une distance du milieu. */
export const bulge = (r: number): number => 0.058 * (1 - (r / 0.212) ** 2);
/** Un bouclier rond, tenu à l'origine et tourné vers +z : teint, peint de clair, cerclé de bronze. */
const shield = (v: number): MeshData => {
  const b = new Builder(871 + v);
  b.move(0, 0, 0.03, () => {
    b.pitch(Math.PI / 2, () => {
      b.use('#ffffff', { ...TEAM, snow: 0 }).lathe([[0.212, bulge(0.212)], [0.16, bulge(0.16)], [0.1, bulge(0.1)], [0.05, bulge(0.05)]], 22);
      b.use(v % 2 ? LEATHER : BRONZE, STILL).lathe(far() ? [[0.212, -0.018], [0.23, 0.002], [0.2, 0.016]] : [[0.2, -0.018], [0.222, -0.014], [0.23, 0.0], [0.224, 0.014], [0.202, 0.014]], 22);
      b.use(WOOD, STILL).lathe([[0, -0.012], [0.204, -0.012]], 14);
      b.use(SHINE, STILL).lathe(far() ? [[0.066, 0.05], [0.042, 0.08], [0, 0.104]] : [[0.066, 0.046], [0.062, 0.062], [0.045, 0.066], [0.038, 0.09], [0.018, 0.104], [0, 0.106]], 12);
    });
    const spot = (a: number, r: number): Vec3 => [Math.sin(a) * r, Math.cos(a) * r, bulge(r) + 0.005];
    b.use(CREAM, STILL);
    /** Une bande peinte qui va d'un rayon à l'autre : à chaque pas son angle et sa demi-ouverture. */
    const streak = (rows: ReadonlyArray<readonly [number, number, number]>): void => {
      for (let k = 1; k < rows.length; k++) {
        const [r0, a0, w0] = rows[k - 1];
        const [r1, a1, w1] = rows[k];
        const quad = [spot(a0 + w0, r0), spot(a1 + w1, r1), spot(a1 - w1, r1), spot(a0 - w0, r0)];
        b.face(w1 === 0 ? [quad[0], quad[1], quad[3]] : quad, 1);
      }
    };
    if (v === 0) round(4, (a) => streak([[0.066, a, 0.2], [0.12, a, 0.15], [0.17, a, 0.17], [0.2, a, 0.2]]), Math.PI / 4, Math.PI * 2.25);
    else if (v === 1) round(9, (a) => streak([[0.078, a, 0.27], [0.12, a, 0.13], [0.185, a, 0]]));
    else if (v === 2) round(22, (a) => streak([[0.122, a, Math.PI / 22 + 0.004], [0.154, a, Math.PI / 22 + 0.004]]));
    else round(3, (a) => streak([[0.07, a, 0.3], [0.1, a + 0.35, 0.26], [0.13, a + 0.72, 0.2], [0.16, a + 1.1, 0.14], [0.192, a + 1.5, 0]]));
    b.use(SHINE, STILL);
    if (!far()) round(8, (a) => b.move(Math.sin(a) * 0.212, Math.cos(a) * 0.212, 0.014, () => b.ball(0.012, 0.012, 0.01, { detail: 0 })), 0.2, Math.PI * 2 + 0.2);
  });
  if (!far()) b.use(DARK, STILL).tube([[-0.07, 0, 0.018], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.018]], 0.013, 5);
  return b.build(0.15);
};

const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));

export const FOLK: Record<string, () => MeshData> = {
  'garb:apron': apron,
  'garb:satchel': satchel,
  ...many('garb:hunter', 2, hunter),
  ...many('garb:warrior', 2, warrior),
  cape,
  'arm:hide': arm(false),
  'arm:bronze': arm(true),
  'leg:fur': leg(false),
  'leg:bronze': leg(true),
  fringe,
  braids,
  mane,
  dots,
  lashes,
  brows,
  paint,
  'hat:sun': sun,
  'hat:kerchief': kerchief,
  'hat:bonnet': bonnet,
  'hood:plain': hood('plain'),
  'hood:wolf': hood('wolf'),
  'hood:russet': hood('russet'),
  'hood:fox': hood('fox'),
  ...many('helm', 4, helm),
  'stone:axe': axe,
  'stone:pick': pick,
  'stone:hoe': hoe,
  'stone:hammer': hammer,
  spear,
  javelins,
  bow,
  club,
  sword,
  broadaxe,
  ...many('shield', 4, shield),
};
