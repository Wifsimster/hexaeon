import { along, cream, normal, over, TAU, team, tuft, upright, WHITE, type Spot } from '../buildings.ts';
import { AMBER, AQUA, blooms, CERAMIC, ceramic, crownOf, disc, GOLD, HONEY, honey, LAMP, LEAF, plate, raise, roundDoor, shell, shrub, type Craft, type Draw, type Flat } from '../epochs.ts';
import { clamp, cross, dot, lerp, smoothstep, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Deux Merveilles, l'ouvrage que chaque peuple ne bâtit qu'une fois, à l'âge des étoiles.
 * La prairie : l'Héliante, un tournesol haut comme une colline. Le rivage : le Nautile, une coquille dressée sur sa vague.
 * Chacune vient en quatre modèles : finie, son cœur seul (il tourne autour de x = z = 0), et ses deux chantiers.
 */

// ------------------------------------------------------- la trousse

/** Un point à `u` tours de la façade, à `r` de l'axe. */
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
const add = (a: Vec3, c: Vec3, k = 1): Vec3 => [a[0] + c[0] * k, a[1] + c[1] * k, a[2] + c[2] * k];
const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
const gild = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 });
/** Ce qui éclaire de l'intérieur. */
const lit = (b: Builder, color: string = AMBER): void => void b.use(color, { glow: 3, vary: 0, snow: 0 });
/** Un tube qui ne vrille pas : `n` est une direction que le tracé ne prend jamais. */
function limb(b: Builder, pts: readonly Vec3[], r: number | readonly number[], around: number, n: Vec3): void {
  const y = unit(n);
  const z = unit(cross(Math.abs(y[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], y));
  const x = cross(y, z);
  b.within([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0], () => void b.tube(pts.map((p): Vec3 => [dot(p, x), dot(p, y), dot(p, z)]), r, around));
}
/** Un anneau à plat, de section carrée, un ton par morceau. */
function band(b: Builder, r0: number, r1: number, y0: number, y1: number, n: number, paint: (k: number) => void, u0 = 0, u1 = 1): void {
  for (let k = 0; k < n; k++) {
    const [p, q] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)];
    paint(k);
    b.face([polar(p, r1, y0), polar(q, r1, y0), polar(q, r1, y1), polar(p, r1, y1)]);
    b.face([polar(p, r1, y1), polar(q, r1, y1), polar(q, r0, y1), polar(p, r0, y1)]);
    if (r0 > 0) b.face([polar(q, r0, y0), polar(p, r0, y0), polar(p, r0, y1), polar(q, r0, y1)], 0.9);
  }
}

// ---------------------------------------------- la prairie : l'Héliante

/** Le cœur de la fleur : sa hauteur, et comme elle penche vers la façade. */
const [BLOOM, NOD] = [3.44, 0.3];
/** Le haut de la butte, d'où part la tige. */
const MOUND = 0.46;
const SUNNY = ['#f08c00', '#ffb800', '#ffcf00', '#ffe12e'] as const;
const [STEM, SPROUT] = ['#79ae45', '#a9cc6d'];
const SOIL = '#7a5a3d';
const PAVING = '#ede3d3';
const PLANKS = [HONEY, '#d8a76c'] as const;
/** Les verts des massifs : le bas, le haut. */
const HEDGES = [['#6b9f49', '#b7d866'], ['#7fae86', '#d9e8c0'], ['#5f9a45', '#c6de84']] as const;

const sunny = (b: Builder, f: number): void => { const k = clamp(f, 0, 0.999) * 3; b.use(mix(SUNNY[Math.floor(k)], SUNNY[Math.floor(k) + 1], k % 1), { vary: 0.02, snow: 0.22 }); };
/** Un pétale à la couleur du joueur : la neige n'y tient guère. */
const dyed = (b: Builder): void => void b.use(WHITE, { tint: 1, vary: 0, snow: 0.15 });
const planks = (b: Builder, k: number): void => void b.use(PLANKS[k % 2], { vary: 0.04, snow: 0.5 });
/** Se placer au milieu de la fleur : y sort du cœur, z descend vers la façade. */
const flower = (b: Builder, draw: () => void): void => void b.move(0, BLOOM, 0, () => b.pitch(NOD, draw));
/** Le rayon de la tige : large sur ses racines, étroite, puis elle s'ouvre sous la fleur. */
const girth = (y: number): number => 0.2 + 0.3 * (1 - smoothstep(MOUND, 1.45, y)) + 0.1 * smoothstep(2.4, 3.05, y);

/** Un pétale : l'axe le long de z, le dessus vers le ciel. `rise` le lève, `droop` fait retomber sa pointe. */
interface Ray { r0: number; long: number; wide: number; y?: number; rise: number; droop: number; cup?: number }
const ray = (o: Ray): Spot => (u, w) => {
  const v = clamp(w, 0, 1);
  const q = 1 - u * 2;
  const half = (o.wide / 2) * Math.max(0.07, Math.sin(Math.PI * (0.2 + 0.8 * v ** 1.15)) ** 0.75);
  return [q * half, (o.y ?? 0) + o.rise * Math.sin(v * 1.9) - o.droop * v ** 3 + (o.cup ?? 0.05) * q * q * Math.sin(v * Math.PI), o.r0 + o.long * v];
};

/** Une feuille en cœur, l'axe le long de z : c'est une terrasse, ses bords se relèvent en garde-corps. */
interface Blade { u: number; y: number; long: number; wide: number; droop: number }
const TERRACES: readonly Blade[] = [
  { u: 0.262, y: 0.97, long: 1.32, wide: 1.0, droop: 0.1 },
  { u: 0.7, y: 1.45, long: 1.34, wide: 1.02, droop: 0.12 },
  { u: 0.125, y: 1.93, long: 1.13, wide: 0.8, droop: 0.1 },
  { u: 0.51, y: 2.24, long: 1.12, wide: 0.84, droop: 0.12 },
];
const leafSkin = (o: Blade): Spot => (u, w) => {
  const v = clamp(w, 0, 1);
  const q = 1 - u * 2;
  const half = (o.wide / 2) * (v < 0.36 ? Math.sin((Math.PI / 2) * (0.24 + (0.76 * v) / 0.36)) : Math.max(0.03, Math.cos((Math.PI / 2) * ((v - 0.36) / 0.64) ** 1.25)));
  return [q * half, o.y + 0.05 * Math.sin(v * Math.PI) - o.droop * v ** 3 + 0.085 * Math.abs(q) ** 3, 0.16 + (o.long - 0.16) * v - 0.1 * q * q * (1 - v) ** 3];
};
/** Se poser sur une feuille, à `v` de sa longueur, sur son plancher. */
const onLeaf = (b: Builder, o: Blade, v: number, draw: () => void, x = 0): void => void b.turn(o.u * TAU, () => { const p = leafSkin(o)(0.5 - x / o.wide, v); b.move(p[0], p[1] + 0.012, p[2], draw); });

/** Une volée de marches autour de la tige, d'un angle et d'une hauteur à l'autre ; sa rampe d'or. */
function flight(b: Builder, u0: number, y0: number, u1: number, y1: number): void {
  const at = (f: number): number => girth(lerp(y0, y1, f)) + 0.09;
  const n = Math.max(3, Math.round((y1 - y0) / 0.047));
  const wide = (Math.abs(u1 - u0) * TAU * (at(0.5) + 0.15)) / n + 0.012;
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n;
    planks(b, k);
    b.turn(lerp(u0, u1, f) * TAU, () => b.move(0, lerp(y0, y1, f) - 0.012, at(f) + 0.068, () => b.box(wide, 0.026, 0.15, { bevel: 0 })));
  }
  gild(b);
  const rail = (f: number, h: number): Vec3 => polar(lerp(u0, u1, f), at(f) + 0.138, lerp(y0, y1, f) + h);
  b.tube(seq(Math.max(3, Math.round(n / 2))).map((f) => rail(f, 0.115)), 0.009, 4);
  for (const f of seq(Math.max(2, Math.round(n / 3)))) b.tube([rail(f, -0.01), rail(f, 0.115)], 0.006, 3);
}
/** Un tournesol d'enfant : sa tige, deux feuilles, sa fleur qui regarde la même chose que la grande. */
function seedling(b: Builder, p: Vec3, h: number, yaw: number): void {
  b.move(...p, () => b.turn(yaw, () => {
    b.use(STEM, { vary: 0.06, snow: 0.3, sway: 0.01 }).tube([[0, -0.02, 0], [0, h * 0.6, -0.008], [0, h, 0.012]], 0.009, 3);
    for (const s of [-1, 1]) b.use(HEDGES[2][0], { vary: 0.08, snow: 0.6, sway: 0.02 }).blade([0, h * (0.35 + s * 0.08), 0], [s, 0.45, 0.2], 0.075, 0.045, [0, 1, 0.2], 1, 0.02, 0.02);
    b.move(0, h, 0.014, () => b.pitch(0.75, () => {
      const star = Array.from({ length: 18 }, (_, k): Vec3 => polar(k / 18, k % 2 ? 0.04 : 0.068, k % 2 ? 0.004 : 0.012));
      b.use(SUNNY[2], { vary: 0.06, snow: 0.5, sway: 0.01 }).face(star);
      b.use(STEM, { vary: 0.06, snow: 0, sway: 0.01 }).face([...star].reverse());
      b.use('#8a4f1f', { vary: 0.05, snow: 0.2, sway: 0.01 }).lathe([[0.027, 0.006], [0.02, 0.017], [0, 0.02]], 7);
    }));
  }));
}
/** Un réverbère en bouton : la tige, deux sépales, la graine de lumière. */
function budlight(b: Builder, p: Vec3, h: number, s = 1): void {
  b.move(...p, () => {
    b.use(STEM, { vary: 0.03, snow: 0.2 }).lathe([[0.022 * s, -0.06], [0.014 * s, 0.03], [0.01 * s, h]], 5);
    lit(b, '#ffd27a');
    b.lathe([[0.03 * s, h + 0.026 * s], [0.027 * s, h + 0.055 * s], [0, h + 0.08 * s]], 7);
    b.use(STEM, { vary: 0.03, snow: 0.5 }).lathe([[0.01 * s, h - 0.012], [0.034 * s, h + 0.012 * s], [0.032 * s, h + 0.032 * s]], 7);
  });
}
/** Un banc de bois miel, courbé autour de l'axe. */
function seat(b: Builder, u: number, r: number, y: number, span = 0.05): void {
  band(b, r - 0.032, r + 0.032, y + 0.052, y + 0.07, 4, (k) => planks(b, k), u - span, u + span);
  for (const s of [-0.75, 0.75]) b.turn((u + span * s) * TAU, () => { ceramic(b); b.move(0, y, r, () => b.box(0.022, 0.054, 0.05, { bevel: 0 })); });
}
/** Une abeille de porcelaine, la jardinière : deux bandes, quatre ailes de verre, un œil qui luit ; tournée vers +z. */
function bee(b: Builder, s: number): void {
  b.size(s, s, s, () => b.pitch(Math.PI / 2, () => {
    b.use('#ffb914', { vary: 0, snow: 0.3 }).lathe([[0, -0.085], [0.045, -0.06], [0.062, -0.02]], 9);
    b.use('#4a3324', { vary: 0, snow: 0.3 }).lathe([[0.062, -0.02], [0.065, 0.004]], 9);
    b.use('#ffb914', { vary: 0, snow: 0.3 }).lathe([[0.065, 0.004], [0.06, 0.03]], 9);
    ceramic(b);
    b.lathe([[0.06, 0.03], [0.05, 0.062], [0.026, 0.084]], 9);
    lit(b, AQUA);
    b.lathe([[0.026, 0.084], [0, 0.092]], 9);
    // Couchée, son dos est du côté de -z.
    for (const q of [-1, 1]) for (const [far, l] of [[0.0, 0.13], [-0.035, 0.095]]) {
      const wing: Vec3[] = [[q * 0.02, far + 0.01, -0.058], [q * (0.02 + l * 0.75), far + 0.03, -0.1], [q * (0.02 + l), far - 0.015, -0.112], [q * (0.02 + l * 0.6), far - 0.045, -0.092]];
      b.use('#dff6f2', { glow: 1, vary: 0, snow: 0 }).face(wing).face([...wing].reverse());
    }
  }));
}
/** Une goutte de rosée. */
const dew = (b: Builder, p: Vec3, r: number): void => void b.use('#c9f5ef', { glow: 3, vary: 0, snow: 0 }).move(...p, () => b.lathe([[r, 0], [r * 0.8, r * 0.5], [0, r * 0.8]], 8));
/** Un collier en dents de scie autour d'un plancher rond, un lé sur deux à la couleur du joueur. */
function ruff(b: Builder, r: number, h: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const [p, m, q] = [k / n, (k + 0.5) / n, (k + 1) / n];
    const paint = (): void => (k % 2 ? cream(b, 0) : team(b, 0));
    paint();
    b.face([polar(p, r, 0), polar(q, r, 0), polar(q, r + 0.012, h), polar(p, r + 0.012, h)]);
    paint();
    b.face([polar(p, r, 0), polar(m, r + 0.006, -h * 1.1), polar(q, r, 0)]).face([polar(q, r - 0.004, 0), polar(m, r, -h * 1.1), polar(p, r - 0.004, 0)]);
    paint();
    b.face([polar(q, r - 0.008, 0), polar(p, r - 0.008, 0), polar(p, r, h), polar(q, r, h)], 0.9);
  }
  gild(b);
  b.tube(seq(n).map((u) => polar(u, r + 0.006, h)), 0.008, 4);
}
/** Un parasol rayé, bombé, un lambrequin en pointes ; `h` la hauteur de son bord. */
function parasol(b: Builder, h: number, r: number): void {
  b.use(HONEY, { vary: 0.02, snow: 0.2 }).lathe([[0.011, 0], [0.009, h + 0.08]], 5);
  const n = 10;
  for (let k = 0; k < n; k++) {
    const [p, m, q] = [k / n, (k + 0.5) / n, (k + 1) / n];
    const paint = (): void => (k % 2 ? cream(b, 0) : team(b, 0));
    paint();
    b.face([polar(p, r, h), polar(q, r, h), polar(q, r * 0.55, h + 0.075), polar(p, r * 0.55, h + 0.075)]);
    paint();
    b.face([polar(p, r * 0.55, h + 0.075), polar(q, r * 0.55, h + 0.075), [0, h + 0.105, 0]]);
    paint();
    b.face([polar(q, r, h - 0.003), polar(p, r, h - 0.003), [0, h + 0.095, 0]], 0.8);
    paint();
    b.face([polar(p, r, h), polar(m, r + 0.004, h - 0.04), polar(q, r, h)]).face([polar(q, r, h), polar(m, r + 0.004, h - 0.04), polar(p, r, h)], 0.85);
  }
  gild(b);
  b.move(0, h + 0.1, 0, () => b.lathe([[0.018, 0], [0.014, 0.018], [0, 0.04]], 6));
}
/** Une corbeille pleine. */
function hamper(b: Builder, x: number, y: number, z: number, s: number, fill: string): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#d6a45c', { vary: 0.04, snow: 0.3 }).lathe([[0.06, 0], [0.088, 0.045], [0.094, 0.08], [0.08, 0.08], [0.075, 0.062], [0, 0.062]], 9, { smooth: false });
    for (let k = 0; k < 6; k++) b.use(fill, { vary: 0.12, snow: 0.3 }).move(...polar(k / 5, k < 5 ? 0.045 : 0, k < 5 ? 0.082 : 0.108), () => b.ball(0.034, 0.028, 0.034, { detail: 0 }));
  }));
}
/** Un pot de miel, son couvercle d'or. */
function pot(b: Builder, x: number, z: number, s: number, color: string): void {
  b.move(x, 0, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.03, snow: 0.3 }).lathe([[0.045, 0], [0.066, 0.04], [0.06, 0.09], [0.04, 0.11]], 10);
    gild(b);
    b.lathe([[0.046, 0.106], [0.046, 0.122], [0.012, 0.132], [0.014, 0.15], [0, 0.156]], 8);
  }));
}
/** Une ruche de céramique, en bourrelets, sa petite porte. */
function hive(b: Builder, s: number): void {
  b.size(s, s, s, () => {
    honey(b);
    b.lathe([[0.1, 0], [0.1, 0.02], [0, 0.022]], 10);
    b.use('#ffc94a', { vary: 0.02, snow: 0.7 }).lathe([[0.075, 0.02], [0.095, 0.04], [0.08, 0.062], [0.092, 0.08], [0.072, 0.104], [0.078, 0.12], [0.05, 0.145], [0.05, 0.156], [0, 0.178]], 10);
    b.use('#4a3324', { vary: 0, snow: 0 }).move(0, 0.034, 0.09, () => b.face(disc(0.02, 0.1, 7).map(([x, y]): Vec3 => [x, y, 0.006])));
  });
}
/** La maison du jardinier, sur sa feuille : une coque ronde, un collier de tuiles, une cheminée en bouton. */
function cabin(b: Builder, face: number): void {
  planks(b, 1);
  b.lathe([[0.31, 0], [0.31, 0.016], [0, 0.018]], 18);
  b.turn(face, () => {
    ceramic(b);
    b.lathe([[0.2, 0.012], [0.215, 0.09], [0.205, 0.18], [0.17, 0.27], [0.11, 0.34], [0.05, 0.37]], 18);
    for (let k = 0; k < 14; k++) for (const [r, r0, y0, r1, y1] of [[0, 0.219, 0.17, 0.175, 0.284], [1, 0.183, 0.27, 0.112, 0.354]]) {
      const [p, m, q] = [0, 0.5, 1].map((f) => (k + f + r / 2) / 14);
      if ((k + r) % 2) cream(b, 0); else team(b, 0);
      b.face([polar(p, r0, y0), polar(m, r0 + 0.006, y0 - 0.026), polar(q, r0, y0), polar(q, r1, y1), polar(p, r1, y1)]);
    }
    gild(b);
    b.lathe([[0.112, 0.348], [0.116, 0.358], [0.1, 0.364]], 14);
    b.use(AQUA, { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.1, 0.358], [0.07, 0.386], [0, 0.4]], 12);
    b.move(0, 0.016, 0.185, () => roundDoor(b, 0.085, { frame: HONEY, sill: HONEY, deep: 0.03, step: 0.07 }));
    for (const u of [0.2, 0.36, 0.64, 0.8]) b.turn(u * TAU, () => b.move(0, 0.11, 0.212, () => porthole(b, 0.04)));
    b.move(-0.11, 0.26, -0.08, () => { ceramic(b); b.lathe([[0.026, 0], [0.022, 0.12], [0.034, 0.14], [0.02, 0.15]], 7); });
  });
  for (const [u, s] of [[0.62, 0.05], [0.8, 0.042], [0.36, 0.045]]) shrub(b, ...polar(u, 0.265, 0.05), s, 6, HEDGES[0][0], HEDGES[0][1]);
}
/** Un hublot cerclé de bois, chaud, face à +z. */
const porthole = (b: Builder, r: number): void => void b.pitch(Math.PI / 2, () => {
  b.use(HONEY, { vary: 0.02, snow: 0.2 }).lathe([[r, -0.016], [r, r * 0.18], [r * 0.76, r * 0.2]], 11);
  b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).lathe([[r * 0.78, r * 0.14], [0, r * 0.2]], 11);
});
/** Une bannière étroite, pendue en y = 0, la pointe en bas. */
function banner(b: Builder, w: number, h: number): void {
  const at = (x: number, f: number): Vec3 => [x * w * 0.5, -h * f, Math.sin(f * 5) * 0.012];
  const rows: ReadonlyArray<readonly [number, number, boolean]> = [[0, 0.3, true], [0.3, 0.42, false], [0.42, 0.8, true]];
  for (const [f0, f1, own] of rows) for (const back of [false, true]) { const quad = [at(-1, f1), at(1, f1), at(1, f0), at(-1, f0)]; if (own) team(b, 0.01); else cream(b, 0.01); b.face(back ? [...quad].reverse() : quad); }
  for (const back of [false, true]) { const tri = [at(-1, 0.8), at(0, 1.05), at(1, 0.8)]; team(b, 0.01); b.face(back ? [...tri].reverse() : tri); }
  gild(b);
  b.tube([[-w * 0.6, 0.004, 0], [w * 0.6, 0.004, 0]], 0.01, 5);
}
/** L'arrosoir sur trois roues : une cuve ronde, son col, sa pomme, l'eau qui luit ; tourné vers +z. */
function waterer(b: Builder): void {
  for (const [x, z] of [[-0.06, 0.03], [0.06, 0.03], [0, -0.07]]) b.use('#6a4d38', { vary: 0, snow: 0.1 }).move(x, 0.026, z, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.012], [0.026, -0.012], [0.026, 0.012], [0, 0.012]], 8)));
  ceramic(b);
  b.move(0, 0.03, 0, () => b.lathe([[0.03, 0], [0.074, 0.03], [0.08, 0.075], [0.06, 0.115]], 12));
  team(b, 0);
  b.move(0, 0.03, 0, () => b.lathe([[0.0815, 0.05], [0.084, 0.06], [0.0825, 0.075]], 12));
  b.use('#7fdcd6', { glow: 3, vary: 0, snow: 0 }).move(0, 0.03, 0, () => b.lathe([[0.056, 0.108], [0, 0.11]], 10));
  honey(b);
  b.tube([[0, 0.075, 0.07], [0, 0.12, 0.14], [0, 0.17, 0.165]], [0.018, 0.013, 0.011], 6);
  gild(b);
  b.move(0, 0.17, 0.165, () => b.pitch(0.9, () => b.lathe([[0.01, 0], [0.028, 0.02], [0, 0.026]], 8)));
  b.tube([[0, 0.13, -0.055], [0, 0.2, -0.04], [0, 0.2, 0.02], [0, 0.14, 0.05]], 0.008, 4);
}

/** Le sol : la pelouse, deux murets de céramique, un jardin en rond, les marches et leur tapis. */
const hill: Draw = (b) => {
  const n = 32;
  const rows: ReadonlyArray<readonly [number, number, string]> = [[1.3, -0.35, SOIL], [1.315, -0.03, '#7f9a45'], [1.24, 0.02, '#93b852'], [1.13, 0.028, '#a3c65c'], [1.12, 0.036, PAVING], [0.97, 0.04, mix(PAVING, '#ffffff', 0.2)]];
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) b.use(rows[r][2], { vary: 0.02, snow: 0.9 }).face([polar(k / n, rows[r - 1][0], rows[r - 1][1]), polar((k + 1) / n, rows[r - 1][0], rows[r - 1][1]), polar((k + 1) / n, rows[r][0], rows[r][1]), polar(k / n, rows[r][0], rows[r][1])]);
  ceramic(b);
  b.lathe([[0.99, -0.1], [0.98, 0.16], [0.965, 0.18], [0.93, 0.18], [0.92, 0.155]], n);
  b.use('#86ad49', { vary: 0.02, snow: 0.9 }).lathe([[0.925, 0.158], [0.72, 0.225]], n);
  ceramic(b);
  b.lathe([[0.74, 0.1], [0.72, 0.43], [0.705, MOUND], [0.665, MOUND], [0.655, 0.445]], n);
  gild(b);
  b.lathe([[0.985, 0.12], [0.997, 0.128], [0.98, 0.136]], n).lathe([[0.72, 0.385], [0.735, 0.393], [0.718, 0.401]], n);
  for (let k = 0; k < 22; k++) { planks(b, k); b.face([polar(k / 22, 0.66, 0.447), polar((k + 1) / 22, 0.66, 0.447), polar((k + 1) / 22, 0.3, 0.452), polar(k / 22, 0.3, 0.452)]); }
  // Six marches entre deux joues de céramique, un tapis à la couleur du joueur.
  for (let k = 0; k < 6; k++) {
    const [z, top] = [1.19 - k * 0.09, 0.09 + k * 0.074];
    planks(b, k);
    b.move(0, top - 0.09, z, () => b.box(0.52, 0.09, 0.094, { bevel: 0 }));
    team(b, 0);
    b.face([[-0.1, top + 0.004, z + 0.05], [0.1, top + 0.004, z + 0.05], [0.1, top + 0.004, z - 0.045], [-0.1, top + 0.004, z - 0.045]]).face([[-0.1, top - 0.074, z + 0.05], [0.1, top - 0.074, z + 0.05], [0.1, top + 0.004, z + 0.05], [-0.1, top + 0.004, z + 0.05]], 0.92);
  }
  for (const s of [-1, 1]) {
    ceramic(b);
    b.move(s * 0.29, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[0.66, -0.05], [1.27, -0.05], [1.27, 0.1], [1.22, 0.14], [0.72, 0.52], [0.66, 0.52]], 0.06)));
    budlight(b, [s * 0.29, 0.1, 1.235], 0.2, 1.1);
    budlight(b, [s * 0.29, 0.5, 0.69], 0.14);
  }
};
/** Où passe un brin de la tresse, à `f` de sa hauteur ; `way` dit son sens. Le premier croisement passe au-dessus de la porte. */
const strand = (i: number, way: number, f: number): Vec3 => {
  const [y, turn] = [lerp(MOUND - 0.05, BLOOM - 0.32, f), f ** 1.3];
  return polar(1 / 6 + i / 3 + way * turn, girth(y) + way * 0.05 * Math.cos(Math.PI * 6 * turn), y);
};
/** Où s'arrête la tresse quand on la tisse encore. */
const LOOM = 0.42;
/** La tresse : trois brins verts, trois brins de céramique qui passent dessus, dessous, et la sève qui luit entre eux. */
const plait = (b: Builder, to = 1): void => {
  lit(b, '#ffc25c');
  const crown = lerp(0.95, BLOOM - 0.4, to);
  b.lathe([[0.1, 0.95], [0.08, 1.5], [0.08, crown], [0, crown + 0.09]], 9);
  const steps = Math.round(32 * to);
  for (let i = 0; i < 3; i++) {
    b.use(STEM, { vary: 0.03, snow: 0.3 });
    limb(b, seq(steps).map((f) => strand(i, 1, f * to)), seq(steps).map((f) => 0.095 - 0.02 * Math.sin(f * to * Math.PI)), 6, [1, 0, 0]);
    ceramic(b);
    limb(b, seq(steps).map((f) => strand(i, -1, f * to)), seq(steps).map((f) => 0.082 - 0.016 * Math.sin(f * to * Math.PI)), 6, [1, 0, 0]);
  }
};
/** Une feuille, ses nervures d'or, le bras qui la porte. */
const terrace = (b: Builder, o: Blade): void => void b.turn(o.u * TAU, () => {
  const skin = leafSkin(o);
  shell(b, skin, 8, 8, 0.035, (i, j) => b.use(mix(LEAF[0], LEAF[1], 0.2 + 0.06 * j + (i % 2 ? 0.14 : 0)), { vary: 0.03, snow: 0.8 }), () => b.use(SPROUT, { vary: 0.02, snow: 0 }), () => gild(b));
  b.use('#d9ec9a', { vary: 0.02, snow: 0.7 });
  b.tube(seq(6).map((v) => over(skin, 0.5, v * 0.97, 0.004)), [0.018, 0.016, 0.014, 0.012, 0.01, 0.007, 0.003], 4);
  for (const s of [-1, 1]) for (const v of [0.16, 0.36, 0.56, 0.74]) b.tube([over(skin, 0.5, v, 0.003), over(skin, 0.5 + s * 0.2, v + 0.09, 0.004), over(skin, 0.5 + s * 0.4, v + 0.16, 0.004)], [0.012, 0.009, 0.003], 3);
  b.use(STEM, { vary: 0.03, snow: 0.2 }).tube([[0, o.y - 0.46, 0.16], [0, o.y - 0.24, 0.32], [0, o.y - 0.06, 0.6], [0, o.y - 0.01, 0.8]], [0.065, 0.055, 0.036, 0.012], 6);
  // Des grains de lumière le long du bord.
  lit(b, '#ffd27a');
  for (const s of [0.02, 0.98]) for (const v of [0.24, 0.42, 0.6]) b.move(...over(skin, s, v, 0.012), () => b.lathe([[0.016, 0], [0, 0.026]], 5));
});

const PETALS = 17;
const [FRONT, BACK] = [ray({ r0: 0.6, long: 0.74, wide: 0.41, rise: 0.33, droop: 0.12 }), ray({ r0: 0.58, long: 0.86, wide: 0.4, y: -0.05, rise: 0.21, droop: 0.12 })];
/** Un grand pétale d'or, son pli orange. */
const golden = (b: Builder): void => {
  const rim = (): void => void b.use('#f2ab2e', { vary: 0, snow: 0.3 });
  shell(b, FRONT, 4, 6, 0.02, (i, j) => sunny(b, 0.14 + j * 0.15 + (i === 1 || i === 2 ? 0 : 0.06)), (_, j) => b.use(mix(HONEY, '#e9a23a', j / 6), { vary: 0.03, snow: 0 }), rim);
  const [a, m, c] = [0.06, 0.38, 0.72].map((v) => over(FRONT, 0.5, v, 0.004));
  b.use('#f08a12', { vary: 0.04, snow: 0.3 }).face([a, [m[0] - 0.012, m[1], m[2]], c, [m[0] + 0.012, m[1], m[2]]].reverse() as Vec3[]);
};
/** Un pétale du rang de derrière : d'or, ou à la couleur du joueur. */
const under = (b: Builder, own: boolean): void => shell(b, BACK, 2, 5, 0.02, (_, j) => (!own || j < 1 ? sunny(b, 0.1 + j * 0.12) : dyed(b)), (_, j) => (!own || j < 2 ? honey(b) : dyed(b)), () => b.use('#f2ab2e', { vary: 0, snow: 0.3 }));
/** Le calice et ses sépales. */
const calyx = (b: Builder): void => {
  b.use(STEM, { vary: 0.03, snow: 0.3 }).lathe([[0.24, -0.5], [0.33, -0.36], [0.54, -0.18], [0.67, -0.06]], 24);
  const sepal = ray({ r0: 0.42, long: 0.5, wide: 0.26, y: -0.24, rise: 0.12, droop: 0.2, cup: 0 });
  for (let k = 0; k < 11; k++) b.turn(((k + 0.25) / 11) * TAU, () => shell(b, sepal, 2, 4, 0.016, (_, j) => b.use(mix(LEAF[0], LEAF[1], j * 0.2), { vary: 0.03, snow: 0.5 }), (_, j) => b.use(mix(STEM, LEAF[1], j * 0.2), { vary: 0.03, snow: 0 })));
};
/** Le disque : le belvédère et sa lisse, les graines en spirale, la coupe où mûrit le soleil. */
const seeds = (b: Builder, to = 160): void => {
  band(b, 0.6, 0.7, 0.03, 0.055, 34, (k) => planks(b, k));
  gild(b);
  b.tube(seq(34).map((u) => polar(u, 0.605, 0.12)), 0.007, 3);
  for (let k = 0; k < PETALS; k++) b.tube([polar((k + 0.5) / PETALS, 0.605, 0.05), polar((k + 0.5) / PETALS, 0.605, 0.12)], 0.006, 3);
  b.use('#7c4417', { vary: 0.02, snow: 0.2 }).lathe([[0.61, 0.02], [0.56, 0.06], [0.42, 0.09], [0.24, 0.06]], 26);
  for (const [r1, r0, tone] of [[0.21, 0.16, '#d96400'], [0.16, 0.1, '#f58a00'], [0.1, 0, '#ffb81f']] as const) b.use(tone, { glow: 2, vary: 0, snow: 0 }).lathe([[r1, 0.014 + r1 * 0.12], [r0, 0.014 + r0 * 0.12]], 20);
  honey(b);
  b.lathe([[0.25, 0.05], [0.24, 0.085], [0.215, 0.085], [0.205, 0.03]], 20);
  for (let k = 24; k < to; k++) {
    const r = 0.575 * Math.sqrt(k / 160) + 0.02;
    const s = 0.022 + r * 0.022;
    const y = 0.052 + 0.036 * Math.sin(((r - 0.2) / 0.42) * Math.PI);
    b.use(mix('#ffb52e', '#6d3a16', smoothstep(0.26, 0.56, r)), { vary: 0.1, snow: 0.2 }).move(...polar(k * 0.381966, r, y), () => b.turn(k * 0.381966 * TAU, () => {
      for (let q = 0; q < 4; q++) b.turn((q * TAU) / 4, () => b.face([[-s * 0.72, 0, s * 0.72], [s * 0.72, 0, s * 0.72], [0, s * 1.15, 0]]));
    }));
  }
};
/** La salle au pied de la tige : une porte ronde sous une paupière, des hublots chauds. */
const parlour: Draw = (b) => {
  ceramic(b);
  b.lathe([[0.36, 0.44], [0.405, 0.56], [0.395, 0.8], [0.3, 1.02], [0.12, 1.2]], 22);
  const brow: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.04; const r = lerp(0.25, 0.2, v); return [-Math.sin(a) * r, MOUND + 0.02 + Math.cos(a) * (r + 0.1), lerp(0.6, 0.33, v) - Math.cos(a) * 0.02 * (1 - v)]; };
  shell(b, brow, 10, 2, 0.022, (_, j) => (j ? ceramic(b) : team(b, 0)), () => honey(b), () => gild(b));
  b.move(0, MOUND, 0.375, () => roundDoor(b, 0.155, { frame: HONEY, sill: HONEY, deep: 0.05, leaf: () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
    plate(b, disc(0.143, 0.14), 0.008);
    gild(b);
    b.move(0, 0.066, 0.008, () => plate(b, disc(0.062, 0, 14), 0.006));
    b.use('#ffc338', { glow: 2, vary: 0, snow: 0 }).move(0, 0.078, 0.0155, () => b.face(disc(0.05, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
  } }));
  for (const u of [0.33, 0.5, 0.67]) b.turn(u * TAU, () => b.move(0, 0.7, 0.4, () => porthole(b, 0.082)));
};

const heliante: Craft = {
  seed: 6101,
  base: hill,
  walls: (b) => {
    plait(b);
    parlour(b);
    for (const o of TERRACES) terrace(b, o);
    // L'escalier fait le tour de la tige, de feuille en feuille.
    flight(b, -0.1, MOUND, -0.585, 1.0);
    flight(b, 0.4, 1.0, 0.565, 1.47);
    flight(b, 0.835, 1.47, 0.99, 1.95);
    flight(b, 0.26, 1.95, 0.385, 2.26);
    flight(b, 0.64, 2.26, 0.86, 2.7);
  },
  roof: (b) => {
    // Sous la fleur, une galerie et son collier.
    planks(b, 0);
    b.lathe([[0.26, 2.66], [0.44, 2.7], [0.44, 2.722], [0.24, 2.726]], 22);
    b.move(0, 2.7, 0, () => ruff(b, 0.445, 0.05, 18));
    flower(b, () => {
      calyx(b);
      for (let k = 0; k < PETALS; k++) {
        b.turn((k / PETALS) * TAU, () => golden(b));
        b.turn(((k + 0.5) / PETALS) * TAU, () => under(b, k % 2 === 0));
      }
      seeds(b);
      // La rosée sur les pétales, et deux abeilles au travail.
      for (const [k, v, x] of [[1, 0.5, 0.42], [4, 0.62, 0.6], [7, 0.4, 0.5], [10, 0.66, 0.44], [13, 0.5, 0.58], [16, 0.7, 0.5]]) b.turn((k / PETALS) * TAU, () => dew(b, over(FRONT, x, v, 0.008), 0.026 + (k % 3) * 0.006));
      b.move(...polar(0.09, 0.96, 0.4), () => b.turn(-2.2, () => bee(b, 1.15)));
      b.move(...polar(0.66, 0.655, 0.115), () => b.turn(1.1, () => bee(b, 0.95)));
    });
  },
  trade: (b) => {
    const [tea, home, pond, grove] = TERRACES;
    // À droite, le salon : un parasol rayé, une table ronde, trois poufs.
    onLeaf(b, tea, 0.5, () => {
      planks(b, 0);
      b.lathe([[0.27, 0], [0.27, 0.018], [0, 0.02]], 18);
      gild(b);
      b.lathe([[0.27, 0.004], [0.28, 0.012], [0.27, 0.02]], 18);
      parasol(b, 0.44, 0.25);
      ceramic(b);
      b.lathe([[0.05, 0.02], [0.02, 0.03], [0.018, 0.1], [0.085, 0.112], [0.085, 0.122], [0, 0.124]], 12);
      for (const [a, c] of [[0.1, 0], [0.45, 1], [0.78, 0]]) b.move(...polar(a, 0.175, 0.018), () => { if (c) cream(b, 0); else team(b, 0); b.lathe([[0.034, 0], [0.044, 0.024], [0.036, 0.048], [0, 0.052]], 8); });
      hamper(b, 0.035, 0.123, 0.01, 0.35, '#ffb52e');
    });
    // À gauche, la maison du jardinier.
    onLeaf(b, home, 0.47, () => cabin(b, -home.u * TAU));
    // Devant, le bassin de rosée : il déborde à la pointe et tombe dans la vasque du jardin.
    onLeaf(b, pond, 0.45, () => {
      b.size(1, 1, 1.35, () => {
        ceramic(b);
        b.lathe([[0.2, 0], [0.205, 0.04], [0.19, 0.05], [0.175, 0.046], [0.17, 0.03]], 18);
        b.use('#7fdcd6', { glow: 3, vary: 0, snow: 0 }).lathe([[0.175, 0.034], [0, 0.036]], 16);
      });
      for (const [x, z, r] of [[-0.07, -0.1, 0.05], [0.06, -0.02, 0.04], [-0.03, 0.09, 0.045]]) b.use(LEAF[0], { vary: 0.06, snow: 0.5 }).move(x, 0.038, z, () => b.lathe([[r, 0], [r * 0.9, 0.006], [0, 0.004]], 7));
      blooms(b, 1, () => [-0.07, 0.057, -0.1], 0.024, ['#ffd3e0']);
    });
    b.turn(pond.u * TAU, () => {
      const skin = leafSkin(pond);
      const [lip, tip] = [over(skin, 0.5, 0.74, 0.02), over(skin, 0.5, 0.985, 0.014)];
      const path: Vec3[] = [lip, tip, [0, tip[1] - 0.08, tip[2] + 0.035], [0, tip[1] - 0.5, tip[2] + 0.055], [0, 0.24, tip[2] + 0.06]];
      for (const [x, w, z, tone] of [[0, 0.036, 0, '#8fe2dc'], [-0.018, 0.013, 0.012, '#dcfbf7'], [0.02, 0.008, 0.014, '#c4f4ee']] as const) path.slice(1).forEach((q, k) => {
        const p = path[k];
        const [w0, w1] = [w * (1 + k * 0.22), w * (1 + (k + 1) * 0.22)];
        const quad: Vec3[] = [[x - w1, q[1], q[2] + z], [x + w1, q[1], q[2] + z], [x + w0, p[1] + z * 0.4, p[2] + z], [x - w0, p[1] + z * 0.4, p[2] + z]];
        b.use(tone, { glow: 3, vary: 0, snow: 0 }).face(quad);
        if (!z) b.face([...quad].reverse());
      });
      b.move(0, 0.2, tip[2] + 0.02, () => {
        ceramic(b);
        b.lathe([[0.05, -0.2], [0.06, -0.06], [0.16, 0.0], [0.165, 0.03], [0.15, 0.036], [0.14, 0.02]], 16);
        b.use('#7fdcd6', { glow: 3, vary: 0, snow: 0 }).lathe([[0.145, 0.024], [0, 0.026]], 14);
        for (let k = 0; k < 5; k++) b.use('#f2fffd', { glow: 3, vary: 0, snow: 0 }).move(...polar(k / 5, 0.045, 0.032), () => b.ball(0.02, 0.016, 0.02, { detail: 0 }));
      });
    });
    // Derrière, le verger : un arbre rond et ses fruits, une ruche de céramique.
    onLeaf(b, grove, 0.42, () => {
      b.use(SOIL, { snow: 0.6 }).lathe([[0.15, 0], [0.13, 0.025], [0, 0.035]], 12);
      b.use('#8d6748', { vary: 0.04, snow: 0.3 }).tube([[0, 0, 0], [0.02, 0.12, 0], [0, 0.22, 0.01]], [0.026, 0.02, 0.014], 5);
      crownOf(b, [[0, 0.3, 0, 0.15], [0.09, 0.25, 0.04, 0.09]], 70, 0.075);
      blooms(b, 7, (k) => add(polar(k * 0.382, 0.12, 0.26 + (k % 3) * 0.05), [0.01, 0, 0.01]), 0.022, ['#f2583e', '#ffb52e']);
    });
    onLeaf(b, grove, 0.72, () => hive(b, 0.85), 0.03);
    // Les bannières, au bord des deux grandes feuilles.
    for (const [o, s, v] of [[tea, 1, 0.5], [home, 0, 0.52]] as const) b.turn(o.u * TAU, () => { const p = leafSkin(o)(s, v); b.move(p[0] * 0.985, p[1] - 0.05, p[2], () => b.turn(s ? -Math.PI / 2 : Math.PI / 2, () => banner(b, 0.16, 0.33))); });
  },
  decor: (b) => {
    // Le jardin en rond : des tournesols d'enfant, des coussins de fleurs.
    for (let k = 0; k < 24; k++) {
      const u = 0.085 + (k / 23) * 0.83;
      if (Math.abs(u - 0.125) < 0.045) continue;
      if (k % 3) { seedling(b, polar(u, 0.8 + (k % 2) * 0.05, 0.19), 0.17 + b.random() * 0.07, 0.1 + (b.random() - 0.5) * 0.5); continue; }
      const [low, high] = HEDGES[(k / 3) % 3];
      shrub(b, ...polar(u, 0.83, 0.235), 0.085, 12, low, high);
      blooms(b, 4, (q) => add(polar(u, 0.83, 0.295), polar(q / 4 + 0.1, 0.035)), 0.015, ['#ffffff', '#ff9fb8', '#ffe07a']);
    }
    // Les bancs, les lampes et la haie de la promenade.
    for (const u of [0.19, 0.4, 0.6, 0.81]) seat(b, u, 1.045, 0.04, 0.034);
    for (const u of [0.13, 0.295, 0.5, 0.705, 0.87]) budlight(b, polar(u, 1.05, 0.03), 0.24);
    for (let k = 0; k < 11; k++) { const u = 0.1 + (k / 10) * 0.8; tuft(b, polar(u + 0.012, 1.24, 0), 1.0); if (k % 2) shrub(b, ...polar(u - 0.02, 1.2, 0.045), 0.06, 8, HEDGES[k % 3][0], HEDGES[k % 3][1]); }
    // Au pied des marches, ce que l'on apporte : des graines, du miel.
    b.move(0.47, 0.036, 1.03, () => { hamper(b, 0, 0, 0, 0.75, '#7a4522'); hamper(b, 0.13, 0, -0.04, 0.6, '#ffb52e'); });
    b.move(-0.46, 0.036, 1.05, () => { pot(b, 0, 0, 1, '#e79a3a'); pot(b, -0.1, -0.05, 0.8, CERAMIC); });
    // L'arrosoir sur roues, qui fait sa tournée.
    b.move(...polar(0.345, 1.05, 0.036), () => b.turn(0.345 * TAU + 1.3, () => waterer(b)));
  },
};

/** Le cœur : un petit soleil au-dessus des graines, sa couronne de pétales de lumière. */
const heartOfSun = (): MeshData => {
  const b = new Builder(6102);
  b.move(0, BLOOM + 0.6, 0, () => {
    const flame = (color: string): void => void b.use(color, { glow: 2, vary: 0.02, snow: 0 });
    b.use('#ffe064', { glow: 2, vary: 0.05, snow: 0 }).ball(0.185, 0.185, 0.185, { detail: 2, flat: true });
    // Des flammèches tout autour de l'astre.
    for (let k = 0; k < 26; k++) {
      const [y, a] = [1 - ((k + 0.5) / 26) * 2, k * 2.4];
      const f = Math.sqrt(1 - y * y);
      const d: Vec3 = [Math.cos(a) * f, y, Math.sin(a) * f];
      flame(k % 2 ? '#fff3b8' : '#ffc42e');
      upright(b, [d[0] * 0.17, d[1] * 0.17, d[2] * 0.17], d, () => b.lathe([[0.034, 0], [0, k % 2 ? 0.1 : 0.07]], 4, { smooth: false }));
    }
    // Deux rangs de pétales de lumière, couchés par le mouvement comme les ailes d'un moulinet.
    const swirl = (o: Ray, lean: number): Spot => (u, v) => { const [x, y, z] = ray(o)(u, v); const a = lean * clamp(v, 0, 1) ** 1.3; return [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]; };
    const [long, short] = [swirl({ r0: 0.3, long: 0.33, wide: 0.15, y: -0.03, rise: 0.15, droop: 0.03, cup: 0.02 }, 0.5), swirl({ r0: 0.27, long: 0.2, wide: 0.09, y: -0.09, rise: 0.0, droop: 0.05, cup: 0.02 }, 0.4)];
    for (let k = 0; k < 11; k++) {
      b.turn((k / 11) * TAU, () => shell(b, long, 2, 5, 0.012, (_, j) => flame(mix('#ffc42e', '#fffbe6', clamp(j / 2.4, 0, 1))), (_, j) => flame(mix('#ffa012', '#ffeeb0', j / 4)), () => flame('#fffdf0')));
      b.turn(((k + 0.5) / 11) * TAU, () => shell(b, short, 2, 3, 0.01, () => flame('#ffb62a'), () => flame('#ff9a14'), () => flame('#ffe28a')));
    }
  });
  return b.build(0);
};

// ------------------------------------------------- le rivage : le Nautile

const NACRE = '#fbf3ee';
const BLUSHED = '#f3cdbf';
const LILAC = '#d8c9e6';
const CORAL = '#ffc2b2';
const SAND = '#ecd7a6';
const LAGOON = '#5fd0cc';
const nacre = (b: Builder, color: string = NACRE): void => void b.use(color, { vary: 0.012, snow: 0.8 });
/** Le verre des vagues, du creux (0) à la crête (1). */
const DEEP = ['#1f7f98', '#35a6b4', '#6fd0cf', '#c2f0ea'] as const;
const glassy = (b: Builder, f: number): void => { const k = clamp(f, 0, 0.999) * 3; b.use(mix(DEEP[Math.floor(k)], DEEP[Math.floor(k) + 1], k % 1), { glow: 1, vary: 0.02, snow: 0.15 }); };
const foamy = (b: Builder): void => void b.use('#f4fffd', { vary: 0.015, snow: 0.5 });
/** Une boule d'écume. */
const foam = (b: Builder, p: Vec3, r: number): void => { foamy(b); b.move(...p, () => b.lathe([[r * 0.62, -r * 0.66], [r, 0], [r * 0.7, r * 0.66], [0, r * 0.92]], r > 0.04 ? 9 : 7)); };
const pearl = (b: Builder, p: Vec3, r: number, tone = '#fff0d8'): void => { lit(b, tone); b.move(...p, () => b.lathe([[r * 0.7, -r * 0.7], [r, 0], [r * 0.72, r * 0.7], [0, r]], 9)); };
/** Une courbe souple qui passe par chaque point, en `n` pas. */
const bend = (pts: readonly Vec3[], n: number): Vec3[] => seq(n).map((f) => {
  const i = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1)));
  const k = f * (pts.length - 1) - i;
  const [a, c, d, e] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
  const on = (q: 0 | 1 | 2): number => 0.5 * (2 * c[q] + (d[q] - a[q]) * k + (2 * a[q] - 5 * c[q] + 4 * d[q] - e[q]) * k * k + (3 * c[q] - a[q] - 3 * d[q] + e[q]) * k ** 3);
  return [on(0), on(1), on(2)];
});
/** Une branche de corail qui se divise une fois. */
function coral(b: Builder, foot: Vec3, dir: Vec3, l: number, r: number, color: string = CORAL): void {
  const d = unit(dir);
  const mid = add(foot, d, l);
  const n = cross(d, Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]);
  limb(b.use(color, { vary: 0.03, snow: 0.6 }), [foot, add(foot, d, l * 0.5), mid], [r, r * 0.82, r * 0.74], 5, n);
  const spin = b.random() * TAU;
  for (const q of [0, 1, 2]) {
    const e = unit(add(d, [Math.sin(spin + (q * TAU) / 3) * 0.7, 0.2, Math.cos(spin + (q * TAU) / 3) * 0.7]));
    const tip = add(mid, e, l * (0.6 + b.random() * 0.25));
    upright(b.use(mix(color, '#ffffff', 0.2), { vary: 0.03, snow: 0.6 }), add(mid, e, -r * 0.3), tip, () => b.lathe([[r * 0.7, 0], [r * 0.5, l * 0.55], [r * 0.6, l * 0.68], [0, l * 0.78]], 5));
  }
}
const starfish = (b: Builder, p: Vec3, r: number, color: string): void => void b.use(color, { vary: 0.04, snow: 0.5 }).move(...p, () => { for (let k = 0; k < 5; k++) { const a = (q: number): Vec3 => polar((k + q) / 5, r * (q ? 0.42 : 1)); b.face([[0, r * 0.3, 0], a(-0.5), a(0)]).face([[0, r * 0.3, 0], a(0), a(0.5)], 0.93); } });
/** Une coquille Saint-Jacques à plat, la charnière vers -z ; `up` la redresse. */
function scallop(b: Builder, p: Vec3, r: number, yaw: number, color: string, up = 0): void {
  b.move(...p, () => b.turn(yaw, () => b.pitch(-up, () => {
    const at = (k: number, f: number): Vec3 => { const a = lerp(-1.2, 1.2, k / 8); return [Math.sin(a) * r * f, r * (0.34 * Math.sin(f * Math.PI * 0.85) + (k % 2 ? 0.05 : 0) * f), Math.cos(a) * r * 1.15 * f - r * 0.5]; };
    for (let k = 0; k < 8; k++) { nacre(b, (k >> 1) % 2 ? color : mix(color, '#ffffff', 0.45)); b.face([at(k, 0.08), at(k, 0.6), at(k + 1, 0.6), at(k + 1, 0.08)]).face([at(k, 0.6), at(k, 1), at(k + 1, 1), at(k + 1, 0.6)], 0.95); }
  })));
}
/** Un ruban d'algue qui ondule. */
function kelp(b: Builder, p: Vec3, h: number, w: number, lean: number): void {
  const line = seq(4).map((f): Vec3 => add(p, [Math.sin(f * 4 + lean) * 0.025, h * f, Math.cos(f * 3 + lean) * 0.02]));
  for (let k = 1; k < line.length; k++) {
    const [a, c, e, g] = [line[k - 1], line[k], w * (1 - ((k - 1) / 4) ** 2), w * (1 - (k / 4) ** 2) + 0.002];
    const quad: Vec3[] = [[a[0] - e, a[1], a[2]], [a[0] + e, a[1], a[2]], [c[0] + g, c[1], c[2]], [c[0] - g, c[1], c[2]]];
    b.use(mix('#3f8a78', '#7cc49a', k / 4), { vary: 0.05, snow: 0.2, sway: 0.02 * k }).face(quad).face([...quad].reverse(), 0.85);
  }
}
/** Un repère posé sur une surface, `z` au-dehors. */
function onto(b: Builder, skin: Spot, u: number, v: number, draw: () => void): void {
  const z = normal(skin, u, v);
  const run = sub(skin(u + 0.01, v), skin(u - 0.01, v));
  const x = unit(add(run, z, -dot(run, z)));
  const y = cross(z, x);
  const p = skin(u, v);
  b.within([x[0], y[0], z[0], p[0], x[1], y[1], z[1], p[1], x[2], y[2], z[2], p[2]], draw);
}

/** La spire : son centre, le rayon du dehors à la bouche, ce qu'elle gagne à chaque tour. La bouche s'ouvre au ciel, sur l'axe. */
const [HELM, BULK, GROW] = [[-0.725, 2.0] as const, 1.2, 2.55];
const swirl = (t: number): number => BULK * GROW ** -t;
/** Le milieu du tube et ses deux demi-largeurs, `t` tours en arrière de la bouche. Un tour recouvre à demi le précédent. */
const tube = (t: number): readonly [number, number, number] => { const [far, near] = [swirl(t), swirl(t + 1) * 0.54]; return [(far + near) / 2, (far - near) / 2, far * 0.42]; };
/** La peau de la coquille : `s` fait le tour du tube (0 au dehors, 0,25 du côté de la façade). */
const hull = (t: number, s: number, lift = 0): Vec3 => {
  const [mid, half, thick] = tube(t);
  const [c, z] = [Math.cos(s * TAU), Math.sin(s * TAU)];
  const [r, a] = [mid + (half + lift) * c, -t * TAU];
  return [HELM[0] + Math.cos(a) * r, HELM[1] + Math.sin(a) * r, (thick + lift) * Math.sign(z) * Math.abs(z) ** 0.86];
};

/** Une vague de verre : son profil court vers +x, se dresse et se brise. Le dos d'abord, puis la lèvre, puis le creux. */
const BACK_OF: readonly Flat[] = [[-1.05, -0.12], [-0.68, 0.14], [-0.36, 0.4], [-0.08, 0.68], [0.18, 0.9], [0.44, 1.0], [0.7, 0.98], [0.9, 0.85], [1.0, 0.64]];
const HOLLOW: readonly Flat[] = [[1.0, 0.64], [0.86, 0.74], [0.68, 0.79], [0.5, 0.73], [0.37, 0.58], [0.33, 0.38], [0.42, 0.18], [0.64, 0.05], [0.95, -0.12]];
interface Surf { x: number; z: number; yaw: number; long: number; high: number; half: number }
/** La peau d'une vague : `q` va d'un bout à l'autre, `t` suit le profil. La margelle retient l'eau. */
const surf = (o: Surf, line: readonly Flat[]) => (q: number, t: number): Vec3 => {
  const i = clamp(Math.floor(t), 0, line.length - 2);
  const [lx, ly] = [lerp(line[i][0], line[i + 1][0], t - i), lerp(line[i][1], line[i + 1][1], t - i)];
  const f = 1 - 0.95 * Math.abs(q) ** 2.5;
  const [x, z] = [lx * o.long * lerp(0.62, 1, f) - 0.34 * o.long * q * q, q * o.half];
  const y = ly > 0 ? ly * o.high * f : ly;
  const at: Vec3 = [o.x + Math.cos(o.yaw) * x + Math.sin(o.yaw) * z, y, o.z - Math.sin(o.yaw) * x + Math.cos(o.yaw) * z];
  const [r, knee] = [Math.hypot(at[0], at[2]), 0.86 + 0.12 * clamp(y / 0.6, 0, 1)];
  const k = r > knee ? (knee + 0.25 * Math.tanh((r - knee) / 0.25)) / r : 1;
  return [at[0] * k, y, at[2] * k];
};
const breaker = (b: Builder, o: Surf, n: number): void => {
  const at = (i: number): number => (i / n) * 2 - 1;
  // L'écume descend en doigts, un long, un court ; le verre prend le reste.
  const finger = seq(n).map((_, i) => (i % 2 ? 0.5 + b.random() * 0.3 : 2.3 + b.random() * 1.9));
  const sheet = (line: readonly Flat[], reach: number, turned: boolean, tone: (k: number) => number): void => {
    const skin = surf(o, line);
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) {
      const edge = (u: number): number => lerp(finger[i], finger[i + 1], u) * reach;
      const cell: Flat[] = [[0, k + 1], [0, k], [1, k], [1, k + 1]];
      for (const froth of [true, false]) {
        const part = cell.flatMap(([u, v], q): Flat[] => {
          const [w, x] = cell[(q + 1) % 4];
          const [d, e] = [edge(u) - v, edge(w) - x];
          const f = d / (d - e);
          return [...(d >= 0 === froth ? [[u, v] as Flat] : []), ...(d * e < 0 ? [[lerp(u, w, f), lerp(v, x, f)] as Flat] : [])];
        });
        if (part.length < 3) continue;
        const corners = part.map(([u, v]) => skin(at(i + u), turned ? 8 - v : v));
        if (froth) foamy(b); else glassy(b, tone(k));
        b.face(turned ? corners.reverse() : corners);
      }
    }
  };
  sheet(BACK_OF, 0.6, true, (k) => 0.86 - k * 0.1);
  sheet(HOLLOW, 1, false, (k) => 0.95 - k * 0.11);
  // Elle bouillonne sur la lèvre, et retombe en gouttes.
  const lipOf = surf(o, BACK_OF);
  const drops = Math.round(8 + o.half * 10);
  for (let k = 0; k < drops; k++) {
    const q = ((k + 0.5) / drops) * 1.76 - 0.88;
    const [c, r] = [lipOf(q, 7 + (k % 2) * 0.9), (0.044 + 0.036 * b.random()) * (0.45 + 0.55 * o.high) * (1 - 0.45 * q * q)];
    foam(b, c, r);
    if (k % 3 === 1) foam(b, add(c, [0.03 * b.random(), -0.1 - b.random() * 0.08, 0.03]), r * 0.5);
  }
};
const SWELLS: readonly Surf[] = [
  { x: 0.66, z: -0.04, yaw: -0.26, long: 0.62, high: 1.62, half: 0.8 },
  { x: -0.72, z: 0.4, yaw: -0.3, long: 0.42, high: 0.84, half: 0.44 },
  { x: -0.58, z: -0.5, yaw: 0.2, long: 0.56, high: 1.22, half: 0.56 },
  { x: 0.34, z: -0.84, yaw: 0.1, long: 0.4, high: 0.74, half: 0.36 },
];

/** Une voile solaire : son point d'écoute, son point d'amure, sa tête ; `bow` arrondit la chute avant, `belly` la gonfle vers l'arrière. */
interface Sail { clew: Vec3; tack: Vec3; head: Vec3; bow: number; belly: number }
const SAILS: readonly Sail[] = [
  { clew: [-0.98, 2.62, -0.62], tack: [0.62, 2.3, -0.68], head: [-0.36, 4.46, -0.72], bow: 0.3, belly: 0.26 },
  { clew: [0.4, 2.46, -0.6], tack: [1.22, 2.38, -0.28], head: [0.13, 3.8, -0.73], bow: 0.12, belly: 0.05 },
  { clew: [-1.36, 2.72, -0.18], tack: [-0.8, 2.66, -0.44], head: [-1.02, 3.56, -0.5], bow: 0.12, belly: 0.1 },
];
const sailSkin = (o: Sail): Spot => (p, w) => {
  const [u, v] = [clamp(p, 0, 1), clamp(w, 0, 1)];
  const run = unit([o.tack[0] - o.clew[0], 0, o.tack[2] - o.clew[2]]);
  const q = along(along(o.clew, o.tack, u), o.head, v * 0.985);
  const [round, fill] = [Math.sin(v * Math.PI) * o.bow * (u - 0.22), Math.sin(u * Math.PI) * Math.sin(Math.PI * (0.2 + 0.76 * v)) * o.belly];
  return [q[0] + run[0] * round + run[2] * fill, q[1] - 0.1 * o.bow * Math.sin(u * Math.PI) * (1 - v), q[2] + run[2] * round - run[0] * fill];
};
const sail = (b: Builder, o: Sail, rows = 9, hung = rows): void => {
  const [skin, part] = [sailSkin(o), hung / rows];
  const own = (j: number): boolean => j === rows - 5 || j === rows - 6;
  shell(b, (u, v) => skin(u, v * part), 5, hung, 0.014, (i, j) => (own(j) ? team(b, 0) : b.use((i + j) % 2 ? '#2f7591' : '#3b87a2', { glow: 1, vary: 0.03, snow: 0.3 })), (_, j) => (own(j) ? team(b, 0) : nacre(b, j % 2 ? LILAC : NACRE)), () => gild(b));
  gild(b);
  // Ce qui n'est pas hissé reste en fil d'or.
  if (hung < rows) wire(b, skin, [0, 0.5, 1], [0.6, 0.78], 0.01, part);
  else for (const j of [1, rows - 6, rows - 4, rows - 2]) b.tube(seq(5).map((u) => over(skin, u, j / rows, 0.004)), 0.009, 3);
};

const [MOUTH, HALF, THICK] = tube(0);
/** Où est le pont : sa hauteur, l'eau du bassin au milieu. */
const DECK = HELM[1] + 0.11;
/** La bouche, évasée, plus haute à la proue ; `u` en tours, 0 vers la façade, 0,25 à la proue. */
const lip: Spot = (u, v) => {
  const [a, w] = [u * TAU, clamp(v, 0, 1)];
  const bow = 0.5 + 0.5 * Math.sin(a);
  const f = 1 + 0.17 * w ** 1.7;
  const z = Math.cos(a);
  return [HELM[0] + MOUTH + Math.sin(a) * HALF * f + 0.1 * bow * w * w, HELM[1] + 0.05 + (0.1 + 0.24 * bow * bow) * w, Math.sign(z) * Math.abs(z) ** 0.86 * THICK * f];
};

/** Le sol : la grève, la margelle de nacre, le lagon et ses rides, la jetée en éventail. */
const reef: Draw = (b) => {
  const n = 32;
  const rows: ReadonlyArray<readonly [number, number, string]> = [[1.3, -0.35, '#a98d5e'], [1.315, -0.03, '#c9ab72'], [1.26, 0.022, SAND], [1.19, 0.034, '#f6e8c4']];
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) b.use(rows[r][2], { vary: 0.02, snow: 0.8 }).face([polar(k / n, rows[r - 1][0], rows[r - 1][1]), polar((k + 1) / n, rows[r - 1][0], rows[r - 1][1]), polar((k + 1) / n, rows[r][0], rows[r][1]), polar(k / n, rows[r][0], rows[r][1])]);
  nacre(b, '#f6e4da');
  b.lathe([[1.21, 0.0], [1.21, 0.075], [1.19, 0.1], [1.15, 0.1], [1.13, 0.04]], n);
  gild(b);
  b.lathe([[1.155, 0.098], [1.147, 0.107], [1.139, 0.098]], n);
  for (const [r1, r0, tone] of [[1.14, 0.98, '#8ce3da'], [0.98, 0.76, LAGOON], [0.76, 0.4, '#3fbcc0']] as const) b.use(tone, { glow: 3, vary: 0, snow: 0 }).lathe([[r1, 0.085], [r0, 0.085]], n);
  // Des rides d'écume, en arcs brisés.
  for (let k = 0; k < 26; k++) {
    const [u, r, w] = [k * 0.382 + 0.05, 0.66 + ((k * 0.62) % 1) * 0.44, 0.018 + b.random() * 0.02];
    foamy(b);
    for (const q of [0, 1]) b.face([polar(u + (q - 1) * w, r + 0.006, 0.091), polar(u + q * w, r + 0.006, 0.091), polar(u + q * w, r - 0.006, 0.091), polar(u + (q - 1) * w, r - 0.006, 0.091)]);
  }
};
/** La jetée : cinq marches de nacre qui s'évasent, bordées de perles. */
const pier: Draw = (b) => {
  for (let k = 0; k < 5; k++) {
    const [z, top, half] = [1.17 - k * 0.135, 0.11 + k * 0.047, 0.34 - k * 0.022];
    const line: Flat[] = [[-half, z - 0.1], [-half * 1.03, z + 0.05], [-half * 0.55, z + 0.085], [0, z + 0.098], [half * 0.55, z + 0.085], [half * 1.03, z + 0.05], [half, z - 0.1]];
    nacre(b, k % 2 ? '#f9ddcf' : NACRE);
    b.face(line.map(([x, d]): Vec3 => [x, top, d]));
    b.use('#e9c3b2', { vary: 0.02, snow: 0.2 });
    line.slice(1).forEach(([x, d], q) => b.face([[line[q][0], top - 0.12, line[q][1]], [x, top - 0.12, d], [x, top, d], [line[q][0], top, line[q][1]]]));
    // Le tapis, à la couleur du joueur, descend les marches.
    const hem: Flat[] = [[-0.095, z + 0.097], [0, z + 0.104], [0.095, z + 0.097]];
    team(b, 0);
    b.face([...hem.map(([x, d]): Vec3 => [x, top + 0.005, d]), [0.095, top + 0.005, z - 0.04], [-0.095, top + 0.005, z - 0.04]]);
    for (const q of [0, 1]) b.face([[hem[q][0], top - 0.05, hem[q][1]], [hem[q + 1][0], top - 0.05, hem[q + 1][1]], [hem[q + 1][0], top + 0.005, hem[q + 1][1]], [hem[q][0], top + 0.005, hem[q][1]]], 0.92);
  }
  for (const s of [-1, 1]) for (const [z, y] of [[1.2, 0.09], [0.82, 0.22]]) {
    coralpost(b, [s * (0.36 - (1.2 - z) * 0.12), y, z], 0.2);
  }
};
/** Une lampe : un pied de corail, une perle. */
const coralpost = (b: Builder, p: Vec3, h: number): void => {
  b.use(CORAL, { vary: 0.03, snow: 0.4 }).tube([add(p, [0, -0.08, 0]), add(p, [0.01, h * 0.5, 0]), add(p, [0, h, 0])], [0.024, 0.016, 0.013], 5);
  gild(b);
  b.move(p[0], p[1] + h - 0.012, p[2], () => b.lathe([[0.012, 0], [0.036, 0.018], [0.03, 0.026]], 8));
  pearl(b, [p[0], p[1] + h + 0.042, p[2]], 0.036);
};
/** La salle du pied : un tambour à côtes, une coupole, la porte ronde sous sa coquille. */
const grotto: Draw = (b) => {
  const ribs = 26;
  const side = (k: number, f: number): Vec3 => {
    const v = f * 6;
    const i = Math.min(5, Math.floor(v));
    const line: readonly Flat[] = [[0.53, -0.12], [0.5, 0.2], [0.47, 0.5], [0.49, 0.7], [0.42, 0.83], [0.26, 0.93], [0.02, 0.96]];
    return polar(k / ribs, lerp(line[i][0], line[i + 1][0], v - i) * (k % 2 ? 1.035 : 0.985), lerp(line[i][1], line[i + 1][1], v - i));
  };
  for (let k = 0; k < ribs; k++) for (let j = 0; j < 6; j++) {
    nacre(b, mix(NACRE, (k >> 1) % 2 ? BLUSHED : LILAC, 0.15 + (j > 2 ? 0.45 : 0)));
    b.face([side(k, j / 6), side(k + 1, j / 6), side(k + 1, (j + 1) / 6), side(k, (j + 1) / 6)]);
  }
  gild(b);
  b.lathe([[0.49, 0.69], [0.525, 0.7], [0.515, 0.722], [0.46, 0.73]], ribs);
  for (const u of [0.18, 0.82, 0.34, 0.66, 0.5]) b.turn(u * TAU, () => b.move(0, 0.5, 0.482, () => bullseye(b, 0.062, u === 0.5)));
  // Le porche : un berceau de nacre, puis une coquille ouverte en gloire autour de la porte.
  const halo: Spot = (u, v) => {
    const [a, w, fold] = [(clamp(u, 0, 1) - 0.5) * 3.3, clamp((v - 0.25) / 0.75, 0, 1), Math.round(u * 14) % 2];
    const r = 0.168 + (0.2 + (fold ? -0.012 : 0.014)) * w;
    return [Math.sin(a) * r, 0.31 + Math.cos(a) * r, 0.46 + 0.17 * Math.min(1, v * 4) - 0.1 * w + (fold ? 0.026 : 0) * Math.sin(w * 2.6)];
  };
  shell(b, halo, 14, 4, 0.02, (i, j) => nacre(b, j === 0 ? '#ffe9df' : (i >> 1) % 2 ? mix(CORAL, '#ffffff', j * 0.08) : NACRE), () => nacre(b, LILAC), () => gild(b));
  b.move(0, 0.3, 0.46, () => roundDoor(b, 0.15, { frame: GOLD, sill: NACRE, deep: 0.05, step: 0.12, leaf: () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
    plate(b, disc(0.138, 0.14), 0.008);
    nacre(b);
    b.move(0, 0.062, 0.008, () => plate(b, disc(0.062, 0, 14), 0.006));
    b.use('#a5f0ea', { glow: 2, vary: 0, snow: 0 }).move(0, 0.074, 0.0155, () => b.face(disc(0.05, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
  } }));
};
/** Un hublot cerclé d'or, face à +z : chaud, ou d'eau claire. */
const bullseye = (b: Builder, r: number, warm: boolean): void => void b.pitch(Math.PI / 2, () => {
  gild(b);
  b.lathe([[r, -r * 0.3], [r, r * 0.2], [r * 0.74, r * 0.24]], 9);
  if (warm) b.use('#ffd48a', { glow: 2, vary: 0, snow: 0 }); else b.use('#8fe6e2', { glow: 3, vary: 0, snow: 0 });
  b.lathe([[r * 0.76, r * 0.16], [0, r * 0.26]], 9);
});
/** Le ber : des bras de corail montent de la coupole et tiennent la coquille par le ventre. */
const CRADLE = [0.045, 0.135, 0.235, 0.34] as const;
const cradle: Draw = (b) => {
  for (const [k, t] of CRADLE.entries()) for (const s of [-1, 1]) {
    const [low, up] = [hull(t, 0.03 * s, 0.03), hull(t, 0.17 * s, 0.03)];
    const foot: Vec3 = [clamp(low[0] * 0.42, -0.32, 0.32), 0.76, s * (0.2 + 0.05 * (k % 2))];
    const mid: Vec3 = [lerp(foot[0], low[0], 0.62), lerp(foot[1], low[1], 0.62), s * 0.2];
    limb(b.use(k % 2 ? '#ffdccf' : CORAL, { vary: 0.02, snow: 0.4 }), bend([foot, mid, add(low, [0, -0.01, s * 0.06]), up, add(hull(t, 0.225 * s, 0.06), [0, 0.03, 0])], 10), seq(10).map((f) => lerp(0.075, 0.024, f) * (f > 0.99 ? 0.4 : 1)), 5, unit([Math.cos(t * TAU), -Math.sin(t * TAU) * 0.2, 0.05]));
    if (k % 2) coral(b, mid, [low[0] * 0.4 + 0.2 * (k - 1.5), 0.25, s], 0.085, 0.028, '#e8b4c8');
  }
};
/** La coquille, de la plaque `from` à la plaque `to` en arrière de la bouche ; `keep` choisit celles qui sont posées, `inside` montre leur envers. */
const PER = 36;
const spiral = (b: Builder, from = -1, to = Math.round(2.4 * PER), keep: (i: number, j: number) => boolean = () => true, inside = false): void => {
  const m = 16;
  for (let i = from; i < to; i++) for (let j = 0; j < m; j++) {
    const [s0, s1] = [j / m - 0.5, (j + 1) / m - 0.5];
    const mid = Math.abs((s0 + s1) / 2);
    if ((mid > 0.41 && i > 3) || !keep(i, j)) continue;
    const [t0, t1] = [i / PER, (i + 1) / PER];
    if (i > 3 && i < PER && mid < 0.34 && (i >> 1) % 2) team(b, 0);
    else nacre(b, mix(i > 7 ? '#fff3e2' : NACRE, i % 4 < 2 ? BLUSHED : LILAC, clamp(mid * 2.4 - 0.2, 0, 0.85)));
    b.face([hull(t1, s0), hull(t0, s0), hull(t0, s1), hull(t1, s1)]);
    if (inside && i < 16) { nacre(b, i % 4 < 2 ? CORAL : BLUSHED); b.face([hull(t1, s1, -0.02), hull(t0, s1, -0.02), hull(t0, s0, -0.02), hull(t1, s0, -0.02)]); }
  }
};
/** Les coutures d'or, les hublots qui suivent la spire, la rosace au milieu. */
const inlay = (b: Builder, from = 0): void => {
  const skin: Spot = (s, t) => hull(t, s);
  const [long, short] = [52 * (1 - from / 1.5), 32 * (1 - from)].map(Math.round);
  gild(b);
  for (const s of [-1, 1]) {
    limb(b, seq(long).map((f) => hull(lerp(Math.max(0.02, from), 1.52, f), 0.375 * s, 0.004)), seq(long).map((f) => 0.017 * (1 - f * 0.6) * clamp((1 - f) * 12, 0.2, 1)), 3, [0, 0, 1]);
    limb(b, seq(short).map((f) => hull(lerp(from - 0.024, 0.966, f), 0.278 * s, 0.003)), seq(short).map((f) => 0.012 * (1 - f * 0.4) * clamp((1 - f) * 8, 0.2, 1)), 3, [0, 0, 1]);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 10; k++) {
    const t = 0.035 + k * 0.077 + k * k * 0.0012;
    if (t < from) continue;
    onto(b, skin, 0.215 * s + (s < 0 ? 1 : 0), t, () => bullseye(b, 0.06 * GROW ** (-t * 0.8), k % 3 !== 1));
  }
  for (const s of [0, Math.PI]) b.move(HELM[0], HELM[1], 0, () => b.turn(s, () => b.move(0, 0, 0.075, () => b.pitch(Math.PI / 2, () => {
    gild(b);
    b.lathe([[0.16, -0.05], [0.165, 0.02], [0.13, 0.04]], 16);
    for (let k = 0; k < 8; k++) { nacre(b, k % 2 ? CORAL : '#ffe9df'); b.face([polar(k / 8, 0.132, 0.036), polar((k + 0.5) / 8, 0.138, 0.036), polar((k + 1) / 8, 0.132, 0.036), [0, 0.07, 0]]); }
    pearl(b, [0, 0.07, 0], 0.05);
  }))));
};
/** La bouche et le pont : le bassin où l'on berce la perle, son quai de planches, sa lisse. */
const mouth: Draw = (b) => {
  shell(b, lip, 28, 4, 0.03, (_, j) => (j === 2 ? team(b, 0) : nacre(b, mix(NACRE, BLUSHED, j * 0.2))), (_, j) => nacre(b, mix(CORAL, '#ffe9df', j * 0.3)), () => gild(b));
  b.move(HELM[0] + MOUTH, DECK, 0, () => b.size(HALF, 1, THICK, () => {
    for (const [r1, r0, tone] of [[0.74, 0.5, '#57c9c8'], [0.5, 0.24, '#8fe6df'], [0.24, 0, '#d9fbf6']] as const) b.use(tone, { glow: 3, vary: 0, snow: 0 }).lathe([[r1, -0.02], [r0, -0.02]], 22);
    band(b, 0.72, 1.0, -0.03, 0.01, 26, (k) => b.use(k % 2 ? '#e9cfae' : '#f4e2c8', { vary: 0.03, snow: 0.5 }));
  }));
  gild(b);
  b.tube(seq(28).map((u) => add(lip(u, 1), [0, 0.075, 0])), 0.009, 4);
  for (let k = 0; k < 14; k++) b.tube([lip(k / 14, 1), add(lip(k / 14, 1), [0, 0.075, 0])], 0.007, 3);
};
/** La proue : une grande volute d'or, sa lanterne ; à la poupe, le fanal. */
const figurehead: Draw = (b) => {
  const [cx, cy] = [0.99, 2.42];
  const scroll = seq(20).map((f): Vec3 => { const a = Math.PI + 0.55 - f * TAU * 1.3; const r = 0.215 * (1 - f) ** 0.8 + 0.035; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]; });
  const path: Vec3[] = [...bend([hull(0.11, 0, 0.005), hull(0.055, 0, 0.02), [0.62, 2.1, 0], scroll[0]], 9).slice(0, 9), ...scroll];
  b.use('#eabf5e', { glow: 1, vary: 0, snow: 0.4 });
  limb(b, path, path.map((_, k) => 0.026 + 0.036 * Math.sin(Math.min(1, k / 13) * Math.PI * 0.6) - 0.03 * clamp((k - 14) / 15, 0, 1)), 7, [0, 0, 1]);
  pearl(b, [cx, cy, 0], 0.062, '#ffe2b0');
  gild(b);
  b.tube([[1.2, 2.33, 0], [1.2, 2.21, 0]], 0.006, 3).move(1.2, 2.17, 0, () => b.lathe([[0.034, 0], [0.024, 0.03], [0, 0.045]], 8));
  pearl(b, [1.2, 2.14, 0], 0.048);
  gild(b);
  const stern = hull(0.66, 0, 0);
  b.move(...stern, () => b.roll(0.5, () => { b.lathe([[0.05, -0.03], [0.02, 0.03], [0.014, 0.12], [0.045, 0.14], [0.045, 0.15]], 8); b.move(0, 0.24, 0, () => b.lathe([[0.056, 0], [0.03, 0.03], [0, 0.07]], 8)); }));
  b.move(...stern, () => b.roll(0.5, () => pearl(b, [0, 0.195, 0], 0.046)));
};
const SPAR = '#ead9c6';
const MASTS: ReadonlyArray<readonly [Vec3, Vec3, Vec3, number]> = [
  [[-0.3, -0.12, -0.82], [-0.34, 2.2, -0.73], [-0.36, 4.42, -0.7], 0.075],
  [[-0.92, 2.32, -0.1], [-0.98, 2.95, -0.36], [-1.02, 3.62, -0.53], 0.034],
];
/** La mâture : deux espars cerclés d'or, le nid-de-pie, les haubans. */
const masts: Draw = (b) => {
  for (const [foot, mid, head, r] of MASTS) limb(b.use(SPAR, { vary: 0.02, snow: 0.5 }), [foot, mid, head], [r * 1.1, r * 0.85, r * 0.42], 8, [1, 0, 0]);
  gild(b);
  const [foot, mid, head] = MASTS[0];
  for (const [f, r] of [[0.12, 0.09], [0.52, 0.08], [0.88, 0.072]]) b.move(...along(foot, mid, f), () => b.lathe([[r, 0], [r + 0.008, 0.02], [r, 0.04]], 9));
  b.move(...along(mid, head, 0.52), () => {
    nacre(b);
    b.lathe([[0.05, -0.06], [0.13, 0.0], [0.15, 0.085], [0.13, 0.09], [0.12, 0.02], [0, 0.02]], 12);
    gild(b);
    b.lathe([[0.146, 0.08], [0.16, 0.09], [0.146, 0.1]], 12);
  });
  b.use('#c9a777', { vary: 0, snow: 0.2 });
  for (const p of [[0.62, 0.7, -0.98], [-1.0, 0.62, -0.86], [0.1, 0.35, -1.17]] as const) {
    // Le hauban passe derrière la voile, qui s'y appuie.
    const bent = along(head, p, 0.32);
    b.tube([add(head, [0, -0.02, -0.02]), [bent[0], bent[1], -1.0], p], 0.006, 3);
  }
  b.tube([[1.2, 2.38, -0.28], [1.1, 2.5, -0.03]], 0.008, 3);
  pennon_(b, head);
};
/** La flamme du grand mât. */
const pennon_ = (b: Builder, p: Vec3): void => {
  pearl(b, add(p, [0, 0.03, 0]), 0.034);
  const flag = (f: number, q: number): Vec3 => [p[0] - 0.02 - f * 0.4, p[1] - 0.01 + q * 0.052 * (1 - f) - f * 0.03, p[2] + Math.sin(f * 7) * 0.035 * f];
  for (let k = 0; k < 4; k++) for (const back of [false, true]) { const quad = [flag((k + 1) / 4, -1), flag(k / 4, -1), flag(k / 4, 1), flag((k + 1) / 4, 1)]; team(b, 0.03); b.face(back ? [...quad].reverse() : quad); }
};
/** L'eau du bassin déborde par deux entailles et rejoint les vagues. */
const SPILLS = [[0.17, 0.062, 1.16], [0.41, 0.07, 0.4]] as const;
const spill: Draw = (b) => {
  for (const [u, w, end] of SPILLS) {
    const q = lip(u, 1);
    const out = unit([q[0], 0, q[2]]);
    const side: Vec3 = [out[2], 0, -out[0]];
    const drop = q[1] - end;
    const path: Vec3[] = [add(lip(u, 0.8), [0, 0.012, 0]), add(q, [0, 0.014, 0]), ...[0.12, 0.3, 0.6, 1].map((f): Vec3 => add([q[0], q[1] - drop * f, q[2]], out, 0.13 * Math.sqrt(f)))];
    const cols = (i: number): number[] => [-1, -0.34 + 0.24 * Math.sin(i * 2.1), 0.32 + 0.2 * Math.sin(i * 1.7 + 1), 1];
    const at = (i: number, c: number): Vec3 => add(add(path[i], side, cols(i)[c] * w * (0.72 + i * 0.12)), out, c === 1 || c === 2 ? 0.016 : 0);
    for (let i = 1; i < path.length; i++) for (let c = 0; c < 3; c++) {
      const quad = [at(i, c + 1), at(i, c), at(i - 1, c), at(i - 1, c + 1)].reverse();
      b.use(c === 1 ? '#e9fffc' : i % 2 ? '#8fe3de' : '#a9ece6', { glow: 3, vary: 0, snow: 0 }).face(quad).face([...quad].reverse());
    }
    for (let k = 0; k < 7; k++) foam(b, add(path[5], polar(k / 7, w * 1.3, 0.015)), 0.034 + 0.014 * (k % 2));
  }
};
/** Un canot de nacre, l'étrave vers +z, son liston à la couleur du joueur. */
function skiff(b: Builder, s: number): void {
  b.size(s, s, s, () => {
    const at = (u: number, v: number): Vec3 => { const f = u * 2 - 1; const w = 0.5 * (1 - Math.abs(f) ** 2.4) + 0.02; const a = (v - 0.5) * Math.PI; return [Math.sin(a) * w * 0.44, 0.13 - Math.cos(a) * 0.15 + 0.09 * f * f, f * 0.5]; };
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) {
      const quad = [at(i / 7, j / 5), at((i + 1) / 7, j / 5), at((i + 1) / 7, (j + 1) / 5), at(i / 7, (j + 1) / 5)];
      if (j === 0 || j === 4) team(b, 0); else nacre(b);
      b.face([...quad].reverse());
      b.use('#e9cfae', { vary: 0.03, snow: 0.4 }).face(quad);
    }
    b.use('#c99a62', { vary: 0.04, snow: 0.5 });
    for (const z of [-0.18, 0.12]) b.move(0, 0.07, z, () => b.box(0.34, 0.025, 0.09, { bevel: 0 }));
    pearl(b, [0, 0.27, 0.47], 0.045);
  });
}
/** Le crabe de porcelaine, qui ratisse la grève : huit pattes, deux pinces, un œil qui luit ; tourné vers +z. */
function crab(b: Builder, s: number): void {
  b.size(s, s, s, () => {
    nacre(b, '#fff6ee');
    b.size(1.25, 1, 1, () => b.lathe([[0.05, 0.045], [0.078, 0.07], [0.06, 0.1], [0, 0.112]], 10));
    team(b, 0);
    b.size(1.25, 1, 1, () => b.lathe([[0.0785, 0.066], [0.081, 0.074], [0.077, 0.082]], 10));
    for (const q of [-1, 1]) {
      gild(b);
      for (let k = 0; k < 4; k++) b.tube([[q * 0.08, 0.065, 0.035 - k * 0.028], [q * 0.13, 0.085, 0.05 - k * 0.04], [q * 0.155, 0, 0.055 - k * 0.045]], [0.009, 0.008, 0.004], 3);
      b.tube([[q * 0.07, 0.07, 0.05], [q * 0.12, 0.075, 0.09], [q * 0.085, 0.075, 0.14]], [0.011, 0.01, 0.012], 4);
      b.use(CORAL, { vary: 0.02, snow: 0.3 }).move(q * 0.075, 0.075, 0.155, () => b.lathe([[0.012, -0.014], [0.028, 0], [0.012, 0.016]], 7));
      pearl(b, [q * 0.03, 0.125, 0.055], 0.015, '#a5f0ea');
    }
  });
}
/** Un goéland posé, tourné vers +z. */
function gull(b: Builder, p: Vec3, yaw: number, s = 1): void {
  b.move(...p, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#ffffff', { vary: 0.02, snow: 0.2 }).move(0, 0.06, 0, () => b.pitch(1.25, () => b.lathe([[0, -0.085], [0.03, -0.045], [0.043, 0], [0.026, 0.05], [0, 0.07]], 7)));
    b.move(0, 0.112, 0.055, () => b.lathe([[0.012, -0.03], [0.026, 0], [0, 0.026]], 7));
    b.use('#f3a93c', { vary: 0, snow: 0 }).move(0, 0.11, 0.076, () => b.pitch(1.5, () => b.lathe([[0.01, 0], [0, 0.036]], 4)));
    for (const q of [-1, 1]) { b.use('#b9c6cf', { vary: 0.02, snow: 0.3 }).face([[q * 0.03, 0.09, 0.04], [q * 0.05, 0.062, -0.01], [q * 0.018, 0.05, -0.12]]).face([[q * 0.018, 0.05, -0.12], [q * 0.05, 0.062, -0.01], [q * 0.03, 0.09, 0.04]]); b.use('#f3a93c', { vary: 0, snow: 0 }).tube([[q * 0.014, 0.03, 0.005], [q * 0.014, 0, 0.01]], 0.004, 3); }
  })));
}
/** La roue de marée : huit coquilles sur un moyeu d'or, entre deux montants de corail ; son axe suit x. */
const tidewheel = (b: Builder): void => {
  for (const s of [-1, 1]) b.use(CORAL, { vary: 0.03, snow: 0.4 }).tube([[s * 0.13, -0.1, 0.03], [s * 0.115, 0.12, 0], [s * 0.115, 0.23, 0]], [0.03, 0.022, 0.024], 6);
  gild(b);
  b.move(0, 0.22, 0, () => {
    b.tube([[-0.14, 0, 0], [0.14, 0, 0]], 0.018, 6);
    for (let k = 0; k < 8; k++) b.pitch((k * TAU) / 8 + 0.2, () => {
      gild(b);
      b.tube([[0, 0, 0], [0, 0.13, 0]], 0.008, 3);
      nacre(b, k % 2 ? CORAL : NACRE);
      const cup: Vec3[] = [[-0.07, 0.12, 0.0], [0.07, 0.12, 0.0], [0.055, 0.2, 0.03], [0, 0.215, 0.036], [-0.055, 0.2, 0.03]];
      b.face(cup).face([...cup].reverse());
    });
  });
};

const nautile: Craft = {
  seed: 6201,
  base: (b) => {
    reef(b);
    pier(b);
    for (const o of SWELLS) breaker(b, o, 12);
  },
  walls: (b) => {
    grotto(b);
    cradle(b);
    spiral(b);
    inlay(b);
    mouth(b);
  },
  roof: (b) => {
    masts(b);
    for (const o of SAILS) sail(b, o);
  },
  trade: (b) => {
    figurehead(b);
    spill(b);
    // L'échelle de coupée, de la lisse à la corniche de la salle.
    const rung = (f: number, x: number): Vec3 => [-0.3 + x, lerp(2.25, 0.7, f), 0.535 + 0.02 * Math.sin(f * Math.PI) - 0.07 * f];
    b.use('#c9a777', { vary: 0, snow: 0.2 });
    for (const x of [-0.06, 0.06]) b.tube([rung(0, x), rung(0.5, x), rung(1, x)], 0.008, 3);
    for (let k = 0; k < 12; k++) b.use(k % 2 ? '#e9cfae' : '#d9b584', { vary: 0.04, snow: 0.3 }).move(...rung((k + 0.6) / 12.4, 0), () => b.box(0.13, 0.016, 0.026, { bevel: 0, middle: true }));
    b.move(-0.42, 0.086, 0.9, () => b.turn(0.5, () => skiff(b, 0.42)));
    b.move(0.03, 0.06, -1.03, () => tidewheel(b));
  },
  decor: (b) => {
    // Le corail et les algues du lagon.
    for (const [u, r, l, tone] of [[0.1, 1.05, 0.075, CORAL], [0.4, 1.04, 0.09, '#e8b4c8'], [0.62, 1.05, 0.08, CORAL], [0.72, 1.06, 0.07, '#f7cf8e'], [0.93, 0.62, 0.06, '#e8b4c8'], [0.53, 1.0, 0.07, '#f7cf8e'], [0.845, 1.07, 0.06, CORAL]] as const) coral(b, polar(u, r, 0.03), polar(u, 0.4, 1), l, 0.026, tone);
    for (const [u, r, h] of [[0.42, 0.93, 0.3], [0.435, 0.98, 0.24], [0.58, 0.98, 0.32], [0.6, 0.94, 0.26], [0.755, 1.02, 0.24], [0.115, 0.98, 0.2]]) kelp(b, polar(u, r, 0.03), h, 0.028, u * 20);
    // Sur la margelle et la grève : des lampes, des coquilles, une étoile, le bénitier aux offrandes.
    for (const u of [0.13, 0.32, 0.45, 0.68, 0.87]) coralpost(b, polar(u, 1.18, 0.08), 0.17);
    for (const [u, r, s, tone, yaw] of [[0.06, 1.25, 0.05, BLUSHED, 0.4], [0.24, 1.26, 0.04, LILAC, 2], [0.45, 1.25, 0.05, CORAL, 3.4], [0.63, 1.26, 0.04, BLUSHED, 4], [0.92, 1.25, 0.045, LILAC, 5.6]] as const) scallop(b, polar(u, r, 0.03), s, yaw, tone);
    starfish(b, polar(0.105, 1.24, 0.03), 0.05, '#f0a35a');
    starfish(b, polar(0.78, 1.245, 0.03), 0.045, '#ea8a6e');
    b.move(0.52, 0.09, 1.02, () => b.turn(0.4, () => { scallop(b, [0, 0, 0], 0.1, 0, CORAL); scallop(b, [0, 0.03, -0.05], 0.1, 0, BLUSHED, 1.15); pearl(b, [0, 0.055, 0.02], 0.04); }));
    b.move(...polar(0.375, 1.17, 0.1), () => b.turn(0.375 * TAU + 1.5, () => crab(b, 0.8)));
    gull(b, [0.99, 2.66, 0], 1.2, 1.1);
    gull(b, polar(0.95, 1.18, 0.1), 0.6, 1.1);
  },
};

/** Le cœur : une perle de lune, ses mers pâles, et cinq voiles d'écume qui l'enlacent. */
const MOON = 2.88;
const heartOfMoon = (): MeshData => {
  const b = new Builder(6202);
  b.move(0, MOON, 0, () => {
    const R = 0.3;
    b.use('#fff4e0', { glow: 3, vary: 0, snow: 0 }).lathe(seq(11).map((f): Flat => [R * Math.sin(f * Math.PI), -R * Math.cos(f * Math.PI)]), 22);
    // Les mers et les cratères, à fleur de peau.
    const mark = (u: number, up: number, r: number, tone: string, rim: boolean): void => {
      const a = polar(u, Math.cos(up), Math.sin(up));
      upright(b.use(tone, { glow: 3, vary: 0, snow: 0 }), [0, 0, 0], a, () => {
        const cap = (q: number, lift: number): Flat => [Math.sin(q) * (R + lift), Math.cos(q) * (R + lift)];
        b.lathe([cap(r * 1.04, -0.004), cap(r, 0.004), cap(r * 0.5, 0.005), [0, R + 0.005]], 11);
        if (rim) b.use('#fffaf0', { glow: 3, vary: 0, snow: 0 }).lathe([cap(r * 1.25, -0.002), cap(r * 1.05, 0.013), cap(r * 0.82, 0.004)], 11);
      });
    };
    for (const [u, up, r, tone, rim] of [[0.02, 0.35, 0.36, '#e6d9ec', false], [0.13, 0.62, 0.24, '#f0e6ea', false], [0.9, 0.12, 0.2, '#ede3ec', false], [0.3, 0.1, 0.17, '#e6d9ec', true], [0.45, 0.55, 0.34, '#e6d9ec', false], [0.6, 0.2, 0.24, '#f0e6ea', true], [0.76, 0.6, 0.3, '#e6d9ec', false], [0.72, -0.1, 0.15, '#e6d9ec', true], [0.2, 1.05, 0.15, '#e6d9ec', true]] as const) mark(u, up, r, tone, rim);
    const veil: Spot = (u, w) => {
      const v = clamp(w, 0, 1);
      const wide = Math.sin(Math.PI * (0.1 + 0.84 * v));
      const a = v * 2.1;
      const r = 0.37 + 0.2 * v ** 0.8 + (u - 0.5) * 0.06 * wide;
      return [Math.sin(a) * r, -0.24 + 0.52 * v ** 1.25 + (u - 0.5) * 0.24 * wide + 0.02 * Math.sin(v * 9), Math.cos(a) * r];
    };
    for (let k = 0; k < 5; k++) b.turn((k / 5) * TAU, () => {
      shell(b, veil, 3, 9, 0.014, (_, j) => lit(b, mix('#8fe3e2', '#ffffff', j / 8)), (_, j) => lit(b, mix('#6fd6d6', '#f0fffd', j / 8)), () => b.use('#ffffff', { glow: 3, vary: 0, snow: 0 }));
      // Des gouttes s'échappent du bout de la voile.
      for (const [v, up, r] of [[1.0, 0.05, 0.034], [0.9, 0.17, 0.022], [0.72, 0.16, 0.018]]) { lit(b, '#e9fffc'); b.move(...add(veil(0.5, v), [0, up, 0]), () => b.lathe([[0, -r], [r * 0.8, -r * 0.55], [r, 0.1 * r], [r * 0.6, r * 0.85], [0, r * 1.2]], 8)); }
    });
  });
  return b.build(0);
};

// ------------------------------------------------------- les chantiers

/** Une piste d'échafaudage de l'âge : bois miel, lisse de céramique et de couleur, lumière dessous ; ses mâts se courbent comme des tiges. */
interface Way { y: number; r: number; wide: number; u0: number; u1: number; n: number; masts: readonly number[]; foot?: number; above?: number }
function ringway(b: Builder, o: Way): void {
  const { y, u0, u1, n, masts, foot = -0.3, above = 0.34 } = o;
  const [near, far] = [o.r - o.wide / 2, o.r + o.wide / 2];
  for (let k = 0; k < n; k++) {
    const [p, q] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)];
    planks(b, k);
    b.face([polar(p, far, y), polar(q, far, y), polar(q, near, y), polar(p, near, y)]);
    const rim = (): void => { if (k % 4 < 3) team(b, 0); else ceramic(b); };
    rim();
    b.face([polar(p, far, y - 0.03), polar(q, far, y - 0.03), polar(q, far + 0.012, y + 0.05), polar(p, far + 0.012, y + 0.05)]);
    rim();
    b.face([polar(q, far - 0.012, y), polar(p, far - 0.012, y), polar(p, far + 0.012, y + 0.05), polar(q, far + 0.012, y + 0.05)]);
    ceramic(b);
    b.face([polar(q, near, y - 0.03), polar(p, near, y - 0.03), polar(p, near, y), polar(q, near, y)]);
    lit(b, AQUA);
    b.face([polar(p, near, y - 0.03), polar(q, near, y - 0.03), polar(q, far, y - 0.03), polar(p, far, y - 0.03)]);
  }
  if (u1 - u0 < 0.99) for (const [u, s] of [[u0, 1], [u1, -1]]) { const end = [polar(u, near, y - 0.03), polar(u, far, y - 0.03), polar(u, far + 0.012, y + 0.05), polar(u, near, y)]; ceramic(b); b.face(s > 0 ? end : end.reverse()); }
  for (const u of masts) {
    const side = polar(u + 0.25, 1);
    honey(b);
    limb(b, [polar(u, far + 0.06, foot), polar(u, far + 0.045, lerp(foot, y, 0.5)), polar(u, far + 0.045, y + above * 0.5), polar(u, far - 0.03, y + above)], [0.032, 0.025, 0.021, 0.013], 5, side);
    b.tube([polar(u, far + 0.05, y - 0.05), polar(u, near + 0.02, y - 0.036)], 0.014, 4);
    lit(b);
    b.move(...polar(u, far - 0.036, y + above + 0.01), () => b.lathe([[0.018, -0.02], [0.034, 0.014], [0, 0.066]], 7));
  }
}
/** Une abeille porteuse : un galet de céramique, son collier de couleur, ce qu'elle tient au bout de ses fils de lumière. */
function porter(b: Builder, p: Vec3, yaw: number, drop: number, cargo: () => void): void {
  b.move(...p, () => b.turn(yaw, () => {
    ceramic(b);
    b.lathe([[0.03, -0.034], [0.095, 0.0], [0.062, 0.038], [0, 0.05]], 11);
    team(b, 0);
    b.lathe([[0.093, -0.006], [0.126, 0.004], [0.093, 0.016]], 11);
    lit(b);
    b.move(0, 0.01, 0.085, () => b.lathe([[0, -0.024], [0.026, 0], [0, 0.024]], 5));
    lit(b, AQUA);
    for (const s of [-1, 1]) b.tube([[s * 0.05, -0.02, 0], [s * 0.1, -drop, 0]], 0.006, 3);
    b.move(0, -drop, 0, cargo);
  }));
}
/** L'armature d'une peau à poser : ses bords, son échine, quelques lisses, en fil d'or. */
function wire(b: Builder, skin: Spot, along_: readonly number[], across: readonly number[], r = 0.011, v0 = 0): void {
  gild(b);
  for (const u of along_) b.tube(seq(6).map((f) => skin(u, lerp(v0, 0.98, f))), r, 3);
  for (const v of across) b.tube(seq(4).map((f) => skin(lerp(along_[0], along_[along_.length - 1], f), v)), r * 0.72, 3);
}
/** Des panneaux empilés, céramique et bois miel, chacun un peu de travers. */
function stack(b: Builder, n: number, w: number, d: number, tones: ReadonlyArray<(b: Builder) => void>): void {
  for (let k = 0; k < n; k++) { tones[k % tones.length](b); b.move((b.random() - 0.5) * 0.02, k * 0.034, 0, () => b.turn((b.random() - 0.5) * 0.16, () => b.box(w, 0.03, d, { bevel: 0 }))); }
}

/** Une bobine, debout : son fil est un brin de la tige. */
function bobbin(b: Builder, color: string): void {
  honey(b);
  b.lathe([[0.075, 0], [0.075, 0.018], [0.05, 0.02]], 9).lathe([[0.075, 0.152], [0.075, 0.17], [0, 0.174]], 9);
  b.use(color, { vary: 0.03, snow: 0.4 }).lathe([[0.052, 0.018], [0.064, 0.085], [0.052, 0.152]], 9);
}
/** Le râtelier des pétales : ils attendent, l'un dans l'autre, sur deux tréteaux de céramique. */
function petalrack(b: Builder, n: number): void {
  ceramic(b);
  for (const z of [-0.2, 0.16]) b.move(0, 0, z, () => b.box(0.24, 0.07, 0.045, { bevel: 0.008 }));
  b.size(0.72, 0.72, 0.72, () => { for (let k = 0; k < n; k++) b.move((b.random() - 0.5) * 0.02, 0.06 + k * 0.034, -0.97, () => { under(b, k % 2 === 0); }); });
}
/** L'Héliante au tiers : la butte, la salle, la tresse que l'on tisse sur son anneau. */
const heliantRise1: Craft = {
  seed: 6111,
  base: hill,
  walls: (b) => {
    parlour(b);
    plait(b, LOOM);
    // Chaque brin finit dans une bague d'or, d'où son fil gagne la bobine.
    for (let i = 0; i < 3; i++) for (const way of [1, -1]) {
      const [low, end] = [strand(i, way, LOOM - 0.03), strand(i, way, LOOM)];
      const u = (Math.atan2(end[0], end[2]) / TAU + 1) % 1;
      const tone = way > 0 ? STEM : CERAMIC;
      gild(b);
      upright(b, end, add(end, sub(end, low)), () => b.lathe([[0.1, -0.03], [0.1, 0.03], [0, 0.055]], 9));
      b.use(tone, { vary: 0.02, snow: 0.3 });
      limb(b, bend([end, add(polar(u + way * 0.02, 0.27), [0, end[1] + 0.2, 0]), add(polar(u + way * 0.03, 0.44), [0, 1.84, 0]), add(polar(u + way * 0.03, 0.54), [0, 1.76, 0])], 7), 0.016, 4, polar(u + 0.25, 1));
      b.move(...polar(u + way * 0.03, 0.6, 1.625), () => bobbin(b, tone));
    }
  },
  roof: (b) => {
    ringway(b, { y: 0.98, r: 0.9, wide: 0.17, u0: 0.13, u1: 0.87, n: 20, masts: [0.14, 0.26, 0.38, 0.5, 0.62, 0.74, 0.86] });
    ringway(b, { y: 1.62, r: 0.6, wide: 0.2, u0: 0, u1: 1, n: 20, masts: [0.1, 0.3, 0.5, 0.7, 0.9], foot: 0.3, above: 0.42 });
  },
  trade: (b) => {
    porter(b, polar(0.2, 1.03, 2.36), 0.2 * TAU + Math.PI / 2, 0.3, () => b.pitch(0.35, () => b.size(0.85, 0.85, 0.85, () => b.move(0, -0.23, -0.97, () => golden(b)))));
    porter(b, polar(0.8, 1.02, 1.8), 0.6, 0.24, () => b.move(0, -0.07, 0, () => stack(b, 2, 0.26, 0.17, [ceramic, honey])));
    b.move(...polar(0.17, 1.085, 0.03), () => b.turn(0.17 * TAU + Math.PI / 2, () => petalrack(b, 6)));
    b.move(...polar(0.845, 1.1, 0.03), () => b.turn(0.845 * TAU, () => stack(b, 5, 0.3, 0.2, [ceramic, honey])));
    for (const [u, tone] of [[0.4, STEM], [0.435, CERAMIC]] as const) b.move(...polar(u, 1.08, 0.036), () => bobbin(b, tone));
    b.move(...polar(0.61, 1.06, 0.036), () => b.turn(0.61 * TAU + 1.4, () => waterer(b)));
  },
  decor: (b) => {
    // Les premières graines lèvent, les autres attendent au pied des marches.
    for (let k = 0; k < 11; k++) { const u = 0.1 + (k / 10) * 0.8; if (k % 2 === 0) seedling(b, polar(u, 0.79, 0.2), 0.08 + b.random() * 0.05, b.random()); tuft(b, polar(u + 0.02, 1.24, 0), 1.0); }
    b.move(0.47, 0.036, 1.03, () => { hamper(b, 0, 0, 0, 0.75, '#7a4522'); hamper(b, 0.13, 0, -0.04, 0.6, '#ffb52e'); });
    for (const u of [0.115, 0.54, 0.895]) budlight(b, polar(u, 1.08, 0.03), 0.24);
  },
};
/** L'Héliante aux deux tiers : la tige est haute, deux feuilles portent, la moitié des pétales s'ouvre ; le reste est en fil d'or. */
const heliantRise2: Craft = {
  seed: 6121,
  base: hill,
  walls: (b) => {
    parlour(b);
    plait(b);
    for (const o of TERRACES.slice(0, 2)) terrace(b, o);
    for (const o of TERRACES.slice(2)) b.turn(o.u * TAU, () => {
      wire(b, leafSkin(o), [0.02, 0.5, 0.98], [0.2, 0.45, 0.7]);
      b.use(STEM, { vary: 0.03, snow: 0.2 }).tube([[0, o.y - 0.46, 0.16], [0, o.y - 0.24, 0.32], [0, o.y - 0.06, 0.6], [0, o.y - 0.01, 0.8]], [0.065, 0.055, 0.036, 0.012], 7);
    });
    flight(b, -0.1, MOUND, -0.585, 1.0);
    flight(b, 0.4, 1.0, 0.565, 1.47);
    flight(b, 0.835, 1.47, 0.99, 1.95);
  },
  roof: (b) => {
    planks(b, 0);
    b.lathe([[0.26, 2.66], [0.44, 2.7], [0.44, 2.722], [0.24, 2.726]], 22);
    b.move(0, 2.7, 0, () => ruff(b, 0.445, 0.05, 18));
    flower(b, () => {
      calyx(b);
      for (let k = 0; k < PETALS; k++) {
        const set = k > 5 && k < 13;
        b.turn((k / PETALS) * TAU, () => { if (set) golden(b); else wire(b, FRONT, [0, 0.5, 1], [0.5], 0.012); });
        if (k > 4 && k < 13) b.turn(((k + 0.5) / PETALS) * TAU, () => under(b, k % 2 === 0));
      }
      seeds(b, 66);
      // Le pétale suivant arrive.
      b.turn((13 / PETALS) * TAU, () => { b.move(0, 0.24, 0, () => golden(b)); porter(b, [0, 0.95, 0.97], 0, 0.44, () => {}); });
    });
    ringway(b, { y: 2.46, r: 1.06, wide: 0.17, u0: 0.15, u1: 0.85, n: 20, masts: [0.16, 0.335, 0.5, 0.635, 0.84], above: 0.3 });
  },
  trade: (b) => {
    porter(b, [0.16, 4.12, 0.1], 0.4, 0.3, () => b.move(0, -0.08, 0, () => hamper(b, 0, 0, 0, 1.1, '#7a4522')));
    onLeaf(b, TERRACES[0], 0.5, () => stack(b, 4, 0.3, 0.2, [honey, ceramic]));
    onLeaf(b, TERRACES[1], 0.45, () => { stack(b, 2, 0.2, 0.16, [ceramic]); });
    b.move(...polar(0.17, 1.085, 0.03), () => b.turn(0.17 * TAU + Math.PI / 2, () => petalrack(b, 4)));
    b.move(...polar(0.845, 1.1, 0.03), () => b.turn(0.845 * TAU, () => stack(b, 3, 0.3, 0.2, [ceramic, honey])));
  },
  decor: (b) => {
    for (let k = 0; k < 11; k++) {
      const u = 0.1 + (k / 10) * 0.8;
      if (k % 2) seedling(b, polar(u, 0.8 + (k % 2) * 0.05, 0.19), 0.12 + b.random() * 0.06, 0.1 + (b.random() - 0.5) * 0.5);
      else shrub(b, ...polar(u, 0.83, 0.235), 0.075, 10, HEDGES[k % 2][0], HEDGES[k % 2][1]);
      tuft(b, polar(u + 0.02, 1.24, 0), 1.0);
    }
    b.move(0.47, 0.036, 1.03, () => hamper(b, 0, 0, 0, 0.75, '#ffb52e'));
    for (const u of [0.115, 0.54, 0.895]) budlight(b, polar(u, 1.08, 0.03), 0.24);
  },
};

/** L'armature de la coquille, de `t0` à `t1` : des couples d'or, des lisses qui les relient. */
function ribs(b: Builder, t0: number, t1: number, n: number, rows: readonly number[]): void {
  gild(b);
  for (const f of seq(n)) {
    const t = lerp(t0, t1, f);
    limb(b, seq(13).map((s) => hull(t, s, -0.03)), 0.016, 3, [Math.sin(t * TAU), Math.cos(t * TAU), 0]);
  }
  for (const s of rows) limb(b, seq(n * 2).map((f) => hull(lerp(t0, t1, f), s, -0.028)), 0.013, 3, [0, 0, 1]);
}
/** Un panneau de nacre bombé, son bord d'or ; suspendu, il attend sa place dans la spire. */
const pane = (b: Builder, w: number, h: number, tone: string): void => {
  const skin: Spot = (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0.12 * w * (1 - (u * 2 - 1) ** 2)];
  shell(b, skin, 4, 2, 0.016, () => nacre(b, tone), () => nacre(b, LILAC), () => gild(b));
};
/** Une voile roulée sur sa vergue, deux liens d'or. */
function roll(b: Builder, l: number, tone: string): void {
  b.roll(Math.PI / 2, () => {
    b.use(SPAR, { vary: 0.02, snow: 0.4 }).lathe([[0, -l * 0.58], [0.016, -l * 0.58], [0.016, l * 0.58], [0, l * 0.58]], 7);
    b.use(tone, { glow: 1, vary: 0.02, snow: 0.4 }).lathe([[0.02, -l * 0.5], [0.048, -l * 0.47], [0.048, l * 0.47], [0.02, l * 0.5]], 9);
    gild(b);
    for (const s of [-0.28, 0.28]) b.lathe([[0.05, l * s - 0.012], [0.058, l * s], [0.05, l * s + 0.012]], 9);
  });
}
/** Ce qui attend sur la grève : les plaques de nacre, les voiles roulées, le coffre aux perles. */
const wharf = (b: Builder, n: number): void => {
  b.move(...polar(0.9, 1.13, 0.1), () => b.turn(0.9 * TAU, () => stack(b, n, 0.3, 0.19, [(c) => nacre(c), (c) => nacre(c, BLUSHED), (c) => nacre(c, LILAC)])));
  for (const [r, y, tone] of [[1.13, 0.155, '#3b87a2'], [1.24, 0.09, NACRE]] as const) b.move(...polar(0.115, r, y), () => b.turn(0.115 * TAU, () => roll(b, 0.34, tone)));
  b.move(...polar(0.8, 1.16, 0.1), () => b.turn(0.8 * TAU, () => {
    honey(b);
    b.box(0.17, 0.08, 0.12, { bevel: 0.008 });
    for (let k = 0; k < 3; k++) pearl(b, [(k - 1) * 0.045, 0.095, k % 2 ? 0.02 : -0.014], 0.03);
  }));
};
/** Le Nautile au tiers : le lagon, la salle, le ber, et les premiers couples de la coquille. */
const nautileRise1: Craft = {
  seed: 6211,
  base: (b) => {
    reef(b);
    pier(b);
    breaker(b, SWELLS[3], 8);
  },
  walls: (b) => {
    grotto(b);
    cradle(b);
    ribs(b, 0.02, 0.44, 7, [0, 0.13, 0.25, 0.75, 0.87]);
    // Les premières plaques, au creux du ber.
    spiral(b, 2, 13, (i, j) => Math.abs(j - 7.5) < (i > 5 && i < 11 ? 3 : 2), true);
  },
  roof: (b) => {
    const [foot, mid] = MASTS[0];
    limb(b.use(SPAR, { vary: 0.02, snow: 0.5 }), [foot, along(foot, mid, 0.5), mid], [0.082, 0.072, 0.064], 8, [1, 0, 0]);
    gild(b);
    for (const f of [0.12, 0.52, 0.985]) b.move(...along(foot, mid, f), () => b.lathe([[0.085, 0], [0.095, 0.02], [0.08, 0.045], [0, 0.05]], 9));
    ringway(b, { y: 1.08, r: 1.06, wide: 0.17, u0: 0.13, u1: 0.63, n: 14, masts: [0.14, 0.26, 0.38, 0.5, 0.62] });
  },
  trade: (b) => {
    porter(b, [-0.42, 2.3, 0.78], 0.5, 0.3, () => b.move(0, -0.14, 0, () => b.pitch(-0.5, () => pane(b, 0.3, 0.26, BLUSHED))));
    porter(b, [0.78, 1.92, -0.5], 2.2, 0.26, () => b.move(0, -0.03, 0, () => roll(b, 0.36, '#3b87a2')));
    wharf(b, 7);
    b.move(-0.55, 0.086, 0.78, () => b.turn(0.75, () => { skiff(b, 0.46); b.move(0, 0.075, 0, () => stack(b, 3, 0.13, 0.16, [(c) => nacre(c, BLUSHED), (c) => nacre(c)])); }));
  },
  decor: (b) => {
    for (const [u, r, l, tone] of [[0.17, 0.98, 0.07, CORAL], [0.7, 0.97, 0.09, '#e8b4c8']] as const) coral(b, polar(u, r, 0.03), polar(u, 0.4, 1), l, 0.026, tone);
    for (const u of [0.32, 0.68]) coralpost(b, polar(u, 1.18, 0.08), 0.17);
    starfish(b, polar(0.06, 1.25, 0.03), 0.045, '#f0a35a');
  },
};
/** Le Nautile aux deux tiers : la spire est close, la proue encore en couples d'or, une voile à moitié hissée, la grande vague en fil. */
const nautileRise2: Craft = {
  seed: 6221,
  base: (b) => {
    reef(b);
    pier(b);
    breaker(b, SWELLS[2], 8);
    // La grande vague n'est encore qu'un dessin de fil d'or.
    const [back, hollow] = [surf(SWELLS[0], BACK_OF), surf(SWELLS[0], HOLLOW)];
    gild(b);
    for (const q of [-0.8, -0.53, -0.26, 0.01, 0.28, 0.52]) b.tube([...seq(8).map((f) => back(q, f * 8)), ...[1, 2, 3, 4].map((t) => hollow(q, t))], 0.013, 3);
    for (const t of [2, 4, 6, 8]) b.tube(seq(12).map((f) => back(lerp(-0.9, 0.6, f), t)), 0.011, 3);
  },
  walls: (b) => {
    grotto(b);
    cradle(b);
    ribs(b, -0.03, 0.4, 6, [0.17, 0.25, 0.4, 0.6, 0.75, 0.83]);
    spiral(b, 1, Math.round(2.4 * PER), (i, j) => i > 9 + ((j * 5) % 4) || Math.abs(j - 7.5) < 3, true);
    inlay(b, 0.42);
    gild(b);
    for (const v of [0.1, 1]) b.tube(seq(20).map((u) => lip(u, v)), 0.016, 3);
    for (let k = 0; k < 12; k++) b.tube([lip(k / 12, 0), lip(k / 12, 0.5), lip(k / 12, 1)], 0.011, 3);
  },
  roof: (b) => {
    masts(b);
    sail(b, SAILS[0], 9, 4);
    sail(b, SAILS[2]);
    wire(b, sailSkin(SAILS[1]), [0, 0.5, 1], [0.03, 0.3, 0.6], 0.01);
    ringway(b, { y: 1.62, r: 1.08, wide: 0.17, u0: 0.38, u1: 0.62, n: 8, masts: [0.4, 0.5, 0.6] });
  },
  trade: (b) => {
    figurehead(b);
    porter(b, [0.1, 2.98, 0.46], 0.2, 0.3, () => b.move(0, -0.14, 0, () => b.pitch(-0.4, () => pane(b, 0.32, 0.28, BLUSHED))));
    porter(b, [0.92, 2.98, -0.62], 2.4, 0.26, () => b.move(0, -0.03, 0, () => roll(b, 0.36, '#3b87a2')));
    wharf(b, 4);
  },
  decor: (b) => {
    for (const [u, r, l, tone] of [[0.885, 0.98, 0.1, '#e8b4c8']] as const) coral(b, polar(u, r, 0.03), polar(u, 0.4, 1), l, 0.026, tone);
    for (const u of [0.32, 0.68]) coralpost(b, polar(u, 1.18, 0.08), 0.17);
    starfish(b, polar(0.06, 1.25, 0.03), 0.045, '#f0a35a');
  },
};

/** Les Merveilles des terrains ouverts, leurs cœurs et leurs chantiers. */
export const SHORE_WONDERS: Record<string, () => MeshData> = {
  'make:wonder@6': raise(heliante),
  'heart:wonder@6': heartOfSun,
  'rise1:wonder@6': raise(heliantRise1),
  'rise2:wonder@6': raise(heliantRise2),
  'make:wonder.coast@6': raise(nautile),
  'heart:wonder.coast@6': heartOfMoon,
  'rise1:wonder.coast@6': raise(nautileRise1),
  'rise2:wonder.coast@6': raise(nautileRise2),
};
