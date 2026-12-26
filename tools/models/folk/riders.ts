import { AQUA, CERAMIC, GOLD, HONEY } from '../epochs.ts';
import { BONE, blade, BRONZE, CORD, CREAM, DARK, DOME, far, handle, lash, LEATHER, pelt, round, SHINE, SKIN, STILL, TEAM, type Ring } from '../folk.ts';
import { cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Ceux qui montent les bêtes, aux six époques. Le buste est coupé pour la selle, la cuisse et le mollet se plient au genou ;
 * tête, cheveux et bras restent ceux de tout le monde. Chaque pièce a son articulation à l'origine, l'avant vers +z.
 */

type Paint = (b: Builder) => void;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const METAL = { vary: 0.03, snow: 0 } as const;
const GLAZE = { vary: 0, snow: 0 } as const;
const DEEP = '#a4622b';
const LINEN = '#f8ead0';
const STEEL = '#8f9cab';
const BRIGHT = '#b4c0cb';
const LINKS = '#76828f';
const BRASS = '#d79f38';
const GILT = '#f4cb66';
const SOOT = '#2d2a2c';
const HIDE = '#7a4b2d';
const PETROL = '#2f7a86';
const SHELLAC = '#fbf1dd';
const CHROME = '#b3c1cb';
const FURS = ['#e6d3b1', '#d2b88f', '#f3e6cb'] as const;

// ------------------------------------------------------- les façons

const dyed = (b: Builder, shade = '#ffffff'): Builder => b.use(shade, TEAM);
/** La teinte du joueur, dans l'ombre d'un pli. */
const FOLD = '#d9ccc2';
const clay: Paint = (b) => void b.use(CERAMIC, GLAZE);
const gold: Paint = (b) => void b.use(GOLD, { ...GLAZE, glow: 1 });
const light: Paint = (b) => void b.use(AQUA, { ...GLAZE, glow: 3 });

/** Une pièce. On la soulève le temps de l'ombrer : le sol, à y = 0, noircirait ce qui pend sous l'articulation. */
export const piece = (seed: number, draw: Paint, ao = 0.3) => (): MeshData => {
  const made = (up: number, k: number): MeshData => {
    const b = new Builder(seed);
    b.move(0, up, 0, () => draw(b));
    return b.build(k);
  };
  const up = -made(0, 0).pos.reduce((low, y, k) => (k % 3 === 1 ? Math.min(low, y) : low), 0);
  const m = made(up, ao);
  for (let k = 1; k < m.pos.length; k += 3) m.pos[k] -= up;
  m.top -= up;
  return m;
};

export const polar = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
/** Le même point, écarté de `x` sur le côté. */
const aside = (a: number, r: number, y: number, x: number): Vec3 => [Math.sin(a) * r + Math.cos(a) * x, y, Math.cos(a) * r - Math.sin(a) * x];
/** Le rayon d'un tour à cette hauteur. */
const reach = (ring: Ring, y: number): number => {
  let k = 1;
  while (k < ring.length - 1 && y > ring[k][1]) k++;
  const [[r0, y0], [r1, y1]] = [ring[k - 1], ring[k]];
  return lerp(r0, r1, Math.max(0, Math.min(1, (y - y0) / (y1 - y0))));
};
/** Un point de l'étoffe, un rien devant elle. */
const onto = (ring: Ring, a: number, y: number, lift = 0.004): Vec3 => polar(a, reach(ring, y) + lift + (far() ? 0.006 : 0), y);
/** Un tour de potier qui, de loin, saute un point du profil sur deux. */
export const wheel = (b: Builder, ring: Ring, around: number): Builder => b.lathe(far() && ring.length > 3 ? ring.filter((_, k) => k % 2 === 0 || k === ring.length - 1) : ring, around);
/** Ce que `draw` dresse le long de y part vers l'avant. */
export const forth = (b: Builder, draw: () => void): Builder => b.pitch(Math.PI / 2, draw);
/** Une tête de clou, posée face à y. */
const rivet = (b: Builder, r: number): void => round(5, (a) => b.face([[Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a + TAU / 5) * r, 0, Math.cos(a + TAU / 5) * r], [0, r * 0.8, 0]]));
/** Une courbe douce de `n` pas, d'un bout à l'autre, tirée par deux points. */
export const curve = (n: number, p: Vec3, q: Vec3, r: Vec3, s: Vec3): Vec3[] => Array.from({ length: n + 1 }, (_, k) => {
  const t = k / n;
  const [i, j, l, m] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
  return [0, 1, 2].map((x) => p[x] * i + q[x] * j + r[x] * l + s[x] * m) as unknown as Vec3;
});
/** Une étoffe qui se voit des deux côtés : `u` va vers la droite de qui la regarde, `v` descend. */
export function cloth(b: Builder, cols: number, rows: number, at: (u: number, v: number) => Vec3, paint: (v: number, i: number) => void, lining?: Paint): void {
  if (far()) [cols, rows] = [Math.ceil(cols / 2), Math.ceil(rows / 2)];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const quad = [at(i / cols, (j + 1) / rows), at((i + 1) / cols, (j + 1) / rows), at((i + 1) / cols, j / rows), at(i / cols, j / rows)];
    paint((j + 0.5) / rows, i);
    b.face(quad, i % 2 ? 1 : 0.95);
    lining?.(b);
    b.face(quad.reverse(), 0.8);
  }
}
/** Une pièce cousue sur le buste, de bas en haut : hauteur, demi-ouverture. */
function panel(b: Builder, ring: Ring, mid: number, rows: ReadonlyArray<readonly [number, number]>, lift = 0.004, n = 4): void {
  const cols = far() ? Math.ceil(n / 2) : n;
  const at = ([y, half]: readonly [number, number], k: number): Vec3 => onto(ring, mid + ((k / cols) * 2 - 1) * half, y, lift);
  for (let j = 1; j < rows.length; j++) for (let k = 0; k < cols; k++) b.face([at(rows[j - 1], k), at(rows[j - 1], k + 1), at(rows[j], k + 1), at(rows[j], k)]);
}
/** Une ceinture, dont on ne voit pas le dessous. */
const girdle = (b: Builder, y: number, r: number, high: number): Builder =>
  b.lathe(far() ? [[r + 0.009, y], [r + 0.006, y + high]] : [[r + 0.006, y], [r + 0.005, y + high], [r - 0.006, y + high + 0.004]], 14);

// ------------------------------------------------------- le cavalier assis

/** Le buste : rond en bas, il s'emboîte dans la selle. */
const SEAT: Ring = [[0.092, -0.066], [0.128, -0.012], [0.116, 0.06], [0.122, 0.14], [0.11, 0.202], [0.066, 0.25]];
const torso = (b: Builder, ring = SEAT): Builder => b.lathe(far() ? ring.filter((_, k) => k % 2 === 0 || k === ring.length - 1) : ring, 14);
const neck = (b: Builder): Builder => b.use('#ffffff', SKIN).move(0, 0.222, 0, () => b.lathe([[0.056, 0], [0.05, 0.06]], 8));
/** Ce qui coiffe chaque épaule, dressé le long de y. */
const shoulders = (b: Builder, draw: (s: number) => void, x = 0.134): void => { for (const s of SIDES) b.move(s * x, 0.2, 0, () => b.roll(-s * 0.5, () => draw(s))); };
/** Les pans qui retombent sur les cuisses, un de chaque côté ; par rang : rayon, hauteur, demi-ouverture. */
function flaps(b: Builder, rows: ReadonlyArray<Vec3>, paint: (v: number, i: number) => void, lining?: Paint, cols = 5, mid = 1.42): void {
  for (const s of SIDES) cloth(b, cols, rows.length - 1, (u, v) => {
    const f = v * (rows.length - 1);
    const k = Math.min(rows.length - 2, Math.floor(f));
    const [r, y, half] = [0, 1, 2].map((i) => lerp(rows[k][i], rows[k + 1][i], f - k));
    return polar(s * mid + (u * 2 - 1) * half, r, y);
  }, paint, lining);
}
/** Le tissu ou le cuir d'une cuisse, de la hanche au genou. */
const limb = (b: Builder, rings: Ring, around = 9): Builder => wheel(b, rings, around);
/** Le genou plié : l'arrondi où la cuisse rejoint le mollet. */
const knee = (b: Builder, r = 0.053): Builder => b.lathe(far() ? [[r, 0], [0, r]] : [[r, 0], [r * 0.72, r * 0.7], [0, r]], 9);
/** Un pied chaussé, la semelle à −0,115. */
function shoe(b: Builder, upper: Paint, sole: Paint, tip = 0): void {
  upper(b);
  b.move(0, -0.106, 0.018, () => b.size(0.052, 0.052, 0.082 + tip, () => b.lathe(far() ? [[1, 0], [0.7, 0.85], [0, 1.1]] : [[0.96, 0], [1, 0.4], [0.72, 0.9], [0, 1.15]], 10)));
  sole(b);
  b.move(0, -0.115, 0.018, () => b.size(1, 1, 1.52 + tip * 12, () => b.lathe([[0.053, 0], [0.056, 0.011]], 10)));
}
/** L'étrier : une arche autour du pied, sa planchette dessous, et la courroie qui monte devant le mollet. */
function stirrup(b: Builder, metal: Paint, leather: Paint, r = 0.0085, wide = 0.068): void {
  const z = 0.03;
  metal(b);
  const n = far() ? 3 : 6;
  b.tube(Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = (k / n) * Math.PI; return [Math.cos(a) * wide, -0.108 + Math.sin(a) ** 0.8 * 0.074, z + Math.sin(a) * 0.026]; }), far() ? r * 1.4 : r, 4);
  b.move(0, -0.119, z, () => b.box(wide * 2 + 0.014, 0.012, 0.046, { bevel: 0, middle: true }));
  leather(b);
  b.move(0, -0.012, z + 0.03, () => b.pitch(0.06, () => b.box(0.024, 0.056, 0.009, { bevel: 0, middle: true })));
}

// ------------------------------------------------------- les armes longues : la hampe le long de y, le fanion vers −z

/** Un fanion qui flotte derrière la hampe, de `low` à `high`. `fork` fend le bout, `point` l'affine. */
function pennon(b: Builder, [low, high]: readonly [number, number], long: number, paint: (v: number, i: number) => void, { fork = 0, point = 0, cols = 4 } = {}): void {
  cloth(b, cols, 2, (u, v) => {
    const mid = (low + high) / 2;
    const half = ((high - low) / 2) * (1 - point * u);
    const out = long * (u - (v === 0.5 && u === 1 ? fork : 0));
    return [Math.sin(u * 5.2) * 0.022 * u ** 0.5, mid + (1 - v * 2) * half - 0.055 * u * u, -0.012 - out];
  }, paint);
}
/** Une rêne d'une longueur, en trois brins de deux matières. */
const rein = (seed: number, one: Paint, two: Paint) => piece(seed, (b) => {
  for (let k = 0; k < 3; k++) {
    (k % 2 ? two : one)(b);
    const [y0, y1] = [k / 3, (k + 1) / 3];
    b.tube([[0, y0, 0], [0, y1, 0]], 0.006, 4);
  }
}, 0);

// ------------------------------------------------------- 1, la pierre

/** Un gilet de peau teint, ouvert sur la poitrine, col et pans de fourrure, un collier de dents et un autre de perles. */
const vest = piece(9101, (b) => {
  dyed(b);
  torso(b);
  neck(b);
  panel(b, SEAT, 0, [[0.055, 0.03], [0.13, 0.3], [0.2, 0.62]], 0.003);
  // La fourrure qui borde l'ouverture.
  for (const s of SIDES) b.use(FURS[0], { vary: 0.05, snow: 0.2 }).tube([[0.045, 0.05], [0.125, 0.34], [0.205, 0.72]].map(([y, a]) => onto(SEAT, s * a, y, 0.006)), [0.012, 0.017, 0.02], 5);
  if (!far()) for (const y of [0.085, 0.115]) b.use(CORD, STILL).tube([onto(SEAT, -0.24, y - 0.006, 0.012), onto(SEAT, 0.24, y + 0.012, 0.012)], 0.0045, 3);
  // Les dents, puis les perles.
  if (!far()) b.use(CORD, STILL).tube(Array.from({ length: 6 }, (_, k): Vec3 => { const a = (k / 5) * 1.8 - 0.9; return onto(SEAT, a, 0.215 - 0.052 * Math.cos(a * 1.7), 0.012); }), 0.005, 3);
  else b.use(BONE, STILL).tube([-0.9, 0, 0.9].map((a) => onto(SEAT, a, 0.2 - 0.045 * Math.cos(a * 1.7), 0.008)), 0.016, 3);
  b.use(BONE, STILL);
  if (!far()) round(7, (a) => b.move(...onto(SEAT, a, 0.213 - 0.052 * Math.cos(a * 1.7), 0.014), () => b.turn(a, () => blade(b, [[-0.043, 0, 0], [0, 0.0105, 0.008]], [1]))), -0.78, 1.04);
  if (!far()) round(5, (a, k) => b.use(k % 2 ? '#3f9aa0' : '#d8623a', STILL).move(...onto(SEAT, a, 0.222 - 0.026 * Math.cos(a * 1.7), 0.013), () => b.ball(0.0125, 0.0125, 0.0105, { detail: 0 })), -0.5, 0.75);
  b.use(LEATHER, STILL);
  girdle(b, 0.028, 0.12, 0.03);
  b.use(BONE, STILL).move(0, 0.043, 0.13, () => b.roll(0.4, () => b.ball(0.034, 0.012, 0.01, { detail: 0 })));
  flaps(b, [[0.121, 0.04, 0.95], [0.165, 0.032, 0.85], [0.205, -0.012, 0.72]], () => dyed(b, FOLD), (c) => void c.use('#c9a77c', STILL));
  if (!far()) for (const s of SIDES) round(6, (a, k) => b.use(FURS[k % 3], { vary: 0.06, snow: 0.2 }).blade(polar(a, 0.2, -0.006), [Math.sin(a) * 0.7, -1, Math.cos(a) * 0.7], 0.055, 0.075, [Math.sin(a), 0.6, Math.cos(a)]), s * 1.42 - 0.66, s * 1.42 + 0.92);
  shoulders(b, () => dyed(b).lathe([[0.058, -0.03], [0.05, 0.022], [0, 0.044]], 9));
  b.use(FURS[1], { vary: 0.05, snow: 0.2 }).lathe([[0.112, 0.204], [0.118, 0.226], [0.074, 0.258]], 12);
  pelt(b, 12, 0.232, 0.112, 0.07, FURS);
});
/** Un bandeau tressé, et de longues plumes couchées du front à la nuque, en éventail. */
const plumes = piece(9102, (b) => {
  b.move(0, 0.272, -0.014, () => b.pitch(-0.16, () => {
    b.use('#5a3926', { vary: 0.03, snow: 0.2 }).lathe([[0.246, 0.0], [0.24, 0.08], [0.19, 0.155], [0.1, 0.198], [0, 0.206]], 14);
    dyed(b).lathe(far() ? [[0.262, -0.024], [0.258, 0.036]] : [[0.246, -0.028], [0.263, -0.02], [0.26, 0.032], [0.246, 0.04]], 18);
    b.use(CREAM, STILL);
    if (!far()) round(14, (a) => b.face([polar(a, 0.266, 0.006), polar(a + 0.11, 0.2655, -0.012), polar(a + 0.22, 0.265, 0.006), polar(a + 0.11, 0.2635, 0.024)]));
    // Un pan de fourrure couvre la nuque : les cheveux de cette époque ne descendent pas jusque-là.
    cloth(b, 8, 2, (u, v) => polar(Math.PI + (0.5 - u) * (2.9 - 0.5 * v), 0.256 - 0.045 * v * v, -0.018 - (0.165 + 0.028 * Math.cos(u * TAU * 4)) * v), (v, i) => void (v > 0.5 && i % 2 ? b.use('#8a5a36', STILL) : b.use('#7a4b2c', STILL)));
    // Une rondelle d'os sur le front, d'où tout part.
    b.move(0, 0.024, 0.258, () => b.pitch(-0.25, () => forth(b, () => { b.use(BONE, STILL).lathe([[0.042, 0], [0.036, 0.013], [0, 0.017]], 9); b.use('#3f9aa0', STILL).move(0, 0.012, 0, () => b.lathe([[0.017, 0], [0, 0.013]], 6)); })));
    const count = far() ? 5 : 9;
    for (let k = 0; k < count; k++) {
      const u = (k / (count - 1)) * 2 - 1;
      const wing = u * u;
      const path = curve(far() ? 3 : 5, [u * 0.16, 0.135 - 0.05 * wing, 0.17 - 0.05 * wing], [u * 0.28, 0.3 - 0.13 * wing, 0.02], [u * 0.36, 0.31 - 0.17 * wing, -0.24], [u * 0.47, 0.19 - 0.17 * wing, -0.52 + 0.14 * wing]);
      feather(b, path, far() ? 0.062 : 0.041, [u * 0.75, 1, 0.1], k % 2 ? '#fff6e2' : null);
    }
  }));
  // Deux petites qui pendent à la tempe.
  if (!far()) for (const s of SIDES) feather(b, curve(3, [s * 0.255, 0.27, -0.01], [s * 0.285, 0.2, -0.02], [s * 0.285, 0.12, -0.03], [s * 0.27, 0.04, -0.045]), 0.026, [s, 0, 0.3], s > 0 ? '#fff6e2' : null);
}, 0.2);
/** Une plume : un ruban courbe qui se voit des deux côtés, teint ou clair, le bout sombre. */
function feather(b: Builder, path: readonly Vec3[], wide: number, facing: Vec3, pale: string | null): void {
  const n = path.length - 1;
  const edge = path.map((p, k) => {
    const side = unit(cross(facing, sub(path[Math.min(n, k + 1)], path[Math.max(0, k - 1)])));
    const w = k === n ? 0 : wide * Math.sin(Math.PI * (0.16 + (k / n) * 0.72)) ** 0.6;
    return SIDES.map((s): Vec3 => [p[0] + side[0] * w * s, p[1] + side[1] * w * s, p[2] + side[2] * w * s]);
  });
  for (let k = 0; k < n; k++) {
    if (k === n - 1) b.use('#4a2f26', STILL);
    else if (pale) b.use(pale, STILL);
    else dyed(b, k % 2 ? '#ffffff' : '#ece2d8');
    const quad = [edge[k][0], edge[k][1], ...(k < n - 1 ? [edge[k + 1][1], edge[k + 1][0]] : [path[n]])];
    b.face(quad).face([...quad].reverse(), 0.88);
  }
}
/** La cuisse nue sous une jambière de peau, tenue par un lien. */
const chaps = piece(9103, (b) => {
  b.use('#ffffff', SKIN);
  limb(b, [[0.055, -0.07], [0.062, 0.03]]);
  b.use('#c39a69', { vary: 0.03, snow: 0.2 });
  limb(b, [[0.051, -0.125], [0.058, -0.085], [0.061, -0.05], [0.05, -0.045]]);
  dyed(b).lathe(far() ? [[0.063, -0.075], [0.063, -0.055]] : [[0.058, -0.078], [0.065, -0.073], [0.065, -0.059], [0.058, -0.055]], 9);
}, 0.15);
/** La botte de fourrure liée, dans une boucle de peau. */
const furBoot = piece(9104, (b) => {
  b.use('#c39a69', { vary: 0.03, snow: 0.2 });
  knee(b);
  b.lathe([[0.05, -0.05], [0.053, 0]], 9);
  b.use('#d8c09a', { vary: 0.03, snow: 0.2 }).lathe([[0.05, -0.1], [0.058, -0.042]], 9);
  pelt(b, 9, -0.03, 0.05, 0.045, FURS);
  if (!far()) b.use(LEATHER, STILL).lathe([[0.056, -0.076], [0.06, -0.071], [0.057, -0.064]], 9);
  shoe(b, (c) => void c.use('#a3805a', { vary: 0.03, snow: 0.2 }), (c) => void c.use(DARK, STILL));
  stirrup(b, (c) => void c.use(LEATHER, STILL), (c) => void c.use(CORD, STILL), 0.0095);
}, 0.15);
/** L'épieu : une longue pointe d'os barbelée, ses plumes, une peau teinte qui flotte. */
const boneSpear = piece(9105, (b) => {
  handle(b, -0.3, 0.44, 0.0165);
  b.use(BONE, STILL);
  blade(b, [[0.4, 0.014, 0.014], [0.445, 0.036, 0.018], [0.53, 0.027, 0.015], [0.625, 0, 0]]);
  for (const s of SIDES) for (const y of [0.425, 0.47]) { const barb: Vec3[] = [[s * 0.026, y + 0.045, 0], [s * 0.026, y + 0.008, 0], [s * 0.06, y - 0.014, 0]]; b.face(barb).face([...barb].reverse()); }
  lash(b, 0.375, 0.023, 4);
  lash(b, -0.262, 0.021, 2);
  dyed(b).lathe([[0.0215, -0.07], [0.0225, 0.075]], 7);
  b.use(BONE, STILL).move(0, -0.3, 0, () => b.ball(0.026, 0.02, 0.026, { detail: far() ? 0 : 1 }));
  pennon(b, [0.23, 0.355], 0.22, (v, i) => dyed(b, v > 0.5 || i % 2 ? '#ffffff' : FOLD), { point: 0.35, fork: 0.32, cols: 4 });
  const hang = far() ? [0] : [-0.5, 0.5];
  hang.forEach((x, k) => feather(b, curve(far() ? 2 : 3, [x * 0.03, 0.375, 0.02], [x * 0.09, 0.35, 0.06], [x * 0.12, 0.29, 0.075], [x * 0.13, 0.2, 0.07]), 0.022, [0.2, 0.2, 1], k ? '#fff6e2' : null));
}, 0);
/** Un court manteau de peau aux bords de fourrure, deux pattes nouées devant l'épaule. */
const hideCape = piece(9107, (b) => {
  const at = (u: number, v: number): Vec3 => {
    const x = (0.5 - u) * 2;
    return [x * (0.12 + 0.055 * v), 0.012 * (1 - x * x) - v * (0.17 - 0.035 * x * x), (1 - x * x) * -0.036 - 0.05 * v ** 0.8 + (Math.round(u * 6) % 2 ? -0.009 : 0.007) * v];
  };
  cloth(b, 6, 3, at, (v) => (v < 0.34 || v > 0.67 ? b.use('#b07a48', { vary: 0.03, snow: 0.2 }) : dyed(b)), (c) => void c.use('#e3cfa9', STILL));
  const n = far() ? 5 : 9;
  for (let k = 0; k < n; k++) {
    const p = at((k + 0.5) / n, 0.93);
    b.use(FURS[k % 3], { vary: 0.06, snow: 0.2 }).blade(p, [p[0] * 2.2, -1, -0.35], 0.045, 0.06, [0, 0.4, -1]);
  }
  b.use(FURS[1], { vary: 0.05, snow: 0.2 }).tube([[0.128, 0.004, 0.02], [0.06, 0.02, -0.028], [-0.06, 0.02, -0.028], [-0.128, 0.004, 0.02]], [0.017, 0.024, 0.024, 0.017], 6);
}, 0.2);

// ------------------------------------------------------- 2, le bronze

/** La tunique à lisière, une large ceinture de bronze, la fibule de la chlamyde. */
const tunica = piece(9201, (b) => {
  dyed(b);
  torso(b);
  neck(b);
  // La lisière du devant et celle du col.
  b.use(CREAM, STILL);
  panel(b, SEAT, 0, [[0.075, 0.16], [0.14, 0.17], [0.196, 0.2]], 0.004, 2);
  b.use(DEEP, STILL);
  if (!far()) for (const y of [0.09, 0.122, 0.154]) b.face([onto(SEAT, 0, y, 0.007), onto(SEAT, 0.12, y + 0.013, 0.007), onto(SEAT, 0, y + 0.026, 0.007), onto(SEAT, -0.12, y + 0.013, 0.007)]);
  b.use(CREAM, STILL).lathe(far() ? [[0.12, 0.196], [0.088, 0.238]] : [[0.112, 0.196], [0.118, 0.202], [0.09, 0.236]], 14);
  if (!far()) { dyed(b, FOLD); for (const [mid, half] of [[0.72, 0.05], [-0.72, 0.05], [2.4, 0.06], [-2.4, 0.06]]) panel(b, SEAT, mid, [[0.074, half * 0.4], [0.13, half], [0.19, half * 0.5]], 0.003, 1); }
  // La ceinture, clouée, et sa plaque ronde.
  b.use(BRONZE, STILL);
  girdle(b, 0.02, 0.119, 0.044);
  b.use('#ffe2a0', STILL);
  if (!far()) round(10, (a) => b.turn(a, () => b.move(0, 0.042, 0.125, () => forth(b, () => rivet(b, 0.011)))), 0.38, TAU + 0.24);
  b.use(SHINE, STILL).move(0, 0.043, 0.122, () => forth(b, () => b.lathe(far() ? [[0.036, 0], [0, 0.016]] : [[0.037, 0], [0.034, 0.011], [0.018, 0.009], [0, 0.018]], 11)));
  // Les pans : la teinte, puis la lisière claire et son fil rouge brun.
  flaps(b, [[0.122, 0.034, 1.02], [0.17, 0.03, 0.92], [0.206, -0.008, 0.84], [0.216, -0.036, 0.82]], (v, i) => (v > 0.66 ? b.use(i % 2 ? CREAM : '#f3d9a4', STILL) : dyed(b, i % 2 ? '#ffffff' : FOLD)), (c) => dyed(c, FOLD), 6);
  shoulders(b, () => {
    dyed(b).lathe([[0.062, -0.034], [0.052, 0.022], [0, 0.044]], 10);
    b.use(CREAM, STILL).lathe(far() ? [[0.066, -0.04], [0.063, -0.024]] : [[0.063, -0.042], [0.067, -0.036], [0.063, -0.022]], 10);
  });
});
/** Le casque bas : un frontal en pointe, des joues, un couvre-nuque, et la crinière qui jaillit du sommet et file au vent. */
const maned = piece(9202, (b) => {
  b.move(0, 0.272, -0.014, () => b.pitch(-0.18, () => {
    b.use(BRONZE, { vary: 0.02, snow: 0.2 }).size(0.975, 1, 0.975, () => b.lathe(far() ? [DOME[1], DOME[3], DOME[6]] : [DOME[1], DOME[2], DOME[3], DOME[4], DOME[6]], 16));
    // Le bandeau teint entre deux fils polis.
    dyed(b).lathe([[0.257, -0.008], [0.25, 0.05]], 16);
    b.use(SHINE, STILL).lathe(far() ? [[0.266, -0.018], [0.262, 0.006]] : [[0.252, -0.022], [0.268, -0.014], [0.266, 0.002], [0.254, 0.006]], 16);
    if (!far()) b.lathe([[0.254, 0.046], [0.257, 0.054], [0.246, 0.062]], 16);
    // Le frontal : un diadème dressé contre le timbre, une grande feuille entre deux petites.
    for (const s of SIDES) {
      const leaf = [[[0, 0], [0.26, 0], [0.24, 0.085], [0, 0.175]], [[0.26, 0], [0.62, 0], [0.5, 0.098], [0.25, 0.05]]] as const;
      for (const l of leaf) {
        const shape = l.map(([a, y]) => polar(s * a, 0.273 - 0.12 * y, 0.004 + y));
        b.use(s > 0 ? SHINE : '#eab95c', STILL).face(s > 0 ? shape : [...shape].reverse()).use(DEEP, STILL).face(s > 0 ? [...shape].reverse() : shape, 0.85);
      }
    }
    b.use('#d5503f', STILL).move(0, 0.07, 0.268, () => b.ball(0.02, 0.02, 0.014, { detail: 0 }));
    // Le couvre-nuque s'évase.
    cloth(b, 6, 1, (u, v) => { const a = Math.PI + (0.5 - u) * -2.5; return polar(a, 0.26 + 0.05 * v, -0.008 - 0.055 * v); }, () => b.use('#dd9a48', STILL), (c) => void c.use(DEEP, STILL));
    // Une arête sur le sommet, puis le porte-crinière.
    b.use(DEEP, STILL).tube([[0, 0.1, 0.236], [0, 0.17, 0.17], [0, 0.205, 0.07], [0, 0.212, -0.02]], [0.008, 0.013, 0.017, 0.02], 4);
    b.use(SHINE, STILL).move(0, 0.19, -0.02, () => b.lathe(far() ? [[0.05, 0], [0.03, 0.075]] : [[0.054, 0], [0.026, 0.022], [0.026, 0.05], [0.042, 0.072]], 9));
    const lock = (x: number, long: number, r: number, shade: string): void => void dyed(b, shade).tube(curve(far() ? 4 : 6, [x * 0.25, 0.245, -0.012], [x * 0.7, 0.42, -0.05], [x * 1.3, 0.4, -0.3], [x * 2, 0.1 - long, -0.44 - long * 0.6]), (far() ? [0.5, 1.15, 1.2, 0.9, 0.1] : [0.6, 1, 1.25, 1.3, 1.1, 0.75, 0.08]).map((k) => k * r), 6);
    if (far()) lock(0, 0.12, 0.074, '#ffffff');
    else { lock(-0.05, 0.02, 0.044, FOLD); lock(0.05, 0.06, 0.044, '#ece2d8'); lock(0, 0.15, 0.052, '#ffffff'); }
  }));
  // Les joues, qui se rejoignent sous le menton par un lien.
  for (const s of SIDES) {
    const cheek = ([[1.72, 0.27], [1.16, 0.27], [1.0, 0.14], [1.2, 0.06], [1.6, 0.13]] as const).map(([a, y]) => polar(s * a, 0.262 * Math.sqrt(1 - ((y - 0.205) / 0.29) ** 2), y));
    b.use(BRONZE, STILL).face(s > 0 ? cheek : [...cheek].reverse()).use(DEEP, STILL).face(s > 0 ? [...cheek].reverse() : cheek, 0.8);
    if (!far()) b.use(SHINE, STILL).tube([cheek[1], cheek[2], cheek[3]], 0.0085, 4);
  }
}, 0.22);
/** La cuisse sous le pan de la tunique, un anneau de bronze au-dessus du genou. */
const bareThigh = piece(9203, (b) => {
  b.use('#ffffff', SKIN);
  limb(b, [[0.05, -0.125], [0.057, -0.05], [0.062, 0.03]]);
  dyed(b);
  limb(b, [[0.067, -0.05], [0.066, -0.01], [0.06, 0.03]]);
  b.use(CREAM, STILL).lathe(far() ? [[0.07, -0.056], [0.069, -0.04]] : [[0.064, -0.057], [0.071, -0.053], [0.069, -0.038]], 9);
  if (!far()) b.use(SHINE, STILL).lathe([[0.052, -0.102], [0.058, -0.095], [0.053, -0.087]], 9);
}, 0.15);
/** La haute sandale lacée et sa jambière de bronze, dans un étrier de cuir. */
const sandal = piece(9204, (b) => {
  b.use('#ffffff', SKIN);
  knee(b, 0.052);
  b.use(BRONZE, STILL).lathe(far() ? [[0.05, -0.09], [0.06, 0.012]] : [[0.049, -0.092], [0.056, -0.05], [0.061, -0.008], [0.054, 0.012]], 9);
  b.use(SHINE, STILL).move(0, -0.006, 0.046, () => forth(b, () => b.lathe(far() ? [[0.028, 0], [0, 0.02]] : [[0.029, 0], [0.02, 0.015], [0, 0.02]], 8)));
  shoe(b, (c) => void c.use(LEATHER, STILL), (c) => void c.use(DARK, STILL));
  if (!far()) for (const z of [0.046, 0.068]) b.use(LINEN, STILL).tube([[-0.05, -0.096, z], [0, -0.05 - (z - 0.046) * 0.7, z + 0.004], [0.05, -0.096, z]], 0.006, 3);
  stirrup(b, (c) => void c.use(DEEP, STILL), (c) => void c.use(LEATHER, STILL), 0.0095);
}, 0.15);
/** La longue pique : feuille de bronze, ailettes, un talon pointu, une flamme étroite. */
const pike = piece(9205, (b) => {
  b.use('#d9b27c', STILL).lathe([[0.0165, -0.21], [0.0145, 0.41]], 7);
  b.use(BRONZE, STILL).lathe(far() ? [[0, -0.31], [0.027, -0.2]] : [[0, -0.31], [0.018, -0.25], [0.028, -0.215], [0.019, -0.19]], 7);
  b.lathe(far() ? [[0.024, 0.36], [0.014, 0.45]] : [[0.024, 0.355], [0.026, 0.366], [0.018, 0.38], [0.013, 0.46]], 7);
  b.use(SHINE, STILL);
  blade(b, [[0.42, 0.012, 0.012], [0.465, 0.044, 0.013], [0.51, 0.04, 0.011], [0.625, 0, 0]]);
  for (const s of SIDES) b.use(BRONZE, STILL).move(s * 0.034, 0.382, 0, () => b.roll(s * 0.35, () => b.box(0.05, 0.014, 0.011, { bevel: 0, middle: true })));
  dyed(b).lathe([[0.022, -0.075], [0.022, 0.085]], 7);
  if (!far()) for (const y of [-0.082, 0.082]) b.use(SHINE, STILL).lathe([[0.02, y], [0.026, y + 0.006], [0.02, y + 0.012]], 7);
  pennon(b, [0.255, 0.345], 0.3, (v, i) => (i === 0 ? b.use(CREAM, STILL) : dyed(b, v > 0.5 ? '#ffffff' : FOLD)), { point: 0.5, fork: 0.42, cols: 5 });
}, 0);
/** La chlamyde : agrafée à l'épaule droite, elle passe de biais et se gonfle au vent. */
const chlamys = piece(9207, (b) => {
  const at = (u: number, v: number): Vec3 => {
    const x = (0.5 - u) * 2;
    // Un coin pend plus bas que l'autre.
    const low = 0.165 + 0.035 * x;
    return [x * (0.118 + 0.085 * v) + 0.02 * v, 0.014 * (1 - x * x) - v * low, (1 - x * x) * -0.036 - 0.13 * v ** 1.25 + (Math.round(u * 7) % 2 ? -0.012 : 0.01) * v];
  };
  cloth(b, 7, 4, at, (v, i) => (v > 0.76 ? b.use(CREAM, STILL) : dyed(b, i % 2 ? '#ffffff' : FOLD)), (c) => dyed(c, '#c6b8ae'));
  dyed(b).tube([[0.13, 0.0, 0.03], [0.07, 0.024, -0.024], [-0.05, 0.026, -0.028], [-0.12, 0.016, 0.03], [-0.1, 0.0, 0.1]], [0.018, 0.026, 0.028, 0.026, 0.015], 6);
  b.use(SHINE, STILL).move(-0.112, 0.022, 0.066, () => b.pitch(0.7, () => b.lathe(far() ? [[0.03, 0], [0, 0.018]] : [[0.03, 0], [0.026, 0.01], [0.012, 0.009], [0, 0.018]], 9)));
}, 0.2);

// ------------------------------------------------------- 3, le Moyen Âge

/** Des anneaux de fer, rang sur rang, à peine décalés. */
function mail(b: Builder, ring: Ring, n: number, from = 0, to = TAU): void {
  const cols = far() ? Math.ceil(n * 0.6) : n;
  for (let j = 1; j < ring.length; j++) for (let k = 0; k < cols; k++) {
    const [a0, a1] = [from + (k / cols) * (to - from), from + ((k + 1) / cols) * (to - from)];
    b.use((k + j) % 2 ? LINKS : '#8b97a4', METAL).face([polar(a0, ring[j - 1][0], ring[j - 1][1]), polar(a1, ring[j - 1][0], ring[j - 1][1]), polar(a1, ring[j][0], ring[j][1]), polar(a0, ring[j][0], ring[j][1])]);
  }
}
/** Un tabard léger, lacé sur les flancs, passé sur la cotte de mailles. */
const tabard = piece(9301, (b) => {
  b.use(LINKS, METAL);
  mail(b, far() ? [SEAT[0], SEAT[2], SEAT[4], SEAT[5]] : SEAT, 14);
  neck(b);
  // Devant et dos, bordés de clair.
  const rows = [[-0.03, 0.86], [0.06, 0.82], [0.14, 0.84], [0.205, 0.98], [0.236, 1.1]] as const;
  for (const mid of [0, Math.PI]) {
    b.use(CREAM, STILL);
    panel(b, SEAT, mid, far() ? [rows[0], rows[2], rows[4]] : rows, 0.008, 6);
    dyed(b);
    panel(b, SEAT, mid, (far() ? [rows[0], rows[2], rows[4]] : rows).map(([y, a]) => [y, a - 0.13] as const), 0.0115, 6);
  }
  // Une bande claire au milieu, deux galons : ni signe ni blason.
  b.use(CREAM, STILL);
  panel(b, SEAT, 0, [[0.07, 0.13], [0.14, 0.12], [0.2, 0.13]], 0.0145, 1);
  if (!far()) for (const s of SIDES) for (const y of [0.105]) b.use(LEATHER, STILL).tube([onto(SEAT, s * 0.8, y, 0.016), onto(SEAT, s * 1.57, y + 0.006, 0.009), onto(SEAT, s * 2.32, y, 0.016)], 0.006, 3);
  b.use(HIDE, STILL);
  girdle(b, 0.026, 0.126, 0.03);
  b.use(BRASS, METAL).move(0, 0.041, 0.135, () => b.box(0.046, 0.042, 0.012, { bevel: 0, middle: true }));
  // Les mailles tombent en pans, une bande teinte par-dessus.
  flaps(b, [[0.123, 0.036, 1.05], [0.172, 0.028, 0.94], [0.206, -0.018, 0.86]], (v, i) => b.use((i + (v > 0.5 ? 1 : 0)) % 2 ? LINKS : '#8b97a4', METAL), (c) => void c.use('#5d6771', METAL), 6);
  flaps(b, [[0.129, 0.043, 0.5], [0.178, 0.036, 0.46], [0.218, -0.018, 0.42], [0.224, -0.036, 0.42]], (v) => (v > 0.67 ? b.use(CREAM, STILL) : dyed(b)), (c) => dyed(c, FOLD), 2);
  shoulders(b, (s) => {
    b.use(STEEL, METAL).lathe(far() ? [[0.068, -0.034], [0, 0.046]] : [[0.068, -0.034], [0.066, -0.004], [0.04, 0.034], [0, 0.046]], 10);
    b.use(BRASS, METAL).lathe([[0.073, -0.04], [0.07, -0.024]], 10);
    if (!far()) b.move(s * 0.02, 0.036, 0, () => rivet(b, 0.013));
  });
  // Le collet de mailles.
  mail(b, [[0.122, 0.202], [0.096, 0.235], [0.074, 0.262]], 12);
});
/** Une plume d'autruche : une palme large, bombée, qui se courbe et retombe. */
function ostrich(b: Builder, path: readonly Vec3[], wide: number, lean: number, paint: Paint): void {
  const n = path.length - 1;
  const edge = (k: number, s: number): Vec3 => {
    const way = unit(sub(path[Math.min(n, k + 1)], path[Math.max(0, k - 1)]));
    const side = unit(cross([lean, 0.4, 1], way));
    const up = cross(way, side);
    const w = wide * (0.34 + 0.72 * Math.sin(Math.PI * Math.min(1, 0.08 + (k / n) * 0.74))) * (k % 2 ? 1.1 : 0.84);
    return [0, 1, 2].map((i) => path[k][i] + side[i] * w * s - up[i] * w * 0.42 + way[i] * wide * (k === n ? 0.25 : 0.55)) as unknown as Vec3;
  };
  for (let k = 0; k < n; k++) for (const s of SIDES) {
    const quad = [path[k], edge(k, s), edge(k + 1, s), path[k + 1]];
    const out = s < 0 ? quad : [...quad].reverse();
    paint(b);
    b.face([...out].reverse(), k % 2 ? 1 : 0.92).face(out, 0.8);
  }
  const way = unit(sub(path[n], path[n - 1]));
  const end = path[n].map((x, i) => x + way[i] * wide * 0.75) as unknown as Vec3;
  for (const s of SIDES) { const tip = [path[n], edge(n, s), end]; b.face(tip).face([...tip].reverse(), 0.8); }
}
/** Le chapel de fer à large bord, un tortil teint, et un grand panache qui part d'un côté. */
const chapel = piece(9302, (b) => {
  b.move(0, 0.292, -0.016, () => b.pitch(-0.24, () => {
    b.use(STEEL, { vary: 0.02, snow: 0.2 }).lathe(far() ? [[0.325, -0.04], [0.236, 0.016]] : [[0.316, -0.05], [0.327, -0.038], [0.238, 0.014]], 20);
    b.use(LINKS, METAL).lathe([[0.225, 0.004], [0.312, -0.048]], far() ? 12 : 20);
    b.use(BRIGHT, { vary: 0.02, snow: 0.2 }).lathe(far() ? [[0.242, 0.04], [0.19, 0.142], [0, 0.202]] : [[0.244, 0.03], [0.232, 0.092], [0.186, 0.15], [0, 0.204]], 14);
    dyed(b).lathe(far() ? [[0.262, 0.01], [0.25, 0.066]] : [[0.25, 0.006], [0.268, 0.024], [0.264, 0.05], [0.24, 0.068]], 16);
    if (!far()) round(7, (a) => b.use(CREAM, STILL).tube([polar(a, 0.254, 0.006), polar(a + 0.17, 0.27, 0.034), polar(a + 0.34, 0.246, 0.066)], [0.007, 0.011, 0.007], 3));
    // L'attache, au côté gauche, et les trois plumes.
    b.move(0.225, 0.09, 0.07, () => b.roll(-0.9, () => b.use(BRASS, METAL).lathe(far() ? [[0.036, 0], [0, 0.03]] : [[0.038, 0], [0.032, 0.014], [0.018, 0.018], [0.014, 0.036]], 8)));
    const m = far() ? 4 : 8;
    ostrich(b, curve(m, [0.235, 0.1, 0.06], [0.2, 0.44, 0.13], [0.06, 0.52, -0.22], [-0.02, 0.22, -0.46]), 0.1, 0.5, (c) => dyed(c));
    if (!far()) ostrich(b, curve(m, [0.24, 0.1, 0.04], [0.34, 0.36, 0.08], [0.28, 0.38, -0.24], [0.2, 0.1, -0.42]), 0.074, 0.9, (c) => void c.use('#fbf0da', GLAZE));
    ostrich(b, curve(m, [0.232, 0.1, 0.075], [0.12, 0.34, 0.2], [-0.08, 0.36, 0.0], [-0.13, 0.22, -0.2]), 0.066, 0.1, (c) => (far() ? void c.use('#fbf0da', GLAZE) : dyed(c, '#ece2d8')));
  }));
  for (const s of SIDES) b.use(LEATHER, STILL).tube([[s * 0.236, 0.26, 0.0], [s * 0.216, 0.12, 0.07], [s * 0.12, 0.03, 0.1], [0, 0.0, 0.105]], 0.0095, 4);
}, 0.07);
/** La chausse de mailles, un cuissot d'acier à liseré. */
const cuisse = piece(9303, (b) => {
  mail(b, [[0.05, -0.125], [0.056, -0.055], [0.062, 0.03]], 8);
  b.use(STEEL, METAL).lathe(far() ? [[0.058, -0.108], [0.066, -0.02]] : [[0.057, -0.11], [0.063, -0.06], [0.067, -0.018], [0.06, -0.012]], 9);
  dyed(b).lathe(far() ? [[0.068, -0.054], [0.069, -0.03]] : [[0.064, -0.058], [0.0695, -0.052], [0.0695, -0.034], [0.066, -0.028]], 9);
}, 0.15);
/** La genouillère, la grève et le soleret pointu, un éperon, dans l'étrier de fer. */
const greave = piece(9304, (b) => {
  b.use(BRIGHT, METAL);
  knee(b, 0.058);
  b.use(STEEL, METAL).lathe(far() ? [[0.05, -0.09], [0.058, 0]] : [[0.049, -0.092], [0.057, -0.045], [0.052, -0.012], [0.06, 0.002]], 9);
  b.use(BRASS, METAL).move(0, 0.008, 0.05, () => b.pitch(1.25, () => b.lathe([[0.024, 0], [0, 0.016]], 7)));
  shoe(b, (c) => void c.use('#97a3af', METAL), (c) => void c.use(HIDE, STILL), 0.016);
  if (!far()) {
    b.use('#5d6771', METAL).tube([[-0.05, -0.098, 0.05], [0, -0.05, 0.056], [0.05, -0.098, 0.05]], 0.0055, 3);
    b.use(BRASS, METAL).tube([[0, -0.088, -0.05], [0, -0.084, -0.088]], [0.009, 0.006], 4);
    b.move(0, -0.084, -0.094, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.005], [0.02, 0], [0, 0.005]], 6, { smooth: false })));
  }
  stirrup(b, (c) => void c.use('#474d56', METAL), (c) => void c.use(HIDE, STILL), 0.009);
}, 0.15);
/** La lance de joute : hampe peinte en spirale, rondelle devant la main, le fanion pointu. */
const joust = piece(9305, (b) => {
  // La poignée, creusée, entre l'arrêt et la rondelle.
  b.use(HIDE, STILL).lathe([[0.017, -0.07], [0.017, 0.07]], 7);
  dyed(b).lathe(far() ? [[0.02, -0.29], [0.034, -0.07]] : [[0.012, -0.3], [0.026, -0.29], [0.036, -0.1], [0.018, -0.066]], 8);
  if (!far()) b.use(BRASS, METAL).lathe([[0.026, -0.296], [0.032, -0.285], [0.027, -0.272]], 8);
  b.use(STEEL, METAL).lathe(far() ? [[0.094, 0.078], [0.03, 0.14]] : [[0.088, 0.072], [0.096, 0.076], [0.07, 0.1], [0.036, 0.142]], 13);
  b.use(LINKS, METAL).lathe([[0.02, 0.092], [0.09, 0.075]], far() ? 8 : 13);
  // La spirale, bande après bande.
  const [n, turns] = far() ? [5, 4] : [8, 8];
  for (let j = 0; j < n; j++) {
    const [y0, y1] = [0.12 + (j / n) * 0.4, 0.12 + ((j + 1) / n) * 0.4];
    const [r0, r1] = [lerp(0.033, 0.016, j / n), lerp(0.033, 0.016, (j + 1) / n)];
    for (let k = 0; k < turns; k++) {
      const at = (i: number, r: number, y: number, up: number): Vec3 => polar(((i + up * 0.9) / turns) * TAU, r, y);
      if (k % 4 < 2) dyed(b); else b.use(CREAM, STILL);
      b.face([at(k, r0, y0, j), at(k + 1, r0, y0, j), at(k + 1, r1, y1, j + 1), at(k, r1, y1, j + 1)]);
    }
  }
  b.use(BRIGHT, METAL).lathe(far() ? [[0.024, 0.515], [0.026, 0.545], [0, 0.625]] : [[0.017, 0.51], [0.026, 0.516], [0.018, 0.532], [0.027, 0.55], [0, 0.63]], 6);
  pennon(b, [0.33, 0.49], 0.3, (v, i) => (i === 0 || i === 3 ? b.use(CREAM, STILL) : dyed(b, v > 0.5 ? '#ffffff' : FOLD)), { point: 0.94, cols: 5 });
}, 0);
/** Le petit écu rond, porté dans le dos : un cœur teint, un cercle d'acier, l'umbo de laiton. */
const buckler = piece(9307, (b) => {
  b.move(0, -0.014, -0.05, () => b.pitch(-Math.PI / 2 + 0.3, () => b.size(0.9, 1, 0.9, () => {
    b.use('#8a5a36', STILL).lathe([[0, -0.012], [0.114, -0.006]], far() ? 10 : 14);
    // Des quartiers qui tournent.
    const n = far() ? 6 : 12;
    round(n, (a, k) => {
      const [w, turn] = [TAU / n, 0.42];
      if (k % 3 === 2) b.use(CREAM, STILL); else dyed(b);
      b.face([polar(a, 0.112, 0.004), polar(a + w, 0.112, 0.004), polar(a + w + turn, 0.064, 0.021), polar(a + turn, 0.064, 0.021)]);
      b.face([polar(a + turn, 0.064, 0.021), polar(a + w + turn, 0.064, 0.021), polar(a + w + turn * 1.6, 0.03, 0.028), polar(a + turn * 1.6, 0.03, 0.028)]);
    });
    b.use(STEEL, METAL).lathe(far() ? [[0.122, -0.008], [0.108, 0.012]] : [[0.118, -0.01], [0.124, 0.002], [0.107, 0.012]], 16);
    b.use(BRASS, METAL).lathe(far() ? [[0.036, 0.024], [0, 0.056]] : [[0.038, 0.022], [0.028, 0.046], [0, 0.056]], 9);
  })));
  for (const s of SIDES) b.use(HIDE, STILL).tube([[s * 0.09, 0.012, 0.03], [s * 0.066, 0.03, -0.014], [s * 0.05, 0.0, -0.034]], 0.011, 4);
}, 0.2);

// ------------------------------------------------------- 4, l'industrie

/** La veste cintrée à brandebourgs : cinq rangs de tresse claire, trois files de boutons, le col et les pans gansés. */
const dolman = piece(9401, (b) => {
  dyed(b);
  torso(b);
  neck(b);
  const rows = far() ? [0.09, 0.135, 0.18] : [0.078, 0.107, 0.136, 0.165, 0.193];
  rows.forEach((y, k) => {
    const wide = 0.42 + k * (far() ? 0.14 : 0.07);
    b.use(LINEN, STILL).tube([-1, -0.5, 0, 0.5, 1].filter((u) => !far() || u % 1 === 0).map((u) => onto(SEAT, u * wide, y + 0.008 * u * u, 0.003)), far() ? 0.011 : 0.0085, 3);
    if (!far()) for (const u of [-1, 0, 1]) b.use(GILT, METAL).move(...onto(SEAT, u * wide, y + 0.008 * u * u, 0.007), () => b.turn(u * wide, () => forth(b, () => rivet(b, 0.0135))));
  });
  // La ganse du devant et du dos.
  b.use(GILT, METAL);
  if (!far()) for (const s of SIDES) b.tube([onto(SEAT, Math.PI - s * 0.2, 0.07), onto(SEAT, Math.PI - s * 0.42, 0.14), onto(SEAT, Math.PI - s * 0.75, 0.2)], 0.006, 3);
  // La ceinture tressée, en trois rangs.
  b.use(CREAM, STILL);
  girdle(b, 0.022, 0.12, 0.036);
  if (!far()) b.use(GILT, METAL).lathe([[0.127, 0.035], [0.1295, 0.04], [0.1265, 0.046]], 14);
  b.use(BRASS, METAL).move(0, 0.04, 0.126, () => forth(b, () => b.lathe([[0.024, 0], [0.02, 0.01], [0, 0.012]], 8)));
  flaps(b, [[0.122, 0.034, 1.12], [0.166, 0.03, 1.04], [0.2, -0.004, 0.98], [0.207, -0.022, 0.98]], (v, i) => (v > 0.67 ? b.use(LINEN, STILL) : dyed(b, i % 2 ? '#ffffff' : FOLD)), (c) => void c.use(SOOT, STILL), 6);
  // Le col droit.
  dyed(b, FOLD).lathe([[0.102, 0.208], [0.088, 0.258]], 12);
  b.use(GILT, METAL).lathe(far() ? [[0.092, 0.246], [0.089, 0.264]] : [[0.088, 0.25], [0.094, 0.256], [0.088, 0.264]], 12);
  shoulders(b, () => {
    dyed(b).lathe([[0.056, -0.03], [0.048, 0.022], [0, 0.042]], 9);
    b.use(GILT, METAL).lathe(far() ? [[0.066, -0.016], [0.05, 0.022]] : [[0.066, -0.018], [0.064, -0.004], [0.046, 0.024]], 10, { smooth: false });
  });
});
/** Le haut bonnet de fourrure, sa flamme teinte qui retombe à gauche, loin de la lance, un plumet, une tresse. */
const busby = piece(9402, (b) => {
  b.move(0, 0.27, -0.016, () => b.pitch(-0.16, () => {
    b.use('#4b3527', { vary: 0.05, snow: 0.25 }).lathe(far() ? [[0.262, -0.02], [0.268, 0.19]] : [[0.25, -0.034], [0.266, -0.014], [0.264, 0.08], [0.272, 0.16], [0.258, 0.2]], 15, { rough: 0.018 });
    const tufts = ['#5e4332', '#4b3527', '#6d4f3b'];
    pelt(b, 15, 0.066, 0.262, 0.105, tufts);
    if (!far()) b.turn(0.2, () => pelt(b, 15, 0.142, 0.264, 0.115, tufts));
    pelt(b, 15, 0.206, 0.25, 0.105, tufts);
    // Le fond, et la flamme qui en sort.
    dyed(b).lathe([[0.256, 0.196], [0.19, 0.236], [0, 0.252]], 14);
    const n = far() ? 3 : 5;
    const fold = (k: number, x: number): Vec3 => { const p = curve(n, [0.05, 0.25, -0.01], [0.24, 0.32, -0.02], [0.39, 0.22, -0.03], [0.365, -0.02, -0.06])[k]; return [p[0], p[1], p[2] + x * lerp(0.17, 0.05, k / n)]; };
    for (let k = 0; k < n; k++) {
      const [p, q, r, s] = [fold(k, -1), fold(k, 1), fold(k + 1, 1), fold(k + 1, -1)];
      const [m0, m1] = [fold(k, 0), fold(k + 1, 0)].map(([x, y, z], j): Vec3 => [x + 0.018, y + 0.022 * (1 - (k + j) / n), z]);
      dyed(b).face([p, m0, m1, s], 1.02).face([m0, q, r, m1], 0.96);
      dyed(b, FOLD).face([s, r, q, p], 0.85);
    }
    b.move(...fold(n, 0), () => b.use(GILT, METAL).lathe(far() ? [[0.034, -0.08], [0.02, 0.01]] : [[0.03, -0.085], [0.017, -0.02], [0.027, 0], [0.012, 0.02]], 7, { smooth: false }));
    // La tresse en deux boucles, et le plumet dans sa douille.
    const sag = (a: number, low: number): Vec3 => polar(a, 0.297, 0.176 - low * Math.cos((a / 1.3) * (Math.PI / 2)));
    const loop = far() ? 4 : 7;
    for (const low of far() ? [0.1] : [0.075, 0.12]) b.use(LINEN, STILL).tube(Array.from({ length: loop + 1 }, (_, k) => sag(((k / loop) * 2 - 1) * 1.3, low)), 0.0095, 4);
    b.move(0, 0.15, 0.272, () => b.pitch(0.06, () => {
      b.use(GILT, METAL).lathe(far() ? [[0.03, 0], [0.03, 0.04]] : [[0, -0.03], [0.028, 0], [0.022, 0.02], [0.03, 0.044]], 8);
      dyed(b).lathe([[0.03, 0.036], [0.052, 0.08], [0.048, 0.12]], 8);
      b.use('#fff6e0', { vary: 0.03, snow: 0.1 }).lathe(far() ? [[0.048, 0.12], [0.036, 0.21], [0, 0.25]] : [[0.048, 0.118], [0.052, 0.155], [0.038, 0.215], [0, 0.255]], 8);
    }));
  }));
  // La jugulaire d'écailles.
  const n = far() ? 4 : 8;
  b.use(BRASS, METAL).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = -0.25 + (k / n) * (Math.PI + 0.5); return [Math.cos(a) * 0.226, 0.205 - Math.sin(a) * 0.208, 0.072]; }), 0.0115, 4);
}, 0.22);
/** La culotte claire, une bande teinte sur chaque face. */
const breeches = piece(9403, (b) => {
  b.use('#efe2c4', STILL);
  limb(b, [[0.05, -0.125], [0.058, -0.06], [0.064, 0.03]]);
  dyed(b);
  const n = far() ? 1 : 2;
  const r = (y: number): number => lerp(0.053, 0.067, (y + 0.125) / 0.155);
  for (const s of SIDES) for (let k = 0; k < n; k++) {
    const [y0, y1] = [-0.125 + (k / n) * 0.15, -0.125 + ((k + 1) / n) * 0.15];
    b.face([polar(s * 1.57 - 0.36, r(y0), y0), polar(s * 1.57 + 0.36, r(y0), y0), polar(s * 1.57 + 0.36, r(y1), y1), polar(s * 1.57 - 0.36, r(y1), y1)]);
    if (!far()) b.use(GILT, METAL).face([polar(s * 1.57 - 0.1, r(y0) + 0.004, y0), polar(s * 1.57 + 0.1, r(y0) + 0.004, y0), polar(s * 1.57 + 0.1, r(y1) + 0.004, y1), polar(s * 1.57 - 0.1, r(y1) + 0.004, y1)]);
    dyed(b);
  }
}, 0.15);
/** La haute botte noire : le revers échancré, bordé d'or, un gland ; l'étrier de laiton. */
const hussarBoot = piece(9404, (b) => {
  b.use('#efe2c4', STILL);
  knee(b, 0.053);
  b.use(SOOT, STILL).lathe(far() ? [[0.05, -0.095], [0.06, 0]] : [[0.049, -0.096], [0.056, -0.05], [0.058, -0.012], [0.062, 0.004]], 10);
  // Le bord d'or monte en pointe sur le devant.
  const n = far() ? 5 : 8;
  const top = Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = (k / n) * TAU; return polar(a, 0.062, 0.004 + 0.016 * Math.max(0, Math.cos(a)) ** 2); });
  b.use(GILT, METAL).tube(top, 0.007, 4);
  if (!far()) b.move(0, -0.012, 0.066, () => b.lathe([[0.014, -0.026], [0.007, 0], [0.012, 0.01]], 5, { smooth: false }));
  shoe(b, (c) => void c.use('#38302f', STILL), (c) => void c.use('#1f1b1c', STILL));
  stirrup(b, (c) => void c.use(BRASS, METAL), (c) => void c.use(SOOT, STILL), 0.0085);
}, 0.15);
/** La lance de cavalerie : hampe noire et fine, boule de laiton, la grande flamme à deux couleurs, fendue. */
const lancer = piece(9405, (b) => {
  b.use('#3a2a26', STILL).lathe([[0.0165, -0.27], [0.0125, 0.45]], 7);
  b.use(BRASS, METAL).lathe(far() ? [[0, -0.3], [0.024, -0.26]] : [[0, -0.302], [0.022, -0.29], [0.024, -0.262], [0.016, -0.25]], 7);
  dyed(b).lathe([[0.021, -0.06], [0.021, 0.07]], 7);
  if (!far()) b.use(LINEN, STILL).tube([[0, 0.075, -0.016], [0.004, 0.02, -0.06], [0, -0.05, -0.05], [0, -0.062, -0.016]], 0.006, 4);
  b.use(GILT, METAL).move(0, 0.468, 0, () => b.lathe(far() ? [[0, -0.028], [0.03, 0], [0, 0.028]] : [[0.014, -0.026], [0.029, -0.008], [0.029, 0.008], [0.013, 0.026]], 8));
  b.use(BRIGHT, METAL).lathe(far() ? [[0.024, 0.49], [0, 0.625]] : [[0.012, 0.485], [0.022, 0.51], [0.017, 0.56], [0, 0.63]], 4, { smooth: false });
  pennon(b, [0.27, 0.445], 0.34, (v) => (v < 0.5 || far() ? dyed(b) : b.use(LINEN, STILL)), { fork: 0.36, cols: 6 });
}, 0);
/** Le manteau roulé en travers du dos, et la sabretache au bout de ses courroies. */
const baggage = piece(9407, (b) => {
  // Le rouleau, bombé, de l'épaule droite au flanc gauche.
  const path = curve(far() ? 3 : 6, [-0.115, 0.03, 0.05], [-0.085, 0.045, -0.07], [0.06, -0.07, -0.085], [0.13, -0.115, 0.04]);
  dyed(b, '#efe6dc').tube(path, far() ? 0.036 : [0.03, 0.036, 0.037, 0.037, 0.037, 0.036, 0.03], 8);
  b.use(HIDE, STILL);
  for (const k of far() ? [1] : [1, 3, 5]) {
    const way = unit(sub(path[k + 1], path[k - 1]));
    b.tube([-0.008, 0.008].map((d) => path[k].map((x, i) => x + way[i] * d) as unknown as Vec3), 0.041, 8);
  }
  // La sabretache, contre la hanche droite.
  b.move(-0.1, -0.098, -0.03, () => b.turn(-0.75, () => {
    const face: Ring = [[-0.034, 0.036], [-0.044, -0.034], [0, -0.052], [0.044, -0.034], [0.034, 0.036]];
    b.use(GILT, METAL).slab(face, 0.014);
    dyed(b).move(0, -0.002, -0.0085, () => b.slab(face.map(([x, y]) => [x * 0.78, y * 0.78] as const), 0.006));
    if (!far()) b.use(GILT, METAL).move(0, -0.006, -0.012, () => b.pitch(-Math.PI / 2, () => b.lathe([[0.014, 0], [0, 0.009]], 7)));
    b.use(SOOT, STILL);
    for (const s of SIDES) b.tube([[s * 0.028, 0.034, 0], [s * 0.018, 0.085, 0.012]], 0.0055, 3);
  }));
}, 0.2);

// ------------------------------------------------------- 5, l'atome

/** Le blouson de cuir teint : col de mouton, empiècement brun, fermeture éclair, le foulard au cou. */
const JACKET: Ring = [[0.092, -0.066], [0.126, -0.01], [0.119, 0.032], [0.134, 0.075], [0.133, 0.15], [0.112, 0.208], [0.07, 0.25]];
const aviator = piece(9501, (b) => {
  dyed(b);
  torso(b, JACKET);
  neck(b);
  // L'empiècement des épaules, devant et dos.
  b.use(HIDE, METAL);
  for (const mid of [0, Math.PI]) panel(b, JACKET, mid, [[0.176, 1.45], [0.21, 1.5], [0.24, 1.5]], 0.004, 6);
  // La ceinture tricotée, la fermeture et sa tirette, deux poches en biais.
  b.use('#5a3624', STILL);
  girdle(b, 0.012, 0.122, 0.04);
  b.use(CHROME, GLAZE);
  panel(b, JACKET, 0, [[0.052, 0.07], [0.1, 0.066], [0.158, 0.07], [0.2, 0.08]], 0.006, 1);
  if (!far()) b.move(0, 0.165, 0.144, () => b.roll(0.2, () => b.box(0.012, 0.034, 0.008, { bevel: 0, middle: true })));
  b.use(HIDE, METAL);
  if (!far()) for (const s of SIDES) b.face([onto(JACKET, s * 0.36, 0.092, 0.008), onto(JACKET, s * 0.36 + 0.09, 0.09, 0.008), onto(JACKET, s * 0.62 + 0.09, 0.136, 0.008), onto(JACKET, s * 0.62, 0.138, 0.008)]);
  // Des jambières de vol, courtes, attachées à la ceinture.
  flaps(b, [[0.124, 0.024, 0.85], [0.17, 0.024, 0.74], [0.206, -0.012, 0.62]], (v, i) => (v > 0.5 && !far() ? b.use(HIDE, METAL) : dyed(b, i % 2 ? '#ffffff' : FOLD)), (c) => void c.use(SHELLAC, STILL), 5);
  shoulders(b, () => {
    b.use(HIDE, METAL).lathe(far() ? [[0.064, -0.034], [0, 0.046]] : [[0.062, -0.034], [0.052, 0.022], [0, 0.044]], 10);
    if (!far()) b.use(SHELLAC, GLAZE).lathe([[0.066, -0.032], [0.062, -0.013]], 10);
  });
  // Le grand col de mouton, ouvert devant sur le foulard.
  const n = far() ? 5 : 9;
  b.use('#f2e2c0', { vary: 0.05, snow: 0.2 }).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = 0.5 + (k / n) * (TAU - 1); return [Math.sin(a) * 0.112, 0.228 - Math.cos(a) * 0.026, Math.cos(a) * 0.108]; }), Array.from({ length: n + 1 }, (_, k) => (k === 0 || k === n ? 0.022 : 0.036)), 6);
  b.use('#ffd76a', STILL).lathe(far() ? [[0.1, 0.21], [0.076, 0.262]] : [[0.092, 0.206], [0.102, 0.222], [0.076, 0.262]], 11);
  b.move(0.012, 0.21, 0.108, () => { b.ball(0.026, 0.021, 0.018, { detail: 0 }); if (!far()) b.roll(0.25, () => b.move(0, -0.06, 0.018, () => blade(b, [[0, 0.02, 0.006], [0.036, 0.022, 0.008], [0.06, 0.008, 0.008]], [1]))); });
});
/** Le casque de cuir : trois coutures, de grosses lunettes relevées, les écouteurs, la bande teinte. */
const flyer = piece(9502, (b) => {
  b.move(0, 0.262, -0.014, () => b.pitch(-0.14, () => {
    b.use('#8a5534', { vary: 0.02, snow: 0.15 }).lathe(far() ? [[0.248, -0.04], [0.244, 0.09], [0.13, 0.198], [0, 0.216]] : [[0.248, -0.045], [0.256, 0.02], [0.24, 0.1], [0.176, 0.176], [0, 0.216]], 15);
    // La large bande teinte, du front à la nuque.
    const m = far() ? 4 : 8;
    const strip = (k: number, x: number, lift: number): Vec3 => { if (far()) lift += 0.012; const e = 0.12 + (k / m) * (Math.PI - 0.16); const c = Math.cos(e); return [x, Math.sin(e) ** 0.86 * (0.212 + lift), Math.sign(c) * Math.abs(c) ** 0.86 * (0.25 + lift)]; };
    for (let k = 0; k < m; k++) {
      dyed(b).face([strip(k, -0.062, 0.013), strip(k, 0.062, 0.013), strip(k + 1, 0.062, 0.013), strip(k + 1, -0.062, 0.013)]);
      b.use(SHELLAC, GLAZE);
      for (const s of SIDES) { const side = [strip(k, s * 0.062, 0.013), strip(k, s * 0.08, 0.002), strip(k + 1, s * 0.08, 0.002), strip(k + 1, s * 0.062, 0.013)]; b.face(s > 0 ? side : side.reverse()); }
    }
    // Les lunettes, plus grosses que les yeux.
    b.use('#4a2c1e', STILL).lathe(far() ? [[0.274, 0.03], [0.266, 0.068]] : [[0.262, 0.028], [0.273, 0.034], [0.264, 0.07], [0.252, 0.074]], 16);
    for (const s of SIDES) b.turn(s * 0.36, () => b.move(0, 0.062, 0.25, () => b.pitch(-0.3, () => forth(b, () => b.size(1.12, 1, 0.95, () => {
      b.use(CHROME, GLAZE).lathe(far() ? [[0.084, -0.02], [0.072, 0.044]] : [[0.084, -0.02], [0.088, 0.014], [0.078, 0.042], [0.064, 0.036]], 11);
      b.use('#6fc4cf', { ...GLAZE, vary: 0.02 }).lathe([[0.068, 0.036], [0, 0.048]], 11);
      if (!far()) b.use('#f2fdff', STILL).face([[-0.036, 0.0435, -0.004], [-0.022, 0.0455, -0.004], [0.012, 0.0455, -0.036], [-0.004, 0.0435, -0.046]]);
    })))));
    b.use('#4a2c1e', STILL).move(0, 0.066, 0.276, () => b.box(0.05, 0.018, 0.02, { bevel: 0, middle: true }));
  }));
  // Les oreillettes et leurs écouteurs, la jugulaire qui pend.
  for (const s of SIDES) {
    b.move(s * 0.218, 0.175, 0.0, () => b.roll(-s * (Math.PI / 2 - 0.12), () => {
      b.use('#8a5534', STILL).size(1.25, 1, 1, () => b.lathe(far() ? [[0.078, 0], [0.05, 0.036]] : [[0.074, -0.01], [0.08, 0.008], [0.062, 0.032]], 11));
      dyed(b).lathe(far() ? [[0.056, 0.03], [0, 0.056]] : [[0.056, 0.026], [0.046, 0.05], [0, 0.056]], 10);
    }));
    if (!far()) b.use('#4a2c1e', STILL).tube([[s * 0.222, 0.11, 0.05], [s * 0.18, 0.045, 0.085], [s * 0.1, 0.012, 0.1], [0, -0.002, 0.104]], 0.0105, 4);
  }
}, 0.22);
/** La culotte de vol gonflée, un genou matelassé. */
const jodhpur = piece(9503, (b) => {
  b.use(SHELLAC, STILL);
  limb(b, [[0.049, -0.125], [0.06, -0.085], [0.07, -0.035], [0.062, 0.03]]);
  dyed(b);
  for (const s of SIDES) panel(b, [[0.052, -0.125], [0.062, -0.085], [0.072, -0.035], [0.064, 0.03]], s * Math.PI / 2, [[-0.12, 0.34], [-0.085, 0.4], [-0.035, 0.42], [0.02, 0.4]], 0.003, 2);
}, 0.15);
/** La botte lacée doublée de mouton, une plaque au genou, l'étrier chromé. */
const flyBoot = piece(9504, (b) => {
  b.use(SHELLAC, STILL);
  knee(b, 0.053);
  b.use(HIDE, METAL).lathe(far() ? [[0.051, -0.095], [0.056, -0.01]] : [[0.05, -0.096], [0.055, -0.05], [0.057, -0.012]], 9);
  b.use('#f2e2c0', { vary: 0.05, snow: 0.2 }).lathe(far() ? [[0.064, -0.02], [0.062, 0.014]] : [[0.056, -0.022], [0.067, -0.012], [0.066, 0.006], [0.054, 0.014]], 9);
  if (!far()) for (const y of [-0.042, -0.06, -0.078]) b.use('#ffd76a', STILL).move(0, y, 0.055, () => b.box(0.034, 0.007, 0.007, { bevel: 0, middle: true }));
  shoe(b, (c) => void c.use(HIDE, METAL), (c) => void c.use('#454c57', STILL));
  stirrup(b, (c) => void c.use(CHROME, GLAZE), (c) => void c.use(PETROL, STILL), 0.0085);
}, 0.15);
/** La perche électrique : le câble qui s'enroule, trois isolateurs, deux cornes et l'arc qui saute de l'une à l'autre. */
const shocker = piece(9505, (b) => {
  b.use(SHELLAC, GLAZE).lathe([[0.0175, -0.24], [0.016, 0.38]], 7);
  // La pile, au talon.
  dyed(b).lathe(far() ? [[0.034, -0.3], [0.034, -0.21]] : [[0.03, -0.3], [0.036, -0.22], [0.018, -0.205]], 9);
  if (!far()) b.use(CHROME, GLAZE).lathe([[0.034, -0.265], [0.039, -0.26], [0.036, -0.25]], 9);
  b.use('#454c57', STILL).lathe([[0.023, -0.07], [0.023, 0.07]], 8);
  b.use('#dba63a', GLAZE).lathe(far() ? [[0.058, 0.076], [0.02, 0.1]] : [[0.058, 0.072], [0.056, 0.09], [0.018, 0.104]], 10);
  // Le câble, de la garde aux isolateurs.
  const n = far() ? 7 : 16;
  b.use(PETROL, GLAZE).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => polar((k / n) * TAU * (far() ? 1.75 : 3), 0.0245, 0.11 + (k / n) * 0.24)), far() ? 0.011 : 0.0085, 3);
  b.use('#8fd3c0', GLAZE);
  for (const [y, r] of far() ? [[0.36, 0.05]] : [[0.35, 0.052], [0.374, 0.044], [0.396, 0.036]]) b.move(0, y, 0, () => b.lathe(far() ? [[r, 0], [0.012, 0.05]] : [[r, 0.004], [r * 0.9, 0.012], [r * 0.4, 0.024]], 8));
  // Les cornes, dans le plan du fanion pour qu'on les voie de côté.
  for (const s of SIDES) {
    b.use(CHROME, GLAZE).tube(far() ? [[0, 0.4, s * 0.008], [0, 0.46, s * 0.085], [0, 0.6, s * 0.052]] : [[0, 0.405, s * 0.008], [0, 0.425, s * 0.056], [0, 0.475, s * 0.084], [0, 0.54, s * 0.078], [0, 0.592, s * 0.05]], far() ? 0.015 : [0.016, 0.0155, 0.014, 0.0125, 0.0105], 5);
    b.use('#9fe8ff', { ...GLAZE, glow: 2 }).move(0, 0.602, s * 0.045, () => b.ball(0.0215, 0.0215, 0.0215, { detail: 0 }));
  }
  b.use('#e6fbff', { ...GLAZE, glow: 2 }).tube(far() ? [[0, 0.602, -0.04], [0, 0.602, 0.04]] : [[0, 0.602, -0.04], [0.008, 0.625, -0.018], [-0.006, 0.588, 0.002], [0.006, 0.618, 0.02], [0, 0.602, 0.04]], far() ? 0.008 : [0.004, 0.008, 0.008, 0.008, 0.004], 3);
  pennon(b, [0.18, 0.325], 0.27, (v, i) => (i === 3 ? b.use('#ffd76a', STILL) : dyed(b, v > 0.5 ? '#ffffff' : FOLD)), { point: 0.92, cols: 4 });
}, 0);
/** Le poste de radio, rond comme un galet : haut-parleur, œil qui luit, antenne fouet. */
const wireless = piece(9507, (b) => {
  b.move(0, -0.055, -0.03, () => {
    dyed(b).box(0.17, 0.14, 0.066, { bevel: far() ? 0 : 0.022, middle: true });
    b.turn(Math.PI, () => b.move(0, 0, 0.033, () => {
      b.move(-0.032, -0.002, 0, () => forth(b, () => { b.use(CHROME, GLAZE).lathe([[0.044, 0], [0.036, 0.012]], 11); b.use(SHELLAC, GLAZE).lathe([[0.037, 0.011], [0, 0.007]], 11); }));
      if (!far()) for (const y of [-0.016, 0, 0.016]) b.use(PETROL, GLAZE).move(-0.032, y - 0.002, 0.012, () => b.box(0.05 - Math.abs(y), 0.006, 0.005, { bevel: 0, middle: true }));
      b.use('#ffcf7a', { ...GLAZE, glow: 2 }).move(0.045, 0.02, 0, () => forth(b, () => b.lathe([[0.02, 0], [0, 0.011]], 8)));
      if (!far()) b.use('#dba63a', GLAZE).move(0.045, -0.03, 0, () => forth(b, () => b.lathe([[0.014, 0], [0.011, 0.014], [0, 0.015]], 7)));
    }));
    b.use(SHELLAC, GLAZE).move(0, 0.058, 0, () => b.box(0.176, 0.022, 0.072, { bevel: 0, middle: true }));
    // L'antenne se couche au vent.
    b.use(CHROME, GLAZE).tube([[0.066, 0.066, 0], [0.085, 0.2, -0.05], [0.1, 0.33, -0.15]], [0.0075, 0.006, 0.005], 4);
    dyed(b).move(0.101, 0.338, -0.157, () => b.ball(0.019, 0.019, 0.019, { detail: 0 }));
  });
  if (!far()) for (const s of SIDES) b.use('#5a3624', STILL).tube([[s * 0.074, 0.006, 0.05], [s * 0.07, 0.026, -0.006], [s * 0.066, 0.004, -0.03]], 0.011, 4);
}, 0.15);

// ------------------------------------------------------- 6, les étoiles

/** Un filet de lumière ; de loin, il s'épaissit. */
const seam = (b: Builder, path: readonly Vec3[], r = 0.0052): void => { light(b); b.tube(path, far() ? r * 1.6 : r, 4); };
/** Un cabochon de lumière serti d'or, bombé vers +y. */
function jewel(b: Builder, r: number, around = 11): void {
  gold(b);
  b.lathe([[r * 1.36, 0], [r, 0.01]], around);
  light(b);
  b.lathe(far() ? [[r, 0.009], [0, 0.01 + r * 0.4]] : [[r, 0.009], [r * 0.6, 0.009 + r * 0.3], [0, 0.009 + r * 0.4]], around);
}
/** La combinaison blanche, une brassière teinte bordée de lumière, un cœur qui luit, deux pétales sur les cuisses. */
const harness = piece(9601, (b) => {
  clay(b);
  torso(b);
  neck(b);
  // La brassière : devant, dos, et les bretelles larges qui passent les épaules.
  const rows = [[0.072, 0.5], [0.12, 0.86], [0.165, 0.92], [0.208, 0.8], [0.238, 0.95]] as const;
  for (const mid of [0, Math.PI]) {
    dyed(b);
    panel(b, SEAT, mid, far() ? [rows[0], rows[2], rows[4]] : rows, 0.009, 6);
    for (const s of SIDES) seam(b, (far() ? [rows[0], rows[2], rows[4]] : rows).map(([y, a]) => onto(SEAT, mid + s * a, y, 0.008)));
    if (!far()) seam(b, [-1, 0, 1].map((u) => onto(SEAT, mid + u * 0.5, 0.072 - 0.008 * (1 - u * u), 0.01)));
  }
  b.move(0, 0.138, 0.13, () => forth(b, () => jewel(b, 0.03, 12)));
  b.use(HONEY, GLAZE);
  girdle(b, 0.022, 0.119, 0.028);
  if (!far()) for (const s of SIDES) b.turn(s * 0.42, () => b.move(0, 0.036, 0.123, () => forth(b, () => { gold(b); rivet(b, 0.013); })));
  flaps(b, [[0.123, 0.032, 0.62], [0.17, 0.034, 0.86], [0.212, 0.004, 0.66], [0.236, -0.034, 0.14]], (v) => (v > 0.67 ? clay(b) : dyed(b)), clay, 4);
  if (!far()) for (const s of SIDES) seam(b, [[0.125, 0.04], [0.172, 0.04], [0.214, 0.009]].map(([r, y]) => polar(s * 1.42, r, y)), 0.0045);
  shoulders(b, () => {
    clay(b);
    b.lathe(far() ? [[0.068, -0.034], [0, 0.048]] : [[0.068, -0.036], [0.054, 0.02], [0, 0.048]], 10);
    light(b);
    b.lathe([[0.0715, -0.031], [0.0685, -0.018]], 10);
  });
  // Le col, d'un seul anneau.
  clay(b);
  b.lathe(far() ? [[0.112, 0.216], [0.094, 0.272]] : [[0.108, 0.212], [0.112, 0.24], [0.094, 0.272], [0.078, 0.262]], 13);
});
/** Le casque en goutte : une coque teinte qui file en pointe, la quille blanche, la visière d'eau relevée au front. */
const comet = piece(9602, (b) => {
  b.move(0, 0.268, -0.014, () => b.pitch(-0.17, () => {
    /** La coque : un tour `u`, une montée `v`, l'arrière étiré. */
    const hull = (a: number, e: number, lift = 0): Vec3 => {
      const [c, s] = [Math.cos(e), Math.sin(e)];
      const back = Math.max(0, -Math.cos(a));
      const long = 1 + 0.62 * back ** 3 * (1 - 0.35 * s);
      return [Math.sin(a) * c * (0.253 + lift), s * (0.215 + lift) + 0.055 * back ** 2 * c, Math.cos(a) * c * (0.253 + lift) * long];
    };
    const [n, m] = far() ? [10, 3] : [16, 5];
    const [low, high] = [-0.1, Math.PI / 2];
    for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) {
      const [a0, a1] = [(k / n) * TAU, ((k + 1) / n) * TAU];
      const [e0, e1] = [low + (j / m) * (high - low), low + ((j + 1) / m) * (high - low)];
      dyed(b);
      const quad = [hull(a0, e0), hull(a1, e0), hull(a1, e1), hull(a0, e1)];
      b.face(j === m - 1 ? quad.slice(0, 3) : quad);
    }
    // Le bord blanc, et sous lui le filet de lumière qui court jusqu'à la pointe.
    const rim = far() ? 8 : 16;
    clay(b);
    b.tube(Array.from({ length: rim + 2 }, (_, k) => hull(Math.PI + (k / rim) * TAU, -0.09, 0.004)), 0.016, 5);
    for (const s of SIDES) seam(b, (far() ? [1.1, 2.1, 3.05] : [0.95, 1.6, 2.3, 3.05]).map((a) => hull(s * a, 0.17, 0.006)), 0.0068);
    // La quille, du front à la queue, qui se dresse en dérive.
    const p = far() ? 4 : 8;
    const keel = (k: number, x: number, up: number): Vec3 => { const f = k / p; const q = f < 0.5 ? hull(0, 0.62 + (f / 0.5) * (Math.PI / 2 - 0.62)) : hull(Math.PI, Math.PI / 2 - ((f - 0.5) / 0.5) * (Math.PI / 2 - 0.12)); const rise = up * (0.012 + 0.1 * Math.max(0, f - 0.35) ** 0.8); return [x, q[1] + rise * (1.15 - 0.4 * f), q[2] - rise * (0.3 + 1.3 * Math.max(0, f - 0.5))]; };
    clay(b);
    for (let k = 0; k < p; k++) {
      for (const s of SIDES) { const side = [keel(k, s * 0.034, 0), keel(k + 1, s * 0.034, 0), keel(k + 1, s * 0.01, 1), keel(k, s * 0.01, 1)]; b.face(s > 0 ? side : side.reverse()); }
      b.face([keel(k, -0.01, 1), keel(k, 0.01, 1), keel(k + 1, 0.01, 1), keel(k + 1, -0.01, 1)]);
    }
    b.face([keel(p, 0.034, 0), keel(p, -0.034, 0), keel(p, -0.01, 1), keel(p, 0.01, 1)]);
    // La visière : un bandeau d'eau bombé, d'une tempe à l'autre.
    const w = far() ? 6 : 10;
    const pane = (k: number, v: number, lift = 0): Vec3 => { const u = (k / w) * 2 - 1; const slim = 1 - 0.75 * Math.abs(u) ** 2.4; return hull(u * 1.45, 0.3 + (v - 0.5) * 0.52 * slim, 0.026 * slim + lift); };
    for (let k = 0; k < w; k++) {
      b.use(k === 2 && !far() ? '#c4fbf1' : '#46c3bd', { ...GLAZE, glow: 1 }).face([pane(k, 0), pane(k + 1, 0), pane(k + 1, 1), pane(k, 1)]);
      if (!far()) { gold(b); b.face([pane(k, 0, -0.026), pane(k + 1, 0, -0.026), pane(k + 1, 0), pane(k, 0)]).face([pane(k, 1), pane(k + 1, 1), pane(k + 1, 1, -0.026), pane(k, 1, -0.026)]); }
    }
  }));
  // Les pivots de la visière, à l'oreille.
  for (const s of SIDES) b.move(s * 0.244, 0.235, 0.02, () => b.roll(-s * (Math.PI / 2 - 0.1), () => {
    clay(b);
    b.lathe(far() ? [[0.066, 0], [0.04, 0.03]] : [[0.064, -0.006], [0.068, 0.008], [0.044, 0.03]], 11);
    b.move(0, 0.022, 0, () => jewel(b, 0.024, 9));
  }));
}, 0.2);
/** La cuisse blanche, un pétale teint dessus et dessous, un anneau d'or. */
const petalThigh = piece(9603, (b) => {
  clay(b);
  limb(b, [[0.05, -0.125], [0.058, -0.06], [0.063, 0.03]]);
  dyed(b);
  const shell: Ring = [[0.052, -0.125], [0.06, -0.06], [0.065, 0.03]];
  for (const mid of [0, Math.PI]) panel(b, shell, mid, [[-0.108, 0.05], [-0.07, 0.62], [-0.02, 0.78], [0.02, 0.7]], 0.005, 4);
  light(b);
  b.lathe(far() ? [[0.058, -0.118], [0.058, -0.106]] : [[0.05, -0.119], [0.0565, -0.114], [0.0525, -0.106]], 9);
}, 0.15);
/** La botte de céramique et sa semelle qui luit, tenue dans un anneau d'or. */
const glowBoot = piece(9604, (b) => {
  clay(b);
  knee(b, 0.055);
  b.lathe(far() ? [[0.05, -0.095], [0.056, 0]] : [[0.049, -0.096], [0.058, -0.045], [0.055, 0]], 9);
  // Un pétale teint sur le devant.
  dyed(b);
  for (const mid of [0, Math.PI]) panel(b, [[0.053, -0.096], [0.062, -0.045], [0.059, 0.01]], mid, [[-0.082, 0.05], [-0.05, 0.6], [-0.015, 0.66], [0.008, 0.3]], 0.003, 2);
  shoe(b, clay, light);
  stirrup(b, gold, (c) => void c.use(HONEY, GLAZE), 0.0085);
}, 0.15);
/** La lance de lumière : hampe blanche, garde en corolle teinte, un long cristal qui éclaire. */
const beam = piece(9605, (b) => {
  clay(b);
  b.lathe(far() ? [[0.014, -0.26], [0.018, 0.36]] : [[0.012, -0.27], [0.019, -0.1], [0.0165, 0.2], [0.024, 0.37]], 8);
  light(b);
  b.move(0, -0.275, 0, () => b.lathe(far() ? [[0, -0.03], [0.024, 0], [0, 0.024]] : [[0, -0.032], [0.023, -0.008], [0.02, 0.01], [0, 0.024]], 7));
  b.use(HONEY, GLAZE).lathe([[0.0235, -0.07], [0.0235, 0.065]], 8);
  gold(b);
  for (const y of far() ? [0.36] : [0.07, 0.355]) b.lathe([[0.022, y], [0.032, y + 0.008], [0.022, y + 0.018]], 9);
  // La corolle : trois pétales teints, ouverts vers la pointe.
  const n = far() ? 1 : 2;
  round(3, (a) => cloth(b, 2, n * 2, (u, v) => {
    const t = 1 - v;
    const half = 0.042 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8;
    return aside(a, 0.024 + 0.058 * Math.sin(t * 1.9), 0.365 + t * 0.125, (u * 2 - 1) * half);
  }, (v) => (v < 0.3 ? clay(b) : dyed(b)), (c) => dyed(c, FOLD)));
  b.use('#93e8db', { ...GLAZE, vary: 0.06, glow: 3 }).lathe([[0.012, 0.385], [0.032, 0.43], [0.02, 0.55], [0, 0.635]], 5, { smooth: false });
  if (!far()) b.use('#cffff6', { ...GLAZE, glow: 2 }).lathe([[0.034, 0.428], [0.0355, 0.434], [0.0335, 0.44]], 8);
  // Le fanion : une aile rigide, ourlée de lumière.
  pennon(b, [0.16, 0.315], 0.29, (v, i) => (i === 3 ? clay(b) : dyed(b, v > 0.5 ? '#ffffff' : FOLD)), { point: 0.8, fork: -0.12, cols: 4 });
  seam(b, [[0, 0.32, -0.01], [0.021, 0.288, -0.155], [-0.018, 0.202, -0.33]], 0.0058);
}, 0);
/** Le module de la brassière : un galet blanc, son disque de lumière, deux ailerons teints. */
const pod = piece(9607, (b) => {
  b.move(0, -0.012, -0.03, () => {
    clay(b);
    b.size(0.94, 0.98, 0.6, () => b.lathe(far() ? [[0, -0.085], [0.082, 0], [0, 0.085]] : [[0, -0.085], [0.058, -0.066], [0.084, -0.012], [0.07, 0.045], [0.034, 0.078], [0, 0.085]], 12));
    b.move(0, 0.004, -0.05, () => b.pitch(-Math.PI / 2, () => jewel(b, 0.034, 13)));
    // Deux ailerons en feuille, ouverts comme des élytres.
    for (const s of SIDES) b.move(s * 0.06, 0.012, -0.022, () => b.roll(-s * 1.05, () => b.pitch(-0.5, () => {
      const wide = [0.02, 0.04, 0.034, 0];
      cloth(b, 2, 3, (u, v) => { const k = Math.round((1 - v) * 3); return [(0.5 - u) * 2 * wide[k], k * 0.05, u === 0.5 ? -0.012 : 0]; }, (v) => (v < 0.3 ? clay(b) : dyed(b)), (c) => dyed(c, FOLD));
    })));
  });
  for (const s of SIDES) seam(b, [[s * 0.09, 0.012, 0.03], [s * 0.066, 0.024, -0.012], [s * 0.045, 0.0, -0.034]], 0.0075);
}, 0.18);

/** Chaque pièce, par époque. */
const AGES: ReadonlyArray<Record<'garb' | 'hat' | 'thigh' | 'shin' | 'lance' | 'rein' | 'back', () => MeshData>> = [
  { garb: vest, hat: plumes, thigh: chaps, shin: furBoot, lance: boneSpear, rein: rein(9106, (b) => void b.use('#c39a69', STILL), (b) => void b.use(CORD, STILL)), back: hideCape },
  { garb: tunica, hat: maned, thigh: bareThigh, shin: sandal, lance: pike, rein: rein(9206, (b) => void b.use(LEATHER, STILL), (b) => void b.use(BRONZE, STILL)), back: chlamys },
  { garb: tabard, hat: chapel, thigh: cuisse, shin: greave, lance: joust, rein: rein(9306, (b) => void b.use(HIDE, STILL), (b) => dyed(b)), back: buckler },
  { garb: dolman, hat: busby, thigh: breeches, shin: hussarBoot, lance: lancer, rein: rein(9406, (b) => void b.use(SOOT, STILL), (b) => void b.use(SOOT, STILL)), back: baggage },
  { garb: aviator, hat: flyer, thigh: jodhpur, shin: flyBoot, lance: shocker, rein: rein(9506, (b) => void b.use(PETROL, STILL), (b) => void b.use(SHELLAC, STILL)), back: wireless },
  { garb: harness, hat: comet, thigh: petalThigh, shin: glowBoot, lance: beam, rein: rein(9606, clay, light), back: pod },
];
export const RIDER_FOLK: Record<string, () => MeshData> = Object.fromEntries(AGES.flatMap(({ garb, hat, thigh, shin, lance, rein: strap, back }, k) => [
  [`garb:rider@${k + 1}`, garb],
  [`hat:rider@${k + 1}`, hat],
  [`thigh:rider@${k + 1}`, thigh],
  [`shin:rider@${k + 1}`, shin],
  [`lance@${k + 1}`, lance],
  [`rein@${k + 1}`, strap],
  [`back:rider@${k + 1}`, back],
]));
