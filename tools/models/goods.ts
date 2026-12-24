import { clamp, cross, dot, lerp, smoothstep, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from './lib/engine/mesh.ts';

/**
 * Les huit matières des époques. Le tas sert d'image dans la barre du haut : peu d'éléments, gros, et une couleur
 * chacun. La charge est ce qu'un colon porte : mêmes origine et taille que dans `resources.ts`.
 */

/** `SHEEN` : le ciel se reflète, comme sur une vitre. `INNER` : la pierre luit du dedans. */
const SHEEN: Glow = 1;
const INNER: Glow = 3;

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
const times = (hex: string, k: number): Vec3 => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Vec3;
const blend = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];

/** Le bloc que laissent tous ces coups de scie. */
function carve(cuts: readonly Cut[]): Facet[] {
  const seen: Vec3[] = [];
  // Deux coins presque confondus n'en font qu'un : pas d'éclats invisibles.
  const snap = (p: Vec3): Vec3 => {
    const known = seen.find((q) => Math.hypot(...sub(p, q)) < 0.006);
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
  /** La couleur d'une arête, selon l'endroit où elle court. */
  trim?: (at: Vec3) => string;
  /** Les arêtes renvoient le ciel. */
  shine?: boolean;
  /** Garde ses arêtes même dans la version allégée. */
  keep?: boolean;
}

/** Une face, en éventail depuis son coin le plus franc. */
function flat(b: Builder, ring: readonly Vec3[], color: Vec3): void {
  const n = ring.length;
  const sharp = ring.map((p, k) => Math.hypot(...cross(sub(ring[(k + 1) % n], p), sub(ring[(k + 2) % n], p))));
  const first = sharp.indexOf(Math.max(...sharp));
  if (sharp[first] > 1e-7) b.face(ring.map((_, k) => ring[(first + k) % n]), 1, color);
}

/** Pose un bloc taillé : de grandes faces nettes, et des arêtes rabattues qui prennent la lumière. */
function hew(b: Builder, cuts: readonly Cut[], color: string, skin: Skin = {}): Facet[] {
  const { soft = 0.022, edge = 0.22, vary = 0.07, paint, trim, shine = false, keep = false } = skin;
  const luck = cuts.map(() => 1 + (b.random() - 0.5) * 2 * vary);
  const facets = carve(cuts);
  const hues = facets.map((f) => paint?.(f) ?? color);
  const tones = facets.map((f, k) => times(hues[k], luck[f.cut] * (0.95 + 0.07 * f.n[1])));
  if (soft === 0 || (far() && !keep)) {
    facets.forEach((f, k) => flat(b, f.ring, tones[k]));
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
  facets.forEach((_, k) => flat(b, inner[k], tones[k]));
  if (shine) b.use(color, { snow: 0.3, glow: SHEEN });
  const bright = (i: number, at: Vec3): Vec3 => (trim ? times(trim(at), 1) : times(mix(hues[i], '#fff6e4', edge), 1.04));
  const corners = new Map<Vec3, Array<readonly [Vec3, Vec3, number]>>();
  facets.forEach((f, i) =>
    f.ring.forEach((p, k) => {
      corners.set(p, [...(corners.get(p) ?? []), [inner[i][k], f.n, i]]);
      const m = (k + 1) % f.ring.length;
      facets.forEach((g, j) => {
        const at = j > i ? g.ring.findIndex((q, s) => q === f.ring[m] && g.ring[(s + 1) % g.ring.length] === p) : -1;
        if (at >= 0) flat(b, [inner[i][m], inner[i][k], inner[j][(at + 1) % g.ring.length], inner[j][at]], bright(i, middle([p, f.ring[m]])));
      });
    }),
  );
  for (const [p, around] of corners) {
    if (around.length < 3) continue;
    const out = unit(around.reduce<Vec3>((s, [, n]) => along(s, n, 1), [0, 0, 0]));
    const u = unit(cross(Math.abs(out[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], out));
    const v = cross(out, u);
    const heart = middle(around.map(([q]) => q));
    const turn = (q: Vec3): number => Math.atan2(dot(sub(q, heart), v), dot(sub(q, heart), u));
    flat(b, around.map(([q]) => q).sort((q, r) => turn(q) - turn(r)), bright(around[0][2], p));
  }
  return facets;
}

/** Un coup de scie qui passe par ce point. */
const saw = (n: Vec3, at: Vec3): Cut => [unit(n), dot(unit(n), at)];

/** Un morceau de roche : des flancs inégaux, un dessus de travers, des coins sautés. */
function lump(b: Builder, w: number, h: number, d: number, sides = 5, chips = 3, wild = 0.18, taper = 0.2): Cut[] {
  const any = (k: number): number => (b.random() - 0.5) * 2 * k;
  const top = unit([any(wild), 1, any(wild)]);
  const cuts: Cut[] = [[top, h * top[1]], [[0, -1, 0], 0]];
  const spin = b.random() * 6;
  for (let k = 0; k < sides; k++) {
    const a = spin + ((k + any(wild * 1.2)) / sides) * Math.PI * 2;
    cuts.push(saw([Math.sin(a), taper + any(wild * 0.6), Math.cos(a)], [(Math.sin(a) * w) / 2, h * 0.35, (Math.cos(a) * d) / 2]));
  }
  for (let k = 0; k < chips; k++) {
    const a = ((k + b.random()) / chips) * Math.PI * 2 + 0.7;
    const n = unit([Math.sin(a), 0.35 + b.random() * 0.75, Math.cos(a)]);
    cuts.push([n, (Math.abs(n[0]) * w * 0.5 + n[1] * h + Math.abs(n[2]) * d * 0.5) * (0.76 + b.random() * 0.12)]);
  }
  return cuts;
}

// ------------------------------------------------------------ poser

/** Le studio photographie de trois quarts : ici x va vers sa droite et z vers lui, à `turn` près. */
const posed = (b: Builder, turn: number, draw: () => void): void => {
  b.turn(turn - 0.62, draw);
};

/** Une fois le modèle fait, repeint chaque sommet selon sa place. */
function wash(m: MeshData, brush: (p: Vec3, c: Vec3, glow: number) => Vec3): MeshData {
  for (let k = 0; k < m.pos.length / 3; k++) {
    const c = brush([m.pos[k * 3], m.pos[k * 3 + 1], m.pos[k * 3 + 2]], [m.col[k * 4], m.col[k * 4 + 1], m.col[k * 4 + 2]], m.mat[k * 4 + 2]);
    for (let a = 0; a < 3; a++) m.col[k * 4 + a] = clamp(Math.round(c[a]), 0, 255);
  }
  return m;
}

// ------------------------------------------------------------ brique

const CLAY = ['#b23a2c', '#8f2b24', '#c44835', '#a83328'] as const;

/** Une brique, un peu gauchie ; `chip` lui fait sauter le coin de devant, `thumb` y laisse un pouce. */
function brick(b: Builder, color: string, size = 1, chip = 0, thumb = false): void {
  const [w, h, d] = [0.19 * size, 0.094 * size, 0.116 * size];
  const any = (): number => (b.random() - 0.5) * 0.05;
  const cuts: Cut[] = [saw([any(), 1, any()], [0, h, 0]), [[0, -1, 0], 0], saw([1, any(), any()], [w / 2, 0, 0]), saw([-1, any(), any()], [-w / 2, 0, 0]), saw([any(), any(), 1], [0, 0, d / 2]), saw([any(), any(), -1], [0, 0, -d / 2])];
  if (chip) cuts.push(saw([chip * 0.9, 0.8, 1], [chip * (w / 2 - 0.03 * size), h - 0.028 * size, d / 2 - 0.012 * size]));
  b.use(color, { snow: 0.8 });
  hew(b, cuts, color, { soft: 0.009 * size, edge: 0.26, vary: 0.06, paint: (f) => (f.cut === 6 ? '#ee9468' : undefined) });
  if (!thumb) return;
  // Le creux du pouce : un fond sombre, la lèvre d'argile qu'il a poussée.
  b.move(-0.02 * size, h, 0.006, () =>
    b.turn(0.35, () =>
      b.size(1.75 * size, 1, size, () => {
        b.use(mix(color, '#ffd9b0', 0.4), { snow: 0.8, vary: 0 }).lathe([[0.03, 0], [0.026, 0.0035], [0, 0.003]], 12);
        b.use(mix(color, '#4a1408', 0.4), { snow: 0.8, vary: 0 }).move(0.001, 0.001, -0.0035, () => b.lathe([[0.0225, 0.004], [0, 0.004]], 12));
      }),
    ),
  );
}

const brickPile = (): MeshData => {
  const b = new Builder(1301);
  posed(b, -0.42, () => {
    b.move(-0.1, 0, -0.05, () => b.turn(0.04, () => brick(b, CLAY[1])));
    b.move(0.1, 0, -0.055, () => b.turn(-0.05, () => brick(b, CLAY[0])));
    b.move(-0.004, 0.095, -0.05, () => b.turn(0.08, () => brick(b, CLAY[2], 1, -1, true)));
    // La quatrième a glissé devant, de biais.
    b.move(0.055, 0, 0.115, () => b.turn(0.42, () => brick(b, CLAY[3], 1, 1)));
  });
  return b.build(0.5);
};

const brickLoad = (): MeshData => {
  const b = new Builder(1302);
  // Sur une planche, deux en long et deux en travers.
  b.use('#74502f', { snow: 0.5 }).box(0.29, 0.02, 0.215, { bevel: 0.006 });
  b.move(-0.004, 0.02, -0.056, () => b.turn(0.03, () => brick(b, CLAY[1], 0.98)));
  b.move(0.008, 0.02, 0.058, () => b.turn(-0.05, () => brick(b, CLAY[0], 0.98, 1)));
  b.move(-0.06, 0.113, 0.004, () => b.turn(Math.PI / 2 + 0.06, () => brick(b, CLAY[2], 0.98)));
  b.move(0.063, 0.113, -0.004, () => b.turn(Math.PI / 2 - 0.1, () => brick(b, CLAY[3], 0.98)));
  return b.build(0.3);
};

// ------------------------------------------------------------ étoffe

const WOAD = '#5f97dc';
const MADDER = '#c42c49';
const LINEN = '#f3e3bf';

/** Une bande : sa part de la largeur, sa couleur. */
type Band = readonly [share: number, color: string];

/** Une étoffe épaisse qui suit ce chemin de [z, y], large le long de x, rayée dans sa longueur. */
function drape(b: Builder, path: ReadonlyArray<readonly [number, number]>, wide: number, thick: number, bands: readonly Band[]): void {
  const norm = path.map((_, k): readonly [number, number] => {
    const [p, q] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
  });
  const at = (k: number, s: number, x: number): Vec3 => [x, path[k][1] + (norm[k][1] * s * thick) / 2, path[k][0] + (norm[k][0] * s * thick) / 2];
  const total = bands.reduce((s, [w]) => s + w, 0);
  let x = -wide / 2;
  bands.forEach(([share, color], i) => {
    const to = x + (share / total) * wide;
    b.use(color, { snow: 0.5, vary: 0.03 });
    for (let k = 1; k < path.length; k++) {
      b.face([at(k - 1, 1, x), at(k, 1, x), at(k, 1, to), at(k - 1, 1, to)]);
      b.face([at(k - 1, -1, x), at(k - 1, -1, to), at(k, -1, to), at(k, -1, x)], 0.86);
      if (i === 0) b.face([at(k - 1, -1, x), at(k, -1, x), at(k, 1, x), at(k - 1, 1, x)], 1.08);
      if (i === bands.length - 1) b.face([at(k - 1, -1, to), at(k - 1, 1, to), at(k, 1, to), at(k, -1, to)], 1.08);
    }
    const last = path.length - 1;
    b.face([at(0, -1, x), at(0, 1, x), at(0, 1, to), at(0, -1, to)]);
    b.face([at(last, -1, x), at(last, -1, to), at(last, 1, to), at(last, 1, x)]);
    x = to;
  });
}

/** Un rouleau couché le long de x : ses bandes, et sa spirale aux deux bouts. */
function bolt(b: Builder, long: number, r: number, color: string, bands: ReadonlyArray<readonly [from: number, to: number, color: string]>, around = 14, turns = 2.4): void {
  b.roll(Math.PI / 2, () => {
    b.use(color, { snow: 0.5, vary: 0.02 }).move(0, -long / 2, 0, () => b.lathe([[r, 0], [r, long]], around));
    for (const [from, to, hue] of bands) b.use(hue, { snow: 0.5, vary: 0.02 }).lathe([[r + 0.002, from * long], [r + 0.002, to * long]], around);
    for (const end of [0, Math.PI]) {
      b.roll(end, () =>
        b.move(0, long / 2, 0, () => {
          b.use(mix(color, '#ffffff', 0.34), { snow: 0.4, vary: 0 }).lathe([[r + 0.002, 0], [0, 0.001]], around);
          b.use(mix(color, '#1a1030', 0.42), { snow: 0.4, vary: 0 });
          const n = Math.round(turns * 9);
          const at = (k: number, w: number): Vec3 => {
            const a = (k / n) * turns * Math.PI * 2;
            const far = r * (0.93 - 0.74 * (k / n)) + w;
            return [Math.cos(a) * far, 0.004, Math.sin(a) * far];
          };
          for (let k = 0; k < n; k++) b.face([at(k, -r * 0.05), at(k + 1, -r * 0.05), at(k + 1, r * 0.05), at(k, r * 0.05)]);
        }),
      );
    }
  });
}

const clothPile = (): MeshData => {
  const b = new Builder(1311);
  posed(b, 0.62, () => {
    // La pièce pliée, dessous : trois plis serrés, une lisière de lin et de garance.
    const folds: Array<readonly [number, number]> = [[-0.12, 0.02], [0.125, 0.02], [0.147, 0.035], [0.125, 0.05], [-0.12, 0.05], [-0.14, 0.065], [-0.12, 0.08], [0.13, 0.08]];
    b.move(0, -0.004, 0.02, () => drape(b, folds, 0.36, 0.028, [[0.05, WOAD], [0.05, LINEN], [0.1, MADDER], [0.05, LINEN], [0.5, WOAD], [0.05, LINEN], [0.1, MADDER], [0.05, LINEN], [0.05, WOAD]]));
  });
  posed(b, 0.62, () => {
    b.move(0, 0.172, -0.075, () => bolt(b, 0.4, 0.08, WOAD, [[-0.4, -0.35, LINEN], [0.35, 0.4, LINEN]]));
    b.move(0.01, 0.16, 0.078, () => bolt(b, 0.38, 0.068, MADDER, [[-0.4, -0.35, LINEN], [0.35, 0.4, LINEN]]));
  });
  return b.build(0.45);
};

const clothLoad = (): MeshData => {
  const b = new Builder(1312);
  b.move(0, 0.075, -0.062, () => bolt(b, 0.42, 0.075, WOAD, [[-0.4, -0.33, LINEN], [0.33, 0.4, LINEN]], 11, 1.6));
  b.move(0.01, 0.07, 0.082, () => bolt(b, 0.38, 0.068, MADDER, [[-0.4, -0.33, LINEN], [0.33, 0.4, LINEN]], 11, 1.6));
  return b.build(0.3);
};

// ------------------------------------------------------------ houille

/** Les tons du gisement, tirés vers le bleu : sur un fond sombre, ce sont ses cassures que l'on voit. */
const SOOT = ['#3e4456', '#1d1e27', '#2b303e', '#1a1b22', '#3a4153', '#22242d', '#2d3240'] as const;
const GLINT = '#707d98';
const TIN = '#6d8299';

/** Un bloc de houille : des cassures nettes, dont une ou deux miroitent. */
function coalLump(b: Builder, w: number, h: number, d: number, soft = 0.009): void {
  const cuts = lump(b, w, h, d, 5, 3, 0.24, 0.16);
  b.use(SOOT[0], { snow: 0.4 });
  hew(b, cuts, SOOT[0], { soft, vary: 0.12, shine: true, paint: (f) => (f.cut > 6 ? GLINT : SOOT[f.cut]), trim: () => '#8798b8' });
}

/** Un seau de tôle : son jonc, son bord roulé, son anse rabattue sur le côté. */
function pail(b: Builder, r: number, h: number, around = 16, foot = 0.72): void {
  const at = (y: number, out = 0): readonly [number, number] => [r * lerp(foot, 1, y / h) + out, y];
  b.use(TIN, { snow: 0.4, vary: 0 }).lathe([[r * foot, 0], at(h)], around);
  b.use('#1c202b', { snow: 0, vary: 0 }).lathe([[r * 0.97, h], [r * 0.84, h * 0.62], [0, h * 0.58]], around);
  b.use(mix(TIN, '#dcebf9', 0.55), { snow: 0.4, vary: 0 });
  b.lathe([at(h * 0.94, -0.002), at(h * 0.94, 0.009), at(h * 1.05, 0.009), at(h * 1.05, -0.01)], around);
  b.lathe([at(h * 0.3, -0.002), at(h * 0.36, 0.006), at(h * 0.42, -0.002)], around);
  const hang = Array.from({ length: 9 }, (_, k): Vec3 => {
    const a = (k / 8 - 0.5) * Math.PI;
    return [Math.sin(a) * r * 1.07, h * (0.93 - 0.42 * Math.cos(a)), Math.cos(a) * r * 1.1];
  });
  b.tube(hang, r * 0.045, 5);
}

const coalPile = (): MeshData => {
  const b = new Builder(1331);
  posed(b, 0, () => {
    b.move(-0.115, 0, 0.03, () => coalLump(b, 0.2, 0.14, 0.19));
    b.move(0.105, 0, 0.05, () => coalLump(b, 0.22, 0.15, 0.2));
    b.move(-0.01, 0, -0.1, () => coalLump(b, 0.26, 0.17, 0.2));
    b.move(-0.005, 0.12, -0.02, () => coalLump(b, 0.23, 0.15, 0.2));
    b.move(-0.01, 0, 0.18, () => coalLump(b, 0.12, 0.08, 0.11, 0.007));
  });
  return b.build(0.3);
};

const coalLoad = (): MeshData => {
  const b = new Builder(1327);
  pail(b, 0.145, 0.13, 11);
  b.move(-0.05, 0.065, 0.015, () => coalLump(b, 0.12, 0.14, 0.12, 0.008));
  b.move(0.048, 0.065, -0.01, () => coalLump(b, 0.12, 0.17, 0.12, 0.008));
  return b.build(0.3);
};

// ------------------------------------------------------------ acier

const BEAM = '#6f90b4';
const SHORN = '#a8c6e4';

/** Un profilé couché le long de z : le contour, les morceaux convexes de sa coupe, et un chanfrein qui brille au bout. */
function girder(b: Builder, outline: ReadonlyArray<readonly [number, number]>, caps: ReadonlyArray<readonly number[]>, long: number, color: string, tops: Readonly<Record<number, string>> = {}): void {
  const n = outline.length;
  const chamfer = 0.006;
  // Le contour, rentré d'un chanfrein : chaque côté recule, les coins suivent.
  const inset = outline.map(([x, y], k): readonly [number, number] => {
    const [p, q] = [outline[(k + n - 1) % n], outline[(k + 1) % n]];
    const [a, c] = [Math.hypot(x - p[0], y - p[1]), Math.hypot(q[0] - x, q[1] - y)];
    const [u, v] = [[(x - p[0]) / a, (y - p[1]) / a], [(q[0] - x) / c, (q[1] - y) / c]];
    const bend = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(bend) < 0.05) return [x - v[1] * chamfer, y + v[0] * chamfer];
    return [x + ((v[0] - u[0]) * chamfer) / bend, y + ((v[1] - u[1]) * chamfer) / bend];
  });
  const z = long / 2;
  const side = times(color, 0.97 + b.random() * 0.06);
  b.use(color, { snow: 0.5, vary: 0 });
  outline.forEach(([x, y], k) => {
    const [u, v] = outline[(k + 1) % n];
    b.face([[x, y, z - chamfer], [x, y, chamfer - z], [u, v, chamfer - z], [u, v, z - chamfer]], 1, tops[k] ? times(tops[k], 1) : side);
  });
  for (const s of [1, -1]) {
    const put = (ring: Vec3[], c: string): void => {
      flat(b, s > 0 ? ring : ring.reverse(), times(c, 1));
    };
    b.use(SHORN, { snow: 0.3, glow: SHEEN });
    outline.forEach(([x, y], k) => {
      const j = (k + 1) % n;
      put([[x, y, s * (z - chamfer)], [outline[j][0], outline[j][1], s * (z - chamfer)], [inset[j][0], inset[j][1], s * z], [inset[k][0], inset[k][1], s * z]], '#dcebf9');
    });
    for (const cap of caps) put(cap.map((k): Vec3 => [inset[k][0], inset[k][1], s * z]), SHORN);
  }
}

/** Une poutrelle en I, sur sa semelle. */
function beam(b: Builder, long: number, w = 0.15, h = 0.17, color = BEAM): void {
  const [f, t] = [h * 0.19, w * 0.125];
  const o = w / 2;
  girder(b, [[-o, 0], [o, 0], [o, f], [t, f], [t, h - f], [o, h - f], [o, h], [-o, h], [-o, h - f], [-t, h - f], [-t, f], [-o, f]], [[0, 1, 2, 3, 10, 11], [10, 3, 4, 9], [7, 8, 9, 4, 5, 6]], long, color, { 6: mix(color, '#ffffff', 0.22) });
}

/** Un bout de rail : le patin, l'âme, et la table que les roues ont polie. */
function rail(b: Builder, long: number): void {
  const outline = [[-0.062, 0], [0.062, 0], [0.062, 0.014], [0.013, 0.036], [0.013, 0.09], [0.034, 0.1], [0.034, 0.128], [0.022, 0.14], [-0.022, 0.14], [-0.034, 0.128], [-0.034, 0.1], [-0.013, 0.09], [-0.013, 0.036], [-0.062, 0.014]] as const;
  girder(b, outline, [[0, 1, 2, 3, 12, 13], [12, 3, 4, 11], [11, 4, 5, 6, 7, 8, 9, 10]], long, '#6d7f94', { 7: '#cfe0f0', 6: '#b4c9de', 8: '#b4c9de' });
}

const steelPile = (): MeshData => {
  const b = new Builder(1331);
  posed(b, -0.55, () =>
    b.size(0.88, 0.88, 0.88, () => {
      b.move(-0.115, 0, 0, () => beam(b, 0.36));
      b.move(0.055, 0, -0.02, () => beam(b, 0.36));
      b.move(-0.03, 0.172, -0.01, () => b.turn(0.06, () => beam(b, 0.36, 0.15, 0.17, '#7d9ec2')));
      b.move(0.205, 0, 0.02, () => b.turn(-0.08, () => rail(b, 0.36)));
    }),
  );
  return b.build(0.4);
};

const steelLoad = (): MeshData => {
  const b = new Builder(1332);
  b.turn(Math.PI / 2, () => {
    b.move(-0.055, 0, 0, () => beam(b, 0.44, 0.1, 0.115));
    b.move(0.055, 0, 0.02, () => beam(b, 0.44, 0.1, 0.115));
    b.move(0, 0.116, -0.01, () => beam(b, 0.44, 0.1, 0.115, '#7d9ec2'));
  });
  return b.build(0.3);
};

// ------------------------------------------------------------ pétrole

const DRUM = '#2fa98c';
const TAR = '#0e0b11';
const FILM = ['#7a3aa6', '#2f62d0', '#20b0a8', '#e0b23c', '#d0508c'] as const;

/** Un baril de tôle : deux nervures, deux cercles, un couvercle en creux et ses deux bouchons. */
function drum(b: Builder, r: number, h: number, around = 16): void {
  const rib = r * 0.07;
  b.use(DRUM, { snow: 0.4, vary: 0 });
  b.lathe([[0, 0.01], [r, 0.01], [r, h * 0.31], [r + rib, h * 0.335], [r, h * 0.36], [r, h * 0.64], [r + rib, h * 0.665], [r, h * 0.69], [r, h]], around);
  b.use(mix(DRUM, '#ffffff', 0.3), { snow: 0.4, vary: 0 });
  b.lathe([[r - 0.01, 0], [r + rib, 0], [r + rib, 0.02], [r, 0.022]], around);
  b.lathe([[r, h - 0.02], [r + rib, h - 0.018], [r + rib, h + 0.004], [r - 0.014, h + 0.004], [r - 0.016, h - 0.012]], around);
  b.use(mix(DRUM, '#0c4a40', 0.25), { snow: 0.4, vary: 0 }).lathe([[r - 0.012, h - 0.012], [0, h - 0.012]], around);
}

/** Une mare noire, plate, qui s'étale. */
const POOL = 0.012;
function puddle(b: Builder, r: number, stretch: number, around = 20): void {
  const wob = (a: number): number => 1 + 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5);
  const rings = [[0.3, POOL], [0.74, POOL], [0.92, POOL], [1, 0]] as const;
  const at = (k: number, s: number): Vec3 => {
    const a = (s / around) * Math.PI * 2;
    const far = r * rings[k][0] * wob(a);
    return [Math.sin(a) * far * stretch, rings[k][1], Math.cos(a) * far];
  };
  b.use(TAR, { snow: 0, vary: 0, glow: SHEEN });
  for (let k = 1; k < rings.length; k++) for (let s = 0; s < around; s++) b.face([at(k - 1, s), at(k, s), at(k, s + 1), at(k - 1, s + 1)]);
}

/** Le film d'arc-en-ciel : franc au bord de la mare, à peine un reflet violet et bleu sur la coulée. */
const film = (m: MeshData): MeshData =>
  wash(m, ([x, y, z], c) => {
    if (c[0] + c[1] + c[2] > 90) return c;
    if (Math.abs(y - POOL) > 0.0005) return y > POOL ? blend(c, blend(rgb(FILM[0]), rgb(FILM[1]), 0.5 + 0.5 * Math.sin(y * 24 + x * 14)), 0.1) : c;
    const swirl = (Math.atan2(x, z) / Math.PI) * 5 + Math.hypot(x, z) * 9 + 20;
    const [k, f] = [Math.floor(swirl), swirl % 1];
    const share = 0.95 * Math.exp(-(((Math.hypot(x, z) - 0.188) / 0.042) ** 2));
    return blend(c, blend(rgb(FILM[k % 5]), rgb(FILM[(k + 1) % 5]), f), share);
  });

/** Le noir qui déborde : une nappe passe le bord et descend en gouttes inégales, [où, largeur, longueur]. */
function ooze(b: Builder, r: number, h: number, from: number, to: number, drops: ReadonlyArray<readonly [number, number, number]>, columns = 36): void {
  const [mid, half] = [(from + to) / 2, (to - from) / 2];
  const rows = (a: number): ReadonlyArray<readonly [number, number]> => {
    // Épaisse au milieu, la nappe s'amincit et rentre sous la tôle à ses deux bouts.
    const e = Math.sqrt(Math.max(0, 1 - ((a - mid) / half) ** 2));
    const fat = 0.017 * Math.min(1, e * 1.6) - 0.005;
    // Chaque goutte a les flancs droits et le bout rond.
    const drip = (off: number, w: number, long: number): number => (Math.abs(off) < w ? long - w * r * (1 - Math.sqrt(1 - (off / w) ** 2)) : 0);
    const low = drops.reduce((s, [at, w, long]) => Math.max(s, drip(a - at, w, long)), 0.04 * e);
    return [[r * (0.92 - 0.55 * e), h - 0.006], [r * 0.92, h - 0.005], [r * 0.97, h + 0.004 + fat], [r * 1.07 + fat, h + fat * 0.6], [r * 1.07 + fat, h - 0.022], [r + fat + 0.004, h - 0.032], [r + fat + 0.004, h - 0.032 - low * 0.94], [r * 0.98, h - 0.036 - low]];
  };
  b.use(TAR, { snow: 0, vary: 0 });
  const at = (s: number, k: number): Vec3 => {
    const a = lerp(from, to, s / columns);
    const [far, y] = rows(a)[k];
    return [Math.sin(a) * far, y, Math.cos(a) * far];
  };
  for (let s = 0; s < columns; s++) for (let k = 1; k < 8; k++) flat(b, [at(s, k), at(s + 1, k), at(s + 1, k - 1), at(s, k - 1)], times(TAR, 1));
}

const oilPile = (): MeshData => {
  const b = new Builder(1341);
  const [r, h] = [0.15, 0.36];
  posed(b, 0, () => {
    b.move(0.03, 0, 0.05, () => puddle(b, 0.195, 1.15));
    drum(b, r, h);
    b.use('#e8eef0', { snow: 0.3, vary: 0 }).move(0.06, h - 0.012, -0.05, () => b.cylinder(0.028, 0.025, 0.024, 8));
    ooze(b, r, h, -1.05, 0.75, [[-0.3, 0.19, 0.21], [0.16, 0.15, 0.115], [-0.73, 0.14, 0.085], [0.5, 0.11, 0.06]]);
  });
  return film(b.build(0.4));
};

const oilLoad = (): MeshData => {
  const b = new Builder(1342);
  const r = 0.112;
  // Un petit fût couché ; la bonde du dessus a fui des deux côtés.
  b.move(0, r + 0.008, 0, () => {
    b.roll(Math.PI / 2, () => b.move(0, -0.19, 0, () => drum(b, r, 0.38, 11)));
    b.use(TAR, { snow: 0, vary: 0 });
    const at = (a: number): Vec3 => [0.01 - a * 0.012, Math.cos(a) * r * 1.03, Math.sin(a) * r * 1.03];
    b.tube([-1.3, -0.95, -0.5, 0, 0.5, 1, 1.45].map(at), [0.026, 0.02, 0.026, 0.04, 0.03, 0.022, 0.028], 6);
    for (const [a, k] of [[-1.3, 0.029], [1.45, 0.033]]) b.move(...at(a), () => b.ball(k, k * 1.25, k * 0.8, { detail: 0 }));
  });
  return film(b.build(0.3));
};

// ------------------------------------------------------------ plastique

const [YELLOW, CORAL, TEAL] = ['#ffcf1f', '#ff5a4c', '#17c3c0'] as const;

/** Un reflet blanc et net, posé sur un objet tourné : c'est lui qui dit le plastique. */
function gleam(b: Builder, [r0, y0]: readonly [number, number], [r1, y1]: readonly [number, number], from: number, to: number, steps = 1): void {
  const at = (r: number, y: number, k: number): Vec3 => {
    const a = lerp(from, to, k / steps);
    return [Math.sin(a) * (r + 0.003), y, Math.cos(a) * (r + 0.003)];
  };
  b.use('#ffffff', { snow: 0, vary: 0, glow: SHEEN });
  for (let k = 0; k < steps; k++) b.face([at(r0, y0, k), at(r0, y0, k + 1), at(r1, y1, k + 1), at(r1, y1, k)]);
}

/** Un bol moulé, à bord roulé. */
function bowl(b: Builder, r: number, h: number, color: string, around = 18): void {
  b.use(color, { snow: 0.3, vary: 0 });
  b.lathe([[r * 0.52, 0], [r * 0.56, h * 0.1], [r * 0.8, h * 0.4], [r * 0.96, h]], around);
  b.use(mix(color, '#ffffff', 0.35), { snow: 0.3, vary: 0 }).lathe([[r * 0.95, h * 0.93], [r * 1.03, h * 0.96], [r * 1.03, h * 1.04], [r * 0.93, h * 1.05]], around);
  b.use(mix(color, '#3a1030', 0.25), { snow: 0, vary: 0 }).lathe([[r * 0.94, h * 1.04], [r * 0.6, h * 0.4], [0, h * 0.36]], around);
}

/** Le canard du bain : une pièce, un moule, un sourire. */
function duck(b: Builder, k: number, detail = 2): void {
  b.size(k, k, k, () => {
    b.use(YELLOW, { snow: 0.3, vary: 0 });
    // La queue se relève derrière.
    b.move(0, 0.42, 0, () => b.ball(0.5, 0.42, 0.62, { detail, shape: ([, y, z]) => (z < -0.2 && y > 0 ? 1 - 0.35 * z * y : 1) }));
    b.move(0, 1.0, 0.3, () => b.ball(0.35, 0.34, 0.35, { detail }));
    // Un reflet sur le front.
    if (detail > 1) b.use('#fff8dc', { snow: 0, vary: 0 }).move(-0.1, 1.27, 0.42, () => b.ball(0.1, 0.055, 0.08, { detail: 1 })).use(YELLOW, { snow: 0.3, vary: 0 });
    for (const s of [-1, 1]) b.move(s * 0.44, 0.5, -0.08, () => b.roll(s * -0.25, () => b.ball(0.14, 0.22, 0.34, { detail: detail - 1 })));
    b.use('#ff7a1f', { snow: 0, vary: 0 }).move(0, 0.94, 0.66, () => b.ball(0.18, 0.07, 0.2, { detail: detail - 1 }));
    b.use('#1b1a22', { snow: 0, vary: 0 });
    for (const s of [-1, 1]) b.move(s * 0.17, 1.08, 0.59, () => b.ball(0.055, 0.08, 0.05, { detail: detail - 1 }));
  });
}

/** Un flacon moulé, son bouchon vissé. */
function flask(b: Builder, r: number, h: number, color: string): void {
  b.use(color, { snow: 0.3, vary: 0 }).lathe([[r * 0.9, 0], [r, h * 0.05], [r, h * 0.5], [r * 0.86, h * 0.64], [r * 0.42, h * 0.76], [r * 0.4, h * 0.82]], 14);
  b.use('#fff4e2', { snow: 0.3, vary: 0 }).lathe([[r * 0.52, h * 0.8], [r * 0.5, h], [0, h]], 10);
  b.use(YELLOW, { snow: 0.3, vary: 0 }).lathe([[r * 1.015, h * 0.42], [r * 1.015, h * 0.49]], 14);
}

const plasticPile = (): MeshData => {
  const b = new Builder(1352);
  posed(b, 0, () => {
    bowl(b, 0.2, 0.13, CORAL, 22);
    gleam(b, [0.2 * 0.875, 0.13 * 0.68], [0.2 * 0.909, 0.13 * 0.81], -1.0, -0.3, 4);
    b.move(0.085, 0.05, -0.05, () =>
      b.roll(-0.2, () => {
        flask(b, 0.072, 0.34, TEAL);
        gleam(b, [0.072, 0.172], [0.063, 0.215], -0.42, -0.16);
      }),
    );
    b.move(-0.055, 0.085, 0.045, () => b.turn(-0.55, () => duck(b, 0.2)));
  });
  return b.build(0.4);
};

const plasticLoad = (): MeshData => {
  const b = new Builder(1354);
  bowl(b, 0.148, 0.105, CORAL, 11);
  b.move(0, 0.07, -0.02, () => b.turn(-0.4, () => duck(b, 0.155, 1)));
  return b.build(0.3);
};

// ------------------------------------------------------------ cristal

const AZURE = '#3aa7ec';
const GANGUE = ['#717c92', '#828ca2'] as const;

/** Un éclat brut : trapu, à pans inégaux, cassé de travers. */
function shard(b: Builder, r: number, h: number, sides = 5): void {
  const cuts: Cut[] = [[[0, -1, 0], 0]];
  const spin = b.random() * 6;
  for (let k = 0; k < sides; k++) {
    const a = spin + ((k + (b.random() - 0.5) * 0.6) / sides) * Math.PI * 2;
    cuts.push([unit([Math.sin(a), -0.05 + b.random() * 0.16, Math.cos(a)]), r * (0.8 + b.random() * 0.35)]);
  }
  for (let k = 0; k < 3; k++) {
    const a = spin + 0.4 + k * 2.1 + (b.random() - 0.5) * 0.9;
    const n = unit([Math.sin(a), 0.7 + b.random() * 0.8, Math.cos(a)]);
    cuts.push([n, n[1] * h * (1 + b.random() * 0.12)]);
  }
  b.use(AZURE, { snow: 0.2 });
  hew(b, cuts, AZURE, { soft: r * 0.13, edge: 0.55, vary: 0.13 });
}

const milky = (m: MeshData, top: number): MeshData =>
  wash(m, ([, y], c) => {
    // Seul le bleu blanchit : la gangue est grise.
    const blue = smoothstep(40, 90, c[2] - c[0]);
    return blend(c, blend(blend(times('#1f63bd', 1), c, smoothstep(0, top * 0.4, y)), [208, 240, 255], 0.66 * smoothstep(top * 0.3, top, y)), blue);
  });

const crystalPile = (): MeshData => {
  const b = new Builder(1361);
  posed(b, 0, () => {
    for (const [x, z, w, h, k] of [[-0.11, 0.05, 0.2, 0.11, 0], [0.12, 0.04, 0.2, 0.09, 1], [0, -0.08, 0.26, 0.12, 0], [0.01, 0.13, 0.17, 0.075, 1]]) {
      b.use(GANGUE[k], { snow: 1 }).move(x, 0, z, () => hew(b, lump(b, w, h, w * 0.85), GANGUE[k], { soft: 0.012 }));
    }
    for (const [x, z, r, h, to, lean] of [[-0.02, -0.02, 0.075, 0.36, -0.6, 0.12], [0.09, 0, 0.06, 0.27, 1.5, 0.5], [-0.11, 0.01, 0.058, 0.24, -1.6, 0.55], [0.03, 0.09, 0.045, 0.18, 0.4, 0.6]]) {
      b.move(x, 0.03, z, () => b.turn(to, () => b.pitch(lean, () => shard(b, r, h))));
    }
  });
  return milky(b.build(0.4), 0.38);
};

const crystalLoad = (): MeshData => {
  const b = new Builder(1362);
  b.use(GANGUE[0], { snow: 1 });
  hew(b, lump(b, 0.27, 0.1, 0.2), GANGUE[0], { soft: 0.012 });
  for (const [x, z, r, h, to, lean] of [[-0.03, 0, 0.066, 0.26, -1.2, 0.2], [0.06, 0.01, 0.055, 0.2, 1.5, 0.5], [-0.07, 0.03, 0.04, 0.15, -1.2, 0.8]]) {
    b.move(x, 0.03, z, () => b.turn(to, () => b.pitch(lean, () => shard(b, r, h))));
  }
  return milky(b.build(0.3), 0.27);
};

// ------------------------------------------------------------ prisme

const ICE = '#bfe3f8';
const COPPER = '#b9622f';
const RAINBOW = ['#ff4d5e', '#ff9d3c', '#ffe14a', '#4fdd7a', '#38b6ff', '#8a5cf0'] as const;
/** Une couleur de l'arc-en-ciel, de 0 à 1. */
const spectrum = (f: number): string => {
  const k = clamp(f, 0, 0.999) * (RAINBOW.length - 1);
  return mix(RAINBOW[Math.floor(k)], RAINBOW[Math.floor(k) + 1], k % 1);
};

/** Un prisme taillé, debout : quatre grands pans, quatre petits aux angles, deux pointes ; la lumière se défait sur celui de devant. */
function gem(b: Builder, r: number, h: number, soft: number, turn: number): void {
  const cuts: Cut[] = [];
  for (let k = 0; k < 8; k++) {
    const a = turn + (k / 8) * Math.PI * 2;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    const out = k % 2 ? 1.16 : 1;
    cuts.push([[x, 0, z], r * out], saw([x, 0.85 / out, z], [0, h, 0]), saw([x, -0.95 / out, z], [0, 0, 0]));
  }
  // Une petite table au bout : la pointe reste nette.
  cuts.push([[0, 1, 0], h * 0.955], [[0, -1, 0], -h * 0.04]);
  b.use(ICE, { snow: 0, glow: INNER });
  const tone = [ICE, '#d9f1ff', '#8cc4e8'];
  hew(b, cuts, ICE, { soft, vary: 0.03, keep: true, paint: (f) => (f.cut % 6 === 3 ? '#9fd0ef' : tone[f.cut % 3]), trim: ([x, y]) => mix(spectrum(0.5 + (x / r) * 0.3 + (y / h - 0.5) * 0.7), '#ffffff', 0.2) });
  // La lumière entre d'un côté de ce pan et s'ouvre en éventail : des tranches du même bloc, dont on ne garde que lui.
  const across: Vec3 = [Math.cos(turn), 0, -Math.sin(turn)];
  const source: Vec3 = [Math.sin(turn) * r - across[0] * r * 0.62, h * 0.63, Math.cos(turn) * r - across[2] * r * 0.62];
  const slope = (k: number): Vec3 => {
    const a = -0.12 - (k / RAINBOW.length) * 1.05;
    return [-Math.sin(a) * across[0], Math.cos(a), -Math.sin(a) * across[2]];
  };
  const proud = cuts.map(([m, d]): Cut => [m, d + 0.0015]);
  RAINBOW.forEach((color, k) => {
    const under = slope(k + 1);
    for (const f of carve([...proud, saw(slope(k), source), saw([-under[0], -under[1], -under[2]], source)])) if (f.cut === 0) flat(b, f.ring, times(mix(color, ICE, 0.18), 1));
  });
}

const prismPile = (): MeshData => {
  const b = new Builder(1371);
  posed(b, 0, () => {
    // Le berceau : un socle, une coupe pour la pointe, un bras courbe qui soutient le prisme penché.
    b.use(COPPER, { snow: 0.3, vary: 0.02 });
    b.move(0.03, 0, 0, () => b.size(1.2, 1, 0.8, () => b.lathe([[0.132, 0], [0.135, 0.018], [0.112, 0.03], [0, 0.032]], 18)));
    b.use('#cf7c45', { snow: 0.3, vary: 0.02 });
    b.tube([[0.12, 0.02, 0], [0.175, 0.07, 0], [0.184, 0.135, 0], [0.147, 0.19, 0]], [0.026, 0.021, 0.019, 0.019], 8);
    b.move(-0.075, 0.02, 0, () =>
      b.roll(-0.48, () => {
        b.use('#cf7c45', { snow: 0.3, vary: 0.02 }).lathe([[0.02, -0.014], [0.052, 0.022], [0.08, 0.06], [0.087, 0.066], [0.081, 0.074], [0.066, 0.066]], 14);
        const arc = Array.from({ length: 9 }, (_, k): Vec3 => [Math.cos((k / 8 - 0.5) * 2.2) * 0.119, 0.25, Math.sin((k / 8 - 0.5) * 2.2) * 0.119]);
        b.tube(arc, [0.007, 0.013, 0.014, 0.015, 0.015, 0.015, 0.014, 0.013, 0.007], 6);
        gem(b, 0.092, 0.48, 0.009, 0.1);
      }),
    );
  });
  return b.build(0.3);
};

const prismLoad = (): MeshData => {
  const b = new Builder(1372);
  b.use(COPPER, { snow: 0.3, vary: 0.02 }).lathe([[0.078, 0], [0.082, 0.014], [0.042, 0.024], [0.044, 0.036], [0.07, 0.074], [0.075, 0.081], [0.062, 0.082]], 11);
  b.move(0, 0.02, 0, () => gem(b, 0.075, 0.34, 0.008, 0.1));
  return b.build(0.3);
};

export const GOODS: Record<string, () => MeshData> = {
  'pile:brick': brickPile,
  'carried:brick': brickLoad,
  'pile:cloth': clothPile,
  'carried:cloth': clothLoad,
  'pile:coal': coalPile,
  'carried:coal': coalLoad,
  'pile:steel': steelPile,
  'carried:steel': steelLoad,
  'pile:oil': oilPile,
  'carried:oil': oilLoad,
  'pile:plastic': plasticPile,
  'carried:plastic': plasticLoad,
  'pile:crystal': crystalPile,
  'carried:crystal': crystalLoad,
  'pile:prism': prismPile,
  'carried:prism': prismLoad,
};
