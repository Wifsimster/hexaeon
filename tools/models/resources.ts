import { clamp, cross, dot, lerp, smoothstep, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from './lib/engine/mesh.ts';
import { WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { bush } from './lib/assets/nature.ts';

/**
 * Les ressources : ce que l'on trouve sur l'île, ce qu'il en reste, ce que l'on porte et ce que l'on entasse.
 * Chacune a sa silhouette autant que sa couleur : la pierre en blocs, le minerai en crocs veinés, le charbon en
 * feuillets, le pétrole en mare, l'uranium en géode, le cristal en aiguilles.
 */

const many = (name: string, n: number, make: (v: number) => MeshData): Record<string, () => MeshData> => Object.fromEntries(Array.from({ length: n }, (_, v) => [`${name}${v}`, () => make(v)]));

/**
 * Le shader lit la lueur par cinquièmes, `Builder` l'écrit par tiers : ces deux valeurs tombent juste.
 * `SHEEN` : le ciel se reflète, comme sur une vitre. `INNER` : la pierre luit du dedans, surtout sur ses bords.
 */
const SHEEN = 0.6 as Glow;
const INNER = 2.4 as Glow;

// ------------------------------------------------------------ tailler

/** Un coup de scie : on garde ce qui est en deçà de `d` le long de `n`. */
type Cut = readonly [n: Vec3, d: number];
interface Facet {
  n: Vec3;
  ring: Vec3[];
  /** Quel coup de scie l'a faite. */
  cut: number;
}

/** Vrai quand on fabrique la version allégée : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length < 40;

const along = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const middle = (ring: readonly Vec3[]): Vec3 => ring.reduce<Vec3>((s, p) => along(s, p, 1 / ring.length), [0, 0, 0]);

/** Le bloc que laissent tous ces coups de scie. */
function carve(cuts: readonly Cut[]): Facet[] {
  const seen: Vec3[] = [];
  // Deux coins presque confondus n'en font qu'un : pas d'éclats invisibles.
  const snap = (p: Vec3): Vec3 => {
    const known = seen.find((q) => Math.hypot(...sub(p, q)) < 0.008);
    if (!known) seen.push(p);
    return known ?? p;
  };
  return cuts.flatMap(([n, d], cut) => {
    const u = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
    const v = cross(n, u);
    let ring = ([[-9, -9], [9, -9], [9, 9], [-9, 9]] as const).map(([a, b]) => along(along(along([0, 0, 0], n, d), u, a), v, b));
    cuts.forEach(([m, e], j) => {
      if (j === cut) return;
      ring = ring.flatMap((p, k) => {
        const q = ring[(k + 1) % ring.length];
        const [a, b] = [dot(p, m) - e, dot(q, m) - e];
        const out = a <= 0 ? [p] : [];
        return a > 0 !== b > 0 ? [...out, along(p, sub(q, p), a / (a - b))] : out;
      });
    });
    const clean = ring.map(snap).filter((p, k, all) => p !== all[(k + 1) % all.length]);
    return clean.length > 2 ? [{ n, ring: clean, cut }] : [];
  });
}

interface Skin {
  /** Largeur de l'arête adoucie, et ce qu'elle prend de clair. */
  soft?: number;
  edge?: number;
  vary?: number;
  /** La couleur d'une face, si elle n'est pas celle du bloc. */
  paint?: (f: Facet) => string | undefined;
  /** Les arêtes, et quelques faces, renvoient le ciel. */
  shine?: boolean;
}

const times = (hex: string, k: number): Vec3 => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Vec3;

/** Une face, en éventail depuis son coin le plus franc. */
function flat(b: Builder, ring: readonly Vec3[], color: Vec3): void {
  const n = ring.length;
  const sharp = ring.map((p, k) => Math.hypot(...cross(sub(ring[(k + 1) % n], p), sub(ring[(k + 2) % n], p))));
  const first = sharp.indexOf(Math.max(...sharp));
  if (sharp[first] > 1e-7) b.face(ring.map((_, k) => ring[(first + k) % n]), 1, color);
}

/** Pose un bloc taillé : de grandes faces nettes, et des arêtes rabattues qui prennent la lumière. */
function hew(b: Builder, cuts: readonly Cut[], color: string, skin: Skin = {}): Facet[] {
  const { soft = 0.022, edge = 0.22, vary = 0.07, paint, shine = false } = skin;
  const luck = cuts.map(() => 1 + (b.random() - 0.5) * 2 * vary);
  const facets = carve(cuts);
  const hues = facets.map((f) => paint?.(f) ?? color);
  const tones = facets.map((f, k) => times(hues[k], luck[f.cut] * (0.95 + 0.07 * f.n[1])));
  const lay = (k: number, ring: readonly Vec3[]): void => {
    if (shine) b.use(color, { snow: 0.3, glow: facets[k].cut % 5 === 3 ? SHEEN : 0 });
    flat(b, ring, tones[k]);
  };
  if (soft === 0 || far()) {
    facets.forEach((f, k) => lay(k, f.ring));
    return facets;
  }
  const inner = facets.map(({ ring }) =>
    ring.map((p, k) => {
      const [back, next] = [sub(ring[(k + ring.length - 1) % ring.length], p), sub(ring[(k + 1) % ring.length], p)];
      const [x, y] = [unit(back), unit(next)];
      const reach = Math.min(soft / Math.max(0.2, Math.hypot(...cross(x, y))), 0.42 * Math.min(Math.hypot(...back), Math.hypot(...next)));
      return along(along(p, x, reach), y, reach);
    }),
  );
  facets.forEach((_, k) => lay(k, inner[k]));
  if (shine) b.use(color, { snow: 0.3, glow: SHEEN });
  const bright = hues.map((h) => times(mix(h, '#fff6e4', edge), 1.04));
  const corners = new Map<Vec3, Array<readonly [Vec3, Vec3, number]>>();
  facets.forEach((f, i) =>
    f.ring.forEach((p, k) => {
      corners.set(p, [...(corners.get(p) ?? []), [inner[i][k], f.n, i]]);
      const m = (k + 1) % f.ring.length;
      facets.forEach((g, j) => {
        const at = j > i ? g.ring.findIndex((q, s) => q === f.ring[m] && g.ring[(s + 1) % g.ring.length] === p) : -1;
        if (at >= 0) flat(b, [inner[i][m], inner[i][k], inner[j][(at + 1) % g.ring.length], inner[j][at]], bright[i]);
      });
    }),
  );
  for (const around of corners.values()) {
    if (around.length < 3) continue;
    const out = unit(around.reduce<Vec3>((s, [, n]) => along(s, n, 1), [0, 0, 0]));
    const u = unit(cross(Math.abs(out[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], out));
    const v = cross(out, u);
    const heart = middle(around.map(([p]) => p));
    const turn = (p: Vec3): number => Math.atan2(dot(sub(p, heart), v), dot(sub(p, heart), u));
    flat(b, around.map(([p]) => p).sort((p, q) => turn(p) - turn(q)), bright[around[0][2]]);
  }
  return facets;
}

interface Shape {
  sides?: number;
  /** Combien de coins sautés, et l'irrégularité des faces. */
  chips?: number;
  wild?: number;
  /** De combien les flancs rentrent vers le haut. */
  taper?: number;
  foot?: number;
}

/** Les coups de scie d'un bloc de roche. Le premier est son dessus, le deuxième son dessous. */
function lump(b: Builder, w: number, h: number, d: number, shape: Shape = {}): Cut[] {
  const { sides = 4, chips = 4, wild = 0.12, taper = 0.12, foot = 0.15 } = shape;
  const any = (k: number): number => (b.random() - 0.5) * 2 * k;
  const top = unit([any(wild), 1, any(wild)]);
  const cuts: Cut[] = [[top, h * top[1]], [[0, -1, 0], foot]];
  const spin = sides === 4 ? 0 : b.random() * 6;
  for (let k = 0; k < sides; k++) {
    const a = spin + ((k + any(wild * 1.2)) / sides) * Math.PI * 2;
    const n = unit([Math.sin(a), taper + any(wild * 0.6), Math.cos(a)]);
    cuts.push([n, dot(n, [(Math.sin(a) * w) / 2, h * 0.35, (Math.cos(a) * d) / 2])]);
  }
  for (let k = 0; k < chips; k++) {
    const a = ((k + b.random()) / chips) * Math.PI * 2 + 0.7;
    const up = 0.35 + b.random() * 0.75;
    const n = unit([Math.sin(a), up, Math.cos(a)]);
    cuts.push([n, (Math.abs(n[0]) * w * 0.5 + n[1] * h + Math.abs(n[2]) * d * 0.5) * (0.76 + b.random() * 0.12)]);
  }
  return cuts;
}

/** Une couche du bloc, entre deux plans ; `out` la fait saillir. */
const layer = (cuts: readonly Cut[], n: Vec3, from: number, to: number, out = 0): Cut[] => [...cuts.map(([m, d]): Cut => [m, d + out]), [n, to], [[-n[0], -n[1], -n[2]], -from]];

/** Un filon : large à la crête du bloc et d'un côté, il descend de travers et s'éteint à la hauteur `root`. */
function lode(cuts: readonly Cut[], a: number, aside: number, root: number, wide: number, lean: number, out: number): Cut[] {
  const saw = (n: Vec3, d: number): Cut => [unit(n), d / Math.hypot(...n)];
  const [x, z, u, w] = [Math.sin(a), Math.cos(a), Math.sin(a + 0.16), Math.cos(a + 0.16)];
  return [...cuts.map(([m, d]): Cut => [m, d + out]), saw([x, -wide - lean, z], aside - wide * root), saw([-u, lean - wide, -w], -aside - wide * root)];
}

/** Un caillou : quelques facettes, sans façon. */
function pebble(b: Builder, size: number, color: string, skin: Skin = { soft: 0, vary: 0.1 }, tall = 0.8): void {
  b.turn(b.random() * 6, () => {
    hew(b, lump(b, size * 1.2, size * tall, size, { sides: 5, chips: 2, wild: 0.18, taper: 0.3, foot: size * 0.4 }), color, skin);
  });
}

/** Des cailloux semés entre deux rayons. */
function rubble(b: Builder, n: number, [near, wide]: readonly [number, number], size: number, colors: readonly string[], lift = 0.02): void {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + b.random();
    const r = lerp(near, wide, b.random());
    const s = size * (0.6 + b.random() * 0.8);
    b.move(Math.sin(a) * r, lift, Math.cos(a) * r, () => pebble(b, s, colors[k % colors.length], undefined, 0.62));
  }
}

/** Le contour d'une flaque ou d'un éboulis : ni rond, ni régulier. */
const outline = (b: Builder): ((a: number) => number) => {
  const [p, q, s] = [b.random() * 6, b.random() * 6, b.random() * 6];
  return (a) => 0.88 + 0.09 * Math.sin(a * 2 + p) + 0.06 * Math.sin(a * 3 + q) + 0.035 * Math.sin(a * 7 + s);
};

/** Des couronnes de facettes, du centre au bord : `rings` donne la part du rayon et la hauteur. */
function disc(b: Builder, edge: (a: number) => number, radius: number, rings: ReadonlyArray<readonly [number, number]>, around: number, color: string, vary = 0.07, bumpy = 0): void {
  const grid = rings.map(([share, y]) =>
    Array.from({ length: around }, (_, k): Vec3 => {
      const a = ((k + (b.random() - 0.5) * 0.5 * (bumpy ? 1 : 0)) / around) * Math.PI * 2;
      const r = radius * share * edge(a);
      return [Math.sin(a) * r, y + (b.random() - 0.5) * bumpy, Math.cos(a) * r];
    }),
  );
  const tone = (): Vec3 => times(color, 1 + (b.random() - 0.5) * 2 * vary);
  for (let k = 0; k < around; k++) {
    const m = (k + 1) % around;
    b.face([[0, rings[0][1], 0], grid[0][k], grid[0][m]], 1, tone());
    for (let j = 1; j < rings.length; j++) {
      const c = tone();
      b.face([grid[j - 1][k], grid[j][k], grid[j][m]], 1, c);
      b.face([grid[j - 1][k], grid[j][m], grid[j - 1][m]], 1, c);
    }
  }
}

/** La terre mise à nu sous un gisement, assez bombée pour que l'herbe ne la perce pas. */
const bare = (b: Builder, radius: number, color: string, high = 0.07): void => {
  b.use(color, { snow: 0.6 });
  disc(b, outline(b), radius, [[0.5, high], [0.82, high * 0.55], [1.08, -0.1]], 17, color, 0.06, 0.03);
};

/** Une touffe d'herbe au pied des pierres. */
function tuft(b: Builder, x: number, z: number, y = 0): void {
  b.use('#7fa83f', { vary: 0.14, sway: 0.12, snow: 0.3 });
  for (let k = 0; k < 6; k++) {
    const a = k * 2.4 + b.random();
    b.blade([x + Math.sin(a) * 0.02, y - 0.03, z + Math.cos(a) * 0.02], [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], 0.12 + b.random() * 0.07, 0.03, [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4], 0.9 + b.random() * 0.2, 0.14, 0.02);
  }
}

/** Un coussin de mousse. */
function moss(b: Builder, x: number, y: number, z: number, r: number): void {
  b.use('#86a344', { vary: 0.1 }).move(x, y, z, () => b.ball(r, r * 0.38, r * 0.85, { detail: 1, rough: 0.14, under: 0.8 }));
}

/** Les marques du pic : des entailles courtes, en rangs penchés, sur une face fraîche. */
function scars(b: Builder, f: Facet, n: number, color: string): void {
  const heart = middle(f.ring);
  const u = unit(cross(Math.abs(f.n[1]) > 0.9 ? [0.4, 0, 1] : [0.35, 1, 0], f.n));
  const v = cross(f.n, u);
  b.use(color, { snow: 0.4 });
  for (let k = 0; k < n; k++) {
    const p = f.ring[k % f.ring.length];
    const at = along(along(heart, sub(p, heart), 0.2 + b.random() * 0.45), f.n, 0.004);
    const long = 0.035 + b.random() * 0.025;
    const lean = (b.random() - 0.5) * 0.5;
    const dir = unit(along(u, v, lean));
    const side = cross(f.n, dir);
    b.face([along(at, dir, -long), along(at, side, -0.009), along(at, dir, long), along(at, side, 0.009)], 1, times(color, 0.95 + b.random() * 0.1));
  }
}

/** Repasse un modèle fini au pinceau : `brush` donne la nouvelle couleur de chaque point. */
function wash(m: MeshData, brush: (p: Vec3, c: Vec3, glow: number) => Vec3): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    const c = brush([m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]], [m.col[k * 4], m.col[k * 4 + 1], m.col[k * 4 + 2]], m.mat[k * 4 + 2]);
    for (let i = 0; i < 3; i++) m.col[k * 4 + i] = clamp(Math.round(c[i]), 0, 255);
  }
  return m;
}
const blend = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];

/** La terre remonte un peu sur le pied des pierres. */
const soiled = (m: MeshData, soil: string, top = 0.2): MeshData => wash(m, ([, y], c, glow) => (glow ? c : blend(c, times(soil, 0.9), 0.5 * (1 - smoothstep(-0.02, top, y)))));

// ------------------------------------------------------------ gisements

/** Un bloc posé : milieu, largeur, hauteur, profondeur, orientation, et ce qu'il en reste une fois exploité. */
type Spot = readonly [x: number, z: number, w: number, h: number, d: number, turn: number, left: number];

/** Pose les blocs d'un gisement. Exploités, ils sont rognés et tranchés de biais ; `left` nul, ils ont disparu. */
function outcrop(b: Builder, spots: readonly Spot[], low: boolean, shape: Shape, draw: (cuts: Cut[], h: number, k: number) => void): void {
  spots.forEach(([x, z, w, h, d, turn, left], k) => {
    const worn = low ? 0.8 : 1;
    const cuts = lump(b, w * worn, h, d * worn, shape);
    const slant = unit([(b.random() - 0.5) * 0.7, 1, 0.12 + b.random() * 0.3]);
    if (low && left === 0) return;
    if (low) cuts.push([slant, h * left * slant[1]]);
    const lean = (shape.sides === 4 ? 0 : 0.26) * Math.hypot(x, z);
    b.move(x, 0, z, () => b.turn(Math.atan2(x, z), () => b.pitch(lean, () => b.turn(turn, () => draw(cuts, low ? h * left : h, k)))));
  });
}

const PALE = ['#cfc3ac', '#bcaf99', '#d9cdb7'] as const;
const FRESH = '#f0e7d3';
const QUARRY: ReadonlyArray<readonly Spot[]> = [
  [[-0.12, -0.17, 0.56, 0.62, 0.42, 0.25, 0.42], [0.29, -0.13, 0.36, 0.4, 0.38, -0.2, 0.5], [-0.3, 0.2, 0.36, 0.26, 0.32, 0.1, 0], [0.06, 0.2, 0.34, 0.17, 0.26, -0.35, 0.8]],
  [[0.16, -0.15, 0.46, 0.7, 0.44, -0.3, 0.36], [-0.24, -0.16, 0.42, 0.46, 0.38, 0.2, 0.45], [-0.16, 0.22, 0.44, 0.22, 0.3, -0.1, 0.8], [0.34, 0.2, 0.26, 0.24, 0.28, 0.5, 0]],
  [[-0.04, -0.24, 0.72, 0.46, 0.34, 0.1, 0.5], [-0.27, 0.08, 0.4, 0.32, 0.34, -0.15, 0], [0.24, 0.1, 0.42, 0.24, 0.36, 0.3, 0.75], [-0.06, 0.34, 0.28, 0.14, 0.22, 0.6, 0.9]],
];
/** Les moellons déjà taillés, posés devant : où, orientation, étage. */
const ASHLAR: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>> = [
  [[0.36, 0.25, 0.5, 0], [0.2, 0.4, 0.2, 0], [0.3, 0.32, 0.9, 1]],
  [[0.14, 0.42, -0.3, 0], [0.32, 0.4, 0.4, 0], [-0.46, 0.14, 1.2, 0]],
  [[0.3, 0.42, 0.3, 0], [0.45, 0.32, 1, 0], [-0.4, 0.38, 0.4, 0]],
];

/** Une pierre claire, débitée en marches et en blocs. */
const stone = (v: number, low: boolean): MeshData => {
  const b = new Builder(1101 + v);
  bare(b, 0.6, '#b39f7c');
  outcrop(b, QUARRY[v], low, { sides: 4, chips: 3, wild: 0.1, taper: 0.07 }, (cuts, h, k) => {
    const cut = cuts.length - 1;
    b.use(PALE[k % 3], { snow: 1 });
    const skin: Skin = { soft: 0.024, vary: 0.09, edge: 0.24, paint: (f) => (low && f.cut === cut ? FRESH : undefined) };
    // Un joint fait le tour des grands blocs : la pierre s'est déposée en bancs.
    const seam = h * 0.52;
    const facets = h > 0.36 ? [...hew(b, layer(cuts, [0.06, 1, 0.03], -1, seam, 0.012), PALE[(k + 1) % 3], skin), ...hew(b, layer(cuts, [0.06, 1, 0.03], seam, 9), PALE[k % 3], skin)] : hew(b, cuts, PALE[k % 3], skin);
    const top = facets.filter((f) => f.n[1] > 0.7).at(-1);
    if (low) for (const f of facets.filter((g) => g.cut === cut)) scars(b, f, 7, '#a59a86');
    else if (top && k < 2) moss(b, middle(top.ring)[0] * 0.5 - 0.06, h - 0.012, -0.05, 0.075);
  });
  ASHLAR[v].forEach(([x, z, turn, up], k) => {
    if (low && k > 0) return;
    b.use(k % 2 ? '#e4dccb' : '#d9d0be', { vary: 0.03 }).move(x, 0.03 + up * 0.115, z, () => b.turn(turn, () => b.box(0.19, 0.115, 0.13, { bevel: 0.016 })));
  });
  rubble(b, low ? 22 : 9, [0.2, 0.58], low ? 0.062 : 0.05, [FRESH, PALE[1], PALE[0]]);
  tuft(b, -0.5, 0.02);
  tuft(b, 0.46, -0.26);
  return soiled(b.build(0.6), '#a58f68', 0.16);
};

const DARK = ['#66544e', '#59484a', '#735f55'] as const;
const LODE: ReadonlyArray<readonly Spot[]> = [
  [[-0.1, -0.12, 0.54, 0.6, 0.48, 0.3, 0.42], [0.28, -0.04, 0.42, 0.42, 0.42, -0.4, 0.45], [-0.32, 0.2, 0.38, 0.28, 0.34, 0.8, 0], [0.08, 0.27, 0.42, 0.22, 0.34, 0.2, 0.8]],
  [[0.12, -0.14, 0.52, 0.52, 0.5, -0.5, 0.45], [-0.27, -0.06, 0.46, 0.46, 0.42, 0.6, 0.42], [0.32, 0.2, 0.38, 0.26, 0.34, 0.1, 0], [-0.08, 0.28, 0.42, 0.2, 0.34, -0.3, 0.85]],
  [[-0.18, -0.12, 0.48, 0.46, 0.46, 0.9, 0.45], [0.18, -0.18, 0.48, 0.58, 0.44, 0, 0.42], [0.26, 0.2, 0.44, 0.27, 0.38, -0.6, 0.7], [-0.22, 0.26, 0.38, 0.2, 0.34, 0.4, 0]],
];
const COPPER = '#e8762e';
const RUST = '#b8431f';
const AMBER = '#f7a04c';

/** Une roche sombre que traversent des veines de cuivre et de fer. */
const ore = (v: number, low: boolean): MeshData => {
  const b = new Builder(1111 + v);
  bare(b, 0.58, '#94704f');
  outcrop(b, LODE[v], low, { sides: 5, chips: 5, wild: 0.2, taper: 0.34 }, (cuts, h, k) => {
    const cut = cuts.length - 1;
    b.use(DARK[k % 3], { snow: 1 });
    const facets = hew(b, cuts, DARK[k % 3], { soft: 0.022, edge: 0.16, vary: 0.1, paint: (f) => (low && f.cut === cut ? '#8a7268' : f.cut === 8 + k ? '#a4593a' : undefined) });
    if (low) for (const f of facets.filter((g) => g.cut === cut)) scars(b, f, 6, '#c9b3a2');
    // Des filons de cuivre ourlés de rouille, nés à la crête.
    const a = b.random() * 3 + k;
    const root = low ? -0.02 : h * 0.12;
    const wide = (low ? 0.03 : 0.042) / (h - root);
    const seams = [0, 1.9].slice(0, k < 2 && !low ? 2 : 1).flatMap((side, j) => {
      const [aside, lean] = [(b.random() - 0.5) * 0.12, (b.random() - 0.5) * 0.5];
      const s = wide * (j ? 0.7 : 1);
      b.use(RUST, { snow: 0.3 });
      hew(b, lode(cuts, a + side, aside, root - 0.03, s * 1.5, lean, 0.005 + j * 0.002), RUST, { soft: 0, vary: 0.1 });
      b.use(COPPER, { snow: 0.3 });
      return hew(b, lode(cuts, a + side, aside, root, s, lean, 0.013 + j * 0.002), COPPER, { soft: 0.008, edge: 0.3, vary: 0.14 });
    });
    // Des pépites crèvent la veine là où elle voit le jour.
    b.use(AMBER, { snow: 0.2 });
    seams
      .filter((f) => f.n[1] > 0.2 && f.cut < cuts.length)
      .slice(0, low ? 1 : 4)
      .forEach((f) => b.move(...along(middle(f.ring), f.n, -0.012), () => b.pitch((b.random() - 0.5) * 0.8, () => pebble(b, 0.06 + b.random() * 0.06, AMBER, { soft: 0.006, edge: 0.4, vary: 0.14 }, 0.62))));
  });
  rubble(b, low ? 20 : 10, [0.22, 0.56], low ? 0.058 : 0.062, [COPPER, DARK[0], AMBER, DARK[1]]);
  tuft(b, 0.5, -0.16);
  return soiled(b.build(0.6), '#7d5f45', 0.14);
};

const SEAMS: ReadonlyArray<readonly Spot[]> = [
  [[-0.08, -0.1, 0.66, 0.44, 0.5, 0.2, 1], [0.28, 0.16, 0.42, 0.28, 0.36, -0.5, 1]],
  [[0.1, -0.12, 0.62, 0.4, 0.46, -0.4, 1], [-0.24, 0.12, 0.46, 0.33, 0.42, 0.3, 1]],
  [[-0.14, -0.02, 0.56, 0.48, 0.52, 0.8, 1], [0.27, -0.06, 0.4, 0.3, 0.46, 0.1, 1]],
];
const BLACK = '#22201f';
/** Le noir du charbon n'est jamais seul : quelques faces virent au gris de plomb. */
const GLOSS: Skin = { soft: 0.012, edge: 0.13, vary: 0.2, shine: true, paint: (f) => ['#363439', undefined, '#2b292b', undefined][f.cut % 4] };

/** Du charbon en feuillets, noir et luisant entre deux lits de schiste. */
const coal = (v: number): MeshData => {
  const b = new Builder(1121 + v);
  bare(b, 0.6, '#5d5148');
  outcrop(b, SEAMS[v], false, { sides: 5, chips: 3, wild: 0.16, taper: 0.3 }, (cuts, h, k) => {
    const dip = unit([0.3 - k * 0.5, 1, 0.16]);
    let y = -0.08;
    for (let s = 0; y < h; s++) {
      const slate = s % 2 === 1 && y < h - 0.06;
      const thick = slate ? 0.035 : 0.09 + b.random() * 0.035;
      b.use(BLACK, { snow: 1 });
      hew(b, layer(cuts, dip, y, y + thick, slate ? -0.018 : 0.016 * b.random()), slate ? '#8d7c69' : BLACK, slate ? { soft: 0, vary: 0.06 } : GLOSS);
      y += thick;
    }
  });
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4 + b.random();
    const r = 0.36 + b.random() * 0.2;
    b.move(Math.sin(a) * r, 0.02, Math.cos(a) * r, () => pebble(b, 0.07 + b.random() * 0.07, BLACK, { ...GLOSS, soft: 0.007 }));
  }
  tuft(b, -0.5, 0.2);
  return soiled(b.build(0.55), '#4c423b', 0.1);
};

/** Une mare noire aux reflets d'arc-en-ciel, dans une cuvette de boue ; la roche suinte derrière elle. */
const oil = (v: number): MeshData => {
  const b = new Builder(1131 + v);
  const edge = outline(b);
  b.use('#4b3c33', { snow: 0.5 });
  const around = far() ? 16 : 32;
  disc(b, edge, 0.56, [[0.6, 0.06], [0.76, 0.155], [0.86, 0.13], [1.1, -0.1]], around, '#54443a', 0.08, 0.022);
  const pool = 0.125;
  b.use('#131013', { snow: 0, vary: 0 });
  disc(b, edge, 0.56, [0.08, 0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.63, 0.7].map((r) => [r, pool] as const), around, '#131013', 0);
  const back = v * 2.1 + 3.4;
  const rocks = [[0, 0.45, 0.3, 0.36], [0.75, 0.47, 0.22, 0.24], [-0.7, 0.48, 0.2, 0.22], [2.7, 0.5, 0.16, 0.17], [3.7, 0.5, 0.13, 0.13]];
  rocks.forEach(([turn, r, w, h], k) => {
    const a = back + turn;
    const cuts = lump(b, w * 1.15, h, w, { sides: 4, chips: 3, wild: 0.2, taper: 0.16 });
    b.move(Math.sin(a) * r, 0, Math.cos(a) * r, () =>
      b.turn(a + Math.PI, () => {
        b.use('#9c9184', { snow: 1 });
        hew(b, cuts, ['#a09587', '#8c8176'][k % 2], { soft: 0.018 });
        if (k > 1) return;
        // Le suintement : né à la crête, il s'élargit en descendant vers la mare.
        const seep = lode(cuts, Math.PI / 2, (b.random() - 0.5) * w * 0.3, h * 1.1, (-0.36 * w) / h, (b.random() - 0.5) * 0.3, 0.012);
        hew(b, [...seep, [[0, 0, -1], -w * 0.2]], '#1a1618', { soft: 0.01, edge: 0.07 });
      }),
    );
  });
  // Des bulles qui montent.
  b.use('#2b2838', { snow: 0, glow: SHEEN, vary: 0.05 });
  for (const [a, r, s] of [[1, 0.12, 0.05], [2.6, 0.2, 0.036], [2.2, 0.14, 0.026], [5, 0.22, 0.042]]) b.move(Math.sin(a + v) * r, pool - 0.006, Math.cos(a + v) * r, () => b.ball(s, s * 0.7, s, { detail: 1 }));
  return wash(b.build(0.35), ([x, y, z], c) => {
    if (Math.abs(y - pool) > 0.0005 || Math.hypot(x, z) > 0.42) return c;
    // Le film d'huile : des lisières de couleur qui ondulent sur le noir.
    const swirl = Math.sin(x * 10 + Math.sin(z * 8 + v) * 1.5 + v * 2) + Math.sin(z * 9 - x * 5 + v) * 0.8;
    const film = Math.exp(-(((swirl - 0.7) / 0.5) ** 2));
    const hue = clamp((swirl - 0.1) / 1.2, 0, 0.999) * 4;
    const bands = ['#6a2f8f', '#2f55b8', '#1f9c9a', '#c79a35', '#b8447a'].map((h) => rgb(h));
    return blend(c, blend(bands[Math.floor(hue)], bands[Math.floor(hue) + 1], hue % 1), film * 0.85);
  });
};

/** Un prisme de cristal, à pans inégaux, plus large vers sa pointe que l'on a tranchée de travers. */
function prism(b: Builder, r: number, h: number, blunt: number, sides = 5): Cut[] {
  const cuts: Cut[] = [[[0, -1, 0], 0.12]];
  const spin = b.random() * 6;
  for (let k = 0; k < sides; k++) {
    const a = spin + ((k + (b.random() - 0.5) * 0.5) / sides) * Math.PI * 2;
    const n = unit([Math.sin(a), -0.06, Math.cos(a)]);
    cuts.push([n, r * (0.85 + b.random() * 0.25)]);
  }
  for (let k = 0; k < 3; k++) {
    const a = spin + 0.4 + k * 2.1 + (b.random() - 0.5) * 0.7;
    const n = unit([Math.sin(a), blunt * (0.8 + b.random() * 0.5), Math.cos(a)]);
    cuts.push([n, n[1] * h * (1 + b.random() * 0.05)]);
  }
  return cuts;
}

/** Une gerbe : où, taille, vers où elle penche et de combien. */
type Spire = readonly [x: number, z: number, r: number, h: number, to: number, lean: number];
const spires = (b: Builder, all: readonly Spire[], blunt: number, color: string, edge: number): void => {
  for (const [x, z, r, h, to, lean] of all) {
    b.move(x, 0, z, () =>
      b.turn(to, () =>
        b.pitch(lean, () => {
          b.use(color, { snow: 0.2, glow: INNER });
          hew(b, prism(b, r, h, blunt), color, { soft: r * 0.11, edge, vary: 0.16 });
        }),
      ),
    );
  }
};

const GLOWING = '#8fd81f';
const HOLLOW: ReadonlyArray<readonly Spot[]> = [
  [[-0.2, -0.24, 0.42, 0.44, 0.36, 0.5, 1], [0.24, -0.22, 0.38, 0.34, 0.36, -0.4, 1], [-0.36, 0.14, 0.3, 0.26, 0.34, 0.2, 1], [0.34, 0.2, 0.3, 0.2, 0.28, 0.7, 1]],
  [[0.22, -0.2, 0.44, 0.42, 0.38, -0.3, 1], [-0.26, -0.2, 0.36, 0.3, 0.36, 0.6, 1], [0.36, 0.2, 0.28, 0.24, 0.3, 0, 1], [-0.32, 0.24, 0.32, 0.2, 0.28, 0.9, 1]],
  [[-0.3, -0.1, 0.4, 0.46, 0.42, 1, 1], [0.1, -0.32, 0.42, 0.34, 0.3, 0.2, 1], [0.37, 0, 0.28, 0.26, 0.34, -0.5, 1], [-0.2, 0.32, 0.32, 0.18, 0.26, 0.3, 1]],
];

/** Une géode ouverte : des fissures et des dés trapus qui luisent, jaune-vert. */
const uranium = (v: number): MeshData => {
  const b = new Builder(1151 + v);
  bare(b, 0.6, '#77803f', 0.08);
  outcrop(b, HOLLOW[v], false, { sides: 5, chips: 5, wild: 0.2, taper: 0.4 }, (cuts, h, k) => {
    b.use('#4c544c', { snow: 1 });
    hew(b, cuts, ['#4d564c', '#5a6356', '#454d47'][k % 3], { soft: 0.024, edge: 0.16, vary: 0.09 });
    const a = b.random() * 6;
    b.use(GLOWING, { snow: 0, glow: INNER });
    hew(b, lode(cuts, a, (b.random() - 0.5) * 0.1, h * 0.05, 0.034 / h, (b.random() - 0.5) * 0.8, 0.006), GLOWING, { soft: 0, vary: 0.1 });
  });
  const t = v * 1.7;
  const dice: Spire[] = [[0, 0, 0.11, 0.4, t, 0.1]];
  for (let k = 0; k < 6; k++) {
    const a = t + k * 1.05 + b.random() * 0.4;
    dice.push([Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.055 + b.random() * 0.03, 0.17 + b.random() * 0.13, a, 0.35 + b.random() * 0.3]);
  }
  spires(b, dice, 2.4, GLOWING, 0.4);
  b.use(GLOWING, { snow: 0, glow: INNER });
  rubble(b, 7, [0.3, 0.54], 0.05, [GLOWING, '#b4ea3c']);
  return wash(soiled(b.build(0.6), '#5e6632', 0.12), ([, y], c, glow) => (glow ? blend(times('#4f8a12', 1), c, 0.35 + 0.65 * smoothstep(0, 0.3, y)) : c));
};

const NEEDLES: ReadonlyArray<readonly Spire[]> = [
  [[-0.02, -0.06, 0.135, 0.98, 0.4, 0.06], [0.2, 0.02, 0.1, 0.7, 1.4, 0.3], [-0.22, 0, 0.095, 0.62, -1.7, 0.36], [0.04, 0.2, 0.08, 0.44, 0.1, 0.42], [-0.1, -0.26, 0.08, 0.56, 3.6, 0.34], [0.26, -0.2, 0.06, 0.4, 2.2, 0.5]],
  [[0.1, -0.08, 0.13, 0.86, 1.2, 0.14], [-0.14, -0.04, 0.115, 0.78, -1.3, 0.2], [0.02, 0.18, 0.085, 0.5, 0.2, 0.4], [0.32, 0.06, 0.07, 0.44, 1.5, 0.5], [-0.34, 0.1, 0.065, 0.38, -1.2, 0.5], [0, -0.3, 0.075, 0.5, 3.1, 0.36]],
  [[-0.12, -0.1, 0.12, 0.76, -0.8, 0.18], [0.14, -0.12, 0.13, 1.02, 1.9, 0.1], [0.24, 0.14, 0.085, 0.52, 0.9, 0.44], [-0.14, 0.18, 0.09, 0.48, -0.4, 0.4], [-0.36, -0.06, 0.065, 0.42, -1.6, 0.46], [0.06, 0.3, 0.05, 0.28, 0.1, 0.5]],
];

/** De grandes aiguilles bleues : le cœur profond, la pointe pâle. */
const crystal = (v: number): MeshData => {
  const b = new Builder(1141 + v);
  bare(b, 0.56, '#7f8693', 0.06);
  const t = v * 2 + 0.5;
  for (let k = 0; k < 6; k++) {
    const a = t + k * 1.05 + b.random() * 0.4;
    const r = 0.3 + b.random() * 0.12;
    b.move(Math.sin(a) * r, 0, Math.cos(a) * r, () => b.turn(a, () => {
      const s = 0.2 + b.random() * 0.14;
      b.use('#717c92', { snow: 1 });
      hew(b, lump(b, s * 1.2, s * 0.7, s, { sides: 5, chips: 3, wild: 0.2, taper: 0.2 }), ['#717c92', '#828ca2'][k % 2], { soft: 0.018 });
    }));
  }
  spires(b, NEEDLES[v], 0.4, '#3aa7ec', 0.36);
  // De petites pousses entre les pierres.
  spires(b, Array.from({ length: 5 }, (_, k): Spire => [Math.sin(t + k * 1.3) * 0.42, Math.cos(t + k * 1.3) * 0.42, 0.028, 0.15 + (k % 3) * 0.05, t + k * 1.3, 0.4]), 1, '#3aa7ec', 0.4);
  return wash(soiled(b.build(0.45), '#69707e', 0.1), ([, y], c, glow) => (glow ? blend(blend(times('#1a58b4', 1), c, smoothstep(0, 0.36, y)), [200, 244, 255], 0.55 * smoothstep(0.35, 1, y)) : c));
};

// ------------------------------------------------- buissons et souches

/** Plusieurs modèles en un seul. */
function join(...all: readonly MeshData[]): MeshData {
  const put = <T extends Float32Array | Int8Array | Uint8Array>(out: T, pick: (m: MeshData) => T): T => {
    let at = 0;
    for (const m of all) {
      out.set(pick(m), at);
      at += pick(m).length;
    }
    return out;
  };
  const points = all.reduce((n, m) => n + m.pos.length / 3, 0);
  const idx: number[] = [];
  let first = 0;
  for (const m of all) {
    for (const i of m.idx) idx.push(i + first);
    first += m.pos.length / 3;
  }
  return {
    pos: put(new Float32Array(points * 3), (m) => m.pos),
    nrm: put(new Int8Array(points * 4), (m) => m.nrm),
    col: put(new Uint8Array(points * 4), (m) => m.col),
    mat: put(new Uint8Array(points * 4), (m) => m.mat),
    idx: new Uint32Array(idx),
    radius: Math.max(...all.map((m) => m.radius)),
    top: Math.max(...all.map((m) => m.top)),
  };
}

/** Les buissons `bush0` et `bush1` après la cueillette : éclaircis, fourragés, quelques fruits oubliés. */
const berriesLow = (v: number): MeshData => {
  const b = new Builder(1201 + v);
  const full = bush(v);
  // Les quatre premières boules sont le cœur du buisson ; chaque feuille suit, en quatre triangles.
  const heart = 4 * 80 * 3;
  const idx = [...full.idx.subarray(0, heart)];
  for (let k = heart; k < full.idx.length; k += 12) if (b.random() > 0.2) idx.push(...full.idx.subarray(k, k + 12));
  const picked = wash({ ...full, col: full.col.slice(), idx: new Uint32Array(idx) }, (_, c) => [c[0] * 0.98, c[1] * 0.9, c[2] * 0.8]);
  // Des rameaux nus dépassent, là où pendaient les grappes.
  for (const [x, y, z] of [[0.13, 0.33, 0.2], [-0.2, 0.28, 0.18], [0.25, 0.24, -0.12], [-0.08, 0.38, -0.15], [0.02, 0.42, 0.03]]) {
    b.use('#8b6a4c', { sway: 0.06, snow: 0.6 });
    b.tube([[x * 0.5, y * 0.55, z * 0.5], [x * 0.95, y * 0.95, z * 0.95], [x * 1.25, y + 0.1, z * 1.25]], [0.013, 0.01, 0.004], 4);
    for (const s of [-1, 1]) b.tube([[x * 0.95, y * 0.95, z * 0.95], [x * 1.1 + s * 0.055, y + 0.06, z * 1.1 - s * 0.04]], [0.007, 0.003], 3);
  }
  // Deux baies encore accrochées, trois par terre, et des feuilles tombées.
  const fruit: readonly Vec3[] = [[0.15, 0.34, 0.24], [-0.24, 0.27, 0.2], [0.34, 0.05, 0.22], [-0.12, 0.05, 0.4], [-0.38, 0.05, 0.05]];
  for (const p of fruit) b.use('#d23a56', { sway: p[1] > 0.1 ? 0.05 : 0, snow: 0.2, vary: 0.12 }).move(...p, () => b.ball(0.03));
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + b.random();
    const far = 0.32 + b.random() * 0.14;
    b.use(k % 3 ? '#8a9a3e' : '#b99a45', { snow: 0.6 }).leaf([Math.sin(a) * far, 0.03, Math.cos(a) * far], [0, 1, 0], 0.08, 0.95, 0);
  }
  return join(picked, b.build(0));
};

/** Une rondelle de cernes, à plat. */
function rings(b: Builder, r: number, color: string, shares: readonly number[], around = 10): void {
  b.use(color, { snow: 0.8, vary: 0.04 });
  for (const s of shares) b.lathe([[r * s + 0.005, 0.0015], [r * s - 0.005, 0.0015]], around);
}

const HEWN = '#eac596';
/** Un arbre qu'on vient d'abattre : l'entaille de la hache, la charnière d'éclats, les copeaux, quelques branches. */
const stump = (v: number): MeshData => {
  const b = new Builder(1211 + v);
  const r = [0.15, 0.17, 0.135][v];
  const h = [0.22, 0.17, 0.28][v];
  const bark = ['#8a6446', '#7d5a41', '#94694a'][v];
  const sides = 9;
  const cuts: Cut[] = [[[0, -1, 0], 0.15]];
  for (let k = 0; k < sides; k++) {
    const a = ((k + (b.random() - 0.5) * 0.35) / sides) * Math.PI * 2;
    cuts.push([unit([Math.sin(a), 0.2, Math.cos(a)]), r * (0.94 + b.random() * 0.12)]);
  }
  // Le tronc a deux paliers : l'entaille penche vers le dehors, le trait de coupe est presque à plat.
  const split = -0.015;
  const back = unit([0.08, 1, -0.05]);
  const notch = unit([-0.5, 1, 0.08]);
  const wood = (f: Facet): string | undefined => (f.cut > sides ? (f.cut === sides + 1 ? HEWN : '#d6a467') : undefined);
  b.turn(v * 1.9 + 0.4, () => {
    b.use(bark, { snow: 0.5 });
    hew(b, [...cuts, [back, h * back[1]], [[-1, 0, 0], -split]], bark, { soft: 0.01, edge: 0.18, vary: 0.13, paint: wood });
    hew(b, [...cuts, [notch, h * 0.68 * notch[1]], [[1, 0, 0], split + 0.002]], bark, { soft: 0.01, edge: 0.18, vary: 0.13, paint: wood });
    // Les cernes ne courent que sur le palier de scie.
    b.use('#c3925a', { snow: 0.8 });
    for (const s of [0.36, 0.62, 0.84]) {
      const at = (a: number, w: number): Vec3 => {
        const [x, z] = [Math.max(split, Math.cos(a) * w), Math.sin(a) * w];
        return [x, h - (back[0] * x + back[2] * z) / back[1] + 0.002, z];
      };
      for (let k = 0; k < 7; k++) {
        const [p, q] = [-1.5 + k * 0.43, -1.5 + (k + 1) * 0.43];
        b.face([at(p, r * s - 0.005), at(q, r * s - 0.005), at(q, r * s + 0.005), at(p, r * s + 0.005)]);
      }
    }
    // La charnière : le bois a cédé en échardes.
    for (let k = 0; k < 6; k++) {
      const z = ((k + b.random() * 0.7) / 5.5 - 0.5) * r * 1.5;
      b.use(k % 2 ? '#f3d6aa' : HEWN, { snow: 0.6, vary: 0.06 });
      b.move(split + 0.004, h * 0.9, z, () => b.roll((b.random() - 0.5) * 0.4, () => b.lathe([[0.011 + b.random() * 0.012, 0], [0, 0.03 + b.random() ** 3 * 0.12]], 4, { smooth: false })));
    }
  });
  for (let k = 0; k < 5; k++) {
    const a = k * 1.26 + b.random() * 0.5;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    b.use(bark, { snow: 0.4, vary: 0.1 }).tube([[x * r * 0.6, 0.085, z * r * 0.6], [x * r * 1.35, 0.03, z * r * 1.35], [x * r * 2.1, -0.05, z * r * 2.1]], [0.055, 0.036, 0.012], 5);
  }
  // Les copeaux volent surtout du côté de l'entaille.
  const side = v * 1.9 + 0.4 - Math.PI / 2;
  for (let k = 0; k < 17; k++) {
    const a = side + (b.random() - 0.5) * (k % 3 ? 2.2 : 6);
    const far = 0.22 + b.random() * 0.22;
    const s = 0.028 + b.random() * 0.03;
    b.use([HEWN, '#f3d6aa', '#cf9f6a'][k % 3], { vary: 0.08, snow: 0.6 });
    b.move(Math.sin(a) * far, 0.03, Math.cos(a) * far, () => b.turn(b.random() * 6, () => b.pitch((b.random() - 0.5) * 0.9, () => b.box(s * 1.7, 0.012, s, { bevel: 0, taper: 0.7, middle: true }))));
  }
  // Les branches tombées, encore feuillues au bout.
  for (let k = 0; k < 3; k++) {
    const a = side + 1.7 + k * 1.35 + b.random() * 0.4;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    const [u, w] = [Math.sin(a + 1.1), Math.cos(a + 1.1)];
    const from: Vec3 = [x * 0.27, 0.035, z * 0.27];
    const bend: Vec3 = [from[0] + u * 0.12, 0.06, from[2] + w * 0.12];
    const tip: Vec3 = [from[0] + u * 0.25 + x * 0.04, 0.05, from[2] + w * 0.25 + z * 0.04];
    b.use(bark, { snow: 0.6, vary: 0.1 }).tube([from, bend, tip], [0.017, 0.013, 0.005], 5);
    b.tube([bend, [bend[0] + x * 0.09, 0.08, bend[2] + z * 0.09]], [0.009, 0.004], 4);
    for (let j = 0; j < 9; j++) {
      const at = along(bend, sub(tip, bend), 0.25 + b.random() * 0.9);
      b.use(['#7fb04a', '#6b9c41', '#97bd55'][j % 3], { vary: 0.1, sway: 0.03, snow: 0.6 });
      b.leaf([at[0] + (b.random() - 0.5) * 0.07, 0.055 + b.random() * 0.03, at[2] + (b.random() - 0.5) * 0.07], [0, 1, 0], 0.085, 0.95, 0.03);
    }
  }
  return soiled(b.build(0.55), '#7b6040', 0.06);
};

// ------------------------------------------------- charges et réserves

const STEEL = '#9db0bf';
const GOLD = '#eda62c';
const LEATHER = '#8a5534';

/** Une bûche couchée le long de x, son bois pâle aux deux bouts. */
function log(b: Builder, long: number, r: number, bark = '#8f6745'): void {
  b.roll(Math.PI / 2, () => {
    b.use(bark, { vary: 0.12, snow: 0.8 }).move(0, -long / 2, 0, () => b.lathe([[r, 0], [r * 0.95, long]], 8));
    for (const end of [0, Math.PI]) {
      b.roll(end, () =>
        b.move(0, long / 2, 0, () => {
          b.use('#efcc98', { vary: 0.04, snow: 0.6 }).lathe([[r, 0], [0, 0.002]], 8);
          b.use('#cf9a5e', { vary: 0.04, snow: 0.6 }).lathe([[r * 0.55, 0.003], [r * 0.38, 0.003]], 8);
        }),
      );
    }
  });
}

/** Une corde ou une sangle qui fait le tour d'une charge, en travers de x. */
function strap(b: Builder, x: number, y: number, tall: number, deep: number, color = '#d9b36c', w = 0.011): void {
  b.use(color, { snow: 0.4 }).move(x, y, 0, () => b.size(1, tall, deep, () => b.roll(Math.PI / 2, () => b.lathe([[0.97, -w], [1, -w], [1.05, 0], [1, w], [0.97, w]], 12))));
}

/** Une hotte ou une corbeille d'osier, son bord roulé et son fond sombre. */
function basket(b: Builder, r: number, h: number, wicker: string, rim: string): void {
  b.use(wicker, { vary: 0.03, snow: 0.6 }).lathe([[r * 0.68, 0], [r * 0.95, h * 0.55], [r, h]], 11);
  b.use(mix(wicker, '#3a2618', 0.45), { snow: 0 }).move(0, h * 0.72, 0, () => b.lathe([[r * 0.96, 0], [0, 0.002]], 11));
  b.use(rim, { snow: 0.6 });
  for (const [y, k] of [[h, 1.06], [h * 0.45, 0.99]]) b.move(0, y, 0, () => b.lathe([[r * (k - 0.06), -0.011], [r * k, 0], [r * (k - 0.06), 0.013]], 11));
}

const apple = (b: Builder, r: number, color: string): void => {
  b.use(color, { vary: 0.06, snow: 0.2 }).ball(r, r * 0.92, r);
};

/** Un lingot : une barre à pans, couchée le long de x, dont les arêtes brillent. */
function ingot(b: Builder, size = 1): void {
  const [w, h, d] = [0.1 * size, 0.064 * size, 0.047 * size];
  const side = (n: Vec3, at: Vec3): Cut => [unit(n), dot(unit(n), at)];
  b.use(GOLD, { snow: 0.2 });
  hew(b, [[[0, 1, 0], h], [[0, -1, 0], 0], side([1, 0.3, 0], [w, 0, 0]), side([-1, 0.3, 0], [-w, 0, 0]), side([0, 0.3, 1], [0, 0, d]), side([0, 0.3, -1], [0, 0, -d])], GOLD, { soft: 0.0085 * size, edge: 0.45, vary: 0.09 });
}

/** Un moellon taillé. */
const block = (b: Builder, w: number, h: number, d: number, color = PALE[2] as string): void => {
  b.use(color, { vary: 0.05, snow: 1 }).box(w, h, d, { bevel: 0.016 });
};

/** Un outil debout : le manche monte depuis l'origine, le fer est au bout. */
function gear(b: Builder, kind: 'hammer' | 'axe' | 'pick', long: number): void {
  b.use(WOOD_PALE, { snow: 0.3 }).tube([[0, 0, 0], [0, long, 0]], [0.016, 0.013], 6);
  b.move(0, long - 0.02, 0, () => {
    b.use(STEEL, { snow: 0, vary: 0.03 });
    if (kind === 'hammer') b.box(0.13, 0.066, 0.06, { bevel: 0.011, middle: true });
    else if (kind === 'pick') b.tube([[-0.16, -0.055, 0], [-0.085, 0.006, 0], [0, 0.022, 0], [0.085, 0.006, 0], [0.16, -0.055, 0]], [0.004, 0.019, 0.025, 0.019, 0.004], 5);
    else {
      b.slab([[-0.03, 0.03], [-0.03, -0.034], [0.05, -0.05], [0.1, -0.08], [0.115, 0.005], [0.1, 0.075], [0.05, 0.04]], 0.026);
      b.use('#71808d', { snow: 0 }).box(0.05, 0.072, 0.046, { bevel: 0.007, middle: true });
    }
  });
}

/** Un morceau de minerai : une roche sombre d'où le cuivre dépasse. */
function nugget(b: Builder, size: number, k: number): void {
  const color = [COPPER, DARK[2], AMBER, DARK[0]][k % 4];
  b.use(color, { snow: 0.4 });
  pebble(b, size, color, { soft: 0, vary: 0.14, paint: (f) => (k % 2 && f.cut > 6 ? COPPER : undefined) }, 0.9);
}

type Good = 'food' | 'wood' | 'stone' | 'ore' | 'tools' | 'metal';

/** Ce que l'on porte sur le dos : même origine et même taille que chez Petit Peuple, une forme et une couleur par charge. */
const carried = (good: Good): MeshData => {
  const b = new Builder(1231);
  if (good === 'wood') {
    for (const [x, y, z, long, r] of [[0, 0.05, -0.05, 0.42, 0.05], [0.02, 0.048, 0.052, 0.38, 0.047], [-0.015, 0.132, -0.002, 0.44, 0.05]]) b.move(x, y, z, () => log(b, long, r));
    for (const x of [-0.1, 0.1]) strap(b, x, 0.086, 0.106, 0.112);
  } else if (good === 'stone') {
    // Une sangle serre chaque bloc.
    const strapped = (w: number, h: number, d: number, color: string): void => {
      block(b, w, h, d, color);
      b.use(LEATHER, { snow: 0.4 }).move(0, -0.005, 0, () => b.box(0.034, h + 0.012, d + 0.014, { bevel: 0.012 }));
    };
    strapped(0.27, 0.105, 0.17, PALE[0]);
    b.move(0.02, 0.105, 0, () => b.turn(0.12, () => strapped(0.19, 0.095, 0.145, FRESH)));
  } else if (good === 'food') {
    basket(b, 0.145, 0.12, '#d0a25c', '#93693a');
    const top = 0.125;
    b.move(-0.055, top + 0.012, -0.045, () => apple(b, 0.066, '#8fbf45'));
    b.move(0.06, top, -0.03, () => apple(b, 0.055, '#e2384c'));
    b.move(0.005, top + 0.004, 0.066, () => apple(b, 0.053, '#f0a236'));
    for (const [x, z] of [[0.085, 0.05], [-0.075, 0.05], [0.02, -0.095]]) b.use('#e2384c', { vary: 0.1, snow: 0.2 }).move(x, top - 0.004, z, () => b.ball(0.036, 0.034, 0.036, { detail: 0 }));
  } else if (good === 'ore') {
    basket(b, 0.148, 0.115, '#7d5537', '#4a3122');
    for (let k = 0; k < 8; k++) {
      const a = k * 2.4;
      const far = k ? 0.07 : 0;
      b.move(Math.sin(a) * far, k ? 0.122 : 0.165, Math.cos(a) * far, () => nugget(b, 0.076 + b.random() * 0.016, k));
    }
  } else if (good === 'tools') {
    // Une trousse de cuir d'où sortent les fers.
    b.use(LEATHER, { vary: 0.04, snow: 0.5 }).box(0.25, 0.12, 0.115, { bevel: 0.022, taper: 1.06 });
    b.use('#5f3820', { snow: 0.4 }).move(0, 0.052, 0, () => b.box(0.262, 0.026, 0.127, { bevel: 0.006 }));
    b.move(-0.075, 0.05, 0.012, () => b.roll(0.3, () => gear(b, 'hammer', 0.24)));
    b.move(0.07, 0.05, -0.014, () => b.roll(-0.3, () => gear(b, 'axe', 0.25)));
    b.move(0, 0.05, 0, () => gear(b, 'pick', 0.33));
  } else {
    b.use(WOOD_DARK, { snow: 0.5 }).box(0.3, 0.022, 0.2, { bevel: 0.006 });
    for (const [x, y, z, turn] of [[0, 0.022, -0.05, 0.03], [0.012, 0.022, 0.05, -0.04], [0, 0.084, 0, 0.12]]) b.move(x, y, z, () => b.turn(turn, () => ingot(b, 1.12)));
    strap(b, 0.0, 0.08, 0.1, 0.112, LEATHER, 0.012);
  }
  return b.build(0.3);
};

/** Une réserve au pied d'un dépôt, dans un rayon de 0,22 tuile. */
const pile = (good: Good): MeshData => {
  const b = new Builder(1241);
  if (good === 'wood') {
    const rows = [[-0.115, -0.038, 0.04, 0.118], [-0.078, 0.002, 0.082], [-0.038, 0.044]];
    b.turn(0.2, () => {
      rows.forEach((row, k) => row.forEach((z) => b.move((b.random() - 0.5) * 0.05, 0.036 + k * 0.066, z, () => log(b, 0.32 + b.random() * 0.05, 0.041))));
      // Deux piquets retiennent le tas.
      for (const z of [-0.172, 0.172]) b.use(WOOD_DARK, { snow: 0.6 }).tube([[0.07, -0.06, z], [0.075, 0.19, z * 1.04]], [0.016, 0.012], 5);
    });
  } else if (good === 'stone') {
    const blocks = [[-0.095, 0, -0.06, 0.1], [0.085, 0, -0.075, -0.08], [-0.02, 0, 0.075, 0.05], [-0.03, 0.094, -0.05, 0.3], [0.07, 0.094, 0.02, 1.4]];
    blocks.forEach(([x, y, z, turn], k) => b.move(x, y - 0.012, z, () => b.turn(turn, () => block(b, 0.165, 0.094, 0.115, [PALE[0], PALE[2], PALE[1], FRESH, PALE[2]][k]))));
    b.move(0.165, 0, 0.085, () => b.turn(0.7, () => b.pitch(-0.3, () => block(b, 0.12, 0.075, 0.09, PALE[0]))));
    rubble(b, 6, [0.15, 0.21], 0.04, [FRESH, PALE[1]], 0.01);
  } else if (good === 'food') {
    b.move(-0.07, 0, -0.05, () => {
      basket(b, 0.115, 0.105, '#d0a25c', '#93693a');
      for (const [x, z, r] of [[-0.04, -0.03, 0.044], [0.045, -0.02, 0.046], [0.005, 0.05, 0.044]]) b.move(x, 0.108, z, () => apple(b, r, '#e2384c'));
    });
    // Un sac de grain, noué.
    b.use('#e0c999', { vary: 0.03, snow: 0.7 }).move(0.105, -0.01, -0.06, () => b.lathe([[0.068, 0], [0.09, 0.055], [0.076, 0.125], [0.03, 0.16], [0.046, 0.19], [0, 0.182]], 9));
    b.use('#a5713e').move(0.105, 0.148, -0.06, () => b.lathe([[0.03, -0.008], [0.038, 0], [0.03, 0.008]], 7));
    // Un potiron et deux choux devant.
    b.use('#ee8f2f', { vary: 0.05, snow: 0.3 }).move(0.06, 0.055, 0.1, () => b.ball(0.078, 0.06, 0.078, { detail: 1, shape: (p) => 1 - 0.09 * Math.abs(Math.sin(Math.atan2(p[0], p[2]) * 2.5)) }));
    b.use('#6a8a3a').move(0.06, 0.105, 0.1, () => b.lathe([[0.014, 0], [0.008, 0.03], [0, 0.032]], 5));
    for (const [x, z, r] of [[-0.075, 0.125, 0.058], [0.17, 0.045, 0.045]]) b.move(x, r * 0.8, z, () => apple(b, r, '#93c24c'));
  } else if (good === 'ore') {
    // Un tas qui a coulé, plus haut au milieu.
    [0.12, 0.07, 0].forEach((far, row) => {
      const n = [8, 5, 1][row];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + row * 0.5 + b.random() * 0.3;
        b.move(Math.sin(a) * far, [0, 0.06, 0.12][row], Math.cos(a) * far, () => nugget(b, 0.1 + b.random() * 0.03, k + row));
      }
    });
    rubble(b, 6, [0.17, 0.2], 0.04, [COPPER, DARK[1], AMBER], 0);
  } else if (good === 'tools') {
    // Un billot où la hache est plantée, une caisse d'où dépassent les manches.
    b.move(0.1, 0, 0.07, () => {
      b.use('#8f6745', { snow: 0.6 }).lathe([[0.088, -0.04], [0.078, 0.02], [0.074, 0.095]], 9);
      b.use('#efcc98', { snow: 0.6 }).move(0, 0.095, 0, () => {
        b.lathe([[0.074, 0], [0, 0.002]], 9);
        rings(b, 0.074, '#cf9a5e', [0.42, 0.75], 9);
      });
      b.move(-0.115, 0.275, 0, () => b.roll(-2.2, () => gear(b, 'axe', 0.27)));
    });
    b.move(-0.085, 0, -0.06, () =>
      b.turn(0.35, () => {
        b.use(WOOD, { vary: 0.08, snow: 0.6 }).box(0.19, 0.12, 0.14, { bevel: 0.01, taper: 1.05 });
        b.use(WOOD_DARK, { snow: 0.4 });
        for (const y of [0.018, 0.092]) b.move(0, y, 0, () => b.box(0.203, 0.02, 0.153, { bevel: 0.004 }));
        b.move(-0.055, 0.08, 0.02, () => b.roll(0.28, () => gear(b, 'hammer', 0.2)));
        b.move(0.04, 0.08, -0.02, () => b.roll(-0.2, () => gear(b, 'pick', 0.25)));
      }),
    );
  } else {
    // Des lingots croisés sur deux traverses.
    b.turn(0.25, () => {
      for (const x of [-0.1, 0.1]) b.use(WOOD_DARK, { snow: 0.5 }).move(x, -0.02, 0, () => b.box(0.05, 0.05, 0.34, { bevel: 0.008 }));
      for (const z of [-0.105, 0, 0.105]) b.move((b.random() - 0.5) * 0.03, 0.03, z, () => ingot(b, 1.35));
      for (const x of [-0.06, 0.055]) b.move(x, 0.114, (b.random() - 0.5) * 0.02, () => b.turn(Math.PI / 2, () => ingot(b, 1.35)));
      b.move(0, 0.198, 0.01, () => b.turn(0.3, () => ingot(b, 1.35)));
    });
  }
  return b.build(0.5);
};

const each = (name: string, goods: readonly Good[], make: (g: Good) => MeshData): Record<string, () => MeshData> => Object.fromEntries(goods.map((g) => [`${name}:${g}`, () => make(g)]));
const GOODS: readonly Good[] = ['food', 'wood', 'stone', 'ore', 'tools', 'metal'];

export const RESOURCES: Record<string, () => MeshData> = {
  ...many('stone', 3, (v) => stone(v, false)),
  ...many('ore', 3, (v) => ore(v, false)),
  ...many('coal', 3, coal),
  ...many('oil', 3, oil),
  ...many('uranium', 3, uranium),
  ...many('crystal', 3, crystal),
  ...many('stoneLow', 3, (v) => stone(v, true)),
  ...many('oreLow', 3, (v) => ore(v, true)),
  ...many('berriesLow', 2, berriesLow),
  ...many('stump', 3, stump),
  ...each('carried', GOODS, carried),
  ...each('pile', GOODS, pile),
};
